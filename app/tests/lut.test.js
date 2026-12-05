const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { Runtime } = require('../runtime');

test('vltConverter: sanitize filename, convert 9x9x9 .cube, and build presets', async () => {
  const { sanitizeVltFilename, convertCubeToVlt, buildPresetVlt } = await import('../src/tools/lut/vltConverter.mjs');

  assert.equal(sanitizeVltFilename('My_Cine-LUT 2026!.cube'), 'MYCINELU.VLT');
  assert.equal(sanitizeVltFilename('___'), 'CUSTOM.VLT');

  // Build minimal valid 2x2x2 identity .cube
  const cubeLines = ['TITLE "Identity"', 'LUT_3D_SIZE 2'];
  for (let b = 0; b < 2; b++) {
    for (let g = 0; g < 2; g++) {
      for (let r = 0; r < 2; r++) {
        cubeLines.push(`${r}.0 ${g}.0 ${b}.0`);
      }
    }
  }
  const vlt = convertCubeToVlt(cubeLines.join('\n'), 'test_id.cube');
  assert.equal(vlt.filename, 'TESTID.VLT');
  assert.equal(vlt.sourceSize, 2);
  const lines = vlt.content.split('\r\n');
  assert.equal(lines[0], '#Panasonic V-Log LUT');
  assert.equal(lines[1], '#VLT file');
  assert.equal(lines[2], 'LUT_3D_SIZE 17');
  assert.equal(lines[3], '');
  assert.equal(lines[4], '0 0 0');
  // Last entry (index 4 + 4912 = 4916) should be white 4095 4095 4095
  assert.equal(lines[4 + 4912], '4095 4095 4095');

  const cw = buildPresetVlt('cinewarm');
  assert.equal(cw.filename, 'CINEWARM.VLT');
  assert.equal(cw.content.split('\r\n').filter(Boolean).length, 3 + 4913);

  const bw = buildPresetVlt('bw');
  assert.equal(bw.filename, 'BWHC.VLT');
  assert.equal(bw.content.split('\r\n').filter(Boolean).length, 3 + 4913);
});

