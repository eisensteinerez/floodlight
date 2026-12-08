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
  const api = { VERSION, judge, heat, sameOpp };
  M.props = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
