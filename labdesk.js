/* Floodlight · three Lab pages for what you keep: Compare (#/lab/compare), Watchlist (#/lab/watchlist) and Slip Builder
   (#/lab/slip). What they hold lives in labacts.js (flLabActs); these pages only read and draw it.
   Where every number comes from, and nothing else is used:
     lines tonight     the verified market feed (markets.js, flMarkets.open): only open markets, never an expired line
     game logs         /api/lab/player (lab.py): each player's games with every stat, newest first
     availability      the injury report the site already reads (injuries.js)
   Compare: 2 to 4 players on one stat. One table lines them up (line, our lean, L5/L10/L20, H2H, season, average and
   median against the line, home and away, minutes, streak), the best value in each row is marked, and one chart lays
   their game logs over each other, oldest on the left, each player's own line dashed in their colour.
   Watchlist: starred players and props, tonight's open lines for each, and what changed since the last visit on this
   device or account: a new line, a line that moved, a line taken down, an injury status that changed.
   Slip Builder: research only. Each leg's hit rates; for legs that share games (the same player, or teammates on the
   same night) how often they all hit together, with the number of shared games, set against what you would expect if
   they were unrelated. No bets are placed, no payouts or odds are shown. A rate is hidden below 5 games and n is
   always shown.
   The pages plug into the Lab's sub-page registry (labpage.js, flLabSub) and fall back to their own pages before it
   exists. */
