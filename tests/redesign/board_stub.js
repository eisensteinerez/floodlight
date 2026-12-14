// The Prop Board's stand-in feed for the redesign screenshots and tests (Dec 12 2026, Agent 5).
// The Lab board fixture (tests/fixtures/lab_board.js) is pinned to Dec 8, so on any later day every line in it has
// "started" and the board is empty. This moves it to now: start times keep their distance from the fixture's clock,
// game dates move by whole days, and the read times are a minute ago. It also adds three real lines for Desmond Bane
// (his real Dec 12 game log, tests/fixtures/real_players.js), so a row opens the Lab on a player it can show.
// Nothing here is shown on the live site.
//   const { routeBoard } = require('./board_stub'); await routeBoard(ctx, { hang, fail, none, mod })
const F = require('../fixtures/lab_board');
const REAL = require('../fixtures/real_players');
const D = 864e5;

const shiftDate = (iso, days) => { const d = new Date(iso + (iso.length <= 10 ? 'T12:00:00Z' : '')); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10) };

// Desmond Bane's real lines (Dec 12, Sleeper) on his real log, in the board's row shape
function bane(now) {
  const p = REAL.byName('Desmond Bane'); if (!p) return [];
  const start = now + 3 * 36e5, ms = { pts: [17.5, 'over'], reb: [3.5, 'under'], pa: [20.5, 'over'] }, LAB = { pts: 'Points', reb: 'Rebounds', pa: 'Pts + Ast' };
  return Object.entries(ms).map(([k, [line, side]], i) => {
    const games = p.games.filter(g => g.v && g.v[k] != null).map(g => [g.v[k], !!g.home, g.min ?? null, g.opp, g.oppAbbr, String(g.date).slice(0, 10)]);
    return { player: p.name, team: 'ORL', opp: 'PHI', k, label: LAB[k], line, side, start: new Date(start).toISOString(), photo: p.photo || '', books: ['sleeper'],
      offers: [{ book: 'sleeper', line }], games, l10: 0, adj: null, pMkt: null, edgeMkt: null, teamOk: true, teamName: 'Magic', mid: `nba:${p.name}:${k}`, status: 'open',
      eventId: 'ev-ORL-PHI', verifiedAt: Math.round(now / 1000) - 60, home: i % 2 === 0 };
  });
}

function board(sport, now = Date.now()) {
  const b = F.board(sport), dt = now - F.NOW, days = Math.round(dt / D);
  b.at = Math.round(now / 1000) - 60;
  b.rows = b.rows.map(r => ({ ...r, start: new Date(Date.parse(r.start) + dt).toISOString(), verifiedAt: Math.round(now / 1000) - 60,
    games: r.games.map(g => { const x = g.slice(); x[5] = shiftDate(x[5], days); return x }) }));
  if (sport === 'nba') b.rows = [...b.rows.filter(r => r.player !== 'Desmond Bane'), ...bane(now)];   // the fixture's stand-in Bane (on Memphis) gives way to the real one
  // ESPN ids, as the other fixtures carry them (Davis as in lc1, Bane from his headshot), so their names link to their pages
  const ESPN = { 'Anthony Davis': '6583', 'Desmond Bane': '4066320' };
  b.rows.forEach(r => { if (ESPN[r.player]) r.espnId = ESPN[r.player] });
  return b;
}

async function routeBoard(ctx, o = {}) {
  await ctx.route(/\/api\/lab\/board\?/, r => {
    if (o.hang) return;   // never answers: the skeleton, then the slow state
    const sp = new URL(r.request().url()).searchParams.get('sport') || 'nba';
    if (o.fail) return r.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: 'upstream timed out' }) });
    const b = board(sp);
    if (o.none) b.rows = [];
    if (o.mod) o.mod(b, sp);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(b) });
  });
}
module.exports = { board, routeBoard };
