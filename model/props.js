/* Floodlight model package · player props (window.flModel.props): the one estimate of how often a side of a line
   comes in, from the games already played. meter.js (window.flMeter) is the page's thin adapter; every page calls it.
   It blends two readings. (1) What happened: the hit rate with newer games counting more (a game 10 back counts half),
   pulled toward 50% when there are few games. (2) Where the numbers sit: the recency-weighted average and spread,
   nudged for home/away, the next opponent and recent minutes, turned into a chance of clearing the line.
   games: newest first, each { v, home, min, opp, oppAbbr }. opts: { line, side: 'over'|'under', yes (a yes/no stat), team (a team, not a
   player), stat, opp (the next opponent, as the posted line names it), oppExact (opp is already one of the games' own names, as
   the Lab passes it: no lookup), nextHome }.
   -> { p, emp, model, mu, base, sd, n, neff, conf, fair, notes } or null under 3 games. fair: the line that sits at 50%.
   notes: [['venue'|'opp'|'min', how much it moved the projection]], the adjustments big enough to mention.
   Constants (model/README.md): HALF_LIFE 10 games, MAX_GAMES 60, MIN_GAMES 3, prior 1.5 of 3, VENUE .35 (5+ games),
   OPP .08 a game up to .3 (2+ games), MINUTES .5 (10+ games, a 6% change), EMP_W .5 / .42 / .3, clamp .02-.98. */
