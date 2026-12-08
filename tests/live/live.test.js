// Live-site verification: the vault's "checked on stand-in data only" list, run against the real site.
//
// Run:   FLOODLIGHT_TEST_USER=… FLOODLIGHT_TEST_PASS=… node tests/live/live.test.js
//        FLOODLIGHT_URL=https://… to point it somewhere else (default: the live site).
//        --stub runs it against a local server with the stand-in feeds (tests/ui_stub.js), to check the harness itself.
//        --only=PR70,PR73 runs some checks only.
//
// Writes docs/live-verification-<date>.md and screenshots in docs/live-verification/<date>/.
// Read-only against production: it signs in, opens pages and reads /api answers. It never follows, saves or shares,
// posts to Discord, grades, uses Stripe, sends a support ticket or touches another member; a check that would need
// one of those is "manual". It is safe to re-run every day.
//
// Each check returns pass, fail, not testable today (the slate has nothing to look at, with the reason) or manual (needs
// a person: a second account, a phone, a real notification). Nothing here signs up for an account.
const path = require('path'), fs = require('fs');
let chromium;
try { ({ chromium } = require('playwright')) } catch { try { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))) } catch { console.log('skipped: Playwright is not installed (npm i -g playwright && npx playwright install chromium)'); process.exit(0) } }
const { CHECKS } = require('./checks');

const ROOT = path.join(__dirname, '..', '..');
const ARGS = process.argv.slice(2), STUB = ARGS.includes('--stub');
const ONLY = (ARGS.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const DATE = new Date().toISOString().slice(0, 10);
const OUT_MD = path.join(ROOT, 'docs', `live-verification-${DATE}${STUB ? '-stub' : ''}.md`);
const SHOTS = path.join(ROOT, 'docs', 'live-verification', DATE + (STUB ? '-stub' : ''));
const SLOW_MS = 2000;

async function startStubServer() {
  const net = require('net'), { spawn } = require('child_process'), os = require('os');
  const port = await new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-live-'));
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '1', FLOODLIGHT_DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base + '/api/version')).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  return { base, stop: () => srv.kill() };
}

