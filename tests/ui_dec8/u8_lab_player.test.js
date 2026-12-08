// U8 (Dec 8 review): when there is no line, the Lab and the player page still help: they say why, when to look again,
// offer to tell you, and show what is known; Enter in the Lab's player box works; a player page with a line shows it
// with the evidence in the Predictions card's own words.
// Run: node tests/ui_dec8/u8_lab_player.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png') }) };
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
// design v2 re-check: nothing past the screen's edge, even where an ancestor clips it (scrollWidth misses that); rows
// that scroll sideways on purpose (inside the screen) are skipped
const inside = (p, sel) => p.evaluate(sel => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll(sel)].filter(e => { const b = e.getBoundingClientRect();
  if (!b.width || (b.right <= vw + 1 && b.left >= -1)) return false; for (let a = e.parentElement; a; a = a.parentElement) { const r = a.getBoundingClientRect(); if (/auto|scroll/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth && r.right <= vw + 1 && r.left >= -1) return false } return true }).map(e => (e.className || e.tagName).toString().slice(0, 40)) }, sel);
const TZ = 'America/New_York', NOW = Date.UTC(2026, 11, 8, 19, 41);   // Tue Dec 8, 2:41 PM Eastern
const H = 36e5, D = 864e5;

// board rows as /api/lab/board sends them (the shape tests/ui_lab.test.js uses)
const log = (vals, opp = 'Grizzlies', abbr = 'MEM') => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? opp : 'Lakers', i % 4 === 0 ? abbr : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const row = o => ({ player: o.player, team: o.team || 'MIN', opp: o.opp || 'MEM', k: o.k || 'pts', label: o.label || 'Points', line: o.line ?? 20.5, side: o.side || 'over', start: new Date(o.start || NOW + 4 * H).toISOString(), photo: '',
  books: ['prizepicks', 'sleeper'], offers: o.offers || [{ book: 'prizepicks', line: o.line ?? 20.5 }, { book: 'sleeper', line: o.line ?? 20.5, pOver: o.pOver ?? .5 }], games: log(o.vals || [22, 25, 19, 24, 27, 21, 23, 26, 20, 24, 22, 25]), l10: 0, teamOk: true, teamName: o.teamName || 'Timberwolves',
  // what the verified market service adds (markets.py): an id, the open status, the event and the provider's read time
  mid: `nba:${o.player}:${o.k || 'pts'}`, status: 'open', eventId: 'ev-' + (o.team || 'MIN'), verifiedAt: Math.round(NOW / 1000) - 60 });
const MANY = Array.from({ length: 47 }, (_, i) => row({ player: `Player ${String.fromCharCode(65 + i % 26)}${i}`, line: 10.5 + i }));
const gone = (n, status, reason) => Array.from({ length: n }, (_, i) => ({ mid: `${status}${i}`, player: `Gone ${status} ${i}`, team: 'MIN', opp: 'MEM', k: 'pts', label: 'Points', line: 20.5, side: 'over', books: ['prizepicks'], status, reason, start: new Date(NOW - H).toISOString() }));
const REMOVED = [...gone(118, 'started', 'The game has started'), ...gone(5, 'closed', 'Market suspended'), ...gone(2, 'player_out', 'Ruled out on the injury report')];
const board = (o = {}) => ({ at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, rows: o.rows || [], removed: o.removed || [], providers: o.providers || { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: o.posts || {}, verified: true });
// every sport's board; nba gets the fixture, the rest are empty with the same health
async function boards(ctx, nba, rest = {}) {
  ctx.boardHits = 0;
  await ctx.route(/\/api\/lab\/board\?sport=/, r => { ctx.boardHits++; const sp = new URL(r.request().url()).searchParams.get('sport'), b = typeof nba === 'function' ? nba(sp) : sp === 'nba' ? nba : board(rest);
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) }) });
}
const SEARCH = { 'Jalen Johnson': [{ id: '4701', displayName: 'Jalen Johnson', sport: 'basketball', league: 'nba', type: 'player', isActive: true, teamRelationships: [{ displayName: 'Atlanta Hawks' }] }] };
async function search(ctx) {
  await ctx.route(/site\.api\.espn\.com\/apis\/common\/v3\/search/, r => { const u = new URL(r.request().url()), q = u.searchParams.get('query'), ty = u.searchParams.get('type');
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ items: ty === 'player' ? SEARCH[q] || [] : [] }) }) });
}
const lab = async (w, nba, o = {}) => {
  const p = await B.page(w, '#/lab', { tz: TZ, clock: NOW, before: async ctx => { await boards(ctx, nba, o.rest); await search(ctx); p0 = ctx } });
  await p.waitForSelector('[data-labtool="props"]', { timeout: 15000 }); await p.click('[data-labtool="props"]'); await p.waitForSelector('#pxBody[aria-busy="false"]', { timeout: 15000 }); await p.waitForTimeout(500);
  p.ctx = p0; return p;
};
let p0 = null;
const typeQ = async (p, q) => { await p.fill('#pxQ', q); await p.waitForTimeout(400) };

