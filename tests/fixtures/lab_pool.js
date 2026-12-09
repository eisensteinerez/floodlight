// A stand-in research pool (/api/lab/pool) for the browser tests: 18 NBA players on 8 teams, 40 games each, made by a
// fixed random walk so every run sees the same numbers. Stand-in data only: never shown on the live site.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
const TEAMS = ['MIN', 'MEM', 'BOS', 'LAL', 'DEN', 'PHX', 'NY', 'MIA', 'OKC', 'DAL', 'SA', 'GS', 'CLE', 'MIL', 'SAC', 'HOU'];
const P = [
  ['Anthony Edwards', 'MIN', 'MEM', 'SG', { pts: [27, 6], reb: [5.5, 2], ast: [5, 2], '3pm': [3.4, 1.5] }, { pts: 25.5, '3pm': 3.5 }],
  ['Rudy Gobert', 'MIN', 'MEM', 'C', { pts: [12, 4], reb: [11.5, 3], ast: [1.6, 1], '3pm': [0, 0] }, { reb: 11.5 }],
  ['Julius Randle', 'MIN', 'MEM', 'PF', { pts: [19, 5], reb: [7, 2.5], ast: [4.5, 2], '3pm': [1.6, 1] }, { pts: 18.5, reb: 6.5 }],
  ['Ja Morant', 'MEM', 'MIN', 'PG', { pts: [22, 6], reb: [4.5, 2], ast: [7.5, 2.5], '3pm': [1.8, 1.2] }, { pts: 22.5, ast: 7.5 }],
  ['Jaren Jackson Jr.', 'MEM', 'MIN', 'PF', { pts: [21, 5], reb: [6, 2], ast: [1.8, 1], '3pm': [2, 1.2] }, { pts: 21.5 }],
  ['Jayson Tatum', 'BOS', 'LAL', 'SF', { pts: [28, 6], reb: [8.5, 2.5], ast: [5, 2], '3pm': [3.1, 1.5] }, { pts: 27.5, reb: 8.5, '3pm': 2.5 }],
  ['Jaylen Brown', 'BOS', 'LAL', 'SG', { pts: [24, 5], reb: [5.5, 2], ast: [3.8, 1.5], '3pm': [2.2, 1.2] }, { pts: 23.5 }],
  ['LeBron James', 'LAL', 'BOS', 'SF', { pts: [24, 5], reb: [7.5, 2.5], ast: [8.5, 2.5], '3pm': [2.1, 1.2] }, { pts: 24.5, ast: 8.5, reb: 7.5 }],
  ['Luka Doncic', 'LAL', 'BOS', 'PG', { pts: [30, 7], reb: [8.5, 2.5], ast: [8.5, 2.5], '3pm': [3.5, 1.5] }, { pts: 29.5, ast: 8.5 }],
  ['Nikola Jokic', 'DEN', 'PHX', 'C', { pts: [27, 6], reb: [12.5, 3], ast: [9.5, 2.5], '3pm': [1.4, 1] }, { pts: 26.5, reb: 12.5, ast: 9.5 }],
  ['Jamal Murray', 'DEN', 'PHX', 'PG', { pts: [21, 6], reb: [4, 1.5], ast: [6, 2], '3pm': [2.6, 1.3] }, { pts: 20.5 }],
  ['Devin Booker', 'PHX', 'DEN', 'SG', { pts: [26, 6], reb: [4.5, 1.5], ast: [6.5, 2], '3pm': [2.4, 1.3] }, { pts: 26.5, ast: 6.5 }],
  ['Kevin Durant', 'PHX', 'DEN', 'SF', { pts: [26, 5], reb: [6.5, 2], ast: [4.5, 1.5], '3pm': [2.1, 1] }, { pts: 25.5 }],
  ['Jalen Brunson', 'NY', 'MIA', 'PG', { pts: [27, 6], reb: [3.5, 1.5], ast: [7, 2], '3pm': [2.6, 1.3] }, { pts: 26.5, ast: 6.5 }],
  ['Karl-Anthony Towns', 'NY', 'MIA', 'C', { pts: [24, 6], reb: [12.5, 3], ast: [3, 1.5], '3pm': [2.3, 1.3] }, { reb: 12.5, pts: 23.5 }],
  ['Bam Adebayo', 'MIA', 'NY', 'C', { pts: [18, 5], reb: [10, 3], ast: [4, 1.5], '3pm': [0.4, 0.6] }, { reb: 9.5 }],
  ['Tyler Herro', 'MIA', 'NY', 'SG', { pts: [23, 6], reb: [5, 2], ast: [5, 2], '3pm': [3.4, 1.5] }, { pts: 22.5, '3pm': 3.5 }],
  ['Shai Gilgeous-Alexander', 'OKC', 'DAL', 'PG', { pts: [31, 5], reb: [5.5, 2], ast: [6, 2], '3pm': [1.9, 1] }, { pts: 30.5 }],
];
// each opponent allows a little more or less to each position, so the matchups table has a shape
const SOFT = { MEM: { G: 3, F: -1, C: 1 }, MIA: { G: -2, F: 1, C: 3 }, PHX: { G: 2, F: 2, C: -2 }, BOS: { G: -3, F: -2, C: 0 }, DEN: { G: 1, F: -1, C: 2 }, LAL: { G: 2, F: 1, C: 3 } };
function pool(now = Date.now(), o = {}) {
  const r = rng(7), D = 864e5, cols = ['pts', 'reb', 'ast', 'pra', '3pm', 'min'];
  const labels = { pts: 'Points', reb: 'Rebounds', ast: 'Assists', pra: 'Pts + Reb + Ast', '3pm': '3-pointers made', min: 'Minutes' };
  const grp = pos => /C/.test(pos) && pos.length === 1 ? 'C' : /G/.test(pos) ? 'G' : 'F';
  const start = Math.floor((now + 3 * 3600e3) / 1000);
  const players = P.map(([name, team, opp, pos, m, lines], pi) => {
    let t = now - D, g = [];
    for (let i = 0; i < 40; i++) {
      const o = TEAMS[(pi * 3 + i * 5) % TEAMS.length] === team ? TEAMS[(pi + i + 1) % TEAMS.length] : TEAMS[(pi * 3 + i * 5) % TEAMS.length];
      const bump = (SOFT[o] || {})[grp(pos)] || 0, form = i < 10 && pi % 3 === 0 ? 1.12 : i < 10 && pi % 3 === 1 ? 0.9 : 1;
      const val = k => { const [mu, sd] = m[k]; if (!mu) return 0; const v = (mu + (k === 'pts' ? bump : bump / 3)) * form + (r() + r() + r() - 1.5) * sd * 1.4; return Math.max(0, Math.round(v)) };
      const pts = val('pts'), reb = val('reb'), ast = val('ast'), tp = Math.min(val('3pm'), Math.floor(pts / 3)), mn = Math.round(30 + r() * 10);
      g.push([new Date(t).toISOString().slice(0, 16), o, i % 2 ? 0 : 1, r() < .55 ? 'W' : 'L', mn, pts, reb, ast, pts + reb + ast, tp, mn]);
      t -= (r() < .25 ? 1 : r() < .7 ? 2 : 3) * D;
    }
    return { name, team, teamName: team, opp, pos, photo: '', fid: 'nba:' + (1000 + pi), start, g,
      lines: Object.entries(lines).map(([k, line], li) => ({ k, line, books: ['prizepicks', 'sleeper'], open: true, why: '', start,
        // the market's no-vig over chance at this line: every fourth player has no book pricing both sides (null)
        pOver: pi % 4 === 3 ? null : +(.5 + ((pi + li) % 5 - 2) * .03).toFixed(4) })) };
  });
  // o.shared: teammates share the first teammate's schedule (dates and opponents), and each later teammate sits out every
  // 4th game, so "teammate out" has games to count. Off by default, so the other tests keep their numbers.
  if (o.shared) { const lead = {}; players.forEach((p, i) => { const L = lead[p.team]; if (!L) { lead[p.team] = p; return }
    p.g = p.g.map((row, j) => [L.g[j][0], L.g[j][1], L.g[j][2], ...row.slice(3)]).filter((_, j) => j % 4 !== 1) }) }
  // each stat's prior as labtrends.py sends it (model/params/props_prior.json; pra and minutes have none fitted: neutral)
  const prior = { pts: { over: .5608, under: .5995, k: 100, fitted: true }, reb: { over: .5621, under: .6086, k: 100, fitted: true }, ast: { over: .5674, under: .6299, k: 40, fitted: true },
    '3pm': { over: .57, under: .6994, k: 5, fitted: true }, pra: { over: .5, under: .5, k: 16, fitted: false }, min: { over: .5, under: .5, k: 16, fitted: false } };
  return { sport: 'nba', at: Math.floor(now / 1000) - 60, fetched: Math.floor(now / 1000) - 120, cols, labels, prior, players, errors: [] };
}
module.exports = { pool };
