#!/usr/bin/env node
/* Fits the combination step (model/blend.js) and the "Model vs market" threshold, and writes reports/game-models-v2.

   node tools/fit_stack.mjs --record record.json [--write]     # graded game picks (modelInfo: model_prob, market_prob)
   node tools/fit_stack.mjs --synthetic                        # the NBA fixture in tests/fixtures/backtest (tests the tool)

   Rows: one per graded game, the home side's model chance, the market's no-vig chance and whether home won (a graded
   pick is turned to the home side; each row is also mirrored, so the stack has no home/away lean of its own). Per
   league, the older 60% fits a logistic stack on logit(model) and logit(market); the newer 40% judges it against the
   hand-set weights the sport uses today. Kept (with --write, in model/params/stack.json) only when the held-out games
   show a lower log loss AND a lower or equal Brier AND no worse calibration error, from 150 training games.

   The threshold: the smallest gap t (in points, 2 to 15) where, on the training games with |model − market| ≥ t, the
   model's chance scored better than the market's (log loss) on at least 30 games, confirmed on the held-out games. With
   no confirmed t there is no tag at all. */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const B = require(path.join(ROOT, 'model', 'base.js')), BL = require(path.join(ROOT, 'model', 'blend.js')), CAL = require(path.join(ROOT, 'model', 'calibrate.js'));

// the hand-set market share each sport uses today when only the model and the market are present
export const HAND = { nba: .7, wnba: .7, cbb: .7, mcbb: .7, wcbb: .7, basketball: .7, nfl: .55 / .75, fbs: .55 / .75, fcs: .55 / .75, ufl: .55 / .75, nhl: .65, hockey: .65, mlb: .6, tennis: .65 };
const MIN_TRAIN = 150, MIN_GAP = 30;
const list = d => !d ? [] : Array.isArray(d) ? d : Array.isArray(d.entries) ? d.entries : [];

export function rowsFromRecord(record) {
  const out = [], why = { noModel: 0, noMarket: 0, ungraded: 0 };
  for (const e of list(record)) {
    if (e.test || (e.result !== 'won' && e.result !== 'lost')) { why.ungraded++; continue }
    if (e.sport === 'soccer' || e.pick === 'draw') continue;              // three-way: fitted per outcome, not here
    const mi = e.modelInfo || {}, mkt = mi.market_prob ?? (e.market || {})[e.pick];
    if (typeof mi.model_prob !== 'number') { why.noModel++; continue }
    if (typeof mkt !== 'number') { why.noMarket++; continue }
    const home = e.pick === 'home', y = e.result === 'won' ? 1 : 0;
    out.push({ key: e.lg || e.sport, t: e.ko, model: home ? mi.model_prob : 1 - mi.model_prob, market: home ? mkt : 1 - mkt, y: home ? y : 1 - y });
  }
  return { rows: out, why };
}

const mirror = R => R.flatMap(r => [r, { ...r, model: 1 - r.model, market: 1 - r.market, y: 1 - r.y, mirrored: true }]);
const sc = (ps, ys) => CAL.scores(ps, ys);

export function fitKey(key, R) {
  const S = R.slice().sort((a, b) => a.t - b.t), cut = Math.floor(S.length * .6), train = S.slice(0, cut), test = S.slice(cut), w = HAND[key] ?? .6;
  const out = { key, n: S.length, train: train.length, test: test.length, hand: w, kept: false };
  const ys = test.map(r => r.y), hand = test.map(r => w * r.market + (1 - w) * r.model);
  out.market = sc(test.map(r => r.market), ys); out.model = sc(test.map(r => r.model), ys); out.handScore = sc(hand, ys);
  if (train.length < MIN_TRAIN) { out.reason = `${train.length} training games; a stack needs ${MIN_TRAIN}`; }
  else {
    const F = BL.fit(mirror(train), ['model', 'market'], { start: [0, 1 - w, w] });
    const st = test.map(r => BL.sig(F.b[0] + F.b[1] * BL.logit(r.model) + F.b[2] * BL.logit(r.market)));
    out.fit = F.b; out.stackScore = sc(st, ys);
    out.kept = out.stackScore.logLoss < out.handScore.logLoss - 1e-4 && out.stackScore.brier <= out.handScore.brier && out.stackScore.ece <= out.handScore.ece + 1e-9;
    out.reason = out.kept ? 'the stack beat the hand-set weights on the held-out games' : 'the stack did not beat the hand-set weights on the held-out games';
  }
  // the gap threshold
  const better = (rs, t) => { const g = rs.filter(r => Math.abs(r.model - r.market) * 100 >= t), y = g.map(r => r.y);
    return { n: g.length, model: g.length ? B.logLoss(g.map(r => r.model), y) : null, market: g.length ? B.logLoss(g.map(r => r.market), y) : null } };
  out.gap = null; out.gapRows = [];
  for (let t = 2; t <= 15; t++) { const a = better(train, t), b = better(test, t); out.gapRows.push({ t, train: a, test: b });
    if (!out.gap && a.n >= MIN_GAP && a.model < a.market && b.n >= 10 && b.model < b.market) out.gap = t }
  return out;
}

