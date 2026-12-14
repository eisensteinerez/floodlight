// The Edge board's prop evidence: the game log is the shared bar chart (flKit.chart, docs/components.md "Bar chart
// against the line"), not hand-drawn bars, and the "Try another line" slider redraws it. Checked in both themes.
// Run: node tests/design/d14_evidence_log.test.js [--shots]   (--shots writes pictures to docs/releases/next)
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots'), DIR = path.join(ROOT, 'docs', 'releases', 'next');
const NOW = Date.now(), H = 36e5, D = 864e5;
const glog = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Grizzlies' : 'Lakers', i % 4 === 0 ? 'MEM' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const prow = o => ({ player: o.player, team: o.team, opp: o.opp, k: o.k, label: o.label, line: o.line, side: 'over', start: new Date(NOW + 3 * H).toISOString(), photo: '', books: ['prizepicks', 'sleeper'],
  offers: [{ book: 'prizepicks', line: o.line }, { book: 'sleeper', line: o.line + 1, pOver: .47 }], games: glog(o.vals), l10: 0, teamOk: true, teamName: o.teamName, mid: `nba:${o.player}:${o.k}`, status: 'open', eventId: 'ev1', verifiedAt: Math.round(NOW / 1000) - 60 });
const BOARD = { at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true, rows: [
  prow({ player: 'Anthony Edwards', team: 'MIN', opp: 'MEM', teamName: 'Timberwolves', k: 'pts', label: 'Points', line: 25.5, vals: [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22] })] };
const route = th => async ctx => {
  await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sp === 'nba' ? BOARD : { ...BOARD, rows: [] }) }) });
  await ctx.addInitScript(x => localStorage.setItem('floodlight-theme', x), th) };

(async () => {
  const B = await boot();
  for (const th of ['floodlight', 'stadium-gold']) for (const w of [1440, 390]) await t(`${th} ${w}px: the prop's game log is the shared bar chart and the slider redraws it`, async () => {
    const p = await B.page(w, '', { role: 'admin', before: route(th) });
    await p.evaluate(() => { location.hash = '#/predictions/edges' });
    const btn = p.locator('#pg-predictions .tr-edgerow').filter({ hasText: 'Anthony Edwards' }).first().locator('.pd-open[data-pdev]');   // v4: the row's "+N pts" button opens the research
    await btn.waitFor({ timeout: 15000 }); await p.waitForTimeout(2500);
    for (let i = 0; i < 3 && !(await p.locator('#pg-predictions .ev-log').count()); i++) { await btn.click({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(1500) }   // the board may redraw as late sources land
    const log = p.locator('#pg-predictions .ev-log').first(); await log.waitFor({ timeout: 8000 });
    assert.strictEqual(await log.locator('.ev-bar').count(), 0, 'no hand-drawn bars left');
    const svg = log.locator('svg[role="img"]'); assert.strictEqual(await svg.count(), 1, 'one shared chart');
    const label0 = await svg.getAttribute('aria-label'); assert.match(label0, /25\.5/, label0);
    await log.scrollIntoViewIfNeeded(); await p.mouse.move(0, 0); await p.waitForTimeout(200);
    if (SHOTS) { fs.mkdirSync(DIR, { recursive: true }); await log.locator('xpath=ancestor::section[1]').screenshot({ path: path.join(DIR, `pred-evlog-${th}-${w}-after.png`) }) }
    const sl = p.locator('#pg-predictions [data-evline]').first();
    await sl.evaluate(e => { e.value = '29.5'; e.dispatchEvent(new Event('input', { bubbles: true })) }); await p.waitForTimeout(250);
    const label1 = await log.locator('svg[role="img"]').getAttribute('aria-label'); assert.match(label1, /29\.5/, label1);
    assert.match(await p.locator('#pg-predictions .ev-tryout').first().innerText(), /Line 29\.5/);
    assert.ok(await p.locator('#pg-predictions [data-evreset]').first().isVisible(), 'Back to the posted line shows');
    await p.click('#pg-predictions [data-evreset]'); await p.waitForTimeout(250);
    assert.match(await log.locator('svg[role="img"]').getAttribute('aria-label'), /25\.5/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await done(B);
})();
