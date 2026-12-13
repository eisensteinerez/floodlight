// U6 (Dec 8 review): the Soccer "Today" hero leads with the match a fan expects and says why; when every match is over
// it shows the day's top result and the next day's best; the prediction card stops contradicting itself on a toss-up,
// and its numbers are final from the first frame.
// Run: node tests/ui_dec8/u6_soccer.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name, sel) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true });
  const el = sel ? p.locator(sel).first() : null; if (el && await el.count()) { await el.scrollIntoViewIfNeeded().catch(() => {}); await el.screenshot({ path: path.join(d, name + '.png') }) } else await p.screenshot({ path: path.join(d, name + '.png') }) };
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const TZ = 'America/New_York';
const et = (mo, d, h, mi = 0) => Date.UTC(2026, mo - 1, d, h + 5, mi);
const ymdET = t => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t).replace(/-/g, '');

let tid = 100;
const team = name => ({ id: String(++tid), displayName: name, shortDisplayName: name, abbreviation: name.slice(0, 3).toUpperCase(), color: '335577' });
const match = (id, slug, home, away, state, t, sc = [0, 0], o = {}) => [slug, { id, date: new Date(t).toISOString(), season: { slug: o.season || '' },
  competitions: [{ id, date: new Date(t).toISOString(), venue: { fullName: 'Stand-in Stadium' }, broadcasts: [],
    competitors: [{ homeAway: 'home', team: home, score: state === 'pre' ? '' : String(sc[0]), winner: state === 'post' && sc[0] > sc[1] }, { homeAway: 'away', team: away, score: state === 'pre' ? '' : String(sc[1]), winner: state === 'post' && sc[1] > sc[0] }],
    status: { displayClock: o.clock || '', type: { state, completed: state === 'post', shortDetail: state === 'post' ? 'FT' : state === 'in' ? o.clock || "60'" : '3:00 PM', description: state === 'post' ? 'Full Time' : state === 'in' ? 'In Progress' : 'Scheduled' } } }] }];
const BOL = '2026-bolivian-liga-profesional';
const bol = n => [team(`Blooming ${n}`), team(`Real Potosí ${n}`)];

// the scoreboards: each league's matches on the asked-for Eastern day ('all' carries the leagues not in the list)
async function feeds(ctx, list) {
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/[^/]+\/scoreboard/, r => {
    const u = new URL(r.request().url()), slug = /soccer\/([^/]+)\/scoreboard/.exec(u.pathname)[1], d = u.searchParams.get('dates');
    const events = list.filter(([sl, e]) => sl === slug && (!d || ymdET(Date.parse(e.date)) === d)).map(([, e]) => e);
    return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events, leagues: [{ abbreviation: slug }] }) });
  });
  await ctx.route('**/api/fm/**', r => r.fulfill({ contentType: 'application/json', body: '{}' }));
}
const soccer = async (w, clock, list, o = {}) => { const p = await B.page(w, '#/soccer', { sport: 'soccer', tz: TZ, clock, before: async ctx => { if (o.theme) await ctx.addInitScript(th => localStorage.setItem('floodlight-theme', th), o.theme); await feeds(ctx, list) } }); await p.waitForTimeout(2500); return p };
// since the matchday hub (d10): the lead match is one wide game card in .md-lead, Next up sits under it, and the rest follow in the feed
const hero = p => p.evaluate(() => { const b = document.querySelector('#groups .md-lead'); if (!b) return null;
  const said = c => c?.querySelector('.gc-b .sr-only')?.textContent || '', nx = b.querySelector('.spot-next');
  return { hero: said(b.querySelector('.gc')), side: [...(nx ? [nx.innerText.replace(/\s+/g, ' ')] : []), ...[...document.querySelectorAll('#groups .md-feed .gc')].map(said)], why: b.querySelector('.md-why')?.textContent || '',
    head: b.querySelector('.md-sec-h')?.textContent || '' } });

/* (a) Tuesday: five Bolivian finals and one Eredivisie final; Wednesday 3 PM: Arsenal v Bayern in the Champions League */
const A = [...[1, 2, 3, 4, 5].map(n => match('b' + n, 'all', ...bol(n), 'post', et(12, 8, 18 + n % 3), [0, 2], { season: BOL })),
  match('nl1', 'ned.1', team('Ajax'), team('PSV'), 'post', et(12, 8, 14), [1, 1]),
  match('cl1', 'uefa.champions', team('Arsenal'), team('Bayern'), 'pre', et(12, 9, 15))];
