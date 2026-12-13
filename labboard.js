/* Floodlight · the Prop Board (#/lab/explorer): every open verified line in one dense research table, registered as a
   Lab page (labpage.js window.flLabSub). The numbers are boardcore.js (window.flBoardCore) over the verified feed
   (markets.js), so the board, the Lab home and the research panel always agree. This file draws, filters and remembers.
   Redesigned Dec 12 2026 (docs/redesign-v2.md, Agent 5; styles in rd-board.css):
   - A compact header (title, one line of context, Save view and Copy link) and one toolbar: an instant search ("/"),
     multi-select dropdowns for sport, statistic, game, team and side, More (L10, games, confidence, streak, matchup),
     then Sort, Columns and Views (quick sets and saved views). On phones the filters live in a bottom sheet.
   - The table: sortable on every column (aria-sort and an arrow), columns shown or hidden and kept in this browser,
     sticky header row, a sticky player column, sideways scrolling inside the table, virtualised (only the rows near the
     screen are drawn). j/k or arrows move, Enter opens the player in the Lab with the statistic, line and side loaded,
     Space opens the quick view, "/" searches. Every number has a tooltip with what it means and its sample.
   - Back from the Lab lands on the same filters, sort and scroll (the address plus sessionStorage fl.pbBack).
   - The quick view: the selected line's chart and "Why this lean", a drawer on wide screens and a sheet on phones.
   Spec: docs/lab-spec.md, section 4. */
