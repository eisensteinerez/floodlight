// Stand-in feeds for the Live page and the match centre (W4, Dec 13 2026). Layered over tests/ui_stub.js (routes added
// later answer first; anything not handled here falls back to it). It adds what ui_stub does not have: a soccer and a
// baseball scoreboard, a postponed game and a very long team name, and one ESPN-shaped game summary per sport with the
// sections each sport's feed really carries (basketball box score and leaders, football passing/rushing/receiving,
// soccer key events, lineups and possession, baseball innings with R/H/E plus batting and pitching, hockey goals with
// assists and power plays). These are test fixtures, not data the app shows anyone.
//   const { routeLive } = require('./live_stub'); await routeLive(ctx, { mode })
//   mode: undefined (normal) · 'empty' (no games on any board) · 'down' (every scoreboard answers 503)
//         · 'stale' (the first read of each board works, every later read fails)
const now = Date.now(), H = 36e5, CORS = { 'access-control-allow-origin': '*' };
const team = (id, name, short, abbr, color, logo = '') => ({ id, displayName: name, shortDisplayName: short, abbreviation: abbr, color, logo });
const T = {
  ars: team('359', 'Arsenal', 'Arsenal', 'ARS', 'E20520'), che: team('363', 'Chelsea', 'Chelsea', 'CHE', '144992'),
  liv: team('364', 'Liverpool', 'Liverpool', 'LIV', 'D11317'), whu: team('371', 'West Ham United', 'West Ham', 'WHU', '7C2C3B'),
  bha: team('331', 'Brighton & Hove Albion', 'Brighton', 'BHA', '0606FA'), wol: team('380', 'Wolverhampton Wanderers', 'Wolves', 'WOL', 'FDB913'),
  nyy: team('10', 'New York Yankees', 'Yankees', 'NYY', '003087'), bos: team('2', 'Boston Red Sox', 'Red Sox', 'BOS', 'BD3039'),
};
const comp = (id, a, b, state, sa, sb, t, detail, extra = {}) => ({ id, date: new Date(t).toISOString(), name: `${a.displayName} at ${b.displayName}`, season: { slug: extra.slug || '' },
  competitions: [{ id, date: new Date(t).toISOString(), venue: { fullName: extra.venue || 'Stand-in Stadium' }, broadcasts: extra.tv ? [{ market: 'national', names: extra.tv }] : [],
    competitionType: extra.comp ? { text: extra.comp } : undefined,
    competitors: [{ homeAway: 'home', team: b, score: state === 'pre' ? '' : String(sb), records: [{ summary: extra.recB || '' }], winner: state === 'post' && sb > sa },
                  { homeAway: 'away', team: a, score: state === 'pre' ? '' : String(sa), records: [{ summary: extra.recA || '' }], winner: state === 'post' && sa > sb }],
    status: { type: { state, completed: state === 'post', shortDetail: detail, detail, description: extra.desc || (state === 'in' ? 'In Progress' : state === 'post' ? 'Final' : 'Scheduled') } } }] });
// soccer reads home first; the scoreboard still lists home and away
const BOARD = {
  'soccer/all': [comp('701', T.che, T.ars, 'in', 1, 2, now - 1.2 * H, "67'", { comp: 'English Premier League', slug: 'eng.1', venue: 'Emirates Stadium', tv: ['Peacock'] }),
    comp('702', T.whu, T.liv, 'pre', 0, 0, now + 4 * H, '3:00 PM', { comp: 'English Premier League', slug: 'eng.1', venue: 'Anfield' }),
    comp('703', T.wol, T.bha, 'pre', 0, 0, now + 5 * H, 'Postponed', { comp: 'English Premier League', slug: 'eng.1', desc: 'Postponed' })],
  'baseball/mlb': [comp('801', T.bos, T.nyy, 'in', 3, 4, now - 2 * H, 'Top 7th', { venue: 'Yankee Stadium', recA: '88-74', recB: '94-68' })],
};
const ath = (id, name, pos, jersey) => ({ id: String(id), displayName: name, shortName: name.replace(/^(\S)\S*\s/, '$1. '), jersey: String(jersey), position: { abbreviation: pos } });

