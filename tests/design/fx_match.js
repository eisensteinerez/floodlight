// Stand-in soccer feeds for the Soccer hub and match page tests (d10): eight leagues on one day, with a live, an
// upcoming and a finished match; a match summary with goals, lineups, recent form and previous meetings; a league
// table; Floodlight's forecast list; and Kalshi prices. Nothing here reaches the network.
const TZ = 'America/New_York';
const et = (mo, d, h, mi = 0) => Date.UTC(2026, mo - 1, d, h + 5, mi);
const NOW = et(12, 8, 15, 20);   // Tuesday 8 December 2026, 3:20 PM Eastern
const ymdET = t => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t).replace(/-/g, '');

let tid = 300;
const team = (name, short, abbr, color) => ({ id: String(++tid), displayName: name, shortDisplayName: short || name, abbreviation: abbr || name.slice(0, 3).toUpperCase(), color: color || '335577', logo: `https://a.espncdn.com/i/teamlogos/soccer/500/${tid}.png` });
const T = {
  ars: team('Arsenal', 'Arsenal', 'ARS', 'EF0107'), mci: team('Manchester City', 'Man City', 'MCI', '6CABDD'), liv: team('Liverpool', 'Liverpool', 'LIV', 'C8102E'), che: team('Chelsea', 'Chelsea', 'CHE', '034694'),
  tot: team('Tottenham Hotspur', 'Tottenham', 'TOT', '132257'), new: team('Newcastle United', 'Newcastle', 'NEW', '241F20'),
  rma: team('Real Madrid', 'Real Madrid', 'RMA', 'FEBE10'), bay: team('Bayern Munich', 'Bayern', 'BAY', 'DC052D'), psg: team('Paris Saint-Germain', 'PSG', 'PSG', '004170'), int: team('Internazionale', 'Inter', 'INT', '0068A8'),
  bar: team('Barcelona', 'Barcelona', 'BAR', 'A50044'), atm: team('Atlético Madrid', 'Atlético', 'ATM', 'CB3524'), juv: team('Juventus', 'Juventus', 'JUV', '000000'), mil: team('AC Milan', 'Milan', 'MIL', 'FB090B'),
  bvb: team('Borussia Dortmund', 'Dortmund', 'BVB', 'FDE100'), rbl: team('RB Leipzig', 'Leipzig', 'RBL', 'DD0741'), om: team('Marseille', 'Marseille', 'OM', '2FAEE0'), ol: team('Lyon', 'Lyon', 'OL', 'DA291C'),
  mia: team('Inter Miami CF', 'Inter Miami', 'MIA', 'F7B5CD'), lafc: team('LAFC', 'LAFC', 'LAFC', 'C39E6D'), aja: team('Ajax', 'Ajax', 'AJA', 'D2122E'), psv: team('PSV', 'PSV', 'PSV', 'ED1C24'),
};
const match = (id, slug, home, away, state, t, sc = [0, 0], o = {}) => [slug, { id, date: new Date(t).toISOString(), season: { slug: o.season || '' },
  competitions: [{ id, date: new Date(t).toISOString(), venue: { fullName: o.venue || 'Stand-in Stadium', address: { city: o.city || '' } }, broadcasts: o.tv ? [{ names: o.tv }] : [],
    details: (o.goals || []).map(([side, min, who]) => ({ scoringPlay: true, team: { id: (side === 'h' ? home : away).id }, clock: { displayValue: min }, athletesInvolved: [{ shortName: who, displayName: who }] })),
    competitors: [{ homeAway: 'home', team: home, form: o.form?.[0] || '', score: state === 'pre' ? '' : String(sc[0]), winner: state === 'post' && sc[0] > sc[1] }, { homeAway: 'away', team: away, form: o.form?.[1] || '', score: state === 'pre' ? '' : String(sc[1]), winner: state === 'post' && sc[1] > sc[0] }],
    status: { displayClock: o.clock || '', type: { state, completed: state === 'post', shortDetail: state === 'post' ? 'FT' : state === 'in' ? o.clock || "60'" : '3:00 PM', description: state === 'post' ? 'Full Time' : state === 'in' ? 'In Progress' : 'Scheduled' } } }] }];

