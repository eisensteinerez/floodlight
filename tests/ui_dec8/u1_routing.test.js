// U1 (Dec 8 review): addresses open what they say, and the "Back to results" pill never follows you around.
// Run: node tests/ui_dec8/u1_routing.test.js [--shots before|after]
// Starts its own server with the stand-in feeds (tests/ui_stub.js); every cold load starts with Basketball remembered
// (fl.sport = basketball) so a remembered sport can't hide the bug. 1280x800 and a real 390x844 phone (isMobile, touch, 2x).
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done } = require('./harness');

const ROOT = path.join(__dirname, '..', '..');
const SHOTS = (process.argv.find(a => a === '--shots') && process.argv[process.argv.indexOf('--shots') + 1]) || '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png') }) };

const read = p => p.evaluate(() => {
  const vis = e => e && e.getClientRects().length && !e.closest('[hidden]');
  const pg = document.querySelector('.flpage:not([hidden])');
  const h = [...(pg || document).querySelectorAll('h1, h2')].find(vis);
  return { hash: location.hash, title: document.title, page: window.flPages?.current?.() || null, hub: document.documentElement.classList.contains('hub-on'),
    sport: window.S?.sport, chip: document.querySelector('#tbSports .tbs.on, #tbSports .tbs[aria-current], #tbSports .tbs[aria-pressed="true"]')?.dataset.k || null, heading: h ? h.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) : '',
    tool: document.querySelector('.lab-tool[aria-selected="true"]')?.dataset.labtool || null, focus: document.activeElement?.id || '',
    wide: document.documentElement.scrollWidth > innerWidth + 1 };
});

(async () => {
  const B = await boot();
  const MATRIX = [
    ['#/soccer', r => r.hash === '#/soccer' && r.sport === 'soccer' && !r.page && !r.hub && r.title === 'Soccer · Floodlight', 'Soccer, not the remembered Basketball'],
    ['#/college-football', r => r.hash === '#/college-football' && r.sport === 'football' && !r.page, 'College football'],
    ['#/lab/props', r => r.page === 'lab' && /^#\/lab\/(props|explorer)\b/.test(r.hash) && r.heading === 'Prop Board', 'the Lab on the Prop Board (it replaced Prop explorer)'],
    ['#/record', r => r.page === 'history' && r.hash === '#/history', 'Pick history at its canonical address'],
    ['#/track-record', r => r.page === 'history' && r.hash === '#/history' && /Track record/.test(r.title), 'Track record at its canonical address'],
    ['#/predictions', r => r.page === 'predictions', 'Predictions'],
    ['#/members', r => r.page === 'members', 'Members'],
    ['#/no-such-page', r => r.page === 'notfound' && r.heading === "We can't find that page" && r.title === 'Page not found · Floodlight' && r.focus === 'nfH', 'a not-found page, focus on its heading'],
  ];
  for (const w of [1280, 390]) {
    for (const [addr, ok, what] of MATRIX) await t(`${w}px cold load ${addr}: ${what}`, async () => {
      const p = await B.page(w, addr, { role: 'admin' }); const r = await read(p);
      if (['#/soccer', '#/track-record', '#/no-such-page'].includes(addr)) await shot(p, `u1-${addr.slice(2)}-${w}`);
      assert.ok(ok(r), JSON.stringify(r)); assert.ok(!r.wide, 'sideways scroll'); assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await t('a #/go/ address from a real search opens the result again when loaded cold', async () => {
    const p = await B.page(1280, '');
    await p.fill('#q', 'Lakers'); await p.waitForSelector('[data-gs]', { timeout: 8000 }); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
    const addr = await p.evaluate(() => location.hash); assert.ok(addr.startsWith('#/go/'), 'search gives a #/go/ address: ' + addr);
    const q = await B.page(1280, addr); await q.waitForTimeout(2500);
    assert.ok((await q.evaluate(() => location.hash)).startsWith('#/go/'), 'the address is kept'); await p.context().close(); await q.context().close();
  });
  await t('Back and Forward: Home → Soccer → Basketball → Back shows Soccer → Back shows Home', async () => {
    const p = await B.page(1280, '', { sport: 'soccer' });
    assert.ok((await read(p)).hub, 'starts on Home');
    await p.click('#tbSports .tbs[data-k="soccer"]'); await p.waitForTimeout(800); await p.click('#tbSports .tbs[data-k="basketball"]'); await p.waitForTimeout(800);
    let r = await read(p); assert.strictEqual(r.hash, '#/basketball'); assert.strictEqual(r.chip, 'basketball');
    await p.goBack(); await p.waitForTimeout(900); r = await read(p); assert.ok(r.hash === '#/soccer' && r.sport === 'soccer' && r.chip === 'soccer' && !r.hub, 'Back: ' + JSON.stringify(r));
    await p.goBack(); await p.waitForTimeout(900); r = await read(p); assert.ok(r.hub && !r.hash, 'Back again is Home: ' + JSON.stringify(r));
    await p.context().close();
  });
  for (const w of [1280, 390]) await t(`${w}px "Back to results" leaves with every route change, and clears the bottom bar`, async () => {
    const p = await B.page(w, '', { role: 'admin' });
    if (w < 900) await p.click('.flb[data-k="search"]').catch(() => {});
    await p.fill('#q', 'LeBron'); await p.waitForSelector('[data-gs]', { timeout: 8000 }); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
    assert.ok(await p.locator('#gsBack').isVisible(), 'the pill shows after a result opens');
    if (w < 900) { const [pill, bar] = await p.evaluate(() => [document.getElementById('gsBack').getBoundingClientRect().bottom, document.getElementById('flBar')?.getBoundingClientRect().top]);
      assert.ok(bar == null || pill <= bar - 8, `the pill (bottom ${pill}) sits above the bottom bar (top ${bar})`) }
    const gone = async step => assert.strictEqual(await p.locator('#gsBack').count(), 0, `the pill is still there after ${step}`);
    await p.evaluate(() => window.flPages.show('predictions')); await p.waitForTimeout(500); await gone('opening Predictions');
    await p.evaluate(() => { location.hash = '#/members' }); await p.waitForTimeout(800); await gone('typing #/members');
    await shot(p, `u1-pill-members-${w}`);
    await p.focus(w < 900 ? '#flBar .flb[data-k="props"]' : '#tbNav .tbn[data-k="lab"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(800); await gone('opening the Lab from the keyboard');
    await p.goBack(); await p.waitForTimeout(800); await gone('pressing Back');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await done(B);
})();
