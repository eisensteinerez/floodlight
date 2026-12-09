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
  const blend = M0.blend || (typeof require === 'function' ? require('./blend.js') : null);
  const VERSION = 'basketball-page-1', VERSION2 = 'basketball-page-2';
  const C = { SHRINK_GP: 6, POLL_PTS: .35, POLL_FADE_GP: 30, PRIOR_K: 8, MARKET_W: .7, MODEL_W: .3, ESPN_W: .2, REST_W: .8,   // market 70 / model 30 for the chance, the margin and the total; then ESPN 20
    TOTAL_DEFAULT: { wnba: 162, nba: 228, other: 160 }, STRONG: .72, LEAN: .6 };
  const phi = base.phiAS;
  function model(x) {
    const { H, A, M, l } = x;
    const rate = r => { if (!r || !r.gp) return 0; const k = r.gp / (r.gp + C.SHRINK_GP); return (r.ppg - r.oppg) * k };
    const hca = x.neutral ? 0 : l.hca;
    // college: an AP Top 25 ranking is worth points while there are only a few games to go on
    // v1: the poll bonus fades to nothing in a straight line once the two teams have 30 games between them.
    // v2 (fl.flag.modelV2): a rating prior, worth PRIOR_K games of evidence, so each team's own results take over as
    // they come in (k / (k + games)) instead of the bonus vanishing at a fixed count
    const poll = x.v2 ? (rank, r) => l.college && rank ? (26 - rank) * C.POLL_PTS * C.PRIOR_K / (C.PRIOR_K + (r?.gp || 0)) : 0
      : rank => l.college && rank ? (26 - rank) * C.POLL_PTS * (1 - Math.min(1, ((H?.gp || 0) + (A?.gp || 0)) / C.POLL_FADE_GP)) : 0;
    const mdl = rate(H) - rate(A) + hca + poll(x.rankH, H) - poll(x.rankA, A);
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
    if (x.espnP != null) src.push('espn');
    // the combination step (model/blend.js): a fitted stack when one beat the hand-set weights on held-out games,
    // otherwise 70/30 market/model then ESPN 20%, exactly as before
    const hand = x.espnP != null ? pH * C.REST_W + x.espnP * C.ESPN_W : pH;
    const st = blend.stack(l.key || 'basketball', { model: pModel, market: M.pH ?? undefined, espn: x.espnP ?? undefined }, () => hand); pH = st.p;
    // no market and no ESPN chance: the model's own chance is what is shown, through its recalibration map
    // (model:<league> in model/params/calibration.json, tools/game_calibration.mjs) when gameCal is switched on
    let cal = null;
    if (M.pH == null && x.espnP == null && blend.flagV2 && blend.flagV2('gameCal')) { const CAL = M0.calibrate; const r = CAL ? CAL.apply(CAL.params(), `model:${l.key || 'basketball'}`, pH) : null; if (r && r.method) { pH = r.p; cal = r.method } }
    const top = Math.max(pH, 1 - pH);
    const sH = Math.round(total / 2 + margin / 2), sA = Math.round(total / 2 - margin / 2);
    const pick = pH >= .5 ? 'home' : 'away', side = v => v == null ? null : pick === 'home' ? v : 1 - v;
    return { pH, pModel, market: M.pH, blend: M.pH != null || x.espnP != null ? st.blend : 'model', calibrated: cal, split: blend.split(side(pModel), side(M.pH), top), margin, total, score: [sH, sA], pick, top, conf: top >= C.STRONG ? 'Strong' : top >= C.LEAN ? 'Lean' : 'Toss-up', src, hca, v2: !!x.v2, version: x.v2 ? VERSION2 : VERSION };
  }
  const api = { VERSION, VERSION2, C, model, phi };
  M0.basketball = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
