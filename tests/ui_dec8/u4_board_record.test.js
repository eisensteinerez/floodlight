// U4 (Dec 8 review): the Predictions board's numbers obey its filters and its empty card says what is true; the record
// says which picks each number covers, how far actual can be from expected, and shows calibration as a chart.
// Run: node tests/ui_dec8/u4_board_record.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name, sel) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true });
  const el = sel ? p.locator(sel).first() : null; if (el && await el.count()) { await el.scrollIntoViewIfNeeded().catch(() => {}); await el.screenshot({ path: path.join(d, name + '.png') }).catch(() => p.screenshot({ path: path.join(d, name + '.png') })) } else await p.screenshot({ path: path.join(d, name + '.png') }) };
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth || (console.log('wide', [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && e.getClientRects().length).slice(0, 6).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)).join(' | ')), false));
const JSONR = body => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });

/* ---------- the board: 15 NFL forecasts that start tomorrow, the clock at 00:30 in New York ---------- */
const T0 = Date.parse('2026-12-09T05:30:00Z');                 // Wednesday 00:30 ET
const KO = Math.round((T0 + 36 * 3600e3) / 1000);               // Thursday 12:30 ET: tomorrow
const NFL = Array.from({ length: 15 }, (_, i) => ({ key: 'nfl-' + i, sport: 'football', lg: 'nfl', home: 'Home ' + i, away: 'Away ' + i, pick: 'home', probs: { home: .6, away: .4 }, market: { home: .52 + i / 200, away: .48 - i / 200 }, top: .6, conf: 'lean', ko: KO }));
const board = (w, o = {}) => B.page(w, '', { role: 'admin', tz: 'America/New_York', clock: o.clock ?? T0, before: async ctx => {
  await ctx.route('**/api/forecast/list*', JSONR({ matches: o.matches ?? NFL }));
  // the player lines come from /api/lab/board (edge.js); every sport's board answers at once here, empty unless a test says otherwise
  if (o.down) for (const u of ['**/api/forecast/list*', '**/api/props*', '**/api/markets*', '**/api/lab/props*', '**/api/lab/board*']) await ctx.route(u, r => r.fulfill({ status: 503, body: '{}' }));
  else await ctx.route('**/api/lab/board*', JSONR({ rows: [], at: Math.round((o.clock ?? T0) / 1000) }));
  if (o.empty) for (const u of ['**/api/markets*', '**/api/lab/props*']) await ctx.route(u, JSONR({ picks: [], at: Math.round(T0 / 1000) }));
  if (o.before) await o.before(ctx) } }).then(async p => { await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForTimeout(3200); return p });
// every row the board shows for the current filters, with "Show all" opened
const rows = async p => { const all = p.locator('#pdBoard [data-pd="all"]'); if (await all.count() && /Show all/.test(await all.first().innerText())) { await all.first().click(); await p.waitForTimeout(250) }
  return p.evaluate(() => document.querySelectorAll('#pdBoard section[aria-label="The edge board"] .pd-list > *, #pdBoard section[aria-label="Picks with no market price"] .pd-list > *').length) };
const opts = (p, k) => p.evaluate(k => [...document.querySelectorAll(`[data-pdsel="${k}"] option`)].map(o => ({ v: o.value, t: o.textContent, n: +(/\((\d+)\)\s*$/.exec(o.textContent) || [])[1] })), k);
const choose = async (p, k, v) => { await p.selectOption(`[data-pdsel="${k}"]`, String(v)); await p.waitForTimeout(250) };

