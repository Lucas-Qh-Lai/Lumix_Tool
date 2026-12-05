const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

test('leaving a guide stops waiting for a lost reply without sending a device cancellation', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({
    root: path.resolve(__dirname, '..'), server: { middlewareMode: true, hmr: false },
  });
  const calls = [];
  const previous = globalThis.window;
  globalThis.window = { LumixAndroid: { invoke: (id, name) => calls.push({ id, name }) } };
  try {
    const { invokeNative } = await server.ssrLoadModule('/src/mobileApi.js');
    const session = new AbortController();
    const old = invokeNative('check', {}, session.signal);
    const following = invokeNative('status');
    session.abort();
    assert.deepEqual(await old, { ok: false, abandoned: true });
    assert.deepEqual(await invokeNative('ignored', {}, session.signal), { ok: false, abandoned: true });
    assert.deepEqual(calls.map(c => c.name), ['check', 'status']);
    window.__lumixResolve(calls[0].id, { ok: true, stale: true });
    window.__lumixResolve(calls[1].id, { ok: true, connected: false });
    assert.deepEqual(await following, { ok: true, connected: false });
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
    await server.close();
  }
});
