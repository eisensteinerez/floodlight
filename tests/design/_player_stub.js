const NOW = Date.UTC(2026, 11, 8, 19, 41), D = 864e5;
const bio = { athlete: { id: '1966', displayName: 'LeBron James', position: { abbreviation: 'F' }, team: { id: '13', displayName: 'Los Angeles Lakers', abbreviation: 'LAL' }, jersey: '23' } };
const vals = [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24];
const gamelog = { labels: ['MIN', 'FG', 'FG%', '3PT', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TO'], names: ['minutes', 'fieldGoalsMade-fieldGoalsAttempted', 'fieldGoalPct', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'points', 'totalRebounds', 'assists', 'steals', 'blocks', 'turnovers'],
  events: Object.fromEntries(vals.map((_, i) => ['g' + i, { gameDate: new Date(NOW - (i + 2) * D).toISOString(), atVs: i % 2 ? '@' : 'vs', opponent: { abbreviation: 'OPP', displayName: 'Opponents' }, gameResult: i % 3 ? 'W' : 'L', score: '110-100' }])),
  seasonTypes: [{ displayName: '2025-26 Regular Season', categories: [{ type: 'event', events: vals.map((v, i) => ({ eventId: 'g' + i, stats: [String(34 - (i % 4)), '10-19', '52.6', '2-6', String(v), '7', '8', '1', '1', '3'] })) }] }] };
const stats = { categories: [{ name: 'averages', labels: ['GP', 'MIN', 'PTS', 'REB', 'AST'], names: ['gamesPlayed', 'avgMinutes', 'avgPoints', 'avgRebounds', 'avgAssists'], statistics: [{ season: { year: 2025, displayName: '2024-25' }, teamSlug: 'los-angeles-lakers', stats: ['70', '34.9', '24.4', '7.8', '8.2'] }, { season: { year: 2026, displayName: '2025-26' }, teamSlug: 'los-angeles-lakers', stats: ['15', '33.1', '25.2', '7.1', '8.0'] }] }] };
const J = b => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
const H = 36e5;
// one open line for the player (Points over 24.5), as the verified board serves it
const row = { player: 'LeBron James', team: 'LAL', opp: 'BOS', k: 'pts', label: 'Points', line: 24.5, side: 'over', start: new Date(NOW + 5 * H).toISOString(), photo: '', books: ['prizepicks'], offers: [{ book: 'prizepicks', line: 24.5 }],
  games: vals.map((v, i) => [v, i % 2 === 0, 34, 'Celtics', 'BOS', new Date(NOW - (i + 2) * D).toISOString().slice(0, 10)]), l10: 0, teamOk: true, teamName: 'Lakers', mid: 'nba:LeBron James:pts', status: 'open', eventId: 'ev-LAL', verifiedAt: Math.round(NOW / 1000) - 60 };
const board = rows => ({ at: Math.round(NOW / 1000) - 60, checked: 40, ttl: 900, rows, removed: [], providers: { prizepicks: { ok: true } }, posts: {}, verified: true });
// a fixed NBA slate (one game tonight, long team names), so the game sheet's checks don't depend on the live schedule
const team = (id, name, short, abbr, color) => ({ id, displayName: name, shortDisplayName: short, name: short, abbreviation: abbr, color, logo: '' });
const slate = { events: [{ id: '401900001', date: new Date(NOW + 5 * H).toISOString(), competitions: [{ status: { type: { state: 'pre', shortDetail: '7:41 PM' } }, venue: { fullName: 'Crypto.com Arena', address: { city: 'Los Angeles', state: 'CA' } },
  competitors: [{ homeAway: 'home', team: team('13', 'Los Angeles Lakers', 'Lakers', 'LAL', '552583'), records: [{ summary: '14-9' }] }, { homeAway: 'away', team: team('2', 'Boston Celtics', 'Celtics', 'BOS', '008348'), records: [{ summary: '16-7' }] }] }] }] };
async function stubSlate(ctx) {
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/basketball\//, r => { const u = r.request().url(); r.fulfill(J(/\/nba\/scoreboard/.test(u) ? slate : /\/scoreboard/.test(u) ? { events: [] } : {})) });
  await ctx.route(/\/api\/bb\//, r => r.fulfill(J(/\/api\/bb\/day/.test(r.request().url()) ? { games: {}, meta: {} } : {})));
}
async function stub(ctx, o = {}) {
  if (o.slate) await stubSlate(ctx);
  if (o.line) await ctx.route(/\/api\/lab\/board\?sport=/, r => { const sp = new URL(r.request().url()).searchParams.get('sport'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board(sp === 'nba' ? [row] : [])) }) });
  await ctx.route(/athletes\/1966\/gamelog/, r => r.fulfill(J(gamelog)));
  await ctx.route(/athletes\/1966\/stats/, r => r.fulfill(J(stats)));
  await ctx.route(/athletes\/1966\/splits/, r => r.fulfill(J({})));
  await ctx.route(/athletes\/1966(\?|$)/, r => r.fulfill(J(bio)));
}
module.exports = { NOW, stub };
