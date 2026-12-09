// 12:50 review, item 4: the reliability diagram and the calibration gap on Pick history, from the design system
// (kit.js flKit.reliability and flKit.calGap), the same component in #/styleguide. Run: node tests/ui_dec8/r4_calibration.test.js [--shots]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT, openMore } = require('./harness');
const SHOTS = process.argv.includes('--shots'), DIR = path.join(ROOT, 'docs', 'releases', 'next');
const shot = async (p, name, sel) => { if (!SHOTS) return; fs.mkdirSync(DIR, { recursive: true }); const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(DIR, name + '.png') }) };
const JSONR = body => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
const NOW = Math.round(Date.now() / 1000), H = 3600;
// 75 props said 70% on average and won 43 (57%): outside the likely range, so "Too confident"
function fx(won = 43) {
  const props = [];
  for (let i = 0; i < 75; i++) { const t = NOW - 2 * 86400 - i * H, ours = [.64, .72, .76, .84][i % 4];
    props.push({ key: `p${i}`, sport: 'nhl', player: `P${i}`, team: 'A', opp: 'B', k: 'pts', label: 'Points', line: 1.5, side: 'over', start: t, ours, market: .55, edge: 10, books: ['prizepicks'],
      result: i < won ? 'won' : 'lost', state: i < won ? 'won' : 'lost', made: t - 3 * H, first: { at: t - 3 * H, ours, market: .55 }, by: 'server' }) }
  return props;
}
(async () => {
  const B = await boot();
  const page = (w, props) => B.page(w, '', { role: 'admin', before: async ctx => {
    await ctx.route('**/api/record?*', JSONR({ entries: [], upcoming: [] })); await ctx.route('**/api/props/record?*', JSONR({ entries: props }));
    await ctx.route('**/api/grading/status*', JSONR({ matches: {}, props: {} })) } }).then(async p => {
    await p.evaluate(() => window.flPages.show('history')); await openMore(p); await p.waitForSelector('#hsBody .kit-cal', { timeout: 15000 }); await p.click('[data-hsdays="0"]'); await p.waitForTimeout(300); return p });
  for (const w of [1440, 390]) await t(`${w}px Pick history: gap tiles, reliability diagram with gap stems, verdict computed`, async () => {
    const p = await page(w, fx());
    const cal = await p.evaluate(() => { const c = document.querySelector('#hsBody .kit-cal'); return { gap: c.dataset.gap, v: c.dataset.verdict, text: c.innerText } });
    const said = Math.round((.64 + .72 + .76 + .84) / 4 * 100);
    assert.strictEqual(cal.gap, String(57 - said)); assert.strictEqual(cal.v, 'over');
    assert.match(cal.text, /Calibration gap[\s\S]*−1\d pts[\s\S]*won 57% against the 7\d% we said, 75 picks/); assert.match(cal.text, /Average gap per range[\s\S]*\d+ pts/); assert.match(cal.text, /Too confident/);
    const dots = await p.$$eval('#hsBody .kit-rel .rel-dot', gs => gs.map(g => ({ few: g.classList.contains('few'), stem: !!g.querySelector('.rel-stem'), label: g.getAttribute('aria-label'), tab: g.tabIndex })));
    assert.ok(dots.length >= 3 && dots.every(d => d.tab === 0 && /gap of [−+]?\d+ points|too few/.test(d.label)));
    assert.ok(dots.some(d => d.stem), 'stems show the gap');
    assert.match(await p.locator('[data-two="prop"]').innerText(), /Calibration gap[\s\S]*too confident/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepStrictEqual(p.errors, []);
    await shot(p, `r4-calibration-${w}-after`, '#hs-cal-h >> xpath=ancestor::section[1]');
    await p.context().close();
  });
  await t('within the likely range the verdict says so and the card makes no claim', async () => {
    const p = await page(1440, fx(53));
    assert.strictEqual(await p.getAttribute('#hsBody .kit-cal', 'data-verdict'), 'ok');
    assert.match(await p.locator('[data-two="prop"]').innerText(), /within what chance allows/);
    await p.context().close();
  });
  await t('the styleguide shows the same component with sample data and a table', async () => {
    const p = await B.page(1440, '#/styleguide', { role: 'admin' }); await p.waitForSelector('#sg-calibration', { timeout: 15000 });
    const sec = p.locator('section[aria-labelledby="sg-calibration"]');
    assert.strictEqual(await sec.locator('.kit-rel .rel-dot').count(), 4); assert.strictEqual(await sec.locator('.kit-cal-t').count(), 3);
    assert.strictEqual(await sec.locator('details.kit-gl-tbl table th').first().textContent(), 'Range');
    await shot(p, 'r4-styleguide-calibration-1440-after', 'section[aria-labelledby="sg-calibration"]');
    await p.context().close();
  });
  await done(B);
})();