export function run(rows) {
  const by = new Map(); for (const r of rows) { if (!by.has(r.key)) by.set(r.key, []); by.get(r.key).push(r) }
  return [...by.entries()].map(([k, R]) => fitKey(k, R));
}

export function params(results, source) {
  const stacks = {}, gap = {};
  for (const r of results) { if (r.kept) stacks[r.key] = { 'model+market': { b: r.fit.map(v => +v.toFixed(5)), n: r.n, heldOut: { before: r.handScore, after: r.stackScore } } }; if (r.gap) gap[r.key] = r.gap }
  return { version: BL.VERSION, generated: Object.keys(stacks).length || Object.keys(gap).length ? new Date().toISOString().slice(0, 10) : null, source, stacks, gap };
}

const f = (v, d = 3) => v == null ? '–' : (+v).toFixed(d);
export function markdown(results, meta) {
  const rows = results.map(r => `| ${r.key} | ${r.n} | ${r.test} | ${f(r.market?.logLoss)} / ${f(r.market?.brier)} | ${f(r.model?.logLoss)} / ${f(r.model?.brier)} | ${f(r.handScore?.logLoss)} / ${f(r.handScore?.brier)} | ${r.stackScore ? `${f(r.stackScore.logLoss)} / ${f(r.stackScore.brier)}` : '–'} | ${r.kept ? 'stack' : 'hand-set'} | ${r.gap ? r.gap + ' pts' : 'none'} |`).join('\n');
  return `## ${meta.title}

${meta.synthetic ? '> [!warning] Synthetic data: the made-up NBA fixture (tests/fixtures/backtest). It tests the tool, not the model.\n\n' : ''}Held-out games (the newer 40%). Each cell is log loss / Brier.

| League | Games | Held out | Market only | Model only | Hand-set blend (old) | Fitted stack (new) | Used | "Model vs market" threshold |
|---|---:|---:|---|---|---|---|---|---|
${rows || '| – | 0 | | | | | | | |'}

${results.map(r => `- ${r.key}: ${r.reason || 'no training games'}${r.fit ? ` (b = ${r.fit.map(v => v.toFixed(3)).join(', ')}; hand-set market share ${r.hand.toFixed(2)})` : ''}.`).join('\n')}
`;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const a = process.argv.slice(2), arg = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null }, has = k => a.includes(k);
  if (has('--synthetic')) {
    const BT = await import(path.join(ROOT, 'tools', 'backtest.mjs'));
    const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'backtest', 'nba_games.json'), 'utf8'));
    const o = BT.gamesRun({ games: g, sport: 'nba', keep: true }), rows = o.rows.filter(r => r.mkt != null).map(r => ({ key: 'nba', t: r.i, model: r.p, market: r.mkt, y: r.y }));
    console.log(markdown(run(rows), { title: 'NBA moneyline, synthetic fixture', synthetic: true }));
  } else {
    const rec = JSON.parse(fs.readFileSync(arg('--record'), 'utf8')), { rows, why } = rowsFromRecord(rec), res = run(rows);
    console.log(markdown(res, { title: `Graded game picks (${path.basename(arg('--record'))})` }) + `\nRows used: ${rows.length}. Left out: ${why.noModel} with no model-alone chance saved, ${why.noMarket} with no market chance saved, ${why.ungraded} not graded.\n`);
    if (has('--write')) fs.writeFileSync(path.join(ROOT, 'model', 'params', 'stack.json'), JSON.stringify(params(res, path.basename(arg('--record'))), null, 1) + '\n');
  }
}
