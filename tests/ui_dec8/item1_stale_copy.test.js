// Item 1 · a deploy reaches people who already have the app: with the service worker running, a rebuilt bundle (new
// hash) is what the next load uses, and the open page offers "New version ready" with Refresh.
// Works on a copy of the site in a temp folder, so the real dist/ is untouched. node tests/ui_dec8/item1_stale_copy.test.js
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), { spawn, execFileSync } = require('child_process');
let chromium;
try { ({ chromium } = require('playwright')) } catch { console.log('skipped: Playwright is not installed'); process.exit(0) }
const ROOT = path.join(__dirname, '..', '..');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const assert = require('assert');
let n = 0, failed = 0;
async function t(name, fn) { try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.message).split('\n').slice(0, 6).join('\n   ')) } }

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-deploy-')), site = path.join(tmp, 'site'), data = path.join(tmp, 'data');
  fs.cpSync(ROOT, site, { recursive: true, filter: s => !/[\\/](\.git|node_modules|__pycache__)$/.test(s) });
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(site, 'node_modules'));
  fs.mkdirSync(data);
  const port = await freePort(), base = `http://127.0.0.1:${port}/`;
  const srv = spawn('python3', ['server.py', String(port)], { cwd: site, env: { ...process.env, FLOODLIGHT_OPEN: '1', FLOODLIGHT_DATA_DIR: data }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route(/espn|fotmob|kalshi|polymarket|sleeper|api-sports/, r => r.fulfill({ status: 503, body: '' }));
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  const bootSrc = () => p.evaluate(() => [...document.scripts].map(s => s.getAttribute('src') || '').find(s => /\/dist\/boot\.[0-9a-f]+\.js$/.test(s)) || null);
  try {
    await p.goto(base, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => window.flApp.register());
    await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
    const before = await bootSrc();

    await t('the app is served from built bundles under the service worker', async () => {
      assert.ok(before, 'no /dist/boot.<hash>.js on the page');
      assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller));
    });

    // the deploy: a changed file, rebuilt
    fs.appendFileSync(path.join(site, 'core.js'), `\n;window.flDeployTest = ${Date.now()};\n`);
    execFileSync('node', ['tools/build.mjs'], { cwd: site, stdio: 'ignore' });
    const swNow = fs.readFileSync(path.join(site, 'dist', 'sw.js'), 'utf8');

    await t('the rebuild gives the boot bundle a new hash', async () => {
      assert.ok(!swNow.includes(before), 'dist/sw.js still lists the old boot bundle');
    });

    // the browser checks for a new worker (what coming back to the tab does), and the open page hears about it
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    await t('the open page offers "New version ready" with Refresh', async () => {
      await p.waitForSelector('#updToast', { timeout: 15000 });
      const txt = await p.textContent('#updToast');
      assert.match(txt, /New version ready/); assert.match(txt, /Refresh/);
    });

    await t('the next load uses the new bundle, not the kept old page', async () => {
      await p.reload({ waitUntil: 'domcontentloaded' });
      const after = await bootSrc();
      assert.ok(after && after !== before, `still ${after}`);
      assert.ok(swNow.includes(after), `${after} is not in the new build`);
    });

    await t('no page errors', async () => { assert.deepStrictEqual(p.errors, []) });
  } finally {
    await browser.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`\n${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
  }
})();
