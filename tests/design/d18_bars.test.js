// Erez's top priority (A): one shared bar chart, flKit.bars, modelled on a game-log chart. Chunky rounded bars coloured
// by the result (hit green, miss muted red, push grey, no purple), a solid gold line with a value pill, values on top,
// opponent and date under full-size bars, a tooltip with date, opponent, value, minutes and result, a grow-in that
// respects reduced motion, a stub for 0, and no chart under 5 games. Checked at 1440 and 390.
// Run: node tests/design/d18_bars.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');

const D = 864e5, T0 = Date.UTC(2026, 11, 6);
const G = (vals, o = {}) => vals.map((v, i) => ({ v, date: new Date(T0 - i * 2 * D).toISOString().slice(0, 10), oppAbbr: ['DAL', 'BOS', 'NYK', 'MIA'][i % 4], home: i % 2 === 1, min: 34 - (i % 3), ...o }));
const open = (B, w, o = {}) => B.page(w, '#/styleguide', { role: 'owner', ...o, before: async ctx => ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) });
const mount = (p, opts) => p.evaluate(o => { const el = document.createElement('div'); el.id = 'kbT'; el.style.cssText = 'position:fixed;inset:80px auto auto 10px;width:' + Math.min(640, innerWidth - 20) + 'px;z-index:9999;background:#111;padding:8px';
  document.getElementById('kbT')?.remove(); document.body.appendChild(el); el.innerHTML = flKit.bars(o); return el.innerHTML.length }, opts);
const hue = c => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, b] = m.map(x => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return -1;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360 };

