/* Floodlight · The Lab: the one research area.
   The page is a command bar, four tools, a workspace and saved boards. The workspace is the Lab itself (lab.html, the
   same page the Discord /lab command opens) for the sports it covers, and the older research engine (research.js)
   for everything else: tennis, college and minor leagues, two-player combos, the sportsbook prop board.
   Nothing here computes a number. It opens things, remembers them and passes the theme down. */
(() => {
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const { esc } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  const LAB_SPORTS = new Set(['nba', 'wnba', 'nfl', 'nhl', 'mlb', 'soccer', 'ufc', 'boxing']);
  const SPORT_NAME = { nba: 'NBA', wnba: 'WNBA', nfl: 'NFL', nhl: 'NHL', mlb: 'MLB', soccer: 'Soccer', ufc: 'UFC', boxing: 'Boxing', tennis: 'Tennis' };
  const TOOLS = [
    ['props', 'bars', 'Prop explorer', 'Every open, verified line, with filters and a research panel.'],
    ['compare', 'compare', 'Compare', 'Two players on one combined line.'],
    ['matchup', 'versus', 'Matchup', 'A team’s results, totals and the next game’s lines.'],
    ['trends', 'trend', 'Trends', 'The same games as a trend line, with the average.'],
  ];
  const L = { engine: null, tool: null, cur: null, ready: false, pending: null, loaded: false, board: null, saving: false, confirm: null,
    boards: store.get('fl.labBoards', []), recent: store.get('fl.labRecent', []), picks: null, denied: false };
  const frame = () => $('labFrame');
  /* ---------- Lab pages (docs/lab-spec.md, section 5): other files register a page at #/lab/<key> ----------
     window.flLabSub.add(key, { title, tile?, count?(ctx), render(el, qs, api), onLeave? }). A registered page opens full
     width with "Back to the Lab"; the Lab's own sections step aside. A registered key wins over an older tool of the
     same name. The hub's tile for it links straight to it. */
  const SUBS = new Map(), SUB = { key: null, qs: null };
  window.flLabSub = { add(k, d) { if (!k || !d?.render) return; SUBS.set(String(k), d); if (L.loaded) { drawHub(); drawNav() }
    // a page that registers after its own address was shown (plain files load one by one when dist/ is stale): open it now
    if (window.flPages?.current?.() !== 'lab' || SUB.key === String(k)) return;
    const at = /^#\/lab\/([^?/]+)(.*)$/.exec(location.hash), a = L.unk === String(k) ? L.unkArg || String(k) : at && decodeURIComponent(at[1]) === String(k) ? decodeURIComponent(at[1]) + at[2] : null;
    if (a == null) return;
    L.unk = null; L.unkArg = null; if ($('labUnk')) $('labUnk').hidden = true;
    setTimeout(() => { if (location.hash === '#/lab/' + a) window.flPages.show('lab', a, { fromHash: true, keepScroll: true }); else location.replace('#/lab/' + a) }, 0) }, has: k => SUBS.has(k), get: k => SUBS.get(k) || null, keys: () => [...SUBS.keys()], current: () => SUB.key };
  const subApi = key => ({ open: a => { L.addrReplace = true; window.flPages.show('lab'); open(a) }, markets: sp => window.flMarkets?.open ? window.flMarkets.open(sp) : [],
    address(qs) { if (SUB.key !== key || window.flPages?.current?.() !== 'lab') return; const h = `#/lab/${key}${qs ? '?' + qs : ''}`; SUB.qs = qs || ''; if (location.hash !== h) try { history.replaceState(history.state, '', location.pathname + location.search + h) } catch (e) { flLog('labpage', e) } },
    title(t) { document.title = `${t} · Floodlight` } });
  function setSub(key, qs) {
    const pg = $('pg-lab'), box = $('labSub'); if (!pg || !box) return;
    const was = SUB.key;
    if (was && was !== key) { try { SUBS.get(was)?.onLeave?.() } catch (e) { flLog('labpage', e) } }
    pg.classList.toggle('lab-sub-on', !!key); box.hidden = !key; SUB.key = key || null; drawNav(); setFocus();
    if (!key) { if (was) { box.innerHTML = ''; drawHub() } return }
    const d = SUBS.get(key);
    const fresh = was !== key || !$('labSubB');
    if (fresh || SUB.qs !== (qs || '')) {
      SUB.qs = qs || '';
      if (fresh) box.innerHTML = `<div class="lab-sub-b" id="labSubB"></div>`;
      try { d.render($('labSubB'), qs || '', subApi(key)) } catch (e) { flLog('labpage', e); $('labSubB').innerHTML = window.flKit?.state ? flKit.state({ kind: 'error', title: 'This part of the Lab did not open', body: 'Reload the page and try again.' }) : '' }
    }
    setTimeout(() => { if (SUB.key === key) document.title = `${d.title || 'The Lab'} · Floodlight` }, 0);   // after flPages.show has named the page
  }

  const can = f => { try { return window.flPlan?.can?.(f) ?? true } catch (e) { return true } };
  const track = (ev, o) => { try { window.flTrack?.(ev, o) } catch(e) { /* usage statistics must never break the page */ } };
  /* ---------- saved boards: archived ones step aside, the free plan keeps one board ---------- */
  const newId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);   // unique even for two boards made in the same millisecond
  const live = () => L.boards.filter(b => !b.archived);
  const roomForBoard = () => can('boards_unlimited') || live().length < 1;
  const LIMIT_TXT = 'The free plan keeps one board. Plus keeps as many as you like.';
  const limitSaid = other => { if (!L.limitHit) return other; L.limitHit = false; return `${esc(LIMIT_TXT)} <a href="#/pricing">See Plus</a>` };
  /* a saved line knows what it was saved at; these flags say when the market has moved on since */
  const num = n => (Math.round(n * 10) / 10).toString();
  function lineOf(v) {
    if (!v || v.line == null || !Number.isFinite(+v.line)) return null;
    const m = /^player:([^:]+):(.+):([^:]+)$/.exec(v.key || '');
    return { sport: v.sport || m?.[1], name: v.name || m?.[2] || v.label, k: v.k || m?.[3], line: +v.line, side: v.side || 'over', start: +v.start || null };
  }
  const ms = t => t == null || t === '' ? null : typeof t === 'number' ? t : new Date(t).getTime() || null;
  function flagOf(v, now = Date.now()) {
    const s = lineOf(v); if (!s) return null;
    if (s.start && s.start <= now) return { k: 'closed', t: 'This market is no longer available', d: 'Game started: the line closed when it began.' };
    // the verified feed decides: the same standing every page uses (markets.js), with its own message and reason
    const M = window.flMarkets, st = M?.standing ? M.standing({ mid: v.mid, sport: s.sport, name: s.name, k: s.k }, now) : null;
    if (st && !st.open && st.status !== 'awaiting_verification') return { k: ['started', 'expired'].includes(st.status) ? 'closed' : 'gone', t: 'This market is no longer available', d: [st.message, st.reason].filter(Boolean).join(': ') || 'No provider in the verified feed has this line open right now.' };
    const rows = st ? null : window.flPropX?.rows?.() || L.picks, cur = st ? st.market : rows?.find(p => p.sport === s.sport && p.name === s.name && p.k === s.k);
    if (!st && rows?.length && !cur) return { k: 'gone', t: 'This market is no longer available', d: 'No provider in the verified feed has this line open right now.' };
    if (cur && cur.line != null && +cur.line !== s.line) { const easier = s.side === 'under' ? +cur.line > s.line : +cur.line < s.line;
      return { k: 'moved', t: `Line moved from ${num(s.line)} to ${num(cur.line)}`, d: `The ${s.side} is now ${easier ? 'easier' : 'harder'} to hit.` } }
    const t0 = s.start || ms(cur?.start);
    if (t0 && t0 - now < 6 * 3600e3) return { k: 'soon', t: `Closes in ${window.flLabCore?.countdown ? window.flLabCore.countdown(t0 - now) : Math.round((t0 - now) / 6e4) + ' min'}`, d: 'Lines close when the game starts.' };
    return null;
  }
  /* what else changed since a line was saved: a new injury report entry, and how long until the game starts */
  function notesOf(v, now = Date.now()) {
    const s = lineOf(v); if (!s) return [];
    const out = [], I = window.flInjuries, f = flagOf(v, now);
    if (I?.PATH?.[s.sport]) { if (!I.ready(s.sport)) I.load(s.sport); else { const st = I.status(s.sport, s.name); if (st && st.lv !== 'active' && (!st.date || !v.at || st.date > v.at)) out.push({ k: 'inj', t: `New injury report: ${st.status || I.LEVEL_NAME?.[st.lv] || 'listed'}`, d: st.what ? `${st.what}.` : '' }) } }
    const M = window.flMarkets, cur = M?.standing ? M.standing({ mid: v.mid, sport: s.sport, name: s.name, k: s.k }, now).market : null, t0 = s.start || ms(cur?.start);
    if (t0 && t0 > now && f?.k !== 'soon' && !['closed', 'gone'].includes(f?.k)) out.push({ k: 'start', t: `Starts in ${window.flLabCore?.countdown ? window.flLabCore.countdown(t0 - now) : Math.round((t0 - now) / 36e5) + ' h'}`, d: '' });
    return out;
  }
  const notesHtml = v => notesOf(v).map(n => `<small class="bd-fl f-${n.k}"><b>${esc(n.t)}.</b>${n.d ? ` ${esc(n.d)}` : ''}</small>`).join('');
  function flagSum(b) {
    const n = { moved: 0, closed: 0, gone: 0, inj: 0 }; for (const v of b.items || []) { const f = flagOf(v); if (f && f.k in n) n[f.k]++; if (notesOf(v).some(x => x.k === 'inj')) n.inj++ }
    return [n.moved && `${n.moved} line${n.moved === 1 ? '' : 's'} moved`, (n.closed + n.gone) && `${n.closed + n.gone} no longer available`, n.inj && `${n.inj} new injury ${n.inj === 1 ? 'report' : 'reports'}`].filter(Boolean).join(', ');
  }
  const flagHtml = f => f ? `<small class="bd-fl f-${f.k}"><b>${esc(f.t)}.</b> ${esc(f.d)}</small>` : '';
  const initials = n => esc(String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
  const face = (src, name, cls = 'avx') => `<span class="${cls}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<span aria-hidden="true">${initials(name)}</span></span>`;
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago` };
  const fmt = v => Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const denied = () => root.classList.contains('fl-noresearch');

  /* ---------- the page ---------- */
  function render(el) {
    if (denied()) { el.innerHTML = `<header class="pg-head"><div><h1 class="pg-title">The Lab</h1></div></header><div class="card emp">${ic('lab', 30)}<b>The Lab is switched off for your account</b><p>Your admin chooses which services each member can use. Ask them to switch the Lab on for you.</p></div>`; return }
    const keep = SUB.key && $('labSubB') ? $('labSub') : null;   // an open Lab page keeps its own DOM (and its data) across a redraw
    el.innerHTML = `<nav class="lab-nav" id="labNav" aria-label="The Lab"></nav><p class="lab-unk" id="labUnk" role="status" hidden></p>
      <section class="lab-sub" id="labSub" aria-label="Lab page" hidden></section>
      ${window.flLabUI ? window.flLabUI.head({ eyebrow: 'The Lab', title: 'Overview', id: 'labPhT', sub: 'Tonight’s player lines, with the games behind every number.' }) : `<header class="pg-head"><div><h1 class="pg-title">The Lab</h1><p class="pg-sub">Tonight’s player lines, with the games behind every number.</p></div></header>`}
      <div class="lab-top" id="labGlance"></div>
      <section class="lab-how" id="labHow" aria-labelledby="labHowH" hidden></section>
      <section class="lab-bar lab-hero" aria-labelledby="labHeroH">
        <h2 class="lab-hero-h" id="labHeroH">Look up any player, team or prop on tonight’s board</h2>
        <div class="lab-ask" id="labBox">${ic('search', 22)}
          <input id="labAsk" type="search" role="combobox" aria-expanded="false" aria-haspopup="listbox" autocomplete="off" spellcheck="false" placeholder="Search a player, team, game or stat" aria-label="Search the Lab: a player, team, game or stat" aria-autocomplete="list" aria-controls="labHits">
          <kbd class="lab-kbd" aria-hidden="true">${mac ? '⌘K' : 'Ctrl K'}</kbd></div>
        <div class="lab-hits" id="labHits" role="listbox" aria-label="Search results" hidden></div>
      </section>
      <section class="lab-hub" id="labHub" aria-label="Lab tools"></section>
      <section class="lab-ws" id="labWs" aria-label="Workspace" hidden>
        <button type="button" class="bt ghost lab-back" id="labBack" data-lab="tolab" hidden>${ic('left', 18)}Back to the Lab</button>
        <div class="lab-ws-h"><div class="lab-ws-t"><span class="lb" id="labWsK">Workspace</span><h2 id="labWsT" tabindex="-1"></h2></div>
          <div class="lab-ws-a" id="labWsA"></div></div>
        <div class="lab-views" id="labViews" hidden></div>
        <div class="lab-save" id="labSave" hidden></div>
        <div class="lab-frame" id="labFrameBox" hidden>${sklHtml('')}
          <iframe id="labFrame" title="The Lab workspace" scrolling="no" loading="eager" allow="fullscreen; clipboard-write" allowfullscreen></iframe></div>
        <div class="lab-classic" id="labClassic" hidden></div>
        <div class="lab-toolws" id="labTool" hidden></div>
      </section>
      <section class="lab-start" id="labStart" aria-label="Start here"></section>
      <section class="lab-boards" id="labBoards" aria-label="Saved boards"></section>
      <details class="card lab-more"><summary><span class="lab-more-t"><b>More tools</b><span class="lb">Tennis, college and minor leagues, two-player combos, team props</span></span></summary>
        <div class="cx-row">${[['tennis', 'Tennis players'], ['combo', 'Combo of two players'], ['teamprops', 'Team props for today'], ['browse', 'Browse teams by league'], ['classic', 'College and minor leagues']].map(([k, l]) => `<button type="button" class="cx" data-labmore="${k}">${l}</button>`).join('')}</div></details>
      <p class="lb lab-note">Hit rates describe the past, not the next game. Bet only what you can afford to lose.<span class="lab-how-again" id="labHowAgain" hidden> <button type="button" class="lk" data-labhow="show">How to use the Lab</button></span></p>`;
    L.loaded = true; L.ready = false; L.engine = null; setFocus();
    const back = $('labBack'); if (back) back.hidden = !solo();
    window.flLabHub?.how?.($('labHow'), $('labHowAgain'));
    bindAsk(); drawNav(); drawHub(); drawStart(); drawBoards(); loadPicks();
    // drawn again (a sign-in, say): the open Lab page stays open, as it was
    if (SUB.key && keep) { $('labSub').replaceWith(keep); $('pg-lab')?.classList.add('lab-sub-on'); drawNav() }
    else if (SUB.key) { const k = SUB.key, q = SUB.qs; SUB.key = null; setSub(k, q) }
  }
  /* the workspace's first frame (premium brief 14.3): the known identity at once, then shapes the size of the real
     header, stat tabs, controls, sample tabs, chart and sidebar. No numbers, no anonymous blocks. */
  function sklHtml(name) {
    return `<div class="lab-skl lws-sk" id="labSkl" role="status"><p class="sr-only" id="labSklT">${name ? `Opening ${esc(name)}` : 'Opening the workspace'}</p>
      <div class="lws-sk-head" aria-hidden="true"><span class="skl lws-sk-face"></span><span class="lws-sk-id"><span class="skl lws-sk-line"></span>${name ? `<b class="lws-sk-name">${esc(name)}</b>` : '<span class="skl lws-sk-nm"></span>'}<span class="skl lws-sk-line lws-sk-line2"></span></span></div>
      <div class="lws-sk-tabs" aria-hidden="true">${'<span class="skl"></span>'.repeat(9)}</div>
      <div class="lws-sk-body" aria-hidden="true"><div class="lws-sk-main"><span class="skl lws-sk-ctl"></span><div class="lws-sk-hits">${'<span class="skl"></span>'.repeat(6)}</div><span class="skl lws-sk-chart"></span></div><span class="skl lws-sk-side"></span></div></div>`;
  }
  /* the Lab's own navigation, on every Lab page: real links, so each can be shared, bookmarked and opened in a new tab */
  const NAV = [['', 'Overview'], ['explorer', 'Prop Board'], ['trends', 'Trends'], ['compare', 'Compare'], ['matchups', 'Matchups'], ['streaks', 'Streaks'], ['splits', 'Splits', true], ['watchlist', 'Watchlist'], ['slip', 'Slip builder'], ['glossary', 'Glossary']];   // the prototype's order (v4)
  const KNOWN = new Set(['', 'props', 'explorer', 'compare', 'matchup', 'trends', 'matchups', 'streaks', 'watchlist', 'slip', 'glossary']);
  function drawNav() {
    const nav = $('labNav'); if (!nav) return;
    const on = SUB.key || (L.tool === 'compare' ? 'compare' : L.tool === 'trends' ? 'trends' : L.tool === 'matchup' ? 'matchups' : '');
    nav.innerHTML = `<ul>${NAV.filter(([k, , opt]) => !opt || SUBS.has(k)).map(([k, l]) => `<li><a href="#/lab${k ? '/' + k : ''}" data-labnav="${k}"${k === on ? ' aria-current="page"' : ''}>${l}</a></li>`).join('')}</ul>`;
    // narrow screens: the strip scrolls; fades say where more tabs wait, and the open tab is brought into view
    const ul = nav.firstElementChild, edges = () => { navEdges(nav, ul) };
    let raf = 0; ul.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; edges() }) }, { passive: true });
    // the strip can narrow after it is drawn (the phone's More button, shell.js labMore, comes in beside it): the fades follow its size
    // and so do its tabs, which widen when the web font arrives after the first draw
    // the open tab is brought into view again while the strip settles (narrower, wider tabs), until the reader moves it
    let held = false; for (const ev of ['pointerdown', 'wheel', 'keydown']) ul.addEventListener(ev, () => { held = true }, { passive: true, once: true });
    const center = () => { const a = ul.querySelector('[aria-current="page"]'); if (!a || held || ul.scrollWidth <= ul.clientWidth) return; const ar = a.getBoundingClientRect(), ur = ul.getBoundingClientRect();
      if (ar.left >= ur.left - 1 && ar.right <= ur.right + 1 && ul.scrollLeft > 0) return; ul.scrollTo({ left: Math.max(0, ul.scrollLeft + ar.left - ur.left - (ul.clientWidth - ar.width) / 2), behavior: 'instant' }) };
    const again = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; center(); edges() }) };
    if (window.ResizeObserver) { const ro = new ResizeObserver(again); ro.observe(ul); for (const li of ul.children) ro.observe(li) }
    document.fonts?.ready.then(again);
    requestAnimationFrame(() => { center(); edges() });
  }
  addEventListener('resize', () => { const nav = $('labNav'), ul = nav?.firstElementChild; if (ul) navEdges(nav, ul) });
  /* The fades (more-l / more-r) and, on a phone, no tab cut in half (Erez, Dec 9: "W..." at 390): a tab that the strip's
     edge or its fade would cut is see-through (data-cut, mobile.css) until it is scrolled into view, so the strip shows
     whole words, the fade and the More button. It stays focusable: Tab scrolls it in and it shows again. */
  function navEdges(nav, ul) {
    const l = ul.scrollLeft > 2, r = ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 2; nav.classList.toggle('more-l', l); nav.classList.toggle('more-r', r);
    const phone = innerWidth <= 820, b = ul.getBoundingClientRect(), lo = b.left + (l ? 18 : 0) - 1, hi = b.right - (r ? 18 : 0) + 1;
    for (const a of ul.querySelectorAll('a')) { const x = phone && a.getBoundingClientRect(); a.toggleAttribute('data-cut', !!x && (x.left < lo || x.right > hi)) }
  }
  // the hub is drawn only while it shows: its tile counts can ask other pages for data (a sport's research pool, say).
  // Trend of the day lives on Lab Trends (labtrends.js); the overview no longer repeats it (premium v3, R1).
  function drawHub() {
    if (!window.flLabHub || SUB.key) return; window.flLabHub.draw($('labHub'), L.picks, { at: L.at });
  }
  document.addEventListener('fl:labsport', () => { if (L.loaded && window.flPages.current() === 'lab') { drawHub(); drawStart() } });

  /* ---------- tonight's players: the example chips and the starters ---------- */
  function loadPicks() {
    if (!window.flEdge || L.loadingPicks) return; L.loadingPicks = true;
    const games = window.flHub?.games?.() || [];
    const today = [...new Set(games.filter(g => ['nba', 'nfl', 'nhl', 'mlb'].includes(String(g.lg)) || g.sport === 'soccer').sort((a, b) => b.weight - a.weight).map(g => g.sport === 'soccer' ? 'soccer' : g.lg))].slice(0, 3);
    // the same verified feed as Prop Explorer and Predictions, so "hottest" can't disagree with them
    (window.flMarkets?.list ? window.flMarkets.list({}).then(r => { window.flLabHub?.keep?.(r.markets || []); return { picks: r.markets || [], denied: !!r.denied, by: r.by || {}, at: r.at || Date.now() } }) : window.flEdge.props(today.length ? today : ['nba', 'nfl'])).then(r => { L.picks = r.picks || []; L.denied = r.denied; L.by = r.by || null; L.at = r.at || Date.now() }).catch(() => { L.picks = [] }).finally(() => { L.loadingPicks = false; drawCast(); drawHub(); drawStart(); drawBoards(); quietRedraw() });
  }
  // the hot list: the verified feed decides who is hot (one rule for Home, the Lab and Prop Explorer)
  const hotList = n => window.flMarkets?.hot ? window.flMarkets.hot(n) : window.flEdge.hot(L.picks, n);
  /* tonight's three hottest players, as a picture behind the bar. Decoration only: pages.css decides whether it shows (Stadium Gold does) */
  function drawCast() {
    const box = $('labCast'); if (!box) return;
    const faces = [...new Set((L.picks ? hotList(8) : []).map(p => p.photo).filter(Boolean))].slice(0, 3), key = faces.join('|');
    if (box.dataset.k === key) return; box.dataset.k = key;
    box.innerHTML = faces.map(src => `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`).join('');
  }
  function drawStart() {
    const box = $('labStart'); if (!box) return;
    if (L.engine && L.engine !== 'compare') { box.hidden = true; return } box.hidden = false;
    const cmp = L.engine === 'compare';
    // the hottest from the live feed, or at once from the last-known lines (marked with their time) while it answers
    if (!cmp && window.flLabHub && (L.picks || window.flLabHub.cached())) return window.flLabHub.hottest(box, L.picks, { denied: L.denied });
    // in Compare, any player with a line today can be dragged in, so the list isn't limited to the hot ones
    const hot = L.picks ? (cmp ? window.flEdge.players(L.picks).sort((a, b) => Math.abs(b.heat - 50) - Math.abs(a.heat - 50)).slice(0, 9) : hotList(6)) : null;
    box.innerHTML = `<div class="sec-h"><h2>${cmp ? 'Add a player to Compare' : 'Start with tonight’s hottest'}</h2>${hot?.length ? `<span class="lb">${cmp ? 'Drag a card onto a slot, or select it to fill the next empty one' : 'Players with a line posted today'}</span>` : ''}</div>` +
      (hot == null ? (window.flSkel?.within('lab:start', drawStart) ? `<div class="g3" role="status"><span class="sr-only">Reading today’s player lines</span>${'<div class="skl lab-card-skl" aria-hidden="true"></div>'.repeat(6)}</div>`
          // the lines haven't answered (not "none today"): say so, with Try again, never an empty day that isn't one
          : `<div class="card emp" role="status">${ic('lab', 28)}<b>Today’s lines are taking longer than expected</b><p>The source may be busy. You can still search any player above, or open Prop Explorer.</p><div class="cx-row"><button type="button" class="bt" data-labretry>Try again</button><button type="button" class="bt ghost" data-labtool="props">Open Prop Explorer</button></div></div>`)
        : hot.length ? `<div class="g3">${hot.map(p => `<button type="button" class="card hit lab-starter" data-labopen="${esc(JSON.stringify(window.flEdge.labArgs(p)))}" draggable="true" data-cmpdrag="${esc(JSON.stringify({ sport: p.sport, name: p.name, stat: p.k }))}">${face(p.photo, p.name, 'avx av-lg')}<span class="rw-t"><b>${esc(p.name)}</b><small>${[p.fid || p.team ? (window.flPlayers ? window.flPlayers.span(p.fid, p.teamName || p.team) : esc(p.teamName || p.team || '')) : '', esc(SPORT_NAME[p.sport] || '')].filter(Boolean).join(' · ')}</small><small>${esc(p.text)}</small></span>${window.flHeat.badge(p.heat)}</button>`).join('')}</div>`
        : `<div class="card emp">${ic('lab', 28)}<b>${L.denied ? 'The Lab is switched off for your account' : 'No open line reads hot right now'}</b><p>${L.denied ? 'Ask your admin to switch it on.' : `A line is hot when the player cleared it 7 of the last 10 and 3 of the last 5 times, with 8 or more games. ${L.picks.length ? `None of the ${L.picks.length} open lines meets that yet. Prop Explorer lists them all with the same hit rates and a Hot filter.` : 'No player lines are open yet.'}`}</p>${!L.denied && L.picks.length ? '<button type="button" class="bt" data-labtool="props">Open Prop Explorer</button>' : ''}</div>`);
  }

  /* ---------- the command bar: the site's one search engine (search.js flSearch.bind, adopted by labhub.js too) ---------- */
  function bindAsk() {
    const inp = $('labAsk'), list = $('labHits'); if (!inp || !list) return null;
    return inp._gs || (window.flSearch?.bind ? window.flSearch.bind(inp, list, { pre: 'lbs' }) : null);
  }

  /* ---------- opening things ---------- */
  function remember(label, args) {
    L.recent = [{ label, args, at: Date.now() }, ...L.recent.filter(r => r.label !== label)].slice(0, 8); store.set('fl.labRecent', L.recent);
  }
  function show() { if (window.flPages.current() !== 'lab') window.flPages.show('lab'); return !!$('labWs') }
  function setEngine(e) {
    L.engine = e; const ws = $('labWs'); if (!ws) return;
    ws.hidden = !e; $('labFrameBox').hidden = e !== 'lab'; $('labClassic').hidden = e !== 'classic'; $('labTool').hidden = !['compare', 'trends', 'props'].includes(e);
    if (e !== 'classic') { try { typeof closeResearch === 'function' && S.rs.open && closeResearch() } catch (x) { flLog('labpage', x) } }
    setFocus(); drawStart(); drawHead();
  }
  /* A player, team or other-sports page open in the workspace is a focused research view (premium brief 7.1): the Lab's
     overview (welcome, tools, trending players, starters, boards) steps aside, so whatever opened the player (Home,
     search, the Prop Board, Match Centre, a saved board) lands on the research itself, at the top of the page. The
     Lab's own navigation stays above it; its Overview tab, or Back, returns to the overview. */
  const focused = () => !!$('pg-lab')?.classList.contains('lab-focus');
  function setFocus() {
    const pg = $('pg-lab'); if (!pg) return;
    const on = (L.engine === 'lab' || L.engine === 'classic') && !SUB.key;
    pg.classList.toggle('lab-focus', on);
  }
  function closeWs() { closeFilters(null, true); L.board = null; L.cur = null; L.saving = false; tool(null); setEngine(null); leaveAddr() }
  /* ---------- the player page's address (fix round F1, QA P1-2) ----------
     A player or team open in the workspace has its own address, so a reload, a shared link and Back/Forward all work:
       #/lab/player/nba/Desmond-Bane?stat=reb&side=under&line=4.5&r=l20&venue=home&opp=Detroit+Pistons
     The name keeps its spelling: a space is "-", a hyphen in the name is "--" (Shai-Gilgeous--Alexander). stat is always
     there; line only when it was moved off the posted line; side only for Under; r (the sample) only when it isn't L10;
     the filters only when on. Opening a player pushes one history entry (the address that opened it, Home or the
     overview, is one Back away); a change of stat, line, side, sample or filter replaces it. (#/player/<league>/<id> is
     the full profile page, keyed by a provider id the Lab doesn't have, so the Lab's research keeps its own address.) */
  const AKEYS = [['venue', 'venue'], ['season', 'season'], ['minMin', 'min'], ['maxMin', 'max'], ['rest', 'rest'], ['res', 'res'], ['comp', 'comp'], ['opp', 'opp']];
  const slugName = n => String(n || '').trim().replace(/-/g, '--').replace(/\s+/g, '-');
  const unslug = s => s.split('--').map(x => x.replace(/-/g, ' ')).join('-');
  const nrm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function addrOf(d) {
    if (!d || !d.name || !LAB_SPORTS.has(d.sport) || (d.view !== 'player' && d.view !== 'team')) return '';
    const q = new URLSearchParams();
    if (d.view === 'player' && d.k) q.set('stat', d.k);
    if (d.view === 'player' && !d.yes && d.lineMoved && d.line != null) q.set('line', d.line);
    if (d.side === 'under') q.set('side', 'under');
    if (d.range && d.range !== 'l10') q.set('r', d.range);
    for (const [k, a] of AKEYS) { const v = d.filters?.[k]; if (v != null && v !== '' && v !== 'all' && v !== 0) q.set(a, v) }
    const qs = q.toString();
    return `#/lab/${d.view}/${d.sport}/${encodeURIComponent(slugName(d.name)).replace(/%27/g, "'")}${qs ? '?' + qs : ''}`;
  }
  // read from location.hash itself (pages.js hands onShow a decoded copy, which would turn a %26 in a name into "&")
  function parseAddr(h) {
    const m = /^#\/lab\/(player|team)\/([a-z]+)\/([^?]+)(?:\?(.*))?$/.exec(h || ''); if (!m || !LAB_SPORTS.has(m[2])) return null;
    let name = ''; try { name = unslug(decodeURIComponent(m[3])).trim() } catch (e) { return null } if (!name) return null;
    const q = new URLSearchParams(m[4] || ''), f = {};
    for (const [k, a] of AKEYS) { const v = q.get(a); if (v) f[k] = k === 'minMin' || k === 'maxMin' ? +v || 0 : v }
    const line = q.get('line');
    return { kind: m[1], sport: m[2], name, stat: q.get('stat') || '', line: line != null && line !== '' && isFinite(+line) ? +line : undefined, side: q.get('side') === 'under' ? 'under' : undefined,
      range: q.get('r') || undefined, filters: f };
  }
  const isAddr = h => /^#\/lab\/(player|team)\//.test(h || '');
  const samePlayer = (a, b) => !!a && !!b && a.sport === b.sport && nrm(a.name) === nrm(b.name);
  // the frame drew a player or team: write its address (push for a new one, replace for the same one)
  function syncAddr(d) {
    if (window.flPages?.current?.() !== 'lab' || SUB.key || L.engine !== 'lab') return;
    const want = addrOf(d); if (!want) return;
    document.title = `${d.name}${d.view === 'player' && d.label ? ' · ' + d.label : ''} · Floodlight`;
    if (location.hash === want) { L.addrReplace = false; return }
    const was = parseAddr(location.hash), same = was && was.kind === d.view && samePlayer(was, d);
    const url = location.pathname + location.search + want;
    try { if (same || L.addrReplace) history.replaceState(history.state, '', url); else history.pushState({ flPage: 'lab' }, '', url) } catch (e) { flLog('labpage', e) }
    L.addrReplace = false;
  }
  // the workspace closed (Back to the overview, the overview tab, Close): the address is the overview's again
  function leaveAddr() {
    if (!isAddr(location.hash) || window.flPages?.current?.() !== 'lab') return;
    try { history.pushState({ flPage: 'lab' }, '', location.pathname + location.search + '#/lab') } catch (e) { flLog('labpage', e) }
    document.title = 'The Lab · Floodlight';
  }
  // an address names a player: open them (the frame asks for the stat, line, side, sample and filters it names)
  function openAddr(a) {
    const c = L.cur;
    if (L.engine === 'lab' && c && c.view === a.kind && samePlayer(c, a) && (a.kind === 'team' || !a.stat || c.k === a.stat)) { setFocus(); setTimeout(() => { if (L.cur === c) document.title = `${c.name}${c.view === 'player' && c.label ? ' · ' + c.label : ''} · Floodlight` }, 0); return }
    L.addrReplace = true;
    openLab({ sport: a.sport, name: a.name, kind: a.kind, stat: a.stat, line: a.line, side: a.side, ...(a.range ? { range: a.range } : {}), ...(Object.keys(a.filters).length ? { filters: a.filters } : {}) });
  }
  /* The four tools are tabs: one workspace below them, and only one tool in it at a time. With a player or team open
     from search, no tab is selected and the workspace is a plain region named "Workspace". Arrow keys move between tabs. */
  function tool(k) {
    L.tool = k; drawNav(); const tabs = [...document.querySelectorAll('.lab-tool')], ws = $('labWs');
    tabs.forEach((b, i) => { const on = b.dataset.labtool === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on || (!k && i === 0) ? 0 : -1 });
    if (!ws) return;
    if (k && tabs.some(b => b.dataset.labtool === k)) { ws.setAttribute('role', 'tabpanel'); ws.setAttribute('aria-labelledby', 'labTab-' + k); ws.removeAttribute('aria-label') }
    else { ws.removeAttribute('role'); ws.removeAttribute('aria-labelledby'); ws.setAttribute('aria-label', 'Workspace') }
  }
  document.addEventListener('keydown', ev => {
    const b = ev.target.closest?.('.lab-tool[role="tab"]'); if (!b) return;
    const tabs = [...document.querySelectorAll('.lab-tool[role="tab"]')], i = tabs.indexOf(b);
    const j = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? (i + 1) % tabs.length : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? (i - 1 + tabs.length) % tabs.length : ev.key === 'Home' ? 0 : ev.key === 'End' ? tabs.length - 1 : -1;
    if (j < 0) return; ev.preventDefault(); tabs[j].focus(); L.kbTab = true; runTool(tabs[j].dataset.labtool);
    setTimeout(() => { L.kbTab = false; if (document.activeElement !== tabs[j]) tabs[j].focus({ preventScroll: true }) }, 150);   // the tab keeps focus; the tool opened below it
  });
  /* o: { sport, name | player, team (true for a team), stat, line, side, tab, mode, range ('l5'…'l20', 'season', 'h2h', 'all'),
     filters ({ venue, season, minMin, maxMin, rest, res, comp, opp }) } and, for the older engine, { classic, id, lg, tnId, ... };
     o.q alone types a search into the Lab's box (flSearch) */
  function open(o = {}) {
    if (denied()) { window.flPages.show('lab'); return }
    // the page that opened the player (Home, search, a board) is one Back away: the overview entry that show() writes on
    // the way in is replaced by the player's address rather than left between them
    const fromOut = window.flPages.current() !== 'lab' || (location.hash === '#/lab' && performance.now() - (L.shownAt || -1e9) < 800);
    if (!show()) return;
    if (fromOut && (o.name || o.player)) L.addrReplace = true;
    if (o.q != null && !o.name && !o.player) { const a = $('labAsk'), gs = bindAsk(); if (!a) return; a.focus(); if (o.q && gs) gs.run(o.q); else a.value = o.q || ''; return }
    if (o.tool) return runTool(o.tool, o);
    const name = o.name || o.player || '', sport = o.sport || (name ? store.get('lab.sport', 'nba') : '');
    if (name && o.kind !== 'team') track('player_open', { sport, player: name });
    if (!name && !o.tab && !o.id && !o.fmId && !o.tnId && !o.fsId && !o.fsTeam && !o.classic) return;   // just the page
    const useLab = !o.classic && LAB_SPORTS.has(sport) && (name || !(o.id || o.fmId));
    if (useLab) return openLab({ sport, name, kind: o.team === true || o.kind === 'team' ? 'team' : 'player', stat: o.stat || '', line: o.line, side: o.side, tab: o.tab, mode: o.mode,
      ...(o.range ? { range: String(o.range) } : {}), ...(o.filters && typeof o.filters === 'object' ? { filters: o.filters } : {}) });
    openClassic({ ...o, sport: sport || o.sport, name });
  }
  function openLab(m, keepBoard) {
    if (m.tab === 'board') return openTools('props', { sport: m.sport, stat: m.stat });   // the prop board is Prop Explorer, on the verified feed
    if (!keepBoard) { L.board = null }
    setEngine('lab'); tool(m.tab === 'board' ? 'props' : m.kind === 'team' ? 'matchup' : m.mode === 'trend' ? 'trends' : null);
    const f = frame(); L.cur = null; drawHead(m.name || (m.tab === 'board' ? 'Prop explorer' : ''));
    if (L.ready && f.contentWindow) f.contentWindow.postMessage({ flLab: m }, location.origin);
    else { L.pending = null; $('labSkl').outerHTML = sklHtml(m.name || ''); $('labSkl').hidden = false;
      const q = new URLSearchParams({ embed: 'page', theme: root.dataset.theme || 'night-match' });
      if (m.sport) q.set('sport', m.sport); if (m.name) q.set(m.kind === 'team' ? 'team' : 'player', m.name); if (m.stat) q.set('stat', m.stat);
      if (m.line != null && m.line !== '' && !isNaN(m.line)) q.set('line', m.line); if (m.side) q.set('side', m.side); if (m.tab) q.set('tab', m.tab); if (m.mode) q.set('mode', m.mode);
      if (m.range) q.set('range', m.range); if (m.filters && Object.keys(m.filters).length) q.set('filters', JSON.stringify(m.filters));   // the sample and filters a reopened view had (recent.js)
      f.src = '/lab?' + q; armSkl(m.name || '') }
    focusWs();
  }
  /* the workspace's skeleton waits 8 seconds at most: then it says the lookup is slow and offers Try again, which reloads
     the workspace. A frame that answers later still replaces the message. */
  function armSkl(name) {
    clearTimeout(L.sklT); $('labSlow')?.remove();
    L.sklT = setTimeout(() => {
      const sk = $('labSkl'), box = $('labFrameBox'); if (!sk || sk.hidden || !box || box.hidden) return;
      const el = document.createElement('div'); el.id = 'labSlow'; el.className = 'lab-slow lws-slow';
      // premium brief 14.5: a short line where the research will be, never a page-sized message
      sk.hidden = false; sk.classList.add('is-slow');
      el.innerHTML = `<p role="status"><b>${name ? 'Game history is still loading.' : 'The workspace is still loading.'}</b> <span>The data source hasn’t answered yet.</span></p><button type="button" class="bt ghost sm" data-labframe="retry">Try again</button>`;
      box.prepend(el); L.slowName = name;
    }, 8000);
  }
  document.addEventListener('click', ev => { if (!ev.target.closest?.('[data-labframe="retry"]')) return; const f = frame(); if (!f) return;
    $('labSlow')?.remove(); $('labSkl').hidden = false; $('labSkl').classList.remove('is-slow'); L.ready = false; const u = f.src; f.src = 'about:blank'; f.src = u; armSkl(L.slowName || ''); $('labSkl')?.focus?.() });
  function openClassic(o) {
    L.board = null; setEngine('classic'); tool(o.compare ? 'compare' : null);
    const host = $('labClassic');
    try { const el = rsEl(); if (el.parentElement !== host) host.appendChild(el); el.classList.add('rs-inpage'); openResearch({ ...o, _in: true, classic: true }) } catch (e) { host.innerHTML = `<div class="card emp"><b>That tool did not open</b><p>Reload the page and try again.</p></div>` }
    L.hint = o.compare ? (o.name ? 'Compare · search the second player' : 'Compare · search the first player, then choose Combo') : '';
    drawHead(o.compare ? (o.name ? `${o.name} and another player` : 'Compare two players') : o.name || (o.tab === 'team' ? 'Team props' : o.sport === 'tennis' ? 'Tennis' : 'Other sports and leagues'));
    focusWs();
  }
  function focusWs() { const ws = $('labWs'); if (!ws || L.kbTab) return; if (solo() || focused()) return setTimeout(() => { scrollTo({ top: 0 }); $('labWsT')?.focus({ preventScroll: true }) }, 60); setTimeout(() => { ws.scrollIntoView({ behavior: root.dataset.motion === 'reduce' ? 'auto' : 'smooth', block: 'start' }); $('labWsT')?.focus({ preventScroll: true }) }, 60) }
  function runTool(k, o = {}) {
    const c = L.cur, sport = c?.sport || store.get('lab.sport', 'nba');
    if (k === 'props') return openTools('props', { sport: o.sport || (c?.sport && L.engine === 'lab' ? c.sport : ''), filters: o.filters, sort: o.sort, board: o.board, stat: o.stat });
    if (k === 'trends') return c?.view === 'player' && L.engine === 'lab' ? openLab({ sport: c.sport, name: c.name, kind: 'player', stat: c.k, line: c.line, side: c.side, mode: 'trend' }, true) : openTools('trends', {});
    if (k === 'matchup') { const g = (window.flHub?.games?.() || []).filter(g => g.state !== 'post' && (['nba', 'nfl', 'nhl', 'mlb'].includes(String(g.lg)) || g.sport === 'soccer')).sort((a, b) => (b.state === 'in') - (a.state === 'in') || b.weight - a.weight)[0];
      return c?.view === 'team' ? openLab({ sport: c.sport, name: c.name, kind: 'team' }, true) : g ? openLab({ sport: g.sport === 'soccer' ? 'soccer' : g.lg, name: g.a.full || g.a.name, kind: 'team' }) : openLab({ sport, tab: 'team' }) }
    if (k === 'compare') return c?.view === 'player' && L.engine === 'lab' ? openTools('compare', { sport: c.sport, name: c.name, stat: c.k }) : openTools('compare', {});
  }
  /* the Prop Board's address for an older way in: a saved Prop Board view (o.board, its own address), a Prop explorer view
     saved before the board replaced it (its filters and sort, translated where the board has the same idea), or a sport
     and a stat from search */
  function boardQs(o) {
    const BC = window.flBoardCore; if (o.board) return '?' + String(o.board).replace(/^\?/, '');
    const f = o.filters || {}, side = f.side === 'over' || f.side === 'under' ? f.side : 'all';
    const sort = { soon: ['start', 'asc'], hit: ['l10', 'desc'], edge: ['lean', 'desc'] }[o.sort] || null;
    const want = { sport: o.sport || (f.sport && f.sport !== 'all' ? f.sport : 'all'), stat: o.stat || f.stat || 'all', side, ...(sort ? { sort: sort[0], dir: sort[1] } : {}) };
    if (!BC) return want.sport !== 'all' ? '?sport=' + encodeURIComponent(want.sport) : '';
    const q = BC.encode({ ...BC.DEFAULTS, ...want }); return q ? '?' + q : '';
  }
  // Compare and Trends: their own tools in the workspace (labtools.js)
  function openTools(k, o) {
    if (k === 'props' && SUBS.has('explorer')) { location.hash = '#/lab/explorer' + boardQs(o || {}); return }
    // from a Lab page (the Prop Board's research panel, say): the tool opens in the Lab's workspace, so leave the page,
    // with a history entry so Back returns to it
    if (SUB.key) { setSub(null); try { history.pushState(history.state, '', location.pathname + location.search + '#/lab') } catch (e) { flLog('labpage', e) } }
    L.board = null; L.cur = null; L.saving = false; setEngine(k); tool(k);
    const host = $('labTool'), api = { openPlayer: a => openLab({ kind: 'player', ...a, name: a.name || a.player }) };
    drawHead(k === 'props' ? 'Prop explorer' : k === 'compare' ? (o.who === 'one' && o.a ? `Compare: ${o.a}` : o.name ? `${o.name} and another player` : 'Compare') : 'Trends on today’s lines');
    const lib = k === 'props' ? window.flPropX && { props: window.flPropX.mount } : window.flLabTools;
    if (!lib) host.innerHTML = `<div class="card emp"><b>That tool did not load</b><p>Reload the page and try again.</p></div>`;
    else lib[k](host, o, api);
    if (k === 'trends' || k === 'props' || o.name) focusWs(); else { const ws = $('labWs'); setTimeout(() => ws?.scrollIntoView({ behavior: root.dataset.motion === 'reduce' ? 'auto' : 'smooth', block: 'start' }), 60) }
  }
  function more(k) {
    if (k === 'tennis') return openClassic({ sport: 'tennis', tab: 'player' });
    if (k === 'combo') return openTools('compare', {});
    if (k === 'book') return openTools('props', {});   // the old sportsbook prop board is Prop Explorer, on the verified feed
    if (k === 'teamprops') return openClassic({ tab: 'team' });
    if (k === 'browse') { openClassic({ tab: 'player' }); try { S.rs.browse = { ...(S.rs.browse || {}), open: true, sport: S.rs.sport }; document.querySelector('#rs [data-rs="browse"]')?.click() } catch (e) { flLog('labpage', e) } return }
    openClassic({ tab: 'player' });
  }

  /* ---------- the workspace heading, saving, boards ---------- */
  const viewLabel = v => v.kind ? v.label : v.view === 'board' ? `${SPORT_NAME[v.sport] || ''} prop explorer` : v.view === 'team' ? `${v.name}${v.label ? ' · ' + v.label : ''}` : `${v.name} · ${v.yes ? v.label : `${v.side === 'under' ? 'Under' : 'Over'} ${fmt(v.line)} ${String(v.label || '').toLowerCase()}`}`;
  const viewKey = v => v.kind ? v.key : [v.view, v.sport, v.name || '', v.k || '', v.line ?? '', v.side || ''].join('|');
  // what a saved thing is, in a word, and the second line under it
  const KIND_WORD = { player: 'player', team: 'team', compare: 'comparison', trend: 'trend', pred: 'prediction', parlay: 'parlay', game: 'game', filters: 'filters', props: 'prop explorer', note: 'note' };
  const kindOf = v => v.kind || (v.view === 'board' ? 'props' : v.view === 'team' ? 'team' : 'player');
  const subOf = v => v.kind ? [v.sub, KIND_WORD[v.kind]].filter(Boolean).join(' · ') : `${SPORT_NAME[v.sport] || v.sport || ''}${v.view === 'team' ? ' · team' : v.view === 'board' ? ' · prop explorer' : ' · player prop'}`;
  const canSave = () => L.engine === 'lab' && L.cur && ['player', 'team', 'board'].includes(L.cur.view);
  function drawHead(title) {
    const t = $('labWsT'); if (!t) return;
    const c = L.cur, b = L.board ? L.boards.find(x => x.id === L.board) : null;
    if (title != null) t.textContent = title; else if (L.engine === 'lab' && c) t.textContent = c.view === 'board' ? 'Prop explorer' : c.view === 'home' ? (c.tab === 'team' ? 'Pick a team' : 'Pick a player') : c.name;
    /* a player or team open in the Lab frame: the frame's own header names them (Dec 12 redesign: one heading, not two),
       so this bar keeps only Save to a board and Close; the heading stays for screen readers and focus */
    const slim = L.engine === 'lab' && !b && (c ? c.view === 'player' || c.view === 'team' : !!t.textContent);
    t.classList.toggle('sr-only', slim); $('labWsK').hidden = slim; t.parentElement.parentElement.classList.toggle('is-slim', slim);
    // the focused view: the frame's header has Save (to a board), Favorite and Share; the Lab's tabs are the way out
    const bare = slim && focused() && !!c && (c.view === 'player' || c.view === 'team'); t.parentElement.parentElement.classList.toggle('is-bare', bare);
    t.parentElement.parentElement.style.justifyContent = slim ? 'flex-end' : '';
    $('labWsK').textContent = b ? `Board: ${b.name}` : L.engine === 'classic' ? (L.hint || 'Other sports and leagues') : L.engine === 'props' ? 'Open lines' : L.engine === 'compare' ? 'Compare' : L.engine === 'trends' ? 'Trends' : c?.sport ? `Workspace · ${SPORT_NAME[c.sport] || ''}` : 'Workspace';
    $('labWsA').innerHTML = bare ? '' : `${canSave() ? `<button type="button" class="bt ghost" data-lab="save" aria-expanded="${L.saving}">${ic('save', 18)}Save to a board</button>` : ''}${solo() ? '' : `<button type="button" class="ib" data-lab="closews" aria-label="Close the workspace">${ic('x', 18)}</button>`}`;   // on Prop Explorer's own page, Back to the Lab is the way out
    const vs = $('labViews'); vs.hidden = !b;
    if (b) vs.innerHTML = `<span class="lb">In this board</span><div class="cx-row scroll">${b.items.map((v, i) => `<span class="lab-view"><button type="button" class="cx sm${!!c && viewKey(c) === viewKey(v) ? " on" : ""}"${!!c && viewKey(c) === viewKey(v) ? " aria-current=\"true\"" : ""} data-labview="${i}">${esc(viewLabel(v))}</button><button type="button" class="lab-rm" data-labrm="${i}" aria-label="Remove ${esc(viewLabel(v))} from this board">${ic('x', 14)}</button></span>`).join('')}</div>`;
    drawSave();
  }
  function drawSave() {
    const box = $('labSave'); if (!box) return; box.hidden = !L.saving || !canSave(); if (box.hidden) return;
    const c = L.cur, b = L.board ? L.boards.find(x => x.id === L.board) : null;
    box.innerHTML = `<form class="lab-save-f tile" id="labSaveF"><label class="fl-f" for="labSaveN">Board name</label>
      <div class="lab-save-r"><input class="inp" id="labSaveN" maxlength="40" list="labSaveL" value="${esc(b ? b.name : '')}" placeholder="For example: Tonight’s points" autocomplete="off" required><datalist id="labSaveL">${live().map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
        <button class="bt" type="submit">Save this view</button><button class="bt ghost" type="button" data-lab="cancelsave">Cancel</button></div>
      <p class="lb" id="labSaveNote" role="status">Saving “${esc(viewLabel(c))}”. Type an existing board’s name to add this view to it.</p></form>`;
  }
  function saveBoards(note) {
    store.set('fl.labBoards', L.boards);
    try { if (S.me && typeof api === 'function') api('/api/me/prefs', { boards: L.boards.slice(0, 30) }).then(d => { if (d.user) S.me = d.user }).catch(() => {}) } catch (e) { flLog('labpage', e) }
    reshare(); drawBoards(); drawBoardsPage(); if (note) say(note);
  }
  function say(t) { const a = $('announce'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = t }, 30) } }
  function saveView(name) {
    const c = L.cur; if (!canSave()) return;
    const v = { view: c.view, sport: c.sport, name: c.name || '', k: c.k || '', label: c.label || '', line: c.line ?? null, side: c.side || 'over', yes: !!c.yes, photo: c.photo || '', at: Date.now() };
    name = name.trim().slice(0, 40); if (!name) return;
    const b = L.boards.find(x => x.name.toLowerCase() === name.toLowerCase()) || makeBoard(name, true);
    if (!b) { L.saving = false; drawHead(); return say(LIMIT_TXT) }
    b.items = [v, ...b.items.filter(x => viewKey(x) !== viewKey(v))].slice(0, 24); b.at = Date.now();
    L.board = b.id; L.saving = false;
    saveBoards(`Saved to ${b.name}. ${b.items.length} view${b.items.length === 1 ? '' : 's'} in this board.`); drawHead();
  }
  function openView(b, i) { const v = b.items[i]; if (!v) return; recheckBoards();
    if (v.kind) { if (v.kind === 'note') return; return window.flRecent?.open(v) }
    L.board = b.id;
    openLab(v.view === 'board' ? { sport: v.sport, tab: 'board' } : { sport: v.sport, name: v.name, kind: v.view === 'team' ? 'team' : 'player', stat: v.k, line: v.line, side: v.side }, true) }
  function drawBoards() {
    const box = $('labBoards'); if (!box) return;
    const all = live(), list = L.allBoards ? all : all.slice(0, 3);
    box.innerHTML = `<div class="sec-h"><h2>Saved boards</h2>${all.length ? `<button type="button" class="lk" data-page="boards">${all.length > 3 ? `All ${all.length} boards` : 'Manage boards'}</button>` : ''}</div>` +
      (!all.length ? `<div class="card emp">${ic('save', 28)}<b>No boards yet</b><p>Save any player, team or Prop Board view here with “Save to a board”.</p></div>`
        : `<div class="g3">${list.map(b => L.confirm === b.id
          ? `<div class="card lab-board" role="group" aria-label="Delete ${esc(b.name)}"><span class="lb">Delete this board?</span><b>${esc(b.name)}</b><span class="lb">Its ${b.items.length} saved view${b.items.length === 1 ? '' : 's'} will be gone. This cannot be undone.</span><div class="lab-board-a"><button type="button" class="bt danger sm" data-labdel="${b.id}">Delete board</button><button type="button" class="bt ghost sm" data-lab="keep">Keep it</button></div></div>`
          : `<div class="card hit lab-board"><button type="button" class="lab-board-o" data-labboard="${b.id}" aria-label="Open the board ${esc(b.name)}"></button><span class="lb">Saved board</span><b>${esc(b.name)}</b><span class="lb">${b.items.length} saved · updated ${ago(b.at)}</span>${flagSum(b) ? `<span class="bd-fsum">${esc(flagSum(b))}</span>` : ''}
              <span class="lab-board-f">${b.items.filter(v => kindOf(v) !== 'note').slice(0, 4).map(v => face(v.photo, v.name || v.label || SPORT_NAME[v.sport], 'avx av-sm')).join('')}</span><button type="button" class="ib lab-board-x" data-labask="${b.id}" aria-label="Delete the board ${esc(b.name)}">${ic('x', 16)}</button></div>`).join('')}</div>`);
  }
  const hasAccount = () => { try { return !!S.me } catch (e) { return false } };
  // boards follow the account: on sign-in, merge what the account has with what this browser has (newest copy of each wins)
  // a board deleted on this browser stays deleted when the account's older copy comes back (ids kept for 60 days)
  const gone = () => store.get('fl.labBoardsGone', []).filter(g => Date.now() - g.at < 60 * 864e5);
  document.addEventListener('fl:me', () => { try { const mine = S.me?.prefs?.boards; if (Array.isArray(mine) && mine.length) { const by = new Map(), dead = new Set(gone().map(g => g.id)); for (const b of [...mine, ...L.boards]) { const o = by.get(b.id); if (!o || (b.at || 0) > (o.at || 0)) by.set(b.id, b) }
    const merged = [...by.values()].filter(b => b && b.id && Array.isArray(b.items) && !dead.has(b.id)), differs = JSON.stringify(merged) !== JSON.stringify(mine);
    L.boards = merged; store.set('fl.labBoards', L.boards); if (differs) saveBoards() } else if (S.me && L.boards.length) saveBoards() } catch(e) { /* storage blocked (private browsing): carry on without it */ } drawBoards(); drawBoardsPage();
    // redrawn for the member's boards; a tool that was open (say #/lab/props, opened before the account answered) opens again
    if (L.loaded && window.flPages.current() === 'lab') { const k = L.tool; window.flPages.redraw('lab'); if (k && TOOLS.some(t => t[0] === k)) runTool(k) } });

  /* ---------- phone filters for the research frame (fix round F1, QA P2) ----------
     On a phone the frame asks the site to show its filters ({lab:'filters', fields}); the site draws its own bottom
     sheet (.fl-sheet + .fl-scrim, flShell.lock for the scroll), so the sheet covers the screen and not just the frame.
     Apply sends the values back ({flLabFilters: values}); Reset puts every field back to its first choice without
     applying; the close button, the scrim and Escape send null (nothing changes). Focus returns to the frame. */
  const FS = { el: null, scrim: null };
  function openFilters(d) {
    closeFilters(null, true);
    const fields = Array.isArray(d.fields) ? d.fields.filter(x => x && typeof x.name === 'string') : []; if (!fields.length) return;
    const idOf = x => 'labF-' + x.name.replace(/\W/g, '');
    const ctl = x => x.type === 'select'
      ? `<select id="${idOf(x)}" name="${esc(x.name)}" data-dflt="${esc(x.dflt ?? '')}">${(x.options || []).map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(x.value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
      : `<input id="${idOf(x)}" name="${esc(x.name)}" type="number" inputmode="numeric" min="${esc(x.min || '0')}" max="${esc(x.max || '')}" step="1" value="${esc(x.value || '')}" placeholder="${esc(x.placeholder || 'Any')}" data-dflt="">`;
    let body = '';
    for (let i = 0; i < fields.length; i++) {
      const x = fields[i];
      if (x.group) { const g = [x]; while (fields[i + 1]?.group === x.group) g.push(fields[++i]);
        body += `<fieldset class="lab-fs-g"><legend>${esc(x.group)}</legend><div>${g.map(y => `<label class="lab-fs-f" for="${idOf(y)}"><span>${esc(y.label)}</span>${ctl(y)}</label>`).join('')}</div></fieldset>`; continue }
      body += `<label class="lab-fs-f" for="${idOf(x)}"><span>${esc(x.label)}</span>${ctl(x)}</label>`;
    }
    const from = document.activeElement;
    FS.scrim = Object.assign(document.createElement('div'), { className: 'fl-scrim lab-fs-scrim' });
    FS.el = Object.assign(document.createElement('section'), { className: 'fl-sheet lab-fs', id: 'labFs' });
    FS.el.setAttribute('role', 'dialog'); FS.el.setAttribute('aria-modal', 'true'); FS.el.setAttribute('aria-labelledby', 'labFsH');
    FS.el.innerHTML = `<div class="fl-sheet__hd"><h2 id="labFsH">Filters</h2><button type="button" class="fl-sheet__x" data-labfs="close" aria-label="Close filters">${ic('x', 20)}</button></div>
      <form class="fl-sheet__body" id="labFsForm" novalidate>${body}<p class="lab-fs-n">Filters change the chart, the hit rates and the game log${d.name ? ` for ${esc(d.name)}` : ''}. The Model estimate stays the same.</p></form>
      <div class="fl-sheet__ft"><button type="button" class="fl-btn fl-btn--ghost" data-labfs="reset">Reset</button><button type="submit" form="labFsForm" class="fl-btn fl-btn--primary">Apply</button></div>`;
    FS.from = from;
    document.body.append(FS.scrim, FS.el);
    window.flShell?.lock?.(true);
    FS.scrim.addEventListener('click', () => closeFilters(null));
    FS.el.addEventListener('click', e => { const a = e.target.closest('[data-labfs]')?.dataset.labfs;
      if (a === 'close') closeFilters(null);
      if (a === 'reset') FS.el.querySelectorAll('[name]').forEach(c => { c.value = c.dataset.dflt ?? '' }) });
    FS.el.querySelector('form').addEventListener('submit', e => { e.preventDefault();
      const v = {}; FS.el.querySelectorAll('[name]').forEach(c => { v[c.name] = c.value }); closeFilters(v) });
    FS.el.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); closeFilters(null); return }
      if (e.key !== 'Tab') return;
      const all = [...FS.el.querySelectorAll('button,select,input')].filter(c => !c.disabled && c.offsetParent), a = all[0], z = all[all.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    });
    requestAnimationFrame(() => FS.el?.querySelector('select,input')?.focus({ preventScroll: true }));
  }
  function closeFilters(values, quiet) {
    if (!FS.el) return;
    FS.el.remove(); FS.scrim?.remove(); FS.el = FS.scrim = null; window.flShell?.lock?.(false);
    if (quiet) return;
    const f = frame(); try { f?.contentWindow?.postMessage({ flLabFilters: values }, location.origin) } catch (e) { /* the frame is gone */ }
    f?.focus({ preventScroll: true });
  }

  /* ---------- what the workspace says back ---------- */
  addEventListener('message', ev => {
    const f = frame(); if (!f || ev.origin !== location.origin || ev.source !== f.contentWindow || !ev.data) return;
    const d = ev.data;
    if (d.lab === 'height') { f.style.height = Math.max(320, d.h + 8) + 'px'; $('labSkl').hidden = true; clearTimeout(L.sklT); $('labSlow')?.remove(); if (!scrollF) scrollF = requestAnimationFrame(tellScroll) }
    if (d.lab === 'ready') { L.ready = true; f.contentWindow.postMessage({ flTheme: root.dataset.theme, flMotion: root.dataset.motion || '' }, location.origin) }
    if (d.lab === 'scrollTo') { const r = f.getBoundingClientRect(); window.scrollTo({ top: Math.max(0, scrollY + r.top + (+d.y || 0) - siteTop()), behavior: root.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return }
    if (d.lab === 'save' && canSave()) { L.saving = true; drawHead(); scrollTo({ top: 0, behavior: 'auto' }); setTimeout(() => $('labSaveN')?.focus(), 30); return }
    // the workspace banner's "Switch player": the site's own search (a sheet on narrow screens, the header box on wide ones)
    if (d.lab === 'switch') { const q = document.getElementById('q'); if (window.flSearch?.open && matchMedia('(max-width:1100px)').matches) window.flSearch.open(); else if (q && q.offsetParent) { q.focus(); q.select?.() } else document.getElementById('tbSearch')?.click(); return }
    if (d.lab === 'close') { closeWs(); scrollTo({ top: 0 }); return $('labAsk')?.focus({ preventScroll: true }) }
    if (d.lab === 'filters') return openFilters(d);
    // the frame's game-log lookup failed (its fetches are not seen by states.js's watch): the header's "Some data delayed"
    if (d.lab === 'feedErr') { try { window.flFeedErr?.({ id: 'api:labplayer', name: 'Player game logs', kind: 'stats' }, { url: String(d.url || '/api/lab/player'), status: +d.status || null, error: d.status ? '' : 'no answer' }) } catch (e) { flLog('labpage', e) } return }
    if (d.lab === 'loaded') remember(d.name, { sport: d.sport, name: d.name, team: d.kind === 'team' });
    if (d.lab === 'state' && (d.view === 'player' || d.view === 'team') && d.name) window.flRecent?.note({ kind: d.view, key: `${d.view}:${d.sport}:${d.name}${d.view === 'player' && d.k ? ':' + d.k : ''}`, label: d.name,
      sub: d.view === 'player' && d.k ? (d.yes ? d.label : `${d.side === 'under' ? 'Under' : 'Over'} ${fmt(d.line)} ${String(d.label || '').toLowerCase()}`) : `${SPORT_NAME[d.sport] || ''} team`, photo: d.photo || '',
      open: { lab: { sport: d.sport, name: d.name, kind: d.view, ...(d.view === 'player' ? { stat: d.k, line: d.line, side: d.side } : {}),
        ...(d.range && d.range !== 'l10' ? { range: d.range } : {}), ...(d.filters && Object.keys(d.filters).length ? { filters: d.filters } : {}) } } });
    if (d.lab === 'state') { L.cur = d; if (d.view !== 'player' && d.view !== 'team' && d.view !== 'board') L.saving = false; syncAddr(d);
      tool(d.view === 'board' ? 'props' : d.view === 'team' ? 'matchup' : L.tool === 'trends' && d.view === 'player' ? 'trends' : null); drawHead() }
  });
  /* The frame doesn't scroll; this page does. Tell the frame where its visible top is (below the site's bar), so the
     Lab's own section bar can follow the reader down a long player or team page. */
  function siteTop() {   // the bottom of whatever stays pinned at the top of the site
    let el = document.querySelector('.tb-brand'), h = 0;
    while (el && el !== document.body) { const p = getComputedStyle(el).position; if (p === 'fixed' || p === 'sticky') { h = Math.max(0, el.getBoundingClientRect().bottom); break } el = el.parentElement }
    return h;
  }
  let scrollF = 0;
  const tellScroll = () => { scrollF = 0; const f = $('labFrame'); if (!f || !L.ready || L.engine !== 'lab' || $('labFrameBox')?.hidden) return;
    try { f.contentWindow.postMessage({ flScroll: Math.round(siteTop() - f.getBoundingClientRect().top), flVh: Math.round(innerHeight - siteTop()) }, location.origin) } catch(e) { /* the other frame is gone: nothing to tell it */ } };
  addEventListener('scroll', () => { if (!scrollF) scrollF = requestAnimationFrame(tellScroll) }, { passive: true });
  addEventListener('resize', () => { if (!scrollF) scrollF = requestAnimationFrame(tellScroll) });
  document.addEventListener('fl:theme', () => { const f = frame(); if (L.ready && f?.contentWindow) f.contentWindow.postMessage({ flTheme: root.dataset.theme, flMotion: root.dataset.motion || '' }, location.origin) });
  // the feed changed: read what is open now from it (no new request, and never on its own 'load' notice, which list() sends)
  document.addEventListener('fl:markets', ev => { if (ev.detail?.reason === 'load' || !window.flMarkets?.open || L.picks == null) return; L.picks = window.flMarkets.open(); L.at = Date.now(); if (L.loaded && window.flPages.current() === 'lab') { drawCast(); drawHub(); drawStart() } drawBoards(); quietRedraw() });
  document.addEventListener('fl:hub', () => { if (L.loaded && window.flPages.current() === 'lab' && L.picks == null) loadPicks() });

  /* ---------- Prop Explorer as its own page (#/lab/explorer): the Lab's own sections step aside, Back returns ---------- */
  const solo = () => !!$('pg-lab')?.classList.contains('lab-solo');
  function setSolo(on) {
    const pg = $('pg-lab'); if (!pg) return;
    const was = pg.classList.contains('lab-solo'); pg.classList.toggle('lab-solo', on);
    const b = $('labBack'); if (b) b.hidden = !on;
    if (on) setTimeout(() => { if (solo()) document.title = 'Prop Explorer · Floodlight' }, 0);   // after flPages.show has named the page
    // leaving Prop Explorer's page: the workspace it filled closes, so the Lab is the Lab again
    if (was && !on && L.engine === 'props') { L.board = null; L.cur = null; L.saving = false; tool(null); setEngine(null) }
  }
  function toLab() {
    // opened from the Lab's own tool button: one step back is the Lab, where the reader was; a shared link has no Lab behind it
    if (L.soloFromLab) { L.soloFromLab = false; return history.back() }
    window.flPages.show('lab');
  }

  /* ---------- clicks ---------- */
  document.addEventListener('click', ev => {
    const pg = $('pg-lab'); if (!pg || pg.hidden) return;
    const t = ev.target;
    if (t.closest('[data-labretry]')) { window.flSkel?.restart('lab:start'); L.loadingPicks = false; loadPicks(); return drawStart() }
    if (!pg.contains(t)) return;
    const ov = t.closest('[data-labnav=""]'); if (ov && focused() && !SUB.key && location.hash.replace(/\?.*$/, '') === '#/lab' && !(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button)) { ev.preventDefault(); closeWs(); scrollTo({ top: 0 }); return $('labAsk')?.focus({ preventScroll: true }) }
    if (t.closest('[data-lhtile]')) L.subFromLab = true;   // "Back to the Lab" then returns where the reader was
    const o = t.closest('[data-labopen]'); if (o) { if (L.engine === 'compare' && o.dataset.cmpdrag && window.flLabTools) { try { return window.flLabTools.add(JSON.parse(o.dataset.cmpdrag)) } catch(e) { /* not valid JSON: keep the default */ } } let a = {}; try { a = JSON.parse(o.dataset.labopen) } catch(e) { /* not valid JSON: keep the default */ } return open(a) }
    const tl = t.closest('[data-labtool]'); if (tl) { if (tl.dataset.labtool === 'props' && SUBS.has('explorer')) return openTools('props', {}); if (tl.dataset.labtool === 'props') { L.soloFromLab = true; L.toolNow = true; window.flPages.show('lab', 'explorer'); L.toolNow = false; return runTool('props') } return runTool(tl.dataset.labtool) }
    const mr = t.closest('[data-labmore]'); if (mr) return more(mr.dataset.labmore);
    const bd = t.closest('[data-labboard]'); if (bd) { const b = L.boards.find(x => x.id === bd.dataset.labboard); return b && openView(b, 0) }
    const vw = t.closest('[data-labview]'); if (vw) { const b = L.boards.find(x => x.id === L.board); return b && openView(b, +vw.dataset.labview) }
    const rm = t.closest('[data-labrm]'); if (rm) { const b = L.boards.find(x => x.id === L.board); if (!b) return; const gone = b.items.splice(+rm.dataset.labrm, 1)[0]; b.at = Date.now(); saveBoards(`Removed ${viewLabel(gone)} from ${b.name}.`); return drawHead() }
    const ask = t.closest('[data-labask]'); if (ask) { L.confirm = ask.dataset.labask; drawBoards(); return $('labBoards').querySelector('[data-labdel]')?.focus() }
    const del = t.closest('[data-labdel]'); if (del) { deleteBoard(del.dataset.labdel); return drawHead() }
    const a = t.closest('[data-lab]')?.dataset.lab; if (!a) return;
    if (a === 'save') { L.saving = !L.saving; drawHead(); return L.saving && $('labSaveN')?.focus() }
    if (a === 'cancelsave') { L.saving = false; drawHead(); return pg.querySelector('[data-lab="save"]')?.focus() }
    if (a === 'keep') { L.confirm = null; return drawBoards() }
    if (a === 'allboards') { L.allBoards = !L.allBoards; return drawBoards() }
    if (a === 'tolab' && SUB.key) { if (L.subFromLab) { L.subFromLab = false; return history.back() } return window.flPages.show('lab') }
    if (a === 'tolab' || (a === 'closews' && solo())) return toLab();
    if (a === 'closews') { closeWs(); return $('labAsk')?.focus() }
  });
  document.addEventListener('submit', ev => { if (ev.target.id !== 'labSaveF') return; ev.preventDefault(); saveView($('labSaveN').value) });

  function deleteBoard(id) {
    const b = L.boards.find(x => x.id === id); if (b?.share && typeof api === 'function') api('/api/boards/unshare', { id: b.share }).catch(() => {}); L.boards = L.boards.filter(x => x.id !== id); store.set('fl.labBoardsGone', [...gone(), { id, at: Date.now() }].slice(-100));
    if (L.board === id) L.board = null; L.confirm = null; saveBoards(b ? `Deleted the board ${b.name}.` : '');
  }
  /* ---------- the Boards view (#/boards): every saved board, to open, rename or delete ---------- */
  const BV = { edit: null, del: null, err: '', note: null, made: '', link: null, more: null, arch: false, busy: null, shareMsg: '' };
  const TEMPLATES = ['Tonight’s NBA', 'Favorite players', 'Best unders', 'Fantasy roster', 'Injury watch', 'Weekend NFL', 'My research'];
  const shareLink = id => { const u = `${location.origin}${location.pathname}#/board/${id}`; try { return window.flRef?.link?.(u) || u } catch (e) { return u } };   // carries the member's invite code when referrals are on
  function boardsPage(el) {
    const all = live(), arch = L.boards.filter(b => b.archived), acct = hasAccount();
    if (!L.picks && L.boards.some(b => b.items.some(lineOf))) loadPicks();
    const item = (b, v, i) => kindOf(v) === 'note'
      ? `<li class="bd-it bd-note"><p class="bd-nt"><small class="lb">Note · ${esc(ago(v.at || b.at))}</small>${esc(v.label)}</p><button type="button" class="ib bd-rm" data-bdrm="${b.id}|${i}" aria-label="Remove the note “${esc(v.label.slice(0, 40))}”">${ic('x', 16)}</button></li>`
      : `<li class="bd-it"><button type="button" class="bd-open" data-bdview="${b.id}|${i}">${face(v.photo, v.name || v.label || SPORT_NAME[v.sport], 'avx av-sm')}<span class="rw-t"><b>${esc(viewLabel(v))}</b><small>${esc(subOf(v))}${lineOf(v) ? ` · saved at ${esc(lineOf(v).side)} ${num(lineOf(v).line)}` : ''}</small>${flagHtml(flagOf(v))}${notesHtml(v)}</span></button>
        <button type="button" class="ib bd-rm" data-bdrm="${b.id}|${i}" aria-label="Remove ${esc(viewLabel(v))} from ${esc(b.name)}">${ic('x', 16)}</button></li>`;
    const counts = b => { const m = {}; for (const v of b.items) { const k = kindOf(v); m[k] = (m[k] || 0) + 1 } return Object.entries(m).map(([k, n]) => `${n} ${KIND_WORD[k]}${n === 1 ? '' : k === 'props' ? '' : 's'}`).join(', ') };
    const card = (b, i, list) => { const n = b.items.length, h = 'bdh-' + b.id, fs = flagSum(b);
      const more = b.archived
        ? `<button type="button" class="bt ghost sm" data-bd="restore" data-id="${b.id}">Restore</button><button type="button" class="bt ghost sm" data-bd="delete" data-id="${b.id}">Delete</button>`
        : `<button type="button" class="bt ghost sm" data-bd="note" data-id="${b.id}" aria-expanded="${BV.note === b.id}">${ic('edit', 16)}Add a note</button><button type="button" class="bt ghost sm" data-bd="share" data-id="${b.id}" aria-expanded="${BV.link === b.id}">${ic('share', 16)}${b.share ? 'Shared link' : 'Share'}</button>
            <details class="bd-more"${BV.more === b.id ? ' open' : ''}><summary class="bt ghost sm" data-bdmore="${b.id}">More<span class="sr-only"> for ${esc(b.name)}</span></summary><div class="bd-menu">
              <button type="button" class="bt ghost sm" data-bd="rename" data-id="${b.id}">Rename</button>
              <button type="button" class="bt ghost sm" data-bd="up" data-id="${b.id}"${i ? '' : ' disabled'}>Move up</button><button type="button" class="bt ghost sm" data-bd="down" data-id="${b.id}"${i < list.length - 1 ? '' : ' disabled'}>Move down</button>
              <button type="button" class="bt ghost sm" data-bd="dup" data-id="${b.id}">Duplicate</button><button type="button" class="bt ghost sm" data-bd="image" data-id="${b.id}"${n ? '' : ' disabled'}>Save as image</button>
              <button type="button" class="bt ghost sm" data-bd="archive" data-id="${b.id}">Archive</button><button type="button" class="bt ghost sm" data-bd="delete" data-id="${b.id}">Delete</button></div></details>`;
      const top = BV.edit === b.id
        ? `<form class="bd-ren" data-bdren="${b.id}"><label class="fl-f" for="bdn-${b.id}">New name for this board</label><div class="lab-save-r"><input class="inp" id="bdn-${b.id}" name="board-name" maxlength="40" value="${esc(b.name)}" autocomplete="off" required aria-describedby="bde-${b.id}"><button class="bt sm" type="submit">Save name</button><button class="bt ghost sm" type="button" data-bd="cancel">Cancel</button></div><p class="lb bd-err" id="bde-${b.id}" role="alert">${esc(BV.err)}</p></form>`
        : `<div class="bd-top"><div class="bd-t"><h2 id="${h}" tabindex="-1">${esc(b.name)}</h2><p class="lb">${n ? esc(counts(b)) : 'Empty'} · updated ${ago(b.at)}${b.share ? ' · shared' : ''}${b.archived ? ' · archived' : ''}</p>${fs ? `<p class="bd-fsum">${esc(fs)} since you saved ${fs.includes(',') ? 'them' : 'it'}</p>` : ''}</div>
            <div class="bd-acts">${more}</div></div>`;
      const ask = BV.del === b.id ? `<div class="bd-ask" role="group" aria-label="Delete ${esc(b.name)}"><p><b>Delete “${esc(b.name)}”?</b> <span class="lb">Its ${n} saved ${n === 1 ? 'item goes' : 'items go'} with it${b.share ? ', and its shared link stops working' : ''}. This can’t be undone.${b.archived ? '' : ' Archive it instead to keep it out of the way.'}</span></p><div class="lab-board-a"><button type="button" class="bt danger sm" data-labdel="${b.id}">Delete board</button><button type="button" class="bt ghost sm" data-bd="keep">Keep it</button></div></div>` : '';
      const note = BV.note === b.id ? `<form class="bd-nf" data-bdnote="${b.id}"><label class="fl-f" for="bdt-${b.id}">Note</label><textarea class="inp" id="bdt-${b.id}" name="note" maxlength="280" rows="3" placeholder="For example: fade if he’s on a minutes limit…" required></textarea><div class="lab-board-a"><button class="bt sm" type="submit">Add note</button><button class="bt ghost sm" type="button" data-bd="nonote" data-id="${b.id}">Cancel</button></div></form>` : '';
      const link = BV.link === b.id ? `<div class="bd-share" role="group" aria-labelledby="bdsh-${b.id}"><p class="fl-f" id="bdsh-${b.id}">Read-only link</p>${!acct
          ? `<p class="lb">Sign in to share a board. Anyone with the link sees a copy they can’t change.</p>`
          : b.share ? `<div class="lab-save-r"><input class="inp" id="bdl-${b.id}" readonly value="${esc(shareLink(b.share))}" aria-label="Link to ${esc(b.name)}"><button type="button" class="bt sm" data-bd="copy" data-id="${b.id}">Copy link</button><button type="button" class="bt ghost sm" data-bd="unshare" data-id="${b.id}">Stop sharing</button></div>
            <p class="lb">Anyone with this link sees the board’s lines and notes, and who shared it. They can’t change it. It updates when you change the board.</p>`
          : `<p class="lb">${BV.busy === b.id ? 'Making the link…' : 'Could not make a link.'}</p>`}<p class="lb bd-err" role="status">${esc(BV.shareMsg || '')}</p></div>` : '';
      return `<article class="card bd-card${b.archived ? ' bd-arch' : ''}" aria-labelledby="${h}">${top}${ask}${note}${link}${n ? `<ul class="bd-items">${b.items.map((v, j) => item(b, v, j)).join('')}</ul>` : '<p class="lb">This board is empty. Use “Save to a board” on a player, team, game, trend, comparison or pick, or add a note.</p>'}</article>` };
    const room = roomForBoard(), free = room ? TEMPLATES.filter(t => !L.boards.some(b => b.name.toLowerCase() === t.toLowerCase())) : [];
    const make = room
      ? `<form class="card bd-make" data-bdmake><label class="fl-f" for="bdNew">Start a board</label><div class="lab-save-r"><input class="inp" id="bdNew" name="board-name" maxlength="40" placeholder="Name it, or pick one below…" autocomplete="off" required aria-describedby="bdNewE"><button class="bt" type="submit">Create board</button></div>
        ${free.length ? `<div class="cx-row" role="group" aria-label="Ready-made names">${free.map(t => `<button type="button" class="cx sm" data-bdtpl="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}<p class="lb bd-err" id="bdNewE" role="alert">${esc(BV.made)}</p></form>`
      : `<div class="card bd-make bd-lim"><p><b>The free plan keeps one board.</b> <span class="lb">Plus keeps as many as you like, with read-only links for each.</span></p><a class="bt sm" href="#/pricing">See Plus</a></div>`;
    el.innerHTML = `<div class="vst bd"><header class="pg-head"><div><h1 class="pg-title" tabindex="-1">Research boards</h1><p class="pg-sub">Players, lines, teams, games, trends and your own notes, kept together. A saved line shows when it moves or closes. ${acct ? 'Saved to your account, on every device you sign in on.' : 'Kept in this browser. Sign in to keep them on your account.'}</p></div>
        <button type="button" class="bt ghost" data-page="lab">${ic('lab', 18)}Back to the Lab</button></header>
      ${make}
      ${all.length ? `<div class="vst bd-list">${all.map(card).join('')}</div>`
        : `<div class="card emp">${ic('save', 28)}<b>No boards yet</b><p>Start one above, then use “Save to a board” anywhere you see it: a line in Prop Explorer, a player or team in the Lab, a comparison, a trend, a pick’s evidence, or a game in Continue researching on Home.</p></div>`}
      ${arch.length ? `<details class="bd-archd"${BV.arch ? ' open' : ''}><summary data-bdarch>Archived boards (${arch.length})</summary><div class="vst bd-list">${arch.map(card).join('')}</div></details>` : ''}</div>`;
  }
  /* Save as image: the board drawn on a canvas in the current theme's colours, downloaded as a PNG */
  function boardImage(b) {
    const cs = getComputedStyle(document.body), c = n => cs.getPropertyValue(n).trim();
    const fam = c('--font-body') || 'system-ui, sans-serif', disp = c('--font-display') || fam;
    const lines = b.items.filter(v => kindOf(v) !== 'note').slice(0, 14), notes = b.items.filter(v => kindOf(v) === 'note').slice(0, 3);
    const W = 1080, P = 64, RH = 84, H = P + 150 + lines.length * RH + (notes.length ? 50 + notes.length * 64 : 0) + 90;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const fit = (t, w) => { t = String(t || ''); if (x.measureText(t).width <= w) return t; while (t && x.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…' };
    x.fillStyle = c('--surface') || c('--bg') || '#111'; x.fillRect(0, 0, W, H);
    x.fillStyle = c('--accent') || '#e8b64c'; x.fillRect(0, 0, W, 10);
    x.fillStyle = c('--muted') || '#999'; x.font = `600 24px ${fam}`; x.fillText(`Floodlight · saved board · ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`, P, P + 18);
    x.fillStyle = c('--text') || '#fff'; x.font = `800 56px ${disp}`; x.fillText(fit(b.name, W - 2 * P), P, P + 90);
    let y = P + 150;
    for (const v of lines) {
      const s = lineOf(v), f = flagOf(v);
      x.strokeStyle = c('--border') || '#333'; x.lineWidth = 2; x.beginPath(); x.moveTo(P, y - 4); x.lineTo(W - P, y - 4); x.stroke();
      x.fillStyle = c('--text') || '#fff'; x.font = `700 32px ${fam}`; x.fillText(fit(viewLabel(v), W - 2 * P - 260), P, y + 38);
      x.fillStyle = c('--muted') || '#999'; x.font = `500 24px ${fam}`; x.fillText(fit(f ? `${f.t}. ${subOf(v)}` : subOf(v), W - 2 * P - 260), P, y + 70);
      if (s) { x.textAlign = 'right'; x.fillStyle = c('--text') || '#fff'; x.font = `800 34px ${fam}`; x.fillText(`${s.side === 'under' ? 'Under' : 'Over'} ${num(s.line)}`, W - P, y + 50); x.textAlign = 'left' }
      y += RH;
    }
    if (notes.length) { y += 20; x.fillStyle = c('--muted') || '#999'; x.font = `700 22px ${fam}`; x.fillText('NOTES', P, y); y += 10;
      for (const v of notes) { x.fillStyle = c('--text') || '#fff'; x.font = `500 28px ${fam}`; x.fillText(fit('“' + v.label + '”', W - 2 * P), P, y + 42); y += 64 } }
    x.fillStyle = c('--muted') || '#999'; x.font = `500 22px ${fam}`; x.fillText(fit('Past results describe past games. They do not promise what happens next.', W - 2 * P), P, H - P + 20);
    const done = blob => { if (!blob) return say('The image could not be made in this browser.'); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (b.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'board') + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say(`Saved ${b.name} as an image.`); track('board_image') };
    try { cv.toBlob(done, 'image/png') } catch (e) { say('The image could not be made in this browser.') }
    return cv;
  }
  /* read-only links (labshare.py): the link shows a copy; changing the board updates the copy behind the same link */
  async function shareBoard(b) {
    BV.busy = b.id; BV.shareMsg = ''; drawBoardsPage();
    try { const r = await api('/api/boards/share', { board: { id: b.id, name: b.name, items: b.items } }); b.share = r.id; b.sharedAt = Date.now(); track('board_share') }
    catch (e) { BV.shareMsg = e.message || 'Could not make a link. Try again.' }
    BV.busy = null; saveBoards(); drawBoardsPage(b.share ? `#bdl-${b.id}` : null);
  }
  function reshare() {   // a shared board that changed since its link was last updated
    if (!hasAccount() || typeof api !== 'function') return;
    for (const b of L.boards) if (b.share && (b.at || 0) > (b.sharedAt || 0)) { b.sharedAt = Date.now(); api('/api/boards/share', { board: { id: b.id, name: b.name, items: b.items } }).catch(() => { b.sharedAt = 0 }) }
  }
  function moveBoard(id, d) {
    const list = live(), i = list.findIndex(b => b.id === id), j = i + d; if (i < 0 || j < 0 || j >= list.length) return false;
    const a = L.boards.indexOf(list[i]), z = L.boards.indexOf(list[j]); [L.boards[a], L.boards[z]] = [L.boards[z], L.boards[a]]; return true;
  }
  function dupBoard(b) {
    if (!roomForBoard()) { BV.made = LIMIT_TXT; return null }
    let name = `${b.name.slice(0, 33)} (copy)`, k = 2; while (L.boards.some(x => x.name.toLowerCase() === name.toLowerCase())) name = `${b.name.slice(0, 30)} (copy ${k++})`;
    const c = { ...JSON.parse(JSON.stringify(b)), id: newId(), name, at: Date.now(), share: null, sharedAt: null, archived: false };
    L.boards.splice(L.boards.indexOf(b) + 1, 0, c); return c;
  }
  // redraw for new data only when nobody is typing or has a menu open on the page
  function quietRedraw() { const el = $('pg-boards'); if (!el || el.hidden) return; if (BV.note || BV.edit || BV.more || el.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT|SUMMARY)$/.test(document.activeElement.tagName)) return; drawBoardsPage() }
  function drawBoardsPage(focus) { const el = $('pg-boards'); if (!el || el.hidden) return; boardsPage(el); if (focus) (el.querySelector(focus) || el.querySelector('.pg-title'))?.focus() }
  /* opening a saved board checks its lines again (markets.js recheck: read again if the board is over two minutes old),
     then redraws the flags; at most once a minute */
  let rcAt = 0;
  function recheckBoards() {
    const M = window.flMarkets; if (!M?.recheck || Date.now() - rcAt < 60000) return; rcAt = Date.now();
    const items = L.boards.flatMap(b => (b.items || []).map(lineOf).filter(Boolean));
    if (items.length) M.recheck(items).then(() => { drawBoards(); drawBoardsPage() }).catch(() => {});
  }
  document.addEventListener('click', ev => {
    const pg = $('pg-boards'); if (!pg || pg.hidden || !pg.contains(ev.target)) return;
    const t = ev.target, find = id => L.boards.find(x => x.id === id);
    const vw = t.closest('[data-bdview]'); if (vw) { const [id, i] = vw.dataset.bdview.split('|'), b = find(id); if (!b) return; if (!b.items[+i]?.kind) window.flPages.show('lab'); return openView(b, +i) }
    const rm = t.closest('[data-bdrm]'); if (rm) { const [id, i] = rm.dataset.bdrm.split('|'), b = find(id); if (!b) return; const g = b.items.splice(+i, 1)[0]; b.at = Date.now(); saveBoards(`Removed ${viewLabel(g)} from ${b.name}.`); return drawBoardsPage(`[aria-labelledby="bdh-${id}"] .bd-open, [aria-labelledby="bdh-${id}"] [data-bd="rename"]`) }
    const del = t.closest('[data-labdel]'); if (del) { BV.del = null; deleteBoard(del.dataset.labdel); return drawBoardsPage('.pg-title') }
    const tp = t.closest('[data-bdtpl]'); if (tp) { const b = makeBoard(tp.dataset.bdtpl); if (!b && L.limitHit) { L.limitHit = false; BV.made = LIMIT_TXT } return drawBoardsPage(b ? `#bdh-${b.id}` : '#bdNew') }
    const a = t.closest('[data-bd]'); if (!a) return; const k = a.dataset.bd, id = a.dataset.id;
    if (k === 'note') { BV.note = BV.note === id ? null : id; drawBoardsPage(); return BV.note ? $('bdt-' + id)?.focus() : pg.querySelector(`[data-bd="note"][data-id="${id}"]`)?.focus() }
    if (k === 'nonote') { BV.note = null; return drawBoardsPage(`[data-bd="note"][data-id="${id}"]`) }
    if (k === 'rename') { BV.edit = id; BV.del = null; BV.err = ''; drawBoardsPage(); const i = $('bdn-' + id); i?.focus(); return i?.select() }
    if (k === 'cancel') { const was = BV.edit; BV.edit = null; BV.err = ''; return drawBoardsPage(`[data-bd="rename"][data-id="${was}"]`) }
    if (k === 'delete') { BV.del = id; BV.edit = null; drawBoardsPage(); return pg.querySelector('[data-labdel]')?.focus() }
    if (k === 'keep') { const was = BV.del; BV.del = null; return drawBoardsPage(`[data-bd="delete"][data-id="${was}"]`) }
    const b = find(id); if (!b) return;
    const keepMore = () => { BV.more = id };
    if (k === 'up' || k === 'down') { if (!moveBoard(id, k === 'up' ? -1 : 1)) return; keepMore(); saveBoards(`Moved ${b.name} ${k}.`); const btn = pg.querySelector(`[data-bd="${k}"][data-id="${id}"]`); return (btn && !btn.disabled ? btn : pg.querySelector(`[data-bd="${k === 'up' ? 'down' : 'up'}"][data-id="${id}"]`))?.focus() }
    if (k === 'dup') { const c = dupBoard(b); BV.more = null; if (!c) { drawBoardsPage(); return $('bdNewE') ? $('bdNewE').focus() : pg.querySelector('.bd-lim .bt')?.focus() } saveBoards(`Made ${c.name}.`); return drawBoardsPage(`#bdh-${c.id}`) }
    if (k === 'archive') { b.archived = true; BV.more = null; saveBoards(`Archived ${b.name}. It is under Archived boards at the bottom.`); return drawBoardsPage('.pg-title') }
    if (k === 'restore') { if (!roomForBoard()) { say(LIMIT_TXT); return } b.archived = false; saveBoards(`Restored ${b.name}.`); return drawBoardsPage(`#bdh-${b.id}`) }
    if (k === 'image') { BV.more = null; if (!can('share_cards')) { BV.link = null; BV.made = ''; say('Pictures of boards are part of Plus.'); window.toast?.('Pictures of boards are part of Plus.'); return } boardImage(b); return }
    if (k === 'share') { BV.link = BV.link === id ? null : id; BV.shareMsg = ''; if (BV.link && hasAccount() && !b.share) return shareBoard(b); drawBoardsPage(); return BV.link ? (b.share ? $('bdl-' + id)?.select() : null) : pg.querySelector(`[data-bd="share"][data-id="${id}"]`)?.focus() }
    if (k === 'copy') { const i = $('bdl-' + id), t = i?.value || ''; (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => { BV.shareMsg = 'Link copied.' }, () => { i?.select(); BV.shareMsg = 'Press Ctrl+C to copy the selected link.' }).finally(() => { const m = pg.querySelector(`[aria-labelledby="bdsh-${id}"] [role="status"]`); if (m) m.textContent = BV.shareMsg }); return }
    if (k === 'unshare') { const sid = b.share; b.share = null; b.sharedAt = null; BV.link = null; api('/api/boards/unshare', { id: sid }).catch(() => {}); saveBoards(`The link to ${b.name} no longer works.`); return drawBoardsPage(`[data-bd="share"][data-id="${id}"]`) }
  });
  document.addEventListener('toggle', ev => { const d = ev.target; if (!d.matches?.('#pg-boards .bd-more, #pg-boards .bd-archd')) return; if (d.matches('.bd-archd')) BV.arch = d.open; else { const id = d.querySelector('[data-bdmore]')?.dataset.bdmore; BV.more = d.open ? id : (BV.more === id ? null : BV.more) } }, true);
  // one More menu open at a time; Escape or a click elsewhere closes it, and Escape puts focus back on its button
  document.addEventListener('toggle', ev => { const d = ev.target; if (d.matches?.('#pg-boards .bd-more') && d.open) document.querySelectorAll('#pg-boards .bd-more[open]').forEach(o => { if (o !== d) o.open = false }) }, true);
  document.addEventListener('keydown', ev => { if (ev.key !== 'Escape') return; const d = ev.target.closest?.('#pg-boards .bd-more[open]'); if (!d) return; ev.preventDefault(); ev.stopPropagation(); d.open = false; BV.more = null; d.querySelector('summary')?.focus() }, true);
  document.addEventListener('click', ev => { if (ev.target.closest?.('.bd-more')) return; document.querySelectorAll('#pg-boards .bd-more[open]').forEach(o => { o.open = false }) });
  document.addEventListener('submit', ev => {
    const mk = ev.target.closest?.('[data-bdmake]'); if (mk) { ev.preventDefault(); const name = $('bdNew').value.trim(); if (L.boards.some(x => x.name.toLowerCase() === name.toLowerCase())) { BV.made = `You already have a board called “${name}”.`; drawBoardsPage(); return $('bdNew')?.focus() } BV.made = ''; const b = makeBoard(name); if (!b && L.limitHit) { L.limitHit = false; BV.made = LIMIT_TXT } return drawBoardsPage(b ? `#bdh-${b.id}` : '#bdNew') }
    const nf = ev.target.closest?.('[data-bdnote]'); if (nf) { ev.preventDefault(); const id = nf.dataset.bdnote, b = L.boards.find(x => x.id === id), txt = $('bdt-' + id).value.trim().slice(0, 280); if (!b || !txt) return;
      b.items = [{ kind: 'note', key: 'note:' + Date.now().toString(36), label: txt, at: Date.now() }, ...b.items].slice(0, 40); b.at = Date.now(); BV.note = null; saveBoards(`Note added to ${b.name}.`); return drawBoardsPage(`[data-bd="note"][data-id="${id}"]`) }
    const f = ev.target.closest?.('[data-bdren]'); if (!f) return; ev.preventDefault();
    const id = f.dataset.bdren, b = L.boards.find(x => x.id === id), name = $('bdn-' + id).value.trim().slice(0, 40); if (!b) return;
    if (!name) { BV.err = 'Give the board a name.'; drawBoardsPage(); return $('bdn-' + id)?.focus() }
    if (L.boards.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) { BV.err = `You already have a board called “${name}”. Pick another name.`; drawBoardsPage(); return $('bdn-' + id)?.focus() }
    const was = b.name; b.name = name; b.at = Date.now(); BV.edit = null; BV.err = '';
    saveBoards(was === name ? '' : `Renamed ${was} to ${name}.`); drawBoardsPage(`[data-bd="rename"][data-id="${id}"]`);
  });
  window.flPages?.add('boards', { title: 'Research boards', render: el => { boardsPage(el); recheckBoards() }, fresh: true, onHide() { BV.edit = BV.del = BV.note = BV.link = BV.more = null; BV.err = BV.made = BV.shareMsg = '' } });

  /* ---------- a shared board (#/board/<id>): the read-only copy behind a link, open without an account ---------- */
  const SB = { id: null, d: null, err: '' };
  function sharedPage(el, id) {
    if (id && id !== SB.id) { SB.id = id; SB.d = null; SB.err = '';
      fetch('/api/boards/shared?id=' + encodeURIComponent(id), { credentials: 'same-origin', cache: 'no-store' }).then(r => r.json().catch(() => ({})).then(j => { if (r.ok && j.name) SB.d = j; else SB.err = j.error || 'This board could not be opened.' }))
        .catch(() => { SB.err = 'This board could not be opened. Check your connection and try again.' }).finally(() => { if (SB.id === id) { const p = $('pg-board'); if (p && !p.hidden) sharedPage(p) } });
      if (!L.picks) loadPicks();
    }
    const d = SB.d, head = t => `<header class="pg-head"><div><p class="lb">Shared board · read-only</p><h1 class="pg-title" tabindex="-1">${esc(t)}</h1>${d ? `<p class="pg-sub">Shared by ${esc(d.by)} · updated ${esc(ago(d.at * 1000))}. You can look, not change it. Saved lines show when they move or close.</p>` : ''}</div></header>`;
    if (SB.err) { el.innerHTML = `<div class="vst bd">${head('Shared board')}<div class="card emp" role="alert">${ic('help', 28)}<b>${esc(SB.err)}</b><p>The owner may have stopped sharing it. Ask them for a new link.</p><button type="button" class="bt ghost" data-page="lab">Go to the Lab</button></div></div>`; return }
    if (!d) { el.innerHTML = `<div class="vst bd">${head('Shared board')}<div class="card emp" aria-busy="true"><p class="lb">Opening the board…</p></div></div>`; return }
    const items = (d.items || []).map((v, i) => { const s = lineOf(v);
      return `<li class="bd-it">${s ? `<button type="button" class="bd-open" data-sbopen="${i}">` : '<div class="bd-open">'}${face(v.photo, v.name || v.label, 'avx av-sm')}<span class="rw-t"><b>${esc(v.label || v.name)}</b><small>${esc(v.sub || '')}${s ? ` · saved at ${esc(s.side)} ${num(s.line)}` : ''}</small>${flagHtml(flagOf(v))}${notesHtml(v)}</span>${s ? '</button>' : '</div>'}</li>` }).join('');
    const room = roomForBoard();
    el.innerHTML = `<div class="vst bd">${head(d.name)}
      ${(d.notes || []).length ? `<section class="card bd-card" aria-label="Notes"><ul class="bd-items">${d.notes.map(n => `<li class="bd-it bd-note"><p class="bd-nt"><small class="lb">Note</small>${esc(n)}</p></li>`).join('')}</ul></section>` : ''}
      <section class="card bd-card" aria-label="Saved items">${items ? `<ul class="bd-items">${items}</ul>` : '<p class="lb">This board is empty.</p>'}</section>
      <div class="card bd-make"><p><b>Want to work on it?</b> <span class="lb">Copy it to your own boards and change it there. This link stays as the owner left it.</span></p>${room ? `<button type="button" class="bt sm" data-sbcopy>Copy to my boards</button>` : `<a class="bt sm" href="#/pricing">See Plus to keep more boards</a>`}<p class="lb bd-err" role="status" id="sbMsg"></p></div>
      <p class="lb">Past results describe past games. They do not promise what happens next.</p></div>`;
  }
  document.addEventListener('click', ev => {
    const pg = $('pg-board'); if (!pg || pg.hidden || !pg.contains(ev.target) || !SB.d) return;
    const o = ev.target.closest('[data-sbopen]'); if (o) { const s = lineOf(SB.d.items[+o.dataset.sbopen]); if (s) open({ sport: s.sport, name: s.name, kind: 'player', stat: s.k, line: s.line, side: s.side }); return }
    if (ev.target.closest('[data-sbcopy]')) { let name = SB.d.name, k = 2; while (L.boards.some(x => x.name.toLowerCase() === name.toLowerCase())) name = `${SB.d.name.slice(0, 34)} (${k++})`;
      const b = makeBoard(name, true), m = $('sbMsg'); if (!b) { if (m) m.textContent = LIMIT_TXT; L.limitHit = false; return }
      b.items = [...(SB.d.notes || []).map((t, i) => ({ kind: 'note', key: 'note:' + Date.now().toString(36) + i, label: t, at: Date.now() })), ...(SB.d.items || []).map(v => { const s = lineOf(v); return { ...v, kind: v.kind || 'player', at: Date.now(), ...(s ? { open: { lab: { sport: s.sport, name: s.name, kind: 'player', stat: s.k, line: s.line, side: s.side } } } : {}) } })].slice(0, 40);
      b.at = Date.now(); saveBoards(`Copied to your boards as ${b.name}.`); if (m) m.innerHTML = `Copied as <b>${esc(b.name)}</b>. <a href="#/boards">Open my boards</a>`; track('board_copy') }
  });
  window.flPages?.add('board', { title: 'Shared board', render: sharedPage, fresh: true });

  /* ---------- "Save to a board" from anywhere on the site (window.flBoards) ----------
     Any page hands over an item (recent.js describes the shape) and the button it came from. A small panel lists the
     boards with a tick on the ones that already hold it, and makes a new board on the spot, with a few ideas for names. */
  function makeBoard(name, quiet) {
    name = String(name || '').trim().slice(0, 40); if (!name) return null;
    let b = L.boards.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (b && b.archived) { b.archived = false; b.at = Date.now() }
    if (!b) { if (!roomForBoard()) { L.limitHit = true; return null } b = { id: newId(), name, items: [], at: Date.now() }; L.boards.unshift(b); saveBoards(quiet ? '' : `Made the board ${name}.`) }
    return b;
  }
  function addItem(item, name) {
    const b = makeBoard(name); if (!b || !item?.kind) return null;
    const v = { kind: item.kind, key: String(item.key || '').slice(0, 200), label: String(item.label || '').slice(0, 120), sub: String(item.sub || '').slice(0, 140), photo: item.photo || '', photo2: item.photo2 || '', open: item.open || null, at: Date.now() };
    for (const k of ['sport', 'name', 'k', 'side']) if (item[k]) v[k] = String(item[k]).slice(0, 80);
    for (const k of ['line', 'start']) if (Number.isFinite(+item[k]) && item[k] !== null && item[k] !== '') v[k] = +item[k];
    if (!v.key || !v.label) return null;
    b.items = [v, ...b.items.filter(x => viewKey(x) !== v.key)].slice(0, 40); b.at = Date.now(); track('board_save', { kind: v.kind });
    saveBoards(`Saved ${v.label} to ${b.name}.`); return b;
  }
  const OF = { el: null, item: null, from: null, said: '' };
  function drawOffer(focusSel) {
    const el = OF.el, x = OF.item; if (!el) return;
    const has = b => b.items.some(v => viewKey(v) === x.key), free = roomForBoard() ? TEMPLATES.filter(t => !L.boards.some(b => b.name.toLowerCase() === t.toLowerCase())).slice(0, 4) : [];
    el.innerHTML = `<div class="bo-card card" role="dialog" aria-modal="false" aria-labelledby="boT" aria-describedby="boWhat">
      <div class="sec-h"><h2 id="boT" tabindex="-1">Save to a board</h2><button type="button" class="ib" data-bo="close" aria-label="Close">${ic('x', 18)}</button></div>
      <p class="bo-what" id="boWhat"><b>${esc(x.label)}</b>${x.sub ? `<small class="lb">${esc(x.sub)}</small>` : ''}</p>
      ${live().length ? `<ul class="bo-list">${live().slice(0, 12).map(b => `<li><button type="button" class="bo-b" data-bo="add" data-id="${b.id}" aria-pressed="${has(b)}"><span class="rw-t"><b>${esc(b.name)}</b><small>${b.items.length} saved</small></span>${has(b) ? `<span class="pl">${ic('check', 14)}Saved</span>` : `<span class="lb">Add</span>`}</button></li>`).join('')}</ul>` : ''}
      <form class="bo-new" data-boform><label class="fl-f" for="boN">${L.boards.length ? 'Or a new board' : 'Name your first board'}</label><div class="lab-save-r"><input class="inp" id="boN" maxlength="40" placeholder="For example: Players to fade…" autocomplete="off" required><button class="bt sm" type="submit">Create and save</button></div>
        ${free.length ? `<div class="cx-row" role="group" aria-label="Ideas for a name">${free.slice(0, 5).map(t => `<button type="button" class="cx sm" data-bo="tpl" data-name="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}</form>
      <p class="lb bo-say" role="status">${OF.said}</p>
      <div class="bo-foot"><button type="button" class="lk" data-bo="boards">See all boards</button><button type="button" class="bt ghost sm" data-bo="close">Done</button></div></div>`;
    place(); (focusSel ? el.querySelector(focusSel) : null)?.focus();
  }
  function place() {
    const el = OF.el, c = el?.firstElementChild; if (!c) return;
    if (matchMedia('(max-width:640px)').matches || !OF.from?.isConnected) { el.classList.add('bo-sheet'); c.style.cssText = ''; return }
    el.classList.remove('bo-sheet'); const r = OF.from.getBoundingClientRect(), w = Math.min(380, innerWidth - 24), h = c.offsetHeight;
    const top = r.bottom + 8 + h > innerHeight - 12 ? Math.max(12, r.top - 8 - h) : r.bottom + 8;
    c.style.cssText = `position:fixed;width:${w}px;left:${Math.max(12, Math.min(innerWidth - w - 12, r.right - w))}px;top:${top}px`;
  }
  function offer(item, from) {
    if (!item?.kind || !item.key) return;
    closeOffer(true); OF.item = item; OF.from = from || document.activeElement; OF.said = '';
    const el = document.createElement('div'); el.className = 'bo'; document.body.appendChild(el); OF.el = el;
    drawOffer(); (el.querySelector('#boN') && !L.boards.length ? el.querySelector('#boN') : el.querySelector('#boT'))?.focus();
  }
  function closeOffer(silent) { if (!OF.el) return; OF.el.remove(); OF.el = null; if (!silent && OF.from?.isConnected) OF.from.focus({ preventScroll: true }) }
  document.addEventListener('click', ev => {
    if (!OF.el) return;
    if (!OF.el.contains(ev.target)) { if (ev.target !== OF.from && !OF.from?.contains?.(ev.target)) closeOffer(true); return }
    const t = ev.target.closest('[data-bo]'); if (!t) return; const a = t.dataset.bo;
    if (a === 'close') return closeOffer();
    if (a === 'boards') { closeOffer(true); window.flHub?.hide?.(); return window.flPages?.show('boards') }
    if (a === 'add' || a === 'tpl') { const b = a === 'add' ? L.boards.find(x => x.id === t.dataset.id) : null, name = b ? b.name : t.dataset.name;
      if (b && b.items.some(v => viewKey(v) === OF.item.key)) { b.items = b.items.filter(v => viewKey(v) !== OF.item.key); b.at = Date.now(); saveBoards(`Removed ${OF.item.label} from ${b.name}.`); OF.said = `Removed from <b>${esc(b.name)}</b>.`; return drawOffer(`[data-bo="add"][data-id="${b.id}"]`) }
      const nb = addItem(OF.item, name); OF.said = nb ? `Saved to <b>${esc(nb.name)}</b>.` : limitSaid('That did not save. Try again.'); return drawOffer(nb ? `[data-bo="add"][data-id="${nb.id}"]` : null) }
  });
  document.addEventListener('submit', ev => { if (!OF.el || !ev.target.matches('[data-boform]')) return; ev.preventDefault(); const nb = addItem(OF.item, OF.el.querySelector('#boN').value); OF.said = nb ? `Saved to <b>${esc(nb.name)}</b>.` : limitSaid('Give the board a name.'); drawOffer(nb ? `[data-bo="add"][data-id="${nb.id}"]` : '#boN') });
  document.addEventListener('keydown', ev => { if (OF.el && ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeOffer() } }, true);
  addEventListener('resize', () => OF.el && place());
  // a new injury report can add a note to a saved line: the boards page and the Lab's board cards are drawn again
  document.addEventListener('fl:injuries', () => { if (window.flPages?.current?.() === 'boards') drawBoardsPage(); else if (window.flPages?.current?.() === 'lab') drawBoards() });
  window.flBoards = { list: live, all: () => L.boards, offer, add: addItem, make: makeBoard, flag: flagOf, image: boardImage, TEMPLATES };

  window.flLab = { open, recent: () => L.recent, boards: () => L.boards,
    // a saved comparison reopens with both players and its choices: { sport, a, b, stat, statB, win, preset, mode, venue, vs }
    compare: (a = {}) => { if (denied()) return window.flPages.show('lab'); if (show()) openTools('compare', a.who === 'one' ? { ...a, a: a.a || a.name } : a.a && a.b ? { sport: a.sport, a: a.a, b: a.b, stat: a.stat, statB: a.statB, win: a.win, preset: a.preset, mode: a.mode, venue: a.venue, vs: a.vs } : { sport: a.sport, name: a.name, stat: a.stat }) },
    trends: (a = {}) => { if (denied()) return window.flPages.show('lab'); if (show()) openTools('trends', { sport: a.sport, filters: a.filters }) } };
  addEventListener('hashchange', () => { L.unk = null });
  /* #/lab/watchlist and #/lab/slip are Lab pages that labdesk.js registers. With plain files (dist/ stale) it can run
     after this file has been asked for the address, so the older page (Boards, Parlays) takes over only once every
     script has run and the page is still not there; a page that registers in the meantime opens itself (flLabSub.add). */
  function fallBack(key, page) {
    const want = location.hash.replace(/\?.*$/, '');
    const go = () => { if (SUBS.has(key)) return; if (location.hash.replace(/\?.*$/, '') !== want || window.flPages?.current?.() !== 'lab') return; window.flPages.show(page) };
    const settle = () => setTimeout(go, 0);
    if (document.readyState === 'complete') settle(); else addEventListener('load', settle, { once: true });
  }
  window.flPages?.add('lab', { title: 'The Lab', render,
    onShow(el, arg) {
      // #/lab/explorer?sport=nba&stat=pts… (Prop Explorer's own address, propx.js) and the older #/lab/props
      const [a0, qs] = String(arg || '').split('?'), t0 = a0 === 'props' && SUBS.has('explorer') ? 'explorer' : a0;
      if (t0 && SUBS.has(t0)) { if (denied() !== !$('labAsk')) render(el); setSolo(false); setSub(t0, qs); return }
      if (SUB.key) setSub(null); L.subFromLab = false;
      // #/lab/player/<sport>/<name>?… and #/lab/team/…: the research itself (reload, a shared link, Back and Forward)
      const pa = parseAddr(location.hash);
      if (pa && t0 && /^(player|team)\//.test(t0)) { setSolo(false); if (denied() !== !$('labAsk')) render(el); bindAsk(); drawNav(); openAddr(pa); return }
      // the bare overview address with a player still open (Back from a player, the Overview tab): the overview again
      if (!t0) { L.shownAt = performance.now(); if (L.engine === 'lab' && !L.addrReplace && !isAddr(location.hash)) closeWs() }
      const unk = $('labUnk'), wrong = t0 && !KNOWN.has(t0); if (wrong) { L.unk = t0; L.unkArg = String(arg || '') }   // kept through a redraw of the same address (the app's cold-start refresh); any real move clears it
      if (unk) { unk.hidden = !wrong && !L.unk; if (!unk.hidden) { const t0 = L.unk; unk.textContent = `There’s no Lab page called “${t0}”. Here’s everything in the Lab.`; try { history.replaceState(history.state, '', location.pathname + location.search + '#/lab') } catch (e) { flLog('labpage', e) } } }
      if (t0 && !KNOWN.has(t0)) { setSolo(false); drawNav(); drawHub(); drawStart(); drawBoards(); if (L.picks == null) loadPicks(); return }
      // pages other threads will register (docs/lab-spec.md); until then their address opens today's closest tool
      const FALL = { matchups: 'matchup', streaks: 'trends' }, tl = t0 === 'explorer' ? 'props' : FALL[t0] || t0;
      if ((t0 === 'watchlist' || t0 === 'slip') && !SUBS.has(t0)) return fallBack(t0, t0 === 'watchlist' ? 'boards' : 'parlays');
      setTimeout(drawNav, 0);
      setSolo(tl === 'props'); if (tl !== 'props') L.soloFromLab = false;
      if (tl === 'props' && L.toolNow) { /* the tool button runs it at once, right after this */ }
      else if (tl === 'props' && window.flPropX?.fromAddress) { const o = window.flPropX.fromAddress(qs); setTimeout(() => runTool('props', { sport: o.sport, filters: qs ? o.filters : undefined, sort: o.sort }), 0) }
      else if (tl && TOOLS.some(t => t[0] === tl)) setTimeout(() => runTool(tl), 0); if (denied() !== !$('labAsk')) render(el); if (L.engine === 'classic') { try { const r = $('rs'); if (r) { r.hidden = false; S.rs.open = true } } catch (e) { flLog('labpage', e) } } bindAsk(); drawCast(); drawHub(); drawStart(); drawBoards(); if (L.picks == null) loadPicks() } });
  // old addresses: ?rs=1 and #research land on the Lab
  if (/[?&]rs=/.test(location.search) || location.hash === '#research') setTimeout(() => { history.replaceState(null, '', location.pathname); window.flPages.show('lab') }, 0);
})();
