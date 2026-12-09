// Live review 5:40 ET (Dec 8), item 2: the Lab's Matchup tool sat on "Loading Boston Celtics…" skeletons. With the team
// lookup hanging, the workspace now says it is slow within 8 seconds, with Try again, and the request still ends at 30 s.
// Run: node tests/ui_dec8/s2_matchup_slow.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const frameOf = p => p.frames().find(f => /\/lab\?/.test(f.url()));

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w}: a team lookup that hangs shows a slow state with Try again by 9 seconds, not skeletons`, async () => {
      const p = await B.page(w, '#/lab', { before: async ctx => { await ctx.route(/\/api\/lab\/team\?/, () => {}) } });
      await p.waitForTimeout(3000);
      await p.evaluate(() => { location.hash = '#/lab/matchup' });
      await p.waitForTimeout(9500);
      const f = frameOf(p); assert.ok(f, 'no Lab frame');
      const v = await f.evaluate(() => ({ skel: document.querySelectorAll('#view .skel').length, txt: document.getElementById('view').innerText, h: document.querySelector('#view h1')?.textContent || '',
        btn: [...document.querySelectorAll('#view button')].map(b => [b.textContent, b.getBoundingClientRect().height]) }));
      assert.strictEqual(v.skel, 0, 'still skeletons after 9.5 s');
      assert.match(v.h, /is taking longer than usual$/);
      assert.ok(!/Loading/.test(v.h), 'a heading says Loading: ' + v.h);
      // 44 px on touch screens; 40 px with a mouse (labskin.css, the Lab's own control size)
      const again = v.btn.find(b => b[0] === 'Try again'); assert.ok(again && again[1] >= (w < 600 ? 44 : 40), 'Try again: ' + JSON.stringify(v.btn));
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await p.context().close();
    });
  }
  await done(B);
})();
