// U3 (Dec 8 review): the sticky header hides what scrolls under it, help panels use the card's width, the prediction
// card never runs its headline under the pick tiles, percentages are not struck through, and the first tab is never cut.
// Run: node tests/ui_dec8/u3_layout.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name, clip) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png'), clip }) };
const THEMES = ['night-match', 'team-colors', 'members-club', 'aurora-glass', 'chrono', 'stadium-gold'];
// the most opaque layer the header paints (the bar or its inner row), and whether it sticks
const HEADER = () => { const alpha = c => { if (!c || c === 'transparent') return 0; const m = /\/\s*([\d.]+%?)\s*\)$/.exec(c) || /rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/.exec(c); if (!m) return 1; return m[1].endsWith('%') ? parseFloat(m[1]) / 100 : parseFloat(m[1]) };
  const top = document.querySelector('.top'), cs = getComputedStyle(top);
  const a = Math.max(...[top, top.querySelector('.top-in')].filter(Boolean).map(e => alpha(getComputedStyle(e).backgroundColor)));
  return { sticky: /sticky|fixed/.test(cs.position) && top.getBoundingClientRect().top <= 1, alpha: +a.toFixed(3), pad: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0, h: top.getBoundingClientRect().height } };
const overlap = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

(async () => {
  const B = await boot();

  /* 1. sticky header */
  for (const w of [1280, 1024, 390]) await t(`${w}px header: opaque in all six themes once scrolled, also with no backdrop blur; anchors clear it`, async () => {
    const p = await B.page(w, '#/lab', { role: 'admin' }); await p.evaluate(() => { document.body.style.minHeight = '3000px'; scrollTo(0, 300) }); await p.waitForTimeout(400);
    const bad = [];
    for (const th of THEMES) { await p.evaluate(x => { document.documentElement.dataset.theme = x }, th); await p.waitForTimeout(150); const h = await p.evaluate(HEADER);
      if (h.sticky && h.alpha < 0.92) bad.push(`${th} alpha ${h.alpha}`); if (h.sticky && h.pad < h.h) bad.push(`${th} scroll-padding-top ${h.pad} < header ${h.h}`) }
    await p.addStyleTag({ content: '*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' });
    for (const th of THEMES) { await p.evaluate(x => { document.documentElement.dataset.theme = x }, th); await p.waitForTimeout(100); const h = await p.evaluate(HEADER); if (h.sticky && h.alpha < 0.92) bad.push(`${th} without blur: alpha ${h.alpha}`) }
    await p.evaluate(() => { document.documentElement.dataset.theme = 'stadium-gold' }); await p.waitForTimeout(150);
    await shot(p, `u3-header-lab-${w}`, { x: 0, y: 0, width: w, height: 260 });
    assert.deepStrictEqual(bad, []); await p.context().close();
  });

  /* 2. help panels */
  for (const w of [1280, 390]) for (const [pg, open] of [['predictions', () => window.flPages.show('predictions', 'edges')], ['members', () => window.flPages.show('members')]]) await t(`${w}px ${pg} help panel uses the card's width (${w > 700 ? '2+ columns' : 'one column'})`, async () => {
    // the member list in the shape members_view() returns (server.py), so the page draws without a real admin session
    const MEMBERS = { members: [{ username: 'u', display: 'U', email: '', color: '', photo: 0, rank: 'owner', status: 'active', off: [], created: 0, seen: 0, fixed: false },
      { username: 'sam', display: 'Sam', email: '', color: '', photo: 0, rank: 'member', status: 'active', off: [], created: 0, seen: 0, fixed: false }],
      invites: [], policy: { allNew: true, start: [] }, services: [['live', 'Live'], ['lab', 'The Lab'], ['predictions', 'Predictions'], ['transfers', 'Transfers']], log: [], feedback: [], me: { username: 'u', rank: 'owner' }, gated: false };
    const p = await B.page(w, '', { role: 'admin', before: ctx => ctx.route('**/api/admin/members', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(MEMBERS) })) });
    await p.evaluate(open); await p.waitForTimeout(1500);
    if (!(await p.locator('.flpage:not([hidden]) .hlp:not([hidden])').count())) { await p.locator('.flpage:not([hidden]) .hlp-q').first().click(); await p.waitForTimeout(400) }
    const r = await p.evaluate(() => { const h = [...document.querySelectorAll('.flpage:not([hidden]) .hlp:not([hidden])')][0]; if (!h) return null; const dl = h.querySelector('.hlp-b dl'), b = h.querySelector('.hlp-b'), cr = h.getBoundingClientRect();
      const kids = [...b.querySelectorAll('p,dd,dt,li')], L = Math.min(...kids.map(e => e.getBoundingClientRect().left)), R = Math.max(...kids.map(e => e.getBoundingClientRect().right));
      return { tracks: dl ? getComputedStyle(dl).gridTemplateColumns.split(' ').filter(Boolean).length : 0, span: +((R - L) / (cr.width - 40)).toFixed(2), wide: document.documentElement.scrollWidth > innerWidth + 1 } });
    await p.locator('.flpage:not([hidden]) .hlp:not([hidden])').first().screenshot({ path: SHOTS ? path.join(ROOT, 'docs', 'ux-dec8', SHOTS, `u3-help-${pg}-${w}.png`) : '/tmp/x.png' });
    assert.ok(r, 'no help panel opened'); assert.ok(!r.wide, 'sideways scroll');
    if (w > 700) { assert.ok(r.tracks >= 2, `the list is ${r.tracks} column(s)`); assert.ok(r.span >= 0.7, `text spans ${Math.round(r.span * 100)}% of the card`) } else assert.strictEqual(r.tracks, 1);
    await p.context().close();
  });

  /* 3 and 4. the prediction card in a narrow container, and the percent sign */
  await t('prediction card at 640, 560 and 360 px: headline never runs under a pick tile; tiles fully visible; percent not struck through or italic', async () => {
    const p = await B.page(1280, '', { role: 'admin' });
    const res = await p.evaluate(() => { const out = {};
      for (const W of [640, 560, 360]) {
        const host = document.createElement('div'); host.style.cssText = `width:${W}px;position:absolute;left:20px;top:${200 + (640 - W) * 2}px;z-index:999`; host.className = 'u3-pr';
        host.innerHTML = window.flPred({ key: 'u3' + W, home: { name: 'Independiente Petrolero', short: 'Independiente Petrolero', col: '#2B59FF' }, away: { name: 'Club Always Ready', short: 'Always Ready', col: '#E31837' },
          probs: { home: .40, draw: .26, away: .34 }, pick: 'home', pickLabel: 'Independiente Petrolero win', line: 'Home side unbeaten in five, but the gap is small.', conf: 'Lean', final: { actual: 'away', text: 'finished 0–2' }, my: null });
        document.body.appendChild(host);
        const card = host.querySelector('.pr-verdict'), h4 = card.querySelector('h4'), cr = card.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(h4); const hrs = [...rg.getClientRects()], hr = { left: Math.min(...hrs.map(r => r.left)), right: Math.max(...hrs.map(r => r.right)), top: Math.min(...hrs.map(r => r.top)), bottom: Math.max(...hrs.map(r => r.bottom)) };
        const tiles = [...card.querySelectorAll('.pr-pick')].map(e => e.getBoundingClientRect());
        const sub = [card.querySelector('.pr-v p'), card.querySelector('.pr-out'), card.querySelector('.pr-conf')].map(e => e?.getBoundingClientRect());
        const ov = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const num = card.querySelector('.pr-pick .num'), parts = [num, ...num.querySelectorAll('*')].map(e => getComputedStyle(e));
        out[W] = { headUnder: hrs.some(h => tiles.some(t => ov(h, t))), subNarrow: (sub[0]?.width || 999) < 160, headOut: hr.right > cr.right + 1, tilesOut: tiles.some(t => t.left < cr.left - 1 || t.right > cr.right + 1),
          chipOver: !!(sub[1] && sub[0] && ov(sub[0], sub[1])) || !!(sub[2] && sub[0] && ov(sub[0], sub[2])),
          strike: parts.some(s => s.textDecorationLine !== 'none'), italic: parts.some(s => s.fontStyle !== 'normal') };
      }
      return out });
    await shot(p, 'u3-prediction-card-1280', { x: 0, y: 180, width: 1280, height: 620 });
    for (const W of [640, 560, 360]) assert.deepStrictEqual(res[W], { headUnder: false, subNarrow: false, headOut: false, tilesOut: false, chipOver: false, strike: false, italic: false }, `${W}px: ${JSON.stringify(res[W])}`);
    await p.context().close();
  });

  /* 5. the match centre's tabs (v4: the section bar became the prototype's five tabs) */
  for (const w of [1280, 1024, 390]) await t(`${w}px match centre section bar: first tab fully visible on open, active tab inside the strip after moving`, async () => {
    const p = await B.page(w, '', { role: 'admin' });
    await p.evaluate(() => window.flMC.open({ sport: 'basketball', id: '401001' }, document.body)); await p.waitForSelector('#flMC .gz-tabs [role="tab"]', { timeout: 8000 }); await p.waitForTimeout(700);
    const read = () => p.evaluate(() => { const ul = document.querySelector('#flMC .gz-tabs'), u = ul.getBoundingClientRect(), a = [...ul.querySelectorAll('[role="tab"]')];
      const inside = e => { const r = e.getBoundingClientRect(); return r.left >= u.left - 1 && r.right <= u.right + 1 };
      return { first: inside(a[0]), cur: inside(ul.querySelector('[aria-selected="true"]') || a[0]), left: ul.scrollLeft, n: a.length, over: ul.scrollWidth > ul.clientWidth } });
    let r = await read(); assert.ok(r.first && r.left === 0, 'on open: ' + JSON.stringify(r));
    // a soccer match has more sections than fit; narrow the strip so this game's sections overflow the same way
    await p.evaluate(() => { const ul = document.querySelector('#flMC .gz-tabs'); ul.style.maxWidth = '240px'; ul.style.marginInline = 'auto'; ul.scrollLeft = 0 }); await p.waitForTimeout(200);
    r = await read(); await shot(p, `u3-tabstrip-${w}`, { x: 0, y: 0, width: w, height: Math.min(600, w < 900 ? 844 : 800) });
    assert.ok(r.over && r.first && r.left === 0, 'with more sections than fit: ' + JSON.stringify(r));
    await p.evaluate(() => { const a = [...document.querySelectorAll('#flMC .gz-tabs [role="tab"]')]; a[a.length - 1].click() }); await p.waitForTimeout(900);
    r = await read(); assert.ok(r.cur, 'after moving: ' + JSON.stringify(r)); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await done(B);
})();
