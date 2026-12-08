// Makes the SYNTHETIC test data for tools/backtest.mjs: made-up players, games and prices from a fixed seed, so the
// harness and its regression gate can run anywhere. Not real results; never report them as the model's record.
// Run: node tools/backtest_fixture.mjs   (writes tests/fixtures/backtest/*.json)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'tests', 'fixtures', 'backtest');
let seed = 20261208; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) };
const day0 = Date.UTC(2026, 9, 21), DAY = 864e5, ymd = t => new Date(t).toISOString().slice(0, 10);
const TEAMS = Array.from({ length: 30 }, (_, i) => ({ id: String(i + 1), name: `Team ${i + 1}`, abbr: `T${String(i + 1).padStart(2, '0')}`, str: gauss() * 4.5 }));
const NOTE = 'SYNTHETIC fixture from tools/backtest_fixture.mjs (seed 20261208). Made-up data for testing the harness, not real results.';

// games: 30 teams, about 41 games each, home court 2.4 points, sd 12
const games = [];
for (let d = 0; d < 82; d++) {
  const order = TEAMS.map(t => [rnd(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  for (let i = 0; i + 1 < order.length; i += 2) {
    if (rnd() < .5) continue;
    const h = order[i], a = order[i + 1], m = h.str - a.str + 2.4, margin = m + gauss() * 12, total = 226 + gauss() * 14;
    const hs = Math.round(total / 2 + margin / 2), as = Math.round(total / 2 - margin / 2) - (Math.round(total / 2 + margin / 2) === Math.round(total / 2 - margin / 2) ? 1 : 0);
    const truth = 0.5 * (1 + erf(m / 12 / Math.SQRT2)), open = clamp(truth + gauss() * .045), close = clamp(open + (truth - open) * .4 + gauss() * .015);
    games.push({ date: ymd(day0 + d * DAY), lg: 'nba', home: h.id, away: a.id, hs, as, market: +open.toFixed(4), close: +close.toFixed(4), priceHome: american(open * 1.045), priceAway: american((1 - open) * 1.045) });
  }
}
// players: 40, a points log in every game their team played; props on games 15+ with a line near their recent level
const players = {}, props = [];
const roster = TEAMS.flatMap(t => [0, 1].map(k => ({ team: t, name: `Player ${t.abbr}-${k + 1}`, mu: 12 + rnd() * 18, sd: 4 + rnd() * 4, min: 26 + rnd() * 10 }))).slice(0, 40);
for (const p of roster) {
  const mine = games.filter(g => g.home === p.team.id || g.away === p.team.id);
  const log = mine.map(g => { const home = g.home === p.team.id, opp = TEAMS[+(home ? g.away : g.home) - 1]; const min = Math.round(p.min + gauss() * 3);
    return { date: g.date, home, min, opp: opp.name, oppAbbr: opp.abbr, stats: { pts: Math.max(0, Math.round(p.mu * (min / p.min) + (home ? .8 : -.8) + gauss() * p.sd)) } } });
  players[p.name.toLowerCase()] = { team: p.team.abbr, games: log };
  log.forEach((g, i) => {
    if (i < 15 || rnd() < .55) return;
    const prior = log.slice(Math.max(0, i - 10), i).map(x => x.stats.pts), recent = prior.reduce((a, b) => a + b, 0) / prior.length;
    const line = Math.floor(recent + gauss() * 1.5) + .5, side = rnd() < .62 ? 'over' : 'under', v = g.stats.pts;
    const pTrue = 1 - 0.5 * (1 + erf((line - p.mu * (g.min / p.min)) / p.sd / Math.SQRT2)), mk = clamp((side === 'over' ? pTrue : 1 - pTrue) + gauss() * .06);
    const ours = clamp(mk + gauss() * .07), result = v === line ? 'push' : (v > line) === (side === 'over') ? 'won' : 'lost';
    const start = Math.round((Date.parse(g.date) + 23 * 3600e3) / 1000), close = clamp(mk + gauss() * .03);
    props.push({ key: `nba:${g.date}:${p.name.toLowerCase()}:pts`, sport: 'nba', player: p.name, team: p.team.abbr, opp: g.oppAbbr, k: 'pts', label: 'Points', line, side, start, result, actual: String(v),
      first: { line, side, ours: +ours.toFixed(3), market: +mk.toFixed(3), price: american(mk * 1.04), at: start - 5 * 3600 }, close: { line, side, market: +close.toFixed(3), at: start - 600 } });
  });
}
function erf(x) { const t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y }
function clamp(p) { return Math.min(.97, Math.max(.03, p)) }
function american(p) { p = Math.min(.97, Math.max(.03, p)); return Math.round(p >= .5 ? -100 * p / (1 - p) : 100 * (1 - p) / p) }
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'nba_games.json'), JSON.stringify({ _note: NOTE, games }) + '\n');
fs.writeFileSync(path.join(OUT, 'nba_logs.json'), JSON.stringify({ _note: NOTE, players }) + '\n');
fs.writeFileSync(path.join(OUT, 'nba_props.json'), JSON.stringify({ _note: NOTE, entries: props }) + '\n');
console.log(`synthetic fixture: ${games.length} games, ${Object.keys(players).length} players, ${props.length} props`);
