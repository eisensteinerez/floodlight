/* statread.js: one source of truth for statistical wording (Dec 12 2026 redesign). Owner: Agent 3. Sets window.flRead.
   Every page that describes a prop (the Lab, Home, Prop Board) asks this file, so no two places can disagree.
   Contract in docs/redesign-v2.md ("Statistical wording").

   flRead.describe(o) -> the numbers and the only words a page may show about a player's history at a line.
     o.values   the games' values, any order (null / undefined = did not play: left out, never a zero)
     o.line     the line (number); o.side 'over' | 'under'
     o.yes      true for a yes/no market (double-double, anytime goal): the words become "Yes in 3 of 10"
     o.window   how the sample is named: 'last 10', 'this season', 'vs PHI' (default 'last N')
     o.model    flMeter.judge(...) output or null: { p (chance of the chosen side), mu (projection), n }
     o.market   the books' implied chance of the OVER (0–1) or null; turned to the chosen side here
     o.fmt      optional number formatter for averages (e.g. innings from outs)
   returns {
     n, dnp, hit, miss, push, dec, pct, avg, median,     the counts; agree with flChart.summary for the same games
     tone: 'good' | 'bad' | 'neutral'                    colour for the hit rate (over 55% / under 45% / between)
     small: n < 10, none: n === 0
     model: { p, proj } | null, market: { p } | null    p is for the chosen side
     words: {
       hit:    'Over 3.5 in 2 of last 10 (20%)'          history, never a forecast
       rate:   '20%' | '–'
       count:  '2/10'
       avg:    'Average 3.1 · median 2.5'
       model:  'Model estimate 43% over · projection 3.5' (or '')
       market: 'Market implied 52% over' (or '')
       sample: 'Small sample (6 games)' | '' ; quality: one plain line on how far to trust the numbers
       side:   'Over' | 'Under' | 'Yes' | 'No'
     }
   }
   flRead.pct(x) '43%' · flRead.num(v) '3.1' · flRead.tone(pct) · flRead.SMALL (10)

   Rules: no "Loves/Hates this line", no "Coin flip", no confidence grades next to a 50/50 estimate, no "chance tonight"
   from history. A push (value on the line) is neither a hit nor a miss and leaves the rate. */
(function () {
  'use strict';
  const SMALL = 10;
  const isNum = v => typeof v === 'number' && isFinite(v);
  const num = v => v == null || !isFinite(v) ? '–' : Number.isInteger(v) ? String(v) : (Math.round(v * 10) / 10).toString();
  const pct = x => x == null || !isFinite(x) ? '–' : Math.round(x * 100) + '%';
  const tone = x => x == null ? 'neutral' : x > 0.55 ? 'good' : x < 0.45 ? 'bad' : 'neutral';
  const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };

  function describe(o) {
    o = o || {};
    const side = o.side === 'under' ? 'under' : 'over', yes = !!o.yes, line = isNum(+o.line) && o.line !== null && o.line !== '' ? +o.line : null;
    const raw = Array.isArray(o.values) ? o.values : [], vals = [];
    let dnp = 0, hit = 0, miss = 0, push = 0;
    for (const x of raw) {
      const v = x == null || x === '' || typeof x === 'boolean' ? null : +x;
      if (v == null || !isFinite(v)) { dnp++; continue }
      vals.push(v);
      if (line == null) continue;
      if (v === line) push++; else if (side === 'over' ? v > line : v < line) hit++; else miss++;
    }
    const n = vals.length, dec = hit + miss, p = line != null && dec ? hit / dec : null;
    const avg = n ? vals.reduce((a, b) => a + b, 0) / n : null, med = median(vals);
    const f = typeof o.fmt === 'function' ? o.fmt : num;
    const sideW = yes ? (side === 'over' ? 'Yes' : 'No') : (side === 'over' ? 'Over' : 'Under');
    const win = o.window || `last ${n}`;
    const at = yes ? sideW : `${sideW} ${num(line)}`;
    // the plain form the page shows most: "Over 3.5 in 2 of last 10 (20%)"
    const hitLine = !n ? 'No games in this sample' : line == null ? `${n} game${n === 1 ? '' : 's'}` : `${at} in ${hit} of ${win.startsWith('last ') && dec === n ? win : `${dec} ${dec === 1 ? 'game' : 'games'}${win ? ', ' + win : ''}`}${p == null ? '' : ` (${pct(p)})`}${push ? ` · ${push} on the line` : ''}`;
    const m = o.model && isNum(o.model.p) ? { p: o.model.p, proj: isNum(o.model.mu) ? o.model.mu : null } : null;
    const mk = isNum(o.market) && o.market > 0 && o.market < 1 ? { p: side === 'over' ? o.market : 1 - o.market } : null;
    const sw = sideW.toLowerCase();
    const small = n > 0 && n < SMALL;
    const quality = !n ? 'No games to count.' : small ? `Only ${n} game${n === 1 ? '' : 's'} in this sample, so one game moves the rate a lot.` : n < 20 ? `${n} games: enough to describe, still noisy.` : `${n} games.`;
    return {
      n, dnp, hit, miss, push, dec, pct: p, avg, median: med, tone: tone(p), small, none: !n,
      model: m, market: mk,
      words: {
        side: sideW, hit: hitLine, rate: pct(p), count: line == null ? String(n) : `${hit}/${dec}`,
        avg: avg == null ? '' : yes ? `${sideW} rate ${pct(side === 'over' ? avg : 1 - avg)}` : `Average ${f(avg)} · median ${f(med)}`,
        model: m ? `Model estimate ${pct(m.p)} ${sw}${m.proj != null && !yes ? ` · projection ${f(m.proj)}` : ''}` : '',
        market: mk ? `Market implied ${pct(mk.p)} ${sw}` : '',
        sample: small ? `Small sample (${n} game${n === 1 ? '' : 's'})` : '',
        quality
      }
    };
  }

  const api = { describe, pct, num, tone, median, SMALL };
  if (typeof window !== 'undefined') window.flRead = Object.assign(window.flRead || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})();
