// Real game logs captured from the live site's /api/lab/player on Dec 12 2026 (Erez's account), trimmed to the
// columns the redesign shows. Local QA only: the redesign is checked against real numbers, real gaps between games
// and real lines, without the network. The .txt files in tests/fixtures/real/ hold one header line
// (name;team;pos;next opp;next date;lines), a "K" line naming the stat columns, then one game per line, newest first:
// yymmdd opp H|A W|L score [min] stats…  (NFL and MLB rows carry no minutes).
// A stand-in soccer player (clearly named "Stand-in Forward") covers soccer, which failed on the live site that day.
const fs = require('fs'), path = require('path');
const LABELS = { pts: 'Points', reb: 'Rebounds', ast: 'Assists', '3pm': '3-pointers made', '3pa': '3-pointers attempted', fga: 'Field goals attempted', fta: 'Free throws attempted', stl: 'Steals', blk: 'Blocks', to: 'Turnovers',
  pra: 'Pts + Reb + Ast', pr: 'Pts + Reb', pa: 'Pts + Ast', ra: 'Reb + Ast', stocks: 'Blocks + steals', min: 'Minutes',
  rec: 'Receptions', tgt: 'Targets', reyd: 'Receiving yards', relng: 'Longest reception', td: 'Touchdowns', ryd: 'Rushing yards', fs: 'Fantasy score',
  pk: 'Strikeouts', pout: 'Pitching outs', pha: 'Hits allowed', per: 'Earned runs', pbb: 'Walks allowed', pc: 'Pitch count',
  goals: 'Goals', assists: 'Assists', shots: 'Shots', sot: 'Shots on target', passes: 'Passes', touches: 'Touches', xg: 'Expected goals' };
const FULL = { CHI: 'Chicago Bulls', CLE: 'Cleveland', DAL: 'Dallas Mavericks', DET: 'Detroit', WSH: 'Washington', BKN: 'Brooklyn Nets', PHI: 'Philadelphia', BOS: 'Boston Celtics', MIL: 'Milwaukee',
  UTAH: 'Utah Jazz', SAC: 'Sacramento Kings', PHX: 'Phoenix Suns', TOR: 'Toronto Raptors', NY: 'New York Knicks', MIN: 'Minnesota', ATL: 'Atlanta', CHA: 'Charlotte Hornets',
  NO: 'New Orleans Saints', PIT: 'Pittsburgh', TEN: 'Tennessee Titans', BAL: 'Baltimore', MIA: 'Miami', JAX: 'Jacksonville Jaguars', HOU: 'Houston Texans', TB: 'Tampa Bay Buccaneers',
  ARI: 'Arizona Cardinals', BUF: 'Buffalo Bills', SF: 'San Francisco Giants', CIN: 'Cincinnati Reds', STL: 'St. Louis Cardinals', KC: 'Kansas City', CHC: 'Chicago Cubs', LAA: 'Los Angeles Angels', ATH: 'Athletics' };
