// Prompt 12, step 1: the UX and accessibility audit crawl. No fixes: it measures and writes JSON plus screenshots.
// Every audited screen ("today" is Home as a person lands on it, no address; "home" is #/) x six themes x 1440, 820 and 390 px, on the local server with stand-in feeds (tests/ui_stub.js)
// and stand-in player lines. For each: axe-core (WCAG 2.1 A and AA), touch targets under 44 px, sideways overflow, long
// tasks over 100 ms during the load. Once per screen (Night Match, 1440): a keyboard pass (40 Tabs, focus visible and
// on screen), focus and announcement after the route change, and a hung-feeds run that checks nothing stays loading
// past 12 seconds without a message and Try again. Aurora Glass is also rendered with backdrop blur turned off.
// Run: node tests/audit/crawl.js OUTDIR [--only route,route] [--themes a,b] [--widths 1440,390]
const path = require('path'), fs = require('fs');
const { boot, ROOT } = require('../ui_dec8/harness');
const OUT = path.resolve(process.argv[2] || '/tmp/fl-audit'); fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const arg = k => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1].split(',') : null;
const THEMES = arg('--themes') || ['night-match', 'stadium-gold', 'team-colors', 'members-club', 'aurora-glass', 'chrono'];
const WIDTHS = (arg('--widths') || ['1440', '820', '390']).map(Number);
const AXE = fs.readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const NOW = Date.now(), H = 36e5, D = 864e5;
const glog = vals => vals.map((v, i) => [v, i % 2 === 0, 34 - (i % 3), i % 4 === 0 ? 'Grizzlies' : 'Lakers', i % 4 === 0 ? 'MEM' : 'LAL', new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)]);
const prow = o => ({ player: o.player, team: o.team, opp: o.opp, k: o.k, label: o.label, line: o.line, side: 'over', start: new Date(NOW + 3 * H).toISOString(), photo: '', books: ['prizepicks', 'sleeper'],
  offers: [{ book: 'prizepicks', line: o.line }, { book: 'sleeper', line: o.line + 1, pOver: .47 }], games: glog(o.vals), l10: 0, teamOk: true, teamName: o.teamName, mid: `nba:${o.player}:${o.k}`, status: 'open', eventId: 'ev1', verifiedAt: Math.round(NOW / 1000) - 60 });
const BOARD = { at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true } }, posts: {}, verified: true, rows: [
  prow({ player: 'Anthony Edwards', team: 'MIN', opp: 'MEM', teamName: 'Timberwolves', k: 'pts', label: 'Points', line: 25.5, vals: [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22] }),
  prow({ player: 'Ja Morant', team: 'MEM', opp: 'MIN', teamName: 'Grizzlies', k: 'ast', label: 'Assists', line: 7.5, vals: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9] })] };

/* the screens: an address, and for some a step after it loads */
const ROUTES = [
  ['today', ''], ['home', '#/'], ['soccer', '#/soccer'], ['football', '#/football'], ['basketball', '#/basketball'], ['baseball', '#/baseball'], ['hockey', '#/hockey'], ['tennis', '#/tennis'], ['ufc', '#/ufc'],
  ['match-centre', '#/basketball', async p => { await p.evaluate(() => window.flMC?.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 10000 }) }],
  ['lab-props', '#/lab/props', async p => { await p.waitForSelector('#pbB tr.pb-r, #pbE:not([hidden])', { timeout: 15000 }) }], ['lab-compare', '#/lab/compare'], ['lab-matchup', '#/lab/matchup'], ['lab-trends', '#/lab/trends'],
  ['research-panel', '#/lab/props', async p => { await p.waitForSelector('#pbB tr.pb-r', { timeout: 15000 }); const r = p.locator('#pbB tr.pb-r').first(); if ((p.viewportSize()?.width || 1280) >= 1100) await r.locator('td.pb-c-pr').click(); else await r.click(); await p.waitForTimeout(300); await p.click('#pbI [data-pb="panel"]'); await p.waitForSelector('#rpT', { timeout: 8000 }); await p.waitForTimeout(800) }],
  ['predictions', '#/predictions'], ['history', '#/history'], ['parlays', '#/parlays'], ['transfers', '#/transfers'], ['settings', '#/settings'], ['account', '#/account'], ['inbox', '#/inbox'],
  ['help', '#/help'], ['status', '#/status'], ['pricing', '#/pricing'],
];
const ONLY = arg('--only'); const routes = ONLY ? ROUTES.filter(r => ONLY.includes(r[0])) : ROUTES;

