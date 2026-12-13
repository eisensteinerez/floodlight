// Prompt 7: props model v2. Distribution choice, over/under/push, calibration, the side-selection fix, the breakdown.
// Run: node tests/props_v2.test.js
const path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
global.window = global;
global.document = { hidden: false, documentElement: {}, addEventListener() {}, dispatchEvent() {} };
global.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o?.detail } };
const disk = new Map(); global.localStorage = { getItem: k => disk.has(k) ? disk.get(k) : null, setItem: (k, v) => disk.set(k, String(v)), removeItem: k => disk.delete(k) };
global.location = { search: '', hash: '' };
for (const f of ['core.js', 'model/base.js', 'model/props.js', 'meter.js', 'market.js', 'labcore.js', 'statread.js', 'edge.js']) require(path.join(ROOT, f));
const P = window.flModel.props, E = window.flEdge, K = window.flLabCore;

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('ok', name) } catch (e) { fail++; console.log('FAIL', name, '\n  ', e.message) } };

// newest first, the shape edge.js gives the meter: [v, home, min, opp, oppAbbr, date]
const row = (vals, line, side, mOver, k = 'pts') => ({ player: 'Test Player', k, label: 'Points', line, side, team: 'AAA', opp: 'BBB',
  games: vals.map((v, i) => [v, i % 2, 32, 'Team B', 'BBB', new Date(Date.UTC(2026, 11, 7) - (i + 1) * 2 * 864e5).toISOString().slice(0, 10)]),
  offers: mOver == null ? [] : [{ book: 'x', line, pOver: mOver }, { book: 'y', line, pOver: mOver }] });
const PTS = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30, 21, 34];

t('the side is the one the model prefers, never chosen by comparing with the market', () => {
  // the model leans over 24.5 (about 3 in 4); the market leans over even harder (90%): the pick stays Over, with a negative edge
  const p = E.propPick(row(PTS, 24.5, 'over', .9), 'nba');
  assert.strictEqual(p.side, 'over');
  assert.ok(p.ours > .5, 'our chance is for the side the model prefers');
  assert.ok(p.edge < 0, `the edge is honest when the market is keener (${p.edge})`);
  // the board ranked Under; the model prefers Over: the model wins, with or without a market
  assert.strictEqual(E.propPick(row(PTS, 24.5, 'under', .9), 'nba').side, 'over');
  assert.strictEqual(E.propPick(row(PTS, 24.5, 'under', null), 'nba').side, 'over');
  // a line the model thinks is too high: Under, whatever the market says
  assert.strictEqual(E.propPick(row(PTS, 30.5, 'over', .2), 'nba').side, 'under');
});

t('the code does not flip a pick by comparing our chance with the market', () => {
  const src = require('fs').readFileSync(path.join(ROOT, 'edge.js'), 'utf8');
  assert.ok(!/J\.p\s*<\s*market/.test(src), 'edge.js still flips the side when our chance is below the market');
});

t('breakdown rows still add up to the supported edge', () => {
  const p = E.propPick(row(PTS, 24.5, 'over', .6), 'nba');
  const b = K.breakdown(p.edge, [[.8, 'Small sample'], [.9, 'Questionable on the injury report'], [.95, 'Stale price']]);
  assert.strictEqual(b.raw + b.rows.reduce((a, r) => a + r.pts, 0), b.edge);
});

const gs = vs => vs.map((v, i) => ({ v, home: i % 2 === 0, min: 30, opp: 'Team B', date: new Date(Date.UTC(2026, 11, 7) - (i + 1) * 2 * 864e5).toISOString().slice(0, 10) }));
const w1 = n => Array(n).fill(1);

t('the spread is chosen from the numbers: overdispersed counts negative binomial, low counts Poisson, the rest normal', () => {
  const over = [0, 1, 0, 6, 0, 2, 9, 1, 0, 5, 0, 1, 7, 0, 2];   // mean 2.3, variance about 8
  assert.strictEqual(P.chooseDist(over, w1(over.length)).dist, 'negbin');
  const pois = [1, 2, 1, 0, 2, 1, 3, 1, 2, 0, 1, 2];               // mean 1.3, variance under the mean: Poisson
  assert.strictEqual(P.chooseDist(pois, w1(pois.length)).dist, 'poisson');
  assert.strictEqual(P.chooseDist(PTS, w1(PTS.length)).dist, 'normal');               // points: less spread than the mean
  assert.strictEqual(P.chooseDist([31.5, 28.2, 22.9, 30.1], w1(4)).dist, 'normal');  // not whole numbers (fantasy points)
  assert.strictEqual(P.chooseDist(over, w1(over.length), 'normal').dist, 'normal');   // a fitted family can name one
  // the reading uses it
  assert.strictEqual(P.judge2(gs(over), { line: 1.5, side: 'over', stat: 'x' }).dist, 'negbin');
});

