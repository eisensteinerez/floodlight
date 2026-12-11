// Home "Today": top plays first (the same ranking as Predictions). The first three are cards
// with the last-10 hit rate as the big number and those games drawn beside it; the other two are rows. Each carries
// Floodlight's chance, the edge and the grade. Under them the record as a strip of figures with its sample said
// plainly (units only when prices were saved), then the featured game, today's games and the Lab in one panel. With no
// play to show there is one panel, not a stack of empty cards. Numbers are drawn at their value (no count-up); nothing clips at 1280 or 390.
// Run: node tests/design/d4_home.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };
const NOW = Date.UTC(2026, 11, 8, 19, 41), H = 36e5, D = 864e5, TZ = 'America/New_York';
const log = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Celtics' : 'Lakers', i % 4 === 0 ? 'BOS' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const row = o => ({ player: o.player, team: o.team || 'MIN', opp: o.opp || 'MEM', k: o.k || 'pts', label: o.label || 'Points', line: o.line ?? 20.5, side: 'over', start: new Date(NOW + 4 * H).toISOString(), photo: '',
  books: ['prizepicks', 'sleeper'], offers: [{ book: 'prizepicks', line: o.line ?? 20.5 }, { book: 'sleeper', line: o.line ?? 20.5, pOver: o.pOver ?? .5 }], games: log(o.vals), l10: 0, teamOk: true, teamName: o.teamName || 'Timberwolves',
  ...(o.edgeMkt != null ? { edgeMkt: o.edgeMkt } : {}),
  mid: `nba:${o.player}:${o.k || 'pts'}`, status: 'open', eventId: 'ev-' + (o.team || 'MIN'), verifiedAt: Math.round(NOW / 1000) - 60 });
const ROWS = [row({ player: 'LeBron James', team: 'LAL', opp: 'BOS', teamName: 'Lakers', line: 24.5, pOver: .45, vals: [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24] }),
  row({ player: 'Anthony Edwards', line: 26.5, pOver: .52, vals: [31, 24, 29, 33, 22, 28, 35, 27, 30, 25, 26, 29] }),
  row({ player: 'Rudy Gobert', k: 'reb', label: 'Rebounds', line: 11.5, pOver: .5, vals: [12, 14, 9, 13, 11, 15, 10, 12, 13, 14, 9, 12] }),
  row({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, pOver: .48, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] }),
  row({ player: 'Jayson Tatum', team: 'BOS', opp: 'LAL', teamName: 'Celtics', line: 27.5, pOver: .57,   /* edge 10: above the NBA minimum of 7 (market.js MIN_EDGE), still the smallest of the five */ vals: [25, 31, 22, 28, 30, 26, 24, 33, 21, 29, 27, 28] })];
const board = rows => ({ at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, rows, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true });
const graded = (won, lost) => [...Array(won + lost)].map((_, i) => ({ key: 'nba:r' + i, sport: 'nba', player: 'P' + i, team: 'NY', opp: 'BOS', k: 'pts', label: 'Points', line: 20.5, side: 'over',
  start: NOW / 1000 - (i + 2) * 86400, ours: .6, market: .52, edge: 8, books: ['prizepicks'], state: i < won ? 'won' : 'lost', result: i < won ? 'won' : 'lost', actual: '25' }));
