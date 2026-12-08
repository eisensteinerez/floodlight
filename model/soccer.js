/* Floodlight model package · soccer, the page's model (window.flModel.soccer). soccer.js predict() is the adapter:
   it reads the table, the odds and the lineups from the page and calls model(); the numbers come back unchanged.
   The graded match forecasts come from the server's forecaster.py (model_soccer), which the page shows instead of
   this one whenever it has one (forecast.js fcApplySoccer). See model/README.md for how the two differ.

   model({ H, A, rows, formH, formA, outH, outA, sH, sA, ml }):
     H, A        the two table rows { gp, gf, ga } (or undefined), rows: every table row with games played
     formH/A     the last results as letters ('WDLWW'), outH/A: players listed out, sH/sA: lineup strength { r } or null
     ml          the Kalshi moneyline { home: { p }, draw: { p }, away: { p } } or null
   -> { lh, la, model, market, final, pick, top, conf, score, o25, btts, likely, fh, fa, mu, version }
   Goals: a Poisson grid 0-8 per side on attack x defence rates shrunk toward the league mean (SHRINK games of
   average), home and away edges, form, then lineups (or a count of absentees), then a 60/40 blend with the market. */
(function (root) {
  'use strict';
  const M = root.flModel || (root.flModel = {});
  const base = M.base || (typeof require === 'function' ? require('./base.js') : null);
  const VERSION = 'soccer-page-1';
  const C = {
    SHRINK: 4,            // games of "league average" mixed into each team's numbers
    HOME_EDGE: 1.10, AWAY_EDGE: 0.92,
    MU_DEFAULT: 1.35,     // goals a team a game when there is no table
    FORM_W: .16,          // last five: all wins lift expected goals 8%, all losses cut 8%
    XI_CUT: .3, XI_FLOOR: .8, XI_CAP: 1.03, XI_LEAK: .12,   // a weakened eleven scores less and concedes more
    OUT_EACH: .015, OUT_MAX: 5,                            // without lineups: 1.5% fewer goals for each player out, up to 5
    GOALS_MIN: .2, GOALS_MAX: 4.5, GRID: 8,
    MARKET_W: .6, MODEL_W: .4,   // the market's and the model's shares of the shown chance when Kalshi prices the match
    STRONG: .6, LEAN: .45,
    DC_RHO: -0.08         // the prediction panel's scoreline grid and What if: low scores a little more linked than plain Poisson (Dixon-Coles)
  };
  const formPts = f => { const r = (f || '').slice(-5).split('').filter(c => 'WDL'.includes(c)); return r.length ? r.reduce((a, c) => a + (c === 'W' ? 3 : c === 'D' ? 1 : 0), 0) / (r.length * 3) : null };
  function model(x) {
    const { H, A, rows = [], sH, sA } = x, pois = base.poisPmf;
    const gpSum = rows.reduce((a, r) => a + r.gp, 0), mu = gpSum ? rows.reduce((a, r) => a + r.gf, 0) / gpSum : C.MU_DEFAULT;
    const rate = (r, k) => r ? ((r[k] || 0) + mu * C.SHRINK) / ((r.gp || 0) + C.SHRINK) / mu : 1;
    let lh = mu * rate(H, 'gf') * rate(A, 'ga') * C.HOME_EDGE, la = mu * rate(A, 'gf') * rate(H, 'ga') * C.AWAY_EDGE;
    const fh = formPts(x.formH), fa = formPts(x.formA);
    if (fh != null) lh *= 1 + (fh - .5) * C.FORM_W; if (fa != null) la *= 1 + (fa - .5) * C.FORM_W;
    const outH = x.outH || 0, outA = x.outA || 0;
    if (sH && sA) {
      // the lineup already reflects injuries, so they aren't counted twice
      lh *= Math.max(C.XI_FLOOR, Math.min(C.XI_CAP, 1 - C.XI_CUT * (1 - sH.r))) * (1 + C.XI_LEAK * Math.max(0, 1 - sA.r));
      la *= Math.max(C.XI_FLOOR, Math.min(C.XI_CAP, 1 - C.XI_CUT * (1 - sA.r))) * (1 + C.XI_LEAK * Math.max(0, 1 - sH.r));
    } else { lh *= 1 - Math.min(outH, C.OUT_MAX) * C.OUT_EACH; la *= 1 - Math.min(outA, C.OUT_MAX) * C.OUT_EACH }
    lh = Math.max(C.GOALS_MIN, Math.min(lh, C.GOALS_MAX)); la = Math.max(C.GOALS_MIN, Math.min(la, C.GOALS_MAX));
    let ph = 0, pd = 0, pa = 0, o25 = 0, btts = 0; const scores = [];
    for (let i = 0; i <= C.GRID; i++) for (let j = 0; j <= C.GRID; j++) { const p = pois(i, lh) * pois(j, la); if (i > j) ph += p; else if (i === j) pd += p; else pa += p; if (i + j > 2) o25 += p; if (i && j) btts += p; scores.push([i, j, p]) }
    const tot = ph + pd + pa; ph /= tot; pd /= tot; pa /= tot;
    scores.sort((a, b) => b[2] - a[2]);
    const mdl = { home: ph, draw: pd, away: pa };
    const ml = x.ml;
    let market = null;
    if (ml?.home && ml?.away) { const d = ml.draw?.p ?? Math.max(0, 1 - ml.home.p - ml.away.p); const s = ml.home.p + d + ml.away.p; market = { home: ml.home.p / s, draw: d / s, away: ml.away.p / s } }
    const w = C.MARKET_W, v = C.MODEL_W, final = market ? { home: w * market.home + v * ph, draw: w * market.draw + v * pd, away: w * market.away + v * pa } : mdl;
    const pick = ['home', 'draw', 'away'].reduce((a, b) => final[b] > final[a] ? b : a);
    const top = final[pick], conf = top >= C.STRONG ? 'Strong' : top >= C.LEAN ? 'Lean' : 'Toss-up';
    // most likely score that agrees with the pick
    const score = scores.find(([i, j]) => pick === 'home' ? i > j : pick === 'away' ? j > i : i === j) || scores[0];
    return { lh, la, model: mdl, market, final, pick, top, conf, score: [score[0], score[1]], o25, btts, likely: scores.slice(0, 3), fh, fa, mu, version: VERSION };
  }
  // What if: slide either attack up or down and the chances, the likely score and the goal markets follow
  function whatIf(lh, la){
    const pois = base.poisPmf, DC_RHO = C.DC_RHO;
    let h = 0, d = 0, a = 0, o25 = 0, btts = 0, best = [0, 0, 0];
    for (let i = 0; i <= 9; i++) for (let j = 0; j <= 9; j++) {
      const tau = !i && !j ? 1 - lh * la * DC_RHO : !i && j === 1 ? 1 + lh * DC_RHO : i === 1 && !j ? 1 + la * DC_RHO : i === 1 && j === 1 ? 1 - DC_RHO : 1, p = pois(i, lh) * pois(j, la) * Math.max(.2, tau);
      if (i > j) h += p; else if (i === j) d += p; else a += p; if (i + j > 2) o25 += p; if (i && j) btts += p; if (p > best[2]) best = [i, j, p] }
    const t = h + d + a; return { home: h / t, draw: d / t, away: a / t, o25: o25 / t, btts: btts / t, score: best };
  }
  const api = { VERSION, C, formPts, model, whatIf };
  M.soccer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
