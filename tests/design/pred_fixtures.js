// Stand-in answers for the Predictions board and the track record (tests/design/d10_predictions.test.js).
// Every number here is made up for the test and only ever served to the test browser.
const H = 3600, D = 86400;
function fixtures(nowMs = Date.now()) {
  const NOW = Math.round(nowMs / 1000);
  const m = (key, sport, lg, id, dt, home, away, pick, probs, market, conf, x = {}) => ({ key, sport, lg, id, src: 'espn', ko: NOW + dt, home, away, pick, top: probs[pick], conf, stage: 'now', at: NOW - 2 * H,
    probs, market, score: x.score || null, xg: x.xg || null, o25: x.o25 ?? null, btts: x.btts ?? null, margin: x.margin ?? null, total: x.total ?? null, ai: false });
  const matches = [
    m('soccer:7001', 'soccer', 'eng.1', '7001', 3 * H, 'Arsenal', 'Chelsea', 'home', { home: .52, draw: .26, away: .22 }, { home: .47, draw: .27, away: .26 }, 'Lean', { score: [2, 1], xg: [1.74, 1.08], o25: .55, btts: .52 }),
    m('soccer:7002', 'soccer', 'esp.1', '7002', 5 * H, 'Real Madrid', 'Sevilla', 'home', { home: .68, draw: .19, away: .13 }, { home: .71, draw: .17, away: .12 }, 'Strong', { score: [2, 0], xg: [2.21, .83], o25: .61, btts: .41 }),
    m('soccer:7003', 'soccer', 'isr.1', '7003', 2 * H, 'Maccabi Tel Aviv', 'Hapoel Haifa', 'home', { home: .48, draw: .28, away: .24 }, null, 'Lean', { score: [1, 0], xg: [1.42, .97], o25: .46, btts: .44 }),
    m('soccer:7004', 'soccer', 'usa.1', '7004', -4 * H, 'LAFC', 'Seattle Sounders', 'home', { home: .55, draw: .25, away: .20 }, { home: .50, draw: .27, away: .23 }, 'Lean', { score: [2, 1], xg: [1.8, 1.1], o25: .58, btts: .5 }),
    m('soccer:7005', 'soccer', 'ita.1', '7005', -1 * H, 'Inter', 'Roma', 'home', { home: .57, draw: .25, away: .18 }, { home: .55, draw: .26, away: .19 }, 'Lean', { score: [2, 0], xg: [1.9, .9], o25: .52, btts: .45 }),
    m('soccer:7006', 'soccer', 'eng.1', '7006', 6 * H, 'Brighton', 'Fulham', 'draw', { home: .36, draw: .37, away: .27 }, { home: .40, draw: .30, away: .30 }, 'Toss-up', { score: [1, 1], xg: [1.3, 1.2], o25: .44, btts: .53 }),
    m('football:402001', 'football', 'nfl', '402001', 3 * H, 'Philadelphia Eagles', 'Las Vegas Raiders', 'home', { home: .76, away: .24 }, { home: .71, away: .29 }, 'Strong', { margin: 7.5, total: 44.5, score: [26, 19] }),
    m('football:402002', 'football', 'nfl', '402002', -2 * H, 'Kansas City Chiefs', 'Buffalo Bills', 'away', { home: .47, away: .53 }, { home: .52, away: .48 }, 'Toss-up', { margin: -1.2, total: 48.5, score: [24, 25] }),
    m('football:9001', 'football', 'fbs', '9001', 27 * H, 'Georgia', 'Alabama', 'home', { home: .63, away: .37 }, { home: .60, away: .40 }, 'Lean', { margin: 4.1, total: 51.5, score: [28, 24] }),
    m('football:401003', 'football', 'nba', '401003', -4 * H, 'Phoenix Suns', 'Denver Nuggets', 'away', { home: .39, away: .61 }, { home: .42, away: .58 }, 'Lean', { margin: -4.2, total: 228.5, score: [111, 115] }),
  ];
  const reasonsSoccer = (h, a) => [`Table: ${h} 10-3-2 (31 scored, 14 conceded), ${a} 7-4-4 (22, 19).`, `${h} at home: 2.3 scored, 0.8 conceded a game. ${a} away: 1.2 scored, 1.6 conceded.`,
    `Last five (latest first): ${h} WWDWL, ${a} LDWWL.`, `${h}: 94% of their strongest eleven; without Bukayo Saka.`, `${a}: 88% of their strongest eleven; without Reece James, Wesley Fofana.`,
    `Head-to-head (recent meetings): ${h} 3 wins, 1 draws, ${a} 1 wins.`, `Expected goals: ${h} 1.74, ${a} 1.08.`];
  const reasonsFb = (h, a) => [`${h} 9-3: 27.1 points scored and 19.4 allowed a game. ${a} 4-8: 18.2 and 24.9.`, `${h} at home 5-1; ${a} on the road 1-5.`,
    `Last five (latest first): ${h} WWLWW, ${a} LLWLL.`, `${a} quarterback Aidan O'Connell, no injury designation.`];
  const snaps = {};
  for (const x of matches) {
    const soccer = x.sport === 'soccer', r = soccer ? reasonsSoccer(x.home, x.away) : reasonsFb(x.home, x.away);
    const s0 = { stage: 'day', at: x.ko - 30 * H, pick: x.pick, top: x.top - .03, final: Object.fromEntries(Object.entries(x.probs).map(([k, v]) => [k, k === x.pick ? v - .03 : v + .015])), market: x.market ? { ...x.market, [x.pick]: x.market[x.pick] - .02 } : null };
    const s1 = { stage: 'now', at: x.at, pick: x.pick, top: x.top, final: x.probs, market: x.market ? { book: 'DraftKings', ...x.market } : null, home: x.home, away: x.away, conf: x.conf, version: soccer ? 'soccer-2.3' : 'football-1.6',
      reasons: r, xg: x.xg, o25: x.o25, btts: x.btts, score: x.score, margin: x.margin, total: x.total,
      lineup: soccer ? { type: 'expected', home: { strength: .94, missing: [{ name: 'Bukayo Saka', why: 'Hamstring' }] }, away: { strength: .88, missing: [{ name: 'Reece James', why: 'Knee' }, { name: 'Wesley Fofana', why: 'Suspended' }] } } : undefined,
      h2h: soccer ? [3, 1, 1] : undefined, weather: soccer ? undefined : { temp: 41, wind: 12, text: 'Cloudy' },
      // the team model on its own (the server's snap.model) and, in football, ESPN's forecast: ingredients of the shown chance
      model: soccer ? { home: x.probs.home - .04, draw: x.probs.draw + .02, away: x.probs.away + .02 } : { pH: x.probs.home - .06, margin: x.margin, total: x.total }, fpi: soccer ? undefined : x.probs.home + .02 };
    snaps[x.key] = { tracked: true, snaps: [s0, s1] };
  }
  // graded record: 60 days of match forecasts and player props (with and without saved prices)
  const rec = [], props = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const LGS = [['soccer', 'eng.1'], ['soccer', 'esp.1'], ['soccer', 'ita.1'], ['football', 'nfl'], ['football', 'fbs']];
  for (let i = 0; i < 70; i++) {
    const [sport, lg] = LGS[i % LGS.length], top = .45 + rnd() * .35, mk = Math.max(.3, top - .02 - rnd() * .06), won = rnd() < top, ko = NOW - (2 + i * .8) * D;
    rec.push({ key: `${sport}:r${i}`, sport, lg, id: `r${i}`, ko, home: `Home ${i}`, away: `Away ${i}`, pick: 'home', top: +top.toFixed(3), conf: top >= .6 ? 'Strong' : top >= .5 ? 'Lean' : 'Toss-up', probs: { home: top, away: 1 - top },
      market: { home: +mk.toFixed(3), away: +(1 - mk).toFixed(3) }, result: won ? 'won' : 'lost', state: won ? 'won' : 'lost', final: won ? [2, 1] : [0, 1], made: ko - 20 * H, locked: ko, by: 'server', first: { at: ko - 20 * H, pick: 'home', top, market: { home: mk - .01 } } });
  }
  // the finished game on today's board
  rec.push({ key: 'soccer:7004', sport: 'soccer', lg: 'usa.1', id: '7004', ko: NOW - 4 * H, home: 'LAFC', away: 'Seattle Sounders', pick: 'home', top: .55, conf: 'Lean', market: { home: .50, draw: .27, away: .23 }, result: 'won', state: 'won', final: [2, 1], made: NOW - 30 * H, locked: NOW - 4 * H, by: 'server' });
  rec.push({ key: 'football:401003', sport: 'football', lg: 'nba', id: '401003', ko: NOW - 4 * H, home: 'Phoenix Suns', away: 'Denver Nuggets', pick: 'away', top: .61, conf: 'Lean', market: { home: .42, away: .58 }, result: 'won', state: 'won', final: [101, 110], made: NOW - 30 * H, locked: NOW - 4 * H, by: 'server' });
  const PS = [['nba', 'pts', 'Points', 24.5], ['nba', 'reb', 'Rebounds', 8.5], ['nhl', 'sog', 'Shots on goal', 2.5], ['mlb', 'k', 'Strikeouts', 5.5], ['nfl', 'rec_yds', 'Receiving yards', 54.5]];
  for (let i = 0; i < 110; i++) {
    const [sport, k, label, line] = PS[i % PS.length], ours = .52 + rnd() * .3, market = Math.max(.4, ours - .03 - rnd() * .07), won = rnd() < ours - .02, t = NOW - (1 + i * .5) * D, price = i % 3 ? null : -115;
    props.push({ key: `p${i}`, sport, player: `Player ${i}`, team: 'AAA', opp: 'BBB', k, label, line, side: i % 4 ? 'over' : 'under', start: t, ours: +ours.toFixed(3), market: +market.toFixed(3), edge: Math.round((ours - market) * 100), conf: ours > .7 ? 'high' : ours > .6 ? 'medium' : 'low',
      books: ['prizepicks'], result: won ? 'won' : 'lost', state: won ? 'won' : 'lost', actual: String(won ? line + 2 : line - 2), made: t - 5 * H, first: { at: t - 5 * H, ours, market, price, books: ['prizepicks'] }, close: { line, side: 'over', market: market + (rnd() - .4) * .05 }, by: 'server',
      clv: { beat: rnd() < .58, moved: 'Market 55% to 57%' } });
  }
  return { NOW, matches, snaps, rec, props };
}
// route every stand-in answer on a Playwright context
async function routeAll(ctx, F, o = {}) {
  const J = body => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  await ctx.route('**/api/forecast/list*', J({ matches: o.noMatches ? [] : F.matches, now: F.NOW }));
  await ctx.route('**/api/forecast/get*', r => { const keys = (new URL(r.request().url()).searchParams.get('keys') || '').split(','); return J({ forecasts: Object.fromEntries(keys.map(k => [k, F.snaps[k] || { tracked: false, snaps: [] }])), settings: {} })(r) });
  // /api/record/stats (recordstats.py) for the record card: totals per kind, worked out from the same stand-in picks
  const dec = (price, mkt) => typeof price === 'number' && price ? (price > 0 ? 1 + price / 100 : 1 + 100 / -price) : mkt > .02 && mkt < .98 ? 1 / mkt : null;
  const statsOf = kind => { const rows = kind === 'match' ? F.rec.map(e => ({ t: e.ko, r: e.result, d: dec(null, e.market?.[e.pick]) })) : F.props.map(e => ({ t: e.start, r: e.result, d: dec(e.first?.price, e.market) }));
    const g = o.noRecord ? [] : rows.filter(x => x.r === 'won' || x.r === 'lost').sort((a, b) => a.t - b.t), won = g.filter(x => x.r === 'won').length, n = g.length;
    let u = 0; const pts = g.filter(x => x.d).map(x => ({ cumUnits: +(u += x.r === 'won' ? x.d - 1 : -1).toFixed(3) }));
    const tier = n < 25 ? 'early' : n < 100 ? 'small' : 'full';
    return { version: 'record-stats-1', totals: { n, won, lost: n - won, tier, rate: tier === 'early' ? null : won / n, units: tier === 'early' ? null : u, roi: tier === 'early' || !pts.length ? null : u / pts.length, staked: pts.length }, unitsOverTime: pts } };
  // the real recordstats.py on the same stand-in picks (o.simpleStats keeps the old hand-made totals)
  const real = {}, realStats = (kind, days) => real[kind + days] ??= JSON.parse(require('child_process').execFileSync('python3', ['-c',
    'import json,sys; sys.path.insert(0, "."); import recordstats as R; d = json.load(sys.stdin); print(json.dumps(R.build(d["m"], d["p"], d["now"], d["days"], d["kind"])))'],
    { cwd: require('path').join(__dirname, '..', '..'), input: JSON.stringify({ m: o.noRecord ? [] : F.rec, p: o.noRecord ? [] : F.props, now: F.NOW, days, kind }) }).toString());
  await ctx.route('**/api/record/stats*', r => { const q = new URL(r.request().url()).searchParams;
    return J(o.simpleStats ? statsOf(q.get('kind')) : realStats(q.get('kind') || 'all', +(q.get('days') || 0)))(r) });
  await ctx.route('**/api/record?*', J({ entries: o.noRecord ? [] : F.rec, upcoming: [], now: F.NOW }));
  await ctx.route('**/api/record', J({ entries: o.noRecord ? [] : F.rec, upcoming: [], now: F.NOW }));
  await ctx.route('**/api/props/record*', J({ entries: o.noRecord ? [] : F.props, now: F.NOW }));
  await ctx.route('**/api/grading/status*', J({ matches: {}, props: {}, lastGraded: F.NOW - 1800, storage: 'database' }));
  // /api/stats/calibration's live half from the real recordstats.calibration on the same stand-in picks
  const cal = {}, realCal = days => cal[days] ??= JSON.parse(require('child_process').execFileSync('python3', ['-c',
    'import json,sys; sys.path.insert(0, "."); import recordstats as R; d = json.load(sys.stdin); print(json.dumps({"version": "calibration-stats-1", "window": {"days": d["days"]}, "tiers": {"early": R.EARLY, "full": R.FULL, "reliabilityMin": R.CAL_MIN}, "live": R.calibration(d["m"], d["p"], d["now"], d["days"]), "backtest": {}}))'],
    { cwd: require('path').join(__dirname, '..', '..'), input: JSON.stringify({ m: o.noRecord ? [] : F.rec, p: o.noRecord ? [] : F.props, now: F.NOW, days }) }).toString());
  // /api/stats/props from the real recordstats.prop_types on the same stand-in props
  const pt = {}, realPt = (days, sport) => pt[days + sport] ??= JSON.parse(require('child_process').execFileSync('python3', ['-c',
    'import json,sys,inspect; sys.path.insert(0, "."); import recordstats as R; d = json.load(sys.stdin); f = R.prop_types; a = inspect.signature(f).parameters; kw = {k: v for k, v in (("days", d["days"]), ("sport", d["sport"] or None)) if k in a}; o = f(d["p"], d["now"], **kw); import os; rp = "reports/props-thresholds-latest.json"; o["backtest"] = json.load(open(rp)) if os.path.exists(rp) else None; print(json.dumps(o))'],
    { cwd: require('path').join(__dirname, '..', '..'), input: JSON.stringify({ p: o.noRecord ? [] : F.props, now: F.NOW, days, sport }) }).toString());
  await ctx.route('**/api/stats/props*', r => { const q = new URL(r.request().url()).searchParams; return o.mkFail ? r.fulfill({ status: 503, body: 'down' }) : J(realPt(+(q.get('days') || 0), q.get('sport') || ''))(r) });
  await ctx.route('**/api/stats/calibration*', r => o.calFail ? r.fulfill({ status: 503, body: 'down' }) : J(realCal(+(new URL(r.request().url()).searchParams.get('days') || 0)))(r));
}
module.exports = { fixtures, routeAll };
