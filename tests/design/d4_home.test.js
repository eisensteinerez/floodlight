// Home "Today" as a research dashboard (redesign v2, Dec 12). Under the title and the matchup strip, a main column and a
// right rail. Main: Top plays first, one featured play with the pick as its headline; the record on the line ("7 of 10")
// with its last ten games as a mini bar graph, Floodlight's model estimate and the Edge, each labelled apart; one reason
// it leads; Open research and Save. The next four as ranked rows (portrait, player, matchup, pick, last ten as a mini
// graph, L5/L10/L20 with samples, a star), then "More of the slate" in the same rows, then today's games by league.
// Rail: Watchlist, Recent trends, injuries (only when there are any), Our record with its sample said plainly (units
// only when prices were saved), Research tools. With no play to show there is one panel, not a stack of empty cards.
// No grades and no counting numbers; nothing clips at 1280 or 390.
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
  await p.waitForSelector(o.none ? '.hm-noplays, .hm-rs' : '.hm-ft', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1200);
  return p;
}
const clipped = p => p.evaluate(() => [...document.querySelectorAll('.hm-ft :is(b, small, dt, dd, span, p), .hm-pr :is(b, span, p, small), .hm-rec-big, .hm-rec-k b, .hm-nums .fig')].filter(e => !e.closest('.sr-only') && !e.closest('svg') && e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis').map(e => e.className + ':' + e.textContent));   // the mini graphs are tested with the chart

(async () => {
  const B = await boot();
  await t('wide: top plays come first in the main column: one featured play and the next four as ranked rows under it, the rail beside; no grades; the record keeps game picks and props apart and says its sample', async () => {
    const p = await home(B, 1280, { record: graded(26, 14) });
    const r = await p.evaluate(() => { const sec = document.querySelector('.hm-today'), ft = sec.querySelector('.hm-ft'), rows = [...sec.querySelectorAll('.hm-rk')], box = e => e.getBoundingClientRect(), rail = document.querySelector('.hm-rail');
      const first = document.querySelector('.hm-main > .hm-mod');
      return { first: first?.contains(sec), ft: !!ft, n: rows.length, name: ft?.querySelector('.hm-ft-name')?.textContent, names: rows.map(x => x.querySelector('.hm-rk-name').textContent), ranks: rows.map(x => x.querySelector('.hm-rk-n').textContent),
        beside: !!(ft && rows.length && rail) && box(rows[0]).top >= box(ft).bottom && box(rail).left >= box(ft).right && Math.abs(box(rail).top - box(sec).top) < 60 && !!rail.querySelector('.hm-rec'), grades: sec.querySelectorAll('.kit-grade').length,
        rec: document.querySelector('.hm-rec')?.innerText.replace(/\s+/g, ' '), edgeCard: !!document.querySelector('.hm-c3 .hm-nums, [aria-label^="Best edge"]'), top: sec.getBoundingClientRect().top } });
    assert.ok(r.first, 'Top plays is the first section'); assert.ok(r.ft, 'a featured play'); assert.strictEqual(r.n, 4, 'four ranked rows');
    assert.strictEqual(r.name, 'Ja Morant'); assert.deepStrictEqual(r.ranks, ['2', '3', '4', '5']); assert.strictEqual(new Set([r.name, ...r.names]).size, 5, 'five players');
    assert.ok(r.beside, 'the ranked rows sit under the featured play; the rail, with the record, beside the main column'); assert.strictEqual(r.grades, 0, 'no letter grades');
    assert.match(r.rec, /Game picks – Nothing graded yet/); assert.match(r.rec, /Player props 65% 26–14 of 40 · likely \d+–\d+%/); assert.match(r.rec, /Limited sample/);
    assert.ok(!r.edgeCard, 'the best edge is not repeated in its own card'); assert.ok(r.top < 400, 'top plays start in the first screen: ' + r.top);
    assert.deepStrictEqual(await clipped(p), []);
    await shot(p, 'home-1280');
    await p.context().close();
  });
  // premium v3 (brief 9.5, Dec 13): the player now leads the card (the name is its largest text, the statistic under it, its
  // words kept together with no-break spaces); each figure appears once, so the share no longer repeats "over 7.5" and the
  // reason names the ranking instead of restating the numbers
  await t('the featured play: the player leads, then the statistic; the record on the line, the model and the edge are labelled apart; one reason; Open research and Save; the rows keep to rank, player, game, pick, last ten and L5/L10/L20', async () => {
    const p = await home(B, 1440, { record: graded(26, 14) });
    const r = await p.evaluate(() => { const ft = document.querySelector('.hm-ft'), px = e => parseFloat(getComputedStyle(e).fontSize), q = s => ft.querySelector(s), sel = q('.hm-ft-sel'), nm = q('.hm-ft-name'), tx = e => e.textContent.replace(/\u00a0/g, ' ').replace(/\u2011/g, '-');
      const figs = [...ft.querySelectorAll('.hm-fig')].map(f => ({ k: f.querySelector('dt').textContent, v: f.querySelector('.hm-fig-v').textContent.replace(/\s+/g, ' ').trim(), s: f.querySelector('.hm-fig-s')?.textContent.replace(/\s+/g, ' ').trim() || '' }));
      const big = Math.max(...[...ft.querySelectorAll('*')].filter(e => e !== nm && !nm.contains(e) && !e.closest('.sr-only, [aria-hidden="true"]') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(px));
      const marks = [...ft.querySelectorAll('.hm-fig-oc svg.flm path.flm-hit, .hm-fig-oc svg.flm path.flm-miss')];
      const spans = e => [...e.children].filter(x => x.tagName === 'SPAN' && !x.classList.contains('hm-ft-w')).map(x => x.textContent.trim()).join(' · ');
      return { sel: tx(sel), selPx: px(sel), nmPx: px(nm), big, figs, why: q('.hm-ft-why')?.textContent, meta: spans(q('.hm-ft-m')), tag: q('.hm-tm')?.textContent, pt: !!q('.hm-ft-vis .hm-ft-ini'), selAfter: nm.getBoundingClientRect().bottom <= sel.getBoundingClientRect().top,
        marks: marks.length, hits: marks.filter(m => m.classList.contains('flm-hit')).length, go: [...ft.querySelectorAll('[data-hublab]')].map(b => b.textContent.trim()),
        save: q('.hm-save')?.getAttribute('aria-pressed'), saveText: q('.hm-save')?.textContent, src: q('.hm-ft-src')?.textContent,
        rows: [...document.querySelectorAll('.hm-rk')].map(x => ({ sel: x.querySelector('.hm-rk-sel').textContent, meta: x.querySelector('.hm-rk-m') ? spans(x.querySelector('.hm-rk-m')) : '', marks: x.querySelectorAll('.hm-pr-mini svg.flm path.flm-hit, .hm-pr-mini svg.flm path.flm-miss').length,
          rates: [...x.querySelectorAll('.hm-pr-rates .hm-r')].map(c => c.dataset.k + ' ' + c.innerText.replace(/\s+/g, ' ').trim()), extra: x.querySelectorAll('.hm-fig, .kit-grade, .kit-hr').length, pt: !!x.querySelector('.hm-pt'),
          star: x.querySelector('.hm-star')?.getAttribute('aria-pressed') })) } });
    assert.strictEqual(r.sel, 'Over 7.5 assists', 'the statistic, in words');
    assert.ok(r.nmPx > r.big, `the player is the largest text on the card (${r.nmPx}px against ${r.big}px)`); assert.ok(r.selAfter, 'the statistic sits under the name');
    assert.deepStrictEqual(r.figs.map(f => f.k), ['Last 10 games', 'Model estimate', 'Edge'], 'history, the model and the edge, each with its own label');
    const [hist, model, edge] = r.figs;
    assert.match(hist.v, /^\d+ of 10$/, 'the record as "7 of 10"'); assert.match(hist.s, /^\d+%( L5 \d+\/\d+)?( L20 \d+\/\d+)?$/, 'the share second, then L5 and L20, without repeating the line: ' + hist.s);
    assert.strictEqual(r.marks, 10, 'ten bars in the last-ten graph'); assert.strictEqual(r.hits, +hist.v.split(' ')[0], 'one cleared bar per game that cleared the line');
    assert.match(model.v, /^\d+%$/); assert.strictEqual(model.s, 'chance of the over tonight', 'the model is the chance; the hit rate never is');
    assert.match(edge.v, /^[+−]\d+ pts$/, 'the edge with its unit'); assert.match(edge.s, /^vs the market’s \d+%$/, 'and what it is measured against');
    assert.strictEqual(+edge.v.replace('−', '-').split(' ')[0], +model.v.slice(0, -1) - +edge.s.match(/(\d+)%/)[1], 'Edge is the model minus the market');
    // fix round (one Edge): with a market price the ranking is said once, in the footnote, so no "Why it leads" line
    assert.doesNotMatch(r.why || '', /Why it leads/, r.why);
    assert.ok(r.pt, 'a portrait panel (initials when there is no photo)'); assert.strictEqual(r.tag, 'MEM'); assert.match(r.meta, /(vs|@) MIN · \d{1,2}:\d{2}\s?PM$/);   // R2: flFmt.vs, never "v" or "at"
    assert.deepStrictEqual(r.go, ['Open research'], 'one action'); assert.strictEqual(r.save, 'false'); assert.match(r.saveText, /^Watch: Ja Morant, Over 7\.5 assists$/);   // fix round: the star is Watch (the watchlist)
    assert.match(r.src, /^Line from PrizePicks and Sleeper, checked \d{1,2}:\d{2}\s?PM$/);
    assert.strictEqual(r.rows.length, 4);
    for (const x of r.rows) { assert.match(x.sel, /^(Over|Under) [\d.]+ \w+/); assert.match(x.meta, /^[A-Z]{2,4} (vs|@) [A-Z]{2,4} · \d{1,2}:\d{2}\s?PM$/); assert.strictEqual(x.marks, 10);
      assert.strictEqual(x.rates.length, 3); x.rates.forEach((c, i) => assert.match(c, new RegExp(`^L${[5, 10, 20][i]} (\\d+% \\d+\\/\\d+|– none)$`), 'each window with its sample: ' + c));
      assert.strictEqual(x.extra, 0, 'the rows do not repeat the featured figures'); assert.ok(x.pt); assert.strictEqual(x.star, 'false', 'a star to follow it') }
    await shot(p, 'home-1440');
    await p.context().close();
  });
  // fix round (item 9, simplification report rec. 13): the rest of the slate moved to the rail (it balances the page at
  // 1440), and the list of today's games, Recent trends and Research tools became extras (they repeated the strip,
  // Top plays and the Lab's tabs). The order checks follow.
  await t('one clear order: the main column runs top plays; the rail runs the rest of the slate, watchlist, the record; nothing repeated; the name is "Top plays" everywhere', async () => {
    // three more players, so there is a rest of the slate after the five top plays
    const more = ['Julius Randle', 'Mike Conley', 'Naz Reid'].map((player, i) => row({ player, line: 14.5 + i, pOver: .56, vals: [16, 18, 13, 17, 19, 15, 16, 20, 14, 18, 17, 16] }));
    const p = await home(B, 1440, { rows: [...ROWS, ...more], record: graded(26, 14) });
    const r = await p.evaluate(() => { const rec = document.querySelector('.hm-rec'), y = e => e.getBoundingClientRect().top + scrollY, q = s => document.querySelector(s);
      const ys = list => list.map(s => q(s) ? Math.round(y(q(s))) : -1), bottom = s => q(s) ? Math.round(q(s).getBoundingClientRect().bottom + scrollY) : -1;
      return { cells: [...rec.querySelectorAll('.hm-rec-k')].map(c => c.dataset.rec), units: rec.querySelector('[data-rec="units"]')?.innerText.replace(/\s+/g, ' '),
        rail: ys(['.hm-rl-slate', '.hm-rl-watch', '.hm-rec']), inMain: !!q('.hm-main .hm-tp'), inRail: !!q('.hm-rail .hm-rec') && !!q('.hm-rail .hm-rl-slate'),
        h2: [...document.querySelectorAll('#hub h2')].filter(h => !h.classList.contains('sr-only')).map(h => h.textContent.trim()), text: document.getElementById('hub').innerText,
        gone: ['#hmUp', '.hm-rl-trends', '.hm-rl-lab', '.hm-main .hm-sl'].filter(s => q(s)), slate: document.querySelectorAll('.hm-rl-slate .hm-sl').length,
        tiles: document.querySelectorAll('.hm-strip .hm-mt:not(.hm-mt-sk)').length, mainEnd: bottom('.hm-main'), railEnd: bottom('.hm-rail') } });
    assert.deepStrictEqual(r.cells.slice(0, 2), ['match', 'prop']); assert.ok(r.cells.includes('units'));
    assert.match(r.units, /Units \+[\d.]+ ROI \+[\d.]+% 1 unit a pick, over 40 priced · Limited sample/);
    assert.ok(r.inMain && r.inRail, 'top plays in the main column, the slate and the record in the rail');
    assert.ok(r.rail.every(v => v >= 0), 'a block is missing: ' + r.rail); assert.deepStrictEqual(r.rail, [...r.rail].sort((a, b) => a - b), 'order: ' + r.rail);
    assert.deepStrictEqual(r.h2, ['Top plays today', 'More of the slate', 'Watchlist', 'Our record'], 'the headings, main column then rail');
    assert.deepStrictEqual(r.gone, [], 'repeated blocks are extras now');
    assert.ok(r.slate >= 1 && r.slate <= 5, 'slate rows in the rail: ' + r.slate);
    assert.ok(r.tiles >= 1, 'the strip still shows today’s games');
    assert.ok(Math.abs(r.mainEnd - r.railEnd) < 360, `the two columns end near each other (${r.mainEnd} and ${r.railEnd})`);
    assert.doesNotMatch(r.text, /best plays|Trending props|Transfer wire|Standout lines|in 60 seconds|Good (morning|afternoon|evening)/i);
    await p.context().close();
  });
  for (const w of [1440, 390]) await t(`${w}px no plays and nothing graded: one panel that says when lines go up, then the games and the Lab; no stack of empty cards`, async () => {
    const p = await home(B, w, { none: true, record: [] });
    const r = await p.evaluate(() => { const hub = document.getElementById('hub'), pl = document.querySelector('.hm-pl');
      return { h: pl.querySelector('h2').textContent, text: pl.innerText.replace(/\s+/g, ' '), acts: [...pl.querySelectorAll('.hm-noplays-a .bt')].map(b => b.textContent.trim()),
        empties: [...hub.querySelectorAll('.hm-state, .hm-noplays, .emp')].filter(e => e.getClientRects().length).length, retry: hub.querySelectorAll('[data-hubretry]').length, all: hub.innerText,
        rec: !!document.querySelector('.hm-rec [data-rec="prop"] b'), games: document.querySelectorAll('.hm-strip .hm-mt:not(.hm-mt-sk)').length, hot: !!document.querySelector('.hm-rl-trends'),
        over: document.documentElement.scrollWidth > innerWidth } });
    assert.strictEqual(r.h, 'Top plays today'); assert.match(r.text, /No top plays yet/); assert.match(r.text, /Lines usually go up in the morning of game day/);
    assert.deepStrictEqual(r.acts, ['Open the Lab', 'Predictions', 'See tomorrow']);   // v1.140 review: an empty night offers tomorrow's board
    assert.strictEqual(r.empties, 1, 'empty panels on Home: ' + r.empties); assert.strictEqual(r.retry, 0, 'nothing failed, so nothing to try again');
    assert.doesNotMatch(r.all, /No hot reads|No standout|No qualifying markets|Trending props/);
    // fix round: the games show in the strip (the list by league is an extra now); the panel's own "Open the Lab" is
    // the way to the research tools (the Research tools card repeated the Lab's tabs and is an extra too)
    assert.ok(r.games >= 1, 'the games still show'); assert.ok(!r.hot, 'no empty trends card');
    assert.ok(!r.over, 'the page scrolls sideways'); assert.deepStrictEqual(p.errors, []);
    await shot(p, `home-noplays-${w}`);
    await p.context().close();
  });
  /* msg-21: the block is never an empty box. With no open play it shows the last graded slate from the record, and
     with only a later day's lines open it shows those, named by their date. */
  const SLATE = [...Array(9)].map((_, i) => ({ key: 'nba:s' + i, sport: 'nba', player: 'Player ' + i, team: 'NY', opp: 'BOS', k: 'pts', label: 'Points', line: 20.5, side: 'over',
    start: NOW / 1000 - 86400 + 5 * 3600 + i * 60, ours: .6, market: .52, edge: 8, books: ['prizepicks'], state: i < 6 ? 'won' : 'lost', result: i < 6 ? 'won' : 'lost', actual: String(i < 6 ? 25 : 14) }));
  for (const w of [1440, 390]) await t(`${w}px no open plays, a graded record: the last graded slate as hit and miss rows with its score and date, not an empty box`, async () => {
    const p = await home(B, w, { none: true, record: [...SLATE, ...graded(26, 14)] });
    const r = await p.evaluate(() => { const pl = document.querySelector('.hm-pl'), cards = [...pl.querySelectorAll('.hm-rs')];
      return { h: pl.querySelector('h2').textContent, note: [...pl.querySelectorAll('.hm-pl-day')].map(e => e.textContent).join(' ').replace(/\s+/g, ' '), n: cards.length, words: cards.map(c => c.querySelector('.hm-rs-w').textContent), names: cards.map(c => c.querySelector('.hm-rs-name').textContent),
        actual: cards[0]?.querySelector('.hm-rs-o small').textContent, empty: pl.querySelectorAll('.hm-noplays').length, hs: [...new Set(cards.map(c => Math.round(c.getBoundingClientRect().height)))],
        small: [...pl.querySelectorAll('.hm-rs *, .hm-pl-day')].filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.className + ':' + e.textContent).slice(0, 4), over: document.documentElement.scrollWidth > innerWidth } });
    assert.strictEqual(r.h, 'Last night: 6–3'); assert.match(r.note, /No play is open for today yet, so this is the last graded slate\. 9 player props from Monday, December 7, 6 hit and 3 missed\. Showing 5 of 9, in the record’s order/);
    assert.strictEqual(r.n, 5); assert.ok(r.words.every(x => x === 'Hit' || x === 'Miss')); assert.ok(r.words.includes('Miss'), 'misses are shown, not only hits: ' + r.words); assert.match(r.actual, /Finished with (25|14)/);
    assert.strictEqual(r.empty, 0, 'no empty panel'); assert.strictEqual(r.hs.length, 1, 'result rows are one height'); assert.deepStrictEqual(r.small, []); assert.ok(!r.over); assert.deepStrictEqual(p.errors, []);
    await shot(p, `home-slate-${w}`);
    await p.context().close();
  });
  await t('only tomorrow’s lines are open: they are the top plays, named "tomorrow" with the full date, never "tonight"', async () => {
    const p = await home(B, 1440, { rows: ROWS.map(r => ({ ...r, start: new Date(NOW + 28 * H).toISOString() })), record: graded(26, 14) });
    const r = await p.evaluate(() => { const pl = document.querySelector('.hm-pl'); return { h: pl.querySelector('h2').textContent, note: pl.querySelector('.hm-pl-day')?.textContent, n: pl.querySelectorAll('.hm-ft, .hm-rk').length, res: pl.querySelectorAll('.hm-rs').length, model: pl.querySelector('.hm-fig:nth-child(2) .hm-fig-s')?.textContent } });
    assert.strictEqual(r.h, 'Top plays tomorrow'); assert.match(r.note, /^For Wednesday, December 9\. .*earliest open ones\.$/); assert.strictEqual(r.n, 5); assert.strictEqual(r.res, 0);
    assert.strictEqual(r.model, 'chance of the over tomorrow', 'the model’s figure names the game’s day, never tonight');
    await shot(p, 'home-tomorrow-1440');
    await p.context().close();
  });
  await t('no counting numbers: every figure is drawn once, as it is, and a redraw leaves it alone', async () => {
    const p = await home(B, 1280, { record: graded(26, 14) });
    const r = await p.evaluate(async () => { const q = () => [...document.querySelectorAll('.hm-today .hm-fig-v, .hm-today .hm-rec-k b')].map(b => b.textContent.trim()), n = () => document.querySelectorAll('.hm-today [data-count], .hm-today [data-n]').length;
      const a = q(), n1 = n(); window.flHub.show(); await new Promise(f => setTimeout(f, 50)); return { a, b: q(), n1, n2: n() } });
    assert.strictEqual(r.n1, 0, 'nothing set up to count'); assert.strictEqual(r.n2, 0); assert.deepStrictEqual(r.b, r.a); assert.match(r.a[0], /^\d+ of 10$/);
    await p.context().close();
  });
  await t('phone: the featured pick is in the first screen, the ranked rows follow it, nothing clips or scrolls sideways', async () => {
    const p = await home(B, 390, { record: graded(26, 14) });
    const r = await p.evaluate(() => { const b = s => document.querySelector(s)?.getBoundingClientRect();
      return { sel: b('.hm-ft-sel')?.bottom, after: b('.hm-rk')?.top >= b('.hm-ft')?.bottom, over: document.documentElement.scrollWidth > innerWidth } });
    assert.ok(r.sel < 844, 'the pick is below the first screen: ' + r.sel); assert.ok(r.after, 'the ranked rows come after the featured play'); assert.ok(!r.over);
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
    // fix round: the games list, Recent trends and Research tools are extras (off until switched on); More of the slate is new
    assert.deepStrictEqual(sw, { plays: false, strip: true, live: false, brief: true, ftr: false, fights: true, wire: true, standouts: true, slate: true, watch: true, trends: false, inj: true, record: true, back: true, lab: false });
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
  await t('game tiles and club marks: no purple, even for a club whose colour is purple (the Lakers)', async () => {
    const p = await home(B, 1440);
    const hues = await p.evaluate(() => [...document.querySelectorAll('.hm-tmk, .hm-cards .m.mx, .ftr')].flatMap(c => ['--hc', '--ac', '--tc'].map(k => c.style.getPropertyValue(k).trim())).filter(v => /^#[0-9a-f]{6}$/i.test(v)).map(v => {
      const n = parseInt(v.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < .08) return [v, -1];
      const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [v, Math.round((h * 60 + 360) % 360)] }));
    assert.ok(hues.length >= 2, 'no tile colours to check'); assert.deepStrictEqual(hues.filter(([, h]) => h >= 250 && h <= 335), [], 'a purple tile colour');
    await p.context().close();
  });
  await t('top plays: one per player, zero-heavy "under 0.5" lines give way to lines with real records, and stats are mixed', async () => {
    const z = (player, vals) => ({ ...row({ player, k: 'goals', label: 'Goals', line: 0.5, pOver: .62, vals }), side: 'under' });
    const rows = [z('Naz Reid', [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]), z('Mike Conley', [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), z('Jaden McDaniels', [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]),
      ...ROWS, row({ player: 'Anthony Edwards', k: 'reb', label: 'Rebounds', line: 4.5, pOver: .4, vals: [6, 7, 5, 8, 4, 6, 7, 5, 6, 9, 5, 6] })];
    const p = await home(B, 1440, { rows });
    const r = await p.evaluate(() => ({ names: [...document.querySelectorAll('.hm-ft-name, .hm-rk .hm-rk-name')].map(e => e.textContent), picks: [...document.querySelectorAll('.hm-ft-sel, .hm-rk .hm-rk-sel')].map(e => e.textContent.replace(/\u00a0/g, ' ').replace(/\u2011/g, '-').replace(/\.$/, '')),
      foot: document.querySelector('.hm-pl-foot').textContent }));
    assert.equal(r.names.length, 5); assert.equal(new Set(r.names).size, 5, 'one play per player: ' + r.names);
    assert.ok(!r.picks.some(x => /0\.5 goals/.test(x)), 'zero-log lines stay out while five readable plays exist: ' + r.picks);
    // fix round (one Edge): Top plays follow the Edge order exactly, one play per player; the stat mix cap went (it put
    // a smaller edge ahead of a bigger one, so Home disagreed with the Prop Board and the Lab's Biggest edges)
    assert.match(r.foot, /^Ranked by edge.* One play per player\./);
    await p.context().close();
    // with nothing else open, the zero-log lines still show: real plays are never hidden to make room for nothing
    const q = await home(B, 1440, { rows: rows.slice(0, 3) });
    assert.equal(await q.locator('.hm-ft, .hm-rk').count(), 3);
    await q.context().close();
  });

  await t('last ten games: a mini bar graph (flChart.mini) with the line on the featured play and each row, oldest first, said in words; a click on a row’s graph opens that play in the Lab', async () => {
    const p = await home(B, 1440);
    const r = await p.evaluate(() => { const px = e => parseFloat(getComputedStyle(e).fontSize), ft = document.querySelector('.hm-ft .hm-fig-oc svg.flm');
      const bars = svg => svg ? svg.querySelectorAll('path.flm-hit, path.flm-miss').length : 0;
      return { n: bars(ft), alt: ft?.getAttribute('aria-label'), line: !!ft?.querySelector('.flm-line, line, [class*="line"]'),
        rows: [...document.querySelectorAll('.hm-rk')].map(x => bars(x.querySelector('.hm-pr-mini svg.flm'))), hidden: [...document.querySelectorAll('.hm-rk .hm-pr-mini')].every(m => m.getAttribute('aria-hidden') === 'true'),
        say: document.querySelector('.hm-rk .hm-pr-go .sr-only')?.textContent,
        small: [...document.querySelectorAll('.hm-today small, .hm-today .hm-fig-s, .hm-today dt, .hm-pl-foot, .hm-today .hm-rk-m span')].filter(e => e.offsetWidth > 1).map(px) } });
    assert.strictEqual(r.n, 10); assert.deepStrictEqual(r.rows, [10, 10, 10, 10]); assert.ok(r.line, 'the line is drawn across the bars');
    // the fixture's newest game is Morant's 8, the oldest of his last ten is 11: the graph reads oldest on the left
    assert.strictEqual(r.alt, 'Assists, last 10 games: 11, 8, 5, 9, 8, 7, 10, 6, 9, 8. Over 7.5 in 7 of 10.');
    assert.ok(r.hidden, 'a row’s graph is decoration for screen readers: the row says it in words'); assert.match(r.say, /Last 10 games: \d+ of 10\./);
    assert.ok(Math.min(...r.small) >= 12, 'smallest caption ' + Math.min(...r.small));
    await p.evaluate(() => { window.__lab = []; const o = window.flLab.open; window.flLab.open = a => { window.__lab.push(a); return o.call(window.flLab, a) } });
    const box = await p.locator('.hm-rk').first().locator('.hm-pr-mini').boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(400);
    const got = await p.evaluate(() => window.__lab[0] || null);
    assert.deepStrictEqual(got && { player: got.player, stat: got.stat, line: got.line, side: got.side }, { player: 'Anthony Edwards', stat: 'pts', line: 26.5, side: 'over' }, 'the row opens its own play in the Lab');
    await p.context().close();
  });
  await t('a return visit draws the top plays from the kept reading at once, says when it was read, and refreshes behind it', async () => {
    const p = await home(B, 1440);
    assert.equal(await p.locator('.hm-ft, .hm-rk').count(), 5);
    // kept with flKit.cacheFirst, per reader and plan: a signed-out visitor's copy is never read for an account
    assert.deepStrictEqual(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('fl.cf.home.plays.'))), ['fl.cf.home.plays.anon.free.']);
    let held; const hold = new Promise(r => { held = r });
    await p.route(/\/api\/lab\/board\?sport=/, async r => { await hold; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(new URL(r.request().url()).searchParams.get('sport') === 'nba' ? ROWS.slice(0, 4) : [])) }) });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.flHub?.show); await p.evaluate(() => { window.flPages?.hide?.(); window.flHub.show() });
    await p.waitForSelector('.hm-ft', { timeout: 3000 });
    const r = await p.evaluate(() => ({ skl: document.querySelectorAll('.hm-tp-load').length, n: document.querySelectorAll('.hm-ft, .hm-rk').length, stamp: document.querySelector('.hm-pl .hm-stamp')?.textContent || '' }));
    assert.equal(r.skl, 0); assert.equal(r.n, 5); assert.match(r.stamp, /Updated (just now|\d+ (min|h) ago)\. Checking for newer lines/); assert.doesNotMatch(r.stamp, /slow/);
    held(); await p.waitForFunction(() => document.querySelectorAll('.hm-ft, .hm-rk').length === 4, null, { timeout: 8000 });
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
        let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; return h >= 255 && h < 330 ? 'purple' : h >= 185 && h < 255 && d >= 60 ? 'blue' : '' };   // the theme's navy-tinted neutrals (--surface-2 #151B27, --border-2 #344155, --text-2 #A8B1C2: channel spread under 60) are greys, not blue; #659EFF (156) is caught
      const club = e => !!e.closest('.m.mx, .ftr, .hm-ftr, .hm-tmk');   // game tiles, club marks and the featured game carry the clubs' own colours (purple still fails)
      const note = (f, c, e, prop) => { if (f === 'purple' || (f === 'blue' && !club(e))) bad.add(`${f} ${prop} ${c} on ${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).split(/\s+/).slice(0, 2).join('.')}`) };
      for (const e of document.querySelectorAll('body *')) { if (!e.getClientRects().length) continue;
        for (const ps of [null, '::before', '::after']) { const cs = getComputedStyle(e, ps); if (ps && (cs.content === 'none' || cs.content === 'normal' || cs.display === 'none')) continue;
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

  await t('one Edge, on the featured play: Floodlight’s chance minus the market’s, in points, against the market’s chance; the rows carry none', async () => {
    const rows = ROWS.map((r, i) => i === 3 ? { ...r, edgeMkt: 9.1 } : i === 1 ? { ...r, edgeMkt: -2 } : r);   // Ja Morant +9.1, Anthony Edwards -2, the rest without a market edge
    const p = await home(B, 1440, { rows });
    const r = await p.evaluate(() => { const M = window.flMarket, ft = document.querySelector('.hm-ft'), who = ft.querySelector('.hm-ft-name').textContent, pk = window.flFeed.now().find(x => x.name === who);
      const e = [...ft.querySelectorAll('.hm-fig')].find(f => f.querySelector('dt').textContent === 'Edge'), v = M.edge(pk);
      return { who, want: `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))} pts`, got: e?.querySelector('.hm-fig-v').textContent.replace(/\s+/g, ' ').trim(), basis: e?.querySelector('.hm-fig-s').textContent,
        mk: Math.round(pk.market * 100), inRows: document.querySelectorAll('.hm-rk .hm-fig, .hm-rk [class*="edge"]').length, names: [...document.querySelectorAll('.hm-ft-name, .hm-rk .hm-rk-name')].map(x => x.textContent) } });
    assert.equal(r.who, 'Ja Morant', 'priced lines come first'); assert.ok(!r.names.includes('Anthony Edwards'), 'a line the market prices above our hit rate is not a top play');
    assert.equal(r.got, r.want, 'the featured play shows flMarket.edge, in points'); assert.equal(r.basis, `vs the market’s ${r.mk}%`);
    assert.equal(r.inRows, 0, 'one edge in the block: none in the rows');
    assert.deepEqual(await clipped(p), []);
    await p.context().close();
  });

  await t('400px phone: the featured play, the ranked rows, the slate list and the game cards fit; nothing clipped, no text under 12px; the slate summary stays inside the screen', async () => {
    const p = await home(B, 400, { rows: ROWS.map((r, i) => i < 4 ? { ...r, edgeMkt: 12.5 - i } : r), record: graded(26, 14) });
    const r = await p.evaluate(() => { const vw = innerWidth, vis = e => e.offsetWidth > 1 && e.offsetHeight > 1 && !e.closest('.sr-only') && !e.classList.contains('sr-only');
      const scope = [...document.querySelectorAll('.hm-head, .hm-today, #hmUp, .hm-top')], sum = document.querySelector('.hm-sum');
      const texts = scope.flatMap(s => [...s.querySelectorAll('*')]).filter(e => vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
      return { over: document.documentElement.scrollWidth > vw,
        small: texts.filter(e => parseFloat(getComputedStyle(e).fontSize) < 12).map(e => `${e.className}:${e.textContent.trim().slice(0, 20)}:${getComputedStyle(e).fontSize}`),
        out: scope.flatMap(s => [...s.querySelectorAll('.hm-ft, .hm-ft *, .hm-pr, .hm-pr *, .hm-sum-i, .hm-gl-r, .hm-gl-r *')]).filter(e => vis(e) && !e.closest('.scroll,.hm-uptabs') && (e.getBoundingClientRect().right > vw + 1 || e.getBoundingClientRect().left < -1)).map(e => e.className).slice(0, 6),
        cut: scope.flatMap(s => [...s.querySelectorAll('.hm-fig *, .hm-r *, .hm-rk-sel *, .hm-rk-m *, .hm-ft-h *')]).filter(e => vis(e) && !e.closest('svg') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline').map(e => e.className + ':' + e.textContent.trim()).slice(0, 6),
        plays: document.querySelectorAll('.hm-ft, .hm-rk').length, sum: sum ? sum.innerText.replace(/\s+/g, ' ') : null, games: document.querySelectorAll('.hm-strip .hm-mt:not(.hm-mt-sk)').length } });   // fix round: the games are in the strip
    assert.equal(r.plays, 5); assert.ok(r.games >= 1); assert.match(r.sum, /^\d+ games?\b/, 'the slate summary starts with the count of games: ' + r.sum); assert.doesNotMatch(r.sum, /best prediction/i);
    assert.equal(r.over, false, 'no sideways scroll'); assert.deepEqual(r.out, [], 'nothing runs off the screen'); assert.deepEqual(r.cut, [], 'no figure is cut: ' + JSON.stringify(r.cut));
    assert.deepEqual(r.small, [], 'text under 12px');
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
      const ft = document.querySelector('.hm-ft'), e = [...ft.querySelectorAll('.hm-fig')].find(f => f.querySelector('dt').textContent === 'Edge');
      return { names: [...document.querySelectorAll('.hm-ft-name, .hm-rk .hm-rk-name')].map(e => e.textContent), chip: e ? e.querySelector('.hm-fig-v b').textContent : null,
        want: sg(M.edge(open.find(x => x.name === ft.querySelector('.hm-ft-name').textContent))), why: ft.querySelector('.hm-ft-why').textContent,
        board: BC.sort(BC.rows(open), 'medge').filter(x => M.edge(x.p) > 0 && !(typeof x.p.sedge === 'number' && x.p.sedge <= 0)).map(x => x.name), foot: document.querySelector('.hm-pl-foot').textContent } });
    // fix round (one Edge): the order is the one Edge (flMarket.edge, boardcore sort 'medge'), the same as the Prop
    // Board's Edge column and the Lab's Biggest edges; positive edges only, and a supported edge of 0 or less stays out
    assert.ok(r.names.length >= 1); assert.deepEqual(r.names, r.board.slice(0, r.names.length), 'the same order as the Prop Board’s Edge sort');
    assert.equal(r.chip, r.want, 'the featured play shows its own Edge (flMarket.edge), not the hit rate vs market'); assert.match(r.foot, /^Ranked by edge/);
    // the ranking is said once, in the footnote: no "Why it leads" line restates it
    assert.doesNotMatch(r.why, /Why it leads/, r.why);
    await p.context().close();
  });

  await t('speed: a redraw keeps every piece that did not change (same featured play, same marks), and nothing on the first phone screen moves while Home loads', async () => {
    const p = await B.page(400, '#/', { tz: TZ, clock: NOW, before: async ctx => {
      await ctx.addInitScript(() => { localStorage.setItem('floodlight-theme', 'stadium-gold'); window.__cls = [];
        new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls.push([+e.value.toFixed(4), (e.sources || []).map(x => x.node?.className || x.node?.nodeName || '').join('/')]) }).observe({ type: 'layout-shift', buffered: true }) });
      await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(sp === 'nba' ? ROWS : [])) }) });
      await ctx.route(/\/api\/record\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [], upcoming: [] }) }));
      await ctx.route(/\/api\/props\/record\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [] }) })) } });
    await p.waitForSelector('.hm-ft', { timeout: 15000 }); await p.waitForTimeout(2500);
    const shifts = await p.evaluate(() => window.__cls), total = shifts.reduce((a, x) => a + x[0], 0);
    assert.ok(total < 0.05, `layout shift while Home loads: ${total.toFixed(3)} ${JSON.stringify(shifts)}`);
    await p.evaluate(() => { const c = document.querySelector('.hm-ft'), rs = document.querySelectorAll('.hm-rk'); window.__card = c; window.__oc = c.querySelector('svg.flm'); window.__last = rs[rs.length - 1]; window.__head = document.querySelector('#hub .hm-head h1') });
    await p.evaluate(() => { document.dispatchEvent(new CustomEvent('fl:record')); document.dispatchEvent(new CustomEvent('fl:recent')) }); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const c = document.querySelector('.hm-ft'), rs = document.querySelectorAll('.hm-rk'); return { card: c === window.__card, oc: c.querySelector('svg.flm') === window.__oc, last: rs[rs.length - 1] === window.__last, head: document.querySelector('#hub .hm-head h1') === window.__head, n: rs.length + 1, lists: document.querySelectorAll('.hm-rk-l').length } });
    assert.deepEqual(r, { card: true, oc: true, last: true, head: true, n: 5, lists: 1 }, 'two redraws later the featured play, its marks, the rows and the title are the same elements: ' + JSON.stringify(r));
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
