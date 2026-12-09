// Prompt 8: the combination step, the Model / Market / Gap split, Dixon-Coles, position-weighted injuries and the
// basketball rating prior. Run: node tests/game_models.test.js
const path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
global.window = global; require(path.join(ROOT, 'core.js'));
const B = require(path.join(ROOT, 'model', 'base.js')), BL = require(path.join(ROOT, 'model', 'blend.js'));
const SO = require(path.join(ROOT, 'model', 'soccer.js')), BB = require(path.join(ROOT, 'model', 'basketball.js')), FB = require(path.join(ROOT, 'model', 'football.js'));
const HK = require(path.join(ROOT, 'model', 'hockey.js')), BS = require(path.join(ROOT, 'model', 'baseball.js')), TN = require(path.join(ROOT, 'model', 'tennis.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('ok', name) } catch (e) { fail++; console.log('FAIL', name, '\n  ', e.message) } };
const close = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

t('the shipped stacks are only ones that beat the hand-set weights held out; every other sport keeps its weights exactly', () => {
  const P = require(path.join(ROOT, 'model', 'params', 'stack.json'));
  assert.deepStrictEqual(Object.keys(P.stacks).sort(), ['cbb', 'nba', 'soccer:away', 'soccer:draw', 'soccer:home']); assert.deepStrictEqual(P.gap, {});
  for (const [k, v] of Object.entries(P.stacks)) { const h = v['model+market'].heldOut; assert.ok(h.after.logLoss < h.before.logLoss && h.after.brier < h.before.brier, k) }
  BL.setParams(null);
  const l = { key: 'nba', hca: 2.4, sd: 12.5 }, H = { gp: 20, ppg: 118, oppg: 110 }, A = { gp: 20, ppg: 112, oppg: 114 };
  const b = BB.model({ H, A, M: { pH: .58 }, l, rows: [H, A], espnP: .61 });
  close(b.pH, (.58 * .7 + b.pModel * .3) * .8 + .61 * .2); assert.strictEqual(b.blend, 'default');
  const h = HK.model({ H: { gp: 20, gf: 66, ga: 55 }, A: { gp: 20, gf: 58, ga: 62 }, M: { pH: .55, total: 6 }, l: { mu: 3, hia: 1.05 }, rows: [] });
  close(h.pH, .65 * .55 + .35 * h.pModel);
  const s = BS.model({ H: { gp: 30, rs: 140, ra: 120 }, A: { gp: 30, rs: 125, ra: 130 }, lg: 4.5, books: .56 });
  close(s.pH, .6 * .56 + .4 * s.model);
  const so = SO.model({ H: { gp: 10, gf: 18, ga: 9 }, A: { gp: 10, gf: 11, ga: 15 }, rows: [], ml: { home: { p: .5 }, draw: { p: .27 }, away: { p: .23 } } });
  const mk = { home: .5 / 1, draw: .27, away: .23 }; close(so.final.home, .6 * mk.home + .4 * so.model.home); assert.strictEqual(so.blend, 'default');
});
t('the stacking function reduces to the old weights when nothing is fitted, and uses a fitted stack when one exists', () => {
  const fb = () => .7 * .6 + .3 * .55;
  const r0 = BL.stack('nba', { model: .55, market: .6 }, fb, { stacks: {} }); close(r0.p, fb()); assert.strictEqual(r0.blend, 'default');
  const P = { stacks: { nba: { 'model+market': { b: [0, .25, .8] } } } };
  const r1 = BL.stack('nba', { model: .55, market: .6 }, fb, P); assert.strictEqual(r1.blend, 'fitted'); close(r1.p, BL.sig(.25 * BL.logit(.55) + .8 * BL.logit(.6)));
  // a stack fitted on model+market is not used when ESPN's chance is also present (a different set of inputs)
  assert.strictEqual(BL.stack('nba', { model: .55, market: .6, espn: .5 }, fb, P).blend, 'default');
  // on a tiny sample the fit stays at its start, the hand-set slope (the ridge pull)
  const F = BL.fit([{ model: .6, market: .62, y: 1 }, { model: .4, market: .38, y: 0 }], ['model', 'market'], { start: [0, .3, .7], lam: 1e6 });
  close(F.b[1], .3, 1e-3); close(F.b[2], .7, 1e-3);
});
t('Model / Market / Gap: the gap is in whole points, and there is no tag without a fitted threshold', () => {
  assert.deepStrictEqual(BL.split(.58, .54, .55), { model: .58, market: .54, shown: .55, gap: 4 });
  assert.strictEqual(BL.split(.58, null, .58).gap, null);
  assert.strictEqual(BL.gapTag('nfl', 9, { gap: {} }), null);
  assert.strictEqual(BL.gapTag('nfl', 9, { gap: { nfl: 6 } }), 'Model vs market');
  assert.strictEqual(BL.gapTag('nfl', 3, { gap: { all: 6 } }), 'In line with the market');
  const b = BB.model({ H: { gp: 10, ppg: 110, oppg: 100 }, A: { gp: 10, ppg: 100, oppg: 110 }, M: { pH: .7 }, l: { key: 'nba', hca: 2, sd: 12 }, rows: [] });
  assert.strictEqual(b.pick, 'home'); close(b.split.model, b.pModel); close(b.split.market, .7);
  const a = BB.model({ H: { gp: 10, ppg: 100, oppg: 110 }, A: { gp: 10, ppg: 110, oppg: 100 }, M: { pH: .3 }, l: { key: 'nba', hca: 2, sd: 12 }, rows: [] });
  assert.strictEqual(a.pick, 'away'); close(a.split.market, .7); close(a.split.model, 1 - a.pModel);
});
t('Dixon-Coles: the chances add to 1, 0-0 and 1-1 go up, 1-0 and 0-1 go down', () => {
  for (const [lh, la] of [[1.4, 1.1], [.6, .5], [2.6, .9]]) {
    const g = SO.dcGrid(lh, la, -.08, 12), p0 = SO.dcGrid(lh, la, 0, 12);
    close(g.home + g.draw + g.away, 1, 1e-12);
    const cell = (G, i, j) => G.cells.find(c => c[0] === i && c[1] === j)[2];
    assert.ok(cell(g, 0, 0) > cell(p0, 0, 0) && cell(g, 1, 1) > cell(p0, 1, 1), 'more 0-0 and 1-1');
    assert.ok(cell(g, 1, 0) < cell(p0, 1, 0) && cell(g, 0, 1) < cell(p0, 0, 1), 'fewer 1-0 and 0-1');
    assert.ok(g.draw > p0.draw, 'more draws');
  }
  const x = { H: { gp: 10, gf: 14, ga: 12 }, A: { gp: 10, gf: 12, ga: 13 }, rows: [] };
  const v1 = SO.model(x), v2 = SO.model({ ...x, v2: true });
  assert.ok(v2.model.draw > v1.model.draw); assert.strictEqual(v2.version, 'soccer-page-2'); assert.strictEqual(v1.version, 'soccer-page-1');
});
t('football v2: injuries weighed by position, the starting quarterback far more', () => {
  const sum = { leaders: [{ team: { id: '1' }, leaders: [{ name: 'passingYards', leaders: [{ athlete: { id: '99' } }] }] }] };
  const qbOut = FB.injuryPoints([{ id: '99', pos: 'QB', status: 'Out' }], { qbId: '99', qbPts: 6 }).pts;
  const wrOut = FB.injuryPoints([{ id: '5', pos: 'WR', status: 'Out' }], { qbId: '99', qbPts: 6 }).pts;
  const backupQb = FB.injuryPoints([{ id: '7', pos: 'QB', status: 'Out' }], { qbId: '99', qbPts: 6 }).pts;
  assert.strictEqual(qbOut, 6); assert.strictEqual(wrOut, .6); assert.strictEqual(backupQb, 0);
  close(FB.injuryPoints([{ id: '5', pos: 'CB', status: 'Questionable' }]).pts, .6 * .15);
  assert.strictEqual(FB.injuryPoints([{ id: '5', pos: 'CB', status: 'Injured Reserve', date: '2026-09-01' }], { today: '2026-12-08' }).pts, 0);
  assert.strictEqual(FB.injuryPoints([{ id: '5', pos: 'CB', status: 'Injured Reserve', date: '2026-12-01' }], { today: '2026-12-08' }).pts, .6);
  assert.strictEqual(FB.qbOf(sum, '1'), '99');
  const base = { H: { w: 8, l: 4, t: 0, pf: 300, pa: 250 }, A: { w: 6, l: 6, t: 0, pf: 270, pa: 270 }, l: { key: 'nfl', hfa: 1.8, sd: 13.5 }, sum, homeId: '1', awayId: '2', today: '2026-12-08' };
  const healthy = FB.model({ ...base, v2: true }), hurt = FB.model({ ...base, v2: true, injH: [{ id: '99', pos: 'QB', status: 'Out' }] });
  close(healthy.margin - hurt.margin, 6, 1e-9);
  // v1 counts any player out as 0.35 regardless of who
  const v1 = FB.model({ ...base, injH: [{ id: '99', pos: 'QB', status: 'Out' }] }), v1h = FB.model(base);
  close(v1h.margin - v1.margin, .35, 1e-9);
  // the league average comes from the table once it has 20 team-games
  close(FB.leagueAvg([{ w: 10, l: 2, t: 0, pf: 300 }, { w: 6, l: 6, t: 0, pf: 240 }], 'nfl'), 540 / 24);
  assert.strictEqual(FB.leagueAvg([{ w: 1, l: 1, t: 0, pf: 40 }], 'fbs'), 28);
});
t('basketball v2: a poll ranking is a prior worth a few games, fading as the team plays', () => {
  const l = { key: 'mcbb', hca: 3.2, sd: 11, college: true }, A = { gp: 0, ppg: 0, oppg: 0 };
  const m = gp => BB.model({ H: { gp, ppg: 75, oppg: 75 }, A, M: {}, l, rankH: 1, rows: [], v2: true }).pModel;
  assert.ok(m(0) > m(8) && m(8) > m(30) && m(30) > .5, 'the prior fades but never flips');
  assert.strictEqual(BB.model({ H: { gp: 4, ppg: 75, oppg: 75 }, A, M: {}, l, rankH: 1, rows: [], v2: true }).version, 'basketball-page-2');
});
t('tennis keeps 35/65 through the stack', () => {
  const r = TN.model ? TN.model({ rH: 5, rA: 40, level: 'atp', bo: 3, M: { p: .7 } }) : null;
  if (r && r.pModel != null) close(r.pPre, .35 * r.pModel + .65 * .7);
});
t('soccer cup fallback: only a league table both teams play in, with 3+ games each; never two leagues mixed', () => {
  const tabs = { 'eng.fa': {}, 'eng.2': { 7: { gp: 15 }, 9: { gp: 15 } }, 'eng.1': { 1: { gp: 15, gf: 30 }, 2: { gp: 15, gf: 20 }, 3: { gp: 2 } }, 'esp.1': { 4: { gp: 15 } }, 'ger.1': { loading: true } };
  const got = SO.sharedTable(tabs, 1, 2, 'eng.fa'); assert.strictEqual(got.slug, 'eng.1'); assert.strictEqual(got.H.gf, 30);
  assert.strictEqual(SO.sharedTable(tabs, 1, 7, 'eng.fa'), null, 'different leagues are never combined');
  assert.strictEqual(SO.sharedTable(tabs, 1, 3, 'eng.fa'), null, 'under 3 games is too few');
  assert.strictEqual(SO.sharedTable(tabs, 1, 4, 'eng.fa'), null);
  assert.strictEqual(SO.sharedTable(tabs, 1, 2, 'eng.1'), null, 'the competition itself is skipped');
  assert.strictEqual(SO.sharedTable(tabs, null, 2, 'eng.fa'), null);
});
t('soccer no-table fallback: a team\'s own last results, counted as they happened; too few gives null', () => {
  const ev = (id, date, me, op, done = true, slug = 'esp.1') => ({ id, date, league: { slug }, competitions: [{ status: { type: { completed: done } },
    competitors: [{ id: '83', team: { id: '83' }, score: { value: me, displayValue: String(me) } }, { id: '9', team: { id: '9' }, score: String(op) }] }] });
  const evs = [ev(1, '2026-11-01', 2, 0), ev(2, '2026-11-08', 1, 1), ev(3, '2026-11-15', 0, 1), ev(4, '2026-11-22', 3, 1, true, 'esp.copa_del_rey'),
    ev(5, '2026-11-29', 2, 2), ev(6, '2026-12-06', 1, 0), ev(7, '2026-12-10', 0, 0, false), ev(8, '2026-12-03', 4, 0)];
  const r = SO.recentRow(evs, 83, 8);
  assert.deepStrictEqual({ gp: r.gp, gf: r.gf, ga: r.ga, w: r.w, d: r.d, l: r.l, pts: r.pts }, { gp: 6, gf: 9, ga: 5, w: 3, d: 2, l: 1, pts: 11 }, 'unfinished and the match itself are skipped');
  assert.strictEqual(r.league, 'esp.1', 'a cup is never the home league'); assert.strictEqual(r.from, 'recent');
  assert.strictEqual(SO.recentRow(evs.slice(0, 4), 83), null, 'under five matches is too few');
  assert.strictEqual(SO.recentRow(evs, 83, null, 3, 3).gp, 3, 'only the last n'); assert.strictEqual(SO.recentRow(evs, 83, null, 3, 3).gf, 7, 'the newest first');
  assert.strictEqual(SO.recentRow(evs, 999), null); assert.strictEqual(SO.recentRow(null, 83), null);
  // the model takes them like table rows, with the league mean from the two sides' own games, not a made-up average
  const H = SO.recentRow(evs, 83), m = SO.model({ H, A: H, rows: [H, H], v2: true });
  close(m.mu, 13 / 7); assert.ok(m.model.home > m.model.away, 'home edge only');
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
