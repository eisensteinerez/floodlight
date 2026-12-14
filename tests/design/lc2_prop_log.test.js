// Lab Core, Dec 11 editorial redesign, moved into the Dec 12 research tabs: the player page's Prop overview and Game
// log as research tables, each its own lazily drawn tab under the chart (#lrTabs).
// Prop overview: one title and one line of explanation, sortable headers with their state, the active window as a count
// (8/10) with the rate under it, a selected row in gold, line sources told apart, and a row click that moves the chart.
// Game log: no second heading, a toolbar (time range, presets, column picker), short names with the full name on hover
// and focus, made/attempted as one column, the competition only when it says something, the selected stat tinted, and
// on a phone the date, opponent, minutes and stat with the rest a tap away. Stand-in player: tests/fixtures/lab_player.js.
// Run: node tests/design/lc2_prop_log.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const F = require('../fixtures/lab_player');

async function open(B, w, o = {}) {
  const ctx = await B.browser.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 500, hasTouch: w < 500 });
  await ctx.addInitScript(() => { localStorage.setItem('floodlight-theme', 'stadium-gold') });
  await ctx.route(/\/api\/lab\/player\?/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(F.player(o)) }));
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(B.base + 'lab?player=Test%20Guard&sport=nba'); await p.waitForSelector(o.games === 0 ? '#lrChartBox .flc' : '#lrChartBox .flc-c', { timeout: 15000 });
  if (o.tab !== false) await tab(p, o.tab || 'props'); return p;
}
// the research tabs draw one panel at a time
// (F1: they sit in the "More analysis" disclosure, opened first)
const tab = async (p, id) => { await p.evaluate(() => { const m = document.querySelector('#lrMore'); if (m && !m.open) m.querySelector('summary').click() }); await p.waitForTimeout(150); await p.click(`#lrTabs [data-mt="${id}"]`); await p.waitForSelector(`#lrPanel #s-${id}`, { timeout: 5000 }) };
const sel = p => p.evaluate(() => ({ chip: document.querySelector('.lr-st[aria-selected="true"]')?.firstChild?.textContent.trim(), row: document.querySelector('.po tr.is-sel .po-stat')?.textContent, col: document.querySelector('.glog th.gl-sel')?.textContent, pick: document.querySelector('#mini .pick')?.textContent }));

