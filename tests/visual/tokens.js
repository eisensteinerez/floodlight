// Floodlight · proof that moving the theme tokens into tokens.css changed nothing (Prompt 4).
// Loads the page from a git ref (default origin/main) and from this tree, both unbundled (the minifier rewrites values
// such as .10 as .1, which would hide a real difference among spelling ones; tests/visual/compare.js covers the bundles), and
// compares the value of every custom property on <html> in all six themes, with the system set to light and to dark,
// and with and without high contrast. Does the same for /lab, which also reads tokens.css. A token that is now defined
// where it wasn't before is only allowed when nothing on that page reads it.
//   node tests/visual/tokens.js [--ref <git ref>]
const path = require('path'), os = require('os'), fs = require('fs'), net = require('net'), { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d };
const REF = arg('ref', 'origin/main');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
async function serve(dir, env = {}) {
  const port = await freePort(), data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-tok-'));
  const srv = spawn('python3', ['server.py', String(port)], { cwd: dir, env: { ...process.env, FLOODLIGHT_OPEN: '1', FLOODLIGHT_DATA_DIR: data, ...env }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base + 'api/version')).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  return { base, stop: () => { srv.kill(); fs.rmSync(data, { recursive: true, force: true }) } };
}
// every custom property any stylesheet declares, read on <html> for each theme and contrast setting
const SNAP = () => {
  const names = new Set();
  for (const s of document.styleSheets) { let rs; try { rs = s.cssRules } catch { continue } const walk = rr => { for (const r of rr) { if (r.style) for (const k of r.style) if (k.startsWith('--')) names.add(k); if (r.cssRules) walk(r.cssRules) } }; walk(rs) }
  const list = [...names].sort(), root = document.documentElement, out = {};
  const themes = window.FL_THEMES ? Object.keys(window.FL_THEMES) : ['night-match', 'team-colors', 'members-club', 'aurora-glass', 'chrono', 'stadium-gold'];
  for (const th of themes) for (const c of ['', 'high']) {
    if (window.flApplyTheme) window.flApplyTheme(th); else { root.dataset.theme = th; root.dataset.scheme = ['team-colors', 'chrono'].includes(th) ? 'light' : 'dark' }
    if (c) root.dataset.contrast = c; else delete root.dataset.contrast;
    const cs = getComputedStyle(root); out[th + (c ? '+high' : '')] = Object.fromEntries([...list.map(n => [n, cs.getPropertyValue(n).trim()]), ['color-scheme', cs.colorScheme]]);
  }
  // the tokens this page actually reads: var(--x) anywhere in its stylesheets or inline styles
  const used = new Set(); const grab = t => { for (const m of String(t).matchAll(/var\(\s*(--[\w-]+)/g)) used.add(m[1]) };
  for (const s of document.styleSheets) { try { for (const r of s.cssRules) grab(r.cssText) } catch {} }
  document.querySelectorAll('[style]').forEach(e => grab(e.getAttribute('style')));
  out.__used = [...used];
  return out;
};
async function read(browser, base, page, scheme) {
  const ctx = await browser.newContext({ colorScheme: scheme });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('fl.onboarded', '1') } catch {} });
  const p = await ctx.newPage(); await p.goto(base + page, { waitUntil: 'load' }); await p.waitForTimeout(1500);
  const r = await p.evaluate(SNAP); await ctx.close(); return r;
}
(async () => {
  const refDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-ref-'));
  execFileSync('git', ['worktree', 'add', '--detach', refDir, REF], { cwd: ROOT, stdio: 'ignore' });
  const A = await serve(refDir, { FLOODLIGHT_BUNDLES: '0' }), B = await serve(ROOT, { FLOODLIGHT_BUNDLES: '0' });
  const browser = await chromium.launch();
  let states = 0, values = 0, diffs = [], unused = new Set();
  for (const page of ['', 'lab']) for (const scheme of ['light', 'dark']) {
    const a = await read(browser, A.base, page, scheme), b = await read(browser, B.base, page, scheme);
    const used = new Set(b.__used); delete a.__used; delete b.__used;
    for (const st of Object.keys(a)) {
      states++;
      for (const k of new Set([...Object.keys(a[st]), ...Object.keys(b[st] || {})])) {
        values++;
        const va = a[st][k] ?? '', vb = (b[st] || {})[k] ?? '';
        if (va !== vb && va === '' && !used.has(k)) { unused.add(`${page || 'index'}: ${k}`); continue }   // newly defined here, but nothing on this page reads it
        if (va !== vb) diffs.push(`${page || 'index'} ${scheme} ${st} ${k}: "${va}" -> "${vb}"`);
      }
    }
  }
  await browser.close(); A.stop(); B.stop();
  execFileSync('git', ['worktree', 'remove', '--force', refDir], { cwd: ROOT, stdio: 'ignore' });
  console.log(`${states} states, ${values} token values compared: ${diffs.length} differ`);
  if (unused.size) console.log(`now defined but read by nothing on that page (no var() uses them there): ${[...unused].join(', ')}`);
  if (diffs.length) console.log(diffs.slice(0, 40).join('\n'));
  process.exit(diffs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
