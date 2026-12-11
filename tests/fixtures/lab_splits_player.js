// A stand-in Lab player for the Splits tests (tests/ui_lab_splits.test.js, tests/labsplits.test.js): 70 NBA games over
// two seasons, newest first, with a playoff run, varied rest and minutes, and twelve opponents. Deterministic.
function player() {
  const opps = [['Boston Celtics', 'BOS'], ['Denver Nuggets', 'DEN'], ['Memphis Grizzlies', 'MEM'], ['Los Angeles Lakers', 'LAL'], ['Phoenix Suns', 'PHX'], ['Golden State Warriors', 'GS'],
    ['Dallas Mavericks', 'DAL'], ['Miami Heat', 'MIA'], ['New York Knicks', 'NY'], ['Sacramento Kings', 'SAC'], ['Utah Jazz', 'UTAH'], ['Houston Rockets', 'HOU']];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const games = []; let d = new Date('2026-12-09T12:00:00Z');
  for (let i = 0; i < 70; i++) {
    const [opp, ab] = opps[Math.floor(rnd() * opps.length)], min = Math.round(22 + rnd() * 18), pts = Math.round(min * (.6 + rnd() * .45));
    games.push({ id: 'g' + i, date: d.toISOString().slice(0, 10), opp, oppAbbr: ab, home: rnd() > .5, comp: i >= 22 && i < 30 ? 'Playoffs' : 'Regular season', res: rnd() > .45 ? 'W' : 'L',
      score: '110-104', min, v: { pts, reb: Math.round(rnd() * 12), ast: Math.round(rnd() * 9) } });
    d = new Date(d - (1 + Math.floor(rnd() * 3.2)) * 864e5); if (i === 29) d = new Date(d - 120 * 864e5);
  }
  return { sport: 'nba', sportLabel: 'NBA', kind: 'player', name: 'Anthony Edwards', team: 'Minnesota Timberwolves', photo: '', crest: '', pos: '#5 · SG',
    next: { opp: 'Boston Celtics', date: '2026-12-11T17:00:00Z', home: null }, want: null, teamOk: true, teamNote: '', bookTeam: '', fid: '', registry: null, seasonStart: '2026-10-21',
    stats: [{ k: 'pts', l: 'Points', n: 70 }, { k: 'reb', l: 'Rebounds', n: 70 }, { k: 'ast', l: 'Assists', n: 70 }], games,
    lines: [{ k: 'pts', line: 25.5, book: 'prizepicks', kind: 'standard', pOver: .5, opp: 'BOS', start: '', team: 'MIN', mid: '', status: '' }], linesGone: [], at: 0 };
}
module.exports = { player };
