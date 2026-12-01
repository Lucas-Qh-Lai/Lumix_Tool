#!/usr/bin/env python3
"""Compile DC-S5 CDU LUT payloads (fast & lossless) and update desktop/Android JSON manifests."""

import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

LUT_DIR = Path(__file__).resolve().parent
REPO_ROOT = LUT_DIR.parent.parent
MAX_CODE_BYTES = 0x1600  # 0x86370000..0x863715FF before LUT scratch cave at 0x06371600

PAYLOADS = (
    ("fast", "cdu_lut_fast.c", "0x4C55543D"),
    ("lossless", "cdu_lut_lossless.c", "0x4C55543C"),
)

MANIFEST_PATHS = (
    REPO_ROOT / "app" / "python" / "lut_payloads.json",
    REPO_ROOT / "android" / "src" / "main" / "assets" / "lut_payloads.json",
)


def find_arm_tool(name: str) -> str:
    env_dir = os.environ.get("ARMGCC_BIN")
    candidates = []
    if env_dir:
        candidates.append(Path(env_dir) / name)
        candidates.append(Path(env_dir) / f"{name}.exe")
    for base in (REPO_ROOT, REPO_ROOT.parent, REPO_ROOT.parent.parent, REPO_ROOT.parent.parent.parent):
        arm_dir = base / "tools" / "armgcc" / "xpack-arm-none-eabi-gcc-15.2.1-1.1" / "bin"
        candidates.append(arm_dir / f"{name}.exe")
        candidates.append(arm_dir / name)
    for c in candidates:
        if c.is_file():
            return str(c)
    found = shutil.which(name)
    if found:
        return found
    raise FileNotFoundError(f"ARM toolchain binary not found: {name}")


def compile_payload(gcc: str, objcopy: str, objdump: str, src: Path, tmp_dir: Path) -> bytes:
    elf = tmp_dir / f"{src.stem}.elf"
    out_bin = tmp_dir / f"{src.stem}.bin"
    ld = LUT_DIR / "cdu_lut.ld"
    cmd = [
        gcc,
        "-mcpu=cortex-a7",
        "-mthumb",
        "-O2",
        "-Wall",
        "-Wextra",
        "-Werror",
        "-nostdlib",
        "-ffreestanding",
        "-fno-builtin",
        "-fno-stack-protector",
        "-fno-unwind-tables",
        "-fno-asynchronous-unwind-tables",
        "-T", str(ld),
        "-Wl,-e,_start",
        "-Wl,--no-warn-rwx-segments",
        "-o", str(elf),
        str(src),
    ]
    env = os.environ.copy()
    env["TMP"] = str(tmp_dir)
    env["TEMP"] = str(tmp_dir)
    subprocess.run(cmd, check=True, env=env)

    # Verify sections: no .data/.bss leakage and _start at exact 0x86370000
    sec_out = subprocess.check_output([objdump, "-h", str(elf)], text=True, env=env)
    for line in sec_out.splitlines():
        parts = line.split()
        if len(parts) >= 3 and parts[1] in (".data", ".bss"):
            size = int(parts[2], 16)
            if size != 0:
                raise RuntimeError(f"{src.name} has non-empty {parts[1]} ({size} bytes)")

    sym_out = subprocess.check_output([objdump, "-t", str(elf)], text=True, env=env)
    start_ok = False
    for line in sym_out.splitlines():
        if line.endswith(" _start") and line.startswith("86370000"):
            start_ok = True
            break
    if not start_ok:
        raise RuntimeError(f"{src.name}: _start is not placed at 0x86370000")

    subprocess.run([objcopy, "-O", "binary", str(elf), str(out_bin)], check=True, env=env)
    blob = out_bin.read_bytes()
    if len(blob) == 0 or len(blob) > MAX_CODE_BYTES:
        raise RuntimeError(
            f"{src.name} binary size {len(blob)} bytes exceeds safe code cave limit {MAX_CODE_BYTES}"
        )
    if len(blob) % 2 != 0:
        raise RuntimeError(f"{src.name} binary size {len(blob)} is not halfword-aligned")
    return blob


def main() -> int:
    gcc = find_arm_tool("arm-none-eabi-gcc")
    objcopy = find_arm_tool("arm-none-eabi-objcopy")
    objdump = find_arm_tool("arm-none-eabi-objdump")

    manifest = {
        "version": "3.7",
        "payloadAddr": "0x86370000",
        "hookAddr": "0x868243C0",
        "hookOrigHex": "2de9f043",
        "hookPatchHex": "4bf71eb6",
        "playbackFixAddr": "0x866AE770",
        "playbackFixOrigHex": "13d0",
        "playbackFixPatchHex": "13e0",
        "logAddr": "0x8F300000",
    }

    bins = {}
    with tempfile.TemporaryDirectory(prefix="lumix_lut_") as td:
        tmp_dir = Path(td)
        for key, filename, magic in PAYLOADS:
            blob = compile_payload(gcc, objcopy, objdump, LUT_DIR / filename, tmp_dir)
            bins[key] = blob
            manifest[key] = {
                "size": len(blob),
                "magic": magic,
                "base64": base64.b64encode(blob).decode("ascii"),
            }
            print(f"[OK] {key:<10} {len(blob):4d} / {MAX_CODE_BYTES} bytes  magic={magic}")

    if bins["fast"][:64] == bins["lossless"][:64]:
        raise RuntimeError("fast and lossless payloads share identical first 64 bytes (mode detection would collide)")

    rendered = json.dumps(manifest, indent=2) + "\n"
    for p in MANIFEST_PATHS:
        p.write_text(rendered, encoding="utf-8")
        print(f"[WROTE] {p.relative_to(REPO_ROOT)}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
