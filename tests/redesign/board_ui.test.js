// The redesigned Prop Board (#/lab/explorer, Dec 12 2026, Agent 5): the research table, its toolbar and its states.
// Boots the server with the stand-in feeds (shoot.js) and the board fixture moved to today (board_stub.js).
// Run: node tests/redesign/board_ui.test.js
const assert = require('assert');
const { boot } = require('./shoot');
const { routeBoard, board } = require('./board_stub');

const NBA = board('nba').rows.length;
let pass = 0, fail = 0;
async function t(name, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  try { await fn(); pass++; console.log('ok', name) } catch (e) { fail++; console.log('FAIL', name, '\n  ', String(e && e.message || e).split('\n').slice(0, 4).join(' '), (String(e && e.stack).match(/board_ui.test.js:\d+/) || [''])[0]) }
}
const H = '#/lab/explorer?sport=nba';
async function open(B, w, hash = H, o = {}) {
  const p = await B.page(w, hash, { wait: 300, before: async ctx => { await routeBoard(ctx, o); if (o.init) await ctx.addInitScript(o.init[0], o.init[1]) } });
  if (!o.hang && !o.fail && !o.none) await p.waitForSelector('#pbB tr.pb-r', { timeout: 20000 });
  await p.waitForTimeout(1200); return p;
}
const col = (p, cls) => p.$$eval(`#pbB tr.pb-r td.${cls}`, ts => ts.map(td => td.textContent.trim()));
// fix round: every name is now a link (to the Lab research), so the name sits inside a.pbx-nml
const names = p => p.$$eval('#pbB tr.pb-r :is(.pbx-nm > b, .pbx-nm > a.pbx-nml > b)', bs => bs.map(b => b.textContent));
const visCols = p => p.$$eval('#pbT thead th', ths => ths.filter(th => th.getClientRects().length).map(th => th.dataset.col));
const pct = s => s.endsWith('%') ? +s.slice(0, -1) : null;

