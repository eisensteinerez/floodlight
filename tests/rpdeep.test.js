// Prompt 10: the research panel's deeper evidence (rpdeep.js). The over, under and push shares sum to 1; the curve
// follows the model's family; role and minutes; the "without a teammate" split needs 3 games; matchup from the log;
// drivers signed; every missing source gives a reason, never an empty box or an invented number.
// Run: node tests/rpdeep.test.js
const path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
global.window = global;
global.document = { hidden: false, documentElement: {}, addEventListener() {}, dispatchEvent() {} };
global.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o?.detail } };
const disk = new Map(); global.localStorage = { getItem: k => disk.has(k) ? disk.get(k) : null, setItem: (k, v) => disk.set(k, String(v)), removeItem: k => disk.delete(k) };
global.location = { search: '', hash: '' };
for (const f of ['core.js', 'model/base.js', 'model/props.js', 'meter.js', 'market.js', 'labcore.js', 'statread.js', 'edge.js', 'rpdeep.js']) require(path.join(ROOT, f));
const D = window.flDeep, P = window.flModel.props;
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
const G = vals => vals.map((v, i) => ({ v, min: 34 - (i % 3), opp: i % 4 === 0 ? 'Grizzlies' : 'Lakers', oppAbbr: i % 4 === 0 ? 'MEM' : 'LAL', home: i % 2 === 0, date: `2026-11-${String(28 - i).padStart(2, '0')}` }));

