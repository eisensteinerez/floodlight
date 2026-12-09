/* The track record as its own Predictions tab (#/predictions/record), Dec 2026.
   Everything here is read from the Model thread's /api/record/stats (recordstats.py, docs/api-record-stats.md): this file
   adds no arithmetic of its own beyond reading those numbers back in words. Rules it keeps:
   - game picks and player props are never added together: one kind at a time, chosen at the top;
   - every number carries its sample size; under 25 graded picks a group shows its record only (the API sends no rate);
     25 to 99 says "Limited sample";
   - a losing record is shown as it is, with what it rests on: how many picks, what we said against what we won, the range
     the hit rate is likely in, and the last 30 days next to the whole window.
   The full list of graded picks, each with its receipt, stays on the Track record page (#/history). */
(function () {
  'use strict';
  const { esc } = window.flCore || { esc: s => String(s ?? '') };
  const KINDS = [['match', 'Game picks'], ['prop', 'Player props']];
  const WINDOWS = [[0, 'All time'], [90, '90 days'], [30, '30 days'], [7, '7 days']];
  const R = { kind: 'match', days: 0, data: new Map(), err: new Map(), wait: new Set(), t0: 0 };
  try { const s = JSON.parse(localStorage.getItem('fl.prrF') || '{}'); if (KINDS.some(k => k[0] === s.kind)) R.kind = s.kind; if (WINDOWS.some(w => w[0] === s.days)) R.days = s.days } catch { /* storage blocked: defaults */ }
  const save = () => { try { localStorage.setItem('fl.prrF', JSON.stringify({ kind: R.kind, days: R.days })) } catch { /* storage blocked */ } };
  const key = (kind, days) => `${kind}:${days}`;
  const host = () => document.getElementById('prrBoard');

  function load(kind, days, force) {
    const k = key(kind, days); if (R.wait.has(k) || (!force && R.data.has(k))) return;
    R.wait.add(k); R.err.delete(k);
    fetch(`/api/record/stats?days=${days}&kind=${kind}`, { credentials: 'same-origin' })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
      .then(d => R.data.set(k, d), e => { R.err.set(k, e.message || 'it did not answer'); console.warn('[predrecord] /api/record/stats', e) })
      .finally(() => { R.wait.delete(k); draw() });
  }

  /* ---------- small readers ---------- */
  const pc = v => v == null ? '–' : Math.round(v * 100) + '%';
  const sgn = (v, d = 1) => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  const pts = v => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v));
  const rec = g => `${g.won}–${g.lost}${g.push ? `–${g.push}` : ''}`;
  const tierTag = g => g.tier === 'early' ? '<span class="prr-tag is-early">Early results</span>' : g.tier === 'small' ? '<span class="prr-tag">Limited sample</span>' : '';
  const nOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const tone = v => v == null ? '' : v > 0 ? ' is-up' : v < 0 ? ' is-down' : '';

  /* ---------- the hero: big numbers, each with its n ---------- */
  function hero(T) {
    if (!T || !T.n) return '';
    const early = T.tier === 'early';
    const tile = (label, big, sub, cls = '') => `<div class="prr-t${cls}"><span class="prr-tl">${label}</span><b class="prr-tv num">${big}</b><span class="prr-ts">${sub}</span></div>`;
    const clv = T.clv && T.clv.n ? tile('Beat the close', pc(T.clv.rate), `${T.clv.beat} of ${nOf(T.clv.n, 'pick', 'picks')} with a closing line`) : '';
    return `<div class="prr-hero" role="group" aria-label="The record in numbers">
      ${tile('Record', `<span>${rec(T)}</span>`, `${nOf(T.n, 'graded pick', 'graded picks')}${T.void ? ` · ${T.void} void` : ''}`)}
      ${early ? tile('Hit rate', '–', `Shown from 25 graded picks (${T.n} so far)`, ' is-quiet')
        : tile('Hit rate', pc(T.rate), `Likely between ${pc(T.ci?.[0])} and ${pc(T.ci?.[1])} · n ${T.n}`)}
      ${early || T.units == null ? tile('Units', '–', T.staked ? `Shown from 25 graded picks` : 'No saved prices yet', ' is-quiet')
        : tile('Units', sgn(T.units), `1 unit a pick on ${nOf(T.staked, 'priced pick', 'priced picks')}`, tone(T.units))}
      ${early || T.roi == null ? '' : tile('ROI', `${sgn(T.roi * 100)}%`, `Per unit staked · n ${T.staked}`, tone(T.roi))}
      ${clv}</div>`;
  }

  /* ---------- the honest read: what the record rests on, in plain words from the numbers ---------- */
  function context(T, last) {
    if (!T || !T.n) return '';
    if (T.tier === 'early') return `<p class="prr-ctx">${nOf(T.n, 'pick has', 'picks have')} been graded in this window. A hit rate on fewer than 25 can swing by 20 points on luck alone, so it is not shown yet.</p>`;
    const lines = [];
    if (T.units != null && T.staked) lines.push(`${T.units < 0 ? `Down ${Math.abs(T.units).toFixed(1)} units` : T.units > 0 ? `Up ${T.units.toFixed(1)} units` : 'Level'} on ${nOf(T.staked, 'priced pick', 'priced picks')} (ROI ${sgn(T.roi * 100)}%).`);
    if (T.said != null && T.rate != null) {
      const g = Math.round((T.rate - T.said) * 100), inRange = T.ci && T.said >= T.ci[0] && T.said <= T.ci[1];
      lines.push(`We gave our picks ${pc(T.said)} on average and won ${pc(T.rate)} of them (${T.won} of ${T.n}). ${g < 0 ? `That is ${-g} points under what we said` : g > 0 ? `That is ${g} points over what we said` : 'That is what we said'}; ${inRange ? `with ${T.n} picks the hit rate is likely between ${pc(T.ci[0])} and ${pc(T.ci[1])}, a range that still includes ${pc(T.said)}.` : `the likely range, ${pc(T.ci[0])} to ${pc(T.ci[1])}, ${g < 0 ? 'sits below' : 'sits above'} ${pc(T.said)}, so the gap is more than luck.`}`);
    }
    if (last && last.n && R.days !== 30 && R.days !== 7) lines.push(last.tier === 'early' ? `Last 30 days: ${rec(last)}, too few to rate.` : `Last 30 days: ${rec(last)}, ${pc(last.rate)} hit rate${last.units != null ? `, ${sgn(last.units)} units` : ''} (n ${last.n}).`);
    if (T.tier === 'small') lines.push('Fewer than 100 graded picks: read every figure here as a limited sample.');
    return lines.length ? `<div class="prr-ctx"><h3 class="prr-h3">Reading this record</h3>${lines.map(l => `<p>${esc(l)}</p>`).join('')}</div>` : '';
  }

  /* ---------- one line chart (one axis), crosshair by pointer and by keyboard ---------- */
  function line(o) {
    const P = o.pts; if (!P || P.length < 2) return '';
    const W = 640, H = 200, L = 8, Rr = 8, T = 12, B = 12;
    const ys = P.map(p => p.y).concat(o.ref != null ? [o.ref] : [], o.zero ? [0] : []);
    let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 1e-9) { lo -= 1; hi += 1 } const pad = (hi - lo) * .08; lo -= pad; hi += pad;
    const x = i => L + i / (P.length - 1) * (W - L - Rr), y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const d = P.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
    const refY = o.ref != null ? y(o.ref) : o.zero ? y(0) : null;
    const top = (y(hi - pad) / H * 100).toFixed(2), bot = (y(lo + pad) / H * 100).toFixed(2);
    const last = P[P.length - 1];
    return `<figure class="prr-fig" data-prrfig='${esc(JSON.stringify(P.map(p => [p.x, p.y, p.sub || ''])))}' data-fmt="${o.fmt}">
      <figcaption class="prr-fc"><span>${esc(o.title)}</span><small>${esc(o.note || '')}</small></figcaption>
      <div class="prr-plot" tabindex="0" role="img" aria-label="${esc(o.say)}">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
          ${refY != null ? `<line x1="${L}" x2="${W - Rr}" y1="${refY.toFixed(1)}" y2="${refY.toFixed(1)}" class="prr-ref${o.ref != null ? ' is-said' : ''}" vector-effect="non-scaling-stroke"/>` : ''}
          <path d="${d}" class="prr-ln${o.cls ? ' ' + o.cls : ''}" vector-effect="non-scaling-stroke"/>
          <line class="prr-x" x1="0" x2="0" y1="${T}" y2="${H - B}" vector-effect="non-scaling-stroke" style="display:none"/></svg>
        <span class="prr-ax is-top num" style="top:${top}%">${esc(o.tick(hi - pad))}</span><span class="prr-ax is-bot num" style="top:${bot}%">${esc(o.tick(lo + pad))}</span>
        ${refY != null ? `<span class="prr-reflab" style="top:${(refY / H * 100).toFixed(2)}%">${esc(o.refLabel)}</span>` : ''}
        <span class="prr-tip" role="status" hidden></span></div>
      <div class="prr-xl"><span>${esc(P[0].x)}</span><span class="num">${esc(o.tick(last.y))} · ${esc(last.x)}</span></div>
      <details class="prr-tbl"><summary>Show as a table</summary><table class="kit-table"><thead><tr><th scope="col">Date</th><th scope="col" class="n">${esc(o.col)}</th><th scope="col" class="n">Graded so far</th></tr></thead>
        <tbody>${P.map(p => `<tr><th scope="row">${esc(p.x)}</th><td class="n">${esc(o.tick(p.y))}</td><td class="n">${esc(p.sub || '')}</td></tr>`).join('')}</tbody></table></details></figure>`;
  }
  const dayLabel = s => { const t = Date.parse(s + 'T12:00:00Z'); return isNaN(t) ? s : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }) };
  function charts(D) {
    const U = (D.unitsOverTime || []).filter(p => p.cumN > 0), T = D.totals;
    if (!T || T.tier === 'early' || U.length < 2) return '';
    const units = T.units == null ? '' : line({ title: 'Units over time', note: '1 unit a pick at the saved price; the line is the running total', pts: U.filter(p => p.cumStaked).map(p => ({ x: dayLabel(p.date), y: p.cumUnits, sub: `${p.cumStaked} priced` })),
      zero: true, refLabel: 'Break even', fmt: 'units', tick: v => sgn(v), col: 'Units, running', cls: 'is-units', say: `Units over time: ${sgn(T.units)} units after ${T.staked} priced picks.` });
    const from = U.findIndex(p => p.cumN >= 25);
    const hit = from < 0 || U.length - from < 2 ? '' : line({ title: 'Hit rate as the record built up', note: 'From the 25th graded pick; the dashed line is the chance we gave on average', pts: U.slice(from).map(p => ({ x: dayLabel(p.date), y: p.cumWon / p.cumN, sub: `${p.cumWon} of ${p.cumN}` })),
      ref: T.said, refLabel: `We said ${pc(T.said)}`, fmt: 'pct', tick: v => pc(v), col: 'Hit rate, running', cls: 'is-hit', say: `Hit rate as the record built up: ${pc(T.rate)} after ${T.n} graded picks, against ${pc(T.said)} said.` });
    return units || hit ? `<section class="prr-sec" aria-labelledby="prr-h-time"><h3 class="prr-h3" id="prr-h-time">Over time</h3><div class="prr-charts">${units}${hit}</div></section>` : '';
  }

  /* ---------- breakdowns: by sport, by confidence, by prop type ---------- */
  function table(id, title, groups, first) {
    const gs = (groups || []).filter(g => g.n); if (!gs.length) return '';
    const row = g => { const early = g.tier === 'early';
      const bar = early || g.rate == null ? '' : `<span class="prr-bar" aria-hidden="true"><i style="width:${(g.rate * 100).toFixed(1)}%"></i>${g.said != null ? `<u style="left:${(g.said * 100).toFixed(1)}%"></u>` : ''}</span>`;
      return `<tr><th scope="row"><span class="prr-gn">${esc(g.label || g.key)}</span>${tierTag(g)}</th><td class="n num">${g.n}</td><td class="n num">${rec(g)}</td>
        <td>${early ? '<span class="prr-dim">from 25</span>' : `<span class="prr-hr"><span class="num">${pc(g.rate)}</span>${bar}<small class="num">${pc(g.ci?.[0])}–${pc(g.ci?.[1])}</small></span>`}</td>
        <td class="n num">${early || g.said == null ? '–' : pc(g.said)}</td><td class="n num${tone(g.units)}">${early || g.units == null ? '–' : sgn(g.units)}</td><td class="n num${tone(g.roi)}">${early || g.roi == null ? '–' : sgn(g.roi * 100) + '%'}</td></tr>` };
    return `<section class="prr-sec" aria-labelledby="${id}"><h3 class="prr-h3" id="${id}">${esc(title)}</h3><div class="prr-tw"><table class="kit-table prr-table">
      <thead><tr><th scope="col">${esc(first)}</th><th scope="col" class="n">Picks</th><th scope="col" class="n">W–L</th><th scope="col">Hit rate <small>and likely range</small></th><th scope="col" class="n">We said</th><th scope="col" class="n">Units</th><th scope="col" class="n">ROI</th></tr></thead>
      <tbody>${gs.map(row).join('')}</tbody></table></div></section>`;
  }

  /* ---------- calibration: the kit's chart and gap tiles from the API's chance ranges ---------- */
  function calibration(D) {
    const T = D.totals, K = window.flKit; if (!T || T.tier === 'early' || !K?.reliability) return '';
    const bs = (D.reliability || []).filter(b => b.n).map(b => ({ label: `${Math.round(b.lo * 100)}–${Math.round(b.hi * 100) - 1}%`, n: b.n, won: b.won, said: b.said, rate: b.few ? b.won / b.n : b.rate }));
    if (!bs.length) return '';
    return `<section class="prr-sec" aria-labelledby="prr-h-cal"><h3 class="prr-h3" id="prr-h-cal">When we say 70%, how often do we win?</h3>
      <p class="prr-lead">Each dot is a range of chances we gave. On the diagonal means we won as often as we said. Ranges with fewer than 10 picks are faint.</p>
      ${K.calGap ? K.calGap({ n: T.n, won: T.won, said: T.said }, bs, { min: 10 }) : ''}<div class="prr-rel">${K.reliability(bs, { id: 'prr-rel', min: 10 })}</div></section>`;
  }

  /* ---------- the page ---------- */
  function controls() {
    const seg = (name, opts, cur, attr) => `<div class="seg prr-seg" role="radiogroup" aria-label="${esc(name)}">${opts.map(([v, l]) => `<button type="button" role="radio" aria-checked="${cur === v}" tabindex="${cur === v ? 0 : -1}" ${attr}="${v}">${esc(l)}</button>`).join('')}</div>`;
    return `<div class="prr-ctl">${seg('Kind of pick', KINDS, R.kind, 'data-prrkind')}${seg('Window', WINDOWS, R.days, 'data-prrdays')}</div>`;
  }
  function draw() {
    const el = host(); if (!el) return;
    const k = key(R.kind, R.days), D = R.data.get(k), err = R.err.get(k);
    load(R.kind, R.days); if (R.days !== 30) load(R.kind, 30);
    const kindWord = KINDS.find(x => x[0] === R.kind)[1].toLowerCase();
    let body;
    if (!D && err) body = window.flKit?.state ? flKit.state({ kind: 'error', title: 'The record did not load', body: 'Nothing about the record changed. Try again in a moment.', action: { label: 'Try again', attrs: 'data-prrretry="1"' } }) : '';
    else if (!D) body = !window.flSkel || flSkel.within('pred:record', draw) ? `<p class="sr-only" role="status">Loading the record.</p><div class="prr-hero is-skel" aria-hidden="true">${'<div class="prr-t"><i class="skl"></i><i class="skl"></i></div>'.repeat(4)}</div>`
      : (window.flKit?.state ? flKit.state({ kind: 'slow', title: 'The record is taking longer than usual', body: 'It shows up here by itself when it answers.', action: { label: 'Try again', attrs: 'data-prrretry="1"' } }) : '');
    else if (!D.totals || !D.totals.n) body = window.flKit?.state ? flKit.state({ kind: 'empty', title: `No graded ${kindWord} ${R.days ? `in the last ${R.days} days` : 'yet'}`, body: R.days ? 'Try a longer window.' : 'A pick appears here once its game is final and graded.', action: R.days ? { label: 'Show all time', attrs: 'data-prrdays="0"' } : null }) : '';
    else {
      const last = R.data.get(key(R.kind, 30))?.totals;
      body = `${hero(D.totals)}${context(D.totals, last)}${charts(D)}
        <div class="prr-grid">${table('prr-h-sport', 'By sport', D.bySport, 'Sport')}${table('prr-h-conf', 'By confidence', D.byConfidence, 'Confidence')}</div>
        ${R.kind === 'prop' ? table('prr-h-type', 'By prop type', D.byPropType, 'Prop') : ''}${calibration(D)}
        <p class="prr-foot">Every graded pick, with the price and time it was locked, is on the <button type="button" class="lk" data-page="history">full track record</button>. Numbers from <code>/api/record/stats</code>, updated ${D.at ? new Date(D.at * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'every minute'}.</p>`;
    }
    const keep = el.contains(document.activeElement) ? (document.activeElement.dataset.prrkind ? `[data-prrkind="${document.activeElement.dataset.prrkind}"]` : document.activeElement.dataset.prrdays ? `[data-prrdays="${document.activeElement.dataset.prrdays}"]` : null) : null;
    el.innerHTML = `${controls()}<div class="prr-body" aria-live="polite" aria-busy="${!D && !err}">${body}</div>`;
    if (keep) el.querySelector(keep)?.focus();
  }

  /* ---------- events ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest?.('#prrBoard [data-prrkind],#prrBoard [data-prrdays],#prrBoard [data-prrretry]'); if (!t) return;
    const d = t.dataset;
    if (d.prrretry) { window.flSkel?.restart('pred:record'); load(R.kind, R.days, true); return draw() }
    if (d.prrkind) R.kind = d.prrkind; if (d.prrdays != null) R.days = +d.prrdays;
    save(); draw();
  });
  document.addEventListener('keydown', e => {
    const t = e.target.closest?.('#prrBoard [role="radio"]');
    if (t && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      const xs = [...t.closest('[role="radiogroup"]').querySelectorAll('[role="radio"]')], i = xs.indexOf(t);
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? xs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + xs.length) % xs.length;
      e.preventDefault(); return xs[n].click();
    }
    const pl = e.target.closest?.('#prrBoard .prr-plot'); if (!pl || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const n = JSON.parse(pl.closest('.prr-fig').dataset.prrfig).length, cur = +(pl.dataset.i ?? n - 1);
    e.preventDefault(); read(pl, e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : Math.max(0, Math.min(n - 1, cur + (e.key === 'ArrowRight' ? 1 : -1))));
  });
  function read(pl, i) {
    const fig = pl.closest('.prr-fig'), P = JSON.parse(fig.dataset.prrfig), p = P[i]; if (!p) return; pl.dataset.i = i;
    const fx = i / (P.length - 1), tip = pl.querySelector('.prr-tip'), ln = pl.querySelector('.prr-x');
    const val = fig.dataset.fmt === 'pct' ? `${Math.round(p[1] * 100)}%` : `${p[1] > 0 ? '+' : p[1] < 0 ? '−' : ''}${Math.abs(p[1]).toFixed(1)} units`;
    tip.hidden = false; tip.textContent = `${p[0]}: ${val} · ${p[2]}`; tip.style.left = `${(fx * 100).toFixed(1)}%`; tip.classList.toggle('is-end', fx > .7);
    ln.style.display = ''; const W = 640, x = 8 + fx * (W - 16); ln.setAttribute('x1', x); ln.setAttribute('x2', x);
  }
  document.addEventListener('pointermove', e => { const pl = e.target.closest?.('#prrBoard .prr-plot'); if (!pl) return; const r = pl.getBoundingClientRect(), n = JSON.parse(pl.closest('.prr-fig').dataset.prrfig).length;
    read(pl, Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (n - 1))) });
  document.addEventListener('pointerleave', e => { const pl = e.target?.closest?.('#prrBoard .prr-plot'); if (!pl) return; pl.querySelector('.prr-tip').hidden = true; pl.querySelector('.prr-x').style.display = 'none' }, true);
  document.addEventListener('fl:record', () => { R.data.clear(); if (host()) draw() });

  window.flPredRecord = { draw, state: R, hero, context, table };
})();
