// The Prop Board's numbers (boardcore.js): rows, streaks, opponent ranks, "Why this lean", filters, sorts, presets and
// the address. Run: node tests/boardcore.test.js
const path = require('path'), assert = require('assert');
global.flLabCore = require(path.join(__dirname, '..', 'labcore.js'));
const B = require(path.join(__dirname, '..', 'boardcore.js'));

let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };
const DAY = 864e5, NOW = Date.parse('2026-12-08T17:00:00Z');
const games = (vals, opp = i => i % 3 === 0 ? ['Grizzlies', 'MEM'] : ['Knicks', 'NYK']) => vals.map((v, i) => ({ v, min: 32, home: i % 2 === 0, opp: opp(i)[0], oppAbbr: opp(i)[1], date: NOW - (i + 1) * 2 * DAY }));
const mk = (o = {}) => ({ id: o.id || 'm1', mid: o.id || 'm1', type: 'prop', sport: 'nba', name: 'Alpha Player', team: 'MIN', opp: 'MEM', k: 'pts', label: 'Points', line: 20.5, side: 'over',
  ours: .62, conf: 'High', market: .55, edge: 7, offers: [{ book: 'prizepicks', line: 20.5 }, { book: 'sleeper', line: 19.5, pOver: .55 }], games: games(o.vals || [25, 22, 18, 24, 26, 21, 19, 23, 27, 22, 20, 24]), ...o });

