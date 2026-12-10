// Live review 5:40 ET (Dec 8), items 3 and 4. Opening a player profile by its address (#/go/k=player&sp=basketball&id=…)
// asked ESPN for basketball/nba/scoreboard?dates=A-B (a date range for the date strip), which ESPN now answers 400,
// and every page load asked /api/fm/league (FotMob, the Israeli league) even where no soccer shows, while the server was
// resting that source (503). Now the strip asks one day per request, FotMob is read only on the Soccer page, and once the
// server says it is resting this browser does not ask again until then, across reloads.
// Run: node tests/ui_dec8/s3_player_url_requests.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const ADDR = '#/go/' + new URLSearchParams({ k: 'player', sp: 'basketball', id: '1966', t: 'LeBron James', 'a.bbplayer': '1966', 'a.bbl': 'nba' });

const watch = hits => async ctx => {
  ctx.on('request', r => { const u = r.url(); if (/scoreboard\?/.test(u) || /\/api\/fm\/league\?/.test(u)) hits.push(u) });
  await ctx.route(/\/api\/fm\/league\?/, r => r.fulfill({ status: 503, contentType: 'application/json', headers: { 'Retry-After': '1800' },
    body: JSON.stringify({ error: 'unavailable', detail: 'FotMob is resting', retryAfter: 1800 }) }));
};
const range = u => /dates=\d{8}-\d{8}/.test(u);

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w}: a player profile opened by its address asks ESPN no date range and FotMob nothing`, async () => {
      const hits = [];
      const p = await B.page(w, ADDR, { before: watch(hits) });
      await p.waitForTimeout(4000);
      const bad = hits.filter(range), fm = hits.filter(u => /\/api\/fm\/league/.test(u));
      assert.deepStrictEqual(bad, [], 'date ranges ESPN refuses: ' + bad.join(', '));
      assert.deepStrictEqual(fm, [], 'FotMob asked on a basketball profile: ' + fm.join(', '));
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await p.context().close();
    });
  }
  await t('1280: Soccer asks FotMob once; after a 503 with Retry-After a reload asks nothing until then', async () => {
    const hits = [];
    const p = await B.page(1280, '#/soccer', { sport: 'soccer', before: watch(hits) });
    await p.waitForTimeout(3000);
    const first = hits.filter(u => /\/api\/fm\/league/.test(u)).length;
    assert.strictEqual(first, 1, `FotMob requests on Soccer: ${first}`);
    await p.reload(); await p.waitForTimeout(3000);
    const after = hits.filter(u => /\/api\/fm\/league/.test(u)).length;
    assert.strictEqual(after, 1, `FotMob asked again after the reload while resting: ${after}`);
    await p.context().close();
  });
  await t('1280: going from Basketball to Soccer reads the league then', async () => {
    const hits = [];
    const p = await B.page(1280, '#/basketball', { sport: 'basketball', before: watch(hits) });
    await p.waitForTimeout(2500);
    assert.strictEqual(hits.filter(u => /\/api\/fm\/league/.test(u)).length, 0, 'FotMob asked on Basketball');
    await p.evaluate(() => { location.hash = '#/soccer' }); await p.waitForTimeout(2500);
    assert.strictEqual(hits.filter(u => /\/api\/fm\/league/.test(u)).length, 1, 'FotMob not asked on arriving at Soccer');
    await p.context().close();
  });
  // Dec 9 sweep: the Soccer chip changes the address with history.pushState, which fires no hashchange, so arriving
  // at Soccer from another sport never read FotMob (the Israeli league stayed empty until a reload)
  for (const w of [1280, 390]) await t(`${w}: from Basketball, the Soccer chip reads FotMob once`, async () => {
    const hits = [];
    const p = await B.page(w, '#/basketball', { before: async ctx => { ctx.on('request', r => { if (/\/api\/fm\/league\?/.test(r.url())) hits.push(r.url()) }) } });
    await p.waitForTimeout(2000);
    assert.strictEqual(hits.length, 0, 'FotMob asked on Basketball');
    await p.evaluate(() => document.querySelector('button[data-sport="soccer"]').click()); await p.waitForTimeout(2500);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/soccer');
    assert.ok(hits.length >= 1, 'FotMob not asked on arriving at Soccer by its chip');
    await p.context().close();
  });
  // live review of v1.75: Home with Soccer remembered asked FotMob on every first load (a 503 while FotMob rests us)
  for (const h of ['', '#/']) await t(`1280: Home (${h || 'bare address'}) with Soccer remembered asks FotMob nothing`, async () => {
    const hits = [];
    const p = await B.page(1280, h, { sport: 'soccer', before: async ctx => { ctx.on('request', r => { if (/\/api\/fm\//.test(r.url())) hits.push(r.url()) }) } });
    await p.waitForTimeout(4000);
    assert.deepStrictEqual(hits, []);
    await p.context().close();
  });
  await done(B);
})();
