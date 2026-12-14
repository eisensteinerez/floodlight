// Live review (Dec 8, 10 AM), part A: no contradictory "delayed" states, no endless skeletons, a Prop Explorer that
// stays readable when a source fails and has its own address, and the ESPN requests that answered HTTP 400.
// Run: node tests/ui_dec8/review_a.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png') }) };
const never = () => new Promise(() => {});
const TZ = 'America/New_York', et = (mo, d, h, mi = 0) => Date.UTC(2026, mo - 1, d, h + 5, mi);
let tid = 100; const team = name => ({ id: String(++tid), displayName: name, shortDisplayName: name, abbreviation: name.slice(0, 3).toUpperCase(), color: '335577' });
const match = (id, slug, state, t) => [slug, { id, date: new Date(t).toISOString(), season: { slug: '' },
  competitions: [{ id, date: new Date(t).toISOString(), venue: { fullName: 'Stadium' }, broadcasts: [],
    competitors: [{ homeAway: 'home', team: team('Home ' + id), score: state === 'pre' ? '' : '1' }, { homeAway: 'away', team: team('Away ' + id), score: state === 'pre' ? '' : '0' }],
    status: { displayClock: '', type: { state, completed: false, shortDetail: '3:00 PM', description: 'Scheduled' } } }] }];
const GAMES = [...Array.from({ length: 30 }, (_, i) => match('c' + i, 'eng.2', 'pre', et(12, 8, 14 + i % 3))), ...Array.from({ length: 27 }, (_, i) => match('u' + i, 'uefa.champions', 'pre', et(12, 8, 12 + i % 4)))];
const ymd = x => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(x).replace(/-/g, '');
// some leagues answer (57 matches), every other league's scoreboard fails; `none`: every league fails
const soccer = none => async ctx => ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/[^/]+\/scoreboard/, r => {
  const u = new URL(r.request().url()), slug = /soccer\/([^/]+)\/scoreboard/.exec(u.pathname)[1], d = u.searchParams.get('dates');
  if (none || !['eng.2', 'uefa.champions'].includes(slug)) return r.fulfill({ status: 503, body: '' });
  const events = GAMES.filter(([sl, e]) => sl === slug && (!d || ymd(Date.parse(e.date)) === d)).map(([, e]) => e);
  return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events, leagues: [{ abbreviation: slug }] }) }) });
const visible = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length && !e.closest('[hidden]')), sel);

// Prop Explorer: the provider answered, but every line is held back because the league schedule did not load
const NOW = Date.UTC(2026, 11, 8, 19, 41);
const HELD = Array.from({ length: 156 }, (_, i) => ({ mid: 'mk' + i, player: 'Held Player ' + i, k: 'pts', label: 'Points', line: 20.5, side: 'over', status: 'provider_unavailable',
  reason: 'league schedule did not load', message: 'Data source temporarily unavailable', start: new Date(NOW + 3 * 36e5).toISOString() }));
const heldBoard = ctx => ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport');
  r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sport: sp, verified: true, rows: [], removed: sp === 'nba' ? HELD : [], checked: 156, at: Math.round(NOW / 1000) }) }) });

