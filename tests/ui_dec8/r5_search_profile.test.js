// Live review 2:25 ET item 5 and 3:50 ET item 7a: in search, "Profile" on "Lionel Messi (Argentina · F · World Cup)"
// opened the tennis player "Lionel Noviski", and other Profile links did nothing; #/search/<name> said "We can't find
// that page". Late results (Floodlight's own tennis lookup) redrew the list between the press and the release, and a
// result was found by its position in the list, so the click landed on whatever row was there now, or on nothing.
// node tests/ui_dec8/r5_search_profile.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
const MESSI = { id: '45843', type: 'player', sport: 'soccer', league: 'fifa.world', displayName: 'Lionel Messi', isActive: true, teamRelationships: [{ displayName: 'Argentina (World Cup)' }] };
async function feeds(ctx, tennisDelay) {
  await ctx.route(/site\.api\.espn\.com\/apis\/common\/v3\/search/, r => {
    const u = new URL(r.request().url()), q = (u.searchParams.get('query') || '').toLowerCase(), type = u.searchParams.get('type');
    const items = type === 'player' && /lionel|messi/.test(q) ? [MESSI] : [];
    return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ items }) });
  });
  await ctx.route('**/api/tn/search**', async r => { await new Promise(x => setTimeout(x, tennisDelay)); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ players: [{ id: '777', slug: 'noviski-lionel', name: 'Lionel Noviski', country: 'Argentina', gender: 'M' }] }) }) });
  await ctx.route(/\/api\/(bb|hk)\/search/, r => r.fulfill({ contentType: 'application/json', body: '{}' }));
}
// phones open search from the bottom bar's Search tab (Design, Dec 9); the header's search button before that
const openSearch = async (p, w) => { if (w < 900) await p.click('.flb[data-k="search"]', { timeout: 3000 }).catch(() => p.click('#tbSearch', { timeout: 3000 })).catch(() => {}) };
(async () => {
  const B = await boot();
  for (const w of [1280, 390]) await t(`${w}px: Profile on Messi opens Messi (soccer), even when tennis results arrive mid-click`, async () => {
    const p = await B.page(w, '', { before: ctx => feeds(ctx, 900) });
    await openSearch(p, w);
    await p.fill('#q', 'Lionel');
    const row = p.locator('.gs-go', { hasText: 'Lionel Messi' }).filter({ hasText: 'Profile' }).first(); await row.waitFor({ timeout: 8000 });
    const box = await row.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down();
    await p.waitForResponse(/\/api\/tn\/search/, { timeout: 8000 }); await p.waitForTimeout(400);   // the late tennis results arrive while the row is pressed
    await p.mouse.up(); await p.waitForTimeout(1500);
    const h = decodeURIComponent(await p.evaluate(() => location.hash));
    assert.match(h, /k=player&sp=soccer&id=45843|^#\/player\/soccer\/(?:[a-z0-9-]+-)?45843$/, `opened ${h}`);
    assert.ok(!/tennis|Noviski/i.test(h), `opened the tennis player: ${h}`);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  for (const w of [1280, 390]) await t(`${w}px: with every result in, a click on each Profile opens that result`, async () => {
    const p = await B.page(w, '', { before: ctx => feeds(ctx, 0) });
    await openSearch(p, w);
    await p.fill('#q', 'Lionel'); await p.waitForSelector('.gs-go:has-text("Lionel Noviski") >> nth=0', { timeout: 8000 }); await p.waitForTimeout(600);
    await p.locator('.gs-go', { hasText: 'Lionel Messi' }).filter({ hasText: 'Profile' }).first().click(); await p.waitForTimeout(1200);
    assert.match(decodeURIComponent(await p.evaluate(() => location.hash)), /k=player&sp=soccer&id=45843|^#\/player\/soccer\/(?:[a-z0-9-]+-)?45843$/);
    await p.context().close();
  });
  for (const w of [1280, 390]) await t(`${w}px: #/search/<name> opens search with that name, not "We can't find that page"`, async () => {
    const p = await B.page(w, '#/search/Lionel%20Messi', { before: ctx => feeds(ctx, 0) });
    await p.waitForTimeout(1500);
    assert.ok(!/can.t find/i.test(await p.evaluate(() => document.body.innerText)), 'the not-found page shows');
    assert.strictEqual(await p.inputValue('#q'), 'Lionel Messi');
    await p.waitForSelector('.gs-go:has-text("Lionel Messi") >> nth=0', { timeout: 8000 });
    assert.ok(await p.locator('.gs-go', { hasText: 'Lionel Messi' }).filter({ hasText: 'Profile' }).first().first().isVisible(), 'the results are not showing');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  done(B);
})();
