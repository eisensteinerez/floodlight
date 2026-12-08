// Prompt 3 characterization: the five game predictors give today's numbers on fixed standings, and the Lab's meter
// reads the same for one fixed player in the site (the Lab tab's frame), at /lab on its own, and in a Discord-style embed.
// Pinned before the shared-helpers refactor; nothing here may change after it.
// Run: node tests/ui_dec8/p3_parity.test.js [--pin] [--shots after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const PINS = path.join(ROOT, 'tests', 'predict_pins.json'), PIN = process.argv.includes('--pin');
const pins = PIN ? {} : JSON.parse(fs.readFileSync(PINS, 'utf8'));
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, name + '.png') }) };
const round = x => typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : Array.isArray(x) ? x.map(round) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, round(v)])) : x;
const pin = (key, val) => { val = round(JSON.parse(JSON.stringify(val ?? null))); if (PIN) { pins[key] = val; return } assert.deepStrictEqual(val, pins[key], key) };

// every predictor on fixed standings, inside the real page: the page's own code, with its tables swapped for fixtures
const PREDICT = () => {
  // pinned with the game models' v2 changes and fitted stacks off (the code paths as pinned); the held-out switch-on
  // (PR 115, model/params/flags.json and stack.json) is checked in tests/heldout_v2.test.js and p8_game_models
  flModel.blend.setFlags(null); flModel.blend.setParams(null);
  const out = {}, keep = k => { const v = {}; for (const f of k) v[f] = undefined; return v };
  const pick = (P, ks) => P ? Object.fromEntries(ks.map(k => [k, P[k]])) : P;
  // soccer (index.html predict): a table where the home side is stronger
  const tbl = { h: { gp: 15, gf: 31, ga: 14 }, a: { gp: 15, gf: 19, ga: 22 }, c: { gp: 15, gf: 22, ga: 20 }, d: { gp: 15, gf: 17, ga: 25 } };
  const sf = window.standingsFor; window.standingsFor = () => tbl;
  const soc = e => pick(predict(e), ['lh', 'la', 'model', 'final', 'pick', 'top', 'conf', 'score', 'o25', 'btts', 'mu']);
  out.soccer = soc({ id: 'fx1', slug: 'eng.1', src: 'espn', home: { id: 'h', form: 'WWDLW' }, away: { id: 'a', form: 'LDLWL' } });
  out.soccerNoForm = soc({ id: 'fx2', slug: 'eng.1', src: 'espn', home: { id: 'c' }, away: { id: 'd' }, news: { home: { players: [{ status: 'out' }, { status: 'out' }] }, away: { players: [] } } });
  window.standingsFor = sf;
  // basketball (basketball.js bbPredict)
  const bb = S.bb.stand.nba, bm = window.bbMarket;
  S.bb.stand.nba = { groups: [{ name: 'East', rows: [{ id: '1', gp: 20, ppg: 118.2, oppg: 109.5 }, { id: '2', gp: 20, ppg: 110.1, oppg: 114.8 }, { id: '3', gp: 18, ppg: 112.4, oppg: 112.0 }] }] };
  const bbk = ['pH', 'margin', 'total', 'pick', 'top', 'conf', 'model'];
  window.bbMarket = () => ({ pH: null, spread: null, total: null });
  out.bb = pick(bbPredict({ id: 'bx1', lg: 'nba', home: { id: '1' }, away: { id: '2' } }), bbk);
  window.bbMarket = () => ({ pH: .62, spread: -5.5, total: 226.5 });
  out.bbMarket = pick(bbPredict({ id: 'bx2', lg: 'nba', home: { id: '3' }, away: { id: '1' } }), bbk);
  window.bbMarket = bm; S.bb.stand.nba = bb;
  // football (football.js fbPredict)
  const fb = S.fb.stand.nfl;
  S.fb.stand.nfl = [{ name: 'NFC East', entries: [{ id: '21', w: 9, l: 3, t: 0, pf: 330, pa: 240 }, { id: '6', w: 5, l: 7, t: 0, pf: 250, pa: 290 }] }];
  out.fb = pick(fbPredict({ id: 'fx3', lg: 'nfl', home: { id: '21', record: '9-3' }, away: { id: '6', record: '5-7' } }), ['margin', 'model', 'pH', 'pick', 'top', 'conf', 'total', 'score']);
  S.fb.stand.nfl = fb;
  // hockey (hockey.js hkPredict, with hkGrid and its Poisson)
  const hk = S.hk.stand.nhl, hm = window.hkMarket;
  S.hk.stand.nhl = { groups: [{ name: 'Atlantic', rows: [{ id: '10', gp: 25, gf: 88, ga: 66 }, { id: '20', gp: 25, gf: 70, ga: 80 }, { id: '30', gp: 24, gf: 75, ga: 75 }] }] };
  const hkk = ['pH', 'pModel', 'lh', 'la', 'total', 'reg', 'pl', 'ou', 'pick', 'top', 'conf', 'score'];
  window.hkMarket = () => ({ pH: null, total: null, n: 0, src: '' });
  out.hk = pick(hkPredict({ id: 'hx1', lg: 'nhl', home: { id: '10' }, away: { id: '20' } }), hkk);
  window.hkMarket = () => ({ pH: .45, total: 6.5, n: 2, src: 'books' });
  out.hkMarket = pick(hkPredict({ id: 'hx2', lg: 'nhl', home: { id: '30' }, away: { id: '10' } }), hkk);
  window.hkMarket = hm; S.hk.stand.nhl = hk;
  // baseball (baseball.js bsPredict)
  const bs = S.bsb.stand.mlb;
  S.bsb.stand.mlb = [{ name: 'AL East', entries: [{ id: 147, gp: 60, rs: 300, ra: 250 }, { id: 111, gp: 60, rs: 270, ra: 280 }] }];
  out.bs = pick(bsPredict({ id: 'sx1', lg: 'mlb', home: { id: 147 }, away: { id: 111 } }, {}), ['rH', 'rA', 'model', 'pH', 'pick', 'top', 'conf', 'total', 'score', 'lg']);
  S.bsb.stand.mlb = bs;
  return out;
};

