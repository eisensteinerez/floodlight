// New queue, item 1: players and games open as full pages, not side panels over the scoreboard. Every game gets an
// address (#/match/<sport>/<id>, soccer keeps #/match/<id>) that opens it again on reload and goes back on close; the
// competitions rail steps aside so the data has the room; the match centre fills the window.
// Run: node tests/design/d16_full_pages.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const STUB = require('./_player_stub');
const { noonTz } = require('../ui_stub');

const open = (B, w, hash, stub) => B.page(w, hash, { ...(stub ? { clock: STUB.NOW, tz: 'America/New_York' } : { tz: noonTz() }), role: 'member', before: async ctx => { await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')); if (stub) await STUB.stub(ctx) } });
const LAYOUT = () => { const sh = document.querySelector('.shell'), sheet = document.getElementById('sheet'), rail = document.getElementById('rail');
  return { hash: location.hash, top: S.stack?.[0]?.type, id: String(S.stack?.[0]?.id ?? ''), stage: sh.classList.contains('stage-auto'), rail: getComputedStyle(rail).display, w: Math.round(sheet.getBoundingClientRect().width) } };

(async () => {
  const B = await boot();
  for (const [sp, attr, type] of [['basketball', 'bbgame', 'bbgame'], ['hockey', 'hkgame', 'hkgame'], ['football', 'fbgame', 'fbgame']]) {
    await t(`1440: a ${sp} game opens as a full page with its own address, again on reload, and closes back to the list`, async () => {
      const p = await open(B, 1440, '#/' + sp); await p.waitForSelector(`.m[data-${attr}],button[data-${attr}]`, { timeout: 10000 }).catch(() => {});
      const g = await p.$(`.m[data-${attr}],button[data-${attr}]`); assert.ok(g, 'a game card'); const id = await g.getAttribute(`data-${attr}`);
      await g.click(); await p.waitForTimeout(900);
      let L = await p.evaluate(LAYOUT);
      assert.strictEqual(L.hash, `#/match/${sp}/${id}`); assert.strictEqual(L.top, type);
      assert.ok(L.stage && L.rail === 'none' && L.w >= 1200, `full page: ${JSON.stringify(L)}`);
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(i => String(window.S?.stack?.[0]?.id) === i, id, { timeout: 12000 });
      L = await p.evaluate(LAYOUT); assert.ok(L.top === type && L.stage, `reload opens the game: ${JSON.stringify(L)}`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(600);
      assert.strictEqual(await p.evaluate(() => location.hash), '#/' + sp);
      await p.context().close();
    });
  }
  await t('390: a game still gets its address on a phone', async () => {
    const p = await open(B, 390, '#/basketball'); await p.waitForTimeout(1500);
    const g = await p.$('.m[data-bbgame],button[data-bbgame]'); const id = await g.getAttribute('data-bbgame'); await g.click(); await p.waitForTimeout(900);
    assert.strictEqual(await p.evaluate(() => location.hash), `#/match/basketball/${id}`);
    await p.context().close();
  });
  await t('1440: the player page takes the whole width (no rail beside it)', async () => {
    const p = await open(B, 1440, '#/player/nba/lebron-james-1966', true);
    await p.waitForFunction(() => /LeBron/.test(document.querySelector('#sheet')?.textContent || ''), null, { timeout: 10000 }); await p.waitForTimeout(600);
    const L = await p.evaluate(LAYOUT); assert.ok(L.stage && L.rail === 'none' && L.w >= 1200, JSON.stringify(L));
    await p.context().close();
  });
  await t('1440: the match centre fills the window', async () => {
    const p = await open(B, 1440, '#/basketball'); await p.waitForTimeout(1500);
    const ok = await p.evaluate(() => window.flMC?.open?.({ sport: 'basketball', id: '401003' })); await p.waitForTimeout(900);
    if (ok) { const r = await p.evaluate(() => document.querySelector('.gx-sheet').getBoundingClientRect().toJSON()); assert.ok(r.width >= 1430 && r.height >= 790, JSON.stringify(r)) }
    await p.context().close();
  });
  await done(B);
})();
