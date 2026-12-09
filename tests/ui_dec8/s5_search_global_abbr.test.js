// Live review 5:40 ET (Dec 8), item 5 and the supervisor's search answer. On #/soccer, typing in the header search filtered
// the soccer match list ("No matches") instead of only opening the global search; and "LAL" listed LALIGA and soccer clubs
// before the Lakers. Now the box never filters the Soccer list, and an exact team abbreviation puts those teams first.
// Run: node tests/ui_dec8/s5_search_global_abbr.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const TEAMS = {
  lal: [{ id: '9101', displayName: 'Lalitpur City FC', sport: 'soccer', league: 'nep.1', type: 'team', logos: [] }, { id: '9102', displayName: 'Lala FC', sport: 'soccer', league: 'ind.2', type: 'team', logos: [] }],
  'los angeles lakers': [{ id: '13', displayName: 'Los Angeles Lakers', sport: 'basketball', league: 'nba', type: 'team', logos: [] }],
};
const search = async ctx => ctx.route(/site\.api\.espn\.com\/apis\/common\/v3\/search/, r => { const u = new URL(r.request().url()), q = (u.searchParams.get('query') || '').toLowerCase(), ty = u.searchParams.get('type');
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ items: ty === 'team' ? TEAMS[q] || [] : [] }) }) });

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w}: on Soccer, "LAL" opens global search with the Lakers first and leaves the match list alone`, async () => {
      const p = await B.page(w, '#/soccer', { sport: 'soccer', before: search });
      await p.waitForTimeout(1500);
      const before = await p.evaluate(() => document.getElementById('groups')?.innerText || '');
      if (w <= 820) await p.evaluate(() => document.querySelector('[data-act="search"],[aria-label="Search"]')?.click());
      await p.fill('#q', 'LAL'); await p.waitForTimeout(2500);
      const first = await p.evaluate(() => { const r = document.querySelector('#sres [data-gs]'); return r ? r.innerText.replace(/\s+/g, ' ') : '' });
      assert.ok(/Los Angeles Lakers/.test(first), 'first result: ' + first);
      const groups = await p.evaluate(() => document.getElementById('groups')?.innerText || '');
      assert.ok(!/No matches on this day include/.test(groups), 'the Soccer list was filtered: ' + groups.slice(0, 200));
      assert.strictEqual(await p.evaluate(() => S.q || ''), '');
      assert.ok(before.length < 5 || groups.slice(0, 40) === before.slice(0, 40), 'the list changed under the search');
      assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
