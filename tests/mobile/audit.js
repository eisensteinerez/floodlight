// Mobile pass: the phone audit. Every route in Stadium Gold (the one theme) at 390, 375 and 360 px wide, with real phone emulation
// (touch, isMobile, dsf 2), stand-in feeds and a fixed clock. For each screen it checks:
//   - nothing is wider than the screen (no sideways scroll of the page)
//   - no tab, chip or button label is cut off
//   - no word is broken across two lines
//   - a table wider than the screen scrolls inside its own box and keeps its first column in place (or is a card list)
//   - a dialog is a sheet from the bottom or a full screen, never a small box floating in the middle
//   - the bottom tab bar is there with five 44 px targets and covers nothing that can be pressed at the end of the page
// Run: node tests/mobile/audit.js                 checks, and compares with the baselines in tests/mobile/baseline/
//      node tests/mobile/audit.js --update        writes the baselines again
//      node tests/mobile/audit.js --out DIR       also writes every screenshot to DIR (full page)
//      node tests/mobile/audit.js --only home,predictions --widths 390
const path = require('path'), fs = require('fs'), os = require('os'), net = require('net'), { spawn } = require('child_process');
const { boot, ROOT } = require('../ui_dec8/harness');
const { stub } = require('../ui_stub');
const arg = k => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null;
const UPDATE = process.argv.includes('--update'), OUT = arg('--out') ? path.resolve(arg('--out')) : null;
const BASE = path.join(__dirname, process.argv.includes('--empty') ? 'baseline-empty' : 'baseline');
const WIDTHS = (arg('--widths') || '390,375,360').split(',').map(Number);
const ONLY = arg('--only')?.split(',');
const EMPTY = process.argv.includes('--empty');   // the old run: three player lines, no forecasts, no graded picks
const LAB = require('../fixtures/lab_board'), PRED = require('../design/pred_fixtures'), PLAYER = require('../design/_player_stub');
const MAX = Number(arg('--max') || '0.03');   // share of pixels that may differ from a baseline (fonts and clocks settle slightly differently)
const NOW = Date.UTC(2026, 11, 8, 19, 0), TZ = 'America/New_York';   // Tue Dec 8, 2 PM Eastern
const H = 36e5, D = 864e5;

/* stand-in player lines, so the prop board has rows */
const glog = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Grizzlies' : 'Lakers', i % 4 === 0 ? 'MEM' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const prow = o => ({ player: o.player, team: o.team, opp: o.opp, k: o.k, label: o.label, line: o.line, side: 'over', start: new Date(NOW + 3 * H).toISOString(), photo: '', books: ['prizepicks', 'sleeper'],
  offers: [{ book: 'prizepicks', line: o.line }, { book: 'sleeper', line: o.line + 1, pOver: .47 }], games: glog(o.vals), l10: 0, teamOk: true, teamName: o.teamName, mid: `nba:${o.player}:${o.k}`, status: 'open', eventId: 'ev1', verifiedAt: Math.round(NOW / 1000) - 60 });
const BOARD = { at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true, rows: [
  prow({ player: 'Anthony Edwards', team: 'MIN', opp: 'MEM', teamName: 'Timberwolves', k: 'pts', label: 'Points', line: 25.5, vals: [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22] }),
  prow({ player: 'Shai Gilgeous-Alexander', team: 'OKC', opp: 'MIN', teamName: 'Thunder', k: 'pra', label: 'Pts + Reb + Ast', line: 44.5, vals: [48, 41, 39, 52, 47, 44, 50, 38, 46, 49, 43, 45] }),
  prow({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] })] };

