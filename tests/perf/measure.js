// Floodlight · what one page load costs (Prompt 4). Starts the server on a free port and loads the page twice in
// Chromium: a cold first visit and a second visit with the browser cache kept. Outside feeds are answered by the test
// calls are attempted but not answered (no network in the test browser), and nothing is intercepted, because
// intercepting requests turns the browser cache off and the second visit would not be real.
//   node tests/perf/measure.js landing   signed-out visitor on the hosted (members-only) site
//   node tests/perf/measure.js app       signed-in (the server runs open, as on your own computer): Home
// Prints one JSON line. FLOODLIGHT_BUNDLES=0 measures the unbundled files.
const path = require('path'), os = require('os'), fs = require('fs'), net = require('net'), { spawn } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const mode = process.argv[2] || 'landing';
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
(async () => {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`, data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-perf-'));
  const env = { ...process.env, FLOODLIGHT_DATA_DIR: data };
  if (mode === 'landing') env.RENDER = '1'; else env.FLOODLIGHT_OPEN = '1';
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('fl.onboarded', '1') } catch {} });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  let rows = new Map();
  cdp.on('Network.requestWillBeSent', e => rows.set(e.requestId, { url: e.request.url, type: e.type, bytes: 0, raw: 0, cache: false, status: 0 }));
  cdp.on('Network.responseReceived', e => { const r = rows.get(e.requestId); if (r) { r.status = e.response.status; r.cache = !!(e.response.fromDiskCache || e.response.fromMemoryCache || e.response.fromServiceWorker); r.type = e.type } });
  cdp.on('Network.requestServedFromCache', e => { const r = rows.get(e.requestId); if (r) r.cache = true });
  cdp.on('Network.dataReceived', e => { const r = rows.get(e.requestId); if (r) r.raw += e.dataLength });
  cdp.on('Network.loadingFinished', e => { const r = rows.get(e.requestId); if (r) r.bytes = e.encodedDataLength });
  const ready = mode === 'landing' ? () => !!document.querySelector('#flGate .lp, #flGate [class^="lp"]') : () => !!(window.flHub && document.querySelector('.bottomnav, #bottomnav'));
  async function visit() {
    await page.goto('about:blank'); rows = new Map();
    const t0 = Date.now();
    await page.goto(base + (mode === 'app' ? '#/home' : ''), { waitUntil: 'load' });
    const loadMs = Date.now() - t0;
    await page.waitForFunction(ready, null, { timeout: 20000 });
    const readyMs = Date.now() - t0;
    await page.waitForTimeout(2500);
    const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) } });
    const all = [...rows.values()].filter(r => !r.url.startsWith('data:'));
    const own = all.filter(r => r.url.startsWith(base));
    const sum = (a, f) => a.reduce((s, r) => s + f(r), 0);
    const js = own.filter(r => r.type === 'Script'), css = own.filter(r => r.type === 'Stylesheet');
    return {
      requests: all.length, ownRequests: own.length, thirdParty: all.length - own.length,
      ownApi: own.filter(r => r.url.includes('/api/')).length,
      ownStatic: own.filter(r => !r.url.includes('/api/')).length,
      fromCache: own.filter(r => r.cache).length, notModified: own.filter(r => r.status === 304).length,
      transferKB: +(sum(own, r => r.bytes) / 1024).toFixed(1),
      jsFiles: js.length, jsWireKB: +(sum(js, r => r.bytes) / 1024).toFixed(1), jsRawKB: +(sum(js, r => r.raw) / 1024).toFixed(1),
      cssFiles: css.length, cssWireKB: +(sum(css, r => r.bytes) / 1024).toFixed(1), cssRawKB: +(sum(css, r => r.raw) / 1024).toFixed(1),
      dclMs: nav.dcl, loadMs: nav.load || loadMs, readyMs,
    };
  }
  const first = await visit();
  const second = await visit();
  console.log(JSON.stringify({ mode, bundles: process.env.FLOODLIGHT_BUNDLES ?? 'auto', first, second }));
  await browser.close(); srv.kill(); fs.rmSync(data, { recursive: true, force: true });
})().catch(e => { console.error(e); process.exit(1) });