let B;
(async () => {
  B = await boot();

  /* 1. one league late while 57 matches show: no "Nothing has loaded yet", no header notice; the list keeps its stamp */
  for (const w of [1280, 390]) await t(`${w} soccer with some leagues late and 57 matches on screen: no contradictory "delayed" states`, async () => {
    const p = await B.page(w, '#/soccer', { sport: 'soccer', tz: TZ, clock: et(12, 8, 9, 41), before: soccer(false) });
    await p.waitForFunction(() => document.querySelectorAll('#list [data-ev]').length >= 20, null, { timeout: 15000 }); await p.waitForTimeout(1500);
    await shot(p, `review-a-soccer-some-late-${w}`);
    assert.ok(await p.evaluate(() => window.flFeeds.bad().length > 0), 'the test needs a failing league');
    assert.ok(!(await visible(p, '#flDelay')), 'the delayed line shows above a full list');
    assert.ok(!/Nothing has loaded yet/.test(await p.evaluate(() => document.body.innerText)), '"Nothing has loaded yet" above 57 matches');
    assert.ok(!(await visible(p, '#syncWarn')), 'the header says "Some data delayed" though this page has its data');
    assert.match(await p.locator('#listCount').innerText(), /Updated \d{1,2}:\d\d/);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('1280 soccer with every league failing: the line says nothing loaded, with Try again, and the header notice shows', async () => {
    const p = await B.page(1280, '#/soccer', { sport: 'soccer', tz: TZ, clock: et(12, 8, 9, 41), before: soccer(true) });
    await p.waitForFunction(() => !document.getElementById('flDelay')?.hidden, null, { timeout: 15000 }); await p.waitForTimeout(800);
    assert.match(await p.locator('#flDelay').innerText(), /delayed\. Nothing has loaded yet\.[\s\S]*Try again/);
    assert.ok(await visible(p, '#syncWarn'), 'no header notice while the page has nothing');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  /* 2. Home "Hot right now" and the Lab's "Start with tonight's hottest": an empty state with a way on after 8 s */
  await t('1280 Home with the lines never answering: no skeleton after 8 s, one panel with a way into the Lab and Try again', async () => {
    const p = await B.page(1280, '', { role: 'admin', clock: Date.now(), before: ctx => ctx.route(/\/api\/(markets|lab\/board|dfs|props)/, never) });
    await p.evaluate(() => window.flHub.show()); await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => document.querySelectorAll('.hm-pl .skl').length > 0), 'expected the skeleton first');
    await p.clock.fastForward(8500); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const h = document.querySelector('.hm-pl'); return { skl: h.querySelectorAll('.skl').length, txt: h.innerText, link: !!h.querySelector('[data-shell="lab"].bt'), retry: !!h.querySelector('[data-hubretry="heat"]'), hot: document.getElementById('hub').innerText } });
    assert.strictEqual(r.skl, 0, 'still grey: ' + r.txt); assert.match(r.txt, /taking longer than usual/); assert.match(r.txt, /Lines usually go up in the morning/); assert.ok(r.link, 'no link to the Lab'); assert.ok(r.retry, 'no Try again');
    assert.doesNotMatch(r.hot, /No hot reads/, 'a second empty card for the same missing lines');
    await shot(p, 'review-a-home-hot-empty-1280'); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  for (const w of [1280, 390]) await t(`${w} Lab "Start with tonight's hottest" with the lines never answering: a slow state with Try again after 8 s (audit L3: not "No hot reads", which reads as an empty day)`, async () => {
    const p = await B.page(w, '#/lab', { role: 'admin', clock: Date.now(), before: ctx => ctx.route(/\/api\/(markets|lab\/board|dfs|props)/, never) });
    await p.waitForSelector('#labStart', { timeout: 10000 });
    await p.clock.fastForward(8500); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const h = document.getElementById('labStart'); return { skl: h.querySelectorAll('.skl').length, txt: h.innerText, btn: !!h.querySelector('[data-labtool="props"]') } });
    assert.strictEqual(r.skl, 0, 'still grey: ' + r.txt); assert.match(r.txt, /taking longer than expected/); assert.ok(!/No hot reads/.test(r.txt), 'a silent source is not an empty day'); assert.ok(r.btn, 'no way to Prop Explorer'); assert.ok(await p.evaluate(() => !!document.querySelector('#labStart [data-labretry]')), 'no Try again');
    await shot(p, `review-a-lab-start-empty-${w}`); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  /* 3. the Prop Board (labboard.js, which replaced Prop Explorer's table): 156 held lines are one line, opened on
     request; a row opens the player; no stale name; an address */
  await t('1280 Prop Board with 156 lines held back: one friendly line, closed; a row opens the player', async () => {
    const p = await B.page(1280, '#/lab/explorer?sport=nba', { role: 'admin', clock: NOW, before: async ctx => { await heldBoard(ctx); await ctx.addInitScript(() => localStorage.setItem('fl.labTour', '"done"')) } });
    await p.waitForSelector('.pb-gone', { timeout: 15000 }); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const d = document.querySelector('.pb-gone'); return { open: d.open, sum: d.querySelector('summary').innerText, reasons: (document.getElementById('pbGone').innerText.match(/league schedule did not load/g) || []).length } });
    assert.strictEqual(r.open, false, 'the list of held lines is open by itself');
    assert.match(r.sum, /156 lines hidden while schedules reload/);
    assert.ok(r.reasons <= 1, `the reason is repeated ${r.reasons} times`);
    await shot(p, 'review-a-explorer-held-1280');
    await p.locator('.pb-gone summary').click(); await p.waitForTimeout(200);
    assert.ok(await p.evaluate(() => document.querySelector('.pb-gone').open), 'the summary does not open the list');
    await p.locator('[data-pbgone]').first().click(); await p.waitForTimeout(800);
    assert.match(await p.locator('#labWsT').innerText(), /Held Player 0/, 'the row did not open its player');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('1280 Prop Board: a typed player name is not kept for the next visit, and the address carries the view', async () => {
    const p = await B.page(1280, '#/lab/explorer?sport=nba&stat=%22pts%22&side=over', { role: 'admin', clock: NOW, before: async ctx => { await heldBoard(ctx);
      await ctx.addInitScript(() => { localStorage.setItem('fl.labTour', '"done"'); if (!sessionStorage.getItem('px.seeded')) { sessionStorage.setItem('px.seeded', '1'); localStorage.setItem('fl.px', JSON.stringify({ sport: 'nba', q: 'Old Search Name' })) } }) } });
    await p.waitForSelector('#pbQ', { timeout: 15000 }); await p.waitForTimeout(500);
    assert.strictEqual(await p.inputValue('#pbQ'), '', 'an old player name came back');
    assert.ok(!/Old Search Name/.test(await p.evaluate(() => document.querySelector('.pb').innerText)), 'a chip for the old name');
    const f = await p.evaluate(() => window.flBoard.state.f); assert.strictEqual(f.side, 'over'); assert.strictEqual(f.sport, 'nba'); assert.strictEqual(f.stat, 'pts');
    // side is a multi-select group: in the v4 toolbar it sits under Filters (the prototype's filter row). Over off, Under on
    await p.click('[data-pbdd="more"]'); assert.ok(await p.$eval('[data-pbm="side"][value="over"]', i => i.checked), 'the address set Over');
    await p.uncheck('[data-pbm="side"][value="over"]'); await p.check('[data-pbm="side"][value="under"]'); await p.waitForTimeout(300);
    assert.match(await p.evaluate(() => location.hash), /^#\/lab\/explorer\?.*side=under/);
    assert.doesNotMatch(await p.evaluate(() => location.hash), /side=over/);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  /* 7. the requests ESPN answered with HTTP 400 */
  await t('ESPN: the football schedule asks football/nfl, and a match from the all-competitions list asks no "all" table', async () => {
    const asked = [];
    const p = await B.page(1280, '#/football', { sport: 'football', before: ctx => ctx.on('request', r => { const u = r.url(); if (/espn\.com/.test(u)) asked.push(u) }) });
    await p.waitForTimeout(2500);
    assert.deepStrictEqual(asked.filter(u => /\/sports\/(nfl|college-football)\/scoreboard/.test(u)), [], 'a scoreboard path without its sport');
    assert.ok(asked.some(u => /\/sports\/football\/nfl\/scoreboard/.test(u)), 'the NFL schedule was not asked for');
    await p.evaluate(() => { setSport('soccer') }); await p.waitForTimeout(1500);
    await p.evaluate(() => { const e = { id: 'x1', slug: 'all', date: new Date(), home: { id: '1', name: 'A' }, away: { id: '2', name: 'B' } }; S.tab = 'table'; document.body.insertAdjacentHTML('beforeend', '<div id="tbl"></div>'); return loadTable(e) });
    await p.waitForTimeout(500);
    assert.deepStrictEqual(asked.filter(u => /soccer\/all\/standings/.test(u)), [], 'asked ESPN for the "all" table');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await done(B);
})();
