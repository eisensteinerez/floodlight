/* flchart.js: Floodlight's chart engine (Dec 12 2026 redesign, raised to the Dec 13 brief, Part 6). One file, no
   dependencies, a classic script that sets window.flChart. Loaded by the site (boot bundle, after kit.js) and by lab.html.
   Styles in flchart.css, colours from the fl-* tokens in tokens.css (no colour is written here).

   flChart.mini(values, opts) → SVG string. The compact game-history graph for rows (Home, Prop Board, lists): one bar
   per real game, oldest first, each as tall as its real value, with the main chart's look (three-stop outcome
   gradients, rounded tops, flat baseline, dashed threshold, dashed DNP stub).
     values: numbers, oldest first; null = did not play (an outlined stub, never a zero)
     opts:   { line, side: 'over'|'under', w: 120, h: 32, label: 'Rebounds' }
   A value equal to the line is a push (neutral). With no line, bars are neutral.

   flChart.create(el, opts) → the main interactive bar chart (DOM + CSS, no canvas). Contract in docs/redesign-v2.md.
     opts.games    oldest first: [{ id, date, opp, oppAbbr, home, res, score, min, v (null = DNP), extra: [{k,l,v}], logo,
                   team (the player's team that game: a change draws a "traded" divider), live (in progress: drawn
                   hatched, not counted), status ('postponed' | 'suspended' | 'canceled': a called-off game, drawn as a
                   placeholder), reason (why a game was missed, shown in the tooltip) }]
     opts.line     number or null; opts.side 'over'|'under'; opts.step snap increment (0.5); opts.lineReset the line
                   to go back to (R key, double-click on the tag, api.reset())
     opts.label    'Rebounds'; opts.player 'Desmond Bane'; opts.team 'ORL' (tooltip reads "ORL @ DET")
     opts.variant  'main' | 'secondary'; opts.height fixed height in px (optional; by default it follows the width)
     opts.decimals the stat's decimals (optional; by default one rule for the sample, see fmtValue below)
     opts.notation 'innings': values are innings pitched (6.333…) shown in thirds (6.1)
     opts.foot     false: no note row under the chart (small embedded charts)
     opts.yAxis    false: no y figures and no axis gutter (the gridlines stay; Round v4 player workspace)
     opts.rightW   [wide, narrow] px kept right of the plot for the line's tag (default [60, 50])
     opts.hFor     (width, secondary) → height in px, when the height should follow the width differently
     opts.oppFirst the opponent row above the date row under each bar ("WSH" over "11/23", the prototype's order)
     opts.grip     false: the line's tag shows only its figure (still draggable, ns-resize cursor)
     opts.inside   (secondary) each value sits inside the top of its bar, and the plot has no top gutter
     opts.avgLine  false (secondary): no average line or tag
     opts.yMax     the smallest top the y scale may have (Compare passes one value to every chart of a stat, so they
                   share one scale); the games and the line can still raise it
     opts.onLine(line)   while the threshold is dragged or keyed (already snapped)
     opts.onPick(game,i) click / Enter on a bar (second tap on touch)
     opts.onHover(i|null) the hovered game changed by the person (for syncing another chart)
     → { update(partial), highlight(i|null), reset(), destroy(), el, line, summary() }
   flChart.link(a, b)            hover and horizontal scroll of two charts follow each other (main + secondary)
   flChart.summary(games, line, side) → { n, hit, miss, push, dnp, live, pct, avg, median } — the one count every page
     shows, so a summary always agrees with the bars: DNP, called-off and live games excluded, a value equal to the line is
     a push and is left out of the hit rate (pct = hit / (hit + miss)).
   flChart.withMissed(played, missed, { latest }) → the games to draw for a window: the window's games played (oldest
     first, e.g. the last 10 played) plus the games missed between them (and after the last one when latest is true),
     from /api/lab/player's "missed" list. "L10" always means ten games played; missed games are drawn beside them as
     DNP placeholders and are never counted (docs: the DNP rule in docs/redesign-v2.md and this header).
   Number formatting, one rule for every page:
     flChart.decimals(values) the decimals a stat's sample needs: 0 when every value is whole, else 1 (2 for small
       figures under 10 that need them). flChart.fmtValue(v, dp) a value with exactly dp decimals (3 → "3.0" beside 3.8).
     flChart.avg(v) an average, always one decimal ("3.0", never "3"). flChart.innings(v) innings in thirds ("6.1").
   flChart.snap(v, step), flChart.scale(values, line, ticks, plotH), flChart.num(v): small pure helpers (tested). */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = v => v == null ? '–' : Number.isInteger(v) ? String(v) : (+v.toFixed(1)).toString();
  const outcome = (v, line, side) => v == null ? 'dnp' : line == null ? 'neutral' : v === line ? 'push' : (side === 'under' ? v < line : v > line) ? 'hit' : 'miss';
  let uid = 0;

  function mini(values, o = {}) {
    const vals = (values || []).slice(-20), n = vals.length, W = o.w || 120, H = o.h || 32, line = o.line == null ? null : +o.line, side = o.side === 'under' ? 'under' : 'over';
    if (!n) return '';
    const real = vals.filter(v => v != null), lo = Math.min(0, ...real), hi = Math.max(1, ...real, line == null ? 0 : line * 1.15);
    const pad = 1, fit = W / n, gap = fit >= 10 ? Math.min(3, fit * .2) : Math.max(1, fit * .16), bw = Math.max(2, (W - gap * (n - 1)) / n);
    const y = v => H - pad - (v - lo) / (hi - lo) * (H - pad * 2), y0 = y(0), r = Math.min(3, bw * .3);
    const id = 'flm' + (++uid), cls = vals.map(v => outcome(v, line, side));
    // one gradient per outcome, per bar (objectBoundingBox): the main chart's three stops, read from the tokens in CSS
    const defs = ['hit', 'miss', 'push', 'neutral'].map(k => `<linearGradient id="${id}-${k}" x1="0" y1="0" x2="0" y2="1"><stop class="flm-s flm-${k} t" offset="0"/><stop class="flm-s flm-${k} m" offset=".45"/><stop class="flm-s flm-${k} b" offset="1"/></linearGradient>`).join('');
    const bars = vals.map((v, i) => {
      const x = (i * (bw + gap)).toFixed(2), k = cls[i];
      if (v == null) return `<rect class="flm-dnp" x="${(+x + .5).toFixed(2)}" y="${(y0 - 7).toFixed(2)}" width="${Math.max(1, bw - 1).toFixed(2)}" height="6.5" rx="${Math.min(2, r)}"/>`;
      const top = Math.min(y(v), y0 - (v === 0 ? 1.5 : 2)), h = Math.max(1.5, Math.abs(y0 - y(v)));
      return v < 0 ? `<rect class="flm-${k}" fill="url(#${id}-${k})" x="${x}" y="${y0.toFixed(2)}" width="${bw.toFixed(2)}" height="${h.toFixed(2)}" rx="${r}"/>`
        : `<path class="flm-${k}" fill="url(#${id}-${k})" d="${roundTop(+x, top, bw, y0 - top, r)}"/>`;
    }).join('');
    const ln = line == null ? '' : `<line class="flm-line" x1="0" x2="${W}" y1="${y(line).toFixed(2)}" y2="${y(line).toFixed(2)}"/>`;
    const hit = cls.filter(c => c === 'hit').length, dec = cls.filter(c => c === 'hit' || c === 'miss').length, dnp = cls.filter(c => c === 'dnp').length;
    const dp = decimals(real), say = o.aria || `${o.label ? o.label + ', ' : ''}last ${real.length} games: ${real.map(v => fmtValue(v, dp)).join(', ')}${line != null ? `. ${side === 'under' ? 'Under' : 'Over'} ${num(line)} in ${hit} of ${dec}` : ''}${dnp ? `, ${dnp} not played` : ''}.`;
    return `<svg class="flm" id="${id}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(say)}" preserveAspectRatio="none"><defs>${defs}</defs>${bars}${ln}</svg>`;
  }
  // a bar with rounded top corners and a flat bottom
  function roundTop(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h)); const b = y + h;
    return `M${x.toFixed(2)},${b.toFixed(2)}V${(y + r).toFixed(2)}Q${x.toFixed(2)},${y.toFixed(2)} ${(x + r).toFixed(2)},${y.toFixed(2)}H${(x + w - r).toFixed(2)}Q${(x + w).toFixed(2)},${y.toFixed(2)} ${(x + w).toFixed(2)},${(y + r).toFixed(2)}V${b.toFixed(2)}Z`;
  }

  /* ---------------- pure helpers (no DOM; tested in tests/redesign/chart_unit.test.js) ---------------- */
  const MINUS = '−';
  // a game's value: a finite number, or null for did-not-play / missing (never turned into a zero)
  const val = v => (v == null || v === '' || typeof v === 'boolean' || !isFinite(+v)) ? null : +v;
  const lineOf = l => (l == null || l === '' || !isFinite(+l)) ? null : +l;
  const sideOf = s => s === 'under' ? 'under' : 'over';
  // a figure for display: integers as they are, small decimals to 2 places, larger to 1, a true minus sign
  function num(v) {
    if (v == null || !isFinite(v)) return '–';
    const a = Math.abs(v), s = Number.isInteger(a) ? String(a) : String(+a.toFixed(a < 10 ? 2 : 1));
    return (v < 0 && s !== '0' ? MINUS : '') + s;
  }
  // One decimal rule per stat, for every page: whole-number stats stay whole; a stat with decimals shows every value
  // with the same number of them (3.0 beside 3.8, never 3 beside 3.8): one decimal, two for small figures that need it.
  function decimals(values) {
    let d = 0, big = false;
    for (const x of values || []) {
      const v = val(x && typeof x === 'object' ? x.v : x); if (v == null) continue;
      if (Math.abs(v) >= 10) big = true;
      const t = String(+Math.abs(v).toFixed(2)), i = t.indexOf('.');
      if (i >= 0) d = Math.max(d, t.length - i - 1);
    }
    return Math.min(d, big ? 1 : 2);
  }
  function fmtValue(v, dp) {
    if (v == null || !isFinite(v)) return '–';
    const t = Math.abs(v).toFixed(Math.max(0, Math.min(3, dp | 0)));
    return (v < 0 && +t !== 0 ? MINUS : '') + t;
  }
  // an average or a rate per game: always one decimal
  const avg = v => v == null || !isFinite(v) ? '–' : fmtValue(Math.round(v * 10) / 10, 1);
  // innings pitched in baseball's thirds: 6.333… → "6.1", 6.667 → "6.2", 7 → "7.0"
  function innings(v) {
    if (v == null || !isFinite(v)) return '–';
    const outs = Math.round(Math.abs(v) * 3);
    return (v < 0 && outs ? MINUS : '') + Math.floor(outs / 3) + '.' + (outs % 3);
  }
  const signed = (d, dp) => d === 0 ? '0' : (d > 0 ? '+' : MINUS) + (dp == null ? num(Math.abs(d)) : fmtValue(Math.abs(d), dp));
  const round = (v, p = 1e6) => Math.round(v * p) / p;
  function snap(v, step) { const s = +step > 0 ? +step : 0.5; return round(Math.round(round(v / s, 1e9)) * s) }

  const calledOff = g => !!g && /^(postponed|suspended|canceled|cancelled|forfeit)$/i.test(g.status || '');
  function summary(games, line, side) {
    const L = lineOf(line), sd = sideOf(side), real = [];
    let hit = 0, miss = 0, push = 0, dnp = 0, live = 0;
    for (const g of games || []) {
      const obj = g != null && typeof g === 'object', v = val(obj ? g.v : g);
      if (v == null || (obj && calledOff(g))) { dnp++; continue }
      if (obj && g.live) { live++; continue }   // a game still being played is not a result yet
      real.push(v);
      const oc = outcome(v, L, sd);
      if (oc === 'hit') hit++; else if (oc === 'miss') miss++; else if (oc === 'push') push++;
    }
    const n = real.length, s = real.slice().sort((a, b) => a - b);
    return { n, hit, miss, push, dnp, live, pct: L != null && hit + miss ? hit / (hit + miss) : null,
      avg: n ? real.reduce((a, b) => a + b, 0) / n : null, median: n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null, line: L, side: sd };
  }

  // the window's games played plus the games missed in that stretch, oldest first (see the header for the rule)
  function withMissed(played, missed, o = {}) {
    const P = (played || []).filter(Boolean); if (!P.length || !missed || !missed.length) return P;
    const t = g => { const d = pdate(g.date); return d ? +d : NaN }, a = t(P[0]), z = t(P[P.length - 1]), seen = new Set(P.map(g => String(g.id)));
    const extra = missed.filter(m => m && !seen.has(String(m.id)) && t(m) > a && (t(m) < z || o.latest)).map(m => ({ ...m, v: null }));
    return extra.length ? P.concat(extra).sort((p, q) => t(p) - t(q)) : P;
  }

  function niceStep(span, target, integer) {
    const raw = span / Math.max(1, target), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    const steps = integer && p >= 1 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
    return round((steps.find(s => m <= s + 1e-9) || 10) * p);
  }
  // the y scale: starts at 0 (or a nice step below the lowest negative), a nice maximum at or above max(values, line),
  // never with the line sitting on the top edge; about `ticks` gridlines. plotH lets negatives keep room for labels.
  function scale(values, line, ticks = 4, plotH = 280) {
    const real = (values || []).map(val).filter(v => v != null), L = lineOf(line);
    let max = Math.max(0, ...real, L == null ? 0 : L), min = Math.min(0, ...real, L == null ? 0 : L);
    if (max === min) max = min + (L == null && !real.length ? 4 : 1);
    const integer = real.every(Number.isInteger) && (L == null || Number.isInteger(L * 2));
    const step = integer ? Math.max(1, niceStep(max - min, ticks, true)) : niceStep(max - min, ticks, false);   // whole-number stats get whole-number ticks
    let hi = round(Math.ceil(round(max / step, 1e9)) * step), lo = min < 0 ? round(Math.floor(round(min / step, 1e9)) * step) : 0;
    if (L != null && hi - L < step * 0.2) hi = round(hi + step);
    if (min < 0 && (min - lo) / (hi - lo) * plotH < 22) lo = round(min - 22 / Math.max(40, plotH - 22) * (hi - min), 1e4);   // room under the lowest bar for its label
    const t = []; for (let v = round(Math.ceil(round(lo / step, 1e9)) * step); v <= hi + 1e-9; v = round(v + step)) t.push(v);
    return { lo, hi, step, ticks: t };
  }

  const MON = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }) : null;
  const LONG = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : null;
  // "2026-12-11T00:00:00" and "2026-12-11" are calendar dates (local), not UTC instants
  function pdate(s) {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00(?::00(?:\.0+)?)?)?$/.exec(String(s));
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(s); return isNaN(d) ? null : d;
  }
  const dShort = s => { const d = pdate(s); return d && MON ? MON.format(d) : '' };
  const dLong = s => { const d = pdate(s); if (!d || !LONG) return ''; const t = LONG.format(d); return d.getFullYear() === new Date().getFullYear() ? t.replace(/, \d{4}$/, '') : t };
  const mark = g => g.home === false ? '@' : g.home === true ? 'vs' : '';
  const abbr = g => g.oppAbbr || String(g.opp || '').slice(0, 3).toUpperCase();
  const reduced = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.getAttribute('data-motion') === 'reduce';
  const GRIP = '<svg viewBox="0 0 8 12" aria-hidden="true"><path d="M1 4.5 4 1.5l3 3M1 7.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const dNum = s => { const d = pdate(s); return d ? `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}` : '' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let MC = null;   // one canvas for measuring label widths
  const textW = (t, font) => { MC = MC || document.createElement('canvas').getContext('2d'); MC.font = font; return MC.measureText(t).width };
  // what a placeholder bar says: a called-off game, an injury absence, or a plain did-not-play
  const absent = g => /^postponed$/i.test(g.status || '') ? 'PPD' : /^suspended$/i.test(g.status || '') ? 'SUSP' : /^(canceled|cancelled)$/i.test(g.status || '') ? 'CXL'
    : /(^|\b)(out|injur|injured reserve|\bir\b|day-to-day)/i.test(g.reason || '') ? 'OUT' : 'DNP';
  const absentWords = { PPD: 'Postponed', SUSP: 'Suspended', CXL: 'Canceled', OUT: 'Out (injury)', DNP: 'Did not play' };
  const mmss = m => { if (m == null || !isFinite(m)) return ''; const s = Math.round(m * 60); return s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s / 60) };

  /* ---------------- the interactive chart ---------------- */
  function create(el, opts) {
    if (!el) throw new Error('flChart.create needs an element');
    const o = Object.assign({ games: [], line: null, side: 'over', step: 0.5, label: '', player: '', variant: 'main' }, opts || {});
    const sec = o.variant === 'secondary', id = 'flc' + (++uid);
    if (o.lineReset == null) o.lineReset = lineOf(o.line);
    const root = document.createElement('div');
    root.className = 'flc ' + (sec ? 'flc--sec' : 'flc--main') + (o.oppFirst ? ' flc--oppfirst' : '') + (o.inside ? ' flc--inside' : '') + (o.grip === false ? ' flc--nogrip' : '');
    root.innerHTML = `<div class="flc-y" aria-hidden="true"></div><div class="flc-stage" aria-hidden="true"><div class="flc-zero"></div></div>`
      + `<div class="flc-sc"><div class="flc-plot" role="group" tabindex="0" aria-roledescription="chart"></div></div>`
      + `<div class="flc-ln" hidden>${sec ? '' : '<div class="flc-ln-hit" aria-hidden="true"></div>'}<i class="flc-ln-l" aria-hidden="true"></i>`
      + `<div class="flc-tag" ${sec ? 'aria-hidden="true"' : 'role="slider" tabindex="0" aria-orientation="vertical" aria-keyshortcuts="R"'}><span class="flc-tag-v"></span>${sec || o.grip === false ? '' : GRIP}</div></div>`
      + `<div class="flc-avg" hidden aria-hidden="true"><i class="flc-avg-l"></i><span class="flc-avg-t"></span></div>`
      + `<p class="flc-foot" aria-hidden="true"></p>`
      + `<div class="flc-tip" hidden></div><i class="flc-tip-o" aria-hidden="true"></i><div class="flc-empty" hidden></div>`
      + `<p class="flc-sr" role="status" aria-live="polite"></p><div class="flc-sr"><table id="${id}-t"></table></div>`;
    const $ = s => root.querySelector(s);
    const Y = $('.flc-y'), stage = $('.flc-stage'), zero = $('.flc-zero'), sc = $('.flc-sc'), plot = $('.flc-plot'), ln = $('.flc-ln'), foot = $('.flc-foot'),
      lnHit = $('.flc-ln-hit'), avgEl = $('.flc-avg'), tag = $('.flc-tag'), tagV = $('.flc-tag-v'), tip = $('.flc-tip'), probe = $('.flc-tip-o'), empty = $('.flc-empty'), live = $('p.flc-sr'), table = $('table');
    const S = { g: [], cols: new Map(), ticks: new Map(), divs: [], hl: null, tipOn: false, w: 0, G: null, sc: null, first: true, drag: null, raf: 0, dp: 0,
      ptr: 'mouse', tagW: 0, tagH: 26, avg: null, avgW: 0, avgH: 20, avgPush: 0, obs: null, subs: { hover: [], scroll: [] }, quiet: false, timers: new Set(), dead: false };
    el.appendChild(root);

    const norm = gs => { const seen = new Set(); return (gs || []).map((g, i) => { let k = g && g.id != null ? String(g.id) : `${g && g.date || ''}|${i}`; if (seen.has(k)) k += '#' + i; seen.add(k); return { ...g, v: calledOff(g) ? null : val(g && g.v), _k: k } }) };
    const later = (fn, ms) => { const t = setTimeout(() => { S.timers.delete(t); if (!S.dead) fn() }, ms); S.timers.add(t); return t };
    const L = () => sec ? (o.avgLine === false ? null : avgOf()) : lineOf(o.line);
    // a value as the chart writes it: opts.fmt (e.g. Yes/No), innings in thirds, or the sample's one decimal rule
    const vtxt = (v, g) => v == null ? (g ? absent(g) : 'DNP') : o.fmt ? String(o.fmt(v)) : o.notation === 'innings' ? innings(v) : fmtValue(v, S.dp);
    const sideW = () => (o.sideWords || {})[sideOf(o.side)] || (sideOf(o.side) === 'under' ? 'Under' : 'Over');
    const fixedLine = () => sec || !!o.lineFixed;
    const lineWords = l => o.lineFixed ? sideW() : `${sideW()} ${num(l)}`;
    const avgOf = () => { const s = summary(S.g); return s.avg == null ? null : round(s.avg, 100) };
    const counted = g => g.v != null && !g.live && !calledOff(g);
    const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

    // how the labels under the bars fit (one row each, never staggered): the opponent on every bar, as "@BOS" when
    // every marked code ("@BOS") fits its slot, else the bare code with the "@" on its own small row above it (F1, QA:
    // no squeezed letters, no unexplained dot). Codes are always 12 px at full width; samples too dense for a code per
    // bar (L20 and longer on a phone) show every k-th, all on hover or tap. The date row is thinned to
    // every k-th bar (every other on a phone); the newest game always keeps both.
    function xFit(slot) {
      const cs = getComputedStyle(root), F = `500 12px ${cs.fontFamily}`, FD = `400 12px ${cs.getPropertyValue('--font-mono') || 'monospace'}`, cap = slot + .5;   // glyph side bearings keep neighbours apart
      const g = S.g.length ? S.g : [{}];
      const wMark = Math.max(...g.map(x => textW((x.home === false ? '@' : '') + abbr(x), F))), wBare = Math.max(...g.map(x => textW(abbr(x), F)));
      const wd = Math.max(...g.map(x => textW(dNum(x.date) || '00/00', FD)));
      let mode = 'mark', every = 1;
      if (wMark > cap) { if (wBare <= cap) mode = 'stack'; else { mode = 'thin'; every = Math.ceil((wBare + 6) / slot) } }
      const away = g.some(x => x.home === false);
      return { mode, at: mode !== 'mark' && away, oppEvery: every, dateEvery: Math.max(1, Math.ceil((wd + 8) / slot)) };
    }

    function geometry() {
      const w = Math.max(200, S.w || 600), n = S.g.length, narrow = w < 480, touch = narrow || coarse();
      // phones, up to 15 games: every bar carries its value and the line has its tag, so the y axis steps aside (the
      // gridlines stay) and its width goes to the bars and their labels. The rule reads only the width and the game
      // count, so a main chart and its secondary chart (same games, same width) keep their columns aligned.
      const off = o.yAxis === false, noY = off || (narrow && n > 0 && n <= 15 && o.yAxis !== true);
      const RW = Array.isArray(o.rightW) ? o.rightW : null;
      const yW = off ? 0 : noY ? 6 : narrow ? 30 : 40, rW = RW ? +RW[narrow ? 1 : 0] : narrow ? 50 : 60;
      const H = +o.height || (typeof o.hFor === 'function' && +o.hFor(w, sec)) || (sec ? (w >= 640 ? 140 : 120) : w >= 900 ? 410 : w >= 640 ? 380 : 344);
      const plotW = Math.max(60, w - yW - rW), fit = plotW / Math.max(1, n);
      // L10 on a desktop: 6-10 px gaps (84-90 % of the slot is bar); phones 3-5 px; very dense samples 2-4 px
      const gapOf = f => f >= 46 ? clamp(f * .12, 6, 10) : f >= 24 ? clamp(f * .13, 3, 5) : clamp(f * .15, 2, 4);
      let gap = gapOf(fit), bw = fit - gap, scroll = false;
      const minBar = +o.minBar || (touch ? 14 : 12);
      if (bw < minBar && n > 12) { scroll = true; bw = touch ? 18 : 14; gap = touch ? 4 : 3 }   // L50 / season: compact bars, the plot scrolls, the axis stays
      else if (bw < 3) { bw = 3; gap = Math.max(1, fit - 3) }
      const maxBar = +o.maxBar || (n <= 6 ? 72 : 96);
      if (bw > maxBar) { bw = maxBar; gap = Math.min(fit - bw, Math.max(gap, bw * .3)) }   // L5: capped, a third of a bar between, the group centred
      const slot = bw + gap, contentW = scroll ? n * slot + 16 : plotW, gx = scroll ? 8 : (plotW - n * slot) / 2;
      const T = sec ? (o.inside ? 2 : 22) : 30, xl = sec ? !!o.xLabels : o.xLabels !== false;
      const X = xl ? xFit(slot) : { mode: 'mark', oppEvery: 1, dateEvery: 1 };
      const logos = xl && slot >= 30 && S.g.some(g => g.logo);
      const B = xl ? (logos ? 22 : 0) + 34 + 4 + (X.at ? 16 : 0) + (o.oppFirst ? 6 : 0) : o.inside ? 0 : 6;
      const odd = S.g.some(g => g.v == null || g.live || (g.team && g.team !== S.g[0].team));   // notes that can run to two lines on a phone
      const F = !sec && o.foot !== false && o.line != null ? (narrow && odd ? 34 : 20) : 0;
      const fs = o.inside ? 12 : bw >= 44 ? 15 : bw >= 26 ? 13 : 12;
      const r = bw >= 36 ? clamp(bw * .13, 7, 10) : clamp(bw * .3, Math.min(4, bw / 2.5), 6);   // 7-10 px on big bars, 4-6 on small
      return { w, H, yW, rW, noY, plotW, slot, bw, gap, gx, scroll, contentW, T, B, F, xl, logos, X, plotH: H - T - B - F, r, fs, LH: fs + 3 };
    }
    // the values the y scale must hold: the games, and opts.yMax when given (Compare: every chart of one stat shares one top)
    function scaleVals() { const vs = S.g.map(g => g.v), m = lineOf(o.yMax); return m != null && m > 0 ? vs.concat(m) : vs }
    const tickTxt = t => o.notation === 'innings' && !Number.isInteger(t) ? innings(t) : num(t);
    const yOf = (v, G = S.G, s = S.sc) => G.T + (s.hi - v) / (s.hi - s.lo) * G.plotH;
    const vOf = py => S.sc.hi - (py - S.G.T) / S.G.plotH * (S.sc.hi - S.sc.lo);

    // bar geometry for one game: top and height in chart pixels, and its label's unnudged top (6-9 px above the bar)
    function barGeo(g) {
      const G = S.G, y0 = yOf(0), v = g.v, up = h => y0 - h - G.LH - 3;
      if (v == null) { const h = Math.round(Math.min(44, Math.max(24, G.plotH * .16))); return { top: y0 - h, h, lt: up(h), neg: false } }
      if (v < 0) { const h = Math.max(3, yOf(v) - y0); return { top: y0, h, lt: y0 + h + 3, neg: true } }
      const h = Math.max(3, y0 - yOf(v)); return { top: y0 - h, h, lt: up(h), neg: false };
    }
    // keep a value label off the threshold line and the average line (lift it above them, or drop it below for
    // negatives), and off either tag where a tag reaches into the plot (wide figures, the "Avg" tags)
    function obstacles(ly) {
      const G = S.G, ay = S.avg == null ? null : yOf(S.avg), tags = [];
      if (ly != null) tags.push({ y: ly, half: S.tagH / 2 + 3, reach: S.tagW - G.rW + 4 });
      if (ay != null) tags.push({ y: ay + S.avgPush, half: S.avgH / 2 + 3, reach: S.avgW - G.rW + 4 });
      S.obs = { lines: [ly, ay].filter(y => y != null), tags: tags.filter(t => t.reach > 0 && !G.scroll) };
    }
    function labelTop(c) {
      const O = S.obs, G = S.G, neg = c.geo.neg, LH = G.LH; let t = c.geo.lt;
      if (O) {
        const nearTag = G.gx + (c.i + 1) * G.slot + 10;
        for (let k = 0; k < 4; k++) {
          const t0 = t;
          for (const y of O.lines) if (y > t - 3 && y < t + LH + 3) t = neg ? y + 4 : y - LH - 4;
          for (const g of O.tags) if (nearTag > G.plotW - g.reach && t < g.y + g.half && t + LH > g.y - g.half) t = neg ? g.y + g.half : g.y - g.half - LH;
          if (t === t0) break;
        }
      }
      return Math.max(0, Math.min(t, G.T + G.plotH - LH));   // never clipped at the top, never under the axis labels
    }
    const ocOf = g => g.v == null ? 'dnp' : g.live ? 'live' : sec ? 'neutral' : outcome(g.v, L(), sideOf(o.side));

    function makeCol(g) {
      const c = document.createElement('div');
      c.className = 'flc-c'; c.setAttribute('aria-hidden', 'true');   // the hidden table and the live region speak for the bars
      c.innerHTML = '<i class="flc-hb"></i><div class="flc-b"><i class="flc-f flc-f--hit"></i><i class="flc-f flc-f--miss"></i><i class="flc-f flc-f--push"></i><i class="flc-f flc-f--neu"></i></div><span class="flc-v"></span><div class="flc-x"></div>';
      plot.appendChild(c);
      return { el: c, bar: c.children[1], v: c.children[2], x: c.children[3], k: g._k, xk: '', geo: null };
    }
    function xHTML(g, G, i, n) {
      const fromEnd = n - 1 - i, X = G.X, showO = fromEnd % X.oppEvery === 0, showD = fromEnd % X.dateEvery === 0;
      const away = g.home === false, marked = away && X.mode === 'mark';
      const code = abbr(g), opp = `${marked ? '<small>@</small>' : ''}${esc(code)}`;
      const at = X.at ? `<span class="flc-x-at${showO ? '' : ' is-off'}">${away ? '@' : ''}</span>` : '';
      const d = g.live ? 'Live' : dNum(g.date);
      const logo = G.logos ? `<span class="flc-x-l">${g.logo ? `<img src="${esc(g.logo)}" alt="" width="18" height="18" loading="lazy" decoding="async">` : ''}</span>` : '';
      return { k: `${G.logos}|${X.mode}|${X.at}|${g.logo}|${opp}|${showO}|${showD}|${d}`,
        html: `${logo}<span class="flc-x-d${showD ? '' : ' is-off'}${g.live ? ' is-live' : ''}">${esc(d)}</span>${at}<span class="flc-x-o${showO ? '' : ' is-off'}">${opp}</span>` };
    }
    function paintCol(c, g, i) {
      const G = S.G, oc = ocOf(g), txt = vtxt(g.v, g);
      c.oc = oc; c.lw = txt.length * G.fs * 0.62;
      c.lt = o.inside && !c.geo.neg && g.v != null ? Math.min(c.geo.top + 4, yOf(0) - G.LH - 1) : labelTop(c);
      const kind = g.v == null ? ` is-a-${absent(g).toLowerCase()}` : '';
      c.el.className = `flc-c is-${oc}${kind}${g.v === 0 ? ' is-zero' : ''}${c.geo.neg ? ' is-neg' : ''}${c.hide ? ' no-v' : ''}${S.hl === i ? ' is-hl' : ''}${c.out ? ' is-out' : ''}${c.el.classList.contains('x-mute') ? ' x-mute' : ''}`;
      if (c.v.textContent !== txt) c.v.textContent = txt;
      c.v.style.transform = `translate3d(0,${c.lt.toFixed(1)}px,0)`;
    }
    // value labels never overlap: from the newest game back, a label that would touch the last one shown (side by
    // side and at the same height) is hidden and shows on hover instead
    function declutter() {
      let p = null; const G = S.G, slot = G.slot;
      for (let i = S.g.length - 1; i >= 0; i--) {
        const c = colAt(i); if (!c) continue;
        const clash = p && (p.i - i) * slot < (c.lw + p.lw) / 2 + 3 && Math.abs(c.lt - p.lt) < G.LH - 1;
        const hide = !!clash || c.lw > (o.inside ? G.bw + 2 : slot + G.gap * 2);
        if (hide !== !!c.hide) { c.hide = hide; c.el.classList.toggle('no-v', hide) }
        if (!hide) p = { i, lw: c.lw, lt: c.lt };
      }
    }
    function placeCol(c, g, i) {
      const G = S.G; c.geo = barGeo(g); c.i = i; c.g = g; c.el.dataset.i = i;
      c.el.style.transform = `translate3d(${(G.gx + i * G.slot).toFixed(2)}px,0,0)`;
      c.el.style.width = G.slot.toFixed(2) + 'px';
      const b = c.bar.style; b.left = (G.gap / 2).toFixed(2) + 'px'; b.width = G.bw.toFixed(2) + 'px';
      b.height = c.geo.h.toFixed(1) + 'px'; b.transform = `translate3d(0,${c.geo.top.toFixed(1)}px,0)`;
      c.v.style.fontSize = G.fs + 'px'; c.v.style.lineHeight = G.LH + 'px'; c.v.style.height = G.LH + 'px';
      if (G.xl) { const x = xHTML(g, G, i, S.g.length); if (x.k !== c.xk) { c.xk = x.k; c.x.innerHTML = x.html; c.x.querySelectorAll('img').forEach(im => im.addEventListener('error', () => im.remove(), { once: true })) } }
      else if (c.xk) { c.xk = ''; c.x.innerHTML = '' }
      paintCol(c, g, i);
    }

    function layoutTicks(prevSc) {
      const G = S.G, s = S.sc, keep = new Set();
      for (const t of s.ticks) {
        const k = String(t); keep.add(k); let tk = S.ticks.get(k);
        if (!tk) {
          tk = { gl: document.createElement('i'), lb: document.createElement('span') };
          tk.gl.className = 'flc-gl'; tk.lb.className = 'flc-yt'; tk.lb.textContent = tickTxt(t);
          stage.insertBefore(tk.gl, zero); Y.appendChild(tk.lb); S.ticks.set(k, tk);
          if (prevSc && !S.quiet) { const y0 = yOf(t, G, prevSc); tk.gl.style.transform = `translate3d(0,${y0}px,0)`; tk.lb.style.transform = `translate3d(0,${y0 - 6}px,0)`; tk.gl.style.opacity = tk.lb.style.opacity = '0'; tk.gl.getBoundingClientRect() }
        }
        const y = yOf(t).toFixed(1);
        tk.gl.style.transform = `translate3d(0,${y}px,0)`; tk.lb.style.transform = `translate3d(0,${(y - 6).toFixed(1)}px,0)`; tk.gl.style.opacity = tk.lb.style.opacity = '';
        tk.gl.classList.toggle('is-0', t === 0);
      }
      for (const [k, tk] of S.ticks) if (!keep.has(k)) {
        S.ticks.delete(k); const y = yOf(+k);
        tk.gl.style.transform = `translate3d(0,${y}px,0)`; tk.lb.style.transform = `translate3d(0,${y - 6}px,0)`; tk.gl.style.opacity = tk.lb.style.opacity = '0';
        later(() => { tk.gl.remove(); tk.lb.remove() }, S.quiet || reduced() ? 0 : 260);
      }
      zero.style.transform = `translate3d(0,${yOf(0).toFixed(1)}px,0)`;
    }
    // a traded player: a dashed divider where the team changes, named in the note row
    function layoutDivs() {
      for (const d of S.divs) d.remove(); S.divs = [];
      const G = S.G; S.trades = [];
      for (let i = 1; i < S.g.length; i++) {
        const a = S.g[i - 1].team, b = S.g[i].team;
        if (!a || !b || a === b) continue;
        const d = document.createElement('i'); d.className = 'flc-div'; d.style.transform = `translate3d(${(G.gx + i * G.slot).toFixed(2)}px,0,0)`;
        d.style.top = (G.T - 6) + 'px'; d.style.height = (G.plotH + 6) + 'px';
        plot.appendChild(d); S.divs.push(d); S.trades.push({ i, a, b, date: S.g[i].date });
      }
    }

    function layout() {
      if (S.dead) return;
      const prevSc = S.sc, n = S.g.length;
      root.classList.toggle('is-empty', !n); empty.hidden = !!n;
      if (!n) { empty.textContent = o.empty || 'No games in this sample yet'; hideTip(); }
      S.dp = o.decimals != null ? +o.decimals : decimals(S.g.filter(g => !g.live));
      const G = S.G = geometry(), ly0 = L();
      S.sc = scale(scaleVals(), ly0, sec ? 2 : (G.plotH < 200 ? 3 : 4), G.plotH);
      const st = root.style;
      if (root.classList.contains('is-narrow') !== G.w < 480) { root.classList.toggle('is-narrow', G.w < 480); S.tagW = 0 }
      st.height = G.H + 'px'; st.setProperty('--flc-yw', G.yW + 'px'); st.setProperty('--flc-rw', G.rW + 'px'); st.setProperty('--flc-t', G.T + 'px');
      st.setProperty('--flc-xt', (G.T + G.plotH + 8) + 'px'); st.setProperty('--flc-r', G.r.toFixed(1) + 'px'); st.setProperty('--flc-f', G.F + 'px');
      sc.classList.toggle('is-scroll', G.scroll); plot.style.width = G.scroll ? G.contentW + 'px' : '';
      layoutTicks(prevSc);
      Y.hidden = o.yAxis === false || G.noY || (o.yAxis == null && !!o.fmt);   // a yes/no stat has no scale worth reading
      syncTag(); prepAvg();
      const ly = ly0 == null ? null : yOf(ly0), seen = new Set(), fresh = [];
      obstacles(ly);
      S.g.forEach((g, i) => {
        let c = S.cols.get(g._k);
        if (!c) { c = makeCol(g); S.cols.set(g._k, c); fresh.push([c, g, i]) }
        seen.add(g._k);
      });
      // new bars start flat on the baseline (and new labels hidden), then grow with everything else
      if (fresh.length && !S.quiet) {
        const y0 = yOf(0);
        for (const [c, g, i] of fresh) {
          placeCol(c, g, i); c.bar.style.height = '0px'; c.bar.style.transform = `translate3d(0,${y0}px,0)`; c.el.classList.add('is-new');
          if (S.first) { const d = Math.min(i * 18, 260) + 'ms'; c.bar.style.transitionDelay = d; c.v.style.transitionDelay = d }
        }
        plot.getBoundingClientRect();
      }
      S.g.forEach((g, i) => { const c = S.cols.get(g._k); c.el.classList.remove('is-new'); placeCol(c, g, i) });
      declutter(); layoutDivs();
      if (S.first && fresh.length) later(() => fresh.forEach(([c]) => { c.bar.style.transitionDelay = c.v.style.transitionDelay = '' }), 700);
      for (const [k, c] of S.cols) if (!seen.has(k)) {
        S.cols.delete(k); c.out = true; c.el.classList.add('is-out');
        c.bar.style.height = '0px'; c.bar.style.transform = `translate3d(0,${yOf(0)}px,0)`;
        later(() => c.el.remove(), S.quiet || reduced() ? 0 : 260);
      }
      if (S.hl != null && S.hl >= n) setHL(null);
      placeLine(); note();
      say();
      S.first = false;
    }

    // the note row under the chart: what the hit rate leaves out, and why (pushes, DNPs, a live game, a trade)
    function note() {
      if (!S.G.F) { foot.textContent = ''; foot.hidden = true; return }
      foot.hidden = false;
      const s = summary(S.g, L(), o.side), out = [], t = [];
      const called = S.g.filter(g => g.v == null && calledOff(g)).length, dnp = s.dnp - called;
      if (s.push) out.push(`${s.push} push${s.push > 1 ? 'es' : ''} (on the line)`);
      if (dnp) out.push(`${dnp} DNP`);
      if (called) out.push(`${called} called off`);
      if (s.live) out.push('the live game');
      if (out.length) t.push(`Not in the hit rate: ${out.join(', ')}`);
      for (const x of S.trades || []) t.push(`Dashed line: traded ${x.a} to ${x.b}`);
      const txt = t.join(' · ');
      if (foot.textContent !== txt) foot.textContent = txt;
    }

    // the tag's text first, so labels near it can be kept clear of its measured width
    function syncTag() {
      const l = L(); if (l == null) return;
      const t = sec ? `${o.avgLabel || 'Avg'} ${avg(l)}` : o.lineText != null ? String(o.lineText) : num(l);
      if (S.tagT !== t || !S.tagW) {
        S.tagT = t; if (sec) tagV.innerHTML = `<span>${esc(o.avgLabel || 'Avg')}</span> <span>${avg(l)}</span>`; else tagV.textContent = t;
        ln.hidden = false; S.tagW = tag.offsetWidth; S.tagH = tag.offsetHeight || 26;
      }
    }
    // opts.avg on the main chart: a quiet dashed average line with its own small tag, kept clear of the line's tag
    function prepAvg() {
      const s = !sec && o.avg && !o.fmt && S.g.length ? summary(S.g) : null;
      S.avg = s && s.avg != null ? round(s.avg, 10) : null;
      avgEl.hidden = S.avg == null; if (S.avg == null) return;
      const t = avgEl.lastChild, txt = `${o.avgLabel || 'Avg'} ${avg(S.avg)}`, l = L();
      if (t.textContent !== txt || !S.avgW) { t.textContent = txt; S.avgW = t.offsetWidth; S.avgH = t.offsetHeight || 20 }
      const d = l == null ? 99 : yOf(S.avg) - yOf(l);
      S.avgPush = Math.abs(d) < 28 ? (d >= 0 ? 28 - d : -28 - d) : 0;
    }
    function placeAvg() {
      if (S.avg == null) return;
      avgEl.style.transform = `translate3d(0,${yOf(S.avg).toFixed(1)}px,0)`;
      avgEl.lastChild.style.transform = `translate3d(0,calc(-50% + ${S.avgPush.toFixed(1)}px),0)`;
    }
    function placeLine() {
      const l = L();
      placeAvg();
      ln.hidden = l == null || !S.g.length;
      if (l == null) return;
      ln.style.transform = `translate3d(0,${yOf(l).toFixed(1)}px,0)`;
      if (!sec) {
        const s = summary(S.g, l, o.side), sd = sideW();
        tag.toggleAttribute('hidden', false);
        if (fixedLine()) { tag.removeAttribute('role'); tag.removeAttribute('tabindex'); tag.setAttribute('aria-hidden', 'true'); root.classList.add('is-fixed'); return }
        root.classList.remove('is-fixed'); tag.removeAttribute('aria-hidden'); tag.setAttribute('role', 'slider'); tag.tabIndex = 0;
        const rs = lineOf(o.lineReset);
        tag.setAttribute('aria-label', `${o.label ? o.label + ' line' : 'Line'}, drag or use the arrow keys${rs != null && rs !== l ? `; R resets it to ${num(rs)}` : ''}`);
        tag.setAttribute('aria-valuenow', String(l)); tag.setAttribute('aria-valuemin', String(Math.min(0, S.sc.lo))); tag.setAttribute('aria-valuemax', String(S.sc.hi));
        tag.setAttribute('aria-valuetext', `${sd} ${num(l)}: ${s.hit} of ${s.hit + s.miss} games${s.push ? `, ${s.push} on the line` : ''}`);
      }
    }

    // the cheap path while the line is dragged or keyed: recolour bars, nudge labels, move the line; no rescale
    function applyLine() {
      const l = L(), ly = l == null ? null : yOf(l);
      syncTag(); prepAvg(); obstacles(ly);
      for (const c of S.cols.values()) if (!c.out) paintCol(c, c.g, c.i);
      declutter();
      placeLine(); note();
      if (S.tipOn && S.hl != null) fillTip(S.hl);
      sayLabel();
    }

    function sayLabel() {
      const n = S.g.length, s = summary(S.g, L(), o.side), lab = o.label || 'Value', dec = s.hit + s.miss;
      let t = `${lab}, ${sec ? '' : 'last '}${n} game${n === 1 ? '' : 's'}`;
      if (s.dnp) t += `, ${s.dnp} not played`;
      if (s.live) t += ', 1 in progress';
      if (!sec && s.line != null && s.n) t += `. ${lineWords(s.line)} in ${s.hit} of ${dec}${s.push ? `, ${s.push} on the line (not counted)` : ''}`;
      if (s.n && !o.fmt) t += `. Average ${avg(s.avg)}, median ${o.notation === 'innings' ? innings(s.median) : num(s.median)}`;
      t += '. Arrow keys read each game.';
      plot.setAttribute('aria-label', t);
    }
    function say() {
      sayLabel();
      const l = L(), lab = o.label || 'Value', res = !sec && l != null;
      const rows = S.g.map(g => { const oc = ocOf(g); return `<tr><th scope="row">${esc(dShort(g.date) || '–')}</th><td>${esc([mark(g), g.opp || abbr(g)].filter(Boolean).join(' '))}</td><td>${g.v == null ? esc(absentWords[absent(g)]) : esc(vtxt(g.v)) + (g.live ? ' (in progress)' : '')}</td>${res ? `<td>${oc === 'hit' ? 'Hit' : oc === 'miss' ? 'Miss' : oc === 'push' ? 'Push, not counted' : 'Not counted'}</td>` : ''}</tr>` }).join('');
      table.innerHTML = `<caption>${esc(lab)} by game, oldest first${res ? `, line ${lineWords(l)}` : ''}</caption><thead><tr><th scope="col">Date</th><th scope="col">Opponent</th><th scope="col">${esc(lab)}</th>${res ? '<th scope="col">Result</th>' : ''}</tr></thead><tbody>${rows}</tbody>`;
    }

    /* ---- highlight and tooltip ---- */
    const colAt = i => { const g = S.g[i]; return g ? S.cols.get(g._k) : null };
    function emit(kind, v) { for (const f of S.subs[kind]) try { f(v) } catch (e) { setTimeout(() => { throw e }) } }
    function setHL(i, how = {}) {
      if (i != null && !S.g[i]) i = null;
      const prev = S.hl, tipWant = !!how.tip && i != null;
      if (prev === i && tipWant === S.tipOn) { if (tipWant) placeTip(i); return }
      S.hlEl?.classList.remove('is-hl');
      S.hl = i; S.hlEl = i == null ? null : colAt(i)?.el || null; root.classList.toggle('has-hl', i != null);
      S.hlEl?.classList.add('is-hl');
      muteX(i);
      if (tipWant) showTip(i); else hideTip();
      if (how.user && prev !== i) { if (o.onHover) try { o.onHover(i) } catch (e) { setTimeout(() => { throw e }) } emit('hover', i) }
    }
    // where x labels are thinned, the highlighted game shows its own; the neighbours it would overlap step aside
    function muteX(i) {
      for (const c of S.muted || []) c.el.classList.remove('x-mute');
      S.muted = [];
      const G = S.G; if (i == null || !G || !G.xl) return;
      const k = Math.max(G.X.oppEvery, G.X.dateEvery) - 1;
      for (let j = Math.max(0, i - k); j <= Math.min(S.g.length - 1, i + k); j++) if (j !== i) { const c = colAt(j); if (c) { c.el.classList.add('x-mute'); S.muted.push(c) } }
    }
    // the tooltip (fix round F1, QA): compact, about 200 x 170. Matchup; date and venue; the value against the line with
    // the difference; minutes and at most two other stats on one line; the final score. No repeated labels.
    function tipHTML(g) {
      const l = L(), oc = ocOf(g), m = mark(g), dpl = Math.max(S.dp, decimals([l]));
      const ha = g.home === true ? 'Home' : g.home === false ? 'Away' : '';
      const word = { hit: 'Hit', miss: 'Miss', push: 'Push', dnp: absentWords[absent(g)], live: 'Live' }[oc] || '';
      const who = o.team ? `${esc(o.team)} ${g.home === false ? '@' : 'vs'} ${esc(abbr(g))}` : `${m ? `${m} ` : ''}${esc(g.opp || abbr(g))}`;
      let vs = '';
      if (!sec && l != null && g.v != null && !o.lineFixed) vs = `<span class="flc-tip-d">${esc(signed(round(g.v - l), o.notation === 'innings' ? null : dpl))}</span> against ${esc(lineWords(l))}`;
      else if (sec && l != null && g.v != null) vs = `${esc(o.avgLabel || 'Avg')} ${esc(avg(l))}`;
      const bits = [];
      if (g.min != null && isFinite(g.min)) bits.push(`<span><b>${esc(mmss(+g.min))}</b> min</span>`);
      for (const x of (g.extra || []).filter(x => x && x.v != null && x.v !== '').slice(0, 2)) bits.push(`<span><b>${esc(typeof x.v === 'number' ? num(x.v) : x.v)}</b> ${esc(x.l || x.k)}</span>`);
      const res = g.res === 'W' || g.res === 'L' || g.res === 'D' ? `<b class="flc-tip-r is-${g.res}">${g.res}</b> ` : '';
      const why = g.v == null && g.reason ? g.reason : oc === 'push' ? 'On the line: not counted' : oc === 'dnp' ? 'Not counted in the hit rate' : oc === 'live' ? 'In progress: counted once final' : '';
      return `<p class="flc-tip-h">${g.logo ? `<img src="${esc(g.logo)}" alt="" width="18" height="18">` : ''}<b>${who}</b></p>`
        + `<p class="flc-tip-m"><span>${esc(dShort(g.date))}</span>${ha ? `<span>${ha}</span>` : ''}${g.comp && !/regular season/i.test(g.comp) ? `<span>${esc(g.comp)}</span>` : ''}</p>`
        + `<div class="flc-tip-v is-${oc}"><b>${esc(g.v == null ? '–' : vtxt(g.v))}</b><span class="flc-tip-u">${esc(o.unit || o.label || 'Value')}</span>${word && !sec ? `<em>${esc(word)}</em>` : ''}</div>`
        + (vs ? `<p class="flc-tip-vs">${vs}</p>` : '')
        + (bits.length ? `<p class="flc-tip-x">${bits.join('')}</p>` : '')
        + (g.score ? `<p class="flc-tip-s">${res}<span>${esc(String(g.score).replace(/-/g, '–'))}</span></p>` : '')
        + (why && !sec ? `<p class="flc-tip-n">${esc(why)}</p>` : '')
        + (S.ptr !== 'mouse' && o.onPick && !sec ? `<p class="flc-tip-k">${S.ptr === 'key' ? 'Enter: full game' : 'Tap again: full game'}</p>` : '');
    }
    function fillTip(i) { tip.innerHTML = tipHTML(S.g[i]); tip.querySelectorAll('img').forEach(im => im.addEventListener('error', () => im.remove(), { once: true })) }
    function showTip(i) {
      const was = S.tipOn; fillTip(i); tip.hidden = false; S.tipOn = true;
      if (!was) tip.classList.remove('is-on', 'is-glide');
      placeTip(i);
      if (!was) { tip.getBoundingClientRect(); tip.classList.add('is-on'); later(() => S.tipOn && tip.classList.add('is-glide'), 30) }
    }
    function hideTip() { if (!S.tipOn && tip.hidden) return; S.tipOn = false; tip.classList.remove('is-on', 'is-glide'); tip.hidden = true }
    // the tooltip is position: fixed (no overflow container clips it); placed in viewport pixels beside the bar, kept on
    // screen, corrected for an ancestor that makes itself the containing block (a transform or filter)
    function placeTip(i) {
      const c = colAt(i); if (!c) return;
      const br = c.bar.getBoundingClientRect(), vr = c.v.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      // flChart.viewport(): the part of the page the reader sees, when it is not this window's (the Lab inside the site
      // is a frame that does not scroll: lab.html says where its visible part is)
      let V = null; try { V = window.flChart.viewport?.() || null } catch (e) { V = null }
      const vw = document.documentElement.clientWidth || innerWidth, vt = V ? V.top : 0, vh = V ? V.top + V.height : innerHeight, m = 8, mt = vt + m;
      const cx = br.left + br.width / 2, top0 = Math.min(br.top, c.hide ? br.top : vr.top), pt = plot.getBoundingClientRect().top;
      // above the plot when there is room, so it never covers the next bars (F1, QA); else just above this bar's value,
      // offset to the side so its neighbours stay readable
      let x = cx - tw / 2, y = pt - th - 6;
      if (y < mt) { y = top0 - th - 10; x = cx + br.width / 2 + 6; if (x + tw > vw - m) x = cx - br.width / 2 - 6 - tw }
      if (y < mt) {                                    // no room above: beside the bar, else below it
        const right = br.right + 8, left = br.left - 8 - tw, yy = clamp(br.top, mt, vh - m - th);
        if (right + tw <= vw - m) { x = right; y = yy } else if (left >= m) { x = left; y = yy } else y = Math.min(br.bottom + 8, vh - m - th);
      }
      x = clamp(x, m, vw - m - tw); y = Math.max(mt, y);
      const z = probe.getBoundingClientRect();         // where (0,0) really lands: not the viewport corner under a transformed ancestor
      tip.style.transform = `translate3d(${Math.round(x - z.left)}px,${Math.round(y - z.top)}px,0)`;
    }
    const idxAt = cx => { const r = plot.getBoundingClientRect(), i = Math.floor((cx - r.left - S.G.gx) / S.G.slot); return i >= 0 && i < S.g.length ? i : null };
    function pick(i) { if (i == null || !o.onPick || !S.g[i]) return; try { o.onPick(S.g[i], i) } catch (e) { setTimeout(() => { throw e }) } }
    function sayGame(i) {
      const g = S.g[i]; if (!g) return; const l = L(), oc = ocOf(g);
      live.textContent = `${dShort(g.date)}, ${[mark(g), g.opp || abbr(g)].filter(Boolean).join(' ')}: ${g.v == null ? absentWords[absent(g)].toLowerCase() + ', not counted' : `${vtxt(g.v)} ${(o.label || '').toLowerCase()}`}${g.live ? ', in progress, not counted yet' : !sec && l != null && g.v != null ? `, ${oc} against ${lineWords(l)}${oc === 'push' ? ', not counted' : ''}` : ''}. Game ${i + 1} of ${S.g.length}.`;
    }
    function scrollIntoView(i) {
      if (!S.G.scroll) return; const x = S.G.gx + i * S.G.slot, w = sc.clientWidth;
      if (x < sc.scrollLeft + 8) sc.scrollLeft = x - 8; else if (x + S.G.slot > sc.scrollLeft + w - 8) sc.scrollLeft = x + S.G.slot - w + 8;
    }

    /* ---- events ---- */
    const on = (t, ev, f, op) => { t.addEventListener(ev, f, op); offs.push(() => t.removeEventListener(ev, f, op)) };
    const offs = [];
    on(root, 'pointerdown', e => { S.ptr = e.pointerType || 'mouse' }, { capture: true, passive: true });
    on(root, 'pointermove', e => {
      if (S.drag || e.pointerType !== 'mouse' || tag.contains(e.target)) return;
      setHL(idxAt(e.clientX), { tip: true, user: true });
    }, { passive: true });
    on(root, 'pointerleave', e => { if (e.pointerType === 'mouse' && !S.drag) setHL(null, { user: true }) }, { passive: true });
    on(root, 'click', e => {
      if (S.eat) { S.eat = false; return }
      if (tag.contains(e.target) || tip.contains(e.target)) return;
      const i = idxAt(e.clientX);
      if (S.ptr === 'mouse') { pick(i); return }
      if (i == null) { setHL(null, { user: true }); return }
      if (S.hl === i && S.tipOn) pick(i); else setHL(i, { tip: true, user: true });
    });
    on(document, 'pointerdown', e => { if (!root.contains(e.target) && S.hl != null && S.tipOn) setHL(null, { user: true }) }, { capture: true, passive: true });
    on(document, 'keydown', e => { if (e.key === 'Escape' && S.tipOn && !plot.contains(e.target)) setHL(null, { user: true }) });   // WCAG 1.4.13: the tooltip can be dismissed
    // a fixed tooltip would float away from its bar: any page scroll closes it (the chart's own sideways scroll too)
    on(window, 'scroll', e => { if (S.tipOn && !(e.target && e.target.nodeType === 1 && tip.contains(e.target))) setHL(null, { user: true }) }, { passive: true, capture: true });
    on(sc, 'scroll', () => { sc.classList.toggle('is-more-l', sc.scrollLeft > 4); sc.classList.toggle('is-more-r', sc.scrollLeft < sc.scrollWidth - sc.clientWidth - 4); if (S.tipOn) setHL(null, { user: true }); if (!S.syncing) emit('scroll', sc.scrollLeft) }, { passive: true });
    on(plot, 'keydown', e => {
      const n = S.g.length; if (!n) return;
      const cur = S.hl == null ? null : S.hl;
      let i;
      switch (e.key) {
        case 'ArrowRight': i = cur == null ? n - 1 : Math.min(n - 1, cur + 1); break;
        case 'ArrowLeft': i = cur == null ? n - 1 : Math.max(0, cur - 1); break;
        case 'Home': i = 0; break;
        case 'End': i = n - 1; break;
        case 'Enter': case ' ': if (cur != null) { e.preventDefault(); pick(cur) } return;
        case 'Escape': if (cur != null) { e.preventDefault(); setHL(null, { user: true }) } return;
        default: return;
      }
      e.preventDefault(); S.ptr = 'key'; scrollIntoView(i); setHL(i, { tip: true, user: true }); sayGame(i);
    });
    on(plot, 'blur', () => { if (S.ptr === 'key') setHL(null, { user: true }) });

    // the threshold: drag by the tag (mouse, touch, pen) or by the line itself (mouse), keys on the tag
    function setLine(v, user) {
      const s = S.sc, lo = Math.max(s.lo, 0 > s.lo ? s.lo : 0);
      v = snap(Math.min(s.hi, Math.max(lo, v)), o.step);
      if (v > s.hi) v = round(v - (+o.step || 0.5));
      if (v === lineOf(o.line)) return false;
      o.line = v;
      if (!S.raf) S.raf = requestAnimationFrame(() => { S.raf = 0; if (S.dead) return; applyLine(); if (user && o.onLine) try { o.onLine(lineOf(o.line)) } catch (e) { setTimeout(() => { throw e }) } });
      return true;
    }
    function dragStart(e, fromLine) {
      if (fixedLine() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      const t = e.currentTarget; try { t.setPointerCapture(e.pointerId) } catch {}
      const top = root.getBoundingClientRect().top, l = lineOf(o.line);
      S.drag = { id: e.pointerId, top, y: e.clientY, dy: l == null ? 0 : yOf(l) - (e.clientY - top), moved: !fromLine, t };   // keep the grab offset
      if (!fromLine) { tag.focus({ preventScroll: true, focusVisible: false }); root.classList.add('is-drag') }   // keys work after a drag; no ring for a pointer
      if (S.tipOn) setHL(null, { user: true });
    }
    function dragMove(e) {
      const d = S.drag; if (!d || e.pointerId !== d.id) return;
      if (!d.moved) { if (Math.abs(e.clientY - d.y) < 3) return; d.moved = true; root.classList.add('is-drag') }
      setLine(vOf(e.clientY - d.top + d.dy), true);
    }
    function dragEnd(e) {
      const d = S.drag; if (!d || e.pointerId !== d.id) return;
      S.drag = null; root.classList.remove('is-drag'); try { d.t.releasePointerCapture(e.pointerId) } catch {}
      if (d.t === lnHit && d.moved) S.eat = true;
      later(() => { if (S.drag) return; const l = lineOf(o.line); if (l != null && S.sc.hi - l < S.sc.step * 0.2) layout(); else say() }, 0);
    }
    for (const t of [tag, lnHit].filter(Boolean)) {
      on(t, 'pointerdown', e => dragStart(e, t === lnHit));
      on(t, 'pointermove', dragMove);
      on(t, 'pointerup', dragEnd); on(t, 'pointercancel', dragEnd);
      on(t, 'lostpointercapture', dragEnd);
    }
    // back to the line the chart opened with (or opts.lineReset): R on the tag, a double-click on it, or api.reset()
    function reset(user) {
      const rs = lineOf(o.lineReset), l = lineOf(o.line); if (rs == null || rs === l || fixedLine()) return false;
      o.line = rs;
      if (rs > S.sc.hi - S.sc.step * 0.2 || S.sc.hi - S.sc.step > Math.max(rs, ...S.g.map(g => g.v ?? 0)) + 1e-9) layout(); else applyLine();
      if (user && o.onLine) try { o.onLine(rs) } catch (err) { setTimeout(() => { throw err }) }
      return true;
    }
    if (!sec) on(tag, 'dblclick', e => { e.preventDefault(); reset(true) });
    if (!sec) on(tag, 'keydown', e => {
      if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) { if (reset(true)) e.preventDefault(); return }
      const st = +o.step || 0.5, l = lineOf(o.line); if (l == null || fixedLine()) return;
      const dv = { ArrowUp: st, ArrowRight: st, ArrowDown: -st, ArrowLeft: -st, PageUp: st * 5, PageDown: -st * 5 }[e.key];
      if (dv == null) return;
      e.preventDefault();
      let v = snap(l + dv, st); const lo = Math.min(0, S.sc.lo);
      if (v < lo) v = lo;
      if (v === l) return;
      o.line = v;
      if (v > S.sc.hi - S.sc.step * 0.2 || S.sc.hi - S.sc.step > Math.max(v, ...S.g.map(g => g.v ?? 0)) + 1e-9) layout(); else applyLine();
      if (o.onLine) try { o.onLine(v) } catch (err) { setTimeout(() => { throw err }) }
    });

    // container width → geometry, without animating the resize
    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(es => {
        const w = Math.round(es[0].contentRect.width); if (!w || Math.abs(w - S.w) < 1) return;
        S.w = w; S.quiet = true; root.classList.add('no-anim'); layout(); S.quiet = false;
        if (S.tipOn && S.hl != null) placeTip(S.hl);
        requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-anim')));
      });
      ro.observe(root);
    }

    S.g = norm(o.games); S.w = Math.round(root.getBoundingClientRect().width) || 0;
    if (reduced()) S.first = false;
    layout();
    // label widths are measured in the real fonts: once they have loaded, fit the labels again (no animation)
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (S.dead) return; S.quiet = true; S.tagW = 0; root.classList.add('no-anim'); layout(); S.quiet = false; requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-anim'))) });
    if (S.G.scroll) sc.scrollLeft = sc.scrollWidth;
    sc.classList.toggle('is-more-l', S.G.scroll && sc.scrollLeft > 4);

    const api = {
      el: root,
      get line() { return lineOf(o.line) },
      get games() { return S.g },
      summary: () => summary(S.g, L(), o.side),
      update(p = {}) {
        if (S.dead) return api;
        const keys = Object.keys(p);
        if (!keys.length) return api;
        if (keys.length === 1 && keys[0] === 'line' && lineOf(p.line) === lineOf(o.line)) return api;
        const ids = S.g.map(g => g._k).join(',');
        const newStat = 'label' in p && p.label !== o.label;
        Object.assign(o, p);
        if (!('lineReset' in p) && newStat) o.lineReset = lineOf(o.line);   // a new stat: R goes back to its own opening line
        if ('games' in p) S.g = norm(o.games);
        if (S.drag && !('games' in p)) { applyLine(); return api }
        const was = sc.scrollLeft, wasMax = sc.scrollWidth - sc.clientWidth;
        if ('games' in p && S.hl != null && S.g.map(g => g._k).join(',') !== ids) setHL(null);   // a different set of games: the old highlight means nothing
        layout();
        if (S.g.map(g => g._k).join(',') !== ids) { if (S.G.scroll) sc.scrollLeft = sc.scrollWidth }
        else if (S.G.scroll) sc.scrollLeft = was >= wasMax - 2 ? sc.scrollWidth : was;
        if (S.hl != null && S.tipOn) placeTip(S.hl);
        return api;
      },
      reset() { reset(false); return api },
      highlight(i) { setHL(i == null ? null : +i, { tip: false, user: false }); if (i != null) scrollIntoView(+i); return api },
      destroy() {
        if (S.dead) return; S.dead = true; ro?.disconnect(); offs.forEach(f => f()); S.timers.forEach(clearTimeout); if (S.raf) cancelAnimationFrame(S.raf); root.remove();
      },
      _on(kind, f) { S.subs[kind].push(f) },
      _scrollTo(x) { if (!S.G.scroll) return; S.syncing = true; sc.scrollLeft = x; requestAnimationFrame(() => { S.syncing = false }) }
    };
    return api;
  }

  // two charts over the same games (main + secondary): hovering one highlights the other, scrolling one scrolls both
  function link(a, b) {
    if (!a || !b) return;
    a._on('hover', i => b.highlight(i)); b._on('hover', i => a.highlight(i));
    a._on('scroll', x => b._scrollTo(x)); b._on('scroll', x => a._scrollTo(x));
  }

  window.flChart = Object.assign(window.flChart || {}, { mini, outcome, fmt, esc, roundTop, create, link, summary, snap, scale, num, val, decimals, fmtValue, avg, innings, withMissed, absent });
})();
