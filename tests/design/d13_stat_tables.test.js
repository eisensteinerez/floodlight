// Erez's list, item 4: the player's stat tables read as the shared data table. The game log's columns line up with
// their headings (Date and Opp were merging into one cell and pushing every column right); the heading row stays put
// inside its card while the rows scroll; rows have dividers and a faint zebra; numbers are right-aligned in tabular
// figures; on a phone the date column holds still; with a line open tonight, the stat's column is marked, each game
// that cleared it is highlighted, and the count is said with its sample ("cleared in 8 of 15 games"); with no line, nothing.
// Run: node tests/design/d13_stat_tables.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const STUB = require('./_player_stub');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
async function log(B, w, line) {
  const p = await B.page(w, '#/basketball', { clock: STUB.NOW, tz: 'America/New_York', before: async ctx => { await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')); await STUB.stub(ctx, { line }) } });
  await p.waitForTimeout(800); if (line) { await p.evaluate(() => window.flEdge?.board?.('nba')); await p.waitForTimeout(400) }
  await p.evaluate(() => openBbPlayer('1966', 'nba')); await p.waitForFunction(() => /LeBron/.test(document.querySelector('#sheet')?.textContent || ''), null, { timeout: 8000 }); await p.waitForTimeout(800);
  await p.evaluate(() => [...document.querySelectorAll('#sheet [role=tab]')].find(b => b.textContent.trim().startsWith('Game log'))?.click()); await p.waitForSelector('#sheet table.bb-log', { timeout: 8000 }); await p.waitForTimeout(500);
  return p;
}
(async () => {
  const B = await boot();
  for (const w of [1440, 390]) await t(`${w}: the game log lines up, keeps its heading row, and marks tonight's line with its count`, async () => {
    const p = await log(B, w, true);
    if (SHOTS) { const el = await p.$('#sheet #pane'); const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await el.screenshot({ path: path.join(d, `stat-gamelog-${w}-${SHOTS}.png`) }) }
    if (SHOTS === 'before') return p.context().close();
    const r = await p.evaluate(() => { const t = document.querySelector('#sheet table.bb-log'), head = [...t.tHead.rows[0].cells], row = t.tBodies[0].rows[0], wrap = t.closest('.tbl-wrap');
      const x = c => Math.round(c.getBoundingClientRect().left);
      const pts = head.findIndex(h => h.textContent.trim() === 'PTS');
      return { cols: head.length, cells: row.cells.length, aligned: head.every((h, i) => Math.abs(x(h) - x(row.cells[i])) <= 1), disp: getComputedStyle(row.cells[0]).display,
        sticky: getComputedStyle(head[0]).position, wrapOv: getComputedStyle(wrap).overflowY, divider: getComputedStyle(row.cells[3]).borderBottomWidth, num: getComputedStyle(row.cells[3]).fontVariantNumeric, right: getComputedStyle(row.cells[3]).textAlign,
        zebra: getComputedStyle(t.tBodies[0].rows[1].cells[4]).backgroundColor !== getComputedStyle(t.tBodies[0].rows[0].cells[4]).backgroundColor,
        lineHead: head[pts].classList.contains('is-line'), hits: [...t.tBodies[0].rows].filter(r => r.cells[pts].classList.contains('is-hit-v')).map(r => +r.cells[pts].textContent),
        note: document.querySelector('#sheet .pf-logline')?.textContent.replace(/\s+/g, ' ').trim(), firstPos: getComputedStyle(row.cells[0]).position, doc: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.strictEqual(r.cells, r.cols); assert.ok(r.aligned, 'every cell sits under its heading'); assert.strictEqual(r.disp, 'table-cell');
    assert.strictEqual(r.sticky, 'sticky'); assert.match(r.wrapOv, /auto|scroll/); assert.strictEqual(r.divider, '1px'); assert.match(r.num, /tabular-nums/); assert.strictEqual(r.right, 'right'); assert.ok(r.zebra, 'a faint zebra');
    assert.ok(r.lineHead); assert.strictEqual(r.hits.length, 8); assert.ok(r.hits.every(v => v > 24.5));
    assert.strictEqual(r.note, 'Tonight’s line Points over 24.5: cleared in 8 of 15 games');
    if (w < 821) assert.strictEqual(r.firstPos, 'sticky', 'the date column holds still on a phone');
    assert.ok(r.doc, 'nothing wider than the screen'); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  if (SHOTS === 'before') return done(B);
  await t('with no line open, the game log marks nothing and says nothing', async () => {
    const p = await log(B, 1280, false);
    const r = await p.evaluate(() => ({ hits: document.querySelectorAll('#sheet .is-hit-v,#sheet .is-line').length, note: !!document.querySelector('#sheet .pf-logline') }));
    assert.deepStrictEqual(r, { hits: 0, note: false }); await p.context().close();
  });
  await done(B);
})();
