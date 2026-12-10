// Matchday, Dec 9: what the match and Soccer pages do when FotMob turns the server away, and the Stadium Gold look.
// A refused lineup is asked for once, then rests; where it would have been there is one calm line (or the lineups ESPN
// sent with the match), never an empty box. The league keeps its last good table on the device and says when it is
// from. Floodlight against the market draws with the shared chart tokens (accent for Floodlight, grey for the market).
// On Stadium Gold the game card is the standard dark card: no colour wash. Form shows goals on the shared bar chart.
// Run: node tests/design/d11_matchday_feeds.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const FX = require('./fx_match');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name, full) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`), fullPage: !!full }) };
const json = (r, body, status = 200, headers = {}) => r.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
const open = async (B, w, hash, o = {}) => { const p = await B.page(w, hash, { sport: 'soccer', tz: FX.TZ, clock: FX.NOW, before: async ctx => {
  await ctx.addInitScript(([th, ls]) => { localStorage.setItem('floodlight-theme', th); for (const [k, v] of Object.entries(ls || {})) localStorage.setItem(k, v) }, [o.theme || 'floodlight', o.ls]);
  await FX.feeds(ctx); if (o.routes) await o.routes(ctx) } }); await p.waitForTimeout(1200); return p };
const REFUSED = { error: 'unavailable', detail: 'FotMob refused our requests (HTTP 401)', retryAfter: 1800 };
const tab = async (p, name) => { await p.locator('#sheet .tabs .tab', { hasText: name }).first().click(); await p.waitForTimeout(900) };

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) await t(`a refused lineup at ${w}: asked once, one calm line, no empty box`, async () => {
    const asked = [];
    const p = await open(B, w, '#/match/m-pl2', { routes: ctx => ctx.route('**/api/fm/lineup**', r => { asked.push(r.request().url()); return json(r, REFUSED, 503, { 'retry-after': '1800' }) }) });
    await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await tab(p, 'Lineups');
    const r = await p.evaluate(() => { const pane = document.querySelector('#pane'); return { calm: [...pane.querySelectorAll('.md-calm')].map(x => x.textContent.trim()), text: pane.innerText,
      skel: pane.querySelectorAll('.skel').length, empty: [...pane.querySelectorAll('.note')].filter(x => !x.textContent.trim()).length, rest: (v => !!v && v.refused && v.until > Date.now())(JSON.parse(localStorage.getItem('fl.fmDown') || 'null')) } });
    assert.deepStrictEqual(r.calm, ['Lineups appear about an hour before kick-off.']); assert.ok(!/No predicted lineup|FotMob usually/.test(r.text), r.text.slice(0, 200));
    assert.strictEqual(r.skel, 0, 'a skeleton is still showing'); assert.strictEqual(r.empty, 0);
    assert.ok(r.rest, 'the rest was not kept');
    await shot(p, `match-lineups-refused-${w}`);
    // looking again (the other tabs and back, the overview card) sends nothing more
    const n = asked.length; await tab(p, 'Overview'); await tab(p, 'Lineups'); await tab(p, 'Pitch');
    assert.strictEqual(asked.length, n, 'asked again while resting: ' + asked.length); assert.ok(n >= 1 && n <= 3, 'requests: ' + n);   // states.js may retry a 503 twice, never more
    await p.context().close();
  });
  await t('FotMob refuses and ESPN has the lineups: they are shown instead', async () => {
    const p = await open(B, 1440, '#/match/m-pl1', { routes: ctx => ctx.route('**/api/fm/lineup**', r => json(r, REFUSED, 503, { 'retry-after': '1800' })) });
    await p.waitForSelector('#sheet .md-hero', { timeout: 15000 });
    const has = await p.evaluate(() => (S.summary?.rosters || []).some(r => r.roster?.length));
    await tab(p, 'Lineups');
    const r = await p.evaluate(() => ({ calm: document.querySelectorAll('#pane .md-calm').length, xi: document.querySelectorAll('#pane .xi-h, #pane .xi-v, #pane .lu').length }));
    if (has) { assert.ok(r.xi > 0, 'no lineup from the match feed'); assert.strictEqual(r.calm, 0) } else assert.strictEqual(r.calm, 1);
    await p.context().close();
  });
  await t('the league keeps its last good table on this device and says when it is from', async () => {
    const at = FX.NOW - 26 * 3600e3;
    const kept = { at, d: { id: 127, name: 'Ligat ha’Al', season: '2026/2027', fetched: Math.floor(at / 1000), legend: [], fixtures: [],
      table: [{ rank: 1, id: '8208', name: 'Maccabi Tel Aviv', played: 12, wins: 9, draws: 2, losses: 1, goals: '27-9', gd: 18, pts: 29 }, { rank: 2, id: '6182', name: 'Hapoel Be’er Sheva', played: 12, wins: 8, draws: 2, losses: 2, goals: '22-11', gd: 11, pts: 26 }] } };
    let asked = 0;
    const p = await open(B, 1440, '#/soccer', { ls: { 'fl.fmLg.isr.1': JSON.stringify(kept) }, routes: ctx => ctx.route('**/api/fm/league**', r => { asked++; return json(r, REFUSED, 503, { 'retry-after': '1800' }) }) });
    await p.waitForSelector('#groups .gc', { timeout: 15000 });
    await p.evaluate(() => openLeague('isr.1')); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({ rows: document.querySelectorAll('#pane table tbody tr').length, note: document.querySelector('#pane [data-fl-stale]')?.textContent || '', text: document.querySelector('#pane').innerText }));
    assert.strictEqual(r.rows, 2, r.text.slice(0, 200)); assert.match(r.note, /this is the table from Dec 7, \d/); assert.ok(asked >= 1 && asked <= 3, 'requests: ' + asked);
    await p.context().close();
    // with nothing kept: one line saying so, and when we look again
    const q = await open(B, 1440, '#/soccer', { routes: ctx => ctx.route('**/api/fm/league**', r => json(r, REFUSED, 503, { 'retry-after': '1800' })) });
    await q.waitForSelector('#groups .gc', { timeout: 15000 }); await q.evaluate(() => openLeague('isr.1')); await q.waitForTimeout(1500);
    const text = await q.evaluate(() => document.querySelector('#pane').innerText);
    assert.match(text, /isn’t available right now.*We’ll check again at \d/s); assert.strictEqual(await q.evaluate(() => document.querySelectorAll('#pane .skel').length), 0);
    await q.context().close();
  });
  for (const w of [1440, 390]) await t(`Stadium Gold at ${w}: the standard dark card, gold Floodlight bar, grey market bar`, async () => {
    const p = await open(B, w, '#/soccer', { theme: 'stadium-gold' }); await p.waitForSelector('#groups .gc', { timeout: 15000 });
    const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const r = await p.evaluate(() => { const cs = (el, k) => getComputedStyle(el)[k], lead = document.querySelector('.md-lead .gc'), probe = document.createElement('i'); document.body.append(probe);
      const tok = v => { probe.style.background = v; return cs(probe, 'backgroundColor') }; const kit = tone => { const d = document.createElement('div'); d.innerHTML = flKit.bar({ label: 'x', value: .5, tone }); document.body.append(d); const f = d.querySelector('.kit-bar-f'); return [cs(f, 'backgroundImage'), cs(f, 'backgroundColor')] }, both = el => [cs(el, 'backgroundImage'), cs(el, 'backgroundColor')], th = el => Math.round(el.parentElement.getBoundingClientRect().height);
      const um = document.querySelector('#groups .md-bar.mdl u, #groups .gc-bar.mdl u'), uk = document.querySelector('#groups .md-bar.mkt u, #groups .gc-bar.mkt u');
      return { ours: kit('is-lg is-ours'), mk: kit('is-lg is-mkt'), um: both(um), uk: both(uk), h: [th(um), th(uk)], theme: document.documentElement.dataset.theme, bgs: [...document.querySelectorAll('#groups .gc')].map(x => cs(x, 'backgroundImage')), lead: cs(lead, 'backgroundImage'),
        mdl: cs(document.querySelector('#groups .md-bar.mdl u, #groups .gc-bar.mdl u'), 'backgroundColor'), mkt: cs(document.querySelector('#groups .md-bar.mkt u, #groups .gc-bar.mkt u'), 'backgroundColor'),
        fill: tok('var(--accent-fill)'), grey: tok('var(--k-ink-3)') } });
    assert.strictEqual(r.theme, 'stadium-gold');
    assert.ok(!/linear-gradient\(1[0-9]{2}deg|linear-gradient\(2[0-9]{2}deg/.test(r.lead), 'the featured card still has a colour wash: ' + r.lead.slice(0, 120));
    // any team glow is faint: no stop stronger than a sixth of the colour
    for (const bg of r.bgs) for (const a of (bg.match(/(?:rgba|color)\([^)]*\)/g) || []).map(c => { const m = c.match(/[\d.]+/g) || []; return /^rgba/.test(c) ? +m[3] : c.includes('/') ? +m[m.length - 1] : 1 })) assert.ok(isNaN(a) || a <= .2 || a === 1, 'a strong team wash: ' + bg.slice(0, 160));
    // the shared thick bar (flKit.bar is-lg, docs/components.md): 12 px, the gold Floodlight fill and the grey market fill
    assert.strictEqual(r.um[0], r.ours[0], 'Floodlight bar is not the shared gold fill'); assert.strictEqual(r.uk[1], r.mk[1], 'market bar is not the shared grey'); assert.deepStrictEqual(r.h, [12, 12]);
    for (const c of [(r.um[0].match(/rgba?\([^)]*\)/) || [r.mdl])[0], r.mkt]) { const [R, G, Bl] = rgb(c); assert.ok(!(Bl > R + 20 && Bl > G + 20 && R > G), 'purple: ' + c) }
    await shot(p, `soccer-hub-gold-${w}`, w === 1440);
    await p.context().close();
  });
  for (const w of [1440, 390]) await t(`match page at ${w}: shared bar tokens, goals on the shared chart, the hero fits, Back returns to Soccer`, async () => {
    const p = await open(B, w, '#/soccer'); await p.waitForSelector('#groups .gc', { timeout: 15000 });
    const was = await p.evaluate(() => location.hash); assert.match(was, /^(#\/soccer)?$/);   // the list's own address (Soccer is the front page)
    await p.locator('#groups .gc-b', { hasText: 'Liverpool' }).first().click(); await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await p.waitForTimeout(1500);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/match/m-pl2');
    const r = await p.evaluate(() => { const cs = (el, k) => getComputedStyle(el)[k], probe = document.createElement('i'); document.body.append(probe); const tok = v => { probe.style.background = v; return cs(probe, 'backgroundColor') }; const kit = tone => { const d = document.createElement('div'); d.innerHTML = flKit.bar({ label: 'x', value: .5, tone }); document.body.append(d); const f = d.querySelector('.kit-bar-f'); return [cs(f, 'backgroundImage'), cs(f, 'backgroundColor')] }, both = el => [cs(el, 'backgroundImage'), cs(el, 'backgroundColor')], th = el => Math.round(el.parentElement.getBoundingClientRect().height);
      const um = document.querySelector('#sheet .md-pv-r.pick .md-bar.mdl u'), uk = document.querySelector('#sheet .md-pv-r .md-bar.mkt u');
      const box = s => document.querySelector(s).getBoundingClientRect(), ko = box('#sheet .md-sb-mid'), ts = [...document.querySelectorAll('#sheet .md-sb-t')].map(x => x.getBoundingClientRect()), sheet = box('#sheet');
      const tabs = document.querySelector('#sheet .md-stick .tabs'), tr = tabs.getBoundingClientRect();
      return { ours: kit('is-lg is-ours'), mk: kit('is-lg is-mkt'), um: both(um), uk: both(uk), h: [th(um), th(uk)], mdl: cs(um, 'backgroundColor'), mkt: cs(document.querySelector('#sheet .md-pv-r .md-bar.mkt u'), 'backgroundColor'), fill: tok('var(--accent-fill, var(--k-line))'), grey: tok('var(--k-ink-3)'),
        labels: [...new Set([...document.querySelectorAll('#sheet .md-pv-r .md-bar em')].map(x => x.textContent))], charts: [...document.querySelectorAll('#sheet .mc-form .md-fm-g')].map(g => g.querySelector('small').textContent + ' / ' + (g.querySelector('.kit-bars svg')?.getAttribute('aria-label') || '')),
        clear: ts[0].right <= ko.left + 1 && ko.right <= ts[1].left + 1, inside: ts[0].left >= sheet.left - 1 && ts[1].right <= sheet.right + 1, over: document.documentElement.scrollWidth > innerWidth + 1,
        tabsIn: tr.left >= sheet.left - 1 && tr.right <= sheet.right + 1, ox: cs(tabs, 'overflowX'), tabH: Math.min(...[...tabs.querySelectorAll('.tab')].map(x => x.getBoundingClientRect().height)), n: tabs.querySelectorAll('.tab').length } });
    const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    assert.strictEqual(r.um[0], r.ours[0], 'the shared gold fill'); assert.strictEqual(r.uk[1], r.mk[1], 'the shared grey'); assert.deepStrictEqual(r.h, [12, 12]); assert.deepStrictEqual(r.labels, ['Floodlight', 'Market']);
    assert.strictEqual(r.charts.length, 2); assert.match(r.charts[0], /^Goals scored, last 5 \/ Liverpool goals, last 5 games\. Oldest first: 2, 1, 1, 3, 2\./); assert.match(r.charts[1], /Chelsea goals, last 5 games\. Oldest first: 0, 1, 2, 2, 0\./);   // from the feed's results and scores, nothing estimated
    assert.ok(r.clear, 'the kick-off time runs under a crest'); assert.ok(r.inside, 'a team is cut off'); assert.ok(!r.over, 'the page scrolls sideways');
    assert.ok(r.tabsIn && /auto|scroll/.test(r.ox) && r.tabH >= 44 && r.n === 10, JSON.stringify([r.tabsIn, r.ox, r.tabH, r.n]));
    // every tab can be reached at this width
    await p.evaluate(() => [...document.querySelectorAll('#sheet .md-stick .tabs .tab')].pop().scrollIntoView({ inline: 'end', block: 'nearest' })); await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => { const t = [...document.querySelectorAll('#sheet .md-stick .tabs .tab')].pop().getBoundingClientRect(), s = document.querySelector('#sheet').getBoundingClientRect(); return t.right <= s.right + 1 && t.left >= s.left - 1 }), 'the last tab cannot be reached');
    await shot(p, `match-page-${w}`);
    await p.goBack(); await p.waitForTimeout(900);
    assert.strictEqual(await p.evaluate(() => location.hash), was, 'Back went somewhere else'); assert.ok(await p.evaluate(() => !document.querySelector('#sheet .md-hero') && !!document.querySelector('#groups .gc')), 'Back did not return to the list');
    await p.goForward(); await p.waitForTimeout(1500);
    assert.strictEqual(await p.evaluate(() => location.hash), '#/match/m-pl2'); assert.ok(await p.evaluate(() => !!document.querySelector('#sheet .md-hero')), 'Forward did not reopen the match');
    await p.context().close();
  });
  // ---- Dec 9, second pass ----
  await t('a match from the all-competitions list: its table is asked by its real league, never "all" (HTTP 400)', async () => {
    const bad = [], ev = FX.match('m-x9', 'all', FX.T.liv, FX.T.che, 'pre', FX.et(12, 8, 19, 0), [0, 0], { form: ['WWWDW', 'LDWWD'], season: '2026-27-english-premier-league' })[1];
    ev.uid = 's:600~l:23~e:m-x9';
    const p = await open(B, 1440, '#/soccer', { routes: async ctx => {
      await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/all\/scoreboard/, r => json(r, { events: [ev], leagues: [{ id: '23', slug: 'eng.1', name: 'English Premier League' }] }));
      await ctx.route(/site\.api\.espn\.com\/apis\/v2\/sports\/soccer\/all\/standings/, r => { bad.push(r.request().url()); return json(r, { code: 400 }, 400) });
      await ctx.route('**/api/forecast/list', r => json(r, { matches: [] })) } });
    await p.waitForSelector('#groups .gc', { timeout: 15000 }); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => { const e = S.events.get('m-x9'); const P = predict(e); return { slug: e.slug, real: e.summarySlug, ready: P.ready, reason: P.reason, card: [...document.querySelectorAll('#groups .gc')].find(c => /Liverpool/.test(c.textContent) && /7:00/.test(c.textContent))?.querySelector('.gc-pick')?.textContent.replace(/\s+/g, ' ').trim() || '' } });
    assert.strictEqual(r.slug, 'all'); assert.strictEqual(r.real, 'eng.1'); assert.ok(r.ready, 'not ready: ' + r.reason); assert.deepStrictEqual(bad, [], 'asked for the table of "all"');
    assert.match(r.card, /(Strong lean|Lean|Toss-up).*Floodlight ?\d+%/, 'no Floodlight chance on the card: ' + r.card);
    // with no league index either, the match still never asks for "all" and says nothing about a failed table
    const q = await open(B, 1440, '#/soccer', { routes: async ctx => {
      await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/all\/scoreboard/, r => json(r, { events: [{ ...ev, uid: '' }], leagues: [] }));
      await ctx.route(/site\.api\.espn\.com\/apis\/v2\/sports\/soccer\/all\/standings/, r => { bad.push(r.request().url()); return json(r, { code: 400 }, 400) }) } });
    await q.waitForSelector('#groups .gc', { timeout: 15000 }); await q.waitForTimeout(1500);
    const r2 = await q.evaluate(() => { const P = predict(S.events.get('m-x9')); return { reason: P.reason, failed: Object.keys(S.standFail) } });
    assert.deepStrictEqual(bad, []); assert.ok(r2.reason !== 'standings-failed' && !r2.failed.includes('all'), JSON.stringify(r2));
    await p.context().close(); await q.context().close();
  });
  await t('upcoming cards: our own chance where the forecast list has none, and an initials badge for a team with no logo', async () => {
    const p = await open(B, 1440, '#/soccer', { routes: ctx => ctx.route('**/api/forecast/list', r => json(r, { matches: [] })) });
    await p.waitForSelector('#groups .gc', { timeout: 15000 }); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => { const cards = [...document.querySelectorAll('#groups .gc.is-pre')], of = n => cards.find(c => c.textContent.includes(n));
      const liv = of('Liverpool'), aja = of('Ajax'), P = fcApplySoccer(S.events.get('m-pl2'), predict(S.events.get('m-pl2')));
      return { pick: liv?.querySelector('.gc-pick')?.textContent.replace(/\s+/g, ' ').trim() || '', own: Math.round((P.final || P.model)[P.pick] * 100), none: !!aja && !aja.querySelector('.gc-pick .gc-bar.mdl'),
        badges: cards.every(c => [...c.querySelectorAll('.gc-t')].every(tm => { const b = tm.querySelector('.fl-mono.gc-logo, img.gc-logo'); return b && (b.tagName === 'IMG' ? b.naturalWidth > 1 : /^[A-Z0-9À-Þ]{1,2}$/.test(b.textContent)) })) } });
    assert.match(r.pick, new RegExp(`Floodlight ?${r.own}%`), 'the card and the match page disagree: ' + r.pick + ' v ' + r.own);
    assert.ok(r.none, 'a chance was shown for a match with no table, form or market'); assert.ok(r.badges, 'a team has neither a logo nor its initials');
    assert.ok(await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = flCard({ gc: true, state: 'pre', a: { name: 'Real Sociedad' }, b: { name: 'Girona', logo: '' }, date: new Date() }); return [...d.querySelectorAll('.gc-t .fl-mono.gc-logo')].map(x => x.textContent).join() === 'RS,GI' }), 'no initials badge for a team with no logo');
    await p.context().close();
  });
  await t('team news that did not load is no panel; the squad lists that did are "Injuries and suspensions"', async () => {
    const p = await open(B, 1440, '#/match/m-pl2', { routes: ctx => ctx.route('**/api/tm/squad**', r => json(r, { error: 'team not found' })) });
    await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await tab(p, 'Lineups'); await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({ text: document.querySelector('#pane').innerText, boxes: document.querySelectorAll('#pane .news-out').length, skel: document.querySelectorAll('#pane .skel').length }));
    assert.ok(!/unavailable|No squad news/i.test(r.text), r.text.slice(0, 200)); assert.strictEqual(r.boxes, 0); assert.strictEqual(r.skel, 0);
    await p.context().close();
    const q = await open(B, 1440, '#/match/m-pl2', { routes: ctx => ctx.route('**/api/tm/squad**', r => json(r, { players: [{ name: 'A. Player', status: { kind: 'injured', text: 'Knee injury' } }, { name: 'B. Player' }] })) });
    await q.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await tab(q, 'Lineups'); await q.waitForTimeout(800);
    const text = await q.evaluate(() => document.querySelector('#pane').innerText);
    assert.match(text, /Injuries and suspensions/i); assert.match(text, /A\. Player/); assert.ok(!/Team news · unavailable/i.test(text));
    await q.context().close();
  });
  for (const w of [1440, 390]) await t(`Stadium Gold match page at ${w}: the dark card with thin team-colour edges, gold goals bars with values and opponents`, async () => {
    const p = await open(B, w, '#/match/m-pl2', { theme: 'stadium-gold' }); await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => { const cs = (el, k) => getComputedStyle(el)[k], hero = document.querySelector('#sheet .md-hero'), probe = document.createElement('i'); document.body.append(probe);
      const tok = v => { probe.style.background = v; return cs(probe, 'backgroundColor') }, svg = document.querySelector('#sheet .mc-form .md-fm-g svg');
      return { bg: cs(hero, 'backgroundImage'), size: cs(hero, 'backgroundSize'), kb: getComputedStyle(svg).getPropertyValue('--kb-n').trim(), full: svg.classList.contains('is-full'), label: svg.getAttribute('aria-label'),
        vals: [...svg.querySelectorAll('text.vl')].map(x => x.textContent), ax: [...svg.querySelectorAll('text.ax:not(.d)')].map(x => x.textContent), w: svg.getBoundingClientRect().width, fill: tok('var(--accent-fill)'), over: document.documentElement.scrollWidth > innerWidth + 1,
        stop: cs(svg.querySelector('stop.g-n.t'), 'stopColor') } });
    assert.match(r.size, /^2px 44px, 2px 44px/, 'no thin team-colour edges: ' + r.size); assert.ok(!/color-mix|, transparent|rgba\(0, 0, 0, 0\)/.test(r.bg.split('), linear-gradient').slice(0, 2).join('')), 'a colour wash: ' + r.bg.slice(0, 160));
    assert.ok(r.full, 'not the full chart'); assert.match(r.label, /^Liverpool goals, last 5 games\. Oldest first: 2, 1, 1, 3, 2\./);
    assert.deepStrictEqual(r.vals, ['2', '1', '1', '3', '2']); assert.strictEqual(r.ax.length, 5, 'an opponent under each bar: ' + r.ax.join()); assert.ok(r.w >= 240, 'chart width ' + r.w); assert.ok(!r.over);
    const n = (r.stop.match(/-?[\d.]+/g) || []).map(Number), gold = /^oklab/.test(r.stop) ? n[0] > .6 && Math.abs(n[1]) < .06 && n[2] > .07 : n[0] > 150 && n[1] > 110 && n[2] < n[1] - 30;   // light, warm, no red or blue lean
    assert.ok(gold, 'the value bars are not gold: ' + r.stop);
    await shot(p, `match-gold-${w}`);
    await p.context().close();
  });
  // ---- Dec 9, third pass ----
  for (const w of [1440, 390]) await t(`Stats at ${w}: each side's value on a shared bar, the side with more in gold`, async () => {
    const p = await open(B, w, '#/match/m-pl1'); await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await tab(p, 'Stats');
    const r = await p.evaluate(() => { const cs = (el, k) => getComputedStyle(el)[k], rows = [...document.querySelectorAll('#pane .md-cmp-r')];
      return { rows: rows.map(x => ({ label: x.getAttribute('aria-label'), vals: [...x.querySelectorAll('b')].map(b => b.textContent), lead: [...x.querySelectorAll('b')].map(b => b.classList.contains('lead')),
        fills: [...x.querySelectorAll('.kit-bar-t')].map(tk => ({ lead: tk.classList.contains('lead'), w: tk.querySelector('.kit-bar-f').getBoundingClientRect().width, bg: cs(tk.querySelector('.kit-bar-f'), 'backgroundImage') })) })),
        names: [...document.querySelectorAll('#pane .md-cmp-s b')].map(x => x.textContent), old: document.querySelectorAll('#pane .sx-key, #pane .sx-row').length, over: document.documentElement.scrollWidth > innerWidth + 1, note: document.querySelector('#pane .md-cmp-n')?.textContent || '' } });
    assert.deepStrictEqual(r.names, ['Arsenal', 'Man City']); assert.strictEqual(r.old, 0); assert.ok(!r.over);
    assert.deepStrictEqual(r.rows.map(x => x.label), ['Shots: Arsenal 11, Man City 9', 'Shots on target: Arsenal 5, Man City 3', 'Corners: Arsenal 4, Man City 6', 'Pass accuracy: Arsenal 86%, Man City 89%']);
    assert.deepStrictEqual(r.rows.map(x => x.lead), [[true, false], [true, false], [false, true], [false, true]]);
    for (const x of r.rows) { const [l, rt] = x.fills; assert.ok(l.w > 0 && rt.w > 0); assert.strictEqual(l.lead, x.lead[0]); assert.strictEqual(rt.lead, x.lead[1]);
      assert.match((l.lead ? l : rt).bg, /gradient/); assert.strictEqual((l.lead ? rt : l).bg, 'none', 'the trailing side is not the neutral grey') }
    assert.ok(r.rows[0].fills[0].w > r.rows[0].fills[1].w, 'bars are not to one scale'); assert.match(r.note, /4 stats from the match feed/);
    await shot(p, `match-stats-${w}`);
    await p.context().close();
  });
  for (const w of [1440, 390]) await t(`H2H at ${w}: the last five as result chips with a summary line and n`, async () => {
    const p = await open(B, w, '#/match/m-pl1'); await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await tab(p, 'H2H');
    const r = await p.evaluate(() => ({ sum: document.querySelector('#pane .md-h2h-s')?.textContent.replace(/\s+/g, ' ').trim(), chips: [...document.querySelectorAll('#pane .md-h2h-c li')].map(li => [li.querySelector('i').textContent, li.querySelector('b').textContent, li.querySelector('small').textContent].join(' ')),
      clipped: [...document.querySelectorAll('#pane .md-h2h-c small')].filter(x => x.scrollWidth > x.clientWidth + 1).length, list: document.querySelectorAll('#pane .h2h-r').length, over: document.documentElement.scrollWidth > innerWidth + 1 }));
    assert.strictEqual(r.sum, 'Arsenal: 1 win, 2 draws, 2 losses in the last 5 meetings (n = 5)');
    assert.deepStrictEqual(r.chips.map(c => c.replace(/ [A-Z][a-z]{2} \d{4}$/, '')), ['D 2-2', 'D 0-0', 'W 1-0', 'L 1-4', 'L 1-3']); assert.ok(r.chips.every(c => / [A-Z][a-z]{2} \d{4}$/.test(c)), 'a chip has no date: ' + r.chips.join('|'));
    assert.strictEqual(r.clipped, 0, 'a date is cut off'); assert.strictEqual(r.list, 5); assert.ok(!r.over);
    await shot(p, `match-h2h-${w}`);
    await p.context().close();
  });
  for (const w of [1440, 390]) await t(`Soccer at ${w}: "Our prediction" chip on every upcoming card we predict, and Best edges from the model against the market`, async () => {
    const p = await open(B, w, '#/soccer'); await p.waitForSelector('#groups .gc', { timeout: 15000 }); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => { const pre = [...document.querySelectorAll('#groups .gc.is-pre')];
      return { cards: pre.map(c => ({ name: c.querySelector('.gc-n').textContent, tag: c.querySelector('.gc-tag')?.textContent || '', chip: c.querySelector('.gc-pick .gc-note')?.textContent || '', bar: c.querySelector('.gc-bar.mdl b')?.textContent || '' })),
        live: [...document.querySelectorAll('#groups .gc.is-live .gc-note')].length, edges: [...document.querySelectorAll('.md-edge')].map(b => ({ m: b.querySelector('.md-edge-m').firstChild.textContent, pick: b.querySelector('.md-edge-p b').textContent, vals: [...b.querySelectorAll('.kit-mvm-v')].map(x => x.textContent), gap: b.querySelector('.kit-mvm-gap b')?.textContent, ev: b.dataset.ev })),
        why: document.querySelector('.md-edges .md-why')?.textContent || '', first: document.querySelector('#groups > :first-child')?.className, secs: [...document.querySelectorAll('#groups .md-sec-h')].map(x => x.textContent.replace(/\s*\d+$/, '')), over: document.documentElement.scrollWidth > innerWidth + 1 } });
    for (const c of r.cards) { if (/lean|Toss-up/i.test(c.tag)) { assert.match(c.chip, /^Our prediction \d+%$/, c.name + ': ' + c.chip); assert.strictEqual(c.chip.match(/\d+%/)[0], c.bar, 'chip and bar disagree on ' + c.name) } else assert.strictEqual(c.chip, '', 'a chance with no prediction on ' + c.name) }
    assert.ok(r.cards.filter(c => c.chip).length >= 4, 'chips: ' + JSON.stringify(r.cards)); assert.strictEqual(r.live, 0);
    assert.deepStrictEqual(r.edges.map(e => [e.m, e.pick, ...e.vals, e.gap]), [['Liverpool v Chelsea', 'Liverpool', '56%', '49%', '+7.0'], ['Barcelona v Atlético', 'Barcelona', '52%', '50%', '+2.0']]);   // Real Madrid (41 v 44) is below the market: no edge
    assert.match(r.why, /model against the market price, 3 upcoming matches with both compared/); assert.match(r.first, /md-edges/); assert.deepStrictEqual(r.secs, ['Live now', 'Upcoming', 'Final']); assert.ok(!r.over);
    await shot(p, `soccer-edges-${w}`);
    await p.locator('.md-edge').first().click(); await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); assert.strictEqual(await p.evaluate(() => location.hash), '#/match/m-pl2');
    await p.context().close();
    // no market price anywhere: no edge to state, so no strip
    const q = await open(B, w, '#/soccer', { routes: async ctx => { await ctx.route('**/api/kalshi/events**', r => json(r, { events: [] })); await ctx.route('**/api/forecast/list', r => json(r, { matches: FX.FORECASTS.matches.map(m => ({ ...m, market: null })) })) } });
    await q.waitForSelector('#groups .gc', { timeout: 15000 }); await q.waitForTimeout(1200);
    assert.strictEqual(await q.evaluate(() => document.querySelectorAll('.md-edges').length), 0);
    await q.context().close();
  });
  /* live review of v1.110 (msg-18): FotMob refusing shows no error badge, Stadium Gold comparisons are gold against
     grey with team colour only as a thin accent, form uses the win, draw and loss tokens, and the live strip is calmer */
  for (const w of [1280, 390]) await t(`Stadium Gold soccer at ${w}: FotMob refused leaves no error badge, cards carry short colour ticks, the strip holds six at most`, async () => {
    const p = await open(B, w, '#/soccer', { theme: 'stadium-gold', routes: ctx => ctx.route('**/api/fm/league**', r => json(r, REFUSED, 503, { 'retry-after': '1800' })) });
    await p.waitForSelector('#groups .gc', { timeout: 15000 }); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => { const rgb = c => { const x = document.createElement('i'); x.style.color = c; document.body.append(x); const v = getComputedStyle(x).color; x.remove(); return v };
      const tk = document.getElementById('ticker'), cs = getComputedStyle(tk);
      return { chips: [...document.querySelectorAll('#chips .chip')].map(c => c.textContent.replace(/\s+/g, ' ').trim()), badges: [...document.querySelectorAll('#chips .chip b')].map(b => ({ t: b.textContent.trim(), bg: getComputedStyle(b).backgroundColor })),
        notes: document.querySelectorAll('#chips .note, #chips [role="alert"]').length, edge: getComputedStyle(document.querySelector('#groups .gc')).backgroundSize,
        sliver: [...document.querySelectorAll('#groups .gc .gc-sliver .a, #groups .gc .gc-sliver .b')].slice(0, 2).map(x => getComputedStyle(x).backgroundColor), gold: rgb(getComputedStyle(document.documentElement).getPropertyValue('--accent-fill')), grey: rgb(getComputedStyle(document.documentElement).getPropertyValue('--loss')),
        tks: tk.querySelectorAll('.tk').length, gap: parseFloat(cs.columnGap), smooth: cs.scrollBehavior, snap: cs.scrollSnapType, over: document.documentElement.scrollWidth > innerWidth + 1 } });
    assert.ok(!r.chips.some(c => /Israeli/.test(c)), 'a pill for a league with nothing to open: ' + r.chips.join('|')); assert.strictEqual(r.notes, 0);
    assert.ok(r.badges.length >= 2 && r.badges.every(b => /^\d+ live$/.test(b.t) && /rgba\(0, 0, 0, 0\)|transparent/.test(b.bg)), 'a filled badge on a pill: ' + JSON.stringify(r.badges));
    assert.match(r.edge, /^2px 28px, 2px 28px/, 'card edges: ' + r.edge); assert.deepStrictEqual(r.sliver, [r.gold, r.grey]);
    assert.ok(r.tks >= 3 && r.tks <= 6, 'strip items: ' + r.tks); assert.ok(r.gap >= 14, 'strip gap ' + r.gap); assert.strictEqual(r.smooth, 'smooth'); assert.match(r.snap, /^x/); assert.ok(!r.over);
    await shot(p, `soccer-hub-${w}`);
    await p.context().close();
  });
  for (const w of [1280, 390]) await t(`Stadium Gold match page at ${w}: gold against grey possession and stats on shared bars and cards, token form chips`, async () => {
    const p = await open(B, w, '#/match/m-pl1', { theme: 'stadium-gold' }); await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const rgb = c => { const x = document.createElement('i'); x.style.color = c; document.body.append(x); const v = getComputedStyle(x).color; x.remove(); return v }, root = getComputedStyle(document.documentElement), v = n => rgb(root.getPropertyValue(n));
      const ring = [...document.querySelectorAll('#sheet .sx-ring circle')].slice(0, 2).map(c => getComputedStyle(c).stroke), form = k => getComputedStyle(document.querySelector('#sheet .md-hero .md-wdl i.r-' + k) || document.body);
      return { ring, gold: v('--accent-fill'), grey: v('--loss'), win: v('--win'), lead: document.querySelector('#sheet .sx-poss').className, w: form('W').backgroundColor, l: form('L').color,
        hero: getComputedStyle(document.querySelector('#sheet .md-hero')).backgroundSize, km: [...document.querySelectorAll('#sheet .md-km-i.k-goal')].map(x => getComputedStyle(x).backgroundImage), cards: document.querySelectorAll('#sheet .mc-c.kit-card > .kit-card-h').length, all: document.querySelectorAll('#sheet .mc-c').length,
        bars: [...document.querySelectorAll('#sheet .mc-stats .md-cmp.lite .md-cmp-t')].filter(b => b.getBoundingClientRect().width > 24).length, over: document.documentElement.scrollWidth > innerWidth + 1 } });
    assert.match(r.lead, /lead-a/); assert.deepStrictEqual(r.ring, [r.gold, r.grey], 'possession ring: the leader (Man City, the track) is gold, the other grey');
    assert.strictEqual(r.w, r.win); assert.strictEqual(r.l, r.grey); assert.match(r.hero, /^2px 44px, 2px 44px/); assert.ok(r.km.length && r.km.every(b => b === 'none'), 'a colour wash on a key moment');
    assert.ok(r.all > 2 && r.cards === r.all, `shared cards ${r.cards} of ${r.all}`); assert.strictEqual(r.bars, 8, 'overview stats bars'); assert.ok(!r.over);
    await shot(p, `match-gold-${w}`);
    await p.context().close();
  });
  /* msg-21: a big scoreboard with a labelled market-chance bar, key player props on the shared chart and hit-rate chip,
     gold against grey lineups, and nothing clipped at 390 */
  const NOWMS = +new Date(FX.NOW), gl = vals => vals.map((v, i) => [v, i % 2, 90, 'Team B', 'TMB', new Date(NOWMS - (i + 1) * 7 * 864e5).toISOString().slice(0, 10)]);
  const sprop = (player, team, opp, k, label, line, vals) => ({ player, team, teamName: team, opp, oppName: opp, k, label, line, side: 'over', n: vals.length, books: ['draftkings'], offers: [{ book: 'draftkings', line, pOver: .5 }], games: gl(vals),
    mid: 'mk_' + player.replace(/\W/g, ''), eventId: 'm-pl2', status: 'open', verifiedAt: Math.round((NOWMS - 120e3) / 1000), firstSeen: Math.round((NOWMS - 36e5) / 1000), start: new Date(NOWMS + 70 * 6e4).toISOString(), matchup: 'schedule', home: true });
  const SBOARD = { sport: 'soccer', verified: true, removed: [], checked: 3, at: Math.round(NOWMS / 1000) - 60, rows: [sprop('Mohamed Salah', 'Liverpool', 'Chelsea', 'shots', 'Shots', 2.5, [4, 3, 5, 2, 4, 3, 6, 1, 3, 4, 5, 2]),
    sprop('Cole Palmer', 'Chelsea', 'Liverpool', 'sot', 'Shots on target', 0.5, [1, 2, 0, 1, 1, 3, 0, 1, 2, 1, 1, 0]), sprop('Erling Haaland', 'Man City', 'Arsenal', 'shots', 'Shots', 3.5, [5, 4, 6, 3, 4, 5, 2, 6, 4, 5]), sprop('Thin Sample', 'Liverpool', 'Chelsea', 'shots', 'Shots', 1.5, [2, 1, 3])] };
  const board = ctx => ctx.route('**/api/lab/board?sport=soccer*', r => json(r, SBOARD));
  for (const w of [1280, 390]) await t(`Upcoming match at ${w}: big scoreboard, labelled market chance, key player props on the shared chart`, async () => {
    const p = await open(B, w, '#/match/m-pl2', { theme: 'stadium-gold', routes: board }); await p.waitForSelector('#sheet .md-hero', { timeout: 15000 });
    await p.waitForSelector('#sheet .mc-props .md-prop', { timeout: 15000 }); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)], cut = el => el.scrollWidth > el.clientWidth + 1;
      return { crest: Math.round(q('#sheet .md-hero .md-sb-crest').getBoundingClientRect().width), ko: parseFloat(getComputedStyle(q('#sheet .md-sb-ko')).fontSize), mkt: q('#sheet .md-mkt')?.getAttribute('aria-label') || '', vals: all('#sheet .md-mkt-v b').map(b => b.textContent),
        sliver: all('#sheet .md-hero > .gc-sliver').length, props: all('#sheet .md-prop').map(li => ({ name: li.querySelector('.md-prop-h b').textContent, what: li.querySelector('.md-prop-h small').textContent, hr: li.querySelector('.kit-hr')?.getAttribute('aria-label') || '', chart: !!li.querySelector('.kit-bars svg'), wide: li.querySelector('.kit-bars').getBoundingClientRect().right <= li.getBoundingClientRect().right + 1 })),
        why: q('.mc-props .md-why')?.textContent || '', clipped: all('#sheet .md-mkt-v span, #sheet .md-prop-h small, #sheet .kit-hr, #sheet .md-sb-ko, #sheet .tabs .tab').filter(cut).map(x => x.className + ':' + x.textContent.trim().slice(0, 24)), over: document.documentElement.scrollWidth > innerWidth + 1 } });
    assert.ok(r.crest >= (w < 720 ? 64 : 96), 'crest ' + r.crest); assert.ok(r.ko >= (w < 720 ? 30 : 56), 'kick-off size ' + r.ko);
    assert.match(r.mkt, /^Market chance, Kalshi: Liverpool \d+ percent, Draw \d+ percent, Chelsea \d+ percent$/); assert.strictEqual(r.vals.length, 3); assert.strictEqual(r.sliver, 0, 'two chance bars under the scoreboard');
    assert.deepStrictEqual(r.props.map(x => x.name).sort(), ['Cole Palmer', 'Mohamed Salah'], 'only this match, only lines with five games');
    for (const x of r.props) { assert.match(x.what, /^Over \d+(\.\d)? Shots/); assert.match(x.hr, /^Last 10.*: \d+%, \d+ of \d+/, x.hr); assert.ok(x.chart && x.wide, 'chart on ' + x.name) }
    assert.match(r.why, /same feed as Home and the Lab/); assert.deepStrictEqual(r.clipped, []); assert.ok(!r.over);
    await shot(p, `match-pre-${w}`);
    await p.context().close();
    // no open lines for this match: no section, and no market price: no bar
    const q = await open(B, w, '#/match/m-pl2', { theme: 'stadium-gold', routes: async ctx => { await ctx.route('**/api/lab/board?sport=soccer*', r => json(r, { ...SBOARD, rows: [] })); await ctx.route('**/api/kalshi/events**', r => json(r, { events: [] })) } });
    await q.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await q.waitForTimeout(2500);
    assert.deepStrictEqual(await q.evaluate(() => [document.querySelectorAll('#sheet .mc-props').length, document.querySelectorAll('#sheet .md-mkt').length]), [0, 0]);
    await q.context().close();
  });
  for (const w of [1280, 390]) await t(`Stadium Gold lineups at ${w}: home ringed gold, away neutral grey, no clipped pills or numbers on the page`, async () => {
    const p = await open(B, w, '#/match/m-pl1', { theme: 'stadium-gold' }); await p.waitForSelector('#sheet .md-hero', { timeout: 15000 }); await tab(p, 'Lineups'); await p.waitForSelector('#pane .xp', { timeout: 15000 });
    const r = await p.evaluate(() => { const rgb = c => { const x = document.createElement('i'); x.style.color = c; document.body.append(x); const v = getComputedStyle(x).color; x.remove(); return v }, root = getComputedStyle(document.documentElement), tok = n => rgb(root.getPropertyValue(n));
      const c = s => { const el = document.querySelector(s); return el ? rgb(getComputedStyle(el).getPropertyValue('--c')) : '' };
      return { home: c('#pane .xp.s-home'), away: c('#pane .xp.s-away'), key: [...document.querySelectorAll('#pane .xi-head i')].map(i => getComputedStyle(i).backgroundColor), gold: tok('--accent-fill'), grey: tok('--loss'),
        clipped: [...document.querySelectorAll('#chips .chip, #quick .qf, #sheet .tabs .tab, #sheet .md-sb-sc, #sheet .md-mkt-v span')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent.trim().slice(0, 24)), over: document.documentElement.scrollWidth > innerWidth + 1 } });
    assert.strictEqual(r.home, r.gold); assert.strictEqual(r.away, r.grey); assert.deepStrictEqual(r.key, [r.gold, r.grey]); assert.deepStrictEqual(r.clipped, []); assert.ok(!r.over);
    await shot(p, `match-lineups-gold-${w}`);
    await p.context().close();
  });
  await done(B);
})();
