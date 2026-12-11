// A stand-in /api/lab/player answer for the browser tests: one NBA player, 30 games, every stat the Game log can show.
// Made by a fixed random walk so every run sees the same numbers. Stand-in data only: never shown on the live site.
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
const OPP = [['Portland Trail Blazers', 'POR'], ['Boston Celtics', 'BOS'], ['Minnesota Timberwolves', 'MIN'], ['Golden State Warriors', 'GS'], ['New Orleans Pelicans', 'NO'], ['Miami Heat', 'MIA'], ['Denver Nuggets', 'DEN'], ['Oklahoma City Thunder', 'OKC']];
const LABELS = { pts: 'Points', reb: 'Rebounds', ast: 'Assists', pra: 'Pts + Reb + Ast', pr: 'Pts + Reb', pa: 'Pts + Ast', ra: 'Reb + Ast', '3pm': '3-pointers made', '3pa': '3-pointers attempted', fgm: 'Field goals made', fga: 'Field goals attempted', ftm: 'Free throws made', fta: 'Free throws attempted', stl: 'Steals', blk: 'Blocks', to: 'Turnovers', pf: 'Personal fouls', min: 'Minutes' };
function player(o = {}) {
  const r = rng(11), now = o.now || Date.parse('2026-12-11T15:00:00Z'), D = 864e5, n = o.games ?? 30, games = [];
  for (let i = 0; i < n; i++) {
    const [opp, oppAbbr] = OPP[i % OPP.length], fga = 16 + Math.round(r() * 10), fgm = Math.round(fga * (0.4 + r() * 0.2)), tpa = 5 + Math.round(r() * 6), tpm = Math.min(fgm, Math.round(tpa * (0.25 + r() * 0.2)));
    const fta = Math.round(r() * 10), ftm = Math.round(fta * 0.8), pts = (fgm - tpm) * 2 + tpm * 3 + ftm, reb = 3 + Math.round(r() * 9), ast = 2 + Math.round(r() * 8), us = 98 + Math.round(r() * 30), them = 98 + Math.round(r() * 30);
    const v = { pts, reb, ast, pra: pts + reb + ast, pr: pts + reb, pa: pts + ast, ra: reb + ast, '3pm': tpm, '3pa': tpa, fgm, fga, ftm, fta, stl: Math.round(r() * 3), blk: Math.round(r() * 2), to: Math.round(r() * 5), pf: Math.round(r() * 5), min: 30 + Math.round(r() * 10) };
    games.push({ id: 'g' + i, date: new Date(now - (i * 2 + 1) * D).toISOString().slice(0, 10) + 'T00:00:00', opp, oppAbbr, home: i % 2 === 0, comp: i === 3 ? 'NBA Cup' : 'Regular season', res: us > them ? 'W' : 'L', score: `${us}-${them}`, min: v.min, v });
  }
  const stats = Object.keys(LABELS).map(k => ({ k, l: LABELS[k], n: games.length }));
  return { name: 'Test Guard', team: 'Floodlight Testers', photo: '', sport: 'nba', seasonStart: new Date(now - 50 * D).toISOString().slice(0, 10), games, stats,
    lines: [{ k: 'pts', line: 24.5, book: 'prizepicks', kind: 'standard' }, { k: 'reb', line: 7.5, book: 'sleeper', kind: 'standard' }, { k: 'ast', line: 5.5, book: 'prizepicks', kind: 'standard' }], linesGone: [], next: null, at: Math.floor(now / 1000) };
}
module.exports = { player };
