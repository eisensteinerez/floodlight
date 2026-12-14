// Erez's list, item 6. One empty state everywhere (flKit.empty), never hollow: the reason in one line and the next
// useful action. Premium v3 (Dec 13, brief Part 17.4 "avoid giant illustrations"): it follows the shared .fl-empty
// pattern (rd-base.css): one short line, at most one more, one action, and no picture (the old icon box is gone).
// The markup may still carry kit.js's icon for older callers, but it is never drawn. Checked on the sport lists the stand-in feeds leave empty, at 1440 and 390, plus the
// failed-load variant, the default action and the fallback look for markup still written the old way.
// Run: node tests/design/d15_empty_state.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');

const open = (B, w, hash) => B.page(w, hash, { role: 'member', before: async ctx => ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')) });
const AUDIT = () => [...document.querySelectorAll('.kit-state,.empty-state')].filter(e => e.getClientRects().length).map(e => ({
  cls: e.className, icon: (() => { const i = e.querySelector('.kit-state-i'); return !!i && i.getClientRects().length > 0 })(), title: e.querySelector('b,strong')?.textContent.trim() || '',
  body: e.querySelector('p')?.textContent.trim() || '', acts: [...e.querySelectorAll('.kit-state-a :is(button,a)')].map(b => b.textContent.trim()) }));

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: every empty list has a reason and one action, and no picture`, async () => {
      const seen = [];
      for (const h of ['#/soccer', '#/baseball', '#/boxing', '#/ufc']) {
        const p = await open(B, w, h); await p.waitForTimeout(2200);
        const st = await p.evaluate(AUDIT); await p.context().close();
        assert.ok(st.length, `${h}: an empty state shows`);
        for (const s of st) {
          assert.ok(/kit-state/.test(s.cls), `${h}: drawn with the shared component, not .empty-state`);
          assert.ok(s.title && s.acts.length === 1, `${h}: never hollow: one line and one action ${JSON.stringify(s)}`);
          assert.ok(!s.icon, `${h}: no picture beside the text ${JSON.stringify(s)}`);
          seen.push(s.title);
        }
      }
      assert.ok(seen.length >= 4);
    });
  }
  await t('the default action goes to Today, and on Today it offers the Lab', async () => {
    const p = await open(B, 1440, '#/baseball'); await p.waitForTimeout(2000);
    const b = await p.$('.kit-state.is-empty .kit-state-a button'); assert.strictEqual((await b.textContent()).trim(), "See today's games");
    await b.click(); await p.waitForTimeout(900);
    assert.ok(await p.evaluate(() => document.documentElement.classList.contains('hub-on')), 'Home (Today) opens');
    const html = await p.evaluate(() => flKit.empty({ title: 'x', body: 'y' }));
    assert.match(html, /data-page="lab"/);
    await p.context().close();
  });
  await t('a given action replaces the default; a failed load says so and offers Try again', async () => {
    const p = await open(B, 1440, '#/soccer'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => ({ own: flKit.empty({ icon: 'filter', title: 'a', body: 'b', actions: [{ label: 'Clear filters', attrs: 'data-x="1"' }] }),
      err: flKit.state({ kind: 'error', center: true, title: "Couldn't load games", body: 'z', actions: [{ label: 'Try again', attrs: 'data-kit-reload' }] }) }));
    assert.ok(/Clear filters/.test(r.own) && !/today/.test(r.own));
    assert.ok(/is-error/.test(r.err) && /role="status"/.test(r.err) && /data-kit-reload/.test(r.err));
    await p.context().close();
  });
  await t('markup still written the old way gets the same card, without a picture', async () => {
    const p = await open(B, 1440, '#/soccer'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const d = document.createElement('div'); d.className = 'empty-state'; d.innerHTML = '<strong>Old</strong>text'; document.querySelector('#groups').prepend(d);
      const b = getComputedStyle(d, '::before'); return { pic: b.backgroundImage, size: b.width, title: getComputedStyle(d.querySelector('strong')).textTransform } });
    assert.ok(!/svg/.test(r.pic) && r.title === 'none', JSON.stringify(r));
    await p.context().close();
  });
  await done(B);
})();
