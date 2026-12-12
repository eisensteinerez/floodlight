// Stand-in ESPN team lists and player search for the onboarding checks (Agent 8). Real team names; no logos.
const NBA = [['13', 'Lakers', 'Los Angeles Lakers', 'LAL'], ['2', 'Celtics', 'Boston Celtics', 'BOS'], ['9', 'Warriors', 'Golden State Warriors', 'GS'], ['18', 'Knicks', 'New York Knicks', 'NY'],
  ['4', 'Bulls', 'Chicago Bulls', 'CHI'], ['14', 'Heat', 'Miami Heat', 'MIA'], ['25', 'Thunder', 'Oklahoma City Thunder', 'OKC'], ['7', 'Nuggets', 'Denver Nuggets', 'DEN'], ['19', 'Magic', 'Orlando Magic', 'ORL']];
const EPL = [['359', 'Arsenal', 'Arsenal', 'ARS'], ['364', 'Liverpool', 'Liverpool', 'LIV'], ['382', 'Man City', 'Manchester City', 'MNC'], ['360', 'Man United', 'Manchester United', 'MAN'], ['363', 'Chelsea', 'Chelsea', 'CHE'], ['367', 'Spurs', 'Tottenham Hotspur', 'TOT']];
const list = rows => ({ sports: [{ leagues: [{ teams: rows.map(([id, short, full, ab]) => ({ team: { id, shortDisplayName: short, displayName: full, name: short, abbreviation: ab, logos: [] } })) }] }] });
async function routeFeeds(ctx) {
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/([a-z-]+\/[a-z0-9.-]+)\/teams\?limit=400/, r => {
    const u = r.request().url(); r.fulfill({ contentType: 'application/json', body: JSON.stringify(list(/basketball\/nba/.test(u) ? NBA : /soccer\/eng\.1/.test(u) ? EPL : [])) });
  });
  await ctx.route(/apis\/common\/v3\/search/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [
    { id: '4066320', displayName: 'Desmond Bane', teamRelationships: [{ displayName: 'Orlando Magic' }], sport: 'basketball', league: 'nba' },
    { id: '4065648', displayName: 'Jayson Tatum', teamRelationships: [{ displayName: 'Boston Celtics' }], sport: 'basketball', league: 'nba' }] }) }));
}
module.exports = { routeFeeds };
