// The calibration layer (model/calibrate.js) and its fitting tool. Run: node tests/calibration.test.js
const path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const CAL = require(path.join(ROOT, 'model', 'calibrate.js'));
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('ok', name) } catch (e) { fail++; console.log('FAIL', name, '\n  ', e.message) } };

// over-confident picks: the truth is q, the stated chance stretches it (logit x 1.6)
function sample(n, seed = 3, stretch = 1.6) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [];
  for (let i = 0; i < n; i++) { const q = .5 + rnd() * .3; out.push({ t: i, p: CAL.sig(stretch * CAL.logit(q)), y: rnd() < q ? 1 : 0, ev: 5 + (i % 20) }) }
  return out;
}

(async () => {
  await t('an empty parameter file changes nothing', () => {
    for (const p of [.3, .5, .61, .9]) { const r = CAL.apply({ groups: {} }, 'game:nfl', p); assert.strictEqual(r.p, p); assert.strictEqual(r.method, null) }
    assert.strictEqual(CAL.apply(null, 'prop:nba:pts', .7).p, .7);
    const shipped = require(path.join(ROOT, 'model', 'params', 'calibration.json'));
    // a shipped map must carry the held-out check that justified it: lower log loss AND Brier, no worse calibration error
    for (const [k, g] of Object.entries(shipped.groups)) { const h = g.heldOut; assert.ok(h && h.before && h.after, `${k} carries its held-out check`);
      assert.ok(h.after.logLoss < h.before.logLoss && h.after.brier < h.before.brier && h.after.ece <= h.before.ece, k) }
  });
  await t('every map is monotone (the order of picks never changes)', () => {
    const maps = [{ method: 'temperature', T: .7 }, { method: 'platt', a: .8, b: -.1 }, { method: 'shrink', r: .6, w: .5 }, { method: 'shrink', r: .6, k: 10, w: .5 },
      { method: 'isotonic', x: [.5, .6, .7, .8], y: [.5, .55, .6, .7] }];
    for (const g of maps) { let prev = -1; for (let p = .5; p <= .97; p += .01) { const q = CAL.map(g, p, 12); assert.ok(q >= prev - 1e-12, `${g.method} at ${p.toFixed(2)}`); prev = q } }
  });
  await t('fit: over-confident picks get a map that wins on held-out log loss and Brier', () => {
    const F = CAL.fit(sample(1200));
    assert.ok(F.chosen, F.reason);
    const none = F.methods.find(m => m.method === 'none').test, best = F.methods.find(m => m.method === F.chosen).test;
    assert.ok(best.logLoss < none.logLoss && best.brier <= none.brier && best.ece <= none.ece);
    assert.ok(F.params.heldOut.n === F.test && F.params.n === 1200);
    // the fitted map pulls a stated 80% down toward what such picks win
    const q = CAL.map(F.params, .8, 12); assert.ok(q < .8, `80% maps to ${q}`);
  });
  await t('fit: well-calibrated picks keep their chances (no method is kept)', () => {
    const F = CAL.fit(sample(1200, 11, 1));
    assert.strictEqual(F.chosen, null, `kept ${F.chosen}`);
  });
  await t('fit: too few picks, nothing is fitted; isotonic needs 200 training picks', () => {
    assert.strictEqual(CAL.fit(sample(50)).chosen, null);
    const F = CAL.fit(sample(200));
    assert.ok(F.methods.find(m => m.method === 'isotonic').skipped);
  });
  await t('apply uses the most specific fitted group', () => {
    const P = { groups: { prop: { method: 'shrink', r: .55, w: .5 }, 'prop:nba:pts': { method: 'temperature', T: .5 } } };
    assert.strictEqual(CAL.apply(P, 'prop:nba:pts', .7).key, 'prop:nba:pts');
    assert.strictEqual(CAL.apply(P, 'prop:nba:reb', .7).key, 'prop');
    assert.strictEqual(CAL.apply(P, 'game:nfl', .7).key, null);
    assert.deepStrictEqual(CAL.chain('prop:nba:pts'), ['prop:nba:pts', 'prop:nba', 'prop', 'all']);
  });
  await t('shrink with evidence pulls thin readings further toward the base rate', () => {
    const g = { method: 'shrink', r: .6, k: 10, w: .5 };
    assert.ok(Math.abs(CAL.map(g, .8, 3) - .6) < Math.abs(CAL.map(g, .8, 40) - .6));
  });
  await t('pickSide keeps a 50%+ pick at 50% or more', () => {
    const P = { groups: { all: { method: 'shrink', r: .4, w: 0 } } };
    assert.strictEqual(CAL.pickSide(P, 'game:nfl', .55).p, .5);
  });
  await t('the fitting tool: the synthetic ledger fits, writes a report, and real-data params keep only winners', async () => {
    const T = await import(path.join(ROOT, 'tools', 'fit_calibration.mjs'));
    const d = T.synthetic(700), S = T.samples(d), o = T.run(S), P = T.params(o, { source: 'test' });
    assert.strictEqual(S.length, 700);
    for (const g of o.groups) if (!g.chosen) assert.ok(!P.groups[g.key]);
    for (const [k, g] of Object.entries(P.groups)) assert.ok(g.heldOut.after.logLoss < g.heldOut.before.logLoss, k);
    const md = T.markdown(o, { synthetic: true, source: 'test', name: 'x' });
    assert.ok(/SYNTHETIC/.test(md) && /Held out/.test(md));
    assert.ok(/<svg/.test(T.svg(o.groups.find(g => g.reliability).reliability, 'x')));
    // raw_prob (before calibration) is what a refit reads
    const R = T.samples({ record: [{ result: 'won', ko: 1, top: .7, sport: 'football', lg: 'nfl', modelInfo: { raw_prob: .8, blended_prob: .7 } }] });
    assert.strictEqual(R[0].p, .8);
  });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
