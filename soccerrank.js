/* Floodlight · Soccer: which matches lead the day (the "Today" hero and the two beside it).
   Soccer only. The order: live, then to come, then finished; inside each, a match of a team you follow, then of a league you
   follow, then the bigger league (LEAGUE_TIER below), then for live the most advanced minute, for matches to come the soonest
   kick-off, and for finished ones the latest finish. One short reason says why the first match was chosen. */
(function (root) {
  /* League tiers, by ESPN league slug. Edit this list to change what leads the Soccer page: tier 1 first, then tier 2;
     a league not listed is tier 3. No league is treated specially anywhere else. */
  const LEAGUE_TIER = {
    // tier 1: the Champions League, the big five, and the major international tournaments
    'uefa.champions': 1, 'eng.1': 1, 'esp.1': 1, 'ger.1': 1, 'ita.1': 1, 'fra.1': 1, 'fifa.world': 1, 'uefa.euro': 1, 'conmebol.america': 1,
    // tier 2: the other European competitions, the domestic cups in the league list, and the next leagues down
    'uefa.europa': 2, 'uefa.europa.conf': 2, 'uefa.nations': 2, 'eng.2': 2,
    'eng.fa': 2, 'eng.league_cup': 2, 'esp.copa_del_rey': 2, 'ger.dfb_pokal': 2, 'ita.coppa_italia': 2,
    'por.1': 2, 'ned.1': 2, 'usa.1': 2, 'mex.1': 2, 'bra.1': 2, 'arg.1': 2, 'tur.1': 2, 'sco.1': 2, 'ksa.1': 2,
  };
  const tier = slug => LEAGUE_TIER[slug] || 3;
  const STATE = { in: 0, pre: 1, post: 2 };
  /* o.team(e): a team you follow plays; o.league(e): a league you follow; o.minute(e): the minute of a live match */
  function key(e, o = {}) {
    const st = STATE[e.state] ?? 1, mine = o.team && o.team(e) ? 0 : o.league && o.league(e) ? 1 : 2, t = +e.date || 0;
    return [st, mine, tier(e.slug), st === 0 ? -((o.minute && o.minute(e)) || 0) : st === 1 ? t : -t];
  }
  function compare(a, b, o) { const x = key(a, o), y = key(b, o); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0 }
  const rank = (evs, o) => [...evs].sort((a, b) => compare(a, b, o));
  // why the first match leads, in the briefing's words
  function why(e, evs, o = {}) {
    if (o.team && o.team(e)) return 'your team';
    if (o.league && o.league(e)) return 'a league you follow';
    if (e.state === 'in') return 'live now';
    const same = evs.filter(x => x.state === e.state), best = Math.min(...same.map(x => tier(x.slug)));
    const bigger = tier(e.slug) === best && same.some(x => tier(x.slug) > best);
    if (bigger) return 'biggest league on today’s slate';
    if (e.state === 'pre') return 'next to kick off';
    return 'the latest result';
  }
  const api = { LEAGUE_TIER, tier, key, compare, rank, why };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.flSoccerRank = api;
})(typeof window !== 'undefined' ? window : globalThis);
