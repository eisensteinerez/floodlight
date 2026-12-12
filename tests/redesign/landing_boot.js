// The signed-out landing page and onboarding, booted for screenshots and checks (Agent 8, Dec 12 2026).
// Boots this checkout's server WITHOUT FLOODLIGHT_OPEN (members-only, so a visitor gets the landing page in #flGate),
// with the stand-in feeds (tests/ui_stub.js) and /api/me answering "signed out, gated".
//   const { boot } = require('./landing_boot'); const B = await boot(); const p = await B.landing(1440); …; await B.close()
//   B.app(w, o) opens the app signed in (FLOODLIGHT_OPEN server) for onboarding: o.fresh = a brand-new account.
//   node tests/redesign/landing_boot.js <out dir>   screenshots of the landing page at 1440, 1024, 390 and 320 (+ full pages)
const path = require('path'), net = require('net'), os = require('os'), fs = require('fs'), { spawn } = require('child_process');
const { chromium } = require('playwright');
const { stub } = require('../ui_stub');
const ROOT = path.join(__dirname, '..', '..');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
async function server(open) {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`, data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-a8-'));
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: open ? '1' : '', FLOODLIGHT_DATA_DIR: data, DATABASE_URL: '' }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base)).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  return { base, kill: () => { srv.kill(); fs.rmSync(data, { recursive: true, force: true }) } };
}
async function boot() {
  const [gated, open] = await Promise.all([server(false), server(true)]);
  const browser = await chromium.launch();
  const ctxFor = async (w, o = {}) => {
    const phone = w < 600, h = o.h || (phone ? 844 : w < 1200 ? 768 : 900);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone, deviceScaleFactor: o.dpr || 1, timezoneId: 'America/New_York', reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
    await stub(ctx);
    await ctx.addInitScript(() => { try { localStorage.setItem('fl.themeV', '3'); localStorage.setItem('floodlight-theme', 'stadium-gold') } catch {} });
    return ctx;
  };
  const landing = async (w = 1440, o = {}) => {
    const ctx = await ctxFor(w, o);
    await ctx.route(/\/api\/me$/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null, gated: true, terms: '' }) }));
    if (o.status !== undefined) await ctx.route('**/api/grading/status', r => o.status === 'hang' ? null : o.status === 'fail' ? r.fulfill({ status: 500, body: '{}' }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.status) }));
    if (o.before) await o.before(ctx);
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(gated.base + (o.hash || ''), { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#flGate #lpH1', { timeout: 15000 }); await p.waitForTimeout(o.wait ?? 900);
    return p;
  };
  const app = async (w = 1440, o = {}) => {
    const ctx = await ctxFor(w, o);
    await ctx.addInitScript(f => { try { if (sessionStorage.getItem('a8.seeded')) return; sessionStorage.setItem('a8.seeded', '1'); if (f.fresh) sessionStorage.setItem('fl.newAccount', '1'); else localStorage.setItem('fl.onboarded', '1'); for (const [k, v] of Object.entries(f.ls || {})) localStorage.setItem(k, v) } catch {} }, { fresh: !!o.fresh, ls: o.ls || {} });
    if (o.before) await o.before(ctx);
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(open.base + (o.hash || ''), { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(o.wait ?? 2500);
    return p;
  };
  return { browser, landing, app, base: gated.base, openBase: open.base, close: async () => { await browser.close(); gated.kill(); open.kill() } };
}
module.exports = { boot };
if (require.main === module) (async () => {
  const out = process.argv[2] || '/tmp/a8'; fs.mkdirSync(out, { recursive: true });
  const B = await boot();
  for (const w of [1440, 1024, 390, 320]) {
    const p = await B.landing(w, { wait: 1500 });
    await p.screenshot({ path: path.join(out, `landing-${w}.png`) });
    await p.screenshot({ path: path.join(out, `landing-${w}-full.png`), fullPage: true });
    console.log('shot', w, p.errors.length ? 'errors: ' + p.errors.join(' | ').slice(0, 300) : '');
    await p.context().close();
  }
  await B.close();
})();
