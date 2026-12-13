// Agent 9 QA (Dec 12 2026): Prop Board states for review screenshots (dropdowns, columns, views, the quick view, an
// empty search, a row opened in the Lab and Back, the phone filter sheet).   node tests/redesign/qa_board.js <out dir>
const path = require('path'), fs = require('fs');
const { boot } = require('./shoot');
(async () => {
  const [out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true }); const B = await boot();
  const go = async (w, hash = '#/lab/explorer') => { const p = await B.page(w, hash, { wait: 600 }); await p.waitForSelector('#pbB tr.pb-r', { timeout: 15000 }); await p.waitForTimeout(500); await p.click('.pbx-hint [aria-label], .pb-hint button, [data-pb="hintx"]').catch(() => {}); return p };
  const shot = async (p, n) => { await p.screenshot({ path: path.join(out, n + '.png') }); console.log('shot', n, p.errors.join('|').slice(0, 200)) };
  let p = await go(1440); await p.click('[data-pbdd="stat"]'); await p.check('#pbdd-stat [data-pbm="stat"][value="pts"]'); await p.check('#pbdd-stat [data-pbm="stat"][value="reb"]'); await p.waitForTimeout(300); await shot(p, 'board-stat-dd-1440');
  await p.keyboard.press('Escape'); await p.click('[data-pbdd="cols"]'); await p.waitForTimeout(300); await shot(p, 'board-cols-1440');
  await p.keyboard.press('Escape'); await p.click('[data-pbdd="views"]'); await p.waitForTimeout(300); await shot(p, 'board-views-1440');
  await p.keyboard.press('Escape'); await p.click('[data-pbdd="more"]'); await p.waitForTimeout(300); await shot(p, 'board-more-1440');
  await p.keyboard.press('Escape'); await p.fill('#pbQ', 'nobody at all'); await p.waitForTimeout(400); await shot(p, 'board-empty-1440');
  await p.fill('#pbQ', ''); await p.waitForTimeout(300);
  await p.focus('#pbTw').catch(() => {}); await p.keyboard.press('ArrowDown'); await p.keyboard.press(' '); await p.waitForTimeout(600); await shot(p, 'board-qv-1440');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.context().close(); p = await go(1440); await p.fill('#pbQ', 'Bane'); await p.waitForTimeout(400);
  const i = await p.$$eval('#pbB tr.pb-r', rs => rs.findIndex(r => /Desmond Bane/.test(r.textContent) && /Rebounds/.test(r.textContent)));
  await p.click(`#pbB tr.pb-r >> nth=${i} >> td.pbx-c-l10`); await p.waitForTimeout(4500); await shot(p, 'board-to-lab-1440');
  await p.goBack(); await p.waitForTimeout(1500); await shot(p, 'board-back-1440'); await p.context().close();
  p = await go(390); await p.click('[data-pb="filters"], .pbx-fbtn, button:has-text("Filters")'); await p.waitForTimeout(600); await shot(p, 'board-fs-390'); await p.context().close();
  p = await go(390); const r = await p.$('#pbB tr.pb-r'); await r.click(); await p.waitForTimeout(4500); await shot(p, 'board-to-lab-390'); await p.context().close();
  p = await go(768); await shot(p, 'board-768b'); await p.context().close();
  await B.close();
})();