// one fixed player for the Lab: a points log and a posted line
const NOW = Date.UTC(2026, 11, 8, 19, 41), D = 864e5;
const VALS = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30, 21, 34];
const PLAYER = { sport: 'nba', name: 'Fixture Player', team: 'Timberwolves', photo: '', pos: 'G', kind: 'player', seasonStart: new Date(NOW - 200 * D).toISOString(),
  next: { opp: 'Boston Celtics', home: true, date: new Date(NOW + D).toISOString() },
  stats: [{ k: 'pts', l: 'Points', n: VALS.length }, { k: 'stl', l: 'Steals', n: VALS.length }],
  games: VALS.map((v, i) => ({ id: String(500 + i), date: new Date(NOW - (i + 1) * 2 * D).toISOString(), opp: i % 3 === 0 ? 'Boston Celtics' : 'New York Knicks', oppAbbr: i % 3 === 0 ? 'BOS' : 'NYK', home: i % 2 === 0, min: 34 - (i % 4), season: '2026', comp: 'reg', v: { pts: v, stl: i % 3 } })),
  lines: [{ k: 'pts', line: 27.5, book: 'prizepicks', kind: 'standard' }], at: Math.round(NOW / 1000) };
async function labRoutes(ctx) {
  await ctx.route(/\/api\/lab\/player\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PLAYER) }));
  await ctx.route(/\/api\/lab\/session\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: 'x', player: 'Fixture Player', sport: 'nba' }) }));
}
const readMeter = async f => { await f.waitForFunction(() => typeof S !== 'undefined' && S.J && S.p && S.p.name === 'Fixture Player', null, { timeout: 15000 });
  return f.evaluate(() => ({ p: S.J.p, mu: S.J.mu, fair: S.J.fair, notes: S.J.notes, conf: S.J.conf, n: S.J.n, line: S.line, k: S.k, shown: document.querySelector('.meter, #meter, .mtr')?.textContent?.replace(/\s+/g, ' ').trim() || '' })) };

let B;
(async () => {
  B = await boot();
  await t('the five game predictors give today’s numbers on fixed standings', async () => {
    const p = await B.page(1280, '#/', { clock: NOW });
    await p.waitForFunction(() => typeof bbPredict === 'function' && typeof fbPredict === 'function' && typeof hkPredict === 'function' && typeof bsPredict === 'function', null, { timeout: 20000 });
    const got = await p.evaluate(PREDICT);
    for (const [k, v] of Object.entries(got)) pin('predict.' + k, v);
    await p.context().close();
  });
  const views = {};
  await t('/lab on its own: the meter for the fixed player', async () => {
    const p = await B.page(1280, '', { clock: NOW, before: labRoutes });
    await p.goto(B.base + 'lab?sport=nba&player=Fixture%20Player&stat=pts&line=27.5'); views.standalone = await readMeter(p);
    pin('lab.meter', views.standalone); await shot(p, 'p3-lab-standalone'); await p.context().close();
  });
  await t('the site’s Lab tab (the same page in a frame) reads the same', async () => {
    const p = await B.page(1280, '', { clock: NOW, before: labRoutes });
    await p.setContent(`<iframe id="f" src="${B.base}lab?sport=nba&player=Fixture%20Player&stat=pts&line=27.5&in=page" style="width:1200px;height:780px;border:0"></iframe>`);
    const f = await (await p.waitForSelector('#f')).contentFrame(); views.site = await readMeter(f);
    assert.deepStrictEqual(round(views.site), round(views.standalone)); await shot(p, 'p3-lab-in-site'); await p.context().close();
  });
  await t('a Discord-style embed (frame_id, channel, instance) reads the same', async () => {
    const p = await B.page(1280, '', { clock: NOW, before: labRoutes });
    await p.setContent(`<iframe id="f" src="${B.base}lab?frame_id=fx&channel_id=c1&instance_id=i1&stat=pts&line=27.5" style="width:1200px;height:780px;border:0"></iframe>`);
    const f = await (await p.waitForSelector('#f')).contentFrame(); views.discord = await readMeter(f);
    assert.deepStrictEqual(round(views.discord), round(views.standalone)); await shot(p, 'p3-lab-discord-embed'); await p.context().close();
  });
  if (PIN) { fs.writeFileSync(PINS, JSON.stringify(pins, null, 1) + '\n'); console.log('pinned', Object.keys(pins).length, 'values') }
  await done(B);
})();
