// Browser tests for the Lab's Splits section (labsplits.js in lab.html, Dec 11 redesign; since the Dec 12 player page
// redesign it is the "Matchup and splits" tab, its filters in the chart's toolbar #lrFilt): one name for it (the tab), the
// context line, the compact toolbar with More filters, removable chips and Reset, the dot plots on one scale with the
// reference line, the opponent table's sort and View all, and that a filter, the line and the window keep every part
// of the page counting the same games. 1440, 1024 and 390 wide, no sideways scroll, no text under 12 px.
// Run: node tests/ui_lab_splits.test.js [--shots DIR]
const path = require('path'), fs = require('fs'), net = require('net'), { spawn } = require('child_process'), assert = require('assert');
let chromium;
try { ({ chromium } = require('playwright')) } catch { console.log('skipped: Playwright is not installed'); process.exit(0) }
const { player } = require('./fixtures/lab_splits_player');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ROOT = path.join(__dirname, '..');
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
let n = 0, failed = 0;
async function t(name, fn) { try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', e.message.split('\n').slice(0, 8).join('\n   ')) } }

(async () => {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`;
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base); if (r.ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const browser = await chromium.launch();
  const open = async (w, h = 1000) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1 });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await ctx.route(/\/api\/lab\/session/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"token":"t"}' }));
    await ctx.route(/\/api\/lab\/player\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(player()) }));
    await ctx.route(/\/api\/lab\/(board|img)/, r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
    await ctx.addInitScript(() => localStorage.setItem('lab.more', 'true'));
    await ctx.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'));   // the fixture's day: its next game (Dec 11, 17:00Z) is still ahead (F1: a game over 4 h past is not "Next")   // F1: the splits sit in "More analysis", kept open here
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(base + 'lab?player=Anthony%20Edwards&sport=nba'); await p.waitForSelector('#s-splits .lsp', { timeout: 15000 }); await p.waitForTimeout(300);
    return p;
  };
  const txt = (p, s) => p.$eval(s, e => e.textContent.replace(/\s+/g, ' ').trim());
  const shot = async (p, name) => { if (!SHOTS) return; const b = await p.$eval('#s-splits', e => { const r = e.getBoundingClientRect(); return r.top + scrollY });
    const end = await p.$eval('#s-splits .lsp', e => { const r = e.getBoundingClientRect(); return r.bottom + scrollY }); const w = p.viewportSize().width;
    await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true, clip: { x: 0, y: b - 12, width: w, height: end - b + 24 } }) };

  await t('one name for the splits (the "Matchup and splits" tab, no second heading in its panel), a context line with stat, line, seasons and sample, no cards or progress bars', async () => {
    const p = await open(1440);
    // the panel is named once, by its tab: no separate "Splits" heading repeats it
    assert.deepStrictEqual(await p.$$eval('#lrTabs [data-mt="splits"]', ts => ts.map(t => [t.textContent.trim(), t.getAttribute('role'), t.getAttribute('aria-selected')])), [['Matchup and splits', 'tab', 'true']]);
    assert.strictEqual(await p.$$eval('#view *', es => es.filter(e => e.children.length === 0 && /^(Matchup and splits|Splits)$/.test(e.textContent.trim())).length), 1, 'the splits are named once');
    assert.match(await txt(p, '.lsp-ctx'), /^Points · Over 25\.5 · 2 seasons combined \(2025-26, 2026-27\) · 70 games$/);
    assert.match(await txt(p, '.lsp-warn'), /mix 2 seasons/);
    assert.strictEqual(await p.$$eval('#s-splits ~ .grid3, .lsp .card, .lsp .track, .split', x => x.length), 0);
    for (const g of ['Venue', 'Result', 'Workload', 'Schedule', 'Competition']) assert.ok(await p.$(`.lsp-gh th:text-is("${g}")`), g);
    assert.strictEqual(await txt(p, '.lsp-sit thead .lsp-n'), 'Over hit rate');
    await shot(p, 'lab-splits-1440'); assert.deepStrictEqual(p.errors, []);
  });

  await t('dot plots: one scale, the reference line at the whole sample’s rate on every row, gold only on the selected row', async () => {
    const p = await open(1440);
    const d = await p.$$eval('.lsp-sit tbody .lsp-r:not(.is-off)', rs => rs.map(r => ({ ref: r.querySelector('.lsp-ref')?.getBoundingClientRect().x, pl: r.querySelector('.lsp-pl').getBoundingClientRect(), dot: r.querySelector('.lsp-dot')?.style.left, pct: r.querySelector('.lsp-pct').textContent, sel: r.classList.contains('is-sel') })));
    assert.strictEqual(new Set(d.map(x => Math.round(x.ref))).size, 1, 'the reference line is at one x');
    assert.strictEqual(new Set(d.map(x => Math.round(x.pl.x) + '|' + Math.round(x.pl.width))).size, 1, 'every plot shares the scale');
    for (const x of d) if (x.dot) assert.strictEqual(Math.round(parseFloat(x.dot)), parseInt(x.pct), 'the dot sits at its rate');
    assert.strictEqual(await txt(p, '.lsp-refl'), 'All ' + (await txt(p, '.lsp-allr .lsp-pct')));
    assert.strictEqual(d.filter(x => x.sel).length, 1, 'the next game’s rest is the selected row');
    assert.match(await txt(p, '.lsp-r.is-sel'), /Next game/);
    // selecting another row moves the gold
    await p.click('[data-lspsel="venue:home"]'); assert.strictEqual(await p.$$eval('.lsp-r.is-sel', x => x.length), 1); assert.match(await txt(p, '.lsp-r.is-sel'), /^Home/);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset.lspsel), 'venue:home');
    // under 5 decided games: a count, "Small sample", no rate and no dot
    const few = await p.$$eval('.lsp-r', rs => rs.filter(r => /Small sample/.test(r.textContent)).map(r => ({ dot: !!r.querySelector('.lsp-dot'), pct: r.querySelector('.lsp-pct')?.textContent, hits: r.querySelector('.lsp-hits')?.textContent })));
    assert.ok(few.length); for (const f of few) if (+f.hits.split('/')[1] < 5) assert.ok(!f.dot && f.pct === '–');
  });

  await t('toolbar: More filters is a disclosure; a filter is named in the chart caption and leaves it when turned off, Reset brings the defaults back', async () => {
    const p = await open(1440);
    // Round v4: the filters sit behind the tools row's Filters button on every width (a popover on wide screens)
    await p.click('.lr-filt-b'); await p.waitForSelector('#lrSheet.is-open');
    assert.strictEqual(await p.getAttribute('[data-lsp="more"]', 'aria-expanded'), 'false'); assert.ok(await p.isHidden('#lspMore'));
    await p.click('[data-lsp="more"]'); assert.ok(await p.isVisible('#lspMore')); assert.strictEqual(await p.getAttribute('[data-lsp="more"]', 'aria-expanded'), 'true');
    for (const f of ['minMin', 'maxMin', 'rest', 'res']) assert.ok(await p.isVisible(`#lspMore [data-f="${f}"]`), f);
    await p.selectOption('#lspMore [data-f="rest"]', 'b2b'); await p.waitForTimeout(100);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset.f), 'rest', 'focus stays on the filter');
    assert.ok(await p.isVisible('#lspMore'), 'the panel stays open');
    // the active filters are named in the chart caption beside the toolbar (the redesign hides the chip row there)
    assert.match(await txt(p, '#lrCap'), /Back-to-back/); assert.match(await txt(p, '[data-lsp="more"]'), /More filters 1/);
    await p.selectOption('[data-f="venue"]', 'home'); await p.waitForTimeout(100);
    assert.match(await txt(p, '.lsp-r:has([data-lspsel="venue:away"])'), /Left out by the Home only filter/);
    const games = +(await txt(p, '.lsp-ctx')).match(/(\d+) games?/)[1]; assert.ok(games < 70);
    // the sample and the splits count the same games: with the time range at All (the Game log's "Show all", its own
    // section under the charts since the Dec 12 redesign), the log, the chart caption and the splits' All games row all
    // count the filtered games; the caption names the sample in words (fix round F1)
    const all = await txt(p, '.lsp-allr .lsp-hits');
    if (await p.$('#lrLog [data-r="all"]')) { await p.click('#lrLog [data-r="all"]'); await p.waitForTimeout(100) }   // offered only when the sample holds fewer
    const logN = +(await txt(p, '.lr-log-n')).match(/^(\d+) games?/)[1];
    assert.strictEqual(logN, +all.split('/')[1], `the log counts ${logN} games, the splits ${all}`);
    assert.match(await txt(p, '#lrCap'), new RegExp(`^All ${logN} games? · all opponents`));
    await p.click('#lrTabs [data-mt="splits"]'); await p.waitForSelector('#s-splits .lsp'); await p.waitForTimeout(100);
    assert.strictEqual(await txt(p, '.lsp-allr .lsp-hits'), all, 'the splits are unchanged by the tab switch');
    assert.match(await txt(p, '#lrCap'), /Home only/);
    await p.selectOption('[data-f="venue"]', 'all'); await p.waitForTimeout(100); assert.ok(!/Home only/.test(await txt(p, '#lrCap')), 'the filter is off');
    assert.match(await txt(p, '#lrCap'), /Back-to-back/, 'the other filter stays');
    assert.ok(await p.$('[data-lsp="reset"]')); await p.click('[data-lsp="reset"]'); await p.waitForTimeout(100);
    assert.ok(!(await p.$('[data-lsp="reset"]')), 'no Reset once everything is back to default');
    assert.match(await txt(p, '.lsp-ctx'), /70 games/);
    await p.click('[data-lspseason]'); await p.waitForTimeout(100); assert.match(await txt(p, '.lsp-ctx'), /Season 2026-27/); assert.ok(!(await p.$('.lsp-warn')));
    assert.deepStrictEqual(p.errors, []);
  });

  await t('a line change and the side recount every split; the column names the side', async () => {
    const p = await open(1440);
    const before = await txt(p, '.lsp-allr .lsp-hits');
    await p.click('[data-step="1"]'); await p.waitForTimeout(100);
    assert.match(await txt(p, '.lsp-ctx'), /Over 26/); assert.notStrictEqual(await txt(p, '.lsp-allr .lsp-hits'), before);
    await p.click('[data-side="under"]'); await p.waitForTimeout(100);
    assert.strictEqual(await txt(p, '.lsp-sit thead .lsp-n'), 'Under hit rate'); assert.match(await txt(p, '.lsp-ot thead'), /Under hit rate/);
  });

  await t('opponents: tonight’s opponent first, gold only once an opponent is picked, a visible sort state, six rows until View all', async () => {
    const p = await open(1440);
    // fix round F1: the Opponent control is a real filter that starts at All opponents, so nothing is selected (no gold)
    // until one is picked; tonight's opponent still leads the table, with its Next tag
    assert.match(await txt(p, '.lsp-ot tbody tr:first-child'), /Boston Celtics ?Next/); assert.strictEqual(await p.$('.lsp-ot tbody tr.is-sel'), null);
    assert.strictEqual(await p.$$eval('.lsp-ot tbody tr', x => x.length), 6);
    assert.strictEqual(await p.getAttribute('.lsp-ot th:has([data-lspsort="n"])', 'aria-sort'), 'descending');
    await p.click('[data-lspsort="rate"]'); assert.strictEqual(await p.getAttribute('.lsp-ot th:has([data-lspsort="rate"])', 'aria-sort'), 'descending');
    assert.match(await txt(p, '.lsp-oh'), /sorted by hit rate/);
    const rates = await p.$$eval('.lsp-ot tbody tr:not(:first-child) .lsp-orate b', bs => bs.map(b => b.textContent === '–' ? -1 : parseInt(b.textContent)));
    assert.deepStrictEqual(rates, rates.slice().sort((a, b) => b - a));
    await p.click('[data-lspsort="rate"]'); assert.strictEqual(await p.getAttribute('.lsp-ot th:has([data-lspsort="rate"])', 'aria-sort'), 'ascending');
    await p.click('[data-lsp="allopp"]'); assert.strictEqual(await p.$$eval('.lsp-ot tbody tr', x => x.length), 12); assert.strictEqual(await p.getAttribute('[data-lsp="allopp"]', 'aria-expanded'), 'true');
    // a row picks that opponent for the whole page (the H2H tile follows)
    await p.click('[data-lspopp="Utah Jazz"]'); await p.waitForTimeout(100);
    assert.match(await txt(p, '.lsp-ot tbody tr.is-sel'), /Utah Jazz/); assert.match(await txt(p, '[data-r="h2h"]'), /UTAH|Utah/);
  });

  for (const [w, h] of [[1440, 900], [1024, 800], [390, 844]]) await t(`${w} wide: no sideways scroll, no clipped labels, no text under 12 px`, async () => {
    const p = await open(w, h);
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    const bad = await p.$$eval('.lsp *', es => es.filter(e => { if (!e.childNodes.length || ![...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect();
      if (s.display === 'none' || s.visibility === 'hidden' || r.width <= 1) return false; return parseFloat(s.fontSize) < 12 || e.scrollWidth > e.clientWidth + 1 && s.overflow !== 'visible' }).map(e => e.className + ':' + e.textContent.slice(0, 20)));
    assert.deepStrictEqual(bad, []);
    // team names break only between words
    assert.ok(await p.$$eval('.lsp-onm', es => es.every(e => { const s = getComputedStyle(e); return s.overflowWrap !== 'anywhere' && s.wordBreak !== 'break-all' })));
    // phones keep the filters in a sheet behind the chart's Filters button
    if (w === 390) { await p.click('.lr-filt-b'); await p.waitForSelector('#lrSheet.is-open'); await p.click('[data-lsp="more"]'); assert.ok(await p.isVisible('#lspMore')); assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0) }
    await shot(p, `lab-splits-${w}`);
    assert.deepStrictEqual(p.errors, []);
  });

  await browser.close(); srv.kill();
  console.log(`\n${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})();
