#!/usr/bin/env node
/* Floodlight backtest: replays a model walk-forward on stored results, using only what was known before each game,
   and scores it against three baselines. The models are the ones the site runs (model/*.js), loaded as they are.

   Player props (replays the props meter, model/props.js, on each player's games before the pick):
     node tools/backtest.mjs --sport nba --market points --props propbook.json --logs logs.json [--from 2026-10-01]
   Game winner (replays the basketball page model, model/basketball.js, on each team's games so far this season):
     node tools/backtest.mjs --sport nba --market moneyline --games games.json [--from 2026-10-01]
   Stored chances (no replay: scores the chance each graded pick was published with, from the ledgers):
     node tools/backtest.mjs --ledger --record record.json --props propbook.json
   Common: --out reports (the folder for the .md and .json), --name <file stem>, --quiet.

   Inputs (all JSON):
     props   propbook.json or the /api/props/record?receipts=1 export: graded props with line, side, start, result and
             first.{ours, market, price}, close.market (the market's last chance before the start), modelInfo (Prompt 6)
     logs    { players: { "<player name, lower case>": { games: [{ date, home, min, opp, oppAbbr, stats: { pts, ... } }] } } }
     games   { games: [{ date, lg, home, away, hs, as, neutral?, market? (home no-vig chance at the open), close?, priceHome?, priceAway? }] }
   Scored: sample size, Brier, log loss, accuracy, a 10-bucket calibration table; for priced picks, units and ROI at the
   stored price and the mean closing-line movement. Baselines in every report: the market's no-vig chance, a league
   average (the walk-forward rate for that kind of pick) and always-the-favourite (the walk-forward rate at which the
   market favourite won). A model change counts as better only if it beats the baselines out of sample on log loss.

   Metrics come from model/base.js (the same Brier and clipped log loss as tools/calibration_gap.py). */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const B = require(path.join(ROOT, 'model', 'base.js')), PROPS = require(path.join(ROOT, 'model', 'props.js')), BB = require(path.join(ROOT, 'model', 'basketball.js'));

/* ---------- inputs ---------- */
export function entries(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  for (const k of ['entries', 'picks', 'props', 'games']) if (Array.isArray(data[k])) return data[k];
  return Object.entries(data).filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object' && !Array.isArray(v)).map(([k, v]) => ({ key: k, ...v }));
}
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const dayOf = t => new Date(typeof t === 'number' ? (t > 1e11 ? t : t * 1000) : t).toISOString().slice(0, 10);
const decOf = am => { const a = +am; return !isFinite(a) || !a ? null : a > 0 ? 1 + a / 100 : 1 + 100 / -a };

