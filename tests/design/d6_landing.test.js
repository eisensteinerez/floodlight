// The signed-out landing page (Dec 12 2026 redesign, Agent 8): a compact headline and the sign-up button beside the
// real chart (flchart.js) in the first screen, with Desmond Bane's real game log labelled as an example; the record in
// brief shows real counts by the sample-size rule; four feature rows drawn from the same real games; no section waits
// to be scrolled to and no number counts up (Dec 11); the record's loading turns into a slow state with Try again after
// 8 seconds; the header's buttons fit a 390 px phone; the plans keep their prices (plans.json).
// Interactions, onboarding and hints: tests/redesign/landing_ui.test.js.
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
    await stub(ctx);
    await ctx.route(/\/api\/me$/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null, gated: true, terms: '' }) }));
    await ctx.addInitScript(th => localStorage.setItem('floodlight-theme', th), o.theme || 'stadium-gold');
    if (o.status !== false) await ctx.route('**/api/grading/status', r => o.hang ? null : r.fulfill({ contentType: 'application/json', body: JSON.stringify(o.statusBody || STATUS) }));
    const p = await ctx.newPage(); await p.goto(`http://127.0.0.1:${port}/`); await p.waitForSelector('#lpH1', { timeout: 15000 }); await p.waitForTimeout(900); return p;
  };
  const shot = async (p, name, full) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`), fullPage: !!full }) };

  /* v4 (Dec 13, trust): the prototype's welcome hero, then the track record card; the example chart follows them */
  await t('1280: a headline of at most three lines, the sign-up button and the record card in the first screen', async () => {
    const p = await open(1280);
    const r = await p.evaluate(() => { const h = document.getElementById('lpH1'), cs = getComputedStyle(h), chart = document.querySelector('.lnd-rbox').getBoundingClientRect(), cta = document.querySelector('.lnd-cta .fl-btn--primary').getBoundingClientRect();
      return { lines: Math.round(h.getBoundingClientRect().height / parseFloat(cs.lineHeight)), chart: chart.top, cta: cta.bottom, vh: innerHeight, navLink: getComputedStyle(document.querySelector('.lnd-nav nav a')).color, ink: getComputedStyle(document.querySelector('.lnd-how > p')).color   /* v4: the hero's lead is full ink on the photo; the quiet ink is the copy under the record */, gold: document.querySelectorAll('.lnd .fl-btn--primary').length } });
    assert.ok(r.lines <= 3, `headline lines ${r.lines}`); assert.ok(r.cta < r.vh, `button ends at ${r.cta}`); assert.ok(r.chart < r.vh, `the record card starts at ${r.chart}`);
    assert.strictEqual(r.navLink, r.ink, 'the header links are quiet ink, not the accent');
    await shot(p, 'landing-1280'); await shot(p, 'landing-1280-full', true); await p.context().close();
  });

  await t('the example is the shared chart with real numbers: Bane, points, last 10, over 17.5 in 7', async () => {
    const p = await open(1280);
    const r = await p.evaluate(() => ({ bars: document.querySelectorAll('#lpChart .flc-c').length, hit: document.querySelectorAll('#lpChart .flc-c.is-hit, #lpChart [data-oc="hit"]').length, label: document.querySelector('#lpChart .flc-plot').getAttribute('aria-label') || '', read: document.getElementById('lpRead').innerText }));
    assert.strictEqual(r.bars, 10); assert.match(r.read, /Over 17\.5 in 7 of last 10 \(70%\)/); assert.match(r.label, /Points|Desmond Bane/);
    await p.context().close();
  });

  await t('the record card: real counts, a rate only from 25 graded, "limited sample" under 100, the rules beside it', async () => {
    let p = await open(1280, { statusBody: { matches: { won: 31, lost: 22, published: 4 }, props: { won: 7, lost: 3, published: 6 }, records: {} } });
    await p.waitForSelector('#lpRecord .lp-rec-k', { timeout: 8000 });
    const txt = (await p.locator('#lpRecord').innerText()).replace(/\s+/g, ' ');
    assert.match(txt, /63 picks graded in public/); assert.match(txt, /Game picks 58% 31 wins · 22 losses Limited sample 53 graded, likely \d+%–\d+%/); assert.match(txt, /Player props 7–3 7 wins · 3 losses Early results 10 graded so far/); assert.match(txt, /10 waiting for their games/);
    assert.doesNotMatch(txt.split('Player props')[1], /\d+%/, 'no rate for props under 25');
    assert.strictEqual(await p.locator('#lpRecord [data-count], .lnd [data-count]').count(), 0, 'no count-up: the real text is drawn as is');
    await p.context().close();
    p = await open(1280);
    await p.waitForSelector('#lpRecord .lp-rec-k'); assert.match(await p.locator('#lpProof').innerText(), /Locked before the start[\s\S]*Misses stay on the record/);
    await p.context().close();
  });

  await t('motion (Erez, Dec 11: no decorative motion): nothing waits to be scrolled to and nothing counts, with or without reduced motion', async () => {
    for (const reduce of [false, true]) {
      const p = await open(1280, reduce ? { reduce: true } : {});
      const r = await p.evaluate(() => ({ rv: document.querySelectorAll('.lnd [data-rv]').length, hidden: [...document.querySelectorAll('.lnd section')].filter(e => getComputedStyle(e).opacity !== '1').length, cu: document.querySelectorAll('.fl-cu, .lnd [data-count]').length }));
      assert.deepStrictEqual(r, { rv: 0, hidden: 0, cu: 0 }, (reduce ? 'reduced motion: ' : '') + JSON.stringify(r));
      await p.context().close();
    }
  });

  await t('features: four rows, text beside the picture on a laptop, stacked on a phone; no sideways scroll', async () => {
    for (const [w, side] of [[1280, true], [390, false]]) {
      const p = await open(w);
      const r = await p.$$eval('.lnd-feat', rs => rs.map(r => { const a = r.firstElementChild.getBoundingClientRect(), b = r.lastElementChild.getBoundingClientRect(); return b.left > a.right - 1 }));
      assert.strictEqual(r.length, 4); assert.ok(r.every(x => x === side), `${w}: ${r}`);
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${w}: the page scrolls sideways`);
      await p.context().close();
    }
  });

  await t('390: the header fits, nothing runs off the side, the controls are 44 px', async () => {
    const p = await open(390);
    const r = await p.evaluate(() => { const vw = document.documentElement.clientWidth, out = [];
      for (const el of document.querySelectorAll('.lnd-nav *, .lnd-hero *, .lnd-proof *, .lnd-feat *, .lnd-rec *')) { const b = el.getBoundingClientRect(); if (b.width && getComputedStyle(el).visibility !== 'hidden' && (b.right > vw + 0.5 || b.left < -0.5) && !el.closest('.sr-only, .skip, .flc-sc, .flc-sr')) out.push((el.className?.baseVal ?? el.className) + ' ' + Math.round(b.left) + '-' + Math.round(b.right)) }
      const small = [...document.querySelectorAll('.lnd-nav-acts .fl-btn, .lnd-cta .fl-btn, #lpDemo .fl-seg button')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 44).map(e => e.textContent);
      return { out, small } });
    assert.deepStrictEqual(r.out, []); assert.deepStrictEqual(r.small, []);
    await shot(p, 'landing-390'); await shot(p, 'landing-390-full', true); await p.context().close();
  });

  await t('the record: the tier is the kit tag; a slow load turns into "Try again" after 8 seconds, and Try again loads it', async () => {
    const p = await open(1280, { hang: true });
    assert.strictEqual(await p.locator('#lpRecord [role="status"]').count(), 1);
    await p.waitForSelector('#lpRecord .lnd-rec-slow button[data-lp="record"]', { timeout: 14000 });
    await p.context().unroute('**/api/grading/status'); await p.context().route('**/api/grading/status', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(STATUS) }));
    await p.locator('#lpRecord button[data-lp="record"]').click(); await p.waitForSelector('#lpRecord .lp-rec-k', { timeout: 5000 });
    assert.deepStrictEqual(await p.$$eval('#lpRecord .lnd-rec-tier .kit-tag', xs => xs.map(x => x.textContent)), ['Early results', 'Early results']);
    await p.context().close();
  });

  await t('plans keep their prices, and the price row sits under the plan name', async () => {
    const p = await open(1280); await p.waitForSelector('.lnd-plan', { timeout: 10000 });
    const r = await p.$$eval('.lnd-plan', ps => ps.map(x => { const pr = x.querySelector('.lnd-cost'), h = x.querySelector('h3');
      return { price: pr.querySelector('b').textContent, gap: Math.round(pr.querySelector('b').getBoundingClientRect().top - h.getBoundingClientRect().bottom) } }));
    assert.deepStrictEqual(r.map(x => x.price), ['$0', '$4.99', '$29.99', '$9.99']);
    for (const x of r) assert.ok(x.gap < 40, `price ${x.price} sits ${x.gap}px under its name`);
    await p.context().close();
  });

  await t('the hit-rate readout stays readable on the panel (3:1 or more)', async () => {
    const p = await open(1280);
    const r = await p.evaluate(() => { const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b };
      const a = lum(getComputedStyle(document.querySelector('#lpRead b')).color), c = lum(getComputedStyle(document.querySelector('.lnd-demo')).backgroundColor); return (Math.max(a, c) + .05) / (Math.min(a, c) + .05) });
    assert.ok(r >= 3, `readout contrast ${r.toFixed(2)}`); await p.context().close();
  });

  await b.close(); srv.kill(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
})();
