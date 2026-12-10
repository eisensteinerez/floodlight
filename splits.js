/* Floodlight · the Lab's research pool in the browser, and two shared pieces built on it.
     flPool.load(sport)            -> Promise<model>   /api/lab/pool once per sport, kept 10 minutes (trendcore.js parse);
                                    the last answer is kept on the device 6 hours and drawn at once (model.cached)
     flPool.get(sport)             -> the model if loaded, else null
     flMatchups.load(sport)        -> Promise<void>    the pool, then defense vs position is ready for rank()
     flMatchups.rank(sport, stat, opp, pos?) -> { rank, of, n, diff, avg, grp } or null (pos null: all positions;
                                    null when the cell has fewer than 5 games or the pool isn't loaded)
     flSplits.html(games, o)       -> the tabbed splits module's markup (o: { line, side, stat, opp, mate, tab, id })
     flSplits.table(games, o)      -> every split in one compact table (a heading row per group), for a page with room;
                                    o.noMate leaves out the teammate group (a page with its own teammate tool)
     flSplits.mount(el, o)         -> draws it into el and wires the tabs. o: { sport, name, stat, line, side, opp,
                                    games? } With no games given it uses the pool (no Lab search is spent); a teammate
                                    picker lists the player's teammates in the pool.
   Every row shows n. Under 5 games a row says "Too few games" instead of a rate (the one-table view leaves it out and
   counts what it left out). Nothing is estimated. */
