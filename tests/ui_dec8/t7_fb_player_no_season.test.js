// Live review of v1.110, item 2: #/player/nfl/tommy-devito-4240391 logged a console error. His career table ends at
// 2025 and he has no 2026 regular-season stats, but the page asked ESPN for 2026 anyway (career tables can lag), and
// ESPN answers a season with no stats with HTTP 404, which the browser logs as an error. Now the current season is
// asked only when ESPN's own summary of the player names it.
// Run: node tests/ui_dec8/t7_fb_player_no_season.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const ID = '4240391', ADDR = `#/player/nfl/tommy-devito-${ID}`;
const NOW = new Date(), CUR = NOW.getMonth() < 6 ? NOW.getFullYear() - 1 : NOW.getFullYear();
const J = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const bio = summaryYear => ({ athlete: { id: ID, displayName: 'Tommy DeVito', position: { abbreviation: 'QB', displayName: 'Quarterback' }, status: { name: 'Active' },
  team: { id: '19', displayName: 'New York Giants', color: '0B2265' }, displayJersey: '#15',
  ...(summaryYear ? { statsSummary: { displayName: `${summaryYear} Regular Season`, statistics: [{ displayName: 'Passing Yards', shortDisplayName: 'YDS', displayValue: '120' }] } } : {}) } });
const career = { categories: [{ name: 'passing', statistics: [2023, 2024, CUR - 1].map(y => ({ season: { year: y }, stats: ['1'] })) }] };
const core = { splits: { categories: [{ name: 'general', displayName: 'General', stats: [{ name: 'gamesPlayed', displayName: 'Games Played', value: 3, displayValue: '3' }] },
  { name: 'passing', displayName: 'Passing', stats: [{ name: 'passingYards', displayName: 'Passing Yards', value: 400, displayValue: '400' }] }] } };
const before = (asked, summaryYear) => async ctx => {
  await ctx.route(/site\.web\.api\.espn\.com\/apis\/common\/v3\/sports\/football\/nfl\/athletes\/4240391(\/[a-z]+)?(\?.*)?$/, r => {
    const u = r.request().url();
    if (/\/overview/.test(u)) return J(r, {});
    if (/\/stats(\?|$)/.test(u)) return J(r, career);
    if (/\/gamelog/.test(u)) return J(r, { events: {}, seasonTypes: [] });
    return J(r, bio(summaryYear)) });
  await ctx.route(/sports\.core\.api\.espn\.com\/v2\/sports\/football\/leagues\/nfl\/seasons\/(\d+)\/types\/2\/athletes\/4240391\/statistics/, r => {
    const y = +/seasons\/(\d+)/.exec(r.request().url())[1]; asked.push(y);
    return y === CUR && summaryYear !== CUR ? J(r, { error: { code: 404, message: 'no stats' } }, 404) : J(r, core) });
};
const open = async (B, w, summaryYear) => {
  const asked = [], bad = [];
  const p = await B.page(w, ADDR, { sport: 'football', before: before(asked, summaryYear) });
  p.on('console', m => { if (m.type() === 'error') bad.push(m.text()) });
  await p.waitForFunction(() => (window.S?.stack || []).some(v => v.type === 'fbplayer' && v.ss && Object.values(v.ss).some(s => !s.loading)), null, { timeout: 15000 });
  await p.waitForTimeout(800);
  return { p, asked, bad };
};
(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: a player with no stats this season: no ask for it, no console error, last season shown`, async () => {
      const { p, asked, bad } = await open(B, w, CUR - 1);
      assert.ok(!asked.includes(CUR), `asked ESPN for ${CUR}: ${asked}`);
      assert.deepStrictEqual(asked, [CUR - 1]);
      assert.deepStrictEqual(bad.filter(x => /404/.test(x)), []);
      assert.strictEqual(await p.evaluate(() => S.stack.at(-1).season), CUR - 1);
      assert.deepStrictEqual(p.errors, []);
      const sc = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(sc <= 0, `overflow ${sc}px`); await p.context().close();
    });
  }
  await t('a player whose summary names this season still gets it, even before the career table has it', async () => {
    const { p, asked } = await open(B, 1280, CUR);
    assert.strictEqual(asked[0], CUR);
    assert.strictEqual(await p.evaluate(() => S.stack.at(-1).season), CUR);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await done(B);
})();
