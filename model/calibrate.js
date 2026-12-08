/* Floodlight model package · calibration (window.flModel.calibrate). The last step before a chance is shown: a
   fitted map from the chance a model gave the picked side to the share of such picks that actually won.

   Fitted per group by tools/fit_calibration.mjs on graded picks (time split: the older part trains, the newer part is
   held out), and saved in model/params/calibration.json only when the held-out picks show it is better on log loss
   AND Brier score AND does not worsen the calibration error. A group with no saved fit is left exactly as it is, so
   an empty file changes nothing. calibration.py applies the same maps on the server (tests/test_calibration.py checks
   that the two agree).

   Methods (all monotone, so the order of picks never changes):
     temperature   p' = s(T * logit p)                   T < 1 pulls every chance toward 50%
     platt         p' = s(a * logit p + b)               Platt (1999); a and b fitted with a light pull toward (1, 0)
     shrink        p' = r + (p - r) * w                  toward the base rate r (the training hit rate); with an
                   w = n / (n + k) when picks carry their evidence count n (games behind the reading), else one fitted w,
                   so thin evidence is pulled further
     isotonic      pool-adjacent-violators, read between the block centres; only from 200 training picks (Prompt 7)

   Groups: "game:<sport>", "prop:<sport>:<stat>", then the broader "prop:<sport>", "game", "prop" and "all". apply()
   uses the most specific group that has a saved fit.

   fit(samples, opts) -> { chosen, methods: [{ method, test: { n, logLoss, brier, ece } }], params, train, test }
   apply(params, key, p, ev) -> { p, method, key } (method null: unchanged)
   Samples: [{ t, p, y, ev? }] with p the chance given to the side that was picked and y 1 when it won. */
