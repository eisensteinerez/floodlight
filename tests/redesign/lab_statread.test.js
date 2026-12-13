// statread.js (flRead.describe): the one source of statistical wording. Counts, pushes, did-not-play games, tone,
// small samples, model and market lines, yes/no markets, and the words a page may never show.
// Run: node tests/redesign/lab_statread.test.js
const assert = require('assert');
const R = require('../../statread.js');

let n = 0, failed = 0;
function t(name, fn) { try { fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.stack || e.message).split('\n').slice(0, 4).join('\n   ')) } }

t('counts: hits, misses, a push left out of the rate, did-not-play games left out entirely', () => {
  const d = R.describe({ values: [5, 2, 3, null, 4, 3.5, 1], line: 3.5, side: 'over' });
  assert.strictEqual(d.n, 6); assert.strictEqual(d.dnp, 1);
  assert.strictEqual(d.hit, 2); assert.strictEqual(d.miss, 3); assert.strictEqual(d.push, 1); assert.strictEqual(d.dec, 5);
  assert.strictEqual(d.pct, 2 / 5); assert.strictEqual(d.words.rate, '40%'); assert.strictEqual(d.words.count, '2/5');
  assert.strictEqual(d.words.hit, 'Over 3.5 in 2 of 5 games, last 6 (40%) · 1 on the line', 'a push is named, not counted');
  assert.strictEqual(R.describe({ values: [5, 2, 4], line: 3.5, side: 'over' }).words.hit, 'Over 3.5 in 2 of last 3 (67%)');
  assert.strictEqual(d.median, 3.25); assert.strictEqual(Math.round(d.avg * 100) / 100, 3.08);
});

t('under flips hits and misses; the window names the sample', () => {
  const d = R.describe({ values: [5, 2, 3, 4, 1], line: 3.5, side: 'under', window: 'vs PHI' });
  assert.strictEqual(d.hit, 3); assert.strictEqual(d.words.side, 'Under');
  assert.ok(d.words.hit.startsWith('Under 3.5 in 3 of ') && d.words.hit.includes('vs PHI'), d.words.hit);
});

t('tone: over 55% good, under 45% bad, between neutral', () => {
  assert.strictEqual(R.tone(0.6), 'good'); assert.strictEqual(R.tone(0.4), 'bad'); assert.strictEqual(R.tone(0.5), 'neutral'); assert.strictEqual(R.tone(null), 'neutral');
});

t('small samples and no games: flagged in plain words, never a fake rate', () => {
  const s = R.describe({ values: [4, 5, 1], line: 3.5, side: 'over' });
  assert.ok(s.small); assert.strictEqual(s.words.sample, 'Small sample (3 games)');
  const z = R.describe({ values: [], line: 3.5, side: 'over' });
  assert.ok(z.none); assert.strictEqual(z.words.rate, '–'); assert.strictEqual(z.pct, null);
  const big = R.describe({ values: Array.from({ length: 12 }, (_, i) => i), line: 3.5, side: 'over' });
  assert.ok(!big.small); assert.strictEqual(big.words.sample, '');
});

t('model and market: the chosen side, labelled as an estimate and as implied', () => {
  const d = R.describe({ values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], line: 5.5, side: 'under', model: { p: 0.57, mu: 5.2 }, market: 0.48 });
  assert.strictEqual(d.model.p, 0.57); assert.strictEqual(d.model.proj, 5.2);
  assert.match(d.words.model, /^Model estimate 57% under · projection 5\.2$/);
  assert.strictEqual(Math.round(d.market.p * 100), 52, 'the market is turned to the chosen side');
  assert.match(d.words.market, /^Market estimate 52% under$/);   // W6 (Dec 13): the books' no-vig chance is an estimate, not an implied price with the margin left in
  const none = R.describe({ values: [1, 2], line: 1.5, side: 'over' });
  assert.strictEqual(none.model, null); assert.strictEqual(none.words.model, ''); assert.strictEqual(none.words.market, '');
});

t('yes/no markets read as Yes in N of M', () => {
  const d = R.describe({ values: [1, 0, 1, 1, 0], line: 0.5, side: 'over', yes: true });
  assert.strictEqual(d.words.side, 'Yes'); assert.ok(d.words.hit.startsWith('Yes in 3 of '), d.words.hit);
});

t('never the banned phrases', () => {
  const all = [];
  for (const side of ['over', 'under']) for (const vals of [[1, 2, 3], [5, 5, 5, 5, 5, 5, 5, 5, 5, 5], [0, 10, 0, 10, 0, 10, 0, 10, 0, 10]]) {
    const d = R.describe({ values: vals, line: 4.5, side, model: { p: 0.5, mu: 4.5 }, market: 0.5 });
    all.push(...Object.values(d.words));
  }
  const text = all.join(' | ');
  for (const bad of [/loves/i, /hates/i, /coin flip/i, /chance tonight/i, /lock/i, /grade/i]) assert.ok(!bad.test(text), bad + ' in ' + text);
});

console.log(`\n${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
