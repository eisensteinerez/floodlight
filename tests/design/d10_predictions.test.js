// Predictions premium redesign: the Games board (predboard.js), its drawer, the Track record ticker and units chart
// (history.js) and the "Our record" card (recordcard.js). Stand-in data in tests/design/pred_fixtures.js.
// Run: node tests/design/d10_predictions.test.js [--shots]   (--shots writes before/after pictures to docs/releases/next)
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const { fixtures, routeAll } = require('./pred_fixtures');
const SHOTS = process.argv.includes('--shots'), DIR = path.join(ROOT, 'docs', 'releases', 'next');
const T0 = (() => { const d = new Date(); d.setHours(13, 0, 0, 0); return +d })();
const F = fixtures(T0);
const shot = async (p, name, o = {}) => { if (!SHOTS) return; fs.mkdirSync(DIR, { recursive: true }); await p.screenshot({ path: path.join(DIR, name + '.png'), fullPage: !!o.full }) };

(async () => {
  const B = await boot();
  const open = (w, page = 'predictions', arg, o = {}) => B.page(w, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, F, o); await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')) } })
    .then(async p => { await p.evaluate(([n, a]) => window.flPages.show(n, a), [page, arg]); await p.waitForTimeout(1800); return p });
  const rows = p => p.$$eval('#gbBoard .gb-row', xs => xs.map(x => x.dataset.gb));

  /* v4 (Dec 13, trust): the prototype's game cards in one grid, in the board's order (sport, then league), with no
     sport or league headings; each card's league is on the card */
  for (const w of [1440, 390]) await t(`${w}px Games is the default view: cards in sport and league order, split bar, edge, states`, async () => {
    const p = await open(w);
    assert.strictEqual(await p.getAttribute('#pdTab-games', 'aria-selected'), 'true');
    assert.ok(await p.locator('#pdPanel-edges').isHidden(), 'the Edge board waits behind its tab');
    const order = await p.$$eval('#gbBoard .gb-grid .gb-row', bs => bs.map(b => [b.dataset.sport, b.querySelector('.gb-clg').textContent]));
    const runs = order.map(([s]) => s).filter((s, i, a) => s !== a[i - 1]); assert.strictEqual(runs.length, new Set(runs).size, 'one sport after another: ' + runs); assert.strictEqual(runs[0], 'soccer');
    assert.deepStrictEqual([...new Set(order.filter(([s]) => s === 'soccer').map(([, l]) => l))], ['Premier League', 'LaLiga', 'Serie A', 'MLS', 'Israeli Premier League'], 'bigger leagues first');
    assert.strictEqual(await p.locator('#gbBoard .gb-gh, #gbBoard .gb-lh').count(), 0, 'no sport or league headings on the cards grid');
    const ars = await p.locator('[data-gb="soccer:7001"]').innerText();
    assert.match(ars, /Arsenal[\s\S]*ARS 52%[\s\S]*\+5\s*v market/);
    assert.match(await p.locator('[data-gb="soccer:7001"]').getAttribute('aria-label'), /Floodlight 52%, market 47%: 5 points above the market/);
    // the split bar: home, draw (soccer) and away, from the model's own chances, widths adding to the whole
    const seg = await p.$$eval('[data-gb="soccer:7001"] .gb-split2 > .gb-sp', xs => xs.map(x => parseFloat(x.style.width)));
    assert.strictEqual(seg.length, 3); assert.ok(Math.abs(seg.reduce((a, b) => a + b, 0) - 100) < 1.5, 'split widths ' + seg);
    assert.match(await p.locator('[data-gb="soccer:7003"]').innerText(), /no price/, 'a game with no market price has no edge');
    assert.match(await p.locator('[data-gb="soccer:7005"]').innerText(), /Live/);
    assert.match(await p.locator('[data-gb="soccer:7004"]').innerText(), /Final[\s\S]*Hit/);
    assert.ok(!(await rows(p)).includes('football:9001'), 'tomorrow’s game is not on today’s board');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    assert.deepStrictEqual(p.errors, []);
    await shot(p, `pred-games-${w}-after`, { full: w < 900 ? false : true });
    await p.context().close();
  });

  await t('filters: confidence, edge and sport narrow the board, are remembered, and Clear brings it back', async () => {
    const p = await open(1440);
    await p.selectOption('[data-gbsel="conf"]', 'Strong'); await p.waitForTimeout(150);
    assert.deepStrictEqual((await rows(p)).sort(), ['football:402001', 'soccer:7002']);
    await p.selectOption('[data-gbsel="conf"]', 'all'); await p.selectOption('[data-gbsel="edge"]', '5'); await p.waitForTimeout(150);
    const r5 = await rows(p); assert.ok(r5.length && !r5.includes('soccer:7005') && !r5.includes('soccer:7003'), 'only edges of 5 or more');
    assert.deepStrictEqual(JSON.parse(await p.evaluate(() => localStorage.getItem('fl.pbF'))).edge, 5);
    await p.click('#gbBoard [data-gbf="sport"][data-v="nba"]'); await p.waitForTimeout(150);
    assert.match(await p.locator('#gbBoard').innerText(), /No games match these filters/);
    await p.click('#gbBoard [data-gbf="clear"]'); await p.waitForTimeout(150);
    assert.strictEqual((await rows(p)).length, 9);
    await p.click('#gbBoard [data-gbf="day"][data-v="tomorrow"]'); await p.waitForTimeout(150);
    assert.deepStrictEqual(await rows(p), ['football:9001']);
    await p.context().close();
  });

  await t('tabs: the Edge board has its own address and the arrow keys move between the two', async () => {
    const p = await open(1440);
    await p.click('#pdTab-edges'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/predictions/edges');
    assert.ok(await p.locator('#pdBoard').isVisible()); assert.ok(await p.locator('#gbBoard').isHidden());
    await p.focus('#pdTab-edges'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'pdTab-games'); assert.strictEqual(await p.evaluate(() => location.hash), '#/predictions');
    await p.click('#pg-predictions .pd-head .hlp-q'); await p.waitForTimeout(300);
    assert.strictEqual(await p.getAttribute('#pdTab-edges', 'aria-selected'), 'true', 'the ? explains the Edge board, so it opens there');
    assert.ok(await p.locator('#pdPanel-edges .hlp').isVisible());
    await p.context().close();
    const q = await open(1440, 'predictions', 'edges');
    assert.strictEqual(await q.getAttribute('#pdTab-edges', 'aria-selected'), 'true'); await q.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px the drawer: facts behind the number, keyboard and focus`, async () => {
    const p = await open(w);
    await p.focus('[data-gb="soccer:7001"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
    const dlg = p.locator('#gbDrawer [role="dialog"]');
    assert.ok(await dlg.isVisible()); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'gbd-h');
    const txt = await dlg.innerText();
    for (const re of [/Our pick\s*Arsenal to win/, /Win chances/, /Predicted score\s*2–1/, /Over 2.5 goals\s*55%/, /Last five/, /94%/, /Bukayo Saka/, /How the number moved/, /Model soccer-2\.3/])
      assert.match(txt, re);
    // one set of numbers: Floodlight v the market from the shared kit, and the team model alone named as an ingredient
    assert.match(await p.locator('#gbDrawer .gb-mvm .kit-mvm').getAttribute('aria-label'), /^Floodlight 52%?, market 47%?, gap \+5\.0 points$/);
    assert.match(txt, /Built from the Floodlight model on its own 48%( and|,) the market 47% for Arsenal/);
    assert.deepStrictEqual(await p.$$eval('#gbDrawer .gb-form', fs => fs.map(f => [...f.querySelectorAll('i')].map(i => i.textContent).join(''))), ['WWDWL', 'LDWWL'], 'form read from the forecast’s own words');
    assert.match(await p.locator('#gbDrawer .gb-mv svg').getAttribute('aria-label'), /Our chance for Arsenal went from 49% to 52%/);
    // the team comparison bars match the shared thick bar: 12 px, rounded, gold for home, grey for away
    const pt = await p.$$eval('#gbDrawer .gb-pt', ts => ts.map(t => Math.round(t.getBoundingClientRect().height))); assert.ok(pt.length && pt.every(h => h === 12), 'pair bars ' + pt);
    await shot(p, `pred-drawer-${w}-after`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    assert.ok(await p.locator('#gbDrawer').isHidden());
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset?.gb), 'soccer:7001', 'focus goes back to the row');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('the drawer of a finished game says how it was graded; football shows margin, total and home/road', async () => {
    const p = await open(1440);
    await p.click('[data-gb="soccer:7004"]'); await p.waitForTimeout(800);
    assert.match(await p.locator('#gbDrawer').innerText(), /Hit\s*Final 2–1[\s\S]*Graded on the forecast locked at kickoff: LAFC 55%/);
    await p.click('#gbDrawer .gb-x'); await p.waitForTimeout(200);
    await p.click('[data-gb="football:402001"]'); await p.waitForTimeout(800);
    const tx = await p.locator('#gbDrawer').innerText();
    assert.match(tx, /Margin\s*Philadelphia Eagles by 7\.5/); assert.match(tx, /Total points\s*44\.5/); assert.match(tx, /on the road\s*1-5/); assert.doesNotMatch(tx, /Draw/);
    await p.context().close();
  });

  await t('the drawer says so when the details do not load, and Try again asks once more', async () => {
    let n = 0;
    const p = await B.page(1440, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, F); await ctx.route('**/api/forecast/get*', r => { n++; return r.fulfill({ status: 500, body: '{}' }) }) } });
    await p.evaluate(() => window.flPages.show('predictions')); await p.waitForTimeout(1500);
    await p.click('[data-gb="soccer:7001"]'); await p.waitForTimeout(800);
    const tx = await p.locator('#gbDrawer').innerText();
    assert.match(tx, /The details didn’t load/); assert.match(tx, /Win chances/, 'the list’s own numbers still show');
    const before = n; await p.click('#gbDrawer [data-gbretry]'); await p.waitForTimeout(600); assert.strictEqual(n, before + 1);
    await p.context().close();
  });

  await t('no forecasts at all: an empty state that points to the Edge board', async () => {
    const p = await open(1440, 'predictions', undefined, { noMatches: true });
    assert.match(await p.locator('#gbBoard').innerText(), /No game forecasts yet/);
    await p.click('#gbBoard [data-pdtab="edges"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.getAttribute('#pdTab-edges', 'aria-selected'), 'true');
    await p.context().close();
  });

  /* Dec 2026 queue, item 4: the track record as a Predictions tab at #/predictions/record, from /api/record/stats */
  for (const w of [1440, 390]) await t(`${w}px #/predictions/record: big numbers with n, the honest read, time, breakdowns, calibration`, async () => {
    const p = await open(w, 'predictions', 'record'); await p.waitForTimeout(600);
    assert.strictEqual(await p.getAttribute('#pdTab-record', 'aria-selected'), 'true'); assert.ok(await p.locator('#pdPanel-games').isHidden());
    assert.match(await p.evaluate(() => location.hash), /#\/predictions\/record$/);
    // v4: the prototype's record card and graded results first, the full breakdown behind one fold
    assert.deepStrictEqual(await p.$$eval('#pdRecTop .fl-rec-k', ks => ks.map(k => k.dataset.trk)), ['match', 'prop'], 'two records, never added together');
    assert.match(await p.locator('#pdRecTop .tr-graded').innerText(), /95% Wilson interval \d+% to \d+%/);
    await p.click('#pdPanel-record .prr-more > summary'); await p.waitForTimeout(300);
    const hero = await p.locator('#prrBoard .prr-hero').innerText();
    for (const re of [/Record/, /\d+–\d+/, /graded picks/, /Hit rate/, /Likely between \d+% and \d+% · n \d+/, /Units/, /priced picks/]) assert.match(hero, re);
    const ctx = await p.locator('#prrBoard .prr-ctx').innerText();
    assert.match(ctx, /We gave our picks \d+% on average and won \d+% of them \(\d+ of \d+\)/); assert.match(ctx, /Last 30 days:/);
    for (const h of ['By sport', 'By confidence', 'When we say 70%, how often do we win?']) assert.ok(await p.getByRole('heading', { name: h }).count(), h);
    assert.ok(await p.locator('#prrBoard .prr-fig').count() >= 1, 'a chart over time');
    // never both kinds at once: switching shows the props record and its prop types
    await p.click('#prrBoard [data-prrkind="prop"]'); await p.waitForTimeout(700);
    assert.ok(await p.getByRole('heading', { name: 'By prop type' }).count());
    assert.match(await p.locator('#prrBoard .prr-table').last().innerText(), /NBA · Points|NHL · Shots on goal/);
    // keyboard: the window radios move with the arrows and the chart reads a point
    await p.focus('#prrBoard [data-prrdays="0"]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700);
    assert.strictEqual(await p.getAttribute('#prrBoard [data-prrdays="90"]', 'aria-checked'), 'true');
    await p.locator('#prrBoard .prr-plot').first().focus(); await p.keyboard.press('Home');
    assert.match(await p.locator('#prrBoard .prr-tip').first().innerText(), /: [+−]?\d/);
    await p.focus('#prrBoard [data-prrdays="90"]'); await p.keyboard.press('Home'); await p.waitForTimeout(700);
    await p.click('#prrBoard [data-prrkind="match"]'); await p.waitForTimeout(600);
    await shot(p, `pred-record-${w}-after`, { full: true });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('#/predictions/record with nothing graded: a plain empty state, no rate', async () => {
    const p = await open(1440, 'predictions', 'record', { noRecord: true }); await p.waitForTimeout(600);
    assert.doesNotMatch(await p.locator('#pdRecTop').innerText(), /\d+%/, 'the card prints no rate either');
    await p.click('#pdPanel-record .prr-more > summary'); await p.waitForTimeout(300);
    const txt = await p.locator('#prrBoard').innerText(); assert.match(txt, /No graded game picks yet/); assert.doesNotMatch(txt, /\d+%/);
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px Track record: a record card per kind, units over time with a readable crosshair`, async () => {
    const p = await open(w, 'history');
    await p.click('[data-hsdays="0"]'); await p.waitForTimeout(400);
    assert.strictEqual((await p.locator('#pg-history .pg-title').textContent()).trim(), 'Track record');
    const tk = await p.$$eval('#hsBody .fl-rec-k', rs => rs.map(r => r.dataset.trk)); assert.deepStrictEqual(tk, ['match', 'prop'], 'two records, never added together');
    assert.match(await p.locator('#hsBody .fl-rec-k[data-trk="prop"]').innerText(), /\d+%\s*\d+ wins? · \d+ loss(es)?[\s\S]*likely \d+%–\d+%/);
    // tiles: one per real graded pick, wins and losses only, oldest to newest
    const tl = await p.$$eval('#hsBody .fl-rec-k[data-trk="prop"] .fl-rec-tiles > i', xs => xs.map(x => x.className));
    assert.ok(tl.length > 0 && tl.length <= 20 && tl.every(c => c === 'is-w' || c === 'is-l'), 'tiles ' + tl);
    assert.strictEqual(await p.locator('#hsBody .trku-fig').count(), 1);
    await p.focus('#hsBody .trku-plot'); await p.keyboard.press('End'); await p.waitForTimeout(100);
    // one kind at a time: the last day's record that day and the running total, in the tip and the label
    assert.match(await p.locator('#hsBody .trku-plot').getAttribute('aria-label'), /: Game picks \d+–\d+(, \d+ push)? that day, .*running total [+−]?\d+\.\d units$/);
    assert.ok(await p.locator('#hsBody .trku-tip').isVisible());
    assert.match(await p.locator('#hsBody .trku-tip').innerText(), /Record that day\s*\d+–\d+[\s\S]*Running total\s*[+−]?\d+\.\du/);
    // the units line is the theme's line token (Midnight: the white line of the redesign, gold in older themes), never a blue
    const ln = await p.$eval('#hsBody .trku-ln', e => { const d = document.createElement('i'); d.style.color = getComputedStyle(document.documentElement).getPropertyValue('--k-line'); document.body.append(d); const k = getComputedStyle(d).color; d.remove(); return { s: getComputedStyle(e).stroke, k } });
    assert.strictEqual(ln.s, ln.k, 'the line is the theme line: ' + ln.s);
    const [lr, , lb] = ln.s.match(/\d+/g).map(Number); assert.ok(lb - lr < 40, 'the line is not blue: ' + ln.s);
    assert.strictEqual(await p.locator('#hsBody .trku-0').count(), 1, 'a zero line');
    assert.ok((await p.locator('#hsBody .trku-dates span').count()) >= 2, 'date ticks');
    // the switch: Player props redraws the same chart for props only
    await p.click('#hsBody [data-hstu="prop"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.getAttribute('#hsBody [data-hstu="prop"]', 'aria-checked'), 'true');
    assert.match(await p.locator('#hsBody .trku-plot').getAttribute('aria-label'), /^Player props: [+−]?\d+\.\d units after \d+ priced picks/);
    assert.match(await p.locator('#hsBody .trku-hero').innerText(), /Player props · \d+ priced picks/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepStrictEqual(p.errors, []);
    await shot(p, `record-${w}-after`);
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px Track record with losing props: the line from zero, a faint tint, by sport, "Limited sample" once`, async () => {
    const neg = { ...F, props: F.props.map((e, i) => i % 5 < 3 ? { ...e, result: 'lost', state: 'lost' } : e) };
    const p = await B.page(w, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, neg); await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) } });
    await p.evaluate(() => window.flPages.show('history')); await p.waitForTimeout(2200);
    await p.click('#hsBody [data-hstu="prop"]'); await p.waitForTimeout(300);
    const hero = await p.locator('#hsBody .trku-hero b').innerText(); assert.match(hero, /^−\d+\.\du$/, 'the negative total is shown, not hidden: ' + hero);
    assert.strictEqual(await p.locator('#hsBody .trku-0').count(), 1, 'a zero line');
    const op = await p.$eval('#hsBody .trku-dn', e => +getComputedStyle(e).opacity); assert.ok(op <= .12, 'the area under zero is a tint, not a block: ' + op);
    assert.ok(await p.locator('#hsBody .trku-end').isVisible(), 'the latest point is marked');
    // by sport: one row a sport, its units signed in text, and the rows add up to the headline
    const sp = await p.$$eval('#hsBody .trks .trks-r', rs =>   /* W6: .trks scopes it to the sport split; Week by week reuses the row style */ rs.map(r => [r.querySelector('.trks-n').textContent, r.querySelector('.trks-v').textContent]));
    assert.ok(sp.length >= 2, 'per-sport rows: ' + JSON.stringify(sp));
    const num = x => +x.replace('−', '-').replace('u', ''); const sum = sp.reduce((a, [, v]) => a + num(v), 0);
    assert.ok(Math.abs(sum - num(hero)) < .15, `sports add up: ${sum} v ${hero}`);
    // "Limited sample" once on the page, with Show more open too
    await p.click('#hsBody [data-hsmore] > summary'); await p.waitForTimeout(300);
    assert.strictEqual(((await p.locator('#hsBody').innerText()).match(/Limited sample/gi) || []).length, 1, 'said once');
    for (const sel of ['.trku-ax span', '.trks-rec small', '.trks-h .lb']) { const fs = await p.$eval(`#hsBody ${sel}`, e => parseFloat(getComputedStyle(e).fontSize)); assert.ok(fs >= 12, `${sel} ${fs}px`) }
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepStrictEqual(p.errors, []);
    await shot(p, `record-neg-${w}-after`);
    await p.context().close();
  });

  await t('the drawer when the market’s chance is the one shown: "Market" and "Floodlight model" kept apart', async () => {
    // Arsenal v Chelsea published at the market's own chance (47%); the Floodlight model alone says 48%
    const mk = { ...F, matches: F.matches.map(m => m.key === 'soccer:7001' ? { ...m, probs: { ...m.market }, top: m.market.home, model: { home: .48, draw: .28, away: .24 } } : m) };
    const p = await B.page(1440, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, mk); await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) } });
    await p.evaluate(() => window.flPages.show('predictions')); await p.waitForTimeout(2000);
    // the board row (msg-19): Market first as the chance shown, the Floodlight model on its own bar, the edge cell says model v market
    const row = p.locator('[data-gb="soccer:7001"]');
    assert.match(await row.getAttribute('aria-label'), /Market 47%, the chance shown\. Floodlight model 48%, 1 point above the market\./);
    assert.match(await row.locator('.gb-cmeta').innerText(), /market’s chance shown · \+1\s*model v market/);
    // other cards keep Floodlight against Market
    assert.match(await p.locator('[data-gb="soccer:7002"]').getAttribute('aria-label'), /Floodlight \d+%, market \d+%/);
    assert.match(await p.locator('[data-gb="soccer:7002"] .gb-cmeta').innerText(), /v market/);
    await row.click(); await p.waitForTimeout(900);
    assert.match(await p.locator('#gbDrawer .gb-hero').innerText(), /47%\s*Market, the chance shown\s*48%\s*Floodlight model/);
    assert.match(await p.locator('#gbDrawer .gb-mvm .kit-mvm').getAttribute('aria-label'), /^Floodlight model 48%?, market 47%?/);
    const txt = await p.locator('#gbDrawer .gb-mvm').innerText();
    assert.match(txt, /This is the market’s chance for Arsenal\. Floodlight model 48%, 1 pt above the market\./);
    assert.doesNotMatch(txt, /Built from/); assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px Track record: "Positive edge only" is a view apart; the headline record still counts every graded prop`, async () => {
    // supported edge saved at publish: above 0 on most, 0 or below on some, not recorded on a few
    const se = { ...F, props: F.props.map((e, i) => ({ ...e, sedge: i % 7 === 0 ? undefined : i % 3 ? 4 + (i % 9) : -2 })) };
    const p = await B.page(w, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, se); await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) } });
    await p.evaluate(() => window.flPages.show('history')); await p.waitForTimeout(2200);
    const head = await p.locator('#hsBody .fl-rec-k[data-trk="prop"]').innerText();
    const sw = p.locator('#hsBody [data-hs="pos"]'); assert.strictEqual(await sw.getAttribute('role'), 'switch'); assert.strictEqual(await sw.getAttribute('aria-checked'), 'false');
    assert.strictEqual(await p.locator('#hsBody .hs-pe-g').count(), 0, 'off by default');
    await sw.click(); await p.waitForTimeout(300);
    assert.strictEqual(await p.getAttribute('#hsBody [data-hs="pos"]', 'aria-checked'), 'true');
    assert.strictEqual(await p.locator('#hsBody .fl-rec-k[data-trk="prop"]').innerText(), head, 'the headline record does not change');
    // the expected subset, worked out here from the same picks in the 30-day window
    const since = T0 / 1000 - 30 * 86400 + 1, g = se.props.filter(e => (e.result === 'won' || e.result === 'lost') && e.start >= since);
    const pos = g.filter(e => typeof e.sedge === 'number' && e.sedge > 0), won = pos.filter(e => e.result === 'won').length;
    const cols = await p.$$eval('#hsBody .hs-pe-c', cs => cs.map(c => c.innerText));
    assert.match(cols[0], new RegExp(`^Positive edge only[\\s\\S]*${won}–${pos.length - won}[\\s\\S]*${pos.length} picks graded`));
    assert.match(cols[1], new RegExp(`^Every graded prop[\\s\\S]*${g.filter(e => e.result === 'won').length}–${g.filter(e => e.result === 'lost').length}`));
    const low = g.filter(e => typeof e.sedge === 'number' && e.sedge <= 0).length, none = g.filter(e => typeof e.sedge !== 'number').length;
    assert.match(await p.locator('#hsBody .hs-pe').innerText(), new RegExp(`${low} graded props with a supported edge of 0 or below and ${none} saved before the supported edge was recorded`));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepStrictEqual(p.errors, []);
    await shot(p, `record-posedge-${w}-after`);
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px Track record: calibration by sport and market from the live buckets, on the shared reliability chart`, async () => {
    const p = await B.page(w, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, F); await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) } });
    await p.evaluate(() => window.flPages.show('history')); await p.waitForTimeout(2500);
    const sec = p.locator('#hsBody .hs-cs'); assert.ok(await sec.isVisible(), 'outside the Show more fold');
    assert.deepStrictEqual(await sec.locator('[data-hscalk]').allInnerTexts(), ['Game picks', 'Player props'], 'the two kinds apart');
    const chips = await sec.locator('[data-hscal]').evaluateAll(bs => bs.map(b => b.dataset.hscal)); assert.ok(chips.length && chips.every(k => k.startsWith('match:')), 'game picks first: ' + chips);
    assert.strictEqual(await sec.locator('.kit-rel').count(), 1, 'the shared reliability chart');
    assert.match(await sec.locator('.hs-cs-s').innerText(), /\d+ picks/);
    await sec.locator('[data-hscalk="prop"]').click(); await p.waitForTimeout(300);
    const pk = await p.locator('#hsBody .hs-cs [data-hscal]').evaluateAll(bs => bs.map(b => b.dataset.hscal)); assert.ok(pk.length && pk.every(k => k.startsWith('prop:')), 'props only: ' + pk);
    // every dot is labelled with its count or "too few"
    const ns = await p.$$eval('#hsBody .hs-cs .rel-n', ts => ts.map(t => t.textContent)); assert.ok(ns.length && ns.every(x => /^(n = \d+|too few)$/.test(x)), ns.join());
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepStrictEqual(p.errors, []);
    await shot(p, `record-calibration-${w}-after`);
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px Track record: player props by market and line, Small sample under 30, from /api/stats/props`, async () => {
    const p = await B.page(w, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, F); await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) } });
    await p.evaluate(() => window.flPages.show('history')); await p.waitForTimeout(2500);
    await p.click('[data-hsdays="0"]'); await p.waitForTimeout(1500);   // all time: some types pass 25 graded
    const rows = await p.$$eval('#hsBody .hs-mk-t tbody tr', rs => rs.map(r => [...r.children].map(c => c.innerText.trim())));
    assert.ok(rows.length >= 3, 'a row per prop type: ' + rows.length);
    // per market and line (msg-21): hit rate and units always, "Small sample" under 30 graded
    for (const r of rows) {
      const n = +r[1], [won, lost] = r[2].split('–').map(Number); assert.strictEqual(won + lost, n, r[0]);
      assert.match(r[0], /· [^\n]+ (0\.5|1\.5|2\.5–4\.5|5\.5–9\.5|10–19\.5|20\+)/, 'a line bucket: ' + r[0]);
      assert.strictEqual(/Small sample/.test(r[0]), n < 30, 'small sample under 30: ' + r[0]);
      assert.match(r[3], /^\d+%/); assert.match(r[5], /^[+−]\d+\.\du$/);
    }
    assert.match(await p.locator('#hsBody .hs-mk-t tfoot').innerText(), /Every graded prop/);
    // a game-picks view has no props table
    await p.click('[data-hskind="match"]'); await p.waitForTimeout(400); assert.strictEqual(await p.locator('#hsBody .hs-mk').count(), 0);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px Track record: old rules v new, the 30-day backtest with the held-out table beside it`, async () => {
    const BT = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'reports', 'props-thresholds-latest.json'), 'utf8'));
    const p = await B.page(w, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, F); await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) } });
    await p.evaluate(() => window.flPages.show('history')); await p.waitForTimeout(2500);
    const sec = p.locator('#hsBody .hs-bt'); assert.ok(await sec.isVisible());
    const caps = await sec.locator('caption').allInnerTexts(); assert.strictEqual(caps.length, 2, 'in-sample and held-out side by side'); assert.match(caps[1], /^Held out/);
    // the numbers are the report's, as published: picks and units per row
    const rows = await sec.locator('tbody tr').evaluateAll(rs => rs.map(r => [...r.children].map(c => c.innerText.trim())));
    const want = [...BT.rows, ...BT.heldOut.rows]; assert.strictEqual(rows.length, want.length);
    rows.forEach((r, i) => { assert.strictEqual(+r[1], want[i].n); assert.strictEqual(r[4].replace('−', '-'), `${want[i].units >= 0 ? '+' : ''}${want[i].units.toFixed(1)}u`); assert.strictEqual(/Small sample/.test(r[0]), want[i].n < 30) });
    assert.match(await sec.innerText(), /Read the held-out table first/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('Track record: when the calibration does not load, it says so in place with Try again', async () => {
    const p = await B.page(1440, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, F, { calFail: true }) } });
    await p.evaluate(() => window.flPages.show('history')); await p.waitForTimeout(2500);
    assert.match(await p.locator('#hsBody .hs-cs').innerText(), /The calibration didn’t load\.\s*Try again/);
    assert.ok(await p.locator('#hsBody .fl-rec-k').count() >= 1, 'the rest of the record still shows');
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px a thin day: Recent results with W/L chips and Next up, from data already loaded`, async () => {
    const end = (() => { const d = new Date(T0); d.setHours(24, 0, 0, 0); return +d / 1000 })();
    // one game today, one tomorrow (Georgia v Alabama) and one four days out, past the two-day window
    const far = { ...F.matches.find(m => m.key === 'soccer:7001'), key: 'soccer:7101', id: '7101', ko: end + 3 * 86400 + 15 * 3600, home: 'Everton', away: 'Wolves' };
    const thin = { ...F, matches: [...F.matches.filter(m => m.key === 'soccer:7002' || m.ko >= end), far], snaps: { ...F.snaps, 'soccer:7101': F.snaps['soccer:7001'] } };
    const p = await B.page(w, '', { role: 'admin', clock: T0, before: async ctx => { await routeAll(ctx, thin); await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) } });
    await p.evaluate(() => window.flPages.show('predictions')); await p.waitForTimeout(2200);
    // fewer than four games today: the next two days join the board, each under its own date heading
    assert.deepStrictEqual(await rows(p), ['soccer:7002', 'football:9001'], 'today, then tomorrow');
    assert.deepStrictEqual(await p.$$eval('#gbBoard .gb-dayh', hs => hs.map(h => h.firstChild.textContent)), ['Today', 'Tomorrow'], 'grouped by date');
    assert.match(await p.locator('#gbBoard .gb-ahead').innerText(), /Only 1 game today/);
    assert.ok(await p.$eval('#gbBoard [aria-labelledby="gb-d-1"]', e => !!e.querySelector('[data-gb="football:9001"]')), 'tomorrow’s game sits under Tomorrow');
    // sport pills: only the sports on this board, never a pill reading 0
    const pills = await p.$$eval('#gbBoard .gb-sports .cx', bs => bs.map(b => b.innerText.replace(/\s+/g, ' ').trim()));
    assert.ok(pills.length >= 2 && pills.every(x => !/ 0$/.test(x)), 'no zero pills: ' + pills);
    const rec = p.locator('#gbBoard .gb-recent'); assert.ok(await rec.isVisible());
    const chips = await rec.locator('.gb-rc').count(); assert.ok(chips > 0 && chips <= 8, `${chips} chips`);
    assert.match(await rec.innerText(), /\d+–\d+ game picks/);
    assert.strictEqual(await rec.locator('.gb-rc .sr-only').first().textContent().then(x => /^(Hit|Miss)$/.test(x)), true, 'W/L read as Hit/Miss');
    const nx = await p.$$eval('#gbBoard .gb-next [data-gb]', bs => bs.map(b => b.dataset.gb)); assert.deepStrictEqual(nx, ['soccer:7101'], 'next up lists games past the board only: ' + nx);
    await p.click(`#gbBoard .gb-next [data-gb="${nx[0]}"]`); await p.waitForTimeout(500);
    assert.ok(await p.locator('#gbDrawer').isVisible(), 'a next game opens its drawer');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    assert.deepStrictEqual(p.errors, []);
    // Next up comes first and starts above the fold; the one-game board drops the "in numbers" row
    const nTop = await p.$eval('#gbBoard .gb-next', e => e.getBoundingClientRect().top + scrollY), rTop = await p.$eval('#gbBoard .gb-recent', e => e.getBoundingClientRect().top + scrollY);
    assert.ok(nTop < rTop, 'Next up before Recent results');
    if (w >= 1000) assert.ok(await p.$eval('#gbBoard [aria-labelledby="gb-d-1"]', e => e.getBoundingClientRect().top + scrollY) < 1000, 'tomorrow starts above the fold');
    assert.strictEqual(await p.locator('#gbBoard .gb-sum').count(), 0);
    for (const sel of ['.gb-rc-t small', '.gb-nx-p .lb', '.gb-nx-w', '.gb-cmeta', '.gb-dd']) { const fs = await p.$eval(`#gbBoard ${sel}`, e => parseFloat(getComputedStyle(e).fontSize)); assert.ok(fs >= 13, `${sel} ${fs}px`) }
    for (const sel of ['.gb-splab', '.gb-clg']) { const fs = await p.$eval(`#gbBoard ${sel}`, e => parseFloat(getComputedStyle(e).fontSize)); assert.ok(fs >= 12, `${sel} ${fs}px`) }
    // v4: the prototype's two-tone win-probability bar, 5 px; the home side in the accent, the away side neutral grey
    const bars = await p.$$eval('#gbBoard .gb-row .gb-split2', bs => bs.map(b => Math.round(b.getBoundingClientRect().height))); assert.ok(bars.length && bars.every(h => h === 5), 'bar heights ' + bars);
    // the away side is the theme's neutral (the prototype's slate #707e9f in Stadium gold), never the accent
    const mk = await p.$eval('#gbBoard .gb-split2 > .gb-sp.is-away', e => { const t = c => { const d = document.createElement('i'); d.style.color = getComputedStyle(document.documentElement).getPropertyValue(c); document.body.append(d); const k = getComputedStyle(d).color; d.remove(); return k }; return { s: getComputedStyle(e).backgroundColor, n: t('--fl-neutral-top'), a: t('--accent') } });
    assert.strictEqual(mk.s, mk.n, 'away side is the neutral token: ' + mk.s); assert.notStrictEqual(mk.s, mk.a);
    await shot(p, `pred-thin-${w}-after`, { full: true });
    await p.context().close();
  });

  for (const w of [1440, 390]) await t(`${w}px Track record: game picks without prices draw wins minus losses, the graded list first, the rest folded`, async () => {
    const np = { ...F, rec: F.rec.map(e => ({ ...e, market: null, readings: (e.readings || []).map(r => ({ ...r, market: null })), first: e.first ? { ...e.first, market: null } : e.first })) };
    const p = await B.page(w, '', { role: 'admin', clock: T0, before: async ctx => routeAll(ctx, np) });
    await p.evaluate(() => window.flPages.show('history')); await p.waitForTimeout(1800); await p.evaluate(() => document.querySelector('#pg-history [data-hsdays="0"]').click()); await p.waitForTimeout(400);
    assert.strictEqual(await p.getAttribute('#hsBody [data-hstu="prop"]', 'aria-checked'), 'true', 'opens on the kind with a units line');
    await p.click('#hsBody [data-hstu="match"]'); await p.waitForTimeout(300);
    assert.match(await p.locator('#trku-h').innerText(), /record over time/i);
    assert.match(await p.locator('#hsBody .trku-hero').innerText(), /^\d+–\d+[\s\S]*wins minus losses \([+−]?\d+\)\. Units appear once prices are saved/);
    await p.focus('#hsBody .trku-plot'); await p.keyboard.press('End'); await p.waitForTimeout(100);
    assert.match(await p.locator('#hsBody .trku-tip').innerText(), /Record that day\s*\d+–\d+[\s\S]*Wins minus losses\s*[+−]?\d+/);
    assert.doesNotMatch(await p.locator('#hsBody .trku-tip').innerText(), /units?/i, 'no invented units');
    // v4 (Dec 13): the prototype's record card, then "Graded results" (one row a pick); the detail sections wait behind Show more
    assert.match(await p.locator('#hsBody .fl-rec').innerText(), /Game picks[\s\S]*\d+ wins? · \d+ loss(es)?[\s\S]*Player props[\s\S]*\d+ wins? · \d+ loss(es)?/);
    assert.ok(await p.locator('#hsBody [data-hsmore]').evaluate(d => !d.open)); assert.ok(await p.locator('#hsBody .hs-cal, #hsBody [aria-labelledby="hs-by-h"]').first().isHidden().catch(() => true));
    await p.click('#hsBody [data-hsmore] > summary'); await p.waitForTimeout(200); assert.ok(await p.locator('#hsBody [data-hsmore]').evaluate(d => d.open));
    assert.strictEqual(await p.locator('#hs-every-h').textContent(), 'Graded results');
    assert.ok((await p.locator('#hsBody .tr-gl > li').count()) <= 20, 'twenty picks first');
    // the tabs filter the same rows: Losses lists only lost picks
    await p.click('#hsBody [data-trtab="lost"]'); await p.waitForTimeout(200);
    const res = await p.$$eval('#hsBody .tr-gl .tr-gres', xs => xs.map(x => x.textContent.trim())); assert.ok(res.length && res.every(x => x === 'Lost'), 'losses only: ' + res);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepStrictEqual(p.errors, []);
    await p.evaluate(() => scrollTo(0, 0)); await shot(p, `record-wl-${w}-after`);
    await p.context().close();
  });

  await t('Track record under 25 graded: counts only, no units chart, and why', async () => {
    const small = { ...F, rec: F.rec.slice(0, 6), props: F.props.slice(0, 8) };
    const p = await B.page(1440, '', { role: 'admin', clock: T0, before: async ctx => routeAll(ctx, small) });
    await p.evaluate(() => window.flPages.show('history')); await p.waitForTimeout(1500); await p.click('[data-hsdays="0"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator('#hsBody .trku-fig').count(), 0);
    assert.match(await p.locator('#hsBody .trku-wait').innerText(), /settled picks? so far\. The chart starts at 10/);
    const tk = await p.locator('#hsBody .fl-rec').innerText(); assert.match(tk, /Early results/); assert.doesNotMatch(tk, /\d+%/);
    await p.context().close();
  });

  await t('the record card: two kinds, early tiers never print a rate', async () => {
    const p = await open(1440, 'predictions', 'record');
    const c = await p.locator('#pdRecTop .fl-rec').innerText(); assert.match(c, /Game picks[\s\S]*\d+%[\s\S]*Player props[\s\S]*\d+%/);
    const early = await p.evaluate(() => flRecordCard.html({ games: { won: 7, lost: 5 }, props: { won: 30, lost: 20, units: 3.2, roi: .064, staked: 50, spark: [1, 0, 1, 2, 3, 3.2] } }, { id: 't' }));
    assert.match(early, /Early results/); assert.match(early, /7–5/); assert.doesNotMatch(early.split('data-rc="props"')[0], /\d+%/);
    assert.match(early, /Limited sample/); assert.match(early, /60%/); assert.match(early, /\+3\.2u/);
    assert.doesNotMatch(early, /class="is-[wl]"/, 'no per-day results, so no tiles are drawn');
    await p.context().close();
  });

  /* v4 (Dec 13): the record strip left the Predictions header (the prototype's title bar has a "Track record" button instead) */
  await t('390px: the title bar is one row with its Track record button, and the day switch is one row', async () => {
    const p = await open(390);
    const r = await p.evaluate(() => { const h = document.querySelector('#pg-predictions .tr-tb h1'), b = document.querySelector('#pg-predictions .tr-tb [data-page="history"]');
      const seg = document.querySelector('#gbBoard .gb-seg') || document.querySelector('.gb-seg'), mid = e => { const q = e.getBoundingClientRect(); return Math.round(q.top + q.height / 2) };
      return { bar: [mid(h), mid(b)], btn: [b.textContent.trim(), Math.round(b.getBoundingClientRect().height)], strip: !!document.querySelector('.pd-rec-row'),
        seg: [...seg.children].map(b => [Math.round(b.getBoundingClientRect().height), b.scrollWidth <= b.clientWidth]), segFits: seg.scrollWidth <= seg.clientWidth, over: document.documentElement.scrollWidth - innerWidth } });
    assert.ok(Math.abs(r.bar[0] - r.bar[1]) <= 4, 'title and button on one row: ' + r.bar);
    assert.strictEqual(r.btn[0], 'Track record'); assert.ok(r.btn[1] >= 44, 'a 44 px target: ' + r.btn[1]);
    assert.strictEqual(r.strip, false);
    assert.ok(r.seg.every(([h, fits]) => h >= 44 && h <= 48 && fits) && r.segFits, 'day switch: one row, 44 px targets, nothing cut');
    assert.ok(r.over <= 0, 'no sideways scroll'); assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await done(B);
})();
