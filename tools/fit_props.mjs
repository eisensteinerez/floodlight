#!/usr/bin/env node
/* Fits the props model v2 (model/props.js judge2) per sport and stat family, walk-forward, by log loss, and writes the
   parameters to model/params/props.json and the comparison with v1 to reports/props-v2.md (+ .json).

     node tools/fit_props.mjs --props propbook.json[,more.json] --logs logs.json [--sport nba] [--split 0.6]

   How: the graded props are sorted by start. The first 60% of days train, the rest test (out of sample). On the
   training days it picks the half-life, the spread (auto / normal / Poisson / negative binomial) and the weight of the
   hit rate (wEmp) with the lowest log loss. Then each adjustment (home or away, this opponent, recent minutes, back to
   back) is tried on and off: it is kept only if it lowers log loss on the TEST days, pick by pick, by at least 1.64
   standard errors (paired; one-sided 95%), so an effect that is only noise is not shipped. Calibration (Platt) is fitted on
   the training predictions only when there are 200 or more, and kept by the same test. Every decision
   is written down with its numbers, kept or rejected. v1 (model/props.js judge, props-meter-1) is scored on the same
   test days. Pushes are left out of the scoring (p is the side's chance when it is not a push). */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import { propsRun, entries } from './backtest.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const PROPS = require(path.join(ROOT, 'model', 'props.js')), B = require(path.join(ROOT, 'model', 'base.js'));

const HALF = [5, 7, 10, 14, 20, 30, 45], DISTS = ['auto', 'normal', 'poisson', 'negbin'], WEMP = [0, .1, .2, .35, .5], REST = [-.12, -.08, -.04, .04];
const ADJ = ['venue', 'opp', 'min'], MIN_CALIB = 200, T_KEEP = 1.64;
/* kept only if the test log loss is lower pick by pick, by enough that chance alone is unlikely: the mean of the paired
   differences is at least 1.64 standard errors above zero (one-sided 95%) */
const llOf = r => -(r.y ? Math.log(Math.min(1 - 1e-6, Math.max(1e-6, r.p))) : Math.log(1 - Math.min(1 - 1e-6, Math.max(1e-6, r.p))));
function paired(onRows, offRows) {
  const off = new Map(offRows.map(r => [r.key, llOf(r)])), d = onRows.filter(r => off.has(r.key)).map(r => off.get(r.key) - llOf(r)), n = d.length;
  if (n < 2) return { t: 0, n };
  const m = d.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
  return { t: sd ? m / (sd / Math.sqrt(n)) : 0, n, gain: m };
}
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const dayOf = t => new Date(t * 1000).toISOString().slice(0, 10);
const r4 = v => v == null ? null : Math.round(v * 1e4) / 1e4;

function platt(rows) {
  const xs = rows.map(r => Math.log(Math.min(.999, Math.max(.001, r.p)) / (1 - Math.min(.999, Math.max(.001, r.p))))), ys = rows.map(r => r.y);
  let a = 0, b = 1;
  for (let it = 0; it < 50; it++) {
    let ga = 0, gb = 0, haa = 1e-9, hab = 0, hbb = 1e-9;
    xs.forEach((x, i) => { const q = 1 / (1 + Math.exp(-(a + b * x))), d = q - ys[i], w = q * (1 - q); ga += d; gb += d * x; haa += w; hab += w * x; hbb += w * x * x });
    const det = haa * hbb - hab * hab; if (Math.abs(det) < 1e-12) break;
    const da = (hbb * ga - hab * gb) / det, db = (haa * gb - hab * ga) / det; a -= da; b -= db;
    if (Math.abs(da) + Math.abs(db) < 1e-9) break;
  }
  return b > 0 && isFinite(a) && isFinite(b) ? { a: r4(a), b: r4(b), n: rows.length } : null;
}

