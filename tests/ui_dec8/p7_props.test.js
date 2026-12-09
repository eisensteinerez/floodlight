// Prompt 7: the props model v2 stays behind fl.flag.propsV2. With it off nothing changes (props-meter-1); with it on
// the parameters load from /model/params/props.json, Predictions and the Lab still render with the same fields, and
// every pick's side is the one the model prefers.
// Run: node tests/ui_dec8/p7_props.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const NOW = Date.UTC(2026, 11, 8, 19, 41);
// a stand-in NBA board: three verified props with a two-sided price; on two of them the market leans the other way
const H = 36e5, gl = (vals, step = 2) => vals.map((v, i) => [v, i % 2, 34, 'Team B', 'BBB', new Date(NOW - (i + 1) * step * 24 * H).toISOString().slice(0, 10)]);
const PTS = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30, 21, 34];
const prop = (player, line, side, pOver, k = 'pts', vals = PTS) => ({ player, team: 'AAA', teamName: 'Team A', opp: 'BBB', oppName: 'Team B', k, label: k === 'pts' ? 'Points' : 'Threes', line, side, n: vals.length,
  books: ['draftkings', 'fanduel'], offers: [{ book: 'draftkings', line, pOver }, { book: 'fanduel', line, pOver }], games: gl(vals), mid: 'mk_' + player.replace(/\W/g, ''), eventId: '401', status: 'open',
  verifiedAt: Math.round((NOW - 120e3) / 1000), firstSeen: Math.round((NOW - H) / 1000), start: new Date(NOW + 3 * H).toISOString(), matchup: 'schedule', home: true });
const BOARD = { sport: 'nba', verified: true, removed: [], checked: 3, at: Math.round(NOW / 1000) - 60,
  rows: [prop('Player One', 24.5, 'under', .9), prop('Player Two', 30.5, 'over', .2), prop('Player Three', 2, 'over', .5, 'fg3m', [0, 1, 0, 6, 0, 2, 9, 1, 0, 5, 0, 1, 7, 0, 2])] };
const withBoard = async ctx => { await ctx.route('**/api/lab/board?sport=nba*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(BOARD) })) };
const on = async ctx => { await withBoard(ctx); await ctx.addInitScript(() => localStorage.setItem('fl.flag.propsV2', '1')) };
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
// the side check, on whatever board the page has: over when the reading for Over is above 50%, never by the market
const sides = p => p.evaluate(async () => { await window.flEdge.board('nba'); return (window.flEdge.all() || []).filter(x => x.type === 'prop' && !x.yes && x.games?.length >= 3).map(x => {
  const o = window.flMeter.judge(x.games, { line: x.line, side: 'over', stat: x.k, opp: x.opp, ...(window.flMeter.v2 ? { sport: x.sport, date: x.start } : {}) });
  return { side: x.side, want: o.p > .5 ? 'over' : o.p < .5 ? 'under' : x.side, model: x.modelVersion, edge: x.edge, push: x.pPush } }) });

let B;
(async () => {
  B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w}: with the flag off Predictions runs props-meter-1 and nothing new shows`, async () => {
      const p = await B.page(w, '', { clock: NOW, before: withBoard }); await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForTimeout(3000);
      assert.deepStrictEqual(await p.evaluate(() => [window.flMeter.VERSION, window.flMeter.v2]), ['props-meter-1', false]);
      const s = await sides(p); assert.ok(s.length > 0, 'the stand-in board has props to check'); for (const x of s) assert.strictEqual(x.side, x.want);
      assert.ok(await noOverflow(p), 'no sideways scroll'); assert.deepStrictEqual(p.errors, []);
      await p.context().close();
    });
    await t(`${w}: with fl.flag.propsV2 the fitted parameters load and Predictions renders with v2`, async () => {
      const p = await B.page(w, '', { clock: NOW, before: on }); await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForTimeout(3000);
      await p.waitForFunction(() => window.flMeter.params, null, { timeout: 8000 });
      assert.deepStrictEqual(await p.evaluate(() => [window.flMeter.VERSION, window.flMeter.v2, window.flModel.props.paramsFor({ sport: 'nba', stat: 'pts' }).halfLife > 0]), ['props-meter-2', true, true]);
      const s = await sides(p); assert.ok(s.length > 0, 'the stand-in board has props to check'); for (const x of s) { assert.strictEqual(x.side, x.want); assert.strictEqual(x.model, 'props-meter-2') }
      assert.ok(await p.locator('#pg-predictions').count());
      assert.ok(await noOverflow(p), 'no sideways scroll'); assert.deepStrictEqual(p.errors, []);
      await p.context().close();
    });
  }
  await t('the Lab still reads the meter through its adapter with v2 on', async () => {
    const ctx = await B.browser.newContext({ viewport: { width: 1280, height: 800 } }); await on(ctx);
    await require('../ui_stub').stub(ctx);
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.goto(B.base + 'lab', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => { const gs = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35].map(v => ({ v })), j = window.flMeter.judge(gs, { line: 27, side: 'over', stat: 'pts' });
      const c = window.flMeter.judge([0, 1, 0, 6, 0, 2, 9, 1, 0, 5].map(v => ({ v })), { line: 2, side: 'over', stat: 'blk' });
      return [window.flMeter.VERSION, j && ['p', 'emp', 'model', 'mu', 'sd', 'n', 'neff', 'conf', 'fair', 'notes', 'p_push', 'interval', 'drivers'].every(k => k in j), c.dist, Math.abs(c.p_over + c.p_under + c.p_push - 1) < 1e-9] });
    assert.deepStrictEqual(r, ['props-meter-2', true, 'negbin', true]); assert.deepStrictEqual(errors, []);
    await ctx.close();
  });
  await done(B);
})();
