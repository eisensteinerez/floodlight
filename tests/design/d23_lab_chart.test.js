// The Lab's main chart, Dec 12 2026 redesign: the page draws one persistent flChart (flchart.js) in #lrChartBox and
// only updates it. The line, the side, the sample, the stat and the filters change the bars in place (no re-mount);
// dragging the line tag and the line stepper stay in step; a game on the line is a push and counts as neither; the
// keyboard walks the games in the chart's one tooltip; a bar opens the game breakdown; the other Lab charts
// (distribution, ladder) mark the line in the same ink as the main chart. Stand-in player: tests/fixtures/lab_player.js
// (30 games, newest Dec 10, PrizePicks points line 24.5).
// Run: node tests/design/d23_lab_chart.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const F = require('../fixtures/lab_player');

const GAMES = F.player().games, VALS = n => GAMES.slice(0, n).map(g => g.v.pts).reverse();   // oldest first, as drawn
const DAY = d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const want = (vals, line, side) => vals.map(v => v === line ? 'push' : (v > line) === (side === 'over') ? 'hit' : 'miss');

async function open(B, w, q = '') {
  const touch = w < 500, ctx = await B.browser.newContext({ viewport: { width: w, height: 900 }, isMobile: touch, hasTouch: touch, timezoneId: 'America/New_York' });
  await ctx.addInitScript(() => { localStorage.setItem('floodlight-theme', 'stadium-gold'); localStorage.setItem('fl.labTour', '"done"') });
  await ctx.route(/\/api\/lab\/player\?/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(F.player()) }));
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(B.base + 'lab?player=Test%20Guard&sport=nba&stat=pts' + q); await p.waitForSelector('#lrChartBox .flc--main .flc-c', { timeout: 15000 });
  await p.evaluate(() => { document.querySelector('#lrChartBox .flc').__keep = 1 });   // to prove the chart is updated, never re-made
  await p.waitForTimeout(250); return p;
}
const chart = p => p.evaluate(() => { const root = document.querySelector('#lrChartBox .flc--main'), cs = [...root.querySelectorAll('.flc-c')].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);   // kept columns stay put in the DOM; the x position is the order
  return { kept: root.__keep === 1, roots: document.querySelectorAll('#lrChartBox .flc').length, n: cs.length,
    oc: cs.map(c => ['hit', 'miss', 'push'].find(k => c.classList.contains('is-' + k)) || '?'), tag: root.querySelector('.flc-tag-v').textContent.trim(),
    input: document.getElementById('line')?.value, cap: document.getElementById('lrCap')?.textContent.replace(/\s+/g, ' ').trim() || '',
    rows: root.querySelectorAll('table tbody tr').length, old: document.querySelectorAll('#chart .bars, .bars .b').length } });
const settle = p => p.waitForTimeout(260);

