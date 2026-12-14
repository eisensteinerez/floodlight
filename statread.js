/* statread.js: one source of truth for statistical wording and for the prop Model estimate (Dec 12 2026 redesign,
   raised Dec 13 2026 by W6, "Statistical consistency and trust"). Sets window.flRead.
   Every page that describes a prop (the Lab, Home, Prop Board, Predictions) asks this file, so no two places can
   disagree. Contract in docs/redesign-v2.md ("Statistical wording"); every rule is written out in docs/definitions.md.

   flRead.describe(o) -> the numbers and the only words a page may show about a player's history at a line.
     o.values   the games' values, any order (null / undefined = did not play: left out, never a zero)
     o.line     the line (number); o.side 'over' | 'under'
     o.yes      true for a yes/no market (double-double, anytime goal): the words become "Yes in 3 of 10"
     o.window   how the sample is named: 'last 10', 'this season', 'vs PHI' (default 'last N')
     o.model    flRead.estimate(...) or flMeter.judge(...) output or null: { p (chance of the chosen side), mu (projection) }
     o.market   the books' no-vig chance of the OVER (0–1) or null; turned to the chosen side here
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
       avg:    'Average 3.1 · median 2.5'                one decimal, always (no "3" beside "3.8")
       model:  'Model estimate 43% over · projection 3.5' (or '')
       market: 'Market estimate 52% over' (or '')       the books' chance with the margin taken out
       sample: 'Small sample (6 games)' | '' ; quality: one plain line on how far to trust the numbers
       side:   'Over' | 'Under' | 'Yes' | 'No'
     }
   }

   flRead.estimate(games, o) -> the one prop Model estimate (docs/definitions.md "Model estimate"), or null under 3 games.
     The same steps edge.js propPick takes for the chance Home, the Prop Board, Predictions and the Lab overview show and
     the record grades, so the Lab player page can no longer show a different number for the same player, stat and line
     (Erez, Dec 13: Siakam 3PM 1.5 read 65% on Home and 61% in the Lab; the Lab skipped the calibration step).
       1. flMeter.judge on the games (newest first; it reads the 60 most recent with a value), with the published
          options only: line, side, yes, stat, opp (+ nextHome, date and sport only when props model v2 is on).
       2. The side the model leans to (over 50% on its own) goes through the calibration map for prop:<sport>:<stat>
          (model/calibrate.js pickSide), exactly as edge.js does.
       3. The other side is 100% minus that, so Over + Under always add to 100%.
     games: [{ v, home, min, opp, oppAbbr, date }]; o: { line, side, yes, stat, sport, opp, oppExact, team, nextHome, date }
     returns { p (the asked side), side, lean (the model's side), pLean, raw (the asked side before calibration),
               method (calibration map used, or null), mu, n, conf, version }

   flRead.market(offers, line, yes) -> the books' no-vig chance of the over at this exact line, averaged across the books
     that price both sides (edge.js does the same), or null.
   flRead.pct(x) '43%' · flRead.pctNum(x) 43 · flRead.num(v) '3.1' · flRead.dec1(v) '3.0' · flRead.tone(pct) · flRead.SMALL

   Rules: no "Loves/Hates this line", no "Coin flip", no "Heating up / On fire / Ice cold", no confidence grades next to a
   50/50 estimate, no "chance tonight" from history. A push (value on the line) is neither a hit nor a miss and leaves the
   rate. A percentage is rounded once, half up, to a whole number (pctNum, = Math.round(x * 100)). */
(function () {
  'use strict';
  const SMALL = 10;
  const isNum = v => typeof v === 'number' && isFinite(v);
  // one rounding rule for every percentage on the site: whole numbers, half up, on the computed value. It is JavaScript's
  // Math.round(x * 100), the same as edge.js and home.js, and propbook.py _pct (floor(x * 100 + .5)), so a page's Edge
  // always equals the record's (tests/test_definitions.py pins the two)
  const pctNum = x => x == null || !isFinite(x) ? null : Math.round(x * 100);
  const pct = x => { const v = pctNum(x); return v == null ? '–' : v + '%' };
  // a value as recorded: whole numbers stay whole, anything else to one decimal
  const num = v => v == null || !isFinite(v) ? '–' : Number.isInteger(v) ? String(v) : (Math.round(v * 10) / 10).toString();
  // a summary statistic (average, median, projection): always one decimal, so a column never mixes "3" and "3.8"
  const dec1 = v => v == null || !isFinite(v) ? '–' : (Math.round(v * 10) / 10).toFixed(1);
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
    const f = typeof o.fmt === 'function' ? o.fmt : dec1;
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
        market: mk ? `Market estimate ${pct(mk.p)} ${sw}` : '',
        sample: small ? `Small sample (${n} game${n === 1 ? '' : 's'})` : '',
        quality
      }
    };
  }

  /* ---------- the Model estimate: one path for every page (see the header and docs/definitions.md) ---------- */
  const G = typeof window !== 'undefined' ? window : globalThis;
  const meter = () => G.flMeter || null;
  const calib = () => (G.flModel && G.flModel.calibrate) || null;
  function estimate(games, o) {
    o = o || {}; const M = meter(); if (!M || typeof M.judge !== 'function' || !Array.isArray(games)) return null;
    const asked = o.side === 'under' ? 'under' : 'over', yes = !!o.yes;
    // the published options (edge.js propPick): v1 reads line, side, yes, stat and the opponent; v2 adds venue, date and sport
    const base = { line: o.line, yes, stat: o.stat, opp: o.opp || '', ...(o.oppExact ? { oppExact: true } : {}), ...(o.team ? { team: true } : {}),
      ...(M.v2 ? { nextHome: o.nextHome ?? null, date: o.date || null, sport: o.sport } : {}) };
    const Jo = M.judge(games, { ...base, side: 'over' }); if (!Jo || !isNum(Jo.p)) return null;
    const lean = Jo.p > .5 ? 'over' : Jo.p < .5 ? 'under' : asked;
    const J = lean === 'over' ? Jo : M.judge(games, { ...base, side: 'under' });
    const C = calib(), cal = !o.team && C && typeof C.pickSide === 'function' && o.sport && o.stat ? C.pickSide(C.params(), `prop:${o.sport}:${o.stat}`, J.p, J.n) : { p: J.p, method: null };
    const pLean = isNum(cal.p) ? cal.p : J.p, same = asked === lean;
    const flip = x => isNum(x) ? (same ? x : 1 - x) : x;   // the meter's own parts, for the asked side (before calibration)
    return { p: same ? pLean : 1 - pLean, side: asked, lean, pLean, raw: flip(J.p), emp: flip(J.emp), model: flip(J.model), method: cal.method || null, mu: J.mu, base: J.base, sd: J.sd, fair: J.fair, n: J.n, neff: J.neff, conf: J.conf,
      notes: J.notes || [], version: (M.VERSION || '') + (cal.method && C.versionTag ? C.versionTag(cal) : '') };
  }
  // the market: a two-sided no-vig price at this exact line, averaged when more than one book posts it (edge.js does the same)
  function market(offers, line, yes) {
    const xs = (offers || []).filter(x => x && isNum(x.pOver) && (yes || +x.line === +line));
    return xs.length ? xs.reduce((a, x) => a + x.pOver, 0) / xs.length : null;
  }

  const api = { describe, estimate, market, pct, pctNum, num, dec1, tone, median, SMALL };
  if (typeof window !== 'undefined') window.flRead = Object.assign(window.flRead || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})();
