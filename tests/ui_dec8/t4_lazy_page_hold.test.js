// Live review of v1.75 (Dec 9), item 4: Lighthouse counted a 0.11 layout shift on the Lab on a phone. Opened by its
// address, the Lab's code is fetched on first use; until it arrived the fixtures list showed, then jumped away. Now the
// page's place is held (lists hidden, a skeleton for at most 8 s, then a note with Try again).
// Run: node tests/ui_dec8/t4_lazy_page_hold.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const slow = ms => ctx => ctx.route('**/dist/labpage.*', async r => { await new Promise(res => setTimeout(res, ms)); r.continue() });

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: #/lab opened cold holds its place while its code arrives`, async () => {
      const p = await B.page(w, '#/lab', { before: slow(2000) });
      await p.waitForFunction(() => !!document.getElementById('pg-wait'), null, { timeout: 5000 });
      const during = await p.evaluate(() => ({ list: getComputedStyle(document.getElementById('list')).display, hold: !document.getElementById('pg-wait').hidden, skel: !!document.querySelector('#pg-wait .skl'),
        over: document.documentElement.scrollWidth > innerWidth }));
      assert.deepStrictEqual(during, { list: 'none', hold: true, skel: true, over: false });
      await p.waitForFunction(() => window.flPages?.current?.() === 'lab', null, { timeout: 10000 });
      assert.strictEqual(await p.evaluate(() => document.getElementById('pg-wait').hidden), true);
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await t('a page whose code takes over 8 s shows a note with Try again, not a skeleton', async () => {
    const p = await B.page(390, '#/lab', { before: slow(12000) });
    await p.waitForTimeout(8800);
    const s = await p.evaluate(() => ({ skel: !!document.querySelector('#pg-wait .skl'), text: document.getElementById('pg-wait').innerText, btn: document.querySelector('#pg-wait [data-pgwait]')?.getBoundingClientRect().height || 0 }));
    assert.strictEqual(s.skel, false); assert.match(s.text, /taking longer than expected/); assert.ok(s.btn >= 44, 'Try again is ' + s.btn + ' px tall');
    await p.context().close();
  });
  await t('leaving for a sport while the code is on its way gives the lists back', async () => {
    const p = await B.page(390, '#/lab', { before: slow(3000) });
    await p.waitForFunction(() => !!document.getElementById('pg-wait') && !document.getElementById('pg-wait').hidden, null, { timeout: 5000 });
    await p.evaluate(() => { location.hash = '#/basketball' }); await p.waitForTimeout(300);
    const s = await p.evaluate(() => ({ on: document.documentElement.classList.contains('page-on'), hold: document.getElementById('pg-wait').hidden }));
    assert.deepStrictEqual(s, { on: false, hold: true });
    await p.waitForTimeout(3500);
    assert.strictEqual(await p.evaluate(() => window.flPages.current()), null, 'the Lab must not open by itself after the reader left');
    await p.context().close();
  });
  await done(B);
})();