(async () => {
  const B = await boot();

  // v3 (Dec 13, Part 10): a compact default of 8 columns (team, opponent and time sit under the name; the rest are one
  // tick away in Columns) and 56 px rows with a 36 px photo, in the brief's 52-64 px range
  await t('the board renders: compact title, one line of context, the 8 default columns, rows 52-64 px, no page errors', async () => {
    const p = await open(B, 1440);
    assert.strictEqual(await p.textContent('#pbH'), 'Prop Board');
    const fs = await p.$eval('#pbH', h => [parseFloat(getComputedStyle(h).fontSize), getComputedStyle(h).fontStyle]);
    assert.ok(fs[0] >= 26 && fs[0] <= 32 && fs[1] === 'normal', `title ${fs}`);
    assert.match(await p.textContent('#pbSub'), new RegExp(`^${NBA} open NBA lines · checked \\d`));
    assert.deepStrictEqual(await visCols(p), ['player', 'stat', 'line', 'l5', 'l10', 'l20', 'graph', 'fav']);
    const h = await p.$eval('#pbB tr.pb-r', tr => tr.getBoundingClientRect().height);
    assert.ok(h >= 52 && h <= 64, `row height ${h}`);
    const ph = await p.$eval('#pbB tr.pb-r .pbx-pl .kit-face', f => f.getBoundingClientRect().height); assert.ok(ph >= 32 && ph <= 40, `photo ${ph}`);
    assert.match(await p.textContent('#pbB tr.pb-r .pbx-nm-d'), /^[A-Z]{2,4} (vs|@) [A-Z]{2,4} · /, 'team, opponent and time under the name');
    assert.ok(await p.$('#pbB tr.pb-r td.pbx-c-gr svg.flm'), 'the shared mini graph in each row');
    const align = await p.$eval('#pbB tr.pb-r td.pbx-c-l10', td => [getComputedStyle(td).textAlign, getComputedStyle(td).fontFamily]);
    assert.strictEqual(align[0], 'right'); assert.match(align[1], /Geist Mono/);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('every column sorts, with aria-sort and a visible arrow; a second press reverses', async () => {
    const p = await open(B, 1440);
    await p.click('[data-pbsort="player"]'); await p.waitForTimeout(120);
    let n = await names(p); assert.deepStrictEqual(n, [...n].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())));
    assert.strictEqual(await p.getAttribute('th[data-col="player"]', 'aria-sort'), 'ascending');
    assert.ok(await p.$eval('th[data-col="player"]', th => th.classList.contains('is-sorted') && getComputedStyle(th.querySelector('.pbx-ar')).opacity === '1'));
    await p.click('[data-pbsort="player"]'); await p.waitForTimeout(120);
    assert.strictEqual(await p.getAttribute('th[data-col="player"]', 'aria-sort'), 'descending');
    await p.click('[data-pbsort="line"]'); await p.waitForTimeout(120);
    const ln = (await p.$$eval('#pbB tr.pb-r td.pbx-c-li', ts => ts.map(td => { const c = td.cloneNode(true); c.querySelector('.pbx-mv')?.remove(); return c.textContent.trim() }))).map(s => parseFloat(s));   // the line-move tag (an SVG arrow and its size) is left out
    assert.deepStrictEqual(ln, [...ln].sort((a, b) => a - b), 'line ascending');
    await p.click('[data-pbsort="l10"]'); await p.waitForTimeout(120);
    const l10 = (await col(p, 'pbx-c-l10')).map(s => pct(s.split(',')[0])).filter(x => x != null);
    assert.deepStrictEqual(l10, [...l10].sort((a, b) => b - a), 'L10 descending');
    assert.strictEqual(await p.getAttribute('th[data-col="l10"]', 'aria-sort'), 'descending');
    await p.click('[data-pbdd="cols"]'); await p.click('[data-pb="allcols"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(100);   // the columns off by default sort too
    for (const k of ['team', 'opp', 'start', 'stat', 'l5', 'l20', 'season', 'h2h', 'avg', 'streak', 'fav']) {
      await p.click(`#pbT th:visible [data-pbsort="${k}"]`); await p.waitForTimeout(40);
      const th = await p.$(`#pbT th:has([data-pbsort="${k}"])`); assert.notStrictEqual(await th.getAttribute('aria-sort'), 'none', k);
    }
    assert.match(await p.evaluate(() => location.hash), /sort=fav/);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await t('multi-select filters (stat, side), the button shows the choice, the address keeps it, Clear all resets', async () => {
    const p = await open(B, 1440);
    await p.click('[data-pbdd="stat"]'); assert.ok(await p.isVisible('#pbdd-stat'));
    await p.check('#pbdd-stat [data-pbm="stat"][value="pts"]'); await p.waitForTimeout(100);
    await p.check('#pbdd-stat [data-pbm="stat"][value="reb"]'); await p.waitForTimeout(100);
    assert.ok(await p.isVisible('#pbdd-stat'), 'the dropdown stays open while ticking');
    const st = await p.$$eval('#pbB tr.pb-r .pbx-st b', bs => [...new Set(bs.map(b => b.textContent))]);
    assert.deepStrictEqual(st.sort(), ['Points', 'Rebounds']);
    assert.match(await p.textContent('[data-pbdd="stat"] .pbx-ddv'), /^(Points|Rebounds) \+1$/);
    assert.match(decodeURIComponent(await p.evaluate(() => location.hash)), /stat=pts,reb|stat=reb,pts/);
    await p.keyboard.press('Escape'); assert.ok(await p.isHidden('#pbdd-stat'));
    assert.strictEqual(await p.evaluate(() => document.activeElement.dataset.pbdd), 'stat', 'Esc gives the button the focus back');
    await p.click('[data-pbdd="side"]'); await p.check('[data-pbm="side"][value="under"]'); await p.waitForTimeout(100);
    const sides = await p.$$eval('#pbB tr.pb-r .pbx-sd', s => [...new Set(s.map(x => x.textContent))]);
    assert.deepStrictEqual(sides, ['Under']);
    await p.mouse.click(5, 5); assert.ok(await p.isHidden('#pbdd-side'), 'a click outside closes it');
    await p.click('[data-pb="clearall"]'); await p.waitForTimeout(150);
    assert.ok(await p.$$eval('#pbB tr.pb-r', r => r.length) > 10);
    assert.match(await p.textContent('#pbSub'), /^Cleared every filter\.$/, 'said once, in the status line');
    assert.match(await p.textContent('#pbCount'), new RegExp(`^${NBA} NBA lines`));
    assert.strictEqual(await p.$('[data-pb="clearall"]'), null);
    await p.context().close();
  });

  await t('instant search filters as you type; "/" focuses it; a search nobody matches says so with a way back', async () => {
    const p = await open(B, 1440);
    await p.keyboard.press('/'); assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'pbQ');
    await p.keyboard.type('jokic'); await p.waitForTimeout(250);
    assert.ok((await names(p)).every(n => n === 'Nikola Jokic'));
    await p.fill('#pbQ', 'nobody at all'); await p.waitForTimeout(250);
    assert.match(await p.textContent('#pbE'), /0 lines for “nobody at all” in NBA/);
    await p.click('#pbE [data-pb="clearq"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$eval('#pbQ', i => i.value), '');
    await p.click('[data-pbdd="more"]'); await p.check('[data-pbr="min"][value="90"]'); await p.check('[data-pbr="games"][value="20"]'); await p.check('[data-pbsoft]'); await p.waitForTimeout(150);
    if (!(await p.$$('#pbB tr.pb-r')).length) { assert.match(await p.textContent('#pbE'), /No lines match your filters[\s\S]*Clear filters/); await p.click('#pbE [data-pb="clear"]'); await p.waitForTimeout(150); assert.ok((await p.$$('#pbB tr.pb-r')).length > 20) }
    await p.context().close();
  });

  await t('active filters show as chips under the toolbar: each x takes off one, Clear all ends the row', async () => {
    const p = await open(B, 1440);
    assert.strictEqual(await p.$('.pbx-chips'), null, 'no chips with no filters');
    await p.click('[data-pbdd="stat"]'); await p.check('[data-pbm="stat"][value="pts"]'); await p.keyboard.press('Escape');
    await p.click('[data-pbdd="side"]'); await p.check('[data-pbm="side"][value="over"]'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    assert.deepStrictEqual(await p.$$eval('.pbx-chip', b => b.map(x => x.textContent.trim())), ['Points', 'Over']);
    const n = (await names(p)).length;
    await p.click('.pbx-chip[data-pbchip="side|over"]'); await p.waitForTimeout(150);
    assert.deepStrictEqual(await p.$$eval('.pbx-chip', b => b.map(x => x.textContent.trim())), ['Points']);
    assert.ok((await names(p)).length >= n, 'taking off Over shows at least as many lines');
    assert.match(await p.evaluate(() => location.hash), /stat=pts/); assert.doesNotMatch(await p.evaluate(() => location.hash), /side=/);
    assert.ok(await p.$('.pbx-chips [data-pb="clearall"]'), 'Clear all ends the chip row');
    await p.click('.pbx-chips [data-pb="clearall"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$('.pbx-chips'), null);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await t('columns: hide and show, kept after a reload, headers and cells agree', async () => {
    const p = await open(B, 1440);
    await p.click('[data-pbdd="cols"]'); await p.uncheck('[data-pbcol="team"]'); await p.check('[data-pbcol="edge"]'); await p.waitForTimeout(100);
    assert.ok(await p.$eval('[data-pbcol="player"]', i => i.disabled), 'Player cannot be hidden');
    await p.reload(); await p.waitForSelector('#pbB tr.pb-r'); await p.waitForTimeout(300);
    const v = await visCols(p); assert.ok(!v.includes('team') && v.includes('edge'), v.join());
    const cells = await p.$eval('#pbB tr.pb-r', tr => [...tr.children].filter(td => td.getClientRects().length).length); assert.strictEqual(cells, v.length);
    await p.click('[data-pbdd="cols"]'); await p.click('[data-pb="defcols"]'); await p.waitForTimeout(100);
    assert.strictEqual((await visCols(p)).length, 8);
    await p.context().close();
  });

  await t('saved views: name and save, apply in one tap from Views, delete; kept in localStorage', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sport=nba&stat=pts&side=over&sort=l10');
    await p.click('.pbx-acts [data-pb="save"]'); await p.fill('#pbSaveN', 'NBA points overs'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    let views = await p.evaluate(() => JSON.parse(localStorage.getItem('fl.pbViews')));
    assert.strictEqual(views[0].name, 'NBA points overs'); assert.match(views[0].qs, /stat=pts/); assert.match(views[0].qs, /sort=l10/, views[0].qs);
    await p.click('[data-pb="clearall"]'); await p.waitForTimeout(150);
    await p.click('[data-pbdd="views"]'); await p.click('[data-pbview]'); await p.waitForTimeout(150);
    assert.match(await p.evaluate(() => location.hash), /stat=pts/); assert.match(await p.evaluate(() => location.hash), /sort=l10/);
    assert.ok(await p.isHidden('#pbdd-views'), 'a view closes the menu it was opened from');
    await p.click('[data-pbdd="views"]');
    assert.strictEqual(await p.getAttribute('[data-pbview]', 'aria-pressed'), 'true');
    await p.click('[data-pbunview]'); await p.waitForTimeout(100);
    views = await p.evaluate(() => JSON.parse(localStorage.getItem('fl.pbViews'))); assert.strictEqual(views.length, 0);
    if (await p.isHidden('#pbdd-views')) await p.click('[data-pbdd="views"]');
    await p.click('[data-pbpreset="hot"]'); await p.waitForTimeout(150);
    assert.match(await p.evaluate(() => location.hash), /min=70/);
    await p.context().close();
  });

  await t('a row opens the Lab on that player with the statistic, line and side loaded; Back restores filters, sort and scroll', async () => {
    const p = await open(B, 1440, '#/lab/explorer?sport=nba&sort=line&dir=asc');
    await p.$eval('#pbTw', e => { e.scrollTop = 0 });
    const i = await p.$$eval('#pbB tr.pb-r', rs => rs.findIndex(r => /Desmond Bane/.test(r.textContent) && /Rebounds/.test(r.textContent)));
    assert.ok(i >= 0, 'the real Bane line is on the board');
    await p.click(`#pbB tr.pb-r >> nth=${i} >> td.pbx-c-l10`);
    await p.waitForFunction(() => /player=Desmond/.test(document.getElementById('labFrame')?.src || ''), null, { timeout: 8000 });
    const src = decodeURIComponent(await p.$eval('#labFrame', f => f.src)).replace(/\+/g, ' ');
    assert.match(src, /player=Desmond Bane/); assert.match(src, /stat=reb/); assert.match(src, /line=3\.5/); assert.match(src, /side=under/);
    await p.goBack(); await p.waitForSelector('#pbB tr.pb-r', { timeout: 8000 }); await p.waitForTimeout(400);
    assert.match(await p.evaluate(() => location.hash), /sort=line/);
    assert.strictEqual(await p.getAttribute('th[data-col="line"]', 'aria-sort'), 'ascending');
    // scroll down, open a row with Enter, close the workspace by going back: the same scroll
    await p.$eval('#pbTw', e => { e.scrollTop = 600 }); await p.waitForTimeout(250);
    const k = await p.evaluate(() => { const tw = document.getElementById('pbTw').getBoundingClientRect(); return [...document.querySelectorAll('#pbB tr.pb-r')].findIndex(r => r.getBoundingClientRect().top > tw.top + 120) });
    await p.click(`#pbB tr.pb-r >> nth=${k} >> td.pbx-c-l5`);
    await p.waitForFunction(() => !/explorer/.test(location.hash), null, { timeout: 8000 });
    await p.goBack(); await p.waitForSelector('#pbB tr.pb-r', { timeout: 8000 }); await p.waitForTimeout(500);
    const top = await p.$eval('#pbTw', e => e.scrollTop); assert.ok(Math.abs(top - 600) < 60, `scroll back at ${top}`);
    // fix round (item 5, one player page from the board): the name is a real link to that player's Lab research (a
    // #/go/ address, so a new tab opens the same page); a plain click opens the Lab research too
    const hrefs = await p.$$eval('#pbB .pbx-nml', a => a.map(x => x.getAttribute('href')));
    assert.ok(hrefs.length > 0 && hrefs.every(h => /^#\/go\/k=lab&/.test(h)), `name links: ${hrefs.slice(0, 3)}`);
    await p.click('#pbB tr.pb-r .pbx-nml >> nth=0');
    await p.waitForFunction(() => /^#\/(lab|go\/)/.test(location.hash) && !/explorer/.test(location.hash), null, { timeout: 8000 });
    await p.context().close();
  });

  await t('Enter on the table opens the Lab; Space opens the quick view with Why this lean; Esc closes it', async () => {
    const p = await open(B, 1440);
    await p.focus('#pbT'); await p.keyboard.press(' '); await p.waitForSelector('#pbI.is-drawer', { timeout: 3000 });
    assert.ok(await p.$$eval('#pbI .pb-why li', l => l.length) >= 1);
    assert.ok(await p.$('#pbI [data-pb="research"]'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100); assert.strictEqual(await p.$('#pbI.is-drawer'), null);
    await p.focus('#pbT'); await p.keyboard.press('Enter');
    await p.waitForFunction(() => /\/lab\?/.test(document.getElementById('labFrame')?.src || ''), null, { timeout: 8000 });
    await p.context().close();
  });

  await t('the star watches a line, labacts keeps it, and Watch sorts it first', async () => {
    const p = await open(B, 1440);
    const who = await p.$eval('#pbB tr.pb-r >> nth=5', tr => tr.querySelector('.pbx-nm b').textContent).catch(async () => (await names(p))[5]);
    await p.click('#pbB tr.pb-r >> nth=5 >> .pbx-fav'); await p.waitForTimeout(200);
    assert.strictEqual(await p.getAttribute('#pbB tr.pb-r >> nth=5 >> .pbx-fav', 'aria-pressed'), 'true');
    assert.ok(/labWatch/.test(await p.evaluate(() => Object.keys(localStorage).join())));
    assert.match(await p.evaluate(() => location.hash), /explorer/, 'the star does not open the row');
    await p.click('[data-pbsort="fav"]'); await p.waitForTimeout(150); const s0 = await p.getAttribute('th[data-col="fav"]', 'aria-sort'); if (s0 === 'ascending') { await p.click('[data-pbsort="fav"]'); await p.waitForTimeout(150) }
    assert.strictEqual((await names(p))[0], who);
    assert.strictEqual(await p.getAttribute('#pbB tr.pb-r >> nth=0 >> .pbx-fav', 'aria-pressed'), 'true');
    await p.context().close();
  });

  await t('hit-rate colour is restrained: grounds only at 80%+ or 20% and under, plain in the middle', async () => {
    const p = await open(B, 1440);
    const cells = await p.$$eval('#pbB tr.pb-r .pbx-hr', s => s.map(x => [x.className, x.textContent.split(',')[0]]));
    for (const [c, txt] of cells) { const v = txt.endsWith('%') ? +txt.slice(0, -1) : null; if (v == null) { assert.match(c, /is-thin/); continue }
      if (v >= 80) assert.match(c, /is-hi/); else if (v >= 60) assert.match(c, /is-up/); else if (v <= 20) assert.match(c, /is-lo/); else if (v <= 40) assert.match(c, /is-dn/); else assert.match(c, /is-mid/) }
    const mid = await p.$('#pbB .pbx-hr.is-mid'); if (mid) assert.strictEqual(await mid.evaluate(e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)');
    await p.context().close();
  });

  await t('phones (390): sticky header and sticky player column inside the table scroller; filters in a bottom sheet; 44 px targets', async () => {
    const p = await open(B, 390);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no page overflow');
    await p.$eval('#pbTw', e => { e.scrollLeft = 220; e.scrollTop = 300 }); await p.waitForTimeout(200);
    const g = await p.evaluate(() => { const tw = document.getElementById('pbTw').getBoundingClientRect(), th = document.querySelector('#pbT thead th.pbx-c-l10').getBoundingClientRect(), pl = [...document.querySelectorAll('#pbB tr.pb-r td.pbx-c-pl')].map(td => td.getBoundingClientRect()).find(r => r.top > tw.top + 40);
      return { twL: tw.left, twT: tw.top, thT: th.top, plL: pl.left } });
    assert.ok(Math.abs(g.thT - g.twT) <= 2, `header row sticks (${g.thT} vs ${g.twT})`);
    assert.ok(Math.abs(g.plL - g.twL) <= 2, `player column sticks (${g.plL} vs ${g.twL})`);
    const fb = await p.$eval('[data-pb="sheet"]', b => b.getBoundingClientRect().height); assert.ok(fb >= 44);
    await p.click('[data-pb="sheet"]'); await p.waitForSelector('#pbFs:not([hidden])');
    assert.strictEqual(await p.getAttribute('#pbFs', 'role'), 'dialog');
    const oh = await p.$eval('#pbFs .pbx-opt', o => o.getBoundingClientRect().height); assert.ok(oh >= 44, `option ${oh}`);
    await p.check('#pbFs [data-pbm="stat"][value="pts"]'); await p.waitForTimeout(150);
    assert.match(await p.textContent('#pbFs .pbx-fs-f .is-primary'), /^Show \d+ lines?$/);
    await p.click('#pbFs .pbx-fs-f .is-primary'); await p.waitForTimeout(100);
    assert.ok(await p.isHidden('#pbFs'));
    assert.ok((await p.$$eval('#pbB tr.pb-r .pbx-nm-p', s => s.map(x => x.textContent))).every(x => x.startsWith('Points')));
    const star = await p.$eval('#pbB tr.pb-r .pbx-fav', b => b.getBoundingClientRect().height); assert.ok(star >= 44);
    await p.context().close();
  });

  await t('320 px: no page overflow, the search and Filters fit one row', async () => {
    const p = await open(B, 320);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no page overflow');
    const r = await p.evaluate(() => [document.getElementById('pbQ').getBoundingClientRect(), document.querySelector('[data-pb="sheet"]').getBoundingClientRect()].map(b => [Math.round(b.top), Math.round(b.right)]));
    assert.ok(Math.abs(r[0][0] - r[1][0]) <= 4, `one row: ${r}`); assert.ok(r[1][1] <= 320);
    await p.context().close();
  });

  await t('a feed that never answers: skeleton rows, then (after 8 s and one quiet retry) the slow state with Try again', async () => {
    const p = await open(B, 1440, H, { hang: true });
    await p.waitForSelector('#pbB tr.pb-sk', { timeout: 6000 });
    await p.waitForFunction(() => /taking longer than usual/.test(document.getElementById('pbE')?.textContent || ''), null, { timeout: 25000 });
    assert.strictEqual(await p.$$eval('#pbB tr.pb-sk', r => r.length), 0);
    assert.ok(await p.$('#pbE [data-pb="retry"]'));
    await p.context().close();
  });

  await t('a failed feed: one inline line where the table would be, Try again, no raw upstream text', async () => {
    const p = await open(B, 1440, H, { fail: true });
    await p.waitForFunction(() => { const e = document.getElementById('pbE'); return e && !e.hidden && e.textContent.trim() }, null, { timeout: 30000 });
    const txt = await p.textContent('#pbE'); assert.ok(!/upstream timed out|502/.test(txt), txt);
    assert.ok(await p.$('#pbE [data-pb="retry"]'));
    await p.context().close();
  });

  console.log(`\n${pass} passed, ${fail} failed`);
  await B.close(); process.exit(fail ? 1 : 0);
})();
