/* Floodlight · the address table: every address a person can type, bookmark or share, and what it opens.
   Loaded before the page scripts, so a sport address is in place before any of them reads the remembered sport
   (fl.sport is only the default when the address is empty). Full pages (#/predictions, #/lab, …) still belong to
   pages.js; this file adds the sports, the Lab tools, the old names for Pick history, and a "not found" page.
     #/soccer #/football #/basketball #/baseball #/hockey #/tennis #/ufc #/boxing #/college-football #/college-basketball
       optional: #/soccer/league/<slug>, #/soccer/date/YYYY-MM-DD
     #/lab/props #/lab/compare #/lab/matchup #/lab/trends   (pages.js passes the tool to the Lab page)
     #/lab/explorer?sport=nba&stat=pts…   Prop Explorer with its filters (propx.js)
     #/match/<id> (a soccer match) · #/match/<sport>/<id> (a game in the match centre)
     #/player/<league>/<name>-<id>   a player's full page: #/player/nba/lebron-james-1966, #/player/soccer/…, #/player/ufc/…
     #/record #/track-record #/trackrecord #/pick-history  ->  #/history (Track record, what the app's own links use)
     #/home  ->  Home (old links; Home's own address is the empty one)
   Addresses owned elsewhere are left alone: #/go/… (search.js), #/join/… (access.js), #/lab?px=… (propx.js).
   #/player/… is written here and opened by search.js, the same way as a search result, so Back and Close behave alike.
   flRoutes.table lists every row: { address, opens, nav, title, shareable, access }. */
