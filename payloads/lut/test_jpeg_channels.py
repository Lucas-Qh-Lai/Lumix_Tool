"""Exercise the shipped Thumb payloads with synthetic NV16 frames (requires unicorn 2)."""

import base64
import json
import struct
import unittest
from itertools import product
from pathlib import Path

from unicorn import Uc, UC_ARCH_ARM, UC_HOOK_CODE, UC_MODE_THUMB
from unicorn.arm_const import UC_ARM_REG_LR, UC_ARM_REG_PC, UC_ARM_REG_R0, UC_ARM_REG_SP


MANIFEST = Path(__file__).resolve().parents[2] / "app/python/lut_payloads.json"
ENTRY, RETURN = 0x86370000, 0x868243C4
PARAM, Y, UV = 0x200000, 0xC1000000, 0xC1010000
STRIDE, HEIGHT = 128, 48
LOCK, DELAY = 0x06373FFC, 0x866C23E8


class Camera:
    def __init__(self, blob, color=False):
        self.cpu = Uc(UC_ARCH_ARM, UC_MODE_THUMB)
        for addr, size in (
            (ENTRY, 0x2000), (RETURN & ~0xFFF, 0x1000), (PARAM, 0x4000),
            (0x06371000, 0x3000), (0x8F300000, 0x1000), (Y, 0x20000),
            (0x08BDC000, 0x1000), (0x08A9D000, 0x1000), (0x8E000000, 0x1000),
            (0x06E39000, 0x2000), (DELAY & ~0xFFF, 0x1000),
        ):
            self.cpu.mem_map(addr, size)
        self.cpu.mem_write(ENTRY, blob)
        self.cpu.mem_write(DELAY, b"\x70\x47")  # bx lr
        self.word(0x08BDC310, 1)  # View Assist, slot 0
        self.word(0x08A9D47C, 0x0E000000)
        self.word(0x8E000000, 0x0001BEEF)
        # A descending gray curve. Applying it twice changes the pixels again.
        for r in range(9):
            gray = 63 - (63 * r // 8)
            value = gray * 0x1041
            if color:
                value ^= 63 << 6
            self.word(0x8E000004 + r * 4, value)
        self.cpu.mem_write(0x06E39EB4, b"".join(
            struct.pack("<HH", 0, i % 9) for i in range(729)
        ))

    def word(self, addr, value):
        self.cpu.mem_write(addr, struct.pack("<I", value))

    def fresh(self, offset):
        self.cpu.mem_write(Y + offset, bytes(range(STRIDE)) * HEIGHT)
        self.cpu.mem_write(UV + offset, b"\x14" * STRIDE * HEIGHT)

    def pixels(self, offset):
        return tuple(bytes(self.cpu.mem_read(a + offset, STRIDE * HEIGHT)) for a in (Y, UV))

    def encode(self, channel, offset=0, step=1, size_limit=False, caller=0x86890D3D):
        p = [0] * 30
        p[:3] = [channel, Y + offset, UV + offset]
        p[8:12] = [STRIDE, HEIGHT // step, STRIDE * step, STRIDE * step]
        p[17:19] = [1, 1]
        p[22] = int(size_limit or step != 1)
        p[29] = 0xFFFFFFFF if step != 1 else 0x200000
        self.cpu.mem_write(PARAM, struct.pack("<30I", *p))
        self.cpu.reg_write(UC_ARM_REG_R0, PARAM)
        self.cpu.reg_write(UC_ARM_REG_SP, PARAM + 0x4000)
        self.cpu.reg_write(UC_ARM_REG_LR, caller)
        self.cpu.emu_start(ENTRY | 1, RETURN, count=1000000)
        assert self.cpu.reg_read(UC_ARM_REG_PC) == RETURN, "hook did not return"


class JpegChannels(unittest.TestCase):
    def test_fine_and_raw_fine(self):
        manifest = json.loads(MANIFEST.read_text())
        for mode, color in product(("fast", "lossless"), (False, True)):
            with self.subTest(mode=mode, color=color):
                blob = base64.b64decode(manifest[mode]["base64"])
                ref = Camera(blob, color)
                ref.fresh(0)
                raw = ref.pixels(0)
                ref.encode(0)
                expected = ref.pixels(0)
                self.assertNotEqual(raw, expected)
                camera = Camera(blob, color)
                for _ in range(2):
                    # Two FINE frames in flight. Finish in the opposite order.
                    for ch in (0, 1):
                        offset = ch * 0x4000
                        camera.fresh(offset)
                        camera.encode(ch, offset, step=3)
                    for ch in (1, 0):
                        offset = ch * 0x4000
                        camera.encode(ch, offset)
                        self.assertTrue(camera.pixels(offset) == expected, f"FINE channel {ch}")
                        camera.encode(ch, offset, size_limit=True)
                        self.assertTrue(camera.pixels(offset) == expected, f"retry channel {ch}")
                for ch in (0, 1, 2):
                    camera.fresh(0)
                    camera.encode(ch, caller=0x0677A6EB)
                    self.assertTrue(camera.pixels(0) == (expected if ch < 2 else raw),
                                    f"single-pass channel {ch}")
                camera.fresh(0)
                camera.encode(1, caller=0x12345)
                self.assertTrue(camera.pixels(0) == raw, "unrelated channel 1 caller")

    def test_busy_channel_yields_before_touching_pixels(self):
        manifest = json.loads(MANIFEST.read_text())
        for mode in ("fast", "lossless"):
            with self.subTest(mode=mode):
                camera = Camera(base64.b64decode(manifest[mode]["base64"]))
                camera.fresh(0)
                raw = camera.pixels(0)
                waits = []

                def release_owner(cpu, address, size, user_data):
                    waits.append(cpu.reg_read(UC_ARM_REG_R0))
                    self.assertTrue(camera.pixels(0) == raw)
                    camera.word(LOCK, 0)

                camera.cpu.hook_add(UC_HOOK_CODE, release_owner, begin=DELAY, end=DELAY)
                camera.word(LOCK, 1)
                camera.encode(1)
                self.assertEqual(waits, [1])
                self.assertNotEqual(camera.pixels(0), raw)
                self.assertEqual(camera.cpu.mem_read(LOCK, 4), bytes(4))


if __name__ == "__main__":
    unittest.main()
