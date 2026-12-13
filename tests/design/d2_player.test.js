// Design v2, the player page: with a line, the first screen is the bet. The card shows the line, Floodlight's chance,
// the evidence grade and the supported edge, the five hit-rate windows, the game log against the line with a slider,
// and the projection; several lines for the game are chips; the name never breaks mid-word.
// Run: node tests/design/d2_player.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };
const NOW = Date.UTC(2026, 11, 8, 19, 41), H = 36e5, D = 864e5, TZ = 'America/New_York';
const log = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Celtics' : 'Heat', i % 4 === 0 ? 'BOS' : 'MIA', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const row = o => ({ player: o.player || 'LeBron James', team: 'LAL', opp: 'BOS', k: o.k || 'pts', label: o.label || 'Points', line: o.line ?? 24.5, side: 'over', start: new Date(NOW + 5 * H).toISOString(), photo: '',
  books: ['prizepicks', 'sleeper'], offers: [{ book: 'prizepicks', line: o.line ?? 24.5 }, { book: 'sleeper', line: o.line ?? 24.5, pOver: .45 }], games: log(o.vals || [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24]),
  l10: 0, teamOk: true, teamName: 'Lakers', mid: `nba:${o.player || 'LeBron James'}:${o.k || 'pts'}`, status: 'open', eventId: 'ev-LAL', verifiedAt: Math.round(NOW / 1000) - 60 });
const board = rows => ({ at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, rows, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true });
const gamelog = vals => ({ labels: ['MIN', 'PTS', 'REB', 'AST'], events: Object.fromEntries(vals.map((_, i) => ['g' + i, { gameDate: new Date(NOW - (i + 2) * D).toISOString(), atVs: i % 2 ? '@' : 'vs', opponent: { abbreviation: 'OPP' }, gameResult: 'W', score: '110-100' }])),
  seasonTypes: [{ displayName: '2025-26 Regular Season', categories: [{ type: 'event', events: vals.map((v, i) => ({ eventId: 'g' + i, stats: [String(34 - (i % 4)), String(v), '7', '8'] })) }] }] });
async function player(B, w, rows, o = {}) {
  const p = await B.page(w, '#/basketball', { tz: TZ, clock: NOW, before: async ctx => {
    if (SHOTS) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());
    if (o.theme) await ctx.addInitScript(t => localStorage.setItem('floodlight-theme', t), o.theme);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(sp === 'nba' ? rows : [])) }) });
    await ctx.route(/athletes\/1966\/gamelog/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(gamelog([28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24])) }));
  } });
  await p.evaluate(() => window.flEdge.board('nba')); await p.waitForTimeout(300);
  await p.evaluate(() => openBbPlayer('1966', 'nba')); await p.waitForTimeout(2500);
  if (w >= 900) await p.waitForSelector('.shell.stage', { timeout: 5000 });   // a player is a full page on a wide screen
  return p;
}
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

