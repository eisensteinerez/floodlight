// Live review 2:25 ET, item 3: after opening and closing a match, Soccer fell back to "Nothing has loaded yet" and the
// live count dropped from 16 to 3. A full refresh of the day replaced every league's matches with only the leagues
// that answered that time, so a league whose scoreboard was late (or resting after errors, states.js) vanished.
// Now a league that doesn't answer keeps its last good matches for the same day, with the list's "as of" time.
// node tests/ui_dec8/r3_soccer_last_good.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
let tid = 500;
const team = name => ({ id: String(++tid), displayName: name, shortDisplayName: name, abbreviation: name.slice(0, 3).toUpperCase(), color: '335577' });
const live = (id, n) => { const at = new Date(Date.now() - 50 * 60000).toISOString(); return { id, date: at, season: { slug: '' }, competitions: [{ id, date: at, venue: { fullName: 'Stand-in Stadium' }, broadcasts: [],
  competitors: [{ homeAway: 'home', team: team('Home ' + n), score: '1' }, { homeAway: 'away', team: team('Away ' + n), score: '0' }],
  status: { displayClock: "50'", type: { state: 'in', completed: false, shortDetail: "50'", description: 'In Progress' } } }] } };
const LGS = ['eng.1', 'esp.1', 'ger.1', 'ita.1'];
const DATA = Object.fromEntries(LGS.map((l, i) => [l, [0, 1, 2, 3].map(k => live(`${l}-${k}`, `${i}${k}`))]));
const liveCount = p => p.evaluate(() => [...S.events.values()].filter(e => e.state === 'in').length);
const banner = p => p.evaluate(() => { const d = document.getElementById('flDelay'); return d && !d.hidden ? d.textContent : '' });
(async () => {
  const B = await boot();
  for (const w of [1280, 390]) await t(`${w}px: open and close a match while most leagues fail: all 16 live matches stay, no "Nothing has loaded yet"`, async () => {
    let down = false;
    const p = await B.page(w, '#/soccer', { sport: 'soccer', before: async ctx => {
      await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/[^/]+\/scoreboard/, r => {
        const slug = /soccer\/([^/]+)\/scoreboard/.exec(new URL(r.request().url()).pathname)[1];
        if (down && slug !== 'eng.1') return r.fulfill({ status: 503, body: '' });
        return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events: DATA[slug] || [], leagues: [{ abbreviation: slug }] }) });
      });
      await ctx.route('**/api/fm/**', r => r.fulfill({ contentType: 'application/json', body: '{}' }));
    } });
    await p.waitForFunction(() => window.S && [...S.events.values()].filter(e => e.state === 'in').length >= 16, null, { timeout: 15000 });
    assert.strictEqual(await liveCount(p), 16);
    down = true;   // from here, every league but the Premier League fails
    const id = await p.evaluate(() => [...document.querySelectorAll('[data-ev]')].find(e => e.getClientRects().length && !e.closest('#sheet'))?.dataset.ev);
    await p.evaluate(id => select(id), id); await p.waitForTimeout(800);
    await p.evaluate(() => closeSheet()); await p.waitForTimeout(300);
    await p.evaluate(() => loadDay());   // the 3-minute refresh, or a source coming back (fl:feedretry)
    await p.waitForFunction(() => !document.getElementById('sync')?.classList.contains('busy'), null, { timeout: 30000 });
    await p.waitForTimeout(500);
    assert.strictEqual(await liveCount(p), 16, 'live matches dropped after a refresh where most leagues failed');
    const rows = await p.evaluate(() => [...document.querySelectorAll('[data-ev]')].filter(e => e.getClientRects().length && !e.closest('#sheet,[hidden]')).length);
    assert.ok(rows >= 16, `only ${rows} match rows on screen`);
    assert.ok(!/Nothing has loaded yet/.test(await banner(p)), 'the "Nothing has loaded yet" line is showing');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await t('a new day never keeps the old day\'s matches', async () => {
    const p = await B.page(1280, '#/soccer', { sport: 'soccer', before: async ctx => {
      await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/[^/]+\/scoreboard/, r => {
        const u = new URL(r.request().url()), slug = /soccer\/([^/]+)\/scoreboard/.exec(u.pathname)[1], today = u.searchParams.get('dates') === (() => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}` })();
        if (!today) return r.fulfill({ status: 503, body: '' });
        return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events: DATA[slug] || [], leagues: [{ abbreviation: slug }] }) });
      });
      await ctx.route('**/api/fm/**', r => r.fulfill({ contentType: 'application/json', body: '{}' }));
    } });
    await p.waitForFunction(() => window.S && S.events.size >= 16, null, { timeout: 15000 });
    await p.evaluate(() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); goToDate(d) });
    await p.waitForFunction(() => !document.getElementById('sync')?.classList.contains('busy') && !S.loading, null, { timeout: 30000 });
    await p.waitForTimeout(500);
    assert.strictEqual(await p.evaluate(() => [...S.events.values()].filter(e => e.slug !== 'fm' && /^(eng|esp|ger|ita)/.test(e.id)).length), 0, 'yesterday\'s matches shown on a new day');
    await p.context().close();
  });
  done(B);
})();