/* ---------- the record: 133 graded picks, by sport 22–16 (NHL), 22–15 (NFL), 18–13 (NBA), 22–5 (college football) ---------- */
function record(shift = 0, small = false) {
  const now = Math.round(Date.now() / 1000), day = 86400;
  // stated chances: 55 at 62%, 52 at 72%, 20 at 84%, 6 at 93% (mean 70.6%); the 90%+ range stays under 10 picks
  const said = [...Array(55).fill(.62), ...Array(52).fill(.72), ...Array(20).fill(.84), ...Array(6).fill(.93)].map(x => +(x + shift).toFixed(3));
  const plan = [['nhl', 22, 16, 'prop', true], ['nba', 18, 13, 'prop', true], ['nfl', 22, 15, 'match', 7], ['fbs', 22, 5, 'match', false]];
  const props = [], matches = []; let i = 0;
  for (const [sp, w, l, kind, priced] of plan) for (let j = 0; j < w + l; j++, i++) {
    const won = j < w, ours = said[i % said.length], t = now - 2 * day - i * 600;
    if (small && i >= 20) break;
    if (kind === 'prop') props.push({ key: `p${i}`, sport: sp, player: `Player ${i}`, team: 'AAA', opp: 'BBB', k: 'pts', label: 'Points', line: 20.5, side: 'over', start: t, ours, market: .54, edge: Math.round((ours - .54) * 100),
      books: ['prizepicks'], result: won ? 'won' : 'lost', state: won ? 'won' : 'lost', made: t - 3 * 3600, first: { at: t - 3 * 3600, ours, market: .54 }, by: 'server', graded: t + 4 * 3600 });
    else { const hasPrice = priced === true || (typeof priced === 'number' && (j < 4 || (j >= w && j < w + 3)));
      matches.push({ key: `m${i}`, sport: 'football', lg: sp, id: String(i), ko: t, home: `Home ${i}`, away: `Away ${i}`, pick: 'home', top: ours, conf: 'lean', market: hasPrice ? { home: .55, away: .45 } : null,
        result: won ? 'won' : 'lost', final: won ? [24, 17] : [17, 24], made: t - 6 * 3600, first: { at: t - 6 * 3600 }, locked: t, by: 'server' }) }
  }
  return { matches, props };
}
const recPage = async (w, fx, to = 'history') => B.page(w, '', { role: 'admin', before: async ctx => {
  await ctx.route('**/api/record?*', JSONR({ entries: fx.matches, upcoming: [] }));
  await ctx.route('**/api/props/record?*', JSONR({ entries: fx.props }));
  await ctx.route('**/api/grading/status*', JSONR({ matches: {}, props: {} })) } }).then(async p => { await p.evaluate(x => window.flPages.show(x), to); await p.waitForTimeout(1800);
  // the detail sections sit behind "Show more" since the Dec 9 review; these checks read them, so open it as a reader would
  await p.evaluate(() => { const d = document.querySelector('#pg-history [data-hsmore]'); if (d) d.open = true }); await p.waitForTimeout(150); return p });
const text = (p, sel) => p.locator(sel).first().innerText().catch(() => '');

