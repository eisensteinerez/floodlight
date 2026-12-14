// Browser tests for the Lab: tools as tabs, Prop Explorer and the research panel, and saved boards.
// Run: node tests/ui_lab.test.js [--shots DIR]   (needs Playwright with Chromium, like tests/ui_a11y.test.js)
// Starts its own server with stand-in feeds (tests/ui_stub.js) and stand-in player lines for /api/lab/board.
const path = require('path'), fs = require('fs'), net = require('net'), { spawn } = require('child_process'), assert = require('assert');
let chromium;
try { ({ chromium } = require('playwright')) } catch { try { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))) } catch { console.log('skipped: Playwright is not installed'); process.exit(0) } }
const { stub } = require('./ui_stub');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
const ROOT = path.join(__dirname, '..');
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

(async () => {
  const port = await freePort(), base = `http://127.0.0.1:${port}/`;
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, FLOODLIGHT_OPEN: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(base); if (r.ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  const browser = await chromium.launch();
  const page = async (w = 1440, h = 900, theme = 'stadium-gold') => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 600, isMobile: w < 600 }); await stub(ctx);
    await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sp === 'nba' ? NBA : sp === 'nfl' ? NFL : { rows: [], at: Math.round(now / 1000) }) }) });
    await ctx.addInitScript(t => { localStorage.setItem('floodlight-theme', t); localStorage.setItem('fl.onboarded', '1'); localStorage.removeItem('fl.px'); if (!localStorage.getItem('fl.labSport')) localStorage.setItem('fl.labSport', '"all"') }, theme);   // every sport on the board, not the busiest one
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(base + '#/lab', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#labAsk', { timeout: 15000 }); await p.waitForTimeout(600); return p;
  };
  const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }) };
  // the Lab's open lines are on the Prop Board (labboard.js, #/lab/explorer, redesigned Dec 12 2026); its list, filters,
  // sorts, phone layout and the Lab navigation are covered by tests/design/lc1_lab_core.test.js and
  // tests/redesign/board_ui.test.js. A row opens the Lab; its quick-view button opens the quick view (a drawer on wide
  // screens, a sheet on phones) whose Research panel opens the panel these tests read.
  const explorer = async p => { await p.evaluate(() => { localStorage.setItem('fl.labTour', '"done"'); location.hash = '#/lab/explorer' }); await p.waitForSelector('.pbx-t tbody tr[data-pbi]', { timeout: 20000 }); await p.waitForTimeout(300) };
  const openP = async (p, who) => {
    const row = p.locator('.pbx-t tbody tr[data-pbi]').filter({ hasText: who }).first(); await row.scrollIntoViewIfNeeded();
    await row.locator('.pbx-nm').click();   // v4: a row (its name too) opens the research drawer at every width await p.waitForFunction(w => document.getElementById('pbIT') && document.getElementById('pbI').textContent.includes(w), who);   // v4: the drawer is titled "Player research"; the player is in its pick row
    await p.click('#pbI [data-pb="panel"]') };

  await t('research panel: a named dialog with the numbers, breakdown, grade, splits, chart summary and game log; Escape returns focus', async () => {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const p = await page(w, h); await explorer(p);
      await openP(p, 'Anthony Edwards'); await p.waitForSelector('#rpT'); await p.waitForTimeout(400);
      await shot(p, `panel-${w}`);
      const d = await p.evaluate(() => { const s = document.querySelector('.rp-sheet'); return [s.getAttribute('role'), s.getAttribute('aria-modal'), document.getElementById('rpT').textContent] });
      assert.deepStrictEqual(d, ['dialog', 'true', 'Anthony Edwards']);
      const txt = await p.textContent('.rp-sheet');
      for (const s of ['Model estimate', 'Supported edge', 'Evidence quality', 'Sample', 'Raw edge', ...(await p.evaluate(() => !!window.flMarkets) ? ['Sample-size adjustment', 'Availability adjustment', 'Data-quality adjustment'] : []), 'Last 5', 'Last 20', 'This season', 'Home', 'Away', 'Average', 'Median', 'Every provider', 'Line history', 'Add to Prediction Card', 'Follow', 'Save to board', 'Share'])
        assert.ok(txt.includes(s), `panel at ${w} is missing “${s}”`);
      assert.match(await p.textContent('#rpChT'), /^Over 25\.5 in \d+ of \d+/);
      // the breakdown adds up to the supported edge shown
      const eb = await p.$$eval('.rp-eb td', ts => ts.map(t => +t.textContent.replace('−', '-').replace('+', '')));
      if (await p.evaluate(() => !!window.flMarkets)) assert.strictEqual(eb.slice(0, -1).reduce((a, b) => a + b, 0), eb[eb.length - 1]);
      else assert.ok(eb.length === 2 && eb[1] <= eb[0], 'without per-reason factors only raw and supported are shown');
      await p.click('[data-rptab="log"]'); assert.ok(await p.isVisible('.rp-log')); assert.strictEqual(await p.getAttribute('[data-rptab="log"]', 'aria-selected'), 'true');
      for (let i = 0; i < 30; i++) { await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => !!document.querySelector('#flRP')?.contains(document.activeElement)), `Tab ${i + 1} left the panel at ${w}`) }
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      assert.ok(!(await p.$('#flRP')), 'the panel closes on Escape');
      assert.match(await p.evaluate(() => document.activeElement?.textContent || ''), /Anthony Edwards/);
      assert.deepStrictEqual(p.errors, []);
    }
  });

  await t('Line Lens: the slider and a drag recount the games, provider lines are snap points, the posted line comes back', async () => {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const p = await page(w, h); await explorer(p);
      await openP(p, 'Jalen Hurts'); await p.waitForSelector('#llR'); await p.waitForTimeout(300);
      // two open lines, each a snap point with its provider and when it was verified; the posted one is pressed
      const chips = await p.$$eval('[data-llsnap]', bs => bs.map(b => [b.dataset.llsnap, b.getAttribute('aria-pressed'), b.textContent]));
      assert.deepStrictEqual(chips.map(c => c[0]), ['215.5', '224.5']); assert.strictEqual(chips[0][1], 'true');
      assert.match(chips[0][2], /PrizePicks/); assert.match(chips[1][2], /Sleeper/); assert.ok(chips.every(c => /verified|unknown/.test(c[2])));
      assert.match(await p.textContent('#llOut'), /^Over 215\.5 in 7 of the last 10/);
      // the slider: the line moves and the counts follow, in the table and in the words read out
      await p.focus('#llR'); for (let i = 0; i < 20; i++) await p.keyboard.press('ArrowRight');
      assert.strictEqual(await p.inputValue('#llR'), '225.5'); assert.match(await p.textContent('#llOut'), /^Over 225\.5 in 6 of the last 10/);
      assert.match(await p.getAttribute('#llR', 'aria-valuetext'), /225\.5/);
      assert.ok(await p.isVisible('[data-ll="reset"]'));
      // a snap chip jumps to the provider's line
      await p.click('[data-llsnap="224.5"]'); assert.strictEqual(await p.inputValue('#llR'), '224.5');
      assert.strictEqual(await p.getAttribute('[data-llsnap="224.5"]', 'aria-pressed'), 'true');
      // a drag that ends next to a provider line snaps onto it
      await p.locator('[data-llchart]').scrollIntoViewIfNeeded();
      const box = await p.locator('[data-llchart]').boundingBox(), top = +(await p.getAttribute('[data-llchart]', 'data-top'));
      const yAt = v => box.y + box.height * (1 - v / top * 56 / 60);
      await p.mouse.move(box.x + box.width / 2, yAt(250)); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2, yAt(215.6), { steps: 6 }); await p.mouse.up();
      assert.strictEqual(await p.inputValue('#llR'), '215.5', 'a drag that ends next to 215.5 snaps onto it');
      // the curve: a rate at every line, with a table version
      assert.ok(await p.$('.ll-cvs path.ll-path')); assert.ok((await p.$$('.ll-tbl tbody tr')).length > 5);
      await p.click('[data-llwin="l5"]'); assert.strictEqual(await p.getAttribute('[data-llwin="l5"]', 'aria-checked'), 'true');
      // the chance and edge above stay on the posted line
      await p.fill('#llR', '200');
      assert.match(await p.textContent('.rp-line .rp-lt'), /215\.5/);
      await p.click('[data-ll="reset"]'); assert.strictEqual(await p.inputValue('#llR'), '215.5'); assert.ok(!(await p.isVisible('[data-ll="reset"]')));
      await p.evaluate(() => document.getElementById('llH').scrollIntoView()); await p.waitForTimeout(150); await shot(p, `linelens-${w}`);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, 'no sideways scroll');
      assert.deepStrictEqual(p.errors, []);
    }
  });

  await t('Compare, one player: two lines, two stats, home and away, recent and season, two providers from the open feed', async () => {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const p = await page(w, h);
      // stand-in game log for Jalen Hurts: passing and rushing yards, alternating home and away
      const vals = [240, 198, 260, 221, 230, 190, 250, 205, 233, 260, 212, 244];
      const games = vals.map((v, i) => ({ id: String(900 + i), date: new Date(now - (i + 1) * 7 * D).toISOString(), opp: 'Cowboys', oppAbbr: 'DAL', home: i % 2 === 0, min: null, v: { pyds: v, ryds: 20 + i * 3 } }));
      await p.context().route(/\/api\/lab\/player\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sport: 'nfl', name: 'Jalen Hurts', team: 'Eagles', photo: '', pos: 'QB',
        seasonStart: new Date(now - 200 * D).toISOString(), stats: [{ k: 'pyds', l: 'Passing yards', n: 12 }, { k: 'ryds', l: 'Rushing yards', n: 12 }], games, lines: [{ k: 'pyds', line: 215.5, book: 'prizepicks', kind: 'standard' }], at: Math.round(now / 1000) }) }));
      await explorer(p);   // loads the verified feed, where Hurts has PrizePicks 215.5 and Sleeper 224.5 open
      await openP(p, 'Jalen Hurts'); await p.waitForSelector('[data-rp="compare"]');
      await p.click('[data-rp="compare"]'); await p.waitForSelector('[data-cmpone]', { timeout: 15000 }); await p.waitForTimeout(300);
      assert.strictEqual(await p.getAttribute('[data-cmpwho="one"]', 'aria-checked'), 'true');
      // two lines: the posted line and the next open one
      assert.deepStrictEqual(await p.$$eval('[data-cmpline]', xs => xs.map(x => x.value)), ['215.5', '224.5']);
      assert.match(await p.textContent('.lc-lead'), /From 215\.5 to 224\.5, the overs go from 7 to \d of 10/);
      // two providers: each lane is a provider's open line, with when it was verified
      await p.click('[data-cmpone="books"]'); await p.waitForTimeout(150);
      const lead = await p.textContent('.lc-lead'); assert.match(lead, /over is easier on PrizePicks \(215\.5\)/); assert.match(lead, /under on Sleeper \(224\.5\)/);
      assert.match(await p.textContent('.lc-sum'), /verified/);
      // home and away, recent and season, two stats
      await p.click('[data-cmpone="venue"]'); assert.match(await p.textContent('.lc-cols'), /Home[\s\S]*Away/);
      await p.click('[data-cmpone="form"]'); assert.match(await p.textContent('.lc-cols'), /Last 10[\s\S]*This season/);
      await p.click('[data-cmpone="stats"]'); assert.match(await p.textContent('.lc-cols'), /Passing yards[\s\S]*Rushing yards/);
      // the radio groups move with the arrow keys
      await p.focus('[data-cmpone="stats"]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(50); assert.strictEqual(await p.getAttribute('[data-cmpone="venue"]', 'aria-checked'), 'true');
      assert.ok(await p.evaluate(() => document.activeElement?.dataset.cmpone === 'venue'));
      // back to two players keeps the first one
      await p.click('[data-cmpone="lines"]'); await shot(p, `compare-one-${w}`);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, 'no sideways scroll');
      await p.click('[data-cmpwho="two"]'); assert.ok(await p.$('#lc-b'), 'the second slot is back');
      assert.deepStrictEqual(p.errors, []);
    }
  });

  await t('Predictions: Prop Explorer’s player filters narrow the same markets, a line-movement sort, and Clear brings everything back', async () => {
    const p = await page(); await explorer(p);
    await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForSelector('#pg-predictions article[data-pk]', { timeout: 20000 });
    await p.selectOption('[data-pdsel="when"]', 'week'); await p.waitForTimeout(200);
    const names = () => p.$$eval('#pg-predictions #pdBoard article[data-pk]', as => [...new Set(as.map(a => a.querySelector('h3, .pd-name, b')?.textContent.trim()))]);
    assert.ok((await p.$$eval('[data-pdsel="sort"] option', os => os.map(o => o.textContent))).includes('Biggest line movement'));
    await p.click('[data-pd="more"]'); await p.waitForSelector('[data-pdpf="stat"]');
    const opts = await p.$$eval('[data-pdpf="stat"] option', os => os.map(o => o.textContent)); assert.ok(opts.includes('Rebounds') && opts.includes('Points'), opts.join());
    for (const k of ['game', 'team', 'provider', 'side', 'grade', 'when', 'injury', 'lineup', 'games']) assert.ok(await p.$(`[data-pdpf="${k}"]`), `no ${k} filter`);
    await p.selectOption('[data-pdpf="stat"]', { label: 'Rebounds' }); await p.waitForTimeout(250);
    const only = await p.textContent('#pdBoard'); assert.ok(only.includes('Rudy Gobert') && !only.includes('Anthony Edwards') && !only.includes('Jalen Hurts'), 'only the rebounds line is left');
    assert.strictEqual(await p.getAttribute('[data-pd="more"]', 'aria-expanded'), 'true');
    // the same filter in Prop Explorer finds the same market
    const lab = await p.evaluate(() => { const K = window.flLabCore; return K.filter(window.flMarkets.open(), { ...K.defaults(), stat: 'reb' }, { now: Date.now() }).map(m => m.name) });
    assert.deepStrictEqual(lab, ['Rudy Gobert']);
    // kept in this browser, and offered back through Continue researching
    assert.strictEqual(JSON.parse(await p.evaluate(() => localStorage.getItem('fl.pdPf'))).stat, 'reb');
    assert.ok(await p.evaluate(() => window.flRecent.list().some(x => x.key === 'filters:predictions' && x.open.filters.pf.stat === 'reb')));
    await p.fill('[data-pdpf="q"]', 'zzz'); await p.waitForTimeout(450); assert.ok(!(await p.textContent('#pdBoard')).includes('Rudy Gobert'));
    await p.click('[data-pd="clear"]'); await p.waitForTimeout(250);
    const back = await p.textContent('#pdBoard'); assert.ok(back.includes('Rudy Gobert') && back.includes('Anthony Edwards'), 'Clear brings every pick back');
    await p.selectOption('[data-pdsel="sort"]', 'move'); await p.waitForTimeout(150); assert.ok((await p.textContent('#pdBoard')).includes('Anthony Edwards'));
    await p.evaluate(() => document.getElementById('pdMore')?.scrollIntoView({ block: 'center' })); await shot(p, 'predictions-filters-1440');
    assert.deepStrictEqual(p.errors, []);
  });

  // premium v3 (brief 9.7): plain words for a matchup that is no longer current, and a way to today's research for the player
  await t('Home, Recently viewed: a line whose game started says so in plain words and offers today’s research', async () => {
    const p = await page(); await explorer(p);
    await p.evaluate(() => {
      window.flRecent.note({ kind: 'player', key: 'player:nba:Ja Morant:ast', label: 'Ja Morant', sub: 'Over 7.5 assists', open: { lab: { sport: 'nba', name: 'Ja Morant', kind: 'player', stat: 'ast', line: 7.5, side: 'over' } } });
      const real = window.flMarkets.standing;
      window.flMarkets.standing = q => q.name === 'Ja Morant' ? { open: false, market: { name: 'Ja Morant' }, status: 'started', message: 'Game started', reason: 'The game began at 7:00 PM' } : real(q);
      window.flPages?.hide?.(); window.flHub.show();
    });
    await p.waitForSelector('#hmBackH', { timeout: 15000 }); await p.waitForTimeout(300);
    const card = await p.locator('.rc', { hasText: 'Ja Morant' }).first().textContent();
    assert.match(card, /That game has started/); assert.doesNotMatch(card, /Market expired/);
    assert.match(card, /Viewed/); assert.ok(await p.$('.rc [data-hubrc^="cur|player:nba:Ja Morant"]'), 'a way to the player’s research today'); assert.ok(await p.$('.rc [data-hubrc^="pin|player:nba:Ja Morant"]'), 'it can still be pinned');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Add to Prediction Card puts the line on the Predictions slip', async () => {
    const p = await page(); await explorer(p);
    await openP(p, 'Rudy Gobert'); await p.waitForSelector('#rpT');
    await p.click('[data-rp="card"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.getAttribute('[data-rp="card"]', 'aria-pressed'), 'true');
    assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem('fl.slip') || '[]').some(l => l.name === 'Rudy Gobert')));
  });

  await t('Prediction Card: average evidence, the weakest pick, a countdown to the first start, a moved line, and no promise', async () => {
    const p = await page(); await explorer(p);
    await p.evaluate(() => { for (const m of window.flMarkets.open().slice(0, 2)) window.flPredictions.slip.toggle(m);
      const s = JSON.parse(localStorage.getItem('fl.slip')); s[0].line0 = s[0].line - 1; localStorage.setItem('fl.slip', JSON.stringify(s)) });
    await p.evaluate(() => window.flPages.show('predictions', 'edges')); await p.waitForSelector('.pd-slip.has', { timeout: 20000 }); await p.waitForTimeout(500);
    const txt = await p.textContent('.pd-slip');
    for (const s of ['Your Prediction Card', 'Average evidence quality', 'Strongest pick', 'Weakest pick', 'Closes in', 'Share', 'Save card', 'don’t guarantee']) assert.ok(txt.includes(s), `the card is missing “${s}”`);
    await p.evaluate(() => document.querySelector('.pd-slip').scrollIntoView()); await p.waitForTimeout(200); await shot(p, 'prediction-card-1440');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('saved boards: a line flags its move, boards reorder, duplicate, archive, share a read-only link and save as an image', async () => {
    const p = await page(); const shared = {};
    await p.context().route(/\/api\/boards\/(share|unshare)$/, r => { const b = JSON.parse(r.request().postData() || '{}'); if (r.request().url().endsWith('/unshare')) { delete shared[b.id]; return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }) }
      shared.abc12345 = { by: 'erez', name: b.board.name, items: b.board.items.filter(i => i.kind !== 'note'), notes: b.board.items.filter(i => i.kind === 'note').map(i => i.label), at: Math.round(Date.now() / 1000) }; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'abc12345', at: 1 }) }) });
    await p.context().route(/\/api\/boards\/shared\?/, r => { const id = new URL(r.request().url()).searchParams.get('id'); r.fulfill({ status: shared[id] ? 200 : 404, contentType: 'application/json', body: JSON.stringify(shared[id] || { error: 'This board is no longer shared.' }) }) });
    await p.evaluate(() => { window.S && (S.me = { username: 'erez', prefs: {} }) });
    // save Edwards over 24.5 (the feed now has 25.5: the line moved against the over) and Hurts with a game that has started
    await p.evaluate(now => { window.flBoards.add({ kind: 'player', key: 'player:nba:Anthony Edwards:pts', label: 'Anthony Edwards', sub: 'Points', sport: 'nba', name: 'Anthony Edwards', k: 'pts', line: 24.5, side: 'over', start: now + 7200e3 }, 'Tonight’s NBA');
      window.flBoards.add({ kind: 'player', key: 'player:nfl:Jalen Hurts:pyds', label: 'Jalen Hurts', sub: 'Passing yards', sport: 'nfl', name: 'Jalen Hurts', k: 'pyds', line: 215.5, side: 'over', start: now - 60e3 }, 'Weekend NFL');
      window.flBoards.make('My research') }, now);
    await p.evaluate(() => window.flPages.show('boards')); await p.waitForSelector('.bd-card'); await p.waitForTimeout(1500);
    const txt = await p.textContent('#pg-boards');
    assert.match(txt, /Line moved from 24\.5 to 25\.5\. The over is now harder to hit/);
    assert.match(txt, /This market is no longer available\. Game started/);
    assert.match(txt, /Starts in \d+ h/, 'an open line counts down to its game');
    for (const s of ['Favorite players', 'Best unders', 'Fantasy roster', 'Injury watch']) assert.ok(txt.includes(s), `missing the ready-made name ${s}`);
    const names = () => p.$$eval('#pg-boards .bd > .bd-list > .bd-card h2', hs => hs.map(h => h.textContent));
    assert.deepStrictEqual(await names(), ['My research', 'Weekend NFL', 'Tonight’s NBA']);
    // reorder from the More menu, keyboard focus stays on the moved board's control
    const more = async id => { await p.focus(`[data-bdmore="${id}"]`); await p.keyboard.press('Enter'); await p.waitForSelector(`[data-bdmore="${id}"]:is(details[open] > *)`) };   // the More menu, opened from the keyboard
    await more(await p.evaluate(() => window.flBoards.list()[0].id));
    await p.click('.bd-more[open] [data-bd="down"]'); await p.waitForTimeout(150);
    assert.deepStrictEqual(await names(), ['Weekend NFL', 'My research', 'Tonight’s NBA']);
    assert.match(await p.evaluate(() => document.activeElement.textContent), /Move (down|up)/);
    await p.keyboard.press('Escape');
    assert.strictEqual(await p.$$eval('.bd-more[open]', d => d.length), 0, 'Escape closes the More menu');
    assert.match(await p.evaluate(() => document.activeElement.textContent), /^More/);
    // duplicate and archive
    const nba = await p.evaluate(() => window.flBoards.list().find(b => b.name === 'Tonight’s NBA').id);
    await more(nba); await p.click(`.bd-more[open] [data-bd="dup"]`); await p.waitForTimeout(150);
    assert.ok((await names()).includes('Tonight’s NBA (copy)'));
    const dup = await p.evaluate(() => window.flBoards.list().find(b => b.name === 'Tonight’s NBA (copy)').id);
    await more(dup); await p.click(`.bd-more[open] [data-bd="archive"]`); await p.waitForTimeout(150);
    assert.ok(!(await names()).includes('Tonight’s NBA (copy)'));
    assert.match(await p.textContent('.bd-archd summary'), /Archived boards \(1\)/);
    // save as image downloads a PNG
    await more(nba);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click(`.bd-more[open] [data-bd="image"]`)]);
    assert.match(dl.suggestedFilename(), /^tonight-s-nba\.png$/);
    // share: a read-only link, then the link opens the copy
    await p.click(`[data-bd="share"][data-id="${nba}"]`); await p.waitForSelector(`#bdl-${nba}`);
    const link = await p.inputValue(`#bdl-${nba}`); assert.match(link, /#\/board\/abc12345$/);
    await shot(p, 'boards-1440');
    await p.evaluate(() => window.flPages.show('board', 'abc12345')); await p.waitForSelector('#pg-board .bd-it'); await p.waitForTimeout(300);
    const sh = await p.textContent('#pg-board');
    assert.match(sh, /Shared board · read-only/); assert.match(sh, /Tonight’s NBA/); assert.match(sh, /Shared by erez/); assert.match(sh, /Line moved from 24\.5 to 25\.5/);
    assert.ok(!(await p.$('#pg-board [data-bdrm], #pg-board [data-bd]')), 'a shared board has no edit controls');
    await shot(p, 'shared-board-1440');
    // stop sharing: the link no longer opens
    await p.evaluate(() => window.flPages.show('boards')); await p.waitForSelector(`[data-bd="unshare"][data-id="${nba}"]`).catch(() => p.click(`[data-bd="share"][data-id="${nba}"]`));
    if (!(await p.$(`[data-bd="unshare"][data-id="${nba}"]`))) await p.click(`[data-bd="share"][data-id="${nba}"]`);
    await p.click(`[data-bd="unshare"][data-id="${nba}"]`); await p.waitForTimeout(200);
    assert.deepStrictEqual(shared, {});
    assert.deepStrictEqual(p.errors, []);
  });

  await t('saved boards: a Prop Board view keeps its filters and sort, and reopens exactly as it was', async () => {
    const p = await page(); await explorer(p);
    // the toolbar's Sport and Side menus (one sport, then Under only), and the Player column's sort
    await p.click('[data-pbdd="sport"]'); const sc = await p.$('#pbdd-sport [data-pbclr="sport"]'); if (sc) { await sc.click(); await p.waitForTimeout(100) } await p.check('#pbdd-sport [data-pbm="sport"][value="nba"]'); await p.waitForTimeout(150);
    await p.click('[data-pbdd="more"]'); await p.check('#pbdd-more [data-pbm="side"][value="under"]'); await p.waitForTimeout(150); await p.keyboard.press('Escape');   // v4: Side sits in Filters
    await p.click('#pbT [data-pbsort="player"]'); await p.waitForTimeout(150);
    await p.click('[data-pb="board"]'); await p.waitForSelector('[data-boform], [data-bo]');
    await p.fill('#boN', 'Best unders'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    const saved = await p.evaluate(() => window.flBoards.all().find(b => b.name === 'Best unders').items[0]);
    assert.strictEqual(saved.kind, 'props'); assert.match(saved.open.lab.board, /sport=nba/); assert.match(saved.open.lab.board, /side=under/); assert.match(saved.open.lab.board, /sort=player/);
    // go elsewhere, then open the saved view: the filters and sort come back
    await p.evaluate(() => { location.hash = '#/lab' }); await p.waitForTimeout(400);
    await p.evaluate(it => window.flRecent.open(it), saved); await p.waitForSelector('.pbx-t tbody tr[data-pbi]', { timeout: 15000 }); await p.waitForTimeout(300);
    assert.strictEqual(await p.$eval('[data-pbm="side"][value="under"]', i => i.checked), true);
    assert.strictEqual(await p.$eval('[data-pbm="side"][value="over"]', i => i.checked), false);
    assert.strictEqual(await p.getAttribute('#pbT th[data-col="player"]', 'aria-sort'), 'ascending');
    const rows = await p.$$eval('.pbx-t tbody tr[data-pbi] .pbx-nm b:not(.pbx-nm-p *)', bs => bs.map(b => b.textContent));
    assert.ok(rows.length && rows.every(r => /Rudy Gobert/.test(r)), 'only the NBA under is left: ' + rows.join(' | '));
    // a Prop explorer view saved before the board replaced it opens the board with the same sport, side and sort
    await p.evaluate(() => { location.hash = '#/lab' }); await p.waitForTimeout(400);
    await p.evaluate(() => window.flRecent.open({ kind: 'props', key: 'props:old', label: 'Prop explorer · NBA', open: { lab: { tool: 'props', sport: 'nba', filters: { sport: 'nba', side: 'under' }, sort: 'soon' } } }));
    await p.waitForSelector('.pbx-t tbody tr[data-pbi]', { timeout: 15000 }); await p.waitForTimeout(300);
    const h = await p.evaluate(() => location.hash); assert.match(h, /sport=nba/); assert.match(h, /side=under/); assert.match(h, /sort=start/);
    assert.deepStrictEqual(p.errors, []);
  });
  await t('saved boards: the free plan keeps one board and says how to get more', async () => {
    const p = await page();
    await p.evaluate(() => { window.flPlan = { can: f => f !== 'boards_unlimited' }; window.flBoards.make('Favorite players') });
    assert.strictEqual(await p.evaluate(() => window.flBoards.make('Best unders')), null);
    await p.evaluate(() => window.flPages.show('boards')); await p.waitForSelector('.bd-lim');
    assert.match(await p.textContent('.bd-lim'), /The free plan keeps one board/);
    assert.ok(!(await p.$('#bdNew')), 'no way to start a second board on the free plan');
    assert.deepStrictEqual(p.errors, []);
  });

  await t('Alerts: a followed pick taken off the board, then back on it, with links to that pick; per-player choices', async () => {
    const p = await page(); await explorer(p);
    const got = () => p.evaluate(() => window.flInbox.list().map(x => ({ kind: x.kind, title: x.title, link: x.link })));
    await p.evaluate(() => {
      localStorage.setItem('fl.pdFollow', JSON.stringify([{ k: 'pk-ja', id: 'prop:nba:Ja Morant:ast', name: 'Ja Morant', text: 'Over 7.5 assists', sport: 'nba', start: Date.now() + 2 * 36e5, at: Date.now() }]));
      localStorage.setItem('fl.follows', JSON.stringify([{ k: 'player', name: 'Anthony Edwards', lg: 'nba' }, { k: 'player', name: 'Rudy Gobert', lg: 'nba' }]));
      // the verified feed says these lines are open (the stand-in feed leaves them awaiting verification, which never rings)
      const M = window.flMarkets, real = M.open; M.open = q => real(q).map(m => ({ ...m, status: 'open' })); M.standing = () => ({ open: true, status: 'open' });
      window.flAlerts.check();
    });
    assert.deepStrictEqual(await got(), [], 'the first look only records where things stand');
    // the market leaves the board
    await p.evaluate(() => { window.flMarkets.removed = () => [{ name: 'Ja Morant', sport: 'nba', k: 'ast', removalReason: 'The provider no longer offers this line' }]; window.flAlerts.check() });
    let L = await got(); assert.strictEqual(L[0].kind, 'removed'); assert.match(L[0].title, /Ja Morant: taken off the board/);
    assert.deepStrictEqual(L[0].link, { page: 'predictions', pick: 'pk-ja' });
    // and comes back
    await p.evaluate(() => { window.flMarkets.removed = () => []; window.flAlerts.check() });
    L = await got(); assert.strictEqual(L[0].kind, 'reopened'); assert.match(L[0].title, /Ja Morant: back on the board/); assert.match(L.map(x => x.title).join(), /taken off/);
    assert.deepStrictEqual(L[0].link, { page: 'predictions', pick: 'pk-ja' });
    await p.evaluate(() => window.flAlerts.check()); assert.strictEqual((await got()).length, 2, 'said once');
    // per-player: line moves off for Edwards only
    await p.evaluate(() => { location.hash = '#/settings/alerts' }); await p.waitForSelector('#stAlerts'); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelectorAll('#stAlerts details').forEach(d => d.open = true));
    assert.ok(await p.$('[data-alpick="pk-ja|reopen"]'), 'a Reopened column for each pick'); assert.ok(await p.$('#al-pkReopen'), 'a Market reopened switch');
    await p.locator('[data-alplayer]').first().scrollIntoViewIfNeeded(); await shot(p, 'alerts-players-1440');
    await p.uncheck('[data-alplayer="nba:anthonyedwards|line"]');
    assert.deepStrictEqual(await p.evaluate(() => window.flAlerts.settings().players), { 'nba:anthonyedwards': { line: false } });
    await p.evaluate(() => { const F = window.flFeed, real = F.now(); F.now = () => real.map(m => m.name === 'Anthony Edwards' || m.name === 'Rudy Gobert' ? { ...m, line: m.line + 1 } : m); window.flAlerts.check() });
    L = await got(); const lines = L.filter(x => x.kind === 'line').map(x => x.title).join(' | ');
    assert.match(lines, /Rudy Gobert/); assert.doesNotMatch(lines, /Anthony Edwards/);
    assert.ok(L.find(x => /Rudy Gobert/.test(x.title)).link.lab, 'a line alert opens that player in the Lab');
    // the inbox files it under Picks
    await p.evaluate(() => { location.hash = '#/inbox' }); await p.waitForTimeout(400);
    assert.match(await p.textContent('#main, body'), /back on the board/);
    assert.deepStrictEqual(p.errors, []);
  });

  await browser.close(); srv.kill();
  console.log(`\n${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})();
