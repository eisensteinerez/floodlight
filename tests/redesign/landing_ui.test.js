// The redesigned landing page and onboarding (Agent 8, Dec 12 2026), in a real browser.
// Landing (members-only server, signed out): a compact headline beside the real chart in the first screen; the example is
// Desmond Bane's real log, labelled as an example; stat, games and side switch in place; the line drags and keys with
// no popups; sign-in and sign-up open the existing dialog; plans, the record states, no age wording, and the responsible-gambling
// lines are there; no sideways scroll and 44 px targets at 390 and 320.
// Onboarding (open server): Skip on step 1 lands in the app with defaults; finishing saves what Home reads; no tour
// opens afterwards; the one-time hints show once and never again.
// Run: node tests/redesign/landing_ui.test.js [--shots <dir>]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot } = require('./landing_boot');
const { routeFeeds } = require('./landing_feeds');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
let fails = 0, passes = 0;
const t = async (name, fn) => { try { await fn(); passes++; console.log('ok -', name) } catch (e) { fails++; console.log('FAIL -', name, '\n  ', e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n   ') : e) } };
const shot = async (p, name, full) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full }) };
const EMPTY = { matches: { won: 0, lost: 0 }, props: { won: 0, lost: 0 }, records: {} };
const read = p => p.$eval('#lpRead', e => e.innerText.replace(/\s+/g, ' ').trim());
const popups = p => p.evaluate(() => [...document.querySelectorAll('dialog[open], [aria-modal="true"], .fl-hint, .la-tour, #flTour:not([hidden])')].filter(e => e.getClientRects().length).length);

