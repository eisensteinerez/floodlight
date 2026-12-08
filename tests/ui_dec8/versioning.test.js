// Versioning: /healthz says the version, and the footer shows it ("FloodLight v1.0 · Dec 8"), from version.json.
// node tests/ui_dec8/versioning.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const { boot, t, done, ROOT } = require('./harness');
(async () => {
  const B = await boot();
  const want = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
  await t('/healthz answers with the version, open to everyone', async () => {
    const r = await fetch(B.base + 'healthz'); assert.strictEqual(r.status, 200);
    const d = await r.json();
    assert.strictEqual(d.ok, true); assert.strictEqual(d.version, want.version);
    assert.match(d.label, /^FloodLight v1\.\d+ · [A-Z][a-z]{2} \d{1,2}$/);
  });
  for (const w of [1280, 390]) await t(`the footer shows the version at ${w}`, async () => {
    const p = await B.page(w, '#/');
    await p.waitForFunction(() => document.querySelector('.fl-foot-ver')?.textContent, null, { timeout: 8000 });
    const el = await p.$('.fl-foot-ver'); await el.scrollIntoViewIfNeeded();
    assert.match(await el.textContent(), new RegExp(`^FloodLight ${want.version.replace('.', '\\.')} · `));
    assert.ok(await el.isVisible());
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await done(B);
})();
