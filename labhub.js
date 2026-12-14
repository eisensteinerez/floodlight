/* Floodlight · the Lab home's hub (window.flLabHub): the sport pills, the six entry tiles with their live counts, and
   "Tonight's hottest" as cards. labpage.js owns the page and calls draw() and hottest(); this file only draws.
   Counts come from the verified open markets (markets.js) and the numbers from boardcore.js, so the hub can never
   disagree with the Prop Board. A tile whose page another Lab thread has registered (window.flLabSub) links to it and
   may give its own count; until then it links to today's closest tool. See docs/lab-spec.md. */
(() => {
  const B = window.flBoardCore; if (!B) return;
  const { esc } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const SPORT = { nba: 'NBA', wnba: 'WNBA', nfl: 'NFL', nhl: 'NHL', mlb: 'MLB', soccer: 'Soccer', cfb: 'College football' };
  const ICON = { nba: 'basketball', wnba: 'basketball', nfl: 'football', cfb: 'football', nhl: 'hockey', mlb: 'baseball', soccer: 'soccer' };
  const ORDER = ['nba', 'nfl', 'nhl', 'mlb', 'wnba', 'soccer', 'cfb'];
  const initials = n => esc(String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
  // the kit's face (docs/components.md) when it is there; the same circle and monogram otherwise
  const face = (src, name, cls, r) => window.flKit?.face ? window.flKit.face({ src, name, size: cls === 'av-sm' ? 36 : 48, color: r ? window.flHub?.teamColor?.(r.sport, r.team) : '' }) : `<span class="avx ${cls || ''}">${src ? `<img src="${esc(src)}" alt="" width="48" height="48" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<span aria-hidden="true">${initials(name)}</span></span>`;
  const when = t => { if (!t) return ''; const d = new Date(t), day = Math.floor((d - new Date().setHours(0, 0, 0, 0)) / 864e5);
    const hm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return day <= 0 ? hm : day === 1 ? `Tomorrow ${hm}` : d.toLocaleDateString([], { weekday: 'short' }) + ' ' + hm };
  const sideWord = r => r.yes ? (r.side === 'under' ? 'No' : 'Yes') : r.side === 'under' ? 'Under' : 'Over';
  const propText = r => r.yes ? `${r.label}: ${sideWord(r)}` : `${sideWord(r)} ${B.fmt(r.line)} ${String(r.label).toLowerCase()}`;

  /* every way into the Lab: [key, icon, name, what it is for, count(ctx), fallback address until the page exists].
     A page another Lab thread registers (window.flLabSub) may give its own line and count; the icons stay these, so no
     two tiles look alike. */
  const TILES = [
    ['explorer', 'bars', 'Prop Board', 'Every line tonight with its hit rates, sortable', c => ({ n: c.rows.length, label: c.rows.length === 1 ? 'line open' : 'lines open' }), '#/lab/explorer'],
    ['trends', 'trend', 'Trend Finder', 'Players who keep clearing the same line', c => { const n = c.rows.filter(r => r.w.l10 && r.w.l10.dec >= 8 && r.w.l10.rate >= .7).length; return { n, label: n === 1 ? 'line at 70%+ of last 10' : 'lines at 70%+ of last 10' } }, '#/lab/trends'],
    ['streaks', 'bolt', 'Streaks', 'Runs on the lean side, longest first', c => { const n = c.rows.filter(r => r.streak >= 5).length; return { n, label: n === 1 ? 'run of 5 or more' : 'runs of 5 or more' } }, '#/lab/explorer?preset=streaks'],
    ['matchups', 'versus', 'Matchups', 'Which opponents give up the most on a stat', c => { const n = new Set(c.rows.filter(r => r.opp).map(r => `${r.sport}|${r.opp}`)).size; return { n, label: n === 1 ? 'opponent tonight' : 'opponents tonight' } }, '#/lab/matchup'],
    ['splits', 'grid', 'Splits', 'Home, away, rest and opponent for one player', c => { const n = new Set(c.rows.map(r => `${r.sport}|${r.name}`)).size; return { n, label: n === 1 ? 'player with a line' : 'players with a line' } }, '#/lab'],
    ['compare', 'compare', 'Compare', 'Players side by side on one stat', c => { const n = new Set(c.rows.map(r => `${r.sport}|${r.name}`)).size; return { n, label: n === 1 ? 'player with a line' : 'players with a line' } }, '#/lab/compare'],
    ['watchlist', 'star', 'Watchlist', 'The players and lines you follow, and what changed', () => { const n = (window.flLabActs?.watch?.list?.() || []).length; return { n, label: n === 1 ? 'player or line watched' : 'players and lines watched' } }, '#/lab/watchlist'],
    ['slip', 'ticket', 'Slip Builder', 'Props together, with how often they hit together', () => null, '#/parlays'],
    ['glossary', 'book', 'Glossary', 'What every number in the Lab means', () => ({ n: TERMS.length, label: 'terms' }), '#/lab/glossary'],
  ];
  const sub = k => { try { return window.flLabSub?.get?.(k) || null } catch (e) { return null } };

  let cache = { src: null, rows: [] };
  const rowsOf = markets => { if (cache.src !== markets) cache = { src: markets, rows: B.rows(markets || []) }; return cache.rows };
  const countRows = rows => B.tally(rows).by;
  // the shared Lab sport (flLabUI below): the stored choice, or the sport with the most lines, switching with a note
  const sportOf = rows => pick({ counts: countRows(rows) });
  const sportNow = rows => sportOf(rows).sport;

  /* the last-known open lines, kept in this browser after every read (trimmed), so the Lab home paints its numbers at
     once and refreshes when the feed answers; and, with nothing open, the last slate (dated) */
  const KEEP = ['id', 'mid', 'type', 'sport', 'name', 'espnId', 'team', 'opp', 'oppName', 'k', 'label', 'line', 'side', 'yes', 'ours', 'conf', 'market', 'edge', 'offers', 'books', 'photo', 'lineFrom', 'openLine', 'gameKey', 'stale', 'verifiedAt', 'adj', 'edgeMkt'];
  function keep(ms) {
    if (!ms?.length) return;
    const markets = ms.slice(0, 300).map(p => { const o = {}; for (const k of KEEP) if (p[k] != null) o[k] = p[k]; o.start = p.start ? +new Date(p.start) : null; o.games = (p.games || []).slice(0, 30).map(g => ({ v: g.v, home: g.home, opp: g.opp, oppAbbr: g.oppAbbr, date: g.date })); return o });
    store.set('fl.pbSlate', { at: Date.now(), markets });
  }
  // the kept lines whose games have not started, read in the last 12 hours: shown, marked with their time, until the feed answers
  function cached() {
    const sl = store.get('fl.pbSlate', null), now = Date.now(); if (!sl?.markets?.length || now - sl.at > 12 * 36e5) return null;
    const markets = sl.markets.filter(p => p.start && p.start > now); return markets.length ? { markets, at: sl.at } : null;
  }
  // when the numbers were read: "Updated 4 min ago" (flKit.updated counts on by itself), with "refreshing" while a kept copy shows
  const upd = (at, cached) => !at ? '' : window.flKit?.updated ? flKit.updated(at, { cached }) : `<span class="kit-upd" role="status">${esc(new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</span>`;

  /* ---------- the Lab home (premium v3, Dec 13: Erez's brief, part 11) ----------
     Built around what people come to do, not a directory of tools. From the top: the search box (labpage.js draws it;
     this file gives it the site's one search engine, search.js flSearch.bind), the primary actions (find a player, find
     a team, the Prop Board, Compare), Continue research (recent.js, with its settings, and a plain note when the game it
     was about has ended), Tonight (the real top edges, longest streaks and best last-10 records, as aligned rows) and the
     other tools as a short list, one sentence each. Explanations sit behind small "?" toggletips (labacts.js), never
     as paragraphs. Every count and figure comes from the verified open markets (boardcore.js), so the home can never
     disagree with the Prop Board. markets: the open verified markets, or null while they load. */
  const TIP = (k, label) => window.flLabActs?.tip ? flLabActs.tip(k, label) : esc(label ?? '');
  const qTip = k => window.flLabActs?.tip ? flLabActs.tip(k, '') : '';
  const boardQ = o => { const s = B.encode({ ...B.DEFAULTS, ...o }); return '#/lab/explorer' + (s ? '?' + s : '') };
  const tab = (k, fall) => sub(k) ? `#/lab/${k}` : fall;
  const open1 = r => esc(JSON.stringify({ sport: r.sport, player: r.name, stat: r.k, line: r.line, side: r.side }));
  const tag = r => SPORT[r.sport] || String(r.sport || '').toUpperCase();
  function adopt() {   // the Lab's search box runs on the header's engine: one search, one set of results, everywhere
    const inp = document.getElementById('labAsk'), list = document.getElementById('labHits');
    if (!inp || !list || inp._gs || !window.flSearch?.bind) return inp?._gs || null;
    inp.setAttribute('placeholder', 'Search a player, team, game or stat'); inp.setAttribute('aria-label', 'Search the Lab: a player, team, game or stat');
    list.setAttribute('aria-label', 'Search results');
    return window.flSearch.bind(inp, list, { pre: 'lbs' });
  }
  function draw(box, markets, o = {}) {
    if (!box) return;
    adopt();
    // the Lab page can draw before this file has loaded (plain files load one by one): its stand-in header gives way to the home's
    const fh = box.parentElement?.querySelector(':scope > header.pg-head'); if (fh && !box.closest('.lab-sub-on')) fh.outerHTML = head({ id: 'labPhT', title: 'Overview' });
    if (!markets) { const c = cached(); if (c) { markets = c.markets; o = { ...o, asOf: c.at } } }
    const all = markets ? rowsOf(markets) : null, P = all ? sportOf(all) : { sport: 'all', note: '' }, sp = P.sport, rows = all ? (sp === 'all' ? all : all.filter(r => r.sport === sp)) : null;
    const gl = document.getElementById('labGlance'); if (gl && gl.innerHTML) gl.innerHTML = '';   // the old hub's place stays empty: Tonight lives below the actions now
    const ctx = { markets: markets || [], rows: rows || [], sport: sp };
    const tonight = night(all, sp, P, { at: o.asOf || o.at || null, cached: !!o.asOf });
    const keepTab = box.querySelector('.lx-night')?.dataset.on;
    // premium v3 fix round: one tool directory (the Lab's tabs above) and one search box (this page's). The four
    // shortcut cards and "More research tools" repeated the tabs; the Prop Board count now sits on Tonight's header.
    // v4 (prototype overview): three insight cards from tonight's real lines, the research tools grid, Continue research,
    // then Tonight's full lists (with the sport pills and the Prop Board count) underneath
    const src = rows && rows.length ? rows : null;
    box.innerHTML = `${insights(src, !!all)}${tools()}${again()}${tonight.replace('<!--lx-board-->', boardLink(ctx, !!rows))}`;
    kicker(sp, rows);
    if (keepTab) setTab(box.querySelector('.lx-night'), keepTab);
    if (all) countUp(box);
    // a skeleton shows for 8 seconds at most: then Tonight says the lines are slow, with Try again
    clearTimeout(box._lhSlow); if (!all) box._lhSlow = setTimeout(() => { if (!box.isConnected) return; const n = box.querySelector('.lx-night.is-wait'); if (!n) return;
      n.outerHTML = `<section class="lx-sec lx-night is-slow" aria-labelledby="lxNightH"><div class="lx-h"><h2 id="lxNightH">Tonight</h2>${boardLink(ctx, false)}</div>${window.flKit?.state ? flKit.state({ kind: 'slow', title: 'Tonight’s lines are taking longer than usual', body: 'The search above works meanwhile.', action: { label: 'Try again', attrs: 'data-labretry' } }) : '<p role="status">Tonight’s lines are taking longer than usual. <button type="button" class="bt ghost sm" data-labretry>Try again</button></p>'}</section>`;
      box.querySelectorAll('.lx-n.is-wait').forEach(n => { n.className = 'lx-n'; n.textContent = '' }) }, 8000);
  }

  /* v4: the banner's kicker, "NBA / 14 players": the sport shown and how many players have a line open in it */
  function kicker(sp, rows) {
    const k = document.getElementById('labKick'); if (!k) return;
    const n = rows ? new Set(rows.map(r => `${r.sport}|${r.name}`)).size : null;
    k.innerHTML = `<span>${esc(sp === 'all' ? 'All sports' : SPORT[sp] || String(sp || '').toUpperCase())}</span>${n != null ? `<span aria-hidden="true">&nbsp; / &nbsp;</span><span>${n} ${n === 1 ? 'player' : 'players'}</span>` : ''}`;
  }
  /* v4: three insight cards (prototype overview): the night's biggest edge, longest run and best last 10, one player each.
     Each card: the pick row, the last 5 games played as a short bar plot against the line, and Last 5, Last 10, Avg 10. */
  const pct0 = w => w && w.dec ? B.pc(w.rate) : '–';
  const fmt1 = v => B.fmt(v), avg1 = v => window.flFmt ? window.flFmt.avg(v) : v == null || !isFinite(v) ? '–' : (+v).toFixed(1);
  function plot5(r) {
    const gs = (r.p?.games || []).filter(g => g && g.v != null && !isNaN(g.v)).slice(0, 5).reverse(); if (!gs.length) return '';
    const line = +r.line, over = r.side !== 'under', vals = gs.map(g => +g.v), hi = (Math.max(...vals, line || 0) * 1.25) || 1;
    const cls = v => v === line ? 'is-push' : (over ? v > line : v < line) ? 'is-hit' : 'is-miss';
    const say = `Last ${gs.length} games played, oldest first: ${vals.map(fmt1).join(', ')}. Line ${fmt1(line)}.`;
    return `<div class="lx-plot" role="img" aria-label="${esc(say)}">${gs.map(g => `<span class="lx-pb ${cls(+g.v)}" style="--h:${Math.max(2, 100 * g.v / hi).toFixed(1)}%"><b>${esc(fmt1(+g.v))}</b><small>${esc(String(g.oppAbbr || g.opp || '').slice(0, 4).toUpperCase())}</small></span>`).join('')}<i class="lx-pl" style="bottom:${(100 * line / hi).toFixed(1)}%" aria-hidden="true"></i></div>`;
  }
  function insights(src, ready) {
    if (!ready) return `<section class="lx-ins is-wait" aria-label="Tonight’s standouts" aria-busy="true">${[0, 1, 2].map(() => `<div class="lx-ic"><span class="skl lx-sk-h"></span><span class="skl lx-sk-p"></span></div>`).join('')}</section>`;
    if (!src) return '';
    const used = new Set(), first = list => { const r = list.find(x => !used.has(`${x.sport}|${x.name}`) && (x.p?.games || []).some(g => g && g.v != null)); if (r) used.add(`${r.sport}|${r.name}`); return r };
    const picks = [
      ['Biggest edge', first(B.sort(src.filter(r => edgeOf(r) > 0), 'medge'))],
      ['Longest streak', first(src.filter(r => r.streak >= 3).sort((a, b) => b.streak - a.streak || (b.w.l10?.rate ?? 0) - (a.w.l10?.rate ?? 0)))],
      ['Best last 10', first(top5(src, false).concat(B.hottest(src, 30)))],
    ].filter(x => x[1]);
    if (!picks.length) return '';
    return `<section class="lx-ins" aria-label="Tonight’s standouts">${picks.map(([k, r]) => { const w10 = r.w.l10;
      return `<article class="lx-ic"><h2 class="lx-ic-k">${esc(k)}</h2>
        <button type="button" class="lx-ic-r" data-labopen="${open1(r)}" aria-label="${esc(`${r.name}, ${propText(r)}. Open the player’s research`)}">${face(r.photo, r.name, 'av-md', r)}<span class="lx-w"><b>${esc(r.name)}</b><small>${esc(r.team && r.opp ? `${r.team} ${r.p?.home === false ? '@' : 'vs'} ${r.opp}` : tag(r))} · ${esc(propText(r))}</small></span>${w10 && w10.dec ? `<span class="lx-ic-m${w10.rate >= .6 ? ' is-up' : ''}">${w10.hit}/${w10.dec}</span>` : ''}</button>
        ${plot5(r)}
        <dl class="lx-ic-f"><div><dt>Last 5</dt><dd>${pct0(r.w.l5)}</dd></div><div><dt>Last 10</dt><dd>${pct0(w10)}</dd></div><div><dt>Avg 10</dt><dd>${r.avg10 == null ? '–' : esc(avg1(r.avg10))}</dd></div></dl></article>` }).join('')}</section>`;
  }
  /* v4: the research tools grid (prototype overview): every Lab page in one place, one line each */
  const TOOLS4 = [['explorer', 'Prop Board', 'Filter and sort tonight’s lines'], ['trends', 'Trends', 'Last 5 against the last 20'], ['compare', 'Compare', 'Two players, one scale'], ['matchups', 'Matchups', 'Head to head against tonight’s opponent'],
    ['streaks', 'Streaks', 'Runs over or under the line'], ['splits', 'Splits', 'Home and away'], ['watchlist', 'Watchlist', 'The lines and players you watch'], ['slip', 'Slip builder', 'Review the lines you picked']];
  function tools() {
    return `<section class="lx-sec lx-tools" aria-labelledby="lxToolsH"><h2 id="lxToolsH" class="lx-th">Research tools</h2><ul class="lx-tgrid">${TOOLS4.map(([k, t, d]) => `<li><a class="lx-tool" href="#/lab/${k}" data-lhtile="${k}"><b>${esc(t)}</b><small>${esc(d)}</small></a></li>`).join('')}</ul></section>`;
  }

  /* the one way to the Prop Board from the overview, on Tonight's header: how many lines are open and in how many games
     (the same count as the board's own), counting until the lines arrive */
  function boardLink(c, ready) {
    const n = c.rows.length, gm = new Set(c.rows.map(r => r.game)).size;
    const cnt = ready ? `<span class="lx-n">${n ? `<b class="lh-glb num" data-lhn="${n}">${n}</b> ${n === 1 ? 'line' : 'lines'} open · ${gm} ${gm === 1 ? 'game' : 'games'}` : 'No lines open yet'}</span>`
      : `<span class="lx-n is-wait">${window.flKit?.skel ? flKit.skel('line', 1, '9em') : ''}<span class="sr-only">Counting</span></span>`;
    return `<a class="lx-act lx-bd" href="${esc(boardQ(c.sport !== 'all' ? { sport: c.sport } : {}))}" data-lhtile="explorer">${cnt}<span class="lx-bd-go">Prop Board${ic('right', 14)}</span></a>`;
  }

  /* Continue research (Feature D): the last players, teams and comparisons, with what they were set to. recent.js says
     whether the game a view was about has ended; that row says so in words and opens today's research instead. */
  function again() {
    const R = window.flRecent; if (!R?.list) return '';
    const xs = R.list().filter(x => ['player', 'team', 'compare', 'trend'].includes(x.kind)).slice(0, 4);
    if (!xs.length) return '';
    const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }) };
    return `<section class="lx-sec lx-again" aria-labelledby="lxAgainH"><div class="lx-h"><h2 id="lxAgainH">Continue research</h2><a class="lx-more" href="#/" data-lxrecent="clear" role="button">Clear</a></div>
      <ul class="lx-rows">${xs.map((x, i) => { const st = R.state ? R.state(x) : null, set = R.settings ? R.settings(x) : '';
        const right = st?.ended ? `<span class="lx-st is-ended">${esc(st.text)}</span><span class="lx-go">Open current research</span>` : st?.text ? `<span class="lx-st">${esc(st.text)}</span>` : `<span class="lx-st">${esc(ago(x.at))}</span>`;
        return `<li><button type="button" class="lx-row lx-again-r" data-lxagain="${i}" data-key="${esc(x.key)}">${x.kind === 'compare' && x.photo2 ? `<span class="lx-faces">${face(x.photo, x.label, 'av-sm')}${face(x.photo2, x.sub, 'av-sm')}</span>` : face(x.photo, x.label, 'av-sm')}
          <span class="lx-w"><b>${esc(x.label)}</b><small>${esc([set || x.sub].filter(Boolean).join(' · '))}</small></span><span class="lx-r">${right}</span></button></li>` }).join('')}</ul></section>`;
  }

  /* Tonight: three aligned lists from tonight's board. One row shape for all three: rank, face, name and prop, the last
     10 games against the line (flChart.mini), and one figure with its unit, right-aligned in tabular numbers. A phone
     shows one list at a time behind three tabs. With nothing open it shows the last slate this browser kept, dated. */
  const EDGE = window.flMarket?.EDGE_LABEL || 'Edge';
  const edgeOf = r => { const e = window.flMarket?.edge ? flMarket.edge(r.p) : r.lean?.edge; return typeof e === 'number' && isFinite(e) ? e : null };
  const mini = r => { const v = r.last10 || []; if (v.length < 3) return '<span class="lx-c lx-c0" aria-hidden="true"></span>';
    return `<span class="lx-c" aria-hidden="true">${window.flChart?.mini ? flChart.mini(v, { line: r.line, side: r.side, w: 96, h: 28, label: r.label }) : window.flKit?.compact ? flKit.compact({ games: r.p?.games || [], line: r.line, side: r.side, stat: r.label, n: 10, w: 96, h: 28, pill: false }) : ''}</span>` };
  const oneEach = list => { const seen = new Set(); return list.filter(r => { const k = `${r.sport}|${r.name}`; if (seen.has(k)) return false; seen.add(k); return true }) };
  const l10 = r => r.w.l10 && r.w.l10.dec ? `${r.w.l10.hit} of last ${r.w.l10.dec}` : '';
  function night(all, sp, P, m) {
    if (!all) { const rowS = '<li class="lx-sk"><span class="skl lx-sk-a"></span><span class="skl lx-sk-b"></span><span class="skl lx-sk-c"></span></li>';
      return `<section class="lx-sec lx-night is-wait" aria-labelledby="lxNightH"><div class="lx-h"><h2 id="lxNightH">Tonight</h2><span class="sr-only" role="status">Reading tonight’s lines</span><!--lx-board--></div><div class="lx-cols" aria-hidden="true">${[0, 1, 2].map(() => `<div class="lx-col"><span class="skl lx-sk-h"></span><ul class="lx-rows">${rowS.repeat(4)}</ul></div>`).join('')}</div></section>` }
    let src = sp === 'all' ? all : all.filter(r => r.sport === sp), past = null;
    if (!all.length) { const sl = store.get('fl.pbSlate', null); if (sl?.markets?.length) { src = B.rows(sl.markets); past = sl.at } }
    const pills = all.length ? sportsHtml({ value: sp, all: true, counts: countRows(all), label: 'Sport' }) + (P.note ? `<p class="lab-ph-n lh-note" role="status">${esc(P.note)}</p>` : '') : '';
    const day = past ? new Date(past).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '';
    const head = `<div class="lx-h"><h2 id="lxNightH">${past ? `Last slate <span class="lx-hs">${esc(day)}, closed</span>` : 'Tonight'}</h2>${past ? '' : upd(m.at, m.cached)}<!--lx-board--></div>`;
    // nothing open and no slate kept: labpage's note (#labToday: which providers refused, when lines post) shows above, so this stays short
    if (!src.length) return `<section class="lx-sec lx-night is-none" aria-labelledby="lxNightH">${head}${pills}${window.flKit?.state ? flKit.state({ kind: 'empty', title: 'Nothing to rank yet', body: 'These lists fill in as lines post. The search above works on any player meanwhile.', action: { label: 'Open the Prop Board', attrs: 'data-lhgo="explorer"' } }) : ''}</section>`;
    // the one Edge ranking (boardcore sort 'medge'), the same order Home's Top plays and the board's Edge sort use
    const edges = oneEach(B.sort(src.filter(r => edgeOf(r) > 0), 'medge')).slice(0, 5);
    const runs = oneEach(src.filter(r => r.streak >= 3).sort((a, b) => b.streak - a.streak || (b.w.l10?.rate ?? 0) - (a.w.l10?.rate ?? 0))).slice(0, 5);
    const hot = top5(src, sp === 'all');
    const row = (r, i, k, big, unit, say) => `<li><button type="button" class="lx-row" data-labopen="${open1(r)}" data-lhgl="${k}" data-i="${i}" aria-label="${esc(`${r.name}, ${propText(r)}: ${say}. Open the player’s research`)}">
        <span class="lx-i" aria-hidden="true">${i + 1}</span>${face(r.photo, r.name, 'av-sm', r)}<span class="lx-w"><b>${esc(r.name)}</b><small><span class="lx-tag">${esc(tag(r))}</span>${esc(propText(r))}</small></span>
        ${mini(r)}<span class="lx-v"><b class="lh-glb" data-lhn="${esc(big)}">${esc(big)}</b><small>${esc(unit)}</small></span></button></li>`;
    const none = t => `<p class="lx-none">${esc(t)}</p>`;
    const col = (k, title, term, go, href, body) => `<div class="lx-col is-${k}" role="tabpanel" id="lxP-${k}" aria-labelledby="lxT-${k}"><div class="lx-ch"><h3>${esc(title)}${qTip(term)}</h3></div>${body}<a class="lx-more" href="${esc(href)}">${esc(go)}${ic('right', 14)}</a></div>`;
    const cols = [
      col('edge', 'Biggest edges', 'edge', 'All lines by edge on the Prop Board', boardQ({ ...(sp !== 'all' ? { sport: sp } : {}), sort: 'medge', dir: 'desc' }),
        edges.length ? `<ol class="lx-rows">${edges.map((r, i) => row(r, i, 'edge', `+${edgeOf(r)}`, 'pts', `${EDGE} plus ${edgeOf(r)} points${r.lean?.chance != null && r.lean?.market != null ? `, ours ${B.pc(r.lean.chance)}, market ${B.pc(r.lean.market)}` : ''}`)).join('')}</ol>` : none('No line has a two-sided market price to compare yet.')),
      col('run', 'Longest streaks', 'streak', 'Streaks', tab('streaks', boardQ({ streak: 3, sort: 'streak', dir: 'desc' })),
        runs.length ? `<ol class="lx-rows">${runs.map((r, i) => row(r, i, 'run', String(r.streak), 'in a row', `${r.streak} games in a row`)).join('')}</ol>` : none('No run of 3 games or more tonight.')),
      col('hot', 'Best last 10', 'n', 'Trends', tab('trends', '#/lab/trends'),
        hot.length ? `<ol class="lx-rows">${hot.map((r, i) => row(r, i, 'hot', B.pc(r.w.l10.rate), l10(r).replace(' of last ', '/'), l10(r))).join('')}</ol>` : none('No line has 5 or more games behind it yet.')),
    ];
    const tabs = `<div class="lx-tabs" role="tablist" aria-label="Tonight’s lists">${[['edge', 'Edges'], ['run', 'Streaks'], ['hot', 'Last 10']].map(([k, l], i) => `<button type="button" role="tab" id="lxT-${k}" aria-controls="lxP-${k}" aria-selected="${!i}" tabindex="${i ? -1 : 0}" data-lxtab="${k}">${l}</button>`).join('')}</div>`;
    return `<section class="lx-sec lx-night" data-on="edge" aria-labelledby="lxNightH">${head}${pills}${tabs}<div class="lx-cols">${cols.join('')}</div></section>`;
  }
  function setTab(sec, k) {
    if (!sec) return; sec.dataset.on = k;
    for (const b of sec.querySelectorAll('[data-lxtab]')) { const on = b.dataset.lxtab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1 }
  }

  /* the other tools: one short list, one sentence each, with a live count where tonight's board gives one */
  /* the hub's big figures count up once when they first arrive (about 200 ms, eased): the real number from the first
     frame for screen readers (the text is set, only the painted digits run), none of it with reduced motion */
  function countUp(el) {
    if (el._lhCounted) return; el._lhCounted = true;
    if (window.flKit?.reduced?.() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const b of el.querySelectorAll('[data-lhn]')) {
      const m = /^([+−-]?)(\d+)(.*)$/.exec(b.dataset.lhn); if (!m || +m[2] < 2) continue;
      const to = +m[2], t0 = performance.now(), dur = 220; b.classList.add('is-run');
      const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); b.textContent = `${m[1]}${Math.round(to * e)}${m[3]}`; if (k < 1) requestAnimationFrame(step); else { b.textContent = b.dataset.lhn; b.classList.remove('is-run') } };
      requestAnimationFrame(step);
    }
  }

  /* the best last-10 hit rates, one per player. Lines with 8 or more games come first; when fewer than five have that
     many, lines with 5 to 7 games fill the rest. A sport mix puts each sport's best first. */
  function top5(rows, mix) {
    let out = B.hottest(rows, 5);
    if (mix) { const all = B.hottest(rows, 60), firsts = [], seen0 = new Set();
      for (const r of all) if (!seen0.has(r.sport)) { seen0.add(r.sport); firsts.push(r) }
      out = [...firsts.slice(0, 5), ...all.filter(r => !firsts.includes(r))].slice(0, 5).sort((a, b) => all.indexOf(a) - all.indexOf(b)) }
    if (out.length >= 5) return out;
    const seen = new Set(out.map(r => `${r.sport}|${r.name}`));
    const more = rows.filter(r => r.w.l10 && r.w.l10.dec >= 5 && r.n >= 5 && !seen.has(`${r.sport}|${r.name}`))
      .sort((a, b) => (b.w.l10.rate - a.w.l10.rate) || (b.w.l10.dec - a.w.l10.dec));
    for (const r of more) { const k = `${r.sport}|${r.name}`; if (seen.has(k)) continue; seen.add(k); out.push(r); if (out.length >= 5) break }
    return out;
  }
  /* "Tonight's hottest" used to be a row of five cards under the hub. Tonight's "Best last 10" list holds the same five
     now, so the old place (labpage.js #labStart) steps aside on the home. Returns true: handled, nothing else to draw. */
  function hottest(box) {
    if (!box) return false;
    box.innerHTML = ''; box.hidden = true; return true;
  }

  document.addEventListener('click', ev => {
    const pg = document.getElementById('pg-lab'); if (!pg || pg.hidden || !pg.contains(ev.target)) return;
    const g = ev.target.closest('[data-lhgo]'); if (g) { location.hash = '#/lab/' + g.dataset.lhgo; return }
    const f = ev.target.closest('[data-lxfind]'); if (f) { const c = adopt(); if (c) { c.focus(f.dataset.lxfind); document.getElementById('labAsk')?.scrollIntoView({ block: 'center', behavior: 'smooth' }) } return }
    const tb = ev.target.closest('[data-lxtab]'); if (tb) { setTab(tb.closest('.lx-night'), tb.dataset.lxtab); return }
    const a = ev.target.closest('[data-lxagain]'); if (a) { const x = window.flRecent?.list?.().find(y => y.key === a.dataset.key); if (x) window.flRecent.resume ? window.flRecent.resume(x) : window.flRecent.open(x); return }
    const cl = ev.target.closest('[data-lxrecent="clear"]'); if (cl) { ev.preventDefault(); window.flRecent?.clear?.(); cl.closest('.lx-again')?.remove(); document.getElementById('labAsk')?.focus({ preventScroll: true }) }
  });
  // the tabs on a phone: arrows move along them
  document.addEventListener('keydown', ev => {
    const b = ev.target.closest?.('[data-lxtab]'); if (!b) return;
    const all = [...b.parentElement.querySelectorAll('[data-lxtab]')], i = all.indexOf(b), j = ev.key === 'ArrowRight' ? (i + 1) % all.length : ev.key === 'ArrowLeft' ? (i - 1 + all.length) % all.length : ev.key === 'Home' ? 0 : ev.key === 'End' ? all.length - 1 : -1;
    if (j < 0) return; ev.preventDefault(); all[j].focus(); setTab(b.closest('.lx-night'), all[j].dataset.lxtab);
  });
  /* the Lab glossary (#/lab/glossary): every word the Lab's numbers use, in one place. Registered only if no other Lab
     file has registered a glossary of its own (Lab Tools may), so theirs wins. */
  const TERMS = [
    ['L5, L10, L20', 'Hit rate over the player’s last 5, 10 or 20 games: how often the stat finished on the lean side of tonight’s line. Pushes (exactly on the line) are left out and the count, like 8/10, is always shown.'],
    ['Season', 'The same hit rate over this season’s games.'],
    ['H2H', 'Head to head: the hit rate in games against tonight’s opponent. Under 5 games we show only the count, never a percentage.'],
    ['Avg', 'The average over the last 10 games, and how far it sits above or below the line.'],
    ['Last 10', 'The last 10 games as bars against the line, oldest to newest. Green finished on the lean side, red did not, grey landed on the line.'],
    ['Streak', 'Games in a row, newest first, that finished on the lean side.'],
    ['Opp rank', 'How much tonight’s opponent allows in this stat, compared with each player’s own average, from the games of every player on tonight’s board. 1 allows the most. Not split by position.'],
    ['DvP', 'Defense against position: the same idea split by position. Shown where the Matchups page has the positions to do it.'],
    ['Lean', 'The side our meter prefers, over or under, from the player’s games. It is not a pick and not advice.'],
    ['Our chance', 'The meter’s chance for the lean side, calibrated on graded picks where that made it more accurate.'],
    ['Market chance', 'The chance a provider’s two-sided price implies, with its margin taken out. Shown only where a provider posts both sides.'],
    ['Edge', 'Our chance minus the market’s, in percentage points.'],
    ['Confidence', 'High, Medium or Low, from how many games stand behind our number.'],
    ['Best line', 'The friendliest line any provider posts for the lean side: the lowest for an over, the highest for an under.'],
    ['CLV', 'Closing line value: whether the line moved toward a pick after it was made. Shown on the track record where we have the closing line.'],
    ['Hot', 'A line the player cleared in 7 of the last 10 and 3 of the last 5, with 8 or more games.'],
  ];
  setTimeout(() => { if (window.flLabSub && !window.flLabSub.has('glossary')) window.flLabSub.add('glossary', { title: 'Lab glossary',
    render(el) { el.innerHTML = `<header class="pb-head"><div><h1 class="pg-title" tabindex="-1">Glossary</h1><p class="pb-sub">What every number in the Lab means. Hit rates describe past games, not the next one.</p></div></header>
      <dl class="lg-list">${TERMS.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>` } }) }, 0);

  /* "How to use the Lab" was a three-step strip at the top of the Lab home. Premium v3 retires it (brief 11.3: no tutorial
     strip on every visit); how() keeps the strip's place empty. The member's hide/show choice is still saved as before. */
  const me = () => window.S?.me || null;
  function setHow(off) {
    store.set('fl.labHow', off ? 'off' : 'on');
    const u = me(); if (u && typeof window.api === 'function') { const cur = (u.prefs?.labOff || []).filter(x => x !== 'how'), next = off ? [...cur, 'how'] : cur;
      u.prefs = { ...u.prefs, labOff: next }; window.api('/api/me/prefs', { labOff: next }).then(d => { if (d?.user) window.S.me = d.user }).catch(() => {}) }
  }
  function how(box, again) {
    // premium v3 (brief 11.3): no tutorial strip on every visit. The Lab explains itself in one line per tool and the "?"
    // beside each number; the steps stay in the Glossary and the help (?) button. The member's old choice is kept as it was.
    if (box) { box.hidden = true; box.innerHTML = '' } if (again) again.hidden = true;
  }
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('[data-labhow]'); if (!t) return;
    const box = document.getElementById('labHow'), again = document.getElementById('labHowAgain');
    if (t.dataset.labhow === 'hide') { setHow(true); how(box, again); again?.querySelector('button')?.focus(); window.flTrack?.('lab_how', { how: 'hide' }) }
    else if (t.dataset.labhow === 'show') { setHow(false); how(box, again); box?.querySelector('h2')?.setAttribute('tabindex', '-1'); box?.querySelector('h2')?.focus(); window.flTrack?.('lab_how', { how: 'show' }) }
  });

  window.flLabHub = { draw, hottest, keep, cached, TILES, rowsOf, propText, when, face, how };

  /* ---------- window.flLabUI: the pieces every Lab page shares (docs/lab-spec.md, section 6) ----------
     sport: one Lab sport for every page, kept in this browser (fl.labSport), defaulting to the sport with the most open
     lines and switching, with a note, when the chosen sport has none. head: one page header. Pages listen for
     'fl:labsport' ({ detail: { sport } }) to follow a change made anywhere in the Lab. */
  const NAME = k => k === 'all' ? 'All sports' : SPORT[k] || String(k || '').toUpperCase();
  // open verified lines per sport, from the same feed the Prop Board reads; the last slate when nothing is open
  function counts() { return B.tally(window.flMarkets?.open?.() || []).by }   // boardcore's one rule for "an open line" (isLine)
  const most = c => Object.entries(c).sort((a, b) => b[1] - a[1] || (ORDER.indexOf(a[0]) + 1 || 99) - (ORDER.indexOf(b[0]) + 1 || 99))[0]?.[0] || null;
  /* pick({ single, sports, counts }) -> { sport, asked, switched, note, counts }
     single: the page shows one sport at a time ('all' becomes the sport with the most lines, without a note).
     sports: the sports this page supports (default: any). counts: { sport: n } if the page counts its own data. */
  function pick(o = {}) {
    const c0 = o.counts || counts(), ok = k => !o.sports || o.sports.includes(k), c = Object.fromEntries(Object.entries(c0).filter(([k, n]) => n > 0 && ok(k)));
    const stored = store.get('fl.labSport', null), asked = stored && (stored !== 'all' || !o.single) && (stored === 'all' || ok(stored)) ? stored : null, top = most(c);
    if (asked === 'all') return { sport: 'all', asked, switched: false, note: '', counts: c0 };
    if (!asked) return { sport: top || (o.sports?.[0]) || 'nba', asked: null, switched: false, note: '', counts: c0 };
    if (c[asked] || !top) return { sport: asked, asked, switched: false, note: '', counts: c0 };
    return { sport: top, asked, switched: true, note: `No ${NAME(asked)} lines yet, showing ${NAME(top)}.`, counts: c0 };
  }
  function set(k) { store.set('fl.labSport', k); document.dispatchEvent(new CustomEvent('fl:labsport', { detail: { sport: k } })) }
  /* sportsHtml({ value, all, sports, counts, label }) -> a radio group of sport chips with their open-line counts; a tap
     calls set() for you. value: the sport shown (pick().sport). all: offer "All sports". */
  function sportsHtml(o = {}) {
    const c = o.counts || counts(), keys = [...new Set([...(o.sports || []), ...Object.keys(c).filter(k => c[k] > 0 && (!o.sports || o.sports.includes(k)))])]
      .sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
    const list = (o.all ? ['all'] : []).concat(keys), total = Object.values(c).reduce((a, b) => a + b, 0);
    return `<div class="kit-chips is-scroll lab-sports" role="radiogroup" aria-label="${esc(o.label || 'Sport')}">${list.map(k => { const n = k === 'all' ? total : c[k] || 0, on = k === o.value;
      return `<button type="button" class="kit-chip" role="radio" data-labsport="${esc(k)}" aria-checked="${on}" tabindex="${on ? 0 : -1}">${k === 'all' ? '' : `<span class="lh-sp-i" aria-hidden="true">${ic(ICON[k] || 'bars', 16)}</span>`}${esc(NAME(k))}<span class="kit-chip-n">${n}</span></button>` }).join('')}</div>`;
  }
  /* head({ title, sub, eyebrow = 'The Lab', id, actions, extra }) -> the Lab page header: eyebrow, title (h1, focusable),
     one-line subtitle, and on the right Copy link, Glossary and Help. actions: a subset of ['copy', 'glossary', 'help'];
     extra: your own buttons' HTML, placed first. note: a one-line role=status note under the subtitle (pick().note). */
  function head(o = {}) {
    // the Lab home (labpage.js asks for "Overview"): just the name, no eyebrow or paragraph; the search under it is the page
    // the Glossary is a tab of its own, so the header no longer repeats it as a button
    if (o.id === 'labPhT' && o.title === 'Overview') o = { ...o, title: 'The Lab', eyebrow: ' ', sub: '', actions: ['help'], home: true };
    const acts = (o.actions || ['copy', 'help']).filter(k => k !== 'glossary'), A = {
      copy: `<button type="button" class="bt ghost sm" data-labui="copy">${ic('share', 16)}<span class="lab-ph-tx">Copy link</span></button>`,
      glossary: `<a class="bt ghost sm" href="#/lab/glossary">${ic('book', 16)}<span class="lab-ph-tx">Glossary</span></a>`,
      help: `<button type="button" class="bt ghost sm lab-ph-q" data-labui="help" aria-label="How the Lab works">?</button>` };
    return `<header class="lab-ph${o.home ? ' is-home' : ''}"><div class="lab-ph-t">${o.home ? '<div class="lab-ph-e lab-ph-k" id="labKick"></div>' : `<div class="lab-ph-e">${esc(o.eyebrow || 'The Lab')}</div>`}<h1 class="pg-title" id="${esc(o.id || 'labPhT')}" tabindex="-1">${esc(o.title || '')}</h1>${o.sub ? `<p class="lab-ph-s">${esc(o.sub)}</p>` : ''}
      <p class="lab-ph-n" role="status"${o.note ? '' : ' hidden'}>${esc(o.note || '')}</p></div><div class="lab-ph-a">${o.extra || ''}${acts.map(k => A[k] || '').join('')}</div></header>`;
  }
  // set the note line of a header already on the page (after pick() changes)
  const note = (el, t) => { const n = (el || document).querySelector('.lab-ph-n'); if (n) { n.textContent = t || ''; n.hidden = !t } };
  document.addEventListener('click', ev => {
    const s = ev.target.closest('[data-labsport]'); if (s && !s.closest('[aria-disabled="true"]')) { set(s.dataset.labsport); return }
    const u = ev.target.closest('[data-labui]'); if (!u) return;
    if (u.dataset.labui === 'copy') { const url = location.href, say = t => { const b = u.innerHTML; u.textContent = t; setTimeout(() => { if (u.isConnected) u.innerHTML = b }, 1600) };
      (navigator.clipboard?.writeText ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => say('Link copied'), () => { try { prompt('Copy this link', url) } catch (e) { /* no prompt */ } }) }
    if (u.dataset.labui === 'help') { if (window.flLabActs?.shortcuts) window.flLabActs.shortcuts(); else location.hash = '#/lab/glossary' }
  });
  // arrow keys move along a sport radio group
  document.addEventListener('keydown', ev => {
    const b = ev.target.closest?.('.lab-sports [role="radio"]'); if (!b) return;
    const all = [...b.parentElement.querySelectorAll('[role="radio"]')], i = all.indexOf(b), j = ev.key === 'ArrowRight' ? i + 1 : ev.key === 'ArrowLeft' ? i - 1 : ev.key === 'Home' ? 0 : ev.key === 'End' ? all.length - 1 : -2;
    if (j === -2 || !all[j]) return; ev.preventDefault(); all[j].focus(); set(all[j].dataset.labsport);
  });
  window.flLabUI = { sport: { pick, set, counts, html: sportsHtml, name: NAME }, head, note };
})();