(() => {
  const T = () => window.flTrend, K = () => window.flKit;
  const esc = s => (window.flCore?.esc ? flCore.esc(s) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));
  const fmt = v => v == null || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const pc = r => r == null ? '–' : Math.round(r * 100) + '%';
  const sgn = v => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v));

  /* ---------- the pool ----------
     Kept 10 minutes in memory. The last answer per sport is also kept on this device (localStorage, 6 hours), so a
     page can draw at once while today's read is on its way: that model says cached: true, and every line whose game
     has started since is marked closed (a cached line is never shown as open after its start). */
  const P = new Map(), KEEP = 10 * 6e4, DISK = 6 * 36e5, dkey = sport => 'fl.labPool.' + sport;
  function fromDisk(sport) {
    try { const raw = localStorage.getItem(dkey(sport)); if (!raw) return null; const d = JSON.parse(raw); if (!d?.pool || Date.now() - d.saved > DISK) return null;
      const now = Date.now(), m = T().parse(d.pool); m.cached = true; m.savedAt = d.saved;
      for (const p of m.players) for (const l of p.lines) if (l.open && l.start && l.start <= now) { l.open = false; l.why = 'Started since this was saved' }
      return m } catch { return null }
  }
  function toDisk(sport, pool) { try { const s = JSON.stringify({ saved: Date.now(), pool }); if (s.length < 2.5e6) localStorage.setItem(dkey(sport), s) } catch { /* storage full or blocked: the page still works */ } }
  function load(sport, o = {}) {
    const have = P.get(sport);
    if (have && !o.force && (have.pending || (!have.model?.cached && Date.now() - have.at < KEEP))) return have.pending || Promise.resolve(have.model);
    const disk = !have?.model && !o.force ? fromDisk(sport) : null;
    const pending = flCore.fetchJSON(`/api/lab/pool?sport=${encodeURIComponent(sport)}`, { timeout: 45000, message: (s, d) => d?.error || (s === 403 ? 'Your account doesn’t include the Lab.' : 'The research pool did not load.') })
      .then(d => { const model = T().parse(d); P.set(sport, { at: Date.now(), model }); toDisk(sport, d); document.dispatchEvent(new CustomEvent('fl:pool', { detail: { sport } }));
        // the server answered within its time budget with only some players: ask once more when the rest should be in,
        // or with its kept answer while a fresh read runs behind it (stale): ask once more when that read should be in
        if ((d.partial || d.stale) && !o.again) setTimeout(() => load(sport, { force: true, again: true }).catch(() => {}), d.partial ? 40000 : 30000);
        return model })
      .catch(e => { console.warn('[lab pool]', sport, e.message); const cur = P.get(sport); if (cur?.pending === pending) { if (cur.model) P.set(sport, { at: cur.at, model: cur.model, failed: e.message }); else P.delete(sport) } throw e });
    P.set(sport, { at: Date.now(), model: have?.model || disk || null, pending });
    if (disk) setTimeout(() => document.dispatchEvent(new CustomEvent('fl:pool', { detail: { sport, cached: true } })), 0);
    return pending;
  }
  const get = sport => P.get(sport)?.model || null;
  const status = sport => { const h = P.get(sport); return h ? { pending: !!h.pending, failed: h.failed || '', cached: !!h.model?.cached } : null };
  window.flPool = { load, get, status };

  /* ---------- matchups for other pages ---------- */
  const DV = new Map();
  function table(sport, stat, o = {}) {   // o.last: each defense's last N games only (the Matchups page's "Last 10")
    const m = get(sport); if (!m) return null;
    const key = sport + '|' + stat + '|' + (m.at || 0) + '|' + (+o.last || 0); if (!DV.has(key)) DV.set(key, T().dvp(m, stat, { last: +o.last || 0 }));
    return DV.get(key);
  }
  function rank(sport, stat, opp, pos) {
    const d = table(sport, stat); if (!d || !opp) return null;
    const grp = pos == null || pos === '' ? '*' : (T().groups(sport).some(g => g[0] === pos) ? pos : T().grpOf(sport, pos)) || '*';
    const row = d.teams.find(t => t.team === String(opp).toUpperCase()), c = row?.cells[grp];
    return c && c.rank ? { rank: c.rank, of: c.of, n: c.n, diff: c.diff, avg: c.avg, grp } : null;
  }
  window.flMatchups = { load: sport => load(sport).then(() => {}), rank, table };

  /* ---------- the splits module ---------- */
  function rowHtml(r, o) {
    const word = o.side === 'under' ? 'Under' : 'Over';
    if (r.hidden) return `<tr class="sp-r is-few"><th scope="row">${esc(r.label)}</th><td class="n">${r.n}</td><td colspan="3"><span class="sp-few">Too few games to rate</span></td></tr>`;
    const tone = K()?.tone ? K().tone(r.rate) : '', aria = `${r.label}: ${word.toLowerCase()} ${fmt(o.line)} in ${r.hit} of ${r.dec} games${r.push ? `, ${r.push} on the line` : ''}. Average ${fmt(r.avg)}.`;
    return `<tr class="sp-r"><th scope="row">${esc(r.label)}</th><td class="n">${r.n}</td>
      <td><span class="kit-hr ${tone}" role="img" aria-label="${esc(aria)}"><b aria-hidden="true">${pc(r.rate)}</b><span class="kit-hr-f" aria-hidden="true">${r.hit}/${r.dec}</span></span></td>
      <td class="n">${fmt(r.avg)}</td><td class="n sp-d ${r.diff > 0 ? 'is-up' : r.diff < 0 ? 'is-dn' : ''}">${sgn(r.diff)}</td></tr>`;
  }
  function html(games, o = {}) {
    const tabs = T().split(games, +o.line, o.side, { opp: o.opp, mate: o.mate, mateNote: o.mateNote }), id = o.id || 'sp' + Math.random().toString(36).slice(2, 7);
    const on = tabs.some(t => t.tab === o.tab) ? o.tab : 'recent', word = o.side === 'under' ? 'Under' : 'Over';
    const panel = t => `<div class="sp-p" role="tabpanel" id="${id}-p-${t.tab}" aria-labelledby="${id}-t-${t.tab}"${t.tab === on ? '' : ' hidden'} tabindex="0">
      ${t.tab === 'mate' ? (o.mateSel || '') : ''}
      ${t.rows.length ? `<table class="kit-table sp-t"><caption class="sr-only">${esc(o.stat || 'Stat')} against ${fmt(o.line)}, ${esc(t.label)}</caption>
        <thead><tr><th scope="col">Split</th><th scope="col" class="n" title="Games in this split">Games</th><th scope="col" title="${word} ${fmt(o.line)}: games that cleared it, out of the games that didn’t land on the line">${word} ${fmt(o.line)}</th><th scope="col" class="n" title="Average ${esc(o.stat || '')} in these games">Avg</th><th scope="col" class="n" title="Average against the line, in the ${word.toLowerCase()}’s favour">vs line</th></tr></thead>
        <tbody>${t.rows.map(r => rowHtml(r, o)).join('')}</tbody></table>` : `<p class="kit-meta sp-none">${esc(t.none || 'Nothing to show.')}</p>`}</div>`;
    return `<section class="sp" data-sp="${id}" aria-label="Splits: ${esc(o.stat || 'stat')} against ${fmt(o.line)}">
      <div class="sp-h"><h3 class="sp-title">Splits</h3><p class="kit-meta">${word} ${fmt(o.line)} ${esc(o.stat || '')} · rates hidden under 5 games</p></div>
      <div class="sp-tabs" role="tablist" aria-label="Split by">${tabs.map(t => `<button type="button" role="tab" class="sp-tab" id="${id}-t-${t.tab}" data-sptab="${t.tab}" aria-controls="${id}-p-${t.tab}" aria-selected="${t.tab === on}" tabindex="${t.tab === on ? 0 : -1}">${esc(t.label)}</button>`).join('')}</div>
      ${tabs.map(panel).join('')}</section>`;
  }
  // the tabs: click and the arrow keys (one listener for every splits module on the page)
  function select(box, tab, focus) {
    box.querySelectorAll('[data-sptab]').forEach(b => { const on = b.dataset.sptab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus() });
    box.querySelectorAll('.sp-p').forEach(p => { p.hidden = !p.id.endsWith('-p-' + tab) });
    box.dataset.tab = tab;
  }
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-sptab]'); if (!b) return; const box = b.closest('.sp'); select(box, b.dataset.sptab); MOUNTS.get(box.parentElement)?.onTab?.(b.dataset.sptab) });
  document.addEventListener('keydown', e => {
    const b = e.target.closest?.('[data-sptab]'); if (!b || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const all = [...b.parentElement.querySelectorAll('[data-sptab]')], i = all.indexOf(b), to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    e.preventDefault(); select(b.closest('.sp'), all[to].dataset.sptab, true); MOUNTS.get(b.closest('.sp').parentElement)?.onTab?.(all[to].dataset.sptab);
  });

  const MOUNTS = new WeakMap();
  function mount(el, o = {}) {
    if (!el) return;
    const st = { tab: 'recent', mate: '', ...MOUNTS.get(el)?.st }, nmEq = (a, b) => T().nm(a) === T().nm(b);
    const draw = () => {
      const m = get(o.sport), me = m?.players.find(p => nmEq(p.name, o.name));
      const gs = o.games || (me ? T().games(me, o.stat) : null);
      if (!gs && P.get(o.sport)?.pending && !m) { el.innerHTML = `<section class="sp" aria-busy="true"><div class="sp-h"><h3 class="sp-title">Splits</h3></div>${K()?.skel ? K().skel('line', 4) : ''}<p class="sr-only" role="status">Loading splits</p></section>`; return }
      if (!gs) { el.innerHTML = `<section class="sp"><div class="sp-h"><h3 class="sp-title">Splits</h3></div>${K()?.state ? K().state({ kind: 'empty', inline: true, title: 'No splits for this player yet', body: 'Splits cover the players with lines today. Open them from the Lab’s Trend Finder or Prop Board.' }) : ''}</section>`; return }
      const mates = m && me ? m.players.filter(p => p.team && p.team === me.team && !nmEq(p.name, me.name)) : [];
      const mate = mates.find(p => nmEq(p.name, st.mate));
      const sel = mates.length ? `<label class="sp-mate"><span>Teammate</span><select class="inp sm" data-spmate>${['<option value="">Choose a teammate</option>', ...mates.map(p => `<option${mate === p ? ' selected' : ''}>${esc(p.name)}</option>`)].join('')}</select></label>` : '';
      el.innerHTML = html(gs, { ...o, tab: st.tab, mate: mate ? { name: mate.name, games: mate.all } : null, mateSel: sel,
        mateNote: mates.length ? 'Choose a teammate to compare the games they played with the games they missed.' : 'No teammate of this player has lines today, so there is no log to compare with.' });
    };
    const rec = { st, onTab: t => { st.tab = t } };
    MOUNTS.set(el, rec);
    if (!el.dataset.spw) { el.dataset.spw = '1'; el.addEventListener('change', e => { if (!e.target.matches('[data-spmate]')) return; st.mate = e.target.value; st.tab = 'mate'; MOUNTS.get(el)?.draw(); el.querySelector('[data-spmate]')?.focus() }) }
    rec.draw = draw;
    if (!o.games && !get(o.sport) && o.sport) { const p = load(o.sport); draw(); p.then(draw, () => draw()) } else draw();
  }
  // every split at once, one compact table with a heading row per group (the Lab's Splits page): o as html()
  function allTable(games, o = {}) {
    const tabs = T().split(games, +o.line, o.side, { opp: o.opp, mate: o.mate, mateNote: o.mateNote }), word = o.side === 'under' ? 'Under' : 'Over';
    // a split under 5 games is left out, and a group with none left goes too: the table ends with how many were left out
    let few = 0;
    const group = t => { const rows = t.rows.filter(r => !r.hidden); few += t.rows.length - rows.length;
      return rows.length ? `<tbody class="sp-g"><tr class="sp-gh"><th scope="colgroup" colspan="5">${esc(t.label)}</th></tr>${rows.map(r => rowHtml(r, o)).join('')}</tbody>` : '' };
    const body = tabs.filter(t => !(o.noMate && t.tab === 'mate')).map(group).join('');
    const note = few ? `<p class="kit-meta sp-left">${few} ${few === 1 ? 'split has' : 'splits have'} fewer than ${T().MIN_N} games, so ${few === 1 ? 'it is' : 'they are'} left out.</p>` : '';
    if (!body) return `<p class="kit-meta sp-left">Every split has fewer than ${T().MIN_N} games so far, so none is rated yet.</p>`;
    return `<table class="kit-table sp-t sp-all"><caption class="sr-only">${esc(o.stat || 'Stat')} against ${fmt(o.line)}, every split</caption>
      <thead><tr><th scope="col">Split</th><th scope="col" class="n" title="Games in this split">Games</th><th scope="col" title="${word} ${fmt(o.line)}: games that cleared it, out of the games that didn’t land on the line">${word} ${fmt(o.line)}</th><th scope="col" class="n">Avg</th><th scope="col" class="n" title="Average against the line, in the ${word.toLowerCase()}’s favour">vs line</th></tr></thead>
      ${body}</table>${note}`;
  }
  window.flSplits = { html, table: allTable, mount };
})();
