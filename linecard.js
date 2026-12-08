/* Floodlight · the line card on a player page (U8): "Tonight's line" under the header, above the stat tiles.
   One small renderer for every sport. Each sport's page passes plain data (its form numbers and what it knows about the
   next game) through flProfile.hero; this file reads the line itself from the verified market feed (window.flMarkets)
   and the words from the places that already make them: the chance, supported edge and sample from the feed, the
   evidence grade from labcore.js, the hit-rate wording and the top "Thing to weigh" from the Predictions card.
   Nothing is computed twice and nothing is invented.
   - A line for the next game: the stat and line, Over and Under prices when both are posted, Floodlight's chance and
     the evidence grade (the two lines a phone shows), then Details: hit rates, supported edge, the thing to weigh and
     the actions.
   - No line: says so, names the next game, offers "Tell me when it posts" (alerts.js), and shows form only, labelled
     "Form, not a bet". No chance, hit rate or edge without a line.
   card(o) -> html.  o: { lab, name, next: { at, text } | null, form, context: [{ label, value, source, at }], wide } */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const flat = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const BOOK = { prizepicks: 'PrizePicks', sleeper: 'Sleeper', underdog: 'Underdog' };
  const pct = x => Math.round(x * 100), fmt = v => Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const edgeTxt = e => e == null ? '–' : (e > 0 ? '+' : e < 0 ? '−' : '') + Math.abs(e);
  const ago = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} minutes ago` : s < 86400 ? `${Math.round(s / 3600)} hours ago` : `${Math.round(s / 86400)} days ago` };
  const LAB = new Set(['nba', 'wnba', 'nfl', 'nhl', 'mlb', 'soccer']);

  /* the player's open lines for the next game, from the verified feed only; asks for the board once if it isn't in hand */
  const asked = new Set();
  function lines(lab, name, again) {
    const M = window.flMarkets, E = window.flEdge; if (!M?.open || !E || !LAB.has(lab) || !name) return null;
    if (!E.have(lab)) { if (!asked.has(lab)) { asked.add(lab); M.list({ sport: lab }).then(again, again) } return null }
    const h = E.have(lab); if (h.error && !(h.picks || []).length) return null;   // the lines did not load: say nothing rather than "no line"
    const n = flat(name), ms = M.open(lab).filter(p => flat(p.name) === n);
    if (!ms.length) return [];
    const first = Math.min(...ms.map(p => +p.start || Infinity));
    return ms.filter(p => (+p.start || Infinity) === first).sort((a, b) => (b.sedge ?? -99) - (a.sedge ?? -99) || Math.abs(b.ours - .5) - Math.abs(a.ours - .5));
  }
  const dayName = t => { const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(t); b.setHours(0, 0, 0, 0); const d = Math.round((b - a) / 864e5);
    return d === 0 ? (new Date(t).getHours() >= 17 ? 'Tonight’s line' : 'Today’s line') : d === 1 ? 'Tomorrow’s line' : 'Next game’s line' };
  // Over and Under prices, only when both sides are posted at this line
  function prices(p) {
    const at = (p.offers || []).filter(o => o.line === p.line);
    const mult = at.find(o => o.overMult != null && o.underMult != null);
    if (mult) return `Over ${fmt(mult.overMult)}× · Under ${fmt(mult.underMult)}× <small>${esc(BOOK[mult.book] || mult.book)} payouts</small>`;
    const pr = at.find(o => o.pOver != null);
    if (pr) return `Over ${pct(pr.pOver)}% · Under ${100 - pct(pr.pOver)}% <small>${esc(BOOK[pr.book] || pr.book)} price</small>`;
    return '';
  }
  function withLine(p, rest, o) {
    const PD = window.flPredictions, K = window.flLabCore;
    const g = PD?.gradeOf ? PD.gradeOf(p) : (p.grade?.grade ? p.grade : K?.grade(p));
    const W = PD?.warnsOf ? PD.warnsOf(p) : [];
    const sp = K?.splits ? K.splits(p.games, { line: p.line, side: p.side, yes: p.yes, opp: p.v?.event?.opp || p.opp, oppAbbr: p.v?.event?.oppAbbr }) : null;
    const season = sp?.windows?.find(w => w.key === 'season'), vs = sp?.vsOpp, dec = w => w.n - w.push;
    const tiers = [p.smp?.n ? `<li><span class="lb">Hit rate, ${esc(p.smp.label)}</span><b class="num">${p.smp.hits} of ${p.smp.n}</b></li>` : '',
      season && dec(season) && season.n > (p.smp?.n || 0) ? `<li><span class="lb">This season</span><b class="num">${season.hit} of ${dec(season)}</b></li>` : '',
      vs && dec(vs) ? `<li><span class="lb">${esc(vs.label)}</span><b class="num">${vs.hit} of ${dec(vs)}</b></li>` : ''].join('');
    const pr = prices(p);
    return `<section class="card lnc lnc-on" aria-labelledby="lcH">
      <div class="lnc-1"><h2 id="lcH" class="lnc-h">${dayName(+p.start)}</h2><b class="lnc-mk">${esc(p.text)}</b>${pr ? `<span class="lnc-pr num">${pr}</span>` : ''}</div>
      <div class="lnc-2"><span class="lnc-ch">Floodlight’s chance <b class="num">${pct(p.ours)}%</b></span>${g ? `<span class="lnc-g">Evidence <b class="pd-gl g-${esc(g.grade)}">${esc(g.grade)}</b> <span>${esc(g.word)}</span></span>` : ''}</div>
      <details class="lnc-more"${o.wide ? ' open' : ''}><summary>Details</summary>
        <ul class="lnc-tiers">${tiers}<li><span class="lb">Supported edge</span><b class="num">${p.sedge == null ? '–' : edgeTxt(p.sedge)}</b>${p.sedge == null ? '<small>No market price, so no edge</small>' : ''}</li></ul>
        ${W.length ? `<p class="lnc-w"><span class="lb">Thing to weigh</span><b>${esc(W[0][0])}</b><small>${esc(W[0][1])}</small></p>` : ''}
        <p class="lb lnc-src">${esc((p.books || []).map(b => BOOK[b] || b).join(', ') || 'Provider')}${p.verifiedAt ? ` · verified ${esc(ago(p.verifiedAt))}` : ''}${rest ? ` · ${rest} more ${rest === 1 ? 'line' : 'lines'} for this game` : ''}</p>
        ${context(o.context)}<div class="lnc-acts"><button type="button" class="bt sm" data-lcopen="${esc(p.mid || p.id)}">Open the research</button><button type="button" class="bt sm ghost" data-pfact="board">${ic('plus', 16)}Add to board</button><button type="button" class="bt sm ghost" data-pfact="compare">${ic('compare', 16)}Compare</button></div>
      </details></section>`;
  }
  /* no line: what we can say from form alone */
  function form(f) {
    if (!f || !Array.isArray(f.games) || f.games.length < 3) return '';
    const g = f.games.slice(0, 10), avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length, l10 = avg(g);
    const rows = [f.season != null && isFinite(f.season) ? `<li><b class="num">${fmt(Math.round(l10 * 10) / 10)}</b> ${esc(f.stat)} a game over the last ${g.length}, against <b class="num">${fmt(Math.round(f.season * 10) / 10)}</b> this season</li>` : `<li><b class="num">${fmt(Math.round(l10 * 10) / 10)}</b> ${esc(f.stat)} a game over the last ${g.length}</li>`,
      f.season != null && isFinite(f.season) ? `<li>Above the season average in <b class="num">${g.filter(v => v > f.season).length} of ${g.length}</b> games</li>` : ''];
    const m = (f.minutes || []).filter(x => x != null && isFinite(x));
    if (m.length >= 8) { const m5 = avg(m.slice(0, 5)), m20 = avg(m.slice(0, 20)); rows.push(`<li>Minutes: <b class="num">${fmt(Math.round(m5 * 10) / 10)}</b> over the last 5, against <b class="num">${fmt(Math.round(m20 * 10) / 10)}</b> over the last ${Math.min(20, m.length)}</li>`) }
    return `<div class="lnc-form"><h3 class="lnc-fh">What we can say without a line</h3><p class="lnc-tag">Form, not a bet: no line has been posted.</p><ul>${rows.filter(Boolean).join('')}</ul></div>`;
  }
  function tell(lab, name) {
    const A = window.flAlerts; if (!A?.watchPosts) return '';
    const o = { sport: lab, player: name };
    return A.postsFor(o) ? `<p class="px-told" role="status">${ic('check', 16)}<span>You’ll be told when ${esc(name)}’s first line posts.</span> <button type="button" class="lk" data-lctell="off">Turn off<span class="sr-only"> the alert for ${esc(name)}’s first line</span></button></p>`
      : `<button type="button" class="bt sm px-tell" data-lctell="on">${ic('bell', 16)}Tell me when it posts</button>`;
  }
  function context(rows) {
    const ok = (rows || []).filter(r => r && r.value);
    return ok.length ? `<dl class="lnc-ctx">${ok.map(r => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)}${r.source ? `<small>${esc(r.source)}${r.at ? `, ${esc(ago(r.at))}` : ''}</small>` : ''}</dd></div>`).join('')}</dl>` : '';
  }
  function card(o) {
    const L = lines(o.lab, o.name, o.again || (() => {}));
    if (L == null) return '';   // the lines aren't in hand yet (or this sport has none): say nothing rather than guess
    if (L.length) return withLine(L[0], L.length - 1, o);
    return `<section class="card lnc lnc-off" aria-labelledby="lcH"><h2 id="lcH" class="lnc-h">No line posted yet for ${esc(o.name)}.</h2>
      ${o.next?.text ? `<p class="lnc-next">Next game: ${esc(o.next.text)}.</p>` : ''}${tell(o.lab, o.name)}
      ${form(o.form) || context(o.context) ? `<details class="lnc-more"${o.wide ? ' open' : ''}><summary>Form and context</summary>${form(o.form)}${context(o.context)}</details>` : ''}</section>`;
  }
  // the buttons: open the research on this line, and the notify switch
  document.addEventListener('click', e => {
    const op = e.target.closest?.('[data-lcopen]'); if (op) { const p = window.flMarkets?.get?.(op.dataset.lcopen); if (!p) return; try { if (typeof leaveSheet === 'function') leaveSheet() } catch (x) {} return window.flLab?.open?.({ sport: p.sport, name: p.name, kind: 'player', stat: p.k, line: p.line, side: p.side }) }
    const tl = e.target.closest?.('[data-lctell]'); if (!tl) return;
    const w = window.flProfile?.who?.(); if (!w?.lab || !w.name) return;
    const o = { sport: w.lab, player: w.name };
    if (tl.dataset.lctell === 'on') window.flAlerts?.watchPosts(o); else window.flAlerts?.unwatchPosts(o);
    try { if (typeof renderSheet === 'function') renderSheet() } catch (x) {}
    document.querySelector(tl.dataset.lctell === 'on' ? '[data-lctell="off"]' : '[data-lctell="on"]')?.focus();
  });
  window.flLineCard = { card, lines, form };
})();
