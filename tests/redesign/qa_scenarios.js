// Agent 9 QA (Dec 12 2026): Erez's scenario list on the Lab player page, with screenshots and a text dump of what each
// screen says (tiles, the numbers panel, the chart caption), so the wording can be compared across screens.
//   node tests/redesign/qa_scenarios.js <out dir> [only]
const path = require('path'), fs = require('fs');
const { boot } = require('./shoot');
const REAL = require('../fixtures/real_players');
const L = (n, s, st) => `lab?player=${encodeURIComponent(n)}&sport=${s}&stat=${st}`;
const dnp = async ctx => ctx.route(/\/api\/lab\/player\?/, r => { const p = REAL.byName('Desmond Bane'); p.games[1] = { ...p.games[1], min: 0, v: { min: 0 } }; p.games[4] = { ...p.games[4], min: 0, v: { min: 0 } }; r.fulfill({ contentType: 'application/json', body: JSON.stringify(p) }) });
const dump = p => p.evaluate(() => {
  const t = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).map(e => e.innerText.replace(/\s+/g, ' ').trim());
  return { h1: t('h1'), stat: t('#lrStatT'), line: document.querySelector('#line')?.value, tiles: t('.lr-hit'), side: t('#lrSide .lr-nums .lr-row'), cap: t('#lrCap'), note: t('.lr-note,.lr-empty,.lr-state,[role=status]').slice(0, 6), errs: t('.fl-feed-inline,.lr-err') };
});
const S = [
  ['bane-reb-1440', 1440, L('Desmond Bane', 'nba', 'reb')],
  ['bane-pts-1440', 1440, L('Desmond Bane', 'nba', 'pts')],
  ['bane-pts-390', 390, L('Desmond Bane', 'nba', 'pts')],
  ['chase-reyd-1440', 1440, L("Ja'Marr Chase", 'nfl', 'reyd')],
  ['chase-reyd-390', 390, L("Ja'Marr Chase", 'nfl', 'reyd')],
  ['skubal-pk-1440', 1440, L('Tarik Skubal', 'mlb', 'pk')],
  ['skubal-pk-390', 390, L('Tarik Skubal', 'mlb', 'pk')],
  ['soccer-1440', 1440, L('Stand-in Forward', 'soccer', 'shots')],
  ['soccer-390', 390, L('Stand-in Forward', 'soccer', 'shots')],
  ['short-1440', 1440, L('Short History', 'nba', 'reb')],
  ['short-390', 390, L('Short History', 'nba', 'reb')],
  ['zero-1440', 1440, L('Nobody Atall', 'nba', 'reb')],
  ['zero-390', 390, L('Nobody Atall', 'nba', 'reb')],
  ['long-1440', 1440, L('Giannis Sina Ugo Antetokounmpo-Longname', 'nba', 'reb')],
  ['long-320', 320, L('Giannis Sina Ugo Antetokounmpo-Longname', 'nba', 'reb')],
  ['dnp-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { before: dnp }],
  ['dnp-390', 390, L('Desmond Bane', 'nba', 'reb'), { before: dnp }],
  ['push-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.fill('#line', '3'); await p.press('#line', 'Enter') } }],
  ['zero-line-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.fill('#line', '0'); await p.press('#line', 'Enter') } }],
  ['under-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => p.click('[data-side="under"]') }],
  ['drag-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { const t = await p.$('#lrChartBox .flc-tag'), b = await t.boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2, b.y - 150, { steps: 8 }); await p.mouse.up() } }],
  ['keys-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.focus('#lrChartBox .flc-tag'); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowUp'); await p.keyboard.press('PageDown') } }],
  ['l20-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => p.click('.lr-hit[data-r="l20"]') }],
  ['season-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => p.click('.lr-hit[data-r="season"]') }],
  ['season-390', 390, L('Desmond Bane', 'nba', 'reb'), { act: async p => p.click('.lr-hit[data-r="season"]') }],
  ['h2h-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => p.click('.lr-hit[data-r="h2h"]') }],
  ['rapid-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { for (const r of ['l5', 'l20', 'l15', 'h2h', 'season', 'l10']) await p.click(`.lr-hit[data-r="${r}"]`); for (const k of ['pts', 'ast', 'pra', 'reb']) await p.click(`.lr-st[data-k="${k}"]`); await p.click('[data-side="under"]'); await p.click('[data-side="over"]') } }],
  ['dialog-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { const c = await p.$$('#lrChartBox .flc--main .flc-c'); await c[6].click() } }],
  ['dialog-390', 390, L('Desmond Bane', 'nba', 'reb'), { act: async p => { const c = await p.$$('#lrChartBox .flc--main .flc-c'); await c[6].click() } }],
  ['tooltip-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { const c = await p.$$('#lrChartBox .flc--main .flc-c'); const b = await c[3].boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height - 40) } }],
  ['kbfocus-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.focus('#lrChartBox .flc-plot,#lrChartBox [role=group],#lrChartBox [tabindex="0"]'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft') } }],
  ['filters-390', 390, L('Desmond Bane', 'nba', 'reb'), { act: async p => p.click('#lrFilt [data-lsp="sheet"], .lr-filt-btn, button:has-text("Filters")') }],
  ['tabs-h2h-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.click('.lr-rt[data-t="h2h"], [role=tab]:has-text("Head-to-head")'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('[role=tabpanel]:not([hidden])')?.scrollIntoView()) } }],
  ['tabs-log-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.click('[role=tab]:has-text("Game log")'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('[role=tabpanel]:not([hidden])')?.scrollIntoView()) } }],
  ['tabs-dist-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.click('[role=tab]:has-text("Distribution")'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('[role=tabpanel]:not([hidden])')?.scrollIntoView()) } }],
  ['tabs-trends-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.click('[role=tab]:has-text("Trends")'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('[role=tabpanel]:not([hidden])')?.scrollIntoView()) } }],
  ['tabs-prop-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { act: async p => { await p.click('[role=tab]:has-text("Prop overview")'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('[role=tabpanel]:not([hidden])')?.scrollIntoView()) } }],
  ['slow-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { slowPlayer: 12000, wait: 9500 }],
  ['reduced-1440', 1440, L('Desmond Bane', 'nba', 'reb'), { reduced: true }],
];
(async () => {
  const [out, only] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const B = await boot(), log = {};
  for (const [name, w, url, o = {}] of S) {
    if (only && !name.includes(only)) continue;
    const cerr = [];
    const p = await B.page(w, url, { wait: o.wait ?? 400, before: o.before, slowPlayer: o.slowPlayer, reduced: o.reduced });
    p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) cerr.push(m.text().slice(0, 200)) });
    if (!o.slowPlayer) await p.waitForSelector('#lrChartBox .flc-c, .lr-empty, .lr-state, h1', { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(1200);
    if (o.act) { try { await o.act(p) } catch (e) { cerr.push('act: ' + e.message.split('\n')[0]) } await p.waitForTimeout(900) }
    const d = await dump(p); d.errors = p.errors; d.cerr = cerr; log[name] = d;
    await p.screenshot({ path: path.join(out, name + '.png'), fullPage: /^tabs|zero|short|soccer-390|long-320/.test(name) ? false : false });
    if (/^(bane-reb-1440|short-1440|zero-1440|soccer-1440|chase-reyd-1440|skubal-pk-1440|dnp-1440|bane-pts-390)$/.test(name)) await p.screenshot({ path: path.join(out, name + '-full.png'), fullPage: true });
    console.log(name, JSON.stringify(d).slice(0, 600));
    await p.context().close();
  }
  fs.writeFileSync(path.join(out, 'scenarios.json'), JSON.stringify(log, null, 1)); await B.close();
})();
