const NOW = Date.UTC(2026, 11, 8, 19, 41), D = 864e5;
const bio = { athlete: { id: '1966', displayName: 'LeBron James', position: { abbreviation: 'F' }, team: { id: '13', displayName: 'Los Angeles Lakers', abbreviation: 'LAL' }, jersey: '23' } };
const vals = [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24];
const gamelog = { labels: ['MIN', 'FG', 'FG%', '3PT', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TO'], names: ['minutes', 'fieldGoalsMade-fieldGoalsAttempted', 'fieldGoalPct', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'points', 'totalRebounds', 'assists', 'steals', 'blocks', 'turnovers'],
  events: Object.fromEntries(vals.map((_, i) => ['g' + i, { gameDate: new Date(NOW - (i + 2) * D).toISOString(), atVs: i % 2 ? '@' : 'vs', opponent: { abbreviation: 'OPP', displayName: 'Opponents' }, gameResult: i % 3 ? 'W' : 'L', score: '110-100' }])),
  seasonTypes: [{ displayName: '2025-26 Regular Season', categories: [{ type: 'event', events: vals.map((v, i) => ({ eventId: 'g' + i, stats: [String(34 - (i % 4)), '10-19', '52.6', '2-6', String(v), '7', '8', '1', '1', '3'] })) }] }] };
const stats = { categories: [{ name: 'averages', labels: ['GP', 'MIN', 'PTS', 'REB', 'AST'], names: ['gamesPlayed', 'avgMinutes', 'avgPoints', 'avgRebounds', 'avgAssists'], statistics: [{ season: { year: 2025, displayName: '2024-25' }, teamSlug: 'los-angeles-lakers', stats: ['70', '34.9', '24.4', '7.8', '8.2'] }, { season: { year: 2026, displayName: '2025-26' }, teamSlug: 'los-angeles-lakers', stats: ['15', '33.1', '25.2', '7.1', '8.0'] }] }] };
const J = b => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
async function stub(ctx) {
  await ctx.route(/athletes\/1966\/gamelog/, r => r.fulfill(J(gamelog)));
  await ctx.route(/athletes\/1966\/stats/, r => r.fulfill(J(stats)));
  await ctx.route(/athletes\/1966\/splits/, r => r.fulfill(J({})));
  await ctx.route(/athletes\/1966(\?|$)/, r => r.fulfill(J(bio)));
}
module.exports = { NOW, stub };