(async () => {
  const B = await boot();
  await t('with a line: chance, grade, edge, five hit-rate windows, the game log against the line and the projection, in the first screen', async () => {
    for (const w of [1280, 390]) {
      const p = await player(B, w, [row({})], { theme: 'night-match' }); await p.waitForSelector('.lc2 .kit-gl-svg', { timeout: 8000 });
      const r = await p.evaluate(() => { const c = document.querySelector('.lc2'), m = window.flMarkets.open('nba').find(x => x.name === 'LeBron James');
        const dl = document.getElementById('flDelay')?.getBoundingClientRect().height || 0;   // the stand-in feeds leave the "scores delayed" line up; it is not part of the page being judged
        const top = s => { const v = c.querySelector(s)?.getBoundingClientRect().top; return v == null ? null : v - dl };
        return { strip: [...c.querySelectorAll('.kit-strip .kit-st-l')].map(x => x.textContent), fr: [...c.querySelectorAll('.kit-strip .kit-st-f')].map(x => x.textContent),
          bars: c.querySelectorAll('.kit-gl-svg .bar').length, line: c.querySelector('.kit-gl-svg .lnl')?.textContent, mu: c.querySelector('.lc2-mu .kit-fig')?.textContent, muWant: String(Math.round(m.mu * 10) / 10), edgeWant: m.sedge == null ? null : (m.sedge > 0 ? '+' : m.sedge < 0 ? '−' : '') + Math.abs(m.sedge),
          grade: c.querySelector('.lnc-g .kit-grade')?.textContent, edge: c.querySelector('.lc2-edge b')?.textContent, stripTop: top('.kit-strip'), chartTop: top('.kit-gl-svg'),
          name: (() => { const n = document.querySelector('.pfh-name'), r = document.createRange(); r.selectNodeContents(n); return r.getClientRects().length })() } });
      console.log('   ', w, JSON.stringify(r));
      await shot(p, `player-${w}`);
      assert.deepStrictEqual(r.strip, ['L5', 'L10', 'L20', 'vs BOS', 'Season']);
      assert.strictEqual(r.fr[1], '6/10'); assert.strictEqual(r.bars, 10, 'opens on L10'); assert.strictEqual(r.line, '24.5'); assert.strictEqual(r.mu, r.muWant);
      assert.ok(/^[ABCD]$/.test(r.grade));
      // the card's "Supported edge" is the shared row's (markets.js sedge: the published Model estimate minus the market,
      // scaled by how well the evidence supports it), whatever the calibration makes it (it read +10 before W6)
      assert.ok(r.edgeWant != null, 'the board row has an edge'); assert.strictEqual(r.edge.replace('-', '−'), r.edgeWant);
      assert.ok(r.stripTop < (w < 900 ? 844 : 800), 'hit rates below the first screen: ' + r.stripTop);
      if (w >= 900) assert.ok(r.chartTop < 800, 'chart below the first screen: ' + r.chartTop);
      assert.strictEqual(r.name, 1, 'the name wraps');
      assert.ok(await noOverflow(p)); await p.context().close();
    }
  });
  await t('the slider moves the line: the chart redraws at the new line and the strip follows', async () => {
    const p = await player(B, 1280, [row({})]); await p.waitForSelector('.lc2 input[type=range]');
    await p.fill('.lc2 input[type=range]', '18'); await p.dispatchEvent('.lc2 input[type=range]', 'input'); await p.waitForTimeout(200);
    const r = await p.evaluate(() => ({ line: document.querySelector('.lc2 .kit-gl-svg .lnl')?.textContent, l10: document.querySelector('.lc2 .kit-strip li:nth-child(2) .kit-st-f')?.textContent }));
    assert.strictEqual(r.line, '18'); assert.strictEqual(r.l10, '10/10');
    await p.context().close();
  });
  await t('two lines for the game: chips pick which one the card shows', async () => {
    const p = await player(B, 1280, [row({}), row({ k: 'reb', label: 'Rebounds', line: 7.5, vals: [8, 7, 9, 6, 8, 10, 7, 8, 9, 6, 7, 8, 9, 5, 8] })]);
    await p.waitForSelector('.lc2-pick');
    const chips = await p.$$eval('.lc2-pick [role=radio]', b => b.map(x => [x.textContent.replace(/\s+/g, ' ').trim(), x.getAttribute('aria-checked')]));
    assert.strictEqual(chips.length, 2);
    const other = chips.find(c => c[1] === 'false')[0];
    await p.click(`.lc2-pick [role=radio][aria-checked="false"]`); await p.waitForTimeout(800);
    const now = await p.evaluate(() => ({ mk: document.querySelector('.lc2 .lnc-mk').textContent, on: document.querySelector('.lc2-pick [aria-checked="true"]').textContent.replace(/\s+/g, ' ').trim(), focus: document.activeElement?.dataset?.lcline || '' }));
    assert.strictEqual(now.on, other); assert.ok(now.focus, 'focus left the chips');
    assert.ok(/rebounds|points/i.test(now.mk));
    await p.context().close();
  });
  await done(B);
})();
