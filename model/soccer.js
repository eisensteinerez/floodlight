/* Floodlight model package · soccer, the page's model (window.flModel.soccer). soccer.js predict() is the adapter:
   it reads the table, the odds and the lineups from the page and calls model(); the numbers come back unchanged.
   The graded match forecasts come from the server's forecaster.py (model_soccer), which the page shows instead of
   this one whenever it has one (forecast.js fcApplySoccer). See model/README.md for how the two differ.

   model({ H, A, rows, formH, formA, outH, outA, sH, sA, ml }):
     H, A        the two table rows { gp, gf, ga } (or undefined), rows: every table row with games played
     formH/A     the last results as letters ('WDLWW'), outH/A: players listed out, sH/sA: lineup strength { r } or null
     ml          the Kalshi moneyline { home: { p }, draw: { p }, away: { p } } or null
   -> { lh, la, model, market, final, pick, top, conf, score, o25, btts, likely, fh, fa, mu, version }
   sharedTable(tables, homeId, awayId, skip): a cup match's stand-in table, the one league table both teams play in.
   recentRow(events, teamId, n): a team's own record over its last n finished matches in all competitions (ESPN's team
     schedule), shaped like a table row, for a match with no usable table. Lower confidence; see the note above it.
   Goals: a Poisson grid 0-8 per side on attack x defence rates shrunk toward the league mean (SHRINK games of
   average), home and away edges, form, then lineups (or a count of absentees), then a 60/40 blend with the market. */