const mc = async p => { await p.waitForFunction(() => window.flMC, null, { timeout: 10000 }); await p.evaluate(() => window.flMC.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 10000 }) };
const tap = sel => async p => { await p.waitForSelector(sel, { timeout: 12000 }); await p.locator(sel).first().click(); await p.waitForTimeout(900) };
/* the screens: a name, an address, and for some a step after it loads. `gated` is the signed-out landing page. */
const ROUTES = [
  ['landing', '', null, { gated: true }],
  ['home', ''], ['soccer', '#/soccer'], ['football', '#/football'], ['basketball', '#/basketball'], ['baseball', '#/baseball'], ['hockey', '#/hockey'], ['tennis', '#/tennis'],
  ['ufc', '#/ufc'], ['boxing', '#/boxing'], ['college-football', '#/college-football'], ['college-basketball', '#/college-basketball'],
  ['match-centre', '#/basketball', mc],
  ['player', '#/player/nba/lebron-james-1966', async p => { await p.waitForTimeout(2500) }],
  ['player-nhl', '#/player/nhl/connor-mcdavid-3895074', async p => { await p.waitForTimeout(2500) }],
  ['lab-watchlist', '#/lab/watchlist'], ['lab-streaks', '#/lab/streaks'], ['lab-glossary', '#/lab/glossary'],
  ['live', '#/live'], ['lab', '#/lab'],
  ['lab-props', '#/lab/props', async p => { await p.waitForSelector('#pbB tr.pb-r, #pbE:not([hidden])', { timeout: 15000 }) }],
  ['lab-explorer', '#/lab/explorer?sport=nba&stat=pts'], ['lab-compare', '#/lab/compare'], ['lab-matchup', '#/lab/matchup'], ['lab-trends', '#/lab/trends'],
  ['research-panel', '#/lab/props', async p => { await tap('#pbB tr.pb-r')(p); await p.click('#pbI [data-pb="panel"]'); await p.waitForSelector('#rpT', { timeout: 8000 }); await p.waitForTimeout(800) }],
  ['predictions', '#/predictions'], ['history', '#/history'], ['parlays', '#/parlays'], ['transfers', '#/transfers'],
  ['record', '#/record'], ['today', '#/today'], ['recap', '#/recap'], ['groups', '#/groups'], ['inbox', '#/inbox'], ['alerts', '#/alerts'],
  ['settings', '#/settings'], ['account', '#/account'], ['profile', '#/profile'], ['guide', '#/guide'], ['help', '#/help'], ['status', '#/status'],
  ['pricing', '#/pricing'], ['terms', '#/terms'], ['privacy', '#/privacy'], ['notfound', '#/no-such-page'],
  ['search', '', async p => { await tap('.flb[data-k="search"]')(p); await p.keyboard.type('lak'); await p.clock.runFor(1500); await p.waitForTimeout(900) }],
  ['account-sheet', '', tap('.flb[data-k="account"]')],
];
const routes = ONLY ? ROUTES.filter(r => ONLY.includes(r[0])) : ROUTES;

