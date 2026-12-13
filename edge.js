/* Floodlight · picks: the one list Home and Predictions both read.
   A pick is a player prop from the Lab's board (the lines posted on PrizePicks and Sleeper today) or a match forecast
   the server has made. "Ours" is the Model estimate for that side of the line (flRead.estimate in statread.js, the
   one path every page uses). "Market" is the price a book posts for it, turned into a chance with the book's margin taken out; it
   is null when no book posts a two-sided price, and such a pick has no edge. Nothing here is made up: a sport with no
   lines today simply returns no picks. */
(() => {
  const SPORTS = [['nba', 'NBA', 'basketball'], ['nfl', 'NFL', 'football'], ['nhl', 'NHL', 'hockey'], ['mlb', 'MLB', 'baseball'], ['wnba', 'WNBA', 'basketball'], ['soccer', 'Soccer', 'soccer']];
  const YES = new Set(['win', 'btts', 'cs', 'dd', 'g1']);
  const cache = new Map();   // sport -> { at, promise, data }
  const TTL = 5 * 60000;
  // flBoardFetch: a page that reaches the server another way (the Lab opened inside Discord sends its pass) reads through it
  const get = (url, ms = 25000) => window.flBoardFetch ? window.flBoardFetch(url, ms) : flCore.fetchJSON(url, { lenient: true, timeout: ms, timeoutMessage: 'It took too long to answer.' });
  const fmt = v => Number.isInteger(v) ? String(v) : (+v).toFixed(1);

  function propPick(r, sport) {
    const games = (r.games || []).map(g => ({ v: g[0], home: g[1] == null ? null : !!g[1], min: g[2], opp: g[3] || '', oppAbbr: g[4] || '', date: g[5] ? Date.parse(g[5].length === 10 ? g[5] + 'T12:00:00Z' : g[5]) || null : null }));
    const yes = YES.has(r.k), pct = x => Math.round(x * 100);
    // the market: a two-sided price at this exact line, averaged when more than one book posts it
    const priced = (r.offers || []).filter(o => o.pOver != null && o.line === r.line);
    const mOver = priced.length ? priced.reduce((a, o) => a + o.pOver, 0) / priced.length : null;
    /* The Model estimate has one path for every page: flRead.estimate (statread.js, docs/definitions.md). It reads the
       meter on the published options, takes the side the model prefers on its own (over 50% for that side, never chosen
       by looking at the market, so a pick's edge can be negative when the market is keener than we are; an even reading
       keeps the board's side), and puts that side's chance through the calibration map fitted for this sport and stat. */
    const E = window.flRead?.estimate(games, { line: r.line, side: r.side === 'under' ? 'under' : 'over', yes, stat: r.k, sport, opp: r.opp, nextHome: r.home ?? null, date: r.start || null });
    if (!E) return null;
    const side = E.lean, over = side === 'over', ours = E.pLean;
    const market = mOver == null ? null : over ? mOver : 1 - mOver;
    // props model v2 only (fl.flag.propsV2): the meter's push chance, range and drivers for the evidence panel; flRead
    // hands back the reading it used when it can, otherwise the same reading is taken again for these extras
    const J = E.judge || (window.flMeter?.v2 ? window.flMeter.judge(games, { line: r.line, side, yes, stat: r.k, opp: r.opp, nextHome: r.home ?? null, date: r.start || null, sport }) || {} : {});
    const rawLean = E.method ? (E.side === side ? E.raw : 1 - E.raw) : null;
    // reasons, counted from the same games the reading uses
    const hits = n => { const gs = games.filter(g => g.v != null).slice(0, n).filter(g => g.v !== r.line); return gs.length ? { n: gs.length, hit: gs.filter(g => over ? g.v > r.line : g.v < r.line).length } : null };
    const h5 = hits(5), h10 = hits(10), h20 = hits(20), rate = h => h ? h.hit / h.n : null;
    // one sample for every sentence (market.js): "6 of 7 available games", "averaging 9.4 across those 7 games"
    const S = window.flMarket?.sample(games, r.line, side, yes), reasons = S ? [S.texts.hit, S.texts.avg, S.texts.run].filter(Boolean) : [];
    const start = r.start ? new Date(r.start) : null;
    return { id: `prop:${sport}:${r.player}:${r.k}:${r.line}`, sk: `prop:${sport}:${r.player}:${r.k}`, type: 'prop', sport, name: r.player, team: r.team || '', opp: r.opp || '', photo: r.photo || '',
      k: r.k, label: r.label, line: r.line, side, yes, text: yes ? `${r.label}: ${over ? 'Yes' : 'No'}` : `${over ? 'Over' : 'Under'} ${fmt(r.line)} ${String(r.label).toLowerCase()}`,
      ours, market, edge: market == null ? null : pct(ours) - pct(market), heat: pct(ours), n: E.n, reasons: reasons.slice(0, 3),
      // the books' team and the team of the player whose games were read disagree: the reading may be someone else's, so it is low confidence and says why
      conf: r.teamOk === false ? 'low' : E.conf, teamNote: r.teamOk === false ? (r.teamNote || 'The books’ team for this player does not match the team the stats come from.') : '',
      // who it is for: the player record's team (players.py), the same one every page shows; hold = being checked
      fid: r.fid || '', espnId: r.espnId || '', teamName: r.teamName || '', teamStatus: r.teamStatus || 'unknown', bookTeam: r.bookTeam || '', prev: r.prev || null, flags: r.flags || [], hold: !!r.hold,
      start: start && !isNaN(start) ? start : null, game: window.flFmt ? window.flFmt.matchup(r.team, r.opp, r.home ?? null) : [r.team, r.opp].filter(Boolean).join(r.home === false ? ' @ ' : ' vs '), gameKey: `${sport}:${[r.team, r.opp].filter(Boolean).sort().join('|') || r.player}`,
      books: r.books || [], l5: rate(h5), l10: rate(h10), l20: rate(h20), h10,
      // the server's shrunk hit rates (propprior.py: each stat's prior, so 10 of 10 is not read as certain), the
      // market's chance for this side, and the shrunk last-10 rate minus it in points (null when no book prices both sides)
      adj: side === r.side || !r.bySide ? r.adj || null : { l10: r.bySide[side]?.adj10 || null }, edgeMkt: r.bySide?.[side] ? r.bySide[side].edgeMkt ?? null : side === r.side ? r.edgeMkt ?? null : null, avg: S ? S.avg : r.avg, smp: S, mu: E.mu, sd: E.sd,
      games: games.slice(0, 60), offers: r.offers || [], neff: E.neff,   // the games and prices behind the reading, for the evidence panel   // mu and sd: what the reading expects, used to follow the pick live
      // v2 only (undefined with v1): the push chance at a whole-number line, the range for our chance, the top 3 factors
      pPush: J.p_push, range: J.interval, drivers: J.drivers, dist: J.dist, r: J.r, calibrated: J.calibrated, modelVersion: E.version, raw: rawLean,
      // the verified market service's record (markets.py): ids, status, the provider's real read time, the game it belongs to
      ...mrec(r),
      // running hot: the one rule (market.js hotRead), on this pick's own side and line, the same games every page reads
      hot: !!window.flMarket?.hotRead(games, r.line, side).hot };
  }
  const ms = v => v == null || v === '' ? null : typeof v === 'number' ? (v > 1e11 ? v : v * 1000) : (Date.parse(v) || null);
  const mrec = r => r.mid ? { mid: r.mid, marketId: r.mid, providerMarketId: r.providerMarketId || '', eventId: r.eventId || '', playerId: r.playerId || r.fid || '', teamId: r.teamId || '', oppId: r.oppId || '',
    league: r.league || '', status: r.status || 'awaiting_verification', statusLabel: r.statusLabel || '', removalReason: r.removalReason || '', verifiedAt: ms(r.verifiedAt), firstSeen: ms(r.firstSeen),
    closingLine: r.closingLine ?? null, openLine: r.openLine ?? null, lineFrom: r.lineFrom ?? null, lineAt: ms(r.lineAt), oppName: r.oppName || '', home: r.home ?? null, eventDay: r.eventDay || '',
    tz: r.tz || '', matchup: r.matchup || 'schedule', hot: !!r.hot, stale: !!r.stale, l5r: r.l5 ?? null, l10r: r.l10 ?? null, l20r: r.l20 ?? null } : { status: '' };
  /* A board that answered is also kept in this browser for a few hours, so the next visit can show the last reading at
     once (marked with its age) while a fresh one loads, and a failed check falls back to it instead of an empty page. */
  const KEEP = 3 * 3600e3;
  const disk = { get(sport) { try { const v = JSON.parse(localStorage.getItem('fl.board.' + sport)); return v && v.d && Date.now() - v.got < KEEP ? v : null } catch { return null } },
    set(sport, d, got) { try { localStorage.setItem('fl.board.' + sport, JSON.stringify({ got, d })) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  // at: when the server read the books (it re-reads them at most every 15 minutes). got: when this browser asked.
  /* A prop whose player record is being checked (two rosters, a sportsbook that disagrees, a game the player's team
     isn't in) is held back from every list, Predictions, Home, the Lab and parlays alike, and listed apart with the
     reason: nothing questionable is published as a pick. */
  // at: a pick's price time is its provider's real read (verifiedAt), never the time this page asked
  /* one venue per game for the words (boardcore.js rows does the same for the Prop Board): two lines of one game never
     read "LAL vs BOS" and "LAL @ BOS". A venue known from any line fills the others; providers that disagree give
     "vs" (venue not known). p.venue holds it; p.home stays what the provider sent. */
  const oneVenue = picks => { const v = new Map(), k = p => `${p.team}|${p.opp}|${p.start ? +p.start : ''}`;
    for (const p of picks) if (p.home != null && p.team && p.opp) { const x = v.get(k(p)); v.set(k(p), x === undefined || x === p.home ? p.home : null) }
    return picks.map(p => { const x = v.has(k(p)) ? v.get(k(p)) : p.home ?? null; return { ...p, venue: x, game: window.flFmt && p.team && p.opp ? window.flFmt.matchup(p.team, p.opp, x) : p.game } }) };
  const shape = (d, sport, got) => { const at = d.at ? d.at * 1000 : got, all = oneVenue((d.rows || []).map(r => propPick(r, sport)).filter(Boolean)).map(p => ({ ...p, at: p.verifiedAt || at }));
    return { sport, cal: calOn(), picks: all.filter(p => !p.hold), held: all.filter(p => p.hold), checked: d.checked || 0, note: d.note || '', errors: d.errors || {}, at, got,
      verified: !!d.verified, removed: d.removed || [], counts: d.counts || {}, providers: d.providers || {}, schedule: d.schedule || null, injuries: d.injuries || null,
      ttl: d.ttl || 0, posts: d.posts || {} } };
  function kept(sport) { const v = disk.get(sport); if (!v) return null; try { return { ...shape(v.d, sport, v.got), kept: true } } catch { return null } }
  /* The calibration maps (model/params/calibration.json) arrive by their own request. A board shaped before them would
     publish the meter's raw chance (Anthony Davis rebounds 11.5: 82%) while the Lab, a moment later, shows the calibrated
     Model estimate (84%): the very mismatch docs/definitions.md closes. So a board waits for the maps, at most 3 s;
     without them it is shaped as the meter reads it, as before. A board kept from the last visit that was shaped before
     the maps came is shaped again from the same answer once they are in (have()). */
  const calOn = () => !!window.flModel?.calibrate?.params?.();
  let calP = null;
  const calReady = () => !window.flModel?.calibrate || calOn() ? Promise.resolve() : calP || (calP = new Promise(res => { const t0 = Date.now(), tick = () => calOn() || Date.now() - t0 > 3000 ? res() : setTimeout(tick, 60); tick() }));
  function board(sport, force) {
    const c = cache.get(sport);
    if (c && !force && (c.promise || Date.now() - c.at < TTL)) return c.promise || Promise.resolve(c.data);
    const promise = get('/api/lab/board?sport=' + encodeURIComponent(sport), 45000).then(d => calReady().then(() => d)).then(d => { const got = Date.now(); disk.set(sport, d, got); return shape(d, sport, got) })
      .catch(e => { const old = (c?.data?.picks ? c.data : null) || kept(sport), err = { error: e.message || 'It did not load.', status: e.status || 0, failedAt: Date.now() };
        return old && old.at ? { ...old, ...err, stale: true } : { sport, picks: [], checked: 0, at: 0, ...err } })
      .then(data => { cache.set(sport, { at: Date.now(), data }); try { document.dispatchEvent(new CustomEvent('fl:board', { detail: { sport } })) } catch (e) { globalThis.flLog?.('edge', e) } return data });
    cache.set(sport, { at: c?.at || 0, data: c?.data, promise });
    return promise;
  }
  /* every sport asked for, together. -> { picks, by: {sport: result}, denied (the member has no Lab access) }
     onPart is called with each sport's result as it arrives, so a page can draw what it has instead of waiting for the slowest. */
  /* Home, the Lab's lists and parlays only ever get lines whose game has a start time still ahead: a line with no
     start (Sleeper posts none) or one whose game began is never a current pick. Predictions reads the boards itself
     (have()) and runs the full checks against the league schedule (market.js). */
  /* Since the verified market service (markets.py, markets.js), a pick is current only while market.js gate() says
     open: the server marked it open, its game has a start still ahead, it belongs to a scheduled event, and its provider
     re-read it recently. A board from an older server (no market ids) falls back to the start-time check alone. */
  const upcoming = (picks, now = Date.now()) => picks.filter(p => p.mid ? window.flMarket?.gate(p, { now }).status === 'open' : p.start && +p.start > now);
  async function props(sports, force, onPart) {
    const res = await Promise.all((sports || SPORTS.map(s => s[0])).map(s => board(s, force).then(r => { try { onPart?.(r) } catch (e) { globalThis.flLog?.('edge', e) } return r })));
    return { picks: upcoming(res.flatMap(r => r.picks)), by: Object.fromEntries(res.map(r => [r.sport, r])), denied: res.length > 0 && res.every(r => r.status === 401 || r.status === 403) };
  }
  // what is in hand for a sport right now: this visit's answer, or the reading kept from the last visit
  const have = sport => { const c = cache.get(sport); if (c?.data && (c.data.cal || !calOn() || !c.data.kept)) return c.data;
    const k = kept(sport); if (k) cache.set(sport, { at: c?.at || 0, data: k, promise: c?.promise }); return k || c?.data || null };
  const all = () => upcoming([...cache.values()].flatMap(c => c.data?.picks || []));
  const held = () => [...cache.values()].flatMap(c => c.data?.held || []);
  // one reading per player for the hot and cold lists: their strongest line either way
  function players(picks) {
    const best = new Map();
    for (const p of upcoming(picks)) { const over = p.side === 'over' ? p.heat : 100 - p.heat, cur = best.get(p.sport + p.name); if (!cur || Math.abs(over - 50) > Math.abs(cur.heat - 50)) best.set(p.sport + p.name, { ...p, heat: over }) }
    return [...best.values()];
  }
  // "running hot" is one rule (market.js hotRead, the same as markets.py is_hot), so Home, the Lab and Prop Explorer always agree
  const isHot = p => window.flMarket?.isHot ? window.flMarket.isHot(p) : !!p.hot;
  // ranked by the same last-10 and last-5 rates Prop Explorer shows for that side (not the server's, which may be the other side)
  const hot = (picks, n = 3) => { const best = new Map(); for (const p of upcoming(picks)) if (isHot(p)) { const k = p.sport + p.name, c = best.get(k); if (!c || (p.l10 ?? 0) > (c.l10 ?? 0)) best.set(k, p) }
    return [...best.values()].sort((a, b) => (b.l10 ?? 0) - (a.l10 ?? 0) || (b.l5 ?? 0) - (a.l5 ?? 0) || b.heat - a.heat).slice(0, n) };
  const cold = (picks, n = 2) => players(picks).filter(p => p.heat < 40).sort((a, b) => a.heat - b.heat).slice(0, n);
  const ranked = picks => upcoming(picks).filter(p => p.edge != null).sort((a, b) => b.edge - a.edge || b.ours - a.ours);
  // opening a pick in the Lab: the player, the stat and the line it was read at
  const labArgs = p => ({ sport: p.sport, player: p.name, stat: p.k, line: p.line, side: p.side });

  window.flEdge = { SPORTS, board, props, have, all, held, hot, cold, ranked, players, labArgs, fmt, upcoming, isHot, propPick };
})();
