// Live review 2:25 ET, item 4: Home's "Top plays today" (with "Our record" beside it) showed grey skeletons for over
// 13 s while its sources were slow. It must end within about 8 s: data, or a designed state that says what's late.
// node tests/ui_dec8/r4_top_plays_8s.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
const HANG = /\/api\/(record|props\/record|grading\/status|kalshi|poly|markets|edge|board|props)(\/|\?|$)|kalshi\.com|polymarket\.com/;
(async () => {
  const B = await boot();
  for (const w of [1280, 390]) await t(`${w}px: with prices and the record not answering, Top plays and Our record leave their skeletons by 8.5 s`, async () => {
    const p = await B.page(w, '', { before: ctx => ctx.route(HANG, () => { /* never answers */ }) });
    await p.evaluate(() => window.flHub?.show?.());
    const t0 = Date.now();
    await p.waitForSelector('.hm-today', { timeout: 8000 });
    const look = () => p.evaluate(() => { const s = document.querySelector('.hm-today'); return { skel: [...s.querySelectorAll('.skl,.hm-skl')].filter(e => e.getClientRects().length).length, busy: !!s.querySelector('[aria-busy="true"]'), text: s.innerText.replace(/\s+/g, ' ').slice(0, 900) } });
    const early = await look();
    await p.waitForTimeout(Math.max(0, 8500 - (Date.now() - t0)));
    const late = await look();
    assert.strictEqual(late.skel, 0, `still ${late.skel} skeleton bars after 8.5 s: ${late.text}`);
    assert.ok(!late.busy, 'still marked busy after 8.5 s');
    assert.ok(/Try again/.test(late.text), `no way to try again: ${late.text}`);
    assert.ok(early.skel > 0 || /No top plays|didn|taking longer/.test(early.text), 'nothing at all at first');
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  done(B);
})();
