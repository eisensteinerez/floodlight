// Lab Core: the Lab home hub (sport pills, Tonight at a glance, a tile for every tool with its count, Tonight's hottest) and the Prop Board at
// #/lab/explorer (sortable dense table, presets, filters, saved views, the address, keyboard, inspector, states). The Prop Board
// half follows the Dec 12 2026 redesign (labboard.js, rd-board.css; its own tests are tests/redesign/board_ui.test.js).
// Run: node tests/design/lc1_lab_core.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const F = require('../fixtures/lab_board');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };
const TZ = 'America/New_York';
async function open(B, w, hash, o = {}) {
  const p = await B.page(w, hash, { tz: TZ, clock: F.NOW, before: async ctx => {
    await ctx.addInitScript(sp => { localStorage.setItem('floodlight-theme', 'floodlight'); localStorage.setItem('fl.labTour', '"done"'); if (sp != null && !sessionStorage.getItem('lc.sp')) { sessionStorage.setItem('lc.sp', '1'); localStorage.setItem('fl.labSport', JSON.stringify(sp)) } }, o.labSport === undefined ? 'all' : o.labSport);
    if (o.views) await ctx.addInitScript(v => localStorage.setItem('fl.pbViews', JSON.stringify(v)), o.views);
    if (o.slate) await ctx.addInitScript(v => localStorage.setItem('fl.pbSlate', JSON.stringify(v)), o.slate);
    if (o.init) await ctx.addInitScript(o.init[0], o.init[1]);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { if (o.hang) return; const sp = new URL(r.request().url()).searchParams.get('sport'); if (o.hangSport === sp) return; if (o.failFirst && !o.failed?.[sp]) { (o.failed = o.failed || {})[sp] = 1; return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"busy"}' }) } const b = F.board(sp);
      if (o.none) { b.rows = []; b.posts = { prizepicks: { median: 11 * 3600 + 20 * 60, days: 9 } } } if (o.mod) o.mod(b, sp); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) }) });
  } });
  if (!o.hang && !o.none) await p.waitForSelector(o.wait || (hash.startsWith('#/lab/') ? '#pbB tr.pb-r' : '.lx-night .lx-row'), { timeout: 20000 });
  await p.waitForTimeout(300); return p;
}
const hashQ = p => p.evaluate(() => location.hash);
// the redesigned Prop Board (Dec 12 2026, labboard.js + rd-board.css): one toolbar of dropdowns, each opened by its button
// [data-pbdd="stat"|"side"|"team"|"game"|"sport"|"more"|"sort"|"cols"|"views"], then ticked: [data-pbm] (multi-select),
// [data-pbr] (one of), [data-pbcol] (columns), [data-pbpreset] and [data-pbview] (Views)
// v4 (round v4 labtools, the prototype's board): Game, Team and Side moved into the Filters menu ("more"), the L10 floor has
// its own menu ("min"), and Columns opens a dialog (#pbCols) from [data-pb="cols"]
const MENU = { side: 'more', team: 'more', game: 'more' };
const dd = async (p, k) => { k = MENU[k] || k; if (await p.getAttribute(`[data-pbdd="${k}"]`, 'aria-expanded') !== 'true') await p.click(`[data-pbdd="${k}"]`); await p.waitForSelector(`#pbdd-${k}:not([hidden])`, { timeout: 3000 }) };
const ddClose = async p => { if (await p.$('.pbx-dd.is-open')) { await p.keyboard.press('Escape'); await p.waitForTimeout(60) } };
// a multi-select set to this one value alone (its Clear first), as a member would pick it
const only = async (p, k, v) => { const m = MENU[k] || k; await dd(p, k); const c = await p.$(`#pbdd-${m} [data-pbclr="${k}"]`); if (c) { await c.click(); await p.waitForTimeout(80); await dd(p, k) }
  await p.check(`#pbdd-${m} [data-pbm="${k}"][value="${v}"]`); await p.waitForTimeout(120) };