/* the day: a live Premier League match, finals and matches to come in the other leagues */
const DAY = [
  match('m-pl1', 'eng.1', T.ars, T.mci, 'in', et(12, 8, 14, 0), [2, 1], { clock: "67'", venue: 'Emirates Stadium', city: 'London', tv: ['USA Network'], form: ['WWDWL', 'WDWWW'], goals: [['h', "12'", 'B. Saka'], ['a', "38'", 'E. Haaland'], ['h', "61'", 'M. Ødegaard']] }),
  match('m-pl2', 'eng.1', T.liv, T.che, 'pre', et(12, 8, 16, 30), [0, 0], { venue: 'Anfield', city: 'Liverpool', tv: ['Peacock'], form: ['WWWDW', 'LDWWD'] }),
  match('m-pl3', 'eng.1', T.tot, T.new, 'post', et(12, 8, 10, 0), [1, 1], { form: ['DLWDL', 'WDLWD'] }),
  match('m-cl1', 'uefa.champions', T.rma, T.bay, 'pre', et(12, 8, 15, 45), [0, 0], { venue: 'Santiago Bernabéu', city: 'Madrid', tv: ['Paramount+'], form: ['WWLWW', 'WWWDW'] }),
  match('m-cl2', 'uefa.champions', T.psg, T.int, 'pre', et(12, 8, 15, 45), [0, 0], { form: ['WDWWL', 'DWWLW'] }),
  match('m-es1', 'esp.1', T.bar, T.atm, 'pre', et(12, 8, 17, 0), [0, 0], { form: ['WWWWD', 'WLDWW'] }),
  match('m-it1', 'ita.1', T.juv, T.mil, 'in', et(12, 8, 14, 45), [0, 0], { clock: "31'", form: ['DDWLW', 'WLLDW'] }),
  match('m-de1', 'ger.1', T.bvb, T.rbl, 'post', et(12, 8, 9, 30), [3, 2], { form: ['WLWDW', 'LWDLW'] }),
  match('m-fr1', 'fra.1', T.om, T.ol, 'pre', et(12, 8, 18, 0), [0, 0]),
  match('m-us1', 'usa.1', T.mia, T.lafc, 'pre', et(12, 8, 20, 0), [0, 0], { tv: ['Apple TV'] }),
  match('m-nl1', 'ned.1', T.aja, T.psv, 'pre', et(12, 8, 13, 0 + 240), [0, 0]),
];

/* Floodlight's own forecasts (the list the Predictions page reads) and Kalshi's prices for the same matches */
const fc = (key, lg, h, a, probs, market, conf, ko) => { const pick = Object.entries(probs).sort((x, y) => y[1] - x[1])[0][0];
  return { key, sport: 'soccer', lg, home: h.displayName, away: a.displayName, pick, probs, market, top: probs[pick], conf, ko: Math.round(ko / 1000), score: [2, 1], xg: [1.7, 1.1] } };
const FORECASTS = { matches: [
  fc('f1', 'eng.1', T.liv, T.che, { home: .56, draw: .24, away: .20 }, { home: .49, draw: .26, away: .25 }, 'Strong', et(12, 8, 16, 30)),
  fc('f2', 'uefa.champions', T.rma, T.bay, { home: .41, draw: .27, away: .32 }, { home: .44, draw: .25, away: .31 }, 'Lean', et(12, 8, 15, 45)),
  fc('f3', 'esp.1', T.bar, T.atm, { home: .52, draw: .25, away: .23 }, { home: .50, draw: .26, away: .24 }, 'Lean', et(12, 8, 17, 0)),
  fc('f4', 'eng.1', T.ars, T.mci, { home: .38, draw: .28, away: .34 }, { home: .40, draw: .27, away: .33 }, 'Toss-up', et(12, 8, 14, 0)),
  fc('f5', 'uefa.champions', T.psg, T.int, { home: .47, draw: .27, away: .26 }, null, 'Lean', et(12, 8, 15, 45)),
] };
const kx = (series, h, a, ph, pd, pa) => ({ event_ticker: `KX${series}GAME-26DEC08${h.abbreviation}${a.abbreviation}`, title: `${h.displayName} vs ${a.displayName}`,
  markets: [[h.displayName, ph], ['Tie', pd], [a.displayName, pa]].map(([lbl, p], i) => ({ ticker: `KX${series}-${i}`, yes_sub_title: lbl, yes_bid_dollars: (p - .01).toFixed(2), yes_ask_dollars: (p + .01).toFixed(2), last_price_dollars: p.toFixed(2), previous_price_dollars: (p - .02).toFixed(2), volume_fp: 1200 })) });
