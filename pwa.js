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
  /* a deploy: the new service worker takes over and says so; the page offers a refresh instead of running old code.
     Coming back to the tab asks the server whether there is a newer build (the browser compares sw.js). */
  function updated() {
    if (document.getElementById('updToast')) return;
    const box = document.getElementById('toasts') || document.body, t = document.createElement('div');
    t.className = 'toast'; t.id = 'updToast'; t.setAttribute('role', 'status');
    t.innerHTML = '<span>New version ready.</span><button type="button" class="btn" style="padding:6px 12px;font-size:12px">Refresh</button>';
    t.querySelector('button').addEventListener('click', () => location.reload());
    box.appendChild(t);
  }
  window.flApp.updated = updated;
  const sw = navigator.serviceWorker;
  if (sw) sw.addEventListener('message', ev => { if (ev.data?.type === 'fl-updated') updated() });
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