(function (root) {
  'use strict';
  const M = root.flModel || (root.flModel = {});
  const core = root.flCore || (typeof require === 'function' ? require('../core.js') : null);
  const { Phi, poisCdf } = core;
  const VERSION = 'props-meter-1';
  const avg = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  const norm = s => String(s || '').normalize('NFKD').replace(/[^\w ]/g, '').toLowerCase().trim();
  const sameOpp = (g, key) => { const k = norm(key); if (!k) return false; const o = norm(g.opp), a = norm(g.oppAbbr); return o === k || a === k || (k.length > 3 && (o.includes(k) || k.includes(o))) };
  function judge(games, o = {}) {
    const line = o.line, over = (o.side || 'over') === 'over', use = games.filter(g => g.v != null).slice(0, 60), vs = use.map(g => g.v), n = vs.length; if (n < 3) return null;
    const w = vs.map((_, i) => Math.pow(.5, i / 10)), W = w.reduce((a, b) => a + b, 0), neff = W * W / w.reduce((a, b) => a + b * b, 0);
    const wm = (xs, ws) => { const t = ws.reduce((a, b) => a + b, 0); return t ? xs.reduce((a, v, i) => a + v * ws[i], 0) / t : null };
    let ho = 0, hd = 0; vs.forEach((v, i) => { if (v === line) return; hd += w[i]; if (v > line) ho += w[i] });
    const emp = (ho + 1.5) / (hd + 3);
    if (o.yes) { const p = over ? emp : 1 - emp; return { p, emp: p, model: p, mu: wm(vs, w), sd: 0, n, neff, conf: n >= 15 ? 'High' : n >= 8 ? 'Medium' : 'Low', notes: [] } }
    const base = wm(vs, w), notes = [], big = d => Math.abs(d) > .02 * Math.max(1, Math.abs(base)); let mu = base;
    const nh = o.nextHome == null ? null : o.nextHome;
    if (nh != null) { const ix = use.map((g, i) => g.home === nh ? i : -1).filter(i => i >= 0); if (ix.length >= 5) { const m = wm(ix.map(i => vs[i]), ix.map(i => w[i])), d = .35 * (m - base); mu += d; if (big(d)) notes.push(['venue', d]) } }
    // the next opponent, read the way the Lab reads it: matched against every game loaded, then against the 60 in use
    const opp = o.opp ? (o.oppExact ? o.opp : games.find(g => sameOpp(g, o.opp))?.opp || o.opp) : '';
    if (opp) { const ix = use.map((g, i) => sameOpp(g, opp) ? i : -1).filter(i => i >= 0); if (ix.length >= 2) { const m = avg(ix.map(i => vs[i])), d = Math.min(.3, ix.length * .08) * (m - base); mu += d; if (big(d)) notes.push(['opp', d]) } }
    const mins = use.map(g => g.min), haveMin = o.stat !== 'min' && !o.team && mins.filter(m => m != null).length >= 10;
    if (haveMin) { const m5 = avg(mins.slice(0, 5).filter(m => m != null)), mAll = wm(mins.map(m => m ?? 0), w.map((x, i) => mins[i] == null ? 0 : x)); if (m5 && mAll) { const d = .5 * (m5 / mAll - 1) * base; if (Math.abs(m5 / mAll - 1) >= .06) { mu += d; notes.push(['min', d]) } } }
    const varr = wm(vs.map(v => (v - base) ** 2), w) * (neff > 1.5 ? neff / (neff - 1) : 1), sd = Math.sqrt(varr * (1 + 1 / neff)) || .5;
    const ints = vs.every(Number.isInteger), lowCount = ints && Math.min(...vs) >= 0 && base < 6 && varr <= Math.max(base, .2) * 1.6;
    const model = lowCount ? 1 - poisCdf(Math.floor(line), Math.max(.05, mu)) : 1 - Phi((line - mu) / sd);
    const wE = n >= 20 ? .5 : n >= 10 ? .42 : .3, pOver = Math.max(.02, Math.min(.98, wE * emp + (1 - wE) * model));
    let fair = Math.floor(mu) + .5; if (lowCount) { fair = .5; while (fair < 60 && 1 - poisCdf(Math.floor(fair), Math.max(.05, mu)) > .5) fair += 1 }
    return { p: over ? pOver : 1 - pOver, emp: over ? emp : 1 - emp, model: over ? model : 1 - model, mu, base, sd, n, neff, fair, notes, conf: n >= 20 && neff >= 10 ? 'High' : n >= 10 ? 'Medium' : 'Low' };
  }
  const heat = (games, o) => { const j = judge(games, o); return j ? Math.round(j.p * 100) : null };

  /* ---------- v2 (Prompt 7), behind fl.flag.propsV2 in meter.js ----------
     The same games in, one reading out, with these changes from v1:
     - the spread is chosen from the player's own numbers: whole-number stats more spread than their average use a
       negative binomial (method of moments); less spread, the normal curve read at whole numbers (continuity
       correction), or the Poisson when the average is under 3; other stats the normal curve. A family's fitted
       parameters can name one instead (dist).
     - whole-number lines get a push chance: p_over + p_under + p_push = 1. p is the side's chance when it is not a push.
     - one reading, not two: v1 blended the hit rate and the curve from the same games (the evidence counted twice). v2
       uses the curve, and adds the hit rate only with a weight fitted by the backtest (wEmp; 0 by default).
     - the half-life, the weights and each adjustment come from /model/params/props.json (tools/fit_props.mjs), per
       sport and stat; an adjustment is used only if it lowered out-of-sample log loss there.
     - a back-to-back adjustment (rest), from the game dates already loaded, capped at 12%.
     - calibration (Platt) last, only when the family was fitted on 200+ outcomes; else calibrated: false.
     - an interval for p (the mean's own uncertainty), and drivers: the 3 adjustments that moved p most, signed.
     No second sample-size shrink: that stays the Supported edge's job (labcore.js breakdown()). */
  const VERSION2 = 'props-meter-2', DAY = 864e5, REST_CAP = .12;
  const DEFAULTS = { halfLife: 10, dist: 'auto', wEmp: 0, prior: [1.5, 3], maxGames: 60, rest: 0, calib: null, adj: { venue: true, opp: true, min: true, rest: false } };
  let PARAMS = { version: VERSION2, families: {} };
  const setParams = p => { if (p && p.families) PARAMS = p; return PARAMS };
  function paramsFor(o = {}) {
    const f = PARAMS.families || {}, sp = o.sport || 'nba', got = f[`${sp}:${o.stat}`] || f[`${sp}:*`] || {}, own = o.params || {};
    return { ...DEFAULTS, ...got, ...own, adj: { ...DEFAULTS.adj, ...(got.adj || {}), ...(own.adj || {}) } };
  }
  const B = () => root.flModel.base || (typeof require === 'function' ? require('./base.js') : null);
  const ms = d => d == null ? null : typeof d === 'number' ? d : Date.parse(String(d).length === 10 ? d + 'T12:00:00Z' : d) || null;
  /* the spread for these numbers: { dist, r } (r: the negative binomial's size; Infinity is the Poisson) */
  function chooseDist(vs, w, want = 'auto') {
    const ints = vs.length && vs.every(v => Number.isInteger(v) && v >= 0);
    if (!ints || want === 'normal') return { dist: 'normal', r: null };
    const W = w.reduce((a, b) => a + b, 0), m = vs.reduce((a, v, i) => a + v * w[i], 0) / W, v = vs.reduce((a, x, i) => a + w[i] * (x - m) ** 2, 0) / W;
    if (want === 'poisson') return { dist: 'poisson', r: Infinity };
    // more spread than the average: negative binomial; less (points, minutes): the normal curve, read at whole numbers;
    // about as spread as the average and low (under 3): Poisson
    if (v > m && m > 0) { const r = m * m / (v - m); return r < 1e5 ? { dist: 'negbin', r } : { dist: 'poisson', r: Infinity } }
    if (want === 'negbin') return { dist: 'poisson', r: Infinity };
    return m < 3 ? { dist: 'poisson', r: Infinity } : { dist: 'normal', r: null };
  }
  /* { over, under, push } for a line, from the mean (and sd or r) */
  function tri(D, mu, sd, line, ints) {
    const isInt = Number.isInteger(line);
    if (D.dist === 'normal') {
      if (!ints) { const u = Phi((line - mu) / sd); return { over: 1 - u, under: u, push: 0 } }
      // whole-number results: P(X <= k) is read at k + .5 (continuity correction)
      const under = Phi(((isInt ? line - 1 : Math.floor(line)) + .5 - mu) / sd), notOver = Phi(((isInt ? line : Math.floor(line)) + .5 - mu) / sd);
      return { over: 1 - notOver, under, push: notOver - under };
    }
    const b = B(), m = Math.max(.05, mu), under = b.nbCdf(Math.ceil(line) - 1, m, D.r), push = isInt ? b.nbPmf(line, m, D.r) : 0;
    return { over: Math.max(0, 1 - under - push), under, push };
  }
  const logit = p => Math.log(p / (1 - p)), expit = x => 1 / (1 + Math.exp(-x));
  const platt = (p, c) => c && c.b > 0 ? expit(c.a + c.b * logit(Math.min(.999, Math.max(.001, p)))) : p;
  const LABEL = { venue: 'Home or away', opp: 'This opponent', min: 'Recent minutes', rest: 'Second game in two days' };
  function judge2(games, o = {}) {
    const pr = paramsFor(o), line = o.line, over = (o.side || 'over') === 'over';
    const use = games.filter(g => g.v != null).slice(0, pr.maxGames), vs = use.map(g => g.v), n = vs.length; if (n < 3) return null;
    const w = vs.map((_, i) => Math.pow(.5, i / pr.halfLife)), W = w.reduce((a, b) => a + b, 0), neff = W * W / w.reduce((a, b) => a + b * b, 0);
    const wm = (xs, ws) => { const t = ws.reduce((a, b) => a + b, 0); return t ? xs.reduce((a, v, i) => a + v * ws[i], 0) / t : null };
    let ho = 0, hd = 0; vs.forEach((v, i) => { if (v === line) return; hd += w[i]; if (v > line) ho += w[i] });
    const empO = (ho + pr.prior[0]) / (hd + pr.prior[1]);
    const conf = n >= 20 && neff >= 10 ? 'High' : n >= 10 ? 'Medium' : 'Low';
    if (o.yes) {
      const pO = empO, se = Math.sqrt(pO * (1 - pO) / (hd + pr.prior[1])), p = over ? pO : 1 - pO;
      return { p, emp: p, model: p, mu: wm(vs, w), sd: 0, n, neff, conf, notes: [], p_over: pO, p_under: 1 - pO, p_push: 0, dist: 'rate', interval: [Math.max(0, p - 1.96 * se), Math.min(1, p + 1.96 * se)], drivers: [], calibrated: false, version: VERSION2 };
    }
    const base = wm(vs, w), notes = [], adj = [], big = d => Math.abs(d) > .02 * Math.max(1, Math.abs(base)); let mu = base;
    const nh = o.nextHome == null ? null : o.nextHome;
    if (pr.adj.venue && nh != null) { const ix = use.map((g, i) => g.home === nh ? i : -1).filter(i => i >= 0); if (ix.length >= 5) { const m = wm(ix.map(i => vs[i]), ix.map(i => w[i])), d = .35 * (m - base); mu += d; adj.push(['venue', d]); if (big(d)) notes.push(['venue', d]) } }
    const opp = o.opp ? (o.oppExact ? o.opp : games.find(g => sameOpp(g, o.opp))?.opp || o.opp) : '';
    if (pr.adj.opp && opp) { const ix = use.map((g, i) => sameOpp(g, opp) ? i : -1).filter(i => i >= 0); if (ix.length >= 2) { const m = avg(ix.map(i => vs[i])), d = Math.min(.3, ix.length * .08) * (m - base); mu += d; adj.push(['opp', d]); if (big(d)) notes.push(['opp', d]) } }
    const mins = use.map(g => g.min), haveMin = o.stat !== 'min' && !o.team && mins.filter(m => m != null).length >= 10;
    // minutes: the average over games with minutes only (v1 counted a missing minute as 0 in the weights' total)
    if (pr.adj.min && haveMin) { const m5 = avg(mins.slice(0, 5).filter(m => m != null)), mAll = wm(mins.filter(m => m != null), w.filter((_, i) => mins[i] != null)); if (m5 && mAll && Math.abs(m5 / mAll - 1) >= .06) { const d = .5 * (m5 / mAll - 1) * base; mu += d; adj.push(['min', d]); notes.push(['min', d]) } }
    // rest: the next game is the day after the last one (dates already loaded with the games)
    const last = ms(use[0].date), next = ms(o.date);
    if (pr.adj.rest && pr.rest && last && next && Math.round((next - last) / DAY) === 1) { const d = Math.max(-REST_CAP, Math.min(REST_CAP, pr.rest)) * mu; mu += d; adj.push(['rest', d]); if (big(d)) notes.push(['rest', d]) }
    const ints = vs.every(Number.isInteger), varr = wm(vs.map(v => (v - base) ** 2), w) * (neff > 1.5 ? neff / (neff - 1) : 1);
    // predictive spread: the games' own spread plus the uncertainty in their average (one reading of the evidence)
    const vPred = varr * (1 + 1 / neff), sd = Math.sqrt(vPred) || .5;
    let D = chooseDist(vs, w, pr.dist);
    if (D.dist === 'negbin') { const m = Math.max(.05, base); D = vPred > m ? { dist: 'negbin', r: m * m / (vPred - m) } : { dist: 'poisson', r: Infinity } }
    if (D.dist === 'poisson') D = { dist: 'poisson', r: Infinity };
    const sideP = m => { const T = tri(D, m, sd, line, ints), act = 1 - T.push, cOver = act > 0 ? T.over / act : .5;
      let q = (1 - pr.wEmp) * cOver + pr.wEmp * empO; q = platt(q, pr.calib); q = Math.max(.02, Math.min(.98, q)); return { T, cOver: q, curve: cOver } };
    const R = sideP(mu), pOver = R.cOver, push = R.T.push;
    const se = Math.sqrt(varr / neff), lo = sideP(mu - 1.96 * se).cOver, hi = sideP(mu + 1.96 * se).cOver;
    const interval = over ? [Math.min(lo, hi), Math.max(lo, hi)] : [1 - Math.max(lo, hi), 1 - Math.min(lo, hi)];
    const drivers = adj.map(([k, d]) => { const without = sideP(mu - d).cOver, pts = (pOver - without) * 100 * (over ? 1 : -1); return { key: k, label: LABEL[k], size: d, pts: Math.round(pts * 10) / 10 } })
      .filter(x => x.pts).sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)).slice(0, 3);
    let fair = Math.floor(mu) + .5; if (D.dist !== 'normal') { fair = .5; while (fair < 200 && tri(D, mu, sd, fair, ints).over > .5) fair += 1 }
    return { p: over ? pOver : 1 - pOver, emp: over ? empO : 1 - empO, model: over ? R.curve : 1 - R.curve, mu, base, sd, n, neff, fair, notes, conf,
      p_over: pOver * (1 - push), p_under: (1 - pOver) * (1 - push), p_push: push, dist: D.dist, r: D.r, interval, drivers, calibrated: !!(pr.calib && pr.calib.b > 0), version: VERSION2 };
  }
  const heat2 = (games, o) => { const j = judge2(games, o); return j ? Math.round(j.p * 100) : null };
  const api = { VERSION, judge, heat, sameOpp, VERSION2, judge2, heat2, chooseDist, tri, platt, setParams, paramsFor, DEFAULTS };
  M.props = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
