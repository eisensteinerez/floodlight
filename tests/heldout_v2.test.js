// The held-out backtest (tools/heldout_v2.mjs) and the per-change flags it writes (model/blend.js flagV2(name)).
// Run: node tests/heldout_v2.test.js
const path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
global.window = global; require(path.join(ROOT, 'core.js'));
const BL = require(path.join(ROOT, 'model', 'blend.js'));
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('ok', name) } catch (e) { fail++; console.log('FAIL', name, '\n  ', e.message) } };
(async () => {
  const H = await import(path.join(ROOT, 'tools', 'heldout_v2.mjs'));
  await t('a change is better only when log loss AND Brier both drop', () => {
    assert.ok(H.better({ logLoss: .6, brier: .2 }, { n: 5, logLoss: .59, brier: .19 }));
    assert.ok(!H.better({ logLoss: .6, brier: .2 }, { n: 5, logLoss: .59, brier: .21 }));
    assert.ok(!H.better({ logLoss: .6, brier: .2 }, { n: 5, logLoss: .61, brier: .19 }));
    assert.ok(!H.better({ logLoss: .6, brier: .2 }, { n: 0, logLoss: null, brier: null }));
  });
  await t('held out is the newest 40% by date', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ date: `2026-01-${String(10 - i).padStart(2, '0')}` }));
    assert.deepStrictEqual(H.heldOut(rows).map(r => r.date), ['2026-01-07', '2026-01-08', '2026-01-09', '2026-01-10']);
  });
  await t('three-way scores: a sure right answer scores 0, a uniform guess ln 3 and 2/3', () => {
    const s = H.score3([{ y: 'draw', p: { home: 0, draw: 1, away: 0 } }], 'p'); assert.ok(s.logLoss < 1e-5 && s.brier === 0);
    const u = H.score3([{ y: 'home', p: { home: 1 / 3, draw: 1 / 3, away: 1 / 3 } }], 'p'); assert.ok(Math.abs(u.logLoss - Math.log(3)) < 1e-9 && Math.abs(u.brier - 2 / 3) < 1e-9);
  });
  await t('soccer walk-forward: a game is predicted only from earlier days, never its own result', () => {
    const g = (date, home, away, hs, as) => ({ date, lg: 'eng.1', home, away, hs, as, market: null });
    const games = [g('2025-08-16', 'a', 'b', 3, 0), g('2025-08-16', 'c', 'd', 0, 0), g('2025-08-23', 'a', 'c', 1, 1), g('2025-08-23', 'b', 'd', 0, 2), g('2025-08-30', 'b', 'a', 0, 5)];
    const R = H.soccerRows(games);
    assert.strictEqual(R.length, 3, 'the first day has no table yet');
    const last = R[2]; assert.strictEqual(last.date, '2025-08-30'); assert.ok(last.v1.away > last.v1.home, 'a (4 scored, 1 conceded) favoured over b');
    assert.ok(Math.abs(last.v1.home + last.v1.draw + last.v1.away - 1) < 1e-9);
    assert.ok(last.v2.draw > last.v1.draw, 'the low-score correction adds draws');
    // a new season starts empty
    assert.strictEqual(H.soccerRows([...games, g('2026-08-15', 'a', 'b', 1, 0)]).length, 3);
  });
  await t('basketball walk-forward: a ranked college side with no games still gets its poll prior', () => {
    const g = (date, home, away, hs, as, rankH = null) => ({ date, lg: 'cbb', home, away, hs, as, rankH, rankA: null, neutral: false, market: .6 });
    const R = H.basketballRows([g('2025-11-04', 'x', 'y', 80, 60, 3), g('2025-11-04', 'p', 'q', 70, 71), g('2025-11-08', 'x', 'p', 75, 70, 3)], 'cbb');
    assert.strictEqual(R.length, 2); assert.ok(R[0].v1 > .5 && R[0].v2 > .5); assert.strictEqual(R[0].ranked, true);
  });
  await t('flagV2(name): off by default, on per change from flags.json, all on with the manual flag', () => {
    const shipped = require(path.join(ROOT, 'model', 'params', 'flags.json'));
    assert.deepStrictEqual(Object.keys(shipped.flags).sort(), ['cbbPrior', 'gameCal', 'injuryPositions', 'soccerDC']);
    assert.strictEqual(shipped.flags.injuryPositions, false, 'not testable on past games, so never switched on');
    BL.setFlags(null); assert.strictEqual(BL.flagV2('soccerDC'), false); assert.strictEqual(BL.flagV2(), false);
    BL.setFlags({ flags: { soccerDC: true } }); assert.strictEqual(BL.flagV2('soccerDC'), true); assert.strictEqual(BL.flagV2('cbbPrior'), false); assert.strictEqual(BL.flagV2(), false, 'a nameless call (the fallbacks) needs the manual flag');
    global.localStorage = { getItem: k => k === 'fl.flag.modelV2' ? '1' : null }; assert.strictEqual(BL.flagV2('cbbPrior'), true); assert.strictEqual(BL.flagV2(), true);
    delete global.localStorage; BL.setFlags(null);
  });
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
