// Floodlight · visual regression check (Prompt 4). Screenshots the same screens from two copies of the site and fails
// when they differ by more than a small share of pixels.
//   A: a git ref (default origin/main), checked out to a temporary folder and served unbundled from there
//   B: this working tree, served the way it is now (bundled when dist/ is fresh)
// Screens: the signed-out landing page, Home, Live, the Lab, Predictions, a match centre, Settings and /lab on its own,
// in all six themes at 1440 and 390 px wide. Outside feeds are the test stand-ins and the clock is fixed, so both
// copies see the same games at the same time.
//   node tests/visual/compare.js [--ref <git ref>] [--themes night-match,chrono] [--screens home,lab] [--widths 390]
//                                [--max 0.002] [--out /tmp/fl-visual]
// Writes a.png, b.png and diff.png for every screen that differs, and prints one line per screen.
const path = require('path'), os = require('os'), fs = require('fs'), net = require('net'), { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { PNG } = require('pngjs');
const pixelmatch = require('pixelmatch');
const { stub } = require('../ui_stub');
const ROOT = path.join(__dirname, '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d };
const THEMES = arg('themes', 'night-match,team-colors,members-club,aurora-glass,chrono,stadium-gold').split(',');
const WIDTHS = arg('widths', '1440,390').split(',').map(Number);
const SCREENS = {
  landing: { gated: true, hash: '' },
  home: { hash: '#/home' }, live: { hash: '#/live' }, lab: { hash: '#/lab' }, predictions: { hash: '#/predictions' },
  match: { hash: '#/basketball', open: true }, settings: { hash: '#/settings' }, labpage: { path: 'lab' },
};
const ONLY = arg('screens', Object.keys(SCREENS).join(',')).split(',');
const MAX = Number(arg('max', '0.002'));   // at most 0.2% of the pixels may differ
const OUT = arg('out', path.join(os.tmpdir(), 'fl-visual'));
const REF = arg('ref', 'origin/main');
const T0 = Date.parse('2026-12-08T18:00:00Z');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });

async function serve(dir, gated, env = {}) {
  const port = await freePort(), data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-vis-'));
  const e = { ...process.env, FLOODLIGHT_DATA_DIR: data, ...env };
  if (gated) e.RENDER = '1'; else e.FLOODLIGHT_OPEN = '1';
  const srv = spawn('python3', ['server.py', String(port)], { cwd: dir, env: e, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base)).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  return { base, stop: () => { srv.kill(); fs.rmSync(data, { recursive: true, force: true }) } };
}
async function shot(browser, base, theme, w, sc) {
  const phone = w < 900;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce', hasTouch: phone, isMobile: phone });
  await stub(ctx);
  await ctx.addInitScript(([th]) => { try { localStorage.setItem('floodlight-theme', th); localStorage.setItem('fl.onboarded', '1'); localStorage.setItem('fl.sport', JSON.stringify('basketball')) } catch {} }, [theme]);
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.clock.setFixedTime(T0);
  await p.goto(base + (sc.path || '') + sc.hash, { waitUntil: 'load' });
  if (sc.gated) await p.waitForSelector('#flGate', { timeout: 15000 }).catch(() => {});
  else if (!sc.path) await p.waitForFunction(() => !document.documentElement.classList.contains('fl-gating'), null, { timeout: 15000 }).catch(() => {});
  if (sc.open) { await p.waitForFunction(() => window.flMC, null, { timeout: 15000 }); await p.evaluate(() => window.flMC.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 15000 }).catch(() => {}) }
  await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});   // late answers (the live ticker) have arrived
  await p.evaluate(() => document.fonts.ready);
  // skeletons give way to the answer or to a "slow" state within 12 s (states.js), so wait that out first
  await p.waitForFunction(() => ![...document.querySelectorAll('[class*="skel"],[class*="skl"]')].some(e => e.offsetParent && e.getBoundingClientRect().height), null, { timeout: 15000, polling: 250 }).catch(() => {});
  // settled: two screenshots in a row, a second apart, are the same (skeletons and late answers have finished)
  let buf = null;
  for (let i = 0; i < 14; i++) {
    await p.waitForTimeout(i ? 1000 : 1200);
    const next = await p.screenshot({ fullPage: !sc.open, animations: 'disabled', caret: 'hide' });
    if (buf && buf.equals(next)) break;
    buf = next;
  }
  await ctx.close();
  return { png: PNG.sync.read(buf), errors };
}
function diff(a, b) {
  if (a.width !== b.width || a.height !== b.height) return { ratio: 1, note: `size ${a.width}x${a.height} vs ${b.width}x${b.height}` };
  const d = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, d.data, a.width, a.height, { threshold: 0.1 });
  return { ratio: n / (a.width * a.height), n, d };
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const refDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-ref-'));
  execFileSync('git', ['worktree', 'add', '--detach', refDir, REF], { cwd: ROOT, stdio: 'ignore' });
  const needGated = ONLY.some(s => SCREENS[s].gated), needOpen = ONLY.some(s => !SCREENS[s].gated);
  const A = { open: needOpen && await serve(refDir, false, { FLOODLIGHT_BUNDLES: '0' }), gated: needGated && await serve(refDir, true, { FLOODLIGHT_BUNDLES: '0' }) };
  const B = { open: needOpen && await serve(ROOT, false), gated: needGated && await serve(ROOT, true) };
  const browser = await chromium.launch();
  let bad = 0, total = 0;
  const jobs = [];
  for (const theme of THEMES) for (const w of WIDTHS) for (const s of ONLY) jobs.push([theme, w, s]);
  const run = async ([theme, w, s]) => {
    const sc = SCREENS[s], k = sc.gated ? 'gated' : 'open';
    const a = await shot(browser, A[k].base, theme, w, sc), b = await shot(browser, B[k].base, theme, w, sc);
    const r = diff(a.png, b.png); total++;
    const ok = r.ratio <= MAX && b.errors.length <= a.errors.length;
    const name = `${s}-${theme}-${w}`;
    if (!ok) {
      bad++;
      fs.writeFileSync(path.join(OUT, name + '.a.png'), PNG.sync.write(a.png)); fs.writeFileSync(path.join(OUT, name + '.b.png'), PNG.sync.write(b.png));
      if (r.d) fs.writeFileSync(path.join(OUT, name + '.diff.png'), PNG.sync.write(r.d));
    }
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${(r.ratio * 100).toFixed(3)}%${r.note ? ' ' + r.note : ''}${b.errors.length > a.errors.length ? ' new page errors: ' + b.errors.slice(a.errors.length).join(' | ') : ''}`);
  };
  const POOL = 4; let i = 0;
  await Promise.all(Array.from({ length: POOL }, async () => { while (i < jobs.length) await run(jobs[i++]) }));
  await browser.close();
  for (const s of [A.open, A.gated, B.open, B.gated]) if (s) s.stop();
  execFileSync('git', ['worktree', 'remove', '--force', refDir], { cwd: ROOT, stdio: 'ignore' });
  console.log(`\n${total - bad} of ${total} screens match (at most ${(MAX * 100).toFixed(2)}% of pixels may differ)${bad ? '; differences in ' + OUT : ''}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
