// 2:25 review, item 3: Pick history says how sure its figures are. Under 100 graded picks the card says
// "Limited sample", the calibration gap carries its likely range (Wilson 95%), the tables add a "Likely range"
// column, and under 25 picks no gap or diagram is drawn at all. Run: node tests/ui_dec8/r5_record_limited.test.js [--shots]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots'), DIR = path.join(ROOT, 'docs', 'releases', 'next');
const shot = async (p, name, sel) => { if (!SHOTS) return; fs.mkdirSync(DIR, { recursive: true }); const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(DIR, name + '.png') }) };
const JSONR = body => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
const NOW = Math.round(Date.now() / 1000), H = 3600;
function fx(n, won) {
  const props = [];
  for (let i = 0; i < n; i++) { const t = NOW - 2 * 86400 - i * H, ours = [.64, .72, .76, .84][i % 4];
    props.push({ key: `p${i}`, sport: 'nhl', player: `P${i}`, team: 'A', opp: 'B', k: 'pts', label: 'Points', line: 1.5, side: 'over', start: t, ours, market: .55, edge: 10, books: ['prizepicks'],
      result: i < won ? 'won' : 'lost', state: i < won ? 'won' : 'lost', made: t - 3 * H, first: { at: t - 3 * H, ours, market: .55 }, by: 'server' }) }
  return props;
}
(async () => {
  const B = await boot();
  const page = (w, props, sel = '#hsBody .kit-cal') => B.page(w, '', { role: 'admin', before: async ctx => {
    await ctx.route('**/api/record?*', JSONR({ entries: [], upcoming: [] })); await ctx.route('**/api/props/record?*', JSONR({ entries: props }));
    await ctx.route('**/api/grading/status*', JSONR({ matches: {}, props: {} })) } }).then(async p => {
    await p.evaluate(() => window.flPages.show('history')); await p.waitForSelector('#hsBody [data-hsmore]', { timeout: 15000 }); await p.evaluate(() => { document.querySelector('#hsBody [data-hsmore]').open = true }); await p.waitForSelector('[data-two="prop"]', { timeout: 15000 }); await p.click('[data-hsdays="0"]'); await p.waitForTimeout(300); return p });
  for (const w of [1440, 390]) await t(`${w}px 75 picks: limited-sample note, gap with its likely range, range column`, async () => {
    const p = await page(w, fx(75, 43));
    const card = await p.locator('[data-two="prop"]').innerText();
    // "Limited sample" is said once, at the top of the page, not again on each card (supervisor review, Dec 9)
    assert.doesNotMatch(card, /Limited sample/); assert.strictEqual((await p.locator('#hsBody').innerText()).match(/Limited sample/g).length, 1); assert.match(card, /likely [−+]?\d+ to [−+]?\d+ pts/);
    const cal = await p.locator('#hsBody .kit-cal').innerText();
    assert.match(cal, /75 picks; likely −\d+ to −\d+ pts/, 'the whole range sits below zero: too confident');
    assert.match(await p.locator('#hsBody').innerText(), /Limited sample[\s\S]*Figures can swing a lot until 100/);
    const heads = await p.$$eval('#hsBody table th', ths => ths.map(t => t.textContent.trim()));
    assert.ok(heads.filter(h => h === 'Likely range').length >= 1, 'a Likely range column');
    const cells = await p.$$eval('#hsBody table td', tds => tds.map(t => t.textContent.trim()).filter(s => /^\d+–\d+%/.test(s)));
    assert.ok(cells.length >= 1, 'ranges are printed as low–high%');
    for (const c of cells) { const [lo, hi] = c.match(/\d+/g).map(Number); assert.ok(lo <= hi && hi <= 100, c) }
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepStrictEqual(p.errors, []);
    await shot(p, `r5-record-limited-${w}-after`, '#hs-cal-h >> xpath=ancestor::section[1]');
    await p.context().close();
  });
  await t('20 picks: early results, no gap tiles or diagram, ranges withheld', async () => {
    const p = await page(1440, fx(20, 11));
    assert.match(await p.locator('#hsBody').innerText(), /Early results/);
    assert.strictEqual(await p.locator('#hsBody .kit-cal').count(), 0); assert.strictEqual(await p.locator('#hsBody .kit-rel').count(), 0);
    const cells = await p.$$eval('#hsBody table td', tds => tds.map(t => t.textContent.trim()).filter(s => /^\d+–\d+%/.test(s)));
    assert.deepStrictEqual(cells, []); assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await t('150 picks: no limited note on the card', async () => {
    const p = await page(1440, fx(150, 86));
    assert.doesNotMatch(await p.locator('[data-two="prop"]').innerText(), /Limited sample|Early results/);
    await p.context().close();
  });
  await done(B);
})();
