// Design v2, the match centre and the predictions card: the card's hit rates are the kit's chips (rate and count),
// the grade is the kit badge and the edge an interface figure (Stadium Gold keeps its display figures); in the match
// centre the section links are quiet with the accent only under the active one, and on phones the game's tools and
// the two follow buttons each fit one row, with names that read the same as they show.
// Run: node tests/design/d5_match_pred.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name, sel) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, `${name}-${SHOTS}.png`); if (sel) await (await p.$(sel)).screenshot({ path: f }); else await p.screenshot({ path: f }) };
const NOW = Date.UTC(2026, 11, 8, 19, 41), H = 36e5, D = 864e5, TZ = 'America/New_York';
const log = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Celtics' : 'Lakers', i % 4 === 0 ? 'BOS' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const row = o => ({ player: o.player, team: o.team || 'MIN', opp: o.opp || 'MEM', k: o.k || 'pts', label: o.label || 'Points', line: o.line ?? 20.5, side: 'over', start: new Date(NOW + 4 * H).toISOString(), photo: '',
  books: ['prizepicks', 'sleeper'], offers: [{ book: 'prizepicks', line: o.line ?? 20.5 }, { book: 'sleeper', line: o.line ?? 20.5, pOver: o.pOver ?? .5 }], games: log(o.vals), l10: 0, teamOk: true, teamName: o.teamName || 'Timberwolves',
  mid: `nba:${o.player}:${o.k || 'pts'}`, status: 'open', eventId: 'ev-' + (o.team || 'MIN'), verifiedAt: Math.round(NOW / 1000) - 60 });
const ROWS = [row({ player: 'LeBron James', team: 'LAL', opp: 'BOS', teamName: 'Lakers', line: 24.5, pOver: .45, vals: [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24] }),
  row({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, pOver: .48, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] })];
const board = rows => ({ at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, rows, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true });
async function open(B, w, hash, theme = 'night-match') {
  return B.page(w, hash, { tz: TZ, clock: NOW, before: async ctx => {
    if (SHOTS) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());
    await ctx.addInitScript(t => localStorage.setItem('floodlight-theme', t), theme);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(sp === 'nba' ? ROWS : [])) }) });
  } });
}
const match = async (B, w) => { const p = await open(B, w, '#/basketball'); await p.evaluate(() => window.flMC.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 10000 }); await p.waitForTimeout(1500); return p };

