// Design v2, the prop board (Prop Explorer): a dense table in the kit, hit rates as chips that carry the count, column
// headings that sort, one-tap statistic and provider chips, compact cards on phones, and a slow state after 12 s.
// Run: node tests/design/d3_board.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name, sel) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, `${name}-${SHOTS}.png`); if (sel) await (await p.$(sel)).screenshot({ path: f }); else await p.screenshot({ path: f }) };
const NOW = Date.UTC(2026, 11, 8, 19, 41), H = 36e5, D = 864e5, TZ = 'America/New_York';
const log = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Celtics' : 'Lakers', i % 4 === 0 ? 'BOS' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const row = o => ({ player: o.player, team: o.team || 'MIN', opp: o.opp || 'MEM', k: o.k || 'pts', label: o.label || 'Points', line: o.line ?? 20.5, side: 'over', start: new Date(NOW + 4 * H).toISOString(), photo: '',
  books: o.books || ['prizepicks', 'sleeper'], offers: (o.books || ['prizepicks', 'sleeper']).map(b => ({ book: b, line: o.line ?? 20.5, ...(b === 'sleeper' ? { pOver: o.pOver ?? .5 } : {}) })),
  games: log(o.vals), l10: 0, teamOk: true, teamName: o.teamName || 'Timberwolves', mid: `nba:${o.player}:${o.k || 'pts'}`, status: 'open', eventId: 'ev-' + (o.team || 'MIN'), verifiedAt: Math.round(NOW / 1000) - 60 });
const ROWS = [row({ player: 'LeBron James', team: 'LAL', opp: 'BOS', teamName: 'Lakers', line: 24.5, pOver: .45, vals: [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24] }),
  row({ player: 'Anthony Edwards', line: 26.5, pOver: .52, vals: [31, 24, 29, 33, 22, 28, 35, 27, 30, 25, 26, 29] }),
  row({ player: 'Rudy Gobert', k: 'reb', label: 'Rebounds', line: 11.5, pOver: .5, books: ['prizepicks'], vals: [12, 14, 9, 13, 11, 15, 10, 12, 13, 14, 9, 12] }),
  row({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, pOver: .48, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] }),
  row({ player: 'Jayson Tatum', team: 'BOS', opp: 'LAL', teamName: 'Celtics', line: 27.5, pOver: .5, vals: [25, 31, 22, 28, 30, 26, 24, 33, 21, 29, 27, 28] })];
const board = rows => ({ at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, rows, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true });
async function lab(B, w, o = {}) {
  const p = await B.page(w, '#/lab', { tz: TZ, clock: NOW, before: async ctx => {
    if (SHOTS) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());
    await ctx.addInitScript(t => localStorage.setItem('floodlight-theme', t), o.theme || 'night-match');
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { if (o.hang) return; const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(sp === 'nba' ? ROWS : [])) }) });
  } });
  await p.waitForSelector('[data-labtool="props"]', { timeout: 15000 }); await p.click('[data-labtool="props"]');
  if (!o.hang) { await p.waitForSelector('.px-t tbody tr', { timeout: 15000 }); await p.waitForTimeout(400) }
  return p;
}
const names = p => p.$$eval('.px-t tbody .px-nm', bs => bs.map(b => b.textContent));