async function home(B, w, o = {}) {
  const p = await B.page(w, '#/', { tz: TZ, clock: NOW, before: async ctx => {
    if (SHOTS) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());
    await ctx.addInitScript(([t, off]) => { localStorage.setItem('floodlight-theme', t); if (off) localStorage.setItem('fl.homeOff', JSON.stringify(off)) }, [o.theme || 'night-match', o.off || null]);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(sp === 'nba' && !o.none ? o.rows || ROWS : [])) }) });
    await ctx.route(/\/api\/record\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [], upcoming: [] }) }));
    await ctx.route(/\/api\/props\/record\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: o.record || [] }) }));
  } });
  await p.evaluate(() => { window.flPages?.hide?.(); window.flHub.show() });
  await p.waitForSelector(o.none ? '.hm-noplays' : '.hm-play', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1200);
  return p;
}
const clipped = p => p.evaluate(() => [...document.querySelectorAll('.hm-play b, .hm-play small, .hm-play .kit-hr, .hm-rec-big, .hm-rec-k b, .hm-nums .fig')].filter(e => e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis').map(e => e.className + ':' + e.textContent));

(async () => {
  const B = await boot();
  await t('wide: top plays come first, ranked by edge, with chance, edge, L10 and grade; the record keeps game picks and props apart and says its sample', async () => {
    const p = await home(B, 1280, { record: graded(26, 14) });
    const r = await p.evaluate(() => { const sec = document.querySelector('.hm-today'), rows = [...document.querySelectorAll('.hm-play')];
      const first = [...sec.parentElement.children].find(x => !x.matches('header, .hm-stamp, script'));
      return { first: first === sec, n: rows.length, names: rows.map(b => b.querySelector('.hm-play-who b').textContent), l10: rows.map(b => b.querySelector(':is(.hm-bp-rate, .hm-play-h) [aria-label^="Last 10"], .hm-bp-rate[aria-label^="Last 10"]')?.getAttribute('aria-label')),
        grades: rows.map(b => b.querySelector('.kit-grade')?.firstChild?.textContent), edges: rows.map(b => b.querySelector('.hm-bp-edge b')?.textContent ?? null), stats: rows.map(b => [...b.querySelectorAll('.hm-bp-stats small')].map(s => s.textContent)),
        rec: document.querySelector('.hm-rec')?.innerText.replace(/\s+/g, ' '), edgeCard: !!document.querySelector('.hm-c3 .hm-nums, [aria-label^="Best edge"]'), top: sec.getBoundingClientRect().top } });
    assert.ok(r.first, 'Top plays is the first section'); assert.strictEqual(r.n, 5);
    assert.strictEqual(r.names[0], 'Ja Morant');
    // one Edge per card, in whole points (v1.148 review, item 2); the order is the supported edge's, so the shown Edge need not fall
    assert.ok(r.edges.every(e => e == null || /^[+−]?\d+$/.test(e)), r.edges.join()); assert.ok(r.stats.every(x => !x.some(t => /edge/i.test(t))), 'no second edge under the card: ' + JSON.stringify(r.stats));
    assert.ok(r.l10.every(x => /Last 10: \d+%, \d+ of 10/.test(x)), r.l10.join()); assert.ok(r.grades.every(g => /^[ABCD]$/.test(g)));
    assert.match(r.rec, /Game picks – Nothing graded yet/); assert.match(r.rec, /Player props 65% 26–14 of 40 · likely \d+–\d+%/); assert.match(r.rec, /Limited sample/);
    assert.ok(!r.edgeCard, 'the best edge is not repeated in its own card'); assert.ok(r.top < 400, 'top plays start in the first screen: ' + r.top);
    assert.deepStrictEqual(await clipped(p), []);
    await shot(p, 'home-1280');
    await p.context().close();
  });
  await t('all five plays are cards of one kind, three across then two: the last-10 hit rate as the big number, its ten games drawn beside it, L5 and L20 under it', async () => {
    const p = await home(B, 1440, { record: graded(26, 14) });
    const r = await p.evaluate(() => { const cards = [...document.querySelectorAll('.hm-play.hm-bp')], c = cards[0], rate = c.querySelector('.hm-bp-rate'), bars = [...c.querySelectorAll('.hm-mb .kit-bars-svg .bar')];
      const cs = v => { const d = document.createElement('i'); d.style.color = `var(${v})`; document.body.append(d); const x = getComputedStyle(d).color; d.remove(); return x };
      return { n: cards.length, cols: new Set(cards.map(x => Math.round(x.getBoundingClientRect().top))).size, rows: document.querySelectorAll('.hm-play-li').length, same: new Set(cards.map(x => [...x.children].map(k => k.className).join('|'))).size, ws: [...new Set(cards.map(x => Math.round(x.getBoundingClientRect().width)))], hs: [...new Set(cards.map(x => Math.round(x.getBoundingClientRect().height)))], gaps: [Math.round(cards[3].getBoundingClientRect().left - cards[0].getBoundingClientRect().left), Math.round(cards[2].getBoundingClientRect().right - cards[4].getBoundingClientRect().right)], cap: cards.map(x => Math.round(x.querySelector('.hm-bp-rate small').getBoundingClientRect().top - x.querySelector('.hm-bp-rate b').getBoundingClientRect().bottom) >= 0), lab: Math.min(...[...document.querySelectorAll('.hm-mb .kit-bars-svg text')].filter(t => t.textContent.trim()).map(t => t.getBoundingClientRect().height)), labPx: Math.min(...[...document.querySelectorAll('.hm-mb .kit-bars-svg text')].filter(t => t.textContent.trim()).map(t => parseFloat(getComputedStyle(t).fontSize) * (t.ownerSVGElement.getBoundingClientRect().width / t.ownerSVGElement.viewBox.baseVal.width))), big: rate.querySelector('b').textContent, size: parseFloat(getComputedStyle(rate.querySelector('b')).fontSize),
        label: rate.getAttribute('aria-label'), bars: bars.length, over: bars.filter(b => b.classList.contains('o')).length, hitFill: c.querySelector('.hm-mb .bar.o').getAttribute('fill'), pill: c.querySelector('.hm-mb .lnl')?.textContent,
        chips: [...c.querySelectorAll('.hm-bp-stats .kit-hr')].map(x => x.getAttribute('aria-label').split(':')[0]), face: !!c.querySelector('.hm-bp-face'), mbHidden: c.querySelector('.hm-mb').getAttribute('aria-hidden') } });
    assert.strictEqual(r.n, 5); assert.strictEqual(r.cols, 2, 'three cards, then two, at 1440'); assert.strictEqual(r.rows, 0, 'no row variant'); assert.strictEqual(r.same, 1, 'every card has the same parts');
    const W5 = await p.$$eval('.hm-play.hm-bp', cs => cs.map(c => Math.round(c.getBoundingClientRect().width)));
    assert.ok(W5[0] === W5[1] && W5[1] === W5[2] && W5[3] === W5[4] && W5[3] > W5[0], 'three across, then two wider cards that fill the row (v1.148 review, item 1): ' + W5); assert.strictEqual(r.hs.length, 1, 'all five cards are one height: ' + r.hs); assert.ok(Math.abs(r.gaps[0] - r.gaps[1]) <= 2, 'cards four and five sit centred under the first three: ' + r.gaps);
    assert.ok(r.cap.every(Boolean), 'the caption is under the rate on every card'); assert.ok(r.labPx >= 11, 'chart labels (values, opponents, dates) are 11px or more on screen: ' + r.labPx);
    assert.strictEqual(r.big, '70%'); assert.ok(r.size >= 44, 'the hit rate is the big number: ' + r.size); assert.strictEqual(r.label, 'Last 10: 70%, 7 of 10');
    assert.strictEqual(r.bars, 10); assert.strictEqual(r.over, 7, 'seven green bars for 7 of 10'); assert.match(r.hitFill, /^url\(#kb\d+-o\)$/, 'the shared chart, shaded'); assert.ok(r.pill, 'the line with its value');
    assert.deepStrictEqual(r.chips, ['Last 5', 'Last 20']); assert.ok(r.face); assert.strictEqual(r.mbHidden, 'true');
    await shot(p, 'home-1440');
    await p.context().close();
  });
  await t('one clear order: top plays, the record, the featured game, today’s games, the Lab; the name is "Top plays" everywhere', async () => {
    const p = await home(B, 1440, { record: graded(26, 14) });
    const r = await p.evaluate(() => { const rec = document.querySelector('.hm-rec'), y = e => e.getBoundingClientRect().top + scrollY, q = s => document.querySelector(s);
      return { cells: [...rec.querySelectorAll('.hm-rec-k')].map(c => c.dataset.rec), units: rec.querySelector('[data-rec="units"]')?.innerText.replace(/\s+/g, ' '),
        ys: ['.hm-plays', '.hm-rec', '.hm-ftr, .hm-empty', '#hmUp', '.hm-lab'].map(s => q(s) ? Math.round(y(q(s))) : -1), h2: [...document.querySelectorAll('#hub h2')].map(h => h.textContent.trim()),
        text: document.getElementById('hub').innerText, hot: document.querySelectorAll('.hm-lab .hm-lab-hot .hm-tr').length, links: [...document.querySelectorAll('.hm-lab-go')].map(a => a.getAttribute('href') || a.dataset.shell),
        games: document.querySelectorAll('#hmUp .hm-cards > *').length, gamesH: document.getElementById('hmUpH').textContent.trim(), logos: document.querySelectorAll('#hmUp .hm-cards img, #hmUp .hm-cards .fl-mono').length } });
    assert.deepStrictEqual(r.cells.slice(0, 2), ['match', 'prop']); assert.ok(r.cells.includes('units'));
    assert.match(r.units, /Units \+[\d.]+ ROI \+[\d.]+% 1 unit a pick, over 40 priced · Limited sample/);
    assert.ok(r.ys.every(v => v >= 0), 'a block is missing: ' + r.ys); assert.deepStrictEqual(r.ys, [...r.ys].sort((a, b) => a - b), 'order: ' + r.ys);
    assert.deepStrictEqual(r.h2, ['Top plays today', 'Our record', 'Today’s games', 'The Lab'], 'the headings, top to bottom');
    assert.doesNotMatch(r.text, /best plays|Trending props|Transfer wire|Standout lines|in 60 seconds|Good (morning|afternoon|evening)/i);
    assert.ok(r.hot >= 1 && r.hot <= 3, 'running hot rows in the Lab panel: ' + r.hot); assert.deepStrictEqual(r.links, ['#/lab/explorer', '#/lab/trends', 'pred']);
    assert.ok(r.games >= 1 && r.games <= 8, 'games shown: ' + r.games);   // the stand-in feed dates its upcoming games from the real clock, so the count varies assert.match(r.gamesH, /Today’s games/); assert.ok(r.logos >= r.games, 'every game card has its logos');
    await p.context().close();
  });
  for (const w of [1440, 390]) await t(`${w}px no plays and nothing graded: one panel that says when lines go up, then the games and the Lab; no stack of empty cards`, async () => {
    const p = await home(B, w, { none: true, record: [] });
    const r = await p.evaluate(() => { const hub = document.getElementById('hub'), pl = document.querySelector('.hm-pl');
      return { h: pl.querySelector('h2').textContent, text: pl.innerText.replace(/\s+/g, ' '), acts: [...pl.querySelectorAll('.hm-noplays-a .bt')].map(b => b.textContent.trim()),
        empties: [...hub.querySelectorAll('.hm-state, .hm-noplays, .emp')].filter(e => e.getClientRects().length).length, retry: hub.querySelectorAll('[data-hubretry]').length, all: hub.innerText,
        rec: !!document.querySelector('.hm-rec [data-rec="prop"] b'), games: document.querySelectorAll('#hmUp .hm-cards > *').length, lab: !!document.querySelector('.hm-lab #hmAsk'), hot: !!document.querySelector('.hm-lab-hot'),
        over: document.documentElement.scrollWidth > innerWidth } });
    assert.strictEqual(r.h, 'Top plays today'); assert.match(r.text, /No top plays yet/); assert.match(r.text, /Lines usually go up in the morning of game day/);
    assert.deepStrictEqual(r.acts, ['Open the Lab', 'Predictions', 'See tomorrow']);   // v1.140 review: an empty night offers tomorrow's board
    assert.strictEqual(r.empties, 1, 'empty panels on Home: ' + r.empties); assert.strictEqual(r.retry, 0, 'nothing failed, so nothing to try again');
    assert.doesNotMatch(r.all, /No hot reads|No standout|No qualifying markets|Trending props/);
    assert.ok(r.games >= 1, 'the games still show'); assert.ok(r.lab, 'the Lab panel still shows'); assert.ok(!r.hot, 'no empty "running hot" list');
    assert.ok(!r.over, 'the page scrolls sideways'); assert.deepStrictEqual(p.errors, []);
    await shot(p, `home-noplays-${w}`);
    await p.context().close();
  });
  /* msg-21: the block is never an empty box. With no open play it shows the last graded slate from the record, and
     with only a later day's lines open it shows those, named by their date. */
  const SLATE = [...Array(9)].map((_, i) => ({ key: 'nba:s' + i, sport: 'nba', player: 'Player ' + i, team: 'NY', opp: 'BOS', k: 'pts', label: 'Points', line: 20.5, side: 'over',
    start: NOW / 1000 - 86400 + 5 * 3600 + i * 60, ours: .6, market: .52, edge: 8, books: ['prizepicks'], state: i < 6 ? 'won' : 'lost', result: i < 6 ? 'won' : 'lost', actual: String(i < 6 ? 25 : 14) }));
  for (const w of [1440, 390]) await t(`${w}px no open plays, a graded record: the last graded slate as hit and miss cards with its score and date, not an empty box`, async () => {
    const p = await home(B, w, { none: true, record: [...SLATE, ...graded(26, 14)] });
    const r = await p.evaluate(() => { const pl = document.querySelector('.hm-pl'), cards = [...pl.querySelectorAll('.hm-rs')];
      return { h: pl.querySelector('h2').textContent, note: [...pl.querySelectorAll('.hm-pl-day')].map(e => e.textContent).join(' ').replace(/\s+/g, ' '), n: cards.length, words: cards.map(c => c.querySelector('.hm-bp-rate b').textContent), names: cards.map(c => c.querySelector('.hm-play-who b').textContent),
        actual: cards[0]?.querySelector('.hm-bp-rate small').textContent, empty: pl.querySelectorAll('.hm-noplays').length, hs: [...new Set(cards.map(c => Math.round(c.getBoundingClientRect().height)))],
        small: [...pl.querySelectorAll('.hm-rs *, .hm-pl-day')].filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.className + ':' + e.textContent).slice(0, 4), over: document.documentElement.scrollWidth > innerWidth } });
    assert.strictEqual(r.h, 'Last night: 6–3'); assert.match(r.note, /No play is open for today yet, so this is the last graded slate\. 9 player props from Monday, December 7, 6 hit and 3 missed\. Showing 5 of 9, in the record’s order/);
    assert.strictEqual(r.n, 5); assert.ok(r.words.every(x => x === 'Hit' || x === 'Miss')); assert.ok(r.words.includes('Miss'), 'misses are shown, not only hits: ' + r.words); assert.match(r.actual, /Finished with (25|14)/);
    assert.strictEqual(r.empty, 0, 'no empty panel'); assert.strictEqual(r.hs.length, 1, 'result cards are one height'); assert.deepStrictEqual(r.small, []); assert.ok(!r.over); assert.deepStrictEqual(p.errors, []);
    await shot(p, `home-slate-${w}`);
    await p.context().close();
  });
  await t('only tomorrow’s lines are open: they are the top plays, named "tomorrow" with the full date, never "tonight"', async () => {
    const p = await home(B, 1440, { rows: ROWS.map(r => ({ ...r, start: new Date(NOW + 28 * H).toISOString() })), record: graded(26, 14) });
    const r = await p.evaluate(() => { const pl = document.querySelector('.hm-pl'); return { h: pl.querySelector('h2').textContent, note: pl.querySelector('.hm-pl-day')?.textContent, n: pl.querySelectorAll('.hm-bp').length, res: pl.querySelectorAll('.hm-rs').length } });
    assert.strictEqual(r.h, 'Top plays tomorrow'); assert.match(r.note, /^For Wednesday, December 9\. .*earliest open ones\.$/); assert.strictEqual(r.n, 5); assert.strictEqual(r.res, 0);
    await shot(p, 'home-tomorrow-1440');
    await p.context().close();
  });
  await t('numbers are drawn at their value (Erez, Dec 11: no animated counters), on the first draw and every redraw', async () => {
    const p = await home(B, 1280, { record: graded(26, 14) });
    assert.strictEqual(await p.locator('#hub :is([data-n],.fl-cu)').count(), 0, 'nothing is counting');
    assert.strictEqual(await p.locator('.hm-bp-rate b').first().textContent(), '70%');
    const again = await p.evaluate(async () => { window.flHub.show(); await new Promise(r => setTimeout(r, 50)); return document.querySelectorAll('#hub :is([data-n],.fl-cu)').length });
    assert.strictEqual(again, 0, 'a redraw counted');
    const still = await p.evaluate(() => { const el = document.querySelector('.hm-bp-rate b'); window.flMotion.count(el); return { n: el.dataset.n ?? null, cu: el.classList.contains('fl-cu'), text: el.textContent } });
    assert.deepStrictEqual(still, { n: null, cu: false, text: '70%' }, 'with motion allowed, a count call still leaves the number alone');
    await p.context().close();
  });
  await t('phone: the first play is in the first screen, nothing clips or scrolls sideways', async () => {
    const p = await home(B, 390, { record: graded(26, 14) });
    const r = await p.evaluate(() => ({ top: document.querySelector('.hm-play')?.getBoundingClientRect().bottom, over: document.documentElement.scrollWidth > innerWidth }));
    assert.ok(r.top < 844, 'first play below the first screen: ' + r.top); assert.ok(!r.over);
    assert.deepStrictEqual(await clipped(p), []);
    await shot(p, 'home-390');
    await p.context().close();
  });
  await t('a young record shows hits and misses, not a rate; none says so', async () => {
    let p = await home(B, 1280, { record: graded(7, 3) });
    let rec = (await p.innerText('.hm-rec')).replace(/\s+/g, ' ');
    assert.match(rec, /Player props 7–3 hits–misses · a hit rate shows from 25/); assert.doesNotMatch(rec, /%/);
    await p.context().close();
    p = await home(B, 1280, { record: [] });
    assert.match(await p.textContent('.hm-rec'), /No graded picks yet/);
    await p.context().close();
  });
  await t('extras are off until switched on; Top plays can be switched off', async () => {
    const p = await home(B, 1280, { off: ['plays', '+wire', '+standouts'] });
    assert.ok(!(await p.$('.hm-today'))); await p.waitForSelector('[aria-label="Transfer wire"]', { timeout: 8000 });
    assert.ok(await p.$('[aria-label^="Standout"]'), 'standout lines, switched on');
    await p.evaluate(() => document.querySelector('[data-hubmy="edit"]').click()); await p.waitForSelector('[data-hubsec="wire"]');
    const sw = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-hubsec]')].map(i => [i.dataset.hubsec, i.checked])));
    assert.deepStrictEqual(sw, { plays: false, live: true, brief: true, lab: true, back: true, fights: true, wire: true, standouts: true });
    await p.evaluate(() => document.querySelector('[data-hubsec="wire"]').click()); await p.waitForTimeout(200);
    assert.deepStrictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('fl.homeOff'))), ['plays', '+standouts']);
    assert.deepStrictEqual(await clipped(p), []);
    await p.context().close();
  });
  await t('#/home, an old link, opens Home: on a cold load and from another page; never "We can\'t find that page"', async () => {
    const p = await B.page(1280, '#/home', { tz: TZ, clock: NOW }); await p.waitForTimeout(1500);
    const look = () => p.evaluate(() => ({ hub: !!window.flHub.on(), page: window.flPages?.current?.() || '', hash: location.hash, nf: !!document.getElementById('nfH')?.getClientRects().length }));
    assert.deepStrictEqual(await look(), { hub: true, page: '', hash: '', nf: false });
    await p.evaluate(() => { location.hash = '#/predictions' }); await p.waitForTimeout(800);
    assert.strictEqual((await look()).page, 'predictions');
    await p.evaluate(() => { location.hash = '#/home' }); await p.waitForTimeout(800);
    assert.deepStrictEqual(await look(), { hub: true, page: '', hash: '', nf: false });
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await t('game tiles: no purple edge, even for a club whose colour is purple', async () => {
    const p = await home(B, 1440);
    const hues = await p.evaluate(() => [...document.querySelectorAll('.hm-cards .m.mx, .ftr')].flatMap(c => ['--hc', '--ac'].map(k => c.style.getPropertyValue(k).trim())).filter(v => /^#[0-9a-f]{6}$/i.test(v)).map(v => {
      const n = parseInt(v.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < .08) return [v, -1];
      const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [v, Math.round((h * 60 + 360) % 360)] }));
    assert.ok(hues.length >= 2, 'no tile colours to check'); assert.deepStrictEqual(hues.filter(([, h]) => h >= 250 && h <= 335), [], 'a purple tile colour');
    await p.context().close();
  });
  await t('top plays: one per player, zero-heavy "under 0.5" lines give way to lines with real bars, and stats are mixed', async () => {
    const z = (player, vals) => ({ ...row({ player, k: 'goals', label: 'Goals', line: 0.5, pOver: .62, vals }), side: 'under' });
    const rows = [z('Naz Reid', [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), z('Mike Conley', [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), z('Jaden McDaniels', [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]),
      ...ROWS, row({ player: 'Anthony Edwards', k: 'reb', label: 'Rebounds', line: 4.5, pOver: .4, vals: [6, 7, 5, 8, 4, 6, 7, 5, 6, 9, 5, 6] })];
    const p = await home(B, 1440, { rows });
    const r = await p.evaluate(() => ({ names: [...document.querySelectorAll('.hm-play .hm-play-who b')].map(e => e.textContent), picks: [...document.querySelectorAll('.hm-play .hm-play-who small')].map(e => e.textContent),
      zeroCards: [...document.querySelectorAll('.hm-bp')].filter(c => c.querySelectorAll('.bar.z').length > 5).length, foot: document.querySelector('.hm-pl-foot').textContent }));
    assert.equal(r.names.length, 5); assert.equal(new Set(r.names).size, 5, 'one play per player: ' + r.names);
    assert.ok(!r.picks.some(x => /0\.5 goals/.test(x)), 'zero-log lines stay out while five readable plays exist: ' + r.picks);
    assert.equal(r.zeroCards, 0); assert.ok(new Set(r.picks.map(x => x.split(' · ')[0].replace(/^\S+ [\d.]+ /, ''))).size >= 3, 'stats are mixed: ' + r.picks);
    assert.match(r.foot, /One play per player, ranked by supported edge/);
    await p.context().close();
    // with nothing else open, the zero-log lines still show: real plays are never hidden to make room for nothing
    const q = await home(B, 1440, { rows: rows.slice(0, 3) });
    assert.equal(await q.locator('.hm-play').count(), 3);
    await q.context().close();
  });

  await t('cards say who each game was against and when, under the bars; captions are 12px or more', async () => {
    const p = await home(B, 1440);
    const r = await p.evaluate(() => { const px = e => parseFloat(getComputedStyle(e).fontSize), box = e => e.getBoundingClientRect();
      return { ax: [...document.querySelector('.hm-bp .kit-bars-svg').querySelectorAll('text.ax')].map(e => e.textContent),
        small: [...document.querySelectorAll('.hm-plays small, .hm-plays .kit-hr-f, .hm-pl-foot')].filter(e => e.offsetWidth > 1).map(px) } });
    assert.ok(r.ax.some(x => /^(vs |@)?[A-Z]{2,4}$/.test(x)), 'opponent: ' + r.ax); assert.ok(r.ax.some(x => /^\d{1,2}\/\d{1,2}$/.test(x)), 'date: ' + r.ax);
    assert.ok(Math.min(...r.small) >= 12, 'smallest caption ' + Math.min(...r.small));
    assert.deepEqual(await clipped(p), []);
    await p.context().close();
  });

  await t('a return visit draws the top plays from the kept reading at once, says when it was read, and refreshes behind it', async () => {
    const p = await home(B, 1440);
    assert.equal(await p.locator('.hm-bp').count(), 5);
    // kept with flKit.cacheFirst, per reader and plan: a signed-out visitor's copy is never read for an account
    assert.deepStrictEqual(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('fl.cf.home.plays.'))), ['fl.cf.home.plays.anon.free.']);
    let held; const hold = new Promise(r => { held = r });
    await p.route(/\/api\/lab\/board\?sport=/, async r => { await hold; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(new URL(r.request().url()).searchParams.get('sport') === 'nba' ? ROWS.slice(0, 4) : [])) }) });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.flHub?.show); await p.evaluate(() => { window.flPages?.hide?.(); window.flHub.show() });
    await p.waitForSelector('.hm-bp', { timeout: 3000 });
    const r = await p.evaluate(() => ({ skl: document.querySelectorAll('.hm-bp-skl').length, n: document.querySelectorAll('.hm-play').length, stamp: document.querySelector('.hm-pl .hm-stamp')?.textContent || '' }));
    assert.equal(r.skl, 0); assert.equal(r.n, 5); assert.match(r.stamp, /Updated (just now|\d+ (min|h) ago)\. Checking for newer lines/); assert.doesNotMatch(r.stamp, /slow/);
    held(); await p.waitForFunction(() => document.querySelectorAll('.hm-play').length === 4, null, { timeout: 8000 });
    assert.equal(await p.locator('.hm-pl .hm-stamp').count(), 0, 'the note goes once the fresh reading is in');
    await p.context().close();
  });

  await t('a return visit with no open plays draws the kept slate and the kept record at once: no skeleton while the lines and the record are read', async () => {
    const p = await home(B, 1440, { none: true, record: [...SLATE, ...graded(26, 14)] });
    assert.equal(await p.locator('.hm-rs').count(), 5);
    assert.deepStrictEqual(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('fl.home.')).sort()), ['fl.home.rec.anon', 'fl.home.slate.anon']);
    let held; const hold = new Promise(r => { held = r });
    await p.route(/\/api\/lab\/board\?sport=/, async r => { await hold; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board([])) }) });
    await p.route(/\/api\/(props\/)?record\?/, async r => { await hold; r.fallback() });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.flHub?.show); await p.evaluate(() => { window.flPages?.hide?.(); window.flHub.show() });
    await p.waitForSelector('.hm-rs', { timeout: 3000 });
    const r = await p.evaluate(() => ({ skl: [...document.querySelectorAll('.hm-today .skl')].filter(e => e.getClientRects().length).length, h: document.querySelector('.hm-pl h2').textContent, note: document.querySelector('.hm-pl-day').textContent, role: document.querySelector('.hm-pl-day').getAttribute('role'),
      rec: document.querySelector('.hm-rec [data-rec="prop"] b')?.textContent, stamp: document.querySelector('.hm-rec .hm-stamp')?.textContent || '', busy: document.querySelector('.hm-rec').getAttribute('aria-busy') }));
    assert.equal(r.skl, 0, 'no skeleton on a return visit'); assert.equal(r.h, 'Last night: 6–3'); assert.match(r.note, /^Checking for today’s lines\. Until they are in this is the last graded slate/); assert.equal(r.role, 'status');
    assert.ok(r.rec, 'the record’s figures are up'); assert.match(r.stamp, /^As of .*Checking for newer results/); assert.equal(r.busy, 'true');
    held(); await p.waitForFunction(() => !document.querySelector('.hm-rec .hm-stamp') && /No play is open/.test(document.querySelector('.hm-pl-day')?.textContent || ''), null, { timeout: 8000 });
    await p.context().close();
  });

  await t('Stadium Gold only: no purple and no old-theme blue anywhere on Home; blue appears only as a club colour on a game tile', async () => {
    const p = await home(B, 1440, { record: graded(26, 14) });
    const r = await p.evaluate(() => { const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), bad = new Set();
      const rgba = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#0000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] };
      const fam = ([r, g, b, a]) => { if (a < .06) return ''; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, s = d === 0 ? 0 : d / (255 - Math.abs(mx + mn - 255)); if (s < .18 || d < 24) return '';
        let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; return h >= 255 && h < 330 ? 'purple' : h >= 185 && h < 255 ? 'blue' : '' };
      const club = e => !!e.closest('.m.mx, .ftr, .hm-ftr');   // game tiles and the featured game carry the clubs' own colours
      const note = (f, c, e, prop) => { if (f === 'purple' || (f === 'blue' && !club(e))) bad.add(`${f} ${prop} ${c} on ${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).split(/\s+/).slice(0, 2).join('.')}`) };
      for (const e of document.querySelectorAll('body *')) { if (!e.getClientRects().length) continue;
        for (const ps of [null, '::before', '::after']) { const cs = getComputedStyle(e, ps); if (ps && (cs.content === 'none' || cs.content === 'normal')) continue;
          for (const prop of ['color', 'backgroundColor', 'borderTopColor', 'borderLeftColor', 'fill', 'stroke']) { const v = cs[prop]; if (!v || v === 'none' || (/border/.test(prop) && parseFloat(cs[prop.replace('Color', 'Width')]) === 0)) continue; note(fam(rgba(v)), v, e, prop) }
          for (const prop of ['backgroundImage', 'boxShadow']) for (const m of (cs[prop] || '').match(/(rgba?|oklab|oklch|color)\([^()]*(\([^()]*\))?[^()]*\)|#[0-9a-f]{3,8}/gi) || []) note(fam(rgba(m)), m, e, prop) } }
      return { theme: document.documentElement.dataset.theme, bad: [...bad].slice(0, 8) } });
    assert.equal(r.theme, 'stadium-gold'); assert.deepStrictEqual(r.bad, []);
    await p.context().close();
  });
  await t('speed: the opening screen does not move when the stylesheet lands (the page sets its own zero body margin), so its text stays the largest paint', async () => {
    const p = await B.page(412, '#/', { tz: TZ, clock: NOW, before: async ctx => { await ctx.route(/\.css(\?|$)/, r => r.abort()) } });
    const r = await p.evaluate(() => ({ margin: getComputedStyle(document.body).margin, inline: [...document.querySelectorAll('style')].some(s => /body\{margin:0\}/.test(s.textContent)) }));
    assert.equal(r.margin, '0px'); assert.ok(r.inline);
    await p.context().close();
  });

  await t('one Edge per card (Floodlight chance minus the market, whole points) beside the hit rate, Hit rate vs market only in its tooltip, no box without a two-sided price', async () => {
    const rows = ROWS.map((r, i) => i === 3 ? { ...r, edgeMkt: 9.1 } : i === 1 ? { ...r, edgeMkt: -2 } : r);   // Ja Morant +9.1, Anthony Edwards -2, the rest unpriced
    const p = await home(B, 1440, { rows });
    const r = await p.evaluate(() => { const M = window.flMarket, open = window.flFeed.now();
      return [...document.querySelectorAll('.hm-bp')].map(c => { const who = c.querySelector('.hm-play-who b').textContent, pk = open.find(x => x.name === who), e = c.querySelector('.hm-bp-edge'), rate = c.querySelector('.hm-bp-rate b');
        const want = pk ? M.edge(pk) : null;
        return { who, want: want == null ? null : `${want > 0 ? '+' : want < 0 ? '−' : ''}${Math.abs(Math.round(want))}`, hv: pk ? M.hitVsMarket(pk) : null, label: e?.querySelector('small')?.textContent || null, chip: e?.querySelector('b')?.textContent || null, tip: e?.title || '', cls: e?.className || '',
          beside: e ? Math.abs(e.getBoundingClientRect().top - rate.getBoundingClientRect().top) < 40 && e.getBoundingClientRect().left > rate.getBoundingClientRect().right : null,
          stats: [...c.querySelectorAll('.hm-bp-stats small')].map(s => s.textContent) } }) });
    const by = Object.fromEntries(r.map(x => [x.who, x]));
    assert.ok(by['Ja Morant'], 'Ja Morant is a top play'); assert.equal(r[0].who, 'Ja Morant', 'priced lines come first');
    assert.equal(by['Anthony Edwards'], undefined, 'a line the market prices above our hit rate is not a top play');
    for (const x of r) {
      assert.equal(x.chip, x.want, `${x.who}: the box shows flMarket.edge`); if (x.chip == null) continue;
      assert.equal(x.label, 'Edge'); assert.ok(x.beside, 'the box sits beside the hit rate'); assert.match(x.tip, /^Floodlight’s chance minus the market’s chance, in points\./);
      if (x.hv != null) assert.ok(x.tip.includes('Hit rate vs market: '), x.tip); else assert.ok(!x.tip.includes('Hit rate vs market'), x.tip);
      assert.match(x.cls, /^-/.test(x.chip) || x.chip.startsWith('−') ? /is-neg/ : x.chip === '0' ? /hm-bp-edge$/ : /is-pos/);
    }
    assert.match(by['Ja Morant'].tip, /Hit rate vs market: \+9\.1/); assert.ok(r.every(x => !x.stats.some(t => /edge/i.test(t))), 'one edge number per card');
    assert.deepEqual(await clipped(p), []);
    await p.context().close();
  });

  await t('400px phone: the five top plays cards, their chips, the figures row and the game cards fit; nothing clipped, no text under 12px', async () => {
    const p = await home(B, 400, { rows: ROWS.map((r, i) => i < 4 ? { ...r, edgeMkt: 12.5 - i } : r), record: graded(26, 14) });
    const r = await p.evaluate(() => { const vw = innerWidth, vis = e => e.offsetWidth > 1 && e.offsetHeight > 1 && !e.closest('.sr-only') && !e.classList.contains('sr-only');
      const scope = [...document.querySelectorAll('.hm-today, #hmUp, .hm-top')];
      const texts = scope.flatMap(s => [...s.querySelectorAll('*')]).filter(e => vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
      const svgText = scope.flatMap(s => [...s.querySelectorAll('svg text')]).filter(e => e.getBoundingClientRect().width > 0);
      return { over: document.documentElement.scrollWidth > vw,
        small: texts.filter(e => parseFloat(getComputedStyle(e).fontSize) < 12).map(e => `${e.className}:${e.textContent.trim().slice(0, 20)}:${getComputedStyle(e).fontSize}`),
        smallSvg: svgText.filter(e => e.getBoundingClientRect().height < 11).map(e => `${e.getAttribute('class')}:${e.textContent}:${Math.round(e.getBoundingClientRect().height)}`),
        out: scope.flatMap(s => [...s.querySelectorAll('.hm-play, .hm-play *, .hm-cards > *, .hm-cards .m *')]).filter(e => vis(e) && !e.closest('.scroll,.hm-uptabs') && (e.getBoundingClientRect().right > vw + 1 || e.getBoundingClientRect().left < -1)).map(e => e.className).slice(0, 6),
        cut: scope.flatMap(s => [...s.querySelectorAll('.hm-bp-edge *, .hm-play-f *, .kit-hr, .kit-hr *, .hm-bp-rate *')]).filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline').map(e => e.className + ':' + e.textContent.trim()).slice(0, 6),
        cards: document.querySelectorAll('.hm-bp').length, cmd: (c => c ? c.getBoundingClientRect().height < 60 && c.getBoundingClientRect().right <= innerWidth && (c.scrollWidth <= c.clientWidth + 1 || (getComputedStyle(c).overflowX === 'auto' && c.classList.contains('more-r'))) : null)(document.querySelector('.hm-cmd')), chips: document.querySelectorAll('.hm-bp-edge').length, priced: [...document.querySelectorAll('.hm-bp')].filter(c => { const pk = window.flFeed.now().find(x => x.name === c.querySelector('.hm-play-who b').textContent); return pk && window.flMarket.edge(pk) != null }).length, games: document.querySelectorAll('#hmUp .hm-cards > *').length,
        } });
    assert.equal(r.cards, 5); assert.equal(r.chips, r.priced, 'one Edge box on each card with a two-sided price'); assert.equal(r.cmd, true, 'the figures row (live, games today, best prediction) is one line inside the screen; when it is longer it scrolls and fades at the edge'); assert.ok(r.games >= 1);
    assert.equal(r.over, false, 'no sideways scroll'); assert.deepEqual(r.out, [], 'nothing runs off the screen'); assert.deepEqual(r.cut, [], 'no figure or chip is cut');
    assert.deepEqual(r.small, [], 'text under 12px'); assert.deepEqual(r.smallSvg, [], 'chart text under 12px');
    await p.context().close();
  });

  await t('with market edges on the board, top plays follow the Prop Board’s Edge order (boardcore sort), positive edges only; a tiny edge is not first', async () => {
    // model edge (pOver) and market edge disagree on purpose: Tatum has the smallest model edge and the largest market edge
    const em = { 'Jayson Tatum': 14.2, 'Rudy Gobert': 9.5, 'LeBron James': 6.1, 'Ja Morant': 0.1, 'Anthony Edwards': -3 };
    // the market edge is per side since the props edge score (edge.js reads bySide[lean]; an over-side edge is not an
    // under pick's edge), so each row carries it for whichever side the reading leans
    const rows = ROWS.map(r => ({ ...r, edgeMkt: em[r.player], bySide: { over: { edgeMkt: em[r.player] }, under: { edgeMkt: em[r.player] } } }));
    const p = await home(B, 1440, { rows });
    const r = await p.evaluate(() => { const BC = window.flBoardCore, open = window.flFeed.now();
      const M = window.flMarket, sg = v => v == null ? null : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))}`;
      return { names: [...document.querySelectorAll('.hm-play .hm-play-who b')].map(e => e.textContent), chips: [...document.querySelectorAll('.hm-bp')].map(c => c.querySelector('.hm-bp-edge b')?.textContent ?? null),
        want: [...document.querySelectorAll('.hm-bp')].map(c => sg(M.edge(open.find(x => x.name === c.querySelector('.hm-play-who b').textContent)))),
        board: BC.sort(BC.rows(open), 'edge').filter(x => x.edgeM > 0 && !(typeof x.p.sedge === 'number' && x.p.sedge <= 0)).map(x => x.name), foot: document.querySelector('.hm-pl-foot').textContent } });
    // Morant's +0.1 against the market leaves a supported edge of 0, so it is not a Top play (msg-21, home.js edgePool)
    assert.deepEqual(r.names, ['Jayson Tatum', 'Rudy Gobert', 'LeBron James']); assert.deepEqual(r.names, r.board, 'the same order as the Prop Board’s Edge sort');
    assert.deepEqual(r.chips, r.want, 'each card shows its own Edge (flMarket.edge), not the hit rate vs market'); assert.match(r.foot, /Prop Board’s Edge order/);
    await p.context().close();
  });

  await t('speed: a redraw keeps every piece that did not change (same card, same chart), and nothing on the first phone screen moves while Home loads', async () => {
    const p = await B.page(400, '#/', { tz: TZ, clock: NOW, before: async ctx => {
      await ctx.addInitScript(() => { localStorage.setItem('floodlight-theme', 'stadium-gold'); window.__cls = [];
        new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls.push([+e.value.toFixed(4), (e.sources || []).map(x => x.node?.className || x.node?.nodeName || '').join('/')]) }).observe({ type: 'layout-shift', buffered: true }) });
      await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(sp === 'nba' ? ROWS : [])) }) });
      await ctx.route(/\/api\/record\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [], upcoming: [] }) }));
      await ctx.route(/\/api\/props\/record\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [] }) })) } });
    await p.waitForSelector('.hm-bp', { timeout: 15000 }); await p.waitForTimeout(2500);
    const shifts = await p.evaluate(() => window.__cls), total = shifts.reduce((a, x) => a + x[0], 0);
    assert.ok(total < 0.05, `layout shift while Home loads: ${total.toFixed(3)} ${JSON.stringify(shifts)}`);
    await p.evaluate(() => { const c = document.querySelectorAll('.hm-bp'); window.__card = c[0]; window.__svg = c[0].querySelector('svg.kit-bars-svg'); window.__last = c[4]; window.__head = document.querySelector('#hub .hm-head h1') });
    await p.evaluate(() => { document.dispatchEvent(new CustomEvent('fl:record')); document.dispatchEvent(new CustomEvent('fl:recent')) }); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const c = document.querySelectorAll('.hm-bp'); return { card: c[0] === window.__card, svg: c[0].querySelector('svg.kit-bars-svg') === window.__svg, last: c[4] === window.__last, head: document.querySelector('#hub .hm-head h1') === window.__head, n: c.length, lists: document.querySelectorAll('.hm-plays').length } });
    assert.deepEqual(r, { card: true, svg: true, last: true, head: true, n: 5, lists: 1 }, 'two redraws later the cards, their charts and the title are the same elements');
    // a real change still shows: another day replaces the page's content
    await p.click('.hm-days [data-hubday="1"]'); await p.waitForFunction(() => document.querySelector('#hub .hm-head h1') && !/today|tonight/i.test(document.querySelector('#hub .hm-head h1').textContent), null, { timeout: 5000 });
    await p.context().close();
  });

  await t('speed: the page itself carries Home’s title for the first paint, only on the Home address', async () => {
    const html = await (await fetch(B.base)).text();
    assert.match(html, /id="flSpHome"/); assert.match(html, /getElementById\('flSpHome'\)/);
    const p = await B.page(400, '#/', { tz: TZ, clock: NOW });
    const run = hash => p.evaluate(h => { const d = document.createElement('div'); d.innerHTML = '<div class="sp-main"><div id="flSpHome" hidden></div></div>'; const n = d.querySelector('#flSpHome');
      const src = [...document.scripts].map(s => s.textContent).find(x => x.includes("getElementById('flSpHome')")); if (!src) return 'no script';
      const real = document.getElementById; document.getElementById = id => id === 'flSpHome' ? n : real.call(document, id); const was = location.hash;
      try { history.replaceState(null, '', location.pathname + h); new Function(src)() } finally { document.getElementById = real; history.replaceState(null, '', location.pathname + was) }
      return n.hidden ? '' : n.textContent }, hash);
    assert.match(await run(''), /^Today.*\d/, 'Home: the title and the date'); assert.match(await run('#/'), /^Today/); assert.equal(await run('#/lab'), '', 'another page: nothing');
    await p.context().close();
  });

  await t('phone 400px: the sport row scrolls sideways, fades at the edge with more to see, and any pill can be brought fully into the clear', async () => {
    const p = await B.page(400, '#/', { tz: TZ, clock: NOW, before: async ctx => { await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')) } });
    await p.waitForSelector('.tb-sports.more-r', { timeout: 15000 });
    const r = await p.evaluate(async () => { const row = document.querySelector('.tb-sports'), cs = getComputedStyle(row), box = [...row.children].find(b => /Boxing/.test(b.textContent));
      const first = { scrolls: row.scrollWidth > row.clientWidth + 40, overflow: cs.overflowX, mask: cs.maskImage || cs.webkitMaskImage };
      box.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'instant' }); await new Promise(f => setTimeout(f, 400));   // pills snap by their left edge
      const R = row.getBoundingClientRect(), b = box.getBoundingClientRect();
      return { ...first, clear: b.left >= R.left + 32 && b.right <= R.right - 72, cls: row.className, page: document.documentElement.scrollWidth <= innerWidth } });
    assert.ok(r.scrolls); assert.match(r.overflow, /auto|scroll/); assert.match(r.mask, /72px/, 'a 72px fade on the right while there is more that way'); assert.ok(r.clear, 'Boxing sits clear of the fade after it is scrolled to'); assert.ok(r.page, 'the page itself does not scroll sideways');
    await p.context().close();
  });

  await done(B);
})();