test('Runtime.setLut works in mock mode and rejects unverified firmware', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumix-lut-test-'));
  try {
    const rt = new Runtime({
      configPath: path.join(tmp, 'config.json'),
      legacyConfigPath: path.join(tmp, 'legacy.json'),
      scriptPath: path.join(__dirname, '..', 'python', 's5focus.py'),
      mock: true,
    });
    const st0 = await rt.status();
    assert.equal(st0.lut.supported, true);
    assert.equal(st0.lut.enabled, false);

    const en = await rt.setLut({ enable: true, mode: 'fast', playbackFix: true });
    assert.equal(en.ok, true);
    assert.equal(en.enabled, true);
    assert.equal(en.mode, 'fast');
    assert.equal(en.playbackFix, true);

    const st1 = await rt.status();
    assert.equal(st1.lut.enabled, true);
    assert.equal(st1.lut.mode, 'fast');

    const off = await rt.setLut({ enable: false });
    assert.equal(off.ok, true);
    assert.equal(off.enabled, false);

    rt.configureMock({ scenario: 'unverified' });
    const bad = await rt.setLut({ enable: true, mode: 'fast' });
    assert.equal(bad.ok, false);
    assert.equal(bad.supported, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('vltConverter: encodeLutToBeef produces verified 2920-byte 0xBEEF layout', async () => {
  const { convertTextToBeef, buildPresetBeef } = await import('../src/tools/lut/vltConverter.mjs');
  const { getBeefWordMap } = await import('../src/tools/lut/beefMap.mjs');

  // Minimal 2x2x2 identity .cube
  const cubeLines = ['TITLE "Identity"', 'LUT_3D_SIZE 2'];
  for (let b = 0; b < 2; b++) {
    for (let g = 0; g < 2; g++) {
      for (let r = 0; r < 2; r++) {
        cubeLines.push(`${r}.0 ${g}.0 ${b}.0`);
      }
    }
  }
  const res = convertTextToBeef(cubeLines.join('\n'), 'id.cube');
  assert.equal(res.bytes.length, 2920);
  const view = new DataView(res.bytes.buffer, res.bytes.byteOffset, res.bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0x0001BEEF);

  const wordMap = getBeefWordMap();
  // Black (g=0, b=0, r=0) -> 0x00000000
  assert.equal(view.getUint32(wordMap[(0 * 9 + 0) * 9 + 0] * 4, true), 0x00000000);
  // White (g=8, b=8, r=8) -> (63<<12)|(63<<6)|63 = 0x0003FFFF
  assert.equal(view.getUint32(wordMap[(8 * 9 + 8) * 9 + 8] * 4, true), 0x0003FFFF);
  // Pure Red (g=0, b=0, r=8) -> r6=63 -> 0x0000003F
  assert.equal(view.getUint32(wordMap[(0 * 9 + 0) * 9 + 8] * 4, true), 0x0000003F);
  // Pure Blue (g=0, b=8, r=0) -> b6=63 -> 63<<6 = 0x00000FC0
  assert.equal(view.getUint32(wordMap[(0 * 9 + 8) * 9 + 0] * 4, true), 0x00000FC0);
  // Pure Green (g=8, b=0, r=0) -> g6=63 -> 63<<12 = 0x0003F000
  assert.equal(view.getUint32(wordMap[(8 * 9 + 0) * 9 + 0] * 4, true), 0x0003F000);

  const preset = buildPresetBeef('cinewarm');
  assert.equal(preset.filename, 'CINEWARM.VLT');
  assert.equal(preset.bytes.length, 2920);
  const pView = new DataView(preset.bytes.buffer, preset.bytes.byteOffset, preset.bytes.byteLength);
  assert.equal(pView.getUint32(0, true), 0x0001BEEF);
});

test('Runtime.uploadLutSlot works in mock mode and rejects invalid input or unverified firmware', async () => {
  const { buildPresetBeef } = await import('../src/tools/lut/vltConverter.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumix-lut-upload-'));
  try {
    const rt = new Runtime({
      configPath: path.join(tmp, 'config.json'),
      legacyConfigPath: path.join(tmp, 'legacy.json'),
      scriptPath: path.join(__dirname, '..', 'python', 's5focus.py'),
      mock: true,
    });
    const beefB64 = Buffer.from(buildPresetBeef('bw').bytes).toString('base64');

    const ok = await rt.uploadLutSlot({ slot: 0, beefBase64: beefB64 });
    assert.equal(ok.ok, true);
    assert.equal(ok.slot, 0);
    assert.equal(ok.bytes, 2920);

    const badSlot = await rt.uploadLutSlot({ slot: 5, beefBase64: beefB64 });
    assert.equal(badSlot.ok, false);

    const badBlob = await rt.uploadLutSlot({ slot: 0, beefBase64: Buffer.alloc(16).toString('base64') });
    assert.equal(badBlob.ok, false);

    rt.configureMock({ scenario: 'unverified' });
    const unverified = await rt.uploadLutSlot({ slot: 0, beefBase64: beefB64 });
    assert.equal(unverified.ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('lut_payloads.json: desktop and Android manifests match and satisfy v3.8 ARM cave invariants', () => {
  const repoRoot = path.join(__dirname, '..', '..');
  const desktopPath = path.join(repoRoot, 'app', 'python', 'lut_payloads.json');
  const androidPath = path.join(repoRoot, 'android', 'src', 'main', 'assets', 'lut_payloads.json');

  const desktopText = fs.readFileSync(desktopPath, 'utf8');
  const androidText = fs.readFileSync(androidPath, 'utf8');
  assert.equal(desktopText, androidText, 'desktop and Android lut_payloads.json must stay identical');

  const manifest = JSON.parse(desktopText);
  assert.equal(manifest.version, '3.8');
  assert.equal(manifest.payloadAddr, '0x86370000');
  assert.equal(manifest.hookAddr, '0x868243C0');
  assert.equal(manifest.hookOrigHex, '2de9f043');
  assert.equal(manifest.hookPatchHex, '4bf71eb6');

  const MAX_CODE_BYTES = 0x1600; // Must stay strictly before LUT scratch cave at 0x06371600
  const bins = {};
  for (const [mode, expectedMagic] of [['fast', '0x4C55543F'], ['lossless', '0x4C55543E']]) {
    const entry = manifest[mode];
    assert.equal(entry.magic, expectedMagic);
    const buf = Buffer.from(entry.base64, 'base64');
    assert.equal(buf.length, entry.size);
    assert.ok(buf.length >= 64 && buf.length <= MAX_CODE_BYTES, `${mode} size ${buf.length} out of bounds`);
    assert.equal(buf.length % 2, 0, `${mode} binary must be halfword-aligned`);
    // Verify _start prologue & trampoline at 0x86370000:
    // +0x00: 2de90f50 (push {r0-r3, ip, lr}), +0x04: 7146 (mov r1, lr)
    // +0x0A: bde80f50 (pop  {r0-r3, ip, lr}), +0x0E: 2de9f043 (orig 0x868243C0 prologue)
    // +0x12: b4f0d7b1 (b.w  0x868243C4)
    assert.equal(buf.subarray(0, 6).toString('hex'), '2de90f507146');
    assert.equal(buf.subarray(10, 22).toString('hex'), 'bde80f502de9f043b4f0d7b1');
    bins[mode] = buf;
  }
  assert.notEqual(
    bins.fast.subarray(0, 64).toString('hex'),
    bins.lossless.subarray(0, 64).toString('hex'),
    'fast and lossless heads must differ so inspect_lut detects mode unambiguously'
  );
});
