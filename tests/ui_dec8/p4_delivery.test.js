// Prompt 4: delivery. Run after `node tools/build.mjs`.
//   1. A signed-out visitor on the members-only site loads only the landing bundles (boot + public): the landing page,
//      the sign-in dialog, Plans and a policy all work, with no page errors and no outside feeds.
//   2. Signed in (the open server): the full set of bundles loads in page order and the app starts.
//   3. Built files are kept for a year (immutable) and a second visit takes them from the browser cache, unasked.
//   4. With all 6 API threads busy on slow requests, the page and its files still load at once: static files never
//      wait for an API thread (a 7th API request does wait, which shows the threads really were busy).
//   5. The service worker of this build keeps the signed-out files in a cache named after the build, takes built
//      files from it first, and the page opens offline. "Floodlight was updated" still appears when /api/version moves.
const assert = require('assert'), path = require('path'), os = require('os'), fs = require('fs'), net = require('net'), { spawn } = require('child_process');
const { ROOT } = require('./harness');
const { chromium } = require('playwright');
const { stub } = require('../ui_stub');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'manifest.json'), 'utf8'));
let n = 0, failed = 0;
const test = async (name, fn) => { try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.message).split('\n').slice(0, 6).join('\n   ')) } };

async function serve(env) {
  const port = await freePort(), data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-p4-'));
  const e = { ...process.env, FLOODLIGHT_DATA_DIR: data, ...env }; delete e.FLOODLIGHT_BUNDLES;
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: e, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base + 'api/version')).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  return { base, port, stop: () => { srv.kill(); fs.rmSync(data, { recursive: true, force: true }) } };
}
async function open(browser, base, hash = '', o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 1280, height: 860 } });
  const outside = [];
  if (o.stub) await stub(ctx);
  else await ctx.route(u => !u.href.startsWith(base), r => { outside.push(r.request().url()); r.abort() });
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  p.scripts = []; p.on('request', r => { if (r.resourceType() === 'script' && r.url().startsWith(base)) p.scripts.push(r.url().slice(base.length)) });
  await p.goto(base + hash, { waitUntil: 'load' });
  p.outside = outside;
  return p;
}

