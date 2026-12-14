/* Floodlight · the kit (design system v2): the shared pieces a research screen is built from, drawn from the --k-*
   tokens (tokens.css) and the .kit-* styles (themes.css). Every page that shows a line, a hit rate or a game log uses
   these, so the player page, the Prop explorer, Predictions and the styleguide (#/styleguide) look and read the same.
   Hit rates come from flLabCore.splits (the Lab's own count: pushes leave the rate, n counts games), never a copy.
     flKit.tone(rate)                 -> 'is-hit2' | 'is-hit' | 'is-even' | 'is-miss' | 'is-miss2' | 'is-none'
     flKit.hr(win, label)             -> a hit-rate chip: "L10 70% 7/10"
     flKit.windows(games, o)          -> [{ key, label, short, hit, n, dec, rate }] for L5, L10, L20, vs opponent, season
     flKit.strip(wins)                -> the five windows side by side
     flKit.bar(o)                     -> a stat bar: { label, value, max, mark, tone, text, sub }
     flKit.chart(o)                   -> the game-log chart (SVG with a text alternative): { games, line, side, stat, n, w, top }
     flKit.spark(o)                   -> a row-size sparkline of the last n games against the line: { games, line, side, n, w, h, hi, values }
     flKit.compact(o)                 -> the one compact chart for table rows and cards: 140 x 40, no labels, no pill unless asked (pill: true; same options as spark)
     flKit.face(o)                    -> headshot or logo in a circle with a monogram under it: { src, name, kind, size, label }
     flKit.streak(o)                  -> "5 straight over" / "Missed 4 straight" from 3 games up: { games, line, side, min }
     flKit.icon(name, size, o) / window.flIcon -> the shell's SVG icon for a small action: o.fill, o.label, o.cls
     flKit.conf(o)                    -> the confidence pill, chance and grade: { p, grade, word, label ('Model estimate') }
     flKit.mvm(o)                     -> Floodlight against the market, two bars and the gap: { ours, market, label }
     flKit.filterBar(o)               -> search, sort and actions in one sticky row: { search, sort, actions, say, label }
     flKit.table(el, o)               -> sortable table, virtual past 150 rows: { cols, rows, sort, rowKey, onRow, onSort } -> { set, sortBy }
     flKit.tabs(o)                    -> a tab bar that scrolls sideways with fading edges: { items: [[key, label]], on, label, attr }
     flKit.wait(el, o)                -> skeleton, then the slow state with Try again after 8 s; returns done()
     flKit.countUp(root)              -> numbers marked data-kit-count count up once on first draw (not with reduced motion)
   Full reference with examples: docs/components.md. The styleguide (#/styleguide) shows each one live.
     flKit.lineLab(el, o)             -> strip + chart + a line slider, wired: move the line and both follow
     flKit.skel(kind, n)              -> skeleton blocks the size of what will arrive
     flKit.cacheFirst(o)              -> the last good answer at once from localStorage, with "Updated x min ago", refreshed behind it
     flKit.updated(at, o)             -> the "Updated 4 min ago" status line on its own
     flKit.state(o)                   -> empty, slow or failed: { kind, title, body, action: { label, attrs }, inline, center }
     flKit.empty(o)                   -> the empty state for a list or a section, never hollow: a picture (o.icon), the
                                         reason in one line, and the next useful thing to do (o.actions; Today otherwise)
     flKit.reliability(buckets, o)    -> the reliability diagram (said vs won per range, gap stems, a table): { id, min, table }
     flKit.calGap(S, buckets, o)      -> the calibration gap tiles: overall gap, average gap per range, a computed verdict
   games: newest first, { v, opp, oppAbbr, date, home, min } as the market feed and labcore use. */
