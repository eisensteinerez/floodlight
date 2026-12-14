// The Lab player research page, Dec 12 2026 redesign (lab.html, labresearch.css, statread.js, flchart.js).
// One header, stat tabs, line controls, hit-rate tabs, filters in the chart header, the main chart (flChart) updated in
// place, supporting stats with a synchronized secondary chart, a sidebar of numbers from flRead.describe, research
// tabs drawn lazily, the game breakdown dialog, favorites, share, keyboard shortcuts, states and the site frame.
// Real Dec 12 game logs (tests/fixtures/real_players.js) through tests/redesign/shoot.js.
// Run: node tests/redesign/lab_ui.test.js   (ONLY=<part of a test name> runs just those)
const assert = require('assert');
const { boot } = require('./shoot');
const REAL = require('../fixtures/real_players');

let n = 0, failed = 0;
async function t(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.stack || e.message).split('\n').slice(0, 6).join('\n   ')) } }
const BANE = 'lab?player=Desmond%20Bane&sport=nba&stat=reb';
const BANE_REB = REAL.byName('Desmond Bane').games.slice(0, 10).map(g => g.v.reb);   // newest first
const ready = p => p.waitForSelector('#lrChartBox .flc-c', { timeout: 15000 });
const txt = (p, s) => p.$eval(s, e => e.textContent.replace(/\s+/g, ' ').trim());
const hitTab = (p, r) => p.$eval(`.lr-hit[data-r="${r}"]`, b => ({ on: b.getAttribute('aria-pressed') === 'true', p: b.querySelector('.lr-hit-p').textContent, m: [b.querySelector('.lr-hit-c')?.textContent, b.querySelector('.lr-hit-m').textContent].filter(Boolean).join(' · ') }));   // v3: the count sits beside the label, the average under the rate
const cols = p => p.$$eval('#lrChartBox .flc--main .flc-c', cs => cs.length);
// Round v4: "The numbers" card is gone; its figures live in the Sample breakdown (#lrDeep), the legend over the chart
// and "At the posted line" (#lrDuo), which holds the one Model estimate
const side = p => p.evaluate(() => { const o = {}, t = e => e.textContent.replace(/\s+/g, ' ').trim();
  document.querySelectorAll('#lrDeep .lr-brk > div').forEach(d => { o[t(d.querySelector('dt'))] = t(d.querySelector('dd')) });
  document.querySelectorAll('#lrDuo .lr-tile4').forEach(d => { o[t(d.querySelector('small')).replace(/ ·.*$/, '')] = t(d.querySelector('b')) });
  o['Hit rate'] = `${t(document.querySelector('.lr-hit[aria-pressed="true"] .lr-hit-p'))} ${t(document.querySelector('#lrLeg .lr-leg-t'))}`; return o });
const over = (vals, line) => vals.filter(v => v > line).length;

