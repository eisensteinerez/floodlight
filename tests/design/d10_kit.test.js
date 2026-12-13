// The shared component library (kit v3): every piece other threads compose from, checked in the browser.
// Faces fall back to a monogram; sparklines, streaks and the market bar refuse to draw what they cannot back; the
// confidence pill and the market bar read as sentences; the data table sorts from its head with aria-sort and draws
// only the rows on screen past 150; tab bars scroll instead of clipping; the slow state arrives after 8 seconds;
// the styleguide shows it all with no page wider than a 390 px phone.
// Run: node tests/design/d10_kit.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const open = (B, w) => B.page(w, '#/styleguide', { role: 'admin', before: async ctx => ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')) });

(async () => {
  const B = await boot();
  const p = await open(B, 1280); await p.waitForSelector('#sg-v3', { timeout: 10000 });

  await t('the styleguide shows the shared pieces: faces, streaks, confidence, market, table, filter bar, tabs', async () => {
    const ids = await p.$$eval('.sg-sec h2', hs => hs.map(h => h.id));
    for (const s of ['v3', 'mvm', 'dt', 'fbar', 'states']) assert.ok(ids.includes('sg-' + s), 'missing ' + s);
    assert.ok(await p.$('#sgDt table.kit-dt tbody tr[data-dt-row]'), 'the sample table has no rows');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('a face is a monogram underneath; a picture that fails to load leaves the monogram, never a broken image', async () => {
    const r = await p.evaluate(async () => {
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;top:80px;left:10px;z-index:99'; document.body.append(box);
      box.innerHTML = flKit.face({ name: 'Sample Guard', src: '/no-such-headshot.png', size: 40 }) + flKit.face({ name: 'Boston', kind: 'team' });
      await new Promise(r => setTimeout(r, 800));
      const [a, b] = box.querySelectorAll('.kit-face'), out = { mono: a.dataset.mono, one: b.dataset.mono, img: !!a.querySelector('img'), hidden: a.getAttribute('aria-hidden') };
      box.remove(); return out;
    });
    assert.strictEqual(r.mono, 'SG'); assert.strictEqual(r.one, 'BO'); assert.ok(!r.img, 'the broken picture should be removed'); assert.strictEqual(r.hidden, 'true');
  });

  await t('the sparkline says how few games under 5, the streak needs 3; a push ends a streak; under flips the sides', async () => {
    const s = await p.evaluate(() => { const G = vs => vs.map(v => ({ v })); return {
      short: flKit.spark({ games: G([30, 20]), line: 24.5 }), spark: flKit.spark({ games: G([30, 20, 26, 28, 10]), line: 24.5 }),
      two: flKit.streak({ games: G([30, 28, 10]), line: 24.5 }), four: flKit.streak({ games: G([30, 28, 26, 25, 10]), line: 24.5 }),
      miss: flKit.streak({ games: G([20, 22, 21, 30]), line: 24.5 }), under: flKit.streak({ games: G([20, 22, 21, 30]), line: 24.5, side: 'under' }),
      push: flKit.streakOf({ games: G([30, 24.5, 30, 30]), line: 24.5 }), hi: flKit.spark({ games: G([30, 28, 26, 20, 27]), line: 24.5, hi: 3, values: true }) } });
    assert.match(s.short, /kit-bars-few is-card">2 games so far</); assert.doesNotMatch(s.short, /<svg/); assert.match(s.spark, /aria-label="Last 5 games: over 24.5 in 3 of 5"/);
    assert.strictEqual(s.two, ''); assert.match(s.four, />4 straight over</); assert.match(s.miss, />Missed 3 straight</); assert.match(s.under, />3 straight under</);
    assert.deepStrictEqual(s.push, { n: 1, hit: true });
    assert.strictEqual((s.hi.match(/ dim"/g) || []).length, 2, 'all but the newest 3 games dim'); assert.match(s.hi, /Oldest first: 27, 20, 26, 28, 30"/);
  });

  await t('confidence and Floodlight-vs-market read as sentences; no market price means no gap', async () => {
    const r = await p.evaluate(() => ({ c: flKit.conf({ p: .62, grade: 'A' }), none: flKit.conf({}), m: flKit.mvm({ ours: .62, market: .55 }), n: flKit.mvm({ ours: .58 }), z: flKit.mvm({}) }));
    assert.match(r.c, /aria-label="Model estimate 62%, evidence A \(strong\)"/);   // R2: a prop chance is the Model estimate (docs/definitions.md) assert.strictEqual(r.none, '');
    assert.match(r.m, /market 55%, gap \+7\.0 points/); assert.match(r.n, /No market price, so no gap/); assert.doesNotMatch(r.n, /kit-mvm-gap/); assert.strictEqual(r.z, '');
  });

  await t('the data table sorts from its head, says so with aria-sort, and keeps focus on the button', async () => {
    const th = p.locator('#sgDt thead th[aria-sort]'); assert.match(await th.innerText(), /Confidence/i); assert.strictEqual(await th.getAttribute('aria-sort'), 'descending');
    const first = () => p.$eval('#sgDt tbody tr th', e => e.textContent.trim());
    assert.match(await first(), /Sample guard/);
    await p.click('#sgDt [data-dt-sort="ln"]');
    assert.strictEqual(await p.getAttribute('#sgDt th:has([data-dt-sort="ln"])', 'aria-sort'), 'descending'); assert.match(await first(), /Sample wing/);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset.dtSort), 'ln');
    await p.keyboard.press('Enter'); assert.strictEqual(await p.getAttribute('#sgDt th:has([data-dt-sort="ln"])', 'aria-sort'), 'ascending'); assert.match(await first(), /Sample forward/);
    const cs = await p.$eval('#sgDt tbody th', e => { const s = getComputedStyle(e); return { pos: s.position, tt: s.textTransform } });
    assert.strictEqual(cs.pos, 'static', 'a row header must not stick like a column heading'); assert.strictEqual(cs.tt, 'none');
  });

  await t('past 150 rows the table draws only what is on screen, and sorting still covers every row', async () => {
    const r = await p.evaluate(() => {
      const el = document.createElement('div'); document.querySelector('#sgRoot').append(el);
      const rows = Array.from({ length: 2000 }, (_, i) => ({ i, v: (i * 7919) % 2000 }));
      const T = flKit.table(el, { caption: 'Many', rows, rowKey: r => r.i, cols: [{ key: 'i', label: 'Row', sort: r => r.i }, { key: 'v', label: 'Value', num: true, sort: r => r.v }] });
      const drawn = el.querySelectorAll('tbody tr[data-dt-row]').length, pad = el.querySelectorAll('.kit-dt-pad').length, count = el.querySelector('table').getAttribute('aria-rowcount');
      T.sortBy('v', 'asc'); const top = T.rows()[0].v, all = T.rows().length; T.set([]); const empty = !!el.querySelector('.kit-state'); T.destroy(); el.remove();
      return { drawn, pad, count, top, all, empty };
    });
    assert.ok(r.drawn > 0 && r.drawn < 120, `drew ${r.drawn} of 2000 rows`); assert.ok(r.pad >= 1); assert.strictEqual(r.count, '2001');
    assert.strictEqual(r.top, 0); assert.strictEqual(r.all, 2000); assert.ok(r.empty, 'no rows should show the empty state');
  });

  await t('the slow state replaces a skeleton after 8 seconds, with Try again that calls back', async () => {
    const r = await p.evaluate(() => new Promise(res => {
      const el = document.createElement('div'); document.body.append(el); let tried = 0;
      flKit.wait(el, { kind: 'line', n: 2, slowAfter: 200, retry: () => tried++ });
      const sk = !!el.querySelector('.kit-skel') && el.getAttribute('aria-busy') === 'true';
      setTimeout(() => { const slow = el.querySelector('.kit-state.is-slow'); el.querySelector('[data-kit-retry]')?.click(); res({ sk, slow: !!slow, busy: el.getAttribute('aria-busy'), tried }); el.remove() }, 300);
    }));
    assert.ok(r.sk); assert.ok(r.slow); assert.strictEqual(r.busy, 'false'); assert.strictEqual(r.tried, 1);
    const d = await p.evaluate(() => { const el = document.createElement('div'); const done = flKit.wait(el, {}); done(); return el.getAttribute('aria-busy') });
    assert.strictEqual(d, 'false');
    assert.match(await p.evaluate(() => flKit.wait.toString()), /8000|8e3/, "the default should be 8 seconds");
  });

  await t('an empty state can carry its own picture and a link as its action', async () => {
    const h = await p.evaluate(() => flKit.state({ kind: 'empty', icon: 'calendar', title: 'No games today', body: 'The next games are on Friday.', action: { label: 'See Friday', href: '#/basketball?d=fri' } }));
    assert.match(h, /<rect x="4" y="5.5"/); assert.match(h, /<a class="bt sm" href="#\/basketball\?d=fri">See Friday<\/a>/); assert.doesNotMatch(h, /role="status"/);
  });
  await p.context().close();

  await t('390: tabs scroll with a fade instead of clipping, and nothing on the styleguide is wider than the phone', async () => {
    const q = await open(B, 390); await q.waitForSelector('#sg-v3', { timeout: 10000 }); await q.waitForTimeout(400);
    const r = await q.evaluate(() => { const t = document.querySelector('#sgRoot .kit-tabs'); const s = getComputedStyle(t);
      return { doc: document.documentElement.scrollWidth, w: innerWidth, ov: s.overflowX, more: t.scrollWidth > t.clientWidth, r: t.classList.contains('more-r'), sec: Math.round(document.querySelector('section[aria-labelledby="sg-v3"]').getBoundingClientRect().right) } });
    assert.ok(r.doc <= r.w, `page ${r.doc} > ${r.w}`); assert.ok(r.sec <= r.w, `section ends at ${r.sec}`);
    assert.strictEqual(r.ov, 'auto'); assert.ok(r.more, 'the sample tabs should overflow at 390'); assert.ok(r.r, 'no fade on the right');
    assert.deepStrictEqual(q.errors, []); await q.context().close();
  });
  await done(B);
})();
