// The regression sweep (Main, Dec 8 queue item 1): every route at 1440 and 390 on the local server with stand-in feeds
// (tests/ui_stub.js). For each: console errors, page errors, failed requests (4xx/5xx or no answer), sideways overflow,
// skeletons still up after 8 s, and the time to the first contentful paint. Writes OUT/sweep.json and prints a table.
// Run: node tests/audit/sweep.js [OUT] [--only route,route] [--widths 1440,390]
const path = require('path'), fs = require('fs');
const { boot } = require('../ui_dec8/harness');
const OUT = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '/tmp/fl-sweep'); fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const arg = k => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1].split(',') : null;
const WIDTHS = (arg('--widths') || ['1440', '390']).map(Number);
const PLAYER = '#/go/' + new URLSearchParams({ k: 'player', sp: 'basketball', id: '1966', t: 'LeBron James', 'a.bbplayer': '1966', 'a.bbl': 'nba' });
const ROUTES = [
  ['home', ''], ['home-hash', '#/'], ['lab', '#/lab'], ['lab-explorer', '#/lab/explorer'], ['lab-props', '#/lab/props'], ['lab-compare', '#/lab/compare'], ['lab-matchup', '#/lab/matchup'],
  ['lab-trends', '#/lab/trends'], ['lab-streaks', '#/lab/streaks'], ['lab-matchups', '#/lab/matchups'], ['lab-splits', '#/lab/splits'],
  ['predictions', '#/predictions'], ['track-record', '#/track-record'], ['history', '#/history'],
  ['soccer', '#/soccer'], ['football', '#/football'], ['basketball', '#/basketball'], ['baseball', '#/baseball'], ['hockey', '#/hockey'], ['tennis', '#/tennis'], ['ufc', '#/ufc'], ['boxing', '#/boxing'],
  ['college-football', '#/college-football'], ['college-basketball', '#/college-basketball'],
  ['player', PLAYER],
  ['match', '#/basketball', async p => { await p.evaluate(() => window.flMC?.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 10000 }) }],
];
const ONLY = arg('--only'); const routes = ONLY ? ROUTES.filter(r => ONLY.includes(r[0])) : ROUTES;
// requests that are expected to fail in the stand-in world (images the stub doesn't serve, analytics beacons)
const IGNORE = /\.(png|jpe?g|webp|svg|gif|woff2?)(\?|$)|\/combiner\/i\?|\/api\/lab\/img\?|\/api\/analytics|favicon/;

(async () => {
  const B = await boot(), out = [];
  for (const [name, hash, step] of routes) for (const w of WIDTHS) {
    const errs = [], fails = [], slow = [];
    const t0 = Date.now();
    let p;
    try {
      p = await B.page(w, hash, { role: arg('--role')?.[0], before: async ctx => {
        ctx.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 220)) });
        ctx.on('requestfailed', r => { if (!IGNORE.test(r.url())) fails.push(`failed ${r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 120)} (${r.failure()?.errorText || ''})`) });
        ctx.on('response', r => { if (r.status() >= 400 && !IGNORE.test(r.url())) fails.push(`${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 120)}`) });
      } });
      if (step) await step(p).catch(e => errs.push('step: ' + e.message.split('\n')[0]));
      await p.waitForTimeout(8000);
      const m = await p.evaluate(() => {
        const vis = e => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 2 && b.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden]') };
        const skel = [...document.querySelectorAll('.skel,.skl,.hm-skl,.kit-skel,[aria-busy="true"]')].filter(vis).length;
        const fcp = performance.getEntriesByType('paint').find(x => x.name === 'first-contentful-paint')?.startTime || null;
        const nav = performance.getEntriesByType('navigation')[0];
        const lostPage = /We can.t find that page/.test(document.body.innerText);
        return { wide: document.documentElement.scrollWidth > innerWidth + 1, skel, fcp: fcp && Math.round(fcp), dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null, lostPage, title: document.title };
      });
      (p.errors || []).forEach(e => errs.push('pageerror: ' + String(e).slice(0, 200)));
      await p.screenshot({ path: path.join(OUT, 'shots', `${name}-${w}.png`) }).catch(() => {});
      out.push({ name, w, ...m, errs: [...new Set(errs)], fails: [...new Set(fails)], ms: Date.now() - t0 });
      await p.context().close();
    } catch (e) { out.push({ name, w, crash: e.message.split('\n')[0], errs, fails }); try { await p?.context().close() } catch { } }
    const r = out[out.length - 1];
    console.log(`${r.crash ? 'CRASH' : (r.errs.length || r.fails.length || r.wide || r.skel || r.lostPage) ? 'ISSUE' : 'ok   '} ${name.padEnd(20)} ${String(w).padEnd(5)} fcp=${r.fcp ?? '-'}ms skel=${r.skel ?? '-'} wide=${r.wide ?? '-'}${r.lostPage ? ' LOST-PAGE' : ''} errs=${r.errs.length} fails=${r.fails.length}${r.crash ? ' ' + r.crash : ''}`);
  }
  fs.writeFileSync(path.join(OUT, 'sweep.json'), JSON.stringify(out, null, 1));
  await B.close?.(); process.exit(0);
})();
