// U2 (Dec 8 review): no placeholder left on screen, no silent failure, no giant "Loading…", no blank Plans page.
// Run: node tests/ui_dec8/u2_states.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png') }) };
const PLACEHOLDER = () => ({ left: [...document.querySelectorAll('.hm-load,.hm-skl,[aria-busy="true"]')].filter(e => e.getClientRects().length && !e.closest('[hidden]')).length,
  text: (document.body.innerText.match(/Reading today|Finding the best edge|Loading the latest moves/g) || []).length });
const never = () => new Promise(() => {});
const ESPN_NBA = /site\.api\.espn\.com\/apis\/site\/v2\/sports\/basketball\/nba\/scoreboard/;
const ESPN_TABLE = /site\.api\.espn\.com\/apis\/v2\/sports\/soccer\/[^/]+\/standings/;
const ESPN_NHL = /site\.api\.espn\.com\/apis\/site\/v2\/sports\/hockey\/nhl\/scoreboard/;

(async () => {
  const B = await boot();

  /* 1a. Home settles: nothing left loading after idle + 15 s, and with every /api call held back, each module says so by 13 s */
  for (const w of [1280, 390]) await t(`${w}px Home: no placeholder after load, idle and 15 s`, async () => {
    const p = await B.page(w, '', { role: 'admin' }); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(15000);
    assert.deepStrictEqual(await p.evaluate(PLACEHOLDER), { left: 0, text: 0 }); await shot(p, `u2-home-${w}`); await p.context().close();
  });
  await t('1280px Home with /api held back: every module shows its slow state with "Try again" by 13 s', async () => {
    const p = await B.page(1280, '', { role: 'admin', clock: Date.now(), before: ctx => ctx.route(/\/api\/(?!me\b|version|plans|t$)/, never) });
    await p.clock.fastForward(13000); await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({ ...(() => { const l = [...document.querySelectorAll('.hm-load,.hm-skl')].filter(e => e.getClientRects().length); return { skl: l.length } })(), slow: document.querySelectorAll('.hm-slow').length,
      retry: [...document.querySelectorAll('.hm-slow button')].filter(b => /Try again/.test(b.textContent)).length }));
    assert.strictEqual(r.skl, 0, 'a skeleton is still on screen: ' + JSON.stringify(r)); assert.ok(r.slow > 0 && r.retry > 0, JSON.stringify(r)); await p.context().close();
  });

  /* 1b. Forced failures are seen once, plainly, with a retry, and never retried in a storm */
  /* Since Live review A (Dec 8) the header notice is for the page you are looking at, and since Dec 8 (s3) FotMob is read
     only on Soccer: so this runs on Basketball, where the failing NBA scores show, and checks FotMob once on Soccer. */
  await t('1280px three failing sources and a hanging one: "Some data delayed" in the header, plain words, one request per "Try again", at most 2 retries a minute', async () => {
    const hits = { fm: 0, nba: 0, table: 0 };
    const p = await B.page(1280, '#/basketball', { role: 'admin', clock: Date.now(), before: async ctx => {
      await ctx.route('**/api/fm/league*', r => { hits.fm++; r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"upstream 401"}' }) });
      await ctx.route(ESPN_NBA, r => { hits.nba++; r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"code":400,"message":"Failed to get events"}' }) });
      await ctx.route(ESPN_TABLE, r => { hits.table++; r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"code":400}' }) });
      await ctx.route(ESPN_NHL, never) } });
    await p.clock.fastForward(9000); await p.waitForTimeout(1000);
    const warn = p.locator('#syncWarn'); assert.ok(await warn.isVisible(), 'the header says nothing about the failures');
    assert.match(await warn.innerText(), /Some data delayed/);
    await warn.click(); await p.waitForSelector('#feedPop:not([hidden])', { timeout: 2000 });
    const pop = await p.locator('#feedPop').innerText(); assert.match(pop, /Some data is delayed/); assert.match(pop, /NBA scores/);
    assert.ok(!(await p.evaluate(() => document.documentElement.outerHTML.includes('upstream 401'))), 'raw "upstream 401" text is in the page');
    await shot(p, 'u2-header-popover-1280');
    const before = { ...hits }; await p.clock.fastForward(60000); await p.waitForTimeout(800);
    assert.ok(hits.fm - before.fm <= 2 && hits.nba - before.nba <= 2, `retry storm in 60 s: ${JSON.stringify(before)} -> ${JSON.stringify(hits)}`);
    const n0 = hits.nba; await p.locator('#feedPop [data-feedretry="espn:basketball/nba/scoreboard"]').click(); await p.waitForTimeout(1500);
    assert.strictEqual(hits.nba - n0, 1, '"Try again" should send exactly one request');
    assert.strictEqual(hits.fm, 0, 'FotMob was asked off the Soccer page');
    await p.evaluate(() => { setSport('soccer'); window.flRoutes?.sportChosen(); openLeague('eng.1') }); await p.waitForTimeout(1500);   // as the Soccer chip does
    assert.ok(hits.fm >= 1 && hits.fm <= 3, `FotMob on Soccer: ${hits.fm} requests`);
    assert.ok(await p.evaluate(() => window.flFeeds.bad().some(r => r.id === 'api:fm')), 'the failed FotMob read is not listed');
    assert.match(await p.locator('#sheet').innerText(), /League table unavailable right now/, 'the league table says it failed, not that the league has none');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  /* 4b. The player heading while loading */
  for (const w of [1280, 390]) await t(`${w}px player panel while loading: no "Loading…" heading, normal title size, inside the panel, a failure card after 12 s`, async () => {
    const p = await B.page(w, '', { role: 'admin', clock: Date.now(), before: ctx => ctx.route(/athletes\/1966/, never) });
    await p.evaluate(() => { window.flHub?.hide(); setSport('basketball'); openBbPlayer('1966', 'nba') }); await p.waitForTimeout(700);
    const h = await p.evaluate(() => { const s = document.getElementById('sheet'), m = document.createElement('div'); m.style.fontSize = 'var(--title-dense)'; document.body.appendChild(m); const tok = parseFloat(getComputedStyle(m).fontSize) || 48; m.remove();
      const hs = [...s.querySelectorAll('h1,h2,h3')].filter(e => e.getClientRects().length), sr = s.getBoundingClientRect();
      return { loading: hs.filter(e => /Loading…/.test(e.textContent)).length, big: hs.filter(e => parseFloat(getComputedStyle(e).fontSize) > tok + 0.5).map(e => e.className + ' ' + getComputedStyle(e).fontSize),
        out: hs.filter(e => { const r = e.getBoundingClientRect(); return r.right > sr.right + 1 || r.left < sr.left - 1 }).length, busy: s.getAttribute('aria-busy') } });
    await shot(p, `u2-player-loading-${w}`);
    assert.deepStrictEqual({ loading: h.loading, big: h.big, out: h.out }, { loading: 0, big: [], out: 0 }, JSON.stringify(h)); assert.strictEqual(h.busy, 'true', 'the panel is not marked busy');
    await p.clock.fastForward(12500); await p.waitForTimeout(600);
    const txt = await p.locator('#sheet').innerText(); assert.match(txt, /We couldn.t load this player/); assert.match(txt, /Try again/); await p.context().close();
  });
  await t('1280px a player opened from a row or a search result shows the name at once', async () => {
    const p = await B.page(1280, '', { role: 'admin', before: ctx => ctx.route(/athletes\/1966/, never) });
    // the stand-in feeds have no player search, so press the same kind of button search.js presses for a player result
    await p.evaluate(() => { window.flHub?.hide(); setSport('basketball'); const b = document.createElement('button'); b.type = 'button'; b.hidden = true;
      Object.assign(b.dataset, { bbplayer: '1966', bbl: 'nba', hint: 'LeBron James' }); document.body.appendChild(b); b.click(); b.remove() });
    await p.waitForTimeout(700);
    assert.match(await p.locator('#sheet h3.pfh-name').first().innerText({ timeout: 5000 }), /LeBron James/); await p.context().close();
  });

  /* 4c. Plans: a heading and a card, or the error card, within 12 s; never an empty or endless "Loading plans…" */
  for (const w of [1280, 390]) for (const how of ['direct', 'click', 'hanging']) await t(`${w}px #/pricing signed in (${how}): heading and plan or error card within 12 s`, async () => {
    const p = await B.page(w, how === 'direct' ? '#/pricing' : '', { role: 'admin', clock: Date.now(), before: how === 'hanging' ? ctx => ctx.route('**/api/plans', never) : null });
    if (how !== 'direct') await p.evaluate(() => window.flPages.show('pricing'));
    await p.clock.fastForward(12500); await p.waitForTimeout(700);
    const r = await p.evaluate(() => { const el = document.getElementById('pg-pricing'); return { h: !!el?.querySelector('h1'), cards: el?.querySelectorAll('.pp-plan').length || 0, err: /didn.t load/.test(el?.innerText || ''), wide: document.documentElement.scrollWidth > innerWidth + 1 } });
    if (how === 'direct') await shot(p, `u2-pricing-${w}`);
    assert.ok(r.h && (r.cards > 0 || r.err), JSON.stringify(r)); assert.ok(!r.wide, 'sideways scroll'); await p.context().close();
  });
  await done(B);
})();
