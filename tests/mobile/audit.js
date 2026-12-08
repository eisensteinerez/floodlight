// Mobile pass: every route on a phone (390 and 360 px, real device emulation: touch, isMobile, dsf 2) with the stand-in
// feeds. For each screen it measures what makes a phone layout feel broken and saves a screenshot:
//   overflow   the page scrolls sideways
//   midword    a word split across two lines ("Predicti-ons")
//   clipped    a row of tabs or chips cut off with no way to scroll it, or text cut with no ellipsis
//   table      a table wider than the screen with no sideways-scrolling box around it
//   modal      an open dialog that floats in the middle instead of sitting at the bottom (sheet) or filling the screen
//   small      touch targets under 44 x 44 px
//   underbar   the last thing on the page hidden behind the bottom tab bar when scrolled to the end
// Screenshots go to OUT/shots. With --baseline the 390 px screenshots are also written to tests/mobile/baseline/ (the
// committed snapshots); without it each 390 px screenshot is compared to its baseline and the share of changed pixels is
// printed (a report: other pages change every day, so a difference is not a failure unless --strict).
// Run: node tests/mobile/audit.js [OUT] [--only route,route] [--widths 390,360] [--baseline] [--strict]
const path = require('path'), fs = require('fs');
const { PNG } = require('pngjs'), pixelmatch = require('pixelmatch');
const { boot, ROOT } = require('../ui_dec8/harness');
const OUT = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/tmp/fl-mobile');
const arg = k => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1].split(',') : null;
const WIDTHS = (arg('--widths') || ['390', '360']).map(Number);
const BASE = path.join(__dirname, 'baseline'), MAKE = process.argv.includes('--baseline'), STRICT = process.argv.includes('--strict');
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const CLOCK = Date.UTC(2026, 11, 8, 23, 0);   // the stand-in games are placed around "now", so a fixed clock keeps the screenshots still
const NOW = CLOCK, H = 36e5, D = 864e5;
const glog = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Grizzlies' : 'Lakers', i % 4 === 0 ? 'MEM' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const prow = o => ({ player: o.player, team: o.team, opp: o.opp, k: o.k, label: o.label, line: o.line, side: 'over', start: new Date(NOW + 3 * H).toISOString(), photo: '', books: ['prizepicks', 'sleeper'],
  offers: [{ book: 'prizepicks', line: o.line }, { book: 'sleeper', line: o.line + 1, pOver: .47 }], games: glog(o.vals), l10: 0, teamOk: true, teamName: o.teamName, mid: `nba:${o.player}:${o.k}`, status: 'open', eventId: 'ev1', verifiedAt: Math.round(NOW / 1000) - 60 });
const BOARD = { at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true, rows: [
  prow({ player: 'Anthony Edwards', team: 'MIN', opp: 'MEM', teamName: 'Timberwolves', k: 'pts', label: 'Points', line: 25.5, vals: [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22] }),
  prow({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] }),
  prow({ player: 'Shai Gilgeous-Alexander', team: 'OKC', opp: 'DAL', teamName: 'Thunder', k: 'pra', label: 'Points + Rebounds + Assists', line: 41.5, vals: [44, 39, 47, 42, 38, 45, 41, 49, 36, 43] })] };

const sel = s => async p => { await p.waitForSelector(s, { timeout: 12000 }).catch(() => {}) };
const tap = (s, wait) => async p => { await p.waitForSelector(s, { timeout: 12000 }); await p.locator(s).first().tap(); if (wait) await p.waitForSelector(wait, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(700) };
/* the screens: [name, address, optional step after load] */
const ROUTES = [
  ['today', ''], ['home', '#/'], ['live', '#/live'], ['soccer', '#/soccer'], ['football', '#/football'], ['basketball', '#/basketball'], ['baseball', '#/baseball'], ['hockey', '#/hockey'],
  ['tennis', '#/tennis'], ['ufc', '#/ufc'], ['boxing', '#/boxing'], ['college-football', '#/college-football'], ['college-basketball', '#/college-basketball'],
  ['match-centre', '#/basketball', async p => { await p.evaluate(() => window.flMC?.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 10000 }); await p.waitForTimeout(600) }],
  ['lab', '#/lab'], ['lab-explorer', '#/lab/explorer', sel('.px-t tbody tr, .px-none')], ['lab-props', '#/lab/props', sel('.px-t tbody tr, .px-none')],
  ['lab-compare', '#/lab/compare'], ['lab-matchup', '#/lab/matchup'], ['lab-trends', '#/lab/trends'],
  ['research-panel', '#/lab/props', tap('[data-pxopen]', '#rpT')],
  ['player', '#/basketball', async p => { await p.evaluate(() => { try { openPlayer?.({ id: '1966', name: 'LeBron James', sport: 'basketball' }) } catch (e) {} }); await p.waitForTimeout(1500) }],
  ['predictions', '#/predictions'], ['history', '#/history'], ['parlays', '#/parlays'], ['transfers', '#/transfers'], ['settings', '#/settings'], ['account', '#/account'], ['profile', '#/profile'],
  ['inbox', '#/inbox'], ['groups', '#/groups'], ['recap', '#/recap'], ['guide', '#/guide'], ['help', '#/help'], ['status', '#/status'], ['pricing', '#/pricing'], ['not-found', '#/nowhere-at-all'],
  ['sheet-account', '#/', tap('#flBar .flb[data-k="account"]', '#flSheet:not([hidden])')],
  ['search-open', '#/', tap('#flBar .flb[data-k="search"]')],
];
const ONLY = arg('--only'); const routes = ONLY ? ROUTES.filter(r => ONLY.includes(r[0])) : ROUTES;

