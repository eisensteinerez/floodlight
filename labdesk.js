/* Floodlight · three Lab pages for what you keep: Compare (#/lab/compare), Watchlist (#/lab/watchlist) and Slip Builder
   (#/lab/slip). What they hold lives in labacts.js (flLabActs); these pages only read and draw it.
   Where every number comes from, and nothing else is used:
     lines tonight     the verified market feed (markets.js, flMarkets.open): only open markets, never an expired line
     game logs         /api/lab/player (lab.py): each player's games with every stat, newest first
     availability      the injury report the site already reads (injuries.js)
   Compare: 2 to 4 players on one stat. One table lines them up (line, our lean, L5/L10/L20, H2H, season, average and
   median against the line, home and away, minutes, streak), the best value in each row is marked, and one chart lays
   their game logs over each other, oldest on the left, each player's own line dashed in their colour.
   Watchlist: starred players and props, tonight's open lines for each, and what changed since the last visit on this
   device or account: a new line, a line that moved, a line taken down, an injury status that changed.
   Slip Builder: research only. Each leg's hit rates; for legs that share games (the same player, or teammates on the
   same night) how often they all hit together, with the number of shared games, set against what you would expect if
   they were unrelated. No bets are placed, no payouts or odds are shown. A rate is hidden below 5 games and n is
   always shown.
   The pages plug into the Lab's sub-page registry (labpage.js, flLabSub) and fall back to their own pages before it
   exists. */
