// Live review 3:50 ET (Dec 8), item 7d: goal toasts stacked over the header. Now at most two show at once (the oldest
// goes), and they sit below the header, at the top of the page and after scrolling. Run: node tests/ui_dec8/s7_goal_toasts.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w}: five goals in a row leave two toasts, below the header`, async () => {
      const p = await B.page(w, '#/soccer', { sport: 'soccer' });
      await p.waitForTimeout(1500);
      const fire = () => p.evaluate(() => { const e = [...S.events.values()][0] || { id: 'x', home: { name: 'Arsenal', abbr: 'ARS', score: '1' }, away: { name: 'Chelsea', abbr: 'CHE', score: '0' }, clock: "12'" };
        for (let i = 0; i < 5; i++) goal(e, 'home') });
      const read = () => p.evaluate(() => { const ts = [...document.querySelectorAll('#toasts .toast')], hb = document.querySelector('header.top')?.getBoundingClientRect().bottom || 0;
        return { n: ts.length, top: Math.min(...ts.map(x => x.getBoundingClientRect().top)), hb, x: ts.every(x => x.querySelector('.toast-x')) } });
      await fire(); await p.waitForTimeout(200);
      let r = await read();
      assert.strictEqual(r.n, 2, `${r.n} toasts`); assert.ok(r.x, 'a toast has no dismiss button');
      assert.ok(r.top >= r.hb, `toast top ${r.top} over the header bottom ${r.hb}`);
      await p.evaluate(() => scrollTo(0, 600)); await p.waitForTimeout(300);
      await p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(x => x.remove())); await fire(); await p.waitForTimeout(200);
      r = await read();
      assert.strictEqual(r.n, 2); assert.ok(r.top >= Math.max(0, r.hb), `after scrolling: toast top ${r.top}, header bottom ${r.hb}`);
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await p.context().close();
    });
  }
  await done(B);
})();
