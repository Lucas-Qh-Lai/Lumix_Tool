const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { readFile } = require('node:fs/promises');

test('SD wizard distinguishes writing from read-only checks against the bundled package', async t => {
  const root = path.resolve(__dirname, '..');
  const { createServer } = await import('vite');
  const server = await createServer({ root, server: { middlewareMode: true, hmr: false } });
  try {
    const { runCardAction } = await server.ssrLoadModule('/src/tools/sdext/SdExtensionWizard.jsx');
    const { translate, MESSAGES } = await server.ssrLoadModule('/src/i18n.jsx');
    t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(path.join(root, 'public', url))));
    const success = (files, verifiedOnly) => ({
      ok: true, files: files.length, verifiedOnly,
      bytes: files.reduce((sum, file) => sum + Buffer.byteLength(file.base64, 'base64'), 0),
    });
    let writes = 0;
    const callbacks = {
      t: key => key,
      onCopySd: async (files, method) => {
        writes++;
        assert.equal(method, 'pcstorage');
        return { ...success(files, false), files: files.map(file => file.path) };
      },
      onVerifySd: async (files, method) => {
        assert.equal(method, 'reader');
        assert.equal(files[0].path, 'S5_DK.BIN');
        assert.equal(files[1].path, 'MODS/LIST.TXT');
        return success(files, true);
      },
    };
    const check = (onVerifySd = callbacks.onVerifySd) => runCardAction('verify', 'reader', { ...callbacks, onVerifySd });
    assert.deepEqual(await check(), { action: 'verify', count: 12, method: 'reader' });
    assert.equal(await check(() => ({ ok: true, canceled: true })), null);
    await assert.rejects(check(null), /wiz.failed/);
    for (const incomplete of [{ verifiedOnly: undefined }, { verifiedOnly: false }, { bytes: 0 }, { files: 11 }]) {
      await assert.rejects(check(files => ({ ...success(files, true), ...incomplete })), /wiz.card.checkFailed/);
    }
    await assert.rejects(check(() => ({ ok: false, code: 'SD_VERIFY', path: 'MODS/LIST.TXT' })),
      /MODS\/LIST\.TXT.*wiz.card.checkFailed/);
    assert.equal(writes, 0, 'checking never invokes the writer, even on failure');
    const copy = onCopySd => runCardAction('copy', 'pcstorage', { ...callbacks, onCopySd });
    assert.deepEqual(await copy(callbacks.onCopySd), { action: 'copy', count: 12, method: 'pcstorage' });
    await assert.rejects(copy(files => success(files, undefined)), /wiz.card.checkFailed/);
    for (const [code, key] of [['SD_SYNC', 'wiz.card.syncFailed'], ['SD_WRITE', 'wiz.s5.copyFailed']]) {
      await assert.rejects(copy(() => ({ ok: false, code, path: 'S5_DK.BIN' })),
        { message: 'S5_DK.BIN · ' + key });
    }
    for (const lang of ['zh', 'en', 'ja']) {
      for (const key of ['written', 'checked', 'previous']) {
        assert.ok(translate(lang, 'wiz.card.' + key, { count: 12 }).includes('12'));
      }
      for (const key of ['ejectCamera', 'ejectCard', 'androidEject', 'pcStep4', 'readerStep3', 'checkOnly', 'recheck', 'syncFailed']) {
        assert.ok(MESSAGES[lang]['wiz.card.' + key], lang + ' ' + key);
      }
    }
  } finally {
    await server.close();
  }
});
