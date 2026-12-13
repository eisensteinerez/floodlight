// W6 (Dec 13 2026): pins the rules written in docs/definitions.md for statread.js, recordmath.js and fmt.js, and the
// Model estimate audit: flRead.estimate is the same number edge.js propPick publishes (Home, Prop Board, Predictions).
// Run: node --test tests/redesign/trust_definitions.test.js
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..');
global.window = global; global.location = { search: '' };
global.flCore = require(path.join(ROOT, 'core.js'));
require(path.join(ROOT, 'model/base.js')); require(path.join(ROOT, 'model/props.js')); require(path.join(ROOT, 'model/calibrate.js'));
require(path.join(ROOT, 'meter.js'));
const CALP = JSON.parse(fs.readFileSync(path.join(ROOT, 'model/params/calibration.json'), 'utf8'));
window.flModel.calibrate.setParams(CALP);
require(path.join(ROOT, 'edge.js'));
const R = require(path.join(ROOT, 'statread.js')), RM = require(path.join(ROOT, 'recordmath.js')), F = require(path.join(ROOT, 'fmt.js'));
const LB = require(path.join(ROOT, 'tests/fixtures/lab_board')), REAL = require(path.join(ROOT, 'tests/fixtures/real_players'));

test('historical percentage: hits over hits plus misses; a push and a DNP are left out of the denominator', () => {
  const d = R.describe({ values: [5, 2, 3.5, null, undefined, 4, 1], line: 3.5, side: 'over' });
  assert.deepStrictEqual([d.n, d.dnp, d.hit, d.miss, d.push, d.dec], [5, 2, 2, 2, 1, 4]);
  assert.strictEqual(d.pct, 0.5); assert.strictEqual(d.words.count, '2/4');
  // a DNP is never a zero: the average and median count played games only
  assert.strictEqual(d.avg, (5 + 2 + 3.5 + 4 + 1) / 5); assert.strictEqual(d.median, 3.5);
});

test('median: the middle value, or the mean of the two middle values for an even count', () => {
  assert.strictEqual(R.median([4, 1, 3, 2]), 2.5); assert.strictEqual(R.median([7, 1, 3]), 3); assert.strictEqual(R.median([]), null);
});

test('percentages: one rule, Math.round(x * 100), half up, whole numbers', () => {
  assert.strictEqual(R.pct(2 / 3), '67%'); assert.strictEqual(R.pct(1 / 8), '13%'); assert.strictEqual(R.pct(0.005), '1%'); assert.strictEqual(R.pct(0.994), '99%');
  assert.strictEqual(R.pctNum(0.645), Math.round(0.645 * 100)); assert.strictEqual(R.pct(null), '–');
  // the Edge is each chance rounded first, then the difference (docs/props-ranking-fields.md, msg-22)
  const p = window.flEdge.propPick(LB.board('nba').rows.find(r => r.offers.some(o => o.pOver != null)) || LB.board('nba').rows[0], 'nba');
  if (p && p.market != null) assert.strictEqual(p.edge, R.pctNum(p.ours) - R.pctNum(p.market));
});

test('summary statistics: one decimal always (no "3" beside "3.8"); values and lines as recorded', () => {
  assert.strictEqual(R.dec1(3), '3.0'); assert.strictEqual(R.dec1(3.04), '3.0'); assert.strictEqual(R.dec1(3.85), '3.9'); assert.strictEqual(R.dec1(null), '–');
  assert.strictEqual(R.describe({ values: [3, 3, 3, 3], line: 2.5 }).words.avg, 'Average 3.0 · median 3.0');
  assert.strictEqual(F.avg(19.25), '19.3'); assert.strictEqual(F.line(25), '25'); assert.strictEqual(F.line(3.5), '3.5');
  assert.strictEqual(F.stat(0.4, 'xg'), '0.40'); assert.strictEqual(F.stat(7, 'reb'), '7'); assert.strictEqual(F.stat(31.6, 'fs'), '31.6');
});

