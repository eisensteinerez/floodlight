/* flchart.js: Floodlight's chart component (Dec 12 2026 redesign). One file, no dependencies, a classic script that
   sets window.flChart. Loaded by the site (boot bundle, after kit.js) and by lab.html. Styles in flchart.css, colours
   from the fl-* tokens in tokens.css.

   flChart.mini(values, opts) → SVG string. The compact game-history graph for rows (Home, Prop Board, lists): one bar
   per real game, oldest first, each as tall as its real value, coloured by outcome against the line.
     values: numbers, oldest first; null = did not play (an outlined stub, never a zero)
     opts:   { line, side: 'over'|'under', w: 120, h: 32, label: 'Rebounds' }
   A value equal to the line is a push (neutral). With no line, bars are neutral.

   flChart.create(el, opts) → the main interactive chart. Contract in docs/redesign-v2.md (Agent 2 builds it). */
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
    const pad = 1, gap = n > 12 ? 1.5 : 2, bw = Math.max(2, (W - gap * (n - 1)) / n), y = v => H - pad - (v - lo) / (hi - lo) * (H - pad * 2), y0 = y(0), r = Math.min(2.5, bw / 3);
    const id = 'flm' + (++uid), cls = vals.map(v => outcome(v, line, side));
    const bars = vals.map((v, i) => {
      const x = (i * (bw + gap)).toFixed(2);
      if (v == null) return `<rect class="flm-dnp" x="${x}" y="${(H - 7).toFixed(2)}" width="${bw.toFixed(2)}" height="6" rx="${r}"/>`;
      const top = Math.min(y(v), y0 - (v === 0 ? 1.5 : 2)), h = Math.max(1.5, Math.abs(y0 - y(v)));
      return v < 0 ? `<rect class="flm-${cls[i]}" x="${x}" y="${y0.toFixed(2)}" width="${bw.toFixed(2)}" height="${h.toFixed(2)}" rx="${r}"/>`
        : `<path class="flm-${cls[i]}" d="${roundTop(+x, top, bw, y0 - top, r)}"/>`;
    }).join('');
    const ln = line == null ? '' : `<line class="flm-line" x1="0" x2="${W}" y1="${y(line).toFixed(2)}" y2="${y(line).toFixed(2)}"/>`;
    const hit = cls.filter(c => c === 'hit').length, dec = cls.filter(c => c === 'hit' || c === 'miss').length, dnp = cls.filter(c => c === 'dnp').length;
    const say = o.aria || `${o.label ? o.label + ', ' : ''}last ${real.length} games: ${real.map(fmt).join(', ')}${line != null ? `. ${side === 'under' ? 'Under' : 'Over'} ${fmt(line)} in ${hit} of ${dec}` : ''}${dnp ? `, ${dnp} not played` : ''}.`;
    return `<svg class="flm" id="${id}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(say)}" preserveAspectRatio="none">${bars}${ln}</svg>`;
  }
  // a bar with rounded top corners and a flat bottom
  function roundTop(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h)); const b = y + h;
    return `M${x.toFixed(2)},${b.toFixed(2)}V${(y + r).toFixed(2)}Q${x.toFixed(2)},${y.toFixed(2)} ${(x + r).toFixed(2)},${y.toFixed(2)}H${(x + w - r).toFixed(2)}Q${(x + w).toFixed(2)},${y.toFixed(2)} ${(x + w).toFixed(2)},${(y + r).toFixed(2)}V${b.toFixed(2)}Z`;
  }

  window.flChart = Object.assign(window.flChart || {}, { mini, outcome, fmt, esc, roundTop });
})();