(() => {
  const root = document.documentElement;
  const { esc } = flCore;
  const ic = (n, s = 18) => window.flShell?.ic?.(n, s) || '';
  const A = () => window.flLabActs, Kit = () => window.flKit, LC = () => window.flLabCore;
  const fmt = v => v == null || v === '' || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const pc = r => r == null || !isFinite(r) ? '–' : Math.round(r * 100) + '%';
  const sg = v => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v));
  const norm = s => A()?.norm ? A().norm(s) : String(s || '').toLowerCase().trim();
  const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
  const MIN_N = 5;
  const SKEL_MS = 8000;
  const SPORTS = [['nba', 'NBA'], ['wnba', 'WNBA'], ['nfl', 'NFL'], ['nhl', 'NHL'], ['mlb', 'MLB'], ['soccer', 'Soccer']];
  const SPORT = Object.fromEntries(SPORTS);
  const initials = n => esc(String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
  const face = (src, name, cls = 'avx') => `<span class="${cls}">${src ? `<img src="${esc(src)}" alt="" width="40" height="40" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<span aria-hidden="true">${initials(name)}</span></span>`;
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago` };
  const day = t => { if (!t) return ''; const d = new Date(t); return isNaN(d) ? '' : `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` };
  const shortDate = t => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '' };
  const gloss = (k, label) => `<button type="button" class="ld-tip" data-lagloss="${k}" aria-label="What ${esc(label)} means">${esc(label)}</button>`;
  const listOf = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
  const say = t => { const a = document.getElementById('announce'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = t }, 30) } };

  /* ---------- data ---------- */
  const LOGS = new Map();   // sport|name -> { at, p }
  function playerLog(sport, name, force) {
    const key = sport + '|' + norm(name), have = LOGS.get(key);
    if (have && !force && Date.now() - have.at < 5 * 60000) return have.p;
    const p = flCore.fetchJSON(`/api/lab/player?sport=${encodeURIComponent(sport)}&name=${encodeURIComponent(name)}`, { lenient: true, timeout: 30000, timeoutMessage: 'It took too long to answer.', message: (s, d) => d.error || 'It did not load.' })
      .then(d => { if (!d || d.error || !Array.isArray(d.games)) throw new Error(d?.error || 'No games came back.'); return { ...d, games: d.games.map(g => ({ ...g, date: Date.parse(g.date) || null })) } });
    LOGS.set(key, { at: Date.now(), p }); p.catch(() => LOGS.delete(key));
    return p;
  }
  // one stat's games in the shape flKit and flLabCore read: { v, opp, oppAbbr, home, min, date }, newest first
  const statGames = (d, k) => (d?.games || []).filter(g => g.v && g.v[k] != null).map(g => ({ v: +g.v[k], opp: g.opp, oppAbbr: g.oppAbbr, home: g.home, min: g.min, date: g.date }));
  const MK = () => window.flMarkets;
  const marketsFor = sports => MK() ? MK().list({ sports }).then(() => sports.flatMap(s => MK().open(s) || [])) : Promise.resolve([]);
  const openNow = sport => (MK()?.open?.(sport) || []);
  const findMarket = (list, sport, name, k) => list.find(p => p.sport === sport && norm(p.name) === norm(name) && (!k || p.k === k)) || null;
  const statusOf = (sport, name) => { const I = window.flInjuries; if (!I?.ready?.(sport)) return null; const s = I.status(sport, name); return s ? { lv: I.level(s.status), name: I.LEVEL_NAME[I.level(s.status)] || s.status } : { lv: 'active', name: 'Active' } };

  /* the numbers for one player on one stat against one line (the Lab's own count: pushes leave the rate) */
  function readOf(games, line, side, opp) {
    const over = side !== 'under', has = line != null && isFinite(line);
    const ws = has && Kit()?.windows ? Kit().windows(games, { line, side, opp: opp?.name, oppAbbr: opp?.abbr }) : [];
    const sp = has && LC()?.splits ? LC().splits(games, { line, side, opp: opp?.name, oppAbbr: opp?.abbr }) : null;
    const v10 = games.slice(0, 10).map(g => g.v), mins = games.slice(0, 5).map(g => g.min).filter(m => m != null);
    let streak = 0; if (has) for (const g of games) { if (g.v === line) break; if (over ? g.v > line : g.v < line) streak++; else break }
    return { ws, sp, avg10: mean(v10), med10: median(v10), n10: v10.length, mins5: mean(mins), streak, line: has ? line : null, side: over ? 'over' : 'under' };
  }
  const rateCell = (w, label) => {
    if (!w || !w.n) return { html: `<span class="ld-na">–</span><small>no games</small>`, v: null, aria: `${label}: no games` };
    const dec = w.n - (w.push || 0), r = dec ? w.hit / dec : null;
    if (dec < MIN_N && label !== 'Last 5') return { html: `<span class="ld-na">–</span><small>${dec} ${dec === 1 ? 'game' : 'games'}, too few</small>`, v: null, aria: `${label}: only ${dec} games, too few for a rate` };
    return { html: `<span class="kit-hr ${Kit()?.tone?.(r) || ''}"><b>${pc(r)}</b><small class="kit-hr-f">${w.hit}/${dec}</small></span>`, v: r, n: dec, aria: `${label}: ${pc(r)}, ${w.hit} of ${dec}` };
  };

  /* ---------- the slow and failed states: a skeleton never stays more than 8 seconds ---------- */
  function slowGuard(key, el, redraw) {
    clearTimeout(slowGuard.t[key]);
    slowGuard.t[key] = setTimeout(() => { if (el.isConnected && el.querySelector('[data-ld-skel]')) { slowGuard.slow[key] = true; redraw() } }, SKEL_MS);
  }
  slowGuard.t = {}; slowGuard.slow = {};
  const skel = (n = 3) => `<div data-ld-skel aria-hidden="true">${Kit()?.skel ? Kit().skel('line', n, ['44%', '28%', '18%']) : ''}</div><p class="sr-only" role="status">Loading…</p>`;
  const slowState = (title, attrs) => Kit()?.state ? Kit().state({ kind: 'slow', title, body: 'This usually takes a few seconds.', action: { label: 'Try again', attrs } }) : `<p role="status">${esc(title)} <button type="button" class="bt ghost sm" ${attrs}>Try again</button></p>`;

  /* ---------- page frame ---------- */
  function head(title, sub, key, fb) {
    return `${fb ? `<a class="lk ld-back" href="#/lab">${ic('left', 16)}Back to the Lab</a>` : ''}<header class="ld-h"><div class="ld-ht"><h1 class="ld-t" tabindex="-1">${esc(title)}</h1><p class="ld-sub">${sub}</p></div>
      <div class="ld-ha"><button type="button" class="bt ghost sm" data-lagloss="" aria-label="Open the Lab glossary">${ic('book', 16)}Glossary</button><button type="button" class="ib ld-kb" data-lad="keys" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)"><span aria-hidden="true">?</span></button></div></header>`;
  }
  const sportSel = (id, cur, attrs = '') => `<label class="ld-f"><span class="lb">Sport</span><select id="${id}" ${attrs}>${SPORTS.map(([k, n]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
  // players with an open line tonight in a sport, for the add boxes (typed names not on the list are looked up anyway)
  const namesIn = sport => [...new Map(openNow(sport).map(p => [norm(p.name), p])).values()].sort((a, b) => a.name.localeCompare(b.name));

  /* =====================================================================================================
     Compare
     ===================================================================================================== */
  const SERIES = ['var(--ld-s1)', 'var(--ld-s2)', 'var(--ld-s3)', 'var(--ld-s4)'];
  const SHAPE = ['circle', 'square', 'triangle', 'diamond'];
  const mark = (i, x, y, r = 4) => { const s = SHAPE[i];
    return s === 'circle' ? `<circle cx="${x}" cy="${y}" r="${r}"/>` : s === 'square' ? `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="1"/>`
      : s === 'triangle' ? `<path d="M${x} ${y - r - 1}L${x + r + 1} ${y + r}H${x - r - 1}Z"/>` : `<path d="M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z"/>` };
  const key = (i, size = 14) => `<svg class="ld-key" width="${size}" height="${size}" viewBox="0 0 14 14" aria-hidden="true" style="color:${SERIES[i]}"><g fill="currentColor" stroke="var(--surface)" stroke-width="1.5">${mark(i, 7, 7, 4.5)}</g></svg>`;
  const C = { data: new Map(), lines: {}, win: 10, el: null, api: null, fb: false, mk: [], tableOpen: false, hover: null };
  const cmpKey = (sport, name) => sport + '|' + norm(name);
  function loadCompare(force) {
    const S = A().compare.get(); if (!S.sport) return;
    marketsFor([S.sport]).then(list => { C.mk = list; drawCompare() }).catch(e => flCore.flLog('labdesk', e));
    for (const p of S.players) {
      const k = cmpKey(S.sport, p.name), have = C.data.get(k);
      if (have && !force && have.state !== 'err') continue;
      C.data.set(k, { state: 'loading' });
      playerLog(S.sport, p.name, force).then(d => { C.data.set(k, { state: 'ok', d }); drawCompare() }, e => { C.data.set(k, { state: 'err', msg: e.message || 'It did not load.' }); drawCompare() });
    }
  }
  function compareRender(el, qs, api, fb) {
    C.el = el; C.api = api; C.fb = !!fb;
    // a shared compare link: ?sport=nba&stat=pts&p=Name|Name
    const q = new URLSearchParams(qs || ''); if (q.get('p')) { const names = q.get('p').split('|').filter(Boolean).slice(0, 4), sport = q.get('sport') || 'nba';
      A().compare.set({ sport, k: q.get('stat') || '', players: names.map(name => ({ name, at: Date.now() })) }) }
    slowGuard.slow.cmp = false; loadCompare(); drawCompare();
    el.querySelector('.ld-t')?.focus({ preventScroll: true });
  }
  function compareState() {
    const S = A().compare.get();
    const rows = S.players.map((p, i) => {
      const st = C.data.get(cmpKey(S.sport, p.name)) || { state: 'loading' }, d = st.d;
      const mk = findMarket(C.mk, S.sport, p.name, S.k), lines = d?.lines || [];
      const posted = mk ? mk.line : (lines.find(l => l.k === S.k)?.line ?? null);
      const line = C.lines[cmpKey(S.sport, p.name)] ?? posted;
      const side = mk?.side || 'over', games = d ? statGames(d, S.k) : [];
      const oppName = mk?.opp || d?.next?.opp || p.opp || '';
      return { i, p, st, d, mk, posted, line, side, games, opp: oppName ? { name: oppName, abbr: oppName } : null, r: d ? readOf(games, line, side, oppName ? { name: oppName, abbr: oppName } : null) : null,
        name: d?.name || p.name, team: d?.team || p.teamName || p.team || '', photo: d?.photo || p.photo || mk?.photo || '' };
    });
    // the stats every loaded player has, in the order the first player's log lists them
    const loaded = rows.filter(r => r.d);
    const stats = loaded.length ? (loaded[0].d.stats || []).filter(s => loaded.every(r => (r.d.stats || []).some(x => x.k === s.k))) : [];
    let k = S.k; if (loaded.length && !stats.some(s => s.k === k) && stats.length) { k = stats[0].k; A().compare.set({ k }) }
    const label = stats.find(s => s.k === k)?.l || C.mk.find(p => p.k === k)?.label || k || 'Stat';
    return { S: { ...S, k }, rows, stats, label };
  }
  function drawCompare() {
    const el = C.el; if (!el?.isConnected) return;
    const { S, rows, stats, label } = compareState();
    const a = document.activeElement, fid = a?.id;
    const n = rows.length, need = 4 - n;
    const pool = S.sport ? namesIn(S.sport).filter(p => !rows.some(r => norm(r.name) === norm(p.name))) : [];
    const bar = `<div class="ld-ctl card" role="group" aria-label="Compare settings">
      ${sportSel('ldCmpSport', S.sport || 'nba', 'data-ldc="sport"')}
      <label class="ld-f"><span class="lb">Stat</span><select id="ldCmpStat" data-ldc="stat"${stats.length ? '' : ' disabled'}>${stats.length ? stats.map(s => `<option value="${esc(s.k)}"${s.k === S.k ? ' selected' : ''}>${esc(s.l)}</option>`).join('') : `<option>${n ? 'Loading stats…' : 'Add a player first'}</option>`}</select></label>
      <div class="ld-f"><span class="lb" id="ldWinL">Chart</span><div class="ld-seg" role="radiogroup" aria-labelledby="ldWinL">${[[5, 'L5'], [10, 'L10'], [20, 'L20'], [40, 'L40']].map(([w, t]) => `<button type="button" role="radio" aria-checked="${C.win === w}" data-ldwin="${w}">${t}</button>`).join('')}</div></div>
      <form class="ld-add" data-ldc="add"${need ? '' : ' hidden'}><label class="ld-f"><span class="lb">Add a player (${n} of 4)</span><span class="ld-addr"><input id="ldCmpQ" list="ldCmpL" placeholder="Type a name…" autocomplete="off" spellcheck="false" enterkeyhint="go"><button type="submit" class="bt sm">${ic('plus', 16)}Add</button></span></label>
        <datalist id="ldCmpL">${pool.slice(0, 300).map(p => `<option value="${esc(p.name)}">${esc([p.team, p.text].filter(Boolean).join(' · '))}</option>`).join('')}</datalist></form>
      ${n ? `<div class="ld-ctl-x"><button type="button" class="lk" data-ldc="share">${ic('share', 16)}Copy link</button><button type="button" class="lk" data-ldc="clear">${ic('trash', 16)}Clear</button></div>` : ''}</div>`;
    let body;
    if (!n) body = emptyCompare(S.sport || 'nba', pool);
    else body = `${n === 1 ? `<p class="ld-note card">${ic('plus', 16)}Add one more player to line them up. Players with an open ${esc(label.toLowerCase())} line tonight are listed in the box.</p>` : ''}
      ${cmpTable(rows, label, S)}${cmpChart(rows, label)}`;
    el.querySelector('.ld-body').innerHTML = bar + body;
    if (rows.some(r => r.st.state === 'loading')) slowGuard('cmp', el, drawCompare);
    if (fid && fid !== 'ldCmpQ' && el.querySelector('#' + CSS.escape(fid))) el.querySelector('#' + CSS.escape(fid)).focus({ preventScroll: true });
    else if (fid === 'ldCmpQ') { const q = el.querySelector('#ldCmpQ'); if (q && !q.closest('[hidden]')) q.focus({ preventScroll: true }) }
  }
  function emptyCompare(sport, pool) {
    const hot = (MK()?.hot?.(6, { sport }) || []).filter((p, i, xs) => xs.findIndex(x => norm(x.name) === norm(p.name)) === i).slice(0, 4);
    return `<div class="card emp ld-emp">${ic('compare', 28)}<b>Line up 2 to 4 players on one stat</b>
      <p>Their hit rates, averages, splits and game logs sit side by side, against each player’s own line tonight. Add players with the box above, or with Compare on any line in the Lab.</p>
      ${hot.length ? `<div class="ld-sugg"><span class="lb">Open ${esc(SPORT[sport] || '')} lines with a hot run tonight</span><div class="ld-sg">${hot.map(p => `<button type="button" class="cx sm" data-ldc="pick" data-name="${esc(p.name)}" data-k="${esc(p.k)}">${face(p.photo, p.name, 'avx av-xs')}${esc(p.name)}<small>${esc(p.text)}</small></button>`).join('')}</div></div>` : pool.length ? '' : `<p class="lb">No open ${esc(SPORT[sport] || '')} lines right now. You can still type any player’s name.</p>`}
      <button type="button" class="bt ghost" data-ldc="board">Browse the Prop Board</button></div>`;
  }
  function cmpTable(rows, label, S) {
    // the best value in a row: highest rate (on each player's own side), most minutes, longest streak; nothing marked with fewer than 2 values
    const best = (vals, hi = true) => { const xs = vals.map((v, i) => [v, i]).filter(([v]) => v != null && isFinite(v)); if (xs.length < 2) return -1; const top = xs.reduce((m, x) => (hi ? x[0] > m[0] : x[0] < m[0]) ? x : m); return xs.filter(x => x[0] === top[0]).length > 1 ? -1 : top[1] };
    const cell = (r, f) => r.st.state === 'loading' ? { html: `<span class="ld-skel-c" aria-hidden="true"></span><span class="sr-only">Loading</span>`, v: null } : r.st.state === 'err' ? { html: '<span class="ld-na">–</span>', v: null } : f(r);
    const noLine = { html: '<span class="ld-na">–</span><small>set a line</small>', v: null };
    const W = (idx, lbl) => r => r.r?.line == null ? noLine : rateCell(r.r?.ws?.[idx], lbl);
    const defs = [
      ['Line', 'line', r => ({ html: `<label class="ld-lin"><span class="sr-only">Line for ${esc(r.name)}</span><input type="number" inputmode="decimal" step="0.5" min="0" value="${r.line ?? ''}" data-ldline="${esc(r.name)}" placeholder="–"></label><small>${r.mk ? 'posted tonight' : r.posted != null ? 'last posted' : 'no line tonight'}</small>`, v: null }), false],
      ['Our lean', 'lean', r => ({ html: r.mk ? `<b class="ld-lean">${r.mk.side === 'under' ? 'Under' : 'Over'}</b><small>${r.mk.conf ? esc(r.mk.conf) + ' confidence' : ''}</small>` : '<span class="ld-na">–</span><small>no open line</small>', v: null }), false],
      ['L5', 'l10', W(0, 'Last 5'), true], ['L10', 'l10', W(1, 'Last 10'), true], ['L20', 'l10', W(2, 'Last 20'), true],
      ['H2H', 'h2h', r => { const w = r.r?.ws?.[3]; return r.r?.line == null ? noLine : r.opp ? rateCell(w, `Against ${r.opp.name}`) : { html: '<span class="ld-na">–</span><small>no opponent tonight</small>', v: null } }, true],
      ['Season', 'l10', W(4, 'This season'), true],
      [`Average, last ${Math.min(10, Math.max(0, ...rows.map(r => r.r?.n10 || 0))) || 10}`, 'avg', r => ({ html: `<b class="num">${fmt(r.r?.avg10 == null ? null : Math.round(r.r.avg10 * 10) / 10)}</b><small>${r.r?.line != null && r.r?.avg10 != null ? `${sg(Math.round((r.r.avg10 - r.r.line) * 10) / 10)} vs line` : `${r.r?.n10 || 0} games`}</small>`, v: r.r?.line != null && r.r?.avg10 != null ? (r.side === 'under' ? r.r.line - r.r.avg10 : r.r.avg10 - r.r.line) : null }), true],
      ['Median, last 10', 'avg', r => ({ html: `<b class="num">${fmt(r.r?.med10)}</b>`, v: r.r?.med10 }), false],
      ['Home', 'hit', r => r.r?.line == null ? noLine : rateCell(r.r?.sp?.home, 'Home'), true], ['Away', 'hit', r => r.r?.line == null ? noLine : rateCell(r.r?.sp?.away, 'Away'), true],
      ['Minutes, last 5', 'n', r => ({ html: `<b class="num">${r.r?.mins5 == null ? '–' : fmt(Math.round(r.r.mins5 * 10) / 10)}</b>`, v: r.r?.mins5 }), true],
      ['Streak', 'streak', r => ({ html: r.r?.line == null ? '<span class="ld-na">–</span>' : `<b class="num">${r.r.streak}</b><small>${r.r.streak === 1 ? 'game' : 'games'} ${r.side === 'under' ? 'under' : 'over'} in a row</small>`, v: r.r?.line == null ? null : r.r.streak }), true],
    ];
    if (window.flLabDvp?.rank) defs.splice(6, 0, ['DvP rank', 'dvp', r => { const k = r.opp && window.flLabDvp.rank(S.sport, r.opp.abbr, r.d?.pos, S.k); return k ? { html: `<b class="num">${k.rank}</b><small>of ${k.of}, ${esc(k.text || '')}</small>`, v: -k.rank } : { html: '<span class="ld-na">–</span>', v: null } }, true]);
    const head = rows.map(r => `<th scope="col" class="ld-pc" style="--s:${SERIES[r.i]}">
        <div class="ld-pch">${key(r.i)}${face(r.photo, r.name)}<span class="ld-pcn" title="${esc([r.name, r.team, r.opp ? `v ${r.opp.name}` : ''].filter(Boolean).join(' · '))}"><b>${esc(r.name)}</b><small>${esc([r.team, r.opp ? `v ${r.opp.name}` : ''].filter(Boolean).join(' · ') || SPORT[S.sport] || '')}</small></span>
        <button type="button" class="ib ld-x" data-ldc="remove" data-name="${esc(r.p.name)}" aria-label="Remove ${esc(r.name)} from Compare">${ic('x', 16)}</button></div>
        ${r.st.state === 'err' ? `<p class="ld-err" role="alert">${esc(r.st.msg)} <button type="button" class="lk" data-ldc="retry">Try again</button></p>` : ''}
        <div class="ld-pca">${r.mk ? A().html(r.mk, { only: ['watch', 'slip', 'link'], size: 'sm' }) : A().html({ sport: S.sport, name: r.name, team: r.team, photo: r.photo }, { only: ['watch'], size: 'sm' })}
        <button type="button" class="lk ld-open" data-ldc="open" data-name="${esc(r.name)}">Player page</button></div></th>`).join('');
    const body = defs.map(([lbl, g, f, ranks]) => {
      const cs = rows.map(r => cell(r, f)), b = ranks ? best(cs.map(c => c.v)) : -1;
      return `<tr><th scope="row">${gloss(g, lbl)}</th>${cs.map((c, i) => `<td class="${i === b ? 'ld-best' : ''}"${c.aria ? ` aria-label="${esc(c.aria)}${i === b ? ', best of these players' : ''}"` : ''}>${c.html}${i === b ? '<span class="ld-bt" aria-hidden="true">Best</span>' : ''}</td>`).join('')}</tr>`;
    }).join('');
    return `<div class="card ld-cmp"><div class="ld-cmp-s"><table class="ld-ct" style="--cols:${rows.length}"><caption class="sr-only">${esc(label)}: ${rows.map(r => r.name).join(', ')} side by side. Rates are counted against each player’s own line; the best value in a row is marked Best.</caption>
      <thead><tr><th scope="col" class="ld-c0"><span class="lb">${esc(label)}</span></th>${head}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="ld-foot lb">Rates are hit/games against each player’s line, on the side we lean (over when there is no lean). Pushes are left out. A split with fewer than ${MIN_N} games shows only its count.</p></div>`;
  }
  /* the game logs on one chart: oldest on the left, each player's line dashed in their colour, names at the right end */
  function cmpChart(rows, label) {
    const live = rows.filter(r => r.games.length);
    if (!live.length) return rows.some(r => r.st.state === 'loading') ? `<section class="card ld-chart">${slowGuard.slow.cmp ? slowState('The game logs are taking longer than usual', 'data-ldc="retry"') : skel(4)}</section>` : '';
    const N = Math.min(C.win, Math.max(...live.map(r => r.games.length)));
    // drawn at the width it is shown, so its text stays the size of the page's text
    const W = Math.round(Math.max(300, Math.min(1240, (C.el.querySelector('.ld-body')?.clientWidth || 800) - 42))), H = W < 520 ? 220 : 280, pl = 36, pr = W < 520 ? 84 : 112, pt = 16, pb = 30, iw = W - pl - pr, ih = H - pt - pb;
    const vals = live.flatMap(r => r.games.slice(0, N).map(g => g.v)).concat(live.map(r => r.line).filter(v => v != null));
    const nice = v => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p };
    const top = nice(Math.max(1, ...vals)), x = i => pl + (N === 1 ? iw / 2 : (i / (N - 1)) * iw), y = v => pt + ih - (v / top) * ih;
    const ticks = [0, .25, .5, .75, 1].map(t => t * top);
    // games ago: the newest game sits at the right edge (index N - 1)
    const pts = r => r.games.slice(0, N).map((g, j) => ({ g, ix: N - 1 - j })).reverse();
    const ends = live.map(r => { const ps = pts(r), last = ps[ps.length - 1]; return { r, y: y(last.g.v) } }).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
    const svg = `<svg class="ld-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="ldChT ldChD" preserveAspectRatio="xMidYMid meet">
      <title id="ldChT">${esc(label)}, last ${N} games of each player</title><desc id="ldChD">${live.map(r => `${r.name}: ${r.games.slice(0, N).map(g => fmt(g.v)).join(', ')}, newest first${r.line != null ? `; line ${fmt(r.line)}` : ''}`).join('. ')}</desc>
      <g class="ld-grid">${ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}"/><text x="${pl - 8}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('')}</g>
      <g class="ld-xa"><text x="${pl}" y="${H - 8}">${N} games ago</text><text x="${W - pr}" y="${H - 8}" text-anchor="end">Last game</text></g>
      ${live.map(r => r.line == null ? '' : `<line class="ld-ln" x1="${pl}" x2="${W - pr}" y1="${y(r.line)}" y2="${y(r.line)}" style="stroke:${SERIES[r.i]}"/>`).join('')}
      ${live.map(r => { const ps = pts(r); return `<g class="ld-ser" style="color:${SERIES[r.i]}"><polyline points="${ps.map(p => `${x(p.ix).toFixed(1)},${y(p.g.v).toFixed(1)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"${r.i === 3 ? ' stroke-dasharray="5 4"' : ''}/>
        <g fill="currentColor" stroke="var(--surface)" stroke-width="2">${ps.map(p => mark(r.i, x(p.ix), y(p.g.v), 3.5)).join('')}</g></g>` }).join('')}
      ${ends.map(e => `<g class="ld-end"><g style="color:${SERIES[e.r.i]}" fill="currentColor">${mark(e.r.i, W - pr + 14, e.y, 4)}</g><text x="${W - pr + 24}" y="${e.y + 4}">${esc(e.r.name.split(' ').slice(-1)[0])}</text></g>`).join('')}
      <g class="ld-hov" data-ldhov hidden><line x1="0" x2="0" y1="${pt}" y2="${pt + ih}"/></g>
      <rect class="ld-hit" x="${pl - 8}" y="${pt}" width="${iw + 16}" height="${ih}" fill="transparent" data-ldchart="${N}" data-pr="${pr}"/></svg>`;
    const legend = `<ul class="ld-leg">${live.map(r => `<li>${key(r.i)}<span>${esc(r.name)}</span>${r.line != null ? `<small>line ${fmt(r.line)}</small>` : ''}</li>`).join('')}</ul>`;
    const table = `<details class="ld-tbl"${C.tableOpen ? ' open' : ''}><summary>Show the games as a table</summary><div class="tbx-wrap"><table class="tbx"><caption class="sr-only">${esc(label)} by game, newest first</caption>
      <thead><tr><th scope="col">Games ago</th>${live.map(r => `<th scope="col" class="r">${esc(r.name)}</th>`).join('')}</tr></thead>
      <tbody>${Array.from({ length: N }, (_, j) => `<tr><th scope="row" class="num">${j === 0 ? 'Last game' : j + 1}</th>${live.map(r => { const g = r.games[j]; return `<td class="r num">${g ? `${fmt(g.v)} <small>${esc(g.oppAbbr || g.opp || '')}${g.date ? ', ' + esc(shortDate(g.date)) : ''}</small>` : '–'}</td>` }).join('')}</tr>`).join('')}</tbody></table></div></details>`;
    return `<section class="card ld-chart" aria-labelledby="ldChH"><div class="ld-sec-h"><h2 id="ldChH">${esc(label)}, game by game</h2>${legend}</div>
      <div class="ld-svgw">${svg}<div class="ld-tt" data-ldtt hidden role="presentation"></div></div>${table}</section>`;
  }
  // the crosshair and the tooltip: the nearest game under the pointer, every player's value for it
  function chartHover(ev) {
    const hit = ev.target.closest?.('[data-ldchart]'); const svg = hit?.ownerSVGElement; if (!svg) return;
    const N = +hit.dataset.ldchart, box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, sx = vb.width / box.width;
    const px = (ev.clientX - box.left) * sx, pl = 36, iw = vb.width - pl - (+hit.dataset.pr || 112), ix = N === 1 ? 0 : Math.max(0, Math.min(N - 1, Math.round((px - pl) / iw * (N - 1))));
    const j = N - 1 - ix, { rows, label } = compareState(), hov = svg.querySelector('[data-ldhov]'), tt = svg.parentElement.querySelector('[data-ldtt]');
    const X = pl + (N === 1 ? iw / 2 : ix / (N - 1) * iw); hov.hidden = false; hov.querySelector('line').setAttribute('x1', X); hov.querySelector('line').setAttribute('x2', X);
    const lines = rows.filter(r => r.games.length).map(r => { const g = r.games[j]; return `<li>${key(r.i, 12)}<span>${esc(r.name.split(' ').slice(-1)[0])}</span><b class="num">${g ? fmt(g.v) : '–'}</b><small>${g ? esc(`${g.home === false ? 'at ' : g.home ? 'v ' : ''}${g.oppAbbr || g.opp || ''}${g.date ? ', ' + shortDate(g.date) : ''}`) : 'no game'}</small></li>` }).join('');
    tt.innerHTML = `<p class="lb">${j === 0 ? 'Last game' : `${j + 1} games ago`} · ${esc(label)}</p><ul>${lines}</ul>`; tt.hidden = false;
    const left = (X / vb.width) * box.width; tt.style.left = Math.min(box.width - 200, Math.max(0, left + 12)) + 'px';
  }
  document.addEventListener('pointermove', ev => { if (ev.target.closest?.('[data-ldchart]')) chartHover(ev) }, { passive: true });
  document.addEventListener('pointerout', ev => { const h = ev.target.closest?.('[data-ldchart]'); if (!h) return; const svg = h.ownerSVGElement; svg.querySelector('[data-ldhov]').hidden = true; svg.parentElement.querySelector('[data-ldtt]').hidden = true });

  /* =====================================================================================================
     Watchlist
     ===================================================================================================== */
  const Wv = { el: null, api: null, fb: false, base: null, mk: null, at: 0, err: '' };
  function watchRender(el, qs, api, fb) {
    Wv.el = el; Wv.api = api; Wv.fb = !!fb;
    // what the last visit saw, kept for this whole visit so a redraw doesn't lose "what changed"
    Wv.base = new Map(A().watch.list().map(w => [w.key, w.seen || null])); Wv.mk = null; Wv.err = ''; slowGuard.slow.w = false;
    loadWatch(); drawWatch(); el.querySelector('.ld-t')?.focus({ preventScroll: true });
  }
  function loadWatch(force) {
    const list = A().watch.list(), sports = [...new Set(list.map(w => w.sport).filter(Boolean))];
    if (!sports.length) sports.push('nba');
    sports.forEach(s => window.flInjuries?.load?.(s));
    marketsFor(sports).then(mk => { Wv.mk = mk; Wv.at = Date.now(); Wv.err = ''; drawWatch(); snapshot() }, e => { Wv.err = e.message || 'The lines did not load.'; drawWatch() });
    if (force) MK()?.list?.({ sports, force: true });
  }
  function nowOf(w, mk) {
    const lines = mk.filter(p => p.sport === w.sport && norm(p.name) === norm(w.name) && (w.kind === 'player' || p.k === w.k));
    return { lines, map: Object.fromEntries(lines.map(p => [p.k, p.line])), st: statusOf(w.sport, w.name) };
  }
  // after the page has drawn what changed, this visit becomes the one the next visit compares with
  function snapshot() {
    if (!Wv.mk) return;
    for (const w of A().watch.list()) { const n = nowOf(w, Wv.mk); A().watch.seen(w.key, { lines: n.map, st: n.st?.lv || w.seen?.st || null }) }
    A().watch.commit();
  }
  function changesOf(w, n) {
    const was = Wv.base.get(w.key), out = [];
    const lbl = k => n.lines.find(p => p.k === k)?.label || (Wv.mk || []).find(p => p.sport === w.sport && p.k === k)?.label || (w.k === k && w.label) || '';
    if (was && was.lines) {
      for (const p of n.lines) { const b = was.lines[p.k];
        if (b == null) out.push({ kind: 'new', text: `New line: ${p.label} ${fmt(p.line)}` });
        else if (b !== p.line) out.push({ kind: 'move', text: `${p.label} ${fmt(b)} → ${fmt(p.line)}`, up: p.line > b }) }
      for (const k of Object.keys(was.lines)) if (!(k in n.map)) out.push({ kind: 'gone', text: lbl(k) ? `${lbl(k)} line came off the board` : 'A line came off the board' });
    }
    if (was && n.st && was.st && was.st !== n.st.lv) out.push({ kind: 'status', text: `Status: ${n.st.name} (was ${window.flInjuries?.LEVEL_NAME?.[was.st] || was.st})` });
    return out;
  }
  function drawWatch() {
    const el = Wv.el; if (!el?.isConnected) return;
    const list = A().watch.list(), a = document.activeElement, fid = a?.id;
    const sport = (list[0]?.sport) || 'nba', pool = Wv.mk ? [...new Map(Wv.mk.map(p => [p.sport + norm(p.name), p])).values()].filter(p => !list.some(w => w.kind === 'player' && w.sport === p.sport && norm(w.name) === norm(p.name))) : [];
    const add = `<form class="ld-add ld-ctl card" data-ldw="add"><label class="ld-f"><span class="lb">Watch a player</span><span class="ld-addr"><input id="ldWQ" list="ldWL" placeholder="Type a name…" autocomplete="off" spellcheck="false" enterkeyhint="go">
      <select id="ldWS" aria-label="Sport">${SPORTS.map(([k, n]) => `<option value="${k}"${k === sport ? ' selected' : ''}>${n}</option>`).join('')}</select><button type="submit" class="bt sm">${ic('star', 16)}Watch</button></span></label>
      <datalist id="ldWL">${pool.slice(0, 300).map(p => `<option value="${esc(p.name)}">${esc([SPORT[p.sport], p.team].filter(Boolean).join(' · '))}</option>`).join('')}</datalist></form>`;
    let body;
    if (!list.length) body = emptyWatch();
    else if (!Wv.mk && !Wv.err) { body = slowGuard.slow.w ? slowState('Tonight’s lines are taking longer than usual', 'data-ldw="retry"') : `<div class="card">${skel(5)}</div>`; slowGuard('w', el, drawWatch) }
    else {
      const mk = Wv.mk || [];
      const rows = list.map(w => { const n = nowOf(w, mk); return { w, n, ch: Wv.mk ? changesOf(w, n) : [] } })
        .sort((x, y) => (y.ch.length > 0) - (x.ch.length > 0) || (y.n.lines.length > 0) - (x.n.lines.length > 0) || (y.w.at || 0) - (x.w.at || 0));
      const tally = { new: 0, move: 0, gone: 0, status: 0 }; rows.forEach(r => r.ch.forEach(c => tally[c.kind]++));
      const lastSeen = Math.max(0, ...[...Wv.base.values()].map(s => s?.at || 0));
      const parts = [[tally.new, 'new line', 'new lines'], [tally.move, 'line move', 'line moves'], [tally.gone, 'line taken down', 'lines taken down'], [tally.status, 'status change', 'status changes']].filter(p => p[0]).map(([n, one, many]) => `<b class="num">${n}</b> ${n === 1 ? one : many}`);
      const withLines = rows.filter(r => r.n.lines.length).length;
      const sum = `<div class="ld-wsum" role="status">${Wv.err ? `<p class="ld-err">${ic('help', 16)}Tonight’s lines did not refresh. <button type="button" class="lk" data-ldw="retry">Try again</button></p>` : ''}
        <p><span class="lb">${lastSeen ? `Since your last visit, ${ago(lastSeen)}` : 'First visit'}</span><span class="ld-wsum-t">${lastSeen ? (parts.length ? parts.join(' · ') : 'Nothing changed') : `Watching ${list.length}`}</span></p>
        <p><span class="lb">Tonight</span><span class="ld-wsum-t"><b class="num">${withLines}</b> of ${list.length} with an open line</span></p></div>`;
      body = sum + `<ul class="ld-wl" aria-label="Your watchlist">${rows.map(watchRow).join('')}</ul>`;
    }
    el.querySelector('.ld-body').innerHTML = add + body;
    if (fid && el.querySelector('#' + CSS.escape(fid))) el.querySelector('#' + CSS.escape(fid)).focus({ preventScroll: true });
  }
  function watchRow({ w, n, ch }) {
    const st = n.st && n.st.lv !== 'active' ? `<span class="ld-st ld-st-${esc(n.st.lv)}">${esc(n.st.name)}</span>` : '';
    const lines = n.lines.length ? `<ul class="ld-wlines">${n.lines.map(p => { const g = (p.games || []).slice(0, 10).filter(x => x.v != null && x.v !== p.line), h = g.filter(x => p.side === 'under' ? x.v < p.line : x.v > p.line).length;
        const mv = LC()?.movement?.(p);
        return `<li data-la-host><span class="ld-wlt"><b>${esc(p.text)}</b><small>${esc(p.opp ? `v ${p.opp}` : '')}${mv?.d ? ` · <span class="${mv.easier > 0 ? 'ld-up' : 'ld-dn'}">opened ${fmt(mv.from)}</span>` : ''}</small></span>
          ${g.length ? `<span class="kit-hr ${Kit()?.tone?.(h / g.length) || ''}" role="img" aria-label="Last 10: ${pc(h / g.length)}, ${h} of ${g.length}"><small aria-hidden="true">L10</small><b aria-hidden="true">${pc(h / g.length)}</b><span class="kit-hr-f" aria-hidden="true">${h}/${g.length}</span></span>` : ''}
          ${A().html(p, { only: ['compare', 'slip', 'link'], size: 'sm' })}</li>` }).join('')}</ul>`
      : `<p class="ld-wnone lb">${w.kind === 'prop' ? `No open ${esc(String(w.label || 'line').toLowerCase())} line tonight` : 'No open line tonight'}</p>`;
    return `<li class="card ld-wi${ch.length ? ' has-ch' : ''}">
      <div class="ld-wh">${face(w.photo || n.lines[0]?.photo, w.name)}<span class="ld-wn"><b>${esc(w.name)}</b><small>${esc([SPORT[w.sport], w.teamName || w.team, w.kind === 'prop' ? `Watching ${String(w.label || 'one line').toLowerCase()}` : 'Watching every line'].filter(Boolean).join(' · '))}</small></span>${st}
        <span class="ld-wa"><button type="button" class="lk" data-ldw="open" data-key="${esc(w.key)}">Player page</button><button type="button" class="ib ld-x" data-ldw="remove" data-key="${esc(w.key)}" aria-label="Stop watching ${esc(w.name)}${w.kind === 'prop' ? ', ' + esc(w.label || '') : ''}">${ic('x', 16)}</button></span></div>
      ${ch.length ? `<ul class="ld-ch" aria-label="Changed since your last visit">${ch.map(c => `<li class="ld-ch-${c.kind}">${ic(c.kind === 'move' ? (c.up ? 'up' : 'down') : c.kind === 'new' ? 'plus' : c.kind === 'gone' ? 'minus' : 'help', 14)}${esc(c.text)}</li>`).join('')}</ul>` : ''}
      ${lines}</li>`;
  }
  function emptyWatch() {
    const hot = (MK()?.hot?.(5) || []);
    return `<div class="card emp ld-emp">${ic('star', 28)}<b>Your watchlist is empty</b>
      <p>Star a player or a line with Watch anywhere in the Lab. Each visit, this page lists their lines tonight and what changed since you last looked: new lines, line moves and injury news.</p>
      ${hot.length ? `<div class="ld-sugg"><span class="lb">Hot lines open now</span><ul class="ld-wlines">${hot.map(p => `<li data-la-host><span class="ld-wlt"><b>${esc(p.name)}</b><small>${esc(p.text)}</small></span>${A().html(p, { only: ['watch'], size: 'sm' })}</li>`).join('')}</ul></div>` : ''}
      <button type="button" class="bt ghost" data-ldc="board">Browse the Prop Board</button></div>`;
  }

  /* =====================================================================================================
     Slip Builder (research only)
     ===================================================================================================== */
  const Sv = { el: null, api: null, fb: false, data: new Map(), mk: [], open: null };
  function slipRender(el, qs, api, fb) {
    Sv.el = el; Sv.api = api; Sv.fb = !!fb; slowGuard.slow.s = false;
    loadSlip(); drawSlip(); el.querySelector('.ld-t')?.focus({ preventScroll: true });
  }
  function loadSlip(force) {
    const legs = A().slip.list(), sports = [...new Set(legs.map(l => l.sport))];
    if (sports.length) marketsFor(sports).then(mk => { Sv.mk = mk; drawSlip() }).catch(e => flCore.flLog('labdesk', e));
    for (const l of legs) { const k = l.sport + '|' + norm(l.name), have = Sv.data.get(k); if (have && !force && have.state !== 'err') continue;
      Sv.data.set(k, { state: 'loading' }); playerLog(l.sport, l.name, force).then(d => { Sv.data.set(k, { state: 'ok', d }); drawSlip() }, e => { Sv.data.set(k, { state: 'err', msg: e.message }); drawSlip() }) }
  }
  const hitOf = (v, line, side) => v === line ? null : side === 'under' ? v < line : v > line;
  /* legs that share history: the same player, or players on the same team (their games fall on the same nights).
     For each group: the nights every leg in it has a game, and how often all of them hit on those nights. */
  function groups(legs) {
    const up = legs.map((_, i) => i), find = i => up[i] === i ? i : (up[i] = find(up[i]));
    const team = l => norm(l.team || l.teamName);
    for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
      const a = legs[i], b = legs[j]; if (a.sport !== b.sport) continue;
      if (norm(a.name) === norm(b.name) || (team(a) && team(a) === team(b))) up[find(j)] = find(i);
    }
    const by = new Map(); legs.forEach((l, i) => { const g = find(i); by.set(g, [...(by.get(g) || []), i]) });
    return [...by.values()];
  }
  function joint(ls) {
    // nights each leg has a game, newest first, from that player's log for that leg's stat
    const byDay = ls.map(l => new Map(l.games.map(g => [day(g.date), g])));
    const days = [...byDay[0].keys()].filter(d => d && byDay.every(m => m.has(d)));
    const rows = days.map(d => { const hs = ls.map((l, i) => hitOf(byDay[i].get(d).v, l.line, l.side)); return { d, g: byDay[0].get(d), hs, push: hs.some(h => h === null), all: hs.every(h => h === true) } }).filter(r => !r.push).slice(0, 20);
    const n = rows.length, both = rows.filter(r => r.all).length;
    const each = ls.map((_, i) => n ? rows.filter(r => r.hs[i]).length / n : null);
    const expect = each.reduce((a, b) => a * b, 1), rate = n ? both / n : null;
    const lift = n && expect > 0 ? rate / expect : null;
    return { n, both, rate, each, expect, lift, rows };
  }
  function slipState() {
    const legs = A().slip.list().map(l => {
      const st = Sv.data.get(l.sport + '|' + norm(l.name)) || { state: 'loading' };
      const mk = findMarket(Sv.mk, l.sport, l.name, l.k), games = st.d ? statGames(st.d, l.k) : (mk?.games || []).filter(g => g.v != null);
      const ws = Kit()?.windows ? Kit().windows(games, { line: l.line, side: l.side, opp: l.opp, oppAbbr: l.opp }) : [];
      return { ...l, st, mk, games, ws, key: A().slip.key(l), moved: mk && mk.line !== l.line ? mk.line : null, closed: Sv.mk.length && l.start && !mk && Date.now() > l.start };
    });
    return { legs, gs: groups(legs) };
  }
  function drawSlip() {
    const el = Sv.el; if (!el?.isConnected) return;
    const { legs, gs } = slipState(), a = document.activeElement, fid = a?.dataset?.fk;
    if (!legs.length) { el.querySelector('.ld-body').innerHTML = emptySlip(); return }
    const loading = legs.some(l => l.st.state === 'loading');
    if (loading) slowGuard('s', el, drawSlip);
    const legRow = (l, i) => {
      const w10 = l.ws[1], ws = l.ws[4];
      return `<li class="ld-leg-r" data-la-host>
        <span class="ld-leg-n num" aria-hidden="true">${i + 1}</span>${face(l.photo || l.mk?.photo, l.name)}
        <span class="ld-leg-t"><b>${esc(l.name)}</b><small>${esc([l.team, l.opp ? `v ${l.opp}` : '', l.start ? new Date(l.start).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : ''].filter(Boolean).join(' · '))}</small>
          ${l.moved != null ? `<small class="ld-dn">${ic('trend', 14)}Line is ${fmt(l.moved)} now (you added ${fmt(l.line)}) <button type="button" class="lk" data-lds="useline" data-key="${esc(l.key)}" data-line="${l.moved}" data-fk="ul${i}">Use ${fmt(l.moved)}</button></small>` : l.closed ? `<small class="ld-dn">This line is no longer open</small>` : ''}</span>
        <span class="ld-leg-m"><b>${esc(String(l.label || ''))} ${fmt(l.line)}</b><span class="ld-seg ld-seg-sm" role="radiogroup" aria-label="Side for ${esc(l.name)}">${['over', 'under'].map(s => `<button type="button" role="radio" aria-checked="${l.side === s}" data-lds="side" data-key="${esc(l.key)}" data-side="${s}" data-fk="sd${i}${s}">${l.yes ? (s === 'over' ? 'Yes' : 'No') : s === 'over' ? 'Over' : 'Under'}</button>`).join('')}</span></span>
        <span class="ld-leg-h">${l.st.state === 'loading' && !l.games.length ? '<span class="ld-skel-c" aria-hidden="true"></span>' : `${Kit()?.hr ? Kit().hr(w10, 'L10') + Kit().hr(ws, 'Season') : ''}`}</span>
        <button type="button" class="ib ld-x" data-lds="remove" data-key="${esc(l.key)}" aria-label="Remove ${esc(l.name)}, ${esc(l.label || '')} from the slip">${ic('x', 16)}</button></li>`;
    };
    const multi = gs.filter(g => g.length > 1), solo = gs.filter(g => g.length === 1);
    const groupCard = idx => {
      const ls = idx.map(i => legs[i]), ready = ls.every(l => l.games.length), samePlayer = new Set(ls.map(l => norm(l.name))).size === 1;
      const why = samePlayer ? `All ${ls.length} legs are his: they come from the same games, so they depend on each other.` : `Teammates${ls[0].team ? ` on ${esc(ls[0].team)}` : ''}: their games fall on the same nights, so their record together can be counted.`;
      if (!ready) return `<section class="card ld-jg"><h3>${samePlayer ? esc(ls[0].name) : esc(listOf(ls.map(l => l.name.split(' ').slice(-1)[0])))}</h3><p class="lb">${why}</p>${slowGuard.slow.s ? slowState('The game logs are taking longer than usual', 'data-lds="retry"') : skel(2)}</section>`;
      const J = joint(ls);
      const chip = J.n < MIN_N ? '' : J.lift == null ? '' : J.lift >= 1.2 && J.n >= 8 ? `<span class="ld-cc ld-cc-up">${ic('up', 14)}Correlation bonus ×${J.lift.toFixed(1)}</span>` : J.lift <= .8 && J.n >= 8 ? `<span class="ld-cc ld-cc-dn">${ic('down', 14)}Correlation warning ×${J.lift.toFixed(1)}</span>` : `<span class="ld-cc">No clear link</span>`;
      const say2 = J.n < MIN_N ? `Only ${J.n} shared ${J.n === 1 ? 'game' : 'games'} so far: too few to show a rate.` : J.lift >= 1.2 && J.n >= 8 ? `They hit together more often than if they were unrelated (${pc(J.expect)} expected).` : J.lift <= .8 && J.n >= 8 ? `They hit together less often than if they were unrelated (${pc(J.expect)} expected). When one hits, the other has tended to miss.` : `About as often as if they were unrelated (${pc(J.expect)} expected).`;
      return `<section class="card ld-jg" aria-label="Shared history: ${esc(ls.map(l => l.name).join(', '))}">
        <div class="ld-jh"><h3>${samePlayer ? esc(ls[0].name) : esc(listOf(ls.map(l => l.name.split(' ').slice(-1)[0])))}</h3>${chip}</div>
        <p class="lb">${why}</p>
        <div class="ld-jn">${J.n >= MIN_N ? `<b class="num ld-big">${pc(J.rate)}</b><span>all hit in <b class="num">${J.both} of ${J.n}</b> shared games ${gloss('joint', 'Joint hit rate')}</span>` : `<b class="num ld-big ld-na">–</b><span><b class="num">${J.n}</b> shared ${J.n === 1 ? 'game' : 'games'} ${gloss('n', 'Sample size')}</span>`}</div>
        <p class="ld-jsay">${say2}</p>
        ${J.n ? `<ol class="ld-dots" aria-label="Shared games, oldest first: filled when every leg hit">${J.rows.slice().reverse().map(r => `<li class="${r.all ? 'on' : ''}" title="${esc(`${shortDate(r.g.date)}${r.g.oppAbbr || r.g.opp ? ' v ' + (r.g.oppAbbr || r.g.opp) : ''}: ${r.all ? 'all hit' : `${r.hs.filter(Boolean).length} of ${r.hs.length} hit`}`)}"><span class="sr-only">${esc(shortDate(r.g.date))}: ${r.all ? 'all hit' : `${r.hs.filter(Boolean).length} of ${r.hs.length} hit`}</span></li>`).join('')}</ol>` : ''}
        <p class="ld-jeach lb">${ls.map((l, i) => `${esc(l.name.split(' ').slice(-1)[0])} alone: ${J.n ? pc(J.each[i]) : '–'}`).join(' · ')}${J.n ? ' on these games' : ''}</p></section>`;
    };
    // legs from different games: no shared nights, so the honest answer is each leg's own record
    const indep = () => {
      const r10 = legs.map(l => l.ws[1] && l.ws[1].dec ? l.ws[1].hit / l.ws[1].dec : null);
      if (gs.length < 2 || r10.some(r => r == null)) return '';
      const groupRate = gs.map(idx => idx.length === 1 ? r10[idx[0]] : (() => { const J = joint(idx.map(i => legs[i])); return J.n >= MIN_N ? J.rate : null })());
      if (groupRate.some(r => r == null)) return '';
      const prod = groupRate.reduce((a, b) => a * b, 1);
      return `<section class="card ld-jg ld-ind"><h3>The whole slip</h3><p><b class="num ld-big">${pc(prod)}</b><span>if the ${gs.length} separate ${gs.length === 1 ? 'group' : 'groups'} are unrelated: each one’s past rate multiplied</span></p>
        <p class="lb">A record of the past, not a forecast. ${multi.length ? 'Groups that share games use their joint rate; the rest use the last 10 games.' : 'Each leg uses its last 10 games.'}</p></section>`;
    };
    el.querySelector('.ld-body').innerHTML = `<div class="ld-slip">
      <section class="card ld-legs" aria-labelledby="ldLegsH"><div class="ld-sec-h"><h2 id="ldLegsH">${legs.length} ${legs.length === 1 ? 'leg' : 'legs'}</h2><span class="ld-ctl-x"><button type="button" class="lk" data-lds="copy">${ic('share', 16)}Copy as text</button><button type="button" class="lk" data-lds="clear">${ic('trash', 16)}Clear slip</button></span></div>
        <ol class="ld-legl">${legs.map(legRow).join('')}</ol>
        <p class="ld-foot lb">Hit rates are counted against the line you added, on the side you chose. Pushes are left out.</p></section>
      <div class="ld-joint" aria-label="How the legs have done together">
        ${legs.length === 1 ? `<section class="card ld-jg"><h3>Add another leg</h3><p class="lb">With two or more legs, this side shows how often they have hit together. Legs from the same player or team share past games, so their joint record can be counted.</p></section>` : ''}
        ${multi.map(groupCard).join('')}${indep()}
        ${legs.length > 1 && !multi.length ? `<p class="ld-note card">${ic('help', 16)}No two legs share past games (different teams), so there is no joint record to count. Each leg’s own record is on the left.</p>` : ''}
      </div></div>`;
    if (fid) el.querySelector(`[data-fk="${CSS.escape(fid)}"]`)?.focus({ preventScroll: true });
  }
  function emptySlip() {
    return `<div class="card emp ld-emp">${ic('ticket', 28)}<b>Your slip is empty</b>
      <p>Add lines with Add to slip anywhere in the Lab. Each leg shows its hit rates, and legs from the same player or team show how often they have hit together, counted from their shared games.</p>
      <p class="lb">Research only: Floodlight doesn’t place bets or show payouts.</p>
      <button type="button" class="bt" data-ldc="board">Browse the Prop Board</button></div>`;
  }

  /* ---------- clicks, changes and submits on the three pages ---------- */
  const openPlayer = (api, a) => { if (api?.open) return api.open(a); window.flLab?.open?.({ kind: 'player', ...a }) };
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('[data-ldc],[data-ldwin],[data-ldw],[data-lds]'); if (!t || !t.closest('.ld-page')) return;
    const S = A().compare.get();
    if (t.dataset.ldwin) { C.win = +t.dataset.ldwin; return drawCompare() }
    const c = t.dataset.ldc, w = t.dataset.ldw, s = t.dataset.lds;
    if (c === 'board') { location.hash = '#/lab/explorer'; return }
    if (c === 'remove') { const name = t.dataset.name; A().compare.remove(name); delete C.lines[cmpKey(S.sport, name)]; say(`Removed ${name} from Compare.`); drawCompare(); return C.el.querySelector('#ldCmpQ')?.focus() }
    if (c === 'clear') { const was = A().compare.get(); A().compare.clear(); drawCompare(); return A().notice('Cleared Compare', { label: 'Undo', run: () => { A().compare.set(was); loadCompare(); drawCompare() } }) }
    if (c === 'pick') { A().compare.add({ sport: S.sport || 'nba', name: t.dataset.name, k: t.dataset.k }); loadCompare(); return drawCompare() }
    if (c === 'retry') { slowGuard.slow.cmp = false; loadCompare(true); return drawCompare() }
    if (c === 'open') return openPlayer(C.api, { sport: S.sport, name: t.dataset.name, stat: S.k });
    if (c === 'share') { const u = new URL(location.href); u.search = ''; u.hash = `#/lab/compare?sport=${S.sport}&stat=${encodeURIComponent(S.k)}&p=${encodeURIComponent(S.players.map(p => p.name).join('|'))}`;
      navigator.clipboard?.writeText(u.toString()).then(() => A().notice('Compare link copied'), () => A().notice('Copy this link: ' + u)); return }
    if (w === 'retry') { slowGuard.slow.w = false; Wv.err = ''; loadWatch(true); return drawWatch() }
    if (w === 'remove') { const was = A().watch.remove(t.dataset.key); drawWatch(); return A().notice(`Stopped watching ${was?.name || ''}`, { label: 'Undo', run: () => { A().watch.restore(was); drawWatch() } }) }
    if (w === 'open') { const it = A().watch.list().find(x => x.key === t.dataset.key); if (it) openPlayer(Wv.api, { sport: it.sport, name: it.name, stat: it.k, line: it.line, side: it.side }); return }
    if (s === 'retry') { slowGuard.slow.s = false; loadSlip(true); return drawSlip() }
    if (s === 'side') { A().slip.side(t.dataset.key, t.dataset.side); return drawSlip() }
    if (s === 'useline') { const l = A().slip.list().find(x => A().slip.key(x) === t.dataset.key); if (l) { A().slip.remove(l.key || A().slip.key(l)); A().slip.toggle({ ...l, line: +t.dataset.line }) } return drawSlip() }
    if (s === 'remove') { const was = A().slip.remove(t.dataset.key); drawSlip(); return A().notice(`Removed ${was?.name || 'the leg'} from the slip`, { label: 'Undo', run: () => { A().slip.restore([...A().slip.list(), was]); drawSlip() } }) }
    if (s === 'clear') { const was = A().slip.clear(); drawSlip(); return A().notice(`Cleared ${was.length} ${was.length === 1 ? 'leg' : 'legs'}`, { label: 'Undo', run: () => { A().slip.restore(was); loadSlip(); drawSlip() } }) }
    if (s === 'copy') { const txt = ['Floodlight research slip (not a bet)', ...A().slip.list().map((l, i) => `${i + 1}. ${l.name}: ${l.text}`)].join('\n');
      navigator.clipboard?.writeText(txt).then(() => A().notice('Slip copied as text'), () => A().notice('Copying was blocked by the browser')); return }
  });
  document.addEventListener('change', ev => {
    const t = ev.target; if (!t.closest?.('.ld-page')) return;
    if (t.dataset.ldc === 'sport') { const S = A().compare.get(); if (S.players.length && t.value !== S.sport) { const was = S; A().compare.set({ sport: t.value, k: '', players: [] }); A().notice(`Started a new ${SPORT[t.value]} compare`, { label: 'Undo', run: () => { A().compare.set(was); loadCompare(); drawCompare() } }) } else A().compare.set({ sport: t.value, k: '' }); loadCompare(); return drawCompare() }
    if (t.dataset.ldc === 'stat') { A().compare.set({ k: t.value }); C.lines = {}; return drawCompare() }
    if (t.dataset.ldline != null) { const S = A().compare.get(), v = t.value === '' ? null : +t.value; if (v == null || isNaN(v)) delete C.lines[cmpKey(S.sport, t.dataset.ldline)]; else C.lines[cmpKey(S.sport, t.dataset.ldline)] = v; return drawCompare() }
  });
  document.addEventListener('submit', ev => {
    const f = ev.target; if (!f.closest?.('.ld-page')) return;
    if (f.dataset.ldc === 'add') { ev.preventDefault(); const q = f.querySelector('#ldCmpQ'), name = q.value.trim(); if (!name) return q.focus();
      const S = A().compare.get(), sport = S.sport || C.el.querySelector('#ldCmpSport')?.value || 'nba', mk = namesIn(sport).find(p => norm(p.name) === norm(name));
      const r = A().compare.add(mk ? { ...mk, k: S.k || mk.k } : { sport, name, k: S.k }); if (r === 'full') A().notice('Compare holds 4 players. Remove one to add another.');
      q.value = ''; loadCompare(); drawCompare(); say(r === 'there' ? `${name} is already in Compare.` : `Added ${mk?.name || name}.`); C.el.querySelector('#ldCmpQ')?.focus(); return }
    if (f.dataset.ldw === 'add') { ev.preventDefault(); const q = f.querySelector('#ldWQ'), name = q.value.trim(), sport = f.querySelector('#ldWS').value; if (!name) return q.focus();
      const mk = (Wv.mk || []).find(p => p.sport === sport && norm(p.name) === norm(name)) || (Wv.mk || []).find(p => norm(p.name) === norm(name));
      const it = mk ? { sport: mk.sport, name: mk.name, team: mk.team, teamName: mk.teamName, photo: mk.photo } : { sport, name };
      if (!A().watch.has(it, 'player')) A().watch.toggle(it, 'player'); q.value = ''; Wv.base.set(A().watch.key(it, 'player'), null); loadWatch(); drawWatch(); say(`Watching ${it.name}.`); Wv.el.querySelector('#ldWQ')?.focus() }
  });
  // anything kept changes elsewhere (a quick action, another tab's sign-in): the page on screen follows
  document.addEventListener('fl:labstash', ev => { const w = ev.detail?.what;
    if (w === 'compare' && C.el?.isConnected && C.el.offsetParent) { loadCompare(); drawCompare() }
    if (w === 'slip' && Sv.el?.isConnected && Sv.el.offsetParent) { loadSlip(); drawSlip() }
    if (w === 'watch' && Wv.el?.isConnected && Wv.el.offsetParent && !drawWatch.busy) { drawWatch.busy = true; drawWatch(); drawWatch.busy = false } });
  document.addEventListener('fl:markets', ev => { if (ev.detail?.reason === 'load') return;
    if (C.el?.offsetParent) { C.mk = (C.mk.length ? [...new Set(C.mk.map(p => p.sport))] : []).flatMap(openNow); drawCompare() }
    if (Sv.el?.offsetParent) { Sv.mk = [...new Set(A().slip.list().map(l => l.sport))].flatMap(openNow); drawSlip() } });
  document.addEventListener('fl:injuries', () => { if (Wv.el?.offsetParent && Wv.mk) drawWatch() });

  /* ---------- the three pages, in the Lab's registry (or on their own until it exists) ---------- */
  const PAGES = {
    compare: { title: 'Compare', sub: 'Up to 4 players on one stat, side by side. Every number is counted from their game logs, against each player’s own line.', render: compareRender, tile: { line: 'Players side by side on one stat', icon: 'compare' },
      count: () => { const n = A().compare.get().players.length; return { n, label: n === 1 ? 'player picked' : 'players picked' } } },
    watchlist: { title: 'Watchlist', sub: 'Players and lines you starred: tonight’s lines and what changed since your last visit.', render: watchRender, tile: { line: 'What moved for the players you follow', icon: 'star' },
      count: ctx => { const ws = A().watch.list(), mk = ctx?.markets || openNow(); const n = ws.filter(w => mk.some(p => p.sport === w.sport && norm(p.name) === norm(w.name))).length; return ws.length ? { n, label: n === 1 ? 'with a line tonight' : 'with lines tonight' } : { n: 0, label: 'watched' } } },
    slip: { title: 'Slip Builder', sub: 'Research only. See how your legs have done, alone and together, counted from their shared games. Floodlight doesn’t place bets.', render: slipRender, tile: { line: 'Check legs together before you commit', icon: 'ticket' },
      count: () => { const n = A().slip.list().length; return { n, label: n === 1 ? 'leg' : 'legs' } } },
  };
  const frame = (el, key, fb) => { el.innerHTML = `<div class="ld-page ld-p-${key}">${head(PAGES[key].title, esc(PAGES[key].sub), key, fb)}<div class="ld-body"></div></div>`; return el.querySelector('.ld-page') };
  if (window.flLabSub?.add) {
    for (const [key, P] of Object.entries(PAGES)) window.flLabSub.add(key, { title: P.title, tile: P.tile, count: P.count, render(el, qs, api) { P.render(frame(el, key, false), qs, api, false) } });
  } else {
    /* before the Lab's registry: the same pages as pages of their own. #/lab/compare first opens the Lab (pages.js and
       routes.js send it there); this takes over at once and keeps the address. */
    const NAME = { compare: 'labcompare', watchlist: 'labwatch', slip: 'labslip' };
    for (const [key, P] of Object.entries(PAGES)) window.flPages?.add(NAME[key], { title: P.title, fresh: true,
      render(el) { el.classList.add('ld-host') }, onShow(el, arg) {
        if (window.flAccess && !window.flAccess.has('lab')) return window.flPages.show('noaccess', 'lab', { fromHash: true });
        const qs = String(location.hash.split('?')[1] || ''); P.render(frame(el, key, true), qs, null, true); document.title = P.title + ' · Floodlight' } });
    document.addEventListener('fl:page', ev => {
      const d = ev.detail || {}; if (d.name !== 'lab') return;
      const sub = String(d.arg || '').split('?')[0]; if (!NAME[sub]) return;
      const want = location.hash; window.flPages.show(NAME[sub], undefined, { fromHash: true });
      if (location.hash !== want) try { history.replaceState(history.state, '', location.pathname + location.search + want) } catch (e) { flCore.flLog('labdesk', e) }
    });
    // the address a page of our own shows: #/lab/compare, never #/labcompare
    document.addEventListener('fl:page', ev => { const n = ev.detail?.name, k = Object.keys(NAME).find(x => NAME[x] === n); if (k && !location.hash.startsWith('#/lab/' + k)) try { history.replaceState(history.state, '', location.pathname + location.search + '#/lab/' + k) } catch (e) { flCore.flLog('labdesk', e) } });
    if (/^#\/lab\/(compare|watchlist|slip)\b/.test(location.hash) && window.flPages?.current?.() === 'lab') { const sub = /^#\/lab\/(\w+)/.exec(location.hash)[1]; window.flPages.show(NAME[sub], undefined, { fromHash: true }) }
  }
  window.flLabDesk = { PAGES, joint, groups, readOf };
})();
