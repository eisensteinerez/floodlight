/* Floodlight · the service worker: what makes the site an installable app.
   - The app's own files (the page, scripts, styles, icons) are kept after each visit, so Floodlight opens without a
     connection and your saved boards, follows and alerts inbox (all kept on this device) still work offline.
   - The page itself (every address) comes from the network; the kept copy is used when there is no connection at all,
     and for the home address when the server takes longer than 3.5 s (a sleeping server wakes in up to a minute, live
     review Dec 9). The network answer still arrives and is kept; then the page is told ('fl-awake'): it reloads if
     the page changed (a deploy, signing in or out) and otherwise refreshes its data once. Other files
     are asked for fresh first; their kept copy is used when the network fails or takes longer than four seconds.
     Data (/api/...) is never kept here: each page already keeps its last reading with the time it was read, and says so.
   - A new build takes over at once (skipWaiting, clients.claim) and tells open pages, which move to it on the next
     change of page, without a notice (pwa.js).
   - With no connection and nothing kept yet, the page shows offline.html.
   - Pressing a notification opens Floodlight on what it is about (the link travels in the notification's data).
   - The built files (/dist/name.hash.js|css) never change at an address, so a kept copy is used first. The files a
     signed-out visit needs are kept at install, and each new build gets a new cache (the old one is removed). */
const BUILD = {"build":"4b7f7838b5","shell":["/dist/boot.023a2bf292.js","/dist/public.c5237d7710.js","/dist/base.f2e8d6d6e5.css","/dist/skin.a8474da5ae.css"]};   // tools/build.mjs writes { build, shell } here in dist/sw.js; null when the files are served unbundled
const V = 'fl-app-' + (BUILD ? BUILD.build : '1'), FONTS = 'fl-fonts-1';
const SHELL = ['/', 'offline.html', 'manifest.webmanifest', 'icons/icon-192.png', ...(BUILD ? BUILD.shell : [])];

// an update (not the first install): an older worker was already running
let UPDATE = false;
self.addEventListener('install', ev => { UPDATE = !!self.registration?.active; ev.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())) });
self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim())
    .then(() => UPDATE ? self.clients.matchAll({ type: 'window' }).then(cs => cs.forEach(c => c.postMessage({ type: 'fl-updated', build: BUILD && BUILD.build }))) : null));
});

const timeout = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); p.then(r => { clearTimeout(t); ok(r) }, e => { clearTimeout(t); no(e) }) });
async function fresh(req, key) {
  const c = await caches.open(V), net = fetch(req);
  // the network answer is kept even if it arrives after we gave up waiting
  net.then(r => { if (r && r.ok && r.type === 'basic') c.put(key || req, r.clone()) }).catch(() => {});
  try { return await timeout(net, 4000) }
  catch (e) {
    const hit = await c.match(key || req, { ignoreSearch: !!key });
    if (hit) return hit;
    try { return await net } catch (e2) {}
    if (req.mode === 'navigate') return (await c.match('offline.html')) || new Response('Offline', { status: 503 });
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}
// the page: from the network, kept for when there is no connection. Only the home address (not a sign-in or invite
// link) may be answered from the kept copy while the server wakes; the page then hears when the real one arrives.
const WAKE_WAIT = 3500;
async function page(req, clientId) {
  const c = await caches.open(V), u = new URL(req.url), home = u.pathname === '/' || u.pathname === '/index.html';
  const net = fetch(req).then(r => { if (r && r.ok && r.type === 'basic') c.put('/', r.clone()).catch(() => {}); return r });
  let r;
  try { r = await (home ? timeout(net, WAKE_WAIT) : net); return r }
  catch (e) {
    const hit = await c.match('/');
    if (e.message === 'slow') {
      if (!hit) { try { return await net } catch (e2) { return (await c.match('offline.html')) || new Response('Offline', { status: 503 }) } }
      const tag = hit.headers.get('ETag'), was = tag ? '' : await hit.clone().text();
      net.then(async r2 => {
        const changed = !r2.ok || (tag ? r2.headers.get('ETag') !== tag : (await r2.clone().text()) !== was);
        const cl = clientId && await self.clients.get(clientId); if (cl) cl.postMessage({ type: 'fl-awake', changed });
      }).catch(() => {});
      return hit;
    }
    return hit || (await c.match('offline.html')) || new Response('Offline', { status: 503 });
  }
}
// a built file: its name changes with its contents, so the kept copy is always the right one
async function kept(req) {
  const c = await caches.open(V), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && r.ok && r.type === 'basic') c.put(req, r.clone());
  return r;
}
self.addEventListener('fetch', ev => {
  const req = ev.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    if (u.pathname.startsWith('/api/')) return;   // data goes straight to the network
    if (req.mode === 'navigate') return ev.respondWith(page(req, ev.resultingClientId || ev.clientId));   // every address is the same page; the part after # picks the screen
    if (u.pathname.startsWith('/dist/')) return ev.respondWith(kept(req));
    if (/\.(js|css|webmanifest|png|webp|svg|html)$/.test(u.pathname)) return ev.respondWith(fresh(req));
    return;
  }
  // the theme fonts: they never change at a given address, so a kept copy is used first
  if (u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com') {
    ev.respondWith(caches.open(FONTS).then(async c => (await c.match(req)) || fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r })));
  }
});

// a notification was pressed: bring Floodlight forward on what it is about, or open it there
self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  const url = new URL(ev.notification.data?.url || '/', self.location.origin).href;
  ev.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = all.find(c => new URL(c.url).origin === self.location.origin);
    if (w) { await w.focus().catch(() => {}); w.postMessage({ type: 'fl-open', url }); return }
    await self.clients.openWindow(url);
  })());
});
