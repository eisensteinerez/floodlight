// Live review of v1.75 (4:10 ET Dec 9), item 1: #/members stayed an empty grey box with "This is taking longer than
// expected. The source may be busy." The page draws a bare skeleton while it asks /api/admin/members, and nothing
// ended it when the answer was slow. Now the skeleton gives way at 8 seconds to a slow state with Try again (one request).
// Run: node tests/ui_dec8/t1_members_slow.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const SERVICES = [['live', 'Live scores'], ['lab', 'The Lab']];
const LIST = { me: { username: 'owner1', rank: 'owner' }, services: SERVICES, policy: { allNew: true, start: ['live', 'lab'] }, invites: [], log: [], feedback: [], gated: false,
  members: [{ username: 'owner1', display: 'Owner One', rank: 'owner', status: 'active', off: [], seen: 0, created: 0, fixed: true, email: '', color: '', photo: 0 }] };

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: a member list that never answers ends its skeleton at 8 s with Try again`, async () => {
      let n = 0, answer = false;
      const p = await B.page(w, '#/members', { role: 'admin', before: async ctx => {
        await ctx.route('**/api/admin/members', r => { n++; if (answer) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(LIST) }) /* else never */ });
      } });
      await p.waitForTimeout(1500);
      assert.strictEqual(await p.evaluate(() => window.flPages.current()), 'members');
      await p.waitForTimeout(8500);
      const s = await p.evaluate(() => { const h = document.getElementById('pg-members'); return { skl: [...h.querySelectorAll('.skl')].filter(e => e.getClientRects().length).length, text: h.innerText, btn: !!h.querySelector('[data-mb="retry"]') } });
      assert.strictEqual(s.skl, 0, 'the skeleton is still up after 10 s');
      assert.ok(s.btn && /taking longer than expected/i.test(s.text), 'no slow state: ' + s.text.slice(0, 200));
      const n0 = n; answer = true;
      await p.click('#pg-members [data-mb="retry"]'); await p.waitForTimeout(1500);
      assert.strictEqual(n - n0, 1, 'Try again should send one request');
      assert.deepStrictEqual(p.errors, []);
      assert.ok(/Owner One/.test(await p.evaluate(() => document.getElementById('pg-members').innerText)), 'the list did not draw after Try again');
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await p.context().close();
    });
  }
  await done(B);
})();
