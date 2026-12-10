// Settings: on wide screens the sections are a list on the left of the open section (icon, name, one line, Arrow
// Up/Down); on phones they stay one row of pills. The About section shows the live version and five link rows.
// Run: node tests/mobile/settings_sections.test.js [--shots after]   (screenshots go to docs/releases/next/)
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`) }) };
const about = p => p.evaluate(() => ({ sel: document.getElementById('stTab-about').getAttribute('aria-selected'), ver: document.querySelector('#stPanel [data-fl-version]')?.textContent.trim(),
  rows: [...document.querySelectorAll('#stPanel .st-lk')].map(b => Math.round(b.getBoundingClientRect().height)), over: document.documentElement.scrollWidth > innerWidth }));
let B;
(async () => {
  B = await boot();
  await t('1440: the sections are a list on the left of the open section, each with an icon and a line; Arrow Down moves on', async () => {
    const p = await B.page(1440, '#/settings'); await p.waitForSelector('#stTab-appearance');
    const r = await p.evaluate(() => { const l = document.querySelector('.st-tabs').getBoundingClientRect(), pn = document.getElementById('stPanel').getBoundingClientRect(), tabs = [...document.querySelectorAll('.st-tabs [role=tab]')];
      return { left: l.right <= pn.left, sameTop: Math.abs(l.top - pn.top) < 4, n: tabs.length, stacked: tabs.every((b, i) => !i || b.getBoundingClientRect().top > tabs[i - 1].getBoundingClientRect().top),
        icons: tabs.every(b => b.querySelector('svg')?.getBoundingClientRect().width > 0), hints: tabs.every(b => b.querySelector('.st-nh')?.getBoundingClientRect().height > 0),
        orient: document.querySelector('.st-tabs').getAttribute('aria-orientation'), over: document.documentElement.scrollWidth > innerWidth } });
    assert.deepStrictEqual(r, { left: true, sameTop: true, n: 7, stacked: true, icons: true, hints: true, orient: 'vertical', over: false });
    await shot(p, 'settings-sections-1440');
    await p.focus('#stTab-appearance'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(300);
    assert.strictEqual(await p.getAttribute('#stTab-alerts', 'aria-selected'), 'true', 'Arrow Down opens the next section');
    await p.click('#stTab-about'); await p.waitForTimeout(900);
    const a = await about(p); assert.strictEqual(a.sel, 'true'); assert.ok(a.ver, 'a version line'); assert.strictEqual(a.rows.length, 5); assert.ok(!a.over);
    await shot(p, 'settings-about-1440'); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('390: the sections stay one row of pills, label only; About opens, its rows are 44 px or more, nothing overflows', async () => {
    const p = await B.page(390, '#/settings'); await p.waitForSelector('#stTab-appearance');
    const r = await p.evaluate(() => { const tabs = [...document.querySelectorAll('.st-tabs [role=tab]')], top = tabs[0].getBoundingClientRect().top;
      return { row: tabs.every(b => Math.abs(b.getBoundingClientRect().top - top) < 2), icons: tabs.some(b => b.querySelector('svg')?.getBoundingClientRect().width > 0), orient: document.querySelector('.st-tabs').getAttribute('aria-orientation'), over: document.documentElement.scrollWidth > innerWidth } });
    assert.deepStrictEqual(r, { row: true, icons: false, orient: 'horizontal', over: false });
    await shot(p, 'settings-sections-390');
    await p.locator('#stTab-about').tap(); await p.waitForTimeout(900);
    const a = await about(p); assert.strictEqual(a.sel, 'true'); assert.ok(a.ver, 'a version line'); assert.strictEqual(a.rows.length, 5); assert.ok(a.rows.every(h => h >= 44), 'rows under 44 px: ' + a.rows); assert.ok(!a.over);
    await shot(p, 'settings-about-390'); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await done(B);
})();
