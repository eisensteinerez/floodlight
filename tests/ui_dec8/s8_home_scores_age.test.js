// Live review 3:50 ET (Dec 8), item 7c: Home said "Scores as of 2:27 PM. Getting the latest…" at 3:52. A scoreboard that
// never answered kept the whole board loading. Now each scoreboard gets 20 s, the banner gives the age of the scores on
// screen, and once the reads give up it says the scoreboards are slow, with Try again. Run: node tests/ui_dec8/s8_home_scores_age.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
(async () => {
  const B = await boot();
  for (const w of [1280, 390]) await t(`${w}px: an 85-minute-old board with hanging scoreboards says its age, then stops "Getting the latest…"`, async () => {
    const p = await B.page(w, '');
    await p.evaluate(() => window.flHub?.show?.());
    await p.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('fl.hubLast')).games.length > 0 } catch { return false } }, null, { timeout: 15000 });
    await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('fl.hubLast')); v.at = Date.now() - 85 * 60000; localStorage.setItem('fl.hubLast', JSON.stringify(v)) });
    await p.context().route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/.*\/scoreboard|\/api\/(sched|bb|hk|tn|box)\//, () => { /* never answers */ });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.evaluate(() => window.flHub?.show?.());
    const stamp = () => p.evaluate(() => (document.querySelector('.hm-stamp-top')?.innerText || '').replace(/\s+/g, ' ').trim());
    await p.waitForSelector('.hm-stamp-top', { timeout: 8000 });
    const early = await stamp();
    assert.match(early, /^Scores as of \d{1,2}:\d\d\s?[AP]M \(1 h 25 min ago\)\. Getting the latest…$/, early);
    await p.waitForTimeout(23000);
    const late = await stamp();
    assert.match(late, /^Scores as of \d{1,2}:\d\d\s?[AP]M \(1 h 2\d min ago\)\. The scoreboards are slow to answer, so these may be behind\./, late);
    assert.ok(/Try again/.test(late), late);
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await p.context().close();
  });
  done(B);
})();
