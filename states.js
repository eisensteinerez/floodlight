/* Floodlight · states: one place for "this data is late or failed", and the placeholders shown while something loads.
   1. flFeedErr(source, info): the one failure recorder. Every outside feed this browser reads (ESPN scoreboards, tables,
      game and player pages, and our own /api feeds that pass an upstream through) is watched at fetch(), so the many
      per-sport loaders with an empty catch are covered without touching each one. A failure is kept per source with its
      URL, HTTP status (or "no answer"), time and the source's last good time; the console hears it once a minute.
   2. Retries: the caller hears a failure at once; behind it, at most two quiet retries per source a minute (2 s, then
      6 s) for a network error or a 5xx (a 4xx is our own request or a missing page, so it is not retried). Between
      them, and for 5 minutes after the last, the source rests: the app's own polling gets the last answer back without
      a request, until "Try again" (one request), a quiet retry that works, or the 5 minutes pass.
   3. One notice: the header's "Live · time" becomes an amber "Some data delayed" button; it opens a small panel naming
      each source in plain words, with "Try again". Raw upstream text stays in the console and on Trust and data.
   4. flStates.inline(text, attrs): the one-line state shown where the data would have been.
   5. flSkel.title(name): a heading's text, or a skeleton bar the height of the heading while the name is unknown.
      flSkel.failCard(what): "We couldn't load this player." with Try again and Close.
   6. flPrefetch: player answers read ahead and shared (Lab speed review, Dec 12).
      flPrefetch.player(sport, name)   warm the server for a player the person is likely to open (a row hovered or
                                       focused): one tiny GET ...&warm=1, at most once a minute per player, never on
                                       Save-Data or 2G, and not for a Free account until the server stops counting a
                                       warm-up as a Lab search (flPrefetch.warmIsFree, set by the server owner).
      flPrefetch.bind(root, sel, get)  the same on hover (after 150 ms) and keyboard focus of any `sel` inside root;
                                       get(el) -> { sport, name } or null. Returns a function that unbinds.
      flPrefetch.load(sport, name, o)  the answer itself, shared: callers asking for one player share one request, an
                                       answer is kept 2 minutes (memory, and sessionStorage for the last few), and
                                       o.signal aborts only this caller (the request stops when nobody waits for it).
                                       o: { fast, deep, stat, headers, signal, fresh }. Resolves to the JSON answer.
      flPrefetch.peek(sport, name)     the kept answer or null, at once (draw the header while the rest loads).
      flPrefetch.cancel(keep)          abort every player read in flight except the player `keep` ({sport, name}). */