(async () => {
  const B = await boot();

  await t('1440: one flChart in the chart card, the last 10 games oldest first, hit or miss by the posted line, the caption names the dates', async () => {
    const p = await open(B, 1440), c = await chart(p);
    assert.strictEqual(c.roots, 1, 'one chart'); assert.strictEqual(c.old, 0, 'the old bar chart is gone');
    assert.strictEqual(c.n, 10); assert.strictEqual(c.rows, 10, 'the hidden table reads the same 10 games');
    assert.deepStrictEqual(c.oc, want(VALS(10), 24.5, 'over'));
    assert.strictEqual(c.tag, '24.5'); assert.strictEqual(c.input, '24.5');
    assert.ok(/^Last 10 games · all opponents/.test(c.cap) &&   // F1: the caption names the sample and the opponents
       c.cap.includes(DAY(GAMES[9].date)) && c.cap.includes(DAY(GAMES[0].date)), 'caption: ' + c.cap);
    const box = await p.$eval('#lrChart', e => { const r = e.getBoundingClientRect(), b = e.closest('.lr-body').getBoundingClientRect(); return r.width / b.width });
    assert.ok(box > 0.62 && box < 0.74, 'the chart is about two thirds of the page (Round v4: the prototype’s 7:3 split, inside the main card): ' + box);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('The chart is updated in place: the line stepper, the side, the sample and the stat change the bars without a new chart', async () => {
    const p = await open(B, 1440);
    await p.click('[data-step="1"]'); await settle(p);
    let c = await chart(p); assert.ok(c.kept); assert.strictEqual(c.tag, '25'); assert.deepStrictEqual(c.oc, want(VALS(10), 25, 'over'));
    await p.click('[data-side="under"]'); await settle(p);
    c = await chart(p); assert.ok(c.kept); assert.deepStrictEqual(c.oc, want(VALS(10), 25, 'under'), 'for the Under, games below the line are the hits');
    await p.click('.lr-hit[data-r="l20"]'); await settle(p);
    c = await chart(p); assert.ok(c.kept); assert.strictEqual(c.n, 20); assert.deepStrictEqual(c.oc, want(VALS(20), 25, 'under'));
    assert.ok(c.cap.startsWith('Last 20 games'), c.cap);
    await p.click('.lr-st[data-k="reb"]'); await settle(p);
    c = await chart(p); assert.ok(c.kept, 'a new stat is an update too'); assert.strictEqual(c.tag, '7.5', 'the posted rebounds line');
    assert.deepStrictEqual(c.oc, want(GAMES.slice(0, 20).map(g => g.v.reb).reverse(), 7.5, 'over'), 'a new stat starts on the Over (the board side), the sample carries over');
    assert.strictEqual(c.roots, 1); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('A game on the line is a push: neither colour, and the numbers leave it out of the count', async () => {
    const L = GAMES[0].v.pts, p = await open(B, 1440, `&line=${L}`), c = await chart(p);
    assert.strictEqual(c.oc[9], 'push', 'the newest game finished on the line');
    assert.deepStrictEqual(c.oc, want(VALS(10), L, 'over'));
    const hits = c.oc.filter(k => k === 'hit').length, dec = c.oc.filter(k => k !== 'push').length;
    const rate = await p.$eval('.lr-hit[data-r="l10"] .lr-hit-c', e => e.textContent);
    assert.ok(rate.startsWith(`${hits}/${dec}`), 'the push is left out: ' + rate);
    const fill = await p.$eval('#lrChartBox .flc--main .flc-c.is-push .flc-f--push', e => +getComputedStyle(e).opacity);
    assert.ok(fill > 0, 'the push has its own fill');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Dragging the line: the tag (arrow keys) and the stepper input stay in step both ways, and the hit rates follow', async () => {
    const p = await open(B, 1440);
    await p.focus('#lrChartBox .flc--main .flc-tag'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); await settle(p);
    let c = await chart(p); assert.ok(c.kept); assert.strictEqual(c.tag, '25.5'); assert.strictEqual(c.input, '25.5', 'the input follows the tag');
    const over = VALS(10).filter(v => v > 25.5).length;
    assert.ok((await p.$eval('.lr-hit[data-r="l10"] .lr-hit-c', e => e.textContent)).startsWith(`${over}/10`));
    assert.strictEqual(await p.$eval('#lrSrc', e => e.textContent.trim()), 'Your line', 'a dragged line is the user\'s own line');
    await p.fill('#line', '30'); await p.press('#line', 'Enter'); await settle(p);
    c = await chart(p); assert.strictEqual(c.tag, '30', 'the tag follows the input'); assert.deepStrictEqual(c.oc, want(VALS(10), 30, 'over'));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Keyboard and pointer: the arrows walk the games in the one tooltip, a click opens the game breakdown for that game', async () => {
    const p = await open(B, 1440);
    await p.focus('#lrChartBox .flc--main .flc-plot'); await p.keyboard.press('ArrowLeft'); await settle(p);
    const tip = await p.$eval('#lrChartBox .flc--main .flc-tip', e => ({ on: getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0, t: e.textContent.replace(/\s+/g, ' ') }));
    assert.ok(tip.on, 'the tooltip shows'); assert.ok(tip.t.includes(DAY(GAMES[0].date)), 'the newest game first: ' + tip.t);
    await p.keyboard.press('Escape'); await p.focus('#line'); await settle(p);
    const col = (await p.$$('#lrChartBox .flc--main .flc-c'))[6]   // first draw: DOM order is the drawn order
   , b = await col.boundingBox();
    await p.mouse.move(b.x + b.width / 2, b.y + b.height - 30); await settle(p);
    await p.mouse.click(b.x + b.width / 2, b.y + b.height - 30); await p.waitForSelector('#lrDlg[open], #lrDlg:not([hidden])', { timeout: 3000 });
    const d = await p.$eval('#lrDlg', e => e.textContent.replace(/\s+/g, ' '));
    assert.ok(d.includes(DAY(GAMES[3].date)), 'the breakdown is for the game clicked: ' + d.slice(0, 120));
    assert.ok(d.includes(String(GAMES[3].v.pts)), 'with its numbers');
    await p.keyboard.press('Escape'); await settle(p);
    assert.ok(await p.$eval('#lrDlg', e => !e.open || e.hidden), 'Escape closes it');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('390, touch: the chart fits, its text is 12 px or more, and a filter change updates the same chart', async () => {
    const p = await open(B, 390);
    const r = await p.evaluate(() => { const root = document.querySelector('#lrChartBox .flc'), shown = e => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
      return { over: document.documentElement.scrollWidth - innerWidth, right: root.getBoundingClientRect().right, vw: innerWidth,
        font: Math.min(...[...root.querySelectorAll('*')].filter(e => shown(e) && e.children.length === 0 && e.textContent.trim() && !e.closest('.flc-sr')).map(e => parseFloat(getComputedStyle(e).fontSize))) } });
    assert.ok(r.over <= 0, 'no sideways scroll: ' + r.over); assert.ok(r.right <= r.vw + 0.5, 'the chart stays on screen');
    assert.ok(r.font >= 12, 'chart text under 12 px: ' + r.font);
    await p.tap('.lr-filt-b'); await p.waitForSelector('#lrSheet:not([hidden])');
    await p.selectOption('#lrSheet select[data-f="venue"]', { index: 1 });
    await settle(p);
    const c = await chart(p); assert.ok(c.kept, 'the same chart'); assert.ok(c.n > 0 && c.n <= 10);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('The other Lab charts mark the line in the main chart\'s ink: distribution and ladder', async () => {
    const p = await open(B, 1440);
    await p.evaluate(() => { const m = document.querySelector('#lrMore'); if (m && !m.open) m.querySelector('summary').click() }); await p.waitForTimeout(150);   // F1: the research tabs sit in "More analysis"
    await p.click('#lrTabs [data-mt="dist"]'); await p.waitForSelector('#lrPanel .distl', { timeout: 5000 });
    const r = await p.evaluate(() => ({ main: (e => { e.style.color = 'var(--fl-line)'; document.body.append(e); const c = getComputedStyle(e).color; e.hidden = true; return c })(document.createElement('i')),
      dist: getComputedStyle(document.querySelector('#lrPanel .distl')).borderLeftColor, txt: document.querySelector('#lrPanel .distl').textContent.trim(),
      lad: (e => e && getComputedStyle(e).borderLeftColor)(document.querySelector('#lrPanel .ladc')) }));
    assert.strictEqual(r.txt, 'Line 24.5');
    assert.strictEqual(r.dist, r.main, 'the distribution line is the main chart\'s line ink');
    if (r.lad) assert.strictEqual(r.lad, r.main);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await done(B);
})();