test('head-to-head: the caller passes only the games against that opponent, and the words name the window', () => {
  const games = [{ v: 6, o: 'PHI' }, { v: 2, o: 'BOS' }, { v: 4, o: 'PHI' }, { v: null, o: 'PHI' }, { v: 1, o: 'PHI' }];
  const d = R.describe({ values: games.filter(g => g.o === 'PHI').map(g => g.v), line: 3.5, side: 'over', window: 'vs PHI' });
  assert.deepStrictEqual([d.n, d.dnp, d.hit, d.dec], [3, 1, 2, 3]);
  assert.strictEqual(d.words.hit, 'Over 3.5 in 2 of 3 games, vs PHI (67%)');
});

test('the displayed side: the market and the model are turned to the side shown; history is worded as history', () => {
  const d = R.describe({ values: [1, 2, 6, 7], line: 3.5, side: 'under', model: { p: 0.41 }, market: 0.55 });
  assert.strictEqual(d.words.side, 'Under'); assert.strictEqual(R.pct(d.market.p), '45%');
  assert.strictEqual(d.words.model, 'Model estimate 41% under'); assert.strictEqual(d.words.market, 'Market estimate 45% under');
  assert.match(d.words.hit, /^Under 3\.5 in 2 of last 4/);
  for (const w of Object.values(d.words)) assert.doesNotMatch(w, /tonight|will|lock|loves|hates|on fire|heating|ice cold|coin flip|confidence/i);
});

test('Model estimate: flRead.estimate equals the chance edge.js publishes, on every fixture board row, and Over + Under = 100%', () => {
  let n = 0;
  for (const sp of ['nba', 'nhl', 'nfl', 'mlb']) {
    let b; try { b = LB.board(sp) } catch { continue }
    for (const r of b.rows || []) {
      const p = window.flEdge.propPick(r, sp); if (!p) continue; n++;
      const o = { line: r.line, yes: p.yes, stat: r.k, sport: sp, opp: r.opp };
      const same = R.estimate(p.games, { ...o, side: p.side }), other = R.estimate(p.games, { ...o, side: p.side === 'over' ? 'under' : 'over' });
      assert.strictEqual(same.p, p.ours, `${sp} ${r.player} ${r.k} ${r.line}`);
      assert.ok(Math.abs(same.p + other.p - 1) < 1e-12);
      assert.strictEqual(same.lean, p.side);
    }
  }
  assert.ok(n >= 40, `rows checked: ${n}`);
});

test('Model estimate audit: the Lab used to skip calibration; for NBA 3-pointers a raw 61% is published as 65%', () => {
  const cal = window.flModel.calibrate.pickSide(CALP, 'prop:nba:3pm', 0.61, 30);
  assert.strictEqual(cal.method, 'isotonic'); assert.strictEqual(R.pct(cal.p), '65%');
  // Desmond Bane rebounds 3.5 (real Dec 12 log): the raw meter reads 58% under, the published estimate 59%
  const bane = REAL.byName('Desmond Bane'), games = bane.games.filter(g => g.v.reb != null).map(g => ({ v: g.v.reb, home: g.home, min: g.min, opp: g.opp, oppAbbr: g.oppAbbr }));
  const e = R.estimate(games, { line: 3.5, side: 'under', stat: 'reb', sport: 'nba', opp: 'PHI' });
  assert.deepStrictEqual([R.pct(e.raw), R.pct(e.p), e.method], ['58%', '59%', 'temperature']);
});

test('market estimate: the books\' no-vig chance at this exact line, averaged across books', () => {
  assert.strictEqual(R.market([{ line: 3.5, pOver: 0.5 }, { line: 3.5, pOver: 0.6 }, { line: 4.5, pOver: 0.2 }, { line: 3.5 }], 3.5), 0.55);
  assert.strictEqual(R.market([{ line: 4.5, pOver: 0.2 }], 3.5), null);
});