/* League numbers for the game replay come from basketball.js itself (BB_LEAGUES), so they can't drift from the page. */
export function bbLeagues() {
  const src = fs.readFileSync(path.join(ROOT, 'basketball.js'), 'utf8'), out = {};
  for (const m of src.matchAll(/\{ key: '([\w-]+)'[^\n]*?hca: ([\d.]+), sd: ([\d.]+)(?:, total: (\d+))?/g)) {
    const line = m[0]; out[m[1]] = { key: m[1], hca: +m[2], sd: +m[3], total: m[4] ? +m[4] : undefined, college: /college: true/.test(line) };
  }
  return out;
}

/* ---------- scoring ---------- */
function score(rows, pickP = r => r.p) {
  const ps = rows.map(pickP), ys = rows.map(r => r.y);
  return { n: rows.length, brier: B.brier(ps, ys), logLoss: B.logLoss(ps, ys), accuracy: B.accuracy(ps, ys),
    said: rows.length ? ps.reduce((a, b) => a + b, 0) / rows.length : null, won: rows.length ? ys.reduce((a, b) => a + b, 0) / rows.length : null };
}
// a walk-forward rate with a +1/+2 prior: the chance before any picks is 50%
const rate = () => { let k = 0, n = 0; return { get: () => (k + 1) / (n + 2), add: y => { k += y; n++ } } };

function money(rows, take) {
  const bets = rows.filter(r => r.dec && take(r)), units = bets.reduce((a, r) => a + (r.y ? r.dec - 1 : -1), 0);
  return { bets: bets.length, units, roi: bets.length ? units / bets.length : null };
}

/* ---------- player props ---------- */
export function propsRun({ props, logs, sport = 'nba', market = 'points', from = null, to = null, version = 'v1', params = null, keep = false }) {
  const K = { points: 'pts', rebounds: 'reb', assists: 'ast', threes: 'fg3m', pts: 'pts', reb: 'reb', ast: 'ast', fg3m: 'fg3m' }[market] || market;
  const judge = version === 'v2' ? (games, o) => PROPS.judge2(games, { ...o, sport, params: params || undefined }) : PROPS.judge;
  const L = logs?.players || {}, list = entries(props)
    .filter(e => e.sport === sport && e.k === K && (e.result === 'won' || e.result === 'lost') && e.start && !e.test && (!from || dayOf(e.start) >= from) && (!to || dayOf(e.start) < to))
    .sort((a, b) => a.start - b.start);
  const rows = [], skipped = { noLog: 0, shortLog: 0 }, base = { over: rate(), under: rate() }, fav = rate();
  for (const e of list) {
    const first = e.first || {}, mi = e.modelInfo || {}, line = first.line ?? e.line, side = first.side ?? e.side, day = dayOf(e.start);
    const g = L[String(e.player || '').toLowerCase()];
    if (!g) { skipped.noLog++; continue }
    // only games before the pick's day, newest first, in the meter's shape
    const games = g.games.filter(x => x.date < day && x.stats?.[K] != null).sort((a, b) => a.date < b.date ? 1 : -1)
      .map(x => ({ v: x.stats[K], home: x.home, min: x.min, opp: x.opp, oppAbbr: x.oppAbbr, date: x.date }));
    // v2 also gets the venue (from the player's own log for that day, known before the game) and the date; v1 is
    // called the way the board calls it (edge.js), so its numbers stay the ones the site published
    const today = version === 'v2' ? g.games.find(x => x.date === day) : null;
    const J = judge(games, { line, side, stat: K, opp: e.opp, date: e.start * 1000, nextHome: today ? !!today.home : null });
    if (!J) { skipped.shortLog++; continue }
    const y = e.result === 'won' ? 1 : 0, mkt = mi.market_prob ?? first.market ?? null, close = mi.close_market_prob ?? e.close?.market ?? null;
    rows.push({ p: J.p, y, side, key: e.key, mkt: typeof mkt === 'number' ? mkt : null, close: typeof close === 'number' ? close : null, dec: decOf(first.price),
      league: base[side].get(), fav: typeof mkt === 'number' ? (mkt >= .5 ? fav.get() : 1 - fav.get()) : null, stored: first.ours ?? null });
    base[side].add(y); if (typeof mkt === 'number') fav.add(mkt >= .5 ? y : 1 - y);
  }
  const out = finish(rows, { kind: 'props', sport, market: K, from, to, picks: list.length, skipped, model: version === 'v2' ? PROPS.VERSION2 : PROPS.VERSION,
    data: 'propbook (graded props: line, side, result, first market and price, closing market) and player game logs' });
  if (keep) Object.defineProperty(out, 'rows', { value: rows, enumerable: false });
  return out;
}

/* ---------- game winner (basketball page model) ---------- */
export function gamesRun({ games, sport = 'nba', from = null, keep = false, model = null }) {
  const LG = bbLeagues(), l = LG[sport];
  if (!l) throw new Error(`no league numbers for ${sport} in basketball.js`);
  const list = entries(games).filter(g => (g.lg || sport) === sport && g.hs != null && g.as != null && g.hs !== g.as).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const T = {}, row = id => T[id] && T[id].gp ? { gp: T[id].gp, ppg: T[id].pf / T[id].gp, oppg: T[id].pa / T[id].gp } : null;
  const add = (id, pf, pa) => { const t = T[id] ||= { gp: 0, pf: 0, pa: 0 }; t.gp++; t.pf += pf; t.pa += pa };
  const rows = [], skipped = { noHistory: 0 }, home = rate(), fav = rate();
  let i = 0;
  while (i < list.length) {
    // every game of a day is predicted before any of that day's results are added
    const day = list[i].date, todays = [];
    while (i < list.length && list[i].date === day) todays.push(list[i++]);
    for (const g of todays) {
      if (from && g.date < from) continue;
      const H = row(g.home), A = row(g.away);
      if (!H || !A) { skipped.noHistory++; continue }
      const rows_ = Object.values(T).filter(t => t.gp).map(t => ({ gp: t.gp, ppg: t.pf / t.gp, oppg: t.pa / t.gp }));
      const P = (model || BB.model)({ H, A, M: { pH: null, spread: null, total: null }, l, neutral: !!g.neutral, rows: rows_, espnP: null, rankH: g.rankH, rankA: g.rankA, restH: g.restH, restA: g.restA });
      const y = g.hs > g.as ? 1 : 0, mkt = typeof g.market === 'number' ? g.market : null;
      // the model's side: bet home when it says over 50%, else away (priced at the stored price for that side)
      const pick = P.pModel >= .5 ? 'home' : 'away', dec = decOf(pick === 'home' ? g.priceHome : g.priceAway);
      rows.push({ p: P.pModel, y, mkt, close: typeof g.close === 'number' ? g.close : null, dec, side: pick, league: home.get(),
        fav: mkt == null ? null : mkt >= .5 ? fav.get() : 1 - fav.get() });
    }
    for (const g of todays) { add(g.home, g.hs, g.as); add(g.away, g.as, g.hs); home.add(g.hs > g.as ? 1 : 0); if (typeof g.market === 'number') fav.add(g.market >= .5 ? (g.hs > g.as ? 1 : 0) : (g.hs > g.as ? 0 : 1)) }
  }
  const out = finish(rows, { kind: 'games', sport, market: 'moneyline', from, picks: list.length, skipped, model: BB.VERSION, side: true,
    data: 'game results (date, teams, score) with the opening and closing no-vig home chance and the stored prices' });
  if (keep) Object.defineProperty(out, 'rows', { value: rows.map((r, i) => ({ ...r, i })), enumerable: false });
  return out;
}

/* ---------- stored chances (the ledgers as graded) ---------- */
export function ledgerRun({ record, props }) {
  const rows = [], fav = rate(), lg = rate();
  const all = [
    ...entries(record).filter(e => e.ko).map(e => ({ t: e.ko, p: e.modelInfo?.blended_prob ?? e.top, model: e.modelInfo?.model_prob ?? null, r: e.result, mkt: e.modelInfo?.market_prob ?? (e.market || {})[e.pick] ?? null, close: e.modelInfo?.close_market_prob ?? null, test: e.test })),
    ...entries(props).filter(e => e.start).map(e => ({ t: e.start, p: e.modelInfo?.blended_prob ?? e.first?.ours ?? e.ours, model: e.modelInfo?.model_prob ?? null, r: e.result, mkt: e.modelInfo?.market_prob ?? e.first?.market ?? null, close: e.modelInfo?.close_market_prob ?? e.close?.market ?? null, dec: decOf(e.first?.price), test: e.test }))]
    .filter(x => !x.test && (x.r === 'won' || x.r === 'lost') && typeof x.p === 'number').sort((a, b) => a.t - b.t);
  for (const x of all) {
    const y = x.r === 'won' ? 1 : 0, mkt = typeof x.mkt === 'number' ? x.mkt : null;
    rows.push({ p: x.p, y, mkt, close: typeof x.close === 'number' ? x.close : null, dec: x.dec || null, league: lg.get(), fav: mkt == null ? null : mkt >= .5 ? fav.get() : 1 - fav.get(), model: x.model });
    lg.add(y); if (mkt != null) fav.add(mkt >= .5 ? y : 1 - y);
  }
  return finish(rows, { kind: 'ledger', sport: 'all', market: 'stored', picks: all.length, skipped: {}, model: 'as published', data: 'record.json and propbook.json as graded' });
}

/* ---------- the report ---------- */
function finish(rows, meta) {
  const m = score(rows), priced = rows.filter(r => r.mkt != null), favRows = rows.filter(r => r.fav != null);
  const base = {
    market: { ...score(priced, r => r.mkt), model: score(priced) },
    league: score(rows, r => r.league),
    favourite: { ...score(favRows, r => r.fav), model: score(favRows) }
  };
  const clv = rows.filter(r => r.mkt != null && r.close != null), sideClose = r => meta.side && r.side === 'away' ? (1 - r.close) - (1 - r.mkt) : r.close - r.mkt;
  const out = { meta: { ...meta, generated: new Date().toISOString() }, model: m, calibration: B.calibration(rows.map(r => r.p), rows.map(r => r.y), 10), baselines: base,
    money: { all: money(rows, () => true), agree: money(rows, r => r.p > .5), edge: money(rows, r => r.mkt != null && r.p > (meta.side && r.side === 'away' ? 1 - r.mkt : r.mkt)) },
    clv: { n: clv.length, mean: clv.length ? clv.reduce((a, r) => a + sideClose(r), 0) / clv.length : null } };
  out.verdict = verdict(out);
  return out;
}
function verdict(o) {
  const m = o.model.logLoss, b = o.baselines, beats = [];
  if (m == null) return 'No graded picks to score.';
  if (b.league.logLoss != null) beats.push(['league average', m < b.league.logLoss]);
  if (b.market.n) beats.push(['the market (same picks)', b.market.model.logLoss < b.market.logLoss]);
  if (b.favourite.n) beats.push(['always the favourite (same picks)', b.favourite.model.logLoss < b.favourite.logLoss]);
  const lost = beats.filter(x => !x[1]).map(x => x[0]);
  return lost.length ? `Does not beat ${lost.join(', ')} on log loss.` : `Beats ${beats.map(x => x[0]).join(', ')} on log loss.`;
}
const f = (v, d = 3) => v == null ? '–' : (+v).toFixed(d), pc = v => v == null ? '–' : `${(v * 100).toFixed(1)}%`;
export function markdown(o, title) {
  const M = o.meta, b = o.baselines, n = o.model.n;
  const se = n ? Math.sqrt(.25 / n) : null;
  return `# ${title}

${M.synthetic ? '> [!warning] Synthetic data\n> This run used the made-up fixture in tests/fixtures/backtest (tools/backtest_fixture.mjs). It tests the harness. It says nothing about how the model does on real games.\n\n' : ''}| | |
|---|---|
| Model | ${M.model} |
| Market | ${M.sport} ${M.market} |
| Picks read | ${M.picks} |
| Scored | ${n}${Object.entries(M.skipped || {}).filter(([, v]) => v).map(([k, v]) => ` (${v} skipped: ${k})`).join('')} |
| From | ${M.from || 'the start of the data'} |
| Data | ${M.data} |

## Scores (lower is better for Brier and log loss)

| | n | Brier | Log loss | Accuracy | Said | Won |
|---|---:|---:|---:|---:|---:|---:|
| **Model** | ${n} | ${f(o.model.brier)} | ${f(o.model.logLoss)} | ${pc(o.model.accuracy)} | ${pc(o.model.said)} | ${pc(o.model.won)} |
| League average (walk-forward) | ${b.league.n} | ${f(b.league.brier)} | ${f(b.league.logLoss)} | ${pc(b.league.accuracy)} | ${pc(b.league.said)} | ${pc(b.league.won)} |
| Market, no vig | ${b.market.n} | ${f(b.market.brier)} | ${f(b.market.logLoss)} | ${pc(b.market.accuracy)} | ${pc(b.market.said)} | ${pc(b.market.won)} |
| Model on the same priced picks | ${b.market.model.n} | ${f(b.market.model.brier)} | ${f(b.market.model.logLoss)} | ${pc(b.market.model.accuracy)} | | |
| Always the favourite (walk-forward) | ${b.favourite.n} | ${f(b.favourite.brier)} | ${f(b.favourite.logLoss)} | ${pc(b.favourite.accuracy)} | | |

**${o.verdict}**

## Calibration (10 buckets)

| Model said | n | Said | Won | 95% range |
|---|---:|---:|---:|---|
${o.calibration.filter(c => c.n).map(c => `| ${Math.round(c.lo * 100)}–${Math.round(c.hi * 100)}% | ${c.n} | ${pc(c.said)} | ${pc(c.rate)} | ${pc(c.range[0])} to ${pc(c.range[1])} |`).join('\n')}

## Money and the closing line

| | Bets | Units | ROI |
|---|---:|---:|---:|
| Every scored pick at its stored price | ${o.money.all.bets} | ${f(o.money.all.units, 2)} | ${pc(o.money.all.roi)} |
| Only where the model beat the market | ${o.money.edge.bets} | ${f(o.money.edge.units, 2)} | ${pc(o.money.edge.roi)} |

Mean closing-line movement toward the pick: ${o.clv.n ? `${(o.clv.mean * 100).toFixed(2)} points over ${o.clv.n} picks` : 'no picks with both an opening and a closing market'}.

## What this sample can say

${n ? `With ${n} outcomes a hit rate has a 95% range of about ±${(1.96 * se * 100).toFixed(1)} points, so a log-loss difference under about ${f(2 * Math.sqrt(.25 / n), 3)} between two models on these picks is within noise.` : 'Nothing to score.'}
`;
}

/* ---------- command line ---------- */
function args(argv) { const o = {}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (!a.startsWith('--')) continue; const k = a.slice(2), v = argv[i + 1]; if (v == null || v.startsWith('--')) o[k] = true; else { o[k] = v; i++ } } return o }
export function run(o) {
  let out, title;
  if (o.ledger) { out = ledgerRun({ record: o.record ? read(o.record) : null, props: o.props ? read(o.props) : null }); title = 'Backtest: stored chances from the ledgers' }
  else if (['moneyline', 'winner', 'ml'].includes(o.market)) { const g = read(o.games); out = gamesRun({ games: g, sport: o.sport || 'nba', from: o.from }); out.meta.synthetic = !!g._note?.startsWith('SYNTHETIC'); title = `Backtest: ${o.sport || 'nba'} game winner, ${BB.VERSION}` }
  else { const p = read(o.props); out = propsRun({ props: p, logs: read(o.logs), sport: o.sport || 'nba', market: o.market || 'points', from: o.from }); out.meta.synthetic = !!p._note?.startsWith('SYNTHETIC'); title = `Backtest: ${o.sport || 'nba'} ${o.market || 'points'} props, ${PROPS.VERSION}` }
  const dir = path.resolve(o.out || path.join(ROOT, 'reports')), stem = o.name || `backtest-${out.meta.kind === 'ledger' ? 'ledger' : `${out.meta.sport}-${out.meta.market}`}${out.meta.synthetic ? '-synthetic' : ''}-${new Date().toISOString().slice(0, 10)}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, stem + '.json'), JSON.stringify(out, null, 1) + '\n');
  fs.writeFileSync(path.join(dir, stem + '.md'), markdown(out, title));
  return { out, files: [path.join(dir, stem + '.md'), path.join(dir, stem + '.json')] };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const o = args(process.argv.slice(2));
  if (o.help || (!o.ledger && !o.props && !o.games)) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace('/*', '')); process.exit(o.help ? 0 : 1) }
  const { out, files } = run(o), m = out.model, b = out.baselines;
  if (!o.quiet) {
    console.log(`${out.meta.synthetic ? '[synthetic fixture] ' : ''}${out.meta.model}: ${m.n} scored of ${out.meta.picks}`);
    console.log(`  model      Brier ${f(m.brier)}  log loss ${f(m.logLoss)}  accuracy ${pc(m.accuracy)}`);
    console.log(`  league avg Brier ${f(b.league.brier)}  log loss ${f(b.league.logLoss)}`);
    console.log(`  market     Brier ${f(b.market.brier)}  log loss ${f(b.market.logLoss)}  (n ${b.market.n}; model on the same picks ${f(b.market.model.logLoss)})`);
    console.log(`  favourite  Brier ${f(b.favourite.brier)}  log loss ${f(b.favourite.logLoss)}  (n ${b.favourite.n})`);
    console.log(`  units ${f(out.money.all.units, 2)} on ${out.money.all.bets} bets (ROI ${pc(out.money.all.roi)}); closing line ${out.clv.n ? (out.clv.mean * 100).toFixed(2) + ' pts' : '–'}`);
    console.log(`  ${out.verdict}`);
    console.log(`  wrote ${files.map(x => path.relative(process.cwd(), x)).join(', ')}`);
  }
}
