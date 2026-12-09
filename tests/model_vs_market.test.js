// tools/model_vs_market.mjs: the side the model leans to, the disagreement buckets, and the closing-line verdict,
// on hand-made games. Run: node tests/model_vs_market.test.js
const assert = require('assert'), path = require('path');
(async () => {
  const M = await import(path.join(__dirname, '..', 'tools', 'model_vs_market.mjs'));
  let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };
  const two = (pm, close, open, y) => ({ sport: 'nba', sides: ['home', 'away'], y, model: { home: pm, away: 1 - pm }, close: { home: close, away: 1 - close }, open: open == null ? null : { home: open, away: 1 - open } });
  t('lean: the side furthest above the market, in points', () => {
    assert.deepStrictEqual(M.lean(two(.6, .5, null, 'home'), { home: .5, away: .5 }).s, 'home');
    const L = M.lean(two(.4, .5, null, 'home'), { home: .5, away: .5 }); assert.strictEqual(L.s, 'away'); assert.ok(Math.abs(L.gap - 10) < 1e-9);
  });
  t('scores: a model that matches the market scores the same', () => {
    const S = M.scores([two(.6, .6, null, 'home'), two(.3, .3, null, 'home')]);
    assert.ok(Math.abs(S.model.logLoss - S.market.logLoss) < 1e-12 && Math.abs(S.model.brier - S.market.brier) < 1e-12);
  });
  t('disagreement: buckets by gap, units at the no-vig close', () => {
    const G = [two(.56, .5, null, 'home'), two(.56, .5, null, 'away'), two(.51, .5, null, 'home')];
    const D = Object.fromEntries(M.disagreement(G).map(b => [b.bucket, b]));
    assert.strictEqual(D['5–10 pts'].n, 2); assert.strictEqual(D['5–10 pts'].won, 1); assert.ok(Math.abs(D['5–10 pts'].units - 0) < 1e-9);   // +1 at evens, −1
    assert.strictEqual(D['0–2 pts'].n, 1); assert.ok(Math.abs(D['0–2 pts'].units - 1) < 1e-9);
    assert.strictEqual(D['10+ pts'].n, 0); assert.strictEqual(D['10+ pts'].rate, null);
  });
  t('closing line: toward, against and flat against the opening price', () => {
    const G = [two(.6, .55, .5, 'home'), two(.6, .45, .5, 'home'), two(.6, .502, .5, 'away'), two(.6, .55, null, 'home')];
    const C = M.closingLine(G);
    assert.strictEqual(C.withOpen, 3); assert.deepStrictEqual([C.all.n, C.all.beat, C.all.against, C.all.flat], [3, 1, 1, 1]);
    assert.strictEqual(C.all.rate, .5);
  });
  t('soccer games are scored three-way', () => {
    const g = { sport: 'soccer', sides: ['home', 'draw', 'away'], y: 'draw', model: { home: .4, draw: .3, away: .3 }, close: { home: .45, draw: .27, away: .28 }, open: null };
    const S = M.scores([g]); assert.ok(Math.abs(S.model.brier - (.16 + .49 + .09)) < 1e-12);
    assert.strictEqual(M.lean(g, g.close).s, 'draw');
  });
  console.log(`\n${n} passed, 0 failed`);
})().catch(e => { console.error(e); process.exit(1) });
