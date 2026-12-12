// The redesign's screenshot and check harness (Dec 12 2026). Boots this checkout's server on a free port with the
// stand-in feeds (tests/ui_stub.js), the Lab board fixture and the real player logs captured on Dec 12
// (tests/fixtures/real_players.js), then loads pages at the widths asked for.
//   node tests/redesign/shoot.js <out dir> <spec.json>      spec: [{ name, path, w, h?, full?, wait?, js?, sel? }]
//   path: 'lab?player=Desmond%20Bane&sport=nba&stat=reb'  or  '#/'  or  '#/lab/explorer'
//   js:   code run in the page after load (string), e.g. "flLab.open({kind:'player',sport:'nba',name:'Desmond Bane',stat:'reb'})"
// As a module: const { boot } = require('./shoot'); const B = await boot(); const p = await B.page(1440, 'lab?...'); …; await B.close()
const path = require('path'), net = require('net'), os = require('os'), fs = require('fs'), { spawn } = require('child_process');
const { chromium } = require('playwright');
const { stub } = require('../ui_stub');
const REAL = require('../fixtures/real_players');
const BOARD = require('../fixtures/lab_board');
const ROOT = path.join(__dirname, '..', '..');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
async function route(ctx, o = {}) {
  await stub(ctx);
  await ctx.route(/\/api\/lab\/player\?/, async r => {
    if (o.slowPlayer) await new Promise(res => setTimeout(res, o.slowPlayer));
    const name = new URL(r.request().url()).searchParams.get('name'), p = REAL.byName(name);
    r.fulfill(p ? { contentType: 'application/json', body: JSON.stringify(p) } : { status: 404, contentType: 'application/json', body: JSON.stringify({ error: `No player called ${name} was found.` }) });
  });
  await ctx.route(/\/api\/lab\/board\?/, r => { const sp = new URL(r.request().url()).searchParams.get('sport') || 'nba';
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(BOARD.board ? BOARD.board(sp) : { rows: [] }) }) });
}
async function boot(o = {}) {
  const port = o.port || await freePort(), base = `http://127.0.0.1:${port}/`, data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-rd-'));
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '1', FLOODLIGHT_DATA_DIR: data }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { const r = await fetch(base); if (r.ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const browser = await chromium.launch();
  const page = async (w = 1440, p0 = '', po = {}) => {
    const phone = w < 600, h = po.h || (phone ? 844 : 900);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone, deviceScaleFactor: po.dpr || 1, timezoneId: 'America/New_York', reducedMotion: po.reduced ? 'reduce' : 'no-preference' });
    await route(ctx, po);
    await ctx.addInitScript(() => { try { localStorage.setItem('fl.themeV', '3'); localStorage.setItem('floodlight-theme', 'stadium-gold'); if (!sessionStorage.getItem('rd.seeded')) { sessionStorage.setItem('rd.seeded', '1'); localStorage.setItem('fl.onboarded', '1'); localStorage.setItem('fl.labTour', '"done"'); localStorage.setItem('fl.sport', '"basketball"') } } catch {} });
    if (po.before) await po.before(ctx);
    const pg = await ctx.newPage(); pg.errors = []; pg.on('pageerror', e => pg.errors.push(e.message));
    await pg.goto(base + p0, { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(po.wait ?? 2500);
    return pg;
  };
  return { base, browser, page, close: async () => { await browser.close(); srv.kill(); fs.rmSync(data, { recursive: true, force: true }) } };
}
module.exports = { boot, route };
if (require.main === module) (async () => {
  const [out, specF] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const spec = JSON.parse(fs.readFileSync(specF, 'utf8')), B = await boot();
  for (const s of spec) {
    const p = await B.page(s.w, s.path, { h: s.h, wait: s.wait, dpr: s.dpr });
    if (s.js) { await p.evaluate(s.js).catch(e => console.log('js', s.name, e.message)); await p.waitForTimeout(s.after ?? 2500) }
    const el = s.sel ? await p.$(s.sel) : null;
    await (el ? el.screenshot({ path: path.join(out, s.name + '.png') }) : p.screenshot({ path: path.join(out, s.name + '.png'), fullPage: !!s.full }));
    console.log('shot', s.name, p.errors.length ? 'errors: ' + p.errors.join(' | ').slice(0, 300) : '');
    await p.context().close();
  }
  await B.close();
})();
