// Prompt 9: the track record keeps game picks and player props apart (landing page, Pick history, share picture), with
// a baseline for each (always the market favourite; break-even at the price), 95% ranges, the model version on every
// pick with a filter, the model changelog, and the picks waiting too long for a grade.
// Run: node tests/ui_dec8/p9_record.test.js [--shots]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT, openMore } = require('./harness');
const SHOTS = process.argv.includes('--shots'), DIR = path.join(ROOT, 'docs', 'releases', 'next');
const shot = async (p, name, sel) => { if (!SHOTS) return; fs.mkdirSync(DIR, { recursive: true }); const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(DIR, name + '.png') }) };
const JSONR = body => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const NOW = Math.round(Date.now() / 1000), H = 3600, DAY = 86400;

// the real record's shape on 8 December: 58 game picks (41–17, no market saved) and 75 props (43–32, market chance only)
const STATUS = (o = {}) => ({ matches: { won: 41, lost: 17, published: 3 }, props: { won: 43, lost: 32, push: 1, locked: 5 }, pending: 0, lastGraded: NOW - 2 * H, lastRun: { by: 'github', at: NOW - H },
  records: { games: { won: 41, lost: 17, fav: { n: 0, won: 0, missing: 58 }, ...o.games }, props: { won: 43, lost: 32, breakEven: 0.566, priced: 75, ...o.props } } });

function fixture() {
  const matches = [], props = [];
  for (let i = 0; i < 58; i++) { const won = i < 41, t = NOW - 3 * DAY - i * 3 * H, mk = i < 20 || i >= 48 ? { home: .62, away: .38 } : null;
    matches.push({ key: `m${i}`, sport: 'football', lg: i % 2 ? 'nfl' : 'fbs', id: String(i), ko: t, home: `Home ${i}`, away: `Away ${i}`, pick: 'home', top: .7, conf: 'lean', market: mk,
      result: won ? 'won' : 'lost', actual: (i % 3 ? won : !won) ? 'home' : 'away', final: won ? [24, 17] : [17, 24], made: t - 6 * H, first: { at: t - 6 * H }, locked: t, by: 'server', graded: t + 4 * H,
      ...(i < 10 ? { modelInfo: { model_version: 'football-server-1' } } : {}) }) }
  for (let i = 0; i < 75; i++) { const won = i < 43, t = NOW - 2 * DAY - i * H;
    props.push({ key: `p${i}`, sport: i % 2 ? 'nhl' : 'nba', player: `Player ${i}`, team: 'AAA', opp: 'BBB', k: 'pts', label: 'Points', line: 20.5, side: 'over', start: t, ours: .7, market: .55, edge: 15,
      books: ['prizepicks'], result: won ? 'won' : 'lost', state: won ? 'won' : 'lost', made: t - 3 * H, first: { at: t - 3 * H, ours: .7, market: .55, price: i < 20 ? -110 : null }, by: 'server', graded: t + 4 * H,
      ...(i < 12 ? { modelInfo: { model_version: 'props-meter-1' } } : {}) }) }
  // started 8 hours ago and never graded: it belongs on the "waiting too long" list
  props.push({ key: 'late', sport: 'nba', player: 'Late Player', team: 'AAA', opp: 'BBB', k: 'reb', label: 'Rebounds', line: 8.5, side: 'over', start: NOW - 8 * H, ours: .6, market: .5, edge: 10,
    books: ['sleeper'], result: null, state: 'pending', made: NOW - 10 * H, first: { at: NOW - 10 * H } });
  return { matches, props };
}

