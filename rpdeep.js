/* Floodlight · the deeper evidence in Prop Explorer's research panel (Prompt 10), window.flDeep.
   Loaded on demand the first time a research panel opens (propx.js adds the script), so the Lab's first paint does
   not carry it. Every number comes from what the panel already has: the market reading (edge.js, the props model's
   mean, spread, push chance, range and drivers), the player's game log, the providers' lines and the saved line
   readings (/api/props/moves). Where the app reads no source for something, the section says so instead of guessing.
   Sections:
   - What we expect: the model's spread of outcomes with the line drawn, the over, under and push shares labelled and
     the last games as dots; a table alternative; our range and the factors that moved the number (props model v2).
   - Matchup: this player against tonight's opponent, from the player's own games. What each opponent allows for a stat is not
     read by the app (no team defence feed), so that part is left out with the reason.
   - Role and minutes: minutes over the last 10, the middle half of them as the likely range, and "role changed" when
     the last 3 games differ from the 10 before by 15% or more (the evidence tag's threshold). The "without a
     teammate" split needs to know who sat each past game, which the app does not read; the function is here for when
     it does, and needs at least 3 such games.
   - Prices: each provider's line with the best one marked, and the line's moves as a small line chart.
   window.flDeep = { areas, curve, role, withoutSplit, matchup, drivers, sections } */
