/* Floodlight model package · American football (window.flModel.football). football.js fbPredict() is the adapter.
   The graded NFL and college forecasts come from the server's forecaster.py (model_football), which the page shows
   instead of this one when it has one (forecast.js fcApplyFootball). See model/README.md.
   model({ H, A, recH, recA, l, rankH, rankA, injH, injA, neutral, ml, sum }):
     H, A        table rows { w, l, t, pf, pa }, recH/A: the scoreboard's record text ('9-3') when there's no table
     l           the league { college, hfa, sd }, rankH/A: AP ranks, injH/A: injury lists [{ status }]
     ml          Kalshi's moneyline { home: { p }, away: { p } }, sum: ESPN's game summary (pickcenter, predictor)
   -> { base ('table' | 'record' | 'none'), margin, effMargin, total, model, market, book, fpi, pH, pick, top, conf, score,
        oH, oA, hfa, rH, rA, version }
   Margin from points for and against (shrunk 2 games toward LEAGUE_AVG), or from win-loss records; home field;
   0.35 points for each player out, up to 6. Chance: 55% market (Kalshi, else the sportsbook line), 25% ESPN FPI,
   20% this model, over whichever are present. */
(function (root) {
  'use strict';
  const M0 = root.flModel || (root.flModel = {});
  const base = M0.base || (typeof require === 'function' ? require('./base.js') : null);
  const VERSION = 'football-page-1';
  const C = { LEAGUE_AVG: 23, SHRINK_GP: 2, RECORD_PTS: 20, POLL_PTS: .25, OUT_PTS: .35, OUT_MAX: 6, TOTAL_MIN: 24, TOTAL_MAX: 80,
    W_MARKET: .55, W_FPI: .25, W_MODEL: .2, EFF_SD: 2.5, OU_W: .6, OU_MODEL_W: .4, STRONG: .72, LEAN: .58, OUT_RE: /out|doubtful|injured reserve/i };
  const phi = base.phiAS;
  const rec = r => { const m = String(r || '').match(/(\d+)-(\d+)(?:-(\d+))?/); return m ? { w: +m[1], l: +m[2], t: +(m[3] || 0) } : null };
  function model(x) {
    const { H, A, l } = x;
    const gp = v => v ? v.w + v.l + v.t : 0;
    const leagueAvg = C.LEAGUE_AVG;
    const rate = (v, k) => v && gp(v) ? (v[k] + leagueAvg * 2) / (gp(v) + 2) : null;         // points per game, shrunk toward average
    let rH = 0, rA = 0, totH = leagueAvg * 2, totA = leagueAvg * 2, kind = 'table';
    if (H?.pf != null && gp(H) && A && gp(A)) { rH = rate(H, 'pf') - rate(H, 'pa'); rA = rate(A, 'pf') - rate(A, 'pa'); totH = rate(H, 'pf') + rate(A, 'pa'); totA = rate(A, 'pf') + rate(H, 'pa') }
    else { const a = rec(x.recH), b = rec(x.recA); kind = a && b ? 'record' : 'none';
      if (a && b) { rH = ((a.w + 1) / (gp(a) + 2) - .5) * C.RECORD_PTS; rA = ((b.w + 1) / (gp(b) + 2) - .5) * C.RECORD_PTS } }
    if (l.college && (x.rankH || x.rankA)) { rH += x.rankH ? (26 - x.rankH) * C.POLL_PTS : 0; rA += x.rankA ? (26 - x.rankA) * C.POLL_PTS : 0 }
    const outs = list => (list || []).filter(v => C.OUT_RE.test(v.status)).length;
    const oH = outs(x.injH), oA = outs(x.injA);
    const hfa = x.neutral ? 0 : l.hfa;
    const margin = (rH - rA) / 2 + hfa - Math.min(oH, C.OUT_MAX) * C.OUT_PTS + Math.min(oA, C.OUT_MAX) * C.OUT_PTS;
    // each side's expected points = (its scoring rate + the opponent's conceding rate) / 2, so the game total is half the sum
    const T = Math.round(Math.min(C.TOTAL_MAX, Math.max(C.TOTAL_MIN, (totH + totA) / 2)) * 10) / 10;
    const mdl = phi(margin / l.sd);
    const ml = x.ml;
    const market = ml?.home && ml?.away ? ml.home.p / (ml.home.p + ml.away.p) : null;
    // the sportsbook line and ESPN's matchup predictor (from the game summary) carry most of the weight when present
    const pc = x.sum?.pickcenter?.[0], fpiP = +x.sum?.predictor?.homeTeam?.gameProjection / 100 || null;
    const book = pc?.homeTeamOdds?.moneyLine && pc?.awayTeamOdds?.moneyLine ? (() => { const c = m => m > 0 ? 100 / (m + 100) : -m / (-m + 100), h = c(+pc.homeTeamOdds.moneyLine), a = c(+pc.awayTeamOdds.moneyLine); return h / (h + a) })() : null;
    const mk = market ?? book, parts = [[C.W_MARKET, mk], [C.W_FPI, fpiP], [C.W_MODEL, mdl]].filter(v => v[1] != null);
    const pH = parts.reduce((a, [w, p]) => a + w * p, 0) / parts.reduce((a, [w]) => a + w, 0);
    const pick = pH >= .5 ? 'home' : 'away', top = Math.max(pH, 1 - pH);
    const conf = top >= C.STRONG ? 'Strong' : top >= C.LEAN ? 'Lean' : 'Toss-up';
    const effMargin = mk != null || fpiP != null ? (pH - .5) * l.sd * C.EFF_SD : margin;
    const hs = Math.max(0, Math.round((T + effMargin) / 2)), as = Math.max(0, Math.round((T - effMargin) / 2));
    return { base: kind, margin, effMargin, total: pc?.overUnder ? Math.round((C.OU_W * pc.overUnder + C.OU_MODEL_W * T) * 10) / 10 : T, model: mdl, market, book, fpi: fpiP,
      pH, pick, top, conf, score: [hs, as], oH, oA, hfa, rH, rA, version: VERSION };
  }
  const api = { VERSION, C, model, rec, phi };
  M0.football = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