(async () => {
  const B = await boot();

  /* v4 (Dec 13, trust): the prototype's welcome hero (headline clamp(32px, 5vw, 72px)) and the track record card fill the
     first screen; the real chart follows them, still labelled as an example */
  await t('1440: the welcome headline is 64–72 px, the sign-up and the record card in the first screen, the chart labelled as an example; no "Sample" players', async () => {
    const p = await B.landing(1440, { status: EMPTY });
    const r = await p.evaluate(() => { const h = document.getElementById('lpH1'), c = document.querySelector('#lpChart .flc'), cta = document.querySelector('.lnd-cta .fl-btn--primary');
      return { fs: parseFloat(getComputedStyle(h).fontSize), rec: document.querySelector('.lnd-rbox').getBoundingClientRect().top, cta: cta.getBoundingClientRect().bottom, vh: innerHeight, glass: document.querySelector('.lnd-cta [data-g="login"]')?.textContent,
        bars: document.querySelectorAll('#lpChart .flc-c').length, cap: document.getElementById('lpDemoCap').innerText, tag: document.querySelector('.lnd-tag').textContent, sample: /Sample (guard|forward|playmaker)/i.test(document.body.innerText) } });
    assert.ok(r.fs >= 64 && r.fs <= 72, `h1 ${r.fs}px`); assert.ok(r.rec < r.vh, `the record card starts at ${r.rec} of ${r.vh}`); assert.ok(r.cta < r.vh); assert.strictEqual(r.glass, 'Log in');
    assert.strictEqual(r.bars, 10); assert.match(r.cap, /^Example: Desmond Bane, points, last 10 games \(to Dec 11\)\. Line from Sleeper, captured Dec 12\./); assert.strictEqual(r.tag, 'Example'); assert.strictEqual(r.sample, false);
    assert.strictEqual(await read(p), 'Over 17.5 in 7 of last 10 (70%) Average 19.3 · median 20.5');
    assert.deepStrictEqual(p.errors, []);
    await shot(p, 'landing-1440'); await shot(p, 'landing-1440-full', true); await p.context().close();
  });

  await t('the example: stat, games and side switch in place; the line drags and keys; nothing pops up', async () => {
    const p = await B.landing(1440, { status: EMPTY });
    const chart = await p.$('#lpChart .flc');
    await p.click('#lpDemo [data-lx="k"][data-v="reb"]'); await p.waitForTimeout(350);
    assert.strictEqual(await read(p), 'Over 3.5 in 2 of last 10 (20%) Average 3.1 · median 2.5');
    assert.match(await p.$eval('#lpDemoCap', e => e.innerText), /rebounds, last 10 games/);
    await p.click('#lpDemo [data-lx="n"][data-v="20"]'); await p.waitForTimeout(350);
    assert.strictEqual(await p.locator('#lpChart .flc-c').count(), 20); assert.match(await read(p), /^Over 3\.5 in \d+ of last 20/);
    await p.click('#lpDemo [data-lx="side"][data-v="under"]'); await p.waitForTimeout(350);
    assert.match(await read(p), /^Under 3\.5 in \d+ of last 20/);
    assert.strictEqual(await p.$('#lpChart .flc') === null, false); assert.ok(await chart.evaluate(e => e.isConnected), 'the chart was updated in place, not rebuilt');
    await p.click('#lpDemo [data-lx="k"][data-v="pra"]'); await p.click('#lpDemo [data-lx="n"][data-v="10"]'); await p.click('#lpDemo [data-lx="side"][data-v="over"]'); await p.waitForTimeout(350);
    assert.match(await read(p), /^Over 24\.5 in \d+ of last 10/);
    // keys on the line's tag
    await p.focus('#lpChart .flc-tag'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(250);
    assert.match(await read(p), /^Over 25\.5 in \d+ of last 10/);
    // drag the line with the mouse
    const b = await p.$eval('#lpChart .flc-tag', e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } });
    const before = await read(p);
    await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x, b.y + 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
    const after = await read(p); assert.notStrictEqual(after, before, 'dragging moved the line'); assert.match(after, /^Over \d+(\.5)? in \d+ of last 10/);
    assert.strictEqual(await popups(p), 0, 'no dialog, tour or hint opened');
    await shot(p, 'landing-1440-demo-dragged', false); await p.context().close();
  });

  await t('sign-up and log-in buttons open the existing account dialog', async () => {
    const p = await B.landing(1440, { status: EMPTY });
    await p.click('.lnd-cta [data-g="signup"]'); await p.waitForTimeout(400);
    let r = await p.evaluate(() => ({ open: document.getElementById('flgDlg').open, text: document.getElementById('flgSlot').innerText, input: !!document.querySelector('#flgSlot input') }));
    assert.ok(r.open && r.input, JSON.stringify(r)); assert.match(r.text, /Create|Sign up|account/i);
    await shot(p, 'landing-1440-signup');
    await p.click('[data-lp="close"]'); await p.waitForTimeout(200);
    await p.click('.lnd-nav-acts [data-g="login"]'); await p.waitForTimeout(400);
    r = await p.evaluate(() => ({ open: document.getElementById('flgDlg').open, text: document.getElementById('flgSlot').innerText }));
    assert.ok(r.open); assert.match(r.text, /Log in|Sign in/i);
    await p.context().close();
  });

  await t('plans from plans.json, the record (empty and failed), no age wording, the responsible-gambling line', async () => {
    let p = await B.landing(1440, { status: EMPTY });
    await p.waitForSelector('.lnd-plan', { timeout: 10000 });
    assert.deepStrictEqual(await p.$$eval('.lnd-plan .lnd-cost b', xs => xs.map(x => x.textContent)), ['$0', '$4.99', '$29.99', '$9.99']);
    await p.waitForSelector('#lpRecord .lp-rec-k');
    assert.deepStrictEqual(await p.$$eval('#lpRecord .lp-rec-k', xs => xs.map(x => x.dataset.rec + ':' + x.dataset.n)), ['games:0', 'props:0']);
    const txt = await p.evaluate(() => document.body.innerText);
    assert.doesNotMatch(txt, /\b(18|21)\+|adults|or older/i);   // Erez, Dec 14: no age wording anywhere
    assert.match(txt, /Floodlight shows research, not betting advice\. Past results don’t guarantee future results\. If gambling stops being fun, call or text 1-800-GAMBLER\./);
    await p.context().close();
    p = await B.landing(1440, { status: 'fail' });
    await p.waitForSelector('#lpRecord .lnd-rec-empty', { timeout: 8000 }); assert.match(await p.$eval('#lpRecord', e => e.innerText), /didn’t load/);
    await p.context().close();
  });

  for (const [w, lo, hi] of [[1024, 48, 54], [390, 32, 32], [320, 32, 32]]) await t(`${w}: headline ${lo}–${hi} px, the record card near the top, no sideways scroll, 44 px targets on phones`, async () => {
    const p = await B.landing(w, { status: EMPTY });
    const r = await p.evaluate(phone => { const vw = document.documentElement.clientWidth, out = [];
      for (const el of document.querySelectorAll('.lnd *')) { const b = el.getBoundingClientRect(); if (!b.width || el.closest('.sr-only,.skip,dialog,.flc-sc,.flc-sr')) continue; if (b.right > vw + 0.5 || b.left < -0.5) out.push((el.className?.baseVal ?? el.className) + ' ' + Math.round(b.left) + '–' + Math.round(b.right)) }
      const small = phone ? [...document.querySelectorAll('.lnd-nav-acts .fl-btn, .lnd-cta .fl-btn, #lpDemo .fl-seg button, .lnd-faq summary, .lnd-foot nav a')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 44).map(e => e.textContent.trim()) : [];
      return { fs: parseFloat(getComputedStyle(document.getElementById('lpH1')).fontSize), rec: document.querySelector('.lnd-rbox').getBoundingClientRect().top, sw: document.documentElement.scrollWidth > innerWidth, out: out.slice(0, 6), small } }, w < 600);
    assert.ok(r.fs >= lo && r.fs <= hi, `h1 ${r.fs}px`); assert.ok(r.rec < (w < 600 ? 720 : 760), `the record card starts at ${r.rec}`);
    assert.strictEqual(r.sw, false, 'the page scrolls sideways'); assert.deepStrictEqual(r.out, []); assert.deepStrictEqual(r.small, []);
    await shot(p, `landing-${w}`); await shot(p, `landing-${w}-full`, true); await p.context().close();
  });

  /* ---------- onboarding ---------- */
  await t('onboarding: Skip on step 1 lands in the app with the defaults, and no tour opens', async () => {
    const p = await B.app(1440, { fresh: true, wait: 3000, before: routeFeeds });
    await p.waitForSelector('.obd-card [data-ob="skip"]', { timeout: 10000 });
    assert.match(await p.$eval('.obd-card', e => e.innerText), /Step 1 of 2[\s\S]*What do you follow\?/);
    await shot(p, 'onboarding-step1-1440-start');
    const sports = await p.evaluate(() => localStorage.getItem('fl.favSports'));
    await p.click('.obd [data-ob="skip"]'); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => ({ dlg: !!document.querySelector('.obd'), ob: JSON.parse(localStorage.getItem('fl.onboarded') || 'null')?.how, sports: localStorage.getItem('fl.favSports'), fav: (window.S?.fav || []).length }));
    assert.deepStrictEqual(r, { dlg: false, ob: 'skipped', sports, fav: 0 });
    assert.strictEqual(await popups(p), 0, 'nothing opened after Skip');
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w} onboarding: finishing saves the sports, teams and players Home reads; nothing opens afterwards`, async () => {
    const p = await B.app(w, { fresh: true, wait: 3000, before: routeFeeds });
    await p.waitForSelector('.obd-card', { timeout: 10000 });
    await p.click('[data-obpick="nba"]'); await p.click('[data-obpick="soccer"]'); await p.waitForTimeout(250);
    await shot(p, `onboarding-step1-${w}`);
    await p.click('.obd [data-ob="next"]'); await p.waitForSelector('[data-obteam*="Celtics"]', { timeout: 6000 });
    assert.match(await p.$eval('.obd-card', e => e.innerText), /Step 2 of 2[\s\S]*Teams and players/);
    assert.ok(await p.$('.obd [data-ob="skip"]'), 'Skip is on step 2 too');
    await p.click('[data-obteam*="Celtics"]'); await p.fill('#obPq', 'bane'); await p.waitForSelector('[data-obpl*="Bane"]', { timeout: 5000 });
    await shot(p, `onboarding-step2-${w}`);
    await p.click('[data-obpl*="Bane"]'); await p.waitForTimeout(200);
    const small = await p.evaluate(w => [...document.querySelectorAll('.obd button, .obd input')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < (w < 600 ? 40 : 32)).map(e => e.textContent.trim() || e.id), w);
    await p.click('.obd [data-ob="finish"]'); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => ({ dlg: !!document.querySelector('.obd'), ob: JSON.parse(localStorage.getItem('fl.onboarded')).how, home: window.flHome?.mine?.().sports, sports: JSON.parse(localStorage.getItem('fl.favSports')),
      lg: S.favLeagues, fav: S.fav.map(f => f.name + ':' + f.level), pl: S.favPlayers.map(x => x.name) }));
    assert.strictEqual(r.dlg, false); assert.strictEqual(r.ob, 'finished');
    assert.deepStrictEqual([...r.sports].sort(), ['basketball', 'soccer']); assert.deepStrictEqual([...r.home].sort(), ['basketball', 'soccer'], 'Home reads the sports');
    assert.ok(r.lg.includes('nba') && r.lg.includes('eng.1'), r.lg); assert.deepStrictEqual(r.fav, ['Boston Celtics:follow']); assert.deepStrictEqual(r.pl, ['Desmond Bane']);
    assert.strictEqual(await popups(p), 0, 'no tour or popup after onboarding');
    assert.deepStrictEqual(small, [], 'small targets');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('hints: the Prop Board tip shows once, is dismissible, and never comes back; the Lab tour does not open by itself', async () => {
    let p = await B.app(1440, { hash: '#/lab/explorer', wait: 3500 });
    await p.waitForSelector('.fl-hint[data-hint="board"]', { timeout: 6000 });
    assert.strictEqual(await p.locator('.la-tour').count(), 0, 'no automatic Lab tour');
    assert.strictEqual(await p.$eval('.fl-hint', e => e.getAttribute('role')), 'status');
    await shot(p, 'hint-board-1440');
    await p.click('.fl-hint [data-lahint]'); assert.strictEqual(await p.locator('.fl-hint').count(), 0);
    await p.reload(); await p.waitForTimeout(3500);
    assert.strictEqual(await p.locator('.fl-hint').count(), 0, 'shown once only'); assert.strictEqual(await p.locator('.la-tour').count(), 0);
    // still available on request
    await p.evaluate(() => window.flLabActs.tour()); assert.strictEqual(await p.locator('.la-tour').count(), 1);
    await p.context().close();
  });

  await t('hints: the first move of a chart line shows its tip once', async () => {
    const p = await B.app(1440, { wait: 2500 });
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'hintChart'; d.style.cssText = 'position:fixed;top:120px;left:40px;width:700px;z-index:70;background:var(--surface)'; document.body.appendChild(d);
      window.flChart.create(d, { games: [1, 4, 2, 6, 3].map((v, i) => ({ id: 'g' + i, date: '2026-12-0' + (i + 1) + 'T00:00:00', oppAbbr: 'OPP', v })), line: 3.5, label: 'Rebounds' }) });
    await p.focus('#hintChart .flc-tag'); await p.keyboard.press('ArrowUp'); await p.waitForSelector('.fl-hint[data-hint="line"]', { timeout: 3000 });
    await p.keyboard.press('Escape'); await p.waitForTimeout(100); assert.strictEqual(await p.locator('.fl-hint').count(), 0);
    await p.focus('#hintChart .flc-tag'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(1200);
    assert.strictEqual(await p.locator('.fl-hint').count(), 0, 'never again');
    await p.context().close();
  });

  await B.close(); console.log(fails ? `${fails} failed, ${passes} passed` : `all ${passes} passed`); process.exit(fails ? 1 : 0);
})();
