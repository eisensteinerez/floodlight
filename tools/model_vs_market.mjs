#!/usr/bin/env node
/* Model against market on the held-out games, and where the model beats the closing line.

   node tools/model_vs_market.mjs --dir history [--out reports]

   Data: tools/fetch_history.py (ESPN scoreboards and game summaries, the site's own source; run in GitHub Actions
   because the cloud proxy blocks ESPN). The games and the walk-forward model rows are tools/heldout_v2.mjs's, so the
   model is the live one: soccer with the low-score correction, college basketball with the poll prior (both switched
   on in model/params/flags.json), the NBA as before. Held out: the newest 40% of each sport by date.

   1. Scores: the model alone against the market's no-vig closing chance (log loss and Brier; soccer three-way).
   2. Where we disagree: on each game, the side where the model's chance is furthest above the closing market's (the
      side the site would lean to), bucketed by that gap. For each bucket: games, how often that side won, what the
      model and the market said, and the result of 1 unit on it at the no-vig closing price (no bookmaker margin, so
      this is the best case; a real price is worse by the margin).
   3. Closing line: where ESPN keeps the opening moneyline too, the side the model preferred against the OPENING price,
      and whether the market moved toward it by the close (half a point of chance or more). Moving toward the model's
      side is "beating the closing line": the market came round to the model before the game.
   Nothing here is fitted, so nothing is switched on by this report. */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { soccerRows, basketballRows, heldOut } from './heldout_v2.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const EPS = 1e-6, clip = p => Math.min(1 - EPS, Math.max(EPS, p)), OUT3 = ['home', 'draw', 'away'];
export const BUCKETS = [[0, 2, '0–2 pts'], [2, 5, '2–5 pts'], [5, 10, '5–10 pts'], [10, 101, '10+ pts']];
export const MOVE = 0.005;   // half a point of chance: smaller moves are "no change"
const flags = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'model', 'params', 'flags.json'), 'utf8')).flags || {} } catch { return {} } };

