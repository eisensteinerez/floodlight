// The signed-out landing page (premium pass): a centred headline with the sign-up button and the top of the product
// window in the first screen; the window is a sample prop board and a game log that work (choose a player, move the
// line; hit and miss colours, the line in the line colour, hit-rate tiles in the kit's tones); the record in brief
// shows real counts by the sample-size rule; three features, three steps; sections fade in and numbers count up
// unless reduced motion is asked for; the record's loading turns into a slow state with Try again after 8 seconds;
// the header's buttons fit a 390 px phone; the plans keep their prices.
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
    const ctx = await b.newContext({ viewport: { width: w, height: w < 900 ? 844 : 800 }, deviceScaleFactor: SHOTS ? (w < 900 ? 2 : 1) : 1, isMobile: w < 900, hasTouch: w < 900, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
    await stub(ctx); await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());   // the real faces: the header only overflows with the wide display face
    await ctx.route(/\/api\/me$/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null, gated: true, terms: '' }) }));
    await ctx.addInitScript(th => localStorage.setItem('floodlight-theme', th), o.theme || 'night-match');
    if (o.status !== false) await ctx.route('**/api/grading/status', r => o.hang ? null : r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.statusBody || STATUS) }));
    const p = await ctx.newPage(); await p.goto(`http://127.0.0.1:${port}/`); await p.waitForSelector('#lpH1', { timeout: 15000 }); await p.waitForTimeout(900); return p;
  };
  const shot = async (p, name, full) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`), fullPage: !!full }) };

  await t('1280: a headline of at most three lines, the sign-up button and the top of the product window in the first screen', async () => {
    const p = await open(1280);
    const r = await p.evaluate(() => { const h = document.getElementById('lpH1'), cs = getComputedStyle(h), win = document.querySelector('.lp-win').getBoundingClientRect(), cta = document.querySelector('.lp-cta .bt').getBoundingClientRect();
      return { lines: Math.round(h.getBoundingClientRect().height / parseFloat(cs.lineHeight)), winTop: win.top, cta: cta.bottom, vh: innerHeight, navLink: getComputedStyle(document.querySelector('.lp-nav nav a')).color, ink: getComputedStyle(document.querySelector('.lp-lead')).color } });
    assert.ok(r.lines <= 3, `headline lines ${r.lines}`); assert.ok(r.cta < r.vh, `button ends at ${r.cta}`); assert.ok(r.winTop < r.vh - 40, `product window starts at ${r.winTop}`);
    assert.strictEqual(r.navLink, r.ink, 'the header links are ink, not the accent');
    await shot(p, 'landing-1280'); await shot(p, 'landing-1280-full', true); await p.context().close();
  });

  await t('the product window: choosing a player on the board opens their games, and moving the line recounts that row', async () => {
    const p = await open(1280);
    assert.strictEqual(await p.locator('#lpBoard tr').count(), 5); assert.match(await p.locator('.lp-win-bar').innerText(), /Sample data/);
    await p.locator('#lpBoard [data-lp-s="f"]').click(); await p.waitForTimeout(200);
    let r = await p.evaluate(() => ({ name: document.getElementById('lpExName').textContent, on: document.querySelector('#lpBoard tr.on').dataset.row, pressed: document.querySelector('#lpBoard [data-lp-s="f"]').getAttribute('aria-pressed'),
      focus: document.activeElement?.dataset.lpS, bars: document.querySelectorAll('#lpBars svg.kit-bars-svg path.bar').length, line: document.querySelector('#lpBars svg.kit-bars-svg').dataset.line, l10: document.querySelector('#lpRates > div:nth-child(2)').innerText.replace(/\s+/g, ' ') }));
    assert.deepStrictEqual(r, { name: 'Sample forward', on: 'f', pressed: 'true', focus: 'f', bars: 20, line: '8.5', l10: 'Last 10 70% 7 of 10' });
    await p.locator('#lpLine').fill('10.5'); await p.waitForTimeout(200);
    r = await p.evaluate(() => ({ row: document.querySelector('#lpBoard tr.on').innerText.replace(/\s+/g, ' '), tile: document.querySelector('#lpRates > div:nth-child(2)').innerText.replace(/\s+/g, ' ') }));
    assert.match(r.row, /Sample forward Rebounds 10\.5 /); assert.ok(r.row.includes(r.tile.replace('Last 10 ', '').replace(' of ', '/').replace('% ', '% ')), `${r.row} | ${r.tile}`);
    await p.context().close();
  });

  await t('the record in brief: real counts, a rate only from 25 graded, "limited sample" under 100, nothing when the record is empty', async () => {
    let p = await open(1280, { statusBody: { matches: { won: 31, lost: 22, published: 4 }, props: { won: 7, lost: 3, published: 6 }, records: {} } });
    await p.waitForSelector('#lpProof[data-live]', { timeout: 8000 }); await p.waitForTimeout(1300);
    const txt = (await p.locator('#lpProof').innerText()).replace(/\s+/g, ' ');
    assert.match(txt, /Picks graded 63 /); assert.match(txt, /Game picks 58% 31–22 · limited sample/); assert.match(txt, /Player props 7–3 hits–misses, early results/); assert.match(txt, /Locked and waiting 10 /);
    assert.strictEqual(await p.locator('#lpProof [data-n]').count(), 0, 'the count-up has finished and left the real text');
    await p.context().close();
    p = await open(1280);   // nothing graded, nothing waiting: the three rules stay
    await p.waitForSelector('#lpRecord .lp-rec-k'); assert.match(await p.locator('#lpProof').innerText(), /Locked before the start[\s\S]*Misses stay on the record/);
    await p.context().close();
  });

  await t('motion: sections wait to be scrolled to; with reduced motion nothing is hidden and nothing counts', async () => {
    let p = await open(1280);
    let r = await p.evaluate(() => ({ on: document.querySelector('.lp').classList.contains('fl-rv-on'), hidden: [...document.querySelectorAll('[data-rv]')].filter(e => getComputedStyle(e).opacity === '0').length, n: document.querySelectorAll('[data-rv]').length }));
    assert.ok(r.on && r.hidden > 0, JSON.stringify(r));
    await p.evaluate(() => document.getElementById('lpFaqH').scrollIntoView()); await p.waitForTimeout(900);
    assert.strictEqual(await p.evaluate(() => getComputedStyle(document.querySelector('.lp-faq [data-rv]')).opacity), '1');
    await p.context().close();
    p = await open(1280, { reduce: true });
    r = await p.evaluate(() => ({ on: document.querySelector('.lp').classList.contains('fl-rv-on'), hidden: [...document.querySelectorAll('[data-rv]')].filter(e => getComputedStyle(e).opacity !== '1').length, anim: getComputedStyle(document.querySelector('.lp-win')).animationName, cu: document.querySelectorAll('.fl-cu').length }));
    assert.deepStrictEqual(r, { on: false, hidden: 0, anim: 'none', cu: 0 });
    await p.context().close();
  });

  await t('the example is the shared bar chart: 20 bars, hits and misses counted against the line, redrawn when the line moves', async () => {
    const p = await open(1280);
    const look = () => p.evaluate(() => { const svg = document.querySelector('#lpBars svg.kit-bars-svg');
      return { shared: !!window.flKit?.bars && !!svg, hit: svg.querySelectorAll('path.bar.o').length, miss: svg.querySelectorAll('path.bar.u').length, line: svg.dataset.line, label: svg.getAttribute('aria-label'), old: document.querySelectorAll('#lpBars > i, .lp-line').length } });
    let r = await look();
    assert.ok(r.shared, 'not the shared chart'); assert.strictEqual(r.old, 0); assert.strictEqual(r.hit + r.miss, 20); assert.strictEqual(r.hit, 11); assert.strictEqual(r.line, '24.5');
    assert.match(r.label, /Points, last 20 games, against a line of 24\.5: over in 11 of 20/);
    await p.locator('#lpLine').fill('20.5'); await p.waitForTimeout(200);
    r = await look(); assert.strictEqual(r.line, '20.5'); assert.strictEqual(r.hit, 17, 'bars recounted against the new line');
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

  await t('features: three across on a laptop, one column on a phone; how it works has three steps', async () => {
    for (const [w, cols] of [[1280, 3], [390, 1]]) {
      const p = await open(w);
      const xs = await p.$$eval('.lp-feat', rs => [...new Set(rs.map(r => Math.round(r.getBoundingClientRect().left)))]);
      assert.strictEqual(xs.length, cols, `${w}: ${xs}`); assert.strictEqual(await p.locator('.lp-steps > li').count(), 3);
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${w}: the page scrolls sideways`);
      await p.context().close();
    }
  });

  await t('390: the header fits, nothing runs off the side, the controls are 44 px', async () => {
    const p = await open(390);
    const r = await p.evaluate(() => { const vw = document.documentElement.clientWidth, out = [];
      for (const el of document.querySelectorAll('.lp-nav a, .lp-nav button, .lp-hero *, .lp-ex *, .lp-proof *, .lp-feat *, .lp-rec *, .lp-steps *')) { const b = el.getBoundingClientRect(); if (b.width && getComputedStyle(el).visibility !== 'hidden' && (b.right > vw + 0.5 || b.left < -0.5) && !el.closest('.sr-only, .skip')) out.push((el.className || el.tagName) + ' in ' + el.parentElement.className + ' ' + Math.round(b.left) + '-' + Math.round(b.right)) }
      const small = [...document.querySelectorAll('.lp-nav-acts .bt, .lp-cta .bt, #lpLine, #lpBoard button')].filter(e => e.getBoundingClientRect().height && e.getBoundingClientRect().height < 44).map(e => e.className || e.id);
      return { out, small } });
    assert.deepStrictEqual(r.out, []); assert.deepStrictEqual(r.small, []);
    await shot(p, 'landing-390'); await shot(p, 'landing-390-full', true); await p.context().close();
  });

  await t('the record: the tier is the kit tag; a slow load turns into "Try again" after 8 seconds, and Try again loads it', async () => {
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
        const card = getComputedStyle(document.querySelector('.lp-win')).backgroundColor;
        const a = lum(fg), c = lum(card); return (Math.max(a, c) + .05) / (Math.min(a, c) + .05) });
      assert.ok(r >= 3, `${th}: hit figure contrast ${r.toFixed(2)}`); await p.context().close();
    }
  });

  await b.close(); srv.kill(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();
