/* Floodlight · share a pick, its evidence, a game or a player's research graphic as a picture.
   The picture is drawn here, on a canvas, in the theme you are using (its own colours and type, read from the page),
   with the Floodlight mark in the corner. Nothing is uploaded anywhere: the phone's share sheet gets the file where the
   browser offers one (navigator.share with files); everywhere else the PNG downloads.
   Picks are labelled as research on the picture itself, the same as on the site. */
(() => {
  const W = 1200, H = 630, PAD = 64;
  const css = (n, el = document.documentElement) => getComputedStyle(el).getPropertyValue(n).trim();
  // a colour token can be a gradient in some themes: take its first colour, or the fallback
  const solid = (v, fb) => { if (!v) return fb; if (!/gradient|url\(/.test(v)) return v; const m = v.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/i); return m ? m[0] : fb };

  function theme() {
    const brand = document.querySelector('.tb-brand b'), bs = brand ? getComputedStyle(brand) : null;
    return {
      bg: solid(css('--bg'), '#0A0D12'), panel: solid(css('--surface'), '#121821'), text: solid(css('--text'), '#F2EFE8'), text2: solid(css('--text-2'), '#C9CED8'),
      muted: solid(css('--muted'), '#A9B1BF'), accent: solid(css('--accent'), '#F5C451'), fill: solid(css('--accent-fill'), '#F5C451'), live: solid(css('--live'), '#FF6B57'),
      border: solid(css('--border-2'), 'rgba(255,255,255,.2)'), good: solid(css('--good'), '#7FCB5A'), bad: solid(css('--bad'), '#FF8FAB'),
      // whole family lists, so a face that has not loaded falls back to the theme's own generic family, never to a serif
      display: css('--font-display') || 'sans-serif', body: css('--font-body') || 'sans-serif', dw: css('--display-weight') || '800',
      brandFont: bs ? `${bs.fontStyle === 'italic' ? 'italic ' : ''}${bs.fontWeight} 34px ${bs.fontFamily}` : `800 34px ${css('--font-display') || 'sans-serif'}`,
      brandUpper: bs?.textTransform === 'uppercase', name: window.flTheme?.name?.() || '',
    };
  }
  function wrap(ctx, text, maxW, maxLines) {
    const words = String(text || '').split(/\s+/), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w } }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (l && ctx.measureText(l + '…').width > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l.trimEnd() + '…' }
    return lines;
  }
  // the largest size (down to a floor) at which a line fits the width
  function fit(ctx, text, font, size, min, maxW) { let s = size; ctx.font = font(s); while (s > min && ctx.measureText(text).width > maxW) { s -= 2; ctx.font = font(s) } return s }

  /* o: { kicker, title, sub, stats: [[label, value, tone]], score: { a, b, sa, sb, status }, notes: [text], foot } */
  async function draw(o) {
    const T = theme();
    try { await Promise.all([`700 40px ${T.display}`, `600 20px ${T.body}`, T.brandFont].map(f => document.fonts.load(f))) } catch (e) { flLog('share', e) }
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
    const ctx = c.getContext('2d'); ctx.scale(2, 2); ctx.textBaseline = 'alphabetic';
    // ground, one lamp of the theme's accent from the top left, and a panel
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(140, -40, 10, 140, -40, 620); g.addColorStop(0, T.accent + ''); g.addColorStop(1, 'transparent');
    ctx.globalAlpha = .18; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    ctx.strokeStyle = T.border; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect?.(24, 24, W - 48, H - 48, 28); ctx.roundRect ? ctx.stroke() : ctx.strokeRect(24, 24, W - 48, H - 48);
    // the mark: the lamp dot and the wordmark, as the header draws them
    ctx.fillStyle = T.fill; ctx.beginPath(); ctx.arc(PAD + 8, PAD + 14, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = T.text; ctx.font = T.brandFont; ctx.fillText(T.brandUpper ? 'FLOODLIGHT' : 'Floodlight', PAD + 26, PAD + 26);
    if (o.kicker) { ctx.font = `600 20px ${T.body}`; ctx.fillStyle = T.text2; ctx.textAlign = 'right'; ctx.fillText(o.kicker, W - PAD, PAD + 24); ctx.textAlign = 'left' }
    let y = PAD + 120;
    if (o.score) {
      // a game: the two names either side, the score in the middle
      const s = o.score, mid = W / 2;
      ctx.font = `${T.dw} 96px ${T.display}`; ctx.fillStyle = T.text; ctx.textAlign = 'center';
      ctx.fillText(s.sa != null && s.sb != null ? `${s.sa}  –  ${s.sb}` : 'v', mid, y + 70);
      const nameFont = n => `${T.dw} ${n}px ${T.display}`, nw = 330;
      for (const [nm, x, al] of [[s.a, PAD, 'left'], [s.b, W - PAD, 'right']]) { ctx.textAlign = al; const sz = fit(ctx, nm, nameFont, 40, 22, nw); ctx.font = nameFont(sz); ctx.fillText(nm, x, y + 54) }
      ctx.textAlign = 'center'; ctx.font = `600 24px ${T.body}`; ctx.fillStyle = s.live ? T.live : T.text2; ctx.fillText(s.status || '', mid, y + 116); ctx.textAlign = 'left';
      y += 170;
    }
    if (o.title) {
      const tf = n => `${T.dw} ${n}px ${T.display}`; let sz = 64; ctx.font = tf(sz);
      let lines = wrap(ctx, o.title, W - PAD * 2, 2); while (sz > 40 && lines.some(l => ctx.measureText(l).width > W - PAD * 2)) { sz -= 4; ctx.font = tf(sz); lines = wrap(ctx, o.title, W - PAD * 2, 2) }
      ctx.fillStyle = T.text; for (const l of lines) { ctx.fillText(l, PAD, y); y += sz * 1.08 }
      y += 4;
    }
    if (o.sub) { ctx.font = `500 24px ${T.body}`; ctx.fillStyle = T.text2; for (const l of wrap(ctx, o.sub, W - PAD * 2, 2)) { ctx.fillText(l, PAD, y); y += 32 } }
    // stat tiles along one row
    const stats = (o.stats || []).filter(s => s && s[1] != null).slice(0, 4);
    if (stats.length) {
      y = Math.max(y + 24, H - PAD - 178); const gap = 18, tw = (W - PAD * 2 - gap * (stats.length - 1)) / stats.length;
      stats.forEach(([label, value, tone], i) => { const x = PAD + i * (tw + gap);
        ctx.fillStyle = T.panel; ctx.beginPath(); ctx.roundRect ? (ctx.roundRect(x, y, tw, 118, 18), ctx.fill()) : ctx.fillRect(x, y, tw, 118);
        ctx.font = `600 18px ${T.body}`; ctx.fillStyle = T.muted; ctx.fillText(label, x + 22, y + 34);
        const vf = n => `${T.dw} ${n}px ${T.display}`; ctx.font = vf(fit(ctx, String(value), vf, 54, 26, tw - 44));
        ctx.fillStyle = tone === 'good' ? T.good : tone === 'bad' ? T.bad : tone === 'accent' ? T.accent : T.text; ctx.fillText(String(value), x + 22, y + 94) });
    } else if (o.notes?.length) {
      ctx.font = `500 24px ${T.body}`; ctx.fillStyle = T.text2; y += 10; for (const n of o.notes.slice(0, 3)) for (const l of wrap(ctx, '• ' + n, W - PAD * 2, 1)) { ctx.fillText(l, PAD, y); y += 34 }
    }
    // the foot: research, not a guarantee, and when it was drawn
    ctx.font = `500 18px ${T.body}`; ctx.fillStyle = T.muted;
    ctx.fillText(o.foot || 'Research, not a guarantee.', PAD, H - 44);
    ctx.textAlign = 'right'; ctx.fillText(new Date().toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), W - PAD, H - 44); ctx.textAlign = 'left';
    return new Promise(r => c.toBlob(b => r(b), 'image/png'));
  }

  /* ---------- the research graphic (Dec 13 brief, Feature C): a player's stat, game by game, against a line ----------
     flShare.research(r, format) -> PNG Blob. format: 'square' (1080 x 1080), 'portrait' (1080 x 1350), 'landscape' (1600 x 900).
     r: { player, team, sport, stat ('Rebounds'), side 'over'|'under', line (number or null), lineSrc ('Sleeper line'),
          games: oldest first [{ date, oppAbbr, opp, home, v (null = did not play), live }], window ('Last 10 games'),
          at (when the game logs were read, ms), source ('ESPN game logs'), decimals, notation ('innings') }
     Only what it is given is drawn: no game, value or line is made up. The bars are the main chart's (flchart.js): the
     same three-stop outcome gradients from the theme's tokens, values above the bars, the dashed threshold with its
     value, date over opponent; a game not played is a dashed placeholder and is left out of the count. The counts come
     from flChart.summary, the one count every page shows, and are worded as history, never as a forecast. */
  const FORMATS = { square: [1080, 1080], portrait: [1080, 1350], landscape: [1600, 900] };
  async function research(r, format = 'square') {
    const [W, H] = FORMATS[format] || FORMATS.square, T = theme(), F = window.flChart;
    if (!F) throw new Error('flChart is needed for the research graphic');
    const tok = (n, fb) => solid(css(n), fb);
    const C = { hitT: tok('--fl-hit-top'), hitM: tok('--fl-hit-mid', tok('--fl-hit')), hitB: tok('--fl-hit-bot'), missT: tok('--fl-miss-top'), missM: tok('--fl-miss-mid', tok('--fl-miss')),
      missB: tok('--fl-miss-bot'), hit: tok('--fl-hit'), miss: tok('--fl-miss'), push: tok('--fl-push'), neuT: tok('--fl-neutral-top'), neuB: tok('--fl-neutral-bot'),
      line: tok('--fl-line'), tagBg: tok('--fl-line-tag-bg'), tagFg: tok('--fl-line-tag-fg'), grid: tok('--fl-grid'), axis: tok('--fl-axis'), surface2: tok('--surface-2', T.panel) };
    const mono = css('--font-mono') || 'monospace';
    try { await Promise.all([`700 64px ${T.display}`, `600 24px ${T.body}`, `600 24px ${mono}`, T.brandFont].map(f => document.fonts.load(f))) } catch (e) { window.flLog?.('share', e) }
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
    const ctx = c.getContext('2d'); ctx.scale(2, 2); ctx.textBaseline = 'alphabetic';
    const land = format === 'landscape', P = land ? 64 : 60, games = (r.games || []).filter(Boolean);
    const line = r.line == null || !isFinite(r.line) ? null : +r.line, side = r.side === 'under' ? 'under' : 'over';
    const s = F.summary(games, line, side), dp = r.decimals != null ? r.decimals : F.decimals(games.filter(g => !g.live));
    const vt = v => r.notation === 'innings' ? F.innings(v) : F.fmtValue(v, dp);
    // ground: the page colour and a quiet panel for the chart; no glow
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
    // the mark
    ctx.fillStyle = T.fill; ctx.beginPath(); ctx.arc(P + 8, P + 14, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = T.text; ctx.font = T.brandFont; ctx.fillText(T.brandUpper ? 'FLOODLIGHT' : 'Floodlight', P + 26, P + 26);
    ctx.font = `600 20px ${T.body}`; ctx.fillStyle = T.text2; ctx.textAlign = 'right'; ctx.fillText([r.sport, 'Player research'].filter(Boolean).join(' · '), W - P, P + 24); ctx.textAlign = 'left';
    // who and what
    let y = P + 112;
    const nf = n => `${T.dw} ${n}px ${T.display}`; ctx.font = nf(fit(ctx, r.player || '', nf, land ? 60 : 64, 36, W - P * 2)); ctx.fillStyle = T.text; ctx.fillText(r.player || '', P, y);
    y += 44; ctx.font = `500 26px ${T.body}`; ctx.fillStyle = T.text2;
    ctx.fillText([r.team, r.stat].filter(Boolean).join(' · '), P, y);
    // the numbers: history, worded as history
    y += 64;
    const dec = s.hit + s.miss, sw = side === 'under' ? 'Under' : 'Over';
    const big = line == null ? (s.n ? `Avg ${F.avg(s.avg)}` : 'No games yet') : `${s.hit} of ${dec}`;
    ctx.font = `${T.dw} 56px ${T.display}`; ctx.fillStyle = line == null ? T.text : dec && s.hit / dec >= .5 ? C.hit : C.miss; ctx.fillText(big, P, y);
    let bx = P + ctx.measureText(big).width + 20;
    ctx.font = `500 24px ${T.body}`; ctx.fillStyle = T.text2;
    if (line != null) { ctx.fillText(`${sw} ${F.num(line)}${r.lineSrc ? `, ${r.lineSrc} line` : ''}`, bx, y - 26); ctx.fillText(`${r.window || `Last ${s.n + s.dnp} games`}${s.n ? ` · avg ${F.avg(s.avg)}` : ''}`, bx, y + 2) }
    else ctx.fillText(r.window || '', bx, y - 12);
    // the chart
    const top = y + 44, foot = land ? 84 : 92, bottom = H - P - foot, xLab = 52;
    const plotL = P + 44, plotR = W - P - 84, plotT = top + 34, plotB = bottom - xLab, plotH = plotB - plotT;
    ctx.fillStyle = C.surface2; ctx.globalAlpha = .55; ctx.beginPath(); ctx.roundRect ? (ctx.roundRect(P - 16, top - 8, W - P * 2 + 32, bottom - top + 20, 18), ctx.fill()) : ctx.fillRect(P - 16, top - 8, W - P * 2 + 32, bottom - top + 20); ctx.globalAlpha = 1;
    const sc = F.scale(games.map(g => g.v), line, 4, plotH), yv = v => plotT + (sc.hi - v) / (sc.hi - sc.lo) * plotH;
    ctx.font = `500 20px ${mono}`; ctx.textAlign = 'right';
    for (const t of sc.ticks) { const yy = Math.round(yv(t)) + .5; ctx.strokeStyle = t === 0 ? T.border : C.grid; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(plotL, yy); ctx.lineTo(plotR, yy); ctx.stroke(); ctx.fillStyle = C.axis; ctx.fillText(F.num(t), plotL - 12, yy + 7) }
    ctx.textAlign = 'left';
    const n = Math.max(1, games.length), slot0 = (plotR - plotL) / n, gap = Math.max(4, Math.min(14, slot0 * .12)), bw = Math.min(slot0 - gap, 110), slot = bw + gap, gx = plotL + (plotR - plotL - n * slot) / 2 + gap / 2;
    const rad = bw >= 36 ? Math.min(10, Math.max(7, bw * .13)) : Math.min(6, Math.max(3, bw * .3)), y0 = yv(0), vfs = bw >= 44 ? 26 : bw >= 28 ? 22 : 18;
    const showDate = Math.ceil(64 / slot), showOpp = Math.ceil(56 / slot);
    games.forEach((g, i) => {
      const x = gx + i * slot, oc = g.v == null ? 'dnp' : g.live ? 'live' : F.outcome(g.v, line, side);
      if (g.v == null) {
        const h = Math.max(28, plotH * .14); ctx.setLineDash([6, 5]); ctx.strokeStyle = C.axis; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(x + 1, y0); ctx.lineTo(x + 1, y0 - h); ctx.lineTo(x + bw - 1, y0 - h); ctx.lineTo(x + bw - 1, y0); ctx.stroke(); ctx.setLineDash([]);
        ctx.font = `500 18px ${T.body}`; ctx.fillStyle = T.text2; ctx.textAlign = 'center'; ctx.fillText(F.absent ? F.absent(g) : 'DNP', x + bw / 2, y0 - h - 10); ctx.textAlign = 'left';
      } else {
        const yt = yv(g.v), neg = g.v < 0, h = Math.max(4, Math.abs(y0 - yt)), by = neg ? y0 : y0 - h;
        const gr = ctx.createLinearGradient(0, by, 0, by + h), stops = oc === 'hit' ? [C.hitT, C.hitM, C.hitB] : oc === 'miss' ? [C.missT, C.missM, C.missB] : oc === 'push' ? [C.push, C.push, C.axis] : [C.neuT, C.neuT, C.neuB];
        if (neg) stops.reverse();
        gr.addColorStop(0, stops[0]); gr.addColorStop(.46, stops[1]); gr.addColorStop(1, stops[2]); ctx.fillStyle = gr;
        const rr = Math.min(rad, h, bw / 2); ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, by, bw, h, neg ? [0, 0, rr, rr] : [rr, rr, 0, 0]); else ctx.rect(x, by, bw, h);
        ctx.fill();
        ctx.font = `600 ${vfs}px ${mono}`; ctx.textAlign = 'center'; ctx.fillStyle = oc === 'hit' ? C.hit : oc === 'miss' ? C.miss : oc === 'push' ? C.push : T.text;
        // like the main chart: a label the threshold would cross is lifted above it (dropped below it for negatives)
        let ty = neg ? y0 + h + vfs + 6 : by - 10;
        if (line != null) { const ly = yv(line); if (ly > ty - vfs - 4 && ly < ty + 6) ty = neg ? ly + vfs + 8 : ly - 10 }
        ctx.fillText(vt(g.v) + (g.live ? '*' : ''), x + bw / 2, ty); ctx.textAlign = 'left';
      }
      const fromEnd = games.length - 1 - i, d = (() => { const t = new Date(String(g.date || '').replace(/T00:00(:00)?$/, 'T12:00')); return isNaN(t) ? '' : `${String(t.getMonth() + 1).padStart(2, '0')}/${String(t.getDate()).padStart(2, '0')}` })();
      ctx.textAlign = 'center';
      if (fromEnd % showDate === 0) { ctx.font = `400 18px ${mono}`; ctx.fillStyle = C.axis; ctx.fillText(g.live ? 'Live' : d, x + bw / 2, plotB + 26) }
      if (fromEnd % showOpp === 0) { ctx.font = `500 18px ${T.body}`; ctx.fillStyle = T.text2; ctx.fillText(`${g.home === false ? '@' : ''}${g.oppAbbr || String(g.opp || '').slice(0, 3).toUpperCase()}`, x + bw / 2, plotB + 50) }
      ctx.textAlign = 'left';
    });
    if (line != null) {   // the threshold: dashed, across every bar, its value in a tag inside the chart on the right
      const ly = Math.round(yv(line)) + .5; ctx.setLineDash([12, 8]); ctx.strokeStyle = C.line; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(plotL, ly); ctx.lineTo(plotR + 6, ly); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = `600 22px ${mono}`; const lt = F.num(line), tw = ctx.measureText(lt).width + 22;
      ctx.fillStyle = C.tagBg; ctx.beginPath(); ctx.roundRect ? (ctx.roundRect(plotR + 10, ly - 17, tw, 34, 8), ctx.fill()) : ctx.fillRect(plotR + 10, ly - 17, tw, 34);
      ctx.fillStyle = C.tagFg; ctx.fillText(lt, plotR + 21, ly + 8);
    }
    // the foot: the sample and its dates, where the numbers come from and when they were read, and what this is
    const day = d => { const t = new Date(String(d || '').replace(/T00:00(:00)?$/, 'T12:00')); return isNaN(t) ? '' : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) };
    const first = games[0], last = games[games.length - 1], fy = H - P - foot + 52;
    ctx.font = `500 22px ${T.body}`; ctx.fillStyle = T.text2;
    const sample = `${s.n} game${s.n === 1 ? '' : 's'} played${first ? `, ${day(first.date)}${last && last !== first ? ` – ${day(last.date)}` : ''}` : ''}${s.dnp ? ` · ${s.dnp} not played, not counted` : ''}${s.push ? ` · ${s.push} on the line, not counted` : ''}`;
    for (const l of wrap(ctx, sample, W - P * 2, 2)) { ctx.fillText(l, P, fy); }
    ctx.font = `500 19px ${T.body}`; ctx.fillStyle = T.muted;
    // when the logs were read, with the zone (flFmt.stamp: "Dec 12, 1:00 PM ET"), one rule with every page
    const at = !r.at ? '' : window.flFmt?.stamp ? window.flFmt.stamp(r.at) : new Date(r.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    ctx.fillText([r.source || 'Game logs', at ? `data as of ${at}` : ''].filter(Boolean).join(', '), P, fy + 34);
    ctx.textAlign = 'right'; ctx.fillText('Past results, not a prediction', W - P, fy + 34); ctx.textAlign = 'left';
    return new Promise(res => c.toBlob(b => res(b), 'image/png'));
  }

  /* o.markets: [{ mid, sport, name, k }] the picture is about. They are checked again first (markets.js recheck), and a
     line that is no longer open says so on the picture instead of passing for a current one. */
  async function current(o) {
    const M = window.flMarkets; if (!o.markets?.length || !M?.recheck) return o;
    const st = await M.recheck(o.markets).catch(() => []), shut = st.filter(x => x && !x.open && x.status !== 'awaiting_verification');
    if (!shut.length) return o;
    const note = shut.map(x => `${x.market?.name || ''}${x.market?.name ? ': ' : ''}${x.message || 'Market closed'}`).join(' · ');
    return { ...o, kicker: 'No longer open', notes: [`Taken off the board. ${note}`, ...(o.notes || [])] };
  }
  /* draw it, then hand it to the share sheet or download it; says what happened in the page's status line (or through
     o.say(text) when the caller has its own), and answers 'shared' | 'saved' | 'aborted' | 'failed' */
  async function share(o, btn) {
    const say = typeof o.say === 'function' ? o.say : t => { const a = document.getElementById('announce') || document.getElementById('toasts'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = t }, 30) } };
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true') }
    try {
      if (!o.research) o = await current(o);
      const blob = o.research ? await research(o.research, o.format) : await draw(o); if (!blob) throw new Error('no picture');
      const name = 'floodlight-' + String(o.file || o.title || (o.research ? `${o.research.player} ${o.research.stat} ${o.format || 'square'}` : 'share')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) + '.png';
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: o.title || (o.research ? `${o.research.player}: ${o.research.stat}` : 'Floodlight') }); return 'shared' } catch (e) { if (e.name === 'AbortError') return 'aborted' }
      }
      const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000); say(`Saved ${name} to your downloads.`); return 'saved';
    } catch (e) { say('The picture could not be made in this browser.'); return 'failed' }
    finally { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy') } }
  }
  const ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
  window.flShare = { draw, research, share, current, ICON, FORMATS };
})();
