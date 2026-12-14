// Agent 9 QA (Dec 12 2026): text contrast (WCAG AA) and unnamed controls on the main pages, plus a sweep that clicks
// every visible button and records any that throws or visibly does nothing.
//   node tests/redesign/qa_a11y.js <out.json> [w=1440] [pages] [sweep=1]
const fs = require('fs');
const { boot } = require('./shoot');
const PAGES = { home: [''], board: ['#/lab/explorer'], lab: ['#/lab', "flLab.open({kind:'player',sport:'nba',name:'Desmond Bane',stat:'reb'})"], labsolo: ['lab?player=Desmond%20Bane&sport=nba&stat=reb'], settings: ['#/settings'], account: ['#/account'], overview: ['#/lab'] };
const scan = () => {
  const lum = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b, a = 1] = m.map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }; return { L: .2126 * f(r) + .7152 * f(g) + .0722 * f(b), a, rgb: [r, g, b] } };
  const bgOf = el => { let stack = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none' && !/url/.test(s.backgroundImage)) return null; const b = lum(s.backgroundColor); if (b && b.a > 0) { stack.push(b); if (b.a >= .99) break } } let rgb = [7, 11, 24]; for (const b of stack.reverse()) rgb = rgb.map((v, i) => v * (1 - b.a) + b.rgb[i] * b.a); return lum(`rgb(${rgb.join(',')})`) };
  const out = { low: [], unnamed: [] }, seen = new Set();
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && +s.opacity > .3 && !e.closest('[aria-hidden="true"],[hidden],.sr-only,[inert]') };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) { const t = walker.currentNode, el = t.parentElement; if (!t.textContent.trim() || !el || seen.has(el) || !vis(el)) continue; seen.add(el);
    const s = getComputedStyle(el), fg = lum(s.color), bg = bgOf(el); if (!fg || !bg) continue; const fs = parseFloat(s.fontSize), bold = +s.fontWeight >= 600;
    if (el.closest('button:disabled,[aria-disabled="true"]')) continue;
    const fgL = fg.a < 1 ? null : fg.L; if (fgL == null) continue; const r = (Math.max(fgL, bg.L) + .05) / (Math.min(fgL, bg.L) + .05), need = fs >= 24 || (fs >= 18.66 && bold) ? 3 : 4.5;
    if (r < need) out.low.push(`${r.toFixed(2)} ${fs}px ${s.color} on rgb(${bg.rgb.map(Math.round)}) ${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${t.textContent.trim().slice(0, 30)}"`) }
  for (const e of document.querySelectorAll('button,a[href],[role=button],[role=tab],input,select')) { if (!vis(e)) continue; const n = (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || e.getAttribute('placeholder') || (e.id && document.querySelector(`label[for="${e.id}"]`)?.textContent) || e.closest('label')?.textContent || e.getAttribute('aria-labelledby') || '').trim(); if (!n) out.unnamed.push(e.outerHTML.slice(0, 140)) }
  out.low = [...new Set(out.low)].slice(0, 40); return out;
};
(async () => {
  const [outF, w = '1440', pg = 'home,board,lab,labsolo,settings,overview', sweep = '1'] = process.argv.slice(2);
  const B = await boot(), res = {};
  const open = async name => { const [path, js] = PAGES[name]; const p = await B.page(+w, path, { wait: 2500 }); if (js) { await p.evaluate(js); await p.waitForTimeout(2500) } return p };
  for (const name of pg.split(',')) {
    let p = await open(name); res[name] = await p.evaluate(scan); res[name].errors = [...p.errors];
    if (sweep === '1') {
      const ids = await p.evaluate(() => { const L = []; document.querySelectorAll('button').forEach((b, i) => { const r = b.getBoundingClientRect(), s = getComputedStyle(b); if (r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !b.disabled && !b.closest('[hidden],[aria-hidden="true"],.flbar,footer') && r.top < 2600) { b.dataset.qa = 'b' + i; L.push(['b' + i, (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 40)]) } }); return L });
      const dead = [], thrown = [];
      for (const [id, label] of ids.slice(0, 70)) {
        const sel = `[data-qa="${id}"]`; if (!(await p.$(sel))) continue;
        const before = await p.evaluate(s => ({ u: location.href, h: document.body.innerHTML.length, cls: document.body.className + document.documentElement.className, a: document.activeElement?.outerHTML.slice(0, 60), sy: scrollY, pressed: document.querySelector(s)?.outerHTML }), sel);
        const nErr = p.errors.length; let cnt = 0; const onDlg = d => { cnt++; d.dismiss().catch(() => {}) }; p.on('dialog', onDlg);
        const popup = p.context().waitForEvent('page', { timeout: 600 }).catch(() => null);
        try { await p.click(sel, { timeout: 1500 }) } catch (e) { thrown.push(label + ': ' + e.message.split('\n')[0]); continue }
        await p.waitForTimeout(450); const pop = await popup; if (pop) await pop.close().catch(() => {});
        p.off('dialog', onDlg);
        const after = await p.evaluate(s => ({ u: location.href, h: document.body.innerHTML.length, cls: document.body.className + document.documentElement.className, a: document.activeElement?.outerHTML.slice(0, 60), sy: scrollY, pressed: document.querySelector(s)?.outerHTML }), sel).catch(() => null);
        if (p.errors.length > nErr) thrown.push(label + ': ' + p.errors.slice(nErr).join(' | ').slice(0, 200));
        if (after && !pop && !cnt && after.u === before.u && after.h === before.h && after.cls === before.cls && after.sy === before.sy && after.pressed === before.pressed) dead.push(label);
        if (!after || after.u !== before.u || after.h !== before.h) { await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(200);
          const still = await p.$(sel).catch(() => null); if (!still || (after && after.u !== before.u)) { await p.context().close(); p = await open(name); await p.evaluate(() => { document.querySelectorAll('button').forEach((b, i) => { b.dataset.qa = 'b' + i }) }) } }
      }
      res[name].dead = dead; res[name].thrown = thrown; res[name].swept = ids.length;
    }
    console.log(name, 'low', res[name].low.length, 'unnamed', res[name].unnamed.length, 'dead', (res[name].dead || []).length, 'thrown', (res[name].thrown || []).length);
    await p.context().close();
  }
  fs.writeFileSync(outF, JSON.stringify(res, null, 1)); await B.close();
})();
