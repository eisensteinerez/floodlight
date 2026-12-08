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
     flKit.lineLab(el, o)             -> strip + chart + a line slider, wired: move the line and both follow
     flKit.skel(kind, n)              -> skeleton blocks the size of what will arrive
     flKit.state(o)                   -> empty, slow or failed: { kind, title, body, action: { label, attrs }, inline, center }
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

  window.flKit = { tone, hr, windows, strip, bar, chart, lineLab, skel, state, pc, fmt, reduced };
})();
