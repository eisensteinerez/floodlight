// Lab Tools, round 2: the first-visit tour (once, Lab only, X or Esc ends it for good), the Lab dock (only when it holds
// something, folds away), the Glossary page and the "?" beside each stat term, and Compare's sport pills, Edge and
// Matchup rows and its bar chart per player.
// Run: node tests/design/lt2_lab_tools.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const F = require('../fixtures/lab_board');
const TZ = 'America/New_York';
// a player's game log in the shape /api/lab/player gives, built from the fixture board's rows
function playerOf(sport, name) {
  const rows = (F.ROWS[sport] || []).filter(r => r.player.toLowerCase() === String(name).toLowerCase());
  if (!rows.length) return { error: 'No player by that name.' };
  const byDate = new Map();
  for (const r of rows) for (const [v, home, min, opp, oppAbbr, date] of r.games) { const g = byDate.get(date) || { id: date, date, opp, oppAbbr, home, min, v: {} }; g.v[r.k] = v; byDate.set(date, g) }
  return { name: rows[0].player, team: rows[0].team, photo: '', games: [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)), stats: rows.map(r => ({ k: r.k, l: r.label, n: r.games.length })), lines: rows.map(r => ({ k: r.k, line: r.line })), next: { opp: rows[0].opp } };
}
async function open(B, w, hash, o = {}) {
  const p = await B.page(w, hash, { tz: TZ, clock: F.NOW, before: async ctx => {
    if (o.ls) await ctx.addInitScript(ls => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, JSON.stringify(v)) }, o.ls);
    await ctx.addInitScript(([tour, cmp, watch, views]) => { if (views) localStorage.setItem('fl.pbViews', JSON.stringify(views)); localStorage.setItem('floodlight-theme', 'floodlight'); if (tour) localStorage.setItem('fl.labTour', tour); else localStorage.removeItem('fl.labTour');
      if (cmp) localStorage.setItem('fl.labCompare', JSON.stringify(cmp)); if (watch) localStorage.setItem('fl.labWatch', JSON.stringify(watch)) }, [o.tour === undefined ? '"done"' : o.tour, o.cmp || null, o.watch || null, o.views || null]);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(F.board(sp)) }) });
    if (o.before) await o.before(ctx);
    await ctx.route(/\/api\/lab\/player\?/, r => { const u = new URL(r.request().url()); const d = playerOf(u.searchParams.get('sport'), u.searchParams.get('name')); r.fulfill({ status: d.error ? 404 : 200, contentType: 'application/json', body: JSON.stringify(d) }) });
  } });
  await p.waitForSelector(o.wait || '#labNav a', { timeout: 20000 }); await p.waitForTimeout(o.settle ?? 400); return p;
}

