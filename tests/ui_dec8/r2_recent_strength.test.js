// Item 2: a soccer match with no usable league table (Atlético Madrid v Tenerife in the Copa del Rey, whose table
// fails to load) predicts from each side's own recent results with game models v2 on, labelled "Lower confidence";
// with v2 off, or with too few results, it still says not enough data. Nothing is invented.
// Run: node tests/ui_dec8/r2_recent_strength.test.js [--shots]   (screenshots go to docs/releases/next/)
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots'), DIR = path.join(ROOT, 'docs', 'releases', 'next');
const NOW = Date.UTC(2026, 11, 8, 19, 41);

// the scenario, run inside the page: a failed cup table and two teams' schedules (ESPN shape)
const RUN = ({ flag, recent, render }) => {
  if (flag) localStorage.setItem('fl.flag.modelV2', '1'); else localStorage.removeItem('fl.flag.modelV2');
  const slug = 'esp.copa_del_rey';
  const ev = (id, day, me, op, mine, lg) => ({ id: 'r2' + mine + id, date: `2026-11-${String(day).padStart(2, '0')}T20:00Z`, league: { slug: lg },
    competitions: [{ status: { type: { completed: true } }, competitors: [{ id: mine, team: { id: mine }, homeAway: 'home', score: { value: me, displayValue: String(me) } }, { id: 'op' + id, team: { id: 'op' + id }, homeAway: 'away', score: { value: op, displayValue: String(op) } }] }] });
  const atl = [[2, 0], [1, 1], [3, 1], [2, 1], [0, 1], [2, 0], [1, 0], [4, 2], [1, 1], [2, 0], [3, 3]].map(([a, b], i) => ev(i, 28 - i * 2, a, b, '1068', 'esp.1'));
  const ten = [[1, 0], [0, 0], [2, 1], [1, 2], [1, 1], [0, 1], [2, 0], [1, 1], [3, 1], [0, 2]].map(([a, b], i) => ev(i, 29 - i * 2, a, b, '3802', 'esp.3'));
  window.recentFor = id => recent === 'loading' ? { loading: true } : recent === 'failed' ? { failed: Date.now() } : { events: (id === '1068' ? atl : ten).slice(0, recent === 'few' ? 4 : 99) };
  S.standCache[slug] = {}; S.standFail[slug] = Date.now();
  const e = { id: 'r2atl', slug, src: 'espn', state: 'pre', date: '2026-12-09T20:00Z', home: { id: '1068', name: 'Atlético Madrid', full: 'Atlético Madrid', abbr: 'ATM', form: 'WDWWL' },
    away: { id: '3802', name: 'Tenerife', full: 'CD Tenerife', abbr: 'TEN', form: 'WDWLD' }, hc: '#cb3524', ac: '#1d4f91', news: null, fm: null, league: { name: 'Copa del Rey' } };
  S.odds.delete(e.id);
  const P = predict(e);
  const out = { ready: P.ready, reason: P.reason, low: P.lowConf, cross: P.strength?.cross, gpH: P.H?.gp, gfH: P.H?.gf, gaH: P.H?.ga, gpA: P.A?.gp, pick: P.pick, mu: P.mu, fh: P.fh };
  if (P.ready) out.why = reasons(e, P).slice(0, 2);
  if (render && P.ready) {
    const host = document.getElementById('r2host') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'r2host', style: 'max-width:760px;margin:16px auto;padding:0 12px' }));
    host.innerHTML = flPred({ key: 'r2', home: { name: e.home.name, short: 'ATM', col: e.hc }, away: { name: e.away.name, short: 'TEN', col: e.ac }, probs: P.final, pick: P.pick, pickLabel: pickLabel(e, P.pick),
      line: 'Atlético Madrid are favourites.', conf: P.conf, tag: lowTag(P), split: P.split, splitKey: 'soccer', score: P.score, factors: keyFactors(e, P) });
    out.tag = host.querySelector('.fc-tag.low')?.textContent; out.cards = [...host.querySelectorAll('.pr-card, [class*="factor"]')].length;
    out.text = host.textContent;
  }
  return out;
};

(async () => {
  const B = await boot();
  await t('v2 off: a failed table still says not enough data', async () => {
    const p = await B.page(1280, '#/', { clock: NOW, sport: 'soccer' });
    const r = await p.evaluate(RUN, { flag: false, recent: 'ok' });
    assert.deepStrictEqual([r.ready, r.reason, r.low], [false, 'standings-failed', false]);
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  await t('v2 on: loading, failed and too few recent results never guess', async () => {
    const p = await B.page(1280, '#/', { clock: NOW, sport: 'soccer' });
    assert.strictEqual((await p.evaluate(RUN, { flag: true, recent: 'loading' })).reason, 'loading');
    assert.strictEqual((await p.evaluate(RUN, { flag: true, recent: 'failed' })).reason, 'standings-failed');
    assert.strictEqual((await p.evaluate(RUN, { flag: true, recent: 'few' })).reason, 'standings-failed');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });
  for (const w of [1280, 390]) {
    await t(`v2 on: Atlético v Tenerife predicts from the last 10 results, labelled lower confidence (${w})`, async () => {
      const p = await B.page(w, '#/', { clock: NOW, sport: 'soccer' });
      await p.emulateMedia({ reducedMotion: 'reduce' });
      const r = await p.evaluate(RUN, { flag: true, recent: 'ok', render: true });
      assert.deepStrictEqual([r.ready, r.reason, r.low, r.cross, r.gpH, r.gfH, r.gaH, r.gpA], [true, null, true, true, 10, 18, 7, 10]);
      assert.strictEqual(r.fh, null, 'form is already inside the recent results, so it is not counted twice');
      assert.ok(Math.abs(r.mu - (18 + 11) / 20) < 1e-9, 'the goal rate comes from the two sides\' own games');
      assert.strictEqual(r.pick, 'home');
      assert.match(r.why[0], /^Lower confidence\. The league table didn’t load, so the model rates each side on its own recent results/);
      assert.match(r.why[0], /different leagues.*aren’t adjusted for the level of opposition/);
      assert.match(r.why[1], /Last 10: Atlético Madrid 7-2-1, 18 scored and 7 conceded\. Last 10: Tenerife 4-3-3, 11 scored and 9 conceded\./);
      assert.strictEqual(r.tag, 'Lower confidence');
      assert.match(r.text, /Recent results/); assert.doesNotMatch(r.text, /League standing|in the table/);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
      if (SHOTS) { fs.mkdirSync(DIR, { recursive: true }); const el = p.locator('#r2host'); await p.setViewportSize({ width: w, height: 2400 }); await p.waitForTimeout(300); await el.screenshot({ path: path.join(DIR, `r2-lower-confidence-${w}-after.png`) }) }
      assert.deepStrictEqual(p.errors, []); await p.context().close();
    });
  }
  await done(B);
})();