(() => {
  const B = window.flBoardCore, H = () => window.flLabHub, UI = () => window.flLabUI; if (!B) return;
  const $ = id => document.getElementById(id);
  const { esc } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const sess = { get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null') } catch { return null } }, set(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked */ } } };
  const track = (ev, o) => { try { window.flTrack?.(ev, o) } catch (e) { /* usage statistics must never break the page */ } };
  const SPORT = { nba: 'NBA', wnba: 'WNBA', nfl: 'NFL', nhl: 'NHL', mlb: 'MLB', soccer: 'Soccer', cfb: 'College football' };
  const BOOK = { prizepicks: 'PrizePicks', sleeper: 'Sleeper', underdog: 'Underdog' };
  const book = b => BOOK[b] || b;
  const { fmt, pc } = B;
  // averages always one decimal (docs/definitions.md "Average", flFmt.avg): never "3" beside "3.8"
  const avg1 = v => window.flFmt ? window.flFmt.avg(v) : v == null || !isFinite(v) ? '–' : (+v).toFixed(1);
  // rows are a fixed height for the virtual list: 56 px on wide screens (a 36 px photo, the name and its game under
  // it), 60 px on phones (the prop may take two lines there); rd-board.css sets both
  const OVER = 8, ROW_H = 56, ROW_HP = 60, phone = () => matchMedia('(max-width: 640px)').matches;
  const rh = () => phone() ? ROW_HP : ROW_H;
  const wide = () => matchMedia('(min-width: 1100px)').matches;
  const barPhone = () => matchMedia('(max-width: 760px)').matches;   // the filters move into a bottom sheet
  const reduce = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  // inline icons, Lucide geometry, 1.75 stroke, currentColor
  const SV = (d, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  const I = {
    chev: '<path d="m6 9 6 6 6-6"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', filter: '<path d="M3 6h18M6 12h12M10 18h4"/>',
    bookmark: '<path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>', link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    board: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>', star: '<path d="M12 2.8l2.9 5.9 6.4.9-4.7 4.5 1.1 6.4L12 17.5l-5.7 3 1.1-6.4-4.7-4.5 6.4-.9z"/>',
    panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', cols: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18"/>',
    up: '<path d="m7 14 5-5 5 5"/>', down: '<path d="m7 10 5 5 5-5"/>', both: '<path d="m8 9 4-4 4 4M8 15l4 4 4-4"/>', sort: '<path d="M3 6h13M3 12h9M3 18h5M18 8v12M15 17l3 3 3-3"/>',
  };

  // pointing at a row warms that player's Lab page (states.js flPrefetch)
  window.flPrefetch?.bind(document, '.pbx-t tr[data-pbi]', el => { const r = X.rows[+el.dataset.pbi]; return r ? { sport: r.sport, name: r.name } : null });
  const X = { el: null, api: null, f: { ...B.DEFAULTS }, all: null, rows: [], at: 0, err: '', loading: false, sel: 0, selId: null, range: [0, 0], views: store.get('fl.pbViews', []), saving: false, said: '', sheet: false, t0: 0, dd: null, fsheet: false, restore: null };

  /* ---------- columns: [key, heading, tooltip, class, options] ---------- */
  /* the default set is the compact research view of the v3 brief (Part 10, Dec 13): player (with team, opponent and
     game time under the name), statistic, line, L5, L10, L20, the last 10 as bars, favourite. Team, opponent, time,
     season, H2H, average, hit rate vs market, model v market, streak, opponent rank and best line are one tick away
     in Columns. Kept in this browser (fl.pbCols3) and in
     each saved view. Each cell carries its column's class; the order here is the order on screen. */
  const COLS = [
    ['player', 'Player', 'The player and his team. Select a row to research this line in the Lab.', 'pbx-c-pl'],
    ['team', 'Team', 'The player’s team.', 'pbx-c-tm'],
    ['opp', 'Opp', 'Tonight’s opponent: vs at home, @ away.', 'pbx-c-op'],
    ['start', 'Time', 'When tonight’s game starts, in your time zone.', 'n pbx-c-tt'],
    ['stat', 'Statistic', 'The stat and the side every hit rate on the row counts (over or under).', 'pbx-c-st'],
    ['line', 'Line', 'The line posted for this prop. An arrow shows how far it has moved since it opened.', 'n pbx-c-li'],
    ['l5', 'L5', 'Hit rate on this side over the last 5 games. Pushes (exactly on the line) are left out.', 'n pbx-c-hr pbx-c-l5'],
    ['l10', 'L10', 'Hit rate on this side over the last 10 games.', 'n pbx-c-hr pbx-c-l10'],
    ['l20', 'L20', 'Hit rate on this side over the last 20 games.', 'n pbx-c-hr pbx-c-l20'],
    ['season', 'Season', 'Hit rate on this side this season.', 'n pbx-c-hr pbx-c-se'],
    ['h2h', 'H2H', 'Hit rate on this side in games against tonight’s opponent. Under 5 games only the count is shown.', 'n pbx-c-hr pbx-c-h2'],
    ['avg', 'Avg', 'Average over the last 10 games, and how far it sits from the line.', 'n pbx-c-av'],
    ['edge', 'vs Mkt', 'Hit rate vs market: our last-10 hit rate on this side, pulled toward the stat’s usual rate so 10 of 10 is not read as certain, minus the market’s chance from a two-sided price, in points. Blank where no provider prices both sides.', 'n pbx-c-ed'],
    ['lean', 'Model', 'Model v market: our side and our chance for it, the market’s chance where a provider posts a two-sided price, and the difference in points.', 'pbx-c-ln'],
    ['streak', 'Streak', 'Games in a row, newest first, that finished on this side.', 'n pbx-c-sk'],
    ['rank', 'Opp rank', 'How much tonight’s opponent allows in this stat compared with each player’s own average, from the logs of every player on the board. 1 allows the most. Not split by position.', 'n pbx-c-rk'],
    ['best', 'Best line', 'The friendliest line any provider posts for this side, and who posts it.', 'n pbx-c-be'],
    ['graph', 'Last 10', 'The last 10 games against the line, oldest to newest: green finished on this side, red did not, grey landed on the line. Sorting here orders by the current run on this side.', 'pbx-c-gr'],
    ['fav', 'Watch', 'Lines you watch. Select the star to add or remove one; sorting puts them first.', 'pbx-c-fv', { icon: true }],
  ];
  const DEF_COLS = ['player', 'stat', 'line', 'l5', 'l10', 'l20', 'graph', 'fav'];
  const SORTK = { graph: 'streak' };   // a column whose order comes from another measure
  const OLDCOL = { prop: 'stat', l10g: 'graph' };   // column names in views saved before the redesign
  const colLabel = k => (COLS.find(c => c[0] === k) || [])[1] || k;

  /* ---------- the feed ---------- */
  async function load(force) {
    if (X.loading) return; X.loading = true; X.err = '';
    if (!X.all) { const c = H()?.cached?.(); if (c) { X.all = B.rows(c.markets); X.cachedAt = c.at; X.past = null; if (X.el?.isConnected) { autoSport(); syncBar(); apply(true) } } }   // the last kept board, painted at once and marked with its time; the read below replaces it
    if (!X.all) { X.t0 = X.t0 || Date.now(); draw() }
    try {
      if (!window.flMarkets?.list) throw new Error('The verified lines did not load. Reload the page to try again.');
      const r = await window.flMarkets.list({ force }); X.at = r.at || Date.now(); X.denied = !!r.denied; X.by = r.by || {}; X.removed = r.removed || []; setAll(r.markets || []); (H()?.keep || keepSlate)(r.markets || []);
    } catch (e) { X.err = e.message || 'The lines did not load.'; X.all = X.all || null }
    finally { X.loading = false;
      // a first failure is asked again once, quietly, with the skeleton still up; only a second one is shown
      const failed = !X.again && (X.err && !X.all || !X.past && !X.all?.length && Object.values(X.by || {}).some(v => v?.error));
      if (failed) { X.again = true; X.err = ''; X.all = null; window.flSkel?.restart('lab:board'); draw(); setTimeout(() => load(true), 1200); return }
      if (X.el?.isConnected) { autoSport(); syncBar(); apply(true) } }
    for (const sp of new Set((X.all || []).map(r => r.sport))) window.flMatchups?.load?.(sp)?.then?.(() => { if (X.el?.isConnected && X.all) { setAll(window.flMarkets.open()); apply() } }).catch?.(() => {});
  }
  // the shared Lab sport has no open lines here: show the sport with the most, and say so (the choice itself is kept)
  function autoSport() {
    if (X.sportFrom !== 'lab' || !X.all?.length || X.past) return;
    const c = {}; for (const r of X.all) c[r.sport] = (c[r.sport] || 0) + 1;
    const P = UI()?.sport.pick({ counts: c }); if (!P) return;
    X.f.sport = P.sport; UI().note(X.el, P.note); X.sportFrom = 'auto';   // once per visit: later reads keep what is shown
  }
  document.addEventListener('fl:hub', () => { if (here() && X.all && !X.all.length) draw() });   // the games ahead arrive after the board
  const setAll = ms => { X.all = B.rows(ms); X.past = null; X.cachedAt = null;
    if (!X.all.length) { const sl = store.get('fl.pbSlate', null); if (sl?.markets?.length) { X.all = B.rows(sl.markets).map(r => ({ ...r, past: true })); X.past = sl.at } } };
  /* the last slate with open lines, kept in this browser (trimmed), so a board with nothing open shows it, dated,
     instead of an empty page. Real lines from the verified feed, marked as closed. */
  const KEEP = ['adj', 'edgeMkt', 'id', 'mid', 'type', 'sport', 'name', 'espnId', 'team', 'opp', 'oppName', 'k', 'label', 'line', 'side', 'yes', 'ours', 'conf', 'market', 'edge', 'offers', 'books', 'photo', 'lineFrom', 'openLine', 'gameKey'];
  function keepSlate(ms) {
    if (!ms.length) return;
    const markets = ms.slice(0, 300).map(p => { const o = {}; for (const k of KEEP) if (p[k] != null) o[k] = p[k]; o.start = p.start ? +new Date(p.start) : null; o.games = (p.games || []).slice(0, 30).map(g => ({ v: g.v, home: g.home, opp: g.opp, oppAbbr: g.oppAbbr, date: g.date })); return o });
    store.set('fl.pbSlate', { at: Date.now(), markets });
  }
  // while the first read is still out, each sport is drawn as soon as it answers, once it has a line for the sport shown
  function partial() {
    if ((X.all && !X.cachedAt) || !X.loading || !X.el?.isConnected || !window.flMarkets?.open) return false;
    const ms = window.flMarkets.open(); if (!ms.length || (B.pick(X.f.sport) && !ms.some(m => B.pick(X.f.sport).includes(m.sport)))) return false;
    setAll(ms); syncBar(); apply(true); return true;
  }
  document.addEventListener('fl:markets', ev => { if (ev.detail?.reason === 'load' || !window.flMarkets?.open || !X.el?.isConnected) return;
    if (!X.all || X.cachedAt) { partial(); return }
    setAll(window.flMarkets.open()); apply(true) });

  /* ---------- options for the dropdowns, from what is open ---------- */
  /* what the table shows for a set of filters (apply uses it too); "Medium" confidence means Medium or better */
  const pass = (f, rows = X.all || []) => B.filter(rows, { ...f, conf: f.conf === 'Medium' ? 'all' : f.conf }).filter(r => f.conf !== 'Medium' || r.lean.conf === 'High' || r.lean.conf === 'Medium');
  /* every option's number is the rows that option would show with the other filters as they are, so a count always
     matches the table after it is ticked. The options themselves come from every open line, so none jumps away when a
     filter empties it: it says 0. */
  function opts() {
    const in_ = X.all || [], f = X.f, sps = B.pick(f.sport), base = sps ? in_.filter(r => sps.includes(r.sport)) : in_, tally = (xs, key) => { const m = new Map(); for (const r of xs) { const k = key(r); m.set(k, (m.get(k) || 0) + 1) } return m };
    const list = (xs, key, name, n) => { const m = new Map(); for (const r of xs) { const k = key(r); if (!m.has(k)) m.set(k, { n: n.get(k) || 0, name: name(r), all: 0 }); m.get(k).all++ } return [...m.entries()] };
    const fS = pass({ ...f, sport: 'all' }), fP = pass({ ...f, stat: 'all' }), fT = pass({ ...f, team: 'all' }), fG = pass({ ...f, game: 'all' }), fD = pass({ ...f, side: 'all' });
    const sides = tally(fD, r => r.side);
    return { sports: list(in_, r => r.sport, r => SPORT[r.sport] || r.sport, tally(fS, r => r.sport)).sort((a, b) => b[1].all - a[1].all), sportsAll: fS.length,
      stats: list(base, r => r.k, r => r.label, tally(fP, r => r.k)).sort((a, b) => b[1].all - a[1].all), statsAll: fP.length,
      games: list(base, r => r.game, r => `${r.gameLabel}${r.start ? ' · ' + (H()?.when(r.start) || '') : ''}`, tally(fG, r => r.game)).sort((a, b) => (base.find(r => r.game === a[0])?.start || 0) - (base.find(r => r.game === b[0])?.start || 0)),
      teams: list(base.filter(r => r.team), r => r.team, r => r.team, tally(fT, r => r.team)).sort((a, b) => a[0].localeCompare(b[0])), teamsAll: fT.length,
      sides: [['over', { n: sides.get('over') || 0, name: 'Over' }], ['under', { n: sides.get('under') || 0, name: 'Under' }]] };
  }

  /* ---------- the page ---------- */
  /* Back from the Lab (or the research panel) lands on the same view: the address carries the filters and sort, and
     fl.pbBack (this tab only) the scroll and the selected line, kept for 2 hours. A bare #/lab/explorer right after a
     row was opened (the workspace closed to the board) takes the kept view too. */
  const readBack = () => { const b = sess.get('fl.pbBack'); return b && Date.now() - (b.at || 0) < 2 * 36e5 ? b : null };
  function keepBack() { const tw = $('pbTw'); sess.set('fl.pbBack', { qs: B.encode(X.f), top: tw ? tw.scrollTop : 0, y: Math.round(scrollY), sel: X.selId, at: Date.now() }) }
  const thHtml = ([k, h, tip, cls, o = {}]) => `<th scope="col" class="${cls}" data-col="${k}" aria-sort="none"><button type="button" class="pbx-sb" data-pbsort="${SORTK[k] || k}" data-tip="${esc(tip)}">${o.icon ? `${SV(I.star, 14)}<span class="sr-only">${esc(h)}</span>` : `<span>${esc(h)}</span>`}<span class="pbx-ar" aria-hidden="true">${SV(I.both, 12)}</span></button></th>`;
  function render(el, qs, api) {
    X.api = api; let f = B.decode(qs);
    const back = readBack(); X.restore = null;
    if (back && (!qs || qs === back.qs)) { f = B.decode(back.qs); X.restore = back }
    if (X.el === el && el.isConnected && $('pbT')) { X.f = f; syncBar(); apply(); return }
    // no sport in the address: the shared Lab sport (switched after the lines load if it has none)
    X.sportFrom = new URLSearchParams(X.restore ? back.qs : qs || '').has('sport') ? 'url' : 'lab';
    if (X.sportFrom === 'lab') { const P = UI()?.sport.pick(); if (P && P.asked) f.sport = P.asked }
    X.el = el; X.f = f; X.sel = 0; X.selId = X.restore?.sel || null; X.drawer = false; X.dd = null; X.fsheet = false; document.documentElement.classList.remove('pb-drawer-on', 'pbx-fs-on');
    el.innerHTML = `<div class="pb pbx">
      <header class="pbx-head">
        <div class="pbx-ht"><h1 class="pbx-title" id="pbH" tabindex="-1">Prop Board</h1><p class="pbx-sub" id="pbSub" role="status"></p><p class="lab-ph-n pbx-note" role="status" hidden></p></div>
        <div class="pbx-acts">
          <button type="button" class="pbx-btn" data-pb="save" aria-expanded="false" aria-controls="pbSaveF">${SV(I.bookmark)}<span>Save view</span></button>
          <button type="button" class="pbx-btn" data-pb="copy">${SV(I.link)}<span>Copy link</span></button>
          ${window.flBoards?.offer ? `<button type="button" class="pbx-btn is-icon" data-pb="board" aria-label="Save to a board" data-tip="Save to a board">${SV(I.board)}</button>` : ''}
          <a class="pbx-btn is-icon" href="#/lab/glossary" aria-label="Glossary" data-tip="Glossary: what every number means">${SV(I.book)}</a>
        </div>
      </header>
      <form class="pbx-savef" id="pbSaveF" hidden><label for="pbSaveN">Name this view</label><input class="pbx-inp" id="pbSaveN" name="view-name" maxlength="32" autocomplete="off" placeholder="NBA overs, 70%+…" required><button class="pbx-btn is-primary" type="submit">Save view</button><button class="pbx-btn" type="button" data-pb="cancelsave">Cancel</button></form>
      <div class="pb-slate pbx-slate" id="pbSlate" role="status" hidden></div>
      <p class="pb-note pbx-pnote" id="pbNote" role="status" hidden></p>
      <section class="pbx-bar" id="pbBar" aria-label="Search and filters"></section>
      <div class="pbx-main">
        <div class="pbx-tw" id="pbTw">
          <table class="pbx-t" id="pbT" role="grid" aria-label="Open player lines" aria-rowcount="1" tabindex="0">
            <thead><tr aria-rowindex="1">${COLS.map(thHtml).join('')}</tr></thead>
            <tbody id="pbB"></tbody></table>
          <div class="pbx-empty" id="pbE" hidden></div>
        </div>
        <aside class="pb-insp" id="pbI" aria-label="Quick view"></aside>
      </div>
      <div id="pbGone" class="pbx-gone"></div>
      <p class="pbx-foot">Hit rates count past games against tonight’s line: history, not a forecast. Lines from PrizePicks, Sleeper and Underdog through our verified feed. <a href="#/lab/glossary?t=hr">How to read the board</a><span class="pbx-keys"><kbd>/</kbd> search <kbd>j</kbd><kbd>k</kbd> move <kbd>Enter</kbd> research <kbd>Space</kbd> quick view</span></p>
      <div class="pbx-tip" id="pbTip" role="tooltip" hidden></div></div>`;
    $('pbTw').addEventListener('scroll', onScroll, { passive: true });
    pin();
    try { const K = window.flLabActs?.keys; [[['j', 'k'], 'Move down and up the Prop Board'], [['↑', '↓'], 'Move up and down the Prop Board, also with the quick view open'], [['Enter'], 'Research the selected line in the Lab'], [['Space'], 'Open the quick view for the selected line'], [['Esc'], 'Close the quick view and go back to the list'], [['/'], 'Search players']].forEach(([keys, what]) => K?.add?.({ keys, what, where: 'Prop Board' })) } catch (e) { /* the shortcuts help is optional */ }
    syncBar(); apply();
    if (!X.all || Date.now() - X.at > 5 * 60e3) load(); else draw();
    track('board_open', { sport: X.f.sport });
  }

  /* ---------- the toolbar ---------- */
  const RATES = [[0, 'Any'], [60, '60%+'], [70, '70%+'], [80, '80%+'], [90, '90%+']];
  // the board's last-10 measure is not the Edge (Model, v1.149: flMarket.EDGE_LABEL is ours minus the market): it is this
  const HVM = window.flMarket?.HIT_VS_MARKET_LABEL || 'Hit rate vs market';
  const SORTS = [['edge', 'Hit rate vs market'], ['medge', 'Edge'], ['mix', 'Best mix'], ['l10', 'L10 hit rate'], ['games', 'Sample size']];
  const SORTNAME = { ...Object.fromEntries(COLS.map(c => [SORTK[c[0]] || c[0], c[1]])), streak: 'Streak', fav: 'Watched first', start: 'Game time', l10: 'L10 hit rate', edge: 'Hit rate vs market', medge: 'Edge', mix: 'Best mix', games: 'Sample size', lean: 'Model v market', avg: 'Average', opp: 'Opponent', prop: 'Statistic' };
  const GAMES = [[0, 'Any'], [5, '5+'], [10, '10+'], [20, '20+']];
  const CONFS = [['all', 'Any'], ['High', 'High'], ['Medium', 'Medium or better'], ['Low', 'Low']];
  const STREAKS = [[0, 'Any'], [3, '3+ in a row'], [5, '5+ in a row']];
  const MULTI = ['stat', 'game', 'team', 'side'];   // filters that take several values (sport does too, but it is the scope, kept by Clear all)
  const MORE = ['min', 'games', 'conf', 'streak', 'soft'];
  const POP = ['game', 'team', 'min', 'games', 'side', 'conf', 'streak', 'soft'];
  const FILTERS = ['stat', ...POP];
  const sel = k => B.pick(X.f[k]) || [];
  const isOn = k => String(X.f[k]) !== String(B.DEFAULTS[k]);
  function activeCount() { return FILTERS.filter(isOn).length }
  // one option in a multi-select: a real checkbox, its name and the lines it would show
  const optM = (k, v, name, n) => `<label class="pbx-opt"><input type="checkbox" data-pbm="${k}" value="${esc(String(v))}"${sel(k).includes(String(v)) ? ' checked' : ''}><span class="pbx-optt">${esc(name)}</span>${n != null ? `<span class="pbx-optn">${n}</span>` : ''}</label>`;
  const optR = (k, v, name) => `<label class="pbx-opt"><input type="radio" name="pbr-${k}" data-pbr="${k}" value="${esc(String(v))}"${String(X.f[k]) === String(v) ? ' checked' : ''}><span class="pbx-optt">${esc(name)}</span></label>`;
  const group = (k, legend, list) => `<fieldset class="pbx-rg"><legend>${esc(legend)}</legend><div class="pbx-rgo">${list.map(([v, l]) => optR(k, v, l)).join('')}</div></fieldset>`;
  const clr = (k, on, what = 'Clear') => on ? `<div class="pbx-ddf"><button type="button" class="pbx-lk" data-pbclr="${k}">${what}</button></div>` : '';
  // the value a dropdown's button shows: nothing for all, the one name, or the first name and how many more
  const valOf = (k, names) => { const xs = sel(k); if (!xs.length) return ''; const n0 = names.get(xs[0]) || xs[0]; return xs.length > 1 ? `${n0} +${xs.length - 1}` : n0 };
  function sections(o) {
    const f = X.f, preset = B.presetOf(f), nMore = MORE.filter(isOn).length, on = new Set(shownCols());
    const multi = (k, list) => `<div class="pbx-ol${list.length > 8 ? ' is-long' : ''}">${list.map(([v, x]) => optM(k, v, x.name, X.all ? x.n : null)).join('') || '<p class="pbx-none">Nothing open</p>'}</div>`;
    const names = list => new Map(list.map(([v, x]) => [String(v), x.name]));
    // phones hide the game and prop columns (they sit under the name), so their sorts are offered here as well
    const sortList = barPhone() ? [...SORTS, ['player', 'Player'], ['start', 'Game time'], ['stat', 'Statistic'], ['line', 'Line'], ['l5', 'L5 hit rate'], ['l20', 'L20 hit rate'], ['season', 'Season hit rate'], ['h2h', 'H2H hit rate'], ['avg', 'Average'], ['streak', 'Streak'], ['fav', 'Watched first']] : SORTS;
    const srt = sortList.some(s => s[0] === f.sort) ? f.sort : '';
    return [
      { key: 'sport', g: 'f', label: 'Sport', aria: 'Sport', value: valOf('sport', names(o.sports)), on: false, html: multi('sport', o.sports) + clr('sport', isOn('sport'), 'All sports') },
      { key: 'stat', g: 'f', label: 'Stat', aria: 'Statistic', value: valOf('stat', names(o.stats)), on: isOn('stat'), html: multi('stat', o.stats) + clr('stat', isOn('stat')) },
      { key: 'game', g: 'f', label: 'Game', aria: 'Game', value: valOf('game', new Map(o.games.map(([v, x]) => [v, x.name.split(' · ')[0]]))), on: isOn('game'), wide: true, html: multi('game', o.games) + clr('game', isOn('game')) },
      { key: 'team', g: 'f', label: 'Team', aria: 'Team', value: valOf('team', names(o.teams)), on: isOn('team'), html: multi('team', o.teams) + clr('team', isOn('team')) },
      { key: 'side', g: 'f', label: 'Side', aria: 'Over or under', value: valOf('side', names(o.sides)), on: isOn('side'), html: multi('side', o.sides) + clr('side', isOn('side')) },
      { key: 'more', g: 'f', label: 'More', aria: 'More filters', value: nMore ? String(nMore) : '', on: nMore > 0, wide: true, html: `<div class="pbx-more">${group('min', 'L10 hit rate', RATES)}${group('games', 'Games played', GAMES)}${group('conf', 'Confidence', CONFS)}${group('streak', 'Streak', STREAKS)}
          <label class="pbx-opt pbx-soft"><input type="checkbox" data-pbsoft${f.soft ? ' checked' : ''}><span class="pbx-optt">Soft matchups only</span><span class="pbx-optn" data-tip="Opponents in the friendliest third for the stat, from the logs of every player on tonight’s board">?</span></label></div>${clr('more', nMore > 0, 'Clear these')}` },
      { key: 'sort', g: 't', label: 'Sort', aria: 'Sort by', value: SORTNAME[f.sort] || f.sort, right: true, html: `<div class="pbx-ol">${sortList.map(([v, l]) => `<label class="pbx-opt"><input type="radio" name="pbr-sort" data-pbr="sort" value="${v}"${srt === v ? ' checked' : ''}><span class="pbx-optt">${esc(l)}</span></label>`).join('')}</div><p class="pbx-hint">${barPhone() ? 'Or tap a column heading. Tap it again to reverse the order.' : 'Or select any column heading. Select it again to reverse the order.'}</p>` },
      { key: 'cols', g: 't', label: 'Columns', aria: 'Show these columns', value: `${on.size}`, right: true, html: `<div class="pbx-ol is-cols">${COLS.map(([k, label, , , op = {}]) => `<label class="pbx-opt"><input type="checkbox" data-pbcol="${k}"${on.has(k) ? ' checked' : ''}${FIXED.has(k) ? ' disabled' : ''}><span class="pbx-optt">${esc(op.icon ? 'Watch (star)' : k === 'edge' ? HVM : k === 'lean' ? 'Model v market' : label)}</span></label>`).join('')}</div>
          <div class="pbx-ddf"><button type="button" class="pbx-lk" data-pb="defcols"${isDefCols() ? ' hidden' : ''}>Default columns</button><button type="button" class="pbx-lk" data-pb="allcols"${on.size === COLS.length ? ' hidden' : ''}>Show all ${COLS.length}</button></div>` },
      { key: 'views', g: 't', label: 'Views', aria: 'Views', value: preset ? (B.PRESETS.find(p => p[0] === preset) || [])[1] : (X.views.find(v => v.qs === B.encode(f)) || {}).name || '', right: true, wide: true, html: viewsHtml(preset) },
    ];
  }
  /* Views: four quick sets, then the views saved in this browser (fl.pbViews: sport, filters, sort, search and the
     columns), each opened in one tap and deleted with its x, and "Save this view" at the end */
  function viewsHtml(preset) {
    const now = B.encode(X.f), same = X.views.some(v => v.qs === now);
    return `<p class="pbx-ddh">Quick sets</p><div class="pbx-ol">${B.PRESETS.map(([k, name, what]) => `<button type="button" class="pbx-opt pbx-vb" data-pbpreset="${k}" aria-pressed="${preset === k}"><span class="pbx-optt">${esc(name)}</span><small>${esc(what)}</small></button>`).join('')}</div>
      <p class="pbx-ddh">Your views</p>${X.views.length ? `<ul class="pbx-views pb-views">${X.views.map(v => `<li class="pbx-view"><button type="button" class="pbx-opt pbx-vb" data-pbview="${esc(v.id)}" aria-pressed="${v.qs === now}" data-tip="${esc(viewWhat(v))}"><span class="pbx-optt">${esc(v.name)}</span><small>${esc(viewWhat(v))}</small></button><button type="button" class="pbx-vx" data-pbunview="${esc(v.id)}" aria-label="Delete the saved view ${esc(v.name)}">${SV(I.x, 14)}</button></li>`).join('')}</ul>` : '<p class="pbx-none">None yet. Set the filters, sort and columns you want, then save them here.</p>'}
      <div class="pbx-ddf">${same ? '<span class="pbx-hint">This view is saved</span>' : `<button type="button" class="pbx-btn is-primary pbx-vadd" data-pb="save" aria-controls="pbSaveF">${SV(I.bookmark, 14)}Save this view</button>`}</div>`;
  }
  // what a view holds, in words: "NBA · Points · sorted by L10 hit rate · 2 filters · 9 columns"
  function viewWhat(v) {
    const f = B.decode(v.qs), n = POP.filter(k => String(f[k]) !== String(B.DEFAULTS[k])).length;
    const sp = B.pick(f.sport), st = B.pick(f.stat), stName = k => X.all ? (X.all.find(r => r.k === k)?.label || k) : k;
    return [sp ? sp.map(s => SPORT[s] || s.toUpperCase()).join(', ') : 'All sports', st ? st.map(stName).join(', ') : 'Every prop',
      SORTNAME[f.sort] ? `sorted by ${SORTNAME[f.sort].toLowerCase()}` : '', n ? `${n} ${n === 1 ? 'filter' : 'filters'}` : '', f.q ? `“${f.q}”` : '', Array.isArray(v.cols) ? `${v.cols.length} columns` : ''].filter(Boolean).join(' · ');
  }
  /* the filters that are on, one chip each: its x takes off that one value; Clear all (last) takes off the lot. The
     sport is the board's scope, so it is not a chip (Clear all keeps it too). */
  function chipList(o) {
    const f = X.f, out = [], nm = (list, v) => (list.find(x => String(x[0]) === String(v)) || [, {}])[1].name || v, lab = (L, v) => (L.find(x => String(x[0]) === String(v)) || [])[1] || v;
    if (f.q) out.push(['q', '', `“${f.q}”`]);
    for (const v of sel('stat')) out.push(['stat', v, nm(o.stats, v)]);
    for (const v of sel('game')) out.push(['game', v, String(nm(o.games, v)).split(' · ')[0]]);
    for (const v of sel('team')) out.push(['team', v, nm(o.teams, v)]);
    for (const v of sel('side')) out.push(['side', v, v === 'under' ? 'Under' : 'Over']);
    if (isOn('min')) out.push(['min', '', `L10 ${lab(RATES, f.min)}`]);
    if (isOn('games')) out.push(['games', '', `${lab(GAMES, f.games)} games`]);
    if (isOn('conf')) out.push(['conf', '', `Confidence: ${lab(CONFS, f.conf).toLowerCase()}`]);
    if (isOn('streak')) out.push(['streak', '', lab(STREAKS, f.streak)]);
    if (f.soft) out.push(['soft', '', 'Soft matchups']);
    return out;
  }
  function syncBar() {
    const bar = $('pbBar'); if (!bar) return;
    const o = opts(), f = X.f, n = activeCount() + (f.q ? 1 : 0), S = sections(o);
    const dd = s => `<div class="pbx-dd${X.dd === s.key ? ' is-open' : ''}" data-dd="${s.key}"><button type="button" class="pbx-ddb${s.on ? ' is-on' : ''}" data-pbdd="${s.key}" aria-expanded="${X.dd === s.key}" aria-controls="pbdd-${s.key}"${s.key === 'sort' ? ` aria-label="Sort: ${esc(s.value)}"` : s.key === 'cols' ? ` aria-label="Columns, ${esc(s.value)} of ${COLS.length} shown"` : ''}>${s.key === 'sort' ? SV(I.sort, 14) : s.key === 'cols' ? SV(I.cols, 14) : s.key === 'views' ? SV(I.bookmark, 14) : ''}<span class="pbx-ddl">${esc(s.label)}</span>${s.value ? `<span class="pbx-ddv">${esc(s.value)}</span>` : ''}${SV(I.chev, 14)}</button>
      <div class="pbx-ddp${s.wide ? ' is-wide' : ''}${s.right ? ' is-right' : ''}" id="pbdd-${s.key}" role="group" aria-label="${esc(s.aria)}"${X.dd === s.key ? '' : ' hidden'}>${s.html}</div></div>`;
    const search = `<form class="pbx-qf" role="search" onsubmit="return false"><label class="pbx-q">${SV(I.search)}<span class="sr-only">Find a player or team</span><input class="pbx-inp" id="pbQ" type="search" enterkeyhint="search" placeholder="Find a player or team…" autocomplete="off" spellcheck="false" value="${esc(f.q)}" aria-keyshortcuts="/"><kbd aria-hidden="true">/</kbd></label></form>`;
    const count = `<p class="pbx-count" id="pbCount" aria-hidden="true">${esc(X.countText || '')}</p>`;
    const clear = n ? `<button type="button" class="pbx-clear" data-pb="clearall">Clear all<span class="sr-only"> filters</span></button>` : '';
    const chips = n ? `<ul class="pbx-chips" aria-label="Filters on">${chipList(o).map(([k, v, name]) => `<li><button type="button" class="pbx-chip" data-pbchip="${esc(k)}|${esc(String(v))}" aria-label="Remove the filter ${esc(name)}"><span>${esc(name)}</span>${SV(I.x, 12)}</button></li>`).join('')}<li>${clear}</li></ul>` : '';
    if (barPhone()) {
      const nl = X.rows.length;
      bar.innerHTML = `<div class="pbx-row">${search}<button type="button" class="pbx-btn pbx-fbtn${n ? ' is-on' : ''}" data-pb="sheet" aria-haspopup="dialog" aria-expanded="${X.fsheet}">${SV(I.filter)}<span>Filters</span>${n ? `<span class="pbx-n">${n}</span>` : ''}</button></div>
        ${chips}${count}
        `;
      fsBox().innerHTML = `<div class="pbx-fs" id="pbFs" role="dialog" aria-modal="true" aria-labelledby="pbFsT"${X.fsheet ? '' : ' hidden'}>
          <div class="pbx-fs-h"><h2 id="pbFsT" tabindex="-1">Filters and view</h2><button type="button" class="pbx-btn is-icon" data-pb="sheetx" aria-label="Close filters">${SV(I.x, 18)}</button></div>
          <div class="pbx-fs-b">${S.map(s => `<section class="pbx-fs-s" aria-labelledby="pbfs-${s.key}"><h3 id="pbfs-${s.key}">${esc(s.aria)}</h3>${s.html}</section>`).join('')}</div>
          <div class="pbx-fs-f"><button type="button" class="pbx-btn" data-pb="clearall"${n ? '' : ' disabled'}>Clear all</button><button type="button" class="pbx-btn is-primary" data-pb="sheetx">Show ${nl} ${nl === 1 ? 'line' : 'lines'}</button></div></div>`;
    } else { if ($('pbFsBox')) $('pbFsBox').innerHTML = ''; bar.innerHTML = `<div class="pbx-row">${search}<div class="pbx-fl" role="group" aria-label="Filters">${S.filter(s => s.g === 'f').map(dd).join('')}</div><div class="pbx-tools">${count}${S.filter(s => s.g === 't').map(dd).join('')}</div></div>${chips}` }
  }
  // the phone sheet lives on <body>, so no sticky or stacked parent (the bar, the page) can hold it under the bottom bar
  function fsBox() { let b = $('pbFsBox'); if (!b) { b = document.createElement('div'); b.id = 'pbFsBox'; b.className = 'pbx pbx-fsbox'; document.body.appendChild(b) } return b }
  const inMe = n => !!n && (X.el?.contains(n) || $('pbFsBox')?.contains(n));

  /* the column chooser: Player always shows; the rest can be added or hidden, kept in this browser (fl.pbCols3, the
     columns shown) and saved with a view */
  const FIXED = new Set(['player']);
  const colsOf = v => Array.isArray(v) ? [...new Set(v.map(k => OLDCOL[k] || k).filter(k => COLS.some(c => c[0] === k)))] : null;
  const shownCols = () => { const ok = colsOf(store.get('fl.pbCols3', null)); return [...new Set([...FIXED, ...(ok && ok.length ? ok : DEF_COLS)])] };
  const hiddenCols = () => { const on = new Set(shownCols()); return COLS.map(c => c[0]).filter(k => !on.has(k)) };
  const setCols = list => { const l = colsOf(list) || DEF_COLS; store.set('fl.pbCols3', COLS.map(c => c[0]).filter(k => FIXED.has(k) || l.includes(k))); colStyle(); syncCols() };
  const isDefCols = () => { const on = shownCols(); return on.length === DEF_COLS.length && DEF_COLS.every(k => on.includes(k)) };
  function colStyle() {
    let st = $('pbColSt'); if (!st) { if (!X.el) return; st = document.createElement('style'); st.id = 'pbColSt'; X.el.appendChild(st) }
    const h = hiddenCols();
    st.textContent = h.map(k => { const i = COLS.findIndex(c => c[0] === k) + 1; return `#pbT tr > :nth-child(${i}){display:none}` }).join('');
  }
  // the chooser's badge, checkboxes and links follow the columns without redrawing the open dropdown
  function syncCols() {
    const on = new Set(shownCols());
    for (const i of X.el?.querySelectorAll('[data-pbcol]') || []) i.checked = on.has(i.dataset.pbcol);
    const b = X.el?.querySelector('[data-pbdd="cols"]'); if (b) { const v = b.querySelector('.pbx-ddv'); if (v) v.textContent = on.size; b.setAttribute('aria-label', `Columns, ${on.size} of ${COLS.length} shown`) }
    X.el?.querySelector('[data-pb="defcols"]')?.toggleAttribute('hidden', isDefCols()); X.el?.querySelector('[data-pb="allcols"]')?.toggleAttribute('hidden', on.size === COLS.length);
  }

  /* ---------- filter, sort, draw ---------- */
  const LA = () => window.flLabActs;
  const watched = r => { try { const it = LA()?.item?.(r.p || r); return !!(it && LA()?.watch?.has?.(it, 'prop')) } catch (e) { return false } };
  function apply(quiet) {
    if (!X.el?.isConnected) return;
    const f = X.f;   // confidence "Medium" means Medium or better
    const base = X.all ? pass(f) : [];
    if (f.sort === 'fav') for (const r of base) r.fav = watched(r);
    X.rows = B.sort(base, f.sort === 'mix' && f.q ? 'l10' : f.sort, f.dir);   // a search shows every line of the player it finds
    const i = X.selId ? X.rows.findIndex(r => r.id === X.selId) : -1; X.sel = i >= 0 ? i : Math.min(X.sel, Math.max(0, X.rows.length - 1)); X.selId = X.rows[X.sel]?.id || null;
    X.api?.address(B.encode(f));
    if (!quiet && !X.restore) { const tw = $('pbTw'); if (tw && i < 0) tw.scrollTop = 0 }
    X.range = [-1, -1]; draw();
  }
  function head() {
    for (const th of document.querySelectorAll('#pbT th[data-col]')) {
      const b = th.querySelector('[data-pbsort]'), k = b?.dataset.pbsort, on = !!k && X.f.sort === k, asc = X.f.dir === 'asc' || (X.f.dir == null && B.SORT_DIR?.[k] === 'asc');
      th.setAttribute('aria-sort', on ? (asc ? 'ascending' : 'descending') : 'none'); th.classList.toggle('is-sorted', on);
      const ar = th.querySelector('.pbx-ar'); if (ar) ar.innerHTML = SV(on ? (asc ? I.up : I.down) : I.both, 12);
    }
  }
  const skelRow = () => `<tr class="pb-sk pbx-sk" aria-hidden="true">${COLS.map(([k]) => `<td class="pbx-c-${k}"><span class="pbx-skl${k === 'player' ? ' is-pl' : k === 'graph' ? ' is-gr' : ''}"></span></td>`).join('')}</tr>`;
  function draw() {
    if (!X.el?.isConnected) return;
    const sub = $('pbSub'), tb = $('pbB'), E = $('pbE'), T = $('pbT'); if (!tb) return;
    head();
    if (!X.all && partial()) return;   // a sport that answered while the page was being drawn
    const total = X.all?.length || 0;
    if (!X.all) {
      // 8 seconds of skeleton; then one quiet second request for the sports still out and 8 more; then the slow state
      let waiting = !X.err && window.flSkel?.within('lab:board', draw);
      if (!waiting && !X.err && !X.again && X.loading) { X.again = true; window.flMarkets?.list?.({ force: true }).catch(() => {}); }
      if (!waiting && !X.err && X.again && X.loading) waiting = window.flSkel?.within('lab:board:again', draw);
      sub.textContent = X.err ? '' : waiting ? 'Reading tonight’s lines…' : '';
      tb.innerHTML = waiting ? Array.from({ length: 10 }, skelRow).join('') : '';
      E.hidden = waiting; T.classList.toggle('is-wait', !!waiting);
      if (!waiting) {
        if (X.err) console.warn('Prop Board: the lines did not load:', X.err);   // the raw reason stays in the console (and on Trust and data)
        E.innerHTML = X.err ? (window.flFeeds?.inline ? flFeeds.inline('Tonight’s lines are delayed: the line service didn’t answer. Nothing on your account changed.', 'data-pb="retry"')
            : window.flKit.state({ kind: 'error', title: 'Tonight’s lines are delayed', body: 'The line service didn’t answer. Nothing on your account changed.', action: { label: 'Try again', attrs: 'data-pb="retry"' } }))
          : window.flKit.state({ kind: 'slow', title: 'Tonight’s lines are taking longer than usual', body: 'The providers may be busy. Try again, or come back in a minute.', action: { label: 'Try again', attrs: 'data-pb="retry"' } });
      }
      $('pbI').innerHTML = ''; return;
    }
    T.classList.remove('is-wait');
    colStyle();   // the chosen columns, also on an empty table's header
    const n = X.rows.length, at = X.at ? new Date(X.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    const ago = X.cachedAt ? Math.max(1, Math.round((Date.now() - X.cachedAt) / 60000)) : 0;
    /* one count, said the same way everywhere (boardcore isLine): the lines open in the sports shown, which is what the
       sport option and the Lab home say too; "n of that" only when a filter or the search narrows it */
    const sps = B.pick(X.f.sport), inSp = r => !sps || sps.includes(r.sport), pool = sps ? X.all.filter(inSp).length : total;
    const spW = sps && sps.length === 1 ? `${SPORT[sps[0]] || sps[0].toUpperCase()} ` : '';
    const narrowed = n !== pool, lw = k => k === 1 ? 'line' : 'lines';
    const said = narrowed ? `${n} of ${pool} ${spW}${lw(pool)} for your filters` : `${pool} ${X.past ? '' : 'open '}${spW}${lw(pool)}`;
    if (X.cachedAt) sub.textContent = `${said} · updated ${window.flFmt ? window.flFmt.ago(X.cachedAt) : `${ago} min ago`}${X.loading ? ', refreshing' : X.err ? '. The refresh did not answer, so these are the kept lines' : ''}`;
    else sub.textContent = X.past ? `No lines open · ${said} from the last slate${at ? ` · checked ${at}` : ''}` : `${said}${at ? ` · checked ${at}` : ''}`;
    T.setAttribute('aria-rowcount', String(n + 1));
    const cnt = $('pbCount'), SN = { mix: X.f.q ? 'L10 hit rate' : `best mix, up to ${B.PER} lines a player`, l10: 'hit rate', edge: 'hit rate vs market', medge: 'edge', games: 'sample' };   // the result count by the table (pbSub says it to screen readers)
    X.countText = `${narrowed ? `${n} of ${pool}` : n} ${spW}${lw(pool)}${SN[X.f.sort] ? ` · sorted by ${SN[X.f.sort]}` : ''}`;
    if (cnt) cnt.textContent = X.countText;
    const dn = $('pbBar')?.querySelector('.pbx-fs-f [data-pb="sheetx"]'); if (dn) dn.textContent = `Show ${n} ${n === 1 ? 'line' : 'lines'}`;
    const slate = $('pbSlate'); if (slate) { slate.hidden = !X.past; if (X.past) slate.innerHTML = slateNote() }
    notes();
    if (!n) {
      tb.innerHTML = ''; E.hidden = false;
      if (!total) { E.innerHTML = aheadHtml(); $('pbI').innerHTML = ''; return }
      const why = emptyWhy(), d = B.DEFAULTS, onlyQ = X.f.q && Object.keys(d).every(k => ['q', 'sport', 'sort', 'dir'].includes(k) || String(X.f[k]) === String(d[k]));
      if (!pool && sps && sps.length === 1 && !X.f.q) { E.innerHTML = sportEmpty(); $('pbI').innerHTML = ''; return }
      const spName = sps ? sps.map(s => SPORT[s] || s).join(', ') : 'All sports';
      // only the name emptied it: say so with the count, offer both ways back, and a way to hear when that player's line posts
      if (onlyQ && pool) { E.innerHTML = `<div class="lb-ahead">${window.flKit.state({ kind: 'empty', icon: 'search', title: `0 lines for “${X.f.q}” in ${spName}`, body: `${pool} open ${pool === 1 ? 'line is' : 'lines are'} hidden by the name.`, actions: [{ label: 'Clear the name', attrs: 'data-pb="clearq"' }, { label: `Show all ${pool} open ${pool === 1 ? 'line' : 'lines'}`, attrs: 'data-pb="clear"' }] })}${tellFor({ sport: sps && sps.length === 1 ? sps[0] : 'all', player: X.f.q.trim() })}</div>`; $('pbI').innerHTML = ''; return }
      E.innerHTML = window.flKit.state({ kind: 'empty', icon: 'filter', title: 'No lines match your filters', body: why, actions: [{ label: 'Clear filters', attrs: 'data-pb="clear"' }] });
      $('pbI').innerHTML = ''; return;
    }
    E.hidden = true; colStyle(); paint(true); inspect();
    if (X.restore) {   // back from the Lab: the same scroll and the same line selected
      const R = X.restore, tw = $('pbTw'); X.restore = null; sess.set('fl.pbBack', null);
      requestAnimationFrame(() => { if (tw) tw.scrollTop = R.top || 0; if (R.y) scrollTo({ top: R.y, behavior: 'auto' }); paint(true); const i = X.rows.findIndex(r => r.id === R.sel); if (i >= 0) select(i, { force: true, now: true }) });
    }
  }
  // which filter emptied the board: the one whose removal brings the most lines back
  function emptyWhy() {
    const d = B.DEFAULTS, names = { stat: 'the statistic', game: 'the game', team: 'the team', min: 'the L10 hit rate', games: 'games played', side: 'over or under', conf: 'confidence', streak: 'the streak', soft: 'soft matchups', q: `the search “${X.f.q}”`, sport: 'the sport' };
    let best = null;
    for (const k of Object.keys(names)) { if (String(X.f[k]) === String(d[k])) continue; const n = pass({ ...X.f, [k]: d[k] }).length; if (!best || n > best.n) best = { k, n } }
    return best && best.n ? `Removing ${names[best.k]} would show ${best.n} ${best.n === 1 ? 'line' : 'lines'}.` : 'Try a wider set of filters.';
  }

  /* ---------- a source that missed its check, and lines taken off the board ---------- */
  const list = xs => xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0] || '';
  function notes() {
    const sps = B.pick(X.f.sport), inSp = s => !sps || sps.includes(s), miss = new Map();
    for (const [s, v] of Object.entries(X.by || {})) if (inSp(s)) for (const [k, x] of Object.entries(v?.providers || {})) if (x && x.ok === false && x.at && (!miss.has(book(k)) || miss.get(book(k)) < x.at)) miss.set(book(k), x.at);
    const note = $('pbNote');
    if (note) {
      const names = [...miss.keys()], at = names.length ? Math.min(...miss.values()) * 1000 : 0, kept = (X.all || []).some(r => r.stale && inSp(r.sport)), many = names.length > 1;
      note.hidden = !names.length || !X.all?.length || !!X.past;
      // the server keeps a missed provider's last good lines (up to 6 h, never past the start), marked stale
      if (!note.hidden) note.innerHTML = `${ic('help', 16)}<span>${esc(list(names))} didn’t answer just now. ${kept ? `${many ? 'Their' : 'Its'} lines below are from the last good reading at <time datetime="${new Date(at).toISOString()}">${esc(clockOf(at))}</time> and may have moved.` : `${many ? 'Their' : 'Its'} lines are off the board until ${many ? 'they answer' : 'it answers'}. Last good reading: <time datetime="${new Date(at).toISOString()}">${esc(clockOf(at))}</time>.`}</span>`;
    }
    const box = $('pbGone'); if (!box) return;
    const MK = window.flMarket, gone = (X.removed || []).filter(p => inSp(p.sport));
    if (!gone.length) { box.innerHTML = ''; return }
    const why = p => p.message || MK?.removalMessage?.(p.status, p.removalReason || p.reason) || p.statusLabel || 'Removed';
    const detail = p => p.removalReason || p.v?.text || '';
    const temp = p => ['provider_unavailable', 'awaiting_verification'].includes(p.status) || /temporar|did not load|not checked/i.test(`${why(p)} ${detail(p)}`);
    const held = gone.filter(temp), waiting = held.length, off = gone.length - waiting, what = held.some(p => /schedule/i.test(detail(p))) ? 'schedules reload' : 'the line source answers again';
    const say = [waiting ? `${waiting} ${waiting === 1 ? 'line' : 'lines'} hidden while ${what}` : '', off ? `${off} taken off the board, each with the reason` : ''].filter(Boolean).join(' · ');
    // one heading per reason (with its detail), never the same reason on every line
    const key = p => why(p) + (detail(p) && detail(p) !== why(p) ? ': ' + detail(p) : '');
    const groups = [...gone.reduce((m, p) => m.set(key(p), [...(m.get(key(p)) || []), p]), new Map())].sort((a, b) => b[1].length - a[1].length);
    // with nothing open and the lines really gone, that is the news, so the list starts open
    const lead = !X.all?.length && !waiting;
    const sum = lead ? `<p class="pb-gsum">${gone.length} ${gone.length === 1 ? 'line is' : 'lines are'} off the board: ${[...gone.reduce((m, p) => m.set(why(p), (m.get(why(p)) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).map(([w, n]) => `${esc(w.charAt(0).toLowerCase() + w.slice(1))} (${n})`).join(', ')}.</p>` : '';
    box.innerHTML = sum + `<details class="card pb-gone"${lead ? ' open' : ''}><summary><span>${esc(say)}</span> <span class="lb">Show them</span></summary><div class="pb-gone-b">${groups.map(([w, ps]) => `<p class="lb">${esc(w)} (${ps.length})</p><ul>${ps.slice(0, 60).map(p => `<li><button type="button" class="lk" data-pbgone="${esc(JSON.stringify({ sport: p.sport, name: p.name, stat: p.k }))}">${esc(p.name)}</button> <small>${esc([p.label || p.k, p.line != null ? fmt(p.line) : ''].filter(Boolean).join(' '))}</small></li>`).join('')}</ul>`).join('')}</div></details>`;
  }

  /* ---------- nothing open: when lines usually post, a way to be told, and the games ahead ---------- */
  const dateOf = t => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const clockOf = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function slateNote() { return `${ic('clock', 18)}<span><b>No lines are open right now.</b> Showing the last slate we saw, from ${esc(dateOf(X.past))} at ${esc(clockOf(X.past))}. These lines have closed; the games and hit rates are real. ${esc(postedBy() || '')}</span>` }
  // "Lines usually post by …": the median first sighting over the last 14 days (markets.py post_times), as in Prop Explorer
  function postedBy() {
    let best = null;
    for (const v0 of Object.values(X.by || {})) for (const [b, v] of Object.entries(v0?.posts || {})) if (v && v.days >= 3 && (!best || v.median < best.median)) best = { ...v, book: book(b) };
    if (!best) return '';
    const sec = Math.ceil(best.median / 900) * 900, day = Math.floor(sec / 86400), t = ((sec % 86400) + 86400) % 86400;
    const clock = new Date(Date.UTC(2026, 0, 1, Math.floor(t / 3600), Math.floor(t % 3600 / 60))).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
    return `${best.book} lines usually post around ${clock} ET ${day < 0 ? 'the day before the game' : 'on game day'} (last ${best.days} game days).`;
  }
  function failedSources() { const out = new Set(); for (const v of Object.values(X.by || {})) { if (v?.error) out.add('The line service'); for (const [k, x] of Object.entries(v?.providers || {})) if (x && x.ok === false) out.add(book(k)) } return [...out] }
  // "Tell me when …": lines for a sport, or a player's first line (alerts.js watchPosts rings once when it appears)
  function tellFor(o) {
    const A = window.flAlerts; if (!A?.watchPosts) return '';
    const what = o.player ? `${o.player}’s first line posts` : 'lines post', who = esc(o.player || '');
    return A.postsFor?.(o) ? `<p class="lb pb-told" role="status">You’ll be told when ${esc(what)}. <button type="button" class="lk" data-pb="untell" data-pbwho="${who}">Turn off<span class="sr-only"> the alert for when ${esc(what)}</span></button></p>`
      : `<button type="button" class="bt sm" data-pb="tell" data-pbwho="${who}">${ic('bell', 16)}Tell me when ${esc(what)}</button>`;
  }
  const lastGood = () => Math.max(0, ...Object.values(X.by || {}).flatMap(v => Object.values(v?.providers || {}).filter(x => x && x.ok === false && x.at).map(x => x.at * 1000)));
  function aheadHtml() {
    const bad = failedSources(), A = window.flAlerts, o = { sport: (B.pick(X.f.sport) || []).length === 1 ? B.pick(X.f.sport)[0] : 'all', player: '' };
    const tell = tellFor(o);
    const games = (window.flHub?.games?.() || []).filter(g => g.state === 'pre' && g.date && +g.date > Date.now()).sort((a, b) => +a.date - +b.date).slice(0, 12);
    const ttl = Math.max(0, ...Object.values(X.by || {}).map(v => +v?.ttl || 0));
    const head = window.flKit.state(bad.length ? { kind: 'error', title: `${bad.join(' and ')} didn’t answer`, body: `So we can’t tell whether lines are posted.${lastGood() ? ` The last good reading was at ${clockOf(lastGood())}.` : ''} The reason is on Trust and data.`, action: { label: 'Try again', attrs: 'data-pb="retry"' } }
      : { kind: 'empty', title: X.denied ? 'The Lab is switched off for your account' : 'No lines posted yet', body: X.denied ? 'Ask your admin to switch it on.' : ['Check back closer to game time.', postedBy() || 'Providers post most player lines on the morning of the game.', ttl ? `We check every ${Math.round(ttl / 60)} minutes.` : ''].filter(Boolean).join(' ') });
    return `<div class="lb-ahead">${head}${!X.denied && !bad.length ? tell : ''}${games.length ? `<h2 class="pb-wh">Games ahead</h2><ul class="lb-games">${games.map(g => `<li><span>${esc(g.a?.name || '')} vs ${esc(g.b?.name || '')}</span><small>${esc(String(g.lg || g.sport || '').toUpperCase())} · ${esc(H()?.when(+g.date) || clockOf(g.date))}</small></li>`).join('')}</ul>` : ''}</div>`;
  }

  /* the sport shown has no lines while others do: say so plainly, never a blank table (live review, msg-21), with the
     sports that are open one tap away. A sport whose read failed says that instead, with Try again. */
  function sportEmpty() {
    const sp = X.f.sport, nm = SPORT[sp] || String(sp).toUpperCase(), v = (X.by || {})[sp], c = {};
    for (const r of X.all || []) c[r.sport] = (c[r.sport] || 0) + 1;
    const open = Object.entries(c).sort((a, b) => b[1] - a[1]);
    const ttl = +v?.ttl || 0;
    const head = window.flKit.state(v?.error ? { kind: 'error', title: `${nm} lines didn’t load`, body: 'The line service didn’t answer for this sport. The reason is on Trust and data.', action: { label: 'Try again', attrs: 'data-pb="retry"' } }
      : { kind: 'empty', title: `No ${nm} lines posted yet`, body: ['Check back closer to game time.', postedBy(), ttl ? `We check every ${Math.round(ttl / 60)} minutes.` : ''].filter(Boolean).join(' ') });
    const go = open.length ? `<div class="pb-else" role="group" aria-label="Sports with open lines"><span class="lb">Open now</span><div class="kit-chips">${open.map(([k, n]) => `<button type="button" class="kit-chip" data-pbsport="${esc(k)}">${esc(SPORT[k] || k.toUpperCase())}<span class="kit-chip-n">${n}</span></button>`).join('')}</div></div>` : '';
    return `<div class="lb-ahead">${head}${v?.error ? '' : tellFor({ sport: sp, player: '' })}${go}</div>`;
  }

  /* the virtual list: only the rows near the screen are in the page */
  /* the virtual list: only the rows near the screen are in the page */
  function paint(force) {
    const tw = $('pbTw'), tb = $('pbB'); if (!tw || !tb) return;
    const n = X.rows.length, view = Math.max(tw.clientHeight, 400), top = Math.min(tw.scrollTop, Math.max(0, n * rh() - view));   // a shorter list (another sport) never draws past its own end
    const a = Math.max(0, Math.floor(top / rh()) - OVER), b = Math.min(n, Math.ceil((top + view) / rh()) + OVER);
    if (!force && a === X.range[0] && b === X.range[1]) return; X.range = [a, b];
    const pad = (h, cls) => h > 0 ? `<tr class="pb-pad pbx-pad ${cls}" aria-hidden="true" style="height:${h}px"><td colspan="${COLS.length}"></td></tr>` : '';
    tb.innerHTML = pad(a * rh(), 'a') + X.rows.slice(a, b).map((r, i) => rowHtml(r, a + i)).join('') + pad((n - b) * rh(), 'b');
    // the full name on hover only where the cell actually cuts it short
    for (const nm of tb.querySelectorAll('.pbx-nm[data-full]')) { const cut = [...nm.children].some(c => c.scrollWidth > c.clientWidth + 1); if (cut) nm.title = nm.dataset.full; else nm.removeAttribute('title') }
    const T = $('pbT'); if (X.rows[X.sel]) T.setAttribute('aria-activedescendant', 'pbr-' + X.sel); else T.removeAttribute('aria-activedescendant');
  }
  let raf = 0; function onScroll() { if (tipFor && tipFor.contains(document.activeElement)) showTip(tipFor); else hideTip(); const tw = $('pbTw'); tw?.classList.toggle('is-x', tw.scrollLeft > 0); if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint() }) }

  /* ---------- one row ---------- */
  const side = r => r.yes ? (r.side === 'under' ? 'No' : 'Yes') : r.side === 'under' ? 'Under' : 'Over';
  /* a restrained scale: green from 60%, a quiet green ground from 80%; red at 40% or under, a quiet red ground at 20% or
     under; plain in between. Under 5 games the count shows instead of a rate, in muted ink. Never colour alone: the
     number is always there. */
  const tone = w => !w || !w.shown ? 'is-thin' : w.rate >= .8 ? 'is-hi' : w.rate >= .6 ? 'is-up' : w.rate <= .2 ? 'is-lo' : w.rate <= .4 ? 'is-dn' : 'is-mid';
  function hr(w, label, r) {
    if (!w || !w.n) return `<span class="pbx-na" aria-hidden="true">–</span><span class="sr-only">${esc(label)}: no games</span>`;
    const tip = `${label}: ${side(r).toLowerCase()} ${fmt(r.line)} in ${w.hit} of ${w.dec} games${w.push ? `, ${w.push} exactly on the line (left out)` : ''}.${w.shown ? '' : ' Under 5 games, so no percentage is shown.'}`;
    return `<span class="pbx-hr ${tone(w)}" data-tip="${esc(tip)}">${w.shown ? pc(w.rate) : `${w.hit}/${w.dec}`}<span class="sr-only">, ${w.hit} of ${w.dec}</span></span>`;
  }
  const ordinal = B.ord;
  // the row's last 10: the shared mini graph (flchart.js flChart.mini) of the real values against the line, oldest first
  const spark = (r, o = {}) => window.flChart?.mini ? flChart.mini(r.last10, { line: r.yes ? null : r.line, side: r.side, w: o.w || 104, h: o.h || 26, label: r.label })
    : window.flKit?.compact ? flKit.compact({ games: r.p.games || [], line: r.line, side: r.side, stat: r.label, n: 10, w: o.w || 104, h: o.h || 26 }) : B.spark(r.last10, r.line, r.side, o);
  const homeOf = r => { const h = 'home' in r ? r.home : r.p?.v?.event?.home ?? r.p?.home ?? null; return window.flFmt ? window.flFmt.vs(h) : h === false ? '@' : 'vs' };   // r.home: one venue per game (boardcore rows)
  const LAi = r => { try { return LA()?.item?.(r.p || r) || null } catch (e) { return null } };
  /* the league injury report's word for a player on it (flInjuries; nothing until it has loaded, nothing for a
     player not listed). The name stays first; the tag sits beside it. */
  const INJ = { out: 'Out', doubtful: 'Doubtful', questionable: 'Questionable', dtd: 'Day to day', probable: 'Probable' };
  const INJ_S = { out: 'Out', doubtful: 'D', questionable: 'Q', dtd: 'DTD', probable: 'P' };   // phones: the report's usual short forms
  function injTag(r) {
    const I = window.flInjuries; if (!I?.PATH?.[r.sport]) return '';
    if (!I.ready?.(r.sport)) { if (!injAsked.has(r.sport)) { injAsked.add(r.sport); I.load?.(r.sport) } return '' }
    const st = I.status(r.sport, r.name); if (!st || !INJ[st.lv]) return '';
    return `<span class="pbx-inj is-${st.lv}" data-tip="${esc(`On the league injury report: ${st.status || INJ[st.lv]}${st.what ? ` (${st.what})` : ''}.`)}"><span class="pbx-inj-l">${INJ[st.lv]}</span><span class="pbx-inj-s" aria-hidden="true">${INJ_S[st.lv]}</span></span>`;
  }
  const injAsked = new Set();
  document.addEventListener('fl:injuries', () => { if (here() && X.all) paint(true) });
  function rowHtml(r, i) {
    const on = i === X.sel, lean = r.lean, rk = r.rank, z = B.third(rk), mv = r.move;
    const dGood = r.diff == null ? null : r.side === 'under' ? r.diff < 0 : r.diff > 0;
    const mvTag = mv ? `<span class="pbx-mv ${mv.easier > 0 ? 'up' : 'dn'}" data-tip="${esc(`The line opened at ${fmt(mv.from)} and is now ${fmt(mv.to)}: ${mv.easier > 0 ? 'easier' : 'harder'} for the ${side(r).toLowerCase()}.`)}">${mv.d > 0 ? ic('up', 12) : ic('down', 12)}${fmt(Math.abs(mv.d))}</span>` : '';
    const hrTd = (k, cls, label) => `<td class="n ${cls}">${hr(r.w[k], label, r)}</td>`;
    // a provider that missed its last check: the server keeps its last good line (up to 6 h), and the row says when it was read
    const stale = r.stale ? `<small class="pbx-stale" data-tip="${esc(`The provider didn’t answer on its last check. This is its last good line${r.at ? `, read at ${clockOf(r.at)}` : ''}, and it may have moved.`)}">${r.at ? `Read ${esc(clockOf(r.at))}` : 'Last good read'}</small>` : '';
    const when = r.start ? (H()?.when(r.start) || '') : '';
    const it = LAi(r), fav = it ? watched(r) : false;
    const C = {
      player: () => `<td class="pbx-c-pl"><div class="pbx-pl">${window.flKit?.face ? flKit.face({ src: r.photo, name: r.name, size: 36, color: window.flHub?.teamColor?.(r.sport, r.team) || '' }) : ''}<span class="pbx-nm" data-full="${esc(`${r.name}, ${r.p?.teamName || r.team}`)}">${playerAddr(r) ? `<a class="pbx-nml" href="${esc(playerAddr(r))}" tabindex="-1" data-pbnm><b>${esc(r.name)}</b></a>` : `<b>${esc(r.name)}</b>`}${injTag(r)}<small class="pbx-nm-d">${r.team && r.opp ? `${esc(r.team)} ${homeOf(r)} ${esc(r.opp)}` : esc(r.p?.teamName || r.team || SPORT[r.sport] || '')}${when ? ` · ${esc(when)}` : ''}</small><small class="pbx-nm-p">${esc(r.label)}${r.yes ? '' : ` <span class="pbx-nm-s">${esc(side(r).toLowerCase())}</span> <b>${esc((+r.line).toFixed(1))}</b>`}${r.opp ? ` ·\u00a0${homeOf(r)}\u00a0${esc(r.opp)}` : ''}${stale ? ` · ${stale}` : ''}</small></span><button type="button" class="pbx-qv" data-pbqv="${i}" aria-label="Quick view: ${esc(r.name)}, ${esc(side(r))} ${esc(fmt(r.line))} ${esc(String(r.label).toLowerCase())}" data-tip="Quick view">${SV(I.panel, 15)}</button></div></td>`,
      team: () => `<td class="pbx-c-tm"><span class="pbx-ab">${esc(r.team || '–')}</span></td>`,
      opp: () => `<td class="pbx-c-op">${r.opp ? `<span class="pbx-ha">${homeOf(r)}</span> <span class="pbx-ab">${esc(r.opp)}</span>` : '<span class="pbx-na">–</span>'}</td>`,
      start: () => `<td class="n pbx-c-tt">${when ? `<time datetime="${new Date(r.start).toISOString()}">${esc(when)}</time>` : '<span class="pbx-na">TBD</span>'}</td>`,
      stat: () => `<td class="pbx-c-st"><span class="pbx-st"><b>${esc(r.label)}</b> <small class="pbx-sd is-${r.side}">${esc(side(r))}</small></span></td>`,
      line: () => `<td class="n pbx-c-li">${r.yes ? `<span class="pbx-na">Yes/no</span>` : `<span class="pbx-li">${mvTag}<b>${r.line == null || isNaN(+r.line) ? '–' : (+r.line).toFixed(1)}</b></span>`}${stale}</td>`,
      l5: () => hrTd('l5', 'pbx-c-hr pbx-c-l5', 'Last 5'),
      l10: () => hrTd('l10', 'pbx-c-hr pbx-c-l10', 'Last 10'),
      l20: () => hrTd('l20', 'pbx-c-hr pbx-c-l20', 'Last 20'),
      season: () => hrTd('season', 'pbx-c-hr pbx-c-se', 'This season'),
      h2h: () => hrTd('h2h', 'pbx-c-hr pbx-c-h2', `Against ${r.opp || 'this opponent'}`),
      avg: () => `<td class="n pbx-c-av">${r.avg10 == null ? '<span class="pbx-na">–</span>' : `<span class="pbx-avg" data-tip="${esc(`Average ${avg1(r.avg10)} over the last ${Math.min(10, r.n)} games, ${avg1(Math.abs(r.diff))} ${r.diff >= 0 ? 'above' : 'below'} the ${fmt(r.line)} line.`)}"><b>${(+r.avg10).toFixed(1)}</b>${r.diff != null ? `<small class="${dGood ? 'pos' : r.diff === 0 ? '' : 'neg'}">${r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}${Math.abs(r.diff).toFixed(1)}</small>` : '<small></small>'}</span>`}</td>`,
      edge: () => `<td class="n pbx-c-ed">${edgeCell(r)}</td>`,
      lean: () => `<td class="pbx-c-ln"><span class="pbx-lean" data-tip="${esc(lean.chance != null ? `Model estimate for the ${side(r).toLowerCase()}: ${pc(lean.chance)}${lean.market != null ? `. The market’s, from a two-sided price with the margin taken out: ${pc(lean.market)}, so ${lean.edge >= 0 ? '+' : '−'}${Math.abs(lean.edge)} points` : '. No provider posts a two-sided price, so there is no market chance to compare'}. Confidence ${lean.conf || 'not rated'}: ${r.n} games behind it.` : 'No chance from the meter for this line.')}">${lean.chance != null ? `<b>${pc(lean.chance)}</b>` : '<span class="pbx-na">–</span>'}${lean.market != null ? ` <small>mkt ${pc(lean.market)}</small>` : ''}</span></td>`,
      streak: () => `<td class="n pbx-c-sk">${r.streak >= 2 ? `<span class="pbx-stk" data-tip="${esc(`${side(r)} ${fmt(r.line)} in each of the last ${r.streak} games.`)}"><b>${r.streak}</b></span>` : '<span class="pbx-na">–</span>'}</td>`,
      rank: () => `<td class="n pbx-c-rk">${rk ? `<span class="pbx-rk z-${z}" data-tip="${esc(rk.src === 'dvp' ? `Defense against the position: rank ${rk.r} of ${rk.of}${rk.games ? `, ${rk.games} games` : ''}. 1 allows the most.` : `${r.opp} ranks ${ordinal(rk.r)} of ${rk.of} for ${String(r.label).toLowerCase()} allowed, from ${rk.games} games by players on tonight’s board, each against that player’s own average. 1 allows the most. Not split by position.`)}"><b>${ordinal(rk.r)}</b><small>/${rk.of}</small></span>` : '<span class="pbx-na">–</span>'}</td>`,
      best: () => `<td class="n pbx-c-be">${r.best ? `<span class="pbx-best${r.best.better ? ' is-better' : ''}" data-tip="${esc(`${fmt(r.best.line)} at ${r.best.books.map(book).join(', ')}${r.best.n > 1 ? `; ${r.best.n} providers post this player and stat` : ''}.${r.best.better ? ` Friendlier than the ${fmt(r.line)} shown.` : ''}${r.stale ? ` The provider didn’t answer on its last check; this is its last good line${r.at ? `, read at ${clockOf(r.at)}` : ''}.` : ''}`)}"><b>${fmt(r.best.line)}</b> <small>${esc(r.best.books.length > 1 ? `${r.best.books.length} books` : book(r.best.books[0] || ''))}</small></span>` : '<span class="pbx-na">–</span>'}</td>`,
      graph: () => `<td class="pbx-c-gr" data-tip="${esc(r.last10.length ? `Last ${r.last10.length}, oldest first: ${r.last10.join(', ')}. Line ${fmt(r.line)}.` : 'No games on record')}">${r.last10.length ? spark(r, { w: 132, h: 34 }) : '<span class="pbx-na">No games</span>'}</td>`,
      fav: () => `<td class="pbx-c-fv">${it ? `<span data-la-item="${esc(JSON.stringify(it))}"><button type="button" class="pbx-fav" data-la="watch" aria-pressed="${fav}" aria-label="${esc(`Watch ${r.name}, ${it.text}`)}">${SV(I.star, 16)}</button></span>` : ''}</td>`,
    };
    return `<tr id="pbr-${i}" class="pb-r pbx-r${on ? ' is-sel' : ''}${r.past ? ' is-past' : ''}" aria-rowindex="${i + 2}" aria-selected="${on}" data-pbi="${i}">${COLS.map(c => C[c[0]]()).join('')}</tr>`;
  }

  /* ---------- the inspector ---------- */
  function shareUrl(r) { const q = B.encode({ ...B.DEFAULTS, sport: r.sport, stat: r.k, q: r.name }); return `${location.origin}${location.pathname}#/lab/explorer${q ? '?' + q : ''}` }
  // the hit-rate summary in words: each window with its count, the average against the line. A window under 5 games is left out.
  function sumLine(r) {
    const verb = r.yes ? 'Hit' : r.side === 'under' ? 'Stayed under' : 'Cleared the line', parts = [];
    for (const [k, l] of [['l10', 'of the last 10'], ['l20', 'of the last 20'], ['season', 'this season']]) { const w = r.w[k]; if (w && w.dec >= B.MIN_N) parts.push(`${w.hit} ${k === 'season' ? `of ${w.dec} ${l}` : l.replace(/\d+$/, w.dec)}`) }
    if (!parts.length) return '';
    const avg = r.avg10 != null && r.diff != null ? ` Averages ${avg1(r.avg10)} over the last 10, ${avg1(Math.abs(r.diff))} ${r.diff >= 0 ? 'above' : 'below'} the line.` : '';
    return `<p class="pb-isum">${esc(`${verb} in ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]}.${avg}`)}</p>`;
  }
  /* three small cards under the chart, each from numbers already on the row, each with its n (review, 4:10 AM):
     the matchup (tonight's opponent against this stat), home and away, and the last 5 against the season */
  // Edge (Model, propprior.py): the shrunk last-10 rate minus the market's chance, in points, with its n
  const edgeOf = r => { const a = r.adj10, e = r.edgeM; if (e == null || !a || a.rate == null) return null; return { e, rate: a.rate, mkt: Math.max(0, Math.min(1, a.rate - e / 100)), n: a.n ?? null, hit: a.hit ?? null } };
  // whole points (docs/definitions.md): hit rate vs market and the Edge are both said in whole percentage points
  const sgn = x => { const v = Math.round(x); return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}` };
  function edgeCell(r, cls = '') {
    const E = edgeOf(r);
    if (!E) return `<span class="pb-ed is-none${cls}" data-tip="No provider prices both sides of this line, so there is no market chance to set the hit rate against.">—</span>`;
    const tip = `Our last-10 rate for the ${side(r).toLowerCase()}, ${pc(E.rate)}${E.hit != null && E.n ? ` (${E.hit} of ${E.n}, pulled toward the stat’s usual rate)` : ''}, minus the market’s ${pc(E.mkt)} from a two-sided price: ${sgn(E.e)} points.${E.n ? ` n = ${E.n} games.` : ''}`;
    return `<span class="pb-ed ${E.e > 0 ? 'pos' : E.e < 0 ? 'neg' : ''}${cls}" data-tip="${esc(tip)}"><b>${sgn(E.e)}</b>${E.n ? `<small>n = ${E.n}</small>` : ''}</span>`;
  }
  /* the projection beside the chart: our chance and the market's, the edge between them, and the last-10 average against
     the line. Only what the row has; a figure with nothing behind it is left out */
  function proj(r) {
    const L = r.lean, items = [];
    // statread.js wording (QA, Dec 12): "Model estimate", as the Lab says it; no "High confidence" beside a 58% lean
    if (L.chance != null) items.push(['Model estimate', pc(L.chance), `${side(r).toLowerCase()} · ${r.n} games`]);
    if (L.market != null) items.push(['Market', pc(L.market), 'two-sided price']);
    // the one Edge (Model estimate minus the market, whole points), the figure Home and the Lab overview show for this line
    const ed = L.chance != null && L.market != null ? Math.round(L.chance * 100) - Math.round(L.market * 100) : null;
    if (ed != null) items.push(['Edge', `<b class="${ed > 0 ? 'pos' : ed < 0 ? 'neg' : ''}">${sgn(ed)}</b>`, 'pts, model minus market']);
    if (r.avg10 != null && r.n) items.push(['L10 average', avg1(r.avg10), `line ${fmt(r.line)} · n = ${Math.min(10, r.n)}`]);
    return items.length ? `<dl class="pb-proj" aria-label="Projection">${items.map(([k, v, n]) => `<div><dt>${k}</dt><dd>${v.startsWith('<b') ? v : `<b>${v}</b>`}<small>${esc(n)}</small></dd></div>`).join('')}</dl>` : '';
  }
  // "Why it ranks here": the three things the order reads, each with its sample
  function ranks(r) {
    const E = edgeOf(r), w = r.w.l10, rk = r.rank, bits = [];
    bits.push(E ? `${HVM} <b class="${E.e > 0 ? 'pos' : E.e < 0 ? 'neg' : ''}">${sgn(E.e)}</b> (${pc(E.rate)} against the market’s ${pc(E.mkt)}${E.n ? `, n = ${E.n}` : ''})` : 'No market price to set the hit rate against');
    bits.push(w && w.dec ? `L10 <b>${w.shown ? pc(w.rate) : `${w.hit}/${w.dec}`}</b> (${w.hit} of ${w.dec}, n = ${w.dec})` : 'L10: no games yet');
    if (rk && rk.of) bits.push(`${esc(r.opp || 'Opponent')} rank <b>${ordinal(rk.r)} of ${rk.of}</b>${rk.games ? ` (n = ${rk.games} games)` : ''}`);
    return `<p class="pb-rank"><span class="pb-rank-k pb-sh" role="heading" aria-level="3">Why it ranks here</span> ${bits.join('<span aria-hidden="true"> · </span>')}</p>`;
  }
  function minis(r) {
    const L = window.flLabCore, gs = (r.p.games || []).filter(g => g && g.v != null && !isNaN(g.v)); if (!L?.splits) return '';
    const S = L.splits(gs, { line: r.line, side: r.side, yes: r.yes }), word = side(r).toLowerCase(), cards = [];
    const rec = x => !x || !x.n ? '<b>—</b><small>No games</small>' : x.n - x.push >= 5 ? `<b>${pc(x.rate)}</b><small>${x.hit} of ${x.n - x.push} · n = ${x.n}</small>` : `<b>${x.hit}/${x.n - x.push}</b><small>Too few to rate · n = ${x.n}</small>`;
    const rk = r.rank, stat = String(r.label || '').toLowerCase();
    if (rk && rk.of) cards.push(`<li class="pb-mini"><span class="pb-mk">Matchup</span><b>${ordinal(rk.r)} of ${rk.of}</b><small>${esc(r.opp || 'The opponent')} allows the ${rk.r <= rk.of / 2 ? `${ordinal(rk.r)} most` : `${ordinal(rk.of + 1 - rk.r)} fewest`} ${esc(stat)}${rk.games ? ` · n = ${rk.games} games` : ''}${rk.src === 'board' ? ' · teams on tonight’s board' : ''}</small></li>`);
    const ha = [['Home', S.home], ['Away', S.away]].filter(([, x]) => x && x.n);   // a side with no games is left out, not shown as "No games"
    if (ha.length) cards.push(`<li class="pb-mini"><span class="pb-mk">${ha.length > 1 ? 'Home and away' : ha[0][0]}, ${esc(word)} ${esc(fmt(r.line))}</span><span class="pb-m2">${ha.map(([l, x]) => `<span><i>${l}</i>${rec(x)}</span>`).join('')}</span></li>`);
    const avg = xs => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10 : null, sl = L.seasonLen ? L.seasonLen(gs) : gs.length;
    const a5 = avg(gs.slice(0, 5).map(g => g.v)), aS = avg(gs.slice(0, sl).map(g => g.v)), n5 = Math.min(5, gs.length), nS = Math.min(sl, gs.length);
    if (a5 != null) cards.push(`<li class="pb-mini"><span class="pb-mk">Last 5 against the season</span>${`<span class="pb-m2"><span><i>Last 5</i><b>${avg1(a5)}</b><small>avg · n = ${n5}</small></span><span><i>Season</i><b>${aS == null ? '—' : avg1(aS)}</b><small>avg · n = ${nS}</small></span></span><small>${aS == null ? '' : a5 > aS ? `${avg1(a5 - aS)} above the season average` : a5 < aS ? `${avg1(aS - a5)} below the season average` : 'Level with the season average'} · line ${esc(fmt(r.line))}</small>`}</li>`);
    return cards.length ? `<ul class="pb-minis" aria-label="Matchup, home and away, and recent form">${cards.join('')}</ul>` : '';
  }
  // a scroll of the page or the quick view puts the chart's tooltip away, as the old chart did (its own sideways scroll does too)
  addEventListener('scroll', e => { if (X.ich && !(e.target?.closest && e.target.closest('.flc-sc'))) X.ich.highlight?.(null) }, { capture: true, passive: true });
  function mountChart(box, r, games, n) {
    const el = box.querySelector('#pbIcB'); if (!el || !window.flChart) return;
    const gs = games.filter(g => g).slice(0, n).reverse().map((g, i) => ({ id: (g.date || '') + ':' + i, date: g.date, opp: g.opp, oppAbbr: g.oppAbbr, home: g.home, v: g.v == null || isNaN(g.v) ? null : +g.v }));
    X.ich = flChart.create(el, { games: gs, line: r.line, side: r.side, label: r.label, player: r.name, step: .5, height: X.drawer ? (innerHeight < 880 ? 190 : 230) : 200,
      onPick: () => openRow(X.sel), empty: 'No games on record for this player yet.' });
    box.querySelector('.pb-icw')?.addEventListener('click', e => { const b = e.target.closest('[data-pbw]'); if (!b || b.getAttribute('aria-pressed') === 'true') return; X.cw = b.dataset.pbw === 'all' ? 'all' : +b.dataset.pbw; inspect() });
  }
  function inspect() {
    const box = $('pbI'); if (!box) return;
    const r = X.rows[X.sel]; if (!r || (!X.drawer && !X.sheet)) { box.innerHTML = ''; X.ih = ''; return }   // drawn only while the quick view is open
    const chips = B.why(r), A = window.flLabActs || window.flLabActions;
    // every game on record, so the chart offers L5, L10, L20 and Season; it opens on the last 10
    const games = r.p.games || [];
    /* the quick view's chart is the Lab's own chart (flchart.js, redesign Dec 13): same bars, same dashed line, same
       hit/miss/push counting, so the board, the quick view and the Lab never disagree. L5/L10/L20/Season switch its window. */
    const cwN = { 5: 5, 10: 10, 20: 20, all: 82 }, cw = cwN[X.cw] ? X.cw : 10, nG = games.filter(g => g && g.v != null).length;
    const wins = [[5, 'L5'], [10, 'L10'], [20, 'L20'], ['all', 'Season']].filter(([k], ix) => ix === 0 || k === 'all' ? nG > 0 : nG > cwN[[5, 10, 20][ix - 1]]);
    const chart = window.flChart && games.length
      ? `<div class="fl-seg pb-icw" role="group" aria-label="Games shown">${wins.map(([k, l]) => `<button type="button" class="fl-seg__b" data-pbw="${k}" aria-pressed="${String(k) === String(cw)}">${l}</button>`).join('')}</div><div class="pb-icb" id="pbIcB"></div>`
      : spark(r, { w: 300, h: 72 });
    // the player's research, first thing under the name: the one player page the board opens (the row does the same)
    const full = `<a class="pb-full" href="${esc(playerAddr(r))}" data-pb="research">Open research<span class="sr-only">: ${esc(r.name)}, ${esc(H()?.propText(r) || '')}</span></a>`;
    const html = `<div class="pb-ih">${H()?.face(r.photo, r.name, 'av-md', r) || ''}<div class="pb-nm"><h2 id="pbIT">${esc(r.name)}</h2><small>${esc(r.gameLabel)}${r.start ? ` · ${esc(H()?.when(r.start) || '')}` : ''}</small>${full}</div>
        ${X.sheet ? `<button type="button" class="pbx-back" data-pb="closesheet" aria-label="Back to the Prop Board">${SV('<path d="m15 18-6-6 6-6"/>', 18)}<span>Back</span></button>` : X.drawer ? `<button type="button" class="ib" data-pb="closedrawer" aria-label="Close the detail">${ic('x', 18)}</button>` : ''}</div>
      <p class="pb-ip"><b>${esc(H()?.propText(r) || '')}</b>${r.lean.chance != null && !X.drawer && !X.sheet ? `<span>Model estimate ${pc(r.lean.chance)} ${esc(side(r).toLowerCase())}</span>` : ''}</p>
      <div class="pb-ic">${chart}</div>
      ${(P => P ? `<h3 class="pb-sh">Projection</h3>${P}` : '')(proj(r))}
      ${ranks(r)}
      ${r.w && ['l5', 'l10', 'l20', 'season', 'h2h'].some(k => r.w[k]?.n) ? `<h3 class="pb-sh">Hit rates${r.yes ? '' : `, ${esc(side(r).toLowerCase())} ${esc(fmt(r.line))}`}</h3>` : ''}
      <div class="pb-istrip" role="group" aria-label="Hit rates for the ${esc(side(r).toLowerCase())}">${[['l5', 'L5', 'Last 5'], ['l10', 'L10', 'Last 10'], ['l20', 'L20', 'Last 20'], ['season', 'Season', 'This season'], ['h2h', r.opp ? `vs ${r.opp}` : 'H2H', `Against ${r.opp || 'this opponent'}`]].filter(([k]) => r.w[k]?.n).map(([k, s, l]) => `<span class="pb-is"><small>${esc(s)}</small>${hr(r.w[k], l, r)}</span>`).join('')}</div>
      ${sumLine(r)}
      ${(M => M ? `<h3 class="pb-sh">Matchup and splits</h3>${M}` : '')(minis(r))}
      <h3 class="pb-sh pb-wh">Why this pick</h3>
      ${chips.length ? `<ul class="pb-why">${chips.map(c => `<li class="t-${c.tone}" data-tip="${esc(c.tip)}">${esc(c.t)}</li>`).join('')}</ul>` : '<p class="lb">Too few games on record to say more.</p>'}
      <div class="pb-ia"><button type="button" class="pbx-btn is-primary" data-pb="research">Open research<span class="sr-only">: ${esc(r.name)}, ${esc(H()?.propText(r) || '')}</span></button>${window.flPropX?.open && !r.past ? `<button type="button" class="bt ghost sm" data-pb="panel">${ic('bars', 16)}Research panel<span class="sr-only"> for ${esc(r.name)}</span></button>` : ''}
        ${A?.html ? A.html(r.p) : `<button type="button" class="bt ghost sm" data-pb="link">${ic('share', 16)}Copy link</button>`}</div>`;
    /* a refresh that changes nothing leaves the detail as it is: its chart keeps the window chosen, and a button that
       opened something (the research panel) is still there to take the focus back when that closes */
    if (box.firstElementChild && X.ih === html) return;
    const oldA = box.querySelector(':scope > .pb-ia'), was = oldA?.outerHTML, f = document.activeElement, fk = f && box.contains(f) ? (f.id ? `#${f.id}` : f.dataset?.pb ? `[data-pb="${f.dataset.pb}"]` : null) : null;
    X.ich?.destroy?.(); X.ich = null;
    X.ih = html; box.innerHTML = html;
    mountChart(box, r, games, cwN[cw]);
    const nuA = box.querySelector(':scope > .pb-ia'); if (oldA && nuA && nuA.outerHTML === was) nuA.replaceWith(oldA);   // the same buttons, the same nodes
    if (fk && !box.contains(document.activeElement)) { const n = box.querySelector(fk); if (n && !n.hasAttribute('tabindex') && n.matches('h1,h2,h3,div,section,p,span')) n.tabIndex = -1; n?.focus({ preventScroll: true }) }   // a heading that held focus (the drawer's) gets it back after a redraw
  }
  function select(i, o = {}) {
    if (!X.rows.length) return; i = Math.max(0, Math.min(X.rows.length - 1, i)); if (i === X.sel && !o.force) return;
    const prev = $('pbr-' + X.sel); if (prev) { prev.classList.remove('is-sel'); prev.setAttribute('aria-selected', 'false') }
    X.sel = i; X.selId = X.rows[i].id;
    const tr = $('pbr-' + i); if (tr) { tr.classList.add('is-sel'); tr.setAttribute('aria-selected', 'true') }
    $('pbT')?.setAttribute('aria-activedescendant', 'pbr-' + i);
    if (o.scroll) { const tw = $('pbTw'), headH = $('pbT')?.tHead?.offsetHeight || 40, y = i * rh(); if (y < tw.scrollTop) tw.scrollTop = y; else if (y + rh() > tw.scrollTop + tw.clientHeight - headH) tw.scrollTop = y + rh() - tw.clientHeight + headH; paint() }
    clearTimeout(X.it); X.it = setTimeout(inspect, o.now ? 0 : 60);
  }
  /* a row opens the player's own page at its own address, #/player/<league>/<name>-<id>, so it can be shared and Back
     returns to the board with its filters. The address names the player, so the page header has the name at once
     while the game log loads. Without a known ESPN id (soccer, a name no roster lists) the Lab workspace opens. */
  const PAGE_OF = { nba: ['bbplayer', 'nba'], wnba: ['bbplayer', 'wnba'], nfl: ['fbplayer', 'nfl'], nhl: ['hkplayer', 'nhl'] };
  const profileAddr = r => { const t = PAGE_OF[r.sport], id = r.p?.espnId; return t && id && window.flRoutes?.playerHref ? window.flRoutes.playerHref(t[0], id, t[1], r.name) : '' };
  /* One player page from the board (QA P2-20, fix round): the Lab research, on this line. Its address is the one a
     search result gives a research page (search.js, #/go/ with the Lab's arguments), so Cmd-click and a shared link
     open the same research; the profile is reached from inside it. */
  const labArgs = r => ({ sport: r.sport, name: r.name, player: r.name, kind: 'player', stat: r.k, line: r.line, side: r.side });
  const playerAddr = r => r?.name ? '#/go/' + new URLSearchParams({ k: 'lab', sp: '', id: 'lab:' + r.sport + ':' + r.name, t: r.name, lab: JSON.stringify(labArgs(r)) }) : '';
  void profileAddr;
  function openRow(i) {
    const r = X.rows[i]; if (!r) return; track('board_row', { sport: r.sport, stat: r.k });
    keepBack(); closeSheet(true); closeDrawer(true); hideTip();
    // the Lab's research workspace, on this player with this statistic, line and side already chosen
    X.api?.open({ sport: r.sport, player: r.name, name: r.name, kind: 'player', stat: r.k, line: r.line, side: r.side });
  }
  /* wide screens: the detail is a drawer on the right, about 500px, over the table's right-hand columns. A click or
     Enter opens it on that line; j and k move it along the list; Esc or its close button put it away and give the
     table back its focus. Full height, so the chart and why it ranks are in view at 1280 x 800 (live review, msg-18). */
  addEventListener('hashchange', () => setTimeout(() => { if (X.drawer && !here()) { X.drawer = false; $('pbI')?.classList.remove('is-drawer'); document.documentElement.classList.remove('pb-drawer-on') } }, 0));
  function openDrawer(i) {
    hideTip(); select(i, { now: true, force: true }); clearTimeout(X.it); X.drawer = true; inspect();   // drawn now, so the heading it focuses is the one that stays
    const I = $('pbI'); if (!I) return; I.classList.add('is-drawer'); I.setAttribute('role', 'region'); I.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown Escape'); I.setAttribute('aria-labelledby', 'pbIT'); document.documentElement.classList.add('pb-drawer-on');
    const h = $('pbIT'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }) }
    // the filter bar stays in view and uncovered (live review, msg-21): below the site header, the page lifts it to the top
    // first, so the drawer under it has the height for the chart, the projection and Why it ranks here (msg-18, 1280 x 800;
    // the redesign's compact header leaves the bar at about a quarter of the screen, where the old 30% rule never lifted it)
    const bar = $('pbBar'), topH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0;
    if (bar) { const bt = bar.getBoundingClientRect().top; if (bt > topH + 4) scrollBy({ top: bt - topH - 4, behavior: window.flKit?.reduced?.() ? 'auto' : 'smooth' }) }
    placeDrawer(); track('board_detail', { sport: X.rows[i]?.sport });
  }
  /* The filter bar and the table's header row stay in view while the lines scroll (Erez, queue 9, item 2). On a wide
     screen the bar pins under the site header (pages.css, round 9) and the table fills the rest of the screen under it,
     so its own header row is always showing. --pb-barh is the bar's height, kept up to date as chips wrap. The wheel
     over the table first scrolls the page until the bar is pinned, and back up past the first row it gives the page
     its scroll again, so the two scrollers read as one. */
  const wideBar = () => matchMedia('(min-width: 641px)').matches;
  function pin() {
    const bar = $('pbBar'), tw = $('pbTw'), el = X.el; if (!bar || !tw || !el) return;
    const set = () => el.style.setProperty('--pb-barh', `${Math.round(bar.getBoundingClientRect().height)}px`); set();
    if (window.ResizeObserver) { X.barRO?.disconnect(); X.barRO = new ResizeObserver(set); X.barRO.observe(bar) }
    tw.addEventListener('wheel', ev => {
      if (!wideBar() || ev.ctrlKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
      const topH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0, bt = bar.getBoundingClientRect().top;
      const dy = ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaMode === 2 ? ev.deltaY * innerHeight : ev.deltaY;
      if (dy > 0 && bt > topH + 1) { ev.preventDefault(); scrollBy({ top: Math.min(dy, bt - topH), behavior: 'auto' }) }
      else if (dy < 0 && tw.scrollTop <= 0 && scrollY > 0) { ev.preventDefault(); scrollBy({ top: dy, behavior: 'auto' }) }
    }, { passive: false });
  }
  // the drawer starts under the filter bar while the bar is on screen, under the site header once it has scrolled away
  function placeDrawer() {
    const I = $('pbI'); if (!X.drawer || !I) return;
    const bar = $('pbBar'), topH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0;
    const ctl = bar?.querySelector('.pb-row2') || bar, b = ctl ? ctl.getBoundingClientRect().bottom : 0; I.style.setProperty('--pb-dt', `${Math.round(Math.max(topH, Math.min(b, innerHeight * .45))) + 8}px`);
    // wide screens keep the table beside the drawer, not under it, so the row's numbers stay readable while it is open
    const main = X.el?.querySelector('.pbx-main'); if (main) { const need = innerWidth >= 1360 ? Math.max(0, Math.round(main.getBoundingClientRect().right - (innerWidth - 8 - I.offsetWidth) + 12)) : 0; main.style.paddingRight = need ? `${need}px` : '' }
  }
  let dRaf = 0; const onPage = () => { if (X.drawer && !dRaf) dRaf = requestAnimationFrame(() => { dRaf = 0; placeDrawer() }) };
  addEventListener('scroll', onPage, { passive: true }); addEventListener('resize', onPage);
  function closeDrawer(silent) {
    if (!X.drawer) return; X.drawer = false; const I = $('pbI'); const main = X.el?.querySelector('.pbx-main'); if (main) main.style.paddingRight = ''; I?.classList.remove('is-drawer'); I?.removeAttribute('role'); I?.removeAttribute('aria-labelledby'); I?.removeAttribute('aria-keyshortcuts'); document.documentElement.classList.remove('pb-drawer-on');
    inspect(); if (!silent) $('pbT')?.focus({ preventScroll: true });
  }
  function openSheet(i) { select(i, { now: true }); X.sheet = true; inspect(); const I = $('pbI'); I.classList.add('is-sheet'); I.setAttribute('role', 'dialog'); I.setAttribute('aria-modal', 'true'); I.setAttribute('aria-labelledby', 'pbIT'); document.documentElement.classList.add('pb-sheet-on'); I.querySelector('[data-pb="closesheet"]')?.focus() }
  function closeSheet(silent) { if (!X.sheet) return; X.sheet = false; const I = $('pbI'); I?.classList.remove('is-sheet'); I?.removeAttribute('role'); I?.removeAttribute('aria-modal'); document.documentElement.classList.remove('pb-sheet-on'); inspect(); if (!silent) $('pbT')?.focus({ preventScroll: true }) }

  /* ---------- tooltips: one floating tip for every [data-tip], on hover and on keyboard focus ---------- */
  let tipFor = null;
  function showTip(t) {
    const tip = $('pbTip'); if (!tip || !t?.dataset.tip) return; tipFor = t;
    tip.textContent = t.dataset.tip; tip.hidden = false;
    const r = t.getBoundingClientRect(), w = Math.min(300, innerWidth - 16); tip.style.maxWidth = w + 'px';
    const h = tip.offsetHeight, tw = tip.offsetWidth, left = Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)), top = r.top - h - 8 < 64 ? r.bottom + 8 : r.top - h - 8;
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }
  function hideTip() { const tip = $('pbTip'); if (tip) tip.hidden = true; tipFor = null }

  /* ---------- events ---------- */
  const here = () => X.el?.isConnected && window.flLabSub?.current?.() === 'explorer';
  // the bar is drawn again on every change: the control that had focus gets it back (same filter and value)
  const focusKey = () => {
    const a = document.activeElement; if (!a || !($('pbBar')?.contains(a) || $('pbFsBox')?.contains(a))) return null;
    for (const k of ['pbm', 'pbr', 'pbcol', 'pbdd', 'pbpreset', 'pbview', 'pbclr', 'pb']) if (a.dataset?.[k] != null) return `[data-${k}="${CSS.escape(a.dataset[k])}"]${a.value != null && (k === 'pbm' || k === 'pbr') ? `[value="${CSS.escape(a.value)}"]` : ''}`;
    return a.matches('[data-pbsoft]') ? '[data-pbsoft]' : null;
  };
  const setF = (o, quiet) => { const fk = focusKey(); X.f = { ...X.f, ...o }; apply(quiet); syncBar(); if (fk) { const n = (X.fsheet ? $('pbFsBox') : $('pbBar'))?.querySelector(fk); (n && !n.disabled ? n : X.dd ? $('pbBar')?.querySelector(`[data-pbdd="${X.dd}"]`) : $('pbQ'))?.focus({ preventScroll: true }) } };
  /* the dropdowns: one open at a time; a click outside or Esc closes it and gives its button the focus back */
  function openDd(k, focus = true) {
    X.dd = k; for (const d of X.el.querySelectorAll('.pbx-dd')) { const me = d.dataset.dd === k; d.classList.toggle('is-open', me); d.querySelector('.pbx-ddb')?.setAttribute('aria-expanded', String(me)); const p = d.querySelector('.pbx-ddp'); if (p) p.hidden = !me }
    if (k && focus) X.el.querySelector(`#pbdd-${k}`)?.querySelector('input:checked:not([disabled]),input:not([disabled]),button')?.focus({ preventScroll: true });
    if (k) placeDd(k);
  }
  // a dropdown that would run off the right edge opens leftwards
  function placeDd(k) { const p = $('pbdd-' + k); if (!p) return; p.classList.remove('is-flip'); const r = p.getBoundingClientRect(); if (r.right > document.documentElement.clientWidth - 8) p.classList.add('is-flip') }
  const closeDd = focus => { const k = X.dd; if (!k) return false; openDd(null); if (focus) X.el.querySelector(`[data-pbdd="${k}"]`)?.focus(); return true };
  // the phone sheet: a dialog over the board, with the page behind it held still
  function openSheetF() { X.fsheet = true; X.dd = null; syncBar(); document.documentElement.classList.add('pbx-fs-on'); $('pbFsT')?.focus({ preventScroll: true }) }
  function closeSheetF(focus = true) { if (!X.fsheet) return false; X.fsheet = false; document.documentElement.classList.remove('pbx-fs-on'); const fs = $('pbFs'); if (fs) fs.hidden = true; X.el?.querySelector('[data-pb="sheet"]')?.setAttribute('aria-expanded', 'false'); if (focus) X.el?.querySelector('[data-pb="sheet"]')?.focus({ preventScroll: true }); return true }
  document.addEventListener('pointerdown', ev => { if (!here() || !X.dd) return; const d = X.el.querySelector('.pbx-dd.is-open'); if (d && !d.contains(ev.target)) openDd(null) }, true);
  document.addEventListener('click', ev => {
    if (!here() || !inMe(ev.target)) return;
    const t = ev.target;
    const s = t.closest('[data-pbsort]'); if (s) { const k = s.dataset.pbsort; track('board_sort', { key: k }); setF(X.f.sort === k ? { dir: X.f.dir === 'asc' ? 'desc' : 'asc' } : { sort: k, dir: B.SORT_DIR?.[k] || 'desc' }); return $('pbT')?.querySelector(`[data-pbsort="${k}"]`)?.focus() }
    const dd = t.closest('[data-pbdd]'); if (dd) { const k = dd.dataset.pbdd; return X.dd === k ? closeDd(true) : openDd(k) }
    const ch = t.closest('[data-pbchip]'); if (ch) { const [k, v] = ch.dataset.pbchip.split('|'); track('board_filter', { key: k + ':chip' });
      const left = X.el.querySelectorAll('[data-pbchip]').length - 1, o = k === 'q' ? { q: '' } : MULTI.includes(k) ? { [k]: sel(k).filter(x => x !== v).join(',') || 'all' } : { [k]: B.DEFAULTS[k] };
      if (k === 'q') { const q = $('pbQ'); if (q) q.value = '' }
      setF(o); say(`Removed the filter ${ch.textContent.trim()}.`); (X.el.querySelector('[data-pbchip]') || (left ? null : $('pbQ')))?.focus({ preventScroll: true }); return }
    const cl = t.closest('[data-pbclr]'); if (cl) { const k = cl.dataset.pbclr; track('board_filter', { key: k + ':clear' }); if (k === 'sport') { X.sportFrom = 'url'; UI()?.note(X.el, '') } return setF(k === 'more' ? Object.fromEntries(MORE.map(m => [m, B.DEFAULTS[m]])) : { [k]: B.DEFAULTS[k] }) }
    const sp = t.closest('button[data-pbsport]'); if (sp) { X.sportFrom = 'url'; UI()?.note(X.el, ''); UI()?.sport.set(sp.dataset.pbsport); return setF({ sport: sp.dataset.pbsport, stat: 'all', game: 'all', team: 'all' }) }   // "Open now" in an empty sport
    if (t.closest('[data-pb="allcols"]')) { setCols(COLS.map(c => c[0])); X.el.querySelector('[data-pbdd="cols"]')?.focus(); track('board_cols', { shown: COLS.length }); return }
    if (t.closest('[data-pb="defcols"]')) { setCols(DEF_COLS); X.el.querySelector('[data-pbdd="cols"]')?.focus(); track('board_cols', { shown: DEF_COLS.length }); return }
    const pr = t.closest('[data-pbpreset]'); if (pr) { const p = B.PRESETS.find(x => x[0] === pr.dataset.pbpreset); const on = B.presetOf(X.f) === p[0];
      const reset = { side: 'all', min: 0, games: 0, streak: 0, soft: false, sort: B.DEFAULTS.sort, dir: 'desc' }; track('board_preset', { preset: p[0] }); X.dd = null; setF(on ? reset : { ...reset, ...p[3] }); X.el.querySelector('[data-pbdd="views"]')?.focus({ preventScroll: true }); say(on ? `Turned off ${p[1]}.` : `Showing ${p[1]}: ${p[2]}.`); return }
    const vw = t.closest('[data-pbview]'); if (vw) { const v = X.views.find(x => x.id === vw.dataset.pbview); if (v) { X.f = B.decode(v.qs); X.dd = null; closeSheetF(false); const vc = colsOf(v.cols); if (vc && vc.length) setCols(vc); syncBar(); apply(); X.el.querySelector('[data-pbdd="views"]')?.focus(); say(`Opened the view ${v.name}${v.cols ? ', with its columns' : ''}.`) } return }
    const ux = t.closest('[data-pbunview]'); if (ux) { const v = X.views.find(x => x.id === ux.dataset.pbunview); X.views = X.views.filter(x => x.id !== ux.dataset.pbunview); store.set('fl.pbViews', X.views); syncBar(); say(v ? `Deleted the saved view ${v.name}.` : ''); return (X.el.querySelector('#pbdd-views [data-pbview], #pbdd-views [data-pb="save"]') || X.el.querySelector('[data-pbdd="views"]'))?.focus() }
    const qv = t.closest('[data-pbqv]'); if (qv) { const i = +qv.dataset.pbqv; return wide() ? openDrawer(i) : openSheet(i) }
    if (t.closest('[data-la]')) return;   // the star: labacts.js handles it (and repaints through fl:labstash)
    const nm = t.closest('[data-pbnm]'); if (nm && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button)) return;   // the name is a real link to the player's page: Cmd, Ctrl or Shift opens it in a new tab
    if (nm) ev.preventDefault();   // a plain click on the name does what the row does
    const tr = t.closest('tr[data-pbi]'); if (tr && (nm || !t.closest('a,button,select,input,label'))) return openRow(+tr.dataset.pbi);
    const g = t.closest('[data-pbgone]'); if (g) { try { const o = JSON.parse(g.dataset.pbgone); keepBack(); X.api?.open({ sport: o.sport, player: o.name, name: o.name, kind: 'player', stat: o.stat }) } catch (e) { window.flLog?.('labboard', e) } return }
    if (t.closest('[data-pbrow="open"]')) { track('board_row', { sport: X.rows[X.sel]?.sport, stat: X.rows[X.sel]?.k }); keepBack(); closeSheet(true); closeDrawer(true); return }
    if (t.closest('a.pb-full')) { if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return; ev.preventDefault() }   // Cmd-click opens the research in a new tab
    const a = t.closest('[data-pb]')?.dataset.pb; if (!a) return;
    if (a === 'retry') { window.flSkel?.restart('lab:board'); window.flSkel?.restart('lab:board:again'); X.t0 = Date.now(); X.err = ''; draw(); return load(true) }
    if (a === 'clear' || a === 'clearall') { track('board_filter', { key: 'clearall' }); const q = $('pbQ'); if (q) q.value = ''; setF({ ...B.DEFAULTS, sport: X.f.sport, sort: X.f.sort, dir: X.f.dir, q: '' }); say('Cleared every filter.'); if (!X.el.contains(document.activeElement) || document.activeElement === document.body) $('pbQ')?.focus({ preventScroll: true }); return }
    if (a === 'sheet') return X.fsheet ? closeSheetF() : openSheetF();
    if (a === 'sheetx') return closeSheetF();
    if (a === 'open') return openRow(X.sel);
    if (a === 'research') return openRow(X.sel);
    if (a === 'panel') { const r = X.rows[X.sel]; if (r) { keepBack(); closeSheet(true); window.flPropX?.open(r.p, t.closest('[data-pb]')) } return }
    if (a === 'clearq') { const q = $('pbQ'); if (q) q.value = ''; return setF({ q: '' }) }
    if (a === 'tell' || a === 'untell') { const sps = B.pick(X.f.sport), o = { sport: sps && sps.length === 1 ? sps[0] : 'all', player: t.closest('[data-pb]').dataset.pbwho || '' }; window.flAlerts?.[a === 'tell' ? 'watchPosts' : 'unwatchPosts']?.(o); draw(); return X.el.querySelector(`[data-pb="${a === 'tell' ? 'untell' : 'tell'}"]`)?.focus() }
    if (a === 'closesheet') return closeSheet();
    if (a === 'closedrawer') return closeDrawer();
    if (a === 'copy' || a === 'link') { const url = a === 'link' && X.rows[X.sel] ? shareUrl(X.rows[X.sel]) : location.href;
      (navigator.clipboard?.writeText ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => say(a === 'link' ? 'Link to this line copied.' : 'Link copied. It opens the board with these filters and this sort.'), () => say(`Copy this link: ${url}`)); track('board_share'); return }
    if (a === 'board') { const q = B.encode(X.f), sps = B.pick(X.f.sport), sp = sps ? sps.map(s => SPORT[s] || s).join(', ') : 'All sports', n = activeCount();
      return window.flBoards?.offer?.({ kind: 'props', key: `board:${q}`, label: `Prop Board · ${sp}`, sub: [B.presetOf(X.f) ? (B.PRESETS.find(x => x[0] === B.presetOf(X.f)) || [])[1] : '', n ? `${n} ${n === 1 ? 'filter' : 'filters'}` : 'No filters'].filter(Boolean).join(' · '),
        open: { lab: { tool: 'props', sport: sps && sps.length === 1 ? sps[0] : '', board: q } } }, t.closest('button')) }
    if (a === 'save') { closeDd(false); closeSheetF(false); const f = $('pbSaveF'), open = f.hidden; f.hidden = !open; X.el.querySelector('.pbx-acts [data-pb="save"]')?.setAttribute('aria-expanded', String(open)); if (open) $('pbSaveN').focus(); return }
    if (a === 'cancelsave') { $('pbSaveF').hidden = true; X.el.querySelector('.pbx-acts [data-pb="save"]')?.setAttribute('aria-expanded', 'false'); return X.el.querySelector('.pbx-acts [data-pb="save"]')?.focus() }
  });
  document.addEventListener('submit', ev => {
    if (!here() || ev.target.id !== 'pbSaveF') return; ev.preventDefault();
    const name = $('pbSaveN').value.trim().slice(0, 32); if (!name) return;
    const qs = B.encode(X.f), id = 'v' + Date.now().toString(36);
    X.views = [{ id, name, qs, cols: shownCols(), at: Date.now() }, ...X.views.filter(v => v.name.toLowerCase() !== name.toLowerCase())].slice(0, 12); store.set('fl.pbViews', X.views);
    $('pbSaveF').hidden = true; $('pbSaveN').value = ''; X.el.querySelector('.pbx-acts [data-pb="save"]')?.setAttribute('aria-expanded', 'false');
    syncBar(); say(`Saved the view ${name}, with its filters, sort and columns. Open it from Views.`); X.el.querySelector('[data-pbdd="views"]')?.focus({ preventScroll: true }); track('board_view_save');
  });
  document.addEventListener('change', ev => {
    if (!here()) return; const t = ev.target;
    const col = t.dataset?.pbcol; if (col) { const on = new Set(shownCols()); if (t.checked) on.add(col); else on.delete(col); setCols([...on]); track('board_cols', { shown: on.size }); return }
    const m = t.dataset?.pbm; if (m) {
      const xs = new Set(sel(m)); if (t.checked) xs.add(t.value); else xs.delete(t.value);
      const all = m === 'side' ? xs.size === 2 : false, v = !xs.size || all ? 'all' : [...xs].join(',');
      track('board_filter', { key: m });
      if (m === 'sport') { X.sportFrom = 'url'; UI()?.note(X.el, ''); const one = B.pick(v); if (one && one.length === 1) UI()?.sport.set(one[0]); return setF({ sport: v, stat: 'all', game: 'all', team: 'all' }) }
      return setF({ [m]: v });
    }
    const r = t.dataset?.pbr; if (r) { const d = B.DEFAULTS[r], v = typeof d === 'number' ? +t.value : t.value; track('board_filter', { key: r }); return setF(r === 'sort' ? { sort: v, dir: B.SORT_DIR?.[v] || 'desc' } : { [r]: v }) }
    if (t.matches?.('[data-pbsoft]')) return setF({ soft: t.checked });
  });
  let qT = 0;
  document.addEventListener('input', ev => { if (!here() || ev.target.id !== 'pbQ') return; X.f.q = ev.target.value.slice(0, 60); clearTimeout(qT); qT = setTimeout(() => { apply(); const b = $('pbBar'); if (b && !!X.f.q !== !!b.querySelector('[data-pb="clearall"]')) { const s = ev.target.selectionStart; syncBar(); const q = $('pbQ'); q?.focus({ preventScroll: true }); q?.setSelectionRange?.(s, s) } }, 60) });
  document.addEventListener('keydown', ev => {
    if (!here() || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const t = ev.target, typing = t.matches?.('input[type="search"],input[type="text"],input:not([type]),select,textarea,[contenteditable="true"]');
    if (ev.key === 'Escape' && X.fsheet) { ev.preventDefault(); return closeSheetF() }
    if (ev.key === 'Tab' && X.fsheet) {   // the sheet is modal: Tab cycles inside it
      const its = [...($('pbFs')?.querySelectorAll('button:not([disabled]),input:not([disabled]),[tabindex="-1"]#pbFsT') || [])].filter(n => n.getClientRects().length); if (!its.length) return;
      const i = its.indexOf(document.activeElement), j = ev.shiftKey ? (i <= 0 ? its.length - 1 : i - 1) : (i < 0 || i === its.length - 1 ? 0 : i + 1); ev.preventDefault(); return its[j].focus() }
    if (ev.key === 'Escape' && X.dd) { ev.preventDefault(); return closeDd(true) }
    if (ev.key === 'Escape') { if (X.sheet) { ev.preventDefault(); return closeSheet() } if (X.drawer) { ev.preventDefault(); return closeDrawer() } if (t.closest?.('.pb-insp')) { ev.preventDefault(); return $('pbT')?.focus({ preventScroll: true }) } if (tipFor) return hideTip(); if (t.id === 'pbQ' && t.value) { ev.preventDefault(); t.value = ''; X.f.q = ''; return apply() } return }
    // arrows move between a dropdown's options
    if (X.dd && t.closest?.('.pbx-ddp') && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { const its = [...$('pbdd-' + X.dd).querySelectorAll('input:not([disabled]),button:not([hidden])')], i = its.indexOf(t); if (i >= 0 && t.type !== 'radio') { ev.preventDefault(); its[Math.max(0, Math.min(its.length - 1, i + (ev.key === 'ArrowDown' ? 1 : -1)))].focus() } return }
    if (typing) { if (t.id === 'pbQ' && ev.key === 'ArrowDown' && X.rows.length) { ev.preventDefault(); $('pbT').focus(); select(X.sel, { force: true, scroll: true }) } else if (t.id === 'pbQ' && ev.key === 'Enter') { ev.preventDefault(); clearTimeout(qT); X.f.q = t.value.slice(0, 60); apply(true); const who = new Set(X.rows.map(r => `${r.sport}:${r.name}`)); if (t.value.trim() && who.size === 1) return openRow(0); if (X.rows.length) { $('pbT').focus(); select(0, { force: true, scroll: true }) } } return }
    if (ev.key === '/' && !t.closest?.('.pbx-ddp,.pbx-fs')) { ev.preventDefault(); return $('pbQ')?.focus() }
    // the quick view open: up and down move to the line above or below and the view follows; the chart inside it keeps
    // its own arrows (it reads one game at a time), and so do the controls that use them
    if (X.drawer && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && t.closest?.('#pbI') && !t.closest('svg,[role="radio"],[role="tab"],[role="slider"],select')) { ev.preventDefault(); return select(X.sel + (ev.key === 'ArrowDown' ? 1 : -1), { scroll: true }) }
    if (t.closest?.('.pbx-bar,.pb-insp,.pbx-savef,.pbx-head') && !['j', 'k'].includes(ev.key)) return;   // arrows and Enter keep their own job in the bar and the panel
    const inTable = t === $('pbT') || t.closest?.('#pbT tbody');
    if (ev.key === 'j' || (inTable && ev.key === 'ArrowDown')) { ev.preventDefault(); if (t !== $('pbT') && inTable) $('pbT').focus(); return select(X.sel + 1, { scroll: true }) }
    if (ev.key === 'k' || (inTable && ev.key === 'ArrowUp')) { ev.preventDefault(); return select(X.sel - 1, { scroll: true }) }
    if (inTable && (ev.key === 'Home' || ev.key === 'End')) { ev.preventDefault(); return select(ev.key === 'Home' ? 0 : X.rows.length - 1, { scroll: true }) }
    if (inTable && (ev.key === 'PageDown' || ev.key === 'PageUp')) { ev.preventDefault(); const step = Math.max(1, Math.floor(($('pbTw').clientHeight - 48) / rh())); return select(X.sel + (ev.key === 'PageDown' ? step : -step), { scroll: true }) }
    if (ev.key === 'Enter' && (t === $('pbT') || t === document.body)) { ev.preventDefault(); return openRow(X.sel) }
    if (ev.key === ' ' && t === $('pbT')) { ev.preventDefault(); if (!wide()) return openSheet(X.sel); openDrawer(X.sel); return }
  });
  document.addEventListener('mouseover', ev => { if (!here()) return; const t = ev.target.closest?.('[data-tip]'); if (t && t !== tipFor && inMe(t)) showTip(t); else if (!t && tipFor) hideTip() });
  document.addEventListener('focusin', ev => { if (!here()) return; const t = ev.target.closest?.('[data-tip]'); if (t && X.el.contains(t)) showTip(t); else hideTip() });
  // a star turned on or off (here or anywhere): the stars follow
  document.addEventListener('fl:labstash', () => { if (!here() || !X.all) return; if (X.f.sort === 'fav') apply(true); else paint(true) });
  let rzW = innerWidth;
  addEventListener('resize', () => { if (!here()) return; hideTip(); paint(true); const was = rzW < 761, now = barPhone(); rzW = innerWidth; if (was !== now) { closeSheetF(false); X.dd = null; syncBar() } if (wide() && X.sheet) { closeSheet(true); openDrawer(X.sel) } else if (!wide() && X.drawer) closeDrawer(true) });
  // leaving for the Lab or the research panel by any way (a link, the browser) keeps where the board was
  addEventListener('hashchange', () => { if (X.el?.isConnected && X.all && !/^#\/lab\/explorer/.test(location.hash) && !sess.get('fl.pbBack')) keepBack() });
  function say(text) { const s = $('pbSub'); if (!s) return; X.said = text; s.textContent = text; clearTimeout(X.sayT); X.sayT = setTimeout(() => { if ($('pbSub')) draw() }, 3500) }

  window.flLabSub?.add('explorer', { title: 'Prop Board', render, onLeave() { hideTip(); closeSheet(true); closeSheetF(false); X.dd = null; const fb = $('pbFsBox'); if (fb) fb.innerHTML = '' },
    tile: { name: 'Prop Board', line: 'Every line tonight with its hit rates, sortable', icon: 'bars' },
    count: ctx => ({ n: ctx.rows.length, label: ctx.rows.length === 1 ? 'prop tonight' : 'props tonight' }) });
  window.flBoard = { state: X, load, select, rows: () => X.rows };
  // the Lab page can open before this file has registered (seen on a slow first load of the plain files): the address
  // asked for the board, so open it now instead of leaving the Lab overview with nothing in it. The Lab's older path
  // may already have rewritten the address through Prop Explorer's filters (dropping the sort and the lists), so the
  // address this file first saw wins.
  const H0 = location.hash;
  setTimeout(() => { const m = /^#\/lab\/(?:explorer|props)(\?.*)?$/.exec(H0); if (!m || window.flPages?.current?.() !== 'lab') return;
    const rewrote = location.hash !== H0 && /^#\/lab(\/|$)/.test(location.hash);
    // the board is already up and its address keeps everything the first one asked for (it only added to it, say the
    // shared Lab sport): that is the board's own address, not one the older path stripped, so it stays
    const keeps = () => { const a = new URLSearchParams((m[1] || '').slice(1)), b = new URLSearchParams(location.hash.split('?')[1] || ''); return [...a].every(([k, v]) => b.get(k) === v) };
    if (rewrote && X.el?.isConnected && window.flLabSub?.current?.() === 'explorer' && keeps()) return;
    if (rewrote) try { history.replaceState(history.state, '', location.pathname + location.search + H0) } catch (e) { window.flLog?.('labboard', e) }
    if (window.flLabSub?.current?.() !== 'explorer' || rewrote) window.flPages.show('lab', 'explorer' + (m[1] || ''), { fromHash: true, keepScroll: true }) }, 0);
})();
