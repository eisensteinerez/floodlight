// Stand-in player lines for the Lab Core browser tests and screenshots (tests/design/lc1_lab_core.test.js).
// A deterministic board: 36 NBA props across three games, 6 NHL props and 4 NFL props, with game logs long enough for
// L5, L10, L20, season and head-to-head windows. Values come from a seeded generator, so every run sees the same board.
// Nothing here is real data; it only exercises the page.
const NOW = Date.UTC(2026, 11, 8, 19, 41), H = 36e5, D = 864e5;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 };
const OPP = { MIN: ['Grizzlies', 'MEM'], MEM: ['Timberwolves', 'MIN'], BOS: ['Lakers', 'LAL'], LAL: ['Celtics', 'BOS'], DEN: ['Suns', 'PHX'], PHX: ['Nuggets', 'DEN'],
  NYR: ['Bruins', 'BOS'], BOSH: ['Rangers', 'NYR'], PHI: ['Raiders', 'LV'], LV: ['Eagles', 'PHI'] };
const OTHER = [['Warriors', 'GSW'], ['Knicks', 'NYK'], ['Heat', 'MIA'], ['Bucks', 'MIL'], ['Kings', 'SAC'], ['Mavericks', 'DAL']];
// a game log: newest first, [value, home, minutes, opponent, opponent abbreviation, date]
function log(mean, sd, n, team, bias = 0) {
  const [oppName, oppAbbr] = OPP[team] || ['Opponents', 'OPP'];
  return Array.from({ length: n }, (_, i) => {
    const vs = i % 6 === 2, o = vs ? [oppName, oppAbbr] : OTHER[i % OTHER.length];
    const v = Math.max(0, Math.round(mean + (i < 10 ? bias : 0) + sd * (rnd() * 2 - 1) * 1.6));
    return [v, i % 2 === 0, 30 + Math.round(rnd() * 8), o[0], o[1], new Date(NOW - (i + 1) * 2 * D).toISOString().slice(0, 10)];
  });
}
const BOOKS = ['prizepicks', 'sleeper', 'underdog'];
function row(sport, o, i) {
  const books = BOOKS.slice(0, 1 + (i % 3));
  const line = o.line, offers = books.map((b, j) => ({ book: b, line: j === 2 ? line + 1 : line, ...(b !== 'prizepicks' ? { pOver: .44 + (i % 7) * .02 } : {}) }));
  const games = log(o.mean, o.sd, o.n || 30, o.team, o.bias || 0);
  // the server's shrunk rates and the market's chance (propprior.py row_fields), worked the same way on this stand-in log
  const shrink = w => { const gs = games.slice(0, w).filter(g => g[0] !== line), h = gs.filter(g => g[0] > line).length, n = gs.length, k = 6, m = .55; return n ? { rate: Math.round((h + k * m) / (n + k) * 1e4) / 1e4, hit: h, n, k, m, prior: 'stand-in' } : null };
  const adj = { l5: shrink(5), l10: shrink(10), l20: shrink(20) }, ps = offers.filter(f => f.pOver != null && f.line === line).map(f => f.pOver);
  const pMkt = ps.length ? Math.round(ps.reduce((a, x) => a + x, 0) / ps.length * 1e4) / 1e4 : null, edgeMkt = pMkt == null || !adj.l10 ? null : Math.round((adj.l10.rate - pMkt) * 1000) / 10;
  return { player: o.player, team: o.team, opp: o.opp, k: o.k, label: o.label, line, side: 'over', start: new Date(NOW + (o.h || 4) * H).toISOString(), photo: '',
    books, offers, games, l10: 0, adj, pMkt, edgeMkt, teamOk: true, teamName: o.teamName,
    mid: `${sport}:${o.player}:${o.k}`, status: 'open', eventId: `ev-${[o.team, o.opp].sort().join('-')}`, verifiedAt: Math.round(NOW / 1000) - 60, home: i % 2 === 0,
    ...(o.from != null ? { lineFrom: o.from, openLine: o.from } : {}) };
}
const P = (player, team, opp, teamName, k, label, line, mean, sd, extra = {}) => ({ player, team, opp, teamName, k, label, line, mean, sd, ...extra });
const NBA_PLAYERS = [
  P('Anthony Edwards', 'MIN', 'MEM', 'Timberwolves', 'pts', 'Points', 26.5, 29, 5, { bias: 2, from: 25.5 }),
  P('Anthony Edwards', 'MIN', 'MEM', 'Timberwolves', 'reb', 'Rebounds', 5.5, 5.6, 2),
  P('Anthony Edwards', 'MIN', 'MEM', 'Timberwolves', 'fg3m', '3-pointers made', 3.5, 3.4, 1.5),
  P('Rudy Gobert', 'MIN', 'MEM', 'Timberwolves', 'reb', 'Rebounds', 11.5, 12.8, 2.5, { bias: 1 }),
  P('Rudy Gobert', 'MIN', 'MEM', 'Timberwolves', 'pts', 'Points', 12.5, 11.2, 3, { bias: -1.5 }),
  P('Julius Randle', 'MIN', 'MEM', 'Timberwolves', 'pts', 'Points', 19.5, 20.5, 4),
  P('Mike Conley', 'MIN', 'MEM', 'Timberwolves', 'ast', 'Assists', 5.5, 4.6, 1.6, { bias: -1 }),
  P('Ja Morant', 'MEM', 'MIN', 'Grizzlies', 'ast', 'Assists', 7.5, 8.6, 2, { bias: 1.5 }),
  P('Ja Morant', 'MEM', 'MIN', 'Grizzlies', 'pts', 'Points', 24.5, 24.8, 5, { n: 14 }),
  P('Jaren Jackson Jr.', 'MEM', 'MIN', 'Grizzlies', 'blk', 'Blocks', 1.5, 1.9, 1),
  P('Jaren Jackson Jr.', 'MEM', 'MIN', 'Grizzlies', 'pts', 'Points', 21.5, 21, 4.5),
  P('Desmond Bane', 'MEM', 'MIN', 'Grizzlies', 'fg3m', '3-pointers made', 2.5, 3.1, 1.4, { bias: .8 }),
  P('Desmond Bane', 'MEM', 'MIN', 'Grizzlies', 'pts', 'Points', 18.5, 17.6, 4, { from: 19.5 }),
  P('LeBron James', 'LAL', 'BOS', 'Lakers', 'pts', 'Points', 24.5, 26.2, 5, { h: 5.5 }),
  P('LeBron James', 'LAL', 'BOS', 'Lakers', 'ast', 'Assists', 7.5, 7.9, 2, { h: 5.5 }),
  P('LeBron James', 'LAL', 'BOS', 'Lakers', 'reb', 'Rebounds', 7.5, 7.1, 2, { h: 5.5 }),
  P('Anthony Davis', 'LAL', 'BOS', 'Lakers', 'reb', 'Rebounds', 11.5, 12.9, 2.6, { h: 5.5, bias: 1.2 }),
  P('Anthony Davis', 'LAL', 'BOS', 'Lakers', 'pts', 'Points', 25.5, 24.4, 5, { h: 5.5 }),
  P('Austin Reaves', 'LAL', 'BOS', 'Lakers', 'pts', 'Points', 17.5, 16.1, 4, { h: 5.5, bias: -1.5 }),
  P('Austin Reaves', 'LAL', 'BOS', 'Lakers', 'ast', 'Assists', 5.5, 5.4, 1.8, { h: 5.5, n: 8 }),
  P('Jayson Tatum', 'BOS', 'LAL', 'Celtics', 'pts', 'Points', 27.5, 28.4, 5, { h: 5.5 }),
  P('Jayson Tatum', 'BOS', 'LAL', 'Celtics', 'reb', 'Rebounds', 8.5, 8.9, 2.2, { h: 5.5 }),
  P('Jaylen Brown', 'BOS', 'LAL', 'Celtics', 'pts', 'Points', 23.5, 22.1, 4.5, { h: 5.5, bias: -1.8 }),
  P('Derrick White', 'BOS', 'LAL', 'Celtics', 'fg3m', '3-pointers made', 2.5, 2.9, 1.3, { h: 5.5 }),
  P('Kristaps Porzingis', 'BOS', 'LAL', 'Celtics', 'blk', 'Blocks', 1.5, 1.4, 1, { h: 5.5, n: 4 }),
  P('Nikola Jokic', 'DEN', 'PHX', 'Nuggets', 'pts', 'Points', 28.5, 29.6, 5, { h: 7 }),
  P('Nikola Jokic', 'DEN', 'PHX', 'Nuggets', 'reb', 'Rebounds', 12.5, 13.4, 2.6, { h: 7, bias: 1 }),
  P('Nikola Jokic', 'DEN', 'PHX', 'Nuggets', 'ast', 'Assists', 9.5, 10.6, 2.4, { h: 7, bias: 1 }),
  P('Jamal Murray', 'DEN', 'PHX', 'Nuggets', 'pts', 'Points', 21.5, 20.2, 5, { h: 7 }),
  P('Aaron Gordon', 'DEN', 'PHX', 'Nuggets', 'reb', 'Rebounds', 6.5, 6.1, 2, { h: 7, bias: -1 }),
  P('Devin Booker', 'PHX', 'DEN', 'Suns', 'pts', 'Points', 26.5, 27.9, 5, { h: 7, bias: 1.5 }),
  P('Devin Booker', 'PHX', 'DEN', 'Suns', 'ast', 'Assists', 6.5, 6.3, 2, { h: 7 }),
  P('Kevin Durant', 'PHX', 'DEN', 'Suns', 'pts', 'Points', 27.5, 26.9, 4.5, { h: 7 }),
  P('Kevin Durant', 'PHX', 'DEN', 'Suns', 'reb', 'Rebounds', 6.5, 6.8, 2, { h: 7 }),
  P('Jusuf Nurkic', 'PHX', 'DEN', 'Suns', 'reb', 'Rebounds', 9.5, 8.2, 2.4, { h: 7, bias: -1.6 }),
  P('Bradley Beal', 'PHX', 'DEN', 'Suns', 'pts', 'Points', 17.5, 17.9, 4, { h: 7 }),
];
const NHL_PLAYERS = [
  P('Artemi Panarin', 'NYR', 'BOSH', 'Rangers', 'sog', 'Shots on goal', 3.5, 3.9, 1.5, { h: 3 }),
  P('Mika Zibanejad', 'NYR', 'BOSH', 'Rangers', 'sog', 'Shots on goal', 2.5, 2.8, 1.3, { h: 3 }),
  P('Chris Kreider', 'NYR', 'BOSH', 'Rangers', 'pts', 'Points', .5, .7, .6, { h: 3 }),
  P('David Pastrnak', 'BOSH', 'NYR', 'Bruins', 'sog', 'Shots on goal', 4.5, 4.9, 1.6, { h: 3, bias: .6 }),
  P('Brad Marchand', 'BOSH', 'NYR', 'Bruins', 'sog', 'Shots on goal', 2.5, 2.3, 1.2, { h: 3 }),
  P('Charlie McAvoy', 'BOSH', 'NYR', 'Bruins', 'blk', 'Blocked shots', 1.5, 1.6, 1, { h: 3 }),
];
const NFL_PLAYERS = [
  P('Jalen Hurts', 'PHI', 'LV', 'Eagles', 'pyds', 'Passing yards', 215.5, 226, 35, { h: 20, n: 14 }),
  P('Saquon Barkley', 'PHI', 'LV', 'Eagles', 'ryds', 'Rushing yards', 92.5, 101, 28, { h: 20, n: 14 }),
  P('A.J. Brown', 'PHI', 'LV', 'Eagles', 'recyds', 'Receiving yards', 72.5, 70, 25, { h: 20, n: 14 }),
  P('Brock Bowers', 'LV', 'PHI', 'Raiders', 'rec', 'Receptions', 5.5, 6.1, 2, { h: 20, n: 14 }),
];
const NHL_OPP_FIX = r => ({ ...r, team: r.team === 'BOSH' ? 'BOS' : r.team, opp: r.opp === 'BOSH' ? 'BOS' : r.opp });
const ROWS = { nba: NBA_PLAYERS.map((o, i) => row('nba', o, i)), nhl: NHL_PLAYERS.map((o, i) => NHL_OPP_FIX(row('nhl', o, i))), nfl: NFL_PLAYERS.map((o, i) => row('nfl', o, i)) };
const board = sport => ({ at: Math.round(NOW / 1000) - 60, checked: 60, ttl: 900, rows: ROWS[sport] || [], removed: [], providers: { prizepicks: { ok: true }, sleeper: { ok: true }, underdog: { ok: true } }, posts: {}, verified: true });
module.exports = { NOW, H, D, ROWS, board };
