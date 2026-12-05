const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

test('the unverified camera guide offers a local exit even if USB appears connected or an operation is pending', async t => {
  // Inline the dialog portal to inspect the full guide, including the header.
  t.mock.method(require('react-dom'), 'createPortal', children => children);
  const { createServer } = await import('vite');
  const server = await createServer({ root: path.resolve(__dirname, '..'), server: { middlewareMode: true, hmr: false } });
  try {
    const { default: Guide, BodyVerificationStep } = await server.ssrLoadModule('/src/tools/sdext/SdExtensionWizard.jsx');
    const { MESSAGES, I18nProvider } = await server.ssrLoadModule('/src/i18n.jsx');
    globalThis.document = { body: {} };
    t.after(() => { delete globalThis.document; });
    const controls = html => Array.from(html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g), ([, attrs, text]) => ({
      header: attrs.includes('wiz-icon-btn'), disabled: /\bdisabled\b/.test(attrs), text,
    }));
    for (const [lang, trigger] of Object.entries({
      zh: /MENU.*录制质量/, en: /MENU.*Recording Quality/, ja: /MENU.*記録画質/,
    })) {
      const translate = name => { assert.ok(MESSAGES[lang][name], lang + ' ' + name); return MESSAGES[lang][name]; };
      const msg = name => translate('wiz.s3.' + name);
      const render = (component, props) => renderToStaticMarkup(createElement(
        I18nProvider, { initialLang: lang }, createElement(component, props),
      ));
      assert.match(msg('restartWarning'), trigger);
      for (const key of ['leaveTitle', 'leaveHint', 'restoreUnconfirmed', 'leaveOnly']) msg(key);
      for (const mode of ['install', 'uninstall']) {
        for (const connected of [true, false]) {
          for (const busy of [true, false]) {
            const html = render(Guide, { initialStep: 3, initialMode: mode, device: { connected }, busy });
            const buttons = controls(html);
            assert.equal(buttons.find(b => b.header)?.disabled, false);
            assert.equal(buttons.find(b => b.text === msg('leaveUnconfirmed'))?.disabled, false);
            assert.equal(buttons.find(b => b.text === msg('cancel'))?.disabled, connected ? busy : undefined);
            assert.equal(html.includes(msg('restartWarning')), mode === 'uninstall');
            assert.equal(html.includes(msg('wait')), mode === 'uninstall');
            assert.ok(!html.includes(msg('batteryTitle')));
          }
        }
        for (const props of [
          { connected: false }, { error: 'USB' }, { result: { ok: true } }, { result: { ok: false, verified: true } },
        ]) {
          const html = render(BodyVerificationStep, { t: translate, mode, connected: true, ...props });
          for (const key of ['unconfirmed', 'reconnect', 'verify', 'leaveUnconfirmed']) assert.ok(html.includes(msg(key)));
          for (const key of ['batteryTitle', 'restarted', 'verifiedTitle']) assert.ok(!html.includes(msg(key)));
        }
      }
    }
  } finally {
    await server.close();
  }
});
