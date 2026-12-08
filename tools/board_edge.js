// The average raw edge on one day's board, read by edge.js propPick exactly as the pages read it.
// Builds the board from the backtest fixture (or a real propbook and logs): every prop of the busiest day, its player's
// games before that day, the stored market chance as a two-book price. Prints JSON.
// Run: node tools/board_edge.js [--edge path/to/edge.js] [--props file] [--logs file] [--day YYYY-MM-DD]
const path = require('path'), fs = require('fs'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null };
const edgeFile = arg('edge') || path.join(ROOT, 'edge.js');
const props = JSON.parse(fs.readFileSync(arg('props') || path.join(ROOT, 'tests/fixtures/backtest/nba_props.json'), 'utf8'));
const logs = JSON.parse(fs.readFileSync(arg('logs') || path.join(ROOT, 'tests/fixtures/backtest/nba_logs.json'), 'utf8')).players;
global.window = global;
global.document = { hidden: false, documentElement: {}, addEventListener() {}, dispatchEvent() {} };
global.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o?.detail } };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.location = { search: '', hash: '' };
for (const f of ['core.js', 'model/base.js', 'model/props.js', 'meter.js', 'market.js', 'labcore.js']) require(path.join(ROOT, f));
vm.runInThisContext(fs.readFileSync(edgeFile, 'utf8'), { filename: 'edge.js' });
const list = (props.entries || props).filter(e => e.first && typeof e.first.market === 'number');
const dayOf = e => new Date(e.start * 1000).toISOString().slice(0, 10);
const count = {}; list.forEach(e => { count[dayOf(e)] = (count[dayOf(e)] || 0) + 1 });
const day = arg('day') || Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
const picks = [];
for (const e of list.filter(e => dayOf(e) === day)) {
  const L = logs[String(e.player).toLowerCase()]; if (!L) continue;
  const games = L.games.filter(g => g.date < day && g.stats?.[e.k] != null).sort((a, b) => a.date < b.date ? 1 : -1).map(g => [g.stats[e.k], g.home ? 1 : 0, g.min, g.opp, g.oppAbbr, g.date]);
  const mOver = e.first.side === 'over' ? e.first.market : 1 - e.first.market;
  const p = window.flEdge.propPick({ player: e.player, k: e.k, label: e.k, line: e.first.line, side: e.first.side, team: e.team, opp: e.opp, games, offers: [{ book: 'a', line: e.first.line, pOver: mOver }, { book: 'b', line: e.first.line, pOver: mOver }] }, 'nba');
  if (p && p.edge != null) picks.push(p.edge);
}
const mean = picks.reduce((a, b) => a + b, 0) / (picks.length || 1);
console.log(JSON.stringify({ day, picks: picks.length, meanEdge: +mean.toFixed(2), positive: picks.filter(x => x > 0).length, negative: picks.filter(x => x < 0).length, min: Math.min(...picks), max: Math.max(...picks) }));
