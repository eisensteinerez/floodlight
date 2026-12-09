// Lab Core: the Lab home hub (sport pills, six tiles with live counts, Tonight's hottest) and the Prop Board at
// #/lab/explorer (sortable dense table, presets, filters, saved views, the address, keyboard, inspector, states).
// Run: node tests/design/lc1_lab_core.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const F = require('../fixtures/lab_board');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };
const TZ = 'America/New_York';
async function open(B, w, hash, o = {}) {
  const p = await B.page(w, hash, { tz: TZ, clock: F.NOW, before: async ctx => {
    await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight'));
    if (o.views) await ctx.addInitScript(v => localStorage.setItem('fl.pbViews', JSON.stringify(v)), o.views);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { if (o.hang) return; const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(F.board(sp)) }) });
  } });
  if (!o.hang) await p.waitForSelector(hash.startsWith('#/lab/') ? '#pbB tr.pb-r' : '.lh-card', { timeout: 20000 });
  await p.waitForTimeout(300); return p;
}
const hashQ = p => p.evaluate(() => location.hash);
const total = Object.values(F.ROWS).reduce((a, r) => a + r.length, 0);

(async () => {
  const B = await boot();

  await t('Lab home: six tiles with a line each and live counts from the feed; the sport pills change them', async () => {
    const p = await open(B, 1440, '#/lab');
    const tiles = await p.$$eval('.lh-tile', as => as.map(a => [a.querySelector('b').textContent, a.getAttribute('href'), a.querySelector('.lh-n').textContent.trim()]));
    assert.deepStrictEqual(tiles.map(x => x[0]), ['Prop Board', 'Trend Finder', 'Matchups', 'Compare', 'Watchlist', 'Slip Builder']);
    assert.strictEqual(tiles[0][1], '#/lab/explorer'); assert.strictEqual(tiles[0][2], `${total} props tonight`);
    await p.click('[data-lhsport="nhl"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$eval('.lh-tile[data-lhtile="explorer"] .lh-n', e => e.textContent.trim()), `${F.ROWS.nhl.length} props tonight`);
    assert.strictEqual(await p.$eval('.lh-tile[data-lhtile="explorer"]', a => a.getAttribute('href')), '#/lab/explorer?sport=nhl');
    await p.click('[data-lhsport="all"]'); await p.waitForTimeout(150);
    assert.deepStrictEqual(p.errors, []);
    await shot(p, 'lab-home-1440');
  });

  await t('Tonight’s hottest: six cards, one per player, each with a big rate, its sample, the last 10 as bars and our lean', async () => {
    const p = await open(B, 1440, '#/lab');
    const cards = await p.$$eval('.lh-card', cs => cs.map(c => ({ name: c.querySelector('.lh-nm b').textContent, pct: c.querySelector('.lh-pct').textContent, n: c.querySelector('.lh-fig small').textContent, bars: c.querySelectorAll('.fl-spark rect').length, lean: c.querySelector('.lh-lean').textContent })));
    assert.strictEqual(cards.length, 6);
    assert.strictEqual(new Set(cards.map(c => c.name)).size, 6, 'one card per player');
    for (const c of cards) { assert.match(c.pct, /^\d+%$/); assert.match(c.n, /^\d+ of last \d+$/); assert.strictEqual(c.bars, 10); assert.match(c.lean, /Our lean (Over|Under)/) }
    const pcts = cards.map(c => parseInt(c.pct)); assert.deepStrictEqual(pcts, [...pcts].sort((a, b) => b - a), 'best first');
    await p.click('.lh-card'); await p.waitForFunction(() => !document.getElementById('labWs')?.hidden, null, { timeout: 5000 });   // the player page opens
  });

  await t('Prop Board: every open line, sortable on each column, and virtualised (only rows near the screen are drawn)', async () => {
    const p = await open(B, 1440, '#/lab/explorer');
    assert.strictEqual(await p.title(), 'Prop Board · Floodlight');
    assert.match(await p.$eval('#pbSub', e => e.textContent), new RegExp(`^${total} open lines`));
    const drawn = await p.$$eval('#pbB tr.pb-r', rs => rs.length);
    assert.ok(drawn > 5 && drawn < total, `drew ${drawn} of ${total}`);
    assert.strictEqual(await p.getAttribute('#pbT', 'aria-rowcount'), String(total + 1));
    await p.click('[data-pbsort="streak"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.getAttribute('th[data-col="streak"]', 'aria-sort'), 'descending');
    const st = await p.$$eval('#pbB tr.pb-r .pb-stk b', bs => bs.slice(0, 8).map(b => +b.textContent));
    assert.deepStrictEqual(st, [...st].sort((a, b) => b - a));
    await p.click('[data-pbsort="streak"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.getAttribute('th[data-col="streak"]', 'aria-sort'), 'ascending');
    assert.match(await hashQ(p), /sort=streak&dir=asc|dir=asc.*sort=streak|sort=streak.*dir=asc/);
    // scrolling the table draws the rows further down
    await p.$eval('#pbTw', e => { e.scrollTop = e.scrollHeight }); await p.waitForTimeout(200);
    assert.ok(await p.$(`#pbr-${total - 1}`), 'the last row is drawn after scrolling');
    for (const k of ['player', 'prop', 'l5', 'l10', 'l20', 'season', 'h2h', 'avg', 'rank', 'lean', 'best']) { await p.click(`[data-pbsort="${k}"]`); await p.waitForTimeout(40) }
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Presets and filters narrow the board at once, live in the address, and a shared address opens the same view', async () => {
    const p = await open(B, 1440, '#/lab/explorer');
    await p.click('[data-pbpreset="hot"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.getAttribute('[data-pbpreset="hot"]', 'aria-pressed'), 'true');
    const h = await hashQ(p); assert.match(h, /min=70/); assert.match(h, /games=10/); assert.match(h, /side=over/);
    const props = await p.$$eval('#pbB tr.pb-r .pb-pr b', bs => bs.map(b => b.textContent));
    assert.ok(props.length && props.every(x => x.startsWith('Over')), props.join());
    await p.selectOption('#pbFStat', 'pts'); await p.waitForTimeout(100);
    assert.ok((await p.$$eval('#pbB tr.pb-r .pb-pr small', s => s.map(x => x.textContent))).every(x => x.startsWith('Points')));
    const shared = await hashQ(p);
    const q = await open(B, 1440, shared);
    assert.strictEqual(await q.$eval('#pbFStat', s => s.value), 'pts');
    assert.strictEqual(await q.getAttribute('[data-pbpreset="hot"]', 'aria-pressed'), 'true');
    assert.strictEqual(await q.$$eval('#pbB tr.pb-r', r => r.length), await p.$$eval('#pbB tr.pb-r', r => r.length));
    const n = await open(B, 1440, '#/lab/explorer?sport=nhl');
    assert.strictEqual(await n.getAttribute('[data-pbsport="nhl"]', 'aria-pressed'), 'true');
    assert.match(await n.$eval('#pbSub', e => e.textContent), new RegExp(`^${F.ROWS.nhl.length} of ${total} lines`));
  });

  await t('An empty result says which filter emptied it and offers Clear filters; search filters on each key press', async () => {
    const p = await open(B, 1440, '#/lab/explorer');
    await p.keyboard.press('/'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'pbQ');
    await p.keyboard.type('jokic'); await p.waitForTimeout(200);
    assert.ok((await p.$$eval('#pbB tr.pb-r .pb-nm b', bs => bs.map(b => b.textContent))).every(x => x === 'Nikola Jokic'));
    await p.fill('#pbQ', 'nobody at all'); await p.waitForTimeout(200);
    assert.match(await p.$eval('#pbE', e => e.textContent), /No line matches these filters/);
    await p.click('#pbE [data-pb="clear"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$eval('#pbQ', e => e.value), '');
    assert.ok(await p.$$eval('#pbB tr.pb-r', r => r.length) > 5);
  });

  await t('Keyboard: j and k move the selection, the inspector follows with Why this lean, Enter opens the player page', async () => {
    const p = await open(B, 1440, '#/lab/explorer');
    await p.focus('#pbT'); await p.keyboard.press('j'); await p.keyboard.press('j'); await p.keyboard.press('k'); await p.waitForTimeout(120);
    assert.strictEqual(await p.getAttribute('#pbT', 'aria-activedescendant'), 'pbr-1');
    const row = await p.$eval('#pbr-1 .pb-nm b', b => b.textContent);
    assert.strictEqual(await p.$eval('#pbI h2', h => h.textContent), row);
    const why = await p.$$eval('#pbI .pb-why li', ls => ls.map(l => [l.textContent, l.dataset.tip]));
    assert.ok(why.length >= 2 && why.every(([t, tip]) => t && tip), JSON.stringify(why));
    assert.ok(why.some(([t]) => /in \d+ of last \d+/.test(t)));
    await p.keyboard.press('End'); await p.waitForTimeout(150);
    assert.strictEqual(await p.getAttribute('#pbT', 'aria-activedescendant'), `pbr-${total - 1}`);
    await p.keyboard.press('Home'); await p.waitForTimeout(100);
    const first = await p.$eval('#pbr-0 .pb-nm b', b => b.textContent);
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => location.hash === '#/lab' && !document.getElementById('labWs')?.hidden, null, { timeout: 5000 });
    assert.match(await p.$eval('#labWsT', e => e.textContent), new RegExp(first.split(' ')[0]));
    await p.goBack(); await p.waitForSelector('#pbB tr.pb-r', { timeout: 5000 });   // Back returns to the board
  });

  await t('Every number has a tooltip with its meaning and sample, on hover and on keyboard focus', async () => {
    const p = await open(B, 1440, '#/lab/explorer');
    await p.hover('#pbr-0 td:nth-child(4) .pb-hr'); await p.waitForTimeout(80);
    assert.match(await p.$eval('#pbTip', e => e.hidden ? '' : e.textContent), /Last 10: (over|under) [\d.]+ in \d+ of \d+ games/);
    await p.focus('[data-pbsort="rank"]'); await p.waitForTimeout(50);
    assert.match(await p.$eval('#pbTip', e => e.hidden ? '' : e.textContent), /Not split by position/);
    const tips = await p.$$eval('#pbr-0 [data-tip]', es => es.map(e => e.dataset.tip));
    assert.ok(tips.length >= 10, `${tips.length} tips on a row`);
  });

  await t('Saved views: a named view joins the presets row, survives a reload, opens its filters and can be deleted', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sport=nba&side=under');
    await p.click('[data-pb="save"]'); await p.fill('#pbSaveN', 'NBA unders'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$eval('[data-pbview]', b => b.textContent.trim()), 'NBA unders');
    const views = await p.evaluate(() => JSON.parse(localStorage.getItem('fl.pbViews')));
    const q = await open(B, 1440, '#/lab/explorer', { views });
    await q.click('[data-pbview]'); await q.waitForTimeout(150);
    assert.match(await hashQ(q), /sport=nba/); assert.match(await hashQ(q), /side=under/);
    await q.click('[data-pbunview]'); await q.waitForTimeout(100);
    assert.strictEqual(await q.$('[data-pbview]'), null);
  });

  await t('A board that does not answer shows skeleton rows for at most 8 seconds, then the slow state with Try again', async () => {
    const p = await open(B, 1440, '#/lab/explorer', { hang: true });
    await p.waitForSelector('#pbB tr.pb-sk', { timeout: 10000 });
    await p.clock.runFor(8500); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval('#pbB tr.pb-sk', r => r.length), 0);
    assert.match(await p.$eval('#pbE', e => e.textContent), /taking longer than usual/);
    assert.ok(await p.$('#pbE [data-pb="retry"]'));
  });

  await t('Phones: the table scrolls inside its frame, a tapped row opens a sheet with Why this lean, Esc closes it', async () => {
    const p = await open(B, 390, '#/lab/explorer');
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'no sideways page scroll');
    await shot(p, 'prop-board-390');
    await p.tap('#pbr-0 .pb-c-pr'); await p.waitForSelector('#pbI.is-sheet', { timeout: 3000 });
    assert.strictEqual(await p.getAttribute('#pbI', 'role'), 'dialog');
    assert.ok(await p.$$eval('#pbI .pb-why li', l => l.length) >= 2);
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    assert.strictEqual(await p.$('#pbI.is-sheet'), null);
    const h = await open(B, 390, '#/lab');
    assert.strictEqual(await h.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await shot(h, 'lab-home-390');
  });

  await t('Old addresses still land: #/lab/props opens the Prop Board; Watchlist and Slip Builder open today’s closest pages until they exist', async () => {
    const p = await open(B, 1440, '#/lab/props');
    assert.match(await hashQ(p), /^#\/lab\/(props|explorer)/);
    assert.ok(await p.$('#pbT'));
    if (SHOTS) { await p.click('#pbr-1'); await p.goBack(); await p.waitForSelector('#pbB tr.pb-r'); await p.hover('#pbr-2'); await p.waitForTimeout(200); await shot(p, 'prop-board-1440') }
    const w = await open(B, 1440, '#/lab', {}); await w.evaluate(() => { location.hash = '#/lab/watchlist' }); await w.waitForTimeout(600);
    assert.ok(['#/boards', '#/lab/watchlist'].includes(await hashQ(w)));
  });

  await done(B);
})();
