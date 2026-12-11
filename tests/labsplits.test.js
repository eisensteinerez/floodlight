// The Lab's Splits section in Node (labsplits.js flLabSplits.model and html): counting, the groups, filters that leave a
// split out, small samples, tonight's rest and seasons. Run: node tests/labsplits.test.js
const assert = require('assert');
const L = require('../labsplits.js');
const { player } = require('./fixtures/lab_splits_player');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };
// lab.html sets season and rest on each game before anything is drawn; the same here
function prep(p) {
  p.games.forEach((g, i) => { const d = new Date(g.date + 'T12:00:00'), y = d.getFullYear(), m = d.getMonth(); g.season = m >= 7 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`;
    const prev = p.games[i + 1]; g.rest = prev ? Math.round((d - new Date(prev.date + 'T12:00:00')) / 864e5) - 1 : null });
  return p;
}
const P = prep(player()), o = (x = {}) => ({ k: 'pts', stat: 'Points', line: 25.5, side: 'over', yes: false, f: { season: 'all', venue: 'all', opp: '', minMin: 0, maxMin: 0, rest: 'all', res: 'all', comp: 'all' }, ...x });

t('rate: a game on the line is a push and leaves the rate', () => {
  const r = L.rate([{ v: { pts: 10 } }, { v: { pts: 12 } }, { v: { pts: 11 } }, { v: {} }], 'pts', 11, 'over');
  assert.deepStrictEqual([r.n, r.hit, r.push, r.dec, r.pct, r.avg], [3, 1, 1, 2, .5, 11]);
});
t('groups: venue, result, workload, schedule and competition; each split counts only its own games', () => {
  const m = L.model(P, P.games, o());
  assert.deepStrictEqual(m.groups.map(g => g.id), ['venue', 'result', 'workload', 'schedule', 'competition']);
  const v = m.groups[0].rows; assert.strictEqual(v[0].n + v[1].n, P.games.filter(g => g.home != null).length);
  const comp = m.groups.find(g => g.id === 'competition').rows; assert.deepStrictEqual(comp.map(r => r.label), ['Regular season', 'Playoffs']); assert.strictEqual(comp[1].n, 8);
  for (const g of m.groups) for (const r of g.rows) assert.ok(r.hit <= r.dec && r.dec <= r.n);
  assert.strictEqual(m.all.n, 70); assert.ok(m.mixed); assert.deepStrictEqual(m.seasons, ['2026-27', '2025-26']);
});
t('a filter leaves the other side of its own split out by name, not as a zero', () => {
  const gs = P.games.filter(g => g.home === true), m = L.model(P, gs, o({ f: { ...o().f, venue: 'home' } }));
  const away = m.groups[0].rows[1]; assert.match(away.off, /Home only/);
  const h = L.html(P, gs, o({ f: { ...o().f, venue: 'home' } })); assert.match(h, /Left out by the Home only filter/); assert.match(h, /data-lspx="venue"/); assert.match(h, /data-lsp="reset"/);
});
t('tonight’s rest comes from the next game’s date, and its row is the selected one', () => {
  const m = L.model(P, P.games, o()); assert.ok(m.nextRest); assert.strictEqual(m.nextRest.days, 1);
  const h = L.html(P, P.games, o()); assert.match(h, /class="lsp-r is-sel[^"]*"[^>]*><th[^>]*><button[^>]*data-lspsel="rest:1"/);
  assert.strictEqual((h.match(/lsp-r is-sel/g) || []).length, 1);
});
t('under 5 decided games: the count and Small sample, no rate and no dot; 5–9 games: a rate and Small sample', () => {
  const few = P.games.slice(0, 4), h = L.html(P, few, o());
  assert.ok(!/lsp-dot/.test(h)); assert.match(h, /Small sample/);
  const nine = L.html(P, P.games.slice(0, 9), o()); assert.match(nine, /lsp-dot/); assert.match(nine, /is-small/);
});
t('opponents: one row per opponent with its games; the column names the side', () => {
  const m = L.model(P, P.games, o()); assert.strictEqual(m.opps.reduce((s, r) => s + r.n, 0), 70); assert.strictEqual(m.opps.length, 12);
  assert.match(L.html(P, P.games, o({ side: 'under' })), /Under hit rate/);
});
t('a yes/no market: no average column, "Yes rate", and no Result group for the win market', () => {
  const gs = P.games.map(g => ({ ...g, v: { win: g.res === 'W' ? 1 : 0 } })), h = L.html(P, gs, o({ k: 'win', line: .5, yes: true, stat: 'Win' }));
  assert.match(h, /Yes rate/); assert.ok(!/>Avg</.test(h)); assert.ok(!L.model(P, gs, o({ k: 'win', line: .5 })).groups.some(g => g.id === 'result'));
});
t('no games pass the filters: a plain message, the toolbar stays', () => {
  const h = L.html(P, [], o({ f: { ...o().f, res: 'W', rest: 'b2b' } })); assert.match(h, /No games pass these filters/); assert.match(h, /data-f="season"/);
});
console.log(`${n} passed`);