// a basketball game log in ESPN's shape: newest first, points and minutes, home and away
const gamelog = vals => { const evs = vals.map((v, i) => ({ eventId: 'g' + i, stats: [String(34 - (i % 4)), String(v), '7', '8'] }));
  return { labels: ['MIN', 'PTS', 'REB', 'AST'], events: Object.fromEntries(vals.map((_, i) => ['g' + i, { gameDate: new Date(NOW - (i + 2) * D).toISOString(), atVs: i % 2 ? '@' : 'vs', opponent: { abbreviation: 'OPP' }, gameResult: 'W', score: '110-100' }])),
    seasonTypes: [{ displayName: '2025-26 Regular Season', categories: [{ type: 'event', events: evs }] }] } };
const LOG = gamelog([28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24]);
const lebron = (o = {}) => row({ player: 'LeBron James', team: 'LAL', opp: 'BOS', teamName: 'Lakers', line: 24.5, pOver: .45, start: NOW + 5 * H, vals: [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24], ...o });
const player = async (w, nba, o = {}) => {
  const p = await B.page(w, '#/basketball', { tz: TZ, clock: NOW, before: async ctx => {
    await boards(ctx, nba);
    await ctx.route(/athletes\/1966\/gamelog/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(LOG) }));
    if (o.schedule) await ctx.route(/teams\/13\/schedule/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events: [
      { date: new Date(NOW + D + 5 * H).toISOString(), competitions: [{ status: { type: { state: 'pre' } }, broadcasts: [], competitors: [{ homeAway: 'home', team: { id: '13', location: 'Los Angeles' } }, { homeAway: 'away', team: { id: '2', location: 'Boston', displayName: 'Boston Celtics' } }] }] }] }) }));
  } });
  await p.evaluate(() => window.flEdge.board('nba')); await p.waitForTimeout(300);
  await p.evaluate(() => openBbPlayer('1966', 'nba')); await p.waitForTimeout(2500);
  if (w >= 900) { await p.click('[data-act="expand"]'); await p.waitForTimeout(800) }   // the full player page, as "Open full player page" shows it
  return p;
};
let B;