let B;
(async () => {
  B = await boot();

  for (const w of [1280, 390]) await t(`${w}px board at 00:30 ET, 15 picks tomorrow: counts obey the Date filter, the board opens on Tomorrow and says why`, async () => {
    const p = await board(w);
    await shot(p, `u4-predictions-board-${w}`, '#pg-predictions');
    const sport = await opts(p, 'sport'), when = await opts(p, 'when'), cur = await p.evaluate(() => document.querySelector('[data-pdsel="when"]').value);
    assert.strictEqual(cur, 'tomorrow', `default window ${cur}`);
    assert.match(await text(p, '#pdBoard .pd-auto'), /Showing tomorrow’s picks because nothing is left today\./);
    assert.strictEqual(when.find(o => o.v === 'tonight').t.startsWith('Today'), true, 'after midnight the first window is called Today');
    assert.deepStrictEqual(when.map(o => o.n), [0, 15, 15]);
    assert.strictEqual(await rows(p), 15);
    assert.strictEqual(sport.find(o => o.v === 'all').n, 15); assert.strictEqual(sport.find(o => o.v === 'nfl').n, 15);
    // back to Today: the menus say 0, and the card says what is true, with a working way to tomorrow
    await p.locator('#pdBoard [data-pdwhen="tonight"]').click(); await p.waitForTimeout(300);
    assert.strictEqual((await opts(p, 'sport')).find(o => o.v === 'all').n, 0);
    const emp = await text(p, '#pdBoard .pd-emp-win');
    assert.match(emp, /No picks for today/); assert.match(emp, /15 picks start later: tomorrow \(15\)\./);
    assert.doesNotMatch(await text(p, '#pdBoard'), /No picks on the board right now|tonight/i);
    await shot(p, `u4-predictions-empty-${w}`, '#pg-predictions');
    await p.locator('#pdBoard [data-pdwhen="tomorrow"]').first().click(); await p.waitForTimeout(300);
    assert.strictEqual(await rows(p), 15);
    assert.strictEqual(await p.locator('#pdBoard .pd-auto').count(), 0, 'the note goes once the reader chooses');
    assert.ok(await noOverflow(p)); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('the reader\'s Date choice is kept for the visit: a reload does not switch it back', async () => {
    const p = await board(1280);
    await choose(p, 'when', 'week'); await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(800); await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForTimeout(3000);
    assert.strictEqual(await p.evaluate(() => document.querySelector('[data-pdsel="when"]').value), 'week');
    assert.strictEqual(await p.locator('#pdBoard .pd-auto').count(), 0); await p.context().close();
  });

  await t('the dismiss button takes the note away and keeps Tomorrow', async () => {
    const p = await board(390); await p.locator('#pdBoard .pd-auto-x').click(); await p.waitForTimeout(250);
    assert.strictEqual(await p.locator('#pdBoard .pd-auto').count(), 0);
    assert.strictEqual(await p.evaluate(() => document.querySelector('[data-pdsel="when"]').value), 'tomorrow');
    const box = await p.locator('#pdBoard [data-pdsel], .pd-fbar select').first().boundingBox(); assert.ok(box); await p.context().close();
  });

  await t('invariant over 20 filter combinations: the number in each menu equals the rows shown after choosing it', async () => {
    const mix = NFL.slice(0, 6).concat(NFL.slice(6).map((m, i) => ({ ...m, key: 'nfl-t' + i, ko: Math.round((T0 + (i % 3 ? 14 : 60) * 3600e3) / 1000), market: i % 4 ? m.market : null })));
    const p = await board(1280, { matches: mix }); let seed = 7; const rnd = n => (seed = (seed * 9301 + 49297) % 233280) % n;
    const bad = [];
    for (let k = 0; k < 20; k++) {
      const when = ['tonight', 'tomorrow', 'week'][rnd(3)], mins = (await opts(p, 'min')).map(o => o.v), min = mins[rnd(mins.length)];
      await choose(p, 'when', when); await choose(p, 'min', min);
      const sports = await opts(p, 'sport'), pick = sports[rnd(sports.length)];
      await choose(p, 'sport', pick.v);
      const got = await rows(p), w = (await opts(p, 'when')).find(o => o.v === when);
      if (got !== pick.n) bad.push(`${when}/${min}/${pick.v}: menu ${pick.n}, rows ${got}`);
      if (w.n !== got) bad.push(`${when}/${min}/${pick.v}: Date menu ${w.n}, rows ${got}`);
      const b = await text(p, '#pdBoard'); if (/No picks on the board right now/.test(b)) bad.push('old empty card');
      if (!got && /^No picks (for|match)/m.test(b) === false && !/No picks yet today/.test(b)) bad.push(`${when}/${min}/${pick.v}: an empty board without a reason`);
    }
    assert.deepStrictEqual(bad, []); await p.context().close();
  });

  await t('nothing anywhere and the sources up: "No picks yet today" with the next check', async () => {
    const p = await board(1280, { matches: [], empty: true });
    const b = await text(p, '#pdBoard');
    assert.match(b, /No picks yet today/); assert.match(b, /Next check in \d+ min\./); assert.doesNotMatch(b, /No picks on the board right now/);
    await p.context().close();
  });

  await t('every source failing: the "did not load" card, never an empty board', async () => {
    const p = await board(1280, { down: true }); await p.waitForTimeout(2500);
    const b = await text(p, '#pdBoard'); assert.match(b, /The picks did not load/); assert.doesNotMatch(b, /No picks (yet|for)/); await p.context().close();
  });

  /* Dec 2026 queue: one slow source holds nothing back. The NBA board never answers here (routes added last match first). */
  const hang = ctx => ctx.route('**/api/lab/board?sport=nba*', () => {});
  await t('one source never answers: the board still opens on Tomorrow with its 15 picks, and the status is a quiet dot', async () => {
    const p = await B.page(1280, '', { role: 'admin', tz: 'America/New_York', clock: T0, before: async ctx => {
      await ctx.route('**/api/forecast/list*', JSONR({ matches: NFL })); await ctx.route('**/api/lab/board*', JSONR({ rows: [], at: Math.round(T0 / 1000) })); await hang(ctx) } });
    await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForTimeout(3000);
    assert.strictEqual(await p.evaluate(() => document.querySelector('[data-pdsel="when"]').value), 'tomorrow');
    assert.strictEqual(await rows(p), 15);
    const st = await p.locator('#pdStat .pd-stat').innerText();
    assert.doesNotMatch(st, /Checking|sources? delayed/i, st);
    assert.ok(await p.locator('#pdStat .pd-dot.is-busy').count(), 'a soft dot while the last source is read');
    assert.match(await p.locator('#pdStat .pd-stat').getAttribute('title'), /Reading 1 source: NBA/);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('nothing has answered after 8 s: a slow state with Try again, never more grey cards', async () => {
    const p = await B.page(1280, '', { role: 'admin', tz: 'America/New_York', clock: T0, before: async ctx => {
      await ctx.route('**/api/forecast/list*', () => {}); await ctx.route('**/api/lab/board*', () => {}) } });
    await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForTimeout(2000);
    assert.ok(await p.locator('#pdBoard .pd-skl').count(), 'cards are grey at first');
    await p.waitForTimeout(7500);
    assert.strictEqual(await p.locator('#pdBoard .pd-skl').count(), 0);
    const txt = await p.locator('#pdBoard').innerText();
    assert.match(txt, /taking longer than usual/); assert.match(txt, /Try again/);
    await p.context().close();
  });

  await t('the supported-edge help says it in short, with the working under "How it is calculated"', async () => {
    const p = await board(1280);
    if (!(await p.locator('#pg-predictions .hlp:not([hidden])').count())) { await p.locator('#pg-predictions .hlp-q').first().click(); await p.waitForTimeout(300) }
    const short = await text(p, '#pg-predictions .pd-short'); assert.match(short, /^In short: /);
    assert.strictEqual(await p.locator('#pg-predictions details.pd-how > summary').innerText(), 'How it is calculated');
    await p.context().close();
  });

  /* ---------- the record ---------- */
  for (const w of [1280, 390]) await t(`${w}px record: what each number covers, expected against actual with its range, and a computed chip`, async () => {
    const p = await recPage(w, record()); p.on('console', m => /^wide/.test(m.text()) && console.log(m.text()));
    await shot(p, `u4-record-top-${w}`, '#hsBody');
    const basis = await text(p, '#hsBody .hs-basis');
    assert.match(basis, /Hit rate covers all 133 graded picks\. Units and ROI cover the 76 picks that had a saved price\./);
    assert.match(basis, /Priced picks only: 44–32 \(58%\)\./);
    const exp = await text(p, '#hsBody .hs-exp');
    assert.match(exp, /We expected 71% \(the average chance we gave these picks\)\. Actual: 63% \(84 of 133\)\./);
    assert.match(exp, /likely between 55% and 71%\./);
    assert.strictEqual(await p.getAttribute('#hsBody .hs-chip', 'data-verdict'), 'within');
    assert.match(await text(p, '#hsBody .hs-chip'), /Within the expected range, near its edge/);
    assert.ok(await noOverflow(p)); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('record: the chip is computed (stated chances 6 points higher: "Below expectation")', async () => {
    const p = await recPage(1280, record(.06));
    assert.strictEqual(await p.getAttribute('#hsBody .hs-chip', 'data-verdict'), 'below'); assert.match(await text(p, '#hsBody .hs-chip'), /^Below expectation$/);
    await p.context().close();
  });

  for (const w of [1280, 390]) await t(`${w}px record: the calibration chart (dots sized by n, hollow under 10, focusable, with its sentence) and the numbers under it`, async () => {
    const p = await recPage(w, record());
    const dots = await p.evaluate(() => [...document.querySelectorAll('#hsBody .rel-dot')].map(g => ({ n: +g.dataset.n, r: +g.dataset.r, few: g.classList.contains('few'), tab: g.getAttribute('tabindex'), label: g.getAttribute('aria-label') })));
    assert.deepStrictEqual(dots.map(d => d.n), [55, 52, 20, 6]);
    assert.deepStrictEqual(dots.map(d => d.few), [false, false, false, true]);
    assert.ok(dots[0].r > dots[1].r && dots[1].r > dots[2].r && dots[2].r > dots[3].r, 'radius follows n');
    assert.ok(dots.every(d => d.tab === '0' && /we said \d+% on average/.test(d.label)));
    assert.match(await text(p, '#hsBody .rel figcaption'), /^Our 60–69% picks won \d+% \(n = 55\)\. Dots below the line mean we were too confident/);
    await p.locator('#hsBody .rel-dot').first().focus(); assert.ok(await p.evaluate(() => document.activeElement.classList.contains('rel-dot')));
    assert.strictEqual(await p.locator('#hsBody details.hs-nums > summary').innerText(), 'Show the numbers');
    await shot(p, `u4-record-calibration-${w}`, '#hsBody .rel');
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  for (const w of [1280, 390]) await t(`${w}px record by sport: expected and actual columns, the units basis, rows sum to the headline`, async () => {
    const p = await recPage(w, record());
    const tb = await p.evaluate(() => { const t = document.querySelector('#hs-by table'); return { head: [...t.querySelectorAll('thead th')].map(x => x.textContent), rows: [...t.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.innerText.trim())) } });
    assert.deepStrictEqual(tb.head.slice(0, 7), ['Sport', 'Graded', 'Hit–miss', 'Expected', 'Actual', 'Likely range', 'Units']);
    const won = tb.rows.reduce((a, r) => a + +r[2].split('–')[0], 0), lost = tb.rows.reduce((a, r) => a + +r[2].split('–')[1], 0);
    assert.deepStrictEqual([won, lost], [84, 49]);
    assert.deepStrictEqual(tb.rows.map(r => +r[1]), [38, 37, 31, 27], 'sorted by graded');
    const cf = tb.rows.find(r => r[0].startsWith('College football')); assert.match(cf[6], /Not tracked, no price saved/);
    const nfl = tb.rows.find(r => r[0].startsWith('NFL')); assert.match(nfl[6], /priced 7 of 37/); assert.doesNotMatch(nfl[0], /limited sample/i, 'the sample note is said once, at the top'); assert.match(await p.locator('#hs-by').innerText(), /a row under 100 graded can still swing a lot/); assert.match(nfl[5], /^\d+–\d+%/);
    await shot(p, `u4-record-bysport-${w}`, '#hsBody .hs-card:has(#hs-by)');
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  await t('Predictions "How we have done": one kind at a time (never added together), the basis line, the expectation, the chart, Expected/Actual by sport', async () => {
    const p = await recPage(1280, record(), 'predictions'); await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForTimeout(800);
    let hw = await text(p, '#pg-predictions .hw');
    // game picks first: 64 graded, 7 with a saved price
    assert.strictEqual(await p.getAttribute('#pg-predictions [data-hwkind="match"]', 'aria-checked'), 'true');
    assert.match(hw, /64 graded picks/); assert.match(hw, /Record\s*44–20/); assert.match(hw, /Units and ROI cover the 7 picks that had a saved price/); assert.match(hw, /We expected 78%/);
    assert.ok(await p.locator('#pg-predictions .hw .rel-dot').count() >= 1);
    const head = await p.evaluate(() => [...document.querySelectorAll('#pg-predictions .hw-by-t thead th')].map(x => x.textContent));
    assert.deepStrictEqual(head, ['Sport', 'Hit–miss', 'Expected', 'Actual', 'Units']);
    // player props on their own: 69 graded, every one priced; the two are never summed (76 priced in all)
    await p.click('#pg-predictions [data-hwkind="prop"]'); await p.waitForTimeout(400);
    hw = await text(p, '#pg-predictions .hw');
    assert.match(hw, /69 graded picks/); assert.doesNotMatch(hw, /\b76\b|\b133\b/);
    await p.context().close();
  });

  await t('under 25 graded the record shows Early results only: no rate, no range, no chart', async () => {
    const p = await recPage(1280, record(0, true));
    assert.match(await text(p, '#hsBody'), /Early results\./);
    assert.strictEqual(await p.locator('#hsBody .hs-exp, #hsBody .rel, #hsBody .hs-basis').count(), 0); await p.context().close();
  });

  await done(B);
})();
