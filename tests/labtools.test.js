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
t('groups: the same player or the same team share nights; other teams stand alone', () => {
  const L = (name, team) => ({ sport: 'nba', name, team });
  const g = D.groups([L('Anthony Edwards', 'MIN'), L('Ja Morant', 'MEM'), L('Rudy Gobert', 'MIN'), L('Ja Morant', 'MEM'), L('Someone', '')]);
  assert.deepStrictEqual(g.map(x => x.slice().sort()), [[0, 2], [1, 3], [4]]);
});
console.log(`\n${n} passed`);
