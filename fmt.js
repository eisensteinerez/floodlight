/* Floodlight · the shared number, date and time words, so every page says them the same way (docs/definitions.md).
   flFmt.ord(83)        "83rd"   (1st 2nd 3rd 4th … 11th 12th 13th … 21st 22nd 23rd … 101st 111th)
   flFmt.pct(83)        { line: "83rd percentile · Top 17%", head: "83rd percentile", tail: "Top 17%" }
   flFmt.pct(87, { low: { good: 'ball security', noun: 'turnovers' } })
                        { line: "87th percentile for ball security", tail: "Fewer turnovers than 87% of qualified players" }
   A percentile is always "100 is best": for a stat where fewer is better the caller has already turned it round.

   Added Dec 13 2026 (W6, brief 15.2 and 17.6):
   flFmt.plural(1, 'hour')        "1 hour"   · plural(2, 'hour') "2 hours" · plural(3, 'box', 'boxes')
   flFmt.ago(ts)                  "just now" · "1 minute ago" · "12 minutes ago" · "1 hour ago" · "3 days ago"
                                  ts in ms or s; one rule for every "verified …" / "updated …" line ("1 hours ago" never)
   flFmt.vs(home)                 'vs' at home (or venue not known), '@' away: never "v" or "at"
   flFmt.matchup('ORL', 'PHI', false)  "ORL @ PHI" · (…, true) "ORL vs PHI" · unknown venue "ORL vs PHI"
   flFmt.time(t)                  "12:16 AM ET": the viewer's own clock, with its zone (ET, CT, MT, PT, or the short name)
   flFmt.date(t)                  "Dec 11" this year, "Dec 11, 2025" another year
   flFmt.day(t)                   "Thu, Dec 11"
   flFmt.stamp(t)                 "12:16 AM ET" today, "Dec 11, 12:16 AM ET" another day
   flFmt.gameDay('2026-12-11')    the game's own calendar day, never shifted by the viewer's time zone (a Date at local noon)
   flFmt.stat(v, k)               a per-game value with the stat's fixed decimals (DEC: xG 2, fantasy score 1, …, counts 0)
   flFmt.avg(v)                   a summary statistic (average, median, projection): always one decimal, "3.0" not "3"
   flFmt.line(v)                  a line as posted: "3.5", "25" (a whole-number line stays whole) */
(function (root) {
  'use strict';
  const ord = n => {
    n = Math.round(+n); if (!isFinite(n)) return '';
    const v = Math.abs(n) % 100, s = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[v % 10] || 'th';
    return n + s;
  };
  function pct(pc, o = {}) {
    pc = Math.max(0, Math.min(100, Math.round(+pc))); if (!isFinite(pc)) return { line: '', head: '', tail: '' };
    const peers = o.peers || 'qualified players';
    if (o.low) {
      const head = `${ord(pc)} percentile for ${o.low.good || 'this stat'}`;
      const tail = o.low.noun ? `Fewer ${o.low.noun} than ${pc}% of ${peers}` : `Lower than ${pc}% of ${peers}`;
      return { line: head, head, tail, aria: `${head}. ${tail}` };
    }
    const head = `${ord(pc)} percentile`, tail = pc >= 50 ? `Top ${Math.max(1, 100 - pc)}%` : `Bottom ${Math.max(1, pc)}%`;
    return { line: `${head} · ${tail}`, head, tail, aria: `${head}, ${tail.toLowerCase()} of ${peers}` };
  }
  // "66th of 384 · 83rd percentile": the one line under a headline number
  const rankLine = (rank, n, pc) => [rank ? `${ord(rank)} of ${n}` : '', pc != null && isFinite(pc) ? `${ord(pc)} percentile` : ''].filter(Boolean).join(' · ');

  /* ---------- words that count ---------- */
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const ms = t => t == null || t === '' ? null : t instanceof Date ? +t : typeof t === 'number' ? (t < 1e11 ? t * 1000 : t) : (Date.parse(t) || null);
  function ago(t, now = Date.now()) {
    const at = ms(t); if (at == null) return '';
    const s = Math.max(0, (now - at) / 1000);
    if (s < 90) return 'just now';
    const m = Math.round(s / 60); if (m < 60) return `${plural(m, 'minute')} ago`;
    const h = Math.round(m / 60); if (h < 36) return `${plural(h, 'hour')} ago`;
    return `${plural(Math.round(h / 24), 'day')} ago`;
  }

  /* ---------- home and away ---------- */
  const vs = home => home === false ? '@' : 'vs';
  const matchup = (team, opp, home) => [team, opp].every(Boolean) ? `${team} ${vs(home)} ${opp}` : opp ? `${vs(home)} ${opp}` : team || '';

  /* ---------- dates and times: the viewer's clock, said with its zone; game days as the league wrote them ---------- */
  const ZONE = { EST: 'ET', EDT: 'ET', CST: 'CT', CDT: 'CT', MST: 'MT', MDT: 'MT', PST: 'PT', PDT: 'PT', AKST: 'AKT', AKDT: 'AKT', HST: 'HT' };
  const zoneOf = d => { try { const z = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).find(p => p.type === 'timeZoneName')?.value || ''; return ZONE[z] || z } catch { return '' } };
  const toDate = t => { const v = ms(t); return v == null ? null : new Date(v) };
  const clock = d => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const time = t => { const d = toDate(t); if (!d || isNaN(d)) return ''; const z = zoneOf(d); return `${clock(d)}${z ? ' ' + z : ''}` };
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const date = (t, now = new Date()) => { const d = t instanceof Date ? t : toDate(t); if (!d || isNaN(d)) return ''; return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }) };
  const day = t => { const d = t instanceof Date ? t : toDate(t); return !d || isNaN(d) ? '' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) };
  const stamp = (t, now = new Date()) => { const d = toDate(t); if (!d || isNaN(d)) return ''; return sameDay(d, now) ? time(d) : `${date(d, now)}, ${time(d)}` };
  // "2026-12-11" or "2026-12-11T00:00:00" (no zone): the league's own day. Read as local noon so no time zone moves it.
  function gameDay(s) {
    if (s instanceof Date) return s;
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00(?::00)?)?$/.exec(String(s || ''));
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12);
    const d = toDate(s); return d && !isNaN(d) ? d : null;
  }

  /* ---------- numbers ---------- */
  // per-game values: each stat keeps one number of decimals in every column; whole-number stats (counts) show none
  const DEC = { xg: 2, xa: 2, fs: 1, rating: 1, toi: 1, ip: 1, pout: 0, min: 0 };
  const stat = (v, k) => v == null || v === '' || !isFinite(v) ? '–' : (+v).toFixed(DEC[k] ?? (Number.isInteger(+v) ? 0 : 1));
  const avg = v => v == null || !isFinite(v) ? '–' : (Math.round(v * 10 + 1e-9) / 10).toFixed(1);
  const line = v => v == null || v === '' || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);

  const api = { ord, pct, rankLine, plural, ago, vs, matchup, time, date, day, stamp, gameDay, zoneOf, DEC, stat, avg, line };
  root.flFmt = Object.assign(root.flFmt || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