(() => {
  const SLOW = 12000, SKEL = 8000, DEDUP = 60000, REST = 300000, BACKOFF = [2000, 6000], WINDOW = 60000;
  const { esc } = flCore;
  const hm = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const NAME = { nba: 'NBA', wnba: 'WNBA', nfl: 'NFL', nhl: 'NHL', mlb: 'MLB', 'college-football': 'College football', 'mens-college-basketball': 'College basketball',
    'womens-college-basketball': "Women's college basketball", atp: 'ATP', wta: 'WTA', ufc: 'UFC', all: 'Soccer' };
  const KIND = { scoreboard: 'scores', standings: 'table', summary: 'game details', athletes: 'player pages', statistics: 'league leaders', teams: 'team pages', news: 'news', rankings: 'rankings' };
  const leagueName = (sport, lg) => NAME[lg] || (sport === 'soccer' ? (typeof LG !== 'undefined' && LG[lg]?.name) || 'Soccer' : lg.replace(/[-.]/g, ' ').replace(/^./, c => c.toUpperCase()));

  /* which source a URL belongs to; null for anything that is not an outside feed (sign-in, pictures, our own data) */
  function sourceOf(url) {
    let u; try { u = new URL(url, location.href) } catch (e) { return null }
    if (/(^|\.)espn\.com$/.test(u.hostname) && !/espncdn/.test(u.hostname)) {
      const m = /\/sports\/([a-z-]+)\/([a-z0-9.\-_]+)\/([a-z]+)/.exec(u.pathname); if (!m) return { id: 'espn', name: 'Scores and stats', kind: 'espn' };
      const kind = KIND[m[3]] || 'data', name = `${leagueName(m[1], m[2])} ${kind}`;
      return { id: `espn:${m[1]}/${m[2]}/${m[3]}`, name, kind: m[3], sport: m[1], lg: m[2], espn: true };
    }
    if (u.origin !== location.origin || !u.pathname.startsWith('/api/')) return null;
    const p = u.pathname;
    if (p.startsWith('/api/fm/')) return { id: 'api:fm', name: 'Soccer league data', kind: 'scoreboard', sport: 'soccer' };
    if (/^\/api\/(bb|fb|hk|bs|tn|box|ufc)\/(day|cards|week)/.test(p)) { const k = p.split('/')[2]; return { id: 'api:' + k, sport: { bb: 'basketball', fb: 'football', hk: 'hockey', bs: 'baseball', tn: 'tennis', box: 'boxing', ufc: 'ufc' }[k], name: { bb: 'Basketball scores', fb: 'Football scores', hk: 'Hockey scores', bs: 'Baseball scores', tn: 'Tennis results', box: 'Boxing cards', ufc: 'UFC cards' }[k], kind: 'scoreboard' } }
    if (/^\/api\/(lab\/board|lab\/pool|markets|props\/)/.test(p)) return { id: 'api:lines', name: 'Player lines', kind: 'lines' };
    if (/^\/api\/(transfers|tm)\//.test(p)) return { id: 'api:moves', name: 'Transfers and moves', kind: 'moves' };
    if (p.startsWith('/api/kalshi/')) return { id: 'api:kalshi', name: 'Prediction market prices', kind: 'markets' };
    return null;
  }

  const SRC = new Map();   // id -> { id, name, kind, url, status, err, at, good, bad, until, tries: [times], said }
  const rec = s => { let r = SRC.get(s.id); if (!r) { r = { ...s, good: 0, bad: false, tries: [], said: 0, until: 0 }; SRC.set(s.id, r) } return r };
  let tick = 0; const changed = () => { cancelAnimationFrame(tick); tick = requestAnimationFrame(() => { paint(); try { document.dispatchEvent(new CustomEvent('fl:feeds')) } catch (e) { flLog('states', e) } }) };

  function flFeedErr(source, info = {}) {
    const s = typeof source === 'string' ? (SRC.get(source) || { id: source, name: source }) : source; const r = rec(s);
    Object.assign(r, { bad: true, url: info.url || r.url, status: info.status ?? null, err: info.error || '', detail: info.detail || '', at: info.at || Date.now(), slow: !!info.slow });
    if (Date.now() - r.said > DEDUP) { r.said = Date.now(); console.warn(`[feeds] ${r.name}: ${info.slow ? 'no answer yet' : info.status ? 'HTTP ' + info.status : info.error || 'failed'}${info.detail ? ' (' + info.detail + ')' : ''} · ${r.url || ''}`) }
    changed();
  }
  // the server answered with its last good copy because the source failed (relay.py sends X-FL-Stale): data is on
  // screen, so no retry and no rest, but the panel says how old it is
  function flFeedStale(s, url, savedAt) {
    const r = rec(s), was = r.bad && r.stale && r.good === savedAt;
    Object.assign(r, { bad: true, stale: true, slow: false, status: null, err: '', detail: '', url, at: Date.now(), good: savedAt, until: 0 }); r.tries = [];
    if (!was) { if (Date.now() - r.said > DEDUP) { r.said = Date.now(); console.warn(`[feeds] ${r.name}: serving the last good copy from ${new Date(savedAt).toISOString()} · ${url}`) } changed() }
  }
  function flFeedOk(s, url) { const r = rec(s); const was = r.bad; Object.assign(r, { bad: false, slow: false, stale: false, good: Date.now(), until: 0, url: url || r.url }); r.tries = []; if (was) changed() }

  /* the watch at fetch(): the many loaders keep their own code; this only notices, retries a little, and rests */
  const _fetch = window.fetch.bind(window);
  const paused = r => new Response(JSON.stringify({ error: 'paused' }), { status: r.status && r.status >= 400 ? r.status : 503, headers: { 'content-type': 'application/json', 'x-fl-paused': '1', 'retry-after': String(Math.max(1, Math.ceil((r.until - Date.now()) / 1000))) } });
  const retryable = st => !st || st >= 500 || st === 429;
  let manual = '';
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    const method = String(init?.method || (typeof input === 'object' && input?.method) || 'GET').toUpperCase();
    const s = method === 'GET' ? sourceOf(url) : null;
    if (!s) return _fetch(input, init);
    const r = rec(s), mine = manual === url; if (mine) manual = '';
    if (!mine && r.bad && !r.slow && r.until > Date.now() && r.url === url) return r.status ? Promise.resolve(paused(r)) : Promise.reject(new TypeError('Failed to fetch (resting)'));
    const signal = init?.signal || (typeof input === 'object' ? input?.signal : null);
    let slowT = setTimeout(() => { slowT = 0; flFeedErr(s, { url, slow: true }) }, SLOW);
    const settle = () => { if (slowT) clearTimeout(slowT); slowT = 0 };
    // the caller hears the failure at once (its own empty or slow state shows); the retries run quietly behind it,
    // and a retry that works tells the pages to draw again (fl:feedretry)
    const later = st => {
      if (mine || signal?.aborted || !retryable(st)) return;
      const now = Date.now(); r.tries = r.tries.filter(x => now - x < WINDOW); if (r.tries.length >= BACKOFF.length) return;
      const wait = BACKOFF[r.tries.push(now) - 1];
      setTimeout(() => { r.until = 0; _fetch(url, { credentials: init?.credentials }).then(res => {
        if (res.ok) { flFeedOk(s, url); try { document.dispatchEvent(new CustomEvent('fl:feedretry', { detail: { id: s.id, ok: true, auto: true } })) } catch (e) { flLog('states', e) } }
        else { flFeedErr(s, { url, status: res.status }); r.until = Date.now() + REST; later(res.status) } }, () => { flFeedErr(s, { url, error: 'no answer' }); r.until = Date.now() + REST; later(0) }) }, wait);
    };
    return _fetch(input, init).then(res => {
      settle();
      const old = res.ok && +res.headers.get('x-fl-stale');
      if (old) { flFeedStale(s, url, old * 1000); return res }
      if (res.ok || res.status === 304) { flFeedOk(s, url); return res }
      // our own sign-in and limits are not a feed being late, nor is a missing player or game page
      if ((!s.espn && (res.status === 401 || res.status === 403 || res.status === 404)) || (s.espn && res.status === 404 && !/scoreboard|standings/.test(s.kind))) return res;
      res.clone().text().then(t => flFeedErr(s, { url, status: res.status, detail: t.slice(0, 120) })).catch(() => flFeedErr(s, { url, status: res.status }));
      // our server said when to ask again (a source that turned us away, relay.py): rest until then, no quick retries
      const ra = +res.headers.get('retry-after') || 0;
      if (ra > 60) { r.until = Date.now() + ra * 1000; return res }
      r.until = Date.now() + REST; later(res.status); return res;
    }, err => {
      settle(); if (signal?.aborted || err?.name === 'AbortError') throw err;
      flFeedErr(s, { url, error: 'no answer' }); r.until = Date.now() + REST; later(0); throw err;
    });
  };

  /* "Try again": exactly one request to the address that failed; the pages hear fl:feedretry and draw again */
  function retry(id) {
    const r = SRC.get(id); if (!r?.url) return Promise.resolve(false);
    manual = r.url; r.until = 0;
    return window.fetch(r.url).then(res => res.ok).catch(() => false).then(ok => { try { document.dispatchEvent(new CustomEvent('fl:feedretry', { detail: { id, ok } })) } catch (e) { flLog('states', e) } paint(); return ok });
  }

  /* the words for one source, never the upstream's own text */
  const line = r => {
    const why = r.slow ? 'our source is taking longer than usual to answer' : r.stale ? 'our source isn’t answering right now' : r.status ? `our source returned an error (HTTP ${r.status})` : 'our source didn’t answer';
    return `${why}. ${r.good ? `Showing the last good data from ${hm(r.good)}.` : 'Nothing from it has loaded yet.'}`;
  };
  const bad = () => [...SRC.values()].filter(r => r.bad);

  /* the header notice and its panel */
  let btn, pop;
  function mount() {
    if (btn || !document.getElementById('sync')) return;
    const sync = document.getElementById('sync');
    btn = document.createElement('button'); btn.type = 'button'; btn.id = 'syncWarn'; btn.className = 'sync-warn'; btn.hidden = true;
    btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'feedPop');
    btn.innerHTML = '<i aria-hidden="true"></i><span>Some data delayed</span>';
    sync.before(btn);
    pop = document.createElement('div'); pop.id = 'feedPop'; pop.className = 'feed-pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-labelledby', 'feedPopH');
    document.body.appendChild(pop);
    btn.addEventListener('click', () => open(pop.hidden));
    pop.addEventListener('click', ev => { const b = ev.target.closest('[data-feedretry]'); if (b) { b.disabled = true; b.textContent = 'Trying…'; retry(b.dataset.feedretry).then(() => { if (!bad().length) open(false) }) } if (ev.target.closest('[data-feedclose]')) open(false, true) });
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !pop.hidden) { ev.preventDefault(); open(false, true) } });
    document.addEventListener('click', ev => { if (!pop.hidden && !pop.contains(ev.target) && !btn.contains(ev.target)) open(false) }, true);
    addEventListener('resize', () => !pop.hidden && place());
    paint();
  }
  function place() { const b = btn.getBoundingClientRect(); pop.style.top = Math.round(b.bottom + 8) + 'px'; pop.style.right = Math.max(12, Math.round(innerWidth - b.right)) + 'px' }
  function open(on, back) {
    if (!pop) return; pop.hidden = !on; btn.setAttribute('aria-expanded', String(on));
    if (on) { drawPop(); place(); pop.querySelector('h2')?.focus() } else if (back) btn.focus();
  }
  function drawPop() {
    const list = bad();
    pop.innerHTML = `<div class="feed-pop-top"><h2 id="feedPopH" tabindex="-1">Some data is delayed</h2><button type="button" class="feed-pop-x" data-feedclose aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      ${list.length ? `<ul>${list.map(r => `<li><p><b>${esc(r.name)}:</b> ${esc(line(r))}</p><button type="button" class="bt ghost sm" data-feedretry="${esc(r.id)}">Try again</button></li>`).join('')}</ul>` : '<p>Everything is answering again.</p>'}
      <p class="lb">Details for each source are on <a class="lk" href="#/status" data-page="status">Trust and data</a>.</p>`;
  }
  /* The header notice is for the page you are looking at: it shows only while this page itself is showing late or
     missing data (a "delayed" line, a slow state, a "last reading" stamp), not because some source this page does not
     need failed in the background. Every failure still shows in the panel and on Trust and data. */
  const STALE = '.fl-inline,.hm-slow,.hm-stamp,[data-fl-stale]';
  const viewStale = () => [...document.querySelectorAll(STALE)].some(e => e.getClientRects().length && !e.closest('[hidden],#feedPop'));
  function paint(page) {
    if (!btn) return;
    const on = bad().length > 0 && viewStale(); if (btn.hidden === on) btn.hidden = !on; document.getElementById('sync')?.classList.toggle('sync-off', on);
    if (!pop.hidden && !page) { const f = document.activeElement?.dataset?.feedretry; drawPop(); if (f) pop.querySelector(`[data-feedretry="${CSS.escape(f)}"]`)?.focus() }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  // what the page shows changes without a feed changing (a page opens, a list draws): check the line and the notice
  // again, at most once a frame (both return early when nothing changed, and the open panel is not redrawn from here,
  // so this does not feed itself)
  let seen = 0; new MutationObserver(() => { if (!btn || seen) return; seen = requestAnimationFrame(() => { seen = 0; paintLine(); paint(true) }) })
    .observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });

  /* the one-line state where the data would have been */
  const inline = (text, attrs = '', retryLabel = 'Try again') => `<div class="fl-inline" role="status"><span class="fl-inline-dot" aria-hidden="true"></span><p>${esc(text)}</p>${attrs ? `<button type="button" class="bt ghost sm" ${attrs}>${esc(retryLabel)}</button>` : ''}</div>`;
  // "Scores for this league are delayed. Showing the last update from 11:42 PM." for the sources of one sport
  const SPORT_OF = { mma: 'ufc' };
  function delayedFor(sport) { return bad().filter(r => r.kind === 'scoreboard' && (SPORT_OF[r.sport] || r.sport) === sport) }
  // the user asked to try again: let the next request through even while a source is resting
  const wake = () => SRC.forEach(r => { r.until = 0; r.tries = [] });
  /* the line above a sport's games when its scores are late */
  let lineEl;
  const GAME = '[data-ev],[data-bbgame],[data-fbgame],[data-hkgame],[data-bsgame],[data-tngame]';
  const gamesShowing = () => [...document.querySelectorAll(GAME)].some(e => e.getClientRects().length && !e.closest('[hidden],#sheet,.flpage,#hub'));
  function paintLine() {
    // the first row of the page grid, across every column (themes.css): placed after the league chips it took the games
    // column's cell, and on a wide screen the games fell into the competitions column under the rail
    if (!lineEl) { const c = document.getElementById('rail'); if (!c) return; lineEl = document.createElement('div'); lineEl.id = 'flDelay'; lineEl.hidden = true; c.before(lineEl);
      lineEl.addEventListener('click', ev => { const b = ev.target.closest('[data-delayretry]'); if (!b) return; b.disabled = true; b.textContent = 'Trying…';
        Promise.all(delayedFor(window.S?.sport).map(r => retry(r.id))).then(() => { lineEl.dataset.k = ''; paintLine() }) }) }
    // games on screen: the list's own "Scores as of 9:38 AM" stamp says how fresh they are, so no line, and never
    // "Nothing has loaded yet" above 57 matches. With nothing on screen, the line says what is late.
    // the cheap checks first: looking for a game row on screen measures the page (a phone spent 0.6 s on it while Home drew)
    const root = document.documentElement, late = root.classList.contains('sport-on') && !document.querySelector('.shell.stage') ? delayedFor(window.S?.sport) : [],   // not over a game or player page
      list = late.length && !gamesShowing() ? late : [];
    if (lineEl.hidden === !list.length && (!list.length || lineEl.dataset.k === list.map(r => r.id + r.good).join())) return;
    lineEl.dataset.k = list.map(r => r.id + r.good).join();
    lineEl.hidden = !list.length; if (!list.length) { lineEl.innerHTML = ''; return }
    const names = [...new Set(list.map(r => r.name.replace(/ scores$/, '')))], good = Math.max(...list.map(r => r.good || 0));
    const who = names.length === 1 && !/^(Soccer league data|Basketball|Football|Hockey|Baseball)/.test(names[0]) ? names[0] : 'this league';
    lineEl.innerHTML = inline(`Scores for ${who} are delayed. ${good ? `Showing the last update from ${hm(good)}.` : 'Nothing has loaded yet.'}`, 'data-delayretry');
  }
  new MutationObserver(() => paintLine()).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-sport'] });
  document.addEventListener('fl:feeds', () => paintLine());

  window.flFeedErr = flFeedErr;
  window.flFeeds = { sourceOf, ok: flFeedOk, err: flFeedErr, retry, wake, bad, list: () => [...SRC.values()], line, delayedFor, inline };

  /* placeholders: a heading's text, or a bar of its height while the name is not known yet */
  const flSkel = {
    title: (name, label = 'Loading') => name ? esc(name) : `<span class="skl fl-skh" aria-hidden="true"></span><span class="sr-only">${esc(label)}</span>`,
    failCard: (what = 'this player') => `<div class="card emp fl-fail" role="alert"><b>We couldn’t load ${esc(what)}.</b><p>The source didn’t answer in time. Nothing on your account changed.</p>
      <div class="cx-row"><button type="button" class="bt sm" data-skretry>Try again</button><button type="button" class="bt ghost sm" data-skclose>Close</button></div></div>`,
    /* a block's skeleton is allowed for `ms` from the first time it was drawn: flSkel.within('home:heat', redraw) is
       true until then, and calls redraw once when the time is up, so the block swaps to its empty state by itself
       instead of staying grey. flSkel.restart(key) when the user asks again. */
    within(key, redraw, ms = 8000) {
      let d = WAIT.get(key); if (!d) WAIT.set(key, d = { t0: Date.now(), timer: 0 });
      const left = ms - (Date.now() - d.t0); if (left <= 0) return false;
      if (!d.timer) d.timer = setTimeout(() => { d.timer = 0; try { redraw() } catch (e) { flLog('states', e) } }, left + 30);
      return true;
    },
    restart(key) { const d = WAIT.get(key); if (d) clearTimeout(d.timer); WAIT.delete(key) },
  };
  const WAIT = new Map();
  /* the name of whoever was just clicked, so a panel can show it before its data arrives */
  let hint = null;
  const NAMEISH = /^[\p{L}][\p{L}\p{M} .'’\-]{1,40}$/u;
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('[data-hint],[data-bbplayer],[data-fbplayer],[data-hkplayer],[data-bsplayer],[data-tnplayer]'); if (!t) return;
    const raw = (t.dataset.hint || t.querySelector('.nm span')?.textContent || t.textContent || '').replace(/\s+/g, ' ').trim();
    hint = { name: NAMEISH.test(raw) ? raw : '', data: { ...t.dataset }, at: Date.now() };
  }, true);
  flSkel.takeHint = () => { const h = hint && Date.now() - hint.at < 2500 ? hint : null; hint = null; return h };
  /* a panel waiting for its data: marks the panel busy, and after 8 s (or a failed read) says it failed */
  const REOPEN = {};
  flSkel.reopen = (type, fn) => { REOPEN[type] = fn };
  flSkel.wait = (v, ready) => {
    const sheet = document.getElementById('sheet');
    if (ready) { clearTimeout(v._skT); v._skT = 0; queueMicrotask(() => sheet?.removeAttribute('aria-busy')); return false }
    v._sk0 = v._sk0 || Date.now();
    const failed = !!v.err || Date.now() - v._sk0 >= SKEL;
    if (!failed && !v._skT) v._skT = setTimeout(() => { try { if (S.stack.includes(v) && typeof renderSheet === 'function') renderSheet() } catch (e) { flLog('states', e) } }, SKEL - (Date.now() - v._sk0) + 50);
    queueMicrotask(() => sheet?.setAttribute('aria-busy', String(!failed)));
    return failed;
  };
  document.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-skretry],[data-skclose]'); if (!b) return;
    const v = (() => { try { return S.stack[S.stack.length - 1] } catch (e) { return null } })();
    if (b.hasAttribute('data-skclose')) { if (typeof goBack === 'function' && S.stack.length > 1) goBack(); else if (typeof closeSheet === 'function') closeSheet(); return }
    if (!v) return; S.stack.pop(); wake();
    if (v.opener && Object.keys(v.opener).length) { const x = document.createElement('button'); x.type = 'button'; x.hidden = true; for (const [k, val] of Object.entries(v.opener)) x.dataset[k] = val; document.body.appendChild(x); x.click(); x.remove() }
    else if (REOPEN[v.type]) REOPEN[v.type](v);
    if (!S.stack.includes(v) && S.stack[S.stack.length - 1]?.type !== v.type && typeof renderSheet === 'function') renderSheet();
  });
  window.flSkel = flSkel;
  /* One empty state for every page (premium brief 17.4): a short plain line, an optional second line, and at most one
     action that fixes it ("No games match these filters." [Clear filters]). No icon, no illustration. The action is a
     secondary button carrying the page's own attributes, so the page's existing click handling does the work.
       flEmpty('No games match these filters.', { action: { label: 'Clear filters', attrs: 'data-lv="clear"' } })
       options: sub (second line), center (centred, for a whole page), panel (its own panel on the app background) */
  window.flEmpty = (text, o = {}) => `<div class="fl-empty${o.center ? ' fl-empty--center' : ''}${o.panel ? ' fl-empty--panel' : ''}"><p class="fl-empty__t">${esc(text)}</p>${o.sub ? `<p class="fl-empty__s">${esc(o.sub)}</p>` : ''}${o.action ? (o.action.href ? `<a class="fl-btn fl-btn--sm" href="${esc(o.action.href)}">${esc(o.action.label)}</a>` : `<button type="button" class="fl-btn fl-btn--sm" ${o.action.attrs || ''}>${esc(o.action.label)}</button>`) : ''}</div>`;

  /* 6. player answers read ahead and shared */
  const flPrefetch = (() => {
    const KEEP = 120000, WARM_EVERY = 60000, WARM_MAX = 8, STORE = 'fl.pp', STORE_N = 4;
    const mem = new Map(), warmed = new Map(), flights = new Map();
    let warmsThisMinute = [];
    const norm = n => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const keyOf = (sport, name, mode = '') => `${sport}|${norm(name)}${mode ? '|' + mode : ''}`;
    const url = (sport, name, extra = '') => `/api/lab/player?sport=${encodeURIComponent(sport)}&name=${encodeURIComponent(name)}${extra}`;
    const abortErr = () => { try { return new DOMException('Aborted', 'AbortError') } catch (e) { const x = new Error('Aborted'); x.name = 'AbortError'; return x } };
    const thrifty = () => { const c = navigator.connection; return !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) };
    // a Free account's Lab searches are counted per player per day on the server: a warm-up must not spend one
    const limited = () => { if (api.warmIsFree) return false; try { return !!(window.flPlan?.enforced?.() && !window.flEntitlements?.canUseUnlimitedLab?.()) } catch (e) { return true } };
    const saved = () => { try { return JSON.parse(sessionStorage.getItem(STORE) || '{}') } catch (e) { return {} } };
    function keep(k, d) {
      mem.set(k, { at: Date.now(), d }); if (mem.size > 30) mem.delete(mem.keys().next().value);
      try { const all = saved(); all[k] = { at: Date.now(), d }; Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(STORE_N).forEach(x => delete all[x]); sessionStorage.setItem(STORE, JSON.stringify(all)) }
      catch (e) { /* storage full or blocked: memory is enough */ }
    }
    function peek(sport, name, mode) {
      for (const k of mode ? [keyOf(sport, name, mode)] : [keyOf(sport, name, 'full'), keyOf(sport, name, 'fast')]) {
        const m = mem.get(k) || saved()[k]; if (m && Date.now() - m.at < KEEP) return m.d;
      }
      return null;
    }
    function player(sport, name, team) {
      if (!sport || !name || thrifty() || limited() || peek(sport, name)) return false;
      const k = keyOf(sport, name), now = Date.now();
      if (now - (warmed.get(k) || 0) < WARM_EVERY) return false;
      warmsThisMinute = warmsThisMinute.filter(t => now - t < 60000); if (warmsThisMinute.length >= WARM_MAX) return false;
      warmed.set(k, now); warmsThisMinute.push(now);
      _fetch(url(sport, name, '&warm=1' + (team ? '&team=' + encodeURIComponent(team) : '')), { credentials: 'same-origin', priority: 'low' }).catch(() => { /* a warm-up is a hint: nothing to tell anyone */ });
      return true;
    }
    function bind(root, sel, get) {
      if (!root) return () => {};
      let t = 0, on = null;
      const go = el => { let w = null; try { w = get(el) } catch (e) { flLog('states', e) } if (w?.sport && w?.name) player(w.sport, w.name, w.team) };
      const over = ev => { const el = ev.target.closest?.(sel); if (!el || el === on || !root.contains(el)) return; on = el; clearTimeout(t); t = setTimeout(() => go(el), 150) };
      const out = ev => { const el = ev.target.closest?.(sel); if (el && el === on && !el.contains(ev.relatedTarget)) { on = null; clearTimeout(t) } };
      const focus = ev => { const el = ev.target.closest?.(sel); if (el && root.contains(el)) go(el) };
      root.addEventListener('pointerover', over); root.addEventListener('pointerout', out); root.addEventListener('focusin', focus);
      return () => { clearTimeout(t); root.removeEventListener('pointerover', over); root.removeEventListener('pointerout', out); root.removeEventListener('focusin', focus) };
    }
    function load(sport, name, o = {}) {
      const mode = o.fast && !o.deep ? 'fast' : 'full', k = keyOf(sport, name, mode);
      if (!o.fresh) { const have = peek(sport, name, mode) || (mode === 'fast' ? peek(sport, name, 'full') : null); if (have) return Promise.resolve(have) }
      let f = flights.get(k);
      if (!f) {
        const ac = new AbortController();
        const extra = (mode === 'fast' ? '&fast=1' : o.deep ? '&deep=1' : '') + (o.stat ? '&stat=' + encodeURIComponent(o.stat) : '');
        f = { ac, waiting: 0, p: null };
        f.p = _fetch(url(sport, name, extra), { credentials: 'same-origin', headers: o.headers || {}, signal: ac.signal })
          .then(async r => {
            const d = await r.json().catch(() => ({ error: 'The server sent something unexpected.' }));
            if (!r.ok) { const e = new Error(d.error || 'Something went wrong.'); Object.assign(e, { status: r.status, need: d.need, source: d.source, retryAfter: d.retryAfter }); throw e }
            return d;
          })
          .then(d => { keep(k, d); if (mode === 'full' && !(d.partial || []).length) keep(keyOf(sport, name, 'fast'), d); return d })
          .finally(() => { if (flights.get(k) === f) flights.delete(k) });
        f.p.catch(() => { /* each caller hears the failure through its own promise */ });
        flights.set(k, f);
      }
      f.waiting++;
      const leave = () => { f.waiting--; if (f.waiting <= 0 && flights.get(k) === f) { f.ac.abort(); flights.delete(k) } };
      if (!o.signal) return f.p.finally(() => { f.waiting-- });
      if (o.signal.aborted) { leave(); return Promise.reject(abortErr()) }
      return new Promise((res, rej) => {
        let done = false;
        const stop = () => { if (done) return; done = true; leave(); rej(abortErr()) };
        o.signal.addEventListener('abort', stop, { once: true });
        f.p.then(d => { if (!done) { done = true; f.waiting--; o.signal.removeEventListener('abort', stop); res(d) } },
          e => { if (!done) { done = true; f.waiting--; o.signal.removeEventListener('abort', stop); rej(e) } });
      });
    }
    function cancel(keepWho) {
      const mine = keepWho ? `${keepWho.sport}|${norm(keepWho.name)}|` : null;
      for (const [k, f] of flights) if (!mine || !k.startsWith(mine)) { f.ac.abort(); flights.delete(k) }
    }
    const api = { player, bind, load, peek, cancel, warmIsFree: true };
    return api;
  })();
  window.flPrefetch = flPrefetch;
})();