(async () => {
  B = await boot();

  /* ---------- Part 1: the Lab ---------- */
  await t('Lab (a): a name that matches nothing says so with the counts, Clear the name and Show all 47 open lines', async () => {
    for (const w of [1280, 390]) {
      const p = await lab(w, board({ rows: MANY })); await typeQ(p, 'Jalen Johnson');
      const r = await p.evaluate(() => ({ head: document.querySelector('#pxBody .emp b')?.textContent || '', btns: [...document.querySelectorAll('#pxBody .emp button')].map(b => b.textContent.trim()) }));
      console.log('   ', w, JSON.stringify(r));
      await shot(p, `u8-lab-filtered-${w}`);
      assert.strictEqual(r.head, '0 lines for “Jalen Johnson” in All sports');
      assert.ok(r.btns.includes('Clear the name') && r.btns.includes('Show all 47 open lines'), r.btns.join(' | '));
      assert.ok(await noOverflow(p));
      assert.deepStrictEqual(await inside(p, '.px, .px *'), [], 'past the edge');
      await p.click('#pxBody .emp button:has-text("Show all 47 open lines")'); await p.waitForTimeout(400);
      assert.match(await p.textContent('.px-sum'), /^47 open lines/);
      await p.context().close();
    }
  });

  await t('Lab (b): no lines at all says when we check and, with 14 days of history, when lines usually post', async () => {
    const p = await lab(1280, board({ posts: { prizepicks: { days: 9, median: 11 * 3600 } } }));
    const txt = (await p.textContent('#pxBody .emp')).replace(/\s+/g, ' ');
    console.log('   ', txt.slice(0, 220));
    await shot(p, 'u8-lab-nolines-1280');
    assert.match(txt, /No lines posted yet for today’s games/); assert.match(txt, /We check every 15 minutes\./);
    assert.match(txt, /PrizePicks lines usually post by 11:00 AM ET on game day, based on the last 9 game days\./);
    await p.context().close();
    const q = await lab(390, board());
    const t2 = (await q.textContent('#pxBody .emp')).replace(/\s+/g, ' ');
    await shot(q, 'u8-lab-nolines-390');
    assert.match(t2, /We check every 15 minutes\./); assert.ok(!/usually post/.test(t2), 'a post time without history: ' + t2);
    assert.ok(await noOverflow(q)); await q.context().close();
  });

  await t('Lab (c): a provider that did not answer is named, and Try again asks again', async () => {
    const p = await lab(1280, board({ providers: { prizepicks: { ok: false, error: 'HTTP 503' }, sleeper: { ok: true } } }));
    const txt = (await p.textContent('#pxBody .emp')).replace(/\s+/g, ' ');
    await shot(p, 'u8-lab-failed-1280');
    assert.match(txt, /PrizePicks didn’t answer/);
    const before = p.ctx.boardHits; await p.click('#pxBody .emp [data-px="reload"]'); await p.waitForTimeout(800);
    assert.ok(p.ctx.boardHits > before, 'Try again did not ask again');
    await p.context().close();
  });

  await t('Lab: "Tell me when lines post" registers one alert, shows it, and Turn off removes it', async () => {
    const p = await lab(1280, board());
    await p.click('#pxBody [data-px="tell"]'); await p.waitForTimeout(300);
    let r = await p.evaluate(() => ({ n: window.flAlerts.settings().posts.filter(w => w.on).length, told: document.querySelector('#pxBody .px-told')?.textContent.replace(/\s+/g, ' ') || '' }));
    assert.strictEqual(r.n, 1); assert.match(r.told, /You’ll be told when lines post\. Turn off/);
    await p.click('#pxBody [data-px="untell"]'); await p.waitForTimeout(300);
    r = await p.evaluate(() => ({ n: window.flAlerts.settings().posts.filter(w => w.on).length, btn: !!document.querySelector('#pxBody [data-px="tell"]') }));
    assert.strictEqual(r.n, 0); assert.ok(r.btn);
    await p.context().close();
  });

  await t('Lab: a player watch rings once when the first line appears, with no duplicate', async () => {
    let live = false;
    const p = await lab(1280, sp => sp === 'nba' ? board({ rows: live ? [...MANY, row({ player: 'Jalen Johnson', team: 'ATL', teamName: 'Hawks' })] : MANY }) : board());
    await typeQ(p, 'Jalen Johnson');
    const btn = await p.textContent('#pxBody [data-px="tell"]'); assert.strictEqual(btn.trim(), 'Tell me when Jalen Johnson’s first line posts');
    await p.click('#pxBody [data-px="tell"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.evaluate(() => window.flAlerts.settings().posts.map(w => [w.sport, w.player, w.on])), [['all', 'Jalen Johnson', true]]);
    live = true;
    await p.evaluate(async () => { await window.flMarkets.list({ force: true }); window.flAlerts.check() }); await p.waitForTimeout(400);
    await p.evaluate(() => window.flAlerts.check()); await p.waitForTimeout(200);
    const inbox = await p.evaluate(() => window.flInbox.list().filter(x => /Jalen Johnson/.test(x.title)).map(x => x.title));
    console.log('   inbox', JSON.stringify(inbox));
    assert.deepStrictEqual(inbox, ['Jalen Johnson: first line posted']);
    await p.context().close();
  });

  await t('Lab: with nothing open, "Taken off the board" is open with a summary that sums to 125; with open lines it is closed', async () => {
    const p = await lab(1280, board({ removed: REMOVED }));
    const r = await p.evaluate(() => ({ open: document.querySelector('.px-gone')?.open, sum: document.querySelector('.px-gsum')?.textContent || '' }));
    await shot(p, 'u8-lab-removed-1280');
    console.log('   ', r.sum);
    assert.strictEqual(r.open, true); assert.strictEqual(r.sum, '125 lines are off the board: game started (118), market closed (5), player ruled out (2).');
    const nums = [...r.sum.matchAll(/\((\d+)\)/g)].map(m => +m[1]); assert.strictEqual(nums.reduce((a, b) => a + b, 0), 125);
    await p.context().close();
    const q = await lab(1280, board({ rows: MANY, removed: REMOVED }));
    assert.strictEqual(await q.evaluate(() => document.querySelector('.px-gone')?.open), false); assert.strictEqual(await q.evaluate(() => !!document.querySelector('.px-gsum')), false);
    await q.context().close();
  });

  await t('Lab: Enter on a player name opens that player; a typo keeps the filter and says so; Escape clears; the box is a search form', async () => {
    for (const w of [1280, 390]) {
      const p = await lab(w, board({ rows: MANY }));
      assert.strictEqual(await p.evaluate(() => document.getElementById('pxQ').closest('form')?.getAttribute('role')), 'search');
      assert.strictEqual(await p.getAttribute('#pxQ', 'enterkeyhint'), 'search');
      await p.fill('#pxQ', 'Jalen Jonson'); await p.press('#pxQ', 'Enter'); await p.waitForTimeout(1200);
      assert.strictEqual(await p.textContent('#pxSay'), 'No player named “Jalen Jonson”. Showing lines that contain those letters.');
      assert.strictEqual(await p.inputValue('#pxQ'), 'Jalen Jonson');
      await p.press('#pxQ', 'Escape'); await p.waitForTimeout(300);
      assert.strictEqual(await p.inputValue('#pxQ'), ''); assert.strictEqual((await p.textContent('#pxSay')).trim(), '');
      await p.fill('#pxQ', 'Jalen Johnson'); await p.press('#pxQ', 'Enter'); await p.waitForTimeout(1500);
      const opened = await p.evaluate(() => (document.getElementById('labWs')?.innerText || '').includes('Jalen Johnson') || /Jalen%20Johnson|Jalen Johnson/.test(decodeURIComponent(location.hash)));
      assert.ok(opened, 'the player did not open');
      assert.ok(await noOverflow(p)); await p.context().close();
    }
  });

  await t('Lab: the summary says "for your filters" and the clock time of the check', async () => {
    const p = await lab(1280, board({ rows: MANY })); await typeQ(p, 'Jalen Johnson');
    assert.strictEqual((await p.textContent('.px-sum')).replace(/\s+/g, ' ').trim(), '0 open lines for your filters · checked 2:41 PM (47 hidden by filters)');
    await p.context().close();
  });

  /* ---------- Part 2: the player page ---------- */
  await t('Player page with a line: the line, prices, chance, hit rate, grade and top thing to weigh, in the Predictions card’s words', async () => {
    for (const w of [1280, 390]) {
      const p = await player(w, board({ rows: [lebron(), ...MANY.slice(0, 3)] }), { schedule: true });
      const r = await p.evaluate(() => { const c = document.querySelector('.lnc-on'); if (!c) return null; const m = window.flMarkets.open('nba').find(x => x.name === 'LeBron James'), PD = window.flPredictions;
        return { mk: c.querySelector('.lnc-mk')?.textContent, want: m.text, pr: c.querySelector('.lnc-pr')?.textContent.replace(/\s+/g, ' '), ch: c.querySelector('.lnc-ch b')?.textContent, ours: Math.round(m.ours * 100) + '%',
          hr: c.querySelector('.lnc-tiers li')?.textContent.replace(/\s+/g, ' '), hrWant: `Hit rate, ${m.smp.label}${m.smp.hits} of ${m.smp.n}`, g: c.querySelector('.lnc-g span')?.textContent, gWant: PD.gradeOf(m)?.word,
          w: c.querySelector('.lnc-w b')?.textContent || '', wWant: PD.warnsOf(m)[0]?.[0] || '', acts: [...c.querySelectorAll('.lnc-acts button')].map(b => b.textContent.trim()),
          tilesTop: document.querySelector('.pfh-stats')?.getBoundingClientRect().top ?? null, stripTop: c.querySelector('.kit-strip')?.getBoundingClientRect().top ?? null, cardH: c.getBoundingClientRect().height } });
      console.log('   ', w, JSON.stringify(r));
      await shot(p, `u8-player-line-${w}`);
      assert.ok(r, 'no line card');
      assert.strictEqual(r.mk, r.want); assert.match(r.pr, /^Over 45% · Under 55%/); assert.strictEqual(r.ch, r.ours);
      assert.strictEqual(r.hr, r.hrWant); assert.strictEqual(r.g, r.gWant); assert.strictEqual(r.w, r.wWant);
      assert.deepStrictEqual(r.acts, ['Open the research', 'Add to board', 'Compare']);
      // design v2: with a line, the first phone screen is for the bet (the hit-rate strip); the season tiles follow the card
      if (w === 390) assert.ok(r.stripTop != null && r.stripTop < 844, `the hit-rate strip starts at ${r.stripTop}px`);
      assert.ok(await noOverflow(p)); await p.context().close();
    }
  });

  await t('Player page without a line: no chance, hit rate or edge; form labelled "Form, not a bet"; Tell me when it posts works', async () => {
    for (const w of [1280, 390]) {
      const p = await player(w, board({ rows: MANY.slice(0, 3) }), { schedule: true });
      const r = await p.evaluate(() => { const c = document.querySelector('.lnc-off'), hero = document.querySelector('.pfh'); if (!c) return null;
        return { h: c.querySelector('.lnc-h').textContent, next: c.querySelector('.lnc-next')?.textContent || '', tag: c.querySelector('.lnc-tag')?.textContent || '', form: [...c.querySelectorAll('.lnc-form li')].map(li => li.textContent),
          heroTxt: hero.innerText, ctx: [...c.querySelectorAll('.lnc-ctx dt')].map(d => d.textContent), tilesTop: document.querySelector('.pfh-stats')?.getBoundingClientRect().top ?? null } });
      console.log('   ', w, JSON.stringify({ ...r, heroTxt: undefined }));
      await shot(p, `u8-player-noline-${w}`);
      assert.ok(r, 'no card');
      assert.strictEqual(r.h, 'No line posted yet for LeBron James.'); assert.match(r.next, /^Next game: vs Boston · Tomorrow /);
      assert.strictEqual(r.tag, 'Form, not a bet: no line has been posted.');
      assert.match(r.form[0], /points a game over the last 10, against 25 this season/); assert.match(r.form[1], /^Above the season average in \d+ of 10 games$/);
      assert.ok(!/Floodlight’s chance|Floodlight chance|Hit rate|edge|\d+%/.test(r.heroTxt.replace(/Field goal %/g, '')), 'a chance, hit rate or edge without a line');
      assert.ok(r.ctx.includes('Schedule') && r.ctx.includes('Availability'), r.ctx.join(','));
      if (w === 390) assert.ok(r.tilesTop != null && r.tilesTop < 844, `stat tiles start at ${r.tilesTop}px`);
      if (w === 390) assert.deepStrictEqual(await inside(p, '.pfh-id, .pfh-id *'), [], 'past the edge');
      await p.click('[data-lctell="on"]'); await p.waitForTimeout(400);
      assert.ok(await p.evaluate(() => !!window.flAlerts.postsFor({ sport: 'nba', player: 'LeBron James' })));
      assert.match(await p.textContent('.lnc-off .px-told'), /You’ll be told when LeBron James’s first line posts\./);
      await p.click('[data-lctell="off"]'); await p.waitForTimeout(400);
      assert.ok(await p.evaluate(() => !window.flAlerts.postsFor({ sport: 'nba', player: 'LeBron James' })));
      assert.ok(await noOverflow(p)); await p.context().close();
    }
  });

  await t('Player page: a context row is left out when its source is absent', async () => {
    const p = await player(1280, board({ rows: MANY.slice(0, 3) }));
    const r = await p.evaluate(() => ({ ctx: [...document.querySelectorAll('.lnc-ctx dt')].map(d => d.textContent), next: !!document.querySelector('.lnc-next') }));
    assert.ok(!r.ctx.includes('Schedule'), 'a schedule row with no schedule'); assert.strictEqual(r.next, false);
    await p.context().close();
  });

  await done(B);
})();
