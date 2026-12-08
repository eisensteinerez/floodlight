// Prompt 6 characterization: every predictor and the props meter on fixed inputs, inside the real page, pinned before
// the math moved to /model. Nothing here may change after the move (the published numbers stay the same).
// Wider than p3: soccer with a market and a lineup, college basketball with a poll and ESPN's chance, football with a
// book, ESPN's forecast and injuries, baseball with starters and books, hockey with a market, tennis (best of 3, best
// of 5, live, doubles), UFC, boxing, and the meter's venue, opponent, minutes, low-count and yes/no paths.
// Run: node tests/ui_dec8/p6_model.test.js [--pin]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const PINS = path.join(ROOT, 'tests', 'model_pins.json'), PIN = process.argv.includes('--pin');
const pins = PIN ? {} : JSON.parse(fs.readFileSync(PINS, 'utf8'));
// the model version is a new field (Prompt 6), so it is left out of the comparison
const round = x => typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : Array.isArray(x) ? x.map(round) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'version').map(([k, v]) => [k, round(v)])) : x;
const NOW = Date.UTC(2026, 11, 8, 19, 41);

const RUN = () => {
  // pinned with the game models' v2 changes and fitted stacks off (the code paths as pinned); the held-out switch-on
  // (PR 115, model/params/flags.json and stack.json) is checked in tests/heldout_v2.test.js and p8_game_models
  flModel.blend.setFlags(null); flModel.blend.setParams(null);
  const out = {}, pick = (P, ks) => P ? Object.fromEntries(ks.map(k => [k, P[k]])) : P;
  // soccer: a market and confirmed lineups on top of the table
  const tbl = { h: { gp: 15, gf: 31, ga: 14 }, a: { gp: 15, gf: 19, ga: 22 }, c: { gp: 15, gf: 22, ga: 20 } };
  const sf = window.standingsFor, ls = window.lineupStrength; window.standingsFor = () => tbl;
  window.lineupStrength = (e, side) => e.lu ? { r: side === 'home' ? .91 : 1.02, missing: [] } : null;
  const sk = ['lh', 'la', 'model', 'market', 'final', 'pick', 'top', 'conf', 'score', 'o25', 'btts', 'likely', 'mu', 'fh', 'fa'];
  S.odds.set('p6s1', { ml: { home: { p: .52 }, draw: { p: .27 }, away: { p: .24 } } });
  out.socMarket = pick(predict({ id: 'p6s1', slug: 'eng.1', src: 'espn', home: { id: 'h', form: 'WDWWL' }, away: { id: 'a', form: 'LLDWW' } }), sk);
  out.socLineup = pick(predict({ id: 'p6s2', slug: 'eng.1', src: 'espn', lu: true, home: { id: 'c', form: 'DDWLW' }, away: { id: 'h' } }), sk);
  S.odds.set('p6s3', { ml: { home: { p: .40 }, away: { p: .35 } } });   // no draw price
  out.socNoDraw = pick(predict({ id: 'p6s3', slug: 'eng.1', src: 'espn', home: { id: 'a' }, away: { id: 'c' } }), sk);
  S.odds.delete('p6s1'); S.odds.delete('p6s3'); window.standingsFor = sf; window.lineupStrength = ls;
  // basketball: college with a poll and ESPN's chance; NBA with a spread only
  const bbk = ['pH', 'pModel', 'margin', 'total', 'score', 'pick', 'top', 'conf', 'src'];
  const bm = window.bbMarket, ncaa = Object.keys(BBL).find(k => BBL[k].college) || 'mcbb';
  const keep = { nba: S.bb.stand.nba, [ncaa]: S.bb.stand[ncaa] }, ep = S.bb.espnPred;
  S.bb.stand[ncaa] = { groups: [{ name: 'X', rows: [{ id: '7', gp: 6, ppg: 81, oppg: 66 }, { id: '8', gp: 5, ppg: 74, oppg: 70 }, { id: '9', gp: 6, ppg: 70, oppg: 72 }] }], at: Date.now() };
  S.bb.espnPred = new Map([['p6b1', .71]]);
  window.bbMarket = () => ({ pH: null, spread: null, total: null });
  out.bbCollege = pick(bbPredict({ id: 'p6b1', lg: ncaa, home: { id: '7', rank: 12 }, away: { id: '8', rank: 20 } }), bbk);
  out.bbNeutral = pick(bbPredict({ id: 'p6b2', lg: ncaa, neutral: true, home: { id: '9' }, away: { id: '7', rank: 3 } }), bbk);
  S.bb.stand.nba = { groups: [{ name: 'E', rows: [{ id: '1', gp: 20, ppg: 118.2, oppg: 109.5 }, { id: '2', gp: 20, ppg: 110.1, oppg: 114.8 }] }], at: Date.now() };
  window.bbMarket = () => ({ pH: null, spread: -3.5, total: null });
  out.bbSpread = pick(bbPredict({ id: 'p6b3', lg: 'nba', home: { id: '1' }, away: { id: '2' } }), bbk);
  window.bbMarket = bm; S.bb.stand.nba = keep.nba; S.bb.stand[ncaa] = keep[ncaa]; S.bb.espnPred = ep;
  // football: a book line, ESPN's forecast and injuries; college ranks; the record fallback
  const fb = S.fb.stand.nfl, fbk = ['margin', 'effMargin', 'model', 'market', 'book', 'fpi', 'pH', 'pick', 'top', 'conf', 'total', 'score', 'base', 'rH', 'rA'];
  S.fb.stand.nfl = [{ name: 'NFC East', entries: [{ id: '21', w: 9, l: 3, t: 0, pf: 330, pa: 240 }, { id: '6', w: 5, l: 7, t: 0, pf: 250, pa: 290 }] }];
  out.fbBook = pick(fbPredict({ id: 'p6f1', lg: 'nfl', home: { id: '6' }, away: { id: '21' }, inj: { home: [{ status: 'Out' }, { status: 'Questionable' }], away: [{ status: 'Injured Reserve' }] },
    sum: { pickcenter: [{ overUnder: 44.5, homeTeamOdds: { moneyLine: 150 }, awayTeamOdds: { moneyLine: -170 } }], predictor: { homeTeam: { gameProjection: '38.5' } } } }), fbk);
  S.fb.stand.nfl = fb;
  const fbc = Object.keys(FBL).find(k => FBL[k].college) || 'fbs', fcs = S.fb.stand[fbc];
  S.fb.stand[fbc] = [];
  out.fbRecord = pick(fbPredict({ id: 'p6f2', lg: fbc, home: { id: 'x', record: '7-2', rank: 9 }, away: { id: 'y', record: '6-3' } }), fbk);
  S.fb.stand[fbc] = fcs;
  // baseball: starters and books
  const bs = S.bsb.stand.mlb, bsk = ['rH', 'rA', 'spH', 'spA', 'model', 'market', 'books', 'pH', 'pick', 'top', 'conf', 'total', 'score', 'lg', 'base', 'hfa'];
  S.bsb.stand.mlb = [{ name: 'AL East', entries: [{ id: 147, gp: 60, rs: 300, ra: 250 }, { id: 111, gp: 60, rs: 270, ra: 280 }, { id: 112, gp: 58, rs: 250, ra: 260 }] }];
  const sp = (era, ip, hr, bb, so) => ({ stat: { era: String(era), inningsPitched: String(ip), homeRuns: hr, baseOnBalls: bb, hitByPitch: 2, strikeOuts: so } });
  out.bsStarters = pick(bsPredict({ id: 'p6x1', lg: 'mlb', home: { id: 111 }, away: { id: 147 } }, { sp: { home: sp(3.1, 88.1, 9, 25, 101), away: sp(4.7, 70, 12, 30, 60) },
    books: [{ ml: { home: 2.1, away: 1.8 }, total: [{ line: 8.5, over: 1.9, under: 1.95 }, { line: 9, over: 2.1, under: 1.75 }] }] }), bsk);
  out.bsPlayoff = pick(bsPredict({ id: 'p6x2', lg: 'mlb', gameType: 'D', home: { id: 112 }, away: { id: 111 } }, {}), bsk);
  S.bsb.stand.mlb = bs;
  // hockey: market with a total
  const hk = S.hk.stand.nhl, hm = window.hkMarket, hkk = ['pH', 'pModel', 'lh', 'la', 'total', 'tModel', 'reg', 'ot', 'pl', 'ou', 'pick', 'top', 'conf', 'score', 'likely', 'mu'];
  S.hk.stand.nhl = { groups: [{ name: 'A', rows: [{ id: '10', gp: 25, gf: 88, ga: 66 }, { id: '20', gp: 25, gf: 70, ga: 80 }, { id: '30', gp: 24, gf: 75, ga: 75 }] }], at: Date.now() };
  window.hkMarket = () => ({ pH: .58, total: 5.5, n: 3, src: 'books' });
  out.hkNeutral = pick(hkPredict({ id: 'p6h1', lg: 'nhl', neutral: true, home: { id: '20' }, away: { id: '30' } }), hkk);
  window.hkMarket = hm; S.hk.stand.nhl = hk;
  // tennis
  const trk = window.tnRankOf, tnk = ['pH', 'pPre', 'pModel', 'market', 'bo', 's', 'scores', 'pick', 'top', 'conf', 'pDecider', 'doubles', 'straight', 'rH', 'rA'];
  S.tn.tours.p6a = { level: 'atp', tour: 'ATP', disc: 'S' }; S.tn.tours.p6s = { level: 'slam', tour: 'ATP', disc: 'S' }; S.tn.tours.p6w = { level: 'chw', tour: 'WTA', disc: 'S' };
  const ranks = { p6t1: [8, 41], p6t2: [3, 77], p6t3: [null, 150], p6t4: [210, 95] };
  window.tnRankOf = (e, side) => (ranks[e.id] || [])[side === 'home' ? 0 : 1] ?? null;
  const tp = (id, tn, x = {}) => tnPredict({ id, tn, state: 'pre', home: { id: 'a', name: 'A' }, away: { id: 'b', name: 'B' }, ...x });
  out.tnBo3 = pick(tp('p6t1', 'p6a'), tnk);
  out.tnBo5 = pick(tp('p6t2', 'p6s'), tnk);
  out.tnDefault = pick(tp('p6t3', 'p6w'), tnk);
  S.tn.odds.set('p6t4', { books: [{ ml: { home: 2.4, away: 1.6 } }, { ml: { home: 2.3, away: 1.65 } }, { ml: { home: 2.5, away: 1.55 } }] });
  out.tnLive = pick(tp('p6t4', 'p6a', { state: 'in', home: { id: 'a', name: 'A', sets: 1 }, away: { id: 'b', name: 'B', sets: 0 } }), tnk);
  S.tn.odds.set('p6t5', { books: [{ ml: { home: 1.7, away: 2.2 } }] });
  out.tnDoubles = pick(tp('p6t5', 'p6a', { home: { id: 'a', name: 'A/B', players: [1, 2] }, away: { id: 'b', name: 'C/D', players: [3, 4] } }), tnk);
  out.tnNone = tp('p6t6', 'p6a');
  S.tn.odds.delete('p6t4'); S.tn.odds.delete('p6t5'); window.tnRankOf = trk;
  // UFC and boxing
  const ua = window.ufcAthlete; window.ufcAthlete = () => null;
  const u = ufcPredict({ rounds: 5, a: { id: 1, name: 'A', rec: '22-3-0', age: 29, reach: '6\' 4"', ko: '12-3', sub: '5-1' }, b: { id: 2, name: 'B', rec: '18-5-1', age: 34, reach: '74', ko: '6-2', sub: '8-2' } });
  out.ufc = { pA: u.pA, mix: u.mix, rp: u.rp, why: u.why.map(w => w.t) };
  out.ufc3 = pick(ufcPredict({ a: { id: 1, name: 'A', rec: '9-0' }, b: { id: 2, name: 'B', rec: '12-4' } }), ['pA', 'mix', 'rp']);
  window.ufcAthlete = ua;
  out.box = bxPredict({ wins: 30, losses: 1, draws: 1, ko: 22, reach: 185 }, { wins: 25, losses: 4, ko: 10, reach: 178 });
  out.boxNoKo = bxPredict({ wins: 12, losses: 0 }, { wins: 40, losses: 9, draws: 2 });
  // the props meter
  const J = flMeter.judge, G = (vals, f = {}) => vals.map((v, i) => ({ v, home: i % 2 === 0, min: f.min ? f.min[i] : 30 + (i % 5), opp: i % 3 === 0 ? 'Boston Celtics' : 'New York Knicks', oppAbbr: i % 3 === 0 ? 'BOS' : 'NYK' }));
  const V = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30, 21, 34, 26, 27];
  const jk = ['p', 'emp', 'model', 'mu', 'base', 'sd', 'n', 'neff', 'fair', 'notes', 'conf'];
  out.jOver = pick(J(G(V), { line: 27.5, side: 'over', opp: 'BOS', nextHome: true, stat: 'pts' }), jk);
  out.jUnder = pick(J(G(V.slice(0, 9)), { line: 26.5, side: 'under', stat: 'pts' }), jk);
  out.jMinutes = pick(J(G(V, { min: [38, 39, 40, 37, 38, 30, 31, 29, 30, 31, 30, 29, 30, 31, 30, 29, 30, 31, 30, 29, 30, 31] }), { line: 28.5, stat: 'pts' }), jk);
  out.jLow = pick(J(G([1, 0, 2, 1, 0, 1, 3, 0, 1, 2, 1, 0]), { line: 0.5, stat: 'stl' }), jk);
  out.jYes = pick(J(G([1, 0, 1, 1, 0, 1, 1, 0, 1, 1]), { line: 0.5, yes: true, side: 'under' }), jk);
  out.jShort = J(G([3, 4]), { line: 3.5 });
  return out;
};

let B;
(async () => {
  B = await boot();
  await t('every predictor and the meter give today’s numbers on fixed inputs', async () => {
    const p = await B.page(1280, '#/', { clock: NOW });
    await p.waitForFunction(() => typeof tnPredict === 'function' && typeof ufcPredict === 'function' && typeof bxPredict === 'function' && window.flMeter && typeof predict === 'function', null, { timeout: 20000 });
    const got = round(JSON.parse(JSON.stringify(await p.evaluate(RUN))));
    if (PIN) { fs.writeFileSync(PINS, JSON.stringify(got, null, 1) + '\n'); console.log('   pinned', Object.keys(got).length, 'cases'); }
    else for (const k of Object.keys(pins)) assert.deepStrictEqual(got[k], pins[k], k);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await done(B);
})();
