#!/usr/bin/env node
/* Held-out backtest of the game models' v2 changes and the blend weights, on real past results from ESPN
   (tools/fetch_history.py; the cloud proxy blocks ESPN, so .github/workflows/history.yml fetches them).

   node tools/heldout_v2.mjs --dir history [--out reports] [--write]

   Walk-forward, the way the page sees a game: each season starts empty, every game of a day is predicted from the
   games before that day only, then the day's results are added. The models are the site's own (model/*.js), loaded
   as they are, once with v2 off and once with v2 on; nothing about either is tuned on this data.

   Held out: the newest 40% of each set by date. A change counts as better only when the held-out log loss AND Brier
   are both lower. --write records the verdicts in model/params/flags.json (read by model/blend.js flagV2(name)) and,
   for the blend, writes model/params/stack.json through tools/fit_stack.mjs, which keeps a fitted stack only when it
   beats the hand-set weights on the held-out games.

   1. Soccer, low-score correction (Dixon-Coles, rho -0.08): the page model on the season table and the last five
      results, three-way. Scored on the model's own chance and on the shown chance (blended with the market where
      ESPN lists a price).
   2. College basketball, poll prior: v1 fades the AP-rank bonus to zero over 30 games; v2 is a prior worth 8 games.
      Scored on the model's own chance.
   3. Positional injuries: not testable. ESPN keeps no injury reports for past games, and inventing them is not an
      option, so the flag stays off and the report says why.
   4. Blend weights: the model's chance and the market's no-vig chance, per league (soccer per outcome); the stack is
      fitted on the older 60% and judged on the newer 40% (tools/fit_stack.mjs fitKey). */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const B = require(path.join(ROOT, 'model', 'base.js')); require(path.join(ROOT, 'model', 'blend.js'));
const SO = require(path.join(ROOT, 'model', 'soccer.js')), BB = require(path.join(ROOT, 'model', 'basketball.js'));
const FS = await import(path.join(ROOT, 'tools', 'fit_stack.mjs')), BT = await import(path.join(ROOT, 'tools', 'backtest.mjs'));

export const HELD = .4;
const EPS = 1e-6, clip = p => Math.min(1 - EPS, Math.max(EPS, p));
const OUT3 = ['home', 'draw', 'away'];
// a season: July to June for both sports (a gap of 60+ days between games also starts a new one)
const seasonOf = d => { const [y, m] = d.split('-').map(Number); return m >= 7 ? y : y - 1 };

/* ---------- scoring ---------- */
export function score3(rows, key) {
  const n = rows.length; if (!n) return { n: 0, logLoss: null, brier: null };
  let ll = 0, br = 0;
  for (const r of rows) { const p = r[key]; ll -= Math.log(clip(p[r.y])); for (const o of OUT3) br += (p[o] - (o === r.y ? 1 : 0)) ** 2 }
  return { n, logLoss: ll / n, brier: br / n };
}
export const score2 = (rows, key) => ({ n: rows.length, logLoss: B.logLoss(rows.map(r => r[key]), rows.map(r => r.y)), brier: B.brier(rows.map(r => r[key]), rows.map(r => r.y)) });
export const heldOut = rows => { const s = rows.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); return s.slice(Math.floor(s.length * (1 - HELD))) };
export const better = (before, after) => after.n > 0 && after.logLoss < before.logLoss && after.brier < before.brier;

