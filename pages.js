/* Floodlight · full pages that are not a sport: Settings, the guide, Predictions, Transfer window, Members.
   A page is a <section class="flpage"> inside the main column. While one is showing, the sport lists are hidden
   (the same way Home hides them) and the address ends in #/name, so Back and a shared link both work.
   Other files add a page with flPages.add(name, { title, render(el, arg), onShow(el, arg), onHide() }). */
(() => {
  const root = document.documentElement, defs = new Map(), els = new Map();
  let cur = null, lastFocus = null;
  const shell = () => document.querySelector('.shell');
  function host(name) {
    if (els.has(name)) return els.get(name);
    const s = document.createElement('section'); s.className = 'flpage'; s.id = 'pg-' + name; s.hidden = true; s.tabIndex = -1;
    s.setAttribute('aria-label', defs.get(name)?.title || name); shell()?.prepend(s); els.set(name, s); return s;
  }
  // a page that belongs to a service a member does not have opens the "Ask your admin" page in its place
  const NEEDS = { lab: 'lab', predictions: 'predictions', transfers: 'transfers', live: 'live', parlays: 'predictions', history: 'predictions', injuries: 'predictions', boards: 'lab' };
  /* Pages whose code is loaded on first use (tools/build.mjs LAZY): the Lab, Prop Explorer, the Lab tools and boards, Predictions.
     The built page lists their bundle in window.FL_LAZY instead of loading it up front; it is fetched when one of these
     pages is opened, or once the browser is idle after the first screen. Unbundled, everything is already loaded. */
  const LAZY = { lab: 'labpage', boards: 'labpage', board: 'labpage', predictions: 'predpage', transfers: 'transfers' };   // transfers: lazy since v3 (Dec 13) to keep the first load under budget; Home's wire, profiles and recent.js wait for it
  const lazyState = new Map();
  /* the Lab's player line card reads Predictions' grade and warnings (linecard.js), so its code comes first; both are
     added at once and run in order */
  const FIRST = { labpage: 'predpage' };
  function flLazy(group) {
    const src = window.FL_LAZY?.[group];
    if (!src) return Promise.resolve();
    if (FIRST[group] && !lazyState.has(group)) flLazy(FIRST[group]);
    if (!lazyState.has(group)) lazyState.set(group, new Promise(res => {
      const sc = document.createElement('script'); sc.src = src; sc.async = false;
      sc.onload = () => { res(true); document.dispatchEvent(new CustomEvent('fl:lazy', { detail: { group } })) }; sc.onerror = () => { lazyState.delete(group); res(false) };
      document.head.appendChild(sc);
    }));
    return lazyState.get(group);
  }
  flLazy.waiting = name => !defs.has(name) && !!LAZY[name] && !!window.FL_LAZY?.[LAZY[name]];
  window.flLazy = flLazy;
  // callers that open the Lab before its code is in (search, profiles, Home) get it loaded first
  if (window.FL_LAZY?.labpage && !window.flLab) {
    const later = fn => (...a) => flLazy('labpage').then(() => window.flLab?.[fn] && !window.flLab[fn].stub && window.flLab[fn](...a));
    window.flLab = { open: later('open'), compare: later('compare'), trends: later('trends'), recent: () => [], boards: () => [] };
    for (const k of ['open', 'compare', 'trends']) window.flLab[k].stub = true;
  }
  /* Once the first screen is in, Predictions' code runs when the browser is idle (players' line cards anywhere read its
     grades and warnings). The Lab's code (130 KB) is only downloaded: running it while Home drew cost a phone about
     0.4 s of blocked taps (Lighthouse, Dec 9). It runs at the reader's first tap, key or focus (the search box), or
     after 10 s, so a Lab page opened later is still instant. */
  const IDLE_RUN = ['predpage', 'transfers'];
  const idle = () => {
    const ric = window.requestIdleCallback || (f => setTimeout(f, 1200));
    ric(() => IDLE_RUN.forEach(flLazy), { timeout: 4000 });
    for (const [g, src] of Object.entries(window.FL_LAZY || {})) { if (IDLE_RUN.includes(g)) continue; const l = document.createElement('link'); l.rel = 'prefetch'; l.as = 'script'; l.href = src; document.head.appendChild(l) }
    let gone = false; const go = () => { if (gone) return; gone = true; for (const e of ['pointerdown', 'keydown', 'focusin']) removeEventListener(e, go, true); ric(() => Object.keys(window.FL_LAZY || {}).forEach(flLazy), { timeout: 1500 }) };
    for (const e of ['pointerdown', 'keydown', 'focusin']) addEventListener(e, go, { capture: true, passive: true });
    setTimeout(go, 10000);
  };
  if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });

  function show(name, arg, opts = {}) {
    if (NEEDS[name] && window.flAccess && !window.flAccess.has(NEEDS[name]) && defs.has('noaccess')) { arg = NEEDS[name]; name = 'noaccess' }
    if (flLazy.waiting(name)) { wait(name); flLazy(LAZY[name]).then(ok => { if (waitFor !== name) return; unwait(); if (ok && defs.has(name)) show(name, arg, opts) }); return true }
    unwait();
    const d = defs.get(name); if (!d) return false;
    if (d.guard && d.guard(arg) === false) {
      // an admin page opened by its address by someone who isn't one: say so on the page, never a silent nothing
      if (opts.fromHash && d.adminOnly && window.S?.meChecked && defs.has('adminonly')) return show('adminonly', d.adminOnly, opts);
      return false;
    }
    if (cur && cur !== name) leave(cur);
    window.flHub?.on?.() && window.flHub.hide();
    try { S.stack?.length && typeof closeSheet === 'function' && closeSheet(true) } catch (e) { flLog('pages', e) }
    try { S.rs?.open && typeof closeResearch === 'function' && closeResearch() } catch (e) { flLog('pages', e) }
    const el = host(name); lastFocus = document.activeElement;
    cur = name; root.classList.add('page-on'); root.dataset.page = name; el.hidden = false;
    if (!el.dataset.ready || d.fresh) { d.render(el, arg); el.dataset.ready = '1' }
    d.onShow?.(el, arg);
    if (!opts.keepScroll) scrollTo({ top: 0 });
    const want = '#/' + name + (arg ? '/' + encodeURIComponent(arg) : '');
    if (!opts.fromHash && location.hash !== want) history.pushState({ flPage: name }, '', want);
    document.title = (d.title ? d.title + ' · ' : '') + 'Floodlight';
    window.flShell?.sync?.(); document.dispatchEvent(new CustomEvent('fl:page', { detail: { name, arg } }));
    return true;
  }
  /* While a page's code is still on its way, its place is held: the lists are hidden straight away (no jump when the
     page arrives, Lighthouse counted a 0.11 layout shift on the Lab), with a skeleton for at most 8 s, then a note. */
  let waitFor = null, waitT = 0;
  function wait(name) {
    waitFor = name; let el = document.getElementById('pg-wait');
    if (!el) { el = document.createElement('section'); el.className = 'flpage'; el.id = 'pg-wait'; shell()?.prepend(el) }
    el.hidden = false; el.innerHTML = '<div class="skl" style="min-height:calc(100vh + 80px)" aria-hidden="true"></div><p class="sr-only" role="status">Loading…</p>';
    if (!cur) { root.classList.add('page-on'); root.dataset.page = name }
    clearTimeout(waitT); waitT = setTimeout(() => { if (waitFor !== name) return;
      el.innerHTML = '<div class="card" role="status"><p>This page is taking longer than expected. Your connection may be slow.</p><button type="button" class="bt" data-pgwait>Try again</button></div>';
      el.querySelector('[data-pgwait]').onclick = () => location.reload() }, 8000);
  }
  function unwait() {
    if (!waitFor) return; const was = waitFor; waitFor = null; clearTimeout(waitT);
    const el = document.getElementById('pg-wait'); if (el) { el.hidden = true; el.innerHTML = '' }
    if (!cur && root.dataset.page === was) { root.classList.remove('page-on'); delete root.dataset.page }
  }
  function leave(name) { const el = els.get(name); if (el) el.hidden = true; defs.get(name)?.onHide?.(el) }
  function hide(opts = {}) {
    unwait();
    if (!cur) return;
    leave(cur); cur = null; root.classList.remove('page-on'); delete root.dataset.page; document.title = 'Floodlight';
    if (!opts.fromHash && location.hash.startsWith('#/')) history.pushState({}, '', location.pathname + location.search);
    window.flShell?.sync?.(); document.dispatchEvent(new CustomEvent('fl:page', { detail: { name: null } }));
    if (window.flAccess && !window.flAccess.has('live') && window.flHub && !window.flHub.on()) window.flHub.show();   // no scores to fall back to
  }
  /* Back and Forward return to where you were on that screen: the scroll position is kept per address for this tab,
     and put back once the screen has drawn enough to reach it (data can take a moment, so it tries for a second and a half). */
  const SCR = new Map(), spot = () => location.hash || '#';
  let scrT = 0; addEventListener('scroll', () => { clearTimeout(scrT); scrT = setTimeout(() => SCR.set(spot(), scrollY), 100) }, { passive: true });
  document.addEventListener('click', () => SCR.set(spot(), scrollY), true);
  function restore() {
    const y = SCR.get(spot()); if (!y) return;
    const t0 = performance.now(), go = () => { if (document.documentElement.scrollHeight - innerHeight >= y - 4 || performance.now() - t0 > 1500) return scrollTo({ top: y }); requestAnimationFrame(go) };
    requestAnimationFrame(go);
  }
  function fromHash(ev) {
    const m = /^#\/([a-z0-9-]+)(?:\/(.+))?$/.exec(location.hash);
    if (waitFor && m?.[1] !== waitFor) unwait();   // left before the page's code arrived
    if (m && (defs.has(m[1]) || flLazy.waiting(m[1]))) show(m[1], m[2] ? decodeURIComponent(m[2]) : undefined, { fromHash: true });
    else if (m && window.flRoutes?.handle(m[1], m[2] ? decodeURIComponent(m[2]) : '')) { /* a sport, an old name or not found (routes.js) */ }
    else if (cur) hide({ fromHash: true });
    else if (!location.hash && ev?.type === 'popstate') window.flRoutes?.home?.();
    if (ev?.type === 'popstate') popAt = performance.now();
    if (ev?.type === 'popstate' || (ev?.type === 'hashchange' && performance.now() - popAt < 400)) restore();   // Back fires both
  }
  let popAt = -1e9;
  addEventListener('popstate', fromHash); addEventListener('hashchange', fromHash);
  // any link or button that names a page opens it
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('[data-page]'); if (!t || t === root) return;
    ev.preventDefault(); window.flShell?.closeMenu?.(); show(t.dataset.page, t.dataset.arg);
  }, true);
  // anything that goes to a sport, Home, a match or the Lab leaves the page
  document.addEventListener('click', ev => {
    const inside = ev.target.closest?.('.flpage,[data-page],.flmenu,#flDots');
    if (!cur || (inside && inside !== root)) return;   // <html> carries data-page too while a page shows; it is not a page link
    if (ev.target.closest?.('button[data-sport],[data-shell="home"],[data-rs="open"],.rail button,.ticker [data-ev],.ticker button,.sresults button,[data-leave]')) hide();
  }, true);
  // radio groups drawn as segmented controls: arrow keys move and choose, as a native radio group would
  document.addEventListener('keydown', ev => {
    const t = ev.target.closest?.('[role="radiogroup"] > [role="radio"]'); if (!t || t.dataset.themePick != null || t.dataset.brightPick != null || !/^Arrow|^Home$|^End$/.test(ev.key)) return;
    const all = [...t.parentElement.querySelectorAll(':scope > [role="radio"]')], i = all.indexOf(t), n = all.length;
    const j = ev.key === 'Home' ? 0 : ev.key === 'End' ? n - 1 : /Right|Down/.test(ev.key) ? (i + 1) % n : (i - 1 + n) % n;
    ev.preventDefault(); const sel = all[j].getAttributeNames().filter(a => a.startsWith('data-')).map(a => `[${a}="${CSS.escape(all[j].getAttribute(a))}"]`).join('');
    all[j].click(); setTimeout(() => (sel && document.querySelector(`[role="radiogroup"] > [role="radio"]${sel}`) || all[j]).focus(), 0);
  });
  /* ---------- help that is shown in full once, then folds behind a "?" ----------
     flHelp.button(key) is the "?" for a page heading; flHelp.panel(key, title, html) is the help card it opens.
     The card is open the first time a person ever sees that key (remembered on this device as fl.help), and stays
     open for the rest of that visit so a re-render does not snap it shut. After that it starts folded. */
  const HLP = { seen: (() => { try { return JSON.parse(localStorage.getItem('fl.help') || '{}') || {} } catch { return {} } })(), open: new Map() };
  const hKey = k => String(k).replace(/[^a-z0-9-]/gi, '');
  function hOpen(k) {
    if (!HLP.open.has(k)) { HLP.open.set(k, !HLP.seen[k]); if (!HLP.seen[k]) { HLP.seen[k] = 1; try { localStorage.setItem('fl.help', JSON.stringify(HLP.seen)) } catch { /* storage blocked (private browsing): carry on without it */ } } }
    return HLP.open.get(k);
  }
  function hSet(k, on, focus) {
    HLP.open.set(k, on);
    document.querySelectorAll(`[data-help="${k}"]`).forEach(b => b.setAttribute('aria-expanded', on));
    document.querySelectorAll(`#hlp-${k}`).forEach(p => { p.hidden = !on });
    if (focus === 'panel' && on) document.getElementById('hlp-' + k + '-h')?.focus({ preventScroll: false });
    if (focus === 'button') document.querySelector(`[data-help="${k}"]`)?.focus();
  }
  document.addEventListener('click', ev => {
    const q = ev.target.closest?.('[data-help]'); if (q) { const k = q.dataset.help; hSet(k, !hOpen(k), 'panel'); return }
    const x = ev.target.closest?.('[data-help-close]'); if (x) hSet(x.dataset.helpClose, false, 'button');
  });
  const esc0 = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.flHelp = {
    isOpen: k => hOpen(hKey(k)),
    button(key, label = 'How this page works') { const k = hKey(key);
      return `<button type="button" class="hlp-q" data-help="${k}" aria-expanded="${hOpen(k)}" aria-controls="hlp-${k}" title="${esc0(label)}"><span aria-hidden="true">?</span><span class="sr-only">${esc0(label)}</span></button>` },
    panel(key, title, html) { const k = hKey(key);
      return `<section class="card hlp" id="hlp-${k}" aria-labelledby="hlp-${k}-h"${hOpen(k) ? '' : ' hidden'}><div class="hlp-top"><h2 class="hlp-h" id="hlp-${k}-h" tabindex="-1">${esc0(title)}</h2><button type="button" class="bt ghost sm" data-help-close="${k}">Got it</button></div><div class="hlp-b">${html}</div></section>` },
  };
  const { esc } = flCore;
  defs.set('noaccess', { title: 'Ask your admin for access', fresh: true, render(el, svc) {
    const A = window.flAccess, name = A?.name(svc) || 'This part of Floodlight', mine = Object.entries(A?.services() || {}).filter(([k, on]) => on && A.name(k)).map(([k]) => A.name(k));
    el.innerHTML = `<div class="card emp na-card"><h1 class="na-h">Ask your admin for access</h1>
      <p>${esc(name)} is switched off for your account. Nothing is broken: an admin chooses which parts of Floodlight each member can open, and they can switch this on for you.</p>
      ${mine.length ? `<p class="na-have">You can open: ${mine.map(esc).join(', ')}.</p>` : ''}
      <div class="cx-row na-go"><button type="button" class="bt" data-shell="home">Go to Home</button><button type="button" class="bt ghost" data-shell="profile">Open my profile</button></div></div>`;
  } });
  defs.set('adminonly', { title: 'This page is for admins', fresh: true, render(el, what) {
    /* v3 (R3): a calm notice with the page title size, no icon. A visitor's way on is to sign in or see the plans,
       never Home and never the admin Members page itself; a member goes back Home. */
    const signedIn = !!window.S?.me;
    el.innerHTML = `<div class="card emp na-card"><h1 class="na-h">This page is for admins</h1>
      <p>${esc(what || 'This page')} is where admins invite people and choose what each member can open. ${signedIn ? 'Your account is a member account, so it isn’t available to you.' : 'Sign in with an admin account to open it.'}</p>
      <div class="cx-row na-go">${signedIn ? '<button type="button" class="bt" data-shell="home">Go to Home</button>' : '<button type="button" class="bt" data-shell="profile">Sign in</button><button type="button" class="bt ghost" data-page="pricing">See plans</button>'}</div></div>`;
  } });
  window.flPages = { add(name, def) { defs.set(name, def); if (location.hash.startsWith('#/' + name)) setTimeout(fromHash, 0) }, show, hide, has: n => defs.has(n) || flLazy.waiting(n), current: () => cur, redraw(name) { const el = els.get(name), d = defs.get(name); if (el && d && !el.hidden) d.render(el) } };
  // an address that names a page whose code comes on first use (#/lab, #/predictions) asks for it now, not once idle
  { const m = /^#\/([a-z0-9-]+)/.exec(location.hash); if (m && flLazy.waiting(m[1])) setTimeout(fromHash, 0) }
})();
