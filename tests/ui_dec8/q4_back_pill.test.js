// Live review 12:50 ET, item 4 (Dec 8): the "Back to results for …" pill stayed on screen. Now it goes after 8 seconds
// (paused while the pointer or the keyboard is on it), as soon as the reader clicks anywhere else or the route changes,
// and its × or Esc dismisses it; both of its buttons are 44 px tall. Run: node tests/ui_dec8/q4_back_pill.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
async function opened(B, w) {
  const p = await B.page(w, '', { role: 'admin' });
  if (w < 900) await p.click('.flb[data-k="search"]').catch(() => {});
  await p.fill('#q', 'LeBron'); await p.waitForSelector('[data-gs]', { timeout: 8000 }); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
  assert.ok(await p.locator('#gsBack').isVisible(), 'the pill shows after a result opens');
  return p;
}
const count = p => p.locator('#gsBack').count();

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`${w} the pill leaves by itself after 8 seconds, and its buttons are 44 px`, async () => {
      const p = await opened(B, w);
      const h = await p.evaluate(() => [...document.querySelectorAll('#gsBack button')].map(b => Math.round(b.getBoundingClientRect().height)));
      assert.ok(h.length === 2 && h.every(x => x >= 44), 'button heights ' + h);
      await p.waitForTimeout(5500); assert.strictEqual(await count(p), 1, 'still there at about 6.5 s');
      await p.waitForTimeout(2500); assert.strictEqual(await count(p), 0, 'gone after 8 s');
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w} a click anywhere else retires the pill; × and Esc dismiss it`, async () => {
      let p = await opened(B, w);
      await p.mouse.click(w < 900 ? 20 : 640, w < 900 ? 300 : 420); await p.waitForTimeout(300);
      assert.strictEqual(await count(p), 0, 'still there after a click elsewhere'); await p.context().close();
      p = await opened(B, w); await p.click('#gsBack .gs-back-x'); await p.waitForTimeout(200);
      assert.strictEqual(await count(p), 0, 'still there after ×'); await p.context().close();
      p = await opened(B, w); await p.focus('#gsBack .gs-back-go'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      assert.strictEqual(await count(p), 0, 'still there after Esc');
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
    await t(`${w} the pill stays while the pointer is on it, then leaves`, async () => {
      const p = await opened(B, w);
      await p.hover('#gsBack .gs-back-go'); await p.waitForTimeout(9000);
      assert.strictEqual(await count(p), 1, 'gone while hovered');
      await p.mouse.move(5, 5); await p.waitForTimeout(8500);
      assert.strictEqual(await count(p), 0, 'still there 8 s after the pointer left');
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