function wilson(k, n, z = 1.96) {
  if (!n) return null; const p = k / n, z2 = z * z, d = 1 + z2 / n, c = (p + z2 / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

/* one row per game in a common shape: probs for each side from the model, the closing and opening market, the outcome */
export function gamesOf(rows, sport, live) {
  const out = [];
  for (const r of rows) {
    if (sport === 'soccer') {
      if (!r.market) continue; const m = live ? r.v2 : r.v1;
      out.push({ sport, date: r.date, y: r.y, sides: OUT3, model: m, close: r.market, open: r.open || null });
    } else {
      if (r.market == null) continue; const p = live ? r.v2 : r.v1;
      out.push({ sport, date: r.date, y: r.y ? 'home' : 'away', sides: ['home', 'away'], model: { home: p, away: 1 - p },
        close: { home: r.market, away: 1 - r.market }, open: typeof r.open === 'number' && r.marketFrom === 'moneyline' ? { home: r.open, away: 1 - r.open } : null });
    }
  }
  return out;
}

export function scores(G) {
  const n = G.length; if (!n) return { n: 0 };
  let llM = 0, llK = 0, brM = 0, brK = 0;
  for (const g of G) {
    llM -= Math.log(clip(g.model[g.y])); llK -= Math.log(clip(g.close[g.y]));
    for (const s of g.sides) { const y = s === g.y ? 1 : 0; brM += (g.model[s] - y) ** 2; brK += (g.close[s] - y) ** 2 }
  }
  // two-way Brier is reported per game on both sides (twice the one-side Brier), the same convention as soccer's three-way
  return { n, model: { logLoss: llM / n, brier: brM / n }, market: { logLoss: llK / n, brier: brK / n } };
}

// the side the model likes most against a market (largest model minus market), and that gap in points
export const lean = (g, mk) => g.sides.map(s => ({ s, gap: (g.model[s] - mk[s]) * 100 })).sort((a, b) => b.gap - a.gap)[0];
const bucketOf = gap => (BUCKETS.find(([lo, hi]) => gap >= lo && gap < hi) || [])[2] || null;

export function disagreement(G) {
  const by = new Map(BUCKETS.map(b => [b[2], []]));
  for (const g of G) { const L = lean(g, g.close), b = bucketOf(L.gap); if (b) by.get(b).push({ g, s: L.s }) }
  return BUCKETS.map(([, , label]) => {
    const xs = by.get(label), n = xs.length, won = xs.filter(x => x.g.y === x.s).length;
    const said = n ? xs.reduce((a, x) => a + x.g.model[x.s], 0) / n : null, mkt = n ? xs.reduce((a, x) => a + x.g.close[x.s], 0) / n : null;
    const units = xs.reduce((a, x) => a + (x.g.y === x.s ? 1 / x.g.close[x.s] - 1 : -1), 0);
    return { bucket: label, n, won, rate: n ? won / n : null, ci: wilson(won, n), said, market: mkt, units: n ? units : null, roi: n ? units / n : null };
  });
}

export function closingLine(G) {
  const withOpen = G.filter(g => g.open), rows = [];
  for (const g of withOpen) { const L = lean(g, g.open); if (L.gap <= 0) continue; const mv = g.close[L.s] - g.open[L.s]; rows.push({ g, s: L.s, gap: L.gap, mv }) }
  const sum = xs => { const n = xs.length, beat = xs.filter(x => x.mv >= MOVE).length, against = xs.filter(x => x.mv <= -MOVE).length;
    return { n, beat, against, flat: n - beat - against, rate: beat + against ? beat / (beat + against) : null, move: n ? xs.reduce((a, x) => a + x.mv * 100, 0) / n : null,
      won: xs.filter(x => x.g.y === x.s).length } };
  return { games: G.length, withOpen: withOpen.length, all: sum(rows), byBucket: BUCKETS.map(([lo, hi, label]) => ({ bucket: label, ...sum(rows.filter(x => x.gap >= lo && x.gap < hi)) })) };
}

export function evaluate({ soccer = [], cbb = [], nba = [] }, F = flags()) {
  const sets = { soccer: gamesOf(heldOut(soccerRows(soccer)), 'soccer', !!F.soccerDC), nba: gamesOf(heldOut(basketballRows(nba, 'nba')), 'nba', false),
    cbb: gamesOf(heldOut(basketballRows(cbb, 'cbb')), 'cbb', !!F.cbbPrior) };
  const R = { held: 0.4, flags: F, sports: {} };
  for (const [k, G] of Object.entries(sets)) R.sports[k] = { scores: scores(G), disagreement: disagreement(G), closingLine: closingLine(G) };
  return R;
}

const NAME = { soccer: 'Soccer (top five leagues)', nba: 'NBA', cbb: "Men's college basketball" };
const f = (v, d = 4) => v == null ? '–' : (+v).toFixed(d), p = v => v == null ? '–' : `${(v * 100).toFixed(1)}%`, s = v => v == null ? '–' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;
export function markdown(R) {
  const L = [`# Model against market, held out, and the closing line`, '',
    `Held out: the newest ${R.held * 100}% of each sport by date, with the live model (soccer low-score correction ${R.flags.soccerDC ? 'on' : 'off'}, college poll prior ${R.flags.cbbPrior ? 'on' : 'off'}). Market: the no-vig closing moneyline. Lower log loss and Brier are better. Units are 1 unit a game at the no-vig closing price, so they leave out the bookmaker's margin: a real price is worse.`, '',
    '## 1. Scores', '', '| Sport | Games | Model log loss | Market log loss | Model Brier | Market Brier | Better |', '|---|---:|---:|---:|---:|---:|---|'];
  for (const [k, S] of Object.entries(R.sports)) { const c = S.scores; if (!c.n) { L.push(`| ${NAME[k]} | 0 | – | – | – | – | no priced games |`); continue }
    const mb = c.model.logLoss < c.market.logLoss && c.model.brier < c.market.brier, kb = c.market.logLoss < c.model.logLoss && c.market.brier < c.model.brier;
    L.push(`| ${NAME[k]} | ${c.n} | ${f(c.model.logLoss)} | ${f(c.market.logLoss)} | ${f(c.model.brier)} | ${f(c.market.brier)} | ${mb ? 'model' : kb ? 'market' : 'split'} |`) }
  L.push('', '## 2. Where the model and the closing market disagree', '', 'The side the model rates furthest above the closing market, by that gap.', '');
  for (const [k, S] of Object.entries(R.sports)) {
    L.push(`### ${NAME[k]}`, '', '| Gap | Games | Won | Hit rate (95% range) | Model said | Market said | Units | ROI |', '|---|---:|---:|---|---:|---:|---:|---:|');
    for (const b of S.disagreement) L.push(`| ${b.bucket} | ${b.n} | ${b.won} | ${b.n ? `${p(b.rate)} (${p(b.ci[0])}–${p(b.ci[1])})` : '–'} | ${p(b.said)} | ${p(b.market)} | ${s(b.units)} | ${b.roi == null ? '–' : s(b.roi * 100) + '%'} |`);
    L.push('');
  }
  L.push('## 3. Beating the closing line', '', `The side the model preferred against the opening moneyline, and whether the market moved toward it by the close (a move of ${MOVE * 100} points of chance or more; smaller is "flat"). Beat rate = toward ÷ (toward + against).`, '',
    '| Sport | Gap at open | Games | Toward us | Against | Flat | Beat rate | Average move (pts) |', '|---|---|---:|---:|---:|---:|---:|---:|');
  for (const [k, S] of Object.entries(R.sports)) { const C = S.closingLine;
    if (!C.withOpen) { L.push(`| ${NAME[k]} | all | 0 | – | – | – | – | – |`); continue }
    for (const r of [{ bucket: 'all', ...C.all }, ...C.byBucket]) L.push(`| ${NAME[k]} | ${r.bucket} | ${r.n} | ${r.beat} | ${r.against} | ${r.flat} | ${p(r.rate)} | ${s(r.move)} |`) }
  L.push('', `Games with an opening line: ${Object.entries(R.sports).map(([k, S]) => `${NAME[k]} ${S.closingLine.withOpen} of ${S.closingLine.games}`).join('; ')}.`);
  return L.join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null };
  const dir = arg('--dir') || 'history', out = arg('--out');
  const read = k => { try { return JSON.parse(fs.readFileSync(path.join(dir, `${k}.json`), 'utf8')).games || [] } catch { return [] } };
  const R = evaluate({ soccer: read('soccer'), cbb: read('cbb'), nba: read('nba') });
  const md = markdown(R);
  if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'model-vs-market.md'), md); fs.writeFileSync(path.join(out, 'model-vs-market.json'), JSON.stringify(R, null, 1)) }
  process.stdout.write(md);
}
