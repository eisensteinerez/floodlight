// Live review (Dec 8, 10 AM), part B: the greeting's name and the admin switch, long player names, the match overlay's
// tabs and its own address, and the On TV icon.
// Run: node tests/ui_dec8/review_b.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png') }) };
const TZ = 'America/New_York', et = (mo, d, h, mi = 0) => Date.UTC(2026, mo - 1, d, h + 5, mi);
const me = user => ctx => ctx.route('**/api/me', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ user: { status: 'active', prefs: {}, ...user } }) }));
let tid = 100; const team = name => ({ id: String(++tid), displayName: name, shortDisplayName: name, abbreviation: name.slice(0, 3).toUpperCase(), color: '335577' });
const ev = (id, t) => ({ id, date: new Date(t).toISOString(), season: { slug: '' }, competitions: [{ id, date: new Date(t).toISOString(), venue: { fullName: 'Stadium' }, broadcasts: [],
  competitors: [{ homeAway: 'home', team: team('Manchester United'), score: '' }, { homeAway: 'away', team: team('Wolverhampton Wanderers'), score: '' }], status: { displayClock: '', type: { state: 'pre', completed: false, shortDetail: '3:00 PM', description: 'Scheduled' } } }] });
const oneMatch = ctx => ctx.route(/sports\/soccer\/[^/]+\/(scoreboard|summary)/, r => { const u = r.request().url(), sl = /soccer\/([^/]+)\//.exec(u)[1];
  if (/summary/.test(u)) return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ header: { id: '740001', competitions: ev('740001', et(12, 8, 15)).competitions, league: { slug: 'eng.1', name: 'Premier League' } } }) });
  r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events: sl === 'eng.1' || sl === 'all' ? [ev('740001', et(12, 8, 15))] : [] }) }) });

