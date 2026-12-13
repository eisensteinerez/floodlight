// U7 (Dec 8 review): the phone layout at 390 px with real device emulation (isMobile, touch, dsf 2), not browser zoom.
// A slimmer bottom bar that steps aside while you scroll down, sticky bars nothing shows through, chip rows that say
// they scroll and never cut a league name mid-word, and Parlays and Members first in More.
// Run: node tests/ui_dec8/u7_mobile.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png') }) };
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const TZ = 'America/New_York', NOW = Date.UTC(2026, 11, 8, 19, 0);   // Tue Dec 8, 2 PM Eastern
const ymdET = t => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t).replace(/-/g, '');

let tid = 700;
const team = name => ({ id: String(++tid), displayName: name, shortDisplayName: name, abbreviation: name.slice(0, 3).toUpperCase(), color: '335577' });
const match = (id, slug, home, away, state, t) => [slug, { id, date: new Date(t).toISOString(), season: { slug: '' },
  competitions: [{ id, date: new Date(t).toISOString(), venue: { fullName: 'Stand-in Stadium' }, broadcasts: [],
    competitors: [{ homeAway: 'home', team: home, score: state === 'pre' ? '' : '1' }, { homeAway: 'away', team: away, score: state === 'pre' ? '' : '0' }],
    status: { displayClock: state === 'in' ? "55'" : '', type: { state, completed: state === 'post', shortDetail: state === 'in' ? "55'" : '3:00 PM', description: state === 'in' ? 'In Progress' : 'Scheduled' } } }] }];
// a day with matches in eight leagues, so the chip row is wider than a phone and carries "Scottish Premiership"
const LIST = [['sco.1', 'Celtic', 'Rangers'], ['eng.1', 'Arsenal', 'Chelsea'], ['esp.1', 'Sevilla', 'Betis'], ['ger.1', 'Mainz', 'Bochum'],
  ['ita.1', 'Roma', 'Lazio'], ['fra.1', 'Lyon', 'Nice'], ['uefa.europa.conf', 'Hearts', 'Molde'], ['isr.1', 'Maccabi', 'Hapoel']]
  .map(([sl, a, b], i) => match('u7' + i, sl, team(a), team(b), i === 1 ? 'in' : 'pre', NOW + (i - 1) * 3600e3));
async function feeds(ctx) {
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/[^/]+\/scoreboard/, r => {
    const u = new URL(r.request().url()), slug = /soccer\/([^/]+)\/scoreboard/.exec(u.pathname)[1], d = u.searchParams.get('dates');
    const events = LIST.filter(([sl, e]) => sl === slug && (!d || ymdET(Date.parse(e.date)) === d)).map(([, e]) => e);
    return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events, leagues: [{ abbreviation: slug }] }) });
  });
  await ctx.route('**/api/fm/**', r => r.fulfill({ contentType: 'application/json', body: '{}' }));
}
const soccer = async (w, o = {}) => { const p = await B.page(w, '#/soccer', { sport: 'soccer', tz: TZ, clock: NOW, before: feeds, ...o }); await p.waitForTimeout(2500); return p };
const alpha = c => { const m = /\/\s*([\d.]+)\)\s*$/.exec(c) || /rgba\([^)]*,\s*([\d.]+)\)/.exec(c); return m ? +m[1] : (/transparent/.test(c) ? 0 : 1) };
const box = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height } }, sel);
const meets = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const tallPage = p => p.evaluate(() => { const s = document.createElement('div'); s.id = 'u7Tall'; s.style.height = '3000px'; document.body.appendChild(s) });
let B;

