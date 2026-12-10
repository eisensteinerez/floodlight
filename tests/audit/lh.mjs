// Prompt 12: Lighthouse (performance and accessibility) per theme, on the local server (open, as on your own
// computer). Outside feeds are not reachable from the test machine, so the pages show their delayed-data states; the
// numbers compare themes and screens, not the live site's network.
// Run: node tests/audit/lh.mjs OUT.json [--routes /,#/predictions] [--themes a,b] [--gated]
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const arg = k => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1].split(',') : null;
const THEMES = arg('--themes') || ['floodlight', 'night-match', 'stadium-gold', 'team-colors', 'members-club', 'aurora-glass', 'chrono'];
const ROUTES = arg('--routes') || ['#/', '#/basketball', '#/lab/props', '#/predictions'];
const OUT = process.argv[2] || '/tmp/fl-lh.json';
// --desktop: Lighthouse's desktop preset (no phone throttling); the default is its slow-4G phone
const DESKTOP = process.argv.includes('--desktop');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const port = await freePort(), base = `http://127.0.0.1:${port}/`, data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-lh-'));
// --gated: the hosted members-only site, signed out, so '/' is the landing page with only its own scripts
const GATED = process.argv.includes('--gated');
const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: GATED ? '' : '1', FLOODLIGHT_DATA_DIR: data, ...(GATED ? { DATABASE_URL: '', RENDER: '1' } : {}) }, stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
const chromePath = require('playwright').chromium.executablePath();
const out = [];
for (const theme of THEMES) {
  const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ['--headless=new', '--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  // the theme and "onboarded", set once in this profile; Lighthouse keeps storage (disableStorageReset)
  const { chromium } = require('playwright'); const b = await chromium.connectOverCDP(`http://127.0.0.1:${chrome.port}`); const pg = await b.contexts()[0].newPage();
  await pg.goto(base); await pg.evaluate(t => { localStorage.setItem('floodlight-theme', t); localStorage.setItem('fl.themeV', '2'); localStorage.setItem('fl.onboarded', '1') }, theme); await pg.close(); await b.close();
  for (const r of ROUTES) {
    const res = await lighthouse(base + r, { port: chrome.port, onlyCategories: ['performance', 'accessibility'], disableStorageReset: true, ...(DESKTOP ? { formFactor: 'desktop', screenEmulation: { mobile: false, width: 1440, height: 900, deviceScaleFactor: 1, disabled: false }, throttling: { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1 } } : {}), output: 'json', logLevel: 'error' });
    const c = res.lhr.categories, fails = Object.values(res.lhr.audits).filter(a => a.score === 0 && c.accessibility.auditRefs.some(x => x.id === a.id)).map(a => a.id);
    out.push({ theme, route: r, perf: Math.round(c.performance.score * 100), fcp: Math.round(res.lhr.audits['first-contentful-paint'].numericValue), a11y: Math.round(c.accessibility.score * 100), lcp: Math.round(res.lhr.audits['largest-contentful-paint'].numericValue), tbt: Math.round(res.lhr.audits['total-blocking-time'].numericValue), cls: +res.lhr.audits['cumulative-layout-shift'].numericValue.toFixed(3), fails });
    if (process.env.LH_DUMP) fs.writeFileSync(process.env.LH_DUMP + '-' + r.replace(/[^a-z]/g,'') + '.json', JSON.stringify(res.lhr));
    console.log(theme, r, 'perf', out.at(-1).perf, 'fcp', out.at(-1).fcp, 'lcp', out.at(-1).lcp, 'tbt', out.at(-1).tbt, 'cls', out.at(-1).cls, 'a11y', out.at(-1).a11y, fails.join(','));
    fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  }
  await chrome.kill();
}
srv.kill(); process.exit(0);