const KALSHI = { EPL: [kx('EPL', T.liv, T.che, .49, .26, .25), kx('EPL', T.ars, T.mci, .62, .24, .14)], UCL: [kx('UCL', T.rma, T.bay, .44, .25, .31)], LALIGA: [kx('LALIGA', T.bar, T.atm, .50, .26, .24)] };

/* one match in full: Arsenal v Manchester City, 67 minutes in */
const person = (id, name, last) => ({ id: String(id), displayName: name, lastName: last || name.split(' ').slice(-1)[0], shortName: name });
const XI = (base, names) => names.map(([name, pos, num, place], i) => ({ starter: i < 11, jersey: String(num), formationPlace: String(place || i + 1), position: { abbreviation: pos }, athlete: person(base + i, name), subbedIn: i === 11, subbedOut: i === 9, stats: [] }));
const ARS_XI = XI(7000, [['David Raya', 'G', 22], ['Ben White', 'RB', 4], ['William Saliba', 'CD-R', 2], ['Gabriel Magalhães', 'CD-L', 6], ['Jurriën Timber', 'LB', 12], ['Declan Rice', 'DM', 41], ['Martin Ødegaard', 'CM-R', 8], ['Mikel Merino', 'CM-L', 23], ['Bukayo Saka', 'RF', 7], ['Kai Havertz', 'CF', 29], ['Gabriel Martinelli', 'LF', 11], ['Leandro Trossard', 'F', 19], ['Jorginho', 'M', 20]]);
const MCI_XI = XI(7100, [['Ederson', 'G', 31], ['Kyle Walker', 'RB', 2], ['Rúben Dias', 'CD-R', 3], ['Joško Gvardiol', 'CD-L', 24], ['Nathan Aké', 'LB', 6], ['Rodri', 'DM', 16], ['Kevin De Bruyne', 'CM-R', 17], ['Bernardo Silva', 'CM-L', 20], ['Phil Foden', 'RF', 47], ['Erling Haaland', 'CF', 9], ['Jack Grealish', 'LF', 10], ['Julián Álvarez', 'F', 19], ['Mateo Kovačić', 'M', 8]]);
const key = (id, type, text, clock, t, who, scoring) => ({ id: String(id), type: { type, text }, text: `${who} (${t.displayName}) ${text}`, shortText: `${who} ${text}`, clock: { displayValue: clock }, period: { number: parseInt(clock) > 45 ? 2 : 1 }, team: { id: t.id, displayName: t.displayName }, scoringPlay: !!scoring, participants: [{ athlete: person(1, who) }] });
const five = (t, rs) => ({ team: { id: t.id, displayName: t.displayName }, events: rs.map(([r, opp, score, at], i) => ({ id: `l5-${t.id}-${i}`, gameResult: r, opponent: { displayName: opp, abbreviation: opp.slice(0, 3).toUpperCase() }, score, atVs: at || 'vs', gameDate: new Date(NOW - (i + 1) * 6 * 864e5).toISOString() })) });
const h2h = (id, d, home, away, hs, as, lg) => ({ id, gameDate: new Date(d).toISOString(), homeTeamId: home.id, awayTeamId: away.id, homeTeamScore: String(hs), awayTeamScore: String(as), leagueName: lg });
const row = (rank, t, p, w, d, l, gd, pts, note) => ({ team: { id: t.id, displayName: t.displayName, shortDisplayName: t.shortDisplayName, logos: [{ href: t.logo }] }, ...(note ? { note } : {}),
  stats: [['rank', rank], ['gamesPlayed', p], ['wins', w], ['ties', d], ['losses', l], ['pointDifferential', (gd > 0 ? '+' : '') + gd], ['points', pts], ['pointsFor', p * 2 + Math.max(0, gd)], ['pointsAgainst', p * 2 + Math.max(0, gd) - gd]].map(([name, v]) => ({ name, value: v, displayValue: String(v) })) });