/* (b) a live Bolivian match, a Premier League match still to come, and three more Bolivian matches */
const Bx = [match('bl', 'all', ...bol(9), 'in', et(12, 8, 13), [0, 1], { season: BOL, clock: "62'" }), match('pl1', 'eng.1', team('Liverpool'), team('Chelsea'), 'pre', et(12, 8, 15)),
  ...[6, 7, 8].map(n => match('bp' + n, 'all', ...bol(n), 'pre', et(12, 8, 19 + n % 2), [0, 0], { season: BOL }))];

let B;
(async () => {
  B = await boot();

  for (const w of [1280, 390]) await t(`${w}px (a) every match over: the best tier leads under "Today's results", with Next up: tomorrow's Champions League match`, async () => {
    const p = await soccer(w, et(12, 8, 23, 30), A);
    await p.waitForFunction(() => !document.querySelector('.spot-next[role="status"]'), null, { timeout: 8000 }).catch(() => {});
    const h = await hero(p); await shot(p, `u6-soccer-today-final-${w}`, '#groups .md-lead');
    assert.match(h.hero, /Ajax/); assert.match(h.head, /Today’s results/);
    assert.match(h.side[0], /Next up Tomorrow · Champions League · 3:00 PM Arsenal v Bayern See tomorrow/);
    assert.match(h.why, /^Featured because /);
    await p.locator('[data-spotnext]').click(); await p.waitForTimeout(1500);
    assert.strictEqual(await p.evaluate(() => S.date.getDate()), 9);
    assert.ok(await noOverflow(p)); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('(b) live outranks still to come: the live Bolivian match leads, the Premier League match is the first beside it', async () => {
    const p = await soccer(1280, et(12, 8, 14), Bx), h = await hero(p);
    assert.match(h.hero, /Blooming 9/); assert.match(h.side[0], /Liverpool/); assert.match(h.why, /Featured because live now/); await p.context().close();
  });

  await t('(c) a followed team in a minor league leads, "Featured because your team"', async () => {
    const p = await soccer(1280, et(12, 8, 14), Bx.filter(([, e]) => e.id !== 'bl'));
    const id = await p.evaluate(() => { const e = [...S.events.values()].find(x => /Blooming 7/.test(x.home.name)); S.fav.push({ id: e.home.id, name: e.home.name, sport: 'soccer' }); render(); return e.home.id });
    await p.waitForTimeout(300); const h = await hero(p);
    assert.ok(id); assert.match(h.hero, /Blooming 7/); assert.match(h.why, /Featured because your team/); await p.context().close();
  });

  /* ---------- the prediction card ---------- */
  const card = async (p, o) => p.evaluate(o => { const host = document.getElementById('u6host') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'u6host' }));
    host.innerHTML = window.flPred({ key: 'soccer:x' + Math.random(), home: { name: 'Blooming', short: 'BLO', col: '#335577' }, away: { name: 'Real Potosí', short: 'RPO', col: '#775533' },
      probs: o.probs || { home: .40, draw: .26, away: .34 }, pick: 'home', pickLabel: 'Blooming win', line: o.conf === 'Toss-up' ? 'Close to a coin flip. Blooming have a slight edge.' : 'Blooming are favourites, but Real Potosí have a real chance.', conf: o.conf,
      my: o.my, final: o.final || null, pickAttr: k => `data-x="${k}"` });
    const q = s => host.querySelector(s);
    return { head: q('h4')?.textContent, sub: q('.pr-v p')?.textContent || '', pill: q('.pr-conf')?.textContent, tags: [...host.querySelectorAll('.pr-tag')].map(x => x.textContent), chip: q('.pr-out')?.textContent || '',
      note: q('.pr-hint')?.textContent ?? null, all: host.innerText, fair: q('.pr-odds')?.getAttribute('title') || '' } }, o);
  await t('card wording: Strong, Lean and Toss-up × upcoming and finished × picked or not', async () => {
    const p = await soccer(1280, et(12, 8, 14), Bx), bad = [];
    const lost = { actual: 'away', text: 'finished 0–2' }, won = { actual: 'home', text: 'finished 1–0' };
    for (const conf of ['Strong', 'Lean', 'Toss-up']) for (const fin of [null, lost]) for (const my of [undefined, 'away', 'home']) {
      if (!fin && my === 'home') continue;
      const c = await card(p, { conf, final: fin, my: my || null }), toss = conf === 'Toss-up', want = [];
      want.push(['head', toss ? 'Too close to call' : 'Blooming win']);
      want.push(['tags', JSON.stringify([toss ? 'Our pick, within 6 points' : 'Our pick'])]);   // R2 (v3, brief 15.1): no "Slight lean"
      want.push(['pill', toss ? 'Toss-up' : conf + ' pick']);
      if (toss) want.push(['sub', 'Blooming 40% · Draw 26% · Real Potosí 34%. Our pick: Blooming, within 6 points.']);
      if (fin) want.push(['chip', 'Missed · finished 0–2']);
      want.push(['note', !fin ? (my ? 'Saved. Tap it again to remove' : 'Tap a card to save your own pick and track it in your profile') : my === 'away' ? 'You called it' : my === 'home' ? 'You picked Blooming · Not this time' : null]);
      for (const [k, v] of want) { const got = k === 'tags' ? JSON.stringify(c.tags) : c[k]; if (got !== v) bad.push(`${conf}/${fin ? 'post' : 'pre'}/${my || 'none'} ${k}: ${JSON.stringify(got)} ≠ ${JSON.stringify(v)}`) }
      if (/Toss-up/.test(c.all) && /Our pick/.test(c.all) && !/within \d+ points?/.test(c.all)) bad.push(`${conf}: "Toss-up" beside a bare "Our pick"`);
      if (/Slight lean|Lean hit|Lean missed/.test(c.all)) bad.push(`${conf}: lean wording`);
      if (/Close to a coin flip|You did not pick this one/.test(c.all)) bad.push(`${conf}: old wording`);
    }
    const hit = await card(p, { conf: 'Toss-up', final: won }); if (hit.chip !== 'Called it · finished 1–0') bad.push('toss-up hit chip: ' + hit.chip);
    const st = await card(p, { conf: 'Strong', final: won }); if (st.chip !== 'Called it · finished 1–0') bad.push('called it chip: ' + st.chip);
    if (st.fair !== 'Fair price: the odds that match our chance with no bookmaker margin.') bad.push('fair title: ' + st.fair);
    assert.deepStrictEqual(bad, []); await p.context().close();
  });

  for (const w of [1280, 390]) await t(`${w}px the toss-up card, upcoming and finished (screenshots)`, async () => {
    const p = await soccer(w, et(12, 8, 14), Bx);
    await card(p, { conf: 'Toss-up' }); await p.evaluate(() => document.getElementById('u6host').scrollIntoView()); await shot(p, `u6-card-tossup-upcoming-${w}`, '#u6host .pr-verdict');
    await card(p, { conf: 'Toss-up', final: { actual: 'away', text: 'finished 0–2' } }); await shot(p, `u6-card-tossup-final-${w}`, '#u6host .pr-verdict');
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  for (const reduce of [false, true]) await t(`the numbers are final from the first frame${reduce ? ' (reduced motion)' : ''}: every sample sums to about 100`, async () => {
    const p = await soccer(1280, et(12, 8, 14), Bx);
    if (reduce) await p.emulateMedia({ reducedMotion: 'reduce' });
    const sums = await p.evaluate(async () => { const host = document.body.appendChild(document.createElement('div'));
      host.innerHTML = window.flPred({ key: 'soccer:anim' + Math.random(), home: { name: 'Blooming' }, away: { name: 'Real Potosí' }, probs: { home: .40, draw: .26, away: .34 }, pick: 'home', pickLabel: 'Blooming win', conf: 'Toss-up' });
      const read = () => [...host.querySelectorAll('.pr-pick b.num > i')].reduce((a, x) => a + (+x.textContent || 0), 0), out = [read()], t0 = performance.now();
      for (const at of [50, 150, 450]) { await new Promise(r => setTimeout(r, Math.max(0, at - (performance.now() - t0)))); out.push(read()) }
      return out });
    assert.ok(sums.every(s => s >= 98 && s <= 102), JSON.stringify(sums)); await p.context().close();
  });

  /* design v2 re-check: in Stadium Gold the side card's narrow name column broke "Blooming 2" inside the word */
  for (const w of [1280, 390]) await t(`${w}px Stadium Gold: no team name in the Today cards breaks inside a word`, async () => {
    const p = await soccer(w, et(12, 8, 23, 30), A, { theme: 'stadium-gold' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const out = []; for (const e of document.querySelectorAll('#groups .gc-n')) { const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n;
      while ((n = tw.nextNode())) { const re = /\S+/g; let m; while ((m = re.exec(n.data))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        if (new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top))).size > 1) out.push(m[0]) } } } return { out, n: document.querySelectorAll('#groups .gc-n').length } });
    assert.ok(r.n >= 4, 'names drawn: ' + r.n); assert.deepStrictEqual(r.out, []); await p.context().close();
  });

  await done(B);
})();