/* ---------- one summary per sport ---------- */
function header(ev, slug, lines) {
  const c = ev.competitions[0];
  return { league: { slug }, competitions: [{ date: c.date, status: c.status, competitors: c.competitors.map((x, i) => ({ ...x, linescores: (lines?.[x.homeAway] || []).map(v => ({ displayValue: String(v) })),
    ...(lines?.rhe ? { hits: lines.rhe[x.homeAway][1], errors: lines.rhe[x.homeAway][2] } : {}) })) }] };
}
const H2 = (c, k) => c.competitors.find(x => x.homeAway === k);
function nba(ev) {
  const c = ev.competitions[0], home = H2(c, 'home').team, away = H2(c, 'away').team, pre = c.status.type.state === 'pre';
  if (pre) return { header: header(ev, 'nba'), gameInfo: { venue: { fullName: 'Target Center' } }, broadcasts: [] };
  const names = ['MIN', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-', 'PTS'];
  const P = (t, rows) => ({ team: { id: t.id }, statistics: [{ names, labels: names, keys: [], athletes: rows.map(([id, n, pos, j, st, s]) => ({ athlete: ath(id, n, pos, j), starter: st, didNotPlay: !s, reason: s ? undefined : 'COACH\'S DECISION', stats: s || [] })),
    totals: ['', '33-71', '11-30', '11-14', '8', '30', '38', '20', '6', '4', '12', '18', '', '88'] }] });
  const lal = [['1966', 'LeBron James', 'F', 23, true, ['36', '10-19', '2-6', '3-4', '1', '7', '8', '9', '2', '1', '4', '2', '-3', '25']], ['4066', 'Anthony Davis', 'F', 3, true, ['34', '8-15', '0-1', '5-6', '3', '9', '12', '2', '1', '2', '1', '3', '+1', '21']],
    ['4395', 'Austin Reaves', 'G', 15, true, ['33', '6-14', '3-8', '2-2', '0', '3', '3', '4', '1', '0', '2', '2', '-4', '17']], ['3', 'D\'Angelo Russell', 'G', 1, true, ['28', '4-11', '3-7', '0-0', '0', '2', '2', '3', '1', '0', '2', '3', '-6', '11']],
    ['5', 'Rui Hachimura', 'F', 28, true, ['26', '3-7', '1-3', '1-2', '2', '4', '6', '1', '0', '1', '1', '4', '+2', '8']], ['6', 'Gabe Vincent', 'G', 7, false, ['14', '1-3', '1-3', '0-0', '0', '1', '1', '1', '1', '0', '1', '2', '-2', '3']],
    ['7', 'Jaxson Hayes', 'C', 11, false, ['12', '1-2', '0-0', '0-0', '2', '4', '6', '0', '0', '0', '1', '2', '+1', '2']], ['8', 'Christian Wood', 'F', 35, false, null]];
  const bos = [['4065', 'Jayson Tatum', 'F', 0, true, ['37', '10-21', '4-10', '4-5', '1', '8', '9', '5', '1', '0', '3', '2', '+5', '28']], ['3917376', 'Jaylen Brown', 'G', 7, true, ['35', '8-17', '2-6', '3-3', '1', '4', '5', '3', '2', '0', '2', '3', '+3', '21']],
    ['9', 'Kristaps Porzingis', 'C', 8, true, ['30', '6-12', '2-5', '2-2', '2', '6', '8', '1', '0', '3', '1', '4', '+4', '16']], ['10', 'Jrue Holiday', 'G', 4, true, ['33', '4-9', '2-5', '0-0', '1', '4', '5', '6', '2', '1', '1', '2', '+1', '10']],
    ['11', 'Derrick White', 'G', 9, true, ['32', '3-8', '2-6', '1-2', '0', '3', '3', '4', '1', '1', '1', '1', '+2', '9']], ['12', 'Al Horford', 'C', 42, false, ['18', '2-4', '2-3', '0-0', '1', '3', '4', '1', '0', '1', '0', '2', '-1', '6']]];
  const ts = (fg, fgp, tp, tpp, ft, reb, ast, to) => [{ name: 'fieldGoalsMade-fieldGoalsAttempted', label: 'FG', displayValue: fg }, { name: 'fieldGoalPct', label: 'Field Goal %', displayValue: fgp },
    { name: 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', label: '3PT', displayValue: tp }, { name: 'threePointFieldGoalPct', label: 'Three Point %', displayValue: tpp },
    { name: 'freeThrowsMade-freeThrowsAttempted', label: 'FT', displayValue: ft }, { name: 'totalRebounds', label: 'Rebounds', displayValue: reb }, { name: 'assists', label: 'Assists', displayValue: ast }, { name: 'turnovers', label: 'Turnovers', displayValue: to }];
  return { header: header(ev, 'nba', { away: [30, 20, 22, 16], home: [28, 24, 20, 18] }),
    plays: [
      { id: '1', text: 'Jump ball: Anthony Davis vs. Kristaps Porzingis', period: { number: 1 }, clock: { displayValue: '12:00' }, homeScore: 0, awayScore: 0, type: { text: 'Jumpball' } },
      { id: '2', text: 'LeBron James makes 2-foot layup', period: { number: 1 }, clock: { displayValue: '11:30' }, homeScore: 0, awayScore: 2, scoringPlay: true, team: { id: away.id } },
      { id: '3', text: 'Jayson Tatum makes 26-foot three point jumper', period: { number: 1 }, clock: { displayValue: '11:02' }, homeScore: 3, awayScore: 2, scoringPlay: true, team: { id: home.id } },
      { id: '4', text: 'End of the 1st Quarter', period: { number: 1 }, clock: { displayValue: '0:00' }, homeScore: 28, awayScore: 30, type: { text: 'End Period' } },
      { id: '5', text: 'End of the 2nd Quarter', period: { number: 2 }, clock: { displayValue: '0:00' }, homeScore: 52, awayScore: 50, type: { text: 'End Period' } },
      { id: '6', text: 'End of the 3rd Quarter', period: { number: 3 }, clock: { displayValue: '0:00' }, homeScore: 72, awayScore: 72, type: { text: 'End Period' } },
      { id: '7', text: 'Jaylen Brown makes 12-foot pullup jump shot', period: { number: 4 }, clock: { displayValue: '5:01' }, homeScore: 88, awayScore: 86, scoringPlay: true, team: { id: home.id } },
      { id: '8', text: 'Austin Reaves makes driving layup', period: { number: 4 }, clock: { displayValue: '4:40' }, homeScore: 88, awayScore: 88, scoringPlay: true, team: { id: away.id } },
      { id: '9', text: 'Jrue Holiday makes 9-foot floater', period: { number: 4 }, clock: { displayValue: '4:12' }, homeScore: 90, awayScore: 88, scoringPlay: true, team: { id: home.id } }],
    broadcasts: [{ media: { shortName: 'ESPN' }, type: { shortName: 'TV' }, market: { type: 'National' } }], gameInfo: { venue: { fullName: 'TD Garden' }, attendance: 19156 },
    leaders: [{ team: { id: away.id }, leaders: [{ displayName: 'Points', leaders: [{ athlete: ath('1966', 'LeBron James', 'F', 23), displayValue: '25' }] }, { displayName: 'Rebounds', leaders: [{ athlete: ath('4066', 'Anthony Davis', 'F', 3), displayValue: '12' }] }, { displayName: 'Assists', leaders: [{ athlete: ath('1966', 'LeBron James', 'F', 23), displayValue: '9' }] }] },
      { team: { id: home.id }, leaders: [{ displayName: 'Points', leaders: [{ athlete: ath('4065', 'Jayson Tatum', 'F', 0), displayValue: '28' }] }, { displayName: 'Rebounds', leaders: [{ athlete: ath('4065', 'Jayson Tatum', 'F', 0), displayValue: '9' }] }, { displayName: 'Assists', leaders: [{ athlete: ath('10', 'Jrue Holiday', 'G', 4), displayValue: '6' }] }] }],
    boxscore: { players: [P(away, lal), P(home, bos)], teams: [{ team: { id: away.id }, statistics: ts('33-71', '46.5', '10-28', '35.7', '12-16', '38', '20', '13') }, { team: { id: home.id }, statistics: ts('33-71', '46.5', '14-35', '40.0', '10-12', '43', '20', '8') }] } };
}
function nfl(ev) {
  const c = ev.competitions[0], home = H2(c, 'home').team, away = H2(c, 'away').team;
  if (c.status.type.state === 'pre') return { header: header(ev, 'nfl'), gameInfo: { venue: { fullName: 'Lincoln Financial Field' } } };
  const grp = (name, text, labels, rows) => ({ name, text, labels, names: labels, athletes: rows.map(([n, pos, s]) => ({ athlete: ath(n.length, n, pos, 0), stats: s })) });
  const side = (t, qb, rb, wr) => ({ team: { id: t.id }, statistics: [grp('passing', `${t.shortDisplayName} Passing`, ['C/ATT', 'YDS', 'AVG', 'TD', 'INT', 'SACKS', 'QBR', 'RTG'], qb), grp('rushing', `${t.shortDisplayName} Rushing`, ['CAR', 'YDS', 'AVG', 'TD', 'LONG'], rb), grp('receiving', `${t.shortDisplayName} Receiving`, ['REC', 'YDS', 'AVG', 'TD', 'LONG', 'TGTS'], wr)] });
  const ts = (fd, ty, py, ry, to, pos) => [{ name: 'firstDowns', label: '1st Downs', displayValue: fd }, { name: 'totalYards', label: 'Total Yards', displayValue: ty }, { name: 'netPassingYards', label: 'Passing', displayValue: py }, { name: 'rushingYards', label: 'Rushing', displayValue: ry }, { name: 'turnovers', label: 'Turnovers', displayValue: to }, { name: 'possessionTime', label: 'Possession', displayValue: pos }];
  return { header: header(ev, 'nfl', { away: [7, 3, 7], home: [3, 10, 7] }),
    drives: { previous: [{ team: { id: away.id }, plays: [{ id: 'd1', text: 'Josh Allen pass short right to Dalton Kincaid for 12 yards, TOUCHDOWN', period: { number: 1 }, clock: { displayValue: '6:12' }, homeScore: 0, awayScore: 7, scoringPlay: true }] },
      { team: { id: home.id }, plays: [{ id: 'd2', text: 'Harrison Butker 41 yard field goal is GOOD', period: { number: 1 }, clock: { displayValue: '1:03' }, homeScore: 3, awayScore: 7, scoringPlay: true }] },
      { team: { id: home.id }, plays: [{ id: 'd3', text: 'Patrick Mahomes pass deep left to Xavier Worthy for 38 yards, TOUCHDOWN', period: { number: 2 }, clock: { displayValue: '9:40' }, homeScore: 10, awayScore: 7, scoringPlay: true }] },
      { team: { id: away.id }, plays: [{ id: 'd4', text: 'Tyler Bass 47 yard field goal is GOOD', period: { number: 2 }, clock: { displayValue: '0:04' }, homeScore: 13, awayScore: 10, scoringPlay: true }] },
      { team: { id: away.id }, plays: [{ id: 'd5', text: 'James Cook 4 yard rush up the middle, TOUCHDOWN', period: { number: 3 }, clock: { displayValue: '11:20' }, homeScore: 13, awayScore: 17, scoringPlay: true }] },
      { team: { id: home.id }, plays: [{ id: 'd6', text: 'Isiah Pacheco 2 yard rush right end, TOUCHDOWN', period: { number: 3 }, clock: { displayValue: '8:01' }, homeScore: 20, awayScore: 17, scoringPlay: true }] }] },
    scoringPlays: [], situation: { downDistanceText: '2nd & 7 at BUF 38', possession: away.id, lastPlay: { text: 'James Cook rush left for 3 yards' } },
    gameInfo: { venue: { fullName: 'GEHA Field at Arrowhead Stadium' }, attendance: 73611 },
    leaders: [{ team: { id: away.id }, leaders: [{ displayName: 'Passing Yards', leaders: [{ athlete: ath(1, 'Josh Allen', 'QB', 17), displayValue: '18/27, 204 YDS, 1 TD' }] }, { displayName: 'Rushing Yards', leaders: [{ athlete: ath(2, 'James Cook', 'RB', 4), displayValue: '14 CAR, 71 YDS, 1 TD' }] }] },
      { team: { id: home.id }, leaders: [{ displayName: 'Passing Yards', leaders: [{ athlete: ath(3, 'Patrick Mahomes', 'QB', 15), displayValue: '20/31, 231 YDS, 1 TD' }] }, { displayName: 'Rushing Yards', leaders: [{ athlete: ath(4, 'Isiah Pacheco', 'RB', 10), displayValue: '11 CAR, 48 YDS, 1 TD' }] }] }],
    boxscore: { players: [side(away, [['Josh Allen', 'QB', ['18/27', '204', '7.6', '1', '0', '1-6', '68.2', '102.4']]], [['James Cook', 'RB', ['14', '71', '5.1', '1', '18']], ['Josh Allen', 'QB', ['4', '22', '5.5', '0', '11']]], [['Khalil Shakir', 'WR', ['6', '71', '11.8', '0', '22', '7']], ['Dalton Kincaid', 'TE', ['4', '52', '13.0', '1', '19', '5']]]),
      side(home, [['Patrick Mahomes', 'QB', ['20/31', '231', '7.5', '1', '1', '2-14', '55.1', '88.9']]], [['Isiah Pacheco', 'RB', ['11', '48', '4.4', '1', '12']]], [['Travis Kelce', 'TE', ['7', '68', '9.7', '0', '17', '9']], ['Xavier Worthy', 'WR', ['3', '61', '20.3', '1', '38', '5']]])],
      teams: [{ team: { id: away.id }, statistics: ts('17', '318', '198', '120', '0', '22:41') }, { team: { id: home.id }, statistics: ts('15', '295', '217', '78', '1', '20:18') }] } };
}
function nhl(ev) {
  const c = ev.competitions[0], home = H2(c, 'home').team, away = H2(c, 'away').team;
  const g = (id, per, clk, hs, as, t, scorer, assists, strength) => ({ id, text: `${scorer} Goal${assists.length ? ` (${assists.join(', ')})` : ''}`, period: { number: per }, clock: { displayValue: clk }, homeScore: hs, awayScore: as, scoringPlay: true, team: { id: t.id }, type: { text: 'Goal' },
    strength: { text: strength }, participants: [{ athlete: { displayName: scorer }, type: 'scorer' }, ...assists.map(a => ({ athlete: { displayName: a }, type: 'assister' }))] });
  const sk = ['G', 'A', '+/-', 'S', 'BS', 'PIM', 'HT', 'TOI'], gl = ['GA', 'SA', 'SV', 'SV%', 'TOI'];
  const side = (t, skaters, goalie) => ({ team: { id: t.id }, statistics: [{ name: 'forwards', labels: sk, names: sk, athletes: skaters.map(([n, p, s]) => ({ athlete: ath(n.length, n, p, 0), stats: s })) }, { name: 'goalies', labels: gl, names: gl, athletes: [{ athlete: ath(99, goalie[0], 'G', 31), stats: goalie[1] }] }] });
  const ts = (s, ppg, ppo, fo, h, b, pim) => [{ name: 'shotsTotal', label: 'Shots', displayValue: s }, { name: 'powerPlayGoals', label: 'Power Play Goals', displayValue: ppg }, { name: 'powerPlayOpportunities', label: 'Power Play Opportunities', displayValue: ppo }, { name: 'faceoffPercent', label: 'Faceoff Win %', displayValue: fo }, { name: 'hits', label: 'Hits', displayValue: h }, { name: 'blockedShots', label: 'Blocked Shots', displayValue: b }, { name: 'penaltyMinutes', label: 'Penalty Minutes', displayValue: pim }];
  return { header: header(ev, 'nhl', { away: [1, 1, 0], home: [0, 1, 1] }),
    plays: [g('h1', 1, '12:44', 0, 1, away, 'Artemi Panarin', ['Adam Fox', 'Vincent Trocheck'], 'Power Play'), { id: 'p1', text: 'Charlie McAvoy Hooking 2 minutes', period: { number: 1 }, clock: { displayValue: '11:02' }, type: { text: 'Penalty' }, team: { id: home.id } },
      g('h2', 2, '4:10', 1, 1, home, 'David Pastrnak', ['Brad Marchand'], 'Even Strength'), g('h3', 2, '15:31', 1, 2, away, 'Chris Kreider', ['Mika Zibanejad', 'Artemi Panarin'], 'Even Strength'),
      { id: 'e2', text: 'End of 2nd Period', period: { number: 2 }, clock: { displayValue: '20:00' }, type: { text: 'End Period' } }, g('h4', 3, '9:12', 2, 2, home, 'Charlie Coyle', [], 'Short Handed')],
    gameInfo: { venue: { fullName: 'TD Garden' }, attendance: 17850 },
    boxscore: { players: [side(away, [['Artemi Panarin', 'LW', ['1', '1', '+1', '4', '0', '0', '1', '19:22']], ['Chris Kreider', 'LW', ['1', '0', '+1', '3', '1', '0', '2', '17:40']], ['Adam Fox', 'D', ['0', '1', '0', '2', '2', '0', '0', '23:15']]], ['Igor Shesterkin', ['2', '27', '25', '.926', '50:00']]),
      side(home, [['David Pastrnak', 'RW', ['1', '0', '0', '6', '0', '0', '1', '18:51']], ['Charlie Coyle', 'C', ['1', '0', '+1', '2', '1', '0', '3', '16:20']], ['Brad Marchand', 'LW', ['0', '1', '0', '3', '0', '2', '2', '18:02']]], ['Jeremy Swayman', ['2', '24', '22', '.917', '50:00']])],
      teams: [{ team: { id: away.id }, statistics: ts('24', '1', '3', '47.2', '18', '14', '4') }, { team: { id: home.id }, statistics: ts('27', '0', '2', '52.8', '22', '11', '6') }] } };
}
function soccer(ev) {
  const c = ev.competitions[0], home = H2(c, 'home').team, away = H2(c, 'away').team;
  if (c.status.type.state === 'pre') return { header: header(ev, 'eng.1'), gameInfo: { venue: { fullName: c.venue.fullName } } };
  const ke = (id, slug, text, clk, t, who, extra = {}) => ({ id, type: { type: slug, text }, text: who ? `${text}: ${who}` : text, clock: { displayValue: clk }, period: { number: parseInt(clk, 10) > 45 ? 2 : 1 }, team: t ? { id: t.id } : undefined, participants: who ? [{ athlete: { displayName: who } }] : [], ...extra });
  const XI = (t, f, names) => ({ team: { id: t.id }, formation: f, roster: names.map(([n, pos, j, st, ext], i) => ({ athlete: { displayName: n }, jersey: String(j), position: { abbreviation: pos }, starter: st, subbedIn: !!(ext && ext.in), subbedOut: !!(ext && ext.out), formationPlace: st ? String(i + 1) : '0' })) });
  const ts = (pos, sh, on, cor, fo, yc) => [{ name: 'possessionPct', label: 'Possession', displayValue: pos }, { name: 'totalShots', label: 'SHOTS', displayValue: sh }, { name: 'shotsOnTarget', label: 'ON GOAL', displayValue: on }, { name: 'wonCorners', label: 'Corner Kicks', displayValue: cor }, { name: 'foulsCommitted', label: 'Fouls', displayValue: fo }, { name: 'yellowCards', label: 'Yellow Cards', displayValue: yc }];
  return { header: header(ev, 'eng.1'),
    keyEvents: [ke('k0', 'kickoff', 'Kickoff', "0'", null, ''), ke('k1', 'goal', 'Goal', "23'", home, 'Bukayo Saka', { scoringPlay: true }), ke('k2', 'yellow-card', 'Yellow Card', "31'", away, 'Moisés Caicedo'),
      ke('k3', 'halftime', 'Halftime', "45'+2'", null, ''), ke('k4', 'goal', 'Goal', "52'", away, 'Cole Palmer', { scoringPlay: true }), ke('k5', 'substitution', 'Substitution', "60'", home, 'Gabriel Martinelli'),
      ke('k6', 'goal', 'Goal', "64'", home, 'Martin Ødegaard', { scoringPlay: true })],
    rosters: [XI(home, '4-3-3', [['David Raya', 'G', 22, true], ['Ben White', 'RB', 4, true], ['William Saliba', 'CB', 2, true], ['Gabriel', 'CB', 6, true], ['Riccardo Calafiori', 'LB', 33, true], ['Martin Ødegaard', 'CM', 8, true], ['Declan Rice', 'CM', 41, true], ['Mikel Merino', 'CM', 23, true], ['Bukayo Saka', 'RW', 7, true], ['Kai Havertz', 'F', 29, true], ['Leandro Trossard', 'LW', 19, true, { out: true }], ['Gabriel Martinelli', 'LW', 11, false, { in: true }]]),
      XI(away, '4-2-3-1', [['Robert Sánchez', 'G', 1, true], ['Malo Gusto', 'RB', 27, true], ['Wesley Fofana', 'CB', 29, true], ['Levi Colwill', 'CB', 6, true], ['Marc Cucurella', 'LB', 3, true], ['Moisés Caicedo', 'DM', 25, true], ['Enzo Fernández', 'DM', 8, true], ['Pedro Neto', 'RW', 7, true], ['Cole Palmer', 'AM', 20, true], ['Noni Madueke', 'LW', 11, true], ['Nicolas Jackson', 'F', 15, true]])],
    gameInfo: { venue: { fullName: 'Emirates Stadium' }, attendance: 60274 },
    boxscore: { teams: [{ team: { id: home.id }, statistics: ts('58.4', '13', '6', '6', '9', '0') }, { team: { id: away.id }, statistics: ts('41.6', '8', '3', '2', '12', '1') }] } };
}
function mlb(ev) {
  const c = ev.competitions[0], home = H2(c, 'home').team, away = H2(c, 'away').team;
  const bat = ['H-AB', 'AB', 'R', 'H', 'RBI', 'HR', 'BB', 'K', 'AVG'], pit = ['IP', 'H', 'R', 'ER', 'BB', 'K', 'HR', 'PC-ST', 'ERA'];
  const side = (t, b, p) => ({ team: { id: t.id }, statistics: [{ type: 'batting', names: bat, labels: bat, athletes: b.map(([n, pos, s], i) => ({ athlete: ath(i + n.length, n, pos, 0), batOrder: i + 1, starter: true, stats: s })), totals: [] }, { type: 'pitching', names: pit, labels: pit, athletes: p.map(([n, s]) => ({ athlete: ath(n.length, n, 'P', 0), stats: s })) }] });
  return { header: header(ev, 'mlb', { away: [0, 1, 0, 0, 2, 0], home: [1, 0, 0, 3, 0, 0], rhe: { away: [3, 7, 1], home: [4, 8, 0] } }),
    plays: [{ id: 'b1', text: 'Aaron Judge homered to left (402 feet)', period: { number: 1 }, homeScore: 1, awayScore: 0, scoringPlay: true, team: { id: home.id } },
      { id: 'b2', text: 'Rafael Devers doubled to right, Jarren Duran scored', period: { number: 2 }, homeScore: 1, awayScore: 1, scoringPlay: true, team: { id: away.id } },
      { id: 'b3', text: 'Juan Soto homered to right, two runs scored', period: { number: 4 }, homeScore: 4, awayScore: 1, scoringPlay: true, team: { id: home.id } },
      { id: 'b4', text: 'Triston Casas homered to center, Rafael Devers scored', period: { number: 5 }, homeScore: 4, awayScore: 3, scoringPlay: true, team: { id: away.id } }],
    gameInfo: { venue: { fullName: 'Yankee Stadium' }, attendance: 46537 },
    boxscore: { players: [side(away, [['Jarren Duran', 'CF', ['1-3', '3', '1', '1', '0', '0', '0', '1', '.285']], ['Rafael Devers', '3B', ['2-3', '3', '1', '2', '1', '0', '0', '0', '.272']], ['Triston Casas', '1B', ['1-3', '3', '1', '1', '2', '1', '0', '1', '.248']]], [['Brayan Bello', ['5.1', '6', '4', '4', '2', '5', '2', '91-58', '4.12']]]),
      side(home, [['Juan Soto', 'RF', ['1-2', '2', '1', '1', '2', '1', '1', '0', '.288']], ['Aaron Judge', 'CF', ['2-3', '3', '1', '2', '1', '1', '0', '1', '.322']], ['Giancarlo Stanton', 'DH', ['0-3', '3', '0', '0', '0', '0', '0', '2', '.233']]], [['Gerrit Cole', ['6.0', '6', '3', '3', '1', '7', '1', '98-66', '3.41']]])],
      teams: [{ team: { id: away.id }, statistics: [{ name: 'batting', stats: [{ name: 'runs', displayValue: '3', abbreviation: 'R' }, { name: 'hits', displayValue: '7', abbreviation: 'H' }, { name: 'homeRuns', displayValue: '1', abbreviation: 'HR' }, { name: 'walks', displayValue: '2', abbreviation: 'BB' }, { name: 'strikeouts', displayValue: '9', abbreviation: 'K' }] }] },
        { team: { id: home.id }, statistics: [{ name: 'batting', stats: [{ name: 'runs', displayValue: '4', abbreviation: 'R' }, { name: 'hits', displayValue: '8', abbreviation: 'H' }, { name: 'homeRuns', displayValue: '2', abbreviation: 'HR' }, { name: 'walks', displayValue: '1', abbreviation: 'BB' }, { name: 'strikeouts', displayValue: '7', abbreviation: 'K' }] }] }] } };
}
const BY = { basketball: nba, football: nfl, hockey: nhl, soccer, baseball: mlb };

async function routeLive(ctx, o = {}) {
  const { BOARD: BASE } = require('../ui_stub');
  const all = () => [...Object.values(BASE || {}).flat(), ...Object.values(BOARD).flat()];
  const seen = new Set();
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/[a-z-]+\/[a-z.\-_0-9]+\/scoreboard/, r => {
    const m = /sports\/([a-z-]+\/[a-z.\-_0-9]+)\/scoreboard/.exec(r.request().url()), k = m[1];
    if (o.mode === 'down' || (o.mode === 'stale' && seen.has(k))) return r.fulfill({ status: 503, contentType: 'application/json', headers: CORS, body: '{}' });
    seen.add(k);
    if (o.mode === 'empty') return r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ events: [] }) });
    if (BOARD[k]) return r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ events: BOARD[k], leagues: [{ abbreviation: k.split('/')[1].toUpperCase() }] }) });
    return r.fallback();
  });
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/([a-z-]+)\/[a-z.\-_0-9]+\/summary/, r => {
    const u = new URL(r.request().url()), sport = /sports\/([a-z-]+)\//.exec(u.pathname)[1], id = u.searchParams.get('event');
    const ev = all().find(e => e.id === id); if (!ev || !BY[sport]) return r.fallback();
    r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify(BY[sport](ev)) });
  });
  /* a team's schedule (the Match Centre's team page, v4): every stand-in game of that team on the boards, in ESPN's
     schedule shape (scores as { value, displayValue }); o.sched: 'down' answers 503 */
  const { BOARD: BASE2 } = require('../ui_stub');
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/[a-z-]+\/[a-z.\-_0-9]+\/teams\/([^/]+)\/schedule/, r => {
    if (o.sched === 'down') return r.fulfill({ status: 503, contentType: 'application/json', headers: CORS, body: '{}' });
    const [, lg, id] = /sports\/([a-z-]+\/[a-z.\-_0-9]+)\/teams\/([^/]+)\/schedule/.exec(r.request().url()), sport = lg.split('/')[0];
    const boards = { ...(BASE2 || {}), ...BOARD }, mine = Object.entries(boards).filter(([k]) => k.split('/')[0] === sport).flatMap(([, v]) => v);
    const events = mine.filter(e => e.competitions[0].competitors.some(c => String(c.team.id) === id)).map(e => ({ id: e.id, date: e.date, name: e.name,
      competitions: [{ ...e.competitions[0], competitors: e.competitions[0].competitors.map(c => ({ ...c, score: c.score === '' ? undefined : { value: +c.score, displayValue: c.score } })) }] }));
    r.fulfill({ contentType: 'application/json', headers: CORS, body: JSON.stringify({ events }) });
  });
}
module.exports = { routeLive, BOARD };