(async () => {
  const B = await boot();
  await t('wide: the kit table, hit-rate chips with the count, grades, and headings that sort', async () => {
    const p = await lab(B, 1280);
    const r = await p.evaluate(() => ({ table: document.querySelector('.px-t').classList.contains('kit-table'),
      chips: [...document.querySelectorAll('.px-t tbody tr:first-child .px-hr .kit-hr')].map(c => [c.className.replace('kit-hr', '').trim(), c.querySelector('b').textContent, c.querySelector('.kit-hr-f').textContent]),
      grades: [...document.querySelectorAll('.px-t .px-g.kit-grade')].map(g => g.querySelector('b').textContent), sorted: document.querySelector('.px-t th[aria-sort]')?.textContent }));
    assert.ok(r.table); assert.strictEqual(r.chips.length, 3); assert.ok(r.chips.every(([tone, pct, f]) => /^is-/.test(tone) && /%$/.test(pct) && /^\d+\/\d+$/.test(f)), JSON.stringify(r.chips));
    assert.ok(r.grades.length === 5 && r.grades.every(g => /^[ABCD]$/.test(g))); assert.match(r.sorted, /Edge/);
    await shot(p, 'board-1280', '#px');
    await p.click('.px-t th button[data-px="by-hit"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.inputValue('#pxSort'), 'hit');
    assert.match(await p.textContent('.px-t th[aria-sort="descending"]'), /L10/);
    assert.strictEqual(await p.evaluate(() => document.activeElement?.dataset?.px), 'by-hit', 'focus stays on the heading');
    await p.click('.px-t th button[data-px="by-soon"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.getAttribute('.px-t th[aria-sort]', 'aria-sort'), 'ascending');
    await p.context().close();
  });
  await t('statistic and provider chips filter in one tap and agree with the filter panel', async () => {
    const p = await lab(B, 1280);
    await p.click('[data-pxq="stat"][data-v="reb"]'); await p.waitForTimeout(200);
    assert.deepStrictEqual(await names(p), ['Rudy Gobert']);
    assert.strictEqual(await p.getAttribute('[data-pxq="stat"][data-v="reb"]', 'aria-pressed'), 'true');
    assert.strictEqual(await p.inputValue('#pxStat'), '"reb"');
    await p.click('[data-pxq="stat"][data-v="reb"]'); await p.waitForTimeout(200);   // pressed again: every stat
    assert.strictEqual((await names(p)).length, 5);
    await p.click('[data-pxq="provider"][data-v="sleeper"]'); await p.waitForTimeout(200);
    assert.ok(!(await names(p)).includes('Rudy Gobert'));
    await p.click('[data-pxq="provider"][data-v="all"]'); await p.waitForTimeout(200);
    assert.strictEqual((await names(p)).length, 5);
    await p.context().close();
  });
  await t('phone: each line is a compact card and the first one is in the first screen', async () => {
    const p = await lab(B, 390);
    await p.evaluate(() => document.getElementById('px').scrollIntoView());
    await p.waitForTimeout(200);
    const r = await p.evaluate(() => { const rows = [...document.querySelectorAll('.px-t tbody tr')]; const px = document.getElementById('px').getBoundingClientRect().top;
      return { h: rows.map(x => Math.round(x.getBoundingClientRect().height)), first: rows[0].getBoundingClientRect().top - px, over: document.documentElement.scrollWidth > innerWidth,
        clip: [...document.querySelectorAll('.px-t tbody tr:first-child .px-hr .kit-hr, .px-bar .px-fb')].some(e => e.scrollWidth > e.clientWidth + 1) } });
    assert.ok(r.h.every(h => h <= 230), 'cards too tall: ' + r.h); assert.ok(r.first < 844, 'first card below the first screen: ' + r.first);
    assert.ok(!r.over, 'the page scrolls sideways'); assert.ok(!r.clip, 'clipped text');
    await shot(p, 'board-390');
    await p.context().close();
  });
  await t('a feed that never answers: the skeleton gives way to a slow state with Try again after 12 s', async () => {
    const p = await lab(B, 1280, { hang: true });
    assert.ok(await p.$('#pxBody .px-skl .kit-skel'), 'kit skeleton rows while loading');
    await p.clock.fastForward(12500); await p.waitForTimeout(300);
    assert.match(await p.textContent('#pxBody .kit-state.is-slow'), /taking longer than usual/);
    assert.ok(await p.$('#pxBody .kit-state [data-px="reload"]'));
    await p.context().close();
  });
  await t('premium board (Floodlight, 1440): best line, a last-10 sparkline against the line, our lean with the chance, a bar that stays', async () => {
    const p = await lab(B, 1440, { theme: 'floodlight' });
    const r = await p.evaluate(() => { const tr = [...document.querySelectorAll('.px-t tbody tr')].find(x => /Ja Morant/.test(x.textContent));
      const sp = tr.querySelector('.px-sp .kit-spark'), head = [...document.querySelectorAll('.px-t thead th')].map(th => th.textContent.trim());
      return { head, spark: sp?.getAttribute('aria-label'), bars: sp ? sp.querySelectorAll('rect').length : 0, hits: sp ? sp.querySelectorAll('rect.hit').length : 0, dash: !!sp?.querySelector('line'),
        line: tr.querySelector('.px-ln b')?.textContent, lineSub: tr.querySelector('.px-ln small')?.textContent, lean: tr.querySelector('.px-lean')?.innerText.replace(/\s+/g, ' '),
        sticky: getComputedStyle(document.getElementById('pxHead')).position, tt: getComputedStyle(document.querySelector('.px-t thead th')).textTransform } });
    assert.deepStrictEqual(r.head.slice(0, 4), ['Player', 'Prop', 'Best line', 'Last 10'], r.head.join(','));
    assert.match(r.spark, /^Last 10 games: (over|under) 7\.5 in \d+ of \d+$/); assert.strictEqual(r.bars, 10); assert.ok(r.hits >= 1 && r.dash);
    assert.strictEqual(r.line, '7.5'); assert.match(r.lineSub, /PrizePicks|Sleeper/); assert.match(r.lean, /^(Over|Under) (\d+% chance|No chance yet)$/);
    assert.strictEqual(r.sticky, 'sticky'); assert.strictEqual(r.tt, 'uppercase');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await done(B);
})();
