// Live review 2:25 ET, item 4: Home's "Top plays today" (with "Track record" beside it) showed grey skeletons for over
// 13 s while its sources were slow. It must end within about 8 s: data, or a designed state that says what's late.
// node tests/ui_dec8/r4_top_plays_8s.test.js
const assert = require('assert'), { boot, t, done } = require('./harness');
const HANG = /\/api\/(record|props\/record|grading\/status|kalshi|poly|markets|edge|board|props)(\/|\?|$)|kalshi\.com|polymarket\.com/;
(async () => {
  const B = await boot();
  for (const w of [1280, 390]) await t(`${w}px: with prices and the record not answering, Top plays and Track record leave their skeletons by 8.5 s`, async () => {
    const p = await B.page(w, '', { before: ctx => ctx.route(HANG, () => { /* never answers */ }) });
    await p.evaluate(() => window.flHub?.show?.());
    const t0 = Date.now();
    await p.waitForSelector('.hm-today', { timeout: 8000 });
    // Top plays is .hm-today; Track record moved to Home's rail in the Dec 12 redesign (.hm-rec, outside .hm-today)
    const look = sel => p.evaluate(sel => { const s = document.querySelector(sel); if (!s) return { missing: true, skel: 0, busy: false, text: '' }; return { skel: [...s.querySelectorAll('.skl,.hm-skl,.fl-skel')].filter(e => e.getClientRects().length).length, busy: s.matches('[aria-busy="true"]') || !!s.querySelector('[aria-busy="true"]'), text: s.innerText.replace(/\s+/g, ' ').slice(0, 900) } }, sel);
    await p.waitForSelector('.hm-rec', { state: 'attached', timeout: 8000 });
    const early = await look('.hm-today'), earlyRec = await look('.hm-rec');
    await p.waitForTimeout(Math.max(0, 8500 - (Date.now() - t0)));
    for (const [what, sel] of [['Top plays', '.hm-today'], ['Track record', '.hm-rec']]) {
      const late = await look(sel);
      assert.ok(!late.missing, `${what} is gone`);
      assert.strictEqual(late.skel, 0, `${what}: still ${late.skel} skeleton bars after 8.5 s: ${late.text}`);
      assert.ok(!late.busy, `${what}: still marked busy after 8.5 s`);
    }
    // the record never answered: it says so with Try again; Top plays shows a designed state, never a blank
    const rec = await look('.hm-rec'), top = await look('.hm-today');
    assert.ok(/Try again/.test(rec.text), `Track record: no way to try again: ${rec.text}`);
    const plays = await p.$$eval('.hm-today .hm-pl li', l => l.length);
    assert.ok(/Top plays/.test(top.text) && (plays > 0 || /Try again|No top plays|taking longer|didn/.test(top.text)), `Top plays: ${top.text}`);
    assert.ok(early.skel > 0 || /No top plays|didn|taking longer/.test(early.text), 'Top plays: nothing at all at first');
    assert.ok(earlyRec.skel > 0 || earlyRec.busy || /didn|taking longer|Try again/.test(earlyRec.text), `Track record: nothing at all at first: ${earlyRec.text}`);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  done(B);
})();
