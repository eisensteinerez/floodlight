/* Floodlight model package · tennis (window.flModel.tennis). tennis.js tnPredict() is the adapter.
   model({ rH, rA, dflt, doubles, M, bo, live, setsH, setsA }):
     rH, rA   world rankings (null when unknown: DEFAULT_RANK for the level x 1.6 stands in), dflt: that level's default
     M        the bookmakers' median no-vig chance { p, n } or null, bo: best of 3 or 5, live: in play with setsH/A won
   -> { pH, pPre, pModel, market, bo, s, scores, pick, top, pDecider, doubles, straight, version } or null when there
      is nothing to go on (doubles without a price, or no ranking and no price)
   Rating = 2000 - 110 ln(rank); Elo curve over 400; the curve is for best of three and stretched for best of five;
   35/65 model/market. Live: the chance from the sets already won, with the same per-set chance. */
(function (root) {
  'use strict';
  const M0 = root.flModel || (root.flModel = {});
  const blend = M0.blend || (typeof require === 'function' ? require('./blend.js') : null);
  const VERSION = 'tennis-page-1';
  const C = { RATING_BASE: 2000, RATING_PER_LN: 110, ELO_SCALE: 400, UNKNOWN_X: 1.6, MODEL_W: .35, MARKET_W: .65, P_MIN: .015, P_MAX: .985,
    DEFAULT_RANK: { slam: 120, atp: 110, wta: 110, chm: 260, chw: 260, itfm: 900, itfw: 800, other: 150, junior: 900 } };
  const rating = r => C.RATING_BASE - C.RATING_PER_LN * Math.log(Math.max(1, r));
  const bo3 = s => s * s * (3 - 2 * s), bo5 = s => s ** 3 * (10 - 15 * s + 6 * s * s);
  function setP(p, bo) { let lo = 0, hi = 1; const f = bo === 5 ? bo5 : bo3; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) < p) lo = m; else hi = m } return (lo + hi) / 2 }
  function fromSets(s, bo, a = 0, b = 0) { const need = bo === 5 ? 3 : 2; const go = (x, y) => x >= need ? 1 : y >= need ? 0 : s * go(x + 1, y) + (1 - s) * go(x, y + 1); return go(a, b) }
  function model(x) {
    const { rH, rA, dflt, doubles, M, bo } = x;
    if (doubles && !M) return null;
    let pModel = null;
    if (!doubles && (rH || rA)) pModel = 1 / (1 + 10 ** (-(rating(rH || dflt * C.UNKNOWN_X) - rating(rA || dflt * C.UNKNOWN_X)) / C.ELO_SCALE));
    if (pModel == null && !M) return null;
    // the ranking curve is for best of three; stretch it for best of five
    if (pModel != null && bo === 5) pModel = bo5(setP(pModel, 3));
    // the combination step (model/blend.js): a fitted stack if one won on held-out matches, else 35/65 as before
    const st = M && pModel != null ? blend.stack('tennis', { model: pModel, market: M.p }, () => C.MODEL_W * pModel + C.MARKET_W * M.p) : { blend: M ? 'market' : 'model' };
    let pH = M ? (pModel != null ? st.p : M.p) : pModel;
    pH = Math.min(C.P_MAX, Math.max(C.P_MIN, pH));
    const s = setP(pH, bo);
    let pNow = pH;
    if (x.live) pNow = fromSets(s, bo, x.setsH || 0, x.setsA || 0);
    const need = bo === 5 ? 3 : 2, scores = [];
    const comb = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r };
    for (let l = 0; l < need; l++) { scores.push({ w: 'home', a: need, b: l, p: comb(need - 1 + l, l) * s ** need * (1 - s) ** l }); scores.push({ w: 'away', a: l, b: need, p: comb(need - 1 + l, l) * (1 - s) ** need * s ** l }) }
    scores.sort((p, q) => q.p - p.p);
    const pick = pNow >= .5 ? 'home' : 'away', top = Math.max(pNow, 1 - pNow);
    const pDecider = scores.filter(v => Math.min(v.a, v.b) === need - 1).reduce((a, v) => a + v.p, 0);
    const side = v => v == null ? null : pick === 'home' ? v : 1 - v;
    return { pH: pNow, pPre: pH, pModel, market: M?.p ?? null, blend: st.blend, split: blend.split(side(pModel), side(M?.p ?? null), side(pH)), bo, s, scores, pick, top, pDecider, doubles,
      straight: { home: scores.filter(v => v.w === 'home' && v.b === 0)[0]?.p || 0, away: scores.filter(v => v.w === 'away' && v.a === 0)[0]?.p || 0 }, version: VERSION };
  }
  const api = { VERSION, C, rating, bo3, bo5, setP, fromSets, model };
  M0.tennis = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
