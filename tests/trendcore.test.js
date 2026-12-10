// Unit tests for trendcore.js (Trend Finder, Streaks, Matchups, splits). Run: node tests/trendcore.test.js
const assert = require('assert');
const T = require('../trendcore.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name) };

const D = 864e5, base = Date.UTC(2026, 11, 7, 0, 30);
const iso = ms => new Date(ms).toISOString().slice(0, 16);
// a log, newest first: values for pts, every other game at home, opponents in turn, two days apart unless told
function log(vals, o = {}) {
  let t0 = base; const opps = o.opps || ['BOS', 'MEM', 'LAL', 'DEN'];
  return vals.map((v, i) => { const when = t0; t0 -= (o.gap ? o.gap(i) : 2) * D;
    return [iso(when), opps[i % opps.length], i % 2 === 0 ? 1 : 0, o.res ? o.res[i] || '' : (i % 3 === 0 ? 'L' : 'W'), o.min ? o.min[i] : 34, v, v / 2] });
}
const POOL = { sport: 'nba', at: 1, cols: ['pts', 'reb'], labels: { pts: 'Points', reb: 'Rebounds' }, players: [
  { name: 'Anthony Edwards', team: 'MIN', opp: 'MEM', pos: 'SG', lines: [{ k: 'pts', line: 25.5, open: true, books: ['prizepicks'] }, { k: 'reb', line: 5.5, open: false }],
    g: log([31, 28, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27]) },
  { name: 'Rudy Gobert', team: 'MIN', opp: 'MEM', pos: 'C', lines: [{ k: 'reb', line: 11.5, open: true }],
    g: log([9, 10, 13, 8, 11, 12, 10, 9, 14, 10, 11, 9]).map(r => { r[6] = r[5]; return r }) },
  { name: 'Ja Morant', team: 'MEM', opp: 'MIN', pos: 'PG', lines: [{ k: 'pts', line: 22.5, open: true }],
    g: log([18, 20, 19, 25, 17, 21, 30, 16], { opps: ['MIN', 'BOS'] }) },
] };

t('parse: columns become a stat map, rest days and the previous game are counted', () => {
  const m = T.parse(POOL);
  assert.strictEqual(m.players.length, 3);
  const a = m.players[0];
  assert.strictEqual(a.grp, 'G'); assert.strictEqual(m.players[1].grp, 'C');
  assert.strictEqual(a.all[0].v.pts, 31); assert.strictEqual(a.all[0].v.reb, 15.5);
  assert.strictEqual(a.all[0].rest, 1); assert.strictEqual(a.all[0].prev, a.all[1]);
  assert.strictEqual(a.all.at(-1).rest, null);
});

t('find: over in 8 of last 10 against the open line; closed lines never match', () => {
  const m = T.parse(POOL);
  const r = T.find(m, { stat: 'pts', side: 'over', need: 8, of: 10 });
  assert.deepStrictEqual(r.map(x => x.p.name), ['Anthony Edwards']);
  assert.strictEqual(r[0].hit, 9); assert.strictEqual(r[0].n, 10); assert.strictEqual(r[0].line, 25.5);
  assert.strictEqual(r.considered, 2);
  // Edwards' rebounds line is closed, so a rebounds query never lists him
  assert.ok(!T.find(m, { stat: 'reb', side: 'over', need: 1, of: 10 }).some(x => x.p.name === 'Anthony Edwards'));
});

t('find: under, custom line, position and a sample under 5 is hidden', () => {
  const m = T.parse(POOL);
  assert.deepStrictEqual(T.find(m, { stat: 'pts', side: 'under', need: 6, of: 8 }).map(x => x.p.name), ['Ja Morant']);
  const c = T.find(m, { stat: 'pts', side: 'over', need: 5, of: 5, line: '15' });
  assert.deepStrictEqual(c.map(x => x.p.name).sort(), ['Anthony Edwards', 'Ja Morant']);
  assert.ok(c.every(x => !x.posted));
  assert.deepStrictEqual(T.find(m, { stat: 'pts', side: 'over', need: 1, of: 10, who: 'C', line: '1' }).map(x => x.p.name), ['Rudy Gobert']);
  // vs tonight's opponent: Edwards has 3 games against MEM in his 12, under 5, so nothing shows
  assert.deepStrictEqual(T.find(m, { stat: 'pts', side: 'over', need: 1, of: 10, vs: 'tonight' }).filter(x => x.p.name === 'Anthony Edwards'), []);
});

t('narrow: venue, rest, after a loss and minutes', () => {
  const m = T.parse(POOL), gs = T.games(m.players[0], 'pts');
  assert.ok(T.narrow(gs, { venue: 'home' }).every(g => g.home === true));
  assert.strictEqual(T.narrow(gs, { rest: '0' }).length, 0);
  assert.strictEqual(T.narrow(gs, { rest: '1' }).length, gs.length - 1);
  assert.ok(T.narrow(gs, { after: 'L' }).every(g => g.prev.res === 'L'));
  const lowMin = T.parse({ ...POOL, players: [{ ...POOL.players[0], g: log([10, 20, 30, 40, 50, 60], { min: [20, 30, 40, 20, 30, 40] }) }] });
  assert.deepStrictEqual(T.narrow(T.games(lowMin.players[0], 'pts'), { min: 30 }).map(g => g.v), [20, 30, 50, 60]);
});

t('with and without a teammate: only games inside the teammate’s record, matched by date and opponent', () => {
  const pool = { sport: 'nba', cols: ['pts'], players: [
    { name: 'A', team: 'MIN', opp: 'MEM', pos: 'G', lines: [{ k: 'pts', line: 10, open: true }], g: log([12, 14, 8, 9, 15, 16, 7, 6, 13, 11]).map(r => r.slice(0, 6)) },
    // B missed the 3rd and 4th newest games and has no record before the 8th
    { name: 'B', team: 'MIN', opp: 'MEM', pos: 'C', lines: [], g: log([1, 1, 1, 1, 1, 1, 1, 1]).map(r => r.slice(0, 6)).filter((_, i) => i !== 2 && i !== 3) } ] };
  const m = T.parse(pool);
  const w = T.find(m, { stat: 'pts', side: 'over', need: 1, of: 10, mate: 'B', mateMode: 'with', line: '0' })[0];
  assert.strictEqual(w.n, 6);
  const wo = T.find(m, { stat: 'pts', side: 'over', need: 1, of: 10, mate: 'B', mateMode: 'without', line: '0' });
  assert.strictEqual(wo.length, 0);   // 2 games without B: under 5, hidden
  const sp = T.split(T.games(m.players[0], 'pts'), 10, 'over', { mate: { name: 'B', games: m.players[1].all } }).find(x => x.tab === 'mate');
  assert.deepStrictEqual(sp.rows.map(r => [r.n, r.hidden]), [[6, false], [2, true]]);
});

t('streaks: the run on the side of the latest game, a push ends it, longest first', () => {
  assert.deepStrictEqual(T.streak([{ v: 30 }, { v: 28 }, { v: 20 }, { v: 31 }], 25.5), { n: 2, side: 'over' });
  assert.deepStrictEqual(T.streak([{ v: 20 }, { v: 21 }, { v: 25 }], 25), { n: 2, side: 'under' });
  assert.strictEqual(T.streak([{ v: 25 }], 25), null);
  const m = T.parse(POOL), s = T.streaks(m, { min: 3 });
  assert.deepStrictEqual(s.map(x => [x.p.name, x.n, x.side]), [['Anthony Edwards', 5, 'over'], ['Ja Morant', 3, 'under']]);
  assert.deepStrictEqual(T.streaks(m, { min: 3, side: 'under' }).map(x => x.p.name), ['Ja Morant']);
  // the hit rate window (L5/L10/L20, default L10) and its floor: Edwards is 5 of 5 over the last 5, 9 of 10 over the last 10
  assert.deepStrictEqual([s[0].hr.win, s[0].hr.hit, s[0].hr.dec], [10, 9, 10]);
  assert.deepStrictEqual(T.streaks(m, { min: 3, win: 5, rate: .95 }).filter(x => x.p.name === 'Anthony Edwards').map(x => [x.hr.win, x.hr.hit, x.hr.dec]), [[5, 5, 5]]);
  assert.ok(!T.streaks(m, { min: 3, win: 10, rate: .95 }).some(x => x.p.name === 'Anthony Edwards'), '9 of 10 is under a 95% floor');
  assert.strictEqual(T.streaks(m, { min: 3, win: 20 })[0].hr.dec, 12, 'L20 counts the 12 games on record');
});

t('dvp: cells under 5 games have no rank; rank 1 allows the most above each player’s average', () => {
  const pool = { sport: 'nba', cols: ['pts'], players: [] };
  const mk = (name, pos, opp, vals) => ({ name, team: 'X' + name, opp, pos, lines: [{ k: 'pts', line: 10, open: true }], g: log(vals, { opps: vals.map((_, i) => i % 2 ? 'AAA' : 'BBB') }).map(r => r.slice(0, 6)) });
  // guards score 10 above their own average against BBB (even games) and below against AAA
  pool.players.push(mk('g1', 'PG', 'BBB', [30, 10, 30, 10, 30, 10, 30, 10, 30, 10]), mk('g2', 'SG', 'AAA', [20, 0, 20, 0, 20, 0]), mk('c1', 'C', 'AAA', [5, 5, 5]));
  const d = T.dvp(T.parse(pool), 'pts');
  const bbb = d.teams.find(x => x.team === 'BBB'), aaa = d.teams.find(x => x.team === 'AAA');
  assert.strictEqual(bbb.cells.G.rank, 1); assert.strictEqual(aaa.cells.G.rank, 2);
  assert.strictEqual(bbb.cells.G.n, 8); assert.strictEqual(bbb.cells.G.diff, 10);
  assert.strictEqual(aaa.cells.C.rank, null); assert.strictEqual(aaa.cells.C.avg, null);   // 2 games: hidden
  assert.strictEqual(d.teams[0].team, 'BBB');
  assert.strictEqual(T.ord(1), '1st'); assert.strictEqual(T.ord(3), '3rd'); assert.strictEqual(T.ord(12), '12th'); assert.strictEqual(T.ord(22), '22nd');
  const af = T.affected(T.parse(pool), 'AAA', 'G', 'pts'); assert.deepStrictEqual(af.map(x => x.p.name), ['g2']);
});

t('split: tabs with n on every row and the rate hidden under 5', () => {
  const m = T.parse(POOL), tabs = T.split(T.games(m.players[0], 'pts'), 25.5, 'over', { opp: 'MEM' });
  assert.deepStrictEqual(tabs.map(x => x.tab), ['recent', 'venue', 'opp', 'rest', 'mate']);
  const rec = tabs[0].rows; assert.deepStrictEqual(rec.map(r => r.n), [5, 10, 12, 12]); assert.strictEqual(rec[0].hit, 5);
  const opp = tabs[2].rows[0]; assert.strictEqual(opp.n, 3); assert.strictEqual(opp.hidden, true);
  assert.strictEqual(tabs[3].rows[1].n, 11);
  // the Lab player screen's game shape works too
  const lab = T.split([{ v: 30, date: '2026-12-07T00:00', home: true, oppAbbr: 'BOS' }, { v: 20, date: '2026-12-05T00:00', home: false, oppAbbr: 'MEM' }], 25, 'over', { opp: 'BOS' });
  assert.strictEqual(lab[2].rows[0].n, 1);
});

t('addresses round-trip and bad values are dropped', () => {
  const q = { stat: 'pts', side: 'under', need: 7, of: 10, venue: 'away', after: 'L', min: 30, who: 'all', line: 'posted' };
  const s = T.toQuery(q, 'nba');
  assert.strictEqual(s, 'sport=nba&stat=pts&side=under&need=7&of=10&venue=away&after=L&min=30');
  const back = T.fromQuery(s); assert.strictEqual(back.sport, 'nba'); assert.deepStrictEqual(back.q, { stat: 'pts', side: 'under', need: 7, of: 10, venue: 'away', after: 'L', min: 30 });
  assert.deepStrictEqual(T.fromQuery('side=sideways&line=abc&of=999').q, { of: 20 });
});

t('starters: ten per sport, only those the pool has open lines for', () => {
  for (const sp of ['nba', 'nfl', 'nhl', 'mlb', 'soccer']) assert.strictEqual(T.STARTERS[sp].length, 10, sp);
  const st = T.starters(T.parse(POOL));
  assert.ok(st.length >= 3 && st.every(([, q]) => ['pts', 'reb'].includes(q.stat)));
});

t('heatmap: each open line against L5/L10/L15/L20/season; a window the log cannot fill is hidden', () => {
  const m = T.parse(POOL), a = m.players[0], h = T.heatmap(a);
  assert.deepStrictEqual(h.map(r => r.k), ['pts'], 'only open lines');
  const c = Object.fromEntries(h[0].cells.map(x => [x.label, x]));
  assert.strictEqual(c.L10.hit, 9); assert.strictEqual(c.L10.dec, 10); assert.strictEqual(c.L10.hidden, false);
  assert.strictEqual(c.L15.n, 12); assert.strictEqual(c.L15.hidden, true, '12 games cannot fill an L15 window');
});

t('distribution: percentile counts games under the line (a game on it counts half) and bins every game', () => {
  const gs = [10, 12, 14, 16, 18, 20, 22, 24, 26, 28].map((v, i) => ({ v, t: base - i * 2 * D }));
  const d = T.distribution(gs, 20);
  assert.strictEqual(d.n, 10); assert.strictEqual(d.below, 5); assert.strictEqual(d.at, 1); assert.strictEqual(d.above, 4);
  assert.strictEqual(d.pct, .55); assert.strictEqual(d.median, 19);
  assert.strictEqual(d.bins.reduce((s, b) => s + b.c, 0), 10);
  assert.strictEqual(T.distribution(gs.slice(0, 3), 20).hidden, true, 'under 5 games: hidden');
});

t('mateOut: games inside the teammate\'s record that they missed; under 5 is hidden, never rated', () => {
  const m = T.parse(POOL), a = m.players[0];
  const rows = T.mateOut(m, a, 'pts', 25.5);
  assert.deepStrictEqual(rows.map(r => r.name), ['Rudy Gobert']);
  assert.strictEqual(rows[0].out.n, 0); assert.strictEqual(rows[0].hidden, true);
  assert.strictEqual(rows[0].in.n, 12);
});

t('restTravel: back-to-backs home and away, long rest, deep road trips, first game home', () => {
  // newest first: a road trip of four (one back-to-back), then home after it
  const day = i => base - i * D;
  const gs = [
    { v: 30, t: day(0), home: true }, { v: 20, t: day(2), home: false }, { v: 22, t: day(3), home: false }, { v: 24, t: day(5), home: false }, { v: 26, t: day(7), home: false },
    { v: 28, t: day(11), home: true }, { v: 18, t: day(12), home: true }];
  const r = Object.fromEntries(T.restTravel(gs, 25).map(x => [x.key, x]));
  assert.strictEqual(r.b2ba.n, 1); assert.strictEqual(r.b2bh.n, 1);
  assert.strictEqual(r.trip3.n, 2, 'the 3rd and 4th games of the trip');
  assert.strictEqual(r.home1.n, 1); assert.strictEqual(r.r3.n, 1);
  assert.ok(Object.values(r).every(x => x.hidden), 'every row is under 5 games here');
});

t('vsDefense and the def filter: soft and tough ends of the DvP ranking; too few teams ranked returns null', () => {
  const m = T.parse(POOL);
  assert.strictEqual(T.vsDefense(m, m.players[0], 'pts', 25.5), null, 'only a few teams in this pool');
  assert.strictEqual(T.find(m, { stat: 'pts', side: 'over', need: 1, of: 10, def: 'soft' }).length, 0);
  assert.deepStrictEqual(T.fromQuery('def=soft').q.def, 'soft'); assert.strictEqual(T.fromQuery('def=evil').q.def, undefined);
});

t('ofTheDay: one card per player from open lines, each with its n and a link', () => {
  const m = T.parse(POOL), cards = T.ofTheDay(m, { n: 3 });
  assert.ok(cards.length >= 1);
  const c = cards[0];
  assert.strictEqual(c.name, 'Anthony Edwards'); assert.ok(c.n >= 10 && c.dec >= 8 && c.hit >= 8, JSON.stringify(c));
  assert.match(c.href, /^#\/lab\//); assert.strictEqual(c.values.length, 10);
  assert.strictEqual(new Set(cards.map(x => x.name)).size, cards.length);
});

t('why: the trend in short plus the split that backs it most (5+ decided games); a filtered split is not repeated', () => {
  const m = T.parse(POOL), out = T.find(m, { stat: 'pts', side: 'over', need: 8, of: 10, line: 'posted' }), r = out.find(x => x.p.name === 'Anthony Edwards');
  const w = T.why(r, 'Points', {}, m);
  assert.match(w.main, /^Over 25\.5 points in \d+ of last 10$/);
  assert.ok(w.extra && w.extra.dec >= 5 && w.extra.rate >= .6, JSON.stringify(w.extra));
  assert.strictEqual(w.text, `${w.main}, ${w.extra.hit} of ${w.extra.dec} ${w.extra.label}`);
  const h = T.why(r, 'Points', { venue: 'home' }, m);
  assert.ok(!h.extra || !['home', 'away'].includes(h.extra.key), 'home/away is not repeated when the query already filters by it');
  // a split under 5 decided games is never used
  const few = T.why({ ...r, p: { ...r.p, all: r.p.all.slice(0, 4) } }, 'Points', {}, m);
  assert.strictEqual(few.extra, null); assert.strictEqual(few.text, few.main);
});

t('sortRows: edge (default), hit rate, sample size or avg vs line; sort travels in the address', () => {
  const m = T.parse(POOL), out = T.find(m, { stat: 'pts', side: 'over', need: 1, of: 10, line: 'posted' });
  assert.ok(out.length >= 2);
  const byN = T.sortRows(out, 'n'); for (let i = 1; i < byN.length; i++) assert.ok(byN[i - 1].dec >= byN[i].dec);
  const byA = T.sortRows(out, 'avg'); for (let i = 1; i < byA.length; i++) assert.ok((byA[i - 1].diff ?? -1e9) >= (byA[i].diff ?? -1e9));
  assert.strictEqual(byN.considered, out.considered);
  assert.match(T.toQuery({ stat: 'pts', sort: 'avg' }, 'nba'), /sort=avg/);
  assert.match(T.toQuery({ stat: 'pts', sort: 'rate' }, 'nba'), /sort=rate/);
  assert.strictEqual(T.fromQuery('sort=edge').q.sort, undefined, 'edge is the default, so it stays out of the address');
  assert.strictEqual(T.fromQuery('sort=bogus').q.sort, undefined);
  assert.strictEqual(T.fromQuery('sort=n').q.sort, 'n');
});

t('vary: at most 2 rows per player, stats take turns inside equal runs, all-zero under 0.5 rows last', () => {
  const P = n => ({ name: n }), g0 = Array.from({ length: 6 }, () => ({ v: 0 })), g1 = Array.from({ length: 6 }, () => ({ v: 2 }));
  const rows = [
    { p: P('A'), k: 'goals', n: 6, side: 'under', line: .5, games: g0 }, { p: P('A'), k: 'pts', n: 6, side: 'over', line: .5, games: g1 },
    { p: P('A'), k: 'sog', n: 6, side: 'over', line: 1.5, games: g1 }, { p: P('B'), k: 'goals', n: 6, side: 'under', line: .5, games: g0 },
    { p: P('C'), k: 'goals', n: 6, side: 'over', line: .5, games: g1 }, { p: P('D'), k: 'pts', n: 4, side: 'over', line: .5, games: g1 } ];
  const v = T.vary(rows, { per: 2 });
  assert.strictEqual(v.hidden, 1, 'A’s third row is dropped');
  assert.ok(Object.values(v.rows.reduce((m, r) => (m[r.p.name] = (m[r.p.name] || 0) + 1, m), {})).every(c => c <= 2));
  const six = v.rows.filter(r => r.n === 6);
  assert.deepStrictEqual(six.slice(-2).map(r => T.floor0(r)), [true, true], 'never-above-0 rows close their run');
  assert.notStrictEqual(six[0].k, six[1].k, 'stats alternate');
  assert.strictEqual(v.rows[v.rows.length - 1].p.name, 'D', 'a shorter run still comes after');
});

t('edge: the hit rate shrunk toward the stat’s prior, minus the market’s chance for the side; no price, no edge', () => {
  const model = { prior: { pts: { over: .56, under: .6, k: 100, fitted: true }, sog: { over: .5, under: .5, k: 16, fitted: false } } };
  const P = n => ({ name: n });
  const a = { p: P('A'), k: 'pts', side: 'over', line: 25.5, hit: 10, dec: 10, rate: 1, posted: true, lineInfo: { line: 25.5, pOver: .44 } };
  const e = T.edge(model, a);
  assert.strictEqual(+e.adj.rate.toFixed(4), +(66 / 110).toFixed(4), '(10 + 100 × .56) / (10 + 100)');
  assert.strictEqual(e.mkt, .44); assert.strictEqual(e.pts, 16); assert.strictEqual(e.n, 10);
  const u = T.edge(model, { ...a, side: 'under', lineInfo: { line: 25.5, pOver: .44 } });
  assert.strictEqual(u.mkt, .56, 'an under reads 1 − the over chance'); assert.strictEqual(+u.adj.m, .6, 'and the under prior');
  assert.strictEqual(T.edge(model, { ...a, lineInfo: { line: 25.5, pOver: null } }).pts, null, 'no book prices it: no edge');
  assert.strictEqual(T.edge(model, { ...a, posted: false, line: 27.5 }).pts, null, 'a typed line has no market chance');
  assert.strictEqual(T.edge({ prior: {} }, a).adj, null, 'no prior: nothing to shrink with');
  // a streak ranks on its last 10 at tonight's line
  const s = T.edge(model, { p: P('S'), k: 'pts', side: 'over', line: 25.5, n: 7, l10: { hit: 8, dec: 10 }, lineInfo: { line: 25.5, pOver: .5 } });
  assert.strictEqual(s.n, 10); assert.strictEqual(s.pts, +(((8 + 56) / 110 - .5) * 100).toFixed(1));
  // sorting: priced rows by edge, then the unpriced by shrunk rate
  const b = { ...a, p: P('B'), hit: 9, rate: .9, lineInfo: { line: 25.5, pOver: .40 } }, c = { ...a, p: P('C'), hit: 10, lineInfo: { line: 25.5, pOver: null } }, d = { ...a, p: P('D'), hit: 6, rate: .6, lineInfo: { line: 25.5, pOver: null } };
  assert.deepStrictEqual(T.sortRows([d, c, a, b], 'edge', model).map(r => r.p.name), ['B', 'A', 'C', 'D']);
});

t('takeaway: one plain line per split card from its own rows, with n; about the same unless 10% apart; too few says so', () => {
  const R = (avg, n) => ({ avg, n, hit: 0, dec: n, rate: 0 });
  assert.deepStrictEqual(T.takeaway('venue', [['Home', R(.9, 12)], ['Away', R(.4, 11)]], 'Goals'), { text: 'More goals at home: 0.9 vs 0.4 goals, n = 12/11.', tone: '' });
  assert.strictEqual(T.takeaway('venue', [['Home', R(24, 20)], ['Away', R(28, 18)]], 'Points').text, 'More points on the road: 28 vs 24 points, n = 18/20.');
  assert.strictEqual(T.takeaway('venue', [['Home', R(27.1, 20)], ['Away', R(26.8, 18)]], 'Points').text, 'About the same home and away: 27.1 vs 26.8 points, n = 20/18.');
  assert.deepStrictEqual(T.takeaway('form', [['Last 5', R(31.2, 5)], ['Season', R(27.4, 40)]], 'Points'), { text: 'Up lately: 31.2 points in the last 5 vs 27.4 this season, n = 5/40.', tone: 'up' });
  assert.strictEqual(T.takeaway('form', [['Last 5', R(20, 5)], ['Season', R(27.4, 40)]], 'Points').tone, 'dn');
  assert.strictEqual(T.takeaway('rest', [['Back-to-back', R(25, 6)], ['1 day', R(27, 20)], ['2+ days', R(29.1, 14)]], 'Points').text, 'Best on 2+ days of rest: 29.1 vs 25 points on a back-to-back, n = 14/6.');
  assert.strictEqual(T.takeaway('rest', [['Back-to-back', R(25, 3)], ['1 day', R(27, 20)], ['2+ days', R(27.5, 14)]], 'Points').text, 'Rest makes little difference: 27 to 27.5 points, n = 20/14.');
  assert.strictEqual(T.takeaway('def', [['10 toughest', R(24.1, 10)], ['10 softest', R(30.2, 10)]], 'Points').text, 'More points against soft defenses: 30.2 vs 24.1 points against tough ones, n = 10/10.');
  assert.strictEqual(T.takeaway('venue', [['Home', R(1, 4)], ['Away', R(.4, 11)]], 'Goals').text, 'Too few games to compare yet: n = 4/11 (5 each needed).');
  assert.strictEqual(T.takeaway('def', null, 'Points'), null);
});

console.log(`${n} passed`);
