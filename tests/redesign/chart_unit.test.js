// Unit checks for flchart.js's pure helpers (Agent 2, Dec 12 2026): outcome rules, summary(), DNP, push, Under,
// negatives, zero, the y scale and snap-to-step. Plain node + assert, no browser:  node tests/redesign/chart_unit.test.js
const assert = require('assert'), path = require('path');
global.window = {};
require(path.join(__dirname, '..', '..', 'flchart.js'));
const C = window.flChart;
let n = 0, failed = 0;
const t = (name, fn) => { n++; try { fn() } catch (e) { failed++; console.error('FAIL', name, '\n ', e.message) } };

// ---- outcome
t('over: above the line is a hit, below a miss', () => { assert.strictEqual(C.outcome(4, 3.5, 'over'), 'hit'); assert.strictEqual(C.outcome(3, 3.5, 'over'), 'miss') });
t('under flips hit and miss', () => { assert.strictEqual(C.outcome(4, 3.5, 'under'), 'miss'); assert.strictEqual(C.outcome(3, 3.5, 'under'), 'hit') });
t('exact equality is a push on either side', () => { assert.strictEqual(C.outcome(3, 3, 'over'), 'push'); assert.strictEqual(C.outcome(3, 3, 'under'), 'push') });
t('null is DNP, not zero', () => { assert.strictEqual(C.outcome(null, 3.5, 'over'), 'dnp'); assert.strictEqual(C.outcome(0, 0.5, 'over'), 'miss') });
t('no line: neutral', () => assert.strictEqual(C.outcome(7, null, 'over'), 'neutral'));
t('negatives compare as numbers', () => { assert.strictEqual(C.outcome(-3, -0.5, 'over'), 'miss'); assert.strictEqual(C.outcome(0, -0.5, 'over'), 'hit'); assert.strictEqual(C.outcome(-3, -0.5, 'under'), 'hit') });

// ---- summary: Bane's real last 10 rebounds (oldest first), Sleeper line 3.5
const REB10 = [8, 3, 2, 1, 1, 3, 6, 2, 3, 2];
t('Bane rebounds L10 over 3.5: 2 of 10', () => {
  const s = C.summary(REB10.map(v => ({ v })), 3.5, 'over');
  assert.deepStrictEqual([s.n, s.hit, s.miss, s.push, s.dnp], [10, 2, 8, 0, 0]);
  assert.strictEqual(s.pct, 0.2); assert.strictEqual(+s.avg.toFixed(2), 3.1); assert.strictEqual(s.median, 2.5);
});
t('under on the same games: 8 of 10', () => { const s = C.summary(REB10, 3.5, 'under'); assert.deepStrictEqual([s.hit, s.miss, s.pct], [8, 2, 0.8]) });
t('summary accepts plain numbers or game objects alike', () => assert.deepStrictEqual(C.summary(REB10, 3.5), C.summary(REB10.map(v => ({ v, id: 1 })), 3.5)));
t('DNP excluded from every count, average and median', () => {
  const s = C.summary([8, null, 2, undefined, 3, ''], 3.5, 'over');
  assert.deepStrictEqual([s.n, s.hit, s.miss, s.dnp], [3, 1, 2, 3]); assert.strictEqual(s.avg, 13 / 3); assert.strictEqual(s.median, 3);
});
t('a push counts in n but not in pct', () => {
  const s = C.summary([3, 3, 4, 2], 3, 'over');
  assert.deepStrictEqual([s.n, s.hit, s.miss, s.push], [4, 1, 1, 2]); assert.strictEqual(s.pct, 0.5);
});
t('all pushes: pct is null, not 0 or NaN', () => assert.strictEqual(C.summary([3, 3], 3).pct, null));
t('no line: pct null, avg and median still real', () => { const s = C.summary([1, 2, 6]); assert.strictEqual(s.pct, null); assert.strictEqual(s.avg, 3); assert.strictEqual(s.median, 2); assert.strictEqual(s.hit, 0) });
t('no games: nothing invented', () => assert.deepStrictEqual(C.summary([], 3.5), { n: 0, hit: 0, miss: 0, push: 0, dnp: 0, live: 0, pct: null, avg: null, median: null, line: 3.5, side: 'over' }));
t('only DNPs: n 0, avg null', () => { const s = C.summary([null, null], 1.5); assert.strictEqual(s.n, 0); assert.strictEqual(s.dnp, 2); assert.strictEqual(s.avg, null) });
t('zero is a real value (a miss over 0.5, a hit under)', () => { assert.strictEqual(C.summary([0, 0, 1], 0.5, 'over').hit, 1); assert.strictEqual(C.summary([0, 0, 1], 0.5, 'under').hit, 2) });
t('negatives: plus/minus over -0.5', () => { const s = C.summary([-12, 4, 9, -3, 0, 15, -7, 2, -18, 6], -0.5, 'over'); assert.deepStrictEqual([s.hit, s.miss], [6, 4]); assert.strictEqual(s.avg, -0.4); assert.strictEqual(s.median, 1) });
t('line given as a string is read as a number', () => assert.strictEqual(C.summary([4, 3], '3.5').hit, 1));
t('side other than under means over', () => assert.strictEqual(C.summary([4, 3], 3.5, 'whatever').side, 'over'));

