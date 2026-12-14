// Scoreboards on Stadium Gold (live review of v1.81): "#/" is Home with Top plays on it, whatever sport was open last;
// the chips under a game card are 12px or more in the second ink; one-game leagues sit side by side on a wide screen;
// on a phone the pill rows scroll, fade at the edge, and the last pill ends clear of the fade.
// Run: node tests/design/d20_scoreboard.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const { noonTz } = require('../ui_stub');   // the stand-in NHL game began an hour ago: in a midday zone it is on today's board at any hour

(async () => {
  const B = await boot();

  await t('"#/" opens Home with Top plays, on a cold load with Hockey or Soccer remembered and from a link inside the app', async () => {
    for (const sport of ['hockey', 'soccer']) {
      const p = await B.page(1440, '#/', { sport });
      await p.waitForSelector('.hm-today', { timeout: 8000 });
      const r = await p.evaluate(() => ({ hub: document.documentElement.classList.contains('hub-on'), hash: location.hash, h2: document.getElementById('hmPlH')?.textContent, first: document.querySelector('#hubSec > section, .hm-today') === document.querySelector('.hm-today') }));
      assert.ok(r.hub, sport + ': Home is on screen'); assert.equal(r.hash, ''); assert.match(r.h2, /^Top plays (today|tonight)$/);
      // from the sport's scoreboard, a "#/" link comes back to Home
      await p.evaluate(() => { location.hash = '#/hockey' }); await p.waitForFunction(() => !document.documentElement.classList.contains('hub-on'), null, { timeout: 5000 });
      await p.evaluate(() => { location.hash = '#/' }); await p.waitForFunction(() => document.documentElement.classList.contains('hub-on') && !!document.querySelector('.hm-today'), null, { timeout: 5000 });
      assert.deepEqual(p.errors, []);
      await p.context().close();
    }
  });

  await t('the chips under a game card are at least 12px, in the second ink, the favourite in the first', async () => {
    const p = await B.page(1440, '#/hockey', { sport: 'hockey', tz: noonTz() }); await p.waitForSelector('.gc');
    const r = await p.evaluate(() => { const b = document.querySelector('.gc .gc-b'), x = document.createElement('span'); x.className = 'gc-x';
      x.innerHTML = '<div class="oddrow" aria-hidden="true"><span class="fav">BOS 54%</span><span>NYR 46%</span><span>O/U 5.5</span></div>'; b.appendChild(x);   // the row hockey.js writes when a game has a line; the stand-in feed has none
      const cs = e => getComputedStyle(e), [fav, other] = x.querySelectorAll('span span'), probe = v => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.appendChild(d); const c = cs(d).color; d.remove(); return c };
      return { size: parseFloat(cs(other).fontSize), color: cs(other).color, fav: cs(fav).color, text: probe('--text'), text2: probe('--text-2'), muted: probe('--muted') } });
    assert.ok(r.size >= 12, 'size ' + r.size); assert.equal(r.color, r.text2); assert.notEqual(r.color, r.muted); assert.equal(r.fav, r.text);
    await p.context().close();
  });

  await t('wide: leagues with one game share a row on the cards’ own columns; a league with several keeps the full width', async () => {
    const p = await B.page(1440, '#/hockey', { sport: 'hockey', tz: noonTz() }); await p.waitForSelector('.group .gc');
    const r = await p.evaluate(() => { const g = document.querySelector('.group'), sec = g.parentElement, box = e => e.getBoundingClientRect();
      const a = g.cloneNode(true), b = g.cloneNode(true), many = g.cloneNode(true); many.querySelector('.cards').append(many.querySelector('.gc').cloneNode(true), many.querySelector('.gc').cloneNode(true));
      g.after(a, b, many);   // layout only: three one-game leagues, then one with three games
      const [x, y, z, m] = [g, a, b, many].map(box);
      return { sameRow: x.top === y.top && y.top === z.top, lefts: [x.left, y.left, z.left].map(Math.round), w: [x.width, y.width, z.width].map(Math.round), secW: Math.round(box(sec).width), manyW: Math.round(m.width), manyBelow: m.top > x.bottom - 1,
        cardW: [...many.querySelectorAll('.gc')].map(c => Math.round(box(c).width)), dateW: Math.round(box(sec.querySelector('.datebar')).width) } });
    assert.ok(r.sameRow, 'one-game leagues sit side by side'); assert.ok(r.lefts[0] < r.lefts[1] && r.lefts[1] < r.lefts[2]);
    assert.equal(r.manyW, r.secW); assert.ok(r.manyBelow); assert.equal(r.dateW, r.secW, 'everything else keeps the full width');
    assert.ok(Math.abs(r.w[0] - r.cardW[0]) <= 1, `a one-game league is as wide as a card: ${r.w[0]} v ${r.cardW[0]}`);
    await p.context().close();
  });

  await t('400px: sport pills and filter chips scroll, fade where more is hidden, and the last one ends clear of the fade, uncut', async () => {
    const p = await B.page(400, '#/soccer', { sport: 'soccer' }); await p.waitForTimeout(1500);
    const rows = await p.evaluate(async () => { const out = [];
      for (const e of document.querySelectorAll('.tb-sports,.quick,.chips')) { if (!e.offsetWidth || e.scrollWidth <= e.clientWidth + 2) continue;
        const start = { ovx: getComputedStyle(e).overflowX, fadeR: e.classList.contains('more-r') };
        e.scrollLeft = 99999; await new Promise(r => setTimeout(r, 700));   // once: the row must stay where the reader left it (it used to be pulled back to the chosen pill)
        const last = [...e.children].filter(c => c.offsetWidth).pop(), lr = last.getBoundingClientRect(), er = e.getBoundingClientRect();
        out.push({ cls: e.className.split(' ')[0], ...start, fadeREnd: e.classList.contains('more-r'), gap: Math.round(er.right - lr.right), held: e.scrollLeft > 20, cut: last.scrollWidth > last.clientWidth + 1 }) }
      return out });
    assert.ok(rows.length >= 2, 'rows that overflow: ' + JSON.stringify(rows));
    for (const r of rows) { assert.equal(r.ovx, 'auto', r.cls); assert.ok(r.fadeR, r.cls + ' fades on the right at the start'); assert.ok(!r.fadeREnd, r.cls + ' has no right fade at the end');
      assert.ok(r.held, r.cls + ' stays scrolled'); assert.ok(r.gap >= 24, `${r.cls}: room after the last pill, ${r.gap}px`); assert.ok(!r.cut, r.cls + ': the last pill is whole') }
    await p.context().close();
  });

  await done(B);
})();
