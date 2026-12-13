// Lab Tools: what the quick actions keep (labacts.js) and the Slip Builder's joint record (labdesk.js).
// Run: node tests/labtools.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const mem = {};
globalThis.window = globalThis;
globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v) }, removeItem: k => { delete mem[k] } };
const events = [];
globalThis.document = { documentElement: { dataset: {}, classList: { contains: () => false, add() {}, remove() {} } }, addEventListener() {}, dispatchEvent(e) { events.push(e) },
  querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, createElement: () => ({ setAttribute() {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.addEventListener = () => {};
globalThis.location = { hash: '', href: 'http://localhost/' };
globalThis.navigator = { platform: 'Linux' };
globalThis.CustomEvent = class { constructor(t, o) { this.type = t; this.detail = o?.detail } };
const load = f => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), { filename: f });
load('core.js'); load('labcore.js'); load('labacts.js'); load('labdesk.js');
const A = window.flLabActs, D = window.flLabDesk;
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };

const pick = (name, team, k, line, side = 'over') => ({ sport: 'nba', name, team, opp: 'MEM', k, label: k === 'pts' ? 'Points' : 'Assists', line, side, start: Date.now() + 7.2e6 });

t('a quick-action item keeps the line and says it in words', () => {
  const it = A.item(pick('Anthony Edwards', 'MIN', 'pts', 25.5));
  assert.strictEqual(it.text, 'Over 25.5 points'); assert.strictEqual(it.line, 25.5); assert.strictEqual(it.side, 'over');
});
t('watch: a prop and a player are different stars; toggling twice removes it and remembers the removal', () => {
  const p = pick('Anthony Edwards', 'MIN', 'pts', 25.5);
  assert.strictEqual(A.watch.toggle(p), true); assert.ok(A.watch.has(p)); assert.ok(!A.watch.has(p, 'player'));
  assert.strictEqual(A.watch.toggle(p, 'player'), true); assert.strictEqual(A.watch.list().length, 2);
  // a line move keeps the same star: the key has no line in it
  assert.ok(A.watch.has({ ...p, line: 26.5 }));
  assert.strictEqual(A.watch.toggle(p), false); assert.strictEqual(A.watch.list().length, 1);
  assert.ok(JSON.parse(mem['fl.labGone']).some(g => g.key === 'q:nba:anthony edwards:pts'));
  assert.ok(events.some(e => e.type === 'fl:labstash' && e.detail.what === 'watch'));
});
t('slip: one leg per player and stat, the side can change, at most 12 legs', () => {
  A.slip.clear();
  assert.strictEqual(A.slip.toggle(pick('Anthony Edwards', 'MIN', 'pts', 25.5)), true);
  assert.strictEqual(A.slip.toggle(pick('Anthony Edwards', 'MIN', 'pts', 26.5)), false, 'same player and stat: the second click takes it off');
  A.slip.toggle(pick('Anthony Edwards', 'MIN', 'pts', 25.5)); A.slip.side('nba:anthony edwards:pts', 'under');
  assert.strictEqual(A.slip.list()[0].text, 'Under 25.5 points');
  for (let i = 0; i < 14; i++) A.slip.toggle(pick('Player ' + i, 'MIN', 'pts', 10.5));
  assert.strictEqual(A.slip.list().length, 12);
});
t('compare: up to 4 players in one sport; a player from another sport starts a new compare', () => {
  A.compare.clear();
  for (const name of ['A One', 'B Two', 'C Three', 'D Four']) assert.strictEqual(A.compare.add(pick(name, 'MIN', 'pts', 20.5)), 'added');
  assert.strictEqual(A.compare.add(pick('E Five', 'MIN', 'pts', 20.5)), 'full');
  assert.strictEqual(A.compare.add(pick('A One', 'MIN', 'ast', 5.5)), 'there');
  assert.strictEqual(A.compare.get().k, 'ast');
  assert.strictEqual(A.compare.add({ ...pick('Jalen Hurts', 'PHI', 'pyds', 215.5), sport: 'nfl' }), 'fresh');
  assert.deepStrictEqual(A.compare.get().players.map(p => p.name), ['Jalen Hurts']);
});
t('every glossary term the brief names is there: L10, H2H, DvP, CLV, confidence, edge', () => {
  for (const k of ['l10', 'h2h', 'dvp', 'clv', 'conf', 'edge', 'n', 'joint']) assert.ok(A.term(k)?.long?.length > 40, k);
});

/* the joint record: nights every leg has a game, all of them hit on those nights */
const day = i => Date.UTC(2026, 10, 30 - i, 23);
const legOf = (vals, line, side = 'over', dates = vals.map((_, i) => day(i))) => ({ line, side, games: vals.map((v, i) => ({ v, date: dates[i] })) });
t('joint: counts only shared nights, leaves out a push, and compares with what unrelated legs would give', () => {
  const a = legOf([30, 20, 28, 31, 25, 27, 29, 24, 33, 26], 25.5);          // hits: 1 0 1 1 0 1 1 0 1 1
  const b = legOf([8, 4, 7, 9, 3, 6, 8, 2, 7.5, 5], 6.5);                    // hits: 1 0 1 1 0 0 1 0 1 0
  const J = D.joint([a, b]);
  assert.strictEqual(J.n, 10); assert.strictEqual(J.both, 5); assert.strictEqual(J.rate, .5);
  assert.ok(Math.abs(J.expect - .7 * .5) < 1e-9); assert.ok(J.lift > 1.4, 'they hit together more than chance');
  const c = legOf([30, 20, 28], 25.5, 'over', [day(0), day(1), day(5)]);   // only nights 0, 1 and 5 shared with a
  assert.strictEqual(D.joint([a, c]).n, 3);
  const push = legOf([25.5, 30], 25.5); assert.strictEqual(D.joint([push, legOf([9, 9], 6.5)]).n, 1, 'a push leaves the night out');
});
t('groups: the same player or teammates share nights; other teams stand alone', () => {
  const L = (name, team) => ({ sport: 'nba', name, team });
  const g = D.groups([L('Anthony Edwards', 'MIN'), L('Ja Morant', 'MEM'), L('Rudy Gobert', 'MIN'), L('Ja Morant', 'MEM'), L('Someone', '')]);
  assert.deepStrictEqual(g.map(x => x.slice().sort()), [[0, 2], [1, 3], [4]]);
});
t('joint: opponents in one game share only the nights they met', () => {
  const g = (v, opp, i) => ({ v, opp, oppAbbr: opp, date: day(i) });
  const a = { name: 'Anthony Edwards', team: 'MIN', opp: 'MEM', line: 25.5, side: 'over', games: [g(30, 'MEM', 0), g(20, 'PHX', 1), g(28, 'MEM', 2), g(31, 'DEN', 3)] };
  const b = { name: 'Ja Morant', team: 'MEM', opp: 'MIN', line: 24.5, side: 'over', games: [g(27, 'MIN', 0), g(30, 'LAL', 1), g(22, 'MIN', 2), g(26, 'BOS', 3)] };
  const J = D.joint([a, b]);
  assert.strictEqual(J.n, 2, 'nights 1 and 3 were other games'); assert.strictEqual(J.both, 1);
  assert.deepStrictEqual(D.groups([a, b]).map(x => x.length), [1, 1], 'opponents are not one group');
});
t('the "?" beside a term: a named button, the term alone when the label is empty, plain text for an unknown term', () => {
  const h = A.tip('l10', 'L10');
  assert.ok(/data-latip="l10"/.test(h) && /aria-label="What L10 means"/.test(h) && /aria-expanded="false"/.test(h));
  assert.ok(/aria-label="What Sample size \(n\) means"/.test(A.tip('n', '')));
  assert.strictEqual(A.tip('nope', 'Thing'), 'Thing');
});
t('the glossary page lists every term once, in a group, and every term reads in full', () => {
  const ks = D.GL_GROUPS.flatMap(g => g[1]);
  assert.strictEqual(new Set(ks).size, ks.length, 'no term twice');
  for (const k of Object.keys(A.TERMS)) assert.ok(ks.includes(k), `${k} is in a group`);
  for (const k of ks) { const x = A.term(k); assert.ok(x && x.short && x.long.length > 40, k); assert.ok(!/\b(he|his|him)\b/i.test(x.long + ' ' + x.short), `${k} has no gendered words`) }
  for (const k of ['line', 'season', 'split', 'h2h', 'dvp', 'matchup', 'sedge', 'push', 'mins', 'median']) assert.ok(ks.includes(k), k);
});
t('watchlist: a starred line remembers where it stood, and says how far it moved since', () => {
  const p = pick('Mike Conley', 'MIN', 'ast', 6.5);
  A.watch.toggle(p); const w = A.watch.list().find(x => x.name === 'Mike Conley');
  assert.deepStrictEqual(w.first, { ast: 6.5 });
  A.watch.seen(w.key, { lines: { ast: 7.5, pts: 9.5 }, st: null }); const w2 = A.watch.list().find(x => x.key === w.key);
  assert.deepStrictEqual(w2.first, { ast: 6.5, pts: 9.5 }, 'the starting point stays; a line first seen later is added');
  const up = D.sinceStar(w2, { k: 'ast', line: 7.5, side: 'over' });
  assert.strictEqual(up.d, 1); assert.strictEqual(up.from, 6.5); assert.strictEqual(up.easier, false, 'a higher line is harder for an over');
  assert.strictEqual(D.sinceStar(w2, { k: 'ast', line: 6.5, side: 'over' }), null, 'no move, nothing said');
  assert.strictEqual(D.sinceStar(w2, { k: 'ast', line: 7.5, side: 'under' }).easier, true);
});
t('slip warnings: same-game legs name each other, and a record under 5 games is flagged', () => {
  const ws = n => [null, { dec: n }, null, null, { dec: n }];
  const L = (name, team, opp, n) => ({ sport: 'nba', name, team, opp, games: n ? Array(n).fill({ v: 1 }) : [], ws: ws(n) });
  const w = D.legWarn([L('Anthony Edwards', 'MIN', 'MEM', 10), L('Ja Morant', 'MEM', 'MIN', 3), L('Rudy Gobert', 'MIN', 'MEM', 10), L('Jayson Tatum', 'BOS', 'NYK', 10), L('New Guy', 'BOS', 'NYK', 0)]);
  assert.deepStrictEqual(w[0].same, [1, 2], 'an opponent and a teammate are both the same game');
  assert.deepStrictEqual(w[1].same, [0, 2]);
  assert.strictEqual(w[1].low, true); assert.strictEqual(w[1].n, 3);
  assert.strictEqual(w[0].low, false);
  assert.deepStrictEqual(w[3].same, [4]);
  assert.strictEqual(w[4].low, false, 'no games loaded yet: no low-sample flag');
});
t('watchlist sort: best edge or best L10 hit rate first, rows with no open line last, newest star breaks ties', () => {
  const g = (v, i) => ({ v, date: day(i) });
  // fix round (one Edge): the sort reads the Edge (model minus market, whole points: flMarket.edge, or the pick's own
  // edge when market.js is not loaded), which needs a market price; the supported edge no longer drives it
  const line = (edge, hits) => ({ edge, market: .5, line: 10.5, side: 'over', games: Array.from({ length: 10 }, (_, i) => g(i < hits ? 12 : 8, i)) });
  const row = (name, at, lines) => ({ w: { name, at }, n: { lines }, ch: [] });
  const rows = [row('A', 1, [line(2, 9)]), row('B', 2, [line(8, 5)]), row('C', 3, []), row('D', 4, [line(8, 7), line(-1, 2)])];
  assert.deepStrictEqual(D.sortWatch(rows, 'edge').map(r => r.w.name), ['D', 'B', 'A', 'C']);
  assert.deepStrictEqual(D.sortWatch(rows, 'hit').map(r => r.w.name), ['A', 'D', 'B', 'C']);
  assert.deepStrictEqual(D.sortWatch(rows, 'new').map(r => r.w.name), ['D', 'C', 'B', 'A']);
});
t('my views: a saved Prop Board filter set reads in words, and a broken store reads as no views', () => {
  const f = { sport: 'nba', stat: 'pts', side: 'over', min: 70, games: 10, streak: 0, conf: 'all', q: '' };
  assert.deepStrictEqual(D.viewWords(f, [{ k: 'pts', label: 'Points' }]), ['NBA', 'Points', 'overs', 'L10 70%+', '10+ games']);
  assert.deepStrictEqual(D.viewWords({ sport: 'all', stat: 'all', side: 'all', min: 0 }, []), ['All sports', 'every stat']);
  mem['fl.pbViews'] = '{not json'; assert.deepStrictEqual(D.savedViews(), []);
  mem['fl.pbViews'] = JSON.stringify([{ id: 'v1', name: 'Hot', qs: 'side=over' }, { name: '' }, null]); assert.strictEqual(D.savedViews().length, 1);
});
t('slip image rows: side, line, L10 and season with their games, low n flagged, and no price anywhere', () => {
  const w = (hit, dec) => ({ hit, dec, rate: hit / dec });
  const leg = { name: 'Anthony Edwards', team: 'MIN', opp: 'MEM', side: 'over', line: 25.5, label: 'Points', price: -110, odds: 1.9, games: [], ws: [null, w(8, 10), null, null, w(3, 4)] };
  const { rows, shared } = D.slipRows([leg], [[0]]);
  assert.deepStrictEqual(rows[0], { i: 1, name: 'Anthony Edwards', what: 'Over 25.5 points', ctx: 'MIN v MEM', l10: { pc: '80%', frac: '8/10', low: false, r: 0.8 }, season: { pc: '75%', frac: '3/4', low: true, r: 0.75 } });
  assert.deepStrictEqual(shared, []);
  assert.ok(!/-110|1\.9|odds|price|payout/i.test(JSON.stringify(rows)));
});
t('compare starters: per stat, the two best last-10 hit rates on 8+ games, one row per player, the busiest stats first', () => {
  const R = (name, k, hit, dec) => ({ sport: 'nba', name, k, label: k === 'pts' ? 'Points' : 'Assists', w: { l10: { hit, dec, rate: hit / dec } } });
  const st = D.starters([R('A', 'pts', 8, 10), R('B', 'pts', 9, 10), R('B', 'pts', 7, 10), R('C', 'pts', 6, 7), R('D', 'pts', 5, 10), R('E', 'ast', 7, 10), R('F', 'ast', 6, 10), R('G', 'reb', 9, 10)]);
  assert.deepStrictEqual(st.map(x => [x.k, x.rows.map(r => r.name)]), [['pts', ['B', 'A']], ['ast', ['E', 'F']]], 'C has only 7 games; one rebounds player is not a pair');
  assert.deepStrictEqual(D.starters([]), []);
});
t('slip edge: only for tonight\'s posted line and side, from the model\'s edgeMkt, with the adjusted L10 games', () => {
  const mk = { line: 25.5, side: 'over', edgeMkt: 22.04, pMkt: 0.48, adj: { l10: { rate: 0.7, hit: 8, n: 10 } } };
  assert.deepStrictEqual(D.legEdgeOf({ line: 25.5, side: 'over', mk }), { e: 22, rate: 0.7, hit: 8, n: 10, mkt: 0.48 });
  assert.deepStrictEqual(D.legEdgeOf({ line: 26.5, side: 'over', mk }), { why: 'other line or side' });
  assert.deepStrictEqual(D.legEdgeOf({ line: 25.5, side: 'under', mk }), { why: 'other line or side' });
  assert.deepStrictEqual(D.legEdgeOf({ line: 25.5, side: 'over', mk: { ...mk, edgeMkt: null } }), { why: 'no two-sided price' });
  assert.strictEqual(D.legEdgeOf({ line: 25.5, side: 'over' }), null, 'no open line: nothing shown, nothing invented');
});
t('watchlist today: lines posted tonight for the player, the watched stat counted on its own, the first game\'s opponent', () => {
  const m = (name, k, start, opp = 'MEM') => ({ sport: 'nba', name, k, line: 10.5, start, opp });
  const mk = [m('Anthony Edwards', 'pts', 2e12), m('Anthony Edwards', 'reb', 2e12), m('Ja Morant', 'pts', 2e12, 'MIN'), { ...m('Anthony Edwards', 'ast', 2e12), sport: 'nfl' }];
  assert.deepStrictEqual(D.todayOf({ sport: 'nba', name: 'Anthony Edwards', kind: 'prop', k: 'pts' }, mk), { posted: 2, own: 1, opp: 'MEM', start: 2e12, k: 'pts' });
  assert.deepStrictEqual(D.todayOf({ sport: 'nba', name: 'Anthony Edwards', kind: 'prop', k: 'ast' }, mk), { posted: 2, own: 0, opp: 'MEM', start: 2e12, k: 'ast' });
  assert.deepStrictEqual(D.todayOf({ sport: 'nba', name: 'Rudy Gobert', kind: 'player' }, mk), { posted: 0, own: 0, opp: '', start: null, k: '' });
});
// fix round (one Edge): starters rank by the Edge (model minus market, whole points), so each row carries the pick
// with its edge and market price instead of the hit-rate-vs-market figure (edgeM)
t('compare starters rank by the model edge when a stat has two players with one, and say so', () => {
  const R = (name, k, hit, dec, edgeM) => ({ sport: 'nba', name, k, label: 'Points', w: { l10: { hit, dec, rate: hit / dec } }, p: edgeM == null ? { market: null } : { edge: edgeM, market: .5 } });
  const st = D.starters([R('A', 'pts', 9, 10, 2), R('B', 'pts', 6, 10, 12.5), R('C', 'pts', 7, 10, 8), R('D', 'pts', 10, 10, null)]);
  assert.deepStrictEqual(st.map(x => [x.by, x.rows.map(r => r.name)]), [['edge', ['B', 'C']]]);
  assert.strictEqual(D.starters([R('A', 'pts', 9, 10, 2), R('B', 'pts', 6, 10, null)])[0].by, 'l10', 'one edge is not a ranking');
});
t('slip summary: L10 records pooled, the weakest leg, an all-legs record only when every leg played the same games', () => {
  const w = (hit, dec) => ({ hit, dec, rate: hit / dec });
  const L = (name, team, h, d) => ({ name, team, opp: 'X', games: [], ws: [null, w(h, d)] });
  const legs = [L('Anthony Edwards', 'MIN', 8, 10), L('Ja Morant', 'MEM', 3, 10), L('Jalen Brunson', 'NYK', 6, 10)];
  const X = D.slipSummary(legs, [[0], [1], [2]]);
  assert.deepStrictEqual(X.pooled, { hit: 17, dec: 30, rate: 17 / 30 }); assert.deepStrictEqual(X.weak, { name: 'Ja Morant', hit: 3, dec: 10, rate: 0.3 });
  assert.strictEqual(X.together, null, 'different teams: no all-legs record, nothing multiplied');
  assert.strictEqual(D.slipSummary([{ name: 'A', games: [], ws: [] }], [[0]]).pooled, null, 'no games yet: no number');
});
t('slip odds: model and market per leg on tonight\'s line, flipped for the other side, multiplied only when every leg has both', () => {
  const mk = (line, side, ours, market) => ({ line, side, ours, market });
  const O = D.slipOdds([{ line: 25.5, side: 'over', mk: mk(25.5, 'over', 0.6, 0.5) }, { line: 11.5, side: 'under', mk: mk(11.5, 'over', 0.7, 0.55) }]);
  assert.strictEqual(O.have, 2); assert.strictEqual(O.each[1].model.toFixed(2), '0.30', 'an under leg takes 1 minus the over chance'); assert.strictEqual(O.each[1].market.toFixed(2), '0.45');
  assert.strictEqual(O.model.toFixed(3), '0.180'); assert.strictEqual(O.market.toFixed(3), '0.225'); assert.strictEqual(O.push, false);
  const P = D.slipOdds([{ line: 25.5, side: 'over', mk: mk(25.5, 'over', 0.6, 0.5) }, { line: 26.5, side: 'over', mk: mk(25.5, 'over', 0.6, 0.5) }, { line: 6, side: 'over', mk: mk(6, 'over', 0.5, null) }, { line: 3.5, side: 'over' }]);
  assert.deepStrictEqual(P.each.slice(1).map(x => x.why), ['another line tonight', 'no two-sided price', 'no open line']);
  assert.strictEqual(P.model, null, 'one leg missing: no slip number, never a guess'); assert.strictEqual(P.market, null); assert.strictEqual(P.have, 1); assert.strictEqual(P.push, true);
});
t('glossary: Units, Model chance and Market chance are terms, their labels explain themselves, and every bubble links to the Glossary', () => {
  for (const k of ['units', 'chance', 'mkt', 'edgemkt', 'hit']) assert.ok(A.term(k), k);
  assert.strictEqual(A.term('chance').name, 'Model chance'); assert.match(A.term('units').long, /1 unit|One unit/);
  const L = A.LABEL_TERM; assert.deepStrictEqual(['UNITS', 'MODEL CHANCE', 'MARKET CHANCE', 'EDGE NOW', 'HIT RATE', 'EDGE'].map(x => L[x]), ['units', 'chance', 'mkt', 'edgemkt', 'hit', 'edge']);
});
console.log(`\n${n} passed`);
