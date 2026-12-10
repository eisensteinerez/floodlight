// Live review 12:50 ET, item 2 (Dec 8): Prop Explorer opened inside the Lab page, under the Lab's own sections, so the
// reader scrolled through two pages in one. #/lab/explorer is now the Prop Board (labboard.js, Lab Core): its own page,
// with the Lab's sections stepped aside, the Lab navigation's Overview and the browser's Back both returning to the Lab,
// and a shared link opening it cold.
// Run: node tests/ui_dec8/q2_explorer_page.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const look = p => p.evaluate(() => {
  const pg = document.getElementById('pg-lab'), vis = el => !!el && el.getClientRects().length > 0;
  return { hash: location.hash.split('?')[0], page: window.flPages?.current?.() || null, title: document.title,
    hub: vis(document.getElementById('labHub')), boards: vis(document.getElementById('labBoards')), nav: vis(document.getElementById('labNav')),
    board: vis(pg?.querySelector('.pb')), over: document.documentElement.scrollWidth > innerWidth };
});
const BOARD = { page: 'lab', hub: false, boards: false, nav: true, board: true, over: false };
const LAB = { hash: '#/lab', page: 'lab', hub: true, nav: true, board: false, over: false };
const pick = (o, keys) => Object.fromEntries(Object.keys(keys).map(k => [k, o[k]]));

(async () => {
  const B = await boot();
  const tour = { before: async ctx => ctx.addInitScript(() => localStorage.setItem('fl.labTour', '"done"')) };
  for (const w of [1280, 390]) {
    await t(`${w} the Prop Board tile opens its own page; Overview in the Lab navigation returns to the Lab`, async () => {
      const p = await B.page(w, '#/lab', tour);
      await p.waitForSelector('[data-lhtile="explorer"]', { timeout: 15000 }); await p.click('[data-lhtile="explorer"]'); await p.waitForTimeout(900);
      const a = await look(p); assert.deepStrictEqual(pick(a, BOARD), BOARD, JSON.stringify(a));
      assert.strictEqual(a.hash, '#/lab/explorer'); assert.match(a.title, /^Prop Board/);
      await p.click('#labNav [data-labnav=""]'); await p.waitForTimeout(700);
      const b = await look(p); assert.deepStrictEqual(pick(b, LAB), LAB, JSON.stringify(b));
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w} the browser's Back from the Prop Board returns to the Lab`, async () => {
      const p = await B.page(w, '#/lab', tour);
      await p.waitForSelector('[data-lhtile="explorer"]', { timeout: 15000 }); await p.click('[data-lhtile="explorer"]'); await p.waitForTimeout(900);
      await p.goBack(); await p.waitForTimeout(700);
      const b = await look(p); assert.deepStrictEqual(pick(b, LAB), LAB, JSON.stringify(b));
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w} a shared #/lab/explorer link opens the Prop Board on its own; Overview opens the Lab`, async () => {
      const p = await B.page(w, '#/lab/explorer?sport=nba', tour);
      await p.waitForFunction(() => !!document.querySelector('#pg-lab .pb'), null, { timeout: 15000 }); await p.waitForTimeout(500);
      const a = await look(p); assert.deepStrictEqual(pick(a, BOARD), BOARD, JSON.stringify(a));
      await p.click('#labNav [data-labnav=""]'); await p.waitForTimeout(700);
      const b = await look(p); assert.deepStrictEqual(pick(b, LAB), LAB, JSON.stringify(b));
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