const PHOTO = { 'Desmond Bane': 'https://a.espncdn.com/i/headshots/nba/players/full/4066320.png' };
function read(file, sport, now) {
  const lines = fs.readFileSync(path.join(__dirname, 'real', file), 'utf8').trim().split('\n');
  const [name, team, pos, nextOpp, nextDate, lineTxt] = lines[0].split(';');
  const keys = lines[1].split(' ').slice(1), hasMin = sport === 'nba';
  const games = lines.slice(2).map((ln, i) => {
    const f = ln.trim().split(/\s+/), d = f[0], date = `20${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4, 6)}T00:00:00`;
    const [opp, ha, res, score] = f.slice(1, 5); let rest = f.slice(5); const min = hasMin ? +rest.shift() : null;
    const v = {}; keys.forEach((k, j) => { if (rest[j] !== undefined && rest[j] !== '') v[k] = +rest[j] });
    if (sport === 'nba') { v.pra = v.pts + v.reb + v.ast; v.pr = v.pts + v.reb; v.pa = v.pts + v.ast; v.ra = v.reb + v.ast; v.stocks = v.stl + v.blk; v.min = min }
    return { id: `${sport}-${i}`, date, opp: FULL[opp] || opp, oppAbbr: opp, home: ha === 'H', comp: 'Regular season', res, score: score === '-' ? '' : score, min, v };
  });
  const stats = Object.keys(games[0].v).map(k => ({ k, l: LABELS[k] || k, n: games.filter(g => g.v[k] != null).length }));
  const book = (lineTxt || '').split(',').filter(Boolean).map(x => { const [k, rest] = x.split(':'); const [line, b] = rest.split('/'); return { k, line: +line, book: b, kind: 'standard', pOver: null } });
  return { sport, sportLabel: sport.toUpperCase(), name, team, photo: PHOTO[name] ? '/api/lab/img?u=' + encodeURIComponent(PHOTO[name]) : '', crest: '', pos,
    next: nextOpp ? { opp: nextOpp, date: nextDate, home: null } : null, want: null, teamOk: true, teamNote: '', fid: '', registry: null,
    seasonStart: sport === 'mlb' ? '2026-03-26T00:00:00+00:00' : sport === 'nfl' ? '2026-09-01T00:00:00+00:00' : '2026-09-01T00:00:00+00:00',
    stats, games, lines: book, linesGone: [], at: Math.floor((now || Date.parse('2026-12-12T18:00:00Z')) / 1000) };
}
function standInSoccer() {
  let s = 5; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const OPP = [['Chelsea', 'CHE'], ['Everton', 'EVE'], ['Brighton', 'BHA'], ['Fulham', 'FUL'], ['Wolves', 'WOL'], ['Newcastle', 'NEW']];
  const games = Array.from({ length: 24 }, (_, i) => { const shots = Math.round(r() * 6), sot = Math.min(shots, Math.round(r() * 3)), min = i === 6 ? 12 : 60 + Math.round(r() * 30);
    return { id: 'soc-' + i, date: new Date(Date.parse('2026-12-09T00:00:00Z') - i * 7 * 864e5).toISOString().slice(0, 10) + 'T00:00:00', opp: OPP[i % 6][0], oppAbbr: OPP[i % 6][1], home: i % 2 === 0,
      comp: 'Premier League', res: r() > .4 ? 'W' : 'L', score: '2-1', min, v: { goals: r() > .7 ? 1 : 0, assists: r() > .8 ? 1 : 0, shots, sot, passes: 18 + Math.round(r() * 25), touches: 35 + Math.round(r() * 30), xg: Math.round(r() * 80) / 100, min } } });
  return { sport: 'soccer', sportLabel: 'Soccer', name: 'Stand-in Forward', team: 'Stand-in FC', photo: '', crest: '', pos: '#9 · FW', next: { opp: 'Arsenal', date: '2026-12-13T15:00:00Z', home: true },
    want: null, teamOk: true, teamNote: '', fid: '', registry: null, seasonStart: '2026-08-01T00:00:00+00:00',
    stats: Object.keys(games[0].v).map(k => ({ k, l: LABELS[k] || k, n: games.length })), games, lines: [{ k: 'shots', line: 2.5, book: 'prizepicks', kind: 'standard' }], linesGone: [], at: Math.floor(Date.parse('2026-12-12T18:00:00Z') / 1000) };
}
const PLAYERS = { 'Desmond Bane': () => read('bane.txt', 'nba'), "Ja'Marr Chase": () => read('chase.txt', 'nfl'), 'Tarik Skubal': () => read('skubal.txt', 'mlb'), 'Stand-in Forward': standInSoccer };
// a player with only 3 games, and one with a very long name, for edge cases (stand-ins built from Bane's real rows)
PLAYERS['Short History'] = () => { const p = read('bane.txt', 'nba'); return { ...p, name: 'Short History', photo: '', games: p.games.slice(0, 3), stats: p.stats.map(s => ({ ...s, n: 3 })) } };
PLAYERS['Giannis Sina Ugo Antetokounmpo-Longname'] = () => ({ ...read('bane.txt', 'nba'), name: 'Giannis Sina Ugo Antetokounmpo-Longname', photo: '' });
// R1 (v3 batch 2): a stand-in with games his team played without him (lab.py "missed"): one plain DNP and one postponed
// game inside the last ten played. Bane's real rows; the two missed games are invented here to check the DNP rule.
PLAYERS['DNP Stand-in'] = () => ({ ...read('bane.txt', 'nba'), name: 'DNP Stand-in', photo: '', missedChecked: true, missed: [
  { id: 'nba-m1', date: '2026-12-08T00:00:00', opp: 'Miami', oppAbbr: 'MIA', home: true, comp: 'Regular season', res: 'W', score: '110-99', min: null, v: null, dnp: true, status: 'final', reason: '' },
  { id: 'nba-m2', date: '2026-12-01T00:00:00', opp: 'New York Knicks', oppAbbr: 'NY', home: false, comp: 'Regular season', res: '', score: '', min: null, v: null, dnp: false, status: 'postponed', reason: 'Postponed' }] });
function byName(name) { const f = PLAYERS[name]; return f ? f() : null }
module.exports = { byName, PLAYERS: Object.keys(PLAYERS) };
