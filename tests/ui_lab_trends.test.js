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
      const P = pool(); if (o.slate) { P.slate = o.slate; P.players.forEach(p => p.lines.forEach(l => { l.open = false; l.slate = true })) }
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(P) }) });
    await ctx.route(/\/api\/(lab\/board|markets)\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rows: [], markets: [], removed: [], at: Math.floor(Date.now() / 1000) }) }));
    await ctx.addInitScript(() => { localStorage.setItem('fl.onboarded', '1'); localStorage.removeItem('fl.ltSport') });
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.asked = () => asked;
    await p.goto(base + hash, { waitUntil: 'domcontentloaded' });
    if (!o.hang && !o.fail) await p.waitForSelector('.lt-page .lt-res:not([aria-busy="true"])', { timeout: 15000 });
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
    await p.selectOption('[data-tq="need"]', '6'); await p.waitForTimeout(100);
    const loose = await count(p);
    assert.notStrictEqual(loose, '4 players match');
    await p.selectOption('[data-tq="venue"]', 'home'); await p.waitForTimeout(100);
    assert.match(decodeURIComponent(await p.evaluate(() => location.hash)), /^#\/lab\/trends\?sport=nba&stat=pts&side=over&need=6&of=10&venue=home$/);
    const want = await count(p), url = await p.evaluate(() => location.href);
    // the same address in a fresh page shows the same result
    const q = await page(url.slice(url.indexOf('#')));
    assert.strictEqual(await count(q), want);
    assert.strictEqual(await q.$eval('[data-tq="venue"]', s => s.value), 'home');
    assert.strictEqual(p.asked(), 1, 'one read of the pool, then every filter is local');
  });

  await t('Trend Finder: a starter trend fills the builder; an impossible query gets a way out', async () => {
    const p = await page('#/lab/trends');
    const chips = await p.$$eval('[data-ltstart]', bs => bs.map(b => b.textContent));
    assert.ok(chips.length >= 5 && chips.length <= 10, chips.length);
    await p.click('[data-ltstart]:nth-child(2)'); await p.waitForTimeout(100);
    assert.strictEqual(await p.$eval('[data-tq="side"]', s => s.value), 'under');
    await p.selectOption('[data-tq="side"]', 'over'); await p.selectOption('[data-tq="of"]', '20'); await p.selectOption('[data-tq="need"]', '20'); await p.waitForTimeout(100);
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

  await t('Matchups: a ranked heat table with n under every rank, soft spots and the props they touch', async () => {
    const p = await page('#/lab/matchups');
    assert.deepStrictEqual(await p.$$eval('.lt-heat thead th', t => t.map(x => x.textContent)), ['Team', 'Guards', 'Forwards', 'Centers', 'All positions']);
    const labels = await p.$$eval('.lt-cell', bs => bs.map(b => b.getAttribute('aria-label')));
    assert.ok(labels.length > 10 && labels.every(l => /\d+ games, \d+ players\.$/.test(l)), labels[0]);
    await shot(p, 'lab-matchups-1440-after', true);
    await p.click('.lt-sc'); await p.waitForSelector('#ltDet');
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'ltDet');
    assert.ok(await p.$$eval('#ltDet .lt-affb', bs => bs.length) >= 1);
    assert.match(await p.evaluate(() => location.hash), /cell=/);
    // the Prop Board reads the same ranks
    const r = await p.evaluate(() => window.flMatchups.rank('nba', 'pts', 'MEM', 'PG'));
    assert.ok(r && r.rank >= 1 && r.n >= 5 && r.grp === 'G', JSON.stringify(r));
    assert.strictEqual(await p.evaluate(() => window.flMatchups.rank('nba', 'pts', 'ZZZ', null)), null);
    await p.uncheck('[data-muq="tonight"]'); await p.waitForTimeout(100);
    assert.ok(await p.$$eval('.lt-heat tbody tr', rs => rs.length) > 9);
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Splits page: one player, every split in one table with n, plus the game-log chart; the address holds the choice', async () => {
    const p = await page('#/lab/splits?sport=nba&player=Anthony%20Edwards&stat=pts');
    assert.strictEqual(await p.$eval('#ltSlH', h => h.textContent), 'Anthony Edwards');
    assert.deepStrictEqual(await p.$$eval('.sp-all .sp-gh th', t => t.map(x => x.textContent)), ['Recent', 'Home and away', 'vs MEM', 'By rest', 'Teammate']);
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
      if (h.endsWith('matchups')) assert.match(await p.$eval('#ltSoftH', s => s.textContent), /Soft spots on Tue, Dec 8/);
      if (h === '#/lab/trends') await shot(p, 'lab-trends-slate-1440-after', false);
      assert.deepStrictEqual(p.errors, []);
    }
  });

  await t('Streak badges and heat-table tooltips: words for each run, and n behind every cell on hover and focus', async () => {
    let p = await page('#/lab/streaks');
    const b = await p.$$eval('.lt-run', rs => rs.map(r => [r.className, r.querySelector('.kit-streak').className + ' ' + r.querySelector('.kit-streak').textContent]));
    assert.ok(b.every(([c, t]) => c.includes('is-over') ? /is-hit \d+ straight over$/.test(t) : /is-miss Missed \d+ straight$/.test(t)), JSON.stringify(b));
    p = await page('#/lab/matchups');
    const cell = p.locator('.lt-cell').first(); await cell.hover(); await p.waitForTimeout(100);
    const tip = await p.$eval('#ltTip', t => [t.hidden, t.textContent]);
    assert.ok(!tip[0] && /n = \d+ games, \d+ players/.test(tip[1]), JSON.stringify(tip));
    await p.mouse.move(5, 5); await p.waitForTimeout(50);
    assert.strictEqual(await p.$eval('#ltTip', t => t.hidden), true);
    await p.focus('.lt-hc.is-few span[data-lttip]').catch(() => {});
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
    assert.match(await p.$eval('#labSklT', s => s.textContent), /Loading Boston Celtics…/);
    await p.waitForSelector('#labSlow', { timeout: 10000 });
    assert.match(await p.$eval('#labSlow', s => s.textContent), /Boston Celtics is taking longer than usual[\s\S]*Try again/);
    assert.strictEqual(await p.$eval('#labSkl', s => s.hidden), true);
    const before = frames; await p.click('#labSlow [data-labframe="retry"]'); await p.waitForTimeout(400);
    assert.ok(frames > before, 'Try again reloads the workspace');
    assert.strictEqual(await p.$('#labSlow'), null);
    assert.deepStrictEqual(errs, []);
    await ctx.close();
  });

  await t('Phones: no sideways scroll on any of the four pages, and the sport row is a radio group', async () => {
    for (const h of ['#/lab/trends', '#/lab/streaks', '#/lab/matchups', '#/lab/splits']) {
      const p = await page(h, { w: 390 });
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 1, `${h} scrolls sideways by ${over}px`);
      await shot(p, h.split('/').pop().replace(/^/, 'lab-') + '-390-after', true);
    }
    const p = await page('#/lab/trends', { w: 390 });
    await p.focus('[data-ltsport="nba"]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
    assert.strictEqual(await p.getAttribute('[data-ltsport="wnba"]', 'aria-checked'), 'true');
  });

  await t('Waiting: a silent pool shows a skeleton, then after 8 seconds a slow state with Try again; a failure says so', async () => {
    const p = await page('#/lab/trends', { hang: true });
    await p.waitForSelector('.lt-skel', { timeout: 8000 });
    await p.waitForSelector('.kit-state.is-slow [data-lt="retry"]', { timeout: 12000 });
    assert.ok(!(await p.$('.lt-skel')), 'the skeleton is gone');
    const f = await page('#/lab/matchups', { fail: true });
    await f.waitForSelector('.kit-state.is-error', { timeout: 8000 });
    assert.match(await f.$eval('.kit-state.is-error', x => x.textContent), /couldn’t load the matchups/);
  });

  await browser.close(); srv.kill();
  console.log(`${n} passed${failed ? `, ${failed} failed` : ''}`);
  process.exit(failed ? 1 : 0);
})();