/* ---------- soccer ---------- */
export function soccerRows(games) {
  const out = [], groups = new Map();
  for (const g of games) { if (g.hs == null || g.as == null) continue; const k = g.lg + ':' + seasonOf(g.date); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g) }
  for (const [, list] of groups) {
    list.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    const T = {}, form = {}, add = (id, f, a) => { const t = T[id] ||= { gp: 0, gf: 0, ga: 0, w: 0, d: 0, l: 0, pts: 0 }; t.gp++; t.gf += f; t.ga += a; const r = f > a ? 'W' : f < a ? 'L' : 'D'; t[r.toLowerCase()]++; t.pts += r === 'W' ? 3 : r === 'D' ? 1 : 0; form[id] = ((form[id] || '') + r).slice(-5) };
    let i = 0;
    while (i < list.length) {
      const day = list[i].date, todays = []; while (i < list.length && list[i].date === day) todays.push(list[i++]);
      for (const g of todays) {
        const H = T[g.home], A = T[g.away]; if (!H?.gp || !A?.gp) continue;   // the page needs both sides in the table
        const rows = Object.values(T).filter(r => r.gp), y = g.hs > g.as ? 'home' : g.hs < g.as ? 'away' : 'draw';
        const ml = g.market ? { home: { p: g.market.home }, draw: { p: g.market.draw }, away: { p: g.market.away } } : null;
        const run = v2 => SO.model({ H, A, rows, formH: form[g.home], formA: form[g.away], ml, v2 });
        const a = run(false), b = run(true);
        out.push({ date: g.date, lg: g.lg, id: g.id, y, market: g.market, open: g.marketOpen || null, v1: a.model, v2: b.model, v1f: a.final, v2f: b.final });
      }
      for (const g of todays) { add(g.home, g.hs, g.as); add(g.away, g.as, g.hs) }
    }
  }
  return out;
}