(function (root) {
  'use strict';
  const M = root.flModel || (root.flModel = {});
  const base = M.base || (typeof require === 'function' ? require('./base.js') : null);
  const VERSION = 'cal-1';
  const EPS = 1e-6, LO = .01, HI = .99;
  const C = { SPLIT: .6, MIN_TRAIN: 60, MIN_TEST: 30, ISO_MIN: 200, PULL: 2, GRID: 200 };

  const clip = p => Math.min(1 - EPS, Math.max(EPS, p));
  const logit = p => { const q = clip(p); return Math.log(q / (1 - q)) };
  const sig = z => 1 / (1 + Math.exp(-z));
  const bound = p => Math.min(HI, Math.max(LO, p));

  function ece(ps, ys, bins = 10) {
    if (!ps.length) return null;
    return base.calibration(ps, ys, bins).reduce((a, b) => a + (b.n ? b.n * Math.abs(b.said - b.rate) : 0), 0) / ps.length;
  }
  const scores = (ps, ys) => ({ n: ps.length, logLoss: base.logLoss(ps, ys), brier: base.brier(ps, ys), ece: ece(ps, ys),
    said: ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : null, won: ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null });

  /* ---------- the maps ---------- */
  function map(g, p, ev) {
    if (!g || !g.method || typeof p !== 'number' || !isFinite(p)) return p;
    if (g.method === 'temperature') return bound(sig(g.T * logit(p)));
    if (g.method === 'platt') return bound(sig(g.a * logit(p) + g.b));
    if (g.method === 'shrink') { const w = g.k != null && ev != null && ev >= 0 ? ev / (ev + g.k) : g.w; return bound(g.r + (p - g.r) * w) }
    if (g.method === 'isotonic') {
      const xs = g.x, ys = g.y; if (!xs || !xs.length) return p;
      if (p <= xs[0]) return bound(ys[0]); if (p >= xs[xs.length - 1]) return bound(ys[ys.length - 1]);
      let i = 1; while (xs[i] < p) i++;
      const f = (p - xs[i - 1]) / (xs[i] - xs[i - 1] || 1); return bound(ys[i - 1] + f * (ys[i] - ys[i - 1]));
    }
    return p;
  }

  /* ---------- fitting (each returns the group's saved numbers) ---------- */
  const ll = (ps, ys) => base.logLoss(ps, ys);
  function fitTemperature(S) {
    let best = { T: 1, l: Infinity };
    for (let i = 1; i <= C.GRID; i++) { const T = i / 100; const l = ll(S.map(s => sig(T * logit(s.p))), S.map(s => s.y)); if (l < best.l) best = { T, l } }
    return { method: 'temperature', T: best.T };
  }
  function fitPlatt(S) {
    // Newton's method on the log loss plus a light pull (PULL) toward a = 1, b = 0, so a few picks can't swing it far
    let a = 1, b = 0; const x = S.map(s => logit(s.p)), y = S.map(s => s.y), lam = C.PULL;
    for (let it = 0; it < 50; it++) {
      let ga = lam * (a - 1), gb = lam * b, haa = lam, hab = 0, hbb = lam;
      for (let i = 0; i < x.length; i++) { const q = sig(a * x[i] + b), r = q - y[i], w = q * (1 - q); ga += r * x[i]; gb += r; haa += w * x[i] * x[i]; hab += w * x[i]; hbb += w }
      const det = haa * hbb - hab * hab; if (!det) break;
      const da = (hbb * ga - hab * gb) / det, db = (haa * gb - hab * ga) / det; a -= da; b -= db;
      if (Math.abs(da) + Math.abs(db) < 1e-9) break;
    }
    return { method: 'platt', a, b };
  }
  function fitShrink(S) {
    const r = S.reduce((a, s) => a + s.y, 0) / S.length, ys = S.map(s => s.y);
    const withEv = S.filter(s => s.ev != null && s.ev >= 0).length >= .8 * S.length;
    let best = { l: Infinity };
    if (withEv) for (const k of [0, 1, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200]) { const l = ll(S.map(s => r + (s.p - r) * (s.ev != null ? s.ev / (s.ev + k) : 1)), ys); if (l < best.l) best = { k, l } }
    const bestW = { l: Infinity };
    for (let i = 0; i <= 100; i++) { const w = i / 100, l = ll(S.map(s => r + (s.p - r) * w), ys); if (l < bestW.l) { bestW.w = w; bestW.l = l } }
    return best.l < bestW.l ? { method: 'shrink', r, k: best.k, w: bestW.w } : { method: 'shrink', r, w: bestW.w };
  }
  function fitIsotonic(S) {
    // pool adjacent violators on the picks sorted by chance; each block keeps its mean chance and its hit rate
    const pts = S.map(s => [s.p, s.y]).sort((a, b) => a[0] - b[0]), blocks = [];
    for (const [p, y] of pts) {
      blocks.push({ sx: p, sy: y, n: 1 });
      while (blocks.length > 1) { const b = blocks[blocks.length - 1], a = blocks[blocks.length - 2]; if (a.sy / a.n <= b.sy / b.n) break; a.sx += b.sx; a.sy += b.sy; a.n += b.n; blocks.pop() }
    }
    // a light prior (one pick at the block's own stated chance) keeps a block of three wins from reading 100%
    return { method: 'isotonic', x: blocks.map(b => +(b.sx / b.n).toFixed(4)), y: blocks.map(b => +((b.sy + b.sx / b.n) / (b.n + 1)).toFixed(4)) };
  }
  const FIT = { temperature: fitTemperature, platt: fitPlatt, shrink: fitShrink, isotonic: fitIsotonic };

  /* ---------- choosing: held-out picks decide ---------- */
  function fit(samples, opts = {}) {
    const S = samples.filter(s => typeof s.p === 'number' && isFinite(s.p) && (s.y === 0 || s.y === 1)).slice().sort((a, b) => a.t - b.t);
    const cut = Math.floor(S.length * (opts.split ?? C.SPLIT)), train = S.slice(0, cut), test = S.slice(cut);
    const out = { n: S.length, train: train.length, test: test.length, methods: [], chosen: null, params: null, reason: '' };
    const minTrain = opts.minTrain ?? C.MIN_TRAIN, minTest = opts.minTest ?? C.MIN_TEST;
    if (train.length < minTrain || test.length < minTest) { out.reason = `too few graded picks (${train.length} to fit, ${test.length} to check; needs ${minTrain} and ${minTest})`; return out }
    const ys = test.map(s => s.y), none = scores(test.map(s => s.p), ys);
    out.methods.push({ method: 'none', test: none });
    for (const m of Object.keys(FIT)) {
      if (m === 'isotonic' && train.length < (opts.isoMin ?? C.ISO_MIN)) { out.methods.push({ method: m, skipped: `needs ${opts.isoMin ?? C.ISO_MIN} training picks` }); continue }
      const g = FIT[m](train);
      out.methods.push({ method: m, fitted: g, test: scores(test.map(s => map(g, s.p, s.ev)), ys) });
    }
    // better on log loss and Brier, and no worse on calibration error, than leaving the chances alone
    const wins = out.methods.filter(m => m.test && m.method !== 'none' && m.test.logLoss < none.logLoss - 1e-4 && m.test.brier <= none.brier && m.test.ece <= none.ece + 1e-9)
      .sort((a, b) => a.test.logLoss - b.test.logLoss);
    if (!wins.length) { out.reason = 'no method beat the raw chances on the held-out picks'; return out }
    out.chosen = wins[0].method;
    // the saved fit uses every graded pick; the held-out numbers above are what it is judged on
    out.params = { ...FIT[out.chosen](S), n: S.length, from: S[0].t, to: S[S.length - 1].t, heldOut: { n: test.length, before: none, after: wins[0].test } };
    out.reason = `${out.chosen} beat the raw chances on ${test.length} held-out picks`;
    return out;
  }

  /* ---------- applying ---------- */
  const chain = key => { const parts = String(key || '').split(':').filter(Boolean), out = []; for (let i = parts.length; i > 0; i--) out.push(parts.slice(0, i).join(':')); out.push('all'); return out };
  function apply(params, key, p, ev) {
    const G = params && params.groups;
    if (!G || typeof p !== 'number') return { p, method: null, key: null };
    for (const k of chain(key)) if (G[k] && G[k].method) return { p: map(G[k], p, ev), method: G[k].method, key: k };
    return { p, method: null, key: null };
  }
  // the chance of the picked side, calibrated, never below 50% for a two-way pick (it stays the model's side)
  function pickSide(params, key, p, ev, floor = .5) { const r = apply(params, key, p, ev); return r.method && p >= floor && r.p < floor ? { ...r, p: floor } : r }
  let PARAMS = null;
  const setParams = j => { PARAMS = j && j.groups ? j : null };
  const params = () => PARAMS;
  const versionTag = r => r && r.method ? `+${(PARAMS && PARAMS.version) || VERSION}` : '';

  // a page asks once for the saved maps; until they arrive (or if there are none) every chance is left as it is
  if (typeof window !== 'undefined' && window.document && typeof fetch === 'function' && !(typeof process !== 'undefined' && process.versions?.node))
    fetch('/model/params/calibration.json').then(r => r.ok ? r.json() : null).then(setParams).catch(() => {});

  const api = { VERSION, C, logit, sig, ece, scores, map, fit, apply, pickSide, chain, setParams, params, versionTag, FIT };
  M.calibrate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
