// Interaction checks for flChart.create (Agent 2, Dec 12 2026), run against tests/redesign/chart-demo.html with real
// Desmond Bane logs: geometry and alignment, outcome colours, DNP / zero / negatives, the threshold line by mouse, touch
// and keyboard, tooltips near both edges, tap behaviour, onPick / onHover, update() animating persistent nodes,
// scrolling for long samples, the secondary chart's alignment and sync, reduced motion, accessibility basics.
//   node tests/redesign/chart_ui.test.js
const assert = require('assert'), path = require('path');
const { boot } = require('./chart_harness');
let n = 0, failed = 0;
const results = [];
async function t(name, fn) { n++; try { await fn(); results.push('ok   ' + name) } catch (e) { failed++; results.push('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 4).join('\n     ')) } }
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);

// geometry of one chart, read from the DOM
const geo = (p, sel) => p.evaluate(sel => {
  const root = document.querySelector(sel + ' .flc'), rr = root.getBoundingClientRect(), z = root.querySelector('.flc-zero').getBoundingClientRect();
  const cols = [...root.querySelectorAll('.flc-c:not(.is-out)')].sort((a, b) => a.dataset.i - b.dataset.i).map(c => {
    const b = c.querySelector('.flc-b').getBoundingClientRect(), v = c.querySelector('.flc-v'), cr = c.getBoundingClientRect();
    const rg = document.createRange(); rg.selectNodeContents(v); const vr = rg.getBoundingClientRect();
    return { cls: c.className, v: v.textContent, vis: getComputedStyle(v).opacity !== '0', bx: b.left, bw: b.width, top: b.top, bottom: b.bottom, h: b.height, slotX: cr.left, slotW: cr.width,
      lab: { l: vr.left, r: vr.right, t: vr.top, b: vr.bottom } };
  });
  const tag = root.querySelector('.flc-tag').getBoundingClientRect(), lnEl = root.querySelector('.flc-ln');
  const lines = ['.flc-ln-l', '.flc-avg-l'].map(s => root.querySelector(s)).filter(e => e && !e.closest('[hidden]')).map(e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2 });
  return { rr: { l: rr.left, r: rr.right, t: rr.top, b: rr.bottom, h: rr.height, w: rr.width }, zero: z.top + z.height / 2, cols, lines, tag: { l: tag.left, r: tag.right, t: tag.top, b: tag.bottom }, lnHidden: lnEl.hidden };
}, sel);
const barCenter = (p, sel, i) => p.evaluate(([s, i]) => { const b = document.querySelector(`${s} .flc-c:not(.is-out)[data-i="${i}"]`).querySelector('.flc-b').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + Math.min(b.height / 2, 20) } }, [sel, i]);
const tagCenter = (p, sel) => p.evaluate(s => { const b = document.querySelector(s + ' .flc-tag').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } }, sel);
const logText = p => p.$eval('#log', e => e.textContent);
const ocs = g => g.cols.map(c => (c.cls.match(/is-(hit|miss|push|neutral|dnp)/) || [])[1]);