const measure = () => {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const vis = e => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity !== 0 && b.width > 1 && b.height > 1 && !e.closest('[hidden],[inert],.sr-only,[aria-hidden="true"]') };
  const name = e => { const id = e.id ? '#' + e.id : '', c = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''; return `${e.tagName.toLowerCase()}${id}${c} “${(e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28)}”` };
  const scrolls = e => { for (let a = e; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll') return true } return false };
  // words split over two lines: each word of each visible text node gets a range; two line boxes = split
  const midword = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode()) && midword.length < 12;) {
    const t = n.textContent; if (t.trim().length < 5) continue; const pe = n.parentElement; if (!pe || !vis(pe)) continue;
    const r0 = pe.getBoundingClientRect(); if (r0.bottom < 0 || r0.top > document.documentElement.scrollHeight) continue;
    const lh = parseFloat(getComputedStyle(pe).lineHeight) || parseFloat(getComputedStyle(pe).fontSize) * 1.3; if (r0.height < lh * 1.6) continue;
    const re = /[\p{L}\p{N}][\p{L}\p{N}’'.%-]{3,}/gu; let m;
    while ((m = re.exec(t))) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
      const tops = new Set([...g.getClientRects()].filter(r => r.width > 0).map(r => Math.round(r.top))); if (tops.size > 1 && !/-/.test(m[0])) { midword.push(`${m[0]} in ${name(pe)}`); break } }
  }
  // tab and chip rows wider than their box that cannot scroll; text cut without an ellipsis
  const clipped = [];
  for (const e of document.querySelectorAll('[role="tablist"],.tabs,.chips,.pills,.quick,.seg,.tb-sports,.fld-scroll,.cx-row,nav')) {
    if (!vis(e)) continue; const s = getComputedStyle(e); if (e.scrollWidth > e.clientWidth + 2 && !/auto|scroll/.test(s.overflowX)) clipped.push('row ' + name(e));
    const b = e.getBoundingClientRect(); if (b.right > vw + 1 && !scrolls(e.parentElement || e)) clipped.push('row off screen ' + name(e));
  }
  for (const e of document.querySelectorAll('h1,h2,h3,h4,button,a,.tbn,.flb span,th,td,label,b,strong,span')) {
    if (!vis(e) || e.children.length > 2) continue; const s = getComputedStyle(e);
    if ((s.overflowX === 'hidden' || s.overflow === 'hidden') && s.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2 && e.textContent.trim().length > 2 && !scrolls(e)) clipped.push('text ' + name(e));
    if (clipped.length > 14) break;
  }
  // tables: wider than the screen and not in a box that scrolls
  const table = [...document.querySelectorAll('table')].filter(vis).filter(t => { const b = t.getBoundingClientRect(); return (b.right > vw + 1 || b.left < -1) && !scrolls(t) }).map(name);
  // dialogs: a sheet touches the bottom of the screen (or fills it); a box floating mid-screen is a desktop modal
  const modal = [...document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]')].filter(vis).map(d => { const b = d.getBoundingClientRect(); return { d, b } })
    .filter(({ b }) => !(b.bottom >= vh - 2 || (b.top <= 2 && b.height >= vh - 4)) && b.width < vw - 1).map(({ d, b }) => `${name(d)} ${Math.round(b.top)}–${Math.round(b.bottom)}`);
  const box = e => { const l = /^(INPUT|SELECT)$/.test(e.tagName) && e.closest('label'), a = e.getBoundingClientRect(); if (!l) return a; const b = l.getBoundingClientRect(); return b.width * b.height > a.width * a.height ? b : a };
  const small = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],[tabindex="0"]')]
    .filter(vis).filter(e => { const b = box(e); if (b.width >= 44 && b.height >= 44) return false; if (e.tagName === 'A' && e.closest('p,li') && (e.closest('p,li').textContent.trim().length > e.textContent.trim().length + 20)) return false; return b.right > 0 && b.left < vw })
    .map(e => { const b = box(e); return `${name(e)} ${Math.round(b.width)}×${Math.round(b.height)}` });
  return { overflow: document.documentElement.scrollWidth - innerWidth, midword, clipped: [...new Set(clipped)], table, modal, small: small.slice(0, 12), smallN: small.length };
};
// scrolled to the end: is the last control on the page under the tab bar?
const underBar = () => { const bar = document.querySelector('#flBar'); if (!bar || !bar.getClientRects().length || getComputedStyle(bar).display === 'none') return [];
  const b = bar.getBoundingClientRect(), main = document.querySelector('.flpage:not([hidden])') || document.querySelector('main.shell') || document.body;
  return [...main.querySelectorAll('a[href],button,input,select,[role=button]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.top < b.bottom && r.bottom > b.top + 8 && !e.closest('[hidden],.sr-only') && getComputedStyle(e).visibility !== 'hidden' && !e.closest('#flBar') })
    .filter(e => { const r = e.getBoundingClientRect(), x = (r.left + r.right) / 2, y = Math.min(r.bottom - 2, (r.top + r.bottom) / 2); const hit = document.elementFromPoint(x, y); return hit && bar.contains(hit) })
    .slice(0, 4).map(e => (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30)) };

function diff(a, b) {
  const A = PNG.sync.read(fs.readFileSync(a)), B = PNG.sync.read(fs.readFileSync(b));
  if (A.width !== B.width || A.height !== B.height) return 1;
  return pixelmatch(A.data, B.data, null, A.width, A.height, { threshold: 0.12 }) / (A.width * A.height);
}

(async () => {
  const B = await boot(), rows = [];
  for (const r of routes) for (const w of WIDTHS) {
    let p; const row = { route: r[0], hash: r[1], w };
    try {
      p = await B.page(w, r[1], { sport: 'basketball', clock: CLOCK, before: async ctx => {
        await ctx.addInitScript(() => { localStorage.setItem('floodlight-theme', 'floodlight'); localStorage.setItem('fl.motion', '"reduce"') });
        await ctx.route(/\/api\/lab\/board\?sport=/, rr => { const sp = new URL(rr.request().url()).searchParams.get('sport'); rr.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sp === 'nba' ? BOARD : { ...BOARD, rows: [] }) }) });
      } });
      if (r[2]) await r[2](p).catch(e => { row.step = String(e.message).split('\n')[0] });
      await p.waitForTimeout(500);
      Object.assign(row, await p.evaluate(measure));
      const shot = path.join(OUT, 'shots', `${r[0]}-${w}.png`);
      await p.screenshot({ path: shot, scale: 'css' });
      if (w === 390) {
        const bl = path.join(BASE, `${r[0]}-390.png`);
        if (MAKE) { fs.mkdirSync(BASE, { recursive: true }); fs.copyFileSync(shot, bl) } else if (fs.existsSync(bl)) row.changed = +diff(bl, shot).toFixed(4);
      }
      await p.screenshot({ path: path.join(OUT, 'shots', `${r[0]}-${w}-full.png`), fullPage: true, scale: 'css' }).catch(() => {});
      if (!r[0].startsWith('sheet') && !r[0].startsWith('search')) { await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(400); row.underbar = await p.evaluate(underBar) }
      row.errors = p.errors.slice(0, 3);
    } catch (e) { row.fail = String(e.message).split('\n')[0] }
    finally { await p?.context().close().catch(() => {}) }
    rows.push(row);
    const bad = ['midword', 'clipped', 'table', 'modal', 'underbar'].filter(k => row[k]?.length);
    console.log(`${r[0]} ${w}: over ${row.overflow ?? '?'} small ${row.smallN ?? '?'}${bad.map(k => ` ${k} ${row[k].length}`).join('')}${row.changed != null ? ` changed ${(row.changed * 100).toFixed(2)}%` : ''}${row.fail ? ' FAIL ' + row.fail : ''}${row.step ? ' step: ' + row.step : ''}`);
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(rows, null, 1));
  }
  await B.browser.close(); B.srv.kill();
  const issues = rows.filter(r => r.fail || r.overflow > 0 || r.midword?.length || r.clipped?.length || r.table?.length || r.modal?.length || r.underbar?.length);
  const moved = rows.filter(r => r.changed > 0.02);
  console.log(`\n${rows.length} screens, ${issues.length} with layout issues${MAKE ? ', baselines written' : `, ${moved.length} differ from the baseline by more than 2%`}`);
  process.exit(issues.length || (STRICT && moved.length) ? 1 : 0);
})();