(() => {
  const C = window.flCore || (typeof require === 'function' ? require('./core.js') : {});
  const M = (typeof window !== 'undefined' && window.flModel) || (typeof require === 'function' ? { base: require('./model/base.js') } : {});
  const esc = C.esc || (s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const fmt = v => v == null || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const pc = x => x == null || !isFinite(x) ? '–' : `${Math.round(x * 100)}%`;
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const sgn = x => (x > 0 ? '+' : x < 0 ? '−' : '') + fmt(Math.abs(x));
  const BOOK = { prizepicks: 'PrizePicks', sleeper: 'Sleeper', underdog: 'Underdog' };

  /* ---------- the shares: over, under and push for the side's chance, always summing to 1 ----------
     ours: our chance for the side (push excluded, as edge.js keeps it); push: the model's push chance (v2) or 0. */
  function areas(p) {
    const ours = p.ours, push = Math.max(0, Math.min(1, +p.pPush || 0)); if (ours == null || !isFinite(ours)) return null;
    const sideP = ours * (1 - push), otherP = (1 - ours) * (1 - push), over = p.side !== 'under';
    return { over: over ? sideP : otherP, under: over ? otherP : sideP, push };
  }
  /* ---------- the curve: the model's spread of outcomes, as points to draw ----------
     v2 names its family (dist: normal, poisson, negbin with size r); v1 uses the normal curve, or the Poisson for a
     low count (whole numbers, an average under 6), the same rule as model/props.js judge(). */
  const pdfN = (x, m, s) => Math.exp(-.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
  function curve(p, games) {
    if (p.mu == null || p.sd == null || p.line == null) return null;
    const mu = +p.mu, sd = +p.sd; if (!isFinite(mu) || !(sd > 0)) return null;
    const vs = (games || []).map(g => g.v).filter(v => v != null), ints = vs.length > 0 && vs.every(v => Number.isInteger(v) && v >= 0);
    const fam = p.dist || (ints && mu < 6 ? 'poisson' : 'normal'), r = p.dist === 'negbin' ? +p.r : Infinity;
    const lo = Math.max(fam === 'normal' ? mu - 3.2 * sd : 0, Math.min(...vs, p.line) - 1, 0), hi = Math.max(mu + 3.2 * sd, Math.max(...vs, p.line) + 1);
    if (fam !== 'normal' && M.base?.nbPmf) {
      const pts = []; for (let k = Math.floor(lo); k <= Math.ceil(hi); k++) pts.push({ x: k, y: M.base.nbPmf(k, Math.max(.05, mu), r) });
      return { fam, discrete: true, pts, lo: Math.floor(lo), hi: Math.ceil(hi), mu };
    }
    const pts = [], n = 80; for (let i = 0; i <= n; i++) { const x = lo + (hi - lo) * i / n; pts.push({ x, y: pdfN(x, mu, sd) }) }
    return { fam: 'normal', discrete: false, pts, lo, hi, mu };
  }

  /* ---------- role and minutes ---------- */
  function role(games) {
    const ms = (games || []).map(g => g.min).filter(m => m != null && isFinite(m) && m > 0);
    if (ms.length < 5) return { ok: false, why: ms.length ? `Minutes are on record for ${ms.length} games only; 5 are needed.` : 'Minutes are not in the log for this sport.' };
    const l10 = ms.slice(0, 10), sorted = [...l10].sort((a, b) => a - b), q = f => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(f * (sorted.length - 1))))];
    const last3 = avg(ms.slice(0, 3)), prior = ms.slice(3, 13), prior10 = prior.length >= 5 ? avg(prior) : null;
    const change = prior10 ? (last3 - prior10) / prior10 : null;
    return { ok: true, l10: avg(l10), n10: l10.length, range: [q(.25), q(.75)], last3, prior10, priorN: prior.length, changed: change != null && Math.abs(change) >= .15, change };
  }
  /* the player's numbers in past games a named teammate missed: { ok, n, avg, all, hit, why }. out: a Set of the
     games' keys (date or id) the teammate sat; at least 3 such games, or "not enough games". */
  function withoutSplit(games, out, line, side = 'over') {
    const key = g => g.id || g.date; const gs = (games || []).filter(g => g.v != null), w = gs.filter(g => out && out.has(key(g)));
    if (w.length < 3) return { ok: false, n: w.length, why: w.length ? `Not enough games: ${w.length} without that teammate, 3 are needed.` : 'Not enough games: none without that teammate on record.' };
    const over = side !== 'under', dec = w.filter(g => g.v !== line), hit = line == null ? null : dec.filter(g => over ? g.v > line : g.v < line).length;
    return { ok: true, n: w.length, avg: avg(w.map(g => g.v)), all: avg(gs.map(g => g.v)), hit, dec: dec.length };
  }
  /* this player against tonight's opponent, from the player's own games */
  function matchup(p, games, oppName) {
    const K = window.flLabCore, same = (g, o) => !!o && !!(g.opp || g.oppAbbr) && (K?.sameOpp ? K.sameOpp(g, o) : [g.opp, g.oppAbbr].some(x => x && String(x).toLowerCase() === String(o).toLowerCase()));
    const gs = (games || []).filter(g => g.v != null), vs = gs.filter(g => same(g, oppName) || (p.oppAbbr && same(g, p.oppAbbr)));
    const all = avg(gs.map(g => g.v));
    if (!oppName) return { ok: false, why: 'Tonight’s opponent is not confirmed.' };
    if (!vs.length) return { ok: false, why: `No games against ${oppName} in the log.` };
    const a = avg(vs.map(g => g.v)), over = p.side !== 'under', dec = vs.filter(g => g.v !== p.line);
    return { ok: true, n: vs.length, avg: a, all, diff: all ? (a - all) / all : null, hit: dec.filter(g => over ? g.v > p.line : g.v < p.line).length, dec: dec.length, small: vs.length < 3 };
  }
  /* the factors that moved our number (v2): "+1.2: This opponent" in points of chance, signed for the side shown */
  const drivers = p => (Array.isArray(p.drivers) ? p.drivers : []).filter(d => d && isFinite(d.pts) && d.pts).map(d => ({ text: `${sgn(d.pts)}: ${d.label}`, pts: d.pts, label: d.label }));

  /* ---------- drawing ---------- */
  const W = 320, H = 120, PAD = 6;
  function distSvg(p, cv, A, games) {
    const xs = x => PAD + (x - cv.lo) / (cv.hi - cv.lo || 1) * (W - 2 * PAD), top = Math.max(...cv.pts.map(q => q.y)) || 1, ys = y => H - 22 - y / top * (H - 46);   // the top 24 px keep the two shares' labels clear of the curve
    const over = p.side !== 'under', L = p.line, lx = xs(L);
    let shapes = '';
    if (cv.discrete) {
      const bw = Math.max(2, (W - 2 * PAD) / (cv.hi - cv.lo + 1) * .7);
      shapes = cv.pts.map(q => { const c = q.x === L ? 'push' : (q.x > L) ? 'ov' : 'un'; return `<rect class="dp-${c}" x="${(xs(q.x) - bw / 2).toFixed(1)}" y="${ys(q.y).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - 22 - ys(q.y)).toFixed(1)}" rx="1.5"/>` }).join('');
    } else {
      const path = side => { const pts = cv.pts.filter(q => side === 'un' ? q.x <= L : q.x >= L); if (!pts.length) return ''; const first = side === 'un' ? pts[0].x : L, last = side === 'un' ? L : pts[pts.length - 1].x;
        return `<path class="dp-${side}" d="M${xs(first).toFixed(1)},${H - 22} ${pts.map(q => `L${xs(q.x).toFixed(1)},${ys(q.y).toFixed(1)}`).join(' ')} L${xs(last).toFixed(1)},${ys(pdfN(last, cv.mu, +p.sd)).toFixed(1)} L${xs(last).toFixed(1)},${H - 22} Z"/>` };
      shapes = path('un') + path('ov');
    }
    const dots = (games || []).filter(g => g.v != null).slice(0, 20).map((g, i) => `<circle class="dp-dot ${g.v === L ? 'push' : (g.v > L) === over ? 'hit' : 'miss'}" cx="${xs(Math.min(cv.hi, Math.max(cv.lo, g.v))).toFixed(1)}" cy="${(H - 12 + (i % 2 ? 4 : 0)).toFixed(1)}" r="3"/>`).join('');
    const lab = (x, t, cls, anchor) => `<text class="dp-t ${cls}" x="${x.toFixed(1)}" y="12" text-anchor="${anchor}">${esc(t)}</text>`;
    return `<svg class="dp-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="dpT"><title id="dpT">${esc(`Our spread of outcomes for ${p.label || 'this stat'}: over ${fmt(L)} ${pc(A.over)}, under ${pc(A.under)}${A.push ? `, exactly ${fmt(L)} ${pc(A.push)}` : ''}. Dots are the last ${Math.min(20, (games || []).filter(g => g.v != null).length)} games.`)}</title>
      <line class="dp-base" x1="${PAD}" x2="${W - PAD}" y1="${H - 22}" y2="${H - 22}"/>${shapes}
      <line class="dp-ln" x1="${lx.toFixed(1)}" x2="${lx.toFixed(1)}" y1="18" y2="${H - 22}"/>
      ${lab(Math.max(PAD + 2, lx - 6), `Under ${pc(A.under)}`, 'un', 'end')}${lab(Math.min(W - PAD - 2, lx + 6), `Over ${pc(A.over)}`, 'ov', 'start')}
      ${dots}</svg>`;
  }
  function spark(reads) {
    const rs = (reads || []).filter(r => r && r.line != null && r.at); if (rs.length < 2) return '';
    const w = 160, h = 36, t0 = rs[0].at, t1 = rs[rs.length - 1].at, lo = Math.min(...rs.map(r => r.line)), hi = Math.max(...rs.map(r => r.line));
    const x = t => 2 + (t - t0) / ((t1 - t0) || 1) * (w - 4), y = v => hi === lo ? h / 2 : h - 4 - (v - lo) / (hi - lo) * (h - 8);
    const d = rs.map((r, i) => `${i ? 'L' : 'M'}${x(r.at).toFixed(1)},${y(r.line).toFixed(1)}`).join(' ');
    return `<svg class="dp-spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(`The line moved from ${fmt(rs[0].line)} to ${fmt(rs[rs.length - 1].line)} across ${rs.length} readings`)}"><path d="${d}"/><circle cx="${x(t1).toFixed(1)}" cy="${y(rs[rs.length - 1].line).toFixed(1)}" r="2.5"/></svg>`;
  }

  /* ---------- the sections, as the panel draws them ----------
     o: { games, opp, can(feature), upsell(feature, text), moves (the saved readings or null while loading) } */
  function sections(p, o = {}) {
    const gs = (o.games || []).filter(g => g.v != null), A = areas(p), cv = curve(p, gs), dr = drivers(p), v2 = Array.isArray(p.range);
    const can = o.can || (() => true), up = o.upsell || (() => '');
    // what we expect
    let expect;
    if (!A || !cv) expect = `<p class="lb">${gs.length < 3 ? 'Fewer than 3 games on record, so there is no spread to draw.' : 'No reading for this line yet, so there is no spread to draw.'}</p>`;
    else expect = `<figure class="dp">${distSvg(p, cv, A, gs)}
        <figcaption class="dp-key"><span><i class="ov"></i>Over ${esc(fmt(p.line))}</span><span><i class="un"></i>Under</span>${A.push ? '<span><i class="push"></i>Exactly the line (push)</span>' : ''}<span><i class="dot"></i>Last games</span></figcaption></figure>
      <details class="dp-tbl"><summary>As a table</summary><div class="tbx-wrap"><table class="tbx"><caption class="sr-only">Our chances at this line</caption><tbody>
        <tr><th scope="row">Over ${esc(fmt(p.line))}</th><td class="r num">${pc(A.over)}</td></tr><tr><th scope="row">Under ${esc(fmt(p.line))}</th><td class="r num">${pc(A.under)}</td></tr>
        <tr><th scope="row">Exactly the line (push)</th><td class="r num">${pc(A.push)}</td></tr><tr><th scope="row">Expected ${esc(String(p.label || '').toLowerCase())}</th><td class="r num">${fmt(p.mu)}</td></tr>
        <tr><th scope="row">Last ${Math.min(20, gs.length)} games</th><td class="r num">${gs.slice(0, 20).map(g => fmt(g.v)).join(', ')}</td></tr></tbody></table></div></details>`;
    const range = v2 ? `<p class="dp-range">Our range: <b class="num">${pc(p.range[0])} to ${pc(p.range[1])}</b> <span class="lb">for the ${p.side === 'under' ? 'under' : 'over'}, from how settled the average is</span></p>` : '';
    const why = dr.length ? `<h4>What moved our number</h4><ul class="dp-drv" aria-label="What moved our number, in points of chance">${dr.map(d => `<li class="${d.pts > 0 ? 'up' : 'dn'}"><b class="num">${esc(sgn(d.pts))}</b><span>${esc(d.label)}</span></li>`).join('')}</ul>`
      : v2 ? '<p class="lb">No single factor moved our number by more than a rounding step.</p>'
      : '<p class="lb">Our range and the factors behind the number come with the next props model, which is not switched on yet.</p>';
    // matchup
    let mu;
    if (!can('splits_full')) mu = up('splits_full', 'Opponent splits are part of Plus.');
    else { const m = matchup(p, gs, o.opp);
      mu = m.ok ? `<dl class="rp-mini dp-mu"><div><dt>Against ${esc(o.opp)}</dt><dd class="num">${fmt(m.avg)}</dd><dd class="dd-n"><small class="lb">${m.n} ${m.n === 1 ? 'game' : 'games'}</small></dd></div>
          <div><dt>All games</dt><dd class="num">${fmt(m.all)}</dd></div><div><dt>Difference</dt><dd class="num">${m.diff == null ? '–' : `${m.diff > 0 ? '+' : m.diff < 0 ? '−' : ''}${Math.abs(Math.round(m.diff * 100))}%`}</dd></div>
          <div><dt>${p.side === 'under' ? 'Under' : 'Over'} ${esc(fmt(p.line))}</dt><dd class="num">${m.dec ? `${m.hit} of ${m.dec}` : '–'}</dd></div></dl>
          ${m.small ? `<p class="dp-warn">${m.n === 1 ? 'One game' : `${m.n} games`}: too few to lean on.</p>` : ''}` : `<p class="lb">${esc(m.why)}</p>`; }
    mu += '<p class="lb">What each opponent allows for this stat, and its rank in the league, is not shown: Floodlight does not read team defence numbers yet.</p>';
    // role and minutes
    const r = role(gs);
    const rm = r.ok ? `<dl class="rp-mini dp-role"><div><dt>Minutes, last ${r.n10}</dt><dd class="num">${fmt(Math.round(r.l10 * 10) / 10)}</dd></div>
        <div><dt>Likely range</dt><dd class="num">${fmt(Math.round(r.range[0]))} to ${fmt(Math.round(r.range[1]))}</dd><dd class="dd-n"><small class="lb">the middle half of the last ${r.n10}</small></dd></div>
        <div><dt>Last 3</dt><dd class="num">${fmt(Math.round(r.last3 * 10) / 10)}</dd>${r.prior10 ? `<dd class="dd-n"><small class="lb">against ${fmt(Math.round(r.prior10 * 10) / 10)} in the ${r.priorN} before</small></dd>` : ''}</div></dl>
        ${r.changed ? `<p class="dp-flag"><span class="kit-tag ${r.change > 0 ? 'is-hit' : 'is-miss'}">Role changed</span> ${r.change > 0 ? 'Playing more' : 'Playing less'} over the last 3 games: ${Math.abs(Math.round(r.change * 100))}% ${r.change > 0 ? 'up' : 'down'} on the 10 before.</p>` : ''}`
      : `<p class="lb">${esc(r.why)}</p>`;
    const wo = '<p class="lb">Games without a teammate are not shown: Floodlight does not read who sat out each past game.</p>';
    // prices
    const offers = (p.offers || []).filter(x => x.line != null), over = p.side !== 'under';
    let pr = '';
    if (offers.length && can('provider_compare')) {
      const best = offers.reduce((a, x) => (over ? x.line < a.line : x.line > a.line) ? x : a, offers[0]);
      // marked only when some provider's line is worse: equal lines everywhere have no best
      const mark = offers.some(x => x.line !== best.line);
      pr = `<ul class="dp-px" aria-label="Each provider's line">${offers.map(x => `<li class="${mark && x.line === best.line ? 'best' : ''}"><span>${esc(BOOK[x.book] || x.book)}</span><b class="num">${fmt(x.line)}</b><small>${x.pOver == null ? 'Fixed payout' : `${pc(over ? x.pOver : 1 - x.pOver)} ${over ? 'over' : 'under'}`}</small>${mark && x.line === best.line ? `<em>Best for the ${over ? 'over' : 'under'}</em>` : ''}</li>`).join('')}</ul>`;
    }
    if (can('line_history')) {
      const m = o.moves, rec = (m || []).find(x => x.side === p.side || x.line === p.line) || (m || [])[0], sp = spark(rec?.readings);
      pr += m == null ? '<p class="lb" role="status">Loading the saved readings…</p>' : sp ? `<div class="dp-mv"><span class="lb">Line moves</span>${sp}</div>` : '<p class="lb">One reading saved so far, so no movement to draw.</p>';
    }
    return `<section class="rp-sec dp-sec" aria-labelledby="dpH1"><h3 id="dpH1">What we expect</h3>${expect}${range}${why}</section>
      <section class="rp-sec dp-sec" aria-labelledby="dpH2"><h3 id="dpH2">Matchup</h3>${mu}</section>
      <section class="rp-sec dp-sec" aria-labelledby="dpH3"><h3 id="dpH3">Role and minutes</h3>${rm}${wo}</section>
      ${pr ? `<section class="rp-sec dp-sec" aria-labelledby="dpH4"><h3 id="dpH4">Prices</h3>${pr}</section>` : ''}`;
  }

  const api = { areas, curve, role, withoutSplit, matchup, drivers, sections, spark };
  if (typeof window !== 'undefined') window.flDeep = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