const measure = () => {
  const vw = document.documentElement.clientWidth, vis = e => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && b.width > 1 && b.height > 1 && !e.closest('[hidden],[inert],.sr-only,[aria-hidden="true"]') };
  const name = e => { const id = e.id ? '#' + e.id : '', c = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''; return `${e.tagName.toLowerCase()}${id}${c} “${(e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}”` };
  // a field inside its <label> is pressed anywhere on the label, so the label's box is its target
  const box = e => { const l = /^(INPUT|SELECT)$/.test(e.tagName) && e.closest('label'), a = e.getBoundingClientRect(); if (!l) return a; const b = l.getBoundingClientRect(); return b.width * b.height > a.width * a.height ? b : a };
  // targets: interactive and visible, smaller than 44 x 44; a link inside running text is exempt (WCAG 2.5.8 inline)
  const small = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=link],[role=switch],[role=checkbox],[tabindex="0"]')]
    .filter(vis).filter(e => { const b = box(e); if (b.width >= 44 && b.height >= 44) return false; if (e.tagName === 'A' && e.closest('p,li') && (e.closest('p,li').textContent.trim().length > e.textContent.trim().length + 20)) return false; return b.right > 0 && b.left < vw })
    .map(e => { const b = box(e); return `${name(e)} ${Math.round(b.width)}×${Math.round(b.height)}` });
  // still loading: busy regions and "Loading" text on screen
  const busy = [...document.querySelectorAll('[aria-busy="true"], .kit-skel, .skel, .sk')].filter(vis).length;
  const loadingTxt = [...document.querySelectorAll('body *')].filter(e => e.children.length === 0 && /^Loading/i.test(e.textContent.trim()) && vis(e)).map(name).slice(0, 5);
  return { overflow: document.documentElement.scrollWidth - innerWidth, small: small.slice(0, 40), smallN: small.length, busy, loadingTxt, long: (window.__lt || []).filter(d => d > 100) };
};

