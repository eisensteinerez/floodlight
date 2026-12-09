/* Floodlight · the kit (design system v2): the shared pieces a research screen is built from, drawn from the --k-*
   tokens (tokens.css) and the .kit-* styles (themes.css). Every page that shows a line, a hit rate or a game log uses
   these, so the player page, the Prop explorer, Predictions and the styleguide (#/styleguide) look and read the same.
   Hit rates come from flLabCore.splits (the Lab's own count: pushes leave the rate, n counts games), never a copy.
     flKit.tone(rate)                 -> 'is-hit2' | 'is-hit' | 'is-even' | 'is-miss' | 'is-miss2' | 'is-none'
     flKit.hr(win, label)             -> a hit-rate chip: "L10 70% 7/10"
     flKit.windows(games, o)          -> [{ key, label, short, hit, n, dec, rate }] for L5, L10, L20, vs opponent, season
     flKit.strip(wins)                -> the five windows side by side
     flKit.bar(o)                     -> a stat bar: { label, value, max, mark, tone, text, sub }
     flKit.chart(o)                   -> the game-log chart (SVG with a text alternative): { games, line, side, stat, n }
     flKit.spark(o)                   -> a row-size sparkline of the last n games against the line: { games, line, side, n, w, h }
     flKit.lineLab(el, o)             -> strip + chart + a line slider, wired: move the line and both follow
     flKit.miniBars(games, line, side, o) -> a small bar chart of the last games against the line (cards and table rows):
                                         o: { n: 10, w: 120, h: 34, hi: games drawn at full strength (a streak) }
     flKit.skel(kind, n)              -> skeleton blocks the size of what will arrive
     flKit.state(o)                   -> empty, slow or failed: { kind, title, body, action: { label, attrs }, inline, center }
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

  /* ---------- the game-log chart ---------- */
  const niceMax = v => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p };
  const day = d => { const t = d ? new Date(d) : null; return t && !isNaN(t) ? t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '' };
  function chart(o) {
    const over = o.side !== 'under', line = +o.line, N = Math.min(o.n || 15, 20);
    const gs = (o.games || []).filter(g => g && g.v != null && isFinite(g.v)).slice(0, N).reverse();   // oldest on the left
    if (!gs.length) return `<p class="kit-meta">No games on record yet.</p>`;
    const W = Math.max(300, Math.round(o.w || 640)), H = W < 480 ? 200 : 220, padL = 32, padR = 44, padT = 18, padB = 34, iw = W - padL - padR, ih = H - padT - padB;
    const top = niceMax(Math.max(line || 0, ...gs.map(g => g.v)) * 1.08), y = v => padT + ih - (v / top) * ih;
    const slot = iw / gs.length, bw = Math.min(24, Math.max(6, slot * .62));
    const ticks = [0, top / 2, top];
    const kind = g => g.v === line ? 'p' : (g.v > line) === over ? 'o' : 'u';
    const word = k => k === 'p' ? 'on the line' : k === 'o' ? (over ? 'over, a hit' : 'under, a hit') : (over ? 'under, a miss' : 'over, a miss');
    const stat = o.stat || 'value';
    const lab = g => `${g.home === false ? 'at' : 'vs'} ${g.oppAbbr || g.opp || 'opponent'}${g.date ? ', ' + day(g.date) : ''}`;
    const show = new Set([gs.length - 1, gs.reduce((b, g, i) => g.v > gs[b].v ? i : b, 0)]);   // label the latest game and the best one, not every bar
    const bars = gs.map((g, i) => {
      const x = padL + slot * i + (slot - bw) / 2, yy = y(Math.max(g.v, 0)), h = Math.max(2, padT + ih - yy), k = kind(g), r = Math.min(4, bw / 2);
      const path = `M${x},${padT + ih}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + bw - r}Q${x + bw},${yy} ${x + bw},${yy + r}V${padT + ih}Z`;
      const every = Math.ceil(gs.length / Math.max(4, Math.floor(iw / 56))), showAx = (gs.length - 1 - i) % every === 0;
      return `<g class="hit" data-i="${i}"><rect class="hb" x="${padL + slot * i}" y="${padT}" width="${slot}" height="${ih}"/><path class="bar ${k}" d="${h <= 2 ? `M${x},${padT + ih - 2}h${bw}v2h-${bw}Z` : path}"/>
        ${show.has(i) ? `<text class="vl" x="${x + bw / 2}" y="${yy - 6}" text-anchor="middle">${fmt(g.v)}</text>` : ''}
        ${showAx ? `<text class="ax" x="${x + bw / 2}" y="${H - 18}" text-anchor="middle">${esc(g.oppAbbr || (g.opp || '').slice(0, 3).toUpperCase())}</text><text class="ax" x="${x + bw / 2}" y="${H - 5}" text-anchor="middle">${esc(day(g.date))}</text>` : ''}</g>`;
    }).join('');
    const ly = y(line);
    const lineEl = isFinite(line) ? `<line class="ln" x1="${padL - 4}" x2="${W - padR + 4}" y1="${ly}" y2="${ly}"/><rect class="lnbg" x="${W - padR + 6}" y="${ly - 9}" width="${padR - 6}" height="18" rx="4"/><text class="lnl" x="${W - padR + 8}" y="${ly + 4}">${fmt(line)}</text>` : '';
    const grid = ticks.map(t => `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${padL - 6}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('');
    const hits = gs.filter(g => kind(g) === 'o').length, pushes = gs.filter(g => kind(g) === 'p').length;
    const sum = `${stat}, last ${gs.length} games, against a line of ${fmt(line)}: ${over ? 'over' : 'under'} in ${hits} of ${gs.length - pushes}${pushes ? `, ${pushes} on the line` : ''}.`;
    const rows = gs.slice().reverse().map(g => `<tr><td>${esc(lab(g))}</td><td>${fmt(g.v)}</td><td>${word(kind(g))}</td></tr>`).join('');
    return `<div class="kit-gl" data-kit-chart><div class="kit-gl-wrap"><svg class="kit-gl-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(sum)} Use the arrow keys to read each game." tabindex="0" focusable="true" data-games='${esc(JSON.stringify(gs.map(g => [g.v, lab(g), kind(g)])))}' data-line="${line}" data-over="${over ? 1 : 0}" data-stat="${esc(stat)}">
        <title>${esc(sum)}</title>${grid}${bars}${lineEl}</svg><div class="kit-gl-tip" hidden role="status" aria-live="polite"></div></div>
      <ul class="kit-gl-key" aria-hidden="true"><li><i class="o"></i>${over ? 'Over' : 'Under'} the line</li><li><i class="u"></i>${over ? 'Under' : 'Over'} the line</li><li><i class="l"></i>The line, ${fmt(line)}</li></ul>
      <details class="kit-gl-tbl"><summary class="kit-meta">Show as a table</summary><table class="kit-table"><thead><tr><th scope="col">Game</th><th scope="col" class="n">${esc(stat)}</th><th scope="col">Against ${fmt(line)}</th></tr></thead><tbody>${rows.replace(/<td>(\d[\d.]*)<\/td>/g, '<td class="n">$1</td>')}</tbody></table></details></div>`;
  }
  /* the tooltip and the arrow keys: one listener for every chart on the page */
  function tip(svg, i) {
    const tipEl = svg.parentElement.querySelector('.kit-gl-tip'); if (!tipEl) return;
    if (i == null) { tipEl.hidden = true; svg.querySelectorAll('.hit.on').forEach(g => g.classList.remove('on')); return }
    let gs; try { gs = JSON.parse(svg.dataset.games) } catch { return }
    const g = gs[i]; if (!g) return;
    const node = svg.querySelector(`.hit[data-i="${i}"]`), r = node.querySelector('.bar').getBoundingClientRect(), box = svg.parentElement.getBoundingClientRect();
    svg.querySelectorAll('.hit.on').forEach(x => x.classList.remove('on')); node.classList.add('on');
    const word = g[2] === 'p' ? 'On the line' : g[2] === 'o' ? 'Over' : 'Under';
    tipEl.innerHTML = `<b>${fmt(g[0])}</b> ${esc(svg.dataset.stat)} · ${esc(g[1])} · ${word}`;
    tipEl.hidden = false; tipEl.style.left = Math.max(60, Math.min(box.width - 60, r.left - box.left + r.width / 2)) + 'px'; tipEl.style.top = (r.top - box.top) + 'px';
    svg.dataset.at = i;
  }
  document.addEventListener('pointerover', e => { const h = e.target.closest?.('.kit-gl-svg .hit'); if (h) tip(h.ownerSVGElement, +h.dataset.i) });
  document.addEventListener('pointerout', e => { const s = e.target.closest?.('.kit-gl-svg'); if (s && !s.contains(e.relatedTarget)) tip(s, null) });
  document.addEventListener('keydown', e => {
    const s = e.target.closest?.('.kit-gl-svg'); if (!s) return;
    const n = s.querySelectorAll('.hit').length, at = s.dataset.at == null ? n : +s.dataset.at;
    const to = e.key === 'ArrowLeft' ? Math.max(0, at - 1) : e.key === 'ArrowRight' ? Math.min(n - 1, at >= n ? n - 1 : at + 1) : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'Escape' ? null : undefined;
    if (to === undefined) return; e.preventDefault(); tip(s, to);
  });
  document.addEventListener('focusout', e => { const s = e.target.closest?.('.kit-gl-svg'); if (s) tip(s, null) });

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
      const ch = el.querySelector('[data-kl="chart"]'); ch.innerHTML = chart({ ...o, games: gs, line: v, w: ch.clientWidth || o.w });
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

  /* ---------- the mini bar chart: the last games against the line, small enough for a card or a table row ----------
     Oldest on the left. A bar that cleared the side is the hit colour, one that didn't the miss colour, one on the line
     neutral; the line is a dashed rule in the line colour. o.hi draws only the newest hi bars at full strength (a streak).
     An image with every value in its label, so it never says anything by colour alone. */
  function miniBars(games, line, side = 'over', o = {}) {
    const xs = (games || []).filter(g => g && g.v != null && isFinite(g.v)).slice(0, o.n || 10).reverse(); if (!xs.length) return '';
    line = +line;
    const W = o.w || 120, H = o.h || 34, gap = 2, bw = Math.max(3, (W - gap * (xs.length - 1)) / xs.length), top = Math.max(line, ...xs.map(g => g.v)) * 1.1 || 1;
    const y = v => H - Math.max(1.5, (v / top) * H), over = side !== 'under', hi = o.hi ?? xs.length;
    let hits = 0;
    const marks = xs.map((g, i) => { const k = g.v === line ? 'p' : (g.v > line) === over ? 'o' : 'u'; if (k === 'o') hits++;
      const yy = y(Math.max(0, g.v)); return `<rect class="kit-mb-b ${k}${xs.length - i > hi ? ' dim' : ''}" x="${(i * (bw + gap)).toFixed(1)}" y="${yy.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - yy).toFixed(1)}" rx="1.5"/>` }).join('');
    const dec = xs.filter(g => g.v !== line).length;
    const label = `Last ${xs.length} games against ${fmt(line)}: ${over ? 'over' : 'under'} in ${hits} of ${dec}. Values, oldest first: ${xs.map(g => fmt(g.v)).join(', ')}.`;
    return `<svg class="kit-mb" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>${marks}<line class="kit-mb-l" x1="0" x2="${W}" y1="${y(line).toFixed(1)}" y2="${y(line).toFixed(1)}"/></svg>`;
  }


  /* states: one component each for empty, slow and failed. It replaces the content it describes (never stacks above
     content that loaded). kind: 'empty' | 'slow' | 'error'; title says what happened, body why and when; one action. */
  const ICON = {
    empty: '<path d="M4 7h16M4 12h10M4 17h6"/>',
    slow: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    error: '<path d="M12 4 3 20h18L12 4z"/><path d="M12 10v4M12 17.5v.5"/>' };
  function state(o = {}) {
    const k = ICON[o.kind] ? o.kind : 'empty', role = k === 'empty' ? '' : ' role="status"';
    const act = (o.actions || (o.action ? [o.action] : [])).map((a, i) => `<button type="button" class="bt sm${i ? ' ghost' : ''}" ${a.attrs || ''}>${esc(a.label)}</button>`).join('');
    return `<div class="kit-state is-${k}${o.inline ? ' is-inline' : ''}${o.center ? ' is-center' : ''}"${role}><span class="kit-state-i" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg></span>
      <b>${esc(o.title || '')}</b>${o.body ? `<p>${esc(o.body)}</p>` : ''}${act ? `<div class="kit-state-a">${act}</div>` : ''}</div>`;
  }

  function skel(kind = 'line', n = 1, w) {
    return Array.from({ length: n }, (_, i) => `<span class="kit-skel is-${kind}" aria-hidden="true"${w ? ` style="width:${Array.isArray(w) ? w[i % w.length] : w}"` : ''}></span>`).join('');
  }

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
     o: { games (newest first), line, side, n = 10, w = 90, h = 30 } -> SVG markup, or '' with fewer than 3 games */
  function spark(o = {}) {
    const n = o.n || 10, W = o.w || 90, H = o.h || 30, line = +o.line, over = o.side !== 'under';
    const gs = (o.games || []).filter(g => g && g.v != null && isFinite(g.v)).slice(0, n).reverse(); if (gs.length < 3 || !isFinite(line)) return '';
    const top = Math.max(line * 1.35, ...gs.map(g => g.v)) || 1, bw = W / n, res = g => g.v === line ? 'push' : (over ? g.v > line : g.v < line) ? 'hit' : 'miss';
    const hit = gs.filter(g => res(g) === 'hit').length, dec = gs.filter(g => res(g) !== 'push').length, ly = (H - line / top * (H - 2)).toFixed(1);
    const say = `Last ${gs.length} games: ${over ? 'over' : 'under'} ${fmt(line)} in ${hit} of ${dec}`;
    return `<svg class="kit-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMinYMid meet" role="img" aria-label="${esc(say)}">${gs.map((g, i) => {
      const h = Math.max(2, g.v / top * (H - 2)); return `<rect class="${res(g)}" x="${((i + n - gs.length) * bw + 1).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"/>` }).join('')}<line x1="0" x2="${W}" y1="${ly}" y2="${ly}"/></svg>`;
  }
  window.flKit = { tone, hr, windows, strip, bar, chart, lineLab, skel, state, pc, fmt, reduced, reliability, calGap, spark, miniBars };
})();
