/* Floodlight · the installable app: registers the service worker (sw.js) and offers "Install Floodlight" in the menu
   where the browser allows it (Chrome, Edge and Android; on iPhone it is Share › Add to Home Screen, which the guide
   explains). Nothing here runs in the theme preview frame. */
(() => {
  if (window.FL_PREVIEW) return;
  let ask = null;
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); ask = ev });
  addEventListener('appinstalled', () => { ask = null });
  async function install() {
    if (!ask) return false;
    const ev = ask; ask = null; ev.prompt();
    try { await ev.userChoice } catch (e) { flLog('pwa', e) }
    return true;
  }
  document.addEventListener('click', ev => { if (ev.target.closest?.('[data-install]')) { window.flShell?.closeMenu?.(); install() } });
  window.flApp = { canInstall: () => !!ask, install, standalone: () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true };
  /* a deploy: the new service worker takes over and says so (or /api/version moves, soccer.js checkVersion). The page
     then moves to the new build by itself at a safe moment: at once if the tab is in the background, otherwise on the
     next change of page (the address carries the screen, so nothing is lost), never while someone is typing. "Refresh"
     does it now. Before, the old code kept running until Refresh was pressed, so a merged change looked missing. */
  let stale = false;
  const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || (/^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(button|checkbox|radio|submit|range)$/.test(a.type) && !!a.value)) };
  const apply = () => { if (stale && !typing()) location.reload() };
  /* build: the new worker's build (sw.js says which). A page that already runs that build (its <html data-build>, from
     tools/build.mjs) was loaded fresh from the server, so there is nothing to refresh and no notice (live review v1.140:
     the notice flashed on loads where only the worker was re-checking) */
  function updated(build) {
    const mine = document.documentElement.dataset.build;
    if (build && mine && build === mine) return;
    stale = true;
    if (document.visibilityState === 'hidden') return apply();
    if (document.getElementById('updToast')) return;
    const box = document.getElementById('toasts') || document.body, t = document.createElement('div');
    t.className = 'toast'; t.id = 'updToast'; t.setAttribute('role', 'status');
    t.innerHTML = '<span>New version ready. It opens when you change page.</span><button type="button" class="btn" style="padding:6px 12px;font-size:12px;min-height:44px" data-act="reload">Refresh</button>';
    t.querySelector('button').addEventListener('click', () => location.reload());
    box.appendChild(t);
  }
  addEventListener('hashchange', apply);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') apply() });
  window.flApp.updated = updated;
  const sw = navigator.serviceWorker;
  /* the server was asleep and this page came from the kept copy (sw.js): when the server answers, a page that changed
     (a deploy, signing in or out) is loaded again; otherwise the late sources are woken and every page's data is read once */
  function awake(changed) {
    if (changed) return location.reload();
    try { window.flFeeds?.wake?.() } catch (e) { /* not loaded on the signed-out page */ }
    try { window.flSchedule?.kick?.() } catch (e) { /* idem */ }
    document.dispatchEvent(new CustomEvent('fl:awake'));
  }
  window.flApp.awake = awake;
  if (sw) sw.addEventListener('message', ev => { if (ev.data?.type === 'fl-updated') updated(ev.data.build); else if (ev.data?.type === 'fl-awake') awake(!!ev.data.changed) });
  const register = () => sw.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) });
    return reg;
  }).catch(() => {});
  // the version in the footer ("FloodLight v1.12 · Dec 8"): the release that is live (version.json, see /healthz)
  function badge() {
    const els = document.querySelectorAll('[data-fl-version]');
    if (els.length) fetch('/healthz', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { if (d?.version) els.forEach(e => { e.textContent = d.label }) }).catch(() => {});
  }
  window.flApp.badge = badge;
  addEventListener('load', () => setTimeout(badge, 1200));
  window.flApp.register = register;   // the tests register it themselves (automated browsers skip it below)
  if (sw && /^https?:$/.test(location.protocol) && !navigator.webdriver)
    addEventListener('load', () => setTimeout(register, 1500));
})();
