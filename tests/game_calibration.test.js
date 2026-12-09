// tools/game_calibration.mjs: reliability buckets, and a map that is kept only when it wins on held-out games.
// Run: node tests/game_calibration.test.js
const assert = require('assert'), path = require('path');
(async () => {
  const G = await import(path.join(__dirname, '..', 'tools', 'game_calibration.mjs'));
  let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };
  t('reliability: ten ranges, counts add up, said and happened per range', () => {
    const R = G.reliability([.05, .15, .15, .95, .99], [0, 1, 0, 1, 1]);
    assert.strictEqual(R.length, 10); assert.strictEqual(R.reduce((a, b) => a + b.n, 0), 5);
    assert.strictEqual(R[1].n, 2); assert.strictEqual(R[1].rate, .5); assert.ok(Math.abs(R[1].said - .15) < 1e-12);
    assert.strictEqual(R[9].n, 2); assert.strictEqual(R[4].n, 0); assert.strictEqual(R[4].rate, null);
  });
  t('an overconfident model gets a map that wins on the held-out games; a calibrated one does not', () => {
    let s = 3; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 };
    const rows = (sharp) => Array.from({ length: 1500 }, (_, i) => { const p = .2 + .6 * r(), y = r() < p ? 1 : 0, said = sharp ? Math.min(.98, Math.max(.02, .5 + (p - .5) * 1.8)) : p;
      return { date: new Date(Date.UTC(2025, 0, 1) + i * 36e5 * 6).toISOString().slice(0, 10), y, market: p, v1: said, v2: said } });
    const over = G.basketball(rows(true), 'nba', false), fair = G.basketball(rows(false), 'nba', false);
    assert.ok(over.fit.chosen, over.fit.reason); assert.ok(over.scores.recal.logLoss < over.scores.model.logLoss);
    assert.ok(!fair.fit.chosen || fair.scores.recal.logLoss <= fair.scores.model.logLoss + 1e-3);
  });
  console.log(`\n${n} passed, 0 failed`);
})().catch(e => { console.error(e); process.exit(1) });