// ---- snap
t('snap to 0.5', () => { assert.strictEqual(C.snap(3.74, 0.5), 3.5); assert.strictEqual(C.snap(3.76, 0.5), 4); assert.strictEqual(C.snap(17.25, 0.5), 17.5) });
t('snap to 1 and to 0.25 without float dust', () => { assert.strictEqual(C.snap(2.6, 1), 3); assert.strictEqual(C.snap(0.1 + 0.2, 0.25), 0.25); assert.strictEqual(C.snap(0.7, 0.1), 0.7) });
t('snap negatives', () => { assert.strictEqual(C.snap(-0.74, 0.5), -0.5); assert.strictEqual(C.snap(-2.3, 1), -2) });
t('snap with a bad step falls back to 0.5', () => assert.strictEqual(C.snap(3.3, 0), 3.5));

// ---- scale
t('scale starts at 0 and reaches the max', () => { const s = C.scale(REB10, 3.5); assert.strictEqual(s.lo, 0); assert.ok(s.hi >= 8); assert.strictEqual(s.ticks[0], 0); assert.ok(s.ticks.includes(s.hi)) });
t('scale ticks are evenly spaced and integer for integer stats', () => { const s = C.scale(REB10, 3.5); s.ticks.forEach((v, i) => { assert.ok(Number.isInteger(v)); if (i) assert.strictEqual(+(v - s.ticks[i - 1]).toFixed(6), s.step) }) });
t('the line never sits on the top edge', () => { const s = C.scale([2, 3, 4], 8); assert.ok(s.hi > 8, 'hi ' + s.hi) });
t('the scale covers a line above every value', () => { const s = C.scale([1, 2], 24.5); assert.ok(s.hi >= 24.5) });
t('negatives extend the scale below zero with room', () => { const s = C.scale([-18, 15], -0.5, 4, 240); assert.ok(s.lo < -18); assert.ok(s.ticks.includes(0)); assert.ok(s.hi >= 15) });
t('all zeros and no line: a usable scale, not 0..0', () => { const s = C.scale([0, 0, 0], null); assert.ok(s.hi > 0) });
t('nulls ignored by the scale', () => { const s = C.scale([null, 2, null], null); assert.ok(s.hi >= 2 && s.hi <= 4) });
t('big numbers get round steps', () => { const s = C.scale([75, 86, 90, 112], 95.5); assert.ok([10, 20, 25, 50].includes(s.step), 'step ' + s.step) });

// ---- number display
t('num: integers, decimals, true minus', () => { assert.strictEqual(C.num(8), '8'); assert.strictEqual(C.num(3.5), '3.5'); assert.strictEqual(C.num(0.43), '0.43'); assert.strictEqual(C.num(-12), '−12'); assert.strictEqual(C.num(null), '–'); assert.strictEqual(C.num(-0), '0') });
t('val: DNP stays null, numbers stay numbers', () => { assert.strictEqual(C.val(null), null); assert.strictEqual(C.val(''), null); assert.strictEqual(C.val('7'), 7); assert.strictEqual(C.val(0), 0); assert.strictEqual(C.val(NaN), null) });

// ---- mini keeps its API
t('mini still renders bars and an outlined DNP stub', () => { const s = C.mini([3, null, 5], { line: 3.5 }); assert.ok(s.startsWith('<svg class="flm"')); assert.ok(s.includes('flm-dnp')); assert.ok(s.includes('flm-hit')); assert.ok(s.includes('flm-miss')) });