export function fit({ props, logs, sport = 'nba', split = .6 }) {
  const all = props.flatMap(entries).filter(e => e.sport === sport && (e.result === 'won' || e.result === 'lost') && e.start);
  const data = { entries: all }, fams = [...new Set(all.map(e => e.k))].sort();
  const days = [...new Set(all.map(e => dayOf(e.start)))].sort(), cut = days[Math.floor(days.length * split)];
  const run = (k, version, params, part) => propsRun({ props: data, logs, sport, market: k, version, params, keep: true, ...(part === 'train' ? { to: cut } : { from: cut }) });
  const out = { version: PROPS.VERSION2, generated: new Date().toISOString().slice(0, 10), sport, split: { train: [days[0], cut], test: [cut, days[days.length - 1]] }, families: {}, compare: {} };
  for (const k of fams) {
    const dec = [], LL = (params, part) => run(k, 'v2', params, part).model.logLoss;
    // 1. half-life, spread and hit-rate weight on the training days
    let best = null;
    for (const halfLife of HALF) for (const dist of DISTS) for (const wEmp of WEMP) {
      const params = { halfLife, dist, wEmp, adj: { venue: true, opp: true, min: true, rest: false } }, ll = LL(params, 'train');
      if (ll != null && (!best || ll < best.ll)) best = { params, ll };
    }
    if (!best) continue;
    let P = best.params;
    dec.push({ idea: `half-life ${P.halfLife}, spread ${P.dist}, hit-rate weight ${P.wEmp}`, kept: true, why: 'lowest training log loss of the grid', train: r4(best.ll), test: r4(LL(P, 'test')) });
    // 2. each adjustment: kept only if it lowers TEST log loss
    for (const a of ADJ) {
      const on = { ...P, adj: { ...P.adj, [a]: true } }, off = { ...P, adj: { ...P.adj, [a]: false } };
      const RO = run(k, 'v2', on, 'test'), RF = run(k, 'v2', off, 'test'), tOn = RO.model.logLoss, tOff = RF.model.logLoss, pt = paired(RO.rows, RF.rows), keep = tOn < tOff && pt.t >= T_KEEP;
      dec.push({ idea: `adjustment: ${a}`, kept: keep, train: r4(LL(on, 'train')), trainWithout: r4(LL(off, 'train')), test: r4(tOn), testWithout: r4(tOff), t: r4(pt.t) });
      P = keep ? on : off;
    }
    let bestRest = null;
    for (const rest of REST) { const params = { ...P, rest, adj: { ...P.adj, rest: true } }, ll = LL(params, 'train'); if (ll != null && (!bestRest || ll < bestRest.ll)) bestRest = { params, ll } }
    if (bestRest) {
      const RO = run(k, 'v2', bestRest.params, 'test'), RF = run(k, 'v2', P, 'test'), tOn = RO.model.logLoss, tOff = RF.model.logLoss, pt = paired(RO.rows, RF.rows), keep = tOn < tOff && pt.t >= T_KEEP;
      dec.push({ idea: `adjustment: back to back (${bestRest.params.rest > 0 ? '+' : ''}${Math.round(bestRest.params.rest * 100)}%)`, kept: keep, train: r4(bestRest.ll), trainWithout: r4(LL(P, 'train')), test: r4(tOn), testWithout: r4(tOff), t: r4(pt.t) });
      if (keep) P = bestRest.params;
    }
    // 3. calibration last, only with 200+ training outcomes
    const tr = run(k, 'v2', P, 'train');
    if (tr.rows.length >= MIN_CALIB) {
      const c = platt(tr.rows), RO = c ? run(k, 'v2', { ...P, calib: c }, 'test') : null, RF = run(k, 'v2', P, 'test'), tOn = RO?.model.logLoss ?? null, tOff = RF.model.logLoss, pt = RO ? paired(RO.rows, RF.rows) : { t: 0 }, keep = c != null && tOn < tOff && pt.t >= T_KEEP;
      dec.push({ idea: `calibration (Platt a ${c?.a}, b ${c?.b})`, kept: keep, train: r4(c ? LL({ ...P, calib: c }, 'train') : null), trainWithout: r4(tr.model.logLoss), test: r4(tOn), testWithout: r4(tOff), t: r4(pt.t) });
      if (keep) P = { ...P, calib: c };
    } else dec.push({ idea: 'calibration', kept: false, why: `only ${tr.rows.length} training outcomes (needs ${MIN_CALIB}); calibrated: false` });
    const v1 = run(k, 'v1', null, 'test'), v2 = run(k, 'v2', P, 'test');
    out.families[`${sport}:${k}`] = { halfLife: P.halfLife, dist: P.dist, wEmp: P.wEmp, adj: P.adj, rest: P.adj.rest ? P.rest : 0, calib: P.calib || null,
      trained: { from: days[0], to: cut, n: tr.rows.length }, tested: { from: cut, to: days[days.length - 1], n: v2.model.n },
      metrics: { v1: { logLoss: r4(v1.model.logLoss), brier: r4(v1.model.brier) }, v2: { logLoss: r4(v2.model.logLoss), brier: r4(v2.model.brier) }, market: { logLoss: r4(v2.baselines.market.logLoss), n: v2.baselines.market.n } },
      decisions: dec };
    out.compare[k] = { v1, v2 };
  }
  return out;
}

