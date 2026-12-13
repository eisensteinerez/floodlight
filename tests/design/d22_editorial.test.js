// Erez, Dec 11, updated for the Dec 12 redesign (Stadium Gold): the shared system. The palette (#080A0F page, #10141D panels,
// #151B27 raised, #F5F6F8 text, gold #EBC66D), flat 14 px panels, calm product page titles, quiet chosen chips, no count-ups and no chart entrance, and the chart primitives in the kit:
// the compact ten-outcome preview (flKit.outcomes), the aligned dot plot for splits (flKit.dotplot), the step chart for
// line movement (flKit.step) and the distribution (flKit.dist). Each is checked for honest counting (Under counts the
// games below the line as hits, a push is neither), for drawing nothing it did not observe, and for keyboard, hover
// and tap. Checked at 1440 and 390.
// Run: node tests/design/d22_editorial.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');

const D = 864e5, T0 = Date.UTC(2026, 11, 9);
const G = vals => vals.map((v, i) => ({ v, oppAbbr: ['BOS', 'MIA', 'DEN', 'PHX'][i % 4], home: i % 2 === 0, date: new Date(T0 - i * 2 * D).toISOString(), min: 30 + (i % 5) }));
const open = (B, w, o = {}) => B.page(w, '#/styleguide', { role: 'owner', ...o, before: async ctx => ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) });
const mount = (p, html) => p.evaluate(h => { document.getElementById('edT')?.remove(); const el = document.createElement('div'); el.id = 'edT';
  el.style.cssText = 'position:fixed;inset:80px auto auto 16px;width:' + Math.min(720, innerWidth - 32) + 'px;z-index:9999;background:var(--bg);padding:12px;box-sizing:border-box';
  document.body.appendChild(el); el.innerHTML = h; return el.innerHTML.length }, html);