(async () => {
  const B = await boot();

  await t('Tour (Dec 12 redesign): never opens by itself, even on a first Lab visit; it opens from the shortcuts; Esc or X closes it', async () => {
    const p = await open(B, 1440, '#/lab', { tour: null, settle: 1600 });
    await p.waitForTimeout(1500);
    assert.strictEqual(await p.$('.la-tour'), null, 'no automatic tour on a first Lab visit');
    await p.keyboard.press('Shift+Slash'); await p.waitForSelector('.la-keys');
    await p.click('.la-keys [data-lad="tour"]'); await p.waitForSelector('.la-tour');
    assert.ok(await p.$('.la-tour .la-tour-x'), 'it has a close button');
    await p.evaluate(() => { location.hash = '#/predictions' }); await p.waitForTimeout(600);
    assert.strictEqual(await p.$('.la-tour'), null, 'leaving the Lab closes it');
    await p.evaluate(() => { location.hash = '#/lab' }); await p.waitForTimeout(800);
    await p.evaluate(() => window.flLabActs.tour()); await p.waitForSelector('.la-tour');
    await p.locator('body').click({ position: { x: 5, y: 400 } }); await p.keyboard.press('Escape');
    assert.strictEqual(await p.$('.la-tour'), null, 'Esc closes it from anywhere');
    await p.evaluate(() => window.flLabActs.tour()); await p.click('.la-tour-x'); assert.strictEqual(await p.$('.la-tour'), null);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Dock: never on the Lab pages (the Lab menu covers them); elsewhere only when it holds something, and it folds to one pill', async () => {
    const watch = [{ key: 'p:nba:anthony edwards', kind: 'player', sport: 'nba', name: 'Anthony Edwards', team: 'MIN', at: F.NOW - 864e5, seen: { at: F.NOW - 864e5, lines: {}, st: null } }];
    const p = await open(B, 1440, '#/lab/watchlist', { watch });
    assert.strictEqual(await p.$('.la-dock:not([hidden])'), null);
    await p.evaluate(() => { location.hash = '#/boards' }); await p.waitForTimeout(600);
    await p.waitForSelector('.la-dock:not([hidden])');
    assert.deepStrictEqual(await p.$$eval('.la-dock a', as => as.map(a => a.textContent.trim())), ['Watchlist1'], 'only what it holds');
    await p.click('[data-ladock]'); await p.waitForTimeout(100);
    assert.ok(await p.$eval('.la-dock', d => d.classList.contains('is-min')));
    assert.strictEqual(await p.$$eval('.la-dock a', as => as.length), 0);
    assert.strictEqual(await p.getAttribute('[data-ladock]', 'aria-expanded'), 'false');
    const q = await open(B, 1440, '#/boards', { wait: '#pg-boards, .bd' });
    assert.strictEqual(await q.$('.la-dock:not([hidden])'), null, 'nothing kept, no dock');
  });

  await t('Glossary page: every term in a group, ?t= opens on one term, search narrows it; the "?" beside a term says what it means', async () => {
    const p = await open(B, 1440, '#/lab/glossary?t=dvp', { wait: '.ld-gl-l' });
    assert.strictEqual(await p.$eval('#labNav [aria-current="page"]', a => a.textContent), 'Glossary');
    assert.ok(await p.$$eval('.ld-gl-i', d => d.length) >= 25);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'ldterm-dvp');
    await p.fill('#ldGlQ', 'push'); await p.waitForTimeout(100);
    assert.ok((await p.$$eval('.ld-gl-i:not([hidden]) dt', d => d.map(x => x.textContent))).includes('Push'));
    await p.fill('#ldGlQ', 'zzzz'); await p.waitForTimeout(100);
    assert.ok(await p.isVisible('#ldGlNone'));
  });

  await t('Compare: sport pills with tonight’s line counts open on a sport that has lines; Edge and Matchup rows; a bar chart per player on one scale', async () => {
    const p = await open(B, 1440, '#/lab/compare', { cmp: { sport: 'wnba', k: '', players: [] }, wait: '.ld-page' });
    await p.waitForFunction(() => document.querySelector('.ld-sp-ui [aria-checked="true"]')?.textContent.match(/NBA|NHL|NFL/), null, { timeout: 8000 });
    assert.ok(await p.$('select.inp#ldCmpStat'), 'the stat picker is the shared pill dropdown');
    const nba = F.ROWS.nba.filter(r => r.k === 'pts').slice(0, 2).map(r => r.player);
    await p.evaluate(names => window.flLabActs.compare.set({ sport: 'nba', k: 'pts', players: names.map(name => ({ name })) }), nba);
    await p.evaluate(() => { location.hash = '#/lab/overview'; }); await p.evaluate(() => { location.hash = '#/lab/compare' });
    // premium v3 (W5): one column per player with the Lab's chart (flChart); the full table moved into "All numbers side by side"
    await p.waitForSelector('.ld-ct tr.ld-er', { state: 'attached', timeout: 8000 }); await p.waitForSelector('.ld-col .ld-fc .flc', { timeout: 8000 });
    const rows = await p.$$eval('.ld-ct tbody th', th => th.map(x => x.textContent.replace('?', '').trim()));
    for (const r of ['Line', 'Edge', 'L5', 'L10', 'L20', 'Season', 'H2H', 'Matchup']) assert.ok(rows.includes(r), r);
    assert.ok(rows.indexOf('Season') === rows.indexOf('L20') + 1, 'Season sits beside L20');
    assert.strictEqual(await p.$$eval('.ld-col .ld-fc .flc', f => f.length), 2, 'one chart per player');
    // the scales: the same top when flChart can be given one, otherwise said in words (a common top waits on flChart's yMax, W2)
    await p.waitForFunction(() => document.getElementById('ldScale')?.textContent, null, { timeout: 4000 });
    const tops = await p.$$eval('.ld-col .ld-fc', fs => fs.map(f => Math.max(...[...f.querySelectorAll('.flc-yt')].map(t => +t.textContent).filter(Number.isFinite))));
    const say = await p.textContent('#ldScale');
    if (new Set(tops).size === 1) assert.match(say, /^Same scale, 0 to \d/); else assert.match(say, /^Scales differ: .+ up to \d.*, .+ up to \d/, say);
    assert.match(await p.$eval('.ld-ct tr:has(th .la-q[data-latip="matchup"]) td', td => td.textContent), /games? vs |No games vs /, 'the matchup says how many games against the opponent');
    for (const r of ['Opp rank', 'Average, last 10', 'Median, last 10', 'Minutes, last 5']) assert.ok(rows.includes(r), r);
    for (const r of ['Average, last 10', 'Median, last 10']) assert.ok((await p.$$eval(`.ld-ct tbody tr`, (trs, r) => trs.filter(tr => tr.querySelector('th').textContent.replace('?', '').trim() === r).flatMap(tr => [...tr.querySelectorAll('td')].map(td => td.textContent)), r)).every(x => /\d+ games?|–/.test(x)), `${r}: every number carries its games`);
    assert.match(await p.textContent('.ld-win-say'), /has the best number in \d+ of \d+ rows|No clear winner/, 'the winner is said in words');
    assert.ok(await p.$('.ld-ct td.ld-best'), 'the best number in a row is marked');
    await p.click('[data-ldall] > summary'); await p.waitForSelector('.ld-ct tr.ld-er .la-q', { state: 'visible' });
    await p.click('.ld-ct tr.ld-er .la-q'); await p.waitForSelector('.la-bub:not([hidden])');
    assert.match(await p.textContent('.la-bub'), /Supported edge/);
    await p.keyboard.press('Escape'); assert.ok(await p.$eval('.la-bub', b => b.hidden));
    assert.ok(await p.$('.ld-all .ld-svg'), 'every player on one chart, under All numbers');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Round 4: the Glossary chart card draws the shared bar chart from a real line; My views reads and reopens a saved Prop Board view; the slip saves as an image', async () => {
    const p = await open(B, 400, '#/lab/glossary', { wait: '.ld-gl', views: [{ id: 'v1', name: 'Hot overs', qs: 'side=over&min=70', at: 1 }] });
    await p.waitForSelector('#ldHrEx .kit-bars-svg', { timeout: 8000 });
    assert.match(await p.textContent('.ld-hr-who'), /tonight/);
    assert.deepStrictEqual(await p.$$eval('.ld-hr-d dt', d => d.map(x => x.textContent)), ['Hit rate', 'Edge', 'Sample size (n)', 'DvP', 'Streak']);
    await p.click('.ld-hr-d [data-ldglt="dvp"]'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'ldterm-dvp');
    await p.evaluate(() => { location.hash = '#/lab/overview' }); await p.evaluate(() => { location.hash = '#/lab/glossary?t=hr' }); await p.waitForTimeout(900);
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'ldHrH', '?t=hr opens on How to read a chart');
    await p.evaluate(() => { location.hash = '#/lab/watchlist' }); await p.waitForSelector('.ld-v', { timeout: 8000 });
    assert.match(await p.textContent('.ld-v small'), /overs · L10 70%\+/);
    await p.waitForFunction(() => /match/.test(document.querySelector('.ld-v-n')?.textContent || ''), null, { timeout: 8000 });
    assert.strictEqual(await p.getAttribute('.ld-v', 'href'), '#/lab/explorer?side=over&min=70');
    const leg = F.ROWS.nba.find(r => r.k === 'pts');
    await p.evaluate(r => window.flLabActs.slip.toggle({ sport: 'nba', name: r.player, team: r.team, opp: r.opp, k: 'pts', label: 'Points', line: r.line, side: 'over' }), leg);
    await p.evaluate(() => { location.hash = '#/lab/slip' }); await p.waitForSelector('[data-lds="image"]', { timeout: 8000 });
    const sz = await p.evaluate(async () => { const b = await window.flLabDesk.slipImage(); return b && b.type === 'image/png' ? b.size : 0 });
    assert.ok(sz > 5000, 'a PNG card');
    const over = await p.evaluate(() => [...document.querySelectorAll('.ld-page *')].filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !e.closest('.ld-vl,.lab-sports,.kit-chips,.sr-only')).length);
    assert.strictEqual(over, 0, 'nothing runs off a 400px screen');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Round 5: Compare offers tonight’s top-2 starters and recent players; the Glossary chart draws at once from the kept example; an empty Watchlist explains saved views; the "+" adds to the slip', async () => {
    const p = await open(B, 400, '#/lab/compare', { wait: '.ld-page', cmp: { sport: 'nba', k: '', players: [] }, ls: { 'fl.labCmpEx': 'cleared' } });
    await p.waitForSelector('.ld-st', { timeout: 8000 });
    assert.match(await p.textContent('.ld-st b'), /Compare tonight’s top 2 \w+ (plays|edges)/);   // fix round: starters rank by the one Edge
    await p.click('.ld-st'); await p.waitForSelector('.ld-ct tr.ld-er', { state: 'attached', timeout: 8000 });
    assert.strictEqual(await p.evaluate(() => window.flLabActs.compare.get().players.length), 2);
    assert.ok((await p.evaluate(() => JSON.parse(localStorage.getItem('fl.labCmpRecent') || '[]').length)) >= 2, 'the pair is remembered');
    await p.evaluate(() => { location.hash = '#/lab/glossary' }); await p.waitForSelector('#ldHrEx .kit-bars-svg', { timeout: 8000 });
    assert.ok(await p.evaluate(() => !!localStorage.getItem('fl.labHrEx')), 'the example is kept');
    await p.route(/\/api\/lab\/board\?sport=/, r => setTimeout(() => r.continue().catch(() => {}), 6000));
    await p.reload(); await p.waitForSelector('.ld-gl', { timeout: 8000 });
    assert.ok(await p.$('#ldHrEx .kit-bars-svg'), 'drawn at once from the kept example, before the board answers');
    assert.match(await p.textContent('#ldHrEx .ld-foot'), /From the board you last loaded/);
    await p.evaluate(() => { location.hash = '#/lab/watchlist' }); await p.waitForSelector('.ld-emp', { timeout: 8000 });
    assert.match(await p.textContent('.ld-emp'), /(save on the Prop Board|Prop Board views you save)/); assert.ok(await p.$('.ld-emp [data-ldc="board"]'));   // fix round: the views are named "Prop Board views" (the star is the Watchlist, the bookmark is Boards)
    assert.match(await p.textContent('.ld-emp .kit-state'), /Star a player line to follow it here/, 'the empty state says what to do (premium v3)');
    const leg = F.ROWS.nba.find(r => r.k === 'pts');
    await p.evaluate(r => { const d = document.createElement('div'); d.id = 'plusHost'; d.innerHTML = window.flLabActs.plus({ sport: 'nba', name: r.player, team: r.team, opp: r.opp, k: 'pts', label: 'Points', line: r.line, side: 'over' }); document.querySelector('.ld-page').prepend(d) }, leg);
    await p.click('#plusHost [data-laplus]'); await p.waitForSelector('.la-pm [role="menuitem"]');
    assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.lapm), 'slip', 'the menu opens on its first item');
    await p.keyboard.press('Escape'); assert.strictEqual(await p.$('.la-pm'), null); assert.ok(await p.evaluate(() => document.activeElement.matches('[data-laplus]')));
    await p.click('#plusHost [data-laplus]'); await p.click('.la-pm [data-lapm="slip"]');
    assert.strictEqual(await p.evaluate(() => window.flLabActs.slip.list().length), 1);
    assert.match(await p.textContent('#toasts'), /Added to slip/);
    assert.deepStrictEqual(p.errors.filter(e => !/net::|Failed to load/.test(e)), []);
  });

  await t('Round 6: Compare shows the model\'s edge vs the market with its games; the Slip shows each leg\'s edge or why there is none; the Watchlist says whether a player is on tonight\'s board, with a link to the row', async () => {
    const pts = F.ROWS.nba.filter(r => r.k === 'pts'), a = pts[0], b = pts.find(r => r.player !== a.player);
    const cmp = { sport: 'nba', k: 'pts', players: [{ name: a.player }, { name: b.player }] };
    const watch = [{ key: `q:nba:${a.player.toLowerCase()}:pts`, kind: 'prop', sport: 'nba', name: a.player, team: a.team, k: 'pts', label: 'Points', line: a.line, side: 'over', at: F.NOW - 864e5, seen: { at: F.NOW - 864e5, lines: {}, st: null } },
      { key: 'p:nba:nobody tonight', kind: 'player', sport: 'nba', name: 'Nobody Tonight', team: 'MIN', at: F.NOW - 864e5, seen: { at: F.NOW - 864e5, lines: {}, st: null } }];
    const p = await open(B, 400, '#/lab/compare', { wait: '.ld-page', cmp, watch, before: async q => q.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); const bd = F.board(sp);
      bd.rows = bd.rows.map(x => x.player === a.player && x.k === 'pts' ? { ...x, edgeMkt: 12.3, pMkt: 0.5, adj: { l10: { rate: 0.62, hit: 6, n: 10, k: 5, m: 0.5, prior: 0.5 } } } : x);
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(bd) }) }) });
    await p.waitForSelector('.ld-ct tr.ld-er', { state: 'attached', timeout: 8000 });
    const em = await p.$$eval('.ld-ct tbody tr', trs => { const tr = trs.find(x => x.querySelector('th').textContent.replace('?', '').trim() === 'Hit rate vs market'); return tr ? [...tr.querySelectorAll('td')].map(td => td.textContent) : null });
    assert.ok(em, 'a Hit rate vs market row');
    // fix round: points against the market are shown whole (+12, not +12.3), like the Edge; a decimal claimed a precision
    // a 10-game sample does not have
    assert.match(em[0], /\+12(?![\d.])/); assert.match(em[0], /6\/10 games/, 'the edge carries its games');
    assert.match(em[1], /^[+−±]\d[\d.]* ?adjusted L10 \d+% \(\d+\/\d+ games\)|no two-sided price|only for tonight/, 'an edge with its games, or the reason there is none in words');
    await p.evaluate(r => window.flLabActs.slip.toggle({ sport: 'nba', name: r.player, team: r.team, opp: r.opp, k: 'pts', label: 'Points', line: r.line, side: 'over' }), a);
    await p.evaluate(r => window.flLabActs.slip.toggle({ sport: 'nba', name: r.player, team: r.team, opp: r.opp, k: 'pts', label: 'Points', line: r.line + 5, side: 'over' }), b);
    await p.evaluate(() => { location.hash = '#/lab/slip' }); await p.waitForSelector('.ld-ledge', { timeout: 8000 });
    const le = await p.$$eval('.ld-ledge', s => s.map(x => x.textContent));
    assert.match(le[0], /\+12(?![\d.])/); assert.match(le[0], /n 10/); assert.match(le[1], /other line or side/);
    assert.ok(!/odds|payout|\$/i.test(await p.textContent('.ld-page')), 'no odds or payouts');
    await p.evaluate(() => { location.hash = '#/lab/watchlist' }); await p.waitForSelector('.ld-today', { timeout: 8000 });
    const td = await p.$$eval('.ld-today', s => s.map(x => x.textContent));
    assert.ok(td.some(x => /on tonight’s board v /i.test(x)), 'the watched player is on tonight’s board');
    assert.ok(td.some(x => /No line posted yet today/.test(x)), 'the other is not');
    const href = await p.getAttribute('.ld-today a', 'href');
    assert.ok(href.startsWith('#/lab/explorer?') && /q=/.test(href), 'a link to the Prop Board row');
    const over = await p.evaluate(() => [...document.querySelectorAll('.ld-page *')].filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !e.closest('.ld-vl,.lab-sports,.kit-chips,.sr-only')).length);
    assert.strictEqual(over, 0, 'nothing runs off a 400px screen');
    assert.deepStrictEqual(p.errors.filter(e => !/net::|Failed to load/.test(e)), []);
  });

  await t('Round 7: Compare opens on an example pair with Clear; empty Watchlist and Slip use the shared empty state with one-click lines from tonight; the slip summary counts real L10 games; the tour has 3 steps', async () => {
    const p = await open(B, 1440, '#/lab/compare', { wait: '.ld-page', cmp: { sport: 'nba', k: '', players: [] } });
    await p.waitForSelector('.ld-exn', { timeout: 8000 });
    assert.strictEqual(await p.evaluate(() => window.flLabActs.compare.get().players.length), 2, 'two players from tonight’s board');
    assert.match(await p.textContent('.ld-exn'), /example from tonight’s board/i);
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('fl.labCmpRecent') || '[]').length), 0, 'the example is not a recent comparison');
    await p.click('.ld-ctl-x [data-ldc="clear"]');   // fix round: one Clear (the toolbar's); the example banner lost its own await p.waitForSelector('.ld-st', { timeout: 8000 });
    assert.strictEqual(await p.evaluate(() => window.flLabActs.compare.get().players.length), 0);
    assert.ok((await p.$$('.ld-st')).length >= 1 && (await p.$$('.ld-st')).length <= 3, 'one to three one-tap pairs');
    await p.reload(); await p.waitForSelector('.ld-st', { timeout: 8000 });
    assert.strictEqual(await p.$('.ld-exn'), null, 'once cleared, the example stays away');

    await p.evaluate(() => { location.hash = '#/lab/watchlist' }); await p.waitForSelector('.ld-emp .kit-state', { timeout: 8000 });
    await p.waitForSelector('.ld-sgx', { timeout: 8000 });
    const wl = await p.$$eval('.ld-sgx', b => b.map(x => x.textContent));
    assert.ok(wl.length >= 1 && wl.length <= 3); assert.ok(wl.every(x => /^Watch \S.* (Over|Under) \d/.test(x) && /L10 \d+\/\d+/.test(x)), wl.join(' | '));   // premium v3: the full name and the line in words
    await p.click('.ld-sgx'); assert.strictEqual(await p.evaluate(() => window.flLabActs.watch.list().length), 1);
    assert.match(await p.textContent('#toasts'), /Watching/);

    await p.evaluate(() => { location.hash = '#/lab/slip' }); await p.waitForSelector('.ld-emp .kit-state', { timeout: 8000 });
    await p.waitForSelector('.ld-sgx', { timeout: 8000 });
    assert.match(await p.textContent('.ld-sgx'), /^Add \S.* (Over|Under) \d/);
    await p.click('.ld-sgx'); assert.strictEqual(await p.evaluate(() => window.flLabActs.slip.list().length), 1);
    const leg = F.ROWS.nba.filter(r => r.k === 'pts')[3];
    await p.evaluate(r => window.flLabActs.slip.toggle({ sport: 'nba', name: r.player, team: r.team, opp: r.opp, k: 'pts', label: 'Points', line: r.line, side: 'over' }), leg);
    await p.waitForSelector('.ld-sum', { timeout: 8000 }); await p.waitForFunction(() => /leg-games/.test(document.querySelector('.ld-sum')?.textContent || ''), null, { timeout: 8000 });
    const sum = await p.textContent('.ld-sum');
    assert.match(sum, /Combined L10/); assert.match(sum, /\d+\/\d+ leg-games/); assert.match(sum, /Weakest leg/);
    assert.ok(!/odds|payout|\$/i.test(sum.replace('no payouts', '')), 'no odds or payouts');

    const q = await open(B, 400, '#/lab', { tour: null, settle: 1600 }); await q.evaluate(() => window.flLabActs.tour()); await q.waitForSelector('.la-tour', { timeout: 4000 });
    assert.match(await q.textContent('.la-tour-n'), /1 of 3/); assert.strictEqual(await q.textContent('#laTourT'), 'Prop Board');
    assert.strictEqual(await q.getAttribute('.la-tour-go', 'href'), '#/lab/explorer');
    await q.click('[data-latour="next"]'); assert.strictEqual(await q.textContent('#laTourT'), 'Trends');
    await q.click('[data-latour="next"]'); assert.strictEqual(await q.textContent('#laTourT'), 'Slip');
    await q.click('[data-latour="next"]'); assert.strictEqual(await q.$('.la-tour'), null);
    assert.strictEqual(await q.evaluate(() => localStorage.getItem('fl.labTour')), '"done"', 'gone for good');
    assert.deepStrictEqual(p.errors.filter(e => !/net::|Failed to load/.test(e)), []);
  });

  await t('Round 8: Share slip opens a card preview; the Watchlist gives a next game; Compare charts share one line; stat labels explain themselves', async () => {
    const pts = F.ROWS.nba.filter(r => r.k === 'pts'), a = pts[0], b = pts.find(r => r.player !== a.player);
    const watch = [{ key: 'q:nba:nobody tonight:pts', kind: 'prop', sport: 'nba', name: 'Nobody Tonight', team: 'DEN', k: 'pts', label: 'Points', line: 20.5, side: 'over', at: F.NOW - 864e5, seen: { at: F.NOW - 864e5, lines: {}, st: null } }];
    const p = await open(B, 1440, '#/lab/compare', { wait: '.ld-page', cmp: { sport: 'nba', k: 'pts', players: [{ name: a.player }, { name: b.player }] }, watch,
      before: async q => q.route(/\/api\/lab\/team\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'Denver Nuggets', next: { date: new Date(F.NOW + 26 * 36e5).toISOString(), opp: 'Phoenix Suns', home: true }, games: [] }) })) });
    await p.waitForSelector('.ld-col .ld-fc .flc', { timeout: 8000 });
    assert.strictEqual(await p.getAttribute('[data-ldc="one"][data-v="1"]', 'aria-checked'), 'true', 'one line by default');
    assert.strictEqual(+(await p.inputValue('#ldOneLine')), a.line, 'it starts at the first player’s line');
    // each column's hit rate says the line it counts against (premium v3: columns replaced the small charts)
    const caps = await p.$$eval('.ld-col .ld-kpi:last-child dd small', s => s.map(x => x.textContent)); assert.ok(caps.length === 2 && caps.every(x => x.includes(` ${a.line} in`)), 'every column against that line: ' + caps.join(' / '));
    await p.fill('#ldOneLine', String(a.line + 3)); await p.press('#ldOneLine', 'Enter'); await p.dispatchEvent('#ldOneLine', 'change'); await p.waitForTimeout(400);
    assert.ok((await p.$$eval('.ld-col .ld-kpi:last-child dd small', s => s.map(x => x.textContent))).every(x => x.includes(` ${a.line + 3} in`)), 'the line can be changed');

    await p.evaluate(r => window.flLabActs.slip.toggle({ sport: 'nba', name: r.player, team: r.team, opp: r.opp, k: 'pts', label: 'Points', line: r.line, side: 'over' }), a);
    await p.evaluate(r => window.flLabActs.slip.toggle({ sport: 'nba', name: r.player, team: r.team, opp: r.opp, k: 'pts', label: 'Points', line: r.line, side: 'over' }), b);
    await p.evaluate(() => { location.hash = '#/lab/slip' }); await p.waitForSelector('.ld-legl .kit-hr', { timeout: 8000 });
    assert.match(await p.textContent('[data-lds="image"]'), /Share slip/);
    await p.click('[data-lds="image"]'); await p.waitForSelector('.ld-shr [role="dialog"], .ld-shr', { timeout: 8000 }); await p.waitForSelector('.ld-shr-i');
    assert.ok(await p.$eval('.ld-shr-i', i => i.complete && i.naturalWidth === 1080), 'a 1080 px card');
    assert.ok(await p.$('.ld-shr [data-ldshr="save"]'), 'Download PNG'); assert.ok(!/odds|payout/i.test((await p.textContent('.ld-shr .ld-shr-a'))));
    await p.keyboard.press('Escape'); assert.strictEqual(await p.$('.ld-shr'), null, 'Esc closes it');
    await p.waitForSelector('.ld-leg-h .kit-hr small[data-slt]', { timeout: 4000 });
    await p.hover('.ld-leg-h .kit-hr small[data-slt="l10"]'); await p.waitForSelector('#laStb:not([hidden])', { timeout: 2000 });
    assert.match(await p.textContent('#laStb'), /L5, L10, L20/);

    await p.evaluate(() => { location.hash = '#/lab/watchlist' }); await p.waitForSelector('.ld-today', { timeout: 8000 });
    await p.waitForFunction(() => /Next game: v Phoenix Suns/.test(document.querySelector('.ld-today')?.textContent || ''), null, { timeout: 8000 });
    assert.deepStrictEqual(p.errors.filter(e => !/net::|Failed to load/.test(e)), []);
  });

  await t('Round 9: the slip prices itself leg by leg and flags a shared game; Watchlist moves and Edge now; one games switch drives both Compare charts; tooltips link to the Glossary', async () => {
    const pts = F.ROWS.nba.filter(r => r.k === 'pts'), a = pts[0], b = pts.find(r => r.player !== a.player && r.team === a.team) || pts.find(r => r.player !== a.player);
    const p = await open(B, 1440, '#/lab/compare', { wait: '.ld-page', cmp: { sport: 'nba', k: 'pts', players: [{ name: a.player }, { name: b.player }] } });
    // premium v3: one sample switch above the columns (with the line switch) drives both players' charts
    await p.waitForSelector('.ld-col .ld-fc .flc', { timeout: 8000 });
    assert.strictEqual(await p.$('.ld-ctl [data-ldwin]'), null, 'the games switch is not up in the page controls');
    assert.ok(await p.$('.ld-sync [data-ldwin]'), 'it sits with the columns');
    await p.click('.ld-sync [data-ldwin="5"]'); await p.waitForTimeout(500);
    assert.strictEqual(await p.getAttribute('.ld-sync [data-ldwin="5"]', 'aria-checked'), 'true');
    const bars = await p.$$eval('.ld-col .ld-fc', s => s.map(x => x.querySelectorAll('.flc-b').length));
    assert.ok(bars.length === 2 && bars.every(n => n > 0 && n <= 5), 'both charts show the last 5 games: ' + bars);
    assert.ok((await p.$$eval('.ld-col .ld-kpi:nth-child(2) dd small', s => s.map(x => x.textContent))).every(x => /^[1-5] games?$/.test(x)), 'the numbers use the same 5 games');

    const leg = r => ({ sport: 'nba', name: r.player, team: r.team, opp: r.opp, k: 'pts', label: 'Points', line: r.line, side: 'over' });
    await p.evaluate(([x, y]) => { window.flLabActs.slip.toggle(x); window.flLabActs.slip.toggle(y) }, [leg(a), leg(b)]);
    await p.evaluate(() => { location.hash = '#/lab/slip' }); await p.waitForSelector('.ld-mo', { timeout: 8000 });
    const mo = await p.textContent('.ld-mo');
    assert.match(mo, /Model chance vs market/); assert.match(mo, /\d of 2 legs have both/); assert.ok(!/odds|payout|\$/i.test(mo), 'no odds or payouts');
    assert.strictEqual(await p.$$eval('.ld-mo-l li:not(.ld-mo-hd)', l => l.length), 2, 'one row per leg');
    assert.ok(await p.$$eval('.ld-legl .ld-mb svg', s => s.length) >= 2, 'each leg has its mini chart');
    if (a.team === b.team) assert.match(await p.textContent('.ld-sgw'), /same game/i);

    // a tooltip's bubble holds a link to the term's Glossary entry, and the pointer can reach it
    await p.waitForSelector('.ld-leg-h .kit-hr small[data-slt="l10"]', { timeout: 4000 });
    await p.hover('.ld-leg-h .kit-hr small[data-slt="l10"]'); await p.waitForSelector('#laStb:not([hidden]) a.la-bub-g', { timeout: 2000 });
    assert.strictEqual(await p.getAttribute('#laStb a.la-bub-g', 'href'), '#/lab/glossary?t=l10');
    await p.hover('#laStb a.la-bub-g'); await p.waitForTimeout(400); assert.ok(await p.$('#laStb:not([hidden])'), 'it stays open under the pointer');
    await p.click('#laStb a.la-bub-g'); await p.waitForSelector('#ldterm-l10.on', { timeout: 4000 });
    // the "?" toggletips link there too, and Tab reaches the link from a pinned one
    await p.evaluate(() => { location.hash = '#/lab/slip' }); await p.waitForSelector('.ld-mo [data-latip="mkt"]', { timeout: 8000 });
    await p.focus('.ld-mo [data-latip="mkt"]'); await p.keyboard.press('Enter'); await p.waitForSelector('#laBub:not([hidden]) a.la-bub-g');
    await p.keyboard.press('Tab'); assert.strictEqual(await p.evaluate(() => document.activeElement.getAttribute('href')), '#/lab/glossary?t=mkt');
    await p.keyboard.press('Enter'); await p.waitForSelector('#ldterm-mkt.on', { timeout: 4000 });
    assert.ok(await p.$('#ldterm-units'), 'Units is in the Glossary');

    const watch = [{ key: 'q:nba:' + a.player.toLowerCase() + ':pts', kind: 'prop', sport: 'nba', name: a.player, team: a.team, k: 'pts', label: 'Points', line: a.line - 1, side: 'over', first: { pts: a.line - 1 }, at: F.NOW - 864e5, seen: { at: F.NOW - 864e5, lines: {}, st: null } }];
    const q = await open(B, 400, '#/lab/watchlist', { wait: '.ld-page', watch });
    await q.waitForSelector('.ld-mv', { timeout: 8000 });
    assert.match(await q.textContent('.ld-mv'), /since added/i);
    assert.match(await q.textContent('.ld-ledge'), /Edge now/);
    const fs = await q.evaluate(() => Math.min(...[...document.querySelectorAll('#pg-lab *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && !e.closest('svg,.sr-only')).map(e => parseFloat(getComputedStyle(e).fontSize))));
    assert.ok(fs >= 12, 'no text under 12px, found ' + fs);
    assert.deepStrictEqual([...p.errors, ...q.errors].filter(e => !/net::|Failed to load/.test(e)), []);
  });

  await done(B);
})();
