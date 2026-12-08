// Live review 12:50 ET, item 5 (Dec 8): /api/fm/league kept answering 502 "upstream 401" and the page kept asking.
// FotMob is turning requests away (no key is configured for it; see the PR). Now the server rests that source for
// 30 minutes and answers 503 with Retry-After (relay.py Refused), and the page asks once, then shows an honest line
// where the table or fixtures would have been, says when it will check again, and sends no more requests until then.
// Run: node tests/ui_dec8/q5_fm_league.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const refuse = hits => async ctx => ctx.route(/\/api\/fm\/league\?/, r => { hits.n++; r.fulfill({ status: 503, contentType: 'application/json', headers: { 'Retry-After': '1800' },
  body: JSON.stringify({ error: 'unavailable', detail: 'FotMob refused our requests (HTTP 401)', retryAfter: 1800 }) }) });

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w} the Israeli league table says FotMob is turning requests away, and asks no more`, async () => {
      const hits = { n: 0 };
      const p = await B.page(w, '#/soccer', { sport: 'soccer', before: refuse(hits) });
      await p.evaluate(() => openLeague('isr.1', true)); await p.waitForTimeout(1500);
      const txt = await p.evaluate(() => document.getElementById('sheet')?.innerText || '');
      assert.match(txt, /league table isn’t available right now: FotMob, our source for this league, is turning requests away\. We’ll check again at/);
      assert.strictEqual(await p.evaluate(() => document.querySelectorAll('#sheet .skel').length), 0, 'a skeleton is still waiting');
      const before = hits.n;
      for (let i = 0; i < 6; i++) { await p.evaluate(() => { renderSheet(); render() }); await p.waitForTimeout(400) }
      await p.evaluate(() => [...document.querySelectorAll('#sheet [data-tab="fixtures"]')].find(b => b.offsetParent)?.click()); await p.waitForTimeout(600);
      assert.match(await p.evaluate(() => document.getElementById('sheet').innerText), /fixture list isn’t available right now/);
      await p.waitForTimeout(7000);   // past the fetch watch's quick retries (2 s, 6 s): none, since the server said when
      assert.strictEqual(hits.n, before, `more requests after the refusal: ${before} then ${hits.n}`);
      assert.ok(before <= 2, `requests before the page settled: ${before}`);
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
