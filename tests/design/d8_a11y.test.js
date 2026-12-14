// Prompt 12: the fixes from the UX and accessibility audit (docs/ux-audit.md), checked in the browser.
// Route changes move focus to the new screen's heading and announce it; the research panel keeps Tab inside and gives
// focus back on Escape; names start with the words on screen (date pills, game cards, the search box is a combobox);
// the research panel's number lists are valid; a table too wide for its box can be reached and scrolled by keyboard;
// chips and sort headers are 44 px tall on a phone; the sports row and the day strip move with the arrow keys; a
// phone panel closes when pulled down by its header; Trust and data shows a slow state with Try again after 12 s;
// a prop's chance is called "Model estimate" everywhere it is labelled (R2, v3; game forecasts keep "Floodlight chance").
// Run: node tests/design/d8_a11y.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };
const AXE = fs.readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const axe = async (p, rules) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async r => (await window.axe.run(document, { runOnly: { type: 'rule', values: r } })).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`), rules) };

const NOW = Date.now(), H = 36e5, D = 864e5;
const glog = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Grizzlies' : 'Lakers', i % 4 === 0 ? 'MEM' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const prow = o => ({ player: o.player, team: o.team, opp: o.opp, k: o.k, label: o.label, line: o.line, side: 'over', start: new Date(NOW + 3 * H).toISOString(), photo: '', books: ['prizepicks', 'sleeper'],
  offers: [{ book: 'prizepicks', line: o.line }, { book: 'sleeper', line: o.line + 1, pOver: .47 }], games: glog(o.vals), l10: 0, teamOk: true, teamName: o.teamName, mid: `nba:${o.player}:${o.k}`, status: 'open', eventId: 'ev1', verifiedAt: Math.round(NOW / 1000) - 60 });
const BOARD = { at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true, rows: [
  prow({ player: 'Anthony Edwards', team: 'MIN', opp: 'MEM', teamName: 'Timberwolves', k: 'pts', label: 'Points', line: 25.5, vals: [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22] }),
  prow({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] })] };
const board = ctx => ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sp === 'nba' ? BOARD : { ...BOARD, rows: [] }) }) });
const theme = th => ctx => ctx.addInitScript(x => localStorage.setItem('floodlight-theme', x), th);
const both = (...fs) => async ctx => { for (const f of fs) await f(ctx) };
// the Prop Board (labboard.js, redesigned Dec 12 2026): a row opens the Lab; its quick-view button opens the quick view (a drawer
// on wide screens, the sheet on phones), and the quick view's Research panel opens the panel
const openPanel = async p => { await p.evaluate(() => localStorage.setItem('fl.labTour', '"done"')); await p.waitForSelector('#pbB tr.pb-r', { timeout: 15000 }); const row = p.locator('#pbB tr.pb-r').first();
  const qv = row.locator('[data-pbqv]'); if (await qv.isVisible()) await qv.click(); else await row.locator('td.pbx-c-li').click();   // v4: on a phone the row opens the drawer (no separate button, as in the prototype)
  await p.waitForSelector((p.viewportSize()?.width || 1280) >= 1100 ? '#pbI.is-drawer' : '#pbI.is-sheet');
  await p.click('#pbI [data-pb="panel"]'); await p.waitForSelector('#rpT', { timeout: 8000 }); await p.waitForTimeout(700) };

(async () => {
  const B = await boot();

  await t('route change by address: focus lands on the new screen\'s heading and a polite line names it', async () => {
    const p = await B.page(1280, '', { before: theme('night-match') });
    await p.evaluate(() => { location.hash = '#/predictions' }); await p.waitForTimeout(900);
    const r = await p.evaluate(() => ({ act: document.activeElement.tagName + '.' + document.activeElement.className, txt: document.activeElement.textContent.trim(), said: document.getElementById('routeSay')?.textContent, live: document.getElementById('routeSay')?.getAttribute('aria-live') }));
    assert.match(r.act, /^H1/, `focus on ${r.act}`); assert.match(r.txt, /Predictions/); assert.strictEqual(r.said, 'Predictions page'); assert.strictEqual(r.live, 'polite');
    await p.evaluate(() => history.back()); await p.waitForTimeout(900);
    const back = await p.evaluate(() => document.activeElement === document.body ? 'body' : document.activeElement.tagName);
    assert.notStrictEqual(back, 'body', 'Back also moves focus into the screen'); await p.context().close();
  });

  await t('route change from the top navigation: focus moves from the link to the page heading', async () => {
    const p = await B.page(1280, '', { before: theme('night-match') });
    const nav = p.locator('#tbNav [data-shell="pred"]'); await nav.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
    const r = await p.evaluate(() => ({ tag: document.activeElement.tagName, txt: document.activeElement.textContent.trim().slice(0, 30), ring: getComputedStyle(document.activeElement).outlineStyle }));
    assert.strictEqual(r.tag, 'H1'); assert.match(r.txt, /Predictions/); assert.strictEqual(r.ring, 'none', 'a focused heading draws no ring'); await p.context().close();
  });

  await t('research panel: Tab stays inside, Escape closes it and focus goes back to the row that opened it', async () => {
    const p = await B.page(1280, '#/lab/props', { before: both(board, theme('night-match')) }); await openPanel(p);
    for (let i = 0; i < 35; i++) { await p.keyboard.press('Tab'); const inside = await p.evaluate(() => !!document.activeElement.closest('.rp-sheet')); assert.ok(inside, `Tab ${i + 1} left the panel`) }
    for (let i = 0; i < 5; i++) { await p.keyboard.press('Shift+Tab'); assert.ok(await p.evaluate(() => !!document.activeElement.closest('.rp-sheet')), 'Shift+Tab left the panel') }
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    const r = await p.evaluate(() => ({ open: !!document.querySelector('.rp-sheet'), back: !!document.activeElement.closest('[data-pb="panel"], tr.pb-r') }));
    assert.ok(!r.open, 'the panel closed'); assert.ok(r.back, 'focus is back on what opened it'); await p.context().close();
  });

  await t('names begin with what is on screen: date pills, game cards, play rows; the search box is a combobox', async () => {
    for (const h of ['', '#/basketball', '#/football', '#/baseball', '#/soccer']) {
      const p = await B.page(1280, h, { before: theme('night-match') });
      const v = await axe(p, ['label-content-name-mismatch', 'aria-allowed-attr']); assert.deepStrictEqual(v, [], `${h || 'Home'}: ${v.join(' | ')}`);
      if (h === '#/basketball') { const l = await p.evaluate(() => document.querySelector('.fld-d')?.getAttribute('aria-label')); assert.match(l, /^\w{3,4} \d{1,2}: /, l) }
      await p.context().close();
    }
    const p = await B.page(1280, '#/basketball', { before: theme('night-match') });
    await p.evaluate(() => window.flMC?.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 10000 }); await p.waitForTimeout(600);
    const v = await axe(p, ['label-content-name-mismatch']); assert.deepStrictEqual(v, [], v.join(' | ')); await p.context().close();
  });

  await t('research panel at 390: the number lists are valid and a table wider than the screen is reachable by Tab', async () => {
    const p = await B.page(390, '#/lab/props', { before: both(board, theme('night-match')) }); await openPanel(p); await p.waitForTimeout(500);
    const v = await axe(p, ['definition-list', 'scrollable-region-focusable']); assert.deepStrictEqual(v, [], v.join(' | '));
    const w = await p.evaluate(() => [...document.querySelectorAll('.rp-sheet .tbx-wrap')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => ({ tab: x.tabIndex, role: x.getAttribute('role'), name: x.getAttribute('aria-label') })));
    for (const x of w) { assert.strictEqual(x.tab, 0); assert.strictEqual(x.role, 'region'); assert.match(x.name, /scrolls sideways$/) }
    await shot(p, 'a11y-research-390'); await p.context().close();
  });

  await t('390 px: chips, the sort headers and small selects are at least 44 px tall', async () => {
    const p = await B.page(390, '#/lab/props', { before: both(board, theme('night-match')) }); await p.waitForSelector('#pbB tr.pb-r, #pbE:not([hidden])', { timeout: 15000 });
    const small = await p.evaluate(() => { return [...document.querySelectorAll('.kit-chip, .pbx-t thead th button, .pbx-bar button, .pbx-fav, .pbx-qv, .cx.sm, .tbs, .hub-chip')].filter(e => e.getClientRects().length && hit(e) < 43.5).map(e => `${e.className} “${e.textContent.trim().slice(0, 20)}” ${Math.round(hit(e))}`); function hit(e) { const t = e.classList.contains('tbs') ? -parseFloat(getComputedStyle(e, '::before').top) || 0 : 0; return e.getBoundingClientRect().height + 2 * Math.max(0, t) } });   // v4: the sport chips are drawn 36 px tall on a phone (the prototype) and pressed on a 46 px area (their ::before)
    assert.deepStrictEqual(small, []); await shot(p, 'a11y-targets-390'); await p.context().close();
    const q = await B.page(390, '#/predictions', { before: theme('night-match') }); await q.waitForTimeout(800);
    // a select inside its <label> is pressed anywhere on the label
    const s2 = await q.evaluate(() => [...document.querySelectorAll('select.inp.sm, .pd-evbar .lk')].filter(e => e.getClientRects().length && (e.closest('label') || e).getBoundingClientRect().height < 43.5).map(e => e.className));
    assert.deepStrictEqual(s2, []); await q.context().close();
  });

  await t('arrow keys: the sports row and the day strip move focus along the row', async () => {
    const p = await B.page(1280, '#/basketball', { before: theme('night-match') });
    await p.locator('#tbSports .tbs').first().focus(); await p.keyboard.press('ArrowRight');
    assert.strictEqual(await p.evaluate(() => [...document.querySelectorAll('#tbSports .tbs')].indexOf(document.activeElement)), 1);
    await p.keyboard.press('End'); assert.strictEqual(await p.evaluate(() => { const a = [...document.querySelectorAll('#tbSports .tbs')].filter(b => b.offsetParent); return a.indexOf(document.activeElement) === a.length - 1 }), true);
    await p.locator('.fld-d.on:visible').first().focus(); const from = await p.evaluate(() => document.activeElement.dataset.iso); await p.keyboard.press('ArrowLeft');
    const to = await p.evaluate(() => document.activeElement.dataset.iso); assert.ok(to && to < from, `${from} -> ${to}`); await p.context().close();
  });

  await t('390 px: pulling the research panel down by its header closes it; a short pull does not', async () => {
    const p = await B.page(390, '#/lab/props', { before: both(board, theme('night-match')) }); await openPanel(p);
    const pull = dy => p.evaluate(dy => { const s = document.querySelector('.rp-sheet'), r = s.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 30, h = document.querySelector('.rp-h') || s;
      const T = yy => new Touch({ identifier: 1, target: h, clientX: x, clientY: yy });
      h.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [T(y)], changedTouches: [T(y)] }));
      for (let i = 1; i <= 6; i++) h.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [T(y + dy * i / 6)], changedTouches: [T(y + dy * i / 6)] }));
      h.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [T(y + dy)] })) }, dy);
    await pull(40); await p.waitForTimeout(400); assert.ok(await p.evaluate(() => !!document.querySelector('.rp-sheet')), 'a 40 px pull keeps it open');
    await pull(160); await p.waitForTimeout(500); assert.ok(await p.evaluate(() => !document.querySelector('.rp-sheet')), 'a 160 px pull closes it'); await p.context().close();
  });

  await t('Trust and data with no answer: after 12 s a slow state with Try again, not "Checking…" alone', async () => {
    const p = await B.page(1280, '#/status', { before: async ctx => { await theme('night-match')(ctx); await ctx.route(/\/api\/(health|corrections|trust|grading\/status)/, () => {}) } });
    await p.waitForTimeout(12800);
    const r = await p.evaluate(() => { const a = document.querySelector('#pg-status .ds-alert'); return a ? { txt: a.textContent, btn: !!a.querySelector('[data-dsre]'), role: a.getAttribute('role') } : null });
    assert.ok(r, 'no slow state'); assert.match(r.txt, /taking longer than expected/); assert.ok(r.btn); assert.strictEqual(r.role, 'status');
    await shot(p, 'a11y-status-slow-1280'); await p.context().close();
  });

  // R2 (v3): a prop's chance is the one "Model estimate" (docs/definitions.md); "Floodlight chance" is kept for game forecasts
  await t('one name for our number: "Model estimate" on the prop research panel', async () => {
    const p = await B.page(1280, '#/lab/props', { before: both(board, theme('night-match')) }); await openPanel(p);
    const txt = await p.locator('.rp-sheet').innerText(); assert.match(txt, /Model estimate/); assert.ok(!/Floodlight’s chance|Floodlight chance|Our chance/.test(txt)); await p.context().close();
  });

  await done(B);
})();
