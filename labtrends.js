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
  const bars = (games, line, side, o = {}) => K().spark({ games, line, side, n: o.n || 10, w: o.w || 120, h: 34, hi: o.hi, values: true });   // the kit's sparkline (docs/components.md)
  const tone = r => K()?.tone ? K().tone(r) : '';
  const hitBig = (rec, side, line, extra = '') => `<span class="lt-hit ${tone(rec.rate)}" title="${esc(`${side === 'under' ? 'Under' : 'Over'} ${fmt(line)} in ${rec.hit} of the ${rec.dec} games that didn’t land on the line${rec.push ? ` (${rec.push} landed on it)` : ''}. Sample: ${gamesWord(rec.n)}.${extra}`)}"><b>${pc(rec.rate)}</b><small>${rec.hit} of ${rec.dec}</small></span>`;

  /* ---------- the shared frame of the three pages ---------- */
  const SUBS = { trends: 'Find players on a run, in plain words. Every result shows the games it rests on.', streaks: 'Hit and miss streaks against tonight’s lines, longest first.',
    matchups: 'Defense vs position: how much each team allows to each position, ranked. Soft spots tonight first.', splits: 'One player, one stat: home and away, rest, the opponent and the last 5, 10 and 20 games, against the line.' };
  const V = { sport: store.get('fl.ltSport', 'nba'), host: null, page: null, api: null, t0: 0, slowT: 0 };
  function frame(page, inner, m) {
    const sp = V.sport;
    return `<header class="pg-head lt-head"><div><p class="lb lt-eyebrow">The Lab</p><h1 class="pg-title" id="ltH" tabindex="-1">${esc(PAGES.find(p => p[0] === page)[1])}</h1>
        <p class="pg-sub">${SUBS[page]}</p></div>
        <div class="pg-acts"><button type="button" class="bt ghost sm" data-lt="copy">${ic('share', 16)}Copy link</button></div></header>
      <nav class="lt-nav" aria-label="Lab research pages">${PAGES.map(([k, l, i]) => `<a class="lt-navi" href="#/lab/${k}${k === page ? '' : `?sport=${sp}`}"${k === page ? ' aria-current="page"' : ''}>${ic(i, 16)}${l}</a>`).join('')}</nav>
      <div class="lt-sports" role="radiogroup" aria-label="Sport">${SPORTS.map(([k, l, i]) => `<button type="button" class="cx sm lt-sp" role="radio" aria-checked="${k === sp}" tabindex="${k === sp ? 0 : -1}" data-ltsport="${k}">${ic(i, 16)}${l}</button>`).join('')}</div>
      ${slateNote(m)}${inner}
      <p class="lb lt-foot">Counted from each player’s recent games against the line posted today. Hit rates describe the past, not the next game. Bet only what you can afford to lose.</p>
      <p class="sr-only" role="status" aria-live="polite" id="ltSay"></p>`;
  }
  const say = t => { const s = document.getElementById('ltSay'); if (s) { s.textContent = ''; setTimeout(() => { s.textContent = t }, 30) } };
  // the pool's state for the page: null while it loads (skeleton for 8 s, then a slow state), an error, or the model
  function pool(redraw) {
    const m = window.flPool.get(V.sport); if (m) { V.t0 = 0; return { m } }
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
  const Q0 = { stat: '', side: 'over', need: 8, of: 10, line: 'posted', who: 'all', venue: '', vs: '', rest: '', after: '', min: '', mate: '', mateMode: 'without', minN: '' };
  const TR = { q: { ...Q0 }, open: new Set(), shown: 30 };
  function statsWithLines(m) { const c = new Map(); for (const p of m.players) for (const l of p.lines) if (l.open) c.set(l.k, (c.get(l.k) || 0) + 1); return m.cols.filter(k => c.has(k)).map(k => [k, statName(m, k), c.get(k)]) }
  function sel(name, label, opts, val, cls = '') { return `<label class="lt-sel ${cls}"><span class="sr-only">${esc(label)}</span><select class="inp" data-tq="${name}" aria-label="${esc(label)}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` }
  function trendsPage(el) {
    const st = pool(() => trendsPage(el)), m = st.m;
    const q = TR.q, stats = m ? statsWithLines(m) : [];
    if (m && !stats.some(s => s[0] === q.stat)) q.stat = stats.sort((a, b) => b[2] - a[2])[0]?.[0] || '';
    const custom = q.line !== 'posted';
    const groups = T().groups(V.sport).filter(g => g[0] !== 'ALL'), teams = m ? [...new Set(m.players.map(p => p.team).filter(Boolean))].sort() : [];
    const opps = m ? [...new Set(m.players.flatMap(p => p.all.map(g => g.opp)).filter(Boolean))].sort() : [];
    const mates = m ? m.players.filter(p => p.team).map(p => p.name).sort() : [];
    const nums = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, String(a + i)]);
    const builder = !m ? '' : `<section class="card lt-q" aria-labelledby="ltQh"><h2 class="lt-qh" id="ltQh">Build a trend</h2>
      <p class="lt-sent">${sel('who', 'Which players', [['all', 'All players'], ...groups.map(g => [g[0], g[1]]), ...teams.map(t => [t, `${t} players`])], q.who)}
        <span>who went</span>${sel('side', 'Over or under', [['over', 'over'], ['under', 'under']], q.side, 'is-side')}
        ${sel('line', 'Which line', [['posted', 'their line in'], ['custom', 'a line of']], custom ? 'custom' : 'posted')}
        ${custom ? `<label class="lt-num"><span class="sr-only">Line</span><input class="inp" type="number" inputmode="decimal" step="0.5" min="0" name="line" autocomplete="off" data-tq="lineval" value="${esc(q.line)}" aria-label="Line"></label>` : ''}
        ${sel('stat', 'Stat', stats.map(([k, l, n]) => [k, `${l.toLowerCase()}`]), q.stat, 'is-stat')}
        <span>in</span>${sel('need', 'Games cleared', nums(1, +q.of), q.need, 'is-n')}<span>of their last</span>${sel('of', 'Out of the last', [[3, '3'], [5, '5'], [6, '6'], [8, '8'], [10, '10'], [12, '12'], [15, '15'], [20, '20']], q.of, 'is-n')}<span>games</span></p>
      <fieldset class="lt-filt"><legend class="lb">Narrow the games</legend>
        ${sel('venue', 'Home or away', [['', 'Home and away'], ['home', 'Home only'], ['away', 'Away only']], q.venue)}
        ${sel('vs', 'Opponent', [['', 'Any opponent'], ['tonight', m?.slate ? `Opponent ${night(m)}` : 'Tonight’s opponent'], ...opps.map(o => [o, `vs ${o}`])], q.vs)}
        ${sel('rest', 'Rest days', [['', 'Any rest'], ['0', 'Back-to-back'], ['1', '1 day of rest'], ['2+', '2+ days of rest']], q.rest)}
        ${T().hasResults(m) ? sel('after', 'After a win or loss', [['', 'After any result'], ['L', 'After a loss'], ['W', 'After a win']], q.after) : ''}
        ${T().hasMinutes(m) ? `<label class="lt-num lt-mins"><span>Minutes at least</span><input class="inp" type="number" inputmode="numeric" min="0" max="60" step="1" name="minutes" autocomplete="off" data-tq="min" value="${esc(q.min)}" placeholder="any"></label>` : ''}
        ${mates.length ? `${sel('mateMode', 'With or without', [['without', 'Without'], ['with', 'With']], q.mateMode)}${sel('mate', 'Teammate', [['', 'any teammate'], ...mates.map(n => [n, n])], q.mate, 'is-mate')}` : ''}
        ${sel('minN', 'Minimum games', [['', 'At least 5 games'], ['8', 'At least 8 games'], ['10', 'At least 10 games'], ['15', 'At least 15 games'], ['20', 'At least 20 games']], q.minN || '')}
        <button type="button" class="lk lt-reset" data-lt="reset">Reset</button></fieldset>
      ${q.mate ? `<p class="kit-meta lt-note">With or without ${esc(q.mate)} counts only ${esc(q.mate)}’s teammates, and only games inside ${esc(q.mate)}’s own record.</p>` : ''}</section>`;
    const starters = m ? T().starters(m) : [];
    const startHtml = starters.length ? `<section class="lt-start" aria-labelledby="ltSh"><h2 class="lb" id="ltSh">Starter trends</h2><div class="lt-chips">${starters.map(([l, sq], i) => `<button type="button" class="cx sm" data-ltstart="${i}">${esc(l)}</button>`).join('')}</div></section>` : '';
    let res = '';
    if (!m) res = waiting(st, 'today’s trends');
    else if (!stats.length) res = empty('No lines posted for this sport right now', 'Trends need a line to measure against. Lines usually appear the morning of game day.');
    else {
      const out = T().find(m, q), shown = out.slice(0, TR.shown), sname = statName(m, q.stat);
      const head = `<div class="lt-rh"><h2 class="lt-count" id="ltRc">${out.length ? `${out.length} ${out.length === 1 ? 'player matches' : 'players match'}` : 'No players match'}</h2><p class="kit-meta">out of ${out.considered} ${out.considered === 1 ? 'player' : 'players'} with ${custom ? 'games' : `a ${esc(sname.toLowerCase())} line ${night(m)}`} · ranked by hit rate, then sample</p></div>`;
      res = head + (out.length ? `<ol class="lt-list">${shown.map((r, i) => trendRow(r, i, m)).join('')}</ol>${out.length > shown.length ? `<button type="button" class="bt ghost sm lt-more" data-lt="more">Show ${Math.min(30, out.length - shown.length)} more</button>` : ''}`
        : empty('Nothing clears that bar', `Try fewer games (for example ${Math.max(1, q.need - 2)} of ${q.of}), drop a filter, or pick another stat. Players need at least 5 matching games to be rated.`, { label: 'Loosen to 6 of 10', attrs: 'data-lt="loosen"' }));
    }
    el.innerHTML = frame('trends', `${builder}${startHtml}<section class="lt-res" aria-labelledby="${m ? 'ltRc' : 'ltH'}" aria-busy="${!m && !st.err}">${res}</section>`, m);
  }
  function trendRow(r, i, m) {
    const p = r.p, key = `${p.name}|${r.k}`, open = TR.open.has(key), start = r.lineInfo?.start || p.start, id = 'ltx' + i;
    const word = r.side === 'under' ? 'Under' : 'Over';
    return `<li class="lt-row${open ? ' is-open' : ''}"><div class="lt-rw">
      <span class="lt-rank num" aria-hidden="true">${i + 1}</span>${face(p.photo, p.name)}
      <button type="button" class="lt-who" data-ltopen="${esc(key)}" data-line="${r.line}" data-side="${r.side}"><b>${esc(p.name)}</b><span class="lt-say">${esc(T().sentence(r, statName(m, r.k), TR.q))}</span><small>${esc([p.team && p.opp ? `${p.team} vs ${p.opp}` : p.team, start ? when(start) : '', p.pos].filter(Boolean).join(' · '))}</small><span class="sr-only">, open the player page</span></button>
      <span class="lt-prop"><small>${r.posted ? lineLbl(m) : 'Your line'}</small><b>${word} ${fmt(r.line)}</b><small>${esc(statName(m, r.k))}</small></span>
      ${hitBig(r, r.side, r.line)}
      <span class="lt-avg" title="${esc(`Average ${statName(m, r.k).toLowerCase()} in these ${r.n} games, against the line`)}"><small>Avg</small><b class="num">${fmt(r.avg)}</b><small class="${r.diff > 0 ? 'is-up' : r.diff < 0 ? 'is-dn' : ''}">${sgn(r.diff)} vs line</small></span>
      <span class="lt-chart">${bars(r.games, r.line, r.side)}<small>${r.short ? `Only ${gamesWord(r.n)} match` : `n = ${r.n}`}</small></span>
      <button type="button" class="ib lt-exp" data-ltexp="${esc(key)}" aria-expanded="${open}" aria-controls="${id}" title="Splits">${ic('down', 18)}<span class="sr-only">Splits for ${esc(p.name)}</span></button></div>
      <div class="lt-x" id="${id}"${open ? '' : ' hidden'} data-ltsplit="${esc(key)}" data-line="${r.line}" data-side="${r.side}"></div></li>`;
  }

  /* ---------- Streaks ---------- */
  const SK = { stat: 'all', side: 'all', min: 4, who: 'all', shown: 30 };
  function streaksPage(el) {
    const st = pool(() => streaksPage(el)), m = st.m;
    const stats = m ? statsWithLines(m) : [], groups = T().groups(V.sport).filter(g => g[0] !== 'ALL');
    if (m && SK.stat !== 'all' && !stats.some(s => s[0] === SK.stat)) SK.stat = 'all';
    const seg = (name, label, opts, val) => `<div class="lt-seg" role="radiogroup" aria-label="${esc(label)}"><span class="lb" aria-hidden="true">${esc(label)}</span>${opts.map(([v, l]) => `<button type="button" class="cx sm" role="radio" aria-checked="${String(v) === String(val)}" data-sk="${name}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
    const bar = !m ? '' : `<section class="card lt-q lt-sq" aria-label="Filter streaks">
      ${seg('min', 'Games in a row', [[3, '3+'], [4, '4+'], [5, '5+'], [6, '6+'], [8, '8+'], [10, '10+']], SK.min)}
      ${seg('side', 'Streak', [['all', 'Hits and misses'], ['over', 'Hit streaks (overs)'], ['under', 'Miss streaks (unders)']], SK.side)}
      <div class="lt-filt is-row">${sel('stat', 'Stat', [['all', 'Every stat'], ...stats.map(([k, l]) => [k, l])], SK.stat).replace('data-tq', 'data-skq')}
      ${groups.length > 1 ? sel('who', 'Position', [['all', 'Every position'], ...groups.map(g => [g[0], g[1]])], SK.who).replace('data-tq', 'data-skq') : ''}</div></section>`;
    let res = '';
    if (!m) res = waiting(st, 'today’s streaks');
    else if (!stats.length) res = empty('No lines posted for this sport right now', 'A streak is counted against tonight’s line, so it needs one. Lines usually appear the morning of game day.');
    else {
      const out = T().streaks(m, SK), shown = out.slice(0, SK.shown);
      res = `<div class="lt-rh"><h2 class="lt-count" id="ltRc">${out.length ? `${out.length} active ${out.length === 1 ? 'streak' : 'streaks'}` : 'No streaks that long'}</h2><p class="kit-meta">of ${SK.min}+ games in a row against the line ${esc(night(m))} · longest first · bars show the last 12 games, the run in full colour</p></div>`
        + (out.length ? `<ol class="lt-list is-streaks">${shown.map((r, i) => streakRow(r, i, m)).join('')}</ol>${out.length > shown.length ? `<button type="button" class="bt ghost sm lt-more" data-lt="more">Show ${Math.min(30, out.length - shown.length)} more</button>` : ''}`
        : empty('No run that long right now', `Lower the minimum to ${Math.max(3, SK.min - 2)} games, or choose both sides.`, { label: 'Show runs of 3 or more', attrs: 'data-sk="min" data-v="3"' }));
    }
    el.innerHTML = frame('streaks', `${bar}<section class="lt-res" aria-labelledby="${m ? 'ltRc' : 'ltH'}" aria-busy="${!m && !st.err}">${res}</section>`, m);
  }
  function streakRow(r, i, m) {
    const p = r.p, word = r.side === 'under' ? 'Under' : 'Over', start = r.lineInfo?.start || p.start, key = `${p.name}|${r.k}`;
    return `<li class="lt-row"><div class="lt-rw is-streak">
      ${face(p.photo, p.name)}
      <button type="button" class="lt-who" data-ltopen="${esc(key)}" data-line="${r.line}" data-side="${r.side}"><b>${esc(p.name)}</b><small>${esc([p.team && p.opp ? `${p.team} vs ${p.opp}` : p.team, start ? when(start) : ''].filter(Boolean).join(' · '))}</small><span class="sr-only">, open the prop page</span></button>
      <span class="lt-prop"><small>${lineLbl(m)}</small><b>${word} ${fmt(r.line)}</b><small>${esc(statName(m, r.k))}</small></span>
      <span class="lt-run ${r.side === 'under' ? 'is-under' : 'is-over'}" title="${esc(`${word} ${fmt(r.line)} in each of the last ${r.n} games, out of ${r.total} on record`)}">${K().streak({ games: r.games, line: r.line, side: 'over', min: 1 })}<small>${r.side === 'under' ? 'Miss streak' : 'Hit streak'} · ${r.total} games</small></span>
      <span class="lt-l10" title="${esc(`Last 10 games: ${word.toLowerCase()} ${fmt(r.line)} in ${r.l10.hit} of ${r.l10.dec}`)}">${K().hr({ label: 'Last 10', short: 'L10', hit: r.l10.hit, dec: r.l10.dec, n: r.l10.n, push: r.l10.push, rate: r.l10.rate })}</span>
      <span class="lt-chart">${bars(r.games, r.line, r.side, { n: 12, hi: r.n, w: 150 })}</span></div></li>`;
  }

  /* ---------- Matchups (defense vs position) ---------- */
  const MU = { stat: '', tonight: true, cell: '' };
  const DVP_PREF = { nba: ['pts', 'reb', 'ast', '3pm', 'pra'], wnba: ['pts', 'reb', 'ast', '3pm', 'pra'], nfl: ['pyd', 'ryd', 'reyd', 'rec', 'td'], nhl: ['sog', 'pts', 'goals', 'sv'], mlb: ['pk', 'h', 'tb', 'hrr', 'pha'], soccer: ['shots', 'sot', 'goals', 'ga'] };
  function heat(c) {
    if (!c || !c.rank) return '';
    const t = c.of > 1 ? (c.rank - 1) / (c.of - 1) : .5, soft = t < .5, a = Math.round(Math.abs(.5 - t) * 2 * 42);
    return a < 4 ? '' : `--lt-heat:color-mix(in oklab,var(${soft ? '--k-hit' : '--k-miss'}) ${a}%,transparent)`;
  }
  function matchupsPage(el) {
    const st = pool(() => matchupsPage(el)), m = st.m;
    const cols = m ? m.cols.filter(k => m.players.some(p => p.all.some(g => g.v[k] != null))) : [];
    if (m && !cols.includes(MU.stat)) MU.stat = (DVP_PREF[V.sport] || []).find(k => cols.includes(k)) || cols[0] || '';
    const tonightOpp = m ? new Set(m.players.map(p => p.opp).filter(Boolean)) : new Set();
    const bar = !m ? '' : `<section class="card lt-q lt-sq" aria-label="Choose a stat"><div class="lt-filt is-row">
      <label class="lt-sel is-stat"><span class="lb">Stat allowed</span><select class="inp" data-muq="stat">${cols.map(k => `<option value="${esc(k)}"${k === MU.stat ? ' selected' : ''}>${esc(statName(m, k))}</option>`).join('')}</select></label>
      <label class="lt-check"><input type="checkbox" data-muq="tonight"${MU.tonight ? ' checked' : ''}${tonightOpp.size ? '' : ' disabled'}><span>${m?.slate ? `Opponents ${esc(night(m))} only` : 'Tonight’s opponents only'}${tonightOpp.size ? ` (${tonightOpp.size})` : ''}</span></label></div></section>`;
    let res = '';
    if (!m) res = waiting(st, 'the matchups');
    else if (!cols.length || !m.players.length) res = empty('No game logs for this sport right now', 'Matchups are counted from the recent games of players with lines today. None are posted yet.');
    else {
      const d = window.flMatchups.table(V.sport, MU.stat), name = statName(m, MU.stat), lower = name.toLowerCase(), gs = d.groups, all = gs.length > 1;
      const keys = all ? [...gs.map(g => g.key), '*'] : [gs[0].key];
      const label = k => k === '*' ? 'All positions' : gs.find(g => g.key === k)?.label || k;
      const rows = d.teams.filter(t => !MU.tonight || !tonightOpp.size || tonightOpp.has(t.team));
      const facing = team => m.players.filter(p => p.opp === team).map(p => p.team).find(Boolean) || '';
      // the softest spots tonight with props they touch
      const soft = [];
      for (const t of d.teams) if (tonightOpp.has(t.team)) for (const k of keys) { const c = t.cells[k]; if (!c?.rank || c.rank > Math.max(3, Math.round(c.of / 6))) continue; if (all && k === '*') continue;
        const aff = T().affected(m, t.team, k, MU.stat); if (aff.length) soft.push({ t, k, c, aff }) }
      soft.sort((a, b) => a.c.rank - b.c.rank || b.c.diff - a.c.diff);
      const softHtml = soft.length ? `<section class="lt-soft" aria-labelledby="ltSoftH"><h2 class="lt-count" id="ltSoftH">Soft spots ${esc(night(m))}</h2><div class="lt-softg">${soft.slice(0, 4).map(s => `
        <button type="button" class="card lt-sc" data-mucell="${esc(s.t.team)}|${esc(s.k)}"><span class="lt-sc-r num">${T().ord(s.c.rank)}</span>
          <span class="lt-sc-t"><b>${esc(s.t.team)} allows the ${s.c.rank === 1 ? 'most' : `${T().ord(s.c.rank)}-most`} ${esc(lower)} to ${esc(label(s.k).toLowerCase())}</b>
          <small>${sgn(s.c.diff)} above those players’ own average · ${s.c.n} games, ${s.c.players} players</small>
          <small class="lt-sc-p">${s.aff.slice(0, 3).map(a => esc(a.p.name)).join(', ')}${s.aff.length > 3 ? ` +${s.aff.length - 3}` : ''} ${m.slate ? 'faced' : s.aff.length === 1 ? 'faces' : 'face'} them ${esc(night(m))}</small></span></button>`).join('')}</div></section>` : '';
      const cellBtn = (t, k) => { const c = t.cells[k], sel = MU.cell === `${t.team}|${k}`;
        if (!c) return `<td class="lt-hc is-none"><span aria-label="No games">–</span></td>`;
        if (!c.rank) return `<td class="lt-hc is-few"><span tabindex="0" data-lttip="${esc(`${t.team} against ${label(k).toLowerCase()}: n = ${c.n} ${c.n === 1 ? 'game' : 'games'}, too few to rank (5 needed)`)}" aria-label="${c.n} games, too few to rank">n${c.n}</span></td>`;
        const aria = `${t.team} against ${label(k).toLowerCase()}: ${fmt(c.avg)} ${lower} a game, ${sgn(c.diff)} against those players’ own average. ${c.rank === 1 ? 'The most' : `${T().ord(c.rank)}-most`} of ${c.of}. ${c.n} games, ${c.players} players.`;
        return `<td class="lt-hc" style="${heat(c)}"><button type="button" class="lt-cell${sel ? ' on' : ''}" data-mucell="${esc(t.team)}|${esc(k)}" aria-pressed="${sel}" aria-label="${esc(aria)}" data-lttip="${esc(`${t.team} against ${label(k).toLowerCase()}\n${fmt(c.avg)} ${lower} a game, ${sgn(c.diff)} vs their own average\nRank ${c.rank} of ${c.of} · n = ${c.n} games, ${c.players} players`)}"><b class="num">${c.rank}</b><small class="num">${sgn(c.diff)}</small></button></td>` };
      const table = `<div class="lt-hw"><table class="kit-table lt-heat"><caption class="lt-cap"><span>${esc(name)} allowed, by position. Rank 1 allows the most above each player’s own average; each cell shows the rank and that difference.</span></caption>
        <thead><tr><th scope="col">Team</th>${keys.map(k => `<th scope="col" class="n">${esc(label(k))}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(t => `<tr${tonightOpp.has(t.team) ? ' class="is-tonight"' : ''}><th scope="row"><b>${esc(t.team)}</b>${tonightOpp.has(t.team) && facing(t.team) ? `<small>vs ${esc(facing(t.team))} ${esc(night(m))}</small>` : ''}</th>${keys.map(k => cellBtn(t, k)).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="lt-legend" aria-hidden="true"><span>1 · allows the most</span><i class="lt-ramp"></i><span>${Math.max(...rows.map(t => t.cells[keys[0]]?.of || 0), 0) || 30} · the least</span><span class="lt-lgx">n5 · under 5 games, not ranked</span></div>`;
      const [ct, ck] = MU.cell.split('|'), cRow = d.teams.find(t => t.team === ct), cc = cRow?.cells[ck];
      const detail = cc?.rank ? (() => { const aff = T().affected(m, ct, ck, MU.stat);
        return `<section class="card lt-det" aria-labelledby="ltDh" tabindex="-1" id="ltDet"><div class="sec-h"><h2 id="ltDh">${esc(ct)} against ${esc(label(ck).toLowerCase())}</h2><button type="button" class="ib" data-lt="closecell" aria-label="Close">${ic('x', 18)}</button></div>
          <p class="lt-det-s"><b>${cc.rank === 1 ? 'The most' : `${T().ord(cc.rank)}-most`}</b> ${esc(lower)} allowed of ${cc.of} · ${fmt(cc.avg)} a game · ${sgn(cc.diff)} against those players’ own average · ${cc.n} games by ${cc.players} players this season</p>
          ${aff.length ? `<h3 class="lb">Props ${esc(night(m))} against ${esc(ct)}</h3><ul class="lt-aff">${aff.map(a => `<li><button type="button" class="lt-affb" data-ltopen="${esc(a.p.name + '|' + a.k)}" data-line="${a.line}" data-side="over">${face(a.p.photo, a.p.name)}<span class="lt-who-t"><b>${esc(a.p.name)}</b><small>${esc([a.p.team, a.p.pos].filter(Boolean).join(' · '))}</small></span><span class="lt-prop"><b>${fmt(a.line)}</b><small>${esc(name)}</small></span>${a.l10.dec >= 5 ? `<span class="lt-hit sm ${tone(a.l10.rate)}"><b>${pc(a.l10.rate)}</b><small>over, L10 ${a.l10.hit}/${a.l10.dec}</small></span>` : '<span class="lt-hit sm"><small>Too few games</small></span>'}</button></li>`).join('')}</ul>`
            : `<p class="kit-meta">No ${esc(label(ck).toLowerCase())} with a ${esc(lower)} line face ${esc(ct)} ${esc(night(m))}.</p>`}</section>` })() : '';
      res = softHtml + detail + table;
    }
    el.innerHTML = frame('matchups', `${bar}<section class="lt-res" aria-labelledby="ltH" aria-busy="${!m && !st.err}">${res}</section>`, m);
  }

  /* ---------- Splits: one player, one stat, every split ---------- */
  const SL = { who: '', stat: '', line: '', side: 'over', mate: '' };
  function splitsPage(el) {
    const st = pool(() => splitsPage(el)), m = st.m;
    const ps = m ? m.players.slice().sort((a, b) => b.lines.filter(l => l.open).length - a.lines.filter(l => l.open).length || a.name.localeCompare(b.name)) : [];
    const p = m ? m.players.find(x => T().nm(x.name) === T().nm(SL.who)) || ps[0] : null;
    if (p) SL.who = p.name;
    const has = p ? m.cols.filter(k => p.all.some(g => g.v[k] != null)) : [], lined = p ? p.lines.filter(l => l.open).map(l => l.k) : [];
    if (p && !has.includes(SL.stat)) SL.stat = lined.find(k => has.includes(k)) || has[0] || '';
    const ol = p ? T().openLine(p, SL.stat) : null, gs = p ? T().games(p, SL.stat) : [];
    const avg = gs.length ? gs.slice(0, 10).reduce((s, g) => s + g.v, 0) / Math.min(10, gs.length) : 0;
    const line = SL.line !== '' && isFinite(+SL.line) ? +SL.line : ol ? +ol.line : Math.max(.5, Math.floor(avg) + .5);
    const lineSrc = SL.line !== '' ? 'your line' : ol ? (m.slate ? `the line ${night(m)}` : 'tonight’s line') : 'no line posted: the nearest half point to the last 10 average';
    const mates = p ? m.players.filter(x => x.team && x.team === p.team && x !== p) : [], mate = mates.find(x => x.name === SL.mate);
    const pick = (name, label, opts, val, cls = '') => sel(name, label, opts, val, cls).replace('data-tq', 'data-slq');
    const bar = !m || !p ? '' : `<section class="card lt-q lt-sq" aria-label="Choose a player and stat"><div class="lt-filt is-row lt-slq">
      <label class="lt-sel is-wide"><span class="lb">Player</span><select class="inp" data-slq="who">${ps.map(x => `<option value="${esc(x.name)}"${x === p ? ' selected' : ''}>${esc(x.name)}${x.team ? ` · ${esc(x.team)}` : ''}</option>`).join('')}</select></label>
      <label class="lt-sel"><span class="lb">Stat</span><select class="inp" data-slq="stat">${[...lined.filter(k => has.includes(k)), ...has.filter(k => !lined.includes(k))].map(k => `<option value="${esc(k)}"${k === SL.stat ? ' selected' : ''}>${esc(statName(m, k))}${lined.includes(k) ? '' : ' (no line)'}</option>`).join('')}</select></label>
      <label class="lt-num"><span class="lb">Line</span><input class="inp" type="number" inputmode="decimal" step="0.5" min="0" name="splitline" autocomplete="off" data-slq="line" value="${esc(fmt(line))}" aria-describedby="ltSlSrc"></label>
      <div class="lt-seg" role="radiogroup" aria-label="Over or under"><span class="lb" aria-hidden="true">Side</span>${[['over', 'Over'], ['under', 'Under']].map(([v, t]) => `<button type="button" class="cx sm" role="radio" aria-checked="${SL.side === v}" data-sl="side" data-v="${v}">${t}</button>`).join('')}</div>
      ${mates.length ? `<label class="lt-sel"><span class="lb">Teammate</span><select class="inp" data-slq="mate"><option value="">No teammate</option>${mates.map(x => `<option${x === mate ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}</div>
      <p class="kit-meta" id="ltSlSrc">${SL.line !== '' ? `Your line. <button type="button" class="lk" data-lt="sl-line">Back to ${ol ? 'the posted line' : 'the default'}</button>` : `Line: ${esc(lineSrc)}.`}</p></section>`;
    let res = '';
    if (!m) res = waiting(st, 'the splits');
    else if (!p) res = empty('No players to split yet', 'Splits cover the players with lines today, or the last slate. None are on record for this sport yet.');
    else if (!gs.length) res = empty(`No ${statName(m, SL.stat).toLowerCase()} on record for ${p.name}`, 'Pick another stat.');
    else {
      const name = statName(m, SL.stat), word = SL.side === 'under' ? 'Under' : 'Over', l10 = T().record(gs.slice(0, 10), line, SL.side);
      const o = { stat: name, line, side: SL.side, opp: p.opp, mate: mate ? { name: mate.name, games: mate.all } : null, mateNote: mates.length ? 'Choose a teammate above to compare the games they played with the games they missed.' : 'No teammate of this player has lines in the pool, so there is no log to compare with.' };
      const w = Math.min(760, Math.max(320, (el.clientWidth || 900) - 40));
      res = `<section class="card lt-sl" aria-labelledby="ltSlH">
        <div class="lt-slh">${face(p.photo, p.name)}<div><h2 id="ltSlH">${esc(p.name)}</h2><p class="kit-meta">${esc([p.team && p.opp ? `${p.team} vs ${p.opp} ${night(m)}` : p.team, p.pos, gamesWord(gs.length) + ' on record'].filter(Boolean).join(' · '))}</p></div>
          <span class="lt-prop"><small>${SL.line !== '' ? 'Your line' : ol ? lineLbl(m) : 'Line'}</small><b>${word} ${fmt(line)}</b><small>${esc(name)}</small></span>
          ${l10.dec >= T().MIN_N ? hitBig(l10, SL.side, line, ' Last 10 games.') : ''}
          <button type="button" class="bt ghost sm" data-ltopen="${esc(p.name + '|' + SL.stat)}" data-line="${line}" data-side="${SL.side}">Open player page</button></div>
        <div class="lt-slg"><div class="lt-slt"><h3 class="lb">Every split</h3><div class="lt-slw">${window.flSplits.table(gs, o)}</div><p class="kit-meta">Rates hidden under 5 games. Every row shows how many games it rests on.</p></div>
          <div class="lt-slc"><h3 class="lb">Last ${Math.min(20, gs.length)} games</h3>${K().chart({ games: gs, line, side: SL.side, stat: name, n: 20, w })}</div></div></section>`;
    }
    el.innerHTML = frame('splits', `${bar}<section class="lt-res" aria-labelledby="${p ? 'ltSlH' : 'ltH'}" aria-busy="${!m && !st.err}">${res}</section>`, m);
  }

  /* ---------- addresses ---------- */
  function readQs(page, qs) {
    const u = new URLSearchParams(String(qs || '')), sp = u.get('sport');
    if (sp && SPORT_OK.has(sp)) V.sport = sp;
    if (page === 'trends') { const f = T().fromQuery(qs); if ([...u.keys()].some(k => k !== 'sport')) TR.q = { ...Q0, ...f.q } }
    if (page === 'streaks') { for (const k of ['stat', 'side', 'who']) if (u.get(k)) SK[k] = u.get(k).slice(0, 12); if (u.get('min')) SK.min = Math.max(2, Math.min(20, parseInt(u.get('min')) || 4)) }
    if (page === 'matchups') { if (u.get('stat')) MU.stat = u.get('stat').slice(0, 12); if (u.has('tonight')) MU.tonight = u.get('tonight') !== '0'; MU.cell = (u.get('cell') || '').slice(0, 16) }
    if (page === 'splits') { if (u.get('player')) SL.who = u.get('player').slice(0, 60); if (u.get('stat')) SL.stat = u.get('stat').slice(0, 12); SL.side = u.get('side') === 'under' ? 'under' : 'over';
      SL.line = u.has('line') && isFinite(parseFloat(u.get('line'))) ? String(Math.max(0, parseFloat(u.get('line')))) : ''; SL.mate = (u.get('mate') || '').slice(0, 60) }
  }
  function qsOf(page) {
    if (page === 'trends') return T().toQuery(TR.q, V.sport);
    const u = new URLSearchParams({ sport: V.sport });
    if (page === 'streaks') { if (SK.stat !== 'all') u.set('stat', SK.stat); if (SK.side !== 'all') u.set('side', SK.side); if (SK.who !== 'all') u.set('who', SK.who); u.set('min', SK.min) }
    if (page === 'matchups') { if (MU.stat) u.set('stat', MU.stat); if (!MU.tonight) u.set('tonight', '0'); if (MU.cell) u.set('cell', MU.cell) }
    if (page === 'splits') { if (SL.who) u.set('player', SL.who); if (SL.stat) u.set('stat', SL.stat); if (SL.side !== 'over') u.set('side', SL.side); if (SL.line !== '') u.set('line', SL.line); if (SL.mate) u.set('mate', SL.mate) }
    return u.toString();
  }
  const DRAW = { trends: trendsPage, streaks: streaksPage, matchups: matchupsPage, splits: splitsPage };
  function redraw(keepFocus) {
    if (!V.host?.isConnected) return;
    const a = document.activeElement, sig = a && V.host.contains(a) ? [a.dataset.tq || a.dataset.skq || a.dataset.muq || a.dataset.slq || '', a.dataset.ltsport || '', a.dataset.sk ? a.dataset.sk + a.dataset.v : a.dataset.sl ? 'sl' + a.dataset.sl + a.dataset.v : '', a.dataset.mucell || '', a.dataset.ltexp || '', a.dataset.lt || ''] : null;
    DRAW[V.page](V.host); address(qsOf(V.page)); mountSplits();
    if (keepFocus !== false && sig) { const s = sig[0] ? `[data-tq="${sig[0]}"],[data-skq="${sig[0]}"],[data-muq="${sig[0]}"],[data-slq="${sig[0]}"]` : sig[1] ? `[data-ltsport="${sig[1]}"]` : sig[3] ? `[data-mucell="${CSS.escape(sig[3])}"]` : sig[4] ? `[data-ltexp="${CSS.escape(sig[4])}"]` : sig[5] ? `[data-lt="${sig[5]}"]` : '';
      const b = sig[2] ? [...V.host.querySelectorAll('[data-sk],[data-sl]')].find(x => (x.dataset.sl ? 'sl' + x.dataset.sl : x.dataset.sk) + x.dataset.v === sig[2]) : s ? V.host.querySelector(s) : null; b?.focus({ preventScroll: true }) }
  }
  function mountSplits() {
    const m = window.flPool.get(V.sport); if (!m || !window.flSplits) return;
    V.host.querySelectorAll('[data-ltsplit]:not([hidden])').forEach(box => { const [name, k] = box.dataset.ltsplit.split('|'), p = m.players.find(x => x.name === name); if (!p) return;
      window.flSplits.mount(box, { sport: V.sport, name, stat: statName(m, k), line: +box.dataset.line, side: box.dataset.side, opp: p.opp, games: T().games(p, k) }) });
  }

  /* ---------- events (one set for the three pages) ---------- */
  function onClick(e) {
    const t = e.target;
    const sp = t.closest('[data-ltsport]'); if (sp) { if (sp.dataset.ltsport === V.sport && !sp.closest('.kit-state')) return; V.sport = sp.dataset.ltsport; store.set('fl.ltSport', V.sport); V.t0 = 0; TR.open.clear(); MU.cell = ''; TR.shown = SK.shown = 30; redraw(); return say(`${SPORTS.find(s => s[0] === V.sport)[1]} selected`) }
    const st = t.closest('[data-ltstart]'); if (st) { const m = window.flPool.get(V.sport), s = T().starters(m)[+st.dataset.ltstart]; if (!s) return; TR.q = { ...Q0, ...s[1] }; TR.shown = 30; redraw(false); V.host.querySelector('#ltRc')?.scrollIntoView({ block: 'nearest' }); return say(`${s[0]}: ${V.host.querySelector('#ltRc')?.textContent || ''}`) }
    const op = t.closest('[data-ltopen]'); if (op) { const [name, k] = op.dataset.ltopen.split('|'), p = window.flPool.get(V.sport)?.players.find(x => x.name === name); return p && openProp(p, k, +op.dataset.line, op.dataset.side) }
    const ex = t.closest('[data-ltexp]'); if (ex) { const k = ex.dataset.ltexp; TR.open.has(k) ? TR.open.delete(k) : TR.open.add(k); return redraw() }
    const sk = t.closest('[data-sk]'); if (sk) { SK[sk.dataset.sk] = sk.dataset.sk === 'min' ? +sk.dataset.v : sk.dataset.v; SK.shown = 30; redraw(); return say(V.host.querySelector('#ltRc')?.textContent || '') }
    const sl = t.closest('[data-sl]'); if (sl) { SL[sl.dataset.sl] = sl.dataset.v; return redraw() }
    const mc = t.closest('[data-mucell]'); if (mc) { MU.cell = MU.cell === mc.dataset.mucell ? '' : mc.dataset.mucell; redraw(false); if (MU.cell) { const d = document.getElementById('ltDet'); d?.focus({ preventScroll: true }); d?.scrollIntoView({ block: 'nearest', behavior: K().reduced() ? 'auto' : 'smooth' }) } return }
    const a = t.closest('[data-lt]')?.dataset.lt; if (!a) return;
    if (a === 'retry') { V.err = null; V.t0 = 0; window.flPool.load(V.sport, { force: true }).catch(() => {}); return redraw() }
    if (a === 'sl-line') { SL.line = ''; return redraw() }
    if (a === 'reset') { TR.q = { ...Q0, stat: TR.q.stat }; return redraw() }
    if (a === 'loosen') { TR.q = { ...TR.q, need: 6, of: 10 }; return redraw() }
    if (a === 'more') { if (V.page === 'trends') TR.shown += 30; else SK.shown += 30; return redraw() }
    if (a === 'closecell') { const was = MU.cell; MU.cell = ''; redraw(false); return V.host.querySelector(`[data-mucell="${CSS.escape(was)}"]`)?.focus() }
    if (a === 'copy') { const url = `${location.origin}${location.pathname}#/lab/${V.page}?${qsOf(V.page)}`, b = t.closest('[data-lt]');
      const done = ok => { b.innerHTML = `${ic(ok ? 'check' : 'share', 16)}${ok ? 'Link copied' : 'Copy the address bar'}`; setTimeout(() => { if (b.isConnected) b.innerHTML = `${ic('share', 16)}Copy link` }, 2000); say(ok ? 'Link copied' : 'Copying was blocked. Copy the address from the address bar.') };
      return (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => done(true), () => done(false)) }
  }
  function onChange(e) {
    const t = e.target, k = t.dataset.tq, s = t.dataset.skq, mu = t.dataset.muq;
    if (k) { const q = TR.q;
      if (k === 'line') q.line = t.value === 'custom' ? String(T().openLine(window.flPool.get(V.sport)?.players.find(p => T().openLine(p, q.stat)) || {}, q.stat)?.line ?? 10) : 'posted';
      else if (k === 'lineval') q.line = t.value === '' ? 'posted' : String(Math.max(0, +t.value || 0));
      else if (k === 'need' || k === 'of') { q[k] = +t.value; if (q.need > q.of) q.need = q.of; if (q.minN && +q.minN > q.of) q.of = Math.min(20, +q.minN) }
      else if (k === 'minN') { q.minN = t.value ? +t.value : ''; if (q.minN && q.of < q.minN) { q.need = Math.round(q.need / q.of * q.minN); q.of = q.minN } }
      else if (k === 'min') q.min = t.value ? Math.max(0, Math.min(60, +t.value || 0)) || '' : '';
      else q[k] = t.value;
      TR.shown = 30; redraw(); return say(V.host.querySelector('#ltRc')?.textContent || '') }
    if (s) { SK[s] = t.value; SK.shown = 30; redraw(); return say(V.host.querySelector('#ltRc')?.textContent || '') }
    if (mu) { if (mu === 'stat') { MU.stat = t.value; MU.cell = '' } else MU.tonight = t.checked; return redraw() }
    const sq = t.dataset.slq;
    if (sq) { if (sq === 'who') { SL.who = t.value; SL.line = ''; SL.mate = '' } else if (sq === 'stat') { SL.stat = t.value; SL.line = '' } else if (sq === 'line') SL.line = t.value === '' ? '' : String(Math.max(0, +t.value || 0)); else SL[sq] = t.value;
      redraw(); return say(sq === 'who' ? `${SL.who}: splits` : 'Splits updated') }
  }
  // the sport pills are one radio group: the arrow keys move along them
  function onKey(e) {
    if (e.key === 'Escape') hideTip();
    const r = e.target.closest?.('[data-ltsport][role="radio"], [data-sk][role="radio"], [data-sl][role="radio"]'); if (!r || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const all = [...r.parentElement.querySelectorAll('[role="radio"]')], i = all.indexOf(r), to = all[(i + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1) + all.length) % all.length];
    e.preventDefault(); to.click();
  }
  function render(page) {
    return (el, qs, api) => {
      V.page = page; V.api = api || null; readQs(page, qs);
      if (V.host !== el) { V.host = el; el.classList.add('lt-page'); el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('keydown', onKey)
        el.addEventListener('pointerover', e => { const c = e.target.closest?.('[data-lttip]'); if (c) showTip(c) }); el.addEventListener('pointerout', e => { const c = e.target.closest?.('[data-lttip]'); if (c && !c.contains(e.relatedTarget)) hideTip() });
        el.addEventListener('focusin', e => { const c = e.target.closest?.('[data-lttip]'); if (c && c.matches(':focus-visible')) showTip(c); else hideTip() }); el.addEventListener('focusout', hideTip) }
      redraw(false);
      setTimeout(() => el.querySelector('#ltH')?.focus({ preventScroll: true }), 60);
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
  for (const [k, d] of Object.entries(DEFS)) window.flLabSub.add(k, d);
  if (window.flLabSub.sync) { window.flLabSub.sync(); document.addEventListener('DOMContentLoaded', () => setTimeout(window.flLabSub.sync, 0)) }
  window.flLabTrends = { DEFS, bars, state: { V, TR, SK, MU } };
})();