/* ---------- basketball ---------- */
// The bookmaker's chance for the home side: the no-vig moneyline when ESPN still lists it; otherwise the closing
// point spread turned into a chance with the league's normal curve (the same curve basketball.js uses to turn a chance
// back into a margin). Neither: null, never a guess. ESPN's line text ("BOS -5.5") names the favourite.
export function homeSpread(g) {
  const m = /^\s*([A-Z0-9&.'-]+)\s+([-+]?\d+(?:\.\d+)?)\s*$/i.exec(g.details || '');
  if (m) { const v = +m[2]; if (m[1] === g.abbrH) return v; if (m[1] === g.abbrA) return -v; return null }
  if (/^\s*(even|pk|pick)/i.test(g.details || '')) return 0;
  return null;
}
export function marketOf(g, l) {
  if (typeof g.market === 'number') return { p: g.market, from: 'moneyline' };
  const s = homeSpread(g);
  return s == null ? { p: null, from: null } : { p: BB.phi(-s / l.sd), from: 'spread' };
}

export function basketballRows(games, key) {
  const l = BT.bbLeagues()[key]; if (!l) throw new Error(`no league numbers for ${key} in basketball.js`);
  const out = [], seasons = new Map();
  for (const g of games) { if (g.hs == null || g.as == null || g.hs === g.as) continue; const s = seasonOf(g.date); if (!seasons.has(s)) seasons.set(s, []); seasons.get(s).push(g) }
  for (const [, list] of seasons) {
    list.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    const T = {}, row = id => T[id]?.gp ? { gp: T[id].gp, ppg: T[id].pf / T[id].gp, oppg: T[id].pa / T[id].gp } : null;
    let i = 0;
    while (i < list.length) {
      const day = list[i].date, todays = []; while (i < list.length && list[i].date === day) todays.push(list[i++]);
      const rows = Object.keys(T).map(row).filter(Boolean);
      for (const g of todays) {
        const H = row(g.home), A = row(g.away);
        // college: a ranked side with no games yet still has its poll prior; otherwise the page needs both records
        if ((!H || !A) && !(l.college && (g.rankH || g.rankA))) continue;
        const x = { H, A, M: { pH: null, spread: null, total: null }, l, neutral: !!g.neutral, rows, espnP: null, rankH: g.rankH, rankA: g.rankA };
        const a = BB.model({ ...x }), b = BB.model({ ...x, v2: true });
        const mk = marketOf(g, l);
        out.push({ date: g.date, lg: key, id: g.id, y: g.hs > g.as ? 1 : 0, market: mk.p, marketFrom: mk.from, open: typeof g.marketOpen === 'number' ? g.marketOpen : null, v1: a.pModel, v2: b.pModel,
          ranked: !!(g.rankH || g.rankA), early: Math.min(H?.gp || 0, A?.gp || 0) < 10 });
      }
      for (const g of todays) for (const [id, f, a] of [[g.home, g.hs, g.as], [g.away, g.as, g.hs]]) { const t = T[id] ||= { gp: 0, pf: 0, pa: 0 }; t.gp++; t.pf += f; t.pa += a }
    }
  }
  return out;
}

/* ---------- the report ---------- */
const f = (v, d = 4) => v == null ? '–' : (+v).toFixed(d);
const d = (a, b) => a == null || b == null ? '–' : ((b - a) >= 0 ? '+' : '−') + Math.abs(b - a).toFixed(4);
const line = (name, set, A, Bv, verdict) => `| ${name} | ${set} | ${A.n} | ${f(A.logLoss)} | ${f(Bv.logLoss)} | ${d(A.logLoss, Bv.logLoss)} | ${f(A.brier)} | ${f(Bv.brier)} | ${d(A.brier, Bv.brier)} | ${verdict} |`;

export function evaluate({ soccer = [], cbb = [], nba = [] }) {
  const R = { tables: [], flags: {}, blend: [], counts: {} };
  // 1. soccer DC
  const S = soccerRows(soccer), Sh = heldOut(S), Shm = heldOut(S.filter(r => r.market));
  R.counts.soccer = { games: soccer.length, predicted: S.length, held: Sh.length, priced: S.filter(r => r.market).length };
  const s1 = score3(Sh, 'v1'), s2 = score3(Sh, 'v2'), sf1 = score3(Shm, 'v1f'), sf2 = score3(Shm, 'v2f');
  const socOn = better(s1, s2);
  R.tables.push(['Soccer low-score correction (model alone)', 'held out', s1, s2, socOn ? 'better on both' : 'not better on both'],
    ['Soccer low-score correction (shown chance, priced games)', 'held out', sf1, sf2, better(sf1, sf2) ? 'better on both' : 'not better on both'],
    ['Soccer low-score correction (model alone)', 'all games', score3(S, 'v1'), score3(S, 'v2'), 'for reference']);
  R.flags.soccerDC = socOn;
  // 2. college basketball poll prior
  const C = basketballRows(cbb, 'cbb'), Ch = heldOut(C);
  R.counts.cbb = { games: cbb.length, predicted: C.length, held: Ch.length, priced: C.filter(r => r.market != null).length, fromSpread: C.filter(r => r.marketFrom === 'spread').length, ranked: C.filter(r => r.ranked).length };
  const c1 = score2(Ch, 'v1'), c2 = score2(Ch, 'v2'), cbbOn = better(c1, c2);
  const Cr = Ch.filter(r => r.ranked), Ce = C.filter(r => r.ranked && r.early);
  R.tables.push(['College basketball poll prior', 'held out', c1, c2, cbbOn ? 'better on both' : 'not better on both'],
    ['College basketball poll prior', 'held out, a ranked side', score2(Cr, 'v1'), score2(Cr, 'v2'), 'for reference'],
    ['College basketball poll prior', 'all, ranked side, under 10 games', score2(Ce, 'v1'), score2(Ce, 'v2'), 'for reference']);
  R.flags.cbbPrior = cbbOn;
  // 3. positional injuries: no history to test on
  R.flags.injuryPositions = false;
  // 4. blend weights: the hand-set market share against a stack fitted on the older 60%
  const N = basketballRows(nba, 'nba');
  R.counts.nba = { games: nba.length, predicted: N.length, priced: N.filter(r => r.market != null).length, fromSpread: N.filter(r => r.marketFrom === 'spread').length };
  const rows = [];
  // basketball: the page's own model (v1 is what runs today; v2 only for cbb if it passed)
  for (const r of N) if (r.market != null) rows.push({ key: 'nba', t: r.date, model: r.v1, market: r.market, y: r.y });
  for (const r of C) if (r.market != null) rows.push({ key: 'cbb', t: r.date, model: cbbOn ? r.v2 : r.v1, market: r.market, y: r.y });
  for (const r of S) if (r.market) for (const o of OUT3) rows.push({ key: 'soccer:' + o, t: r.date, model: (socOn ? r.v2 : r.v1)[o], market: r.market[o], y: r.y === o ? 1 : 0 });
  R.blend = FS.run(rows);
  // soccer uses a fitted stack only when all three outcomes have one (model/soccer.js), so keep all three or none
  const soc = R.blend.filter(b => b.key.startsWith('soccer:'));
  if (soc.length && !soc.every(b => b.kept)) for (const b of soc) if (b.kept) { b.kept = false; b.reason = 'kept only with all three soccer outcomes; not every outcome passed' }
  return R;
}

export function markdown(R) {
  const t = R.tables.map(([n, s, a, b, v]) => line(n, s, a, b, v)).join('\n');
  const yes = k => R.flags[k] ? '**on**' : 'off';
  return `# Held-out backtest: game models v2 and the blend weights

Real past results from ESPN's scoreboards (tools/fetch_history.py), replayed walk-forward with the site's own models.
Held out: the newest ${HELD * 100}% of each set by date. A change is switched on only when the held-out log loss AND
Brier are both lower. Lower is better for both. Soccer is scored three-way (Brier summed over home, draw and away).

| Change | Games | n | Log loss before | Log loss after | Δ | Brier before | Brier after | Δ | Verdict |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
${t}

Data: soccer ${R.counts.soccer.games} games (Premier League, LaLiga, Bundesliga, Serie A, Ligue 1), ${R.counts.soccer.predicted} predicted (both sides already in the table), ${R.counts.soccer.priced} with a market price. College basketball ${R.counts.cbb.games} games, ${R.counts.cbb.predicted} predicted, ${R.counts.cbb.ranked} with a ranked side, ${R.counts.cbb.priced} priced (${R.counts.cbb.fromSpread} of them from the closing spread). NBA ${R.counts.nba.games} games, ${R.counts.nba.priced} priced (${R.counts.nba.fromSpread} from the spread). Where ESPN keeps only the point spread, the market chance is the spread on the league's normal curve, the same curve basketball.js uses.

## Flags

| Flag | What it changes | Result |
|---|---|---|
| soccerDC | Dixon-Coles low-score correction in the soccer page model | ${yes('soccerDC')} |
| cbbPrior | College basketball poll prior worth 8 games, instead of a bonus fading over 30 | ${yes('cbbPrior')} |
| injuryPositions | Injuries weighted by position | off: not testable. ESPN keeps no injury reports for past games, and none are invented. |

The other v2 changes stay behind fl.flag.modelV2 as before: the cup fallback (PR 108) and the recent-results fallback (PR 114) have no past page predictions to score.

## Blend weights

${FS.markdown(R.blend, { title: 'Model and market, per league' }).replace(/^## .*\n\n/, '')}
`;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const a = process.argv.slice(2), arg = (k, dv) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : dv };
  const dir = arg('--dir', 'history'), out = arg('--out', 'reports'), load = n => { try { return JSON.parse(fs.readFileSync(path.join(dir, n + '.json'), 'utf8')).games || [] } catch { return [] } };
  const R = evaluate({ soccer: load('soccer'), cbb: load('cbb'), nba: load('nba') }), md = markdown(R);
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'heldout-v2.md'), md);
  fs.writeFileSync(path.join(out, 'heldout-v2.json'), JSON.stringify({ tables: R.tables.map(([name, set, before, after, verdict]) => ({ name, set, before, after, verdict })), flags: R.flags, counts: R.counts,
    blend: R.blend.map(({ gapRows, ...b }) => b) }, null, 1) + '\n');
  console.log(md);
  if (a.includes('--write')) {
    fs.writeFileSync(path.join(ROOT, 'model', 'params', 'flags.json'), JSON.stringify({ about: 'Game model v2 changes switched on for everyone because the held-out backtest (tools/heldout_v2.mjs, reports/heldout-v2.md) showed lower log loss AND Brier. fl.flag.modelV2 still turns every v2 change on for testing.', generated: new Date().toISOString().slice(0, 10), flags: R.flags }, null, 1) + '\n');
    fs.writeFileSync(path.join(ROOT, 'model', 'params', 'stack.json'), JSON.stringify(FS.params(R.blend, 'ESPN past results, tools/heldout_v2.mjs'), null, 1) + '\n');
  }
}
