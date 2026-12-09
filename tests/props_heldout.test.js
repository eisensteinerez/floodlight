// Props backtest (tools/props_heldout.mjs): the reference line, no look-ahead, pushes skipped, and the shipped maps
// are the ones the held-out check kept. Run: node tests/props_heldout.test.js
const assert = require('assert'), path = require('path'), fs = require('fs');
(async () => {
  const M = await import(path.join(__dirname, '..', 'tools', 'props_heldout.mjs'));
  let pass = 0; const t = (name, fn) => { fn(); pass++; console.log('ok', name) };
  t('reference line: median of the last 10, half below plus a half', () => {
    assert.strictEqual(M.refLine([7, 7, 7, 8, 6, 7, 9, 5, 7, 7]), 7.5);
    assert.strictEqual(M.refLine([6, 7, 6, 7, 6, 7, 6, 7, 6, 7]), 6.5);
    assert.strictEqual(M.refLine([0, 0, 0, 0, 0, 1, 1, 1, 1, 1]), 0.5);
  });
  const day = i => `2025-0${1 + Math.floor(i / 28)}-${String(1 + i % 28).padStart(2, '0')}`;
  const logs = pts => ({ players: { a: { games: pts.map((v, i) => ({ date: day(i), home: i % 2 === 0, min: 30, opp: 'X', oppAbbr: 'X', starter: true, stats: { pts: v } })) } } });
  t('the first 10 games only build history; each later game is judged on earlier ones', () => {
    const R = M.rowsFor(logs([20, 22, 18, 25, 21, 19, 23, 20, 24, 22, 40, 10, 21]), M.SETS['prop:nba:pts']);
    assert.ok(R.length >= 1 && R.every(r => r.date >= day(10)));
    const first = R.find(r => r.date === day(10)); assert.strictEqual(first.line, 21.5);
    // changing a later game does not change an earlier row
    const R2 = M.rowsFor(logs([20, 22, 18, 25, 21, 19, 23, 20, 24, 22, 40, 10, 99]), M.SETS['prop:nba:pts']);
    assert.deepStrictEqual(R2.find(r => r.date === day(10)), first);
    for (const r of R) { assert.ok(r.p > .5 && r.p < 1); assert.ok(r.y === 0 || r.y === 1); assert.match(r.side, /^(over|under)$/) }
  });
  t('a result on the line is a push and is skipped', () => {
    const R = M.rowsFor(logs([7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7.5]), M.SETS['prop:nba:pts']);
    assert.strictEqual(R.length, 0);
  });
  t('shipped prop maps: only the sets whose held-out log loss and Brier both improved', () => {
    const G = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'model', 'params', 'calibration.json'), 'utf8')).groups;
    const props = Object.keys(G).filter(k => k.startsWith('prop:')).sort();
    assert.deepStrictEqual(props, ['prop:mlb:pk', 'prop:nba:3pm', 'prop:nba:ast', 'prop:nba:blk', 'prop:nba:reb', 'prop:nba:stl',
      'prop:nhl:ast', 'prop:nhl:goals', 'prop:nhl:pts', 'prop:nhl:sog', 'prop:soccer:shots', 'prop:soccer:sot']);
    for (const k of props) { const h = G[k].heldOut; assert.ok(h, k);
      assert.ok(h.after.logLoss < h.before.logLoss && h.after.brier < h.before.brier && h.after.ece <= h.before.ece, k) }
    assert.ok(!G['prop:nba:pts'], 'NBA points: no map beat the raw chances');
  });
  console.log(`\n${pass} passed, 0 failed`);
})().catch(e => { console.error(e); process.exit(1) });
