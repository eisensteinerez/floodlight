// Prompt 2: the owner sees each provider's 24-hour success rate and last failure on Trust and data (Admin mode), can run
// the provider probe, and the Lab says which provider is down and how old the lines on screen are.
// Run: node tests/ui_dec8/p2_upstream.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png'), fullPage: false }) };
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const TZ = 'America/New_York', NOW = Date.UTC(2026, 11, 8, 19, 41), S = Math.round(NOW / 1000), H = 36e5;
const json = (r, b, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(b) });

const UP = [
  { provider: 'ESPN', calls: 412, ok: 301, failed: 111, rate: 0.731, byClass: { http_403: 104, timeout: 7 }, lastOk: S - 600,
    lastFail: { at: S - 120, cls: 'http_403', label: 'refused (403)', status: 403, family: 'common/v3 search', host: 'site.web.api.espn.com' } },
  { provider: 'Sleeper', calls: 96, ok: 96, failed: 0, rate: 1, byClass: {}, lastOk: S - 60, lastFail: null },
];
const MON = { sources: [], open: 0, checks: [], upstream: UP, corrections: { reports: [] } };
const PROBE = { at: S, egress: 'render', results: [
  { label: 'ESPN site.web.api player search (/research step 1)', provider: 'ESPN', host: 'site.web.api.espn.com', ok: false, result: 'http_403', label_result: 'refused (403)', status: 403, ms: 182, error: 'HTTPError: HTTP Error 403: Forbidden' },
  { label: 'Sleeper', provider: 'Sleeper', host: 'api.sleeper.app', ok: true, result: 'ok', label_result: 'answered', status: 200, ms: 95 }] };

async function admin(ctx, rank = 'owner') {
  await ctx.addInitScript(() => localStorage.setItem('fl.adminMode', '1'));
  await ctx.route('**/api/me', r => json(r, { user: { username: 'erez', display: 'Erez', role: 'admin', rank, status: 'active', prefs: {} } }));
  await ctx.route('**/api/admin/monitor', r => json(r, MON));
  await ctx.route('**/api/admin/alerts', r => json(r, { alerts: [] }));
  await ctx.route('**/api/admin/flags', r => json(r, { players: [] }));
  ctx.probes = 0;
  await ctx.route('**/api/admin/probe', r => { ctx.probes++; json(r, PROBE) });
}
const status = async (w, rank) => {
  let c; const p = await B.page(w, '#/status', { tz: TZ, clock: NOW, before: async ctx => { await admin(ctx, rank); c = ctx } });
  await p.waitForSelector('#dsMon', { timeout: 15000 }); await p.waitForSelector('.ds-up', { timeout: 3000 }).catch(() => {}); p.ctx = c; return p;
};

// the Lab: a Sleeper line is on the board while PrizePicks fails (its own lines are off: markets.py provider_unavailable)
const row = { player: 'LeBron James', team: 'LAL', opp: 'BOS', k: 'pts', label: 'Points', line: 24.5, side: 'over', start: new Date(NOW + 4 * H).toISOString(), photo: '',
  books: ['sleeper'], offers: [{ book: 'sleeper', line: 24.5, pOver: .5 }], games: Array.from({ length: 12 }, (_, i) => [22 + (i % 5), i % 2 === 0, 33, 'Celtics', 'BOS', new Date(NOW - (i + 1) * 2 * 864e5).toISOString().slice(0, 10)]), l10: 0, teamOk: true, teamName: 'Lakers', mid: 'nba:lbj:pts', status: 'open', eventId: 'ev1', verifiedAt: S - 60 };
const board = (rows, providers) => ({ at: S - 60, checked: 40, ttl: 900, rows, removed: [], providers, posts: {}, verified: true });
const lab = async (w, nba) => {
  // the Lab's open lines are on the Prop Board (labboard.js, #/lab/explorer), which replaced Prop Explorer's table
  const p = await B.page(w, '#/lab/explorer', { tz: TZ, clock: NOW, before: async ctx => {
    await ctx.addInitScript(() => localStorage.setItem('fl.labTour', '"done"'));
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); json(r, sp === 'nba' ? nba : board([], { prizepicks: { ok: true }, sleeper: { ok: true } })) });
  } });
  await p.waitForFunction(() => document.querySelector('#pbB tr.pb-r') || (document.getElementById('pbE') && !document.getElementById('pbE').hidden && document.getElementById('pbE').textContent.trim()), null, { timeout: 15000 }); await p.waitForTimeout(500);
  return p;
};

