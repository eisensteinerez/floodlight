// Prompt 6: the backtest harness and its regression gate. Runs tools/backtest.mjs on the stored reference data
// (model/backtest.config.json) and fails when a run's log loss is worse than the stored reference by more than the
// configured tolerance. Also checks every report carries the model's scores and the three baselines.
// Run: node tests/backtest_gate.test.js [--update]   (--update rewrites the reference; only for an intended change)
const path = require('path'), fs = require('fs'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'model', 'backtest.config.json'), 'utf8'));
const REF = path.join(ROOT, CFG.reference), UPDATE = process.argv.includes('--update');
let n = 0, failed = 0;
const t = async (name, fn) => { try { await fn(); n++; console.log('ok', name) } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.message).split('\n').slice(0, 6).join('\n   ')) } };
(async () => {
  const BT = await import(path.join(ROOT, 'tools', 'backtest.mjs'));
  const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const got = {};
  for (const [name, r] of Object.entries(CFG.runs)) {
    const out = r.kind === 'props' ? BT.propsRun({ props: read(r.props), logs: read(r.logs), sport: r.sport, market: r.market }) : BT.gamesRun({ games: read(r.games), sport: r.sport });
    got[name] = { model: out.meta.model, n: out.model.n, logLoss: out.model.logLoss, brier: out.model.brier, out };
  }
  if (UPDATE) {
    fs.mkdirSync(path.dirname(REF), { recursive: true });
    fs.writeFileSync(REF, JSON.stringify(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, { model: v.model, n: v.n, logLoss: +v.logLoss.toFixed(6), brier: +v.brier.toFixed(6) }])), null, 1) + '\n');
    console.log('reference updated:', path.relative(ROOT, REF));
  }
  const ref = JSON.parse(fs.readFileSync(REF, 'utf8'));
  for (const [name, g] of Object.entries(got)) {
    await t(`${name}: log loss no worse than the reference (+${CFG.tolerance.logLoss})`, () => {
      const r = ref[name]; assert.ok(r, 'no reference for ' + name);
      assert.ok(g.logLoss <= r.logLoss + CFG.tolerance.logLoss, `log loss ${g.logLoss.toFixed(4)} against the reference ${r.logLoss.toFixed(4)} (model ${g.model}, reference ${r.model})`);
      assert.strictEqual(g.n, r.n, 'the same picks were scored');
    });
    await t(`${name}: the report has the scores, calibration and three baselines`, () => {
      const o = g.out; for (const k of ['brier', 'logLoss', 'accuracy']) assert.ok(typeof o.model[k] === 'number', k);
      assert.strictEqual(o.calibration.length, 10);
      assert.strictEqual(o.calibration.reduce((a, c) => a + c.n, 0), o.model.n);
      for (const k of ['market', 'league', 'favourite']) assert.ok(typeof o.baselines[k].logLoss === 'number', k);
      assert.ok(typeof o.money.all.roi === 'number' && typeof o.clv.mean === 'number');
      assert.match(BT.markdown(o, 'x'), /Synthetic data|League average/);
    });
  }
  await t('the gate catches a worse model', () => {
    const r = ref['nba-points-props'], worse = got['nba-points-props'].out.model.logLoss + 2 * CFG.tolerance.logLoss;
    assert.ok(!(worse <= r.logLoss + CFG.tolerance.logLoss));
  });
  await t('walk-forward: a prop never sees its own game or later ones', () => {
    // the props replay keeps only games dated before the pick's day; a log with the result planted on the day must not move the chance
    const props = read(CFG.runs['nba-points-props'].props), logs = read(CFG.runs['nba-points-props'].logs);
    const e = props.entries.find(x => x.result === 'won' || x.result === 'lost'), name = e.player.toLowerCase(), day = new Date(e.start * 1000).toISOString().slice(0, 10);
    const one = { entries: [e] }, a = BT.propsRun({ props: one, logs, sport: 'nba', market: 'points' }).model.said;
    const planted = JSON.parse(JSON.stringify(logs)); planted.players[name].games.push({ date: day, home: true, min: 40, opp: 'X', oppAbbr: 'X', stats: { pts: 99 } }, { date: '2099-01-01', home: true, min: 40, opp: 'X', oppAbbr: 'X', stats: { pts: 99 } });
    planted.players[name].games = planted.players[name].games.map(g => g.date === day ? { ...g, stats: { pts: 99 } } : g);
    assert.strictEqual(BT.propsRun({ props: one, logs: planted, sport: 'nba', market: 'points' }).model.said, a);
  });
  console.log(`\n${n} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})();