(() => {
  const root = document.documentElement;
  const { esc } = flCore;
  const ic = (n, s = 18) => window.flShell?.ic?.(n, s) || '';
  const A = () => window.flLabActs, Kit = () => window.flKit, LC = () => window.flLabCore;
  const fmt = v => v == null || v === '' || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  // averages always one decimal (docs/definitions.md "Average", flFmt.avg): never "3" beside "3.8"
  const avg1 = v => window.flFmt ? window.flFmt.avg(v) : v == null || !isFinite(v) ? '–' : (+v).toFixed(1);
  const pc = r => r == null || !isFinite(r) ? '–' : Math.round(r * 100) + '%';
  const sg = v => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v));
  /* the one Edge (docs/definitions.md): the Model estimate minus the market's chance, whole points (flMarket.edge, the
     figure Home and the Lab overview show). "Hit rate vs market" (edgeMkt) is a different number and keeps that name. */
  const edgeOf = p => { if (!p) return null; const e = window.flMarket?.edge ? window.flMarket.edge(p) : p.edge; return typeof e === 'number' && isFinite(e) && p.market != null ? Math.round(e) : null };
  const norm = s => A()?.norm ? A().norm(s) : String(s || '').toLowerCase().trim();
  const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
  const MIN_N = 5;
  const SKEL_MS = 8000;
  const SPORTS = [['nba', 'NBA'], ['wnba', 'WNBA'], ['nfl', 'NFL'], ['nhl', 'NHL'], ['mlb', 'MLB'], ['soccer', 'Soccer']];
  const SPORT = Object.fromEntries(SPORTS);
  const initials = n => esc(String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
  const face = (src, name, cls = 'avx') => `<span class="${cls}">${src ? `<img src="${esc(src)}" alt="" width="40" height="40" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<span aria-hidden="true">${initials(name)}</span></span>`;
  const ago = t => window.flFmt ? window.flFmt.ago(t) : '';   // fmt.js: one rule for "… ago", singular and plural
  const day = t => { if (!t) return ''; const d = new Date(t); return isNaN(d) ? '' : `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` };
  const shortDate = t => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '' };
  // a stat term with its "?": the meaning on the spot (labacts.js flLabActs.tip), the full list at #/lab/glossary
  const gloss = (k, label) => A()?.tip ? A().tip(k, label) : esc(label);
  const listOf = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  const say = t => { const a = document.getElementById('announce'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = t }, 30) } };

  /* ---------- data ---------- */
  const LOGS = new Map();   // sport|name -> { at, p }
  function playerLog(sport, name, force) {
    const key = sport + '|' + norm(name), have = LOGS.get(key);
    if (have && !force && Date.now() - have.at < 5 * 60000) return have.p;
    const p = flCore.fetchJSON(`/api/lab/player?sport=${encodeURIComponent(sport)}&name=${encodeURIComponent(name)}`, { lenient: true, timeout: 30000, timeoutMessage: 'It took too long to answer.', message: (s, d) => d.error || 'It did not load.' })
      .then(d => { if (!d || d.error || !Array.isArray(d.games)) throw new Error(d?.error || 'No games came back.'); return { ...d, games: d.games.map(g => ({ ...g, date: Date.parse(g.date) || null })) } });
    LOGS.set(key, { at: Date.now(), p }); p.catch(() => LOGS.delete(key));
    return p;
  }
  // one stat's games in the shape flKit and flLabCore read: { v, opp, oppAbbr, home, min, date }, newest first
  const statGames = (d, k) => (d?.games || []).filter(g => g.v && g.v[k] != null).map(g => ({ v: +g.v[k], opp: g.opp, oppAbbr: g.oppAbbr, home: g.home, min: g.min, date: g.date }));
  const MK = () => window.flMarkets;
  const marketsFor = sports => MK() ? MK().list({ sports }).then(() => sports.flatMap(s => MK().open(s) || [])) : Promise.resolve([]);
  const openNow = sport => (MK()?.open?.(sport) || []);
  const findMarket = (list, sport, name, k) => list.find(p => p.sport === sport && norm(p.name) === norm(name) && (!k || p.k === k)) || null;
  const statusOf = (sport, name) => { const I = window.flInjuries; if (!I?.ready?.(sport)) return null; const s = I.status(sport, name); return s ? { lv: I.level(s.status), name: I.LEVEL_NAME[I.level(s.status)] || s.status } : { lv: 'active', name: 'Active' } };

  /* the numbers for one player on one stat against one line (the Lab's own count: pushes leave the rate) */
  function readOf(games, line, side, opp) {
    const over = side !== 'under', has = line != null && isFinite(line);
    const ws = has && Kit()?.windows ? Kit().windows(games, { line, side, opp: opp?.name, oppAbbr: opp?.abbr }) : [];
    const sp = has && LC()?.splits ? LC().splits(games, { line, side, opp: opp?.name, oppAbbr: opp?.abbr }) : null;
    const v10 = games.slice(0, 10).map(g => g.v), mins = games.slice(0, 5).map(g => g.min).filter(m => m != null), minsAll = games.map(g => g.min).filter(m => m != null);
    let streak = 0; if (has) for (const g of games) { if (g.v === line) break; if (over ? g.v > line : g.v < line) streak++; else break }
    return { ws, sp, avg10: mean(v10), med10: median(v10), n10: v10.length, mins5: mean(mins), nMins5: mins.length, minsAll: mean(minsAll), nMinsAll: minsAll.length, streak, line: has ? line : null, side: over ? 'over' : 'under' };
  }
  const rateCell = (w, label) => {
    if (!w || !w.n) return { html: `<span class="ld-na">–</span><small>no games</small>`, v: null, aria: `${label}: no games` };
    const dec = w.n - (w.push || 0), r = dec ? w.hit / dec : null;
    if (dec < MIN_N && label !== 'Last 5') return { html: `<span class="ld-na">–</span><small>${dec} ${dec === 1 ? 'game' : 'games'}, too few</small>`, v: null, aria: `${label}: only ${dec} games, too few for a rate` };
    return { html: `<span class="kit-hr ${Kit()?.tone?.(r) || ''}"><b>${pc(r)}</b><small class="kit-hr-f">${w.hit}/${dec}</small></span>`, v: r, n: dec, aria: `${label}: ${pc(r)}, ${w.hit} of ${dec}` };
  };

  /* ---------- the slow and failed states: a skeleton never stays more than 8 seconds ---------- */
  function slowGuard(key, el, redraw) {
    clearTimeout(slowGuard.t[key]);
    slowGuard.t[key] = setTimeout(() => { if (el.isConnected && el.querySelector('[data-ld-skel]')) { slowGuard.slow[key] = true; redraw() } }, SKEL_MS);
  }
  slowGuard.t = {}; slowGuard.slow = {};
  const skel = (n = 3) => `<div data-ld-skel aria-hidden="true">${Kit()?.skel ? Kit().skel('line', n, ['44%', '28%', '18%']) : ''}</div><p class="sr-only" role="status">Loading…</p>`;
  const slowState = (title, attrs) => Kit()?.state ? Kit().state({ kind: 'slow', title, body: 'This usually takes a few seconds.', action: { label: 'Try again', attrs } }) : `<p role="status">${esc(title)} <button type="button" class="bt ghost sm" ${attrs}>Try again</button></p>`;

  /* ---------- page frame ---------- */
  // the page header is Lab Core's shared one (labhub.js flLabUI.head); a page opened outside the Lab menu gets a way back.
  // Compare's own Copy link (in its controls) carries the players, so its header has no second one
  function head(title, sub, key, fb) {
    const back = fb ? `<a class="lk ld-back" href="#/lab">${ic('left', 16)}Back to the Lab</a>` : '';
    try { return back + window.flLabUI.head({ title, sub, id: 'ldH', actions: key === 'glossary' ? ['copy', 'help'] : key === 'compare' ? ['glossary', 'help'] : ['copy', 'glossary', 'help'] }) }
    catch (e) { flCore.flLog('labdesk', e); return `${back}<h1 class="pg-title" id="ldH" tabindex="-1">${esc(title)}</h1>` }
  }
  const linesIn = sp => openNow(sp).length;
  // a mini L10 bar chart against the line: the shared compact chart for rows and cards (kit.js flKit.compact, 140 x 40)
  const miniBars = (games, line, side, stat) => { try { return Kit()?.compact ? `<span class="ld-mb">${Kit().compact({ games, line, side, stat, still: true })}</span>` : '' } catch (e) { flCore.flLog('labdesk', e); return '' } };
  const countsNow = () => Object.fromEntries(SPORTS.map(([k]) => [k, linesIn(k)]));
  // the sport picker is Lab Core's shared one (labhub.js flLabUI.sport): chips with tonight's open lines; a tap fires 'fl:labsport'
  const UIS = () => window.flLabUI?.sport;
  const sportPick = cur => { try { return `<div class="ld-f ld-sp-ui"><span class="lb" aria-hidden="true">Sport</span>${UIS().html({ value: cur, sports: [cur], counts: countsNow(), label: 'Sport' })}</div>` } catch (e) { flCore.flLog('labdesk', e); return '' } };
  // the Lab's one sport (the stored choice, or the sport with the most open lines), with the note it gives when it switched
  const labSport = pref => { try { return UIS().pick({ single: true, sports: SPORTS.map(s => s[0]), counts: countsNow() }) } catch (e) { return { sport: pref, note: '' } } };
  // players with an open line tonight in a sport, for the add boxes (typed names not on the list are looked up anyway)
  const namesIn = sport => [...new Map(openNow(sport).map(p => [norm(p.name), p])).values()].sort((a, b) => a.name.localeCompare(b.name));

  /* =====================================================================================================
     Compare
     ===================================================================================================== */
  const SERIES = ['var(--ld-s1)', 'var(--ld-s2)', 'var(--ld-s3)', 'var(--ld-s4)'];
  const SHAPE = ['circle', 'square', 'triangle', 'diamond'];
  const mark = (i, x, y, r = 4) => { const s = SHAPE[i];
    return s === 'circle' ? `<circle cx="${x}" cy="${y}" r="${r}"/>` : s === 'square' ? `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="1"/>`
      : s === 'triangle' ? `<path d="M${x} ${y - r - 1}L${x + r + 1} ${y + r}H${x - r - 1}Z"/>` : `<path d="M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z"/>` };
  const key = (i, size = 14) => `<svg class="ld-key" width="${size}" height="${size}" viewBox="0 0 14 14" aria-hidden="true" style="color:${SERIES[i]}"><g fill="currentColor" stroke="var(--surface)" stroke-width="1.5">${mark(i, 7, 7, 4.5)}</g></svg>`;
  const C = { data: new Map(), lines: {}, win: 10, view: 'bars', one: true, oneLine: null, el: null, api: null, fb: false, mk: [], tableOpen: false, hover: null };
  const cmpKey = (sport, name) => sport + '|' + norm(name);
  function loadCompare(force) {
    const S = A().compare.get(); if (!S.sport) return;
    marketsFor([S.sport]).then(list => { C.mk = list; drawCompare() }).catch(e => flCore.flLog('labdesk', e));
    // the research pool, for defense vs position (splits.js flMatchups): the matchup row waits for it, nothing else does
    if (S.players.length && window.flMatchups?.load) window.flMatchups.load(S.sport).then(drawCompare, e => flCore.flLog('labdesk', e));
    for (const p of S.players) {
      const k = cmpKey(S.sport, p.name), have = C.data.get(k);
      if (have && !force && have.state !== 'err') continue;
      C.data.set(k, { state: 'loading' });
      playerLog(S.sport, p.name, force).then(d => { C.data.set(k, { state: 'ok', d }); drawCompare() }, e => { flCore.flLog('labdesk', e); C.data.set(k, { state: 'err', msg: 'It did not load.' }); drawCompare() });
    }
  }
  function compareRender(el, qs, api, fb) {
    C.el = el; C.api = api; C.fb = !!fb;
    // a shared compare link: ?sport=nba&stat=pts&p=Name|Name
    const q = new URLSearchParams(qs || ''); if (q.get('p')) { const names = q.get('p').split('|').filter(Boolean).slice(0, 4), sport = q.get('sport') || 'nba';
      A().compare.set({ sport, k: q.get('stat') || '', players: names.map(name => ({ name, at: Date.now() })) }) }
    slowGuard.slow.cmp = false; loadCompare(); drawCompare();
    // an empty compare opens on a sport that has lines tonight (every sport's open lines come from the one feed)
    if (!A().compare.get().players.length && MK()?.list) MK().list({}).then(() => { const S = A().compare.get(); if (S.players.length) return drawCompare();
      const pk = labSport(S.sport || 'nba'), sp = pk.sport || S.sport || 'nba'; window.flLabUI?.note?.(C.el, pk.note || '');
      if (sp !== S.sport) A().compare.set({ sport: sp, k: '' }); loadCompare(); drawCompare() }).catch(e => flCore.flLog('labdesk', e));
    el.querySelector('.ld-t,.lab-ph h1')?.focus({ preventScroll: true });
  }
  // a new sport starts a new compare (with Undo); the same sport keeps the players
  function cmpSport(v) {
    const S = A().compare.get(); if (!v || v === S.sport) return;
    if (S.players.length) { const was = S; A().compare.set({ sport: v, k: '', players: [] }); A().notice(`Started a new ${SPORT[v]} compare`, { label: 'Undo', run: () => { A().compare.set(was); loadCompare(); drawCompare() } }) }
    else A().compare.set({ sport: v, k: '' });
    loadCompare(); drawCompare(); C.el.querySelector(`[data-labsport="${v}"]`)?.focus({ preventScroll: true });
  }
  function compareState() {
    const S = A().compare.get();
    const rows = S.players.map((p, i) => {
      const st = C.data.get(cmpKey(S.sport, p.name)) || { state: 'loading' }, d = st.d;
      const mk = findMarket(C.mk, S.sport, p.name, S.k), lines = d?.lines || [];
      const posted = mk ? mk.line : (lines.find(l => l.k === S.k)?.line ?? null);
      const line = C.lines[cmpKey(S.sport, p.name)] ?? posted;
      const side = mk?.side || 'over', games = d ? statGames(d, S.k) : [];
      const oppName = mk?.opp || d?.next?.opp || p.opp || '';
      // defense vs position from the research pool: the player's position group and tonight's opponent as the pool has them
      const pm = window.flPool?.get?.(S.sport)?.players?.find(x => norm(x.name) === norm(d?.name || p.name)) || null;
      const mu = pm && pm.opp && window.flMatchups?.rank ? window.flMatchups.rank(S.sport, S.k, pm.opp, pm.grp || null) : null;
      return { i, p, st, d, mk, posted, line, side, games, pm, mu, opp: oppName ? { name: oppName, abbr: oppName } : null, r: d ? readOf(games, line, side, oppName ? { name: oppName, abbr: oppName } : null) : null,
        name: d?.name || p.name, team: d?.team || p.teamName || p.team || '', photo: d?.photo || p.photo || mk?.photo || '' };
    });
    // the stats every loaded player has, in the order the first player's log lists them
    const loaded = rows.filter(r => r.d);
    const stats = loaded.length ? (loaded[0].d.stats || []).filter(s => loaded.every(r => (r.d.stats || []).some(x => x.k === s.k))) : [];
    let k = S.k; if (loaded.length && !stats.some(s => s.k === k) && stats.length) { k = stats[0].k; A().compare.set({ k }) }
    const label = stats.find(s => s.k === k)?.l || C.mk.find(p => p.k === k)?.label || k || 'Stat';
    return { S: { ...S, k }, rows, stats, label };
  }
  /* a first visit opens on an example pair from tonight's board (the top two edges on one stat, or the top two last-10
     records), marked as an example with a Clear button. Once cleared, the page offers the pairs as one-tap cards. */
  const EX = 'fl.labCmpEx', exState = () => { try { return JSON.parse(localStorage.getItem(EX) || '""') } catch (e) { return '' } };
  const exSet = v => { try { localStorage.setItem(EX, JSON.stringify(v)) } catch (e) { /* storage blocked: the example may show again */ } };
  const isEx = S => { const x = exState(); return !!(x && x.names && S.k === x.k && S.sport === x.sport && S.players.length === x.names.length && S.players.every(p => x.names.some(n => norm(n) === norm(p.name)))) };
  function prefill(sport) {
    const B = window.flBoardCore; if (exState() || !B?.rows) return false;
    const x = starters(B.rows(openNow(sport)), 1)[0]; if (!x) return false;
    exSet({ sport, k: x.k, by: x.by, label: x.label, names: x.rows.map(r => r.name) });
    A().compare.set({ sport, k: x.k, players: x.rows.map(r => ({ name: r.name, at: Date.now() })) }); loadCompare(); return true;
  }
  /* the stat box while no player's log has loaded: it never says "Loading" for ever. It waits quietly, then (8 s, the
     slow guard) says the logs are slow, and says so plainly when every lookup failed */
  const statWait = rows => !rows.length ? 'Add a player first' : rows.every(r => r.st.state === 'err') ? 'No stats: the game logs didn’t load'
    : slowGuard.slow.cmp ? 'Game logs are slow to arrive' : 'Waiting for game logs';
  function drawCompare() {
    const el = C.el; if (!el?.isConnected) return;
    { const S0 = A().compare.get(); if (!S0.players.length && prefill(S0.sport || labSport('nba')?.sport || 'nba')) return drawCompare() }
    const { S, rows, stats, label } = compareState();
    const a = document.activeElement, fid = a?.id;
    const n = rows.length, need = 4 - n;
    const pool = S.sport ? namesIn(S.sport).filter(p => !rows.some(r => norm(r.name) === norm(p.name))) : [];
    const bar = `<div class="ld-ctl card" role="group" aria-label="Compare settings">
      ${sportPick(S.sport || 'nba')}
      <label class="ld-f lt-sel"><span class="lb">Stat</span><select class="inp sm" id="ldCmpStat" data-ldc="stat"${stats.length ? '' : ' disabled'}>${stats.length ? stats.map(s => `<option value="${esc(s.k)}"${s.k === S.k ? ' selected' : ''}>${esc(s.l)}</option>`).join('') : `<option>${statWait(rows)}</option>`}</select></label>
      <form class="ld-add" data-ldc="add"${need ? '' : ' hidden'}><label class="ld-f"><span class="lb">Add a player (${n} of 4)</span><span class="ld-addr"><input id="ldCmpQ" list="ldCmpL" placeholder="Type a name…" autocomplete="off" spellcheck="false" enterkeyhint="go"><button type="submit" class="bt sm">${ic('plus', 16)}Add</button></span></label>
        <datalist id="ldCmpL">${pool.slice(0, 300).map(p => `<option value="${esc(p.name)}">${esc([p.team, p.text].filter(Boolean).join(' · '))}</option>`).join('')}</datalist></form>
      ${n ? `<div class="ld-ctl-x"><button type="button" class="lk" data-ldc="share">${ic('share', 16)}Copy link</button><button type="button" class="lk" data-ldc="clear">${ic('trash', 16)}Clear</button></div>` : ''}</div>`;
    let body;
    if (!n) body = emptyCompare(S.sport || 'nba', pool);
    else body = `${isEx(S) ? exNote(S) : ''}
      ${cmpCols(rows, label, S)}
      <details class="ld-all"${C.tableOpen2 ? ' open' : ''} data-ldall><summary>${ic('grid', 16)}All numbers side by side<small>Edge, splits, matchup, minutes and the game logs on one chart</small></summary>${cmpTable(rows, label, S)}${cmpChart(rows, label)}</details>`;
    // the charts keep their own DOM across a redraw: lift them out before the page is rewritten
    for (const x of C.fc.values()) if (x.box?.isConnected) x.box.remove();
    // one top for every chart (the same stat, the same unit): passed as yMax, which flChart may honour
    C.yMax = (() => { const N = C.win, vs = rows.flatMap(r => (N ? r.games.slice(0, N) : r.games).map(g => g.v)).concat(rows.map(r => lineOf(r, rows)).filter(v => v != null)); return vs.length && window.flChart?.scale ? flChart.scale(vs, null).hi : null })();
    el.querySelector('.ld-body').innerHTML = bar + body;
    if (n) mountCharts(rows, label);
    if (rows.some(r => r.st.state === 'loading')) slowGuard('cmp', el, drawCompare);
    if (fid && fid !== 'ldCmpQ' && el.querySelector('#' + CSS.escape(fid))) el.querySelector('#' + CSS.escape(fid)).focus({ preventScroll: true });
    else if (fid === 'ldCmpQ') { const q = el.querySelector('#ldCmpQ'); if (q && !q.closest('[hidden]')) q.focus({ preventScroll: true }) }
  }
  /* one-tap starters from tonight's Prop Board rows (boardcore.js): for the stats with the most open lines, the two
     players with the best last-10 hit rate on 8 or more decided games. Every number shown is that row's own record. */
  function starters(rows, max = 3) {
    const byK = new Map();
    for (const r of rows || []) { if (!r?.k || !r.w?.l10 || r.w.l10.dec < 8) continue; (byK.get(r.k) || byK.set(r.k, []).get(r.k)).push(r) }
    const byL10 = (x, y) => y.w.l10.rate - x.w.l10.rate || y.w.l10.dec - x.w.l10.dec || x.name.localeCompare(y.name);
    return [...byK.values()].sort((a, b) => b.length - a.length).map(rs => {
      // the Edge (Model estimate minus the market, whole points) when two players or more have one, else last-10 hit rate
      const ed = rs.filter(r => edgeOf(r.p || r) != null), by = new Set(ed.map(r => norm(r.name))).size >= 2 ? 'edge' : 'l10';
      const seen = new Set(), top = (by === 'edge' ? ed : rs).slice().sort(by === 'edge' ? (x, y) => edgeOf(y.p || y) - edgeOf(x.p || x) || byL10(x, y) : byL10).filter(r => !seen.has(norm(r.name)) && seen.add(norm(r.name))).slice(0, 2);
      return top.length === 2 ? { k: top[0].k, label: top[0].label, sport: top[0].sport, by, rows: top } : null;
    }).filter(Boolean).slice(0, max);
  }
  // players compared recently, newest first, kept in this browser (fl.labCmpRecent)
  const RECENT = 'fl.labCmpRecent';
  const recentList = () => { try { const v = JSON.parse(localStorage.getItem(RECENT) || '[]'); return Array.isArray(v) ? v.filter(x => x && x.name && x.sport) : [] } catch (e) { return [] } };
  function noteRecent() {
    const S = A().compare.get(); if (!S.players?.length || isEx(S)) return;
    const now = Date.now(), add = S.players.map(p => ({ sport: S.sport, name: p.name, k: S.k || p.k || '', at: now }));
    const out = [...add, ...recentList().filter(x => !add.some(y => y.sport === x.sport && norm(y.name) === norm(x.name)))].slice(0, 12);
    try { localStorage.setItem(RECENT, JSON.stringify(out)) } catch (e) { /* storage blocked: no recent list this visit */ }
  }
  document.addEventListener('fl:labstash', ev => { if (ev.detail?.what === 'compare') noteRecent() });
  const recentHtml = (sport, skip = []) => { const rs = recentList().filter(x => x.sport === sport && !skip.some(n => norm(n) === norm(x.name))).slice(0, 6);
    return rs.length ? `<div class="ld-sugg ld-recent"><span class="lb">Recently compared</span><div class="ld-sg">${rs.map(x => `<button type="button" class="cx sm" data-ldc="pick" data-name="${esc(x.name)}" data-k="${esc(x.k)}">${ic('clock', 14)}${esc(x.name)}</button>`).join('')}</div></div>` : '' };
  function startersHtml(sport) {
    const B = window.flBoardCore; if (!B?.rows) return '';
    const st = starters(B.rows(openNow(sport)));
    if (!st.length) return '';
    return `<div class="ld-starts"><span class="lb">Or start with one of tonight’s pairs</span><div class="ld-st-l">${st.map(x => { const [a, b] = x.rows, st = String(x.label || x.k).toLowerCase(), fr = r => x.by === 'edge' ? `Edge ${sg(edgeOf(r.p || r))} · ${r.w.l10.hit}/${r.w.l10.dec}` : `${r.w.l10.hit}/${r.w.l10.dec}`;
      return `<button type="button" class="card ld-st" data-ldc="starter" data-k="${esc(x.k)}" data-a="${esc(a.name)}" data-b="${esc(b.name)}"><b>Compare tonight’s top 2 ${esc(st)} ${x.by === 'edge' ? 'edges' : 'plays'}</b>
        <span>${esc(a.name)} <small class="num">${fr(a)}</small> · ${esc(b.name)} <small class="num">${fr(b)}</small></span><small>${x.by === 'edge' ? `Biggest edges on ${esc(st)} lines, with last-10 records (8+ games each)` : `Best last-10 hit rates on ${esc(st)} lines, 8+ games each`}</small></button>` }).join('')}</div></div>`;
  }
  const exNote = S => { const x = exState(), st = String(x.label || label0(S)).toLowerCase();
    return `<p class="ld-note ld-exn card">${ic('trend', 16)}<span><b>An example from tonight’s board.</b> ${x.by === 'edge' ? `The two biggest edges on ${esc(st)} lines.` : `The two best last-10 records on ${esc(st)} lines.`} Use Clear above to pick your own players.</span></p>` };
  const label0 = S => C.mk.find(p => p.k === S.k)?.label || S.k || 'stat';
  function emptyCompare(sport, pool) {
    const hot = (MK()?.hot?.(6, { sport }) || []).filter((p, i, xs) => xs.findIndex(x => norm(x.name) === norm(p.name)) === i).slice(0, 4);
    return `<div class="card emp ld-emp">${ic('compare', 28)}<b>Line up 2 to 4 players on one stat</b>
      <p>Their hit rates, averages, splits and game logs sit side by side, against each player’s own line tonight. Add players with the box above, or with Compare on any line in the Lab.</p>
      ${startersHtml(sport)}${recentHtml(sport)}
      ${hot.length ? `<div class="ld-sugg"><span class="lb">${esc(SPORT[sport] || '')} lines tonight cleared in 70%+ of the last 10</span><div class="ld-sg">${hot.map(p => `<button type="button" class="cx sm" data-ldc="pick" data-name="${esc(p.name)}" data-k="${esc(p.k)}">${face(p.photo, p.name, 'avx av-xs')}${esc(p.name)}<small>${esc(p.text)}</small></button>`).join('')}</div></div>` : pool.length ? '' : (() => { const alt = SPORTS.find(([k]) => k !== sport && linesIn(k)); return `<p class="lb">No open ${esc(SPORT[sport] || '')} lines right now. You can still type any player’s name.</p>${alt ? `<button type="button" class="bt ghost sm" data-ldc="sport" data-v="${alt[0]}">Switch to ${esc(alt[1])}, ${linesIn(alt[0])} open lines</button>` : ''}` })()}
      <button type="button" class="bt ghost" data-ldc="board">Browse the Prop Board</button></div>`;
  }
  /* tonight's matchup, in numbers we keep: where the game is, the player's games against this opponent (n always shown),
     and the opponent's defense-vs-position rank from the research pool when the cell has 5 games or more */
  const ord = n => { const v = n % 100, s = ['th', 'st', 'nd', 'rd']; return n + (s[(v - 20) % 10] || s[v] || s[0]) };
  function matchupCell(r, S) {
    if (!r.opp) return { html: '<span class="ld-na">–</span><small>no game tonight</small>', v: null };
    const ab = r.opp.abbr || r.opp.name, venue = window.flFmt ? flFmt.vs(r.mk?.home ?? null) : r.mk?.home === false ? '@' : 'vs';
    const vs = r.games.filter(g => [g.opp, g.oppAbbr].some(x => x && norm(x) === norm(ab))), avg = mean(vs.map(g => g.v));
    const grpName = r.mu && window.flTrend?.groups ? (window.flTrend.groups(S.sport).find(g => g[0] === r.mu.grp)?.[1] || '').toLowerCase() : '';
    const lines = [`<b class="ld-mu-v">${esc(venue)} ${esc(ab)}</b>`,
      `<small>${vs.length ? `${vs.length} ${vs.length === 1 ? 'game' : 'games'} vs ${esc(ab)}, average ${avg1(avg)}` : `No games vs ${esc(ab)} on record`}</small>`];
    if (r.mu) lines.push(`<small>${gloss('dvp', 'DvP')} ${esc(ab)} is the ${ord(r.mu.rank)}-softest of ${r.mu.of}${grpName && r.mu.grp !== '*' ? ` v ${esc(grpName)}` : ''}, ${r.mu.n} games</small>`);
    else if (window.flPool?.get?.(S.sport)) lines.push('<small>Too few games to rank this defense</small>');
    return { html: `<span class="ld-mu">${lines.join('')}</span>`, v: null };
  }
  function cmpTable(rows, label, S) {
    // the best value in a row: highest rate (on each player's own side), most minutes, longest streak; nothing marked with fewer than 2 values
    const best = (vals, hi = true) => { const xs = vals.map((v, i) => [v, i]).filter(([v]) => v != null && isFinite(v)); if (xs.length < 2) return -1; const top = xs.reduce((m, x) => (hi ? x[0] > m[0] : x[0] < m[0]) ? x : m); return xs.filter(x => x[0] === top[0]).length > 1 ? -1 : top[1] };
    const cell = (r, f) => r.st.state === 'loading' ? { html: `<span class="ld-skel-c" aria-hidden="true"></span><span class="sr-only">Loading</span>`, v: null } : r.st.state === 'err' ? { html: '<span class="ld-na">–</span>', v: null } : f(r);
    const noLine = { html: '<span class="ld-na">–</span><small>set a line</small>', v: null };
    const W = (idx, lbl) => r => r.r?.line == null ? noLine : rateCell(r.r?.ws?.[idx], lbl);
    const defs = [
      ['Line', 'line', r => ({ html: `<label class="ld-lin"><span class="sr-only">Line for ${esc(r.name)}</span><input type="number" inputmode="decimal" step="0.5" min="0" value="${r.line ?? ''}" data-ldline="${esc(r.name)}" placeholder="–"></label><small>${r.mk ? 'posted tonight' : r.posted != null ? 'last posted' : 'no line tonight'}</small>`, v: null }), false],
      // the edge row: the Edge (Model estimate minus the market, whole points, as Home and the Lab overview show it), with its evidence grade. No price, no edge.
      ['Edge', 'sedge', r => { if (!r.mk) return { html: '<span class="ld-na">–</span><small>no open line</small>', v: null };
        if (edgeOf(r.mk) == null) return { html: '<span class="ld-na">–</span><small>no price posted</small>', v: null, aria: 'Edge: no price posted, so no edge' };
        const g = LC()?.grade ? LC().grade(r.mk) : null, e = edgeOf(r.mk), tone = e >= 5 ? 'ld-e-up' : e <= 0 ? 'ld-e-dn' : '';
        return { html: `<b class="num ld-edge ${tone}">${LC()?.signed ? LC().signed(e) : sg(e)}</b><small>percentage points on the ${r.mk.side === 'under' ? 'under' : 'over'}${g ? ` · ${esc(g.grade)} evidence` : ''}</small>`, v: e, aria: `Edge: ${sg(e)} percentage points on the ${r.mk.side === 'under' ? 'under' : 'over'}${g ? `, evidence grade ${g.grade}` : ''}` } }, true, 'ld-er'],
      // the model's market edge (propprior.py via edge.js): the shrunk last-10 rate minus the market's chance, in points.
      // It belongs to tonight's posted line and side, so a line typed in here, or a line with no two-sided price, has none.
      ['Hit rate vs market', 'edgemkt', r => { const na = t => ({ html: `<span class="ld-na">–</span><small>${t}</small>`, v: null, aria: `Hit rate vs market: ${t}` });
        if (!r.mk) return na('no open line'); if (r.line !== r.mk.line || r.side !== (r.mk.side === 'under' ? 'under' : 'over')) return na('only for tonight’s line and side');
        const e = r.mk.edgeMkt, a = r.mk.adj?.l10; if (e == null || !isFinite(e)) return na('no two-sided price posted');
        const tone = e >= 5 ? 'ld-e-up' : e <= 0 ? 'ld-e-dn' : '';
        return { html: `<b class="num ld-edge ${tone}">${sg(Math.round(e))}</b><small>${a ? `adjusted L10 ${pc(a.rate)} (${a.hit}/${a.n} games)` : 'adjusted L10'}${r.mk.pMkt != null ? ` vs market ${pc(r.mk.pMkt)}` : ''}</small>`, v: e,
          aria: `Hit rate vs market: ${sg(Math.round(e))} points${a ? `, adjusted last-10 rate ${pc(a.rate)} from ${a.hit} of ${a.n} games` : ''}${r.mk.pMkt != null ? `, market ${pc(r.mk.pMkt)}` : ''}` } }, true],
      ['Our pick', 'lean', r => ({ html: r.mk ? `<b class="ld-lean">${r.mk.side === 'under' ? 'Under' : 'Over'}</b><small>${r.mk.ours != null ? `Model ${pc(r.mk.ours)}` : r.mk.n ? `${r.mk.n} games` : ''}</small>` : '<span class="ld-na">–</span><small>no open line</small>', v: null }), false],
      ['L5', 'l10', W(0, 'Last 5'), true], ['L10', 'l10', W(1, 'Last 10'), true], ['L20', 'l10', W(2, 'Last 20'), true],
      ['Season', 'season', W(4, 'This season'), true],
      ['H2H', 'h2h', r => { const w = r.r?.ws?.[3]; return r.r?.line == null ? noLine : r.opp ? rateCell(w, `Against ${r.opp.name}`) : { html: '<span class="ld-na">–</span><small>no opponent tonight</small>', v: null } }, true],
      ['Matchup', 'matchup', r => matchupCell(r, S), false, 'ld-mr'],
      // tonight's opponent against this stat, all positions (splits.js flMatchups, from the research pool): 1 allows the most
      ['Opp rank', 'opprank', r => { const opp = r.pm?.opp || r.opp?.abbr; const k = opp && window.flMatchups?.rank ? window.flMatchups.rank(S.sport, S.k, opp, null) : null;
        if (!k) return { html: `<span class="ld-na">–</span><small>${!r.opp ? 'no game tonight' : window.flPool?.get?.(S.sport) ? 'too few games to rank' : 'loading the pool'}</small>`, v: null };
        return { html: `<b class="num">${ord(k.rank)}</b><small>of ${k.of} in ${esc(label.toLowerCase())} allowed · ${k.n} games</small>`, v: r.side === 'under' ? k.rank : -k.rank, aria: `${opp} rank ${k.rank} of ${k.of} for ${label} allowed, from ${k.n} games` } }, true],
      [`Average, last ${Math.min(10, Math.max(0, ...rows.map(r => r.r?.n10 || 0))) || 10}`, 'avg', r => ({ html: `<b class="num">${avg1(r.r?.avg10)}</b><small>${r.r?.line != null && r.r?.avg10 != null ? `${sg(Math.round((r.r.avg10 - r.r.line) * 10) / 10)} vs line · ` : ''}${r.r?.n10 || 0} games</small>`, v: r.r?.line != null && r.r?.avg10 != null ? (r.side === 'under' ? r.r.line - r.r.avg10 : r.r.avg10 - r.r.line) : null }), true],
      ['Median, last 10', 'median', r => ({ html: `<b class="num">${avg1(r.r?.med10)}</b><small>${r.r?.n10 || 0} games</small>`, v: r.r?.med10 }), false],
      ['Home', 'split', r => r.r?.line == null ? noLine : rateCell(r.r?.sp?.home, 'Home'), true], ['Away', 'split', r => r.r?.line == null ? noLine : rateCell(r.r?.sp?.away, 'Away'), true],
      // minutes: the last 5 against the player's whole log, so a role change shows
      ['Minutes, last 5', 'mins', r => { const m = r.r?.mins5, a = r.r?.minsAll; if (m == null) return { html: '<span class="ld-na">–</span><small>no minutes on record</small>', v: null };
        const d = a == null || r.r.nMinsAll < 8 ? null : Math.round((m - a) * 10) / 10, word = d == null ? '' : Math.abs(d) < 1 ? 'steady' : d > 0 ? `up ${fmt(d)}` : `down ${fmt(-d)}`;
        return { html: `<b class="num">${fmt(Math.round(m * 10) / 10)}</b><small>${r.r.nMins5} games${word ? ` · ${word} vs ${fmt(Math.round(a * 10) / 10)} over ${r.r.nMinsAll}` : ''}</small>`, v: m, aria: `Minutes, last ${r.r.nMins5} games: ${fmt(Math.round(m * 10) / 10)}${word ? `, ${word} against ${fmt(Math.round(a * 10) / 10)} over ${r.r.nMinsAll} games` : ''}` } }, true],
      ['Streak', 'streak', r => ({ html: r.r?.line == null ? '<span class="ld-na">–</span>' : `<b class="num">${r.r.streak}</b><small>${r.r.streak === 1 ? 'game' : 'games'} ${r.side === 'under' ? 'under' : 'over'} in a row, of ${r.games.length}</small>`, v: r.r?.line == null ? null : r.r.streak }), true],
    ];
    const head = rows.map(r => `<th scope="col" class="ld-pc" style="--s:${SERIES[r.i]}">
        <div class="ld-pch">${key(r.i)}${face(r.photo, r.name)}<span class="ld-pcn" title="${esc([r.name, r.team, r.opp ? `v ${r.opp.name}` : ''].filter(Boolean).join(' · '))}"><b>${esc(r.name)}</b><small>${esc([r.team, r.opp ? `v ${r.opp.name}` : ''].filter(Boolean).join(' · ') || SPORT[S.sport] || '')}</small></span>
        <button type="button" class="ib ld-x" data-ldc="remove" data-name="${esc(r.p.name)}" aria-label="Remove ${esc(r.name)} from Compare">${ic('x', 16)}</button></div>
        ${r.st.state === 'err' ? `<p class="ld-err" role="alert">The game log didn’t load. <button type="button" class="lk" data-ldc="retry">Try again</button></p>` : ''}
        <div class="ld-pca">${r.mk ? A().html(r.mk, { only: ['watch', 'slip', 'link'], size: 'sm' }) : A().html({ sport: S.sport, name: r.name, team: r.team, photo: r.photo }, { only: ['watch'], size: 'sm' })}
        <button type="button" class="lk ld-open" data-ldc="open" data-name="${esc(r.name)}">Player page</button></div></th>`).join('');
    const wins = rows.map(() => 0); let ranked = 0;
    const body = defs.map(([lbl, g, f, ranks, cls]) => {
      const cs = rows.map(r => cell(r, f)), b = ranks ? best(cs.map(c => c.v)) : -1; if (b >= 0) { wins[b]++; ranked++ }
      return `<tr${cls ? ` class="${cls}"` : ''}><th scope="row">${gloss(g, lbl)}</th>${cs.map((c, i) => `<td class="${i === b ? 'ld-best' : ''}"${c.aria ? ` aria-label="${esc(c.aria)}${i === b ? ', best of these players' : ''}"` : ''}>${c.html}${i === b ? '<span class="ld-bt" aria-hidden="true">Best</span>' : ''}</td>`).join('')}</tr>`;
    }).join('');
    // the winner: the player with the most rows marked Best, said in words above the table and drawn in gold on their column
    const top = Math.max(0, ...wins), lead = rows.length > 1 && top > 0 && wins.filter(w => w === top).length === 1 ? wins.indexOf(top) : -1;
    const verdict = rows.length < 2 || !ranked ? '' : `<p class="ld-win-say" role="status">${lead >= 0 ? `${ic('up', 16)}<b>${esc(rows[lead].name)}</b> has the best number in <b class="num">${top} of ${ranked}</b> rows.` : `No clear winner: the best numbers are split ${wins.map((w, i) => `${esc(rows[i].name.split(' ').slice(-1)[0])} ${w}`).join(', ')}.`}</p>`;
    return `<div class="card ld-cmp${lead >= 0 ? ` ld-lead-${lead + 1}` : ''}">${verdict}<div class="ld-cmp-s"><table class="ld-ct" style="--cols:${rows.length}"><caption class="sr-only">${esc(label)}: ${rows.map(r => r.name).join(', ')} side by side. Rates are counted against each player’s own line; the best value in a row is marked Best.</caption>
      <thead><tr><th scope="col" class="ld-c0"><span class="lb">${esc(label)}</span></th>${head}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="ld-foot lb">Rates are hit/games against each player’s line, on the side of our pick (over when there is none). Pushes are left out. A split with fewer than ${MIN_N} games shows only its count.</p></div>`;
  }
  /* ---------- side by side (premium v3, brief 11.2) ----------
     One column per player, equal widths: photo, team and position, tonight's line, then the same three figures for each
     (average, median, hit rate, from the same sample against each player's line), the game log as the Lab's own chart
     (flChart, docs/redesign-v2.md) and the last five games. One set of controls above drives every column: the stat,
     the sample (L5, L10, L20, Season) and the line (each player's own, or one line for both). The charts follow each
     other's hover. When the charts' scales differ (one player's numbers run higher), the page says so in words. A phone
     shows one column at a time, swiped sideways, with the next one peeking. */
  const SAMPLES = [[5, 'L5'], [10, 'L10'], [20, 'L20'], [0, 'Season']];
  const sampleOf = (games, n) => (n ? games.slice(0, n) : games.slice()).reverse();   // oldest first, as the chart reads them
  const chartGames = r => (r.games || []).map((g, i) => ({ id: `${norm(r.name)}-${g.date || i}`, date: g.date ? new Date(g.date).toISOString() : '', opp: g.opp || '', oppAbbr: g.oppAbbr || '', home: g.home ?? null, min: g.min, v: g.v }));
  // one line for every column means one side too (the first player's, or the one chosen), so the hit rates count the same thing
  const sideFor = (r, rows) => C.one ? (syncOne(rows), C.oneSide || (rows[0]?.side === 'under' ? 'under' : 'over')) : r.side === 'under' ? 'under' : 'over';
  const posOf = d => String(d?.pos || '').replace(/^#\d+\s*·\s*/, '').trim();
  function cmpCols(rows, label, S) {
    const N = C.win, sumOf = (r, L, side) => window.flChart?.summary ? flChart.summary(sampleOf(chartGames(r), N), L, side) : null;
    const col = r => {
      const L = lineOf(r, rows), side = sideFor(r, rows), sm = r.games.length ? sumOf(r, L, side) : null, pos = posOf(r.d);
      // v4 (prototype compare): a player select in the card's header switches this column to another player in the sport
      const swap = (() => { const xs = [r.name, ...namesIn(S.sport).map(x => x.name).filter(nm => !rows.some(y => norm(y.name) === norm(nm)))].filter((v, i, a) => a.findIndex(y => norm(y) === norm(v)) === i).slice(0, 200);
        return xs.length > 1 ? `<label class="ld-swap"><span class="sr-only">Player in column ${r.i + 1}</span><select class="inp sm" data-ldc="swap" data-name="${esc(r.p.name)}">${xs.map(nm => `<option value="${esc(nm)}"${norm(nm) === norm(r.name) ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select></label>` : '' })();
      const who = `<header class="ld-colh">${face(r.photo, r.name, 'avx av-lg')}${swap}<span class="ld-coln"><b title="${esc(r.name)}">${esc(r.name)}</b><small>${esc([r.team, pos].filter(Boolean).join(' · ') || SPORT[S.sport] || '')}</small>
          <small class="ld-colm">${r.mk ? `Tonight${r.opp ? ` ${window.flFmt ? flFmt.vs(r.mk.home ?? null) : r.mk.home === false ? '@' : 'vs'} ${esc(r.opp.abbr || r.opp.name)}` : ''} · line ${fmt(r.mk.line)}${r.mk.side ? `, our pick ${r.mk.side === 'under' ? 'under' : 'over'}` : ''}` : r.posted != null ? `Last posted line ${fmt(r.posted)}` : 'No line posted tonight'}</small></span>
          <button type="button" class="ib ld-x" data-ldc="remove" data-name="${esc(r.p.name)}" aria-label="Remove ${esc(r.name)} from Compare">${ic('x', 16)}</button></header>`;
      let body;
      if (r.st.state === 'loading') body = `<div class="ld-colw">${slowGuard.slow.cmp ? slowState('This game log is taking longer than usual', 'data-ldc="retry"') : skel(4)}</div>`;
      else if (r.st.state === 'err') body = window.flFeeds?.inline ? flFeeds.inline(`The game log for ${r.name} didn’t load.`, 'data-ldc="retry"') : `<p class="ld-err" role="alert">The game log for ${esc(r.name)} didn’t load. <button type="button" class="lk" data-ldc="retry">Try again</button></p>`;
      else if (!r.games.length) body = `<p class="ld-colw lb">No ${esc(label.toLowerCase())} on record for ${esc(r.name)}.</p>`;
      else {
        const n = sm?.n || 0, dec = sm ? sm.hit + sm.miss : 0, few = dec && dec < MIN_N;
        const hr = L == null ? '<b class="num ld-na">–</b><small>no line to count against</small>' : !dec ? '<b class="num ld-na">–</b><small>no games decided</small>'
          : `<b class="num">${few ? `${sm.hit}/${dec}` : pc(sm.pct)}</b><small>${side} ${fmt(L)} in ${sm.hit} of ${dec}${sm.push ? `, ${sm.push} on the line` : ''}</small>`;
        const kpi = (k, l, v, small) => `<div class="ld-kpi"><dt>${gloss(k, l)}</dt><dd>${v}${small ? `<small>${small}</small>` : ''}</dd></div>`;
        const log = r.games.slice(0, 5).map(g => { const o = L == null ? '' : g.v === L ? 'push' : (side === 'under' ? g.v < L : g.v > L) ? 'hit' : 'miss';
          return `<li><span class="ld-ld">${esc(shortDate(g.date))}</span><span class="ld-lo">${g.home === false ? '@' : g.home ? 'vs' : ''} ${esc(g.oppAbbr || g.opp || '')}</span><b class="num ld-lv ${o ? 'is-' + o : ''}">${fmt(g.v)}</b><span class="ld-lr">${o === 'hit' ? (side === 'under' ? 'Under' : 'Over') : o === 'miss' ? 'Missed' : o === 'push' ? 'Push' : ''}</span></li>` }).join('');
        body = `<p class="ld-cs">${esc(label)} · ${N ? `Last ${N}` : 'Season'}</p><dl class="ld-kpis">${kpi('avg', 'Average', `<b class="num">${avg1(sm?.avg)}</b><span class="ld-avgu"> avg</span>`, L != null && sm?.avg != null ? `${sg(Math.round((sm.avg - L) * 10) / 10)} vs line` : '')}
            ${kpi('median', 'Median', `<b class="num">${avg1(sm?.median)}</b>`, `${n} ${n === 1 ? 'game' : 'games'}`)}${kpi('n', 'Hit rate', hr, '')}</dl>
          <div class="ld-fc" data-ldfc="${r.i}" aria-label="${esc(`${r.name}, ${label}`)}"></div>
          <div class="ld-logw"><h3 class="ld-logh">Last 5 games</h3><ol class="ld-log">${log}</ol></div>`;
      }
      const acts = `<div class="ld-pca">${r.mk ? A().html(r.mk, { only: ['watch', 'slip', 'link'], size: 'sm' }) : A().html({ sport: S.sport, name: r.name, team: r.team, photo: r.photo }, { only: ['watch'], size: 'sm' })}<button type="button" class="lk ld-open" data-ldc="open" data-name="${esc(r.name)}">Open research</button></div>`;
      return `<section class="ld-col" style="--s:${SERIES[r.i]}" aria-label="${esc(r.name)}">${who}${body}${acts}</section>`;
    };
    const add = rows.length < 2 ? `<section class="ld-col ld-col-add" aria-label="Add a second player"><div class="ld-adds">${ic('plus', 22)}<b>Add a second player</b><span>Type a name in the box above, or pick one here.</span>${recentHtml(S.sport, rows.map(r => r.name))}${pickHtml(S.sport, rows.map(r => r.name))}</div></section>` : '';
    const ctl = `<div class="ld-sync" role="group" aria-label="Every column uses"><span class="ld-sync-l lb">Every column</span>
        <div class="ld-seg ld-seg-sm ld-winseg" role="radiogroup" aria-label="Sample">${SAMPLES.map(([w, t]) => `<button type="button" role="radio" aria-checked="${C.win === w}" data-ldwin="${w}" id="ldWin${w}">${t}</button>`).join('')}</div>
        <span class="ld-seg ld-seg-sm" role="radiogroup" aria-label="Line">${[[0, 'Each player’s line'], [1, 'One line']].map(([v, t]) => `<button type="button" role="radio" aria-checked="${+C.one === v}" data-ldc="one" data-v="${v}">${t}</button>`).join('')}</span>
        ${C.one ? `<span class="ld-seg ld-seg-sm" role="radiogroup" aria-label="Side">${['over', 'under'].map(v => `<button type="button" role="radio" aria-checked="${sideFor(rows[0], rows) === v}" data-ldc="oneside" data-v="${v}">${v === 'over' ? 'Over' : 'Under'}</button>`).join('')}</span>` : ''}
        ${C.one ? `<label class="ld-f ld-ol"><span class="sr-only">One line for every column</span><input class="inp sm num" id="ldOneLine" type="number" inputmode="decimal" step="0.5" min="0" value="${lineOf(rows[0], rows) ?? ''}" data-ldc="oneline" aria-label="One line for every column"></label>` : ''}
        <span class="ld-scale lb" id="ldScale" role="status"></span></div>`;
    return `<div class="ld-side">${ctl}<div class="ld-cols" style="--cols:${Math.max(2, rows.length)}">${rows.map(col).join('')}${add}</div></div>`;
  }
  // players to add from tonight's open lines on this stat (or any stat), skipping those already in
  const pickHtml = (sport, skip = []) => { const S = A().compare.get(), pool = openNow(sport).filter(p => !skip.some(n => norm(n) === norm(p.name)));
    const xs = [...new Map([...pool.filter(p => p.k === S.k), ...pool].map(p => [norm(p.name), p])).values()].slice(0, 5);
    return xs.length ? `<div class="ld-sugg"><span class="lb">With a line tonight</span><div class="ld-sg">${xs.map(p => `<button type="button" class="cx sm" data-ldc="pick" data-name="${esc(p.name)}" data-k="${esc(p.k)}">${face(p.photo, p.name, 'avx av-xs')}${esc(p.name)}</button>`).join('')}</div></div>` : '' };
  /* the charts: mounted after the columns are drawn, kept across redraws while nothing they show has changed */
  C.fc = new Map();
  function mountCharts(rows, label) {
    const F = window.flChart; if (!F?.create || !C.el) return;
    const live = new Set(), made = [];
    for (const r of rows) {
      const host = C.el.querySelector(`[data-ldfc="${r.i}"]`); if (!host) continue;
      const L = lineOf(r, rows), games = sampleOf(chartGames(r), C.win), sig = `${norm(r.name)}|${label}|${C.win}|${sideFor(r, rows)}|${games.length}|${games[games.length - 1]?.id || ''}`;
      live.add(r.i); let have = C.fc.get(r.i);
      if (have && have.sig === sig && have.box) { host.replaceWith(have.box); have.box.dataset.ldfc = r.i; have.name = r.name; if (have.line !== L) { have.chart.update({ line: L }); have.line = L } made.push(have); continue }
      if (have) { try { have.chart.destroy() } catch (e) { flCore.flLog('labdesk', e) } }
      const chart = F.create(host, { games, line: L, side: sideFor(r, rows), label, player: r.name, step: 0.5, yMax: C.yMax || undefined, empty: 'No games in this sample',
        onLine: v => { const key = cmpKey(A().compare.get().sport, r.name); if (C.one) { C.oneLine = v; for (const x of C.fc.values()) if (x.chart !== chart) { x.chart.update({ line: v }); x.line = v } const o = C.el.querySelector('#ldOneLine'); if (o) o.value = v } else C.lines[key] = v;
          clearTimeout(C.lineT); C.lineT = setTimeout(drawCompare, 260) } });
      have = { sig, chart, box: host, line: L, name: r.name }; C.fc.set(r.i, have); made.push(have);
    }
    for (const [i, x] of C.fc) if (!live.has(i)) { try { x.chart.destroy() } catch (e) { flCore.flLog('labdesk', e) } C.fc.delete(i) }
    if (made.length === 2 && !made[0].linked) { try { F.link(made[0].chart, made[1].chart); made[0].linked = made[1].linked = true } catch (e) { flCore.flLog('labdesk', e) } }
    // the same stat is the same unit: say whether the charts' scales agree (they do once flChart takes yMax; until then they may not)
    requestAnimationFrame(() => { const out = C.el?.querySelector('#ldScale'); if (!out) return;
      const tops = made.map(x => { const t = [...x.box.querySelectorAll('.flc-yt')].map(e => parseFloat(e.textContent.replace('−', '-'))).filter(isFinite); return t.length ? Math.max(...t) : null }).filter(v => v != null);
      out.textContent = tops.length < 2 ? '' : tops.every(t => t === tops[0]) ? `Same scale, 0 to ${fmt(tops[0])}` : `Scales differ: ${made.map((x, j) => `${x.name.split(' ').slice(-1)[0]} up to ${fmt(tops[j])}`).join(', ')}`;
    });
  }
  const nice = v => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p };
  // two ways to see the game logs: a bar chart per player (the default), or every player on one chart
  // one L5 / L10 / L20 switch with the charts: it drives every player's chart at once
  const winSeg = () => `<div class="ld-seg ld-seg-sm ld-winseg" role="radiogroup" aria-label="Games in every chart">${[[5, 'L5'], [10, 'L10'], [20, 'L20']].map(([w, t]) => `<button type="button" role="radio" aria-checked="${C.win === w}" data-ldwin="${w}" id="ldWin${w}">${t}</button>`).join('')}</div>`;
  const viewSeg = () => `<div class="ld-seg ld-seg-sm" role="radiogroup" aria-label="Chart view">${[['bars', 'By player'], ['lines', 'Together']].map(([v, t]) => `<button type="button" role="radio" aria-checked="${C.view === v}" data-ldview="${v}">${t}</button>`).join('')}</div>`;
  const chartWait = rows => rows.some(r => r.st.state === 'loading') ? `<section class="card ld-chart">${slowGuard.slow.cmp ? slowState('The game logs are taking longer than usual', 'data-ldc="retry"') : skel(4)}</section>` : '';
  /* small multiples: the kit's game-log bar chart (flKit.chart) once per player, all on one scale so equal bars are equal
     numbers. Each bar is a game, coloured over or under that player's own line; the line is drawn across. */
  /* the line the charts measure against: each player's own line, or one line for every player (the default), so the
     panels sit side by side on one scale with the line at the same height. The one line starts at the first player's. */
  /* a new set of players (or a new stat) starts again from the first player's line, whoever asks first: the hit rate in
     the columns used to read the previous example's line (12.5) beside a card that said 17.5 */
  const oneSigOf = rows => rows.map(r => norm(r.name)).join('|') + '|' + (A().compare.get()?.k || '');
  function syncOne(rows) { const sig = oneSigOf(rows); if (C.oneSig !== sig) { C.oneSig = sig; C.oneLine = null; C.oneSide = null } }
  const lineOf = (r, rows) => { if (!C.one) return r.line; syncOne(rows);
    if (C.oneLine == null || !isFinite(C.oneLine)) C.oneLine = rows.find(x => x.line != null)?.line ?? null; return C.oneLine };
  const hitsOn = (games, line, side, n) => { const g = games.slice(0, n).filter(q => q.v !== line), h = g.filter(q => side === 'under' ? q.v < line : q.v > line).length; return { h, n: g.length } };
  function cmpBars(rows, label) {
    const live = rows.filter(r => r.games.length);
    if (!live.length) return chartWait(rows);
    const N = Math.min(C.win, 20), bw = C.el.querySelector('.ld-body')?.clientWidth || 800;
    const cols = Math.max(1, Math.min(rows.length, Math.floor((bw - 40) / 290))), w = Math.max(280, Math.floor((bw - 50 - (cols - 1) * 16) / cols));
    const one = lineOf(rows[0], rows), same = rows.every(r => r.line === rows[0].line);
    const top = nice(Math.max(1, ...live.flatMap(r => r.games.slice(0, N).map(g => g.v)), ...live.map(r => lineOf(r, rows) ?? 0)) * 1.08);
    const wi = N === 5 ? 0 : N === 10 ? 1 : 2;
    const panel = r => {
      const L = lineOf(r, rows), side = r.side === 'under' ? 'under' : 'over';
      const ws = r.r?.ws?.[wi], dec = ws ? ws.n - (ws.push || 0) : 0, hs = C.one && L != null ? hitsOn(r.games, L, side, N) : null;
      const sub = L == null ? 'no line' : hs ? `${side} ${fmt(L)} in ${hs.h} of ${hs.n}${r.line != null && r.line !== L ? ` · own line ${fmt(r.line)}` : ''}` : ws && dec ? `${side} ${fmt(L)} in ${ws.hit} of ${dec}` : `line ${fmt(L)}`;
      const body = r.st.state === 'loading' ? skel(3) : r.st.state === 'err' ? `<p class="lb">The game log didn’t load. <button type="button" class="lk" data-ldc="retry">Try again</button></p>`
        : !r.games.length ? '<p class="lb">No games on record for this stat.</p>'
        : L == null ? `<p class="lb">No line to measure against. Type one in the table above to colour these games.</p>`
        : Kit().chart({ games: r.games, line: L, side: r.side, stat: label, n: N, w, top });
      return `<figure class="ld-smp"><figcaption>${key(r.i)}<b>${esc(r.name)}</b><small>${esc(sub)}</small></figcaption>${body}</figure>`;
    };
    const lineCtl = `<div class="ld-oneline" role="group" aria-label="Line the charts use"><span class="ld-seg ld-seg-sm" role="radiogroup" aria-label="Measure against">${[[1, 'One line'], [0, 'Each player’s own']].map(([v, t]) => `<button type="button" role="radio" aria-checked="${+C.one === v}" data-ldc="one" data-v="${v}">${t}</button>`).join('')}</span>
      ${C.one ? `<label class="ld-f ld-ol"><span class="lb">Line</span><input class="inp sm num" id="ldOneLine" type="number" inputmode="decimal" step="0.5" min="0" value="${one ?? ''}" data-ldc="oneline" aria-label="One line for every chart"></label>` : ''}</div>`;
    return `<section class="card ld-chart ld-bars" aria-labelledby="ldChH"><div class="ld-sec-h"><h2 id="ldChH">${esc(label)}, last ${N} side by side</h2><span class="ld-ch-ctl">${winSeg()}${viewSeg()}</span></div>
      ${lineCtl}
      <div class="ld-smk"><p class="lb">${C.one && one != null ? `Every player against the same line, ${fmt(one)}${same ? '' : ` (${esc(rows.find(x => x.line === one)?.name || 'first player')}’s line; change it above)`}, oldest game on the left, on one scale.` : `Last ${N} games of each player against their own line, oldest on the left, on one scale.`}</p><ul class="kit-gl-key" aria-hidden="true"><li><i class="o"></i>Beat the line</li><li><i class="u"></i>Missed it</li><li><i class="l"></i>${C.one ? 'The line' : 'Their line'}</li></ul></div>
      <div class="ld-sm" style="--cols:${cols}">${rows.map(panel).join('')}</div></section>`;
  }
  /* the game logs on one chart: oldest on the left, each player's line dashed in their colour, names at the right end */
  function cmpChart(rows, label) {
    const live = rows.filter(r => r.games.length);
    if (!live.length) return chartWait(rows);
    const N = Math.min(C.win || 20, Math.max(...live.map(r => r.games.length)));
    // drawn at the width it is shown, so its text stays the size of the page's text
    const W = Math.round(Math.max(300, Math.min(1240, (C.el.querySelector('.ld-body')?.clientWidth || 800) - 42))), H = W < 520 ? 220 : 280, pl = 36, pr = W < 520 ? 84 : 112, pt = 16, pb = 30, iw = W - pl - pr, ih = H - pt - pb;
    const vals = live.flatMap(r => r.games.slice(0, N).map(g => g.v)).concat(live.map(r => r.line).filter(v => v != null));
    const top = nice(Math.max(1, ...vals)), x = i => pl + (N === 1 ? iw / 2 : (i / (N - 1)) * iw), y = v => pt + ih - (v / top) * ih;
    const ticks = [0, .25, .5, .75, 1].map(t => t * top);
    // games ago: the newest game sits at the right edge (index N - 1)
    const pts = r => r.games.slice(0, N).map((g, j) => ({ g, ix: N - 1 - j })).reverse();
    const ends = live.map(r => { const ps = pts(r), last = ps[ps.length - 1]; return { r, y: y(last.g.v) } }).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
    const svg = `<svg class="ld-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="ldChT ldChD" preserveAspectRatio="xMidYMid meet">
      <title id="ldChT">${esc(label)}, last ${N} games of each player</title><desc id="ldChD">${live.map(r => `${r.name}: ${r.games.slice(0, N).map(g => fmt(g.v)).join(', ')}, newest first${r.line != null ? `; line ${fmt(r.line)}` : ''}`).join('. ')}</desc>
      <g class="ld-grid">${ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}"/><text x="${pl - 8}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('')}</g>
      <g class="ld-xa"><text x="${pl}" y="${H - 8}">${N} games ago</text><text x="${W - pr}" y="${H - 8}" text-anchor="end">Last game</text></g>
      ${live.map(r => r.line == null ? '' : `<line class="ld-ln" x1="${pl}" x2="${W - pr}" y1="${y(r.line)}" y2="${y(r.line)}" style="stroke:${SERIES[r.i]}"/>`).join('')}
      ${live.map(r => { const ps = pts(r); return `<g class="ld-ser" style="color:${SERIES[r.i]}"><polyline points="${ps.map(p => `${x(p.ix).toFixed(1)},${y(p.g.v).toFixed(1)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"${r.i === 3 ? ' stroke-dasharray="5 4"' : ''}/>
        <g fill="currentColor" stroke="var(--surface)" stroke-width="2">${ps.map(p => mark(r.i, x(p.ix), y(p.g.v), 3.5)).join('')}</g></g>` }).join('')}
      ${ends.map(e => `<g class="ld-end"><g style="color:${SERIES[e.r.i]}" fill="currentColor">${mark(e.r.i, W - pr + 14, e.y, 4)}</g><text x="${W - pr + 24}" y="${e.y + 4}">${esc(e.r.name.split(' ').slice(-1)[0])}</text></g>`).join('')}
      <g class="ld-hov" data-ldhov hidden><line x1="0" x2="0" y1="${pt}" y2="${pt + ih}"/></g>
      <rect class="ld-hit" x="${pl - 8}" y="${pt}" width="${iw + 16}" height="${ih}" fill="transparent" data-ldchart="${N}" data-pr="${pr}"/></svg>`;
    const legend = `<ul class="ld-leg">${live.map(r => `<li>${key(r.i)}<span>${esc(r.name)}</span>${r.line != null ? `<small>line ${fmt(r.line)}</small>` : ''}</li>`).join('')}</ul>`;
    const table = `<details class="ld-tbl"${C.tableOpen ? ' open' : ''}><summary>Show the games as a table</summary><div class="tbx-wrap"><table class="tbx"><caption class="sr-only">${esc(label)} by game, newest first</caption>
      <thead><tr><th scope="col">Games ago</th>${live.map(r => `<th scope="col" class="r">${esc(r.name)}</th>`).join('')}</tr></thead>
      <tbody>${Array.from({ length: N }, (_, j) => `<tr><th scope="row" class="num">${j === 0 ? 'Last game' : j + 1}</th>${live.map(r => { const g = r.games[j]; return `<td class="r num">${g ? `${fmt(g.v)} <small>${esc(g.oppAbbr || g.opp || '')}${g.date ? ', ' + esc(shortDate(g.date)) : ''}</small>` : '–'}</td>` }).join('')}</tr>`).join('')}</tbody></table></div></details>`;
    return `<section class="ld-chart ld-chart-all" aria-labelledby="ldChH"><div class="ld-sec-h"><h2 id="ldChH">${esc(label)}, game by game, together</h2>${legend}</div>
      <div class="ld-svgw">${svg}<div class="ld-tt" data-ldtt hidden role="presentation"></div></div>${table}</section>`;
  }
  // the crosshair and the tooltip: the nearest game under the pointer, every player's value for it
  function chartHover(ev) {
    const hit = ev.target.closest?.('[data-ldchart]'); const svg = hit?.ownerSVGElement; if (!svg) return;
    const N = +hit.dataset.ldchart, box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, sx = vb.width / box.width;
    const px = (ev.clientX - box.left) * sx, pl = 36, iw = vb.width - pl - (+hit.dataset.pr || 112), ix = N === 1 ? 0 : Math.max(0, Math.min(N - 1, Math.round((px - pl) / iw * (N - 1))));
    const j = N - 1 - ix, { rows, label } = compareState(), hov = svg.querySelector('[data-ldhov]'), tt = svg.parentElement.querySelector('[data-ldtt]');
    const X = pl + (N === 1 ? iw / 2 : ix / (N - 1) * iw); hov.hidden = false; hov.querySelector('line').setAttribute('x1', X); hov.querySelector('line').setAttribute('x2', X);
    const lines = rows.filter(r => r.games.length).map(r => { const g = r.games[j]; return `<li>${key(r.i, 12)}<span>${esc(r.name.split(' ').slice(-1)[0])}</span><b class="num">${g ? fmt(g.v) : '–'}</b><small>${g ? esc(`${g.home === false ? 'at ' : g.home ? 'v ' : ''}${g.oppAbbr || g.opp || ''}${g.date ? ', ' + shortDate(g.date) : ''}`) : 'no game'}</small></li>` }).join('');
    tt.innerHTML = `<p class="lb">${j === 0 ? 'Last game' : `${j + 1} games ago`} · ${esc(label)}</p><ul>${lines}</ul>`; tt.hidden = false;
    const left = (X / vb.width) * box.width; tt.style.left = Math.min(box.width - 200, Math.max(0, left + 12)) + 'px';
  }
  document.addEventListener('pointermove', ev => { if (ev.target.closest?.('[data-ldchart]')) chartHover(ev) }, { passive: true });
  document.addEventListener('toggle', ev => { if (ev.target?.matches?.('[data-ldall]')) C.tableOpen2 = ev.target.open }, true);
  document.addEventListener('pointerout', ev => { const h = ev.target.closest?.('[data-ldchart]'); if (!h) return; const svg = h.ownerSVGElement; svg.querySelector('[data-ldhov]').hidden = true; svg.parentElement.querySelector('[data-ldtt]').hidden = true });

  /* =====================================================================================================
     Watchlist
     ===================================================================================================== */
  const Wv = { el: null, api: null, fb: false, base: null, mk: null, at: 0, err: '' };
  function watchRender(el, qs, api, fb) {
    Wv.el = el; Wv.api = api; Wv.fb = !!fb;
    // what the last visit saw, kept for this whole visit so a redraw doesn't lose "what changed"
    Wv.base = new Map(A().watch.list().map(w => [w.key, w.seen || null])); Wv.mk = null; Wv.err = ''; slowGuard.slow.w = false;
    loadWatch(); drawWatch(); el.querySelector('.ld-t,.lab-ph h1')?.focus({ preventScroll: true });
  }
  function loadWatch(force) {
    const list = A().watch.list(), sports = [...new Set(list.map(w => w.sport).filter(Boolean))];
    if (!sports.length || savedViews().length) { if (MK()?.list) MK().list({}).then(() => drawWatch()).catch(e => flCore.flLog('labdesk', e)); if (!sports.length) sports.push('nba') }
    sports.forEach(s => window.flInjuries?.load?.(s));
    marketsFor(sports).then(mk => { Wv.mk = mk; Wv.at = Date.now(); Wv.err = ''; drawWatch(); snapshot() }, e => { Wv.err = e.message || 'The lines did not load.'; drawWatch() });
    if (force) MK()?.list?.({ sports, force: true });
  }
  function nowOf(w, mk) {
    const lines = mk.filter(p => p.sport === w.sport && norm(p.name) === norm(w.name) && (w.kind === 'player' || p.k === w.k));
    return { lines, map: Object.fromEntries(lines.map(p => [p.k, p.line])), st: statusOf(w.sport, w.name) };
  }
  // after the page has drawn what changed, this visit becomes the one the next visit compares with
  function snapshot() {
    if (!Wv.mk) return;
    for (const w of A().watch.list()) { const n = nowOf(w, Wv.mk); A().watch.seen(w.key, { lines: n.map, st: n.st?.lv || w.seen?.st || null }) }
    A().watch.commit();
  }
  function changesOf(w, n) {
    const was = Wv.base.get(w.key), out = [];
    const lbl = k => n.lines.find(p => p.k === k)?.label || (Wv.mk || []).find(p => p.sport === w.sport && p.k === k)?.label || (w.k === k && w.label) || '';
    if (was && was.lines) {
      for (const p of n.lines) { const b = was.lines[p.k];
        if (b == null) out.push({ kind: 'new', text: `New line: ${p.label} ${fmt(p.line)}` });
        else if (b !== p.line) out.push({ kind: 'move', text: `${p.label} ${fmt(b)} → ${fmt(p.line)}`, up: p.line > b }) }
      for (const k of Object.keys(was.lines)) if (!(k in n.map)) out.push({ kind: 'gone', text: lbl(k) ? `${lbl(k)} line came off the board` : 'A line came off the board' });
    }
    if (was && n.st && was.st && was.st !== n.st.lv) out.push({ kind: 'status', text: `Status: ${n.st.name} (was ${window.flInjuries?.LEVEL_NAME?.[was.st] || was.st})` });
    return out;
  }
  /* sorting: what changed first (the default), the best supported edge or L10 hit rate among a row's open lines, or the
     newest star. Rows with no open line keep their order at the end. The choice is kept in this browser. */
  const WSORT = [['changed', 'What changed'], ['edge', 'Edge now'], ['hit', 'Best L10 hit rate'], ['new', 'Newest star']];
  Wv.sort = (() => { try { const v = JSON.parse(localStorage.getItem('fl.labWatchSort') || '""'); return WSORT.some(x => x[0] === v) ? v : 'changed' } catch (e) { return 'changed' } })();
  const l10Of = p => { const g = (p.games || []).slice(0, 10).filter(x => x.v != null && x.v !== p.line); return g.length ? g.filter(x => p.side === 'under' ? x.v < p.line : x.v > p.line).length / g.length : null };
  const bestOf = (r, f) => { const vs = r.n.lines.map(f).filter(v => v != null && isFinite(v)); return vs.length ? Math.max(...vs) : null };
  function sortWatch(rows, by = Wv.sort) {
    const key = r => by === 'edge' ? bestOf(r, edgeOf) : by === 'hit' ? bestOf(r, l10Of) : null;
    return rows.map(r => ({ r, k: key(r) })).sort((a, b) => {
      if (by === 'edge' || by === 'hit') return (b.k != null) - (a.k != null) || (b.k ?? 0) - (a.k ?? 0) || (b.r.w.at || 0) - (a.r.w.at || 0);
      if (by === 'new') return (b.r.w.at || 0) - (a.r.w.at || 0);
      return (b.r.ch.length > 0) - (a.r.ch.length > 0) || (b.r.n.lines.length > 0) - (a.r.n.lines.length > 0) || (b.r.w.at || 0) - (a.r.w.at || 0);
    }).map(x => x.r);
  }
  function drawWatch() {
    const el = Wv.el; if (!el?.isConnected) return;
    const list = A().watch.list(), a = document.activeElement, fid = a?.id;
    const pool = Wv.mk ? [...new Map(Wv.mk.map(p => [p.sport + norm(p.name), p])).values()].filter(p => !list.some(w => w.kind === 'player' && w.sport === p.sport && norm(w.name) === norm(p.name))) : [];
    const add = `<form class="ld-add ld-ctl card" data-ldw="add"><label class="ld-f"><span class="lb">Watch a player</span><span class="ld-addr"><input id="ldWQ" list="ldWL" placeholder="Type a name…" autocomplete="off" spellcheck="false" enterkeyhint="go"><button type="submit" class="bt sm">${ic('star', 16)}Watch</button></span></label>
      <datalist id="ldWL">${pool.slice(0, 300).map(p => `<option value="${esc(p.name)}">${esc([SPORT[p.sport], p.team].filter(Boolean).join(' · '))}</option>`).join('')}</datalist></form>`;
    let body;
    if (!list.length) body = emptyWatch();
    else if (!Wv.mk && !Wv.err) { body = slowGuard.slow.w ? slowState('Tonight’s lines are taking longer than usual', 'data-ldw="retry"') : `<div class="card">${skel(5)}</div>`; slowGuard('w', el, drawWatch) }
    else {
      const mk = Wv.mk || [];
      const rows = sortWatch(list.map(w => { const n = nowOf(w, mk); return { w, n, ch: Wv.mk ? changesOf(w, n) : [], t: Wv.mk ? todayOf(w, mk) : null } }));
      const tally = { new: 0, move: 0, gone: 0, status: 0 }; rows.forEach(r => r.ch.forEach(c => tally[c.kind]++));
      const lastSeen = Math.max(0, ...[...Wv.base.values()].map(s => s?.at || 0));
      const parts = [[tally.new, 'new line', 'new lines'], [tally.move, 'line move', 'line moves'], [tally.gone, 'line taken down', 'lines taken down'], [tally.status, 'status change', 'status changes']].filter(p => p[0]).map(([n, one, many]) => `<b class="num">${n}</b> ${n === 1 ? one : many}`);
      const withLines = rows.filter(r => r.n.lines.length).length, starMoves = rows.reduce((a, r) => a + r.n.lines.filter(p => sinceStar(r.w, p)).length, 0);
      const sum = `<div class="ld-wsum" role="status">${Wv.err ? `<p class="ld-err">${ic('help', 16)}Tonight’s lines did not refresh. <button type="button" class="lk" data-ldw="retry">Try again</button></p>` : ''}
        <p><span class="lb">${lastSeen ? `Since your last visit, ${ago(lastSeen)}` : 'First visit'}</span><span class="ld-wsum-t">${lastSeen ? (parts.length ? parts.join(' · ') : 'Nothing changed') : `Watching ${list.length}`}</span></p>
        <p><span class="lb">Tonight</span><span class="ld-wsum-t"><b class="num">${withLines}</b> of ${list.length} with an open line</span></p>
        <p><span class="lb">Since you starred</span><span class="ld-wsum-t">${starMoves ? `<b class="num">${starMoves}</b> ${starMoves === 1 ? 'line has moved' : 'lines have moved'}` : 'No line has moved'}</span></p></div>`;
      const tools = `<div class="ld-wtools"><label class="ld-f lt-sel ld-wsort"><span class="lb">Sort by</span><select class="inp sm" id="ldWSort" data-ldw="sort">${WSORT.map(([k, l]) => `<option value="${k}"${k === Wv.sort ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <button type="button" class="lk ld-wclear" data-ldw="clear">${ic('trash', 16)}Remove all ${list.length}</button></div>`;
      body = sum + tools + `<ul class="ld-wl" aria-label="Your watchlist">${rows.map(watchRow).join('')}</ul>`;
    }
    el.querySelector('.ld-body').innerHTML = savedNav(list.length) + add + myViews() + body;
    if (fid && el.querySelector('#' + CSS.escape(fid))) el.querySelector('#' + CSS.escape(fid)).focus({ preventScroll: true });
  }
  /* the line now against the line when it was starred (labacts.js keeps both); easier means the move helps the side shown */
  // the line's move since the player was added: an arrow and the change, or "no move" when it is where it was
  function moveChip(w, p, st) {
    if (st) return `<span class="ld-mv ${st.easier ? 'is-easier' : 'is-harder'}" title="Was ${fmt(st.from)} when you starred it ${esc(st.when)}">${ic(st.d > 0 ? 'up' : 'down', 14)}<span>${st.d > 0 ? '+' : '−'}${fmt(Math.abs(st.d))} since added</span><span class="sr-only">: ${st.d > 0 ? 'up' : 'down'} from ${fmt(st.from)} ${esc(st.when)}, ${st.easier ? 'easier' : 'harder'} for this side</span></span>`;
    const from = w.first?.[p.k] ?? (w.kind === 'prop' && w.k === p.k ? w.line : null);
    return from != null && p.line != null ? `<span class="ld-mv is-flat">${ic('minus', 14)}<span>No move since added</span></span>` : '';
  }
  // Edge now: the Edge for this line and side (Model estimate minus the market, whole points), or why there is none
  const edgeNow = p => { const e = edgeOf(p);
    return e == null || !isFinite(e) ? `<span class="kit-hr ld-ledge is-na" role="img" aria-label="Edge now: none, no two-sided price"><small aria-hidden="true">Edge now</small><b aria-hidden="true">–</b><span class="kit-hr-f" aria-hidden="true">no price</span></span>`
      : `<span class="kit-hr ld-ledge ${e >= 5 ? 'is-hit' : e <= 0 ? 'is-miss' : ''}" role="img" aria-label="Edge now ${sg(e)} points"><small aria-hidden="true">Edge now</small><b aria-hidden="true">${sg(e)}</b><span class="kit-hr-f" aria-hidden="true">pts</span></span>` };
  function sinceStar(w, p) {
    const from = w.first?.[p.k] ?? (w.kind === 'prop' && w.k === p.k ? w.line : null);
    if (from == null || p.line == null || from === p.line) return null;
    const d = Math.round((p.line - from) * 10) / 10, when = w.at ? shortDate(w.at) === shortDate(Date.now()) ? 'today' : `on ${shortDate(w.at)}` : '';
    return { from, d, when, easier: p.side === 'under' ? d > 0 : d < 0 };
  }
  // no line yet: the same "Tell me when it posts" alert as the player page (alerts.js flAlerts.watchPosts)
  function tellBtn(w) {
    const F = window.flAlerts; if (!F?.watchPosts) return '';
    const o = { sport: w.sport, player: w.name }, on = F.postsFor?.(o);
    return on ? `<p class="ld-told" role="status">${ic('check', 16)}<span>You’ll be told when ${esc(w.name)}’s first line posts.</span> <button type="button" class="lk" data-ldw="tell" data-on="0" data-key="${esc(w.key)}">Turn off<span class="sr-only"> the alert for ${esc(w.name)}</span></button></p>`
      : `<button type="button" class="bt ghost sm" data-ldw="tell" data-on="1" data-key="${esc(w.key)}">${ic('bell', 16)}Tell me when it posts<span class="sr-only">: ${esc(w.name)}</span></button>`;
  }
  /* today's status for a watched player, from tonight's lines only (no schedule is read): with a line posted, the game
     (opponent and start) and how many lines; with none, it says so rather than guessing whether the player plays */
  function todayOf(w, mk) {
    const all = (mk || []).filter(p => p.sport === w.sport && norm(p.name) === norm(w.name) && p.line != null);
    const first = all.slice().sort((a, b) => (+a.start || 9e15) - (+b.start || 9e15))[0] || null;
    const own = w.kind === 'prop' ? all.filter(p => p.k === w.k) : all;
    return { posted: all.length, own: own.length, opp: first?.opp || '', start: first?.start ? +first.start : null, k: w.kind === 'prop' ? w.k : '' };
  }
  /* a watched player with no line tonight: the team's next game from the Lab's team page data (/api/lab/team, the
     schedule the team pages already read) and, for a starred line, the player's last 10 against the line they starred.
     Fetched once per player per visit; nothing is guessed while it loads or if it fails. */
  const WX = new Map(), TEAMS = new Map();
  const teamNext = (sport, team) => { const k = sport + '|' + norm(team); if (TEAMS.has(k)) return TEAMS.get(k);
    const p = flCore.fetchJSON(`/api/lab/team?sport=${encodeURIComponent(sport)}&name=${encodeURIComponent(team)}`, { lenient: true, timeout: 30000, message: (s2, d) => d.error || 'It did not load.' })
      .then(d => { if (!d || d.error) throw new Error(d?.error || 'No schedule came back.'); return d.next && d.next.date ? { opp: d.next.opp || '', home: d.next.home, date: Date.parse(d.next.date) || null } : null });
    TEAMS.set(k, p); p.catch(() => TEAMS.delete(k)); return p };
  function watchExtra(w) {
    if (WX.has(w.key)) return WX.get(w.key);
    const x = { st: 'loading', next: undefined, games: null }; WX.set(w.key, x);
    const team = w.teamName || w.team, wantLog = w.kind === 'prop' && w.k && w.line != null;
    Promise.allSettled([team ? teamNext(w.sport, team) : Promise.resolve(undefined), wantLog ? playerLog(w.sport, w.name) : Promise.resolve(null)]).then(([n, d]) => {
      x.next = n.status === 'fulfilled' ? n.value : 'err'; x.games = d.status === 'fulfilled' && d.value ? statGames(d.value, w.k) : null; x.st = 'ok';
      if (Wv.el?.isConnected && !drawWatch.busy) { drawWatch.busy = true; drawWatch(); drawWatch.busy = false }
    });
    return x;
  }
  const whenLong = t => new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  function todayHtml(w, t) {
    const B = window.flBoardCore, q = B?.encode ? B.encode({ ...B.DEFAULTS, sport: w.sport, q: w.name, ...(t.k ? { stat: t.k } : {}) }) : '', href = '#/lab/explorer' + (q ? '?' + q : '');
    const when = t.start ? new Date(t.start).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    const what = !t.posted ? 'No line posted yet today' : w.kind === 'prop' && !t.own ? `No ${esc(String(w.label || 'line').toLowerCase())} line yet · ${t.posted} other ${t.posted === 1 ? 'line' : 'lines'} posted` : `${t.own} ${t.own === 1 ? 'line' : 'lines'} posted`;
    // with no line tonight: the team's next game, once the schedule answers
    const x = t.posted ? null : watchExtra(w), nx = x?.next;
    const next = t.posted ? '' : x.st === 'loading' ? '<span class="ld-td-n" role="status">Checking the schedule…</span>'
      : nx === 'err' ? '<span class="ld-td-n">The schedule didn’t load</span>'
      : nx && nx.date ? `<span class="ld-td-n">Next game: <b>${nx.home === false ? 'at' : 'v'} ${esc(nx.opp)}</b> · ${esc(whenLong(nx.date))}</span>`
      : (w.teamName || w.team) ? '<span class="ld-td-n">No upcoming game on the schedule</span>' : '';
    return `<p class="ld-today"><span class="ld-td ${t.posted ? 'is-on' : 'is-off'}">${ic(t.posted ? 'check' : 'clock', 14)}${t.posted ? `Next game: on tonight’s board${t.opp ? ` v ${esc(t.opp)}` : ''}${when ? ` · ${esc(when)}` : ''}` : 'No line posted yet today'}</span>
      ${t.posted ? `<span class="ld-td-n">${what}</span>` : next}${t.posted ? `<a class="lk ld-td-a" href="${esc(href)}">Prop Board row${ic('right', 14)}</a>` : ''}</p>`;
  }
  // the last 10 against the line the reader starred, when tonight has none: real games, the starred line, said as such
  function lastTen(w) {
    if (w.kind !== 'prop' || w.line == null) return '';
    const x = WX.get(w.key); if (!x) return '';
    if (x.st === 'loading') return '<ul class="ld-wlines"><li><span class="ld-wlt"><b>Last 10 games</b><small role="status">Loading the game log…</small></span></li></ul>';
    if (!x.games?.length) return '';
    const side = w.side === 'under' ? 'under' : 'over', g = x.games.slice(0, 10).filter(q => q.v !== w.line), h = g.filter(q => side === 'under' ? q.v < w.line : q.v > w.line).length;
    return `<ul class="ld-wlines ld-wlast"><li><span class="ld-wlt"><b>${side === 'under' ? 'Under' : 'Over'} ${fmt(w.line)} ${esc(String(w.label || '').toLowerCase())}</b><small>The line you starred · no line tonight</small></span>
      ${miniBars(x.games, w.line, side, w.label)}
      ${g.length ? `<span class="kit-hr ${Kit()?.tone?.(h / g.length) || ''}" role="img" aria-label="Last 10 against the line you starred: ${pc(h / g.length)}, ${h} of ${g.length}"><small aria-hidden="true">L10</small><b aria-hidden="true">${pc(h / g.length)}</b><span class="kit-hr-f" aria-hidden="true">${h}/${g.length}</span></span>` : ''}</li></ul>`;
  }
  function watchRow({ w, n, ch, t }) {
    if (t && !n.lines.length) watchExtra(w);   // no line of its own tonight: fetch the next game and the game log once
    const st = n.st && n.st.lv !== 'active' ? `<span class="ld-st ld-st-${esc(n.st.lv)}">${esc(n.st.name)}</span>` : '';
    const lines = n.lines.length ? `<ul class="ld-wlines">${n.lines.map(p => { const g = (p.games || []).slice(0, 10).filter(x => x.v != null && x.v !== p.line), h = g.filter(x => p.side === 'under' ? x.v < p.line : x.v > p.line).length;
        const mv = LC()?.movement?.(p), st = sinceStar(w, p);
        return `<li data-la-host><span class="ld-wlt"><b>${esc(p.text)}</b><small>${esc(p.opp ? `v ${p.opp}` : '')}${mv?.d ? ` · <span class="${mv.easier > 0 ? 'ld-up' : 'ld-dn'}">opened ${fmt(mv.from)}</span>` : ''}</small>
          ${moveChip(w, p, st)}</span>
          ${miniBars(p.games || [], p.line, p.side, p.label)}
          ${g.length ? `<span class="kit-hr ${Kit()?.tone?.(h / g.length) || ''}" role="img" aria-label="Last 10: ${pc(h / g.length)}, ${h} of ${g.length}"><small aria-hidden="true">L10</small><b aria-hidden="true">${pc(h / g.length)}</b><span class="kit-hr-f" aria-hidden="true">${h}/${g.length}</span></span>` : ''}
          ${edgeNow(p)}
          ${A().html(p, { only: ['compare', 'slip', 'link'], size: 'sm' })}</li>` }).join('')}</ul>`
      : `<div class="ld-wnone"><p class="lb">${w.kind === 'prop' ? `No open ${esc(String(w.label || 'line').toLowerCase())} line tonight` : 'No open line tonight'}</p>${tellBtn(w)}</div>${lastTen(w)}`;
    return `<li class="card ld-wi${ch.length ? ' has-ch' : ''}">
      <div class="ld-wh">${face(w.photo || n.lines[0]?.photo, w.name)}<span class="ld-wn"><b>${esc(w.name)}</b><small>${esc([SPORT[w.sport], w.teamName || w.team, w.kind === 'prop' ? `Watching ${String(w.label || 'one line').toLowerCase()}` : 'Watching every line'].filter(Boolean).join(' · '))}</small></span>${st}
        <span class="ld-wa"><button type="button" class="lk" data-ldw="open" data-key="${esc(w.key)}">Player page</button><button type="button" class="ib ld-x" data-ldw="remove" data-key="${esc(w.key)}" aria-label="Stop watching ${esc(w.name)}${w.kind === 'prop' ? ', ' + esc(w.label || '') : ''}">${ic('x', 16)}</button></span></div>
      ${t ? todayHtml(w, t) : ''}
      ${ch.length ? `<ul class="ld-ch" aria-label="Changed since your last visit">${ch.map(c => `<li class="ld-ch-${c.kind}">${ic(c.kind === 'move' ? (c.up ? 'up' : 'down') : c.kind === 'new' ? 'plus' : c.kind === 'gone' ? 'minus' : 'help', 14)}${esc(c.text)}</li>`).join('')}</ul>` : ''}
      ${lines}</li>`;
  }
  /* My views: the filter sets saved on the Prop Board (labboard.js keeps them in fl.pbViews; this page only reads
     them). Each says what it filters in words and how many lines match tonight, and opens the board with one tap. */
  const BC = () => window.flBoardCore;
  const savedViews = () => { try { const v = JSON.parse(localStorage.getItem('fl.pbViews') || '[]'); return Array.isArray(v) ? v.filter(x => x && x.name && typeof x.qs === 'string') : [] } catch (e) { return [] } };
  function viewWords(f, rows) {
    const D = BC()?.DEFAULTS || {}, stat = f.stat && f.stat !== 'all' ? (rows.find(r => r.k === f.stat)?.label || f.stat) : '';
    return [f.sport && f.sport !== 'all' ? SPORT[f.sport] || f.sport.toUpperCase() : 'All sports', stat || 'every stat',
      f.side === 'over' ? 'overs' : f.side === 'under' ? 'unders' : '', +f.min ? `L10 ${f.min}%+` : '', +f.games ? `${f.games}+ games` : '',
      +f.streak ? `${f.streak}+ in a row` : '', f.conf && f.conf !== (D.conf || 'all') ? `${f.conf} confidence` : '', f.q ? `“${f.q}”` : ''].filter(Boolean);
  }
  /* one saving model (premium v3 fix round): the star follows a player or a line (this Watchlist); the bookmark,
     "Save to a board", keeps research together in a board (#/boards, labpage.js). The phone's Saved tab opens here, so
     the page says which is which and links to the boards in one tap. */
  function savedNav(nWatch) {
    const nb = (() => { try { return (window.flBoards?.list?.() || []).length } catch (e) { return 0 } })();
    return `<nav class="ld-saved" aria-label="Saved"><a class="ld-saved-t" aria-current="page" href="#/lab/watchlist">${ic('star', 16)}<span>Watchlist</span><b class="num">${nWatch}</b></a><a class="ld-saved-t" href="#/boards">${ic('save', 16)}<span>Boards</span><b class="num">${nb}</b></a></nav>
      <p class="ld-saved-k lb">The star follows a player or a line here. Save to a board keeps research together in a board.</p>`;
  }
  function myViews() {
    const vs = savedViews(), B = BC();
    if (!vs.length && !A().watch.list().length) return '';   // the empty watchlist card explains saved views
    if (!vs.length) return `<section class="ld-views is-empty" aria-labelledby="ldVH"><h2 id="ldVH" class="ld-vh">Saved Prop Board views</h2><p class="lb">None yet. Use Save view on the Prop Board to reopen a filter set here in one tap.</p></section>`;
    const ms = SPORTS.flatMap(([k]) => openNow(k)), have = ms.length > 0, rows = B && have ? B.rows(ms) : [];
    return `<section class="ld-views" aria-labelledby="ldVH"><div class="ld-vh-r"><h2 id="ldVH" class="ld-vh">Saved Prop Board views</h2><span class="lb">Rename or delete them on the Prop Board</span></div>
      <ul class="ld-vl">${vs.map(v => { const f = B ? B.decode(v.qs) : {}, n = B && have ? B.filter(rows, f).length : null;
        return `<li><a class="card ld-v" href="#/lab/explorer${v.qs ? '?' + esc(v.qs) : ''}"><b>${esc(v.name)}</b><small>${esc(viewWords(f, rows).join(' · '))}</small>
          <span class="ld-v-n">${n == null ? '<span class="lb" role="status">Counting tonight’s lines…</span>' : `<b class="num">${n}</b> ${n === 1 ? 'line matches' : 'lines match'} tonight`}${ic('right', 16)}</span></a></li>` }).join('')}</ul></section>`;
  }
  /* one-click suggestions for an empty Watchlist or Slip, from tonight's open lines only: the biggest edges vs the market
     (the board's Edge column) with 8+ decided games in the last 10, else the best last-10 records. One line per player. */
  const SG = { rows: [] };
  function suggestRows(max = 3) {
    const B = window.flBoardCore; if (!B?.rows) return [];
    const rows = B.rows(SPORTS.flatMap(([k]) => openNow(k))).filter(r => r.w?.l10 && r.w.l10.dec >= 8 && r.line != null && !r.yes);
    const ed = rows.filter(r => (edgeOf(r.p) ?? 0) > 0), pool = ed.length >= max ? ed : rows;
    const seen = new Set();
    return pool.slice().sort((x, y) => (pool === ed ? edgeOf(y.p) - edgeOf(x.p) : 0) || y.w.l10.rate - x.w.l10.rate || y.w.l10.dec - x.w.l10.dec || x.name.localeCompare(y.name))
      .filter(r => !seen.has(r.sport + norm(r.name)) && seen.add(r.sport + norm(r.name))).slice(0, max);
  }
  function suggestHtml(to) {
    const rs = SG.rows = suggestRows(3); if (!rs.length) return '';
    // full names (a last name alone gave "Watch Jr. O21.5"), and the line in words
    const what = r => `${r.side === 'under' ? 'Under' : 'Over'} ${fmt(r.line)} ${String(r.label || r.k).toLowerCase()}`;
    return `<div class="ld-sugg ld-sgs"><span class="lb">From tonight’s board</span><div class="ld-sg">${rs.map((r, i) => `<button type="button" class="cx ld-sgx" data-ldsg="${to}" data-i="${i}" aria-label="${to === 'slip' ? 'Add' : 'Watch'} ${esc(r.name)}, ${esc(r.side)} ${fmt(r.line)} ${esc(String(r.label || r.k).toLowerCase())}">${ic(to === 'slip' ? 'plus' : 'star', 14)}<span>${to === 'slip' ? 'Add' : 'Watch'} <b>${esc(r.name)}</b> ${esc(what(r))}</span><small class="num">${(edgeOf(r.p) ?? 0) > 0 ? `Edge ${sg(edgeOf(r.p))} · ` : ''}L10 ${r.w.l10.hit}/${r.w.l10.dec}</small></button>`).join('')}</div></div>`;
  }
  // the shared empty state (flKit.empty), with a plain fallback if kit.js is missing
  const emptyBox = o => Kit()?.empty ? Kit().empty(o) : `<div class="card emp">${ic(o.icon === 'star' ? 'star' : 'ticket', 28)}<b>${esc(o.title)}</b><p>${esc(o.body)}</p></div>`;
  function emptyWatch() {
    // premium v3 (Part 11): what to do, in one line, and the action; the symbol in brackets is gone (the Watch button carries it)
    return `<div class="ld-emp ld-emp-k">${emptyBox({ icon: 'star', title: 'Star a player line to follow it here', body: 'Tonight’s line, how it has moved since you starred it, and the last 10 games, on one page.', actions: [{ label: 'Browse the Prop Board', attrs: 'data-ldc="board"' }] })}
      ${suggestHtml('watch')}
      <p class="lb ld-emp-f">Prop Board views you save are listed here too.</p></div>`;
  }

  /* =====================================================================================================
     Slip Builder (research only)
     ===================================================================================================== */
  const Sv = { el: null, api: null, fb: false, data: new Map(), mk: [], open: null };
  function slipRender(el, qs, api, fb) {
    Sv.el = el; Sv.api = api; Sv.fb = !!fb; slowGuard.slow.s = false;
    loadSlip(); drawSlip(); el.querySelector('.ld-t,.lab-ph h1')?.focus({ preventScroll: true });
  }
  function loadSlip(force) {
    const legs = A().slip.list(), sports = [...new Set(legs.map(l => l.sport))];
    if (sports.length) marketsFor(sports).then(mk => { Sv.mk = mk; drawSlip() }).catch(e => flCore.flLog('labdesk', e));
    for (const l of legs) { const k = l.sport + '|' + norm(l.name), have = Sv.data.get(k); if (have && !force && have.state !== 'err') continue;
      Sv.data.set(k, { state: 'loading' }); playerLog(l.sport, l.name, force).then(d => { Sv.data.set(k, { state: 'ok', d }); drawSlip() }, e => { Sv.data.set(k, { state: 'err', msg: e.message }); drawSlip() }) }
  }
  const hitOf = (v, line, side) => v === line ? null : side === 'under' ? v < line : v > line;
  /* legs that share history: the same player, or teammates (their games fall on the same nights). For each group: the
     nights every leg in it played, and how often all of them hit on those nights. Opponents in tonight's game are not
     grouped (they share only the few nights they met); the links card counts those pairs on their own. */
  const teamsOf = l => [l.team, l.teamName].map(norm).filter(Boolean);
  const mates = (a, b) => teamsOf(a).some(x => teamsOf(b).includes(x));
  const foes = (a, b) => !mates(a, b) && ((a.gameKey && a.gameKey === b.gameKey) || teamsOf(b).includes(norm(a.opp)) || teamsOf(a).includes(norm(b.opp)));
  function groups(legs) {
    const up = legs.map((_, i) => i), find = i => up[i] === i ? i : (up[i] = find(up[i]));
    for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
      const a = legs[i], b = legs[j]; if (a.sport !== b.sport) continue;
      if (norm(a.name) === norm(b.name) || mates(a, b)) up[find(j)] = find(i);
    }
    const by = new Map(); legs.forEach((l, i) => { const g = find(i); by.set(g, [...(by.get(g) || []), i]) });
    return [...by.values()];
  }
  function joint(ls) {
    // nights each leg has a game, newest first, from that player's log for that leg's stat
    const byDay = ls.map(l => new Map(l.games.map(g => [day(g.date), g])));
    // legs on different teams count only the nights they met: each one's opponent that night was the other's team
    const met = (d, i, j) => mates(ls[i], ls[j]) || norm(ls[i].name) === norm(ls[j].name) || [byDay[i].get(d).opp, byDay[i].get(d).oppAbbr].map(norm).some(x => x && teamsOf(ls[j]).includes(x));
    const days = [...byDay[0].keys()].filter(d => d && byDay.every(m => m.has(d)) && ls.every((_, i) => ls.every((__, j) => i === j || met(d, i, j))));
    const rows = days.map(d => { const hs = ls.map((l, i) => hitOf(byDay[i].get(d).v, l.line, l.side)); return { d, g: byDay[0].get(d), hs, push: hs.some(h => h === null), all: hs.every(h => h === true) } }).filter(r => !r.push).slice(0, 20);
    const n = rows.length, both = rows.filter(r => r.all).length;
    const each = ls.map((_, i) => n ? rows.filter(r => r.hs[i]).length / n : null);
    const expect = each.reduce((a, b) => a * b, 1), rate = n ? both / n : null;
    const lift = n && expect > 0 ? rate / expect : null;
    return { n, both, rate, each, expect, lift, rows };
  }
  function slipState() {
    const legs = A().slip.list().map(l => {
      const st = Sv.data.get(l.sport + '|' + norm(l.name)) || { state: 'loading' };
      const mk = findMarket(Sv.mk, l.sport, l.name, l.k), games = st.d ? statGames(st.d, l.k) : (mk?.games || []).filter(g => g.v != null);
      const ws = Kit()?.windows ? Kit().windows(games, { line: l.line, side: l.side, opp: l.opp, oppAbbr: l.opp }) : [];
      return { ...l, st, mk, games, ws, key: A().slip.key(l), moved: mk && mk.line !== l.line ? mk.line : null, closed: Sv.mk.length && l.start && !mk && Date.now() > l.start };
    });
    return { legs, gs: groups(legs) };
  }
  /* per-leg warnings: the other legs from the same game (the same player, teammates or opponents), and a record under
     MIN_N games (the larger of the L10 and season counts, pushes left out) */
  /* a leg's edge vs the market (edge.js edgeMkt: the shrunk last-10 rate minus the market's chance), only when the leg
     is tonight's posted line and side; otherwise it says why there is none */
  function legEdgeOf(l) {
    const mk = l.mk; if (!mk) return null;
    if (mk.line !== l.line || (mk.side === 'under' ? 'under' : 'over') !== (l.side === 'under' ? 'under' : 'over')) return { why: 'other line or side' };
    if (mk.edgeMkt == null || !isFinite(mk.edgeMkt)) return { why: 'no two-sided price' };
    const a = mk.adj?.l10; return { e: Math.round(mk.edgeMkt * 10) / 10, rate: a?.rate ?? null, hit: a?.hit ?? null, n: a?.n ?? null, mkt: mk.pMkt ?? null };
  }
  const legEdge = l => { const x = legEdgeOf(l); if (!x) return '';
    if (x.why) return `<span class="kit-hr ld-ledge is-na" role="img" aria-label="Hit rate vs market: none, ${esc(x.why)}"><small aria-hidden="true">vs market</small><b aria-hidden="true">–</b><span class="kit-hr-f" aria-hidden="true">${esc(x.why)}</span></span>`;
    return `<span class="kit-hr ld-ledge ${x.e >= 5 ? 'is-hit' : x.e <= 0 ? 'is-miss' : ''}" title="Percentage points our adjusted last-10 rate sits above the market's chance" role="img" aria-label="Hit rate vs market ${sg(Math.round(x.e))} points${x.n ? `, adjusted last 10 from ${x.hit} of ${x.n} games` : ''}${x.mkt != null ? `, market ${pc(x.mkt)}` : ''}"><small aria-hidden="true">vs market</small><b aria-hidden="true">${sg(Math.round(x.e))}</b><span class="kit-hr-f" aria-hidden="true">${x.n ? `n ${x.n}` : ''}</span></span>` };
  /* the model's chance against the market's for the whole slip, from each leg's posted line only (edge.js: ours is the
     model's chance for the lean side, market the chance a two-sided price implies, margin out). A leg on the other side
     takes 1 minus each; a leg on another line, or with no two-sided price, has none, and then there is no slip number.
     The slip numbers multiply the legs, which is right only if the legs are unrelated: same-game legs are flagged. */
  function slipOdds(legs) {
    const one = l => { const mk = l.mk; if (!mk || mk.ours == null) return { why: mk ? 'no model chance' : 'no open line' };
      if (mk.line !== l.line) return { why: 'another line tonight' };
      const same = (l.side === 'under' ? 'under' : 'over') === (mk.side === 'under' ? 'under' : 'over'), model = same ? mk.ours : 1 - mk.ours;
      const market = mk.market == null ? null : same ? mk.market : 1 - mk.market;
      return market == null ? { model, why: 'no two-sided price' } : { model, market } };
    const each = legs.map(one), ok = each.length > 0 && each.every(x => x.model != null && x.market != null);
    const prod = k => each.reduce((a, x) => a * x[k], 1);
    return { each, have: each.filter(x => x.model != null && x.market != null).length, model: ok ? prod('model') : null, market: ok ? prod('market') : null,
      push: legs.some(l => Number.isInteger(+l.line)) };
  }
  /* the slip in numbers, from each leg's own last 10 decided games only (no model, no prices): the legs' L10 records
     pooled, the weakest leg, and the all-legs record when every leg played the same games (one player or teammates).
     Legs that never played the same games have no all-legs record, and the summary says so instead of multiplying. */
  function slipSummary(legs, gs) {
    const have = legs.filter(l => l.ws?.[1]?.dec), hit = have.reduce((a, l) => a + l.ws[1].hit, 0), dec = have.reduce((a, l) => a + l.ws[1].dec, 0);
    const weak = have.slice().sort((a, b) => a.ws[1].rate - b.ws[1].rate || a.ws[1].dec - b.ws[1].dec)[0] || null;
    const together = legs.length > 1 && gs?.length === 1 && legs.every(l => l.games?.length) ? joint(legs) : null;
    const w = legWarn(legs);
    return { legs: legs.length, counted: have.length, pooled: dec ? { hit, dec, rate: hit / dec } : null, weak: weak ? { name: weak.name, hit: weak.ws[1].hit, dec: weak.ws[1].dec, rate: weak.ws[1].rate } : null,
      together: together ? { both: together.both, n: together.n } : null, sameGame: w.filter(x => x.same.length).length, low: w.filter(x => x.low).length };
  }
  function legWarn(legs) {
    return legs.map((l, i) => {
      const same = legs.map((m, j) => j !== i && (norm(m.name) === norm(l.name) || mates(m, l) || foes(m, l)) ? j : -1).filter(j => j >= 0);
      const n = Math.max(l.ws?.[1]?.dec ?? 0, l.ws?.[4]?.dec ?? 0);
      return { same, n, low: !!(l.games?.length) && n < MIN_N };
    });
  }
  function drawSlip() {
    const el = Sv.el; if (!el?.isConnected) return;
    const { legs, gs } = slipState(), a = document.activeElement, fid = a?.dataset?.fk;
    if (!legs.length) { el.querySelector('.ld-body').innerHTML = emptySlip(); return }
    const loading = legs.some(l => l.st.state === 'loading');
    if (loading) slowGuard('s', el, drawSlip);
    // per-leg warnings: another leg in the same game (or the same player), and a record under 5 games
    const warns = legWarn(legs);
    const legChips = (l, i) => {
      const w = warns[i], out = [];
      if (w.same.length) out.push(`<span class="ld-wc ld-wc-g" title="${esc(w.same.map(j => legs[j].name).join(', '))}">${ic('help', 12)}Same game as ${w.same.map(j => j + 1).join(', ')}</span>`);
      if (w.low) out.push(`<span class="ld-wc ld-wc-n">Low sample: ${w.n} ${w.n === 1 ? 'game' : 'games'}</span>`);
      return out.length ? `<span class="ld-wcs">${out.join('')}</span>` : '';
    };
    const legRow = (l, i) => {
      const w10 = l.ws[1], ws = l.ws[4];
      return `<li class="ld-leg-r" data-la-host>
        <span class="ld-leg-n num" aria-hidden="true">${i + 1}</span>${face(l.photo || l.mk?.photo, l.name)}
        <span class="ld-leg-t"><b>${esc(l.name)}</b><small>${esc([l.team, l.opp ? `v ${l.opp}` : '', l.start ? new Date(l.start).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : ''].filter(Boolean).join(' · '))}</small>
          ${l.moved != null ? `<small class="ld-dn">${ic('trend', 14)}Line is ${fmt(l.moved)} now (you added ${fmt(l.line)}) <button type="button" class="lk" data-lds="useline" data-key="${esc(l.key)}" data-line="${l.moved}" data-fk="ul${i}">Use ${fmt(l.moved)}</button></small>` : l.closed ? `<small class="ld-dn">This line is no longer open</small>` : ''}</span>
        <span class="ld-leg-m"><b>${esc(String(l.label || ''))} ${fmt(l.line)}</b><span class="ld-seg ld-seg-sm" role="radiogroup" aria-label="Side for ${esc(l.name)}">${['over', 'under'].map(s => `<button type="button" role="radio" aria-checked="${l.side === s}" data-lds="side" data-key="${esc(l.key)}" data-side="${s}" data-fk="sd${i}${s}">${l.yes ? (s === 'over' ? 'Yes' : 'No') : s === 'over' ? 'Over' : 'Under'}</button>`).join('')}</span></span>
        <span class="ld-leg-h">${l.st.state === 'loading' && !l.games.length ? '<span class="ld-skel-c" aria-hidden="true"></span>' : `${miniBars(l.games, l.line, l.side, l.label)}${Kit()?.hr ? Kit().hr(w10, 'L10') + Kit().hr(ws, 'Season') : ''}${legEdge(l)}`}${legChips(l, i)}</span>
        <button type="button" class="ib ld-x" data-lds="remove" data-key="${esc(l.key)}" aria-label="Remove ${esc(l.name)}, ${esc(l.label || '')} from the slip">${ic('x', 16)}</button></li>`;
    };
    const multi = gs.filter(g => g.length > 1), solo = gs.filter(g => g.length === 1);
    const groupCard = idx => {
      const ls = idx.map(i => legs[i]), ready = ls.every(l => l.games.length), samePlayer = new Set(ls.map(l => norm(l.name))).size === 1;
      const why = samePlayer ? `All ${ls.length} legs are ${esc(ls[0].name)}’s, from the same games, so they depend on each other.`
        : `Teammates${ls[0].team ? ` on ${esc(ls[0].team)}` : ''}: their games fall on the same nights, so their record together can be counted.`;
      if (!ready) return `<section class="card ld-jg"><h3>${samePlayer ? esc(ls[0].name) : esc(listOf(ls.map(l => l.name.split(' ').slice(-1)[0])))}</h3><p class="lb">${why}</p>${slowGuard.slow.s ? slowState('The game logs are taking longer than usual', 'data-lds="retry"') : skel(2)}</section>`;
      const J = joint(ls);
      const chip = J.n < MIN_N ? '' : J.lift == null ? '' : J.lift >= 1.2 && J.n >= 8 ? `<span class="ld-cc ld-cc-up">${ic('up', 14)}Correlation bonus ×${J.lift.toFixed(1)}</span>` : J.lift <= .8 && J.n >= 8 ? `<span class="ld-cc ld-cc-dn">${ic('down', 14)}Correlation warning ×${J.lift.toFixed(1)}</span>` : `<span class="ld-cc">No clear link</span>`;
      const say2 = J.n < MIN_N ? `Only ${J.n} shared ${J.n === 1 ? 'game' : 'games'} so far: too few to show a rate.` : J.lift >= 1.2 && J.n >= 8 ? `They hit together more often than if they were unrelated (${pc(J.expect)} expected).` : J.lift <= .8 && J.n >= 8 ? `They hit together less often than if they were unrelated (${pc(J.expect)} expected). When one hits, the other has tended to miss.` : `About as often as if they were unrelated (${pc(J.expect)} expected).`;
      return `<section class="card ld-jg" aria-label="Shared history: ${esc(ls.map(l => l.name).join(', '))}">
        <div class="ld-jh"><h3>${samePlayer ? esc(ls[0].name) : esc(listOf(ls.map(l => l.name.split(' ').slice(-1)[0])))}</h3>${chip}</div>
        <p class="lb">${why}</p>
        <div class="ld-jn">${J.n >= MIN_N ? `<b class="num ld-big">${pc(J.rate)}</b><span>all hit in <b class="num">${J.both} of ${J.n}</b> shared games ${gloss('joint', '')}</span>` : `<b class="num ld-big ld-na">–</b><span><b class="num">${J.n}</b> shared ${J.n === 1 ? 'game' : 'games'} ${gloss('n', '')}</span>`}</div>
        <p class="ld-jsay">${say2}</p>
        ${J.n ? `<ol class="ld-dots" aria-label="Shared games, oldest first: filled when every leg hit">${J.rows.slice().reverse().map(r => `<li class="${r.all ? 'on' : ''}" title="${esc(`${shortDate(r.g.date)}${r.g.oppAbbr || r.g.opp ? ' v ' + (r.g.oppAbbr || r.g.opp) : ''}: ${r.all ? 'all hit' : `${r.hs.filter(Boolean).length} of ${r.hs.length} hit`}`)}"><span class="sr-only">${esc(shortDate(r.g.date))}: ${r.all ? 'all hit' : `${r.hs.filter(Boolean).length} of ${r.hs.length} hit`}</span></li>`).join('')}</ol>` : ''}
        <p class="ld-jeach lb">${ls.map((l, i) => `${esc(l.name.split(' ').slice(-1)[0])} alone: ${J.n ? pc(J.each[i]) : '–'}`).join(' · ')}${J.n ? ' on these games' : ''}</p></section>`;
    };
    /* how the legs are linked, by the same rules of thumb the Parlays page uses (parlaycore.js flParlay.relate): the same
       game, teammates, a quarterback and a receiver, two sides of one line. Words only; the counted record is beside it. */
    const links = () => {
      const R = window.flParlay?.relate; if (!R || legs.length < 2) return '';
      const asLeg = l => ({ id: l.key, type: 'prop', lg: l.sport, sport: l.sport, player: l.name, team: l.team || l.teamName, opp: l.opp, k: l.k, label: l.label, line: l.line, side: l.side, yes: l.yes, start: l.start, gameKey: l.gameKey, text: l.text, short: `${l.name} ${l.side}` });
      const out = [];
      for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) { let r; try { r = R(asLeg(legs[i]), asLeg(legs[j])) } catch (e) { r = null } if (r && r.level !== 'independent') out.push({ r, a: legs[i], b: legs[j], i, j }) }
      if (!out.length) return '';
      const RANK = { conflict: 3, strong: 2, slight: 1 }; out.sort((x, y) => RANK[y.r.level] - RANK[x.r.level] || x.i - y.i);
      const chip = r => r.level === 'conflict' ? `<span class="ld-cc ld-cc-x">${ic('x', 14)}Can’t both hit</span>` : r.level === 'strong' ? `<span class="ld-cc ld-cc-dn">${ic('help', 14)}Strong link${r.dir === 'together' ? ', together' : r.dir === 'against' ? ', opposite' : ''}</span>` : `<span class="ld-cc">Slight link</span>`;
      const kind = (a, b) => norm(a.name) === norm(b.name) ? 'Same player' : mates(a, b) ? 'Teammates' : foes(a, b) ? 'Same game' : 'Same game';
      const shown = out.slice(0, 6);
      return `<section class="card ld-jg ld-links" aria-labelledby="ldLkH"><div class="ld-jh"><h3 id="ldLkH">${gloss('corr', 'Correlation warnings')}</h3><span class="lb">${out.length} ${out.length === 1 ? 'link' : 'links'}</span></div>
        <ul class="ld-lk">${shown.map(({ r, a, b, i, j }) => `<li class="ld-lk-${r.level}"><span class="ld-lk-h"><b>${i + 1} + ${j + 1}</b><span>${esc(kind(a, b))}: ${esc(a.name.split(' ').slice(-1)[0])} and ${esc(b.name.split(' ').slice(-1)[0])}</span>${chip(r)}</span><p>${esc(r.why)}</p>${gs.some(g => g.length === 2 && g.includes(i) && g.includes(j)) ? '' : pairCount(a, b)}</li>`).join('')}</ul>
        ${out.length > shown.length ? `<p class="lb">And ${out.length - shown.length} more.</p>` : ''}
        <p class="ld-foot lb">Rules of thumb about which kinds of lines move together, the same ones the Parlays page uses. The counted record for legs that share games is below.</p></section>`;
    };
    // a pair's own record from the game logs: every leg's game that night counts, opponents only on the nights they met
    function pairCount(a, b) {
      if (!a.games.length || !b.games.length || a.line == null || b.line == null) return '';
      const J = joint([a, b]), met = foes(a, b) ? (J.n === 1 ? 'time they met' : 'times they met') : (J.n === 1 ? 'shared game' : 'shared games');
      if (J.n < MIN_N) return `<p class="ld-lk-n">${J.n ? `Only ${J.n} ${met} on record: too few to count.` : foes(a, b) ? 'They haven’t met in the games on record.' : 'No shared games on record.'}</p>`;
      const lift = J.lift, word = lift == null ? '' : lift >= 1.2 && J.n >= 8 ? ' More often than if unrelated.' : lift <= .8 && J.n >= 8 ? ' Less often than if unrelated.' : '';
      return `<p class="ld-lk-n">Counted: both hit in <b class="num">${J.both} of ${J.n}</b> ${met} (${pc(J.rate)}; ${pc(J.expect)} if unrelated).${word}</p>`;
    }
    /* all legs at once, only from history: the nights every leg played (same player or teammates). Legs from different
       teams or games never all played together, so there is no all-legs record, and the page says so instead of
       multiplying rates together */
    const allLegs = () => {
      if (legs.length < 2) return '';
      if (gs.length === 1) return '';   // one group: its card above is the all-legs record
      return `<section class="card ld-jg ld-ind"><h3>All ${legs.length} legs together</h3><p class="lb">No past game had all ${legs.length} legs playing, so there is no all-legs record to count. ${multi.length ? 'The legs that do share games are counted above; the rest have only their own record.' : 'No two legs share a game (different teams, different games). Each leg’s own record is on the left.'}</p></section>`;
    };
    // a correlation warning above the legs when two or more come from the same game
    const sameGameNote = () => {
      const by = new Map(); legs.forEach((l, i) => { const k = [l.team, l.opp].filter(Boolean).map(String).sort().join(' v '); if (!k.includes(' v ')) return; (by.get(k) || by.set(k, []).get(k)).push(i + 1) });
      const gsx = [...by.entries()].filter(([, ix]) => ix.length > 1); if (!gsx.length) return '';
      return `<p class="ld-sgw" role="note">${ic('help', 16)}<span><b>Same game:</b> ${gsx.map(([k, ix]) => `legs ${listOf(ix.map(String))} (${esc(k)})`).join('; ')}. Their results can move together, so the slip is riskier than each leg alone suggests.</span></p>`;
    };
    /* model chance vs market for the slip, leg by leg and together */
    const oddsCard = () => {
      if (legs.length < 2) return '';
      const O = slipOdds(legs), sameGame = warns.some(w => w.same.length), d = O.model != null ? Math.round((O.model - O.market) * 1000) / 10 : null;
      // one track per leg on a 0-100% scale: the fill is the model's chance, the tick is the market's, so the gap between them is the edge
      const track = x => x.model == null ? '<span class="ld-mo-t is-none" aria-hidden="true"></span>' : `<span class="ld-mo-t kit-bar ${x.market == null ? '' : x.model >= x.market ? 'is-hit' : 'is-miss'}" aria-hidden="true"><span class="kit-bar-t"><span class="kit-bar-f" style="width:${(Math.max(0, Math.min(1, x.model)) * 100).toFixed(1)}%"></span>${x.market == null ? '' : `<span class="kit-bar-m" style="left:${(Math.max(0, Math.min(1, x.market)) * 100).toFixed(1)}%"></span>`}</span></span>`;
      const legLi = (l, i) => { const x = O.each[i];
        return `<li><span class="ld-mo-n num">${i + 1}</span><span class="ld-mo-w">${esc(l.name.split(' ').slice(-1)[0])} <small>${esc(l.side === 'under' ? 'Under' : 'Over')} ${fmt(l.line)}</small></span>${track(x)}${x.model != null ? `<span class="num">${pc(x.model)}</span>` : '<span class="ld-na">–</span>'}${x.market != null ? `<span class="num">${pc(x.market)}</span>` : `<span class="lb">${esc(x.why || '–')}</span>`}</li>` };
      return `<section class="card ld-sum ld-mo" aria-labelledby="ldMoH"><div class="ld-sum-h"><h3 id="ldMoH">Model chance vs market</h3><small>${O.have} of ${legs.length} legs have both · research, not a bet</small></div>
        <div class="ld-sm-s ld-sm-2" role="group" aria-label="The slip's chances">
          <div class="ld-sm-c"><small>${A()?.tip ? A().tip('chance', 'Model chance') : 'Model chance'}</small><b class="num">${O.model != null ? pc(O.model) : '–'}</b><span>all ${legs.length} legs hit</span></div>
          <div class="ld-sm-c"><small>${A()?.tip ? A().tip('mkt', 'Market chance') : 'Market chance'}</small><b class="num">${O.market != null ? pc(O.market) : '–'}</b><span>${d != null ? `model ${sg(d)} pts` : O.have < legs.length ? 'needs every leg priced' : ''}</span></div>
        </div>
        <ul class="ld-mo-l" aria-label="Each leg: model chance, then market chance"><li class="ld-mo-hd" aria-hidden="true"><span></span><span>Leg</span><span class="ld-mo-k"><i class="ld-mo-kf"></i>Model<i class="ld-mo-km"></i>Market</span><span>Model</span><span>Market</span></li>${legs.map(legLi).join('')}</ul>
        ${sameGame ? `<p class="ld-mo-w2" role="note">${ic('help', 16)}<span><b>Correlation warning.</b> Some legs come from the same game, so they can move together. These slip numbers multiply the legs as if they were unrelated, so read them as rough.</span></p>` : ''}
        <p class="lb ld-foot">Multiplied leg by leg, as if the legs were unrelated${O.push ? '; whole-number lines leave the push chance out' : ''}. Only tonight’s posted line counts for a leg.</p></section>`;
    };
    /* the summary card, laid out like the Prop Board's detail panel: a strip of numbers, then short notes */
    const summary = () => {
      if (legs.length < 2) return '';
      const X = slipSummary(legs, gs), last = n => esc(String(n).split(' ').slice(-1)[0]);
      const cell = (k, big, small, cls = '') => `<div class="ld-sm-c ${cls}"><small>${k}</small><b class="num">${big}</b><span class="num">${small}</span></div>`;
      const tone = r => r == null ? '' : r >= .6 ? 'is-hit' : r < .4 ? 'is-miss' : '';
      const notes = [];
      if (X.together) notes.push(X.together.n >= MIN_N ? [`All ${X.legs} legs hit together in ${X.together.both} of ${X.together.n} shared games`, X.together.both / X.together.n >= .5 ? 'pos' : 'neg'] : [`Only ${X.together.n} shared ${X.together.n === 1 ? 'game' : 'games'}: too few to count all legs together`, 'neg']);
      else notes.push([`No all-legs record: the legs aren’t all one player or one team, so they have no full set of shared games`, '']);
      if (X.sameGame) notes.push([`${X.sameGame} legs share a game: see Correlation warnings`, 'neg']);
      if (X.low) notes.push([`${X.low} ${X.low === 1 ? 'leg has' : 'legs have'} under ${MIN_N} games on record`, 'neg']);
      if (X.counted && X.counted === X.legs && legs.every(l => l.ws[1].rate >= .7)) notes.push(['Every leg hit 7 of 10 or better', 'pos']);
      return `<section class="card ld-sum" aria-labelledby="ldSumH"><div class="ld-sum-h"><h3 id="ldSumH">Slip summary</h3><small>${X.legs} legs · last 10 games only · research, not a bet</small></div>
        <div class="ld-sm-s" role="group" aria-label="Slip numbers">
          ${cell(`Combined L10 ${gloss('l10', '')}`, X.pooled ? pc(X.pooled.rate) : '–', X.pooled ? `${X.pooled.hit}/${X.pooled.dec} leg-games` : 'loading', tone(X.pooled?.rate))}
          ${cell('All legs hit', X.together && X.together.n >= MIN_N ? pc(X.together.both / X.together.n) : '–', X.together ? `${X.together.both}/${X.together.n} shared` : 'not one team')}
          ${cell('Weakest leg', X.weak ? pc(X.weak.rate) : '–', X.weak ? `${last(X.weak.name)} ${X.weak.hit}/${X.weak.dec}` : '', tone(X.weak?.rate))}
        </div>
        <ul class="ld-sm-n">${notes.map(([t, c]) => `<li class="${c ? 't-' + c : ''}">${esc(t)}</li>`).join('')}</ul>
        <p class="lb ld-foot">Combined L10 pools every leg’s last 10 decided games${X.counted < X.legs ? ` (${X.counted} of ${X.legs} legs loaded)` : ''}. It is not the chance that all legs hit; only the shared games count that.</p></section>`;
    };
    el.querySelector('.ld-body').innerHTML = `<div class="ld-slip">
      <section class="card ld-legs" aria-labelledby="ldLegsH"><div class="ld-sec-h"><h2 id="ldLegsH">${legs.length} ${legs.length === 1 ? 'leg' : 'legs'}</h2><span class="ld-ctl-x"><button type="button" class="lk" data-lds="image">${ic('share', 16)}Share slip</button><button type="button" class="lk" data-lds="copy">${ic('share', 16)}Copy as text</button><button type="button" class="lk" data-lds="clear">${ic('trash', 16)}Clear slip</button></span></div>
        ${sameGameNote()}<ol class="ld-legl">${legs.map(legRow).join('')}</ol>
        <p class="ld-foot lb">Hit rates are counted against the line you added, on the side you chose. Pushes are left out.</p></section>
      <div class="ld-joint" aria-label="How the legs have done together">
        ${legs.length === 1 ? `<section class="card ld-jg"><h3>Add another leg</h3><p class="lb">With two or more legs, this side shows how often they have hit together. Legs from the same player or team share past games, so their joint record can be counted.</p></section>` : ''}
        ${summary()}${oddsCard()}${links()}${multi.map(groupCard).join('')}${allLegs()}
      </div></div>`;
    if (fid) el.querySelector(`[data-fk="${CSS.escape(fid)}"]`)?.focus({ preventScroll: true });
  }
  /* the slip as an image card to share: Stadium Gold colours read from the page's own tokens, each leg with its side and
     line, L10 and season hit rates with their games, and the shared-games record where legs have one. Never odds, prices
     or payouts. Shared with the system share sheet where the browser can, else saved as a PNG. */
  function slipRows(legs, gs) {
    const rate = w => w && w.dec ? { pc: pc(w.rate), frac: `${w.hit}/${w.dec}`, low: w.dec < MIN_N, r: w.rate } : null;
    const rows = legs.map((l, i) => ({ i: i + 1, name: l.name, what: `${l.yes ? (l.side === 'under' ? 'No' : 'Yes') : l.side === 'under' ? 'Under' : 'Over'} ${fmt(l.line)} ${String(l.label || '').toLowerCase()}`.trim(),
      ctx: [l.team, l.opp ? `v ${l.opp}` : ''].filter(Boolean).join(' '), l10: rate(l.ws[1]), season: rate(l.ws[4]) }));
    const shared = gs.filter(g => g.length > 1 && g.every(i => legs[i].games.length)).map(g => { const J = joint(g.map(i => legs[i]));
      return { legs: g.map(i => i + 1), n: J.n, both: J.both, rate: J.n >= MIN_N ? pc(J.rate) : null } });
    return { rows, shared };
  }
  /* Stadium Gold's colours and faces, whatever theme the reader uses: read off a hidden element that carries
     data-theme-preview (tokens.css styles that selector like the theme itself), with the theme's values as fallbacks */
  function goldTokens() {
    const el = document.createElement('span'); el.setAttribute('data-theme-preview', 'stadium-gold'); el.hidden = true; document.body.appendChild(el);
    const cs = getComputedStyle(el), v = (k, d) => (cs.getPropertyValue(k) || '').trim() || d;
    const T = { bg: v('--bg', '#07080A'), sf: v('--surface', '#101216'), tx: v('--text', '#F4EEDF'), t2: v('--text-2', '#D9D1BE'), mu: v('--muted', '#BDB5A1'), ac: v('--accent', '#EDBE55'),
      hit: '#2FB592', miss: '#D2604F', under: v('--chart-under-flat', '#727987'), FD: v('--font-display', '"Montserrat", sans-serif'), FB: v('--font-body', '"Barlow", system-ui, sans-serif'), FP: v('--font-poster', '"Barlow Condensed", sans-serif') };
    el.remove(); return T;
  }
  /* the share card: one PNG drawn in the browser from what the slip already shows (no new data). Stadium Gold, the
     Floodlight mark, a faint watermark, each leg with its last 10 games against the line, L10 and season, the combined
     L10, and the shared-games record where legs played the same games. No odds, no payouts. */
  async function slipImage() {
    const { legs, gs } = slipState(); if (!legs.length) return null;
    const { rows, shared } = slipRows(legs, gs), X = legs.length > 1 ? slipSummary(legs, gs) : null;
    const C = goldTokens(), FD = C.FD, FB = C.FB;
    try { await Promise.all([document.fonts?.load(`italic 800 64px ${FD}`), document.fonts?.load(`600 28px ${FB}`), document.fonts?.load(`400 24px ${FB}`), document.fonts?.load(`700 30px ${C.FP}`)]) } catch (e) { /* draw with what is loaded */ }
    const W = 1080, P = 64, ROW = 170, head = 270, sum = X ? 150 : 0, sh = shared.length ? 56 + shared.length * 44 : 0, foot = 170, H = head + sum + rows.length * ROW + sh + foot;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, C.sf); g.addColorStop(1, C.bg); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // a soft pool of stadium light from the top
    const glow = x.createRadialGradient(W * .72, -40, 20, W * .72, -40, 720); glow.addColorStop(0, 'rgba(237,190,85,.20)'); glow.addColorStop(1, 'rgba(237,190,85,0)'); x.fillStyle = glow; x.fillRect(0, 0, W, H);
    const rr = (X0, Y, w, h, r) => { x.beginPath(); x.moveTo(X0 + r, Y); x.arcTo(X0 + w, Y, X0 + w, Y + h, r); x.arcTo(X0 + w, Y + h, X0, Y + h, r); x.arcTo(X0, Y + h, X0, Y, r); x.arcTo(X0, Y, X0 + w, Y, r); x.closePath() };
    // the watermark: the word mark, very faint, across the card
    x.save(); x.translate(W / 2, H / 2); x.rotate(-Math.PI / 9); x.globalAlpha = .03; x.fillStyle = C.tx; x.font = `italic 800 180px ${FD}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let k = -2; k <= 2; k++) x.fillText('FLOODLIGHT', 0, k * 300); x.restore();
    x.strokeStyle = C.ac; x.globalAlpha = .55; x.lineWidth = 2; rr(16, 16, W - 32, H - 32, 28); x.stroke(); x.globalAlpha = 1;
    const fit = (t, max) => { if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…' };
    // header: the mark, the title, the date
    x.fillStyle = C.ac; x.beginPath(); x.arc(P + 7, P + 12, 7, 0, 7); x.fill();
    x.font = `700 26px ${FB}`; x.textBaseline = 'middle'; x.fillText('FLOODLIGHT', P + 26, P + 13);
    x.fillStyle = C.mu; x.font = `600 20px ${FB}`; x.textAlign = 'right'; x.fillText('THE LAB · RESEARCH SLIP', W - P, P + 13); x.textAlign = 'left';
    const tg = x.createLinearGradient(0, P + 40, 0, P + 120); tg.addColorStop(0, '#FFFFFF'); tg.addColorStop(.45, C.tx); tg.addColorStop(1, '#C9B88F');
    x.fillStyle = tg; x.font = `italic 800 80px ${FD}`; x.textBaseline = 'alphabetic'; x.fillText(`${rows.length} ${rows.length === 1 ? 'LEG' : 'LEGS'}`, P - 2, P + 116);
    x.fillStyle = C.mu; x.font = `400 24px ${FB}`;
    x.fillText(`${new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · hit rates against each line, pushes left out`, P, P + 160);
    let y = head;
    // the summary strip: combined L10, all legs together, weakest leg
    if (X) {
      const cells = [['COMBINED L10', X.pooled ? pc(X.pooled.rate) : '–', X.pooled ? `${X.pooled.hit}/${X.pooled.dec} leg-games` : ''],
        ['ALL LEGS HIT', X.together && X.together.n >= MIN_N ? pc(X.together.both / X.together.n) : '–', X.together ? `${X.together.both}/${X.together.n} shared games` : 'not one team'],
        ['WEAKEST LEG', X.weak ? pc(X.weak.rate) : '–', X.weak ? `${String(X.weak.name).split(' ').slice(-1)[0]} ${X.weak.hit}/${X.weak.dec}` : '']];
      const cw = (W - 2 * P - 2 * 16) / 3;
      cells.forEach(([k, v, s2], i) => { const cx = P + i * (cw + 16); x.fillStyle = C.tx; x.globalAlpha = .05; rr(cx, y, cw, 118, 16); x.fill(); x.globalAlpha = 1;
        x.fillStyle = C.mu; x.font = `600 18px ${FB}`; x.fillText(k, cx + 20, y + 34); x.fillStyle = i === 0 ? C.ac : C.tx; x.font = `700 40px ${FB}`; x.fillText(v, cx + 20, y + 80);
        x.fillStyle = C.t2; x.font = `400 20px ${FB}`; x.fillText(fit(s2, cw - 40), cx + 20, y + 106) });
      y += sum;
    }
    const pill = (X0, w, label, v, yy) => {
      const tone = !v ? null : v.r >= .6 ? C.hit : v.r <= .4 ? C.miss : null;
      x.fillStyle = tone || C.tx; x.globalAlpha = tone ? .16 : .06; rr(X0, yy, w, 72, 14); x.fill(); x.globalAlpha = 1;
      x.fillStyle = C.mu; x.font = `600 18px ${FB}`; x.fillText(label, X0 + 16, yy + 26);
      x.fillStyle = C.tx; x.font = `700 28px ${FB}`; const t = v ? v.pc : '–'; x.fillText(t, X0 + 16, yy + 58);
      if (v) { const tw = x.measureText(t).width; x.fillStyle = C.t2; x.font = `400 20px ${FB}`; x.fillText(`${v.frac}${v.low ? ' · low n' : ''}`, X0 + 24 + tw, yy + 58) }
    };
    // the last 10 games against the line, oldest on the left: green beat it, red missed, grey a push
    const bars = (l, X0, yy, w, h) => {
      const gsx = (l.games || []).slice(0, 10).reverse(); if (!gsx.length || l.line == null) return;
      const top = Math.max(l.line, ...gsx.map(q => q.v)) * 1.08 || 1, bw = Math.min(22, (w - 9 * 6) / 10), ly = yy + h - (l.line / top) * h;
      gsx.forEach((q, k) => { const bh = Math.max(4, (q.v / top) * h), win = l.side === 'under' ? q.v < l.line : q.v > l.line, push = q.v === l.line;
        x.fillStyle = push ? C.under : win ? C.hit : C.miss; rr(X0 + k * (bw + 6), yy + h - bh, bw, bh, 4); x.fill() });
      x.strokeStyle = C.ac; x.lineWidth = 2; x.setLineDash([6, 5]); x.beginPath(); x.moveTo(X0 - 4, ly); x.lineTo(X0 + 10 * (bw + 6) - 2, ly); x.stroke(); x.setLineDash([]);
    };
    rows.forEach((r, k) => {
      const l = legs[k];
      x.strokeStyle = C.tx; x.globalAlpha = .1; x.lineWidth = 1; x.beginPath(); x.moveTo(P, y + 0.5); x.lineTo(W - P, y + 0.5); x.stroke(); x.globalAlpha = 1;
      x.fillStyle = C.ac; x.font = `700 26px ${FB}`; x.fillText(String(r.i), P, y + 50);
      x.fillStyle = C.tx; x.font = `700 32px ${FB}`; x.fillText(fit(r.name, 430), P + 44, y + 50);
      x.fillStyle = C.t2; x.font = `400 24px ${FB}`; x.fillText(fit(r.what, 430), P + 44, y + 86);
      x.fillStyle = C.mu; x.font = `400 20px ${FB}`; x.fillText(fit(r.ctx || '', 430), P + 44, y + 116);
      bars(l, W - P - 380, y + 112, 370, 44);
      pill(W - P - 380, 182, 'L10', r.l10, y + 28); pill(W - P - 188, 188, 'SEASON', r.season, y + 28);
      y += ROW;
    });
    if (shared.length) {
      x.strokeStyle = C.tx; x.globalAlpha = .1; x.beginPath(); x.moveTo(P, y + 0.5); x.lineTo(W - P, y + 0.5); x.stroke(); x.globalAlpha = 1;
      x.fillStyle = C.mu; x.font = `600 20px ${FB}`; x.fillText('TOGETHER, IN GAMES THEY SHARED', P, y + 44); y += 56;
      for (const s2 of shared) { x.fillStyle = C.tx; x.font = `400 24px ${FB}`;
        x.fillText(fit(`Legs ${s2.legs.join(' + ')}: ${s2.rate ? `all hit in ${s2.both} of ${s2.n} games (${s2.rate})` : `only ${s2.n} shared ${s2.n === 1 ? 'game' : 'games'}, too few to rate`}`, W - 2 * P), P, y + 28); y += 44 }
    }
    // footer: what it is, what it is not, and the mark again
    y = H - foot + 24; x.strokeStyle = C.ac; x.globalAlpha = .4; x.beginPath(); x.moveTo(P, y); x.lineTo(W - P, y); x.stroke(); x.globalAlpha = 1;
    x.fillStyle = C.t2; x.font = `400 22px ${FB}`; x.fillText('Research only, not a bet. Counted from past games, which don’t guarantee the next one.', P, y + 44);
    x.fillStyle = C.mu; x.fillText('Bars: the last 10 games, oldest first; dashed: the line. No odds or payouts.', P, y + 78);
    x.fillStyle = C.ac; x.font = `700 22px ${FB}`; x.textAlign = 'right'; x.fillText('FLOODLIGHT', W - P, y + 117); const mw = x.measureText('FLOODLIGHT').width; x.textAlign = 'left'; x.beginPath(); x.arc(W - P - mw - 14, y + 116, 6, 0, 7); x.fill();
    return new Promise(res => cv.toBlob(b => res(b), 'image/png'));
  }
  /* Share slip: the card in a preview, then Share (where the device can share a picture), Download or Copy image */
  const track = (ev, o) => { try { window.flTrack?.(ev, o) } catch (e) { /* usage statistics must never break the page */ } };
  const SH = { el: null, url: '', blob: null, back: null };
  function closeShare() { if (!SH.el) return; SH.el.remove(); SH.el = null; if (SH.url) URL.revokeObjectURL(SH.url); SH.url = ''; SH.blob = null; SH.back?.focus?.({ preventScroll: true }); SH.back = null }
  async function shareSlipImage(from) {
    let blob; try { blob = await slipImage() } catch (e) { flCore.flLog('labdesk', e) }
    if (!blob) return A().notice('The slip card could not be made in this browser.');
    closeShare(); SH.blob = blob; SH.url = URL.createObjectURL(blob); SH.back = from || document.activeElement;
    const name = `floodlight-slip-${new Date().toISOString().slice(0, 10)}.png`, file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
    const canShare = !!(file && navigator.canShare?.({ files: [file] })), canCopy = typeof ClipboardItem === 'function' && !!navigator.clipboard?.write;
    const el = document.createElement('div'); el.className = 'ld-shr'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ldShrH');
    el.innerHTML = `<div class="ld-shr-b card"><div class="ld-shr-h"><h2 id="ldShrH">Share slip</h2><button type="button" class="ib" data-ldshr="close" aria-label="Close">${ic('x', 18)}</button></div>
      <img class="ld-shr-i" src="${SH.url}" alt="The slip as a card: ${esc(slipState().legs.map(l => `${l.name}, ${l.text || ''}`).join('; '))}">
      <p class="lb">A picture of this slip with its hit rates, made in your browser. Research only: no odds, no payouts.</p>
      <div class="ld-shr-a">${canShare ? `<button type="button" class="bt" data-ldshr="share">${ic('share', 16)}Share</button>` : ''}<button type="button" class="bt${canShare ? ' ghost' : ''}" data-ldshr="save">${ic('save', 16)}Download PNG</button>${canCopy ? `<button type="button" class="bt ghost" data-ldshr="copy">${ic('ticket', 16)}Copy image</button>` : ''}</div></div>`;
    el.addEventListener('click', async ev => {
      if (ev.target === el) return closeShare();
      const b = ev.target.closest('[data-ldshr]'); if (!b) return; const a = b.dataset.ldshr;
      if (a === 'close') return closeShare();
      if (a === 'share') { try { await navigator.share({ files: [file], title: 'Floodlight research slip' }); track('lab_slip_share', { how: 'share' }) } catch (e) { if (e?.name !== 'AbortError') A().notice('Sharing was blocked. Download the picture instead.') } return }
      if (a === 'save') { const d = document.createElement('a'); d.href = SH.url; d.download = name; document.body.appendChild(d); d.click(); d.remove(); track('lab_slip_share', { how: 'download' }); return A().notice('Slip card saved') }
      if (a === 'copy') { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': SH.blob })]); track('lab_slip_share', { how: 'copy' }); A().notice('Slip card copied') } catch (e) { A().notice('Copying pictures was blocked by the browser. Download it instead.') } }
    });
    el.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return closeShare() }
      if (ev.key !== 'Tab') return; const f = [...el.querySelectorAll('button')]; if (!f.length) return;
      if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus() } else if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus() }
    });
    document.body.appendChild(el); SH.el = el; el.querySelector('[data-ldshr="share"], [data-ldshr="save"]')?.focus();
  }
  addEventListener('hashchange', closeShare);
  function emptySlip() {
    return `<div class="ld-emp ld-emp-k">${emptyBox({ icon: 'lines', title: 'Your slip is empty', body: 'Add lines with + or Add to slip anywhere in the Lab. Each leg shows its hit rates, legs from the same game are flagged, and the slip counts how often they hit together.', actions: [{ label: 'Browse the Prop Board', attrs: 'data-ldc="board"' }] })}
      ${suggestHtml('slip')}
      <p class="lb ld-emp-f">Research only: Floodlight doesn’t place bets or show payouts.</p></div>`;
  }

  /* =====================================================================================================
     Glossary (#/lab/glossary, #/lab/glossary?t=l10 opens on one term)
     ===================================================================================================== */
  const GL_GROUPS = [
    ['Lines and results', ['line', 'best', 'hit', 'push', 'hot', 'move', 'clv', 'units']],
    ['Windows and splits', ['l10', 'season', 'n', 'split', 'h2h', 'avg', 'median', 'streak', 'mins']],
    ['The matchup', ['matchup', 'opprank', 'dvp']],
    ['Our read', ['lean', 'chance', 'mkt', 'edge', 'sedge', 'edgemkt', 'adj', 'conf']],
    ['On the slip', ['joint', 'corr']],
  ];
  const Gv = { el: null, q: '', ex: null, exErr: false, busy: false };
  /* "How to read a chart": a live example of the shared bar chart (kit.js flKit.bars) for one open line tonight, from
     the player's real game log. No open line, or no log: the card says so and shows no chart. Nothing is made up. */
  const HR_TERMS = ['hit', 'edge', 'n', 'dvp', 'streak'];
  const exPick = () => exPickFrom(SPORTS.flatMap(([k]) => openNow(k)));
  function exPickFrom(list) {
    // a line with a long log and both hits and misses, so every colour has something to show
    const all = (list || []).filter(p => p.type !== 'match' && p.line != null && (p.games || []).filter(g => g.v != null).length >= 10);
    const score = p => { const g = p.games.filter(x => x.v != null).slice(0, 20), h = g.filter(x => p.side === 'under' ? x.v < p.line : x.v > p.line).length;
      return (g.some(x => x.v === p.line) ? 2 : 0) + (h && h < g.length ? 1 : 0) + Math.min(g.length, 20) / 100 };
    return all.sort((a, b) => score(b) - score(a))[0] || null;
  }
  /* the last real example is kept in this browser (fl.labHrEx), so the card draws at once on the next visit and then
     refreshes from tonight's board. With nothing kept, the Prop Board's last slate (fl.pbSlate) can stand in. */
  const HR_KEY = 'fl.labHrEx';
  function cachedExample() {
    try { const c = JSON.parse(localStorage.getItem(HR_KEY) || 'null'); if (c?.p?.name && c.games?.length >= 10) return { state: 'ok', p: c.p, games: c.games, cached: c.at } } catch (e) { /* a bad entry is ignored */ }
    try { const sl = JSON.parse(localStorage.getItem('fl.pbSlate') || 'null'); const p = sl?.markets && exPickFrom(sl.markets); if (p) return { state: 'ok', p, games: p.games.filter(x => x.v != null), cached: sl.at } } catch (e) { /* no slate kept */ }
    return null;
  }
  function keepExample(X) {
    const p = X.p, keep = { sport: p.sport, name: p.name, k: p.k, label: p.label, line: p.line, side: p.side, opp: p.opp };
    try { localStorage.setItem(HR_KEY, JSON.stringify({ at: Date.now(), p: keep, games: X.games.slice(0, 82).map(g => ({ v: g.v, date: g.date, opp: g.opp, oppAbbr: g.oppAbbr, home: g.home, min: g.min })) })) } catch (e) { /* storage full or blocked */ }
  }
  function loadExample(force) {
    if (Gv.ex && Gv.ex.state !== 'err' && !force && !Gv.ex.cached) return;
    if (!Gv.ex || force) { Gv.ex = cachedExample() || { state: 'loading' }; Gv.exErr = false; slowGuard.slow.gx = false }
    if (Gv.busy) return; Gv.busy = true;
    const fail = () => { if (Gv.ex?.state !== 'ok') Gv.ex = { state: 'err' }; drawExample() };
    (MK()?.list ? MK().list({}) : Promise.resolve()).then(() => {
      const p = exPick(); if (!p) { if (Gv.ex?.state !== 'ok') Gv.ex = { state: 'none' }; return drawExample() }
      const done = g => { Gv.ex = { state: 'ok', p, games: g }; keepExample(Gv.ex); drawExample() };
      return playerLog(p.sport, p.name).then(d => { const g = statGames(d, p.k); done(g.length >= 10 ? g : p.games.filter(x => x.v != null)) }, () => done(p.games.filter(x => x.v != null)));
    }).catch(e => { flCore.flLog('labdesk', e); fail() }).finally(() => { Gv.busy = false });
  }
  function drawExample() {
    const box = Gv.el?.querySelector('#ldHrEx'); if (!box) return; const X = Gv.ex || { state: 'loading' };
    if (X.state === 'loading') { box.innerHTML = slowGuard.slow.gx ? slowState('The example chart is taking longer than usual', 'data-ldg="retry"') : skel(4); if (!slowGuard.slow.gx) slowGuard('gx', Gv.el, drawExample); return }
    if (X.state === 'err') { box.innerHTML = `<p class="lb">The example chart did not load. <button type="button" class="lk" data-ldg="retry">Try again</button></p>`; return }
    if (X.state === 'none') { box.innerHTML = `<p class="lb">No line is open right now, so there is no live example to show. It appears here when tonight’s lines post.</p>`; return }
    const { p, games } = X, side = p.side === 'under' ? 'under' : 'over', label = String(p.label || p.k || '');
    const g20 = games.slice(0, 20), push = g20.filter(x => x.v === p.line).length;
    let chart = ''; try { const bw = box.clientWidth || 640, w = Math.max(280, bw < 760 ? bw : Math.round(bw * .6)); chart = Kit()?.bars ? Kit().bars({ games, line: p.line, side, stat: label, size: 'full', n: 10, w }) : '' } catch (e) { flCore.flLog('labdesk', e) }
    box.innerHTML = `<p class="ld-hr-who"><b>${esc(p.name)}</b> · ${esc(side === 'under' ? 'Under' : 'Over')} ${fmt(p.line)} ${esc(label.toLowerCase())} tonight${p.opp ? ` v ${esc(p.opp)}` : ''} <span class="lb">· ${games.length} ${games.length === 1 ? 'game' : 'games'} on record</span></p>
      <div class="ld-hr-c">${chart}</div>
      <ul class="ld-hr-key">
        <li><span class="ld-sw ld-sw-hit" aria-hidden="true"></span><span><b>Green bar</b>: a game on the ${side} side of the line, a hit.</span></li>
        <li><span class="ld-sw ld-sw-miss" aria-hidden="true"></span><span><b>Red bar</b>: a game on the other side, a miss.</span></li>
        <li><span class="ld-sw ld-sw-push" aria-hidden="true"></span><span><b>Grey bar</b>: a push, exactly on the line. ${push ? `${push} in the last ${g20.length} here.` : Number.isInteger(+p.line) ? 'None in this example.' : `None here: a ${fmt(p.line)} line can’t be hit exactly.`}</span></li>
        <li><span class="ld-sw ld-sw-line" aria-hidden="true"></span><span><b>Gold line and pill</b>: tonight’s line, ${fmt(p.line)}. Bars above it went over.</span></li>
        <li><span class="ld-sw ld-sw-win" aria-hidden="true">L10</span><span><b>L5, L10, L20, Season</b>: how many games the chart shows, newest on the right. Hover or tap a bar for the date, opponent and value.</span></li>
      </ul>
      <p class="ld-foot lb">${X.cached ? `From the board you last loaded, ${esc(ago(X.cached))}. It refreshes when tonight’s lines arrive.` : 'Live from tonight’s board and this player’s game log. It changes as lines move.'}</p>`;
  }
  function glossRender(el, qs, api) {
    Gv.el = el; const t = new URLSearchParams(qs || '').get('t') || '';
    const T = A().TERMS, seen = new Set(GL_GROUPS.flatMap(g => g[1])), rest = Object.keys(T).filter(k => !seen.has(k));
    const groups = rest.length ? [...GL_GROUPS, ['More', rest]] : GL_GROUPS;
    el.querySelector('.ld-body').innerHTML = `<div class="ld-gl">
      <div class="ld-ctl card ld-gl-f"><label class="ld-f"><span class="lb">Find a term</span><input id="ldGlQ" type="search" placeholder="L10, edge, push…" autocomplete="off" spellcheck="false" value="${esc(Gv.q)}"></label>
        <nav class="ld-gl-ix" aria-label="Glossary sections"><a href="#ldHr" data-ldglj="hr">How to read a chart</a>${groups.map(([g], i) => `<a href="#ldgl-${i}" data-ldglj="${i}">${esc(g)}</a>`).join('')}</nav></div>
      <section class="card ld-hr" id="ldHr" aria-labelledby="ldHrH"><div class="ld-hr-h"><h2 id="ldHrH">How to read a chart</h2><p class="lb">Every bar chart in Floodlight works the same way. This one is live.</p></div>
        <div id="ldHrEx">${skel(4)}</div>
        <dl class="ld-hr-d">${HR_TERMS.filter(k => T[k]).map(k => `<div><dt><a href="#ldterm-${k}" data-ldglt="${k}">${esc(T[k].name)}</a></dt><dd>${esc(T[k].short)}</dd></div>`).join('')}</dl></section>
      ${groups.map(([g, ks], i) => `<section class="ld-gl-s" id="ldgl-${i}" aria-labelledby="ldglh-${i}"><h2 id="ldglh-${i}">${esc(g)}</h2><dl class="ld-gl-l">${ks.filter(k => T[k]).map(k => { const x = T[k];
        return `<div class="ld-gl-i card${k === t ? ' on' : ''}" id="ldterm-${k}" data-gq="${esc(norm(x.name + ' ' + x.short + ' ' + x.long + ' ' + k))}" tabindex="-1"><dt>${esc(x.name)}</dt><dd><b>${esc(x.short)}</b> ${esc(x.long)}</dd></div>` }).join('')}</dl></section>`).join('')}
      <p class="ld-gl-none card" id="ldGlNone" role="status" hidden>No term matches “<span></span>”. Try “hit”, “line” or “edge”.</p>
      <section class="card ld-gl-more"><h2>Getting around</h2><p class="lb">Press <kbd>?</kbd> on any Lab page for keyboard shortcuts, or take the short tour again.</p>
        <span class="ld-ctl-x"><button type="button" class="bt ghost sm" data-lad="keys">${ic('grid', 16)}Keyboard shortcuts</button><button type="button" class="bt ghost sm" data-lad="tour">${ic('help', 16)}Take the Lab tour</button></span></section></div>`;
    filterGloss(); loadExample(); drawExample();
    // ?t=hr opens on "How to read a chart" (the Prop Board's chart key links here), the same way its index link does
    const hr = t === 'hr' && el.querySelector('#ldHrH'), on = !hr && t && el.querySelector('#ldterm-' + CSS.escape(t));
    // the site's route focus moves focus to the page title 300 ms after a hash change; take it back once if it did
    const keep = x => { x.focus({ preventScroll: true }); setTimeout(() => { if (x.isConnected && document.activeElement?.id === 'ldH') x.focus({ preventScroll: true }) }, 360) };
    if (hr) setTimeout(() => { el.querySelector('#ldHr')?.scrollIntoView({ block: 'start' }); hr.setAttribute('tabindex', '-1'); keep(hr) }, 0);
    else if (on) setTimeout(() => { on.scrollIntoView({ block: 'center' }); keep(on) }, 0); else el.querySelector('.ld-t,.lab-ph h1')?.focus({ preventScroll: true });
  }
  function filterGloss() {
    const el = Gv.el; if (!el?.isConnected) return; const v = norm(Gv.q); let n = 0;
    el.querySelectorAll('.ld-gl-i').forEach(x => { const ok = !v || x.dataset.gq.includes(v); x.hidden = !ok; if (ok) n++ });
    el.querySelectorAll('.ld-gl-s').forEach(sct => { sct.hidden = ![...sct.querySelectorAll('.ld-gl-i')].some(x => !x.hidden) });
    const none = el.querySelector('#ldGlNone'); none.hidden = n > 0; none.querySelector('span').textContent = Gv.q;
  }
  document.addEventListener('input', ev => { if (ev.target.id === 'ldGlQ') { Gv.q = ev.target.value; filterGloss() } });
  document.addEventListener('click', ev => {
    if (ev.target.closest?.('[data-ldg="retry"]')) { Gv.ex = null; loadExample(true); return drawExample() }
    const tl = ev.target.closest?.('[data-ldglt]'); if (tl) { ev.preventDefault(); if (Gv.q) { Gv.q = ''; const q = Gv.el.querySelector('#ldGlQ'); if (q) q.value = ''; filterGloss() }
      const it = Gv.el?.querySelector('#ldterm-' + CSS.escape(tl.dataset.ldglt)); Gv.el.querySelectorAll('.ld-gl-i.on').forEach(x => x.classList.remove('on')); it?.classList.add('on');
      it?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); it?.focus({ preventScroll: true }); return }
    const j = ev.target.closest?.('[data-ldglj]'); if (j) { ev.preventDefault(); const sct = Gv.el?.querySelector(j.dataset.ldglj === 'hr' ? '#ldHr' : '#ldgl-' + j.dataset.ldglj); sct?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); sct?.querySelector('h2')?.setAttribute('tabindex', '-1'); sct?.querySelector('h2')?.focus({ preventScroll: true }); return }
  });

  /* ---------- clicks, changes and submits on the three pages ---------- */
  const openPlayer = (api, a) => { if (api?.open) return api.open(a); window.flLab?.open?.({ kind: 'player', ...a }) };
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('[data-ldc],[data-ldwin],[data-ldview],[data-ldw],[data-lds],[data-ldsg]'); if (!t || !t.closest('.ld-page')) return;
    if (t.dataset.ldsg) { const r = SG.rows[+t.dataset.i]; if (!r) return; const to = t.dataset.ldsg, it = { ...r.p, side: r.side, line: r.line };
      const ok = to === 'slip' ? A().slip.toggle(it) : A().watch.toggle(it); if (ok === false) return;
      A().notice(to === 'slip' ? `Added to slip: ${r.name}` : `Watching ${r.name}`); (to === 'slip' ? Sv : Wv).el?.querySelector('.ld-t,.lab-ph h1')?.focus({ preventScroll: true }); return }
    const S = A().compare.get();
    if (t.dataset.ldc === 'sport') { try { return UIS().set(t.dataset.v) } catch (e) { return cmpSport(t.dataset.v) } }
    if (t.dataset.ldwin) { C.win = +t.dataset.ldwin; return drawCompare() }
    if (t.dataset.ldview) { C.view = t.dataset.ldview; drawCompare(); return C.el.querySelector(`[data-ldview="${C.view}"]`)?.focus({ preventScroll: true }) }
    const c = t.dataset.ldc, w = t.dataset.ldw, s = t.dataset.lds;
    if (c === 'board') { location.hash = '#/lab/explorer'; return }
    if (c === 'remove') { const name = t.dataset.name; A().compare.remove(name); delete C.lines[cmpKey(S.sport, name)]; say(`Removed ${name} from Compare.`); drawCompare(); return C.el.querySelector('#ldCmpQ')?.focus() }
    if (c === 'clear') { const was = A().compare.get(); if (isEx(was) || exState()?.names) exSet('cleared'); A().compare.clear(); C.lines = {}; C.oneLine = null; C.oneSide = null; C.oneSig = null; drawCompare(); C.el.querySelector('.ld-st, #ldCmpQ')?.focus({ preventScroll: true }); return A().notice('Cleared Compare', { label: 'Undo', run: () => { A().compare.set(was); loadCompare(); drawCompare() } }) }
    if (c === 'starter') { A().compare.set({ sport: S.sport || 'nba', k: t.dataset.k, players: [t.dataset.a, t.dataset.b].map(name => ({ name, at: Date.now() })) }); loadCompare(); drawCompare(); return C.el.querySelector('.ld-ct, .ld-body')?.scrollIntoView?.({ block: 'nearest' }) }
    if (c === 'oneside') { C.oneSide = t.dataset.v === 'under' ? 'under' : 'over'; drawCompare(); return C.el.querySelector(`[data-ldc="oneside"][data-v="${C.oneSide}"]`)?.focus({ preventScroll: true }) }
    if (c === 'one') { C.one = t.dataset.v === '1'; drawCompare(); return C.el.querySelector(`[data-ldc="one"][data-v="${t.dataset.v}"]`)?.focus({ preventScroll: true }) }
    if (c === 'pick') { A().compare.add({ sport: S.sport || 'nba', name: t.dataset.name, k: t.dataset.k }); loadCompare(); return drawCompare() }
    if (c === 'retry') { slowGuard.slow.cmp = false; loadCompare(true); return drawCompare() }
    if (c === 'open') return openPlayer(C.api, { sport: S.sport, name: t.dataset.name, stat: S.k });
    if (c === 'share') { const u = new URL(location.href); u.search = ''; u.hash = `#/lab/compare?sport=${S.sport}&stat=${encodeURIComponent(S.k)}&p=${encodeURIComponent(S.players.map(p => p.name).join('|'))}`;
      navigator.clipboard?.writeText(u.toString()).then(() => A().notice('Compare link copied'), () => A().notice('Copy this link: ' + u)); return }
    if (w === 'retry') { slowGuard.slow.w = false; Wv.err = ''; loadWatch(true); return drawWatch() }
    if (w === 'remove') { const was = A().watch.remove(t.dataset.key); drawWatch(); return A().notice(`Stopped watching ${was?.name || ''}`, { label: 'Undo', run: () => { A().watch.restore(was); drawWatch() } }) }
    if (w === 'clear') { const was = A().watch.list(); was.forEach(x => A().watch.remove(x.key)); drawWatch(); Wv.el.querySelector('#ldWQ')?.focus({ preventScroll: true });
      return A().notice(`Removed all ${was.length} from your watchlist`, { label: 'Undo', run: () => { was.slice().reverse().forEach(x => A().watch.restore(x)); drawWatch() } }) }
    if (w === 'tell') { const it = A().watch.list().find(x => x.key === t.dataset.key); if (!it) return; const o = { sport: it.sport, player: it.name };
      if (t.dataset.on === '1') window.flAlerts?.watchPosts(o); else window.flAlerts?.unwatchPosts(o);
      drawWatch(); say(t.dataset.on === '1' ? `You’ll be told when ${it.name}’s first line posts.` : `Alert for ${it.name} turned off.`);
      return Wv.el.querySelector(`[data-ldw="tell"][data-key="${CSS.escape(it.key)}"]`)?.focus({ preventScroll: true }) }
    if (w === 'open') { const it = A().watch.list().find(x => x.key === t.dataset.key); if (it) openPlayer(Wv.api, { sport: it.sport, name: it.name, stat: it.k, line: it.line, side: it.side }); return }
    if (s === 'retry') { slowGuard.slow.s = false; loadSlip(true); return drawSlip() }
    if (s === 'side') { A().slip.side(t.dataset.key, t.dataset.side); return drawSlip() }
    if (s === 'useline') { const l = A().slip.list().find(x => A().slip.key(x) === t.dataset.key); if (l) { A().slip.remove(l.key || A().slip.key(l)); A().slip.toggle({ ...l, line: +t.dataset.line }) } return drawSlip() }
    if (s === 'remove') { const was = A().slip.remove(t.dataset.key); drawSlip(); return A().notice(`Removed ${was?.name || 'the leg'} from the slip`, { label: 'Undo', run: () => { A().slip.restore([...A().slip.list(), was]); drawSlip() } }) }
    if (s === 'clear') { const was = A().slip.clear(); drawSlip(); return A().notice(`Cleared ${was.length} ${was.length === 1 ? 'leg' : 'legs'}`, { label: 'Undo', run: () => { A().slip.restore(was); loadSlip(); drawSlip() } }) }
    if (s === 'image') { t.disabled = true; shareSlipImage(t).finally(() => { t.disabled = false }); return }
    if (s === 'copy') { const txt = ['Floodlight research slip (not a bet)', ...A().slip.list().map((l, i) => `${i + 1}. ${l.name}: ${l.text}`)].join('\n');
      navigator.clipboard?.writeText(txt).then(() => A().notice('Slip copied as text'), () => A().notice('Copying was blocked by the browser')); return }
  });
  document.addEventListener('change', ev => {
    const t = ev.target; if (!t.closest?.('.ld-page')) return;
    if (t.dataset.ldw === 'sort') { Wv.sort = t.value; try { localStorage.setItem('fl.labWatchSort', JSON.stringify(t.value)) } catch (e) { /* storage blocked: the sort lasts this visit */ } drawWatch(); return Wv.el.querySelector('#ldWSort')?.focus({ preventScroll: true }) }
    if (t.dataset.ldc === 'stat') { A().compare.set({ k: t.value }); C.lines = {}; C.oneLine = null; return drawCompare() }
    if (t.dataset.ldc === 'swap') { const S = A().compare.get(), from = t.dataset.name, to = t.value; if (!to || norm(to) === norm(from)) return;
      A().compare.set({ players: S.players.map(p => norm(p.name) === norm(from) ? { name: to, at: Date.now() } : p) }); delete C.lines[cmpKey(S.sport, from)]; loadCompare(); drawCompare(); say(`Swapped ${from} for ${to}.`);
      return C.el.querySelector(`[data-ldc="swap"][data-name="${CSS.escape(to)}"]`)?.focus({ preventScroll: true }) }
    if (t.dataset.ldc === 'oneline') { const v = parseFloat(t.value); C.oneLine = isFinite(v) && v >= 0 ? v : null; drawCompare(); return C.el.querySelector('#ldOneLine')?.focus({ preventScroll: true }) }
    if (t.dataset.ldline != null) { const S = A().compare.get(), v = t.value === '' ? null : +t.value; if (v == null || isNaN(v)) delete C.lines[cmpKey(S.sport, t.dataset.ldline)]; else C.lines[cmpKey(S.sport, t.dataset.ldline)] = v; return drawCompare() }
  });
  document.addEventListener('submit', ev => {
    const f = ev.target; if (!f.closest?.('.ld-page')) return;
    if (f.dataset.ldc === 'add') { ev.preventDefault(); const q = f.querySelector('#ldCmpQ'), name = q.value.trim(); if (!name) return q.focus();
      const S = A().compare.get(), sport = S.sport || 'nba', mk = namesIn(sport).find(p => norm(p.name) === norm(name));
      const r = A().compare.add(mk ? { ...mk, k: S.k || mk.k } : { sport, name, k: S.k }); if (r === 'full') A().notice('Compare holds 4 players. Remove one to add another.');
      q.value = ''; loadCompare(); drawCompare(); say(r === 'there' ? `${name} is already in Compare.` : `Added ${mk?.name || name}.`); C.el.querySelector('#ldCmpQ')?.focus(); return }
    if (f.dataset.ldw === 'add') { ev.preventDefault(); const q = f.querySelector('#ldWQ'), name = q.value.trim(), sport = labSport('nba').sport; if (!name) return q.focus();
      const mk = (Wv.mk || []).find(p => p.sport === sport && norm(p.name) === norm(name)) || (Wv.mk || []).find(p => norm(p.name) === norm(name));
      const it = mk ? { sport: mk.sport, name: mk.name, team: mk.team, teamName: mk.teamName, photo: mk.photo } : { sport, name };
      if (!A().watch.has(it, 'player')) A().watch.toggle(it, 'player'); q.value = ''; Wv.base.set(A().watch.key(it, 'player'), null); loadWatch(); drawWatch(); say(`Watching ${it.name}.`); Wv.el.querySelector('#ldWQ')?.focus() }
  });
  // anything kept changes elsewhere (a quick action, another tab's sign-in): the page on screen follows
  document.addEventListener('fl:labstash', ev => { const w = ev.detail?.what;
    if (w === 'compare' && C.el?.isConnected && C.el.offsetParent) { loadCompare(); drawCompare() }
    if (w === 'slip' && Sv.el?.isConnected && Sv.el.offsetParent) { loadSlip(); drawSlip() }
    if (w === 'watch' && Wv.el?.isConnected && Wv.el.offsetParent && !drawWatch.busy) { drawWatch.busy = true; drawWatch(); drawWatch.busy = false } });
  document.addEventListener('fl:markets', ev => { if (ev.detail?.reason === 'load') return;
    if (C.el?.offsetParent) { C.mk = (C.mk.length ? [...new Set(C.mk.map(p => p.sport))] : []).flatMap(openNow); drawCompare() }
    if (Sv.el?.offsetParent) { Sv.mk = [...new Set(A().slip.list().map(l => l.sport))].flatMap(openNow); drawSlip() } });
  document.addEventListener('fl:injuries', () => { if (Wv.el?.offsetParent && Wv.mk) drawWatch() });
  document.addEventListener('fl:labsport', ev => { const sp = ev.detail?.sport; if (sp && sp !== 'all' && SPORT[sp] && C.el?.isConnected && C.el.offsetParent) cmpSport(sp) });
  document.addEventListener('fl:alerts', () => { if (Wv.el?.offsetParent && Wv.mk && !drawWatch.busy) { drawWatch.busy = true; drawWatch(); drawWatch.busy = false } });

  /* ---------- the three pages, in the Lab's registry (or on their own until it exists) ---------- */
  const PAGES = {
    compare: { title: 'Compare', sub: 'Two players on one stat, side by side, on the same games.', render: compareRender, tile: { line: 'Players side by side on one stat', icon: 'compare' },
      count: () => { const n = A().compare.get().players.length; return { n, label: n === 1 ? 'player picked' : 'players picked' } } },
    watchlist: { title: 'Watchlist', sub: 'Players and lines you starred, and what changed since your last visit.', render: watchRender, tile: { line: 'What moved for the players you follow', icon: 'star' },
      count: ctx => { const ws = A().watch.list(), mk = ctx?.markets || openNow(); const n = ws.filter(w => mk.some(p => p.sport === w.sport && norm(p.name) === norm(w.name))).length; return ws.length ? { n, label: n === 1 ? 'with a line tonight' : 'with lines tonight' } : { n: 0, label: 'watched' } } },
    slip: { title: 'Slip Builder', sub: 'Research only: how your legs have done, alone and in shared games.', render: slipRender, tile: { line: 'Check legs together before you commit', icon: 'ticket' },
      count: () => { const n = A().slip.list().length; return { n, label: n === 1 ? 'leg' : 'legs' } } },
    glossary: { title: 'Glossary', sub: 'What each number in the Lab means, and how many games stand behind it.', render: glossRender, tile: { line: 'What L10, H2H, DvP and edge mean', icon: 'book' },
      count: () => { const n = Object.keys(A().TERMS).length; return { n, label: 'terms' } } },
  };
  const frame = (el, key, fb) => { el.innerHTML = `<div class="ld-page ld-p-${key}">${head(PAGES[key].title, PAGES[key].sub, key, fb)}<div class="ld-body"></div></div>`; return el.querySelector('.ld-page') };
  if (window.flLabSub?.add) {
    const reg = key => { const P = PAGES[key]; return { title: P.title, tile: P.tile, count: P.count, render(el, qs, api) { P.render(frame(el, key, false), qs, api, false) } } };
    // Round v4: the Watchlist opens on the Prop Board's view of the lines you watch (labboard.js); this page, with what
    // changed since your last visit and the saved boards, is that board's "Changes and boards" view (?view=finder)
    window.flLabFinder = Object.assign(window.flLabFinder || {}, { watchlist: reg('watchlist') });
    for (const key of Object.keys(PAGES)) if (!window.flLabSub.get?.(key)?.board) window.flLabSub.add(key, reg(key));
  } else {
    /* before the Lab's registry: the same pages as pages of their own. #/lab/compare first opens the Lab (pages.js and
       routes.js send it there); this takes over at once and keeps the address. */
    const NAME = { compare: 'labcompare', watchlist: 'labwatch', slip: 'labslip', glossary: 'labgloss' };
    for (const [key, P] of Object.entries(PAGES)) window.flPages?.add(NAME[key], { title: P.title, fresh: true,
      render(el) { el.classList.add('ld-host') }, onShow(el, arg) {
        if (window.flAccess && !window.flAccess.has('lab')) return window.flPages.show('noaccess', 'lab', { fromHash: true });
        const qs = String(location.hash.split('?')[1] || ''); P.render(frame(el, key, true), qs, null, true); document.title = P.title + ' · Floodlight' } });
    document.addEventListener('fl:page', ev => {
      const d = ev.detail || {}; if (d.name !== 'lab') return;
      const sub = String(d.arg || '').split('?')[0]; if (!NAME[sub]) return;
      const want = location.hash; window.flPages.show(NAME[sub], undefined, { fromHash: true });
      if (location.hash !== want) try { history.replaceState(history.state, '', location.pathname + location.search + want) } catch (e) { flCore.flLog('labdesk', e) }
    });
    // the address a page of our own shows: #/lab/compare, never #/labcompare
    document.addEventListener('fl:page', ev => { const n = ev.detail?.name, k = Object.keys(NAME).find(x => NAME[x] === n); if (k && !location.hash.startsWith('#/lab/' + k)) try { history.replaceState(history.state, '', location.pathname + location.search + '#/lab/' + k) } catch (e) { flCore.flLog('labdesk', e) } });
    if (/^#\/lab\/(compare|watchlist|slip|glossary)\b/.test(location.hash) && window.flPages?.current?.() === 'lab') { const sub = /^#\/lab\/(\w+)/.exec(location.hash)[1]; window.flPages.show(NAME[sub], undefined, { fromHash: true }) }
  }
  window.flLabDesk = { PAGES, joint, groups, readOf, sinceStar, GL_GROUPS, legWarn, sortWatch, viewWords, savedViews, slipRows, slipImage, starters, recentList, legEdgeOf, todayOf, slipSummary, suggestRows, slipOdds };
})();