/* ---------- what is measured on each screen (runs in the page) ---------- */
const measure = () => {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const shown = e => { if (!e.getClientRects().length) return false; for (let n = e, i = 0; n && i < 4; n = n.parentElement, i++) { const b = n.getBoundingClientRect(); if (b.width <= 2 || b.height <= 2) return false }   /* kept for screen readers only */
    const s = getComputedStyle(e); return s.visibility !== 'hidden' && +s.opacity !== 0 && !e.closest('[hidden],[inert],.sr-only,[aria-hidden="true"]') };
  const name = e => { const id = e.id ? '#' + e.id : '', c = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''; return `${e.tagName.toLowerCase()}${id}${c} “${(e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 32)}”` };
  // the nearest box that scrolls sideways or cuts its content: what is inside it does not widen the page
  const scroller = e => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (/auto|scroll|hidden|clip/.test(s.overflowX) && n.getBoundingClientRect().right <= vw + 1) return n } return null };
  const fixedUp = e => { for (let n = e; n && n !== document.body; n = n.parentElement) { const p = getComputedStyle(n).position; if (p === 'fixed' || p === 'sticky') return true } return false };

  /* 1. the page is no wider than the screen */
  const overflow = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw;
  const wide = overflow > 0 ? [...document.querySelectorAll('body *')].filter(e => shown(e) && e.getBoundingClientRect().right > vw + 1 && !scroller(e)).slice(0, 6).map(name) : [];

  /* 2. no label on a tab, chip or button is cut off */
  const CTL = 'button,[role=tab],[role=button],a.btn,a.bt,.chip,.pill,.tbs,.tbn,.flb,.seg > *,.tabs > *,th';
  const clipped = [...document.querySelectorAll(CTL)].filter(e => shown(e) && !e.matches('.rw,.m,.card')).filter(e => {
    const b = e.getBoundingClientRect(); if (b.right < 0 || b.left > vw || !e.textContent.trim()) return false;
    // (a) its own text is wider than its box and the overflow is cut. A whole card that is one big button may shorten
    // a long name with "…"; a tab, chip or button may not.
    if (b.height <= 60) for (const el of [e, ...e.querySelectorAll('span,b,em,strong')]) { const s = getComputedStyle(el); if (!/hidden|clip/.test(s.overflowX) || !shown(el)) continue;
      if (el.getBoundingClientRect().width <= 2 || s.position === 'absolute' && /rect|inset/.test(s.clip + s.clipPath)) continue;   // a label kept for screen readers beside an icon
      if (s.textOverflow === 'ellipsis' && el.dataset.clipOk != null) continue;
      const g = document.createRange(); g.selectNodeContents(el); if (g.getBoundingClientRect().width > el.getBoundingClientRect().width + 1.5 && el.textContent.trim()) return true }
    // (b) it sticks out of a box that cuts it without scrolling
    const sc = scroller(e); if (sc) { const s = getComputedStyle(sc), r = sc.getBoundingClientRect(); if (/hidden|clip/.test(s.overflowX) && (b.right > r.right + 2 || b.left < r.left - 2) && b.left < r.right && b.right > r.left) return true }
    return false;
  }).slice(0, 8).map(name);

  /* 3. no word is broken across two lines */
  const broken = []; const seen = new Set();
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n && broken.length < 8; n = tw.nextNode()) {
    const el = n.parentElement; if (!el || !n.textContent.trim() || /^(SCRIPT|STYLE|TEXTAREA|OPTION|SELECT|CODE|PRE)$/.test(el.tagName) || !shown(el)) continue;
    const s = getComputedStyle(el); if (s.whiteSpace === 'nowrap' || s.whiteSpace === 'pre') continue;
    const rects = (() => { const g = document.createRange(); g.selectNodeContents(n); return g.getClientRects() })(); if (rects.length < 2) continue;
    const re = /[\p{L}\p{N}][\p{L}\p{N}'’.]*[\p{L}\p{N}]/gu; let m;
    while ((m = re.exec(n.textContent))) { if (m[0].length > 28) continue;   // a web address or a code may break
      const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
      const tops = new Set([...g.getClientRects()].filter(r => r.width > 0.5).map(r => Math.round(r.top / 4)));
      if (tops.size > 1 && !seen.has(m[0])) { seen.add(m[0]); broken.push(`“${m[0]}” in ${name(el)}`); break } }
  }

  /* 4. tables: one wider than the screen scrolls inside its own box, with its first column held in place */
  const tables = [...document.querySelectorAll('table')].filter(shown).map(t => {
    const b = t.getBoundingClientRect(); if (getComputedStyle(t).display !== 'table') return null;   // drawn as cards
    const sc = scroller(t), room = sc ? sc.clientWidth : vw; if (t.scrollWidth <= room + 1 && b.right <= vw + 1) return null;
    if (!sc || !/auto|scroll/.test(getComputedStyle(sc).overflowX)) return `${name(t)} is ${Math.round(b.width)}px wide and nothing scrolls it`;
    const first = t.querySelector('tbody tr > :first-child, tr > :first-child'); const pos = first && getComputedStyle(first).position;
    return pos === 'sticky' ? null : `${name(t)} scrolls sideways (${Math.round(t.scrollWidth)}px in ${Math.round(room)}px) and its first column does not stay`;
  }).filter(Boolean).slice(0, 6);

  /* 5. dialogs: a sheet from the bottom or a full screen, never a box floating in the middle */
  const dialogs = [...document.querySelectorAll('[role=dialog],[role=alertdialog],dialog[open]')].filter(shown).map(d => {
    const b = d.getBoundingClientRect(); if (b.width < 40 || b.height < 40) return null;
    const barTop = (() => { const f = document.querySelector('.flbar'); return f && f.getClientRects().length ? f.getBoundingClientRect().top : vh })();   /* a sheet may rest on the tab bar */
    const full = b.width >= vw - 2 && b.height >= vh * .9, sheet = b.width >= vw - 2 && (b.bottom >= vh - 2 || Math.abs(b.bottom - barTop) <= 2), top = b.width >= vw - 2 && b.top <= 2;
    return full || sheet || top ? null : `${name(d)} floats: ${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}×${Math.round(b.height)}`;
  }).filter(Boolean);

  /* 6. the bottom tab bar */
  const bar = document.querySelector('.flbar'); let tabbar = null;
  if (bar && shown(bar)) { const items = [...bar.querySelectorAll('.flb')], r = bar.getBoundingClientRect();
    tabbar = { h: Math.round(r.height), labels: items.map(i => i.querySelector('span')?.textContent.trim()), small: items.filter(i => { const b = i.getBoundingClientRect(); return b.width < 44 || b.height < 44 }).length,
      on: items.filter(i => i.getAttribute('aria-current') === 'page').map(i => i.dataset.k) } }

  /* 7. touch targets under 44 px in the fixed chrome (the bars a thumb uses on every screen) */
  const small = [...document.querySelectorAll('.flbar button,.top button,.top a[href],.top input')].filter(shown).filter(e => { const l = e.closest('label'), b = (l || e).getBoundingClientRect(); return b.width < 44 || b.height < 44 }).filter(fixedUp).slice(0, 6)
    .map(e => { const b = e.getBoundingClientRect(); return `${name(e)} ${Math.round(b.width)}×${Math.round(b.height)}` });
  /* 8. a text field under 16 px makes an iPhone zoom the page when it is pressed */
  const zoom = [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]):not([type=button]):not([type=submit]),textarea,select')].filter(shown).filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).slice(0, 6)
    .map(e => `${name(e)} ${getComputedStyle(e).fontSize}`);
  /* 9. text under 12 px */
  const tiny = []; { const got = new Set(), w2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w2.nextNode(); n; n = w2.nextNode()) { const el = n.parentElement; if (!el || n.textContent.trim().length < 2 || /^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(el.tagName) || el.closest('svg') || !shown(el)) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize); if (fs >= 11.95) continue;
      const key = el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '') + ' < ' + (el.parentElement.className && typeof el.parentElement.className === 'string' ? '.' + el.parentElement.className.trim().split(/\s+/)[0] : el.parentElement.tagName.toLowerCase());
      if (!got.has(key)) { got.add(key); tiny.push(`${key} ${fs}px “${n.textContent.trim().slice(0, 24)}”`) } } }
  /* 10. anything pressed with a thumb is 44 px in both directions (its own box, or a label or ::after pad around it). A link inside a sentence is text. */
  const taps = []; { const got = new Set();
    for (const e of document.querySelectorAll('button,a[href],[role=tab],[role=button],[role=switch],[role=checkbox],[role=radio],input[type=checkbox],input[type=radio],select,summary')) {
      if (!shown(e) || e.disabled || e.closest('.flbar,.top,.sr-only')) continue;
      if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement && [...e.parentElement.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) continue;
      let b = (e.closest('label') || e).getBoundingClientRect(); if (b.right < 0 || b.left > vw || b.width < 1) continue;
      let w = b.width, h = b.height; for (const ps of ['::before', '::after']) { const s = getComputedStyle(e, ps); if (s.content !== 'none' && s.position === 'absolute') { const iw = parseFloat(s.width), ih = parseFloat(s.height); if (iw > w || ih > h) { w = Math.max(w, iw || 0); h = Math.max(h, ih || 0) } } }
      if (w >= 43.5 && h >= 43.5) continue;
      const key = e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : '') + (e.id && !/\d/.test(e.id) ? '#' + e.id : '');
      if (!got.has(key)) { got.add(key); taps.push(`${key} ${Math.round(w)}×${Math.round(h)} “${(e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 20)}”`) } } }
  return { overflow, wide, clipped, broken, tables, dialogs, tabbar, small, zoom, tiny, taps };
};