// ---- one decimal rule per stat (Dec 13 brief 6.4: "3" beside "3.8" came from a formatter that dropped trailing zeros)
t('whole-number stats stay whole', () => { assert.strictEqual(C.decimals([8, 3, 2, 0]), 0); assert.strictEqual(C.fmtValue(3, 0), '3') });
t('a stat with decimals gives every value the same decimals: 3.0 beside 3.8', () => {
  const dp = C.decimals([3, 3.8, 4.25]); assert.strictEqual(dp, 2, 'small figures keep the two decimals they need');
  assert.strictEqual(C.decimals([12.3, 8, 15]), 1, 'figures of 10 or more: one decimal');
  assert.deepStrictEqual([3, 3.8].map(v => C.fmtValue(v, C.decimals([3, 3.8]))), ['3.0', '3.8']);
});
t('decimals reads game objects and skips DNPs', () => assert.strictEqual(C.decimals([{ v: 3 }, { v: null }, { v: 2.5 }]), 1));
t('averages always carry one decimal', () => { assert.strictEqual(C.avg(3), '3.0'); assert.strictEqual(C.avg(3.14), '3.1'); assert.strictEqual(C.avg(null), '–') });
t('negative values use a true minus, never "−0"', () => { assert.strictEqual(C.fmtValue(-2.5, 1), '−2.5'); assert.strictEqual(C.fmtValue(-0.01, 1), '0.0') });
t('innings in thirds: 6⅓ is 6.1, 5⅔ is 5.2, 7 is 7.0', () => { assert.strictEqual(C.innings(6 + 1 / 3), '6.1'); assert.strictEqual(C.innings(5 + 2 / 3), '5.2'); assert.strictEqual(C.innings(7), '7.0') });

// ---- special games are never counted
t('a live game and a postponed one are left out of every count', () => {
  const s = C.summary([{ v: 5 }, { v: 2 }, { v: 12, live: true }, { v: null, status: 'postponed' }, { v: 4, status: 'suspended' }, { v: null }], 3.5);
  assert.deepStrictEqual([s.n, s.hit, s.miss, s.live, s.dnp], [2, 1, 1, 1, 3]); assert.strictEqual(s.pct, 0.5); assert.strictEqual(s.avg, 3.5);
});
t('a push is out of the denominator', () => { const s = C.summary([3, 3, 4, 2], 3); assert.deepStrictEqual([s.hit, s.miss, s.push, s.pct], [1, 1, 2, 0.5]) });

// ---- the DNP join: "L10" is ten games played; the games missed in that stretch are drawn beside them
const P = [5, 6, 7].map(d => ({ id: 'g' + d, date: `2026-11-0${d}T00:00:00`, v: d }));
const M = [{ id: 'm4', date: '2026-11-04T00:00:00', v: null, dnp: true }, { id: 'm55', date: '2026-11-05T12:00:00', v: null, dnp: true }, { id: 'm8', date: '2026-11-08T00:00:00', v: null, dnp: true, reason: 'Roster status now: Out' }];
t('withMissed: only the missed games inside the window, oldest first, values null', () => {
  const g = C.withMissed(P, M); assert.deepStrictEqual(g.map(x => x.id), ['g5', 'm55', 'g6', 'g7']); assert.strictEqual(g[1].v, null);
  assert.strictEqual(C.summary(g, 4.5).n, 3, 'the played games are still the sample');
});
t('withMissed latest: the games missed after the newest one too (a player out right now)', () => assert.deepStrictEqual(C.withMissed(P, M, { latest: true }).map(x => x.id), ['g5', 'm55', 'g6', 'g7', 'm8']));
t('withMissed: nothing missed, nothing changed', () => { assert.deepStrictEqual(C.withMissed(P, []), P); assert.deepStrictEqual(C.withMissed(P, undefined), P) });
t('mini: three-stop gradients from the tokens, a dashed DNP', () => { const s = C.mini([3, null, 5], { line: 3.5 }); assert.ok(/<stop class="flm-s flm-hit m"/.test(s)); assert.ok(/fill="url\(#flm\d+-hit\)"/.test(s)) });

console.log(`${n - failed}/${n} passed`);
if (failed) process.exit(1);
