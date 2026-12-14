// Mobile pass (msg-19): the Prop Board detail on a phone is a bottom sheet with the chart first, and a downward
// swipe closes it. Checked at 390 and 360 px with the Lab fixture board: a row's quick view button opens a dialog docked to
// the bottom edge; the header (name, Close) stays at the top of the sheet; the chart comes before the hit-rate strip;
// nothing in the sheet is wider than the screen; a short drag springs back, a sideways drag is left alone, and a
// long drag down closes the sheet and gives the board back.
// Run: node tests/mobile/sheet.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const LAB = require('../fixtures/lab_board');
const NOW = Date.UTC(2026, 11, 8, 19, 0);
const before = async c => { await c.addInitScript(() => { localStorage.setItem('floodlight-theme', 'stadium-gold'); localStorage.setItem('fl.themeV', '2'); localStorage.setItem('fl.labTour', JSON.stringify('done')) });
  await c.route(/\/api\/lab\/board\?sport=/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(LAB.board(new URL(r.request().url()).searchParams.get('sport'))) })) };
const state = p => p.evaluate(() => { const I = document.getElementById('pbI'), r = I.getBoundingClientRect(), top = s => I.querySelector(s)?.getBoundingClientRect().top;
  return { sheet: I.classList.contains('is-sheet'), role: I.getAttribute('role'), modal: I.getAttribute('aria-modal'), top: r.top, bottom: innerHeight - r.bottom, left: r.left, right: innerWidth - r.right,
    // v4: the prototype's research drawer, a bottom sheet on phones: its header (.pb-ih), the pick row, the short plot, the hit-rate strip
    head: top('.pb-ih'), prop: top('.pb-ip, .pbx-dr-row'), chart: top('.pb-ic, .pbx-plot'), strip: top('.pb-istrip'), close: (b => b && { w: b.width, h: b.height })(I.querySelector('[data-pb="closesheet"], [data-pb="closedrawer"]')?.getBoundingClientRect()),
    wide: [...I.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.kit-chips,.tbx-wrap,[data-sc]')).map(e => e.className).slice(0, 4), over: document.documentElement.scrollWidth - innerWidth, tf: I.style.transform } });
// one finger, from (x, y) by (dx, dy) in steps, through the browser's own touch input
async function drag(p, x, y, dx, dy, steps = 8) { const c = await p.context().newCDPSession(p), pt = (a, b) => [{ x: a, y: b, id: 1 }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x, y) });
  for (let i = 1; i <= steps; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x + dx * i / steps, y + dy * i / steps) }); await p.waitForTimeout(40) }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(450) }

(async () => {
  const B = await boot();
  const open = async w => { const p = await B.page(w, '#/lab/explorer', { sport: 'basketball', tz: 'America/New_York', clock: NOW, before }); await p.clock.runFor(9000).catch(() => {}); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('tr[data-pbi] [data-pbqv]').click()); /* the row's quick view button: a tap on the row opens the Lab (Dec 12 redesign) */ await p.clock.runFor(300).catch(() => {}); await p.waitForTimeout(300); return p };

  for (const w of [390, 360]) await t(`${w}: a card opens a bottom sheet, header on top, chart before the hit rates`, async () => {
    const p = await open(w), s = await state(p);
    assert.ok(s.sheet, 'no sheet'); assert.strictEqual(s.role, 'dialog'); assert.strictEqual(s.modal, 'true');
    assert.ok(s.bottom === 0 && s.left === 0 && s.right === 0, `not docked: ${JSON.stringify(s)}`); assert.ok(s.top >= 24, `the sheet covers the whole screen (top ${s.top})`);
    assert.ok(s.head < s.prop && s.prop < s.chart && s.chart < s.strip, `order is wrong: ${JSON.stringify(s)}`);
    assert.ok(s.chart < 844 * .4, `the chart starts at ${s.chart}px`); assert.ok(s.close.w >= 44 && s.close.h >= 44, 'Close is under 44px');
    assert.deepStrictEqual(s.wide, []); assert.ok(s.over <= 0, `page is ${s.over}px too wide`);
    // scrolled, the header is still at the top of the sheet
    await p.evaluate(() => { document.getElementById('pbI').scrollTop = 400 }); const z = await state(p); assert.ok(Math.abs(z.head - z.top) <= 2, `the header scrolled away (${z.head} vs ${z.top})`);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('390: a short drag springs back, a sideways drag is left alone', async () => {
    const p = await open(390), s = await state(p);
    await drag(p, 195, s.head + 30, 0, 40); let z = await state(p); assert.ok(z.sheet, 'a 40px drag closed the sheet'); assert.strictEqual(z.tf, '');
    await drag(p, 120, s.head + 30, 160, 10); z = await state(p); assert.ok(z.sheet, 'a sideways drag closed the sheet'); assert.strictEqual(z.tf, '');
    await p.context().close();
  });

  for (const w of [390, 360]) await t(`${w}: a swipe down closes the sheet`, async () => {
    const p = await open(w), s = await state(p);
    await drag(p, w / 2, s.head + 30, 0, 220); const z = await state(p);
    assert.ok(!z.sheet, 'the sheet is still open'); assert.strictEqual(z.tf, '');
    assert.ok(await p.evaluate(() => !document.documentElement.classList.contains('pb-sheet-on')), 'the scrim stayed'); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('390: a swipe from the body of the sheet closes it only when the sheet is at its top', async () => {
    const p = await open(390), s = await state(p);
    await p.evaluate(() => { document.getElementById('pbI').scrollTop = 300 }); await drag(p, 195, s.top + 300, 0, 220); assert.ok((await state(p)).sheet, 'closed while scrolled');
    await p.evaluate(() => { document.getElementById('pbI').scrollTop = 0 }); await p.waitForTimeout(100); await drag(p, 300, s.prop + 10, 0, 220); assert.ok(!(await state(p)).sheet, 'still open');
    await p.context().close();
  });
  for (const w of [390, 360]) await t(`${w}: the toolbar sticks under the header, its Filters button is 44 px, and the filter sheet keeps to the screen`, async () => {
    const B2 = await B.page(w, '#/lab/explorer', { sport: 'basketball', tz: 'America/New_York', clock: NOW, before }); await B2.clock.runFor(9000).catch(() => {}); await B2.waitForTimeout(800);
    const r = await B2.evaluate(async () => { const bar = document.getElementById('pbBar'), fb = bar.querySelector('[data-pb="sheet"]').getBoundingClientRect();
      bar.querySelector('[data-pb="sheet"]').click(); await new Promise(r => setTimeout(r, 300)); const fs = document.getElementById('pbFs').getBoundingClientRect(), show = document.querySelector('#pbFs .pbx-fs-f .is-primary').getBoundingClientRect();
      return { sticky: getComputedStyle(bar).position, btn: [Math.round(fb.width), Math.round(fb.height)], fsBottom: fs.bottom, showBottom: show.bottom, vh: innerHeight, over: document.documentElement.scrollWidth - innerWidth } });
    assert.strictEqual(r.sticky, 'sticky'); assert.ok(r.btn[0] >= 44 && r.btn[1] >= 44, `the Filters button is ${r.btn}`);
    assert.ok(Math.abs(r.fsBottom - r.vh) <= 1, `the sheet is not docked (${r.fsBottom} of ${r.vh})`); assert.ok(r.showBottom <= r.vh, `Show lines is off the screen (${r.showBottom} of ${r.vh})`); assert.ok(r.over <= 0, `page is ${r.over}px too wide`);
    assert.deepStrictEqual(B2.errors, []); await B2.context().close();
  });
  await done(B);
})();
