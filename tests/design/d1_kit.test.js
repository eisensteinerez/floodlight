// Design system v2 (the kit): the styleguide shows every component for admins, the hit rates in the kit are the Lab's
// own count, the game-log chart reads with the keyboard and has a table, the line slider moves both, the hit and
// miss inks pass 4.5:1 in all six themes, and nothing overflows a phone.
// Run: node tests/design/d1_kit.test.js
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const THEMES = ['night-match', 'team-colors', 'members-club', 'aurora-glass', 'chrono', 'stadium-gold'];
const lum = c => { const m = c.match(/[\d.]+/g).map(Number).slice(0, 3).map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * m[0] + .7152 * m[1] + .0722 * m[2] };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) };
const open = (B, w, o = {}) => B.page(w, '#/styleguide', { role: o.role ?? 'admin', before: async ctx => ctx.addInitScript(t => localStorage.setItem('floodlight-theme', t), o.theme || 'night-match') });

(async () => {
  const B = await boot();
  await t('admins see every section of the styleguide; others are told it is for admins', async () => {
    const p = await open(B, 1280); await p.waitForSelector('#sgRoot', { timeout: 8000 });
    const ids = await p.$$eval('.sg-sec h2', hs => hs.map(h => h.id));
    for (const s of ['tokens', 'type', 'cards', 'chips', 'hit', 'bars', 'chart', 'table', 'skel', 'states']) assert.ok(ids.includes('sg-' + s), 'missing ' + s);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
    const q = await open(B, 1280, { role: 'member' }); await q.waitForFunction(() => /This page is for admins/.test(document.getElementById('pg-styleguide')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
    assert.match(await q.textContent('#pg-styleguide'), /This page is for admins/); assert.strictEqual(await q.$('#sgRoot'), null);
    await q.context().close();
  });
  await t('the kit counts hit rates the way the Lab does (flLabCore.splits), pushes out of the rate', async () => {
    const p = await open(B, 1280); await p.waitForSelector('#sgRoot');
    const r = await p.evaluate(() => { const g = [25, 20, 24.5, 30, 10, 26, 27, 28, 21, 22].map(v => ({ v })); const ws = flKit.windows(g, { line: 24.5, side: 'over' }); const s = flLabCore.splits(g, { line: 24.5, side: 'over' });
      return { kit: ws.map(w => [w.key, w.hit, w.dec]), lab: s.windows.map(w => [w.key, w.hit, w.n - w.push]) } });
    for (const [k, h, d] of r.lab) { const m = r.kit.find(x => x[0] === k); assert.deepStrictEqual(m, [k, h, d]) }
    assert.deepStrictEqual(r.kit.find(x => x[0] === 'l5'), ['l5', 2, 4]);   // 25 and 30 over, 24.5 a push, 20 and 10 under
    await p.context().close();
  });
  await t('the game-log chart: a text alternative, a table, arrow keys read each game; the slider moves bars and hit rates', async () => {
    const p = await open(B, 1280); await p.waitForSelector('#sgLab .kit-gl-svg');
    const lab = await p.getAttribute('#sgLab .kit-gl-svg', 'aria-label'); assert.match(lab, /Points, last \d+ games, against a line of 24.5: over in \d+ of \d+/);
    assert.strictEqual(await p.$$eval('#sgLab .kit-gl-tbl tbody tr', r => r.length), 10, 'the table lists the games the chart shows (L10)');
    await p.focus('#sgLab .kit-gl-svg'); await p.keyboard.press('End');
    assert.match(await p.textContent('#sgLab .kit-gl-tip'), /^\d+\/\d+ · (vs |@)[A-Z]{3}28 points · \d+ min(Over|Under) 24\.5$/, 'date and opponent, the value, minutes, the result');
    const before = await p.textContent('#sgLab .kit-strip li:nth-child(2) .kit-st-v');
    await p.fill('#sgLab input[type=range]', '30'); await p.dispatchEvent('#sgLab input[type=range]', 'input'); await p.waitForTimeout(200);
    const after = await p.textContent('#sgLab .kit-strip li:nth-child(2) .kit-st-v');
    assert.notStrictEqual(before, after); assert.strictEqual(await p.textContent('#sgLab output'), '30');
    assert.match(await p.textContent('#sgLab [data-kl="note"]'), /Showing 30 instead of the posted 24.5/);
    await p.click('#sgLab [data-kl="reset"]'); await p.waitForTimeout(200); assert.strictEqual(await p.textContent('#sgLab output'), '24.5');
    await p.context().close();
  });
  await t('hit and miss text passes 4.5:1 on the card surface in all six themes', async () => {
    for (const th of THEMES) {
      const p = await open(B, 1280, { theme: th }); await p.waitForSelector('#sgRoot');
      const r = await p.evaluate(() => { const c = document.querySelector('.sg .kit-card'), bg = getComputedStyle(c).backgroundColor;
        const ink = cls => { const s = document.createElement('span'); s.style.color = `var(${cls})`; c.appendChild(s); const v = getComputedStyle(s).color; s.remove(); return v };
        return { bg, hit: ink('--k-hit-ink'), miss: ink('--k-miss-ink'), ink3: ink('--k-ink-3') } });
      if (/rgba\([^)]*,\s*0(\.\d+)?\)$/.test(r.bg)) r.bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);   // a see-through card: the page behind it
      for (const k of ['hit', 'miss']) assert.ok(ratio(r[k], r.bg) >= 4.5, `${th} ${k} ${r[k]} on ${r.bg}: ${ratio(r[k], r.bg).toFixed(2)}`);
      await p.context().close();
    }
  });
  await t('390 px: no horizontal overflow, the strip keeps five windows in one row, chips are 44 px to touch', async () => {
    const p = await open(B, 390); await p.waitForSelector('#sgLab .kit-strip');
    const r = await p.evaluate(() => { const li = [...document.querySelectorAll('#sgLab .kit-strip li')].map(l => l.getBoundingClientRect().top);
      const c = document.querySelector('.sg .kit-chip'), a = getComputedStyle(c, '::after'), h = c.getBoundingClientRect().height + parseFloat(a.top === 'auto' ? 0 : -parseFloat(a.top)) * 2;
      return { ov: document.documentElement.scrollWidth <= innerWidth, rows: new Set(li.map(Math.round)).size, h } });
    assert.ok(r.ov, 'overflow'); assert.strictEqual(r.rows, 1); assert.ok(r.h >= 44, 'chip target ' + r.h);
    await p.context().close();
  });
  await done(B);
})();
