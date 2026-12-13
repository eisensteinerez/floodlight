// Browser tests for the Lab's Trend Finder, Streaks and Matchups (labtrends.js) and the splits module (splits.js).
// Run: node tests/ui_lab_trends.test.js [--shots DIR]   (needs Playwright with Chromium, like tests/ui_lab.test.js)
// Starts its own server with stand-in feeds (tests/ui_stub.js) and a stand-in research pool (tests/fixtures/lab_pool.js).
const path = require('path'), fs = require('fs'), net = require('net'), { spawn } = require('child_process'), assert = require('assert');
let chromium;
try { ({ chromium } = require('playwright')) } catch { try { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))) } catch { console.log('skipped: Playwright is not installed'); process.exit(0) } }
const { stub } = require('./ui_stub'), { pool } = require('./fixtures/lab_pool');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const ROOT = path.join(__dirname, '..');
let n = 0, failed = 0;
async function t(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', e.message.split('\n').slice(0, 6).join('\n   ')) } }

(async () => {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`;
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base); if (r.ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const browser = await chromium.launch();
  const page = async (hash, o = {}) => {
    const w = o.w || 1440, ctx = await browser.newContext({ viewport: { width: w, height: 900 }, hasTouch: w < 600, isMobile: w < 600 }); await stub(ctx);
    let asked = 0;
    await ctx.route(/\/api\/lab\/pool\?/, async r => { asked++; if (o.hang) return; if (o.fail) return r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"A data source didn\'t answer. Try again in a minute."}' });
      const sp = new URL(r.request().url()).searchParams.get('sport');
      const P = pool(Date.now(), { shared: !!o.shared }); if (o.empty?.includes(sp)) { P.sport = sp; P.players = [] } if (o.partial) P.partial = o.partial; if (o.next) P.next = o.next; if (o.stale) P.stale = true; if (o.noOpp) P.players.forEach(p => { p.opp = '' }); if (o.slate) { P.slate = o.slate; P.players.forEach(p => p.lines.forEach(l => { l.open = false; l.slate = true })) }
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(P) }) });
    await ctx.route(/\/api\/(lab\/board|markets)\?/, r => o.boardsHang ? undefined : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rows: [], markets: [], removed: [], at: Math.floor(Date.now() / 1000) }) }));
    await ctx.addInitScript(s => { localStorage.setItem('fl.onboarded', '1'); localStorage.setItem('fl.labTour', '1'); localStorage.removeItem('fl.ltSport'); if (s) localStorage.setItem('fl.labSport', JSON.stringify(s)) }, o.labSport || '');
    // Lab Core's shared header and sport picker (labhub.js flLabUI) are real now; only the sport they pick is fixed here,
    // so the switch note shows whatever the board holds: a chosen NBA with no lines switches to NHL
    if (o.ui) await ctx.addInitScript(() => { let real;
      Object.defineProperty(window, 'flLabUI', { configurable: true, get: () => real, set: v => { real = v; real.calls = [];
        const pick = v.sport.pick; v.sport.pick = a => (real.calls.push(['pick', a]), a && a.single ? { sport: 'nhl', asked: 'nba', switched: true, note: 'No NBA lines yet today, so this shows NHL.' } : pick(a)) } }) });
    // a stand-in market feed: open lines per sport (o.mk.c), each with a line (boardcore isLine counts only those), answering o.mk.delay ms after it is first asked, then 'fl:markets'
    if (o.mk) await ctx.addInitScript(mk => { let real, ready = false; const fake = Object.entries(mk.c).flatMap(([sp, n]) => Array.from({ length: n }, (_, i) => ({ sport: sp, type: 'prop', mid: sp + i, line: 10.5 }))).concat(mk.m || []);
      Object.defineProperty(window, 'flMarkets', { configurable: true, get: () => real, set: v => { real = v; v.open = () => ready ? fake : [];
        v.list = () => new Promise(res => setTimeout(() => { ready = true; res({ markets: fake, removed: [], by: {} }); document.dispatchEvent(new CustomEvent('fl:markets', { detail: { sport: 'all', reason: 'load', added: [], changed: [], removed: [] } })) }, mk.delay || 600)) } }) }, o.mk);
    let seen = []; ctx.on('request', r => { if (/\/api\/lab\/pool\?/.test(r.url())) seen.push(new URL(r.url()).searchParams.get('sport')) });
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.asked = () => asked; p.ctx = ctx; p.seen = () => seen;
    await p.goto(base + hash, { waitUntil: 'domcontentloaded' });
    if (!o.hang && !o.fail) await p.waitForSelector('.lt-page .lt-res:not([aria-busy="true"])', { timeout: 15000 });
    if (!o.hang && !o.fail) await p.waitForTimeout(400);   // the shell moves focus to the new screen's heading 300 ms after it lands: a reader can't act sooner
    return p;
  };
  const shot = async (p, name, full) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: !!full }) };
  const count = p => p.$eval('#ltRc', h => h.textContent.trim());

  await t('Trend Finder: the sentence finds players over their open line, ranked, and every row says n', async () => {
    const p = await page('#/lab/trends');
    assert.strictEqual(await p.$eval('#ltH', h => h.textContent), 'Trend Finder');
    assert.strictEqual(await count(p), '4 players match');
    const rows = await p.$$eval('.lt-row', rs => rs.map(r => [r.querySelector('.lt-who b').textContent, r.querySelector('.lt-hit b').textContent, r.querySelector('.lt-chart small').textContent]));
    assert.deepStrictEqual(rows[0], ['Anthony Edwards', '100%', 'n = 10']);
    assert.ok(rows.every(r => /^n = \d+|^Only \d+ games? match/.test(r[2])));
    // each mini chart is an image with the values in words
    assert.match(await p.getAttribute('.lt-row .kit-spark', 'aria-label'), /^Last 10 games: over 25\.5 in 10 of 10\. Oldest first: /);
    await shot(p, 'lab-trends-1440-after', true);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Trend Finder: changing a blank answers at once and the address holds the whole query', async () => {
    const p = await page('#/lab/trends');
    await p.click('[data-tc="need"][data-v="6"]'); await p.waitForTimeout(100);
    const loose = await count(p);
    assert.notStrictEqual(loose, '4 players match');
    await p.click('[data-tc="venue"][data-v="home"]'); await p.waitForTimeout(100);
    assert.match(decodeURIComponent(await p.evaluate(() => location.hash)), /^#\/lab\/trends\?sport=nba&stat=pts&side=over&need=6&of=10&venue=home$/);
    const want = await count(p), url = await p.evaluate(() => location.href);
    // the same address in a fresh page shows the same result
    const q = await page(url.slice(url.indexOf('#')));
    assert.strictEqual(await count(q), want);
    assert.strictEqual(await q.getAttribute('[data-tc="venue"][aria-checked="true"]', 'data-v'), 'home');
    assert.strictEqual(p.asked(), 1, 'one read of the pool, then every filter is local');
  });

  await t('Trend Finder: filters are pill chips with a count, edge first by default with a chip and n on every row, four sorts, and a why line', async () => {
    const p = await page('#/lab/trends');
    const groups = await p.$$eval('.lt-fbar [role="radiogroup"]', g => g.map(x => document.getElementById(x.getAttribute('aria-labelledby')).textContent));
    assert.deepStrictEqual(groups, ['Prop', 'Side', 'Hit rate over', 'Hit at least', 'Where', 'Rest', 'Sample']);
    assert.ok(await p.$$eval('.lt-fbar [role="radio"]', b => b.every(x => x.classList.contains('kit-chip'))), 'the Prop Board\'s chips');
    assert.match(await p.$eval('[data-tc="stat"][aria-checked="true"]', b => b.textContent), /^Points\d+$/, 'each stat chip says how many players have that line');
    assert.strictEqual(await p.$$eval('.lt-fbar [role="radiogroup"]', g => g.filter(x => x.querySelectorAll('[tabindex="0"]').length !== 1).length), 0, 'one tab stop per group');
    // every row: a why line that starts with the trend's own count
    const why = await p.$$eval('.lt-row .lt-say', s => s.map(x => x.textContent));
    assert.ok(why.length && why.every(x => /^(Over|Under) [\d.]+ points in \d+ of last \d+/.test(x)), why.join(' | '));
    assert.ok(why.every(x => !/, \d+ of [1-4] /.test(x)), 'a backing split needs 5+ games');
    // the default order is the model's edge: biggest first, each row's chip with its n, unpriced lines after
    assert.strictEqual(await p.getAttribute('[data-tc="sort"][data-v="edge"]', 'aria-checked'), 'true');
    assert.doesNotMatch(await p.evaluate(() => location.hash), /sort=/, 'the default stays out of the address');
    const chips = await p.$$eval('.lt-row .lt-prop .lt-edge', s => s.map(x => x.textContent.replace(/^Hit rate vs market: /, '')));
    assert.strictEqual(chips.length, await p.$$eval('.lt-row', r => r.length), 'every row has an edge chip');
    assert.ok(chips.every(x => /^(vs market [+−±][\d.]+|No price) · n \d+$/.test(x)), chips.join(' | '));
    const ev = chips.map(x => x.startsWith('No price') ? -Infinity : parseFloat(x.slice(10).replace('−', '-').replace('±', '')));
    for (let i = 1; i < ev.length; i++) assert.ok(ev[i - 1] >= ev[i], chips.join(','));
    assert.ok(ev.some(x => x > -Infinity), 'the fixture has priced lines');
    assert.match(await p.$eval('.lt-row .lt-edge', x => x.dataset.lttip), /shrunk hit rate: \d+ of \d+, weighed with the \d+% that points overs clear .+ minus the market’s \d+% for over [\d.]+\. n = \d+\.$/);
    // sort: Avg vs line puts the biggest margin first and goes in the address; arrow keys move along the sort chips
    await p.click('[data-tc="sort"][data-v="avg"]'); await p.waitForTimeout(100);
    assert.match(await p.evaluate(() => location.hash), /sort=avg/);
    const edges = await p.$$eval('.lt-row .lt-avg small:last-child', s => s.map(x => parseFloat(x.textContent.replace('−', '-'))));
    for (let i = 1; i < edges.length; i++) assert.ok(edges[i - 1] >= edges[i], edges.join(','));
    await p.focus('[data-tc="sort"][data-v="avg"]'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150);
    assert.strictEqual(await p.getAttribute('[data-tc="sort"][data-v="n"]', 'aria-checked'), 'true');
    assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.v), 'n', 'focus follows the choice');
    // "Hit at least" follows the window: last 5 offers 3, 4 and 5 of 5
    await p.click('[data-tc="of"][data-v="5"]'); await p.waitForTimeout(100);
    assert.deepStrictEqual(await p.$$eval('[data-tc="need"]', b => b.map(x => x.textContent)), ['3 of 5', '4 of 5', '5 of 5']);
    // the rarer filters sit under More filters, which counts the ones that are on
    await p.click('.lt-morefil summary'); await p.selectOption('[data-tq="def"]', 'soft'); await p.waitForTimeout(100);
    assert.match(await p.$eval('.lt-morefil summary', s => s.textContent), /More filters\s*1 on/);
    assert.strictEqual(await p.$eval('.lt-morefil', d => d.open), true, 'stays open after the redraw');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Trend Finder: a starter trend fills the builder; an impossible query gets a way out', async () => {
    const p = await page('#/lab/trends');
    const chips = await p.$$eval('[data-ltstart]', bs => bs.map(b => b.textContent));
    assert.ok(chips.length >= 5 && chips.length <= 10, chips.length);
    await p.click('[data-ltstart]:nth-child(2)'); await p.waitForTimeout(100);
    assert.strictEqual(await p.getAttribute('[data-tc="side"][aria-checked="true"]', 'data-v'), 'under');
    await p.click('[data-tc="side"][data-v="over"]'); await p.click('[data-tc="of"][data-v="20"]'); await p.click('[data-tc="need"][data-v="20"]'); await p.waitForTimeout(100);
    if (await count(p) === 'No players match') { await p.click('[data-lt="loosen"]'); await p.waitForTimeout(100); assert.notStrictEqual(await count(p), 'No players match') }
  });

  await t('Splits: a row opens the splits module; tabs follow the arrow keys; under 5 games says so', async () => {
    const p = await page('#/lab/trends');
    await p.click('.lt-row [data-ltexp]'); await p.waitForSelector('.lt-row .sp');
    assert.strictEqual(await p.getAttribute('.lt-row [data-ltexp]', 'aria-expanded'), 'true');
    const tabs = await p.$$eval('.sp [role="tab"]', bs => bs.map(b => b.textContent));
    assert.deepStrictEqual(tabs, ['Recent', 'Home and away', 'vs MEM', 'By rest', 'Teammate']);
    assert.deepStrictEqual(await p.$$eval('.sp-p:not([hidden]) tbody th', t => t.map(x => x.textContent)), ['Last 5', 'Last 10', 'Last 20', 'This season']);
    await p.focus('.sp [role="tab"][aria-selected="true"]'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
    assert.strictEqual(await p.evaluate(() => document.activeElement.textContent), 'vs MEM');
    const vs = await p.$eval('.sp-p:not([hidden])', x => x.textContent);
    assert.ok(/Too few games to rate/.test(vs) || /\d+%/.test(vs));
    // the teammate tab lists Edwards' teammates in the pool
    await p.click('.sp [data-sptab="mate"]');
    await p.selectOption('[data-spmate]', 'Rudy Gobert'); await p.waitForTimeout(100);
    assert.deepStrictEqual(await p.$$eval('.sp-p:not([hidden]) tbody th', t => t.map(x => x.textContent)), ['With Rudy Gobert', 'Without Rudy Gobert']);
    await shot(p, 'lab-trends-splits-1440-after');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Streaks: longest first, the minimum is a radio group, the address keeps it', async () => {
    const p = await page('#/lab/streaks');
    const num = t => +String(t).match(/\d+/)[0];
    const runs = await p.$$eval('.lt-run .kit-streak', bs => bs.map(b => b.textContent));
    assert.ok(runs.every(x => /^(\d+ straight over|Missed \d+ straight)$/.test(x)), runs.join());
    const ns = runs.map(num); assert.ok(ns.length && ns.every((v, i) => !i || v <= ns[i - 1]) && ns.every(v => v >= 4), runs.join());
    await p.click('[data-sk="min"][data-v="8"]'); await p.waitForTimeout(100);
    assert.ok((await p.$$eval('.lt-run .kit-streak', bs => bs.map(b => b.textContent))).every(t => num(t) >= 8));
    assert.match(await p.evaluate(() => location.hash), /min=8/);
    await p.click('[data-sk="side"][data-v="under"]'); await p.waitForTimeout(100);
    assert.ok(/No streaks that long|active streak/.test(await count(p)));
    await shot(p, 'lab-streaks-1440-after', true);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Matchups: a ranked table per position (each defense\'s last 10), rank chips easy to tough, n on every row, soft spots and the props they touch', async () => {
    const p = await page('#/lab/matchups');
    const groups = await p.$$eval('.lt-q [role="radiogroup"]', g => g.map(x => document.getElementById(x.getAttribute('aria-labelledby')).textContent));
    assert.deepStrictEqual(groups, ['Stat allowed', 'Position', 'Games', 'Colour for', 'Sort by', 'Teams']);
    assert.deepStrictEqual(await p.$$eval('[data-mu="grp"]', b => b.map(x => x.textContent)), ['Guards', 'Forwards', 'Centers', 'All positions']);
    assert.strictEqual(await p.getAttribute('[data-mu="win"][aria-checked="true"]', 'data-v'), '10');
    assert.deepStrictEqual(await p.$$eval('.lt-mutab thead th', t => t.map(x => x.textContent)), ['Rank↑', 'Defense', 'Allowed', 'Vs own avg', 'n', 'Props tonight']);
    const ranks = await p.$$eval('.lt-mutab tbody .lt-rk b', b => b.map(x => +x.textContent));
    assert.ok(ranks.length >= 1); for (let i = 1; i < ranks.length; i++) assert.ok(ranks[i] > ranks[i - 1], ranks.join(','));
    const labels = await p.$$eval('.lt-mut', bs => bs.map(b => b.getAttribute('aria-label')));
    assert.ok(labels.every(l => /n = \d+ player games in \d+ games\.$/.test(l)), labels[0]);
    // every rank chip carries a word, not only a colour
    assert.ok((await p.$$eval('.lt-mutab .lt-rk .sr-only', s => s.map(x => x.textContent))).every(x => / of \d+, (easy|middle|tough)$/.test(x)));
    await shot(p, 'lab-matchups-1440-after', true);
    // the season and every team: more rows, ranked against more games
    await p.click('[data-mu="tonight"][data-v="0"]'); await p.click('[data-mu="win"][data-v="season"]'); await p.waitForTimeout(100);
    assert.match(await p.evaluate(() => location.hash), /win=season/); assert.match(await p.evaluate(() => location.hash), /tonight=0/);
    assert.ok(await p.$$eval('.lt-mutab tbody tr', rs => rs.length) > 9);
    await p.click('[data-mu="grp"][data-v="*"]'); await p.waitForTimeout(100);
    assert.match(await p.$eval('.lt-cap', c => c.textContent), /to all positions this season/);
    await p.click('[data-mu="tonight"][data-v="1"]'); await p.waitForTimeout(100);
    await p.click('.lt-sc'); await p.waitForSelector('#ltDet');
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'ltDet');
    assert.ok(await p.$$eval('#ltDet .lt-affb', bs => bs.length) >= 1);
    assert.match(await p.evaluate(() => location.hash), /cell=/);
    // the Prop Board reads the same season ranks as before
    const r = await p.evaluate(() => window.flMatchups.rank('nba', 'pts', 'MEM', 'PG'));
    assert.ok(r && r.rank >= 1 && r.n >= 5 && r.grp === 'G', JSON.stringify(r));
    assert.strictEqual(await p.evaluate(() => window.flMatchups.rank('nba', 'pts', 'ZZZ', null)), null);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Matchups: each defense playing tonight links to the Prop Board, filtered to the players facing it in this stat', async () => {
    const p = await page('#/lab/matchups?sport=nba&stat=pts&tonight=0');
    const rows = await p.$$eval('.lt-mutab tbody tr', rs => rs.map(r => ({ tn: r.classList.contains('is-tonight'), team: r.querySelector('th b').textContent, vs: (r.querySelector('th small')?.textContent || '').split(' ')[1] || '',
      href: r.querySelector('.lt-pbl')?.getAttribute('href') || '', none: r.querySelector('.lt-pbn')?.textContent || '' })));
    assert.ok(rows.some(r => r.tn) && rows.some(r => !r.tn), 'the fixture has teams with and without a game');
    for (const r of rows) {
      if (r.tn) { const q = new URLSearchParams(r.href.split('?')[1]); assert.ok(r.href.startsWith('#/lab/explorer?'), r.href);
        assert.deepStrictEqual([q.get('sport'), q.get('stat'), q.get('team')], ['nba', 'pts', r.vs], `${r.team}: the board shows ${r.vs}, who face it`) }
      else assert.ok(!r.href && r.none === 'No props tonight', r.team + ': ' + r.none);   // no schedule in this pool: nothing made up
    }
    assert.match(await p.$eval('.lt-pbl', a => a.getAttribute('aria-label')), /^Prop Board: \w+ players’ points lines against \w+ tonight$/);
    await p.click('.lt-pbl'); await p.waitForTimeout(600);
    assert.match(await p.evaluate(() => location.hash), /^#\/lab\/explorer\?sport=nba&stat=pts&team=\w+$/);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Matchups: tonight\'s games come from the market feed too, so a pool without opponents still links each team playing', async () => {
    const m = [['MIN', 'MEM'], ['MEM', 'MIN'], ['BOS', 'LAL'], ['LAL', 'BOS']].map(([team, opp], i) => ({ sport: 'nba', type: 'prop', mid: 'g' + i, team, opp }));
    const p = await page('#/lab/matchups?sport=nba&stat=pts&tonight=0', { noOpp: true, mk: { c: { nba: 8 }, m, delay: 50 } });
    await p.waitForTimeout(300);
    const rows = await p.$$eval('.lt-mutab tbody tr', rs => Object.fromEntries(rs.map(r => [r.querySelector('th b').textContent, r.querySelector('.lt-pbl')?.getAttribute('href') || r.querySelector('.lt-pbn')?.textContent || ''])));
    assert.match(rows.MEM || '', /team=MIN$/, JSON.stringify(rows)); assert.match(rows.LAL || '', /team=BOS$/, JSON.stringify(rows));
    assert.ok(Object.entries(rows).filter(([t]) => !['MEM', 'MIN', 'BOS', 'LAL'].includes(t)).every(([, v]) => v === 'No props tonight'), 'teams without a game say so');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Matchups: heat colours Allowed and Vs own avg for the chosen side, and the sort is named, marked and kept in the address', async () => {
    const p = await page('#/lab/matchups?sport=nba&stat=pts&tonight=0');
    const read = () => p.$$eval('.lt-mutab tbody tr', rs => rs.map(r => { const st = r.querySelector('td.lt-mh .lt-mhv').getAttribute('style') || '';
      return { team: r.querySelector('th b').textContent, rank: +r.querySelector('.lt-rk b').textContent, n: parseInt(r.querySelector('.lt-mun').textContent), d: parseFloat(r.querySelectorAll('td.lt-mh')[1].textContent.replace('−', '-').replace('±', '')), heat: /--k-hit/.test(st) ? 'g' : /--k-miss/.test(st) ? 'r' : '' } }));
    let rows = await read();
    assert.ok(rows.every(r => r.heat !== 'g' || r.d > 0) && rows.every(r => r.heat !== 'r' || r.d < 0) && rows.some(r => r.heat === 'g') && rows.some(r => r.heat === 'r'), JSON.stringify(rows));
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].rank <= rows[i].rank, 'best for overs first');
    assert.strictEqual(await p.$eval('.lt-mutab thead th[aria-sort]', th => th.textContent.trim() + ' ' + th.getAttribute('aria-sort')), 'Rank↑ ascending');
    assert.match(await p.$eval('.lt-mutab caption', c => c.textContent), /Sorted best for overs first \(allows the most\); green helps an over, red hurts it\./);
    // unders: the colours flip, the order flips, and the address keeps it
    await p.click('[data-mu="side"][data-v="under"]'); await p.waitForTimeout(150);
    assert.match(await p.evaluate(() => location.hash), /side=under/);
    rows = await read();
    assert.ok(rows.every(r => r.heat !== 'g' || r.d < 0) && rows.every(r => r.heat !== 'r' || r.d > 0), JSON.stringify(rows));
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].rank >= rows[i].rank, 'best for unders first');
    // most games first
    await p.click('[data-mu="sort"][data-v="n"]'); await p.waitForTimeout(150);
    assert.match(await p.evaluate(() => location.hash), /sort=n/);
    rows = await read(); for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].n >= rows[i].n, rows.map(r => r.n).join(','));
    assert.strictEqual(await p.$eval('.lt-mutab thead th[aria-sort]', th => th.getAttribute('aria-sort')), 'descending');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Matchups: never an empty table; with too few games it says so plainly and offers a way out', async () => {
    const p = await page('#/lab/matchups?sport=nba&stat=pts&pos=C');
    await p.evaluate(() => { const m = window.flPool.get('nba'); m.players.forEach(x => { if (x.grp === 'C') x.all = x.all.slice(0, 3) }) });
    await p.click('[data-mu="stat"][data-v="reb"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$('.lt-mutab'), null, 'no table without ranks');
    assert.match(await p.$eval('.lt-none', x => x.textContent), /Not enough games to rank defenses against centers in rebounds/);
    assert.ok(await p.$('.lt-none button'));
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Splits page: one player, every split in one table with n, plus the game-log chart; the address holds the choice', async () => {
    const p = await page('#/lab/splits?sport=nba&player=Anthony%20Edwards&stat=pts');
    assert.strictEqual(await p.$eval('#ltSlH', h => h.textContent), 'Anthony Edwards');
    assert.deepStrictEqual(await p.$$eval('.sp-all .sp-gh th', t => t.map(x => x.textContent)), ['Recent', 'Home and away', 'vs MEM', 'By rest']);
    const rows = await p.$$eval('.sp-all .sp-r', rs => rs.map(r => r.textContent.replace(/\s+/g, ' ').trim()));
    assert.ok(rows.some(r => /^Last 10 ?10 /.test(r)), rows.join(' | '));
    assert.ok(await p.$('.lt-slc .kit-gl-svg'), 'the game-log chart is drawn');
    assert.match(await p.getAttribute('.lt-slc .kit-gl-svg', 'aria-label'), /against a line of 25\.5/);
    await shot(p, 'lab-splits-1440-after', true);
    await p.fill('[data-slq="line"]', '30.5'); await p.press('[data-slq="line"]', 'Enter'); await p.dispatchEvent('[data-slq="line"]', 'change'); await p.waitForTimeout(150);
    assert.match(await p.evaluate(() => location.hash), /line=30\.5/);
    await p.click('[data-sl="side"][data-v="under"]'); await p.waitForTimeout(100);
    assert.match(await p.evaluate(() => location.hash), /side=under/);
    assert.match(await p.$eval('.sp-all thead', h => h.textContent), /Under 30\.5/);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('No lines yet: the last slate is shown, labelled with its date, and every page still works', async () => {
    for (const h of ['#/lab/trends', '#/lab/streaks', '#/lab/matchups', '#/lab/splits']) {
      const p = await page(h, { slate: '2026-12-08' });
      const note = await p.$eval('.lt-slate', n => n.textContent);
      assert.match(note, /No lines are posted yet today\. Showing the last slate, Tue, Dec 8/);
      if (h.endsWith('trends')) { assert.match(await count(p), /players? match/); assert.match(await p.$eval('.lt-row .lt-prop small', s => s.textContent), /Line, Tue, Dec 8/) }
      if (h.endsWith('streaks')) assert.match(await count(p), /active streak/);
      if (h.endsWith('matchups')) assert.match(await p.$eval('#ltSoftH', s => s.textContent), /Easiest matchups on Tue, Dec 8/);
      if (h === '#/lab/trends') await shot(p, 'lab-trends-slate-1440-after', false);
      assert.deepStrictEqual(p.errors, []);
    }
  });

  await t('Streak badges and heatmap tooltips: words for each run, and n behind every cell on hover and focus', async () => {
    let p = await page('#/lab/streaks');
    const b = await p.$$eval('.lt-run', rs => rs.map(r => [r.className, r.querySelector('.kit-streak').className + ' ' + r.querySelector('.kit-streak').textContent]));
    assert.ok(b.every(([c, t]) => c.includes('is-over') ? /is-hit \d+ straight over$/.test(t) : /is-miss Missed \d+ straight$/.test(t)), JSON.stringify(b));
    p = await page('#/lab/splits?sport=nba&player=Anthony%20Edwards&stat=pts');
    const cell = p.locator('.lt-hm [data-lttip]').first(); await cell.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await cell.hover(); await p.waitForTimeout(150);
    const tip = await p.$eval('#ltTip', t => [t.hidden, t.textContent]);
    assert.ok(!tip[0] && /n = \d+|\d+\/\d+/.test(tip[1]), JSON.stringify(tip));
    await p.mouse.move(5, 5); await p.waitForTimeout(50);
    assert.strictEqual(await p.$eval('#ltTip', t => t.hidden), true);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Matchup workspace: a frame that never answers ends its skeleton at 8 seconds with Try again', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await stub(ctx);
    let frames = 0; await ctx.route(/\/lab\?embed=/, () => { frames++ });   // never answered
    await ctx.addInitScript(() => localStorage.setItem('fl.onboarded', '1'));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + '#/lab', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(800);
    await p.evaluate(() => window.flLab?.open?.({ sport: 'nba', name: 'Boston Celtics', team: true }));
    await p.waitForSelector('#labSkl:not([hidden])', { timeout: 5000 });
    // labpage.js now says "Opening Boston Celtics" (CLAUDE.md: plain "Loading…" only in a small status line); the
    // 8-second end of the skeleton checked below is unchanged
    assert.match(await p.$eval('#labSklT', s => s.textContent), /(Loading|Opening) Boston Celtics/);
    await p.waitForSelector('#labSlow', { timeout: 10000 });
    // labpage.js (premium brief 14.5) now says it in one short line where the research will be, and stills the
    // skeleton (.is-slow) instead of hiding it; the copy and that choice belong to the Lab page
    assert.match(await p.$eval('#labSlow', s => s.textContent), /(Boston Celtics is taking longer than usual|Game history is still loading\.)[\s\S]*Try again/);
    assert.strictEqual(await p.$eval('#labSkl', s => s.hidden || s.classList.contains('is-slow')), true, 'the skeleton stops');
    const before = frames; await p.click('#labSlow [data-labframe="retry"]'); await p.waitForTimeout(400);
    assert.ok(frames > before, 'Try again reloads the workspace');
    assert.strictEqual(await p.$('#labSlow'), null);
    assert.deepStrictEqual(errs, []);
    await ctx.close();
  });

  await t('Player tools: heatmap, line vs history, rest and travel, teammate out and soft or tough defenses, each with n and a "?"', async () => {
    const p = await page('#/lab/splits?sport=nba&player=Anthony%20Edwards&stat=pts', { shared: true });
    // the heatmap: one row per open line, five windows, every cell a rate with hits/decided or its n
    const rows = await p.$$eval('.lt-hm tbody tr', rs => rs.map(r => [r.querySelector('.lt-hm-s b').textContent, [...r.querySelectorAll('.lt-hm-c')].map(c => c.textContent.trim())]));
    assert.deepStrictEqual(rows.map(r => r[0]), ['Points', '3-pointers made']);
    assert.ok(rows.every(r => r[1].length === 5 && r[1].every(x => /^\d+%\d+\/\d+$|^n\d+$/.test(x))), JSON.stringify(rows));
    // picking a row studies that stat
    await p.click('[data-slstat="3pm"]'); await p.waitForTimeout(150);
    assert.match(await p.evaluate(() => location.hash), /stat=3pm/);
    await p.click('[data-slstat="pts"]'); await p.waitForTimeout(150);
    // line vs history: a percentile with n, and a histogram whose bars add up to n
    const pct = await p.$eval('.lt-pct', e => e.textContent);
    assert.match(pct, /percentile of 25\.5/); const n = +pct.match(/n = (\d+) games/)[1];
    const bins = await p.$$eval('.lt-hist .lt-hb', bs => bs.map(b => +b.dataset.lttip.match(/: (\d+) game/)[1]));
    assert.strictEqual(bins.reduce((a, b) => a + b, 0), n);
    // rest and travel, teammate out, defenses: rows say n; under 5 they say so instead of a rate
    for (const id of ['lt-rest', 'lt-mates', 'lt-defense']) {
      const got = await p.$$eval(`#${id} tbody tr`, rs => rs.map(r => r.textContent.replace(/\s+/g, ' ').trim()));
      assert.ok(got.length && got.every(x => /\d+%|Too few|Never missed|doesn’t line up/.test(x)), id + ': ' + got.join(' | '));
    }
    assert.match(await p.$eval('#lt-mates tbody', b => b.textContent), /Rudy Gobert out[\s\S]*With them: \d+%/);
    // every tool has a "?" that opens its note in place and closes again
    const qs = await p.$$('#lt-heat .lt-whyb, #lt-history .lt-whyb, #lt-rest .lt-whyb, #lt-mates .lt-whyb, #lt-defense .lt-whyb, #lt-splits .lt-whyb, .lt-h1 .lt-whyb, header.lab-ph .lt-whyb');   // the page's "?" sits in Lab Core's shared header once it is on the page
    assert.strictEqual(qs.length, 7);
    const b = await p.$('#lt-history .lt-whyb'); await b.click(); const id = await b.getAttribute('aria-controls');
    assert.strictEqual(await b.getAttribute('aria-expanded'), 'true'); assert.strictEqual(await p.$eval('#' + id, e => e.hidden), false);
    assert.match(await p.$eval('#' + id, e => e.textContent), /percentile/);
    await b.click(); assert.strictEqual(await p.$eval('#' + id, e => e.hidden), true);
    await shot(p, 'lab-splits-tools-1440-after', true);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Trend Finder: soft or tough defenses narrow the games, and the sentence says so', async () => {
    const p = await page('#/lab/trends?sport=nba&stat=pts&side=over&need=6&of=10&def=soft');
    assert.strictEqual(await p.$eval('[data-tq="def"]', s => s.value), 'soft');
    const said = await p.$$eval('.lt-say', s => s.map(x => x.textContent));
    assert.ok(said.length && said.every(x => / against soft defenses(,|$)/.test(x)), said.join(' | '));
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Trend of the day: the hub API returns cards with n and a link, and draws them', async () => {
    const p = await page('#/lab/trends');
    const cards = await p.evaluate(() => window.flLabTrends.ofTheDay('nba', { n: 3 }));
    assert.ok(cards.length >= 1 && cards.length <= 3);
    assert.ok(cards.every(c => c.n >= 5 && /^#\/lab\//.test(c.href) && c.title && c.values.length === 10), JSON.stringify(cards[0]));
    assert.strictEqual(new Set(cards.map(c => c.name)).size, cards.length, 'one card per player');
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'todT'; document.querySelector('.lt-page').prepend(d); return window.flLabTrends.renderToday(d, { sport: 'nba', n: 3 }) });
    assert.strictEqual(await p.$$eval('#todT .lt-tod-c', a => a.length), cards.length);
    assert.match(await p.$eval('#todT .lt-tod-c', a => a.textContent), /n = \d+/);
    if (SHOTS) { await p.$eval('#todT', x => x.scrollIntoView()); await p.locator('#todT').screenshot({ path: path.join(SHOTS, 'lab-trend-of-the-day-1440-after.png') }) }
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Sport: the Lab home\'s pick is followed; saved research draws at once while today\'s update loads', async () => {
    const p = await page('#/lab/streaks', { labSport: 'nhl' });
    assert.deepStrictEqual(p.seen(), ['nhl']);
    // this page's own pills, or Lab Core's shared ones (flLabUI) once they are on the page
    assert.strictEqual(await p.getAttribute('[data-ltsport="nhl"], [data-labsport="nhl"]', 'aria-checked'), 'true');
    // a second visit while the pool hangs: the saved copy is drawn, with a note saying so
    await p.ctx.unroute(/\/api\/lab\/pool\?/); await p.ctx.route(/\/api\/lab\/pool\?/, () => {});
    const q = await p.ctx.newPage(); await q.goto(base + '#/lab/streaks?sport=nhl', { waitUntil: 'domcontentloaded' });
    await q.waitForSelector('.lt-cached', { timeout: 8000 });
    assert.match(await q.$eval('.lt-cached', e => e.textContent), /^Showing the copy from .+ while the latest loads…$/);
    assert.match(await q.$eval('#ltRc', e => e.textContent), /active streak/);
  });

  await t('Matchups: no stat pill without stats, and the Lab\'s own navigation replaces the page\'s tab row', async () => {
    const p = await page('#/lab/matchups');
    assert.strictEqual(await p.$('.lt-nav'), null, 'the Lab navigation covers it');
    assert.ok((await p.$$eval('[data-mu="stat"]', o => o.length)) > 0);
  });


  await t('Lab Core\'s shared header and sport picker are used when the page has them', async () => {
    const p = await page('#/lab/streaks', { ui: true });
    assert.ok(await p.$('header.lab-ph #ltH'), 'the shared header, with this page\'s heading id');
    assert.ok(await p.$('header.lab-ph .lt-whyb'), 'the "?" rides in the header');
    assert.strictEqual(await p.$('.lt-head'), null, 'no second header');
    assert.match(await p.$eval('.lt-page', x => x.textContent), /No NBA lines yet today, so this shows NHL/);
    assert.deepStrictEqual(p.seen().filter(Boolean)[0], 'nhl');
    await p.click('[data-labsport="mlb"]'); await p.evaluate(() => window.flLabUI.sport.set('mlb')); await p.waitForTimeout(300);
    assert.strictEqual(await p.getAttribute('[data-labsport="mlb"]', 'aria-checked'), 'true');
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset.labsport), 'mlb', 'focus stays on the chosen chip');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Phones: no sideways scroll on any of the four pages, and the sport row is a radio group', async () => {
    for (const h of ['#/lab/trends', '#/lab/streaks', '#/lab/matchups', '#/lab/splits']) {
      const p = await page(h, { w: 390 });
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 1, `${h} scrolls sideways by ${over}px`);
      await shot(p, h.split('/').pop().replace(/^/, 'lab-') + '-390-after', true);
    }
    const p = await page('#/lab/trends', { w: 390 });
    // this page's own pills, or Lab Core's shared ones once they are on the page
    const sel = '[data-ltsport="nba"], [data-labsport="nba"]', next = await p.$eval(sel, b => { const n = b.nextElementSibling; return n.dataset.ltsport ? `[data-ltsport="${n.dataset.ltsport}"]` : `[data-labsport="${n.dataset.labsport}"]` });
    await p.focus(sel); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
    assert.strictEqual(await p.getAttribute(next, 'aria-checked'), 'true', next);
  });

  await t('Splits: compact cards for last 5 vs season, home and away, rest, and tough vs soft defenses, each row with n', async () => {
    const p = await page('#/lab/splits?sport=nba&player=Anthony%20Edwards&stat=pts', { shared: true });
    assert.deepStrictEqual(await p.$$eval('.lt-card .lt-ct', h => h.map(x => x.textContent)), ['Last 5 vs season', 'Home and away', 'Rest', 'Vs defenses (last 10 each)']);
    // each card's point in one plain line, ending with the games it rests on
    const takes = await p.$$eval('.lt-card', cs => cs.map(c => c.querySelector('.lt-ct + .lt-take')?.textContent || ''));
    assert.ok(takes.every(x => /, n = \d+(\/\d+)+\.$|^Too few games to compare yet: n = [\d/]+ \(5 each needed\)\.$/.test(x)), takes.join(' | '));
    assert.match(takes[1], /^(More points (at home|on the road)|About the same home and away): [\d.]+ vs [\d.]+ points, n = \d+\/\d+\.$/);
    const rows = await p.$$eval('.lt-cr', r => r.map(x => x.querySelector('.lt-crr').textContent.replace(/\s+/g, ' ').trim()));
    assert.ok(rows.length >= 8 && rows.every(x => /n = \d+/.test(x)), rows.join(' | '));
    assert.ok(rows.every(x => /^\d+%/.test(x) ? / of \d+/.test(x) : /too few to rate/.test(x)), 'a rate always with hit of decided; under 5 games no rate');
    await p.click('[data-ltjump="cards"]'); await p.waitForTimeout(400);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Stadium Gold at 1440 and 390: every label 12px or more, contrast passes, one sub-nav, phone tables stacked with nothing clipped', async () => {
    const bad = []; let AXE = ''; try { AXE = fs.readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8') } catch { /* axe not installed: sizes and navs are still checked */ }
    for (const w of [1440, 390]) for (const h of ['#/lab/trends', '#/lab/streaks', '#/lab/matchups', '#/lab/splits?sport=nba&player=Anthony%20Edwards&stat=pts']) {
      const p = await page(h, { w });
      // contrast is measured on the finished screen: the shared bar chart fades its value labels in for about a second, so motion is turned off first
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await p.evaluate(() => window.flApplyTheme ? window.flApplyTheme('stadium-gold') : (document.documentElement.dataset.theme = 'stadium-gold')); await p.waitForTimeout(400);
      const small = await p.$$eval('#labSubB *', els => els.filter(e => e.offsetParent && !e.closest('.sr-only,[hidden],svg') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
        .map(e => [parseFloat(getComputedStyle(e).fontSize), (e.className.baseVal ?? e.className) + ': ' + e.textContent.trim().slice(0, 24)]).filter(x => x[0] < 12).map(x => x[0] + 'px ' + x[1]));
      bad.push(...small.map(x => `${h} ${w}: ${x}`));
      const navs = await p.$$eval('main nav, main [role="tablist"]', ns => ns.filter(n => n.offsetParent && n.querySelector('a[href*="/lab/streaks"], [data-sub="streaks"], [data-ltnav]')).length);
      assert.ok(navs <= 1, `${h} at ${w}: ${navs} sub-navs`);
      if (w === 390) { // phones: tables are stacked cards, and no cell or row runs past the screen or is cut by its scroller
        const clip = await p.$$eval('#labSubB table, #labSubB .lt-rw', els => els.filter(e => e.offsetParent).flatMap(e => [e, ...e.querySelectorAll('th,td')]).filter(c => c.offsetParent)
          .filter(c => { const r = c.getBoundingClientRect(); return r.right > innerWidth + 1 || c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).overflowX !== 'visible' }).map(c => (c.className || c.tagName) + ': ' + c.textContent.trim().slice(0, 24)));
        bad.push(...clip.map(x => `${h} 390: clipped ${x}`));
        // nothing runs past the screen, except inside a row built to scroll sideways (the stat pills); the page itself never scrolls sideways
        const wide = await p.evaluate(() => { const scrolls = e => { for (let x = e; x && x.id !== 'labSubB'; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX)) return true; return false };
          return [...document.querySelectorAll('#labSubB *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1 && !scrolls(e)).slice(0, 4).map(e => (e.className.baseVal ?? e.className) + ': ' + e.textContent.trim().slice(0, 20))
            .concat(document.documentElement.scrollWidth > innerWidth + 1 ? [`page ${document.documentElement.scrollWidth}px wide`] : []) });
        bad.push(...wide.map(x => `${h} 390: past the screen ${x}`));
        const flat = await p.$$eval('#labSubB table.lt-stk', ts => ts.filter(t => t.offsetParent && getComputedStyle(t).display === 'table').length);
        assert.strictEqual(flat, 0, `${h} at 390: a table did not stack`);
      }
      if (AXE) { await p.evaluate(AXE); const v = await p.evaluate(() => window.axe.run('#labSubB', { runOnly: ['color-contrast'] }).then(r => r.violations.flatMap(x => x.nodes.map(n => n.target.join(' ') + ' ' + (n.any[0]?.message || '').slice(0, 90)))));
        bad.push(...v.map(x => `${h} ${w}: contrast ${x}`)) }
      await shot(p, `lab-${h.split('/').pop().split('?')[0]}-stadium-gold-${w}-after`, true);
      await p.close();
    }
    assert.deepStrictEqual([...new Set(bad)], []);
  });

  await t('Sports with no lines: the page moves to a sport with lines once the feed answers, greys the empty ones, and says so in one line', async () => {
    const p = await page('#/lab/trends', { mk: { c: { nhl: 12 }, delay: 600 } });
    await p.waitForFunction(() => document.querySelector('[data-labsport="nhl"][aria-checked="true"], [data-ltsport="nhl"][aria-checked="true"]'), null, { timeout: 8000 });
    assert.strictEqual(p.seen().filter(Boolean).pop(), 'nhl', 'today’s research is read for the sport with lines');
    const shown = await p.$$eval('.lt-sports [role="radio"]', b => b.map(x => x.dataset.labsport || x.dataset.ltsport));
    assert.deepStrictEqual(shown, ['nhl'], 'sports without lines today are left out, never shown with a 0');
    assert.strictEqual(await p.$$eval('.lt-sports .kit-chip-n', n => n.filter(x => x.textContent.trim() === '0').length), 0);
    // a sport with nothing on record, asked for by address: one line and a way to the busiest sport, never an empty table
    for (const h of ['#/lab/trends?sport=nba', '#/lab/streaks?sport=nba', '#/lab/matchups?sport=nba', '#/lab/splits?sport=nba']) {
      const q = await page(h, { mk: { c: { nhl: 12 }, delay: 50 }, empty: ['nba'] });
      await q.waitForSelector('.lt-nolines', { timeout: 8000 });
      assert.match(await q.$eval('.lt-nolines', x => x.textContent), /^No NBA lines logged yet today\./, h);
      // the sport asked for stays on screen, greyed, with words instead of a 0; the others with no lines are left out
      assert.deepStrictEqual(await q.$$eval('.lt-sports [role="radio"]', b => b.map(x => [x.dataset.labsport || x.dataset.ltsport, x.hasAttribute('data-zero'), x.querySelector('.kit-chip-n')?.textContent || ''])),
        [['nba', true, 'No lines today'], ['nhl', false, '12']], h);
      assert.strictEqual(await q.$('.lt-res table, .lt-list'), null, h + ': no empty table');
      assert.strictEqual(await q.$('.lt-q, .lt-start'), null, h + ': no filters over nothing');
      assert.match(await q.$eval('.lt-nolines button', b => b.textContent), /^Show NHL · 12 lines$/);
      if (h === '#/lab/trends?sport=nba') await shot(q, 'lab-trends-no-lines-after', true);
      if (h.includes('streaks')) { await q.click('.lt-nolines button'); await q.waitForTimeout(300); assert.match(await q.evaluate(() => location.hash), /sport=nhl/) }
      await q.close();
    }
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Streaks: at most 2 per player by default, every one on request; a run of zeros says "0 in all" under its bars', async () => {
    const p = await page('#/lab/streaks?sport=nba&min=2');
    const per = await p.$$eval('.lt-row .lt-who b', b => b.reduce((m, x) => (m[x.textContent] = (m[x.textContent] || 0) + 1, m), {}));
    assert.ok(Object.values(per).every(c => c <= 2), JSON.stringify(per));
    if (await p.$('[data-lt="every"]')) { const before = await p.$$eval('.lt-row', r => r.length); await p.click('[data-lt="every"]'); await p.waitForTimeout(150);
      assert.ok(await p.$$eval('.lt-row', r => r.length) > before); assert.match(await p.$eval('.lt-vary', x => x.textContent), /Showing every streak/) }
    // a player who never got above 0: the chart is grey stubs, so the row says it in words
    await p.evaluate(() => { const m = window.flPool.get('nba'), x = m.players[0], l = x.lines.find(l => l.open); l.line = 0.5; x.all.forEach(g => { g.v[l.k] = 0 }) });
    await p.click('[data-sk="side"][data-v="under"]'); await p.waitForTimeout(150);
    assert.ok((await p.$$eval('.lt-row .lt-chart small', s => s.map(x => x.textContent))).some(x => /^0 in all \d+$/.test(x)));
    // the shared chart: every 0 game is a stub with a "0" over it (its value label at card size)
    const z = await p.$$eval('.lt-row .lt-chart svg', ss => ss.map(s => [s.querySelectorAll('.bar.z').length, [...s.querySelectorAll('text.z0, text.vl')].filter(t => t.textContent === '0').length]).filter(x => x[0]));
    assert.ok(z.length && z.every(([a, b]) => a === b), JSON.stringify(z));
    if (SHOTS) { await p.waitForTimeout(1500); const zr = await p.$('.lt-row:has(.bar.z)'); if (zr) await zr.screenshot({ path: path.join(SHOTS, 'lab-streaks-zero-row-after.png') }) }
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Streaks: a Hit rate vs market chip with n on every row, and sorting by it puts the biggest first and goes in the address', async () => {
    const p = await page('#/lab/streaks');
    const chip = () => p.$$eval('.lt-row .lt-prop .lt-edge', s => s.map(x => x.textContent.replace(/^Hit rate vs market: /, '')));
    const a = await chip();
    assert.ok(a.length === await p.$$eval('.lt-row', r => r.length) && a.every(x => /^(vs market [+−±][\d.]+|No price) · n \d+$/.test(x)), a.join(' | '));
    assert.strictEqual(await p.getAttribute('[data-sk="sort"][data-v="run"]', 'aria-checked'), 'true', 'longest run first by default');
    await p.click('[data-sk="sort"][data-v="edge"]'); await p.waitForTimeout(150);
    assert.match(await p.evaluate(() => location.hash), /sort=edge/);
    assert.match(await p.$eval('.lt-rh .kit-meta', x => x.textContent), /biggest hit rate vs market first/);
    const ev = (await chip()).map(x => x.startsWith('No price') ? -Infinity : parseFloat(x.slice(10).replace('−', '-').replace('±', '')));
    for (let i = 1; i < ev.length; i++) assert.ok(ev[i - 1] >= ev[i], ev.join(','));
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Every trend and streak row: a why line with n, and one-tap Watch and Add to slip', async () => {
    const p = await page('#/lab/trends');
    const rows = await p.$$eval('.lt-row', rs => rs.map(r => [!!r.querySelector('.lt-say'), !!r.querySelector('[data-la="watch"]'), !!r.querySelector('[data-la="slip"]')]));
    assert.ok(rows.length && rows.every(x => x.every(Boolean)), JSON.stringify(rows));
    await p.click('.lt-row [data-la="slip"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.getAttribute('.lt-row [data-la="slip"]', 'aria-pressed'), 'true');
    const leg = await p.evaluate(() => JSON.parse(localStorage.getItem('fl.labSlip') || '[]')[0]);
    assert.ok(leg && leg.name === 'Anthony Edwards' && leg.k === 'pts' && +leg.line === 25.5 && leg.sport === 'nba', JSON.stringify(leg));
    await p.click('.lt-row [data-la="watch"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.getAttribute('.lt-row [data-la="watch"]', 'aria-pressed'), 'true');
    const s = await page('#/lab/streaks');
    const says = await s.$$eval('.lt-row .lt-say', x => x.map(y => y.textContent));
    assert.ok(says.length && says.every(x => /^(Over|Under) [\d.]+ .+ in \d+ straight, n = \d+ on record/.test(x)), says.join(' | '));
    assert.ok(await s.$$eval('.lt-row', rs => rs.every(r => r.querySelector('[data-la="watch"]') && r.querySelector('[data-la="slip"]'))));
    assert.deepStrictEqual(p.errors.concat(s.errors), []);
  });

  await t('Updated: every page says when its numbers were read; the server\'s kept copy says a newer read is coming', async () => {
    for (const pg of ['trends', 'streaks', 'matchups', 'splits']) {
      const p = await page('#/lab/' + pg);
      assert.match(await p.$eval('.lt-upd', x => x.textContent), /^Updated \d{1,2}:\d\d\s?[AP]M · lines and games are read again every 15 minutes$/, pg);
      assert.strictEqual(await p.$eval('.lt-upd', x => x.getAttribute('role')), 'status');
      assert.deepStrictEqual(p.errors, []);
    }
    const s = await page('#/lab/matchups', { stale: true });
    assert.match(await s.$eval('.lt-upd', x => x.textContent), /^Updated .+\. A newer read is on its way and replaces this in about a minute\.$/);
    assert.deepStrictEqual(s.errors, []);
  });

  await t('Matchups: a defense with no props tonight says when it plays next, from the schedule', async () => {
    const D = 864e5, at = (d, h) => { const x = new Date(Date.now() + d * D); x.setHours(h, 30, 0, 0); return Math.floor(x / 1000) };
    const next = { MIN: { start: at(0, 23), opp: 'MEM', home: true }, MEM: { start: at(0, 23), opp: 'MIN', home: false }, BOS: { start: at(0, 23), opp: 'LAL', home: true }, LAL: { start: at(0, 23), opp: 'BOS', home: false },
      OKC: { start: at(2, 19), opp: 'SA', home: false }, SA: { start: at(2, 19), opp: 'OKC', home: true } };
    const p = await page('#/lab/matchups?sport=nba&stat=pts&tonight=0', { next });
    const rows = await p.$$eval('.lt-mutab tbody tr', rs => Object.fromEntries(rs.map(r => [r.querySelector('th b').textContent, r.querySelector('.lt-pbl') ? 'link' : r.querySelector('.lt-pbn')?.textContent || ''])));
    const day = new Date(Date.now() + 2 * D).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    assert.strictEqual(rows.OKC, `Next game${day} @ SA`, JSON.stringify(rows)); assert.strictEqual(rows.SA, `Next game${day} vs OKC`);
    assert.strictEqual(rows.MIN, 'link', 'a team playing tonight still links to its props');
    assert.ok(Object.entries(rows).filter(([t]) => !next[t] && rows[t] !== 'link').every(([, v]) => v === 'Nothing on the schedule this week'), JSON.stringify(rows));
    assert.ok(!Object.values(rows).some(v => /No game/.test(v)), 'never "No game tonight" on every row');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Phone 390: the Lab tab strip scrolls and never shows a tab cut in half ("W…"), at rest or scrolled', async () => {
    for (const pg of ['trends', 'streaks', 'matchups', 'splits']) {
      const p = await page('#/lab/' + pg, { w: 390 });
      const look = () => p.evaluate(() => { const ul = document.querySelector('#labNav ul'), b = ul.getBoundingClientRect();
        return { scrolls: getComputedStyle(ul).overflowX === 'auto' && ul.scrollWidth > ul.clientWidth,
          shown: [...ul.querySelectorAll('a')].filter(a => +getComputedStyle(a).opacity > 0.05).map(a => { const r = a.getBoundingClientRect(); return [a.textContent, r.left >= b.left - 1 && r.right <= b.right + 1, r.right > b.left && r.left < b.right] }) } });
      let v = await look();
      assert.ok(v.scrolls, pg + ': the strip scrolls');
      assert.ok(v.shown.filter(x => x[2]).every(x => x[1]), pg + ': a tab is cut: ' + JSON.stringify(v.shown));
      assert.ok(v.shown.some(x => x[0].toLowerCase().startsWith(pg.slice(0, 5)) && x[1]), pg + ': its own tab shows whole');
      for (const left of [57, 140, 9999]) { await p.$eval('#labNav ul', (ul, x) => { ul.scrollLeft = x }, left); await p.waitForTimeout(700);
        v = await look(); assert.ok(v.shown.filter(x => x[2]).every(x => x[1]), `${pg} at ${left}: a tab is cut: ${JSON.stringify(v.shown)}`) }
      assert.ok(v.shown.some(x => x[0] === 'Glossary' && x[1]), pg + ': the last tab is reachable');
      assert.deepStrictEqual(p.errors, []);
    }
  });

  await t('Trend Finder and Streaks rows draw the shared chart: hit and miss bars, the gold line with its value pill, opponent and date at 11px or more', async () => {
    for (const w of [1440, 390]) for (const pg of ['trends', 'streaks']) {
      const p = await page('#/lab/' + pg, { w }); await p.waitForTimeout(300);
      const c = await p.$$eval('.lt-row .lt-chart', cs => cs.map(c => { const svg = c.querySelector('svg'), ax = [...(svg?.querySelectorAll('text.ax') || [])];
        return { kit: !!svg && svg.classList.contains('kit-bars-svg'), others: c.querySelectorAll('svg:not(.kit-bars-svg)').length, bars: svg?.querySelectorAll('.bar').length || 0,
          pill: !!svg?.querySelector('rect.lnbg') && !!svg?.querySelector('text.lnl'), line: !!svg?.querySelector('line.ln'), ax: ax.length,
          px: Math.min(...ax.map(t => t.getBoundingClientRect().height ? parseFloat(getComputedStyle(t).fontSize) * (svg.getBoundingClientRect().width / svg.viewBox.baseVal.width) : 99)),
          inside: svg ? svg.getBoundingClientRect().right <= c.getBoundingClientRect().right + 1 : false } }));
      assert.ok(c.length, `${pg} ${w}: rows`);
      for (const x of c) {
        assert.ok(x.kit && !x.others && x.bars >= 5, `${pg} ${w}: the shared chart only ${JSON.stringify(x)}`);
        assert.ok(x.pill && x.line, `${pg} ${w}: the gold line and its pill ${JSON.stringify(x)}`);
        assert.ok(x.ax >= 2 && x.px >= 11, `${pg} ${w}: opponent labels at 11px or more ${JSON.stringify(x)}`);
        assert.ok(x.inside, `${pg} ${w}: the chart fits its row`);
      }
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${pg} ${w}: no sideways scroll`);
      if (SHOTS && w === 1440) await p.locator('.lt-list').screenshot({ path: path.join(SHOTS, `lab-${pg}-rows-1440-after.png`) });
      assert.deepStrictEqual(p.errors, []);
    }
  });

  await t('Streaks: Prop Board chips for prop, streak length, hit rate over L5/L10/L20 and its floor; the choice is in the address', async () => {
    const p = await page('#/lab/streaks');
    const groups = await p.$$eval('.lt-fbar [role="radiogroup"]', g => g.map(x => document.getElementById(x.getAttribute('aria-labelledby')).textContent));
    assert.deepStrictEqual(groups, ['Prop', 'Streak length', 'Hit rate over', 'Hit rate at least', 'Streak', 'Position', 'Sort by']);
    assert.ok(await p.$$eval('.lt-fbar [role="radio"]', b => b.every(x => x.classList.contains('kit-chip'))));
    assert.strictEqual(await p.$$eval('.lt-fbar [role="radiogroup"]', g => g.filter(x => x.querySelectorAll('[tabindex="0"]').length !== 1).length), 0, 'one tab stop per group');
    const all = await count(p);
    await p.click('[data-sk="win"][data-v="20"]'); await p.waitForTimeout(150);
    assert.ok(await p.$$eval('.lt-row .lt-l10 .kit-hr', h => h.length && h.every(x => /L20/.test(x.textContent))), 'each row shows its L20 rate');
    await p.click('[data-sk="rate"][data-v="0.8"]'); await p.waitForTimeout(150);
    const rates = await p.$$eval('.lt-row .lt-l10 .kit-hr b', b => b.map(x => parseInt(x.textContent)));
    assert.ok(rates.every(r => r >= 80), JSON.stringify(rates)); assert.ok(parseInt(await count(p)) < parseInt(all), `${all} -> ${await count(p)}`);
    await p.click('[data-sk="sort"][data-v="rate"]'); await p.waitForTimeout(150);
    const sorted = await p.$$eval('.lt-row .lt-l10 .kit-hr b', b => b.map(x => parseInt(x.textContent)));
    assert.deepStrictEqual(sorted, sorted.slice().sort((a, b) => b - a), 'best hit rate first');
    assert.match(decodeURIComponent(await p.evaluate(() => location.hash)), /^#\/lab\/streaks\?sport=nba&sort=rate&min=4&win=20&rate=0\.8$/);
    const q = await page(await p.evaluate(() => location.hash));
    assert.strictEqual(await count(q), await count(p), 'the same address shows the same streaks');
    assert.deepStrictEqual(p.errors.concat(q.errors), []);
  });

  await t('How to read this: one line at the top of every page, with the bar key where the page draws bars', async () => {
    for (const pg of ['trends', 'streaks', 'matchups', 'splits']) {
      const p = await page('#/lab/' + pg);
      const h = await p.$eval('.lt-howto', x => ({ k: x.querySelector('.lt-howto-k').textContent, key: [...x.querySelectorAll('.kit-gl-key li')].map(l => l.textContent), a: x.querySelector('a')?.getAttribute('href') || '', top: x.getBoundingClientRect().top, res: document.querySelector('.lt-res').getBoundingClientRect().top }));
      assert.strictEqual(h.k, 'How to read this:'); assert.ok(h.top < h.res, pg + ': above the results');
      if (pg === 'matchups') assert.deepStrictEqual(h.key, []); else { assert.deepStrictEqual(h.key, ['Hit', 'Miss', 'The line']); assert.strictEqual(h.a, '#/lab/glossary?t=hr') }
      assert.deepStrictEqual(p.errors, []);
    }
  });

  await t('A read that answered with only some players says so, and nothing claims the update failed', async () => {
    const p = await page('#/lab/matchups', { partial: { read: 12, of: 16 } });
    assert.match(await p.$eval('.lt-cached', x => x.textContent), /^Updated \d{1,2}:\d\d\s?[AP]M · read 12 of 16 players so far\. The rest are added in about a minute\.$/);
    assert.doesNotMatch(await p.$eval('#labSubB', x => x.textContent), /didn’t load/);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Splits: a split with too few games is left out with a count, never shown as 0 or "too few"; hit and miss use the shared colours', async () => {
    const p = await page('#/lab/splits?sport=nba&player=Anthony%20Edwards&stat=pts');
    const text = await p.$eval('#labSubB', x => x.innerText);
    assert.doesNotMatch(text, /too few to rate|Too few games to rate/i);
    assert.strictEqual(await p.$$eval('.lt-cr .is-few, .sp-r.is-few', x => x.length), 0);
    const notes = await p.$$eval('.lt-few, .sp-left', x => x.map(y => y.textContent));
    assert.ok(notes.some(x => /^\d+ rows? left out: not enough games to rate \(5 needed\)\.$/.test(x)), notes.join(' | '));
    // the big rates read the same green and red as the bars (--k-hit / --k-miss), not a lighter ink
    const c = await p.evaluate(() => { const probe = (v) => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c };
      const hit = document.querySelector('.lt-hit.is-hit b, .lt-hit.is-hit2 b'); return { hit: hit && getComputedStyle(hit).color, want: probe('--k-hit'), salmon: probe('--k-miss-ink') } });
    assert.ok(c.hit && c.hit === c.want, JSON.stringify(c));
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Waiting: a silent pool shows a skeleton, then after 8 seconds a slow state with Try again; a failure says so', async () => {
    const p = await page('#/lab/trends', { hang: true });
    await p.waitForSelector('.lt-skel', { timeout: 8000 });
    await p.waitForSelector('.kit-state.is-slow [data-lt="retry"]', { timeout: 12000 });
    assert.ok(!(await p.$('.lt-skel')), 'the skeleton is gone');
    assert.strictEqual(await p.$('.lt-res[aria-busy="true"]'), null, 'the results box stops saying busy at 8 seconds');
    const b = await page('#/lab/trends', { hang: true, boardsHang: true });
    await b.waitForSelector('.kit-state.is-slow [data-lt="retry"]', { timeout: 12000 });
    assert.strictEqual(await b.$('.lt-res[aria-busy="true"]'), null, 'slow market boards do not keep it busy either');
    const f = await page('#/lab/matchups', { fail: true });
    await f.waitForSelector('.kit-state.is-error', { timeout: 8000 });
    assert.match(await f.$eval('.kit-state.is-error', x => x.textContent), /couldn’t load the matchups/);
  });

  await browser.close(); srv.kill();
  console.log(`${n} passed${failed ? `, ${failed} failed` : ''}`);
  process.exit(failed ? 1 : 0);
})();
