/* Floodlight model package · hockey (window.flModel.hockey). hockey.js hkPredict() is the adapter.
   model({ H, A, M, l, neutral, rows }):
     H, A   table rows { gp, gf, ga }, M: the market { pH, total }, l: the league { mu, hia }, rows: every row with games
   -> { pH, pModel, market, lh, la, total, tModel, reg, ot, pl, ou, pick, top, conf, score, likely, mu, hia, version }
   Goals: attack x defence shrunk toward the league mean (K games of average), home ice as a multiplier, a Poisson
   grid 0-11 per side; a regulation tie goes 52/48 to the home side. 65/35 market/model on the chance and 60/40 on
   the total, then the goal expectations are bent until the grid agrees with both. grid(lh, la) is also exported. */
(function (root) {
  'use strict';
  const M0 = root.flModel || (root.flModel = {});
  const base = M0.base || (typeof require === 'function' ? require('./base.js') : null);
  const blend = M0.blend || (typeof require === 'function' ? require('./blend.js') : null);
  const VERSION = 'hockey-page-1';
  const C = { K: 10, MU_MIN_GP: 20, GOALS_MIN: .8, GOALS_MAX: 6, GRID: 11, OT_HOME: .52, MARKET_W: .65, MODEL_W: .35, TOTAL_MARKET_W: .6, TOTAL_MODEL_W: .4,
    STRONG: .65, LEAN: .565 };
  function grid(lh, la) {
    const pois = base.poisPmf;
    let reg = { home: 0, draw: 0, away: 0 }, plH = 0, plA = 0; const scores = [], tot = {};
    for (let i = 0; i <= C.GRID; i++) for (let j = 0; j <= C.GRID; j++) { const p = pois(i, lh) * pois(j, la);
      if (i > j) reg.home += p; else if (i === j) reg.draw += p; else reg.away += p;
      if (i - j >= 2) plH += p; if (j - i >= 2) plA += p; tot[i + j] = (tot[i + j] || 0) + p; scores.push([i, j, p]) }
    scores.sort((a, b) => b[2] - a[2]);
    return { reg, pH: reg.home + reg.draw * C.OT_HOME, plH, plA, tot, scores };
  }
  function model(x) {
    const { H, A, M, l } = x, rows = x.rows || [];
    const gp = rows.reduce((s, r) => s + r.gp, 0), mu = gp > C.MU_MIN_GP ? rows.reduce((s, r) => s + r.gf, 0) / gp : l.mu, K = C.K;
    const att = r => r?.gp ? ((r.gf || 0) + mu * K) / (r.gp + K) / mu : 1, def = r => r?.gp ? ((r.ga || 0) + mu * K) / (r.gp + K) / mu : 1;
    const hia = x.neutral ? 1 : l.hia;
    let lh = mu * att(H) * def(A) * hia, la = mu * att(A) * def(H) / hia;
    lh = Math.max(C.GOALS_MIN, Math.min(lh, C.GOALS_MAX)); la = Math.max(C.GOALS_MIN, Math.min(la, C.GOALS_MAX));
    const G0 = grid(lh, la), pModel = G0.pH, tModel = lh + la;
    // the combination step (model/blend.js): a fitted stack if one won on held-out games, else 65/35 as before
    const st = M.pH != null ? blend.stack(l.key || 'hockey', { model: pModel, market: M.pH }, () => C.MARKET_W * M.pH + C.MODEL_W * pModel) : { p: pModel, blend: 'model' }, pH = st.p;
    const total = M.total != null ? C.TOTAL_MARKET_W * M.total + C.TOTAL_MODEL_W * tModel : tModel;
    // bend the goal expectations until the grid agrees with the blended chance and total
    let lo = .3, hi = 3; for (let i = 0; i < 30; i++) { const k = (lo + hi) / 2, s = total / (lh * k + la / k); if (grid(lh * k * s, la / k * s).pH < pH) lo = k; else hi = k }
    const k = (lo + hi) / 2, s = total / (lh * k + la / k), fh = lh * k * s, fa = la / k * s, G = grid(fh, fa);
    const pick = pH >= .5 ? 'home' : 'away', top = Math.max(pH, 1 - pH), conf = top >= C.STRONG ? 'Strong' : top >= C.LEAN ? 'Lean' : 'Toss-up';
    const win = G.scores.find(([i, j]) => pick === 'home' ? i > j : j > i) || G.scores[0];
    const line = Math.round(total * 2) / 2 % 1 ? Math.round(total * 2) / 2 : Math.floor(total) + .5;
    const over = Object.entries(G.tot).reduce((s, [g, p]) => s + (+g > line ? p : 0), 0);
    const side = v => v == null ? null : pick === 'home' ? v : 1 - v;
    return { pH, pModel, market: M.pH, blend: st.blend, split: blend.split(side(pModel), side(M.pH), top), lh: fh, la: fa, total, tModel, reg: G.reg, ot: G.reg.draw, pl: { home: G.plH, away: G.plA }, ou: { line, over }, pick, top, conf,
      score: [win[0], win[1]], likely: G.scores.slice(0, 4), mu, hia, version: VERSION };
  }
  const api = { VERSION, C, grid, model };
  M0.hockey = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
