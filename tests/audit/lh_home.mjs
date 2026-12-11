// Home on Lighthouse's phone preset WITH data: the stand-in scoreboards (tests/ui_stub.js) and a board of open lines
// answer, so Home draws its Top plays, record and games as it does live. lh.mjs blocks outside feeds, which hides the
// cost of everything Home draws after its data arrives. Run: node tests/audit/lh_home.mjs [runs=3] [--kept] [--dump DIR]
//   --kept: a return visit (the scoreboard and Top plays kept on the device from an earlier load)
// Nothing is attached to the browser while Lighthouse measures. A browser driver answering the feeds (Playwright routes)
// made every frame wait on it: the same page scored 20 points lower and showed 3 s more Speed Index. So a small proxy in
// front of server.py answers the feeds instead: it adds one script to the page that sends outside fetches to the proxy,
// and the proxy answers them from tests/ui_stub.js. Outside images are not answered (they fail, as lh.mjs has them).
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const { handle } = require(path.join(ROOT, 'tests', 'ui_stub.js')), { chromium } = require('playwright');
import http from 'node:http';
const RUNS = +process.argv[2] || 3, KEPT = process.argv.includes('--kept'), DUMP = process.argv.includes('--dump') ? process.argv[process.argv.indexOf('--dump') + 1] : '';
const NOW = Date.now(), H = 36e5, D = 864e5;
const log = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Celtics' : 'Lakers', i % 4 === 0 ? 'BOS' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const row = o => ({ player: o.player, team: o.team || 'MIN', opp: o.opp || 'MEM', k: o.k || 'pts', label: o.label || 'Points', line: o.line, side: 'over', start: new Date(NOW + 4 * H).toISOString(), photo: '', edgeMkt: o.em,
  books: ['prizepicks', 'sleeper'], offers: [{ book: 'prizepicks', line: o.line }, { book: 'sleeper', line: o.line, pOver: o.pOver ?? .5 }], games: log(o.vals), l10: 0, teamOk: true, teamName: o.teamName || 'Timberwolves',
  mid: `nba:${o.player}:${o.k || 'pts'}`, status: 'open', eventId: 'ev-' + (o.team || 'MIN'), verifiedAt: Math.round(NOW / 1000) - 60 });
const ROWS = [row({ player: 'LeBron James', team: 'LAL', opp: 'BOS', teamName: 'Lakers', line: 24.5, em: 4.2, pOver: .45, vals: [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24] }),
  row({ player: 'Anthony Edwards', line: 26.5, em: 6.5, pOver: .52, vals: [31, 24, 29, 33, 22, 28, 35, 27, 30, 25, 26, 29] }),
  row({ player: 'Rudy Gobert', k: 'reb', label: 'Rebounds', line: 11.5, em: 3.1, vals: [12, 14, 9, 13, 11, 15, 10, 12, 13, 14, 9, 12] }),
  row({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, em: 9.1, pOver: .48, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] }),
  row({ player: 'Jayson Tatum', team: 'BOS', opp: 'LAL', teamName: 'Celtics', line: 27.5, em: 2.2, vals: [25, 31, 22, 28, 30, 26, 24, 33, 21, 29, 27, 28] })];