let B;
(async () => {
  B = await boot();

  /* 4. the greeting uses the person's name, never a username; the admin switch is in the account menu, never floating */
  for (const [who, user, want] of [['a username only', { username: 'floodlight_admin', display: 'floodlight_admin', role: 'admin' }, /^Good (morning|afternoon|evening)$/],
    ['a display name', { username: 'erez1', display: 'Erez Eisenstein', role: 'member' }, /^Good (morning|afternoon|evening), Erez$/]])
    await t(`1280 Home greeting with ${who}`, async () => {
      // the greeting is for a member who follows something (Home shows no empty briefing to one who follows nothing)
      const p = await B.page(1280, '', { before: async ctx => { await ctx.addInitScript(() => localStorage.setItem('fl.follows', JSON.stringify([{ k: 'player', lg: 'nba', id: '1966', name: 'LeBron James' }]))); return me(user)(ctx) } }); await p.evaluate(() => window.flHub.show()); await p.waitForTimeout(1200);
      const h = await p.locator('#hmGreetH').innerText().catch(() => null);
      assert.ok(h, 'no greeting on Home'); assert.match(h.trim(), want); assert.ok(!/floodlight_admin|erez1/.test(h), 'a username in the greeting');
      await p.context().close();
    });
  for (const [role, w] of [['admin', 1366], ['admin', 390], ['member', 1366]]) await t(`${w} ${role}: no floating "Admin mode" pill; ${role === 'admin' ? 'the switch is in the account menu' : 'nothing at all'}`, async () => {
    const p = await B.page(w, '', { role, before: ctx => ctx.addInitScript(() => localStorage.setItem('fl.adminMode', '0')) }); await p.waitForTimeout(800);
    assert.strictEqual(await p.locator('#flOwn').count(), 0, 'a floating admin control');
    // v4 (prototype header): on a phone the dots open the More sheet, which is the account menu there
    const menu = w < 821 ? '#flSheet' : '#flMenu';
    assert.ok(!(await p.evaluate(() => [...document.querySelectorAll('body *')].some(e => e.getClientRects().length && /^Admin mode/.test(e.textContent.trim()) && !e.closest('#flMenu,#flSheet')))), '"Admin mode" shows outside the menu');
    await p.click('#flDots'); await p.waitForTimeout(300);
    assert.strictEqual(await p.locator(`${menu} [data-own="mode"]:visible`).count(), role === 'admin' ? 1 : 0);
    if (role !== 'admin') assert.strictEqual(await p.locator('[data-own="mode"]').count(), 0, 'a member has no Admin mode anywhere');
    await p.context().close();
  });

  /* 5. a long player name breaks between words, on at most two lines, inside the panel */
  for (const w of [1280, 390]) await t(`${w} player panel: a long name breaks between words only`, async () => {
    const name = 'Kentavious Caldwell-Pope Johnson';
    const p = await B.page(w, '', { role: 'admin', before: ctx => ctx.route(/athletes\/1966(\?|$)/, r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ athlete: { id: '1966', displayName: name, firstName: 'Kentavious', lastName: 'Caldwell-Pope Johnson', jersey: '5', position: { abbreviation: 'G', displayName: 'Guard' }, team: { id: '13', displayName: 'Los Angeles Lakers', abbreviation: 'LAL', color: '552583' }, headshot: { href: '' }, status: { name: 'Active' } } }) })) });
    await p.evaluate(n => { window.flHub?.hide(); setSport('basketball'); const b = document.createElement('button'); b.type = 'button'; b.hidden = true;
      Object.assign(b.dataset, { bbplayer: '1966', bbl: 'nba', hint: n }); document.body.appendChild(b); b.click(); b.remove() }, name);
    await p.waitForSelector('#sheet .pfh-name', { timeout: 8000 }); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const h = document.querySelector('#sheet .pfh-name'), panel = document.getElementById('sheet').getBoundingClientRect(), txt = h.firstChild?.nodeType === 3 ? h.firstChild : [...h.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
      const words = [], s = txt.textContent; let i = 0; for (const w of s.split(/[\s-]+/)) { const a = s.indexOf(w, i); i = a + w.length; const rg = document.createRange(); rg.setStart(txt, a); rg.setEnd(txt, i); const rs = [...rg.getClientRects()].filter(x => x.width > 0); words.push({ w, lines: new Set(rs.map(x => Math.round(x.top))).size }) }
      const lh = parseFloat(getComputedStyle(h).lineHeight) || parseFloat(getComputedStyle(h).fontSize), hr = h.getBoundingClientRect();
      return { split: words.filter(x => x.lines > 1).map(x => x.w), lines: Math.round(hr.height / lh), out: hr.right > panel.right + 1 || h.scrollWidth > h.clientWidth + 1, text: s } });
    await shot(p, `review-b-long-name-${w}`);
    assert.deepStrictEqual(r.split, [], 'a word broken across lines: ' + JSON.stringify(r)); assert.ok(r.lines <= 2, `${r.lines} lines`); assert.ok(!r.out, 'the name runs out of the panel');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  /* 6. the match overlay: every tab reachable, the chosen one in view, faded edges; its own address that opens it again */
  for (const w of [1280, 390]) await t(`${w} match overlay: tabs scroll with a faded edge, the chosen tab in view; #/match/<id> opens it`, async () => {
    const p = await B.page(w, '#/soccer', { sport: 'soccer', tz: TZ, clock: et(12, 8, 9, 41), before: oneMatch });
    await p.waitForSelector('#list [data-ev]', { timeout: 15000 }); await p.locator('#list [data-ev]').first().click(); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => { const t = document.querySelector('#sheet .tabs'), on = t.querySelector('.tab.on'), tb = t.getBoundingClientRect(), ob = on.getBoundingClientRect();
      return { hash: location.hash, more: t.scrollWidth > t.clientWidth + 2, fadeR: t.classList.contains('fade-r'), inView: ob.left >= tb.left - 1 && ob.right <= tb.right + 1, clipped: [...t.querySelectorAll('.tab')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent.trim()) } });
    await shot(p, `review-b-match-tabs-${w}`);
    assert.strictEqual(r.hash, '#/match/740001'); assert.ok(r.inView, 'the chosen tab is out of view'); assert.deepStrictEqual(r.clipped, []);
    if (r.more) assert.ok(r.fadeR, 'more tabs to the right but no fade');
    await p.evaluate(() => { const t = document.querySelector('#sheet .tabs'); t.scrollLeft = t.scrollWidth }); await p.waitForTimeout(200);
    assert.ok(await p.evaluate(() => { const t = document.querySelector('#sheet .tabs'), last = [...t.querySelectorAll('.tab')].pop().getBoundingClientRect(), tb = t.getBoundingClientRect(); return last.right <= tb.right + 1 }), 'the last tab (Commentary) cannot be reached');
    // closing puts the sport's address back; the match address opens the match again
    await p.evaluate(() => closeSheet()); await p.waitForTimeout(300); assert.strictEqual(await p.evaluate(() => location.hash), '#/soccer');
    await p.goto(B.base + '#/match/740001'); await p.waitForTimeout(2500);
    assert.ok(await p.evaluate(() => document.getElementById('sheet').classList.contains('open') && S.sel === '740001'), 'the match address did not open the match');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  /* 8. On TV has a real TV icon, not a placeholder glyph */
  await t('1280 the rail\'s On TV filter shows the TV icon', async () => {
    const p = await B.page(1280, '#/soccer', { sport: 'soccer' }); await p.waitForTimeout(800);
    const r = await p.evaluate(() => { const b = document.querySelector('.lg[data-f="tv"]'); return b ? { glyph: /▭/.test(b.textContent), svg: !!b.querySelector('svg') } : null });
    assert.deepStrictEqual(r, { glyph: false, svg: true }); await p.context().close();
  });

  await done(B);
})();