t('over + under + push = 1, and a half line never pushes', () => {
  const sets = { normal: PTS, negbin: [0, 1, 0, 6, 0, 2, 9, 1, 0, 5, 0, 1, 7, 0, 2], poisson: [1, 2, 1, 0, 2, 1, 3, 1, 2, 0, 1, 2] };
  for (const [want, vs] of Object.entries(sets)) for (const line of [0, 1, 2, 3, 5, 22, 27, 30, 1.5, 27.5]) for (const side of ['over', 'under']) {
    const j = P.judge2(gs(vs), { line, side, stat: 'x' }); if (!j) continue;
    assert.strictEqual(j.dist, want);
    assert.ok(Math.abs(j.p_over + j.p_under + j.p_push - 1) < 1e-12, `${want} ${line}: ${j.p_over + j.p_under + j.p_push}`);
    assert.ok(j.p_push >= 0 && j.p_over >= 0 && j.p_under >= 0);
    if (!Number.isInteger(line)) assert.strictEqual(j.p_push, 0);
    // p is the side's chance when it is not a push
    assert.ok(Math.abs(j.p - (side === 'over' ? j.p_over : j.p_under) / (1 - j.p_push)) < 1e-9);
  }
  assert.ok(P.judge2(gs(PTS), { line: 27, side: 'over', stat: 'pts' }).p_push > .05, 'a whole-number line near the average pushes sometimes');
  // the distributions themselves
  const T = P.tri({ dist: 'negbin', r: 3 }, 4, 0, 4, true); assert.ok(Math.abs(T.over + T.under + T.push - 1) < 1e-12);
  const N = P.tri({ dist: 'normal' }, 20, 5, 20, true); assert.ok(Math.abs(N.over - N.under) < 1e-12 && N.push > 0);
});

t('calibration only reshapes, never reorders, and is off without a fit on 200+ outcomes', () => {
  const ps = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
  for (const c of [{ a: .1, b: .6 }, { a: -.2, b: 1.3 }, { a: 0, b: 1 }]) { const q = ps.map(p => P.platt(p, c)); for (let i = 1; i < q.length; i++) assert.ok(q[i] > q[i - 1]) }
  assert.strictEqual(P.platt(.7, null), .7);
  assert.strictEqual(P.platt(.7, { a: 0, b: -1 }), .7, 'a reversing fit is ignored');
  assert.strictEqual(P.judge2(gs(PTS), { line: 27.5, side: 'over', stat: 'pts' }).calibrated, false);
  assert.strictEqual(P.judge2(gs(PTS), { line: 27.5, side: 'over', stat: 'pts', params: { calib: { a: .1, b: 1.2, n: 250 } } }).calibrated, true);
  // the fitted file: every calibration kept was fitted on 200+ outcomes
  const fitted = require(path.join(ROOT, 'model/params/props.json'));
  for (const [k, f] of Object.entries(fitted.families)) if (f.calib) assert.ok(f.calib.n >= 200 && f.calib.b > 0, k);
});

t('v2 keeps every v1 field and adds the interval, drivers and push', () => {
  const o = { line: 27.5, side: 'over', stat: 'pts', opp: 'Team B', nextHome: true, date: Date.UTC(2026, 11, 8), params: { adj: { rest: true }, rest: -.08 } };
  const j1 = P.judge(gs(PTS), o), j2 = P.judge2(gs(PTS), o);
  for (const k of ['p', 'emp', 'model', 'mu', 'base', 'sd', 'n', 'neff', 'conf', 'fair', 'notes']) assert.ok(k in j1 && k in j2, k);
  for (const k of ['p_over', 'p_under', 'p_push', 'dist', 'interval', 'drivers', 'calibrated', 'version']) assert.ok(k in j2, k);
  assert.ok(j2.interval[0] <= j2.p && j2.p <= j2.interval[1], 'the interval holds the chance');
  assert.ok(j2.drivers.length <= 3 && j2.drivers.every(d => typeof d.pts === 'number' && d.label));
  assert.strictEqual(j2.version, 'props-meter-2');
  // under is the mirror of over
  const u = P.judge2(gs(PTS), { ...o, side: 'under' }); assert.ok(Math.abs(u.p - (1 - j2.p)) < 1e-12);
});

t('v2 is off by default: the meter is v1 and saves props-meter-1', () => {
  assert.strictEqual(window.flMeter.v2, false);
  assert.strictEqual(window.flMeter.VERSION, 'props-meter-1');
  assert.strictEqual(window.flMeter.judge, P.judge);
});

t('with fl.flag.propsV2 the meter is v2, saves props-meter-2, and a pick carries the new fields', () => {
  localStorage.setItem('fl.flag.propsV2', '1'); global.fetch = undefined;
  delete require.cache[require.resolve(path.join(ROOT, 'meter.js'))]; require(path.join(ROOT, 'meter.js'));
  try {
    assert.strictEqual(window.flMeter.v2, true);
    assert.strictEqual(window.flMeter.VERSION, 'props-meter-2');
    const p = E.propPick(row(PTS, 27, 'over', .5), 'nba');
    assert.ok(p.pPush > 0 && Array.isArray(p.range) && Array.isArray(p.drivers) && p.modelVersion === 'props-meter-2');
    // the side is still the model's own
    assert.strictEqual(E.propPick(row(PTS, 24.5, 'under', .95), 'nba').side, 'over');
  } finally { localStorage.removeItem('fl.flag.propsV2'); delete require.cache[require.resolve(path.join(ROOT, 'meter.js'))]; require(path.join(ROOT, 'meter.js')) }
  assert.strictEqual(window.flMeter.v2, false);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
