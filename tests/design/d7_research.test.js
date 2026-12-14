// Prompt 10: the research panel's deeper evidence in the browser: loaded on first open, every block drawn with a text
// alternative, keyboard-operable, inside the screen at 390 px; with props model v2 on, our range and the drivers.
// Run: node tests/design/d7_research.test.js [--shots before|after]
// Starts its own server with stand-in feeds and stand-in lines, the same as tests/ui_lab.test.js.
const path = require('path'), fs = require('fs'), net = require('net'), { spawn } = require('child_process'), assert = require('assert');
let chromium;
try { ({ chromium } = require('playwright')) } catch { try { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))) } catch { console.log('skipped: Playwright is not installed'); process.exit(0) } }
const { stub } = require('../ui_stub');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';


const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const ROOT = path.join(__dirname, '..', '..');
let n = 0, failed = 0;
async function t(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', e.message.split('\n').slice(0, 6).join('\n   '), process.env.ONLY ? e.stack.split('\n').find(l => l.includes('ui_lab.test')) : '') } }

// stand-in lines: three NBA players in the upcoming Timberwolves v Grizzlies game, one NFL player
const now = Date.now(), H = 36e5, D = 864e5;
const log = (vals, home0 = true, opp = 'Grizzlies', abbr = 'MEM') => vals.map((v, i) => [v, (i % 2 === 0) === home0, 34 - (i % 3), i % 4 === 0 ? opp : 'Lakers', i % 4 === 0 ? abbr : 'LAL', new Date(now - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const row = (o) => ({ player: o.player, team: o.team, opp: o.opp, k: o.k, label: o.label, line: o.line, side: o.side || 'over', start: new Date(o.start).toISOString(), photo: '', books: o.books || ['prizepicks', 'sleeper'],
  offers: o.offers || [{ book: 'prizepicks', line: o.line }, { book: 'sleeper', line: o.line, pOver: o.pOver ?? .5 }], games: log(o.vals), l10: 0, teamOk: true, teamName: o.teamName || '' });
const NBA = { at: Math.round(now / 1000) - 60, checked: 40, rows: [
  row({ player: 'Anthony Edwards', team: 'MIN', opp: 'MEM', teamName: 'Timberwolves', k: 'pts', label: 'Points', line: 25.5, start: now + 2 * H, vals: [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30], pOver: .48 }),
  row({ player: 'Rudy Gobert', team: 'MIN', opp: 'MEM', teamName: 'Timberwolves', k: 'reb', label: 'Rebounds', line: 11.5, side: 'under', start: now + 2 * H, vals: [9, 10, 13, 8, 11, 12, 10, 9, 14, 10, 11, 9], pOver: .55 }),
  row({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, start: now + 2 * H, vals: [8, 9, 6, 10], books: ['prizepicks'], offers: [{ book: 'prizepicks', line: 7.5 }] }),
] };
const NFL = { at: Math.round(now / 1000) - 120, checked: 20, rows: [
  row({ player: 'Jalen Hurts', team: 'PHI', opp: 'LV', teamName: 'Eagles', k: 'pyds', label: 'Passing yards', line: 215.5, start: now + 3 * H, vals: [240, 198, 260, 221, 230, 190, 250, 205, 233, 260], pOver: .5,
    offers: [{ book: 'prizepicks', line: 215.5 }, { book: 'sleeper', line: 224.5, pOver: .5 }] }),
] };
const MOVES = { props: [{ side: 'over', line: 25.5, readings: [{ at: Math.round(now / 1000) - 7200, line: 24.5, market: .5 }, { at: Math.round(now / 1000) - 3600, line: 25, market: .49 }, { at: Math.round(now / 1000) - 600, line: 25.5, market: .48 }] }] };

(async () => {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`;
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base); if (r.ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const browser = await chromium.launch();
  const page = async (w = 1440, h = 900, o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 600, isMobile: w < 600, deviceScaleFactor: SHOTS && w < 600 ? 2 : 1 }); await stub(ctx);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sp === 'nba' ? NBA : sp === 'nfl' ? NFL : { rows: [], at: Math.round(now / 1000) }) }) });
    await ctx.route(/\/api\/props\/moves/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOVES) }));
    await ctx.addInitScript(([t, v2]) => { localStorage.setItem('floodlight-theme', t); localStorage.setItem('fl.onboarded', '1'); localStorage.removeItem('fl.px'); if (v2) localStorage.setItem('fl.flag.propsV2', '1') }, [o.theme || 'night-match', !!o.v2]);
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.deep = 0; p.on('request', r => { if (/\/rpdeep\.js/.test(r.url())) p.deep++ });
    await p.goto(base + '#/lab', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#labAsk', { timeout: 15000 }); await p.waitForTimeout(600); return p;
  };
  // the Prop Board (labboard.js, #/lab/explorer, redesigned Dec 12 2026): a row opens the Lab; its quick-view button opens
  // the quick view (a drawer on wide screens, a sheet on phones), whose Research panel opens the same panel
  const explorer = async p => { await p.evaluate(() => { location.hash = '#/lab/explorer' }); await p.waitForSelector('.pbx-t tbody tr[data-pbi]', { timeout: 20000 }); await p.waitForTimeout(300) };
  const openP = async (p, who = 'Anthony Edwards') => {
    const row = p.locator('.pbx-t tbody tr[data-pbi]').filter({ hasText: who }).first(); await row.scrollIntoViewIfNeeded();
    // v4: the prototype's research drawer, headed "Player research" with the player's name in its pick row; on a phone the
    // row itself opens it (the prototype has no separate button there)
    const qv = row.locator('[data-pbqv]'); if (await qv.isVisible()) await qv.click(); else await row.locator('td.pbx-c-li').click();
    await p.waitForFunction(w => document.querySelector('#pbI .pbx-dr-n')?.textContent === w, who);
    await p.click('#pbI [data-pb="panel"]'); await p.waitForSelector('#rpT'); await p.waitForSelector('#dpH1', { timeout: 10000 }); await p.waitForTimeout(400) };
  const shotSec = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true });
    await p.evaluate(() => document.getElementById('dpH1').scrollIntoView({ block: 'start' })); await p.waitForTimeout(250); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };

  await t('the deeper evidence loads only when a panel opens, then draws all four blocks', async () => {
    const p = await page(); await explorer(p);
    assert.strictEqual(p.deep, 0, 'rpdeep.js fetched before any panel opened');
    assert.ok(!(await p.evaluate(() => !!window.flDeep)));
    await openP(p);
    assert.strictEqual(p.deep, 1);
    const hs = await p.$$eval('.dp-sec h3', hs => hs.map(h => h.textContent)); assert.deepStrictEqual(hs, ['What we expect', 'Matchup', 'Role and minutes', 'Prices']);
    const txt = await p.textContent('.rp-sheet');
    for (const s of ['Over 25.5', 'Under', 'Minutes, last 10', 'Likely range', 'Line moves', 'does not read team defence', 'does not read who sat out', 'not switched on yet']) assert.ok(txt.includes(s), s);
    assert.match(txt, /Against (Grizzlies|MEM)\d/);
    assert.ok(!txt.includes('Best for the over'), 'both providers post 25.5: neither is best');
    assert.ok(!/NaN|undefined/.test(await p.$eval('#flRP', e => e.innerText)), 'a broken number');
    // the shares in the chart's labels match the table, and sum to 100 (rounding aside)
    const tbl = await p.$$eval('.dp-tbl tbody tr', rs => rs.slice(0, 3).map(r => parseInt(r.querySelector('td').textContent)));
    assert.ok(Math.abs(tbl.reduce((a, b) => a + b, 0) - 100) <= 1, tbl.join('+'));
    assert.match(await p.textContent('#dpT'), /^Our spread of outcomes for Points: over 25\.5 \d+%, under \d+%/);
    assert.match(await p.getAttribute('.dp-spark', 'aria-label'), /^The line moved from 24\.5 to 25\.5 across 3 readings$/);
    await shotSec(p, 'research-deep-1440'); assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('with props model v2: our range and what moved the number', async () => {
    const p = await page(1440, 900, { v2: true }); await explorer(p); await openP(p);
    const txt = await p.textContent('.dp-sec');
    assert.match(txt, /Our range: \d+% to \d+%/);
    const v2 = await p.evaluate(() => window.flMeter.v2); assert.strictEqual(v2, true);
    const drv = await p.$$eval('.dp-drv li', ls => ls.map(l => l.innerText.replace(/\s+/g, ' ')));
    for (const d of drv) assert.match(d, /^[+−]\d+(\.\d)? \S/);
    await shotSec(p, 'research-deep-v2-1440'); await p.context().close();
  });

  await t('keyboard: the table alternative opens with Enter; Tab stays in the panel', async () => {
    const p = await page(); await explorer(p); await openP(p);
    await p.focus('.dp-tbl summary'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    assert.ok(await p.$eval('.dp-tbl', d => d.open)); assert.ok(await p.isVisible('.dp-tbl table'));
    for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => !!document.querySelector('#flRP')?.contains(document.activeElement)), `Tab ${i + 1} left the panel`) }
    await p.context().close();
  });

  await t('390 px: every block inside the screen, the chart readable, the table alternative 44 px tall to tap', async () => {
    const p = await page(390, 844); await explorer(p); await openP(p);
    const r = await p.evaluate(() => { const vw = document.documentElement.clientWidth;
      const out = [...document.querySelectorAll('.dp-sec, .dp-sec *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > vw + 1 || b.left < -1) }).map(e => e.className.baseVal ?? e.className);
      return { out, svgW: document.querySelector('.dp-svg').getBoundingClientRect().width, sum: document.querySelector('.dp-tbl summary').getBoundingClientRect().height } });
    assert.deepStrictEqual(r.out, []); assert.ok(r.svgW >= 300, `chart ${r.svgW}px wide`); assert.ok(r.sum >= 44, `summary ${r.sum}px`);
    await shotSec(p, 'research-deep-390'); await p.context().close();
  });

  await t('a short log (Ja Morant, 4 games, one book): reasons, not empty boxes', async () => {
    const p = await page(); await explorer(p); await openP(p, 'Ja Morant');
    const txt = await p.textContent('.rp-sheet');
    assert.ok(/Minutes are on record for 4 games only|Minutes are not in the log/.test(txt), 'minutes reason');
    assert.ok(!(await p.$('.dp-px li.best')), 'one provider: nothing to mark best');
    const empty = await p.$$eval('.dp-sec', ss => ss.filter(s => s.innerText.replace(s.querySelector('h3')?.innerText || '', '').trim().length < 10).length); assert.strictEqual(empty, 0);
    await p.context().close();
  });

  await browser.close(); srv.kill();
  console.log(`\n${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})();
