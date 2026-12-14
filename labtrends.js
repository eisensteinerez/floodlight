/* Floodlight · Lab pages: Trend Finder (#/lab/trends), Streaks (#/lab/streaks) and Matchups (#/lab/matchups).
   Registered with the Lab's sub-page registry (window.flLabSub, docs/lab-spec.md section 5). Each page reads the research
   pool once per sport (splits.js flPool, /api/lab/pool) and works out everything in the browser with trendcore.js, so a
   filter answers at once and the address always holds the whole query (Copy link shares exactly what is on screen).
   Every rate says how many games it rests on; under 5 games nothing is rated. History, never a forecast. */
(() => {
  const T = () => window.flTrend, K = () => window.flKit;
  const { esc } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const fmt = v => v == null || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const pc = r => r == null ? '–' : Math.round(r * 100) + '%';
  const sgn = v => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v));
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked: carry on */ } } };
  const SPORTS = [['nba', 'NBA', 'basketball'], ['wnba', 'WNBA', 'basketball'], ['nfl', 'NFL', 'football'], ['nhl', 'NHL', 'hockey'], ['mlb', 'MLB', 'baseball'], ['soccer', 'Soccer', 'soccer']];
  const SPORT_OK = new Set(SPORTS.map(s => s[0]));
  const PAGES = [['trends', 'Trend Finder', 'trend'], ['streaks', 'Streaks', 'bars'], ['matchups', 'Matchups', 'versus'], ['splits', 'Splits', 'grid']];
  const face = (src, name) => K().face({ src, name, size: 44 }).replace('class="kit-face', 'class="lt-face kit-face');   // the kit's face, monogram underneath
  const when = t => { if (!t) return ''; const d = new Date(t), now = new Date(), same = d.toDateString() === now.toDateString();
    return (same ? '' : d.toLocaleDateString([], { weekday: 'short' }) + ' ') + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) };
  const statName = (m, k) => m?.labels?.[k] || k;
  const gamesWord = n => `${n} ${n === 1 ? 'game' : 'games'}`;
  // no lines open yet: the pages show the last slate, and every "tonight" says which day it was
  const slateDay = m => { const d = m?.slate ? new Date(m.slate + 'T12:00:00') : null; return d && !isNaN(d) ? d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '' };
  const night = m => m?.slate ? `on ${slateDay(m)}` : 'tonight';
  const lineLbl = m => m?.slate ? `Line, ${slateDay(m)}` : 'Tonight’s line';
  const slateNote = m => m?.slate ? `<div class="kit-banner lt-slate" role="note">${ic('clock', 16)}<p><b>No lines are posted yet today.</b> Showing the last slate, ${esc(slateDay(m))}, with each line as it stood before the game. Today’s lines replace it as soon as they post.</p></div>` : '';

  /* ---------- small marks ---------- */
  // one-tap Watch and Add to slip for a row (labacts.js keeps them, in this browser and the account); nothing if that file is not on the page
  const acts = (p, k, line, side, m) => window.flLabActs?.html ? `<span class="lt-acts">${window.flLabActs.html({ sport: V.sport, name: p.name, team: p.team, teamName: p.teamName, opp: p.opp, photo: p.photo, k, label: statName(m, k), line, side, start: p.start }, { only: ['watch', 'slip'], size: 'sm' })}</span>` : '';
  // the model's edge as a chip (flTrend.edge): shrunk hit rate minus the market's chance for the side, in points, with n;
  // a line no book prices both ways says so instead of a number
  // labelled Hit rate vs market (Model, v1.149): the Edge is our chance minus the market's, a different number
  const HVM = window.flMarket?.HIT_VS_MARKET_LABEL || 'Hit rate vs market';
  function edgeChip(r, m) {
    const e = r.edge || T().edge(m, r); if (!e?.adj) return '';
    const word = r.side === 'under' ? 'under' : 'over', stat = statName(m, r.k).toLowerCase(), a = e.adj;
    const base = `${pc(a.rate)} shrunk hit rate: ${a.hit} of ${a.dec}, weighed with the ${pc(a.m)} that ${stat} ${word}s ${a.fitted ? 'clear across every player’s games' : 'are given when the stat has no fitted record (a neutral 50%)'}`;
    if (e.pts == null) return `<span class="lt-edge is-none" data-lttip="${esc(`No book prices both sides of ${word} ${fmt(r.line)}, so there is no market chance to set the hit rate against. ${base}. n = ${e.n}.`)}" tabindex="0">No price · n ${e.n}</span>`;
    const t = e.pts >= 2 ? 'is-up' : e.pts <= -2 ? 'is-dn' : '';
    return `<span class="lt-edge ${t}" data-lttip="${esc(`${HVM} ${sgn(e.pts)} points: ${base}, minus the market’s ${pc(e.mkt)} for ${word} ${fmt(r.line)}. n = ${e.n}.`)}" tabindex="0"><span class="sr-only">${HVM}: </span>vs market ${sgn(e.pts)} · n ${e.n}</span>`;
  }
  // zero games are the kit's stubs with a "0" over each (zeros: 'label'); when every game is 0, say so in words under the chart too
  const zeroNote = (gs, n = 10) => { const xs = (gs || []).slice(0, n); return xs.length && xs.every(g => +g.v === 0) ? `0 in all ${xs.length} · ` : '' };
  // every game chart on these pages is the kit's shared bar chart (flKit.bars, docs/components.md "Bar chart against the line")
  // Trend Finder, Streaks and the trend-of-the-day cards draw it at card size with its axis (Dec 9: green hit and red miss
  // bars, the solid gold line with its value pill, the opponent and date under the bars at 12 px); o.row keeps the old
  // row-size chart (no text) for the split cards' many small rows. 320 px wide: with the kit's 13 px numbers (v1.152) a
  // 10-game chart and its "25.5" pill need about 302 px, and a narrower one drops games instead of shrinking its text
  const bars = (games, line, side, o = {}) => K().bars({ games, line, side, size: 'card', n: o.n || 10, w: o.w || (o.row ? 120 : 320), h: o.h || (o.row ? 34 : 104), axis: !o.row, hi: o.hi, values: true, stat: o.stat, zeros: 'label' });
  const tone = r => K()?.tone ? K().tone(r) : '';
  const hitBig = (rec, side, line, extra = '') => `<span class="lt-hit ${tone(rec.rate)}" title="${esc(`${side === 'under' ? 'Under' : 'Over'} ${fmt(line)} in ${rec.hit} of the ${rec.dec} games that didn’t land on the line${rec.push ? ` (${rec.push} landed on it)` : ''}. Sample: ${gamesWord(rec.n)}.${extra}`)}"><b>${pc(rec.rate)}</b><small>${rec.hit} of ${rec.dec}</small></span>`;

  /* ---------- the shared frame of the three pages ---------- */
  const SUBS = { trends: 'Find players on a run, in plain words. Every result shows the games it rests on.', streaks: 'Hit and miss streaks against tonight’s lines, longest first.',
    matchups: 'Defense vs position: how much each team allows to each position, ranked. Soft spots tonight first.', splits: 'One player, one stat: home and away, rest, the opponent and the last 5, 10 and 20 games, against the line.' };
  const HOW = {
    trends: 'Build a sentence and the Lab counts it in every player’s recent games: a hit is a game that cleared the line on your side, a game on the line sits out. The filters narrow which games count (home or away, the opponent, rest, the result before, minutes, a teammate, soft or tough defenses). Ranked by hit rate, then by sample. Nobody is rated on fewer than 5 games, and every row shows its n.',
    streaks: 'A streak is the run of games in a row on the same side of tonight’s line, counted back from the latest game. A game on the line ends it. Hit streaks went over, miss streaks stayed under. Each row also shows the last 10 games and how many games the player has on record.',
    matchups: 'For one stat, every game this season by the players in today’s pool, grouped by the team they faced and their position. Each cell is how far that group finished above or below their own season average against that team, ranked 1 = allows the most. Cells on fewer than 5 games are not ranked; hover or focus a cell for its n.',
    splits: 'One player and one stat against a line: a heatmap of every line by window, where the line sits in the player’s history, the usual splits, rest and travel, games with a teammate out, and games against soft and tough defenses. All counted from stored game logs; every number shows its n and nothing is rated under 5 games.' };
  const V = { sport: store.get('fl.ltSport', 'nba'), host: null, page: null, api: null, t0: 0, slowT: 0 };
  // the pages' own row of links, only while the Lab's own navigation (labpage.js) isn't on this build
  const ltNav = (page, sp) => `<nav class="lt-nav" aria-label="Lab research pages">${PAGES.map(([k, l, i]) => `<a class="lt-navi" href="#/lab/${k}${k === page ? '' : `?sport=${sp}`}"${k === page ? ' aria-current="page"' : ''}>${ic(i, 16)}${l}</a>`).join('')}</nav>`;
  /* a sport with no open lines today: its chip stays (its last slate can still be studied) but is greyed and says why.
     Only once the market feed has answered, so nothing greys while it loads. */
  /* sports with no open lines today are left out of the pills (once the market feed has answered, so nothing vanishes
     while it loads). The sport on screen always stays: with no lines it is greyed and says "No lines today", never "0". */
  function shownSports(sp) { const c = openCounts(), all = SPORTS.map(s => s[0]); return Object.keys(c).length ? all.filter(k => c[k] || k === sp) : all }
  function zeroes(html, attr) { const c = openCounts(); if (!Object.keys(c).length) return html;
    return SPORTS.reduce((h, [k]) => c[k] ? h : h.replace(new RegExp(`(data-${attr}="${k}")([^>]*>[\\s\\S]*?)<span class="kit-chip-n">0</span>`), `$1 data-zero="" title="No ${esc(SPN(k))} lines logged yet today"$2<span class="kit-chip-n">No lines today</span>`)
      .replace(new RegExp(`(data-${attr}="${k}")(?! data-zero)`), `$1 data-zero="" title="No ${esc(SPN(k))} lines logged yet today"`), html) }
  // the one line a page shows when its sport has nothing to count today, with the busiest sport one tap away
  // a sport already tried and found empty this visit is never offered again; a sport with lines but no game logs to count
  // says that, not "no lines" (premium v3: the two notes contradicted each other)
  function noLines(what) { const c = openCounts(), best = Object.entries(c).filter(([k, n]) => n && k !== V.sport && SPORT_OK.has(k) && !V.tried?.has(k)).sort((a, b) => b[1] - a[1])[0];
    const n = c[V.sport] || 0, head = n ? `${esc(SPN(V.sport))} has ${n} ${n === 1 ? 'line' : 'lines'} today, but no recent games to count them against yet.` : `No ${esc(SPN(V.sport))} lines logged yet today.`;
    return `<div class="kit-state is-empty lt-none lt-nolines" role="status"><p><b>${head}</b> ${n ? '' : what}${best || n ? '' : ' No other sport has lines logged yet either. Lines usually appear the morning of game day.'}</p>${best ? `<button type="button" class="bt sm" data-ltsport="${best[0]}">Show ${esc(SPN(best[0]))} · ${best[1]} ${best[1] === 1 ? 'line' : 'lines'}</button>` : ''}</div>` }
  // the header and the sport pills: Lab Core's shared ones (flLabUI, labhub.js) when they are on the page, else this page's own
  const UI = () => window.flLabUI;
  function frame(page, inner, m) {
    const sp = V.sport, title = PAGES.find(p => p[0] === page)[1], w = whyParts(title, HOW[page]);
    const head = UI()?.head ? UI().head({ title, sub: SUBS[page], id: 'ltH', extra: w.btn, actions: ['copy', 'glossary'] }) + w.panel
      : `<header class="pg-head lt-head"><div><p class="lb lt-eyebrow">The Lab</p><div class="lt-h1"><h1 class="pg-title" id="ltH" tabindex="-1">${esc(title)}</h1>${w.btn}${w.panel}</div>
        <p class="pg-sub">${SUBS[page]}</p></div>
        <div class="pg-acts"><button type="button" class="bt ghost sm" data-lt="copy">${ic('share', 16)}Copy link</button></div></header>`;
    const pills = UI()?.sport?.html ? `<div class="lt-sports">${zeroes(UI().sport.html({ value: sp, sports: shownSports(sp), label: 'Sport' }), 'labsport')}</div>`
      : zeroes(`<div class="lt-sports" role="radiogroup" aria-label="Sport">${SPORTS.filter(([k]) => shownSports(sp).includes(k)).map(([k, l, i]) => `<button type="button" class="cx sm lt-sp" role="radio" aria-checked="${k === sp}" tabindex="${k === sp ? 0 : -1}" data-ltsport="${k}">${ic(i, 16)}${l}</button>`).join('')}</div>`, 'ltsport');
    return `${head}
      ${window.flLabSub?.standIn ? ltNav(page, sp) : ''}
      ${pills}
      ${howto(page)}${autoNote()}${cachedNote(m)}${slateNote(m)}${inner}
      <p class="lb lt-foot">Counted from each player’s recent games against the line posted today. Hit rates describe the past, not the next game. Bet only what you can afford to lose.</p>
      <p class="sr-only" role="status" aria-live="polite" id="ltSay"></p>`;
  }
  /* which sport to open on: an address that names one wins; then the sport picked on the Lab home (fl.labSport, the
     shared pick) or here (fl.ltSport) if it has open lines; else the sport with the most open lines tonight. A switch the
     reader didn't ask for is said in a note. */
  const SPN = k => SPORTS.find(s => s[0] === k)?.[1] || String(k || '').toUpperCase();
  const openCounts = () => { const c = {}; for (const m of window.flMarkets?.open?.() || []) if (SPORT_OK.has(m.sport)) c[m.sport] = (c[m.sport] || 0) + 1; return c };
  function chooseSport() {
    // the counts come from the verified market feed: until it has answered once, ask for it, then choose again (or just redraw the counts)
    if (UI()?.sport?.pick && !Object.keys(openCounts()).length && !V.askedMk && window.flMarkets?.list) { V.askedMk = true; window.flMarkets.list({}).then(() => { if (!V.explicit && chooseSport()) redraw(false); else if (V.host?.isConnected) redraw() }, () => {}) }
    if (V.explicit) return false;
    if (UI()?.sport?.pick) {
      const r = UI().sport.pick({ single: true, sports: SPORTS.map(s => s[0]) }) || {}; V.auto = r.switched && r.note ? { note: r.note } : null;
      if (!r.sport || !SPORT_OK.has(r.sport) || r.sport === V.sport) return false; V.sport = r.sport; V.t0 = 0; return true }
    const c = openCounts(), hub = store.get('fl.labSport', 'all'), prefs = [hub !== 'all' ? hub : null, store.get('fl.ltSport', null)].filter(s => s && SPORT_OK.has(s));
    if (!Object.keys(c).length) { if (prefs[0] && prefs[0] !== V.sport) { V.sport = prefs[0]; return true } if (!V.askedMk && window.flMarkets?.list) { V.askedMk = true; window.flMarkets.list({}).then(() => { if (chooseSport()) redraw(false) }, () => {}) } return false }
    const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0], pick = prefs.find(s => c[s]) || best;
    V.auto = prefs[0] && !c[prefs[0]] && pick !== prefs[0] ? { from: prefs[0], to: pick, why: 'lines' } : V.auto?.to === pick ? V.auto : null;
    if (pick === V.sport) return false; V.sport = pick; V.t0 = 0; return true;
  }
  function setSport(sp, why) { V.sport = sp; V.explicit = why === 'user'; V.auto = null; store.set('fl.ltSport', sp); if (why === 'user') { store.set('fl.labSport', sp); try { document.dispatchEvent(new CustomEvent('fl:labsport', { detail: { sport: sp, from: 'labtrends' } })) } catch { /* old browser: the pick is still saved */ } } V.t0 = 0 }
  const autoNote = () => V.auto?.note ? `<div class="kit-banner lt-slate" role="note">${ic('bolt', 16)}<p>${esc(V.auto.note)}</p></div>` : V.auto ? `<div class="kit-banner lt-slate" role="note">${ic('bolt', 16)}<p><b>No ${esc(SPN(V.auto.from))} ${V.auto.why === 'empty' ? 'research' : 'lines'} today</b>, so this shows ${esc(SPN(V.auto.to))}, the sport with the most lines tonight. Pick another sport below.</p></div>` : '';
  // "How to read this": one line at the top of each page, in the Prop Board's legend style, with the bar key where the
  // page draws bars (Dec 9)
  const HOWTO = {
    trends: 'Each row is a player who cleared tonight’s line often enough. % is the hit rate, n the games counted, vs market our rate minus the market’s (not the Edge).',
    streaks: 'Each row is a run of games in a row on one side of tonight’s line, newest back. L5, L10 and L20 are hit rates over those games; n is games counted.',
    matchups: 'Each row is what a defense allows to a position against its usual. Green helps the side you colour for, red hurts it; n is player games.',
    splits: 'Each card is one split against the line. % is games over (or under), n the games counted; splits under 5 games are left out.' };
  const howto = page => HOWTO[page] ? `<div class="lt-howto" role="note"><span class="lt-howto-k">How to read this:</span><span>${esc(HOWTO[page])}</span>${page === 'matchups' ? ''
    : `<ul class="kit-gl-key" aria-label="The bars"><li><i class="o"></i>Hit</li><li><i class="u"></i>Miss</li><li><i class="l"></i>The line</li></ul><a href="#/lab/glossary?t=hr">How to read a chart</a>`}</div>` : '';
  // when the numbers on screen were read, in one line on every page (live review, Dec 9: "a clear last-updated time"):
  // a live read, the server's kept copy while a fresh one runs, this device's saved copy, or a read that didn't refresh
  const stamp = t => { const d = new Date(t), today = d.toDateString() === new Date().toDateString();
    return (today ? '' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ') + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) };
  const cachedNote = m => { if (!m) return ''; const t = m.at || m.savedAt, at = t ? esc(stamp(t)) : '', st = window.flPool.status?.(V.sport);
    const line = (txt, cls = '') => `<p class="kit-meta lt-cached lt-upd${cls}" role="status">${ic('clock', 14)}<span>${txt}</span></p>`;
    if (m.cached) return st?.failed ? line(`Couldn’t refresh just now. Showing the copy from ${at}. <button type="button" class="lk" data-lt="retry">Try again</button>`, ' is-old')
      : line(`Showing the copy from ${at} while the latest loads…`, ' is-old');
    if (m.partial) return line(`Updated ${at} · read ${m.partial.read} of ${m.partial.of} players so far. The rest are added in about a minute.`);
    if (m.stale) return line(`Updated ${at}. A newer read is on its way and replaces this in about a minute.`);
    return at ? line(`Updated ${at} · lines and games are read again every 15 minutes`) : '' };
  // when a team plays next, from the schedule the pool carries (m.next): "Thu, Dec 11, 7:30 PM @ BOS"
  const nextGame = (m, team) => { const x = m?.next?.[String(team || '').toUpperCase()]; if (!x) return null;
    const d = new Date(x.start), today = d.toDateString() === new Date().toDateString();
    return { today, text: `${today ? 'Tonight ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} ${x.home ? 'vs' : '@'} ${x.opp}` } };
  const say = t => { const s = document.getElementById('ltSay'); if (s) { s.textContent = ''; setTimeout(() => { s.textContent = t }, 30) } };
  // the pool's state for the page: null while it loads (skeleton for 8 s, then a slow state), an error, or the model
  function pool() {   // every later draw goes through redraw(), which keeps focus on the control the reader is on
    const m = window.flPool.get(V.sport);
    if (m && !m.cached && !m.players.length && !V.explicit) {   // nothing for this sport today: move to the busiest sport not tried yet
      const c = openCounts(); V.tried = V.tried || new Set(); V.tried.add(V.sport);
      const next = Object.entries(c).filter(([k, n]) => n && !V.tried.has(k)).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (next) { const from = V.auto?.from || V.sport; V.sport = next; V.auto = { from, to: next, why: 'empty', ...(UI()?.sport?.pick ? { note: c[from] ? `${SPN(from)} has no recent games to count yet, so this shows ${SPN(next)}.` : `No ${SPN(from)} lines yet, showing ${SPN(next)}.` } : {}) }; V.t0 = 0; return pool() }
    }
    if (m) { V.t0 = 0; return { m } }
    if (V.err?.sport === V.sport) return { err: V.err.msg };
    if (!V.t0) { V.t0 = Date.now(); clearTimeout(V.slowT); V.slowT = setTimeout(() => { if (V.host?.isConnected) redraw() }, 8100) }
    window.flPool.load(V.sport).then(() => { V.err = null; if (V.host?.isConnected) redraw() }, e => { V.err = { sport: V.sport, msg: e.message || 'The research pool did not load.' }; if (V.host?.isConnected) redraw() });
    return { slow: Date.now() - V.t0 > 8000 };
  }
  function waiting(st, what) {
    if (st.err) return `${K().state({ kind: 'error', title: `We couldn’t load ${what}`, body: st.err, action: { label: 'Try again', attrs: 'data-lt="retry"' } })}${window.flFeeds?.inline ? '' : ''}`;
    if (st.slow) return K().state({ kind: 'slow', title: 'This is taking longer than usual', body: 'Today’s lines and every player’s recent games are being read. It can take up to a minute the first time each 15 minutes.', action: { label: 'Try again', attrs: 'data-lt="retry"' } });
    return `<div class="lt-skel" aria-busy="true"><p class="sr-only" role="status">Reading today’s lines and game logs…</p>${K().skel('row', 6)}</div>`;
  }
  const empty = (title, body, action) => K().state({ kind: 'empty', title, body, action });
  function openProp(p, k, line, side) {
    const args = { sport: V.sport, name: p.name, player: p.name, stat: k, k, line, side };
    if (V.api?.open) return V.api.open(args);
    const st = window.flMarkets?.standing?.({ sport: V.sport, name: p.name, k });
    if (st?.open && st.market && window.flPropX?.open) return window.flPropX.open(st.market);
    window.flLab?.open?.({ sport: V.sport, name: p.name, stat: k, line, side });
  }
  const address = qs => { if (V.api?.address) return V.api.address(qs); try { history.replaceState(history.state, '', `#/lab/${V.page}${qs ? '?' + qs : ''}`) } catch { /* sandboxed frame: the page still works */ } };

  /* ---------- Trend Finder ---------- */
  const Q0 = { stat: '', side: 'over', need: 8, of: 10, line: 'posted', who: 'all', venue: '', vs: '', rest: '', after: '', min: '', mate: '', mateMode: 'without', minN: '', def: '' };
  const TR = { q: { ...Q0 }, open: new Set(), shown: 30 };
  function statsWithLines(m) { const c = new Map(); for (const p of m.players) for (const l of p.lines) if (l.open) c.set(l.k, (c.get(l.k) || 0) + 1); return m.cols.filter(k => c.has(k)).map(k => [k, statName(m, k), c.get(k)]) }
  // the filters as one plain sentence, so the reader can check what the list answers
  function sentenceOf(q, m) {
    const st = m ? statName(m, q.stat).toLowerCase() : 'stat', bits = [q.venue === 'home' ? 'at home' : q.venue === 'away' ? 'on the road' : '', q.rest === '0' ? 'on a back-to-back' : q.rest === '1' ? 'on 1 day of rest' : q.rest === '2+' ? 'on 2+ days of rest' : ''].filter(Boolean);
    return `Players who went ${q.side === 'under' ? 'under' : 'over'} ${q.line !== 'posted' && q.line !== '' ? `a line of ${q.line}` : `their ${st} line`} in at least ${q.need} of their last ${q.of} games${bits.length ? ' ' + bits.join(', ') : ''}, with at least ${q.minN || 5} games to go on.`;
  }
  function sel(name, label, opts, val, cls = '') { return `<label class="lt-sel ${cls}"><span class="sr-only">${esc(label)}</span><select class="inp" data-tq="${name}" aria-label="${esc(label)}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` }
  function trendsPage(el) {
    const st = pool(), m = st.m;
    const q = TR.q, stats = m ? statsWithLines(m) : [];
    if (m && !stats.some(s => s[0] === q.stat)) q.stat = stats.sort((a, b) => b[2] - a[2])[0]?.[0] || '';
    const custom = q.line !== 'posted';
    const groups = T().groups(V.sport).filter(g => g[0] !== 'ALL'), teams = m ? [...new Set(m.players.map(p => p.team).filter(Boolean))].sort() : [];
    const opps = m ? [...new Set(m.players.flatMap(p => p.all.map(g => g.opp)).filter(Boolean))].sort() : [];
    const mates = m ? m.players.filter(p => p.team).map(p => p.name).sort() : [];
    const nums = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, String(a + i)]);
    // the filters: one row of pill chips per question (a radio group each, arrow keys move along it), the rarer ones under "More filters"
    const chip = (key, v, l, on, extra = '') => `<button type="button" class="kit-chip lt-chip" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-tc="${key}" data-v="${esc(v)}">${esc(l)}${extra}</button>`;
    const row = (key, label, opts, val) => { const on = opts.some(o => String(o[0]) === String(val ?? ''));
      return `<div class="lt-fg"><span class="lt-fl" id="ltf-${key}">${esc(label)}</span><div class="lt-fc" role="radiogroup" aria-labelledby="ltf-${key}">${opts.map(([v, l, x], i) => chip(key, v, l, String(v) === String(val ?? ''), x != null ? `<span class="kit-chip-n num" aria-label="${x} ${x === 1 ? 'player' : 'players'}">${x}</span>` : '').replace('tabindex="-1"', !on && i === 0 ? 'tabindex="0"' : 'tabindex="-1"')).join('')}</div></div>` };
    const lasts = [...new Set([5, 10, 15, 20, +q.of])].sort((a, b) => a - b), needs = [...new Set([.5, .6, .7, .8, .9, 1].map(f => Math.ceil(f * q.of - 1e-9)).concat(+q.need))].filter(n => n >= 1 && n <= q.of).sort((a, b) => a - b);
    const more = [q.who !== 'all', custom, q.vs, q.after, q.min, q.mate, q.def].filter(Boolean).length;
    const builder = !m ? '' : `<section class="card lt-q" aria-labelledby="ltQh"><h2 class="sr-only" id="ltQh">Filters</h2>
      <div class="lt-fbar">
        ${row('stat', 'Prop', stats.map(([k, l, n]) => [k, l, n]), q.stat)}
        ${row('side', 'Side', [['over', 'Over'], ['under', 'Under']], q.side)}
        ${row('of', 'Hit rate over', lasts.map(n => [n, `L${n}`]), q.of)}
        ${row('need', 'Hit at least', needs.map(n => [n, `${n} of ${q.of}`, null]), q.need)}
        ${row('venue', 'Where', [['', 'Home and away'], ['home', 'Home'], ['away', 'Away']], q.venue)}
        ${row('rest', 'Rest', [['', 'Any'], ['0', 'Back-to-back'], ['1', '1 day'], ['2+', '2+ days']], q.rest)}
        ${row('minN', 'Sample', [['', '5+ games'], ['8', '8+'], ['10', '10+'], ['15', '15+'], ['20', '20+']], q.minN || '')}
      </div>
      <details class="lt-morefil"${TR.more ? ' open' : ''}><summary>More filters${more ? ` <span class="lt-cn num">${more} on</span>` : ''}</summary>
      <fieldset class="lt-filt"><legend class="sr-only">More filters</legend>
        ${sel('who', 'Which players', [['all', 'All players'], ...groups.map(g => [g[0], g[1]]), ...teams.map(t => [t, `${t} players`])], q.who)}
        ${sel('line', 'Which line', [['posted', 'Against today’s line'], ['custom', 'Against a line I set']], custom ? 'custom' : 'posted')}
        ${custom ? `<label class="lt-num"><span>Line</span><input class="inp" type="number" inputmode="decimal" step="0.5" min="0" name="line" autocomplete="off" data-tq="lineval" value="${esc(q.line)}"></label>` : ''}
        ${sel('vs', 'Opponent', [['', 'Any opponent'], ['tonight', m?.slate ? `Opponent ${night(m)}` : 'Tonight’s opponent'], ...opps.map(o => [o, `vs ${o}`])], q.vs)}
        ${T().hasResults(m) ? sel('after', 'After a win or loss', [['', 'After any result'], ['L', 'After a loss'], ['W', 'After a win']], q.after) : ''}
        ${T().hasMinutes(m) ? `<label class="lt-num lt-mins"><span>Minutes at least</span><input class="inp" type="number" inputmode="numeric" min="0" max="60" step="1" name="minutes" autocomplete="off" data-tq="min" value="${esc(q.min)}" placeholder="any"></label>` : ''}
        ${mates.length ? `${sel('mateMode', 'With or without', [['without', 'Without'], ['with', 'With']], q.mateMode)}${sel('mate', 'Teammate', [['', 'any teammate'], ...mates.map(n => [n, n])], q.mate, 'is-mate')}` : ''}
        ${sel('def', 'Defense faced', [['', 'Any defense'], ['soft', 'Soft defenses (allow the most)'], ['tough', 'Tough defenses (allow the least)']], q.def || '')}
      </fieldset></details>
      <p class="lt-fsay">${esc(sentenceOf(q, m))} <button type="button" class="lk lt-reset" data-lt="reset">Reset</button></p>
      ${q.mate ? `<p class="kit-meta lt-note">With or without ${esc(q.mate)} counts only ${esc(q.mate)}’s teammates, and only games inside ${esc(q.mate)}’s own record.</p>` : ''}</section>`;
    const starters = m ? T().starters(m) : [];
    const startHtml = starters.length ? `<section class="lt-start" aria-labelledby="ltSh"><h2 class="lb" id="ltSh">Starter trends</h2><div class="lt-chips">${starters.map(([l, sq], i) => `<button type="button" class="cx sm" data-ltstart="${i}">${esc(l)}</button>`).join('')}</div></section>` : '';
    let res = '';
    if (!m) res = waiting(st, 'today’s trends');
    else if (!stats.length) res = noLines('Trends are measured against a posted line, so there is nothing to show here yet.');
    else {
      const by = q.sort || 'edge', found = T().sortRows(T().find(m, q), by, m);
      // the default order is the model's edge with variety (at most 2 rows per player; never-above-0 unders last in a tie)
      const v = by === 'edge' ? T().vary(found, { per: 2, key: r => r.edge?.pts == null ? 'none' : Math.round(r.edge.pts) }) : { rows: found, hidden: 0 };
      const out = Object.assign(v.rows, { considered: found.considered }), shown = out.slice(0, TR.shown), sname = statName(m, q.stat);
      const sorts = [['edge', 'vs market'], ['rate', 'Hit rate'], ['n', 'Sample'], ['avg', 'Avg vs line']];
      const head = `<div class="lt-rh"><div><h2 class="lt-count" id="ltRc">${out.length ? `${out.length} ${out.length === 1 ? 'player matches' : 'players match'}` : 'No players match'}</h2><p class="kit-meta">out of ${out.considered} ${out.considered === 1 ? 'player' : 'players'} with ${custom ? 'games' : `a ${esc(sname.toLowerCase())} line ${night(m)}`}</p></div>
        <div class="lt-sort"><span class="lt-fl" id="ltSortL">Sort by</span><div class="lt-fc" role="radiogroup" aria-labelledby="ltSortL">${sorts.map(([v, l]) => `<button type="button" class="kit-chip lt-chip" role="radio" aria-checked="${v === by}" tabindex="${v === by ? 0 : -1}" data-tc="sort" data-v="${v}" title="${v === 'edge' ? 'Shrunk hit rate minus the market’s chance, biggest first' : v === 'avg' ? 'How far the average in these games clears the line' : v === 'n' ? 'Most decided games first' : 'Highest hit rate first'}">${l}</button>`).join('')}</div>${why('Sort', 'Edge (the default): the hit rate shrunk toward how often this stat’s side usually clears, so 10 of 10 is never read as certain, minus the market’s no-vig chance for the same line, in points. Lines no book prices both ways come after, by shrunk rate. Hit rate: the share of the games that cleared the line (a game on the line doesn’t count). Sample: how many games the rate rests on. Avg vs line: how far the average in those games is past the line, in the stat’s own units.')}</div></div>`;
      res = head + (out.length ? `<ol class="lt-list">${shown.map((r, i) => trendRow(r, i, m)).join('')}</ol>${out.length > shown.length ? `<button type="button" class="bt ghost sm lt-more" data-lt="more">Show ${Math.min(30, out.length - shown.length)} more</button>` : ''}`
        : empty('Nothing clears that bar', `Try fewer games (for example ${Math.max(1, q.need - 2)} of ${q.of}), drop a filter, or pick another stat. Players need at least 5 matching games to be rated.`, { label: 'Loosen to 6 of 10', attrs: 'data-lt="loosen"' }));
    }
    const none = m && !stats.length; // no lines for this sport: the one line is the whole page, no filters over nothing
    el.innerHTML = frame('trends', `${none ? '' : builder + startHtml}<section class="lt-res" aria-labelledby="${m && !none ? 'ltRc' : 'ltH'}" aria-busy="${!m && !st.err && !st.slow}">${res}</section>`, m);
  }
  function trendRow(r, i, m) {
    const p = r.p, key = `${p.name}|${r.k}`, open = TR.open.has(key), start = r.lineInfo?.start || p.start, id = 'ltx' + i;
    const word = r.side === 'under' ? 'Under' : 'Over';
    return `<li class="lt-row${open ? ' is-open' : ''}"><div class="lt-rw">
      <span class="lt-rank num" aria-hidden="true">${i + 1}</span>${face(p.photo, p.name)}
      <button type="button" class="lt-who" data-ltopen="${esc(key)}" data-line="${r.line}" data-side="${r.side}"><b>${esc(p.name)}</b><span class="lt-say">${esc(T().why(r, statName(m, r.k), TR.q, m).text)}</span><small>${esc([p.team && p.opp ? `${p.team} vs ${p.opp}` : p.team, start ? when(start) : '', p.pos].filter(Boolean).join(' · '))}</small><span class="sr-only">, open the player page</span></button>
      <span class="lt-prop"><small>${r.posted ? lineLbl(m) : 'Your line'}</small><b>${word} ${fmt(r.line)}</b><small>${esc(statName(m, r.k))}</small>${edgeChip(r, m)}</span>
      ${hitBig(r, r.side, r.line)}
      <span class="lt-avg" title="${esc(`Average ${statName(m, r.k).toLowerCase()} in these ${r.n} games, against the line`)}"><small>Avg</small><b class="num">${fmt(r.avg)}</b><small class="${r.diff > 0 ? 'is-up' : r.diff < 0 ? 'is-dn' : ''}">${sgn(r.diff)} vs line</small></span>
      <span class="lt-chart">${bars(r.games, r.line, r.side, { stat: statName(m, r.k) })}<small>${zeroNote(r.games)}${r.short ? `Only ${gamesWord(r.n)} match` : `n = ${r.n}`}</small></span>
      <span class="lt-end">${acts(p, r.k, r.line, r.side, m)}<button type="button" class="ib lt-exp" data-ltexp="${esc(key)}" aria-expanded="${open}" aria-controls="${id}" title="Splits">${ic('down', 18)}<span class="sr-only">Splits for ${esc(p.name)}</span></button></span></div>
      <div class="lt-x" id="${id}"${open ? '' : ' hidden'} data-ltsplit="${esc(key)}" data-line="${r.line}" data-side="${r.side}"></div></li>`;
  }

  /* ---------- Streaks ---------- */
  const SK = { stat: 'all', side: 'all', min: 4, who: 'all', sort: 'run', win: 10, rate: '', shown: 30 };
  const SK_SORTS = [['run', 'Longest run'], ['edge', 'vs market'], ['rate', 'Hit rate']];
  function streaksPage(el) {
    const st = pool(), m = st.m;
    const stats = m ? statsWithLines(m) : [], groups = T().groups(V.sport).filter(g => g[0] !== 'ALL');
    if (m && SK.stat !== 'all' && !stats.some(s => s[0] === SK.stat)) SK.stat = 'all';
    // the Prop Board's chips (kit-chip): one labelled row per question, a radio group each (arrow keys move along it)
    const row = (key, label, opts, val) => { const on = opts.some(o => String(o[0]) === String(val));
      return `<div class="lt-fg"><span class="lt-fl" id="lts-${key}">${esc(label)}</span><div class="lt-fc" role="radiogroup" aria-labelledby="lts-${key}">${opts.map(([v, l, n], i) => { const c = String(v) === String(val);
        return `<button type="button" class="kit-chip lt-chip" role="radio" aria-checked="${c}" tabindex="${c || (!on && i === 0) ? 0 : -1}" data-sk="${key}" data-v="${esc(v)}">${esc(l)}${n != null ? `<span class="kit-chip-n num" aria-label="${n} ${n === 1 ? 'line' : 'lines'}">${n}</span>` : ''}</button>` }).join('')}</div></div>` };
    const bar = !m ? '' : `<section class="card lt-q lt-sq" aria-label="Filter streaks"><div class="lt-fbar">
      ${row('stat', 'Prop', [['all', 'Every prop'], ...stats.map(([k, l, n]) => [k, l, n])], SK.stat)}
      ${row('min', 'Streak length', [[3, '3+'], [4, '4+'], [5, '5+'], [6, '6+'], [8, '8+'], [10, '10+']], SK.min)}
      ${row('win', 'Hit rate over', [[5, 'L5'], [10, 'L10'], [20, 'L20']], SK.win)}
      ${row('rate', 'Hit rate at least', [['', 'Any'], ['0.6', '60%'], ['0.7', '70%'], ['0.8', '80%']], SK.rate)}
      ${row('side', 'Streak', [['all', 'Hits and misses'], ['over', 'Hit streaks (overs)'], ['under', 'Miss streaks (unders)']], SK.side)}
      ${groups.length > 1 ? row('who', 'Position', [['all', 'Every position'], ...groups.map(g => [g[0], g[1]])], SK.who) : ''}
      ${row('sort', 'Sort by', SK_SORTS, SK.sort)}
    </div></section>`;
    let res = '';
    if (!m) res = waiting(st, 'today’s streaks');
    else if (!stats.length) res = noLines('A streak is counted against tonight’s line, so there is nothing to count yet.');
    else {
      const byEdge = SK.sort === 'edge', byRate = SK.sort === 'rate', run = T().streaks(m, { ...SK, rate: +SK.rate || 0 });
      const all = byEdge ? T().sortRows(run, 'edge', m) : (run.forEach(r => { r.edge = T().edge(m, r) }), byRate ? run.sort((a, b) => (b.hr.rate ?? -1) - (a.hr.rate ?? -1) || b.hr.dec - a.hr.dec || b.n - a.n) : run);
      const v = SK.every ? { rows: all, hidden: 0 } : T().vary(all, byEdge ? { per: 2, key: r => r.edge?.pts == null ? 'none' : Math.round(r.edge.pts) } : byRate ? { per: 2, key: r => r.hr.rate == null ? 'none' : Math.round(r.hr.rate * 20) } : { per: 2 }), out = v.rows, shown = out.slice(0, SK.shown);
      res = `<div class="lt-rh"><h2 class="lt-count" id="ltRc">${out.length ? `${out.length} active ${out.length === 1 ? 'streak' : 'streaks'}` : 'No streaks that long'}</h2><p class="kit-meta">of ${SK.min}+ games in a row against the line ${esc(night(m))} · ${SK.rate ? `hit ${Math.round(SK.rate * 100)}%+ of the last ${SK.win} · ` : ''}${byEdge ? 'biggest hit rate vs market first' : byRate ? `best L${SK.win} hit rate first` : 'longest first'} · bars show the last 12 games, the run in full colour</p></div>`
        + (v.hidden || SK.every ? `<p class="kit-meta lt-vary">${SK.every ? 'Showing every streak.' : `Up to 2 streaks per player, so more players get a turn: ${v.hidden} more hidden.`} <button type="button" class="lk" data-lt="every">${SK.every ? 'Up to 2 per player' : 'Show every streak'}</button></p>` : '')
        + (out.length ? `<ol class="lt-list is-streaks">${shown.map((r, i) => streakRow(r, i, m)).join('')}</ol>${out.length > shown.length ? `<button type="button" class="bt ghost sm lt-more" data-lt="more">Show ${Math.min(30, out.length - shown.length)} more</button>` : ''}`
        : empty('No run that long right now', `Lower the minimum to ${Math.max(3, SK.min - 2)} games, or choose both sides.`, { label: 'Show runs of 3 or more', attrs: 'data-sk="min" data-v="3"' }));
    }
    const none = m && !stats.length;
    el.innerHTML = frame('streaks', `${none ? '' : bar}<section class="lt-res" aria-labelledby="${m && !none ? 'ltRc' : 'ltH'}" aria-busy="${!m && !st.err && !st.slow}">${res}</section>`, m);
  }
  // a streak's why line: the run, the games on record, and the season split that backs it (5+ games, as Trend Finder)
  function streakWhy(r, m) { const word = r.side === 'under' ? 'Under' : 'Over', w = T().why({ ...r, hit: r.l10.hit, dec: r.l10.dec, rate: r.l10.rate }, statName(m, r.k), {}, m);
    return `${word} ${fmt(r.line)} ${statName(m, r.k).toLowerCase()} in ${r.n} straight, n = ${r.total} on record${w.extra ? `, ${w.extra.hit} of ${w.extra.dec} ${w.extra.label}` : ''}` }
  function streakRow(r, i, m) {
    const p = r.p, word = r.side === 'under' ? 'Under' : 'Over', start = r.lineInfo?.start || p.start, key = `${p.name}|${r.k}`;
    return `<li class="lt-row"><div class="lt-rw is-streak">
      ${face(p.photo, p.name)}
      <button type="button" class="lt-who" data-ltopen="${esc(key)}" data-line="${r.line}" data-side="${r.side}"><b>${esc(p.name)}</b><span class="lt-say">${esc(streakWhy(r, m))}</span><small>${esc([p.team && p.opp ? `${p.team} vs ${p.opp}` : p.team, start ? when(start) : ''].filter(Boolean).join(' · '))}</small><span class="sr-only">, open the prop page</span></button>
      <span class="lt-prop"><small>${lineLbl(m)}</small><b>${word} ${fmt(r.line)}</b><small>${esc(statName(m, r.k))}</small>${edgeChip(r, m)}</span>
      <span class="lt-run ${r.side === 'under' ? 'is-under' : 'is-over'}" title="${esc(`${word} ${fmt(r.line)} in each of the last ${r.n} games, out of ${r.total} on record`)}">${K().streak({ games: r.games, line: r.line, side: 'over', min: 1 })}<small>${r.side === 'under' ? 'Miss streak' : 'Hit streak'} · ${r.total} games</small></span>
      <span class="lt-l10" title="${esc(`Last ${r.hr.win} games: ${word.toLowerCase()} ${fmt(r.line)} in ${r.hr.hit} of ${r.hr.dec}`)}">${K().hr({ label: `Last ${r.hr.win}`, short: `L${r.hr.win}`, hit: r.hr.hit, dec: r.hr.dec, n: r.hr.n, push: r.hr.push, rate: r.hr.rate })}</span>
      <span class="lt-chart">${bars(r.games, r.line, r.side, { n: 12, hi: r.n, stat: statName(m, r.k) })}${zeroNote(r.games, 12) ? `<small>${zeroNote(r.games, 12).replace(/ · $/, '')}</small>` : ''}</span>
      <span class="lt-end">${acts(p, r.k, r.line, r.side, m)}</span></div></li>`;
  }

  /* ---------- Matchups (defense vs position) ---------- */
  const MU = { stat: '', tonight: true, cell: '', grp: '', win: '10', side: 'over', sort: 'best' };
  const DVP_PREF = { nba: ['pts', 'reb', 'ast', '3pm', 'pra'], wnba: ['pts', 'reb', 'ast', '3pm', 'pra'], nfl: ['pyd', 'ryd', 'reyd', 'rec', 'td'], nhl: ['sog', 'pts', 'goals', 'sv'], mlb: ['pk', 'h', 'tb', 'hrr', 'pha'], soccer: ['shots', 'sot', 'goals', 'ga'] };
  function heat(c) {
    if (!c || !c.rank) return '';
    const t = c.of > 1 ? (c.rank - 1) / (c.of - 1) : .5, soft = t < .5, a = Math.round(Math.abs(.5 - t) * 2 * 42);
    return a < 4 ? '' : `--lt-heat:color-mix(in oklab,var(${soft ? '--k-hit' : '--k-miss'}) ${a}%,transparent)`;
  }
  // a rank chip: the easiest third green, the toughest third red, the middle plain (always with the number and a word, never colour alone)
  // rank 1 allows the most: easy for an over, tough for an under (MU.side flips the colour, never the rank)
  const rankTone = c => { const r = c.of > 1 ? (c.rank - 1) / (c.of - 1) : .5, t = MU.side === 'under' ? 1 - r : r; return t <= 1 / 3 ? ['is-easy', 'Easy'] : t >= 2 / 3 ? ['is-tough', 'Tough'] : ['', 'Middle'] };
  // the shared heat: green where the defense helps the chosen side, red where it hurts, stronger the further from even
  const muHeat = (diff, max) => { const v = (MU.side === 'under' ? -1 : 1) * (diff || 0), a = max > 0 ? Math.round(Math.min(1, Math.abs(v) / max) * 42) : 0;
    return a < 6 ? '' : `--lt-heat:color-mix(in oklab,var(${v > 0 ? '--k-hit' : '--k-miss'}) ${a}%,transparent)` };
  const rankChip = c => { const [cls, word] = rankTone(c); return `<span class="lt-rk ${cls}"><b class="num">${c.rank}</b><span class="sr-only"> of ${c.of}, ${word.toLowerCase()}</span></span>` };
  function matchupsPage(el) {
    const st = pool(), m = st.m;
    const cols = m ? m.cols.filter(k => m.players.some(p => p.all.some(g => g.v[k] != null))) : [];
    if (m && !cols.includes(MU.stat)) MU.stat = (DVP_PREF[V.sport] || []).find(k => cols.includes(k)) || cols[0] || '';
    // tonight's games: the pool's opponents (from the schedule the market service matched) and the market feed's own
    // (each open line's team and opponent), so a pool read before the schedule answered still knows who plays
    const mkOpp = new Map(); for (const x of (m && !m.slate && window.flMarkets?.open?.(V.sport)) || []) if (x.team && x.opp) mkOpp.set(String(x.opp).toUpperCase(), x.team);
    const tonightOpp = m ? new Set([...m.players.map(p => String(p.opp || '').toUpperCase()).filter(Boolean), ...mkOpp.keys()]) : new Set();
    const gl = m ? T().groups(V.sport) : [], multi = gl.length > 1;
    if (m && !(MU.grp === '*' && multi) && !gl.some(g => g[0] === MU.grp)) MU.grp = multi ? gl[0][0] : gl[0]?.[0] || '*';
    const chip = (key, v, l, on) => `<button type="button" class="kit-chip lt-chip" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-mu="${key}" data-v="${esc(v)}">${esc(l)}</button>`;
    const row = (key, label, opts, val) => `<div class="lt-fg"><span class="lt-fl" id="ltm-${key}">${esc(label)}</span><div class="lt-fc" role="radiogroup" aria-labelledby="ltm-${key}">${opts.map(([v, l]) => chip(key, v, l, String(v) === String(val))).join('')}</div></div>`;
    const bar = !m || !cols.length ? '' : `<section class="card lt-q" aria-label="Choose what to rank"><div class="lt-fbar">
      ${row('stat', 'Stat allowed', cols.map(k => [k, statName(m, k)]), MU.stat)}
      ${multi ? row('grp', 'Position', [...gl.map(g => [g[0], g[1]]), ['*', 'All positions']], MU.grp) : ''}
      ${row('win', 'Games', [['10', 'Each defense’s last 10'], ['season', 'This season']], MU.win)}
      ${row('side', 'Colour for', [['over', 'Overs'], ['under', 'Unders']], MU.side)}
      ${row('sort', 'Sort by', [['best', MU.side === 'under' ? 'Best for unders' : 'Best for overs'], ['n', 'Most games'], ['team', 'Team A–Z']], MU.sort)}
      ${tonightOpp.size ? row('tonight', 'Teams', [['1', m.slate ? `Opponents ${night(m)} (${tonightOpp.size})` : `Tonight’s opponents (${tonightOpp.size})`], ['0', 'Every team']], MU.tonight ? '1' : '0') : ''}
    </div></section>`;
    let res = '';
    if (!m) res = waiting(st, 'the matchups');
    else if (!m.players.length) res = noLines('Matchups are counted from the recent games of players with lines today, so there is nothing to rank yet.');
    else if (!cols.length) res = empty(`No ${SPN(V.sport)} game logs to rank yet`, 'Pick another sport above, or check back once lines are up.');
    else {
      const last = MU.win === 'season' ? 0 : 10, d = window.flMatchups.table(V.sport, MU.stat, { last }), name = statName(m, MU.stat), lower = name.toLowerCase();
      const label = k => k === '*' ? 'All positions' : gl.find(g => g[0] === k)?.[1] || k;
      const facing = team => m.players.filter(p => String(p.opp || '').toUpperCase() === team.toUpperCase()).map(p => p.team).find(Boolean) || mkOpp.get(team.toUpperCase()) || '';
      // the Prop Board, filtered to the players facing this defense tonight: the board's own team value from the market feed
      // (flMarkets, the rows the board lists), else the pool's; this stat only
      const boardTeam = team => { const c = {}; for (const x of window.flMarkets?.open?.(V.sport) || []) if (x.team && String(x.opp || '').toUpperCase() === team.toUpperCase()) c[x.team] = (c[x.team] || 0) + 1;
        return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || facing(team) };
      const pbLink = t => { const bt = boardTeam(t.team); if (!bt) return '';
        const href = `#/lab/explorer?${new URLSearchParams({ sport: V.sport, stat: MU.stat, team: bt })}`;
        return `<a class="lt-pbl" href="${esc(href)}" aria-label="${esc(`Prop Board: ${bt} players’ ${lower} lines against ${t.team} ${night(m)}`)}">${esc(bt)} props ${ic('right', 14)}</a>` };
      // a defense with no props tonight says when it plays next (the schedule in the pool), not "No game tonight" on every row
      const noGame = team => { const x = nextGame(m, team);
        return x ? `<span class="lt-pbn lt-next"><small>${x.today ? 'No props yet' : 'Next game'}</small>${esc(x.text)}</span>`
          : `<span class="lt-pbn">${Object.keys(m.next || {}).length ? 'Nothing on the schedule this week' : `No props ${esc(night(m))}`}</span>` };
      const k = MU.grp, all = d.teams.filter(t => t.cells[k]), shownT = all.filter(t => !MU.tonight || !tonightOpp.size || tonightOpp.has(String(t.team).toUpperCase()));
      const un = MU.side === 'under', byBest = (a, b) => (un ? b.cells[k].rank - a.cells[k].rank : a.cells[k].rank - b.cells[k].rank);
      const ranked = shownT.filter(t => t.cells[k].rank).sort(MU.sort === 'n' ? (a, b) => b.cells[k].n - a.cells[k].n || byBest(a, b) : MU.sort === 'team' ? (a, b) => a.team.localeCompare(b.team) : byBest), few = shownT.filter(t => !t.cells[k].rank);
      const maxD = Math.max(0, ...ranked.map(t => Math.abs(t.cells[k].diff || 0)));
      const sortSay = MU.sort === 'n' ? 'most player games first' : MU.sort === 'team' ? 'by team' : un ? 'best for unders first (allows the least)' : 'best for overs first (allows the most)';
      const aria = col => (MU.sort === 'team' && col === 'team') ? 'ascending' : (MU.sort === 'n' && col === 'n') ? 'descending' : (MU.sort === 'best' && col === 'rank') ? (un ? 'descending' : 'ascending') : '';
      const thS = (col, txt, cls = '') => `<th scope="col"${cls ? ` class="${cls}"` : ''}${aria(col) ? ` aria-sort="${aria(col)}"` : ''}>${txt}${aria(col) ? `<span class="lt-sorted" aria-hidden="true">${aria(col) === 'ascending' ? '↑' : '↓'}</span>` : ''}</th>`;
      const of = all.find(t => t.cells[k].rank)?.cells[k].of || 0, win = last ? 'in each defense’s last 10 games' : 'this season';
      // the softest spots tonight with the props they touch (in the chosen position)
      const soft = [];
      // for unders, the defenses that allow the least (the bottom of the ranking)
      const near = c => { const cut = Math.max(3, Math.round(c.of / 6)); return un ? c.rank > c.of - cut : c.rank <= cut };
      for (const t of d.teams) if (tonightOpp.has(String(t.team).toUpperCase())) { const c = t.cells[k]; if (!c?.rank || !near(c)) continue;
        const aff = T().affected(m, t.team, k, MU.stat); if (aff.length) soft.push({ t, k, c, aff }) }
      soft.sort((a, b) => (un ? b.c.rank - a.c.rank || a.c.diff - b.c.diff : a.c.rank - b.c.rank || b.c.diff - a.c.diff));
      const softHtml = soft.length ? `<section class="lt-soft" aria-labelledby="ltSoftH"><h2 class="lt-count" id="ltSoftH">${un ? 'Best matchups for unders' : 'Easiest matchups'} ${esc(night(m))}</h2><div class="lt-softg">${soft.slice(0, 4).map(s => `
        <button type="button" class="card lt-sc" data-mucell="${esc(s.t.team)}|${esc(s.k)}">${rankChip(s.c)}
          <span class="lt-sc-t"><b>${esc(s.t.team)} allows the ${un ? (s.c.rank === s.c.of ? 'fewest' : `${T().ord(s.c.of - s.c.rank + 1)}-fewest`) : s.c.rank === 1 ? 'most' : `${T().ord(s.c.rank)}-most`} ${esc(lower)} to ${esc(label(s.k).toLowerCase())}</b>
          <small>${sgn(s.c.diff)} against those players’ own average · n = ${s.c.n} player games in ${s.c.games} ${s.c.games === 1 ? 'game' : 'games'}</small>
          <small class="lt-sc-p">${s.aff.slice(0, 3).map(a => esc(a.p.name)).join(', ')}${s.aff.length > 3 ? ` +${s.aff.length - 3}` : ''} ${m.slate ? 'faced' : s.aff.length === 1 ? 'faces' : 'face'} them ${esc(night(m))}</small></span></button>`).join('')}</div></section>` : '';
      const trow = t => { const c = t.cells[k], on = MU.cell === `${t.team}|${k}`, tn = tonightOpp.has(String(t.team).toUpperCase()) && facing(t.team);
        const aria = `${t.team}: ${fmt(c.avg)} ${lower} a game to ${label(k).toLowerCase()}, ${sgn(c.diff)} against those players’ own average. Rank ${c.rank} of ${c.of}. n = ${c.n} player games in ${c.games} games.`;
        return `<tr class="${tn ? 'is-tonight' : ''}${on ? ' on' : ''}"><td>${rankChip(c)}</td><th scope="row"><button type="button" class="lt-mut" data-mucell="${esc(t.team)}|${esc(k)}" aria-pressed="${on}" aria-label="${esc(aria)}"><b>${esc(t.team)}</b>${tn ? `<small>vs ${esc(facing(t.team))} ${esc(night(m))}</small>` : ''}</button></th>
          <td class="n num lt-mh" data-l="Allowed"><span class="lt-mhv" style="${muHeat(c.diff, maxD)}">${fmt(c.avg)}</span></td><td class="n num lt-mh" data-l="Vs own avg"><span class="lt-mhv" style="${muHeat(c.diff, maxD)}">${sgn(c.diff)}</span></td><td class="n num lt-mun" data-l="n">${c.n}<small> in ${c.games} g</small></td>
          <td class="lt-pbc" data-l="${esc(m.slate ? `Props ${night(m)}` : 'Props tonight')}">${tn ? pbLink(t) : `${noGame(t.team)}`}</td></tr>` };
      const table = ranked.length ? `<div class="lt-hw"><table class="kit-table lt-mutab lt-stk"><caption class="lt-cap"><span>${esc(name)} allowed to ${esc(label(k).toLowerCase())} ${esc(win)}. 1 allows the most above each player’s own average. Sorted ${esc(sortSay)}; green helps ${un ? 'an under' : 'an over'}, red hurts it.</span></caption>
        <colgroup><col class="c-rk"><col class="c-tm"><col><col><col><col class="c-pb"></colgroup>
        <thead><tr>${thS('rank', 'Rank')}${thS('team', 'Defense')}<th scope="col" class="n">Allowed</th><th scope="col" class="n">Vs own avg</th>${thS('n', 'n', 'n')}<th scope="col">${m.slate ? `Props ${esc(night(m))}` : 'Props tonight'}</th></tr></thead>
        <tbody>${ranked.map(trow).join('')}</tbody></table></div>
        <div class="lt-legend">${un ? `<span class="lt-rk is-easy"><b>${of || 30}</b></span><span>Good for unders: bottom third</span><span class="lt-rk"><b>·</b></span><span>Middle</span><span class="lt-rk is-tough"><b>1</b></span><span>Bad for unders: top third</span>`
          : `<span class="lt-rk is-easy"><b>1</b></span><span>Easy for overs: top third</span><span class="lt-rk"><b>·</b></span><span>Middle</span><span class="lt-rk is-tough"><b>${of || 30}</b></span><span>Tough: bottom third</span>`}${few.length ? `<span class="lt-lgx">${few.length} ${few.length === 1 ? 'team' : 'teams'} under 5 player games, not ranked: ${few.map(t => `${esc(t.team)} (n = ${t.cells[k].n})`).join(', ')}</span>` : ''}</div>`
        : `<div class="kit-state is-empty lt-none" role="status"><p><b>Not enough games to rank defenses against ${esc(label(k).toLowerCase())} in ${esc(lower)} ${esc(win)}.</b> Each team needs at least 5 player games from players with lines today${MU.tonight && tonightOpp.size ? ', and only tonight’s opponents are shown' : ''}.</p>${MU.tonight && tonightOpp.size ? '<button type="button" class="bt ghost sm" data-mu="tonight" data-v="0">Show every team</button>' : last ? '<button type="button" class="bt ghost sm" data-mu="win" data-v="season">Use this season</button>' : ''}</div>`;
      const [ct, ck] = MU.cell.split('|'), cRow = d.teams.find(t => t.team === ct), cc = cRow?.cells[ck];
      const detail = cc?.rank ? (() => { const aff = T().affected(m, ct, ck, MU.stat);
        return `<section class="card lt-det" aria-labelledby="ltDh" tabindex="-1" id="ltDet"><div class="sec-h"><h2 id="ltDh">${esc(ct)} against ${esc(label(ck).toLowerCase())}</h2><button type="button" class="ib" data-lt="closecell" aria-label="Close">${ic('x', 18)}</button></div>
          <p class="lt-det-s">${rankChip(cc)} <b>${cc.rank === 1 ? 'The most' : `${T().ord(cc.rank)}-most`}</b> ${esc(lower)} allowed of ${cc.of} · ${fmt(cc.avg)} a game · ${sgn(cc.diff)} against those players’ own average · n = ${cc.n} player games in ${cc.games} games, ${cc.players} players, ${esc(win)}</p>
          ${aff.length ? `<h3 class="lb">Props ${esc(night(m))} against ${esc(ct)}</h3><ul class="lt-aff">${aff.map(a => `<li><button type="button" class="lt-affb" data-ltopen="${esc(a.p.name + '|' + a.k)}" data-line="${a.line}" data-side="over">${face(a.p.photo, a.p.name)}<span class="lt-who-t"><b>${esc(a.p.name)}</b><small>${esc([a.p.team, a.p.pos].filter(Boolean).join(' · '))}</small></span><span class="lt-prop"><b>${fmt(a.line)}</b><small>${esc(name)}</small></span>${a.l10.dec >= 5 ? `<span class="lt-hit sm ${tone(a.l10.rate)}"><b>${pc(a.l10.rate)}</b><small>over, L10 ${a.l10.hit}/${a.l10.dec}</small></span>` : '<span class="lt-hit sm"><small>Too few games</small></span>'}</button></li>`).join('')}</ul>`
            : `<p class="kit-meta">No ${esc(label(ck).toLowerCase())} with a ${esc(lower)} line face ${esc(ct)} ${esc(night(m))}.</p>`}</section>` })() : '';
      res = softHtml + detail + table;
    }
    el.innerHTML = frame('matchups', `${bar}<section class="lt-res" aria-labelledby="ltH" aria-busy="${!m && !st.err && !st.slow}">${res}</section>`, m);
  }

  /* ---------- the player tools on the Splits page: each one a section with a "?" that says how it is counted ---------- */
  let whyN = 0;
  // the "?" explainer: a button that opens a short note in place (a disclosure, so it works with a keyboard and a reader)
  const whyParts = (topic, text) => { const id = 'ltw' + (++whyN); return { btn: `<button type="button" class="lt-whyb" aria-expanded="false" aria-controls="${id}" data-ltwhy="${id}" title="How this works"><span aria-hidden="true">?</span><span class="sr-only">How ${esc(topic)} works</span></button>`, panel: `<div class="lt-whyp" id="${id}" hidden role="note"><p>${text}</p></div>` } };
  const why = (topic, text) => { const w = whyParts(topic, text); return w.btn + w.panel };
  const secHead = (title, id, text, meta = '') => `<div class="lt-sech"><h3 class="lt-sect" id="lt-${id}-h">${esc(title)}</h3>${why(title.toLowerCase(), text)}${meta ? `<p class="kit-meta">${meta}</p>` : ''}</div>`;
  // the colour behind a rate: the hit colour above 50%, the miss colour below, stronger the further from 50 (never alone: the number is printed)
  const rateHeat = r => { if (r == null) return ''; const a = Math.round(Math.min(1, Math.abs(r - .5) * 2) * 46); return a < 5 ? '' : `--lt-heat:color-mix(in oklab,var(${r >= .5 ? '--k-hit' : '--k-miss'}) ${a}%,transparent)` };
  const rateCell = (r, label) => r.hidden ? `<td class="lt-hm-c is-few"><span data-lttip="${esc(`${label}: n = ${r.n}${r.dec !== r.n ? ` (${r.dec} decided)` : ''}, too few to rate (5 needed)`)}" tabindex="0">n${r.n}</span></td>`
    : `<td class="lt-hm-c" style="${rateHeat(r.rate)}"><span data-lttip="${esc(`${label}: ${r.hit} of ${r.dec}${r.push ? `, ${r.push} on the line` : ''} · average ${fmt(r.avg)} · n = ${r.n}`)}" tabindex="0"><b>${pc(r.rate)}</b><small>${r.hit}/${r.dec}</small></span></td>`;
  // data-l: the column's name, shown beside the value when a phone stacks the table into cards
  const recRow = (label, r, extra = '') => `<tr class="sp-r${r.hidden ? ' is-few' : ''}"><th scope="row">${esc(label)}${extra}</th><td class="n" data-l="n">${r.n}</td>${r.hidden ? `<td colspan="3" class="lt-wide"><span class="sp-few">Too few games to rate</span></td>`
    : `<td data-l="Hit rate"><span class="kit-hr ${tone(r.rate)}"><b>${pc(r.rate)}</b><span class="kit-hr-f">${r.hit}/${r.dec}</span></span></td><td class="n" data-l="Avg">${fmt(r.avg)}</td><td class="n sp-d ${r.diff > 0 ? 'is-up' : r.diff < 0 ? 'is-dn' : ''}" data-l="vs line">${sgn(r.diff)}</td>`}</tr>`;
  // rows that can't be rated (under 5 games, or a teammate with no shared games) are left out, with a count of them
  const fewNote = n => n ? `<p class="kit-meta lt-few">${n} ${n === 1 ? 'row' : 'rows'} left out: not enough games to rate (${T().MIN_N} needed).</p>` : '';
  const recTable = (cap, all, side, line) => { const few = (all.match(/<tr class="sp-r is-few">/g) || []).length, rows = all.replace(/<tr class="sp-r is-few">[\s\S]*?<\/tr>/g, '');
    return !rows.trim() ? fewNote(few) : recTable1(cap, rows, side, line) + fewNote(few) };
  const recTable1 = (cap, rows, side, line) => `<div class="lt-slw"><table class="kit-table sp-t lt-tt lt-stk"><caption class="sr-only">${esc(cap)}</caption><thead><tr><th scope="col">Games</th><th scope="col" class="n">n</th><th scope="col">${side === 'under' ? 'Under' : 'Over'} ${fmt(line)}</th><th scope="col" class="n">Avg</th><th scope="col" class="n">vs line</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  function histogram(d, side, stat) {
    const W = 560, H = 150, pl = 8, pr = 8, pt = 14, pb = 26, iw = W - pl - pr, ih = H - pt - pb, top = Math.max(...d.bins.map(b => b.c)) || 1, bw = iw / d.bins.length;
    const x = v => pl + (v - d.bins[0].lo) / (d.bins.at(-1).hi - d.bins[0].lo) * iw, over = side !== 'under';
    const cls = b => b.hi <= d.line ? (over ? 'is-u' : 'is-o') : b.lo >= d.line ? (over ? 'is-o' : 'is-u') : 'is-m';
    const bars = d.bins.map((b, i) => { const h = b.c ? Math.max(3, b.c / top * ih) : 0; return `<rect class="lt-hb ${cls(b)}" x="${(pl + i * bw + 1).toFixed(1)}" y="${(pt + ih - h).toFixed(1)}" width="${Math.max(2, bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" data-lttip="${esc(`${fmt(b.lo)} to under ${fmt(b.hi)} ${stat.toLowerCase()}: ${b.c} ${b.c === 1 ? 'game' : 'games'}`)}"/>${b.c === top ? `<text class="lt-hv" x="${(pl + i * bw + bw / 2).toFixed(1)}" y="${(pt + ih - h - 4).toFixed(1)}" text-anchor="middle">${b.c}</text>` : ''}` }).join('');
    const every = Math.ceil(d.bins.length / 7), ticks = d.bins.map((b, i) => i % every ? '' : `<text class="lt-hx" x="${(pl + i * bw).toFixed(1)}" y="${H - 8}">${fmt(b.lo)}</text>`).join('');
    const lx = x(d.line).toFixed(1);
    const say = `${stat}, ${d.n} games: ${d.below} under ${fmt(d.line)}, ${d.at} on it, ${d.above} over. The line sits at the ${Math.round(d.pct * 100)}th percentile. Median ${fmt(d.median)}.`;
    return `<svg class="lt-hist" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(say)}"><line class="lt-hbase" x1="${pl}" x2="${W - pr}" y1="${pt + ih}" y2="${pt + ih}"/>${bars}${ticks}<line class="lt-hl" x1="${lx}" x2="${lx}" y1="${pt - 6}" y2="${pt + ih + 4}"/><text class="lt-hll" x="${lx}" y="${pt - 8 < 6 ? 6 : pt - 6}" text-anchor="middle">${fmt(d.line)}</text></svg>`;
  }
  function playerTools(m, p, k, line, side, stat) {
    const gs = T().games(p, k), word = side === 'under' ? 'under' : 'over', out = {};
    // 1. hit-rate heatmap: every stat with a line, by window
    const hm = T().heatmap(p, side, { any: !!m.slate });
    out.heat = `<section class="lt-tool" id="lt-heat" tabindex="-1" aria-labelledby="lt-heat-h">${secHead('Hit-rate heatmap', 'heat', `Every stat with a line ${esc(night(m))}, against that line, over the last 5, 10, 15 and 20 games and this season. A cell is the share of decided games that went ${word}; green above 50%, red below, stronger the further from 50. A window the player hasn’t filled yet, or under 5 decided games, shows its n and no rate.`, `${word === 'over' ? 'Over' : 'Under'} each line · pick a row to study that stat`)}
      ${hm.length ? `<div class="lt-slw"><table class="kit-table lt-hm"><caption class="sr-only">${esc(p.name)}: hit rate ${word} each line, by window</caption><colgroup><col class="lt-hm-k">${T().WINDOWS.map(() => '<col>').join('')}</colgroup><thead><tr><th scope="col">Stat</th>${T().WINDOWS.map(w => `<th scope="col" class="n">${w[1]}</th>`).join('')}</tr></thead>
        <tbody>${hm.map(r => `<tr${r.k === k ? ' class="on"' : ''}><th scope="row"><button type="button" class="lt-hm-s" data-slstat="${esc(r.k)}"${r.k === k ? ' aria-current="true"' : ''}><b>${esc(statName(m, r.k))}</b><small>${word} ${fmt(r.line)}</small></button></th>${r.cells.map(c => rateCell(c, `${statName(m, r.k)} ${c.label}`)).join('')}</tr>`).join('')}</tbody></table></div>`
        : `<p class="kit-meta">No line is posted for ${esc(p.name)} ${esc(night(m))}, so there is nothing to measure against.</p>`}</section>`;
    // 2. line vs history
    const d = T().distribution(gs, line);
    out.history = `<section class="lt-tool" id="lt-history" tabindex="-1" aria-labelledby="lt-history-h">${secHead('Line vs history', 'history', `Where ${fmt(line)} sits among ${esc(p.name)}’s own ${esc(stat.toLowerCase())} this season (the last 20 games when the season is shorter). The percentile is the share of games below the line, a game on it counting half: at the 80th percentile, 8 in 10 games finished under it. The bars count games in each range.`)}
      ${d.hidden ? `<p class="kit-meta">Only ${gamesWord(d.n)} on record: too few to place the line (5 needed).</p>` : `<div class="lt-histw"><div class="lt-pct"><b class="num">${Math.round(d.pct * 100)}<small>th</small></b><span>percentile of ${fmt(line)}</span><small>${d.below} under · ${d.at} on · ${d.above} over</small><small>n = ${d.n} games · median ${fmt(d.median)}</small><small>Range ${fmt(d.min)} to ${fmt(d.max)}</small></div>${histogram(d, side, stat)}</div>`}</section>`;
    // 3. rest and travel
    const rt = T().restTravel(gs, line, side);
    out.rest = `<section class="lt-tool" id="lt-rest" tabindex="-1" aria-labelledby="lt-rest-h">${secHead('Rest and travel', 'rest', `From each game’s date and whether it was at home or away. A back-to-back is a game the day after the last one. A road trip counts away games in a row (no more than 6 days apart); “first game home” is the first home game after 2 or more on the road. Under 5 games a row shows its n but no rate.`, `${gamesWord(gs.length)} on record`)}
      ${recTable(`${p.name}: rest and travel`, rt.map(r => recRow(r.label, r)).join(''), side, line)}</section>`;
    // 4. teammate out
    const mo = T().mateOut(m, p, k, line, side);
    out.mates = `<section class="lt-tool" id="lt-mates" tabindex="-1" aria-labelledby="lt-mates-h">${secHead('Teammate out', 'mates', `For each teammate in today’s research pool, the games ${esc(p.name)} played that the teammate didn’t, counted only inside the teammate’s own stored game log (a game is “with” them when they played the same opponent the same day). Shown only with 5 or more games out.`)}
      ${!mo.length ? `<p class="kit-meta">No teammate of ${esc(p.name)} is in today’s pool, so there is no game log to compare with.</p>`
        : recTable(`${p.name} with a teammate out`, mo.map(r => r.hidden ? `<tr class="sp-r is-few"><th scope="row">${esc(r.name)} out</th><td class="n">${r.unmatched ? '–' : r.out.n}</td><td colspan="3" class="lt-wide"><span class="sp-few">${r.unmatched ? 'Their game log doesn’t line up with this player’s, so nothing is counted' : r.out.n ? 'Too few games without them' : 'Never missed a game on record'}</span></td></tr>`
          : recRow(`${r.name} out`, r.out, `<small class="lt-rsub">With them: ${r.in.dec >= T().MIN_N ? `${pc(r.in.rate)}, ${r.in.hit}/${r.in.dec}` : `n${r.in.n}`}</small>`)).join(''), side, line)}</section>`;
    // 5. opponent-adjusted
    const vd = T().vsDefense(m, p, k, line, side), gl = T().groups(m.sport).find(g => g[0] === vd?.grp)?.[1]?.toLowerCase() || 'all positions';
    out.defense = `<section class="lt-tool" id="lt-defense" tabindex="-1" aria-labelledby="lt-defense-h">${secHead('Against soft and tough defenses', 'defense', `Teams ranked by how much ${esc(stat.toLowerCase())} they allow to ${esc(gl)} above those players’ own averages (the Matchups page, from stored game logs). Soft is the ${vd ? (vd.of >= 20 ? 'bottom 10' : `bottom ${vd.cut} of ${vd.of}`) : 'bottom'} (they allow the most), tough the ${vd ? (vd.of >= 20 ? 'top 10' : `top ${vd.cut} of ${vd.of}`) : 'top'}. Each row is the player’s last 10 games against those teams.`, vd ? `${vd.of} teams ranked` : '')}
      ${!vd ? `<p class="kit-meta">Too few teams have 5 or more games against ${esc(gl)} to rank them yet.</p>`
        : recTable(`${p.name} against soft and tough defenses`, [recRow('Last 10, any opponent', vd.all), recRow(`Last 10 vs soft defenses`, vd.soft), recRow(`Last 10 vs tough defenses`, vd.tough)].join(''), side, line)}</section>`;
    return out;
  }

  /* ---------- Splits: one player, one stat, every split ---------- */
  const SL = { who: '', stat: '', line: '', side: 'over', mate: '' };
  /* the Splits page's cards: last 5 vs season, home and away, rest, and the 10 toughest vs 10 softest defenses (last 10
     against each). Each row: its rate with hit/decided and n, or n alone under 5 games, and its last games as bars */
  function splitCards(m, p, k, line, side, name, gs) {
    const sea = T().season(gs), rec = list => ({ ...T().record(list, line, side), games: list });
    const restOk = g => g.rest != null && g.rest <= 30;
    const dv = T().vsDefense(m, p, k, line, side);
    const cards = [
      ['form', 'Last 5 vs season', [['Last 5', rec(gs.slice(0, 5))], [`Season`, rec(sea)]]],
      ['venue', 'Home and away', [['Home', rec(sea.filter(g => g.home === true))], ['Away', rec(sea.filter(g => g.home === false))]]],
      ['rest', 'Rest', [['Back-to-back', rec(sea.filter(g => restOk(g) && g.rest === 0))], ['1 day', rec(sea.filter(g => restOk(g) && g.rest === 1))], ['2+ days', rec(sea.filter(g => restOk(g) && g.rest >= 2))]]],
      dv ? ['def', `Vs defenses (last 10 each)`, [[`${dv.cut} toughest`, { ...dv.tough }], [`${dv.cut} softest`, { ...dv.soft }]]] : ['def', 'Vs defenses', null],
    ];
    // a split under 5 decided games is left out (not shown as a 0 or "too few"); a card needs two splits left to compare,
    // and the cards say how many splits they left out
    const rowHtml = ([label, r]) => `<li class="lt-cr"><span class="lt-crl">${esc(label)}</span><span class="lt-crr ${tone(r.rate)}"><b class="num">${pc(r.rate)}</b><small>${r.hit} of ${r.dec} · n = ${r.n}</small></span>
        <span class="lt-crc">${r.games?.length ? bars(r.games.slice(0, 10), line, side, { w: 260, h: 40, row: true }) : ''}</span></li>`;
    let left = 0;
    const kept = cards.map(([id, title, rows]) => { const ok = (rows || []).filter(([, r]) => r && r.dec >= T().MIN_N); left += (rows || []).length - ok.length; return ok.length >= 2 ? [id, title, ok] : null }).filter(Boolean);
    if (!kept.length) return `<section class="lt-cards is-none" id="lt-cards" tabindex="-1"><p class="kit-meta lt-few">Too few games in these splits to compare yet: each needs at least ${T().MIN_N} games against this line.</p></section>`;
    // the card's point in one plain line (flTrend.takeaway), from its own rows only, with n
    const take = (id, rows) => { const t = rows && T().takeaway(id, rows, name); return t ? `<p class="lt-take${t.tone ? ' is-' + t.tone : ''}">${esc(t.text)}</p>` : '' };
    return `<section class="lt-cards" id="lt-cards" tabindex="-1" aria-labelledby="lt-cards-h"><h3 class="sr-only" id="lt-cards-h">Split cards</h3>${kept.map(([id, title, rows]) => `<article class="card lt-card" aria-labelledby="lt-c-${id}"><h4 class="lt-ct" id="lt-c-${id}">${esc(title)}</h4>${take(id, rows)}
      <ul class="lt-crs">${rows.map(rowHtml).join('')}</ul></article>`).join('')}${left ? `<p class="kit-meta lt-few">${left} ${left === 1 ? 'split has' : 'splits have'} fewer than ${T().MIN_N} games, so ${left === 1 ? 'it is' : 'they are'} left out.</p>` : ''}</section>`;
  }
  function splitsPage(el) {
    const st = pool(), m = st.m;
    const ps = m ? m.players.slice().sort((a, b) => b.lines.filter(l => l.open).length - a.lines.filter(l => l.open).length || a.name.localeCompare(b.name)) : [];
    const p = m ? m.players.find(x => T().nm(x.name) === T().nm(SL.who)) || ps[0] : null;
    if (p) SL.who = p.name;
    const has = p ? m.cols.filter(k => p.all.some(g => g.v[k] != null)) : [], lined = p ? p.lines.filter(l => l.open).map(l => l.k) : [];
    if (p && !has.includes(SL.stat)) SL.stat = lined.find(k => has.includes(k)) || has[0] || '';
    const ol = p ? T().openLine(p, SL.stat) : null, gs = p ? T().games(p, SL.stat) : [];
    const avg = gs.length ? gs.slice(0, 10).reduce((s, g) => s + g.v, 0) / Math.min(10, gs.length) : 0;
    const line = SL.line !== '' && isFinite(+SL.line) ? +SL.line : ol ? +ol.line : Math.max(.5, Math.floor(avg) + .5);
    const lineSrc = SL.line !== '' ? 'your line' : ol ? (m.slate ? `the line ${night(m)}` : 'tonight’s line') : 'no line posted: the nearest half point to the last 10 average';
    const pick = (name, label, opts, val, cls = '') => sel(name, label, opts, val, cls).replace('data-tq', 'data-slq');
    const bar = !m || !p ? '' : `<section class="card lt-q lt-sq" aria-label="Choose a player and stat"><div class="lt-filt is-row lt-slq">
      <label class="lt-sel is-wide"><span class="lb">Player</span><select class="inp" data-slq="who">${ps.map(x => `<option value="${esc(x.name)}"${x === p ? ' selected' : ''}>${esc(x.name)}${x.team ? ` · ${esc(x.team)}` : ''}</option>`).join('')}</select></label>
      <label class="lt-sel"><span class="lb">Stat</span><select class="inp" data-slq="stat">${[...lined.filter(k => has.includes(k)), ...has.filter(k => !lined.includes(k))].map(k => `<option value="${esc(k)}"${k === SL.stat ? ' selected' : ''}>${esc(statName(m, k))}${lined.includes(k) ? '' : ' (no line)'}</option>`).join('')}</select></label>
      <label class="lt-num"><span class="lb">Line</span><input class="inp" type="number" inputmode="decimal" step="0.5" min="0" name="splitline" autocomplete="off" data-slq="line" value="${esc(fmt(line))}" aria-describedby="ltSlSrc"></label>
      <div class="lt-seg" role="radiogroup" aria-label="Over or under"><span class="lb" aria-hidden="true">Side</span>${[['over', 'Over'], ['under', 'Under']].map(([v, t]) => `<button type="button" class="kit-chip lt-chip" role="radio" aria-checked="${SL.side === v}" data-sl="side" data-v="${v}">${t}</button>`).join('')}</div>
</div>
      <p class="kit-meta" id="ltSlSrc">${SL.line !== '' ? `Your line. <button type="button" class="lk" data-lt="sl-line">Back to ${ol ? 'the posted line' : 'the default'}</button>` : `Line: ${esc(lineSrc)}.`}</p></section>`;
    let res = '';
    if (!m) res = waiting(st, 'the splits');
    else if (!p) res = noLines('Splits cover the players with lines today or the last slate, and none are on record for this sport yet.');
    else if (!gs.length) res = empty(`No ${statName(m, SL.stat).toLowerCase()} on record for ${p.name}`, 'Pick another stat.');
    else {
      const name = statName(m, SL.stat), word = SL.side === 'under' ? 'Under' : 'Over', l10 = T().record(gs.slice(0, 10), line, SL.side);
      const o = { stat: name, line, side: SL.side, opp: p.opp, noMate: true };
      const w = Math.min(760, Math.max(320, (el.clientWidth || 900) - 40));
      const tools = playerTools(m, p, SL.stat, line, SL.side, name);
      res = `<section class="card lt-sl" aria-labelledby="ltSlH">
        <div class="lt-slh">${face(p.photo, p.name)}<div><h2 id="ltSlH">${esc(p.name)}</h2><p class="kit-meta">${esc([p.team && p.opp ? `${p.team} vs ${p.opp} ${night(m)}` : p.team && nextGame(m, p.team) ? `${p.team} · next game ${nextGame(m, p.team).text}` : p.team, p.pos, gamesWord(gs.length) + ' on record'].filter(Boolean).join(' · '))}</p></div>
          <span class="lt-prop"><small>${SL.line !== '' ? 'Your line' : ol ? lineLbl(m) : 'Line'}</small><b>${word} ${fmt(line)}</b><small>${esc(name)}</small></span>
          ${l10.dec >= T().MIN_N ? hitBig(l10, SL.side, line, ' Last 10 games.') : ''}
          <button type="button" class="bt ghost sm" data-ltopen="${esc(p.name + '|' + SL.stat)}" data-line="${line}" data-side="${SL.side}">Open player page</button></div>
        <nav class="lt-jump" aria-label="Jump to a tool">${[['cards', 'Split cards'], ['heat', 'Hit-rate heatmap'], ['history', 'Line vs history'], ['splits', 'Splits'], ['rest', 'Rest and travel'], ['mates', 'Teammate out'], ['defense', 'Vs defenses']].map(([id, t]) => `<a class="cx sm" href="#lt-${id}" data-ltjump="${id}">${t}</a>`).join('')}</nav>
        ${splitCards(m, p, SL.stat, line, SL.side, name, gs)}
        ${tools.heat}
        <div class="lt-slg"><div class="lt-slt" id="lt-splits" tabindex="-1">${secHead('Every split', 'splits', `Each row counts ${esc(p.name)}’s games in that split against ${fmt(line)}: how many cleared it on the ${SL.side} side, out of the games that didn’t land on the line. Under 5 games a row shows its n but no rate.`)}<div class="lt-slw">${window.flSplits.table(gs, o)}</div></div>
          <div class="lt-slc"><h3 class="lb">Last ${Math.min(20, gs.length)} games</h3>${K().bars({ games: gs, line, side: SL.side, stat: name, size: 'full', n: 20, w, switch: true, zeros: 'label' })}</div></div>
        ${tools.history}${tools.rest}${tools.mates}${tools.defense}</section>`;
    }
    el.innerHTML = frame('splits', `${bar}<section class="lt-res" aria-labelledby="${p ? 'ltSlH' : 'ltH'}" aria-busy="${!m && !st.err && !st.slow}">${res}</section>`, m);
  }

  /* ---------- addresses ---------- */
  function readQs(page, qs) {
    const u = new URLSearchParams(String(qs || '')), sp = u.get('sport');
    if (sp && SPORT_OK.has(sp)) V.sport = sp;
    if (page === 'trends') { const f = T().fromQuery(qs); if ([...u.keys()].some(k => k !== 'sport')) TR.q = { ...Q0, ...f.q } }
    if (page === 'streaks') { for (const k of ['stat', 'side', 'who']) if (u.get(k)) SK[k] = u.get(k).slice(0, 12); SK.sort = SK_SORTS.some(x => x[0] === u.get('sort')) ? u.get('sort') : 'run'; if (u.get('min')) SK.min = Math.max(2, Math.min(20, parseInt(u.get('min')) || 4));
      SK.win = [5, 20].includes(+u.get('win')) ? +u.get('win') : 10; SK.rate = ['0.6', '0.7', '0.8'].includes(u.get('rate')) ? u.get('rate') : '' }
    if (page === 'matchups') { if (u.get('stat')) MU.stat = u.get('stat').slice(0, 12); MU.grp = (u.get('pos') || '').slice(0, 4); MU.side = u.get('side') === 'under' ? 'under' : 'over'; MU.sort = ['n', 'team'].includes(u.get('sort')) ? u.get('sort') : 'best'; MU.win = u.get('win') === 'season' ? 'season' : '10'; if (u.has('tonight')) MU.tonight = u.get('tonight') !== '0'; MU.cell = (u.get('cell') || '').slice(0, 16) }
    if (page === 'splits') { if (u.get('player')) SL.who = u.get('player').slice(0, 60); if (u.get('stat')) SL.stat = u.get('stat').slice(0, 12); SL.side = u.get('side') === 'under' ? 'under' : 'over';
      SL.line = u.has('line') && isFinite(parseFloat(u.get('line'))) ? String(Math.max(0, parseFloat(u.get('line')))) : ''; SL.mate = (u.get('mate') || '').slice(0, 60) }
  }
  function qsOf(page) {
    if (page === 'trends') return T().toQuery(TR.q, V.sport);
    const u = new URLSearchParams({ sport: V.sport });
    if (page === 'streaks') { if (SK.stat !== 'all') u.set('stat', SK.stat); if (SK.side !== 'all') u.set('side', SK.side); if (SK.who !== 'all') u.set('who', SK.who); if (SK.sort !== 'run') u.set('sort', SK.sort); u.set('min', SK.min); if (SK.win !== 10) u.set('win', SK.win); if (SK.rate) u.set('rate', SK.rate) }
    if (page === 'matchups') { if (MU.stat) u.set('stat', MU.stat); if (MU.grp) u.set('pos', MU.grp); if (MU.win === 'season') u.set('win', 'season'); if (MU.side === 'under') u.set('side', 'under'); if (MU.sort !== 'best') u.set('sort', MU.sort); if (!MU.tonight) u.set('tonight', '0'); if (MU.cell) u.set('cell', MU.cell) }
    if (page === 'splits') { if (SL.who) u.set('player', SL.who); if (SL.stat) u.set('stat', SL.stat); if (SL.side !== 'over') u.set('side', SL.side); if (SL.line !== '') u.set('line', SL.line); if (SL.mate) u.set('mate', SL.mate) }
    return u.toString();
  }
  const DRAW = { trends: trendsPage, streaks: streaksPage, matchups: matchupsPage, splits: splitsPage };
  function redraw(keepFocus) {
    if (!V.host?.isConnected) return;
    const a = document.activeElement, sig = a && V.host.contains(a) ? [a.dataset.tq || a.dataset.skq || a.dataset.muq || a.dataset.slq || '', a.dataset.ltsport || a.dataset.labsport || '', a.dataset.tc ? 'tc' + a.dataset.tc + a.dataset.v : a.dataset.mu ? 'mu' + a.dataset.mu + a.dataset.v : a.dataset.sk ? a.dataset.sk + a.dataset.v : a.dataset.sl ? 'sl' + a.dataset.sl + a.dataset.v : '', a.dataset.mucell || '', a.dataset.ltexp || '', a.dataset.lt || ''] : null;
    DRAW[V.page](V.host); address(qsOf(V.page)); mountSplits();
    if (keepFocus !== false && sig) { const s = sig[0] ? `[data-tq="${sig[0]}"],[data-skq="${sig[0]}"],[data-muq="${sig[0]}"],[data-slq="${sig[0]}"]` : sig[1] ? `[data-ltsport="${sig[1]}"],[data-labsport="${sig[1]}"]` : sig[3] ? `[data-mucell="${CSS.escape(sig[3])}"]` : sig[4] ? `[data-ltexp="${CSS.escape(sig[4])}"]` : sig[5] ? `[data-lt="${sig[5]}"]` : '';
      const b = sig[2] ? ([...V.host.querySelectorAll('[data-sk],[data-sl],[data-tc],[data-mu]')].find(x => (x.dataset.tc ? 'tc' + x.dataset.tc : x.dataset.mu ? 'mu' + x.dataset.mu : x.dataset.sl ? 'sl' + x.dataset.sl : x.dataset.sk) + x.dataset.v === sig[2]) || (sig[2].startsWith('tc') ? V.host.querySelector(`[data-tc="${sig[2].slice(2).replace(/[^a-zA-Z]+$/, '')}"][aria-checked="true"]`) : null)) : s ? V.host.querySelector(s) : null; b?.focus({ preventScroll: true }) }
    // a sport chosen on Lab Core's shared picker: the page may be drawn more than once as the address settles, so the chip keeps focus through all of them
    if (V.refocus && Date.now() - V.refocus.at < 2000 && (!document.activeElement || document.activeElement === document.body)) V.host.querySelector(`[data-labsport="${CSS.escape(V.refocus.k)}"]`)?.focus({ preventScroll: true });
  }
  function mountSplits() {
    const m = window.flPool.get(V.sport); if (!m || !window.flSplits) return;
    V.host.querySelectorAll('[data-ltsplit]:not([hidden])').forEach(box => { const [name, k] = box.dataset.ltsplit.split('|'), p = m.players.find(x => x.name === name); if (!p) return;
      window.flSplits.mount(box, { sport: V.sport, name, stat: statName(m, k), line: +box.dataset.line, side: box.dataset.side, opp: p.opp, games: T().games(p, k) }) });
  }

  /* ---------- events (one set for the three pages) ---------- */
  function onClick(e) {
    const t = e.target;
    const sp = t.closest('[data-ltsport]'); if (sp) { if (sp.dataset.ltsport === V.sport && !sp.closest('.kit-state')) return; setSport(sp.dataset.ltsport, 'user'); TR.open.clear(); MU.cell = ''; TR.shown = SK.shown = 30; redraw(); return say(`${SPN(V.sport)} selected`) }
    const st = t.closest('[data-ltstart]'); if (st) { const m = window.flPool.get(V.sport), s = T().starters(m)[+st.dataset.ltstart]; if (!s) return; TR.q = { ...Q0, ...s[1] }; TR.shown = 30; redraw(false); V.host.querySelector('#ltRc')?.scrollIntoView({ block: 'nearest' }); return say(`${s[0]}: ${V.host.querySelector('#ltRc')?.textContent || ''}`) }
    const op = t.closest('[data-ltopen]'); if (op) { const [name, k] = op.dataset.ltopen.split('|'), p = window.flPool.get(V.sport)?.players.find(x => x.name === name); return p && openProp(p, k, +op.dataset.line, op.dataset.side) }
    const ex = t.closest('[data-ltexp]'); if (ex) { const k = ex.dataset.ltexp; TR.open.has(k) ? TR.open.delete(k) : TR.open.add(k); return redraw() }
    const mc2 = t.closest('[data-mu]'); if (mc2) { const k = mc2.dataset.mu, v = mc2.dataset.v; if (k === 'tonight') MU.tonight = v === '1'; else { MU[k] = v; if (k !== 'win') MU.cell = '' } redraw(); return say(V.host.querySelector('#ltSoftH, .lt-cap, .lt-none')?.textContent || '') }
    const tc = t.closest('[data-tc]'); if (tc) { setQ(tc.dataset.tc, tc.dataset.v); TR.shown = 30; redraw(); return say(V.host.querySelector('#ltRc')?.textContent || '') }
    const sk = t.closest('[data-sk]'); if (sk) { SK[sk.dataset.sk] = ['min', 'win'].includes(sk.dataset.sk) ? +sk.dataset.v : sk.dataset.v; SK.shown = 30; redraw(); return say(V.host.querySelector('#ltRc')?.textContent || '') }
    const sl = t.closest('[data-sl]'); if (sl) { SL[sl.dataset.sl] = sl.dataset.v; return redraw() }
    const wy = t.closest('[data-ltwhy]'); if (wy) { const pn = document.getElementById(wy.dataset.ltwhy), open = wy.getAttribute('aria-expanded') !== 'true'; wy.setAttribute('aria-expanded', open); if (pn) pn.hidden = !open; return }
    const hs = t.closest('[data-slstat]'); if (hs) { SL.stat = hs.dataset.slstat; SL.line = ''; redraw(false); V.host.querySelector(`[data-slstat="${CSS.escape(SL.stat)}"]`)?.focus({ preventScroll: true }); return say(`${statName(window.flPool.get(V.sport), SL.stat)} selected`) }
    const jp = t.closest('[data-ltjump]'); if (jp) { e.preventDefault(); const s = document.getElementById('lt-' + jp.dataset.ltjump); s?.scrollIntoView({ block: 'start', behavior: K().reduced() ? 'auto' : 'smooth' }); s?.focus({ preventScroll: true }); return }
    const mc = t.closest('[data-mucell]'); if (mc) { MU.cell = MU.cell === mc.dataset.mucell ? '' : mc.dataset.mucell; redraw(false); if (MU.cell) { const d = document.getElementById('ltDet'); d?.focus({ preventScroll: true }); d?.scrollIntoView({ block: 'nearest', behavior: K().reduced() ? 'auto' : 'smooth' }) } return }
    const a = t.closest('[data-lt]')?.dataset.lt; if (!a) return;
    if (a === 'retry') { V.err = null; V.t0 = 0; window.flPool.load(V.sport, { force: true }).catch(() => {}); return redraw() }
    if (a === 'sl-line') { SL.line = ''; return redraw() }
    if (a === 'every') { SK.every = !SK.every; SK.shown = 30; return redraw() }
    if (a === 'reset') { TR.q = { ...Q0, stat: TR.q.stat }; return redraw() }
    if (a === 'loosen') { TR.q = { ...TR.q, need: 6, of: 10 }; return redraw() }
    if (a === 'more') { if (V.page === 'trends') TR.shown += 30; else SK.shown += 30; return redraw() }
    if (a === 'closecell') { const was = MU.cell; MU.cell = ''; redraw(false); return V.host.querySelector(`[data-mucell="${CSS.escape(was)}"]`)?.focus() }
    if (a === 'copy') { const url = `${location.origin}${location.pathname}#/lab/${V.page}?${qsOf(V.page)}`, b = t.closest('[data-lt]');
      const done = ok => { b.innerHTML = `${ic(ok ? 'check' : 'share', 16)}${ok ? 'Link copied' : 'Copy the address bar'}`; setTimeout(() => { if (b.isConnected) b.innerHTML = `${ic('share', 16)}Copy link` }, 2000); say(ok ? 'Link copied' : 'Copying was blocked. Copy the address from the address bar.') };
      return (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => done(true), () => done(false)) }
  }
  // one Trend Finder answer changed, from a pill or a select: keep need, of and the minimum sample consistent
  function setQ(k, v) { const q = TR.q;
    if (k === 'line') q.line = v === 'custom' ? String(T().openLine(window.flPool.get(V.sport)?.players.find(p => T().openLine(p, q.stat)) || {}, q.stat)?.line ?? 10) : 'posted';
    else if (k === 'lineval') q.line = v === '' ? 'posted' : String(Math.max(0, +v || 0));
    else if (k === 'of') { const f = q.need / q.of; q.of = +v; q.need = Math.max(1, Math.min(q.of, Math.ceil(f * q.of - 1e-9))); if (q.minN && +q.minN > q.of) q.minN = '' }
    else if (k === 'need') { q.need = Math.min(q.of, +v) }
    else if (k === 'minN') { q.minN = v ? +v : ''; if (q.minN && q.of < q.minN) { q.need = Math.round(q.need / q.of * q.minN); q.of = q.minN } }
    else if (k === 'min') q.min = v ? Math.max(0, Math.min(60, +v || 0)) || '' : '';
    else if (k === 'sort') q.sort = v === 'edge' ? '' : v;
    else q[k] = v;
  }
  function onChange(e) {
    const t = e.target, k = t.dataset.tq, s = t.dataset.skq, mu = t.dataset.muq;
    if (k) { setQ(k, t.value); TR.shown = 30; redraw(); return say(V.host.querySelector('#ltRc')?.textContent || '') }
    if (s) { SK[s] = t.value; SK.shown = 30; redraw(); return say(V.host.querySelector('#ltRc')?.textContent || '') }
    if (mu) { if (mu === 'stat') { MU.stat = t.value; MU.cell = '' } else MU.tonight = t.checked; return redraw() }
    const sq = t.dataset.slq;
    if (sq) { if (sq === 'who') { SL.who = t.value; SL.line = ''; SL.mate = '' } else if (sq === 'stat') { SL.stat = t.value; SL.line = '' } else if (sq === 'line') SL.line = t.value === '' ? '' : String(Math.max(0, +t.value || 0)); else SL[sq] = t.value;
      redraw(); return say(sq === 'who' ? `${SL.who}: splits` : 'Splits updated') }
  }
  // the sport pills are one radio group: the arrow keys move along them
  function onKey(e) {
    if (e.key === 'Escape') hideTip();
    const r = e.target.closest?.('[data-ltsport][role="radio"], [data-sk][role="radio"], [data-sl][role="radio"], [data-tc][role="radio"], [data-mu][role="radio"]'); if (!r || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const all = [...r.parentElement.querySelectorAll('[role="radio"]')], i = all.indexOf(r), to = all[(i + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1) + all.length) % all.length];
    e.preventDefault(); to.click();
  }
  function render(page) {
    return (el, qs, api) => {
      const again = V.host === el;   // the same page drawn again (its address changed): keep focus on the control the reader is on
      V.page = page; V.api = api || null; V.explicit = /(^|&)sport=/.test(String(qs || '')); V.tried = null; readQs(page, qs); chooseSport();
      if (V.host !== el) { V.host = el; el.classList.add('lt-page'); el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('toggle', e => { if (e.target.matches?.('.lt-morefil')) TR.more = e.target.open }, true); el.addEventListener('keydown', onKey)
        el.addEventListener('pointerover', e => { const c = e.target.closest?.('[data-lttip]'); if (c) showTip(c) }); el.addEventListener('pointerout', e => { const c = e.target.closest?.('[data-lttip]'); if (c && !c.contains(e.relatedTarget)) hideTip() });
        el.addEventListener('focusin', e => { const c = e.target.closest?.('[data-lttip]'); if (c && c.matches(':focus-visible')) showTip(c); else hideTip() }); el.addEventListener('focusout', hideTip) }
      redraw(again ? undefined : false);
      setTimeout(() => { const a = document.activeElement; if (!a || a === document.body || !el.contains(a)) el.querySelector('#ltH')?.focus({ preventScroll: true }) }, 60);   // never pull focus off a control the reader is on
    };
  }
  // the heat table's tooltip: one floating box, so the table's scroller never clips it (the cell's own label carries the same words)
  function showTip(c) {
    let tip = document.getElementById('ltTip'); if (!tip) { tip = document.createElement('div'); tip.id = 'ltTip'; tip.className = 'lt-tip'; tip.setAttribute('aria-hidden', 'true'); document.body.appendChild(tip) }
    tip.textContent = c.dataset.lttip; tip.hidden = false;
    const r = c.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.round(Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2))) + 'px';
    tip.style.top = Math.round(r.top - th - 8 < 8 ? r.bottom + 8 : r.top - th - 8) + 'px';
  }
  function hideTip() { const tip = document.getElementById('ltTip'); if (tip) tip.hidden = true }
  addEventListener('scroll', hideTip, { passive: true, capture: true });
  document.addEventListener('fl:labsport', e => { const s = e.detail?.sport; if (e.detail?.from === 'labtrends' || !s || !SPORT_OK.has(s) || !V.host?.isConnected || V.host.closest('[hidden]')) return; V.sport = s; V.explicit = true; V.auto = null; V.t0 = 0; TR.open.clear(); MU.cell = ''; TR.shown = SK.shown = 30; V.refocus = { k: s, at: Date.now() }; redraw(false); V.host.querySelector(`[data-labsport="${CSS.escape(s)}"]`)?.focus({ preventScroll: true }) });
  document.addEventListener('fl:markets', () => { if (V.host?.isConnected && !V.host.closest('[hidden]') && !V.explicit && chooseSport()) redraw(false) });
  document.addEventListener('fl:pool', e => { if (V.host?.isConnected && e.detail?.sport === V.sport && !V.host.closest('[hidden]')) redraw() });

  /* ---------- live counts for the Lab hub's tiles ---------- */
  // the research pool is per sport: with All sports picked a tile has no count (it asked /api/lab/pool?sport=all, a 404)
  function counted(sport, fn) { if (!sport || sport === 'all') return null; const m = window.flPool.get(sport); if (!m) { window.flPool.load(sport).catch(() => {}); return null } try { return fn(m) } catch (e) { return null } }
  const hot = m => m.players.reduce((n, p) => n + p.lines.filter(l => { if (!l.open) return false; const gs = T().games(p, l.k).slice(0, 10); if (gs.length < 10) return false; const o = T().record(gs, +l.line, 'over'), u = T().record(gs, +l.line, 'under'); return Math.max(o.rate ?? 0, u.rate ?? 0) >= .8 }).length, 0);
  const DEFS = {
    trends: { title: 'Trend Finder', tile: { line: 'Players on a run, in plain words', icon: 'trend' }, render: render('trends'),
      count: ctx => counted(ctx?.sport || V.sport, m => ({ n: hot(m), label: 'props at 8 of 10 or better' })) },
    streaks: { title: 'Streaks', tile: { line: 'Active over and under runs, longest first', icon: 'bars' }, render: render('streaks'),
      count: ctx => counted(ctx?.sport || V.sport, m => ({ n: T().streaks(m, { min: 5 }).length, label: 'streaks of 5+ games' })) },
    splits: { title: 'Splits', tile: { line: 'Home, away, rest, opponent, last 5/10/20', icon: 'grid' }, render: render('splits'),
      count: ctx => counted(ctx?.sport || V.sport, m => ({ n: m.players.length, label: 'players to split' })) },
    matchups: { title: 'Matchups', tile: { line: 'What each defense allows, by position', icon: 'versus' }, render: render('matchups'),
      count: ctx => counted(ctx?.sport || V.sport, m => { const opp = new Set(m.players.map(p => p.opp).filter(Boolean)); return { n: opp.size, label: 'opponents tonight' } }) },
  };

  /* ---------- registering: the Lab's registry, or (until it is on this build) a small stand-in ---------- */
  if (!window.flLabSub) {
    const REG = new Map(); let curKey = null;
    window.flLabSub = { add(k, d) { REG.set(k, d) }, get: k => REG.get(k), keys: () => [...REG.keys()], standIn: true };
    const leave = () => { const pg = document.getElementById('pg-lab'); if (curKey) { REG.get(curKey)?.onLeave?.(); curKey = null } pg?.classList.remove('lab-sub-on'); pg?.querySelector(':scope > .lab-subhost')?.setAttribute('hidden', '') };
    const sync = d => {
      const [k, qs] = String(d.arg || '').split('?'), def = d.name === 'lab' && REG.get(k);
      if (!def) return leave();
      const pg = document.getElementById('pg-lab'); if (!pg) return;
      let box = pg.querySelector(':scope > .lab-subhost');
      if (!box) { box = document.createElement('div'); box.className = 'lab-subhost'; box.innerHTML = `<button type="button" class="bt ghost sm lab-subback" data-page="lab">${ic('left', 18)}Back to the Lab</button><div class="lab-subin"></div>`; pg.prepend(box) }
      box.hidden = false; pg.classList.add('lab-sub-on'); curKey = k;
      document.title = def.title + ' · Floodlight';
      def.render(box.querySelector('.lab-subin'), qs || '', { open: null, address: q => { try { history.replaceState(history.state, '', `#/lab/${k}${q ? '?' + q : ''}`) } catch { /* sandboxed */ } }, markets: sp => window.flMarkets?.open?.(sp) || [] });
    };
    document.addEventListener('fl:page', e => sync(e.detail || {}));
    // the Lab may already be on screen (a shared link opens it before this file is read): look at the address once registered
    window.flLabSub.sync = () => { const m = /^#\/lab\/(.+)$/.exec(location.hash); if (m && window.flPages?.current?.() === 'lab') sync({ name: 'lab', arg: decodeURIComponent(m[1]) }) };
  }
  /* Round v4: Trends, Streaks, Splits and Matchups open on the Prop Board's view of tonight's lines (labboard.js, the
     prototype's board with one column of its own); these fuller tools are the board's "finder" view at the same address
     (?view=finder, or any address with their own filters). A key the board has not taken registers as before. */
  window.flLabFinder = Object.assign(window.flLabFinder || {}, DEFS);
  for (const [k, d] of Object.entries(DEFS)) if (!window.flLabSub.get?.(k)?.board) window.flLabSub.add(k, d);
  // registered after the Lab already opened one of these addresses (the scripts arrived late): open it again so the page shows
  setTimeout(() => { const m = /^#\/lab\/([a-z]+)(?:\?(.*))?$/.exec(location.hash); if (!m || !DEFS[m[1]] || window.flLabSub.get?.(m[1])?.board || window.flLabSub.standIn || window.flLabSub.current?.() === m[1] || window.flPages?.current?.() !== 'lab') return;
    try { window.flPages.show('lab', m[1] + (m[2] ? '?' + m[2] : ''), { fromHash: true }) } catch (e) { window.flLog?.('labtrends', e) } }, 0);
  if (window.flLabSub.sync) { window.flLabSub.sync(); document.addEventListener('DOMContentLoaded', () => setTimeout(window.flLabSub.sync, 0)) }
  /* ---------- trend of the day, for the Lab hub (docs/lab-trends.md "Trend of the day") ----------
     flLabTrends.ofTheDay(sport, { n = 3 }) -> Promise<[card]>   the cards as data (flTrend.ofTheDay over the pool)
     flLabTrends.renderToday(el, { sport, n = 3, title })        draws them into el, with the skeleton (8 s at most), slow
                                                                 and failed states and Try again; returns a Promise */
  const ofTheDay = (sport, o = {}) => window.flPool.load(sport).then(m => T().ofTheDay(m, o));
  const KIND = { trend: 'Trend', streak: 'Streak', matchup: 'Matchup', history: 'Line vs history' };
  function todayCard(c) {
    const when = c.slate ? `Slate of ${new Date(c.slate + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })}` : c.opp ? `${c.team ? c.team + ' vs ' : 'vs '}${c.opp}` : c.team;
    return `<li><a class="card lt-tod-c" href="${esc(c.href)}">
      <span class="lt-tod-k">${esc(KIND[c.kind] || c.kind)}</span>
      <span class="lt-tod-p">${face(c.photo, c.name)}<span><b>${esc(c.name)}</b><small>${esc([when, c.pos].filter(Boolean).join(' · '))}</small></span></span>
      <span class="lt-tod-t">${esc(c.title)}</span>
      <span class="lt-tod-f">${bars(c.games || c.values.slice().reverse().map(v => ({ v })), c.line, c.side, { n: 10, w: 260, stat: c.stat })}<small>${esc(c.sub)} · n = ${c.n}</small></span></a></li>`;
  }
  function renderToday(el, o = {}) {
    if (!el) return Promise.resolve([]);
    const sport = o.sport || V.sport, n = o.n || 3, head = o.title === false ? '' : `<h2 class="lt-tod-h">${esc(o.title || 'Trend of the day')}</h2>`;
    el.classList.add('lt-tod');
    el.innerHTML = `${head}<div aria-busy="true"><p class="sr-only" role="status">Finding today’s trends…</p><div class="lt-tod-g lt-tod-sk">${K().skel('bar', n)}</div></div>`;
    const slow = setTimeout(() => { if (el.querySelector('[aria-busy="true"]')) el.innerHTML = head + K().state({ kind: 'slow', inline: true, title: 'This is taking longer than usual', body: 'Today’s lines and game logs are still being read.', action: { label: 'Try again', attrs: 'data-lttod="retry"' } }) }, 8000);
    if (!el.dataset.lttod) { el.dataset.lttod = '1'; el.addEventListener('click', e => { if (e.target.closest('[data-lttod="retry"]')) { window.flPool.load(sport, { force: true }).catch(() => {}); renderToday(el, o) } }) }
    return ofTheDay(sport, { n }).then(cards => { clearTimeout(slow);
      el.innerHTML = head + (cards.length ? `<ol class="lt-tod-g">${cards.map(todayCard).join('')}</ol>` : K().state({ kind: 'empty', inline: true, title: 'No standout trend right now', body: 'Cards appear when a line has a clear run behind it: 8 of the last 10, a 5-game streak, a soft matchup or a line far from the player’s usual numbers.' }));
      return cards }, e => { clearTimeout(slow); el.innerHTML = head + K().state({ kind: 'error', inline: true, title: 'Today’s trends didn’t load', body: e.message || 'The research pool did not load.', action: { label: 'Try again', attrs: 'data-lttod="retry"' } }); return [] });
  }
  window.flLabTrends = { DEFS, bars, ofTheDay, renderToday, state: { V, TR, SK, MU, SL } };
})();
