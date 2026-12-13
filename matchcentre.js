/* Floodlight · the match centre: one game, opened over the page you were on.
   A game on Home or Live opens here instead of leaving the feed, so closing it puts you back exactly where you were.
   Everything shown is read from the game's own public feed (ESPN's game summary: plays, scores by period, lineups,
   recent form, the season series, TV listing) and nothing is estimated here except what is plainly counted from the
   plays themselves: lead changes, ties, the biggest lead and unanswered runs. A section with no data in the feed is
   left out rather than filled in. "Catch me up" is those counted facts written as sentences; no AI writes it.
   Spoiler-free: scores can be hidden for one game or for every game, on the cards and in here, until you reveal them.
   Round v4 (Dec 13): laid out as Erez's prototype match page: a title bar (competition, Share, "All games"), the stadium
   hero with the duel, then one card of tabs (Team stats, Timeline, Match info, Teams, Box score) holding every section
   above; a team's page (fixtures from its schedule, player research rows) opens from the Teams tab. */
(() => {
  const root = document.documentElement;
  const { esc } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
  const CAN = new Set(['soccer', 'football', 'basketball', 'hockey', 'baseball']);   // the sports whose feed has a game summary
  const UNIT = { soccer: ['goal', 'goals'], hockey: ['goal', 'goals'], baseball: ['run', 'runs'], football: ['point', 'points'], basketball: ['point', 'points'] };
  const RUN_MIN = { basketball: 8, football: 14, hockey: 3, soccer: 3, baseball: 4 };   // unanswered scoring worth a mention
  const LIVE_MS = 20000, IDLE_MS = 90000;
  const M = { odds: null, oddsAt: 0, oddsErr: '', oddsBusy: false, g: null, d: null, at: 0, err: '', loading: false, timer: null, tick: null, sel: null, every: false, mode: 'lead', from: null, seq: 0 };

  /* ---------- spoiler-free ---------- */
  const SP = store.get('fl.spoil', { all: false, hide: [], show: [] });
  const saveSp = () => { SP.hide = SP.hide.slice(-200); SP.show = SP.show.slice(-200); store.set('fl.spoil', SP); root.classList.toggle('no-spoil', !!SP.all); document.dispatchEvent(new CustomEvent('fl:spoil')) };
  // a Settings preview frame can show scores inside the preview only, so themes are compared on the same scoreboard; nothing is saved
  let pvShow = !!window.FL_PREVIEW && /[?&]flscores=1/.test(location.search);
  const spoil = key => !pvShow && !!key && !SP.show.includes(key) && (SP.all || SP.hide.includes(key));
  const previewScores = on => { if (!window.FL_PREVIEW || pvShow === !!on) return; pvShow = !!on; root.classList.toggle('no-spoil', !!SP.all && !pvShow); document.dispatchEvent(new CustomEvent('fl:spoil')) };
  function setSpoil(key, hide) { SP.hide = SP.hide.filter(k => k !== key); SP.show = SP.show.filter(k => k !== key); (hide ? SP.hide : SP.show).push(key); if (!hide && !SP.all) SP.show = SP.show.filter(k => k !== key); saveSp() }
  function setSpoilAll(on) { SP.all = !!on; SP.show = []; if (!on) SP.hide = []; saveSp() }
  root.classList.toggle('no-spoil', !!SP.all && !pvShow);

  /* ---------- reading the feed ---------- */
  const timeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('It took too long to answer.')), ms))]);
  const hex = c => c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c : '';
  const num = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null };
  function norm(raw, g) {
    const sport = g.sport, comp = raw.header?.competitions?.[0] || {}, cs = comp.competitors || [];
    const home = cs.find(c => c.homeAway === 'home') || cs[0] || {}, away = cs.find(c => c.homeAway === 'away') || cs[1] || {};
    const team = c => ({ id: String(c.team?.id || c.id || ''), name: c.team?.shortDisplayName || c.team?.name || c.team?.displayName || '', full: c.team?.displayName || '', abbr: c.team?.abbreviation || '', logo: c.team?.logos?.[0]?.href || c.team?.logo || '',
      color: hex(c.team?.color), score: c.score ?? '', record: (c.record || []).find(r => r.type === 'total')?.displayValue || c.record?.[0]?.displayValue || c.record?.[0]?.summary || '', lines: (c.linescores || []).map(l => l.displayValue), winner: !!c.winner, home: c.homeAway === 'home' });
    const us = sport !== 'soccer', a = team(us ? away : home), b = team(us ? home : away);   // the same order the cards use
    // "U17" against "U17" names nobody: a short name the other side shares, or one that is only an age group, gives way to the full name
    for (const t of [a, b]) if (t.full && (/^(u-?\d+|women|w|reserves?|ii|b)$/i.test(t.name) || (a.name && a.name === b.name))) t.name = t.full;
    // logos are thin in the summary header for some sports: fall back to the scoreboard's
    for (const [t, s] of [[a, g.a], [b, g.b]]) { if (!t.logo) t.logo = s?.logo || ''; if (!t.name) t.name = s?.name || ''; if (!t.color) t.color = s?.color || ''; if (t.score === '' && s?.score !== '') t.score = s?.score ?? '' }
    const st = comp.status?.type || {}, state = st.state || g.state || 'pre';
    const ab = (hs, as) => a.home ? [hs, as] : [as, hs];

    /* every play the feed lists, oldest first, in one shape */
    let src = [];
    if (Array.isArray(raw.plays) && raw.plays.length) src = raw.plays.map(p => ({ p, team: String(p.team?.id || '') }));
    else if (raw.drives) { const sc = new Map((raw.scoringPlays || []).map(p => [String(p.id), p]));
      src = [...(raw.drives.previous || []), ...(raw.drives.current ? [raw.drives.current] : [])].flatMap(dr => (dr.plays || []).map(p => ({ p, team: String(sc.get(String(p.id))?.team?.id || dr.team?.id || ''), type: sc.get(String(p.id))?.type?.text, short: sc.get(String(p.id))?.text })));
      const seen = new Set(); src = src.filter(x => !seen.has(x.p.id) && seen.add(x.p.id)) }
    else if (Array.isArray(raw.keyEvents)) src = raw.keyEvents.map(p => ({ p, team: String(p.team?.id || '') }));
    let sa = 0, sb = 0, counted = sport === 'soccer';
    const plays = src.map(({ p, team: tid, type, short }, i) => {
      const slug = p.type?.type || '', text = short || p.text || p.shortText || '', tt = type || p.type?.text || '';
      let kind = 'play';
      if (sport === 'soccer') kind = /goal|penalty---scored/.test(slug) && p.scoringPlay ? 'score' : /card/.test(slug) ? 'card' : /substitution/.test(slug) ? 'sub' : /kickoff|half|end-|start-/.test(slug) ? 'period' : 'play';
      else if (p.scoringPlay) kind = 'score';
      else if (/^end (of )?(the )?(period|quarter|half|game|regulation|inning)|^end /i.test(tt) || /^(end of|game end)/i.test(text)) kind = 'period';
      else if (sport === 'hockey' && /penalty/i.test(tt)) kind = 'card';
      else if (sport === 'football' && /intercept|fumble recovery \(opponent\)|blocked|safety/i.test(tt)) kind = 'turn';
      let pa, pb;
      if (counted) {   // soccer's key events carry no running score: count it from the goals, for the side the feed credits
        if (kind === 'score') { if (tid === a.id) sa++; else if (tid === b.id) sb++ }
        pa = sa; pb = sb;
      } else { const hs = num(p.homeScore), as = num(p.awayScore); if (hs == null || as == null) { pa = sa; pb = sb } else { [pa, pb] = ab(hs, as); sa = pa; sb = pb } }
      return { id: String(p.id || i), i, text, type: tt, kind, team: tid, a: pa, b: pb, period: p.period?.number || 0, pd: p.period?.displayValue || '', clock: p.clock?.displayValue || '', card: /red/.test(slug) ? 'red' : /yellow/.test(slug) ? 'yellow' : '', who: p.participants?.[0]?.athlete?.displayName || '',
        assists: (p.participants || []).slice(1).filter(x => !x.type || /assist/i.test(x.type)).map(x => x.athlete?.displayName).filter(Boolean), strength: p.strength?.text || '' };
    });
    // counted soccer scores must end on the real score, or the count is not shown (an own goal credited the other way, say)
    const scoreOk = !counted || (state === 'pre') || (String(sa) === String(a.score) && String(sb) === String(b.score));

    /* the score through the game: one point per change */
    const pts = [{ i: -1, a: 0, b: 0, m: 0, play: null }];
    if (scoreOk) for (const p of plays) { const last = pts[pts.length - 1]; if (p.a !== last.a || p.b !== last.b) { p.changed = true; pts.push({ i: p.i, a: p.a, b: p.b, m: p.a - p.b, play: p }) } }
    /* counted from those points: lead changes, ties, biggest leads, unanswered runs */
    let lead = 0, changes = 0, ties = 0, bigA = 0, bigB = 0, run = null; const runs = [];
    for (const q of pts.slice(1)) {
      const prev = pts[pts.indexOf(q) - 1], side = q.a - prev.a > 0 && q.b === prev.b ? 'a' : q.b - prev.b > 0 && q.a === prev.a ? 'b' : '', by = side === 'a' ? q.a - prev.a : side === 'b' ? q.b - prev.b : 0;
      if (side && run && run.side === side) { run.n += by; run.end = q } else { if (run) runs.push(run); run = side ? { side, n: by, start: q, end: q } : null }
      const s = Math.sign(q.m);
      if (s && lead && s !== lead) { changes++; q.play.tag = 'Lead change' } else if (!s && prev.m) { ties++; q.play.tag = 'Tied' } else if (s && !lead && pts.indexOf(q) > 1 && prev.m === 0 && pts.some((x, k) => k < pts.indexOf(q) && x.m)) q.play.tag = Math.sign(pts.slice(0, pts.indexOf(q)).reverse().find(x => x.m)?.m || 0) !== s ? (changes++, 'Lead change') : 'Go-ahead';
      if (s) lead = s; bigA = Math.max(bigA, q.m); bigB = Math.max(bigB, -q.m);
    }
    if (run) runs.push(run);
    const minRun = RUN_MIN[sport] || 8, bigRuns = runs.filter(r => r.n >= minRun).sort((x, y) => y.n - x.n);
    for (const r of bigRuns.slice(0, 6)) if (r.end.play && !r.end.play.tag) r.end.play.tag = `${r.n}–0 run`;
    const nowRun = runs[runs.length - 1];

    /* ESPN's own live win chance, where the feed has one */
    const wp = new Map((raw.winprobability || []).map(w => [String(w.playId), w.homeWinPercentage]));
    const wps = wp.size ? plays.filter(p => wp.has(p.id)).map(p => ({ i: p.i, v: a.home ? wp.get(p.id) : 1 - wp.get(p.id), play: p })) : [];

    /* leaders, lineups, injuries, form, series, TV: each only if the feed has it */
    const leadersOf = t => { const blk = (raw.leaders || []).find(x => String(x.team?.id) === t.id); return (blk?.leaders || []).map(c => ({ cat: c.displayName || c.name, name: c.leaders?.[0]?.athlete?.displayName || '', val: c.leaders?.[0]?.displayValue || '', pos: c.leaders?.[0]?.athlete?.position?.abbreviation || '' })).filter(x => x.name && x.val) };
    const xi = t => { const r = (raw.rosters || []).find(x => String(x.team?.id) === t.id); if (!r?.roster?.length) return null;
      const row = p => ({ name: p.athlete?.displayName || '', num: p.jersey || '', pos: p.position?.abbreviation || '', off: !!p.subbedOut, on: !!p.subbedIn });
      return { formation: r.formation || '', start: r.roster.filter(p => p.starter).map(row), bench: r.roster.filter(p => !p.starter && p.subbedIn).map(row) } };
    const five = t => { const blk = (raw.boxscore?.players || []).find(x => String(x.team?.id) === t.id), st = blk?.statistics?.[0]; if (!st?.athletes?.some(x => x.starter)) return null;
      const L = st.labels || st.names || [], col = k => L.indexOf(k), pick = ['MIN', 'PTS', 'REB', 'AST'].filter(k => col(k) >= 0);
      if (!pick.length) return null;
      return { cols: pick, start: st.athletes.filter(x => x.starter).map(x => ({ name: x.athlete?.displayName || '', pos: x.athlete?.position?.abbreviation || '', num: x.athlete?.jersey || '', stats: pick.map(k => x.stats?.[col(k)] ?? '–') })) } };
    const hurt = t => ((raw.injuries || []).find(x => String(x.team?.id) === t.id)?.injuries || []).map(x => ({ name: x.athlete?.displayName || '', pos: x.athlete?.position?.abbreviation || '', status: x.status || x.type?.description || '' })).filter(x => x.name).slice(0, 8);
    const form = t => ((raw.lastFiveGames || []).find(x => String(x.team?.id) === t.id)?.events || []).map(e => ({ r: e.gameResult || '', opp: e.opponent?.abbreviation || e.opponent?.displayName || '', score: e.score || '', at: e.atVs === '@' ? '@' : 'vs', date: e.gameDate ? new Date(e.gameDate) : null })).filter(e => e.r).slice(0, 5);
    const ser = (raw.seasonseries || [])[0];
    const series = ser ? { title: ser.title || ser.seriesLabel || 'Series', summary: ser.summary || '', games: (ser.events || []).filter(e => String(e.id) !== String(g.id)).map(e => { const h = (e.competitors || []).find(c => c.homeAway === 'home') || {}, w = (e.competitors || []).find(c => c.homeAway === 'away') || {};
      return { date: e.date ? new Date(e.date) : null, done: e.status === 'post' || e.statusType?.completed, h: h.team?.abbreviation || h.team?.displayName || '', w: w.team?.abbreviation || w.team?.displayName || '', hs: h.score ?? '', ws: w.score ?? '' } }).sort((x, y) => (y.date || 0) - (x.date || 0)).slice(0, 5) } : null;
    // the summary's own channel list, written out and sorted (national, local, streaming); the scoreboard's when it has none
    const watch = window.flTV && raw.broadcasts?.length ? window.flTV.of({ broadcasts: raw.broadcasts }) : g.watch || null;
    const tv = watch ? watch.all.slice(0, 4) : [...new Set((raw.broadcasts || []).map(x => x.media?.name || x.media?.shortName || x.station).filter(Boolean))].slice(0, 4);
    const stats = (() => { const T = raw.boxscore?.teams || [], of = t => T.find(x => String(x.team?.id) === t.id)?.statistics || [], A = of(a), B = of(b);
      return A.map(s => ({ label: s.label || s.name, a: s.displayValue, b: B.find(x => x.name === s.name)?.displayValue })).filter(s => s.label && s.a != null && s.b != null).slice(0, 8) })();
    /* the player box score, as each feed groups it: one table for basketball, passing/rushing/receiving (and the rest)
       for football, batting and pitching for baseball, skaters and goalies for hockey. Nothing is added or worked out. */
    const BOXNAME = { passing: 'Passing', rushing: 'Rushing', receiving: 'Receiving', fumbles: 'Fumbles', defensive: 'Defense', interceptions: 'Interceptions', kickReturns: 'Kick returns', puntReturns: 'Punt returns', kicking: 'Kicking', punting: 'Punting',
      batting: 'Batting', pitching: 'Pitching', forwards: 'Forwards', defenses: 'Defense', skaters: 'Skaters', goalies: 'Goalies' };
    const boxOf = t => { const blk = (raw.boxscore?.players || []).find(x => String(x.team?.id) === t.id); if (!blk) return null;
      const groups = (blk.statistics || []).map((st, k) => { const key = st.name || st.type || String(k), labels = st.labels || st.names || [];
        const rows = (st.athletes || []).map(x => ({ name: x.athlete?.displayName || '', short: x.athlete?.shortName || '', pos: x.athlete?.position?.abbreviation || '', starter: !!x.starter, dnp: !!x.didNotPlay || !(x.stats || []).length, reason: x.reason || '', stats: x.stats || [] })).filter(r => r.name);
        return { key, title: BOXNAME[key] || String(st.text || '').trim().split(/\s+/).slice(-1)[0] || 'Players', labels, rows, totals: (st.totals || []).some(v => v !== '' && v != null) ? st.totals : null } }).filter(g => g.labels.length && g.rows.some(r => !r.dnp));
      return groups.length ? groups : null };
    /* every team stat the feed gives, both sides, in one shape (baseball nests them by batting, pitching, fielding) */
    const tstats = (() => { const T = raw.boxscore?.teams || [], flat = t => { const out = []; for (const s of T.find(x => String(x.team?.id) === t.id)?.statistics || []) { if (Array.isArray(s.stats)) for (const x of s.stats) out.push({ key: `${s.name}.${x.name}`, name: x.name, label: x.label || x.displayName || x.abbreviation || x.name, v: x.displayValue }); else out.push({ key: s.name, name: s.name, label: s.label || s.displayName || s.name, v: s.displayValue }) } return out };
      const A = flat(a), B = flat(b); return A.map(x => ({ key: x.key, name: x.name, label: x.label, a: x.v, b: B.find(y => y.key === x.key)?.v })).filter(x => x.label && x.a != null && x.b != null && x.a !== '' && x.b !== '') })();
    const rheOf = c => c ? [c.score ?? '', c.hits ?? null, c.errors ?? null] : null;
    return { slug: raw.header?.league?.slug || '', sport, box: { a: boxOf(a), b: boxOf(b) }, tstats, rhe: sport === 'baseball' ? { a: rheOf(cs.find(c => String(c.team?.id || c.id) === a.id)), b: rheOf(cs.find(c => String(c.team?.id || c.id) === b.id)) } : null, halves: sport === 'basketball' && /college/.test(g.path || ''), a, b, state, detail: st.shortDetail || st.detail || '', desc: st.description || '', date: comp.date ? new Date(comp.date) : g.date, plays, pts, scoreOk, changes, ties, bigA, bigB, bigRuns, nowRun, wps,
      periods: Math.max(a.lines.length, b.lines.length), leaders: { a: leadersOf(a), b: leadersOf(b) }, xi: { a: xi(a), b: xi(b) }, five: { a: five(a), b: five(b) }, hurt: { a: hurt(a), b: hurt(b) }, form: { a: form(a), b: form(b) }, series, tv, watch,
      venue: raw.gameInfo?.venue?.fullName || g.venue || '', crowd: raw.gameInfo?.attendance || 0, stats,
      sit: raw.situation ? { text: raw.situation.downDistanceText || raw.situation.shortDownDistanceText || '', poss: String(raw.situation.possession || ''), red: !!raw.situation.isRedZone, last: raw.situation.lastPlay?.text || '' } : null };
  }

  async function load(quiet) {
    const g = M.g; if (!g || M.loading) return; const seq = M.seq;
    M.loading = true; if (!quiet) paint();
    try {
      const raw = await timeout(fetch(`${ESPN}${g.path}/summary?event=${encodeURIComponent(g.id)}`).then(r => { if (r.status === 404 && M.d) { const e = new Error('gone'); e.gone = true; throw e } if (!r.ok) throw new Error(r.status === 404 ? 'This game has no detail feed yet.' : 'The game feed answered with an error.'); return r.json() }), 12000);
      if (seq !== M.seq) return;
      const prev = M.d; M.d = norm(raw, g); M.at = Date.now(); M.err = ''; say(prev, M.d); loadOdds();
    } catch (e) { if (seq !== M.seq) return; if (e.gone) return gone(); M.err = e.message && !/Failed to fetch|NetworkError|Load failed/i.test(e.message) ? e.message : 'The game feed did not answer.' }
    finally { if (seq === M.seq) { M.loading = false; paint() } }
  }

  /* ---------- Floodlight's own pick for this game ----------
     From the same forecast list the Predictions page reads (/api/forecast/list), matched by sport and both team names.
     Before and during the game it is shown as made before the start; once the game is final it says whether it was right. */
  const FC = { at: 0, list: null, busy: false };
  const nm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function loadFc() {
    if (FC.busy || (FC.list && Date.now() - FC.at < 600000)) return;
    FC.busy = true;
    fetch('/api/forecast/list', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(d => { FC.list = d?.matches || []; FC.at = Date.now() }, () => { FC.list = FC.list || [] }).finally(() => { FC.busy = false; if (!host.hidden) paint(); document.dispatchEvent(new CustomEvent('fl:fc')) });
  }
  function fcFor(g, d) {
    if (!FC.list) return null;
    const A = d?.a || g.a, B = d?.b || g.b, names = t => [t.full, t.name, t.abbr].filter(Boolean).map(nm);
    const fits = (x, t) => { const n = nm(x); return !!n && names(t).some(m => m === n || (m.length > 3 && (m.includes(n) || n.includes(m)))) };
    return FC.list.find(m => (!m.sport || m.sport === g.sport) && ((fits(m.home, A) && fits(m.away, B)) || (fits(m.home, B) && fits(m.away, A)))) || null;
  }
  /* The pick's numbers, read the way Predictions reads them (predboard.js pickMvm, the Dec 9 supervisor review): p is the
     chance Floodlight publishes and grades, mk the market's, alone the Floodlight model before any blend (the list's
     "model"). On a priced soccer or NBA game the published chance is the market's own (market blend, mix 0): then
     (led) the bars set the model on its own against the market and the words say whose number the published one is,
     so the two can't be read the other way round. Same test as predboard.js: equal within 0.001, model a point off. */
  const fcNums = m => { const p = m.probs?.[m.pick] ?? m.top ?? null, mk = m.market?.[m.pick] ?? null, alone = typeof m.model?.[m.pick] === 'number' && isFinite(m.model[m.pick]) ? m.model[m.pick] : null, r = v => Math.round(v * 100);
    return { p, mk, alone, led: p != null && mk != null && alone != null && Math.abs(p - mk) < .001 && r(alone) !== r(p) } };
  /* Our pick under the scoreboard: the same forecast the Prediction card reads, as the game card's strip (confidence
     tag, Model % against Market %, and a way into the Lab's props where the Lab covers the league). */
  /* A player's name opens that player's research in the Lab at once (flLab.open), with the stat when the row says which,
     wherever the Lab covers the league; elsewhere it stays plain text. */
  const labOf = g => g ? (g.sport === 'soccer' ? 'soccer' : LAB[String(g.short || g.league || g.lg || '').toLowerCase()] || null) : null;
  const STATK = { points: 'pts', rebounds: 'reb', assists: 'ast', steals: 'stl', blocks: 'blk', 'passing yards': 'pyd', 'rushing yards': 'ryd', 'receiving yards': 'reyd', receptions: 'rec', goals: 'goals', hits: 'h', 'home runs': 'hr', 'runs batted in': 'rbi', strikeouts: 'pk' };
  const pname = (name, cat) => { const lab = labOf(M.g); if (!lab || !name) return esc(name || '');
    const k = STATK[String(cat || '').toLowerCase()] || '';
    return `<button type="button" class="linkbtn gx-pn" data-gxp="${esc(name)}" data-gxs="${lab}"${k ? ` data-gxk="${k}"` : ''}>${esc(name)}<span class="sr-only">, open research</span></button>` };
  const LAB = { nba: 'nba', wnba: 'wnba', nfl: 'nfl', nhl: 'nhl', mlb: 'mlb' }, TAG = { Strong: ['Strong lean', 'hi'], Lean: ['Lean', 'mid'], 'Toss-up': ['Toss-up', 'lo'] };
  function leanStrip(g, d, hide) {
    const m = fcFor(g, d); if (!m || !m.pick || !window.flGamePick) return '';
    const name = m.pick === 'draw' ? 'Draw' : m.pick === 'home' ? m.home : m.away, t = TAG[m.conf] || ['Lean', 'mid'], lab = g.sport === 'soccer' ? 'soccer' : LAB[String(g.short || g.league || g.lg || '').toLowerCase()];
    const N = fcNums(m), model = N.led ? N.alone : N.p, market = N.mk, pc = v => Math.round(v * 100);
    return window.flGamePick({ name, tag: t[0], tone: t[1], model, market,
      said: `Floodlight’s pick, made before the start: ${name}, ${t[0].toLowerCase()}${N.led ? `, market ${pc(market)} percent, the chance published for the pick, Floodlight model ${pc(model)} percent` : `${model != null ? `, model ${pc(model)} percent` : ''}${market != null ? `, market ${pc(market)} percent` : ''}`}`,
      href: lab ? `#/lab/explorer?sport=${lab}&q=${encodeURIComponent(m.home)}` : '', hrefLabel: `Open the props for ${m.home} v ${m.away} in the Lab` });
  }
  function predBlock(g, d, hide) {
    const m = fcFor(g, d); if (!m || !m.pick) return '';
    const state = d?.state || g.state, A = d?.a || g.a, B = d?.b || g.b;
    const homeIsA = [A.full, A.name, A.abbr].map(nm).some(x => x && (nm(m.home).includes(x) || x.includes(nm(m.home))));
    const name = side => side === 'draw' ? 'a draw' : side === 'home' ? m.home : m.away, pc = v => v == null ? '' : `${Math.round(v * 100)}%`;
    const { p, mk, alone, led } = fcNums(m);
    let verdict = '';
    if (state === 'post' && !hide && A.score !== '' && B.score !== '') {
      const ha = +(homeIsA ? A.score : B.score), aw = +(homeIsA ? B.score : A.score), won = ha > aw ? 'home' : aw > ha ? 'away' : 'draw';
      const right = won === m.pick;
      verdict = `<p class="gx-verdict ${right ? 'ok' : 'no'}"><b>${right ? 'Floodlight got this one right' : 'Floodlight got this one wrong'}</b> The pick was ${esc(name(m.pick))}; the result was ${won === 'draw' ? 'a draw' : `a win for ${esc(name(won))}`}.</p>`;
    } else if (state === 'post' && hide) verdict = `<p class="lb">Whether the pick was right is hidden while spoiler-free is on.</p>`;
    /* The pick's chance beside the market's on one scale, with the gap in points: the kit's Model-vs-Market bars, the
       ones Predictions draws. No market price: the kit says so in words, no zero bar. Where the published chance is the
       market's own (led, see fcNums) two equal bars and a gap of zero would say nothing, so the bars set the Floodlight
       model on its own against the market and a line under them says the published number is the market's. */
    const chart = p != null && isFinite(p) && window.flKit?.mvm ? window.flKit.mvm(led ? { ours: alone, market: mk, label: 'Floodlight model' } : { ours: p, market: mk, label: 'Floodlight' }) : '';
    const built = chart && led ? `<p class="lb gx-built">For this pick Floodlight publishes the market’s own chance, <span class="num">${pc(p)}</span>. The bars set the Floodlight model on its own against it.</p>` : '';
    return `<section class="card gx-card" id="gxs-pred" data-gxk="pred" aria-labelledby="gxPredH"><div class="sec-h"><h3 id="gxPredH">Prediction</h3><span class="lb">${state === 'post' ? 'How Floodlight’s pick did · made before the start' : 'Floodlight’s pick · made before the start'}</span></div>
      <p class="gx-pick"><span class="lb">Pick</span> <b>${esc(name(m.pick))}</b>${chart ? '' : `${p != null ? ` <span class="num">${pc(p)}</span>` : ''}${mk != null ? ` <span class="lb">· market ${pc(mk)}</span>` : ''}`}</p>${chart ? `<div class="gx-mvm">${chart}</div>` : ''}${built}${verdict}
      <p class="lb gx-pnote">${state === 'pre' ? 'From past games and posted prices. A research estimate, not a guarantee.' : 'Not changed after kick-off, so it can be checked against the result.'} <a class="lk" href="#/predictions" data-page="predictions">All predictions</a></p></section>`;
  }

  /* ---------- prices, book by book ----------
     The same odds board the sport pages read (odds.py): each book's own price, the chance inside it, and which book has
     the best price for each side. Shown for comparison only. With one book posting there is nothing to compare, and the
     card says so. A book that did not answer is named. */
  const BOOKS = { draftkings: 'DraftKings', fanduel: 'FanDuel', kalshi: 'Kalshi', polymarket: 'Polymarket' };
  function oddsQuery(g, d) {
    const L = Object.values(window.flParlay?.LG || {}).find(x => x.path === g.path && x.board); if (!L) return null;
    const soccer = g.sport === 'soccer', lg = soccer ? d.slug : L.board[1]; if (!lg) return null;
    const home = d.a.home ? d.a : d.b, away = d.a.home ? d.b : d.a;
    return new URLSearchParams({ sport: L.board[0], lg, id: /^\d+$/.test(g.id) ? g.id : '', home: home.full || home.name, away: away.full || away.name, date: (d.date || g.date).toISOString(), kx: soccer ? '' : L.board[2], espn: soccer ? 'soccer/' + lg : L.path });
  }
  function loadOdds() {
    const g = M.g, d = M.d; if (!g || !d || M.oddsBusy || d.state === 'post') return;
    if (M.oddsAt && Date.now() - M.oddsAt < (d.state === 'in' ? 45000 : 5 * 60000)) return;
    const q = oddsQuery(g, d); if (!q) { M.odds = M.odds || { none: true }; return }
    const seq = M.seq; M.oddsBusy = true;
    timeout(fetch('/api/odds/board?' + q, { credentials: 'same-origin' }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'The prices did not load.'); return j }), 25000)
      .then(j => { if (seq !== M.seq) return; M.odds = j; M.oddsAt = Date.now(); M.oddsErr = '' }, e => { if (seq !== M.seq) return; M.oddsErr = e.message || 'The prices did not load.'; M.oddsAt = Date.now() - 30000 })
      .finally(() => { if (seq === M.seq) { M.oddsBusy = false; paint() } });
  }
  const am = p => p?.am == null ? '–' : (p.am > 0 ? '+' : '') + p.am;
  // sportsbooks set their own prices; exchanges and prediction markets are priced by the people trading on them
  const EXCH = new Set(['kalshi', 'polymarket']), isEx = of => !!of.exchange || EXCH.has(of.book);
  const grouped = offers => { const bk = offers.filter(o => !isEx(o)), ex = offers.filter(isEx);
    return bk.length && ex.length ? [{ head: 'Sportsbooks' }, ...bk, { head: 'Exchanges and prediction markets' }, ...ex] : ex.length ? [{ head: 'Exchanges and prediction markets' }, ...ex] : bk };
  function prices(d, hide) {
    const o = M.odds; if (d.state === 'post' || o?.none) return '';
    if (hide) return `<section class="card gx-card" id="gxs-px" data-gxk="px" aria-labelledby="gxPxH"><div class="sec-h"><h3 id="gxPxH">Prices</h3><span class="lb">Book by book</span></div>${hidden('Live prices show who is ahead')}</section>`;
    if (!o) return `<section class="card gx-card" id="gxs-px" data-gxk="px" aria-labelledby="gxPxH"><div class="sec-h"><h3 id="gxPxH">Prices</h3><span class="lb">Book by book</span></div>${M.oddsErr ? `<p class="gx-none">${esc(M.oddsErr)} <button type="button" class="bt sm" data-gx="odds">Try again</button></p>` : '<div class="skl" style="height:120px"></div>'}</section>`;
    const home = d.a.home ? 'a' : 'b', keyOf = t => (t === d[home] ? 'home' : 'away'), cols = d.sport === 'soccer' ? [[d.a, keyOf(d.a)], [null, 'draw'], [d.b, keyOf(d.b)]] : [[d.a, keyOf(d.a)], [d.b, keyOf(d.b)]];
    const offers = o.ml?.offers || [], many = offers.length > 1, bad = Object.keys(o.errors || {}).map(k => BOOKS[k] || k);
    const cell = (of, k, best) => { const p = of?.[k]; return `<td class="r num${best ? ' best' : ''}">${p ? `<b>${am(p)}</b><small>${Math.round(p.p * 100)}%</small>${best ? '<em class="pl gx-best">Best</em>' : ''}` : '<span class="lb">–</span>'}</td>` };
    const ml = offers.length ? `<div class="tbx-wrap"><table class="tbx gx-px"><caption class="sr-only">To win: each book's price and the chance inside it</caption><thead><tr><th scope="col">To win</th>${cols.map(([t]) => `<th scope="col" class="r">${esc(t ? t.abbr || t.name : 'Draw')}</th>`).join('')}</tr></thead>
      <tbody>${grouped(offers).map(x => x.head ? `<tr class="gx-grp"><th scope="colgroup" colspan="${cols.length + 1}">${x.head}</th></tr>` : `<tr><th scope="row">${esc(BOOKS[x.book] || x.book)}</th>${cols.map(([, k]) => cell(x, k, many && o.ml.best?.[k]?.book === x.book)).join('')}</tr>`).join('')}
        ${o.ml.fair && Object.keys(o.ml.fair).length ? `<tr class="gx-fair"><th scope="row">With the margin taken out</th>${cols.map(([, k]) => `<td class="r num">${o.ml.fair[k] != null ? Math.round(o.ml.fair[k] * 100) + '%' : '–'}</td>`).join('')}</tr>` : ''}</tbody></table></div>` : '';
    // the spread and total most books share (the one with the most prices; closest to even when tied)
    const main = (xs, ks) => [...(xs || [])].sort((x, y) => y.offers.length - x.offers.length || Math.abs((x.fair?.[ks[0]] ?? .5) - .5) - Math.abs((y.fair?.[ks[0]] ?? .5) - .5))[0];
    const sp = main(o.spreads, ['home']), tt = main(o.totals, ['over']), sgn = v => (v > 0 ? '+' : '') + v;
    const side = (label, off, k, best) => `<div class="gx-pxr"><span>${label}</span><span class="gx-pxb">${off.filter(x => x[k]).map(x => `<span class="${off.length > 1 && best?.[k]?.book === x.book ? 'best' : ''}"><small class="lb">${esc(BOOKS[x.book] || x.book)}</small> <b class="num">${am(x[k])}</b></span>`).join('') || '<span class="lb">–</span>'}</span></div>`;
    const hl = sp ? (d[home] === d.a ? sp.homeLine : -sp.homeLine) : null;
    const lines = sp || tt ? `<div class="gx-pxl">${sp ? side(`${esc(d.a.abbr || d.a.name)} ${sgn(hl)}`, sp.offers, keyOf(d.a), sp.best) + side(`${esc(d.b.abbr || d.b.name)} ${sgn(-hl)}`, sp.offers, keyOf(d.b), sp.best) : ''}${tt ? side(`Over ${tt.line}`, tt.offers, 'over', tt.best) + side(`Under ${tt.line}`, tt.offers, 'under', tt.best) : ''}</div>` : '';
    if (!ml && !lines) return `<section class="card gx-card" id="gxs-px" data-gxk="px" aria-labelledby="gxPxH"><div class="sec-h"><h3 id="gxPxH">Prices</h3><span class="lb">Book by book</span></div><p class="gx-none">No book we read has a price up for this game right now.${bad.length ? ` ${esc(bad.join(' and '))} did not answer.` : ''}</p></section>`;
    return `<section class="card gx-card" id="gxs-px" data-gxk="px" aria-labelledby="gxPxH"><div class="sec-h"><h3 id="gxPxH">Prices</h3><span class="lb">Book by book${many ? ' · best price marked' : ''}</span></div>${ml}${lines}
      <p class="lb gx-pxn">Read <time data-gxago="${M.oddsAt}">${ago(M.oddsAt)}</time>; ${d.state === 'in' ? 're-read every 45 seconds while the game is live' : 're-read every 5 minutes before the start'}. ${!many && offers.length ? `Only ${esc(BOOKS[offers[0].book] || offers[0].book)} has this game up, so there is nothing to compare yet. ` : ''}${bad.length ? `${esc(bad.join(' and '))} did not answer this time. ` : ''}The percentage is the chance inside each price, margin included. Shown for research; Floodlight does not take bets.</p></section>`;
  }

  /* ---------- how the price has moved (linemove.js) ----------
     Every price reading the server kept for this game, so the chart and the prices card above it read the same board. */
  function movement(g, d, hide) {
    const LM = window.flLineMove, q = LM && oddsQuery(g, d); if (!q) return '';
    const h = `<div class="sec-h"><h3 id="gxMvH">Price moves</h3><span class="lb">Since we started reading it</span></div>`;
    if (hide && d.state !== 'pre') return `<section class="card gx-card" id="gxs-mv" data-gxk="mv" aria-labelledby="gxMvH">${h}${hidden('Live price moves show who is ahead')}</section>`;
    const home = d.a.home ? d.a : d.b, away = d.a.home ? d.b : d.a, nm = t => t.abbr || t.name;
    return `<section class="card gx-card" id="gxs-mv" data-gxk="mv" aria-labelledby="gxMvH">${h}${LM.html(LM.load(Object.fromEntries(q)), { head: false, names: { home: nm(home), away: nm(away), draw: 'Draw' }, side: d.a.home ? 'home' : 'away' })}</section>`;
  }
  document.addEventListener('fl:lm', () => { if (M.g && !host.hidden) paint() });

  /* ---------- pieces ---------- */
  const ago = t => window.flFmt ? window.flFmt.ago(t) : '';   // fmt.js: one rule for "… ago" ("just now" under 90 s), singular and plural
  const hm = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const until = t => { const s = Math.round((t - Date.now()) / 1000); if (s <= 0) return 'starting now'; const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return d ? `in ${d} day${d === 1 ? '' : 's'} ${h} h` : h ? `in ${h} h ${String(m).padStart(2, '0')} min` : m ? `in ${m} min ${String(s % 60).padStart(2, '0')} s` : `in ${s % 60} s` };
  const day = d => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const perName = (d, n) => d.sport === 'soccer' ? (n === 1 ? '1st half' : n === 2 ? '2nd half' : 'extra time') : d.sport === 'baseball' ? `${ord(n)} inning` : d.sport === 'hockey' ? (n > 3 ? 'overtime' : `${ord(n)} period`)
    : d.halves && n <= 2 ? `${ord(n)} half` : d.halves ? 'overtime' : n > 4 ? 'overtime' : `${ord(n)} quarter`;
  const perShort = (d, n) => d.sport === 'soccer' ? (n === 1 ? '1H' : n === 2 ? '2H' : 'ET') : d.sport === 'baseball' ? String(n) : d.sport === 'hockey' ? (n > 3 ? 'OT' : 'P' + n) : d.halves ? (n <= 2 ? 'H' + n : 'OT') : n > 4 ? 'OT' : 'Q' + n;
  const when = (d, p) => p ? [d.sport === 'soccer' ? '' : perShort(d, p.period), p.clock].filter(Boolean).join(' ') : '';
  // a crest, or the team's mark (cards.js flTeamMark: the abbreviation, else the initials), the same as on Live and Home
  const crest = (t, cls = 'gx-crest') => `<span class="${cls}">${t.logo ? `<img src="${esc(t.logo)}" alt="" data-name="${esc(t.full || t.name || '')}"${t.abbr ? ` data-abbr="${esc(t.abbr)}"` : ''} loading="lazy" decoding="async">` : `<span class="fl-mono" aria-hidden="true" data-ini="${esc(window.flTeamMark(t))}"></span>`}</span>`;
  const sideOf = (d, id) => id === d.a.id ? d.a : id === d.b.id ? d.b : null;
  const units = (d, n) => `${n} ${UNIT[d.sport][n === 1 ? 0 : 1]}`;

  /* "Catch me up": the counted facts, as sentences */
  function recap(d) {
    const out = [], a = d.a, b = d.b, sa = num(a.score) ?? 0, sb = num(b.score) ?? 0, top = sa === sb ? null : sa > sb ? a : b, low = top === a ? b : a;
    if (d.state === 'pre') {
      out.push(`${a.full || a.name} ${a.home ? 'host' : 'visit'} ${b.full || b.name}${d.date ? `, starting ${day(d.date)} at ${hm(d.date)}` : ''}${d.venue ? ` at ${d.venue}` : ''}.`);
      if (a.record && b.record) out.push(`Records: ${a.name} ${a.record}, ${b.name} ${b.record}.`);
      if (d.series?.summary) out.push(`${d.series.title}: ${d.series.summary}.`);
      return out;
    }
    const scoreTxt = `${Math.max(sa, sb)}–${Math.min(sa, sb)}`;
    // the clock in the same words as the header and the Live rows ("Q3 · 8:01", not the feed's "3rd 8:01")
    const det = d.state === 'in' && M.g && d.detail ? (window.flLive?.statusOf?.({ ...M.g, state: 'in', clock: d.detail, final: '', note: '' })?.t || d.detail) : d.detail;
    out.push(d.state === 'post' ? (top ? `${top.full || top.name} beat ${low.full || low.name} ${scoreTxt}.` : `${a.full || a.name} and ${b.full || b.name} finished level at ${sa}–${sb}.`)
      : top ? `${top.full || top.name} lead ${low.full || low.name} ${scoreTxt}${det ? ` (${det})` : ''}.` : `It is level at ${sa}–${sb}${det ? ` (${det})` : ''}.`);
    if (d.scoreOk && d.pts.length > 1) {
      const bits = [];
      if (d.changes) bits.push(`the lead has changed hands ${d.changes === 1 ? 'once' : d.changes + ' times'}`);
      if (d.ties && d.sport !== 'soccer' && d.sport !== 'hockey') bits.push(`it has been tied ${d.ties === 1 ? 'once' : d.ties + ' times'} after the opening score`);
      if (bits.length) out.push(bits.join(' and ').replace(/^./, c => c.toUpperCase()) + '.');
      const big = [[a, d.bigA], [b, d.bigB]].filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]);
      if (big.length && ['basketball', 'football'].includes(d.sport)) out.push(big.length === 2 && big[1][1] >= 3 ? `${big[0][0].name} led by as many as ${big[0][1]}; ${big[1][0].name} by as many as ${big[1][1]}.` : `${big[0][0].name} have led by as many as ${big[0][1]}.`);
      // a comeback: the side in front (or the winner) trailed by a real margin
      if (top) { const trailed = top === a ? d.bigB : d.bigA, need = { basketball: 10, football: 10, hockey: 2, soccer: 1, baseball: 3 }[d.sport]; if (trailed >= need) out.push(`${top.name} ${d.state === 'post' ? 'came' : 'have come'} back from ${units(d, trailed)} down.`) }
      const r = d.bigRuns[0]; if (r && d.sport === 'basketball') out.push(`Biggest run: ${(r.side === 'a' ? a : b).name} ${r.n}–0${r.end.play ? ` in the ${perName(d, r.end.play.period)}` : ''}.`);
      const cur = d.nowRun; if (d.state === 'in' && cur && cur.n >= Math.ceil((RUN_MIN[d.sport] || 8) * .75) && cur !== r) out.push(`${(cur.side === 'a' ? a : b).name} have scored the last ${units(d, cur.n)}.`);
      const last = d.pts[d.pts.length - 1].play; if (last && d.state === 'in') out.push(`Latest score: ${last.text.replace(/\s+/g, ' ').replace(/\.$/, '')}${when(d, last) ? ` (${when(d, last)})` : ''}.`);
    } else if (!d.plays.length && d.state === 'in') out.push('The feed has no play-by-play for this game yet, so there is nothing more to recap.');
    if (d.sport === 'soccer') { const reds = d.plays.filter(p => p.card === 'red'); for (const p of reds.slice(0, 2)) { const t = sideOf(d, p.team); out.push(`${p.who || 'A player'}${t ? ` (${t.name})` : ''} was sent off${p.clock ? ` at ${p.clock}` : ''}.`) } }
    const stars = [[a, d.leaders.a[0]], [b, d.leaders.b[0]]].filter(x => x[1]);
    if (stars.length) out.push('Leading the way: ' + stars.map(([t, l]) => `${l.name} (${t.abbr || t.name}) ${/\d\s*[A-Za-z]/.test(l.val) ? l.val : `${l.val} ${l.val === '1' ? l.cat.toLowerCase().replace(/s$/, '') : l.cat.toLowerCase()}`}`).join('; ') + '.');
    const w = d.wps[d.wps.length - 1]; if (w && d.state === 'in') { const fav = w.v >= .5 ? a : b, v = Math.round(Math.max(w.v, 1 - w.v) * 100); out.push(`ESPN's live model gives ${fav.name} a ${Math.min(v, 99)}% chance from here.`) }
    return out;
  }

  /* the moments worth listing, newest first */
  function moments(d) {
    const key = p => p.kind === 'period' || p.kind === 'card' || p.kind === 'turn' || (d.sport === 'soccer' && p.kind === 'sub') || (p.kind === 'score' && (d.sport !== 'basketball' || M.every || p.tag));
    let list = d.plays.filter(key);
    if (d.sport === 'basketball' && !M.every && d.state === 'in') { const recent = d.plays.filter(p => p.kind === 'score').slice(-3); list = [...new Set([...list, ...recent])].sort((x, y) => x.i - y.i) }
    return list.reverse();
  }
  const kindIcon = p => p.kind === 'card' ? `<i class="gx-k bk ${p.card || 'pen'}" aria-hidden="true"></i>` : p.kind === 'sub' ? `<i class="gx-k sub" aria-hidden="true">${ic('swap', 14)}</i>` : p.kind === 'period' ? `<i class="gx-k per" aria-hidden="true"></i>` : p.kind === 'turn' ? `<i class="gx-k turn" aria-hidden="true">${ic('swap', 14)}</i>` : `<i class="gx-k sc" aria-hidden="true"></i>`;
  function timeline(d, hide) {
    if (hide) return hidden('The timeline lists every score');
    const list = moments(d);
    if (!d.plays.length) return `<p class="gx-none">${d.state === 'pre' ? 'The timeline starts when the game does.' : 'The feed has no play-by-play for this game.'}</p>`;
    const more = d.sport === 'basketball' ? `<button type="button" class="lk gx-more" data-gx="every" aria-pressed="${M.every}">${M.every ? 'Show key moments only' : `Show every scoring play (${d.plays.filter(p => p.kind === 'score').length})`}</button>` : '';
    return `${more}<ol class="gx-tl" reversed>${list.map(p => { const t = sideOf(d, p.team), sc = p.changed || p.kind === 'score';
      const pick = sc && d.scoreOk, tag = pick ? 'button' : 'div';
      const words = p.text || (p.kind === 'card' ? `${p.card === 'red' ? 'Red' : p.card === 'yellow' ? 'Yellow' : 'Penalty'} card` : p.kind === 'sub' ? 'Substitution' : p.type || '');
      // the spoken name repeats what the row shows, in its order (time, play, tag, score), then adds the team and the action
      return `<li class="gx-ev k-${p.kind}${M.sel === p.id ? ' on' : ''}" data-key="${esc(p.id)}"${t ? ` data-side="${t === d.a ? 'a' : 'b'}"` : ''}><${tag} ${pick ? `type="button" data-gxplay="${esc(p.id)}" aria-label="${esc(`${when(d, p)} ${words}${p.tag ? ` ${p.tag}` : ''} ${p.a}–${p.b}${t ? `, ${t.name}` : ''}. Show on the graph`)}"` : ''} class="gx-evb">
        <span class="gx-evt num">${esc(when(d, p))}</span>${kindIcon(p)}${t ? crest(t, 'gx-crest sm') : '<span class="gx-crest sm"></span>'}
        <span class="gx-evx"><span>${esc(words)}</span> ${p.tag ? `<em class="pl gx-tag">${esc(p.tag)}</em>` : ''}</span>
        ${pick ? `<b class="gx-evs num">${p.a}–${p.b}</b>` : ''}</${tag}></li>` }).join('')}</ol>`;
  }

  /* game flow: who led, by how much, play by play. Tap or arrow through it; the play under the cursor is named below. */
  const W = 640, H = 190, PAD = { l: 34, r: 10, t: 14, b: 22 };
  function flow(d, hide) {
    if (hide) return hidden('The graph shows who led and when');
    if (!d.scoreOk) return `<p class="gx-none">The feed's goal list does not add up to the score, so the graph is left out rather than guessed.</p>`;
    if (d.pts.length < 2) return `<p class="gx-none">${d.state === 'pre' ? 'The graph draws itself once the scoring starts.' : d.plays.length ? 'No score yet.' : 'The feed has no play-by-play for this game.'}</p>`;
    const wp = M.mode === 'wp' && d.wps.length > 1, n = Math.max(1, d.plays.length - 1), x = i => PAD.l + Math.max(0, i) / n * (W - PAD.l - PAD.r), mid = PAD.t + (H - PAD.t - PAD.b) / 2, half = (H - PAD.t - PAD.b) / 2;
    const max = Math.max(d.bigA, d.bigB, 1), y = wp ? v => mid - (v - .5) * 2 * half : m => mid - m / max * half;
    let path = `M${x(0).toFixed(1)},${mid}`;
    if (wp) path = d.wps.map((w, k) => `${k ? 'L' : 'M'}${x(w.i).toFixed(1)},${y(w.v).toFixed(1)}`).join('');
    else { let py = mid; for (const q of d.pts.slice(1)) { const qx = x(q.i).toFixed(1), qy = y(q.m).toFixed(1); path += `H${qx}V${qy}`; py = qy } path += `H${x(n).toFixed(1)}` }
    const area = wp ? `${path}L${x(d.wps[d.wps.length - 1].i).toFixed(1)},${mid}L${x(d.wps[0].i).toFixed(1)},${mid}Z` : `${path}V${mid}Z`;
    // where each period starts
    const marks = []; let cur = 0; for (const p of d.plays) if (p.period && p.period !== cur) { cur = p.period; marks.push({ x: x(p.i), l: perShort(d, cur) }) }
    const few = d.pts.length <= 40, sel = M.sel ? d.pts.find(q => q.play?.id === M.sel) || (wp ? d.wps.find(w => w.play.id === M.sel) : null) : null;
    const selX = sel ? x(sel.i) : null, selY = sel ? (wp ? y(sel.v ?? d.wps.reduce((b0, w) => w.i <= sel.i ? w : b0, d.wps[0]).v) : y(sel.m)) : null;
    const lab = wp ? [`${esc(d.a.abbr || d.a.name)} 100%`, '50%', `${esc(d.b.abbr || d.b.name)} 100%`] : [`+${max}`, '0', `+${max}`];
    const sp = sel?.play || null, selWp = sp && d.wps.length ? d.wps.reduce((b0, w) => w.i <= sp.i ? w : b0, null) : null;
    const said = sp ? `<b class="num">${esc(when(d, sp))}</b><span>${esc(sp.text)}</span><b class="num gx-says">${sp.a}–${sp.b}</b>${selWp ? `<small class="lb">ESPN win chance: ${esc((selWp.v >= .5 ? d.a : d.b).name)} ${Math.min(99, Math.round(Math.max(selWp.v, 1 - selWp.v) * 100))}%</small>` : ''}`
      : `<span class="lb">${few ? 'Tap a point' : 'Tap or drag along the graph'} to see what happened there. Arrow keys step through each score.</span>`;
    const sum = wp ? `ESPN's win chance through the game. Now ${d.a.name} ${Math.round(d.wps[d.wps.length - 1].v * 100)}%.` : `Lead through the game. ${d.a.name} led by as many as ${d.bigA}, ${d.b.name} by as many as ${d.bigB}; ${d.changes} lead change${d.changes === 1 ? '' : 's'}.`;
    return `${d.wps.length > 1 ? `<div class="seg gx-mode" role="radiogroup" aria-label="Graph shows">${[['lead', 'Lead'], ['wp', 'Win chance']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${M.mode === k}" class="${M.mode === k ? 'on' : ''}" tabindex="${M.mode === k ? 0 : -1}" data-gxmode="${k}">${l}</button>`).join('')}</div>` : ''}
      <div class="gx-flow" tabindex="0" role="group" aria-label="Game flow graph. ${esc(sum)} Left and right arrows step through each score." data-gxflow>
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(sum)}">
          <defs><clipPath id="gxTop"><rect x="0" y="0" width="${W}" height="${mid}"/></clipPath><clipPath id="gxBot"><rect x="0" y="${mid}" width="${W}" height="${H - mid}"/></clipPath></defs>
          ${marks.map(m => `<line class="gx-per" x1="${m.x.toFixed(1)}" x2="${m.x.toFixed(1)}" y1="${PAD.t}" y2="${H - PAD.b}"/>`).join('')}
          <path class="gx-area a" d="${area}" clip-path="url(#gxTop)"/><path class="gx-area b" d="${area}" clip-path="url(#gxBot)"/>
          <line class="gx-zero" x1="${PAD.l}" x2="${W - PAD.r}" y1="${mid}" y2="${mid}"/><path class="gx-line" d="${path}"/>
          ${few && !wp ? d.pts.slice(1).map(q => `<circle class="gx-pt${q.play.id === M.sel ? ' on' : ''}" cx="${x(q.i).toFixed(1)}" cy="${y(q.m).toFixed(1)}" r="4"/>`).join('') : ''}
          ${sel ? `<line class="gx-cur" x1="${selX.toFixed(1)}" x2="${selX.toFixed(1)}" y1="${PAD.t}" y2="${H - PAD.b}"/><circle class="gx-pt on" cx="${selX.toFixed(1)}" cy="${selY.toFixed(1)}" r="5.5"/>` : ''}
        </svg>
        <div class="gx-lbls" aria-hidden="true">${marks.map(m => { const end = m.x > W * .9;   // a period starting near the right edge is labelled to the left of its line, inside the graph
          return `<span class="gx-pl${end ? ' is-end' : ''}" style="left:${((end ? m.x - 4 : m.x + 4) / W * 100).toFixed(2)}%;top:${H - 6}px">${esc(m.l)}</span>` }).join('')}<span class="gx-ax" style="left:2px;top:${PAD.t + 9}px">${lab[0]}</span><span class="gx-ax" style="left:2px;top:${mid + 4}px">${lab[1]}</span><span class="gx-ax" style="left:2px;top:${H - PAD.b - 2}px">${lab[2]}</span></div></div>
      <div class="gx-leg" aria-hidden="true"><span><i class="a"></i>${esc(d.a.name)} ${wp ? 'favoured' : 'ahead'}</span><span><i class="b"></i>${esc(d.b.name)} ${wp ? 'favoured' : 'ahead'}</span>${wp ? '<span class="lb">Win chance is ESPN\'s, not ours</span>' : ''}</div>
      <p class="gx-say" aria-live="polite">${said}</p>`;
  }

  function lineups(d) {
    // in play or final, the box score carries the starters and the leaders card the leaders
    const during = d.state !== 'pre', boxed = during && (d.box?.a || d.box?.b), led = during && BOX_SPORTS.has(d.sport);
    const col = (t, k) => { const X = d.xi[k], F = boxed ? null : d.five[k], L = led ? [] : d.leaders[k], I = d.hurt[k]; let h = '';
      if (X?.start.length) h += `<p class="lb">${X.formation ? `Formation ${esc(X.formation)}` : 'Starting eleven'}</p><ul class="gx-xi">${X.start.map(p => `<li><span class="num gx-num">${esc(p.num)}</span><span>${pname(p.name)}${p.off ? ' <em class="lb">off</em>' : ''}</span><small class="lb">${esc(p.pos)}</small></li>`).join('')}</ul>${X.bench.length ? `<p class="lb">Came on</p><ul class="gx-xi">${X.bench.map(p => `<li><span class="num gx-num">${esc(p.num)}</span><span>${pname(p.name)}</span><small class="lb">${esc(p.pos)}</small></li>`).join('')}</ul>` : ''}`;
      else if (F) h += `<div class="tbx-wrap"><table class="tbx gx-five"><thead><tr><th scope="col">Starters</th>${F.cols.map(c => `<th scope="col" class="r">${c}</th>`).join('')}</tr></thead><tbody>${F.start.map(p => `<tr><th scope="row">${pname(p.name)} <small class="lb">${esc(p.pos)}</small></th>${p.stats.map(s => `<td class="r num">${esc(s)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      else if (L.length) h += `<ul class="gx-xi">${L.slice(0, 4).map(l => `<li><span>${pname(l.name, l.cat)}</span><small class="lb">${esc(l.cat)} · ${esc(l.val)}</small></li>`).join('')}</ul>`;
      if (I.length) h += `<p class="lb">Injury report</p><ul class="gx-xi">${I.map(p => `<li><span>${esc(p.name)} <small class="lb">${esc(p.pos)}</small></span><em class="pl">${esc(p.status)}</em></li>`).join('')}</ul>`;
      return h ? `<div class="gx-col"><h4>${crest(t, 'gx-crest sm')}${esc(t.full || t.name)}</h4>${h}</div>` : '' };
    const a = col(d.a, 'a'), b = col(d.b, 'b');
    return a || b ? `<div class="gx-two">${a}${b}</div>` : '';
  }
  function formBlock(d, hide) {
    const row = (t, k) => d.form[k].length ? `<div class="gx-form"><span>${crest(t, 'gx-crest sm')}${esc(t.name)}</span><span class="gx-wdl" aria-label="Last ${d.form[k].length}, newest first: ${d.form[k].map(e => e.r).join(' ')}">${d.form[k].map(e => `<i class="r-${esc(e.r)}" title="${esc(`${e.r} ${e.score} ${e.at} ${e.opp}${e.date ? ', ' + day(e.date) : ''}`)}">${esc(e.r)}</i>`).join('')}</span></div>` : '';
    const f = row(d.a, 'a') + row(d.b, 'b'), s = d.series;
    const games = s?.games.filter(x => x.done).length ? `<ul class="gx-xi">${s.games.filter(x => x.done).map(x => `<li><span>${esc(x.w)} ${hide ? '' : esc(x.ws)} at ${esc(x.h)} ${hide ? '' : esc(x.hs)}</span><small class="lb">${x.date ? x.date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</small></li>`).join('')}</ul>` : '';
    const ser = s && (s.summary || games) ? `<div class="gx-ser"><h4>${esc(s.title)}</h4>${s.summary && !hide ? `<p>${esc(s.summary)}</p>` : ''}${games}</div>` : '';
    const stats = '';   // the team numbers moved to their own card (statsCard)
    return f || ser || stats ? `${f ? `<div class="gx-ser"><h4>Recent form</h4>${f}</div>` : ''}${ser}${stats}` : '';
  }
  const hidden = why => `<div class="gx-hid">${ic('help', 22)}<p><b>Hidden while spoiler-free is on.</b> ${why}, so it stays covered until you reveal the score.</p><button type="button" class="bt sm" data-gx="reveal" aria-label="Reveal this section and the score of this game">Reveal this section</button></div>`;

  /* ---------- each sport's own sections (premium v3, brief 12.3) ----------
     Only what the game's feed carries: the box score (basketball, football, baseball, hockey), team stats, game leaders
     and, for hockey, the scoring summary with assists and power plays. A section the sport should have but the feed
     does not answer gets one plain line; nothing is filled in. */
  const BOX_SPORTS = new Set(['basketball', 'football', 'baseball', 'hockey']);
  const sec = (k, title, sub, body, style = '') => `<section class="card gx-card gz-card" id="gxs-${k}" data-gxk="${k}" aria-labelledby="gz${k}H"${style ? ` style="${style}"` : ''}><div class="sec-h"><h3 id="gz${k}H">${title}</h3>${sub ? `<span class="lb">${sub}</span>` : ''}</div>${body}</section>`;
  const seg = (label, attr, items, on) => `<div class="seg gz-seg" role="radiogroup" aria-label="${esc(label)}">${items.map(([k, l]) => `<button type="button" role="radio" aria-checked="${k === on}" class="${k === on ? 'on' : ''}" tabindex="${k === on ? 0 : -1}" ${attr}="${esc(k)}">${l}</button>`).join('')}</div>`;
  const teamVars = d => (window.flGameColours || window.flTeamColours)?.({ hc: d.a.color, ac: d.b.color }) || '';
  function boxCard(d, hide) {
    if (!BOX_SPORTS.has(d.sport) || d.state === 'pre') return '';
    if (hide) return sec('box', 'Box score', '', hidden('The box score shows every player’s numbers'));
    if (!d.box.a && !d.box.b) return sec('box', 'Box score', '', `<p class="gx-none">The game feed has no box score for this game yet.</p>`);
    const side = (M.boxT === 'b' && d.box.b) || !d.box.a ? 'b' : 'a', t = d[side], G = d.box[side];
    const grp = G.find(x => x.key === M.boxC) || G[0];
    const teams = [['a', d.a], ['b', d.b]].filter(([k]) => d.box[k]).map(([k, x]) => [k, `${crest(x, 'gx-crest sm')}<span>${esc(x.abbr || x.name)}</span>`]);
    const played = grp.rows.filter(r => !r.dnp), out = grp.rows.filter(r => r.dnp);
    const split = d.sport === 'basketball' && played.some(r => r.starter) && played.some(r => !r.starter);
    const rowH = r => `<tr><th scope="row"><span class="gz-pn">${pname(r.name)}</span>${r.pos ? ` <small>${esc(r.pos)}</small>` : ''}</th>${grp.labels.map((_, i) => `<td class="num">${esc(r.stats[i] ?? '–')}</td>`).join('')}</tr>`;
    const body = split ? `${played.filter(r => r.starter).map(rowH).join('')}<tr class="gz-sub"><th scope="rowgroup" colspan="${grp.labels.length + 1}">Bench</th></tr>${played.filter(r => !r.starter).map(rowH).join('')}` : played.map(rowH).join('');
    const tot = grp.totals ? `<tfoot><tr><th scope="row">Team</th>${grp.labels.map((_, i) => `<td class="num">${esc(grp.totals[i] ?? '')}</td>`).join('')}</tr></tfoot>` : '';
    const name = t.full || t.name;
    return sec('box', 'Box score', esc(name), `<div class="gz-ctl">${teams.length > 1 ? seg('Team', 'data-gzteam', teams, side) : ''}${G.length > 1 ? seg('Players', 'data-gzcat', G.map(x => [x.key, esc(x.title)]), grp.key) : ''}</div>
      <div class="tbx-wrap gz-boxw" tabindex="0" role="region" aria-label="${esc(`${name}, ${grp.title.toLowerCase()} box score`)}"><table class="tbx gz-box"><caption class="sr-only">${esc(`${name}: ${grp.title}`)}</caption><thead><tr><th scope="col">${split ? 'Starters' : esc(grp.title)}</th>${grp.labels.map(l => `<th scope="col" class="num">${esc(l)}</th>`).join('')}</tr></thead><tbody>${body}</tbody>${tot}</table></div>
      ${out.length ? `<p class="lb gz-dnp">Did not play: ${out.map(r => esc(r.name)).join(', ')}</p>` : ''}`);
  }
  const STAT_ORDER = {
    basketball: ['fieldGoalPct', 'threePointFieldGoalPct', 'freeThrowPct', 'fieldGoalsMade-fieldGoalsAttempted', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'freeThrowsMade-freeThrowsAttempted', 'totalRebounds', 'offensiveRebounds', 'assists', 'steals', 'blocks', 'turnovers', 'pointsInPaint', 'fastBreakPoints', 'largestLead'],
    football: ['totalYards', 'netPassingYards', 'rushingYards', 'firstDowns', 'thirdDownEff', 'fourthDownEff', 'turnovers', 'totalPenaltiesYards', 'possessionTime'],
    soccer: ['possessionPct', 'totalShots', 'shotsOnTarget', 'wonCorners', 'foulsCommitted', 'yellowCards', 'redCards', 'offsides', 'saves'],
    hockey: ['shotsTotal', 'pp', 'faceoffPercent', 'faceoffsWon', 'hits', 'blockedShots', 'takeaways', 'giveaways', 'penaltyMinutes'],
    baseball: ['runs', 'hits', 'errors', 'homeRuns', 'walks', 'strikeouts', 'leftOnBase'] };
  const STAT_LABEL = { possessionPct: 'Possession', totalShots: 'Shots', shotsOnTarget: 'Shots on target', wonCorners: 'Corners', foulsCommitted: 'Fouls', yellowCards: 'Yellow cards', redCards: 'Red cards', offsides: 'Offsides', saves: 'Saves',
    shotsTotal: 'Shots on goal', faceoffPercent: 'Faceoffs won', faceoffsWon: 'Faceoffs won', hits: 'Hits', blockedShots: 'Blocked shots', penaltyMinutes: 'Penalty minutes', takeaways: 'Takeaways', giveaways: 'Giveaways',
    runs: 'Runs', homeRuns: 'Home runs', walks: 'Walks', strikeouts: 'Strikeouts', errors: 'Errors', leftOnBase: 'Left on base', pp: 'Power plays' };
  const statNum = v => { const s = String(v ?? '').trim(); let m;
    if ((m = /^(\d+):(\d{2})$/.exec(s))) return +m[1] + m[2] / 60;
    if ((m = /^(\d+)\s*[-/]\s*\d+/.exec(s))) return +m[1];
    const n = parseFloat(s.replace('%', '')); return Number.isFinite(n) ? n : null };
  const tidy = l => /^[A-Z0-9 %]+$/.test(l) && l.length > 3 ? l.charAt(0) + l.slice(1).toLowerCase() : l;
  function statsCard(d, hide) {
    if (d.state === 'pre') return '';
    const T = [...d.tstats]; const by = k => T.find(x => x.name === k);
    if (!T.length) return sec('stats', 'Team stats', '', `<p class="gx-none">The game feed has no team stats for this game yet.</p>`);
    if (hide) return sec('stats', 'Team stats', '', hidden('Team stats show who is on top'));
    // hockey: power-play goals out of chances, as one row
    const ppg = by('powerPlayGoals'), ppo = by('powerPlayOpportunities');
    if (ppg && ppo) T.push({ key: 'pp', name: 'pp', label: 'Power plays', a: `${ppg.a}/${ppo.a}`, b: `${ppg.b}/${ppo.b}` });
    const skip = new Set(['powerPlayGoals', 'powerPlayOpportunities', 'powerPlayPct']);
    const order = STAT_ORDER[d.sport] || [], rank = x => { const i = order.indexOf(x.name); return i < 0 ? 99 : i };
    const rows = T.filter(x => !skip.has(x.name) && !(d.sport === 'soccer' && x.name === 'possessionPct')).sort((x, y) => rank(x) - rank(y)).slice(0, 12);
    const poss = d.sport === 'soccer' ? by('possessionPct') : null, pa = statNum(poss?.a), pb = statNum(poss?.b);
    const A = d.a.abbr || d.a.name, B = d.b.abbr || d.b.name;
    // v4: the prototype's stat line: both values at the ends, the stat between, one bar with the first side's share in gold
    const share = (na, nb) => na != null && nb != null && na + nb > 0 ? (na / (na + nb) * 100).toFixed(1) : null;
    const possH = pa != null && pb != null && pa + pb > 0 ? `<div class="gz-sr gz-poss" role="img" aria-label="${esc(`Possession: ${d.a.name} ${Math.round(pa)}%, ${d.b.name} ${Math.round(pb)}%`)}"><b class="num gz-va${pa > pb ? ' hi' : ''}" aria-hidden="true">${Math.round(pa)}%</b><span class="gz-sl" aria-hidden="true">Possession</span><b class="num gz-vb${pb > pa ? ' hi' : ''}" aria-hidden="true">${Math.round(pb)}%</b><span class="gz-sb" aria-hidden="true"><i style="width:${share(pa, pb)}%"></i></span></div>` : '';
    // a percentage is drawn on its own 0 to 100 scale; anything else against the larger of the two
    const list = rows.map(x => { const na = statNum(x.a), nb = statNum(x.b), sh = share(na, nb), label = STAT_LABEL[x.name] || tidy(x.label);
      const lead = na != null && nb != null && na !== nb ? (na > nb ? 'a' : 'b') : '';
      return `<li class="gz-sr"><span class="sr-only">${esc(`${label}: ${A} ${x.a}, ${B} ${x.b}`)}</span><b class="num gz-va${lead === 'a' ? ' hi' : ''}" aria-hidden="true">${esc(x.a)}</b><span class="gz-sl" aria-hidden="true">${esc(label)}</span><b class="num gz-vb${lead === 'b' ? ' hi' : ''}" aria-hidden="true">${esc(x.b)}</b>${sh != null ? `<span class="gz-sb" aria-hidden="true"><i style="width:${sh}%"></i></span>` : ''}</li>` }).join('');
    return sec('stats', 'Team stats', `<span class="gz-key"><i class="a"></i>${esc(A)}</span><span class="gz-key"><i class="b"></i>${esc(B)}</span>`, `${possH}<ul class="gz-stl">${list}</ul>`);
  }
  function leadersCard(d, hide) {
    if (d.state === 'pre' || !BOX_SPORTS.has(d.sport)) return '';
    const cats = [...new Set([...d.leaders.a, ...d.leaders.b].map(l => l.cat))].slice(0, 6); if (!cats.length) return '';
    if (hide) return sec('lead', 'Game leaders', '', hidden('The leaders show who is playing well'));
    const one = (t, l) => l ? `<span class="gz-lp">${crest(t, 'gx-crest sm')}<span><b>${pname(l.name, l.cat)}</b><span class="num">${esc(l.val)}</span></span></span>` : '<span class="gz-lp lb">–</span>';
    return sec('lead', 'Game leaders', '', `<div class="gz-lds">${cats.map(c => `<div class="gz-ld"><h4>${esc(c)}</h4>${one(d.a, d.leaders.a.find(l => l.cat === c))}${one(d.b, d.leaders.b.find(l => l.cat === c))}</div>`).join('')}</div>`);
  }
  function goalsCard(d, hide) {
    if (d.sport !== 'hockey' || d.state === 'pre') return '';
    const gs = d.plays.filter(p => p.kind === 'score'); if (!gs.length || !d.scoreOk) return '';
    if (hide) return sec('goals', 'Scoring summary', '', hidden('The scoring summary lists every goal'));
    const tag = p => /power/i.test(p.strength) ? ['PP', 'Power-play goal'] : /short/i.test(p.strength) ? ['SH', 'Short-handed goal'] : /empty/i.test(p.strength) ? ['EN', 'Empty-net goal'] : null;
    const pers = Math.max(d.periods || 0, ...gs.map(p => p.period || 0));
    const per = n => { const xs = gs.filter(p => p.period === n); return `<li class="gz-per"><h4>${esc(perName(d, n).replace(/^./, c => c.toUpperCase()))}</h4>${xs.length ? `<ol class="gz-gls">${xs.map(p => { const t = sideOf(d, p.team), tg = tag(p);
      return `<li class="gz-gl"><span class="num gz-gt">${esc(p.clock)}</span>${t ? crest(t, 'gx-crest sm') : '<span class="gx-crest sm"></span>'}<span class="gz-gw"><b>${esc(p.who || p.text)}</b>${p.who ? `<small>${p.assists.length ? `Assists: ${esc(p.assists.join(', '))}` : 'Unassisted'}</small>` : ''}</span>${tg ? `<abbr class="gz-tag" title="${tg[1]}">${tg[0]}</abbr><span class="sr-only">, ${tg[1].toLowerCase()}</span>` : ''}<b class="num gz-gs">${p.a}–${p.b}</b></li>` }).join('')}</ol>` : '<p class="lb gz-ng">No goals</p>'}</li>` };
    return sec('goals', 'Scoring summary', `${gs.length} goal${gs.length === 1 ? '' : 's'}`, `<ol class="gz-pers">${Array.from({ length: pers }, (_, i) => per(i + 1)).join('')}</ol>`);
  }

  /* ---------- the sheet ---------- */
  const host = document.createElement('div'); host.id = 'flMC'; host.className = 'gx'; host.hidden = true;
  host.innerHTML = `<div class="gx-scrim" data-gx="close"></div><section class="gx-sheet" role="dialog" aria-modal="true" aria-labelledby="gxTitle" tabindex="-1"></section><div class="sr-only" id="gxSay" aria-live="polite" aria-atomic="true"></div>`;
  document.body.appendChild(host);
  const sheet = host.querySelector('.gx-sheet');

  // what is happening now, for the header that stays on screen: who has the ball, down and distance, and the latest play
  function now(g, d, hide) {
    const state = d?.state || g.state; if (state !== 'in' || hide) return { poss: '', line: '' };
    const sit = d?.sit || g.sit, last = sit?.last || [...(d?.plays || [])].reverse().find(p => p.text && p.kind !== 'period')?.text || '';
    const bits = [sit?.red ? 'Red zone' : '', sit?.text || ''].filter(Boolean).join(' · ');
    return { poss: sit?.poss || '', line: [bits, last].filter(Boolean).join(' · ') };
  }
  const TABS = [['stats', 'Team stats'], ['tl', 'Timeline'], ['info', 'Match info'], ['teams', 'Teams'], ['box', 'Box score']];
  /* v4 (round v4, the prototype's Match Centre): a title bar (the competition, Share and "All games"), then the stadium
     hero (.fl-photo-hero, rd-base.css): the competition and LIVE · clock in small capitals, the duel (big crests, team
     names, the score with a gold colon or the start time, "In play" / "Full time" / the reader's own time zone), the
     real Follow game and Hide score buttons, Floodlight's pick and the latest play. */
  // the reader's own zone in words: "Eastern time", "Central European time" (Intl, no table of zones)
  const zoneWords = dt => { try { const z = new Intl.DateTimeFormat([], { timeZoneName: 'long' }).formatToParts(dt).find(x => x.type === 'timeZoneName')?.value || '';
    return z.replace(/\b(Standard|Daylight|Summer)\s+/i, '').replace(/\bTime$/, 'time') || 'Local time' } catch { return 'Local time' } };
  function head(g, d, hide) {
    const a = d?.a || g.a, b = d?.b || g.b, state = d?.state || g.state, live = state === 'in', N = now(g, d, hide), when = d?.date || g.date;
    const has = t => N.poss && String(t.id) === N.poss ? `<span class="gx-poss" title="Has the ball"><i aria-hidden="true"></i><span class="sr-only">has the ball</span></span>` : '';
    const sc = t => `<b class="gx-sc num">${hide ? '<span aria-hidden="true">–</span><span class="sr-only">Score hidden by spoiler-free mode</span>' : esc(t.score)}</b>`;
    const status = state === 'pre' ? `${day(when)} · ${hm(when)}` : hide ? (live ? 'In play' : 'Finished') : (d?.detail || g.clock || '');
    // each sport's own wording (Q4 · 4:12, HT, 67', Top 7th, Final · OT), the same as the Live rows
    const shown = state === 'pre' || hide ? status : (window.flLive?.statusOf?.({ ...g, state, clock: d?.detail || g.clock || '', final: d?.detail || g.final || '', note: state === 'post' ? '' : g.note })?.t || status);
    const lg = g.lgName || g.short || '';
    const top = live ? `Live · ${shown}` : state === 'post' ? (hide ? 'Finished' : shown || 'Final') : `Upcoming · ${day(when)}`;
    const under = state === 'pre' ? zoneWords(when) : live ? 'In play' : 'Full time';
    const ha = (t, k) => (d ? t.home : (g.sport === 'soccer' || g.sport === 'tennis') === (k === 'a')) ? 'Home' : 'Away';
    const side = (t, k) => `<span class="gz-side">${crest(t, 'gx-crest gz-crest')}<span class="gz-tn"><span class="gx-full">${esc(t.full || t.name)}</span><span class="gx-short">${esc(t.name || t.full)}</span>${has(t)}</span><small class="gz-ha">${ha(t, k)}${t.record ? ` · <span class="num">${esc(t.record)}</span>` : ''}</small></span>`;
    const said = state === 'pre' ? `${a.full || a.name} v ${b.full || b.name}, ${status}` : hide ? `${a.full || a.name} v ${b.full || b.name}, score hidden by spoiler-free mode, ${status}` : `${a.full || a.name} ${a.score}, ${b.full || b.name} ${b.score}, ${state === 'post' ? 'final' : clockWords({ sport: g.sport, detail: status }) || status}`;
    const watching = window.flHome?.watching?.(g.key);
    const follow = window.flHome && state !== 'post' ? `<button type="button" class="gz-glass" data-gx="watch" aria-pressed="${!!watching}" aria-label="${watching ? `Following ${esc(a.full || a.name)} v ${esc(b.full || b.name)}. Stop following` : `Follow game: ${esc(a.full || a.name)} v ${esc(b.full || b.name)}`}"><span aria-hidden="true">${watching ? '★' : '☆'}</span> ${watching ? 'Following' : 'Follow game'}</button>` : '';
    const reveal = state === 'pre' ? '' : `<button type="button" class="gz-glass" data-gx="${hide ? 'reveal' : 'hide'}" aria-label="${esc(`${hide ? 'Reveal score' : 'Hide score'}: ${a.full || a.name} v ${b.full || b.name}`)}">${hide ? 'Reveal score' : 'Hide score'}</button>`;
    return `<div class="gz-bar" data-gxk="bar"><p class="gz-h1">${esc(lg || 'Match Centre')}</p><span class="gx-tools">${window.flShare ? `<button type="button" class="bt ghost gx-share" data-gx="share">${window.flShare.ICON}<span class="gx-tl">Share</span></button>` : ''}<button type="button" class="bt ghost gz-all" data-gx="close" aria-label="All games: close the Match Centre">All games</button></span></div>
      <section class="fl-photo-hero gz-hero${live ? ' is-live' : ''}" data-gxk="head" aria-labelledby="gxTitle" style="${(window.flGameColours || window.flTeamColours)?.({ hc: a.color, ac: b.color }) || ''}">
        <p class="gz-top"><span>${esc(lg)}</span>${lg ? '<span aria-hidden="true">/</span>' : ''}<span class="${live ? 'on' : ''}">${esc(top)}</span></p>
        <h2 class="gx-title gz-duel" id="gxTitle" tabindex="-1"><span class="sr-only">${esc(said)}</span><span class="gz-tv" aria-hidden="true">${side(a, 'a')}
          <span class="gx-mid gz-mid">${state === 'pre' ? `<b class="gz-time num">${esc(hm(when))}</b>` : `<span class="gz-score">${sc(a)}<i class="gz-colon">:</i>${sc(b)}</span>`}<small>${esc(under)}</small></span>
          ${side(b, 'b')}</span></h2>
        <p class="gz-kick">${[d?.venue || g.venue, state === 'pre' ? '' : `${day(when)} · ${hm(when)}`].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}</p>
        ${follow || reveal ? `<div class="gz-acts">${follow}${reveal}</div>` : ''}
        ${leanStrip(g, d, hide)}
        ${N.line ? `<p class="gx-now"><span class="lb">Latest</span> ${esc(N.line.slice(0, 220))}</p>` : ''}
      </section>`;
  }
  // the period line score (Q1 … Q4 · T, or R H E for baseball), for the Box score tab
  function lineScore(d, hide) {
    if (!d || hide || d.state === 'pre' || d.periods < 1 || d.periods > 15) return '';
    const rhe = d.rhe && d.rhe.a?.[1] != null && d.rhe.b?.[1] != null ? d.rhe : null;
    return `<div class="tbx-wrap gz-boxw gz-linew" tabindex="0" role="region" aria-label="Score by period"><table class="gx-lines gz-lines"><thead><tr><th scope="col">Team</th>${Array.from({ length: d.periods }, (_, i) => `<th scope="col" class="num">${perShort(d, i + 1)}</th>`).join('')}${rhe ? '<th scope="col" class="num">R</th><th scope="col" class="num">H</th><th scope="col" class="num">E</th>' : '<th scope="col" class="num">Total</th>'}</tr></thead>
      <tbody>${[d.a, d.b].map(t => `<tr><th scope="row">${crest(t, 'gx-crest sm')}<span>${esc(t.name || t.abbr)}</span></th>${Array.from({ length: d.periods }, (_, i) => `<td class="num">${esc(t.lines[i] ?? '–')}</td>`).join('')}${rhe ? [0, 1, 2].map(i => `<td class="num">${i ? esc(rhe[t === d.a ? 'a' : 'b']?.[i] ?? '–') : `<b>${esc(t.score)}</b>`}</td>`).join('') : `<td class="num"><b>${esc(t.score)}</b></td>`}</tr>`).join('')}</tbody></table></div>`;
  }
  // "National TV: USA Network, Telemundo · Streaming: Peacock" (US listing)
  function watchLine(g, d) {
    const w = d?.watch || g.watch;
    if (!w) { const tv = d?.tv?.length ? d.tv : g.tv ? [g.tv] : []; return tv.join(', ') }
    return [['national', 'National TV'], ['local', 'Local TV'], ['streaming', 'Streaming'], ['other', 'Also listed']].filter(([k]) => w[k]?.length).map(([k, l]) => `${l}: ${w[k].slice(0, 3).join(', ')}`).join(' · ');
  }
  function startCard(g, d) {
    const when = d?.date || g.date, tv = watchLine(g, d), venue = d?.venue || g.venue;
    return `<section class="card gx-card gx-start" id="gxs-start" data-gxk="start" aria-labelledby="gxStartH"><div class="sec-h"><h3 id="gxStartH">Before the start</h3></div>
      <dl class="gx-facts"><div><dt>Starts</dt><dd>${esc(day(when))}, ${esc(hm(when))} <span class="gx-cd num" data-gxto="${+when}">${esc(until(+when))}</span></dd></div>
      ${venue ? `<div><dt>Venue</dt><dd>${esc(venue)}</dd></div>` : ''}${tv ? `<div><dt>Watch</dt><dd>${esc(tv)} <span class="lb">(US listing)</span></dd></div>` : ''}</dl>
      <p class="lb">The score, momentum and key moments appear here once it starts.</p></section>`;
  }
  // Match info (v4 tab): what, when and where, from the game feed; the prices, pick and form follow it in the same tab
  function infoCard(g, d) {
    const when = d?.date || g.date, tv = watchLine(g, d), venue = d?.venue || g.venue, st = d?.state || g.state;
    const res = st === 'post' ? (window.flLive?.statusOf?.({ ...g, state: 'post', final: d?.detail || g.final || '' })?.t || 'Final') : st === 'in' ? 'In play' : '';
    return `<section class="card gx-card gz-info" id="gxs-info" data-gxk="info" aria-labelledby="gxInfoH"><div class="sec-h"><h3 id="gxInfoH">Match info</h3></div>
      <dl class="gx-facts"><div><dt>Match</dt><dd>${esc(`${g.a?.full || g.a?.name || ''} v ${g.b?.full || g.b?.name || ''}`)}</dd></div>
      ${g.lgName || g.short ? `<div><dt>Competition</dt><dd>${esc(g.lgName || g.short)}</dd></div>` : ''}
      <div><dt>Date</dt><dd>${esc(day(when))} · ${esc(hm(when))}</dd></div>${res ? `<div><dt>Status</dt><dd>${esc(spoil(g.key) ? (st === 'in' ? 'In play' : 'Finished') : res)}</dd></div>` : ''}
      ${venue ? `<div><dt>Venue</dt><dd>${esc(venue)}</dd></div>` : ''}${d?.crowd ? `<div><dt>Attendance</dt><dd class="num">${esc(d.crowd.toLocaleString())}</dd></div>` : ''}
      ${tv ? `<div><dt>Watch</dt><dd>${esc(tv)} <span class="lb">(US listing)</span></dd></div>` : ''}</dl></section>`;
  }
  // Teams (v4 tab): each side as the prototype's row (crest, name, "Team page"), with the real follow switch beside it
  function teamsCard(g, d) {
    const rows = [['a', g.a, d?.a], ['b', g.b, d?.b]].map(([k, t, x]) => { const T = { ...t, ...(x || {}) }, full = T.full || T.name, on = !!window.flHome?.following?.(g, t);
      const fol = window.flHome?.follow ? `<button type="button" class="cx sm gz-tfol" data-gx="follow" data-side="${k}" aria-pressed="${on}" aria-label="${on ? `Following ${esc(full)}. Stop following` : `Follow ${esc(full)}`}">${ic('star', 14)}${on ? 'Following' : 'Follow'}</button>` : '';
      return `<li class="gz-team"><button type="button" class="gz-trow" data-gzteam-open="${k}">${crest(T, 'gx-crest gz-tcrest')}<span><b>${esc(full)}</b><small>${esc([g.lgName || g.short, T.record].filter(Boolean).join(' · ') || 'Team page')}</small></span><span class="gz-tgo" aria-hidden="true">${ic('right', 16)}</span></button>${fol}</li>` }).join('');
    return `<section class="card gx-card gx-follow" id="gxs-teams" data-gxk="teams" aria-labelledby="gxTeamsH"><div class="sec-h"><h3 id="gxTeamsH">Teams</h3></div><ul class="gz-teams">${rows}</ul></section>`;
  }
  /* ---------- a team's page (v4, the prototype's team view) ----------
     Opened from the Teams tab: the crest, the name and competition, the team's fixtures from its own ESPN schedule (the
     last results and the next games), and player research rows for the players this game's feed lists for the team
     (each opens the player in the Lab when the Lab covers the league). Nothing is invented: a schedule that does not
     load says so in one line. */
  const TS = new Map();   // `${path}|${team id}` → { at, list, err, busy }
  function loadSched(g, t) {
    const k = `${g.path}|${t.id}`, e = TS.get(k) || {}; if (e.busy || (e.list && Date.now() - e.at < 10 * 60e3)) return; e.busy = true; e.err = ''; TS.set(k, e);
    timeout(fetch(`${ESPN}${g.path}/teams/${encodeURIComponent(t.id)}/schedule`).then(r => { if (!r.ok) throw new Error('bad'); return r.json() }), 12000)
      .then(raw => { e.list = (raw.events || []).map(ev => { const c = ev.competitions?.[0] || {}, cs = c.competitors || [], stt = c.status?.type || ev.status?.type || {};
        const one = x => ({ id: String(x?.team?.id || ''), name: x?.team?.shortDisplayName || x?.team?.displayName || '', full: x?.team?.displayName || '', abbr: x?.team?.abbreviation || '', logo: x?.team?.logos?.[0]?.href || x?.team?.logo || '',
          score: x?.score == null ? '' : typeof x.score === 'object' ? (x.score.displayValue ?? x.score.value ?? '') : String(x.score), winner: !!x?.winner, home: x?.homeAway === 'home' });
        const home = one(cs.find(x => x.homeAway === 'home') || cs[0]), away = one(cs.find(x => x.homeAway === 'away') || cs[1]), us = g.sport !== 'soccer';
        return { id: String(ev.id || ''), date: new Date(ev.date || c.date), state: stt.state || (stt.completed ? 'post' : 'pre'), detail: stt.shortDetail || stt.detail || '', a: us ? away : home, b: us ? home : away } }).filter(x => x.a.name && x.b.name && !isNaN(x.date)); e.at = Date.now() })
      .catch(() => { e.err = 'The team’s schedule didn’t load. Our source isn’t answering right now.' })
      .finally(() => { e.busy = false; if (M.team) paint() });
  }
  function teamPage(g, d, hide) {
    const k = M.team, t = { ...(g[k] || {}), ...(d?.[k] || {}) }, full = t.full || t.name, lg = g.lgName || g.short || '';
    const e = TS.get(`${g.path}|${t.id}`) || {}; if (!e.list && !e.busy && !e.err && t.id) loadSched(g, t);
    const fx = f => { const live = f.state === 'in', pre = f.state === 'pre', inHub = (window.flHub?.games() || []).some(x => x.sport === g.sport && String(x.id) === f.id);
      const shown = pre ? `${day(f.date)} · ${hm(f.date)}` : (window.flLive?.statusOf?.({ sport: g.sport, state: f.state, clock: f.detail, final: f.detail, date: f.date })?.t || f.detail);
      const line = x => `<span class="gz-fl${f.state === 'post' && !x.winner && (f.a.winner || f.b.winner) ? ' lose' : ''}">${crest(x, 'gx-crest sm')}<span>${esc(x.name)}</span><b class="num">${pre || hide ? '' : esc(x.score)}</b></span>`;
      const inner = `<span class="gz-fh"><small>${esc(lg)}</small><small class="${live ? 'on' : ''}">${live ? '● ' : ''}${esc(shown)}</small></span>${line(f.a)}${line(f.b)}`;
      return inHub ? `<button type="button" class="gz-fx" data-gzfx="${esc(f.id)}" aria-label="${esc(`${f.a.full || f.a.name} v ${f.b.full || f.b.name}, ${shown}. Open in Match Centre`)}">${inner}</button>` : `<div class="gz-fx">${inner}</div>` };
    const now = Date.now(), list = (e.list || []).slice().sort((x, y) => x.date - y.date), past = list.filter(f => f.state === 'post').slice(-5).reverse(), next = list.filter(f => f.state === 'in' || (f.state === 'pre' && f.date > now - 6 * 36e5)).slice(0, 5);
    const fixtures = e.err ? (window.flFeeds?.inline ? window.flFeeds.inline(e.err, 'data-gx="team-retry"') : `<p class="gz-note">${esc(e.err)}</p>`)
      : !e.list ? `<div class="gz-wait" aria-hidden="true"><div class="skl" style="height:64px"></div><div class="skl" style="height:64px"></div></div><p class="sr-only" role="status">Loading the schedule…</p>`
      : !list.length ? '<p class="gz-note">The team’s schedule lists no games right now.</p>'
      : `${next.length ? `<h3 class="gz-sub">Next</h3><div class="gz-fxs">${next.map(fx).join('')}</div>` : ''}${past.length ? `<h3 class="gz-sub">Recent results</h3><div class="gz-fxs">${past.map(fx).join('')}</div>` : ''}`;
    // players: this game's box score for the team (who played), else its lineup or starters, else its injury report
    const lab = labOf(g), box = d?.box?.[k], seen = new Set();
    let people = [];
    if (box) for (const grp of box) for (const r of grp.rows) if (!r.dnp && !seen.has(r.name)) { seen.add(r.name); people.push({ name: r.name, pos: r.pos, note: grp.title === 'Players' ? '' : grp.title }) }
    if (!people.length && d?.xi?.[k]) people = d.xi[k].start.map(p => ({ name: p.name, pos: p.pos || '', note: 'Starting eleven' }));
    if (!people.length && d?.five?.[k]) people = d.five[k].start.map(p => ({ name: p.name, pos: p.pos, note: 'Starter' }));
    people = people.slice(0, 12);
    const ini = n => window.flTeamMark ? window.flTeamMark({ name: n }) : String(n).slice(0, 2).toUpperCase();
    const prow = p => `<li class="gz-pr"><span class="gz-av" aria-hidden="true">${esc(ini(p.name))}</span><span class="gz-pn2">${lab ? pname(p.name) : `<b>${esc(p.name)}</b>`}<small>${esc([p.pos, p.note].filter(Boolean).join(' · '))}</small></span>${lab ? '<span class="gz-tgo" aria-hidden="true">›</span>' : ''}</li>`;
    const players = people.length ? `<section class="gz-card-tabs gz-tcard" aria-labelledby="gzPlH"><div class="gz-sech"><h2 id="gzPlH">Player research</h2>${lab ? '<span class="lb">Opens each player in the Lab</span>' : ''}</div><ul class="gz-prs">${people.map(prow).join('')}</ul></section>` : '';
    return `<div class="gx-body"><div class="gz-page"><div class="gz-bar" data-gxk="bar"><p class="gz-h1">${esc(full)}</p><span class="gx-tools"><button type="button" class="bt ghost gz-all" data-gx="team-back">Match centre</button></span></div>
      <section class="gz-card-tabs gz-tcard" aria-labelledby="gxTitle"><div class="gz-thead">${crest(t, 'gx-crest gz-crest')}<div><h2 class="gx-title" id="gxTitle" tabindex="-1">${esc(t.name || full)}</h2><small>${esc([lg, t.record].filter(Boolean).join(' · '))}</small></div>${window.flHome?.follow ? `<button type="button" class="cx sm gz-tfol" data-gx="follow" data-side="${k}" aria-pressed="${!!window.flHome.following?.(g, g[k])}">${ic('star', 14)}${window.flHome.following?.(g, g[k]) ? 'Following' : 'Follow'}</button>` : ''}</div>
        <p class="gz-fxlab">Fixtures</p>${fixtures}</section>${players}</div></div>`;
  }
  function paint() {
    const g = M.g; if (!g || host.hidden) return;
    const d = M.d, hide = spoil(g.key), live = (d?.state || g.state) === 'in';
    const act = sheet.contains(document.activeElement) ? document.activeElement : null, keepSel = act?.id === 'gxTitle' ? '#gxTitle' : act ? ['data-gx', 'data-gxplay', 'data-gxmode', 'data-gxflow', 'data-gxgo', 'data-gztab', 'data-gzteam-open', 'data-gzteam', 'data-gzcat'].map(k => act.hasAttribute(k) ? `[${k}${act.getAttribute(k) ? `="${CSS.escape(act.getAttribute(k))}"` : ''}]` : '').find(Boolean) : null;
    const scroll = sheet.querySelector('.gx-body')?.scrollTop || 0;
    const fresh = M.gone ? `<p class="gx-fresh gx-gone" data-gxk="gone" role="alert"><span class="pd-dot warn" aria-hidden="true"></span><b>This match is no longer available.</b><span class="lb">The provider has taken it off the schedule.${M.d ? ' What loaded last is shown below.' : ''}</span></p>`
      : `<p class="gx-fresh" data-gxk="fresh">${M.err && !M.d && g.state === 'pre' ? `<span class="pd-dot" aria-hidden="true"></span><b>From the scoreboard</b><span class="lb">The game’s own feed has not opened yet.</span>` : M.err ? `<span class="pd-dot warn" aria-hidden="true"></span><b>${esc(M.err)}</b>${M.at ? ` <span class="lb">Showing what loaded <time data-gxago="${M.at}">${ago(M.at)}</time>.</span>` : ''}${M.d ? ' <button type="button" class="bt sm" data-gx="retry">Try again</button>' : ''}`
      : M.at ? `<span class="pd-dot" aria-hidden="true"></span><b>Updated <time data-gxago="${M.at}">${ago(M.at)}</time></b><button type="button" class="gx-src-b" data-gxsrc aria-expanded="${!!M.srcOpen}" aria-controls="gxSrc" aria-label="About this feed" title="About this feed">${ic('help', 16)}</button><span class="lb gx-src" id="gxSrc"${M.srcOpen ? '' : ' hidden'}>Source: ESPN game feed. ${live ? 'Checked every 20 seconds while the game is live; the feed can run behind the broadcast.' : 'Checked again every 90 seconds.'}</span>`
      : `<span class="pd-spin" aria-hidden="true"></span><b>Loading the game feed…</b>`}</p>`;
    /* v4: one card of tabs (Team stats · Timeline · Match info · Teams · Box score), as the prototype; every section the
       feed answers sits in one of them and nothing is filled in. A tab with nothing yet says so in one plain line. */
    const st = d?.state || g.state, pre = st === 'pre', post = st === 'post';
    if (!M.tab || !TABS.some(([k]) => k === M.tab)) M.tab = pre ? 'info' : 'stats';
    const note = t => `<p class="gz-note">${t}</p>`;
    let panes;
    if (!d) {
      // the detail feed has not answered: what the scoreboard knows, the skeleton, or the failure, in every tab
      const wait = !d && M.err && g.state === 'pre' ? `${startCard(g, null)}${predBlock(g, null, hide)}<p class="gx-none" data-gxk="err">Lineups, injuries, prices and form appear once the game’s detail feed opens, usually a day or two before the start. <button type="button" class="lk" data-gx="retry">Check again</button></p>`
        : M.err ? `<div class="emp" data-gxk="err">${ic('help', 28)}<b>The detail for this game did not load</b><p>${esc(M.err)} The score above is from the scoreboard and is still current.</p><button type="button" class="bt" data-gx="retry">Try again</button></div>`
        : `<div class="gz-wait" data-gxk="wait" aria-hidden="true"><div class="skl" style="height:28px"></div><div class="skl" style="height:28px"></div><div class="skl" style="height:28px"></div></div>`;
      panes = Object.fromEntries(TABS.map(([k]) => [k, wait]));
    } else {
      const rc = hide || pre ? [] : recap(d), L = lineups(d), F = formBlock(d, hide), P = predBlock(g, d, hide);
      const xiName = d.xi.a || d.xi.b ? (pre ? 'Expected lineups' : 'Lineups') : d.five.a || d.five.b ? 'Starters' : pre ? 'Injury report and players to watch' : 'Leaders';
      const recapCard = pre ? '' : `<section class="card gx-card" id="gxs-recap" data-gxk="recap" aria-labelledby="gxRecapH"><div class="sec-h"><h3 id="gxRecapH">${post ? 'Full recap' : 'Catch me up'}</h3><span class="lb">Counted from the plays</span></div>
            ${hide ? hidden('The recap says who is winning') : rc.length ? `<ul class="gx-recap">${rc.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="gx-none">Nothing to count yet.</p>'}</section>`;
      const flowCard = pre ? '' : `<section class="card gx-card" id="gxs-flow" data-gxk="flow" aria-labelledby="gxFlowH"><div class="sec-h"><h3 id="gxFlowH">Game flow</h3><span class="lb">${d.scoreOk && d.pts.length > 1 && !hide ? `${d.changes} lead change${d.changes === 1 ? '' : 's'}` : ''}</span></div>${flow(d, hide)}</section>`;
      const tlCard = pre ? '' : `<section class="card gx-card" id="gxs-tl" data-gxk="tl" aria-labelledby="gxTlH"><div class="sec-h"><h3 id="gxTlH">Timeline</h3><span class="lb">Newest first</span></div>${timeline(d, hide)}</section>`;
      const xiCard = L ? `<section class="card gx-card" id="gxs-xi" data-gxk="xi" aria-labelledby="gxXiH"><div class="sec-h"><h3 id="gxXiH">${xiName}</h3></div>${L}</section>` : '';
      const formCard = F ? `<section class="card gx-card" id="gxs-form" data-gxk="form" aria-labelledby="gxFormH"><div class="sec-h"><h3 id="gxFormH">Form</h3><span class="lb">Recent results and previous meetings</span></div>${F}</section>` : '';
      const lines = lineScore(d, hide), box = boxCard(d, hide);
      panes = {
        stats: pre ? note('Match statistics appear after the start.') : `${statsCard(d, hide)}${leadersCard(d, hide)}`,
        tl: pre ? note('The timeline starts with the first play.') : `${recapCard}${goalsCard(d, hide)}${tlCard}${flowCard}`,
        info: `${pre ? startCard(g, d) : infoCard(g, d)}${P}${prices(d, hide)}${movement(g, d, hide)}${formCard}`,
        teams: `${teamsCard(g, d)}${xiCard}`,
        box: pre ? note('Box score available after the start.') : hide && !box ? hidden('The score by period shows how the game went') : lines || box ? `${lines ? `<section class="card gx-card" id="gxs-lines" data-gxk="lines" aria-labelledby="gxLinesH"><div class="sec-h"><h3 id="gxLinesH">Score by period</h3></div>${lines}</section>` : ''}${box}` : note('The game feed has no box score for this game.')
      };
    }
    const tabs = `<div class="gz-tabs" role="tablist" aria-label="Match Centre sections">${TABS.map(([k, l]) => `<button type="button" role="tab" id="gzt-${k}" aria-controls="gzp-${k}" aria-selected="${M.tab === k}" tabindex="${M.tab === k ? 0 : -1}" data-gztab="${k}">${l}</button>`).join('')}</div>`;
    const card = `<section class="gz-card-tabs" data-gxk="tabs">${tabs}${TABS.map(([k]) => `<div class="gz-pane" role="tabpanel" id="gzp-${k}" aria-labelledby="gzt-${k}" tabindex="0"${M.tab === k ? '' : ' hidden'}>${panes[k]}</div>`).join('')}</section>`;
    let html = `<div class="gx-body" aria-busy="${M.loading && !d}"><div class="gz-page">${head(g, d, hide)}${card}${fresh}
      <footer class="gx-foot" data-gxk="foot"><button type="button" class="bt ghost" data-gx="full" aria-label="Open full match page: ${esc(`${g.a?.full || g.a?.name || ''} v ${g.b?.full || g.b?.name || ''}`)}">Open full match page${ic('arrow', 16)}</button>
        <label class="gx-all" for="gxAll"><input class="sw" type="checkbox" role="switch" id="gxAll" data-gx="all" aria-label="Spoiler-free: hide every score until I reveal it" ${SP.all ? 'checked' : ''}> Spoiler-free: hide every score until I reveal it</label></footer></div></div>`;
    if (M.team) html = teamPage(g, d, hide);
    // every refresh changes only what moved, so the buttons, switch and headings a reader is on stay the same elements
    if (window.flMorph) window.flMorph(sheet, html.replace(/<h3 id="/g, '<h3 tabindex="-1" id="'));
    else { sheet.innerHTML = html; const bodyEl = sheet.querySelector('.gx-body'); if (bodyEl) bodyEl.scrollTop = scroll }
    // the selected tab stays inside the strip when the strip scrolls (a phone)
    const onTab = sheet.querySelector('.gz-tabs [aria-selected="true"]'), strip = onTab?.parentElement;
    if (strip && (onTab.offsetLeft < strip.scrollLeft || onTab.offsetLeft + onTab.offsetWidth > strip.scrollLeft + strip.clientWidth)) strip.scrollLeft = Math.max(0, onTab.offsetLeft - 16);
    if (keepSel && !sheet.contains(document.activeElement)) { const k = sheet.querySelector(keepSel); if (k && keepSel === '#gxTitle') k.setAttribute('tabindex', '-1'); k?.focus({ preventScroll: true }) }
    spy();
  }
  /* The header stays on screen. Once the body is scrolled it tightens (the period table and venue line fold away), and
     the section bar marks the section in view. */
  function spy() {
    const b = sheet.querySelector('.gx-body'), nav = sheet.querySelector('.gx-nav'); if (!b) return;
    sheet.classList.toggle('gx-tight', b.scrollTop > 90);
    if (!nav) return;
    const top = b.getBoundingClientRect().top + 24, secs = [...b.querySelectorAll('[id^="gxs-"]')];
    let cur = secs[0]; for (const el of secs) if (el.getBoundingClientRect().top <= top) cur = el;
    if (b.scrollTop + b.clientHeight >= b.scrollHeight - 4) cur = secs.reduce((x, el) => el.getBoundingClientRect().top < b.getBoundingClientRect().bottom ? el : x, cur);
    nav.querySelectorAll('[data-gxgo]').forEach(a => { const on = cur && a.dataset.gxgo === cur.id.slice(4); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current') });
    const on = nav.querySelector('[aria-current]'), ul = nav.querySelector('ul');
    if (on && ul && (on.offsetLeft < ul.scrollLeft || on.offsetLeft + on.offsetWidth > ul.scrollLeft + ul.clientWidth)) ul.scrollLeft = on.offsetLeft - 16;
    edges(nav);
  }
  // which side of the section bar has more sections out of view (for its edge fade)
  function edges(nav) { const ul = nav?.querySelector('ul'); if (!ul) return; nav.classList.toggle('more-l', ul.scrollLeft > 2); nav.classList.toggle('more-r', ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 2) }
  let spyF = 0;
  sheet.addEventListener('scroll', ev => { if (ev.target.parentElement?.classList?.contains('gx-nav')) edges(ev.target.parentElement) }, true);
  sheet.addEventListener('scroll', ev => { if (!ev.target.classList?.contains('gx-body') || spyF) return; spyF = requestAnimationFrame(() => { spyF = 0; spy() }) }, true);
  // a section link scrolls the body to that section and moves focus to its heading, so the keyboard and the reader follow
  // the feed's source and timing sit behind an info button beside "Updated" (v3 fix round, simplification rec 14)
  sheet.addEventListener('click', ev => { const b = ev.target.closest('[data-gxsrc]'); if (!b) return; M.srcOpen = !M.srcOpen; b.setAttribute('aria-expanded', M.srcOpen); const t = sheet.querySelector('#gxSrc'); if (t) t.hidden = !M.srcOpen });
  sheet.addEventListener('click', ev => {
    const a = ev.target.closest('[data-gxgo]'); if (!a) return; ev.preventDefault();
    const b = sheet.querySelector('.gx-body'), el = sheet.querySelector('#gxs-' + a.dataset.gxgo); if (!b || !el) return;
    b.scrollTo({ top: Math.max(0, b.scrollTop + el.getBoundingClientRect().top - b.getBoundingClientRect().top - 12), behavior: root.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const h = el.querySelector('h3') || el; if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true });
  });
  /* What a screen reader hears while the game is open: a score change or the final whistle, once, and nothing when
     the score is hidden. The "Updated" line no longer speaks on every refresh. */
  // one sentence: who leads, the score, and when. "Goal. Arsenal leads Manchester City, 2–1, 67th minute."
  const nth = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  function standing(d) {
    const a = d.a, b = d.b, x = +a.score, y = +b.score;
    return x === y ? `${a.full || a.name} and ${b.full || b.name} level at ${x}–${y}` : x > y ? `${a.full || a.name} lead${/s$/.test(a.full || a.name) ? '' : 's'} ${b.full || b.name}, ${x}–${y}` : `${b.full || b.name} lead${/s$/.test(b.full || b.name) ? '' : 's'} ${a.full || a.name}, ${y}–${x}`;
  }
  function clockWords(d) {
    const c = String(d.detail || M.g?.clock || '').trim(), m = /^(\d+)'(?:\+(\d+)')?$/.exec(c);
    if (d.sport === 'soccer' && m) return `${nth(+m[1])} minute${m[2] ? ` plus ${m[2]}` : ''}`;
    if (/^HT$|half/i.test(c)) return 'half time';
    return c.replace(/\bQ(\d)\b/, (_, n) => `${nth(+n)} quarter`).replace(/\bP(\d)\b/, (_, n) => `${nth(+n)} period`).replace(/\bOT\b/, 'overtime');
  }
  function spoken(prev, d) {
    const scoreWord = { soccer: 'Goal', hockey: 'Goal', football: 'Score', basketball: 'Score', baseball: 'Run scores' }[d.sport] || 'Score';
    if (d.state === 'post' && prev.state !== 'post') return `Final. ${standing(d).replace(' lead ', ' beat ').replace(' leads ', ' beat ').replace(' level at ', ' drew ')}.`;
    if (d.state === 'in' && (prev.a.score !== d.a.score || prev.b.score !== d.b.score)) { const w = clockWords(d); return `${scoreWord}. ${standing(d)}${w ? ', ' + w : ''}.` }
    if (d.state === 'in' && prev.state === 'pre') return `Started. ${d.a.full || d.a.name} against ${d.b.full || d.b.name}.`;
    return '';
  }
  function say(prev, d) {
    const g = M.g; if (!g || !d || !prev || spoil(g.key)) return;
    const t = spoken(prev, d);
    if (t) { const el = host.querySelector('#gxSay'); el.textContent = ''; setTimeout(() => { el.textContent = t }, 60) }
  }

  /* ---------- open, close, refresh ---------- */
  function find(o) { return (window.flHub?.games() || []).find(g => g.sport === o.sport && String(g.id) === String(o.id)) || null }
  function open(o, from) {
    const g = o.key ? o : find(o);
    if (!g || !CAN.has(g.sport) || !g.path) return false;
    M.seq++; M.g = g; M.d = null; M.at = 0; M.err = ''; M.gone = false; M.miss = 0; M.odds = null; M.oddsAt = 0; M.oddsErr = ''; M.oddsBusy = false; M.loading = false; M.sel = null; M.every = false; M.mode = 'lead'; M.boxT = 'a'; M.boxC = ''; M.tab = null; M.team = null; M.from = from || document.activeElement;
    M.fromSel = ['data-hub', 'data-live', 'data-hubcmd', 'data-hubtab'].filter(k => M.from?.hasAttribute?.(k)).map(k => `[${k}="${CSS.escape(M.from.getAttribute(k))}"]`).join('') || (M.from?.id ? '#' + CSS.escape(M.from.id) : '');
    window.flHome?.seen(g); sheet.innerHTML = ''; sheet.classList.remove('gx-tight'); loadFc();
    host.hidden = false; root.classList.add('gx-on'); paint(); window.flOverlay?.open(host, { from: M.from });
    const t = sheet.querySelector('#gxTitle'); if (t) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }) } else sheet.focus({ preventScroll: true });
    load(); window.flRoutes?.matchShown?.(g.sport, g.id);   // #/match/<sport>/<id>: the open game can be shared
    M.timer?.stop(); M.timer = flSchedule.every('match:refresh', 5000, () => { if (host.hidden) return; const live = (M.d?.state || M.g.state) === 'in'; if (Date.now() - (M.at || 0) >= (live ? LIVE_MS : IDLE_MS) * (window.flSaver?.() ? 4 : 1) - 500) load(true) });
    M.tick?.stop(); M.tick = flSchedule.every('match:ago', 1000, () => { sheet.querySelectorAll('[data-gxago]').forEach(t => { const x = ago(+t.dataset.gxago); if (t.textContent !== x) t.textContent = x }); sheet.querySelectorAll('[data-gxto]').forEach(t => { const x = until(+t.dataset.gxto); if (t.textContent !== x) t.textContent = x }) });
    return true;
  }
  function close() {
    if (host.hidden) return; host.hidden = true; root.classList.remove('gx-on'); window.flRoutes?.matchClosed?.(); M.timer?.stop(); M.tick?.stop(); M.seq++; window.flOverlay?.close(host, { focus: false });
    // the opener may have been redrawn while the game was open (Home and Live refresh): find its new copy by what it opens
    let f = M.from; if (f && !document.contains(f) && M.fromSel) f = document.querySelector(M.fromSel);
    M.g = null; M.d = null; if (f && document.contains(f)) f.focus({ preventScroll: true });
  }
  // the scoreboard keeps the score in the header current between feed reads
  /* A game that ends stays open and turns to Final. Only a game the provider takes away is called unavailable: it has to
     be missing from two scoreboard reads in a row of its own day (not a day the reader moved to), or its own feed has to
     answer "not found" after it had answered before. */
  document.addEventListener('fl:hub', () => {
    if (host.hidden || !M.g || M.gone) return; const g = find(M.g);
    if (g) { M.miss = 0; M.g = g; if (!M.d) paint(); return }
    const H = window.flHub, day = H?.day?.(), list = H?.games?.() || [], when = new Date(M.g.date);
    const sameDay = day && when.getFullYear() === day.getFullYear() && when.getMonth() === day.getMonth() && when.getDate() === day.getDate();
    if (!sameDay || !list.length || (M.d?.state || M.g.state) === 'post') return;
    if (++M.miss >= 2) gone();
  });
  function gone() {
    if (M.gone || !M.g) return; M.gone = true; M.loading = false; M.timer?.stop(); paint();
    sayNow('This match is no longer available.');
  }

  const t0side = b => b.dataset.side === 'a' ? M.g.a : b.dataset.side === 'b' ? M.g.b : null;
  function sayNow(t) { const el = host.querySelector('#gxSay'); el.textContent = ''; setTimeout(() => { el.textContent = t }, 60) }
  function select(id, viaList) {
    M.sel = M.sel === id && viaList ? null : id; paint();
    if (!viaList && M.sel) sheet.querySelector(`[data-gxplay="${CSS.escape(M.sel)}"]`)?.closest('li')?.scrollIntoView({ block: 'nearest' });
  }
  function nearest(ev) {
    const d = M.d, box = ev.currentTarget.querySelector('svg').getBoundingClientRect(), fx = (ev.clientX - box.left) / box.width * W, n = Math.max(1, d.plays.length - 1), i = (fx - PAD.l) / (W - PAD.l - PAD.r) * n;
    const pool = M.mode === 'wp' && d.wps.length > 1 ? d.wps : d.pts.slice(1); let best = null;
    for (const q of pool) if (!best || Math.abs(q.i - i) < Math.abs(best.i - i)) best = q;
    return best?.play?.id || null;
  }
  sheet.addEventListener('click', ev => {
    const fl = ev.target.closest('[data-gxflow]'); if (fl && M.d) { const id = nearest({ currentTarget: fl, clientX: ev.clientX }); if (id) { M.sel = id; paint(); sheet.querySelector('[data-gxflow]')?.focus({ preventScroll: true }) } return }
    const to = ev.target.closest('[data-gzteam-open]'); if (to) { M.team = to.dataset.gzteamOpen; M.teamFrom = to.dataset.gzteamOpen; paint(); sheet.querySelector('.gx-body')?.scrollTo(0, 0); return sheet.querySelector('#gxTitle')?.focus({ preventScroll: true }) }
    const fxb = ev.target.closest('[data-gzfx]'); if (fxb) { const g2 = (window.flHub?.games() || []).find(x => x.sport === M.g.sport && String(x.id) === fxb.dataset.gzfx); if (g2) { if (g2.key === M.g.key) { M.team = null; paint(); return sheet.querySelector('#gxTitle')?.focus({ preventScroll: true }) } open(g2, M.from) } return }
    const tb = ev.target.closest('[data-gztab]'); if (tb) { M.tab = tb.dataset.gztab; paint(); return sheet.querySelector(`[data-gztab="${CSS.escape(M.tab)}"]`)?.focus({ preventScroll: true }) }
    const bt = ev.target.closest('[data-gzteam]'); if (bt) { M.boxT = bt.dataset.gzteam; return paint() }
    const bc = ev.target.closest('[data-gzcat]'); if (bc) { M.boxC = bc.dataset.gzcat; return paint() }
    // a player's name: close the game and open that player's research in the Lab
    const pl = ev.target.closest('[data-gxp]'); if (pl) { const o = { kind: 'player', sport: pl.dataset.gxs, name: pl.dataset.gxp, ...(pl.dataset.gxk ? { stat: pl.dataset.gxk } : {}) };
      const go = () => { if (window.flLab?.open) window.flLab.open(o); else location.hash = '#/lab' };
      // closing steps the address back from #/match/…; open the Lab only once that step has landed, or it would win
      if (history.state?.flMatch) { let done = false; const run = () => { if (done) return; done = true; removeEventListener('hashchange', run); setTimeout(go, 0) };
        addEventListener('hashchange', run); close(); setTimeout(run, 600) } else { close(); go() }
      return }
    const t = ev.target.closest('[data-gx],[data-gxplay],[data-gxmode]'); if (!t) return;
    if (t.dataset.gxplay) return select(t.dataset.gxplay, true);
    if (t.dataset.gxmode) { M.mode = t.dataset.gxmode; M.sel = null; return paint() }
    const k = t.dataset.gx;
    if (k === 'close') return close();
    if (k === 'team-back') { const side = M.team; M.team = null; paint(); return (sheet.querySelector(`[data-gzteam-open="${side}"]`) || sheet.querySelector('#gxTitle'))?.focus({ preventScroll: true }) }
    if (k === 'team-retry') { const t = M.g[M.team]; if (t) { TS.delete(`${M.g.path}|${t.id}`); loadSched(M.g, t); paint() } return }
    if (k === 'retry') return load();
    if (k === 'odds') { M.oddsAt = 0; M.oddsErr = ''; loadOdds(); return paint() }
    if (k === 'every') { M.every = !M.every; return paint() }
    if (k === 'watch') { window.flHome?.watch(M.g); return paint() }
    if (k === 'follow') { const tm = t0side(t); if (tm) { const on = window.flHome.follow(M.g, tm); sayNow(on ? `Following ${tm.full || tm.name}` : `Stopped following ${tm.full || tm.name}`) } return paint() }
    if (k === 'share') { const g = M.g, d = M.d, hide = spoil(g.key), st = d?.state || g.state, a = d?.a || g.a, b = d?.b || g.b;
      const when = (d?.date || g.date)?.toLocaleString?.([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) || '';
      const rc = d && !hide ? recap(d).slice(0, 2) : [];
      return window.flShare?.share({ file: `${a.name} v ${b.name}`, title: '', kicker: [g.lgName || g.short, when].filter(Boolean).join(' · '),
        score: { a: a.full || a.name, b: b.full || b.name, sa: st === 'pre' || hide ? null : a.score, sb: st === 'pre' || hide ? null : b.score, live: st === 'in' && !hide,
          status: st === 'pre' ? `Starts ${(d?.date || g.date)?.toLocaleTimeString?.([], { hour: 'numeric', minute: '2-digit' }) || ''}` : hide ? 'Score hidden' : st === 'in' ? (d?.detail || g.clock || 'Live') : (d?.detail || g.final || 'Final') },
        notes: rc, foot: hide ? 'Shared with the score hidden.' : 'Scores from the ESPN game feed.' }, ev.target.closest('button')) }
    if (k === 'hide') { setSpoil(M.g.key, true); return paint() }
    if (k === 'reveal') { setSpoil(M.g.key, false); return paint() }
    if (k === 'full') { const g = M.g; close(); window.flPages?.current?.() && window.flPages.hide(); return window.flHub?.open(g) }
  });
  sheet.addEventListener('change', ev => { if (ev.target.dataset.gx === 'all') { setSpoilAll(ev.target.checked); paint() } });
  host.querySelector('.gx-scrim').addEventListener('click', close);
  let drag = false;
  sheet.addEventListener('pointerdown', ev => { if (ev.target.closest('[data-gxflow]')) drag = true });
  addEventListener('pointerup', () => { drag = false });
  sheet.addEventListener('pointermove', ev => { if (!drag || !M.d) return; const fl = ev.target.closest('[data-gxflow]'); if (!fl) return; const id = nearest({ currentTarget: fl, clientX: ev.clientX }); if (id && id !== M.sel) { M.sel = id; paint() } });
  sheet.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') { ev.stopPropagation(); if (M.team) { const side = M.team; M.team = null; paint(); return sheet.querySelector(`[data-gzteam-open="${side}"]`)?.focus({ preventScroll: true }) } return close() }
    // the tabs: arrow keys, Home and End move along them and open the tab (the tabs pattern)
    if (ev.target.matches?.('[data-gztab]') && /^Arrow(Left|Right)$|^Home$|^End$/.test(ev.key)) {
      const ks = TABS.map(([k]) => k), i = ks.indexOf(ev.target.dataset.gztab), j = ev.key === 'Home' ? 0 : ev.key === 'End' ? ks.length - 1 : (i + (ev.key === 'ArrowRight' ? 1 : -1) + ks.length) % ks.length;
      ev.preventDefault(); M.tab = ks[j]; paint(); sheet.querySelector(`[data-gztab="${ks[j]}"]`)?.focus({ preventScroll: true }); return;
    }
    if (ev.target.matches?.('[data-gxflow]') && /^Arrow(Left|Right)$|^Home$|^End$/.test(ev.key) && M.d) {
      const pool = (M.mode === 'wp' && M.d.wps.length > 1 ? M.d.wps : M.d.pts.slice(1)).map(q => q.play.id); if (!pool.length) return;
      const i = pool.indexOf(M.sel), j = ev.key === 'Home' ? 0 : ev.key === 'End' ? pool.length - 1 : i < 0 ? (ev.key === 'ArrowLeft' ? pool.length - 1 : 0) : Math.max(0, Math.min(pool.length - 1, i + (ev.key === 'ArrowRight' ? 1 : -1)));
      ev.preventDefault(); select(pool[j]); sheet.querySelector('[data-gxflow]')?.focus({ preventScroll: true }); return;
    }
    if (ev.key === 'Tab' && !window.flOverlay) {   // keep the keyboard inside the sheet (overlay.js does this when it is loaded)
      const f = [...sheet.querySelectorAll('button:not([disabled]),[href],input,select,[tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null); if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { ev.preventDefault(); last.focus() } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus() }
    }
  });
  // a game on Home or Live opens here; the old way (its own sport page) is one button away inside
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('#hub [data-hub], #pg-live [data-live]'); if (!t || t.dataset.hubtab === 'pitch') return;
    const [sport, , id] = (t.dataset.hub || t.dataset.live).split('|'); if (!CAN.has(sport)) return;
    if (open({ sport, id }, t)) { ev.stopPropagation(); ev.preventDefault() }
  }, true);

  // whether Floodlight published a pick for this game (Live's "Predictions available"); the list loads on first ask
  const hasPick = g => { if (!FC.list) { loadFc(); return false } return !!fcFor(g, null)?.pick };
  window.flMC = { hasPick, open, close, spoil, previewScores, setSpoil, setSpoilAll, spoilAll: () => !!SP.all, state: M, can: s => CAN.has(s) };
})();