t('areas: over, under and push sum to 1 for both sides, with and without a push chance', () => {
  for (const side of ['over', 'under']) for (const pPush of [0, .06, undefined]) for (const ours of [.02, .37, .5, .81, .98]) {
    const A = D.areas({ ours, pPush, side }); near(A.over + A.under + A.push, 1, 1e-12);
    near(side === 'over' ? A.over : A.under, ours * (1 - (pPush || 0)), 1e-12);
  }
  assert.strictEqual(D.areas({ ours: null, side: 'over' }), null);
});
t('areas match the v2 model\'s own p_over, p_under and p_push at a whole-number line', () => {
  const gs = G([24, 25, 26, 25, 27, 23, 25, 28, 24, 26, 25, 22, 25, 27, 26]);
  for (const side of ['over', 'under']) {
    const J = P.judge2(gs, { line: 25, side, stat: 'pts', sport: 'nba' }), A = D.areas({ ours: J.p, pPush: J.p_push, side });
    near(A.over, J.p_over, 1e-9); near(A.under, J.p_under, 1e-9); near(A.push, J.p_push, 1e-9); assert.ok(J.p_push > 0);
  }
});
t('curve: normal for points, Poisson or negative binomial for low counts, from the model package', () => {
  const pts = D.curve({ mu: 26, sd: 4, line: 25.5 }, G([26, 30, 22, 25]));
  assert.strictEqual(pts.fam, 'normal'); assert.ok(!pts.discrete && pts.pts.length > 40);
  const lo = D.curve({ mu: 1.4, sd: 1.1, line: 1.5 }, G([1, 2, 0, 3, 1]));
  assert.strictEqual(lo.fam, 'poisson'); assert.ok(lo.discrete); near(lo.pts.reduce((s, q) => s + q.y, 0), 1, .02);
  const nb = D.curve({ mu: 4, sd: 3, line: 3.5, dist: 'negbin', r: 2.5 }, G([4, 9, 1, 2, 6]));
  assert.strictEqual(nb.fam, 'negbin'); near(nb.pts.reduce((s, q) => s + q.y, 0), 1, .05);
  assert.strictEqual(D.curve({ mu: null, sd: 2 }, []), null);
});
t('role: minutes over the last 10, the middle half, and "role changed" at 15% between the last 3 and the 10 before', () => {
  const steady = D.role(Array.from({ length: 14 }, () => ({ v: 20, min: 32 })));
  assert.ok(steady.ok && !steady.changed); near(steady.l10, 32); assert.deepStrictEqual(steady.range, [32, 32]);
  const up = D.role([40, 40, 40, ...Array(10).fill(30)].map(min => ({ v: 20, min })));
  assert.ok(up.changed && up.change > 0); near(up.last3, 40); near(up.prior10, 30);
  const few = D.role([{ v: 1, min: 30 }, { v: 2, min: 31 }]); assert.ok(!few.ok); assert.match(few.why, /2 games only/);
  assert.match(D.role([{ v: 1 }, { v: 2 }]).why, /not in the log/);
});
t('without a teammate: at least 3 games, else "not enough games"; numbers from those games only', () => {
  const gs = G([30, 20, 34, 18, 28, 22, 31, 26]), out = new Set([gs[0].date, gs[2].date, gs[6].date]);
  const w = D.withoutSplit(gs, out, 25.5, 'over'); assert.ok(w.ok); assert.strictEqual(w.n, 3); near(w.avg, (30 + 34 + 31) / 3); assert.strictEqual(w.hit, 3);
  const two = D.withoutSplit(gs, new Set([gs[0].date, gs[1].date]), 25.5); assert.ok(!two.ok); assert.match(two.why, /^Not enough games: 2/);
  assert.match(D.withoutSplit(gs, new Set(), 25.5).why, /none/);
});
t('matchup: this opponent from the log, small samples flagged, a reason when there are none', () => {
  const gs = G([31, 28, 22, 30, 27, 33, 24, 29, 26]);
  const m = D.matchup({ line: 25.5, side: 'over' }, gs, 'Grizzlies'); assert.ok(m.ok); assert.strictEqual(m.n, 3); near(m.avg, (31 + 27 + 26) / 3); assert.ok(!m.small);
  const one = D.matchup({ line: 25.5 }, gs.slice(0, 2), 'Grizzlies'); assert.ok(one.small);
  assert.match(D.matchup({ line: 25.5 }, gs, 'Celtics').why, /No games against Celtics/);
  assert.match(D.matchup({ line: 25.5 }, gs, '').why, /not confirmed/);
});
t('drivers: signed, in points of chance, zeros dropped', () => {
  assert.deepStrictEqual(D.drivers({ drivers: [{ label: 'This opponent', pts: 1.2 }, { label: 'Recent minutes', pts: -0.8 }, { label: 'Home or away', pts: 0 }] }).map(d => d.text), ['+1.2: This opponent', '−0.8: Recent minutes']);
  assert.deepStrictEqual(D.drivers({}), []);
});
t('sections: every block present, each missing source says why, no NaN or undefined', () => {
  const gs = G([31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28]);
  const p = { name: 'A', label: 'Points', line: 25.5, side: 'over', ours: .58, mu: 28.1, sd: 4.2, offers: [{ book: 'prizepicks', line: 25.5 }, { book: 'sleeper', line: 26.5, pOver: .47 }] };
  const html = D.sections(p, { games: gs, opp: 'Grizzlies', moves: [{ side: 'over', readings: [{ at: 1, line: 24.5 }, { at: 2, line: 25.5 }] }] });
  for (const s of ['What we expect', 'Matchup', 'Role and minutes', 'Prices', 'Over 58%', 'Under 42%', 'As a table', 'not switched on yet', 'does not read team defence', 'does not read who sat out', 'Best for the over', 'The line moved from 24.5 to 25.5'])
    assert.ok(html.includes(s), s);
  assert.ok(!/NaN|undefined|Infinity/.test(html), 'a broken number');
  const v2 = D.sections({ ...p, pPush: 0, range: [.51, .64], drivers: [{ label: 'This opponent', pts: 1.2 }] }, { games: gs, opp: 'Grizzlies', moves: [] });
  assert.ok(v2.includes('Our range: <b class="num">51% to 64%</b>') && v2.includes('+1.2') && v2.includes('One reading saved'));
  const none = D.sections({ ...p, ours: null }, { games: gs.slice(0, 2), opp: '' });
  assert.ok(none.includes('Fewer than 3 games') && none.includes('not confirmed') && none.includes('Minutes are on record for 2 games only'));
  const gated = D.sections(p, { games: gs, opp: 'Grizzlies', can: f => f !== 'splits_full' && f !== 'provider_compare', upsell: (f, w) => `<p>${w}</p>`, moves: [] });
  assert.ok(gated.includes('Opponent splits are part of Plus.') && !gated.includes('Best for the over'));
});
console.log(`\n${n} passed`);
