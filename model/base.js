/* Floodlight model package · shared primitives (window.flModel.base). Pure math: numbers in, numbers out, no page,
   no state. The browser loads it after core.js; Node loads it with require('./model/base.js').

     distributions   poisPmf, poisCdf, Phi (from core.js, one copy) and phiAS, the Abramowitz and Stegun 26.2.17
                     normal curve the basketball and football models were written with (kept so their numbers hold)
     prices          american(ml) -> chance, decimal2(home, away) -> the home side's no-vig chance, noVig(ps) -> ps / sum
     counts          lgamma (Lanczos), nbPmf(k, m, r), nbCdf(k, m, r): negative binomial with mean m and size r
                     (variance m + m^2 / r; r = Infinity is the Poisson)
     scoring         brier, logLoss (clipped at 1e-6, the same as tools/calibration_gap.py), accuracy, wilson,
                     calibration(ps, ys, 10) -> ten equal-width buckets
   Every sport file carries its own VERSION; the page saves it with each pick so a record can be split by version. */
(function (root) {
  'use strict';
  const M = root.flModel || (root.flModel = {});
  const core = root.flCore || (typeof require === 'function' ? require('../core.js') : null);
  const VERSION = 'base-1';

  const phiAS = x => { const t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989423 * Math.exp(-x * x / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p };

  const american = ml => { const a = +ml; return !isFinite(a) || !a ? null : a < 0 ? -a / (-a + 100) : 100 / (a + 100) };
  const decimal2 = (home, away) => { if (!(home > 1 && away > 1)) return null; const h = 1 / home, a = 1 / away; return h / (h + a) };
  const noVig = ps => { const s = ps.reduce((a, b) => a + (b || 0), 0); return s ? ps.map(p => p == null ? null : p / s) : ps };

  const LG = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .1208650973866179e-2, -.5395239384953e-5];
  const lgamma = x => { let y = x, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (const q of LG) s += q / ++y; return -t + Math.log(2.5066282746310005 * s / x) };
  const nbPmf = (k, m, r) => { if (k < 0 || !Number.isInteger(k)) return 0; if (!isFinite(r) || r > 1e5) return core.poisPmf(k, m); if (m <= 0) return k === 0 ? 1 : 0;
    return Math.exp(lgamma(k + r) - lgamma(r) - lgamma(k + 1) + r * Math.log(r / (r + m)) + k * Math.log(m / (r + m))) };
  const nbCdf = (k, m, r) => { if (k < 0) return 0; if (!isFinite(r) || r > 1e5) return core.poisCdf(Math.floor(k), m); let s = 0; for (let i = 0; i <= Math.floor(k); i++) s += nbPmf(i, m, r); return Math.min(1, s) };

  const EPS = 1e-6;
  const clip = p => Math.min(1 - EPS, Math.max(EPS, p));
  const brier = (ps, ys) => ps.length ? ps.reduce((a, p, i) => a + (p - ys[i]) ** 2, 0) / ps.length : null;
  const logLoss = (ps, ys) => ps.length ? ps.reduce((a, p, i) => a - (ys[i] ? Math.log(clip(p)) : Math.log(1 - clip(p))), 0) / ps.length : null;
  const accuracy = (ps, ys) => ps.length ? ps.reduce((a, p, i) => a + ((p >= .5) === !!ys[i] ? 1 : 0), 0) / ps.length : null;
  function wilson(k, n, z = 1.96) {
    if (!n) return [null, null];
    const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return [(c - m) / d, (c + m) / d];
  }
  function calibration(ps, ys, bins = 10) {
    const out = Array.from({ length: bins }, (_, i) => ({ lo: i / bins, hi: (i + 1) / bins, n: 0, said: 0, won: 0 }));
    ps.forEach((p, i) => { const b = out[Math.min(bins - 1, Math.max(0, Math.floor(p * bins)))]; b.n++; b.said += p; b.won += ys[i] ? 1 : 0 });
    return out.map(b => ({ ...b, said: b.n ? b.said / b.n : null, rate: b.n ? b.won / b.n : null, range: b.n ? wilson(b.won, b.n) : [null, null] }));
  }

  const api = { VERSION, poisPmf: core.poisPmf, poisCdf: core.poisCdf, Phi: core.Phi, erf: core.erf, phiAS, american, decimal2, noVig, lgamma, nbPmf, nbCdf,
    EPS, brier, logLoss, accuracy, wilson, calibration };
  M.base = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
