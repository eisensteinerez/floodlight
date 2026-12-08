// Live review 12:50 ET, item 2 (Dec 8): Prop Explorer opened inside the Lab page, under the Lab's own sections, so the
// reader scrolled through two pages in one. Now #/lab/explorer is Prop Explorer's own page: the Lab's sections step aside,
// a "Back to the Lab" button and the browser's Back both return to the Lab, and a shared link opens it cold.
// Run: node tests/ui_dec8/q2_explorer_page.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const look = p => p.evaluate(() => {
  const pg = document.getElementById('pg-lab'), vis = el => !!el && el.getClientRects().length > 0;
  return { hash: location.hash.split('?')[0], page: window.flPages?.current?.() || null, title: document.title,
    labHead: vis(pg?.querySelector('.pg-head')), tools: vis(pg?.querySelector('.lab-tools')), boards: vis(document.getElementById('labBoards')),
    explorer: vis(document.getElementById('labWs')) && !!document.getElementById('labTool')?.querySelector('#pxBody'), back: vis(document.getElementById('labBack')),
    over: document.documentElement.scrollWidth > innerWidth };
});
const EXPLORER = { page: 'lab', labHead: false, tools: false, boards: false, explorer: true, back: true, over: false };
const LAB = { hash: '#/lab', page: 'lab', labHead: true, tools: true, explorer: false, back: false, over: false };
const pick = (o, keys) => Object.fromEntries(Object.keys(keys).map(k => [k, o[k]]));

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w} the Prop Explorer tool opens its own page; Back to the Lab returns to the Lab`, async () => {
      const p = await B.page(w, '#/lab');
      await p.waitForSelector('[data-labtool="props"]', { timeout: 15000 }); await p.click('[data-labtool="props"]'); await p.waitForTimeout(900);
      const a = await look(p); assert.deepStrictEqual(pick(a, EXPLORER), EXPLORER, JSON.stringify(a));
      assert.strictEqual(a.hash, '#/lab/explorer'); assert.match(a.title, /^Prop Explorer/);
      await p.click('#labBack'); await p.waitForTimeout(700);
      const b = await look(p); assert.deepStrictEqual(pick(b, LAB), LAB, JSON.stringify(b));
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w} the browser's Back from Prop Explorer returns to the Lab`, async () => {
      const p = await B.page(w, '#/lab');
      await p.waitForSelector('[data-labtool="props"]', { timeout: 15000 }); await p.click('[data-labtool="props"]'); await p.waitForTimeout(900);
      await p.goBack(); await p.waitForTimeout(700);
      const b = await look(p); assert.deepStrictEqual(pick(b, LAB), LAB, JSON.stringify(b));
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w} a shared #/lab/explorer link opens Prop Explorer on its own; Back to the Lab opens the Lab`, async () => {
      const p = await B.page(w, '#/lab/explorer?sport=nba');
      await p.waitForFunction(() => !!document.getElementById('pxBody'), null, { timeout: 15000 }); await p.waitForTimeout(500);
      const a = await look(p); assert.deepStrictEqual(pick(a, EXPLORER), EXPLORER, JSON.stringify(a));
      await p.click('#labBack'); await p.waitForTimeout(700);
      const b = await look(p); assert.deepStrictEqual(pick(b, LAB), LAB, JSON.stringify(b));
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