(async () => {
  const B = await boot();
  // newest first, as the game logs are: 5 2 4 3 6 1 4 5 3 7 (oldest last)
  const VALS = [5, 2, 4, 3, 6, 1, 4, 5, 3, 7, 2, 4];

  await t('tokens: the Stadium Gold palette, flat panels, tabular figures', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const cs = getComputedStyle(document.documentElement), v = k => cs.getPropertyValue(k).trim().toUpperCase();
      return { bg: v('--bg'), surface: v('--surface'), raised: v('--surface-2'), text: v('--text'), text2: v('--text-2'), accent: v('--accent'), card: v('--radius-card'),
        body: getComputedStyle(document.documentElement).backgroundColor, num: getComputedStyle(document.body).fontVariantNumeric, shadow: v('--shadow-card') } });
    assert.deepStrictEqual([r.bg, r.surface, r.raised, r.text, r.text2, r.accent], ['#080A0F', '#10141D', '#151B27', '#F5F6F8', '#A8B1C2', '#EBC66D']);
    assert.strictEqual(r.card, '14PX'); assert.strictEqual(r.shadow, 'NONE');
    // v3 (Dec 13): the Stadium Gold app background #080A0F (was the Dec 12 #070B18)
    assert.match(r.body, /rgb\(8, 10, 15\)/); assert.match(r.num, /tabular-nums/);
    await p.context().close();
  });

  // v3 (Dec 13): titles are 700 (brief Part 5: main page heading 28-34 px, weight 700), 28-32 px on desktop (the 28 px
  // floor from batch 1), 24 px on phones; a chosen chip is the lighter --fl-sel fill: not gold and not the resting control
  for (const [w, lo, hi] of [[1440, 28, 32], [390, 24, 24]]) {
    await t(`${w}: the v3 system: a calm 700 page title, lighter chosen chips, no photo backdrop, mono scores`, async () => {
      const p = await B.page(w, '#/live', { role: 'member', before: async ctx => ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) });
      await p.waitForSelector('.pg-title', { timeout: 8000 }); await p.waitForTimeout(800);
      const r = await p.evaluate(() => { const h = getComputedStyle(document.querySelector('.pg-title')), on = document.querySelector('.cx[aria-pressed="true"], .seg button[aria-pressed="true"], .seg button.on, .seg button[aria-checked="true"]');
        const sc = document.querySelector('.mx-sc'), bd = getComputedStyle(document.body, '::before');
        return { size: parseFloat(h.fontSize), weight: +h.fontWeight, style: h.fontStyle, upper: h.textTransform, clip: h.webkitBackgroundClip || h.backgroundClip,
          onBg: on ? getComputedStyle(on).backgroundColor : null, offBg: (() => { const off = on && [...on.parentElement.children].find(x => x !== on && x.matches('.cx,button')); return off ? getComputedStyle(off.matches('.seg button') ? off.parentElement : off).backgroundColor : null })(),
          back: bd.backgroundImage, scFont: sc ? getComputedStyle(sc).fontFamily : 'Geist Mono' } });
      await p.context().close();
      assert.ok(r.size >= lo && r.size <= hi, 'page title size ' + r.size); assert.strictEqual(r.weight, 700); assert.strictEqual(r.style, 'normal'); assert.strictEqual(r.upper, 'none');
      assert.notStrictEqual(r.clip, 'text', 'no metal gradient text');
      assert.ok(r.onBg && r.onBg !== 'rgb(235, 198, 109)', 'a chosen chip or segment is a lighter fill, not gold: ' + r.onBg);
      assert.ok(!r.offBg || r.offBg !== r.onBg, `the chosen one stands apart from the resting ones (${r.onBg} vs ${r.offBg})`);
      assert.ok(!/url\(/.test(r.back), 'no photo behind the heading'); assert.match(r.scFont, /Geist Mono/, 'scores in tabular mono');
    });
  }

  await t('outcomes: "7/10 over 3.5"; an Under counts the games below the line as hits; a push is neither; no side is neutral', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(800);
    const r = await p.evaluate(V => {
      const G = vals => vals.map((v, i) => ({ v, oppAbbr: 'BOS', date: Date.UTC(2026, 11, 9) - i * 2 * 864e5 }));
      const read = html => { const d = document.createElement('div'); d.innerHTML = html; return { label: d.querySelector('.kit-oc-l')?.textContent, marks: [...d.querySelectorAll('.kit-oc-m')].map(m => m.className.replace('kit-oc-m ', '')), alt: d.querySelector('.kit-oc-r')?.getAttribute('aria-label') } };
      return { over: read(flKit.outcomes({ games: G(V), line: 3.5, side: 'over', stat: 'Assists' })), under: read(flKit.outcomes({ games: G(V), line: 4, side: 'under', stat: 'Assists' })),
        none: read(flKit.outcomes({ games: G(V), line: 3.5, stat: 'Assists' })), empty: flKit.outcomes({ games: [] }), short: read(flKit.outcomes({ games: G([4, 2, 6]), line: 3.5, side: 'over' })) };
    }, VALS);
    // the last ten, oldest first: 7 3 5 4 1 6 3 4 2 5
    assert.strictEqual(r.over.marks.length, 10);
    assert.strictEqual(r.over.label, '6/10 over 3.5');
    assert.deepStrictEqual(r.over.marks, ['is-hit', 'is-miss', 'is-hit', 'is-hit', 'is-miss', 'is-hit', 'is-miss', 'is-hit', 'is-miss', 'is-hit']);
    assert.match(r.over.alt, /Over 3\.5 in 6 of 10\. Oldest first: 7 hit, 3 miss/);
    // under 4: below is the hit, the two 4s are pushes and leave the count
    assert.strictEqual(r.under.label, '4/8 under 4 · 2 pushes');
    assert.deepStrictEqual(r.under.marks, ['is-miss', 'is-hit', 'is-miss', 'is-push', 'is-hit', 'is-miss', 'is-hit', 'is-push', 'is-hit', 'is-miss']);
    assert.match(r.under.alt, /2 on the line/);
    assert.strictEqual(r.none.label, 'Last 10'); assert.ok(r.none.marks.every(m => m === 'is-none'));
    assert.match(r.empty, /No games yet/);
    assert.strictEqual(r.short.marks.length, 3, 'fewer games than ten: only the marks it has'); assert.strictEqual(r.short.label, '2/3 over 3.5');
    await p.context().close();
  });

  for (const w of [1440, 390]) {
    await t(`${w}: outcomes show each game on focus and the arrow keys, on hover and on tap; no axis, no line, no pill`, async () => {
      const p = await open(B, w, w === 390 ? { touch: true } : {}); await p.waitForTimeout(800);
      await p.evaluate(() => window.scrollTo(0, 0));
      await mount(p, `<p style="margin:60px 0 0">${await p.evaluate(V => flKit.outcomes({ games: V.map((v, i) => ({ v, oppAbbr: ['BOS', 'MIA', 'DEN', 'PHX'][i % 4], home: i % 2 === 0, date: Date.UTC(2026, 11, 9, 12) - i * 2 * 864e5, min: 30 + i })), line: 3.5, side: 'over', stat: 'Assists' }), VALS)}</p>`);
      const tip = () => p.$eval('#edT .kit-oc-tip', e => e.hidden ? null : e.textContent.replace(/\s+/g, ' ').trim());
      assert.strictEqual(await p.$$eval('#edT .kit-oc :is(svg,.lnl,.ax)', x => x.length), 0, 'a preview has no axis, line or pill');
      await p.focus('#edT .kit-oc-r');
      assert.match(await tip(), /Dec 9 · vs BOS/, 'focus shows the newest game'); assert.match(await tip(), /5 assists · 30 min/); assert.match(await tip(), /Over 3\.5 by 1\.5 · hit/);
      await p.keyboard.press('ArrowLeft'); assert.match(await tip(), /Dec 7 · @MIA/); assert.match(await tip(), /Under 3\.5 by 1\.5 · miss/);
      await p.keyboard.press('Home'); assert.match(await tip(), /Nov 21/, 'Home goes to the oldest of the ten');
      await p.keyboard.press('Escape'); assert.strictEqual(await tip(), null);
      const m = await (await p.$('#edT .kit-oc-m[data-i="9"]')).boundingBox();
      if (w === 390) { await p.touchscreen.tap(m.x + m.width / 2, m.y + m.height / 2); await p.waitForTimeout(100) } else { await p.mouse.move(m.x + m.width / 2, m.y + m.height / 2); await p.waitForTimeout(100) }
      assert.match(await tip(), /Dec 9/, (w === 390 ? 'a tap' : 'hover') + ' shows the game');
      const mk = await p.$eval('#edT .kit-oc-m', e => { const r = e.getBoundingClientRect(); return [r.width, r.height] });
      assert.ok(mk[0] <= 12 && mk[1] <= 32, 'small marks: ' + mk);
      await p.context().close();
    });
  }

  for (const w of [1440, 390]) {
    await t(`${w}: the dot plot puts every split on one 0 to 100% scale with the overall rate as a rule, the chosen row in gold`, async () => {
      const p = await open(B, w); await p.waitForTimeout(800);
      await mount(p, await p.evaluate(() => flKit.dotplot({ label: 'Hit rate by split', overall: .58, selected: 'away', select: true, rows: [
        { key: 'home', label: 'Home', rate: .64, hit: 9, dec: 14 }, { key: 'away', label: 'Away', rate: .5, hit: 7, dec: 14 },
        { key: 'rest', label: '2+ days rest', rate: .75, hit: 3, dec: 4 }, { key: 'b2b', label: 'Back to back', rate: null, hit: 0, dec: 0 }] })));
      const r = await p.evaluate(() => {
        const rows = [...document.querySelectorAll('#edT .kit-dp-r')], at = (el, t) => { const a = el.getBoundingClientRect(), b = t.getBoundingClientRect(); return (a.left + a.width / 2 - b.left) / b.width };
        return { n: rows.length, pos: rows.map(r => { const d = r.querySelector('.kit-dp-d'), t = r.querySelector('.kit-dp-t'); return d ? +at(d, t).toFixed(2) : null }),
          ref: rows.map(r => +at(r.querySelector('.kit-dp-ref'), r.querySelector('.kit-dp-t')).toFixed(2)),
          gold: getComputedStyle(rows[1].querySelector('.kit-dp-d')).backgroundColor, plain: getComputedStyle(rows[0].querySelector('.kit-dp-d')).backgroundColor,
          pressed: rows.map(r => r.querySelector('button').getAttribute('aria-pressed')), vals: rows.map(r => r.querySelector('.kit-dp-v').textContent.trim()),
          key: document.querySelector('#edT .kit-dp-k').textContent, say: rows[2].querySelector('button').getAttribute('aria-label'),
          track: rows[0].querySelector('.kit-dp-t').getBoundingClientRect().width, row: rows[0].getBoundingClientRect().width,
          scroll: document.getElementById('edT').scrollWidth <= document.getElementById('edT').clientWidth };
      });
      assert.strictEqual(r.n, 4);
      assert.deepStrictEqual(r.pos.slice(0, 3), [.64, .5, .75], 'each dot at its rate on the shared scale'); assert.strictEqual(r.pos[3], null, 'no dot for a split with no games');
      assert.ok(r.ref.every(x => x === .58), 'the overall rule at 58% in every row: ' + r.ref);
      assert.strictEqual(r.gold, 'rgb(235, 198, 109)'); assert.notStrictEqual(r.plain, r.gold);
      assert.deepStrictEqual(r.pressed, ['false', 'true', 'false', 'false']);
      assert.deepStrictEqual(r.vals, ['64% 9/14', '50% 7/14', '75% 3/4', 'No games']);
      assert.match(r.key, /All games 58%/); assert.match(r.key, /Fewer than 5 games/);
      assert.match(r.say, /2\+ days rest: 75%, 3 of 4, few games, above all games at 58%/);
      assert.ok(r.scroll, 'nothing spills sideways');
      if (w === 390) assert.ok(r.track > r.row * .9, `on a phone the scale takes the row's full width (${r.track} of ${r.row})`);
      await p.context().close();
    });
  }

  await t('step chart: only from two or more timestamped lines, drawn as steps, the current line named at the edge', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      const t0 = Date.UTC(2026, 11, 9), H = 36e5, html = flKit.step({ points: [{ t: t0 - 30 * H, v: 24.5 }, { t: t0 - 20 * H, v: 25.5 }, { t: t0 - 3 * H, v: 26.5 }], now: t0 });
      const d = document.createElement('div'); d.innerHTML = html;
      return { one: flKit.step({ points: [{ t: t0, v: 2 }] }), none: flKit.step({ points: [{ t: 'not a time', v: 2 }, { v: 3 }] }), path: d.querySelector('.st-ln').getAttribute('d'),
        now: d.querySelector('.st-now').textContent, dots: d.querySelectorAll('.st-pt').length, alt: d.querySelector('svg').getAttribute('aria-label') };
    });
    assert.strictEqual(r.one, '', 'one reading is not a movement'); assert.strictEqual(r.none, '', 'readings with no time are not drawn');
    assert.match(r.path, /^M[\d.]+,[\d.]+(H[\d.]+V[\d.]+)+H[\d.]+$/, 'only flat runs and vertical steps, never a slope between readings: ' + r.path);
    assert.strictEqual(r.now, 'Line 26.5'); assert.strictEqual(r.dots, 3, 'a dot for each reading, no more');
    assert.match(r.alt, /moved from 24\.5 to 26\.5 \(up 2\) over 3 readings/);
    await p.context().close();
  });

  for (const w of [1440, 390]) {
    await t(`${w}: distribution: one dot per game, every dot on its own side of the line, nothing under 8 games`, async () => {
      const p = await open(B, w); await p.waitForTimeout(800);
      const vals = [5, 2, 4, 3, 6, 1, 4, 5, 3, 7, 2, 4, 5, 6, 3, 4, 2, 5, 4, 6];
      await mount(p, await p.evaluate(v => flKit.dist({ values: v, line: 3.5, side: 'under', stat: 'Assists', w: 640 }), vals));
      await p.waitForTimeout(200);   // redrawn at the width it shows at
      const r = await p.evaluate(() => {
        const s = document.querySelector('#edT .kit-dist-svg'), ln = s.querySelector('.ln'), lx = +ln.getAttribute('x1'), dots = [...s.querySelectorAll('.ds-d')];
        const vb = s.viewBox.baseVal, box = s.getBoundingClientRect(), fs = parseFloat(getComputedStyle(s.querySelector('.ax')).fontSize) * box.width / vb.width;
        return { n: dots.length, hitLeft: dots.filter(d => d.classList.contains('is-hit')).every(d => +d.getAttribute('cx') < lx), missRight: dots.filter(d => d.classList.contains('is-miss')).every(d => +d.getAttribute('cx') > lx),
          hits: dots.filter(d => d.classList.contains('is-hit')).length, lab: s.querySelector('.lnt').textContent, fs, w: vb.width, shown: Math.round(box.width) };
      });
      assert.strictEqual(r.n, vals.length, 'one dot per game');
      assert.ok(r.hitLeft && r.missRight, 'on an Under the hits sit below the line, the misses above');
      assert.strictEqual(r.hits, vals.filter(v => v < 3.5).length);
      assert.strictEqual(r.lab, 'Line 3.5');
      assert.ok(Math.abs(r.w - r.shown) < 10, `drawn at the width it shows at (${r.w} for ${r.shown})`); assert.ok(r.fs >= 11.5, 'labels stay 12 px: ' + r.fs);
      assert.strictEqual(await p.evaluate(() => flKit.dist({ values: [1, 2, 3, 4, 5, 6, 7], line: 3.5 })), '', 'seven games are not a distribution');
      // whole-number lines: the pushes sit on the line
      const push = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = flKit.dist({ values: [1, 2, 3, 4, 4, 5, 6, 7], line: 4, side: 'over', w: 480 }); const lx = +d.querySelector('.ln').getAttribute('x1'); return [...d.querySelectorAll('.ds-d.is-push')].map(c => Math.abs(+c.getAttribute('cx') - lx) < .5) });
      assert.deepStrictEqual(push, [true, true]);
      await p.context().close();
    });
  }

  await t('no count-ups and no chart entrance: numbers are drawn at their value, bars stand where they are', async () => {
    const p = await open(B, 1440); await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      const a = document.createElement('b'); a.textContent = '62.5%'; a.dataset.kitCount = '62.5'; document.body.appendChild(a); flKit.countUp(document.body);
      const b = document.createElement('b'); b.textContent = '70%'; document.body.appendChild(b); window.flMotion?.count(b);
      const g = document.createElement('div'); g.innerHTML = flKit.bars({ games: [31, 24, 28, 33, 22, 27].map((v, i) => ({ v, date: '2026-12-0' + (i + 1) })), line: 26.5, size: 'full' }); document.body.appendChild(g);
      return { a: a.textContent, b: b.textContent, n: b.dataset.n ?? null, cu: b.classList.contains('fl-cu'), anim: [...g.querySelectorAll('.bar')].map(x => getComputedStyle(x).animationName) };
    });
    assert.strictEqual(r.a, '62.5%'); assert.strictEqual(r.b, '70%'); assert.strictEqual(r.n, null); assert.strictEqual(r.cu, false);
    assert.ok(r.anim.length && r.anim.every(x => x === 'none'), 'no grow-in: ' + r.anim);
    await p.context().close();
  });

  done(B);
})();