t('a row counts hit rates for the lean side, with the sample, from the same splits as the research panel', () => {
  const r = B.rowOf(mk());
  assert.deepEqual([r.w.l5.hit, r.w.l5.dec], [4, 5]);
  assert.deepEqual([r.w.l10.hit, r.w.l10.dec], [8, 10]);
  assert.equal(r.w.l10.shown, true);
  assert.equal(r.w.h2h.dec, 4);            // games 0, 3, 6, 9 against MEM
  assert.equal(r.w.h2h.shown, false);      // under 5 decided games: the count only, no percentage
  assert.equal(r.avg10, 22.7); assert.equal(r.diff, 2.2);
  assert.deepEqual(r.last10, [22, 27, 23, 19, 21, 26, 24, 18, 22, 25]);   // oldest first, newest last
});
t('an under lean counts unders', () => {
  const r = B.rowOf(mk({ side: 'under', line: 23.5 }));
  assert.equal(r.w.l10.hit, 6);   // 22, 18, 21, 19, 23, 22 under 23.5 in the last 10
});
t('the streak counts games in a row on the side, newest first, and a push ends it', () => {
  assert.equal(B.streak(games([25, 22, 21, 18, 30]), 20.5, 'over'), 3);
  assert.equal(B.streak(games([25, 20, 30]), 20, 'over'), 1);
  assert.equal(B.streak(games([15, 16, 25]), 20.5, 'under'), 2);
});
t('the best line is the lowest for an over and the highest for an under, with who posts it', () => {
  assert.deepEqual(B.best(mk()), { line: 19.5, books: ['sleeper'], n: 2, better: true });
  assert.equal(B.best(mk({ side: 'under' })).line, 20.5);
});
t('opponent rank: each game against a player’s own average, averaged per opponent; 5 games to be ranked', () => {
  // two players: MEM games run 30% above average, NYK 10% below, BOS barely appears (2 games)
  const A = mk({ id: 'a', name: 'A', vals: [] }), Bp = mk({ id: 'b', name: 'B', vals: [] });
  const g = (vs, opps) => vs.map((v, i) => ({ v, opp: opps[i], oppAbbr: opps[i], date: NOW - i * DAY }));
  A.games = g([26, 26, 26, 18, 18, 18, 18, 20, 20], ['MEM', 'MEM', 'MEM', 'NYK', 'NYK', 'NYK', 'NYK', 'BOS', 'BOS']);
  Bp.games = g([13, 13, 9, 9, 9, 10], ['MEM', 'MEM', 'NYK', 'NYK', 'NYK', 'CHI']);
  const rs = B.rows([A, Bp]), table = B.oppRanks(rs).get('nba|pts');
  assert.deepEqual(table.list.map(x => x.name), ['MEM', 'NYK']);   // BOS and CHI have under 5 games
  assert.equal(table.list[0].games, 5); assert.equal(table.list[0].r, 1);
  assert.equal(rs[0].rank, null);   // under 3 opponents ranked: no rank is shown rather than a meaningless one
});
t('a rank from Lab Trends (flMatchups.rank) wins over the board’s own, and reads as defense against the position', () => {
  const rs = B.rows([mk()], { ext: () => ({ rank: 2, of: 30, n: 41 }) });
  assert.deepEqual([rs[0].rank.r, rs[0].rank.of, rs[0].rank.src, rs[0].rank.fav], [2, 30, 'dvp', 2]);
  assert.equal(B.third(rs[0].rank), 'soft');
  const u = B.rows([mk({ side: 'under' })], { ext: () => ({ rank: 2, of: 30, n: 41 }) })[0];
  assert.equal(u.rank.fav, 29); assert.equal(B.third(u.rank), 'tough');
});
t('Why this lean: plain facts, each with its sample, and a moved line says which way', () => {
  const r = B.rows([mk({ lineFrom: 19.5, openLine: 19.5 })], { ext: () => ({ rank: 3, of: 30, n: 40 }) })[0];
  const w = B.why(r).map(x => x.t);
  assert.ok(w.includes('Over in 8 of last 10'), w);
  assert.ok(w.includes('Averaging 22.7 against a 20.5 line'), w);
  assert.ok(w.includes('MEM allows the 3rd most points'), w);
  assert.ok(w.includes('Line moved +1 since it opened'), w);
  assert.equal(B.why(r).find(x => x.t.startsWith('Line moved')).tone, 'neg');   // a higher line is harder for an over
  assert.ok(w.includes('Over in 3 of 4 against MEM'), w);
  assert.ok(B.why(r).every(x => x.tip), 'every chip has a tooltip');
});
t('filters: sport, stat, side, minimum L10 rate (on 5+ games), minimum games, confidence, streak, search', () => {
  const rs = B.rows([mk({ id: 'a' }), mk({ id: 'b', name: 'Beta', side: 'under', line: 23.5, conf: 'Low' }), mk({ id: 'c', name: 'Gamma', sport: 'nhl', k: 'sog', label: 'Shots on goal', line: 2.5, vals: [3, 4, 1] })]);
  assert.deepEqual(B.filter(rs, { sport: 'nba' }).map(r => r.id), ['a', 'b']);
  assert.deepEqual(B.filter(rs, { side: 'under' }).map(r => r.id), ['b']);
  assert.deepEqual(B.filter(rs, { min: 75 }).map(r => r.id), ['a']);   // 80% and 70%; Gamma has 3 games, too few
  assert.deepEqual(B.filter(rs, { games: 10 }).map(r => r.id), ['a', 'b']);
  assert.deepEqual(B.filter(rs, { conf: 'Low' }).map(r => r.id), ['b']);
  assert.deepEqual(B.filter(rs, { q: 'gam' }).map(r => r.id), ['c']);
  assert.deepEqual(B.filter(rs, { streak: 2 }).map(r => r.id), ['a', 'c']);
});
t('sorting: every column, empty values last both ways, thin samples below shown rates', () => {
  const rs = B.rows([mk({ id: 'a', vals: [25, 25, 25, 25, 25, 18, 18, 18, 18, 18] }), mk({ id: 'b', vals: [25, 25, 25, 25, 25, 25, 25, 25, 18, 18] }), mk({ id: 'c', vals: [25, 25] })]);
  assert.deepEqual(B.sort(rs, 'l10', 'desc').map(r => r.id), ['b', 'a', 'c']);
  assert.deepEqual(B.sort(rs, 'l10', 'asc').map(r => r.id), ['c', 'a', 'b']);   // c is 2 of 2: a thin sample counts below any shown rate
  assert.deepEqual(B.sort(rs, 'player', 'asc').map(r => r.id), ['b', 'a', 'c']);   // the same name: the better L10 first
  for (const k of ['player', 'prop', 'line', 'l5', 'l10', 'l20', 'season', 'h2h', 'avg', 'streak', 'rank', 'lean', 'conf', 'best', 'start', 'games']) assert.equal(B.sort(rs, k).length, 3, k);
});
t('the address carries only what differs from the defaults and reads back the same', () => {
  const f = { ...B.DEFAULTS, sport: 'nba', stat: 'pts', min: 70, side: 'over', soft: true, sort: 'streak', dir: 'asc', q: 'ant' };
  const qs = B.encode(f);
  assert.equal(qs, 'sport=nba&stat=pts&min=70&side=over&soft=1&q=ant&sort=streak&dir=asc');
  assert.deepEqual(B.decode(qs), f);
  assert.equal(B.encode(B.DEFAULTS), '');
  assert.equal(B.decode('sort=evil&dir=sideways').sort, 'edge');
  assert.equal(B.decode('preset=hot').side, 'over');
  assert.equal(B.presetOf(B.decode('preset=fade&sport=nba')), 'fade');
});
t('Best mix: best last-10 rates first, at most 2 lines a player, and one prop never runs while another waits', () => {
  const g = (id, name, k, v) => mk({ id, name, k, label: k, line: 0.5, vals: Array(10).fill(v) });
  const rs = B.rows([g('a1', 'A', 'goals', 0), g('a2', 'A', 'shots', 3), g('a3', 'A', 'assists', 1), g('b1', 'B', 'goals', 0), g('c1', 'C', 'goals', 0), g('d1', 'D', 'shots', 3)]);
  const m = B.sort(rs, 'mix');
  assert.equal(m.filter(r => r.name === 'A').length, 2, 'two lines a player at most');
  for (let i = 1; i < m.length; i++) if (m[i].k === m[i - 1].k && m[i].side === m[i - 1].side) assert.ok(!m.slice(i + 1).some(r => r.k !== m[i].k || r.side !== m[i].side), `a run of ${m[i].k} while another waited: ${m.map(r => r.id)}`);
  assert.equal(B.sort(rs, 'l10').length, rs.length, 'Hit rate shows every line');
});
t('Edge (the default): the shrunk last-10 rate minus the market, high first; lines with no market price last, by their shrunk rate', () => {
  const e = (id, edgeMkt, rate) => ({ ...mk({ id, name: id }), edgeMkt, adj: { l10: rate == null ? null : { rate, hit: 7, n: 10 } } });
  const rs = B.rows([e('a', 4.2, .6), e('b', null, .7), e('c', 12.5, .7), e('d', -3, .5), e('f', null, .8)]);
  assert.equal(B.DEFAULTS.sort, 'edge');
  assert.deepEqual(B.sort(rs, 'edge').map(r => r.id), ['c', 'a', 'd', 'f', 'b']);
  assert.equal(rs.find(r => r.id === 'c').edgeM, 12.5);
});
t('tonight’s hottest: best last-10 rates on 8+ games, one card per player', () => {
  const rs = B.rows([mk({ id: 'a', name: 'A' }), mk({ id: 'a2', name: 'A', k: 'reb', label: 'Rebounds', line: 5.5, vals: Array(12).fill(9) }), mk({ id: 'b', name: 'B', vals: [25, 25, 25, 25, 25, 25] })]);
  assert.deepEqual(B.hottest(rs, 6).map(r => r.id), ['a2']);   // A once (rebounds, 10 of 10); B has 6 games
});
t('the spark draws one bar per game against the line and says it in words', () => {
  const s = B.spark([25, 18, 20.5], 20.5, 'over');
  assert.equal((s.match(/<rect/g) || []).length, 3);
  assert.ok(s.includes('class="sp-h"') && s.includes('class="sp-m"') && s.includes('class="sp-p"'));
  assert.ok(s.includes('aria-label="Last 3: 25, 18, 20.5 against a 20.5 line; 1 over"'));
  assert.equal(B.spark([], 20.5, 'over'), '');
});
t('one rule for an open line: a player market with a number; tally counts markets or rows the same way, per sport', () => {
  const ms = [mk(), mk({ id: 'm2', sport: 'nhl' }), mk({ id: 'm3', type: 'match' }), mk({ id: 'm4', line: null }), mk({ id: 'm5', line: 'x' })];
  assert.deepEqual(ms.map(B.isLine), [true, true, false, false, false]);
  assert.deepEqual(B.tally(ms), { total: 2, by: { nba: 1, nhl: 1 } });
  assert.deepEqual(B.tally(B.rows(ms)), B.tally(ms), 'rows and markets agree');
});
t('one venue per game: lines of the same game never read "vs" beside "@" (R2, v3)', () => {
  const mk = (k, home) => ({ mid: 'm' + k + home, sport: 'nba', name: 'Anthony Davis', team: 'LAL', opp: 'BOS', k, label: k, line: 10.5, side: 'over', start: '2026-12-09T01:11:00Z', home,
    games: Array.from({ length: 10 }, (_, i) => ({ v: 9 + (i % 4), home: i % 2 === 0, opp: 'BOS' })) });
  const lab = (rs) => rs.map(r => [r.home, r.gameLabel]);
  // a line with no venue takes the venue another line of the same game gives
  assert.deepStrictEqual(lab(B.rows([mk('reb', false), mk('pts', null)])), [[false, 'LAL @ BOS'], [false, 'LAL @ BOS']]);
  // providers that disagree: the venue is not known, so both say "vs"
  assert.deepStrictEqual(lab(B.rows([mk('reb', true), mk('pts', false)])), [[null, 'LAL vs BOS'], [null, 'LAL vs BOS']]);
});
console.log(`\n${n} passed`);
