// Shared harness for the chart checks (Agent 2, Dec 12 2026): serves this checkout as static files (the demo loads
// /tokens.css, /flchart.css, /flchart.js, the fonts) on a free port and opens tests/redesign/chart-demo.html in Chromium.
// Team logos come from a CDN the test machine can't reach, so logo requests get a neutral stand-in badge (a grey circle
// with the abbreviation); a request for "nologo" fails, to exercise the chart's broken-image path.
//   const { boot } = require('./chart_harness'); const H = await boot(); const p = await H.page(1440); …; await H.close()
const path = require('path'), net = require('net'), { spawn } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const badge = ab => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#344155"/><text x="20" y="25" font-family="Arial" font-size="${ab.length > 3 ? 11 : 13}" font-weight="700" fill="#F5F6F8" text-anchor="middle">${ab}</text></svg>`;

async function boot() {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`;
  const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + 'flchart.js')).ok) break } catch {} await new Promise(r => setTimeout(r, 150)) }
  const browser = await chromium.launch();
  const page = async (w, o = {}) => {
    const phone = w < 600;
    const ctx = await browser.newContext({ viewport: { width: w, height: o.h || (phone ? 844 : 900) }, hasTouch: o.touch ?? phone, isMobile: phone, deviceScaleFactor: o.dpr || 1,
      timezoneId: 'America/New_York', reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
    await ctx.route(/teamlogos/, r => { const ab = (r.request().url().match(/\/(\w+)\.png/) || [])[1] || ''; if (ab === 'nologo') return r.abort();
      r.fulfill({ contentType: 'image/svg+xml', body: badge(ab.toUpperCase()) }) });
    const pg = await ctx.newPage(); pg.errors = []; pg.on('pageerror', e => pg.errors.push(e.message));
    await pg.goto(base + (o.path || 'tests/redesign/chart-demo.html'), { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(o.wait ?? 900);
    return pg;
  };
  return { base, browser, page, close: async () => { await browser.close(); srv.kill() } };
}
module.exports = { boot, ROOT };

// node tests/redesign/chart_harness.js <out dir> [widths…]: full-page and per-case screenshots at each width
if (require.main === module) (async () => {
  const fs = require('fs'), [out = '/tmp/chart-shots', ...ws] = process.argv.slice(2), widths = ws.length ? ws.map(Number) : [1440, 1024, 390, 320];
  fs.mkdirSync(out, { recursive: true });
  const H = await boot();
  for (const w of widths) {
    const p = await H.page(w);
    await p.screenshot({ path: path.join(out, `demo-${w}-full.png`), fullPage: true });
    for (const s of await p.$$('section.case')) { const id = await s.evaluate(e => (e.querySelector('[id^=ch-]') || {}).id || 'x'); await s.screenshot({ path: path.join(out, `${w}-${id}.png`) }) }
    console.log('shot', w, p.errors.length ? 'errors: ' + p.errors.join(' | ') : 'ok');
    await p.context().close();
  }
  await H.close();
})();
