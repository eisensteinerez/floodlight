// Main queue, Dec 9, item 5: exact team abbreviations and names rank above fuzzy matches, and the header search is the
// same global search on every page. "Lakers" listed "Lakers FC" (a club whose name starts with the word) above the Los
// Angeles Lakers, because only a full-name or abbreviation match counted as exact; a team's nickname typed whole now
// counts too. "LAL" and "Lakers" are tried from every main page at 1440 and 390.
// Run: node tests/ui_dec8/s12_search_exact_first.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const LAL = { id: '13', displayName: 'Los Angeles Lakers', sport: 'basketball', league: 'nba', type: 'team', logos: [] };
const TEAMS = {
  lal: [{ id: '9101', displayName: 'Lalitpur City FC', sport: 'soccer', league: 'nep.1', type: 'team', logos: [] }, LAL],
  'los angeles lakers': [LAL],
  lakers: [{ id: '9201', displayName: 'Lakers FC', sport: 'soccer', league: 'usa.npsl', type: 'team', logos: [] },
    { id: '9202', displayName: 'Lakeland Lakers', sport: 'basketball', league: 'nba-development', type: 'team', logos: [] }, LAL],
};
const search = async ctx => ctx.route(/site\.api\.espn\.com\/apis\/common\/v3\/search/, r => { const u = new URL(r.request().url()), q = (u.searchParams.get('query') || '').toLowerCase(), ty = u.searchParams.get('type');
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ items: ty === 'team' ? TEAMS[q] || [] : [] }) }) });
const PAGES = [['#/', 'basketball'], ['#/lab', 'basketball'], ['#/lab/props', 'basketball'], ['#/predictions', 'basketball'], ['#/history', 'basketball'], ['#/soccer', 'soccer'], ['#/hockey', 'hockey'], ['#/tennis', 'tennis']];

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`${w}: from every main page, "LAL" and "Lakers" list the Los Angeles Lakers first`, async () => {
      const bad = [];
      for (const [h, sport] of PAGES) {
        const p = await B.page(w, h, { sport, before: search });
        await p.waitForTimeout(1200);
        for (const q of ['LAL', 'Lakers']) {
          if (w <= 820 && !(await p.evaluate(() => { const q = document.getElementById('q'); return q && q.getBoundingClientRect().width > 0 })))
            await p.evaluate(() => document.querySelector('[data-act="search"],[aria-label="Search"]')?.click());
          await p.fill('#q', q); await p.waitForTimeout(2200);
          const first = await p.evaluate(() => { const r = document.querySelector('#sres [data-gs]'); return r ? r.innerText.replace(/\s+/g, ' ') : '' });
          if (!/Los Angeles Lakers/.test(first)) bad.push(`${h} "${q}": ${first || '(no results)'}`);
          await p.fill('#q', ''); await p.waitForTimeout(200);
        }
        if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bad.push(`${h}: sideways overflow`);
        await p.context().close();
      }
      assert.deepStrictEqual(bad, []);
    });
  }
  await done(B);
})();
