// Shared set-up for the Dec 8 review tests: a server on a free port with stand-in feeds, a Playwright browser,
// and page(width, hash, opts) that loads the app cold with Basketball remembered unless opts.sport says otherwise.
const path = require('path'), net = require('net'), os = require('os'), fs = require('fs'), { spawn } = require('child_process');
let chromium;
try { ({ chromium } = require('playwright')) } catch { try { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))) } catch { console.log('skipped: Playwright is not installed'); process.exit(0) } }
const { stub } = require('../ui_stub');
const ROOT = path.join(__dirname, '..', '..');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
let n = 0, failed = 0;
async function t(name, fn) { if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return; try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.message).split('\n').slice(0, 6).join('\n   ')) } }
async function boot() {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`, data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-dec8-'));
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '1', FLOODLIGHT_DATA_DIR: data }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base); if (r.ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const browser = await chromium.launch();
  const page = async (w = 1280, hash = '', o = {}) => {
    const phone = w < 900, touch = o.touch ?? phone;
    const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, hasTouch: touch, isMobile: phone && touch, deviceScaleFactor: phone ? 2 : 1, ...(o.tz ? { timezoneId: o.tz } : {}) });
    await stub(ctx);
    if (o.role) await ctx.route('**/api/me', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ user: { username: 'u', display: 'U', role: o.role, status: 'active', prefs: {} } }) }));
    await ctx.addInitScript(s => { localStorage.setItem('fl.themeV', '2');   // past the one-time move to Floodlight, so a seeded theme holds
      if (!sessionStorage.getItem('dec8.seeded')) { sessionStorage.setItem('dec8.seeded', '1'); localStorage.setItem('floodlight-theme', 'stadium-gold'); localStorage.setItem('fl.onboarded', '1'); localStorage.setItem('fl.sport', JSON.stringify(s)) } }, o.sport || 'basketball');
    if (o.before) await o.before(ctx);
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    if (o.clock) await p.clock.install({ time: o.clock });
    await p.goto(base + hash, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.flHub?.games?.().length > 0, null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(900); return p;
  };
  return { base, browser, page, srv, data };
}
async function done(B) { await B.browser.close(); B.srv.kill(); fs.rmSync(B.data, { recursive: true, force: true }); console.log(`\n${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0) }
// Track record keeps its detail behind "Show more" (history.js, Dec 9: a summary that stays, the rest folded): the
// record tests open the fold the way a reader does, then look inside it
async function openMore(p) {
  await p.waitForSelector('#pg-history [data-hsmore]', { state: 'attached', timeout: 15000 });
  await p.evaluate(() => { const d = document.querySelector('#pg-history [data-hsmore]'); if (d && !d.open) d.querySelector('summary').click() });
  await p.waitForFunction(() => document.querySelector('#pg-history [data-hsmore]')?.open, null, { timeout: 5000 });
}
module.exports = { boot, t, done, ROOT, openMore };
