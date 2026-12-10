/* Floodlight · the Prop Board (#/lab/explorer): every open verified line in one dense table, registered as a Lab page
   (labpage.js window.flLabSub). The numbers are boardcore.js (window.flBoardCore) over the verified feed (markets.js),
   so the board, the Lab home and the research panel always agree. This file draws, filters and remembers.
   - A sticky bar: sport, prop type, game, minimum L10 hit rate, minimum games, over or under, confidence, a player search,
     four presets and saved views. Everything is in the address, so a view can be shared or bookmarked.
   - The table: sortable on every column, virtualised (only the rows on screen are drawn), j/k or arrows to move, Enter to
     open the player page, "/" to search. Every number has a tooltip with what it means and its sample.
   - The inspector: the selected row's last 10 games against the line and its "Why this lean" facts. Beside the table on
     wide screens; a sheet on phones, opened by tapping a row.
   Spec: docs/lab-spec.md, section 4. */
(() => {
  const B = window.flBoardCore, H = () => window.flLabHub, UI = () => window.flLabUI; if (!B) return;
  const $ = id => document.getElementById(id);
  const { esc } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const track = (ev, o) => { try { window.flTrack?.(ev, o) } catch (e) { /* usage statistics must never break the page */ } };
  const SPORT = { nba: 'NBA', wnba: 'WNBA', nfl: 'NFL', nhl: 'NHL', mlb: 'MLB', soccer: 'Soccer', cfb: 'College football' };
  const BOOK = { prizepicks: 'PrizePicks', sleeper: 'Sleeper', underdog: 'Underdog' };
  const book = b => BOOK[b] || b;
  const { fmt, pc } = B;
  const OVER = 8, CARD_H = 200, ROW_H = 52, phone = () => matchMedia('(max-width: 640px)').matches;
  const rh = () => phone() ? CARD_H : ROW_H;   // row height in px, fixed for the virtual list: a table row, or a card on phones (pages.css sets both)
  const wide = () => matchMedia('(min-width: 1100px)').matches;
  const reduce = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  const X = { el: null, api: null, f: { ...B.DEFAULTS }, all: null, rows: [], at: 0, err: '', loading: false, sel: 0, selId: null, range: [0, 0], views: store.get('fl.pbViews', []), saving: false, said: '', sheet: false, t0: 0 };

  /* ---------- columns: [key, heading, tooltip, class] ---------- */
  /* the default set is the seven a pick is read from (live review, msg-21: the table was wide and crowded); the rest are
     in the Columns picker, kept in this browser and in each saved view. Each cell carries its column's class. */
  const COLS = [
    ['player', 'Player', 'The player, tonight’s game and its start time.', 'pb-c-pl'],
    ['prop', 'Prop', 'The stat and the side we lean to. Every hit rate on the row counts that side.', 'pb-c-pr'],
    ['line', 'Line', 'The line posted for this prop. An arrow shows how far it has moved since it opened.', 'n pb-c-li'],
    ['edge', 'Hit rate vs market', 'Not the Edge: our last-10 hit rate on this side, pulled toward the stat’s usual rate so 10 of 10 is not read as certain, minus the market’s chance from a two-sided price, in points. Green is above the market, red below; n is the games behind the rate. Blank where no provider prices both sides.', 'n pb-c-ed'],
    ['l10', 'Hit rate L10', 'Hit rate on the lean side over the last 10 games.', 'n pb-c-l10'],
    ['l10g', 'Last 10', 'The last 10 games against the line, oldest to newest. Green finished on the lean side.', 'pb-c-sp', true],
    ['lean', 'Model v market', 'Our side and our chance for it, the market’s chance where a provider posts a two-sided price, and the difference in points. Confidence (High, Medium or Low) says how many games stand behind our number.', 'pb-c-ln'],
    ['l5', 'L5', 'Hit rate on the lean side over the last 5 games. Pushes (exactly on the line) are left out.', 'n pb-c-l5'],
    ['l20', 'L20', 'Hit rate on the lean side over the last 20 games.', 'n pb-c-l20'],
    ['season', 'Season', 'Hit rate on the lean side this season.', 'n pb-c-se'],
    ['h2h', 'H2H', 'Hit rate on the lean side in games against tonight’s opponent. Under 5 games only the count is shown.', 'n pb-c-h2'],
    ['avg', 'Avg', 'Average over the last 10 games, and how far it sits from the line.', 'n pb-c-av'],
    ['streak', 'Streak', 'Games in a row, newest first, that finished on the lean side.', 'n pb-c-st'],
    ['rank', 'Opp rank', 'How much tonight’s opponent allows in this stat compared with each player’s own average, from the logs of every player on the board. 1 allows the most. Not split by position.', 'n pb-c-rk'],
    ['best', 'Best line', 'The friendliest line any provider posts for the lean side, and who posts it.', 'n pb-c-be'],
  ];
  const DEF_COLS = ['player', 'prop', 'line', 'edge', 'l10', 'l10g', 'lean'];
  const SORT_OF = { l10g: null };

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
    const ms = window.flMarkets.open(); if (!ms.length || (X.f.sport !== 'all' && !ms.some(m => m.sport === X.f.sport))) return false;
    setAll(ms); syncBar(); apply(true); return true;
  }
  document.addEventListener('fl:markets', ev => { if (ev.detail?.reason === 'load' || !window.flMarkets?.open || !X.el?.isConnected) return;
    if (!X.all || X.cachedAt) { partial(); return }
    setAll(window.flMarkets.open()); apply(true) });

  /* ---------- options for the selects, from what is open ---------- */
  /* what the table shows for a set of filters (apply uses it too); "Medium" confidence means Medium or better */
  const pass = (f, rows = X.all || []) => B.filter(rows, { ...f, conf: f.conf === 'Medium' ? 'all' : f.conf }).filter(r => f.conf !== 'Medium' || r.lean.conf === 'High' || r.lean.conf === 'Medium');
  /* every chip's number is the rows that chip would show with the other filters as they are, so a badge always matches
     the table after it is tapped (live review, msg-21). The chips themselves come from every open line, so none jumps
     away when a filter empties it: it says 0. */
  function opts() {
    const in_ = X.all || [], f = X.f, sp = f.sport, base = sp === 'all' ? in_ : in_.filter(r => r.sport === sp), tally = (xs, key) => { const m = new Map(); for (const r of xs) { const k = key(r); m.set(k, (m.get(k) || 0) + 1) } return m };
    const list = (xs, key, name, n) => { const m = new Map(); for (const r of xs) { const k = key(r); if (!m.has(k)) m.set(k, { n: n.get(k) || 0, name: name(r), all: 0 }); m.get(k).all++ } return [...m.entries()] };
    const fS = pass({ ...f, sport: 'all' }), fP = pass({ ...f, stat: 'all' }), fT = pass({ ...f, team: 'all' });
    return { sports: list(in_, r => r.sport, r => SPORT[r.sport] || r.sport, tally(fS, r => r.sport)).sort((a, b) => b[1].all - a[1].all), sportsAll: fS.length,
      stats: list(base, r => r.k, r => r.label, tally(fP, r => r.k)).sort((a, b) => b[1].all - a[1].all), statsAll: fP.length,
      games: list(base, r => r.game, r => `${r.gameLabel}${r.start ? ' · ' + H()?.when(r.start) : ''}`, new Map()).sort((a, b) => (base.find(r => r.game === a[0])?.start || 0) - (base.find(r => r.game === b[0])?.start || 0)),
      teams: list(base.filter(r => r.team), r => r.team, r => r.team, tally(fT, r => r.team)).sort((a, b) => a[0].localeCompare(b[0])), teamsAll: fT.length };
  }

  /* ---------- the page ---------- */
  function render(el, qs, api) {
    X.api = api; const f = B.decode(qs);
    if (X.el === el && el.isConnected && $('pbT')) { X.f = f; syncBar(); apply(); return }
    // no sport in the address: the shared Lab sport (switched after the lines load if it has none)
    X.sportFrom = new URLSearchParams(qs || '').has('sport') ? 'url' : 'lab';
    if (X.sportFrom === 'lab') { const P = UI()?.sport.pick(); if (P && P.asked) f.sport = P.asked }
    X.el = el; X.f = f; X.sel = 0; X.selId = null; X.drawer = false; document.documentElement.classList.remove('pb-drawer-on');
    el.innerHTML = `<div class="pb">
      ${UI() ? UI().head({ title: 'Prop Board', id: 'pbH', sub: 'Every open player line tonight, with the games behind each number.', extra: `<button type="button" class="bt ghost sm" data-pb="save" aria-expanded="false" aria-controls="pbSaveF">${ic('save', 16)}<span class="lab-ph-tx">Save view</span></button>${window.flBoards?.offer ? `<button type="button" class="bt ghost sm" data-pb="board">${ic('star', 16)}<span class="lab-ph-tx">Save to a board</span></button>` : ''}` }) : `<header class="pb-head"><div><h1 class="pg-title" id="pbH" tabindex="-1">Prop Board</h1></div></header>`}
      <p class="pb-sub" id="pbSub" role="status"></p>
      <div class="pb-legend"><span class="pb-legend-k">The bars:</span><ul class="kit-gl-key" aria-label="How to read the bars"><li><i class="o"></i>Hit</li><li><i class="u"></i>Miss</li><li><i class="z"></i>A game of 0</li><li><i class="l"></i>The prop line</li></ul><a href="#/lab/glossary?t=hr">How to read a chart</a></div>
      <form class="pb-savef" id="pbSaveF" hidden><label class="fl-f" for="pbSaveN">Name this view</label><div class="pb-savef-r"><input class="inp" id="pbSaveN" name="view-name" maxlength="32" autocomplete="off" placeholder="For example: NBA overs, 70%+…" required><button class="bt sm" type="submit">Save view</button><button class="bt ghost sm" type="button" data-pb="cancelsave">Cancel</button></div></form>
      <div class="pb-slate" id="pbSlate" role="status" hidden></div>
      <p class="pb-note" id="pbNote" role="status" hidden></p>
      <section class="pb-bar" id="pbBar" aria-label="Filters"></section>
      <div class="pb-main">
        <div class="pb-tw" id="pbTw">
          <table class="pb-t" id="pbT" role="grid" aria-label="Open player lines" aria-rowcount="1" tabindex="0">
            <thead><tr aria-rowindex="1">${COLS.map(([k, h, tip, cls, nosort]) => `<th scope="col" class="${cls}" data-col="${k}"${nosort ? '' : ' aria-sort="none"'}>${nosort ? `<span data-tip="${esc(tip)}" tabindex="0">${h}</span>` : `<button type="button" data-pbsort="${k}" data-tip="${esc(tip)}">${h}<span class="pb-ar" aria-hidden="true"></span></button>`}</th>`).join('')}</tr></thead>
            <tbody id="pbB"></tbody></table>
          <div class="pb-empty" id="pbE" hidden></div>
        </div>
        <aside class="pb-insp" id="pbI" aria-label="Selected line"></aside>
      </div>
      <div id="pbGone"></div>
      <p class="lb pb-foot">Hit rates describe past games, not the next one. Lines come from PrizePicks, Sleeper and Underdog through our verified feed. <span class="pb-keys">Keys: <kbd>j</kbd> <kbd>k</kbd> or <kbd>↑</kbd> <kbd>↓</kbd> move, <kbd>Enter</kbd> opens the detail, <kbd>/</kbd> searches, <kbd>Esc</kbd> closes.</span></p>
      <div class="pb-tip" id="pbTip" role="tooltip" hidden></div></div>`;
    $('pbTw').addEventListener('scroll', onScroll, { passive: true });
    pin();
    try { window.flLabActs?.keys?.add?.({ keys: ['j', 'k'], what: 'Move down and up the Prop Board', where: 'Prop Board' }); window.flLabActs?.keys?.add?.({ keys: ['↑', '↓'], what: 'Move up and down the Prop Board, also with the detail open', where: 'Prop Board' }); window.flLabActs?.keys?.add?.({ keys: ['Enter'], what: 'Open the detail for the selected line', where: 'Prop Board' }); window.flLabActs?.keys?.add?.({ keys: ['Esc'], what: 'Close the detail and go back to the list', where: 'Prop Board' }); window.flLabActs?.keys?.add?.({ keys: ['/'], what: 'Search players', where: 'Prop Board' }) } catch (e) { /* the shortcuts help is optional */ }
    syncBar(); apply();
    if (!X.all || Date.now() - X.at > 5 * 60e3) load(); else draw();
    track('board_open', { sport: X.f.sport });
  }

  /* ---------- the filter bar ---------- */
  const RATES = [[0, 'Any'], [60, '60%+'], [70, '70%+'], [80, '80%+'], [90, '90%+']];
  // the board's last-10 measure is not the Edge (Model, v1.149: flMarket.EDGE_LABEL is ours minus the market): it is this
  const HVM = window.flMarket?.HIT_VS_MARKET_LABEL || 'Hit rate vs market';
  const SORTS = [['edge', 'vs market'], ['mix', 'Best mix'], ['l10', 'Hit rate'], ['games', 'Sample']];
  // one row of pill chips per filter: [value, label, count?]; pressing one sets that filter (data-pbset)
  const chipRow = (label, key, list, cur) => `<div class="pb-cg${list.length > 6 ? ' is-wide' : ''}" role="group" aria-label="${esc(label)}"><span class="pb-cgl" aria-hidden="true">${esc(label)}</span>
    <div class="kit-chips is-scroll">${list.map(([v, l, n]) => `<button type="button" class="kit-chip" data-pbset="${key}" data-v="${esc(String(v))}" aria-pressed="${String(cur) === String(v)}">${esc(l)}${n != null ? `<span class="kit-chip-n">${n}</span>` : ''}</button>`).join('')}</div></div>`;
  const GAMES = [[0, 'Any'], [5, '5+'], [10, '10+'], [20, '20+']];
  const CONFS = [['all', 'Any'], ['High', 'High'], ['Medium', 'Medium or better'], ['Low', 'Low']];
  /* the bar: Sport and the search on top; Prop, Sort and one "Filters" button under them. Everything else (presets,
     team, side, L10, games played, confidence, saved views) lives in the Filters popover, whose badge counts what is
     set there, with a Reset (live review, msg-18: the row was too dense) */
  const POP = ['game', 'team', 'min', 'games', 'side', 'conf', 'streak', 'soft'];
  const popCount = () => POP.filter(k => String(X.f[k]) !== String(B.DEFAULTS[k])).length;
  function syncBar() {
    const bar = $('pbBar'); if (!bar) return;
    const o = opts(), f = X.f, preset = B.presetOf(f), nP = popCount();
    const sports = [['all', { n: o.sportsAll, name: 'All sports' }], ...o.sports];
    const keepOpen = bar.querySelector('.pb-more')?.open, keepCols = bar.querySelector('.pb-colsd')?.open;
    const props = [['all', 'Every prop', X.all ? o.statsAll : null], ...o.stats.map(([k, x]) => [k, x.name, x.n])];
    bar.innerHTML = `<div class="pb-row">
        <div class="kit-chips is-scroll pb-chips" role="group" aria-label="Sport">${sports.map(([k, x]) => `<button type="button" class="kit-chip" data-pbsport="${esc(k)}" aria-pressed="${f.sport === k}">${esc(x.name)}${X.all ? `<span class="kit-chip-n">${x.n}</span>` : ''}</button>`).join('')}</div>
        <form class="pb-qf" role="search" onsubmit="return false"><label class="pb-q">${ic('search', 18)}<span class="sr-only">Find a player or team</span><input class="inp" id="pbQ" type="search" enterkeyhint="search" placeholder="Find a player or team…" autocomplete="off" spellcheck="false" value="${esc(f.q)}" aria-keyshortcuts="/"><kbd aria-hidden="true">/</kbd></label></form></div>
      <div class="pb-row2">
        ${chipRow('Prop', 'stat', props, f.stat)}
        ${chipRow('Sort', 'sort', SORTS, SORTS.some(x => x[0] === f.sort) ? f.sort : '')}
        <div class="pb-fa">
          <details class="pb-more"${keepOpen ? ' open' : ''}><summary class="bt ghost sm" aria-label="Filters${nP ? `, ${nP} set` : ''}">${ic('filter', 16)}Filters${nP ? ` <span class="kit-chip-n pb-fn">${nP}</span>` : ''}</summary>
            <div class="pb-pop" role="group" aria-label="More filters">
              <div class="pb-cg is-wide" role="group" aria-label="Quick sets"><span class="pb-cgl" aria-hidden="true">Quick sets</span><div class="kit-chips is-scroll pb-presets">${B.PRESETS.map(([k, name, what]) => `<button type="button" class="kit-chip" data-pbpreset="${k}" aria-pressed="${preset === k}" data-tip="${esc(what)}">${esc(name)}</button>`).join('')}</div></div>
              ${o.teams.length > 1 ? chipRow('Team', 'team', [['all', 'Every team', o.teamsAll], ...o.teams.map(([k, x]) => [k, x.name, x.n])], f.team) : ''}
              ${chipRow('Side', 'side', [['all', 'Both'], ['over', 'Over'], ['under', 'Under']], f.side)}
              ${chipRow('L10 hit rate', 'min', RATES, f.min)}
              ${chipRow('Games played', 'games', GAMES, f.games)}
              ${chipRow('Confidence', 'conf', CONFS, f.conf)}
              <div class="pb-pop-f"><button type="button" class="bt ghost sm" data-pb="reset"${nP ? '' : ' disabled'}>Reset${nP ? ` ${nP} ${nP === 1 ? 'filter' : 'filters'}` : ''}</button><button type="button" class="bt sm" data-pb="done">Show ${X.rows.length} ${X.rows.length === 1 ? 'line' : 'lines'}</button></div>
            </div></details>
          ${colsHtml()}</div></div>
      ${viewsRow()}
      <div class="pb-res"><p class="pb-count" id="pbCount" aria-hidden="true">${esc(X.countText || '')}</p></div>`;
    if (keepCols) bar.querySelector('.pb-colsd').open = true;
  }
  /* Saved views, one tap away (Erez, queue 9, item 4): a chip row in the bar, under the filters. A view keeps the sport,
     prop, sort, every filter and the columns; the chip for the view on screen is pressed; x deletes one; "Save this
     view" at the end opens the name form (the header's Save view does the same). Kept in this browser (fl.pbViews). */
  function viewsRow() {
    if (!X.views.length) return '';
    const now = B.encode(X.f), same = X.views.some(v => v.qs === now);
    return `<div class="pb-views" role="group" aria-label="Your saved views"><span class="pb-cgl" aria-hidden="true">${ic('save', 14)}Your views</span>
      <div class="kit-chips is-scroll pb-presets">${X.views.map(v => `<span class="pb-view"><button type="button" class="kit-chip" data-pbview="${esc(v.id)}" aria-pressed="${v.qs === now}" data-tip="${esc(viewWhat(v))}">${esc(v.name)}</button><button type="button" class="pb-vx" data-pbunview="${esc(v.id)}" aria-label="Delete the saved view ${esc(v.name)}">${ic('x', 14)}</button></span>`).join('')}
      ${same ? '' : `<button type="button" class="kit-chip pb-vadd" data-pb="save" aria-controls="pbSaveF">${ic('plus', 14)}Save this view</button>`}</div></div>`;
  }
  // what a view holds, in words, for its chip's tip: "NBA · Points · sorted by hit rate · 2 filters · 9 columns"
  function viewWhat(v) {
    const f = B.decode(v.qs), n = POP.filter(k => String(f[k]) !== String(B.DEFAULTS[k])).length, srt = (SORTS.find(x => x[0] === f.sort) || [])[1];
    return [f.sport === 'all' ? 'All sports' : String(f.sport).toUpperCase(), f.stat === 'all' ? 'Every prop' : (X.all ? (opts().stats.find(x => x[0] === f.stat)?.[1]?.name || f.stat) : f.stat),
      srt ? `sorted by ${srt.toLowerCase()}` : '', n ? `${n} ${n === 1 ? 'filter' : 'filters'}` : '', f.q ? `“${f.q}”` : '', Array.isArray(v.cols) ? `${v.cols.length} columns` : ''].filter(Boolean).join(' · ');
  }
  // one-tap filters: [filter key, label, what it does, value]. Pressed again, the filter goes back to its default.
  const QUICK = [['side', 'Overs only', 'Only lines where we lean over', 'over'], ['min', 'L10 70%+', 'Lines that hit 70% or more of the last 10 games', 70], ['games', '10+ games', 'Only players with 10 or more games behind the numbers', 10]];

  /* the column chooser: Player and Prop always show; the rest can be added or hidden, kept in this browser (fl.pbCols2,
     the columns shown) and saved with a view. Phones show their own card and leave this alone. */
  const FIXED = new Set(['player', 'prop']);
  const shownCols = () => { const v = store.get('fl.pbCols2', null), ok = Array.isArray(v) ? v.filter(k => COLS.some(c => c[0] === k)) : null; return [...new Set([...FIXED, ...(ok && ok.length ? ok : DEF_COLS)])] };
  const hiddenCols = () => { const on = new Set(shownCols()); return COLS.map(c => c[0]).filter(k => !on.has(k)) };
  const setCols = list => { store.set('fl.pbCols2', COLS.map(c => c[0]).filter(k => FIXED.has(k) || list.includes(k))); colStyle(); syncCols() };
  const isDefCols = () => { const on = shownCols(); return on.length === DEF_COLS.length && DEF_COLS.every(k => on.includes(k)) };
  function colStyle() {
    let st = $('pbColSt'); if (!st) { if (!X.el) return; st = document.createElement('style'); st.id = 'pbColSt'; X.el.appendChild(st) }
    const h = hiddenCols();
    st.textContent = h.length ? `@media (min-width:641px){${h.map(k => { const i = COLS.findIndex(c => c[0] === k) + 1; return `#pbT tr > :nth-child(${i}){display:none}` }).join('')}}` : '';
  }
  function colsHtml() {
    const on = new Set(shownCols());
    return `<details class="pb-colsd"><summary class="bt ghost sm" aria-label="Columns, ${on.size} of ${COLS.length} shown">${ic('grid', 16)}Columns <span class="kit-chip-n">${on.size}</span></summary>
      <fieldset class="pb-colsp"><legend>Show these columns</legend>${COLS.map(([k, label]) => `<label class="pb-colc"><input type="checkbox" data-pbcol="${k}"${on.has(k) ? ' checked' : ''}${FIXED.has(k) ? ' disabled' : ''}> ${esc(label)}</label>`).join('')}
      <span class="pb-colsf"><button type="button" class="lk" data-pb="defcols"${isDefCols() ? ' hidden' : ''}>Back to the default ${DEF_COLS.length}</button><button type="button" class="lk" data-pb="allcols"${on.size === COLS.length ? ' hidden' : ''}>Show all ${COLS.length}</button></span></fieldset></details>`;
  }
  // the picker's badge, checkboxes and links follow the columns without redrawing the open picker
  function syncCols() {
    const d = X.el?.querySelector('.pb-colsd'); if (!d) return; const on = new Set(shownCols());
    for (const i of d.querySelectorAll('[data-pbcol]')) i.checked = on.has(i.dataset.pbcol);
    const n = d.querySelector('summary .kit-chip-n'); if (n) n.textContent = on.size; d.querySelector('summary')?.setAttribute('aria-label', `Columns, ${on.size} of ${COLS.length} shown`);
    d.querySelector('[data-pb="defcols"]')?.toggleAttribute('hidden', isDefCols()); d.querySelector('[data-pb="allcols"]')?.toggleAttribute('hidden', on.size === COLS.length);
  }
  function activeCount() { const d = B.DEFAULTS; return ['stat', 'game', 'team', 'min', 'games', 'side', 'conf', 'streak', 'soft'].filter(k => String(X.f[k]) !== String(d[k])).length }

  /* ---------- filter, sort, draw ---------- */
  function apply(quiet) {
    if (!X.el?.isConnected) return;
    const f = X.f;   // confidence "Medium" means Medium or better
    const base = X.all ? pass(f) : [];
    X.rows = B.sort(base, f.sort === 'mix' && f.q ? 'l10' : f.sort, f.dir);   // a search shows every line of the player it finds
    const i = X.selId ? X.rows.findIndex(r => r.id === X.selId) : -1; X.sel = i >= 0 ? i : Math.min(X.sel, Math.max(0, X.rows.length - 1)); X.selId = X.rows[X.sel]?.id || null;
    X.api?.address(B.encode(f));
    if (!quiet) { const tw = $('pbTw'); if (tw && i < 0) tw.scrollTop = 0 }
    X.range = [-1, -1]; draw();
  }
  function head() {
    for (const th of document.querySelectorAll('#pbT th[data-col]')) { const k = th.dataset.col; if (!th.hasAttribute('aria-sort')) continue;
      th.setAttribute('aria-sort', X.f.sort === k ? (X.f.dir === 'asc' ? 'ascending' : 'descending') : 'none') }
  }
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
      tb.innerHTML = waiting ? Array.from({ length: 8 }, () => `<tr class="pb-sk" aria-hidden="true">${COLS.map(() => `<td><span class="skl"></span></td>`).join('')}</tr>`).join('') : '';
      E.hidden = waiting; T.classList.toggle('is-wait', !!waiting);
      if (!waiting) E.innerHTML = window.flKit.state(X.err ? { kind: 'error', title: 'The lines did not load', body: `${X.err} Nothing on your account changed.`, action: { label: 'Try again', attrs: 'data-pb="retry"' } }
        : { kind: 'slow', title: 'Tonight’s lines are taking longer than usual', body: 'The providers may be busy. Try again, or come back in a minute.', action: { label: 'Try again', attrs: 'data-pb="retry"' } });
      $('pbI').innerHTML = ''; return;
    }
    T.classList.remove('is-wait');
    colStyle();   // the chosen columns, also on an empty table's header
    const n = X.rows.length, at = X.at ? new Date(X.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    const ago = X.cachedAt ? Math.max(1, Math.round((Date.now() - X.cachedAt) / 60000)) : 0;
    /* one count, said the same way everywhere (boardcore isLine): the lines open in the sport shown, which is what the
       sport chip and the Lab home say too; "n of that" only when a filter or the search narrows it */
    const pool = X.f.sport === 'all' ? total : X.all.filter(r => r.sport === X.f.sport).length, spW = X.f.sport === 'all' ? '' : `${SPORT[X.f.sport] || X.f.sport.toUpperCase()} `;
    const narrowed = n !== pool, lw = k => k === 1 ? 'line' : 'lines';
    const said = narrowed ? `${n} of ${pool} ${spW}${lw(pool)} for your filters` : `${pool} ${X.past ? '' : 'open '}${spW}${lw(pool)}`;
    if (X.cachedAt) sub.textContent = `${said} · updated ${ago < 60 ? `${ago} min` : `${Math.round(ago / 60)} h`} ago${X.loading ? ', refreshing' : X.err ? '. The refresh did not answer, so these are the kept lines' : ''}`;
    else sub.textContent = X.past ? `No lines open · ${said} from the last slate${at ? ` · checked ${at}` : ''}` : `${said}${at ? ` · checked ${at}` : ''}`;
    T.setAttribute('aria-rowcount', String(n + 1));
    const cnt = $('pbCount'), SN = { mix: X.f.q ? 'hit rate' : `best mix, up to ${B.PER} lines a player`, l10: 'hit rate', edge: 'hit rate vs market', games: 'sample' };   // the result count by the table (pbSub says it to screen readers)
    X.countText = `${narrowed ? `${n} of ${pool}` : n} ${spW}${lw(pool)}${SN[X.f.sort] ? ` · sorted by ${SN[X.f.sort]}` : ''}`;
    if (cnt) cnt.textContent = X.countText;
    const dn = $('pbBar')?.querySelector('[data-pb="done"]'); if (dn) dn.textContent = `Show ${n} ${n === 1 ? 'line' : 'lines'}`;
    const slate = $('pbSlate'); if (slate) { slate.hidden = !X.past; if (X.past) slate.innerHTML = slateNote() }
    notes();
    if (!n) {
      tb.innerHTML = ''; E.hidden = false;
      if (!total) { E.innerHTML = aheadHtml(); $('pbI').innerHTML = ''; return }
      const why = !total ? null : emptyWhy(), d = B.DEFAULTS, onlyQ = X.f.q && Object.keys(d).every(k => ['q', 'sport', 'sort', 'dir'].includes(k) || String(X.f[k]) === String(d[k]));
      const pool = X.f.sport === 'all' ? total : X.all.filter(r => r.sport === X.f.sport).length;
      if (!pool && X.f.sport !== 'all' && !X.f.q) { E.innerHTML = sportEmpty(); $('pbI').innerHTML = ''; return }
      // only the name emptied it: say so with the count, offer both ways back, and a way to hear when that player's line posts
      if (onlyQ && pool) { E.innerHTML = `<div class="lb-ahead">${window.flKit.state({ kind: 'empty', icon: 'search', title: `0 lines for “${X.f.q}” in ${X.f.sport === 'all' ? 'All sports' : SPORT[X.f.sport] || X.f.sport}`, body: `${pool} open ${pool === 1 ? 'line is' : 'lines are'} hidden by the name.`, actions: [{ label: 'Clear the name', attrs: 'data-pb="clearq"' }, { label: `Show all ${pool} open ${pool === 1 ? 'line' : 'lines'}`, attrs: 'data-pb="clear"' }] })}${tellFor({ sport: X.f.sport, player: X.f.q.trim() })}</div>`; $('pbI').innerHTML = ''; return }
      E.innerHTML = window.flKit.state(!total ? { kind: 'empty', title: X.denied ? 'The Lab is switched off for your account' : 'No lines are open right now', body: X.denied ? 'Ask your admin to switch it on.' : 'Providers post most player lines on the morning of the game. This board fills as they do.' }
        : { kind: 'empty', title: 'No line matches these filters', body: why, actions: [{ label: 'Clear filters', attrs: 'data-pb="clear"' }] });
      $('pbI').innerHTML = ''; return;
    }
    E.hidden = true; colStyle(); paint(true); inspect();
  }
  // which filter emptied the board: the one whose removal brings the most lines back
  function emptyWhy() {
    const d = B.DEFAULTS, names = { stat: 'the prop type', game: 'the game', min: 'the L10 hit rate', games: 'games played', side: 'over or under', conf: 'confidence', streak: 'the streak', soft: 'soft matchups', q: `the search “${X.f.q}”`, sport: 'the sport' };
    let best = null;
    for (const k of Object.keys(names)) { if (String(X.f[k]) === String(d[k])) continue; const n = B.filter(X.all, { ...X.f, [k]: d[k] }).length; if (!best || n > best.n) best = { k, n } }
    return best && best.n ? `Removing ${names[best.k]} would show ${best.n} ${best.n === 1 ? 'line' : 'lines'}.` : 'Try a wider set of filters.';
  }

  /* ---------- a source that missed its check, and lines taken off the board ---------- */
  const list = xs => xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0] || '';
  function notes() {
    const sp = X.f.sport, inSp = s => sp === 'all' || s === sp, miss = new Map();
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
    const bad = failedSources(), A = window.flAlerts, o = { sport: X.f.sport, player: '' };
    const tell = tellFor(o);
    const games = (window.flHub?.games?.() || []).filter(g => g.state === 'pre' && g.date && +g.date > Date.now()).sort((a, b) => +a.date - +b.date).slice(0, 12);
    const ttl = Math.max(0, ...Object.values(X.by || {}).map(v => +v?.ttl || 0));
    const head = window.flKit.state(bad.length ? { kind: 'error', title: `${bad.join(' and ')} didn’t answer`, body: `So we can’t tell whether lines are posted.${lastGood() ? ` The last good reading was at ${clockOf(lastGood())}.` : ''} The reason is on Trust and data.`, action: { label: 'Try again', attrs: 'data-pb="retry"' } }
      : { kind: 'empty', title: X.denied ? 'The Lab is switched off for your account' : 'No lines posted yet', body: X.denied ? 'Ask your admin to switch it on.' : ['Check back closer to game time.', postedBy() || 'Providers post most player lines on the morning of the game.', ttl ? `We check every ${Math.round(ttl / 60)} minutes.` : ''].filter(Boolean).join(' ') });
    return `<div class="lb-ahead">${head}${!X.denied && !bad.length ? tell : ''}${games.length ? `<h2 class="pb-wh">Games ahead</h2><ul class="lb-games">${games.map(g => `<li><span>${esc(g.a?.name || '')} v ${esc(g.b?.name || '')}</span><small>${esc(String(g.lg || g.sport || '').toUpperCase())} · ${esc(H()?.when(+g.date) || clockOf(g.date))}</small></li>`).join('')}</ul>` : ''}</div>`;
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
  function paint(force) {
    const tw = $('pbTw'), tb = $('pbB'); if (!tw || !tb) return;
    const n = X.rows.length, view = Math.max(tw.clientHeight, 400), top = Math.min(tw.scrollTop, Math.max(0, n * rh() - view));   // a shorter list (another sport) never draws past its own end
    const a = Math.max(0, Math.floor(top / rh()) - OVER), b = Math.min(n, Math.ceil((top + view) / rh()) + OVER);
    if (!force && a === X.range[0] && b === X.range[1]) return; X.range = [a, b];
    const pad = (h, cls) => h > 0 ? `<tr class="pb-pad ${cls}" aria-hidden="true" style="height:${h}px"><td colspan="${COLS.length}"></td></tr>` : '';
    tb.innerHTML = pad(a * rh(), 'a') + X.rows.slice(a, b).map((r, i) => rowHtml(r, a + i)).join('') + pad((n - b) * rh(), 'b');
    // the full name and game on hover only where the cell actually cuts them short
    for (const nm of tb.querySelectorAll('.pb-nm[data-full]')) { const cut = [...nm.children].some(c => c.scrollWidth > c.clientWidth + 1); if (cut) nm.title = nm.dataset.full; else nm.removeAttribute('title') }
    const T = $('pbT'); if (X.rows[X.sel]) T.setAttribute('aria-activedescendant', 'pbr-' + X.sel); else T.removeAttribute('aria-activedescendant');
  }
  let raf = 0; function onScroll() { hideTip(); if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint() }) }

  /* ---------- one row ---------- */
  const side = r => r.yes ? (r.side === 'under' ? 'No' : 'Yes') : r.side === 'under' ? 'Under' : 'Over';
  const tone = w => !w || !w.shown ? 'is-none' : w.rate >= .7 ? 'is-hit2' : w.rate >= .55 ? 'is-hit' : w.rate > .45 ? 'is-even' : w.rate > .3 ? 'is-miss' : 'is-miss2';
  function hr(w, label, r) {
    if (!w || !w.n) return `<span class="sr-only">${esc(label)}: no games</span>`;   // nothing to show: the cell stays empty (live review, msg-18)
    const tip = `${label}: ${side(r).toLowerCase()} ${fmt(r.line)} in ${w.hit} of ${w.dec} games${w.push ? `, ${w.push} exactly on the line (left out)` : ''}.${w.shown ? '' : ' Under 5 games, so no percentage is shown.'}`;
    return `<span class="pb-hr ${tone(w)}" data-tip="${esc(tip)}"><b>${w.shown ? pc(w.rate) : `${w.hit}/${w.dec}`}</b>${w.shown ? `<small>${w.hit}/${w.dec}</small>` : '<small>few</small>'}</span>`;
  }
  const ordinal = B.ord;
  // Design's one bar chart (kit.js flKit.spark, drawn by flKit.bars; under 5 games it says so itself); boardcore's only if kit.js is missing
  /* the row's last 10: Design's compact chart (flKit.compact), bars by result with no number on each bar, and the gold
     line with its value pill (live review, msg-21). Rows are 52px; the drawer keeps the full chart with every value. */
  const spark = (r, o = {}) => window.flKit?.compact ? flKit.compact({ games: r.p.games || [], line: r.line, side: r.side, stat: r.label, n: 10, pill: true, w: o.w || (phone() ? 330 : 196), h: o.h || 40 })
    : window.flKit?.bars ? flKit.bars({ games: r.p.games || [], line: r.line, side: r.side, stat: r.label, n: 10, size: 'card', w: o.w || 168, h: o.h || 40, pill: true }) : B.spark(r.last10, r.line, r.side, o);
  function rowHtml(r, i) {
    const on = i === X.sel, lean = r.lean, rk = r.rank, z = B.third(rk), mv = r.move;
    const dGood = r.diff == null ? null : r.side === 'under' ? r.diff < 0 : r.diff > 0;
    const mvTag = mv ? ` <span class="pb-mv ${mv.easier > 0 ? 'up' : 'dn'}" data-tip="${esc(`The line opened at ${fmt(mv.from)} and is now ${fmt(mv.to)}: ${mv.easier > 0 ? 'easier' : 'harder'} for the ${side(r).toLowerCase()}.`)}">${mv.d > 0 ? '▲' : '▼'}${fmt(Math.abs(mv.d))}</span>` : '';
    const hrTd = (k, cls, l, label) => `<td class="n ${cls}" data-l="${l}">${hr(r.w[k], label, r)}</td>`;
    /* one cell per column, drawn in COLS order. Wide screens: Prop is the stat and the side, Line its number. Phones keep
       the card: side and line together, the edge under them, then the chart and the five hit rates. */
    const C = {
      player: () => `<td class="pb-c-pl"><span class="pb-pl">${H()?.face(r.photo, r.name, 'av-sm', r) || ''}<span class="pb-nm" data-full="${esc(`${r.name}, ${r.gameLabel}${r.start ? ' · ' + (H()?.when(r.start) || '') : ''}`)}">${playerAddr(r) ? `<a class="pb-nml" href="${esc(playerAddr(r))}" tabindex="-1" data-pbnm><b>${esc(r.name)}</b></a>` : `<b>${esc(r.name)}</b>`}<small>${esc(r.gameLabel)}${r.start ? ` · ${esc(H()?.when(r.start) || '')}` : ''}</small></span>${window.flLabActs?.plus ? `<span class="pb-plus">${window.flLabActs.plus(r.p || { sport: r.sport, name: r.name, team: r.team, opp: r.opp, k: r.k, label: r.label, line: r.line, side: r.side, start: r.start }, { size: 'sm' }) || ''}</span>` : ''}</span></td>`,
      prop: () => phone() ? `<td class="pb-c-pr"><span class="pb-pr"><b>${esc(side(r))} ${r.yes ? '' : fmt(r.line)}</b><small>${esc(r.label)}${mvTag}</small></span>${edgeCell(r, ' is-m')}</td>`
        : `<td class="pb-c-pr"><span class="pb-pr"><b>${esc(r.label)}</b><small>${esc(side(r))}</small></span></td>`,
      line: () => `<td class="n pb-c-li">${r.yes ? `<span class="sr-only">No line: a yes or no prop</span>` : `<span class="pb-li"><b>${fmt(r.line)}</b>${mvTag ? `<small>${mvTag.trim()}</small>` : ''}</span>`}</td>`,
      edge: () => `<td class="n pb-c-ed">${edgeCell(r)}</td>`,
      l10: () => hrTd('l10', 'pb-c-l10', 'L10', 'Last 10'),
      l10g: () => `<td class="pb-c-sp" data-tip="${esc(r.last10.length ? `Last ${r.last10.length}, oldest first: ${r.last10.join(', ')}. Line ${fmt(r.line)}.` : 'No games on record')}">${spark(r)}</td>`,
      lean: () => `<td class="pb-c-ln"><span class="pb-ln" data-tip="${esc(lean.chance != null ? `Our chance for the ${side(r).toLowerCase()}: ${pc(lean.chance)}${lean.market != null ? `. The market’s, from a two-sided price with the margin taken out: ${pc(lean.market)}, so ${lean.edge >= 0 ? '+' : '−'}${Math.abs(lean.edge)} points` : '. No provider posts a two-sided price, so there is no market chance to compare'}. Confidence ${lean.conf || 'not rated'}: ${r.n} games behind it.` : 'No chance from the meter for this line.')}"><b>${esc(side(r))} ${lean.chance != null ? pc(lean.chance) : ''}${lean.conf ? ` <span class="pb-cf c-${lean.conf.toLowerCase()}">${esc(lean.conf)}</span>` : ''}</b><small class="pb-mk">${lean.market != null ? `Mkt <b>${pc(lean.market)}</b> <span class="${lean.edge > 0 ? 'pos' : lean.edge < 0 ? 'neg' : ''}">${lean.edge > 0 ? '+' : lean.edge < 0 ? '−' : ''}${Math.abs(lean.edge)}</span>` : 'No market price'}</small></span></td>`,
      l5: () => hrTd('l5', 'pb-c-l5', 'L5', 'Last 5'),
      l20: () => hrTd('l20', 'pb-c-l20', 'L20', 'Last 20'),
      season: () => hrTd('season', 'pb-c-se', 'Season', 'This season'),
      h2h: () => hrTd('h2h', 'pb-c-h2', 'H2H', `Against ${r.opp || 'this opponent'}`),
      avg: () => `<td class="n pb-c-av"><span class="pb-avg" data-tip="${esc(r.avg10 == null ? 'No games on record' : `Average ${fmt(r.avg10)} over the last ${Math.min(10, r.n)} games, ${fmt(Math.abs(r.diff))} ${r.diff >= 0 ? 'above' : 'below'} the ${fmt(r.line)} line.`)}"><b>${fmt(r.avg10)}</b>${r.diff != null ? `<small class="${dGood ? 'pos' : r.diff === 0 ? '' : 'neg'}">${B.signed(r.diff)}</small>` : ''}</span></td>`,
      streak: () => `<td class="n pb-c-st">${r.streak >= 2 ? `<span class="pb-stk${r.streak >= 5 ? ' is-long' : ''}" data-tip="${esc(`${side(r)} ${fmt(r.line)} in each of the last ${r.streak} games.`)}"><b>${r.streak}</b><small>in a row</small></span>` : ''}</td>`,
      rank: () => `<td class="n pb-c-rk">${rk ? `<span class="pb-rk z-${z}" data-tip="${esc(rk.src === 'dvp' ? `Defense against the position: rank ${rk.r} of ${rk.of}${rk.games ? `, ${rk.games} games` : ''}. 1 allows the most.` : `${r.opp} ranks ${ordinal(rk.r)} of ${rk.of} for ${String(r.label).toLowerCase()} allowed, from ${rk.games} games by players on tonight’s board, each against that player’s own average. 1 allows the most. Not split by position.`)}"><b>${ordinal(rk.r)}</b><small>of ${rk.of}</small></span>` : ''}</td>`,
      best: () => `<td class="n pb-c-be">${r.best ? `<span class="pb-best${r.best.better ? ' is-better' : ''}" data-tip="${esc(`${fmt(r.best.line)} at ${r.best.books.map(book).join(', ')}${r.best.n > 1 ? `; ${r.best.n} providers post this player and stat` : ''}.${r.best.better ? ` Friendlier than the ${fmt(r.line)} shown.` : ''}`)}"><b>${fmt(r.best.line)}</b><small>${esc(r.best.books.length > 1 ? `${r.best.books.length} providers` : book(r.best.books[0] || ''))}</small></span>` : ''}${r.stale ? `<small class="pb-stale" data-tip="${esc(`The provider didn’t answer on its last check. This is its last good line${r.at ? `, read at ${clockOf(r.at)}` : ''}, and it may have moved.`)}">${r.at ? `Read ${esc(clockOf(r.at))}` : 'Last good read'}</small>` : ''}</td>`,
    };
    return `<tr id="pbr-${i}" class="pb-r${on ? ' is-sel' : ''}${r.past ? ' is-past' : ''}" aria-rowindex="${i + 2}" aria-selected="${on}" data-pbi="${i}">${COLS.map(c => C[c[0]]()).join('')}</tr>`;
  }

  /* ---------- the inspector ---------- */
  function shareUrl(r) { const q = B.encode({ ...B.DEFAULTS, sport: r.sport, stat: r.k, q: r.name }); return `${location.origin}${location.pathname}#/lab/explorer${q ? '?' + q : ''}` }
  // the hit-rate summary in words: each window with its count, the average against the line. A window under 5 games is left out.
  function sumLine(r) {
    const verb = r.yes ? 'Hit' : r.side === 'under' ? 'Stayed under' : 'Cleared the line', parts = [];
    for (const [k, l] of [['l10', 'of the last 10'], ['l20', 'of the last 20'], ['season', 'this season']]) { const w = r.w[k]; if (w && w.dec >= B.MIN_N) parts.push(`${w.hit} ${k === 'season' ? `of ${w.dec} ${l}` : l.replace(/\d+$/, w.dec)}`) }
    if (!parts.length) return '';
    const avg = r.avg10 != null && r.diff != null ? ` Averages ${fmt(r.avg10)} over the last 10, ${fmt(Math.abs(r.diff))} ${r.diff >= 0 ? 'above' : 'below'} the line.` : '';
    return `<p class="pb-isum">${esc(`${verb} in ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]}.${avg}`)}</p>`;
  }
  /* three small cards under the chart, each from numbers already on the row, each with its n (review, 4:10 AM):
     the matchup (tonight's opponent against this stat), home and away, and the last 5 against the season */
  // Edge (Model, propprior.py): the shrunk last-10 rate minus the market's chance, in points, with its n
  const edgeOf = r => { const a = r.adj10, e = r.edgeM; if (e == null || !a || a.rate == null) return null; return { e, rate: a.rate, mkt: Math.max(0, Math.min(1, a.rate - e / 100)), n: a.n ?? null, hit: a.hit ?? null } };
  const sgn = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmt(Math.abs(Math.round(x * 10) / 10))}`;
  function edgeCell(r, cls = '') {
    const E = edgeOf(r);
    if (!E) return `<span class="pb-ed is-none${cls}" data-tip="No provider prices both sides of this line, so there is no market chance to set the hit rate against.">—</span>`;
    const tip = `Our last-10 rate for the ${side(r).toLowerCase()}, ${pc(E.rate)}${E.hit != null && E.n ? ` (${E.hit} of ${E.n}, pulled toward the stat’s usual rate)` : ''}, minus the market’s ${pc(E.mkt)} from a two-sided price: ${sgn(E.e)} points.${E.n ? ` n = ${E.n} games.` : ''}`;
    return `<span class="pb-ed ${E.e > 0 ? 'pos' : E.e < 0 ? 'neg' : ''}${cls}" data-tip="${esc(tip)}"><b>${sgn(E.e)}</b>${E.n ? `<small>n = ${E.n}</small>` : ''}</span>`;
  }
  /* the projection beside the chart: our chance and the market's, the edge between them, and the last-10 average against
     the line. Only what the row has; a figure with nothing behind it is left out */
  function proj(r) {
    const E = edgeOf(r), L = r.lean, items = [];
    if (L.chance != null) items.push(['Our chance', pc(L.chance), L.conf ? `${L.conf} confidence` : `${r.n} games`]);
    if (L.market != null) items.push(['Market', pc(L.market), 'two-sided price']);
    if (E) items.push([HVM, `<b class="${E.e > 0 ? 'pos' : E.e < 0 ? 'neg' : ''}">${sgn(E.e)}</b>`, E.n ? `n = ${E.n}` : 'points']);
    if (r.avg10 != null && r.n) items.push(['L10 average', fmt(r.avg10), `line ${fmt(r.line)} · n = ${Math.min(10, r.n)}`]);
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
    if (a5 != null) cards.push(`<li class="pb-mini"><span class="pb-mk">Last 5 against the season</span>${`<span class="pb-m2"><span><i>Last 5</i><b>${fmt(a5)}</b><small>avg · n = ${n5}</small></span><span><i>Season</i><b>${aS == null ? '—' : fmt(aS)}</b><small>avg · n = ${nS}</small></span></span><small>${aS == null ? '' : a5 > aS ? `${fmt(Math.round((a5 - aS) * 10) / 10)} above the season average` : a5 < aS ? `${fmt(Math.round((aS - a5) * 10) / 10)} below the season average` : 'Level with the season average'} · line ${esc(fmt(r.line))}</small>`}</li>`);
    return cards.length ? `<ul class="pb-minis" aria-label="Matchup, home and away, and recent form">${cards.join('')}</ul>` : '';
  }
  function inspect() {
    const box = $('pbI'); if (!box) return;
    const r = X.rows[X.sel]; if (!r) { box.innerHTML = ''; return }
    const chips = B.why(r), A = window.flLabActs || window.flLabActions;
    // every game on record, so the chart offers L5, L10, L20 and Season; it opens on the last 10
    const games = r.p.games || [];
    const chart = window.flKit?.chart && games.length ? flKit.chart({ games, line: r.line, side: r.side, stat: r.label, n: 10, w: X.drawer ? 460 : 300, ...(X.drawer ? { h: innerHeight < 880 ? 136 : 176 } : {}), zeros: 'label' }) : spark(r, { w: 300, h: 72 });
    // the player's own page, first thing under the name (live review, msg-21): a real link where the page has an address
    const full = playerAddr(r) ? `<a class="pb-full" href="${esc(playerAddr(r))}" data-pbrow="open">Open full player page${ic('arrow', 14)}<span class="sr-only">: ${esc(r.name)}</span></a>`
      : `<button type="button" class="pb-full" data-pb="open">Open full player page${ic('arrow', 14)}<span class="sr-only">: ${esc(r.name)}</span></button>`;
    const html = `<div class="pb-ih">${H()?.face(r.photo, r.name, 'av-md', r) || ''}<div class="pb-nm"><h2 id="pbIT">${esc(r.name)}</h2><small>${esc(r.gameLabel)}${r.start ? ` · ${esc(H()?.when(r.start) || '')}` : ''}</small>${full}</div>
        ${X.sheet || X.drawer ? `<button type="button" class="ib" data-pb="${X.sheet ? 'closesheet' : 'closedrawer'}" aria-label="Close the detail">${ic('x', 18)}</button>` : ''}</div>
      <p class="pb-ip"><b>${esc(H()?.propText(r) || '')}</b>${r.lean.chance != null && !X.drawer && !X.sheet ? `<span>Our lean ${esc(side(r))} ${pc(r.lean.chance)}${r.lean.conf ? ` · ${esc(r.lean.conf)} confidence` : ''}</span>` : ''}</p>
      <div class="pb-ic">${chart}</div>
      ${(P => P ? `<h3 class="pb-sh">Projection</h3>${P}` : '')(proj(r))}
      ${ranks(r)}
      ${r.w && ['l5', 'l10', 'l20', 'season', 'h2h'].some(k => r.w[k]?.n) ? `<h3 class="pb-sh">Hit rates${r.yes ? '' : `, ${esc(side(r).toLowerCase())} ${esc(fmt(r.line))}`}</h3>` : ''}
      <div class="pb-istrip" role="group" aria-label="Hit rates for the ${esc(side(r).toLowerCase())}">${[['l5', 'L5', 'Last 5'], ['l10', 'L10', 'Last 10'], ['l20', 'L20', 'Last 20'], ['season', 'Season', 'This season'], ['h2h', r.opp ? `vs ${r.opp}` : 'H2H', `Against ${r.opp || 'this opponent'}`]].filter(([k]) => r.w[k]?.n).map(([k, s, l]) => `<span class="pb-is"><small>${esc(s)}</small>${hr(r.w[k], l, r)}</span>`).join('')}</div>
      ${sumLine(r)}
      ${(M => M ? `<h3 class="pb-sh">Matchup and splits</h3>${M}` : '')(minis(r))}
      <h3 class="pb-sh pb-wh">Why this lean</h3>
      ${chips.length ? `<ul class="pb-why">${chips.map(c => `<li class="t-${c.tone}" data-tip="${esc(c.tip)}">${esc(c.t)}</li>`).join('')}</ul>` : '<p class="lb">Too few games on record to say more.</p>'}
      <div class="pb-ia">${window.flPropX?.open && !r.past ? `<button type="button" class="bt ghost sm" data-pb="panel">${ic('bars', 16)}Research panel<span class="sr-only"> for ${esc(r.name)}</span></button>` : ''}
        ${A?.html ? A.html(r.p) : `<button type="button" class="bt ghost sm" data-pb="link">${ic('share', 16)}Copy link</button>`}</div>`;
    /* a refresh that changes nothing leaves the detail as it is: its chart keeps the window chosen, and a button that
       opened something (the research panel) is still there to take the focus back when that closes */
    if (box.firstElementChild && X.ih === html) return;
    const oldA = box.querySelector(':scope > .pb-ia'), was = oldA?.outerHTML, f = document.activeElement, fk = f && box.contains(f) ? (f.id ? `#${f.id}` : f.dataset?.pb ? `[data-pb="${f.dataset.pb}"]` : null) : null;
    X.ih = html; box.innerHTML = html;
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
  const playerAddr = r => { const t = PAGE_OF[r.sport], id = r.p?.espnId; return t && id && window.flRoutes?.playerHref ? window.flRoutes.playerHref(t[0], id, t[1], r.name) : '' };
  function openRow(i) {
    const r = X.rows[i]; if (!r) return; track('board_row', { sport: r.sport, stat: r.k });
    closeSheet(true); closeDrawer(true);
    const href = playerAddr(r); if (href) { location.hash = href; return }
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
    // the filter bar stays in view and uncovered (live review, msg-21): low on the screen, the page lifts it to the top first
    const bar = $('pbBar'), topH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 0;
    if (bar) { const bt = bar.getBoundingClientRect().top; if (bt > innerHeight * .3) scrollBy({ top: bt - topH - 4, behavior: window.flKit?.reduced?.() ? 'auto' : 'smooth' }) }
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
  }
  let dRaf = 0; const onPage = () => { if (X.drawer && !dRaf) dRaf = requestAnimationFrame(() => { dRaf = 0; placeDrawer() }) };
  addEventListener('scroll', onPage, { passive: true }); addEventListener('resize', onPage);
  function closeDrawer(silent) {
    if (!X.drawer) return; X.drawer = false; const I = $('pbI'); I?.classList.remove('is-drawer'); I?.removeAttribute('role'); I?.removeAttribute('aria-labelledby'); I?.removeAttribute('aria-keyshortcuts'); document.documentElement.classList.remove('pb-drawer-on');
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
  const focusKey = () => { const a = document.activeElement; if (!a || !$('pbBar')?.contains(a)) return null; for (const k of ['pbset', 'pbsport', 'pbpreset', 'pbview', 'pb']) if (a.dataset?.[k] != null) return `[data-${k === 'pb' ? 'pb' : k}="${CSS.escape(a.dataset[k])}"]${a.dataset.v != null ? `[data-v="${CSS.escape(a.dataset.v)}"]` : ''}`; return a.matches('.pb-more > summary') ? '.pb-more > summary' : null };
  const setF = (o, quiet) => { const fk = focusKey(); X.f = { ...X.f, ...o }; apply(quiet); syncBar(); if (fk) { const n = $('pbBar')?.querySelector(fk); (n && !n.disabled ? n : $('pbBar')?.querySelector('.pb-more[open] [data-pb="done"]'))?.focus({ preventScroll: true }) } };
  const closePop = focus => { const d = X.el?.querySelector('.pb-more[open]'); if (!d) return false; d.open = false; if (focus) d.querySelector('summary')?.focus(); return true };
  document.addEventListener('pointerdown', ev => { if (!here()) return; const d = X.el.querySelector('.pb-more[open]'); if (d && !d.contains(ev.target)) d.open = false }, true);
  document.addEventListener('click', ev => {
    if (!here() || !X.el.contains(ev.target)) return;
    const t = ev.target;
    const s = t.closest('[data-pbsort]'); if (s) { const k = s.dataset.pbsort; setF(X.f.sort === k ? { dir: X.f.dir === 'asc' ? 'desc' : 'asc' } : { sort: k, dir: ['player', 'prop', 'line', 'rank', 'start'].includes(k) ? 'asc' : 'desc' }); return $('pbT')?.querySelector(`[data-pbsort="${k}"]`)?.focus() }
    const sp = t.closest('[data-pbsport]'); if (sp) { X.sportFrom = 'url'; UI()?.note(X.el, ''); UI()?.sport.set(sp.dataset.pbsport); return setF({ sport: sp.dataset.pbsport, stat: 'all', game: 'all' }) }
    const cs = t.closest('[data-pbset]'); if (cs) { const k = cs.dataset.pbset, raw = cs.dataset.v, v = typeof B.DEFAULTS[k] === 'number' ? +raw : raw;
      track('board_filter', { key: k }); if (k === 'sort') return setF({ sort: v, dir: 'desc' });
      const on = String(X.f[k]) === String(v) && String(v) !== String(B.DEFAULTS[k]); return setF({ [k]: on ? B.DEFAULTS[k] : v }) }
    const qk = t.closest('[data-pbquick]'); if (qk) { const [k, , , v] = QUICK.find(x => x[0] === qk.dataset.pbquick); return setF({ [k]: String(X.f[k]) === String(v) ? B.DEFAULTS[k] : v }) }
    if (t.closest('[data-pb="allcols"]')) { setCols(COLS.map(c => c[0])); X.el.querySelector('.pb-colsd summary')?.focus(); track('board_cols', { shown: COLS.length }); return }
    if (t.closest('[data-pb="defcols"]')) { setCols(DEF_COLS); X.el.querySelector('.pb-colsd summary')?.focus(); track('board_cols', { shown: DEF_COLS.length }); return }
    const pr = t.closest('[data-pbpreset]'); if (pr) { const p = B.PRESETS.find(x => x[0] === pr.dataset.pbpreset); const on = B.presetOf(X.f) === p[0];
      const reset = { side: 'all', min: 0, games: 0, streak: 0, soft: false, sort: B.DEFAULTS.sort, dir: 'desc' }; track('board_preset', { preset: p[0] }); return setF(on ? reset : { ...reset, ...p[3] }) }
    const sd = t.closest('[data-pbside]'); if (sd) return setF({ side: sd.dataset.pbside });
    const vw = t.closest('[data-pbview]'); if (vw) { const v = X.views.find(x => x.id === vw.dataset.pbview); if (v) { X.f = B.decode(v.qs); if (Array.isArray(v.cols) && v.cols.length) setCols(v.cols); syncBar(); apply(); say(`Opened the view ${v.name}${v.cols ? ', with its columns' : ''}.`) } return }
    const ux = t.closest('[data-pbunview]'); if (ux) { const v = X.views.find(x => x.id === ux.dataset.pbunview); X.views = X.views.filter(x => x.id !== ux.dataset.pbunview); store.set('fl.pbViews', X.views); syncBar(); say(v ? `Deleted the saved view ${v.name}.` : ''); return $('pbQ')?.focus() }
    const nm = t.closest('[data-pbnm]'); if (nm && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button)) return;   // the name is a real link: Cmd, Ctrl or Shift opens the player's page in a new tab
    if (nm) ev.preventDefault();   // a plain click on the name does what a click on the row does
    const tr = t.closest('tr[data-pbi]'); if (tr && (nm || !t.closest('a,button,select,input'))) { const i = +tr.dataset.pbi; return wide() ? openDrawer(i) : openSheet(i) }
    const g = t.closest('[data-pbgone]'); if (g) { try { const o = JSON.parse(g.dataset.pbgone); X.api?.open({ sport: o.sport, player: o.name, name: o.name, kind: 'player', stat: o.stat }) } catch (e) { window.flLog?.('labboard', e) } return }
    if (t.closest('[data-pbrow="open"]')) { track('board_row', { sport: X.rows[X.sel]?.sport, stat: X.rows[X.sel]?.k }); closeSheet(true); closeDrawer(true); return }
    const a = t.closest('[data-pb]')?.dataset.pb; if (!a) return;
    if (a === 'retry') { window.flSkel?.restart('lab:board'); window.flSkel?.restart('lab:board:again'); X.t0 = Date.now(); X.err = ''; draw(); return load(true) }
    if (a === 'clear') return setF({ ...B.DEFAULTS, sport: X.f.sport, sort: X.f.sort, dir: X.f.dir });
    if (a === 'reset') { track('board_filter', { key: 'reset' }); return setF(Object.fromEntries(POP.map(k => [k, B.DEFAULTS[k]]))) }
    if (a === 'done') return closePop(true);
    if (a === 'open') return openRow(X.sel);
    if (a === 'panel') { const r = X.rows[X.sel]; if (r) { closeSheet(true); window.flPropX?.open(r.p, t.closest('[data-pb]')) } return }
    if (a === 'clearq') { const q = $('pbQ'); if (q) q.value = ''; return setF({ ...X.f, q: '' }) }
    if (a === 'tell' || a === 'untell') { const o = { sport: X.f.sport, player: t.closest('[data-pb]').dataset.pbwho || '' }; window.flAlerts?.[a === 'tell' ? 'watchPosts' : 'unwatchPosts']?.(o); draw(); return X.el.querySelector(`[data-pb="${a === 'tell' ? 'untell' : 'tell'}"]`)?.focus() }
    if (a === 'closesheet') return closeSheet();
    if (a === 'closedrawer') return closeDrawer();
    if (a === 'copy' || a === 'link') { const url = a === 'link' && X.rows[X.sel] ? shareUrl(X.rows[X.sel]) : location.href;
      (navigator.clipboard?.writeText ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => say(a === 'link' ? 'Link to this line copied.' : 'Link to this view copied. It opens the board with these filters.'), () => say(`Copy this link: ${url}`)); track('board_share'); return }
    if (a === 'board') { const q = B.encode(X.f), sp = X.f.sport === 'all' ? 'All sports' : SPORT[X.f.sport] || X.f.sport, n = activeCount();
      return window.flBoards?.offer?.({ kind: 'props', key: `board:${q}`, label: `Prop Board · ${sp}`, sub: [B.presetOf(X.f) ? (B.PRESETS.find(x => x[0] === B.presetOf(X.f)) || [])[1] : '', n ? `${n} ${n === 1 ? 'filter' : 'filters'}` : 'No filters'].filter(Boolean).join(' · '),
        open: { lab: { tool: 'props', sport: X.f.sport === 'all' ? '' : X.f.sport, board: q } } }, t.closest('button')) }
    if (a === 'save') { const f = $('pbSaveF'), open = f.hidden; f.hidden = !open; t.closest('[data-pb]').setAttribute('aria-expanded', String(open)); if (open) $('pbSaveN').focus(); return }
    if (a === 'cancelsave') { $('pbSaveF').hidden = true; X.el.querySelector('[data-pb="save"]')?.setAttribute('aria-expanded', 'false'); return X.el.querySelector('[data-pb="save"]')?.focus() }
  });
  document.addEventListener('submit', ev => {
    if (!here() || ev.target.id !== 'pbSaveF') return; ev.preventDefault();
    const name = $('pbSaveN').value.trim().slice(0, 32); if (!name) return;
    const qs = B.encode(X.f), id = 'v' + Date.now().toString(36);
    X.views = [{ id, name, qs, cols: shownCols(), at: Date.now() }, ...X.views.filter(v => v.name.toLowerCase() !== name.toLowerCase())].slice(0, 12); store.set('fl.pbViews', X.views);
    $('pbSaveF').hidden = true; $('pbSaveN').value = ''; X.el.querySelector('[data-pb="save"]')?.setAttribute('aria-expanded', 'false');
    syncBar(); say(`Saved the view ${name}, with its filters and columns. It is in Your views, under the filters.`); track('board_view_save');
  });
  document.addEventListener('change', ev => {
    if (!here()) return;
    const col = ev.target.dataset?.pbcol; if (col) { const on = new Set(shownCols()); if (ev.target.checked) on.add(col); else on.delete(col); setCols([...on]); track('board_cols', { shown: on.size }); return }
    const k = ev.target.dataset?.pbf; if (!k) return;
    const map = { fstat: 'stat', fgame: 'game', fmin: 'min', fgames: 'games', fconf: 'conf' }, key = map[k]; if (!key) return;
    const v = ev.target.value; setF({ [key]: ['min', 'games'].includes(key) ? +v : v }); $(ev.target.id)?.focus();
  });
  let qT = 0;
  document.addEventListener('input', ev => { if (!here() || ev.target.id !== 'pbQ') return; X.f.q = ev.target.value.slice(0, 60); clearTimeout(qT); qT = setTimeout(() => apply(), 60) });
  document.addEventListener('keydown', ev => {
    if (!here() || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const t = ev.target, typing = t.matches?.('input,select,textarea,[contenteditable="true"]');
    if (ev.key === 'Escape' && t.closest?.('.pb-more[open]')) { ev.preventDefault(); return closePop(true) }
    if (ev.key === 'Escape') { if (X.sheet) { ev.preventDefault(); return closeSheet() } if (X.drawer) { ev.preventDefault(); return closeDrawer() } if (t.closest?.('.pb-insp')) { ev.preventDefault(); return $('pbT')?.focus({ preventScroll: true }) } if (tipFor) return hideTip(); if (t.id === 'pbQ' && t.value) { ev.preventDefault(); t.value = ''; X.f.q = ''; return apply() } return }
    if (typing) { if (t.id === 'pbQ' && ev.key === 'ArrowDown' && X.rows.length) { ev.preventDefault(); $('pbT').focus(); select(X.sel, { force: true, scroll: true }) } else if (t.id === 'pbQ' && ev.key === 'Enter') { ev.preventDefault(); clearTimeout(qT); X.f.q = t.value.slice(0, 60); apply(true); const who = new Set(X.rows.map(r => `${r.sport}:${r.name}`)); if (t.value.trim() && who.size === 1) { const r = X.rows[0]; return X.api?.open({ sport: r.sport, player: r.name, name: r.name, kind: 'player', stat: r.k, line: r.line, side: r.side }) } if (X.rows.length) { $('pbT').focus(); select(0, { force: true, scroll: true }) } } return }   // Enter: one player opens; several, the list takes the keys
    if (ev.key === '/') { ev.preventDefault(); return $('pbQ')?.focus() }
    // the drawer open: up and down move to the line above or below and the drawer follows (queue 9, item 3); the chart
    // inside it keeps its own arrows (it reads one game at a time), and so do the controls that use them
    if (X.drawer && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && t.closest?.('#pbI') && !t.closest('svg,[role="radio"],[role="tab"],[role="slider"],select')) { ev.preventDefault(); return select(X.sel + (ev.key === 'ArrowDown' ? 1 : -1), { scroll: true }) }
    if (t.closest?.('.pb-bar,.pb-insp,.pb-savef') && !['j', 'k'].includes(ev.key)) return;   // arrows and Enter keep their own job in the bar and the panel
    const inTable = t === $('pbT') || t.closest?.('#pbT tbody');
    if (ev.key === 'j' || (inTable && ev.key === 'ArrowDown')) { ev.preventDefault(); if (t !== $('pbT') && inTable) $('pbT').focus(); return select(X.sel + 1, { scroll: true }) }
    if (ev.key === 'k' || (inTable && ev.key === 'ArrowUp')) { ev.preventDefault(); return select(X.sel - 1, { scroll: true }) }
    if (inTable && (ev.key === 'Home' || ev.key === 'End')) { ev.preventDefault(); return select(ev.key === 'Home' ? 0 : X.rows.length - 1, { scroll: true }) }
    if (inTable && (ev.key === 'PageDown' || ev.key === 'PageUp')) { ev.preventDefault(); const step = Math.max(1, Math.floor(($('pbTw').clientHeight - 48) / rh())); return select(X.sel + (ev.key === 'PageDown' ? step : -step), { scroll: true }) }
    if (ev.key === 'Enter' && (inTable || t === document.body)) { ev.preventDefault(); if (!wide()) return openSheet(X.sel); openDrawer(X.sel); const h = $('pbIT'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }) } return }
  });
  // hover moves the selection on wide screens (the inspector follows), without scrolling
  let hT = 0;
  document.addEventListener('mouseover', ev => {
    if (!here()) return; const t = ev.target.closest?.('[data-tip]'); if (t && t !== tipFor && X.el.contains(t)) showTip(t); else if (!t && tipFor) hideTip();
    
  });
  document.addEventListener('focusin', ev => { if (!here()) return; const t = ev.target.closest?.('[data-tip]'); if (t && X.el.contains(t)) showTip(t); else hideTip() });
  addEventListener('resize', () => { if (here()) { hideTip(); paint(true); if (wide() && X.sheet) { closeSheet(true); openDrawer(X.sel) } else if (!wide() && X.drawer) closeDrawer(true) } });
  function say(text) { const s = $('pbSub'); if (!s) return; X.said = text; s.textContent = text; clearTimeout(X.sayT); X.sayT = setTimeout(() => { if ($('pbSub')) draw() }, 3500) }

  window.flLabSub?.add('explorer', { title: 'Prop Board', render, onLeave() { hideTip(); closeSheet(true) },
    tile: { name: 'Prop Board', line: 'Every line tonight with its hit rates, sortable', icon: 'bars' },
    count: ctx => ({ n: ctx.rows.length, label: ctx.rows.length === 1 ? 'prop tonight' : 'props tonight' }) });
  window.flBoard = { state: X, load, select, rows: () => X.rows };
})();
