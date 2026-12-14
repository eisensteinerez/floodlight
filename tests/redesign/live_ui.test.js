// Premium redesign v3 (Dec 13 2026, W4): the Live page and the Match Centre in the browser, on the per-sport stand-in
// feeds (tests/redesign/live_stub.js over tests/ui_stub.js).
//   Live: league panels of rows with each sport's status wording, the first row inside the first screen on a phone,
//   56 px rows, nothing past a 320 px screen, a remembered fold, the Filters popover (desktop) and bottom sheet (phone),
//   the score highlight on a change only, "Delayed" with no live dots once three polling intervals pass without a read,
//   and the empty and failed states.
//   Match Centre: the header (home and away, competition, venue), and each sport's own sections only from the feed.
// Run: node tests/redesign/live_ui.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const { routeLive } = require('./live_stub');
const { noonTz } = require('../ui_stub');
const live = async (B, w, o = {}) => {
  const p = await B.page(w, o.path || '#/live', { tz: noonTz(), ...o, before: ctx => routeLive(ctx, o) });   // the stand-in board's games sit a few hours either side of now: a zone where it is midday keeps them all on today's board at any hour (a fixed New York zone lost the late soccer games after 7 pm there)
  await p.waitForSelector(o.wait || '#pg-live .lw-row, #pg-live .lw-empty, #pg-live .fl-inline', { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(400); return p;
};
const mc = async (B, w, sport, id) => { const p = await live(B, w); await p.evaluate(([s, i]) => window.flMC.open({ sport: s, id: i }), [sport, id]); await p.waitForSelector('#gxTitle'); await p.waitForTimeout(1500); return p };

(async () => {
  const B = await boot();

  await t('1440 Live (v4 Games page): one card per league, sport wording in the status column, one column, the day strip, the five tabs', async () => {
    const p = await live(B, 1440);
    const r = await p.evaluate(() => {
      const st = k => document.querySelector(`#pg-live [data-live*="|${k}"] .lw-stt`)?.textContent.trim();
      const heads = [...document.querySelectorAll('#pg-live .lw-gn')].map(e => e.textContent);
      const list = document.querySelector('#pg-live .lw-list'), cal = [...document.querySelectorAll('#pg-live .lw-cal [data-liveday]')];
      return { nba: st('401001'), nfl: st('402002'), nhl: st('403001'), soccer: st('701'), mlb: st('801'), heads, cols: getComputedStyle(list).columnCount, cal: cal.length, today: cal.find(b => b.getAttribute('aria-pressed') === 'true')?.textContent, grid: getComputedStyle(document.querySelector('#pg-live .lw-row')).gridTemplateColumns.split(' ').length,
        bar: [...document.querySelectorAll('#pg-live .lw-bar > *')].filter(e => e.getClientRects().length).map(e => { const b = e.getBoundingClientRect(); return Math.round((b.top + b.bottom) / 8) }),
        show: [...document.querySelectorAll('[data-liveshow]')].map(b => b.childNodes[0].textContent.trim()), para: !!document.querySelector('#pg-live .pg-sub'),
        rowsH: [...document.querySelectorAll('#pg-live .lw-row')].map(r => Math.round(r.getBoundingClientRect().height)) } });
    assert.deepStrictEqual([r.nba, r.nfl, r.nhl, r.soccer, r.mlb], ['Q4 · 4:12', 'Q3 · 8:01', 'P3 · 5:00', "67'", 'Top 7th']);
    assert.ok(['NBA', 'NFL', 'NHL', 'MLB', 'English Premier League'].every(h => r.heads.includes(h)), r.heads.join());
    assert.notStrictEqual(r.cols, '2', 'one column of league cards (v4: the prototype\'s .leaguegrid)');
    assert.strictEqual(r.cal, 7, 'seven days in the strip'); assert.match(r.today, /^Today\s*\d+$/); assert.strictEqual(r.grid, 7, 'the fixture grid: status, team, crest, score, crest, team, extras');
    assert.strictEqual(new Set(r.bar).size, 1, 'the toolbar is one row (centres, 4 px steps): ' + r.bar);
    assert.deepStrictEqual(r.show, ['All', 'Live', 'Upcoming', 'Final', 'Following']);
    assert.ok(!r.para, 'no explanatory paragraph'); assert.ok(r.rowsH.every(h => h >= 56), 'rows at least 56 px: ' + r.rowsH);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('390 Live: the first game row is inside the first screen, rows 56 px, controls 44 px, no sideways scroll', async () => {
    const p = await live(B, 390);
    const r = await p.evaluate(() => { const row = document.querySelector('#pg-live .lw-row').getBoundingClientRect();
      const ctl = [...document.querySelectorAll('#pg-live .lw-bar button, #pg-live .lw-bar select, #pg-live .lw-fold')].filter(e => e.getClientRects().length).map(e => { const b = e.closest('label') || e; return Math.round(b.getBoundingClientRect().height) });
      return { top: Math.round(row.top), h: Math.round(row.height), ctl, wide: document.documentElement.scrollWidth - innerWidth } });
    assert.ok(r.top + r.h <= 844 - 60, 'first row fully above the tab bar: ' + r.top); assert.ok(r.h >= 56, 'row ' + r.h);
    assert.ok(r.ctl.every(h => h >= 44), '44 px controls: ' + r.ctl); assert.ok(r.wide <= 0, 'no sideways scroll');
    await p.context().close();
  });

  await t('320 Live: team codes instead of names, nothing past the edge', async () => {
    const p = await live(B, 320);
    const r = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, ab: getComputedStyle(document.querySelector('#pg-live .lw-nm .n-a')).display,
      past: [...document.querySelectorAll('#pg-live *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1) && !e.closest('select,dialog') }).length }));
    assert.deepStrictEqual(r, { wide: 0, ab: 'inline', past: 0 }); await p.context().close();
  });

  await t('Live: a league folds, says so to a screen reader, and stays folded after a reload', async () => {
    const p = await live(B, 1440);
    await p.click('[data-livefold="c:NBA"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.getAttribute('[data-livefold="c:NBA"]', 'aria-expanded'), 'false');
    assert.strictEqual(await p.$$eval('[data-lvsec="c:NBA"] .lw-row', x => x.length), 0);
    await p.reload(); await p.waitForSelector('[data-livefold="c:NBA"]');
    assert.strictEqual(await p.getAttribute('[data-livefold="c:NBA"]', 'aria-expanded'), 'false', 'kept after a reload');
    await p.click('[data-livefold="c:NBA"]'); await p.context().close();
  });

  await t('Filters: a popover under its button at 1440, a bottom sheet at 390; every option still works and Reset clears', async () => {
    const p = await live(B, 1440);
    await p.click('#lvFiltBtn'); await p.waitForTimeout(300);
    let r = await p.evaluate(() => { const d = document.getElementById('lvFilt'), b = document.getElementById('lvFiltBtn').getBoundingClientRect(), x = d.getBoundingClientRect();
      return { open: d.open, modal: d.matches(':modal'), under: x.top >= b.bottom, inView: x.bottom <= innerHeight, right: Math.abs(x.right - b.right) < 2, exp: document.getElementById('lvFiltBtn').getAttribute('aria-expanded') } });
    assert.deepStrictEqual(r, { open: true, modal: false, under: true, inView: true, right: true, exp: 'true' });
    await p.click('[data-liveonly="close"]'); await p.waitForTimeout(300);
    assert.ok(await p.$('.lw-chip[data-liveclear="only"]'), 'the filter in use shows as a chip');
    await p.selectOption('#lvSort', 'soon'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('fl.liveF')).sort), 'soon', 'kept in fl.liveF');
    await p.click('#lvFilt [data-livereset]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.$('.lw-chip'), null, 'Reset clears every chip');
    await p.mouse.click(20, 600); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => document.getElementById('lvFilt').open), false, 'a click outside closes the popover');
    await p.context().close();
    const q = await live(B, 390);
    await q.click('#lvFiltBtn'); await q.waitForTimeout(400);
    r = await q.evaluate(() => { const d = document.getElementById('lvFilt'), x = d.getBoundingClientRect();
      return { modal: d.matches(':modal'), bottom: Math.round(x.bottom) >= innerHeight - 1, full: Math.round(x.width) === innerWidth, lock: document.documentElement.classList.contains('lw-lock'), heading: d.querySelector('h2').textContent,
        foot: [...d.querySelectorAll('.fl-dialog__foot button')].map(b => b.textContent.trim()) } });
    assert.strictEqual(r.modal, true); assert.ok(r.bottom && r.full, 'a sheet along the bottom'); assert.ok(r.lock, 'the page behind does not scroll');
    assert.strictEqual(r.heading, 'Filters'); assert.strictEqual(r.foot[0], 'Reset'); assert.match(r.foot[1], /^Show \d+ games?$/);
    await q.keyboard.press('Escape'); await q.waitForTimeout(200);
    assert.strictEqual(await q.evaluate(() => document.activeElement.id), 'lvFiltBtn', 'Escape closes and returns focus');
    await q.context().close();
  });

  await t('Live updates: only the score that changed is highlighted, and the rows are the same elements', async () => {
    const p = await live(B, 1440);
    const r = await p.evaluate(async () => {
      const row = document.querySelector('[data-live="basketball|nba|401001"]'), g = window.flHub.games().find(x => x.id === '401001');
      g.b.score = String(+g.b.score + 2); document.dispatchEvent(new CustomEvent('fl:hub')); await new Promise(r => setTimeout(r, 100));
      const same = document.querySelector('[data-live="basketball|nba|401001"]') === row, bumps = [...document.querySelectorAll('#pg-live .lw-sc.bump')].map(b => b.textContent);
      return { same, bumps } });
    assert.strictEqual(r.same, true, 'the row was patched, not rebuilt'); assert.deepStrictEqual(r.bumps, ['92']);
    await p.context().close();
  });

  await t('Freshness: green "Updated" while reads arrive; "Delayed" with no live dots after three polling intervals without one', async () => {
    const p = await live(B, 1440, { mode: 'stale', clock: Date.now() });
    const before = await p.evaluate(() => ({ ok: !!document.querySelector('.lw-fdot.ok'), dots: document.querySelectorAll('#pg-live .lw-dot').length }));
    assert.ok(before.ok && before.dots > 0, JSON.stringify(before));
    for (let i = 0; i < 4; i++) { await p.clock.fastForward('00:35'); await p.waitForTimeout(800) }
    await p.waitForSelector('.lw-fresh.is-late', { timeout: 8000 });
    const r = await p.evaluate(() => ({ text: document.querySelector('.lw-fresh').textContent, visibleDots: [...document.querySelectorAll('#pg-live .lw-dot')].filter(d => d.getClientRects().length).length, stale: !!document.querySelector('[data-fl-stale]') }));
    assert.match(r.text, /Delayed · last update/); assert.strictEqual(r.visibleDots, 0, 'no live dot on stale data'); assert.ok(r.stale, 'the header notice can see it');
    await p.context().close();
  });

  await t('Empty and failed: no games today offers tomorrow; every board down says so in one line with Try again', async () => {
    const p = await live(B, 390, { mode: 'empty' });
    assert.match(await p.textContent('#pg-live .lw-empty'), /No games today[\s\S]*See tomorrow/); await p.context().close();
    const q = await live(B, 390, { mode: 'down' }); await q.waitForSelector('#pg-live .fl-inline', { timeout: 15000 });
    const r = await q.evaluate(() => ({ line: document.querySelector('#pg-live .fl-inline').textContent, retry: !!document.querySelector('#pg-live .fl-inline [data-liveretry]'), green: !!document.querySelector('.lw-fdot.ok') }));
    assert.match(r.line, /didn’t load/); assert.ok(r.retry); assert.strictEqual(r.green, false, 'no green dot when nothing loads'); await q.context().close();
  });

  await t('Upcoming: a start time, and a postponed game says so with no score', async () => {
    const p = await live(B, 1440); await p.click('[data-liveshow="next"]'); await p.waitForTimeout(400);
    const r = await p.evaluate(() => ({ pp: document.querySelector('[data-live*="|703"] .lw-stt')?.textContent, sc: document.querySelectorAll('[data-live*="|703"] .lw-sc').length, t: document.querySelector('[data-live*="|402001"] .lw-stt')?.textContent }));
    assert.strictEqual(r.pp, 'Postponed'); assert.strictEqual(r.sc, 0); assert.match(r.t, /^\d{1,2}:\d{2}\s?[AP]M$/); await p.context().close();
  });

  await t('Live tabs and day strip (v4): Following lists only followed games, Final only finished ones; a day in the strip moves the board', async () => {
    const p = await live(B, 1440);
    await p.click('[data-liveshow="mine"]'); await p.waitForTimeout(300);
    assert.match(await p.textContent('#pg-live .lw-empty'), /No games you follow/);
    await p.evaluate(() => window.flHome.watch(window.flHub.games().find(g => g.id === '401001'))); await p.waitForTimeout(400);
    await p.click('[data-liveshow="all"]'); await p.click('[data-liveshow="mine"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.$$eval('#pg-live .lw-row', r => r.map(x => x.dataset.live)), ['basketball|nba|401001']);
    await p.click('[data-liveshow="done"]'); await p.waitForTimeout(300);
    assert.ok((await p.$$eval('#pg-live .lw-row', r => r.map(x => x.className))).every(c => /k-post/.test(c)), 'Final shows finished games only');
    await p.click('.lw-cal [data-liveday="-1"]'); await p.waitForTimeout(600);
    const r = await p.evaluate(() => ({ on: document.querySelector('.lw-cal [aria-pressed="true"]').dataset.liveday, day: window.flHub.day?.()?.getDate(), want: new Date(Date.now() - 864e5).getDate(), focus: document.activeElement.dataset.liveday }));
    assert.deepStrictEqual(r, { on: '-1', day: r.want, want: r.want, focus: '-1' });
    await p.context().close();
  });

  /* ---------- Match Centre ---------- */
  await t('Match Centre (v4): title bar, stadium hero with the duel, LIVE · clock in small capitals, "In play", the five tabs', async () => {
    const p = await mc(B, 1440, 'basketball', '401001');
    const r = await p.evaluate(() => ({ ha: [...document.querySelectorAll('#flMC .gz-ha')].map(e => e.textContent.split(' · ')[0]), st: document.querySelector('#flMC .gx-mid small').textContent,
      top: document.querySelector('#flMC .gz-top').textContent, h1: document.querySelector('#flMC .gz-h1').textContent, all: document.querySelector('#flMC .gz-all').textContent,
      kick: document.querySelector('#flMC .gz-kick').textContent, bg: getComputedStyle(document.querySelector('#flMC .gz-hero')).backgroundImage,
      tabs: [...document.querySelectorAll('#flMC [role="tab"]')].map(b => b.textContent), sel: document.querySelector('#flMC [role="tab"][aria-selected="true"]').textContent, follow: document.querySelector('#flMC .gz-glass[data-gx="watch"]')?.textContent.trim() }));
    assert.deepStrictEqual(r.ha, ['Away', 'Home']); assert.strictEqual(r.st, 'In play'); assert.match(r.top, /NBA.*Live · Q4 · 4:12/); assert.strictEqual(r.h1, 'NBA'); assert.strictEqual(r.all, 'All games');
    assert.match(r.kick, /TD Garden/); assert.match(r.bg, /stadium/); assert.deepStrictEqual(r.tabs, ['Team stats', 'Timeline', 'Match info', 'Teams', 'Box score']); assert.strictEqual(r.sel, 'Team stats');
    assert.match(r.follow, /Follow game/);
    // the tabs: arrow keys move and open; the panel is the one shown
    await p.focus('[data-gztab="stats"]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200);
    assert.deepStrictEqual(await p.evaluate(() => ({ f: document.activeElement.dataset.gztab, shown: [...document.querySelectorAll('#flMC [role="tabpanel"]')].filter(x => !x.hidden).map(x => x.id) })), { f: 'tl', shown: ['gzp-tl'] });
    await p.click('[data-gx="watch"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.getAttribute('[data-gx="watch"]', 'aria-pressed'), 'true', 'Follow game follows the game (flHome.watch)');
    await p.context().close();
  });
  await t('Match Centre basketball: box score with starters, bench, did-not-play and team totals; team stats; leaders', async () => {
    const p = await mc(B, 1440, 'basketball', '401001'); await p.click('[data-gztab="box"]'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({ cols: [...document.querySelectorAll('#gxs-box thead th')].map(e => e.textContent).slice(0, 4), bench: !!document.querySelector('#gxs-box .gz-sub'), dnp: document.querySelector('#gxs-box .gz-dnp')?.textContent,
      tot: document.querySelector('#gxs-box tfoot td:last-child')?.textContent, stats: document.querySelectorAll('#gxs-stats .gz-sr').length, lead: document.querySelectorAll('#gxs-lead .gz-ld').length }));
    assert.deepStrictEqual(r.cols, ['Starters', 'MIN', 'FG', '3PT']); assert.ok(r.bench); assert.match(r.dnp, /Christian Wood/); assert.strictEqual(r.tot, '88');
    assert.ok(r.stats >= 6, 'team stats ' + r.stats); assert.strictEqual(r.lead, 3);
    await p.click('[data-gzteam="b"]'); await p.waitForTimeout(300);
    assert.match(await p.textContent('#gxs-box tbody'), /Jayson Tatum/, 'the team switch shows the other side');
    await p.context().close();
  });
  await t('Match Centre football: passing, rushing and receiving from the feed', async () => {
    const p = await mc(B, 1440, 'football', '402002'); await p.click('[data-gztab="box"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.$$eval('#gxs-box [data-gzcat]', b => b.map(x => x.textContent)), ['Passing', 'Rushing', 'Receiving']);
    await p.click('[data-gzcat="receiving"]'); await p.waitForTimeout(300);
    assert.match(await p.textContent('#gxs-box tbody'), /Khalil Shakir/); assert.match(await p.textContent('#gxs-stats'), /Possession/);
    await p.context().close();
  });
  await t('Match Centre soccer: possession bar, shots, lineups with formation, timeline; no box score', async () => {
    const p = await mc(B, 390, 'soccer', '701');
    const r = await p.evaluate(() => ({ poss: document.querySelector('#gxs-stats .gz-poss')?.getAttribute('aria-label'), shots: /Shots on target/.test(document.querySelector('#gxs-stats').textContent),
      form: /Formation 4-3-3/.test(document.querySelector('#gxs-xi')?.textContent || ''), tl: document.querySelectorAll('#gxs-tl .gx-ev').length, box: !!document.getElementById('gxs-box'), wide: document.documentElement.scrollWidth - innerWidth }));
    assert.match(r.poss, /Arsenal 58%, Chelsea 42%/); assert.ok(r.shots && r.form); assert.ok(r.tl >= 6); assert.strictEqual(r.box, false); assert.ok(r.wide <= 0);
    await p.context().close();
  });
  await t('Match Centre hockey: scoring summary by period with assists and the feed\'s own strength tags; power plays', async () => {
    const p = await mc(B, 1440, 'hockey', '403001');
    const r = await p.evaluate(() => ({ goals: document.querySelectorAll('#gxs-goals .gz-gl').length, first: document.querySelector('#gxs-goals .gz-gl')?.textContent.replace(/\s+/g, ' '), tags: [...document.querySelectorAll('#gxs-goals .gz-tag')].map(t => t.textContent),
      pp: [...document.querySelectorAll('#gxs-stats .gz-sr')].find(x => /Power plays/.test(x.textContent))?.querySelector('.sr-only').textContent }));
    assert.strictEqual(r.goals, 4); assert.match(r.first, /Artemi Panarin.*Assists: Adam Fox, Vincent Trocheck/); assert.deepStrictEqual(r.tags, ['PP', 'SH']); assert.match(r.pp, /NYR 1\/3, BOS 0\/2/);
    await p.context().close();
  });
  await t('Match Centre baseball: inning line score with R H E, batting and pitching', async () => {
    const p = await mc(B, 1440, 'baseball', '801');
    const r = await p.evaluate(() => ({ head: [...document.querySelectorAll('#flMC .gx-lines thead th')].map(e => e.textContent).slice(-3), cats: [...document.querySelectorAll('#gxs-box [data-gzcat]')].map(b => b.textContent) }));
    assert.deepStrictEqual(r.head, ['R', 'H', 'E']); assert.deepStrictEqual(r.cats, ['Batting', 'Pitching']); await p.context().close();
  });
  await t('Match Centre (v4) before the start: opens on Match info; the other tabs say plainly what comes later', async () => {
    const p = await mc(B, 390, 'football', '402001');
    const r = await p.evaluate(() => ({ sel: document.querySelector('#flMC [role="tab"][aria-selected="true"]').textContent, stats: document.querySelector('#gzp-stats').textContent.trim(), box: document.querySelector('#gzp-box').textContent.trim(),
      time: document.querySelector('#flMC .gz-time')?.textContent, zone: document.querySelector('#flMC .gx-mid small').textContent, top: document.querySelector('#flMC .gz-top').textContent, wide: document.documentElement.scrollWidth - innerWidth }));
    assert.strictEqual(r.sel, 'Match info'); assert.strictEqual(r.stats, 'Match statistics appear after the start.'); assert.strictEqual(r.box, 'Box score available after the start.');
    assert.match(r.time, /^\d{1,2}:\d{2}\s?[AP]M$/); assert.match(r.zone, /time$/i); assert.match(r.top, /Upcoming/); assert.ok(r.wide <= 0);
    await p.context().close();
  });
  await t('Match Centre (v4) team page: crest, name, competition, fixtures from the team schedule, player research rows; back to the match', async () => {
    const p = await mc(B, 1440, 'basketball', '401001');
    await p.click('[data-gztab="teams"]'); await p.click('[data-gzteam-open="b"]'); await p.waitForSelector('#flMC .gz-fx', { timeout: 8000 });
    const r = await p.evaluate(() => ({ h1: document.querySelector('#flMC .gz-h1').textContent, fx: document.querySelectorAll('#flMC .gz-fx').length, live: !!document.querySelector('#flMC button.gz-fx[data-gzfx="401001"]'),
      pl: [...document.querySelectorAll('#flMC .gz-pr [data-gxp]')].map(b => b.dataset.gxp).slice(0, 2), focus: document.activeElement.id }));
    assert.strictEqual(r.h1, 'Boston Celtics'); assert.ok(r.fx >= 1); assert.ok(r.live, 'today\'s game opens in the Match Centre'); assert.deepStrictEqual(r.pl, ['Jayson Tatum', 'Jaylen Brown']); assert.strictEqual(r.focus, 'gxTitle');
    await p.click('[data-gx="team-back"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.gzteamOpen), 'b', 'back on the team row it was opened from');
    await p.context().close();
    const q = await live(B, 390, { sched: 'down' }); await q.evaluate(() => window.flMC.open({ sport: 'basketball', id: '401001' })); await q.waitForTimeout(1200);
    await q.click('[data-gztab="teams"]'); await q.click('[data-gzteam-open="a"]'); await q.waitForSelector('#flMC .fl-inline', { timeout: 15000 });
    assert.match(await q.textContent('#flMC .fl-inline'), /schedule didn’t load/); await q.context().close();
  });
  await t('Match Centre spoiler-free: the new sections are covered too', async () => {
    const p = await live(B, 1440); await p.evaluate(() => window.flMC.setSpoilAll(true));
    await p.evaluate(() => window.flMC.open({ sport: 'basketball', id: '401001' })); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ['box', 'stats', 'lead'].map(k => !!document.querySelector(`#gxs-${k} .gx-hid`)));
    assert.deepStrictEqual(r, [true, true, true]); await p.evaluate(() => window.flMC.setSpoilAll(false)); await p.context().close();
  });
  // R2 (v3): a player's name in the Match Centre opens that player's research in the Lab (flLab.open), with the stat
  await t('Match Centre: player names open their research in the Lab directly', async () => {
    const p = await mc(B, 1440, 'basketball', '401001');
    const b = await p.$eval('#gxs-lead [data-gxp]', e => ({ tag: e.tagName, name: e.dataset.gxp, sport: e.dataset.gxs, k: e.dataset.gxk || '' }));
    assert.strictEqual(b.tag, 'BUTTON'); assert.strictEqual(b.sport, 'nba'); assert.ok(b.name);
    await p.evaluate(() => { window.__opened = []; const real = window.flLab.open; window.flLab.open = o => { window.__opened.push(o); return real(o) } });
    await p.click('#gxs-lead [data-gxp]'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => ({ o: window.__opened[0], mc: document.getElementById('flMC')?.hidden, hash: location.hash }));
    assert.deepStrictEqual(r.o, { kind: 'player', sport: 'nba', name: b.name, ...(b.k ? { stat: b.k } : {}) }); assert.strictEqual(r.mc, true); assert.match(r.hash, /^#\/lab/);
    await p.context().close();
  });
  await done(B);
})();
