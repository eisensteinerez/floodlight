/* Floodlight · the Track record card: the track record in one small card, for Predictions, Home and the landing page.
   Two records, never one number: game picks and player props each have their own hits, misses and hit rate, and a
   hit rate is only printed from 25 graded picks (recordmath.js tiers; under 100 it says "Limited sample").
   Where the numbers come from: /api/record/stats (the Model thread's recordstats.py, public, cached a minute), one call
   per kind, all time: hits, misses, units and ROI over the priced picks, and units over time for the sparkline. Its
   sums are Pick history's (tests/ui_dec8/r6_record_stats.test.js). If it does not answer, /api/grading/status gives the
   counts alone, so the card still says something true.
   flRecordCard.mount(el, { compact }) draws into el and keeps it current; flRecordCard.html(data, o) is the pure part. */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = () => window.flRecordMath;
  const pc = v => `${Math.round(v * 100)}%`;
  const signed = (v, d = 1) => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  const KINDS = [['games', 'Game picks', 'match'], ['props', 'Player props', 'prop']];
  const C = { stats: null, status: null, at: 0, asking: null, els: new Map() };

  /* ---------- the numbers ---------- */
  // one kind from /api/record/stats: early tier carries counts only (its rates and units are null by design)
  function fromStats(st) {
    if (!st) return null;
    return Object.fromEntries(KINDS.map(([k]) => { const t = st[k]?.totals || {}, u = st[k]?.unitsOverTime || [];
      return [k, { won: t.won || 0, lost: t.lost || 0, units: t.units ?? null, roi: t.roi ?? null, staked: t.staked || 0, spark: u.map(x => x.cumUnits).filter(v => typeof v === 'number'),
        days: u.map(x => ({ n: x.n || 0, won: x.won || 0 })) }] }));
  }
  function fromStatus(s) {
    const r = s?.records; if (!r) return null;
    return Object.fromEntries(KINDS.map(([k]) => [k, r[k] ? { won: r[k].won || 0, lost: r[k].lost || 0 } : { won: 0, lost: 0 }]));
  }
  function data() { return fromStats(C.stats) || fromStatus(C.status) }

  /* ---------- the picture ---------- */
  function spark(xs, label) {
    if (!xs || xs.length < 5) return '';
    const W = 120, H = 32, lo = Math.min(0, ...xs), hi = Math.max(0, ...xs), y = v => 2 + (1 - (v - lo) / (hi - lo || 1)) * (H - 4), x = i => i / (xs.length - 1) * (W - 6) + 1;
    const end = xs[xs.length - 1];
    return `<svg class="rc-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><line class="rc-zero" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>
      <path class="rc-ln${end < 0 ? ' is-neg' : ''}" d="${xs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')}"/><circle class="rc-end${end < 0 ? ' is-neg' : ''}" cx="${x(xs.length - 1).toFixed(1)}" cy="${y(end).toFixed(1)}" r="3"/></svg>`;
  }
  /* v4 (the prototype's .tiles): one tile per graded pick, the last 20, from the record's own days (unitsOverTime:
     graded picks and hits per day, oldest first). Inside one day the order of its picks isn't sent, so a day's hits are
     drawn before its misses; the label says the tiles run by day. No days (the counts-only fallback): no tiles. */
  const TILES = 20;
  function tiles(d, name) {
    if (!d.days || !d.days.length) return '';
    const xs = d.days.flatMap(x => [...Array(x.won).fill('w'), ...Array(Math.max(0, x.n - x.won)).fill('l')]).slice(-TILES);
    if (!xs.length) return '';
    const w = xs.filter(x => x === 'w').length;
    return `<div class="fl-rec-tiles" role="img" aria-label="${esc(`Last ${xs.length} graded ${name.toLowerCase()}, by day, oldest first: ${w} won, ${xs.length - w} lost`)}">${xs.map(x => `<i class="is-${x}"></i>`).join('')}</div><p class="fl-rec-cap">Last ${xs.length} graded, by day</p>`;
  }
  function one(k, name, d, o) {
    const n = d.won + d.lost, t = RM() ? RM().tier(n) : n < 25 ? 'early' : n < 100 ? 'small' : 'full', iv = t !== 'early' && RM() ? RM().wilson(d.won, n) : null;
    const tag = t === 'early' ? '<span class="rc-tag">Early results</span>' : t === 'small' ? '<span class="rc-tag">Limited sample</span>' : '';
    const big = t === 'early' ? `<b class="rc-big num">${d.won}–${d.lost}</b>` : `<b class="rc-big num">${pc(d.won / n)}</b>`;
    const sub = t === 'early' ? `${n} graded · hit rate from 25` : `${d.won}–${d.lost} · likely ${pc(iv[0])}–${pc(iv[1])}`;
    const units = d.units != null && t !== 'early' ? `<span class="rc-u num${d.units < 0 ? ' is-neg' : ''}">${signed(d.units)}u</span><small>ROI ${signed(d.roi * 100)}% · ${d.staked} priced</small>` : '';
    if (o.compact) return `<div class="rc-k" data-rc="${k}"><span class="rc-name">${esc(name)}</span><span class="rc-line">${big}<span class="rc-sub">${esc(t === 'early' ? `${n} graded` : `${d.won}–${d.lost}`)}</span>${d.units != null && t !== 'early' ? `<span class="rc-u num${d.units < 0 ? ' is-neg' : ''}">${signed(d.units)}u</span>` : ''}</span></div>`;
    // the prototype's record: the big number, wins and losses with the sample note, then the tiles
    const note = !n ? 'Nothing graded yet' : t === 'early' ? 'Early results · a hit rate is shown from 25 graded' : `${t === 'small' ? 'Limited sample · ' : ''}${n} graded, likely ${pc(iv[0])}–${pc(iv[1])}`;
    return `<div class="rc-k fl-rec-k" data-rc="${k}"><h3 class="fl-rec-name">${esc(name)}</h3>
      <div class="fl-rec-line"><b class="fl-rec-big num">${t === 'early' ? (n ? `${d.won}–${d.lost}` : '–') : pc(d.won / n)}</b><span class="fl-rec-wl"><span>${d.won} ${d.won === 1 ? 'win' : 'wins'} · ${d.lost} ${d.lost === 1 ? 'loss' : 'losses'}</span><small>${esc(note)}</small></span></div>
      ${tiles(d, name)}${units ? `<p class="rc-units">${units}</p>` : ''}</div>`;
  }
  function html(D, o = {}) {
    const link = o.link === false ? '' : `<button type="button" class="lk rc-more" data-page="history">${o.compact ? 'Track record' : 'See every graded pick'}</button>`;
    if (!D) return o.compact ? '' : `<section class="rc tr-box fl-rec" aria-label="Track record"><h2 class="rc-h">Track record</h2><p class="lb" role="status">${o.loading ? 'Loading the record…' : 'The record didn’t load just now.'}</p>${link}</section>`;
    if (o.compact) return `<div class="rc rc-c" role="group" aria-label="Track record">${KINDS.map(([k, name]) => one(k, name, D[k] || { won: 0, lost: 0 }, o)).join('')}${link}</div>`;
    return `<section class="rc tr-box fl-rec" aria-labelledby="rc-h-${o.id || 'x'}"><div class="fl-rec-top"><h2 class="rc-h" id="rc-h-${o.id || 'x'}">Track record</h2>${o.link === false ? '' : '<button type="button" class="tr-gold rc-more" data-page="history">Details</button>'}</div>
      <div class="fl-rec-two">${KINDS.map(([k, name]) => one(k, name, D[k] || { won: 0, lost: 0 }, o)).join('')}</div>
      <p class="fl-rec-fine rc-fine">Two records: a hit rate is never added up across game picks and player props. Every pick is locked before the start and graded from the official result. Misses stay on the list.</p></section>`;
  }

  /* ---------- mounting ---------- */
  const json = u => fetch(u, { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null);
  function ask() {
    if (C.asking || ((C.stats || C.status) && Date.now() - C.at < 120000)) return C.asking;
    C.asking = Promise.all([json('/api/record/stats?days=0&kind=match'), json('/api/record/stats?days=0&kind=prop')]).then(async ([m, p]) => {
      if (m?.totals && p?.totals) C.stats = { games: m, props: p }; else C.status = await json('/api/grading/status') || C.status;
      C.at = Date.now(); C.asking = null; paint() });
    return C.asking;
  }
  function put(el, o) { const h = html(data(), { ...o, loading: !!C.asking }); if (el.dataset.rcHtml !== h) { el.innerHTML = h; el.dataset.rcHtml = h } }
  function paint() { for (const [el, o] of C.els) { if (!el.isConnected) C.els.delete(el); else put(el, o) } }
  function mount(el, o = {}) {
    if (!el) return; C.els.set(el, o);
    ask(); put(el, o);
  }
  // a pick was just graded on this page: ask again on the next mount
  document.addEventListener('fl:record', () => { C.at = 0 });
  window.flRecordCard = { mount, html, data };
})();
