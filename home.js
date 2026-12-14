/* Floodlight · Home, the Live Hub.
   One page for everything happening right now across every sport: a Live Now strip, today's biggest games,
   the next UFC and boxing nights with countdowns, the most confident predictions, today's standout players
   and the teams you follow. It reads the same public scoreboards the sport pages use and refreshes itself
   every 30 seconds while it is on screen. Clicking a game switches to its sport and opens it there. */
(() => {
  const $ = id => document.getElementById(id);
  const { esc } = flCore;
  const root = document.documentElement;
  const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
  // every feed the hub reads: [sport, ESPN path, short name, league key on the sport page, weight for "biggest games"]
  const FEEDS = [
    ['soccer', 'soccer/all', 'Soccer', 'all', 6], ['football', 'football/nfl', 'NFL', 'nfl', 10], ['football', 'football/college-football', 'NCAAF', 'fbs', 7],
    ['basketball', 'basketball/nba', 'NBA', 'nba', 9], ['basketball', 'basketball/mens-college-basketball', 'NCAAB', 'cbb', 5],
    ['hockey', 'hockey/nhl', 'NHL', 'nhl', 7], ['baseball', 'baseball/mlb', 'MLB', 'mlb', 8],
    ['tennis', 'tennis/atp', 'ATP', 'all', 4], ['tennis', 'tennis/wta', 'WTA', 'all', 4], ['ufc', 'mma/ufc', 'UFC', null, 8],
  ];
  const SPORTS = [['all', 'All'], ['soccer', 'Soccer'], ['football', 'Football'], ['basketball', 'Basketball'], ['baseball', 'Baseball'], ['hockey', 'Hockey'], ['tennis', 'Tennis'], ['ufc', 'UFC'], ['boxing', 'Boxing']];
  const H = { games: [], ufc: [], box: [], at: 0, loading: false, filter: 'all', err: 0, day: (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d })(), shown: '', live: 0 };
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };

  /* ---------- what makes Home yours ----------
     Favorite sports put those sports first. Followed teams and a watchlist of single games fill "Your games". Sections you
     do not want can be switched off. All of it is kept in this browser and, when you are logged in, with your account. */
  /* Home's sections, top to bottom: the plays and the record, the games, then the Lab. Each can move up or down; most
     can be switched off. A key in `sw` is a switch: on unless it is listed in MY.off. The two in OPT are extras, off
     until a member switches them on (kept in the same list as "+key", so the choice travels with the account). */
  /* v4 (Erez's prototype Home): Top plays lead across the page, then today's games as a strip, then two columns: the rest
     of the slate and the stadium hero on the left; the Track record, Continue researching and Your games on the right. */
  const MODS = [
    { k: 'plays', l: 'Top plays', col: 'main', sw: [['plays', 'Show them']] },
    { k: 'slate', l: 'More of the slate', col: 'main', sw: [['slate', 'Show it']] },
    { k: 'hero', l: 'Game of the moment', col: 'main', sw: [['hero', 'Show it']] },
    { k: 'live', l: 'Today’s games', col: 'main', sw: [['strip', 'The strip at the top'], ['live', 'The list by league']] },
    { k: 'brief', l: 'Your day, and what is next when it is over', col: 'main', sw: [['brief', 'Show it']] },
    { k: 'top', l: 'Featured game', col: 'main', sw: [['ftr', 'Show it']] },
    { k: 'low', l: 'Fight nights', col: 'main', sw: [['fights', 'UFC and boxing nights']] },
    { k: 'more', l: 'Extras', col: 'main', sw: [['wire', 'Transfer wire'], ['standouts', 'Standout lines']] },
    { k: 'record', l: 'Track record', col: 'rail', sw: [['record', 'Show it']] },
    { k: 'back', l: 'Continue researching', col: 'rail', sw: [['back', 'Show it']] },
    { k: 'mine', l: 'Your games', col: 'rail', sw: [] },
    { k: 'watch', l: 'Watchlist', col: 'rail', sw: [['watch', 'Show it']] },
    { k: 'trends', l: 'Recent trends', col: 'rail', sw: [['trends', 'Show them']] },
    { k: 'inj', l: 'Injury updates', col: 'rail', sw: [['inj', 'Show them']] },
    { k: 'lab', l: 'Research tools', col: 'rail', sw: [['lab', 'Show them']] }];
  /* extras, off until a member switches them on. The big featured-game scoreboard joined them in the Dec 12 redesign:
     the matchup strip at the top now carries every game, with the featured one marked. */
  /* fix round (simplification report, recommendation 13): Home said several things twice. The list of today's games
     repeated the strip at the top (and its "Live (3)" the header's count), Recent trends repeated Top plays, and
     Research tools repeated the Lab's own tabs. They join the extras: off until a member switches them on. */
  const OPT = ['wire', 'standouts', 'ftr', 'live', 'trends', 'lab'];
  const isOff = k => OPT.includes(k) ? !MY.off.includes('+' + k) : MY.off.includes(k);
  // the saved order, with any section added since slotted in where it sits by default
  function order() {
    const o = (MY.order || []).filter((k, i, a) => MODS.some(m => m.k === k) && a.indexOf(k) === i);
    MODS.forEach((m, i) => { if (o.includes(m.k)) return; const before = MODS.slice(0, i).reverse().find(x => o.includes(x.k)); o.splice(before ? o.indexOf(before.k) + 1 : 0, 0, m.k) });
    return o;
  }
  const FM_KEYS = ['top', 'soon', 'mine', 'edge', 'tv'], UP_KEYS = ['you', 'major', 'tv', 'all'];
  const customOrder = () => order().join() !== MODS.map(m => m.k).join();
  const MY = { sports: store.get('fl.favSports', []), off: store.get('fl.homeOff', []), order: store.get('fl.homeOrder', []), watch: store.get('fl.watch', []), recent: store.get('fl.recentGames', []), edit: false, skip: store.get('fl.homeSkip', false),
    fmode: (m => FM_KEYS.includes(m) ? m : 'top')(store.get('fl.ftrMode', 'top')), up: store.get('fl.upTab', '') };
  let myT = 0;
  function saveMine() {
    MY.watch = MY.watch.filter(w => Date.now() - (w.at || 0) < 4 * 864e5).slice(-40);   // a watched game drops off a few days after it was added
    store.set('fl.favSports', MY.sports); store.set('fl.homeOff', MY.off); store.set('fl.homeOrder', MY.order); store.set('fl.watch', MY.watch);
    try { if (window.S?.me && typeof api === 'function') { clearTimeout(myT); myT = setTimeout(() => api('/api/me/prefs', { favSports: MY.sports, homeOff: MY.off, homeOrder: MY.order, watch: MY.watch }).then(d => { if (d.user) S.me = d.user }).catch(() => {}), 500) } } catch (e) { flLog('home', e) }
  }
  document.addEventListener('fl:me', () => { const p = window.S?.me?.prefs; if (!p) return; let ch = false;
    if (Array.isArray(p.favSports) && p.favSports.length && !MY.sports.length) { MY.sports = p.favSports; ch = true }
    if (Array.isArray(p.homeOff) && p.homeOff.length && !MY.off.length) { MY.off = p.homeOff; ch = true }
    if (Array.isArray(p.homeOrder) && p.homeOrder.length && !MY.order.length) { MY.order = p.homeOrder; ch = true }
    if (Array.isArray(p.watch) && p.watch.length) { const have = new Set(MY.watch.map(w => w.key)), add = p.watch.filter(w => w && w.key && !have.has(w.key)); if (add.length) { MY.watch = [...MY.watch, ...add]; ch = true } }
    if (ch) { store.set('fl.favSports', MY.sports); store.set('fl.homeOff', MY.off); store.set('fl.homeOrder', MY.order); store.set('fl.watch', MY.watch) }
    if (root.classList.contains('hub-on')) paint() });
  const watching = key => MY.watch.some(w => w.key === key);
  function watch(g, on = !watching(g.key)) { MY.watch = MY.watch.filter(w => w.key !== g.key); if (on) MY.watch.push({ key: g.key, sport: g.sport, id: g.id, a: g.a?.name || '', b: g.b?.name || '', at: Date.now() }); saveMine(); if (root.classList.contains('hub-on')) paint(); return on }
  function seen(g) { MY.recent = [{ key: g.key, sport: g.sport, id: g.id, a: g.a?.name || '', b: g.b?.name || '', at: Date.now() }, ...MY.recent.filter(r => r.key !== g.key)].slice(0, 8); store.set('fl.recentGames', MY.recent)
    window.flRecent?.note({ kind: 'game', key: 'game:' + g.key, label: `${g.a?.name || ''} vs ${g.b?.name || ''}`, sub: [g.lgName || g.short, g.date ? new Date(g.date).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) : ''].filter(Boolean).join(' · '), photo: g.a?.logo || '', photo2: g.b?.logo || '', open: { game: { sport: g.sport, lg: g.lg || '', id: g.id } } }) }
  const likes = g => MY.sports.includes(g.sport);
  const PRE = { football: 'fb', basketball: 'bb', hockey: 'hk', baseball: 'bs' };   // the ids the sport pages give a followed team
  const favId = (g, t) => PRE[g.sport] ? `${PRE[g.sport]}-${g.lg}-${t.id}` : t.id;
  const favList = () => { try { return S.fav || [] } catch (e) { return [] } };
  // a followed team matches by name, or by its id within its own sport (ids repeat across sports)
  const isMine = (g, F = favList()) => [g.a, g.b].some(t => F.some(f => { const n = (f.name || '').toLowerCase(); return (n && (n === (t.full || '').toLowerCase() || n === (t.name || '').toLowerCase())) || ((f.sport || 'soccer') === g.sport && [String(f.tid || ''), f.sport ? '' : String(f.id || '')].includes(t.id) && !!t.id) }));
  function follow(g, t) { try { const id = favId(g, t), has = S.fav.some(f => f.id === id || (f.tid && String(f.tid) === t.id && f.sport === g.sport));
      S.fav = has ? S.fav.filter(f => !(f.id === id || (f.tid && String(f.tid) === t.id && f.sport === g.sport))) : [...S.fav, PRE[g.sport] ? { id, tid: t.id, sport: g.sport, lg: g.lg, name: t.full || t.name, logo: t.logo || '' } : { id, name: t.full || t.name, logo: t.logo || '', lg: '' }];
      typeof savePrefs === 'function' && savePrefs() } catch (e) { flLog('home', e) } }

  /* ---------- the page itself ---------- */
  const sec = document.createElement('section'); sec.id = 'hub'; sec.className = 'hub'; sec.setAttribute('aria-label', 'Live Hub'); sec.hidden = true;
  document.querySelector('.shell')?.prepend(sec);
  // pointing at a player warms their Lab page (states.js flPrefetch: low priority, deduplicated, rate-limited)
  window.flPrefetch?.bind(sec, '[data-hublab]', el => { try { const a = JSON.parse(el.dataset.hublab); const name = a.name || a.player; return name && a.sport ? { sport: a.sport, name } : null } catch (e) { return null } });
  document.addEventListener('fl:spoil', () => { if (root.classList.contains('hub-on')) paint() });
  // the personal counts (daily.js) arrive after the board: redraw once they settle, never while someone is using Home
  let dailyT = 0; document.addEventListener('fl:daily', () => { clearTimeout(dailyT); dailyT = setTimeout(() => { if (root.classList.contains('hub-on') && !sec.contains(document.activeElement)) paint() }, 400) });
  document.addEventListener('fl:injuries', () => { if (root.classList.contains('hub-on') && !sec.contains(document.activeElement)) paint() });
  // a market taken off the board changes what a Recently viewed row says about its matchup
  document.addEventListener('fl:markets', e => { if (e.detail?.removed?.length && root.classList.contains('hub-on') && !sec.contains(document.activeElement) && window.flRecent?.list().length) paint() });
  document.addEventListener('fl:recent', () => { if (root.classList.contains('hub-on') && !sec.contains(document.activeElement)) paint() });

  const ymd = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const j = url => flCore.fetchJSON(url, { timeout: 9000, message: s => String(s) });
  const hex = c => c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c : null;
  const ml = o => { const n = parseFloat(o); if (!isFinite(n) || !n) return null; return n < 0 ? -n / (-n + 100) : 100 / (n + 100) };

  function norm(ev, f) {
    const [sport, path, short, lg, weight] = f;
    const comps = ev.competitions?.length ? ev.competitions : (ev.groupings || []).flatMap(g => g.competitions || []);
    if (sport === 'ufc') return [];   // UFC is shown by event, below
    return comps.slice(0, sport === 'tennis' ? 12 : 1).map(c => {
      const st = c.status?.type || ev.status?.type || {}, cs = c.competitors || [];
      const home = cs.find(x => x.homeAway === 'home') || cs[0] || {}, away = cs.find(x => x.homeAway === 'away') || cs[1] || {};
      const side = x => { const t = x.team || x.athlete || {}; return { id: String(t.id || x.id || ''), name: t.shortDisplayName || t.displayName || t.name || '', full: t.displayName || '', ab: t.abbreviation || '', logo: t.logo || t.logos?.[0]?.href || t.headshot?.href || t.flag?.href || '',
        score: x.score?.displayValue ?? x.score ?? '', rank: x.curatedRank?.current && x.curatedRank.current <= 25 ? x.curatedRank.current : '', color: hex(t.color), record: x.records?.[0]?.summary || '', winner: !!x.winner, ml: null } };
      const us = !['soccer', 'tennis'].includes(sport), a = side(us ? away : home), b = side(us ? home : away);   // US scoreboards read away at home; soccer reads home first
      const odds = c.odds?.[0]; let draw = null;
      if (odds) { const hm = ml(odds.homeTeamOdds?.moneyLine ?? odds.moneyline?.home?.close?.odds), aw = ml(odds.awayTeamOdds?.moneyLine ?? odds.moneyline?.away?.close?.odds);
        (us ? a : b).ml = aw; (us ? b : a).ml = hm; draw = ml(odds.drawOdds?.moneyLine ?? odds.moneyline?.draw?.close?.odds) }
      // soccer scoreboards list each goal: who, when, and for which side
      const goals = (c.details || []).filter(x => x.scoringPlay).map(x => ({ t: String(x.team?.id || ''), who: x.athletesInvolved?.[0]?.shortName || x.athletesInvolved?.[0]?.displayName || '', min: x.clock?.displayValue || '', og: !!x.ownGoal, pen: !!x.penaltyKick })).filter(x => x.who);
      // game leaders, each tied to a team: a team's own list (where the feed gives one) names the team for certain; the game-wide list
      // carries a team id per player. A leader whose team is neither side is dropped rather than shown under the wrong game.
      const lead1 = (cat, tid) => (cat.leaders || []).slice(0, 1).map(l => ({ cat: cat.displayName || cat.name, abbr: cat.abbreviation || '', val: +l.value || 0, show: l.displayValue, name: l.athlete?.displayName || l.athlete?.fullName, shot: l.athlete?.headshot?.href || l.athlete?.headshot || '', team: String(tid || l.team?.id || l.athlete?.team?.id || '') }));
      const ids = [a.id, b.id].map(String);
      let leaders = (c.leaders || []).flatMap(cat => lead1(cat));
      if (!leaders.length) leaders = cs.flatMap(x => (x.leaders || []).flatMap(cat => lead1(cat, x.team?.id || x.id)));
      leaders = leaders.filter(l => !l.team || ids.includes(l.team));
      return { key: `${sport}:${c.id || ev.id}`, sport, path, lg, short, league: ev.league?.abbreviation || c.league?.abbreviation || (sport === 'soccer' ? (ev.season?.slug || '') : short),
        lgName: sport === 'soccer' ? (c.competitionType?.text || '') : short, id: String(sport === 'tennis' ? c.id : ev.id), date: new Date(c.date || ev.date), state: st.state || 'pre',
        clock: st.shortDetail || st.detail || '', detail: st.shortDetail || st.detail || '', final: st.shortDetail || 'Final', a, b, weight, leaders,
        sit: c.situation ? { text: c.situation.downDistanceText || c.situation.shortDownDistanceText || '', poss: String(c.situation.possession || ''), red: !!c.situation.isRedZone, last: c.situation.lastPlay?.text || '' } : null,
        ...tvOf(c), ...stageOf(ev, c, sport, a, b), venue: c.venue?.fullName || ev.venue?.displayName || '', draw, goals, note: /postpon|cancel|delay/i.test(st.description || '') ? st.description : '' };
    });
  }
  /* every channel the feed names, written out in full and sorted by broadcast.js: national TV, local TV (a team's
     regional network or station) and streaming, plus whether any of it is free. tvNat is a real national network only;
     tv is the one name a card prints. */
  function tvOf(c) {
    const w = window.flTV ? window.flTV.of(c) : { all: [], national: [], local: [], streaming: [], other: [], best: '', unknown: true };
    return { tv: w.best, tvs: w.all, tvNat: w.national[0] || '', watch: w };
  }
  // what kind of game it is: playoffs or a knockout round, youth or reserve teams, and (soccer) which competition
  function stageOf(ev, c, sport, a, b) {
    const note = c.notes?.[0]?.headline || '', slug = String(ev.season?.slug || ''), post = ev.season?.type === 3 || /\bplayoffs?\b|post-?season/i.test(slug);
    const ko = /final|semifinal|quarterfinal|playoff|round of \d+|knockout|bowl|championship|title game|wild ?card|divisional|conference finals?/i.test(note) && !/group|league phase|matchday|regular/i.test(note);
    const youth = YOUTH.test(slug) || [a, b].some(t => YOUTH.test(t.full || t.name || ''));
    const comp = sport === 'soccer' ? (typeof prettySeason === 'function' ? prettySeason(slug) : '') : '';
    return { slug, big: (post || ko) && !youth, stage: ko ? note : post ? 'Playoffs' : '', youth, comp: comp === 'Other competitions' ? '' : comp };
  }
  function ufcNorm(ev) {
    const bouts = (ev.competitions || []).map(c => { const cs = c.competitors || []; const f = x => ({ name: x?.athlete?.displayName || '', photo: x?.athlete?.headshot?.href || '', rec: x?.records?.[0]?.summary || '', win: !!x?.winner });
      return { a: f(cs[0]), b: f(cs[1]), cls: c.type?.text || '', state: c.status?.type?.state || 'pre', detail: c.status?.type?.shortDetail || '', date: new Date(c.date || ev.date) } });
    const v = ev.competitions?.[0]?.venue || ev.venues?.[0] || {};
    const main = bouts[bouts.length - 1] || bouts[0];
    return { id: String(ev.id), name: ev.name || 'UFC', date: new Date(ev.date), state: bouts.some(b => b.state === 'in') ? 'in' : bouts.length && bouts.every(b => b.state === 'post') ? 'post' : 'pre',
      place: [v.fullName, v.address?.city, v.address?.country].filter(Boolean).join(' · '), main, bouts, live: bouts.find(b => b.state === 'in') };
  }

  const noLive = () => !!window.flAccess && !window.flAccess.has('live');
  /* Every scoreboard for one day. A dated scoreboard goes through the one schedule request (schedule.js), so Home counts a
     league's day exactly as its sport page does: same league id (FBS is group 80, Division I basketball group 50), same
     local day. Today's read also brings the UFC and boxing nights. The Next block reads later days with the same call. */
  const FEED_MS = 20000; const SCHED_MS = 8000;
  async function feeds(want, force, today, onPart) {
    const day = ymd(want); let err = 0;
    const group = f => f[1].includes('college') ? (f[0] === 'basketball' ? 50 : 80) : null;
    const dated = f => !(f[0] === 'ufc' || (f[0] === 'tennis' && today));
    const direct = f => j(`${ESPN}${f[1]}/scoreboard${dated(f) ? `?dates=${day}` : ''}${group(f) ? `${dated(f) ? '&' : '?'}groups=${group(f)}` : ''}`);
    /* The shared schedule reader has no timeout and hands every caller the same request while it is in flight, so one
       connection that never answers (a sleeping laptop, a changed network) held that scoreboard for minutes: every poll
       waited on it and gave up. After 8 seconds, or on an error, Home asks the scoreboard itself, with its own 9 s limit. */
    const read = f => dated(f) && window.flSched ? Promise.race([window.flSched.day({ path: f[1], group: group(f), day }, force).then(r => r.status === 'error' ? Promise.reject(new Error(r.error)) : r.raw),
        new Promise((_, no) => setTimeout(() => no(new Error('slow')), SCHED_MS))]).catch(() => direct(f))
      : direct(f);
    // each scoreboard gets 20 seconds: one that never answers can't hold the whole board on "Getting the latest…"
    // (live review 3:50, Dec 8: "Scores as of 2:27 PM. Getting the latest…" was still up at 3:52)
    const capped = f => Promise.race([read(f), new Promise((_, no) => setTimeout(() => no(new Error('slow')), FEED_MS))]);
    const jobs = FEEDS.filter(f => today || f[0] !== 'ufc').map(f => capped(f)
      .then(d => { if (f[0] === 'ufc') { H.ufc = (d.events || []).map(ufcNorm); return [] }
        const gs = (d.events || []).flatMap(ev => norm(ev, f)); for (const g of gs) g.fk = f[1];
        try { onPart?.(f[1], gs) } catch (e) { globalThis.flLog?.('home', e) } return gs }).catch(() => { err++; return [] }));
    // the boxing nights join when they answer: they no longer hold the scoreboard (a cold server took 9 s for them,
    // supervisor review of v1.140: Home took about 6 s in the evening)
    if (today) j('/api/box/cards').then(d => { H.box = d.events || []; if (!H.loading && root.classList.contains('hub-on')) paint() }).catch(() => {});
    return { all: (await Promise.all(jobs)).flat(), err };
  }
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  /* What's next, once today is over: tomorrow's games, or the next day within a week that has any. Read once when the
     "Day over" state first shows, with the same loader as today's board. */
  const NX = { key: '', list: null, off: 0, day: null, failed: false, loading: false, t0: 0 };
  async function loadNext() {
    const key = ymd(H.day); if (NX.loading || NX.key === key) return;
    Object.assign(NX, { key, list: null, off: 0, day: null, failed: false, loading: true, t0: Date.now() }); wakeSlow();
    let fails = 0, list = null;
    for (let o = 1; o <= 7; o++) {
      const d = new Date(H.day); d.setDate(d.getDate() + o);
      const r = await feeds(d, false, false); if (NX.key !== key) return;
      if (r.err >= Math.ceil((FEEDS.length - 1) / 2)) fails++;
      const xs = r.all.filter(g => sameDay(g.date, d) && g.state !== 'post');
      if (xs.length) { list = xs; Object.assign(NX, { off: o, day: d }); break }
      if (o === 1 && fails) break;   // tomorrow did not load: say so, never "nothing scheduled"
    }
    NX.failed = !list && fails > 0; NX.list = list || [];
    NX.loading = false; if (root.classList.contains('hub-on')) paint();
  }
  async function load(force) {
    if (noLive()) { H.games = []; H.ufc = []; H.box = []; H.at = Date.now(); H.shown = ymd(H.day); return paint() }   // live scores are switched off for this member
    if (H.loading || (!force && Date.now() - H.at < 25000 && H.shown === ymd(H.day))) return;
    H.loading = true; H.part = false; H.err = 0; if (!H.at) { H.t0 = Date.now(); wakeSlow() }
    const want = H.day, day = ymd(want), today = sameLocalDay(want);
    if (today && !H.at) { kept(day); if (H.at && root.classList.contains('hub-on')) paint() }   // the last scoreboard this device saw today draws at once, marked with its time
    /* A kept board on screen is refreshed feed by feed: each scoreboard's games replace its kept ones the moment it
       answers, so the scores are current after the fastest feed, not after the slowest (which can take the full
       20 seconds when the server is waking). Live review of v1.100: a 3-hour-old board sat under "Getting the latest…". */
    const todayPick = (all, now = Date.now()) => all.filter(g => g.state === 'in' || Math.abs(+g.date - now) < 20 * 36e5 && sameLocalDay(g.date) || (g.state === 'post' && now - g.date < 12 * 36e5));
    const fresh = new Map(); let partT = 0;
    const onPart = today && H.delay && H.games.length ? (fk, gs) => {
      if (+want !== +H.day) return; fresh.set(fk, gs); H.part = true;
      const got = [...fresh.values()].flat(), keys = new Set(got.map(g => g.key));
      H.games = [...todayPick(got), ...H.games.filter(g => !fresh.has(g.fk) && !keys.has(g.key))];
      clearTimeout(partT); partT = setTimeout(() => { if (H.loading && root.classList.contains('hub-on')) paint() }, 250);
    } : null;
    let got; try { got = await feeds(want, force, today, onPart) } catch (e) { globalThis.flLog?.('home', e); got = { all: [], err: FEEDS.length } }   // a thrown read must not leave "loading" on for good
    finally { clearTimeout(partT) }
    const all = got.all; H.err = got.err;
    H.down = H.err >= Math.ceil(FEEDS.length / 2);   // most scoreboards failed: say so instead of "no games"
    H.loading = false;
    if (+want !== +H.day) return load(true);   // the day was changed while this one loaded
    // today: what is live, what starts today, and what finished in the last 12 hours. Another day: that day's games.
    const now = Date.now();
    if (H.down && !all.length && today && H.games.length && H.shown === day) {   // the scoreboards are down: keep the last reading up
      H.delay = true; H.missed = true; H.loading = false; if (root.classList.contains('hub-on')) paint(); return;
    }
    H.delay = false; H.missed = false;
    H.games = today ? todayPick(all, now)
      : all.filter(g => g.date.getFullYear() === want.getFullYear() && g.date.getMonth() === want.getMonth() && g.date.getDate() === want.getDate());
    H.at = Date.now(); H.shown = day; H.good = H.at;
    if (today && !H.down) keep(day);
    if (root.classList.contains('hub-on')) paint();
    if (today) { H.live = liveGames().length; document.dispatchEvent(new CustomEvent('fl:hub', { detail: { live: H.live } })) }
    else document.dispatchEvent(new Event('fl:hubday'));   // another day's board (Live reads it)
  }
  /* the day's scoreboard, kept on this device so the next visit paints at once (and a failed load still has scores to
     show, with their time). Only today's board is kept, and only for today. */
  const HUBKEEP = 'fl.hubLast';
  function keep(day) { try { localStorage.setItem(HUBKEEP, JSON.stringify({ day, at: H.at, games: H.games.slice(0, 220) })) } catch (e) { try { localStorage.removeItem(HUBKEEP) } catch(x) { /* storage blocked (private browsing): carry on without it */ } } }
  function kept(day) {
    const v = store.get(HUBKEEP, null); if (!v || v.day !== day || !Array.isArray(v.games) || !v.games.length) return;
    H.games = v.games.map(g => ({ ...g, date: new Date(g.date) })); H.at = v.at; H.good = v.at; H.shown = day; H.delay = true;
  }
  const sameLocalDay = d => { const n = new Date(); return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate() };
  const liveGames = () => H.games.filter(g => g.state === 'in');

  /* ---------- pieces ---------- */
  // no purple on the site, team colours included: the tile's two edge colours go through the game card's own rule
  // (cards.js turns a violet or magenta club colour to the nearest blue)
  const tileCols = (hc, ac) => { const m = /--hc:([^;]*);--ac:([^;]*)/.exec(window.flGameColours?.({ hc, ac }) || ''); return m && hc && ac ? [m[1], m[2]] : [hc, ac] };
  const facts = g => ({ id: g.key, ...(([hc, ac]) => ({ hc, ac }))(tileCols(g.a.color || '', g.b.color || '')),   // no colour in the feed: the card falls back to the theme's own pair
    label: `${g.a.full || g.a.name} ${g.state === 'pre' ? 'vs' : g.a.score + ' to ' + g.b.score} ${g.b.full || g.b.name}, ${g.short}`, state: g.state, lg: g.lgName || g.short, tv: g.tv,
    a: { name: g.a.name, ab: g.a.ab, logo: g.a.logo, score: g.a.score, rank: g.a.rank, lose: g.state === 'post' && g.b.winner, win: g.a.winner }, b: { name: g.b.name, ab: g.b.ab, logo: g.b.logo, score: g.b.score, rank: g.b.rank, lose: g.state === 'post' && g.a.winner, win: g.b.winner },
    clock: g.clock, final: g.final, note: g.note, date: g.date });
  const noSpoil = f => { if (f.state === 'pre' || !window.flMC?.spoil(f.id)) return f; f.spoil = true; f.label = f.label.replace(/ \S+ to \S+ /, ' vs ') + ', score hidden by spoiler-free mode'; for (const t of [f.a, f.b]) { t.lose = false; t.win = false } return f };
  const hubAttr = g => `data-hub="${esc(g.sport)}|${esc(g.lg || '')}|${esc(g.id)}"`;
  const card = g => window.flCard({ ...noSpoil(facts(g)), attrs: hubAttr(g) });
  const ico = (k, s = 16) => (window.flShell?.ic ? window.flShell.ic(k, s) : '');
  const ini = n => esc((n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
  const face = (src, name, cls = 'avx') => `<span class="${cls}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<span aria-hidden="true">${ini(name)}</span></span>`;
  const hm = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  // how old the scores on screen are, once that is more than 5 minutes: " (1 h 25 min ago)"
  /* The kept board's note. The boxed "Scores as of…" banner is only for scores more than 10 minutes old whose refresh
     has failed, and it carries the retry. While the first refresh of an old board is still running there is one quiet
     line; a board under 10 minutes old says nothing (the poll brings it up to date). */
  const STALE_MS = 10 * 60000;
  const staleNote = ready => { if (!(H.delay && ready && H.good) || Date.now() - H.good <= STALE_MS) return '';
    return H.missed ? `<p class="hm-stamp hm-stamp-top lb" role="status">${ico('clock', 16)}<span>Scores as of ${esc(hm(new Date(H.good)))}${staleAge(H.good)}. The scoreboards did not answer, so these may be behind.</span><button type="button" class="bt ghost sm" data-hubretry="games">Retry</button></p>`
      : H.loading && !H.part ? '<p class="hm-stamp hm-upd lb" role="status">Updating scores…</p>' : '' };   // gone once the first scoreboard has answered: the scores on screen are then this visit's
  const staleAge = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 5 ? '' : ` (${m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`} ago)` };
  const isToday = () => sameLocalDay(H.day);
  const ago = d => window.flFmt ? window.flFmt.ago(d) : '';   // fmt.js: one rule for "… ago", singular and plural

  function countdown(ts) {
    const s = Math.max(0, Math.floor((ts - Date.now()) / 1000));
    const p = [[Math.floor(s / 86400), 'Days'], [Math.floor(s / 3600) % 24, 'Hrs'], [Math.floor(s / 60) % 60, 'Min'], [s % 60, 'Sec']];
    return `<div class="hm-cd" data-hubcd="${+ts}" aria-label="Starts ${new Date(ts).toLocaleString()}">${p.map(([n, l]) => `<span class="tile inset"><b class="fig num">${String(n).padStart(2, '0')}</b><small class="lb">${l}</small></span>`).join('')}</div>`;
  }

  /* ---------- how much a game matters ----------
     One points table ranks every game on Home: the featured game, "Up next" and the briefing all use it, and each
     reason keeps its points so Home can say why a game was picked. The soonest game is not the biggest one. */
  const TOP_LG = { nfl: 'NFL', nba: 'NBA', mlb: 'MLB', nhl: 'NHL' };
  const TOP_SOCCER = /premier-league|laliga|la-liga|serie-a|bundesliga|ligue-1|champions-league|europa-league|conference-league|world-cup|major-league-soccer|\bmls\b|european-championship|copa-america|nations-league|fa-cup|copa-del-rey/i;
  const YOUTH = /\bu-?(1[5-9]|2[0-3])\b|\byouth\b|\breserves?\b/i;
  const POINTS = [['fav', 130, 'A favorite team'], ['team', 100, 'A team you follow'], ['watch', 100, 'On your watchlist'], ['league', 50, 'A league you follow'], ['sport', 35, 'One of your sports'], ['tv', 25, 'National TV'],
    ['top', 25, 'Top league'], ['rank', 20, 'Ranked teams'], ['stage', 20, 'Playoffs or a knockout round'], ['close', 15, 'Close on the market'], ['edge', 10, 'Strong prediction edge'], ['soon', 15, 'Starting soon (5 to 15)'], ['youth', -20, 'Youth or reserve teams']];
  const PTS = Object.fromEntries(POINTS.map(([k, n]) => [k, n]));
  const favLeagues = () => { try { return S.favLeagues || [] } catch (e) { return [] } };
  const flat = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const lgKey = g => g.sport === 'tennis' ? String(g.short).toLowerCase() : g.sport === 'soccer' ? 'soccer' : String(g.lg || '');
  const lgLabel = g => g.sport === 'soccer' ? (g.comp || 'Soccer') : g.short;
  // a followed league: US leagues by key (nba, nfl, fbs…), soccer by the competition's name inside the game's season
  function followsLeague(g) {
    const F = favLeagues(); if (!F.length) return false;
    if (g.sport !== 'soccer') return F.includes(lgKey(g));
    const where = flat(g.slug) + '|' + flat(g.comp);
    return F.some(sl => { const n = typeof LG === 'object' && LG?.[sl]?.name; return n && n.length > 3 && where.includes(flat(n)) });
  }
  const topLeague = g => !g.youth && (!!TOP_LG[g.lg] || (g.sport === 'soccer' && TOP_SOCCER.test(g.slug)));
  // the favourite's chance on the market, when both prices are posted. Close: 60% or less (two-way), 45% or less with a draw
  function market(g) { const pa = g.a.ml, pb = g.b.ml, pd = g.sport === 'soccer' ? g.draw : 0; if (!pa || !pb || (g.sport === 'soccer' && !pd)) return null; const t = pa + pb + (pd || 0); return { a: pa / t, b: pb / t, d: (pd || 0) / t } }
  function closeness(g) { const m = market(g); if (!m) return null; const top = Math.max(m.a, m.b, m.d), fav = m.a >= m.b ? g.a : g.b; return top <= (g.sport === 'soccer' ? .45 : .6) ? { fav, pct: Math.round(Math.max(m.a, m.b) * 100) } : null }
  // the biggest edge among today's priced player lines in this game (the Predictions board's own numbers)
  const LG_OF = { nba: 'basketball', nfl: 'football', nhl: 'hockey', mlb: 'baseball', soccer: 'soccer' };
  function edgeOf(g) {
    if (!HEAT.picks?.length || !LG_OF[g.sport === 'soccer' ? 'soccer' : g.lg]) return null;
    const names = [g.a, g.b].flatMap(t => [t.ab, t.name, t.full]).filter(Boolean).map(flat);
    const ed = p => window.flFeed ? window.flFeed.edge(p) : p.edge;
    const mine = HEAT.picks.filter(p => ed(p) != null && ed(p) >= 10 && (!p.start || p.start > Date.now() - 6 * 36e5) && (p.sport === 'soccer' ? g.sport === 'soccer' : p.sport === g.lg) && [p.team, p.opp].some(x => x && names.includes(flat(x))));
    const best = mine.sort((x, y) => ed(y) - ed(x))[0]; return best ? { ...best, edge: ed(best) } : null;
  }
  const level = (g, t) => { const F = favList(), id = favId(g, t), f = F.find(x => x.id === id || (x.tid && String(x.tid) === t.id && x.sport === g.sport) || (!PRE[g.sport] && (x.name || '').toLowerCase() === (t.full || t.name || '').toLowerCase())); return f ? (f.level || 'follow') : null };
  let RATE = new WeakMap();
  function rate(g) {
    if (RATE.has(g)) return RATE.get(g);
    const why = [], add = (k, t, n = PTS[k]) => why.push({ k, n, t });
    const lv = [g.a, g.b].map(t => ({ t, l: level(g, t) })).filter(x => x.l), fav = lv.find(x => x.l === 'fav');
    if (fav) add('fav', `${fav.t.name} is one of your favorite teams`); else if (lv.length) add('team', `${lv[0].t.name} is a team you follow`); else if (watching(g.key)) add('watch', 'You are watching this game');
    if (followsLeague(g)) add('league', `${lgLabel(g)} is a league you follow`);
    if (likes(g)) add('sport', `${(SPORTS.find(x => x[0] === g.sport) || [, g.sport])[1]} is one of your sports`);
    if (g.tvNat) add('tv', `On national TV: ${g.tvNat}`);
    if (topLeague(g)) add('top', `${lgLabel(g)} is a top league`);
    const rk = [g.a, g.b].filter(t => t.rank); if (rk.length) add('rank', rk.length === 2 ? `Both teams are ranked (#${g.a.rank} and #${g.b.rank})` : `#${rk[0].rank} ${rk[0].name} is ranked`);
    if (g.big) add('stage', g.stage || 'Playoffs or a knockout round');
    const cl = closeness(g); if (cl) add('close', `Close on the market: ${cl.fav.name} is only ${cl.pct}% to win`);
    const e = edgeOf(g); if (e) add('edge', `Strong prediction edge: ${e.name}, +${e.edge} on the market`);
    if (g.state === 'in') add('soon', 'On now', 15);
    else if (g.state === 'pre') { const m = (g.date - Date.now()) / 60000; if (m <= 60 && m > -15) add('soon', m < 2 ? 'Starting now' : `Starts in ${Math.round(m)} min`, 15); else if (m <= 180) add('soon', `Starts at ${hm(g.date)}`, 10); else if (m <= 360) add('soon', `Starts at ${hm(g.date)}`, 5) }
    if (g.youth) add('youth', 'Youth or reserve teams');
    const r = { pts: why.reduce((s, x) => s + x.n, 0), why: why.sort((x, y) => y.n - x.n) };
    RATE.set(g, r); return r;
  }
  const pts = g => rate(g).pts;
  const major = g => !g.youth && (topLeague(g) || !!g.tvNat || g.big || [g.a, g.b].some(t => t.rank));
  const mineG = g => isMine(g) || watching(g.key);
  const forYou = g => mineG(g) || likes(g) || followsLeague(g);
  // the one-line reason, for a card or the briefing: the two biggest reasons, without the clock
  const reason = (g, skip = '') => rate(g).why.filter(x => x.n > 0 && x.k !== 'soon' && x.k !== skip).slice(0, 2).map(x => x.t).join('. ');

  /* the featured game. "Most important" ranks by the points above; the member can ask for the soonest, their own teams,
     the best prediction or a game on national TV instead. With every game over, the last to finish. */
  const FMODES = [['top', 'Most important'], ['soon', 'Starting soon'], ['mine', 'My teams'], ['edge', 'Best prediction'], ['tv', 'On TV']];
  function featured(list, mode = 'top') {
    const open = list.filter(g => g.state !== 'post'), best = xs => [...xs].sort((a, b) => pts(b) - pts(a) || a.date - b.date)[0] || null;
    if (mode === 'soon') return [...open.filter(g => g.state === 'pre')].sort((a, b) => a.date - b.date || pts(b) - pts(a))[0] || best(open);
    if (mode === 'mine') return best(open.filter(mineG)) || best(list.filter(mineG));
    if (mode === 'edge') return [...open].filter(edgeOf).sort((a, b) => edgeOf(b).edge - edgeOf(a).edge || pts(b) - pts(a))[0] || null;
    if (mode === 'tv') return best(open.filter(g => g.tvNat));
    return best(open) || [...list].sort((a, b) => b.date - a.date || pts(b) - pts(a))[0] || null;
  }
  /* The featured game doesn't jump away when it reaches half time or ends: a live game stays featured until it is
     over, and a finished one stays for 20 minutes with its final score and the next game to watch. A game of your
     own team starting still takes the spot. */
  function stickyFeature(list) {
    if (MY.fmode !== 'top') return featured(list, MY.fmode);
    const pick = featured(list), prev = H.ftrKey && isToday() ? list.find(g => g.key === H.ftrKey) : null, mineNow = pick && (isMine(pick) || watching(pick.key));
    if (prev && pick && prev !== pick && !(mineNow && !isMine(prev) && !watching(prev.key))) {
      if (prev.state === 'in') return prev;
      if (prev.state === 'post') { H.ftrEnd = H.ftrEnd || Date.now(); if (Date.now() - H.ftrEnd < 20 * 60000) return prev }
    }
    if (pick?.key !== H.ftrKey) { H.ftrKey = pick?.key || ''; H.ftrEnd = pick?.state === 'post' ? Date.now() : 0 }
    return pick;
  }
  function featureHTML(g, list) {
    const f = noSpoil(facts(g)), soccer = g.sport === 'soccer', pre = g.state === 'pre', live = g.state === 'in';
    // under each name: the latest goal for that side (soccer), or that side's leading player tonight
    const under = t => { const goal = soccer ? g.goals.filter(x => x.t === t.id).slice(-1)[0] : null, lead = !soccer ? g.leaders.find(l => String(l.team) === t.id) : null;
      return goal ? `<span class="ftr-g"><span>${esc(goal.who)} <b>${esc(goal.min)}</b>${goal.pen ? ' (pen)' : goal.og ? ' (og)' : ''}</span></span>`
        : lead && !pre ? `<span class="ftr-g"><span>${esc(lead.name)} <b>${esc(lead.show || lead.val)}${/[a-z]/i.test(String(lead.show || '')) ? '' : ' ' + esc(lead.abbr)}</b></span></span>`
        : soccer && live ? '<span class="ftr-g"><span>No goals yet</span></span>' : '' };
    if (!f.spoil) { f.a.under = under(g.a); f.b.under = under(g.b) }
    // the chance bar: the books' prices, each turned into a chance and scaled so the three add to 100
    const pa = g.a.ml, pb = g.b.ml, pd = soccer ? g.draw : 0; let prob = '';
    if (pa && pb && (!soccer || pd) && !f.spoil) { const t = pa + pb + (pd || 0), A = Math.round(pa / t * 100), D = pd ? Math.round(pd / t * 100) : 0, B = 100 - A - D;
      prob = `<span class="hm-prob" role="img" aria-label="Chance from the betting market: ${esc(g.a.name)} ${A}%${pd ? `, draw ${D}%` : ''}, ${esc(g.b.name)} ${B}%">
        <span class="hm-prob-l"><b>${esc(g.a.name)} ${A}%</b>${pd ? `<span>Draw ${D}%</span>` : '<span>Market chance</span>'}<b>${esc(g.b.name)} ${B}%</b></span>
        <span class="ftr-prob"><i style="flex:${A};background:var(--hc)"></i>${pd ? `<i class="d" style="flex:${D}"></i>` : ''}<i style="flex:${B};background:var(--ac)"></i></span></span>` }
    const liveN = list.filter(x => x.state === 'in').length;
    // finished and still featured: what to watch next
    const next = g.state === 'post' && isToday() ? featured(list.filter(x => x !== g && x.state !== 'post')) : null;
    const after = next ? `<p class="hm-next">${ico('clock', 16)}<span>${f.spoil ? 'This game is over.' : soccer ? 'Full time.' : 'Final.'} Next: <button type="button" class="lk" ${hubAttr(next)}>${esc(next.a.name)} vs ${esc(next.b.name)}</button>${next.state === 'in' ? ', live now' : `, ${hm(next.date)}`}</span></p>` : '';
    const acts = `<button type="button" class="ftr-foot" ${hubAttr(g)} data-hubtab="centre">${soccer ? 'Open match centre' : 'Open game'}${ico('arrow', 16)}</button>
      ${soccer && !pre ? `<button type="button" class="bt ghost ftr-alt" ${hubAttr(g)} data-hubtab="pitch">Pitch view</button>` : ''}
      <span class="hm-count num">${liveN ? `${liveN} live · ` : ''}${list.length} game${list.length === 1 ? '' : 's'} ${isToday() ? 'today' : 'this day'}</span>`;
    // why this game: every reason with its points, so the choice can be checked
    const R = rate(g), mode = FMODES.find(m => m[0] === MY.fmode)?.[1] || 'Most important';
    const why = `<details class="hm-why"><summary>Why this game${R.why.length ? `: ${esc(R.why.filter(x => x.n > 0)[0]?.t || mode)}` : ''}</summary>
      <p class="lb">${MY.fmode === 'top' ? `Every game gets points, and the most points wins. This one has ${R.pts}.` : `You chose “${esc(mode)}”. Its points: ${R.pts}.`}</p>
      ${R.why.length ? `<ul class="hm-why-l">${R.why.map(x => `<li><span>${esc(x.t)}</span><b class="num">${x.n > 0 ? '+' : '−'}${Math.abs(x.n)}</b></li>`).join('')}</ul>` : '<p class="lb">No reason stands out: it is simply the next game.</p>'}
      <p class="lb">${POINTS.filter(([k]) => k !== 'youth').map(([, n, t]) => `${t} +${n}`).join(' · ')}. Youth or reserve teams −20.</p></details>`;
    return window.flFeature({ ...f, as: 'article', cls: 'hm-ftr', label: (live ? 'Featured game, live. ' : 'Featured game. ') + f.label, venue: g.venue,
      below: (pre && g.date - Date.now() < 3 * 864e5 && g.date > Date.now() ? countdown(+g.date) : '') + prob + after + why, acts });
  }

  /* hot and cold: the Lab's heat reading for the players with lines posted today */
  const HEAT = { picks: null, at: 0, loading: false, denied: false, sports: '' };
  const LAB_SPORT = { basketball: 'nba', football: 'nfl', hockey: 'nhl', baseball: 'mlb', soccer: 'soccer' };
  /* Markets come from the one feed every page reads (marketfeed.js: the verified market service, else the Lab's
     board). The reading kept from an earlier visit shows at once, marked with its time, while a fresh one loads; when
     the provider is slow or down, that reading stays up with "Last updated" instead of an empty card. */
  function loadHeat() {
    const F = window.flFeed;
    if (!F || HEAT.loading || Date.now() - HEAT.at < 5 * 60000) return;
    // the leagues playing today, biggest first; with no games at all, ask the two the books post most lines for
    const today = [...new Set(H.games.filter(g => ['nba', 'nfl', 'nhl', 'mlb'].includes(String(g.lg)) || g.sport === 'soccer').sort((a, b) => b.weight - a.weight).map(g => g.sport === 'soccer' ? 'soccer' : g.lg))].slice(0, 3);
    // the scoreboards don't gate it: until they answer, the main leagues' boards are asked at once (they are kept warm
    // on the server, lab.warm), so a slow scoreboard no longer holds Top plays on skeletons (live review of v1.75)
    const sports = today.length ? today : H.at ? [] : ['nba', 'nfl', 'nhl'];
    HEAT.loading = true; HEAT.t0 = Date.now(); wakeSlow();
    if (HEAT.picks == null) { const k = F.now(); if (k.length) { HEAT.picks = k; HEAT.delay = true; HEAT.good = F.keptAt() || 0 } }
    // cached first (kit.js flKit.cacheFirst): today's five kept for this reader and plan draw at once with their time,
    // and the read replaces them; only a full, fresh read is kept
    let res = null;
    const read = () => F.open(sports.length ? sports : ['nba', 'nfl']).then(r => { res = r; if (r.denied || r.failed || r.stale || !topPlays(r.markets || []).length) throw r; return keptOf(r.markets) });
    const CF = window.flKit?.cacheFirst;
    const job = CF ? CF({ key: playsKey(), maxAge: Date.now() - new Date().setHours(0, 0, 0, 0), fresh: 0, load: read,
      render: (picks, m) => { if (m.cached && HEAT.picks == null && topPlays(picks).length) { HEAT.picks = picks; HEAT.delay = true; HEAT.good = m.at; if (root.classList.contains('hub-on')) paint() } } }) : read();
    const apply = r => { HEAT.at = Date.now();
      if (!r) { if (HEAT.picks?.length) HEAT.delay = true; else { HEAT.picks = []; HEAT.failed = true } return }
      HEAT.denied = !!r.denied;
      if (r.failed && HEAT.picks?.length) { HEAT.delay = true; HEAT.failed = false }   // keep the last reading up, with its time
      else { HEAT.picks = r.markets; HEAT.failed = r.failed; HEAT.delay = !!r.stale; HEAT.good = r.stale ? r.lastGood : Date.now() } };
    job.then(() => apply(res), () => apply(res))
      .finally(() => { HEAT.loading = false; if (root.classList.contains('hub-on')) paint() });
  }
  // "Last updated 9:42 AM": shown under a market card while it is showing an earlier reading
  const stamp = what => HEAT.delay && HEAT.picks?.length && !HEAT.at ? `<p class="hm-stamp lb" role="status">${HEAT.good ? `Updated ${ago(HEAT.good)}. ` : ''}Checking for newer lines…</p>`
    : HEAT.delay && HEAT.picks?.length ? `<p class="hm-stamp lb" role="status">${HEAT.good ? `Last updated ${esc(hm(new Date(HEAT.good)))}. ` : ''}The provider is slow to answer, so this is the last reading. ${retry(what)}</p>` : '';
  // the states every Home module goes through: loading (with words, not only grey bars), failed (with a retry),
  // finished (today's games are over: point at tomorrow), and empty (nothing to show, said plainly)
  /* A skeleton is only for the first 8 seconds. A block still empty after SLOW_MS says so and offers a retry, in a box
     the same height as the skeleton, so nothing below jumps. */
  const SLOW_MS = 8000;   // live review 2:25 ET: Home ends a skeleton by about 8 s (12 s left "Our record" grey past 13 s)
  let P0 = 0;   // when Home first drew
  const slow = t0 => Date.now() - (t0 || P0 || Date.now()) > SLOW_MS;
  let slowT = 0; const wakeSlow = () => { clearTimeout(slowT); slowT = setTimeout(() => { if (root.classList.contains('hub-on')) paint() }, SLOW_MS + 200) };
  // after the timeout: what is late (the provider, not the account), when it last answered, and a retry
  const slowState = (n, t, what, good = 0) => `<div class="hm-slow" style="--rows:${n}" role="status">${state('clock', t, `Provider delay: the source has not answered yet, and Home keeps asking. ${good ? `Last successful update: ${esc(hm(new Date(good)))}${sameLocalDay(new Date(good)) ? '' : ` on ${esc(new Date(good).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }))}`}.` : 'Nothing has loaded on this device yet.'}`, retry(what))}</div>`;
  const loadingRows = (n, what) => `<div class="hm-load" role="status" aria-live="polite"><span class="sr-only">${what}</span>${'<div class="skl hm-skl" aria-hidden="true"></div>'.repeat(n)}</div>`;
  const state = (icon, t, d, btn = '') => `<div class="hm-state">${icon ? ico(icon, 20) : ''}<p><b>${t}</b><span>${d}</span></p>${btn}</div>`;
  const retry = what => `<button type="button" class="bt ghost sm" data-hubretry="${what}">Try again</button>`;
  const tomorrow = `<button type="button" class="bt ghost sm" data-hubday="1">See tomorrow</button>`;
  // today's lines are done once every pick's game has started
  const linesOver = () => isToday() && HEAT.picks?.length > 0 && HEAT.picks.every(p => p.start && p.start < Date.now());
  const heatRow = p => `<button type="button" class="rw hm-tr" data-hublab="${esc(JSON.stringify(window.flFeed.labArgs(p)))}">${face(p.photo, p.name)}<span class="rw-t"><b>${esc(p.name)}</b><small>${[p.fid || p.team ? (window.flPlayers ? window.flPlayers.span(p.fid, p.teamName || p.team) : esc(p.teamName || p.team || '')) : '', esc(p.label || '')].filter(Boolean).join(' · ')}</small></span>${hotRec(p)}</button>`;
  // what "running hot" rests on, in words: the side and line, and how many of the last ten cleared it (no score badge)
  function hotRec(p) { const w = l10Of(p); return w && w.dec ? `<span class="hm-tr-r"><span class="num">${w.hit} of ${w.dec}</span> ${esc(sideOf(p))}${p.yes ? '' : ' ' + n1(p.line)}<small>last ${w.n} games</small></span>` : '' }
  // who is running hot on today's open lines (the Lab's own rule): up to three rows for the Lab panel, none when nobody is
  const hotRows = () => { const F = window.flFeed; if (!F || !HEAT.picks?.length || HEAT.denied || linesOver()) return ''; const hot = F.hot(3, HEAT.picks);
    return hot.length ? `<div class="hm-lab-hot"><h3 class="ovl">Cleared 70%+ of last 10</h3><div class="hm-rows">${hot.map(heatRow).join('')}</div></div>` : '' };

  /* Top plays: the five best open lines today by Edge, one per player. The first is the featured card (the pick, the
     last 10 against the line, the Model estimate and the Edge against the market's chance); the next four are rows.
     A line whose last ten games draw as real bars comes before one whose log is mostly zeros (an "under 0.5" on a
     player who rarely scores draws an empty chart); those still fill in when nothing else qualifies. With no play
     there is one panel, not a stack of empty cards. Nothing here is new data. */
  const logOf = p => (p.games || []).filter(g => g && g.v != null && isFinite(g.v)).slice(0, 10);
  const readable = p => { const gs = logOf(p); return gs.length >= 5 && gs.filter(g => g.v > 0).length * 2 > gs.length };
  /* The order is the one Edge (docs/definitions.md): the Model estimate minus the market's chance, in whole points
     (flMarket.edge), ranked by boardcore's sort 'medge', the same call the Lab's "Biggest edges" and the Prop Board's
     "Edge" sort make, so the three lists agree line for line. Only plays with an edge above zero (a line no book prices
     on both sides has none). A play whose supported edge is 0 (below its market's minimum edge, market.js MIN_EDGE, or
     not ranked) is not a Top play (msg-21), though the Lab still shows it. */
  let TP = { list: null, at: 0, pool: [], mkt: false };
  function edgePool(list) {
    if (TP.list === list && Date.now() - TP.at < 30000) return TP;
    const F = window.flFeed, BC = window.flBoardCore, now = Date.now(), open = list.filter(p => p && !(p.start && +new Date(p.start) < now) && (!p.status || p.status === 'open'));
    const E = p => window.flMarket?.edge ? window.flMarket.edge(p) : p.edge, pos = p => (E(p) || 0) > 0 && !(typeof p.sedge === 'number' && p.sedge <= 0);
    let pool = [];
    try { pool = BC?.rows ? BC.sort(BC.rows(open.filter(pos)), 'medge').map(r => r.p) : null } catch (e) { globalThis.flLog?.('home', e); pool = null }
    if (!pool) pool = open.filter(pos).sort((a, b) => E(b) - E(a) || b.ours - a.ours);
    const mkt = true;
    return (TP = { list, at: now, pool, mkt });
  }
  /* Which day the five are for. Today's open lines first. When today has none left (every game has started, or the
     books have only tomorrow up), the earliest later day that has a play, and the block then says that date: a line
     for tomorrow is never shown as "tonight". PLAY_DAY is null for today, else that day's midnight. */
  let PLAY_DAY = null;
  const dayStart = t => { const d = new Date(+new Date(t)); d.setHours(0, 0, 0, 0); return +d };
  function dayPool(pool) {
    const t0 = dayStart(Date.now()), by = new Map();
    for (const p of pool) { const k = p.start ? Math.max(t0, dayStart(p.start)) : t0; (by.get(k) || by.set(k, []).get(k)).push(p) }
    const k = by.has(t0) || !by.size ? t0 : Math.min(...by.keys());
    PLAY_DAY = k === t0 ? null : k;
    return by.get(k) || [];
  }
  function topPlays(list = HEAT.picks, n = 5) {
    const F = window.flFeed; if (!F || !list) return [];
    const all = edgePool(list).pool, pool = dayPool(all);
    // one play per player, in the Edge order; zero-heavy logs only when nothing readable is left (premium v3 fix round:
    // the old caps on stats and sports reordered the list, so Home's first five no longer matched the Lab's Biggest edges)
    const out = [], who = new Set();
    const take = ok => { for (const p of pool) { if (out.length >= n) return; const w = F.flat(p.name) || F.key(p); if (who.has(w) || !ok(p)) continue; who.add(w); out.push(p) } };
    take(p => readable(p));
    const shown = out.length; take(() => true);
    return [...out.slice(0, shown).sort((a, b) => pool.indexOf(a) - pool.indexOf(b)), ...out.slice(shown)];
  }
  // the reading kept from the last visit, in hand before the scoreboard or the feed has answered: no skeleton when it has plays
  function seedHeat() { const F = window.flFeed; if (HEAT.picks != null || !F) return; let k = []; try { k = F.now() } catch (e) { globalThis.flLog?.('home', e) }
    if (k.length && topPlays(k).length) { HEAT.picks = k; HEAT.delay = true; HEAT.good = F.keptAt() || 0; return }
    // the verified market service keeps nothing between visits, so Home keeps its own five (today's only, real lines as read)
    try { const c = JSON.parse(localStorage.getItem('fl.cf.' + playsKey()) || 'null'); if (c?.at && sameLocalDay(new Date(c.at)) && topPlays(c.data || []).length) { HEAT.picks = c.data; HEAT.delay = true; HEAT.good = c.at } } catch { /* nothing kept, or storage blocked */ } }
  // where flKit.cacheFirst keeps today's five: per reader and per plan, so a kept copy never crosses accounts or plans
  const playsKey = () => { const me = window.S?.me; return `home.plays.${me?.username || 'anon'}.${me?.plan?.effective || me?.plan?.plan || 'free'}.${me?.role || ''}` };
  const keptOf = list => { const t = topPlays(list); return [...t, ...restPlays(list, t)].map(p => ({ ...p, games: (p.games || []).slice(0, 20) })) };
  const POSTS = 'Lines usually go up in the morning of game day. This fills in by itself when they do.';
  /* one play alone would leave the right-hand column empty (v1.148 review, item 1): the Prop Board sits there instead,
     with the count of open lines read from the same board (nothing when the count is not known) */
  function morePlays() {
    let n = 0; try { n = (HEAT.picks || []).filter(p => p && (!p.status || p.status === 'open') && !(p.start && +new Date(p.start) < Date.now())).length } catch (e) { globalThis.flLog?.('home', e) }
    return `<div class="hm-more"><a class="hm-more-a" href="#/lab/explorer"><b>More plays on the Prop Board</b><small>${n > 1 ? `<span class="num">${n}</span> open lines, each with its hit rates and the games behind them.` : 'Every open line, each with its hit rates and the games behind them.'}</small><span class="bt ghost sm">Open the Prop Board</span></a></div>`;
  }
  /* Top plays (Erez, Dec 11): one featured play, the next four as ranked rows beside it, and under them the rest of the
     slate as a dense list. The loading, empty, failed and finished states are the ones Home already had. */
  function plays() {
    if (isOff('plays')) return '';
    const now = isNight() ? 'tonight' : 'today';
    seedHeat();
    const top = topPlays(), later = top.length && PLAY_DAY ? PLAY_DAY : 0, over = linesOver();
    // while the lines are still being read, only a slate kept from an earlier visit stands in (a first visit waits on the skeleton)
    const last0 = !top.length && isToday() && !HEAT.denied && (HEAT.picks != null || SLATE_KEPT) ? lastSlate(HEAT.picks == null) : null;
    // the heading follows what the body shows: a failed read shows its one panel, not the kept slate, so not its title either
    const last = last0 && (HEAT.picks == null || !HEAT.failed) ? last0 : null;
    let skel = false;
    const lab = '<button type="button" class="bt sm" data-shell="lab">Open the Lab</button><button type="button" class="bt ghost sm" data-shell="pred">Predictions</button>';
    const none = (t, d, btn = '') => `<div class="hm-noplays"><p><b>${t}</b><span>${d}</span></p><div class="hm-noplays-a">${lab}${btn}</div></div>`;
    // 8 seconds of skeleton at most, then the one panel. The skeleton is the featured play and four rows, so nothing jumps.
    const body = last && HEAT.picks == null ? last.html   // a return visit: the kept slate, not a skeleton, while the lines are read
      : HEAT.picks == null ? ((skel = !!window.flSkel?.within('home:heat', () => root.classList.contains('hub-on') && paint())) ? `<div class="hm-tp hm-tp-load" role="status" aria-live="polite"><span class="sr-only">Finding the top plays ${now}…</span><div class="hm-ft-skl" aria-hidden="true"><i class="skl hm-sk-pt"></i><span><i class="skl hm-sk-l1"></i><i class="skl hm-sk-l2"></i></span><i class="skl hm-sk-fig"></i><i class="skl hm-sk-fig"></i><i class="skl hm-sk-fig"></i><div class="hm-sk-stats"><i class="skl"></i><i class="skl"></i><i class="skl"></i></div></div><div class="hm-rk-skl" aria-hidden="true">${rowSkel(4)}</div></div>`
        : none('Top plays are taking longer than usual', `The lines haven’t loaded yet. ${POSTS}`, retry('heat')))
      : HEAT.denied ? state('pred', 'Predictions are switched off for you', 'Ask your admin for access.')
      : HEAT.failed ? none('Prices didn’t load', 'The books didn’t answer, so there is nothing to rank yet.', retry('heat'))
      : last ? last.html
      : linesOver() ? none(`${isNight() ? 'Tonight' : 'Today'}’s plays have started`, 'Every priced line is in play. Tomorrow’s lines post in the morning.', tomorrow)
      : !top.length ? none('No top plays yet', `A top play needs a line priced on both sides. ${isToday() ? POSTS : 'Lines post on the day of the games.'}`, tomorrow)
      : `<div class="hm-tp">${featPlay(top[0])}${top.length > 1 ? `<div class="hm-rk-w"><ol class="hm-rk-l" start="2" aria-label="Plays 2 to ${top.length}">${top.slice(1).map((p, i) => rankRow(p, i + 2)).join('')}</ol></div>` : morePlays()}</div>${stamp('heat')}`;
    const empty = !top.length && !last && !skel;   // the skeleton is laid out like the plays, so it sits on the page as they will
    const dayName = later ? (later - dayStart(Date.now()) <= 864e5 * 1.5 ? 'tomorrow' : new Date(later).toLocaleDateString([], { weekday: 'long' })) : 'today';
    const dayNote = later ? `<p class="lb hm-pl-day">For ${esc(new Date(later).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))}. ${over || HEAT.picks?.some(p => p.start && +new Date(p.start) < Date.now()) ? `${isNight() ? 'Tonight' : 'Today'}’s lines are all in play` : `No lines are open for ${now}`}, so these are the earliest open ones.</p>` : '';
    return `<section class="hm-today" aria-label="Top plays"><div class="hm-pl${empty ? ' is-empty' : ''}" aria-labelledby="hmPlH"><div class="sec-h"><h2 id="hmPlH">${last ? last.title : `Top plays ${dayName}`}</h2>${empty ? '' : last ? '<button type="button" class="lk" data-page="history">Pick history</button>' : '<button type="button" class="lk" data-shell="pred">All predictions</button>'}</div>${last ? '' : dayNote}${body}
      ${top.length ? `<p class="lb hm-pl-foot">Ranked by edge: the Model estimate minus the market’s chance, the same order as the Lab’s Biggest edges. One play per player. Hit rates describe past games, not tonight’s chance.${srcLine(top)}</p>` : ''}</div></section>`;
  }
  /* With no open play for today or a later day, the block is never an empty box: it shows how the last graded slate
     went, from the same ledger Pick history reads (flHistory: /api/record and /api/props/record). One kind of pick,
     never the two added together: the kind graded most recently. Every graded pick of that day is counted in the
     score; up to five are drawn, in the ledger's own order (not the best five), and it says how many there were. */
  /* Kept between visits (msg-21, item 3): the slate and the record card as last read, per reader, so a return visit
     draws them at once instead of a skeleton and the fresh read replaces them. Real figures as read, shown with the
     time they were read; nothing older than three days is used. */
  const homeKey = k => `fl.home.${k}.${window.S?.me?.username || 'anon'}`;
  const keptHome = k => { const v = store.get(homeKey(k), null); return v && v.at && Date.now() - v.at < 3 * 864e5 ? v : null };
  let SLATE_SIG = '', SLATE_KEPT = false; try { SLATE_KEPT = !!keptHome('slate') } catch { /* storage blocked */ }
  function slateData() {
    const Hh = window.flHistory, Hs = Hh?.state;
    if (!Hs || (!Hs.rows && !Hs.props)) return keptHome('slate');
    let rows = []; try { rows = Hh.all(Hs.rows, Hs.props, []).filter(e => (e.result === 'won' || e.result === 'lost') && e.t) } catch (e) { globalThis.flLog?.('home', e) }
    if (!rows.length) return null;
    const kind = rows[0].kind, day = dayStart(rows[0].t * 1000), slate = rows.filter(e => e.kind === kind && dayStart(e.t * 1000) === day);
    const won = slate.filter(e => e.result === 'won').length;
    const S = { at: Date.now(), kind, day, n: slate.length, won, lost: slate.length - won, eve: slate.some(e => new Date(e.t * 1000).getHours() >= 17),   // "last night" only when games were played in the evening
      shown: slate.slice(0, 5).map(e => ({ kind: e.kind, result: e.result, title: e.title, market: e.market, sub: e.sub, actual: e.actual, ours: e.ours, edge: e.edge, raw: { player: e.raw?.player || '', photo: e.raw?.photo || '' } })) };
    const sig = `${kind}:${day}:${S.n}:${won}`; if (sig !== SLATE_SIG) { SLATE_SIG = sig; store.set(homeKey('slate'), S) }
    return S;
  }
  function lastSlate(waiting = false) {
    const S = slateData(); if (!S || !S.shown?.length) return null;
    const t0 = dayStart(Date.now()), back = Math.round((t0 - S.day) / 864e5);
    const date = new Date(S.day).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const name = back === 0 ? 'Earlier today' : back === 1 ? (S.eve ? 'Last night' : 'Yesterday') : new Date(S.day).toLocaleDateString([], { weekday: 'long' });
    const what = S.kind === 'prop' ? 'player prop' : 'game pick', tn = isNight() ? 'tonight' : 'today';
    const why = waiting ? `Checking for ${tn}’s lines. Until they are in` : linesOver() ? `${isNight() ? 'Tonight' : 'Today'}’s lines are all in play, so` : HEAT.failed ? 'Prices didn’t load just now, so' : `No play is open for ${tn} yet, so`;
    return { title: `${name}: ${S.won}–${S.lost}`,
      html: `<p class="lb hm-pl-day"${waiting ? ' role="status"' : ''}>${why} this is the last graded slate.</p><p class="lb hm-pl-day hm-pl-day2">${S.n} ${what}${S.n === 1 ? '' : 's'} from ${esc(date)}, ${S.won} hit and ${S.lost} missed${S.n > S.shown.length ? `. Showing ${S.shown.length} of ${S.n}, in the record’s order` : ''}. ${HEAT.failed && !waiting ? retry('heat') : ''}</p>
        <ol class="hm-rs-l">${S.shown.map(resultRow).join('')}</ol>
        <div class="hm-noplays-a hm-res-a"><button type="button" class="bt sm" data-shell="lab">Open the Lab</button>${linesOver() ? tomorrow : ''}</div>` };
  }
  /* a graded pick of the last slate: one row like the ranked plays, the result in words with its mark, what it finished
     with, then the figures as they were when it was published */
  function resultRow(e) {
    const r = e.raw || {}, hit = e.result === 'won', name = e.kind === 'prop' ? r.player || e.title : e.title;
    const what = e.kind === 'prop' ? e.title.slice(String(r.player || '').length).trim().replace(/^./, c => c.toUpperCase()) : e.market;
    const figs = [e.ours != null ? `${e.kind === 'prop' ? 'Model estimate' : 'Floodlight chance'} <b class="num">${Math.round(e.ours * 100)}%</b>` : '', e.edge != null ? `edge vs market when published <b class="num">${sgn(Math.round(e.edge))} pts</b>` : ''].filter(Boolean).join(' · ');
    return `<li class="hm-rs ${hit ? 'is-hit' : 'is-miss'}"><button type="button" class="hm-rs-b" data-page="history">${portrait({ name, photo: r.photo }, 'hm-rk-pt')}
      <span class="hm-rs-t"><b class="hm-rs-name">${esc(name)}</b><span class="hm-rs-sel">${esc(what)}</span>${e.sub ? `<small class="hm-rs-m">${esc(e.sub)}</small>` : ''}</span>
      <span class="hm-rs-o"><b class="hm-rs-w">${ico(hit ? 'check' : 'x', 14)}${hit ? 'Hit' : 'Miss'}</b><small>${e.actual ? `Finished with <span class="num">${esc(e.actual)}</span>` : 'Graded from the final box score'}</small></span>
      ${figs ? `<small class="hm-rs-f">${figs.replace(/^./, c => c.toUpperCase())}</small>` : ''}</button></li>`;
  }
  /* ---------- Top plays, editorial (Erez, Dec 11) ----------
     The featured play leads with the pick itself as the headline. Under it, three figures with their own labels, so
     history and the model are never read as one number: the record on tonight's line ("7 of 10", the share second, the
     ten games as marks), Floodlight's estimate for tonight, and the edge with its unit and the market chance it is
     measured against (left out when no book prices both sides). One sentence says why it leads, from the numbers it
     was ranked on. One action opens the research; Watch (the star) keeps it on the watchlist (labacts.js: this browser and the
     account). Plays two to five are rows with their marks; the rest of the slate follows as a dense list. No grades,
     no count-ups and no chart entrance: every figure is drawn once, as it is. */
  const BOOK = { prizepicks: 'PrizePicks', sleeper: 'Sleeper', underdog: 'Underdog' };
  const pct = x => Math.round(x * 100);
  const n1 = v => v == null || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const sgn = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}`;
  const sideOf = p => p.yes ? (p.side === 'under' ? 'no' : 'yes') : p.side === 'under' ? 'under' : 'over';
  const startOf = p => { const t = p.start ? +new Date(p.start) : NaN; return isFinite(t) ? new Date(t) : null };
  const whenOf = p => { const d = startOf(p); return !d ? '' : sameLocalDay(d) ? hm(d) : `${d.toLocaleDateString([], { weekday: 'short' })} ${hm(d)}` };
  // the game's day in words, for the model's figure: tonight, today, tomorrow or the weekday (lines can be a day ahead)
  const dayOf = p => { const d = startOf(p); if (!d) return ''; if (sameLocalDay(d)) return d.getHours() >= 17 ? ' tonight' : ' today';
    const days = Math.round((dayStart(+d) - dayStart(Date.now())) / 864e5); return days === 1 ? ' tomorrow' : days > 1 ? ` on ${d.toLocaleDateString([], { weekday: 'long' })}` : '' };
  // the matchup as the books list it: "SAS vs PHX" at home, "SAS at PHX" away, "SAS v PHX" when the venue is not known
  // one rule (docs/definitions.md, flFmt.vs): "vs" at home or when the venue is not known, "@" away; never "v" or "at"
  const vsWord = p => { const h = p.venue !== undefined ? p.venue : p.home; return window.flFmt ? window.flFmt.vs(h) : h === false ? '@' : 'vs' };   // p.venue: one venue per game (edge.js)
  const vsOf = p => p.team && p.opp ? `${p.team} ${vsWord(p)} ${p.opp}` : p.game || '';
  // the last ten against tonight's line, counted the way the Lab counts them (labcore splits through flKit.windows)
  const l10Of = p => { const KT = window.flKit; if (!KT?.windows || !p.games?.length || p.line == null) return null; try { const w = KT.windows(p.games, { line: p.line, side: p.side, yes: p.yes }).find(x => x && x.key === 'l10'); return w && w.n ? w : null } catch (e) { globalThis.flLog?.('home', e); return null } };
  const mktOf = p => typeof p.market === 'number' && isFinite(p.market) ? pct(p.market) : null;
  const playEdge = p => { const e = window.flMarket?.edge ? window.flMarket.edge(p) : null; return e != null && isFinite(e) && mktOf(p) != null ? Math.round(+e) : null };
  const labOf = p => esc(JSON.stringify(window.flFeed.labArgs(p)));
  // a portrait: the photo cropped to the frame, the initials under it for when there is none (or it fails to load)
  const portrait = (p, cls, t = null, tc = '') => `<span class="hm-pt ${cls}"${tc || t?.color ? ` style="--tc:${esc(tc || markCol(t.color))}"` : ''}><span class="hm-pt-i" aria-hidden="true">${ini(p.name)}</span>${p.photo ? `<img src="${esc(p.photo)}" alt="" width="48" height="48" loading="lazy" decoding="async" onerror="this.remove()">` : ''}${t?.logo ? `<img class="hm-pt-tm" src="${esc(t.logo)}" alt="" width="18" height="18" loading="lazy" decoding="async" data-nomono onerror="this.remove()">` : ''}</span>`;
  /* The rest of the slate: the day's plays after the top five, in the same order, one per player. */
  function restPlays(list, top, n = 10) {
    if (!list || !window.flFeed) return [];
    const F = window.flFeed, who = new Set(top.map(p => F.flat(p.name) || F.key(p))), out = [];
    for (const p of dayPool(edgePool(list).pool)) { if (out.length >= n) break; const w = F.flat(p.name) || F.key(p); if (who.has(w)) continue; who.add(w); out.push(p) }
    return out;
  }
  // why the first play leads, in one sentence, from the numbers it was ranked on: the Prop Board's order compares the
  // record on tonight's line with the market's chance; an older server's order compares Floodlight's chance with it
  function whyLead(p, w) {
    // the figures are on the card already: the reason names what the order weighs, so nothing is said twice
    // the ranking is said once, under the list (simplification report, rec 13): the card only adds a reason the figures don't show
    if (mktOf(p) != null && typeof p.ours === 'number') return '';
    return p.reasons?.[0] ? `${esc(p.reasons[0])}.` : '';
  }
  // where the line came from and when the provider was last read (the pick's own read time, never this page's)
  const srcOf = ps => { const bk = [...new Set(ps.flatMap(p => p.books || []))].map(b => BOOK[b] || b), at = Math.max(0, ...ps.map(p => +new Date(p.at || 0) || 0));
    return { bk, at: at ? new Date(at) : null } };
  const atText = d => sameLocalDay(d) ? hm(d) : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${hm(d)}`;
  const srcLine = ps => { const { bk, at } = srcOf(ps); return bk.length || at ? ` Lines from ${bk.length ? esc(bk.join(' and ')) : 'the providers'}${at ? `, checked ${esc(atText(at))}` : ''}.` : '' };
  /* Watch (the star): the existing watchlist (labacts.js watch, kept in this browser and with the account), with its state on the button */
  const LA = () => window.flLabActs;
  const saveKey = p => { try { return LA().watch.key(LA().item(p), 'prop') } catch (e) { return '' } };
  const isSaved = p => { try { return !!LA()?.watch?.has(LA().item(p), 'prop') } catch (e) { return false } };
  const saveBtn = p => { if (!LA()?.watch || !saveKey(p)) return ''; const on = isSaved(p);
    return `<button type="button" class="hm-save" data-hmsave="${esc(saveKey(p))}" data-hmitem="${esc(JSON.stringify(LA().item(p)))}" aria-pressed="${on}" title="${on ? 'On your watchlist: tap to remove' : 'Add to your watchlist'}">${ico('star', 16)}<span>${on ? 'Saved' : 'Save'}</span><span class="sr-only">: ${esc(p.name)}, ${esc(p.text)}</span></button>` };
  // the icon-only star for a row: the same watchlist toggle as Watch, its state on the star
  const starBtn = p => { if (!LA()?.watch || !saveKey(p)) return ''; const on = isSaved(p);
    return `<button type="button" class="hm-star" data-hmsave="${esc(saveKey(p))}" data-hmitem="${esc(JSON.stringify(LA().item(p)))}" aria-pressed="${on}" aria-label="${on ? 'Watching' : 'Watch'}: ${esc(p.name)}, ${esc(p.text)}" title="${on ? 'Remove from your watchlist' : 'Add to your watchlist'}">${ico('star', 18)}</button>` };
  /* The figures a row stands on, from the one count the Lab uses (flKit.windows through labcore): L5, L10, L20 against
     the posted line, each with its sample. The last ten real values (oldest first, null = did not play) feed the mini
     bar graph (flchart.js flChart.mini), with the line drawn through it. */
  const winOf = p => { const KT = window.flKit; if (!KT?.windows || !p.games?.length || p.line == null) return {}; try { const o = {}; for (const w of KT.windows(p.games, { line: p.line, side: p.side, yes: p.yes }) || []) if (w?.key) o[w.key] = w; return o } catch (e) { globalThis.flLog?.('home', e); return {} } };
  const vals10 = p => (p.games || []).slice(0, 10).map(g => g && g.v != null && isFinite(g.v) ? +g.v : null).reverse();
  /* the numbers behind a mini graph, for its hover readout (brief 9.6: numerical data on interaction): the last ten,
     oldest first, each [value, opponent, date, home], with the line and side. The row itself says them in words. */
  const mgOf = p => { if (!p.games?.length) return ''; try { const gs = win10(p).reverse().map(g => [g && g.v != null && isFinite(g.v) ? +g.v : null, g?.oppAbbr || g?.opp || '', g?.date ? String(g.date).slice(0, 10) : '', g?.home === true ? 1 : g?.home === false ? 0 : -1]);
    return ` data-mg="${esc(JSON.stringify({ g: gs, l: p.yes ? .5 : p.line, s: p.side === 'under' ? 'under' : 'over', k: String(p.label || '') }))}"` } catch (e) { return '' } };
  const miniOf = (p, w = 112, h = 30) => { const C = window.flChart; if (!C?.mini || !p.games?.length) return ''; try { return C.mini(vals10(p), { line: p.yes ? .5 : p.line, side: p.side === 'under' ? 'under' : 'over', w, h, label: p.label }) } catch (e) { globalThis.flLog?.('home', e); return '' } };
  const rateCell = (k, w) => `<span class="hm-r" data-k="${k}">${w && w.dec ? `<b class="num">${pct(w.hit / w.dec)}%</b><small class="num">${w.hit}/${w.dec}</small>` : '<b>–</b><small>none</small>'}</span>`;
  const pickHTML = p => p.yes ? esc(p.text) : `${sideOf(p) === 'under' ? 'Under' : 'Over'} <b class="num">${n1(p.line)}</b> <span>${esc(String(p.label || '').toLowerCase())}</span>`;
  // a team's logo and colours from today's scoreboards: the logo on a portrait, '' when the feed has none
  function teamOf(sport, ab) {
    const want = String(ab || '').toUpperCase(); if (!want) return null;
    for (const g of H.games) { if (sport && g.lg !== sport && !(sport === 'soccer' && g.sport === 'soccer')) continue; for (const t of [g.a, g.b]) if (t && String(t.ab || '').toUpperCase() === want) return t }
    return null;
  }
  const rowSkel = n => `<div class="hm-pr-skl">${'<div class="hm-pr hm-pr-sk"><i class="skl hm-sk-n"></i><i class="skl hm-sk-pt"></i><span><i class="skl hm-sk-l1"></i><i class="skl hm-sk-l2"></i></span><i class="skl hm-sk-mini"></i><i class="skl hm-sk-r"></i></div>'.repeat(n)}</div>`;
  /* The featured play (premium brief 9.5, Dec 13): the player leads, not the line. On the left a portrait panel: the
     headshot (ESPN's are cut-outs, so it stands on the panel) over a quiet wash of the team's colour, with the team's
     logo, or the initials and the team's letters when there is no photo or logo. On the right: the name, the team and
     the opponent with the start, the statistic (its words kept together), the last ten as a real bar graph with the
     record beside it, and a strip of compact figures: L5 and L20, Floodlight's estimate, and the edge against the
     market's chance (left out when no book prices both sides). Each figure appears once on the card; the reason it
     leads names the ranking, not the numbers again. One action opens the research; Watch (the star) keeps it on the watchlist. */
  // a statistic in words that never breaks inside itself: "Over 1.5" stays together, "3-pointers made" stays together
  const keepT = t => esc(String(t || '')).replace(/-/g, '\u2011').replace(/ /g, '\u00a0');
  const statHTML = p => p.yes ? `<span class="hm-nw">${keepT(p.text)}</span>` : `<span class="hm-nw">${sideOf(p) === 'under' ? 'Under' : 'Over'}\u00a0<b class="num">${n1(p.line)}</b></span> <span class="hm-nw">${keepT(String(p.label || '').toLowerCase())}</span>`;
  // a team's colour for the portrait panel (no purple: the game tiles' own rule), '' when the scoreboard has none
  const tcOf = (p, t) => markCol(t?.color || teamColor(p.sport, p.team) || '');
  /* v4 (Erez's prototype, studio.js featured() and app.js bars()): the last ten games as a spark of small bars, oldest on
     the left, each as tall as its value against the highest, green where it cleared the line and red where it missed.
     The ten are the last ten games played (the DNP rule): a game the player missed between them is drawn as a short
     grey "DNP" stub and never counted; a value on the line is a push, drawn grey and left out of the count. */
  // the games behind a spark, newest first: back to the tenth game played, with any game missed between them
  const win10 = p => { const out = []; let n = 0; for (const g of p.games || []) { if (n >= 10) break; out.push(g); if (g && g.v != null && isFinite(g.v)) n++ } return out };
  const sparkOf = p => {
    if (!p?.games?.length || p.line == null) return '';
    const L = p.yes ? .5 : +p.line, under = !p.yes && p.side === 'under', out = win10(p).map(g => g && g.v != null && isFinite(g.v) ? +g.v : null);
    if (!out.some(v => v != null)) return '';
    const xs = out.reverse(), hi = Math.max(...xs.filter(v => v != null), L, 1);
    return `<span class="hm-spark" aria-hidden="true">${xs.map(v => v == null ? '<i class="is-dnp"></i>'
      : `<i class="${v === L ? 'is-push' : (under ? v < L : v > L) ? 'is-hit' : 'is-miss'}" style="height:${Math.max(6, Math.round(100 * v / hi))}%"></i>`).join('')}</span>` };
  // "6/10": hits over decided games in the last ten played (pushes left out), as the Lab counts them
  const markOf = p => { const w = l10Of(p); return w && w.dec ? `<b class="hm-n10 num${w.hit * 2 >= w.dec ? ' is-good' : ''}">${w.hit}/${w.dec}</b>` : '<b class="hm-n10 num">–</b>' };
  /* The featured play (prototype .hm-ft): a stadium photo panel with a dark wash and a soft green glow, the headshot
     cut out at the top right (the team's letters there when there is none), the player large, the pick in gold, the
     team and the matchup with the start; three figures in a glass strip (the record on tonight's line, the Model
     estimate, the Edge against the market's chance); Open research and Save, with where the line came from. */
  function featPlay(p) {
    const w = l10Of(p), s = sideOf(p), em = playEdge(p), mk = mktOf(p), { bk, at } = srcOf([p]), t = teamOf(p.sport, p.team), tc = tcOf(p, t);
    const fig = (k, v, sub, cls = '') => `<div class="hm-fig${cls}"><dt>${k}</dt><dd class="hm-fig-v">${v}</dd>${sub ? `<dd class="hm-fig-s">${sub}</dd>` : ''}</div>`;
    const hist = w && w.dec ? fig(`Last ${w.n} games`, `<b class="num">${w.hit} of ${w.dec}</b>`, `${esc(s)}${p.yes ? '' : ' ' + n1(p.line)} · <span class="num">${pct(w.rate)}%</span>${w.push ? ` · ${w.push} on the line left out` : ''}`, ' hm-fig-h')
      : fig('Recent games', '<b>No game log yet</b>', 'The research page shows what is known.', ' hm-fig-h');
    const model = typeof p.ours === 'number' ? fig('<span class="hm-fig-long">Model estimate</span><span class="hm-fig-short" aria-hidden="true">Model</span>', `<b class="num">${pct(p.ours)}%</b>`, `chance of the ${s}${dayOf(p)}`, ' hm-fig-m') : '';
    const edge = em != null ? fig('Edge', `<b class="num">${sgn(em)}</b> <span class="hm-fig-u">pts</span>`, `vs the market’s <span class="num">${mk}%</span>`, ` hm-fig-e${em > 0 ? ' is-pos' : ''}`) : '';
    const why = whyLead(p, w), logo = t?.logo ? `<img class="hm-ft-logo" src="${esc(t.logo)}" alt="" width="160" height="160" loading="lazy" decoding="async" data-nomono onerror="this.remove()">` : '';
    const src = bk.length || at ? `${bk.length ? `Line from ${esc(bk.join(' and '))}` : 'Line'}${at ? `, checked ${esc(atText(at))}` : ''}` : '';
    const meta = [p.opp ? `${vsWord(p)} ${p.opp}` : !p.team && p.game ? p.game : '', whenOf(p)].filter(Boolean).map(esc).join(' · ');
    return `<article class="hm-ft${p.photo ? ' has-shot' : ' no-shot'}" aria-labelledby="hmFtH"${tc ? ` style="--tc:${esc(tc)}"` : ''}>
      <div class="hm-ft-vis" aria-hidden="true">${logo}<span class="hm-ft-ini">${esc(p.team || ini(p.name))}</span>${p.photo ? `<img class="hm-ft-img" src="${esc(p.photo)}" alt="" width="260" height="190" loading="lazy" decoding="async" onerror="this.closest('.hm-ft')?.classList.replace('has-shot','no-shot');this.remove()">` : ''}</div>
      <div class="hm-ft-id"><h3 class="hm-ft-h" id="hmFtH"><span class="hm-ft-name">${esc(p.name)}</span><span class="sr-only">: </span><span class="hm-ft-sel">${statHTML(p)}<span aria-hidden="true">.</span></span></h3>
        <p class="hm-ft-m">${p.team ? `<span class="hm-tm"${p.teamName ? ` title="${esc(p.teamName)}"` : ''}>${esc(p.team)}</span> ` : ''}<span>${meta}</span></p></div>
      <dl class="hm-figs">${hist}${model}${edge}</dl>
      ${why ? `<p class="hm-ft-why"><b>Why it leads:</b> ${why}</p>` : ''}
      <div class="hm-ft-act"><button type="button" class="bt hm-ft-go" data-hublab="${labOf(p)}">Open research${ico('arrow', 16)}</button>${saveBtn(p)}${src ? `<p class="hm-ft-src">${src}</p>` : ''}</div>
    </article>`;
  }
  /* Plays two to five (prototype .hm-rk): rank, portrait, the player with the pick and the matchup and time under it,
     then the last ten as a spark with "6/10" beside it, and the star. The whole row opens the Lab with the player,
     stat, line and side loaded (the row's one button stretches over it; the star sits above it). */
  function rankRow(p, n, cls = 'hm-rk') {
    const t = teamOf(p.sport, p.team), w = l10Of(p);
    const meta = [vsOf(p), whenOf(p)].filter(Boolean).map(esc).join(' · ');
    return `<li class="${cls} hm-pr"><span class="hm-rk-n num" aria-hidden="true">${n}</span>${portrait(p, 'hm-rk-pt', t)}
      <span class="hm-pr-id"><button type="button" class="hm-rk-b hm-pr-go" data-hublab="${labOf(p)}"><span class="hm-rk-name">${esc(p.name)}</span><span class="sr-only">: ${esc(p.text)}.${w && w.dec ? ` Last ${w.n} games: ${w.hit} of ${w.dec}.` : ''}</span></button>
        <span class="hm-rk-sel hm-pr-pick" aria-hidden="true">${pickHTML(p)}</span>${meta ? `<span class="hm-rk-m" aria-hidden="true">${meta}</span>` : ''}</span>
      <span class="hm-rk-oc" aria-hidden="true"${mgOf(p)}>${sparkOf(p)}${markOf(p)}</span>
      <span class="hm-pr-end">${starBtn(p)}</span></li>`;
  }
  /* the rest of the slate (plays 6 on, the same Edge order, one per player), in the rail beside Top plays: compact rows
     with the rank, the last ten as the mini graph, the L10 record and the star. Five at first, the rest one press away.
     In the rail it balances the page at 1440 (the rail stood about 600 px short) and on phones it follows Top plays. */
  let MORE_ALL = false;
  /* v4 (prototype "More of the slate", main column): plays six on, in the same Edge order, one per player, as pick rows:
     portrait, the player with the matchup and the pick, the last ten as a spark with "6/10", the star. Five at first,
     the rest one press away. */
  function slateCard() {
    if (isOff('slate') || isOff('plays') || HEAT.denied || !HEAT.picks?.length) return '';
    const top = topPlays(); if (!top.length) return '';
    const rest = restPlays(HEAT.picks, top); if (!rest.length) return '';
    const shown = MORE_ALL ? rest : rest.slice(0, 5);
    const row = (p, i) => { const W = l10Of(p), t = teamOf(p.sport, p.team);
      return `<li class="hm-sl hm-pr">${portrait(p, 'hm-sl-pt', t, tcOf(p, t))}<span class="hm-pr-id"><button type="button" class="hm-sl-b hm-pr-go" data-hublab="${labOf(p)}"><span class="hm-sl-name">${esc(p.name)}</span><span class="sr-only">: play ${i + 6}, ${esc(p.text)}.${W && W.dec ? ` Last ${W.n} games: ${W.hit} of ${W.dec}.` : ''}</span></button>
        <span class="hm-sl-m" aria-hidden="true">${[vsOf(p), whenOf(p)].filter(Boolean).map(esc).join(' · ')}${vsOf(p) || whenOf(p) ? ' · ' : ''}${pickHTML(p)}</span></span>
        <span class="hm-sl-oc" aria-hidden="true"${mgOf(p)}>${sparkOf(p)}${markOf(p)}</span><span class="hm-pr-end">${starBtn(p)}</span></li>` };
    return `<section class="hm-box hm-rl-slate" aria-labelledby="hmBrH"><div class="sec-h"><h2 id="hmBrH">More of the slate</h2><a class="lk" href="#/lab/explorer">Prop Board</a></div>
      <ol class="hm-sl-l" start="6">${shown.map(row).join('')}</ol>${rest.length > 5 ? `<button type="button" class="hm-more-b" data-hmmore aria-expanded="${MORE_ALL}">${MORE_ALL ? 'Show fewer' : `Show ${rest.length - 5} more`}</button>` : ''}</section>`;
  }
  /* v4 (prototype .stadium, app.js hero()): the best game on now, else the next to start, else the last to finish, on the
     second stadium photo: the league and the clock in small capitals, both crests large with the names under them, the
     score huge with a gold colon (the start time before it begins), "In play" or "Full time" under it, and the way into
     its match centre. A score hidden by spoiler-free mode stays hidden. */
  function heroCard(list, ftr) {
    if (isOff('hero') || noLive() || !list.length) return '';
    const rank = g => g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2;
    const g = [ftr, ...list].filter(Boolean).sort((a, b) => rank(a) - rank(b) || (a === ftr ? -1 : b === ftr ? 1 : 0) || (a.state === 'post' ? b.date - a.date : a.date - b.date))[0];
    if (!g) return '';
    const live = g.state === 'in', pre = g.state === 'pre', hid = !pre && window.flMC?.spoil?.(g.key);
    const crest = t => { const c = markCol(t.color); return `<span class="hm-hero-cr"${c ? ` style="--tc:${esc(c)}"` : ''}><span aria-hidden="true">${esc((t.ab || t.name || '').slice(0, 3).toUpperCase())}</span>${t.logo ? `<img src="${esc(t.logo)}" alt="" width="78" height="78" loading="lazy" decoding="async" data-nomono onerror="this.remove()">` : ''}</span>` };
    const top = `${esc(lgLabel(g))}<span aria-hidden="true">&nbsp; / &nbsp;</span>${live ? `<span class="hm-hero-live">Live · ${esc(hid ? '' : sportClock(g) || '')}</span>` : pre ? esc(sameLocalDay(g.date) ? 'Today' : g.date.toLocaleDateString([], { weekday: 'long' })) : esc(statusText(g))}`;
    const mid = pre ? `<strong class="hm-hero-sc num">${esc(hm(g.date))}</strong><small>${esc(zoneOf(g.date) ? `${zoneOf(g.date)} start` : 'Start time')}</small>`
      : hid ? `<strong class="hm-hero-sc">vs</strong><small>Score hidden</small>` : `<strong class="hm-hero-sc num">${esc(g.a.score)} <span aria-hidden="true">:</span><span class="sr-only">to</span> ${esc(g.b.score)}</strong><small>${live ? 'In play' : g.sport === 'soccer' ? 'Full time' : 'Final'}</small>`;
    return `<section class="fl-photo-hero fl-photo-hero--b hm-hero" aria-label="${esc(live ? 'Live now' : pre ? 'Next game' : 'Latest result')}: ${esc(gameSay(g))}">
      <p class="hm-hero-top">${top}</p>
      <div class="hm-hero-duel"><div class="hm-hero-t">${crest(g.a)}<h3>${esc(g.a.name)}</h3></div><div class="hm-hero-mid">${mid}</div><div class="hm-hero-t">${crest(g.b)}<h3>${esc(g.b.name)}</h3></div></div>
      <button type="button" class="hm-glass" ${hubAttr(g)} data-hubtab="centre">${g.sport === 'soccer' ? 'Match centre' : 'Open game'}</button></section>`;
  }
  /* The last ten games against the line as marks, oldest on the left, with "7/10 over 3.5" beside them: Design's shared
     preview (kit.js flKit.outcomes), so Home and the Lab draw outcomes one way. It brings the game on hover, tap and
     the arrow keys, and its own words for screen readers. */
  const outcomes = o => window.flKit?.outcomes ? window.flKit.outcomes(o) : '';
  let REC_T0 = 0;
  /* The record, as Pick history keeps it, as a strip of figures: a hit rate only from 25 graded picks of that kind,
     "Limited sample" until 100, game picks and player props apart (never one blended rate). Units and the closing-line
     figure are shown only when the ledger has them: units need a saved price, the closing line needs a line that moved. */
  let REC_SIG = '';
  function recordCard() {
    const Hs = window.flHistory?.state, html = recordCard0(); if (!Hs) return html;
    if (Hs.rows || (Hs.status && !Hs.loading)) { if (Hs.rows && html !== REC_SIG) { REC_SIG = html; store.set(homeKey('rec'), { at: Date.now(), html }) } return html }
    // still reading (the grading status can answer before the record does): a return visit shows the record as last
    // read, with its time, instead of a skeleton or an early "No graded picks yet"
    const k = Hs.err ? null : keptHome('rec'); if (!k?.html) return html;
    return k.html.replace(/<aside class="card (hm-box )?hm-rec/, '<aside aria-busy="true" class="card hm-box hm-rec').replace(/<\/aside>\s*$/, `<p class="hm-stamp lb" role="status">As of ${esc(sameLocalDay(new Date(k.at)) ? hm(new Date(k.at)) : new Date(k.at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }))}. Checking for newer results…</p></aside>`);
  }
  function recordCard0() {
    const Hh = window.flHistory; if (!Hh) return '';
    const Hs = Hh.state, head = '<h2 id="hmRecH">Track record</h2>', link = '<button type="button" class="lk" data-page="history">Pick history</button>';
    if (!Hs.rows && !Hs.status && !Hs.loading && !Hs.at && !Hs.err) { REC_T0 = Date.now(); wakeSlow(); Hh.load() }
    const wrap = (x, busy, cls = '') => `<aside class="card hm-box hm-rec${cls}" aria-labelledby="hmRecH"${busy ? ' aria-busy="true"' : ''}><div class="hm-tick-h">${head}${busy ? '' : link}</div>${x}</aside>`;
    if (!Hs.rows && !Hs.status) return Hs.err && !Hs.loading ? wrap(state('', 'The record didn’t load', 'The record itself is safe on the server. Try again in a moment.', '<button type="button" class="bt ghost sm" data-hubretry="record">Try again</button>'))
      : slow(REC_T0) ? wrap(slowState(1, 'The record is taking longer than expected', 'record')) : wrap(loadingRows(1, 'Reading the record…'), true);
    const rows = Hh.all(Hs.rows, Hs.props, Hs.upcoming), S = Hh.summary(rows), pc = x => Math.round(x * 100), EARLY = Hh.EARLY || 25, FULL = Hh.FULL || 100;
    const signed = (x, dp = 1) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(dp)}`;
    if (!S.n) return wrap(`<p class="hm-rec-big">No graded picks yet</p><p class="lb">${S.waiting ? `${S.waiting} ${S.waiting === 1 ? 'pick is' : 'picks are'} waiting for ${S.waiting === 1 ? 'its game' : 'their games'}.` : 'Each pick is saved with its numbers when it is published.'}</p>`);
    /* v4 (prototype rec()): per kind of pick, never blended: the big figure (the hit rate from 25 graded picks, hits–misses
       before that), "26 wins · 14 losses", the sample note, and the latest graded results as a row of green and red
       tiles, oldest on the left (pushes and voids are not graded, so they draw no tile) */
    const kind = ([k, name]) => { const { S: K, iv } = Hh.kindRecord(rows, k), rec = `${K.won}–${K.lost}`;
      const done = rows.filter(e => e.kind === k && (e.result === 'won' || e.result === 'lost')).slice(0, 20).reverse();
      const note = !K.n ? 'Nothing graded yet' : K.n < EARLY ? `A hit rate shows from ${EARLY} graded` : `Of ${K.n} graded${iv ? ` · likely ${pc(iv[0])}–${pc(iv[1])}%` : ''}${K.n < FULL ? ' · <span class="kit-tag">Limited sample</span>' : ''}`;
      return `<div class="hm-rec-k" data-rec="${k}"><dt class="hm-rec-n">${name}</dt><dd class="hm-rec-row"><b class="num hm-rec-fig">${!K.n ? '–' : K.n >= EARLY ? `${pc(K.rate)}%` : rec}</b><span class="hm-rec-wl">${K.n ? `<span class="num">${K.won} win${K.won === 1 ? '' : 's'} · ${K.lost} loss${K.lost === 1 ? '' : 'es'}</span>` : ''}<small>${note}</small></span></dd>
        ${done.length ? `<dd class="hm-tiles" role="img" aria-label="Latest ${done.length} graded ${name.toLowerCase()}, oldest first: ${done.map(e => e.result === 'won' ? 'hit' : 'miss').join(', ')}">${done.map(e => `<i class="${e.result === 'won' ? 'is-hit' : 'is-miss'}"></i>`).join('')}</dd>` : ''}</div>` };
    const lim = S.n < FULL ? ' · <span class="kit-tag">Limited sample</span>' : '';
    const extra = S.n < EARLY ? '' : `${S.units == null ? '' : `<p class="hm-rec-x" data-rec="units"><span class="hm-rec-n">Units</span> <b class="num${S.units < 0 ? ' is-neg' : ''}">${signed(S.units)}</b> <small>ROI ${signed(S.roi * 100)}% · 1 unit a pick, over ${S.staked} priced${lim}</small></p>`}${
      S.clvN ? `<p class="hm-rec-x" data-rec="clv"><span class="hm-rec-n">Beat the closing line</span> <b class="num">${pc(S.clv)}%</b> <small>of ${S.clvN} where the line or price moved</small></p>` : ''}`;
    const kinds = [['match', 'Game picks'], ['prop', 'Player props']].filter(([k]) => Hh.kindRecord(rows, k).S.n);
    return wrap(`<dl class="hm-rec-two${kinds.length === 1 ? ' is-one' : ''}">${kinds.map(kind).join('')}</dl>${extra}${S.waiting ? `<p class="hm-rec-x" data-rec="wait"><span class="hm-rec-n">Waiting</span> <b class="num">${S.waiting}</b> <small>locked, for ${S.waiting === 1 ? 'its game' : 'their games'}</small></p>` : ''}`, false, ' hm-tick');
  }

  const WIRE = { rows: null, at: 0, loading: false, denied: false };
  // the member's favorite sports decide which leagues feed the wire; with none chosen it reads every league that has a source
  const WIRE_LG = { basketball: ['nba'], football: ['nfl'], baseball: ['mlb'], soccer: ['soccer'], cbb: ['cbb'], cfb: ['cfb'] };
  function loadWire() {
    if (WIRE.loading || Date.now() - WIRE.at < 5 * 60000 || !window.flTransfers) return; WIRE.loading = true; WIRE.t0 = Date.now(); wakeSlow();
    const fav = (window.S?.me?.prefs?.favSports || []).flatMap(k => WIRE_LG[k] || []);
    window.flTransfers.latest(fav, 3).then(d => { WIRE.rows = d.rows; WIRE.denied = d.denied; WIRE.failed = d.failed && !d.rows.length }).catch(() => { WIRE.rows = WIRE.rows || []; WIRE.failed = !WIRE.rows.length })
      .finally(() => { WIRE.loading = false; WIRE.at = Date.now(); if (root.classList.contains('hub-on')) paint() });
  }
  // the Transfer window's code loads after the first screen (tools/build.mjs LAZY): draw the wire once it is in
  document.addEventListener('fl:lazy', e => { if (e.detail?.group === 'transfers' && root.classList.contains('hub-on')) paint() });
  function wireCard() {
    const rows = WIRE.rows, day = d => d.toLocaleDateString([], { day: 'numeric', month: 'short' });
    const body = rows == null ? (slow(WIRE.t0) ? slowState(3, 'The latest moves are taking longer than expected.', 'wire') : loadingRows(3, 'Loading the latest moves…'))
      : WIRE.denied ? state('transfers', 'Transfers are switched off for you', 'Ask your admin for access.')
      : WIRE.failed ? state('transfers', 'The moves didn’t load', 'The league lists didn’t answer.', retry('wire'))
      : !rows.length ? state('transfers', 'No moves this week', 'None of your leagues has listed a trade or signing lately.')
      : rows.map(t => `<div class="rw"><span class="hm-move" aria-hidden="true">${face(t.from?.logo, t.from?.short || t.from?.name || '–', 'avx av-sm')}${ico('arrow', 14)}${face(t.to?.logo, t.to?.short || t.to?.name || '–', 'avx av-sm')}</span>
          <span class="rw-t"><b>${esc(t.player?.name || t.lead?.name || '')}</b><small>${esc([t.league, t.says?.line || [t.from?.short || t.from?.name, t.to?.short || t.to?.name].filter(Boolean).join(' to '), day(t.when)].filter(Boolean).join(' · '))}</small></span><span class="pl">${esc(t.label)}</span></div>`).join('');
    return `<section class="card hm-c3" aria-label="Transfer wire"><div class="sec-h"><h2>Transfer wire</h2><button type="button" class="lk" data-shell="transfers">All moves</button></div><div class="hm-rows">${body}</div></section>`;
  }
  /* ---------- the right rail (Dec 12 2026 redesign): watchlist, trends, injuries, the record, recently viewed, tools ----------
     Each block is a quiet panel that only appears when it has something real to show (the watchlist keeps a one-line
     invitation, since starring is how it fills). Rows reopen the Lab with the player, stat, line and side loaded. */
  const railBox = (k, id, title, link, body, cls = '') => `<section class="hm-rl hm-rl-${k}${cls}" aria-labelledby="${id}"><div class="hm-rl-h"><h2 id="${id}">${title}</h2>${link || ''}</div>${body}</section>`;
  const labLink = o => esc(JSON.stringify(o));
  // one compact row: name, what it is, the mini graph, one figure; the whole row opens the Lab
  // one compact row, the same parts as Top plays' rows: portrait, name with what it is, the last ten as a mini graph,
  // one figure (or the row's own button); the whole row opens the Lab
  const miniRow = (o) => `<li class="hm-mr${o.cls || ''}">${portrait({ name: o.name, photo: o.photo || '' }, 'hm-mr-pt', null, o.tc)}<button type="button" class="hm-mr-go" data-hublab="${labLink(o.lab)}"><span class="hm-mr-t"><b>${esc(o.name)}</b><small>${o.sub}</small></span><span class="sr-only">${esc(o.say || '')}</span></button>
    <span class="hm-mr-mini" aria-hidden="true"${o.mg || ''}>${o.mini || ''}</span>${o.end || `<span class="hm-mr-f" aria-hidden="true">${o.fig || ''}</span>`}</li>`;
  const pickFor = (sport, name, k) => (HEAT.picks || []).find(m => m && (!sport || m.sport === sport) && flat(m.name) === flat(name) && (!k || m.k === k));
  function watchCard() {
    if (isOff('watch')) return '';
    const W = LA()?.watch; if (!W) return '';
    // star = the watchlist (this panel); bookmark = boards: the panel links to both, so neither is hard to find
    const items = W.list().slice(0, 6), boards = '<a class="lk" href="#/boards">Boards</a>', link = `<span class="hm-rl-lks">${boards}<a class="lk" href="#/lab/watchlist">See all</a></span>`;
    if (!items.length) return railBox('watch', 'hmWatchH', 'Watchlist', boards, `<p class="hm-rl-empty">Star a play to follow it here with its last 10 games.</p>`);
    const rows = items.map(w => {
      const m = pickFor(w.sport, w.name, w.kind === 'player' ? '' : w.k), line = w.line ?? m?.line, side = w.side || m?.side || 'over';
      const g = m ? { ...m, line, side } : null, win = g ? l10Of(g) : null, moved = m && w.line != null && m.line != null && +m.line !== +w.line;
      const what = w.kind === 'player' ? 'Every line' : (w.text || [side, n1(line), w.label].filter(Boolean).join(' '));
      return miniRow({ name: w.name, photo: w.photo || m?.photo || '', tc: m ? tcOf(m, teamOf(m.sport, m.team)) : '', lab: { sport: w.sport, player: w.name, name: w.name, kind: 'player', stat: w.k || undefined, line: line ?? undefined, side },
        sub: `${esc(what)}${moved ? ` <span class="hm-mv">now ${esc(n1(m.line))}</span>` : !m ? ' <span class="hm-dim">no line today</span>' : ''}${win && win.dec ? ` · <span class="num hm-mr-rec">${win.hit}/${win.dec}</span>` : ''}`,
        mini: g ? miniOf(g, 110, 34) : '', mg: g ? mgOf(g) : '', say: win && win.dec ? `Last ${win.n} games: ${win.hit} of ${win.dec}.` : '',
        end: `<button type="button" class="hm-star" aria-pressed="true" data-hmunwatch="${esc(w.key)}" aria-label="Remove ${esc(w.name)} from your watchlist" title="Remove from your watchlist">${ico('star', 16)}</button>` });
    }).join('');
    return railBox('watch', 'hmWatchH', 'Watchlist', link, `<ul class="hm-mr-l">${rows}</ul>`);
  }
  // who is running hot and cold on today's open lines (the Lab's own rule), with the games behind it
  function trendsCard() {
    if (isOff('trends')) return '';
    const F = window.flFeed; if (!F || HEAT.denied || linesOver()) return '';
    if (HEAT.picks == null) return slow(HEAT.t0) ? '' : railBox('trends', 'hmTrH', 'Recent trends', '', `<div class="hm-mr-skl" role="status"><span class="sr-only">Loading trends…</span>${'<div class="hm-mr-sk" aria-hidden="true"><span><i class="skl hm-sk-l1"></i><i class="skl hm-sk-l2"></i></span><i class="skl hm-sk-mm"></i><i class="skl hm-sk-v"></i></div>'.repeat(4)}</div>`);
    /* Over the posted line in the last ten (the Lab's count): 70% or more of the decided games, or 30% or fewer, worded
       as history (no "running hot/cold" labels, brief Part 15.1). One line per player (the one with the most games behind it), today's open lines only. */
    const by = new Map(), now = Date.now();
    for (const p of HEAT.picks) { if (!p || p.yes || p.line == null || (p.start && +new Date(p.start) < now)) continue; const w = l10Of({ ...p, side: 'over' }); if (!w || w.dec < 8) continue;
      const k = p.sport + flat(p.name), r = w.hit / w.dec, o = by.get(k); if (!o || Math.abs(r - .5) > Math.abs(o.r - .5)) by.set(k, { p: { ...p, side: 'over' }, w, r }) }
    const all = [...by.values()], hot = all.filter(x => x.r >= .7).sort((a, b) => b.r - a.r || b.w.dec - a.w.dec).slice(0, 3), cold = all.filter(x => x.r <= .3).sort((a, b) => a.r - b.r || b.w.dec - a.w.dec).slice(0, 2);   // a short list: the full one is on Trends
    const row = ({ p, w }) => miniRow({ name: p.name, photo: p.photo, tc: tcOf(p, teamOf(p.sport, p.team)), lab: { ...window.flFeed.labArgs(p), side: 'over' }, sub: `Over ${n1(p.line)} ${esc(String(p.label || '').toLowerCase())}`,
      mini: miniOf(p, 110, 34), mg: mgOf(p), fig: `<b class="num">${w.hit}/${w.dec}</b>`, say: `Over the line in ${w.hit} of the last ${w.dec} games.` });
    if (!hot.length && !cold.length) return '';
    return railBox('trends', 'hmTrH', 'Recent trends', '<a class="lk" href="#/lab/trends">Trends</a>',
      `${hot.length ? `<h3 class="hm-rl-sub"><i class="hm-tr-dot is-hot" aria-hidden="true"></i>Over in 70%+ of last 10</h3><ul class="hm-mr-l">${hot.map(row).join('')}</ul>` : ''}${cold.length ? `<h3 class="hm-rl-sub"><i class="hm-tr-dot is-cold" aria-hidden="true"></i>Over in 30% or less of last 10</h3><ul class="hm-mr-l">${cold.map(row).join('')}</ul>` : ''}`);
  }
  /* Injury updates: players with a line today who are on their league's injury report (injuries.js reads ESPN's
     reports). Nothing on the report, or no report loaded: no block. Never a guess. */
  const INJ_LG = ['nba', 'nfl', 'nhl', 'mlb', 'wnba'], INJ_AT = {};
  function injCard() {
    if (isOff('inj')) return '';
    const I = window.flInjuries; if (!I || !HEAT.picks?.length) return '';
    const sports = [...new Set(HEAT.picks.map(p => p.sport))].filter(s => INJ_LG.includes(s) && I.PATH?.[s]);
    const seenN = new Set(), out = [];
    for (const sp of sports) { if (!I.ready(sp)) { if (Date.now() - (INJ_AT[sp] || 0) > 6e5) { INJ_AT[sp] = Date.now(); try { I.load(sp) } catch (e) { globalThis.flLog?.('home', e) } } continue }   // asked once per 10 minutes: a report that fails is not asked again on every draw
      for (const p of HEAT.picks) { if (p.sport !== sp || seenN.has(sp + flat(p.name))) continue; seenN.add(sp + flat(p.name)); let st = null; try { st = I.status(sp, p.name) } catch (e) { /* not listed */ }
        if (st && ['out', 'doubtful', 'questionable', 'dtd'].includes(st.lv)) out.push({ p, st }) } }
    if (!out.length) return '';
    const ord = { out: 0, doubtful: 1, questionable: 2, dtd: 3 };
    out.sort((a, b) => ord[a.st.lv] - ord[b.st.lv]);
    return railBox('inj', 'hmInjH', 'Injury updates', '<a class="lk" href="#/injuries" data-page="injuries">Report</a>', `<ul class="hm-inj-l">${out.slice(0, 5).map(({ p, st }) =>
      `<li><button type="button" class="hm-inj" data-hublab="${labLink(window.flFeed.labArgs(p))}"><span class="hm-inj-s is-${esc(st.lv)}">${esc(st.status || I.LEVEL_NAME?.[st.lv] || '')}</span><span class="hm-mr-t"><b>${esc(p.name)}</b><small>${esc([p.team, st.what || st.detail || ''].filter(Boolean).join(', '))}</small></span></button></li>`).join('')}</ul>`);
  }
  /* Research tools: the Lab's pages, one press each. The Lab's own search lives in the header now. */
  function labCard() {
    if (isOff('lab')) return '';
    const go = (href, i, t, d) => `<li><a class="hm-tool" href="${href}">${ico(i, 18)}<span><b>${t}</b><small>${d}</small></span></a></li>`;
    return railBox('lab', 'hmLabH', 'Research tools', '<button type="button" class="lk" data-shell="lab">Open the Lab</button>', `<ul class="hm-tools">
      ${go('#/lab/explorer', 'grid', 'Prop Board', 'Every open line')}${go('#/lab/trends', 'trend', 'Trends', 'Who is clearing lines')}${go('#/lab/compare', 'compare', 'Compare', 'Two players, one line')}
      ${go('#/lab/matchups', 'versus', 'Matchups', 'Opponent splits')}${go('#/lab/streaks', 'bolt', 'Streaks', 'Runs over and under')}${go('#/predictions', 'pred', 'Predictions', 'Ranked by edge')}</ul>`);
  }
  /* The matchup strip: today's games as a row of score bugs, live first, then by start time, then finals. It scrolls
     sideways (snapping to each game) and has arrow buttons on wide screens. The featured game wears the selected mark.
     A game opens the way a game card does (its match centre or the sport's game sheet). */
  /* the game clock in each sport's own words (brief 9.4): quarters for basketball and football ("Q3 8:01"), periods for
     hockey ("P3 5:00"), halftime as "Half", overtime as "OT"; baseball's innings ("Top 5th") and soccer's minute ("67'")
     read well as the feeds give them. Anything unrecognised is shown as the feed wrote it. */
  const ORD = { '1st': 1, '2nd': 2, '3rd': 3, '4th': 4 };
  function sportClock(g) {
    const c = String(g.clock || '').trim(), pre = g.sport === 'hockey' ? 'P' : ['basketball', 'football'].includes(g.sport) ? 'Q' : '';
    if (!c || !pre) return c;
    if (/^half/i.test(c)) return 'Half';
    let m = /^end of (?:the )?(1st|2nd|3rd|4th)/i.exec(c); if (m) return `End ${pre}${ORD[m[1].toLowerCase()]}`;
    m = /^(\d{1,2}:\d{2}|\d+\.\d)\s*-\s*(1st|2nd|3rd|4th|\d?OT)/i.exec(c) || /^(1st|2nd|3rd|4th|\d?OT)\s+(\d{1,2}:\d{2}|\d+\.\d)/i.exec(c);
    if (m) { const [t, p] = /:|\./.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]], q = ORD[p.toLowerCase()]; return `${q ? pre + q : p.toUpperCase()} ${t}` }
    return c;
  }
  function statusText(g) {
    const hid = g.state !== 'pre' && window.flMC?.spoil?.(g.key);
    if (g.state === 'in') return hid ? 'Live' : sportClock(g) || 'Live';
    if (g.state === 'post') return /final|ft|full/i.test(g.final || '') ? g.final : 'Final';
    return sameLocalDay(g.date) ? hm(g.date) : `${g.date.toLocaleDateString([], { weekday: 'short' })} ${hm(g.date)}`;
  }
  function gameStatus(g) { return `<span class="hm-st${g.state === 'in' ? ' is-live' : ''}">${g.state === 'in' ? '<i aria-hidden="true"></i>' : ''}${esc(statusText(g))}</span>` }
  /* a game button's name starts with exactly what it shows, in the same order (WCAG 2.5.3, label in name: a voice user
     says what they see), then the full team names and whatever the screen leaves out. The markup keeps a space between
     its parts, so the shown text reads as words to assistive technology too. */
  const scored = g => g.state !== 'pre' && !window.flMC?.spoil?.(g.key), said = xs => xs.filter(x => x != null && x !== '').join(' ');
  const sayTile = g => `${said([lgLabel(g), statusText(g), g.a.ab || g.a.name, scored(g) ? g.a.score : '', g.b.ab || g.b.name, scored(g) ? g.b.score : ''])}: ${gameSay(g)}`;
  const sayRow = g => `${said([statusText(g), g.a.name, scored(g) ? `${g.a.score}–${g.b.score}` : 'vs', g.b.name, g.tv])}: ${gameSay(g)}`;
  // the club colour rings the mark; a violet or magenta one turns to the nearest blue, the same rule as the game cards
  const markCol = c => /^#?[0-9a-f]{3,8}$/i.test(c || '') ? tileCols(c, c)[0] : '';
  const teamMark = t => `<span class="hm-tmk"${markCol(t.color) ? ` style="--tc:${esc(markCol(t.color))}"` : ''}>${t.logo ? `<img src="${esc(t.logo)}" alt="" width="20" height="20" loading="lazy" decoding="async" data-nomono onerror="this.remove()">` : ''}</span>`;   // no logo: the club's colour ring alone (its short name is printed beside it)
  const gameSay = g => { const hid = g.state !== 'pre' && window.flMC?.spoil?.(g.key); return `${g.a.full || g.a.name} ${g.state === 'pre' || hid ? 'vs' : `${g.a.score} to ${g.b.score}`} ${g.b.full || g.b.name}, ${lgLabel(g)}, ${g.state === 'in' ? `live, ${g.clock}` : g.state === 'post' ? 'final' : hm(g.date)}` };
  function strip(list, ftr, ready) {
    if (noLive() || isOff('strip')) return '';
    if (!ready) return slow(H.t0) ? '' : `<section class="hm-strip is-load" aria-label="Today’s games" aria-busy="true"><div class="sec-h"><h2>${isToday() ? 'Today’s games' : 'Schedule'}</h2></div><ol class="hm-strip-l">${'<li><span class="hm-mt hm-mt-sk"><i class="skl"></i><i class="skl"></i><i class="skl"></i></span></li>'.repeat(8)}</ol></section>`;
    if (!list.length) return '';
    // live first, then still to start, then finals; within each, games of followed teams and watched games first
    const rank = g => g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2, F = favList(), yours = g => isMine(g, F) || watching(g.key) ? 0 : 1;
    const gs = [...list].sort((a, b) => rank(a) - rank(b) || yours(a) - yours(b) || (a.state === 'post' ? b.date - a.date : a.date - b.date) || pts(b) - pts(a)).slice(0, 40);
    const tab0 = Math.max(0, gs.indexOf(ftr));   // one tile in the Tab order; the arrow keys move along the strip
    const tile = (g, i) => { const hid = g.state !== 'pre' && window.flMC?.spoil?.(g.key), sc = g.state !== 'pre' && !hid;
      const side = (t, o) => `<span class="hm-mt-t${g.state === 'post' && !hid && o.winner ? ' is-lose' : ''}">${teamMark(t)} <span class="hm-mt-ab">${esc(t.ab || t.name)}</span> ${sc ? `<b class="num">${esc(t.score)}</b>` : ''}</span>`;
      return `<li><button type="button" class="hm-mt${g === ftr ? ' is-sel' : ''}${g.state === 'in' ? ' is-live' : ''}${yours(g) ? '' : ' is-yours'}" ${hubAttr(g)} tabindex="${i === tab0 ? 0 : -1}"${g === ftr ? ' aria-current="true"' : ''} aria-label="${esc(sayTile(g))}${g === ftr ? ', featured' : ''}">
        <span class="hm-mt-h" aria-hidden="true"><span class="hm-mt-lg">${esc(lgLabel(g))}</span> ${gameStatus(g)}</span> <span aria-hidden="true">${side(g.a, g.b)} ${side(g.b, g.a)}</span> <span class="hm-mt-f" aria-hidden="true">${g.state === 'pre' ? 'Preview' : g.state === 'in' ? 'Game feed' : 'Recap'}<i>↗</i></span></button></li>` };   // the footer link: the Floodlight Scout game card (Dec 14)
    const nLive = gs.filter(g => g.state === 'in').length;
    return `<section class="hm-strip" aria-labelledby="hmStripH"><div class="sec-h"><h2 id="hmStripH">${isToday() ? 'Today’s games' : 'Schedule'}<span class="sr-only">: ${gs.length} game${gs.length === 1 ? '' : 's'}${nLive ? `, ${nLive} live` : ''}</span></h2><button type="button" class="lk" data-shell="live">View schedule</button></div>
      <button type="button" class="hm-strip-ar is-l" data-hmstrip="-1" aria-label="Scroll games left" tabindex="-1">${ico('left', 18)}</button>
      <ol class="hm-strip-l" role="list" aria-keyshortcuts="ArrowLeft ArrowRight Home End">${gs.map(tile).join('')}</ol>
      <button type="button" class="hm-strip-ar is-r" data-hmstrip="1" aria-label="Scroll games right" tabindex="-1">${ico('right', 18)}</button></section>`;
  }
  /* Today's games as a compact list, grouped by league: status, the two teams with logos and scores, the channel. */
  function gamesList(gs) {
    const by = new Map(); for (const g of gs) { const k = lgLabel(g); (by.get(k) || by.set(k, []).get(k)).push(g) }
    const row = g => { const hid = g.state !== 'pre' && window.flMC?.spoil?.(g.key), sc = g.state !== 'pre' && !hid, lose = t => g.state === 'post' && !hid && (t === g.a ? g.b.winner : g.a.winner);
      return `<li><button type="button" class="hm-gl-r${g.state === 'in' ? ' is-live' : ''}" ${hubAttr(g)} aria-label="${esc(sayRow(g))}"><span aria-hidden="true" class="hm-gl-in">${gameStatus(g)}
        <span class="hm-gl-t is-a${lose(g.a) ? ' is-lose' : ''}"><span class="hm-gl-n">${esc(g.a.name)}</span> ${teamMark(g.a)}</span> <span class="hm-gl-sc num">${sc ? `${esc(g.a.score)}<i>–</i>${esc(g.b.score)}` : '<i>vs</i>'}</span>
        <span class="hm-gl-t is-b${lose(g.b) ? ' is-lose' : ''}">${teamMark(g.b)} <span class="hm-gl-n">${esc(g.b.name)}</span></span> <span class="hm-gl-tv">${esc(g.tv || '')}</span>${ico('right', 16)}</span></button></li>` };
    return `<div class="hm-gl">${[...by].map(([lg, xs]) => `<div class="hm-gl-g"><h3 class="hm-gl-lg">${esc(lg)}<span class="num">${xs.length}</span></h3><ul>${xs.map(row).join('')}</ul></div>`).join('')}</div>`;
  }

  // "Sat, Dec 12 · 10:00 PM ET": the reader's own zone, with the US zones said the short way
  const zoneOf = d => { const z = new Intl.DateTimeFormat([], { timeZoneName: 'short' }).formatToParts(d).find(x => x.type === 'timeZoneName')?.value || '';
    return z.replace(/^([ECMP])[SD]T$/, '$1T') };
  const whenTz = d => `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${hm(d)} ${zoneOf(d)}`.trim();
  const longDay = d => d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  function fightTiles() {
    const now = Date.now();
    // UFC: live if a card is on now, else the nearest card still to start; only past cards: say no event is announced
    const ufcs = H.ufc || [], liveU = ufcs.find(e => e.state === 'in'), nextU = ufcs.filter(e => e.state === 'pre' && +e.date > now - 6 * 36e5).sort((a, b) => a.date - b.date)[0];
    const lastU = ufcs.filter(e => e.state === 'post').sort((a, b) => b.date - a.date)[0];
    const bxWhen = e => e.ts ? new Date(e.ts) : new Date(e.date + 'T20:00:00');
    const boxes = (H.box || []).filter(e => !e.postponed);
    const liveB = boxes.find(e => /^(live|in)$/i.test(e.status || '')), nextB = boxes.filter(e => bxWhen(e) > now - 6 * 36e5 && e.status !== 'FT' && e !== liveB).sort((a, b) => bxWhen(a) - bxWhen(b))[0];
    const tile = o => `<article class="card hm-fight"><div class="sec-h"><span class="lb">${ico(o.kind === 'ufc' ? 'ufc' : 'boxing')} ${o.k}</span>${o.live ? '<span class="pl live"><i></i>Live</span>' : ''}</div>
        <h3>${esc(o.title)}</h3>${o.a ? `<div class="hm-vs">${face(o.a.photo, o.a.name, 'avx av-lg')}<span><b>${esc(o.a.name || 'TBA')}</b><small class="lb">${esc(o.a.rec || '')}</small></span><i>vs</i><span><b>${esc(o.b.name || 'TBA')}</b><small class="lb">${esc(o.b.rec || '')}</small></span>${face(o.b.photo, o.b.name, 'avx av-lg')}</div>` : ''}
        ${o.when ? `<p class="hm-fwhen"><b>${esc(whenTz(o.when))}</b></p>` : ''}${o.note ? `<p class="hm-fwhen">${esc(o.note)}</p>` : ''}${o.cd ? countdown(+o.when) : ''}${o.place ? `<p class="lb">${esc(o.place)}</p>` : ''}
        <button type="button" class="bt ghost" data-hubgo="${o.kind}"${o.id ? ` data-hubid="${esc(o.id)}"` : ''} aria-label="${esc(o.aria)}">${esc(o.btn)}</button></article>`;
    const out = [];
    if (liveU) { const m = liveU.live || liveU.main || {}; out.push(tile({ kind: 'ufc', k: 'UFC, live now', title: liveU.name, a: m.a || {}, b: m.b || {}, when: liveU.date, place: liveU.place, live: true, id: liveU.id, btn: 'Follow live', aria: `Follow ${liveU.name} live` })) }
    else if (nextU) { const m = nextU.main || {}; out.push(tile({ kind: 'ufc', k: 'Next UFC event', title: nextU.name, a: m.a || {}, b: m.b || {}, when: nextU.date, cd: +nextU.date > now, place: nextU.place, id: nextU.id, btn: 'Open the card', aria: `Open the ${nextU.name} card, ${longDay(nextU.date)}` })) }
    else if (lastU) out.push(tile({ kind: 'ufc', k: 'UFC', title: 'No UFC event announced yet', note: `Last event: ${lastU.name} · ${lastU.date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`, id: lastU.id, btn: 'See results', aria: `See the results of ${lastU.name}` }));
    const bx = liveB || nextB;
    if (bx) { const w = bxWhen(bx), title = bx.series || bx.name;
      out.push(tile({ kind: 'boxing', k: liveB ? 'Boxing, live now' : 'Next boxing night', title, a: { name: bx.a }, b: { name: bx.b }, when: w, cd: !liveB && +w > now, place: [bx.venue, bx.city].filter(Boolean).join(' · '), live: !!liveB, id: bx.id,
        btn: liveB ? 'Follow live' : 'Open fight night', aria: liveB ? `Follow ${title} live` : `Open fight night: ${title}, ${longDay(w)}` })) }
    return out.join('');
  }
  function standouts(list) {
    const seen = new Set(), rows = [];
    for (const g of list.filter(g => g.state !== 'pre' && !window.flMC?.spoil(g.key)).sort((a, b) => b.weight - a.weight)) for (const l of g.leaders) {
      if (!l.name || seen.has(l.name)) continue;
      const rank = /point|goal/i.test(l.cat) ? 3 : /rating|passing|yards/i.test(l.cat) ? 2 : 1;
      seen.add(l.name); rows.push({ ...l, g, score: g.weight * 10 + rank * 5 + Math.min(l.val, 60) / 4 });
    }
    rows.sort((a, b) => b.score - a.score);
    if (!rows.length) { const started = list.some(g => g.state !== 'pre');
      return list.length ? `<section class="card hm-thin" aria-label="Standout lines"><div class="sec-h"><h2>Standout lines</h2></div>${state('', started ? 'No standout lines to show' : 'Standout lines start with the first game', started ? 'The games in play have no player numbers yet, or their scores are hidden.' : `The first game ${isToday() ? 'today' : 'that day'} starts at ${hm([...list].sort((a, b) => a.date - b.date)[0].date)}.`)}</section>` : '' }
    return `<section class="card" aria-label="Standout players"><div class="sec-h"><h2>Standout lines</h2><span class="lb">From ${isToday() ? 'today’s' : 'this day’s'} games</span></div><div class="hm-rows hm-two">${rows.slice(0, 6).map(r => `
      <button type="button" class="rw" ${hubAttr(r.g)}>${face(r.shot, r.name)}<span class="rw-t"><b>${esc(r.name)}</b><small>${esc((t => t ? `${t.name} vs ${(t === r.g.a ? r.g.b : r.g.a).name}` : `${r.g.a.name} vs ${r.g.b.name}`)([r.g.a, r.g.b].find(t => r.team && t.id === r.team)))}</small></span><span class="hm-val"><b class="num">${esc(r.show || r.val)}</b><small class="lb">${esc(r.abbr || r.cat)}</small></span></button>`).join('')}</div></section>`;
  }
  /* Your games: followed teams and watched games, live first. With no team followed yet, one thin line inviting a choice;
     with teams followed but none playing, one thin line saying so. Cards only when there are games to show. */
  function mine(list) {
    const F = favList();
    if (MY.edit) return editor(list);
    /* v4 (prototype "Your games", right column): a quiet card of score rows (league and clock, then each team with its
       crest and score), live first; with nothing followed, the same card with the way to follow a team */
    const card = (body, link = '<button type="button" class="lk" data-shell="live">All games</button>') => `<section class="hm-box hm-mine" aria-labelledby="hmMineH"><div class="sec-h"><h2 id="hmMineH">Your games</h2>${link}</div>${body}</section>`;
    const empty = (t, d, acts) => card(`<div class="hm-mine-e"><p><b>${t}</b><span>${d}</span></p><div class="hm-ban-acts">${acts}</div></div>`);
    if (!F.length && !MY.watch.length) return MY.skip ? '' : empty('Personalize Floodlight', 'Follow teams to put their games first.',
      `<button type="button" class="bt ghost sm" data-hubmy="edit">Choose teams</button><button type="button" class="ib" data-hubmy="skip" aria-label="Hide this for now" title="Hide this for now">${ico('x', 16)}</button>`);
    const rank = g => (g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2), isFav = g => [g.a, g.b].some(t => level(g, t) === 'fav'), games = list.filter(g => isMine(g, F) || watching(g.key)).sort((a, b) => (isFav(b) ? 1 : 0) - (isFav(a) ? 1 : 0) || rank(a) - rank(b) || a.date - b.date);
    const gone = MY.watch.filter(w => !list.some(g => g.key === w.key)).length;
    if (!games.length) return empty(`None of your teams play ${isToday() ? 'today' : 'this day'}`, gone ? `${gone} watched ${gone === 1 ? 'game is' : 'games are'} on another day.` : 'Look at another day, or follow more teams.',
      `<button type="button" class="bt ghost sm" data-hubday="1">Tomorrow</button><button type="button" class="bt ghost sm" data-hubmy="edit">Edit your teams</button>`);
    const tag = g => watching(g.key) && !isMine(g, F) ? '<span class="pl hm-wtag">Watching</span>' : isFav(g) ? `<span class="pl hm-wtag">${ico('star', 12)}Favorite</span>` : '';
    const team = (g, t, sc) => `<span class="hm-yg-t${g.state === 'post' && sc && (t === g.a ? g.b.winner : g.a.winner) ? ' is-lose' : ''}">${teamMark(t)}<span class="hm-yg-n">${esc(t.name)}</span>${sc ? `<b class="num">${esc(t.score)}</b>` : ''}</span>`;
    const row = g => { const sc = scored(g); return `<li><button type="button" class="hm-yg" ${hubAttr(g)} aria-label="${esc(sayRow(g))}"><span class="hm-yg-h" aria-hidden="true"><small>${esc(lgLabel(g))}</small>${tag(g)}${gameStatus(g)}</span><span aria-hidden="true">${team(g, g.a, sc)}${team(g, g.b, sc)}</span></button></li>` };
    return card(`<ul class="hm-yg-l">${games.slice(0, 4).map(row).join('')}</ul>${games.length > 4 ? `<p class="lb hm-yg-more">${games.length - 4} more ${isToday() ? 'today' : 'this day'} on Live</p>` : ''}<button type="button" class="lk hm-yg-edit" data-hubmy="edit">Edit your teams</button>`);
  }
  /* Continue researching: the last things you looked at, anywhere on the site (recent.js keeps them): two players you
     compared, a trend, a pick's evidence, an unfinished parlay, a game, a player or team in the Lab. Each card reopens
     it; each can be pinned, saved to a board or removed, and the whole history can be cleared. */
  const BACK = { all: false, confirm: false };
  function back(list) {
    if (isOff('back') || !window.flRecent) return '';
    const R = window.flRecent, F = favList(), items = R.list().filter(x => x.kind !== 'game' || !(r => r && (isMine(r, F) || watching(r.key)))(list.find(g => 'game:' + g.key === x.key)));
    if (!items.length) return '';
    const shown = BACK.all ? items.slice(0, 16) : items.slice(0, 5);
    const KIND = { player: 'Player', team: 'Team', compare: 'Comparison', trend: 'Trend', pred: 'Prediction', parlay: 'Parlay draft', game: 'Game', filters: 'Filters', props: 'Prop explorer', note: 'Note' };
    const live = x => { if (x.kind !== 'game') return ''; const g = list.find(y => 'game:' + y.key === x.key); return !g ? '' : g.state === 'in' ? '<span class="pl live"><i></i>Live</span>' : g.state === 'pre' ? `<span class="lb">${esc(hm(g.date))}</span>` : '<span class="lb">Final</span>' };
    const faces = x => (x.kind === 'player' || x.open?.lab?.name) && !x.photo2 ? portrait({ name: x.open?.lab?.name || x.label, photo: x.photo || '' }, 'hm-mr-pt') : x.photo || x.photo2 ? `<span class="rc-faces" aria-hidden="true">${[x.photo, x.photo2].filter(Boolean).map((src, i) => face(src, i ? '' : x.label, 'avx av-sm')).join('')}</span>` : `<span class="rc-ic" aria-hidden="true">${ico(x.kind === 'compare' ? 'swap' : x.kind === 'trend' ? 'trend' : x.kind === 'pred' ? 'pred' : x.kind === 'parlay' ? 'ticket' : x.kind === 'game' ? 'live' : x.kind === 'filters' ? 'grid' : 'lab', 18)}</span>`;
    const head = x => { if (x.kind === 'player') return x.label; const v = R.verb(x); return v ? `${v} ${x.label}` : x.label };   // a player is named as he is; other kinds keep their verb ("Back to", "Resume")
    // what changed since you looked: a line that moved, an injury report entry newer than your visit, a market that expired
    const who = x => ({ name: x.open?.lab?.name || (['player', 'pred', 'props'].includes(x.kind) ? x.label : ''), sport: x.open?.lab?.sport || x.open?.filters?.sport || '' });
    const badges = x => { const w = who(x); if (!w.name) return ''; const out = [], F = window.flFeed, I = window.flInjuries;
      const mv = F ? F.forPlayer(w.name).map(m => ({ m, d: F.moved(m) })).find(o => o.d && (!o.d.at || o.d.at > x.at - 864e5)) : null;
      if (mv) out.push(`<span class="pl rc-badge" title="${esc(`${mv.m.label || 'Line'}: ${mv.d.from} to ${mv.d.to}`)}">${ico('trend', 12)}Line ${esc(String(mv.d.from))} → ${esc(String(mv.d.to))}</span>`);
      if (I && I.PATH?.[w.sport]) { if (!I.ready(w.sport)) I.load(w.sport); const st = I.status(w.sport, w.name);
        if (st && st.date && st.date > x.at) out.push(`<span class="pl rc-badge rc-inj">${ico('help', 12)}Injury: ${esc(st.status || I.LEVEL_NAME?.[st.lv] || 'update')}</span>`) }
      return out.length ? `<span class="rc-badges">${out.join('')}</span>` : '' };
    /* whether the matchup you were researching is still current, in plain words (brief 9.7): the line still open, or what
       happened to it (the game started or ended, the line was pulled, the game was postponed, the player ruled out). A
       provider that has not answered yet says nothing: that is not news about the game. */
    const GONE = { closed: 'This line is no longer offered', suspended: 'This line is no longer offered', voided: 'This line is no longer offered', postponed: 'That game was postponed',
      player_out: 'Ruled out of that game', missing_matchup: 'Game details are not confirmed yet' };
    const standingOf = x => { const lb = x.open?.lab, M = window.flMarkets, w = who(x); if (!lb?.stat || !M?.standing || !w.name) return null;
      try { const st = M.standing({ sport: lb.sport || w.sport, name: w.name, k: lb.stat }); if (st.status === 'awaiting_verification' || st.status === 'provider_unavailable') return null;
        if (st.open) { const t = st.market?.start ? new Date(+new Date(st.market.start)) : null; return { open: true, t: `Line still open${t && isFinite(t) ? ` · starts ${sameLocalDay(t) ? hm(t) : `${t.toLocaleDateString([], { weekday: 'short' })} ${hm(t)}`}` : ''}` } }
        if (st.status === 'started' || st.status === 'expired') { const t = st.market?.start ? +new Date(st.market.start) : 0; return { open: false, t: !t ? 'That game has started' : Date.now() - t < 3.5 * 36e5 ? 'That game is under way' : 'That game has ended' } }
        if (!st.market) return x.at < dayStart(Date.now()) ? { open: false, t: 'That game has ended' } : null;
        return GONE[st.status] ? { open: false, t: GONE[st.status] } : null } catch (e) { return null } };
    // a player with a line today: the last ten against it as a spark with "6/10" (prototype "Continue researching")
    const today = x => { const w = who(x); if (!w.name) return ''; const m = pickFor(w.sport || x.open?.lab?.sport, w.name, x.open?.lab?.stat || ''); return m ? `<span class="hm-sl-oc rc-oc" aria-hidden="true"${mgOf(m)}>${sparkOf(m)}${markOf(m)}</span>` : '' };
    const tile = x => { const k = esc(x.key), st = standingOf(x), pl = x.kind === 'player' || !!x.open?.lab?.name;
      const meta = `${pl ? '' : `${esc(KIND[x.kind] || '')} · `}${x.pinned ? 'Pinned · ' : ''}<time datetime="${new Date(x.at).toISOString()}">Viewed ${esc(ago(x.at))}</time>`;
      const cur = st && !st.open && pl ? `<button type="button" class="lk rc-cur" data-hubrc="cur|${k}">Today’s research<span class="sr-only"> for ${esc(who(x).name || x.label)}</span></button>` : '';
      return `<li class="rc${x.pinned ? ' pinned' : ''}${st ? (st.open ? ' is-open' : ' is-gone') : ''}"><button type="button" class="rc-open" data-hubrc="open|${k}">${faces(x)}<span class="rw-t"><b>${esc(head(x))}</b>${x.sub ? `<small class="rc-sub">${esc(x.sub)}</small>` : ''}<small class="rc-meta">${meta}${st ? ` · <span class="rc-st">${esc(st.t)}</span>` : ''}</small>${badges(x)}</span>${live(x)}</button>${today(x)}
        <span class="rc-acts">${cur}<button type="button" class="ib" data-hubrc="pin|${k}" aria-pressed="${!!x.pinned}" aria-label="${x.pinned ? 'Unpin' : 'Pin'} ${esc(x.label)}" title="${x.pinned ? 'Unpin' : 'Pin to the top'}">${ico('star', 16)}</button>${window.flBoards ? `<button type="button" class="ib" data-hubrc="board|${k}" aria-label="Save ${esc(x.label)} to a board" title="Save to a board">${ico('save', 16)}</button>` : ''}<button type="button" class="ib" data-hubrc="drop|${k}" aria-label="Remove ${esc(x.label)} from history" title="Remove from history">${ico('x', 16)}</button></span></li>` };
    return `<section class="card hm-box hm-back" aria-labelledby="hmBackH"><div class="sec-h"><h2 id="hmBackH" tabindex="-1">Continue researching</h2><button type="button" class="lk" data-shell="lab">The Lab</button></div>
      <ul class="rc-list">${shown.map(tile).join('')}</ul>
      <div class="hm-back-f">${items.length > 5 ? `<button type="button" class="hm-more-b" data-hubrc="more|">${BACK.all ? 'Show fewer' : `Show ${Math.min(16, items.length) - 5} more`}</button>` : ''}
        ${BACK.confirm ? (n => `<span class="rc-ask" role="group" aria-label="Remove from history"><span class="lb">${n.pin ? `Remove ${n.rest} unpinned item${n.rest === 1 ? '' : 's'}, or all ${n.all} including ${n.pin} pinned?` : `Remove all ${n.all} item${n.all === 1 ? '' : 's'}?`}</span>${n.pin && n.rest ? '<button type="button" class="bt ghost sm" data-hubrc="clear|yes">Keep pinned</button>' : ''}<button type="button" class="bt danger sm" data-hubrc="clear|all">Remove all</button><button type="button" class="bt ghost sm" data-hubrc="clear|no">Cancel</button></span>`)({ all: items.length, pin: items.filter(x => x.pinned).length, rest: items.filter(x => !x.pinned).length })
          : `<button type="button" class="lk" data-hubrc="clear|ask">Clear history</button>`}</div></section>`;
  }
  /* Today in 60 seconds: a short briefing, read from the games on Home. Four lines show: the biggest game, the best
     prediction on the market, an injury that matters and the best game on now. A transfer and where to watch sit under
     "Two more updates". Each line is a short label, one fact, and in small type why it was chosen. Each opens what it
     names. A game whose score you have hidden is never described by it. */
  const INJ = { key: '', rows: null, at: 0, loading: false };
  function loadInjuries(g) {
    if (!g || !['basketball', 'football', 'hockey', 'baseball'].includes(g.sport) || g.lg === 'cbb' || INJ.loading) return;
    if (INJ.key === g.key && Date.now() - INJ.at < 10 * 60000) return;
    INJ.loading = true; INJ.key = g.key;
    j(`${ESPN}${g.path}/summary?event=${encodeURIComponent(g.id)}`).then(d => {
      INJ.rows = (d.injuries || []).flatMap(t => (t.injuries || []).map(i => ({ who: i.athlete?.displayName || '', team: t.team?.displayName || t.team?.shortDisplayName || '', tid: String(t.team?.id || ''),
        status: i.status || i.type?.description || '', what: i.details?.type || i.details?.detail || '', pos: i.athlete?.position?.abbreviation || '' })).filter(x => x.who && /^(out|doubtful)$/i.test(x.status)));
    }).catch(() => { INJ.rows = [] }).finally(() => { INJ.loading = false; INJ.at = Date.now(); if (root.classList.contains('hub-on')) paint() });
  }
  // a network's clean name (broadcast.js knows them all); the few short forms the feeds use, if it hasn't loaded
  const TVN = { 'USA Net': 'USA Network', 'NFL Net': 'NFL Network', 'ESPN Dep': 'ESPN Deportes', NBATV: 'NBA TV', CBSSN: 'CBS Sports Network', Tele: 'Telemundo' };
  const tvName = n => window.flTV?.name ? window.flTV.name(n) : TVN[n] || n;
  // why a game was chosen, in one short clause: its biggest reason
  function because(g) {
    const top = rate(g).why.find(x => x.n > 0 && x.k !== 'soon'); if (!top) return '';
    const sp = (SPORTS.find(x => x[0] === g.sport) || [, g.sport])[1].toLowerCase(), t = [g.a, g.b].find(x => level(g, x));
    return { fav: `${t?.name || 'A favorite team'} is one of your favorites`, team: `you follow ${t?.name || 'a team in it'}`, watch: 'it is on your watchlist', league: `you follow ${lgLabel(g)}`,
      sport: `you follow ${sp}`, tv: 'it is on national TV', top: `${lgLabel(g)} is a top league`, rank: 'ranked teams meet', stage: g.stage && g.stage !== 'Playoffs' ? 'it is a knockout round' : 'it is a playoff game',
      close: 'the market has it close', edge: 'it has a strong prediction edge' }[top.k] || '';
  }
  // the Next block under "Day over": tomorrow's biggest game, its best prediction, and the way there
  const dayName = d => d.toLocaleDateString([], { weekday: 'short' });
  function nextBlock(item) {
    loadNext();
    const head = `<h3 class="hm-nx-h" id="hmNxH">What’s next</h3>`;
    if (NX.loading || NX.list == null) return `<div class="hm-nx" aria-labelledby="hmNxH">${head}${slow(NX.t0) ? slowState(2, 'Tomorrow’s games are taking longer than expected', 'next') : loadingRows(2, 'Reading tomorrow’s games…')}</div>`;
    if (NX.failed) return `<div class="hm-nx" aria-labelledby="hmNxH">${head}${state('clock', 'Tomorrow’s games didn’t load', 'The scoreboards didn’t answer. Nothing is wrong with your account.', retry('next'))}</div>`;
    const late = new Date().getHours() < 5, back = late ? `<button type="button" class="bt ghost sm" data-hubday="-1">See last night’s results</button>` : '';
    if (!NX.list.length) return `<div class="hm-nx" aria-labelledby="hmNxH">${head}<p class="hm-nx-p">No games scheduled in the next 7 days.</p>${back ? `<div class="hm-nx-acts">${back}</div>` : ''}</div>`;
    const g = featured(NX.list, 'top'), b = because(g);
    if (NX.off > 1) return `<div class="hm-nx" aria-labelledby="hmNxH">${head}<p class="hm-nx-p">Nothing is scheduled tomorrow either. Next game: ${esc(dayName(NX.day))} ${esc(hm(g.date))}, ${esc(`${g.a.name}–${g.b.name}`)}.</p>
      <div class="hm-nx-acts">${NX.off <= 3 ? `<button type="button" class="bt sm" data-hubday="${NX.off}">See ${esc(NX.day.toLocaleDateString([], { weekday: 'long' }))}</button>` : ''}${back}</div></div>`;
    const rows = [{ i: 'star', g, k: 'Biggest game tomorrow', t: ['Tomorrow', lgLabel(g), `${g.a.name}–${g.b.name}`, hm(g.date)].map(esc).join(' · '), why: b ? `Chosen because ${b}` : 'The highest-ranked game on the board' }];
    // the best prediction among tomorrow's open lines, from the same feed and ranking as today's; no line, no row
    const FD = window.flFeed, tl = (HEAT.picks || []).filter(p => p.start && sameDay(new Date(p.start), NX.day)), top = FD && tl.length ? FD.ranked(tl)[0] : null, ted = top ? FD.edge(top) : 0;
    if (top && ted > 0) rows.push({ i: 'pred', lab: FD.labArgs(top), k: 'Best prediction tomorrow', t: [top.name, top.text].map(esc).join(' · '), why: `${top.sedge != null ? 'Supported edge' : 'Edge'} +${ted}: Floodlight ${Math.round(top.ours * 100)}%, market ${Math.round(top.market * 100)}%` });
    return `<div class="hm-nx" aria-labelledby="hmNxH">${head}<ul class="hm-bl hm-brief-l">${rows.map(item).join('')}</ul>
      <div class="hm-nx-acts"><button type="button" class="bt sm" data-hubday="1">See tomorrow</button>${back}</div></div>`;
  }
  function brief(list, ftr) {
    if (isOff('brief')) return '';
    // the personal briefing on top: your teams, your players, injuries and results that are yours (daily.js)
    const follows = favList().length || MY.watch.length || (store.get('fl.follows', []) || []).length || (store.get('fl.pdFollow', []) || []).length;
    const greet = isToday() && follows && window.flDaily?.greeting ? window.flDaily.greeting(list) : '';
    if (!list.length) return greet ? `<section class="card hm-brief" aria-labelledby="hmGreetH">${greet}</section>` : '';
    const hid = g => g.state !== 'pre' && window.flMC?.spoil?.(g.key), core = [], extra = [];
    const nm = g => `${g.a.name}–${g.b.name}`, gap = g => Math.abs((+g.a.score || 0) - (+g.b.score || 0));
    const live = list.filter(g => g.state === 'in'), pre = list.filter(g => g.state === 'pre'), post = list.filter(g => g.state === 'post');
    const dot = xs => xs.filter(Boolean).map(esc).join(' · ');
    const over = !live.length && !pre.length && H.day <= new Date();
    // while games are still to come the page itself is the briefing: the plays, the games. Only what is yours is said here
    if (!over) return greet ? `<section class="card hm-brief" aria-labelledby="hmGreetH">${greet}</section>` : '';
    if (over) core.push({ i: 'clock', k: 'Day over', t: `Everything ${isToday() ? 'today' : 'on this day'} has finished · ${post.length} final${post.length === 1 ? '' : 's'}` });
    // 1 the biggest game still to be decided
    const big = featured(list, 'top');
    if (big && big.state !== 'post') { const b = because(big);
      core.push({ i: 'star', g: big, k: 'Biggest game', t: dot([nm(big), big.state === 'in' ? 'On now' : hm(big.date), big.tvNat && tvName(big.tvNat)]), why: b ? `Chosen because ${b}` : 'The highest-ranked game on the board' }) }
    // 2 the best prediction on today's open lines
    const FD = window.flFeed, top = HEAT.picks && FD ? topPlays()[0] || null : null, ted = top ? FD.edge(top) : 0;
    if (top && ted > 0) core.push({ i: 'pred', lab: FD.labArgs(top), k: 'Best prediction', t: dot([top.name, top.text]), why: `${top.sedge != null ? 'Supported edge' : 'Edge'} +${ted}: Floodlight ${Math.round(top.ours * 100)}%, market ${Math.round(top.market * 100)}%` });
    // 3 an injury in the biggest game: a player ruled out (or doubtful), first one with a line posted today
    const ig = [big, ...pre].find(g => g && g.state === 'pre' && ['basketball', 'football', 'hockey', 'baseball'].includes(g.sport) && g.lg !== 'cbb');
    if (ig) { loadInjuries(ig);
      if (INJ.key === ig.key && INJ.rows?.length) { const lined = new Set((HEAT.picks || []).map(p => flat(p.name))), x = INJ.rows.find(r => lined.has(flat(r.who))) || INJ.rows[0];
        core.push({ i: 'help', g: ig, k: `Injury · ${x.status}`, t: dot([`${x.who}${x.pos ? ` (${x.pos})` : ''}`, x.team, x.what && x.what.toLowerCase()]), why: `ESPN injury report for ${nm(ig)}${lined.has(flat(x.who)) ? ' · has a player line today' : ''}` }) } }
    // 4 the best game on now: the closest score among the live games (hidden scores are left out)
    if (live.length) {
      const close = live.filter(g => !hid(g) && g.a.score !== '' && g.sport !== 'tennis').sort((x, y) => gap(x) - gap(y) || pts(y) - pts(x))[0];
      const g = close || [...live].sort((x, y) => pts(y) - pts(x))[0];
      if (g !== big || close) core.push({ i: 'live', g, k: close ? 'Best game on now' : 'On now', t: close ? dot([nm(close), gap(close) ? `${gap(close)} in it` : 'Level', close.clock]) : dot([nm(g)]),
        why: close ? `Closest score of ${live.length} live game${live.length === 1 ? '' : 's'}` : `Biggest of ${live.length} live game${live.length === 1 ? '' : 's'} · scores hidden` });
    }
    // more: a transfer (one involving a team you follow, else the latest trade, else the latest signing), and where to watch
    const F = favList(), yours = t => [t.from, t.to, t.lead].some(x => x && F.some(f => (f.name || '').toLowerCase() === String(x.name || '').toLowerCase()));
    const mv = (WIRE.rows || []).find(yours) || (WIRE.rows || []).find(t => t.type === 'trade' || t.type === 'transfer') || (WIRE.rows || [])[0];
    if (mv && Date.now() - mv.when < 4 * 864e5) extra.push({ i: 'transfers', shell: 'transfers', k: mv.label || 'Transfer', t: dot([mv.player?.name || mv.lead?.name, mv.says?.line ? mv.says.line.replace(/\.$/, '') : mv.to?.name ? `to ${mv.to.short || mv.to.name}` : mv.from?.name ? `from ${mv.from.short || mv.from.name}` : '']),
      why: yours(mv) ? 'Involves a team you follow' : `The latest ${mv.type === 'trade' || mv.type === 'transfer' ? mv.type : 'move'} in ${mv.league || 'your leagues'}` });
    const tv = pre.filter(g => g.tvNat).sort((x, y) => pts(y) - pts(x) || x.date - y.date).slice(0, 2).sort((x, y) => x.date - y.date);
    if (tv.length) { const n = pre.filter(g => g.tvNat).length; extra.push({ i: 'tv', up: 'tv', k: 'On TV', t: tv.map(g => dot([nm(g), `${tvName(g.tvNat)} ${hm(g.date)}`])).join('; '), why: `${n} game${n === 1 ? '' : 's'} on national TV still to start` }) }
    // four show; anything the core four left empty is filled from the extras, and the rest wait behind one button
    const shown = core.slice(0, 4), more = [...core.slice(4), ...extra]; while (shown.length < 4 && more.length) shown.push(more.shift());
    if (!shown.length) return greet ? `<section class="card hm-brief" aria-labelledby="hmGreetH">${greet}</section>` : '';
    const head = isToday() ? (isNight() ? 'Tonight' : 'Today') : H.day.toLocaleDateString([], { weekday: 'long' });
    const attr = x => x.g ? hubAttr(x.g) : x.lab ? `data-hublab="${esc(JSON.stringify(x.lab))}"` : x.shell ? `data-shell="${x.shell}"` : x.up ? `data-hubup="${x.up}" data-hubjump="1"` : '';
    const item = x => { const a = attr(x), tag = a ? 'button' : 'p';
      return `<li><${tag}${a ? ' type="button"' : ''} class="hm-bi" ${a}>${ico(x.i, 18)}<span class="hm-bt"><small class="hm-bk">${esc(x.k)}</small><span class="hm-bm">${x.t}</span>${x.why ? `<small class="lb">${esc(x.why)}</small>` : ''}</span></${tag}></li>` };
    const WORD = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
    return `<section class="card hm-brief" aria-labelledby="${greet ? 'hmGreetH' : 'hmBriefH'}">${greet}${greet ? `<h3 class="hm-brief-h" id="hmBriefH">${head} in 60 seconds</h3>` : `<h2 id="hmBriefH">${head} in 60 seconds</h2>`}
      <ul class="hm-bl hm-brief-l">${shown.map(item).join('')}</ul>
      ${over ? (isToday() ? nextBlock(item) : `<div class="hm-nx-acts"><button type="button" class="bt sm" data-hubday="0">Back to today</button></div>`) : ''}
      ${more.length ? `<details class="hm-more"${H.moreOpen ? ' open' : ''}><summary>${WORD[more.length] || more.length} more update${more.length === 1 ? '' : 's'}</summary><ul class="hm-bl hm-brief-l">${more.map(item).join('')}</ul></details>` : ''}</section>`;
  }
  const LV = [['fav', 'Favorite', 'First on Home'], ['follow', 'Follow', 'On Home, with alerts'], ['quiet', 'Quiet', 'On Home, no alerts']];
  const lvSeg = f => `<div class="seg obd-lv" role="radiogroup" aria-label="How closely to follow ${esc(f.name)}">${LV.map(([k, l, d]) => { const on = (f.level || 'follow') === k;
    return `<button type="button" role="radio" aria-checked="${on}" class="${on ? 'on' : ''}" tabindex="${on ? 0 : -1}" data-hublv="${esc(f.id)}|${k}" title="${esc(d)}">${l}</button>` }).join('')}</div>`;
  function editor(list) {
    const F = favList(), pool = [], seenT = new Set();
    for (const g of [...list].sort((a, b) => likes(b) - likes(a) || b.weight - a.weight)) { if (g.sport === 'tennis' || (MY.sports.length && !likes(g))) continue; for (const t of [g.a, g.b]) { const k = g.sport + t.id; if (!t.id || !t.name || seenT.has(k)) continue; seenT.add(k); pool.push({ g, t }) } }
    const on = (g, t) => F.some(f => f.id === favId(g, t) || (f.tid && String(f.tid) === t.id && f.sport === g.sport) || (f.name || '').toLowerCase() === (t.full || t.name).toLowerCase());
    return `<section class="card hm-mine hm-edit" aria-label="Edit your Home"><div class="sec-h"><h2 tabindex="-1" id="hmEditH">Edit your Home</h2><button type="button" class="bt sm" data-hubmy="done">Done</button></div>
      <div class="hm-ed"><h3 id="hmEdS">Favorite sports</h3><p class="lb">These come first in the featured game and the rows below.</p>
        <div class="cx-row" role="group" aria-labelledby="hmEdS">${SPORTS.filter(x => !['all', 'boxing', 'ufc'].includes(x[0])).map(([k, l]) => `<button type="button" class="cx" aria-pressed="${MY.sports.includes(k)}" data-hubsport="${k}">${esc(l)}</button>`).join('')}</div></div>
      <div class="hm-ed"><h3 id="hmEdT">Teams you follow</h3>
        ${F.length ? `<p class="lb"><b>Favorite</b> teams come first on Home. <b>Follow</b> puts a team on Home and in alerts. <b>Quiet</b> keeps it on Home with no alerts.</p>
          <ul class="obd-fl" aria-labelledby="hmEdT">${F.map(f => `<li><span class="obd-fn">${f.logo ? `<img src="${esc(f.logo)}" alt="" width="20" height="20" loading="lazy">` : ''}<b>${esc(f.name)}</b></span>${lvSeg(f)}<button type="button" class="ib" data-hubunfav="${esc(f.id)}" aria-label="Stop following ${esc(f.name)}">${ico('x', 16)}</button></li>`).join('')}</ul>` : '<p class="lb">None yet.</p>'}
        <p class="lb">${pool.length ? `Playing ${isToday() ? 'today' : 'this day'}${MY.sports.length ? ' in your sports' : ''}. Press a team to follow it. Any team’s own page has a follow star too.` : `No teams from ${MY.sports.length ? 'your sports' : 'the board'} play ${isToday() ? 'today' : 'this day'}. Follow a team from its own page, or pick another day above.`}</p>
        ${pool.length ? `<div class="cx-row hm-pool">${pool.slice(0, 36).map(({ g, t }, i) => `<button type="button" class="cx sm" aria-pressed="${on(g, t)}" data-hubfav="${i}">${t.logo ? `<img class="hm-plimg" src="${esc(t.logo)}" alt="" loading="lazy">` : ''}${esc(t.full || t.name)}</button>`).join('')}</div>` : ''}</div>
      <div class="hm-ed"><h3 id="hmEdO">What Home shows, top to bottom</h3><p class="lb">Move a section up or down, or switch it off.</p>
        <ol class="hm-order" aria-labelledby="hmEdO">${order().map((k, i, o) => { const m = MODS.find(x => x.k === k); return `<li class="hm-ord"><span class="hm-ord-n num" aria-hidden="true">${i + 1}</span>
          <div class="hm-ord-t"><b>${esc(m.l)}</b>${m.sw.map(([s, l]) => `<label class="hm-sw"><input class="sw" type="checkbox" role="switch" data-hubsec="${s}" aria-label="${esc(m.sw.length > 1 ? l : `${m.l}: ${l}`)}" ${isOff(s) ? '' : 'checked'}> ${esc(l)}</label>`).join('')}${k === 'mine' ? '<small class="lb">Shown once you follow a sport or team</small>' : ''}</div>
          <div class="hm-mv"><button type="button" class="ib" data-hubmove="${k}|-1" aria-label="Move ${esc(m.l)} up"${i ? '' : ' disabled'}>${ico('up', 18)}</button><button type="button" class="ib" data-hubmove="${k}|1" aria-label="Move ${esc(m.l)} down"${i < o.length - 1 ? '' : ' disabled'}>${ico('down', 18)}</button></div></li>` }).join('')}</ol>
        ${customOrder() ? '<button type="button" class="lk" data-hubmy="reset">Put the sections back in the usual order</button>' : ''}</div>
      ${MY.watch.length ? `<div class="hm-ed"><h3>Watchlist</h3><div class="cx-row">${MY.watch.map(w => `<button type="button" class="cx sm" aria-pressed="true" data-hubunwatch="${esc(w.key)}" aria-label="Stop watching ${esc(w.a)} vs ${esc(w.b)}">${esc(w.a)} vs ${esc(w.b)}${ico('x', 14)}</button>`).join('')}</div><p class="lb">Add a game with the Watch button in its match centre.</p></div>` : '<p class="lb">To watch a single game, open it and press Watch. It then sits in Your games with live updates.</p>'}</section>`;
  }
  /* The slate in one quiet line under the date (Erez, Dec 11): each figure with the words that say what it counts, each a
     way into that list (Live, the daily dashboard or Predictions, already filtered). A figure that is zero is left out,
     except the count of games. No "best prediction" figure: an edge needs its unit and its market, and the featured
     play below carries both. The personal counts come from daily.js, the same numbers the briefing says. */
  function slateSum(list) {
    if (!isToday() || noLive() || !list.length) return '';
    const live = list.filter(g => g.state === 'in').length, soon = list.filter(g => g.state === 'pre').length, done = list.filter(g => g.state === 'post').length;
    // "On national TV": games still to start on a national network in the US listing (the same count Today in 60 seconds
    // gives). Local channels and team apps are left out, so it is the games most people can turn on, not every listing.
    const watchable = list.filter(g => g.state === 'pre' && g.tvNat).length;
    const day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const fol = (store.get('fl.pdFollow', []) || []).filter(f => f && f.start && f.start >= +day0 && f.start < +day0 + 864e5).length;
    const mineN = list.filter(g => isMine(g) || watching(g.key)).length, D = window.flDaily?.counts?.(list) || {};
    const it = (k, n, l, cls = '', say = '') => `<button type="button" class="hm-sum-i${cls}" data-hubcmd="${k}" title="${esc(say)}"><b class="num">${n}</b> <span>${l}</span></button>`;
    return `<nav class="hm-sum" aria-label="${isNight() ? 'Tonight' : 'Today'} at a glance">${[
      it('all', list.length, `game${list.length === 1 ? '' : 's'}`, '', 'Every game today. Opens Live'),
      live ? it('live', live, 'live', ' is-live', 'Games in play now. Opens Live, filtered to them') : '',
      soon && soon < list.length ? it('games', soon, 'upcoming', '', 'Games that have not started. Opens Live, filtered to them') : '',
      !soon && !live && done ? it('games', done, 'finished', '', 'Every game today is over. Opens today’s results') : '',
      watchable ? it('watch', watchable, 'on national TV', '', 'Games on national TV that have not started yet. Opens Live, filtered to them') : '',
      mineN ? it('mine', mineN, 'with your teams', '', 'Games today with teams you follow or games you watch. Opens Live, filtered to My teams') : '',
      D.inj ? it('inj', D.inj, `injury update${D.inj === 1 ? '' : 's'}`, '', 'Injury report changes today for your teams, your players and players with a line. Opens the list') : '',
      D.players ? it('players', D.players, `followed player${D.players === 1 ? '' : 's'} with a line`, '', 'Players you follow with an open line today. Opens the list') : '',
      D.moves ? it('moves', D.moves, `line move${D.moves === 1 ? '' : 's'}`, '', 'Open lines that moved today. Opens the list, biggest move first') : '',
      fol ? it('follow', fol, `followed pick${fol === 1 ? '' : 's'}`, '', 'Picks you follow with a game today. Opens Predictions') : ''].join('')}</nav>`;
  }
  const isNight = () => new Date().getHours() >= 17;
  function days() {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    // v4: the shared seven-day strip (rd-base.css .fl-cal), real dates, wired to Home's own day switching
    return `<div class="fl-cal hm-days" role="group" aria-label="Choose a day">${[-3, -2, -1, 0, 1, 2, 3].map(o => { const d = new Date(t); d.setDate(t.getDate() + o); const on = +d === +H.day;
      return `<button type="button" class="hm-day${on ? ' on' : ''}${o ? '' : ' is-today'}" data-hubday="${o}" aria-pressed="${on}" aria-label="${o ? d.toLocaleDateString([], { weekday: 'short' }) : 'Today'} ${d.getDate()}: ${d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}${o === -1 ? ', yesterday' : o === 1 ? ', tomorrow' : ''}"><span>${o ? d.toLocaleDateString([], { weekday: 'short' }) : 'Today'}</span> <strong class="num">${d.getDate()}</strong></button>` }).join('')}</div>`;
  }

  /* Home draws many times while it loads (the kept board, each scoreboard, the lines, the record) and every 30 seconds
     after. Each draw used to replace the whole page, so the browser styled and laid out all of it again, charts
     included. Now a draw replaces only the pieces whose markup changed: a piece that reads the same stays as it is,
     with its focus, its scroll position and its finished count-ups. */
  const SRC = new WeakMap(), HEAD = new WeakMap();   // each piece's markup, and its own tag with attributes, as it was drawn
  const mark = n => n.outerHTML.replace(/\b(kb|flm)\d+/g, '$1');   // flKit numbers each chart's gradient (kb1, kb2…) and flChart each mini graph (flm1…): the same chart drawn again is still the same chart
  const headOf = n => n.cloneNode(false).outerHTML, key = n => n.tagName + '#' + n.id + '.' + (n.classList[0] || '');
  const plainKids = n => [...n.childNodes].every(c => c.nodeType === 1 || (c.nodeType === 3 && !c.data.trim()) || c.nodeType === 8);
  // a new piece's inner pieces are noted as drawn too, before other scripts add their own classes to them (the scroll
  // fades on a row, for one), so the next draw can still tell that Home itself has not changed them
  const note = (n, depth) => { if (depth > 0) for (const c of n.children) { SRC.set(c, mark(c)); HEAD.set(c, headOf(c)); note(c, depth - 1) } };
  function sync(old, nx, depth) {
    // a piece that came in inside a larger new piece has no note of its own yet: until it gets one it is read as it
    // stands (if something else has changed it since, it simply counts as different and is drawn again)
    const olds = [...old.children], used = new Set(), was = olds.map(o => SRC.get(o) ?? mark(o)), top = olds.map(o => HEAD.get(o) ?? headOf(o));
    const out = [...nx.children].map(n => {
      const src = mark(n);
      let j = olds.findIndex((o, k) => !used.has(k) && was[k] === src);
      if (j >= 0) { used.add(j); SRC.set(olds[j], src); HEAD.has(olds[j]) || HEAD.set(olds[j], top[j]); return olds[j] }
      if (depth > 0 && n.children.length && plainKids(n)) {
        const head = headOf(n), k = key(n);
        j = olds.findIndex((o, i) => !used.has(i) && top[i] === head && key(o) === k && plainKids(o));
        if (j >= 0) { used.add(j); sync(olds[j], n, depth - 1); SRC.set(olds[j], src); HEAD.set(olds[j], head); return olds[j] }
      }
      SRC.set(n, src); HEAD.set(n, headOf(n)); note(n, depth); return n;
    });
    // what is no longer there goes first, so a piece that stays is never lifted out and put back (the browser would
    // style and lay out everything inside it again, as if it were new)
    for (const c of [...old.childNodes]) if (c.nodeType !== 1) c.remove();
    olds.forEach((o, i) => { if (!used.has(i)) o.remove() });
    out.forEach((n, i) => { if (old.children[i] !== n) old.insertBefore(n, old.children[i] || null) });
  }
  function draw(html) { const t = document.createElement('template'); t.innerHTML = html; sync(sec, t.content, 7) }   // #hub > grid > column > module > section > block > card: deep enough to keep a card that did not change
  function paint() {
    RATE = new WeakMap(); if (!P0) { P0 = Date.now(); wakeSlow() }
    const list = H.games, live = list.filter(g => g.state === 'in'), today = isToday(), ready = H.at && H.shown === ymd(H.day);
    const ftr = ready ? stickyFeature(list) : null;
    // Today's games: up to eight, live ones first, from the tab the member picked. Never the featured game twice.
    const rest = list.filter(g => isOff('ftr') || g !== ftr), has = favList().length || MY.sports.length || MY.watch.length || favLeagues().length;
    const tab = UP_KEYS.includes(MY.up) ? MY.up : has ? 'you' : 'major';
    const pick = (fn, byTime) => { const xs = rest.filter(fn), lv = xs.filter(g => g.state === 'in').sort((a, b) => pts(b) - pts(a)),
      nx = xs.filter(g => g.state === 'pre').sort(byTime ? (a, b) => a.date - b.date || pts(b) - pts(a) : (a, b) => pts(b) - pts(a) || a.date - b.date), dn = xs.filter(g => g.state === 'post').sort((a, b) => pts(b) - pts(a));
      return { lv, nx, dn, four: [...lv, ...nx].slice(0, 12).concat(lv.length + nx.length ? [] : dn.slice(0, 12)) } };
    let row = pick(tab === 'you' ? forYou : tab === 'major' ? major : tab === 'tv' ? g => !!g.tvNat : () => true, tab === 'tv' || tab === 'all'), fell = '';
    if (tab === 'you' && !row.four.length) { row = pick(major); fell = has ? 'Nothing from your teams, leagues or sports is left today, so these are the major games.' : 'Follow a team, league or sport to fill this tab. Until then, these are the major games.' }
    const four = row.four, rowTitle = !today ? 'Games' : row.lv.length || row.nx.length ? 'Today’s games' : four.length ? 'Today’s results' : 'Today’s games';
    const title = today ? 'Today' : H.day.toLocaleDateString([], { weekday: 'long' });
    // a redraw every 30 seconds must not take the keyboard's place away
    const act = sec.contains(document.activeElement) ? document.activeElement : null, keepAsk = act?.id === 'hmAsk' ? act.value : null;
    const keep = act && !keepAsk ? ['data-hubday', 'data-hub', 'data-hublab', 'data-hubgo', 'data-hubmy', 'data-hubsport', 'data-hubsec', 'data-hubmove', 'data-hubfav', 'data-hubunfav', 'data-hublv', 'data-shell', 'data-hubup', 'data-hubfm', 'data-hubrc', 'data-hubpin', 'data-hubcmd', 'data-hmsave', 'data-hmunwatch', 'data-hmmore'].map(a => act.hasAttribute(a) ? `[${a}="${CSS.escape(act.getAttribute(a))}"]${act.dataset.hubtab ? `[data-hubtab="${act.dataset.hubtab}"]` : ''}` : '').find(Boolean) : null;
    // each section is drawn on its own, then laid out in the member's order
    const part = {
      plays: () => plays(),
      brief: () => ready ? brief(list, ftr) : '',
      mine: () => mine(list),
      back: () => back(list),
      top: () => isOff('ftr') ? '' : `${!noLive() && ready && list.length ? `<div class="hm-fmode"><span class="lb" id="hmFmL">Feature</span><div class="cx-row scroll" role="radiogroup" aria-labelledby="hmFmL">${FMODES.map(([k, l]) => `<button type="button" class="cx sm" role="radio" aria-checked="${MY.fmode === k}" tabindex="${MY.fmode === k ? 0 : -1}" data-hubfm="${k}">${l}</button>`).join('')}</div></div>` : ''}
      <div class="g2 hm-top solo">
        ${noLive() ? `<div class="card feature emp hm-empty">${ico('members', 30)}<b>Live scores are switched off for you</b><p>Ask your admin for access to see games, scores and lineups here.</p></div>`
          : !ready ? (slow(H.t0) ? `<div class="card feature emp hm-empty hm-slow-ftr" role="status">${ico('live', 30)}<b>Scores are taking longer than expected</b><p>The scoreboards have not answered yet. Home keeps trying on its own.</p><button type="button" class="bt ghost sm" data-hubretry="games">Try again</button></div>` : '<div class="skl hm-ftr-skl" role="status" aria-label="Loading the featured game"></div>') : ftr ? featureHTML(ftr, list)
          : list.length && MY.fmode !== 'top' ? `<div class="card feature emp hm-empty">${ico(MY.fmode === 'mine' ? 'star' : MY.fmode === 'edge' ? 'pred' : MY.fmode === 'tv' ? 'tv' : 'clock', 30)}<b>${MY.fmode === 'mine' ? `None of your teams play ${today ? 'today' : 'on this day'}` : MY.fmode === 'edge' ? 'No game has a strong prediction edge yet' : MY.fmode === 'tv' ? `No game on national TV ${today ? 'today' : 'on this day'}` : 'No game left to start'}</b>
              <p>${MY.fmode === 'mine' ? (favList().length ? 'Pick another day above, or follow more teams.' : 'Follow a team and its games will be featured here.') : MY.fmode === 'edge' ? 'An edge needs a priced player line 10 points or more away from the market. Lines usually go up in the morning.' : 'Try another day, or go back to the most important game.'}</p>
              <div class="hm-inv-acts"><button type="button" class="bt sm" data-hubfm="top">Show the most important game</button>${MY.fmode === 'mine' ? '<button type="button" class="bt ghost sm" data-hubmy="edit">Follow teams</button>' : ''}</div></div>`
          : H.down && !list.length ? `<div class="card feature emp hm-empty">${ico('live', 30)}<b>The scoreboards didn’t load</b><p>This page tries again every 30 seconds.</p><button type="button" class="bt ghost sm" data-hubretry="games">Try now</button></div>`
          : `<div class="card feature emp hm-empty">${ico('live', 30)}<b>No games ${today ? 'today' : 'on this day'}</b><p>Pick another day above, or choose a sport to see its schedule.</p></div>`}
      </div>`,
      live: () => isOff('live') ? '' : `<section class="hm-live" id="hmUp" aria-labelledby="hmUpH"${noLive() || (ready && !list.length) ? ' hidden' : ''}><div class="sec-h"><h2 id="hmUpH" tabindex="-1">${rowTitle}</h2>
        <div class="seg hm-uptabs" role="radiogroup" aria-label="Which games">${[['you', 'For you'], ['major', 'Major'], ['tv', 'On TV'], ['all', 'All']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${tab === k}" class="${tab === k ? 'on' : ''}" tabindex="${tab === k ? 0 : -1}" data-hubup="${k}">${l}</button>`).join('')}</div>
        <button type="button" class="lk" data-shell="live">Live${live.length ? ` (${live.length})` : ''}</button></div>
        ${fell ? `<p class="lb hm-fell">${esc(fell)}</p>` : ''}
        ${!ready ? (slow(H.t0) ? '' : `<div class="hm-gl" aria-hidden="true">${'<div class="hm-gl-sk"><i class="skl"></i><i class="skl"></i><i class="skl"></i></div>'.repeat(4)}</div>`) : four.length ? gamesList(four)
          : `<p class="hm-none"><b>${tab === 'tv' ? `No games on national TV ${today ? 'today' : 'on this day'}` : tab === 'major' ? `No major games ${today ? 'today' : 'on this day'}` : `Nothing else ${today ? 'today' : 'on this day'}`}</b><span>Choose All to see every game.</span></p>`}</section>`,
      lab: () => labCard(),
      low: () => { const f = today && !isOff('fights') ? fightTiles() : ''; return f ? `<div class="g3 hm-fights">${f}</div>` : '' },
      more: () => `${isOff('wire') ? '' : wireCard()}${isOff('standouts') ? '' : standouts(list)}`,
      watch: () => watchCard(),
      slate: () => slateCard(),
      hero: () => ready ? heroCard(list, ftr) : '',
      trends: () => trendsCard(),
      inj: () => injCard(),
      record: () => isOff('record') ? '' : recordCard(),
    };
    // while Home is being edited, the editor sits at the top where it was opened
    const ord = MY.edit ? ['mine', ...order().filter(k => k !== 'mine')] : order();
    // the main column and the rail, each in the member's order; on phones the two fold into one column (rd-home.css)
    // Floodlight Scout (Dec 14): today's games come first as a strip, then Top plays across the page (the editor, when
    // open, takes their place), then the two columns
    const cols = { main: [], rail: [] }; let lead = '';
    for (const k of ord) { const m = MODS.find(x => x.k === k); if (!m) continue; const html = part[k](); if (!html || !html.trim()) continue; const mod = `<div class="hm-mod" data-mod="${k}">${html}</div>`;
      if (k === 'plays' && !MY.edit) { lead = mod; continue } cols[MY.edit && k === 'mine' ? 'main' : m.col].push(mod) }
    const dateLine = H.day.toLocaleDateString([], { month: 'long', day: 'numeric' });
    draw(`
      <header class="pg-head hm-head"><div class="hm-when"><div class="hm-tl"><h1 class="pg-title hm-title" tabindex="-1">${title}</h1><p class="hm-date">${esc(dateLine)}</p></div>${ready ? slateSum(list) : today && !noLive() ? '<div class="hm-sum hm-sum-wait" aria-hidden="true"></div>' : ''}</div><div class="hm-hr">${days()}<button type="button" class="hm-cust" data-hubmy="edit" aria-label="Customize Home: reorder or hide sections" title="Customize Home">${ico('filter', 16)}<span>Customize</span></button></div></header>
      ${staleNote(ready)}
      ${strip(list, ftr, ready)}
      ${lead ? `<div class="hm-lead">${lead}</div>` : ''}
      <div class="hm-grid${cols.rail.length ? '' : ' no-rail'}"><div class="hm-main">${cols.main.join('')}</div>${cols.rail.length ? `<aside class="hm-rail" aria-label="Your research">${cols.rail.join('')}</aside>` : ''}</div>`);
    if (keepAsk != null) { const a = $('hmAsk'); if (a) { a.value = keepAsk; a.focus() } } else if (keep) sec.querySelector(keep)?.focus({ preventScroll: true });
    // centre the chosen day once per strip, in the next frame: measuring here would make the browser lay the whole page out
    // in the middle of every draw (the costliest single step of Home's load on a phone)
    { const dy = sec.querySelector('.hm-days'); if (dy && !dy._mid) { dy._mid = 1; requestAnimationFrame(() => { const on = dy.querySelector('.on'); if (on && dy.isConnected) dy.scrollLeft = on.offsetLeft - dy.offsetLeft - (dy.clientWidth - on.offsetWidth) / 2 }) } }
    if (!sec.dataset.shown) { sec.dataset.shown = 1; sec.classList.add('hub-in'); setTimeout(() => sec.classList.remove('hub-in'), 900) }
    if (ready || today) loadHeat();   // Top plays doesn't wait for the scoreboards (live review of v1.75)
    if (ready && (!isOff('wire') || !isOff('brief'))) loadWire();   // the briefing and featured points read today's lines too
  }

  /* ---------- showing and leaving the hub ---------- */
  let poll = null;
  const liveNow = () => (window.flHub?.games?.() || []).some(g => g.state === 'in');
  let shownAt = 0;
  function show() {
    if (window.flPages?.current?.()) window.flPages.hide();   // Home from Live, the Lab, Predictions or any other page: close it, or both stay hidden
    shownAt = Date.now(); root.classList.add('hub-on'); sec.hidden = false;
    window.S && S.stack?.length && typeof closeSheet === 'function' && closeSheet(true);
    paint(); load(); scrollTo({ top: 0 });
    // every 30 s while a game is in play, else once a minute; data saver: every two minutes. Rests while the tab is hidden.
    poll?.stop(); poll = flSchedule.every('home:poll', () => liveNow() ? 30000 : 60000, () => { if (root.classList.contains('hub-on') && !(window.flSaver?.() && Date.now() - H.at < 12e4)) return load(true) });
    window.flShell?.sync?.();
  }
  function hide() { if (!root.classList.contains('hub-on')) return; root.classList.remove('hub-on'); sec.hidden = true; poll?.stop(); poll = null }
  // for the first-visit setup (onboard.js): favorite sports, and following a team from a game on the board
  const following = (g, t) => favList().some(f => f.id === favId(g, t) || (f.tid && String(f.tid) === t.id && f.sport === g.sport) || (!PRE[g.sport] && (f.name || '').toLowerCase() === (t.full || t.name || '').toLowerCase()));
  function setSports(list) { MY.sports = SPORTS.map(s => s[0]).filter(k => k !== 'all' && list.includes(k)); saveMine(); if (root.classList.contains('hub-on')) paint() }
  // alerts: games of teams you follow (not quiet ones), and games you watch
  const loud = g => watching(g.key) || [g.a, g.b].some(t => { const l = level(g, t); return l && l !== 'quiet' });
  document.addEventListener('fl:record', () => { if (root.classList.contains('hub-on') && !isOff('plays')) paint() });
  window.flHome = { loud, level, edit() { show(); MY.edit = true; paint(); sec.querySelector('#hmEditH')?.focus() }, watch, watching, seen, mine: () => MY, isMine: g => isMine(g), following, follow: (g, t) => { follow(g, t); if (root.classList.contains('hub-on')) paint(); return following(g, t) }, setSports, SPORTS };
  // a team's colour from today's scoreboards (what is loaded, else the copy this device kept today); '' when unknown
  function teamColor(sport, ab) {
    const want = String(ab || '').toUpperCase(), lg = String(sport || '').toLowerCase(); if (!want) return '';
    const v = H.games.length ? H.games : (store.get(HUBKEEP, null)?.games || []);
    for (const g of v) { if (lg && g.lg !== lg && g.sport !== lg) continue; for (const t of [g.a, g.b]) if (t && String(t.ab || '').toUpperCase() === want && t.color) return t.color }
    return '';
  }
  window.flHub = { show, hide, load, on: () => root.classList.contains('hub-on'), games: () => H.games, teamColor, open: g => openGame(g.sport, g.lg, g.id), card, ufc: () => H.ufc, at: () => H.at,
    day: () => H.day, setDay(d) { if (+d === +H.day) return load(); H.day = d; H.games = []; H.at = 0; return load(true) },
    today() { if (!sameLocalDay(H.day)) { const d = new Date(); d.setHours(0, 0, 0, 0); H.day = d; H.games = []; return load(true) } return load() } };

  // a play saved or removed anywhere (the Lab, a board, another tab of Home) shows on Home's Save at once
  document.addEventListener('fl:labstash', ev => { if (ev.detail?.what === 'watch' && root.classList.contains('hub-on')) paint() });

  // Home opens the hub (capture phase, ahead of the older Home behaviour in shell.js)
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('[data-shell="home"]'); if (!t) return;
    ev.stopPropagation(); document.getElementById('flSheet') && (document.getElementById('flSheet').hidden = true); show();
  }, true);
  // anything that navigates to a sport, a section or a profile leaves it
  document.addEventListener('click', ev => {
    if (ev.target.closest?.('#hub') || !ev.isTrusted && Date.now() - shownAt < 400) return;   // ignore the old Home behaviour's synthetic clicks
    if (ev.target.closest?.('button[data-sport],[data-shell]:not([data-shell="home"]):not([data-shell="sports"]),[data-rs],.rail button,#profileBtn,.ticker [data-ev],.ticker button')) hide();
  }, true);

  // inside the hub: filters, games, fight nights
  sec.addEventListener('click', ev => {
    // the matchup strip's arrows: a screenful of games at a time
    const ar = ev.target.closest('[data-hmstrip]');
    if (ar) { const l = ar.parentElement.querySelector('.hm-strip-l'); if (l) l.scrollBy({ left: +ar.dataset.hmstrip * Math.max(200, l.clientWidth * .8), behavior: root.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); return }
    if (ev.target.closest('[data-hmmore]')) { MORE_ALL = !MORE_ALL; paint(); return sec.querySelector('[data-hmmore]')?.focus({ preventScroll: true }) }
    // a star on the watchlist: off the list at once, with a toast that says so and an Undo that puts it back where it was
    const uw = ev.target.closest('[data-hmunwatch]');
    if (uw) { const W = window.flLabActs?.watch; if (!W) return; const key = uw.dataset.hmunwatch, was = W.remove(key);
      if (was) { const text = `Removed from your watchlist: ${was.name}${was.text ? `, ${was.text}` : ''}`;
        const undo = () => { W.restore(was); $('hmWatchH') && sec.querySelector(`[data-hmunwatch="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }) };
        if (window.flToast) window.flToast(text, { key: 'hm-unwatch-' + key, action: { label: 'Undo', run: undo } }); else window.flLabActs.notice?.(text, null) }
      return (sec.querySelector('[data-hmunwatch]') || $('hmWatchH'))?.focus?.({ preventScroll: true }) }
    // Save on the featured play: the watchlist's own toggle, with a note that says where it went and a way back
    const sv = ev.target.closest('[data-hmsave]');
    if (sv) { const W = window.flLabActs?.watch; let it = null; try { it = JSON.parse(sv.dataset.hmitem) } catch (e) { return } if (!W || !it) return;
      const on = W.toggle(it, 'prop'), say = `${it.name}, ${it.text}`;
      // one toast, one close and an Undo (premium brief 17.3): the toggle again puts the watchlist back as it was
      window.flLabActs.notice?.(on ? `Added to your watchlist: ${say}` : `Removed from your watchlist: ${say}`, { label: 'Undo', run: () => { W.toggle(it, 'prop') } });
      return sec.querySelector(`[data-hmsave="${CSS.escape(sv.dataset.hmsave)}"]`)?.focus({ preventScroll: true }) }   // the fl:labstash listener has drawn it again
    const d = ev.target.closest('[data-hubday]');
    if (d) { const t = new Date(); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() + +d.dataset.hubday); if (+t === +H.day) return; H.day = t; H.games = []; paint(); load(true);
      return setTimeout(() => sec.querySelector('.hm-day.on')?.focus(), 0) }
    const rc = ev.target.closest('[data-hubrc]');
    if (rc && window.flRecent) { const i = rc.dataset.hubrc.indexOf('|'), act = rc.dataset.hubrc.slice(0, i), key = rc.dataset.hubrc.slice(i + 1), R = window.flRecent, x = R.list().find(y => y.key === key);
      if (act === 'open' && x) return R.open(x);
      // the matchup researched before is over: the player's research as it stands today (no old line carried over)
      if (act === 'cur' && x) { const lb = x.open?.lab || {}, name = lb.name || x.label; return openLab({ sport: lb.sport, player: name, name, kind: 'player', stat: lb.stat }) }
      if (act === 'pin' && x) { const on = R.pin(key); paint(); tell(on ? `Pinned ${x.label}.` : `Unpinned ${x.label}.`); return sec.querySelector(`[data-hubrc="pin|${CSS.escape(key)}"]`)?.focus() }
      if (act === 'board' && x) return window.flBoards?.offer(x, rc);
      if (act === 'drop' && x) { const all = R.list(), at = all.findIndex(y => y.key === key); R.drop(key); paint(); tell(`Removed ${x.label} from your history.`); const nx = R.list()[Math.min(at, R.list().length - 1)];
        return (nx ? sec.querySelector(`[data-hubrc="drop|${CSS.escape(nx.key)}"]`) : $('hmBackH') || sec.querySelector('.pg-title'))?.focus() }
      if (act === 'clear') { if (key === 'ask') { BACK.confirm = true; paint(); return sec.querySelector('[data-hubrc="clear|yes"]')?.focus() } BACK.confirm = false; if (key === 'yes') { R.clear(); tell('History cleared. Pinned items stay.') } if (key === 'all') { R.clear(true); tell('History removed, pinned items too.') } paint(); return ($('hmBackH') || sec.querySelector('.pg-title'))?.focus() }
      if (act === 'more') { BACK.all = !BACK.all; paint(); return sec.querySelector('[data-hubrc="more|"]')?.focus() }
      return }
    const fm = ev.target.closest('[data-hubfm]');
    if (fm) { MY.fmode = fm.dataset.hubfm; store.set('fl.ftrMode', MY.fmode); H.ftrKey = ''; paint(); tell(`Featured: ${FMODES.find(m => m[0] === MY.fmode)[1]}.`); return sec.querySelector(`[data-hubfm="${MY.fmode}"]`)?.focus() }
    const up = ev.target.closest('[data-hubup]');
    if (up) { MY.up = up.dataset.hubup; store.set('fl.upTab', MY.up); paint(); const sel = sec.querySelector(`.hm-uptabs [data-hubup="${MY.up}"]`);
      if (up.dataset.hubjump) { const h = $('hmUpH'); h?.scrollIntoView({ block: 'start', behavior: root.dataset.motion === 'reduce' ? 'auto' : 'smooth' }); h?.focus({ preventScroll: true }) } else sel?.focus(); return }
    const rt = ev.target.closest('[data-hubretry]');
    if (rt) { const k = rt.dataset.hubretry; if (k === 'record') { REC_T0 = Date.now(); wakeSlow(); window.flHistory?.load(true); return paint() } if (k === 'heat') { window.flSkel?.restart('home:heat'); HEAT.at = 0; HEAT.picks = null; HEAT.failed = false; HEAT.loading = false; loadHeat() } else if (k === 'wire') { WIRE.at = 0; WIRE.rows = null; WIRE.failed = false; WIRE.loading = false; loadWire() } else if (k === 'next') { NX.key = ''; NX.loading = false; loadNext() } else { H.err = 0; H.loading = false; H.t0 = Date.now(); wakeSlow(); window.flFeeds?.wake?.(); load(true) } return paint() }   // a pressed Retry asks even a resting source again (states.js)
    const my = ev.target.closest('[data-hubmy],[data-hubsport],[data-hubfav],[data-hubunfav],[data-hubunwatch],[data-hublv]');
    if (my) { const m = my.dataset;
      if (m.hubmy === 'edit') { MY.edit = true; paint(); return sec.querySelector('#hmEditH')?.focus() }
      if (m.hubmy === 'done') { MY.edit = false; paint(); return sec.querySelector('[data-hubmy="edit"]')?.focus() }
      if (m.hubmy === 'reset') { MY.order = []; saveMine(); paint(); tell('Sections are back in the usual order.'); return sec.querySelector('#hmEdO')?.closest('.hm-ed')?.querySelector('[data-hubmove]:not([disabled])')?.focus() }
      if (m.hubmy === 'skip') { MY.skip = true; store.set('fl.homeSkip', true); return paint() }
      if (m.hubsport) { MY.sports = MY.sports.includes(m.hubsport) ? MY.sports.filter(k => k !== m.hubsport) : [...MY.sports, m.hubsport]; saveMine(); return paint() }
      if (m.hubfav != null) { const pool = []; const seenT = new Set(); for (const g of [...H.games].sort((a, b) => likes(b) - likes(a) || b.weight - a.weight)) { if (g.sport === 'tennis' || (MY.sports.length && !likes(g))) continue; for (const t of [g.a, g.b]) { const k = g.sport + t.id; if (!t.id || !t.name || seenT.has(k)) continue; seenT.add(k); pool.push({ g, t }) } }
        const x = pool.find(p => (p.t.full || p.t.name) === my.textContent.trim()) || pool[+m.hubfav]; if (x) follow(x.g, x.t); paint(); return [...sec.querySelectorAll('[data-hubfav]')].find(b => b.textContent.trim() === my.textContent.trim())?.focus() }
      if (m.hublv) { const i = m.hublv.lastIndexOf('|'), id = m.hublv.slice(0, i), lv = m.hublv.slice(i + 1); try { S.fav = S.fav.map(f => f.id === id ? { ...f, level: lv } : f); typeof savePrefs === 'function' && savePrefs() } catch (e) { flLog('home', e) } return paint() }
      if (m.hubunfav) { try { S.fav = S.fav.filter(f => f.id !== m.hubunfav); typeof savePrefs === 'function' && savePrefs() } catch (e) { flLog('home', e) } return paint() }
      if (m.hubunwatch) { const i = MY.watch.findIndex(w => w.key === m.hubunwatch), was = MY.watch[i]; MY.watch = MY.watch.filter(w => w.key !== m.hubunwatch); saveMine(); paint();
        // the game is off the list at once; Undo puts it back in the same place
        if (was && window.flToast) window.flToast(`Stopped watching ${was.a} vs ${was.b}`, { key: 'hub-unwatch-' + was.key, action: { label: 'Undo', run: () => { if (MY.watch.some(w => w.key === was.key)) return; MY.watch.splice(Math.min(i, MY.watch.length), 0, was); saveMine(); paint() } } });
        return }
    }
    const mv = ev.target.closest('[data-hubmove]');
    if (mv) { const [k, d] = mv.dataset.hubmove.split('|'), o = order(), i = o.indexOf(k), j = i + +d; if (i < 0 || j < 0 || j >= o.length) return;
      [o[i], o[j]] = [o[j], o[i]]; MY.order = o; saveMine(); paint();
      // stay on the same section's button; at the top or bottom that one is switched off, so move to its partner
      const at = sec.querySelector(`[data-hubmove="${k}|${d}"]`), other = sec.querySelector(`[data-hubmove="${k}|${-d}"]`);
      (at && !at.disabled ? at : other)?.focus();
      return tell(`${MODS.find(x => x.k === k).l} moved to ${j + 1} of ${o.length}.`) }
    const cmd = ev.target.closest('[data-hubcmd]');
    if (cmd) { const k = cmd.dataset.hubcmd, P = window.flPages;
      if (k === 'edge' || k === 'follow') return P?.show('predictions');
      if (k === 'inj' || k === 'players' || k === 'moves') return P?.show('today', k);
      const soon = H.games.some(g => g.state === 'pre'), mineLive = H.games.some(g => g.state === 'in' && (isMine(g) || watching(g.key)));
      if (k === 'all') return P?.show('live') || document.querySelector('[data-shell="live"]')?.click();
      const arg = k === 'live' ? 'show:live' : k === 'watch' ? 'show:next,watch:national' : k === 'games' ? (soon ? 'show:next' : 'show:done') : k === 'mine' ? `show:${mineLive ? 'live' : 'next'},only:mine` : undefined;
      return P?.show('live', arg) || document.querySelector('[data-shell="live"]')?.click() }
    const lab = ev.target.closest('[data-hublab]');
    if (lab) { let a = {}; try { a = JSON.parse(lab.dataset.hublab) } catch(e) { /* not valid JSON: keep the default */ } return openLab(a) }
    const go = ev.target.closest('[data-hubgo]');
    if (go) return openFight(go.dataset.hubgo, go.dataset.hubid);
    const g = ev.target.closest('[data-hub]'); if (!g) return;
    const [sport, lg, id] = g.dataset.hub.split('|');
    openGame(sport, lg, id, g, g.dataset.hubtab);
  });
  /* a mini graph's numbers on hover: the game under the pointer, its value against the line, the opponent and the date,
     in one small tip above the graph (pointer devices; on touch the row opens the research, which shows every game) */
  let mtip = null;
  const mtipHide = () => { if (mtip) mtip.hidden = true; sec.querySelector(':is(.flm,.hm-spark) .is-hov')?.classList.remove('is-hov') };
  sec.addEventListener('pointermove', ev => {
    if (ev.pointerType && ev.pointerType !== 'mouse' && ev.pointerType !== 'pen') return;
    const box = ev.target.closest?.('[data-mg]'), svg = box?.querySelector('svg.flm, .hm-spark'); if (!svg) return mtipHide();
    let d; try { d = JSON.parse(box.dataset.mg) } catch (e) { return }
    const r = svg.getBoundingClientRect(), n = d.g.length; if (!n || !r.width) return;
    const i = Math.max(0, Math.min(n - 1, Math.floor((ev.clientX - r.left) / r.width * n))), [v, opp, date, home] = d.g[i];
    const bars = svg.querySelectorAll('path,rect,i'); svg.querySelector('.is-hov')?.classList.remove('is-hov'); bars[i]?.classList.add('is-hov');
    if (!mtip) { mtip = document.createElement('div'); mtip.className = 'hm-mtip'; mtip.setAttribute('aria-hidden', 'true'); document.body.appendChild(mtip) }
    const when = date ? new Date(date + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
    const res = v == null ? 'Did not play' : v === d.l ? 'On the line' : (d.s === 'under' ? v < d.l : v > d.l) ? 'Hit' : 'Miss';
    mtip.innerHTML = `<b class="num">${v == null ? '–' : esc(n1(v))}</b> <span>${esc(String(d.k || '').toLowerCase())}</span><small>${[opp ? `${home === 0 ? '@' : 'vs'} ${esc(opp)}` : '', esc(when), `${res}${v != null && d.l != null ? ` · line ${esc(n1(d.l))}` : ''}`].filter(Boolean).join(' · ')}</small>`;
    mtip.hidden = false; mtip.dataset.res = res === 'Hit' ? 'hit' : res === 'Miss' ? 'miss' : '';
    const tw = mtip.offsetWidth, x = Math.max(8, Math.min(innerWidth - tw - 8, r.left + (i + .5) * r.width / n - tw / 2));
    mtip.style.left = x + 'px'; mtip.style.top = Math.max(8, r.top - mtip.offsetHeight - 8) + 'px';
  }, { passive: true });
  sec.addEventListener('pointerleave', mtipHide); addEventListener('scroll', mtipHide, { passive: true, capture: true });
  // a click on a row's graph opens that row's play, like the rest of the row
  sec.addEventListener('click', ev => { const m = ev.target.closest?.('.hm-pr-mini, .hm-mr-mini, .hm-rk-oc, .hm-sl-oc'); if (!m) return; m.closest('li')?.querySelector('[data-hublab]')?.click() });
  // the matchup strip: Left and Right move from game to game (one tile is in the Tab order), Home and End to either end
  sec.addEventListener('keydown', ev => {
    const t = ev.target.closest?.('.hm-mt'); if (!t || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
    const all = [...t.closest('.hm-strip-l').querySelectorAll('.hm-mt')], i = all.indexOf(t);
    const j = ev.key === 'Home' ? 0 : ev.key === 'End' ? all.length - 1 : Math.max(0, Math.min(all.length - 1, i + (ev.key === 'ArrowRight' ? 1 : -1)));
    ev.preventDefault(); if (j === i) return;
    all.forEach((b, k) => b.tabIndex = k === j ? 0 : -1); all[j].focus({ preventScroll: true });
    all[j].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: root.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  });
  sec.addEventListener('toggle', ev => { if (ev.target.matches?.('.hm-more')) H.moreOpen = ev.target.open }, true);
  sec.addEventListener('change', ev => { const k = ev.target.dataset?.hubsec; if (!k) return; const tok = OPT.includes(k) ? '+' + k : k, add = OPT.includes(k) ? ev.target.checked : !ev.target.checked;
    MY.off = add ? [...new Set([...MY.off, tok])] : MY.off.filter(x => x !== tok); saveMine(); paint() });
  sec.addEventListener('submit', ev => { if (!ev.target.matches('[data-hubask]')) return; ev.preventDefault(); const q = $('hmAsk').value.trim(); openLab(q ? { q } : {}) });
  let sayEl = null;
  function tell(t) { if (!sayEl) { sayEl = document.createElement('p'); sayEl.className = 'sr-only'; sayEl.setAttribute('role', 'status'); sec.after(sayEl) } sayEl.textContent = ''; setTimeout(() => { sayEl.textContent = t }, 60) }
  // the Lab page takes it from here; before that page exists, fall back to the old research screen
  function openLab(args) { if (window.flLab?.open) return window.flLab.open(args); document.querySelector('[data-shell="lab"]')?.click() }

  const ATTR = { soccer: 'data-ev', basketball: 'data-bbgame', football: 'data-fbgame', hockey: 'data-hkgame', baseball: 'data-bsgame', tennis: 'data-tngame' };
  const STATE = { basketball: ['bb', 'fl.bbLg'], football: ['fb', 'fl.fbLg'], hockey: ['hk', 'fl.hkLg'], baseball: ['bsb', 'fl.bsbLg'], tennis: ['tn', null] };
  let opening = 0;
  function switchTo(sport) {
    hide();
    const b = document.querySelector(`.tbs[data-sport="${sport}"]`) || document.querySelector(`button[data-sport="${sport}"]`);
    if (window.S?.sport !== sport || !b) { if (b) b.click(); else if (typeof setSport === 'function') setSport(sport) }
  }
  async function openGame(sport, lg, id, btn, tab) {
    const seq = ++opening; btn?.classList.add('hub-opening');
    const st = STATE[sport];
    if (st && window.S?.[st[0]] && lg && 'lg' in S[st[0]]) { S[st[0]].lg = lg; if (st[1]) store.set(st[1], lg); if ('view' in S[st[0]]) S[st[0]].view = 'games' }
    switchTo(sport);
    if (sport === 'soccer' && typeof select === 'function') { if (tab && window.S) { S.tab = tab; S.tabForced = true } await select(id); return }
    // wait for the sport page to draw the game, then open it the same way a click on its card would
    for (let i = 0; i < 40 && seq === opening; i++) {
      const el = document.querySelector(`[${ATTR[sport]}="${CSS.escape(id)}"]`);
      if (el) { el.click(); return }
      await new Promise(r => setTimeout(r, 200));
    }
    if (seq === opening) toast('That game is on the ' + sport + ' page; it may be under another league or day.');
  }
  function openFight(kind, id) {
    if (kind === 'ufc') { switchTo('ufc'); if (typeof render === 'function') render(); return }
    if (window.S?.bx) { S.bx.tab = 'boxing'; store.set('fl.bxTab', 'boxing') }
    switchTo('boxing');
    if (typeof render === 'function') render();
    if (kind === 'boxing' && id) setTimeout(() => document.querySelector(`[data-bxfight="${CSS.escape(id)}"]`)?.click(), 600);
  }
  /* a new day while Home is open: if it was showing today, it moves to the new today and says so once; the day strip
     keeps Yesterday one tap away. Any other chosen day stays chosen. */
  document.addEventListener('fl:newday', ev => {
    const was = ev.detail?.was; if (!was || !sameDay(H.day, was)) { if (root.classList.contains('hub-on')) paint(); return }
    const d = new Date(); d.setHours(0, 0, 0, 0); H.day = d; H.games = []; H.at = 0; H.ftrKey = ''; NX.key = '';
    const msg = `New day: ${d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}. Last night’s results are under Yesterday.`;
    if (root.classList.contains('hub-on')) { paint(); tell(msg); toast(msg) }
    load(true);
  });
  function toast(t) { const host = $('toasts'); if (!host) return; const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; host.appendChild(d); setTimeout(() => d.remove(), 4200) }

  // countdowns tick every second while the hub is on screen
  flSchedule.every('home:countdown', 1000, () => {
    if (!root.classList.contains('hub-on')) return;
    sec.querySelectorAll('[data-hubcd]').forEach(el => { const s = Math.max(0, Math.floor((+el.dataset.hubcd - Date.now()) / 1000)), v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
      el.querySelectorAll('b').forEach((b, i) => { const t = String(v[i]).padStart(2, '0'); if (b.textContent !== t) b.textContent = t }) });
  });

  // the hub is the landing page, unless the address asks for something else
  load();
  if (!location.hash && !/[?&](sport|match|rs)=/.test(location.search) && store.get('fl.hubLanding', true)) show();
  else flSchedule.every('home:sidebar', 120000, () => { if (!root.classList.contains('hub-on')) return load() });   // keeps the sidebar's live count right
})();
