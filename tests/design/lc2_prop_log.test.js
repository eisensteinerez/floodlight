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
const tab = async (p, id) => { await p.click(`#lrTabs [data-mt="${id}"]`); await p.waitForSelector(`#lrPanel #s-${id}`, { timeout: 5000 }) };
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
    await tab(p, 'log');
    assert.strictEqual(await p.$$eval('.glog tbody tr:not(.gl-more)', r => r.length), 20);
    assert.strictEqual(await p.$eval('.glog .gl-bar [data-r="l20"]', b => b.getAttribute('aria-pressed')), 'true', 'the log shows the same window');
    await p.selectOption('#lrSheet select[data-f="venue"]', 'home');
    const n = await p.$$eval('.glog tbody tr:not(.gl-more)', r => r.length);
    assert.ok(n > 0 && n < 20, 'home games only: ' + n);
    assert.ok((await p.$$eval('.glog tbody .gl-o', c => c.map(x => x.textContent))).every(x => /^vs /.test(x)), 'every game is at home');
    await tab(p, 'props');
    assert.match(await p.$eval('.po tr.is-sel td.po-w.is-act b', b => b.textContent), new RegExp('/' + n + '$'), 'the overview counts the same games');
  });

  await t('Game log: one heading, a toolbar, short names with full names, FG as made/attempted, competition only when it adds something, the selected stat tinted', async () => {
    const p = await open(B, 1440, { tab: 'log' });
    assert.strictEqual(await p.$$eval('#s-log ~ .glog .chh', x => x.length), 0, 'no second Game log heading');
    assert.ok(await p.$('.glog .gl-bar [role=group][aria-label="Time range"]'));
    const heads = await p.$$eval('.glog thead th', ths => ths.filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent.trim()));
    assert.deepStrictEqual(heads.slice(0, 7), ['Date', 'Opponent', 'Result', 'MIN', 'PTS', 'REB', 'AST'], 'useful columns first');
    assert.strictEqual(heads[heads.length - 1], 'More', 'every row opens to the full box line');
    const body = await p.$eval('.glog tbody', b => b.innerText);
    assert.ok(!/Regular season/.test(body), 'no "Regular season" under every opponent'); assert.match(body, /NBA Cup/, 'but the Cup game says so');
    assert.match(body, /W \d{3}–\d{2,3}/, 'a full result with the W');
    assert.strictEqual(await p.$eval('.glog th.gl-sel .gl-h', b => b.dataset.full), 'Points · selected');
    const tint = await p.$eval('.glog td.gl-sel', td => getComputedStyle(td).backgroundColor);
    const plain = await p.$eval('.glog td.gl-sel + td', td => getComputedStyle(td).backgroundColor);
    assert.notStrictEqual(tint, plain, 'the selected column is tinted');
    // full name on focus
    await p.focus('.glog thead button.gl-h[data-k="pts"]'); await p.keyboard.press('Tab');   // from the keyboard, as :focus-visible wants
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset.k), 'reb');
    assert.strictEqual(await p.$eval('.glog thead button.gl-h[data-k="reb"]', b => getComputedStyle(b, '::after').content), '"Rebounds · select to chart"');
    // presets and made/attempted
    await p.click('.glog [data-lpre="Shooting"]');
    const h2 = await p.$$eval('.glog thead th', ths => ths.filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent.trim()));
    assert.deepStrictEqual(h2.slice(4).filter(h => h !== 'More'), ['PTS', 'FG', '3P', 'FT']);
    const fg = await p.$$eval('.glog tbody tr:not(.gl-more)', rs => rs.map(r => r.children[5].textContent));
    assert.ok(fg.every(x => /^\d+\/\d+$/.test(x)), 'FG 8/18 style: ' + fg.slice(0, 3));
    assert.strictEqual(await p.$eval('.glog [data-lpre="Shooting"]', b => b.getAttribute('aria-pressed')), 'true');
    // the column picker adds one column, and it is remembered for the sport
    await p.click('.glog .gl-pick summary'); await p.check('.glog [data-lcol="stl"]');
    assert.ok((await p.$$eval('.glog thead th', ths => ths.map(t => t.textContent.trim()))).includes('STL'));
    assert.ok(await p.$eval('.glog .gl-pick', d => d.open), 'the picker stays open');
    assert.deepStrictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('lab.logcols.nba'))), ['fg', '3p', 'ft', 'stl']);
    await p.keyboard.press('Escape'); assert.ok(!(await p.$eval('.glog .gl-pick', d => d.open)), 'Escape closes the picker');
    assert.strictEqual(await p.evaluate(() => document.activeElement?.tagName), 'SUMMARY');
    // header click picks the stat
    await p.click('.glog thead button.gl-h[data-k="stl"]');
    assert.strictEqual((await sel(p)).chip, 'Steals');
    const rh = await p.$eval('.glog tbody tr', tr => tr.getBoundingClientRect().height); assert.ok(rh >= 44 && rh <= 48, 'rows about 46px: ' + rh);
    const st = await p.$eval('.glog thead th', th => getComputedStyle(th).position); assert.strictEqual(st, 'sticky');
    const sc = await p.$eval('.glog td.gl-d', td => [getComputedStyle(td).position, getComputedStyle(td).left]); assert.deepStrictEqual(sc, ['sticky', '0px']);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Game log on a phone: date, opponent, minutes and the stat, the rest one tap away; nothing spills off the page', async () => {
    const p = await open(B, 390, { tab: 'log' });
    const vis = await p.$$eval('.glog thead th', ths => ths.filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent.trim()));
    assert.deepStrictEqual(vis, ['Date', 'Opponent', 'MIN', 'PTS', 'More']);
    assert.match(await p.$eval('.glog tbody .gl-o', c => c.innerText), /^(vs|@) [A-Z]{2,3}/, 'the short opponent name');
    const x = await p.$('.glog .gl-x'); await x.click();
    assert.strictEqual(await x.getAttribute('aria-expanded'), 'true');
    assert.match(await p.$eval('.glog .gl-more:not([hidden])', r => r.innerText), /Result[\s\S]*Rebounds[\s\S]*Assists/);
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'no sideways page scroll');
    const font = await p.$$eval('.glog td, .glog th, .po td, .po th', els => Math.min(...els.filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize))));
    assert.ok(font >= 12, 'text 12px or more: ' + font);
  });

  await t('Game log states: a range with no games says so and offers all games; a player with no logs says they are unavailable', async () => {
    const p = await open(B, 1440, { tab: 'log' });
    await p.evaluate(() => { S.res = 'X'; render() });   // a filter nothing matches
    assert.match(await p.$eval('.glog', g => g.innerText), /No games in this range with these filters\./);
    await p.click('.glog .gl-link');
    const q = await open(B, 1440, { games: 0, tab: false });
    await q.waitForTimeout(600);
    await q.click('#lrTabs [data-mt="log"]').catch(() => {}); await q.waitForTimeout(300);
    const txt = await q.evaluate(() => document.querySelector('#lrPanel .glog')?.innerText || document.querySelector('#lrPanel')?.innerText || document.querySelector('#view').innerText);
    assert.match(txt, /aren’t available|No games|not enough|couldn/i, 'an unavailable state, not a broken table: ' + txt.slice(0, 120));
  });

  await done(B);
})();