const CL = { color: '#4FD1AE', description: 'Champions League' };
const TABLE = { name: 'English Premier League', standings: { entries: [row(1, T.liv, 14, 11, 2, 1, 21, 35, CL), row(2, T.ars, 14, 9, 3, 2, 15, 30, CL), row(3, T.mci, 14, 9, 2, 3, 14, 29, CL), row(4, T.che, 14, 8, 3, 3, 10, 27, CL), row(5, T.new, 14, 7, 3, 4, 6, 24), row(6, T.tot, 14, 6, 4, 4, 5, 22)] } };
const SUMMARY = {
  header: { league: { slug: 'eng.1', name: 'English Premier League' }, competitions: [{ date: new Date(et(12, 8, 14, 0)).toISOString(), status: { displayClock: "67'", type: { state: 'in', shortDetail: "67'", description: 'In Progress' } },
    competitors: [{ homeAway: 'home', team: T.ars, score: '2', record: [{ type: 'total', displayValue: '9-3-2' }] }, { homeAway: 'away', team: T.mci, score: '1', record: [{ type: 'total', displayValue: '9-2-3' }] }] }] },
  keyEvents: [key(1, 'kickoff', 'Kick-off', "0'", T.ars, 'First half', false), key(2, 'goal', 'Goal', "12'", T.ars, 'Bukayo Saka', true), key(3, 'yellow-card', 'Yellow card', "27'", T.mci, 'Rodri', false),
    key(4, 'goal', 'Goal', "38'", T.mci, 'Erling Haaland', true), key(5, 'substitution', 'Substitution', "58'", T.ars, 'Leandro Trossard', false), key(6, 'goal', 'Goal', "61'", T.ars, 'Martin Ødegaard', true)],
  commentary: [["12'", 'Goal! Arsenal 1, Manchester City 0. Bukayo Saka, left footed shot from the right side of the box.', 'goal', T.ars], ["38'", 'Goal! Arsenal 1, Manchester City 1. Erling Haaland, header from the centre of the box.', 'goal', T.mci],
    ["61'", 'Goal! Arsenal 2, Manchester City 1. Martin Ødegaard, right footed shot from outside the box.', 'goal', T.ars], ["66'", 'Corner, Manchester City. Conceded by William Saliba.', 'corner-kick', T.mci]].map(([time, text, type, t], i) => ({ sequence: i, time: { displayValue: time }, text, play: { type: { type }, team: { id: t.id, displayName: t.displayName }, clock: { displayValue: time } } })),
  rosters: [{ homeAway: 'home', team: T.ars, formation: '4-3-3', roster: ARS_XI }, { homeAway: 'away', team: T.mci, formation: '4-3-3', roster: MCI_XI }],
  boxscore: { teams: [[T.ars, 'home', [48, 11, 5, 4, .86]], [T.mci, 'away', [52, 9, 3, 6, .89]]].map(([t, homeAway, v]) => ({ team: t, homeAway, statistics: [['possessionPct', v[0]], ['totalShots', v[1]], ['shotsOnTarget', v[2]], ['wonCorners', v[3]], ['passPct', v[4]]].map(([name, x]) => ({ name, displayValue: String(x) })) })) },
  lastFiveGames: [five(T.ars, [['W', 'Chelsea', '2-0'], ['W', 'Brighton', '3-1', '@'], ['D', 'Liverpool', '1-1'], ['W', 'Everton', '1-0', '@'], ['L', 'Newcastle', '0-1']]), five(T.mci, [['W', 'Tottenham', '4-1'], ['D', 'Aston Villa', '2-2', '@'], ['W', 'Fulham', '2-0'], ['W', 'Wolves', '3-0', '@'], ['W', 'Brentford', '2-1']])],
  headToHeadGames: [{ team: { id: T.ars.id }, events: [h2h('h1', et(9, 20, 11), T.mci, T.ars, 2, 2, 'Premier League'), h2h('h2', et(3, 31, 11), T.mci, T.ars, 0, 0, 'Premier League'), h2h('h3', Date.UTC(2025, 9, 8, 15), T.ars, T.mci, 1, 0, 'Premier League'),
    h2h('h4', Date.UTC(2025, 3, 26, 19), T.mci, T.ars, 4, 1, 'Premier League'), h2h('h5', Date.UTC(2025, 1, 15, 19), T.ars, T.mci, 1, 3, 'Premier League')] }],
  standings: { groups: [{ header: 'Premier League', standings: TABLE.standings }] },
  gameInfo: { venue: { fullName: 'Emirates Stadium' }, attendance: 60204 }, broadcasts: [],
};

