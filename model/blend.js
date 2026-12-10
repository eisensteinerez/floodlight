/* Floodlight model package · the combination step (window.flModel.blend): how a game model's own chance, the
   market's chance and (where a sport has one) ESPN's chance become the chance that is shown.

   stack(key, inputs, fallback, params) -> { p, blend: 'fitted' | 'default', key, inputs }
     key        the sport (and outcome for soccer): 'nba', 'nfl', 'fbs', 'soccer:home', ...
     inputs     { model, market?, espn? }: chances for the same side
     fallback   () -> the chance from the sport's current hand-set weights (unchanged code in each sport file)
     A fitted stack is p = s(b0 + b1 logit(model) + b2 logit(market) + b3 logit(espn)), saved per key and per set of
     inputs present ('model+market', 'model+market+espn', ...) in model/params/stack.json by tools/fit_stack.mjs, only
     when held-out picks show it beats the hand-set weights on log loss AND Brier without a worse calibration error.
     A saved { mix: w } instead of { b } is the plain mix w·model + (1 − w)·market (model+market only), from
     tools/market_blend.mjs when that predicted the held-out games better. With no saved fit the fallback runs, so every number is exactly what it was:
     blend: 'default'.

   split(model, market, shown) -> { model, market, shown, gap } for the card: "Model 58% · Market 54% · Gap +4".
   gapTag(key, gap, params) -> 'Model vs market' | 'In line with the market' | null. Only with a threshold fitted from
     the backtest (params.gap[key] or params.gap.all); without one there is no tag, because an untested threshold
     would be a claim the data has not made.
   fit(rows, inputs) -> the logistic stack fitted by Newton's method with a light pull toward the hand-set weights. */
(function (root) {
  'use strict';
  const M = root.flModel || (root.flModel = {});
  const VERSION = 'blend-1';
  const EPS = 1e-6;
  const lg = p => { const q = Math.min(1 - EPS, Math.max(EPS, p)); return Math.log(q / (1 - q)) };
  const sig = z => 1 / (1 + Math.exp(-z));
  const NAMES = ['model', 'market', 'espn'];
  const present = x => NAMES.filter(n => typeof x[n] === 'number' && isFinite(x[n]));
  let PARAMS = null;
  const setParams = j => { PARAMS = j && (j.stacks || j.gap) ? j : null };
  const params = () => PARAMS;

  function stack(key, inputs, fallback, P = PARAMS) {
    const have = present(inputs || {}), set = have.join('+'), g = P && P.stacks && P.stacks[key] && P.stacks[key][set];
    // a plain weighted mix of the model and the market (tools/market_blend.mjs): p = mix·model + (1 − mix)·market;
    // mix 0 is the market's chance alone
    if (g && typeof g.mix === 'number' && set === 'model+market' && g.mix >= 0 && g.mix <= 1)
      return { p: g.mix * inputs.model + (1 - g.mix) * inputs.market, blend: 'fitted', key, inputs: set, mix: g.mix };
    if (g && Array.isArray(g.b) && g.b.length === have.length + 1) {
      const z = g.b[0] + have.reduce((a, n, i) => a + g.b[i + 1] * lg(inputs[n]), 0);
      return { p: sig(z), blend: 'fitted', key, inputs: set };
    }
    return { p: fallback(), blend: 'default', key, inputs: set };
  }

  const split = (model, market, shown) => ({ model: model ?? null, market: market ?? null, shown: shown ?? null,
    gap: typeof model === 'number' && typeof market === 'number' ? Math.round(model * 100) - Math.round(market * 100) : null });

  function gapTag(key, gap, P = PARAMS) {
    const t = P && P.gap && (P.gap[key] ?? P.gap.all);
    if (typeof t !== 'number' || gap == null) return null;
    return Math.abs(gap) >= t ? 'Model vs market' : 'In line with the market';
  }

  // logistic regression on the logits, a light ridge pull (lam) toward the start (the hand-set weights' slope)
  function fit(rows, inputs, opts = {}) {
    const k = inputs.length, lam = opts.lam ?? 2, start = opts.start || [0, ...inputs.map(() => 1 / k)];
    let b = start.slice();
    const X = rows.map(r => [1, ...inputs.map(n => lg(r[n]))]), y = rows.map(r => r.y);
    for (let it = 0; it < 60; it++) {
      const g = b.map((v, j) => j ? lam * (v - start[j]) : 0), H = b.map((_, i) => b.map((__, j) => i === j && i ? lam : 0));
      for (let r = 0; r < X.length; r++) { const q = sig(X[r].reduce((a, x, j) => a + x * b[j], 0)), w = q * (1 - q), e = q - y[r];
        for (let i = 0; i <= k; i++) { g[i] += e * X[r][i]; for (let j = 0; j <= k; j++) H[i][j] += w * X[r][i] * X[r][j] } }
      const d = solve(H, g); if (!d) break;
      b = b.map((v, i) => v - d[i]); if (d.reduce((a, x) => a + Math.abs(x), 0) < 1e-10) break;
    }
    return { b, inputs };
  }
  function solve(A, v) {   // Gaussian elimination, small systems only
    const n = v.length, m = A.map((r, i) => [...r, v[i]]);
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
      if (Math.abs(m[p][c]) < 1e-12) return null; [m[c], m[p]] = [m[p], m[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let j = c; j <= n; j++) m[r][j] -= f * m[c][j] } }
    return m.map((r, i) => r[n] / r[i]);
  }

  if (typeof window !== 'undefined' && window.document && typeof fetch === 'function' && !(typeof process !== 'undefined' && process.versions?.node))
    fetch('/model/params/stack.json').then(r => r.ok ? r.json() : null).then(setParams).catch(() => {});

  // game models v2 (Prompt 8): every change is on with fl.flag.modelV2 (localStorage 'fl.flag.modelV2' = '1', or
  // ?modelV2=1 in the address). Without it, only the changes named in model/params/flags.json are on.
  // flagV2(name): one v2 change is on for everyone once the held-out backtest showed it lowers log loss AND Brier
  // (model/params/flags.json, written by tools/heldout_v2.mjs). The manual flag still turns every v2 change on.
  let FLAGS = {};
  const setFlags = j => { FLAGS = j && j.flags && typeof j.flags === 'object' ? j.flags : {} };
  const flagV2 = name => { try { if (/[?&]modelV2=1\b/.test(root.location?.search || '') || root.localStorage?.getItem('fl.flag.modelV2') === '1') return true } catch {}
    return !!(name && FLAGS[name] === true) };
  if (typeof window !== 'undefined' && window.document && typeof fetch === 'function' && !(typeof process !== 'undefined' && process.versions?.node))
    fetch('/model/params/flags.json').then(r => r.ok ? r.json() : null).then(setFlags).catch(() => {});

  const api = { VERSION, flagV2, setFlags, flags: () => ({ ...FLAGS }), stack, split, gapTag, fit, setParams, params, logit: lg, sig, present };
  M.blend = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