(function (root) {
  'use strict';
  const M = root.flModel || (root.flModel = {});
  const base = M.base || (typeof require === 'function' ? require('./base.js') : null);
  const blend = M.blend || (typeof require === 'function' ? require('./blend.js') : null);
  const VERSION = 'soccer-page-1', VERSION2 = 'soccer-page-2';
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
  // Dixon and Coles (1997): low scores are a little more linked than two independent Poissons; rho < 0 adds 0-0 and 1-1
  // and takes from 1-0 and 0-1. The same factors as forecaster.py dc_grid (tests/test_game_models.py checks they agree).
  const tau = (i, j, lh, la, rho) => !i && !j ? 1 - lh * la * rho : !i && j === 1 ? 1 + lh * rho : i === 1 && !j ? 1 + la * rho : i === 1 && j === 1 ? 1 - rho : 1;
  function dcGrid(lh, la, rho = C.DC_RHO, n = C.GRID) {
    const pois = base.poisPmf; let h = 0, d = 0, a = 0, o25 = 0, btts = 0; const cells = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p = pois(i, lh) * pois(j, la) * tau(i, j, lh, la, rho); cells.push([i, j, p]); if (i > j) h += p; else if (i === j) d += p; else a += p; if (i + j > 2) o25 += p; if (i && j) btts += p }
    const t = h + d + a; return { home: h / t, draw: d / t, away: a / t, o25: o25 / t, btts: btts / t, cells: cells.map(([i, j, p]) => [i, j, p / t]) };
  }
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
    // v2 (fl.flag.modelV2): the Dixon-Coles low-score correction in the main grid, the same rho as the server's
    // forecaster.py (which the graded forecasts use), so page and server agree on draws and 0-0s
    const rho = x.v2 ? C.DC_RHO : 0;
    for (let i = 0; i <= C.GRID; i++) for (let j = 0; j <= C.GRID; j++) { const p = pois(i, lh) * pois(j, la) * (rho ? tau(i, j, lh, la, rho) : 1); if (i > j) ph += p; else if (i === j) pd += p; else pa += p; if (i + j > 2) o25 += p; if (i && j) btts += p; scores.push([i, j, p]) }
    const tot = ph + pd + pa; ph /= tot; pd /= tot; pa /= tot;
    scores.sort((a, b) => b[2] - a[2]);
    const mdl = { home: ph, draw: pd, away: pa };
    const ml = x.ml;
    let market = null;
    if (ml?.home && ml?.away) { const d = ml.draw?.p ?? Math.max(0, 1 - ml.home.p - ml.away.p); const s = ml.home.p + d + ml.away.p; market = { home: ml.home.p / s, draw: d / s, away: ml.away.p / s } }
    const w = C.MARKET_W, v = C.MODEL_W, hand = market ? { home: w * market.home + v * ph, draw: w * market.draw + v * pd, away: w * market.away + v * pa } : null;
    // the combination step (model/blend.js): a stack fitted per outcome when one beat these weights on held-out picks,
    // otherwise the hand-set 60/40 above, unchanged
    let final = mdl, how = 'model', cal = null;
    // no market: the model's own chance is what is shown, through the three outcome maps (model:soccer:<outcome>,
    // tools/game_calibration.mjs) renormalised, when gameCal is switched on
    if (!market && blend.flagV2 && blend.flagV2('gameCal') && M.calibrate) { const CAL = M.calibrate, P = CAL.params(), q = {};
      for (const o of ['home', 'draw', 'away']) { const r = CAL.apply(P, `model:soccer:${o}`, mdl[o]); q[o] = r.p; if (r.method) cal = r.method }
      if (cal) { const t = q.home + q.draw + q.away; final = { home: q.home / t, draw: q.draw / t, away: q.away / t } } }
    if (market) { const st = ['home', 'draw', 'away'].map(o => blend.stack('soccer:' + o, { model: mdl[o], market: market[o] }, () => hand[o]));
      if (st.every(s => s.blend === 'fitted')) { const t = st.reduce((a, s) => a + s.p, 0); final = { home: st[0].p / t, draw: st[1].p / t, away: st[2].p / t }; how = 'fitted' } else { final = hand; how = 'default' } }
    const pick = ['home', 'draw', 'away'].reduce((a, b) => final[b] > final[a] ? b : a);
    const top = final[pick], conf = top >= C.STRONG ? 'Strong' : top >= C.LEAN ? 'Lean' : 'Toss-up';
    // most likely score that agrees with the pick
    const score = scores.find(([i, j]) => pick === 'home' ? i > j : pick === 'away' ? j > i : i === j) || scores[0];
    return { lh, la, model: mdl, market, final, pick, top, conf, blend: how, calibrated: cal, v2: !!x.v2, split: blend.split(mdl[pick], market ? market[pick] : null, top), score: [score[0], score[1]], o25, btts, likely: scores.slice(0, 3), fh, fa, mu, version: x.v2 ? VERSION2 : VERSION };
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
  /* A competition with no table of its own (a cup): if both teams play in one league whose table the page has already
     loaded, with at least MIN_GP games each, that table stands in, so the prediction rests on the two teams' own
     records instead of "not enough data". Never a league average and never two different leagues' tables mixed:
     teams from different leagues (or a table not loaded) give null, and the card keeps saying not enough data.
     tables: { slug: { teamId: row } } (loading or failed tables are skipped). Behind fl.flag.modelV2 (soccer.js). */
  const MIN_GP = 3;
  function sharedTable(tables, homeId, awayId, skip, minGp = MIN_GP) {
    if (homeId == null || awayId == null) return null;
    for (const [slug, t] of Object.entries(tables || {})) {
      if (slug === skip || !t || t.loading || typeof t !== 'object') continue;
      const h = t[homeId], a = t[awayId];
      if (h && a && h.gp >= minGp && a.gp >= minGp) return { slug, table: t, H: h, A: a };
    }
    return null;
  }
  /* No usable table at all (it failed to load, a side is missing from it, or a cup whose teams share no loaded table):
     each side's own last RECENT_N finished matches in all competitions, from ESPN's team schedule, the feed the team
     page already reads. Goals for and against and the results are counted as they happened; nothing is added or
     guessed. Under RECENT_MIN matches gives null and the card keeps saying not enough data. These numbers are not
     adjusted for the level of the opposition, so a prediction built on them is labelled lower confidence (soccer.js).
     events: ESPN schedule events; teamId: ESPN team id; skipId: the match being predicted (never counted).
     -> { gp, gf, ga, w, d, l, pts, league, from: 'recent' } or null. Behind fl.flag.modelV2 (soccer.js). */
  const RECENT_N = 10, RECENT_MIN = 5;
  const CUPLIKE = /^(uefa|conmebol|concacaf|fifa|caf|afc|club)\.|cup|copa|pokal|coppa|\.fa$|charity|shield|super/;
  function recentRow(events, teamId, skipId, n = RECENT_N, min = RECENT_MIN) {
    if (teamId == null) return null;
    const id = String(teamId), sc = x => +(x && typeof x.score === 'object' ? x.score?.value ?? x.score?.displayValue : x?.score);
    const done = (events || []).filter(e => String(e?.id) !== String(skipId) && e?.competitions?.[0]?.status?.type?.completed)
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const r = { gp: 0, gf: 0, ga: 0, w: 0, d: 0, l: 0, pts: 0, from: 'recent' }, lg = {};
    for (const e of done) {
      if (r.gp >= n) break;
      const cs = e.competitions[0].competitors || [], me = cs.find(c => String(c.team?.id ?? c.id) === id), op = cs.find(c => c !== me);
      if (!me || !op) continue;
      const a = sc(me), b = sc(op); if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      r.gp++; r.gf += a; r.ga += b;
      if (a > b) { r.w++; r.pts += 3 } else if (a < b) r.l++; else { r.d++; r.pts++ }   // a shootout counts as the draw it was
      const sl = e.league?.slug; if (sl && !CUPLIKE.test(sl)) lg[sl] = (lg[sl] || 0) + 1;
    }
    if (r.gp < min) return null;
    r.league = Object.entries(lg).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
    return r;
  }
  const api = { VERSION, VERSION2, C, formPts, model, whatIf, dcGrid, tau, sharedTable, recentRow, RECENT_N, RECENT_MIN };
  M.soccer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
