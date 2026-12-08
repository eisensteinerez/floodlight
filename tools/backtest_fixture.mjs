// Makes the SYNTHETIC test data for tools/backtest.mjs: made-up players, games and prices from a fixed seed, so the
// harness and its regression gate can run anywhere. Not real results; never report them as the model's record.
// Run: node tools/backtest_fixture.mjs   (writes tests/fixtures/backtest/*.json)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'tests', 'fixtures', 'backtest');
let seed = 20261208; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) };
// a second stream (Prompt 7) for rebounds, assists and threes, so adding them leaves the points data exactly as it was
let seed2 = 20261209; const rnd2 = () => (seed2 = (seed2 * 1664525 + 1013904223) >>> 0) / 4294967296;
const gauss2 = () => { let u = 0, v = 0; while (!u) u = rnd2(); while (!v) v = rnd2(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) };
function gamma2(k) { if (k < 1) return gamma2(k + 1) * Math.pow(rnd2() || 1e-9, 1 / k); const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d); for (;;) { let x, v; do { x = gauss2(); v = 1 + c * x } while (v <= 0); v = v * v * v; const u = rnd2(); if (u < 1 - .0331 * x ** 4 || Math.log(u) < .5 * x * x + d * (1 - v + Math.log(v))) return d * v } }
function pois2(l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd2() } while (p > L); return k - 1 }
// how each extra stat is spread: rebounds and assists overdispersed (negative binomial, size r), threes Poisson.
// A second game on consecutive days takes 8% off all three (points have no such effect, so a rest adjustment fitted on
// points should be rejected and one fitted on these kept: the fitting command is tested both ways)
const EXTRA = { reb: { lo: 3, hi: 11, r: 6 }, ast: { lo: 1.5, hi: 8, r: 8 }, fg3m: { lo: .6, hi: 3.5, r: Infinity } }, B2B = .92;
function lgam(x) { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .1208650973866179e-2, -.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (const q of c) s += q / ++y; return -t + Math.log(2.5066282746310005 * s / x) }
const nbCdf = (k, m, r) => { if (k < 0) return 0; if (!isFinite(r)) { let s = 0, t = Math.exp(-m); for (let i = 0; i <= k; i++) { s += t; t *= m / (i + 1) } return Math.min(1, s) } const q = r / (r + m); let s = 0; for (let i = 0; i <= k; i++) s += Math.exp(lgam(i + r) - lgam(r) - lgam(i + 1) + r * Math.log(q) + i * Math.log(1 - q)); return Math.min(1, s) };
const more = [];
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
  // the extra stats, from the second stream only
  const tr = Object.fromEntries(Object.entries(EXTRA).map(([k, e]) => [k, e.lo + rnd2() * (e.hi - e.lo)]));
  log.forEach((g, i) => {
    const b2b = i > 0 && Date.parse(g.date) - Date.parse(log[i - 1].date) === DAY, f = (g.min / p.min) * (b2b ? B2B : 1);
    for (const [k, e] of Object.entries(EXTRA)) { const m = tr[k] * f; g.stats[k] = isFinite(e.r) ? pois2(gamma2(e.r) * m / e.r) : pois2(m) }
    if (i < 15) return;
    for (const [k, e] of Object.entries(EXTRA)) {
      if (rnd2() < .6) continue;
      const prior = log.slice(Math.max(0, i - 10), i).map(x => x.stats[k]), recent = prior.reduce((a, b) => a + b, 0) / prior.length;
      // one line in five is a whole number, so pushes happen
      const line = rnd2() < .2 ? Math.max(1, Math.round(recent)) : Math.max(0, Math.floor(recent + gauss2() * .6)) + .5, side = rnd2() < .6 ? 'over' : 'under', v = g.stats[k];
      const m = tr[k] * f, under = nbCdf(Math.ceil(line) - 1, m, e.r), push = Number.isInteger(line) ? nbCdf(line, m, e.r) - under : 0, over = 1 - under - push;
      const pTrue = (side === 'over' ? over : under) / (1 - push), mk = clamp(pTrue + gauss2() * .05), close = clamp(mk + gauss2() * .03);
      const result = v === line ? 'push' : (v > line) === (side === 'over') ? 'won' : 'lost', start = Math.round((Date.parse(g.date) + 23 * 3600e3) / 1000);
      more.push({ key: `nba:${g.date}:${p.name.toLowerCase()}:${k}`, sport: 'nba', player: p.name, team: p.team.abbr, opp: g.oppAbbr, k, label: k, line, side, start, result, actual: String(v),
        first: { line, side, ours: +clamp(mk + gauss2() * .06).toFixed(3), market: +mk.toFixed(3), price: american(mk * 1.04), at: start - 5 * 3600 }, close: { line, side, market: +close.toFixed(3), at: start - 600 } });
    }
  });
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
fs.writeFileSync(path.join(OUT, 'nba_props_more.json'), JSON.stringify({ _note: NOTE + ' Rebounds, assists and threes (Prompt 7).', entries: more }) + '\n');
console.log(`synthetic fixture: ${games.length} games, ${Object.keys(players).length} players, ${props.length} points props, ${more.length} other props`);
