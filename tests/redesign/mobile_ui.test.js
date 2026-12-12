// Phones and tablets across the site, Dec 12 2026 redesign (Agent 6; rd-mobile.css). For every page in the matrix at
// 320, 375, 390, 430 (phones: isMobile, touch), 768 and 1024 (tablets): the page is never wider than the screen (and
// neither is the Lab frame inside it), no visible text is under 12 px, the main controls are at least 44 px on a
// phone, and the bottom tab bar never covers the end of the page. Then the Lab player page on a 390x844 phone: the
// main chart starts inside the first screen (standalone and inside the site), a tap on a bar shows its tooltip, a second opens the game breakdown
// as a bottom sheet, and the filters open as a sheet with 44 px fields.
// Stand-in feeds and the real Dec 12 game logs through tests/redesign/shoot.js.
// Run: node tests/redesign/mobile_ui.test.js   (ONLY=<part of a test name>, W=320,390 to narrow the widths)
const assert = require('assert'), fs = require('fs'), path = require('path');
const { boot } = require('./shoot');

let n = 0, failed = 0;
async function t(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.stack || e.message).split('\n').slice(0, 6).join('\n   ')) } }

const LAB = name => `flLab.open({kind:'player',sport:'nba',name:${JSON.stringify(name)},stat:'reb'})`;
const PAGES = [
  ['Lab player (Desmond Bane)', 'lab?player=Desmond%20Bane&sport=nba&stat=reb'],
  ["Lab player (Ja'Marr Chase)", "lab?player=Ja'Marr%20Chase&sport=nfl&stat=reyd"],
  ['Lab player (Tarik Skubal)', 'lab?player=Tarik%20Skubal&sport=mlb&stat=pk'],
  ['Lab player (soccer)', 'lab?player=Stand-in%20Forward&sport=soccer'],
  ['Lab player (long name)', 'lab?player=Giannis%20Sina%20Ugo%20Antetokounmpo-Longname&sport=nba&stat=reb'],
  ['Lab player (3 games)', 'lab?player=Short%20History&sport=nba'],
  ['Lab player in the site', '#/lab', LAB('Desmond Bane')],
  ['Home', ''],
  ['Prop Board', '#/lab/explorer?sport=nba'],
  ['Live', '#/live'],
  ['Predictions', '#/predictions'],
  ['Lab overview', '#/lab'],
  ['Trends', '#/lab/trends'],
  ['Compare', '#/lab/compare'],
  ['Watchlist', '#/lab/watchlist'],
  ['Settings', '#/settings'],
  ['Account', '#/account'],
  ['Basketball', '#/basketball'],
];
const WIDTHS = (process.env.W || '320,375,390,430,768,1024').split(',').map(Number);

// what a thumb presses: the tab bar, buttons and chips, the Lab's own controls (inside its frame too)
const PRIMARY = ['.flbar .flb', '.bt', '.btn', '.cx', '.kit-chip', '.lab-more', '.lab-ws-h button', 'select.inp', 'input.inp',
  '.lr-step', '.lr-seg button', '.lr-st', '.lr-hit', '.lr-filt-b', '.lr-book', '.lr-acts .lr-btn', '.lr-ctl-a .lr-btn', '.lr-tile',
  '.wrap > .top #tabs button', '.wrap > .top #sports button', '.wrap > .top .go', '.wrap > .top .search input'].join(',');

/* runs in the page (and in the Lab frame): overflow, small text, small primary controls in the first three screens */
function audit(PRIMARY) {
  const iw = innerWidth;
  const shown = e => { for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false } const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 };
  const srOnly = e => !!e.closest('[aria-hidden="true"],.sr-only,.visually-hidden,.vh') || (() => { const s = getComputedStyle(e); return s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)' })();
  const name = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const small = [], tiny = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!/\S/.test([...e.childNodes].filter(x => x.nodeType === 3).map(x => x.textContent).join(''))) continue;
    if (!shown(e) || srOnly(e)) continue;
    const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 11.9) small.push(`${name(e)} ${fs}px "${e.textContent.trim().slice(0, 24)}"`);
  }
  if (iw < 600) for (const e of document.querySelectorAll(PRIMARY)) {
    if (!shown(e) || srOnly(e)) continue; const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight * 3) continue;
    // a control scrolled out of its row is still a control: measure it all the same
    if (r.height < 43.5 || r.width < 43.5) tiny.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20)}"`);
  }
  return { over: document.documentElement.scrollWidth - iw, small: small.slice(0, 8), tiny: tiny.slice(0, 8) };
}
/* the page scrolled to its end with the tab bar showing: the last text sits above the bar */
function coverCheck() {
  const bar = document.querySelector('.flbar'); if (!bar || getComputedStyle(bar).display === 'none') return null;
  const top = bar.getBoundingClientRect().top; let last = null, lb = -1;
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('.flbar,.toasts,header.top,.sresults,.flsheet,dialog,[role="dialog"]')) continue;
    const s = getComputedStyle(e); if (s.position === 'fixed' || s.visibility === 'hidden' || s.display === 'none') continue;
    if (!/\S/.test([...e.childNodes].filter(x => x.nodeType === 3).map(x => x.textContent).join(''))) continue;
    const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    // what can be seen of it: clipped by any ancestor that hides its overflow (an off-screen panel is not content)
    let bottom = r.bottom, topv = r.top;
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const st = getComputedStyle(a); if (st.overflowY !== 'visible' || st.overflowX !== 'visible') { const ar = a.getBoundingClientRect(); bottom = Math.min(bottom, ar.bottom); topv = Math.max(topv, ar.top) } }
    if (bottom - topv < 1 || topv >= innerHeight) continue;
    if (bottom > lb) { lb = bottom; last = e.textContent.trim().slice(0, 30) }
  }
  return { barTop: Math.round(top), lastBottom: Math.round(lb), last };
}
const labFrame = p => p.frames().find(f => f !== p.mainFrame() && /\/lab\?/.test(f.url()));