(async () => {
  let base = (process.env.FLOODLIGHT_URL || 'https://floodlight-x9sl.onrender.com').replace(/\/$/, ''), server = null;
  const user = process.env.FLOODLIGHT_TEST_USER, pass = process.env.FLOODLIGHT_TEST_PASS;
  if (STUB) { server = await startStubServer(); base = server.base }
  else if (!user || !pass) {
    console.log(`The live check needs a test account. Set FLOODLIGHT_TEST_USER and FLOODLIGHT_TEST_PASS for a member account made
for testing (not the owner's), then run this again. Nothing was checked. The checklist it will run is in docs/live-verification.md.`);
    process.exit(2);
  }
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (STUB) await require('../ui_stub').stub(ctx);
  await ctx.addInitScript(() => { try { localStorage.setItem('fl.onboarded', '1') } catch {} });

  // sign in once; the session cookie is shared by every page in this context
  if (!STUB) {
    const r = await ctx.request.post(base + '/api/auth/login', { data: { username: user, password: pass } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok() || d.need2fa) { console.log(`Signing in as the test account failed (${r.status()}${d.need2fa ? ', it has two-step sign-in on: turn it off for the test account' : ''}: ${d.error || ''}).`); await browser.close(); process.exit(2) }
  }

  /* every request the pages make: timing, status, which host, CORS failures */
  const net = [];
  const watch = page => {
    const t0 = new Map();
    page.on('request', q => t0.set(q, Date.now()));
    page.on('requestfinished', async q => { const r = await q.response().catch(() => null); net.push({ url: q.url(), method: q.method(), status: r ? r.status() : 0, ms: Date.now() - (t0.get(q) || Date.now()), page: page._flCheck || '' }) });
    page.on('requestfailed', q => net.push({ url: q.url(), method: q.method(), status: 0, ms: Date.now() - (t0.get(q) || Date.now()), fail: q.failure()?.errorText || 'failed', page: page._flCheck || '' }));
    page.on('console', m => { if (m.type() === 'error') (page._flErrors ||= []).push(m.text().slice(0, 300)) });
    page.on('pageerror', e => (page._flErrors ||= []).push(String(e.message).slice(0, 300)));
  };

  const results = [];
  const list = CHECKS.filter(c => !ONLY.length || ONLY.includes(c.pr));
  for (const c of list) {
    const page = await ctx.newPage(); page._flCheck = c.id; watch(page);
    const h = helpers(page, base, c.id);
    let res;
    try { res = await Promise.race([c.run(h), new Promise((_, no) => setTimeout(() => no(new Error('took over 90 s')), 90000))]) }
    catch (e) { res = { status: 'fail', note: 'error: ' + String(e.message).split('\n')[0].slice(0, 240) } }
    try { await h.shots() } catch {}
    res.errors = (page._flErrors || []).filter(x => !/favicon|ERR_BLOCKED_BY_CLIENT/.test(x)).slice(0, 5);
    results.push({ ...c, ...res });
    console.log(`${res.status.padEnd(12)} ${c.id} ${c.title}${res.note ? ' · ' + res.note : ''}`);
    await page.close();
  }
  // whatever a check wrote to the test account is removed here, even if the check failed half way
  for (const c of list) if (c.cleanup) { const page = await ctx.newPage(); try { await c.cleanup(helpers(page, base, c.id)) } catch (e) { console.log('cleanup failed for', c.id, e.message) } await page.close() }

  /* the baseline: one ordinary signed-in page load of Home */
  const page = await ctx.newPage(); page._flCheck = 'baseline'; const loadNet = []; const t0 = new Map();
  page.on('request', q => t0.set(q, Date.now()));
  page.on('requestfinished', async q => { const r = await q.response().catch(() => null); loadNet.push({ url: q.url(), status: r ? r.status() : 0, ms: Date.now() - (t0.get(q) || Date.now()) }) });
  page.on('requestfailed', q => loadNet.push({ url: q.url(), status: 0, ms: Date.now() - (t0.get(q) || Date.now()), fail: q.failure()?.errorText || '' }));
  const tLoad = Date.now(); await page.goto(base + '/', { waitUntil: 'load' }); const loadMs = Date.now() - tLoad;
  await page.waitForTimeout(8000); await page.close();
  await browser.close(); server?.stop();

  fs.writeFileSync(OUT_MD, report({ base, results, net, loadNet, loadMs }));
  const bad = results.filter(r => r.status === 'fail').length;
  console.log(`\n${results.filter(r => r.status === 'pass').length} pass, ${bad} fail, ${results.filter(r => r.status === 'not testable').length} not testable today, ${results.filter(r => r.status === 'manual').length} manual\nreport: ${path.relative(ROOT, OUT_MD)}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });

function helpers(page, base, id) {
  const shots = [];
  const h = {
    page, base,
    async go(hash = '', { width = 1440, height = 900 } = {}) {
      await page.setViewportSize({ width, height });
      await page.goto(base + '/' + hash, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.documentElement.classList.contains('fl-gating') && document.readyState === 'complete', null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(2500);
    },
    page_: name => page.evaluate(n => window.flPages?.show(n), name).then(() => page.waitForTimeout(2500)),
    text: sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).map(e => e.innerText).join('\n'), sel),
    count: sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).length, sel),
    js: (fn, arg) => page.evaluate(fn, arg),
    api: async url => { const r = await page.request.get(base + url); return { status: r.status(), body: await r.json().catch(() => null) } },
    wait: (fn, ms = 15000, arg) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false),
    // a screenshot at 1440 and at 390 of whatever the check left on screen
    async shots() {
      for (const w of [1440, 390]) {
        await page.setViewportSize({ width: w, height: w < 900 ? 844 : 900 }); await page.waitForTimeout(400);
        const f = path.join(SHOTS, `${id}-${w}.png`); await page.screenshot({ path: f }); shots.push(f);
      }
    },
  };
  return h;
}

function report({ base, results, net, loadNet, loadMs }) {
  const host = u => { try { return new URL(u).host } catch { return '?' } };
  const own = host(base), rel = u => { try { const x = new URL(u); return x.pathname + (x.search.length > 60 ? x.search.slice(0, 60) + '…' : x.search) } catch { return u } };
  const icon = { pass: '✅ pass', fail: '❌ fail', 'not testable': '⏸ not testable today', manual: '👤 manual' };
  const L = [];
  L.push(`# Live verification, ${DATE}`, '', `Site: ${base}. Run with \`node tests/live/live.test.js\`${STUB ? ' --stub (stand-in feeds, not the live site)' : ''}.`, '');
  const by = s => results.filter(r => r.status === s).length;
  L.push(`**${by('pass')} pass · ${by('fail')} fail · ${by('not testable')} not testable today · ${by('manual')} manual** of ${results.length} checks.`, '');
  L.push('| Check | PR | What | Result | Finding |', '|---|---|---|---|---|');
  for (const r of results) L.push(`| ${r.id} | ${r.pr} | ${r.title} | ${icon[r.status] || r.status} | ${(r.note || '').replace(/\|/g, '/')}${r.errors?.length ? ` (console: ${r.errors.length} error${r.errors.length > 1 ? 's' : ''})` : ''} |`);
  L.push('', `Screenshots at 1440 and 390 px: \`${path.relative(ROOT, SHOTS)}/<check>-<width>.png\`.`, '');
  const errs = results.filter(r => r.errors?.length);
  if (errs.length) { L.push('## Console errors', ''); for (const r of errs) for (const e of r.errors) L.push(`- ${r.id}: \`${e.replace(/`/g, "'")}\``); L.push('') }
  const sameBad = net.filter(n => host(n.url) === own && (n.status >= 400 || n.status === 0 || n.ms > SLOW_MS));
  L.push('## Same-origin requests that failed or took over 2 s', '');
  if (!sameBad.length) L.push('None.'); else { L.push('| Check | Request | Status | ms |', '|---|---|---|---|'); for (const n of sameBad.slice(0, 80)) L.push(`| ${n.page} | \`${n.method} ${rel(n.url)}\` | ${n.status || n.fail} | ${n.ms} |`) }
  L.push('', '## Slowest 10 endpoints (all checks)', '', '| Endpoint | Status | ms |', '|---|---|---|');
  const api = [...net].filter(n => host(n.url) === own && /\/api\//.test(n.url)).sort((a, b) => b.ms - a.ms).slice(0, 10);
  for (const n of api) L.push(`| \`${rel(n.url)}\` | ${n.status || n.fail} | ${n.ms} |`);
  L.push('', `## Baseline: one signed-in load of Home`, '', `\`load\` event after ${loadMs} ms; ${loadNet.length} requests in the first 8 s after it.`, '');
  const third = loadNet.filter(n => host(n.url) !== own), groups = {};
  for (const n of third) { const g = groups[host(n.url)] ||= { n: 0, ms: 0, bad: 0 }; g.n++; g.ms = Math.max(g.ms, n.ms); if (n.status >= 400 || n.status === 0) g.bad++ }
  L.push('Third-party calls made by the browser:', '', '| Host | Calls | Failed | Slowest ms |', '|---|---|---|---|');
  for (const [hn, g] of Object.entries(groups).sort((a, b) => b[1].n - a[1].n)) L.push(`| ${hn} | ${g.n} | ${g.bad} | ${g.ms} |`);
  const cors = loadNet.filter(n => n.status === 0 && /CORS|ERR_FAILED|blocked/i.test(n.fail || ''));
  L.push('', `CORS or blocked failures: ${cors.length}${cors.length ? '' : '.'}`); for (const n of cors.slice(0, 20)) L.push(`- \`${n.url.slice(0, 140)}\` ${n.fail}`);
  const slow = loadNet.filter(n => n.ms > SLOW_MS).sort((a, b) => b.ms - a.ms);
  L.push('', `Requests over 2 s on that load: ${slow.length}${slow.length ? '' : '.'}`); for (const n of slow.slice(0, 20)) L.push(`- ${n.ms} ms \`${(host(n.url) === own ? rel(n.url) : n.url).slice(0, 140)}\``);
  L.push('', '<details><summary>Every request on that load</summary>', '', '| ms | Status | URL |', '|---|---|---|');
  for (const n of [...loadNet].sort((a, b) => b.ms - a.ms)) L.push(`| ${n.ms} | ${n.status || n.fail} | \`${n.url.slice(0, 150)}\` |`);
  L.push('', '</details>', '');
  return L.join('\n');
}