(async () => {
  const B = await boot();

  await t('Prop overview: one title, one line of explanation, the active window as a count with its rate, sortable headers that show their order', async () => {
    const p = await open(B, 1440);
    const txt = await p.evaluate(() => document.body.innerText);
    assert.ok(!/Every prop/.test(txt), 'the old name is gone');
    assert.strictEqual((txt.match(/^Prop overview$/gm) || []).length, 1, 'the title shows once');
    assert.match(txt, /Historical results at the selected lines\./);
    const act = await p.$$eval('.po td.po-w.is-act', tds => tds.map(td => [td.querySelector('b')?.textContent, td.querySelector('small')?.textContent]));
    assert.ok(act.length > 5 && act.every(([b, s]) => /^\d+\/\d+$/.test(b) && /^\d+%$/.test(s)), 'counts like 8/10 with 80% under: ' + JSON.stringify(act.slice(0, 3)));
    assert.strictEqual(await p.$$eval('.po .heat', x => x.length), 0, 'no coloured percentage pills');
    assert.strictEqual(await p.$eval('.po th.is-sort', th => th.getAttribute('aria-sort')), 'descending');
    await p.click('.po th button[data-sort="l"]');
    assert.strictEqual(await p.$eval('.po th.is-sort', th => th.textContent.trim().slice(0, 4)), 'Stat');
    assert.strictEqual(await p.$eval('.po th.is-sort', th => th.getAttribute('aria-sort')), 'ascending');
    const names = await p.$$eval('.po tbody .po-stat', b => b.map(x => x.textContent));
    assert.deepStrictEqual(names, [...names].sort((a, b) => a > b ? 1 : a < b ? -1 : 0), 'sorted by name');
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset.sort), 'l', 'focus stays on the header');
    const font = await p.$$eval('.po th, .po td, .po small, .po .src, .rt-foot', els => Math.min(...els.map(e => parseFloat(getComputedStyle(e).fontSize))));
    assert.ok(font >= 12, 'text is 12px or more: ' + font);
    const h = await p.$eval('.po tbody tr', tr => tr.getBoundingClientRect().height); assert.ok(h >= 48 && h <= 52, 'rows are about 50px: ' + h);
    assert.match(await p.$eval('.po thead', x => x.textContent), /L5 vs Szn/, 'the trend column says what it compares');
    assert.match(await p.$eval('.po th button[data-sort="form"]', b => b.title), /Last-5 average minus season average/);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Prop overview: provider lines, research lines and your own line are told apart; selecting a row moves the chart, the stat chips, the mini bar and the Game log', async () => {
    const p = await open(B, 1440);
    assert.strictEqual(await p.$eval('.po tr[data-k="pts"] .src', s => s.textContent), 'PP', 'a posted line names its book');
    assert.strictEqual(await p.$eval('.po tr[data-k="stl"] .src', s => s.textContent), 'Est.', 'no posted line: a research line');
    let s = await sel(p); assert.strictEqual(s.row, 'Points');
    const chart0 = await p.$eval('#lrChartBox .flc-tag-v', c => c.textContent);
    await p.click('.po tr[data-k="reb"] .po-stat');
    s = await sel(p);
    assert.strictEqual(s.row, 'Rebounds'); assert.strictEqual(s.chip, 'Rebounds'); assert.match(s.pick, /Rebounds/);
    assert.notStrictEqual(await p.$eval('#lrChartBox .flc-tag-v', c => c.textContent), chart0, 'the chart moved to the rebounds line');
    assert.strictEqual(await p.$eval('#lrChartBox .flc-tag-v', c => c.textContent), '7.5');
    assert.strictEqual(await p.$eval('.po tr.is-sel .po-stat', b => b.getAttribute('aria-pressed')), 'true');
    assert.strictEqual(await p.evaluate(() => document.activeElement?.closest('tr')?.dataset.k), 'reb', 'focus follows the row');
    // raise the line: the selected row is counted at your line, says so, and keeps the book's line beside it
    await p.click('#lrCtl [data-step="1"]');
    assert.strictEqual(await p.$eval('.po tr.is-sel .src', x => x.textContent), 'Yours');
    assert.match(await p.$eval('.po tr.is-sel .po-line', x => x.textContent), /8\.?\s*Yours\s*SL 7\.5/);
    assert.strictEqual(await p.$eval('#line', i => i.value), '8');
    // tap a row by its row, not its name
    await p.click('.po tr[data-k="ast"] td.po-form'); assert.strictEqual((await sel(p)).row, 'Assists');
  });

  await t('One time window: the hit-rate tabs move the Prop overview\'s active column and the Game log, and a filter moves both', async () => {
    const p = await open(B, 1440);
    assert.strictEqual(await p.$eval('.po th.is-act', th => th.textContent.replace(/[↕↑↓]/g, '').trim()), 'L10');
    await p.click('.lr-hit[data-r="l20"]');
    assert.strictEqual(await p.$eval('.po th.is-act', th => th.textContent.replace(/[↕↑↓]/g, '').trim()), 'L20');
    assert.match(await p.$eval('.po tr.is-sel td.po-w.is-act b', b => b.textContent), /\/20$/);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset.r), 'l20', 'focus stays on the range');
    // premium v3 (W3, brief 8.4): the Game log is its own section under the charts, not a research tab; it shows the
    // sample the tabs above chose
    assert.strictEqual(await p.$$eval('#lrLog .glog tbody tr.gl-row', r => r.length), 20);
    assert.match(await p.$eval('#lrLog .lr-log-n', e => e.textContent), /^20 games · L20/, 'the log names the same window');
    await p.selectOption('#lrVenue', 'home');   // Round v4: the venue select sits in the tools row
    const n = await p.$$eval('#lrLog .glog tbody tr.gl-row', r => r.length);
    assert.ok(n > 0 && n < 20, 'home games only: ' + n);
    assert.ok((await p.$$eval('#lrLog .glog tbody .gl-o', c => c.map(x => x.textContent))).every(x => /^vs /.test(x)), 'every game is at home');
    assert.ok((await p.$$eval('#lrLog .glog tbody .gl-ha', c => c.map(x => x.textContent))).every(x => x === 'Home'), 'the H/A column agrees');
    await tab(p, 'props');
    assert.match(await p.$eval('.po tr.is-sel td.po-w.is-act b', b => b.textContent), new RegExp('/' + n + '$'), 'the overview counts the same games');
  });

  // premium v3 (W3): the Game log moved out of the research tabs into its own section under the charts (brief 8.4). It
  // gained a home/away column, sorting on every header (a column header no longer picks the stat: the stat tabs above
  // do), a row that opens the game, and hover shared with the charts (Feature B). Its own time-range buttons went: the
  // sample tabs above set the window for the chart, the summaries and the log together, with "Show all n games" below.
  await t('Game log: its own section under the charts, one heading, short names with full names, FG as made/attempted, competition only when it adds something, the selected stat tinted, sorting', async () => {
    const p = await open(B, 1440, { tab: false });
    assert.strictEqual(await p.$$eval('#lrLog h2', x => x.map(h => h.textContent)).then(x => x.join()), 'Game log', 'one heading');
    assert.strictEqual(await p.$('#lrTabs [data-mt="log"]'), null, 'not a research tab any more');
    const order = await p.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect().top; return y('#lrChart') < y('#lrSupBox') && y('#lrSupBox') < y('#lrLog') && y('#lrLog') < y('.lr-more') });
    assert.ok(order, 'chart, supporting stats, game log, then the research tabs');
    const heads = await p.$$eval('#lrLog thead th', ths => ths.filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent.replace(/[↕↑↓]/g, '').trim()));
    assert.deepStrictEqual(heads.slice(0, 8), ['Date', 'Opponent', 'H/A', 'Final', 'MIN', 'PTS', 'REB', 'AST'], 'useful columns first');
    assert.strictEqual(heads[heads.length - 1], 'Box line', 'every row opens to the full box line');
    const body = await p.$eval('#lrLog tbody', b => b.innerText);
    assert.ok(!/Regular season/.test(body), 'no "Regular season" under every opponent'); assert.match(body, /NBA Cup/, 'but the Cup game says so');
    assert.match(body, /W \d{3}–\d{2,3}/, 'a full result with the W');
    assert.strictEqual(await p.$eval('#lrLog th.gl-sel .gl-h', b => b.dataset.full), 'Points · selected · sort');
    const tint = await p.$eval('#lrLog td.gl-sel', td => getComputedStyle(td).backgroundColor);
    const plain = await p.$eval('#lrLog td.gl-sel + td', td => getComputedStyle(td).backgroundColor);
    assert.notStrictEqual(tint, plain, 'the selected column is tinted');
    // full name on focus
    await p.focus('#lrLog thead button.gl-h[data-lsort="pts"]'); await p.keyboard.press('Tab');   // from the keyboard, as :focus-visible wants
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset.lsort), 'reb');
    assert.strictEqual(await p.$eval('#lrLog thead button.gl-h[data-lsort="reb"]', b => getComputedStyle(b, '::after').content), '"Rebounds · sort"');
    // sorting: highest first, then lowest; the header says so
    await p.click('#lrLog thead button[data-lsort="pts"]');
    const pts = await p.$$eval('#lrLog tbody tr.gl-row td.gl-sel', c => c.map(x => parseFloat(x.textContent)));
    assert.deepStrictEqual(pts, [...pts].sort((a, b) => b - a), 'sorted by points, highest first');
    assert.strictEqual(await p.$eval('#lrLog th.gl-sel', th => th.getAttribute('aria-sort')), 'descending');
    await p.click('#lrLog thead button[data-lsort="pts"]'); assert.strictEqual(await p.$eval('#lrLog th.gl-sel', th => th.getAttribute('aria-sort')), 'ascending');
    await p.click('#lrLog thead button[data-lsort="date"]'); await p.click('#lrLog thead button[data-lsort="date"]');
    // presets and made/attempted
    await p.click('#lrLog [data-lpre="Shooting"]');
    const h2 = await p.$$eval('#lrLog thead th', ths => ths.filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent.replace(/[↕↑↓]/g, '').trim()));
    assert.deepStrictEqual(h2.slice(5).filter(h => h !== 'Box line' && h !== 'Result'), ['PTS', 'FG', '3P', 'FT']);
    assert.ok(h2.includes('Result'), 'Round v4: a Hit or Miss column against the line');
    const fg = await p.$$eval('#lrLog tbody tr.gl-row', rs => rs.map(r => r.children[6].textContent));
    assert.ok(fg.every(x => /^\d+\/\d+$/.test(x)), 'FG 8/18 style: ' + fg.slice(0, 3));
    assert.strictEqual(await p.$eval('#lrLog [data-lpre="Shooting"]', b => b.getAttribute('aria-pressed')), 'true');
    // the column picker adds one column, and it is remembered for the sport
    await p.click('#lrLog .gl-pick summary'); await p.check('#lrLog [data-lcol="stl"]');
    assert.ok((await p.$$eval('#lrLog thead th', ths => ths.map(t => t.textContent.replace(/[↕↑↓]/g, '').trim()))).includes('STL'));
    assert.ok(await p.$eval('#lrLog .gl-pick', d => d.open), 'the picker stays open');
    assert.deepStrictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('lab.logcols.nba'))), ['fg', '3p', 'ft', 'stl']);
    await p.keyboard.press('Escape'); assert.ok(!(await p.$eval('#lrLog .gl-pick', d => d.open)), 'Escape closes the picker');
    assert.strictEqual(await p.evaluate(() => document.activeElement?.tagName), 'SUMMARY');
    // a row opens the game; its date is the keyboard way in
    await p.click('#lrLog tbody tr.gl-row td.gl-o'); await p.waitForSelector('#lrDlg[open]'); assert.match(await p.$eval('#lrDlgT', h => h.textContent), /^(vs|@) /); await p.keyboard.press('Escape');
    assert.ok(await p.$eval('#lrLog tbody .gl-go', b => b.tagName === 'BUTTON' && /^Open the game on /.test(b.getAttribute('aria-label'))));
    const rh = await p.$eval('#lrLog tbody tr.gl-row', tr => tr.getBoundingClientRect().height); assert.ok(rh >= 44 && rh <= 48, 'rows about 44px: ' + rh);
    const st = await p.$eval('#lrLog thead th', th => getComputedStyle(th).position); assert.strictEqual(st, 'sticky');
    const sc = await p.$eval('#lrLog td.gl-d', td => [getComputedStyle(td).position, getComputedStyle(td).left]); assert.deepStrictEqual(sc, ['sticky', '0px']);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Feature B: a bar lights its game-log row, and a row lights its bar in both charts', async () => {
    const p = await open(B, 1440, { tab: false });
    const bars = await p.$$('#lrChartBox .flc-c'); await bars[bars.length - 1].hover(); await p.waitForTimeout(200);
    const first = await p.$eval('#lrLog tbody tr.gl-row', r => r.dataset.gid);
    assert.deepStrictEqual(await p.$$eval('#lrLog tr.is-hl', r => r.map(x => x.dataset.gid)), [first], 'the newest bar lights the newest row');
    await p.hover('#lrLog tbody tr.gl-row:nth-child(5) td.gl-o'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval('#lrChartBox .flc-c.is-hl', x => x.length), 1, 'the row lights one bar');
    if (await p.$('#lrChart2Box .flc-c')) assert.strictEqual(await p.$$eval('#lrChart2Box .flc-c.is-hl', x => x.length), 1, 'and its supporting bar');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Game log on a phone: date, opponent, minutes and the stat, the rest one tap away; nothing spills off the page', async () => {
    const p = await open(B, 390, { tab: false });
    const vis = await p.$$eval('#lrLog thead th', ths => ths.filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent.replace(/[↕↑↓]/g, '').trim()));
    assert.deepStrictEqual(vis.slice(0, 4), ['Date', 'Opponent', 'MIN', 'PTS']); assert.strictEqual(vis[vis.length - 1], 'Box line');
    assert.match(await p.$eval('#lrLog tbody .gl-o', c => c.innerText), /^(vs|@) [A-Z]{2,3}/, 'the short opponent name');
    const x = await p.$('#lrLog .gl-x'); await x.click();
    assert.strictEqual(await x.getAttribute('aria-expanded'), 'true');
    assert.match(await p.$eval('#lrLog .gl-more:not([hidden])', r => r.innerText), /Result[\s\S]*Rebounds[\s\S]*Assists/);
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'no sideways page scroll');
    const font = await p.$$eval('#lrLog td, #lrLog th, .po td, .po th', els => Math.min(...els.filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize))));
    assert.ok(font >= 12, 'text 12px or more: ' + font);
  });

  await t('Game log states: a sample with no games says so and offers a reset; a player with no logs says they are unavailable', async () => {
    const p = await open(B, 1440, { tab: false });
    await p.evaluate(() => { S.res = 'X'; render() });   // a filter nothing matches
    assert.match(await p.$eval('#lrLog .glog', g => g.innerText), /No games in this sample with these filters\./);
    await p.click('#lrLog .gl-link'); await p.waitForTimeout(200); assert.ok(await p.$$eval('#lrLog tr.gl-row', r => r.length) > 0, 'Reset brings the games back');
    const q = await open(B, 1440, { games: 0, tab: false });
    await q.waitForTimeout(600);
    const txt = await q.evaluate(() => document.querySelector('#lrLog .glog')?.innerText || document.querySelector('#view').innerText);
    assert.match(txt, /aren’t available|No games|not enough|couldn/i, 'an unavailable state, not a broken table: ' + txt.slice(0, 120));
  });

  await done(B);
})();
