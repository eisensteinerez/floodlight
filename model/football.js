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
  const blend = M0.blend || (typeof require === 'function' ? require('./blend.js') : null);
  const VERSION = 'football-page-1', VERSION2 = 'football-page-2';
  const C = { LEAGUE_AVG: 23, SHRINK_GP: 2, RECORD_PTS: 20, POLL_PTS: .25, OUT_PTS: .35, OUT_MAX: 6, TOTAL_MIN: 24, TOTAL_MAX: 80,
    W_MARKET: .55, W_FPI: .25, W_MODEL: .2, EFF_SD: 2.5, OU_W: .6, OU_MODEL_W: .4, STRONG: .72, LEAN: .58, OUT_RE: /out|doubtful|injured reserve/i };
  const phi = base.phiAS;
  /* v2 (fl.flag.modelV2): the server's forecaster.py rules, so page and graded forecasts weigh the same things.
     Points a missing starter costs by position, the starting quarterback (each side's passing leader in ESPN's
     summary) by league, others by position; out / injured reserve / suspension count fully, doubtful 0.75,
     questionable 0.15; injured reserve only from news in the last three weeks; each side capped at QB + 4 (at least 8).
     The league average comes from the table (points per team-game) once it has 20 team-games, else the server's
     per-league number. tests/test_game_models.py checks these match forecaster.py. */
  const POS_PTS = { RB: .4, WR: .6, TE: .4, OT: .6, T: .6, G: .4, OG: .4, C: .5, OL: .5, DE: .6, DT: .5, DL: .5, EDGE: .6, LB: .4, OLB: .5, ILB: .4, MLB: .4,
    CB: .6, S: .4, FS: .4, SS: .4, K: .5, PK: .5, P: .2 };
  const LG = { nfl: { ppg: 22.5, qb: 6 }, fbs: { ppg: 28, qb: 6.5 }, fcs: { ppg: 27, qb: 6.5 }, d2: { ppg: 28, qb: 6.5 }, d3: { ppg: 28, qb: 6.5 }, ufl: { ppg: 20, qb: 5.5 } };
  const STATUS_W = s => { s = String(s || '').toLowerCase(); return s === 'out' || s === 'injured reserve' || s === 'suspension' ? 1 : s === 'doubtful' ? .75 : s === 'questionable' ? .15 : 0 };
  const recent = (date, today, days = 21) => { if (!date) return true; const a = Date.parse(date + 'T00:00:00Z'), b = Date.parse(today + 'T00:00:00Z'); return !isFinite(a) || !isFinite(b) || (b - a) / 864e5 <= days };
  function injuryPoints(list, { qbId = null, qbPts = 6, today = new Date().toISOString().slice(0, 10) } = {}) {
    let hit = 0, qbOut = null;
    for (const x of list || []) {
      const w = STATUS_W(x.status), s = String(x.status || '').toLowerCase();
      if (!w || (s === 'injured reserve' && !recent(x.date, today))) continue;
      if (x.pos === 'QB' && qbId && String(x.id) === String(qbId)) { hit += qbPts * w; qbOut = { name: x.name, status: x.status } }
      else if (x.pos !== 'QB') hit += (POS_PTS[x.pos || ''] ?? .3) * w;
    }
    return { pts: Math.min(hit, Math.max(qbPts + 4, 8)), qbOut };
  }
  const qbOf = (sum, teamId) => { for (const t of sum?.leaders || []) if (String(t.team?.id) === String(teamId)) for (const c of t.leaders || []) if (c.name === 'passingYards' || c.name === 'passing') return String(c.leaders?.[0]?.athlete?.id || '') || null; return null };
  function leagueAvg_(rows, key) {
    const gp = (rows || []).reduce((a, r) => a + ((r.w || 0) + (r.l || 0) + (r.t || 0)), 0), pf = (rows || []).reduce((a, r) => a + (r.pf || 0), 0);
    return gp >= 20 ? pf / gp : (LG[key] || LG.nfl).ppg;
  }
  const rec = r => { const m = String(r || '').match(/(\d+)-(\d+)(?:-(\d+))?/); return m ? { w: +m[1], l: +m[2], t: +(m[3] || 0) } : null };
  function model(x) {
    const { H, A, l } = x;
    const gp = v => v ? v.w + v.l + v.t : 0;
    const lgKey = l.key || (l.college ? 'fbs' : 'nfl'), leagueAvg = x.v2 ? leagueAvg_(x.rows, lgKey) : C.LEAGUE_AVG;
    const rate = (v, k) => v && gp(v) ? (v[k] + leagueAvg * 2) / (gp(v) + 2) : null;         // points per game, shrunk toward average
    let rH = 0, rA = 0, totH = leagueAvg * 2, totA = leagueAvg * 2, kind = 'table';
    if (H?.pf != null && gp(H) && A && gp(A)) { rH = rate(H, 'pf') - rate(H, 'pa'); rA = rate(A, 'pf') - rate(A, 'pa'); totH = rate(H, 'pf') + rate(A, 'pa'); totA = rate(A, 'pf') + rate(H, 'pa') }
    else { const a = rec(x.recH), b = rec(x.recA); kind = a && b ? 'record' : 'none';
      if (a && b) { rH = ((a.w + 1) / (gp(a) + 2) - .5) * C.RECORD_PTS; rA = ((b.w + 1) / (gp(b) + 2) - .5) * C.RECORD_PTS } }
    if (l.college && (x.rankH || x.rankA)) { rH += x.rankH ? (26 - x.rankH) * C.POLL_PTS : 0; rA += x.rankA ? (26 - x.rankA) * C.POLL_PTS : 0 }
    const outs = list => (list || []).filter(v => C.OUT_RE.test(v.status)).length;
    const oH = outs(x.injH), oA = outs(x.injA);
    const hfa = x.neutral ? 0 : l.hfa;
    let injCost;
    if (x.v2) { const qb = (LG[lgKey] || LG.nfl).qb, o = { qbPts: qb, today: x.today };
      const h = injuryPoints(x.injH, { ...o, qbId: qbOf(x.sum, x.homeId) }), a = injuryPoints(x.injA, { ...o, qbId: qbOf(x.sum, x.awayId) }); injCost = { home: h.pts, away: a.pts, qbOut: { home: h.qbOut, away: a.qbOut } } }
    const margin = (rH - rA) / 2 + hfa - (injCost ? injCost.home - injCost.away : Math.min(oH, C.OUT_MAX) * C.OUT_PTS - Math.min(oA, C.OUT_MAX) * C.OUT_PTS);
    // each side's expected points = (its scoring rate + the opponent's conceding rate) / 2, so the game total is half the sum
    const T = Math.round(Math.min(C.TOTAL_MAX, Math.max(C.TOTAL_MIN, (totH + totA) / 2)) * 10) / 10;
    const mdl = phi(margin / l.sd);
    const ml = x.ml;
    const market = ml?.home && ml?.away ? ml.home.p / (ml.home.p + ml.away.p) : null;
    // the sportsbook line and ESPN's matchup predictor (from the game summary) carry most of the weight when present
    const pc = x.sum?.pickcenter?.[0], fpiP = +x.sum?.predictor?.homeTeam?.gameProjection / 100 || null;
    const book = pc?.homeTeamOdds?.moneyLine && pc?.awayTeamOdds?.moneyLine ? (() => { const c = m => m > 0 ? 100 / (m + 100) : -m / (-m + 100), h = c(+pc.homeTeamOdds.moneyLine), a = c(+pc.awayTeamOdds.moneyLine); return h / (h + a) })() : null;
    const mk = market ?? book, parts = [[C.W_MARKET, mk], [C.W_FPI, fpiP], [C.W_MODEL, mdl]].filter(v => v[1] != null);
    // the combination step (model/blend.js): a fitted stack when one beat the hand-set weights on held-out games,
    // otherwise 55% market, 25% ESPN FPI, 20% model over whichever are present, exactly as before
    const st = blend.stack(l.key || (l.college ? 'fbs' : 'nfl'), { model: mdl, market: mk ?? undefined, espn: fpiP ?? undefined },
      () => parts.reduce((a, [w, p]) => a + w * p, 0) / parts.reduce((a, [w]) => a + w, 0)), pH = st.p;
    const pick = pH >= .5 ? 'home' : 'away', top = Math.max(pH, 1 - pH);
    const conf = top >= C.STRONG ? 'Strong' : top >= C.LEAN ? 'Lean' : 'Toss-up';
    const effMargin = mk != null || fpiP != null ? (pH - .5) * l.sd * C.EFF_SD : margin;
    const hs = Math.max(0, Math.round((T + effMargin) / 2)), as = Math.max(0, Math.round((T - effMargin) / 2));
    const side = v => v == null ? null : pick === 'home' ? v : 1 - v;
    return { blend: parts.length > 1 ? st.blend : 'model', split: blend.split(side(mdl), side(mk), top), base: kind, margin, effMargin, total: pc?.overUnder ? Math.round((C.OU_W * pc.overUnder + C.OU_MODEL_W * T) * 10) / 10 : T, model: mdl, market, book, fpi: fpiP,
      pH, pick, top, conf, score: [hs, as], oH, oA, hfa, rH, rA, injCost: injCost || null, leagueAvg, v2: !!x.v2, version: x.v2 ? VERSION2 : VERSION };
  }
  const api = { VERSION, VERSION2, C, model, rec, phi, injuryPoints, leagueAvg: leagueAvg_, POS_PTS, LG, qbOf };
  M0.football = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
