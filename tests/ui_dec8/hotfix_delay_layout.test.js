// Hotfix (Dec 8, Erez's screenshot): when a sport's scores are late, the "Scores … are delayed" line must sit above the
// page, not take a cell of the page grid. Before the fix it took the games column's cell, so on a wide screen the
// date strip, filters, title and match cards fell into the 240 px competitions column under the rail.
// Run: node tests/ui_dec8/hotfix_delay_layout.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const TZ = 'America/New_York', et = (mo, d, h, mi = 0) => Date.UTC(2026, mo - 1, d, h + 5, mi);
let tid = 100; const team = name => ({ id: String(++tid), displayName: name, shortDisplayName: name, abbreviation: name.slice(0, 3).toUpperCase(), color: '335577' });
const match = (id, slug, home, away, state, t, sc = [0, 0], clock = '') => [slug, { id, date: new Date(t).toISOString(), season: { slug: '' },
  competitions: [{ id, date: new Date(t).toISOString(), venue: { fullName: 'Stadium' }, broadcasts: [],
    competitors: [{ homeAway: 'home', team: home, score: state === 'pre' ? '' : String(sc[0]) }, { homeAway: 'away', team: away, score: state === 'pre' ? '' : String(sc[1]) }],
    status: { displayClock: clock, type: { state, completed: false, shortDetail: state === 'in' ? clock : '3:00 PM', description: state === 'in' ? 'In Progress' : 'Scheduled' } } }] }];
const L = [match('g1', 'all', team('Gokulam Kerala'), team('Real Kashmir'), 'in', et(12, 8, 8), [0, 1], "82'"), match('g2', 'all', team('Vicenza'), team('Mantova'), 'in', et(12, 8, 9), [0, 3], "40'"),
  ...Array.from({ length: 8 }, (_, i) => match('c' + i, 'eng.2', team('Champ H' + i), team('Champ A' + i), 'pre', et(12, 8, 14 + i % 3))),
  ...Array.from({ length: 9 }, (_, i) => match('u' + i, 'uefa.champions', team('UCL H' + i), team('UCL A' + i), 'pre', et(12, 8, 12 + i % 4)))];
const ymd = x => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(x).replace(/-/g, '');
// the listed leagues answer and every other league's scoreboard fails; 'all': every league fails. Since the live review
// (review_a.test.js) the line shows only when no games are on screen, so the layout checks use 'all'.
const feeds = late => async ctx => ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/[^/]+\/scoreboard/, r => {
  const u = new URL(r.request().url()), slug = /soccer\/([^/]+)\/scoreboard/.exec(u.pathname)[1], d = u.searchParams.get('dates');
  if (late === 'all' || late && !['all', 'eng.2', 'uefa.champions'].includes(slug)) return r.fulfill({ status: 503, body: '' });
  const events = L.filter(([sl, e]) => sl === slug && (!d || ymd(Date.parse(e.date)) === d)).map(([, e]) => e);
  return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events, leagues: [{ abbreviation: slug }] }) }) });
const box = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width ? { x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width) } : null }, sel);

let B;
(async () => {
  B = await boot();
  for (const [w, theme] of [[1512, 'night-match'], [1512, 'stadium-gold'], [1280, 'night-match'], [1000, 'night-match'], [390, 'night-match']]) {
    await t(`${w} ${theme}: with a league's scores late, the games keep their column and the line sits above them`, async () => {
      const p = await B.page(w, '#/soccer', { sport: 'soccer', tz: TZ, clock: et(12, 8, 9, 41), before: async ctx => { await feeds('all')(ctx); await ctx.addInitScript(th => localStorage.setItem('floodlight-theme', th), theme) } });
      await p.waitForFunction(() => !document.getElementById('flDelay')?.hidden, null, { timeout: 15000 });
      await p.waitForTimeout(1500);
      if (SHOTS) { const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `hotfix-soccer-delay-${theme}-${w}.png`) }) }
      const rail = await box(p, '#rail'), list = await box(p, '#list'), line = await box(p, '#flDelay');
      assert.ok(line, 'the delay line shows');
      assert.ok(list.w >= Math.min(560, w - 40), `the games column keeps its width (${list.w} px)`);
      if (rail) assert.ok(list.x >= rail.r, `the games sit right of the competitions rail (list x ${list.x}, rail right ${rail.r})`);
      assert.ok(list.y >= line.b, `the games start below the delay line (list top ${list.y}, line bottom ${line.b})`);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
      assert.deepStrictEqual(p.errors, []);
      await p.context().close();
    });
  }
  // since the matchday hub (d10) the league rail is pills above the list on a desktop, so the games take the full width
  await t('1512: with the line hidden, the games take the page width under the league pills', async () => {
    const p = await B.page(1512, '#/soccer', { sport: 'soccer', tz: TZ, clock: et(12, 8, 9, 41), before: feeds(false) }); await p.waitForTimeout(3000);
    await p.evaluate(() => { const l = document.getElementById('flDelay'); if (l) l.hidden = true });
    const rail = await box(p, '#rail'), list = await box(p, '#list');
    const chips = await box(p, '#chips');
    assert.ok(!rail && chips && list.w >= 1100, `no rail, pills shown, list at full width (${JSON.stringify({ rail, chips, list })})`);
    await p.context().close();
  });
  await done(B);
})();