(async () => {
  const browser = await chromium.launch();
  const gated = await serve({ RENDER: '1' }), openSrv = await serve({ FLOODLIGHT_OPEN: '1' });

  await test('signed out: only the boot and public bundles load, and the landing page is drawn', async () => {
    const p = await open(browser, gated.base);
    await p.waitForSelector('#flGate .lp-ex', { timeout: 15000 });
    assert.deepStrictEqual(p.scripts.sort(), [`dist/${manifest.js.boot}`, `dist/${manifest.js.public}`].sort());
    assert.ok(!(await p.evaluate(() => typeof window.flHub !== 'undefined' || typeof window.S !== 'undefined')), 'the soccer app did not run');
    const outside = p.outside.filter(u => !/fonts\.(googleapis|gstatic)\.com/.test(u));
    assert.deepStrictEqual(outside, [], 'no outside feeds are asked for');
    assert.deepStrictEqual(p.errors, []);
    assert.ok(await p.evaluate(() => getComputedStyle(document.querySelector('header.top')).display === 'none'), 'the app shell stays hidden');
    await p.context().close();
  });
  await test('signed out: the sign-in dialog opens with its form', async () => {
    const p = await open(browser, gated.base);
    await p.waitForSelector('#flGate [data-g="login"]', { timeout: 15000 });
    await p.click('#flGate [data-g="login"]');
    await p.waitForSelector('#flgDlg[open] #flgSlot input, #flgDlg[open] #flgSlot button', { timeout: 5000 });
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  for (const [hash, what] of [['#/pricing', 'Plans'], ['#/legal/terms', 'Policies']]) await test(`signed out: ${hash} opens ${what} from the public bundle`, async () => {
    const p = await open(browser, gated.base, hash);
    await p.waitForFunction(() => document.querySelector('#flgPub')?.textContent.trim().length > 40, null, { timeout: 15000 });
    assert.ok((await p.title()).startsWith(what), await p.title());
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await test('signed in (open server): every bundle loads in page order and Home starts', async () => {
    const p = await open(browser, openSrv.base, '#/home', { stub: true });
    await p.waitForFunction(() => !document.documentElement.classList.contains('fl-gating') && window.flHub, null, { timeout: 15000 });
    // the Lab's bundle (manifest.lazy) is not loaded up front: it comes on first use or once the browser is idle, after the rest
    const lazy = (manifest.lazy || []).map(f => 'dist/' + f);
    const want = Object.entries(manifest.js).filter(([k]) => k !== 'public').map(([, f]) => 'dist/' + f).filter(f => !lazy.includes(f));
    assert.deepStrictEqual(p.scripts.filter(s => s.startsWith('dist/') && !lazy.includes(s)), want);
    for (let i = 0; i < 100 && !lazy.every(f => p.scripts.includes(f)); i++) await p.waitForTimeout(100);
    const order = p.scripts.filter(s => s.startsWith('dist/'));
    // after the rest, in the order pages.js asks for them (Predictions first, then the Lab: flLazy's FIRST chain, PR 193),
    // not the manifest's order
    assert.deepStrictEqual([...order.slice(-lazy.length)].sort(), [...lazy].sort(), order.join(' '));
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await test('built files are immutable and come from the browser cache on a second visit', async () => {
    const r = await fetch(openSrv.base + 'dist/' + manifest.js.boot);
    assert.strictEqual(r.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
    const page = await fetch(openSrv.base); assert.strictEqual(page.headers.get('cache-control'), 'no-cache');
    const sw = await fetch(openSrv.base + 'sw.js'); assert.strictEqual(sw.headers.get('cache-control'), 'no-cache');
    const ctx = await browser.newContext();   // no stand-in feeds here: intercepting requests turns the browser cache off
    const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable');
    let rows = new Map();
    cdp.on('Network.requestWillBeSent', e => { if (e.request.url.includes('/dist/')) rows.set(e.requestId, { url: e.request.url, cache: false, status: 0 }) });
    cdp.on('Network.responseReceived', e => { const x = rows.get(e.requestId); if (x) { x.status = e.response.status; x.cache = !!(e.response.fromDiskCache || e.response.fromMemoryCache) } });
    cdp.on('Network.requestServedFromCache', e => { const x = rows.get(e.requestId); if (x) x.cache = true });
    cdp.on('Network.loadingFinished', e => { const x = rows.get(e.requestId); if (x && e.encodedDataLength === 0) x.cache = true });   // nothing came over the wire
    await p.goto(openSrv.base, { waitUntil: 'load' }); await p.waitForTimeout(500);
    const first = [...rows.values()]; rows = new Map();
    await p.goto('about:blank'); await p.goto(openSrv.base, { waitUntil: 'load' }); await p.waitForTimeout(500);
    const second = [...rows.values()];
    assert.ok(first.length >= 20 && first.every(x => !x.cache && x.status === 200), 'first visit downloads them: ' + first.length);
    assert.strictEqual(second.length, first.length);
    assert.ok(second.every(x => x.cache), 'second visit: ' + second.filter(x => !x.cache).map(x => x.url).join(', '));
    await ctx.close();
  });
  await test('6 slow API requests in flight: the page and its files still load at once', async () => {
    const busy = await serve({ FLOODLIGHT_OPEN: '1', FLOODLIGHT_API_THREADS: '6', FLOODLIGHT_TEST_SLOW: '1' });
    try {
      const slow = Array.from({ length: 6 }, () => fetch(busy.base + 'api/test/slow?s=8').then(r => r.json()));
      await new Promise(r => setTimeout(r, 600));
      const t7 = Date.now(), seventh = fetch(busy.base + 'api/test/slow?s=0').then(() => Date.now() - t7);
      const t0 = Date.now();
      const p = await open(browser, busy.base, '', { stub: true });
      const loadMs = Date.now() - t0;
      const pending = await Promise.race([Promise.all(slow).then(() => false), new Promise(r => setTimeout(() => r(true), 10))]);
      assert.ok(pending, 'the slow requests were still running while the page loaded');
      assert.ok(loadMs < 3000, `page load took ${loadMs} ms`);
      assert.ok(p.scripts.filter(s => s.startsWith('dist/')).length >= 18);
      await p.waitForFunction(() => !document.documentElement.classList.contains('fl-gating'), null, { timeout: 5000 });   // /api/me is a quick request: it doesn't wait either
      const waited = await seventh;
      assert.ok(waited >= 5000, `a 7th API request waited for a thread (${waited} ms)`);
      console.log(`   page loaded in ${loadMs} ms while 6 API requests held every thread; a 7th API request waited ${waited} ms`);
      await Promise.all(slow); await p.context().close();
    } finally { busy.stop() }
  });

  await test('service worker: a cache named after the build, the signed-out files kept at install, and the page opens offline', async () => {
    const ctx = await browser.newContext(); const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(gated.base, { waitUntil: 'load' });
    const kept = await p.evaluate(async () => {   // pwa.js doesn't register under automation (navigator.webdriver), so register here
      await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
      const names = await caches.keys(), c = await caches.open(names.find(n => n.startsWith('fl-app-')));
      return { names, urls: (await c.keys()).map(r => new URL(r.url).pathname) };
    });
    assert.ok(kept.names.includes('fl-app-' + manifest.build), kept.names.join());
    for (const f of manifest.landing) assert.ok(kept.urls.includes('/dist/' + f), 'kept at install: ' + f);
    await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#flGate .lp-ex', { timeout: 15000 });
    await ctx.setOffline(true);
    await p.reload({ waitUntil: 'load' });
    await p.waitForFunction(() => window.flLanding && window.flPricing, null, { timeout: 15000 });   // the boot and public bundles ran from the kept copies
    assert.strictEqual(await p.evaluate(() => document.documentElement.dataset.build), manifest.build, 'the kept page opened offline');
    await ctx.close();
  });
  await test('the page marks itself for the new version when /api/version moves, without a notice', async () => {
    let v = 1;
    const ctx = await browser.newContext(); await stub(ctx);
    await ctx.route('**/api/version', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ v }) }));
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(openSrv.base + '#/home', { waitUntil: 'load' });
    await p.waitForFunction(() => typeof checkVersion === 'function' && !document.documentElement.classList.contains('fl-gating'), null, { timeout: 15000 });
    await p.waitForTimeout(400); v = 2;
    await p.evaluate(() => checkVersion());
    await p.waitForSelector('html[data-fl-update]', { state: 'attached', timeout: 5000 });
    assert.strictEqual(await p.locator('#updToast').count(), 0);
    await ctx.close();
  });

  await browser.close(); gated.stop(); openSrv.stop();
  console.log(`\n${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