const pc = v => v == null ? '–' : `${(v * 100).toFixed(1)}%`, f = (v, d = 3) => v == null ? '–' : (+v).toFixed(d);
export function markdown(o, { synthetic, edge }) {
  const L = [];
  L.push('# Props model v2 against v1', '');
  if (synthetic) L.push('> [!warning] Synthetic data', '> Fitted and tested on the made-up fixture in tests/fixtures/backtest (tools/backtest_fixture.mjs). Rebounds, assists and threes there are drawn from a negative binomial with a back-to-back effect built in, and points have neither, so this shows the fitting finds effects that exist and rejects ones that do not. It says nothing about real players. v2 stays off (fl.flag.propsV2) until this runs on the real ledger.', '');
  L.push(`Training days ${o.split.train[0]} to ${o.split.train[1]} (before), test days ${o.split.test[0]} to ${o.split.test[1]}. Every number below is on the test days, which the fitting did not choose parameters on (except the keep-or-drop check for each adjustment and the calibration, which is written down as such).`, '');
  L.push('## By stat family (test days; lower is better for Brier and log loss)', '', '| Family | n | v1 log loss | v2 log loss | v1 Brier | v2 Brier | Market log loss (n) | v1 ROI* | v2 ROI* |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const [k, { v1, v2 }] of Object.entries(o.compare)) L.push(`| ${k} | ${v2.model.n} | ${f(v1.model.logLoss)} | ${f(v2.model.logLoss)} | ${f(v1.model.brier)} | ${f(v2.model.brier)} | ${f(v2.baselines.market.logLoss)} (${v2.baselines.market.n}) | ${pc(v1.money.agree.roi)} (${v1.money.agree.bets}) | ${pc(v2.money.agree.roi)} (${v2.money.agree.bets}) |`);
  L.push('', '\\* ROI at the stored price, betting the logged side when the model gives it over 50% (bets in brackets).', '');
  L.push('## Parameters and every decision', '');
  for (const [fam, p] of Object.entries(o.families)) {
    L.push(`### ${fam}`, '', `Half-life ${p.halfLife} games, spread ${p.dist}, hit-rate weight ${p.wEmp}, adjustments ${Object.entries(p.adj).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none'}${p.rest ? ` (back to back ${p.rest * 100}%)` : ''}, ${p.calib ? `calibrated (Platt a ${p.calib.a}, b ${p.calib.b}, n ${p.calib.n})` : 'calibrated: false'}. Trained on ${p.trained.n}, tested on ${p.tested.n}.`, '',
      '| Idea | Kept | Train log loss | Without | Test log loss | Without | t | Why |', '|---|---|---:|---:|---:|---:|---:|---|');
    for (const d of p.decisions) L.push(`| ${d.idea} | ${d.kept ? 'yes' : '**rejected**'} | ${f(d.train, 4)} | ${f(d.trainWithout, 4)} | ${f(d.test, 4)} | ${f(d.testWithout, 4)} | ${d.t == null ? '' : f(d.t, 2)} | ${d.why || (d.kept ? 'lower test log loss, pick by pick (t ≥ 1.64)' : d.test != null && d.testWithout != null && d.test < d.testWithout ? 'lower test log loss, but within chance (t < 1.64)' : 'no lower test log loss')} |`);
    L.push('');
  }
  L.push('## Calibration (test days)', '');
  for (const [k, { v1, v2 }] of Object.entries(o.compare)) {
    L.push(`### ${k}`, '', '| Bucket | v1 n | v1 said | v1 won | v2 n | v2 said | v2 won |', '|---|---:|---:|---:|---:|---:|---:|');
    v1.calibration.forEach((b, i) => { const c = v2.calibration[i]; if (b.n || c.n) L.push(`| ${Math.round(b.lo * 100)}–${Math.round(b.hi * 100)}% | ${b.n} | ${pc(b.said)} | ${pc(b.rate)} | ${c.n} | ${pc(c.said)} | ${pc(c.rate)} |`) });
    L.push('');
  }
  if (edge) L.push('## Raw edge on one day’s board', '', `Busiest fixture day (${edge.after.day}), ${edge.after.picks} priced picks, read by edge.js propPick:`, '', '| | Mean raw edge | Positive | Negative |', '|---|---:|---:|---:|',
    `| Before (side flipped toward the market) | ${edge.before.meanEdge} | ${edge.before.positive} | ${edge.before.negative} |`, `| After (the model's own side) | ${edge.after.meanEdge} | ${edge.after.positive} | ${edge.after.negative} |`, '');
  L.push('## What this can and cannot show', '', 'A test window of a few hundred props per family can show a log-loss difference of a few hundredths; it cannot rank two settings that differ by less than about 0.01. The real ledger has about 76 graded props in all, which is too few to fit anything per family: run this on rebuilt game logs and every posted line (the replay scores every past line, not only published picks) before turning v2 on.', '');
  return L.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null };
  const files = (arg('props') || '').split(',').filter(Boolean); if (!files.length || !arg('logs')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace('/*', '')); process.exit(1) }
  const props = files.map(read), synthetic = props.some(p => String(p._note || '').startsWith('SYNTHETIC'));
  const o = fit({ props, logs: read(arg('logs')), sport: arg('sport') || 'nba', split: +(arg('split') || .6) });
  let edge = null;
  if (arg('edge-before')) { const { execFileSync } = await import('child_process'); const be = f => JSON.parse(execFileSync('node', [path.join(ROOT, 'tools/board_edge.js'), '--props', files[0], '--logs', arg('logs'), ...(f ? ['--edge', f] : [])]).toString()); edge = { before: be(arg('edge-before')), after: be(null) } }
  const params = { version: o.version, generated: o.generated, data: synthetic ? 'SYNTHETIC fixture (tests/fixtures/backtest). Not fitted on real results.' : files.map(x => path.basename(x)).join(', '), sport: o.sport, split: o.split, families: o.families };
  const pOut = arg('params-out') || path.join(ROOT, 'model', 'params', 'props.json'), rDir = arg('out') || path.join(ROOT, 'reports');
  fs.mkdirSync(path.dirname(pOut), { recursive: true }); fs.mkdirSync(rDir, { recursive: true });
  fs.writeFileSync(pOut, JSON.stringify(params, null, 1) + '\n');
  fs.writeFileSync(path.join(rDir, 'props-v2.md'), markdown(o, { synthetic, edge }));
  fs.writeFileSync(path.join(rDir, 'props-v2.json'), JSON.stringify({ params, compare: Object.fromEntries(Object.entries(o.compare).map(([k, v]) => [k, { v1: { model: v.v1.model, calibration: v.v1.calibration, money: v.v1.money, baselines: v.v1.baselines }, v2: { model: v.v2.model, calibration: v.v2.calibration, money: v.v2.money, baselines: v.v2.baselines } }])), edge }, null, 1) + '\n');
  for (const [fam, p] of Object.entries(o.families)) console.log(`${fam}: v1 ${p.metrics.v1.logLoss} -> v2 ${p.metrics.v2.logLoss} (market ${p.metrics.market.logLoss}); ${p.decisions.filter(d => !d.kept).map(d => d.idea).join('; ') || 'nothing'} rejected`);
  console.log(`wrote ${path.relative(process.cwd(), pOut)}, reports/props-v2.md`);
}
