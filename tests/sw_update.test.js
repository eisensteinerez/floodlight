// The service worker after a deploy (sw.js): the page comes from the network; the kept copy is used with no connection,
// and for the home address while a sleeping server wakes (live review Dec 9), after which the page is told whether it
// changed; a sign-in or invite link always waits for the network; a new build tells open pages it took over.
// Runs sw.js in a stand-in worker (vm) with fake caches, fetch and clients. node tests/sw_update.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '..', process.argv[2] || 'sw.js'), 'utf8');

function worker({ fetchImpl, active = false } = {}) {
  const stores = new Map(), on = {}, posted = [];
  const store = name => {
    if (!stores.has(name)) {
      const m = new Map(), key = r => typeof r === 'string' ? new URL(r, 'https://fl.test/').pathname : new URL(r.url).pathname;
      stores.set(name, { m, put: async (r, res) => { m.set(key(r), res) }, match: async r => m.get(key(r)), addAll: async xs => { for (const x of xs) m.set(key(x), new Response('kept ' + x)) } });
    }
    return stores.get(name);
  };
  // timers fire at once: anything that waits on a timeout gives up before the network answers
  const ctx = {
    console, URL, Request, Response, Promise, Error, setTimeout: fn => { Promise.resolve().then(fn); return 0 }, clearTimeout() {},
    location: new URL('https://fl.test/'),
    caches: { open: async n => store(n), keys: async () => [...stores.keys()], delete: async n => stores.delete(n), match: async r => { for (const s of stores.values()) { const h = await s.match(r); if (h) return h } } },
    fetch: (...a) => fetchImpl(...a),
    addEventListener: (t, fn) => { on[t] = fn },
    skipWaiting: async () => {},
    registration: { active: active ? {} : null, showNotification() {} },
    clients: { claim: async () => {}, matchAll: async () => [{ postMessage: m => posted.push(m) }], get: async () => ({ postMessage: m => posted.push(m) }), openWindow: async () => {} },
  };
  ctx.self = ctx;
  vm.runInNewContext(SRC, ctx);
  const fire = async (type, ev) => { let p = null; ev.waitUntil = x => { p = x }; ev.respondWith = x => { p = x }; on[type](ev); return p };
  return { ctx, stores, posted, fire, store };
}
const nav = url => ({ request: { url, mode: 'navigate', method: 'GET', headers: new Headers() } });
const later = (ms, body) => new Promise(r => setTimeout(() => r(Object.assign(new Response(body), { _t: 'basic' })), ms));

const tests = [];
const t = (name, fn) => tests.push([name, fn]);

t('a sleeping server: the kept home page at once, then the page hears it woke and that the page changed', async () => {
  const w = worker({ fetchImpl: () => later(30, 'new page') });
  await w.fire('install', {});
  await (await w.ctx.caches.open([...w.stores.keys()][0])).put('/', new Response('old page'));
  const ev = nav('https://fl.test/'); ev.resultingClientId = 'c1';
  const res = await w.fire('fetch', ev);
  assert.strictEqual(await res.text(), 'old page');
  await new Promise(r => setTimeout(r, 80));
  assert.strictEqual(JSON.stringify(w.posted), JSON.stringify([{ type: 'fl-awake', changed: true }]));
});
t('a sleeping server with the same page: the page hears it woke, unchanged', async () => {
  const w = worker({ fetchImpl: () => later(30, 'same page') });
  await w.fire('install', {});
  await (await w.ctx.caches.open([...w.stores.keys()][0])).put('/', new Response('same page'));
  const ev = nav('https://fl.test/?from=app'); ev.resultingClientId = 'c1';
  assert.strictEqual(await (await w.fire('fetch', ev)).text(), 'same page');
  await new Promise(r => setTimeout(r, 80));
  assert.strictEqual(JSON.stringify(w.posted), JSON.stringify([{ type: 'fl-awake', changed: false }]));
});
t('a sign-in or invite link waits for the network, never the kept page', async () => {
  for (const u of ['https://fl.test/auth/callback?code=1', 'https://fl.test/join/abc']) {
    const w = worker({ fetchImpl: () => later(30, 'fresh') });
    await w.fire('install', {});
    await (await w.ctx.caches.open([...w.stores.keys()][0])).put('/', new Response('old page'));
    assert.strictEqual(await (await w.fire('fetch', nav(u))).text(), 'fresh');
    assert.deepStrictEqual(w.posted, []);
  }
});
t('a sleeping server and nothing kept yet: the page waits for the network', async () => {
  const w = worker({ fetchImpl: () => later(30, 'new page') });
  await (await w.ctx.caches.open('x')).put('/nothing', new Response(''));
  const res = await w.fire('fetch', nav('https://fl.test/'));
  assert.strictEqual(await res.text(), 'new page');
});
t('with no connection the kept page is used', async () => {
  const w = worker({ fetchImpl: () => Promise.reject(new TypeError('offline')) });
  await w.fire('install', {});
  const res = await w.fire('fetch', nav('https://fl.test/#/nba'));
  assert.match(await res.text(), /^kept \//);
});
t('an update tells open pages a new version took over', async () => {
  const w = worker({ fetchImpl: async () => new Response(''), active: true });
  await w.fire('install', {}); await w.fire('activate', {});
  assert.strictEqual(w.posted.length, 1); assert.strictEqual(w.posted[0].type, 'fl-updated');
});
t('the first install does not announce an update', async () => {
  const w = worker({ fetchImpl: async () => new Response('') });
  await w.fire('install', {}); await w.fire('activate', {});
  assert.strictEqual(w.posted.length, 0);
});
t('old caches are removed on activate', async () => {
  const w = worker({ fetchImpl: async () => new Response('') });
  w.store('fl-app-old'); await w.fire('install', {}); await w.fire('activate', {});
  assert.ok(![...w.stores.keys()].includes('fl-app-old'));
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) { try { await fn(); console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', e.message) } }
  console.log(`\n${tests.length - failed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})();
