// Agent 9 QA (Dec 12 2026): shoots the main pages at every width and records page errors, console errors,
// horizontal overflow, elements wider than the viewport and (on phones) touch targets under 44 px.
//   node tests/redesign/qa_matrix.js <out dir> [pages=home,lab,board,settings,account] [widths=320,...]
const path = require('path'), fs = require('fs');
const { boot } = require('./shoot');
const PAGES = {
  home: { path: '' },
  lab: { path: '#/lab', js: "flLab.open({kind:'player',sport:'nba',name:'Desmond Bane',stat:'reb'})" },
  board: { path: '#/lab/explorer' },
  settings: { path: '#/settings' },
  account: { path: '#/account' },
};
const audit = () => {
  const W = innerWidth, out = { overflow: document.documentElement.scrollWidth - W, wide: [], small: [], cerr: [] };
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' };
  const label = el => (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + ' "' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30) + '"';
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue; const r = el.getBoundingClientRect();
    if (r.right > W + 1 || r.left < -1) { let p = el.parentElement, clipped = false; while (p) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') { const pr = p.getBoundingClientRect(); if (pr.right <= W + 1) { clipped = true; break } } p = p.parentElement } if (!clipped && !el.closest('[aria-hidden="true"],.sr-only')) out.wide.push(label(el) + ' ' + Math.round(r.left) + '..' + Math.round(r.right)) }
    if (W < 600 && el.matches('a[href],button,[role=button],[role=tab],input,select,[tabindex="0"]') && (r.height < 44 || r.width < 24) && r.top < innerHeight * 3 && !el.closest('[hidden],.sr-only')) out.small.push(label(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  out.wide = out.wide.slice(0, 12); out.small = [...new Set(out.small)].slice(0, 25); return out;
};
(async () => {
  const [out, pg = Object.keys(PAGES).join(','), ws = '320,375,390,430,768,1024,1280,1440,1920'] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true }); const B = await boot(), log = {};
  for (const name of pg.split(',')) for (const w of ws.split(',').map(Number)) {
    const s = PAGES[name], cerr = [];
    const p = await B.page(w, s.path, { wait: 2500, before: async ctx => ctx.on('console', m => { if (m.type() === 'error') cerr.push(m.text().slice(0, 160)) }) });
    p.on('console', m => { if (m.type() === 'error') cerr.push(m.text().slice(0, 160)) });
    if (s.js) { await p.evaluate(s.js).catch(e => cerr.push('js ' + e.message)); await p.waitForTimeout(2500) }
    const a = await p.evaluate(audit); a.errors = p.errors; a.cerr = [...new Set(cerr)];
    log[name + '-' + w] = a;
    await p.screenshot({ path: path.join(out, `${name}-${w}.png`) });
    if (w === 390 || w === 1440) await p.screenshot({ path: path.join(out, `${name}-${w}-full.png`), fullPage: true });
    console.log(name, w, 'ovf', a.overflow, 'wide', a.wide.length, 'small', a.small.length, 'err', a.errors.length, 'cerr', a.cerr.length);
    await p.context().close();
  }
  fs.writeFileSync(path.join(out, 'audit.json'), JSON.stringify(log, null, 1)); await B.close();
})();
