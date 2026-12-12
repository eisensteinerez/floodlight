// Home's stand-in data for the redesign screenshots and tests (Agent 4, Dec 12 2026).
// The Lab board fixture (tests/fixtures/lab_board.js) is dated Dec 8; Home only ranks lines for games still ahead, so
// this helper serves the same rows with every start time and game date moved forward to "now". Nothing is invented:
// the rows, logs and prices are the fixture's own. `empty: true` serves an empty board (Home's empty state).
const BOARD = require('../fixtures/lab_board');
function shifted(sport, now = Date.now()) {
  const b = BOARD.board(sport), dt = now - BOARD.NOW;
  const day = s => new Date(+new Date(s + 'T12:00:00Z') + Math.floor(dt / BOARD.D) * BOARD.D).toISOString().slice(0, 10);
  return { ...b, at: Math.round(now / 1000) - 60, rows: b.rows.map(r => ({ ...r, start: new Date(+new Date(r.start) + dt).toISOString(), verifiedAt: Math.round(now / 1000) - 60,
    games: r.games.map(g => [g[0], g[1], g[2], g[3], g[4], day(g[5])]) })) };
}
async function homeRoutes(ctx, o = {}) {
  await ctx.route(/\/api\/lab\/board\?/, r => { const sp = new URL(r.request().url()).searchParams.get('sport') || 'nba';
    if (o.failBoard) return r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"upstream"}' });
    const body = o.empty ? { ...BOARD.board(sp), rows: [] } : shifted(sp);
    if (o.slowBoard) return setTimeout(() => r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {}), o.slowBoard);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }) });
}
module.exports = { homeRoutes, shifted };
