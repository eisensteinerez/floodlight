// /api/record/stats (recordstats.py) agrees with Pick history: the same fixture gives the same graded counts, hits and
// misses, units and closing-line count by sport and by confidence label, and the same headline. Run: node tests/ui_dec8/r6_record_stats.test.js
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert'), { execFileSync } = require('child_process');
const { boot, t, done, ROOT, openMore } = require('./harness');
const JSONR = body => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
const NOW = Math.round(Date.now() / 1000), H = 3600;
// 133 graded: NHL and NBA props (priced at the market), NFL with 7 priced games, college football unpriced; two confidence words
function fx() {
  const said = [...Array(55).fill(.62), ...Array(52).fill(.72), ...Array(20).fill(.84), ...Array(6).fill(.93)];
  const plan = [['nhl', 22, 16, 'prop'], ['nba', 18, 13, 'prop'], ['nfl', 22, 15, 'match'], ['fbs', 22, 5, 'match']];
  const props = [], matches = []; let i = 0;
  for (const [sp, w, l, kind] of plan) for (let j = 0; j < w + l; j++, i++) {
    const won = j < w, ours = said[i % said.length], t = NOW - 2 * 86400 - i * 600, mk = .5 + (i % 9) / 100;
    if (kind === 'prop') props.push({ key: `p${i}`, sport: sp, player: `P${i}`, team: 'A', opp: 'B', k: i % 2 ? 'pts' : 'ast', label: i % 2 ? 'Points' : 'Assists', line: 1.5, side: 'over', start: t, ours,
      market: mk, edge: Math.round((ours - mk) * 100), conf: i % 3 ? 'High' : 'Low', books: ['prizepicks'], result: won ? 'won' : 'lost', state: won ? 'won' : 'lost', made: t - 3 * H,
      first: { at: t - 3 * H, ours, market: mk, line: 1.5, side: 'over', price: i % 4 ? null : -115 }, close: { line: 1.5, side: 'over', market: mk + (i % 5 - 2) / 100 },
      clv: i % 5 === 2 ? { beat: null } : { beat: i % 5 > 2 }, by: 'server' });
    else { const priced = sp === 'nfl' && (j < 4 || (j >= w && j < w + 3));
      matches.push({ key: `m${i}`, sport: 'football', lg: sp, id: String(i), ko: t, home: `H${i}`, away: `A${i}`, pick: 'home', top: ours, conf: i % 2 ? 'lean' : 'Strong',
        market: priced ? { home: .55, away: .45 } : null, result: won ? 'won' : 'lost', final: won ? [24, 17] : [17, 24], made: t - 6 * H,
        first: { at: t - 6 * H, pick: 'home', market: priced ? { home: i % 2 ? .5 : .58, away: .45 } : null }, locked: t, by: 'server' }) }
  }
  return { matches, props };
}
const F = fx(), tmp = path.join(os.tmpdir(), `rstats-${process.pid}.json`);
fs.writeFileSync(tmp, JSON.stringify(F));
const S = JSON.parse(execFileSync('python3', ['-c', `import json,sys,time; sys.path.insert(0, ${JSON.stringify(ROOT)}); import recordstats as RS; f=json.load(open(${JSON.stringify(tmp)})); print(json.dumps(RS.build(f['matches'], f['props'], time.time())))`]).toString());
fs.unlinkSync(tmp);
const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
(async () => {
  const B = await boot();
  const page = async by => { const p = await B.page(1440, '', { role: 'admin', before: async ctx => {
      await ctx.route('**/api/record?*', JSONR({ entries: F.matches, upcoming: [] })); await ctx.route('**/api/props/record?*', JSONR({ entries: F.props }));
      await ctx.route('**/api/grading/status*', JSONR({ matches: {}, props: {} })) } });
    await p.evaluate(() => window.flPages.show('history')); await openMore(p); await p.waitForSelector('#hs-by table', { timeout: 15000 }); await p.click('[data-hsdays="0"]'); await p.waitForTimeout(300);
    if (by) { await p.click(`[data-hsby="${by}"]`); await p.waitForTimeout(200) }
    const rows = await p.$$eval('#hs-by tbody tr', trs => trs.map(r => [...r.children].map(c => c.innerText.trim())));
    return { p, rows } };
  const check = (rows, groups) => {
    for (const g of groups) {
      const r = rows.find(x => x[0].startsWith(g.key)); assert.ok(r, `row ${g.key}`);
      assert.strictEqual(+r[1], g.n, `${g.key} graded`); assert.strictEqual(r[2], `${g.won}–${g.lost}`, `${g.key} hit–miss`);
      if (g.units != null) assert.ok(r[6].startsWith(signed(g.units)), `${g.key} units ${r[6]} vs ${signed(g.units)}`);
      if (g.clv.n) assert.match(r[8], new RegExp(`^${Math.round(g.clv.rate * 100)}% of ${g.clv.n}$`), `${g.key} beat the close: ${r[8]}`);
    }
  };
  await t('by sport: the page and the endpoint give the same counts, units and closing-line results', async () => {
    const { p, rows } = await page(); assert.strictEqual(S.totals.n, 133); assert.strictEqual(S.bySport.length, rows.length);
    check(rows, S.bySport); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('by confidence label: the same groups and counts', async () => {
    const { p, rows } = await page('conf'); assert.deepStrictEqual(S.byConfidence.map(g => g.key).sort(), rows.map(r => r[0].split(/\s/)[0]).sort());
    check(rows, S.byConfidence); await p.context().close();
  });
  await t('headline: graded, hits and the hit rate match', async () => {
    const { p } = await page(); const txt = await p.locator('#hsBody').innerText();
    assert.match(txt, new RegExp(`Actual: ${Math.round(S.totals.rate * 100)}% \\(${S.totals.won} of ${S.totals.n}\\)`)); await p.context().close();
  });
  await done(B);
})();