const freePort = () => new Promise(res => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)) }) });
async function gatedServer() {
  const port = await freePort(), data = fs.mkdtempSync(path.join(os.tmpdir(), 'fl-mob-'));
  const srv = spawn('python3', ['server.py', String(port)], { cwd: ROOT, env: { ...process.env, RENDER: '1', FLOODLIGHT_DATA_DIR: data }, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 80; i++) { try { if ((await fetch(base)).ok) break } catch {} await new Promise(r => setTimeout(r, 250)) }
  return { base, stop: () => { srv.kill(); fs.rmSync(data, { recursive: true, force: true }) } };
}

(async () => {
  const B = await boot(), G = routes.some(r => r[3]?.gated) ? await gatedServer() : null;
  let PNG, pixelmatch; try { ({ PNG } = require('pngjs')); pixelmatch = require('pixelmatch') } catch { /* no comparison without them */ }
  if (UPDATE) fs.mkdirSync(BASE, { recursive: true }); if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const rows = []; let failed = 0;
  const feeds = async ctx => {
    await ctx.addInitScript(() => { localStorage.setItem('floodlight-theme', 'stadium-gold'); localStorage.setItem('fl.themeV', '2') });
    if (EMPTY) return ctx.route(/\/api\/lab\/board\?sport=/, rr => { const sp = new URL(rr.request().url()).searchParams.get('sport'); rr.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sp === 'nba' ? BOARD : { ...BOARD, rows: [] }) }) });
    // with data (the default): the repo's own stand-in fixtures, so the screens are checked full, not only empty.
    // Player lines for the Prop Board, the Lab and Home's Top plays; forecasts, graded picks and the units chart for
    // Predictions and #/history; a game log for the player page.
    await ctx.route(/\/api\/lab\/board\?sport=/, rr => { const sp = new URL(rr.request().url()).searchParams.get('sport'); rr.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(LAB.board(sp)) }) });
    await PRED.routeAll(ctx, PRED.fixtures(NOW)); await PLAYER.stub(ctx);
  };
  const open = async (w, r) => {
    if (r[3]?.gated) {
      const ctx = await B.browser.newContext({ viewport: { width: w, height: w === 375 ? 667 : 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, timezoneId: TZ, reducedMotion: 'reduce' });
      await stub(ctx); const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
      await p.clock.install({ time: NOW }); await p.goto(G.base, { waitUntil: 'load' }); await p.waitForSelector('#flGate', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(900); return p;
    }
    // the Lab's welcome tour is checked once, on the Lab's first page; elsewhere it is already seen, so the page under it is what is checked
    const seen = async ctx => { await feeds(ctx); if (r[0] !== 'lab') await ctx.addInitScript(() => localStorage.setItem('fl.labTour', JSON.stringify('done'))) };
    const p = await B.page(w, r[1], { sport: 'basketball', tz: TZ, clock: NOW, before: seen });
    if (w === 375) { await p.setViewportSize({ width: 375, height: 667 }); await p.waitForTimeout(200) }   // the short phone
    if (r[2]) await r[2](p).catch(e => { p.stepErr = String(e.message).split('\n')[0] });
    return p;
  };
  for (const r of routes) for (const w of WIDTHS) {
    let p; const id = `${r[0]}-${w}`;
    try {
      p = await open(w, r);
      await p.evaluate(() => document.fonts.ready); await p.clock.runFor(9000).catch(() => {}); await p.waitForTimeout(700);
      const m = await p.evaluate(measure);
      // the end of the page: the last thing that can be pressed is not under the tab bar
      const under = await p.evaluate(async () => { const bar = document.querySelector('.flbar'); if (!bar || !bar.getClientRects().length || document.querySelector('[role=dialog]:not([hidden])')?.getClientRects().length) return [];
        document.documentElement.classList.remove('bar-hide'); scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); scrollTo(0, document.documentElement.scrollHeight);   /* twice: a page may grow as its end comes into view */
        for (let i = 0; i < 8 && scrollY + innerHeight < document.documentElement.scrollHeight - 4; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 300)) }   /* a page drawn as it scrolls (History) keeps growing */
        if (scrollY + innerHeight < document.documentElement.scrollHeight - 4) { scrollTo(0, 0); return [] }   /* never reached its end: what is behind the bar is mid-page and scrolls clear */
        await new Promise(r => setTimeout(r, 250)); document.documentElement.classList.remove('bar-hide'); await new Promise(r => setTimeout(r, 300));
        const top = bar.getBoundingClientRect().top; const out = [...document.querySelectorAll('main button, main a[href], .pg button, .pg a[href], .fl-foot a, .fl-foot button')].filter(e => e.getClientRects().length && !e.closest('.flbar,[hidden],details:not([open]) > :not(summary)') && (!e.checkVisibility || e.checkVisibility()))   /* a closed fold keeps its last boxes: not on screen */
          .filter(e => { const b = e.getBoundingClientRect(); return b.height > 0 && b.top < innerHeight && b.bottom > top + 2 && b.top + b.height / 2 > top }).filter(e => { const b = e.getBoundingClientRect(); for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { if (/auto|scroll|hidden|clip/.test(getComputedStyle(n).overflowY) && n.getBoundingClientRect().bottom <= b.top + 2) return false } return true })   /* cut off inside its own scroll box: not on screen */
          .slice(0, 4).map(e => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)); scrollTo(0, 0); return out });
      await p.waitForTimeout(300);
      const view = await p.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });   // one image pixel per CSS pixel keeps the baselines small
      if (OUT) { fs.writeFileSync(path.join(OUT, id + '.png'), view); await p.screenshot({ path: path.join(OUT, id + '-full.png'), fullPage: true, animations: 'disabled', caret: 'hide' }).catch(() => {}) }
      let diff = null; const bf = path.join(BASE, id + '.png');
      if (UPDATE) fs.writeFileSync(bf, view);
      else if (PNG && fs.existsSync(bf)) { const a = PNG.sync.read(fs.readFileSync(bf)), b = PNG.sync.read(view);
        diff = a.width !== b.width || a.height !== b.height ? 1 : pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: .15 }) / (a.width * a.height) }
      const hard = [m.overflow > 0 && `page is ${m.overflow}px too wide (${m.wide.join('; ')})`, ...m.clipped.map(x => 'cut label: ' + x), ...m.broken.map(x => 'broken word: ' + x), ...m.tables, ...m.dialogs,
        !r[3]?.gated && !m.tabbar && !m.dialogs.length && !/research-panel|match-centre|player|search|account-sheet/.test(r[0]) && 'no bottom tab bar', m.tabbar?.small && 'a tab is under 44 px', ...m.small.map(x => 'small target: ' + x), ...m.zoom.map(x => 'field under 16 px (iPhone zooms in): ' + x), ...m.tiny.slice(0, 8).map(x => 'text under 12 px: ' + x), ...m.taps.slice(0, 8).map(x => 'target under 44 px: ' + x),
        ...under.map(x => 'under the tab bar: ' + x), ...p.errors.slice(0, 2).map(x => 'script error: ' + x), p.stepErr && 'step: ' + p.stepErr].filter(Boolean);
      const soft = diff != null && diff > MAX ? [`differs from the baseline by ${(diff * 100).toFixed(1)}%`] : [];
      if (hard.length) failed++;
      rows.push({ id, hard, soft, tabbar: m.tabbar, tiny: m.tiny, taps: m.taps });
      console.log(`${hard.length ? 'FAIL' : soft.length ? 'look' : 'ok  '} ${id}${hard.concat(soft).map(x => '\n       ' + x).join('')}`);
    } catch (e) { failed++; rows.push({ id, hard: [String(e.message).split('\n')[0]] }); console.log('FAIL', id, String(e.message).split('\n')[0]) }
    finally { await p?.context().close().catch(() => {}) }
  }
  if (OUT) fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(rows, null, 1));
  console.log(`\n${rows.length - failed} clean, ${failed} with problems${UPDATE ? ', baselines written' : ''}`);
  G?.stop(); await B.browser.close(); B.srv.kill(); fs.rmSync(B.data, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
})();