const radio = async (p, k, v, menu = k === 'sort' ? 'sort' : k === 'min' ? 'min' : 'more') => { await dd(p, menu); await p.check(`#pbdd-${menu} [data-pbr="${k}"][value="${v}"]`); await p.waitForTimeout(120) };
const ticked = (p, k, v) => p.$eval(`[data-pbm="${k}"][value="${v}"]`, i => i.checked);
// every column on (the board shows 14 by default since the redesign): through the Columns menu, as a member would
const allCols = async p => { await p.click('[data-pb="cols"]'); await p.waitForSelector('#pbCols[open]'); await p.click('#pbCols [data-pb="allcols"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(80) };
// v4: a row (its name too) opens the research drawer (full width on phones); its Full player page opens the Lab
const qv = async (p, i) => { await p.click(`#pbr-${i} .pbx-nm`); await p.waitForSelector('#pbI:is(.is-drawer,.is-sheet) h2', { timeout: 3000 }); await p.waitForTimeout(150) };
const nameOf = (p, i) => p.$eval(`#pbr-${i} .pbx-nm b:not(.pbx-nm-p *)`, b => b.textContent);
const F_NOW = F.NOW;
const total = Object.values(F.ROWS).reduce((a, r) => a + r.length, 0);

(async () => {
  const B = await boot();

  // premium v3 (Dec 13 brief, Part 11): the Lab home is built around tasks. The nine-tile directory, the three hub cards and
  // the five "hottest" cards gave way to four primary actions, Continue research, Tonight as three aligned lists and the
  // other tools as one short list. These three checks replace the tile, hub and hottest-card checks (W5).
  // fix round (item 8): one tool directory and one search box. The four shortcut cards and "More research tools" both
  // repeated the Lab's tabs (and Find a player / Find a team repeated the search box), so they are gone; the Prop Board
  // count moved onto Tonight's header and still follows the sport pills. At 1440 the header's search steps aside for the
  // Lab's own box (the same engine), and the Glossary is reached by its tab, not a second button.
  await t('Lab home: one directory (the tabs) and one search box; the Prop Board count sits on Tonight and follows the sport pills', async () => {
    const p = await open(B, 1440, '#/lab');
    assert.strictEqual(await p.$('.lx-acts, [data-lxfind]'), null, 'no shortcut cards');
    // v4 (prototype overview): one Research tools grid, every link a Lab page the tabs also reach
    const tl = await p.$$eval('.lx-tools a.lx-tool', as => as.map(a => a.getAttribute('href')));
    assert.deepStrictEqual(tl, ['#/lab/explorer', '#/lab/trends', '#/lab/compare', '#/lab/matchups', '#/lab/streaks', '#/lab/splits', '#/lab/watchlist', '#/lab/slip']);
    // three insight cards from tonight's lines, each with its pick, the last 5 as bars and three figures
    const ins = await p.$$eval('.lx-ins .lx-ic', cs => cs.map(c => [c.querySelector('.lx-ic-k').textContent, c.querySelectorAll('.lx-plot .lx-pb').length, [...c.querySelectorAll('.lx-ic-f dt')].map(d => d.textContent).join('|')]));
    assert.deepStrictEqual(ins.map(x => x[0]), ['Biggest edge', 'Longest streak', 'Best last 10']);
    assert.ok(ins.every(x => x[1] >= 1 && x[1] <= 5 && x[2] === 'Last 5|Last 10|Avg 10'), JSON.stringify(ins));
    assert.match(await p.textContent('#labKick'), /^NBA|^All sports/);
    assert.strictEqual(await p.$('#labHow:not([hidden]), .lh-tile, .lh-card'), null, 'no tutorial strip, tile wall or card row');
    assert.strictEqual(await p.$('#pg-lab .lab-ph a[href="#/lab/glossary"]'), null, 'the Glossary tab is the one way there');
    const bd = await p.$eval('.lx-night .lx-h .lx-act[data-lhtile="explorer"]', a => [a.getAttribute('href'), a.querySelector('.lx-n').textContent.trim(), a.textContent]);
    assert.strictEqual(bd[0], '#/lab/explorer'); assert.match(bd[1], new RegExp(`^${total} lines open · \\d+ games$`)); assert.match(bd[2], /Prop Board/);
    const vis = await p.evaluate(() => [...document.querySelectorAll('input[type=search], #q, #labAsk')].filter(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden]') && getComputedStyle(e.closest('label') || e).visibility !== 'hidden' }).map(e => e.id));
    assert.deepStrictEqual(vis, ['labAsk'], 'one search box on screen: ' + vis);
    await p.click('[data-labsport="nhl"]'); await p.waitForTimeout(150);
    assert.match(await p.$eval('.lx-act[data-lhtile="explorer"] .lx-n', e => e.textContent.trim()), new RegExp(`^${F.ROWS.nhl.length} `));
    assert.strictEqual(await p.$eval('.lx-act[data-lhtile="explorer"]', a => a.getAttribute('href')), '#/lab/explorer?sport=nhl');
    await p.click('[data-labsport="all"]'); await p.waitForTimeout(150);
    // Ctrl K goes to the Lab's own box while it shows
    await p.keyboard.press('Control+k'); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'labAsk');
    assert.deepStrictEqual(p.errors, []);
    await shot(p, 'lab-home-1440');
  });

  await t('Tonight: Biggest edges, Longest streaks and Best last 10 side by side as aligned rows, each with the shared mini chart and a tabular figure, with when the numbers were read', async () => {
    const p = await open(B, 1440, '#/lab');
    const c = await p.$$eval('.lx-night .lx-col', cs => cs.map(c => ({ h: c.querySelector('h3').firstChild.textContent, top: Math.round(c.getBoundingClientRect().top) })));
    assert.deepStrictEqual(c.map(x => x.h), ['Biggest edges', 'Longest streaks', 'Best last 10']);
    assert.ok(c.every(x => x.top === c[0].top), `one row at 1440: ${c.map(x => x.top)}`);
    const rows = k => p.$$eval(`.lx-col.is-${k} .lx-row`, as => as.map(a => ({ name: a.querySelector('.lx-w b').textContent, big: a.querySelector('.lx-v b').dataset.lhn, unit: a.querySelector('.lx-v small').textContent, chart: !!a.querySelector('.lx-c svg'), right: Math.round(a.querySelector('.lx-v').getBoundingClientRect().right), tnum: getComputedStyle(a.querySelector('.lx-v b')).fontVariantNumeric })));
    const ed = await rows('edge'), rn = await rows('run');
    assert.ok(ed.length >= 1 && ed.length <= 5 && rn.length >= 1 && rn.length <= 5, `${ed.length} edges, ${rn.length} runs`);
    assert.ok(ed.every(x => /^\+\d+$/.test(x.big) && x.unit === 'pts' && x.chart), JSON.stringify(ed));
    assert.ok(ed.every((x, i) => !i || +ed[i - 1].big >= +x.big), 'top edges, biggest first');
    // the one Edge (flMarket.edge: our chance minus the market's), never the hit rate against the market
    const best = await p.evaluate(() => Math.max(...(window.flMarkets?.open?.() || []).map(m => flMarket.edge(m)).filter(v => v != null)));
    assert.strictEqual(+ed[0].big, best, 'the first row is the biggest Edge on the board');
    assert.ok(rn.every((x, i) => /^\d+$/.test(x.big) && x.unit === 'in a row' && (!i || +rn[i - 1].big >= +x.big)), JSON.stringify(rn));
    assert.strictEqual(new Set(ed.map(x => x.name)).size, ed.length, 'one row per player');
    assert.strictEqual(new Set(ed.map(x => x.right)).size, 1, 'the figures line up on the right');
    assert.ok(ed.every(x => /tabular-nums/.test(x.tnum)), 'tabular figures');
    assert.ok(await p.$('.lx-col.is-edge h3 .la-q, .lx-col.is-edge h3 button'), 'Edge has its plain explanation beside it');
    assert.match(await p.textContent('.lx-night .lx-h .kit-upd'), /^Updated (just now|\d+ minutes? ago)/, 'when the numbers were read');
    // a row opens that player's research directly (premium v3: selection opens content, not another list)
    await p.click('.lx-col.is-edge .lx-row'); await p.waitForFunction(() => !document.getElementById('labWs')?.hidden, null, { timeout: 5000 });
    assert.deepStrictEqual(p.errors, []); await p.context().close();
    const m = await open(B, 390, '#/lab');
    assert.strictEqual(await m.$$eval('.lx-night .lx-col', cs => cs.filter(c => c.offsetParent).length), 1, 'a phone shows one list at a time');
    assert.ok(await m.isVisible('.lx-tabs [data-lxtab="run"]'));
    await m.click('.lx-tabs [data-lxtab="run"]'); await m.waitForTimeout(100);
    assert.ok(await m.isVisible('.lx-col.is-run .lx-row'), 'the Streaks tab shows its list');
    assert.ok(await m.$eval('.lx-night', e => e.scrollWidth <= e.clientWidth + 1), 'nothing spills sideways at 390');
    assert.deepStrictEqual(m.errors, []); await m.context().close();
  });

  await t('Best last 10: five rows, one per player, best first, each with its rate and sample, and a sport mix when every sport is shown', async () => {
    const p = await open(B, 1440, '#/lab');
    const rs = await p.$$eval('.lx-col.is-hot .lx-row', cs => cs.map(c => ({ name: c.querySelector('.lx-w b').textContent, pct: c.querySelector('.lx-v b').dataset.lhn, n: c.querySelector('.lx-v small').textContent, sport: JSON.parse(c.dataset.labopen).sport })));
    assert.strictEqual(rs.length, 5);
    assert.strictEqual(new Set(rs.map(c => c.name)).size, 5, 'one row per player');
    for (const c of rs) { assert.match(c.pct, /^\d+%$/); assert.match(c.n, /^\d+\/\d+$/) }
    assert.ok(new Set(rs.map(c => c.sport)).size >= 2, `a sport mix when every sport is shown: ${rs.map(c => c.sport)}`);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Prop Board: every open line, sortable on each column, and virtualised (only rows near the screen are drawn)', async () => {
    const p = await open(B, 1440, '#/lab/explorer'); await allCols(p);
    assert.strictEqual(await p.title(), 'Prop Board · Floodlight');
    // the default, Best mix, keeps 2 lines a player; Hit rate shows every line
    // v4: the count line is the prototype's ("N player lines · Grade uses … · Select a row for research"); the order is in Sort by
    assert.match(await p.textContent('#pbCount'), /player lines · Grade uses each line’s side, L10 and all venues · Select a row for research$/);
    await dd(p, 'sort'); assert.strictEqual(await p.$eval('#pbdd-sort [data-pbr="sort"]:checked', i => i.value), 'edge', 'hit rate vs market is the default order'); await ddClose(p);
    await radio(p, 'sort', 'l10'); await ddClose(p);
    assert.match(await p.$eval('#pbSub', e => e.textContent), new RegExp(`^${total} open lines`));
    const drawn = await p.$$eval('#pbB tr.pb-r', rs => rs.length);
    assert.ok(drawn > 5 && drawn < total, `drew ${drawn} of ${total}`);
    assert.strictEqual(await p.getAttribute('#pbT', 'aria-rowcount'), String(total + 1));
    await p.click('th[data-col="streak"] [data-pbsort="streak"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.getAttribute('th[data-col="streak"]', 'aria-sort'), 'descending');
    const st = await p.$$eval('#pbB tr.pb-r .pbx-stk b', bs => bs.slice(0, 8).map(b => +b.textContent));
    assert.ok(st.length >= 2, 'streaks on the board'); assert.deepStrictEqual(st, [...st].sort((a, b) => b - a));
    await p.click('th[data-col="streak"] [data-pbsort="streak"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.getAttribute('th[data-col="streak"]', 'aria-sort'), 'ascending');
    assert.match(await hashQ(p), /sort=streak&dir=asc|dir=asc.*sort=streak|sort=streak.*dir=asc/);
    // scrolling the table draws the rows further down
    await p.$eval('#pbTw', e => { e.scrollTop = e.scrollHeight });
    assert.ok(await p.waitForSelector(`#pbr-${total - 1}`, { state: 'attached', timeout: 3000 }).catch(() => null), 'the last row is drawn after scrolling');
    for (const k of ['player', 'team', 'opp', 'start', 'stat', 'line', 'edge', 'l5', 'l10', 'l20', 'season', 'h2h', 'avg', 'rank', 'lean', 'best', 'grade', 'medge', 'high', 'low']) {   // v4: the star sits in the player cell (Watched first is in Sort by)
      await p.click(`#pbT th[data-col="${k}"] [data-pbsort]`); await p.waitForTimeout(40);
      assert.notStrictEqual(await p.getAttribute(`th[data-col="${k}"]`, 'aria-sort'), 'none', k) }
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Presets and filters narrow the board at once, live in the address, and a shared address opens the same view', async () => {
    const p = await open(B, 1440, '#/lab/explorer');
    // the quick sets live in the Views menu
    await dd(p, 'views'); await p.click('[data-pbpreset="hot"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.getAttribute('[data-pbpreset="hot"]', 'aria-pressed'), 'true');
    assert.match(await p.textContent('[data-pbdd="views"] .pbx-ddv'), /\S/, 'the Views button names the set on screen');
    const h = await hashQ(p); assert.match(h, /min=70/); assert.match(h, /games=10/); assert.match(h, /side=over/);
    const props = await p.$$eval('#pbB tr.pb-r .pbx-sd', bs => bs.map(b => b.textContent));
    assert.ok(props.length && props.every(x => x.startsWith('Over')), props.join());
    await only(p, 'stat', 'pts');
    assert.ok((await p.$$eval('#pbB tr.pb-r .pbx-st b', s => s.map(x => x.textContent))).every(x => x.startsWith('Points')));
    const shared = await hashQ(p);
    const q = await open(B, 1440, shared);
    assert.strictEqual(await ticked(q, 'stat', 'pts'), true);
    assert.strictEqual(await q.getAttribute('[data-pbpreset="hot"]', 'aria-pressed'), 'true');
    assert.strictEqual(await q.$$eval('#pbB tr.pb-r', r => r.length), await p.$$eval('#pbB tr.pb-r', r => r.length));
    const n = await open(B, 1440, '#/lab/explorer?sport=nhl');
    assert.strictEqual(await ticked(n, 'sport', 'nhl'), true);
    assert.strictEqual(await n.textContent('[data-pbdd="sport"] .pbx-ddv'), 'NHL');
    assert.match(await n.$eval('#pbSub', e => e.textContent), new RegExp(`^${F.ROWS.nhl.length} open NHL lines`));
  });

  await t('An empty result says which filter emptied it and offers Clear filters; search filters on each key press', async () => {
    const p = await open(B, 1440, '#/lab/explorer');
    await p.keyboard.press('/'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'pbQ');
    await p.keyboard.type('jokic');
    await p.waitForFunction(() => { const n = [...document.querySelectorAll('#pbB tr.pb-r .pbx-nm b:not(.pbx-nm-p *)')].map(b => b.textContent); return n.length && n.every(x => x === 'Nikola Jokic') }, null, { timeout: 5000 }).catch(() => {});
    const jk = await p.$$eval('#pbB tr.pb-r .pbx-nm b:not(.pbx-nm-p *)', bs => bs.map(b => b.textContent)); assert.ok(jk.length && jk.every(x => x === 'Nikola Jokic'), jk.join());
    await p.fill('#pbQ', 'nobody at all'); await p.waitForFunction(() => /0 lines for/.test(document.getElementById('pbE')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
    // only the name emptied it: the count, both ways back and an alert for that player
    assert.match(await p.$eval('#pbE', e => e.textContent), /0 lines for “nobody at all” in All sports/);
    assert.match(await p.$eval('#pbE', e => e.textContent), new RegExp(`Show all ${total} open lines`));
    // with another filter on too, it names the filter whose removal brings the most lines back
    await dd(p, 'views'); await p.click('[data-pbpreset="hot"]'); await p.waitForTimeout(200);
    assert.match(await p.$eval('#pbE', e => e.textContent), /No lines match your filters[\s\S]*Removing the search “nobody at all” would show \d+ lines?\./);
    await p.click('#pbE [data-pb="clear"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$eval('#pbQ', e => e.value), '');
    assert.ok(await p.$$eval('#pbB tr.pb-r', r => r.length) > 5);
  });

  await t('Keyboard: j and k move the selection, Space opens the quick view with Why this lean and moves into it, Esc comes back, / searches, Enter researches the line in the Lab', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sort=l10');
    await p.focus('#pbT'); await p.keyboard.press('j'); await p.keyboard.press('j'); await p.keyboard.press('k'); await p.waitForTimeout(120);
    assert.strictEqual(await p.getAttribute('#pbT', 'aria-activedescendant'), 'pbr-1');
    assert.strictEqual(await p.getAttribute('#pbr-1', 'aria-selected'), 'true');
    const row = await nameOf(p, 1);
    // the quick view (redesign: opened on request with Space or the row's button, no longer on every selection)
    await p.keyboard.press(' '); await p.waitForSelector('#pbI.is-drawer', { timeout: 3000 });
    assert.strictEqual(await p.$eval('#pbI h2', h => h.textContent), 'Player research'); assert.ok((await p.textContent('#pbI .pbx-dr-row')).includes(row), 'the pick row names the player');
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'pbIT', 'Space moves into the detail');
    const why = await p.$$eval('#pbI .pb-why li', ls => ls.map(l => [l.textContent, l.dataset.tip]));
    assert.ok(why.length >= 2 && why.every(([t, tip]) => t && tip), JSON.stringify(why));
    assert.ok(why.some(([t]) => /in \d+ of last \d+/.test(t)));
    await p.keyboard.press('Escape'); await p.waitForTimeout(80);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'pbT', 'Esc goes back to the list');
    assert.strictEqual(await p.$('#pbI.is-drawer'), null);
    await p.keyboard.press('End'); await p.waitForTimeout(150);
    assert.strictEqual(await p.getAttribute('#pbT', 'aria-activedescendant'), `pbr-${total - 1}`);
    await p.keyboard.press('Home'); await p.waitForTimeout(100);
    assert.strictEqual(await p.getAttribute('#pbT', 'aria-activedescendant'), 'pbr-0');
    const first = await nameOf(p, 0);
    await p.keyboard.press('/'); await p.waitForTimeout(60);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'pbQ', '/ goes to the search');
    await p.focus('#pbT'); await p.keyboard.press('Enter'); await p.waitForSelector('#pbI.is-drawer', { timeout: 3000 }); await p.click('#pbI [data-pb="research"]');   // v4: Enter opens the drawer; Full player page researches it in the Lab
    await p.waitForFunction(w => decodeURIComponent(document.getElementById('labFrame')?.src || '').replace(/\+/g, ' ').includes('player=' + w), first, { timeout: 8000 });
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Every number has a tooltip with its meaning and sample, on hover and on keyboard focus', async () => {
    const p = await open(B, 1440, '#/lab/explorer'); await allCols(p);
    await p.hover('#pbr-0 td.pbx-c-l10 .pbx-hr'); await p.waitForTimeout(80);
    assert.match(await p.$eval('#pbTip', e => e.hidden ? '' : e.textContent), /Last 10: (over|under) [\d.]+ in \d+ of \d+ games/);
    // with every column on, focusing this heading scrolls the table sideways: the tip stays with the focused heading
    await p.mouse.move(2, 2); await p.waitForTimeout(80);   // a keyboard user: the pointer away from the table
    await p.focus('#pbT [data-pbsort="rank"]'); await p.waitForTimeout(120);
    assert.match(await p.$eval('#pbTip', e => e.hidden ? '' : e.textContent), /Not split by position/);
    const tips = await p.$$eval('#pbr-0 [data-tip]', es => es.map(e => e.dataset.tip));
    assert.ok(tips.length >= 10, `${tips.length} tips on a row`);
    await p.focus('#pbr-0 [data-pbqv]'); await p.waitForTimeout(50);
    assert.strictEqual(await p.$eval('#pbTip', e => e.hidden ? '' : e.textContent), 'Research drawer', 'keyboard focus shows the tip too');
  });

  await t('Saved views (queue 9, in the Views menu since the redesign): a view keeps sport, prop, sort and filters, the Views button names the view on screen, it survives a reload, opens in one tap and can be deleted', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sport=nba&stat=pts&side=under&sort=l10');
    await dd(p, 'views'); assert.strictEqual(await p.$('#pbdd-views [data-pbview]'), null, 'no view until one is saved'); assert.match(await p.textContent('#pbdd-views'), /None yet/); await ddClose(p);
    await p.click('.pbx-acts [data-pb="save"]'); await p.fill('#pbSaveN', 'NBA unders'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    assert.strictEqual(await p.textContent('[data-pbdd="views"] .pbx-ddv'), 'NBA unders', 'the view on screen is named on the Views button, menu closed');
    await dd(p, 'views');
    assert.strictEqual(await p.$eval('[data-pbview] .pbx-optt', b => b.textContent.trim()), 'NBA unders');
    assert.strictEqual(await p.getAttribute('[data-pbview]', 'aria-pressed'), 'true', 'the view on screen is pressed');
    assert.strictEqual(await p.$('.pbx-vadd'), null, 'no "Save this view" for a view already saved');
    assert.match(await p.getAttribute('[data-pbview]', 'data-tip'), /^NBA · Points · sorted by l10 hit rate · 1 filter · \d+ columns$/);
    const views = await p.evaluate(() => JSON.parse(localStorage.getItem('fl.pbViews')));
    const q = await open(B, 1440, '#/lab/explorer', { views });
    await dd(q, 'views');
    assert.strictEqual(await q.getAttribute('[data-pbview]', 'aria-pressed'), 'false');
    assert.ok(await q.isVisible('.pbx-vadd'), 'another set of filters can be saved from the menu');
    await q.click('[data-pbview]'); await q.waitForTimeout(150);
    const h = await hashQ(q); assert.match(h, /sport=nba/); assert.match(h, /stat=pts/); assert.match(h, /side=under/); assert.match(h, /sort=l10/);
    assert.strictEqual(await ticked(q, 'sport', 'nba'), true);
    await dd(q, 'views'); await q.click('[data-pbunview]'); await q.waitForTimeout(100);
    assert.strictEqual(await q.$('[data-pbview]'), null); assert.strictEqual(await q.$('.pb-views'), null);
    assert.deepStrictEqual(await q.evaluate(() => JSON.parse(localStorage.getItem('fl.pbViews'))), []);
    assert.deepStrictEqual([...p.errors, ...q.errors], []); await p.context().close(); await q.context().close();
  });

  await t('A board that does not answer: skeleton rows for 8 seconds, one quiet second request with 8 more, then the slow state with Try again', async () => {
    let asks = 0; const p = await open(B, 1440, '#/lab/explorer', { hang: true });
    p.on('request', r => { if (/\/api\/lab\/board\?/.test(r.url())) asks++ });
    await p.waitForSelector('#pbB tr.pb-sk', { timeout: 10000 });
    await p.clock.runFor(8500); await p.waitForTimeout(300);
    assert.ok(await p.$$eval('#pbB tr.pb-sk', r => r.length) > 0, 'still the skeleton after the quiet second request');
    assert.ok(asks > 0, 'asked again');
    await p.clock.runFor(8500); await p.waitForTimeout(300);
    assert.strictEqual(await p.$$eval('#pbB tr.pb-sk', r => r.length), 0);
    assert.match(await p.$eval('#pbE', e => e.textContent), /taking longer than usual/);
    assert.ok(await p.$('#pbE [data-pb="retry"]'));
  });

  await t('Phones: the table scrolls inside its frame, the quick-view button opens a sheet with Why this lean, Esc closes it', async () => {
    const p = await open(B, 390, '#/lab/explorer');
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'no sideways page scroll');
    assert.ok(await p.$eval('#pbTw', e => e.scrollWidth > e.clientWidth), 'the table scrolls sideways inside its frame');
    await shot(p, 'prop-board-390');
    await p.tap('#pbr-0 .pbx-nm'); await p.waitForSelector('#pbI.is-sheet', { timeout: 3000 });   // v4: a row tap opens the drawer, full width on phones
    assert.strictEqual(await p.getAttribute('#pbI', 'role'), 'dialog');
    assert.ok(await p.$$eval('#pbI .pb-why li', l => l.length) >= 2);
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    assert.strictEqual(await p.$('#pbI.is-sheet'), null);
    const h = await open(B, 390, '#/lab');
    assert.strictEqual(await h.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await shot(h, 'lab-home-390');
  });

  await t('Old addresses still land: #/lab/props opens the Prop Board; Watchlist and Slip Builder open today’s closest pages until they exist', async () => {
    const p = await open(B, 1440, '#/lab/props');
    assert.match(await hashQ(p), /^#\/lab\/(props|explorer)/);
    assert.ok(await p.$('#pbT'));
    if (SHOTS) { await p.click('#pbr-1'); await p.goBack(); await p.waitForSelector('#pbB tr.pb-r'); await p.hover('#pbr-2'); await p.waitForTimeout(200); await shot(p, 'prop-board-1440') }
    const w = await open(B, 1440, '#/lab', {}); await w.evaluate(() => { location.hash = '#/lab/watchlist' }); await w.waitForTimeout(600);
    assert.ok(['#/boards', '#/lab/watchlist'].includes(await hashQ(w)));
  });

  await t('One Lab navigation on every Lab page: real links, the current page marked, and an unknown Lab address lands on the Lab index', async () => {
    const p = await open(B, 1440, '#/lab');
    const nav = await p.$$eval('#labNav a', as => as.map(a => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')]));
    assert.deepStrictEqual(nav.map(x => x[0]), ['Overview', 'Prop Board', 'Trends', 'Compare', 'Matchups', 'Streaks', 'Splits', 'Watchlist', 'Slip builder', 'Glossary']);
    assert.ok(nav.every(x => x[1].startsWith('#/lab')));
    assert.strictEqual(nav[0][2], 'page');
    await p.click('#labNav a[href="#/lab/explorer"]'); await p.waitForSelector('#pbB tr.pb-r');
    assert.strictEqual(await p.$eval('#labNav [aria-current="page"]', a => a.textContent), 'Prop Board');
    assert.ok(await p.isVisible('#labNav'));
    // the Lab Tools glossary (labdesk.js) takes the address; labhub.js's stand-in steps aside for it
    await p.click('#labNav a[href="#/lab/glossary"]'); await p.waitForSelector('.ld-gl-l');
    assert.ok(await p.$$eval('.ld-gl-l dt', d => d.length) >= 12);
    assert.strictEqual(await p.$eval('#labNav [aria-current="page"]', a => a.textContent), 'Glossary');
    const q = await open(B, 1440, '#/lab/tools', { wait: '.lx-night .lx-row' });
    await q.waitForSelector('#labUnk:not([hidden])', { timeout: 10000 });
    assert.match(await q.$eval('#labUnk', e => e.textContent), /no Lab page called “tools”/);
    assert.strictEqual(await hashQ(q), '#/lab');
    // fix round (item 8): the overview keeps a single Prop Board link on Tonight. v4: the prototype's Research tools grid
    // is back on purpose (checked in "Lab home" above); each of its links is a page the tabs list, never a page of its own
    const navHrefs = new Set(nav.map(x => x[1]));
    const tools = await q.$$eval('.lx-tool', t => t.map(a => a.getAttribute('href')));
    assert.ok(tools.every(h => navHrefs.has(h)), `a tools link outside the Lab tabs: ${tools.join(', ')}`);
    assert.strictEqual(await q.$$eval('.lx-act', t => t.length), 1);
    assert.strictEqual(await q.$$eval('details.lab-more', m => m.length), 1);
    assert.strictEqual(await q.$eval('details.lab-more', d => d.open), false, 'More tools is closed by default');
  });

  await t('No open lines: the board shows the last slate with its date; with no slate kept, when lines usually post and the games ahead', async () => {
    const markets = await (async () => { const p = await open(B, 1440, '#/lab/explorer'); await p.waitForTimeout(200); return p.evaluate(() => JSON.parse(localStorage.getItem('fl.pbSlate'))) })();
    assert.ok(markets?.markets?.length >= 40, 'the board keeps the last slate');
    const p = await open(B, 1440, '#/lab/explorer', { none: true, slate: markets });
    await p.waitForSelector('#pbB tr.pb-r', { timeout: 15000 });
    assert.match(await p.$eval('#pbSlate', e => e.hidden ? '' : e.textContent), /No lines are open right now\. Showing the last slate we saw, from \w+, \w+ \d+/);
    assert.match(await p.$eval('#pbSub', e => e.textContent), /^No lines open/);
    assert.ok(await p.$('#pbB tr.pb-r.is-past'));
    await shot(p, 'prop-board-last-slate-1440');
    // premium v3: Tonight on the Lab home falls back to the last slate, dated and marked closed
    const h = await open(B, 1440, '#/lab', { none: true, slate: markets }); await h.waitForSelector('.lx-night .lx-row', { timeout: 15000 });
    assert.match(await h.$eval('.lx-night h2', e => e.textContent), /^Last slate \w+, \w+ \d+, closed$/);
    const e = await open(B, 1440, '#/lab/explorer', { none: true }); await e.waitForSelector('.lb-ahead', { timeout: 15000 });
    const txt = await e.$eval('.lb-ahead', x => x.textContent);
    assert.match(txt, /No lines posted yet/); assert.match(txt, /Check back closer to game time\./); assert.match(txt, /PrizePicks lines usually post around 11:30 AM ET on game day/);
    // the stand-in scoreboard is dated from the real clock, so whether its pre-game rows fall after the pinned time depends
    // on when the test runs: check the list only when the hub holds games still ahead
    const ahead = await e.evaluate(() => (window.flHub?.games?.() || []).filter(g => g.state === 'pre' && +g.date > Date.now()).length);
    if (ahead) { await e.waitForSelector('.lb-games li', { timeout: 8000 }); assert.ok(await e.$$eval('.lb-games li', l => l.length) >= 1, 'the games ahead') }
    else assert.strictEqual(await e.$('.lb-games'), null, 'no games ahead, no empty list');
    assert.ok(await e.$('[data-pb="tell"]'));
    await shot(e, 'prop-board-no-lines-1440');
  });

  await t('A source that missed its check is named with its last good reading; lines taken off the board are counted by reason; Enter in search opens a lone player', async () => {
    const gone = (n, status, reason) => Array.from({ length: n }, (_, i) => ({ mid: `${status}${i}`, player: `Gone ${status} ${i}`, team: 'MIN', opp: 'MEM', k: 'pts', label: 'Points', line: 20.5, side: 'over', books: ['prizepicks'], status, reason, start: new Date(F.NOW - F.H).toISOString() }));
    const p = await open(B, 1440, '#/lab/explorer', { mod: (b, sp) => { if (sp !== 'nba') return; b.providers.underdog = { ok: false, at: Math.round(F.NOW / 1000) - 1800 }; b.removed = [...gone(3, 'started', 'The game has started'), ...gone(1, 'player_out', 'Ruled out on the injury report')] } });
    const note = await p.textContent('#pbNote');
    assert.match(note, /^Underdog didn’t answer just now\. Its lines are off the board until it answers\. Last good reading: 2:11 PM\.$/);
    assert.match(await p.textContent('.pb-gone summary'), /4 taken off the board, each with the reason/);
    assert.strictEqual(await p.$eval('.pb-gone', d => d.open), false, 'with lines open the list starts closed');
    await p.click('.pb-gone summary'); assert.match(await p.textContent('.pb-gone-b'), /\(3\)[\s\S]*\(1\)/);
    await p.fill('#pbQ', 'Rudy Gob'); await p.press('#pbQ', 'Enter'); await p.waitForTimeout(500);
    assert.ok(!(await hashQ(p)).startsWith('#/lab/explorer'), 'one player matched, so Enter opened that player');
    await p.goBack(); await p.waitForSelector('#pbB tr.pb-r'); await p.waitForTimeout(800); await p.fill('#pbQ', 'MIN'); await p.press('#pbQ', 'Enter'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'pbT', 'several players: the list takes the keys');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Filters narrow the board in one tap and count the result, the column chooser hides columns and remembers them, and the quick view sums up the hit rates with a Full page link', async () => {
    const p = await open(B, 1440, '#/lab/explorer');
    await dd(p, 'side'); await p.check('[data-pbm="side"][value="over"]'); await p.waitForTimeout(150);
    assert.ok((await p.$$eval('#pbB tr.pb-r .pbx-c-st .pbx-sd', bs => bs.map(b => b.textContent))).every(x => /^Over$/.test(x)), 'an under after Overs only');
    assert.match(await hashQ(p), /side=over/);
    assert.ok(await p.isVisible('#pbdd-more'), 'the menu stays open while ticking');
    await radio(p, 'min', '70'); assert.match(await hashQ(p), /min=70/);
    assert.strictEqual(await p.$eval('[data-pbr="min"][value="70"]', i => i.checked), true);
    assert.strictEqual(await p.textContent('[data-pbdd="more"] .pbx-ddv'), '1', 'the More button counts its filters');
    const shown = await p.$$eval('#pbB tr.pb-r', r => r.length);
    assert.match(await p.textContent('#pbCount'), new RegExp(`^\\d+ of ${total} player lines`));
    assert.ok(shown >= 1);
    await radio(p, 'min', '0'); await dd(p, 'side'); await p.uncheck('[data-pbm="side"][value="over"]'); await p.waitForTimeout(150); await ddClose(p);
    assert.ok(!/side=|min=/.test(await hashQ(p)), 'unticked, the filters go back');
    // columns
    await allCols(p); await p.click('[data-pb="cols"]'); await p.uncheck('[data-pbcol="season"]'); await p.uncheck('[data-pbcol="best"]'); await p.waitForTimeout(100); await p.keyboard.press('Escape');   // v4: the Columns dialog
    const vis = () => p.$$eval('#pbT thead th', ths => ths.filter(th => th.getClientRects().length).map(th => th.dataset.col));
    let v = await vis(); assert.ok(!v.includes('season') && !v.includes('best') && v.includes('l10'));
    assert.ok(await p.$eval('[data-pbcol="player"]', i => i.disabled), 'Player cannot be hidden');
    await p.reload(); await p.waitForSelector('#pbB tr.pb-r'); await p.waitForTimeout(200);
    v = await vis(); assert.ok(!v.includes('season') && !v.includes('best'), 'the choice is not kept');
    assert.deepStrictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('fl.pbCols3')).filter(k => ['season', 'best'].includes(k))), [], 'kept in fl.pbCols3');
    const cells = await p.$eval('#pbB tr.pb-r', tr => [...tr.children].filter(td => td.getClientRects().length).length); assert.strictEqual(cells, v.length, 'rows and headings disagree');
    await p.click('[data-pb="cols"]'); await p.click('[data-pb="allcols"]'); await p.waitForTimeout(100); assert.strictEqual((await vis()).length, 22); await p.keyboard.press('Escape');
    // the quick view (it replaced the hover preview)
    await qv(p, 0);
    assert.match(await p.textContent('#pbI .pb-isum'), /^(Cleared the line|Stayed under|Hit) in \d+ of the last 10, \d+ of the last \d+ and \d+ of \d+ this season\. Averages /);
    assert.match(await p.textContent('#pbI .pb-full'), /^Full player page/);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('One Lab sport: with nothing chosen it is the sport with the most open lines; a chosen sport with no lines switches, says so, and keeps the choice', async () => {
    const p = await open(B, 1440, '#/lab', { labSport: null });
    assert.strictEqual(await p.getAttribute('.lab-sports [data-labsport="nba"]', 'aria-checked'), 'true', 'NBA has the most lines');
    assert.strictEqual(await p.$eval('.lx-act[data-lhtile="explorer"] .lx-n b', e => e.dataset.lhn), String(F.ROWS.nba.length));
    await p.context().close();
    // NBA chosen, but no NBA lines tonight: the Lab home and the Prop Board show NHL (the most lines) and say why
    const q = await open(B, 1440, '#/lab', { labSport: 'nba', mod: (b, sp) => { if (sp === 'nba') b.rows = [] } });
    assert.match(await q.textContent('#labHub .lab-ph-n'), /^No NBA lines yet, showing NHL\.$/);
    assert.strictEqual(await q.getAttribute('.lab-sports [data-labsport="nhl"]', 'aria-checked'), 'true');
    await q.evaluate(() => { location.hash = '#/lab/explorer' }); await q.waitForSelector('#pbB tr.pb-r');
    assert.match(await q.textContent('.pb .lab-ph-n'), /^No NBA lines yet, showing NHL\.$/);
    assert.strictEqual(await ticked(q, 'sport', 'nhl'), true);
    assert.strictEqual(await q.evaluate(() => localStorage.getItem('fl.labSport')), '"nba"', 'the choice itself is kept');
    // picking a sport anywhere is the Lab's sport everywhere
    await only(q, 'sport', 'nfl'); await ddClose(q);
    assert.strictEqual(await q.evaluate(() => localStorage.getItem('fl.labSport')), '"nfl"'); assert.ok(await q.locator('.pb .lab-ph-n').isHidden());
    await q.click('#labNav [data-labnav=""]'); await q.waitForTimeout(400);
    assert.strictEqual(await q.getAttribute('.lab-sports [data-labsport="nfl"]', 'aria-checked'), 'true');
    // the shared header on the Lab home (premium v3): just the name and ?; no intro text. Fix round: the Glossary button
    // went (the Glossary tab is the one way there). v4: the prototype's banner kicker names the Lab sport (the one just
    // chosen) and its players with a line, in place of an eyebrow
    const h = await q.$eval('#labHub', () => [...document.querySelectorAll('.lab-ph')].filter(x => x.getClientRects().length).map(x => [(x.querySelector('.lab-ph-e')?.textContent || '').replace(/\s+/g, ' '), x.querySelector('h1').textContent, [...x.querySelectorAll('.lab-ph-a > *')].map(b => b.textContent.trim()), !!x.querySelector('.lab-ph-s')]));
    assert.strictEqual(h.length, 1); assert.match(h[0][0], /^NFL \/ \d+ players?$/); assert.deepStrictEqual(h[0].slice(1), ['The Lab', ['?'], false]);
    assert.deepStrictEqual(q.errors, []); await q.context().close();
  });

  // premium v3: the home's counts and its Tonight lists share one 8-second limit; then Tonight says it is slow, with Try again
  await t('A board that never answers: the Lab home counts give up their skeleton after 8 seconds and Tonight offers Try again', async () => {
    const p = await open(B, 1440, '#/lab', { hang: true }); await p.waitForSelector('.lx-act[data-lhtile="explorer"]');
    assert.ok(await p.$('.lx-act .lx-n.is-wait .sr-only'), 'counting at first');
    assert.ok(await p.$('.lx-night.is-wait'), 'Tonight starts as a skeleton');
    await p.clock.runFor(8500); await p.waitForTimeout(200);
    assert.strictEqual(await p.$('.lx-n.is-wait'), null, 'no skeleton after 8 seconds');
    assert.ok(await p.$('.lx-night.is-slow [data-labretry]'), 'the slow state has Try again');
  });

  await t('Lab home hero: flat, a headline and Ask the Lab, under the hub; no picture and no tilt in Stadium Gold', async () => {
    const p = await open(B, 1440, '#/lab');
    await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'stadium-gold')); await p.waitForTimeout(200);
    const h = await p.$eval('.lab-hero', e => ({ h: e.querySelector('.lab-hero-h')?.textContent, ask: !!e.querySelector('#labAsk'), tiles: e.querySelectorAll('.lh-xcard').length, hubFirst: !!(document.getElementById('labGlance')?.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING),
      cast: !!document.querySelector('.lab-cast'), tf: getComputedStyle(e).transform, before: getComputedStyle(e, '::before').content }));
    assert.match(h.h, /Look up any player, team or prop/); assert.ok(h.ask); assert.strictEqual(h.tiles, 0); assert.strictEqual(h.cast, false);
    // premium v3: the search is the first thing on the Lab home, above the actions and Tonight
    assert.ok(await p.evaluate(() => document.querySelector('.lab-hero').getBoundingClientRect().top < document.getElementById('labHub').getBoundingClientRect().top), 'the search comes first');
    assert.strictEqual(h.tf, 'none'); assert.ok(h.before === 'none' || h.before === 'normal', h.before);
    assert.strictEqual(await p.$$eval('#labHub .lh-glance', x => x.length), 0, 'the hub is drawn once, at the top');
    await shot(p, 'lab-hero-gold-1440');
  });

  await t('Tonight\'s best last 10: five rows, each with the shared chart and its sample', async () => {
    const p = await open(B, 1440, '#/lab');
    const rows = await p.$$eval('.lx-col.is-hot .lx-row', ls => ls.map(l => ({ n: l.querySelector('.lx-v small')?.textContent, svg: !!l.querySelector('.lx-c svg') })));
    assert.strictEqual(rows.length, 5); assert.ok(rows.every(c => c.svg && /^\d+\/\d+$/.test(c.n)), JSON.stringify(rows));
  });

  await t('Prop Board first load: a sport that answers is drawn while another is still out; a first failure is asked again quietly', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { hangSport: 'nfl', labSport: 'nba' });
    assert.ok((await p.$$('#pbB tr.pb-r')).length > 10, 'NBA rows while NFL is still out');
    const q = await open(B, 1440, '#/lab/explorer', { failFirst: true, labSport: 'nba' });
    assert.ok((await q.$$('#pbB tr.pb-r')).length > 10); assert.strictEqual(await q.$('#pbE:not([hidden]) .kit-state'), null, 'no error shown');
  });

  const davis = b => b.rows.forEach(r => { if (r.player === 'Anthony Davis') r.espnId = '6583' });
  // v4 (prototype): a row opens the research drawer; its Full player page is the one player page from the board (QA P2-20:
  // the Lab research on this line, at the #/go/ address a search result gives it); Back returns to the board
  await t('A row opens the research drawer; its Full player page opens the player\'s research on this line; Back returns', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba', mod: davis });
    const i = await p.$$eval('#pbB tr.pb-r', rs => rs.findIndex(r => /Anthony Davis/.test(r.textContent)));
    await p.click(`#pbB tr.pb-r >> nth=${i} >> td.pbx-c-l10`); await p.waitForTimeout(400);
    assert.strictEqual(await hashQ(p).then(h => h.startsWith('#/lab/explorer')), true, 'the row opens the drawer, not another page');
    assert.match(await p.getAttribute('#pbI.is-drawer a.pb-full', 'href'), /^#\/go\/k=lab&.*Anthony\+Davis/);
    assert.match(await p.textContent('#pbI a.pb-full'), /^Full player page/);
    await p.click('#pbI a.pb-full'); await p.waitForTimeout(400);
    assert.ok(!/^#\/lab\/explorer/.test(await hashQ(p)), 'the research opens');
    assert.strictEqual(await p.evaluate(() => document.documentElement.classList.contains('pb-drawer-on')), false, 'the drawer is put away');   // the stand-in ESPN answers with its one player's name, and the address follows it
    await p.goBack(); await p.waitForTimeout(800);
    assert.match(await hashQ(p), /^#\/lab\/explorer/);
  });

  await t('Prop Board table: headings at 12px or more; a name gets a hover title only when it is cut short', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    const fs = await p.$$eval('.pbx-t thead th', ts => ts.filter(t => t.getClientRects().length).map(t => parseFloat(getComputedStyle(t.querySelector('button span,button,span') || t).fontSize)));
    assert.ok(fs.length >= 8 && fs.every(x => x >= 12), JSON.stringify(fs));   // v3: 8 columns by default
    const r = await p.$$eval('#pbB .pbx-nm[data-full]', ns => ns.map(n => ({ cut: [...n.children].some(c => c.scrollWidth > c.clientWidth + 1), title: n.hasAttribute('title') })));
    assert.ok(r.length && r.every(x => x.cut === x.title), JSON.stringify(r.slice(0, 5)));
  });

  await t('Phones (390): the board stays a table (redesign: no stacked cards) with the name, prop and line under the player, the last 10 as bars and labelled hit-rate columns; nothing runs past the page edge', async () => {
    const p = await open(B, 390, '#/lab/explorer', { labSport: 'nba' });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, `the page is ${over}px too wide`);
    const c = await p.$eval('#pbB tr.pb-r', tr => { const R = tr.getBoundingClientRect(), tw = document.getElementById('pbTw').getBoundingClientRect();
      return { h: R.height, twR: tw.right, bars: tr.querySelectorAll('.pbx-c-gr svg.flm :is(path,rect)').length, name: tr.querySelector('.pbx-nm b')?.textContent, prop: tr.querySelector('.pbx-nm-p')?.textContent.replace(/\u00a0/g, ' ').trim(), cells: [...tr.children].filter(td => td.getClientRects().length).length } });
    assert.ok(c.twR <= 390, JSON.stringify(c)); assert.ok(c.h >= 52 && c.h <= 64, `a row is ${c.h}px tall`);   // v3: 60 px, the prop may take two lines
    assert.strictEqual(c.bars, 10); assert.ok(c.name && /^\S.*?( (over|under) [\d.]+)? ?(· (vs|@) [A-Z]+)?$/.test(c.prop) && !/ (O|U) \d/.test(c.prop), JSON.stringify(c));   // the side in words, not O/U
    const heads = await p.$$eval('#pbT thead th', ths => ths.filter(th => th.getClientRects().length).map(th => th.textContent.trim()));
    assert.ok(heads.includes('L10') && heads.includes('L5'), JSON.stringify(heads)); assert.strictEqual(c.cells, heads.length, 'every cell under its heading');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Phones (390): the Lab tab strip scrolls sideways with a fade on the side that has more', async () => {
    const p = await open(B, 390, '#/lab/explorer', { labSport: 'nba' });
    await p.waitForFunction(() => /more-(l|r)/.test(document.getElementById('labNav')?.className || ''), null, { timeout: 4000 }).catch(() => {});   // the fades are set a frame after the strip settles
    const n = await p.$eval('#labNav', nav => { const ul = nav.firstElementChild; return { scroll: ul.scrollWidth > ul.clientWidth, cls: nav.className, mask: getComputedStyle(ul).maskImage || getComputedStyle(ul).webkitMaskImage } });
    assert.ok(n.scroll, 'the strip does not need to scroll at 390, so the test says nothing');
    assert.ok(/more-(l|r)/.test(n.cls) && /gradient/.test(n.mask), JSON.stringify(n));
    await p.$eval('#labNav ul', ul => ul.scrollTo({ left: ul.scrollWidth, behavior: 'instant' })); await p.waitForTimeout(300);
    assert.ok(!(await p.getAttribute('#labNav', 'class')).includes('more-r'), 'scrolled to the end, the right fade goes');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Team and Sort by sample live in the address, the count says what is shown, and a shared address opens the same view', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    await dd(p, 'team'); const team = await p.$eval('#pbdd-more [data-pbm="team"]', b => b.value);
    await p.check(`[data-pbm="team"][value="${team}"]`); await p.waitForTimeout(150); await ddClose(p);
    const teams = await p.$$eval('#pbB tr.pb-r', rs => rs.length); assert.ok(teams >= 1);
    assert.ok((await p.$$eval('#pbB tr.pb-r .pbx-c-tm', ts => ts.map(t => t.textContent.trim()))).every(x => x === team), 'only that team');
    assert.match(await hashQ(p), new RegExp(`team=${encodeURIComponent(team)}`));
    assert.ok(await p.$(`.pbx-chip[data-pbchip="team|${team}"]`), 'the team shows as a chip under the toolbar');   // v4: Team sits in Filters
    await radio(p, 'sort', 'games'); await ddClose(p);
    assert.match(await hashQ(p), /sort=games/); assert.match(await p.textContent('#pbCount'), new RegExp(`^${teams} of \\d+ NBA player lines? · `));
    const q = await open(B, 1440, await hashQ(p), { labSport: 'nba' });
    assert.strictEqual(await ticked(q, 'team', team), true);
    assert.strictEqual(await q.$eval('[data-pbr="sort"][value="games"]', i => i.checked), true);
    assert.strictEqual(await q.textContent('[data-pbdd="sort"] .pbx-ddv'), 'Sample size');
    assert.strictEqual(await q.$$eval('#pbB tr.pb-r', r => r.length), teams);
    assert.deepStrictEqual(p.errors, []); await p.context().close(); await q.context().close();
  });

  // v4 (prototype drawer): Matchup splits (Home, Away, vs tonight's opponent) under the short plot, each with its n
  await t('The drawer: Matchup splits (Home, Away and against tonight\'s opponent) under the plot, each with its n', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    await qv(p, 0);
    const m = await p.$$eval('#pbI .pbx-facts', ds => ds.map(d => [...d.querySelectorAll(':scope > div')].map(x => ({ k: x.querySelector('dt').textContent, t: x.textContent }))));
    assert.deepStrictEqual(m[0].map(x => x.k), ['Last 10', 'Average', 'Model estimate']);
    assert.deepStrictEqual(m[1].map(x => x.k.replace(/ [A-Z]{2,4}$/, ' OPP')), ['Home', 'Away', 'vs OPP']);
    assert.ok(m[1].every(x => /n = \d+/.test(x.t)), JSON.stringify(m[1]));
    assert.ok(await p.$eval('#pbI', I => { const c = I.querySelector('.pbx-plot'), l = I.querySelectorAll('.pbx-facts')[1]; return !!c && !!l && (c.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING) }), 'the splits sit under the plot');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Best mix: no player more than twice, no long run of one prop; Hit rate shows every line', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sort=mix');
    assert.strictEqual(await p.$eval('[data-pbr="sort"][value="mix"]', i => i.checked), true);
    assert.strictEqual(await p.textContent('[data-pbdd="sort"] .pbx-ddv'), 'Best mix');
    await p.$eval('#pbTw', e => { e.style.height = '6000px' }).catch(() => {}); await p.evaluate(() => dispatchEvent(new Event('resize'))); await p.waitForTimeout(250);
    const rows = await p.evaluate(() => [...document.querySelectorAll('#pbB tr.pb-r')].map(tr => [tr.querySelector('.pbx-nm b').textContent, tr.querySelector('.pbx-c-st').textContent.trim() + ' ' + (c => { c.querySelector('.pbx-mv')?.remove(); return c.textContent })(tr.querySelector('.pbx-c-li').cloneNode(true)).trim()]));
    const per = {}; for (const [n] of rows) per[n] = (per[n] || 0) + 1;
    assert.ok(Object.values(per).every(c => c <= 2), JSON.stringify(per));
    assert.ok(rows.length < total);
    await radio(p, 'sort', 'l10'); await ddClose(p);
    assert.strictEqual(await p.getAttribute('#pbT', 'aria-rowcount'), String(total + 1), 'Hit rate shows every line');
    const q = await open(B, 1440, '#/lab/explorer?q=davis&sort=mix', { labSport: 'nba' });
    assert.strictEqual(+(await q.getAttribute('#pbT', 'aria-rowcount')) - 1, F.ROWS.nba.filter(r => /davis/i.test(r.player)).length, 'every Davis line');
    assert.deepStrictEqual(p.errors, []); await p.context().close(); await q.context().close();
  });

  await t('First paint: the last kept board shows at once, marked "updated N min ago, refreshing", while the read is out; no sport says 0', async () => {
    const a = await open(B, 1440, '#/lab/explorer');
    const kept = await a.evaluate(() => JSON.parse(localStorage.getItem('fl.pbSlate'))); await a.context().close();
    kept.at = F_NOW - 5 * 60000;
    const p = await open(B, 1440, '#/lab/explorer', { hang: true, slate: kept });
    await p.waitForSelector('#pbB tr.pb-r', { timeout: 3000 });
    assert.match(await p.textContent('#pbSub'), /updated 5 minutes ago, refreshing$/);
    assert.ok(!(await p.$('#pbB tr.pb-sk')), 'no skeleton rows over the kept board');
    await dd(p, 'sport');
    const chips = await p.$$eval('#pbdd-sport .pbx-opt', bs => bs.map(b => b.textContent.trim()));
    assert.ok(chips.length >= 2 && chips.every(c => !/\b0$/.test(c)), JSON.stringify(chips));
    const cold = await open(B, 1440, '#/lab/explorer', { hang: true });
    await dd(cold, 'sport');
    const c2 = await cold.$$eval('#pbdd-sport .pbx-opt', bs => bs.map(b => b.textContent.trim()));
    assert.ok(c2.every(c => !/\d/.test(c)), `while nothing is read the sport options carry no count: ${c2}`);
    assert.deepStrictEqual(p.errors, []); await p.context().close(); await cold.context().close();
  });

  await t('A game of 0 is a stub on the row chart and a stub labelled 0 on the detail chart; row charts are the shared compact chart (flChart.mini: no number on each bar, the line drawn across)', async () => {
    const zeros = b => { const r = b.rows.find(x => x.player === 'Artemi Panarin'); if (r) { r.side = 'under'; r.line = 0.5; r.games = r.games.map((g, i) => [i === 3 ? 1 : 0, ...g.slice(1)]) } };
    const p = await open(B, 1440, '#/lab/explorer?sport=nhl&sort=l10', { mod: (b, sp) => sp === 'nhl' && zeros(b) });
    const i = await p.$$eval('#pbB tr.pb-r', rs => rs.findIndex(r => /Artemi Panarin/.test(r.textContent) && /Under/.test(r.querySelector('.pbx-c-st').textContent) && r.querySelector('.pbx-c-li').textContent.trim() === '0.5'));
    assert.ok(i >= 0, 'the zero line is on the board');
    const r = await p.evaluate(n => { const tr = document.querySelectorAll('#pbB tr.pb-r')[n], svg = tr.querySelector('.pbx-c-gr svg.flm');
      return { bars: svg.querySelectorAll('path,rect').length, labels: svg.querySelectorAll('text').length, line: !!svg.querySelector('line.flm-line'), z: [...svg.querySelectorAll('path,rect')].map(x => x.getBBox().height).filter(h => h < 2.5) } }, i);
    assert.strictEqual(r.labels, 0, `no number on each bar: ${JSON.stringify(r)}`); assert.strictEqual(r.bars, 10); assert.ok(r.line, 'the line is drawn');
    assert.ok(r.z.length >= 8 && r.z.every(h => h >= 1.4), `every 0 is a visible stub: ${JSON.stringify(r.z)}`);
    await qv(p, i);
    // v4: the drawer's short bar plot (prototype): a 0 is a visible stub with its value written above it
    const d = await p.$$eval('#pbI .pbx-plot .pbx-pb', cs => cs.filter(c => c.querySelector('b')?.textContent === '0').map(c => ({ h: c.getBoundingClientRect().height, label: getComputedStyle(c.querySelector('b')).visibility !== 'hidden' && c.querySelector('b').getBoundingClientRect().height > 0 })));
    assert.ok(d.length >= 8 && d.every(x => x.h >= 2), JSON.stringify(d)); assert.ok(d.every(x => x.label), `every 0 is labelled: ${JSON.stringify(d)}`);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  // v4: the drawer's plot is the prototype's short bar plot: every bar carries its value and opponent, so it needs no tooltip
  await t('The drawer plot: the last 10 played, each bar with its value and opponent, the line dashed across, and a text summary', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    await qv(p, 0); await p.waitForTimeout(250);
    const bars = await p.$$eval('#pbI .pbx-plot .pbx-pb', bs => bs.map(b => [b.className, b.querySelector('b')?.textContent, b.querySelector('small')?.textContent]));
    const played = bars.filter(b => !/is-dnp/.test(b[0]));
    assert.ok(played.length >= 1 && played.length <= 10, JSON.stringify(bars));
    assert.ok(played.every(b => /is-(hit|miss|push)/.test(b[0]) && /^\d+(\.\d)?$/.test(b[1])), JSON.stringify(played));
    assert.ok(bars.filter(b => /is-dnp/.test(b[0])).every(b => b[1] === 'DNP'), 'a missed game is drawn as DNP, never counted');
    assert.ok(await p.$('#pbI .pbx-plot .pbx-pl-l'), 'the line');
    assert.match(await p.getAttribute('#pbI .pbx-plot', 'aria-label'), /^Last \d+ games played, oldest first: .*Line [\d.]+: \d+ (over|under)\.$/);
    assert.strictEqual(await p.getAttribute('#pbI .pbx-plot', 'role'), 'img');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('A row name is a real link to the player\'s page, so a new tab opens it; a plain click still does what the row does (opens the Lab on that line)', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba', mod: davis });
    const j = await p.$$eval('#pbB tr.pb-r', rs => rs.findIndex(r => /Anthony Davis/.test(r.textContent)));
    assert.strictEqual(await p.getAttribute(`#pbB tr.pb-r >> nth=${j} >> a.pbx-nml`, 'href'), '#/player/nba/anthony-davis-6583');
    assert.strictEqual(await p.getAttribute(`#pbB tr.pb-r >> nth=${j} >> a.pbx-nml`, 'tabindex'), '-1', 'the row keeps one tab stop');
    await p.click(`#pbB tr.pb-r >> nth=${j} >> a.pbx-nml`);
    await p.waitForFunction(() => /player=Anthony(\+|%20| )Davis/.test(document.getElementById('labFrame')?.src || ''), null, { timeout: 8000 });
    assert.ok(!/^#\/player\//.test(await hashQ(p)), 'a plain click opens the Lab, not the player page');
    await p.context().close();
  });

  await t('Small captions on the board: 12px or more, in the second ink', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    await allCols(p);
    const r = await p.$$eval('#pbB small', ss => ss.filter(s => s.getClientRects().length).map(s => parseFloat(getComputedStyle(s).fontSize)));
    assert.ok(r.length && r.every(x => x >= 12), JSON.stringify(r.slice(0, 8)));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  // fix round (item 8): "Lab overview: the Matchups card counts tonight's opponents" is gone with the tools list it
  // checked (the list repeated the Lab's tabs). Matchups' own page shows its counts.

  // R1 (v3 batch 2): the Lab home drops its Try chips and its Trend of the day (Lab Trends keeps Trend of the day);
  // the search box runs on the site's one engine (search.js flSearch), and flLab.open({ q }) types into it
  await t('Lab overview: no Try chips and no Trend of the day; flLab.open({ q }) searches in the Lab box with the site engine', async () => {
    const p = await open(B, 1440, '#/lab');
    assert.strictEqual(await p.$('#labTry'), null); assert.strictEqual(await p.$('#labToday'), null);
    await p.evaluate(() => flLab.open({ q: 'Bane' })); await p.waitForTimeout(600);
    assert.strictEqual(await p.$eval('#labAsk', i => [i.value, i.dataset.gsBound, document.activeElement === i].join('|')), 'Bane|1|true');
    assert.strictEqual(await p.$eval('#labHits', l => l.hidden), false, 'the results list opens');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Hit rate vs market, the default order: its column (vs Mkt, one tick away in Columns) in green and red with its n, lines with no market price last; the quick view puts the chart first, then the projection and Why it ranks here; the footer\'s key links to the Glossary', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    assert.strictEqual(await p.$eval('[data-pbr="sort"][value="edge"]', i => i.checked), true);
    assert.strictEqual(await p.getAttribute('th[data-col="edge"]', 'aria-sort'), 'descending');
    await p.click('[data-pb="cols"]'); await p.check('[data-pbcol="edge"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);   // v4: the Columns dialog
    assert.ok(await p.isVisible('th[data-col="edge"]'), 'the column is shown');
    const ed = await p.$$eval('#pbB tr.pb-r .pb-ed', es => es.map(e => ({ t: e.querySelector('b')?.textContent || e.textContent, cls: e.className, n: e.querySelector('small')?.textContent || '', tip: e.dataset.tip, vis: !!e.getClientRects().length })));
    assert.ok(ed.every(e => e.vis), 'every edge is on screen in its column');
    const nums = ed.filter(e => !/is-none/.test(e.cls)).map(e => +e.t.replace('−', '-'));
    assert.ok(nums.length >= 5, JSON.stringify(ed.slice(0, 4)));
    assert.deepStrictEqual(nums, [...nums].sort((a, b) => b - a), 'highest edge first');
    const firstNone = ed.findIndex(e => /is-none/.test(e.cls)); if (firstNone >= 0) assert.ok(ed.slice(firstNone).every(e => /is-none/.test(e.cls)), 'no market price sorts last');
    for (const e of ed.filter(e => !/is-none/.test(e.cls))) { assert.match(e.n, /^n = \d+$/); assert.match(e.cls, nums.length && +e.t.replace('−', '-') > 0 ? /pos/ : /neg|pb-ed\s*$/); assert.match(e.tip, /minus the market’s \d+% .* points\. n = \d+ games\./) }
    const col = await p.$eval('#pbB tr.pb-r .pb-ed.pos b', b => getComputedStyle(b).color), neg = await p.$eval('#pbB tr.pb-r .pb-ed.neg b', b => getComputedStyle(b).color);
    assert.notStrictEqual(col, neg);
    await qv(p, 0);
    const why = await p.textContent('#pbI .pb-rank');
    assert.match(why, /^Why it ranks here Hit rate vs market [+−]?[\d.]+ \(\d+% against the market’s \d+%, n = \d+\) · L10 .+ \(\d+ of \d+, n = \d+\)/);
    // v4 (prototype drawer): the plot, then Last 10 / Average / Model estimate, then (further down) why it ranks
    assert.ok(await p.$eval('#pbI', I => !!(I.querySelector('.pbx-plot').compareDocumentPosition(I.querySelector('.pbx-facts')) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(I.querySelector('.pbx-facts').compareDocumentPosition(I.querySelector('.pb-rank')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'plot, then the facts, then why it ranks');
    const pj = await p.$$eval('#pbI .pbx-facts >> nth=0', ds => [...ds[0].querySelectorAll(':scope > div')].map(d => [d.querySelector('dt').textContent, d.querySelector('small')?.textContent || '']));
    assert.deepStrictEqual(pj.map(x => x[0]), ['Last 10', 'Average', 'Model estimate']); assert.doesNotMatch(pj[2][1], /confidence/i, 'statread wording: no confidence label beside the model estimate (QA)');
    await p.keyboard.press('Escape'); await p.waitForTimeout(150); assert.strictEqual(await p.evaluate(() => document.documentElement.classList.contains('pb-drawer-on')), false, 'Esc puts the drawer away');
    // the bars' key became one line under the table that links to the Glossary
    assert.strictEqual(await p.getAttribute('.pbx-foot a', 'href'), '#/lab/glossary?t=hr');
    await radio(p, 'sort', 'l10'); await ddClose(p); assert.match(await hashQ(p), /sort=l10/, 'Hit rate stays as another order');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Phones: the Hit rate vs market column, added from the Columns dialog, shows the Edge with its n; nothing runs past the page edge', async () => {
    const p = await open(B, 390, '#/lab/explorer', { labSport: 'nba' });
    await p.click('[data-pb="cols"]'); await p.waitForSelector('#pbCols[open]');   // v4: Columns sits in the card on phones too
    await p.check('#pbCols [data-pbcol="edge"]'); await p.click('#pbCols .fl-dialog__foot [data-pb="colsx"]'); await p.waitForTimeout(150);
    await p.$eval('#pbB tr.pb-r .pbx-c-ed', td => td.scrollIntoView({ inline: 'center', block: 'nearest' })); await p.waitForTimeout(150);
    const e = await p.$eval('#pbB tr.pb-r .pbx-c-ed .pb-ed', x => ({ t: x.textContent, vis: !!x.getClientRects().length }));
    assert.ok(e.vis); assert.match(e.t, /^[+−]?[\d.]+n = \d+$|^—$/);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  /* ---------- round 7 (live review, msg-18) ---------- */
  await t('One count everywhere: the Lab home tile, the sport chip and the Prop Board say the same number of open lines for the sport shown', async () => {
    const p = await open(B, 1440, '#/lab', { labSport: 'nba' });
    const home = +(await p.getAttribute('.lx-act[data-lhtile="explorer"] .lx-n b', 'data-lhn')), chip = +(await p.textContent('[data-labsport="nba"] .kit-chip-n'));
    await p.click('[data-lhtile="explorer"]'); await p.waitForSelector('#pbB tr.pb-r'); await p.waitForTimeout(200);
    const sub = await p.textContent('#pbSub'), board = +(sub.match(/^(\d+) open NBA lines/) || [])[1], bchip = +(await p.textContent('#pbdd-sport label:has([data-pbm="sport"][value="nba"]) .pbx-optn'));
    assert.strictEqual(home, F.ROWS.nba.length); assert.deepStrictEqual([chip, board, bchip], [home, home, home], `home ${home}, chip ${chip}, board "${sub}", board chip ${bchip}`);
    assert.ok(!/ of \d+ lines/.test(sub), 'no "n of all sports" while one sport is shown');
    await dd(p, 'side'); await p.check('[data-pbm="side"][value="over"]'); await p.waitForTimeout(150);
    assert.match(await p.textContent('#pbSub'), new RegExp(`^\\d+ of ${home} NBA lines for your filters`));
    await p.context().close();
  });

  // v4 (prototype): search, Sport, Stat, Sort by, the L10 floor, Columns (a dialog), Filters (game, team, side, sample,
  // confidence, streak) and Views, in one card
  await t('Filters: search, Sport, Stat, Sort, L10, Columns, Filters and Views stay in view as one toolbar; each opens a menu that counts what is set, stays open while choosing, and closes on Esc or a tap outside; Clear resets', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    assert.ok(await p.isVisible('[data-pb="cols"]'), 'Columns');
    for (const k of ['sport', 'stat', 'sort', 'min', 'more', 'views']) { assert.ok(await p.isVisible(`[data-pbdd="${k}"]`), k); assert.ok(await p.isHidden(`#pbdd-${k}`), `${k} starts closed`) }
    assert.ok(await p.isVisible('#pbQ'));
    for (const sel of ['[data-pbpreset="hot"]', '[data-pbm="side"][value="over"]', '[data-pbr="min"][value="70"]', '[data-pbr="games"][value="10"]', '[data-pbr="conf"][value="High"]']) assert.ok(!(await p.isVisible(sel)), `${sel} is in a menu`);
    assert.strictEqual(await p.$('[data-pbdd="more"] .pbx-ddv'), null, 'no count with nothing set');
    await dd(p, 'more');
    await p.check('[data-pbr="games"][value="10"]'); await p.waitForTimeout(120); await p.check('[data-pbr="conf"][value="High"]'); await p.waitForTimeout(120);
    assert.strictEqual(await p.textContent('[data-pbdd="more"] .pbx-ddv'), '2'); assert.ok(await p.isVisible('#pbdd-more'), 'the menu stays open while choosing');
    assert.strictEqual(await p.evaluate(() => document.activeElement?.matches('[data-pbr="conf"][value="High"]')), true, 'focus stays on the option just chosen');
    assert.strictEqual(await p.getAttribute('[data-pbdd="more"]', 'aria-expanded'), 'true');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    assert.ok(!(await p.isVisible('#pbdd-more')), 'Esc closes'); assert.ok(await p.evaluate(() => document.activeElement?.matches('[data-pbdd="more"]')), 'and focus returns to its button');
    await p.click('[data-pbdd="more"]'); await p.click('#pbSub'); await p.waitForTimeout(100); assert.ok(!(await p.isVisible('#pbdd-more')), 'a tap outside closes');
    await dd(p, 'more'); await p.click('#pbdd-more [data-pbclr="more"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$('[data-pbdd="more"] .pbx-ddv'), null); assert.ok(!/conf=|games=/.test(await hashQ(p)), 'Clear resets them');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Rows: a streak shows only from 2 in a row; a window with no games is a quiet dash that says "no games" to a screen reader, never a 0%', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sort=l10', { labSport: 'nba' }); await allCols(p);
    const r = await p.$$eval('#pbB tr.pb-r', rs => rs.map(tr => { const c = s => tr.querySelector(s); return { stk: c('.pbx-c-sk').innerText.trim(),
      empty: [...tr.querySelectorAll('td.pbx-c-hr')].filter(td => td.querySelector('.pbx-na')).map(td => ({ t: td.innerText.trim(), sr: td.querySelector('.sr-only')?.textContent || '', hidden: td.querySelector('.pbx-na').getAttribute('aria-hidden') })) } }));
    assert.ok(r.every(x => x.stk === '–' || +x.stk.match(/^\d+/)[0] >= 2), JSON.stringify(r.map(x => x.stk)));
    assert.ok(r.some(x => x.stk === '–'), 'a row under 2 in a row shows no streak');
    const empty = r.flatMap(x => x.empty);
    assert.ok(empty.every(e => e.t === '–' && /no games$/.test(e.sr) && e.hidden === 'true'), JSON.stringify(empty.slice(0, 3)));
    assert.ok(!(await p.$$eval('#pbB td.pbx-c-hr', ts => ts.some(t => /^0%/.test(t.innerText.trim()) && t.querySelector('.pbx-na')))), 'no games is never 0%');
    await p.context().close();
  });

  // v4 (prototype drawer): pick row, short plot, Last 10 / Average / Model estimate and the actions above the fold;
  // Matchup splits, line history and Why it ranks here follow when scrolled
  await t('Detail drawer at 1280 x 800: about 500px on the right, plot, Model estimate and Full player page all above the fold; j moves it; Esc closes', async () => {
    const p = await open(B, 1280, '#/lab/explorer', { labSport: 'nba' });
    assert.ok(!(await p.isVisible('#pbI')), 'closed until a line is opened');
    await p.click('#pbr-1 .pbx-nm');
    // the drawer takes focus and the page lifts the bar smoothly: wait for both to settle, not a fixed pause
    await p.waitForFunction(() => document.activeElement?.id === 'pbIT', null, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(500);
    await p.waitForFunction(() => { const y = `${scrollY} ${document.querySelector('#pbI a.pb-full')?.getBoundingClientRect().bottom}`, o = window.__pbY; window.__pbY = y; return y === o }, null, { timeout: 5000, polling: 200 }).catch(() => {});
    const d = await p.evaluate(() => { const I = document.getElementById('pbI'), b = I.getBoundingClientRect(), y = s => I.querySelector(s)?.getBoundingClientRect().bottom ?? 9e9;
      return { w: Math.round(b.width), right: Math.round(innerWidth - b.right), chart: y('.pbx-plot'), proj: y('.pbx-facts'), rank: y('a.pb-full'), vh: innerHeight, f: document.activeElement?.id } });
    assert.ok(d.w >= 480 && d.w <= 520, JSON.stringify(d)); assert.ok(d.right <= 32, JSON.stringify(d));
    assert.ok(d.chart <= d.vh && d.proj <= d.vh && d.rank <= d.vh, `above the fold: ${JSON.stringify(d)}`); assert.strictEqual(d.f, 'pbIT');
    const a = await p.textContent('#pbI .pbx-dr-row'); await p.focus('#pbT'); await p.keyboard.press('j'); await p.waitForTimeout(150);
    assert.notStrictEqual(await p.textContent('#pbI .pbx-dr-row'), a, 'j moves the drawer to the next line');
    await p.keyboard.press('Escape'); await p.waitForTimeout(120); assert.ok(!(await p.isVisible('#pbI'))); assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'pbT');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });


  /* ---------- round 8 (live review, msg-21) ---------- */
  // v4 (round v4 labtools): the prototype's columns (Line, Grade, Edge, L5/L10/L20, Avg, Last 10, Model vs market) beside the
  // statistic, which stays on because the real board mixes statistics; team, opponent and time sit under the name
  await t('The prototype\'s columns by default in 66px rows; the stat and the side in one cell, the line on its own; Model vs market reads at 12px or more', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    const v = await p.$$eval('#pbT thead th', ths => ths.filter(th => th.getClientRects().length).map(th => th.textContent.replace(/[▲▼]/g, '').trim()));
    assert.deepStrictEqual(v, ['Player', 'Statistic', 'Line', 'Grade', 'Edge', 'L5', 'L10', 'L20', 'Avg', 'Last 10', 'Model vs market']);
    const r = await p.$eval('#pbB tr.pb-r', tr => ({ h: Math.round(tr.getBoundingClientRect().height), cells: [...tr.children].filter(td => td.getClientRects().length).length }));
    assert.strictEqual(r.h, 66, JSON.stringify(r)); assert.strictEqual(r.cells, 11);
    assert.match(await p.getAttribute('[data-pb="cols"]', 'aria-label'), /^Columns, 11 of 22 shown$/);
    const prop = await p.$eval('#pbB tr.pb-r', tr => [tr.querySelector('.pbx-st b').textContent, tr.querySelector('.pbx-sd').textContent, tr.querySelector('.pbx-c-li b').textContent]);
    assert.match(prop[1], /^(Over|Under|Yes|No)$/); assert.match(prop[2], /^\d+(\.\d)?$/); assert.ok(!/^(Over|Under)/.test(prop[0]), `Statistic is the stat: ${prop}`);
    const px = await p.$$eval('#pbB tr.pb-r .pbx-c-ln *', es => es.filter(e => e.textContent.trim() && e.getClientRects().length).map(e => parseFloat(getComputedStyle(e).fontSize)));
    assert.ok(px.length && px.every(x => x >= 12), `Model v market sizes: ${px}`);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('The Columns picker adds a column, a saved view keeps its columns, and opening the view brings them back', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { labSport: 'nba' });
    const vis = () => p.$$eval('#pbT thead th', ths => ths.filter(th => th.getClientRects().length).map(th => th.dataset.col));
    await p.click('[data-pb="cols"]'); await p.check('[data-pbcol="streak"]'); await p.uncheck('[data-pbcol="l20"]'); await p.waitForTimeout(100);   // v4: the Columns dialog
    let v = await vis(); assert.ok(v.includes('streak') && !v.includes('l20'), v.join());
    assert.match(await p.getAttribute('[data-pb="cols"]', 'aria-label'), /^Columns, 11 of 22 shown$/);
    await p.keyboard.press('Escape');
    await p.click('.pbx-acts [data-pb="save"]'); await p.fill('#pbSaveN', 'Streaks view'); await p.press('#pbSaveN', 'Enter'); await p.waitForTimeout(150);
    await p.click('[data-pb="cols"]'); await p.click('[data-pb="defcols"]'); await p.waitForTimeout(100); await p.keyboard.press('Escape');
    v = await vis(); assert.ok(!v.includes('streak') && v.includes('l20'), `back to the default: ${v}`);
    await dd(p, 'views'); await p.click('[data-pbview]'); await p.waitForTimeout(200);
    v = await vis(); assert.ok(v.includes('streak') && !v.includes('l20'), `the view's columns: ${v}`);
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('fl.pbViews'))[0].cols); assert.ok(saved.includes('streak') && !saved.includes('l20'));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Every option count (Sport, Stat) matches the rows that option shows once ticked on its own, with the other filters on', async () => {
    const p = await open(B, 1440, '#/lab/explorer?side=over', { labSport: 'nba' });
    let tried = 0;
    for (const k of ['sport', 'stat']) {
      await dd(p, k); const vals = await p.$$eval(`#pbdd-${k} [data-pbm="${k}"]`, is => is.map(i => i.value)); await ddClose(p);
      assert.ok(vals.length >= (k === 'sport' ? 3 : 3), `${k}: ${vals}`);
      for (const v of vals) {
        await dd(p, k); const c = await p.$eval(`#pbdd-${k} label:has([data-pbm="${k}"][value="${v}"]) .pbx-optn`, b => +b.textContent).catch(() => null); await ddClose(p); if (c == null) continue;   // a prop of another sport
        await only(p, k, v); await ddClose(p);
        const n = await p.$eval('#pbT', t => +t.getAttribute('aria-rowcount') - 1);
        assert.strictEqual(n, c, `${k}=${v} said ${c}, showed ${n}`); tried++;
        assert.match(await hashQ(p), /side=over/, 'the other filters stay on');
      }
    }
    assert.ok(tried >= 6, `${tried} options checked`);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('A sport with no lines says so in plain words, never a blank table; a shorter sport after a long scroll still draws its rows', async () => {
    let p = await open(B, 1440, '#/lab/explorer?sport=mlb', { wait: '#pbE:not([hidden]) .kit-state' });
    const txt = (await p.textContent('#pbE')).replace(/\s+/g, ' ');
    assert.match(txt, /No MLB lines posted yet/); assert.match(txt, /Check back closer to game time\./);
    assert.strictEqual(await p.$$eval('#pbB tr.pb-r', r => r.length), 0);
    await p.click('#pbE [data-pbsport="nhl"]'); await p.waitForSelector('#pbB tr.pb-r');
    assert.ok(await p.$$eval('#pbB tr.pb-r', r => r.length) > 0, 'Open now jumps to a sport with lines');
    await p.context().close();
    p = await open(B, 1440, '#/lab/explorer?sport=all&sort=l10', { labSport: 'all' });
    await p.$eval('#pbTw', e => { e.scrollTop = e.scrollHeight }); await p.waitForTimeout(200);
    await only(p, 'sport', 'nfl'); await ddClose(p); await p.waitForTimeout(150);
    assert.ok(await p.$$eval('#pbB tr.pb-r', r => r.length) > 0, 'NFL rows drawn after a long scroll on All sports');
    await only(p, 'sport', 'nhl'); await ddClose(p); await p.waitForTimeout(150);
    assert.ok(await p.$$eval('#pbB tr.pb-r', r => r.length) > 0, 'NHL rows drawn');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  // v4 (prototype): the research drawer is a full-height panel on the right, over a scrim and above the site header (it
  // replaced the drawer that sat under the pinned filter bar); the page behind it is locked; Full player page comes first
  await t('The drawer is full height on the right over a scrim, the page behind is locked, and Full player page is its first action', async () => {
    const p = await open(B, 1280, '#/lab/explorer', { labSport: 'nba' });
    await p.click('#pbr-2 .pbx-nm'); await p.waitForTimeout(700);
    const d = await p.evaluate(() => { const I = document.getElementById('pbI').getBoundingClientRect(), s = document.getElementById('pbScrim');
      return { top: Math.round(I.top), h: Math.round(I.height), vh: innerHeight, scrim: !!s && !s.hidden && getComputedStyle(s).display !== 'none', link: document.querySelector('#pbI .pbx-dr-act a, #pbI .pbx-dr-act button')?.textContent,
        above: document.querySelector('#pbI .pb-full').getBoundingClientRect().top >= document.querySelector('#pbI .pbx-plot').getBoundingClientRect().bottom,
        onTop: document.elementFromPoint(innerWidth - 40, 30)?.closest('#pbI') != null } });
    assert.ok(d.top <= 1 && Math.abs(d.h - d.vh) <= 2, JSON.stringify(d)); assert.ok(d.scrim, 'the scrim'); assert.ok(d.onTop, 'over the site header');
    assert.match(d.link, /^Full player page/); assert.ok(d.above, 'the actions follow the plot and the facts');
    await p.mouse.click(200, 400); await p.waitForTimeout(300);
    assert.strictEqual(await p.$('#pbI.is-drawer'), null, 'a click on the scrim closes it');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  // premium v3 (Part 11 and Part 18): no tutorial strip on the Lab home; the explanations sit beside the numbers (the
  // ? tips) and the Lab's help is the header's ? button. This replaces the check of the three-step strip and its hide link.
  await t('Lab home: no tutorial strip and no way back to one; help is the header\'s ? and a tip beside each number', async () => {
    const p = await open(B, 1440, '#/lab');
    assert.ok(!(await p.isVisible('#labHow')), 'no tutorial strip'); assert.ok(!(await p.isVisible('#labHowAgain button')), 'no link back to it');
    assert.ok(await p.isVisible('.lab-ph.is-home .lab-ph-a > :last-child'), 'the header keeps its ?');
    assert.ok((await p.$$('.lx-night h3 .la-q, .lx-night h3 button')).length >= 3, 'each list explains its number');
    await p.reload(); await p.waitForSelector('.lx-night .lx-row'); await p.waitForTimeout(200);
    assert.ok(!(await p.isVisible('#labHow')), 'still none after a reload');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  /* ---------- round 9 (queue 9) ---------- */
  await t('Prop Board at 1440 x 800 (queue 9): scrolling the lines pins the filter bar under the site header, the header row stays in view under it, and the table ends on screen', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sport=all');
    const box = await p.$eval('#pbTw', e => { const r = e.getBoundingClientRect(); return { x: r.left + 300, y: Math.min(r.top + 100, innerHeight - 40) } });
    await p.mouse.move(box.x, box.y); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 250); await p.waitForTimeout(150) }
    const g = await p.evaluate(() => { const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0, bar = document.getElementById('pbBar').getBoundingClientRect(),
      th = document.querySelector('#pbT thead th').getBoundingClientRect(), tw = document.getElementById('pbTw');
      return { top, bar: Math.round(bar.top), barB: Math.round(bar.bottom), th: Math.round(th.top), twB: Math.round(tw.getBoundingClientRect().bottom), rows: tw.scrollTop, vh: innerHeight } });
    assert.ok(Math.abs(g.bar - g.top) <= 1, `the bar is pinned: ${JSON.stringify(g)}`);
    assert.ok(g.th >= g.barB && g.th < g.barB + 80, `the header row shows right under the bar and the count line: ${JSON.stringify(g)}`);   // v4: the prototype's count line sits between them
    assert.ok(g.twB <= g.vh, `the table ends on screen: ${JSON.stringify(g)}`); assert.ok(g.rows > 0, 'the rest of the wheel scrolled the lines');
    for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, -300); await p.waitForTimeout(100) }
    assert.strictEqual(await p.evaluate(() => scrollY), 0, 'back up past the first line, the page scrolls back to the top');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Last 10: the shared mini chart in its own column, and a miss in the full miss red, not a muted one', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sport=nba');
    const c = await p.$eval('#pbB .pbx-c-gr .flm-miss', m => { const s = m.closest('svg'), td = s.closest('td'), probe = document.createElement('i'); probe.style.color = 'var(--fl-miss)'; td.appendChild(probe);
      const miss = getComputedStyle(probe).color; probe.style.color = 'var(--fl-miss-top)'; const top = getComputedStyle(probe).color; probe.style.color = 'var(--fl-miss-bot)'; const bot = getComputedStyle(probe).color; probe.remove();
      // v3 (Dec 13): bars are drawn with the briefed three-stop gradient; a miss passes when its fill is the miss red or a gradient whose stops are the miss tokens
      let fill = getComputedStyle(m).fill; const g = /url\("?#([^")]+)"?\)/.exec(fill), gr = g && document.getElementById(g[1]);
      if (gr) { const stops = [...gr.querySelectorAll('stop')].map(x => getComputedStyle(x).stopColor); fill = stops.includes(top) || stops.includes(bot) || stops.includes(miss) ? miss : 'gradient ' + stops.join(' ') }
      return { w: Math.round(s.getBoundingClientRect().width), td: Math.round(td.getBoundingClientRect().width), fill, op: getComputedStyle(m).opacity, miss } });
    assert.ok(c.w >= 96 && c.td >= c.w, JSON.stringify(c));
    assert.strictEqual(c.fill, c.miss, `misses are the miss red: ${JSON.stringify(c)}`); assert.strictEqual(c.op, '1', 'at full strength');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Drawer keys (queue 9): with the drawer open, down and up move to the next and previous line and the drawer follows; Esc closes and focus goes back to the list', async () => {
    const p = await open(B, 1280, '#/lab/explorer', { labSport: 'nba' });
    await p.click('#pbr-1 .pbx-nm'); await p.waitForFunction(() => document.activeElement?.id === 'pbIT', null, { timeout: 5000 });
    const name = i => nameOf(p, i), h2 = () => p.textContent('#pbI .pbx-dr-n');   // v4: the drawer is titled "Player research"; the pick row names the player
    assert.strictEqual(await h2(), await name(1));
    assert.strictEqual(await p.getAttribute('#pbI', 'aria-keyshortcuts'), 'ArrowUp ArrowDown Escape');
    await p.keyboard.press('ArrowDown'); await p.waitForFunction(w => document.querySelector('#pbI .pbx-dr-n')?.textContent === w, await name(2), { timeout: 3000 }).catch(() => {});
    assert.strictEqual(await h2(), await name(2), 'down: the next line');
    await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); await p.waitForFunction(w => document.querySelector('#pbI .pbx-dr-n')?.textContent === w, await name(0), { timeout: 3000 }).catch(() => {});
    assert.strictEqual(await h2(), await name(0), 'up twice: the first line');
    assert.ok(await p.$eval('#pbI', I => I.contains(document.activeElement)), 'focus stays in the drawer');
    assert.ok(await p.isVisible('#pbI .pb-full'), 'the drawer links to the full player page');
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    assert.ok(!(await p.isVisible('#pbI'))); assert.strictEqual(await p.evaluate(() => document.activeElement?.id), 'pbT');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await done(B);
})();