let B;
(async () => {
  B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w}: Trust and data lists each provider's 24-hour success rate and last failure`, async () => {
      const p = await status(w);
      await p.locator('#dsMon').scrollIntoViewIfNeeded(); await shot(p, `p2-trust-upstream-${w}`);
      const rows = await p.$$eval('.ds-up tbody tr', trs => trs.map(tr => tr.innerText.replace(/\s+/g, ' ').trim()));
      assert.ok(rows[0].startsWith('ESPN') && rows[0].includes('73.1%') && rows[0].includes('412 reads') && rows[0].includes('Refused (403)') && rows[0].includes('common/v3 search'), rows[0]);
      assert.ok(rows[1].startsWith('Sleeper') && rows[1].includes('100%') && rows[1].includes('None'), rows[1]);
      assert.ok(await noOverflow(p), 'the page scrolls sideways');
      assert.ok(await p.$eval('.ds-up', t => t.scrollWidth <= t.parentElement.clientWidth + 1), 'the table scrolls sideways');
      await p.context().close();
    });
  }
  await t('1280: the owner runs the probe and sees each read classified', async () => {
    const p = await status(1280);
    const b = p.locator('[data-dsprobe]'); assert.strictEqual(await b.innerText(), 'Run the provider probe');
    // the redesign's desktop size for a small button (rd-base.css: 32 px with a mouse, 44 px on touch screens)
    const box = await b.boundingBox(); assert.ok(box.height >= 32, `probe button ${box.height}px tall`);
    assert.ok(await b.evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'the label fits the button');
    await b.focus(); await p.keyboard.press('Enter'); await p.waitForSelector('.ds-cap >> text=Probe from the Render server', { timeout: 5000 });
    const txt = await p.locator('.ds-up').nth(1).innerText();
    assert.ok(/Refused \(403\)/.test(txt) && /HTTP 403/.test(txt) && /Answered/.test(txt) && /182 ms/.test(txt), txt);
    assert.strictEqual(p.ctx.probes, 1);
    await p.locator('.ds-probe').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 200)); await shot(p, 'p2-trust-probe-1280');
    await p.context().close();
  });
  await t('an admin who is not the owner sees the rates but no probe button', async () => {
    const p = await status(1280, 'admin');
    assert.strictEqual(await p.locator('[data-dsprobe]').count(), 0);
    await p.context().close();
  });
  for (const w of [1280, 390]) {
    await t(`${w}: the Lab says PrizePicks is unavailable, its lines are off and when it last answered`, async () => {
      const p = await lab(w, board([row], { prizepicks: { ok: false, at: S - 1800, error: 'HTTP 403' }, sleeper: { ok: true, at: S - 60 } }));
      await shot(p, `p2-lab-stale-${w}`);
      const note = await p.locator('#pbNote').innerText();
      assert.ok(/^PrizePicks didn’t answer just now\. Its lines are off the board until it answers\. Last good reading: 2:11\sPM\.$/.test(note.trim()), note);
      assert.strictEqual(await p.locator('#pbNote').getAttribute('role'), 'status');
      assert.ok(await noOverflow(p), 'the page scrolls sideways');
      await p.context().close();
    });
  }
  await t('1280: with no lines left the Lab names the provider and its last good reading', async () => {
    const p = await lab(1280, board([], { prizepicks: { ok: false, at: S - 1800 }, sleeper: { ok: true, at: S - 60 } }));
    const txt = (await p.locator('#pbE').innerText()).replace(/\s+/g, ' ');
    assert.ok(/PrizePicks didn’t answer/.test(txt) && /The last good reading was at 2:11\sPM\./.test(txt), txt);
    assert.ok(await p.locator('#pbNote').isHidden());
    await p.context().close();
  });
  for (const w of [1280, 390]) {
    await t(`${w}: PrizePicks is down but its last good line (2 hours old, marked stale) stays on the board with its time`, async () => {
      const kept = { ...row, mid: 'nba:lbj:pts:pp', books: ['prizepicks'], offers: [{ book: 'prizepicks', line: 24.5, stale: true, at: S - 2 * 3600 }], verifiedAt: S - 2 * 3600, stale: true };
      const p = await lab(w, board([kept], { prizepicks: { ok: false, at: S - 2 * 3600, error: 'HTTP 403' }, sleeper: { ok: true, at: S - 60 } }));
      await p.waitForSelector('#pbNote:not([hidden])', { timeout: 8000 });
      await shot(p, `p2-lab-kept-${w}`);
      const note = (await p.locator('#pbNote').innerText()).trim();
      assert.ok(/^PrizePicks didn’t answer just now\. Its lines below are from the last good reading at 12:41\sPM and may have moved\.$/.test(note), note);
      const sum = await p.locator('#pbSub').innerText();
      assert.ok(/^1 open (NBA )?line/.test(sum.trim()), sum);   // the board names the sport it shows
      // the kept row carries its read time
      assert.match(await p.locator('#pbB tr.pb-r .pbx-stale:visible').first().innerText(), /^Read 12:41\sPM$/);
      assert.ok(await noOverflow(p), 'the page scrolls sideways');
      await p.context().close();
    });
  }
  await t('1280: when every provider answers there is no notice', async () => {
    const p = await lab(1280, board([row], { prizepicks: { ok: true, at: S - 60 }, sleeper: { ok: true, at: S - 60 } }));
    assert.ok(await p.locator('#pbNote').isHidden());
    await p.context().close();
  });
  await done(B);
})();
