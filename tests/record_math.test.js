// Prompt 9: the record's arithmetic (recordmath.js): Wilson interval, bootstrap ROI, break-even, favourite baseline,
// version filter, picks waiting too long, the rolling 30 days. Run: node tests/record_math.test.js
const assert = require('assert'), R = require('../recordmath.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };
const near = (a, b, e = 5e-4) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

t('Wilson: 84 of 133 is about 54.7% to 70.9% (the brief\'s arithmetic)', () => { const [lo, hi] = R.wilson(84, 133); near(lo, 0.5472, 1e-3); near(hi, 0.7086, 1e-3) });
t('Wilson: 0 of 10 runs from 0 to z²/(n + z²)', () => { const [lo, hi] = R.wilson(0, 10); assert.strictEqual(lo, 0); near(hi, 3.8416 / 13.8416) });
t('Wilson: 10 of 10 tops out at 1 and nothing graded has no range', () => { assert.strictEqual(R.wilson(10, 10)[1], 1); assert.strictEqual(R.wilson(0, 0), null) });
t('break-even at -110 is 52.4%, at +100 is 50%', () => { near(R.breakEven([R.dec(-110)]), 0.52381); near(R.breakEven([R.dec(100)]), 0.5); near(R.breakEven([R.dec(-110), R.dec(100)]), (0.52381 + 0.5) / 2) });
t('dec: a saved price wins over the market chance; no price and no market is null', () => { near(R.dec(-200, 0.4), 1.5); near(R.dec(null, 0.5), 2); assert.strictEqual(R.dec(null, null), null); assert.strictEqual(R.breakEven([]), null) });
t('bootstrap ROI: same record, same range; it contains the ROI; constant profits give a point', () => {
  const p = [...Array(40)].map((_, i) => i % 5 < 3 ? 0.909 : -1), roi = p.reduce((a, b) => a + b, 0) / p.length;
  const a = R.roiInterval(p), b = R.roiInterval(p); assert.deepStrictEqual(a, b); assert.ok(a[0] < roi && roi < a[1], `${a} around ${roi}`);
  assert.deepStrictEqual(R.roiInterval(Array(30).fill(-1)), [-1, -1]); assert.strictEqual(R.roiInterval([1]), null);
  const w = R.roiInterval(p.slice(0, 10)), wide = w[1] - w[0], narrow = a[1] - a[0]; assert.ok(wide > narrow, 'fewer picks, wider range');
});
t('favourite: the side with the higher market chance; pH for football; a tie or no market has none', () => {
  assert.strictEqual(R.favourite({ home: 0.4, draw: 0.25, away: 0.35 }), 'home'); assert.strictEqual(R.favourite({ pH: 0.3 }), 'away');
  assert.strictEqual(R.favourite({ home: 0.5, away: 0.5 }), null); assert.strictEqual(R.favourite(null), null);
});
t('favourite baseline counts only graded games with a saved market', () => {
  const g = [{ result: 'won', actual: 'home', market: { home: 0.6, away: 0.4 } }, { result: 'lost', actual: 'away', market: { pH: 0.7 } },
    { result: 'won', actual: 'draw', market: { home: 0.3, draw: 0.4, away: 0.3 } }, { result: 'won', actual: 'home', market: null }, { result: 'push', actual: 'draw', market: { home: 0.5, away: 0.4 } }];
  assert.deepStrictEqual(R.favBaseline(g), { n: 3, won: 2, missing: 1, rate: 2 / 3 });
});
t('versions: picks without one are "before versioning", listed last; the filter keeps one version', () => {
  const rows = [{ raw: { modelInfo: { model_version: 'soccer-server-1' } } }, { modelInfo: { model_version: 'props-meter-1+cal-1' } }, { raw: {} }, { raw: { modelInfo: { model_version: 'soccer-server-1' } } }];
  assert.deepStrictEqual(R.versions(rows), [['props-meter-1+cal-1', 1], ['soccer-server-1', 2], ['before versioning', 1]]);
  assert.strictEqual(R.byVersion(rows, 'soccer-server-1').length, 2); assert.strictEqual(R.byVersion(rows, R.BEFORE).length, 1); assert.strictEqual(R.byVersion(rows, 'all').length, 4);
});
t('overdue: started over 6 hours ago with no hit, miss, push or void; upcoming never', () => {
  const now = 1e9, h = 3600, rows = [{ t: now - 7 * h, result: null, state: 'pending' }, { t: now - 5 * h, result: null, state: 'pending' }, { t: now - 8 * h, result: 'unknown', why: 'no box score' },
    { t: now - 9 * h, result: 'won' }, { t: now - 9 * h, result: 'void' }, { t: now - 9 * h, result: null, raw: { upcoming: true } }];
  const xs = R.overdue(rows, now); assert.strictEqual(xs.length, 2); assert.strictEqual(xs[0].why, 'no box score');
});
t('rolling 30 days: only graded picks in the window, with their count', () => {
  const now = 1e9, d = 86400, rows = [{ t: now - d, result: 'won' }, { t: now - 29 * d, result: 'lost' }, { t: now - 31 * d, result: 'won' }, { t: now - d, result: 'push' }, { t: now + d, result: 'won' }];
  assert.deepStrictEqual(R.rolling(rows, now), { n: 2, won: 1, lost: 1, rate: 0.5, days: 30 });
});
t('tiers are the record\'s 25 / 100', () => { assert.deepStrictEqual([24, 25, 99, 100].map(R.tier), ['early', 'small', 'small', 'full']) });
console.log(`${n} passed`);
