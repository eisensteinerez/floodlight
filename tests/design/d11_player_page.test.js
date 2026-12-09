// Erez's list, item 1: a player is a full page with a clean address. Opening a player gives #/player/<league>/<name>-<id>
// (no #/go/… string); on a wide screen the profile takes the whole stage instead of a side drawer; Back and the close
// button return to the page it was opened from; the address opens the same player when loaded cold; a search result
// for a player writes the same address.
// Run: node tests/design/d11_player_page.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const NOW = Date.UTC(2026, 11, 8, 19, 41), D = 864e5;
const bio = { athlete: { id: '1966', displayName: 'LeBron James', firstName: 'LeBron', lastName: 'James', position: { abbreviation: 'F' }, team: { id: '13', displayName: 'Los Angeles Lakers', abbreviation: 'LAL' }, jersey: '23', headshot: { href: '' } } };
const gamelog = vals => ({ labels: ['MIN', 'PTS', 'REB', 'AST'], events: Object.fromEntries(vals.map((_, i) => ['g' + i, { gameDate: new Date(NOW - (i + 2) * D).toISOString(), atVs: i % 2 ? '@' : 'vs', opponent: { abbreviation: 'OPP' }, gameResult: 'W', score: '110-100' }])),
  seasonTypes: [{ displayName: '2025-26 Regular Season', categories: [{ type: 'event', events: vals.map((v, i) => ({ eventId: 'g' + i, stats: [String(34 - (i % 4)), String(v), '7', '8'] })) }] }] });
const stub = async ctx => {
  await ctx.route(/athletes\/1966\/gamelog/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(gamelog([28, 22, 31, 19, 27, 24, 30, 21, 26, 29])) }));
  await ctx.route(/athletes\/1966(\?|$)/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(bio) }));
  await ctx.route(/athletes\/1966\/(stats|splits)/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
};
const open = (B, w, hash = '#/basketball') => B.page(w, hash, { clock: NOW, tz: 'America/New_York', before: stub });
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) await t(`${w}: opening a player gives a clean address and a full page; Back returns to Basketball`, async () => {
    const p = await open(B, w); await p.waitForTimeout(800);
    await p.evaluate(() => openBbPlayer('1966', 'nba')); await p.waitForFunction(() => /LeBron/.test(document.querySelector('#sheet')?.textContent || ''), null, { timeout: 8000 }); await p.waitForTimeout(600);
    await shot(p, `player-page-${w}`);
    if (SHOTS === 'before') return p.context().close();
    assert.strictEqual(await p.evaluate(() => location.hash), '#/player/nba/lebron-james-1966');
    assert.match(await p.title(), /^LeBron James · Floodlight/);
    const r = await p.evaluate(() => { const sh = document.getElementById('sheet').getBoundingClientRect(); return { stage: document.querySelector('.shell').classList.contains('stage'), w: sh.width, vw: innerWidth, expand: [...document.querySelectorAll('#sheet [data-act="expand"]')].filter(b => b.offsetParent).length, doc: document.documentElement.scrollWidth } });
    if (w >= 821) { assert.ok(r.stage, 'a wide screen gives the player the whole stage'); assert.ok(r.w > r.vw * .7, `the profile is ${r.w}px of ${r.vw}`) }
    assert.strictEqual(r.expand, 0, 'no "Open full player page" or expand button: it is already the full page');
    assert.ok(r.doc <= r.vw, 'nothing wider than the screen');
    await p.goBack(); await p.waitForTimeout(500);
    const b = await p.evaluate(() => ({ h: location.hash, open: S.stack.length, stage: document.querySelector('.shell').classList.contains('stage') }));
    assert.strictEqual(b.h, '#/basketball'); assert.strictEqual(b.open, 0, 'Back closes the player'); assert.ok(!b.stage);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  if (SHOTS === 'before') return done(B);
  await t('the close button puts back the address the player was opened from', async () => {
    const p = await open(B, 1280); await p.waitForTimeout(800);
    await p.evaluate(() => openBbPlayer('1966', 'nba')); await p.waitForFunction(() => location.hash.startsWith('#/player/'), null, { timeout: 8000 });
    await p.evaluate(() => closeSheet()); await p.waitForTimeout(400);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/basketball'); await p.context().close();
  });
  await t('the address opens the same player when loaded cold, and names it from the page', async () => {
    const p = await open(B, 1280, '#/player/nba/lebron-james-1966');
    await p.waitForFunction(() => S.stack?.some(v => v.type === 'bbplayer' && v.id === '1966'), null, { timeout: 12000 });
    await p.waitForTimeout(800);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/player/nba/lebron-james-1966');
    assert.ok(await p.evaluate(() => document.querySelector('.shell').classList.contains('stage')));
    assert.strictEqual(await p.$('#pg-notfound:not([hidden])'), null, 'not the "can\'t find that page" page');
    await p.context().close();
  });
  await t('addresses for each sport, and a search result for a player writes the clean one', async () => {
    const p = await open(B, 1280); await p.waitForTimeout(600);
    const r = await p.evaluate(() => ({
      nba: flRoutes.playerHrefOf({ kind: 'player', sp: 'basketball', id: '1966', title: 'LeBron James', attrs: { bbplayer: '1966', bbl: 'nba' } }),
      nfl: flRoutes.playerHrefOf({ kind: 'player', sp: 'football', id: '3139477', title: 'Patrick Mahomes', attrs: { fbplayer: '3139477', fbl: 'nfl' } }),
      soc: flRoutes.playerHrefOf({ kind: 'player', sp: 'soccer', id: '231388', title: 'Kylian Mbappé', attrs: { player: '231388' } }),
      ufc: flRoutes.playerHrefOf({ kind: 'fighter', sp: 'ufc', id: '2335639', title: 'Jon Jones', attrs: { ufcfighter: '2335639' } }),
      fs: flRoutes.playerHrefOf({ kind: 'player', sp: 'basketball', id: 'fs9', title: 'Someone', attrs: { bbfsplayer: '9', bbl: 'fsany' } }),
      back: flRoutes.playerItem('#/player/nhl/connor-mcdavid-3895074'), bad: flRoutes.playerItem('#/player/zzz/x-1') }));
    assert.strictEqual(r.nba, '#/player/nba/lebron-james-1966'); assert.strictEqual(r.nfl, '#/player/nfl/patrick-mahomes-3139477');
    assert.strictEqual(r.soc, '#/player/soccer/kylian-mbappe-231388'); assert.strictEqual(r.ufc, '#/player/ufc/jon-jones-2335639');
    assert.strictEqual(r.fs, '', 'players without an ESPN id keep the search address');
    assert.deepStrictEqual(r.back, { kind: 'player', sp: 'hockey', id: '3895074', title: 'Connor Mcdavid', attrs: { hkplayer: '3895074', hkl: 'nhl' } }); assert.strictEqual(r.bad, null);
    await p.context().close();
  });
  await done(B);
})();