(async () => {
  const B = await boot();
  const rows = [], extra = { keyboard: [], focus: [], loading: [], blur: [] };
  const open = async (w, theme, r, o = {}) => {
    const p = await B.page(w, r[1], { sport: 'basketball', before: async ctx => {
      await ctx.addInitScript(t => { localStorage.setItem('floodlight-theme', t); window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true }) } catch {} }, theme);
      await ctx.route(/\/api\/lab\/board\?sport=/, rr => { const sp = new URL(rr.request().url()).searchParams.get('sport'); rr.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sp === 'nba' ? BOARD : { ...BOARD, rows: [] }) }) });
      if (o.before) await o.before(ctx);
    } });
    if (r[2]) await r[2](p).catch(e => { p.stepErr = String(e.message).split('\n')[0] });
    await p.waitForTimeout(600); return p;
  };
  const axe = async p => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => { const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] });
    return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length, nodes: v.nodes.slice(0, 4).map(x => ({ t: x.target.join(' '), s: (x.failureSummary || '').split('\n').slice(1, 2).join(' ').slice(0, 160) })) })) }) };

  for (const r of routes) for (const theme of THEMES) for (const w of WIDTHS) {
    let p; try {
      p = await open(w, theme, r);
      const m = await p.evaluate(measure), v = await axe(p);
      const shot = `${r[0]}-${theme}-${w}.png`; if ((v.some(x => ['critical', 'serious'].includes(x.impact)) || m.overflow > 0) || w !== 820) await p.screenshot({ path: path.join(OUT, 'shots', shot) });
      rows.push({ route: r[0], hash: r[1], theme, w, ...m, axe: v, shot, step: p.stepErr || '', errors: p.errors.slice(0, 3) });
      process.stdout.write(`${r[0]} ${theme} ${w}: axe ${v.length} small ${m.smallN} over ${m.overflow}\n`);
    } catch (e) { rows.push({ route: r[0], theme, w, fail: String(e.message).split('\n')[0] }); console.log('FAIL', r[0], theme, w, e.message.split('\n')[0]) }
    finally { await p?.context().close().catch(() => {}) }
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ rows, extra }, null, 1));
  }

  if (!process.argv.includes('--no-extra')) for (const r of routes) {
    // keyboard: 40 Tabs; each stop is visible on screen with a visible focus style
    let p = await open(1440, 'night-match', r);
    try {
      const stops = [];
      for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); stops.push(await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return { body: true };
        const b = e.getBoundingClientRect(), s = getComputedStyle(e), ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none');
        return { tag: e.tagName.toLowerCase(), id: e.id, cls: String(e.className || '').slice(0, 40), txt: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30), off: b.bottom < 0 || b.top > innerHeight || b.width < 1, ring } })) }
      extra.keyboard.push({ route: r[0], body: stops.filter(s => s.body).length, off: stops.filter(s => s.off).map(s => `${s.tag}.${s.cls} “${s.txt}”`).slice(0, 6), noRing: [...new Set(stops.filter(s => !s.body && !s.ring).map(s => `${s.tag}.${s.cls} “${s.txt}”`))].slice(0, 8) });
    } catch (e) { extra.keyboard.push({ route: r[0], fail: e.message.split('\n')[0] }) }
    await p.context().close();
    // focus and announcement after the route change, from Home
    if (r[1] !== '#/' && !r[2]) {
      p = await open(1440, 'night-match', ['home', '#/']);
      try {
        await p.evaluate(() => { window.__said = []; new MutationObserver(ms => ms.forEach(m => { const t = m.target.nodeType === 3 ? m.target.parentElement : m.target; const live = t?.closest?.('[aria-live],[role=status],[role=alert]'); if (live && live.textContent.trim()) window.__said.push(live.textContent.trim().slice(0, 80)) })).observe(document.body, { subtree: true, childList: true, characterData: true }) });
        await p.evaluate(h => { location.hash = h }, r[1]); await p.waitForTimeout(1500);
        extra.focus.push({ route: r[0], ...(await p.evaluate(() => { const e = document.activeElement; return { active: e === document.body ? 'body' : `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''} “${(e.textContent || '').trim().slice(0, 30)}”`, title: document.title, said: [...new Set(window.__said)].slice(0, 3) } })) });
      } catch (e) { extra.focus.push({ route: r[0], fail: e.message.split('\n')[0] }) }
      await p.context().close();
    }
    // hung feeds: every outside call and the app's API calls (but the page itself) never answer; after 12.5 s
    p = await open(1440, 'night-match', r, { before: async ctx => { await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, () => {}); await ctx.route(/\/api\/(?!me$)/, () => {}) } }).catch(e => null);
    if (p) { try { await p.waitForTimeout(12500); const m = await p.evaluate(measure), retry = await p.locator('button:has-text("Try again")').count();
      extra.loading.push({ route: r[0], busy: m.busy, loadingTxt: m.loadingTxt, retry }); await p.screenshot({ path: path.join(OUT, 'shots', `hung-${r[0]}.png`) }) } catch (e) { extra.loading.push({ route: r[0], fail: e.message.split('\n')[0] }) }
      await p.context().close() }
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ rows, extra }, null, 1));
  }
  // Aurora Glass with no backdrop blur (browsers or settings without it): contrast where the glass sat over content
  if (!process.argv.includes('--no-extra')) for (const r of routes.filter(x => ['home', 'basketball', 'lab-props', 'predictions', 'research-panel', 'match-centre'].includes(x[0]))) for (const w of [1440, 390]) {
    const p = await open(w, 'aurora-glass', r, { before: ctx => ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'; document.head.append(s) })) });
    try { const v = await axe(p), shot = `noblur-${r[0]}-${w}.png`; await p.screenshot({ path: path.join(OUT, 'shots', shot) }); extra.blur.push({ route: r[0], w, contrast: v.filter(x => x.id === 'color-contrast').map(x => x.nodes.map(n => n.t + ' ' + n.s)).flat().slice(0, 6), shot }) }
    catch (e) { extra.blur.push({ route: r[0], w, fail: e.message.split('\n')[0] }) }
    await p.context().close(); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ rows, extra }, null, 1));
  }
  await B.browser.close(); B.srv.kill(); console.log('done', rows.length);
})();
