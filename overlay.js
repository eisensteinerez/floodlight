/* Floodlight · overlays that cover the page: the match centre, a player or team panel on a phone, the profile drawer and
   the owner tools. One set of rules for all of them, so a screen reader and the keyboard meet the same thing each time:
   - the page behind is made inert and hidden from assistive technology (live regions stay audible);
   - Tab and Shift+Tab stay inside the overlay;
   - a control with no name is taken out of the tab order instead of being read as a blank "button";
   - closing puts focus back on the control that opened it.
   Escape is left to each overlay, which already closes itself on it.
   flOverlay.open(el, { from, trap }) · flOverlay.close(el) · flOverlay.top() · flOverlay.name(control) */
(() => {
  const stack = [];   // [{ el, from, hidden: [[node, inert, ariaHidden]], mo, trap }]
  const KEEP = n => n.matches?.('script,style,link,template,[aria-live],[role="status"],[role="alert"],.sr-only');
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';

  // the name a screen reader would read: labelledby, label, the text not hidden from it, alt text, title
  function name(el) {
    const by = el.getAttribute('aria-labelledby');
    if (by) { const t = by.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim(); if (t) return t }
    const al = (el.getAttribute('aria-label') || '').trim(); if (al) return al;
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l?.textContent.trim()) return l.textContent.trim() }
    const wrap = el.closest('label'); if (wrap?.textContent.trim()) return wrap.textContent.trim();
    const walk = n => { let s = ''; for (const c of n.childNodes) {
      if (c.nodeType === 3) s += c.textContent;
      else if (c.nodeType === 1 && c.getAttribute('aria-hidden') !== 'true' && !c.hidden) s += c.tagName === 'IMG' ? (c.getAttribute('alt') || '') : c.tagName.toLowerCase() === 'svg' ? (c.querySelector('title')?.textContent || '') : walk(c) }
      return s };
    return (walk(el) || el.getAttribute('title') || el.getAttribute('placeholder') || el.value || '').trim();
  }
  const shown = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const focusables = el => [...el.querySelectorAll(FOCUSABLE)].filter(x => shown(x) && !x.closest('[inert],[aria-hidden="true"]'));

  // a blank control never reaches the tab order: it is skipped and kept away from the reader until it has a name again
  function guard(el) {
    for (const c of el.querySelectorAll('button,a[href],[role="button"],[role="link"],[role="tab"]')) {
      const blank = !name(c);
      if (blank && !c.hasAttribute('data-ovblank')) { c.setAttribute('data-ovblank', c.getAttribute('tabindex') ?? ''); c.setAttribute('tabindex', '-1'); c.setAttribute('aria-hidden', 'true') }
      else if (!blank && c.hasAttribute('data-ovblank')) { const t = c.getAttribute('data-ovblank'); c.removeAttribute('data-ovblank'); c.removeAttribute('aria-hidden'); if (t === '') c.removeAttribute('tabindex'); else c.setAttribute('tabindex', t) }
    }
  }

  // everything that is not on the overlay's own branch of the page: siblings of the overlay and of each of its ancestors
  function hideOutside(el) {
    const out = [];
    for (let n = el; n && n !== document.body && n.parentElement; n = n.parentElement)
      for (const s of n.parentElement.children) {
        if (s === n || KEEP(s)) continue;
        out.push([s, s.inert, s.getAttribute('aria-hidden')]); s.inert = true; s.setAttribute('aria-hidden', 'true');
      }
    return out;
  }
  function restore(hidden) {
    for (const [s, inert, ah] of hidden.reverse()) { s.inert = inert; if (ah == null) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', ah) }
  }

  function open(el, o = {}) {
    if (!el) return;
    const had = stack.find(x => x.el === el); if (had) { guard(el); return }
    const from = o.from && o.from !== document.body ? o.from : document.activeElement !== document.body ? document.activeElement : null;
    let t = 0; const mo = new MutationObserver(() => { if (t) return; t = requestAnimationFrame(() => { t = 0; guard(el) }) });
    mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'aria-labelledby', 'hidden'] });
    stack.push({ el, from, hidden: hideOutside(el), mo, trap: o.trap !== false });
    document.documentElement.classList.add('ov-on'); guard(el);
  }
  function close(el, o = {}) {
    const i = stack.findIndex(x => x.el === el); if (i < 0) return;
    const [x] = stack.splice(i, 1); x.mo.disconnect(); restore(x.hidden);
    if (!stack.length) document.documentElement.classList.remove('ov-on');
    // focus goes back where it was, unless the overlay's own code already put it somewhere on the page
    const act = document.activeElement, lost = !act || act === document.body || el.contains(act) || !act.isConnected;
    if (o.focus !== false && lost && x.from?.isConnected && !x.from.closest('[inert]')) x.from.focus({ preventScroll: true });
  }
  const top = () => stack[stack.length - 1] || null;

  // Tab never leaves the top overlay
  document.addEventListener('keydown', ev => {
    const o = top(); if (!o || ev.key !== 'Tab' || !o.trap) return;
    const f = focusables(o.el); if (!f.length) { ev.preventDefault(); return }
    const first = f[0], last = f[f.length - 1], a = document.activeElement, inside = o.el.contains(a);
    if (!inside) { ev.preventDefault(); (ev.shiftKey ? last : first).focus(); return }
    const i = f.indexOf(a);
    if (ev.shiftKey && (a === first || i < 0 && a === o.el)) { ev.preventDefault(); last.focus() }
    else if (!ev.shiftKey && a === last) { ev.preventDefault(); first.focus() }
  }, true);

  /* ---------- the side panel (#sheet) is an overlay only on a phone, where it covers the whole schedule ----------
     On a wide screen it sits beside the list, or takes the stage with the list removed, so the page stays a page. */
  const narrow = matchMedia('(max-width:820px)');
  function sheetSync() {
    const sh = document.getElementById('sheet'); if (!sh) return;
    const modal = sh.classList.contains('open') && narrow.matches && !document.documentElement.classList.contains('hub-on') ? true : false;
    const on = stack.some(x => x.el === sh);
    if (modal) {
      const h = sh.querySelector('.pfh-name, .hero h1, .hero h2, .hero h3, h1, h2, h3');
      const what = (h?.textContent || '').replace(/\s+/g, ' ').trim();
      sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', what ? `${what}, details` : 'Details');
      if (!on) open(sh, { from: document.activeElement });
      // the reader lands on the panel's heading, not behind it (again once a loading panel has drawn its heading)
      const a = document.activeElement;
      if (!sh.contains(a) && (!a || a === document.body || a.closest('[inert]'))) requestAnimationFrame(() => { if (sh.contains(document.activeElement)) return;
        const t = sh.querySelector('.pfh-name, .hero h1, .hero h2, .hero h3, h1, h2, h3') || sh;
        if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }) });
    } else {
      if (on) close(sh);
      sh.removeAttribute('role'); sh.removeAttribute('aria-modal'); sh.setAttribute('aria-label', 'Match details');
    }
  }
  let st = 0; const later = () => { if (st) return; st = requestAnimationFrame(() => { st = 0; sheetSync() }) };
  const boot = () => { const sh = document.getElementById('sheet'); if (!sh) return;
    new MutationObserver(later).observe(sh, { attributes: true, attributeFilter: ['class'], childList: true });
    new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    narrow.addEventListener?.('change', later); later() };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  /* ---------- swipe down to close, on a phone ----------
     A finger that starts on the top strip of the open panel (its header, 88 px) and pulls down moves the panel with it;
     let go past 96 px, or a quick flick, and it closes the same way its Close button does. A sideways pull, or a start
     lower down (where the panel scrolls, and where charts and sliders take the finger), is left alone. */
  { let g = null;
    const panelOf = o => o.el.matches('[role="dialog"]') ? o.el : o.el.querySelector('[role="dialog"]') || o.el;
    const closer = p => [...p.querySelectorAll('[data-gx="close"],[data-rp="close"],button[aria-label^="Close"],button[aria-label^="Back"],.x')].find(b => b.tagName === 'BUTTON' && shown(b));
    const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.dataset.motion === 'reduce';
    document.addEventListener('touchstart', ev => { g = null; const o = top(); if (!o || ev.touches.length !== 1 || !narrow.matches) return;
      const p = panelOf(o), r = p.getBoundingClientRect(), t = ev.touches[0];
      if (!p.contains(ev.target) || t.clientY - r.top > 88 || ev.target.closest('input,select,textarea,[role="slider"],.kit-slide,[data-rsdrag]')) return;
      g = { p, y: t.clientY, x: t.clientX, t: performance.now(), dy: 0, on: false } }, { passive: true });
    document.addEventListener('touchmove', ev => { if (!g) return; const t = ev.touches[0], dy = t.clientY - g.y, dx = t.clientX - g.x;
      if (!g.on) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) { g = null; return } if (dy < 8) return; g.on = true; g.p.style.transition = 'none' }
      g.dy = Math.max(0, dy); g.p.style.transform = `translateY(${g.dy}px)` }, { passive: true });
    const end = () => { if (!g) return; const { p, dy, t, on } = g; g = null; if (!on) return;
      const fast = dy > 40 && dy / Math.max(1, performance.now() - t) > .6, go = dy > 96 || fast, b = go && closer(p);
      p.style.transition = still() ? 'none' : 'transform .18s ease-out'; p.style.transform = '';
      setTimeout(() => { p.style.transition = '' }, 200);
      if (!go) return;
      if (b) b.click(); else (p.contains(document.activeElement) ? document.activeElement : p).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) };
    document.addEventListener('touchend', end, { passive: true }); document.addEventListener('touchcancel', () => { if (g) { g.dy = 0; end() } }, { passive: true }) }

  window.flOverlay = { open, close, top, name, guard, focusables };

  /* A row of tabs wider than its box (the match overlay's ten tabs on a laptop or phone) scrolls sideways: the chosen tab
     is scrolled into view when the row is drawn, and an edge with more tabs behind it fades out, so nothing looks cut off. */
  const fadeTabs = t => { const l = t.scrollLeft > 2, r = Math.ceil(t.scrollLeft + t.clientWidth) < t.scrollWidth - 2; t.classList.toggle('fade-l', l); t.classList.toggle('fade-r', r) };
  document.addEventListener('scroll', ev => { const t = ev.target; if (t?.classList?.contains('tabs')) fadeTabs(t) }, true);
  let tabsT = 0;
  /* a player's name in a panel heading: at most two lines, words whole; the type steps down until it fits */
  const fitName = h => {
    if (!h.getClientRects().length) return; h.style.removeProperty('font-size'); h.dataset.fit = h.textContent;
    const lines = () => { const lh = parseFloat(getComputedStyle(h).lineHeight) || parseFloat(getComputedStyle(h).fontSize) * 1.1; return Math.round(h.getBoundingClientRect().height / lh) };
    let px = parseFloat(getComputedStyle(h).fontSize), n = 0;
    while ((lines() > 2 || h.scrollWidth > h.clientWidth + 1) && px > 22 && n++ < 40) { px = Math.max(22, px - 3); h.style.setProperty('font-size', px + 'px', 'important') }
  };
  const allTabs = () => { tabsT = 0; document.querySelectorAll('.pfh-name').forEach(h => { if (h.dataset.fit !== h.textContent) fitName(h) }); document.querySelectorAll('.tabs').forEach(t => {
    if (!t.dataset.fade && t.scrollWidth > t.clientWidth + 2) { t.dataset.fade = '1'; const on = t.querySelector('.tab.on,[aria-selected="true"]');
      if (on) { const a = on.offsetLeft - t.offsetLeft, b = a + on.offsetWidth; if (a < t.scrollLeft + 24 || b > t.scrollLeft + t.clientWidth - 24) t.scrollLeft = Math.max(0, a - 24) } }
    fadeTabs(t) }) };
  new MutationObserver(() => { if (!tabsT) tabsT = requestAnimationFrame(allTabs) }).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('resize', () => { document.querySelectorAll('.pfh-name').forEach(h => delete h.dataset.fit); if (!tabsT) tabsT = requestAnimationFrame(allTabs) });
})();
