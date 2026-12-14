/* Floodlight · Predictions, the Games board: every game our model has a forecast for, grouped by sport and league.
   One row a game: kickoff or state, the two teams, our pick, our chance against the market's as a pair of bars, the
   edge in points, the confidence tag and, once it is over, the graded result. A row opens a drawer with the facts
   behind the number. Nothing here is computed afresh: the forecast is forecaster.py's (/api/forecast/list, read by
   predictions.js), the details its saved readings (/api/forecast/get), the result the record's (record.py, through
   history.js) and the live score the scoreboard's (home.js flHub). A fact we do not have is left out, never filled in.
   window.flPredBoard = { html(), draw(), open(key), close(), rows() } */
(() => {
  const { esc, pct } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const SPORTS = [['soccer', 'Soccer'], ['nfl', 'NFL'], ['nba', 'NBA'], ['cfb', 'College football'], ['wnba', 'WNBA'], ['ufl', 'UFL']];
  const SPORT_NAME = Object.fromEntries(SPORTS);
  const SPORT_IC = { soccer: 'soccer', nfl: 'football', ufl: 'football', cfb: 'cfb', nba: 'basketball', wnba: 'basketball' };
  /* bigger leagues first: the continental cups, the five big European leagues, then the rest */
  const SOCCER_LG = [['uefa.champions', 'Champions League'], ['eng.1', 'Premier League'], ['esp.1', 'LaLiga'], ['ita.1', 'Serie A'], ['ger.1', 'Bundesliga'], ['fra.1', 'Ligue 1'],
    ['uefa.europa', 'Europa League'], ['uefa.europa.conf', 'Conference League'], ['usa.1', 'MLS'], ['ned.1', 'Eredivisie'], ['por.1', 'Primeira Liga'], ['eng.2', 'Championship'],
    ['sco.1', 'Scottish Premiership'], ['mex.1', 'Liga MX'], ['isr.1', 'Israeli Premier League']];
  const LG_NAME = { ...Object.fromEntries(SOCCER_LG), nfl: 'NFL', fbs: 'FBS', fcs: 'FCS', d2: 'Division II', d3: 'Division III', ufl: 'UFL', nba: 'NBA', wnba: 'WNBA' };
  const lgRank = lg => { const i = SOCCER_LG.findIndex(x => x[0] === lg); return i < 0 ? 99 : i };
  const sportOf = m => m.sport === 'soccer' ? 'soccer' : ['nfl', 'nba', 'wnba', 'ufl'].includes(m.lg) ? m.lg : 'cfb';
  const CONF = [['all', 'Any'], ['Strong', 'Strong'], ['Lean', 'Lean'], ['Toss-up', 'Toss-up']];
  const EDGE = [[-99, 'Any'], [0, 'Positive'], [3, '+3 or more'], [5, '+5 or more']];
  const SORT = [['ko', 'Kickoff'], ['edge', 'Biggest edge'], ['ours', 'Our chance']];
  const DAYS = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'Next 7 days']];
  const B = { ...{ day: 'today', sport: 'all', conf: 'all', edge: -99, sort: 'ko' }, ...(store.get('fl.pbF', {}) || {}), open: null, from: null, ev: new Map(), auto: false, picked: false };
  const save = () => store.set('fl.pbF', { sport: B.sport, conf: B.conf, edge: B.edge, sort: B.sort });

  /* ---------- the rows ---------- */
  const P = () => window.flPredictions?.state || {};
  const recOf = key => (window.flHistory?.state?.rows || []).find(e => e.key === key) || null;
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  function hubOf(m) {
    const gs = window.flHub?.games?.() || [], g = gs.find(x => x.id === String(m.id)); if (!g) return null;
    // which side is home: the scoreboard lists soccer home first and US sports away first; the names decide when they can
    const nameIs = (t, n) => [t.name, t.full, t.ab].some(x => x && (norm(x) === norm(n) || norm(n).includes(norm(x)) || norm(x).includes(norm(n))));
    const homeA = nameIs(g.a, m.home) || nameIs(g.b, m.away) ? true : nameIs(g.b, m.home) || nameIs(g.a, m.away) ? false : g.sport === 'soccer';
    return { g, home: homeA ? g.a : g.b, away: homeA ? g.b : g.a };
  }
  function row(m, now) {
    const r = recOf(m.key), hub = hubOf(m), ko = m.ko * 1000, ours = m.probs?.[m.pick] ?? m.top, mkt = m.market?.[m.pick] ?? null;
    // the model on its own for the pick (the list's "model", soccer {home, draw, away} or {pH}); on a priced soccer or NBA
    // game the published chance is the market's own (market blend, mix 0), and then the row says Market first (Dec 9, msg-19)
    const md = m.model, model = !md ? null : typeof md[m.pick] === 'number' ? md[m.pick] : typeof md.pH === 'number' && m.pick !== 'draw' ? (m.pick === 'home' ? md.pH : 1 - md.pH) : null;
    const mktLed = mkt != null && model != null && Math.abs(ours - mkt) < .001 && pct(model) !== pct(ours);   // equal within 0.001, as the Model thread publishes it
    const st = r?.result ? 'post' : hub?.g?.state === 'post' ? 'post' : hub?.g?.state === 'in' ? 'in' : ko <= now ? (now - ko > 3.5 * 3600000 ? 'post' : 'in') : 'pre';
    const fin = Array.isArray(r?.final) ? r.final : hub && hub.g.state !== 'pre' && hub.home.score !== '' ? [hub.home.score, hub.away.score] : null;
    return { key: m.key, m, sport: sportOf(m), lg: m.lg, league: LG_NAME[m.lg] || (m.lg ? String(m.lg).toUpperCase() : ''), ko, home: m.home, away: m.away, pick: m.pick,
      pickName: m.pick === 'draw' ? 'Draw' : m[m.pick], ours, mkt, model, mktLed, edge: mkt == null ? null : pct(ours) - pct(mkt), conf: m.conf || '', st, fin,
      result: r?.result || null, rec: r, clock: hub?.g?.state === 'in' ? hub.g.clock : '', logo: { home: hub?.home?.logo || '', away: hub?.away?.logo || '' }, hub: hub?.g || null };
  }
  const dayStart = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return +x };
  function inDay(r, day, now) {
    const t0 = dayStart(), t1 = t0 + 864e5;
    if (day === 'today') return (r.ko >= t0 && r.ko < t1) || r.st === 'in';
    if (day === 'tomorrow') return r.ko >= t1 && r.ko < t1 + 864e5;
    return r.ko >= t0 && r.ko < t0 + 7 * 864e5 || r.st === 'in';
  }
  function all() { const now = Date.now(); return (P().matches || []).map(p => p.m).filter(Boolean).map(m => row(m, now)) }
  const passes = (r, o = B) => (o.sport === 'all' || r.sport === o.sport) && (o.conf === 'all' || r.conf === o.conf) && (o.edge <= -99 || (r.edge != null && r.edge >= (o.edge === 0 ? 1 : o.edge)));
  function filtered(xs, o = B) {
    const now = Date.now();
    return xs.filter(r => inDay(r, o.day, now) && passes(r, o));
  }
  /* Fewer than four games today (supervisor review, Dec 9): the next two days join the Today board, grouped by date.
     Returns those extra rows before any filter; empty when today is full enough or another day is picked. */
  const AHEAD_MIN = 4;
  function ahead(xs) {
    if (B.day !== 'today') return [];
    const now = Date.now(), today = xs.filter(r => inDay(r, 'today', now));
    if (today.length >= AHEAD_MIN) return [];
    const t1 = dayStart() + 864e5, keys = new Set(today.map(r => r.key));
    return xs.filter(r => r.ko >= t1 && r.ko < t1 + 2 * 864e5 && !keys.has(r.key));
  }
  const order = (a, b) => B.sort === 'edge' ? (b.edge ?? -99) - (a.edge ?? -99) || a.ko - b.ko : B.sort === 'ours' ? b.ours - a.ours || a.ko - b.ko : a.ko - b.ko;
  function grouped(xs) {
    const out = [];
    for (const [sp, name] of SPORTS) {
      const rs = xs.filter(r => r.sport === sp); if (!rs.length) continue;
      const lgs = [...new Set(rs.map(r => r.lg))].sort((a, b) => lgRank(a) - lgRank(b) || String(LG_NAME[a] || a).localeCompare(String(LG_NAME[b] || b)));
      out.push({ sp, name, n: rs.length, leagues: lgs.map(lg => ({ lg, name: LG_NAME[lg] || String(lg).toUpperCase(), rows: rs.filter(r => r.lg === lg).sort(order) })) });
    }
    return out;
  }

  /* ---------- pieces ---------- */
  const mono = n => { const w = String(n || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().split(/\s+/).filter(Boolean); return !w.length ? '?' : w.length === 1 ? w[0].slice(0, 3).toUpperCase() : (w[0][0] + w[1][0]).toUpperCase() };
  const crest = (logo, name) => `<span class="gb-crest">${logo ? `<img src="${esc(logo)}" alt="" width="24" height="24" loading="lazy" decoding="async" data-name="${esc(name)}">` : `<span class="gb-mono" aria-hidden="true">${esc(mono(name))}</span>`}</span>`;
  const time = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const dayName = t => { const d = (dayStart(new Date(t)) - dayStart()) / 864e5; return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) };
  const until = t => { const m = Math.round((t - Date.now()) / 60000); return m < 1 ? 'starting' : m < 60 ? `in ${m} min` : m < 24 * 60 ? `in ${Math.round(m / 60)} h` : '' };
  const signed = v => v == null ? '–' : v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : '0';
  const confTag = c => !c ? '' : `<span class="gb-conf is-${esc(c.toLowerCase().replace(/[^a-z]/g, ''))}" title="${esc(CONF_WHY[c] || '')}"><span class="gb-sig" aria-hidden="true"><i></i><i></i><i></i></span>${esc(c)}</span>`;
  const CONF_WHY = { Strong: 'Our chance for the pick is high for this sport (60%+ in soccer, 72%+ in football and basketball)', Lean: 'A real favourite, not a strong one', 'Toss-up': 'Close to even: our pick is only slightly ahead' };
  function status(r) {
    if (r.st === 'in') return `<span class="gb-st is-live"><span class="gb-dot" aria-hidden="true"></span>Live${r.clock ? `<small>${esc(r.clock)}</small>` : ''}</span>`;
    if (r.st === 'post') {
      const b = r.result === 'won' ? `<span class="gb-res is-hit">${ic('check', 12)}Hit</span>` : r.result === 'lost' ? `<span class="gb-res is-miss">${ic('x', 12) || '×'}Miss</span>` : r.result === 'push' ? '<span class="gb-res">Push</span>' : r.result === 'void' ? '<span class="gb-res">Void</span>' : '<span class="gb-res is-wait">Grading</span>';
      return `<span class="gb-st is-final">Final${b}</span>`;
    }
    return `<span class="gb-st"><b class="num">${esc(time(r.ko))}</b><small>${esc(B.day === 'today' && r.ko < dayStart() + 864e5 ? until(r.ko) : dayName(r.ko))}</small></span>`;
  }
  /* The picked side, Floodlight against the market, from the shared kit (flKit.mvm), and the team model on its own as
     one ingredient of that number: the same set of numbers as the row, the match page and the record (Dec 2026). */
  function pickMvm(r, snap, mk) {
    const side = (d, k) => !d ? null : typeof d[k] === 'number' ? d[k] : typeof d.pH === 'number' && k !== 'draw' ? (k === 'home' ? d.pH : 1 - d.pH) : null;
    const m = snap?.model, alone = side(m?.probabilities || m, r.pick) ?? r.model, fpi = r.sport !== 'soccer' && typeof snap?.fpi === 'number' ? (r.pick === 'home' ? snap.fpi : 1 - snap.fpi) : null;
    // the market's own chance published (supervisor review, Dec 9): the bars set the Floodlight model against the market,
    // and the words say the shown number is the market's
    const mktLed = r.mktLed || (alone != null && r.mkt != null && Math.abs(r.ours - r.mkt) < .001 && pct(alone) !== pct(r.ours));
    const bar = window.flKit?.mvm ? flKit.mvm(mktLed ? { ours: alone, market: r.mkt, label: 'Floodlight model' } : { ours: r.ours, market: r.mkt }) : '';
    const parts = [alone == null ? '' : `the Floodlight model on its own ${pct(alone)}%`, r.mkt == null ? '' : `the market ${pct(r.mkt)}%`, fpi == null ? '' : `ESPN’s forecast ${pct(fpi)}%`].filter(Boolean);
    const built = mktLed ? `<p class="gb-built">This is the market’s chance for ${esc(r.pickName)}. <b>Floodlight model ${pct(alone)}%</b>, ${Math.abs(pct(alone) - pct(r.mkt))} ${Math.abs(pct(alone) - pct(r.mkt)) === 1 ? 'pt' : 'pts'} ${pct(alone) > pct(r.mkt) ? 'above' : 'below'} the market.</p>`
      : alone != null && parts.length > 1 ? `<p class="gb-built">Built from ${parts.join(', ').replace(/, ([^,]*)$/, ' and $1')} for ${esc(r.pickName)}.</p>` : '';
    return bar || built ? `<div class="gb-mvm"><p class="gb-mvm-h">${esc(r.pickName)}${r.pick === 'draw' ? '' : ' to win'}</p>${bar}${built}</div>` : '';
  }
  /* Model % against Market % as two bars on one 0–100 scale; the edge is the gap between their ends */
  function duel(r, big) {
    if (r.mktLed) {
      const k = pct(r.mkt), md = pct(r.model), d = md - k;
      return `<span class="gb-duel is-mktled${big ? ' is-big' : ''}" role="img" aria-label="${esc(`Market ${k}%, the chance shown. Floodlight model ${md}%, ${Math.abs(d)} ${Math.abs(d) === 1 ? 'point' : 'points'} ${d > 0 ? 'above' : 'below'} the market.`)}">
      <span class="gb-bar is-mkt is-main"><span class="gb-bl" aria-hidden="true">Market</span><span class="gb-bt" aria-hidden="true"><span class="gb-bf" style="width:${k}%"></span></span><b class="gb-bv num" aria-hidden="true">${k}%</b></span>
      <span class="gb-bar is-ours"><span class="gb-bl" aria-hidden="true">Floodlight model</span><span class="gb-bt" aria-hidden="true"><span class="gb-bf" style="width:${md}%"></span></span><b class="gb-bv num" aria-hidden="true">${md}%</b></span></span>`;
    }
    const o = Math.round(r.ours * 100), k = r.mkt == null ? null : Math.round(r.mkt * 100);
    const say = k == null ? `Floodlight ${o}%. No two-sided market price.` : `Floodlight ${o}%, market ${k}%: ${r.edge > 0 ? `${r.edge} points above` : r.edge < 0 ? `${-r.edge} points below` : 'level with'} the market.`;
    return `<span class="gb-duel${big ? ' is-big' : ''}" role="img" aria-label="${esc(say)}">
      <span class="gb-bar is-ours"><span class="gb-bl" aria-hidden="true">Floodlight</span><span class="gb-bt" aria-hidden="true"><span class="gb-bf" style="width:${o}%"></span></span><b class="gb-bv num" aria-hidden="true">${o}%</b></span>
      <span class="gb-bar is-mkt"><span class="gb-bl" aria-hidden="true">Market</span><span class="gb-bt" aria-hidden="true">${k == null ? '' : `<span class="gb-bf" style="width:${k}%"></span>`}</span><b class="gb-bv num" aria-hidden="true">${k == null ? '–' : k + '%'}</b></span></span>`;
  }
  function edgeCell(r) {
    if (r.mktLed) { const d = pct(r.model) - pct(r.mkt); return `<span class="gb-edge is-mktled" title="The chance shown is the market’s own, so there is no edge on it. This is the Floodlight model against the market."><b class="num">${signed(d)}</b><small>model v market</small></span>` }
    if (r.edge == null) return `<span class="gb-edge is-none" title="No book posts both sides, so there is no edge to measure"><b>–</b><small>no price</small></span>`;
    return `<span class="gb-edge${r.edge > 0 ? ' is-pos' : r.edge < 0 ? ' is-neg' : ''}" title="Our chance minus the market’s, in percentage points"><b class="num">${signed(r.edge)}</b><small>pts edge</small></span>`;
  }
  function team(r, side) {
    const n = r[side], picked = r.pick === side, sc = r.fin ? (side === 'home' ? r.fin[0] : r.fin[1]) : null;
    return `<span class="gb-team${picked ? ' is-pick' : ''}">${crest(r.logo[side], n)}<span class="gb-tn">${esc(n)}</span>${sc == null || sc === '' ? '' : `<b class="gb-sc num">${esc(sc)}</b>`}</span>`;
  }
  /* v4 (the prototype's game card): league and start, the two teams, then the published win chances as one two-tone bar
     (three parts where the sport has draws) with "TEAM xx%" under it. The chances are the forecast's own (m.probs), the
     number we publish and grade; our pick, the market and the edge stay one line below and in the drawer. */
  const abbr = n => mono(n);   // the same letters as the crest beside the name
  function splitBar(r) {
    const pr = r.m.probs || {}, keys = r.sport === 'soccer' && typeof pr.draw === 'number' ? ['home', 'draw', 'away'] : ['home', 'away'];
    const v = k => typeof pr[k] === 'number' ? pr[k] : k === r.pick ? r.ours : null;
    if (keys.some(k => v(k) == null)) return '';
    const sum = keys.reduce((a, k) => a + v(k), 0) || 1, P = keys.map(k => ({ k, p: Math.round(v(k) * 100), w: v(k) / sum * 100 }));
    const nm = k => k === 'draw' ? 'Draw' : abbr(r[k]), full = k => k === 'draw' ? 'Draw' : r[k];
    return `<span class="gb-split2" aria-hidden="true">${P.map(x => `<span class="gb-sp is-${x.k}${x.k === r.pick ? ' is-pick' : ''}" style="width:${x.w.toFixed(1)}%"></span>`).join('')}</span>
      <span class="gb-splab" aria-hidden="true">${P.map(x => `<small class="is-${x.k}"><span>${esc(nm(x.k))}</span> <b class="num">${x.p}%</b></small>`).join('')}</span>
      <span class="sr-only">Win chances: ${esc(P.map(x => `${full(x.k)} ${x.p}%`).join(', '))}.</span>`;
  }
  function cmeta(r) {
    const pk = `${r.pickName}${r.pick === 'draw' ? '' : ' to win'}`;
    if (r.mktLed) { const d = pct(r.model) - pct(r.mkt); return `<span class="gb-cmeta">Pick <b>${esc(pk)}</b> · market’s chance shown · <span class="num gb-ce${d > 0 ? ' is-pos' : ''}">${signed(d)}</span> model v market</span>` }
    return `<span class="gb-cmeta">Pick <b>${esc(pk)}</b>${r.edge == null ? ' · no price' : ` · <span class="num gb-ce${r.edge > 0 ? ' is-pos' : ''}">${signed(r.edge)}</span> v market`}${r.conf ? ` · ${esc(r.conf)}` : ''}</span>`;
  }
  function gameRow(r) {
    const name = `${r.home} v ${r.away}`;
    const gap = e => e > 0 ? `${e} point${e === 1 ? '' : 's'} above` : e < 0 ? `${-e} point${e === -1 ? '' : 's'} below` : 'level with';
    const say = r.mktLed ? `Market ${pct(r.mkt)}%, the chance shown. Floodlight model ${pct(r.model)}%, ${gap(pct(r.model) - pct(r.mkt))} the market.` : r.mkt == null ? `Floodlight ${pct(r.ours)}%. No two-sided market price.` : `Floodlight ${pct(r.ours)}%, market ${pct(r.mkt)}%: ${gap(r.edge)} the market.`;
    return `<li class="gb-li"><button type="button" class="gb-row gb-card${r.st === 'post' ? ' is-post' : ''}${r.st === 'in' ? ' is-live' : ''}" data-gb="${esc(r.key)}" data-sport="${esc(r.sport)}" aria-haspopup="dialog" aria-label="${esc(`${name}. Our pick: ${r.pickName}${r.pick === 'draw' ? '' : ' to win'}, ${pct(r.ours)}%. ${say} Open the details`)}">
      <span class="gb-cin"><span class="gb-ch"><small class="gb-clg">${esc(r.league || SPORT_NAME[r.sport] || '')}</small>${status(r)}</span>
        <span class="gb-c-tm">${team(r, 'home')}${team(r, 'away')}</span></span>
      ${splitBar(r)}${cmeta(r)}</button></li>`;
  }
  // one grid in the board's order: sport, then league, then the chosen sort
  const flat = rows => grouped(rows).flatMap(g => g.leagues.flatMap(l => l.rows));

  /* ---------- the board ---------- */
  const seg = (k, label, opts, cur) => `<div class="seg gb-seg" role="radiogroup" aria-label="${esc(label)}">${opts.map(([v, l]) => `<button type="button" role="radio" aria-checked="${String(cur) === String(v)}" tabindex="${String(cur) === String(v) ? 0 : -1}" data-gbf="${k}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  const sel = (k, label, opts, cur) => `<label class="gb-sel"><span>${esc(label)}</span><select class="inp" data-gbsel="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  function toolbar(xs, extra = []) {
    const base = [...xs.filter(r => inDay(r, B.day, Date.now())), ...extra], n = sp => base.filter(r => sp === 'all' || r.sport === sp).length;
    // a sport with no games on this board has no pill (supervisor review, Dec 9: "NFL 0" read as broken); the one picked stays so it can be left
    const sports = [['all', 'All sports'], ...SPORTS.filter(([k]) => n(k) || B.sport === k)];
    return `<div class="gb-bar-top">
      ${seg('day', 'Day', DAYS.map(([k, l]) => [k, `${l} ${xs.filter(r => inDay(r, k, Date.now())).length}`]), B.day)}
      <div class="gb-ctl">${sel('conf', 'Confidence', CONF, B.conf)}${sel('edge', 'Edge', EDGE, B.edge)}${sel('sort', 'Sort', SORT, B.sort)}</div></div>
      <div class="cx-row scroll gb-sports" role="radiogroup" aria-label="Sport">${sports.map(([k, l]) => `<button type="button" class="cx sm${n(k) ? '' : ' is-zero'}" role="radio" aria-checked="${B.sport === k}" tabindex="${B.sport === k ? 0 : -1}" data-gbf="sport" data-v="${k}">${k === 'all' ? '' : ic(SPORT_IC[k], 16)}${esc(l)}<span class="gb-n num">${n(k)}</span></button>`).join('')}</div>`;
  }
  function summary(xs) {
    const priced = xs.filter(r => r.edge != null), pos = priced.filter(r => r.edge > 0), live = xs.filter(r => r.st === 'in').length, fin = xs.filter(r => r.result === 'won' || r.result === 'lost'), hit = fin.filter(r => r.result === 'won').length;
    const tile = (v, l, s) => `<div class="gb-sum-t"><b class="num">${v}</b><span>${l}</span>${s ? `<small>${s}</small>` : ''}</div>`;
    return `<div class="gb-sum" role="group" aria-label="This board in numbers">${tile(xs.length, xs.length === 1 ? 'game' : 'games', live ? `${live} live now` : '')}${tile(pos.length, 'above the market', priced.length ? `of ${priced.length} with a price` : 'no prices yet')}${tile(pos.length ? signed(Math.max(...pos.map(r => r.edge))) : '–', 'biggest edge', 'points')}${tile(fin.length ? `${hit}–${fin.length - hit}` : '–', 'graded on this board', fin.length ? 'hits–misses' : 'after the finals')}</div>`;
  }
  /* ---------- a thin day (supervisor review, Dec 9): the last three days' graded picks and the next games we have a
     forecast for. Both read what is already loaded (the record and /api/forecast/list); nothing is fetched for them. ---------- */
  const relDay = t => { const d = dayStart(new Date(t)), t0 = dayStart(); return d === t0 ? 'Today' : d === t0 - 864e5 ? 'Yesterday' : d === t0 + 864e5 ? 'Tomorrow' : new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) };
  function recent() {
    const H = window.flHistory; if (!H?.state || !H.all) return '';
    if (!H.state.rows && !H.state.props) return `<section class="gb-strip gb-recent" aria-labelledby="gb-rec-h"><h2 class="gb-sh" id="gb-rec-h">Recent results</h2><p class="lb" role="status">Loading the last three days…</p></section>`;
    const since = (dayStart() - 2 * 864e5) / 1000, now = Date.now() / 1000;
    const xs = H.all(H.state.rows, H.state.props, []).filter(e => (e.result === 'won' || e.result === 'lost') && e.t >= since && e.t <= now).sort((a, b) => b.t - a.t);
    const tally = k => { const ys = xs.filter(e => e.kind === k), w = ys.filter(e => e.result === 'won').length; return ys.length ? `<span class="gb-tally"><b class="num">${w}–${ys.length - w}</b> ${k === 'match' ? 'game picks' : 'player props'}</span>` : '' };
    const chip = e => `<li class="gb-rc ${e.result === 'won' ? 'is-w' : 'is-l'}"><span class="gb-wl" aria-hidden="true">${e.result === 'won' ? 'W' : 'L'}</span><span class="gb-rc-t"><b>${esc(e.title)}</b><small>${esc([e.actual ? (e.kind === 'match' ? e.sub : `Had ${e.actual}`) : e.sub, relDay(e.t * 1000)].filter(Boolean).join(' · '))}</small></span><span class="sr-only">${e.result === 'won' ? 'Hit' : 'Miss'}</span></li>`;
    const body = xs.length ? `<p class="gb-tallies">${tally('match')}${tally('prop')}<span class="lb">in the last three days</span></p><ul class="gb-rcs" role="list">${xs.slice(0, 8).map(chip).join('')}</ul>`
      : `<p class="lb">No picks were graded in the last three days.</p>`;
    return `<section class="gb-strip gb-recent" aria-labelledby="gb-rec-h"><div class="gb-sh-r"><h2 class="gb-sh" id="gb-rec-h">Recent results</h2><button type="button" class="lk" data-page="history">Full track record</button></div>${body}${xs.length > 8 ? `<p class="lb">${xs.length - 8} more in the track record.</p>` : ''}</section>`;
  }
  function nextUp(xs, shown) {
    const keys = new Set(shown.map(r => r.key)), ys = xs.filter(r => r.st === 'pre' && !keys.has(r.key)).sort((a, b) => a.ko - b.ko).slice(0, 6);
    if (!ys.length) return '';
    return `<section class="gb-strip gb-next" aria-labelledby="gb-next-h"><h2 class="gb-sh gb-sh-lg" id="gb-next-h">Next up <span class="lb">${ys.length === 1 ? 'the next game we have a forecast for' : `the next ${ys.length} games we have a forecast for`}</span></h2><ul class="gb-nx" role="list">${ys.map(r => `<li><button type="button" class="gb-nxb" data-gb="${esc(r.key)}" aria-haspopup="dialog">
      <span class="gb-nx-w">${ic(SPORT_IC[r.sport], 14)}${esc(r.league)} · ${esc(relDay(r.ko))} ${esc(time(r.ko))}</span><b>${esc(r.home)} v ${esc(r.away)}</b>
      <span class="gb-nx-p">Our pick <b>${esc(r.pickName)}</b> ${r.mktLed ? `<span class="num">Market ${pct(r.mkt)}%</span> <span class="lb num">Floodlight model ${pct(r.model)}%</span>` : `<span class="num">${pct(r.ours)}%</span>${r.edge != null ? ` <span class="lb num">${signed(r.edge)} v market</span>` : ''}`}</span></button></li>`).join('')}</ul></section>`;
  }
  function html() {
    const p = P(), xs = all(), wait = !p.matches && (p.loading || p.pending?.has?.('fc'));
    if (!p.matches || (!xs.length && wait)) {
      if ((wait || !p.at) && window.flSkel?.within?.('pred:games', draw) !== false) return `<div class="gb-skel" aria-busy="true"><p class="sr-only" role="status">Loading today’s games…</p><i class="skl gb-sk-bar"></i><i class="skl gb-sk-sp"></i><span class="gb-sk-grid">${'<i class="skl gb-skc"></i>'.repeat(8)}</span></div>`;   // the board's own shape, so nothing jumps when it fills (CLS)
      if (p.fcError) return window.flKit?.state ? flKit.state({ kind: 'error', title: 'The forecasts didn’t load', body: 'Our server didn’t answer in time. Nothing is lost: every forecast is kept on the server.', action: { label: 'Try again', attrs: 'data-pd="reload"' } }) : '';
      return window.flKit?.state ? flKit.state({ kind: 'slow', title: 'The forecasts are taking longer than usual', body: 'You can keep waiting or ask again.', action: { label: 'Try again', attrs: 'data-pd="reload"' } }) : '';
    }
    // nothing left today: show tomorrow, once, and say so
    if (!B.picked && B.day === 'today' && !filtered(xs, { ...B, sport: 'all', conf: 'all', edge: -99 }).length && filtered(xs, { ...B, day: 'tomorrow', sport: 'all', conf: 'all', edge: -99 }).length) { B.day = 'tomorrow'; B.auto = true }
    const L0 = filtered(xs), X = ahead(xs), XL = X.filter(r => passes(r)), L = [...L0, ...XL];
    const note = B.auto ? `<p class="gb-auto" role="status">No games left today, so this is tomorrow’s board. <button type="button" class="lk" data-gbf="day" data-v="today">Back to today</button></p>` : '';
    const anyFilter = B.sport !== 'all' || B.conf !== 'all' || B.edge > -99;
    // v4: one flat grid of game cards (the league is on each card), split by date only when the next days join in
    const sports = rows => `<ul class="gb-grid">${flat(rows).map(gameRow).join('')}</ul>`;
    const games = n => `${n} ${n === 1 ? 'game' : 'games'}`;
    const days = () => {
      const t0 = dayStart(), d = [{ t: t0, rows: L0 }, { t: t0 + 864e5 }, { t: t0 + 2 * 864e5 }];
      d[1].rows = XL.filter(r => r.ko < d[2].t); d[2].rows = XL.filter(r => r.ko >= d[2].t);
      const date = t => new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
      return d.map((x, i) => !x.rows.length && i ? '' : `<section class="gb-day" aria-labelledby="gb-d-${i}"><h2 class="gb-dayh" id="gb-d-${i}">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : esc(new Date(x.t).toLocaleDateString([], { weekday: 'long' }))}<span class="gb-dd">${esc(date(x.t))} · ${games(x.rows.length)}</span></h2>
        ${x.rows.length ? sports(x.rows) : `<p class="gb-none lb">${anyFilter ? 'No games today match these filters.' : 'No more games today.'}</p>`}</section>`).join('');
    };
    const body = !xs.length ? (window.flKit?.state ? flKit.state({ kind: 'empty', title: 'No game forecasts yet', body: 'A game lands here once our model has made its forecast, usually a day before kickoff. Player props are on the Edge board.', action: { label: 'Open the Edge board', attrs: 'data-pdtab="edges"' } }) : '')
      : !L.length ? (window.flKit?.state ? flKit.state({ kind: 'empty', title: anyFilter ? 'No games match these filters' : `No forecasts for ${B.day === 'week' ? 'the next 7 days' : B.day}`, body: anyFilter ? 'Widen the confidence or edge, or pick another sport.' : 'Try another day.', action: anyFilter ? { label: 'Clear filters', attrs: 'data-gbf="clear" data-v="1"' } : { label: 'Show the next 7 days', attrs: 'data-gbf="day" data-v="week"' } }) : '')
      : XL.length ? `<p class="gb-ahead lb" role="note">${L0.length ? `Only ${games(L0.length)} today, so` : 'Nothing more today, so'} the next two days are here too.</p>${days()}`
      : sports(L0);
    const thin = (X.length || L0.length < AHEAD_MIN) && !anyFilter;   // a thin day gets the recent results, and what comes after the board
    // one game (or none) needs no "in numbers" row; Next up lists games past the board only while the board is still short
    return `${toolbar(xs, X)}${note}<div class="gb-groups">${body}</div>${thin ? `<div class="gb-thin">${L.length < AHEAD_MIN ? nextUp(xs, L) : ''}${recent()}</div>` : ''}
      <p class="gb-foot lb">Floodlight is our chance for the pick, the number we publish and grade; market is the book’s chance with its margin taken out. Edge is the gap in percentage points. On a priced soccer or NBA game the chance shown is the market’s own, because it tested more accurate than any mix with our model; there the card says so and gives the Floodlight model on its own. Finished games are graded in the <button type="button" class="lk" data-page="history">track record</button>.</p>`;
  }
  function draw() {
    const el = document.getElementById('gbBoard'); if (!el) return;
    const act = document.activeElement, k = act?.dataset?.gb || (act?.dataset?.gbf ? `f:${act.dataset.gbf}:${act.dataset.v}` : act?.dataset?.gbsel ? `s:${act.dataset.gbsel}` : null);
    el.innerHTML = html();
    // the first time the board shows games (kept or fresh), for timing it on the live site (perf sweep, msg-21)
    if (!B.marked && el.querySelector('[data-gb]')) { B.marked = true; try { performance.mark('fl:games', { detail: { kept: !!P().fcKept } }) } catch { /* no User Timing */ } }
    if (k && el.contains(act) === false) {
      const t = k.startsWith('f:') ? el.querySelector(`[data-gbf="${k.split(':')[1]}"][data-v="${CSS.escape(k.split(':').slice(2).join(':'))}"]`) : k.startsWith('s:') ? el.querySelector(`[data-gbsel="${k.slice(2)}"]`) : el.querySelector(`[data-gb="${CSS.escape(k)}"]`);
      t?.focus({ preventScroll: true });
    }
    if (B.open) paintDrawer();
  }

  /* ---------- the drawer: the facts behind one number ---------- */
  const get = url => flCore.fetchJSON(url, { lenient: true, timeout: 20000, timeoutMessage: 'It took too long to answer.' });
  function loadSnaps(key, force) {
    if (B.ev.has(key) && !force) return; B.ev.set(key, { wait: true });
    get('/api/forecast/get?keys=' + encodeURIComponent(key)).then(d => B.ev.set(key, d.forecasts?.[key] || { snaps: [] }), e => B.ev.set(key, { error: e.message || 'It did not answer.' })).then(() => { if (B.open === key) paintDrawer() });
  }
  // the facts our own forecaster writes as sentences (forecaster.py soccer_reasons / football_reasons), read back into numbers
  function parse(reasons, r) {
    const f = {}; const num = Number;
    for (const s of reasons || []) {
      let x;
      if ((x = /^Last five \(latest first\): (.*) ([WDLT?–]{1,5}), (.*) ([WDLT?–]{1,5})\.$/.exec(s))) f.form = { home: x[2].replace(/[–?]/g, ''), away: x[4].replace(/[–?]/g, '') };
      else if ((x = /^Table: .* (\d+)-(\d+)-(\d+) \((\d+) scored, (\d+) conceded\), .* (\d+)-(\d+)-(\d+) \((\d+), (\d+)\)\.$/.exec(s))) {
        const gp = (a, b, c) => num(a) + num(b) + num(c), hg = gp(x[1], x[2], x[3]), ag = gp(x[6], x[7], x[8]);
        f.table = { home: { rec: `${x[1]}-${x[2]}-${x[3]}`, gf: num(x[4]) / hg, ga: num(x[5]) / hg }, away: { rec: `${x[6]}-${x[7]}-${x[8]}`, gf: num(x[9]) / ag, ga: num(x[10]) / ag }, unit: 'Goals' };
      } else if ((x = /^.* (\d+)-(\d+): ([\d.]+) points scored and ([\d.]+) allowed a game\. .* (\d+)-(\d+): ([\d.]+) and ([\d.]+)\.$/.exec(s)))
        f.table = { home: { rec: `${x[1]}-${x[2]}`, gf: num(x[3]), ga: num(x[4]) }, away: { rec: `${x[5]}-${x[6]}`, gf: num(x[7]), ga: num(x[8]) }, unit: 'Points' };
      else if ((x = / at home: ([\d.]+) scored, ([\d.]+) conceded a game\. .* away: ([\d.]+) scored, ([\d.]+) conceded\.$/.exec(s))) f.venue = { home: [num(x[1]), num(x[2])], away: [num(x[3]), num(x[4])] };
      else if ((x = /^(.*) at home (\S+); (.*) on the road (\S+)\.$/.exec(s))) f.road = { home: x[2], away: x[4] };
      else if ((x = /quarterback (.*) is listed (\w+)/.exec(s))) (f.qb = f.qb || []).push({ who: x[1], st: x[2], team: s.split(' quarterback')[0] });
      else if ((x = /^(.*) without a top player: (.*)\.$/.exec(s))) (f.stars = f.stars || []).push({ team: x[1], who: x[2] });
    }
    return f;
  }
  const segBar = (parts, label) => `<div class="gb-seg3" role="img" aria-label="${esc(label + ': ' + parts.map(p => `${p.name} ${p.v}%`).join(', '))}">${parts.filter(p => p.v > 0).map(p => `<span class="gb-s3 ${p.cls}" style="flex-grow:${p.v}"><b aria-hidden="true">${p.v >= 9 ? p.v + '%' : ''}</b></span>`).join('')}</div>`;
  function splits(r, snap) {
    const soccer = r.sport === 'soccer', keys = soccer ? ['home', 'draw', 'away'] : ['home', 'away'], nm = k => k === 'draw' ? 'Draw' : r[k];
    const cls = k => k === r.pick ? 'is-pick' : k === 'draw' ? 'is-draw' : 'is-other';
    const parts = src => keys.map(k => ({ name: nm(k), v: src?.[k] == null ? 0 : Math.round(src[k] * 100), cls: cls(k) }));
    const mk = snap?.market && typeof snap.market.home === 'number' ? snap.market : r.m.market;
    return `<section class="gb-sec" aria-labelledby="gbd-split"><h3 id="gbd-split">Win chances</h3>
      ${pickMvm(r, snap, mk)}<div class="gb-split"><span class="gb-split-l">Floodlight</span>${segBar(parts(r.m.probs), 'Floodlight')}</div>
      <div class="gb-split"><span class="gb-split-l">Market</span>${mk ? segBar(parts(mk), 'Market') : '<span class="lb">No book posts both sides of this game yet.</span>'}</div>
      <ul class="gb-legend">${keys.map(k => `<li><i class="gb-key ${cls(k)}" aria-hidden="true"></i>${esc(nm(k))}<span class="num">${Math.round((r.m.probs?.[k] ?? 0) * 100)}%${mk?.[k] != null ? ` <small>v ${Math.round(mk[k] * 100)}%</small>` : ''}</span></li>`).join('')}</ul></section>`;
  }
  const form = s => `<span class="gb-form" role="img" aria-label="${esc(`Last ${s.length}, latest first: ${[...s].map(c => c === 'W' ? 'win' : c === 'L' ? 'loss' : 'draw').join(', ')}`)}">${[...s].map(c => `<i class="is-${c === 'W' ? 'w' : c === 'L' ? 'l' : 'd'}" aria-hidden="true">${c}</i>`).join('')}</span>`;
  // two teams, one measure: bars on a shared scale, the larger one labelled first
  function pair(label, a, b, unit, r, dp = 1) {
    const max = Math.max(a, b) || 1;
    return `<div class="gb-pair" role="img" aria-label="${esc(`${label}: ${r.home} ${a.toFixed(dp)}, ${r.away} ${b.toFixed(dp)}${unit ? ' ' + unit : ''}`)}"><span class="gb-pair-l" aria-hidden="true">${esc(label)}</span>
      <span class="gb-pair-r" aria-hidden="true"><span class="gb-pt"><span class="gb-pf is-h" style="width:${(a / max * 100).toFixed(1)}%"></span></span><b class="num">${a.toFixed(dp)}</b></span>
      <span class="gb-pair-r" aria-hidden="true"><span class="gb-pt"><span class="gb-pf is-a" style="width:${(b / max * 100).toFixed(1)}%"></span></span><b class="num">${b.toFixed(dp)}</b></span></div>`;
  }
  function moved(r, snaps) {
    const pts = (snaps || []).filter(s => s.pick && s.final && s.at).map(s => ({ at: s.at, o: s.final[r.pick], k: s.market && typeof s.market[r.pick] === 'number' ? s.market[r.pick] : s.market && r.pick === 'home' && typeof s.market.pH === 'number' ? s.market.pH : null })).filter(p => typeof p.o === 'number');
    if (pts.length < 2) return '';
    const W = 480, H = 160, L = 38, R = 92, T = 12, Bm = 24, vs = pts.flatMap(p => [p.o, p.k]).filter(v => v != null);
    const lo = Math.max(0, Math.floor((Math.min(...vs) - .05) * 10) / 10), hi = Math.min(1, Math.ceil((Math.max(...vs) + .05) * 10) / 10);
    const t0 = pts[0].at, t1 = pts[pts.length - 1].at, x = t => L + (t1 === t0 ? 0 : (t - t0) / (t1 - t0)) * (W - L - R), y = v => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - Bm);
    const line = (k, cls) => { const q = pts.filter(p => p[k] != null); return q.length < 2 ? '' : `<path class="gb-ln ${cls}" d="${q.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)} ${y(p[k]).toFixed(1)}`).join(' ')}"/>${q.map(p => `<circle class="gb-lp ${cls}" cx="${x(p.at).toFixed(1)}" cy="${y(p[k]).toFixed(1)}" r="4"/>`).join('')}` };
    const last = pts[pts.length - 1], first = pts[0], end = (v, cls, nm) => v == null ? '' : `<text class="gb-le ${cls}" x="${W - R + 6}" y="${y(v) + 4}">${nm} ${pct(v)}%</text>`;
    const ticks = [lo, (lo + hi) / 2, hi];
    const say = `Our chance for ${r.pickName} went from ${pct(first.o)}% to ${pct(last.o)}%${first.k != null && last.k != null ? `; the market’s from ${pct(first.k)}% to ${pct(last.k)}%` : ''}, over ${pts.length} readings.`;
    const when = t => new Date(t * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    return `<section class="gb-sec" aria-labelledby="gbd-mv"><h3 id="gbd-mv">How the number moved</h3>
      <figure class="gb-mv"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(say)}">${ticks.map(v => `<line class="gb-gl" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="gb-tk" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${pct(v)}%</text>`).join('')}
        ${line('k', 'is-mkt')}${line('o', 'is-ours')}${end(last.o, 'is-ours', 'Floodlight')}${Math.abs((last.k ?? 9) - last.o) > .04 ? end(last.k, 'is-mkt', 'Market') : ''}
        <text class="gb-tk" x="${L}" y="${H - 6}">${esc(when(t0))}</text><text class="gb-tk" x="${W - R}" y="${H - 6}" text-anchor="end">${esc(when(t1))}</text></svg>
        <figcaption class="lb">${esc(say)}</figcaption></figure>
      <ul class="gb-legend is-lines"><li><i class="gb-lk is-ours" aria-hidden="true"></i>Floodlight</li><li><i class="gb-lk is-mkt" aria-hidden="true"></i>Market</li></ul></section>`;
  }
  function facts(r, snap, f) {
    const chips = [], s = snap || {}, m = r.m;
    const score = Array.isArray(s.score) ? s.score : m.score;
    if (Array.isArray(score)) chips.push(['Predicted score', `${score[0]}–${score[1]}`]);
    if (r.sport === 'soccer') {
      if (typeof (s.o25 ?? m.o25) === 'number') chips.push(['Over 2.5 goals', `${pct(s.o25 ?? m.o25)}%`]);
      if (typeof (s.btts ?? m.btts) === 'number') chips.push(['Both teams score', `${pct(s.btts ?? m.btts)}%`]);
    } else {
      const mg = s.margin ?? m.margin, tt = s.total ?? m.total;
      if (typeof mg === 'number') chips.push(['Margin', `${mg >= 0 ? r.home : r.away} by ${Math.abs(mg).toFixed(1)}`]);
      if (typeof tt === 'number') chips.push(['Total points', tt.toFixed(1)]);
    }
    if (f.road) chips.push([`${r.home} at home`, f.road.home], [`${r.away} on the road`, f.road.away]);
    for (const q of f.qb || []) chips.push([`${q.team} QB`, `${q.who}, ${q.st.toLowerCase()}`, 'warn']);
    for (const q of f.stars || []) chips.push([`${q.team} without`, q.who, 'warn']);
    const w = s.weather; if (w && typeof w === 'object' && (w.temp != null || w.text)) chips.push(['Weather', [w.text, w.temp != null ? `${w.temp}°F` : '', w.wind ? `wind ${w.wind} mph` : ''].filter(Boolean).join(', ')]);
    if (Array.isArray(s.h2h) && s.h2h.reduce((a, b) => a + b, 0)) chips.push(['Head-to-head', `${s.h2h[0]}–${s.h2h[1]}–${s.h2h[2]}`, '', `${r.home} wins, draws, ${r.away} wins in recent meetings`]);
    return chips.length ? `<ul class="gb-chips" aria-label="Key numbers">${chips.map(([k, v, cls, t]) => `<li class="gb-chip${cls ? ' is-' + cls : ''}"${t ? ` title="${esc(t)}"` : ''}><span>${esc(k)}</span><b class="num">${esc(v)}</b></li>`).join('')}</ul>` : '';
  }
  function teamsSec(r, snap, f) {
    const rows = [], s = snap || {};
    if (f.form) rows.push(`<div class="gb-tr"><span class="gb-trl">Last five</span><span>${form(f.form.home)}</span><span>${form(f.form.away)}</span></div>`);
    if (f.table) rows.push(`<div class="gb-tr"><span class="gb-trl">Record</span><span class="num">${esc(f.table.home.rec)}</span><span class="num">${esc(f.table.away.rec)}</span></div>`);
    const lu = s.lineup;
    if (lu && (lu.home?.strength != null || lu.away?.strength != null)) {
      const meter = x => x?.strength == null ? '<span class="lb">–</span>' : `<span class="gb-meter" role="img" aria-label="${pct(x.strength)}% of their strongest eleven"><span class="gb-mt" aria-hidden="true"><span style="width:${pct(x.strength)}%"></span></span><b class="num" aria-hidden="true">${pct(x.strength)}%</b></span>`;
      rows.push(`<div class="gb-tr"><span class="gb-trl">${lu.type === 'confirmed' ? 'Lineup strength' : 'Expected lineup'}</span><span>${meter(lu.home)}</span><span>${meter(lu.away)}</span></div>`);
      const miss = x => (x?.missing || []).length ? `<span class="gb-miss">${x.missing.slice(0, 4).map(p => `<span class="gb-chip is-warn" title="${esc(p.why || '')}"><b>${esc(p.name)}</b>${p.why ? `<span>${esc(p.why)}</span>` : ''}</span>`).join('')}</span>` : '<span class="lb">None listed</span>';
      if ((lu.home?.missing || []).length || (lu.away?.missing || []).length) rows.push(`<div class="gb-tr is-top"><span class="gb-trl">Missing</span>${miss(lu.home)}${miss(lu.away)}</div>`);
    }
    const bars = [];
    if (f.table) bars.push(pair(`${f.table.unit} scored a game`, f.table.home.gf, f.table.away.gf, '', r), pair(`${f.table.unit} allowed a game`, f.table.home.ga, f.table.away.ga, '', r));
    if (f.venue) bars.push(pair(`Goals scored a game, ${r.home} at home and ${r.away} away`, f.venue.home[0], f.venue.away[0], '', r));
    const xg = Array.isArray(s.xg) ? s.xg : r.m.xg;
    if (Array.isArray(xg) && xg[0] != null) bars.push(pair('Expected goals in this game', +xg[0], +xg[1], '', r, 2));
    if (!rows.length && !bars.length) return '';
    return `<section class="gb-sec" aria-labelledby="gbd-tm"><h3 id="gbd-tm">The two teams</h3>
      <div class="gb-tr is-head"><span></span><span>${crest(r.logo.home, r.home)}${esc(r.home)}</span><span>${crest(r.logo.away, r.away)}${esc(r.away)}</span></div>${rows.join('')}
      ${bars.length ? `<div class="gb-pairs"><ul class="gb-legend"><li><i class="gb-key is-h" aria-hidden="true"></i>${esc(r.home)}</li><li><i class="gb-key is-a" aria-hidden="true"></i>${esc(r.away)}</li></ul>${bars.join('')}</div>` : ''}</section>`;
  }
  function resultSec(r) {
    if (r.st !== 'post' || !r.rec) return '';
    const e = r.rec, verdict = e.result === 'won' ? `<span class="gb-res is-hit">${ic('check', 12)}Hit</span>` : e.result === 'lost' ? `<span class="gb-res is-miss">Miss</span>` : `<span class="gb-res">${esc(e.result || 'Grading')}</span>`;
    return `<section class="gb-sec gb-graded" aria-label="Result"><p>${verdict}<span>Final${Array.isArray(e.final) ? ` <b class="num">${esc(e.final.join('–'))}</b>` : ''}</span>${window.flHistory?.lockBadge ? flHistory.lockBadge({ ...e, kind: 'match', t: e.ko, raw: e }) : ''}</p>
      <p class="lb">Graded on the forecast locked at kickoff${e.top != null ? `: ${esc(e.pick === 'draw' ? 'draw' : e[e.pick] || '')} ${pct(e.top)}%` : ''}.</p></section>`;
  }
  function drawer(r) {
    const ev = B.ev.get(r.key) || {}, snaps = ev.snaps || [], snap = snaps.filter(s => s.pick && s.final).slice(-1)[0] || null, f = parse(snap?.reasons, r);
    const head = `<header class="gb-dh"><div><p class="gb-dk">${esc([SPORT_NAME[r.sport], r.sport === 'soccer' || r.sport === 'cfb' ? r.league : ''].filter(Boolean).join(' · '))} · ${esc(r.st === 'pre' ? `${dayName(r.ko)}, ${time(r.ko)}` : r.st === 'in' ? 'Live now' : 'Final')}</p>
        <h2 id="gbd-h" tabindex="-1">${esc(r.home)} <span class="gb-v">v</span> ${esc(r.away)}</h2></div>
        <button type="button" class="gb-x" data-gbx aria-label="Close">${ic('x', 20) || '×'}</button></header>`;
    const hero = `<div class="gb-hero"><div class="gb-hero-pk"><span class="lb">Our pick</span><b>${esc(r.pickName)}${r.pick === 'draw' ? '' : ' to win'}</b>${confTag(r.conf)}</div>
        ${r.mktLed ? `<div class="gb-hero-n"><b class="num">${pct(r.mkt)}%</b><span class="lb">Market, the chance shown</span></div>
        <div class="gb-hero-n"><b class="num">${pct(r.model)}%</b><span class="lb">Floodlight model</span></div>
        <div class="gb-hero-n"><b class="num">${signed(pct(r.model) - pct(r.mkt))}</b><span class="lb">model v market, pts</span></div></div>`
        : `<div class="gb-hero-n"><b class="num">${pct(r.ours)}%</b><span class="lb">Floodlight</span></div>
        <div class="gb-hero-n"><b class="num">${r.mkt == null ? '–' : pct(r.mkt) + '%'}</b><span class="lb">market</span></div>
        <div class="gb-hero-n${r.edge > 0 ? ' is-pos' : ''}"><b class="num">${r.edge == null ? '–' : signed(r.edge)}</b><span class="lb">gap, pts</span></div></div>`}`;
    const wait = ev.wait ? `<p class="lb gb-wait" role="status">Loading the details…</p>` : ev.error ? `<p class="gb-err" role="status">The details didn’t load. ${esc(ev.error)} <button type="button" class="lk" data-gbretry="${esc(r.key)}">Try again</button></p>` : '';
    const why = (snap?.reasons || []).length ? `<details class="gb-sec gb-why"><summary>Every fact the forecast used</summary><ul>${snap.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '';
    const ver = snap?.version ? `Model ${esc(snap.version)}` : '', at = snap?.at || r.m.at;
    const foot = `<footer class="gb-df"><p class="lb">${[ver, at ? `updated ${esc(new Date(at * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}` : '', r.m.market ? 'market from book prices with the margin removed' : ''].filter(Boolean).join(' · ')}</p>
        <div class="cx-row">${r.hub && window.flHub?.open ? `<button type="button" class="bt sm" data-gbgame="${esc(r.key)}">Open the match centre</button>` : ''}<button type="button" class="bt ghost sm" data-page="history">See our track record</button></div></footer>`;
    return `${head}<div class="gb-db">${hero}${resultSec(r)}${splits(r, snap)}${wait}${facts(r, snap, f)}${teamsSec(r, snap, f)}${moved(r, snaps)}${why}
      <p class="lb gb-note">Estimates from past games and posted prices, not guarantees.</p></div>${foot}`;
  }
  function host() {
    let el = document.getElementById('gbDrawer'); if (el) return el;
    el = document.createElement('div'); el.id = 'gbDrawer'; el.className = 'gb-drw'; el.hidden = true;
    el.innerHTML = '<div class="gb-scrim" data-gbx></div><div class="gb-panel" role="dialog" aria-modal="true" aria-labelledby="gbd-h"></div>';
    document.body.appendChild(el); return el;
  }
  function paintDrawer() {
    const r = all().find(x => x.key === B.open), el = host(), panel = el.querySelector('.gb-panel'); if (!r) return close();
    const y = panel.querySelector('.gb-db')?.scrollTop || 0, a = document.activeElement, had = !!a?.closest?.('#gbDrawer');
    // the drawer is drawn again when its details arrive: the keyboard stays where it was
    const sel = !had ? null : a.id ? '#' + CSS.escape(a.id) : a.dataset.gbx != null ? '.gb-x' : a.dataset.gbretry ? '[data-gbretry]' : a.dataset.gbgame ? '[data-gbgame]' : a.matches('summary') ? '.gb-why summary' : '#gbd-h';
    panel.innerHTML = drawer(r);
    const db = panel.querySelector('.gb-db'); if (db) db.scrollTop = y;
    if (sel) (panel.querySelector(sel) || panel.querySelector('#gbd-h'))?.focus({ preventScroll: true });
    window.flOverlay?.guard?.(el);
  }
  function open(key, from) {
    B.open = key; B.from = from || document.activeElement; loadSnaps(key);
    const el = host(); el.hidden = false; document.documentElement.classList.add('gb-on'); paintDrawer();
    window.flOverlay?.open(el, { from: B.from });
    const head = () => el.querySelector('#gbd-h')?.focus({ preventScroll: true }); head();
    requestAnimationFrame(() => { el.classList.add('is-in'); if (!el.contains(document.activeElement)) head() });
  }
  function close() {
    const el = document.getElementById('gbDrawer'); if (!el || el.hidden) return; const key = B.open; B.open = null;
    el.classList.remove('is-in'); el.hidden = true; document.documentElement.classList.remove('gb-on');
    if (window.flOverlay) window.flOverlay.close(el); else B.from?.focus?.({ preventScroll: true });
    // the board may have redrawn while the drawer was open (a late source landed): the row that opened it is then a new
    // element, so focus goes to the row with the same game rather than being lost on the page
    const act = document.activeElement;
    if (key && (!act || act === document.body || el.contains(act))) document.querySelector(`#gbBoard [data-gb="${CSS.escape(String(key))}"]`)?.focus({ preventScroll: true });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest?.('[data-gb],[data-gbf],[data-gbx],[data-gbretry],[data-gbgame]'); if (!t || !t.closest('#gbBoard,#gbDrawer')) return;
    const d = t.dataset;
    if (d.gbx != null) return close();
    if (d.gbretry) { loadSnaps(d.gbretry, true); return paintDrawer() }
    if (d.gbgame) { const r = all().find(x => x.key === d.gbgame); close(); if (r?.hub) window.flHub.open(r.hub); return }
    if (d.gb) return open(d.gb, t);
    if (d.gbf === 'clear') { Object.assign(B, { sport: 'all', conf: 'all', edge: -99 }); save(); return draw() }
    if (d.gbf === 'day') { B.day = d.v; B.picked = true; B.auto = false; return draw() }
    if (d.gbf) { B[d.gbf] = d.v; save(); return draw() }
  });
  document.addEventListener('change', e => { const s = e.target.closest?.('#gbBoard [data-gbsel]'); if (!s) return; const k = s.dataset.gbsel; B[k] = k === 'edge' ? +s.value : s.value; save(); draw() });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && B.open) { e.preventDefault(); return close() }
    // the radio rows move with the arrow keys
    const t = e.target.closest?.('#gbBoard [role="radio"]'); if (!t || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const xs = [...t.closest('[role="radiogroup"]').querySelectorAll('[role="radio"]')], i = xs.indexOf(t);
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? xs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + xs.length) % xs.length;
    e.preventDefault(); xs[n].click(); document.querySelector(`#gbBoard [data-gbf="${xs[n].dataset.gbf}"][data-v="${CSS.escape(xs[n].dataset.v)}"]`)?.focus();
  });
  document.addEventListener('fl:record', () => { if (window.flPages?.current?.() === 'predictions') draw() });
  document.addEventListener('fl:page', () => { if (B.open && window.flPages?.current?.() !== 'predictions') close() });

  window.flPredBoard = { html, draw, open, close, rows: all, parse, state: B };
})();
