// Design v2, Home "Today": top plays first (the same ranking as Predictions), each with Floodlight's chance, the edge,
// the last-10 hit rate with its count and the grade; the record beside them with its sample said plainly; the best
// edge card is not repeated; nothing clips at 1280 or 390.
// Run: node tests/design/d4_home.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };
const NOW = Date.UTC(2026, 11, 8, 19, 41), H = 36e5, D = 864e5, TZ = 'America/New_York';
const log = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Celtics' : 'Lakers', i % 4 === 0 ? 'BOS' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const row = o => ({ player: o.player, team: o.team || 'MIN', opp: o.opp || 'MEM', k: o.k || 'pts', label: o.label || 'Points', line: o.line ?? 20.5, side: 'over', start: new Date(NOW + 4 * H).toISOString(), photo: '',
  books: ['prizepicks', 'sleeper'], offers: [{ book: 'prizepicks', line: o.line ?? 20.5 }, { book: 'sleeper', line: o.line ?? 20.5, pOver: o.pOver ?? .5 }], games: log(o.vals), l10: 0, teamOk: true, teamName: o.teamName || 'Timberwolves',
  mid: `nba:${o.player}:${o.k || 'pts'}`, status: 'open', eventId: 'ev-' + (o.team || 'MIN'), verifiedAt: Math.round(NOW / 1000) - 60 });
const ROWS = [row({ player: 'LeBron James', team: 'LAL', opp: 'BOS', teamName: 'Lakers', line: 24.5, pOver: .45, vals: [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24] }),
  row({ player: 'Anthony Edwards', line: 26.5, pOver: .52, vals: [31, 24, 29, 33, 22, 28, 35, 27, 30, 25, 26, 29] }),
  row({ player: 'Rudy Gobert', k: 'reb', label: 'Rebounds', line: 11.5, pOver: .5, vals: [12, 14, 9, 13, 11, 15, 10, 12, 13, 14, 9, 12] }),
  row({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, pOver: .48, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] }),
  row({ player: 'Jayson Tatum', team: 'BOS', opp: 'LAL', teamName: 'Celtics', line: 27.5, pOver: .5, vals: [25, 31, 22, 28, 30, 26, 24, 33, 21, 29, 27, 28] })];
const board = rows => ({ at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, rows, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true });
const graded = (won, lost) => [...Array(won + lost)].map((_, i) => ({ key: 'nba:r' + i, sport: 'nba', player: 'P' + i, team: 'NY', opp: 'BOS', k: 'pts', label: 'Points', line: 20.5, side: 'over',
  start: NOW / 1000 - (i + 2) * 86400, ours: .6, market: .52, edge: 8, books: ['prizepicks'], state: i < won ? 'won' : 'lost', result: i < won ? 'won' : 'lost', actual: '25' }));
async function home(B, w, o = {}) {
  const p = await B.page(w, '#/', { tz: TZ, clock: NOW, before: async ctx => {
    if (SHOTS) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());
    await ctx.addInitScript(([t, off]) => { localStorage.setItem('floodlight-theme', t); if (off) localStorage.setItem('fl.homeOff', JSON.stringify(off)) }, [o.theme || 'night-match', o.off || null]);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(sp === 'nba' ? ROWS : [])) }) });
    await ctx.route(/\/api\/record\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [], upcoming: [] }) }));
    await ctx.route(/\/api\/props\/record\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: o.record || [] }) }));
  } });
  await p.evaluate(() => { window.flPages?.hide?.(); window.flHub.show() });
  await p.waitForSelector('.hm-play', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1200);
  return p;
}
const clipped = p => p.evaluate(() => [...document.querySelectorAll('.hm-play b, .hm-play small, .hm-play .kit-hr, .hm-rec-big, .hm-nums .fig')].filter(e => e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis').map(e => e.className + ':' + e.textContent));

(async () => {
  const B = await boot();
  await t('wide: top plays come first, ranked by edge, with chance, edge, L10 and grade; the record keeps game picks and props apart and says its sample', async () => {
    const p = await home(B, 1280, { record: graded(26, 14) });
    const r = await p.evaluate(() => { const sec = document.querySelector('.hm-today'), rows = [...document.querySelectorAll('.hm-play')];
      const first = [...sec.parentElement.children].find(x => !x.matches('header, .hm-stamp, script'));
      return { first: first === sec, n: rows.length, names: rows.map(b => b.querySelector('.hm-play-who b').textContent), l10: rows.map(b => b.querySelector('.kit-hr')?.getAttribute('aria-label')),
        grades: rows.map(b => b.querySelector('.kit-grade')?.firstChild?.textContent), edges: rows.map(b => b.querySelector('.hm-play-e b').textContent),
        rec: document.querySelector('.hm-rec')?.innerText.replace(/\s+/g, ' '), edgeCard: !!document.querySelector('.hm-c3 .hm-nums, [aria-label^="Best edge"]'), top: sec.getBoundingClientRect().top } });
    assert.ok(r.first, 'Top plays is the first section'); assert.strictEqual(r.n, 5);
    assert.strictEqual(r.names[0], 'Ja Morant'); assert.deepStrictEqual(r.edges.map(Number), r.edges.map(Number).slice().sort((a, b) => b - a));
    assert.ok(r.l10.every(x => /Last 10: \d+%, \d+ of 10/.test(x)), r.l10.join()); assert.ok(r.grades.every(g => /^[ABCD]$/.test(g)));
    assert.match(r.rec, /Game picks Nothing graded yet/); assert.match(r.rec, /Player props 65% 26–14 of 40 · likely \d+–\d+%/); assert.match(r.rec, /Limited sample/);
    assert.ok(!r.edgeCard, 'the best edge is not repeated in its own card'); assert.ok(r.top < 400, 'top plays start in the first screen: ' + r.top);
    assert.deepStrictEqual(await clipped(p), []);
    await shot(p, 'home-1280');
    await p.context().close();
  });
  await t('phone: the first play is in the first screen, nothing clips or scrolls sideways', async () => {
    const p = await home(B, 390, { record: graded(26, 14) });
    const r = await p.evaluate(() => ({ top: document.querySelector('.hm-play')?.getBoundingClientRect().bottom, over: document.documentElement.scrollWidth > innerWidth }));
    assert.ok(r.top < 844, 'first play below the first screen: ' + r.top); assert.ok(!r.over);
    assert.deepStrictEqual(await clipped(p), []);
    await shot(p, 'home-390');
    await p.context().close();
  });
  await t('a young record shows hits and misses, not a rate; none says so', async () => {
    let p = await home(B, 1280, { record: graded(7, 3) });
    let rec = (await p.innerText('.hm-rec')).replace(/\s+/g, ' ');
    assert.match(rec, /Player props 7–3 hits–misses · a hit rate shows from 25/); assert.doesNotMatch(rec, /%/);
    await p.context().close();
    p = await home(B, 1280, { record: [] });
    assert.match(await p.textContent('.hm-rec'), /No graded picks yet/);
    await p.context().close();
  });
  await t('Top plays switched off: the best-edge card comes back, its figures in the interface face', async () => {
    const p = await home(B, 1280, { off: ['plays'] });
    assert.ok(!(await p.$('.hm-today'))); await p.waitForSelector('[aria-label^="Best edge"] .hm-nums', { timeout: 8000 });
    assert.deepStrictEqual(await clipped(p), []);
    await p.context().close();
  });
  await done(B);
})();
