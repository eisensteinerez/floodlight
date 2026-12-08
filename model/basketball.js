/* Floodlight model package · basketball (window.flModel.basketball). basketball.js bbPredict() is the adapter.
   model({ H, A, M, l, neutral, rankH, rankA, rows, espnP }):
     H, A     table rows { gp, ppg, oppg } (either may be missing when the market prices the game)
     M        the market { pH (no-vig chance), spread, total } from the books, or ESPN's line
     l        the league { key, hca, sd, college, total }, rows: every row with games played (for the league scoring)
     rankH/A  AP Top 25 ranks (college), espnP: ESPN's own chance for the home side, or null
   -> { pH, pModel, market, margin, total, score, pick, top, conf, src, hca, version }
   Margin = each side's average margin shrunk toward zero (gp / (gp + 6)), plus home court, plus a fading poll
   bonus in college; win chance by the normal curve with the league's sd; 70/30 market/model, then ESPN 20%. */
(function (root) {
  'use strict';
  const M0 = root.flModel || (root.flModel = {});
  const base = M0.base || (typeof require === 'function' ? require('./base.js') : null);
  const VERSION = 'basketball-page-1';
  const C = { SHRINK_GP: 6, POLL_PTS: .35, POLL_FADE_GP: 30, MARKET_W: .7, MODEL_W: .3, ESPN_W: .2, REST_W: .8,   // market 70 / model 30 for the chance, the margin and the total; then ESPN 20
    TOTAL_DEFAULT: { wnba: 162, nba: 228, other: 160 }, STRONG: .72, LEAN: .6 };
  const phi = base.phiAS;
  function model(x) {
    const { H, A, M, l } = x;
    const rate = r => { if (!r || !r.gp) return 0; const k = r.gp / (r.gp + C.SHRINK_GP); return (r.ppg - r.oppg) * k };
    const hca = x.neutral ? 0 : l.hca;
    // college: an AP Top 25 ranking is worth points while there are only a few games to go on
    const poll = rank => l.college && rank ? (26 - rank) * C.POLL_PTS * (1 - Math.min(1, ((H?.gp || 0) + (A?.gp || 0)) / C.POLL_FADE_GP)) : 0;
    const mdl = rate(H) - rate(A) + hca + poll(x.rankH) - poll(x.rankA);
    const rows = x.rows || [], lg = rows.length ? rows.reduce((s, r) => s + r.ppg, 0) / rows.length : null;
    const exp = (o, d) => o && d && o.gp ? ((o.ppg + d.oppg) / 2) : lg;
    let total = (exp(H, A) ?? 0) + (exp(A, H) ?? 0);
    const pModel = phi(mdl / l.sd);
    let pH = pModel, margin = mdl; const src = ['model'];
    if (M.pH != null) { pH = M.pH * C.MARKET_W + pModel * C.MODEL_W; src.push('market') }
    if (M.spread != null) margin = -M.spread * C.MARKET_W + mdl * C.MODEL_W;
    else if (M.pH != null) { // turn the market chance back into a margin
      let lo = -40, hi = 40; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (phi(mid / l.sd) < pH) lo = mid; else hi = mid } margin = (lo + hi) / 2 }
    if (M.total != null) total = total ? M.total * C.MARKET_W + total * C.MODEL_W : M.total;
    if (!total) total = l.total || (l.key === 'wnba' ? C.TOTAL_DEFAULT.wnba : l.key === 'nba' ? C.TOTAL_DEFAULT.nba : C.TOTAL_DEFAULT.other);
    if (x.espnP != null) { pH = pH * C.REST_W + x.espnP * C.ESPN_W; src.push('espn') }
    const top = Math.max(pH, 1 - pH);
    const sH = Math.round(total / 2 + margin / 2), sA = Math.round(total / 2 - margin / 2);
    return { pH, pModel, market: M.pH, margin, total, score: [sH, sA], pick: pH >= .5 ? 'home' : 'away', top, conf: top >= C.STRONG ? 'Strong' : top >= C.LEAN ? 'Lean' : 'Toss-up', src, hca, version: VERSION };
  }
  const api = { VERSION, C, model, phi };
  M0.basketball = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