(async () => {
  const B = await boot();
  const open = async (w, p0, js) => { const p = await B.page(w, p0, { wait: 2500 }); if (js) { await p.evaluate(js); await p.waitForTimeout(3500) } return p };
  const report = [];

  for (const [label, p0, js] of PAGES) for (const w of WIDTHS) await t(`${label} at ${w}: fits the screen, text 12 px+, 44 px controls, nothing under the tab bar`, async () => {
    const p = await open(w, p0, js);
    const r = await p.evaluate(audit, PRIMARY), fr = labFrame(p), rf = fr ? await fr.evaluate(audit, PRIMARY) : null;
    assert.ok(r.over <= 0, `page is ${r.over}px wider than the screen`);
    assert.deepStrictEqual(r.small, [], 'text under 12 px');
    assert.deepStrictEqual(r.tiny, [], 'controls under 44 px');
    if (rf) { assert.ok(rf.over <= 0, `Lab frame is ${rf.over}px too wide`); assert.deepStrictEqual(rf.small, [], 'Lab frame: text under 12 px'); assert.deepStrictEqual(rf.tiny, [], 'Lab frame: controls under 44 px') }
    if (w < 820) {
      await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(250);
      await p.evaluate(() => { document.documentElement.classList.remove('bar-hide'); document.body.classList.remove('bar-hide') }); await p.waitForTimeout(350);
      const c = await p.evaluate(coverCheck);
      if (c) assert.ok(c.lastBottom <= c.barTop + 1, `the tab bar covers the end of the page: "${c.last}" ends at ${c.lastBottom}, the bar starts at ${c.barTop}`);
    }
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('390x844: the Lab chart starts inside the first screen, standalone and inside the site', async () => {
    let p = await open(390, 'lab?player=Desmond%20Bane&sport=nba&stat=reb');
    await p.waitForSelector('#lrChartBox .flc-c');
    const solo = await p.$eval('#lrChartBox', e => Math.round(e.getBoundingClientRect().top));
    await p.context().close();
    p = await open(390, '#/lab', LAB('Desmond Bane'));
    const fr = labFrame(p); await fr.waitForSelector('#lrChartBox .flc-c');
    const off = await p.$eval('#labFrame', e => e.getBoundingClientRect().top), inner = await fr.$eval('#lrChartBox', e => e.getBoundingClientRect().top);
    const site = Math.round(off + inner), bar = await p.$eval('.lab-ws-h', e => Math.round(e.getBoundingClientRect().height));
    report.push(`chart top at 390x844: standalone ${solo}px, inside the site ${site}px (site bar ${bar}px)`);
    assert.ok(solo < 600, `standalone chart starts at ${solo}px`); assert.ok(site < 480, `in-site chart starts at ${site}px`); assert.ok(bar <= 48, `the Save to a board bar is ${bar}px tall`);
    await p.context().close();
  });

  await t('390: a tap on a bar shows its tooltip, a second opens the game breakdown as a bottom sheet; Filters open as a sheet with 44 px fields', async () => {
    const p = await open(390, 'lab?player=Desmond%20Bane&sport=nba&stat=reb');
    await p.waitForSelector('#lrChartBox .flc-c');
    // first tap: the tooltip ("Tap the bar again for the full game"); second tap: the breakdown
    const bar = (await p.$$('#lrChartBox .flc--main .flc-c')).pop();
    await bar.tap(); await p.waitForTimeout(300);
    assert.strictEqual(await p.$eval('#lrChartBox .flc--main .flc-tip', e => !e.hidden && getComputedStyle(e).opacity !== '0'), true, 'no tooltip after the first tap');
    await bar.tap();
    await p.waitForSelector('.lr-dlg[open]', { timeout: 4000 }); await p.waitForTimeout(600);
    const d = await p.$eval('.lr-dlg[open]', e => { const r = e.getBoundingClientRect(); return { b: Math.round(innerHeight - r.bottom), w: Math.round(r.width), l: Math.round(r.left) } });
    assert.ok(d.b <= 1 && d.l === 0 && d.w === 390, 'breakdown is not a bottom sheet: ' + JSON.stringify(d));
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    await p.tap('.lr-filt-b'); await p.waitForTimeout(500);
    const s = await p.$eval('.lr-sheet', e => { const r = e.getBoundingClientRect(); return { open: e.classList.contains('is-open'), b: Math.round(innerHeight - r.bottom), fields: [...e.querySelectorAll('select,button')].filter(x => x.offsetParent).map(x => Math.round(x.getBoundingClientRect().height)) } });
    assert.ok(s.open && s.b <= 1, 'filters sheet ' + JSON.stringify(s));
    assert.ok(s.fields.length && s.fields.every(h => h >= 44), 'filter fields ' + s.fields);
    await p.context().close();
  });

  await t('the tab bar keeps the home indicator inset and the Lab sheets keep theirs (CSS)', async () => {
    const css = ['rd-shell.css', 'rd-mobile.css', 'labresearch.css'].map(f => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8')).join('\n');
    assert.match(css, /\.flbar\{[^}]*padding:[^}]*env\(safe-area-inset-bottom/);
    assert.match(css, /\.lr-sheet\{[^}]*env\(safe-area-inset-bottom/);
    assert.match(css, /\.lr-dlg:not\(\.is-framed\)\{[^}]*env\(safe-area-inset-bottom/);
  });

  await B.close();
  for (const r of report) console.log('  ' + r);
  console.log(`${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})();