(function () {
  const SPORTS = {   // address -> [sport, league chosen first, the sport-bar chip, title]
    soccer: ['soccer', null, 'soccer', 'Soccer'], football: ['football', 'nfl', 'football', 'Football'],
    basketball: ['basketball', 'nba', 'basketball', 'Basketball'], baseball: ['baseball', null, 'baseball', 'Baseball'],
    hockey: ['hockey', null, 'hockey', 'Hockey'], tennis: ['tennis', null, 'tennis', 'Tennis'], ufc: ['ufc', null, 'ufc', 'UFC'],
    boxing: ['boxing', null, 'boxing', 'Boxing'], 'college-football': ['football', 'fbs', 'cfb', 'College football'],
    'college-basketball': ['basketball', 'cbb', 'cbb', 'College basketball'],
  };
  const SPORT_ALIAS = { nfl: 'football', nba: 'basketball', mlb: 'baseball', nhl: 'hockey', mma: 'ufc', cfb: 'college-football', cbb: 'college-basketball', ncaaf: 'college-football', ncaab: 'college-basketball', 'american-football': 'football' };
  const PAGE_ALIAS = { record: 'history', 'track-record': 'history', trackrecord: 'history', 'pick-history': 'history', 'pick-record': 'history' };
  const LAB_TOOLS = ['props', 'explorer', 'compare', 'matchup', 'trends', 'matchups', 'streaks', 'splits', 'watchlist', 'slip'];   // matchups … slip: Lab pages (docs/lab-spec.md)   // explorer: the Prop Board with its filters, #/lab/explorer?sport=nba&stat=pts
  const OWNED_ELSEWHERE = new Set(['go', 'join', 'search', 'player']);   // #/search/<name>: search.js; #/player/…: written below, opened by search.js
  const LG_KEY = { football: 'fl.fbLg', basketball: 'fl.bbLg' };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch(e) { /* storage blocked (private browsing): carry on without it */ } };
  const parse = (h = location.hash) => { const m = /^#\/([a-z0-9-]+)(?:\/([^?]*))?$/.exec(h || ''); return m ? { name: m[1], rest: m[2] ? decodeURIComponent(m[2]) : '' } : null };
  const sportOf = name => SPORTS[name] ? name : SPORT_ALIAS[name] || null;
  const replace = h => { if (location.hash !== h) try { history.replaceState(history.state, '', location.pathname + location.search + h) } catch(e) { /* the address can't change here (a sandboxed frame): the page still works */ } };

  /* 0. "#/" is Home, the same as no hash at all. Left as it was it matched no route, so the last sport's scoreboard
     showed with no Home on it (live review of v1.81). Cleared before anything else reads the address; later, a link
     or a typed "#/" opens Home. */
  const bare = () => location.hash === '#/';
  if (bare()) replace('');
  addEventListener('hashchange', () => { if (!bare()) return; replace('');
    try { window.flPages?.current?.() && window.flPages.hide({ fromHash: true }); title(''); window.flHub?.show?.() } catch (e) { flLog('routes', e) } });

  /* 1. before anything else reads it: a sport address decides the sport */
  const first = parse();
  const firstSport = first && sportOf(first.name);
  if (firstSport) { const [sp, lg] = SPORTS[firstSport]; put('fl.sport', sp); if (lg && LG_KEY[sp]) put(LG_KEY[sp], lg) }
  if (first?.name === 'match' && first.rest && !first.rest.includes('/')) put('fl.sport', 'soccer');   // a shared soccer match

  // the address of the sport on screen (college leagues get their own)
  function sportAddress() {
    try { const sp = S.sport || 'soccer'; if (sp === 'football' && S.fb?.lg === 'fbs') return '#/college-football'; if (sp === 'basketball' && S.bb?.lg === 'cbb') return '#/college-basketball'; return '#/' + sp } catch (e) { return '' }
  }
  function title(t) { document.title = t ? t + ' · Floodlight' : 'Floodlight' }

  // open a sport address (also used for Back and Forward)
  function openSport(name, rest) {
    const [sp, lg, , label] = SPORTS[name];
    try { window.flHub?.on?.() && window.flHub.hide() } catch (e) { flLog('routes', e) }
    try { window.flPages?.current?.() && window.flPages.hide({ fromHash: true }) } catch (e) { flLog('routes', e) }
    try {
      if (lg && sp === 'football' && S.fb) { S.fb.lg = lg; S.fb.view = 'games'; put('fl.fbLg', lg) }
      if (lg && sp === 'basketball' && S.bb) { S.bb.lg = lg; S.bb.view = 'games'; put('fl.bbLg', lg) }
      if (typeof setSport === 'function' && (S.sport !== sp || lg)) setSport(sp);
    } catch (e) { console.warn('route', e) }
    const [kind, val] = (rest || '').split('/');
    try {
      if (sp === 'soccer' && kind === 'league' && val && typeof openLeague === 'function') openLeague(val, true);
      if (sp === 'soccer' && kind === 'date' && /^\d{4}-\d\d-\d\d$/.test(val || '') && typeof goToDate === 'function') goToDate(new Date(val + 'T12:00:00'));
    } catch (e) { console.warn('route', e) }
    replace('#/' + name + (rest ? '/' + rest : ''));
    title(label);
    return true;
  }

  /* an open match has its own address, to share or bookmark: #/match/<id> for soccer (ESPN's event id) and
     #/match/<sport>/<id> for a game in the match centre. Closing it puts back the address it was opened from. */
  let beforeMatch = null, matchPushed = false, matchLeaving = false;
  const isMatchAddr = h => /^#\/match\//.test(h || '');
  /* Opening a match from a list is a step forward in history (Dec 9: it used to replace the list's entry, so the
     browser's Back left the list altogether). Back closes the match; closing it with its own button steps back the
     same way. Going from one match to another, or arriving on a shared link, keeps the one entry. */
  function matchShown(sport, id) {
    if (!id || OWNED_ELSEWHERE.has((parse() || {}).name)) return;   // a search result (#/go/…) keeps its own address
    const h = sport === 'soccer' ? `#/match/${encodeURIComponent(id)}` : `#/match/${sport}/${encodeURIComponent(id)}`;
    if (location.hash === h) return;
    if (isMatchAddr(location.hash)) return replace(h);
    beforeMatch = location.hash;
    try { history.pushState({ flMatch: 1 }, '', location.pathname + location.search + h); matchPushed = true } catch(e) { replace(h) }   // the address can't change here (a sandboxed frame): the page still works
  }
  function matchClosed() {
    if (!isMatchAddr(location.hash)) return;
    if (matchPushed && history.state?.flMatch) { matchPushed = false; beforeMatch = null; matchLeaving = true; history.back(); return }
    const back = beforeMatch != null ? beforeMatch : sportAddress(); beforeMatch = null; matchPushed = false;
    try { history.replaceState(history.state, '', location.pathname + location.search + (back || '')) } catch(e) { /* the address can't change here (a sandboxed frame): the page still works */ }
  }
  addEventListener('popstate', () => {
    if (matchLeaving) { matchLeaving = false; return }                       // our own step back: the match is already closed
    if (isMatchAddr(location.hash)) { if (history.state?.flMatch) matchPushed = true; return }   // Forward, back onto a match
    if (!matchPushed) return;
    matchPushed = false; beforeMatch = null;
    try { if (isGame(S.stack?.[0]?.type) && typeof closeSheet === 'function') closeSheet(true); window.flMC?.close?.() } catch (e) { flLog('routes', e) }   // Back from a match: close it (the sport's page, or the match centre)
  });
  /* every game, not only soccer's, opens as a full page with its own address. Each sport's game view (its own file)
     is the page; a game the sport page doesn't list (an old link, a game from another day) falls back to the match
     centre, which reads Home's list of today's games. */
  const GAME_TYPES = { bbgame: 'basketball', fbgame: 'football', hkgame: 'hockey', bsbgame: 'baseball', tngame: 'tennis' };
  const GAME_OPEN = {   // the sport's own "open this game" (a no-op until its list has the game)
    basketball: id => typeof openBbGame === 'function' && openBbGame(id), football: id => typeof openFbGame === 'function' && openFbGame(id),
    hockey: id => typeof openHkGame === 'function' && openHkGame(id), tennis: id => typeof openTnGame === 'function' && openTnGame(id),
    baseball: id => typeof openBsGame === 'function' && openBsGame(id) };
  const isGame = type => !!GAME_TYPES[type] || type === 'match';
  function openMatch(rest) {
    const [a, b] = String(rest || '').split('/'), sport = b ? a : 'soccer', id = b || a; if (!id) return false;
    try { window.flHub?.on?.() && window.flHub.hide() } catch (e) { flLog('routes', e) }
    try { window.flPages?.current?.() && window.flPages.hide({ fromHash: true }) } catch (e) { flLog('routes', e) }
    if (sport === 'soccer') {
      try { if (typeof setSport === 'function' && S.sport !== 'soccer') setSport('soccer'); if (typeof select === 'function') select(id) } catch (e) { console.warn('route', e) }
      title('Match'); return true;
    }
    // the sport's own game page first, once its list has loaded; then the match centre, which opens a game from Home's
    // list of today's games. Wait for either (up to 10 s). Baseball loads a game it doesn't list by its id, so it is
    // asked once.
    const own = GAME_OPEN[sport], addr = location.hash, opened = () => isGame(S.stack?.[0]?.type) && String(S.stack[0].id) === String(id);
    if (own) try { if (typeof setSport === 'function' && S.sport !== sport) setSport(sport); if (location.hash !== addr) replace(addr) } catch (e) { flLog('routes', e) }
    let asked = false;
    const t0 = Date.now(), go = () => {
      if (own && (sport !== 'baseball' || !asked)) { asked = true; try { own(id) } catch (e) { flLog('routes', e) } if (opened()) return }
      if (opened()) return;
      if ((!own || Date.now() - t0 > 4000) && window.flMC?.open?.({ sport, id })) return;
      if (Date.now() - t0 < 10000) setTimeout(go, 400) };
    go();
    title('Match'); return true;
  }

  /* a player's page has a clean address: #/player/<league>/<name>-<id>. The league says which sport's page opens it
     (each sport's own file: basketball.js, football.js, …); the id at the end is what loads; the name is for people.
     A player opened from anywhere gets the address; closing the player puts back the address it was opened from. */
  const PLAYER_TYPES = {   // sheet view type -> [sport, the attribute that opens it, the league attribute]
    bbplayer: ['basketball', 'bbplayer', 'bbl'], fbplayer: ['football', 'fbplayer', 'fbl'], hkplayer: ['hockey', 'hkplayer', 'hkl'],
    bsbplayer: ['baseball', 'bsplayer', 'bsl'], player: ['soccer', 'player', null], ufcfighter: ['ufc', 'ufcfighter', null] };
  const LEAGUES_OF = () => ({ basketball: window.BBL || (typeof BBL !== 'undefined' ? BBL : {}), football: typeof FBL !== 'undefined' ? FBL : {}, hockey: typeof HKL !== 'undefined' ? HKL : {}, baseball: typeof BSL !== 'undefined' ? BSL : {} });
  const slug = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const isPlayerAddr = h => /^#\/player\//.test(h || '');
  function playerHref(type, id, lg, name) {
    const T = PLAYER_TYPES[type]; if (!T || !id || !/^[a-z0-9]+$/i.test(String(id))) return '';
    const seg = T[0] === 'soccer' || T[0] === 'ufc' ? T[0] : lg; if (!seg) return '';
    const s = slug(name); return `#/player/${seg}/${s ? s + '-' : ''}${encodeURIComponent(id)}`;
  }
  // a search result -> its address, or '' to keep #/go/
  function playerHrefOf(it) {
    const a = it?.attrs || {};
    for (const [type, [sp, attr, lgAttr]] of Object.entries(PLAYER_TYPES)) if (it.sp === sp && a[attr] != null && (!lgAttr || a[lgAttr])) return playerHref(type, a[attr], lgAttr ? a[lgAttr] : '', it.title);
    return '';
  }
  // #/player/nba/lebron-james-1966 -> the item search.js opens: { kind, sp, id, title, attrs }
  function playerItem(h) {
    const m = /^#\/player\/([a-z0-9.-]+)\/(?:(.*)-)?([a-z0-9]+)$/i.exec(h || ''); if (!m) return null;
    const [, seg, name, id] = m, L = LEAGUES_OF(), title = (name || '').split('-').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
    if (seg === 'soccer') return { kind: 'player', sp: 'soccer', id, title, attrs: { player: id } };
    if (seg === 'ufc') return { kind: 'fighter', sp: 'ufc', id, title, attrs: { ufcfighter: id } };
    for (const [type, [sp, attr, lgAttr]] of Object.entries(PLAYER_TYPES)) if (lgAttr && L[sp]?.[seg]) return { kind: 'player', sp, id, title, attrs: { [attr]: id, [lgAttr]: seg } };
    return null;
  }
  // the sheet drew a view (soccer.js syncStage): a player gets its address as a step in history, so Back closes the
  // player; anything else puts back the address from before. A search result has already written the address.
  let beforePlayer = null, pushed = false, shownT = 0;
  const leave = () => { const back = beforePlayer; beforePlayer = null; if (pushed && history.state?.flPlayer) { pushed = false; history.back() } else { pushed = false; replace(back || '') } };
  function sheetShown(v) {
    clearTimeout(shownT);
    shownT = setTimeout(() => {   // after the draw, so the name on the page is the one in the address
      // a game (basketball, football, hockey, baseball, tennis): #/match/<sport>/<id>, like soccer's matches. Back
      // from a player opened in the game puts the game's address back first.
      if (v && GAME_TYPES[v.type] && S.stack?.[0] === v) {
        const show = () => S.stack?.[0] === v && matchShown(GAME_TYPES[v.type], v.id);
        if (isPlayerAddr(location.hash) && beforePlayer != null) { leave(); setTimeout(show, 80) } else show();
        return;
      }
      if (!v || !PLAYER_TYPES[v.type]) { if (isPlayerAddr(location.hash) && beforePlayer != null && !S.stack?.some(x => PLAYER_TYPES[x.type])) leave(); return }
      if (!S.stack?.includes(v)) return;
      const shown = document.querySelector('#sheet .pfh-name, #sheet .hero h3, #sheet h1')?.textContent?.trim() || '';
      const name = v.bio?.displayName || v.data?.name || (/^Loading|^\s*$/.test(shown) ? '' : shown) || v.hint || '';
      const h = playerHref(v.type, v.id, v.lg, name); if (!h) return;
      if (name) title(name);
      if (location.hash === h) return;
      if (isPlayerAddr(location.hash) || OWNED_ELSEWHERE.has((parse() || {}).name)) return replace(h);
      beforePlayer = location.hash || ''; pushed = true;
      try { history.pushState({ flPlayer: 1 }, '', location.pathname + location.search + h) } catch (e) { pushed = false; replace(h) }
    }, 0);
  }
  function playerClosed() {
    clearTimeout(shownT);
    if (!isPlayerAddr(location.hash) || beforePlayer == null) return;   // opened from a search result: search.js steps back
    leave();
  }
  // Back from a player we gave an address: close the player (quietly: the address is already right)
  addEventListener('popstate', () => {
    if (!pushed || isPlayerAddr(location.hash)) return;
    pushed = false; beforePlayer = null;
    try {   // one step: back to the match or team the player was opened from, or the page under it
      const st = S.stack || [], top = st[st.length - 1]; if (!top || !PLAYER_TYPES[top.type]) return;
      if (st.length > 1 && typeof goBack === 'function') goBack(); else if (typeof closeSheet === 'function') closeSheet(true);
    } catch (e) { flLog('routes', e) }
  });

  /* 2. what pages.js asks when an address names no page of its own. true = handled. */
  function handle(name, rest) {
    if (OWNED_ELSEWHERE.has(name)) return false;
    if (name === 'match') return openMatch(rest);
    const sp = sportOf(name);
    if (sp) return openSport(sp, rest);
    // #/home (an old link): Home, at its own address, which is the empty one
    if (name === 'home' && window.flHub?.show) { try { window.flPages?.current?.() && window.flPages.hide({ fromHash: true }) } catch (e) { flLog('routes', e) } replace(''); title(''); window.flHub.show(); return true }
    if (PAGE_ALIAS[name] && window.flPages) { replace('#/' + PAGE_ALIAS[name]); return window.flPages.show(PAGE_ALIAS[name], undefined, { fromHash: true }) }
    if (!window.flPages || !booted) return false;
    return window.flPages.show('notfound', undefined, { fromHash: true });
  }

  /* 3. the "not found" page: never the previous screen */
  const NF = `<div class="nf"><h1 class="pg-title" id="nfH" tabindex="-1">We can't find that page</h1><p class="lb">The address may be old or mistyped.</p>
    <p class="nf-go"><button type="button" class="bt" data-shell="home">Go to Home</button><button type="button" class="bt ghost" data-page="predictions">Open Predictions</button>
    <button type="button" class="bt ghost" data-page="lab">Open the Lab</button><button type="button" class="bt ghost" data-page="history">See the track record</button></p></div>`;
  let booted = false;
  function boot() {
    if (booted) return; booted = true;
    window.flPages?.add('notfound', { title: 'Page not found', render(el) { el.innerHTML = NF }, onShow() { title('Page not found'); setTimeout(() => document.getElementById('nfH')?.focus(), 0) } });
    const p = parse();
    if (p && firstSport && p.name === first.name) { const name = sportOf(p.name); replace('#/' + name + (p.rest ? '/' + p.rest : '')); title(SPORTS[name][3]); if (p.rest) openSport(name, p.rest); return }
    if (p && !window.flPages?.current?.() && !(window.flPages?.has?.(p.name))) handle(p.name, p.rest);
  }
  document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0));

  /* 4. the address follows the screen: a sport chosen from the bar gets its own address (Back returns to the last
     one), and going Home clears it. A page that just closed has already left an entry, so that one is replaced. */
  let pageLeftAt = 0, hubWasOn = false;
  // a sport chip is pressed: note whether Home was on screen before setSport hides it
  document.addEventListener('click', e => { if (e.target.closest?.('button[data-sport]')) hubWasOn = !!window.flHub?.on?.() }, true);
  document.addEventListener('fl:page', e => { if (!e.detail?.name) pageLeftAt = Date.now() });
  function sportChosen() {
    const want = sportAddress(); if (!want || location.hash === want) return;
    // replace the empty entry a page just left behind (pages.js pushes it), or a bare first load with no Home on screen;
    // coming from Home it is a step forward, so Back returns to Home
    const fresh = Date.now() - pageLeftAt < 400 || (!location.hash && !hubWasOn);
    try { if (fresh) history.replaceState(null, '', location.pathname + location.search + want); else history.pushState(null, '', location.pathname + location.search + want) } catch(e) { /* the address can't change here (a sandboxed frame): the page still works */ }
    hubWasOn = false; title(SPORTS[want.slice(2)]?.[3]);
    // pushState fires no hashchange: tell the sport files the address changed (soccer.js reads FotMob on arriving at Soccer)
    try { document.dispatchEvent(new CustomEvent('fl:address', { detail: { hash: want } })) } catch (e) { /* old browser: the address still changed */ }
  }
  function homeShown() { if (sportOf(parse()?.name || '')) { try { history.pushState(null, '', location.pathname + location.search) } catch(e) { /* the address can't change here (a sandboxed frame): the page still works */ } title('') } }

  const table = [
    ...Object.entries(SPORTS).map(([k, [sp, lg, chip, label]]) => ({ address: '#/' + k, opens: `${label} (the ${chip} chip${lg ? `, ${lg} league first` : ''})`, nav: chip, title: label + ' · Floodlight', shareable: true, access: 'live' })),
    { address: '#/match/<id>', opens: 'A soccer match, open (ESPN event id)', nav: 'soccer', title: 'Match · Floodlight', shareable: true, access: 'live' },
    { address: '#/match/<sport>/<id>', opens: 'A game in the match centre', nav: '', title: 'Match · Floodlight', shareable: true, access: 'live' },
    { address: '#/player/<league>/<name>-<id>', opens: "A player's full page (basketball, football, hockey, baseball, soccer, UFC)", nav: '', title: '<name> · Floodlight', shareable: true, access: 'live' },
    ...LAB_TOOLS.map(t => ({ address: '#/lab/' + t, opens: `The Lab, ${t} tool`, nav: 'lab', title: 'The Lab · Floodlight', shareable: true, access: 'lab' })),
    ...Object.keys(PAGE_ALIAS).map(a => ({ address: '#/' + a, opens: 'Track record (#/history)', nav: 'pred', title: 'Track record · Floodlight', shareable: true, access: 'predictions' })),
    { address: '#/home', opens: 'Home (the empty address)', nav: 'home', title: 'Floodlight', shareable: true, access: 'everyone' },
    { address: '#/<anything else>', opens: 'Not found page', nav: '', title: 'Page not found · Floodlight', shareable: false, access: 'everyone' },
  ];
  // Back to an empty address: Home, the same as opening the site
  function home() { try { if (window.flHub && !window.flHub.on() && JSON.parse(localStorage.getItem('fl.hubLanding') ?? 'true') !== false) window.flHub.show() } catch(e) { /* storage blocked (private browsing): carry on without it */ } }
  document.addEventListener('DOMContentLoaded', () => setTimeout(() => { const H = window.flHub; if (!H || H._routed) return; const s = H.show; H.show = function () { const r = s.apply(this, arguments); homeShown(); return r }; H._routed = true }, 0));
  window.flRoutes = { home, table, handle, matchShown, matchClosed, isGame, sheetShown, playerClosed, playerHref, playerHrefOf, playerItem, isPlayerAddr, parse, sportOf, sportChosen, homeShown, sportAddress, LAB_TOOLS, SPORTS, PAGE_ALIAS };
})();
