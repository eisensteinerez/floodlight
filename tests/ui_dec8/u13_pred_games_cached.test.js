// Live review of v1.122 (Dec 9): Predictions' Games tab showed skeletons for 10-15 s. The last forecast list this
// browser read for the same member is drawn at once, marked with when it was read, while the new one loads behind it.
// Run: node tests/ui_dec8/u13_pred_games_cached.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const JSONR = body => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
const T0 = Date.parse('2026-12-09T17:30:00Z');
const KO = Math.round((T0 + 4 * 3600e3) / 1000);
const M = (i, ko = KO) => ({ key: 'soccer:k' + i, sport: 'soccer', lg: 'eng.1', id: 'k' + i, home: 'Home ' + i, away: 'Away ' + i, pick: 'home', probs: { home: .5, draw: .3, away: .2 }, market: { home: .45, draw: .3, away: .25 }, top: .5, conf: 'lean', ko });
const KEPT = { u: 'u', at: T0 - 12 * 60e3, matches: [M(1), M(2), M(3), M(4, Math.round((T0 - 7 * 3600e3) / 1000))] };
const seed = v => ctx => ctx.addInitScript(v => { if (!sessionStorage.getItem('u13')) { sessionStorage.setItem('u13', '1'); localStorage.setItem('fl.fcLast', JSON.stringify(v)) } }, v);
const firstContent = p => p.evaluate(async () => { const t0 = performance.now(); while (performance.now() - t0 < 15000) { if (document.querySelector('#gbBoard [data-gb]')) return Math.round(performance.now() - t0); await new Promise(r => setTimeout(r, 50)) } return -1 });

(async () => {
  const B = await boot();
  await t('a kept list draws the Games board at once while the new one is still loading, with its age', async () => {
    const p = await B.page(1280, '#/predictions', { role: 'member', clock: T0, before: async ctx => {
      await seed(KEPT)(ctx); await ctx.route('**/api/forecast/list*', () => {}); await ctx.route('**/api/lab/board*', () => {}) } });
    const ms = await firstContent(p);
    assert.ok(ms >= 0 && ms < 2000, `first content after ${ms} ms`);
    assert.strictEqual(await p.locator('#gbBoard .gb-skel').count(), 0, 'no skeleton');
    const keys = await p.evaluate(() => [...new Set([...document.querySelectorAll('#gbBoard [data-gb]')].map(b => b.dataset.gb))]);
    assert.ok(keys.includes('soccer:k1') && !keys.includes('soccer:k4'), 'a game that finished hours ago is left out: ' + keys);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('the new list replaces the kept one when it answers, and is kept for next time', async () => {
    const p = await B.page(1280, '#/predictions', { role: 'member', clock: T0, before: async ctx => {
      await seed(KEPT)(ctx); await ctx.route('**/api/forecast/list*', JSONR({ matches: [M(7)] })); await ctx.route('**/api/lab/board*', JSONR({ rows: [], at: Math.round(T0 / 1000) })) } });
    await p.waitForFunction(() => document.querySelector('#gbBoard [data-gb="soccer:k7"]'), null, { timeout: 8000 });
    assert.strictEqual(await p.locator('#gbBoard [data-gb="soccer:k1"]').count(), 0);
    const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('fl.fcLast')));
    assert.strictEqual(kept.u, 'u'); assert.deepStrictEqual(kept.matches.map(m => m.key), ['soccer:k7']);
    await p.context().close();
  });
  await t('another member\'s kept list is never shown', async () => {
    const p = await B.page(1280, '#/predictions', { role: 'member', clock: T0, before: async ctx => {
      await seed({ ...KEPT, u: 'someone-else' })(ctx); await ctx.route('**/api/forecast/list*', () => {}); await ctx.route('**/api/lab/board*', () => {}) } });
    await p.waitForTimeout(1500);
    assert.strictEqual(await p.locator('#gbBoard [data-gb]').count(), 0);
    assert.ok(await p.locator('#gbBoard .gb-skel').count(), 'the skeleton while it loads');
    await p.context().close();
  });
  await t('a refusal (no access) forgets the kept list', async () => {
    const p = await B.page(1280, '#/predictions', { role: 'member', clock: T0, before: async ctx => {
      await seed(KEPT)(ctx); await ctx.route('**/api/forecast/list*', r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"no access"}' })); await ctx.route('**/api/lab/board*', JSONR({ rows: [], at: Math.round(T0 / 1000) })) } });
    await p.waitForTimeout(2500);
    assert.strictEqual(await p.evaluate(() => localStorage.getItem('fl.fcLast')), null);
    assert.strictEqual(await p.locator('#gbBoard [data-gb]').count(), 0);
    await p.context().close();
  });
  await done(B);
})();