const json = (r, body) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
// o.day: another list of matches; o.forecasts === false: the forecast list is empty; o.scoreboardDown: every scoreboard read fails from now on
async function feeds(ctx, o = {}) {
  const day = o.day || DAY, state = { down: false };
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/[^/]+\/scoreboard/, r => {
    if (state.down) return r.abort();
    const u = new URL(r.request().url()), slug = /soccer\/([^/]+)\/scoreboard/.exec(u.pathname)[1], d = u.searchParams.get('dates');
    return json(r, { events: day.filter(([sl, e]) => sl === slug && (!d || ymdET(Date.parse(e.date)) === d)).map(([, e]) => e), leagues: [{ abbreviation: slug, logos: [{ href: `https://a.espncdn.com/i/leaguelogos/soccer/500/${slug}.png` }] }] });
  });
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/soccer\/[^/]+\/summary/, r => { const id = new URL(r.request().url()).searchParams.get('event');
    if (id === 'm-pl1') return json(r, SUMMARY);
    const hit = day.find(([, e]) => e.id === id); if (!hit) return r.fulfill({ status: 404, body: '{}' });
    const c = hit[1].competitions[0], [h, a] = c.competitors.map(x => x.team);
    return json(r, { header: { league: { slug: hit[0], name: '' }, competitions: [{ date: c.date, status: c.status, competitors: c.competitors }] }, keyEvents: [], rosters: [], boxscore: { teams: [] },
      lastFiveGames: [five(h, [['W', 'Villa', '2-0'], ['W', 'Leeds', '3-1', '@'], ['W', 'Fulham', '1-0'], ['D', 'Everton', '1-1', '@'], ['W', 'Wolves', '2-0']]), five(a, [['L', 'Bournemouth', '0-1'], ['D', 'Brighton', '2-2', '@'], ['W', 'Burnley', '2-0'], ['W', 'Leeds', '1-0', '@'], ['D', 'Palace', '0-0']])],
      headToHeadGames: [{ team: { id: h.id }, events: [h2h('x1', et(5, 4, 11), a, h, 1, 2, 'Premier League'), h2h('x2', Date.UTC(2025, 9, 20, 15), h, a, 4, 1, 'Premier League'), h2h('x3', Date.UTC(2025, 0, 31, 19), a, h, 1, 1, 'Premier League')] }],
      standings: hit[0] === 'eng.1' ? SUMMARY.standings : undefined, gameInfo: { venue: c.venue } }) });
  await ctx.route(/site\.api\.espn\.com\/apis\/v2\/sports\/soccer\/[^/]+\/standings/, r => /eng\.1/.test(r.request().url()) ? json(r, TABLE) : json(r, {}));
  await ctx.route(/a\.espncdn\.com\/i\/(teamlogos|headshots|leaguelogos)/, r => r.abort());   // no crest files here: the page's own monograms stand in
  await ctx.route('**/api/forecast/list', r => json(r, o.forecasts === false ? { matches: [] } : FORECASTS));
  await ctx.route('**/api/kalshi/events**', r => { const s = /series_ticker=KX([A-Z0-9]+?)(GAME|SPREAD|TOTAL)/.exec(r.request().url()); return json(r, { events: s && s[2] === 'GAME' ? KALSHI[s[1]] || [] : [] }) });
  await ctx.route('**/api/img/**', r => r.fulfill({ status: 404, body: '' }));
  await ctx.route('**/api/fm/**', r => json(r, {}));
  return state;
}
module.exports = { feeds, DAY, T, NOW, TZ, et, match, FORECASTS, SUMMARY };