const board = rows => ({ at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, rows, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true });
const graded = (won, lost) => [...Array(won + lost)].map((_, i) => ({ key: 'nba:r' + i, sport: 'nba', player: 'P' + i, team: 'NY', opp: 'BOS', k: 'pts', label: 'Points', line: 20.5, side: 'over',
  start: NOW / 1000 - (i + 2) * 86400, ours: .6, market: .52, edge: 8, books: ['prizepicks'], state: i < won ? 'won' : 'lost', result: i < won ? 'won' : 'lost', actual: '25' }));
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const up = await freePort(), port = await freePort(), base = `http://127.0.0.1:${port}/`, data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-lhh-'));
const srv = spawn('python3', ['server.py', String(up)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '1', FLOODLIGHT_DATA_DIR: data }, stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${up}/`)).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
/* the one script added to the page: Stadium Gold and "already onboarded" (a member's device), and outside fetches go to the proxy */
const INJECT = `<script>try{localStorage.setItem('floodlight-theme','stadium-gold');localStorage.setItem('fl.themeV','3');localStorage.setItem('fl.onboarded','1')}catch(e){}
(function(){var f=window.fetch;window.fetch=function(u,o){try{var s=typeof u==='string'?u:u.url;if(s.indexOf('http')===0&&s.indexOf(location.origin)!==0)u='/__feed?u='+encodeURIComponent(s)}catch(e){}return f.call(this,u,o)}})();</script>`;
const J = (res, body) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)) };
const proxy = http.createServer((req, res) => {
  const u = new URL(req.url, base);
  if (u.pathname === '/__feed') { const x = handle(u.searchParams.get('u')); if (x === 404 || x === 'img') { res.writeHead(404); return res.end('{}') } return J(res, x) }
  if (u.pathname === '/api/lab/board') return J(res, board(u.searchParams.get('sport') === 'nba' ? ROWS : []));
  if (u.pathname === '/api/record') return J(res, { entries: [], upcoming: [] });
  if (u.pathname === '/api/props/record') return J(res, { entries: graded(26, 14) });
  const page = u.pathname === '/' || u.pathname.endsWith('.html');
  /* A real connection never hands over the scripts in the same instant as the page. On this machine it can, and then
     they run before the first frame is drawn, which no visitor's browser does; so each script waits 120 ms here. */
  if (/^\/dist\/.+\.js$/.test(u.pathname) && !req._late) { req._late = 1; return setTimeout(() => proxy.emit('request', req, res), +process.env.LH_LATE || 120) }
  const r = http.request({ host: '127.0.0.1', port: up, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${up}`, ...(page ? { 'accept-encoding': 'identity' } : {}) } }, ur => {
    if (!page || !/text\/html/.test(ur.headers['content-type'] || '')) { res.writeHead(ur.statusCode, ur.headers); return ur.pipe(res) }
    const chunks = []; ur.on('data', c => chunks.push(c)); ur.on('end', () => { const html = Buffer.concat(chunks).toString('utf8').replace('<head>', '<head>' + INJECT), h = { ...ur.headers }; delete h['content-length']; delete h['content-security-policy'];
      res.writeHead(ur.statusCode, h); res.end(html) }) });
  r.on('error', () => { res.writeHead(502); res.end() }); req.pipe(r);
});
await new Promise(r => proxy.listen(port, '127.0.0.1', r));
if (process.env.LH_SERVE) { console.log(base); await new Promise(() => {}) }   // only the proxy, to look at the page by hand
const chrome = await chromeLauncher.launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox'] });
if (KEPT) {   // the earlier visit that leaves the scoreboard and Top plays on the device; the driver lets go before anything is measured
  const b = await chromium.connectOverCDP(`http://127.0.0.1:${chrome.port}`), pg = await b.contexts()[0].newPage();
  await pg.goto(base); await pg.waitForSelector('.hm-ft', { timeout: 20000 }).catch(() => console.log('no plays on the warm-up load')); await pg.waitForTimeout(1500);
  await pg.goto('about:blank'); await b.close();
}
const out = [];
for (let i = 0; i < RUNS; i++) {
  const res = await lighthouse(base + (process.env.LH_HASH || ''), { port: chrome.port, onlyCategories: ['performance'], disableStorageReset: KEPT, logLevel: 'error' });
  const a = res.lhr.audits, v = k => Math.round(a[k].numericValue);
  const lcpEl = a['lcp-breakdown-insight']?.details?.items?.find?.(x => x.type === 'node')?.selector || '';
  const o = { perf: Math.round(res.lhr.categories.performance.score * 100), fcp: v('first-contentful-paint'), lcp: v('largest-contentful-paint'), tbt: v('total-blocking-time'), cls: +a['cumulative-layout-shift'].numericValue.toFixed(3), si: v('speed-index'), lcpEl };
  out.push(o); console.log(JSON.stringify(o));
  if (DUMP) { fs.mkdirSync(DUMP, { recursive: true }); fs.writeFileSync(path.join(DUMP, `home-${KEPT ? 'kept' : 'cold'}-${i}.json`), JSON.stringify(res.lhr)); if (process.env.LH_TRACE) fs.writeFileSync(path.join(DUMP, `trace-${i}.json`), JSON.stringify(res.artifacts.Trace || res.artifacts.traces?.defaultPass)) }
}
const med = k => out.map(o => o[k]).sort((x, y) => x - y)[Math.floor(out.length / 2)];
console.log('median', JSON.stringify({ perf: med('perf'), fcp: med('fcp'), lcp: med('lcp'), tbt: med('tbt'), cls: med('cls'), si: med('si') }));
await chrome.kill(); proxy.close(); srv.kill(); process.exit(0);
