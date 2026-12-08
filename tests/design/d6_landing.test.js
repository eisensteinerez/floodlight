// Design v2, the signed-out landing page: the hero example reads like the product's prop card (hit and miss colours,
// the line in the line colour, hit-rate tiles in the kit's tones), the headline is shorter, the four features sit in a
// two by two grid, the record's tier is the kit tag and its loading turns into a slow state with Try again after
// 12 seconds, the header's buttons fit a 390 px phone, and the plans keep their prices (only the price row's stray
// section padding is gone).
// Run: node tests/design/d6_landing.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), assert = require('assert'), { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
let chromium;
try { ({ chromium } = require('playwright')) } catch { try { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))) } catch { console.log('skipped: Playwright is not installed'); process.exit(0) } }
const { stub } = require(path.join(ROOT, 'tests', 'ui_stub'));
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('ok -', name) } catch (e) { fails++; console.log('FAIL -', name, '\n  ', e && e.message) } };
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const STATUS = { matches: { won: 0, lost: 0 }, props: { won: 0, lost: 0 }, records: {} };

(async () => {
  const port = await freePort(), data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-d6-'));
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '', FLOODLIGHT_DATA_DIR: data, DATABASE_URL: '' }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const b = await chromium.launch();
  const open = async (w, o = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 900 ? 844 : 800 }, deviceScaleFactor: SHOTS ? (w < 900 ? 2 : 1) : 1, isMobile: w < 900, hasTouch: w < 900 });
    await stub(ctx); await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());   // the real faces: the header only overflows with the wide display face
    await ctx.route(/\/api\/me$/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null, gated: true, terms: '' }) }));
    await ctx.addInitScript(th => localStorage.setItem('floodlight-theme', th), o.theme || 'night-match');
    if (o.status !== false) await ctx.route('**/api/grading/status', r => o.hang ? null : r.fulfill({ contentType: 'application/json', body: JSON.stringify(STATUS) }));
    const p = await ctx.newPage(); await p.goto(`http://127.0.0.1:${port}/`); await p.waitForSelector('#lpH1', { timeout: 15000 }); await p.waitForTimeout(900); return p;
  };
  const shot = async (p, name, full) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`), fullPage: !!full }) };

  await t('1280: a headline of at most four lines and the whole example card in the first screen', async () => {
    const p = await open(1280);
    const r = await p.evaluate(() => { const h = document.getElementById('lpH1'), cs = getComputedStyle(h), ex = document.querySelector('.lp-ex').getBoundingClientRect();
      return { lines: Math.round(h.getBoundingClientRect().height / parseFloat(cs.lineHeight)), exBottom: ex.bottom, vh: innerHeight } });
    assert.ok(r.lines <= 4, `headline lines ${r.lines}`); assert.ok(r.exBottom <= r.vh, `example ends at ${r.exBottom}`);
    await shot(p, 'landing-1280'); await shot(p, 'landing-1280-full', true); await p.context().close();
  });

  await t('the example: cleared bars in the hit colour, short ones outlined in the miss colour, the line in the line colour', async () => {
    const p = await open(1280);
    const r = await p.evaluate(() => { const root = getComputedStyle(document.documentElement), ov = document.querySelector('#lpBars i.ov'), un = document.querySelector('#lpBars i:not(.ov)');
      const probe = v => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c };
      return { ov: getComputedStyle(ov).backgroundColor, unB: getComputedStyle(un).borderTopColor, line: getComputedStyle(document.querySelector('.lp-line')).borderTopColor,
        hit: probe('--k-over'), miss: probe('--k-under'), k: probe('--k-line'), key: document.querySelectorAll('.lp-key li').length } });
    assert.strictEqual(r.ov, r.hit); assert.strictEqual(r.unB, r.miss); assert.strictEqual(r.line, r.k); assert.strictEqual(r.key, 3);
    await p.context().close();
  });

  await t('the hit-rate tiles carry the kit tones and follow the line', async () => {
    const p = await open(1280);
    const read = () => p.$$eval('#lpRates > div', ds => ds.map(d => ({ c: d.className, t: d.innerText.replace(/\s+/g, ' ').trim() })));
    let r = await read();
    assert.deepStrictEqual(r.map(x => x.t), ['Last 5 60% 3 of 5', 'Last 10 60% 6 of 10', 'Last 20 55% 11 of 20', 'Average 25.4 median 25.5']);
    assert.deepStrictEqual(r.map(x => x.c), ['is-hit', 'is-hit', 'is-hit', 'is-avg']);
    await p.locator('#lpLine').fill('30.5'); await p.waitForTimeout(200); r = await read();
    assert.ok(/is-miss/.test(r[1].c), r[1].c); assert.match(r[1].t, /^Last 10 \d+% \d of 10$/);
    await p.context().close();
  });

  await t('features: a two by two grid on a laptop, one column on a phone', async () => {
    for (const [w, cols] of [[1280, 2], [390, 1]]) {
      const p = await open(w);
      const xs = await p.$$eval('.lp-how .lp-row', rs => [...new Set(rs.map(r => Math.round(r.getBoundingClientRect().left)))]);
      assert.strictEqual(xs.length, cols, `${w}: ${xs}`); await p.context().close();
    }
  });

  await t('390: the header fits, nothing runs off the side, the controls are 44 px', async () => {
    const p = await open(390);
    const r = await p.evaluate(() => { const vw = document.documentElement.clientWidth, out = [];
      for (const el of document.querySelectorAll('.lp-nav a, .lp-nav button, .lp-hero *, .lp-ex *')) { const b = el.getBoundingClientRect(); if (b.width && getComputedStyle(el).visibility !== 'hidden' && (b.right > vw + 0.5 || b.left < -0.5) && !el.closest('.sr-only, .skip')) out.push(el.className || el.tagName) }
      const small = [...document.querySelectorAll('.lp-nav-acts .bt, .lp-cta .bt, #lpLine')].filter(e => e.getBoundingClientRect().height < 44).map(e => e.className || e.id);
      return { out, small } });
    assert.deepStrictEqual(r.out, []); assert.deepStrictEqual(r.small, []);
    await shot(p, 'landing-390'); await shot(p, 'landing-390-full', true); await p.context().close();
  });

  await t('the record: the tier is the kit tag; a slow load turns into "Try again" after 12 seconds, and Try again loads it', async () => {
    const p = await open(1280, { hang: true });
    assert.strictEqual(await p.locator('#lpRecord [role="status"]').count(), 1);
    await p.waitForSelector('#lpRecord .lp-rec-slow button[data-lp="record"]', { timeout: 14000 });
    await p.context().unroute('**/api/grading/status'); await p.context().route('**/api/grading/status', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(STATUS) }));
    await p.locator('#lpRecord button[data-lp="record"]').click(); await p.waitForSelector('#lpRecord .lp-rec-k', { timeout: 5000 });
    const tags = await p.$$eval('#lpRecord .lp-rec-tier .kit-tag', xs => xs.map(x => x.textContent));
    assert.deepStrictEqual(tags, ['Early results', 'Early results']);
    await p.context().close();
  });

  await t('plans keep their prices, and the price row sits under the plan name', async () => {
    const p = await open(1280); await p.waitForSelector('.lp-plan', { timeout: 10000 });
    const r = await p.$$eval('.lp-plan', ps => ps.map(x => { const pr = x.querySelector('.lp-price'), h = x.querySelector('h3');
      return { price: pr.querySelector('b').textContent, gap: Math.round(pr.querySelector('b').getBoundingClientRect().top - h.getBoundingClientRect().bottom) } }));
    assert.deepStrictEqual(r.map(x => x.price), ['$0', '$4.99', '$29.99', '$9.99']);
    for (const x of r) assert.ok(x.gap < 40, `price ${x.price} sits ${x.gap}px under its name`);
    await p.context().close();
  });

  await t('light theme: the example keeps readable hit and miss figures', async () => {
    const themes = await (async () => { const s = fs.readFileSync(path.join(ROOT, 'tokens.css'), 'utf8'); return [...new Set([...s.matchAll(/data-theme="([a-z-]+)"/g)].map(m => m[1]))] })();
    for (const th of themes) {
      const p = await open(1280, { theme: th });
      const r = await p.evaluate(() => { const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b };
        const tile = document.querySelector('#lpRates > div.is-hit, #lpRates > div.is-hit2'), fg = getComputedStyle(tile.querySelector('b')).color;
        const card = getComputedStyle(document.querySelector('.lp-ex')).backgroundColor;
        const a = lum(fg), c = lum(card); return (Math.max(a, c) + .05) / (Math.min(a, c) + .05) });
      assert.ok(r >= 3, `${th}: hit figure contrast ${r.toFixed(2)}`); await p.context().close();
    }
  });

  await b.close(); srv.kill(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();