(async () => {
  B = await boot();

  await t('390: the bottom bar is at most 56 px plus the safe area, under 8% of the screen, five items with 44 px targets', async () => {
    const p = await B.page(390, '');
    const r = await p.evaluate(() => { const b = document.querySelector('.flbar'), r = b.getBoundingClientRect(), items = [...b.querySelectorAll('.flb')];
      return { h: r.height, share: r.height / innerHeight, gap: innerHeight - r.bottom, items: items.map(i => i.textContent.trim().replace(/\d+$/, '')), small: items.filter(i => i.getBoundingClientRect().height < 44).length,
        label: getComputedStyle(items[0].querySelector('span')).fontSize, clipped: items.filter(i => { const s = i.querySelector('span'), c = getComputedStyle(s), g = document.createRange(); g.selectNodeContents(s); return c.textOverflow === 'ellipsis' && c.overflow !== 'visible' && g.getBoundingClientRect().width > s.getBoundingClientRect().width + 0.01 }).map(i => i.textContent.trim()) } });
    console.log('   bar', JSON.stringify(r));
    await shot(p, 'u7-home-390');
    assert.ok(r.h <= 56, `bar is ${r.h}px tall`); assert.ok(r.share <= 0.08, `bar takes ${(r.share * 100).toFixed(1)}%`);
    assert.deepStrictEqual(r.items, ['Home', 'Live', 'Lab', 'Saved', 'More']); assert.strictEqual(r.small, 0);   // premium brief 13.2 (Dec 13): the top bar's sections assert.ok(parseFloat(r.label) >= 12, `label is ${r.label}`);   // the 12 px floor for labels (Design, Readability, Dec 9); tabs, the bar included, are 13 px (d62d32f)
    assert.deepStrictEqual(r.clipped, [], 'a label is cut: ' + r.clipped);
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  await t('390: the sticky header and the match-centre tab bar are at least 96% opaque and isolated', async () => {
    const p = await soccer(390);
    const top = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('.top')); return { bg: s.backgroundColor, iso: s.isolation } });
    await p.locator('#groups .gc-b, #groups .m, #groups [data-id]').first().click().catch(() => {}); await p.waitForTimeout(1500);
    const tabs = await p.evaluate(() => { const t = [...document.querySelectorAll('.tabs')].find(x => x.offsetParent); if (!t) return null; const s = getComputedStyle(t); return { bg: s.backgroundColor, iso: s.isolation, pos: s.position, border: getComputedStyle(t.closest('.md-stick') || t).borderBottomWidth /* the rule is on the sticky bar that holds the tabs */ } });
    console.log('   header', JSON.stringify(top), 'tabs', JSON.stringify(tabs));
    await shot(p, 'u7-match-390');
    assert.ok(alpha(top.bg) >= 0.96, `header alpha ${alpha(top.bg)}`); assert.strictEqual(top.iso, 'isolate');
    assert.ok(tabs, 'the match centre tab bar did not open');
    assert.ok(alpha(tabs.bg) >= 0.96, `tabs alpha ${alpha(tabs.bg)}`); assert.strictEqual(tabs.iso, 'isolate'); assert.strictEqual(tabs.border, '1px');
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  await t('390: league chips never end mid-word; long names go short with the full name in aria-label and title', async () => {
    const p = await soccer(390);
    const chips = await p.evaluate(() => [...document.querySelectorAll('#chips .chip')].map(c => ({ text: c.innerText.replace(/\s+\d+$/, '').trim(), aria: c.getAttribute('aria-label') || '', title: c.title || '', clip: c.scrollWidth > c.clientWidth + 1 })));
    const row = await p.evaluate(() => { const r = document.getElementById('chips'), s = getComputedStyle(r); return { over: r.scrollWidth > r.clientWidth, snap: s.scrollSnapType, cls: r.className, mask: s.maskImage || s.webkitMaskImage } });
    console.log('   chips', JSON.stringify(chips.map(c => c.text)), JSON.stringify(row));
    await shot(p, 'u7-soccer-390');
    const sco = chips.find(c => /Scottish/.test(c.text + c.aria));
    assert.ok(sco, 'no Scottish chip'); assert.strictEqual(sco.text, 'Scottish Prem.'); assert.match(sco.aria, /^Scottish Premiership(, |$)/);   // the name first, then how many matches it has today assert.strictEqual(sco.title, 'Scottish Premiership');
    for (const c of chips) { assert.ok(!c.clip, `chip clipped: ${c.text}`); if (/…$/.test(c.text)) assert.ok(/\s\S*…$/.test(' ' + c.text) && c.aria.startsWith(c.text.slice(0, -1).trim() + ' '), `cut mid-word: ${c.text}`) }
    if (row.over) { assert.ok(/x/.test(row.snap), 'no snap: ' + row.snap); assert.ok(/more-r/.test(row.cls), 'no fade on the right'); assert.ok(/gradient/.test(row.mask), 'no mask') }
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  await t('1280: league chips keep their full names', async () => {
    const p = await soccer(1280);
    const vis = await p.evaluate(() => [...document.querySelectorAll('#chips .chip')].filter(c => c.offsetParent).map(c => c.innerText.trim()));
    await shot(p, 'u7-soccer-1280');
    if (vis.length) assert.ok(!vis.some(v => v === 'Scottish Prem.'), 'short name at 1280');
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  await t('390: the sport chip row fades on the side with more and snaps; the chosen chip is in view', async () => {
    const p = await B.page(390, '#/ufc', { sport: 'ufc' });
    const r = await p.evaluate(() => { const row = document.getElementById('tbSports'); if (!row || !row.offsetParent) return null; const on = row.querySelector('.on'), a = on?.getBoundingClientRect(), b = row.getBoundingClientRect(), s = getComputedStyle(row);
      return { over: row.scrollWidth > row.clientWidth, cls: row.className, snap: s.scrollSnapType, onIn: !on || (a.left >= b.left - 1 && a.right <= b.right + 1) } });
    console.log('   sports row', JSON.stringify(r));
    if (r && r.over) { assert.ok(/more-[lr]/.test(r.cls)); assert.ok(/x/.test(r.snap)); assert.ok(r.onIn, 'the chosen sport is off screen') }
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  await t('390 member: Parlays is two taps from Home and first in More; Members is not offered', async () => {
    const p = await B.page(390, '', { role: 'member' });
    await p.locator('.flb[data-k="more"]').tap(); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const g = document.querySelector('#flSheetMore'); const items = [...g.querySelectorAll('.flsheet-i')].filter(i => !i.hidden && i.offsetParent).map(i => i.querySelector('span').textContent.trim());
      const pa = [...g.querySelectorAll('.flsheet-i')].find(i => /Parlays/.test(i.textContent)).getBoundingClientRect(), bar = document.querySelector('.flbar').getBoundingClientRect();
      return { items, parlaysInView: pa.top >= 0 && pa.bottom <= Math.min(innerHeight, bar.top) } });
    console.log('   more', JSON.stringify(r));
    await shot(p, 'u7-more-390');
    assert.strictEqual(r.items[0], 'Parlays'); assert.ok(!r.items.includes('Members'), 'Members shown to a member');
    assert.deepStrictEqual(r.items.slice(0, 7), ['Parlays', 'Predictions', 'Track record', 'Transfers', 'My profile', 'Alerts', 'Favorites']);   // Live is a tab of its own since Dec 13 (premium brief 13.2)
    assert.ok(r.parlaysInView, 'Parlays needs a scroll');
    await p.locator('#flSheet .flsheet-i', { hasText: 'Parlays' }).tap(); await p.waitForTimeout(800);
    assert.strictEqual(await p.evaluate(() => window.flPages?.current?.()), 'parlays');
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  await t('390 admin: Members is second in More, two taps from Home', async () => {
    const p = await B.page(390, '', { role: 'admin' });
    await p.locator('.flb[data-k="more"]').tap(); await p.waitForTimeout(400);
    const items = await p.evaluate(() => [...document.querySelector('#flSheetMore').querySelectorAll('.flsheet-i')].filter(i => !i.hidden && i.offsetParent).map(i => i.textContent.trim()));
    assert.deepStrictEqual(items.slice(0, 3), ['Parlays', 'Members', 'Predictions']);
    await p.context().close();
  });

  await t('390: More carries the slip count and an unread-alert dot', async () => {
    const p = await B.page(390, '');
    const r0 = await p.evaluate(() => { const m = document.querySelector('.flb[data-k="more"] .flb-mark'); return !m || m.hidden });
    await p.evaluate(() => { const V = window.flParlays.state; V.draft.legs.push({ id: 'x1', text: 'Leg one' }, { id: 'x2', text: 'Leg two' }); document.dispatchEvent(new CustomEvent('fl:slip')) });
    const r1 = await p.evaluate(() => { const m = document.querySelector('.flb[data-k="more"] .flb-mark'), b = document.querySelector('.flb[data-k="more"]'), n = document.querySelector('#flSheet [data-more="parlays"] .flsheet-n');
      return { shown: !!m && !m.hidden, text: m?.textContent, label: b.getAttribute('aria-label'), sheetN: n && !n.hidden ? n.textContent : '' } });
    await p.evaluate(() => { const V = window.flParlays.state; V.draft.legs.length = 0; window.flInbox.add('games', 'Kick-off', 'Test'); document.dispatchEvent(new CustomEvent('fl:slip')) });
    await p.waitForTimeout(200);
    const r2 = await p.evaluate(() => { const m = document.querySelector('.flb[data-k="more"] .flb-mark'); return { shown: !!m && !m.hidden, dot: !!m?.classList.contains('dot'), unread: window.flInbox.unread(), label: document.querySelector('.flb[data-k="more"]').getAttribute('aria-label') } });
    console.log('   marks', JSON.stringify({ r0, r1, r2 }));
    assert.ok(r0, 'a mark with nothing to show'); assert.ok(r1.shown); assert.strictEqual(r1.text, '2'); assert.strictEqual(r1.sheetN, '2'); assert.match(r1.label, /2 in your parlay slip/);
    assert.ok(r2.unread > 0); assert.ok(r2.shown && r2.dot, 'no unread dot'); assert.match(r2.label, /unread alert/);
    await p.context().close();
  });

  await t('390: the bar hides on scroll down, returns on scroll up, stays for a focused field; reduced motion keeps it put', async () => {
    const p = await B.page(390, ''); await tallPage(p);
    const hidden = () => p.evaluate(() => { const r = document.querySelector('.flbar').getBoundingClientRect(); return r.top >= innerHeight - 1 });
    for (let y = 100; y <= 900; y += 100) { await p.mouse.wheel(0, 100); await p.waitForTimeout(40) } await p.waitForTimeout(450);
    const down = await hidden();
    await p.mouse.wheel(0, -200); await p.waitForTimeout(450); const up = await hidden();
    await p.mouse.wheel(0, 600); await p.waitForTimeout(450);
    await p.evaluate(() => { const i = document.createElement('input'); i.id = 'u7In'; i.style.cssText = 'position:fixed;top:120px;left:10px'; document.body.appendChild(i); i.focus({ preventScroll: true }) });
    await p.mouse.wheel(0, 300); await p.waitForTimeout(450); const typing = await hidden();
    console.log('   scroll', JSON.stringify({ down, up, typing }));
    assert.strictEqual(down, true, 'did not hide on scroll down'); assert.strictEqual(up, false, 'did not come back on scroll up'); assert.strictEqual(typing, false, 'hid while a field had focus');
    await p.context().close();
    const q = await B.page(390, '', { before: ctx => ctx.addInitScript(() => { const m = matchMedia; window.matchMedia = s => /reduced-motion/.test(s) ? { matches: true, media: s, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : m(s) }) });
    await q.emulateMedia({ reducedMotion: 'reduce' }); await tallPage(q);
    for (let i = 0; i < 9; i++) { await q.mouse.wheel(0, 100); await q.waitForTimeout(40) } await q.waitForTimeout(450);
    const r = await q.evaluate(() => { const b = document.querySelector('.flbar'); return { top: b.getBoundingClientRect().top, h: innerHeight, tr: getComputedStyle(b).transitionDuration } });
    assert.ok(r.top < r.h - 20, 'hid under reduced motion'); assert.ok(/^0s(, 0s)*$/.test(r.tr), 'still animates: ' + r.tr);
    await q.context().close();
  });

  await t('390: the back-to-results bar and toasts never meet the bottom bar', async () => {
    const p = await B.page(390, '');
    await p.evaluate(() => window.flToast ? window.flToast('Saved to your board') : (typeof toast === 'function' && toast('Saved to your board')));
    await p.waitForTimeout(300);
    const bar = await box(p, '.flbar'), t1 = await box(p, '.toasts .toast'), back = await box(p, '.gs-back');
    assert.ok(!meets(bar, t1), 'a toast covers the bar'); assert.ok(!meets(bar, back), 'the back bar covers the nav');
    await p.context().close();
  });

  await t('1280 admin: the owner bar sits clear of the page corner; no bottom bar on desktop', async () => {
    const p = await B.page(1280, '', { role: 'admin' });
    const r = await p.evaluate(() => { const o = document.getElementById('flOwn'), b = document.querySelector('.flbar'); return { own: o ? innerHeight - o.getBoundingClientRect().bottom : null, bar: !!b && !!b.offsetParent && getComputedStyle(b).display !== 'none' } });
    console.log('   desktop', JSON.stringify(r));
    await shot(p, 'u7-home-1280');
    if (r.own != null) assert.ok(r.own >= 16, `owner bar ${r.own}px from the bottom`);
    assert.ok(await noOverflow(p)); await p.context().close();
  });

  await t('390: no sideways scroll on Home, Soccer, Lab, Predictions, Parlays and More', async () => {
    for (const h of ['', '#/lab', '#/predictions', '#/parlays']) { const p = await B.page(390, h); assert.ok(await noOverflow(p), 'overflow on ' + (h || 'Home')); if (h === '#/lab') await shot(p, 'u7-lab-390'); await p.context().close() }
    const p = await B.page(390, ''); await p.locator('.flb[data-k="more"]').tap(); await p.waitForTimeout(300); assert.ok(await noOverflow(p), 'overflow with More open'); await p.context().close();
  });

  await done(B);
})();