test('record: Wilson 95% range, rolling 30 days and overdue picks leave pushes and voids out', () => {
  const iv = RM.wilson(43, 75); assert.deepStrictEqual(iv.map(x => R.pct(x)), ['46%', '68%']);
  assert.strictEqual(RM.wilson(0, 0), null);
  const now = 1_800_000_000, rows = [{ t: now - 10, result: 'won' }, { t: now - 20, result: 'lost' }, { t: now - 30, result: 'push' }, { t: now - 40, result: 'void' }, { t: now - 40 * 86400, result: 'won' }];
  assert.deepStrictEqual(RM.rolling(rows, now), { n: 2, won: 1, lost: 1, rate: 0.5, days: 30 });
  const late = RM.overdue([{ t: now - 7 * 3600, result: null }, { t: now - 7 * 3600, result: 'push' }, { t: now - 7 * 3600, result: 'void' }, { t: now - 3600, result: null }], now);
  assert.strictEqual(late.length, 1);
  assert.strictEqual(R.pct(RM.breakEven([RM.dec(-110)])), '52%'); assert.strictEqual((RM.breakEven([RM.dec(-110)]) * 100).toFixed(1), '52.4');
});

test('fmt: plural grammar, one "ago" rule, vs/@ for home and away, game days never shifted by time zone', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  assert.strictEqual(F.ago(now - 30e3, now), 'just now'); assert.strictEqual(F.ago(now - 60 * 60e3, now), '1 hour ago'); assert.strictEqual(F.ago(now - 125 * 60e3, now), '2 hours ago');
  assert.strictEqual(F.ago(now - 2 * 60e3, now), '2 minutes ago'); assert.strictEqual(F.ago((now - 3 * 86400e3) / 1000, now), '3 days ago');
  assert.strictEqual(F.plural(1, 'push', 'pushes'), '1 push'); assert.strictEqual(F.plural(0, 'void'), '0 voids');
  assert.strictEqual(F.vs(true), 'vs'); assert.strictEqual(F.vs(false), '@'); assert.strictEqual(F.vs(null), 'vs');
  assert.strictEqual(F.matchup('ORL', 'PHI', false), 'ORL @ PHI'); assert.strictEqual(F.matchup('ORL', 'PHI', null), 'ORL vs PHI'); assert.strictEqual(F.matchup('', 'BOS', true), 'vs BOS');
  const d = F.gameDay('2026-12-11T00:00:00'); assert.deepStrictEqual([d.getFullYear(), d.getMonth(), d.getDate()], [2026, 11, 11]);
  assert.match(F.time(now), /^\d{1,2}:\d\d [AP]M( \S+)?$/);
});

test('one path: edge.js propPick takes its Model estimate from flRead.estimate and keeps no copy of the steps', () => {
  const src = fs.readFileSync(path.join(ROOT, 'edge.js'), 'utf8');
  assert.match(src, /flRead\?\.estimate\(/);
  assert.doesNotMatch(src, /calibrate\.pickSide|\.pickSide\(/, 'edge.js must not run the calibration map itself');
  // a stand-in estimate flows straight through: whatever flRead says is what Home, the Prop Board and Predictions show
  const real = window.flRead.estimate; let calls = 0;
  window.flRead.estimate = (g, o) => { calls++; return { ...real(g, o), lean: 'under', pLean: 0.6123, side: 'under' } };
  try {
    const r = LB.board('nba').rows[0], p = window.flEdge.propPick(r, 'nba');
    assert.strictEqual(calls, 1); assert.strictEqual(p.side, 'under'); assert.strictEqual(p.ours, 0.6123); assert.strictEqual(p.heat, 61);
  } finally { window.flRead.estimate = real }
});

test('a board read before the calibration maps arrive waits for them, so Home never shows the raw 82% beside the Lab\'s 84%', async () => {
  const C = window.flModel.calibrate, real = window.flBoardFetch, store = new Map();
  global.localStorage = global.localStorage || { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  global.document = global.document || { dispatchEvent() {} }; global.CustomEvent = global.CustomEvent || class { constructor(t, o) { this.type = t; this.detail = o?.detail } };
  window.flBoardFetch = async () => JSON.parse(JSON.stringify(LB.board('nba')));
  C.setParams(null); setTimeout(() => C.setParams(CALP), 150);
  try {
    const b = await window.flEdge.board('nba', true), d = b.picks.find(p => p.name === 'Anthony Davis' && p.k === 'reb');
    assert.strictEqual(b.cal, true); assert.strictEqual(R.pct(d.ours), '84%'); assert.strictEqual(R.pct(d.raw), '82%');
  } finally { window.flBoardFetch = real; C.setParams(CALP) }
});
