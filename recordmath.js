/* Floodlight · the record's arithmetic, in one place: the landing page, Pick history and the share picture all read it.
   Pure functions, no page access. Python's record.summary / propbook.summary compute the landing page's counts the
   same way (tests/test_record_honesty.py checks the two agree on one fixture).
   - wilson(k, n): the 95% range the true hit rate is likely in, given k hits in n graded picks.
   - dec(price, market): decimal odds a pick is paid at (the book's price when saved, else the market's no-vig chance).
   - breakEven(decs): the hit rate at which those prices pay back exactly (52.4% at -110).
   - roiInterval(profits): a bootstrap 95% range for ROI, seeded so the same record always prints the same range.
   - favourite(market) / favBaseline(matches): "always pick the market favourite" over the same graded games.
   - versionOf(pick) / versions(picks): the model version saved with a pick; picks before Prompt 6 have none.
   - overdue(rows, now): picks whose game started more than 6 hours ago and still have no grade.
   - rolling(rows, now, days): the last 30 days, with its sample size. */
(function (root) {
  'use strict';
  const EARLY = 25, FULL = 100, OVERDUE_H = 6, BEFORE = 'before versioning';
  const tier = n => n < EARLY ? 'early' : n < FULL ? 'small' : 'full';

  function wilson(k, n, z = 1.96) {
    if (!n) return null;
    const p = k / n, z2 = z * z, d = 1 + z2 / n, c = (p + z2 / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / d;
    return [Math.max(0, c - h), Math.min(1, c + h)];
  }
  const dec = (price, mkt) => typeof price === 'number' && price !== 0 ? (price > 0 ? 1 + price / 100 : 1 + 100 / -price) : mkt > 0.02 && mkt < 0.98 ? 1 / mkt : null;
  function breakEven(decs) {
    const xs = (decs || []).filter(d => d > 1);
    return xs.length ? xs.reduce((a, d) => a + 1 / d, 0) / xs.length : null;
  }
  // mulberry32: a small seeded generator, so the interval does not change between two visits to the same record
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
  // profits: units won or lost per 1-unit pick (d - 1 for a hit, -1 for a miss). Returns [low, high] ROI, or null.
  function roiInterval(profits, { B = 2000, seed = 7, lo = 0.025, hi = 0.975 } = {}) {
    const n = profits ? profits.length : 0; if (n < 2) return null;
    const r = rng(seed), out = new Float64Array(B);
    for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < n; i++) s += profits[(r() * n) | 0]; out[b] = s / n }
    out.sort();
    const at = q => out[Math.min(B - 1, Math.max(0, Math.round(q * (B - 1))))];
    return [at(lo), at(hi)];
  }
  // the market's favourite among its sides (home / draw / away); null when no market chance was saved
  function favourite(mk) {
    if (!mk || typeof mk !== 'object') return null;
    let sides = null;
    if (typeof mk.home === 'number' && typeof mk.away === 'number') sides = Object.fromEntries(['home', 'draw', 'away'].filter(k => typeof mk[k] === 'number').map(k => [k, mk[k]]));
    else if (typeof mk.pH === 'number' && mk.pH > 0 && mk.pH < 1) sides = { home: mk.pH, away: 1 - mk.pH };
    if (!sides) return null;
    const best = Object.entries(sides).sort((a, b) => b[1] - a[1]);
    return best.length > 1 && best[0][1] === best[1][1] ? null : best[0][0];
  }
  // matches: raw match entries (record.py) graded won or lost. The favourite "won" when the game's outcome was its side.
  function favBaseline(matches) {
    let n = 0, won = 0, missing = 0;
    for (const e of matches || []) {
      if (e.result !== 'won' && e.result !== 'lost') continue;
      const f = favourite(e.market), out = e.actual;
      if (!f || !out) { missing++; continue }
      n++; if (f === out) won++;
    }
    return { n, won, missing, rate: n ? won / n : null };
  }
  const versionOf = e => { const v = (e && (e.modelInfo || (e.raw && e.raw.modelInfo)) || {}).model_version; return typeof v === 'string' && v ? v : null };
  function versions(rows) {
    const seen = new Map();
    for (const e of rows || []) { const v = versionOf(e) || BEFORE; seen.set(v, (seen.get(v) || 0) + 1) }
    return [...seen].sort((a, b) => a[0] === BEFORE ? 1 : b[0] === BEFORE ? -1 : a[0].localeCompare(b[0]));
  }
  const byVersion = (rows, v) => !v || v === 'all' ? rows : rows.filter(e => (versionOf(e) || BEFORE) === v);
  // rows: Pick history's shape ({ t, result, state, why }); a pick is overdue when its start is over 6 hours ago and it
  // has no hit, miss, push or void ("not graded" counts as overdue: the grader could not find the result)
  const DONE = new Set(['won', 'lost', 'push', 'void']);
  function overdue(rows, now = Date.now() / 1000, hours = OVERDUE_H) {
    return (rows || []).filter(e => e.t && e.t < now - hours * 3600 && !DONE.has(e.result) && !(e.raw && e.raw.upcoming)).sort((a, b) => a.t - b.t);
  }
  function rolling(rows, now = Date.now() / 1000, days = 30) {
    const since = now - days * 86400, g = (rows || []).filter(e => e.t >= since && e.t <= now && (e.result === 'won' || e.result === 'lost'));
    const won = g.filter(e => e.result === 'won').length;
    return { n: g.length, won, lost: g.length - won, rate: g.length ? won / g.length : null, days };
  }

  const api = { EARLY, FULL, OVERDUE_H, BEFORE, tier, wilson, dec, breakEven, rng, roiInterval, favourite, favBaseline, versionOf, versions, byVersion, overdue, rolling };
  root.flRecordMath = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