(() => {
  const esc = s => (window.flCore?.esc ? flCore.esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));
  const fmt = v => v == null || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const pc = r => r == null ? '–' : Math.round(r * 100) + '%';
  const tone = r => r == null ? 'is-none' : r >= .7 ? 'is-hit2' : r >= .55 ? 'is-hit' : r > .45 ? 'is-even' : r > .3 ? 'is-miss' : 'is-miss2';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* the windows behind a line: the Lab's own count (labcore.splits), relabelled short for chips and strips */
  function windows(games, o = {}) {
    const K = window.flLabCore; if (!K?.splits) return [];
    const sp = K.splits(games, { line: o.line, side: o.side, yes: o.yes, opp: o.opp, oppAbbr: o.oppAbbr });
    const short = { l5: 'L5', l10: 'L10', l20: 'L20', season: 'Season', opp: o.oppAbbr ? `vs ${o.oppAbbr}` : 'H2H' };
    const one = w => w ? { key: w.key, label: w.label, short: short[w.key] || w.label, hit: w.hit, n: w.n, push: w.push, dec: w.n - w.push, rate: w.rate } : null;
    const [l5, l10, l20, season] = sp.windows.map(one);
    const vs = sp.vsOpp ? one(sp.vsOpp) : { key: 'opp', label: o.opp ? `Against ${o.opp}` : 'Against this opponent', short: short.opp, hit: 0, n: 0, push: 0, dec: 0, rate: null };
    const out = [l5, l10, l20, vs, season].filter(Boolean);
    out.summary = sp.summary; out.avg = sp.avg; out.med = sp.med;
    return out;
  }
  const frac = w => w.dec ? `${w.hit}/${w.dec}` : 'no games';
  const aria = w => w.dec ? `${w.label}: ${pc(w.rate)}, ${w.hit} of ${w.dec}${w.push ? `, ${w.push} on the line` : ''}` : `${w.label}: no games`;

  function hr(w, label) {
    if (!w) return '';
    return `<span class="kit-hr ${tone(w.dec ? w.rate : null)}" role="img" aria-label="${esc(aria(w))}"><small aria-hidden="true">${esc(label || w.short)}</small><b aria-hidden="true">${w.dec ? pc(w.rate) : '–'}</b><span aria-hidden="true" class="kit-hr-f">${esc(frac(w))}</span></span>`;
  }
  function strip(ws) {
    if (!ws?.length) return '';
    return `<ul class="kit-strip" aria-label="Hit rates against the line">${ws.map(w => `<li class="${tone(w.dec ? w.rate : null)}" aria-label="${esc(aria(w))}">
      <span class="kit-st-l" aria-hidden="true">${esc(w.short)}</span><span class="kit-st-v" aria-hidden="true">${w.dec ? pc(w.rate) : '–'}</span><span class="kit-st-f" aria-hidden="true">${esc(frac(w))}</span></li>`).join('')}</ul>`;
  }
  /* a stat bar: value of max fills the track; mark (same scale) draws the line; tone colours the fill */
  function bar(o) {
    const max = o.max ?? 1, w = Math.max(0, Math.min(1, (o.value ?? 0) / max)), m = o.mark == null ? null : Math.max(0, Math.min(1, o.mark / max));
    return `<div class="kit-bar ${o.tone || ''}"${o.aria ? ` role="img" aria-label="${esc(o.aria)}"` : ''}><span class="kit-bar-l"${o.aria ? ' aria-hidden="true"' : ''}>${esc(o.label)}</span>
      <span class="kit-bar-t" aria-hidden="true"><span class="kit-bar-f" style="width:${(w * 100).toFixed(1)}%"></span>${m == null ? '' : `<span class="kit-bar-m" style="left:${(m * 100).toFixed(1)}%"></span>`}</span>
      <span class="kit-bar-v"${o.aria ? ' aria-hidden="true"' : ''}>${esc(o.text ?? fmt(o.value))}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span></div>`;
  }

  /* Floodlight against the market: two thick bars on one 0-100% scale, gold for ours and grey for the market, each with
     its value. A missing market price says so in words instead of drawing a zero. o: { ours, market, oursLabel, marketLabel, none } */
  function versus(o = {}) {
    const one = (label, v, cls) => v == null || !isFinite(v)
      ? `<div class="kit-bar is-lg ${cls} is-none"><span class="kit-bar-l">${esc(label)}</span><span class="kit-bar-n">${esc(o.none || 'No two-sided price posted')}</span></div>`
      : bar({ label, value: Math.max(0, Math.min(1, +v)), text: pc(+v), tone: `is-lg ${cls}` });
    return `<div class="kit-bars kit-vs">${one(o.oursLabel || 'Floodlight', o.ours, 'is-ours')}${one(o.marketLabel || 'Market', o.market, 'is-mkt')}</div>`;
  }

  /* ---------- the game-log chart ---------- */
  const niceMax = v => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p };
  // the game-log chart: the full-size bar chart (kept as chart() for every page that already calls it)
  function chart(o = {}) { return bars({ ...o, size: 'full', n: o.n || 10, switch: o.switch ?? !(o.top > 0) }) }
  /* ---------- the bar chart: one component for every game-log-against-the-line chart (Home cards, the Prop Board,
     the player page, the Lab). bars(o) -> SVG, crisp at any size.
     o: { games (newest first: { v, opp, oppAbbr, date, home, min }), line, side: 'over'|'under', stat, n = 10, axis (card size: opponent and date under the bars),
          size: 'card' | 'full', w, h, top, hi (dim all but the newest hi), switch: true for L5/L10/L20/Season (full),
          pill: true or false to force the line's value pill on or off (default: on, except under 48 px tall) }
     Chunky rounded bars, coloured by result (hit green, miss muted red, push grey) with a soft top-to-bottom
     gradient; the line is a solid gold 1.5 px rule with its value in a pill at the right; values on the bars; on the
     full size the opponent and date under each bar, a tooltip (date, opponent, value, minutes, result), a table view.
     Fewer than 5 games: no chart, a line that says so. */
  let KB = 0;
  const md = d => { const t = d ? new Date(d) : null; return t && !isNaN(t) ? `${t.getMonth() + 1}/${t.getDate()}` : '' };
  function bars(o = {}) {
    const full = o.size === 'full', over = o.side !== 'under', zc = o.zeros !== 'grey', line = +o.line, hasLine = o.line != null && isFinite(line);
    const all = (o.games || []).filter(g => g && g.v != null && isFinite(g.v));
    const asked = Math.max(1, +o.n || 10), snap = o.size === 'full' && o.switch !== false && o.n !== 'season' && ![5, 10, 20].includes(asked);   // a full chart with the switch shows one of its windows
    const N = o.n === 'season' ? all.length : snap ? (asked <= 7 ? 5 : asked <= 15 ? 10 : 20) : asked; let gs = all.slice(0, N).reverse();   // oldest on the left
    const stat = o.stat || 'value', MIN = 5;
    if (gs.length < MIN) return full   // too few to read a pattern from: say so instead of drawing it
      ? `<p class="kit-bars-few">${gs.length ? `Only ${gs.length} game${gs.length === 1 ? '' : 's'} on record so far` : 'No games on record yet'}. The chart shows from ${MIN} games.</p>`
      : `<span class="kit-bars-few is-card">${gs.length ? `${gs.length} game${gs.length === 1 ? '' : 's'} so far` : 'No games yet'}</span>`;
    const id = 'kb' + (++KB), W = Math.max(full ? 220 : 60, Math.round(o.w || (full ? 640 : 240)));   // drawn at the width it shows at (see fit below), so its text stays at its real size
    const H = Math.round(o.h || (full ? (W < 480 ? 220 : 260) : 72)), small = H < 48;
    const ZH = small ? 4 : 8;   // the height of a game of 0
    const zl = o.zeros === 'label' || (!small && o.zeros !== false && o.zeros !== 'stub');   // the "0" stays even on a chart with no other numbers (nums: false)   // the "0" over a stub: full and card charts; row-size charts (under 48 px: compact, table cells) keep no labels at all unless asked (zeros: 'label')
    const axis = full || (!!o.axis && !small);   // a card can ask for the opponent and date under its bars too (axis: true)
    const lt = fmt(line), pw = Math.max(28, Math.ceil(String(lt).length * 8.2 + 14));   // the value pill is as wide as its number, so "29.5" never loses a digit
    const pill = hasLine && (o.pill != null ? !!o.pill : !small), padR = pill ? pw + 12 : 2, padL = full ? 4 : 1, padT = small ? (zl && gs.some(g => g.v <= 0) ? 14 : 2) : o.nums === false ? (zl && gs.some(g => g.v <= 0) ? 16 : 6) : 18, padB = axis ? 38 : 1;   // the pill sits 4 px in from the right edge (never clipped) with at least 8 px to the last bar (msg-20, v1.140 review)
    const iw = W - padL - padR, ih = H - padT - padB;
    // a card chart with its axis (the Home top plays) too narrow for every number at 12 px shows fewer games (the newest, never under five) instead of smaller text (msg-20)
    if (!full && !small && o.axis && o.nums !== false) { const need = Math.max(...gs.map(g => fmt(g.v).length)) * 8.2 + 8, fitN = Math.max(MIN, Math.floor(iw / need)); if (fitN < gs.length) gs = gs.slice(gs.length - fitN) }
    const top = o.top > 0 ? o.top : (Math.max(hasLine ? line : 0, ...gs.map(g => g.v)) || 1) * (small ? 1.05 : 1.12), y = v => padT + ih - (Math.max(0, v) / top) * ih;   // the tallest bar nearly fills the chart; no axis numbers to round to
    // the chart engine's proportions (flchart.js, Dec 13 brief 6.2/6.3): bars fill ~86 % of their slot, 7-10 px corners on
    // big bars and 4-6 on small ones (never more than a third of the bar), so a card chart reads as the Lab's chart in small
    const slot = iw / Math.max(gs.length, full ? 5 : 1), bw = Math.max(3, Math.min(full ? 72 : 30, slot * .86)), r = bw >= 36 ? Math.min(10, Math.max(7, bw * .13)) : Math.min(6, bw / 3, Math.max(2, bw * .3));
    const kind = g => !hasLine ? 'n' : g.v === line ? 'p' : (g.v > line) === over ? 'o' : 'u';
    const word = k => k === 'p' ? 'Push, on the line' : k === 'o' ? (over ? 'Over, a hit' : 'Under, a hit') : k === 'u' ? (over ? 'Under, a miss' : 'Over, a miss') : '';
    const opp = g => (g.home === false ? '@' : g.home === true ? 'vs ' : '') + (g.oppAbbr || (g.opp || '').slice(0, 3).toUpperCase());
    const hi = +o.hi > 0 ? Math.min(+o.hi, gs.length) : 0;
    const len = gs.map(g => fmt(g.v).length), room = i => ((len[i] + Math.max(len[i - 1] || 0, len[i + 1] || 0)) / 2) * 8.2 + 4 <= slot;   // a value label needs its own room: never two numbers touching
    // The opponent and date under the bars stay at their 12 px size (never under 11 px, never rotated). When they can't all
    // fit: every other bar keeps both; tighter than that, the date goes and the opponent stays, on as many bars as fit.
    const wOpp = axis ? Math.max(...gs.map(g => opp(g).length)) * 8 + 10 : 0, wBoth = axis ? Math.max(wOpp, Math.max(...gs.map(g => md(g.date).length)) * 8 + 10) : 0;
    const dates = axis && Math.ceil(wBoth / slot) <= 2, axW = dates ? wBoth : wOpp, every = axis ? Math.max(1, Math.ceil(axW / slot)) : 0;
    const showV = !small && o.nums !== false && bw >= (full ? 13 : 10);   // nums: false draws no number over the bars (the Prop Board's row chart keeps only its pill, msg-20)
    const axX = cx => Math.min(Math.max(cx, padL + axW / 2 - 5), W - padR - axW / 2 + 5).toFixed(1);   // the first and last labels stay inside the chart
    // which bars get a label: every "every"-th from the newest, starting from whichever of the first few bars gives the most
    // labels once a label pushed in from the edge is kept off its neighbour (newest first on a tie)
    const pick = ph => { const on = new Set(); let last = Infinity; for (let i = gs.length - 1 - ph; i >= 0; i -= every) { const x = +axX(padL + slot * i + slot / 2); if (last - x >= axW - 4) { on.add(i); last = x } } return on };
    const axOn = !axis ? new Set() : Array.from({ length: Math.min(every, gs.length) }, (_, ph) => pick(ph)).reduce((a, b) => b.size > a.size ? b : a);
    const body = gs.map((g, i) => {
      const x = padL + slot * i + (slot - bw) / 2, k = kind(g), zero = g.v <= 0, yy = zero ? padT + ih - ZH : y(g.v), h = padT + ih - yy;
      const zr = Math.min(2, bw / 2), zb = padT + ih, zh = ZH;   // a game of 0: a block 8 px tall (4 px in a row-size chart) with rounded ends and a "0" over it, so it reads as a miss and not a glitch (v1.140 review)
      const d = zero ? `M${x},${zb}V${zb - zh + zr}Q${x},${zb - zh} ${x + zr},${zb - zh}H${x + bw - zr}Q${x + bw},${zb - zh} ${x + bw},${zb - zh + zr}V${zb}Z` : `M${x},${padT + ih}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + bw - r}Q${x + bw},${yy} ${x + bw},${yy + r}V${padT + ih}Z`;
      const ax = axOn.has(i);
      return `<g class="hit${hi && i < gs.length - hi ? ' dim' : ''}" data-i="${i}" style="--i:${i}"><rect class="hb" x="${(padL + slot * i).toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${ih}"/>`
        + `<path class="bar ${zero ? 'z z-' + k : k}"${zero && !(zc && k !== 'n') ? '' : ` fill="url(#${id}-${k})"`} d="${d}"/>`   // a 0 is a 4 px stub in the pick's colour: red when it misses, green when it hits (msg-20); zeros: 'grey' keeps the old grey stub
        + (showV && room(i) ? `<text class="vl" x="${(x + bw / 2).toFixed(1)}" y="${(yy - 5).toFixed(1)}" text-anchor="middle">${fmt(g.v)}</text>` : zero && zl ? `<text class="vl z0 z0-${k}" x="${(x + bw / 2).toFixed(1)}" y="${(yy - 3).toFixed(1)}" text-anchor="middle">0</text>` : '')   // the "0" over its stub where zl says so (above)
        + (ax ? `<text class="ax" x="${axX(x + bw / 2)}" y="${dates ? H - 21 : H - 13}" text-anchor="middle">${esc(opp(g))}</text>${dates ? `<text class="ax d" x="${axX(x + bw / 2)}" y="${H - 6}" text-anchor="middle">${esc(md(g.date))}</text>` : ''}` : '')
        + '</g>';
    }).join('');
    const grid = small ? '' : [1, 2, 3, 4].map(q => `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${y(top * q / 4).toFixed(1)}" y2="${y(top * q / 4).toFixed(1)}"/>`).join('') + `<line class="base" x1="${padL}" x2="${W - padR}" y1="${padT + ih}" y2="${padT + ih}"/>`;
    const ly = hasLine ? y(line) : 0;
    const lineEl = !hasLine ? '' : `<line class="ln" x1="${padL}" x2="${W - padR + (pill ? 2 : 0)}" y1="${ly.toFixed(1)}" y2="${ly.toFixed(1)}"/>`
      + (pill ? `<rect class="lnbg" x="${W - pw - 4}" y="${(Math.min(Math.max(ly, 10), H - padB - 1) - 9).toFixed(1)}" width="${pw}" height="18" rx="9"/><text class="lnl" x="${(W - pw / 2 - 4).toFixed(1)}" y="${(Math.min(Math.max(ly, 10), H - padB - 1) + 4).toFixed(1)}" text-anchor="middle">${lt}</text>` : '');   // wholly inside the chart, 2 px from its right edge
    // hits and misses: the chart engine's three stops from the theme's tokens (--fl-hit-top/-mid/-bot, --fl-miss-…), set inline
    // so every page's game-log bars share one gradient; a theme without them keeps its own kit colours (the class rules)
    const STOPS = { o: ['--fl-hit-top', '--fl-hit-mid', '--fl-hit-bot'], u: ['--fl-miss-top', '--fl-miss-mid', '--fl-miss-bot'] };
    const stop = (k, cls, off, i) => `<stop class="g-${k} ${cls}" offset="${off}"${STOPS[k] ? ` style="stop-color:var(${STOPS[k][i]},var(--kb-${k}))"` : ''}/>`;
    const defs = ['o', 'u', 'p', 'n'].map(k => `<linearGradient id="${id}-${k}" x1="0" y1="0" x2="0" y2="1">${stop(k, 't', 0, 0)}${STOPS[k] ? stop(k, 'm', .46, 1) : ''}${stop(k, 'b', 1, 2)}</linearGradient>`).join('');
    const hits = gs.filter(g => kind(g) === 'o').length, pushes = gs.filter(g => kind(g) === 'p').length;
    const sum = (!full   // cards keep the short label the old sparkline had: "Last 10 games: over 24.5 in 7 of 10"
      ? (hasLine ? `Last ${gs.length} games: ${over ? 'over' : 'under'} ${lt} in ${hits} of ${gs.length - pushes}` : `Last ${gs.length} games`) + (o.values ? `. Oldest first: ${gs.map(g => fmt(g.v)).join(', ')}` : '')
      : (hasLine ? `${stat}, last ${gs.length} games, against a line of ${lt}: ${over ? 'over' : 'under'} in ${hits} of ${gs.length - pushes}${pushes ? `, ${pushes} on the line` : ''}.` : `${stat}, last ${gs.length} games.`) + (o.values ? ` Oldest first: ${gs.map(g => fmt(g.v)).join(', ')}.` : ''));
    const data = esc(JSON.stringify(gs.map(g => [g.v, opp(g), kind(g), md(g.date), g.min ?? null])));
    const svg = `<svg class="kit-bars-svg${full ? ' is-full kit-gl-svg' : ' is-card kit-spark'}${o.still ? ' still' : ''}" viewBox="0 0 ${W} ${H}"${full ? '' : ` width="${W}" height="${H}"`} role="img" aria-label="${esc(sum)}${full ? ' Use the arrow keys to read each game.' : ''}"${full ? ' tabindex="0" focusable="true"' : ''} data-games="${data}" data-stat="${esc(stat)}" data-line="${hasLine ? line : ''}"><title>${esc(sum)}</title><defs>${defs}</defs>${grid}${body}${lineEl}</svg>`;
    const fit = small || o.fit === false ? '' : ` data-kfit="${esc(JSON.stringify({ games: all.slice(0, N).map(g => ({ v: g.v, opp: g.opp, oppAbbr: g.oppAbbr, date: g.date, home: g.home, min: g.min })), line: hasLine ? line : null, side: o.side, stat, n: N, h: o.h, top: o.top, zeros: o.zeros, axis: o.axis, hi: o.hi, values: o.values, nums: o.nums, size: o.size }))}"`;   // a card that can be redrawn at the width it shows at
    if (!full) return `<span class="kit-bars is-card"${fit}>${svg}<span class="kit-gl-tip" hidden role="status" aria-live="polite"></span></span>`;
    const win = o.switch === false ? '' : (() => {
      // A window shows only when it adds games the smaller one doesn't (no L20 or Season button that draws the same bars as L10)
      const cur = o.n === 'season' ? 'season' : N, more = { 5: 0, 10: 5, 20: 10, season: 20 };
      const opts = [[5, 'L5'], [10, 'L10'], [20, 'L20'], ['season', 'Season']].filter(([n]) => String(n) === String(cur) || all.length > more[n]);
      if (opts.length < 2) return '';
      return `<div class="kit-bars-win" role="group" aria-label="Games shown">${opts.map(([n, l]) => `<button type="button" class="kit-bars-w${String(n) === String(cur) ? ' on' : ''}" data-kb-n="${n}" aria-pressed="${String(n) === String(cur)}">${l}</button>`).join('')}</div>`;
    })();
    const keep = esc(JSON.stringify({ games: all.slice(0, 82).map(g => ({ v: g.v, opp: g.opp, oppAbbr: g.oppAbbr, date: g.date, home: g.home, min: g.min })), line: hasLine ? line : null, side: o.side, stat, n: o.n, w: o.w, h: o.h, top: o.top, size: 'full', switch: o.switch, zeros: o.zeros, fit: o.fit, values: o.values, hi: o.hi }));
    const rows = gs.slice().reverse().map(g => `<tr><td>${esc(md(g.date))} ${esc(opp(g))}</td><td class="n">${fmt(g.v)}</td>${g.min != null ? `<td class="n">${fmt(g.min)}</td>` : '<td></td>'}<td>${esc(word(kind(g)))}</td></tr>`).join('');
    return `<div class="kit-bars is-full" data-kb="${keep}">${win}<div class="kit-gl-wrap">${svg}<div class="kit-gl-tip" hidden role="status" aria-live="polite"></div></div>
      ${hasLine ? `<ul class="kit-gl-key" aria-hidden="true"><li><i class="o"></i>Hit</li><li><i class="u"></i>Miss</li>${pushes ? '<li><i class="p"></i>Push</li>' : ''}<li><i class="l"></i>Line ${lt}</li></ul>` : ''}
      <details class="kit-gl-tbl"><summary class="kit-meta">Show as a table</summary><table class="kit-table"><thead><tr><th scope="col">Game</th><th scope="col" class="n">${esc(stat)}</th><th scope="col" class="n">Min</th><th scope="col">${hasLine ? `Against ${lt}` : ''}</th></tr></thead><tbody>${rows}</tbody></table></details></div>`;
  }
  // L5 / L10 / L20 / Season: draw the same chart again with that many games
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-kb-n]'); if (!b) return; const box = b.closest('.kit-bars[data-kb]'); if (!box) return;
    let o; try { o = JSON.parse(box.dataset.kb) } catch { return }
    const n = b.dataset.kbN === 'season' ? 'season' : +b.dataset.kbN, html = bars({ ...o, n });
    const t = document.createElement('div'); t.innerHTML = html; const next = t.firstElementChild; box.replaceWith(next);
    next.querySelector(`[data-kb-n="${b.dataset.kbN}"]`)?.focus();
  });

  /* Fit: a chart is drawn in its own units (W wide), and a chart shown narrower than W shrinks its text with it (a 360
     chart in a 200 px card drew its 12 px opponent labels at under 7 px). So once a chart is on the page, and again when
     its box changes size, it is drawn again at the width it really shows at: text at its real size, a line 2 px thick.
     Charts with their own resize (the line lab) and row-size charts (no text) are left alone. o.fit === false opts out. */
  const fitBorn = new WeakMap();
  /* In two steps, so several charts landing together (Home's five) cost one layout, not one each: measuring a chart
     after the one before it was redrawn made the browser lay the whole page out again every time. */
  function fitMeasure(box) {
    if (!box.isConnected || box.closest('[data-kit-ll]')) return;
    const svg = box.querySelector('svg.kit-bars-svg'); if (!svg) return;
    // whole pixels, rounded down: a chart a fraction wider than its box is scaled down and its 12 px labels drawn at 11.9
    const W = svg.viewBox.baseVal?.width, rw = Math.floor(svg.getBoundingClientRect().width + .01);
    const full = box.classList.contains('is-full'), min = full ? 220 : 60, want = Math.max(rw, min);
    if (!W || rw < 40 || want === W || (want > W && (want - W) / W < .02)) return;   // a little room to spare is fine; any less is not
    let o; try { o = JSON.parse(full ? box.dataset.kb : box.dataset.kfit) } catch { return }
    const on = full && box.querySelector('.kit-bars-w.on')?.dataset.kbN, n = on ? (on === 'season' ? 'season' : +on) : o.n;
    const still = svg.classList.contains('still') || performance.now() - (fitBorn.get(box) || 0) > 120;   // drawn again just as it landed: let it grow in once
    return { svg, o: { ...o, n, w: want, still } };
  }
  function fitDraw(job) { const t = document.createElement('div'); t.innerHTML = bars(job.o); const next = t.querySelector('svg.kit-bars-svg'); if (next) job.svg.replaceWith(next) }
  const fitAll = boxes => boxes.map(fitMeasure).filter(Boolean).forEach(fitDraw);
  if (window.ResizeObserver && window.MutationObserver) {
    const q = new Set(); let raf = 0;
    const run = () => { raf = 0; const all = [...q]; q.clear(); fitAll(all) };
    const ro = new ResizeObserver(es => { es.forEach(e => q.add(e.target)); raf ||= requestAnimationFrame(run) });
    let born = [];
    const seen = new WeakSet(), watch = el => { if (seen.has(el)) return; seen.add(el); fitBorn.set(el, performance.now()); born.push(el); ro.observe(el) };
    const land = () => { const b = born; born = []; if (b.length) fitAll(b) };   // fitted as they land, before they are painted
    const scan = n => { if (n.nodeType !== 1) return; if (n.matches('.kit-bars[data-kb], .kit-bars[data-kfit]')) watch(n); n.querySelectorAll?.('.kit-bars[data-kb], .kit-bars[data-kfit]').forEach(watch) };
    const start = () => { scan(document.body); land(); new MutationObserver(ms => { ms.forEach(m => m.addedNodes.forEach(scan)); land() }).observe(document.body, { childList: true, subtree: true }) };
    document.body ? start() : document.addEventListener('DOMContentLoaded', start);
  }

  /* the tooltip and the arrow keys: one listener for every chart on the page */
  let tipOn = null;   // the chart whose tooltip shows
  function tip(svg, i) {
    const tipEl = svg.parentElement.querySelector('.kit-gl-tip'); if (!tipEl) return;
    if (i == null) { tipEl.hidden = true; svg.querySelectorAll('.hit.on').forEach(g => g.classList.remove('on')); if (tipOn === svg) tipOn = null; return }
    let gs; try { gs = JSON.parse(svg.dataset.games) } catch { return }
    const g = gs[i]; if (!g) return;
    const node = svg.querySelector(`.hit[data-i="${i}"]`), r = node.querySelector('.bar').getBoundingClientRect(), box = svg.parentElement.getBoundingClientRect();
    svg.querySelectorAll('.hit.on').forEach(x => x.classList.remove('on')); node.classList.add('on');
    const word = g[2] === 'p' ? 'Push' : g[2] === 'o' ? 'Over' : g[2] === 'u' ? 'Under' : '', ln = svg.dataset.line;
    tipEl.innerHTML = svg.classList.contains('kit-bars-svg')
      ? `<span class="t-d">${esc([g[3], g[1]].filter(Boolean).join(' · '))}</span><span class="t-v"><b>${fmt(g[0])}</b> ${esc(String(svg.dataset.stat).toLowerCase())}${g[4] != null ? ` <span class="t-m">· ${fmt(g[4])} min</span>` : ''}</span>${word ? `<span class="t-r is-${g[2]}">${word}${ln !== '' ? ` ${fmt(+ln)}` : ''}</span>` : ''}`
      : `<b>${fmt(g[0])}</b> ${esc(svg.dataset.stat)} · ${esc(g[1])} · ${word === 'Push' ? 'On the line' : word}`;
    tipOn = svg; tipEl.hidden = false; tipEl.style.left = Math.max(60, Math.min(box.width - 60, r.left - box.left + r.width / 2)) + 'px'; tipEl.style.top = (r.top - box.top) + 'px';
    svg.dataset.at = i;
  }
  document.addEventListener('pointerover', e => { const h = e.target.closest?.(':is(.kit-gl-svg,.kit-bars-svg) .hit'); if (h) tip(h.ownerSVGElement, +h.dataset.i) });
  document.addEventListener('pointerout', e => { if (e.pointerType === 'touch') return; const s = e.target.closest?.('.kit-gl-svg,.kit-bars-svg'); if (s && !s.contains(e.relatedTarget)) tip(s, null) });   // a tap keeps its tooltip until the next tap
  // a tooltip never stays behind: it closes when the pointer leaves the window, on any scroll, on a tap or click outside its chart, and when the tab loses focus
  const tipsOff = keep => document.querySelectorAll('.kit-gl-tip:not([hidden])').forEach(t => { const s = t.parentElement.querySelector('.kit-gl-svg,.kit-bars-svg'); if (s && s !== keep) tip(s, null) });
  document.addEventListener('pointerdown', e => tipsOff(e.target.closest?.('.kit-gl-svg,.kit-bars-svg')), true);
  document.addEventListener('scroll', () => tipsOff(), { passive: true, capture: true });
  document.documentElement.addEventListener('mouseleave', () => tipsOff());
  addEventListener('blur', () => tipsOff());
  document.addEventListener('keydown', e => {
    const s = e.target.closest?.('.kit-gl-svg,.kit-bars-svg'); if (!s) return;
    const n = s.querySelectorAll('.hit').length, at = s.dataset.at == null ? n : +s.dataset.at;
    const to = e.key === 'ArrowLeft' ? Math.max(0, at - 1) : e.key === 'ArrowRight' ? Math.min(n - 1, at >= n ? n - 1 : at + 1) : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'Escape' ? null : undefined;
    if (to === undefined) return; e.preventDefault(); tip(s, to);
  });
  document.addEventListener('focusout', e => { const s = e.target.closest?.('.kit-gl-svg,.kit-bars-svg'); if (s) tip(s, null) });
  // a tooltip never stays behind: the pointer over anything outside its chart, a tap elsewhere, a scroll or leaving the window hides it
  const away = e => { if (tipOn && !(e?.target?.closest?.('.kit-gl-svg,.kit-bars-svg') === tipOn)) tip(tipOn, null) };
  document.addEventListener('pointerover', away, { passive: true }); document.addEventListener('pointerdown', away, { passive: true });
  addEventListener('scroll', () => { if (tipOn) tip(tipOn, null) }, { passive: true, capture: true });
  document.documentElement.addEventListener('pointerleave', e => { if (tipOn && e.pointerType !== 'touch') tip(tipOn, null) });   // a lifted finger "leaves" too: a tap keeps its game addEventListener('blur', () => { if (tipOn) tip(tipOn, null) });

  /* ---------- the line lab: strip, chart and a slider that moves the line ---------- */
  function lineLab(el, o) {
    if (!el) return;
    const step = o.step || .5, base = +o.line, gs = (o.games || []).filter(g => g && g.v != null);
    const vals = gs.map(g => g.v), lo = Math.max(0, Math.floor(Math.min(base, ...vals) - 5)), hi = Math.ceil(Math.max(base, ...vals) + 5);
    const id = 'kl' + Math.random().toString(36).slice(2, 7);
    el.innerHTML = `<div class="kit-ll" data-kit-ll>
      <div data-kl="strip"></div>
      <div data-kl="chart"></div>
      <div class="kit-slide"><label for="${id}">Move the line</label><input id="${id}" type="range" min="${lo}" max="${hi}" step="${step}" value="${base}" aria-describedby="${id}o">
        <div class="kit-slide-r"><button type="button" class="kit-step" data-kl="dn" aria-label="Line down ${step}">−</button><output id="${id}o" for="${id}" aria-live="polite">${fmt(base)}</output><button type="button" class="kit-step" data-kl="up" aria-label="Line up ${step}">+</button></div></div>
      <p class="kit-meta" data-kl="note" aria-live="polite"></p></div>`;
    const inp = el.querySelector('input'), out = el.querySelector('output'), note = el.querySelector('[data-kl="note"]');
    let t = 0;
    const draw = v => {
      const ws = windows(gs, { ...o, line: v });
      el.querySelector('[data-kl="strip"]').innerHTML = strip(ws);
      const ch = el.querySelector('[data-kl="chart"]'), cur = ch.querySelector('.kit-bars-w.on')?.dataset.kbN;   // keep the L5/L10/L20/Season the reader chose
      ch.innerHTML = chart({ ...o, n: cur ? (cur === 'season' ? 'season' : +cur) : o.n, games: gs, line: v, w: ch.clientWidth || o.w, still: !!ch.firstChild });   // grows in once, not on every move of the line
      out.textContent = fmt(v);
      note.innerHTML = v === base ? `The posted line is ${fmt(base)}. Hit rates describe past games, not the next one.` : `Showing ${fmt(v)} instead of the posted ${fmt(base)}. <button type="button" class="kit-reset" data-kl="reset">Back to ${fmt(base)}</button>`;
      o.onLine?.(v, ws);
    };
    const set = v => { v = Math.max(lo, Math.min(hi, Math.round(v / step) * step)); inp.value = v; cancelAnimationFrame(t); t = requestAnimationFrame(() => draw(v)) };
    inp.addEventListener('input', () => set(+inp.value));
    el.addEventListener('click', e => { const b = e.target.closest('[data-kl]'); if (!b) return; const k = b.dataset.kl;
      if (k === 'up') set(+inp.value + step); else if (k === 'dn') set(+inp.value - step); else if (k === 'reset') { set(base); inp.focus() } });
    draw(base);
    if (window.ResizeObserver) { let lw = 0; new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (Math.abs(w - lw) > 24) { lw = w; draw(+inp.value) } }).observe(el.querySelector('[data-kl="chart"]')) }
  }


  /* states: one component each for empty, slow and failed. It replaces the content it describes (never stacks above
     content that loaded). kind: 'empty' | 'slow' | 'error'; title says what happened, body why and when; one action. */
  const ICON = {
    empty: '<path d="M4 7h16M4 12h10M4 17h6"/>',
    slow: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    error: '<path d="M12 4 3 20h18L12 4z"/><path d="M12 10v4M12 17.5v.5"/>' };
  // pictures an empty state can borrow (o.icon), so "no games today" and "no results" don't look the same
  const GLYPH = { search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>', calendar: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M9 3.5v4M15 3.5v4"/>',
    chart: '<path d="M5 19V11M10 19V6M15 19v-5M20 19V9"/>', lines: '<path d="M4 7h16M4 12h10M4 17h6"/>', star: '<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
    filter: '<path d="M4 6h16l-6 7v5l-4 2v-7z"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    live: '<circle cx="12" cy="12" r="2.5"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7"/>' };
  function state(o = {}) {
    const k = ICON[o.kind] ? o.kind : 'empty', role = k === 'empty' ? '' : (o.alert ? ' role="alert"' : ' role="status"');
    // an action is a button (attrs) or a link (href); the first is the main one
    const act = (o.actions || (o.action ? [o.action] : [])).map((a, i) => a.href ? `<a class="bt sm${i ? ' ghost' : ''}" href="${esc(a.href)}">${esc(a.label)}</a>` : `<button type="button" class="bt sm${i ? ' ghost' : ''}" ${a.attrs || ''}>${esc(a.label)}</button>`).join('');
    return `<div class="kit-state is-${k}${o.inline ? ' is-inline' : ''}${o.center ? ' is-center' : ''}"${role}><span class="kit-state-i" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${(k === 'empty' && GLYPH[o.icon]) || ICON[k]}</svg></span>
      <b>${esc(o.title || '')}</b>${o.bodyHtml ? `<p>${o.bodyHtml}</p>` : o.body ? `<p>${esc(o.body)}</p>` : ''}${act ? `<div class="kit-state-a">${act}</div>` : ''}</div>`;
  }
  /* the empty state every list and section uses (Erez's list, item 6). Never hollow: it always has a picture, a reason
     and a next step. o: { icon, title, body | bodyHtml (already escaped), actions: [{ label, attrs | href }], inline }.
     Without actions it offers the most useful way on: Today across every sport, or the Lab when Today is the page. A
     failed load is not empty: use state({ kind: 'error' }) or flFeeds.inline for that. */
  const onToday = () => { const h = location.hash.replace(/^#\/?/, ''); return document.documentElement.classList.contains('hub-on') || !h || h === 'home' || h === 'today' };
  const NEXT = () => onToday() ? [{ label: 'Open the Lab', attrs: 'data-page="lab"' }] : [{ label: "See today's games", attrs: 'data-shell="home"' }];
  function empty(o = {}) {
    const acts = o.actions || (o.action ? [o.action] : []);
    return state({ kind: 'empty', center: !o.inline, inline: o.inline, icon: o.icon || 'calendar', title: o.title, body: o.body, bodyHtml: o.bodyHtml, actions: acts.length ? acts : NEXT() });
  }
  // the failed-load state's "Try again": wake the resting sources and load the page again
  document.addEventListener('click', e => { if (!e.target.closest?.('[data-kit-reload]')) return; window.flFeeds?.wake?.(); location.reload() });

  function skel(kind = 'line', n = 1, w) {
    return Array.from({ length: n }, (_, i) => `<span class="kit-skel is-${kind}" aria-hidden="true"${w ? ` style="width:${Array.isArray(w) ? w[i % w.length] : w}"` : ''}></span>`).join('');
  }

  /* ---------- cached first: show the last good answer at once, refresh behind it (docs/components.md) ----------
     cacheFirst({ key, load, render, maxAge = 6 h, fresh = 2 min, skeleton })
       key     where the last good answer is kept (localStorage 'fl.cf.' + key). Put in it everything that changes what
               this reader may see: sport, day, signed-in user, plan.
       load()  -> a promise of the data (the normal fetch; states.js still watches it, so a failure is recorded once)
       render(data, { cached, at, tag })  draws it. cached: true while it is the kept copy; tag: the "Updated 4 min ago"
               line (a small role="status" span) to put where the section says when it was checked.
       skeleton()  drawn only when nothing is kept yet (a skeleton never covers data we already have).
     Returns a promise of the fresh data, or of the kept copy when the refresh failed (render is then not called again,
     and the tag keeps counting). A copy older than maxAge is not shown. Nothing here retries: states.js does that. */
  const CF = 'fl.cf.';
  function ago(at) { return `Updated ${window.flFmt ? window.flFmt.ago(at) : 'just now'}` }   // fmt.js: one rule for "… ago", singular and plural
  function updated(at, o = {}) { return `<span class="kit-upd${o.cached ? ' is-cached' : ''}" role="status" data-at="${+at}">${ago(at)}${o.cached ? '<span class="kit-upd-r"> · refreshing</span>' : ''}</span>` }
  function cacheFirst(o = {}) {
    const k = CF + o.key, maxAge = o.maxAge ?? 6 * 36e5, fresh = o.fresh ?? 12e4;
    let kept = null; try { kept = JSON.parse(localStorage.getItem(k) || 'null') } catch { kept = null }   // a broken copy is the same as none
    if (kept && !(kept.at > 0 && Date.now() - kept.at < maxAge)) kept = null;
    if (kept) o.render?.(kept.data, { cached: true, at: kept.at, tag: updated(kept.at, { cached: Date.now() - kept.at > fresh }) });
    else o.skeleton?.();
    if (kept && Date.now() - kept.at <= fresh && o.refresh !== true) return Promise.resolve(kept.data);   // checked a moment ago: no second fetch
    return Promise.resolve().then(() => o.load()).then(data => {
      const at = Date.now();
      try { const txt = JSON.stringify({ at, data }); if (txt.length < 4e5) localStorage.setItem(k, txt) } catch { /* storage full or off: the page still works, just without the kept copy */ }
      o.render?.(data, { cached: false, at, tag: updated(at) }); return data;
    }, err => {
      if (!kept) throw err;   // nothing to fall back on: the caller shows its failed state (flFeeds.inline)
      document.querySelectorAll(`.kit-upd[data-at="${kept.at}"] .kit-upd-r`).forEach(r => r.remove());   // stop saying "refreshing"; the header's "Some data delayed" says the rest
      return kept.data;
    });
  }
  cacheFirst.clear = (prefix = '') => { try { Object.keys(localStorage).filter(x => x.startsWith(CF + prefix)).forEach(x => localStorage.removeItem(x)) } catch { /* storage off: nothing kept to clear */ } };
  // every "Updated x min ago" on the page keeps counting, once a minute
  setInterval(() => document.querySelectorAll('.kit-upd[data-at]').forEach(t => { const n = t.firstChild; if (n && n.nodeType === 3) n.textContent = ago(+t.dataset.at) }), 6e4);

  /* ---------- calibration: the reliability diagram and the calibration gap (Pick history, Predictions) ----------
     buckets: [{ label, n, won, said, rate }] (said: the average chance we gave in the range; rate: the share that won).
     One dot per range at (said, rate); the dashed diagonal is perfect calibration; a stem joins each dot to the
     diagonal, so its length is that range's gap. Dot area follows n; under o.min (10) picks a dot is hollow and says
     "too few". Every dot takes focus and reads its sentence; a table is one click away. */
  function reliability(bs, o = {}) {
    const MIN = o.min || 10, id = o.id || 'kit-rel', xs = (bs || []).filter(b => b.n);
    if (!xs.length) return '';
    const lowest = xs.some(b => b.said < 0.5) ? 0.3 : 0.5;
    const W = 320, H = 248, L = 50, R = 14, T = 30, B = 40, x = v => L + (v - lowest) / (1 - lowest) * (W - L - R), y = v => T + (1 - v) * (H - T - B);
    const maxN = Math.max(...xs.map(b => b.n)), rad = n => 5 + 9 * Math.sqrt(n / maxN);
    const ticksX = [], ticksY = [0, 0.25, 0.5, 0.75, 1]; for (let v = lowest; v <= 1.0001; v += 0.1) ticksX.push(+v.toFixed(1));
    const gapPts = b => Math.round((b.rate - b.said) * 100), sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
    const say = b => `${b.label}: we said ${pc(b.said)} on average, ${b.n >= MIN ? `${pc(b.rate)} won, a gap of ${sgn(gapPts(b))} points` : `${b.won} of ${b.n} won, too few to rate`}, ${b.n} ${b.n === 1 ? 'pick' : 'picks'}.`;
    const ok = xs.filter(b => b.n >= MIN), big = ok.slice().sort((a, b) => b.n - a.n)[0];
    const cap = big ? `Our ${big.label.replace('%', '')}% picks won ${pc(big.rate)} (n = ${big.n}). Dots below the line mean we were too confident; dots above it, too cautious. The stem from each dot to the line is its gap.`
      : `No range has ${MIN} graded picks yet, so every dot is hollow. Dots below the line mean we were too confident.`;
    const rows = xs.map(b => `<tr><th scope="row">${esc(b.label)}</th><td class="n">${b.n}</td><td class="n">${pc(b.said)}</td><td class="n">${b.n >= MIN ? pc(b.rate) : `${b.won} of ${b.n}`}</td><td class="n">${b.n >= MIN ? sgn(gapPts(b)) + ' pts' : 'too few'}</td></tr>`).join('');
    return `<figure class="rel kit-rel" aria-labelledby="${id}-cap">
      <div class="kit-gl-wrap"><svg class="rel-svg kit-rel-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="Reliability diagram: the chance we gave against the share that won">
        ${ticksY.map(v => `<line class="rel-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="rel-t" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${pc(v)}</text>`).join('')}
        ${ticksX.map(v => `<text class="rel-t" x="${x(v)}" y="${H - B + 16}" text-anchor="middle">${pc(v)}</text>`).join('')}
        <text class="rel-ax" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">Chance we gave</text>
        <text class="rel-ax" transform="translate(11 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">Share that won</text>
        <line class="rel-diag" x1="${x(lowest)}" y1="${y(lowest)}" x2="${x(1)}" y2="${y(1)}"/><text class="rel-t rel-dl" x="${x(0.97)}" y="${y(0.97) - 8}" text-anchor="end">Perfect</text>
        ${xs.map(b => { const cx = x(b.said), cy = y(b.rate), r = rad(b.n), few = b.n < MIN, dy = y(b.said);
          return `<g class="rel-dot${few ? ' few' : ''}" tabindex="0" role="img" aria-label="${esc(say(b))}" data-n="${b.n}" data-r="${r.toFixed(1)}" data-gap="${few ? '' : gapPts(b)}"><title>${esc(say(b))}</title>
            ${few || Math.abs(cy - dy) < r ? '' : `<line class="rel-stem" x1="${cx}" x2="${cx}" y1="${dy}" y2="${cy > dy ? cy - r : cy + r}"/>`}<circle class="rel-hit" cx="${cx}" cy="${cy}" r="${Math.max(r, 14)}"/><circle class="rel-c" cx="${cx}" cy="${cy}" r="${r.toFixed(1)}"/>
            <text class="rel-n" x="${cx}" y="${cy > dy && !few ? cy + r + 13 : cy - r - 5}" text-anchor="middle">${few ? 'too few' : `n = ${b.n}`}</text></g>` }).join('')}
      </svg></div>
      <figcaption id="${id}-cap" class="kit-meta">${esc(cap)}</figcaption>
      ${o.table === false ? '' : `<details class="kit-gl-tbl"><summary class="kit-meta">Show as a table</summary><table class="kit-table"><thead><tr><th scope="col">Range</th><th scope="col" class="n">Picks</th><th scope="col" class="n">We said</th><th scope="col" class="n">Won</th><th scope="col" class="n">Gap</th></tr></thead><tbody>${rows}</tbody></table></details>`}</figure>`;
  }
  /* The calibration gap in one line of tiles: actual minus stated over every graded pick (negative: too confident),
     the average gap across the ranges weighted by picks (the expected calibration error, in points), and a verdict
     computed from the Wilson range, never written by hand. S: { n, won, said } over graded picks; bs: buckets. */
  function calGap(S, bs, o = {}) {
    if (!S || !S.n || S.said == null) return '';
    const MIN = o.min || 10, rate = S.won / S.n, gap = Math.round((rate - S.said) * 100), sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
    const rated = (bs || []).filter(b => b.n >= MIN), tot = rated.reduce((a, b) => a + b.n, 0);
    const ece = tot ? Math.round(rated.reduce((a, b) => a + b.n * Math.abs(b.rate - b.said), 0) / tot * 100) : null;
    // the 95% range for the hit rate (Wilson), so the gap's own range is that minus what we said
    const iv = window.flRecordMath?.wilson(S.won, S.n);
    const v = !iv ? null : S.said > iv[1] ? ['over', 'Too confident', 'We said more than the range chance allows'] : S.said < iv[0] ? ['under', 'Too cautious', 'We said less than the range chance allows']
      : ['ok', 'Within what chance allows', `With ${S.n} picks, ${pc(iv[0])} to ${pc(iv[1])} is likely`];
    const tile = (k, val, sub, cls = '') => `<div class="kit-cal-t${cls}"><span class="kit-meta">${k}</span><b>${val}</b><small>${sub}</small></div>`;
    return `<div class="kit-cal" role="group" aria-label="Calibration gap" data-gap="${gap}"${v ? ` data-verdict="${v[0]}"` : ''}>
      ${tile('Calibration gap', `${sgn(gap)} pts`, `won ${pc(rate)} against the ${pc(S.said)} we said, ${S.n} picks${iv ? `; likely ${sgn(Math.round((iv[0] - S.said) * 100))} to ${sgn(Math.round((iv[1] - S.said) * 100))} pts` : ''}`)}
      ${tile('Average gap per range', ece == null ? '–' : `${ece} pts`, ece == null ? `shown once a range has ${MIN} picks` : `over ${rated.length} ${rated.length === 1 ? 'range' : 'ranges'} with ${MIN}+ picks`)}
      ${v ? tile('Verdict', esc(v[1]), esc(v[2]), ` is-${v[0]}`) : ''}</div>`;
  }

  /* a sparkline of recent games against the line, for a row or a card: oldest on the left, green bars cleared the line,
     red fell short, grey is a push, the dashed rule is the line. The count is in the label, never colour alone.
     o: { games (newest first), line, side, n = 10, w = 90, h = 30, hi, values } -> SVG markup, or '' with fewer than 3 games
       hi: the newest hi games stay at full strength and the rest dim (a streak's run); values: true adds every game's
       number to the label, oldest first ("…: 18, 22, 31"), for a list where the numbers matter */
  // the card-size chart (kept as spark() for every card and table cell that already calls it)
  function spark(o = {}) { return bars({ ...o, size: 'card', n: o.n || 10, w: o.w || 90, h: o.h || 30 }) }
  // the compact chart: one size for every table row and card, 140 x 40. Bars by result for the pick (hit green, miss red),
  // the gold line with no pill, no value labels; a game of 0 is the grey stub with its "0" like every other size
  function compact(o = {}) { return bars({ ...o, size: 'card', axis: false, n: o.n || 10, w: o.w || 140, h: Math.min(47, o.h || 40) }) }
  /* ---------- v3 shared pieces (Design owns them; every thread composes from these, see docs/components.md) ---------- */
  const initials = s => { const w = String(s || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().split(/\s+/).filter(Boolean); return !w.length ? '?' : w.length === 1 ? w[0].slice(0, 2).toUpperCase() : (w[0][0] + w[w.length - 1][0]).toUpperCase() };
  /* a headshot or a team logo in a circle, with the initials underneath: if the picture is missing or fails to load,
     the monogram is what shows, never a broken picture. o: { src, name, kind: 'player'|'team', size = 40, label } */
  // Floodlight shows no purple: a team whose colour is violet or purple keeps the plain circle
  const purple = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < .12) return false; const h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4), hue = (h + 360) % 360; return hue >= 245 && hue <= 335 };
  function face(o = {}) {
    const size = Math.max(16, +o.size || 40), kind = o.kind === 'team' ? 'team' : 'player';
    const name = o.label ? ` role="img" aria-label="${esc(o.label)}"` : ' aria-hidden="true"';
    const c = /^#[0-9a-f]{6}$/i.test(o.color || '') && !purple(o.color) ? o.color : '', lum = c ? (([r, g, b]) => .2126 * r + .7152 * g + .0722 * b)([1, 3, 5].map(i => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 })) : 0;
    const tint = c ? ` has-c${lum > .18 ? ' is-light' : ''}" style="--s:${size}px;--face-c:${c}` : `" style="--s:${size}px`;   // initials on the team's colour; dark ink on a light colour
    return `<span class="kit-face is-${kind}${tint}" data-mono="${esc(initials(o.name))}"${name}>${o.src ? `<img src="${esc(o.src)}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" data-nomono onerror="this.remove()">` : ''}</span>`;
  }
  /* the current run on a line, newest game first: n straight over (or under) the line, or n straight misses. A push
     ends a run. Nothing below o.min (3) games, so a streak is never one or two games. o: { games, line, side, min } */
  function streakOf(o = {}) {
    const line = +o.line, over = o.side !== 'under', gs = (o.games || []).filter(g => g && g.v != null && isFinite(g.v)); if (!gs.length || !isFinite(line)) return null;
    const res = g => g.v === line ? 0 : (over ? g.v > line : g.v < line) ? 1 : -1, first = res(gs[0]); if (!first) return null;
    let n = 0; for (const g of gs) { if (res(g) !== first) break; n++ }
    return { n, hit: first > 0 };
  }
  function streak(o = {}) {
    const s = streakOf(o), min = o.min || 3; if (!s || s.n < min) return '';
    const word = o.side === 'under' ? 'under' : 'over', text = s.hit ? `${s.n} straight ${word}` : `Missed ${s.n} straight`;
    return `<span class="kit-streak ${s.hit ? 'is-hit' : 'is-miss'}" title="${esc(`${s.hit ? 'Cleared' : 'Missed'} ${fmt(o.line)} in each of the last ${s.n} games`)}"><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">${s.hit ? '<path d="M2 9.5 6 2.5l4 7z"/>' : '<path d="M2 2.5h8L6 9.5z"/>'}</svg>${esc(text)}</span>`;
  }
  /* confidence: our chance with the evidence grade beside it, one pill. The grade's word goes in the label.
     o: { p (0..1), grade: 'A'..'D', word } -> '' when there is neither */
  const GRADE_WORD = { A: 'Strong', B: 'Good', C: 'Thin', D: 'Weak' };
  function conf(o = {}) {
    const g = /^[ABCD]$/.test(o.grade || '') ? o.grade : '', p = o.p == null || !isFinite(o.p) ? null : +o.p; if (!g && p == null) return '';
    const word = o.word || GRADE_WORD[g] || '', say = [p == null ? '' : `${o.label || 'Model estimate'} ${pc(p)}`, g ? `evidence ${g}${word ? ` (${word.toLowerCase()})` : ''}` : ''].filter(Boolean).join(', ');
    return `<span class="kit-conf${g ? ` g-${g}` : ''}" role="img" aria-label="${esc(say)}">${p == null ? '' : `<b>${pc(p)}</b>`}${g ? `<i aria-hidden="true">${g}</i>` : ''}</span>`;
  }
  /* Floodlight against the market: two bars on one scale and the gap between them in points. Without a market price
     it says so instead of drawing a gap. o: { ours, market, side, label = 'Floodlight' } (chances 0..1) */
  function mvm(o = {}) {
    const ours = o.ours == null || !isFinite(o.ours) ? null : +o.ours, mk = o.market == null || !isFinite(o.market) ? null : +o.market; if (ours == null) return '';
    const edge = mk == null ? null : (ours - mk) * 100, sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
    const say = `${o.label || 'Floodlight'} ${pc(ours)}${mk == null ? ', no market price' : `, market ${pc(mk)}, gap ${sign(edge)} points`}`;
    const row = (cls, name, v) => `<div class="kit-mvm-r ${cls}"><span class="kit-mvm-n">${esc(name)}</span><span class="kit-mvm-t"><i style="width:${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%"></i></span><b class="kit-mvm-v">${pc(v)}</b></div>`;
    return `<div class="kit-mvm" role="img" aria-label="${esc(say)}">${row('is-ours', o.label || 'Floodlight', ours)}${mk == null ? `<p class="kit-mvm-none">No market price, so no gap</p>` : row('is-mkt', 'Market', mk)}${mk == null ? '' : `<p class="kit-mvm-gap"><span>Gap</span><b>${sign(edge)}</b><small>pts</small></p>`}</div>`;
  }
  /* the filter bar: a search, a sort and any actions in one row that stays under the top bar while the list scrolls.
     Put the bar and the list in the same parent: a sticky bar sticks only inside its parent.
     o: { search: { id, label, placeholder, value }, sort: { id, label = 'Sort', options: [[value, text]], value }, actions (html), say } */
  function filterBar(o = {}) {
    const s = o.search, so = o.sort;
    return `<div class="kit-fbar"${o.label ? ` role="group" aria-label="${esc(o.label)}"` : ''}>
      ${s ? `<form class="kit-fbar-q" role="search" onsubmit="return false"><label class="sr-only" for="${esc(s.id)}">${esc(s.label || 'Search')}</label><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="${esc(s.id)}" class="inp" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(s.placeholder || '')}" value="${esc(s.value || '')}"></form>` : ''}
      ${so ? `<label class="kit-fbar-s" for="${esc(so.id)}"><span>${esc(so.label || 'Sort')}</span><select class="inp" id="${esc(so.id)}">${so.options.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(so.value) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : ''}
      ${o.actions || ''}${o.say != null ? `<p class="kit-fbar-say" role="status" aria-live="polite">${esc(o.say)}</p>` : ''}</div>`;
  }
  /* a sortable table that draws only the rows on screen once it is long (virtual), so 2,000 rows scroll like 20.
     o: { caption, cols: [{ key, label, num, sort: row -> value, cell: row -> html, cls }], rows, sort: { key, dir },
          rowKey: row -> id, rowH = 52, virtualAfter = 150, onRow(row, ev), onSort({ key, dir }), empty: html }
     -> { set(rows), sortBy(key, dir), destroy() }. Head buttons carry aria-sort; rows keep their order for screen readers. */
  function table(el, o = {}) {
    const T = { rows: o.rows || [], sort: o.sort || null, start: 0, end: 0 }, rowH = o.rowH || 52, VA = o.virtualAfter ?? 150, key = o.rowKey || ((r, i) => i);
    const val = (c, r) => (c.sort ? c.sort(r) : r[c.key]);
    const sorted = () => { if (!T.sort) return T.rows; const c = o.cols.find(x => x.key === T.sort.key); if (!c) return T.rows; const d = T.sort.dir === 'asc' ? 1 : -1;
      return [...T.rows].sort((a, b) => { const x = val(c, a), y = val(c, b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * d }) };
    let list = [];
    const head = () => `<thead><tr>${o.cols.map(c => { const on = T.sort?.key === c.key, dir = on ? (T.sort.dir === 'asc' ? 'ascending' : 'descending') : '';
      const lab = c.abbr ? `<abbr title="${esc(c.abbr)}">${esc(c.label)}</abbr>` : esc(c.label);
      return `<th scope="col" class="${c.num ? 'r ' : ''}${esc(c.cls || '')}"${dir ? ` aria-sort="${dir}"` : ''}>${c.sort || c.sortable ? `<button type="button" data-dt-sort="${esc(c.key)}">${lab}${on ? `<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="${T.sort.dir === 'asc' ? 'M1 7h8L5 2z' : 'M1 3h8L5 8z'}"/></svg>` : ''}</button>` : lab}</th>` }).join('')}</tr></thead>`;
    const tr = (r, i) => `<tr data-dt-row="${esc(String(key(r, i)))}">${o.cols.map((c, j) => { const tag = j === 0 && o.rowHeader !== false ? 'th scope="row"' : 'td'; return `<${tag} class="${c.num ? 'r num ' : ''}${esc(c.cls || '')}"${c.label ? ` data-k="${esc(c.label)}"` : ''}>${c.cell ? c.cell(r) : esc(r[c.key] ?? '–')}</${tag.split(' ')[0]}>` }).join('')}</tr>`;
    const virtual = () => list.length > VA;
    const body = () => {
      const tb = el.querySelector('tbody'); if (!tb) return;
      if (!virtual()) { tb.innerHTML = list.map(tr).join(''); return }
      const box = el.querySelector('table').getBoundingClientRect(), view = innerHeight, from = Math.max(0, Math.floor(-box.top / rowH) - 10), to = Math.min(list.length, from + Math.ceil(view / rowH) + 20);
      if (from === T.start && to === T.end && tb.children.length) return; T.start = from; T.end = to;
      const pad = (n, cls) => n > 0 ? `<tr class="kit-dt-pad ${cls}" aria-hidden="true"><td colspan="${o.cols.length}" style="height:${n * rowH}px"></td></tr>` : '';
      tb.innerHTML = pad(from, 'top') + list.slice(from, to).map((r, i) => tr(r, from + i)).join('') + pad(list.length - to, 'bot');
    };
    const draw = () => {
      list = sorted();
      if (!list.length) { el.innerHTML = o.empty || (window.flKit ? state({ kind: 'empty', title: 'Nothing to show', body: 'Nothing matches yet.' }) : ''); return }
      el.innerHTML = `<div class="kit-tw kit-dt-w"><table class="kit-table kit-dt"${virtual() ? ` aria-rowcount="${list.length + 1}"` : ''}>${o.caption ? `<caption class="sr-only">${esc(o.caption)}</caption>` : ''}${head()}<tbody></tbody></table></div>`;
      T.start = T.end = -1; body();
    };
    let raf = 0; const onScroll = () => { if (!virtual() || raf) return; raf = requestAnimationFrame(() => { raf = 0; if (el.isConnected) body() }) };
    const onClick = ev => {
      const b = ev.target.closest('[data-dt-sort]'); if (b && el.contains(b)) { const k = b.dataset.dtSort, dir = T.sort?.key === k && T.sort.dir === 'desc' ? 'asc' : 'desc'; T.sort = { key: k, dir }; o.onSort?.(T.sort); draw(); el.querySelector(`[data-dt-sort="${CSS.escape(k)}"]`)?.focus(); return }
      const row = ev.target.closest('[data-dt-row]'); if (row && o.onRow) { const id = row.dataset.dtRow, r = list.find((x, i) => String(key(x, i)) === id); if (r) o.onRow(r, ev) }
    };
    el.addEventListener('click', onClick); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll, { passive: true });
    draw();
    return { set(rows) { T.rows = rows || []; draw() }, sortBy(k, dir = 'desc') { T.sort = k ? { key: k, dir } : null; draw() }, rows: () => list,
      destroy() { el.removeEventListener('click', onClick); removeEventListener('scroll', onScroll); removeEventListener('resize', onScroll) } };
  }
  /* a loading panel that never hangs: a skeleton the size of what will arrive, then after 8 s the slow state with Try
     again (states.js rules). Returns done(): call it when the data is in (it only stops the clock; draw as usual).
     o: { kind, n, slowAfter = 8000, title, body, retry: () => void } */
  function wait(el, o = {}) {
    if (!el) return () => {};
    el.setAttribute('aria-busy', 'true');
    el.innerHTML = `<p class="sr-only" role="status">${esc(o.say || 'Loading')}</p>${skel(o.kind || 'line', o.n || 3)}`;
    const t = setTimeout(() => {
      if (!el.isConnected || el.getAttribute('aria-busy') !== 'true') return;
      el.setAttribute('aria-busy', 'false');
      el.innerHTML = state({ kind: 'slow', title: o.title || 'This is taking longer than usual', body: o.body || 'It usually arrives in a few seconds.', action: o.retry ? { label: 'Try again', attrs: 'data-kit-retry' } : null });
      if (o.retry) el.querySelector('[data-kit-retry]')?.addEventListener('click', () => o.retry(), { once: true });
    }, o.slowAfter ?? 8000);
    return () => { clearTimeout(t); el.setAttribute('aria-busy', 'false') };
  }
  /* a tab bar that scrolls sideways when the tabs do not fit, with a fade on the side that has more (shell.js keeps the
     fades and brings the chosen tab into view). o: { items: [[key, label]], on, label, attr = 'data-tab', id } */
  function tabs(o = {}) {
    const attr = o.attr || 'data-tab';
    return `<div class="kit-tabs" role="tablist"${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.id ? ` id="${esc(o.id)}"` : ''}>${(o.items || []).map(([k, l]) => `<button type="button" role="tab" class="kit-tab${k === o.on ? ' on' : ''}" aria-selected="${k === o.on}" ${attr}="${esc(k)}">${esc(l)}</button>`).join('')}</div>`;
  }
  /* a number that counts up to its value once, the first time it is drawn (never again, never with reduced motion).
     Put data-kit-count="62.5" (and data-kit-dec="1", data-kit-suffix="%") on an element whose text is the final value. */
  /* No count-ups (Erez, Dec 11: "Remove any count-up animations"): numbers are drawn at their value. Kept as a no-op
     so every caller keeps working; it only marks the numbers as done. */
  function countUp(root = document) {
    root.querySelectorAll?.('[data-kit-count]:not([data-kit-counted])').forEach(n => { n.dataset.kitCounted = '1' });
  }


  /* ======================= the editorial chart system (Erez, Dec 11) =======================
     One set of outcome words, colours and one tooltip for every chart. A game against a line is a hit ('o'), a miss
     ('u'), a push ('p', on the line: never counted as either) or neutral ('n': no line, or no side chosen). Under is
     handled by the side: on an Under, a game below the line is the hit. Historical counts are described as counts
     ("7/10 over 3.5"), never as the chance of the next game. Nothing is drawn that was not observed. */
  const OUTC = { o: 'is-hit', u: 'is-miss', p: 'is-push', n: 'is-none' };
  const sideOf = s => s === 'under' ? 'under' : s === 'over' ? 'over' : null;
  const outcomeOf = (v, line, side) => line == null || !isFinite(line) || !sideOf(side) ? 'n' : +v === +line ? 'p' : (+v > +line) === (side === 'over') ? 'o' : 'u';
  // "Over 27.5 by 3.5 · hit", "Under 27.5 by 1 · miss", "Push at 27.5"; with no side chosen only where it landed
  function vsLine(v, line, side) {
    if (line == null || !isFinite(line) || v == null || !isFinite(v)) return '';
    const d = Math.round((v - line) * 10) / 10, k = outcomeOf(v, line, side);
    if (d === 0) return `Push at ${fmt(line)}`;
    const where = `${d > 0 ? 'Over' : 'Under'} ${fmt(line)} by ${fmt(Math.abs(d))}`;
    return k === 'n' ? where : `${where} · ${k === 'o' ? 'hit' : 'miss'}`;
  }
  const oppOf = g => (g.home === false ? '@' : g.home === true ? 'vs ' : '') + (g.oppAbbr || String(g.opp || '').slice(0, 3).toUpperCase());
  const dayOf = d => { const t = d ? new Date(d) : null; return t && !isNaN(t) ? t.toLocaleDateString([], { month: 'short', day: 'numeric' }) : '' };
  /* the one tooltip: date, opponent and the game's result when the log carries it (g.res, e.g. "W 112–104"), the value
     and minutes, then where it landed against the line. Every chart and preview shows a game this way. */
  function tipBody(g, o = {}) {
    const has = o.line != null && isFinite(o.line);
    return `<span class="t-d">${esc([dayOf(g.date), oppOf(g), g.res].filter(Boolean).join(' · '))}</span>`
      + `<span class="t-v"><b>${fmt(g.v)}</b> ${esc(String(o.stat || '').toLowerCase())}${g.min != null && isFinite(g.min) ? ` <span class="t-m">· ${fmt(g.min)} min</span>` : ''}</span>`
      + (has ? `<span class="t-r ${OUTC[outcomeOf(g.v, +o.line, o.side)]}">${esc(vsLine(g.v, +o.line, o.side))}</span>` : '');
  }

  /* ---------- the compact preview: the last n outcomes as marks (Home cards, table rows) ----------
     outcomes({ games (newest first), line, side: 'over' | 'under', n = 10, stat, yes, focus = true, label = true })
     A row of short marks, oldest on the left: teal a hit, coral a miss, a hollow mark a push, neutral when no side is
     chosen. Beside it the count, "7/10 over 3.5" (pushes leave the count and are named). No axes, no line, no pills:
     it is a preview of a sequence. Each game's date, opponent, value, minutes and outcome show on hover, on tap and
     from the keyboard (focus the row, then the arrow keys); the whole sequence is in its text alternative. Fewer
     games than n: the marks it has. focus: false inside a button or link (no focusable inside a control). */
  function outcomes(o = {}) {
    const n = Math.max(1, +o.n || 10), line = +o.line, hasLine = o.line != null && isFinite(line), side = sideOf(o.side);
    const gs = (o.games || []).filter(g => g && g.v != null && isFinite(g.v)).slice(0, n).reverse();
    if (!gs.length) return `<span class="kit-oc is-empty"><span class="kit-oc-l">No games yet</span></span>`;
    const ks = gs.map(g => outcomeOf(g.v, hasLine ? line : null, side)), hit = ks.filter(k => k === 'o').length, push = ks.filter(k => k === 'p').length, dec = gs.length - push;
    const rated = hasLine && !!side, word = o.yes ? (side === 'under' ? 'no' : 'yes') : rated ? `${side} ${fmt(line)}` : '';
    const lab = rated ? `<b>${hit}/${dec}</b> ${esc(word)}${push ? `<small> · ${push} push${push > 1 ? 'es' : ''}</small>` : ''}` : `<b>Last ${gs.length}</b>`;
    const say = (g, k) => `${fmt(g.v)}${k === 'o' ? ' hit' : k === 'u' ? ' miss' : k === 'p' ? ' push' : ''}`;
    const alt = `${rated ? `${o.yes ? (side === 'under' ? 'No' : 'Yes') : side === 'over' ? 'Over' : 'Under'} ${o.yes ? '' : fmt(line) + ' '}in ${hit} of ${dec}${push ? `, ${push} on the line` : ''}` : `Last ${gs.length} games`}. Oldest first: ${gs.map((g, i) => say(g, ks[i])).join(', ')}.`;
    const data = esc(JSON.stringify({ g: gs.map(g => ({ v: g.v, opp: g.opp, oppAbbr: g.oppAbbr, home: g.home, date: g.date, min: g.min, res: g.res })), line: hasLine ? line : null, side, stat: o.stat || '' }));
    const marks = gs.map((g, i) => `<i class="kit-oc-m ${OUTC[ks[i]]}" data-i="${i}"></i>`).join('');
    return `<span class="kit-oc" data-oc="${data}"><span class="kit-oc-r" role="img"${o.focus === false ? '' : ' tabindex="0"'} aria-label="${esc(alt)}">${marks}</span>${o.label === false ? '' : `<span class="kit-oc-l" aria-hidden="true">${lab}</span>`}<span class="kit-gl-tip kit-oc-tip" hidden role="status" aria-live="polite"></span></span>`;
  }
  let ocOn = null, ocTouch = false;
  function ocTip(box, i) {
    if (!box) return; const tipEl = box.querySelector('.kit-oc-tip'); if (!tipEl) return;
    box.querySelectorAll('.kit-oc-m.on').forEach(m => m.classList.remove('on'));
    if (i == null) { tipEl.hidden = true; delete box.dataset.at; if (ocOn === box) ocOn = null; return }
    let d; try { d = JSON.parse(box.dataset.oc) } catch { return }
    const g = d.g[i], m = box.querySelector(`.kit-oc-m[data-i="${i}"]`); if (!g || !m) return;
    if (ocOn && ocOn !== box) ocTip(ocOn, null);
    m.classList.add('on'); tipEl.innerHTML = tipBody(g, d); tipEl.hidden = false;
    const r = m.getBoundingClientRect(), b = box.getBoundingClientRect();
    tipEl.style.left = (r.left - b.left + r.width / 2) + 'px'; tipEl.style.top = (r.top - b.top) + 'px';
    box.dataset.at = i; ocOn = box;
  }
  document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const m = e.target.closest?.('.kit-oc-m'); if (m) ocTip(m.closest('.kit-oc'), +m.dataset.i); else if (ocOn && !ocOn.contains(e.target)) ocTip(ocOn, null) }, { passive: true });
  document.addEventListener('pointerdown', e => {
    ocTouch = e.pointerType !== 'mouse'; const m = e.target.closest?.('.kit-oc-m');
    if (ocOn && (!m || m.closest('.kit-oc') !== ocOn)) ocTip(ocOn, null);
    if (m && ocTouch) ocTip(m.closest('.kit-oc'), +m.dataset.i);
  }, { passive: true, capture: true });
  // a tap on a mark shows that game; it does not also open the card or row the preview sits in
  document.addEventListener('click', e => { if (ocTouch && e.target.closest?.('.kit-oc-m')) { e.preventDefault(); e.stopPropagation() } }, true);
  document.addEventListener('keydown', e => {
    const r = e.target.closest?.('.kit-oc-r'); if (!r) return; const box = r.closest('.kit-oc'), n = box.querySelectorAll('.kit-oc-m').length, at = box.dataset.at == null ? n : +box.dataset.at;
    const to = e.key === 'ArrowLeft' ? Math.max(0, at - 1) : e.key === 'ArrowRight' ? Math.min(n - 1, at >= n ? n - 1 : at + 1) : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'Escape' ? null : undefined;
    if (to === undefined) return; e.preventDefault(); e.stopPropagation(); ocTip(box, to);
  });
  document.addEventListener('focusin', e => { const r = e.target.closest?.('.kit-oc-r'); if (r) { const box = r.closest('.kit-oc'); ocTip(box, box.querySelectorAll('.kit-oc-m').length - 1) } });
  document.addEventListener('focusout', e => { const r = e.target.closest?.('.kit-oc-r'); if (r) ocTip(r.closest('.kit-oc'), null) });
  addEventListener('scroll', () => { if (ocOn) ocTip(ocOn, null) }, { passive: true, capture: true });

  /* ---------- the aligned dot plot: splits on one shared 0 to 100% scale ----------
     dotplot({ rows: [{ key, label, sub, rate (0 to 1) | null, hit, dec }], overall (0 to 1), selected (key), min = 5,
               label (the group's name), select (rows are buttons with data-kit-dp="key" and aria-pressed) })
     Every row sits on the same axis, so the eye compares positions, not boxes. A thin vertical rule marks the overall
     hit rate across every row. Dots are neutral; the selected row's dot is gold. A row under min decided games has a
     hollow dot and says so. Each row prints its rate and count, so nothing is read from position or colour alone. */
  function dotplot(o = {}) {
    const rows = (o.rows || []).filter(Boolean), min = o.min ?? 5, ov = o.overall != null && isFinite(o.overall) ? Math.max(0, Math.min(1, +o.overall)) : null;
    if (!rows.length) return '';
    const pos = r => (Math.max(0, Math.min(1, r)) * 100).toFixed(2) + '%';
    const ref = ov == null ? '' : `<i class="kit-dp-ref" style="left:${pos(ov)}"></i>`;
    const head = `<div class="kit-dp-h" aria-hidden="true"><span></span><span class="kit-dp-ax"><i style="left:0">0%</i><i style="left:50%">50%</i><i style="left:100%">100%</i></span><span></span></div>`;
    const body = rows.map(r => {
      const has = r.rate != null && isFinite(r.rate) && (r.dec == null || r.dec > 0), few = has && r.dec != null && r.dec < min, on = o.selected != null && r.key === o.selected;
      const val = has ? `${pc(r.rate)}${r.dec != null ? ` <small>${r.hit}/${r.dec}</small>` : ''}` : '<small>No games</small>';
      const say = `${r.label}${r.sub ? `, ${r.sub}` : ''}: ${has ? `${pc(r.rate)}${r.dec != null ? `, ${r.hit} of ${r.dec}` : ''}${few ? ', few games' : ''}` : 'no games'}${ov != null && has ? `, ${r.rate > ov ? 'above' : r.rate < ov ? 'below' : 'level with'} ${String(o.overallLabel || 'all games').toLowerCase()} at ${pc(ov)}` : ''}`;
      const inner = `<span class="kit-dp-l">${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><span class="kit-dp-t" aria-hidden="true">${ref}${has ? `<i class="kit-dp-d" style="left:${pos(r.rate)}"></i>` : ''}</span><span class="kit-dp-v" aria-hidden="true">${val}</span>`;
      return `<li class="kit-dp-r${on ? ' is-on' : ''}${few ? ' is-few' : ''}${has ? '' : ' is-none'}">${o.select
        ? `<button type="button" class="kit-dp-b" data-kit-dp="${esc(r.key)}" aria-pressed="${on}" aria-label="${esc(say)}">${inner}</button>`
        : `<div class="kit-dp-b" role="listitem" aria-label="${esc(say)}">${inner}</div>`}</li>`;
    }).join('');
    const anyFew = rows.some(r => r.rate != null && isFinite(r.rate) && r.dec != null && r.dec > 0 && r.dec < min);
    const key = ov == null && !anyFew ? '' : `<p class="kit-dp-k" aria-hidden="true">${ov == null ? '' : `<span><i class="ref"></i>${esc(o.overallLabel || 'All games')} ${pc(ov)}</span>`}${anyFew ? `<span><i class="few"></i>Fewer than ${min} games</span>` : ''}</p>`;
    return `<div class="kit-dp"${o.label ? ` role="group" aria-label="${esc(o.label)}"` : ''}>${head}<ul class="kit-dp-rows"${o.select ? '' : ' role="list"'}>${body}</ul>${key}</div>`;
  }

  /* ---------- line movement: a step chart, only from timestamped lines ----------
     step({ points: [{ t (time), v (line) }], label = 'Line', w = 480, h = 140, now })
     A posted line holds until the next change, so it is drawn as steps, never as a curve between readings. Needs two
     or more timestamped readings; with fewer it returns '' (nothing to draw and nothing to invent). The current line
     is labelled at the right edge; the first and last times sit under the chart; each reading has its time on hover. */
  function step(o = {}) {
    const pts = (o.points || []).map(p => ({ t: +new Date(p.t), v: +p.v })).filter(p => isFinite(p.t) && isFinite(p.v)).sort((a, b) => a.t - b.t);
    if (pts.length < 2) return '';
    const W = Math.max(240, Math.round(o.w || 480)), H = Math.max(96, Math.round(o.h || 140)), padL = 8, padR = 84, padT = 14, padB = 26;
    const t0 = pts[0].t, last = pts[pts.length - 1], t1 = Math.max(o.now ? +new Date(o.now) : last.t, last.t);
    const lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v)), span = (hi - lo) || 1, ih = H - padT - padB;
    const x = t => padL + (t1 === t0 ? 1 : (t - t0) / (t1 - t0)) * (W - padL - padR), y = v => padT + ih - ((v - lo) / span) * ih * .8 - ih * .1;
    let d = `M${x(t0).toFixed(1)},${y(pts[0].v).toFixed(1)}`; pts.slice(1).forEach(p => { d += `H${x(p.t).toFixed(1)}V${y(p.v).toFixed(1)}` }); d += `H${x(t1).toFixed(1)}`;
    const tm = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const lab = o.label || 'Line', moved = last.v - pts[0].v;
    const alt = `${lab} moved from ${fmt(pts[0].v)} to ${fmt(last.v)}${moved ? ` (${moved > 0 ? 'up' : 'down'} ${fmt(Math.abs(moved))})` : ', where it started'} over ${pts.length} readings, ${tm(t0)} to ${tm(last.t)}.`;
    const grid = [...new Set([lo, hi])].map(v => `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ax" x="${W - padR + 8}" y="${(y(v) + 4).toFixed(1)}">${fmt(v)}</text>`).join('');
    const dots = pts.map(p => `<circle class="st-pt" cx="${x(p.t).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3"><title>${esc(`${fmt(p.v)} · ${tm(p.t)}`)}</title></circle>`).join('');
    const keep = esc(JSON.stringify({ points: pts.map(p => ({ t: p.t, v: p.v })), label: o.label, h: o.h, now: o.now ? +new Date(o.now) : null }));
    return `<figure class="kit-stepchart" data-kfk="step" data-kfw="${W}" data-kfo="${keep}"><svg class="kit-step-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}">${grid}<path class="st-ln" d="${d}"/>${dots}`
      + `<text class="st-now" x="${W - 2}" y="${(y(last.v) - 8).toFixed(1)}" text-anchor="end">${esc(lab)} ${fmt(last.v)}</text>`
      + `<text class="ax d" x="${padL}" y="${H - 6}">${esc(tm(t0))}</text><text class="ax d" x="${W - padR}" y="${H - 6}" text-anchor="end">${esc(tm(t1))}</text></svg></figure>`;
  }

  /* ---------- distribution: every observation as one dot, stacked by value ----------
     dist({ values: [numbers], line, side, stat, min = 8, w = 480 })
     Drawn only with enough real observations (min); otherwise ''. Each game is one dot, stacked in equal-width columns
     along the value axis, so the picture is the observations themselves: no curve, no smoothing, no density guessed
     between them. The line is the thin gold rule. Dots are teal on the chosen side, coral on the other, neutral on the
     line, and all neutral when no side is chosen. */
  function dist(o = {}) {
    const vs = (o.values || []).map(Number).filter(v => isFinite(v)), min = o.min ?? 8;
    if (vs.length < min) return '';
    const line = +o.line, hasLine = o.line != null && isFinite(line), side = sideOf(o.side);
    const lo0 = Math.min(...vs, hasLine ? line : Infinity), hi0 = Math.max(...vs, hasLine ? line : -Infinity), range = hi0 - lo0 || 1;
    const ints = vs.every(v => Number.isInteger(v)), bw = ints && range <= 40 ? 1 : [.5, 1, 2, 5, 10, 20, 50].find(s => range / 24 <= s) || 100;
    /* no column straddles the line, so every dot sits on its own side of it: whole numbers get a column each, centred
       on the value (a push sits on a whole-number line); otherwise the column edges are laid out from the line */
    const centred = ints && bw === 1, e0 = centred ? -.5 : hasLine ? line : 0, kOf = v => Math.floor((v - e0) / bw + 1e-9);
    const ks = vs.map(kOf), k0 = Math.min(...ks, hasLine ? kOf(line) : Infinity), k1 = Math.max(...ks, hasLine ? kOf(line) : -Infinity), cols = k1 - k0 + 1;
    const stacks = Array.from({ length: cols }, () => []);
    vs.map((v, i) => [v, ks[i]]).sort((a, b) => a[0] - b[0]).forEach(([v, k]) => stacks[k - k0].push(v));
    const W = Math.max(240, Math.round(o.w || 480)), padL = 8, padR = 8, padB = 26, cw = (W - padL - padR) / cols, tall = Math.max(...stacks.map(s => s.length));
    const r = Math.max(1.5, Math.min(7, cw / 2 - 1, (240 - 26 - padB) / (tall * 2.4))), H = Math.max(72, Math.min(240, Math.round(tall * (r * 2 + 1.5) + 26 + padB)));
    const cx = i => padL + cw * (i + .5), xv = v => padL + ((v - e0) / bw - k0) * cw;
    const dots = stacks.map((s, i) => s.map((v, j) => `<circle class="ds-d ${OUTC[outcomeOf(v, hasLine ? line : null, side)]}" cx="${cx(i).toFixed(1)}" cy="${(H - padB - r - 1 - j * (r * 2 + Math.min(1.5, r * .4))).toFixed(1)}" r="${r.toFixed(1)}"/>`).join('')).join('');
    const sorted = vs.slice().sort((a, b) => a - b), med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    const above = hasLine ? vs.filter(v => v > line).length : 0, below = hasLine ? vs.filter(v => v < line).length : 0, on = vs.length - above - below;
    const alt = `${o.stat || 'Value'} in ${vs.length} games: lowest ${fmt(sorted[0])}, median ${fmt(med)}, highest ${fmt(sorted[sorted.length - 1])}.${hasLine ? ` ${above} over ${fmt(line)}, ${below} under${on ? `, ${on} on the line` : ''}.` : ''}`;
    // the lowest and highest games are labelled under their own columns (kept inside the chart, never on top of each other)
    const half = t => String(t).length * 3.5 + 2, at = (v, t) => Math.min(W - half(t), Math.max(half(t), cx(kOf(v) - k0)));
    const tLo = fmt(sorted[0]), tHi = fmt(sorted[sorted.length - 1]), xLo = at(sorted[0], tLo), xHi = at(sorted[sorted.length - 1], tHi);
    const ends = `<text class="ax" x="${xLo.toFixed(1)}" y="${H - 8}" text-anchor="middle">${tLo}</text>` + (tHi !== tLo && xHi - xLo > half(tLo) + half(tHi) + 6 ? `<text class="ax" x="${xHi.toFixed(1)}" y="${H - 8}" text-anchor="middle">${tHi}</text>` : '');
    const lx = hasLine ? xv(line) : 0;
    const keep = esc(JSON.stringify({ values: vs, line: hasLine ? line : null, side, stat: o.stat, min }));
    return `<figure class="kit-dist" data-kfk="dist" data-kfw="${W}" data-kfo="${keep}"><svg class="kit-dist-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}"><line class="base" x1="${padL}" x2="${W - padR}" y1="${H - padB}" y2="${H - padB}"/>`
      + (hasLine ? `<line class="ln" x1="${lx.toFixed(1)}" x2="${lx.toFixed(1)}" y1="18" y2="${H - padB}"/><text class="lnt" x="${Math.min(W - padR, Math.max(padL, lx)).toFixed(1)}" y="12" text-anchor="${lx > W - 60 ? 'end' : lx < 60 ? 'start' : 'middle'}">Line ${fmt(line)}</text>` : '')
      + `${dots}${ends}</svg></figure>`;
  }

  /* step and dist are drawn again at the width they show at (like the bar chart's fit), so their 12 px labels stay
     12 px on a phone and the marks keep their size */
  const REDRAW = { step, dist };
  if (window.ResizeObserver && window.MutationObserver) {
    const ro2 = new ResizeObserver(es => es.forEach(e => {
      const fig = e.target, k = fig.dataset.kfk, w = Math.floor(e.contentRect.width);
      if (!REDRAW[k] || w < 200 || Math.abs(w - (+fig.dataset.kfw || 0)) < 8) return;
      let o; try { o = JSON.parse(fig.dataset.kfo) } catch { return }
      const t = document.createElement('div'); t.innerHTML = REDRAW[k]({ ...o, w }); const svg = t.querySelector('svg'), old = fig.querySelector('svg');
      if (svg && old) { old.replaceWith(svg); fig.dataset.kfw = w }
    }));
    const watch2 = n => { if (n.nodeType !== 1) return; const list = n.matches?.('[data-kfk]') ? [n] : []; n.querySelectorAll?.('[data-kfk]').forEach(f => list.push(f)); list.forEach(f => { if (!f.dataset.kfObs) { f.dataset.kfObs = '1'; ro2.observe(f) } }) };
    const start2 = () => { watch2(document.body); new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(watch2))).observe(document.body, { childList: true, subtree: true }) };
    document.body ? start2() : document.addEventListener('DOMContentLoaded', start2);
  }

  /* flIcon(name, size = 16, o): the shell's own SVG icon (shell.js flShell.ic: one family, 1.8 px stroke, round joins) for
     small actions that used to be text characters (★ ☆ ▲ ▼ ✓ ✗ × ‹ ›; brief Part 5 "Icons"). 16 px for small actions.
       o.fill   a filled shape (a followed star)
       o.label  the icon carries meaning on its own: role="img" with that accessible name (otherwise aria-hidden)
       o.cls    extra class names
     Unknown names return ''; callers keep a visible text label beside the icon wherever the character carried meaning. */
  // the same paths as shell.js, for pages drawn before the shell script has run (soccer.js renders during its own load)
  const IC0 = { star: '<path d="M12 3l2.800 5.700 6.200.9-4.500 4.400 1.100 6.200L12 17.300l-5.600 2.900 1.100-6.200L3 9.600l6.200-.9z"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', trend: '<path d="M3 17l6-6 4 4 8-8"/>' };
  function icon(name, size = 16, o = {}) {
    const svg = window.flShell?.ic?.(name, size) || (IC0[name] ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC0[name]}</svg>` : ''); if (!svg) return '';
    let out = svg.replace('<svg ', `<svg class="fl-ico${o.cls ? ' ' + esc(o.cls) : ''}" style="flex:none;vertical-align:-0.15em" `);
    if (o.fill) out = out.replace('fill="none"', 'fill="currentColor"');
    if (o.label) out = out.replace('aria-hidden="true"', `role="img" aria-label="${esc(o.label)}"`);
    return out;
  }
  window.flIcon = icon;

  window.flKit = { icon, tone, hr, windows, strip, bar, versus, bars, chart, compact, lineLab, skel, cacheFirst, updated, state, empty, pc, fmt, reduced, reliability, calGap, spark,
    face, initials, streak, streakOf, conf, mvm, filterBar, table, wait, countUp, tabs, outcomes, dotplot, step, dist, tipBody, vsLine, outcomeOf };
})();
