// Home's kept scoreboard and its note. Live review 3:50 ET (Dec 8): a scoreboard that never answered kept the whole
// board on "Getting the latest…"; each read now gets 20 s. Live review of v1.100 (Dec 9): a 3-hour-old board sat under
// that line. Now a kept board is refreshed feed by feed as each scoreboard answers; the boxed "Scores as of…" banner
// shows only when the scores are over 10 minutes old AND the refresh failed, with Retry; while the first refresh of an
// old board runs there is one quiet "Updating scores…" line. Run: node tests/ui_dec8/s8_home_scores_age.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
const FEEDS = /site\.api\.espn\.com\/apis\/site\/v2\/sports\/.*\/scoreboard|\/api\/(sched|bb|hk|tn|box)\//;
(async () => {
  const B = await boot();
  // a first visit keeps today's board; the next one starts from it, aged as asked
  const kept = async (w, mins, edit = '') => {
    const p = await B.page(w, '');
    await p.evaluate(() => window.flHub?.show?.());
    await p.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('fl.hubLast')).games.length > 0 } catch { return false } }, null, { timeout: 15000 });
    await p.evaluate(([m, e]) => { const v = JSON.parse(localStorage.getItem('fl.hubLast')); v.at = Date.now() - m * 60000; if (e) for (const g of v.games) if (g.a && g.b) { g.a.score = '91'; g.b.score = '92' } localStorage.setItem('fl.hubLast', JSON.stringify(v)) }, [mins, edit]);
    return p;
  };
  const top = p => p.evaluate(() => (document.querySelector('.hm-stamp-top')?.innerText || '').replace(/\s+/g, ' ').trim());
  const upd = p => p.evaluate(() => (document.querySelector('.hm-upd')?.innerText || '').trim());

  for (const w of [1280, 390]) await t(`${w}px: an 85-minute-old board whose refresh fails: a quiet line while it tries, then the banner with its age and Retry`, async () => {
    const p = await kept(w, 85);
    await p.context().route(FEEDS, () => { /* never answers */ });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.evaluate(() => window.flHub?.show?.());
    await p.waitForSelector('.hm-upd', { timeout: 8000 });
    assert.equal(await upd(p), 'Updating scores…'); assert.equal(await top(p), '', 'no banner while the refresh is still running');
    await p.waitForSelector('.hm-stamp-top', { timeout: 26000 });
    const late = await top(p);
    assert.match(late, /^Scores as of \d{1,2}:\d\d\s?[AP]M \(1 h 2\d min ago\)\. The scoreboards did not answer, so these may be behind\./, late);
    assert.equal(await p.locator('.hm-stamp-top [data-hubretry="games"]').innerText(), 'Retry');
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    // Retry asks again; when the scoreboards answer the banner goes
    await p.context().unroute(FEEDS);
    await p.click('.hm-stamp-top [data-hubretry="games"]');
    await p.waitForFunction(() => !document.querySelector('.hm-stamp-top') && !document.querySelector('.hm-upd'), null, { timeout: 15000 });
    await p.context().close();
  });

  await t('a board 6 minutes old whose refresh fails shows no banner: under 10 minutes is not stale', async () => {
    const p = await kept(1280, 6);
    await p.context().route(FEEDS, () => { /* never answers */ });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.evaluate(() => window.flHub?.show?.());
    await p.waitForSelector('.hm-live .hm-cards > *', { timeout: 8000 });
    assert.equal(await top(p), ''); assert.equal(await upd(p), '');
    await p.waitForTimeout(22000);
    assert.equal(await top(p), ''); assert.equal(await upd(p), '');
    await p.context().close();
  });

  await t('a 3-hour-old board is brought up to date as each scoreboard answers, without waiting for one that hangs', async () => {
    const p = await kept(1280, 185, 'scores');
    // one scoreboard never answers; the rest answer at once
    await p.context().route(/soccer\/all\/scoreboard|\/api\/sched\/.*soccer/, () => { /* never answers */ });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.evaluate(() => window.flHub?.show?.());
    const stale = () => p.evaluate(() => /91\s*[-–:]?\s*92|92\s*[-–:]?\s*91/.test([...document.querySelectorAll('.hm-top .feature, .hm-live .hm-cards > *')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' | ')));
    await p.waitForFunction(() => window.flHub.games().length > 0 && !window.flHub.games().some(g => g.a?.score === '91' && g.b?.score === '92' && g.sport !== 'soccer'), null, { timeout: 6000 });
    await p.waitForTimeout(600);
    assert.equal(await stale(), false, 'the kept 91-92 scores are gone within seconds');
    assert.equal(await top(p), '', 'no banner: the refresh is under way, not failed');
    assert.equal(await upd(p), '', '"Updating scores…" goes as soon as a scoreboard has answered, though one is still out');
    await p.waitForTimeout(21500);
    assert.equal(await top(p), ''); assert.equal(await upd(p), '', 'the quiet line goes once the reads are done');
    await p.context().close();
  });
  await t('the shared schedule reader gives up on a read that never answers (12 s) and the next read is a new request', async () => {
    const p = await B.page(1280, '');
    let n = 0; await p.context().route(/hockey\/nhl\/scoreboard/, r => { n++; if (n === 1) return; r.continue() });   // the first never answers
    const first = await p.evaluate(async () => { const t0 = Date.now(), r = await window.flSched.day({ path: 'hockey/nhl', day: '20270105' }, true); return { status: r.status, error: r.error, ms: Date.now() - t0 } });
    assert.equal(first.status, 'error'); assert.match(first.error, /did not answer in time/); assert.ok(first.ms >= 11000 && first.ms < 15000, 'gave up after ' + first.ms + ' ms');
    const again = await p.evaluate(async () => (await window.flSched.day({ path: 'hockey/nhl', day: '20270105' }, true)).status);
    assert.equal(n, 2, 'a second request went out'); assert.notEqual(again, 'loading');
    await p.context().close();
  });
  done(B);
})();
