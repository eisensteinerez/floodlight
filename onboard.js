/* Floodlight · new-account setup (Dec 12 2026 redesign, Agent 8). Two optional steps right after sign-up (and on a
   first visit to Home with nothing set up), with Skip on both from the start:
     1 sports              NFL, NBA, Soccer (with its leagues), NHL, MLB, College sports, Tennis, UFC, Boxing. Saves the
                           favorite sports (flHome.setSports → fl.favSports) and the matching leagues (S.favLeagues,
                           account prefs favLeagues)
     2 teams and players   teams from the chosen leagues (ESPN's lists) or a search: S.fav at level "follow";
                           players from ESPN's player search: S.favPlayers
   Every answer lands in the setting the rest of the site already reads (home.js, alerts, the Lab), so nothing here is a
   second copy. Interests, books, alerts and the old "how to read a player" card are no longer asked: alerts keep their
   defaults (Settings), and the Lab explains itself with one-time hints where they're needed (labacts.js).
   Finishing or skipping marks it done for good (fl.onboarded); Settings has "Set up Home again". Nothing opens after it.
   Styles: rd-landing.css (.obd, .onb-*). */
(() => {
  const { esc } = flCore;
  const ic = (n, s = 16) => window.flShell?.ic?.(n, s) || '';
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const KEY = 'fl.onboarded';
  const done = () => { try { return !!localStorage.getItem(KEY) } catch { return true } };
  const mark = how => { try { localStorage.setItem(KEY, JSON.stringify({ how, at: Date.now() })) } catch { /* storage blocked (private browsing): carry on without it */ } };
  const O = { step: 0, sports: [], from: null, el: null, q: '', pq: '', phits: null, pseq: 0, said: '', addedT: new Set(), addedP: new Set() };
  const STEPS = [['What do you follow?', 'Pick any. Your sports come first on Home and in Live.'], ['Teams and players', 'Optional. The ones you follow lead Home and get their own lines and alerts.']];
  // the sports a person picks on step 1: [key, label, home.js sports, leagues]
  const PICKS = [['nfl', 'NFL', ['football'], ['nfl']], ['nba', 'NBA', ['basketball'], ['nba']], ['soccer', 'Soccer', ['soccer'], []], ['nhl', 'NHL', ['hockey'], ['nhl']], ['mlb', 'MLB', ['baseball'], ['mlb']],
    ['college', 'College sports', ['football', 'basketball'], ['fbs', 'cbb']], ['tennis', 'Tennis', ['tennis'], ['atp', 'wta']], ['ufc', 'UFC', ['ufc'], ['ufc']], ['boxing', 'Boxing', ['boxing'], []]];
  const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
  const flat = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
  const S_ = () => window.S || {};
  const save = () => typeof savePrefs === 'function' && savePrefs();

  /* ---------- leagues ---------- */
  // [key, name, sport, ESPN path, popular teams (names as ESPN writes them)]
  const US = [
    ['nfl', 'NFL', 'football', 'football/nfl', ['Chiefs', 'Cowboys', 'Eagles', '49ers', 'Bills', 'Packers', 'Lions', 'Ravens', 'Steelers', 'Bears']],
    ['fbs', 'College football', 'football', 'football/college-football', ['Alabama', 'Georgia', 'Ohio State', 'Michigan', 'Texas', 'Notre Dame', 'Oregon', 'LSU']],
    ['nba', 'NBA', 'basketball', 'basketball/nba', ['Lakers', 'Celtics', 'Warriors', 'Knicks', 'Bulls', 'Heat', 'Thunder', 'Nuggets', 'Mavericks', 'Bucks']],
    ['cbb', 'College basketball', 'basketball', 'basketball/mens-college-basketball', ['Duke', 'Kentucky', 'Kansas', 'North Carolina', 'UConn', 'Gonzaga']],
    ['mlb', 'MLB', 'baseball', 'baseball/mlb', ['Yankees', 'Dodgers', 'Red Sox', 'Cubs', 'Braves', 'Mets', 'Astros', 'Phillies']],
    ['nhl', 'NHL', 'hockey', 'hockey/nhl', ['Maple Leafs', 'Canadiens', 'Rangers', 'Bruins', 'Oilers', 'Golden Knights', 'Penguins', 'Panthers']],
    ['atp', 'ATP', 'tennis', '', []], ['wta', 'WTA', 'tennis', '', []], ['ufc', 'UFC', 'ufc', '', []]];
  const SOCCER_POP = { 'eng.1': ['Arsenal', 'Liverpool', 'Manchester City', 'Manchester United', 'Chelsea', 'Tottenham Hotspur'], 'esp.1': ['Real Madrid', 'Barcelona', 'Atlético Madrid'],
    'ger.1': ['Bayern Munich', 'Borussia Dortmund'], 'ita.1': ['Internazionale', 'Juventus', 'AC Milan', 'Napoli'], 'fra.1': ['Paris Saint-Germain', 'Marseille'], 'usa.1': ['Inter Miami CF', 'LA Galaxy', 'LAFC'],
    'mex.1': ['América', 'Guadalajara', 'Tigres UANL'], 'por.1': ['Benfica', 'FC Porto', 'Sporting CP'], 'usa.nwsl': [] };
  const SOCCER_KEYS = ['eng.1', 'esp.1', 'ger.1', 'ita.1', 'fra.1', 'uefa.champions', 'usa.1', 'mex.1', 'por.1', 'uefa.europa', 'usa.nwsl', 'fifa.world'];
  const soccerLeagues = () => { const L = typeof LG === 'object' && LG ? LG : {}; return SOCCER_KEYS.filter(k => L[k]).map(k => [k, L[k].name, 'soccer', 'soccer/' + k, SOCCER_POP[k] || []]) };
  const leagueOf = k => [...US, ...soccerLeagues()].find(x => x[0] === k);
  const favLeagues = () => (S_().favLeagues || []);
  function setLeague(k, on) {
    const S = S_(); if (!Array.isArray(S.favLeagues)) return;
    S.favLeagues = on ? [...new Set([...S.favLeagues, k])] : S.favLeagues.filter(x => x !== k);
    save();
  }

  /* ---------- teams: ESPN's list for each league, loaded once ---------- */
  const TEAMS = new Map();   // league key -> { list, err, loading }
  const PRE = { football: 'fb', basketball: 'bb', hockey: 'hk', baseball: 'bs' };
  const refocus = () => document.activeElement?.id ? '#' + CSS.escape(document.activeElement.id) : null;
  function loadTeams(k) {
    const L = leagueOf(k); if (!L || !L[3] || TEAMS.has(k)) return;
    TEAMS.set(k, { list: null, loading: true });
    // 8 seconds at most (the loading rule in states.js), then the built-in popular teams stand in
    const ac = typeof AbortController === 'function' ? new AbortController() : null, lim = setTimeout(() => ac?.abort(), 8000);
    fetch(`${ESPN}${L[3]}/teams?limit=400`, ac ? { signal: ac.signal } : {}).then(r => { if (!r.ok) throw new Error(r.status); return r.json() }).then(d => {
      const list = (d.sports?.[0]?.leagues?.[0]?.teams || []).map(x => x.team || x).filter(t => t?.id && (t.displayName || t.name)).map(t => ({ id: String(t.id), name: t.shortDisplayName || t.name || t.displayName, full: t.displayName || t.name, ab: t.abbreviation || '', logo: t.logos?.[0]?.href || t.logo || '' }));
      if (!list.length) throw new Error('no teams');
      TEAMS.set(k, { list });
    }).catch(e => { globalThis.flLog?.('onboard', e); TEAMS.set(k, { list: popular(L), err: true }) }).finally(() => { clearTimeout(lim); if (O.el && O.step === 1) paint(refocus()) });
  }
  /* ESPN's list didn't load: the league's popular teams from the lists above (US and SOCCER_POP), by name, so the step
     still offers something to follow. The id is the name (no ESPN id is known); Settings can swap it later. */
  function popular(L) {
    return (L[4] || []).map(name => ({ id: 'pop-' + flat(name).replace(/\s+/g, '-'), name, full: name, ab: '', logo: '', pop: true }));
  }
  // a team in the shape S.fav keeps (the same id the team pages and home.js give it)
  function favOf(lgKey, t) {
    const L = leagueOf(lgKey), sport = L?.[2] || 'soccer';
    return PRE[sport] ? { id: `${PRE[sport]}-${lgKey}-${t.id}`, tid: t.id, sport, lg: lgKey, name: t.full || t.name, logo: t.logo || '' } : { id: t.id, name: t.full || t.name, logo: t.logo || '', lg: lgKey };
  }
  const favs = () => (S_().fav || []);
  const same = f => x => x.id === f.id || (f.tid && x.tid && String(x.tid) === String(f.tid) && x.sport === f.sport);
  const findFav = f => favs().find(same(f));
  function setFav(f, level) {
    const S = S_(); if (!Array.isArray(S.fav)) return;
    if (!level) S.fav = S.fav.filter(x => !same(f)(x));
    else if (!S.fav.some(same(f))) S.fav = [...S.fav, { ...f, level }];
    save(); document.dispatchEvent(new Event('fl:follow'));
  }
  // suggested: the popular teams of each league picked
  function recommended() {
    const out = [], seen = new Set();
    for (const k of favLeagues()) { const L = leagueOf(k), T = TEAMS.get(k); if (!L || !T?.list) continue;
      for (const name of L[4]) { const t = T.list.find(x => flat(x.name) === flat(name) || flat(x.full) === flat(name) || flat(x.full).endsWith(flat(name))); if (!t) continue; const f = favOf(k, t); if (!seen.has(f.id)) { seen.add(f.id); out.push(f) } } }
    return out;
  }
  function search(q) {
    const n = flat(q); if (n.length < 2) return [];
    const out = [];
    for (const [k, T] of TEAMS) for (const t of T.list || []) if ([t.name, t.full, t.ab].some(x => flat(x).includes(n))) out.push(favOf(k, t));
    return out.slice(0, 12);
  }

  /* ---------- step 1: a pick turns on its sports and leagues ---------- */
  const picked = k => { const p = PICKS.find(x => x[0] === k); if (!p) return false; if (p[3].length) return p[3].every(l => favLeagues().includes(l)); return p[2].every(sp => O.sports.includes(sp)) };
  function togglePick(k) {
    const p = PICKS.find(x => x[0] === k); if (!p) return;
    const on = !picked(k);
    for (const l of p[3]) setLeague(l, on);
    const others = PICKS.filter(x => x[0] !== k && picked(x[0])).flatMap(x => x[2]);
    O.sports = on ? [...new Set([...O.sports, ...p[2]])] : O.sports.filter(sp => !p[2].includes(sp) || others.includes(sp));
    if (on && k === 'soccer' && !favLeagues().some(l => SOCCER_KEYS.includes(l))) setLeague('eng.1', true);
    if (!on && k === 'soccer') for (const l of SOCCER_KEYS) if (favLeagues().includes(l)) setLeague(l, false);
    window.flHome?.setSports(O.sports);
    return on;
  }

  /* ---------- players: ESPN's player search ---------- */
  const SEARCH = 'https://site.api.espn.com/apis/common/v3/search';
  let pT = 0;
  function findPlayers(q) {
    clearTimeout(pT); O.pq = q; const seq = ++O.pseq;
    if (q.trim().length < 2) { O.phits = null; return paint('#obPq') }
    pT = setTimeout(() => fetch(`${SEARCH}?query=${encodeURIComponent(q.trim())}&type=player&limit=10`).then(r => r.json()).then(d => {
      if (seq !== O.pseq) return;
      O.phits = (d.items || []).filter(x => x.displayName && x.id && !x.isRetired).map(x => ({ id: String(x.id), name: x.displayName, team: x.teamRelationships?.[0]?.displayName || '', photo: x.headshot?.href || '', sport: x.sport || '', league: (x.league || x.defaultLeagueSlug || '').toUpperCase() })).slice(0, 6);
    }).catch(() => { if (seq === O.pseq) O.phits = 'error' }).finally(() => { if (seq === O.pseq) paint('#obPq') }), 250);
  }
  const favPlayers = () => (S_().favPlayers || []);
  function setPlayer(p, on) {
    const S = S_(); if (!Array.isArray(S.favPlayers)) return;
    S.favPlayers = S.favPlayers.filter(x => String(x.id) !== String(p.id));
    if (on) S.favPlayers = [...S.favPlayers, { id: p.id, name: p.name, team: p.team, photo: p.photo, sport: p.sport, league: p.league }];
    save();
  }
  const deviceTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || '' } catch { return '' } };
  function saveTz(z) {
    store.set('fl.tz', z);
    try { if (window.S?.me && typeof api === 'function') api('/api/me/prefs', { tz: z }).then(d => { if (d.user) S.me = d.user }).catch(() => {}) } catch (e) { flLog('onboard', e) }
  }

  /* ---------- drawing ---------- */
  const logo = src => src ? `<img src="${esc(src)}" alt="" width="20" height="20" loading="lazy" decoding="async" onerror="this.remove()">` : '';
  const chip = (attr, val, on, label, pre = '') => `<button type="button" class="fl-chip onb-chip" aria-pressed="${on}" ${attr}="${esc(val)}">${pre}${esc(label)}${on ? ic('check', 16) : ''}</button>`;
  const field = (id, label, ph, v) => `<label class="onb-l" for="${id}">${label}</label><div class="onb-q">${ic('search', 16)}<input class="onb-in" id="${id}" type="search" autocomplete="off" spellcheck="false" placeholder="${ph}" value="${esc(v)}"></div>`;
  function body() {
    if (O.step === 0) {
      const soc = picked('soccer');
      return `<div class="onb-chips" role="group" aria-label="Sports">${PICKS.map(([k, l]) => chip('data-obpick', k, picked(k), l)).join('')}</div>
      ${soc ? `<div class="onb-grp" role="group" aria-labelledby="obSocL"><p class="onb-l" id="obSocL">Soccer leagues</p><div class="onb-chips">${soccerLeagues().map(x => chip('data-oblg', x[0], favLeagues().includes(x[0]), x[1])).join('')}</div></div>` : ''}`;
    }
    for (const k of favLeagues()) loadTeams(k);
    const loading = favLeagues().some(k => TEAMS.get(k)?.loading), hits = O.q ? search(O.q) : null, rec = recommended();
    const mine = favs(), shown = hits || [...mine.filter(f => !rec.some(r => r.id === f.id)), ...rec].slice(0, 18);
    const teamChip = f => chip('data-obteam', JSON.stringify(f), !!findFav(f), f.name, logo(f.logo));
    const ph = hits === null && !rec.length && !mine.length;
    const pl = O.phits, myP = favPlayers();
    return `<div class="onb-grp">${field('obQ', 'Teams', favLeagues().length ? 'Search a team…' : 'Pick a sport first, or search…', O.q)}
        ${shown.length ? `${!hits && favLeagues().some(k => TEAMS.get(k)?.err) ? '<p class="onb-note">The full team list didn’t load, so these are popular teams. Add others later in Settings.</p>' : ''}<div class="onb-chips" role="group" aria-label="${hits ? 'Matching teams' : 'Suggested teams'}">${shown.map(teamChip).join('')}</div>`
          : hits ? `<p class="onb-note">No team matches “${esc(O.q)}”.</p>`
          : loading ? '<p class="onb-note" role="status">Loading teams…</p>'
          : favLeagues().some(k => TEAMS.get(k)?.err) ? '<p class="onb-note">The team list didn’t load. Search by name, or add teams later in Settings.</p>'
          : ph ? '<p class="onb-note">No suggestions for the sports you picked. Search by name, or skip this.</p>' : ''}</div>
      <div class="onb-grp">${field('obPq', 'Players', 'For example: Jayson Tatum…', O.pq)}
        ${myP.length ? `<div class="onb-chips" role="group" aria-label="Players you follow">${myP.map(p => chip('data-obpl', JSON.stringify(p), true, p.name)).join('')}</div>` : ''}
        ${pl === 'error' ? '<p class="onb-note" role="status">The player search didn’t answer. Try again in a moment.</p>'
          : pl ? (pl.length ? `<ul class="onb-pl" aria-label="Matching players">${pl.filter(p => !myP.some(x => String(x.id) === String(p.id))).map(p => `<li><button type="button" class="onb-pb" data-obpl="${esc(JSON.stringify(p))}"><b>${esc(p.name)}</b><small>${esc([p.team, p.league].filter(Boolean).join(' · '))}</small><span>${ic('plus', 16)}Follow</span></button></li>`).join('')}</ul>` : `<p class="onb-note">No player matches “${esc(O.pq)}”.</p>`) : ''}
        ${window.flPlan && !flPlan.can('follows_unlimited') ? `<p class="onb-note">Free follows up to 3 players.</p>` : ''}</div>`;
  }
  function paint(focusSel) {
    const el = O.el; if (!el) return; const last = O.step === STEPS.length - 1;
    const caret = document.activeElement?.selectionStart;
    el.querySelector('.obd-card').innerHTML = `
      <header class="onb-head"><p class="onb-step" id="obStep">Step ${O.step + 1} of ${STEPS.length}</p>
        <h2 id="obTitle" tabindex="-1">${esc(STEPS[O.step][0])}</h2><p class="onb-lead">${esc(STEPS[O.step][1])}</p></header>
      <div class="onb-body">${body()}</div>
      <p class="sr-only" role="status" id="obSay">${esc(O.said)}</p>
      <footer class="onb-foot"><span class="onb-nav"><button type="button" class="fl-btn fl-btn--ghost" data-ob="skip">Skip</button>${hasSel() ? '<button type="button" class="fl-btn fl-btn--ghost" data-ob="clear">Clear selection</button>' : ''}</span>
        <span class="onb-nav">${O.step ? '<button type="button" class="fl-btn" data-ob="back">Back</button>' : ''}<button type="button" class="fl-btn fl-btn--primary" data-ob="${last ? 'finish' : 'next'}">${last ? 'Done' : 'Next'}</button></span></footer>`;
    const f = focusSel ? el.querySelector(focusSel) : el.querySelector('#obTitle');
    f?.focus({ preventScroll: !!focusSel }); if (caret != null && f?.setSelectionRange && f.type === 'search') try { f.setSelectionRange(caret, caret) } catch { /* this element can't take that here: nothing to do */ }
  }
  function open(force, from) {
    if (O.el || (!force && done())) return false;
    O.step = 0; O.sports = [...(window.flHome?.mine?.().sports || [])]; O.from = from || document.activeElement; O.q = ''; O.pq = ''; O.phits = null; O.said = '';
    if (!store.get('fl.tz', '') && deviceTz()) saveTz(deviceTz());   // the device's time zone, kept with the account
    const el = document.createElement('div'); el.className = 'obd'; el.innerHTML = `<div class="obd-scrim" data-ob="scrim"></div><section class="obd-card" role="dialog" aria-modal="true" aria-labelledby="obTitle" aria-describedby="obStep"></section>`;
    document.body.appendChild(el); O.el = el; document.documentElement.classList.add('obd-on'); paint(); return true;
  }
  function close(how) {
    if (!O.el) return; mark(how);
    try { window.flTrack?.(how === 'finished' ? 'onboarding_done' : 'onboarding_skip', { step: O.step + 1, teams: favs().length, players: favPlayers().length }) } catch { /* usage statistics must never break the page */ }
    O.el.remove(); O.el = null; document.documentElement.classList.remove('obd-on');
    if (how === 'finished' && window.flHub?.show) { try { localStorage.removeItem('fl.upTab') } catch { /* storage blocked */ } window.flHub.show() }   // Up next opens on "For you" with the new choices
    (O.from && O.from !== document.body && document.contains(O.from) ? O.from : document.querySelector('#hub h1, .tb-brand'))?.focus?.({ preventScroll: true });   // a first visit opened over nothing: land on Home's heading
  }
  const parse = s => { try { return JSON.parse(s) } catch { return null } };
  /* Clear selection: the sports picked on step 1, or the teams and players followed on step 2 during this setup (what
     was followed before it stays) */
  const hasSel = () => O.step === 0 ? PICKS.some(x => picked(x[0])) : favs().some(f => O.addedT.has(f.id)) || favPlayers().some(p => O.addedP.has(String(p.id)));
  function clearSel() {
    if (O.step === 0) { for (const x of PICKS) if (picked(x[0])) togglePick(x[0]); return }
    for (const f of favs().filter(f => O.addedT.has(f.id))) setFav(f, null);
    for (const p of favPlayers().filter(p => O.addedP.has(String(p.id)))) setPlayer(p, false);
    O.addedT.clear(); O.addedP.clear();
  }
  const say = t => { O.said = t };
  document.addEventListener('click', ev => {
    if (!O.el || !O.el.contains(ev.target)) { const s = ev.target.closest?.('[data-obagain]'); if (s) open(true, s); return }
    const t = ev.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.obpick) { const on = togglePick(d.obpick); say(`${on ? 'Added' : 'Removed'} ${PICKS.find(x => x[0] === d.obpick)?.[1]}.`); return paint(`[data-obpick="${d.obpick}"]`) }
    if (d.oblg) { const on = !favLeagues().includes(d.oblg); setLeague(d.oblg, on); if (on) loadTeams(d.oblg); say(`${on ? 'Following' : 'Stopped following'} ${leagueOf(d.oblg)?.[1] || d.oblg}.`); return paint(`[data-oblg="${CSS.escape(d.oblg)}"]`) }
    if (d.obteam) { const f = parse(d.obteam); if (!f) return; const on = !findFav(f); setFav(f, on ? 'follow' : null); O.addedT[on ? 'add' : 'delete'](f.id); say(on ? `Following ${f.name}.` : `Stopped following ${f.name}.`); return paint(`[data-obteam="${CSS.escape(d.obteam)}"]`) }
    if (d.obpl) { const p = parse(d.obpl); if (!p) return; const on = !favPlayers().some(x => String(x.id) === String(p.id)); setPlayer(p, on); O.addedP[on ? 'add' : 'delete'](String(p.id)); say(on ? `Following ${p.name}.` : `Stopped following ${p.name}.`); return paint('#obPq') }
    if (d.ob === 'next') { O.step = 1; O.said = ''; return paint() }
    if (d.ob === 'back') { O.step = 0; O.said = ''; return paint() }
    if (d.ob === 'clear') { clearSel(); say('Selection cleared.'); return paint('#obTitle') }
    if (d.ob === 'finish') return close('finished');
    if (d.ob === 'skip') return close('skipped');
  });
  document.addEventListener('input', ev => {
    if (!O.el?.contains(ev.target)) return;
    if (ev.target.id === 'obQ') { O.q = ev.target.value; clearTimeout(O.qt); O.qt = setTimeout(() => paint('#obQ'), 150) }
    if (ev.target.id === 'obPq') findPlayers(ev.target.value);
  });
  document.addEventListener('keydown', ev => {
    if (!O.el) return;
    if (ev.key === 'Escape') { if (ev.target.type === 'search' && ev.target.value) return; ev.preventDefault(); return close('skipped') }
    if (ev.key !== 'Tab') return;   // keep focus inside the dialog
    const f = [...O.el.querySelectorAll('button:not([disabled]),input:not([disabled]),h2[tabindex]')].filter(x => x.offsetParent || x.id === 'obTitle'); if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus() } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus() }
  });

  /* first visit: landing on Home, nothing set up yet, not inside a theme preview or the Lab's embed */
  function maybe() {
    let fresh = false; try { fresh = sessionStorage.getItem('fl.newAccount') === '1'; sessionStorage.removeItem('fl.newAccount') } catch { /* storage blocked (private browsing): carry on without it */ }
    if (fresh && window.top === window) return open(true);   // right after sign-up, whatever the page
    if (done() || window.top !== window || /[?&](flpreview|embed)=/.test(location.search) || location.hash) return;
    let has = false; try { has = (window.S?.fav || []).length || JSON.parse(localStorage.getItem('fl.favSports') || '[]').length || localStorage.getItem('fl.homeSkip') } catch { /* storage blocked (private browsing): carry on without it */ }
    if (has) return mark('had-setup');
    open();
  }
  // signing up inside the app (no reload): open as soon as the new account is in
  document.addEventListener('fl:me', () => { let f = false; try { f = sessionStorage.getItem('fl.newAccount') === '1' } catch { /* storage blocked (private browsing): carry on without it */ } if (f && window.S?.me && !O.el) setTimeout(maybe, 400) });
  if (document.readyState === 'complete') setTimeout(maybe, 1200); else addEventListener('load', () => setTimeout(maybe, 1200));

  const settingsCard = () => `<section class="card feature st-card" aria-labelledby="stObH"><p class="st-crumb">Settings › Home</p><div class="st-h"><h2 id="stObH">Home setup</h2></div>
    <div class="st-rows"><div class="st-row"><div class="st-l"><span>Set up Home again</span><small>Pick your sports, then the teams and players to follow. What you already have is kept.</small></div>
      <div class="st-c"><button type="button" class="bt ghost" data-obagain>Set up Home again</button></div></div></div></section>`;
  const LEVELS = [['fav', 'Favorite', 'First on Home'], ['follow', 'Follow', 'On Home, with alerts'], ['quiet', 'Quiet', 'On Home, no alerts']];
  window.flOnboard = { open: () => open(true), done, settingsCard, LEVELS };
})();