(async () => {
  const B = await boot();
  await t('predictions card: L5/L10/L20 chips with counts, the kit grade, an interface edge figure', async () => {
    const p = await open(B, 1280, '#/predictions/edges'); await p.waitForSelector('.pd-pk .pd-pts', { timeout: 15000 });
    // F3-5: a pick is one dense row; L5/L10/L20 and the grade's word open under it
    await p.locator('.pd-pk', { hasText: 'Morant' }).first().locator('[data-pdev]').click(); await p.waitForSelector('.pd-pk .pd-hrc .kit-hr', { timeout: 15000 }); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const c = [...document.querySelectorAll('.pd-pk')].find(x => /Morant/.test(x.textContent));
      return { chips: [...c.querySelectorAll('.pd-hrc .kit-hr')].map(h => h.getAttribute('aria-label')), grade: c.querySelector('.pd-eg .kit-grade')?.textContent,
        edgeFont: getComputedStyle(c.querySelector('.pd-pts .num')).fontFamily, display: getComputedStyle(document.documentElement).getPropertyValue('--font-display'), theme: document.documentElement.dataset.theme } });
    assert.strictEqual(r.chips.length, 3); assert.match(r.chips[0], /^Last 5: \d+%, \d+ of 5/); assert.match(r.chips[1], /^Last 10: 70%, 7 of 10/);
    assert.ok(/^[ABCD]$/.test(r.grade)); // Stadium Gold (the one theme from PR 171) sets the edge in its display face on purpose; other themes use the interface face
    const inDisplay = r.edgeFont.includes(r.display.split(',')[0].trim().replace(/"/g, ''));
    assert.strictEqual(inDisplay, r.theme === 'stadium-gold', `edge face in ${r.theme}: ${r.edgeFont}`);
    await shot(p, 'pred-card-1280', '.pd-pk');
    await p.context().close();
    const q = await open(B, 1280, '#/predictions/edges', 'stadium-gold'); await q.waitForSelector('.pd-pk .pd-pts', { timeout: 15000 });
    const sg = await q.evaluate(() => [getComputedStyle(document.querySelector('.pd-pts .num')).fontFamily, getComputedStyle(document.documentElement).getPropertyValue('--font-display')]);
    // one primary Edge (msg-22): the card's Edge is Floodlight chance minus market chance, the supported edge only in the title
    // v4 (Dec 13): the edge is the prototype's "+N pts" outline button that opens the research; its definition stays in the title
    const ed = await q.evaluate(() => [...document.querySelectorAll('.pd-pk .pd-pts')].slice(0, 6).map(e => [e.getAttribute('aria-label'), e.textContent.trim(), e.title]));
    for (const [l, v, ti] of ed) { assert.match(l, v === 'Research' ? /No market price/ : /Edge [+−]?\d/); if (v !== 'Research') assert.match(ti, /^Edge: (Floodlight chance minus market chance|model estimate minus market estimate)\. Supported edge, used to rank: /) /* W6: a prop's chance is labelled Model estimate, as on Home, the Lab and the Prop Board */ }
    assert.ok(sg[0].includes(sg[1].split(',')[0].trim().replace(/"/g, '')), 'Stadium Gold keeps its display figures: ' + sg.join(' | '));
    await q.context().close();
  });
  await t('match centre: quiet tabs, the accent only under the selected one (v4)', async () => {
    const p = await match(B, 1280);
    const r = await p.evaluate(() => { const as = [...document.querySelectorAll('#flMC [role="tab"]')], acc = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      const cur = as.find(a => a.getAttribute('aria-selected') === 'true'), other = as.find(a => a !== cur);
      const rgb = c => { const d = document.createElement('i'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v };
      return { other: getComputedStyle(other).color, accent: rgb(acc), line: getComputedStyle(cur).borderBottomColor } });
    assert.notStrictEqual(r.other, r.accent, 'inactive links are not in the accent'); assert.strictEqual(r.line, r.accent, 'the active link carries the accent line');
    await shot(p, 'match-1280');
    await p.context().close();
  });
  await t('match centre on a phone: tools on one row, each team\'s follow button on its own team row (v4 Teams tab), nothing clipped, names read out', async () => {
    const p = await match(B, 390); await p.click('[data-gztab="teams"]'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const tops = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().top));
      const vis = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length);
      const inView = e => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth };
      return { tools: tops('.gx-tools .bt'), follow: tops('.gx-follow .cx'), allIn: [...vis('.gx-tools .bt'), ...vis('.gx-follow .cx')].every(inView),
        names: vis('.gx-follow .cx').map(b => b.getAttribute('aria-label') || b.innerText.replace(/\s+/g, ' ').trim()), rows: [...document.querySelectorAll('#flMC .gz-team')].map(li => { const a = li.querySelector('.gz-trow').getBoundingClientRect(), b = li.querySelector('.cx')?.getBoundingClientRect(); return !!b && b.top >= a.top - 1 && b.bottom <= a.bottom + 1 }), share: document.querySelector('.gx-share')?.innerText.trim(), over: document.documentElement.scrollWidth > innerWidth } });
    assert.strictEqual(new Set(r.tools).size, 1, 'tools wrap: ' + r.tools); assert.strictEqual(r.follow.length, 2, 'a follow button for each team'); assert.deepStrictEqual(r.rows, [true, true], 'each follow button sits on its team row');
    assert.ok(r.allIn, 'a button is cut off at the edge'); assert.ok(!r.over);
    assert.ok(r.names.every(n => /^Follow \S/.test(n)), r.names.join('|'));
    await shot(p, 'match-390');
    await p.context().close();
  });
  await done(B);
})();