(async () => {
  const B = await boot();
  const open = async (w, path = BANE, o = {}) => { const p = await B.page(w, path, { wait: 400, ...o }); if (!o.noWait) await ready(p); await p.waitForTimeout(250); return p };

  await t('1440: one header with the player, no meter, rings or mini chart; the chart and the numbers agree with the games', async () => {
    const p = await open(1440);
    assert.deepStrictEqual(await p.$$eval('h1', hs => hs.map(h => h.textContent.trim())), ['Desmond Bane']);
    for (const gone of ['.hero', '.ring', '.tiles', '.meterbox', '.spark', '.read', '.bars', '.readmini']) assert.strictEqual(await p.$(gone), null, gone + ' is still drawn');
    const head = await p.$eval('.lr-head', e => e.getBoundingClientRect().height); assert.ok(head <= 150, 'header ' + head);
    const P = REAL.byName('Desmond Bane'), szn = P.games.filter(g => g.date >= P.seasonStart), sAvg = k => String(Math.round(szn.reduce((a, g) => a + g.v[k], 0) / szn.length * 10) / 10);
    const strip = await p.$$eval('.lr-szn > div', ds => ds.map(d => [d.querySelector('dt').textContent, d.querySelector('dd').textContent]));
    assert.deepStrictEqual(strip.slice(0, 2), [['PTS', sAvg('pts')], ['REB', sAvg('reb')]], 'season line: real averages');
    assert.strictEqual(strip[strip.length - 1][1], `${szn.length} GP`);
    assert.match(await txt(p, '.lr-meta'), /ORL.*G.*#3/); assert.match(await txt(p, '.lr-next'), /(Next|Last game)\s*vs PHI/);   // the Dec 12 fixture's next game has started, so it reads "Last game" (F1)
    assert.strictEqual(await p.$eval('.lr-st[aria-selected="true"]', b => b.dataset.k), 'reb');
    assert.strictEqual(await cols(p), 10);
    const h = await hitTab(p, 'l10'), want = over(BANE_REB, 3.5);
    assert.ok(h.on); assert.strictEqual(h.p, Math.round(want * 10) + '%'); assert.match(h.m, new RegExp(`^${want}/10 · Avg 3.1$`));
    const s = await side(p); assert.match(s['Hit rate'], new RegExp(`^${want * 10}%\\s*${want} of 10`)); assert.match(s['Average'], /^3\.1/); assert.match(s['Median'], /^2\.5/); assert.ok(s['Model estimate'], 'model estimate');
    const body = await p.evaluate(() => document.body.innerText);
    assert.doesNotMatch(body, /coin flip|loves this|hates this|likes this|dislikes this|confidence|heat meter|lean (over|under)/i);
    const top = await p.$eval('#lrChartBox', e => e.getBoundingClientRect().top); assert.ok(top < 560, 'chart top ' + top);
    const box = await p.$eval('.lr-main', e => e.getBoundingClientRect().width), all = await p.$eval('.lr-body', e => e.getBoundingClientRect().width);
    assert.ok(box / all >= .66 && box / all <= .76, 'chart column ' + (box / all).toFixed(2));   // Round v4: the prototype's 7:3 split
    // the right column: the Floodlight grade (historical fit, never a chance) and the rolling average
    assert.match(await txt(p, '#lrSide .lr-grade .lr-as'), /^Historical fit · Over 3\.5/);
    assert.match(await txt(p, '#lrSide .lr-verdict'), /^L10 average 3\.1 · 0\.4 below the line$/);
    assert.doesNotMatch(await txt(p, '#lrSide .lr-grade'), /chance|probab|likely/i);
    assert.ok(await p.$('#lrSide .lr-roll svg'), 'the rolling average chart');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('line: typing, the steppers, the chart tag and the posted-line chip stay in sync with every count', async () => {
    const p = await open(1440);
    const flc = await p.$('#lrChartBox .flc--main');
    await p.fill('#line', '2.5'); await p.press('#line', 'Enter'); await p.waitForTimeout(250);
    let want = over(BANE_REB, 2.5);
    assert.strictEqual((await hitTab(p, 'l10')).p, want * 10 + '%');
    assert.match(await txt(p, '#lrChartBox .flc-tag-v'), /2\.5/);
    assert.match((await side(p))['Hit rate'], new RegExp(`${want} of 10`));
    await p.click('[data-step="1"]'); await p.click('[data-step="1"]'); await p.waitForTimeout(250);
    assert.strictEqual(await p.$eval('#line', i => i.value), '3.5');
    assert.strictEqual(await p.$eval('.lr-book', b => b.getAttribute('aria-pressed')), 'true', 'the Sleeper chip lights at its line');
    await p.focus('#lrChartBox .flc-tag'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(300);
    assert.strictEqual(await p.$eval('#line', i => i.value), '4');
    assert.strictEqual(await p.$eval('.lr-book', b => b.getAttribute('aria-pressed')), 'false');
    assert.strictEqual(await txt(p, '#lrSrc'), 'Your line');
    assert.strictEqual((await hitTab(p, 'l10')).p, over(BANE_REB, 4) * 10 + '%');
    await p.click('.lr-book'); await p.waitForTimeout(250); assert.strictEqual(await p.$eval('#line', i => i.value), '3.5');
    assert.ok(await flc.evaluate(e => e.isConnected), 'the chart was rebuilt instead of updated');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Over and Under, sample tabs and stat tabs update the same chart in place', async () => {
    const p = await open(1440);
    const flc = await p.$('#lrChartBox .flc--main');
    await p.click('[data-side="under"]'); await p.waitForTimeout(250);
    const under = BANE_REB.filter(v => v < 3.5).length;
    assert.strictEqual((await hitTab(p, 'l10')).p, under * 10 + '%');
    assert.strictEqual(await p.$eval('[data-side="under"]', b => b.getAttribute('aria-pressed')), 'true');
    await p.click('.lr-hit[data-r="l5"]'); await p.waitForTimeout(300); assert.strictEqual(await cols(p), 5); assert.ok((await hitTab(p, 'l5')).on);
    await p.click('.lr-hit[data-r="l20"]'); await p.waitForTimeout(300); assert.strictEqual(await cols(p), 20);
    await p.click('.lr-st[data-k="pts"]'); await p.waitForTimeout(300);
    assert.strictEqual(await txt(p, '#lrStatT'), 'Points'); assert.strictEqual(await p.$eval('#line', i => i.value), '17.5');
    assert.strictEqual(await p.$eval('.lr-st[aria-selected="true"]', b => b.dataset.k), 'pts');
    assert.ok(await flc.evaluate(e => e.isConnected), 'switching stat rebuilt the chart');
    assert.strictEqual(await cols(p), 20, 'the sample stays when the stat changes');
    const h2h = await hitTab(p, 'h2h'); assert.match(h2h.m, /\/2/);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('filters: Home only recounts everything, is kept for the sport after a reload, and Reset clears it', async () => {
    const p = await open(1440);
    await p.selectOption('#lrVenue', 'home'); await p.waitForTimeout(300);   // Round v4: the venue select sits in the tools row
    const homes = REAL.byName('Desmond Bane').games.filter(g => g.home === true).slice(0, 10);
    assert.strictEqual(await cols(p), Math.min(10, homes.length));
    assert.strictEqual((await hitTab(p, 'l10')).m.split(' ')[0], `${over(homes.map(g => g.v.reb), 3.5)}/${homes.length >= 10 ? 10 : homes.length}`);
    assert.match(await txt(p, '#lrCap'), /Home only/);
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('lab.filters.nba')).venue), 'home');
    await p.reload(); await ready(p); await p.waitForTimeout(250);
    assert.strictEqual(await p.$eval('#lrVenue', s => s.value), 'home'); assert.strictEqual(await p.$eval('#lrFilt [data-f="venue"]', s => s.value), 'home');
    // one Reset for the filters on desktop: the chip row under the controls (the toolbar's own is hidden there)
    assert.match(await txt(p, '#lrFrow .lr-chips'), /Home/); await p.click('#lrFrow [data-lsp="reset"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.$eval('#lrVenue', s => s.value), 'all'); assert.strictEqual(await cols(p), 10);
    await p.click('.lr-filt-b'); await p.waitForSelector('#lrSheet.is-open'); await p.click('#lrFilt [data-lsp="more"]'); assert.strictEqual(await p.$eval('#lspMore', e => e.hidden), false);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('the Model estimate ignores the filters (QA P1-3): the published path on every game and the next opponent; the Opponent filter is a real filter and clearing it keeps H2H', async () => {
    const p = await open(1440, 'lab?player=Desmond%20Bane&sport=nba&stat=pts');
    // the number the page shows is flRead.estimate on every game with the stat and the NEXT opponent, as edge.js propPick reads it
    const est = () => p.evaluate(() => { const k = S.k, nx = S.p.next || {}, games = S.p.games.filter(g => g.v[k] != null).map(g => ({ v: g.v[k], home: g.home, min: g.min, opp: g.opp, oppAbbr: g.oppAbbr, date: g.date }));
      const E = flRead.estimate(games, { line: S.line, side: S.side, yes: false, stat: k, sport: S.p.sport, opp: nx.opp || '', nextHome: nx.home ?? null, date: nx.date || null });
      const tile = [...document.querySelectorAll('#lrDuo .lr-tile4')].find(r => /^Model estimate/.test(r.querySelector('small').textContent));   // Round v4: "At the posted line"
      return { want: Math.round(E.p * 100) + '%', page: Math.round(S.J.p * 100) + '%', shown: tile?.querySelector('b')?.textContent };
    });
    const a = await est(); assert.strictEqual(a.page, a.want); assert.strictEqual(a.shown, a.want);
    await p.click('.lr-filt-b'); await p.waitForSelector('#lrSheet.is-open');   // Round v4: the filters open from the tools row
    // the Opponent control starts at All opponents (the chart shows every opponent and says so)
    assert.strictEqual(await p.$eval('#lrFilt [data-f="opp"]', s => s.value), ''); assert.match(await txt(p, '#lrCap'), /^Last 10 games · all opponents/);
    const det = await p.$eval('#lrFilt [data-f="opp"]', s => [...s.options].find(o => /Detroit/.test(o.text)).value);
    await p.selectOption('#lrVenue', 'home'); await p.waitForTimeout(200);
    await p.selectOption('#lrFilt [data-f="opp"]', det); await p.waitForTimeout(300);
    const vsDet = REAL.byName('Desmond Bane').games.filter(g => g.home === true && /Detroit/.test(g.opp));
    assert.strictEqual(await cols(p), vsDet.length, 'the chart follows the Opponent filter');
    assert.match(await txt(p, '#lrCap'), /vs Detroit/); assert.match(await txt(p, '.lr-hit[data-r="h2h"] .lr-hit-k'), /vs DET/);
    assert.deepStrictEqual(await est(), a, 'filters on: the estimate does not move');
    await p.selectOption('#lrFilt [data-f="opp"]', ''); await p.waitForTimeout(200); await p.selectOption('#lrVenue', 'all'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await est(), a, 'filters off again: the same estimate');
    // clearing the Opponent filter leaves H2H on the next opponent, with its games
    const h = await hitTab(p, 'h2h'); assert.match(await txt(p, '.lr-hit[data-r="h2h"] .lr-hit-k'), /vs PHI/); assert.notStrictEqual(h.p, 'No games');
    await p.click('.lr-hit[data-r="h2h"]'); await p.waitForTimeout(200); assert.ok(await cols(p) > 0); assert.match(await txt(p, '#lrCap'), /^vs PHI/);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('supporting stats: Minutes opens a secondary chart on the same games, hover follows between the two', async () => {
    const p = await open(1440);
    // Round v4: one select names the supporting stat (the prototype's strip), full names as before
    assert.deepStrictEqual(await p.$$eval('#lrSupSel option', os => os.map(o => o.textContent)), ['Minutes', 'FG attempts', '3-pt attempts', 'FT attempts'], 'full names in the metric select (premium v3, brief 8.1)');
    assert.match(await txt(p, '#lrSupNa'), /^Not in our data sources: rebound chances, potential assists, usage rate and starting status\.$/, 'what the sources lack is said, not estimated');
    assert.strictEqual(await p.$eval('#lrSupSel', s => s.value), 'min');
    assert.strictEqual(await p.$$eval('#lrChart2Box .flc--sec .flc-c', cs => cs.length), 10);
    const m = await p.$$eval('#lrChartBox .flc--main .flc-c', cs => cs.map(c => Math.round(c.getBoundingClientRect().left)));
    const s = await p.$$eval('#lrChart2Box .flc--sec .flc-c', cs => cs.map(c => Math.round(c.getBoundingClientRect().left)));
    assert.deepStrictEqual(s, m, 'the two charts line up game for game');
    const c = await p.$$('#lrChartBox .flc--main .flc-c'); const bb = await c[4].boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height - 60); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval('#lrChart2Box .flc-c', cs => cs.findIndex(x => x.classList.contains('is-hl'))), 4);
    await p.selectOption('#lrSupSel', 'fga'); await p.waitForTimeout(250);
    const fga = REAL.byName('Desmond Bane').games.slice(0, 10).map(g => g.v.fga).reverse();
    assert.deepStrictEqual(await p.$$eval('#lrChart2Box .flc-v', vs => vs.map(v => +v.textContent)), fga);
    assert.strictEqual(await p.$eval('#lrChart2', e => e.hidden), false, 'the strip always shows one supporting stat');
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('lab.sup.nba'))), 'fga', 'the choice is kept for the sport');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('game breakdown: a bar opens the game with its full box line; Older and Newer walk the sample; Escape closes', async () => {
    const p = await open(1440);
    const c = await p.$$('#lrChartBox .flc--main .flc-c'); const bb = await c[9].boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height - 60); await p.waitForTimeout(300);
    assert.ok(await p.$eval('#lrDlg', d => d.open)); assert.match(await txt(p, '#lrDlgT'), /vs Chicago Bulls/);
    assert.ok(await p.$$eval('#lrDlg .lr-box tr', r => r.length) >= 12); assert.match(await txt(p, '#lrDlg .lr-dlg-sum'), /L 106–101\s*Minutes\s*34\s*Rebounds\s*2\s*Miss · Over 3\.5/);
    await p.click('[data-lr="dlgprev"]'); await p.waitForTimeout(150); assert.match(await txt(p, '#lrDlgT'), /Cleveland/);
    await p.keyboard.press('Escape'); await p.waitForTimeout(150); assert.strictEqual(await p.$eval('#lrDlg', d => d.open), false);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  // F1 (QA saving): one star (this line on the Watchlist), one Save (to a board, inside the site), one Share menu. The
  // header's player "Favorite" and the control row's star and link icons are gone.
  await t('watch and share: one star puts this line on the watchlist, kept after a reload; Share copies a link that opens the same research', async () => {
    const p = await open(1440);
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    for (const gone of ['[data-lr="fav"]', '[data-lr="copy"]', '.lr-ctl [data-lr="savep"]', '.lr-frow [data-lr="savep"]']) assert.strictEqual(await p.$(gone), null, gone + ' is still drawn');
    const star = '.lr-head [data-lr="savep"]';
    assert.strictEqual(await txt(p, star), 'Watch'); assert.strictEqual(await p.$eval(star, b => b.title), 'Add Over 3.5 rebounds to your Watchlist');
    await p.click(star); await p.waitForTimeout(100);
    assert.deepStrictEqual(await p.$eval(star, b => [b.getAttribute('aria-pressed'), b.textContent.trim()]), ['true', 'Watching']);
    assert.match(await txt(p, '#lrToast'), /Added to your Watchlist: Over 3\.5 rebounds/);
    const w = await p.evaluate(() => JSON.parse(localStorage.getItem('fl.labWatch')).map(x => x.key));
    assert.deepStrictEqual(w, ['q:nba:desmond bane:reb']);
    await p.reload(); await ready(p); await p.waitForTimeout(200);
    assert.strictEqual(await p.$eval(star, b => b.getAttribute('aria-pressed')), 'true');
    await p.click('[data-step="1"]'); await p.click('[data-side="under"]'); await p.waitForTimeout(150);
    await p.click('#lrShareB'); await p.click('#lrSharePop [data-lrshare="link"]'); await p.waitForTimeout(200);
    const link = await p.evaluate(() => navigator.clipboard.readText());
    assert.match(link, /\/lab\?player=Desmond\+Bane&sport=nba&stat=reb&line=4&side=under$/);
    assert.match(await txt(p, '#lrToast'), /Link copied/);
    const q = await p.context().newPage(); await q.goto(link); await q.waitForSelector('#lrChartBox .flc-c', { timeout: 15000 }); await q.waitForTimeout(250);
    assert.strictEqual(await q.$eval('#line', i => i.value), '4'); assert.strictEqual(await q.$eval('[data-side="under"]', b => b.getAttribute('aria-pressed')), 'true');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('keyboard: [ ] stats, - + line, O U side, 1–6 samples, arrows walk the games, F watch, ? lists them; ignored while typing', async () => {
    const p = await open(1440);
    await p.click('.lr-cap');
    await p.keyboard.press(']'); await p.waitForTimeout(150); const k2 = await p.$eval('.lr-st[aria-selected="true"]', b => b.dataset.k); assert.notStrictEqual(k2, 'reb');
    await p.keyboard.press('['); await p.waitForTimeout(150); assert.strictEqual(await p.$eval('.lr-st[aria-selected="true"]', b => b.dataset.k), 'reb');
    await p.keyboard.press('='); await p.waitForTimeout(100); assert.strictEqual(await p.$eval('#line', i => i.value), '4');
    await p.keyboard.press('-'); await p.keyboard.press('-'); await p.waitForTimeout(100); assert.strictEqual(await p.$eval('#line', i => i.value), '3');
    await p.keyboard.press('u'); await p.waitForTimeout(100); assert.strictEqual(await p.$eval('[data-side="under"]', b => b.getAttribute('aria-pressed')), 'true');
    await p.keyboard.press('o'); await p.keyboard.press('1'); await p.waitForTimeout(250); assert.ok((await hitTab(p, 'l5')).on); assert.strictEqual(await cols(p), 5);
    await p.keyboard.press('5'); await p.waitForTimeout(250); assert.ok((await hitTab(p, 'szn')).on);
    await p.keyboard.press('2'); await p.waitForTimeout(250);
    await p.click('.lr-cap'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150);
    assert.ok(await p.$eval('#lrChartBox .flc-tip', e => !e.hidden), 'the arrow key shows a game');
    await p.keyboard.press('Escape'); await p.click('.lr-cap');
    await p.keyboard.press('f'); await p.waitForTimeout(100); assert.strictEqual(await p.$eval('.lr-head [data-lr="savep"]', b => b.getAttribute('aria-pressed')), 'true');   // F1: F puts the line on the Watchlist
    await p.keyboard.press('?'); await p.waitForTimeout(100); assert.strictEqual(await p.$eval('#lrKeys', e => e.hidden), false); assert.match(await txt(p, '#lrKeys'), /Previous or next stat/);
    await p.keyboard.press('Escape'); assert.strictEqual(await p.$eval('#lrKeys', e => e.hidden), true);
    await p.focus('#line'); await p.keyboard.press('u'); await p.waitForTimeout(100); assert.strictEqual(await p.$eval('[data-side="over"]', b => b.getAttribute('aria-pressed')), 'true', 'a shortcut fired while typing');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('research tabs: one panel at a time, drawn when opened; the Game log rows expand; Head-to-head lists the games against the next opponent', async () => {
    const p = await open(1440);
    // F1 (Feature G): the research tabs sit in one "More analysis" disclosure, closed and undrawn by default, remembered
    assert.deepStrictEqual(await p.$eval('#lrMore', d => [d.open, document.querySelector('#lrPanel').innerHTML]), [false, '']);
    assert.match(await txt(p, '#lrMore summary'), /^More analysis/);
    await p.click('#lrMore summary'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => localStorage.getItem('lab.more')), 'true');
    // premium v3 (brief 8.4): the Game log left the tabs for its own section under the charts
    assert.deepStrictEqual(await p.$$eval('.lr-tab', bs => bs.map(b => b.textContent)), ['Matchup and splits', 'Head-to-head', 'Distribution', 'Trends', 'Prop overview']);
    assert.ok(await p.$('#s-splits .lsp-sit')); assert.strictEqual(await p.$('#s-splits .lsp-bar'), null, 'the splits repeat the filter toolbar');
    assert.strictEqual(await p.$$eval('#lrLog tbody tr.gl-row', r => r.length), 10);
    await p.click('#lrLog .gl-x'); assert.strictEqual(await p.$eval('#glx-0', r => r.hidden), false);
    await p.click('.lr-tab[data-mt="h2h"]'); await p.waitForTimeout(150); assert.strictEqual(await p.$('#s-splits'), null);
    assert.strictEqual(await p.$$eval('#s-h2h tbody tr', r => r.length), 2); assert.match(await txt(p, '.lr-h2h-s'), /in \d of 2 games, vs PHI/);
    await p.click('.lr-tab[data-mt="dist"]'); await p.waitForTimeout(150); assert.ok(await p.$('#ladp'));
    await p.click('.lr-tab[data-mt="props"]'); await p.waitForTimeout(150); assert.ok(await p.$('#s-props .po tr.is-sel'));
    await p.click('#s-props .po-stat[data-k="pts"]'); await p.waitForTimeout(200); assert.strictEqual(await txt(p, '#lrStatT'), 'Points');
    await p.reload(); await ready(p); assert.strictEqual(await p.$eval('.lr-tab[aria-selected="true"]', b => b.dataset.mt), 'props', 'the open tab is kept');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('rapid player switching: only the last lookup draws; a 404 says so inside the page frame', async () => {
    const p = await open(1440);
    await p.evaluate(() => { load('Tarik Skubal', 'player'); load("Ja'Marr Chase", 'player'); S.sport = 'soccer'; load('Stand-in Forward', 'player') });
    await p.waitForTimeout(1500); assert.strictEqual(await txt(p, 'h1'), 'Stand-in Forward'); assert.strictEqual(await p.$$eval('.lr-head', h => h.length), 1);
    await p.evaluate(() => { S.sport = 'nba'; load('Nobody Here', 'player') }); await p.waitForTimeout(1200);
    assert.match(await txt(p, '.lh-miss h1'), /No player found for “Nobody Here”/); assert.ok(await p.$('#sf'));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('slow lookup: the header and controls draw at once, then after 8 s the chart area alone says it is slow, with Try again', async () => {
    const p = await B.page(1440, BANE, { wait: 1000, slowPlayer: 14000 });
    assert.strictEqual(await txt(p, 'h1'), 'Desmond Bane'); assert.ok(await p.$('.lr-sk-chart'));
    assert.match(await txt(p, '.lr-status'), /^Loading Desmond Bane…$/);
    const sk = await p.$eval('.lr-sk-chart', e => e.getBoundingClientRect().height); assert.ok(sk > 340 && sk < 400, 'skeleton ' + sk);
    await p.waitForTimeout(8000);
    assert.match(await txt(p, '.lr-chartmsg'), /^Game history is still loading\..*Try again$/); assert.strictEqual(await p.$eval('.lr-chartmsg', e => e.getAttribute('role')), 'status');
    assert.strictEqual(await txt(p, 'h1'), 'Desmond Bane', 'the header stays');
    assert.strictEqual(await p.$eval('.lr-sk', e => getComputedStyle(e).animationName), 'none', 'skeletons stop after 8 s');
    await p.waitForTimeout(6000); await ready(p); assert.strictEqual(await cols(p), 10);
    await p.context().close();
  });

  for (const [w, h] of [[390, 844], [375, 812], [320, 640], [430, 932], [768, 1024], [1024, 800]]) await t(`${w}×${h}: no sideways scroll, nothing under 12 px, touch targets, the chart near the top`, async () => {
    const p = await B.page(w, BANE, { h, wait: 400 }); await ready(p); await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const de = document.documentElement, small = [], tiny = [], phone = innerWidth <= 640;
      for (const el of document.querySelectorAll('.lr *')) { const cs = getComputedStyle(el); if (!el.childNodes.length || cs.display === 'none' || cs.visibility === 'hidden') continue;
        const own = [...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()); if (own && parseFloat(cs.fontSize) < 12) small.push(el.className + ' ' + cs.fontSize) }
      if (phone) for (const el of document.querySelectorAll('.lr-step,.lr-seg button,.lr-hit,.lr-st,.lr-tab,.lr-acts .lr-btn,.lr-ctl-a .lr-btn,.lr-filt-b,.lr-tile,.lr-book')) { const b = el.getBoundingClientRect(); if (b.width && (b.height < 40 || b.width < 40)) tiny.push(el.className + ' ' + Math.round(b.width) + 'x' + Math.round(b.height)) }
      return { over: de.scrollWidth - de.clientWidth, small, tiny, head: document.querySelector('.lr-head').getBoundingClientRect().height, chart: document.querySelector('#lrChartBox').getBoundingClientRect().top + scrollY };
    });
    assert.strictEqual(r.over, 0, 'sideways scroll ' + r.over); assert.deepStrictEqual(r.small, []); assert.deepStrictEqual(r.tiny, []);
    if (w <= 430) { assert.ok(r.head <= 120, 'header ' + r.head); assert.ok(r.chart < h * 1.3 + 140, 'chart top ' + r.chart) }   // + the standalone Lab's own search bar
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('390: Filters is a bottom sheet; the game breakdown is a sheet', async () => {
    const p = await B.page(390, BANE, { wait: 400 }); await ready(p); await p.waitForTimeout(300);
    assert.ok(await p.$eval('.lr-filt-b', b => b.offsetWidth > 0));
    await p.click('.lr-filt-b'); await p.waitForTimeout(350);
    const sh = await p.$eval('#lrSheet', e => { const b = e.getBoundingClientRect(); return { bottom: Math.round(b.bottom), vis: getComputedStyle(e).visibility } });
    assert.strictEqual(sh.vis, 'visible'); assert.strictEqual(sh.bottom, 844);
    await p.click('#lrSheet [data-lsp="more"]'); await p.waitForTimeout(250);
    const lay = await p.$$eval('#lrSheet .lsp-s', els => els.filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(), l = e.closest('.lsp-f')?.querySelector('span'), lr = l && getComputedStyle(l).position !== 'absolute' ? l.getBoundingClientRect() : null;
      return { h: Math.round(r.height), top: r.top, bottom: r.bottom, over: lr ? lr.bottom > r.top + 1 : false } }));
    assert.ok(lay.length >= 6 && lay.every(x => x.h >= 44 && x.h <= 48), 'sheet fields 44 to 48 px tall, never stretched: ' + JSON.stringify(lay.map(x => x.h)));
    assert.ok(lay.every(x => !x.over), 'no label over its field');
    const gaps = lay.slice(1, 3).map((x, i) => x.top - lay[i].bottom); assert.ok(gaps.every(g => g >= 4 && g <= 16), 'Season, Venue and Opponent sit close together: ' + gaps);
    await p.click('#lrSheet [data-lsp="more"]'); await p.waitForTimeout(150);
    await p.selectOption('#lrSheet [data-f="venue"]', 'away'); await p.waitForTimeout(250); assert.match(await txt(p, '.lr-filt-b'), /Filters 1/);
    await p.keyboard.press('Escape'); await p.waitForTimeout(350); assert.strictEqual(await p.$eval('#lrSheet', e => getComputedStyle(e).visibility), 'hidden');
    await p.selectOption('#lrSheet [data-f="venue"]', 'all').catch(() => {});
    await p.evaluate(() => { S.venue = 'all'; refresh() });
    const c = await p.$$('#lrChartBox .flc--main .flc-c'); const bb = await c[9].boundingBox();
    await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + 120); await p.waitForTimeout(200); await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + 120); await p.waitForTimeout(300);
    const d = await p.$eval('#lrDlg', e => ({ open: e.open, bottom: Math.round(e.getBoundingClientRect().bottom), w: Math.round(e.getBoundingClientRect().width) }));
    assert.ok(d.open); assert.strictEqual(d.bottom, 844); assert.strictEqual(d.w, 390);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('other sports: NFL, MLB innings, soccer and a 3-game player draw with their own stats and supporting tiles', async () => {
    const p = await open(1440, "lab?player=Ja'Marr%20Chase&sport=nfl&stat=reyd");
    assert.strictEqual(await p.$eval('.lr-st', b => b.dataset.k), 'rec', 'posted props lead');
    assert.deepStrictEqual(await p.$$eval('#lrSupSel option', s => s.map(x => x.textContent)), ['Targets', 'Receptions']);   // Round v4: the supporting select
    await p.goto(B.base + 'lab?player=Tarik%20Skubal&sport=mlb&stat=pk'); await ready(p); await p.waitForTimeout(200);
    assert.strictEqual(await txt(p, '#lrSrc'), 'Research line'); await p.selectOption('#lrSupSel', 'pout'); await p.waitForTimeout(200);
    assert.match(await txt(p, '#lrSupSel option:checked'), /^Innings/); assert.match(await txt(p, '.lr-sup-a'), /^\d\.\d avg$/);
    assert.match(await txt(p, '.lr-next'), /No game scheduled/);
    await p.goto(B.base + 'lab?player=Short%20History&sport=nba'); await ready(p); await p.waitForTimeout(200);
    assert.strictEqual(await cols(p), 3); assert.match(await txt(p, '#lrSide .lr-grade .lr-as'), /Small sample/);   // Round v4: the grade says so
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('a team page uses the same layout with its own tabs', async () => {
    const team = () => { const b = REAL.byName('Desmond Bane'); return { sport: 'nba', sportLabel: 'NBA', name: 'Orlando Magic', team: 'Orlando Magic', record: '15-10', photo: '', crest: '', next: b.next, lines: [{ k: 'tot', line: 221.5, book: 'DraftKings', kind: 'standard', pOver: .5 }],
      stats: [{ k: 'pf', l: 'Points for', n: 30 }, { k: 'pa', l: 'Points against', n: 30 }, { k: 'tot', l: 'Total points', n: 30 }, { k: 'mar', l: 'Margin', n: 30 }], seasonStart: b.seasonStart, at: b.at, roster: [{ name: 'Desmond Bane', num: '3', pos: 'G' }],
      games: b.games.map(g => { const [x, y] = String(g.score).split('-').map(Number), pf = g.res === 'W' ? Math.max(x, y) : Math.min(x, y), pa = x + y - pf; return { ...g, min: null, v: { pf, pa, tot: x + y, mar: pf - pa } } }) } };
    const p = await B.page(1440, 'lab?team=Orlando%20Magic&sport=nba', { wait: 400, before: ctx => ctx.route(/\/api\/lab\/team\?/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(team()) })) });
    await ready(p); await p.waitForTimeout(250);
    assert.strictEqual(await txt(p, 'h1'), 'Orlando Magic'); assert.strictEqual(await p.$('[data-lr="savep"]'), null);
    assert.strictEqual(await p.$eval('.lr-st[aria-selected="true"]', b => b.dataset.k), 'tot');
    await p.evaluate(() => { const m = document.querySelector('#lrMore'); if (m && !m.open) m.querySelector('summary').click() }); await p.waitForTimeout(150);   // F1: the tabs sit in "More analysis"
    assert.ok((await p.$$eval('.lr-tab', bs => bs.map(b => b.textContent))).includes('Roster'));
    await p.click('.lr-tab[data-mt="roster"]'); assert.ok(await p.$('#s-roster .rp'));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  // F1 (QA P2): on a phone inside the site, Filters is the site's own bottom sheet (.fl-sheet, page scroll locked) with
  // Reset and Apply; Escape discards, Apply filters the frame, focus goes back to the Filters button
  await t('390 inside the site: Filters open the site’s bottom sheet; Escape discards, Reset only resets the fields, Apply filters the page', async () => {
    const p = await B.page(390, '#/lab', { wait: 2500 });
    await p.evaluate(() => flLab.open({ kind: 'player', sport: 'nba', name: 'Desmond Bane', stat: 'reb' }));
    const f = await (await p.waitForSelector('#labFrame')).contentFrame(); await f.waitForSelector('#lrChartBox .flc-c', { timeout: 15000 }); await p.waitForTimeout(600);
    await f.click('.lr-filt-b'); await p.waitForSelector('#labFs.fl-sheet');
    const st = await p.evaluate(() => { const s = document.getElementById('labFs'); return { role: s.getAttribute('role'), modal: s.getAttribute('aria-modal'), h: s.querySelector('#labFsH').textContent,
      locked: document.documentElement.classList.contains('fl-locked'), scrim: !!document.querySelector('.fl-scrim'), focus: document.activeElement?.name,
      tall: [...s.querySelectorAll('select,input,button')].every(c => c.getBoundingClientRect().height >= 44), names: [...s.querySelectorAll('[name]')].map(c => c.name) } });
    assert.deepStrictEqual([st.role, st.modal, st.h, st.locked, st.scrim, st.focus, st.tall], ['dialog', 'true', 'Filters', true, true, 'season', true]);
    for (const n of ['season', 'venue', 'opp', 'minMin', 'maxMin', 'rest', 'res']) assert.ok(st.names.includes(n), 'the sheet lacks ' + n);
    assert.strictEqual(await f.$eval('.lr-filt-b', b => b.getAttribute('aria-expanded')), 'true');
    assert.strictEqual(await f.$('#lrSheet.is-open'), null, 'not the frame’s own sheet');
    await p.selectOption('#labFs [name="venue"]', 'home'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    assert.strictEqual(await p.$('#labFs'), null); assert.ok(!(await p.evaluate(() => document.documentElement.classList.contains('fl-locked'))), 'scroll unlocked');
    assert.deepStrictEqual(await f.evaluate(() => [S.venue, document.activeElement.classList.contains('lr-filt-b')]), ['all', true]);
    await f.click('.lr-filt-b'); await p.waitForSelector('#labFs'); await p.selectOption('#labFs [name="venue"]', 'home'); await p.click('#labFs [type="submit"]'); await p.waitForTimeout(400);
    assert.strictEqual(await f.evaluate(() => S.venue), 'home'); assert.match(await f.$eval('#lrCap', e => e.textContent), /Home only/);
    await f.click('.lr-filt-b'); await p.waitForSelector('#labFs'); assert.strictEqual(await p.$eval('#labFs [name="venue"]', s => s.value), 'home');
    await p.click('#labFs [data-labfs="reset"]'); assert.strictEqual(await p.$eval('#labFs [name="venue"]', s => s.value), 'all'); assert.strictEqual(await f.evaluate(() => S.venue), 'home', 'Reset waits for Apply');
    await p.click('#labFs [type="submit"]'); await p.waitForTimeout(300); assert.strictEqual(await f.evaluate(() => S.venue), 'all');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  // premium v3 (W3, brief 7.1): a player opens as a focused research view. The Lab's overview steps aside, the page starts
  // at the research, and Save (to a board) moved into the frame's own header beside Watch and Share; the Lab's
  // Overview tab (on phones the header's Back) is the way out, so the bar above the frame no longer carries buttons.
  await t('inside the site: a focused view with one heading (the frame’s), Save in the frame header, Back returns to the overview, the frame sizes to its content', async () => {
    const p = await B.page(1440, '#/', { wait: 2500 });
    await p.evaluate(() => flLab.open({ kind: 'player', sport: 'nba', name: 'Desmond Bane', stat: 'reb' }));
    const f = await (await p.waitForSelector('#labFrame')).contentFrame(); await f.waitForSelector('#lrChartBox .flc-c', { timeout: 15000 }); await p.waitForTimeout(800);
    assert.ok(await p.$eval('#labWsT', h => h.classList.contains('sr-only')), 'the workspace heading still shows');
    assert.strictEqual(await p.$eval('#labWsK', e => e.hidden), true);
    assert.ok(await p.$eval('#pg-lab', e => e.classList.contains('lab-focus')), 'the Lab is in its focused view');
    for (const sel of ['#labHub', '.lab-hero', '#labStart', '#labBoards']) { const el = await p.$(sel); if (el) assert.strictEqual(await el.isVisible(), false, `${sel} is out of the way`) }
    const top = await p.$eval('#labFrame', e => e.getBoundingClientRect().top + scrollY); assert.ok(top < 200, `the research starts near the top of the page (${top})`);
    assert.strictEqual(await p.$('[data-lab="closews"]'), null);
    await f.click('[data-lr="board"]'); await p.waitForSelector('#labSaveN', { timeout: 3000 }); assert.ok(await p.$eval('#labSave', e => !e.hidden), 'Save opens the board form');
    await p.click('[data-lab="cancelsave"]');
    assert.strictEqual(await f.$eval('h1', h => h.textContent), 'Desmond Bane'); assert.strictEqual(await f.$eval('.top', e => getComputedStyle(e).display), 'none');
    const fh = await p.$eval('#labFrame', e => e.getBoundingClientRect().height), inner = await f.evaluate(() => document.querySelector('.wrap').getBoundingClientRect().height);
    assert.ok(Math.abs(fh - inner) < 30, `frame ${fh} vs content ${inner}`);
    // the focused view folds the Lab's own tabs away (R1, v3): Back in the player header returns to the overview
    assert.strictEqual(await p.$eval('#labNav', e => e.offsetHeight), 0, 'the Lab sub-nav folds away in the focused view');
    await f.click('[data-lr="back"]'); await p.waitForTimeout(400);
    assert.strictEqual(await p.$eval('#pg-lab', e => e.classList.contains('lab-focus')), false, 'Overview closes the research'); assert.ok(await p.$eval('#labHub', e => e.offsetHeight > 0));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  // Round v4 (Erez's prototype player workspace): the Floodlight grade beside the chart, the deep cards under it, all from
  // the real games; DNP never counted; a whole-number line leaves pushes out and says so; no line history without moves
  await t('Round v4 workspace: grade, sensitivity, distribution, breakdown and matchup splits follow the real games and the line', async () => {
    const p = await open(1440);
    const fac = () => p.$$eval('#lrSide .lr-gbody .lr-fac', fs => fs.map(f => [f.querySelector('span').textContent, f.querySelector('b').textContent]));
    const f0 = await fac(), want = over(BANE_REB, 3.5), want5 = over(BANE_REB.slice(0, 5), 3.5);
    assert.deepStrictEqual(f0.map(x => x[0]), ['L10 sample', `${REAL.byName('Desmond Bane').games.length} games`, 'Last 5']);
    assert.strictEqual(f0[0][1], want * 10 + '%'); assert.strictEqual(f0[2][1], want5 * 20 + '%');
    assert.match(await p.$eval('#lrSide .fl-dial', e => e.textContent), /\d+/, 'the dial shows a score');
    // sensitivity: five lines a point apart with the current one marked; a press sets the line and the grade follows
    const rows = await p.$$eval('#lrDeep .lr-sens-r', rs => rs.map(r => [r.dataset.line, r.getAttribute('aria-pressed'), r.querySelector('b').textContent]));
    assert.deepStrictEqual(rows.map(r => r[0]), ['1.5', '2.5', '3.5', '4.5', '5.5']); assert.strictEqual(rows[2][1], 'true');
    rows.forEach(r => assert.strictEqual(r[2], over(BANE_REB, +r[0]) * 10 + '%', 'row ' + r[0]));
    await p.click('#lrDeep .lr-sens-r[data-line="4.5"]'); await p.waitForTimeout(250);
    assert.strictEqual(await p.$eval('#line', i => i.value), '4.5'); assert.match(await txt(p, '#lrSide .lr-grade .lr-as'), /^Historical fit · Over 4\.5/);
    assert.strictEqual((await fac())[0][1], over(BANE_REB, 4.5) * 10 + '%', 'the grade recalculates live');
    // distribution and breakdown count the same 10 games
    const bins = await p.$eval('#lrDeep .lr-hist', e => e.getAttribute('aria-label'));
    assert.strictEqual([...bins.slice(bins.indexOf(':') + 1).matchAll(/: (\d+)/g)].reduce((a, m) => a + +m[1], 0), 10, bins);
    const brk = await side(p); assert.strictEqual(brk['Hits'], `${over(BANE_REB, 4.5)} / 10`); assert.strictEqual(brk['Low / high'], `${Math.min(...BANE_REB)} / ${Math.max(...BANE_REB)}`);
    // a whole-number line: games on it are pushes, left out of every count and named in the legend
    await p.fill('#line', '3'); await p.press('#line', 'Enter'); await p.waitForTimeout(250);
    const on3 = BANE_REB.filter(v => v === 3).length; assert.ok(on3 > 0);
    assert.match(await txt(p, '#lrLeg .lr-leg-t'), new RegExp(`${over(BANE_REB, 3)} of ${10 - on3} over 3.*${on3} push`));
    // matchup splits: Home and Away over every game with the stat; no line history without real line moves
    const all = REAL.byName('Desmond Bane').games, avg = gs => (Math.round(gs.reduce((a, g) => a + g.v.reb, 0) / gs.length * 10) / 10).toFixed(1);
    const tiles = await p.$$eval('#lrDuo .lr-tile4', ts => Object.fromEntries(ts.map(x => [x.querySelector('small').textContent, x.querySelector('b').textContent])));
    assert.strictEqual(tiles['Home'], avg(all.filter(g => g.home === true))); assert.strictEqual(tiles['Away'], avg(all.filter(g => g.home === false)));
    assert.strictEqual(await p.$('#lrDuo .lr-lh'), null, 'no line history is drawn from nothing');
    assert.doesNotMatch(await p.evaluate(() => document.body.innerText), /Simulated|DEMO|chance of hitting|probability/i);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('Round v4 workspace: a missed game is drawn but never counted in the windows, the grade or the rolling average', async () => {
    const p = await open(1440, 'lab?player=DNP%20Stand-in&sport=nba&stat=reb');
    const l10 = await hitTab(p, 'l10'), f = await p.$$eval('#lrSide .lr-gbody .lr-fac b', bs => bs.map(b => b.textContent));
    assert.strictEqual(f[0], l10.p, 'the grade’s window factor is the L10 rate of played games');
    assert.match(l10.m, /\/10 /, 'ten played games');
    assert.ok(await p.$('#lrSide .lr-roll svg'));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await B.close();
  console.log(`\n${n} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
