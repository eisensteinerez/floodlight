// Prompt 5: the five predictors answer {ready: false, reason} instead of guessing from league averages, the page says
// "Not enough data to predict yet", and an idle tab asks for each thing at most once a minute (the version every
// 5 minutes) and nothing at all while it is hidden.
// Run: node tests/ui_dec8/p5_data.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const NOW = Date.UTC(2026, 11, 8, 19, 41);

let B;
(async () => {
  B = await boot();

  await t('the five predictors say why they are not ready, and keep the intended fallbacks', async () => {
    const p = await B.page(1280, '#/', { clock: NOW });
    await p.waitForFunction(() => typeof bbPredict === 'function' && typeof fbPredict === 'function' && typeof hkPredict === 'function' && typeof bsPredict === 'function' && typeof predict === 'function', null, { timeout: 20000 });
    const r = await p.evaluate(() => {
      const out = {}, R = P => P.ready ? 'ready' : P.reason;
      // soccer
      const sf = window.standingsFor, slug = 'eng.1', ev = (h, a, x = {}) => ({ id: 'p5' + h + a, slug, src: 'espn', home: { id: h, ...(x.home || {}) }, away: { id: a, ...(x.away || {}) } });
      const tbl = { h: { gp: 15, gf: 31, ga: 14 }, a: { gp: 15, gf: 19, ga: 22 } };
      window.standingsFor = () => null; out.socLoading = R(predict(ev('h', 'a')));
      window.standingsFor = () => ({}); S.standFail[slug] = Date.now(); out.socFailed = R(predict(ev('h', 'a'))); delete S.standFail[slug];
      window.standingsFor = () => tbl; out.socMissing = R(predict(ev('h', 'zz'))); out.socOk = R(predict(ev('h', 'a')));
      window.standingsFor = () => ({}); out.socCupNothing = R(predict(ev('x', 'y')));
      out.socCupForm = R(predict(ev('x', 'y', { home: { form: 'WWDLW' }, away: { form: 'LLDWL' } })));   // kept: a cup with form predicts
      window.standingsFor = sf;
      // basketball
      const bb = S.bb.stand.nba, bm = window.bbMarket; window.bbMarket = () => ({ pH: null, spread: null, total: null });
      delete S.bb.stand.nba; out.bbLoading = R(bbPredict({ id: 'b1', lg: 'nba', home: { id: '1' }, away: { id: '2' } }));
      S.bb.stand.nba = { groups: [], at: Date.now(), failed: true }; out.bbFailed = R(bbPredict({ id: 'b1', lg: 'nba', home: { id: '1' }, away: { id: '2' } }));
      S.bb.stand.nba = { groups: [{ name: 'E', rows: [{ id: '1', gp: 20, ppg: 118, oppg: 109 }] }], at: Date.now() };
      out.bbMissing = R(bbPredict({ id: 'b1', lg: 'nba', home: { id: '1' }, away: { id: '2' } }));
      window.bbMarket = () => ({ pH: .6, spread: null, total: null }); out.bbMarketOnly = R(bbPredict({ id: 'b1', lg: 'nba', home: { id: '1' }, away: { id: '2' } }));
      window.bbMarket = () => ({ pH: null, spread: null, total: null });
      out.bbPane = bbPredPane({ e: { id: 'b1', lg: 'nba', home: { id: '1', name: 'A' }, away: { id: '2', name: 'B' }, state: 'pre' }, loaded: true });
      window.bbMarket = bm; S.bb.stand.nba = bb;
      // hockey
      const hk = S.hk.stand.nhl, hm = window.hkMarket; window.hkMarket = () => ({ pH: null, total: null, n: 0, src: '' });
      S.hk.stand.nhl = { groups: [], at: Date.now(), failed: true }; out.hkFailed = R(hkPredict({ id: 'h1', lg: 'nhl', home: { id: '10' }, away: { id: '20' } }));
      S.hk.stand.nhl = { groups: [{ name: 'A', rows: [{ id: '10', gp: 25, gf: 88, ga: 66 }] }], at: Date.now() };
      out.hkMissing = R(hkPredict({ id: 'h1', lg: 'nhl', home: { id: '10' }, away: { id: '20' } }));
      window.hkMarket = hm; S.hk.stand.nhl = hk;
      // football
      const fb = S.fb.stand.nfl;
      S.fb.stand.nfl = Object.assign([], { failed: true }); out.fbFailed = R(fbPredict({ id: 'f1', lg: 'nfl', home: { id: '21' }, away: { id: '6' } }));
      S.fb.stand.nfl = []; out.fbNothing = R(fbPredict({ id: 'f1', lg: 'nfl', home: { id: '21' }, away: { id: '6' } }));
      out.fbRecord = R(fbPredict({ id: 'f1', lg: 'nfl', home: { id: '21', record: '9-3' }, away: { id: '6', record: '5-7' } }));   // kept: 'record'
      S.fb.stand.nfl = fb;
      // baseball
      const bs = S.bsb.stand.mlb;
      delete S.bsb.stand.mlb; out.bsLoading = R(bsPredict({ id: 's1', lg: 'mlb', home: { id: 147 }, away: { id: 111 } }, {}));
      S.bsb.stand.mlb = Object.assign([], { failed: true }); out.bsFailed = R(bsPredict({ id: 's1', lg: 'mlb', home: { id: 147 }, away: { id: 111 } }, {}));
      S.bsb.stand.mlb = [{ name: 'AL East', entries: [{ id: 147, gp: 60, rs: 300, ra: 250 }] }]; out.bsMissing = R(bsPredict({ id: 's1', lg: 'mlb', home: { id: 147 }, away: { id: 111 } }, {}));
      S.odds.set('s1', { ml: { home: { p: .55 }, away: { p: .47 } } }); out.bsMarket = R(bsPredict({ id: 's1', lg: 'mlb', home: { id: 147 }, away: { id: 111 } }, {}));   // kept: 'none' with a market
      S.odds.delete('s1'); S.bsb.stand.mlb = bs;
      out.note = flCore.notReadyNote({ ready: false, reason: 'standings-failed' });
      return out;
    });
    const want = { socLoading: 'loading', socFailed: 'standings-failed', socMissing: 'team-missing', socOk: 'ready', socCupNothing: 'no-inputs', socCupForm: 'ready',
      bbLoading: 'loading', bbFailed: 'standings-failed', bbMissing: 'team-missing', bbMarketOnly: 'ready', hkFailed: 'standings-failed', hkMissing: 'team-missing',
      fbFailed: 'standings-failed', fbNothing: 'no-inputs', fbRecord: 'ready', bsLoading: 'loading', bsFailed: 'standings-failed', bsMissing: 'team-missing', bsMarket: 'ready' };
    for (const [k, v] of Object.entries(want)) assert.strictEqual(r[k], v, k);
    assert.match(r.bbPane, /Not enough data to predict yet/); assert.doesNotMatch(r.bbPane, /\d+%/);
    assert.match(r.note, /role="status"/); assert.match(r.note, /league table didn’t load/);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('an idle tab: each address at most once a minute, the version every 5 minutes, nothing while hidden', async () => {
    // the soccer page, as this test was written: "#/" opened the remembered sport until it became Home (router, Dec 9),
    // and Home reads every scoreboard every 30 s while a game is in play, by design (home.js poll)
    const p = await B.page(1280, '#/soccer', { clock: NOW, sport: 'soccer' });
    await p.clock.runFor(60000);   // let the first loads settle
    const seen = []; p.on('request', q => { const u = q.url(); if (/^https?:/.test(u)) seen.push({ u, at: Date.now() }) });
    await p.clock.runFor(10 * 60000); await p.waitForTimeout(300);
    const byPath = {}; for (const { u } of seen) { const k = new URL(u); const key = k.host + k.pathname + (k.pathname === '/api/version' ? '' : ''); byPath[key] = (byPath[key] || 0) + 1 }
    const version = Object.entries(byPath).filter(([k]) => k.endsWith('/api/version')).reduce((a, [, n]) => a + n, 0);
    const worst = Object.entries(byPath).sort((a, b) => b[1] - a[1])[0] || ['none', 0];
    console.log('   idle 10 min:', seen.length, 'requests;', Object.keys(byPath).length, 'addresses; busiest', worst[0], worst[1], '; /api/version', version);
    assert.ok(version >= 1 && version <= 2, `/api/version ${version} times in 10 minutes`);
    assert.ok(worst[1] <= 10, `${worst[0]} asked ${worst[1]} times in 10 minutes`);
    const tasks = await p.evaluate(() => flSchedule.list());
    assert.ok(tasks.find(x => x.name === 'version' && x.ms === 5 * 60000), 'version task every 5 minutes');
    // hidden: nothing at all
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')) });
    await p.waitForTimeout(300);   // the one usage beacon sent at the moment of hiding (analytics.js) is not polling
    seen.length = 0;
    await p.clock.runFor(10 * 60000); await p.waitForTimeout(300);
    console.log('   hidden 10 min:', seen.length, 'requests', seen.slice(0, 3).map(x => x.u).join(' '));
    assert.strictEqual(seen.length, 0, 'requests while hidden: ' + seen.map(x => x.u).slice(0, 5).join(', '));
    // seen again: each due task runs once
    await p.evaluate(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')) });
    await p.clock.runFor(2000); await p.waitForTimeout(300);
    assert.ok(seen.length > 0, 'catches up when seen again');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('the score list says when its scores are from, at 1280 and 390, with no overflow', async () => {
    for (const w of [1280, 390]) {
      const p = await B.page(w, '#/', { clock: NOW, sport: 'soccer' });
      await p.waitForFunction(() => /Updated \d/.test(document.getElementById('listCount')?.textContent || ''), null, { timeout: 20000 });
      const r = await p.evaluate(() => ({ t: document.querySelector('#listCount .as-of time')?.getAttribute('datetime'), over: document.documentElement.scrollWidth - innerWidth }));
      assert.ok(r.t && !isNaN(Date.parse(r.t)), 'a <time> with a date');
      assert.ok(r.over <= 0, `overflow ${r.over}px at ${w}`);
      assert.deepStrictEqual(p.errors, []);
      await p.context().close();
    }
  });

  await done(B);
})();