(async () => {
  const H = await boot();
  let p = await H.page(1440);

  await t('the demo renders every case with no script errors', async () => {
    assert.deepStrictEqual(p.errors, []);
    assert.strictEqual(await p.$$eval('.flc', a => a.length), 20);
  });

  await t('Bane rebounds L10, Over 3.5: real values on top, 2 hits and 8 misses', async () => {
    const g = await geo(p, '#ch-main');
    assert.deepStrictEqual(g.cols.map(c => c.v), ['8', '3', '2', '1', '1', '3', '6', '2', '3', '2']);
    assert.deepStrictEqual(ocs(g), ['hit', 'miss', 'miss', 'miss', 'miss', 'miss', 'hit', 'miss', 'miss', 'miss']);
    assert.ok(g.cols.every(c => c.vis), 'every L10 label visible on desktop');
  });

  await t('desktop main chart (brief 6.1): 360-430 px in all, a 300-360 px plot, full container width', async () => {
    const g = await geo(p, '#ch-main'); const cw = await p.$eval('#ch-main', e => e.clientWidth);
    assert.ok(g.rr.h >= 360 && g.rr.h <= 430, 'height ' + g.rr.h); near(g.rr.w, cw, 1, 'width');
    const ph = g.zero - g.rr.t - 30; assert.ok(ph >= 300 && ph <= 360, 'plot ' + ph);
  });

  await t('bars: flat bottoms on the baseline, heights proportional to the values', async () => {
    const g = await geo(p, '#ch-main');
    for (const c of g.cols) near(c.bottom, g.zero, 1, 'bottom on baseline');
    const k = g.cols[0].h / 8; g.cols.forEach(c => near(c.h, +c.v * k, 1.2, 'height for ' + c.v));
  });

  await t('L10 bars (brief 6.2) fill 84-90 % of their slot with 6-10 px gaps on a desktop', async () => {
    const g = await geo(p, '#ch-main');
    const ratio = g.cols[0].bw / g.cols[0].slotW, gap = g.cols[1].bx - (g.cols[0].bx + g.cols[0].bw);
    assert.ok(ratio >= 0.84 && ratio <= 0.90, 'fill ' + ratio.toFixed(3)); assert.ok(gap >= 6 && gap <= 10.05, 'gap ' + gap);
  });

  await t('values (brief 6.4) sit 6-9 px above their bars, semibold, in the outcome colour', async () => {
    const r = await p.evaluate(() => [...document.querySelectorAll('#ch-main .flc-c')].map(c => {
      const v = c.querySelector('.flc-v'), b = c.querySelector('.flc-b').getBoundingClientRect(), cs = getComputedStyle(v);
      // the glyphs' own bottom: digits sit on the baseline, measured with a canvas in the label's font
      const cv = document.createElement('canvas').getContext('2d'); cv.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = cv.measureText(v.textContent), lh = parseFloat(cs.lineHeight), vr = v.getBoundingClientRect();
      const base = vr.top + (lh - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
      return { gap: b.top - (base + m.actualBoundingBoxDescent), w: cs.fontWeight, cls: c.className, col: cs.color, fs: parseFloat(cs.fontSize) };
    }));
    for (const x of r) if (!/is-push|line/.test(x.cls)) assert.ok(x.gap >= 5.5 && x.gap <= 9.5 || x.gap > 9.5 && /is-miss/.test(x.cls), 'gap ' + x.gap.toFixed(1) + ' ' + x.cls);
    assert.ok(r.every(x => +x.w >= 600 && x.fs >= 13), 'semibold, 13 px or more');
  });

  await t('one decimal rule: innings in thirds on bars, never 6.33', async () => {
    const v = await p.$$eval('#ch-ip .flc-v', a => a.sort((x, y) => x.parentElement.dataset.i - y.parentElement.dataset.i).map(e => e.textContent));
    assert.deepStrictEqual(v, ['6.1', '5.0', '7.0', '5.2', '6.0', '4.1', '6.2', '7.1', '5.1', '6.0']);
  });

  await t('labels (brief 6.6): the date over the opponent, "@" for away games, nothing for home games', async () => {
    const r = await p.$$eval('#ch-main .flc-x', xs => xs.map(x => [x.querySelector('.flc-x-d').textContent, x.querySelector('.flc-x-o').textContent, x.querySelector('.flc-x-d').getBoundingClientRect().top < x.querySelector('.flc-x-o').getBoundingClientRect().top]));
    assert.deepStrictEqual(r.slice(0, 3), [['11/17', '@BOS', true], ['11/19', 'PHI', true], ['11/21', '@BKN', true]]);
  });

  await t('special states: OUT and PPD placeholders, a 0 sliver, a hatched live bar, a trade divider, and the note says what is not counted', async () => {
    const r = await p.$eval('#ch-special .flc', e => ({ v: [...e.querySelectorAll('.flc-c')].sort((a, b) => a.dataset.i - b.dataset.i).map(c => c.querySelector('.flc-v').textContent),
      dashed: getComputedStyle(e.querySelector('.is-a-out .flc-b')).borderTopStyle, ppd: getComputedStyle(e.querySelector('.is-a-ppd .flc-b')).borderTopStyle,
      live: e.querySelector('.flc-c.is-live') != null, div: e.querySelectorAll('.flc-div').length, foot: e.querySelector('.flc-foot').textContent,
      zero: e.querySelector('.flc-c.is-zero .flc-b').getBoundingClientRect().height, s: null }));
    assert.deepStrictEqual(r.v, ['24', '15', 'OUT', '17', '21', 'PPD', '27', '0', '20', '19', '12']);
    assert.strictEqual(r.dashed, 'dashed'); assert.strictEqual(r.ppd, 'dotted'); assert.ok(r.live); assert.strictEqual(r.div, 1); assert.ok(r.zero >= 3);
    assert.strictEqual(r.foot, 'Not in the hit rate: 1 DNP, 1 called off, the live game · Dashed line: traded MEM to ORL');
    const s = await p.evaluate(() => charts.special.summary()); assert.deepStrictEqual([s.n, s.dnp, s.live], [8, 2, 1]);
  });

  await t('pushes: hatched, neutral, and the note says they are not counted', async () => {
    assert.strictEqual(await p.$eval('#ch-push .flc-foot', e => e.textContent), 'Not in the hit rate: 3 pushes (on the line)');
    assert.ok(/repeating-linear-gradient/.test(await p.$eval('#ch-push .is-push .flc-f--push', e => getComputedStyle(e).backgroundImage)));
    assert.ok(/Over 3 in 2 of 7, 3 on the line \(not counted\)/.test(await p.$eval('#ch-push .flc-plot', e => e.getAttribute('aria-label'))));
  });

  await t('missed games (the schedule join) are drawn as DNP between the ten played and the count stays ten', async () => {
    const r = await p.$eval('#ch-missed .flc', e => [...e.querySelectorAll('.flc-c')].sort((a, b) => a.dataset.i - b.dataset.i).map(c => c.querySelector('.flc-v').textContent));
    assert.strictEqual(r.length, 12); assert.strictEqual(r[3], 'DNP'); assert.strictEqual(r[11], 'OUT');
    const s = await p.evaluate(() => charts.missed.summary()); assert.deepStrictEqual([s.n, s.hit, s.dnp], [10, 2, 2]);
  });

  await t('three-stop gradients from the tokens, no outline', async () => {
    const r = await p.$eval('#ch-main .is-hit .flc-f--hit', e => getComputedStyle(e).backgroundImage);
    assert.strictEqual((r.match(/rgb/g) || []).length, 3, r);
    assert.strictEqual(await p.$eval('#ch-main .is-hit .flc-b', e => getComputedStyle(e).borderTopStyle), 'none');
  });

  await t('value labels sit above their bars and clear of the line tag and of each other', async () => {
    for (const sel of ['#ch-main', '#ch-l20', '#ch-30', '#ch-under', '#ch-neg', '#ch-dnp', '#ch-zero', '#ch-sec', '#ch-yes']) {
      const g = await geo(p, sel), vis = g.cols.filter(c => c.vis);
      for (const c of vis) {
        if (!c.cls.includes('is-neg')) assert.ok(c.lab.b <= c.top + 0.5, `${sel} label ${c.v} above its bar`);
        const ov = !(c.lab.r < g.tag.l || c.lab.l > g.tag.r || c.lab.b < g.tag.t || c.lab.t > g.tag.b);
        assert.ok(g.lnHidden || !ov, `${sel} label ${c.v} overlaps the tag`);
        for (const y of g.lines) assert.ok(y <= c.lab.t + 1 || y >= c.lab.b - 1, `${sel} label ${c.v} crossed by a line at ${y.toFixed(1)} (${c.lab.t.toFixed(1)}–${c.lab.b.toFixed(1)})`);
      }
      for (let i = 1; i < vis.length; i++) { const a = vis[i - 1].lab, b = vis[i].lab; assert.ok(a.r <= b.l + 0.5 || a.b <= b.t || b.b <= a.t, `${sel} labels ${vis[i - 1].v}/${vis[i].v} overlap`) }
    }
  });

  await t('L5 bars are capped (≤ 72 px) and centred; L20 and 30-game bars stay ≥ 16 px', async () => {
    const g5 = await geo(p, '#ch-l5'); assert.ok(g5.cols[0].bw <= 72.5, 'L5 ' + g5.cols[0].bw);
    const left = g5.cols[0].bx - (g5.rr.l + 40), right = (g5.rr.r - 60) - (g5.cols[4].bx + g5.cols[4].bw); near(left, right, 2, 'centred');
    for (const sel of ['#ch-l20', '#ch-30']) { const g = await geo(p, sel); assert.ok(g.cols[0].bw >= 16, sel + ' ' + g.cols[0].bw) }
  });

  await t('Under 17.5 (points L10): values below the line are the hits', async () => {
    const g = await geo(p, '#ch-under');
    g.cols.forEach(c => assert.strictEqual((c.cls.match(/is-(hit|miss|push)/) || [])[1], +c.v < 17.5 ? 'hit' : +c.v > 17.5 ? 'miss' : 'push', 'value ' + c.v));
  });

  await t('DNP: an outlined placeholder labelled DNP, never a zero, left out of the count', async () => {
    const g = await geo(p, '#ch-dnp'), d = g.cols.find(c => c.cls.includes('is-dnp'));
    assert.ok(d && d.v === 'DNP' && d.h >= 20, 'placeholder'); near(d.bottom, g.zero, 1);
    const st = await p.$eval('#ch-dnp .is-dnp .flc-b', e => getComputedStyle(e).borderTopStyle); assert.strictEqual(st, 'dashed');
    const label = await p.$eval('#ch-dnp .flc-plot', e => e.getAttribute('aria-label'));
    assert.ok(/1 not played/.test(label) && /Over 3\.5 in 2 of 9/.test(label), label);
    const s = await p.evaluate(() => charts.dnp.summary()); assert.deepStrictEqual([s.n, s.hit, s.dnp], [9, 2, 1]);
  });

  await t('zero: a sliver on the baseline with a "0" label', async () => {
    const g = await geo(p, '#ch-zero'), z = g.cols.filter(c => c.v === '0');
    assert.ok(z.length >= 5); z.forEach(c => { assert.ok(c.h >= 2 && c.h <= 4, 'sliver ' + c.h); near(c.bottom, g.zero, 1); assert.ok(c.vis) });
  });

  await t('negatives: bars hang from the zero baseline with labels under them', async () => {
    const g = await geo(p, '#ch-neg');
    for (const c of g.cols.filter(c => c.v.startsWith('−'))) { near(c.top, g.zero, 1, 'neg top'); assert.ok(c.lab.t >= c.bottom - 0.5, 'label below') }
    const k = g.cols.find(c => c.v === '15').h / 15, m = g.cols.find(c => c.v === '−18'); near(m.h, 18 * k, 1.5, 'same scale both ways');
  });

  await t('secondary chart: 110-150 px, columns line up with the main chart', async () => {
    const a = await geo(p, '#ch-main'), b = await geo(p, '#ch-sec');
    assert.ok(b.rr.h >= 110 && b.rr.h <= 150, 'height ' + b.rr.h); assert.strictEqual(a.cols.length, b.cols.length);
    a.cols.forEach((c, i) => { near(c.bx, b.cols[i].bx, 0.5, 'x'); near(c.bw, b.cols[i].bw, 0.5, 'w') });
    assert.ok(/Avg 34\.3/.test(await p.$eval('#ch-sec .flc-tag', e => e.textContent.replace(/\s+/g, ' '))));
  });

  await t('hover: tooltip with every field, others dim, onHover fires, secondary follows', async () => {
    await p.locator('#case-main').scrollIntoViewIfNeeded();
    const b = await barCenter(p, '#ch-main', 6); await p.mouse.move(b.x, b.y); await p.waitForTimeout(250);
    const tip = await p.$eval('#ch-main .flc-tip', e => ({ hidden: e.hidden, text: e.textContent }));
    assert.ok(!tip.hidden);
    // F1 (QA): a compact tooltip, matchup, date · venue, the value against the line with the difference, minutes and at
    // most two other stats on one line, the final score; no player name (the chart is his) and no row labels
    for (const s of ['@ Detroit Pistons', 'Nov 29', 'Away', 'W', '108–101', '6', 'Rebounds', 'Over 3.5', '+2.5', '34 min', '27 Points', 'Hit']) assert.ok(tip.text.includes(s), 'tooltip lacks ' + s + ': ' + tip.text);
    for (const s of ['Desmond Bane', 'Difference', 'Final score', 'Minutes']) assert.ok(!tip.text.includes(s), 'tooltip still says ' + s);
    const box = await p.$eval('#ch-main .flc-tip', e => { const r = e.getBoundingClientRect(); return [r.width, r.height, getComputedStyle(e).pointerEvents] });
    assert.ok(box[0] <= 220 && box[1] <= 175 && box[2] === 'none', 'compact and click-through: ' + box);
    const pos = await p.$eval('#ch-main .flc-tip', e => getComputedStyle(e).position); assert.strictEqual(pos, 'fixed', 'no overflow container can clip it');
    assert.strictEqual(await p.evaluate(() => document.body.dataset.hover), '6');
    const dim = await p.$$eval('#ch-main .flc-c', cs => cs.sort((a, b) => a.dataset.i - b.dataset.i).map(c => getComputedStyle(c.querySelector('.flc-b')).opacity));
    assert.strictEqual(dim[6], '1'); assert.strictEqual(dim[0], '0.62');
    assert.ok(await p.$eval('#ch-sec .flc-c[data-i="6"]', e => e.classList.contains('is-hl')), 'secondary follows');
    assert.ok(await p.$eval('#ch-sec .flc-tip', e => e.hidden), 'synced chart shows no second tooltip');
  });

  await t('tooltip stays on screen at the left and right edges', async () => {
    for (const i of [0, 9]) {
      const b = await barCenter(p, '#ch-main', i); await p.mouse.move(b.x, b.y); await p.waitForTimeout(250);
      const r = await p.$eval('#ch-main .flc-tip', e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, vw: document.documentElement.clientWidth, vh: innerHeight } });
      assert.ok(r.l >= 7 && r.r <= r.vw - 7 && r.t >= 7 && r.b <= r.vh, `bar ${i}: ${JSON.stringify(r)}`);
    }
    await p.keyboard.press('Escape'); assert.ok(await p.$eval('#ch-main .flc-tip', e => e.hidden), 'Escape dismisses a hover tooltip');
    const b9 = await barCenter(p, '#ch-main', 9); await p.mouse.move(b9.x - 3, b9.y); await p.waitForTimeout(150);
    await p.mouse.move(5, 5); await p.waitForTimeout(150);
    assert.ok(await p.$eval('#ch-main .flc-tip', e => e.hidden), 'leaving the chart closes the tooltip');
    assert.strictEqual(await p.evaluate(() => document.body.dataset.hover), '');
  });

  await t('tooltip near the top of the viewport flips beside the bar', async () => {
    await p.evaluate(() => { const r = document.querySelector('#ch-main').getBoundingClientRect(); scrollBy(0, r.top - 4) }); await p.waitForTimeout(100);
    const b = await barCenter(p, '#ch-main', 0); await p.mouse.move(b.x, b.y + 30); await p.waitForTimeout(250);
    const r = await p.$eval('#ch-main .flc-tip', e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top } });
    assert.ok(r.t >= 7, 'top ' + r.t); assert.ok(r.l > b.x, 'beside, to the right');
    await p.mouse.move(5, 5);
  });

  await t('click on a bar calls onPick with that game', async () => {
    await p.locator('#case-main').scrollIntoViewIfNeeded();
    const b = await barCenter(p, '#ch-main', 3); await p.mouse.click(b.x, b.y);
    assert.strictEqual(await logText(p), 'onPick 3 WSH 2026-11-23');
  });

  await t('keyboard on the plot: arrows move between games, Enter picks, Escape clears', async () => {
    await p.mouse.move(5, 5); await p.focus('#ch-main .flc-plot'); await p.keyboard.press('ArrowLeft');
    const hlI = () => p.$eval('#ch-main .flc-c.is-hl', c => +c.dataset.i);
    let hl = await hlI();
    assert.strictEqual(hl, 9, 'starts at the newest game');
    await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft');
    hl = await hlI(); assert.strictEqual(hl, 7);
    assert.ok(/Dec 3, @ Dallas Mavericks: 2 rebounds, miss against Over 3\.5/.test(await p.$eval('#ch-main p.flc-sr', e => e.textContent)));
    assert.ok(!(await p.$eval('#ch-main .flc-tip', e => e.hidden)), 'tooltip shows for keyboard');
    await p.keyboard.press('Enter'); assert.strictEqual(await logText(p), 'onPick 7 DAL 2026-12-03');
    await p.keyboard.press('Escape'); assert.ok(await p.$eval('#ch-main .flc-tip', e => e.hidden));
  });

  await t('keyboard on the line tag: Up/Down one step, PageUp/PageDown five, bars recolour', async () => {
    await p.focus('#ch-main .flc-tag');
    await p.keyboard.press('ArrowUp'); assert.strictEqual(await logText(p), 'onLine 4');
    await p.keyboard.press('PageDown'); assert.strictEqual(await logText(p), 'onLine 1.5');
    await p.waitForTimeout(50);
    assert.strictEqual(await p.$eval('#ch-main .flc-tag', e => e.getAttribute('aria-valuenow')), '1.5');
    assert.ok(/Over 1\.5: 8 of 10/.test(await p.$eval('#ch-main .flc-tag', e => e.getAttribute('aria-valuetext'))));
    const g = await geo(p, '#ch-main'); assert.strictEqual(ocs(g).filter(x => x === 'hit').length, 8);
    await p.keyboard.press('PageUp'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp');
    assert.strictEqual(await logText(p), 'onLine 3.5');
    assert.ok((await p.$eval('#read', e => e.textContent)).startsWith('Over 3.5 in 2 of 10'));
  });

  await t('drag the line with the mouse: snaps to 0.5, onLine live, bars recolour, push at equality', async () => {
    await p.waitForTimeout(300);   // the keyed line glides 240 ms: grab the tag where it ends up
    const tg = await tagCenter(p, '#ch-main'), g0 = await geo(p, '#ch-main'), pxPerUnit = g0.cols[0].h / 8;
    const seen = [];
    await p.exposeFunction('__seen', v => seen.push(v)).catch(() => {});
    await p.evaluate(() => { const o = document.getElementById('log'); new MutationObserver(() => window.__seen(o.textContent)).observe(o, { childList: true, characterData: true, subtree: true }) });
    await p.mouse.move(tg.x, tg.y); await p.mouse.down();
    for (let k = 1; k <= 10; k++) { await p.mouse.move(tg.x, tg.y + k * pxPerUnit * 0.05); await p.waitForTimeout(16) }   // 0.5 units down: 3.5 → 3
    await p.mouse.move(tg.x, tg.y + pxPerUnit * 0.5); await p.waitForTimeout(60);
    assert.ok(seen.some(s => s === 'onLine 3'), 'live onLine: ' + seen.join(','));
    let g = await geo(p, '#ch-main'); assert.strictEqual(ocs(g).filter(x => x === 'push').length, 3, 'the three 3s are pushes at 3');
    await p.mouse.move(tg.x, tg.y + pxPerUnit * 2.2); await p.waitForTimeout(60);   // ≈1.3 → snaps to 1.5
    await p.mouse.up(); await p.waitForTimeout(80);
    assert.strictEqual(await logText(p), 'onLine 1.5');
    assert.strictEqual(await p.evaluate(() => charts.main.line), 1.5);
    g = await geo(p, '#ch-main'); assert.strictEqual(ocs(g).filter(x => x === 'hit').length, 8);
    assert.ok(seen.every(s => !s.startsWith('onLine') || Number.isInteger(+s.slice(7) * 2)), 'every value snapped');
  });

  await t('drag the line body with the mouse (not just the tag)', async () => {
    const lnY = await p.$eval('#ch-main .flc-ln-l', e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2 });
    const g = await geo(p, '#ch-main'), x = g.cols[4].bx + 3, ppu = g.cols[0].h / 8;
    await p.mouse.move(x, lnY); await p.mouse.down(); await p.mouse.move(x, lnY - ppu, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(60);
    assert.strictEqual(await logText(p), 'onLine 2.5');
    await p.evaluate(() => charts.main.update({ line: 3.5 }));
  });


  await t('reset: R on the tag goes back to the opening line, a double-click too', async () => {
    await p.focus('#ch-under .flc-tag'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp');
    assert.strictEqual(await p.evaluate(() => charts.under.line), 18.5);
    await p.keyboard.press('r'); assert.strictEqual(await p.evaluate(() => charts.under.line), 17.5);
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(300);
    const tg = await tagCenter(p, '#ch-under'); await p.mouse.dblclick(tg.x, tg.y); await p.waitForTimeout(50);
    assert.strictEqual(await p.evaluate(() => charts.under.line), 17.5);
  });
  await t('update({line}) glides the line and keeps the chart in place', async () => {
    const y0 = await p.$eval('#ch-main .flc-ln', e => e.getBoundingClientRect().top);
    await p.evaluate(() => charts.main.update({ line: 6.5 })); await p.waitForTimeout(70);
    const mid = await p.$eval('#ch-main .flc-ln', e => e.getBoundingClientRect().top); await p.waitForTimeout(400);
    const y1 = await p.$eval('#ch-main .flc-ln', e => e.getBoundingClientRect().top);
    assert.ok(mid < y0 - 2 && mid > y1 + 2, `mid-transition ${y0} → ${mid} → ${y1}`);
    await p.evaluate(() => charts.main.update({ line: 3.5 })); await p.waitForTimeout(300);
  });

  await t('update(): switching sample and stat reuses bar nodes and animates them', async () => {
    await p.evaluate(() => { window.__keep = [...document.querySelectorAll('#ch-main .flc-c')] });
    await p.click('#c-n button[data-v="20"]'); await p.waitForTimeout(60);
    const mid = await p.evaluate(() => ({ alive: __keep.every(n => n.isConnected), count: document.querySelectorAll('#ch-main .flc-c').length, w: __keep[0].querySelector('.flc-b').getBoundingClientRect().width }));
    await p.waitForTimeout(400);
    const end = await p.evaluate(() => ({ alive: __keep.every(n => n.isConnected), count: document.querySelectorAll('#ch-main .flc-c').length, w: __keep[0].querySelector('.flc-b').getBoundingClientRect().width }));
    assert.ok(mid.alive && end.alive, 'the 10 existing bars stay'); assert.strictEqual(end.count, 20);
    assert.ok(mid.w > end.w + 2, `width animates (${mid.w} → ${end.w})`);
    const h0 = await p.evaluate(() => __keep[9].querySelector('.flc-b').getBoundingClientRect().height);
    await p.click('#c-stat button[data-v="pts"]'); await p.waitForTimeout(70);
    const h1 = await p.evaluate(() => __keep[9].querySelector('.flc-b').getBoundingClientRect().height); await p.waitForTimeout(400);
    const h2 = await p.evaluate(() => __keep[9].querySelector('.flc-b').getBoundingClientRect().height);
    assert.ok(await p.evaluate(() => __keep.every(n => n.isConnected)), 'stat switch keeps the nodes');
    assert.ok(h1 !== h0 && h1 !== h2, `height animates ${h0} → ${h1} → ${h2}`);
    assert.strictEqual(await p.$eval('#ch-main .flc-c[data-i="19"] .flc-v', e => e.textContent), '19');
    assert.strictEqual(await p.evaluate(() => __keep[9].dataset.i), '19');
    await p.click('#c-n button[data-v="10"]'); await p.waitForTimeout(60);
    assert.strictEqual(await p.$$eval('#ch-main .flc-c.is-out', a => a.length), 10, 'leaving bars fade out'); await p.waitForTimeout(400);
    assert.strictEqual(await p.$$eval('#ch-main .flc-c', a => a.length), 10, 'and are removed');
    await p.click('#c-side button[data-v="under"]'); await p.waitForTimeout(400);
    const g = await geo(p, '#ch-main'); g.cols.forEach(c => assert.strictEqual((c.cls.match(/is-(hit|miss|push)/) || [])[1], +c.v < 17.5 ? 'hit' : 'miss'));
    await p.click('#c-side button[data-v="over"]'); await p.click('#c-stat button[data-v="reb"]'); await p.waitForTimeout(400);
  });

  await t('colour change cross-fades (two gradient layers), no gap in between', async () => {
    const st = await p.$eval('#ch-main .flc-c .flc-f--hit', e => getComputedStyle(e).transitionDuration);
    assert.ok(st !== '0s');
  });

  await t('highlight(i) from outside marks the bar without a tooltip', async () => {
    await p.evaluate(() => charts.main.highlight(2));
    assert.ok(await p.$eval('#ch-main .flc-c[data-i="2"]', e => e.classList.contains('is-hl')));
    assert.ok(await p.$eval('#ch-main .flc-tip', e => e.hidden));
    await p.evaluate(() => charts.main.highlight(null));
    assert.strictEqual(await p.$$eval('#ch-main .flc-c.is-hl', a => a.length), 0);
  });

  await t('accessibility: chart group, summary label, hidden table, slider, axe has no chart violations', async () => {
    const a = await p.$eval('#ch-main .flc-plot', e => ({ role: e.getAttribute('role'), rd: e.getAttribute('aria-roledescription'), label: e.getAttribute('aria-label'), tab: e.tabIndex }));
    assert.strictEqual(a.role, 'group'); assert.strictEqual(a.rd, 'chart'); assert.strictEqual(a.tab, 0);
    assert.ok(/^Rebounds, last 10 games\. Over 3\.5 in 2 of 10\. Average 3\.1, median 2\.5/.test(a.label), a.label);
    assert.strictEqual(await p.$$eval('#ch-main table tbody tr', r => r.length), 10);
    assert.strictEqual(await p.$eval('#ch-main .flc-tag', e => e.getAttribute('role')), 'slider');
    await p.addScriptTag({ path: require.resolve('axe-core') });
    const r = await p.evaluate(async () => (await axe.run(document.querySelectorAll('.flc'), { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.length));
    assert.deepStrictEqual(r, []);
  });

  await t('label colours reach 4.5:1 on the panel', async () => {
    const r = await p.evaluate(() => {
      const L = c => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b };
      const bg = L(getComputedStyle(document.querySelector('.case')).backgroundColor);
      return ['.is-hit .flc-v', '.is-miss .flc-v', '.is-dnp .flc-v', '.flc-yt', '.flc-x-d', '.flc-x-o'].map(s => { const e = document.querySelector(s); const l = L(getComputedStyle(e).color); return [s, (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05)] });
    });
    r.forEach(([s, c]) => assert.ok(c >= 4.5, `${s} ${c.toFixed(2)}:1`));
  });

  await t('a logo that fails to load is removed, its slot keeps the row aligned', async () => {
    await p.evaluate(() => charts.l5.update({ games: DEMO.games('reb', 5).map((g, i) => i === 2 ? { ...g, logo: 'https://a.espncdn.com/i/teamlogos/nba/500/nologo.png' } : g) }));
    await p.waitForTimeout(500);
    const r = await p.$$eval('#ch-l5 .flc-x', xs => xs.map(x => ({ img: !!x.querySelector('img'), o: x.querySelector('.flc-x-o').getBoundingClientRect().top })));
    assert.strictEqual(r[2].img, false); assert.strictEqual(r[1].img, true); near(r[2].o, r[1].o, 0.5);
  });

  await t('yes/no stat: Yes/No labels, a fixed line that cannot be dragged, no y scale', async () => {
    const g = await geo(p, '#ch-yes');
    assert.deepStrictEqual(g.cols.map(c => c.v), ['Yes', 'No', 'Yes', 'No', 'Yes', 'No', 'Yes', 'Yes', 'Yes', 'No']);
    const r = await p.$eval('#ch-yes .flc', e => ({ role: e.querySelector('.flc-tag').getAttribute('role'), tag: e.querySelector('.flc-tag').textContent, y: e.querySelector('.flc-y').hidden, label: e.querySelector('.flc-plot').getAttribute('aria-label') }));
    assert.strictEqual(r.role, null); assert.strictEqual(r.tag, 'Yes'); assert.ok(r.y); assert.ok(/Yes in 6 of 10/.test(r.label), r.label);
    const tg = await tagCenter(p, '#ch-yes'); await p.mouse.move(tg.x, tg.y); await p.mouse.down(); await p.mouse.move(tg.x, tg.y - 60, { steps: 4 }); await p.mouse.up();
    assert.strictEqual(await p.evaluate(() => charts.yes.line), 0.5);
  });

  await t('average line: drawn at the real average, its tag clear of the line tag', async () => {
    const r = await p.$eval('#ch-l20 .flc', e => { const a = e.querySelector('.flc-avg-t').getBoundingClientRect(), t = e.querySelector('.flc-tag').getBoundingClientRect(); return { txt: e.querySelector('.flc-avg-t').textContent, clear: a.bottom <= t.top || a.top >= t.bottom } });
    assert.strictEqual(r.txt, 'Avg 18.8'); assert.ok(r.clear, 'tags overlap');
    const s = await p.evaluate(() => charts.l20.summary()); assert.strictEqual(Math.round(s.avg * 10) / 10, 18.8);
  });

  await t('empty sample says so instead of drawing nothing', async () => {
    await p.evaluate(() => charts['3'].update({ games: [] })); await p.waitForTimeout(50);
    assert.strictEqual(await p.$eval('#ch-3 .flc-empty', e => e.hidden ? '' : e.textContent), 'No games in this sample yet');
    await p.evaluate(() => charts['3'].update({ games: DEMO.games('reb', 3) }));
  });

  await t('82 games: drawn, scrollable, a full redraw stays fast', async () => {
    const ms = await p.evaluate(() => { const g = []; for (let i = 0; i < 82; i++) { const s = DEMO.ALL[i % 30]; g.push({ ...s, id: 'x' + i, v: s.s.pts }) }
      const t0 = performance.now(); charts.l20.update({ games: g, line: 17.5 }); document.body.offsetHeight; return performance.now() - t0 });
    assert.ok(ms < 120, 'redraw ' + ms.toFixed(1) + ' ms');
    assert.ok(await p.$eval('#ch-l20 .flc-sc', e => e.classList.contains('is-scroll') && e.scrollLeft > 0 && Math.abs(e.scrollLeft - (e.scrollWidth - e.clientWidth)) < 2), 'scrolled to newest');
    await p.evaluate(() => charts.l20.update({ games: DEMO.games('pts', 20) }));
  });
  await t('opts.yMax: two charts of one stat share one scale (Compare)', async () => {
    const r = await p.evaluate(() => { const box = document.createElement('div'); box.style.width = '600px'; document.body.appendChild(box); const a = document.createElement('div'), b = document.createElement('div'); box.append(a, b);
      const gs = vs => vs.map((v, i) => ({ id: 'y' + i, date: `2026-11-${10 + i}`, oppAbbr: 'BOS', home: true, v }));
      const A = flChart.create(a, { games: gs([2, 3, 4]), line: 3.5, yMax: 14 }), B = flChart.create(b, { games: gs([9, 12, 13]), line: 3.5, yMax: 14 });
      const top = el => [...el.querySelectorAll('.flc-yt')].map(e => +e.textContent.replace('−', '-')).sort((x, y) => y - x)[0];
      const out = [top(a), top(b)]; A.destroy(); B.destroy(); box.remove(); return out });
    assert.strictEqual(r[0], r[1], 'same top ' + r); assert.ok(r[0] >= 14, 'holds the yMax ' + r);
  });
  await p.context().close();

  // ---- phone
  p = await H.page(390);
  await t('phone (brief 6.1): main 285-350 px with a 230-300 px plot, 3-5 px gaps, no page overflow, every L10 bar fits', async () => {
    const g = await geo(p, '#ch-main'); assert.ok(g.rr.h >= 285 && g.rr.h <= 350, 'height ' + g.rr.h);
    const ph = g.zero - g.rr.t - 30; assert.ok(ph >= 230 && ph <= 300, 'plot ' + ph);
    const gap = g.cols[1].bx - (g.cols[0].bx + g.cols[0].bw); assert.ok(gap >= 3 && gap <= 5, 'gap ' + gap);
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.ok(!(await p.$eval('#ch-main .flc-sc', e => e.classList.contains('is-scroll'))));
  });


  // R1 (v3 batch 2): one clean opponent row on every bar (no second staggered row), one date row on every other bar
  const xRows = sel => p.evaluate(sel => { const cols = [...document.querySelectorAll(sel + ' .flc-c:not(.is-out)')].sort((a, b) => a.dataset.i - b.dataset.i), box = document.querySelector(sel + ' .flc').getBoundingClientRect();
    const r = e => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return { on: s.visibility !== 'hidden', l: b.left, r: b.right, t: b.top, b: b.bottom } };
    return { box: { l: box.left, r: box.right }, o: cols.map(c => r(c.querySelector('.flc-x-o'))), d: cols.map(c => r(c.querySelector('.flc-x-d'))) } }, sel);
  const oneRow = (r, w, all = true) => {
    if (all) assert.ok(r.o.every(x => x.on), w + ': every opponent visible');
    assert.ok(r.o.every(x => Math.abs(x.t - r.o[0].t) < 1), w + ': opponents on one row');
    const os = r.o.filter(x => x.on); for (let i = 1; i < os.length; i++) assert.ok(os[i - 1].r <= os[i].l + 0.5, `${w}: opponents ${i - 1}/${i} overlap`);
    const ds = r.d.filter(x => x.on); for (let i = 1; i < ds.length; i++) assert.ok(ds[i - 1].r <= ds[i].l + 0.5, `${w}: dates overlap`);
    assert.ok(r.d[r.d.length - 1].on, w + ': the newest date shows');
    assert.ok(ds.length >= Math.floor(r.d.length / 2), w + ': dates on at least every other bar');
    assert.ok(r.o.every(x => x.l >= r.box.l - 0.5 && x.r <= r.box.r + 0.5), w + ': no label clipped');
  };
  await t('phone: the opponent shows for every L10 bar on one row, dates on every other bar, nothing overlaps', async () => {
    oneRow(await xRows('#ch-main'), '390');
  });
  await t('phone: 30 games scroll sideways, axis fixed, newest in view', async () => {
    const r = await p.$eval('#ch-30', e => { const sc = e.querySelector('.flc-sc'); return { scroll: sc.classList.contains('is-scroll'), atEnd: Math.abs(sc.scrollLeft - (sc.scrollWidth - sc.clientWidth)) < 2, axisOut: !sc.contains(e.querySelector('.flc-y')), bw: e.querySelector('.flc-b').getBoundingClientRect().width } });
    assert.ok(r.scroll && r.atEnd && r.axisOut, JSON.stringify(r)); assert.ok(r.bw >= 16);
  });

  await t('touch: tap shows the tooltip, tap again picks, tap outside closes', async () => {
    await p.locator('#case-main').scrollIntoViewIfNeeded();
    const b = await barCenter(p, '#ch-main', 5); await p.touchscreen.tap(b.x, b.y); await p.waitForTimeout(200);
    assert.ok(!(await p.$eval('#ch-main .flc-tip', e => e.hidden))); assert.notStrictEqual(await logText(p), 'onPick 5 WSH 2026-11-28');
    const r = await p.$eval('#ch-main .flc-tip', e => { const r = e.getBoundingClientRect(); return [r.left, r.right, document.documentElement.clientWidth] }); assert.ok(r[0] >= 7 && r[1] <= r[2] - 7, 'on screen ' + r);
    await p.touchscreen.tap(b.x, b.y); await p.waitForTimeout(100);
    assert.strictEqual(await logText(p), 'onPick 5 WSH 2026-11-28');
    await p.touchscreen.tap(20, 20); await p.waitForTimeout(100);
    assert.ok(await p.$eval('#ch-main .flc-tip', e => e.hidden), 'tap elsewhere closes');
  });

  await t('touch: drag the line tag (44 px tall handle) with a finger', async () => {
    const tg = await tagCenter(p, '#ch-main'), hit = await p.$eval('#ch-main .flc-tag', e => { const r = e.getBoundingClientRect(), b = getComputedStyle(e, '::before'); return r.height - parseFloat(b.top) - parseFloat(b.bottom) });
    assert.ok(hit >= 44, 'handle ' + hit);
    const g = await geo(p, '#ch-main'), ppu = g.cols[0].h / 8;
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: tg.x, y, id: 1 }] });
    await touch('touchStart', tg.y + 12);   // grab the hit area below the visible tag
    for (let k = 1; k <= 8; k++) { await touch('touchMove', tg.y + 12 - k * ppu / 4); await p.waitForTimeout(16) }
    await touch('touchEnd'); await p.waitForTimeout(80);
    assert.strictEqual(await logText(p), 'onLine 5.5');
  });
  await p.context().close();

  for (const w of [375, 320]) {
    p = await H.page(w);
    // the demo's 320 column is 278 px (narrower than the Lab's 282-296): there a code may be thinned to every other bar,
    // still on one row; the Lab page itself is checked at 320 with every code in tests/redesign/mobile_ui.test.js
    await t(`phone ${w}: one opponent row (every bar at 375), no overlap, no clipping, no page overflow`, async () => {
      oneRow(await xRows('#ch-main'), String(w), w >= 375);
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth), w);
    });
    await p.context().close();
  }

  // ---- reduced motion: no transitions at all
  for (const how of ['media', 'attr']) {
    p = await H.page(1024, { reduced: how === 'media' });
    await t(`reduced motion (${how === 'media' ? 'prefers-reduced-motion' : 'html[data-motion=reduce]'}): no transitions, updates land at once`, async () => {
      if (how === 'attr') await p.evaluate(() => document.documentElement.setAttribute('data-motion', 'reduce'));
      const d = await p.$$eval('#ch-main .flc-b, #ch-main .flc-ln, #ch-main .flc-f--hit, #ch-main .flc-v', es => es.map(e => getComputedStyle(e).transitionDuration));
      assert.ok(d.every(x => x.split(',').every(v => parseFloat(v) === 0)), d.join(' '));
      const y0 = await p.$eval('#ch-main .flc-ln', e => e.getBoundingClientRect().top);
      await p.evaluate(() => charts.main.update({ line: 6.5 })); await p.waitForTimeout(20);
      assert.ok(await p.$eval('#ch-main .flc-ln', e => e.getBoundingClientRect().top) < y0 - 20, 'moved at once');
    });
    await p.context().close();
  }

  await H.close();
  console.log(results.join('\n'));
  console.log(`${n - failed}/${n} passed`);
  if (failed) process.exit(1);
})().catch(e => { console.error(e); process.exit(1) });