let B;
(async () => {
  B = await boot();
  const landing = (w, st) => B.page(w, '', { before: async ctx => {
    await ctx.route(/\/api\/me$/, JSONR({ user: null, gated: true, terms: '' }));
    await ctx.route('**/api/grading/status*', JSONR(st)) } }).then(async p => { await p.waitForSelector('#lpRecord .lp-rec-k', { timeout: 15000 }); return p });

  for (const w of [1440, 390]) await t(`${w}px landing: two records, each with its own count, tier, range and baseline; no combined rate`, async () => {
    const p = await landing(w, STATUS());
    const cards = await p.$$eval('#lpRecord .lp-rec-k', xs => xs.map(x => ({ k: x.dataset.rec, n: +x.dataset.n, t: x.innerText })));
    assert.deepStrictEqual(cards.map(c => [c.k, c.n]), [['games', 58], ['props', 75]]);
    // v4 (Dec 13): the prototype's record card, the big rate first, then wins and losses, the tier and the Wilson range
    assert.match(cards[0].t, /Game picks[\s\S]*71%[\s\S]*41 wins · 17 losses[\s\S]*Limited sample/); assert.match(cards[1].t, /Player props[\s\S]*57%[\s\S]*43 wins · 32 losses[\s\S]*Limited sample/);
    assert.match(cards[0].t, /58 graded, likely 58%–81%/); assert.match(cards[1].t, /75 graded, likely 46%–68%/);
    assert.match(cards[0].t, /Always picking the market favourite: – \(no market price was saved for these games\)/);
    assert.match(cards[1].t, /Break-even at the saved prices: 56\.6% \(75 priced\)/);
    const all = await p.locator('#lpRecord').innerText();
    assert.ok(!/63%/.test(all), 'no combined hit rate (84 of 133)'); assert.match(all, /never added up/);
    assert.ok(await noOverflow(p), 'no sideways scroll'); assert.deepStrictEqual(p.errors, []);
    await shot(p, `p9-landing-record-${w}-after`, '#lpTrust');
    await p.context().close();
  });
  await t('landing: each record keeps its own tier (games early at 10, props rated) and a confirmed favourite baseline shows', async () => {
    let p = await landing(1440, STATUS({ games: { won: 6, lost: 4 } }));
    const g = await p.locator('[data-rec="games"]').innerText(), pr = await p.locator('[data-rec="props"]').innerText();
    assert.match(g, /Early results/); assert.ok(!/%/.test(g), 'no rate under 25'); assert.match(pr, /57%/);
    await p.context().close();
    p = await landing(1440, STATUS({ games: { fav: { n: 30, won: 20, missing: 28 } }, props: { won: 70, lost: 50 } }));
    assert.match(await p.locator('[data-rec="games"]').innerText(), /Always picking the market favourite: 67% over the 30 of these games with a saved market price/);
    const pr2 = await p.locator('[data-rec="props"]').innerText(); assert.match(pr2, /120 graded, likely \d+%–\d+%/); assert.doesNotMatch(pr2, /Limited sample|Early results/, 'full reporting from 100');
    await p.context().close();
  });

  const history = w => B.page(w, '', { role: 'admin', before: async ctx => {
    const fx = fixture();
    await ctx.route('**/api/record?*', JSONR({ entries: fx.matches, upcoming: [] }));
    await ctx.route('**/api/props/record?*', JSONR({ entries: fx.props }));
    await ctx.route('**/api/grading/status*', JSONR(STATUS())) } }).then(async p => {
    await p.evaluate(() => window.flPages.show('history')); await openMore(p); await p.waitForSelector('#hsBody .hs-two', { timeout: 15000 });
    await p.click('[data-hsdays="0"]'); await p.waitForTimeout(300); return p });

  for (const w of [1440, 390]) await t(`${w}px Pick history: two records with ranges and baselines, versions, changelog, freshness and late picks`, async () => {
    const p = await history(w);
    const g = await p.locator('[data-two="match"]').innerText(), pr = await p.locator('[data-two="prop"]').innerText();
    assert.match(g, /41–17[\s\S]*58 picks graded/); assert.match(g, /71%[\s\S]*likely 58% to 81%/);
    assert.match(g, /Always the market favourite[\s\S]*30 of these games with a market price/i); assert.match(g, /ROI [−+]?[\d.]+%, likely [−+]?[\d.]+% to [−+]?[\d.]+% over 30 priced/);
    assert.match(pr, /43–32[\s\S]*75 picks graded/); assert.match(pr, /57%[\s\S]*likely 46% to 68%/);
    assert.match(pr, /Break-even at the saved prices[\s\S]*% [\s\S]*over 75 priced/i); assert.match(pr, /ROI [−+]?[\d.]+%, likely [−+]?[\d.]+% to [−+]?[\d.]+% over 75 priced/);
    assert.match(g, /Last 30 days/); assert.match(pr, /Last 30 days/);
    assert.match(await p.locator('.hs-status').innerText(), /Last graded 2 hours ago/);
    assert.match(await p.locator('.hs-late').innerText(), /Waiting too long for a grade[\s\S]*Late Player/);
    // the version on each row and the filter
    const opts = await p.$$eval('[data-hsver] option', xs => xs.map(x => x.textContent));
    assert.deepStrictEqual(opts, ['All versions', 'football-server-1 (10)', 'props-meter-1 (12)', 'Before versioning (112)']);
    assert.match(await p.locator('#hsBody .tr-gl > li').first()   /* v4: Graded results, one row a pick */.innerText(), /Model props-meter-1|Before versioning/);
    await p.selectOption('[data-hsver]', 'football-server-1'); await p.waitForTimeout(300);
    assert.match(await p.locator('[data-two="match"]').innerText(), /10 picks graded/);
    assert.match(await p.locator('[data-two="prop"]').innerText(), /Nothing graded yet/);
    await p.selectOption('[data-hsver]', 'all'); await p.waitForTimeout(300);
    await p.click('.hs-logbox summary'); await p.waitForTimeout(200);
    const log = await p.locator('.hs-logbox').innerText();
    assert.match(log, /blend-1[\s\S]*built, switched off/); assert.match(log, /Versioning starts/);
    assert.ok(await noOverflow(p), 'no sideways scroll'); assert.deepStrictEqual(p.errors, []);
    await shot(p, `p9-history-record-${w}-after`, '.hs-two');
    await p.context().close();
  });
  await t('Pick history share picture uses the two records, never one rate', async () => {
    const p = await history(1440);
    await p.evaluate(() => { window.__shared = null; window.flShare.share = o => { window.__shared = o; return Promise.resolve() } });
    await p.click('[data-hs="share"]'); await p.waitForTimeout(200);
    const o = await p.evaluate(() => window.__shared);
    assert.deepStrictEqual(o.stats.map(s => s[0]), ['Game picks · 41–17', 'Market favourite, same games', 'Player props · 43–32', 'Break-even at the price']);
    assert.deepStrictEqual([o.stats[0][1], o.stats[2][1]], ['71%', '57%']); assert.ok(!JSON.stringify(o).includes('63%'));
    await p.context().close();
  });
  await done(B);
})();
