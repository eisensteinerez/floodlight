// tools/market_blend.mjs: a model and market blend fitted on older games, adopted only when it wins on newer ones.
// Run: node tests/market_blend.test.js
const assert = require('assert'), path = require('path');
(async () => {
  const M = await import(path.join(__dirname, '..', 'tools', 'market_blend.mjs'));
  let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };
  // made-up games: the market sees the true chance with a little noise, the model with more
  let s = 11; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 };
  const sig = z => 1 / (1 + Math.exp(-z)), day = i => new Date(Date.UTC(2025, 0, 1) + i * 864e5 / 4).toISOString().slice(0, 10);
  const rows = Array.from({ length: 1200 }, (_, i) => { const z = (rnd() - .5) * 4, p = sig(z);
    return { date: day(i), y: rnd() < p ? 1 : 0, v1: sig(z + (rnd() - .5) * 2.4), v2: sig(z + (rnd() - .5) * 2.4), market: sig(z + (rnd() - .5) * .6), open: sig(z + (rnd() - .5) * 1) } });
  t('split: the newest 40% by date is held out', () => {
    const [a, b] = M.split(rows); assert.strictEqual(a.length + b.length, rows.length); assert.strictEqual(b.length, 480);
    assert.ok(a[a.length - 1].date <= b[0].date);
  });
  t('basketball: fitted on the older games, scored against today on the newer ones, with n', () => {
    const X = M.basketball(rows, 'nba', false, { stacks: {} });
    assert.strictEqual(X.train, 720); assert.strictEqual(X.held, 480); assert.strictEqual(X.scores.blend.n, 480);
    assert.ok(X.fit[2] > X.fit[1], 'the better input gets the larger weight');
    assert.strictEqual(X.adopt, X.scores.blend.logLoss < X.scores.today.logLoss && X.scores.blend.brier < X.scores.today.brier);
    assert.ok(X.boot.lo <= X.boot.mean && X.boot.mean <= X.boot.hi);
    assert.deepStrictEqual(M.basketball(rows, 'nba', false, { stacks: {} }).boot, X.boot, 'deterministic');
  });
  t('too few training games: nothing adopted, and it says why', () => {
    const X = M.basketball(rows.slice(0, 200), 'nba', false, { stacks: {} });
    assert.strictEqual(X.adopt, false); assert.match(X.reason, /needs 150/);
  });
  t('params: only adopted sports are written, the rest of stack.json is kept', () => {
    const S = { version: 'blend-1', stacks: { cbb: { 'model+market': { b: [0, .1, .9] } } }, gap: {} };
    const R = { sports: { nba: { adopt: true, fit: [0.01, 0.1, 0.95], train: 720, scores: { today: { n: 480 }, blend: { n: 480 } }, boot: { lo: -.01, hi: -.001 } }, soccer: { adopt: false } } };
    const J = M.params(R, S, '2026-12-09');
    assert.deepStrictEqual(J.stacks.nba['model+market'].b, [0.01, 0.1, 0.95]); assert.deepStrictEqual(J.stacks.cbb, S.stacks.cbb);
    assert.ok(!J.stacks['soccer:home']); assert.strictEqual(J.generated, '2026-12-09');
  });
  t('soccer: per-outcome stacks renormalised, scored three-way', () => {
    const so = rows.map(r => { const ph = r.market * .75, pa = (1 - r.market) * .75; const m = { home: ph, draw: .25, away: pa };
      const mm = { home: r.v1 * .75, draw: .25, away: (1 - r.v1) * .75 }; return { date: r.date, y: r.y ? 'home' : (rnd() < .3 ? 'draw' : 'away'), v1: mm, v2: mm, market: m, open: null } });
    const X = M.soccer(so, false, { stacks: {} });
    assert.strictEqual(X.held, 480); assert.ok(X.fit.home && X.fit.draw && X.fit.away); assert.strictEqual(X.scores.blend.n, 480);
    assert.strictEqual(X.open.n, 0);
  });
  t('a plain mix is saved as { mix } and blend.stack reads it (mix 0 = the market alone)', () => {
    const R = { sports: { nba: { adopt: true, chosen: 'mix', mix: 0, fit: [0, .1, .9], train: 720, scores: { today: { n: 480 }, blend: { n: 480 } }, boot: null } } };
    const J = M.params(R, { stacks: {} }, '2026-12-09'), g = J.stacks.nba['model+market'];
    assert.strictEqual(g.mix, 0); assert.ok(!g.b);
    const BL = require(path.join(__dirname, '..', 'model', 'blend.js'));
    assert.deepStrictEqual(BL.stack('nba', { model: .62, market: .55 }, () => 9, J).p, .55);
    assert.ok(Math.abs(BL.stack('nba', { model: .6, market: .5 }, () => 9, { stacks: { nba: { 'model+market': { mix: .2 } } } }).p - .52) < 1e-12);
    assert.strictEqual(BL.stack('nba', { model: .6, market: .5, espn: .4 }, () => 9, J).blend, 'default', 'ESPN present: a different input set');
  });
  t('the form is chosen on the training games only', () => {
    const X = M.basketball(rows, 'nba', false, { stacks: {} });
    assert.ok(['stack', 'mix'].includes(X.chosen)); assert.strictEqual(X.choice.inner.stack.n, 180);
    assert.deepStrictEqual(X.scores.blend, X.chosen === 'mix' ? X.scores.linear : X.scores.stack);
  });
  console.log(`\n${n} passed, 0 failed`);
})().catch(e => { console.error(e); process.exit(1) });