(async () => {
  const B = await boot();
  const VALS = [31, 24, 0, 33, 22, 26.5, 35, 27, 30, 25, 26, 29, 21, 28];
  for (const w of [1440, 390]) {
    await t(`${w}: bars coloured by result, rounded, a 0 stub, the solid gold line with its pill`, async () => {
      const p = await open(B, w); await p.waitForTimeout(1500);
      await mount(p, { games: G(VALS), line: 26.5, side: 'over', stat: 'Points', size: 'full', w: Math.min(640, w - 40) });
      const r = await p.evaluate(() => {
        const s = document.querySelector('#kbT .kit-bars-svg'), bars = [...s.querySelectorAll('.bar')], ln = s.querySelector('.ln'), cs = getComputedStyle(ln);
        const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });   // any CSS colour (oklab too) to rgb
        const stop = k => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = getComputedStyle(s.querySelector(`.g-${k}.b`)).stopColor; cv.fillRect(0, 0, 1, 1); return `rgb(${[...cv.getImageData(0, 0, 1, 1).data].slice(0, 3)})` };
        return { n: bars.length, kinds: bars.map(b => b.classList[1]), round: bars.filter(b => !b.classList.contains('z')).every(b => /Q/.test(b.getAttribute('d'))),
          dash: cs.strokeDasharray, sw: parseFloat(cs.strokeWidth), line: cs.stroke, gold: getComputedStyle(document.documentElement).getPropertyValue('--k-line').trim(),
          pill: s.querySelector('.lnl')?.textContent, o: stop('o'), u: stop('u'), p: stop('p'), vals: [...s.querySelectorAll('.vl')].map(v => parseFloat(getComputedStyle(v).fontSize)),
          ax: [...s.querySelectorAll('.ax:not(.d)')].map(a => a.textContent), dates: [...s.querySelectorAll('.ax.d')].map(a => a.textContent),
          border: getComputedStyle(s).borderStyle, sw2: s.getBoundingClientRect().width, box: document.getElementById('kbT').getBoundingClientRect().width };
      });
      await p.context().close();
      assert.strictEqual(r.n, 10, 'full charts open on L10');
      assert.deepStrictEqual(r.kinds, ['u', 'o', 'o', 'o', 'p', 'u', 'o', 'z', 'u', 'o'], 'oldest left; hit, miss, push and the 0 stub');
      assert.ok(r.round, 'rounded tops');
      assert.ok(r.dash === 'none' || r.dash === '', 'the line is solid, not dotted: ' + r.dash);
      assert.strictEqual(r.sw, 1.5);
      assert.strictEqual(r.pill, '26.5', 'the value pill at the end of the line');
      const ho = hue(r.o), hu = hue(r.u);
      assert.ok(ho > 90 && ho < 190, 'hits are green: ' + r.o);
      assert.ok(hu < 30 || hu > 340, 'misses are red: ' + r.u);
      for (const c of [r.o, r.u, r.p]) { const h = hue(c); assert.ok(h < 0 || h < 250 || h > 330, 'no purple or pink: ' + c) }
      assert.ok(r.vals.length >= 9 && r.vals.every(f => f >= 12), 'a readable value on the bars: ' + r.vals);
      assert.ok(r.ax.every(a => /^(@|vs )[A-Z]{3}$/.test(a)) && r.ax.length >= 4, 'opponent under the bars: ' + r.ax);
      assert.ok(r.dates.every(d => /^\d{1,2}\/\d{1,2}$/.test(d)), 'and the date');
      assert.ok(r.border === 'none', 'no chart border');
      assert.ok(r.sw2 <= r.box + 1, 'fits its box');
    });
  }
  await t('L5 / L10 / L20 / Season switch, only windows that add games', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    await mount(p, { games: G(VALS), line: 26.5, size: 'full', w: 600 });
    const opts = await p.$$eval('#kbT .kit-bars-w', b => b.map(x => x.textContent));
    assert.deepStrictEqual(opts, ['L5', 'L10', 'L20'], '14 games: no Season button that repeats L20');
    await p.click('#kbT [data-kb-n="5"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval('#kbT .bar', b => b.length), 5);
    assert.strictEqual(await p.$eval('#kbT .kit-bars-w.on', b => b.getAttribute('aria-pressed')), 'true');
    await p.click('#kbT [data-kb-n="20"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval('#kbT .bar', b => b.length), 14);
    await mount(p, { games: G(VALS.slice(0, 8)), line: 26.5, size: 'full', w: 600 });
    assert.deepStrictEqual(await p.$$eval('#kbT .kit-bars-w', b => b.map(x => x.textContent)), ['L5', 'L10']);
    await p.context().close();
  });
  await t('the tooltip gives date, opponent, value, minutes and the result against the line', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    await mount(p, { games: G(VALS), line: 26.5, stat: 'Points', size: 'full', w: 600 });
    await p.hover('#kbT .hit[data-i="9"] .hb'); await p.waitForTimeout(250);
    const tip = await p.$eval('#kbT .kit-gl-tip', e => ({ hidden: e.hidden, text: e.textContent.replace(/\s+/g, ' ').trim() }));
    assert.ok(!tip.hidden, 'shows on hover');
    assert.match(tip.text, /12\/6/); assert.match(tip.text, /DAL/); assert.match(tip.text, /31/); assert.match(tip.text, /points/i); assert.match(tip.text, /34 min/); assert.match(tip.text, /Over/i);
    await p.focus('#kbT .kit-bars-svg'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150);
    assert.match(await p.$eval('#kbT .kit-gl-tip', e => e.textContent), /12\/4/, 'arrow keys read the games');
    await p.context().close();
  });
  await t('grow-in on load, none with reduced motion or when redrawn still', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    await mount(p, { games: G(VALS), line: 26.5, size: 'full', w: 600 });
    assert.strictEqual(await p.$eval('#kbT .bar', b => getComputedStyle(b).animationName), 'kbGrow');
    assert.ok(Math.abs(await p.$eval('#kbT .bar', b => parseFloat(getComputedStyle(b).animationDuration)) - .3) < .01, '300 ms');
    await mount(p, { games: G(VALS), line: 26.5, size: 'full', w: 600, still: true });
    assert.strictEqual(await p.$eval('#kbT .bar', b => getComputedStyle(b).animationName), 'none');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await mount(p, { games: G(VALS), line: 26.5, size: 'full', w: 600 });
    assert.strictEqual(await p.$eval('#kbT .bar', b => getComputedStyle(b).animationName), 'none');
    await p.context().close();
  });
  await t('under 5 games there is no chart, and it says so', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    await mount(p, { games: G([20, 22, 25]), line: 21.5, size: 'full' });
    assert.strictEqual(await p.$('#kbT svg'), null);
    assert.match(await p.$eval('#kbT', e => e.textContent), /Only 3 games on record so far\. The chart shows from 5 games\./);
    await mount(p, { games: G([20, 22]), line: 21.5 });
    assert.match(await p.$eval('#kbT', e => e.textContent), /^2 games so far$/);
    await p.context().close();
  });
  await t('spark and chart draw with the same component', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1500);
    const r = await p.evaluate(g => ({ s: flKit.spark({ games: g, line: 26.5 }), c: flKit.chart({ games: g, line: 26.5 }) }), G(VALS));
    assert.match(r.s, /kit-bars-svg is-card/); assert.match(r.c, /kit-bars-svg is-full/); assert.match(r.c, /kit-bars-win/);
    await p.context().close();
  });
  done(B);
})();
