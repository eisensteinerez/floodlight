/* Floodlight · the soccer match centre: competitions rail, fixtures list, match sheet, and the app's start-up (init at the end).
   Moved out of index.html as it was (Prompt 4), still a classic script that shares the page's globals (S, $, LG...). */
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const BASE2 = 'https://site.api.espn.com/apis/v2/sports/soccer';
const LEAGUES = [
  ['Europe','eng.1','Premier League','England'],['Europe','esp.1','LALIGA','Spain'],['Europe','ger.1','Bundesliga','Germany'],
  ['Europe','ita.1','Serie A','Italy'],['Europe','fra.1','Ligue 1','France'],['Europe','por.1','Primeira Liga','Portugal'],
  ['Europe','ned.1','Eredivisie','Netherlands'],['Europe','sco.1','Scottish Premiership','Scotland'],['Europe','tur.1','Süper Lig','Turkey'],
  ['Europe','eng.2','Championship','England'],['Europe','isr.1','Israeli Premier League','Israel'],
  ['UEFA','uefa.champions','Champions League','UEFA'],['UEFA','uefa.europa','Europa League','UEFA'],['UEFA','uefa.europa.conf','Conference League','UEFA'],
  ['Domestic cups','eng.fa','FA Cup','England'],['Domestic cups','eng.league_cup','Carabao Cup','England'],['Domestic cups','esp.copa_del_rey','Copa del Rey','Spain'],
  ['Domestic cups','ger.dfb_pokal','DFB-Pokal','Germany'],['Domestic cups','ita.coppa_italia','Coppa Italia','Italy'],
  ['Americas','usa.1','MLS','USA & Canada'],['Americas','mex.1','Liga MX','Mexico'],['Americas','usa.nwsl','NWSL','USA'],
  ['Americas','concacaf.champions','Concacaf Champions Cup','Concacaf'],['Americas','concacaf.leagues.cup','Leagues Cup','MLS & Liga MX'],
  ['South America','conmebol.libertadores','Libertadores','CONMEBOL'],['South America','conmebol.sudamericana','Sudamericana','CONMEBOL'],
  ['South America','arg.1','Liga Profesional','Argentina'],['South America','bra.1','Brasileirão','Brazil'],
  ['Asia','ksa.1','Saudi Pro League','Saudi Arabia'],
  ['International','fifa.world','World Cup','FIFA'],['International','fifa.cwc','Club World Cup','FIFA'],['International','uefa.euro','Euros','UEFA'],
  ['International','conmebol.america','Copa América','CONMEBOL'],['International','concacaf.gold','Gold Cup','Concacaf'],
  ['International','caf.nations','Africa Cup of Nations','CAF'],['International','afc.asian.cup','Asian Cup','AFC'],
  ['International','uefa.nations','UEFA Nations League','UEFA'],['International','concacaf.nations.league','Concacaf Nations League','Concacaf'],
  ['International','fifa.friendly','Friendlies','International'],
].map(([region,slug,name,area])=>({region,slug,key:slug,name,area,logo:null}));
const LG = Object.fromEntries(LEAGUES.map(l=>[l.slug,l]));
const OTHER = {region:'More',slug:'all',key:'other',name:'Other competitions',area:'Worldwide',logo:null};
LG.all = OTHER; LG.other = OTHER;

// match lookups also see matches opened from another day's fixture list (S.extra)
class EvMap extends Map { get(k){ return super.get(k) ?? S.extra?.get(k) } }
const S = {
  date: new Date(), filter: 'all', q: '', events: new EvMap(), byLeague: {}, sel: null, tab: 'pitch', pitchMode: 'shots',
  summary: null, standings: {}, loading: true, lastSync: null, stack: [], curTabs: null,
};
window.S = S;   // other files (home.js, pages.js) read the page state through window
const prevScores = new Map();
const $ = id => document.getElementById(id);
const { esc } = flCore;
const ymd = d => d.getFullYear() + String(d.getMonth()+1).padStart(2,'0') + String(d.getDate()).padStart(2,'0');
const sameDay = (a,b) => ymd(a) === ymd(b);
const store = { get(k,d){ try{ const v = localStorage.getItem(k); return v==null?d:JSON.parse(v) }catch{ return d } }, set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)) }catch { /* storage blocked (private browsing): carry on without it */ } } };

/* ---------- colours ---------- */
function hex(c){ c = (c||'').replace('#',''); return /^[0-9a-f]{6}$/i.test(c) ? '#'+c : null }
function rgb(h){ const n = parseInt(h.slice(1),16); return [n>>16&255, n>>8&255, n&255] }
function dist(a,b){ const x=rgb(a), y=rgb(b); return Math.hypot(x[0]-y[0], x[1]-y[1], x[2]-y[2]) }
function hsl(h){ const [r,g,b] = rgb(h).map(v=>v/255); const mx = Math.max(r,g,b), mn = Math.min(r,g,b), d = mx-mn; let H = 0;
  if (d) H = mx===r ? ((g-b)/d)%6 : mx===g ? (b-r)/d+2 : (r-g)/d+4; H = (H*60+360)%360; const L = (mx+mn)/2; return [H, d ? d/(1-Math.abs(2*L-1)) : 0, L] }
function lum(h){ const [r,g,b] = rgb(h).map(v=>{v/=255; return v<=.03928? v/12.92 : ((v+.055)/1.055)**2.4}); return .2126*r+.7152*g+.0722*b }
// Pick a usable team colour: avoid near-white/near-black, and keep home and away visually apart.
function teamColors(h, a){
  const ok = c => c && lum(c) > .03 && lum(c) < .85;
  let hc = ok(hex(h.color)) ? hex(h.color) : ok(hex(h.alt)) ? hex(h.alt) : '#3D6FD9';
  let ac = ok(hex(a.color)) ? hex(a.color) : ok(hex(a.alt)) ? hex(a.alt) : '#D9563D';
  const clash = (x, y) => { const [hx, sx] = hsl(x), [hy, sy] = hsl(y); const dh = Math.min(Math.abs(hx-hy), 360-Math.abs(hx-hy));
    return dist(x, y) < 110 || (sx > .25 && sy > .25 && dh < 35) };
  if (clash(hc, ac)) { const alt = hex(a.alt); ac = ok(alt) && !clash(hc, alt) ? alt : ['#2F6FED','#F2A516','#16A085','#E04A4A'].find(c => !clash(hc, c)); }
  return [hc, ac];
}

/* ---------- data ---------- */
const inFlight = new Map();   // callers asking for the same address at the same moment share one request
function getJSON(url){
  if (inFlight.has(url)) return inFlight.get(url);
  const p = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json() }).finally(() => inFlight.delete(url));
  inFlight.set(url, p); return p;
}

function norm(ev, slug){
  const c = ev.competitions?.[0]; if (!c) return null;
  const side = ha => { const x = c.competitors.find(t=>t.homeAway===ha) || {}; const t = x.team || {};
    if (t.id) teamNames.set(String(t.id), t.displayName || t.name);
    let logo = t.logo || t.logos?.[0]?.href;
    if ((!logo || /default-team-logo/.test(logo)) && (t.displayName || t.name)) logo = `/api/img/team?name=${encodeURIComponent(t.displayName || t.name)}`;
    return { id: t.id, name: t.shortDisplayName || t.displayName || t.name, full: t.displayName, abbr: t.abbreviation, logo,
      color: t.color, alt: t.alternateColor, score: (typeof x.score === 'object' && x.score ? x.score.displayValue : x.score) ?? '', winner: x.winner, form: x.form || '', shootout: x.shootoutScore } };
  const st = c.status?.type || ev.status?.type || {};
  const home = side('home'), away = side('away');
  const [hc, ac] = teamColors(home, away);
  let league = LG[slug];
  if (slug === 'all') league = { ...OTHER, name: prettySeason(ev.season?.slug) };
  // a match from the all-competitions list names its league only by number (uid "s:600~l:23~e:…"): the list's own
  // league index turns that into the league's address, which is what its table is asked by
  const real = slug === 'all' ? ALL_LG.get((/~l:(\d+)/.exec(ev.uid || '') || [])[1]) : null;
  return { id: ev.id, slug, ...(real ? { summarySlug: real } : {}), league, date: new Date(ev.date), state: st.state, completed: st.completed, detail: st.shortDetail || st.detail || '', desc: st.description,
    clock: c.status?.displayClock, home, away, hc, ac, venue: c.venue?.fullName, city: c.venue?.address?.city, note: c.notes?.[0]?.headline || '',
    broadcast: c.broadcasts?.flatMap(b=>b.names||[]).join(', ') || '',
    goals: (c.details || []).filter(d => d.scoringPlay).map(d => ({ t: String(d.team?.id || ''), min: d.clock?.displayValue || '', who: d.athletesInvolved?.[0]?.shortName || d.athletesInvolved?.[0]?.displayName || '', og: !!d.ownGoal, pen: !!d.penaltyKick })) };
}
function prettySeason(s){
  if (!s) return 'Other competitions';
  const t = s.replace(/^\d{4}(-\d{2,4})?-/, '').replace(/-/g,' ').trim();
  if (!t || /^(league phase|regular season|group stage|round of \d+|knockout.*|final|semifinals?|quarterfinals?)$/i.test(t)) return 'Other competitions';
  return t.replace(/\b(fifa|uefa|afc|caf|u \d+)\b/gi, m=>m.toUpperCase().replace(' ','-')).replace(/\b[a-z]/g, m=>m.toUpperCase());
}

const ALL_LG = new Map();   // ESPN league number -> its address ("23" -> "eng.1"), from the all-competitions list
let loadSeq = 0;
async function loadDay(slugs){
  const seq = ++loadSeq; const day = ymd(S.date);
  setSync(true);
  const list = (slugs || [...LEAGUES.map(l=>l.slug), 'all']).filter(s => !FM_SOURCE[s]);
  // FotMob (the Israeli league) only where it shows: the Soccer page (live review 5:40, Dec 8: every page load asked)
  const fmList = Object.keys(FM_SOURCE).filter(s => (!slugs || slugs.includes(s)) && fmWanted());
  const fmDone = Promise.allSettled(fmList.map(s => fmLeague(s)));
  const results = await Promise.allSettled(list.map(slug => getJSON(`${BASE}/${slug}/scoreboard?dates=${day}`).then(d=>({slug,d}))));
  if (seq !== loadSeq) return;
  let kept = null; const stale = new Set();
  if (!slugs) {
    // a league whose scoreboard didn't answer this time keeps its last good matches for the same day (live review
    // 2:25 ET: one refresh with most leagues late emptied the list, "Nothing has loaded yet", live 16 to 3). The list's
    // "as of" time only moves when a scoreboard answered, so kept matches are never passed off as fresh.
    const failed = new Set(list.filter((sl, i) => results[i].status !== 'fulfilled'));
    kept = S.eventsDay === day ? S.events : null;
    S.events = new EvMap(); S.byLeague = {};
    if (kept) for (const [id, e] of kept) if (e.src !== 'fm' && failed.has(e.slug)) { S.events.set(id, e); stale.add(id) }
  }
  S.eventsDay = day;
  const anyOk = results.some(r => r.status === 'fulfilled');
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    const { slug, d } = r.value;
    if (slug !== 'all') { const lg = d.leagues?.[0]; if (lg && LG[slug]) { LG[slug].logo = lg.logos?.[0]?.href || LG[slug].logo; } }
    else for (const lg of d.leagues || []) if (lg.id && lg.slug) ALL_LG.set(String(lg.id), lg.slug);
    for (const ev of d.events || []) {
      if (slug === 'all' && S.events.has(ev.id) && S.events.get(ev.id).slug !== 'all' && !stale.has(ev.id)) continue;   // a fresh copy beats a kept one
      const m = norm(ev, slug); if (!m) continue;
      S.events.set(ev.id, m);
    }
  }
  await fmDone; if (seq !== loadSeq) return;
  const fmRes = await Promise.allSettled(fmList.map(loadFMDay));
  // the same for a FotMob league that didn't answer: its last good matches from this day stay
  if (kept) fmList.forEach((sl, i) => { if (fmRes[i].status !== 'fulfilled') for (const [id, e] of kept) if (e.src === 'fm' && e.slug === sl && !S.events.has(id)) S.events.set(id, e) });
  if (!slugs) flDays.mark('soccer', '', S.date, S.events.size);   // the date strip's dot for this day
  detectGoals();
  S.loading = false; if (anyOk) S.lastSync = new Date();   // "as of" only moves when a scoreboard actually answered
  setSync(false);
  render();
  loadListOdds().catch(() => {});
  if (S.sel && S.events.has(S.sel)) refreshSheetHero();
}
function detectGoals(){
  for (const e of S.events.values()) {
    const key = e.id, now = [+e.home.score||0, +e.away.score||0];
    const was = prevScores.get(key);
    if (was && e.state === 'in') {
      if (now[0] > was[0]) goal(e, 'home'); else if (now[1] > was[1]) goal(e, 'away');
    }
    prevScores.set(key, now);
  }
}
function goal(e, side){
  const t = e[side];
  const el = document.createElement('div'); el.className = 'toast';
  el.innerHTML = `<b>Goal</b><span>${esc(t.name)}<br><span class="num" style="opacity:.7">${esc(e.home.abbr)} ${esc(e.home.score)}–${esc(e.away.score)} ${esc(e.away.abbr)} · ${esc(e.clock)}</span></span>`;
  el.onclick = () => select(e.id);
  $('toasts').appendChild(el); setTimeout(()=>el.remove(), 9000);
  if (store.get('fl.alerts', true)) $('announce').textContent = `Goal for ${t.full||t.name}. ${e.home.name} ${e.home.score}, ${e.away.name} ${e.away.score}, ${e.clock}.`;
  requestAnimationFrame(()=>{ const c = document.querySelector(`[data-ev="${e.id}"]`); c && c.classList.add('goal-flash'); });
}
function setSync(busy){
  $('sync').classList.toggle('busy', busy);
  $('syncTxt').textContent = busy ? 'Updating' : (S.lastSync ? 'Live · ' + S.lastSync.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'}) : '');
}

/* ---------- list rendering ---------- */
// S.scope is the league you picked (or null for every league); S.filter is All / Live / On TV / My teams inside it
const QUICK = ['all','live','tv','fav'];
const scopeLeague = () => S.scope && S.scope !== 'other' && LG[S.scope] ? S.scope : null;
const quickOk = e => S.filter === 'live' ? e.state === 'in' : S.filter === 'tv' ? !!e.broadcast : S.filter === 'fav' ? (isFav(e.home.id) || isFav(e.away.id)) : true;
const QUICK_LABEL = { live: 'Live', tv: 'On TV', fav: 'My teams' };
const favLeagueList = () => S.favLeagues.filter(sl => LG[sl] && sl !== 'all').map(sl => LG[sl]);
function visibleEvents(){
  const q = S.q.trim().toLowerCase();
  return [...S.events.values()].filter(e => {
    if (!quickOk(e)) return false;
    if (S.scope && LG[S.scope] && e.slug !== LG[S.scope].slug) return false;
    if (q && !(`${e.home.full} ${e.away.full} ${e.home.name} ${e.away.name} ${e.league.name}`.toLowerCase().includes(q))) return false;
    return true;
  });
}
const stateRank = s => s === 'in' ? 0 : s === 'pre' ? 1 : 2;
// On the Soccer list the league pills sit under the date strip and the side rail gives way to them; every other screen
// keeps the pills where its own layout expects them (above the list).
function mdDock(on){
  const sh = document.querySelector('.shell'), ch = $('chips'), host = $('fldHost'); if (!sh || !ch || !host) return;
  sh.classList.toggle('md-soccer', on);
  if (on) { if (ch.previousElementSibling !== host) host.after(ch) } else if (ch.parentElement !== sh) sh.insertBefore(ch, $('list'));
}
// a scoreboard marked late (or back) after the list drew: an empty soccer list draws again so it says one thing (states.js)
document.addEventListener('fl:feeds', () => { try { if (S.sport === 'soccer' && !S.page && !S.loading && !document.querySelector('#groups [data-ev]')) window.render() } catch (e) { window.flLog?.('soccer', e) } });
function render(){
  document.querySelectorAll('.sport-sw button').forEach(b => { const on = b.dataset.sport === S.sport; b.classList.toggle('on', on); b.setAttribute('aria-selected', on);
    if (on && b.parentElement.scrollWidth > b.parentElement.clientWidth) b.parentElement.scrollLeft = Math.max(0, b.offsetLeft - b.parentElement.offsetLeft - 40) });
  mdDock(S.sport !== 'basketball' && S.sport !== 'football' && S.page !== 'transfers' && S.page !== 'picks');
  if (S.sport === 'basketball') {   // basketball has its own screen (basketball.js)
    $('list').hidden = true; $('market').hidden = true; $('picks').hidden = true; $('fb').hidden = true; $('bb').hidden = false; $('chips').classList.remove('mk-hide');
    document.querySelector('.shell').classList.remove('mk-page');
    renderBasketball(); bbTicker(); return;
  }
  $('bb').hidden = true;
  if (S.sport === 'football') {   // American football has its own screen (football.js)
    $('list').hidden = true; $('market').hidden = true; $('picks').hidden = true; $('fb').hidden = false; $('chips').classList.add('mk-hide');
    document.querySelector('.shell').classList.remove('mk-page');
    renderFootball(); fbTicker(); return;
  }
  $('fb').hidden = true;
  const mk = S.page === 'transfers', pk = S.page === 'picks';
  $('list').hidden = mk || pk; $('market').hidden = !mk; $('picks').hidden = !pk; document.querySelector('.shell').classList.toggle('mk-page', mk); $('chips').classList.toggle('mk-hide', mk);
  if (mk) { renderRail(); renderTicker(); renderQuick(); renderMarket(); return }
  if (pk) { renderRail(); renderTicker(); renderQuick(); renderPicks(); return }
  renderDates(); renderRail(); renderTicker(); renderQuick();
  const evs = visibleEvents();
  const groups = new Map();
  const order = [...S.favLeagues, ...hubLeagues().map(l=>l.slug).filter(sl => !S.favLeagues.includes(sl)), 'all'];   // starred leagues first, then the bigger leagues
  evs.sort((a,b) => order.indexOf(a.slug) - order.indexOf(b.slug) || stateRank(a.state) - stateRank(b.state) || a.date - b.date);
  if (S.sort === 'time') evs.sort((a,b) => stateRank(a.state) - stateRank(b.state) || a.date - b.date);
  for (const e of evs) { const k = S.sort === 'time' ? 'time' : e.slug + '|' + e.league.name; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e) }
  const live = evs.filter(e=>e.state==='in').length;
  const today = sameDay(S.date, new Date());
  $('listTitle').textContent = S.scope && LG[S.scope] ? LG[S.scope].name + (S.filter !== 'all' ? ' · ' + QUICK_LABEL[S.filter] : '') : S.filter === 'live' ? 'Live now' : S.filter === 'tv' ? 'On TV' : S.filter === 'fav' ? 'My teams' : today ? 'Today' : S.date.toLocaleDateString([], {weekday:'long', day:'numeric', month:'short', ...(S.date.getFullYear() !== new Date().getFullYear() ? {year:'numeric'} : {})});
  /* the scoreboard failed and nothing is on screen: the line above the list (states.js, with Try again) says so, and the
     list says nothing more, never "0 matches · Updated" or "No matches" beside it (v3 fix round, QA P2-21) */
  const late = !evs.length && !S.q && !S.loading && !!(window.flFeeds?.delayedFor?.('soccer') || []).length;
  $('listCount').innerHTML = late ? '' : `${evs.length} match${evs.length===1?'':'es'}${live ? ` · <span class="pill live">${live} live</span>` : ''}${S.lastSync ? ` · <span class="md-upd">${flCore.asOf(S.lastSync, 'Updated')}</span>` : ''}`;
  $('lgInfo')?.remove();
  if (scopeLeague()) $('listCount').insertAdjacentHTML('afterend', `<button class="btn ghost lginfo" id="lgInfo" data-act="lginfo">Table, top scorers & odds</button>`);
  $('lgModes')?.remove();
  if (scopeLeague()) $('lgInfo').insertAdjacentHTML('afterend', leagueModesHTML());
  if (leagueModeOn()) return renderLeagueSched();
  if (S.loading) return;
  if (late) { $('groups').innerHTML = ''; return }
  if (!evs.length) {
    $('groups').innerHTML = flKit.empty({ icon: S.q ? 'search' : S.filter==='live' ? 'live' : S.filter==='fav' ? 'star' : 'calendar',
      title: S.filter==='live' ? (S.scope && LG[S.scope] ? `Nothing live in ${LG[S.scope].name}` : 'Nothing live right now') : S.filter==='fav' && S.scope ? `None of your teams play in ${LG[S.scope].name} today` : 'No matches',
      body: S.q ? `No matches on this day include “${S.q}”.` : S.filter==='live' ? 'Switch to All matches to see what kicks off later.' : 'Try another day or competition.',
      actions: S.q ? [{ label: 'Clear search and show all matches', attrs: 'data-act="clearq"' }] : S.filter==='live' ? [{ label: 'Show all matches', attrs: 'data-f="all"' }] : null });
    return;
  }
  mdForecasts();
  if (S.view === 'rows') {   // compact: one card per league, a row per match
    const favNow = S.filter === 'all' && !S.q && !S.scope && S.fav.length ? evs.filter(e => isFav(e.home.id) || isFav(e.away.id)) : [];
    const favHTML = favNow.length ? mdGroup({ name: 'My teams', sub: `${favNow.length} match${favNow.length>1?'es':''}`, star: true }, favNow) : '';
    $('groups').innerHTML = favHTML + [...groups.values()].map(list => {
      if (S.sort === 'time') return mdGroup({ name: 'By kick-off time' }, list, true);
      const lg = list[0].league;
      return mdGroup({ name: lg.name, sub: lg.area, logo: lg.logo, key: LG[list[0].slug] && list[0].slug !== 'all' && !S.scope ? list[0].slug : '' }, list);
    }).join('');
    return;
  }
  // the feed: live first, then to come, then finished; inside each, the bigger league first, then the clock
  const rank = e => { const i = order.indexOf(e.slug); return i < 0 ? 999 : i };
  const sec = (title, list, cls = '') => list.length ? `<section class="md-sec ${cls}" aria-label="${esc(title)}"><h3 class="md-sec-h">${cls === 'live' ? '<i aria-hidden="true"></i>' : ''}${esc(title)}<span class="num">${list.length}</span></h3><div class="md-feed">${list.map(e => mdCard(e)).join('')}</div></section>` : '';
  // the day's lead match gets one wide card on top and is not listed a second time
  const o = spotOpts(), lead = S.filter === 'all' && !S.q && evs.length >= 2 ? flSoccerRank.rank(evs, o)[0] : null;
  const over = !evs.some(e => e.state !== 'post'), because = lead ? flSoccerRank.why(lead, evs, o) : '';
  const spot = lead ? `<section class="md-lead" aria-label="${over ? 'Top result' : 'Featured match'}">${over ? `<h3 class="md-sec-h">${sameDay(S.date, new Date()) ? 'Today’s results' : 'Results'}</h3>` : ''}${mdCard(lead, 'gc-lead')}${because ? `<p class="md-why">Featured because ${esc(because)}</p>` : ''}${over ? nextUpHTML() : ''}</section>` : '';
  const by = (st, cmp) => evs.filter(e => e.state === st && e !== lead).sort(cmp);
  $('groups').innerHTML = (S.filter === 'all' && !S.q ? mdEdges(evs) : '') + spot
    + sec('Live now', by('in', (a, b) => rank(a) - rank(b) || (matchMinute(b) ?? 0) - (matchMinute(a) ?? 0)), 'live')
    + sec('Upcoming', by('pre', (a, b) => a.date - b.date || rank(a) - rank(b)))
    + sec('Final', by('post', (a, b) => rank(a) - rank(b) || b.date - a.date));
}
/* ---------- the hub list: one card per league, one row per match ----------
   A row gives the kick-off time or the live minute, both crests and the score, Floodlight's lean with how sure it is,
   and two bars: the model's chance for that lean beside the market's. The lean is the forecast the Predictions page
   lists (/api/forecast/list), made before kick-off; the market is that forecast's own reading, or Kalshi's price for
   the match. A match with neither shows neither: nothing is estimated here. */
// the table the Tables button opens: the league picked in the pills, else the biggest league with a match on the day shown, else the Premier League
function mdTableLeague(){
  if (S.scope && LG[S.scope] && S.scope !== 'all') return S.scope;
  const on = new Set([...S.events.values()].map(e => e.slug));
  return hubLeagues().map(l => l.slug).find(sl => on.has(sl) && LG[sl]) || 'eng.1';
}
const HUB_TOP = ['eng.1','uefa.champions','esp.1','ita.1','ger.1','fra.1','usa.1'];   // the bigger leagues lead the pills and the list
const hubLeagues = () => [...HUB_TOP.map(sl => LG[sl]), ...LEAGUES.filter(l => !HUB_TOP.includes(l.slug))];
const MDF = { list: null, at: 0, busy: false };
function mdForecasts(){
  if (MDF.busy || (MDF.list && Date.now() - MDF.at < 10 * 60000)) return;
  MDF.busy = true;
  getJSON('/api/forecast/list').then(d => { MDF.list = (d.matches || []).filter(m => !m.sport || m.sport === 'soccer') }, () => { MDF.list = MDF.list || [] })
    .finally(() => { MDF.busy = false; MDF.at = Date.now(); if (MDF.list.length && S.sport === 'soccer' && S.page !== 'transfers' && S.page !== 'picks') render() });
}
// the forecast for a match: both names have to fit, and the kick-off has to be the same day (two sides can meet twice in a month)
function mdForecast(e){
  if (!MDF.list?.length) return null;
  const fit = (x, t) => Math.max(teamSim(x, t.full), teamSim(x, t.name)) >= .85;
  return MDF.list.find(m => m.pick && fit(m.home, e.home) && fit(m.away, e.away) && (!m.ko || Math.abs(m.ko * 1000 - e.date) < 36 * 36e5)) || null;
}
function mdOwn(e){
  let P; try { P = predict(e); if (P.ready) P = fcApplySoccer(e, P) } catch (err) { window.flLog?.('soccer', err); return null }
  if (!P.ready) { if (P.reason === 'loading') S.mdWait = true; return null }   // the table is on its way: the list redraws once when it lands
  const probs = P.final || P.model || {}, p = probs[P.pick];
  return Number.isFinite(p) && MD_CONF[P.conf] ? { pick: P.pick, p, conf: P.conf, probs } : null;
}
const MD_CONF = { Strong: ['Strong lean', 'hi'], Lean: ['Lean', 'mid'], 'Toss-up': ['Toss-up', 'lo'] };
function mdLean(e){
  const m = mdForecast(e), kx = e.state !== 'post' ? S.odds.get(e.id)?.ml : null;
  if (!m && e.state === 'pre') {   // no forecast listed: the page's own prediction for the match, the one its page shows
    const own = mdOwn(e);
    if (own) return { pick: own.pick, model: own.p, market: kx?.[own.pick]?.p ?? null, conf: own.conf, hit: null };
  }
  if (!m) {   // no prediction at all: the market alone, if there is one
    if (!kx?.home || !kx?.away) return null;
    const k = ['home','draw','away'].filter(x => kx[x]).reduce((a, b) => kx[b].p > kx[a].p ? b : a);
    return { pick: k, model: null, market: kx[k].p, conf: null };
  }
  const model = m.probs?.[m.pick] ?? m.top ?? null, market = m.market?.[m.pick] ?? kx?.[m.pick]?.p ?? null;
  let hit = null;
  if (e.state === 'post' && e.home.score !== '' && e.away.score !== '') { const h = +e.home.score, a = +e.away.score; hit = (h > a ? 'home' : a > h ? 'away' : 'draw') === m.pick }
  return { pick: m.pick, model, market, conf: MD_CONF[m.conf] ? m.conf : null, hit };
}
const mdPickName = (e, k, long) => k === 'draw' ? 'Draw' : long ? e[k].name : (e[k].abbr || e[k].name);
// two bars on one scale: ours in the accent, the market's in grey, each with its figure
function mdBars(L, cls = ''){
  const bar = (label, v, k) => v == null ? '' : `<span class="md-bar ${k}"><em>${label}</em><i><u style="width:${Math.max(2, Math.min(100, v * 100)).toFixed(0)}%"></u></i><b class="num">${pct(v)}%</b></span>`;
  return `<span class="md-mm ${cls}">${bar('Model', L.model, 'mdl')}${bar('Market', L.market, 'mkt')}</span>`;
}
function mdCrest(t){ return `<img class="md-crest" src="${esc(t.logo || '')}" alt="" data-name="${esc(t.name || '')}" loading="lazy" decoding="async" width="24" height="24">` }
function mdRow(e, lgName){
  const st = e.state, live = st === 'in', post = st === 'post', hs = +e.home.score, as = +e.away.score, L = mdLean(e);
  const hm = e.date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), [clk, ap] = hm.split(/\s/);
  const off = st === 'pre' && /postpon|cancel|delay|abandon/i.test(e.detail) ? e.detail : '';
  const when = live ? `<b class="md-min num">${esc(/half/i.test(e.detail) ? 'HT' : e.clock || 'Live')}</b><small>Live</small>` : post ? `<b class="md-ft">${esc((e.detail || 'FT').replace('Full Time', 'FT'))}</b>`
    : off ? `<b class="md-ft">${esc(off)}</b>` : `<b class="md-ko num">${esc(clk)}</b>${ap ? `<small>${esc(ap)}</small>` : ''}`;
  const side = (t, lose) => `<span class="md-t${lose ? ' lose' : ''}">${mdCrest(t)}<span class="md-n">${esc(t.name)}</span>${st === 'pre' ? '' : `<b class="md-s num">${esc(t.score)}</b>`}</span>`;
  const tag = L?.conf ? `<span class="md-tag ${MD_CONF[L.conf][1]}">${MD_CONF[L.conf][0]}</span>` : L ? '<span class="md-tag lo">Market favourite</span>' : '';
  const res = L?.hit == null ? '' : `<span class="md-tag ${L.hit ? 'hit' : 'miss'}">${L.hit ? 'Hit' : 'Miss'}</span>`;
  const lean = L ? `<span class="md-lean">${tag}${res}<b>${esc(mdPickName(e, L.pick, true))}</b></span>${mdBars(L)}` : '<span class="md-lean none"></span><span class="md-mm none"></span>';
  const said = L ? ` ${L.conf ? `Floodlight’s lean, made before kick-off: ${mdPickName(e, L.pick, true)}, ${MD_CONF[L.conf][0].toLowerCase()}, model ${pct(L.model)} percent` : `Market favourite: ${mdPickName(e, L.pick, true)}`}${L.market != null ? `, market ${pct(L.market)} percent` : ''}${L.hit == null ? '' : L.hit ? '. It hit' : '. It missed'}.` : '';
  return `<button type="button" class="md-row is-${live ? 'live' : post ? 'final' : 'pre'}${S.sel === e.id ? ' sel' : ''}${L ? '' : ' no-lean'}" data-ev="${esc(e.id)}" aria-label="${esc(spoken(e) + said)}">
    <span class="md-when" aria-hidden="true">${when}</span>
    <span class="md-teams" aria-hidden="true">${side(e.home, post && hs < as)}${side(e.away, post && as < hs)}${lgName ? `<small class="md-lgn">${esc(lgName)}</small>` : ''}</span>
    <span class="md-side" aria-hidden="true">${lean}</span></button>`;
}
// the big card of the feed: cards.js draws it (o.gc); the pick strip links to the match's props in the Lab
function mdPick(e){
  const L = mdLean(e); if (!L) return null;
  const name = L.pick === 'draw' ? 'Draw' : e[L.pick].name;
  const said = `${L.conf ? `Floodlight’s lean, made before kick-off: ${name}, ${MD_CONF[L.conf][0].toLowerCase()}, model ${pct(L.model)} percent` : `Market favourite: ${name}`}${L.market != null ? `, market ${pct(L.market)} percent` : ''}${L.hit == null ? '' : L.hit ? '. It hit' : '. It missed'}`;
  return { name, tag: L.conf ? MD_CONF[L.conf][0] : 'Market favourite', tone: L.conf ? MD_CONF[L.conf][1] : 'lo', model: L.model, market: L.market, label: 'Floodlight', hit: L.hit, said, ...(L.conf && L.model != null && e.state === 'pre' ? { note: `Our prediction ${pct(L.model)}%` } : {}),
    href: `#/lab/explorer?sport=soccer&q=${encodeURIComponent(e.home.name)}`, hrefLabel: `Open the props for ${e.home.name} v ${e.away.name} in the Lab` };
}
// the win chance along the bottom of a card: the model's three-way split, or the market's when there is no forecast
function mdSliver(e){
  if (e.state === 'post') return null;
  const m = mdForecast(e), kx = S.odds.get(e.id)?.ml;
  if (m?.probs?.home != null && m.probs.away != null) return { a: m.probs.home, d: m.probs.draw || 0, b: m.probs.away, title: 'Win chance, Floodlight model' };
  const own = !m && e.state === 'pre' ? mdOwn(e) : null;
  if (Number.isFinite(own?.probs.home) && Number.isFinite(own?.probs.away)) return { a: own.probs.home, d: own.probs.draw || 0, b: own.probs.away, title: 'Win chance, Floodlight model' };
  if (kx?.home && kx?.away) return { a: kx.home.p, d: kx.draw?.p || 0, b: kx.away.p, title: 'Win chance, market' };
  return null;
}
/* Best edges today: the upcoming matches where Floodlight's own chance for its pick is furthest above the market's
   price for the same result. Ours is the model's number (the forecast list, or the page's own prediction); the market
   is only what it is measured against. Under two points is noise and is left out; with no market price there is no
   edge to state. The line under the strip says how many matches were compared. */
function mdEdges(evs){
  const pre = evs.filter(e => e.state === 'pre'), both = pre.map(e => ({ e, L: mdLean(e) })).filter(x => x.L?.conf && x.L.model != null && x.L.market != null);
  const top = both.map(x => ({ ...x, gap: (x.L.model - x.L.market) * 100 })).filter(x => x.gap >= 2).sort((a, b) => b.gap - a.gap).slice(0, 3);
  if (!top.length) return '';
  return `<section class="md-edges" aria-label="Best edges today"><h3 class="md-edges-h">Best edges ${sameDay(S.date, new Date()) ? 'today' : 'this day'}<span class="num">${top.length}</span></h3>
    <div class="md-edges-l">${top.map(({ e, L, gap }) => { const name = L.pick === 'draw' ? 'Draw' : e[L.pick].name;
      return `<button type="button" class="md-edge" data-ev="${esc(e.id)}" aria-label="${esc(`${e.home.name} v ${e.away.name}: ${name}, Floodlight ${pct(L.model)} percent, market ${pct(L.market)} percent, ${gap.toFixed(1)} points above the market. Open the match`)}">
        <span class="md-edge-m">${esc(e.home.name)} v ${esc(e.away.name)}<small>${esc(e.league.name || '')} · ${esc(e.date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</small></span>
        <span class="md-edge-p"><span class="gc-tag ${MD_CONF[L.conf][1]}">${MD_CONF[L.conf][0]}</span><b>${esc(name)}</b></span>
        ${window.flKit?.mvm ? flKit.mvm({ ours: L.model, market: L.market }) : ''}</button>` }).join('')}</div>
    <p class="md-why">Floodlight’s model against the market price, ${both.length} upcoming match${both.length === 1 ? '' : 'es'} with both compared. A research estimate, not a guarantee.</p></section>`;
}
function mdCard(e, lead = ''){
  const f = cardFacts(e), g = (e.goals || []).slice(-3).map(x => `${x.who} ${x.min}`).join(' · ');
  return flCard({ ...f, gc: true, cls: [lead, S.sel === e.id ? 'sel' : ''].filter(Boolean).join(' '), lg: e.league.name, lgLogo: e.league.logo, under: '', extra: g && e.state !== 'pre' ? `<span class="gc-goals">${esc(g)}</span>` : '', sliver: mdSliver(e), pick: mdPick(e) });
}
function mdGroup(h, list, showLg){
  const live = list.filter(e => e.state === 'in').length, rows = [...list].sort((a, b) => stateRank(a.state) - stateRank(b.state) || a.date - b.date);
  return `<section class="card md-lg" aria-label="${esc(h.name)}"><header class="md-lg-h">${h.logo ? `<img src="${esc(h.logo)}" alt="" data-name="${esc(h.name)}" width="22" height="22">` : h.star ? `<span class="md-star" aria-hidden="true">${flIcon('star', 18, { fill: true })}</span>` : ''}
      <h3>${esc(h.name)}</h3>${h.sub ? `<span class="md-lg-sub">${esc(h.sub)}</span>` : ''}${live ? `<span class="md-livec"><i aria-hidden="true"></i>${live} live</span>` : ''}
      ${h.key ? `<button type="button" class="md-lg-go" data-f="${esc(h.key)}" aria-label="${esc(h.name)}: table and fixtures">Table<span aria-hidden="true"> →</span></button>` : ''}</header>
    <div class="md-rows">${rows.map(e => mdRow(e, showLg ? e.league.name : '')).join('')}</div></section>`;
}
function cardFacts(e){
  const hs = +e.home.score, as = +e.away.score, post = e.state === 'post', hl = post && hs < as, al = post && as < hs;
  const t = (x, lose, win) => ({ name: x.name, logo: x.logo, score: x.score, lose, win });
  return { id: e.id, attrs: `data-ev="${esc(e.id)}"`, hc: e.hc, ac: e.ac, label: spoken(e), state: e.state, a: t(e.home, hl, al), b: t(e.away, al, hl),
    clock: /half/i.test(e.detail) ? 'HT' : e.clock, final: e.detail.replace('Full Time', 'FT'), note: e.state === 'pre' && /postpon|cancel|delay/i.test(e.detail) ? e.detail : '', date: e.date, tv: (e.broadcast || '').split(',')[0] };
}
function card(e){ return flCard({ ...cardFacts(e), cls: S.sel === e.id ? 'sel' : '', extra: oddRow(e) }) }
// The marquee: the day's headline matches, big, lit in both teams' colours. A match of one of your teams first,
// then whatever is live, then the next to kick off. The first is the main stage; two more stand beside it.
const matchMinute = e => { const m = String(e.clock || '').match(/(\d+)(?:'?\s*\+\s*(\d+))?/); return /half/i.test(e.detail || '') ? 45 : m ? +m[1] + (+m[2] || 0) : null };
const kickIn = d => { const m = Math.round((d - Date.now()) / 60000); return m <= 0 || m > 20 * 60 ? '' : m < 60 ? `in ${m}m` : `in ${Math.floor(m / 60)}h ${m % 60}m` };
/* The order comes from soccerrank.js (league tiers live there): live, to come, finished; then your teams and leagues,
   the bigger league, and the minute, the kick-off or the finish. When nothing is live or to come, the hero is the
   day's top result under "Today's results", and a Next up tile names the best match of the next day. */
const spotOpts = () => ({ team: e => isFav(e.home.id) || isFav(e.away.id), league: e => S.favLeagues.includes(e.slug), minute: matchMinute });
const NEXTUP = { day: '', ev: null, loading: false };
function nextUp(){
  const d = new Date(S.date); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); const day = ymd(d);
  if (NEXTUP.day === day) return NEXTUP; Object.assign(NEXTUP, { day, ev: null, loading: true });
  // the same league scoreboards the day list reads, for the next day, kept apart from the list on screen
  const list = [...LEAGUES.map(l => l.slug), 'all'].filter(sl => !FM_SOURCE[sl]);
  Promise.allSettled(list.map(slug => getJSON(`${BASE}/${slug}/scoreboard?dates=${day}`).then(dd => (dd.events || []).map(ev => norm(ev, slug)).filter(Boolean)))).then(rs => {
    if (NEXTUP.day !== day) return;
    const seen = new Map(); for (const r of rs) if (r.status === 'fulfilled') for (const e of r.value) if (!seen.has(e.id) || seen.get(e.id).slug === 'all') seen.set(e.id, e);
    NEXTUP.ev = flSoccerRank.rank([...seen.values()].filter(e => e.state === 'pre'), spotOpts())[0] || null; NEXTUP.loading = false;
    if (S.sport === 'soccer' && !S.sel) render();
  });
  return NEXTUP;
}
function nextUpHTML(){
  const N = nextUp(), e = N.ev;
  if (N.loading) return `<div class="card spot-next" role="status"><span class="lb">Next up</span><span class="lb">Looking at tomorrow…</span></div>`;
  if (!e) return '';
  const lgName = LG[e.slug]?.name || e.league?.name || 'Soccer', t = e.date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `<div class="card spot-next"><span class="lb">Next up</span><b>Tomorrow · ${esc(lgName)} · ${esc(t)}</b><span>${esc(e.home.name)} v ${esc(e.away.name)}</span>
    <button type="button" class="bt sm" data-spotnext="1">See tomorrow</button></div>`;
}
document.addEventListener('click', ev => { if (!ev.target.closest?.('[data-spotnext]')) return; const d = new Date(S.date); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 1); goToDate(d); renderDates() });
function oddRow(e){
  const ml = e.state !== 'post' && S.odds.get(e.id)?.ml; if (!ml) return '';
  const best = ['home','draw','away'].filter(k => ml[k]).reduce((a, b) => ml[b].p > ml[a].p ? b : a);
  const lab = { home: e.home.abbr || '1', draw: 'Draw', away: e.away.abbr || '2' };
  return `<div class="oddrow" aria-hidden="true">${['home','draw','away'].filter(k => ml[k]).map(k => `<span class="${k===best?'fav':''}">${esc(lab[k])} ${pct(ml[k].p)}%</span>`).join('')}</div>`;
}
function spoken(e){
  const sc = `${e.home.full||e.home.name} ${e.home.score}, ${e.away.full||e.away.name} ${e.away.score}`;
  if (e.state === 'in') return `Live, ${/half/i.test(e.detail) ? 'half time' : String(e.clock || 'in play').replace("'", ' minutes')}: ${sc}. ${e.league.name}`;
  if (e.state === 'post') return `${e.desc || 'Full time'}: ${sc}. ${e.league.name}`;
  const ml = S.odds.get(e.id)?.ml;
  const odds = ml ? ` Kalshi: ${e.home.name} ${pct(ml.home.p)} percent, draw ${ml.draw ? pct(ml.draw.p) : '?'} percent, ${e.away.name} ${pct(ml.away.p)} percent.` : '';
  return `${e.home.full||e.home.name} versus ${e.away.full||e.away.name}, kick-off ${e.date.toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}. ${e.league.name}.${odds}${e.broadcast ? ' On ' + e.broadcast + '.' : ''}`;
}
function renderTicker(){
  const all = [...S.events.values()];
  let live = all.filter(e=>e.state==='in').sort((a,b)=>(parseInt(b.clock)||0)-(parseInt(a.clock)||0));
  const next = all.filter(e=>e.state==='pre' && e.date > Date.now() - 3e5).sort((a,b)=>a.date-b.date).slice(0, 8);
  const lg = t => t.logo ? `<img src="${esc(t.logo)}" alt="">` : '';
  const chip = e => `<button class="tk${S.sel===e.id?' sel':''}" data-ev="${esc(e.id)}" aria-label="${esc(spoken(e))}">
    <span class="mn ${e.state==='in'?'':'pre'}">${e.state==='in' ? esc(/half/i.test(e.detail)?'HT':e.clock) : e.date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</span>
    ${lg(e.home)}${esc(e.home.abbr||e.home.name)}${e.state==='in'?`<span class="s num">${esc(e.home.score)}–${esc(e.away.score)}</span>`:' v '}${esc(e.away.abbr||e.away.name)}${lg(e.away)}</button>`;
  const el = $('ticker');
  if (!sameDay(S.date, new Date()) || (!live.length && !next.length)) { el.hidden = true; return }
  el.hidden = false;
  /* A calmer strip (live review, v1.110): at most six matches. Live ones lead, up to four, and the rest are counted
     in words, never dropped silently; what is left of the six goes to the next kick-offs. */
  const TK_MAX = 6, shown = live.slice(0, 4), more = live.length - shown.length, soon = next.slice(0, Math.min(4, Math.max(2, TK_MAX - shown.length - (more ? 1 : 0))));
  el.innerHTML = (live.length ? `<span class="lab">${live.length} live</span>` + shown.map(chip).join('') + (more ? `<span class="md-tk-more">+${more} more live</span>` : '') : '') +
    (soon.length ? `<span class="lab next">Next up</span>` + soon.map(chip).join('') : '');
}
function renderQuick(){
  const inScope = [...S.events.values()].filter(e => !S.scope || !LG[S.scope] || e.slug === LG[S.scope].slug);
  const live = inScope.filter(e => e.state === 'in').length;
  const b = (f, label, extra = '') => `<button class="qf" data-f="${f}" aria-pressed="${S.filter===f}"${S.scope && LG[S.scope] ? ` aria-label="${esc(`${label.replace(/ · \d+$/, '')} in ${LG[S.scope].name}`)}"` : ''}>${extra}${label}</button>`;
  $('quick').innerHTML = b('all', 'All') + b('live', `Live${live ? ' · ' + live : ''}`, '<span class="dot"></span>') + b('tv', 'On TV') + b('fav', `My teams${S.fav.length ? ' · ' + S.fav.length : ''}`, flIcon('star', 16))
    + (S.view === 'rows' ? `<button class="qf" data-act="sort" aria-pressed="${S.sort==='time'}">${S.sort==='time' ? 'By time' : 'By league'}</button>` : '')
    + `<button class="qf" data-act="picks" aria-pressed="${S.page==='picks'}">${flIcon('trend', 16)}Predictions</button>`
    + `<button class="qf" data-act="tables" aria-label="${esc(`Tables: ${LG[mdTableLeague()]?.name || 'Premier League'}`)}">Tables</button>`
    + `<button class="qf" data-act="tc">Transfers</button>`
    + `<span class="md-view" role="group" aria-label="Layout"><button type="button" class="qf" data-act="mdview" data-v="cards" aria-pressed="${S.view!=='rows'}">Cards</button><button type="button" class="qf" data-act="mdview" data-v="rows" aria-pressed="${S.view==='rows'}">Compact</button></span>`;
  const ic = { m: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5"/></svg>',
    l: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/></svg>',
    s: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    f: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>' };
  $('bottomnav').innerHTML = `<button data-f="all" data-global aria-current="${S.filter==='all'&&!S.scope&&S.page!=='transfers'}">${ic.m}Matches</button><button data-f="live" data-global aria-current="${S.filter==='live'&&!S.scope}">${ic.l}${live?`<b>${live}</b>`:''}Live</button>
    <button data-act="search">${ic.s}Search</button><button data-act="tc" aria-current="${S.page==='transfers'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h14l-3-3M20 16H6l3 3"/></svg>Transfers</button><button data-f="fav" data-global aria-current="${S.filter==='fav'&&!S.scope}">${ic.f}My teams</button>`;
}
function renderDates(){
  // a fortnight around today; if you jump further away, a fortnight around the day you chose
  const today = new Date(), far = Math.abs(new Date(S.date.toDateString()) - new Date(today.toDateString())) > 7 * 864e5;
  $('fldHost').innerHTML = flDates({ sport: 'soccer', scope: scopeLeague() && !FM_SOURCE[scopeLeague()] ? scopeLeague() : '', sel: S.date, days: flDates.range(far ? S.date : today),
    attr: d => `data-date="${isoDay(d)}"`, prev: 'data-act="dprev"', next: 'data-act="dnext"',
    cal: flDates.cal(`id="datePick" min="2001-01-01" max="${isoDay(new Date(today.getFullYear() + 1, 11, 31))}" value="${isoDay(S.date)}"`, 'Open a calendar to jump to any date back to 2001') });
}
function counts(){
  const c = {}; for (const e of S.events.values()) { c[e.slug] ??= {n:0,live:0}; c[e.slug].n++; if (e.state==='in') c[e.slug].live++ } return c;
}
/* Short league names for the chip row on phones (under 430 px): the full name stays in aria-label and title.
   Names without an entry that run past 14 characters are cut at a word, never mid-word. */
const LG_SHORT = {'sco.1':'Scottish Prem.','isr.1':'Israeli Prem.','uefa.champions':'Champions Lg.','uefa.europa.conf':'Conference Lg.','concacaf.champions':'Concacaf CC',
  'arg.1':'Liga Prof.','ksa.1':'Saudi Pro Lg.','caf.nations':'AFCON','uefa.nations':'UEFA Nations','concacaf.nations.league':'Concacaf NL'};
function lgShort(l){ if (LG_SHORT[l.slug]) return LG_SHORT[l.slug]; const n = l.name || ''; if (n.length <= 14) return n;
  const w = n.slice(0, 14).replace(/\s+\S*$/, ''); return (w || n.slice(0, 13)) + '…' }
function renderRail(){
  const c = counts(); const totalLive = [...S.events.values()].filter(e=>e.state==='in').length;
  const badge = (n, live) => live ? `<b class="live">${live}</b>` : n ? `<b>${n}</b>` : '';
  const lgIcon = l => l.logo ? `<img src="${esc(l.logo)}" alt="">` : `<span class="dot"><svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></span>`;
  let html = `<h4>Matchday</h4>
    <button class="lg${S.filter==='all'&&!S.scope&&S.page!=='transfers'?' on':''}" data-f="all" data-global><span class="dot">●</span><span>All matches</span>${badge(S.events.size,0)}</button>
    <button class="lg${S.filter==='live'&&!S.scope&&S.page!=='transfers'?' on':''}" data-f="live" data-global><span class="dot" style="color:var(--live)">◉</span><span>Live now</span>${totalLive?`<b class="live">${totalLive}</b>`:''}</button>`;
  html += `<button class="lg${S.filter==='tv'&&!S.scope&&S.page!=='transfers'?' on':''}" data-f="tv" data-global><span class="dot dot-ic" aria-hidden="true">${window.flShell?.ic ? window.flShell.ic('tv', 16) : ''}</span><span>On TV</span></button><button class="lg${S.page==='transfers'?' on':''}" data-act="tc" aria-current="${S.page==='transfers'}"><span class="dot">⇄</span><span>Transfer market</span></button><button class="lg${S.page==='picks'?' on':''}" data-act="picks" aria-current="${S.page==='picks'}"><span class="dot">%</span><span>Predictions</span></button>`;
  if (S.fav.some(f => !f.sport)) html += `<h4>My teams</h4>` + S.fav.filter(f => !f.sport).map(f => `<button class="lg" data-team="${esc(f.id)}" data-lg="${esc(f.lg||'')}"><img src="${esc(f.logo||logoOf(f))}" alt=""><span>${esc(f.name)}</span></button>`).join('');
  if (S.favPlayers.length) html += `<h4>My players</h4>` + S.favPlayers.map(p => `<button class="lg" data-player="${esc(p.id)}">${face(p.name, p.team, p.photo || '', 'mini')}<span>${esc(p.name)}</span></button>`).join('');
  // starred leagues lead the league list in the order you set in your profile; the rest keep their regions
  const favL = favLeagueList();
  if (favL.length) html += `<h4>Leagues</h4>` + favL.map(l => { const k = c[l.slug];
    return `<button class="lg fav${S.scope===l.key&&S.page!=='transfers'?' on':''}${k?'':' empty'}" data-f="${l.key}" aria-label="${esc(l.name)}, starred">${lgIcon(l)}<span>${esc(l.name)}</span><i class="star" aria-hidden="true">${flIcon('star', 12, { fill: true })}</i>${k ? badge(k.n, k.live) : ''}</button>` }).join('');
  let region = '';
  for (const l of [...LEAGUES, OTHER].filter(x => !S.favLeagues.includes(x.slug))) {
    if (l.region !== region) { region = l.region; html += `<h4>${esc(region)}</h4>` }
    const k = c[l.slug];
    html += `<button class="lg${S.scope===l.key&&S.page!=='transfers'?' on':''}${k?'':' empty'}" data-f="${l.key}">${lgIcon(l)}<span>${esc(l.name)}</span>${k?badge(k.n,k.live):''}</button>`;
  }
  $('rail').innerHTML = html;
  // a league we only get from FotMob has nothing to open while FotMob turns us away and no copy is kept: its pill waits
  const fmGone = l => FM_SOURCE[l.slug] && !c[l.slug] && fmDown() && !S.fmLeague?.[l.slug] && !fmKept(l.slug) && S.scope !== l.key;
  const active = [...favLeagueList(), ...[...hubLeagues(), OTHER].filter(l => !S.favLeagues.includes(l.slug))].filter(l => (c[l.slug] || HUB_TOP.includes(l.slug)) && !fmGone(l));
  $('chips').setAttribute('role', 'group'); $('chips').setAttribute('aria-label', 'Leagues');
  $('chips').innerHTML = `<button class="chip${!S.scope?' on':''}" data-f="all" data-global aria-pressed="${!S.scope}">All leagues</button>` +
    active.map(l=>{ const sh = lgShort(l), k = c[l.slug], lv = k?.live || 0;
      return `<button class="chip${S.scope===l.key?' on':''}${k?'':' empty'}" data-f="${l.key}" aria-pressed="${S.scope===l.key}" aria-label="${esc(l.name)}${lv?`, ${lv} live`:k?`, ${k.n} match${k.n>1?'es':''} today`:', no matches today'}"${sh!==l.name?` title="${esc(l.name)}"`:''}>${l.logo?`<img src="${esc(l.logo)}" alt="" data-name="${esc(l.name)}">`:'<span class="md-lgdot" aria-hidden="true"></span>'}${sh!==l.name?`<span class="lg-full">${esc(l.name)}</span><span class="lg-short" aria-hidden="true">${esc(sh)}</span>`:esc(l.name)}${lv?` <b class="md-lv"><i aria-hidden="true"></i>${lv} live</b>`:''}</button>` }).join('');
}

/* ---------- match sheet ---------- */
let sumSeq = 0;
// a saved pick can point at a game from a day that isn't loaded, so fetch it from its own day
async function loadPickedEvent(id){
  const p = S.picks.find(x => String(x.id) === String(id)); if (!p) return null;
  if (p.src === 'fm' && p.fmId) { openFMMatch(p.fmId); return 'fm' }
  const d = new Date(p.date), slug = p.slug || 'all'; let read = 0;
  for (const day of [d, new Date(+d - DAY), new Date(+d + DAY)]) {
    try {
      const j = await getJSON(`${BASE}/${slug}/scoreboard?dates=${ymd(day)}`); read++;
      const ev = (j.events || []).find(x => String(x.id) === String(id));
      const m = ev && norm(ev, slug);
      if (m) { S.extra.set(m.id, m); return m }
    } catch (e) { window.flLog?.('index', e) }
  }
  return read ? null : 'offline';   // the schedule answered and the game is not on it, or nothing answered at all
}
let selBusy = null;
async function select(id){
  if (selBusy === id) return;   // a second click while this match is still loading does nothing
  if (!S.events.get(id)) {
    selBusy = id; $('sheet').classList.add('open'); $('sheet').innerHTML = `<div class="sheet-body">${flSkeleton()}</div>`;
    const m = await loadPickedEvent(id).finally(() => { selBusy = null });
    if (m === 'fm') return;
    if (m === 'offline') { $('sheet').innerHTML = `<div class="sheet-body">${flErrorState("Couldn't reach the schedule", 'Check your connection, then open the match again.', 'closesheet', 'Close')}</div>`; return }
    if (!m) { $('announce').textContent = 'This match is no longer available.'; $('sheet').innerHTML = `<div class="sheet-body">${flErrorState('This match is no longer available', 'The provider has taken it off the schedule, or it is a game that has expired.', 'closesheet', 'Close')}</div>`; return }
  }
  if (viewBlocked({ type: 'match' })) return;
  S.sel = id; S.summary = null; S.stack = [{type:'match', id}]; S.tblSeason = null;
  document.querySelectorAll('.m.sel,.ftr.sel,.md-row.sel').forEach(x=>x.classList.remove('sel'));
  document.querySelectorAll(`[data-ev="${id}"]`).forEach(x=>x.classList.add('sel'));
  const e = S.events.get(id);
  S.tab = 'centre'; S.pv = 'sum';
  renderSheet();
  $('sheet').classList.add('open');
  window.flRoutes?.matchShown?.('soccer', id);   // #/match/<id>: the open match can be shared
  if (matchMedia('(max-width:820px)').matches) $('closeBtn')?.focus();
  await loadSummary();
}
async function loadSummary(){
  const e = S.events.get(S.sel); if (!e) return; const seq = ++sumSeq;
  if (S.stack[S.stack.length-1]?.type !== 'match') return;
  if (e.src === 'fm') {
    try { const d = await fmSummary(e); if (seq === sumSeq) S.summary = d } catch { if (seq === sumSeq) S.summary = { error: true } }
    if (S.stack[S.stack.length-1]?.type === 'match') renderSheet();
    return;
  }
  try {
    const d = await getJSON(`${BASE}/${e.slug}/summary?event=${e.id}`);
    if (seq !== sumSeq) return;
    S.summary = d;
    const lgSlug = d.header?.league?.slug;
    if (e.slug === 'all' && lgSlug) { e.summarySlug = lgSlug; e.league = { ...e.league, name: d.header.league.name || e.league.name } }
  } catch { if (seq === sumSeq) S.summary = { error: true } }
  if (S.stack[S.stack.length-1]?.type === 'match') renderSheet();
}
// the score refresh patches the header in place, so its close and expand buttons are never rebuilt under the reader
function refreshSheetHero(){ if (S.stack[S.stack.length-1]?.type !== 'match') return; const h = document.querySelector('#sheet .hero'); if (!h) return; const e = S.events.get(S.sel); if (window.flMorph) flMorph.one(h, hero(e)); else h.outerHTML = hero(e);
  const m = document.querySelector('#sheet .md-mini'); if (m) { if (window.flMorph) flMorph.one(m, mdMini(e)); else m.outerHTML = mdMini(e) } }

function hero(e){
  const sum = S.summary, pre = e.state === 'pre', live = e.state === 'in', post = e.state === 'post';
  const form = f => f ? `<span class="md-wdl" aria-label="Last ${Math.min(5, f.length)}: ${esc([...f.slice(-5)].join(' '))}">${[...f.slice(-5)].map(x=>`<i class="r-${esc(x)}">${esc(x)}</i>`).join('')}</span>` : '';
  const scorers = side => (sum?.keyEvents || []).filter(k => k.scoringPlay && teamSide(k.team) === side)
    .map(k => `<span>${esc(k.participants?.[0]?.athlete?.displayName || '')} <b class="num">${esc(k.clock?.displayValue||'')}</b>${/own/i.test(k.type?.text)?' (OG)':/penalty/i.test(k.type?.text)?' (P)':''}</span>`).join('');
  const sh = scorers('home'), sa = scorers('away'), countdown = pre ? kickoffIn(e.date) : '';
  const side = k => { const t = e[k]; return `<div class="md-sb-t">${t.logo?`<img class="md-sb-crest" src="${esc(t.logo)}" alt="" data-name="${esc(t.name)}">`:`<span class="md-sb-crest none" aria-hidden="true"></span>`}<strong><button class="linkbtn" data-team="${esc(t.id)}" data-lg="${esc(e.summarySlug||e.slug)}"${t.name && t.name !== (t.full||t.name) ? ` aria-label="${esc(t.full)}"` : ''}><span class="md-nf">${esc(t.full||t.name)}</span><span class="md-ns">${esc(t.name||t.full)}</span></button></strong>${form(t.form)}</div>` };
  const hl = post && +e.home.score < +e.away.score, al = post && +e.away.score < +e.home.score;
  const mid = pre ? `<div class="md-sb-ko num">${e.date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</div><div class="md-sb-sub">${esc(e.date.toLocaleDateString([], {weekday:'short', day:'numeric', month:'short'}))}${countdown?`<b>${countdown}</b>`:''}</div>`
    : `<div class="md-sb-sc num"><b class="${hl?'lose':''}">${esc(e.home.score)}</b><i aria-hidden="true">:</i><span class="sr-only"> to </span><b class="${al?'lose':''}">${esc(e.away.score)}</b></div>${e.home.shootout!=null?`<div class="md-sb-sub">Pens ${esc(e.home.shootout)}–${esc(e.away.shootout)}</div>`:''}
      ${live ? `<span class="gc-live"><i></i>${esc(/half/i.test(e.detail) ? 'Half time' : e.clock || 'Live')}</span>` : `<span class="gc-st">${esc(e.desc || e.detail || 'Full time')}</span>`}`;
  const sl = mdSliver(e);
  return `<div class="hero mh md-hero${live ? ' is-live' : ''}${post ? ' is-final' : ''}" style="${window.flTeamColours ? flGameColours({ hc: e.hc, ac: e.ac }) : `--hc:${e.hc};--ac:${e.ac}`}">
    <div class="hero-top"><div class="lgname">${e.league.logo?`<img src="${esc(e.league.logo)}" width="16" height="16" alt="" data-name="${esc(e.league.name)}">`:''}<span>${esc(e.league.name)}${e.note?' · '+esc(e.note):''}</span></div>
      <button class="icon-btn expand" data-act="expand" aria-label="${S.big ? 'Shrink match centre' : 'Expand match centre'}" title="${S.big ? 'Shrink match centre' : 'Expand match centre'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${S.big ? '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>' : '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'}</svg></button><button class="icon-btn close" id="closeBtn" aria-label="Close match centre" title="Close match centre"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="md-sb">${side('home')}<div class="md-sb-mid">${mid}</div>${side('away')}</div>
    ${sh||sa ? `<div class="md-sb-goals"><div>${sh}</div><div>${sa}</div></div>` : ''}
    <div class="md-sb-meta">${e.venue?`<span>${esc(e.venue)}${e.city?', '+esc(e.city):''}</span>`:''}${sum?.gameInfo?.attendance?`<span>Att. ${(+sum.gameInfo.attendance).toLocaleString()}</span>`:''}${e.broadcast?`<span>TV: ${esc(e.broadcast)}</span>`:''}</div>
    ${mdMarketBar(e)}
    ${sl && !mdMarketBar(e) ? `<span class="gc-sliver" role="img" aria-label="${esc(`${sl.title}: ${e.home.name} ${pct(sl.a)} percent${sl.d ? `, draw ${pct(sl.d)} percent` : ''}, ${e.away.name} ${pct(sl.b)} percent`)}"><i class="a" style="flex:${sl.a}"></i>${sl.d > 0 ? `<i class="d" style="flex:${sl.d}"></i>` : ''}<i class="b" style="flex:${sl.b}"></i></span>` : ''}
  </div>`;
}
/* The market's chance for each result, under the scoreboard: one labelled bar, gold for the home side, a quiet middle
   for the draw, neutral grey for the away side, each with its number. Kalshi's price only; no price, no bar. */
function mdMarketBar(e){
  const kx = S.odds.get(e.id)?.ml; if (e.state === 'post' || !kx?.home || !kx?.away) return '';
  const parts = [['a', e.home.name, kx.home.p], ...(kx.draw ? [['d', 'Draw', kx.draw.p]] : []), ['b', e.away.name, kx.away.p]];
  return `<div class="md-mkt" role="img" aria-label="${esc(`Market chance, Kalshi: ${parts.map(([, n, p]) => `${n} ${pct(p)} percent`).join(', ')}`)}">
    <span class="md-mkt-l" aria-hidden="true">Market chance <small>Kalshi</small></span>
    <span class="md-mkt-b" aria-hidden="true">${parts.map(([k, , p]) => `<i class="${k}" style="flex:${Math.max(.02, p)}"></i>`).join('')}</span>
    <span class="md-mkt-v" aria-hidden="true">${parts.map(([k, n, p]) => `<span class="${k}"><b class="num">${pct(p)}%</b>${esc(n)}</span>`).join('')}</span></div>`;
}
/* Key player props for an upcoming match: the open lines for the two sides from the one market feed Home and the Lab
   read (marketfeed.js; nothing is fetched from a source of its own), best supported edge first, one per player, each
   with the shared bar chart against the line and its last-10 hit rate with the count. A line needs five games behind
   it to be charted. No open lines for this match: no section. One read per five minutes, no retries of its own. */
const MD_PROPS = { at: 0, busy: false };
function mdPropsLoad(){
  const F = window.flFeed; if (!F?.open || MD_PROPS.busy || Date.now() - MD_PROPS.at < 3e5) return;
  MD_PROPS.busy = true;
  F.open(['soccer']).catch(() => null).then(() => { MD_PROPS.busy = false; MD_PROPS.at = Date.now();
    const e = S.sel && S.events.get(S.sel); if (e && e.state === 'pre' && S.tab === 'centre' && mdPropsFor(e).length && !document.querySelector('#pane .mc-props')) renderSheet?.() });
}
function mdPropsFor(e){
  const F = window.flFeed; if (!F?.now || e.state !== 'pre') return [];
  const names = t => [t.name, t.full, t.abbr].filter(Boolean).map(F.flat), sides = [...names(e.home), ...names(e.away)];
  let list = []; try { list = F.now().filter(m => m.sport === 'soccer' && m.line != null && (m.games || []).length >= 5 && sides.includes(F.flat(m.team))) } catch { return [] }
  const seen = new Set(), out = [];
  for (const m of (F.ranked ? F.ranked(list) : list)) { const k = F.flat(m.name); if (seen.has(k)) continue; seen.add(k); out.push(m); if (out.length === 4) break }
  return out;
}
function mdPropsCard(e){
  mdPropsLoad();
  const ps = mdPropsFor(e); if (!ps.length || !window.flKit?.bars) return '';
  return `<ul class="md-props">${ps.map(p => { const side = p.side === 'under' ? 'under' : 'over', w = flKit.windows(p.games, { line: p.line, side }).find(x => x.key === 'l10' || x.short === 'L10') || null;
    const what = `${side === 'under' ? 'Under' : 'Over'} ${p.line} ${p.label || p.stat || ''}`.trim(), lab = `#/lab/explorer?sport=soccer&q=${encodeURIComponent(p.name)}`;
    return `<li class="md-prop"><a class="md-prop-h" href="${esc(lab)}" aria-label="${esc(`${p.name}, ${what}: open in the Lab`)}">${face(p.name, p.team, p.photo || '', 'mini')}<span><b>${esc(p.name)}</b><small>${esc(what)}${p.team ? ' · ' + esc(p.team) : ''}</small></span>${w && w.n ? flKit.hr(w) : ''}</a>
      ${flKit.bars({ games: p.games, line: p.line, side, stat: p.label || p.stat || 'value', n: 10, size: 'card', axis: true, w: 360, h: 120, values: true })}</li>` }).join('')}</ul>
    <p class="md-why">Open lines from the same feed as Home and the Lab. Hit rates count past games against today’s line; they describe the past, not this match.</p>`;
}
// the score that stays on screen once the scoreboard has scrolled away: crests, short names, score, clock
function mdMini(e){
  const pre = e.state === 'pre', c = t => t.logo ? `<img src="${esc(t.logo)}" alt="" data-name="${esc(t.name)}" width="22" height="22">` : '';
  return `<div class="md-mini" aria-hidden="true"><span class="md-mini-t">${c(e.home)}<b>${esc(e.home.abbr || e.home.name)}</b></span>
    <span class="md-mini-s num">${pre ? esc(e.date.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})) : `${esc(e.home.score)}<i>:</i>${esc(e.away.score)}`}</span>
    <span class="md-mini-t r"><b>${esc(e.away.abbr || e.away.name)}</b>${c(e.away)}</span>
    ${e.state === 'in' ? `<span class="gc-live"><i></i>${esc(/half/i.test(e.detail) ? 'HT' : e.clock || 'Live')}</span>` : e.state === 'post' ? '<span class="gc-st">FT</span>' : ''}</div>`;
}
// the mini-score shows once the scoreboard has left the top of the sheet; the tab row fades at an edge with more tabs behind it
// and its underline slides to the open tab
let mdHeroSeen = null;
function mdSheetFx(sheet){
  const body = sheet.querySelector('.sheet-body'), heroEl = sheet.querySelector('.md-hero'), stick = sheet.querySelector('.md-stick'), tabs = sheet.querySelector('.md-stick .tabs'); if (!body || !stick || !tabs) return;
  mdHeroSeen?.disconnect();
  if (heroEl && 'IntersectionObserver' in window) { mdHeroSeen = new IntersectionObserver(([x]) => stick.classList.toggle('stuck', !x.isIntersecting && x.boundingClientRect.top < (x.rootBounds?.top ?? 0) + 1), { threshold: 0, rootMargin: '-56px 0px 0px 0px' }); mdHeroSeen.observe(heroEl) }
  const edges = () => { stick.classList.toggle('more-l', tabs.scrollLeft > 2); stick.classList.toggle('more-r', tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 2) };
  const on = tabs.querySelector('.tab.on');
  if (on) { if (on.offsetLeft < tabs.scrollLeft + 24 || on.offsetLeft + on.offsetWidth > tabs.scrollLeft + tabs.clientWidth - 24) tabs.scrollLeft = Math.max(0, on.offsetLeft - 24);
    tabs.style.setProperty('--ux', on.offsetLeft + 'px'); tabs.style.setProperty('--uw', on.offsetWidth + 'px') }
  if (!tabs.dataset.mdfx) { tabs.dataset.mdfx = '1'; tabs.addEventListener('scroll', edges, { passive: true }) }
  edges();
}
function kickoffIn(d){
  const ms = d - Date.now(); if (ms <= 0) return ''; const h = Math.floor(ms/36e5), m = Math.floor(ms%36e5/6e4);
  const word = { basketball: 'Tip-off', hockey: 'Puck drop', baseball: 'First pitch', tennis: 'Starts', boxing: 'First bell', ufc: 'First bell' }[S.sport] || 'Kick-off';   // each sport's own word
  return h > 48 ? '' : `${word} in ${h ? h+'h ' : ''}${m}m`;
}
function teamSide(t){
  const e = S.events.get(S.sel); if (!t || !e) return null;
  if (t.id) { if (t.id === e.home.id) return 'home'; if (t.id === e.away.id) return 'away'; }
  const n = (t.displayName || '').toLowerCase();
  if (n && (n === (e.home.full||'').toLowerCase() || n === (e.home.name||'').toLowerCase())) return 'home';
  if (n && (n === (e.away.full||'').toLowerCase() || n === (e.away.name||'').toLowerCase())) return 'away';
  return null;
}

const TAB_ICO = { pitch: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.6"/>', stats: '<path d="M5 20V10M12 20V4M19 20v-7"/>', odds: '<circle cx="12" cy="12" r="9"/><path d="M9 15l6-6M9.2 9.2h.01M14.8 14.8h.01"/>',
  insight: '<path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z"/>', flow: '<path d="M3 12h3l3-7 4 14 3-7h5"/>', lineups: '<circle cx="12" cy="6" r="2.4"/><circle cx="6" cy="16" r="2.4"/><circle cx="18" cy="16" r="2.4"/>', events: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  table: '<path d="M4 6h16M4 12h16M4 18h10"/>', feed: '<path d="M4 5h16v11H9l-5 4z"/>', overview: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  profile: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>', calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', squad: '<circle cx="9" cy="8" r="3"/><path d="M3 20c.6-3.6 3-5.5 6-5.5s5.400 1.900 6 5.500"/><path d="M16 5.200a3 3 0 0 1 0 5.600M21 20c-.3-2.600-1.500-4.300-3.300-5"/>',
  xi: '<path d="M12 3l7 3v6c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z"/>', transfers: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>', fixtures: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', news: '<path d="M5 5h11v14H5zM16 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/>',
  scorers: '<circle cx="12" cy="12" r="9"/><path d="M12 7.500l4 3-1.500 4.500h-5L8 10.500z"/>', assists: '<path d="M4 18c5 0 5-12 10-12h6M17 3l3 3-3 3"/>', winner: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1.500 4.500 3.500 5M17 6h3c0 3-1.500 4.500-3.500 5M12 14v4M8 20h8"/>',
  zones: '<path d="M12 21c4-4.500 6-7.800 6-11a6 6 0 0 0-12 0c0 3.200 2 6.500 6 11z"/><circle cx="12" cy="10" r="2"/>', matches: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/>', career: '<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6"/>', value: '<path d="M4 17l5-5 4 3 7-8M15 7h5v5"/>' };
for (const [k, t] of Object.entries({ roster: 'squad', sched: 'calendar', schedule: 'calendar', stand: 'table', standings: 'table', log: 'matches', splits: 'value', box: 'stats', plays: 'feed', pbp: 'feed', top: 'winner', leaders: 'scorers', summary: 'overview', game: 'pitch', props: 'insight', pred: 'insight', lines: 'odds', draw: 'table', h2h: 'transfers', compare: 'transfers', tape: 'stats', card: 'matches', shots: 'zones', rink: 'zones', drives: 'flow', bio: 'profile' })) TAB_ICO[k] ??= TAB_ICO[t];
const tabIco = k => TAB_ICO[k] ? `<svg class="tab-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICO[k]}</svg>` : '';
const TABS = [['centre','Overview'],['stats','Stats'],['lineups','Lineups'],['table','Table'],['h2h','H2H'],['insight','Our prediction'],['pitch','Pitch'],['flow','Momentum'],['odds','Odds'],['feed','Commentary']];
function renderSheet(){
  const v = S.stack[S.stack.length-1]; syncStage();
  if (v?.type?.startsWith('fb')) return v.type === 'fbgame-stand' ? fbStandingsSheet(v.id) : fbRenderSheet(v);
  if (v?.type?.startsWith('bb')) return bbRenderSheet(v);
  if (v && v.type !== 'match') return renderInfo(v);
  const e = S.events.get(S.sel); if (!e) return;
  const TB = e.src === 'fm' ? FM_TABS : TABS;
  if (!TB.some(t => t[0] === S.tab)) S.tab = TB[0][0];
  S.curTabs = TB;
  const sheet = $('sheet');
  const scroll = sheet.querySelector('.sheet-body')?.scrollTop || 0;
  // the same match redrawn (a live refresh, a tab change) is patched in place; another match or panel is drawn fresh
  const same = window.flMorph && S.fxPage === 'm' + e.id && sheet.querySelector(':scope > .sheet-body > .hero');
  (same ? html => flMorph(sheet, html) : html => { sheet.innerHTML = html })(`<div class="sheet-body">${hero(e)}
    <div class="md-stick">${mdMini(e)}<div class="tabs" role="tablist">${TB.map(([k,l])=>`<button class="tab${S.tab===k?' on':''}" role="tab" aria-selected="${S.tab===k}" data-tab="${k}" tabindex="${S.tab===k?0:-1}" aria-controls="pane">${tabIco(k)}<span>${l}</span></button>`).join('')}</div></div>
    <div class="pane" id="pane" role="tabpanel" data-pane="${S.tab}" aria-label="${esc((TB.find(t => t[0] === S.tab) || [])[1] || 'Match')}" style="--hc:${e.hc};--ac:${e.ac}">${pane(e)}</div></div>`);
  if (!same) sheet.querySelector('.sheet-body').scrollTop = scroll;
  fxEnter(sheet, 'm' + e.id, S.tab);
  mdSheetFx(sheet);
  wiPaint();
  if (S.focusTab) { sheet.querySelector('.tab.on')?.focus(); S.focusTab = false }
  if (S.tab === 'table') loadTable(e);
}
// Play the opening motion once per page and the tab motion once per tab, never on the quiet live refreshes in between.
function fxEnter(sheet, page, tab){
  const body = sheet.querySelector('.sheet-body'); if (!body) return;
  if (S.fxPage !== page) body.classList.add('fx-open', 'fx-tab'); else if (S.fxTab !== tab) body.classList.add('fx-tab');
  S.fxPage = page; S.fxTab = tab;
}
function tabsHTML(list, cur){ return `<div class="tabs" role="tablist">${list.map(([k,l])=>`<button class="tab${cur===k?' on':''}" role="tab" aria-selected="${cur===k}" data-tab="${k}" tabindex="${cur===k?0:-1}" aria-controls="pane">${tabIco(k)}<span>${l}</span></button>`).join('')}</div>` }
function pane(e){
  if (S.tab === 'centre') return centrePane(e);
  if (S.tab === 'insight') return insightPane(e);
  if (['pitch','lineups'].includes(S.tab)) prefetchStats(e);
  if (e.src === 'fm') return fmMatchPane(e);
  if (S.tab === 'odds') return booksBlock(e) + `<div class="grp-name bk-kx">Kalshi live markets</div>` + oddsPane(e);
  const s = S.summary;
  if (!s) return `<div class="skel" style="height:260px"></div>`;
  if (s.error) return flErrorState("Couldn't load this match", 'Check your connection, or try again now.', 'retrysum');
  switch (S.tab) {
    case 'pitch': return e.state === 'pre' ? matchFMBlock(e) + matchNewsBlock(e) : pitchPane(e, s);
    case 'stats': return statsPane(e, s);
    case 'h2h': return h2hPane(e, s);
    case 'flow': return flowPane(e, s);
    case 'lineups': return (e.state === 'pre' || !(s.rosters||[]).some(r => r.roster?.length)) ? matchFMBlock(e) + matchNewsBlock(e) : matchNewsBlock(e) + `<div style="margin-top:22px">${lineupsPane(e, s)}</div>`;
    case 'odds': return oddsPane(e);
    case 'table': return `<div id="tbl"><div class="skel" style="height:300px"></div></div>`;
    case 'feed': return feedPane(e, s);
  }
}

/* head-to-head: the last meetings of these two sides, with a tally on top */
/* The last five meetings as result chips, from the home side's point of view (W: they won that meeting), newest
   first, each with its score and date, under one line that says what the five add up to and how many that is. */
function h2hChips(e, rows){
  const H = String(e.home.id), last = rows.slice(0, 5), n = last.length; if (!n) return '';
  const res = r => { const mine = r.hid === H ? r.hs : r.as, theirs = r.hid === H ? r.as : r.hs; return { k: mine > theirs ? 'W' : mine < theirs ? 'L' : 'D', mine, theirs, home: r.hid === H } };
  const rs = last.map(res), c = k => rs.filter(x => x.k === k).length, pl = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`;
  const word = { W: 'won', D: 'drew', L: 'lost' };
  return `<div class="md-h2h"><p class="md-h2h-s">${esc(e.home.name)}: ${pl(c('W'), 'win')}, ${pl(c('D'), 'draw')}, ${pl(c('L'), 'loss').replace('losss', 'losses')} in the last ${n === 1 ? 'meeting' : n + ' meetings'} <span class="num">(n = ${n})</span></p>
    <ol class="md-fm md-h2h-c" aria-label="${esc(`${e.home.name} against ${e.away.name}, last ${n}, newest first`)}">${last.map((r, i) => { const x = rs[i];
      return `<li><i class="r-${x.k}" aria-hidden="true">${x.k}</i><span class="sr-only">${esc(e.home.name)} ${word[x.k]} </span><b class="num">${x.mine}-${x.theirs}</b><small>${r.d ? esc(r.d.toLocaleDateString([], { month: 'short', year: 'numeric' })) : ''}</small></li>` }).join('')}</ol></div>`;
}
function h2hPane(e, s){
  const rows = [], seen = new Set();
  for (const g of s.headToHeadGames || []) { const tid = String(g.team?.id || '');
    for (const m of g.events || []) { if (!m || seen.has(m.id)) continue; seen.add(m.id);
      let hs = m.homeTeamScore, as = m.awayTeamScore, hid = String(m.homeTeamId || ''), aid = String(m.awayTeamId || '');
      if (hs == null && m.score) { const p = String(m.score).split('-'); hs = p[0]; as = p[1] }
      if (!hid && tid) { const home = m.atVs !== '@'; hid = home ? tid : String(m.opponent?.id || ''); aid = home ? String(m.opponent?.id || '') : tid }
      if (hs == null || as == null) continue;
      rows.push({ d: m.gameDate ? new Date(m.gameDate) : null, hid, aid, hs: +hs, as: +as, lg: m.leagueName || m.leagueAbbreviation || '' }) } }
  rows.sort((a, b) => (b.d || 0) - (a.d || 0));
  if (!rows.length) return `<div class="note">No previous meetings on record for these two sides.</div>`;
  const H = String(e.home.id), nm = id => id === H ? e.home : e.away;
  let w = 0, d = 0, l = 0, gf = 0, ga = 0;
  for (const r of rows) { const mine = r.hid === H ? r.hs : r.as, theirs = r.hid === H ? r.as : r.hs; gf += mine; ga += theirs; mine > theirs ? w++ : mine < theirs ? l++ : d++ }
  const n = rows.length, seg = (v, c) => v ? `<i style="flex:${v};background:${c}"></i>` : '';
  const crest = t => t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy">` : '';
  return `<div class="h2h" style="--hc:${e.hc};--ac:${e.ac}">
    <div class="h2h-top"><div class="h2h-n"><b class="num">${w}</b><span>${esc(e.home.name)} wins</span></div><div class="h2h-n mid"><b class="num">${d}</b><span>Draws</span></div><div class="h2h-n"><b class="num">${l}</b><span>${esc(e.away.name)} wins</span></div></div>
    <div class="h2h-bar" role="img" aria-label="${w} ${esc(e.home.name)} wins, ${d} draws, ${l} ${esc(e.away.name)} wins">${seg(w,'var(--hc)')}${seg(d,'var(--line-2)')}${seg(l,'var(--ac)')}</div>
    <div class="h2h-sub">Last ${n} meeting${n>1?'s':''} · goals <b class="num">${gf}</b> – <b class="num">${ga}</b></div>
    ${h2hChips(e, rows)}
    <div class="h2h-list">${rows.map(r => { const a = nm(r.hid), b = nm(r.hid === H ? '_' : H); const hw = r.hs > r.as, aw = r.as > r.hs;
      return `<div class="h2h-r"><time>${r.d ? esc(r.d.toLocaleDateString([], { day:'numeric', month:'short', year:'numeric' })) : ''}${r.lg ? `<small>${esc(r.lg)}</small>` : ''}</time>
        <span class="h2h-t${aw?' lose':''}">${esc(a.name)}${crest(a)}</span><b class="h2h-s num"><i class="${aw?'lose':''}">${r.hs}</i>:<i class="${hw?'lose':''}">${r.as}</i></b><span class="h2h-t r${hw?' lose':''}">${crest(b)}${esc(b.name)}</span></div>` }).join('')}</div></div>`;
}

/* match centre: the whole match on one screen */
function centrePane(e){
  const s = S.summary, go = (tab, label) => `<button class="mc-go" data-tab="${tab}">${label} <span aria-hidden="true">→</span></button>`;
  const card = (cls, title, tab, label, body) => body ? `<section class="mc-c mc-${cls} kit-card"><header class="kit-card-h"><h5>${title}</h5>${tab ? go(tab, label) : ''}</header><div class="mc-b">${body}</div></section>` : '';
  const pred = card('pred', 'Our prediction', 'insight', 'Why, what if and markets', mdPredCard(e));
  if (e.src === 'fm') return `<div class="mc">${pred}</div>`;
  const wait = `<div class="skel" style="height:220px"></div>`, ok = s && !s.error, pre = e.state === 'pre';
  if (s?.error) return `<div class="mc">${pred}<section class="mc-c mc-wide"><div class="note">Couldn't load the live data for this match. It retries on the next refresh.</div></section></div>`;
  const form = ok ? card('form', 'Form', '', '', mdFormCard(e, s)) : '', h2h = ok ? card('h2h', 'Head to head', 'h2h', 'Every meeting', mdH2HCard(e, s)) : '', table = ok ? card('tbl', 'Table', 'table', 'Full table', mdTableCard(e, s)) : '';
  if (pre) return `<div class="mc pre">${pred}${card('props', 'Key player props', '', '', mdPropsCard(e))}${form}${h2h}${table}${card('pitch', 'Lineups and team news', 'lineups', 'Full lineups', ok ? matchFMBlock(e) + matchNewsBlock(e) : wait)}</div>`;
  const stats = ok ? statsPane(e, s, true) : wait, hasStats = ok && !/class="note"/.test(stats);
  return `<div class="mc">${card('moments', 'Key moments', 'feed', 'All commentary', ok ? mdMoments(e, s) : wait)}${pred}
    ${card('stats', 'Match stats', 'stats', 'All stats', hasStats || !ok ? stats : '')}
    ${ok ? card('perf', 'Top performers', 'lineups', 'Lineups', mdPerformers(e, s)) : ''}
    ${card('pitch', 'On the pitch', 'pitch', 'Shot map and formations', ok ? pitchPane(e, s) : wait)}
    ${form}${h2h}${table}
    ${card('flow', 'Momentum', 'flow', 'Full timeline', ok && plays(s).length ? flowPane(e, s) : '')}</div>`;
}
/* ---------- the overview's own cards: each is drawn from the match's feed, and left out when the feed has nothing for it ---------- */
// Our prediction: the pick, how sure, and the model beside the market for each result
function mdPredCard(e){
  if (KX[e.slug] && !S.odds.get(e.id)?.ml && oddsDue(e)) loadMatchOdds(e).then(rerenderPredictions).catch(() => {});
  let P = predict(e);
  if (!P.ready) return P.reason === 'loading' ? `<div class="skel" style="height:200px"></div>` : flCore.notReadyNote(P);
  P = fcApplySoccer(e, P);
  const ok = v => Number.isFinite(v), probs = P.final || P.model || {};
  if (!['home','away'].every(k => ok(probs[k]))) return flCore.notReadyNote({ reason: 'not-ready' }) || '<p class="note">No prediction for this match yet.</p>';
  const conf = MD_CONF[P.conf] || MD_CONF['Toss-up'], name = k => k === 'draw' ? 'Draw' : e[k].name, post = e.state === 'post';
  const actual = post ? (+e.home.score > +e.away.score ? 'home' : +e.home.score < +e.away.score ? 'away' : 'draw') : null;
  const mk = P.market && ['home','away'].every(k => ok(P.market[k])) ? P.market : null, gap = mk && ok(mk[P.pick]) ? Math.round((probs[P.pick] - mk[P.pick]) * 100) : null;
  const rows = ['home','draw','away'].filter(k => ok(probs[k])).map(k => `<div class="md-pv-r${k === P.pick ? ' pick' : ''}"><span class="md-pv-n">${esc(name(k))}${actual === k ? ' <em class="md-tag hit">Result</em>' : ''}</span>
      <span class="md-bar mdl"><em>Floodlight</em><i><u style="width:${Math.max(2, pct(probs[k]))}%"></u></i><b class="num">${pct(probs[k])}%</b></span>
      ${mk && ok(mk[k]) ? `<span class="md-bar mkt"><em>Market</em><i><u style="width:${Math.max(2, pct(mk[k]))}%"></u></i><b class="num">${pct(mk[k])}%</b></span>` : ''}</div>`).join('');
  const said = `Our prediction: ${name(P.pick)}, ${conf[0].toLowerCase()}. ` + ['home','draw','away'].filter(k => ok(probs[k])).map(k => `${name(k)}: model ${pct(probs[k])} percent${mk && ok(mk[k]) ? `, market ${pct(mk[k])} percent` : ''}`).join('. ') + '.';
  return `<div class="md-pv"><div class="md-pv-top"><span class="md-tag ${conf[1]}">${conf[0]}</span>${post ? `<span class="md-tag ${actual === P.pick ? 'hit' : 'miss'}">${actual === P.pick ? 'Hit' : 'Miss'}</span>` : ''}<b class="md-pv-pick">${esc(pickLabel(e, P.pick))}</b>
      ${gap != null ? `<span class="md-pv-gap num" title="Model minus market, in percentage points">${gap > 0 ? '+' : ''}${gap} pts v market</span>` : ''}</div>
    <div class="md-pv-chart" role="img" aria-label="${esc(said)}">${rows}</div>
    <p class="md-pv-note">${mk ? 'Market: Kalshi, margin included.' : 'No market price for this match yet.'} ${post ? 'Made before kick-off.' : e.state === 'in' ? 'Made before kick-off; it does not move with the score.' : 'A research estimate, not a guarantee.'}
      <a class="md-pv-lab" href="#/lab/explorer?sport=soccer&q=${encodeURIComponent(e.home.name)}">Props for this match in the Lab<span aria-hidden="true"> →</span></a></p></div>`;
}
// key moments: goals, cards and substitutions, newest first, each with the player's picture
function mdMoments(e, s){
  const list = (s.keyEvents || []).map(k => { const t = k.type?.type || '', kind = /goal|penalty---scored/.test(t) && k.scoringPlay ? 'goal' : /red-card/.test(t) ? 'red' : /yellow/.test(t) ? 'yellow' : /substitution/.test(t) ? 'sub' : ''; return kind ? { k, kind, side: teamSide(k.team) } : null }).filter(Boolean);
  if (!list.length) return `<p class="note">${e.state === 'in' ? 'No goals or cards yet.' : 'The feed lists no goals, cards or substitutions for this match.'}</p>`;
  let h = 0, a = 0; for (const x of list) if (x.kind === 'goal') { if (x.side === 'home') h++; else if (x.side === 'away') a++; x.sc = `${h}–${a}` }
  const okScore = String(h) === String(e.home.score) && String(a) === String(e.away.score);   // an own goal credited the other way: leave the running score out
  const word = { goal: 'Goal', red: 'Red card', yellow: 'Yellow card', sub: 'Substitution' };
  return `<ol class="md-km" reversed>${list.reverse().slice(0, 8).map(({ k, kind, side, sc }) => { const p = k.participants?.[0]?.athlete, t = side ? e[side] : null, own = /own/i.test(k.type?.text || ''), pen = /penalty/i.test(k.type?.text || '');
    return `<li class="md-km-i k-${kind}${side ? ' s-' + side : ''}" style="--c:${side === 'home' ? e.hc : side === 'away' ? e.ac : 'var(--muted)'}"><b class="md-km-min num">${esc(k.clock?.displayValue || '')}</b>
      ${pface(p?.displayName || '', t?.full || t?.name || '', ESPN_SHOT(p?.id), 'mini')}
      <span class="md-km-b"><b>${esc(p?.displayName || word[kind])}</b><small><i class="md-km-k ${kind}" aria-hidden="true"></i>${word[kind]}${own ? ' (own goal)' : pen ? ' (penalty)' : ''}${t ? ` · ${esc(t.name)}` : ''}</small></span>
      ${kind === 'goal' && okScore ? `<b class="md-km-sc num">${sc}</b>` : ''}</li>` }).join('')}</ol>`;
}
// top performers: per side, the players the feed credits with the most (goals, assists, shots on target, saves); a FotMob rating when one is in
function mdPerformers(e, s){
  const col = r => { const side = r.homeAway, t = e[side]; if (!t) return '';
    const rows = (r.roster || []).map(p => { const g = stat(p, 'totalGoals'), as = stat(p, 'goalAssists'), sot = stat(p, 'shotsOnTarget'), sv = stat(p, 'saves');
      const rating = e.pstats ? findMatchPlayer(e.pstats, { name: p.athlete?.displayName || '', number: p.jersey, side })?.rating : null;
      const line = [g ? `${g} goal${g > 1 ? 's' : ''}` : '', as ? `${as} assist${as > 1 ? 's' : ''}` : '', sot ? `${sot} on target` : '', sv ? `${sv} save${sv > 1 ? 's' : ''}` : ''].filter(Boolean);
      return { p, rating, score: (+rating || 0) * 2 + g * 6 + as * 4 + sot + sv * .8, line } }).filter(x => x.line.length || x.rating).sort((x, y) => y.score - x.score).slice(0, 3);
    return rows.length ? `<div class="md-pf-col"><h6>${mdCrest(t)}${esc(t.name)}</h6>${rows.map(({ p, rating, line }) => `<button type="button" class="md-pf" data-player="${esc(p.athlete?.id || '')}">${pface(p.athlete?.displayName || '', t.full || t.name, ESPN_SHOT(p.athlete?.id), 'mini')}
      <span class="md-pf-b"><b>${esc(p.athlete?.displayName || '')}</b><small>${esc([p.position?.abbreviation, ...line].filter(Boolean).join(' · '))}</small></span>${rating ? rtChip(rating) : ''}</button>`).join('')}</div>` : '' };
  const cols = ['home','away'].map(h => (s.rosters || []).find(r => r.homeAway === h)).filter(Boolean).map(col).join('');
  return cols ? `<div class="md-pf-g">${cols}</div>` : '';
}
// form: each side's last five as W, D or L chips (newest first), with the score and the opponent under each
/* Goals a game on the shared bar chart (flKit.bars, docs/components.md). A side's goals come from the result and the
   score the feed sent ("2-1" and a win is 2), so nothing is estimated; a game whose score does not read that way, or
   fewer than five games, and there is no chart. Both sides share one scale so the two charts compare. */
const mdGoals = g => { const m = /^\s*(\d+)\D+(\d+)\s*$/.exec(g.score || ''); if (!m) return null; const a = +m[1], b = +m[2];
  return g.gameResult === 'W' && a !== b ? Math.max(a, b) : g.gameResult === 'L' && a !== b ? Math.min(a, b) : g.gameResult === 'D' && a === b ? a : null };
const mdGoalsOf = evs => { const gs = evs.map(g => ({ v: mdGoals(g), date: g.gameDate, opp: g.opponent?.displayName || '', oppAbbr: g.opponent?.abbreviation || '', home: g.atVs ? g.atVs !== '@' : undefined }));
  return gs.length >= 5 && gs.every(g => g.v != null) ? gs : null };
const mdGoalsTop = l5 => Math.max(0, ...l5.flatMap(b => mdGoalsOf((b.events || []).filter(g => /^[WDL]$/.test(g.gameResult || '')).slice(0, 5)) || []).map(g => g.v)) * 1.12 || undefined;
function mdGoalsChart(t, evs, top){
  const gs = window.flKit?.bars && mdGoalsOf(evs); if (!gs) return '';
  return `<div class="md-fm-g"><small>Goals scored, last ${gs.length}</small>${flKit.bars({ games: gs, stat: `${t.name} goals`, size: 'full', switch: false, n: gs.length, w: 340, h: 168, top, values: true })}</div>`;
}
function mdFormCard(e, s){
  const l5 = s.lastFiveGames || [], top = mdGoalsTop(l5), row = side => { const t = e[side], blk = l5.find(x => String(x.team?.id) === String(t.id)) || l5.find(x => teamSide(x.team) === side), evs = (blk?.events || []).filter(g => /^[WDL]$/.test(g.gameResult || '')).slice(0, 5);
    if (!evs.length) return '';
    return `<div class="md-fm-r"><span class="md-fm-t">${mdCrest(t)}<b>${esc(t.name)}</b></span><ol class="md-fm" aria-label="${esc(t.name)}, last ${evs.length}, newest first">${evs.map(g => `<li><i class="r-${g.gameResult}" aria-hidden="true">${g.gameResult}</i><span class="sr-only">${g.gameResult === 'W' ? 'Won' : g.gameResult === 'L' ? 'Lost' : 'Drew'} </span><b class="num">${esc(g.score || '')}</b><small>${g.atVs === '@' ? '@' : 'vs'} ${esc(g.opponent?.abbreviation || g.opponent?.displayName || '')}</small></li>`).join('')}</ol>${mdGoalsChart(t, evs, top)}</div>` };
  return row('home') + row('away');
}
// head to head: the tally and the last three meetings (the H2H tab has them all)
function mdH2HCard(e, s){
  const full = h2hPane(e, s); if (/class="note"/.test(full)) return '';
  const d = document.createElement('div'); d.innerHTML = full; [...d.querySelectorAll('.h2h-r')].slice(3).forEach(x => x.remove());
  return d.innerHTML;
}
// the table around these two sides: both rows and their neighbours, from the table that came with the match
function mdTableCard(e, s){
  const slug = e.summarySlug || e.slug, cached = S.standings[slug + '|' + seasonOf(e.date, slug)];
  const groups = [...(cached ? (cached.children?.length ? cached.children : cached.standings ? [cached] : []) : []), ...(s.standings?.groups || [])].filter(g => g.standings?.entries?.length);
  const has = g => g.standings.entries.some(x => String(x.team?.id) === String(e.home.id) || String(x.team?.id) === String(e.away.id)), g = groups.find(has); if (!g) return '';
  const v = (x, n) => { const st = (x.stats || []).find(q => q.name === n || q.type === n); return st ? (st.displayValue ?? st.value) : '' };
  const all = g.standings.entries.slice().sort((a, b) => (+v(a, 'rank') || 0) - (+v(b, 'rank') || 0)), mine = x => String(x.team?.id) === String(e.home.id) ? 'home' : String(x.team?.id) === String(e.away.id) ? 'away' : '';
  const keep = new Set(); all.forEach((x, i) => { if (mine(x)) [i - 1, i, i + 1].forEach(k => k >= 0 && k < all.length && keep.add(k)) });
  const idx = [...keep].sort((a, b) => a - b).slice(0, 7);
  const formOf = k => { const f = e[k].form; return f ? `<span class="md-wdl sm" aria-label="Last ${Math.min(5, f.length)}: ${esc([...f.slice(-5)].join(' '))}">${[...f.slice(-5)].map(c => `<i class="r-${esc(c)}">${esc(c)}</i>`).join('')}</span>` : '' };
  return `<div class="md-tw"><table class="md-tb"><caption class="sr-only">${esc(g.header || g.name || e.league.name)}: the rows around ${esc(e.home.name)} and ${esc(e.away.name)}</caption>
    <thead><tr><th scope="col" class="n">#</th><th scope="col">Team</th><th scope="col" class="f">Form</th><th scope="col" class="n">P</th><th scope="col" class="n">GD</th><th scope="col" class="n">Pts</th></tr></thead>
    <tbody>${idx.map((i, n) => { const x = all[i], k = mine(x), t = x.team || {}, gap = n > 0 && i - idx[n - 1] > 1;
      return `<tr class="${k ? 'hl' : ''}${gap ? ' gap' : ''}"><td class="n num">${esc(v(x, 'rank') || i + 1)}</td><th scope="row">${t.logos?.[0]?.href ? `<img src="${esc(t.logos[0].href)}" alt="" data-name="${esc(t.shortDisplayName || t.displayName || '')}" width="20" height="20" loading="lazy">` : ''}<span>${esc(t.shortDisplayName || t.displayName || '')}</span></th>
        <td class="f">${k ? formOf(k) : ''}</td><td class="n num">${esc(v(x, 'gamesPlayed'))}</td><td class="n num">${esc(v(x, 'pointDifferential'))}</td><td class="n num"><b>${esc(v(x, 'points'))}</b></td></tr>` }).join('')}</tbody></table></div>`;
}

/* pitch */
function pitchSVG(inner, label = 'Pitch', vb = '0 0 105 68'){
  let stripes = ''; for (let i=0;i<10;i++) stripes += `<rect x="${i*10.5}" y="0" width="10.5" height="68" fill="${i%2?'var(--pitch)':'var(--pitch-2)'}"/>`;
  return `<svg viewBox="${vb}" role="img" aria-label="${esc(label)}">${stripes}
  <g fill="none" stroke="var(--chalk)" stroke-width=".35">
    <rect x="1" y="1" width="103" height="66"/><path d="M52.5 1v66"/><circle cx="52.5" cy="34" r="9.15"/><circle cx="52.5" cy="34" r=".5" fill="var(--chalk)"/>
    <rect x="1" y="13.85" width="16.5" height="40.3"/><rect x="1" y="24.84" width="5.5" height="18.32"/>
    <rect x="87.5" y="13.85" width="16.5" height="40.3"/><rect x="98.5" y="24.84" width="5.5" height="18.32"/>
    <path d="M17.5 26.7a9.15 9.15 0 0 1 0 14.6M87.5 26.7a9.15 9.15 0 0 0 0 14.6"/>
    <rect x="-.6" y="30.34" width="1.6" height="7.32"/><rect x="104" y="30.34" width="1.6" height="7.32"/>
    <circle cx="12" cy="34" r=".4" fill="var(--chalk)"/><circle cx="93" cy="34" r=".4" fill="var(--chalk)"/>
  </g>${inner}</svg>`;
}
function plays(s){ return (s.commentary || []).map(c=>c.play).filter(Boolean) }
function shotKind(t){ t = t || ''; if (/^goal|own-goal/.test(t)) return 'goal'; if (t==='shot-on-target'||/^penalty---saved/.test(t)) return 'on'; if (t==='shot-off-target'||/missed/.test(t)) return 'off'; if (t==='shot-blocked') return 'blk'; if (/shot|attempt/.test(t)) return 'off'; return null }
function shots(s){
  const list = plays(s).length ? plays(s) : (s.keyEvents || []);
  return list.map(p => ({ p, kind: shotKind(p.type?.type), side: teamSide(p.team) })).filter(x => x.kind && x.side && x.p.fieldPositionX != null);
}
function pitchPane(e, s){
  const hasLineup = (s.rosters||[]).some(r => r.roster?.some(p=>p.starter));
  const mode = S.pitchMode === 'lineup' && hasLineup ? 'lineup' : (shots(s).length || !hasLineup ? 'shots' : 'lineup');
  const seg = `<div class="seg"><button class="${mode==='shots'?'on':''}" data-pm="shots">Shot map</button><button class="${mode==='lineup'?'on':''}" data-pm="lineup" ${hasLineup?'':'disabled'}>Formations</button></div>`;
  let inner = '', legend = '';
  if (mode === 'shots') {
    const sh = shots(s);
    const pos = x => { const X = x.p.fieldPositionX * 1.05, Y = x.p.fieldPositionY * .68; return x.side === 'home' ? [X, Y] : [105 - X, 68 - Y] };
    const end = x => { if (x.p.fieldPosition2X == null) return null; const X = x.p.fieldPosition2X * 1.05, Y = x.p.fieldPosition2Y * .68; return x.side === 'home' ? [X, Y] : [105 - X, 68 - Y] };
    inner = sh.map((x,i) => {
      const [cx, cy] = pos(x), col = x.side === 'home' ? e.hc : e.ac, en = end(x);
      const tip = esc(`${x.p.clock?.displayValue||''} ${x.p.text||''}`);
      const line = (x.kind === 'goal' || x.kind === 'on') && en ? `<line x1="${cx}" y1="${cy}" x2="${en[0]}" y2="${en[1]}" stroke="${x.kind==='goal'?'#fff':col}" stroke-width="${x.kind==='goal'?.45:.25}" stroke-dasharray="${x.kind==='goal'?'':'1 .8'}" opacity=".8"/>` : '';
      const mark = x.kind === 'goal' ? `<circle cx="${cx}" cy="${cy}" r="2.1" fill="${col}" stroke="#fff" stroke-width=".55"/><circle cx="${cx}" cy="${cy}" r="3.2" fill="none" stroke="#fff" stroke-width=".25" opacity=".7"/>`
        : x.kind === 'on' ? `<circle cx="${cx}" cy="${cy}" r="1.4" fill="${col}" stroke="#fff" stroke-width=".3"/>`
        : x.kind === 'blk' ? `<path d="M${cx-1} ${cy-1}l2 2M${cx+1} ${cy-1}l-2 2" stroke="${col}" stroke-width=".55" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="1.6" fill="transparent"/>`
        : `<circle cx="${cx}" cy="${cy}" r="1.2" fill="none" stroke="${col}" stroke-width=".45"/><circle cx="${cx}" cy="${cy}" r="1.6" fill="transparent"/>`;
      return `<g class="shot" data-tip="${tip}" style="cursor:pointer">${line}${mark}</g>`;
    }).join('');
    const cnt = side => { const a = sh.filter(x=>x.side===side); return `${a.length} shots · ${a.filter(x=>x.kind==='on'||x.kind==='goal').length} on target` };
    legend = sh.length ? `<div class="legend"><span><i style="background:var(--cmp-h,${e.hc})"></i>${esc(e.home.name)} → ${cnt('home')}</span><span><i style="background:var(--cmp-a,${e.ac})"></i>← ${esc(e.away.name)} · ${cnt('away')}</span></div>
      <div class="legend"><span>● Goal (ringed) &nbsp;● On target &nbsp;○ Off target &nbsp;× Blocked</span></div>`
      : `<div class="note">${e.state==='pre' ? 'The shot map fills in once the match kicks off.' : 'No shot locations published for this match.'}</div>`;
  }
  if (mode === 'lineup') { const rs = ['home','away'].map(h => (s.rosters||[]).find(r=>r.homeAway===h)).filter(Boolean);
    return seg + xiPitch(rs.map(r => ({ side: r.homeAway, col: r.homeAway === 'home' ? e.hc : e.ac, name: r.team?.displayName, formation: r.formation, players: xiFromRoster(e, r) })), 'Formations') }
  return seg + `<div class="pitch-wrap" id="pitchWrap">${pitchSVG(inner)}</div>` + legend;
}
function posInfo(a){
  a = (a||'').toUpperCase();
  let depth = 3;
  if (a==='G'||a==='GK') depth = 0;
  else if (/^DM/.test(a)) depth = 2;
  else if (/^(LWB|RWB|WB)/.test(a)) depth = 1.6;
  else if (/^(LB|RB|CD|CB|SW|D)/.test(a)) depth = 1;
  else if (/^(CM|LM|RM|M)/.test(a)) depth = 3;
  else if (/^(AM|LW|RW|LF|RF|SS)/.test(a)) depth = 4;
  else if (/^(F|CF|ST|FW|S)/.test(a)) depth = 5;
  let lat = 0;
  if (/^L/.test(a)) lat = -2; else if (/^R/.test(a)) lat = 2; else if (/-L$/.test(a)) lat = -1; else if (/-R$/.test(a)) lat = 1;
  return { depth, lat };
}
function stat(p, n){ return +(p.stats||[]).find(x=>x.name===n)?.value || 0 }
/* stats */
const STAT_ROWS = [['totalShots','Shots'],['shotsOnTarget','Shots on target'],['blockedShots','Blocked shots'],['wonCorners','Corners'],['totalPasses','Passes'],['passPct','Pass accuracy',1],
  ['totalCrosses','Crosses'],['totalLongBalls','Long balls'],['totalTackles','Tackles'],['interceptions','Interceptions'],['effectiveClearance','Clearances'],['saves','Saves'],['foulsCommitted','Fouls'],['offsides','Offsides'],['yellowCards','Yellow cards'],['redCards','Red cards']];
function statsPane(e, s, lite){
  const teams = s.boxscore?.teams || [];
  const get = (side) => { const t = teams.find(t=>t.homeAway===side) || teams[side==='home'?0:1]; const m = {}; (t?.statistics||[]).forEach(x=>m[x.name]=x.displayValue); return m };
  const H = get('home'), A = get('away');
  if (!Object.keys(H).length || (e.state==='pre')) return `<div class="note">${e.state==='pre' ? 'Live team stats appear here from kick-off.' : 'No team stats published for this match.'}</div>${e.state==='pre'?preview(e,s):''}`;
  const ph = parseFloat(H.possessionPct)||0, pa = parseFloat(A.possessionPct)||0;
  const crest = k => e[k].logo ? `<img src="${esc(e[k].logo)}" alt="" data-name="${esc(e[k].name || '')}" loading="lazy">` : '';   // the name, so a crest that will not load shows the team's initials, not the first digit of its share
  const C = 2 * Math.PI * 52, arc = ph / Math.max(1, ph + pa) * C;
  let html = `<div class="sx">`;
  if (ph || pa) html += `<div class="sx-poss${pa > ph ? ' lead-a' : ''}" role="img" aria-label="${esc(`Possession: ${e.home.name} ${ph} percent, ${e.away.name} ${pa} percent`)}">
      <div class="sx-side h${ph >= pa ? ' lead' : ''}">${crest('home')}<b class="num">${ph}<i>%</i></b><span>${esc(e.home.name)}</span></div>
      <svg class="sx-ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="none" style="stroke:var(--cmp-a,${e.ac})" stroke-width="11"/><circle class="sx-arc" cx="60" cy="60" r="52" fill="none" style="stroke:var(--cmp-h,${e.hc})" stroke-width="11" stroke-linecap="butt" stroke-dasharray="${arc.toFixed(1)} ${C.toFixed(1)}" style="--len:${arc.toFixed(1)}" transform="rotate(-90 60 60) scale(1 -1) translate(0 -120)"/>
        <circle cx="60" cy="8" r="2.4" fill="var(--surface)"/><text x="60" y="56" text-anchor="middle">BALL</text><text x="60" y="72" text-anchor="middle">POSSESSION</text></svg>
      <div class="sx-side a${pa > ph ? ' lead' : ''}">${crest('away')}<b class="num">${pa}<i>%</i></b><span>${esc(e.away.name)}</span></div></div>`;
  /* Team comparison, FotMob-style: one row a stat, each side's value at its own end and a bar from the middle on the
     shared bar track (themes.css .kit-bar-t / .kit-bar-f). The side with more is gold; level, and neither is. Fouls,
     offsides and cards are counted, not led, so neither side is gold there. The overview card shows the first four. */
  const KEYS = ['totalShots','shotsOnTarget','wonCorners','passPct'], NO_LEAD = ['foulsCommitted','offsides','yellowCards','redCards'];
  const val = (M, k) => M[k] == null || isNaN(parseFloat(M[k])) ? null : parseFloat(M[k]), fmt = (v, pc) => v == null ? '–' : pc ? Math.round(v * 100) + '%' : String(v);
  const all = STAT_ROWS.filter(([k]) => val(H, k) != null || val(A, k) != null), rows = lite ? all.filter(([k]) => KEYS.includes(k)) : all;
  const side = k => `<span class="md-cmp-s ${k}">${k === 'home' ? crest(k) : ''}<b>${esc(e[k].name)}</b>${k === 'away' ? crest(k) : ''}</span>`;
  if (rows.length) html += `<div class="md-cmp${lite ? ' lite' : ''}"><div class="md-cmp-h" aria-hidden="true">${side('home')}${side('away')}</div>${rows.map(([k, label, pc], i) => {
    const h = val(H, k), a = val(A, k), max = pc ? 1 : Math.max(h || 0, a || 0, 1), lead = NO_LEAD.includes(k) || h == null || a == null || h === a ? '' : h > a ? 'h' : 'a';
    const bar = (v, cls, on) => `<span class="kit-bar-t md-cmp-t ${cls}${on ? ' lead' : ''}" aria-hidden="true"><span class="kit-bar-f" style="width:${(Math.max(0, v || 0) / max * 100).toFixed(1)}%"></span></span>`;
    return `<div class="md-cmp-r" style="--i:${i}" role="img" aria-label="${esc(`${label}: ${e.home.name} ${fmt(h, pc)}, ${e.away.name} ${fmt(a, pc)}`)}">
      <b class="num${lead === 'h' ? ' lead' : ''}" aria-hidden="true">${fmt(h, pc)}</b>${bar(h, 'l', lead === 'h')}<em aria-hidden="true">${label}</em>${bar(a, 'r', lead === 'a')}<b class="num${lead === 'a' ? ' lead' : ''}" aria-hidden="true">${fmt(a, pc)}</b></div>` }).join('')}
    ${lite ? '' : `<p class="md-cmp-n">Gold marks the side with more. ${rows.length} stats from the match feed.</p>`}</div>`;
  return html + `</div>`;
}
function preview(e, s){
  const l5 = s.lastFiveGames || [];
  if (!l5.length) return '';
  return l5.map(t => `<h5 style="margin-top:18px">${esc(t.team?.displayName)} · last matches</h5>` + (t.events||[]).slice(0,5).map(g =>
    `<div class="ev" style="grid-template-columns:auto 1fr auto"><span class="min">${esc(new Date(g.gameDate).toLocaleDateString([], {day:'numeric',month:'short'}))}</span><span>${g.atVs==='@'?'at ':'vs '}${esc(g.opponent?.displayName||'')}</span><span class="form"><i class="${esc(g.gameResult)}">${esc(g.gameResult)}</i> <span class="num" style="margin-left:6px">${esc(g.score||'')}</span></span></div>`).join('')).join('');
}

/* momentum */
const W = { goal: 6, on: 3, off: 1.4, blk: 1, corner: 1.1 };
function flowPane(e, s){
  const ps = plays(s);
  const evs = ps.map(p => { let k = shotKind(p.type?.type); if (!k && p.type?.type === 'corner-awarded') k = 'corner'; return k ? { k, side: teamSide(p.team), m: (p.clock?.value||0)/60 } : null }).filter(x => x && x.side);
  if (!evs.length) return `<div class="note">${e.state==='pre' ? 'Momentum builds from shots, corners and goals once the match starts.' : 'Not enough play-by-play data for a momentum chart.'}</div>` + keyEventsList(e, s);
  const maxM = Math.max(90, Math.ceil(Math.max(...evs.map(x=>x.m)))+2);
  const Wd = 600, Hh = 200, mid = Hh/2, sx = m => m / maxM * Wd;
  const series = side => { const a = []; for (let m=0; m<=maxM; m+=.5) { let v = 0; for (const x of evs) if (x.side===side) { const d = m - x.m; if (d >= -1.5) v += W[x.k] * Math.exp(-(d*d)/(2*2.6*2.6)) } a.push([m,v]) } return a };
  const hs = series('home'), as = series('away');
  const max = Math.max(1, ...hs.map(x=>x[1]), ...as.map(x=>x[1]));
  const sy = v => v / max * (mid - 14);
  const path = (arr, dir) => `M0 ${mid} ` + arr.map(([m,v]) => `L${sx(m).toFixed(1)} ${(mid - dir*sy(v)).toFixed(1)}`).join(' ') + ` L${Wd} ${mid}Z`;
  let ticks = ''; for (let m=0; m<=maxM; m+=15) ticks += `<line x1="${sx(m)}" x2="${sx(m)}" y1="6" y2="${Hh-6}" stroke="var(--line)" stroke-width="1"/><text x="${sx(m)}" y="${Hh+14}" text-anchor="middle" font-size="12" fill="var(--muted)" font-family="Sofia Sans,sans-serif">${m}'</text>`;
  const goals = (s.keyEvents||[]).filter(k=>k.scoringPlay).map(k => { const side = teamSide(k.team); const x = sx((k.clock?.value||0)/60); const y = side==='home' ? 10 : Hh-10;
    return `<g><line x1="${x}" x2="${x}" y1="${mid}" y2="${y}" stroke="var(--fg)" stroke-width="1" stroke-dasharray="2 2"/><circle cx="${x}" cy="${y}" r="7" fill="var(--surface)" stroke="var(--fg)" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="2.6" fill="var(--fg)"/></g>` }).join('');
  const now = e.state === 'in' ? (()=>{ const m = parseInt(e.clock)||0; const x = sx(m); return `<line x1="${x}" x2="${x}" y1="0" y2="${Hh}" stroke="var(--live)" stroke-width="1.5"/><text x="${x+4}" y="12" font-size="12" fill="var(--live)" font-family="Sofia Sans,sans-serif">NOW</text>` })() : '';
  const ht = `<line x1="${sx(45)}" x2="${sx(45)}" y1="0" y2="${Hh}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 3"/>`;
  return `<div class="flow"><h5>Attacking pressure · shots, corners and goals</h5>
    <svg viewBox="0 -4 ${Wd} ${Hh+24}" role="img" aria-label="Momentum chart">${ticks}${ht}
      <path d="${path(hs,1)}" style="fill:var(--cmp-h,${e.hc})" fill-opacity=".75"/><path d="${path(as,-1)}" style="fill:var(--cmp-a,${e.ac})" fill-opacity=".75"/>
      <line x1="0" x2="${Wd}" y1="${mid}" y2="${mid}" stroke="var(--fg)" stroke-opacity=".4"/>
      <text x="6" y="22" font-size="12" font-weight="600" fill="var(--fg)">${esc(e.home.name)}</text><text x="6" y="${Hh-10}" font-size="12" font-weight="600" fill="var(--fg)">${esc(e.away.name)}</text>
      ${goals}${now}</svg></div>` + keyEventsList(e, s);
}
function icon(t){
  t = t || '';
  if (/goal/.test(t)) return '<svg class="ic" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5.6" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="7" cy="7" r="2.3" fill="currentColor"/></svg>';
  if (/red/.test(t)) return '<svg class="ic" width="10" height="14"><rect width="10" height="14" rx="2" fill="#E5383B"/></svg>';
  if (/yellow/.test(t)) return '<svg class="ic" width="10" height="14"><rect width="10" height="14" rx="2" fill="#F4C542"/></svg>';
  if (/substitution/.test(t)) return '<svg class="ic" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke-width="1.8" stroke-linecap="round"><path d="M4 2v9M1.5 8.5 4 11l2.5-2.5" stroke="var(--loss)"/><path d="M10 12V3M7.5 5.5 10 3l2.5 2.5" stroke="var(--win)"/></svg>';
  if (/penalty/.test(t)) return '◎';
  if (/var/.test(t)) return '▣';
  return '';
}
function keyEventsList(e, s){
  const keep = /goal|card|substitution|penalty|halftime|end-regular|var/;
  const ks = (s.keyEvents||[]).filter(k => keep.test(k.type?.type||''));
  if (!ks.length) return '';
  return `<ul class="events">` + ks.slice().reverse().map(k => {
    const t = k.type?.type || '';
    if (/halftime|end-regular/.test(t)) return `<li class="ev period">${esc(k.type.text)}</li>`;
    const side = teamSide(k.team), ps = k.participants || [];
    let who = ps[0]?.athlete?.displayName || k.shortText || '', sub = '';
    if (/substitution/.test(t)) { who = ps[0]?.athlete?.displayName || ''; sub = ps[1] ? 'off: ' + ps[1].athlete.displayName : '' }
    else if (/goal/.test(t) && ps[1]) sub = 'assist: ' + ps[1].athlete.displayName;
    else sub = k.type?.text || '';
    const body = `<div><span class="who">${side==='home'?'':icon(t)+' '}${esc(who)}${side==='home'?' '+icon(t):''}</span><small>${esc(sub)}</small></div>`;
    return `<li class="ev"><div class="h">${side==='home'?body:''}</div><span class="min">${esc(k.clock?.displayValue||'')}</span><div>${side==='away'?body:''}</div></li>`;
  }).join('') + `</ul>`;
}

/* lineups */
function lineupsPane(e, s){
  const rs = s.rosters || [];
  if (!rs.some(r=>r.roster?.length)) return lineupWait(e);
  const col = side => side === 'home' ? e.hc : e.ac;
  const sorted = ['home','away'].map(h=>rs.find(r=>r.homeAway===h)).filter(Boolean);
  const pitch = xiPitch(sorted.map(r => ({ side: r.homeAway, col: col(r.homeAway), name: r.team?.displayName, formation: r.formation, players: xiFromRoster(e, r) })), 'Starting lineups');
  const bench = r => {
    const club = r.team?.displayName || '';
    const row = p => { const nm = p.athlete?.displayName || '', g = stat(p,'totalGoals');
      return luRow({ name: nm, number: p.jersey, club, photo: ESPN_SHOT(p.athlete?.id), inn: p.subbedIn, sub: [p.position?.abbreviation, p.subbedIn ? 'came on' : p.subbedOut ? 'subbed off' : ''].filter(Boolean).join(' · '),
        ev: `${g ? icon('goal').repeat(g) : ''}${stat(p,'redCards') ? icon('red') : stat(p,'yellowCards') ? icon('yellow') : ''}${p.subbedIn ? '<span class="lu-in" aria-label="came on">↑</span>' : ''}${p.subbedOut ? '<span class="lu-out" aria-label="subbed off">↓</span>' : ''}`,
        rating: e.pstats && findMatchPlayer(e.pstats, { name: nm, number: p.jersey, side: r.homeAway })?.rating, attrs: `data-player="${esc(p.athlete?.id||'')}"` }) };
    const subs = r.roster.filter(p=>!p.starter).sort((a, b) => (b.subbedIn ? 1 : 0) - (a.subbedIn ? 1 : 0));
    return `<div><div class="head"><i style="background:var(--cmp-${r.homeAway === 'away' ? 'a' : 'h'},${col(r.homeAway)})"></i>${esc(r.team?.displayName||'')}<small>${esc(r.formation||'')}</small></div>
      <h5>Substitutes</h5>${subs.map(row).join('') || '<p class="note" style="text-align:left;padding:4px 0">No substitutes listed.</p>'}</div>`;
  };
  return pitch + `<div class="bench lu">${sorted.map(bench).join('')}</div>`;
}
/* lineup pitch with photos */
// One pitch for every lineup: photos, shirt numbers and surnames, with ratings, goals, cards and subs on top.
// Wide panels get a horizontal pitch (home left), phones a vertical one (home top), switched by a container query.
// Each player: d = 0 at their own goal → 1 at halfway, x = 0 on the team's left → 1 on its right.
const ESPN_SHOT = id => id ? `https://a.espncdn.com/i/headshots/soccer/players/full/${id}.png` : '';
const clampPct = v => Math.max(7, Math.min(93, v));
function xiLines(vertical, half){
  let s = '';
  const box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  if (vertical) {
    for (let i = 0; i < 10; i++) s += `<rect x="0" y="${i * 10.5}" width="68" height="10.5" fill="${i % 2 ? 'var(--pitch)' : 'var(--pitch-2)'}" stroke="none"/>`;
    s += box(1, 1, 66, 103) + `<path d="M1 52.5h66"/><circle cx="34" cy="52.5" r="9.15"/>` + box(13.85, 1, 40.3, 16.5) + box(24.84, 1, 18.32, 5.5) + box(13.85, 87.5, 40.3, 16.5) + box(24.84, 98.5, 18.32, 5.5)
      + `<path d="M26.7 17.5a9.15 9.15 0 0 0 14.6 0M26.7 87.5a9.15 9.15 0 0 1 14.6 0"/>`;
    return `<svg class="xi-v" viewBox="${half ? '0 52.5 68 52.5' : '0 0 68 105'}" aria-hidden="true"><g fill="none" stroke="var(--chalk)" stroke-width=".3">${s}</g></svg>`;
  }
  for (let i = 0; i < 10; i++) s += `<rect x="${i * 10.5}" y="0" width="10.5" height="68" fill="${i % 2 ? 'var(--pitch)' : 'var(--pitch-2)'}" stroke="none"/>`;
  s += box(1, 1, 103, 66) + `<path d="M52.5 1v66"/><circle cx="52.5" cy="34" r="9.15"/>` + box(1, 13.85, 16.5, 40.3) + box(1, 24.84, 5.5, 18.32) + box(87.5, 13.85, 16.5, 40.3) + box(98.5, 24.84, 5.5, 18.32)
    + `<path d="M17.5 26.7a9.15 9.15 0 0 1 0 14.6M87.5 26.7a9.15 9.15 0 0 0 0 14.6"/>`;
  return `<svg class="xi-h" viewBox="0 0 105 68" aria-hidden="true"><g fill="none" stroke="var(--chalk)" stroke-width=".3">${s}</g></svg>`;
}
function xiPlayer(p, side, col, half){
  const d = Math.max(0, Math.min(1, p.d)), x = Math.max(0, Math.min(1, p.x));
  const depth = half ? 100 - (8 + d * 84) : 7 + d * 41;
  const pos = half ? { vx: clampPct(x * 100), vy: depth, hx: clampPct(x * 100), hy: depth }
    : side === 'home' ? { vx: clampPct((1 - x) * 100), vy: depth, hx: depth, hy: clampPct(x * 100) }
    : { vx: clampPct(x * 100), vy: 100 - depth, hx: 100 - depth, hy: clampPct((1 - x) * 100) };
  const L = lum(col), ink = (L + .05) / .0556 > 1.05 / (L + .05) ? '#111' : '#fff';   // the shirt number takes whichever ink reads better on the shirt (dark from about 18% luminance up)
  const g = +p.goals || 0;
  const badges = (g ? `<i class="xp-g" aria-hidden="true">${g > 1 ? `<b>${g}</b>` : ''}</i>` : '')
    + (p.rc ? '<i class="xp-c r" aria-hidden="true"></i>' : p.yc ? '<i class="xp-c" aria-hidden="true"></i>' : '')
    + (p.off ? '<i class="xp-off" aria-hidden="true">↓</i>' : '') + (p.warn ? `<i class="xp-warn" aria-hidden="true">!</i>` : '');
  const label = [p.number ? '#' + p.number : '', p.name, p.pos, p.rating ? 'rating ' + (+p.rating).toFixed(1) : '', g ? `${g} goal${g > 1 ? 's' : ''}` : '', p.rc ? 'sent off' : p.yc ? 'booked' : '', p.off ? 'subbed off' : '', p.note || ''].filter(Boolean).join(' · ');
  return `<button class="xp s-${side === 'away' ? 'away' : 'home'}${p.low ? ' low' : ''}${p.warn ? ' warn' : ''}" style="--vx:${pos.vx}%;--vy:${pos.vy}%;--hx:${pos.hx}%;--hy:${pos.hy}%;--c:var(--cmp-${side === 'away' ? 'a' : 'h'},${col});--ci:${ink}" ${p.attrs || ''} data-tip="${esc(label)}" aria-label="${esc(label)}">
    <span class="xp-ph">${pface(p.name, p.club, p.photo, 'xp-img')}<span class="xp-no">${esc(p.number || '')}</span>${p.rating ? rtChip(p.rating) : ''}${badges}</span>
    <span class="xp-nm">${p.number ? `<b>${esc(p.number)}</b>` : ''}${esc(p.short || p.name || '')}</span></button>`;
}
// teams: [{ side, col, name, formation, players }]; one team draws half a pitch, attacking upwards
function xiPitch(teams, label = 'Lineups'){
  teams = teams.filter(t => t?.players?.length); if (!teams.length) return '';
  const half = teams.length === 1;
  const head = `<div class="xi-head">${teams.map(t => `<span><i style="background:var(--cmp-${t.side === 'away' ? 'a' : 'h'},${t.col})"></i>${esc(t.name || '')}${t.formation ? ` <small>${esc(t.formation)}</small>` : ''}</span>`).join('')}</div>`;
  return `<div class="xi-box">${half ? '' : head}<div class="pitch-wrap xi${half ? ' half' : ''}" id="pitchWrap" role="group" aria-label="${esc(label)}">${xiLines(true, half)}${half ? '' : xiLines(false)}
    ${teams.map(t => t.players.map(p => xiPlayer(p, t.side, t.col, half)).join('')).join('')}</div></div>`;
}
// ESPN-style positions ("CD-L", "RW", "F"): rows by depth, left to right by side
function xiFromPositions(list){
  const rows = {};
  list.forEach(p => { const i = posInfo(p.pos); (rows[i.depth] ??= []).push({ p, ...i }) });
  const depths = Object.keys(rows).map(Number).sort((a, b) => a - b), outfield = depths.filter(d => d > 0);
  const dOf = { 0: 0 }; outfield.forEach((dp, i) => dOf[dp] = outfield.length === 1 ? .6 : .22 + i * (.78 / (outfield.length - 1)));
  const out = [];
  for (const dp of depths) rows[dp].sort((a, b) => a.lat - b.lat || (a.p.place || 0) - (b.p.place || 0)).forEach((o, i, row) => out.push({ ...o.p, d: dOf[dp], x: (i + 1) / (row.length + 1) }));
  return out;
}
// FotMob lineup players carry their own layout: x along the pitch from their goal, y across from their left
function xiFromFM(t, club, e){
  return (t?.starters || []).filter(p => p.x != null).map(p => ({ d: Math.min(1, p.x / .92), x: p.y, name: p.name, short: p.last || (p.name || '').split(' ').slice(-1)[0], number: p.number,
    club, photo: p.id ? FMP(p.id) : '', rating: e && e.src === 'fm' && p.id && e.pstats ? findMatchPlayer(e.pstats, { fmId: p.id })?.rating : null,
    attrs: `data-pname="${esc(p.name)}"${p.id ? ` data-fmp="${esc(p.id)}"` : ''}` }));
}
// the ESPN match roster for one side, laid out by position
function xiFromRoster(e, r){
  const club = r.team?.displayName || '';
  return xiFromPositions(r.roster.filter(p => p.starter).map(p => {
    const nm = p.athlete?.displayName || '', mp = e.pstats && findMatchPlayer(e.pstats, { name: nm, number: p.jersey, side: r.homeAway });
    return { pos: p.position?.abbreviation, place: +p.formationPlace || 0, name: nm, short: p.athlete?.lastName || p.athlete?.shortName || nm, number: p.jersey, club, photo: ESPN_SHOT(p.athlete?.id),
      rating: mp?.rating, goals: stat(p, 'totalGoals'), yc: stat(p, 'yellowCards'), rc: stat(p, 'redCards'), off: p.subbedOut, attrs: `data-player="${esc(p.athlete?.id || '')}"` };
  }));
}
// a compact player row for benches and squad lists
function luRow(p){
  return `<button class="lu-row${p.inn ? ' in' : ''}" ${p.attrs || ''}>${pface(p.name, p.club, p.photo, 'mini')}<b class="num">${esc(p.number || '')}</b>
    <span class="nm"><span>${esc(p.name || '')}</span>${p.sub ? `<small>${esc(p.sub)}</small>` : ''}</span><span class="lu-ev">${p.ev || ''}</span>${p.rating ? rtChip(p.rating) : '<span></span>'}</button>`;
}

/* table */
async function loadTable(e){
  const slug = e.summarySlug || e.slug;
  const target = () => document.getElementById('tbl');
  const season = S.tblSeason ?? seasonOf(e.date, slug), key = slug + '|' + season;
  if (target() && !$('mtSeason')) target().insertAdjacentHTML('beforebegin', `<div class="tc-bar">${seasonSelect('mtSeason', season, slug)}</div>`);
  let data = S.standings[key], failed = false;
  // a match from ESPN's all-competitions scoreboard ("all") names no league, and ESPN answers its table with HTTP 400:
  // use the table that came with the match summary instead of asking
  if (!data && slug && slug !== 'all') {
    try { data = await getJSON(`${BASE2}/${slug}/standings?season=${season}`); S.standings[key] = data } catch { data = null; failed = true }
  }
  const el = target(); if (!el || S.tab !== 'table') return;
  const groups = data ? (data.children?.length ? data.children : data.standings ? [data] : []) : [];
  const ok = groups.filter(g => g.standings?.entries?.length);
  if (!ok.length) {
    const lite = S.summary?.standings?.groups?.filter(g=>g.standings?.entries?.length) || [];
    if (!lite.length) { el.innerHTML = failed && window.flFeeds ? window.flFeeds.inline('League table unavailable right now.', 'data-mttblretry') : `<div class="note">No league table for this competition.</div>`; return }
    el.innerHTML = lite.map(g => tableHTML(e, g.header || '', g.standings.entries, true)).join(''); return;
  }
  // show groups containing either team first when there are many groups
  const has = g => g.standings.entries.some(x => x.team?.id === e.home.id || x.team?.id === e.away.id);
  const ordered = ok.length > 2 ? [...ok.filter(has), ...ok.filter(g=>!has(g))].slice(0, Math.max(1, ok.filter(has).length)) : ok;
  el.innerHTML = ordered.map(g => tableHTML(e, ok.length > 1 ? (g.name || g.abbreviation) : '', g.standings.entries)).join('');
}
function tableHTML(e, name, entries, lite){
  const v = (x, n) => { const s = (x.stats||[]).find(s=>s.name===n || s.type===n); return s ? (s.displayValue ?? s.value) : '' };
  const notes = new Map(), sorted = entries.slice().sort((a,b) => (+v(a,'rank')||0) - (+v(b,'rank')||0)), maxPts = Math.max(1, ...sorted.map(x => +v(x,'points') || 0));
  const rows = sorted.map((x, i) => {
    const t = x.team || {}; const id = t.id || x.id; const nm = t.shortDisplayName || t.displayName || x.team;
    if (x.note) notes.set(x.note.description, x.note.color);
    const side = id === e.home.id ? 'home' : id === e.away.id ? 'away' : '', logo = t.logos?.[0]?.href;
    const w = +v(x,'wins') || 0, d = +v(x,'ties') || 0, l = +v(x,'losses') || 0, gd = v(x,'pointDifferential'), pts = +v(x,'points') || 0;
    return `<div class="mt-r${side ? ' hl ' + side : ''}" role="row" style="--i:${Math.min(i, 20)};${side ? `--c:${side === 'home' ? e.hc : e.ac};` : ''}${x.note ? `--z:${esc(x.note.color)}` : ''}">
      <span class="mt-rk num">${esc(v(x,'rank')||i+1)}</span>
      <span class="mt-t">${logo?`<img src="${esc(logo)}" alt="" loading="lazy">`:'<i></i>'}${id ? `<button class="linkbtn" data-team="${esc(id)}">${esc(nm)}</button>` : `<b>${esc(nm)}</b>`}${side ? `<em>${side === 'home' ? 'Home' : 'Away'}</em>` : ''}</span>
      <span class="mt-rec" aria-hidden="true">${w + d + l ? `<i class="w" style="flex-grow:${w}"></i><i class="d" style="flex-grow:${d}"></i><i class="l" style="flex-grow:${l}"></i>` : ''}</span>
      <span class="num">${esc(v(x,'gamesPlayed'))}</span><span class="num">${w}</span><span class="num">${d}</span><span class="num">${l}</span>
      <span class="num mt-gd ${parseFloat(gd) > 0 ? 'up' : parseFloat(gd) < 0 ? 'down' : ''}">${esc(gd)}</span>
      <span class="mt-pts num" style="--f:${(pts / maxPts).toFixed(3)}"><b>${pts}</b></span></div>`;
  }).join('');
  return `${name?`<div class="grp-name">${esc(name)}</div>`:''}<div class="mt" role="table" aria-label="League table"><div class="mt-h" role="row"><span>#</span><span>Team</span><span>Record</span><span>P</span><span>W</span><span>D</span><span>L</span><span>GD</span><span>Pts</span></div>${rows}</div>
    ${notes.size?`<div class="notes">${[...notes].map(([d,c])=>`<span><i style="background:${esc(c)}"></i>${esc(d)}</span>`).join('')}</div>`:''}`;
}

/* feed */
function feedKind(t){ t = t || ''; return /goal/.test(t) ? 'goal' : /red-card/.test(t) ? 'red' : /yellow/.test(t) ? 'yellow' : /substitution/.test(t) ? 'sub' : /penalty/.test(t) ? 'pen' : /on-target|saved/.test(t) ? 'on' : /blocked/.test(t) ? 'blk' : /shot|attempt|missed/.test(t) ? 'off' : /corner/.test(t) ? 'corner' : /foul|offside|handball/.test(t) ? 'foul' : /half|kickoff|start|end/.test(t) ? 'whistle' : '' }
const FEED_LBL = { goal: 'Goal', red: 'Red card', yellow: 'Yellow card', sub: 'Substitution', pen: 'Penalty', on: 'On target', blk: 'Blocked', off: 'Off target', corner: 'Corner', foul: 'Foul', whistle: 'Whistle' };
const FEED_ICO = { on: '<circle cx="8" cy="8" r="5.500"/><circle cx="8" cy="8" r="1.800" fill="currentColor"/>', off: '<circle cx="8" cy="8" r="5.500"/>', blk: '<path d="M4 4l8 8M12 4l-8 8"/>', corner: '<path d="M4 14V2l8 3-8 3"/>', foul: '<path d="M8 3v6M8 12.500v.01"/>', whistle: '<circle cx="8" cy="8" r="5.500"/><path d="M8 5v3l2 1.500"/>', '': '<circle cx="8" cy="8" r="1.600" fill="currentColor"/>' };
function feedPane(e, s){
  const all = (s.commentary||[]).slice().reverse();
  if (!all.length) return `<div class="note">${e.state==='pre' ? 'Live commentary starts at kick-off.' : 'No commentary for this match.'}</div>`;
  const BIG = ['goal','red','yellow','sub','pen'], items = all.map(x => ({ x, k: feedKind(x.play?.type?.type), side: teamSide(x.play?.team) }));
  const nKey = items.filter(i => BIG.includes(i.k)).length, only = S.feedKey && nKey, c = only ? items.filter(i => BIG.includes(i.k)) : items;
  return `<div class="fd-bar"><div class="seg"><button class="${only ? '' : 'on'}" data-act="feedf" data-to="">Everything <small>${items.length}</small></button><button class="${only ? 'on' : ''}" data-act="feedf" data-to="1" ${nKey ? '' : 'disabled'}>Key moments <small>${nKey}</small></button></div></div>
    <ol class="fd">${c.map(({ x, k, side }, i) => { const t = x.play?.type?.type || '', ic = icon(t) && BIG.includes(k) ? icon(t) : `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${FEED_ICO[k] ?? FEED_ICO['']}</svg>`;
      return `<li class="fd-i ${k || 'plain'}${side ? ' ' + side : ''}" style="--c:${side === 'home' ? e.hc : side === 'away' ? e.ac : 'var(--muted)'};--i:${Math.min(i, 14)}"><span class="fd-min num">${esc(x.time?.displayValue||'')}</span><span class="fd-ico" aria-hidden="true">${ic}</span>
        <div class="fd-b">${k ? `<small>${FEED_LBL[k]}${side ? ' · ' + esc(e[side].name) : ''}</small>` : ''}<p>${esc(x.text)}</p></div></li>` }).join('')}</ol>`;
}

/* ---------- image fallbacks ---------- */
// ESPN has no picture for many players and smaller clubs; the local server finds a Transfermarkt one instead.
const SIL = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 38'%3E%3Crect width='30' height='38' fill='%23d5dbe5'/%3E%3Ccircle cx='15' cy='14' r='6.5' fill='%2394a0b4'/%3E%3Cpath d='M2 38c0-8 6-12.5 13-12.5S28 30 28 38z' fill='%2394a0b4'/%3E%3C/svg%3E";
const teamNames = new Map(), athleteNames = new Map();
const imgTeam = name => `/api/img/team?name=${encodeURIComponent(name || '')}`;
const imgPlayer = (name, club) => `/api/img/player?name=${encodeURIComponent(name || '')}&club=${encodeURIComponent(club || '')}`;
// player photo that falls back source by source, then to initials; used on pitches and lists
function pface(name, club, photo, cls){
  const srcs = [photo, imgPlayer(name, club)].filter(Boolean);
  return `<img class="${cls}" src="${esc(srcs[0])}" alt="" decoding="async" data-ini="${esc(initials(name))}"${srcs[1] ? ` data-fb="${esc(srcs.slice(1).join('|'))}"` : ''}>`;
}
// <img> for a player: Transfermarkt photo if known, else ask the server, else a silhouette
function face(name, club, photo, cls = 'face-s'){
  return `<img class="${cls}" src="${esc(photo || imgPlayer(name, club))}" alt="" loading="lazy" data-sil="1"${photo ? ` data-fb="${esc(imgPlayer(name, club))}"` : ''}>`;
}
document.addEventListener('error', ev => {
  const img = ev.target; if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.ini != null) {   // lineup/squad photos: try each source once, then show initials (never the flickering retry loop)
    const next = (img.dataset.fb || '').split('|').filter(Boolean);
    if (next.length) { img.dataset.fb = next.slice(1).join('|'); img.src = next[0]; return }
    const ini = document.createElement('span'); ini.className = img.className.replace('xp-img', 'xp-ini') + ' ini'; ini.textContent = img.dataset.ini; ini.setAttribute('aria-hidden', 'true');
    img.replaceWith(ini); return;
  }
  const chain = (img.dataset.fb || '').split('|').filter(Boolean);
  if (chain.length) { img.dataset.fb = chain.slice(1).join('|'); img.src = chain[0]; return }
  const team = img.src.match(/teamlogos\/soccer\/500\/(\d+)\.png/);
  if (team && teamNames.has(team[1]) && !img.dataset.tried) { img.dataset.tried = 1; img.src = imgTeam(teamNames.get(team[1])); return }
  const shot = img.src.match(/headshots\/soccer\/players\/full\/(\d+)\.png/);
  if (shot && athleteNames.has(shot[1]) && !img.dataset.tried) { img.dataset.tried = 1; img.dataset.sil = 1; img.src = imgPlayer(...athleteNames.get(shot[1])); return }
  // the server answers 503 while Transfermarkt is rate-limiting us: show the silhouette, then try again later
  const api = img.src.match(/^(.*\/api\/img\/[^#]*?)(?:&r=\d+)?$/);
  // a crest shows the team's initials at once; one quiet look later puts the crest back if the server finds it
  if (api && /\/api\/img\/team/.test(api[1])) { const badge = crestInitials(img); if (badge && !img.dataset.retry) { img.dataset.retry = 1;
    setTimeout(() => { if (!badge.isConnected) return; const probe = new Image(); probe.onload = () => { if (badge.isConnected) { img.src = probe.src; badge.replaceWith(img) } }; probe.src = `${api[1]}&r=1` }, 25000) } return }
  if (api && (+img.dataset.retry || 0) < 3) { const n = (+img.dataset.retry || 0) + 1; img.dataset.retry = n; img.src = SIL;
    setTimeout(() => { if (img.isConnected) img.src = `${api[1]}&r=${n}` }, 25000 * n); return }
  if (img.dataset.sil) { delete img.dataset.sil; img.src = SIL; return }
  if (/\/api\/img\/team/.test(img.src) || team) crestInitials(img, team);
}, true);
// a crest that never loads becomes the team's initials in the same space, never a hole in the row
function crestInitials(img, team){
  let name = ''; try { name = new URL(img.src, location.href).searchParams.get('name') || '' } catch (e) { window.flLog?.('soccer', e) }
  name = name || (team && teamNames.get(team[1])) || img.alt || '';
  if (!name) { img.style.visibility = 'hidden'; return null }
  const b = document.createElement('span'); b.className = `${img.className} crest-ini`.trim(); b.setAttribute('aria-hidden', 'true');
  b.textContent = img.dataset.abbr && window.flTeamMark ? window.flTeamMark({ abbr: img.dataset.abbr, name }) : initials(name); img.replaceWith(b); return b;   // the club's own abbreviation when the crest carried it (cards.js flTeamMark)
}

/* dark-only logos (black league and club marks vanish on dark backgrounds): measure each logo once, and give the dark ones a light chip */
const logoDark = new Map();   // src -> true / false / null (couldn't be read)
const LOGO_SRC = /logo|crest|wappen|teamlogo|api\/img\/team/i;
function paintLogo(img, dark){ img.classList.toggle('lg-dark', !!dark) }
document.addEventListener('load', ev => {
  const img = ev.target; if (!(img instanceof HTMLImageElement) || !LOGO_SRC.test(img.src) || /^data:/.test(img.src)) return;
  if (logoDark.has(img.src)) return paintLogo(img, logoDark.get(img.src));
  logoDark.set(img.src, null);
  const probe = new Image(); probe.crossOrigin = 'anonymous';
  probe.onload = () => { try {
    const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(probe, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data; let n = 0, sum = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { n++; sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255 }
    const dark = n > 20 && sum / n < 0.15; logoDark.set(probe.src, dark);
    document.querySelectorAll('img').forEach(i => { if (i.src === probe.src) paintLogo(i, dark) });
  } catch (e) { window.flLog?.('index', e) } };
  probe.src = img.src;
}, true);

// when the right-hand panel has nothing to show, hide it so the list can use the full width
new MutationObserver(() => {
  const empty = !!$('sheet').querySelector(':scope > .sheet-empty') || !$('sheet').innerHTML.trim();
  document.querySelector('.shell').classList.toggle('no-sheet', empty);
}).observe(document.getElementById('sheet'), { childList: true });
document.querySelector('.shell').classList.toggle('no-sheet', !!document.querySelector('#sheet > .sheet-empty'));

/* every notification gets a dismiss button. At most two show at once (the oldest goes), and they sit just below the
   header wherever it is, never over it (live review 3:50, Dec 8: goal toasts stacked over the header) */
const TOAST_MAX = 2;
function toastPlace(){
  const box = document.getElementById('toasts'), hd = document.querySelector('header.top'); if (!box) return;
  const b = hd ? hd.getBoundingClientRect().bottom : 0;
  box.style.top = `max(calc(env(safe-area-inset-top, 0px) + 8px), ${Math.round(b) + 8}px)`;
}
addEventListener('scroll', () => { if (document.getElementById('toasts')?.children.length) toastPlace() }, { passive: true });
addEventListener('resize', toastPlace);
new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) {
  if (!(n instanceof HTMLElement) || !n.classList.contains('toast')) continue;
  const box = n.parentElement, all = box ? [...box.children].filter(x => x.classList.contains('toast')) : [];
  for (const old of all.slice(0, Math.max(0, all.length - TOAST_MAX))) old.remove();
  toastPlace();
  if (n.querySelector('.toast-x')) continue;
  const x = document.createElement('button'); x.className = 'toast-x'; x.type = 'button'; x.setAttribute('aria-label', 'Dismiss notification'); x.innerHTML = flIcon('x', 16);
  x.addEventListener('click', ev => { ev.stopPropagation(); n.remove() });
  n.appendChild(x);
} }).observe(document.getElementById('toasts'), { childList: true });

/* ---------- local server data: Kalshi odds, Transfermarkt values & injuries ---------- */
const timed = new Map();
async function cjT(url, ttl){
  const hit = timed.get(url);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  const p = getJSON(url).then(d => { if (d && d.error) throw new Error(d.error); return d });
  timed.set(url, { t: Date.now(), p }); p.catch(() => timed.delete(url));
  return p;
}
const KX = {'eng.1':'EPL','esp.1':'LALIGA','ger.1':'BUNDESLIGA','ita.1':'SERIEA','fra.1':'LIGUE1','por.1':'LIGAPORTUGAL','ned.1':'EREDIVISIE','sco.1':'SCOTTISHPREM','tur.1':'SUPERLIG','eng.2':'EFLCHAMPIONSHIP',
  'uefa.champions':'UCL','uefa.europa':'UEL','uefa.europa.conf':'UECL','eng.fa':'FACUP','eng.league_cup':'EFLCUP','esp.copa_del_rey':'COPADELREY','ger.dfb_pokal':'DFBPOKAL','ita.coppa_italia':'COPPAITALIA',
  'usa.1':'MLS','mex.1':'LIGAMX','concacaf.champions':'CONCACAFCCUP','concacaf.leagues.cup':'LEAGUESCUP','conmebol.libertadores':'CONMEBOLLIB','conmebol.sudamericana':'CONMEBOLSUD','arg.1':'ARGPREMDIV',
  'bra.1':'BRASILEIRO','ksa.1':'SAUDIPL','isr.1':'ISRPL','uefa.nations':'UEFANL','concacaf.nations.league':'CONCACAFNL','fifa.friendly':'INTLFRIENDLY','caf.nations':'AFCON','fifa.world':'FIFA'};
S.odds = new Map();      // event id -> { ml, spread, total, url }
S.serverOK = null;       // false when the page is served without server.py
const STOP = /\b(fc|cf|afc|sc|ac|club|de|cd|ud|sk|fk|bk|ss|as|calcio|football|futbol|the)\b/g;
const tn = s => normName(s).replace(STOP, ' ').replace(/\s+/g, ' ').trim();
function teamSim(a, b){
  a = tn(a); b = tn(b); if (!a || !b) return 0; if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return .85;
  const A = new Set(a.split(' ')), B = new Set(b.split(' ')); let n = 0; A.forEach(x => B.has(x) && n++);
  return n / new Set([...A, ...B]).size;
}
const MON = {JAN:0,FEB:1,MAR:2,APR:3,MAY:4,JUN:5,JUL:6,AUG:7,SEP:8,OCT:9,NOV:10,DEC:11};
function kxDate(ticker){ const m = ticker.match(/-(\d{2})([A-Z]{3})(\d{2})/); return m ? Date.UTC(2000 + +m[1], MON[m[2]], +m[3]) : null }
const price = m => { const b = +m.yes_bid_dollars, a = +m.yes_ask_dollars, l = +m.last_price_dollars;
  return b > 0 && a > 0 ? (b + a) / 2 : l || b || a || 0 };
const prev = m => +m.previous_price_dollars || null;
async function kxSeries(prefix, kind){
  const d = await cjT(`/api/kalshi/events?series_ticker=KX${prefix}${kind}&status=open&with_nested_markets=true&limit=200`, 20000);
  S.serverOK = true; return d.events || [];
}
function kxFind(events, e){
  const day = Date.UTC(e.date.getUTCFullYear(), e.date.getUTCMonth(), e.date.getUTCDate());
  let best = null, bestScore = 0;
  for (const k of events) {
    const kd = kxDate(k.event_ticker); if (kd != null && Math.abs(kd - day) > 864e5 * 1.5) continue;
    const [A, B] = (k.title || '').split(/ vs\.? | v | at /i).map(s => (s||'').replace(/:.*$/, ''));
    const straight = Math.max(teamSim(e.home.full, A), teamSim(e.home.name, A)) + Math.max(teamSim(e.away.full, B), teamSim(e.away.name, B));
    const swapped = Math.max(teamSim(e.home.full, B), teamSim(e.home.name, B)) + Math.max(teamSim(e.away.full, A), teamSim(e.away.name, A));
    const sc = Math.max(straight, swapped);
    if (sc > bestScore) { bestScore = sc; best = k }
  }
  return bestScore >= 1.1 ? best : null;
}
function sideOf(e, label){ const h = Math.max(teamSim(e.home.full, label), teamSim(e.home.name, label)), a = Math.max(teamSim(e.away.full, label), teamSim(e.away.name, label)); return h > a ? 'home' : a > h ? 'away' : null }
function parseML(e, k){
  const out = { ticker: k.event_ticker };
  for (const m of k.markets || []) {
    const lbl = m.yes_sub_title || '';
    const side = /^(tie|draw)$/i.test(lbl) ? 'draw' : sideOf(e, lbl.replace(/ wins?$/i, ''));
    if (side) out[side] = { p: price(m), prev: prev(m), vol: +m.volume_fp || 0, ticker: m.ticker };
  }
  return out.home && out.away ? out : null;
}
async function loadListOdds(){
  const pool = [...S.events.values(), ...S.extra.values()];   // today's list plus any league "upcoming" list
  const slugs = [...new Set(pool.filter(e => e.state !== 'post' && KX[e.slug]).map(e => e.slug))];
  if (!slugs.length) return;
  const res = await Promise.allSettled(slugs.map(s => kxSeries(KX[s], 'GAME').then(evs => ({ s, evs }))));
  if (res.every(r => r.status === 'rejected')) { S.serverOK = S.serverOK || false; return }
  let changed = false;
  for (const r of res) { if (r.status !== 'fulfilled') continue;
    for (const e of pool) { if (e.slug !== r.value.s || e.state === 'post') continue;
      const k = kxFind(r.value.evs, e); if (!k) continue;
      const ml = parseML(e, k); if (!ml) continue;
      const o = S.odds.get(e.id) || {}; o.ml = ml; S.odds.set(e.id, o); changed = true } }
  if (changed) render();
}
// One request per match at a time, and a match Kalshi has no market for is asked again only after a pause.
// (Without this, a pane that rendered "no market yet" asked again, re-rendered, asked again... every 70ms: the game-click freeze.)
const oddsInFlight = new Map(), oddsTried = new Map();
function oddsDue(e, wait = 45000){ return !oddsInFlight.has(e.id) && Date.now() - (oddsTried.get(e.id) || 0) > wait }
function loadMatchOdds(e){
  if (oddsInFlight.has(e.id)) return oddsInFlight.get(e.id);
  oddsTried.set(e.id, Date.now());
  const p = loadMatchOdds_(e).finally(() => oddsInFlight.delete(e.id));
  oddsInFlight.set(e.id, p); return p;
}
async function loadMatchOdds_(e){
  const pre = KX[e.slug]; if (!pre) return { none: true };
  const [g, sp, to] = await Promise.allSettled(['GAME','SPREAD','TOTAL'].map(k => kxSeries(pre, k)));
  if ([g, sp, to].every(r => r.status === 'rejected')) return { offline: true };
  const o = S.odds.get(e.id) || {};
  const kg = val(g) && kxFind(val(g), e); if (kg) { o.ml = parseML(e, kg); o.title = kg.title }
  const ks = val(sp) && kxFind(val(sp), e);
  if (ks) o.spread = (ks.markets||[]).map(m => ({ side: sideOf(e, (m.yes_sub_title||'').replace(/ wins by.*$/i, '')), line: +m.floor_strike, p: price(m), prev: prev(m), label: m.yes_sub_title })).filter(x => x.side).sort((a,b) => a.line - b.line);
  const kt = val(to) && kxFind(val(to), e);
  if (kt) o.total = (kt.markets||[]).map(m => ({ line: +m.floor_strike, p: price(m), prev: prev(m) })).filter(x => x.line).sort((a,b) => a.line - b.line);
  o.at = Date.now(); o.found = !!(kg || ks || kt);
  S.odds.set(e.id, o); return o;
}
const { pct } = flCore;
const american = p => !p || p >= .995 || p <= .005 ? '–' : p >= .5 ? '−' + Math.round(100 * p / (1 - p)) : '+' + Math.round(100 * (1 - p) / p);
function moveTag(p, was){
  if (was == null || !p) return '';
  const d = Math.round((p - was) * 100); if (!d) return `<span class="mv flat" title="No change in 24 hours">–</span>`;
  return `<span class="mv ${d > 0 ? 'up' : 'down'}" title="${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)} points in 24 hours">${d > 0 ? flIcon('up', 12, { label: 'Up' }) : flIcon('down', 12, { label: 'Down' })}${Math.abs(d)}</span>`;
}
const lastSeenOdds = new Map();
function flashKey(k, p){ const was = lastSeenOdds.get(k); lastSeenOdds.set(k, p); return was != null && Math.abs(was - p) >= .005 ? (p > was ? ' tick-up' : ' tick-down') : '' }
function oddsPane(e){
  const o = S.odds.get(e.id);
  if (!KX[e.slug]) return `<div class="note">Kalshi doesn't list markets for ${esc(e.league.name)}.</div>`;
  if (!o || !o.at) { if (!oddsDue(e)) return `<div class="note">Kalshi isn't answering right now. It tries again on the next refresh.</div>`;
    loadMatchOdds(e).then(() => { if (S.tab === 'odds' && S.sel === e.id) renderSheet() }); return `<div class="skel" style="height:240px"></div>` }
  if (o.offline) return serverNote('odds');
  if (!o.found) return `<div class="note">${e.state === 'post' ? 'Markets for this match have closed.' : 'No Kalshi market found for this match yet.'}</div>`;
  // every price is a button: tap to drop it on the slip, which works out the chance, the fair price and what a stake returns
  const slip = S.slip?.id === e.id ? S.slip : (S.slip = { id: e.id, legs: [], stake: S.slip?.stake || 10 });
  const on = k => slip.legs.some(l => l.k === k), pick = (k, label, p) => `data-act="slip" data-k="${esc(k)}" data-label="${esc(label)}" data-p="${p}" aria-pressed="${on(k)}"`;
  let html = '';
  if (o.ml) {
    const C = 2 * Math.PI * 34;
    const cell = (k, label, col) => { const x = o.ml[k]; if (!x) return '';
      return `<button class="ob${on('ml' + k) ? ' on' : ''}${flashKey(e.id+k, x.p)}" style="--c:${col}" ${pick('ml' + k, k === 'draw' ? 'Draw' : label + ' win', x.p)}>
        <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34"/><circle class="v" cx="40" cy="40" r="34" stroke-dasharray="${(x.p * C).toFixed(1)} ${C.toFixed(1)}"/></svg>
        <b class="num">${pct(x.p)}<small>%</small></b><span class="lbl">${esc(label)}</span><span class="am num">${american(x.p)} ${moveTag(x.p, x.prev)}</span></button>` };
    html += `<div class="sub-h" style="margin-top:0"><h5>Match result</h5><small>Price = chance to win · tap to add to your slip</small></div>
      <div class="obs">${cell('home', e.home.name, e.hc)}${cell('draw', 'Draw', 'var(--draw)')}${cell('away', e.away.name, e.ac)}</div>`;
  }
  const chip = (k, label, top, p, prev, col, main) => `<button class="oc${on(k) ? ' on' : ''}${main ? ' main' : ''}${flashKey(e.id + k, p)}" style="--c:${col};--p:${pct(p)}%" ${pick(k, label, p)}><span>${esc(top)}</span><b class="num">${pct(p)}%</b><small class="num">${american(p)} ${moveTag(p, prev)}</small></button>`;
  if (o.spread?.length) {
    html += `<div class="sub-h"><h5>Spread</h5><small>Win by more than</small></div>` + ['home','away'].map(side => {
      const rows = o.spread.filter(x => x.side === side); if (!rows.length) return ''; const t = e[side];
      return `<div class="ocs-r"><span class="ocs-t"><img src="${esc(t.logo)}" alt="">${esc(t.abbr || t.name)}</span><div class="ocs">${rows.map(x => chip('s' + side + x.line, `${t.abbr || t.name} −${x.line}`, `−${x.line}`, x.p, x.prev, side === 'home' ? e.hc : e.ac)).join('')}</div></div>` }).join('');
  }
  if (o.total?.length) {
    const main = o.total.reduce((a, b) => Math.abs(b.p - .5) < Math.abs(a.p - .5) ? b : a);
    html += `<div class="sub-h"><h5>Total goals</h5><small>Main line ${main.line}</small></div>
      <div class="ocs-r"><span class="ocs-t">Over</span><div class="ocs">${o.total.map(x => chip('to' + x.line, `Over ${x.line} goals`, `O ${x.line}`, x.p, x.prev, 'var(--accent)', x === main)).join('')}</div></div>
      <div class="ocs-r"><span class="ocs-t">Under</span><div class="ocs">${o.total.map(x => chip('tu' + x.line, `Under ${x.line} goals`, `U ${x.line}`, 1 - x.p, x.prev != null ? 1 - x.prev : null, 'var(--draw)', x === main)).join('')}</div></div>`;
  }
  html += slipHTML(slip);
  html += `<p class="srcnote">Prices from <a href="https://kalshi.com/sports/soccer" target="_blank" rel="noopener">Kalshi</a>, updated ${new Date(o.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})} and every 20 seconds while this tab is open. The arrows show the change over 24 hours. American odds are converted from the price and ignore fees.</p>`;
  return html;
}
function slipHTML(slip){
  const n = slip.legs.length, p = slip.legs.reduce((a, l) => a * l.p, 1), ret = n && p > 0 ? slip.stake / p : 0;
  return `<div class="slip${n ? ' has' : ''}" aria-live="polite"><div class="slip-h"><b>Your slip</b><small>${n ? `${n} pick${n === 1 ? '' : 's'}` : 'Tap any price above'}</small>${n ? `<button class="linkbtn" data-act="slipclear">Clear</button>` : ''}</div>
    ${n ? `<div class="slip-legs">${slip.legs.map(l => `<button data-act="slip" data-k="${esc(l.k)}" data-label="${esc(l.label)}" data-p="${l.p}" title="Remove">${esc(l.label)} <b class="num">${pct(l.p)}%</b>${flIcon('x', 14)}</button>`).join('')}</div>
    <div class="slip-st" role="group" aria-label="Stake"><span>Stake</span>${[5, 10, 25, 50, 100].map(v => `<button class="${slip.stake === v ? 'on' : ''}" data-act="slipstake" data-to="${v}">$${v}</button>`).join('')}</div>
    <div class="slip-out"><div><b class="num">${p < .01 ? '<1' : pct(p)}%</b><span>Chance</span></div><div><b class="num">${american(p)}</b><span>Fair price</span></div><div><b class="num">$${ret.toFixed(2)}</b><span>Returns</span></div><div class="win"><b class="num">+$${(ret - slip.stake).toFixed(2)}</b><span>Profit</span></div></div>
    ${n > 1 ? `<p class="slip-n">Picks are multiplied together as if they were unrelated. Picks from the same match are linked, so treat a combined number as a rough guide.</p>` : ''}` : ''}</div>`;
}
function serverNote(what){
  return `<div class="note">${what === 'odds' ? 'Odds' : 'Market values, photos and injuries'} are delayed. Try again in a minute.</div>`;
}

/* Transfermarkt squads */
function squadFor(teamName){ return cjT(`/api/tm/squad?team=${encodeURIComponent(teamName)}`, 30 * 60e3).then(d => { S.serverOK = true; return d }) }
function tmMatch(squad, name){
  if (!squad?.players || !name) return null;
  const k = normName(name), parts = k.split(' '), last = parts[parts.length - 1], first = parts[0];
  const ps = squad.players;
  return ps.find(p => normName(p.name) === k)
    || ps.find(p => { const q = normName(p.name).split(' '); return q[q.length-1] === last && q[0][0] === first[0] })
    || (ps.filter(p => normName(p.name).split(' ').pop() === last).length === 1 ? ps.find(p => normName(p.name).split(' ').pop() === last) : null)
    || ps.find(p => normName(p.name) === last);
}
const eur = n => n == null ? '–' : n >= 1e9 ? `€${(n/1e9).toFixed(2)}bn` : n >= 1e6 ? `€${(n/1e6).toFixed(n >= 1e8 ? 0 : 1)}m` : n >= 1e3 ? `€${Math.round(n/1e3)}k` : `€${n}`;
function statusBadge(st, short){
  if (!st) return '';
  const ret = (st.text.match(/Return expected on (\d{2})\/(\d{2})\/(\d{4})/) || []);
  const back = ret.length ? new Date(+ret[3], +ret[2]-1, +ret[1]).toLocaleDateString([], {day:'numeric', month:'short'}) : '';
  const label = st.kind === 'injured' ? 'Injured' : st.kind === 'suspended' ? 'Suspended' : 'Unavailable';
  return `<span class="stat-badge ${st.kind}" title="${esc(st.text)}">${label}${!short && back ? ` · back ${esc(back)}` : ''}</span>`;
}
function trendTag(p){ return p?.trend === 'up' ? `<span class="mv up" title="Up from ${esc(p.previousText)}">${flIcon('up', 12, { label: `Up from ${p.previousText}` })}</span>` : p?.trend === 'down' ? `<span class="mv down" title="Down from ${esc(p.previousText)}">${flIcon('down', 12, { label: `Down from ${p.previousText}` })}</span>` : '' }
function unavailableHTML(squad, title, col){
  if (!squad) return `<div><div class="head"><i style="background:${col}"></i>${esc(title)}</div><div class="skel" style="height:60px"></div></div>`;
  if (squad.error) return `<div><div class="head"><i style="background:${col}"></i>${esc(title)}</div><p class="note" style="text-align:left;padding:4px 0">No squad news found.</p></div>`;
  const out = squad.players.filter(p => p.status);
  return `<div><div class="head"><i style="background:${col}"></i>${esc(title)}<small>${out.length ? out.length + ' out' : 'Full squad'}</small></div>
    <ul>${out.length ? out.map(p => `<li>${face(p.name, title, p.photo, 'mini')}<span>${esc(p.name)}<small>${esc(p.status.text)}</small></span></li>`).join('') : '<li><span style="color:var(--muted)">No injuries or suspensions reported.</span></li>'}</ul></div>`;
}
function loadMatchNews(e){
  if (S.serverOK === false || e.news) return;
  e.news = { home: null, away: null };
  for (const side of ['home', 'away']) squadFor(e[side].full || e[side].name)
    .then(d => { e.news[side] = d }).catch(() => { e.news[side] = { error: true } })
    .finally(() => { if (S.sel === e.id && ['lineups','pitch','odds'].includes(S.tab) && S.stack[S.stack.length-1]?.type === 'match') renderSheet() });
}
function matchNewsBlock(e){
  if (S.serverOK === false) return '';
  loadMatchNews(e);
  const n = e.news || {};
  // neither squad list came back: no panel at all (it used to read "Team news · unavailable" over two empty boxes)
  if (['home', 'away'].every(k => n[k] && (n[k].error || !n[k].players))) return '';
  return `<div class="sub-h" style="margin-top:${S.tab==='lineups'?0:22}px"><h5>Injuries and suspensions</h5><small>Transfermarkt</small></div>
    <div class="bench news-out">${unavailableHTML(n.home, e.home.name, e.hc)}${unavailableHTML(n.away, e.away.name, e.ac)}</div>`;
}

/* value history chart */
function valueChart(hist, col){
  const pts = hist.filter(h => h.value && h.date).map(h => ({ t: +day(h.date), v: h.value })).sort((a,b) => a.t - b.t);
  if (pts.length < 2) return '';
  const W = 600, H = 200, pl = 48, pr = 12, pt = 16, pb = 26;
  const t0 = pts[0].t, t1 = pts[pts.length-1].t, vmax = Math.max(...pts.map(p => p.v)) * 1.1;
  const x = t => pl + (t - t0) / Math.max(1, t1 - t0) * (W - pl - pr), y = v => pt + (1 - v / vmax) * (H - pt - pb);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(t1)} ${H - pb} L${x(t0)} ${H - pb}Z`;
  const step = vmax > 1e8 ? 5e7 : vmax > 4e7 ? 2e7 : vmax > 1e7 ? 5e6 : vmax > 2e6 ? 1e6 : 2.5e5;
  let grid = ''; for (let v = 0; v <= vmax; v += step) grid += `<line x1="${pl}" x2="${W-pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pl-6}" y="${y(v)+3.5}" text-anchor="end" font-size="12" fill="var(--muted)" font-family="Sofia Sans,sans-serif">${eur(v)}</text>`;
  const y0 = new Date(t0).getFullYear(), y1 = new Date(t1).getFullYear(); let years = '';
  for (let yr = y0 + 1; yr <= y1; yr++) { const tx = x(+new Date(yr, 0, 1)); years += `<text x="${tx}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--muted)" font-family="Sofia Sans,sans-serif">${yr}</text>` }
  const peak = pts.reduce((a, b) => b.v > a.v ? b : a), last = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Market value history, from ${eur(pts[0].v)} to ${eur(last.v)}, peak ${eur(peak.v)}">${grid}${years}
    <path d="${area}" fill="${col}" fill-opacity=".14"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>
    ${pts.map(p => `<circle cx="${x(p.t)}" cy="${y(p.v)}" r="2.6" fill="var(--surface)" stroke="${col}" stroke-width="1.6"><title>${new Date(p.t).toLocaleDateString([], {month:'short', year:'numeric'})}: ${eur(p.v)}</title></circle>`).join('')}
    <circle cx="${x(last.t)}" cy="${y(last.v)}" r="5" fill="${col}" stroke="var(--surface)" stroke-width="2"/>
    <text x="${Math.min(x(peak.t), W - 60)}" y="${y(peak.v) - 7}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fg)">Peak ${eur(peak.v)}</text></svg>`;
}

/* following + display settings */
S.fav = store.get('fl.fav', []);
const isFav = id => S.fav.some(f => f.id === id);
function toggleFav(t){
  S.fav = isFav(t.id) ? S.fav.filter(f => f.id !== t.id) : [...S.fav, t];
  savePrefs();
  $('announce').textContent = isFav(t.id) ? `Following ${t.name}` : `Stopped following ${t.name}`;
  render(); renderSheet();
}
const PREFS_DEFAULT = { size: 1, contrast: false, motion: false };
S.prefs = { ...PREFS_DEFAULT, ...store.get('fl.prefs', {}) };
function applyPrefs(){
  document.body.style.zoom = S.prefs.size;
  document.documentElement.dataset.contrast = S.prefs.contrast ? 'high' : '';
  document.documentElement.dataset.motion = S.prefs.motion ? 'reduce' : '';
}
function prefsPanel(){
  return `<div class="prefs" id="prefs" role="dialog" aria-label="Display settings">
    <h5>Text size</h5><div class="seg" role="radiogroup" aria-label="Text size">${[[1,'A'],[1.15,'A+'],[1.3,'A++'],[1.5,'A+++']].map(([v,l]) => `<button role="radio" aria-checked="${S.prefs.size===v}" class="${S.prefs.size===v?'on':''}" data-pref="size" data-v="${v}">${l}</button>`).join('')}</div>
    <label class="chk"><input type="checkbox" id="prefContrast" ${S.prefs.contrast?'checked':''}> High contrast</label>
    <label class="chk"><input type="checkbox" id="prefMotion" ${S.prefs.motion?'checked':''}> Reduce motion</label>
    <label class="chk"><input type="checkbox" id="prefAlerts" ${store.get('fl.alerts', true)?'checked':''}> Announce goals</label></div>`;
}

/* ---------- research: search, team pages, player pages ---------- */
const WEB = 'https://site.web.api.espn.com/apis/common/v3/sports/soccer';
const CORE = 'https://sports.core.api.espn.com/v2/sports/soccer';
// cj(url): JSON kept for 10 minutes in flData (core.js), then the kept answer is shown while a fresh one loads; one
// request for any number of callers, and failures are not kept. It used to keep every answer for the whole visit.
function cj(url){ return flData.get(url, { key: 'cj:' + url, ttl: 10 * 60000, fetcher: u => getJSON(u) }) }
// A small cache on the device itself (IndexedDB) for things that no longer change: finished games, past seasons, box
// scores. The second look at a player then needs one small request instead of dozens.
const disk = (() => {
  let dbp;
  const open = () => dbp ||= new Promise((res, rej) => { const r = indexedDB.open('floodlight', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) });
  const tx = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error) }));
  const get = k => tx('readonly', st => st.get(k)).catch(() => null);
  const set = (k, v, ttl) => tx('readwrite', st => st.put({ v, x: Date.now() + ttl * 1000 }, k)).catch(() => {});
  // remember(key, seconds, make, keep): the saved value while it is fresh, otherwise make() and save what it returns (unless keep(value) says no)
  const remember = (k, ttl, make, keep) => get(k).then(hit => hit && hit.x > Date.now() ? hit.v : make().then(v => { if (v != null && ttl > 0 && (!keep || keep(v))) set(k, v, ttl); return v }));
  // once per visit: drop what has expired, and the oldest entries past a few thousand
  setTimeout(() => tx('readwrite', st => { const now = Date.now(); let n = 0; st.openCursor(null, 'prev').onsuccess = e => { const c = e.target.result; if (!c) return; if (c.value.x < now || ++n > 6000) c.delete(); c.continue() } }).catch(() => {}), 20000);
  return { get, set, remember };
})();
const DAY_S = 86400;   // a day in seconds, for disk.remember
const val = r => r.status === 'fulfilled' ? r.value : null;
const BACK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 5l-7 7 7 7"/></svg>`;
const fmtDate = (d, o = {day:'numeric', month:'short'}) => new Date(d).toLocaleDateString([], o);
const logoOf = t => {
  const name = t?.displayName || t?.name || t?.location;
  if (t?.id && name) teamNames.set(String(t.id), name);
  const u = t?.logo || t?.logos?.[0]?.href || (t?.id ? `https://a.espncdn.com/i/teamlogos/soccer/500/${t.id}.png` : '');
  return (!u || /default-team-logo/.test(u)) && name ? imgTeam(name) : u;
};
const normName = s => (s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z ]/g,'').trim();

/* search */
let searchSeq = 0;
async function searchAll(q){
  if (S.sport === 'football') return fbSearch(q);
  if (S.sport === 'basketball') return bbSearch(q);
  q = q.trim(); const box = $('sres');
  if (q.length < 2) { hideResults(); return }
  const seq = ++searchSeq;
  const enc = encodeURIComponent(q);
  const [teams, players, tms] = await Promise.allSettled([
    cj(`https://site.api.espn.com/apis/common/v3/search?query=${enc}&type=team&sport=soccer&limit=7`),
    cj(`https://site.api.espn.com/apis/common/v3/search?query=${enc}&type=player&sport=soccer&limit=7`),
    S.serverOK === false ? Promise.reject() : cjT(`/api/tm/search?q=${enc}`, 3600e3),
  ]);
  const tm = val(tms) || { players: [], clubs: [] };
  const tmFace = (name, club) => { const hit = tm.players.find(p => teamSim(p.name, name) >= .85 && (!club || !p.club || teamSim(p.club, club) >= .3)) || tm.players.find(p => teamSim(p.name, name) >= .85); return hit?.photo || '' };
  const tmCrest = name => tm.clubs.find(c => teamSim(c.name, name) >= .6)?.crest || '';
  if (seq !== searchSeq || $('q').value.trim() !== q) return;
  const T = val(teams)?.items || [], P = val(players)?.items || [];
  const lgName = slug => LG[slug]?.name || (slug ? slug.toUpperCase().replace(/\./g,' ') : '');
  let html = '';
  if (T.length) html += `<div class="sr-h">Teams</div>` + T.map(t => `<button class="sr" role="option" data-team="${esc(t.id)}" data-lg="${esc(t.defaultLeagueSlug||t.league||'')}">
      <img src="${esc((t.logos?.[0]?.href && !/default-team-logo/.test(t.logos[0].href)) ? t.logos[0].href : (tmCrest(t.displayName) || logoOf(t)))}" alt=""><div><strong>${esc(t.displayName)}</strong><small>${esc(lgName(t.defaultLeagueSlug||t.league))}</small></div></button>`).join('');
  if (P.length) html += `<div class="sr-h">Players</div>` + P.map(p => {
      const team = p.teamRelationships?.[0]?.displayName || p.teamRelationships?.[0]?.core?.displayName || '';
      const lgLabel = LG[p.league]?.name || '';
      const club = team.replace(/\s*\(.*\)$/,'');
      athleteNames.set(String(p.id), [p.displayName, club]);
      return `<button class="sr" role="option" data-player="${esc(p.id)}">${face(p.displayName, club, tmFace(p.displayName, club), 'face')}
      <div><strong>${esc(p.displayName)}</strong><small>${esc([team.replace(/\s*\(.*\)$/,''), lgLabel].filter(Boolean).join(' · ') || 'Player')}</small></div></button>` }).join('');
  if (!html) html = `<div class="sr-none">No teams or players match “${esc(q)}”. Try a shorter name, like “Boca” or “Mbappé”.</div>`;
  const today = visibleEvents().length;
  if (today) html = `<div class="sr-none" style="padding:8px 10px">${today} of today's matches also match this search.</div>` + html;
  box.innerHTML = html; box.hidden = false; $('q').setAttribute('aria-expanded','true');
}
function hideResults(){ const b = $('sres'); if (b) { b.hidden = true; $('q').setAttribute('aria-expanded','false') } }

/* navigation */
/* which service a sheet belongs to: a player or fighter is a profile, everything else (match, team, bout) is live scores */
const viewService = t => t === 'tc' ? 'transfers' : /player$|fighter$|^hknhlp$/.test(t || '') ? 'profiles' : 'live';
function viewBlocked(v){ const svc = viewService(v?.type); if (!window.flAccess || flAccess.has(svc)) return false; flAccess.block(svc); return true }
function pushView(v){
  if (viewBlocked(v)) return;
  { const h = window.flSkel?.takeHint?.(); if (h) { if (v.hint == null && h.name) v.hint = h.name; if (!v.opener) v.opener = h.data } }   // the name to show while it loads (states.js)
  if (!S.stack.length && S.sel) S.stack = [{type:'match', id:S.sel}];
  const top = S.stack[S.stack.length-1];
  if (top && top.type === v.type && top.id === v.id) return renderSheet();
  S.stack.push(v); renderSheet(); $('sheet').classList.add('open');
  $('sheet').querySelector('.sheet-body')?.scrollTo(0,0);
}
function openTeam(id, lg){
  if (String(id).startsWith('fm')) return openFMTeam({ id: String(id).slice(2) });
  if (FM_SOURCE[lg]) return openFMTeam({ espn: id });
  if (viewBlocked({ type: 'team' })) return; pushView({type:'team', id, lg: lg && lg !== 'all' ? lg : null, tab:'overview'}); loadTeam(S.stack[S.stack.length-1]) }
function openPlayer(id, o = {}){ if (!id) return; if (viewBlocked({ type: 'player' })) return; pushView({type:'player', id, tab:'overview', fmId: o.fmId || null}); const v = S.stack[S.stack.length-1]; if (!v.data) loadPlayer(v) }
function goBack(){
  S.stack.pop();
  if (!S.stack.length) { syncStage(); $('sheet').classList.remove('open'); $('sheet').innerHTML = S.page === 'transfers' ? marketSummary(marketFiltered()) : emptySheet(); return }
  renderSheet();
}

function renderInfo(v){
  const sheet = $('sheet');
  let tabs = v.type === 'team'
    ? [['overview','Overview'],['calendar','Calendar'],['squad','Squad'],['xi','Predicted XI'],['transfers','Transfers'],['fixtures','Fixtures'],['news','News'],['table','Table']]
    : v.type === 'league' ? leagueTabs(v)
    : v.type === 'fmteam' ? [['calendar','Calendar'],['squad','Squad'],['fixtures','Fixtures'],['table','Table'],['transfers','Transfers']]
    : v.type === 'tc' ? [['top','Record signings']]
    : v.type === 'pmatch' ? []
    : playerTabs(v);
  S.curTabs = tabs;
  const backBtn = S.stack.length > 1 ? `<button class="back" data-act="back" aria-label="Back">${BACK}Back</button>` : '<span></span>';
  const heroHTML = v.type === 'pmatch' ? pmHero(v, backBtn) : v.type === 'fmteam' ? fmTeamHero(v, backBtn) : v.type === 'team' ? teamHero(v, backBtn) : v.type === 'league' ? leagueHero(v, backBtn) : v.type === 'tc' ? tcHero(backBtn) : playerHero(v, backBtn);
  if (v.type === 'player' && window.flProfile) { tabs = flProfile.tabs(tabs); S.curTabs = tabs; const x = flProfile.extra(v); if (x != null) v.pfExtra = x; else delete v.pfExtra }   // Awards and Transactions tabs (profile.js)
  const body = v.pfExtra != null ? v.pfExtra : v.type === 'pmatch' ? pmPane(v) : v.type === 'fmteam' ? (v.data?.error ? `<div class="note">Couldn't find this team on FotMob.</div>` : !v.fmTeam ? `<div class="skel" style="height:260px"></div>` : fmTeamPane(v))
    : v.type === 'league' ? leaguePane(v) : v.type === 'tc' ? tcPane(v) : !v.data ? `<div class="skel" style="height:260px"></div>` : v.data.error ? `<div class="note">Couldn't load this ${v.type}. Check your connection and try again.</div>`
    : v.type === 'team' ? teamPane(v) : playerPane(v);
  const scroll = sheet.querySelector('.sheet-body')?.scrollTop || 0;
  sheet.innerHTML = `<div class="sheet-body">${heroHTML}${tabs.length ? tabsHTML(tabs, v.tab) : ''}<div class="pane" id="pane" ${tabs.length ? 'role="tabpanel"' : ''} style="--tc:${esc(v.color || 'var(--accent)')}">${body}</div></div>`;
  stageDress(sheet, v);
  fxEnter(sheet, v.type + v.id, v.tab);
  sheet.querySelector('.sheet-body').scrollTop = scroll;
  if (S.focusTab) { sheet.querySelector('.tab.on')?.focus(); S.focusTab = false }
  if (v.type === 'team' && v.tab === 'table' && v.data && !v.data.error) loadTeamTable(v);
  if (v.type === 'team' && v.tab === 'xi' && v.data && !v.data.error && !v.lastXI) loadLastXI(v);
  if (v.type === 'player' && v.tab === 'career' && v.data?.a && !v.career && v.fm && !v.fm.loading && !fmOK(v)?.career?.senior) loadCareer(v);
}
// Dress a profile page: a ghost title behind the header, and the tab's sections gathered into cards that flow in columns.
const PCARDS = { team: ['overview', 'transfers', 'news'], fmteam: ['transfers'], player: ['overview', 'stats', 'value', 'transfers', 'news'] };
function stageDress(sheet, v){
  const hero = sheet.querySelector('.hero.solo'), h3 = hero?.querySelector('h3');
  if (hero && h3) { const t = h3.textContent.trim(); hero.dataset.ghost = v.type === 'player' ? t.split(' ').slice(-1)[0] : t; hero.classList.add('h-' + v.type) }
  const pane = sheet.querySelector('#pane'); if (!pane || !PCARDS[v.type]?.includes(v.tab)) return;
  const kids = [...pane.children]; if (kids.length < 3) return;
  const out = []; let cur = null;
  for (const k of kids) {
    if (k.matches('.srcnote, p.note, .rg')) { out.push(k); cur = null; continue }
    if (!cur || k.matches('h5, .sub-h, .bench')) { cur = document.createElement('section'); cur.className = 'pcard'; out.push(cur) }
    cur.appendChild(k);
  }
  pane.classList.add('pgrid'); pane.replaceChildren(...out);
}
function tcHero(back){
  return `<div class="hero solo" style="--tc:var(--accent)">${topBar(back)}<div class="thead"><div><h3>Transfer centre</h3>
    <p>The biggest signings of every transfer window since ${FIRST_SEASON}. Open any team's Transfers tab for everything that club bought and sold.</p></div></div></div>`;
}
function topBar(back){ return `<div class="hero-top">${back}<button class="icon-btn expand" data-act="expand" aria-label="${S.big ? 'Exit large view' : 'View larger'}" title="${S.big ? 'Exit large view' : 'View larger'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${S.big ? '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>' : '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'}</svg></button><button class="icon-btn close" id="closeBtn" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>` }
function teamColor(t){ const c = hex(t?.color); return c && lum(c) > .03 && lum(c) < .85 ? c : (hex(t?.alternateColor) || '#3D6FD9') }

/* ---------- team ---------- */
async function loadTeam(v){
  try {
    // the team-info endpoint has no CORS headers, so team details come from the schedule feed
    const [results, fixtures] = await Promise.allSettled([cj(`${BASE}/all/teams/${v.id}/schedule`), cj(`${BASE}/all/teams/${v.id}/schedule?fixture=true`)]);
    const team = val(results)?.team || val(fixtures)?.team; if (!team) throw new Error('no team');
    const lg = v.lg || homeLeague([...(val(fixtures)?.events||[]), ...(val(results)?.events||[])]);
    const [roster, news] = await Promise.allSettled([cj(`${BASE}/${lg}/teams/${v.id}/roster`), cj(`${BASE}/${lg}/news?team=${v.id}&limit=12`)]);
    const byDate = (a,b) => new Date(a.date) - new Date(b.date);
    squadFor(team.displayName).then(d => { v.tm = d }).catch(() => { v.tm = { error: true } }).finally(() => { if (S.stack[S.stack.length-1] === v) renderSheet() });
    if (!val(roster)?.athletes?.length && S.serverOK !== false)   // ESPN has no squad (e.g. the Israeli league): use FotMob's
      cjT(`/api/fm/team?name=${encodeURIComponent(team.displayName)}`, 30 * 60e3).then(d => { if (!d.error) v.fmTeam = d }).catch(() => {}).finally(() => { if (S.stack[S.stack.length-1] === v) renderSheet() });
    v.data = { team, lg, roster: val(roster), results: (val(results)?.events||[]).filter(e=>e.competitions?.[0]?.status?.type?.completed).sort(byDate).reverse(),
      fixtures: (val(fixtures)?.events||[]).filter(e=>!e.competitions?.[0]?.status?.type?.completed).sort(byDate), news: val(news)?.articles || [] };
  } catch { v.data = { error: true } }
  if (S.stack.includes(v)) renderSheet();
}
// a team's own league: the most common competition in its schedule, ignoring cups and continental tournaments
function homeLeague(evs){
  const n = {}; for (const e of evs) { const sl = e.league?.slug; if (!sl || /^(uefa|conmebol|concacaf|fifa|caf|afc|club)\.|cup|copa|pokal|coppa|\.fa$|charity|shield|super/.test(sl)) continue; n[sl] = (n[sl]||0) + 1 }
  return Object.entries(n).sort((a,b)=>b[1]-a[1])[0]?.[0] || evs[0]?.league?.slug || 'all';
}
function teamHero(v, back){
  const t = v.data?.team; v.color = teamColor(t);
  const sq = v.data?.roster?.athletes || [];
  const fm = !sq.length && v.fmTeam?.squad?.length ? v.fmTeam.squad : null;   // ESPN has no squad: FotMob, then Transfermarkt
  const tmp = !sq.length && !fm && v.tm?.players?.length ? v.tm.players : null;
  const ages = (fm ? fm.map(p=>p.age) : tmp ? tmp.map(p=>p.age) : sq.map(a=>a.age)).filter(Boolean), avg = ages.length ? (ages.reduce((a,b)=>a+b,0)/ages.length).toFixed(1) : '–';
  const nats = new Set(fm ? fm.map(p=>p.country) : tmp ? tmp.map(p=>p.nationality[0]) : sq.map(a=>a.citizenship).filter(Boolean)).size;
  const size = fm ? fm.length : tmp ? tmp.length : sq.length;
  const espnLogo = t?.logo || t?.logos?.[0]?.href;
  const tmCrest = v.tm?.club ? `https://img.a.transfermarkt.technology/wappen/head/${v.tm.club.id}.png` : '';
  const altCrest = v.fmTeam?.crest || tmCrest;
  const crest = (!espnLogo || /default-team-logo/.test(espnLogo)) && altCrest ? altCrest : logoOf(t);
  const form = (v.data?.results||[]).slice(0,5).map(e => resultFor(e, v.id)?.r).filter(Boolean);
  return `<div class="hero solo" style="--tc:${v.color}">${topBar(back)}
    <div class="thead">${t ? `<img class="crest" src="${esc(crest)}" alt="" ${tmCrest ? `onerror="this.onerror=null;this.src='${esc(tmCrest)}'"` : ''}>` : ''}<div><h3>${window.flSkel ? flSkel.title(t?.displayName) : esc(t?.displayName || '')}</h3>
      <p>${t?.standingSummary ? `<span>${esc(t.standingSummary)}</span>` : ''}${v.data?.roster?.coach?.[0] ? `<span>Manager: ${esc(v.data.roster.coach[0].firstName+' '+v.data.roster.coach[0].lastName)}</span>` : v.fmTeam?.coach ? `<span>Manager: ${esc(v.fmTeam.coach)}</span>` : ''}</p>
      ${form.length ? `<div class="form" style="margin-top:8px" aria-label="Last ${form.length} results">${form.map(x=>`<i class="${x}">${x}</i>`).join('')}</div>` : ''}
      ${t ? `<button class="favbtn" data-act="fav" aria-pressed="${isFav(v.id)}">${isFav(v.id) ? flIcon('star', 16, { fill: true }) + 'Following' : flIcon('star', 16) + 'Follow'}</button>` : ''}</div></div>
    ${t ? `<div class="tiles"><div class="tile"><b class="num">${size||'–'}</b><span>Squad size</span></div><div class="tile"><b class="num">${avg}</b><span>Average age</span></div>
      <div class="tile"><b class="num">${nats||'–'}</b><span>Nationalities</span></div>${v.tm?.players?.length ? `<div class="tile"><b class="num">${eur(v.tm.players.reduce((a,p)=>a+(p.value||0),0))}</b><span>Squad value</span></div>` : `<div class="tile"><b class="num">${v.data.results.length}</b><span>Played this season</span></div>`}</div>` : ''}
  </div>`;
}
function resultFor(e, teamId){
  const c = e.competitions?.[0]; if (!c) return null;
  const me = c.competitors.find(x=>x.team?.id===teamId || x.id===teamId), op = c.competitors.find(x=>x !== me);
  if (!me || !op) return null;
  const sc = x => typeof x.score === 'object' ? (x.score?.displayValue ?? '') : (x.score ?? '');
  const a = +sc(me), b = +sc(op);
  const r = !c.status?.type?.completed ? null : me.winner ? 'W' : op.winner ? 'L' : a > b ? 'W' : a < b ? 'L' : 'D';
  return { me, op, home: me.homeAway === 'home', score: `${sc(me)}–${sc(op)}`, r };
}
function fixtureRow(e, teamId, done){
  const x = resultFor(e, teamId); if (!x) return '';
  const lg = e.league?.abbreviation || e.league?.shortName || LG[e.league?.slug]?.name || e.season?.displayName || '';
  const d = new Date(e.date);
  return `<div class="fx${done && x.r ? ' ' + x.r : ''}"><span class="d">${fmtDate(d)}<br>${done ? '' : d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</span>
    <div class="vs"><small>${x.home?'vs':'at'}</small><img src="${esc(logoOf(x.op.team))}" alt=""><span><button class="linkbtn" data-team="${esc(x.op.team.id)}" data-lg="${esc(e.league?.slug||'')}">${esc(x.op.team.displayName)}</button></span><small>${esc(lg)}</small></div>
    <span class="r num">${done ? `${esc(x.score)} <span class="res ${x.r}">${x.r}</span>` : ''}</span></div>`;
}
const POS = [['G','Goalkeepers'],['D','Defenders'],['M','Midfielders'],['F','Forwards']];
function astat(a, n){ for (const c of a.statistics?.splits?.categories || []) for (const s of c.stats) if (s.name === n) return +s.value || 0; return 0 }
function teamPane(v){
  const d = v.data, id = v.id;
  if (v.tab === 'calendar') return calendarPane(v);
  if (v.tab === 'overview') {
    const next = d.fixtures[0];
    const sq = d.roster?.athletes || [];
    if (!sq.length && v.fmTeam?.squad?.length) {
      const fmTop = (k, l) => { const arr = v.fmTeam.squad.filter(p => p[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 5);
        return arr.length ? `<div><h5>${l}</h5>${arr.map(p => `<button class="prow" data-pname="${esc(p.name)}" style="grid-template-columns:34px minmax(0,1fr) auto">${face(p.name, v.fmTeam.name, p.photo)}<span class="nm"><span>${esc(p.name)}</span></span><span class="st2" style="font-size:15px;color:var(--fg)">${p[k]}</span></button>`).join('')}</div>` : '' };
      var fmTops = `<div class="bench" style="margin-top:22px">${fmTop('goals','Top scorers')}${fmTop('assists','Most assists')}</div>`;
    }
    const top = (n, l) => { const arr = sq.map(a=>({a, n:astat(a,n)})).filter(x=>x.n>0).sort((x,y)=>y.n-x.n).slice(0,5);
      return arr.length ? `<div><h5>${l}</h5>${arr.map(x=>`<button class="prow" data-player="${esc(x.a.id)}" style="grid-template-columns:22px minmax(0,1fr) auto"><img src="${esc(x.a.flag?.href||'')}" alt="" onerror="this.style.visibility='hidden'"><span class="nm"><span>${esc(x.a.displayName)}</span></span><span class="st2" style="font-size:15px;color:var(--fg)">${x.n}</span></button>`).join('')}</div>` : '' };
    const run = d.results.slice(0, 20).map(e => ({ e, x: resultFor(e, id) })).filter(o => o.x?.r).reverse();
    const pts = run.reduce((a, o) => a + (o.x.r === 'W' ? 3 : o.x.r === 'D' ? 1 : 0), 0), gfs = run.map(o => o.x.score.split('–').map(Number)), mx = Math.max(1, ...gfs.map(([a, b]) => Math.abs(a - b)));
    const runHTML = run.length >= 3 ? `<div class="sub-h" style="margin-top:0"><h5>Season run</h5><small>${run.length} games, oldest to newest</small></div>
      <div class="run" role="img" aria-label="Results of the last ${run.length} games">${run.map((o, i) => { const [a, b] = gfs[i], m = a - b;
        return `<i class="${o.x.r}" style="--h:${(Math.abs(m) / mx * 100).toFixed(0)}%" tabindex="0" data-tip="${esc(`${fmtDate(new Date(o.e.date))} · ${o.x.home ? 'vs' : 'at'} ${o.x.op.team.displayName} · ${o.x.score} ${o.x.r === 'W' ? 'won' : o.x.r === 'L' ? 'lost' : 'drew'}`)}"><s></s></i>` }).join('')}</div>
      <div class="run-k"><span><b class="num">${run.filter(o => o.x.r === 'W').length}</b>won</span><span><b class="num">${run.filter(o => o.x.r === 'D').length}</b>drawn</span><span><b class="num">${run.filter(o => o.x.r === 'L').length}</b>lost</span><span><b class="num">${gfs.reduce((t, g) => t + g[0], 0)}–${gfs.reduce((t, g) => t + g[1], 0)}</b>goals</span><span><b class="num">${(pts / run.length).toFixed(2)}</b>points a game</span></div>` : '';
    const nx = next && resultFor(next, id), nd = next && new Date(next.date), me = d.team || {};
    const nxSide = (t, lbl) => `<div class="nx-t"><img src="${esc(logoOf(t))}" alt=""><b>${esc(t.abbreviation || t.shortDisplayName || t.displayName || '')}</b><small>${lbl}</small></div>`;
    const nxCard = nx ? `<div class="nx">${nxSide(nx.home ? me : nx.op.team, 'Home')}<div class="nx-m"><small>${esc(nd.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }))}</small><strong class="num">${nd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
        <em>${esc(next.league?.abbreviation || LG[next.league?.slug]?.name || '')}</em></div>${nxSide(nx.home ? nx.op.team : me, 'Away')}
        <button class="nx-go linkbtn" data-team="${esc(nx.op.team.id)}" data-lg="${esc(next.league?.slug || '')}">Scout ${esc(nx.op.team.displayName)} →</button></div>` : '';
    return `${runHTML}${next ? `<div class="sub-h"><h5>Next match</h5></div>${nxCard || fixtureRow(next, id, false)}${kickoffIn(new Date(next.date)) ? `<div class="callout">${kickoffIn(new Date(next.date))}. Open <button class="linkbtn" data-act="tab" data-to="xi">Predicted XI</button> for the likely lineup.</div>` : ''}` : ''}
      <div class="sub-h"><h5>Recent results</h5><small>All competitions</small></div>${d.results.slice(0,6).map(e=>fixtureRow(e,id,true)).join('') || '<div class="note">No results yet this season.</div>'}
      ${typeof fmTops !== 'undefined' && fmTops ? fmTops : `<div class="bench" style="margin-top:22px">${top('totalGoals','Top scorers')}${top('goalAssists','Most assists')}</div>`}${teamTM(v)}`;
  }
  if (v.tab === 'squad') {
    const sq = d.roster?.athletes || [];
    if (!sq.length && v.fmTeam?.squad?.length) return fmSquad(v);
    if (!sq.length && v.tm?.players?.length) return tmSquad(v);
    if (!sq.length) return v.tm || S.serverOK === false ? `<div class="note">No squad list is available for this team.</div>` : `<div class="skel" style="height:240px"></div>`;
    return POS.map(([k, label]) => { const list = sq.filter(a => (a.position?.abbreviation||'').startsWith(k)).sort((a,b)=>(+a.jersey||99)-(+b.jersey||99));
      if (!list.length) return '';
      return `<div class="sub-h"><h5>${label}</h5><small>${list.length}</small></div><div class="sqg">` + list.map(a => { const tp = tmMatch(v.tm, a.displayName);
        return `<button class="prow ph${tp?.status?' out':''}" data-player="${esc(a.id)}" aria-label="${esc(`${a.displayName}, ${a.citizenship||''}, ${a.age||''} years${tp?.valueText ? ', valued ' + tp.valueText : ''}${tp?.status ? ', ' + tp.status.text : ''}`)}">
        <b>${esc(a.jersey||'–')}</b>${v.tm && !v.tm.error ? face(a.displayName, v.data.team.displayName, tp?.photo) : `<img class="face-s" src="${SIL}" alt="">`}
        <span class="nm"><span>${esc(a.displayName)}</span> ${statusBadge(tp?.status, true)}<small>${a.flag?.href ? `<img src="${esc(a.flag.href)}" alt="" style="width:14px;height:10px;vertical-align:-1px;margin-right:4px">` : ''}${esc([a.citizenship, a.age ? a.age+' yrs' : ''].filter(Boolean).join(' · '))} · ${astat(a,'appearances')} apps${k==='G' ? ` · ${astat(a,'saves')} sv` : ` · ${astat(a,'totalGoals')} g · ${astat(a,'goalAssists')} a`}</small></span>
        <span class="val">${tp?.valueText ? `${esc(tp.valueText)} ${trendTag(tp)}${tp.previousText ? `<small>was ${esc(tp.previousText)}</small>` : ''}` : ''}</span></button>` }).join('') + '</div>' }).join('')
      + `<p class="note" style="text-align:left;padding-top:16px">Stats are for ${esc(d.roster?.season?.displayName || 'the current season')}. Tap a player for their full profile.</p>`;
  }
  if (v.tab === 'fixtures') {
    const cur = seasonOf(new Date(), d.lg), sel = v.fxSeason ?? cur;
    const bar = `<div class="tc-bar">${seasonSelect('fxSeason', sel, d.lg)}</div>`;
    if (sel === cur) return bar + `<h5>Upcoming</h5>${d.fixtures.slice(0,12).map(e=>fixtureRow(e,id,false)).join('') || '<div class="note">No fixtures scheduled.</div>'}
      <div class="sub-h"><h5>Results</h5></div>${d.results.map(e=>fixtureRow(e,id,true)).join('')}`;
    v.fx ??= {};
    if (!v.fx[sel]) { v.fx[sel] = { loading: true };
      cj(`${BASE}/all/teams/${id}/schedule?season=${sel}`).then(r => { v.fx[sel] = { events: (r.events||[]).filter(e=>e.competitions?.[0]?.status?.type?.completed).sort((a,b)=>new Date(b.date)-new Date(a.date)) } })
        .catch(() => { v.fx[sel] = { error: true } }).finally(() => { if (S.stack[S.stack.length-1] === v) renderSheet() }) }
    const f = v.fx[sel];
    if (f.loading) return bar + `<div class="skel" style="height:260px"></div>`;
    if (f.error || !f.events.length) return bar + `<div class="note">ESPN has no results for this team in ${seasonName(sel, d.lg)}.</div>`;
    const w = f.events.map(e => resultFor(e, id)?.r); const n = k => w.filter(x => x === k).length;
    return bar + `<div class="tiles" style="margin:0 0 6px"><div class="tile"><b class="num">${f.events.length}</b><span>Played</span></div><div class="tile"><b class="num" style="color:var(--win)">${n('W')}</b><span>Won</span></div><div class="tile"><b class="num">${n('D')}</b><span>Drawn</span></div><div class="tile"><b class="num" style="color:var(--loss)">${n('L')}</b><span>Lost</span></div></div>
      <div class="sub-h"><h5>Results · ${seasonName(sel, d.lg)}</h5><small>All competitions</small></div>${f.events.map(e=>fixtureRow(e,id,true)).join('')}`;
  }
  if (v.tab === 'transfers') return clubTransfersPane(v);
  if (v.tab === 'news') return newsList(d.news);
  if (v.tab === 'table') return `<div id="ttbl"><div class="skel" style="height:300px"></div></div>`;
  if (v.tab === 'xi') return xiPane(v);
}
function tmGroup(pos){ return /goal/i.test(pos) ? 'G' : /back|defen/i.test(pos) ? 'D' : /midfield/i.test(pos) ? 'M' : 'F' }
function fmSquad(v){
  const t = v.fmTeam;
  return POS.map(([k, label]) => { const list = t.squad.filter(p => p.group === k).sort((a, b) => (+a.number || 99) - (+b.number || 99)); if (!list.length) return '';
    return `<div class="sub-h"><h5>${label}</h5><small>${list.length}</small></div>` + list.map(p => `<button class="prow ph${p.injury ? ' out' : ''}" data-pname="${esc(p.name)}"
      aria-label="${esc(`${p.name}, ${p.position || ''}, ${p.country || ''}, ${p.age || ''} years${p.injury ? ', injured' : ''}`)}">
      <b>${esc(p.number ?? '–')}</b>${face(p.name, t.name, p.photo)}
      <span class="nm"><span>${esc(p.name)}</span> ${p.injury ? statusBadge({ kind: 'injured', text: p.injury.text }, true) : ''}<small>${esc([p.position, p.country, p.age ? p.age + ' yrs' : ''].filter(Boolean).join(' · '))} · ${p.goals ?? 0} g · ${p.assists ?? 0} a</small></span>
      <span class="val">${p.value ? eur(p.value) : ''}</span></button>`).join('') }).join('')
    + `<p class="srcnote">Squad from <a href="${esc(t.url)}" target="_blank" rel="noopener">FotMob</a>; ESPN doesn't publish one for this team. Values are FotMob estimates.</p>`;
}
function tmSquad(v){
  return POS.map(([k, label]) => { const list = v.tm.players.filter(p => tmGroup(p.position) === k); if (!list.length) return '';
    return `<div class="sub-h"><h5>${label}</h5><small>${list.length}</small></div>` + list.map(p => `<div class="prow ph${p.status?' out':''}">
      <b>${esc(p.number||'–')}</b>${face(p.name, v.data.team.displayName, p.photo)}
      <span class="nm"><span>${esc(p.name)}</span> ${statusBadge(p.status, true)}<small>${esc([p.position, p.nationality.join(' / '), p.age ? p.age + ' yrs' : ''].filter(Boolean).join(' · '))}</small></span>
      <span class="val">${esc(p.valueText)} ${trendTag(p)}${p.previousText ? `<small>was ${esc(p.previousText)}</small>` : ''}</span></div>`).join('') }).join('')
    + `<p class="srcnote">Squad from <a href="${esc(v.tm.url)}" target="_blank" rel="noopener">Transfermarkt</a>; ESPN doesn't publish one for this team.</p>`;
}
function teamTM(v){
  if (S.serverOK === false) return '';
  if (!v.tm) return `<div class="sub-h"><h5>Injuries & market values</h5></div><div class="skel" style="height:120px"></div>`;
  if (v.tm.error) return `<p class="note">Transfermarkt data isn't available for this team${S.serverOK === false ? '' : ' right now'}.</p>`;
  const out = v.tm.players.filter(p => p.status), top = [...v.tm.players].sort((a,b) => (b.value||0) - (a.value||0)).slice(0, 5);
  const sq = v.data.roster?.athletes || [];
  const espnId = p => sq.find(a => tmMatch({players:[p]}, a.displayName))?.id;
  const row = (p, right) => { const id = espnId(p); return `<button class="prow ph" ${id ? `data-player="${esc(id)}"` : 'disabled'}><b>${esc(p.number||'')}</b>${face(p.name, v.data.team.displayName, p.photo)}<span class="nm"><span>${esc(p.name)}</span><small>${esc(p.position)}</small></span>${right(p)}</button>` };
  return `<div class="sub-h"><h5>Unavailable</h5><small>${out.length ? out.length + ' players' : 'Full squad available'}</small></div>
    ${out.map(p => row(p, x => `<span class="st2" style="text-align:right">${statusBadge(x.status)}<br><small style="font-size:12.5px">${esc(x.status.text.replace(/ - Return.*$/, ''))}</small></span>`)).join('') || '<p class="note" style="text-align:left;padding:6px 0">No injuries or suspensions reported.</p>'}
    <div class="sub-h"><h5>Most valuable</h5><small><a href="${esc(v.tm.url)}" target="_blank" rel="noopener" style="color:inherit">Transfermarkt ↗</a></small></div>
    ${top.map(p => row(p, x => `<span class="val">${esc(x.valueText)} ${trendTag(x)}${x.previousText ? `<small>was ${esc(x.previousText)}</small>` : ''}</span>`)).join('')}`;
}
function newsList(arts){
  if (!arts?.length) return `<div class="note">No recent ESPN stories.</div>`;
  return `<div class="news">${arts.map(a => `<a href="${esc(a.links?.web?.href||'#')}" target="_blank" rel="noopener"><div><strong>${esc(a.headline)}</strong><small>${esc([a.byline, a.published||a.lastModified ? fmtDate(a.published||a.lastModified) : ''].filter(Boolean).join(' · '))}</small></div>${a.images?.[0]?.url ? `<img src="${esc(a.images[0].url)}" alt="" loading="lazy">` : ''}</a>`).join('')}</div>`;
}
async function loadTeamTable(v){
  const season = v.tblSeason ?? seasonOf(new Date(), v.data.lg);
  if ($('ttbl') && !$('ttSeason')) $('ttbl').insertAdjacentHTML('beforebegin', `<div class="tc-bar">${seasonSelect('ttSeason', season, v.data.lg)}</div>`);
  let data, failed = false; try { data = await cj(`${BASE2}/${v.data.lg}/standings?season=${season}`) } catch { failed = true }
  const el = $('ttbl'); if (!el || S.stack[S.stack.length-1] !== v) return;
  const groups = (data?.children?.length ? data.children : data?.standings ? [data] : []).filter(g => g.standings?.entries?.length);
  if (!groups.length) { el.innerHTML = failed && window.flFeeds ? window.flFeeds.inline('League table unavailable right now.', 'data-tttblretry') : `<div class="note">No league table for this team's competition.</div>`; return }
  const has = g => g.standings.entries.some(x => x.team?.id === v.id);
  const show = groups.length > 2 ? groups.filter(has) : groups;
  const fake = { home: { id: v.id }, away: { id: null } };
  el.innerHTML = (show.length ? show : groups.slice(0,1)).map(g => tableHTML(fake, groups.length > 1 ? (g.name||'') : '', g.standings.entries)).join('');
}

/* predicted XI */
async function loadLastXI(v){
  v.lastXI = { loading: true };
  const last = v.data.results[0];
  if (!last) { v.lastXI = { none: true }; return renderSheet() }
  try {
    const s = await cj(`${BASE}/${last.league?.slug || 'all'}/summary?event=${last.id}`);
    const r = (s.rosters||[]).find(x => x.team?.id === v.id);
    const xi = (r?.roster||[]).filter(p=>p.starter);
    v.lastXI = xi.length ? { event: last, formation: r.formation, players: xi.map(p => ({ id: p.athlete?.id, jersey: p.jersey, name: p.athlete?.displayName, short: p.athlete?.lastName || p.athlete?.displayName, pos: p.position?.abbreviation, place: +p.formationPlace || 0 })) } : { none: true };
  } catch { v.lastXI = { none: true } }
  if (S.stack[S.stack.length-1] === v) renderSheet();
}
// a team's eleven on half a pitch: players carry an ESPN-style position, a shirt number and an ESPN id where known
function teamXIPitch(v, players, label){
  const club = v.data.team.displayName;
  return xiPitch([{ side: 'home', col: v.color, name: club, players: xiFromPositions(players.map(p => { const tp = tmMatch(v.tm, p.name);
    return { pos: p.pos, place: p.place, name: p.name, short: (p.short || p.name || '').split(' ').slice(-1)[0], number: p.jersey, club, photo: tp?.photo || ESPN_SHOT(p.id), warn: !!tp?.status,
      low: p.confidence === 'low', note: p.note, attrs: p.id ? `data-player="${esc(p.id)}"` : `data-pname="${esc(p.name)}"` } })) }], label);
}
function predKey(v){ return `fl.pred.${v.id}.${v.data.fixtures[0]?.id || 'none'}` }
function xiPane(v){
  const next = v.data.fixtures[0], col = v.color;
  const nx = next ? resultFor(next, v.id) : null;
  const pred = v.pred || store.get(predKey(v), null);
  let html = next ? `<h5>Next match</h5>${fixtureRow(next, v.id, false)}${teamFMBlock(v)}` : `<div class="note">No upcoming fixture found.</div>`;
  if (pred) {
    v.pred = pred;
    const sq = v.data.roster?.athletes || [];
    const find = n => { const k = normName(n); return sq.find(a => normName(a.displayName) === k) || sq.find(a => k && (normName(a.lastName) === k.split(' ').slice(-1)[0])) };
    const players = (pred.xi||[]).map(p => { const a = find(p.name); return { id: a?.id, jersey: p.number || a?.jersey, name: p.name, short: a?.lastName || p.name, pos: p.position, confidence: p.confidence, note: p.note } });
    html += `<div class="sub-h"><h5>Predicted XI · ${esc(pred.formation||'')}</h5><small>Checked ${esc(new Date(pred.at).toLocaleString([], {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}</small></div>
      ${teamXIPitch(v, players, `Predicted XI, ${pred.formation || ''}`)}
      ${pred.summary ? `<div class="callout">${esc(pred.summary)}</div>` : ''}
      <ul class="xi-list">${players.map(p=>`<li><b>${esc(p.jersey||'')}</b><span class="pos">${esc(p.pos||'')}</span><span>${p.id?`<button class="linkbtn" data-player="${esc(p.id)}">${esc(p.name)}</button>`:esc(p.name)}${p.note?`<small>${esc(p.note)}</small>`:''}</span><span class="conf ${esc(p.confidence||'medium')}">${esc(p.confidence||'medium')}</span></li>`).join('')}</ul>
      ${(pred.out||[]).length ? `<div class="sub-h"><h5>Out</h5></div><ul class="xi-list">${pred.out.map(o=>`<li style="grid-template-columns:1fr auto"><span>${esc(o.name)}<small>${esc(o.reason||'')}</small></span><span class="conf low">out</span></li>`).join('')}</ul>` : ''}
      ${(pred.doubts||[]).length ? `<div class="sub-h"><h5>Doubtful</h5></div><ul class="xi-list">${pred.doubts.map(o=>`<li style="grid-template-columns:1fr auto"><span>${esc(o.name)}<small>${esc(o.reason||'')}</small></span><span class="conf medium">doubt</span></li>`).join('')}</ul>` : ''}
      ${(pred.sources||[]).length ? `<div class="sub-h"><h5>Sources</h5><small>${pred.sources.length} reports</small></div><ul class="srcs">${pred.sources.map(s=>`<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title||s.url)}</a> <small>${esc([s.publisher || (()=>{try{return new URL(s.url).hostname.replace('www.','')}catch{return ''}})(), s.date].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>` : ''}
      <div style="margin-top:14px"><button class="btn ghost" data-act="predict">Check again</button></div>`;
  } else {
    const L = v.lastXI;
    html += `<div class="sub-h"><h5>Last starting lineup</h5><small>${L?.event ? esc(fmtDate(L.event.date)) : ''}</small></div>`;
    if (!L || L.loading) html += `<div class="skel" style="height:240px"></div>`;
    else if (L.none) html += `<div class="note">No recent lineup published for this team.</div>`;
    else { const op = resultFor(L.event, v.id);
      html += `${teamXIPitch(v, L.players, `Last starting XI, ${L.formation || ''}`)}
        <div class="legend"><span><i style="background:${col}"></i>${esc(L.formation||'')} as started ${op?(op.home?'vs ':'at ')+esc(op.op.team.displayName):''} (${esc(op?.score||'')})</span></div>`;
      const missing = L.players.map(p => ({ p, tp: tmMatch(v.tm, p.name) })).filter(x => x.tp?.status);
      if (missing.length) html += `<div class="callout">Now unavailable from that lineup: ${missing.map(x => `<strong>${esc(x.p.name)}</strong> (${esc(x.tp.status.text)})`).join(', ')}.</div>`; }
  }
  const key = store.get('fl.key', '');
  html += `<div class="ai"><h4>${pred ? 'Update from the latest news' : 'Predict from the latest news'}</h4>
    <p>Claude searches recent reports from credible outlets (club sites, BBC Sport, ESPN, The Athletic, Sky Sports and trusted beat reporters) for injuries, suspensions and press-conference hints, then predicts the starting XI and cites its sources.</p>
    ${key ? `<div class="keyrow"><button class="btn" data-act="predict" id="predBtn" ${next?'':'disabled'}>Read the team news</button><button class="btn ghost" data-act="forget-key">Remove API key</button></div>`
      : `<form class="keyrow" id="keyForm"><input id="apiKey" type="password" placeholder="Anthropic API key (sk-ant-…)" autocomplete="off" aria-label="Anthropic API key"><button class="btn" type="submit">Save key</button></form>
         <p style="margin-top:10px;font-size:12px">Uses your own Anthropic API key, typically a few cents per prediction. The key is saved only in this browser and sent only to Anthropic.</p>`}
    <div id="predStatus" role="status" aria-live="polite"></div></div>`;
  return html;
}
async function runPrediction(v){
  const next = v.data.fixtures[0]; if (!next) return;
  const key = store.get('fl.key', ''); const st = $('predStatus'), btn = $('predBtn');
  if (!window.claudePredict) { st.innerHTML = `<div class="err">The Claude client didn't load. Check your connection and reload the page.</div>`; return }
  if (btn) btn.disabled = true;
  st.innerHTML = `<p class="note" style="text-align:left;padding:10px 0 0">Searching recent team news… this usually takes 30–90 seconds.</p>`;
  const nx = resultFor(next, v.id);
  const squad = (v.data.roster?.athletes||[]).map(a => `${a.jersey||'-'} ${a.displayName} (${a.position?.abbreviation||'?'})`).join('; ');
  const L = v.lastXI?.players ? `${v.lastXI.formation}: ` + v.lastXI.players.map(p=>`${p.name} ${p.pos}`).join(', ') : 'unknown';
  const outNow = (v.tm?.players||[]).filter(p => p.status).map(p => `${p.name}: ${p.status.text}`).join('; ');
  const today = new Date().toISOString().slice(0,10);
  const prompt = `Today is ${today}. Predict ${v.data.team.displayName}'s starting XI for their next match: ${nx.home?'home':'away'} vs ${nx.op.team.displayName} (${next.league?.name || next.season?.displayName || ''}) on ${new Date(next.date).toUTCString()}.

Search the web for the most recent team news (ideally the last 7 days): injuries, suspensions, players returning, international duty, rotation, and the manager's press-conference comments. Prefer credible sources: the club's official site, BBC Sport, ESPN, The Athletic, Sky Sports, Reuters, AP, and established national outlets or reliable club beat reporters. Ignore fan blogs and aggregator rumour sites. If sources disagree, go with the most recent credible report.

Their most recent starting XI was ${L}.
Transfermarkt currently lists these players as unavailable: ${outNow || 'none'}. Check whether that is still current.
Current registered squad (number, name, position): ${squad}.
Only pick players from this squad unless a credible source reports a new signing.

Reply with a single JSON object and nothing else, in this shape:
{"formation":"4-3-3","summary":"one or two sentences on the key team news","xi":[{"name":"Full Name","number":"1","position":"GK","confidence":"high|medium|low","note":"short reason, optional"}],"out":[{"name":"","reason":""}],"doubts":[{"name":"","reason":""}],"sources":[{"title":"","url":"","publisher":"","date":"YYYY-MM-DD"}]}
"xi" must contain exactly 11 players ordered goalkeeper to attack. For "position" use one of: GK, RB, CB-R, CB, CB-L, LB, RWB, LWB, DM-R, DM, DM-L, RM, CM-R, CM, CM-L, LM, AM-R, AM, AM-L, RW, LW, ST-R, ST, ST-L (-R / -L mark the right or left player of a pair). Only list sources you actually read.`;
  try {
    const { text, sources } = await window.claudePredict({ apiKey: key, prompt });
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) ; const raw = m ? m[1] : text.slice(text.indexOf('{'), text.lastIndexOf('}')+1);
    const pred = JSON.parse(raw);
    if (!Array.isArray(pred.xi) || pred.xi.length < 9) throw new Error('The prediction came back incomplete. Try again.');
    const seen = new Set((pred.sources||[]).map(s=>s.url));
    pred.sources = [...(pred.sources||[]), ...sources.filter(s=>!seen.has(s.url)).slice(0, Math.max(0, 6 - (pred.sources||[]).length))];
    pred.at = Date.now(); v.pred = pred; store.set(predKey(v), pred);
    renderSheet();
  } catch (err) {
    if (btn) btn.disabled = false;
    st.innerHTML = `<div class="err">${esc(err.friendly || (err instanceof SyntaxError ? 'Claude answered in an unexpected format. Try again.' : err.message || 'Something went wrong.'))}</div>`;
  }
}
function act(a, el, ev){
  const v = S.stack[S.stack.length-1];
  if (a === 'pfav') return togglePlayerFav({ id: v.id, name: pName(v), team: pClub(v), photo: v.tmp?.photo || (v.fm?.id ? FMP(v.fm.id) : '') });
  if (a === 'pmprofile') { const below = S.stack[S.stack.length-2];   // came from that player's profile: just go back to it
    if (below?.type === 'player' && String(below.fm?.id) === String(v.p.id)) return goBack();
    return v.espn ? openPlayer(v.espn, { fmId: v.p.id }) : openPlayer('fm' + v.p.id) }
  if (a === 'pmopen') return openCardFromProfile(v, el.dataset.to);
  if (/^(pf|unfav|favL$|add[TP]$|logout$|lgUp$|lgDown$)/.test(a)) return profileAct(a, el);
  if (a === 'back') return goBack();
  if (a === 'closesheet') return closeSheet();
  if (a === 'retrysum') { S.summary = null; renderSheet(); return loadSummary() }
  if (a === 'dprev' || a === 'dnext') { leaveMarket(); const d = new Date(S.date); d.setDate(d.getDate() + (a === 'dnext' ? 1 : -1)); return goToDate(d) }
  if (a === 'tables') { openLeague(mdTableLeague(), true); if (S.stack[0]?.type === 'league') { S.stack[0].full = true; renderSheet(); $('sheet').classList.add('open') } return }
  if (a === 'tc') return openMarket();
  if (a === 'picks') { if (S.page === 'transfers') leaveMarket(); return openPicks() }
  if (a === 'mypick') return setMyPick(S.events.get(S.sel), el.dataset.to);
  if (a === 'research') return runResearch(S.events.get(S.sel));
  if (a === 'reload') return location.reload();
  if (a === 'expand') return setBig(!S.big);
  if (a === 'lgmode') { S.lgMode = el.dataset.to; store.set('fl.lgMode', S.lgMode); return render() }
  if (a === 'calmove') { v.calMonth = addMonths(v.calMonth, +el.dataset.to); return renderSheet() }
  if (a === 'caltoday') { const d = new Date(); v.calMonth = new Date(d.getFullYear(), d.getMonth(), 1, 12); return renderSheet() }
  if (a === 'fmfav') { const t = v.fmTeam; return toggleFav({ id: 'fm' + t.id, name: t.name, logo: t.crest, lg: 'isr.1' }) }
  if (a === 'lginfo') return openLeague(scopeLeague(), true);
  if (a === 'slip') { const sl = S.slip || (S.slip = { id: S.sel, legs: [], stake: 10 }), k = el.dataset.k, i = sl.legs.findIndex(l => l.k === k);
    if (i >= 0) sl.legs.splice(i, 1); else { const fam = k.startsWith('ml') ? 'ml' : k.startsWith('t') ? 't' : k.slice(0, 2); sl.legs = sl.legs.filter(l => !(fam === 'ml' ? l.k.startsWith('ml') : fam === 't' ? l.k.startsWith('t') : l.k.startsWith(fam))); sl.legs.push({ k, label: el.dataset.label, p: +el.dataset.p }) }
    return renderSheet() }
  if (a === 'wireset') { S.wi = null; return wiPaint() }
  if (a === 'feedf') { S.feedKey = !!el.dataset.to; return renderSheet() }
  if (a === 'pv') { S.pv = el.dataset.to; S.fxTab = null; return renderSheet() }
  if (a === 'slipclear') { if (S.slip) S.slip.legs = []; return renderSheet() }
  if (a === 'slipstake') { if (S.slip) S.slip.stake = +el.dataset.to; return renderSheet() }
  if (a === 'lgsort') { v.sort = el.dataset.to; return renderSheet() }
  if (a === 'futall') { v.showAll[el.dataset.to] = !v.showAll[el.dataset.to]; return renderSheet() }
  if (a === 'mkmode') { if (S.mk.mode === el.dataset.to) return; S.mk.mode = el.dataset.to; S.mk.sort = el.dataset.to === 'records' ? 'fee' : 'date'; return loadMarket() }
  if (a === 'mkday') { const d = day(S.mk.day); d.setDate(d.getDate() + +el.dataset.to); if (d > new Date()) return; S.mk.day = isoDay(d); return loadMarket() }
  if (a === 'mkshow') { S.mk.show += 150; return renderMarket() }
  if (a === 'mkall') return loadMorePages(S.mk.pages);
  if (a === 'dtoggle') { S.dateOpen = !S.dateOpen; store.set('fl.dateOpen', S.dateOpen); renderDates(); if (S.dateOpen) $('dates').querySelector('.date.on')?.focus({ preventScroll: true }); return }
  if (a === 'clearq') { $('q').value = ''; S.q = ''; hideResults(); return render() }
  if (a === 'tcpage') { v.page = +el.dataset.to; return loadTC(v) }
  if (a === 'mdview') { S.view = el.dataset.v === 'rows' ? 'rows' : 'cards'; store.set('fl.mdView', S.view); render(); return document.querySelector(`[data-act="mdview"][data-v="${S.view}"]`)?.focus() }
  if (a === 'sort') { S.sort = S.sort === 'time' ? 'league' : 'time'; store.set('fl.sort', S.sort); return render() }
  if (a === 'search') { window.scrollTo({top:0}); $('q').focus(); return }
  if (a === 'fav') { const t = v.data.team; return toggleFav({ id: v.id, name: t.displayName, logo: logoOf(t), lg: v.data.lg }) }
  if (a === 'tab') { v.tab = el.dataset.to; return renderSheet() }
  if (a === 'predict') return runPrediction(v);
  if (a === 'forget-key') { try { localStorage.removeItem('fl.key') } catch { /* storage blocked (private browsing): carry on without it */ } return renderSheet() }
}
document.addEventListener('submit', ev => {
  if (['loginForm','signupForm','editForm','delForm'].includes(ev.target.id)) { ev.preventDefault(); return profileSubmit(ev.target) }
  if (ev.target.id !== 'keyForm') return; ev.preventDefault();
  const k = $('apiKey').value.trim(); if (!k) return;
  store.set('fl.key', k); renderSheet();
});

/* ---------- player ---------- */
async function loadPlayer(v){
  const done = () => { if (S.stack[S.stack.length-1] === v) renderSheet() };
  if (String(v.id).startsWith('fm')) {   // a FotMob-only profile (e.g. Israeli league players ESPN doesn't cover)
    v.fmId = String(v.id).slice(2); v.fm = { loading: true };
    try { v.fm = await cjT(`/api/fm/player?id=${encodeURIComponent(v.fmId)}`, 30 * 60e3); S.serverOK = true } catch { v.fm = { error: true } }
    v.data = v.fm.error ? { error: true } : { a: null, fmOnly: true };
    if (!v.fm.error) cjT(`/api/tm/player?name=${encodeURIComponent(v.fm.name)}&club=${encodeURIComponent(v.fm.team?.name || '')}`, 30 * 60e3)
      .then(d => { v.tmp = d; noteValue(v) }).catch(() => { v.tmp = { error: true } }).finally(done);
    if (S.stack.includes(v)) renderSheet(); return;
  }
  const [bio, ov, st, log] = await Promise.allSettled([cj(`${WEB}/athletes/${v.id}`), cj(`${WEB}/athletes/${v.id}/overview`), cj(`${WEB}/athletes/${v.id}/stats`), cj(`${CORE}/athletes/${v.id}/statisticslog`)]);
  if (!val(bio)) v.data = { error: true };
  else {
    v.data = { a: val(bio).athlete, ov: val(ov), st: val(st), log: val(log) };
    const a = v.data.a, club = a.team?.displayName || '';
    cjT(`/api/tm/player?name=${encodeURIComponent(a.displayName)}&club=${encodeURIComponent(club)}`, 30 * 60e3)
      .then(d => { S.serverOK = true; v.tmp = d; noteValue(v) }).catch(() => { v.tmp = { error: true } }).finally(done);
    if (club) squadFor(club).then(d => { const m = tmMatch(d, a.displayName); v.status = m ? (m.status || null) : undefined }).catch(() => {}).finally(done);
    v.fm = { loading: true };   // FotMob adds season stats, hot zones, ratings and career; matched on name + club
    cjT(v.fmId ? `/api/fm/player?id=${encodeURIComponent(v.fmId)}` : `/api/fm/player?name=${encodeURIComponent(a.displayName)}&club=${encodeURIComponent(club)}`, 30 * 60e3)
      .then(d => { v.fm = d }).catch(() => { v.fm = { error: true } }).finally(done);
  }
  if (S.stack.includes(v)) renderSheet();
}
// remember the value each player had when last viewed, so a change shows up next visit
function noteValue(v){
  const cur = v.tmp?.current?.value; if (!cur) return;
  const k = `fl.val.${v.tmp.tmId}`, seen = store.get(k, null);
  v.seenBefore = seen && seen.value !== cur ? seen : null;
  store.set(k, { value: cur, at: Date.now() });
}
function playerHero(v, back){
  const a = v.data?.a, f = fmOK(v), t = a?.team; v.color = a ? teamColor(t) : f ? '#' + fmColor(f.team?.name || '') : (v.color || 'var(--accent)');
  const ss = a?.statsSummary?.statistics || [], name = pName(v), club = pClub(v);
  const jersey = a?.displayJersey || f?.info?.shirt?.value, pos = f?.primaryPosition || a?.position?.displayName;
  const teamBtn = t ? `<span class="tclub"><img src="${esc(logoOf(t))}" alt=""><button class="linkbtn" data-team="${esc(t.id)}">${esc(t.displayName)}</button></span>`
    : f?.team?.id ? `<span class="tclub"><img src="${esc(f.team.crest)}" alt=""><button class="linkbtn" data-team="fm${esc(f.team.id)}">${esc(f.team.name)}</button></span>` : '';
  const injured = f?.injury && !v.status;
  const status = v.status ? statusBadge(v.status) : injured ? `<span class="stat-badge injured">Injured</span>` : a && v.status === null ? `<span class="stat-badge ok">Available</span>` : '';
  const fmSt = f?.mainLeague?.stats || [], fg = k => fmSt.find(x => x.key === k)?.value;
  const stats = fmSt.length ? [['Matches', fg('matches_uppercase')], ['Goals', fg('goals')], ['Assists', fg('assists')], ['Rating', fg('rating') ? (+fg('rating')).toFixed(2) : null]].filter(x => x[1] != null).map(([label, value]) => ({ label, value }))
    : ss.slice(0, 4).map(x => ({ label: x.displayName.replace('Starts-Substitute Appearances', 'Starts (sub)'), value: x.displayValue }));
  const caption = fmSt.length ? `${esc(f.mainLeague.name || '')} ${esc(f.mainLeague.season || '')}` : ss.length ? esc(a.statsSummary.displayName || '') : '';
  const card = name ? `<fl-tilt class="tcard" style="--tc:${v.color}"><span class="tcard-top"><b class="num">${esc(jersey || '')}</b><i>${esc(a?.position?.abbreviation || (pos || '').split(' ').map(w => w[0]).join('').slice(0, 3).toUpperCase())}</i></span>${face(name, club, v.tmp?.photo || (f ? FMP(f.id) : ''), 'face')}<span class="tcard-n">${esc(name.split(' ').slice(-1)[0])}</span><span class="tcard-f">${t ? `<img src="${esc(logoOf(t))}" alt="">` : f?.team?.crest ? `<img src="${esc(f.team.crest)}" alt="">` : ''}${a?.flag?.href ? `<img src="${esc(a.flag.href)}" alt="">` : ''}</span><i class="tcard-shine"></i></fl-tilt>` : `<img class="face" src="${SIL}" alt="">`;
  return flProfile.hero({ back, sport: 'soccer', id: v.id, name: name || '', color: v.color, cls: 'pfh-soccer', face: card, tabs: true, noFollow: true, sportName: 'Soccer', league: f?.mainLeague?.name || '',
    team: teamBtn, number: jersey, position: pos, status,
    extra: name ? `<div class="tact"><button class="favbtn" data-act="pfav" aria-pressed="${isFavPlayer(v.id)}">${isFavPlayer(v.id) ? flIcon('star', 16, { fill: true }) + 'Following' : flIcon('star', 16) + 'Follow'}</button></div>${playerFacts(v)}` : '', stats, caption });
}
// the quick facts under a player's name, like the bio line on ESPN player pages
function playerFacts(v){
  const a = v.data?.a, f = fmOK(v), I = f?.info || {}, m = v.tmp && !v.tmp.error ? v.tmp : null;
  const age = a?.age || (I.age_sentencecase?.value ? parseInt(I.age_sentencecase.value) : null);
  const ht = a?.displayHeight || I.height_sentencecase?.text;
  const nat = a?.citizenship || I.country_sentencecase?.value;
  const foot = m?.foot || I.preferred_foot?.value;
  const val = m?.current?.value || I.transfer_value?.value, d = m?.current && m.previous?.value ? m.current.value - m.previous.value : 0;
  const contract = m?.contractUntil || f?.contractEnd;
  const facts = [['Age', age], ['Height', ht], ['Country', nat], ['Foot', foot ? foot[0].toUpperCase() + foot.slice(1) : ''],
    ['Value', val ? `${eur(val)}${d ? ` <span class="mv ${d > 0 ? 'up' : 'down'}" title="${esc(`${d > 0 ? 'Up' : 'Down'} ${eur(Math.abs(d))} since the previous valuation`)}">${d > 0 ? flIcon('up', 12, { label: 'Up' }) : flIcon('down', 12, { label: 'Down' })}</span>` : ''}` : '', true],
    ['Contract', contract ? day(String(contract).slice(0, 10)).getFullYear() : '']].filter(x => x[1]);
  if (!facts.length) return '';
  return `<dl class="hfacts">${facts.map(([k, x, raw]) => `<div><dt>${k}</dt><dd class="num">${raw ? x : esc(x)}</dd></div>`).join('')}</dl>${v.seenBefore ? `<p class="hcap">Value changed since your last visit (was ${eur(v.seenBefore.value)})</p>` : ''}`;
}
// date-only strings (YYYY-MM-DD) as local dates, so they don't shift a day
const day = d => new Date(/^\d{4}-\d{2}-\d{2}$/.test(d||'') ? d + 'T12:00:00' : d);
function valueTiles(v){
  const m = v.tmp; if (!m || m.error || !m.current) return '';
  const cur = m.current.value, pr = m.previous?.value, d = pr ? cur - pr : 0;
  const when = m.current.determined ? day(m.current.determined).toLocaleDateString([], {day:'numeric', month:'short', year:'numeric'}) : '';
  return `<div class="tiles" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0">
    <div class="tile"><b class="num">${eur(cur)}</b><span>Market value</span>${d ? `<div class="mv ${d>0?'up':'down'}" style="margin-top:6px;white-space:normal" title="Change since the previous valuation">${d>0?flIcon('up', 12, { label: 'Up' }):flIcon('down', 12, { label: 'Down' })} ${eur(Math.abs(d))}<span style="font-weight:500;color:var(--muted)"> vs last</span></div>` : ''}</div>
    <div class="tile"><b class="num">${eur(m.highest?.value)}</b><span>Highest value</span>${m.highest?.determined ? `<div style="margin-top:6px;font-size:12px;color:var(--muted)">${esc(day(m.highest.determined).toLocaleDateString([], {month:'short', year:'numeric'}))}</div>` : ''}</div>
    <div class="tile"><b class="num">${m.contractUntil ? esc(day(m.contractUntil).getFullYear()) : '–'}</b><span>Contract ends</span></div></div>
    <p class="srcnote" style="margin:8px 0 14px">Valued ${when ? esc(when) + ' ' : ''}by <a href="${esc(m.url)}" target="_blank" rel="noopener" style="color:inherit">${esc(m.source || 'Transfermarkt')} ↗</a>${v.seenBefore ? ` · <strong style="color:var(--fg)">Changed since your last visit (was ${eur(v.seenBefore.value)})</strong>` : ''}</p>`;
}
function playerTabs(v){
  const t = [['overview','Overview'],['stats','Stats'],['zones','Hot zones'],['matches','Matches'],['career','Career'],['value','Value'],['transfers','Transfers']];
  if (v.data?.a) { t.push(['news','News']); t.splice(2, 0, ['compare','Compare']) }
  return t;
}
/* compare two players: this season's numbers side by side */
function cmpNumbers(d){
  const out = new Map(), put = (k, v) => { const n = parseFloat(String(v).replace(/,/g, '')); if (k && !isNaN(n) && !out.has(k)) out.set(k, { n, t: String(v) }) };
  for (const x of d?.a?.statsSummary?.statistics || []) put(x.displayName.replace('Starts-Substitute Appearances', 'Starts'), x.displayValue);
  const st = d?.ov?.statistics, row = st?.splits?.[0]; if (row) st.labels.forEach((l, i) => put(st.displayNames?.[i] || l, row.stats[i]));
  return out;
}
function comparePane(v){
  const A = v.data?.a; if (!A) return '';
  const pick = `<div class="cmp-pick"><label class="cmp-in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.300-4.300"/></svg><input type="search" data-cmpq placeholder="Search a player to compare with ${esc(A.displayName)}" autocomplete="off" aria-label="Search a player to compare"></label><div id="cmpRes" class="cmp-res"></div></div>`;
  const c = v.cmp;
  if (!c) return pick + `<div class="note">Pick any player to see the two side by side: this season's games, goals, assists and shots.</div>`;
  if (c.loading) return pick + `<div class="skel" style="height:260px"></div>`;
  if (c.error || !c.data?.a) return pick + `<div class="note">Couldn't load that player. Try another.</div>`;
  const B = c.data.a, na = cmpNumbers(v.data), nb = cmpNumbers(c.data), keys = [...na.keys()].filter(k => nb.has(k));
  const head = (p, col) => `<div class="cmp-p" style="--tc:${col}">${face(p.displayName, p.team?.displayName || '', '', 'face')}<b>${esc(p.displayName)}</b><small>${esc([p.position?.displayName, p.team?.displayName].filter(Boolean).join(' · '))}</small></div>`;
  const bio = [['Age', A.age, B.age], ['Height', A.displayHeight, B.displayHeight], ['Country', A.citizenship, B.citizenship]].filter(r => r[1] || r[2]);
  return pick + `<div class="cmp" style="--hc:${teamColor(A.team)};--ac:${teamColor(B.team)}"><div class="cmp-h">${head(A, teamColor(A.team))}<i>vs</i>${head(B, teamColor(B.team))}</div>
    ${keys.length ? keys.map((k, i) => { const a = na.get(k), b = nb.get(k), mx = Math.max(a.n, b.n, 1e-9);
      return `<div class="cmp-r" style="--i:${i}"><b class="num${a.n > b.n ? ' up' : ''}">${esc(a.t)}</b><div class="cmp-bars"><span class="l"><i style="width:${(a.n / mx * 100).toFixed(0)}%"></i></span><small>${esc(k)}</small><span class="r"><i style="width:${(b.n / mx * 100).toFixed(0)}%"></i></span></div><b class="num${b.n > a.n ? ' up' : ''}">${esc(b.t)}</b></div>` }).join('') : `<div class="note">No shared season numbers for these two yet.</div>`}
    ${bio.map(([k, a, b]) => `<div class="cmp-r bio"><b>${esc(a ?? '–')}</b><div class="cmp-bars"><small>${k}</small></div><b>${esc(b ?? '–')}</b></div>`).join('')}
    <div class="cmp-foot"><button class="btn ghost" data-player="${esc(B.id)}">Open ${esc(B.displayName)}</button><button class="btn ghost" data-act="cmpclear">Clear</button></div></div>`;
}
async function cmpLoad(v, id){
  v.cmp = { id, loading: true }; renderSheet();
  const [bio, ov] = await Promise.allSettled([cj(`${WEB}/athletes/${id}`), cj(`${WEB}/athletes/${id}/overview`)]);
  v.cmp = val(bio)?.athlete ? { id, data: { a: val(bio).athlete, ov: val(ov) } } : { id, error: true };
  if (S.stack.includes(v)) renderSheet();
}
let cmpT, cmpSeq = 0;
document.addEventListener('input', ev => { const t = ev.target.closest?.('[data-cmpq]'); if (!t) return; clearTimeout(cmpT);
  cmpT = setTimeout(async () => { const q = t.value.trim(), box = $('cmpRes'), seq = ++cmpSeq; if (!box) return; if (q.length < 3) { box.innerHTML = ''; return }
    let items = []; try { items = (await cj(`https://site.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(q)}&type=player&sport=soccer&limit=7`)).items || [] } catch (e) { window.flLog?.('index', e) }
    if (seq !== cmpSeq || !$('cmpRes')) return;
    $('cmpRes').innerHTML = items.map(x => `<button class="cmp-hit" data-cmp="${esc(x.id)}">${face(x.displayName, x.teamRelationships?.[0]?.displayName || '', x.headshot?.href || '', 'face-s')}<span><b>${esc(x.displayName)}</b><small>${esc(x.teamRelationships?.[0]?.displayName || x.league || '')}</small></span></button>`).join('') || '<div class="sr-none">No players found.</div>' }, 250) });
document.addEventListener('click', ev => { const t = ev.target.closest?.('[data-cmp],[data-act="cmpclear"]'); if (!t) return; const v = S.stack[S.stack.length - 1]; if (v?.type !== 'player') return;
  ev.stopPropagation(); if (t.dataset.cmp) cmpLoad(v, t.dataset.cmp); else { v.cmp = null; renderSheet() } }, true);

// ESPN's season-by-competition table: still shown under the FotMob stats, and on its own when FotMob has nothing
function espnSeasonTable(v){
  const s = v.data?.ov?.statistics;
  if (!s?.splits?.length) return '';
  return `<div class="sub-h"><h5>This season by competition</h5><small>ESPN</small></div><div class="tbl-wrap"><table class="ctable"><thead><tr><th style="text-align:left">Competition</th>${s.labels.map((l,i)=>`<th title="${esc(s.displayNames?.[i]||'')}">${esc(l)}</th>`).join('')}</tr></thead>
    <tbody>${s.splits.map(r=>`<tr><td class="t">${esc(r.displayName.replace(/^\d{4}(-\d{2})?\s/,''))}</td>${r.stats.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p style="font-size:13px;color:var(--muted)">${s.labels.map((l,i)=>`${esc(l)} = ${esc(s.displayNames?.[i]||'')}`).join(' · ')}</p>`;
}
function espnMatches(v){
  const g = v.data?.ov?.gameLog; const evs = g?.statistics?.[0]?.events || [];
  if (!evs.length) return `<div class="note">No recent match log.</div>`;
  const labels = g.statistics[0].labels;
  return `<h5>${esc(g.displayName||'Recent matches')}</h5><div class="tbl-wrap"><table class="ctable"><thead><tr><th style="text-align:left">Date</th><th style="text-align:left">Opponent</th><th>Result</th>${labels.map(l=>`<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
    ${evs.map(x => { const e = g.events?.[x.eventId] || {}; return `<tr><td class="t" style="display:table-cell">${e.gameDate?esc(fmtDate(e.gameDate)):''}</td><td class="t">${e.atVs?esc(e.atVs)+' ':''}<img src="${esc(logoOf(e.opponent))}" alt="">${e.opponent?`<button class="linkbtn" data-team="${esc(e.opponent.id)}">${esc(e.opponent.displayName)}</button>`:''}</td><td><span class="res ${esc(e.gameResult||'')}">${esc(e.gameResult||'')}</span> ${esc(e.score||'')}</td>${x.stats.map(s=>`<td>${esc(s)}</td>`).join('')}</tr>` }).join('')}</tbody></table></div>`;
}
function playerPane(v){
  const a = v.data.a, f = fmOK(v), I = f?.info || {};
  if (v.tab === 'compare') return comparePane(v);
  if (v.tab === 'overview' || v.tab === 'profile') {
    const name = pName(v), tm = `https://www.transfermarkt.com/schnellsuche/ergebnis/schnellsuche?query=${encodeURIComponent(name)}`;
    const born = f?.birthDate ? new Date(f.birthDate).toLocaleDateString([], {day:'numeric', month:'long', year:'numeric'}) : '';
    const contract = v.tmp?.contractUntil || f?.contractEnd;
    const foot = v.tmp?.foot || I.preferred_foot?.value;
    const value = v.tmp?.current ? `${eur(v.tmp.current.value)} <a href="${esc(v.tmp.url)}" target="_blank" rel="noopener" style="font-weight:500;font-size:12px">history ↗</a>`
      : I.transfer_value?.value ? `${eur(I.transfer_value.value)} <span style="color:var(--muted);font-weight:500;font-size:12px">FotMob</span>` : `<a href="${esc(tm)}" target="_blank" rel="noopener">See on Transfermarkt ↗</a>`;
    const club = a?.team ? `<button class="linkbtn" data-team="${esc(a.team.id)}">${esc(a.team.displayName)}</button>` : f?.team?.id ? `<button class="linkbtn" data-team="fm${esc(f.team.id)}">${esc(f.team.name)}</button>${f.team.onLoan ? ' <span style="color:var(--muted);font-weight:500">on loan</span>' : ''}` : '–';
    const rows = [['Born', esc([a?.displayDOB ? dob(a.displayDOB) : born, a?.citizenship || I.country_sentencecase?.value].filter(Boolean).join(' · ')) || '–'],
      ['Shirt number', esc(a?.displayJersey || I.shirt?.value || '–')], ['Position', esc(f?.primaryPosition || a?.position?.displayName || '–')],
      ['Height', esc(a?.displayHeight || I.height_sentencecase?.text || '–')], ['Weight', esc(a?.displayWeight || '–')],
      ['Preferred foot', esc(foot ? foot[0].toUpperCase() + foot.slice(1) : '–')],
      ['Club', club], ['Contract until', esc(contract ? day(String(contract).slice(0, 10)).toLocaleDateString([], {day:'numeric', month:'short', year:'numeric'}) : '–')],
      ['Market value', value]];
    return `<div class="bio">${rows.map(([k,x])=>`<div><span>${k}</span><strong>${x}</strong></div>`).join('')}</div>` + fmOverview(v) + espnSeasonTable(v);
  }
  if (v.tab === 'stats') return pStatsPane(v);
  if (v.tab === 'zones') return pZonesPane(v);
  if (v.tab === 'career') { if (v.fm?.loading) return `<div class="skel" style="height:240px"></div>`; return f?.career?.senior ? fmCareerPane(v) : a ? careerPane(v) : `<div class="note">No career history available.</div>` }
  if (v.tab === 'transfers') return playerTransfersPane(v);
  if (v.tab === 'value') {
    const m = v.tmp, fv = fmValueBlock(v);
    const tmHist = m && !m.error && m.history?.length ? `${fv ? '<div class="sub-h"><h5>Transfermarkt valuations</h5></div>' : '<h5>Market value over time</h5>'}${valueChart(m.history || [], v.color)}
      <div class="tbl-wrap" style="margin-top:14px"><table class="ctable"><thead><tr><th style="text-align:left">Date</th><th>Age</th><th>Value</th><th>Change</th></tr></thead><tbody>
      ${[...m.history].reverse().map((h, i, rows) => { const before = rows[i+1]?.value, d = before ? h.value - before : 0; return `<tr><td style="text-align:left">${esc(day(h.date).toLocaleDateString([], {day:'numeric', month:'short', year:'numeric'}))}</td><td>${esc(h.age ?? '')}</td><td><strong>${eur(h.value)}</strong></td><td>${d ? `<span class="mv ${d>0?'up':'down'}">${d>0?flIcon('up', 12, { label: 'Up' }):flIcon('down', 12, { label: 'Down' })} ${eur(Math.abs(d))}</span>` : ''}</td></tr>` }).join('')}</tbody></table></div>
      ${m.formerClubs ? `<p class="srcnote">Youth clubs: ${esc(m.formerClubs)}</p>` : ''}` : '';
    if (fv) return valueTiles(v) + fv + tmHist;
    if (!m || v.fm?.loading) return `<div class="skel" style="height:220px"></div>`;
    if (m.error) return S.serverOK === false ? serverNote('values') : `<div class="note">Transfermarkt has no value history for this player.</div>`;
    if (m.source === 'FotMob' && !m.history?.length) return `<div class="note">Transfermarkt isn't answering right now, so there's no value history. Current value from FotMob: <strong>${eur(m.current?.value)}</strong>.</div>`;
    return tmHist ? valueTiles(v) + tmHist : `<div class="note">No value history for this player.</div>`;
  }
  if (v.tab === 'matches') return pMatchesPane(v);
  if (v.tab === 'news') return newsList(v.data.ov?.news);
}
// ESPN's displayDOB is day/month/year
function dob(s){ const m = (s||'').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? new Date(+m[3], +m[2]-1, +m[1]).toLocaleDateString([], {day:'numeric', month:'long', year:'numeric'}) : (s||'') }
const INTL = /^(fifa\.(world|worldq|friendly|olympics|confederations)|uefa\.(euro|nations|euroq)|conmebol\.america|concacaf\.(gold|nations)|caf\.nations|afc\.asian|.*_u\d+|.*\.u\d+|.*worldq)/;
const CAL_YEAR = /^(usa|bra|arg|chi|col|uru|par|per|ecu|bol|jpn|kor|chn|nor|swe|fin|irl|fifa|conmebol|concacaf|caf|afc)\b/;
function seasonLabel(slug, y){ y = +y; return CAL_YEAR.test(slug) || INTL.test(slug) ? String(y) : `${y}/${String(y+1).slice(2)}` }
function compName(slug, st){
  const opt = st?.filters?.find(f=>f.name==='league')?.options?.find(o=>o.value===slug);
  return opt?.displayValue || LG[slug]?.name || slug.replace(/\./g,' ').replace(/_/g,' ').replace(/\b[a-z]/g,m=>m.toUpperCase());
}
async function loadCareer(v){
  v.career = { loading: true };
  const log = v.data.log; const teamNames = Object.fromEntries((v.data.st?.filters?.find(f=>f.name==='team')?.options||[]).map(o=>[o.value,o.displayValue]));
  const rows = [];
  for (const e of log?.entries || []) for (const s of e.statistics || []) {
    if (s.type !== 'team') continue;
    const m = (e.season?.$ref||'').match(/leagues\/([^/]+)\/seasons\/(\d+)/), t = (s.team?.$ref||'').match(/teams\/(\d+)/);
    if (!m || !t || /friendly/.test(m[1])) continue;
    rows.push({ slug: m[1], year: +m[2], teamId: t[1], team: teamNames[t[1]] || '', url: (s.statistics?.$ref||'').replace('http://','https://') });
  }
  const q = [...rows]; const work = async () => { while (q.length) { const r = q.shift(); try { const d = await cj(r.url); const all = {}; for (const c of d.splits?.categories||[]) for (const x of c.stats) all[x.name] = x.value; r.s = all } catch { r.s = null } } };
  await Promise.all(Array.from({length: 8}, work));
  rows.forEach(r => { if (!r.team) r.team = `Team ${r.teamId}` });
  v.career = { rows: rows.filter(r => r.s && ((r.s.appearances||0) > 0 || (r.s.starts||0) > 0)) };
  if (S.stack[S.stack.length-1] === v) renderSheet();
}
function careerPane(v){
  const C = v.career;
  if (!C || C.loading) return `<p class="note" style="text-align:left">Loading every season of their career…</p><div class="skel" style="height:240px"></div>`;
  if (!C.rows.length) return `<div class="note">No career history available.</div>`;
  const isGK = /goal/i.test(v.data.a.position?.name||'');
  const club = C.rows.filter(r => !INTL.test(r.slug)), intl = C.rows.filter(r => INTL.test(r.slug));
  // clubs in order of first season
  const spans = new Map();
  for (const r of [...club].sort((a,b)=>a.year-b.year)) { const s = spans.get(r.teamId) || { id: r.teamId, name: r.team, from: r.year, to: r.year, apps: 0, g: 0 }; s.to = Math.max(s.to, r.year); s.apps += r.s.appearances||0; s.g += r.s.totalGoals||0; spans.set(r.teamId, s) }
  const sum = (arr, k) => arr.reduce((t,r)=>t+(r.s[k]||0),0);
  const curId = v.data.a.team?.id;
  let html = `<div class="tiles" style="margin:0 0 18px"><div class="tile"><b class="num">${sum(club,'appearances')}</b><span>Club apps</span></div><div class="tile"><b class="num">${isGK?sum(club,'cleanSheet'):sum(club,'totalGoals')}</b><span>${isGK?'Clean sheets':'Club goals'}</span></div>
    <div class="tile"><b class="num">${isGK?sum(club,'saves'):sum(club,'goalAssists')}</b><span>${isGK?'Saves':'Club assists'}</span></div><div class="tile"><b class="num">${sum(intl,'appearances')}</b><span>Intl caps*</span></div></div>
    <h5>Clubs</h5><div class="clubs">${[...spans.values()].map(s=>`<button class="club${s.id===curId?' now':''}" data-team="${esc(s.id)}"><img src="https://a.espncdn.com/i/teamlogos/soccer/500/${esc(s.id)}.png" alt="" onerror="this.style.visibility='hidden'">${esc(s.name)} <small>${s.from}–${String(s.to+1).slice(2)} · ${s.apps} apps</small></button>`).join('')}</div>`;
  const table = (arr, title) => {
    if (!arr.length) return '';
    const sorted = [...arr].sort((a,b)=>b.year-a.year || a.team.localeCompare(b.team));
    let prev = null;
    return `<div class="sub-h"><h5>${title}</h5></div><div class="tbl-wrap"><table class="ctable"><thead><tr><th style="text-align:left">Season</th><th style="text-align:left">Team</th><th style="text-align:left">Competition</th><th>Apps</th><th>${isGK?'CS':'G'}</th><th>${isGK?'GA':'A'}</th><th>YC</th></tr></thead><tbody>
      ${sorted.map(r => { const first = r.year !== prev; prev = r.year; return `<tr class="${first?'season':''}"><td class="num" style="text-align:left">${first?esc(seasonLabel(r.slug, r.year)):''}</td><td class="t"><img src="https://a.espncdn.com/i/teamlogos/soccer/500/${esc(r.teamId)}.png" alt="" onerror="this.style.visibility='hidden'">${esc(r.team)}</td><td style="text-align:left;color:var(--muted)">${esc(compName(r.slug, v.data.st))}</td><td>${r.s.appearances||0}</td><td>${isGK?(r.s.cleanSheet||0):(r.s.totalGoals||0)}</td><td>${isGK?(r.s.goalsConceded||0):(r.s.goalAssists||0)}</td><td>${r.s.yellowCards||0}</td></tr>` }).join('')}</tbody></table></div>`;
  };
  return html + table(club, 'Club career') + table(intl, 'International') + `<p style="font-size:13px;color:var(--muted);margin-top:12px">Competitive matches tracked by ESPN; friendlies are left out. *International totals count competitive caps only. Older seasons can be incomplete for smaller leagues.</p>`;
}


/* ---------- FotMob player stats: match card, season stats, hot zones ---------- */
const FMP = id => `${FM_IMGS}/playerimages/${id}.png`;
const POS_NAME = { 0: 'Goalkeeper', 1: 'Defender', 2: 'Midfielder', 3: 'Forward' };
const rtCls = r => { r = +r; return !r ? '' : r >= 8 ? 'r-top' : r >= 7 ? 'r-good' : r >= 6 ? 'r-ok' : 'r-low' };
const rtChip = (r, big) => +r ? `<span class="rt ${rtCls(r)}${big ? ' big' : ''}" aria-label="Rating ${(+r).toFixed(1)}">${(+r).toFixed(1)}</span>` : '';
const fmOK = v => v.fm && !v.fm.loading && !v.fm.error ? v.fm : null;
const pName = v => v.data?.a?.displayName || v.fm?.name || '';
const pClub = v => v.data?.a?.team?.displayName || v.fm?.team?.name || '';
// person names: same surname and initial counts as a match ("B. Saka" = "Bukayo Saka")
function pSim(a, b){
  a = normName(a); b = normName(b); if (!a || !b) return 0; if (a === b) return 1;
  const A = a.split(/\s+/), B = b.split(/\s+/);
  if (A[A.length-1] === B[B.length-1]) return A[0][0] === B[0][0] ? .9 : .7;
  if (a.includes(b) || b.includes(a)) return .75;
  const sa = new Set(A); return B.filter(x => sa.has(x)).length / new Set([...A, ...B]).size;
}
function matchStatsFor(e){
  const url = e.src === 'fm' ? `/api/fm/matchstats?id=${e.fmId}`
    : `/api/fm/matchstats?date=${ymd(e.date)}&home=${encodeURIComponent(e.home.full || e.home.name)}&away=${encodeURIComponent(e.away.full || e.away.name)}`;
  return cjT(url, e.state === 'in' ? 60e3 : 30 * 60e3).then(d => { S.serverOK = true; return d });
}
// fetched while the lineups are on screen, so a tap opens the card at once and the lists can show ratings
function prefetchStats(e){
  if (S.serverOK === false || e.state === 'pre' || e.pstats || e.pstatsBusy) return;
  e.pstatsBusy = true;
  matchStatsFor(e).then(d => { e.pstats = d; if (S.sel === e.id && S.stack[S.stack.length-1]?.type === 'match' && ['pitch','lineups'].includes(S.tab)) renderSheet() })
    .catch(() => {}).finally(() => { e.pstatsBusy = false });
}
function findMatchPlayer(d, ref){
  const ps = d?.players || [];
  if (ref.fmId) return ps.find(p => String(p.id) === String(ref.fmId)) || null;
  let best = null, sc = 0;
  for (const p of ps) {
    let s = pSim(p.name, ref.name);
    if (ref.number && String(p.number) === String(ref.number) && (!ref.side || p.side === ref.side)) s += .5;
    if (s > sc) { best = p; sc = s }
  }
  return sc >= .7 ? best : null;
}
const lineupRating = (e, ref) => { const p = e.pstats && findMatchPlayer(e.pstats, ref); return p?.rating ? ' ' + rtChip(p.rating) : '' };
// who was tapped: an ESPN roster entry (id, name, shirt, side) or a FotMob lineup entry (id, name)
function matchRef(t){
  if (t.dataset.player) {
    for (const r of S.summary?.rosters || []) { const p = r.roster?.find(x => String(x.athlete?.id) === t.dataset.player); if (p) return { espn: t.dataset.player, name: p.athlete.displayName, number: p.jersey, side: r.homeAway } }
    return { espn: t.dataset.player, name: '' };
  }
  return { name: t.dataset.pname, fmId: t.dataset.fmp || null };
}
async function openMatchPlayer(e, ref){
  const fallback = () => ref.espn ? openPlayer(ref.espn) : ref.fmId && e.src === 'fm' ? openPlayer('fm' + ref.fmId) : openPlayerByName(ref.name);
  if (e.state === 'pre' || S.serverOK === false) return fallback();
  $('announce').textContent = `Loading ${ref.name || 'player'} match stats`;
  let d = null;
  try { d = await Promise.race([matchStatsFor(e), new Promise((_, no) => setTimeout(no, 8000))]) } catch (e) { window.flLog?.('index', e) }
  const p = d && findMatchPlayer(d, ref);
  if (!p || !(p.minutes > 0)) return fallback();   // unused sub, or no FotMob stats for this match
  openPlayerCard(d, p, { espn: ref.espn, color: p.side === 'away' ? e.ac : e.hc });
}
function openPlayerCard(d, p, o = {}){
  if (viewBlocked({ type: 'pmatch' })) return; pushView({ type: 'pmatch', id: `${d.id}:${p.id}`, d, p, espn: o.espn || null, color: o.color || '#' + fmColor(p.team || ''), tab: 'card' });
  $('announce').textContent = `${p.name}, match stats`;
}
async function openCardFromProfile(v, mid){
  try {
    const d = await cjT(`/api/fm/matchstats?id=${encodeURIComponent(mid)}`, 30 * 60e3);
    const p = d.players.find(x => String(x.id) === String(v.fm.id));
    if (p && p.minutes > 0) return openPlayerCard(d, p, { espn: v.data?.a ? v.id : null, color: v.color });
  } catch (e) { window.flLog?.('index', e) }
  toast('FotMob has no detailed stats for this match.');
}

/* the player match card */
function pmHero(v, back){
  // the shared profile header (profile.js): who, and the match with its score; the rating and minutes are the pane's first tiles
  const { d, p } = v, [h, a] = d.teams || [];
  return flProfile.hero({ back, sport: '', heatSport: 'none', id: p.id, name: p.name, color: v.color, cls: 'pfh-pm',
    face: face(p.name, p.team, FMP(p.id), 'face'), team: p.team ? `<span class="pfh-team">${esc(p.team)}</span>` : '', number: p.number, position: POS_NAME[p.position] || '',
    extra: `${h && a ? `<p class="pfh-sub pm-score">This match: ${esc(h.name)} <b class="num">${esc(h.score ?? '')}–${esc(a.score ?? '')}</b> ${esc(a.name)}</p>` : ''}<div class="pfh-acts"><button type="button" class="bt sm ghost" data-act="pmprofile">Full profile</button></div>`,
    caption: 'Rating and stats below are from FotMob, for this match only.' });
}
const PM_OUT = [
  ['Shooting', [['Goals','goals'],['Total shots','total_shots'],['Shots on target','ShotsOnTarget'],['Shots off target','ShotsOffTarget'],['Blocked shots','blocked_shots'],['Expected goals (xG)','expected_goals','d'],['xG on target (xGOT)','expected_goals_on_target_variant','d'],['Big chances missed','big_chance_missed_title']]],
  ['Passing', [['Assists','assists'],['Expected assists (xA)','expected_assists','d'],['Accurate passes','accurate_passes','f'],['Chances created','chances_created'],['Big chances created','big_chance_created_team_title'],['Accurate crosses','accurate_crosses','f'],['Accurate long balls','long_balls_accurate','f'],['Passes into final third','passes_into_final_third']]],
  ['Possession', [['Touches','touches'],['Touches in opposition box','touches_opp_box'],['Dribbles won','dribbles_succeeded','f'],['Dispossessed','dispossessed']]],
  ['Defending', [['Tackles','matchstats.headers.tackles'],['Interceptions','interceptions'],['Recoveries','recoveries'],['Clearances','clearances'],['Shots blocked','shot_blocks'],['Dribbled past','dribbled_past']]],
  ['Duels', [['Ground duels won','ground_duels_won','f'],['Aerial duels won','aerials_won','f'],['Fouls committed','fouls'],['Was fouled','was_fouled']]],
  ['Physical', [['Distance covered','physical_metrics_distance_covered','km'],['Top speed','physical_metrics_topspeed','kph'],['Sprints','physical_metrics_number_of_sprints']]]];
const PM_GK = [
  ['Goalkeeping', [['Saves','saves'],['Goals conceded','goals_conceded'],['xGOT faced','expected_goals_on_target_faced','d'],['Goals prevented','goals_prevented','d'],['Saves inside box','saves_inside_box'],['Diving saves','keeper_diving_save'],['Punches','punches'],['High claims','keeper_high_claim'],['Acted as sweeper','keeper_sweeper']]],
  ['Distribution', [['Accurate passes','accurate_passes','f'],['Accurate long balls','long_balls_accurate','f'],['Throws','player_throws'],['Touches','touches']]],
  ['Defending', [['Recoveries','recoveries'],['Clearances','clearances']]],
  PM_OUT[5]];
const XG_KEYS = new Set(['expected_goals','expected_goals_on_target_variant','expected_assists','expected_goals_on_target_faced','goals_prevented']);
const xgText = s => s.expectedGoals != null ? ` · xG ${(+s.expectedGoals).toFixed(2)}` : '';
function pmPane(v){
  const { p, d } = v, all = Object.assign({}, ...Object.values(p.stats || {}));
  const raw = k => all[k] ?? 0, n = k => { const x = raw(k); return Array.isArray(x) ? +x[0] || 0 : +x || 0 };
  const fmt = (k, f) => { const x = raw(k);
    if (f === 'f') return Array.isArray(x) && x[1] ? `${x[0]}/${x[1]} (${Math.round(x[0] / x[1] * 100)}%)` : '0';
    if (f === 'd') return n(k).toFixed(2);
    if (f === 'km') return n(k) ? (n(k) / 1000).toFixed(1) + ' km' : '–';
    if (f === 'kph') return n(k) ? n(k).toFixed(1) + ' km/h' : '–';
    return String(n(k)) };
  const gk = p.isGoalkeeper;
  const tiles = gk ? [['Rating', p.rating ? (+p.rating).toFixed(1) : '–'], ['Minutes', p.minutes], ['Saves', n('saves')], ['Conceded', n('goals_conceded')]]
    : [['Rating', p.rating ? (+p.rating).toFixed(1) : '–'], ['Minutes', p.minutes], ['Goals', n('goals')], ['Assists', n('assists')]];
  let html = `<div class="tiles" style="margin-top:0">${tiles.map(([l, x]) => `<div class="tile"><b class="num">${esc(x)}</b><span>${l}</span></div>`).join('')}</div>`;
  // no tracking data in many leagues: drop the Physical group rather than show a column of dashes
  // leagues without FotMob's xG model send no xG keys at all: hide those rows instead of showing 0.00
  const hasXg = !!d.titles && Object.keys(d.titles).some(k => XG_KEYS.has(k));
  const groups = (gk ? PM_GK : PM_OUT).filter(([title, rows]) => title !== 'Physical' || rows.some(([, k]) => n(k)))
    .map(([title, rows]) => [title, hasXg ? rows : rows.filter(([, k]) => !XG_KEYS.has(k))]);
  html += `<div class="pm-grid">${groups.map(([title, rows]) => `<div class="pm-grp"><h5>${title}</h5>${rows.map(([l, k, f]) => {
    const z = !n(k) && !(Array.isArray(raw(k)) && raw(k)[1]); return `<div class="pm-row${z ? ' z' : ''}"><span>${l}</span><b class="num">${esc(fmt(k, f))}</b></div>` }).join('')}</div>`).join('')}</div>`;
  html += pmPitch(v);
  return html + `<p class="srcnote">Player stats from <a href="${esc(d.url)}" target="_blank" rel="noopener">FotMob</a>. Missing values count as zero.</p>`;
}
function shotWord(s){ return s.eventType === 'Goal' ? (s.isOwnGoal ? 'Own goal' : 'Goal') : s.isBlocked ? 'Blocked' : s.eventType === 'Post' ? 'Hit the woodwork' : s.isOnTarget ? 'Saved' : 'Off target' }
const SHOT_TYPE = { LeftFoot: 'left foot', RightFoot: 'right foot', Header: 'header', OtherBodyParts: 'other' };
function shotTip(s, season){
  return `${season && s.homeTeamName ? `${s.homeTeamName} ${s.homeScore ?? ''}–${s.awayScore ?? ''} ${s.awayTeamName} · ` : ''}${s.min ?? ''}'${s.minAdded ? '+' + s.minAdded : ''} ${shotWord(s)}${SHOT_TYPE[s.shotType] ? ', ' + SHOT_TYPE[s.shotType] : ''}${xgText(s)}`;
}
// FotMob coordinates: 105 × 68, shooter attacking towards x = 105; marker size grows with xG
function shotMarks(list, col, season){
  return list.map(s => {
    const x = +s.x, y = +s.y, r = 1 + Math.sqrt(+s.expectedGoals || 0) * 3.4, kind = shotWord(s);
    const mark = kind === 'Goal' ? `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${col}" stroke-width=".55"/><circle cx="${x}" cy="${y}" r="${r * .45}" fill="${col}"/>`
      : kind === 'Saved' ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" fill-opacity=".9" stroke="#fff" stroke-width=".35"/>`
      : kind === 'Blocked' ? `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#fff" stroke-width=".4" stroke-dasharray=".7 .5"/>`
      : `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#fff" stroke-width=".45"/>`;
    return `<g data-tip="${esc(shotTip(s, season))}" style="cursor:pointer">${mark}</g>`;
  }).join('');
}
const SHOT_LEGEND = `<div class="legend"><span>◉ Goal</span><span>● Saved</span><span>○ Off target</span><span>◌ Blocked</span><span>Bigger = higher xG</span></div>`;
// FotMob's own heat template (blur + colour ramp) around its circles; numbers only, ids renamed so two maps never clash
function matchHeat(circles, tpl){
  const c = circles.map(([x, y, r]) => `<circle cx="${+x}" cy="${+y}" r="${+r}"/>`).join('');
  if (tpl) return tpl.replace(/(id="|url\(#)([gh])(["\)])/g, '$1fm$2$3').replace('{{circles__placeholder}}', c);
  return `<defs><filter id="fmhb"><feGaussianBlur stdDeviation="2"/></filter></defs><g fill="#FFB020" fill-opacity=".22" filter="url(#fmhb)">${c}</g>`;
}
function pmPitch(v){
  const { p, d } = v, shots = p.shotmap || [], heat = p.heatmap || [];
  if (!shots.length && !heat.length) return '';
  const label = `${p.name}: ${heat.length ? 'heatmap of where they played' : ''}${heat.length && shots.length ? ', and ' : ''}${shots.length ? `${shots.length} shot${shots.length > 1 ? 's' : ''}` : ''}, attacking left to right`;
  return `<div class="sub-h"><h5>${heat.length ? 'Heatmap' : ''}${heat.length && shots.length ? ' & ' : ''}${shots.length ? 'shots' : ''}</h5><small>Attacking →</small></div>
    <div class="pitch-wrap">${pitchSVG((heat.length ? matchHeat(heat, d.heatmapTemplate) : '') + shotMarks(shots, v.color), label)}</div>
    ${shots.length ? SHOT_LEGEND + `<ul class="pm-shots">${shots.map(s => `<li><span class="num">${esc(s.min ?? '')}'${s.minAdded ? '+' + esc(s.minAdded) : ''}</span><span>${esc(shotWord(s))}${SHOT_TYPE[s.shotType] ? ', ' + esc(SHOT_TYPE[s.shotType]) : ''}${s.situation && s.situation !== 'RegularPlay' ? ` · ${esc(s.situation.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())}` : ''}</span><span class="num">${s.expectedGoals != null ? `xG ${(+s.expectedGoals).toFixed(2)}` : ''}</span></li>`).join('')}</ul>` : ''}`;
}

/* profile: overview pieces */
// FotMob's position pitch is vertical, attacking upwards: x = share from the left, y = share from the top
function posPitch(ps, col){
  ps = (ps || []).filter(p => p.x != null && p.y != null); if (!ps.length) return '';
  let stripes = ''; for (let i = 0; i < 7; i++) stripes += `<rect x="0" y="${i * 15}" width="68" height="15" fill="${i % 2 ? 'var(--pitch)' : 'var(--pitch-2)'}"/>`;
  const dots = [...ps].sort((a, b) => a.main - b.main).map(p => { const x = p.x * 68, y = p.y * 105;
    return p.main ? `<circle cx="${x}" cy="${y}" r="6.4" fill="${col}" stroke="#fff" stroke-width=".8"/><text x="${x}" y="${y + 1.6}" text-anchor="middle" font-size="4.4" font-weight="700" fill="${lum(col.startsWith('#') ? col : '#3D6FD9') > .45 ? '#111' : '#fff'}" font-family="Sofia Sans,sans-serif">${esc(p.short || '')}</text>`
      : `<circle cx="${x}" cy="${y}" r="5" fill="#fff" fill-opacity=".88"/><text x="${x}" y="${y + 1.4}" text-anchor="middle" font-size="3.8" font-weight="700" fill="#111" font-family="Sofia Sans,sans-serif">${esc(p.short || '')}</text>` }).join('');
  return `<svg viewBox="0 0 68 105" role="img" aria-label="${esc('Positions played: ' + ps.map(p => `${p.label}${p.main ? ' (main)' : ''}`).join(', '))}">${stripes}
    <g fill="none" stroke="var(--chalk)" stroke-width=".45"><rect x="1" y="1" width="66" height="103"/><path d="M1 52.5h66"/><circle cx="34" cy="52.5" r="9.15"/>
    <rect x="13.85" y="1" width="40.3" height="16.5"/><rect x="13.85" y="87.5" width="40.3" height="16.5"/><rect x="24.84" y="1" width="18.32" height="5.5"/><rect x="24.84" y="98.5" width="18.32" height="5.5"/></g>${dots}</svg>`;
}
function radarSVG(tr, col){
  const it = tr?.items || [], n = it.length; if (n < 3) return '';
  const W = 440, H = 270, cx = 220, cy = 135, R = 84;
  const pt = (i, r) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] };
  const poly = f => it.map((_, i) => pt(i, R * f).map(z => z.toFixed(1)).join(',')).join(' ');
  const rings = [.25, .5, .75, 1].map(f => `<polygon points="${poly(f)}" fill="none" stroke="var(--line)" stroke-width="1"/>`).join('');
  const axes = it.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="var(--line)"/>` }).join('');
  const shape = it.map((x, i) => pt(i, R * Math.max(.03, Math.min(1, +x.value || 0))).map(z => z.toFixed(1)).join(',')).join(' ');
  const labels = it.map((x, i) => { const [lx, ly] = pt(i, R + 14), c = Math.cos(-Math.PI / 2 + 2 * Math.PI * i / n);
    const anchor = c > .3 ? 'start' : c < -.3 ? 'end' : 'middle', dy = ly < cy - R * .5 ? -4 : ly > cy + R * .5 ? 12 : 4;
    const top = ly + dy - (dy < 0 ? 12 : dy > 4 ? 0 : 6);
    return `<text x="${lx}" y="${top}" text-anchor="${anchor}" font-size="12" fill="var(--fg)" font-weight="600">${esc(x.title)}<tspan x="${lx}" dy="14" fill="var(--muted)" font-family="Sofia Sans,sans-serif" font-weight="500">${Math.round((+x.value || 0) * 100)}</tspan></text>` }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc((tr.title || 'Player traits') + ': ' + it.map(x => `${x.title} ${Math.round((+x.value || 0) * 100)} out of 100`).join(', '))}">${rings}${axes}
    <polygon points="${shape}" fill="${col}" fill-opacity=".28" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>${labels}</svg>`;
}
function fmOverview(v){
  const f = fmOK(v); if (!f) return v.fm?.loading ? `<div class="skel" style="height:180px;margin-bottom:20px"></div>` : '';
  const col = v.color && v.color.startsWith('#') ? v.color : '#3D6FD9';
  const inj = f.injury ? `<div class="inj" role="note"><strong>Injured</strong><span>${esc(f.injury.name || f.injury.injuryType || f.injury.type || 'Out injured')}${f.injury.expectedReturn ? ` · expected back ${esc(f.injury.expectedReturn)}` : ''}</span></div>` : '';
  const pos = posPitch(f.positions, col), rad = radarSVG(f.traits, col);
  return inj + (pos || rad ? `<div class="pf-viz">${pos ? `<div class="pos-pitch"><h5>Positions</h5>${pos}<small>${esc(f.positions.filter(p => p.main).map(p => p.label).join(', '))}</small></div>` : ''}
    ${rad ? `<div class="radar"><h5>${esc(f.traits.title || 'Traits')}</h5>${rad}<small>Percentile against players in the same position, 0–100</small></div>` : ''}</div>` : '');
}
function fmHeroTiles(v){
  const f = fmOK(v), st = f?.mainLeague?.stats || []; if (!st.length) return '';
  const g = k => st.find(x => x.key === k)?.value;
  const t = [['Matches', g('matches_uppercase')], ['Goals', g('goals')], ['Assists', g('assists')], ['Rating', g('rating') ? (+g('rating')).toFixed(2) : null]].filter(x => x[1] != null);
  return `<div class="hcap">${esc(f.mainLeague.name || '')} ${esc(f.mainLeague.season || '')}</div><div class="tiles">${t.map(([l, x]) => `<div class="tile"><b class="num">${esc(x)}</b><span>${l}</span></div>`).join('')}</div>`;
}

/* profile: season stats from FotMob, any season or competition */
function defaultEntry(f){
  for (const se of f.statSeasons || []) if (se.season === f.mainLeague?.season) { const t = se.tournaments.find(t => t.id === f.mainLeague.id); if (t) return t.entryId }
  return f.statSeasons?.[0]?.tournaments?.[0]?.entryId || '0-0';
}
function seasonFor(v){
  const f = v.fm; v.defEntry ??= defaultEntry(f); v.entry ??= v.defEntry;
  if (v.entry === v.defEntry && f.season) return f.season;
  v.fmS ??= {}; const entry = v.entry, s = v.fmS[entry];
  if (!s) { v.fmS[entry] = { loading: true };
    cjT(`/api/fm/playerstats?id=${f.id}&season=${entry}`, 30 * 60e3).then(d => { v.fmS[entry] = d }).catch(() => { v.fmS[entry] = { error: true } })
      .finally(() => { if (S.stack[S.stack.length-1] === v) renderSheet() }); return null }
  return s.loading ? null : s;
}
function seasonPicker(v){
  const f = v.fm, seasons = f.statSeasons || []; if (!seasons.length) return '';
  const cur = seasons.find(se => se.tournaments.some(t => t.entryId === v.entry)) || seasons[0];
  const seasonOpts = seasons.map(se => `<option value="${esc(se.tournaments[0]?.entryId || '')}" ${se === cur ? 'selected' : ''}>${esc(se.season)}</option>`).join('');
  return `<div class="ps-pick"><div class="ps-comps" role="group" aria-label="Competition">${cur.tournaments.map(t => `<button class="qf" data-psentry="${esc(t.entryId)}" aria-pressed="${t.entryId === v.entry}">${esc(t.name)}</button>`).join('')}</div>
    <label class="season"><span>Season</span><select id="psSeason" aria-label="Season">${seasonOpts}</select></label></div>`;
}
const PS_ORDER = ['goalkeeping', 'distribution', 'shooting', 'passing', 'possession', 'defending', 'physical_metrics', 'physical', 'discipline'];
function psVal(x){
  const v = x.value ?? '';
  return x.format === 'percent' ? `${v}%` : x.format === 'kph' ? `${v} km/h` : x.format === 'meter' ? `${(parseFloat(v) / 1000).toFixed(1)} km` : v;
}
function psRow(x){
  const p = x.format === 'number' || x.format === 'fraction' || x.format === 'meter' ? (x.pct90 ?? x.pct) : (x.pct ?? x.pct90);
  const pc = p == null ? null : Math.round(p), cls = pc == null ? '' : pc >= 70 ? 'hi' : pc < 30 ? 'lo' : '';
  const p90 = x.per90 == null || x.format === 'percent' || x.format === 'kph' ? '' : x.format === 'meter' ? (x.per90 / 1000).toFixed(1) + ' km' : (+x.per90).toFixed(2);
  return `<div class="ps-box ${cls}"><span class="ps-t">${esc(x.title)}</span><b class="num">${esc(psVal(x))}</b>
    <span class="ps-sub num">${p90 ? esc(p90) + ' per 90' : '&nbsp;'}</span>
    ${pc == null ? '' : `<span class="ps-pc ${cls}" role="img" aria-label="${flFmt.ord(pc)} percentile"><span class="trk"><i style="width:${Math.max(4, pc)}%"></i></span><em class="num">${pc}</em></span>`}</div>`;
}
function pStatsPane(v){
  const f = v.fm;
  if (!f || f.loading) return `<div class="skel" style="height:300px"></div>`;
  if (f.error) return espnSeasonTable(v) || `<div class="note">FotMob has no season stats for this player.</div>`;
  const s = seasonFor(v);
  let html = seasonPicker(v);
  if (!s) return html + `<div class="skel" style="height:300px"></div>`;
  if (s.error || (!s.groups?.length && !s.top?.length)) return html + `<div class="note">No stats for this competition.</div>`;
  const top = s.top || [];
  html += `<div class="tiles" style="margin:0 0 6px;grid-template-columns:repeat(3,minmax(0,1fr))">${top.map(x => `<div class="tile"><b class="num">${esc(psVal(x))}</b><span>${esc(x.title)}</span></div>`).join('')}</div>`;
  const ord = k => { const i = PS_ORDER.indexOf(k); return i < 0 ? 99 : i };
  const groups = [...(s.groups || [])].sort((a, b) => ord(a.key) - ord(b.key));
  html += groups.map(g => `<section class="ps-grp"><div class="sub-h"><h5>${esc(g.title)}</h5><small>Percentile vs. same position</small></div><div class="ps-boxes">${g.items.map(psRow).join('')}</div></section>`).join('');
  return html + `<p class="srcnote">Season stats and percentile ranks (per 90 minutes where it applies; 100 = best in the competition) from <a href="${esc(f.url)}" target="_blank" rel="noopener">FotMob</a>.</p>` + espnSeasonTable(v);
}

/* profile: hot zones (season heatmap, zone shares, season shot map) */
// yellow (light use) to deep red (busiest), drawn over a darkening scrim so it reads on the green pitch in either theme
const heatCol = t => `hsl(${Math.round(56 - 56 * t)} 100% ${Math.round(58 - 10 * t)}%)`;
function seasonHeat(pts){
  const cw = 3.5, nx = 30, ny = 20, grid = new Array(nx * ny).fill(0);
  for (const [x, y] of pts) { const i = Math.min(nx - 1, Math.max(0, Math.floor(x / cw))), j = Math.min(ny - 1, Math.max(0, Math.floor(y / 3.4))); grid[j * nx + i]++ }
  const max = Math.max(1, ...grid); let rects = '';
  grid.forEach((c, k) => { if (!c) return; const t = Math.sqrt(c / max); if (t < .1) return;
    rects += `<rect x="${(k % nx) * cw - .4}" y="${Math.floor(k / nx) * 3.4 - .4}" width="${cw + .8}" height="4.2" fill="${heatCol(t)}" fill-opacity="${(.5 + .5 * t).toFixed(2)}"/>` });
  return `<defs><filter id="shBlur" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.8"/></filter></defs>
    <rect width="105" height="68" fill="#000" fill-opacity=".32"/><g filter="url(#shBlur)">${rects}</g>`;
}
const HEAT_LEGEND = `<div class="legend heat-legend"><span>Fewer touches</span><i aria-hidden="true"></i><span>More touches</span></div>`;
const ZONE_ROW = ['left wing', 'left half-space', 'right half-space', 'right wing'], ZONE_COL = ['own box area', 'own half', 'own half', 'opposition half', 'opposition half', 'attacking third'];
function zoneShares(pts){
  const z = new Array(24).fill(0);
  for (const [x, y] of pts) z[Math.min(3, Math.max(0, Math.floor(y / 17))) * 6 + Math.min(5, Math.max(0, Math.floor(x / 17.5)))]++;
  return z.map(c => pts.length ? c / pts.length : 0);
}
function zoneLayer(sh){
  const max = Math.max(...sh, .01);
  return sh.map((s, k) => { const x = (k % 6) * 17.5, y = Math.floor(k / 6) * 17, p = Math.round(s * 100);
    return `<rect x="${x + .3}" y="${y + .3}" width="16.9" height="16.4" rx="1" fill="var(--accent)" fill-opacity="${(s / max * .78).toFixed(2)}"/>
      <text x="${x + 8.75}" y="${y + 10.2}" text-anchor="middle" font-size="4.6" font-weight="700" font-family="Sofia Sans,sans-serif" fill="#fff" style="paint-order:stroke" stroke="rgba(0,0,0,.4)" stroke-width=".5">${p}%</text>` }).join('');
}
function pZonesPane(v){
  const f = v.fm;
  if (!f || f.loading) return `<div class="skel" style="height:300px"></div>`;
  if (f.error) return `<div class="note">FotMob has no touch or shot data for this player.</div>`;
  const s = seasonFor(v);
  let html = seasonPicker(v);
  if (!s) return html + `<div class="skel" style="height:300px"></div>`;
  const pts = s.heatmap || [], col = v.color && v.color.startsWith('#') ? v.color : '#3D6FD9';
  const gk = f.isGoalkeeper && s.keeperShotmap?.length, shots = gk ? s.keeperShotmap : (s.shotmap || []);
  if (!pts.length && !shots.length) return html + `<div class="note">No touch or shot locations for this competition.</div>`;
  if (pts.length) {
    const sh = zoneShares(pts), best = sh.map((x, k) => [x, k]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    const where = best.map(([x, k]) => `${ZONE_ROW[Math.floor(k / 6)]}, ${ZONE_COL[k % 6]} (${Math.round(x * 100)}%)`);
    html += `<div class="sub-h"><h5>Season heatmap</h5><small>${pts.length} touches · attacking →</small></div>
      <div class="pitch-wrap">${pitchSVG(seasonHeat(pts), `Season heatmap from ${pts.length} touches, attacking left to right. Busiest areas: ${where.join('; ')}`)}</div>
      ${HEAT_LEGEND}
      <div class="sub-h"><h5>Zone share</h5><small>Share of touches per zone</small></div>
      <div class="pitch-wrap">${pitchSVG(zoneLayer(sh), `Share of touches in 24 zones. Busiest: ${where.join('; ')}`)}</div>
      <p class="srcnote" style="margin-top:8px">Busiest: ${esc(where.join(' · '))}. Top of the pitch is the player's left as they attack.</p>`;
  }
  if (shots.length) {
    const goals = shots.filter(x => x.eventType === 'Goal').length, on = shots.filter(x => x.isOnTarget && !x.isBlocked).length, xg = shots.reduce((a, x) => a + (+x.expectedGoals || 0), 0), hasXg = shots.some(x => x.expectedGoals != null);
    html += `<div class="sub-h"><h5>${gk ? 'Shots faced' : 'Season shot map'}</h5><small>${shots.length} shots · ${goals} ${gk ? 'conceded' : 'goals'}${hasXg ? ` · xG ${xg.toFixed(2)}` : ''}</small></div>
      <div class="pitch-wrap half">${pitchSVG(shotMarks(shots, col, true), `${gk ? 'Shots faced' : 'Shots'}: ${shots.length}, ${on} on target, ${goals} ${gk ? 'conceded' : 'goals'}${hasXg ? `, expected goals ${xg.toFixed(2)}` : ''}`, '52.5 0 52.5 68')}</div>${SHOT_LEGEND}`;
  }
  return html + `<p class="srcnote">Touch and shot locations from <a href="${esc(f.url)}" target="_blank" rel="noopener">FotMob</a>.</p>`;
}

/* profile: recent matches, career, value from FotMob */
function pMatchesPane(v){
  const f = v.fm;
  if (f?.loading) return `<div class="skel" style="height:300px"></div>`;
  if (!fmOK(v) || !f.recent?.length) return espnMatches(v);
  const rows = f.recent.map(m => {
    const i = m.home ? 0 : 1, gf = m.score?.[i], ga = m.score?.[1 - i], has = gf != null && ga != null;
    const res = has ? (gf > ga ? 'W' : gf === ga ? 'D' : 'L') : '', played = m.played !== false && m.minutes > 0;
    const d = m.utc ? new Date(m.utc) : null, ga2 = [m.goals ? `${m.goals} G` : '', m.assists ? `${m.assists} A` : '', m.yellow ? '🟨' : '', m.red ? '🟥' : ''].filter(Boolean).join(' ');
    const info = played ? `${m.minutes}'${ga2 ? ' · ' + ga2 : ''}` : m.bench ? 'On the bench' : 'Did not play';
    const label = `${d ? d.toLocaleDateString() : ''}, ${m.league || ''}, ${m.home ? 'home to' : 'away at'} ${m.opponent}, ${has ? `${res === 'W' ? 'won' : res === 'L' ? 'lost' : 'drew'} ${gf}–${ga}` : ''}, ${info}${m.rating ? ', rating ' + m.rating : ''}`;
    const inner = `<span class="d">${d ? esc(fmtDate(d)) : ''}<small>${esc(m.league || '')}</small></span>
      <span class="op"><img src="${esc(FM_IMGS)}/logo/teamlogo/${esc(m.opponentId)}.png" alt="" onerror="this.style.visibility='hidden'"><span><span class="nm">${m.home ? 'vs' : 'at'} ${esc(m.opponent)}</span><small>${esc(info).replace('🟨', icon('yellow')).replace('🟥', icon('red'))}${m.motm ? ` · ${flIcon('star', 12, { fill: true })} Player of the match` : ''}</small></span></span>
      <span class="sc">${res ? `<span class="res ${res}">${res}</span>` : ''} <span class="num">${has ? `${gf}–${ga}` : ''}</span></span>
      <span class="rtc">${played ? rtChip(m.rating) : ''}</span>`;
    return played ? `<button class="pm-m" data-act="pmopen" data-to="${esc(m.id)}" aria-label="${esc(label + '. Open match stats')}">${inner}</button>` : `<div class="pm-m off" aria-label="${esc(label)}" role="group">${inner}</div>`;
  }).join('');
  // match ratings on the shared bar chart (flKit.chart): only matches played and rated, never a filled-in gap
  const rated = f.recent.filter(m => m.played !== false && m.minutes > 0 && isFinite(+m.rating) && +m.rating > 0)
    .map(m => ({ v: +m.rating, date: m.utc, opp: m.opponent || '', home: m.home, min: m.minutes }));
  const chart = rated.length && window.flKit?.chart ? `<div class="sub-h" style="margin-top:0"><h5>Match ratings</h5><small>${rated.length} rated match${rated.length === 1 ? '' : 'es'}, FotMob</small></div><div class="pm-chart">${flKit.chart({ games: rated, stat: 'Match rating', n: 10 })}</div>` : '';
  return `${chart}<div class="sub-h" style="margin-top:${chart ? 22 : 0}px"><h5>Recent matches</h5><small>Tap one for that match's stats</small></div><div class="pm-list">${rows}</div>
    <p class="srcnote">All competitions, from <a href="${esc(f.url)}" target="_blank" rel="noopener">FotMob</a>.</p>`;
}
const yr = d => d ? new Date(d).getFullYear() : '';
function fmCareerPane(v){
  const C = v.fm.career, num = x => parseInt(x) || 0;
  const block = (c, title, intl) => {
    if (!c?.teams?.length && !c?.seasons?.length) return '';
    const clubs = `<div class="clubs">${(c.teams || []).map(t => `<button class="club${t.active ? ' now' : ''}" data-team="fm${esc(t.teamId)}"><img src="${esc(FM_IMGS)}/logo/teamlogo/${esc(t.teamId)}.png" alt="" onerror="this.style.visibility='hidden'">${esc(t.team)} <small>${yr(t.start)}–${t.end ? yr(t.end) : 'now'} · ${esc(t.apps ?? 0)} apps · ${esc(t.goals ?? 0)} G${t.transfer ? ' · ' + esc(t.transfer.text || t.transfer) : ''}</small></button>`).join('')}</div>`;
    const rows = (c.seasons || []).map(s => `<tr class="season"><td class="num" style="text-align:left">${esc(s.season)}</td><td class="t">${s.teamId ? `<img src="${esc(FM_IMGS)}/logo/teamlogo/${esc(s.teamId)}.png" alt="" onerror="this.style.visibility='hidden'">` : ''}${esc(s.team || '')}</td><td>${esc(s.apps ?? '')}</td><td>${esc(s.goals ?? '')}</td><td>${esc(s.assists ?? '')}</td><td>${s.rating ? rtChip(s.rating) : ''}</td></tr>`
      + (s.comps.length > 1 ? s.comps.map(x => `<tr class="sub"><td></td><td style="text-align:left;color:var(--muted)">${esc(x.league || '')}</td><td>${esc(x.apps ?? '')}</td><td>${esc(x.goals ?? '')}</td><td>${esc(x.assists ?? '')}</td><td style="color:var(--muted)">${x.rating ? esc((+x.rating).toFixed(2)) : ''}</td></tr>`).join('') : '')).join('');
    return `<div class="sub-h"><h5>${title}</h5></div>${intl ? '' : clubs}${rows ? `<div class="tbl-wrap"><table class="ctable"><thead><tr><th style="text-align:left">Season</th><th style="text-align:left">Team</th><th>Apps</th><th>G</th><th>A</th><th>Rating</th></tr></thead><tbody>${rows}</tbody></table></div>` : intl ? clubs : ''}`;
  };
  const sen = C.senior?.teams || [], nat = C['national team']?.teams || [];
  const tiles = `<div class="tiles" style="margin:0 0 6px"><div class="tile"><b class="num">${sen.reduce((a, t) => a + num(t.apps), 0)}</b><span>Club apps</span></div><div class="tile"><b class="num">${sen.reduce((a, t) => a + num(t.goals), 0)}</b><span>Club goals</span></div>
    <div class="tile"><b class="num">${sen.reduce((a, t) => a + num(t.assists), 0)}</b><span>Club assists</span></div><div class="tile"><b class="num">${nat.reduce((a, t) => a + num(t.apps), 0)}</b><span>Intl caps</span></div></div>`;
  const youth = block(C.youth, 'Youth');
  const tr = (v.fm.trophies || []).flatMap(t => t.items.filter(x => x.won.length).map(x => ({ team: t.team, ...x })));
  return tiles + block(C.senior, 'Club career') + block(C['national team'], 'International', true)
    + (tr.length ? `<div class="sub-h"><h5>Trophies</h5><small>${tr.reduce((a, x) => a + x.won.length, 0)} won</small></div><ul class="trophies">${tr.map(x => `<li><strong>${esc(x.league)}</strong> <span>${esc(x.team)} · ${esc(x.won.join(', '))}</span></li>`).join('')}</ul>` : '')
    + (youth ? `<details class="youth"><summary>Youth career</summary>${youth}</details>` : '')
    + `<p class="srcnote">Career history from <a href="${esc(v.fm.url)}" target="_blank" rel="noopener">FotMob</a>.</p>`;
}
function fmValueBlock(v){
  const f = fmOK(v), vals = (f?.values || []).filter(x => x.value && x.date);
  if (vals.length < 2) return '';
  const last = vals[vals.length - 1], peak = vals.reduce((a, b) => b.value > a.value ? b : a), yearAgo = vals[Math.max(0, vals.length - 13)], d = last.value - yearAgo.value;
  const rows = vals.slice(-12).reverse();
  return `<div class="tiles" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0 0 14px"><div class="tile"><b class="num">${eur(last.value)}</b><span>Current estimate</span>${last.low && last.high ? `<div style="margin-top:6px;font-size:12px;color:var(--muted)">${eur(last.low)}–${eur(last.high)}</div>` : ''}</div>
    <div class="tile"><b class="num">${eur(peak.value)}</b><span>Peak</span><div style="margin-top:6px;font-size:12px;color:var(--muted)">${esc(new Date(peak.date).toLocaleDateString([], { month: 'short', year: 'numeric' }))}</div></div>
    <div class="tile"><b class="num">${d ? `${d > 0 ? '+' : '−'}${eur(Math.abs(d))}` : '–'}</b><span>Last 12 months</span></div></div>
    <h5>Market value, month by month</h5>${valueChart(vals, v.color && v.color.startsWith('#') ? v.color : '#3D6FD9')}
    <div class="tbl-wrap" style="margin-top:14px"><table class="ctable"><thead><tr><th style="text-align:left">Month</th><th style="text-align:left">Club</th><th>Value</th><th>Change</th></tr></thead><tbody>
    ${rows.map((h, i) => { const before = rows[i + 1]?.value, dd = before ? h.value - before : 0; return `<tr><td style="text-align:left">${esc(new Date(h.date).toLocaleDateString([], { month: 'short', year: 'numeric' }))}</td><td style="text-align:left;color:var(--muted)">${esc(h.team || '')}</td><td><strong>${eur(h.value)}</strong></td><td>${dd ? `<span class="mv ${dd > 0 ? 'up' : 'down'}">${dd > 0 ? flIcon('up', 12, { label: 'Up' }) : flIcon('down', 12, { label: 'Down' })} ${eur(Math.abs(dd))}</span>` : ''}</td></tr>` }).join('')}</tbody></table></div>
    <p class="srcnote">Monthly estimates by SciSports, via <a href="${esc(f.url)}" target="_blank" rel="noopener">FotMob</a>.</p>`;
}

/* ---------- seasons, transfer centre, predicted lineups ---------- */
const FIRST_SEASON = 2001;
// the season a date belongs to: European leagues run Aug–May and are named by their start year
function seasonOf(date, slug){ const d = new Date(date); return CAL_YEAR.test(slug||'') ? d.getFullYear() : (d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1) }
function seasonName(y, slug){ return CAL_YEAR.test(slug||'') ? String(y) : `${y}/${String(y + 1).slice(2)}` }
function seasonSelect(id, cur, slug, label = 'Season'){
  const now = seasonOf(new Date(), slug); let opts = '';
  for (let y = now; y >= FIRST_SEASON; y--) opts += `<option value="${y}" ${y === cur ? 'selected' : ''}>${seasonName(y, slug)}</option>`;
  return `<label class="season"><span>${label}</span><select id="${id}" aria-label="${label}">${opts}</select></label>`;
}
const isoDay = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
// a new day while the page is open (slate.js): the Soccer list that showed "Today" moves to the new today; any other
// day stays chosen, and the strip's Today marker moves
document.addEventListener('fl:newday', ev => { const was = ev.detail?.was; if (was && S.date && S.date.toDateString() === was.toDateString()) { const d = new Date(); d.setHours(0, 0, 0, 0); goToDate(d) } else if ($('fldHost')) renderDates() });
function goToDate(d){
  if (scopeLeague()) S.lgMode = 'day';   // picking a day means "show me that day"
  S.date = d; S.loading = true; prevScores.clear();
  $('groups').innerHTML = '<div class="cards"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
  render(); loadDay();
}

/* transfer centre */
function openTransfers(){ if (viewBlocked({ type: 'tc' })) return; pushView({ type: 'tc', id: 'tc', tab: 'top', season: seasonOf(new Date(), 'eng.1'), page: 1 }); loadTC(S.stack[S.stack.length-1]) }
async function loadTC(v){
  v.data = null; renderSheet();
  try { v.data = await cjT(`/api/tm/transfers/top?season=${v.season}&page=${v.page}`, 3600e3); S.serverOK = true }
  catch { v.data = { error: true } }
  if (S.stack[S.stack.length-1] === v) renderSheet();
}
function feeClass(f){ return /loan/i.test(f) ? 'loan' : /free/i.test(f) ? 'free' : /€/.test(f) ? 'paid' : 'other' }
function transferRow(t, dir){
  return `<button class="trow" data-pname="${esc(t.name)}" aria-label="${esc(`${t.name}, ${dir === 'out' ? 'to' : 'from'} ${t.club}, ${t.fee || 'fee unknown'}`)}">
    ${face(t.name, t.club, /default/.test(t.photo || '') ? '' : t.photo)}
    <span class="nm"><span>${esc(t.name)}</span><small>${esc([t.position, t.age ? t.age + ' yrs' : '', t.nationality.join(' / ')].filter(Boolean).join(' · '))}</small></span>
    <span class="club-c">${t.clubId ? `<img src="https://img.a.transfermarkt.technology/wappen/tiny/${esc(t.clubId)}.png" alt="">` : ''}<span>${dir === 'in' ? 'from ' : 'to '}${esc(t.club)}<small>${esc(t.league)}</small></span></span>
    <span class="fee ${feeClass(t.fee)}">${esc(t.fee || '–')}</span></button>`;
}
function tcPane(v){
  const d = v.data;
  let html = `<div class="tc-bar">${seasonSelect('tcSeason', v.season, 'eng.1', 'Transfer window')}</div>`;
  if (!d) return html + `<div class="skel" style="height:300px"></div>`;
  if (d.error) return html + (S.serverOK === false ? serverNote('values') : `<div class="note">Couldn't load transfers for this season.</div>`);
  const list = d.transfers || [];
  const sum = list.reduce((a, t) => a + (t.feeValue || 0), 0);
  html += `<div class="sub-h"><h5>Record signings · ${seasonName(v.season, 'eng.1')}</h5><small>${list.length ? `${eur(sum)} across these ${list.length}` : ''}</small></div>`;
  html += list.map((t, i) => `<div class="rank-row"><b class="num">${(v.page - 1) * 25 + i + 1}</b>${transferRow(t, 'to')}</div>`).join('') || '<div class="note">No transfers listed.</div>';
  html += `<div class="pager">${v.page > 1 ? `<button class="btn ghost" data-act="tcpage" data-to="${v.page - 1}">Previous 25</button>` : ''}${list.length === 25 ? `<button class="btn ghost" data-act="tcpage" data-to="${v.page + 1}">Next 25</button>` : ''}</div>
    <p class="srcnote">Fees from Transfermarkt. Tap a player to open their profile and full transfer history, or open any team's Transfers tab for everything that club bought and sold.</p>`;
  return html;
}
async function openPlayerByName(name){
  try {
    const d = await cj(`https://site.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(name)}&type=player&sport=soccer&limit=3`);
    const hit = (d.items || []).find(x => teamSim(x.displayName, name) >= .85) || d.items?.[0];
    if (hit) return openPlayer(hit.id);
  } catch (e) { window.flLog?.('index', e) }
  try { const f = await cjT(`/api/fm/player?name=${encodeURIComponent(name)}`, 30 * 60e3); if (f.id) return openPlayer('fm' + f.id) } catch (e) { window.flLog?.('index', e) }
  $('announce').textContent = `No ESPN profile found for ${name}.`;
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<span>No ESPN profile found for ${esc(name)}.</span>`;
  $('toasts').appendChild(t); setTimeout(() => t.remove(), 4000);
}

/* club & player transfers */
async function loadClubTransfers(v){
  v.tr = { loading: true, season: v.trSeason };
  try { v.tr = { ...(await cjT(`/api/tm/transfers/club?team=${encodeURIComponent(v.data.team.displayName)}&season=${v.trSeason}`, 3600e3)), season: v.trSeason }; S.serverOK = true }
  catch { v.tr = { error: true, season: v.trSeason } }
  if (S.stack[S.stack.length-1] === v) renderSheet();
}
function clubTransfersPane(v){
  if (v.trSeason == null) v.trSeason = seasonOf(new Date(), v.data.lg);
  if (!v.tr || v.tr.season !== v.trSeason) loadClubTransfers(v);
  const t = v.tr;
  let html = `<div class="tc-bar">${seasonSelect('trSeason', v.trSeason, v.data.lg, 'Transfer window')}</div>`;
  if (!t || t.loading) return html + `<div class="skel" style="height:260px"></div>`;
  if (t.error) return html + (S.serverOK === false ? serverNote('values') : `<div class="note">Couldn't load this club's transfers.</div>`);
  html += `<div class="tiles" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0 0 6px"><div class="tile"><b class="num" style="color:var(--loss)">${esc(t.spent || '€0')}</b><span>Spent · ${t.arrivals.length} in</span></div>
    <div class="tile"><b class="num" style="color:var(--win)">${esc(t.income || '€0')}</b><span>Received · ${t.departures.length} out</span></div><div class="tile"><b class="num">${esc(t.balance || '–')}</b><span>Net balance</span></div></div>`;
  const sorted = arr => [...arr].sort((a, b) => (b.feeValue || 0) - (a.feeValue || 0));
  html += `<div class="sub-h"><h5>Arrivals</h5><small>${t.arrivals.length}</small></div>${sorted(t.arrivals).map(x => transferRow(x, 'in')).join('') || '<p class="note">No arrivals.</p>'}
    <div class="sub-h"><h5>Departures</h5><small>${t.departures.length}</small></div>${sorted(t.departures).map(x => transferRow(x, 'out')).join('') || '<p class="note">No departures.</p>'}
    <p class="srcnote">From <a href="${esc(t.url)}" target="_blank" rel="noopener">Transfermarkt</a>. Loans and free transfers have no fee.</p>`;
  return html;
}
function playerTransfersPane(v){
  if (!v.ptr) {
    v.ptr = { loading: true };
    cjT(`/api/tm/transfers/player?name=${encodeURIComponent(pName(v))}&club=${encodeURIComponent(pClub(v))}`, 3600e3)
      .then(d => { v.ptr = d; S.serverOK = true }).catch(e => { v.ptr = { error: true, notFound: e.message === 'player not found' } })
      .finally(() => { if (S.stack[S.stack.length-1] === v) renderSheet() });
  }
  const p = v.ptr;
  if (p.loading || (p.error && v.fm?.loading)) return `<div class="skel" style="height:220px"></div>`;
  if (p.error) return S.serverOK === false ? serverNote('values') : fmTransfersFallback(v, p.notFound);
  if (!p.transfers.length) return `<div class="note">This player has never changed clubs.</div>`;
  return `<div class="tiles" style="grid-template-columns:repeat(2,minmax(0,1fr));margin:0 0 16px"><div class="tile"><b class="num">${esc(p.total || '€0')}</b><span>Total fees paid for him</span></div><div class="tile"><b class="num">${p.transfers.length}</b><span>Moves</span></div></div>
    <ol class="timeline">${p.transfers.map(t => `<li class="${t.upcoming ? 'up' : ''}"><span class="d">${esc(t.date ? day(t.date).toLocaleDateString([], {day:'numeric', month:'short', year:'numeric'}) : t.season || '')}</span>
      <div class="mv-line"><span class="cl">${t.fromId ? `<img src="https://img.a.transfermarkt.technology/wappen/tiny/${esc(t.fromId)}.png" alt="">` : ''}${esc(t.from || '')}</span><span aria-label="to">→</span><span class="cl">${t.toId ? `<img src="https://img.a.transfermarkt.technology/wappen/tiny/${esc(t.toId)}.png" alt="">` : ''}<strong>${esc(t.to || '')}</strong></span></div>
      <span class="fee ${feeClass(t.fee || '')}">${esc(String(t.fee || '–').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())}</span><small>Market value then: ${esc(t.marketValue || '–')}${t.upcoming ? ' · upcoming' : ''}</small></li>`).join('')}</ol>
    <p class="srcnote">Transfer history from Transfermarkt.</p>`;
}

// Transfermarkt down or unmatched: rebuild the club moves from FotMob's career spells (no fees or values there)
function fmTransfersFallback(v, notFound){
  const why = notFound ? `Transfermarkt has no match for ${esc(pName(v))}, so fees and market values aren't available.`
    : `Transfer history is unavailable right now because Transfermarkt isn't answering. Fees and market values will come back when it does.`;
  const C = fmOK(v)?.career, spells = [...(C?.youth?.teams || []), ...(C?.senior?.teams || [])].filter(t => t.start)
    .sort((a, b) => new Date(a.start) - new Date(b.start));
  const note = `<div class="note">${why}${spells.length ? ' Club moves below are from FotMob\'s career history.' : ''}</div>`;
  if (!spells.length) return note;
  if (spells.length === 1) return note + `<p class="srcnote">FotMob lists one club: ${esc(spells[0].team)} since ${yr(spells[0].start)}.</p>`;
  const moves = spells.slice(1).map((t, i) => ({ from: spells[i], to: t })).reverse();
  return note + `<ol class="timeline">${moves.map(({ from, to }) => `<li><span class="d">${esc(day(String(to.start).slice(0, 10)).toLocaleDateString([], {day:'numeric', month:'short', year:'numeric'}))}</span>
      <div class="mv-line"><span class="cl"><img src="${esc(FM_IMGS)}/logo/teamlogo/${esc(from.teamId)}.png" alt="" onerror="this.style.visibility='hidden'">${esc(from.team || '')}</span><span aria-label="to">→</span><span class="cl"><img src="${esc(FM_IMGS)}/logo/teamlogo/${esc(to.teamId)}.png" alt="" onerror="this.style.visibility='hidden'"><strong>${esc(to.team || '')}</strong></span></div>
      <span class="fee">${esc(to.transfer?.text || to.transfer || '–')}</span></li>`).join('')}</ol>
    <p class="srcnote">Club moves from <a href="${esc(v.fm.url)}" target="_blank" rel="noopener">FotMob</a> career history.</p>`;
}

/* predicted lineups from FotMob */
const FM_LABEL = { predicted: 'Predicted lineup', lastStarting11: 'Last starting XI', standard: 'Confirmed lineup', confirmed: 'Confirmed lineup' };
/* One reader for every lineup. When FotMob turns the server away (503 "unavailable" with Retry-After) the rest is kept
   with the league's (fmRest), so no lineup or table asks again until then; a lineup the server kept from before the
   refusal arrives marked stale and is shown with its time. */
function fmLineup(home, away, date, fresh){
  if (fmDown()?.refused) return Promise.reject(new Error('FotMob is resting'));
  const url = `/api/fm/lineup?date=${ymd(date)}&home=${encodeURIComponent(home)}&away=${encodeURIComponent(away)}`, hit = timed.get(url);
  if (!fresh && hit && Date.now() - hit.t < 5 * 60e3) return hit.p;
  const p = fetch(url + (fresh ? '&t=' + Date.now() : '')).then(async r => {
    const d = await r.json().catch(() => ({}));
    if (r.status === 503 && d.error === 'unavailable') { const ra = +r.headers.get('retry-after') || 0; fmRest({ until: Date.now() + (ra ? ra * 1000 : FM_WAIT), refused: true, at: Date.now() }) }
    if (!r.ok || d.error) throw new Error(d.error || String(r.status));
    S.serverOK = true; return d;
  });
  timed.set(url, { t: Date.now(), p }); p.catch(() => timed.delete(url));
  return p;
}
// "3:40 PM", or "Dec 8, 3:40 PM" for a copy from another day
const fmWhen = sec => { const d = new Date(sec * 1000), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return sameDay(d, new Date()) ? t : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${t}` };
// the one calm line where a lineup would have been (never a blank box)
const lineupWait = e => `<p class="md-calm" role="status">${e.state === 'pre' ? 'Lineups appear about an hour before kick-off.' : 'No lineups were published for this match.'}</p>`;
function fmUnavailable(t){
  const u = t?.unavailable || []; if (!u.length) return '';
  return `<small style="display:block;margin-top:6px;color:var(--muted)">Out: ${u.map(x => `${esc(x.name)}${x.expectedReturn && x.expectedReturn !== 'Unknown' ? ` (${esc(x.expectedReturn)})` : ''}`).join(', ')}</small>`;
}
function matchFMBlock(e){
  if (S.serverOK === false) return '';
  if (!e.fm) { e.fm = { loading: true };
    fmLineup(e.home.full || e.home.name, e.away.full || e.away.name, e.date).then(d => { e.fm = d }).catch(() => { e.fm = { error: true } })
      .finally(() => { if (S.sel === e.id && S.stack[S.stack.length-1]?.type === 'match' && ['lineups','pitch'].includes(S.tab)) renderSheet() }) }
  const f = e.fm;
  if (f.loading) return `<div class="skel" style="height:240px"></div>`;
  if (f.error || !f.home) {
    // FotMob has nothing (or is turning us away): the lineups ESPN sent with the match, when it has them, else one line
    const s = e.src !== 'fm' && S.sel === e.id ? S.summary : null;
    return (s?.rosters || []).some(r => r.roster?.length) ? lineupsPane(e, s) : lineupWait(e);
  }
  const label = FM_LABEL[f.type] || 'Lineup';
  const showSubs = e.src === 'fm' && e.state !== 'pre';
  return `<div class="sub-h" style="margin-top:0"><h5>${label}</h5><small>${f.type === 'predicted' ? 'Projected from team news' : f.type === 'lastStarting11' ? 'Predictions not out yet' : ''} · <a href="${esc(f.url)}" target="_blank" rel="noopener" style="color:inherit">FotMob ↗</a></small></div>
    ${f.stale ? `<p class="md-calm" role="status" data-fl-stale>FotMob isn’t answering right now, so this is the lineup from ${esc(fmWhen(f.stale))}.</p>` : ''}
    ${xiPitch(['home','away'].map(side => ({ side, col: side === 'home' ? e.hc : e.ac, name: f[side]?.name || e[side].name, formation: f[side]?.formation, players: xiFromFM(f[side], e[side].full || e[side].name, e) })), label)}
    <div class="bench lu">${['home','away'].map(side => { const t = f[side]; if (!t) return '<div></div>';
      const club = e[side].full || e[side].name;
      const row = p => luRow({ name: p.name, number: p.number, club, photo: p.id ? FMP(p.id) : '', sub: [p.country, p.age ? p.age + ' yrs' : ''].filter(Boolean).join(' · '),
        rating: showSubs && p.id ? findMatchPlayer(e.pstats, { fmId: p.id })?.rating : null, attrs: `data-pname="${esc(p.name)}"${p.id ? ` data-fmp="${esc(p.id)}"` : ''}` });
      return `<div><div class="head"><i style="background:var(--cmp-${side === 'home' ? 'h' : 'a'},${side === 'home' ? e.hc : e.ac})"></i>${esc(t.name)}<small>${esc(t.formation || '')}</small></div>
        ${showSubs && t.subs?.length ? `<h5>Substitutes</h5>${t.subs.map(row).join('')}` : ''}
        ${t.coach ? `<p class="lu-coach"><span>Manager</span>${esc(t.coach)}</p>` : ''}${fmUnavailable(t)}</div>` }).join('')}</div>`;
}
function teamFMBlock(v){
  const next = v.data.fixtures[0]; if (!next || S.serverOK === false) return '';
  const x = resultFor(next, v.id); if (!x) return '';
  if (!v.fm) { v.fm = { loading: true };
    const home = x.home ? v.data.team.displayName : x.op.team.displayName, away = x.home ? x.op.team.displayName : v.data.team.displayName;
    fmLineup(home, away, new Date(next.date)).then(d => { v.fm = d }).catch(() => { v.fm = { error: true } }).finally(() => { if (S.stack[S.stack.length-1] === v) renderSheet() }) }
  const f = v.fm; if (f.loading) return `<div class="skel" style="height:220px;margin-top:16px"></div>`;
  const t = f.home && teamSim(f.home.name, v.data.team.displayName) >= teamSim(f.away?.name, v.data.team.displayName) ? f.home : f.away;
  if (f.error || !t?.starters?.length) return '';
  const club = v.data.team.displayName;
  return `<div class="sub-h"><h5>${FM_LABEL[f.type] || 'Lineup'} · ${esc(t.formation || '')}</h5><small>${f.type === 'predicted' ? 'Projected from team news' : 'Predictions not out yet'} · <a href="${esc(f.url)}" target="_blank" rel="noopener" style="color:inherit">FotMob ↗</a></small></div>
    ${xiPitch([{ side: 'home', col: v.color, name: club, formation: t.formation, players: xiFromFM(t, club).map(p => ({ ...p, photo: p.photo || tmMatch(v.tm, p.name)?.photo, warn: !!tmMatch(v.tm, p.name)?.status })) }], `${club} ${FM_LABEL[f.type] || 'lineup'}`)}
    <div class="lu lu-one">${t.starters.map(p => luRow({ name: p.name, number: p.number, club, photo: p.id ? FMP(p.id) : tmMatch(v.tm, p.name)?.photo, sub: [p.country, p.age ? p.age + ' yrs' : ''].filter(Boolean).join(' · '),
      ev: p.value ? `<span class="lu-val">${eur(p.value)}</span>` : '', attrs: `data-pname="${esc(p.name)}"` })).join('')}</div>${fmUnavailable(t)}`;
}

/* ---------- transfer market page ---------- */
// A full screen of its own (replaces the match list). Three sources: the live "latest transfers" feed,
// every transfer made on a chosen day, and the record signings of a transfer window.
S.page = 'matches';
S.mk = { mode: 'latest', day: isoDay(new Date()), season: seasonOf(new Date(), 'eng.1'), items: [], ids: new Set(), newIds: new Set(),
  pages: 0, loaded: 0, loading: false, sort: 'date', type: 'all', pos: 'all', age: 'any', minFee: 0, league: '', q: '', show: 150, at: null, err: null };
const POS_GROUP = p => /goal/i.test(p) ? 'G' : /back|defen/i.test(p) ? 'D' : /midfield/i.test(p) ? 'M' : p ? 'F' : '';
const kindOf = t => /loan/i.test(t.fee) ? 'loan' : /free/i.test(t.fee) ? 'free' : t.feeValue ? 'paid' : 'other';
function openMarket(){
  S.page = 'transfers'; hideResults(); closeDatePanel();
  S.stack = []; S.sel = null;
  $('sheet').classList.remove('open');
  render(); window.scrollTo({ top: 0 });
  if (!S.mk.items.length && !S.mk.loading) loadMarket();
}
function leaveMarket(){
  if (S.page === 'picks') { S.page = 'matches'; return }
  if (S.page !== 'transfers') return; S.page = 'matches'; S.stack = []; $('sheet').innerHTML = emptySheet(); }
function emptySheet(){ return `<div class="sheet-empty"><svg viewBox="0 0 105 68"><rect width="105" height="68" rx="3" fill="var(--pitch)"/><g fill="none" stroke="var(--chalk)" stroke-width=".6"><rect x="2" y="2" width="101" height="64"/><path d="M52.5 2v64"/><circle cx="52.5" cy="34" r="9"/><rect x="2" y="15" width="16" height="38"/><rect x="87" y="15" width="16" height="38"/></g></svg><strong>Pick a match</strong>Tap any fixture to open its pitch view, live stats, momentum and lineups.</div>` }
function feedUrl(page){ const m = S.mk; return m.mode === 'day' ? `/api/tm/transfers/feed?kind=day&day=${m.day}&page=${page}` : `/api/tm/transfers/feed?kind=latest&page=${page}` }
function fromRecord(t, season){ return { id: `r${season}-${t.tmId}`, tmId: t.tmId, name: t.name, photo: t.photo, position: t.position, age: t.age, nationality: t.nationality,
  from: {}, to: { name: t.club, id: t.clubId, league: t.league }, date: '', marketValue: '', marketValueValue: null, fee: t.fee, feeValue: t.feeValue } }
function addItems(list, markNew){
  let n = 0;
  for (const t of list) { if (S.mk.ids.has(t.id)) continue; S.mk.ids.add(t.id); S.mk.items.push(t); if (markNew) { S.mk.newIds.add(t.id); n++ } }
  return n;
}
async function loadMarket(){
  const m = S.mk, seq = (m.seq = (m.seq || 0) + 1);
  Object.assign(m, { items: [], ids: new Set(), newIds: new Set(), pages: 0, loaded: 0, loading: true, err: null, show: 150 });
  renderMarket();
  try {
    if (m.mode === 'records') {
      const res = await Promise.allSettled([1, 2, 3, 4].map(p => cjT(`/api/tm/transfers/top?season=${m.season}&page=${p}`, 3600e3)));
      if (seq !== m.seq) return;
      res.forEach(r => r.status === 'fulfilled' && addItems(r.value.transfers.map(t => fromRecord(t, m.season))));
      m.pages = m.loaded = 4;
      if (!m.items.length && res.every(r => r.status === 'rejected')) throw new Error('offline');
    } else {
      const first = await getJSON(feedUrl(1)); if (first.error) throw new Error(first.error);
      if (seq !== m.seq) return;
      S.serverOK = true; m.pages = first.pages; m.loaded = 1; addItems(first.transfers);
      renderMarket();
      // the live feed is short, so load it all; a single day can run to 40+ pages, so start with 8
      await loadMorePages(m.mode === 'latest' ? m.pages : Math.min(m.pages, 8), seq);
    }
    m.at = new Date();
  } catch (err) { if (seq === m.seq) { m.err = String(err.message || err); console.warn('transfers:', m.err) } }
  if (seq !== m.seq) return;
  m.loading = false; renderMarket();
}
async function loadMorePages(upto, seq = S.mk.seq){
  const m = S.mk, want = []; for (let p = m.loaded + 1; p <= upto; p++) want.push(p);
  m.loading = true;
  while (want.length) {
    const batch = want.splice(0, 4);
    const res = await Promise.allSettled(batch.map(p => getJSON(feedUrl(p))));
    if (seq !== m.seq) return;
    res.forEach(r => r.status === 'fulfilled' && !r.value.error && addItems(r.value.transfers));
    m.loaded = batch[batch.length - 1]; renderMarket();
  }
  m.loading = false; m.at = new Date(); renderMarket();
}
// check for new transfers every two minutes while the page is open
async function refreshMarket(){
  const m = S.mk;
  if (S.page !== 'transfers' || document.hidden || m.loading || m.mode === 'records') return;
  if (m.mode === 'day' && m.day !== isoDay(new Date())) return;
  try {
    const res = await Promise.allSettled([1, 2].map(p => getJSON(feedUrl(p) + `&t=${Date.now()}`)));
    let n = 0; res.forEach(r => r.status === 'fulfilled' && !r.value.error && (n += addItems(r.value.transfers, true)));
    m.at = new Date();
    if (n) {
      const msg = `${n} new transfer${n > 1 ? 's' : ''}`;
      $('announce').textContent = msg;
      const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<b>New</b><span>${msg}</span>`; t.onclick = () => { S.mk.sort = 'date'; renderMarket() };
      $('toasts').appendChild(t); setTimeout(() => t.remove(), 7000);
    }
    renderMarket();
  } catch (e) { window.flLog?.('index', e) }
}
flSchedule.every('soccer:transfers', 120000, refreshMarket);

function marketFiltered(){
  const m = S.mk, q = normName(m.q);
  const ageOk = a => m.age === 'any' ? true : a == null ? false : m.age === 'u21' ? a <= 21 : m.age === 'u23' ? a <= 23 : m.age === 'u25' ? a <= 25 : m.age === 'o30' ? a >= 30 : true;
  let list = m.items.filter(t => (m.type === 'all' || kindOf(t) === m.type) && (m.pos === 'all' || POS_GROUP(t.position) === m.pos) && ageOk(t.age)
    && (!m.minFee || (t.feeValue || 0) >= m.minFee) && (!m.league || t.to?.league === m.league || t.from?.league === m.league)
    && (!q || normName(`${t.name} ${t.from?.name || ''} ${t.to?.name || ''}`).includes(q)));
  const by = { fee: (a, b) => (b.feeValue || 0) - (a.feeValue || 0), value: (a, b) => (b.marketValueValue || 0) - (a.marketValueValue || 0),
    'age-asc': (a, b) => (a.age ?? 99) - (b.age ?? 99), 'age-desc': (a, b) => (b.age ?? 0) - (a.age ?? 0), name: (a, b) => a.name.localeCompare(b.name),
    date: (a, b) => (b.date || '').localeCompare(a.date || '') || (S.mk.newIds.has(b.id) - S.mk.newIds.has(a.id)) };
  return list.sort(by[m.sort] || by.date);
}
const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(label)}</option>`;
function clubCell(c){
  if (!c?.name) return '<span class="mk-club"><span>–</span></span>';
  return `<span class="mk-club">${c.id ? `<img src="https://img.a.transfermarkt.technology/wappen/tiny/${esc(c.id)}.png" alt="" loading="lazy">` : '<i class="nocrest"></i>'}<span>${esc(c.name)}<small>${esc(c.league || c.country || '')}</small></span></span>`;
}
function marketRow(t){
  const k = kindOf(t);
  return `<button class="mk-row${S.mk.newIds.has(t.id) ? ' new' : ''}" data-pname="${esc(t.name)}" role="listitem" style="--fv:${t.feeValue || 0}"
    aria-label="${esc(`${t.name}, ${t.age ? t.age + ', ' : ''}${t.position}. From ${t.from?.name || 'unknown'} to ${t.to?.name || 'unknown'}. ${t.fee || 'Fee unknown'}${t.date ? ', ' + t.date : ''}`)}">
    ${face(t.name, t.to?.name, t.photo)}
    <span class="nm"><span>${esc(t.name)}${S.mk.newIds.has(t.id) ? ' <em class="newtag">New</em>' : ''}</span><small>${esc([t.position, t.age ? t.age + ' yrs' : '', t.nationality.join(' / ')].filter(Boolean).join(' · '))}</small></span>
    <span class="mk-move">${t.from?.name ? clubCell(t.from) + '<span class="arrow" aria-hidden="true">→</span>' : ''}${clubCell(t.to)}</span>
    <span class="mk-fee"><span class="fee ${k === 'paid' ? 'paid' : k}">${esc(t.fee && t.fee !== '-' ? t.fee : '–')}</span><small>${t.marketValue && t.marketValue !== '-' ? 'MV ' + esc(t.marketValue) : ''}${t.date ? `${t.marketValue && t.marketValue !== '-' ? ' · ' : ''}${day(t.date) > new Date() ? 'Agreed for ' : ''}${esc(day(t.date).toLocaleDateString([], {day:'numeric', month:'short', year: day(t.date).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined}))}` : ''}</small></span></button>`;
}
// the three biggest deals on show, as headline cards above the list
function marketHeadlines(list){
  const top = list.filter(t => t.feeValue > 0).sort((a, b) => b.feeValue - a.feeValue).slice(0, 3); if (top.length < 3) return '';
  const crest = c => c?.id ? `<img src="https://img.a.transfermarkt.technology/wappen/head/${esc(c.id)}.png" alt="" loading="lazy">` : '<i class="nocrest"></i>';
  return `<div class="mk-heads" aria-label="Biggest deals shown">${top.map((t, i) => `<button class="mk-head h${i + 1}" data-pname="${esc(t.name)}" aria-label="${esc(`${t.name}, ${t.from?.name || 'unknown'} to ${t.to?.name || 'unknown'}, ${t.fee}`)}">
      <span class="mk-hn num">${i + 1}</span><span class="mk-hf">${face(t.name, t.to?.name, t.photo)}</span>
      <strong>${esc(t.name)}</strong><small>${esc([t.position, t.age ? t.age + ' yrs' : ''].filter(Boolean).join(' · '))}</small>
      <span class="mk-hm">${crest(t.from)}<i aria-hidden="true"><s></s></i>${crest(t.to)}</span><small class="mk-hc">${esc(t.from?.name || '–')} to ${esc(t.to?.name || '–')}</small>
      <b class="num">${esc(eur(t.feeValue))}</b></button>`).join('')}</div>`;
}
function renderMarket(){
  const el = $('market'); if (!el || S.page !== 'transfers') return;
  const m = S.mk, list = marketFiltered();
  const leagues = [...new Set(m.items.flatMap(t => [t.to?.league, t.from?.league]).filter(Boolean))].sort();
  const sum = list.reduce((a, t) => a + (t.feeValue || 0), 0), paid = list.filter(t => t.feeValue);
  const biggest = paid.reduce((a, t) => !a || t.feeValue > a.feeValue ? t : a, null);
  const ages = list.map(t => t.age).filter(Boolean);
  const focusId = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  const sourceBar = m.mode === 'day'
    ? `<div class="mk-src"><button class="dnav" data-act="mkday" data-to="-1" aria-label="Previous day">${flIcon('left', 16)}</button><label class="cal-pick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><b>${esc(day(m.day).toLocaleDateString([], {weekday:'short', day:'numeric', month:'short', year:'numeric'}))}</b><input type="date" id="mkDay" value="${m.day}" min="2001-01-01" max="${isoDay(new Date())}" aria-label="Show every transfer on this date"></label><button class="dnav" data-act="mkday" data-to="1" aria-label="Next day">${flIcon('right', 16)}</button></div>`
    : m.mode === 'records' ? `<div class="mk-src">${seasonSelect('mkSeason', m.season, 'eng.1', 'Transfer window')}</div>`
    : `<div class="mk-src"><span class="pill live">Live</span><span class="mk-upd">${m.at ? `Updated ${m.at.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})} · checks every 2 minutes` : 'Loading the latest moves…'}</span></div>`;
  el.innerHTML = `<div class="livebar"><h2>Transfer market</h2><span class="count">${list.length} of ${m.items.length} shown</span></div>
    <div class="seg mk-modes" role="tablist" aria-label="Which transfers">${[['latest','Latest'],['day','Every transfer by day'],['records','Record signings']].map(([k,l]) => `<button role="tab" aria-selected="${m.mode===k}" class="${m.mode===k?'on':''}" data-act="mkmode" data-to="${k}">${l}</button>`).join('')}</div>
    ${sourceBar}
    <div class="mk-filters" role="group" aria-label="Sort and filter">
      <label class="mk-q"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="mkQ" type="search" placeholder="Player or club" value="${esc(m.q)}" aria-label="Filter by player or club"></label>
      <label class="season"><span>Sort</span><select id="mkSort">${opt('date','Newest first',m.sort)}${opt('fee','Highest fee',m.sort)}${opt('value','Highest market value',m.sort)}${opt('age-asc','Youngest first',m.sort)}${opt('age-desc','Oldest first',m.sort)}${opt('name','Name A–Z',m.sort)}</select></label>
      <label class="season"><span>Type</span><select id="mkType">${opt('all','All moves',m.type)}${opt('paid','With a fee',m.type)}${opt('loan','Loans',m.type)}${opt('free','Free transfers',m.type)}${opt('other','Other (end of loan, retired…)',m.type)}</select></label>
      <label class="season"><span>Position</span><select id="mkPos">${opt('all','Any',m.pos)}${opt('G','Goalkeepers',m.pos)}${opt('D','Defenders',m.pos)}${opt('M','Midfielders',m.pos)}${opt('F','Forwards',m.pos)}</select></label>
      <label class="season"><span>Age</span><select id="mkAge">${opt('any','Any',m.age)}${opt('u21','21 and under',m.age)}${opt('u23','23 and under',m.age)}${opt('u25','25 and under',m.age)}${opt('o30','30 and over',m.age)}</select></label>
      <label class="season"><span>Fee</span><select id="mkFee">${[[0,'Any'],[1e6,'€1m+'],[5e6,'€5m+'],[1e7,'€10m+'],[2.5e7,'€25m+'],[5e7,'€50m+']].map(([v,l]) => opt(v,l,m.minFee)).join('')}</select></label>
      <label class="season"><span>League</span><select id="mkLeague">${opt('','All leagues',m.league)}${leagues.map(l => opt(l,l,m.league)).join('')}</select></label>
    </div>
    <div class="tiles mk-tiles"><div class="tile"><b class="num">${list.length}</b><span>Moves</span></div><div class="tile"><b class="num">${eur(sum)}</b><span>Total fees</span></div>
      <div class="tile"><b class="num">${biggest ? eur(biggest.feeValue) : '–'}</b><span>${biggest ? 'Biggest · ' + esc(biggest.name) : 'Biggest fee'}</span></div><div class="tile"><b class="num">${ages.length ? (ages.reduce((a,b)=>a+b,0)/ages.length).toFixed(1) : '–'}</b><span>Average age</span></div></div>
    ${m.err && !m.items.length ? (S.serverOK === false || /offline|Failed/.test(m.err) ? serverNote('values') : `<div class="note" role="status">Transfers didn’t load. Try again in a few minutes.</div>`) : ''}
    ${marketHeadlines(list)}
    <div class="mk-list" role="list" aria-label="Transfers" style="--top:${Math.max(1, ...list.map(t => t.feeValue || 0))}">${list.slice(0, m.show).map(marketRow).join('') || (m.loading ? '<div class="skel" style="height:64px"></div><div class="skel" style="height:64px;margin-top:6px"></div>' : flKit.empty({ icon: 'filter', title: 'No transfers', body: 'Nothing matches these filters. Try widening them.' }))}</div>
    <div class="pager">${list.length > m.show ? `<button class="btn ghost" data-act="mkshow">Show ${Math.min(150, list.length - m.show)} more</button>` : ''}
      ${m.mode === 'day' && m.loaded < m.pages ? `<button class="btn" data-act="mkall" ${m.loading ? 'disabled' : ''}>${m.loading ? `Loading page ${m.loaded} of ${m.pages}…` : `Load every transfer that day (${m.pages - m.loaded} more pages)`}</button>` : ''}</div>
    <p class="srcnote">Transfers from Transfermarkt. ${m.mode === 'latest' ? 'The latest list holds the most recent 100 moves and refreshes itself; new ones are marked.' : m.mode === 'day' ? 'Shows every registered move on the chosen day, including loans, free transfers and returning loanees.' : 'The 100 biggest fees of the window.'} Tap a player for their profile, value and full transfer history.</p>`;
  if (focusId && $(focusId)) { $(focusId).focus(); if (focusId === 'mkQ' && caret != null) $(focusId).setSelectionRange(caret, caret) }
  if (!S.stack.length) $('sheet').innerHTML = marketSummary(list);
}
function marketSummary(list){
  const agg = (key) => { const mp = new Map(); for (const t of list) { const c = t[key]; if (!c?.name || !t.feeValue) continue; const o = mp.get(c.name) || { name: c.name, id: c.id, sum: 0, n: 0 }; o.sum += t.feeValue; o.n++; mp.set(c.name, o) } return [...mp.values()].sort((a, b) => b.sum - a.sum).slice(0, 8) };
  const lg = new Map(); for (const t of list) if (t.feeValue && t.to?.league) lg.set(t.to.league, (lg.get(t.to.league) || 0) + t.feeValue);
  const leagues = [...lg].sort((a, b) => b[1] - a[1]).slice(0, 6), top = leagues[0]?.[1] || 1;
  const rows = (arr, verb) => arr.length ? arr.map(c => `<div class="mk-agg">${c.id ? `<img src="https://img.a.transfermarkt.technology/wappen/tiny/${esc(c.id)}.png" alt="">` : '<i class="nocrest"></i>'}<span>${esc(c.name)}<small>${c.n} ${verb}</small></span><b class="num">${eur(c.sum)}</b></div>`).join('') : '<p class="note" style="text-align:left;padding:4px 0">No fees in this selection.</p>';
  return `<div class="sheet-body"><div class="hero solo" style="--tc:var(--accent)"><div class="thead"><div><h3>Market summary</h3><p>For the transfers currently shown on the left. Change the filters to update it.</p></div></div></div>
    <div class="pane"><h5>Biggest spenders</h5>${rows(agg('to'), 'bought')}
    <div class="sub-h"><h5>Biggest sellers</h5></div>${rows(agg('from'), 'sold')}
    ${leagues.length ? `<div class="sub-h"><h5>Spending by league</h5></div>${leagues.map(([l, v]) => `<div class="mk-lg"><span>${esc(l)}</span><span class="bar"><i style="width:${v / top * 100}%"></i></span><b class="num">${eur(v)}</b></div>`).join('')}` : ''}</div></div>`;
}
function closeDatePanel(){ if (S.dateOpen) { S.dateOpen = false; store.set('fl.dateOpen', false); renderDates() } }

/* ---------- league page: table, top scorers, assists, Kalshi winner odds ---------- */
const KXF = {
  'eng.1': [['KXPREMIERLEAGUE','Champion'],['KXEPLTOP4','Top 4 finish'],['KXEPLRELEGATION','Relegated']],
  'esp.1': [['KXLALIGA','Champion'],['KXLALIGATOP4','Top 4 finish'],['KXLALIGARELEGATION','Relegated']],
  'ita.1': [['KXSERIEA','Champion'],['KXSERIEATOP4','Top 4 finish'],['KXSERIEARELEGATION','Relegated']],
  'ger.1': [['KXBUNDESLIGA','Champion'],['KXBUNDESLIGATOP4','Top 4 finish'],['KXBUNDESLIGARELEGATION','Relegated']],
  'fra.1': [['KXLIGUE1','Champion'],['KXLIGUE1TOP4','Top 4 finish'],['KXLIGUE1RELEGATION','Relegated']],
  'por.1': [['KXLIGAPORTUGAL','Champion']], 'ned.1': [['KXEREDIVISIE','Champion']], 'tur.1': [['KXSUPERLIG','Champion']],
  'eng.2': [['KXEFLCHAMPIONSHIP','Champion'],['KXEFLPROMO','Promoted']],
  'uefa.champions': [['KXUCL','Winner'],['KXUCLFINALIST','Reach the final']], 'uefa.europa': [['KXUEL','Winner']],
  'eng.fa': [['KXFACUP','Winner']], 'eng.league_cup': [['KXEFLCUP','Winner']], 'esp.copa_del_rey': [['KXCOPADELREY','Winner']],
  'usa.1': [['KXMLSCUP','MLS Cup winner']], 'mex.1': [['KXLIGAMX','Champion']], 'conmebol.libertadores': [['KXCONMEBOLLIB','Winner']],
  'bra.1': [['KXBRASILEIROTOP','Champion']], 'fifa.world': [['KXMENWORLDCUP','Winner'],['KXWC','Winner']], 'fifa.cwc': [['KXCLUBWC','Winner']],
  'uefa.euro': [['KXUEFAEURO','Winner']], 'conmebol.america': [['KXCOPAAMERICA','Winner']],
};
// futures trade thinly: a stale last price can sit far above the best offer, so never show more than the ask
function fprice(m){ const b = +m.yes_bid_dollars || 0, a = +m.yes_ask_dollars || 0, l = +m.last_price_dollars || 0;
  return b > 0 && a > 0 ? (a + b) / 2 : a > 0 ? Math.min(l || a, a) : l || b }
function openLeague(slug, show){
  if (!LG[slug] || slug === 'all' || S.sport !== 'soccer') return;
  S.sel = null; S.summary = null;
  document.querySelectorAll('.m.sel,.ftr.sel,.tk.sel').forEach(x => x.classList.remove('sel'));
  S.stack = [{ type: 'league', id: slug, tab: 'table', season: seasonOf(new Date(), slug) }];
  renderSheet();
  if (show) $('sheet').classList.add('open');
  $('sheet').querySelector('.sheet-body')?.scrollTo(0, 0);
}
const STAGE = new Set(['team', 'fmteam', 'player', 'tc', 'match', 'fbgame', 'bbgame', 'hkgame', 'bsbgame']);
// a game in another sport opens as a full page with its own address, #/match/<sport>/<id>, the same as a soccer match
const GAME_SPORT = { fbgame: 'football', bbgame: 'basketball', hkgame: 'hockey', bsbgame: 'baseball' };
// Team, player and transfer-centre pages take the whole stage; matches and a league beside its fixtures stay as a side panel.
function syncStage(){
  const v = S.stack[S.stack.length - 1], sh = document.querySelector('.shell'), auto = !!v && (STAGE.has(v.type) || !!v.full) && matchMedia('(min-width:821px)').matches;   // v.full: a league table opened from the Tables button
  // a game opened from a long schedule takes over the page; closing it puts the reader back where they were in the list
  const was = sh.classList.contains('stage'), will = (!!S.big || auto) && !!v;
  if (!was && will) S.listY = window.scrollY;
  if (was && !will && S.listY != null) { const y = S.listY; S.listY = null; requestAnimationFrame(() => window.scrollTo({ top: y })) }
  sh.classList.toggle('sheet-wide', !!S.big || auto); sh.classList.toggle('stage', (!!S.big || auto) && !!v); sh.classList.toggle('stage-match', auto && v.type === 'match'); sh.classList.toggle('stage-auto', auto);
  const gs = v && GAME_SPORT[v.type];
  sh.classList.toggle('stage-game', auto && !!gs);
  if (gs) { window.flRoutes?.matchShown?.(gs, v.id); S.gameAddr = true } else if (!v && S.gameAddr) { S.gameAddr = false; window.flRoutes?.matchClosed?.() }
  window.flRoutes?.sheetShown?.(v);   // a player's page gets its own address, #/player/<league>/<name>-<id> (routes.js)
}
function setBig(on){
  S.big = on; syncStage();
  if (S.stack.length || S.sel) renderSheet();
  if (on) window.scrollTo({ top: 0 });
}
// The site's one spoken-status line is read once and then emptied, so an old message ("Following Arsenal", a goal) never
// sits in the page for a screen reader to find later on Parlays or Members. Changing page empties it at once.
(() => { const a = $('announce'); if (!a) return; let t = 0;
  new MutationObserver(() => { clearTimeout(t); if (a.textContent) t = setTimeout(() => { a.textContent = '' }, 7000) }).observe(a, { childList: true, characterData: true, subtree: true });
  document.addEventListener('fl:page', () => { clearTimeout(t); a.textContent = '' }) })();
// Closing a match, a player, a team or any other panel says nothing: focus going back to where the reader was is the
// signal. Only a match that has gone away is announced ("This match is no longer available"), see select().
function closeSheet(quiet){
  const leagueRoot = S.stack.length === 1 && S.stack[0].type === 'league';
  window.flRoutes?.playerClosed?.();
  if (window.flRoutes?.isGame?.(S.stack[0]?.type)) window.flRoutes.matchClosed();   // #/match/…: back to where it was opened from
  if (S.big) setBig(false);
  S.sel = null; S.summary = null;
  document.querySelectorAll('.m.sel,.ftr.sel,.tk.sel').forEach(x => x.classList.remove('sel'));
  $('sheet').classList.remove('open');
  if (S.page === 'transfers') { S.stack = []; syncStage(); $('sheet').innerHTML = marketSummary(marketFiltered()); return }
  // closing a match inside a league goes back to that league; closing the league page itself empties the panel
  if (!leagueRoot && S.sport === 'soccer' && scopeLeague() && matchMedia('(min-width:821px)').matches) return openLeague(scopeLeague());
  S.stack = []; syncStage(); $('sheet').innerHTML = emptySheet();
}
function leagueData(v){
  const key = `${v.id}|${v.season}`;
  if (v.key !== key) {
    v.key = key; v.table = null; v.leaders = null;
    cj(`${BASE2}/${v.id}/standings?season=${v.season}`).then(d => { v.table = d }).catch(() => { v.table = { error: true } }).finally(() => S.stack[0] === v && renderSheet());
    cj(`${BASE}/${v.id}/statistics?season=${v.season}`).then(d => { v.leaders = d }).catch(() => { v.leaders = { error: true } }).finally(() => S.stack[0] === v && renderSheet());
  }
  if (!v.fut && KXF[v.id]) loadFutures(v);
}
async function loadFutures(v){
  v.fut = v.fut || { loading: true };
  const res = await Promise.allSettled(KXF[v.id].map(([s, label]) => cjT(`/api/kalshi/events?series_ticker=${s}&status=open&with_nested_markets=true&limit=5`, 30000)
    .then(d => ({ label, s, ev: (d.events || []).sort((a, b) => (b.markets?.length || 0) - (a.markets?.length || 0))[0] }))));
  if (res.every(r => r.status === 'rejected')) { v.fut = { offline: true }; return S.stack[0] === v && renderSheet() }
  S.serverOK = true;
  const groups = [];
  for (const r of res) { if (r.status !== 'fulfilled' || !r.value.ev) continue;
    const rows = (r.value.ev.markets || []).map(m => ({ name: m.yes_sub_title || m.title, p: fprice(m), prev: +m.previous_price_dollars || null, vol: +m.volume_fp || 0 }))
      .filter(x => x.name && x.p > 0).sort((a, b) => b.p - a.p);
    if (rows.length) groups.push({ label: r.value.label, title: r.value.ev.title, rows, series: r.value.s }) }
  v.fut = { groups, at: new Date() };
  if (S.stack[0] === v) renderSheet();
}
// outright odds while that tab is open: once a minute (they are not live prices)
flSchedule.every('soccer:futures', 60000, () => { const v = S.stack[S.stack.length-1]; if (v?.type === 'league' && v.tab === 'odds' && v.fut && !v.fut.loading) loadFutures(v) });

function fmLeadersPane(v){
  if (S.serverOK === false) return `<div class="note">ESPN has no player stats for this competition and season.</div>`;
  if (v.season !== seasonOf(new Date(), v.id)) return `<div class="note">Player stats for past seasons of this competition aren't available.</div>`;
  if (!v.fmLeaders) { v.fmLeaders = { loading: true };
    cjT(`/api/fm/leaders?slug=${encodeURIComponent(v.id)}&name=${encodeURIComponent(LG[v.id].name)}`, 30 * 60e3).then(d => { v.fmLeaders = d }).catch(() => { v.fmLeaders = { error: true } })
      .finally(() => { if (S.stack[0] === v) renderSheet() }) }
  const f = v.fmLeaders; if (f.loading) return `<div class="skel" style="height:320px"></div>`;
  const rows = f[v.tab === 'scorers' ? 'goals' : 'assists'] || [];
  if (f.error || !rows.length) return `<div class="note">No player stats are published for this competition yet.</div>`;
  return leadersHTML(rows.map(r => ({ attr: `data-pname="${esc(r.name)}"`, name: r.name, team: r.team || '', logo: r.teamId ? `https://images.fotmob.com/image_resources/logo/teamlogo/${r.teamId}.png` : '', face: face(r.name, r.team, r.photo), matches: r.matches, value: Math.round(r.value) })), v.tab === 'scorers' ? 'goals' : 'assists') + `
    <p class="srcnote">From <a href="https://www.fotmob.com" target="_blank" rel="noopener">FotMob</a>; ESPN doesn't publish player stats for ${esc(LG[v.id].name)}.</p>`;
}
// The league table as a board: sortable columns, a won-drawn-lost strip and a points bar for every side, with the
// headline numbers of the season pulled out above it.
function leagueRows(g){
  const val = (x, n) => { const s = (x.stats || []).find(s => s.name === n || s.type === n); return s ? +s.value || 0 : 0 };
  return g.standings.entries.map((x, i) => { const r = { x, t: x.team || {}, rank: val(x, 'rank') || i + 1, gp: val(x, 'gamesPlayed'), w: val(x, 'wins'), d: val(x, 'ties'), l: val(x, 'losses'), gf: val(x, 'pointsFor'), ga: val(x, 'pointsAgainst'), pts: val(x, 'points') };
    r.gd = r.gf - r.ga; r.ppg = r.gp ? r.pts / r.gp : 0; return r });
}
function leagueDash(rows){
  const by = rows.slice().sort((a, b) => a.rank - b.rank), played = rows.filter(r => r.gp); if (by.length < 3 || !played.length) return '';
  const games = rows.reduce((a, r) => a + r.gp, 0) / 2, goals = rows.reduce((a, r) => a + r.gf, 0);
  const att = played.slice().sort((a, b) => b.gf / b.gp - a.gf / a.gp)[0], def = played.slice().sort((a, b) => a.ga / a.gp - b.ga / b.gp)[0], gap = by[0].pts - by[1].pts;
  const crest = r => r.t.logos?.[0]?.href ? `<img src="${esc(r.t.logos[0].href)}" alt="">` : '';
  const nm = r => esc(r.t.shortDisplayName || r.t.displayName || '');
  return `<div class="lg-dash"><div class="lgd lead">${crest(by[0])}<span>Leaders</span><b>${nm(by[0])}</b><small>${gap > 0 ? `${gap} point${gap === 1 ? '' : 's'} clear of ${nm(by[1])}` : `level on points with ${nm(by[1])}`}</small></div>
    <div class="lgd"><span>Goals a game</span><b class="num">${games ? (goals / games).toFixed(2) : '–'}</b><small>${goals} in ${Math.round(games)} matches</small></div>
    <div class="lgd">${crest(att)}<span>Best attack</span><b>${nm(att)}</b><small>${(att.gf / att.gp).toFixed(2)} scored a game</small></div>
    <div class="lgd">${crest(def)}<span>Best defence</span><b>${nm(def)}</b><small>${(def.ga / def.gp).toFixed(2)} conceded a game</small></div></div>`;
}
const LT_COLS = [['gp', 'P', 'Played'], ['w', 'W', 'Won'], ['d', 'D', 'Drawn'], ['l', 'L', 'Lost'], ['gf', 'GF', 'Goals for'], ['ga', 'GA', 'Goals against'], ['gd', 'GD', 'Goal difference'], ['ppg', 'PPG', 'Points per game'], ['pts', 'Pts', 'Points']];
function leagueTableRich(v, groups){
  const sort = v.sort || 'rank', notes = new Map();
  return groups.map((g, gi) => { const rows = leagueRows(g), max = Math.max(1, ...rows.map(r => r.pts));
    rows.sort((a, b) => sort === 'rank' ? a.rank - b.rank : sort === 'ga' || sort === 'l' ? a[sort] - b[sort] || a.rank - b.rank : b[sort] - a[sort] || a.rank - b.rank);
    return `${groups.length > 1 ? `<div class="grp-name">${esc(g.name || '')}</div>` : leagueDash(rows)}
      <div class="lt" role="table" aria-label="League table"><div class="lt-h" role="row"><button data-act="lgsort" data-to="rank" class="${sort === 'rank' ? 'on' : ''}" title="League order">#</button><span>Team</span><span class="lt-wdl-h">Record</span>
        ${LT_COLS.map(([k, l, t]) => `<button data-act="lgsort" data-to="${k}" class="c-${k}${sort === k ? ' on' : ''}" title="Sort by ${t.toLowerCase()}">${l}</button>`).join('')}</div>
      ${rows.map((r, i) => { const t = r.t, id = t.id, n = r.x.note; if (n) notes.set(n.description, n.color);
        return `<button class="lt-r${isFav(id) ? ' fav' : ''}" role="row" data-team="${esc(id || '')}" data-lg="${esc(v.id)}" style="--zc:${esc(n?.color || 'transparent')};--i:${i}" aria-label="${esc(`${r.rank}. ${t.displayName}, ${r.pts} points from ${r.gp} games`)}">
          <b class="num lt-rk">${r.rank}</b><span class="lt-t">${t.logos?.[0]?.href ? `<img src="${esc(t.logos[0].href)}" alt="" loading="lazy">` : ''}<span>${esc(t.shortDisplayName || t.displayName || '')}</span></span>
          <span class="lt-wdl" data-tip="${r.w} won · ${r.d} drawn · ${r.l} lost">${r.gp ? `<i class="w" style="flex-grow:${r.w}"></i><i class="d" style="flex-grow:${r.d}"></i><i class="l" style="flex-grow:${r.l}"></i>` : ''}</span>
          ${LT_COLS.slice(0, -1).map(([k]) => `<span class="num c-${k}${sort === k ? ' on' : ''}">${k === 'gd' && r.gd > 0 ? '+' : ''}${k === 'ppg' ? r.ppg.toFixed(2) : r[k]}</span>`).join('')}
          <span class="lt-pts"><i style="width:${(r.pts / max * 100).toFixed(1)}%"></i><b class="num">${r.pts}</b></span></button>` }).join('')}</div>` }).join('')
    + (notes.size ? `<div class="notes">${[...notes].map(([d, c]) => `<span><i style="background:${esc(c)}"></i>${esc(d)}</span>`).join('')}</div>` : '');
}
// Scorers and assists: a podium for the top three, then the chasing pack with a bar against the leader.
function leadersHTML(items, unit){
  const top = Math.max(1, +items[0]?.value || 1), pod = items.slice(0, 3), rest = items.slice(3);
  return `<div class="pod">${pod.map((r, i) => `<button class="pod-c p${i + 1}" ${r.attr} aria-label="${esc(`${i + 1}. ${r.name}, ${r.team}, ${r.value} ${unit}`)}">
      <i class="pod-n num">${i + 1}</i>${r.face}<strong>${esc(r.name)}</strong><small>${r.logo ? `<img src="${esc(r.logo)}" alt="">` : ''}${esc(r.team || '')}</small>
      <b class="num">${esc(r.value)}</b><span>${esc(unit)}${r.side ? ` · ${esc(r.side)}` : ''}</span></button>`).join('')}</div>
    ${rest.length ? `<ol class="leaders ld2" start="4">${rest.map((r, i) => `<li><button class="ldr" ${r.attr} aria-label="${esc(`${i + 4}. ${r.name}, ${r.team}, ${r.value} ${unit}`)}">
      <b class="rk num">${i + 4}</b>${r.face}<span class="nm"><span>${esc(r.name)}</span><small>${r.logo ? `<img src="${esc(r.logo)}" alt="">` : ''}${esc(r.team || '')}${r.matches ? ` · ${esc(r.matches)} matches` : ''}</small></span>
      <span class="ld-bar"><i style="width:${(r.value / top * 100).toFixed(1)}%"></i></span><span class="side-n">${esc(r.side || '')}</span><span class="big num">${esc(r.value)}</span></button></li>`).join('')}</ol>` : ''}`;
}
function leagueHero(v, back){
  const lg = LG[v.id];
  return `<div class="hero solo" style="--tc:var(--accent)">${topBar(back)}
    <div class="thead">${lg.logo ? `<img class="crest" src="${esc(lg.logo)}" alt="">` : ''}<div><h3>${esc(lg.name)}</h3>
      <p><span>${esc(lg.area)}</span><span>${esc(seasonName(v.season, v.id))} season</span></p></div></div>
    ${FM_SOURCE[v.id] ? '' : `<div class="tc-bar" style="margin:14px 0 0">${seasonSelect('lgSeason', v.season, v.id)}</div>`}</div>`;
}
function leagueTabs(v){ return [['table','Table'], ...(FM_SOURCE[v.id] ? [['fixtures','Fixtures']] : []), ['scorers','Top scorers'],['assists','Assists'], ...(KXF[v.id] ? [['odds','Winner odds']] : [])] }
function teamLogos(v){
  const m = new Map(); for (const g of (v.table?.children || [v.table]).filter(Boolean)) for (const x of g.standings?.entries || []) m.set(x.team?.displayName, { logo: x.team?.logos?.[0]?.href, id: x.team?.id });
  return m;
}
function leaguePane(v){
  leagueData(v);
  // FotMob has nothing and is resting: ESPN's table for the same league, when ESPN has one (it is asked for every league)
  const espnRows = d => !!d && !d.error && (d.children?.length ? d.children : d.standings ? [d] : []).some(g => g.standings?.entries?.length);
  const viaEspn = FM_SOURCE[v.id] && v.tab === 'table' && !S.fmLeague?.[v.id] && fmDown() && (!v.table || espnRows(v.table));
  if (FM_SOURCE[v.id] && !viaEspn && (v.tab === 'table' || v.tab === 'fixtures')) {
    const L = S.fmLeague?.[v.id];
    if (!L && fmDown()) return fmDownLine(v.tab === 'table' ? 'league table' : 'fixture list');
    if (!L) { loadFMDay(v.id).catch(() => {}).finally(() => S.stack[0] === v && renderSheet()); return `<div class="skel" style="height:320px"></div>` }
    if (v.tab === 'table') return fmTableHTML(L);
    const rounds = new Map(); for (const f of L.fixtures) { const k = f.round || '–'; if (!rounds.has(k)) rounds.set(k, []); rounds.get(k).push(f) }
    const nextRound = (L.fixtures.find(f => !f.finished && !f.cancelled) || {}).round;
    return (L.stale ? `<p class="md-calm" role="status" data-fl-stale>FotMob isn’t answering right now, so this is the fixture list from ${esc(fmWhen(L.stale))}. Scores since then are missing.</p>` : '') + [...rounds].map(([r, list]) => `<div class="sub-h" ${r === nextRound ? 'id="nextRound"' : ''}><h5>Round ${esc(r)}${r === nextRound ? ' · next' : ''}</h5><small>${esc(fmtDate(new Date(list[0].utc)))}</small></div>${list.map(f => fmFixtureRow(f)).join('')}`).join('')
      + `<p class="srcnote">All ${L.fixtures.length} fixtures of ${esc(L.season || '')}, from FotMob. Tap any match for its lineups, stats and timeline.</p>`;
  }
  if (v.tab === 'table') {
    const d = v.table; if (!d) return `<div class="skel" style="height:320px"></div>`;
    const groups = (d.children?.length ? d.children : d.standings ? [d] : []).filter(g => g.standings?.entries?.length);
    if (d.error) return window.flFeeds?.inline('League table unavailable right now.', 'data-lgtblretry') || '<div class="note">League table unavailable right now.</div>';
    if (!groups.length) return `<div class="note">No table for ${esc(seasonName(v.season, v.id))}. Cup competitions don't have one.</div>`;
    const fav = { home: { id: S.fav[0]?.id }, away: { id: S.fav[1]?.id } };
    return leagueTableRich(v, groups) + `<p class="srcnote">${viaEspn ? 'From ESPN while FotMob, our usual source for this league, isn’t answering. ' : ''}Tap a team for its page, or a column heading to re-order the table. Your followed teams are highlighted.</p>`;
  }
  if (v.tab === 'scorers' || v.tab === 'assists') {
    const d = v.leaders; if (!d) return `<div class="skel" style="height:320px"></div>`;
    const cat = (d.stats || []).find(c => c.name === (v.tab === 'scorers' ? 'goalsLeaders' : 'assistsLeaders'));
    if (d.error || !cat?.leaders?.length) return fmLeadersPane(v);
    return leadersHTML(cat.leaders.slice(0, 30).map(l => { const a = l.athlete || {}, t = a.team || {};
      const m = (l.shortDisplayValue || '').match(/M:\s*(\d+).*?G:\s*(\d+).*?A:\s*(\d+)/) || [];
      athleteNames.set(String(a.id), [a.displayName, t.displayName]);
      return { attr: `data-player="${esc(a.id)}"`, name: a.displayName, team: t.displayName || '', logo: t.logos?.[0]?.href, face: face(a.displayName, t.displayName, ''), matches: m[1],
        side: v.tab === 'scorers' ? (m[3] != null ? `${m[3]} assists` : '') : (m[2] != null ? `${m[2]} goals` : ''), value: Math.round(l.value) } }), v.tab === 'scorers' ? 'goals' : 'assists') + `
      <p class="srcnote">${v.tab === 'scorers' ? 'Goals' : 'Assists'} in ${esc(LG[v.id].name)} ${esc(seasonName(v.season, v.id))}, from ESPN.</p>`;
  }
  if (v.tab === 'odds') {
    const f = v.fut; if (!f || f.loading) return `<div class="skel" style="height:320px"></div>`;
    if (f.offline) return serverNote('odds');
    if (!f.groups.length) return `<div class="note">Kalshi has no open winner market for ${esc(LG[v.id].name)} right now.</div>`;
    const logos = teamLogos(v);
    const logoFor = name => { for (const [n, x] of logos) if (teamSim(n, name) >= .6) return x; return null };
    v.showAll ??= {};
    return f.groups.map(g => { const all = v.showAll[g.series], rows = all ? g.rows : g.rows.slice(0, 8), top = g.rows[0].p;
      return `<div class="sub-h"><h5>${esc(g.label)}</h5><small>${esc(g.title)}</small></div>
        <div class="futs">${rows.map((x, i) => { const lg = logoFor(x.name);
          return `<div class="fut${flashKey(g.series + x.name, x.p)}"><b class="rk num">${i + 1}</b>${lg?.logo ? `<img src="${esc(lg.logo)}" alt="">` : `<img src="${esc(imgTeam(x.name))}" alt="">`}
            <span class="nm">${lg?.id ? `<button class="linkbtn" data-team="${esc(lg.id)}" data-lg="${esc(v.id)}">${esc(x.name)}</button>` : esc(x.name)}</span>
            <span class="bar"><i style="width:${Math.max(2, x.p / top * 100)}%"></i></span>
            <span class="pv num">${x.p < .01 ? '<1' : pct(x.p)}% <small>${american(x.p)}</small> ${moveTag(x.p, x.prev)}</span></div>` }).join('')}</div>
        ${g.rows.length > 8 ? `<button class="btn ghost" style="margin-top:8px" data-act="futall" data-to="${esc(g.series)}">${all ? 'Show top 8' : `Show all ${g.rows.length}`}</button>` : ''}` }).join('')
      + `<p class="srcnote">Live prices from <a href="https://kalshi.com/sports/soccer" target="_blank" rel="noopener">Kalshi</a>; a price of 61¢ means the market gives a 61% chance. Updated ${f.at.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', second:'2-digit'})} and every 30 seconds while this tab is open. The arrows show the change over 24 hours.</p>`;
  }
}

/* ---------- profile & account ---------- */
// Accounts live in the local Floodlight server. Logged out, favourites stay in this browser as a guest.
S.me = null;
S.favPlayers = store.get('fl.favPlayers', []);
S.favLeagues = store.get('fl.favLeagues', []);
S.prof = { mode: 'login', edit: false, err: '', busy: false, addT: '', addP: '', resT: [], resP: [], del: false };
const COLORS = ['#E5383B', '#F4A62A', '#2BB673', '#2F6FED', '#A0522D', '#E2559B', '#14A3B8', '#5C677D'];
const initials = s => (s || '?').split(/[\s._]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
function avatarHTML(size = 'sm'){
  const me = S.me, col = me?.prefs?.color || COLORS[3];
  // a member's photo sits over their initials, which show if there is none or it fails to load
  const pic = me?.prefs?.photo ? `<img class="av-pic" src="/api/avatar?u=${encodeURIComponent(me.username)}&amp;v=${+me.prefs.photo}" alt="" decoding="async" onerror="this.remove()">` : '';
  return me ? `<span class="av ${size}${pic ? ' has-pic' : ''}" style="--av:${esc(col)}">${esc(initials(me.display))}${pic}</span>`
    : `<span class="av ${size} guest"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg></span>`;
}
function renderProfileBtn(){ const b = $('profileBtn'); if (!b) return; b.innerHTML = avatarHTML('sm'); b.setAttribute('aria-label', S.me ? `Your profile, ${S.me.display}` : 'Sign in or create a profile') }
async function api(path, body){
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin', cache: 'no-store' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`);
  return d;
}
function adoptUser(user){
  S.me = user; window.flAccess?.set(user);
  if (user) {
    const p = user.prefs || {};
    S.fav = p.favTeams || []; S.favPlayers = p.favPlayers || []; S.favLeagues = p.favLeagues || [];
    if (p.picks) { const local = store.get('fl.picks', []); const m = new Map(); [...local, ...p.picks].forEach(x => x?.id && m.set(x.id, x)); S.picks = [...m.values()]; store.set('fl.picks', S.picks) }
  }
  renderProfileBtn(); render(); if (!$('profile').hidden) renderProfile();
  document.dispatchEvent(new CustomEvent('fl:me'));
}
async function loadMe(){ try { const d = await api('/api/me'); S.meChecked = true; if (d.user) adoptUser(d.user); else document.dispatchEvent(new CustomEvent('fl:mechecked')) } catch (e) { window.flLog?.('index', e) } }
let saveT;
function savePrefs(){
  store.set('fl.fav', S.fav); store.set('fl.favPlayers', S.favPlayers); store.set('fl.favLeagues', S.favLeagues);
  if (!S.me) return;
  clearTimeout(saveT);
  saveT = setTimeout(() => api('/api/me/prefs', { favTeams: S.fav, favPlayers: S.favPlayers, favLeagues: S.favLeagues })
    .then(d => { S.me = d.user }).catch(() => toast("Couldn't save to your profile. Try again in a minute.")), 400);
}
function toast(msg){ const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<span>${esc(msg)}</span>`; $('toasts').appendChild(t); setTimeout(() => t.remove(), 5000) }
const unionBy = (a, b) => { const m = new Map(); [...a, ...b].forEach(x => x?.id && m.set(String(x.id), x)); return [...m.values()] };

const isFavPlayer = id => S.favPlayers.some(p => String(p.id) === String(id));
function togglePlayerFav(p){
  S.favPlayers = isFavPlayer(p.id) ? S.favPlayers.filter(x => String(x.id) !== String(p.id)) : [...S.favPlayers, p];
  $('announce').textContent = isFavPlayer(p.id) ? `Following ${p.name}` : `Stopped following ${p.name}`;
  savePrefs(); render(); renderSheet(); if (!$('profile').hidden) renderProfile();
}
function moveLeague(slug, d, to){
  const L = [...S.favLeagues], i = L.indexOf(slug); if (i < 0) return;
  const j = to != null ? to : i + d; if (j < 0 || j >= L.length || j === i) return;
  L.splice(i, 1); L.splice(j, 0, slug); S.favLeagues = L;
  savePrefs(); render(); renderProfile();
  $('announce').textContent = `${LG[slug]?.name} moved to position ${j + 1}`;
  const btn = document.querySelector(`#lgOrder [data-slug="${slug}"] [data-act="${d < 0 ? 'lgUp' : 'lgDown'}"]`); (btn && !btn.disabled ? btn : document.querySelector(`#lgOrder [data-slug="${slug}"] .nm`))?.focus?.();
}
// drag to reorder in the profile panel
let dragSlug = null;
document.addEventListener('dragstart', ev => { const li = ev.target.closest?.('#lgOrder li'); if (!li) return; dragSlug = li.dataset.slug; li.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move' });
document.addEventListener('dragover', ev => { const li = ev.target.closest?.('#lgOrder li'); if (!li || !dragSlug) return; ev.preventDefault(); document.querySelectorAll('#lgOrder li').forEach(x => x.classList.toggle('drop', x === li)) });
document.addEventListener('drop', ev => { const li = ev.target.closest?.('#lgOrder li'); if (!li || !dragSlug) return; ev.preventDefault(); const to = S.favLeagues.indexOf(li.dataset.slug); const s_ = dragSlug; dragSlug = null; moveLeague(s_, 0, to) });
document.addEventListener('dragend', () => { dragSlug = null; document.querySelectorAll('#lgOrder li').forEach(x => x.classList.remove('dragging', 'drop')) });
function toggleLeagueFav(slug){
  S.favLeagues = S.favLeagues.includes(slug) ? S.favLeagues.filter(x => x !== slug) : [...S.favLeagues, slug];
  savePrefs(); render(); renderProfile();
}

/* drawer */
let profReturn = null;
function openProfile(){
  profReturn = document.activeElement;
  $('profile').hidden = false; $('profileScrim').hidden = false; document.body.classList.add('drawer-open');
  S.prof.err = ''; renderProfile();
  window.flOverlay?.open($('profile'), { from: profReturn, trap: false });
  requestAnimationFrame(() => { $('profile').classList.add('in'); ($('profile').querySelector('input, button:not(.x)') || $('profile')).focus() });
}
function closeProfile(){
  $('profile').classList.remove('in'); document.body.classList.remove('drawer-open');
  window.flOverlay?.close($('profile'), { focus: false });
  setTimeout(() => { $('profile').hidden = true; $('profileScrim').hidden = true }, 180);
  profReturn?.focus?.();
}
function favTeamRow(t){
  return `<div class="pf-item"><button class="pf-open" data-team="${esc(t.id)}" data-lg="${esc(t.lg || '')}"><img src="${esc(t.logo || logoOf(t))}" alt=""><span>${esc(t.name)}</span></button>
    <button class="x" data-act="unfavT" data-to="${esc(t.id)}" aria-label="Stop following ${esc(t.name)}">${flIcon('x', 16)}</button></div>`;
}
function favPlayerRow(p){
  return `<div class="pf-item"><button class="pf-open" data-player="${esc(p.id)}">${face(p.name, p.team, p.photo || '', 'mini')}<span>${esc(p.name)}<small>${esc(p.team || '')}</small></span></button>
    <button class="x" data-act="unfavP" data-to="${esc(p.id)}" aria-label="Stop following ${esc(p.name)}">${flIcon('x', 16)}</button></div>`;
}
// your pick record at a glance: hit rate ring, totals, current streak and the latest picks
function profilePicksHTML(){
  const settled = S.picks.filter(p => p.result).sort((a, b) => new Date(a.date) - new Date(b.date)), won = settled.filter(p => p.result === 'won').length, open = S.picks.length - settled.length;
  let other = 0; try { other = Object.keys(JSON.parse(localStorage.getItem('fl.sidepicks') || '{}')).length } catch { /* storage blocked (private browsing): carry on without it */ }
  if (!S.picks.length && !other) return `<section class="pf-sec pf-rec"><h5>Your picks</h5><p class="pf-empty">No picks yet. Open any game's Prediction tab and tap a side to start your record.</p></section>`;
  const rate = settled.length ? won / settled.length : 0, C = 2 * Math.PI * 30;
  let streak = 0; for (let i = settled.length - 1; i >= 0 && settled[i].result === settled[settled.length - 1].result; i--) streak++;
  const last = settled.slice(-8);
  return `<section class="pf-sec pf-rec"><h5>Your picks</h5><div class="pf-rec-in">
      <div class="pf-ring"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30"/><circle class="a" cx="36" cy="36" r="30" stroke-dasharray="${(rate * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 36 36)"/></svg><b class="num">${settled.length ? Math.round(rate * 100) + '%' : '–'}</b><small>Hit rate</small></div>
      <div class="pf-rec-n"><span><b class="num">${won}–${settled.length - won}</b>Right, wrong</span><span><b class="num">${open}</b>Waiting</span><span><b class="num">${settled.length ? streak + (settled[settled.length - 1].result === 'won' ? 'W' : 'L') : '–'}</b>Streak</span>${other ? `<span><b class="num">${other}</b>Other sports</span>` : ''}</div></div>
    ${last.length ? `<div class="pf-dots" role="img" aria-label="Last ${last.length} picks: ${last.map(p => p.result).join(', ')}">${last.map(p => `<i class="${p.result}" title="${esc(`${p.home} v ${p.away}: ${p.result}`)}"></i>`).join('')}</div>` : ''}
    <button class="btn ghost pf-editbtn" data-shell="pred" data-act="pfclose">See all predictions</button></section>`;
}
function renderProfile(){
  const el = $('profile'); if (!el || el.hidden) return;
  const P = S.prof, me = S.me, keep = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  let body;
  if (!me) {
    body = `<div class="pf-guest">${avatarHTML('lg')}<div><strong>You're browsing as a guest</strong><p>Your favourites are saved in this browser. Create a profile to keep them under your name.</p></div></div>
      <div class="seg pf-seg" role="tablist">${[['login','Sign in'],['signup','Create account']].map(([k,l]) => `<button role="tab" aria-selected="${P.mode===k}" class="${P.mode===k?'on':''}" data-act="pfmode" data-to="${k}">${l}</button>`).join('')}</div>
      ${P.mode === 'login' ? `<form id="loginForm" class="pf-form" novalidate>
          <label for="liUser">Username or email</label><input id="liUser" autocomplete="username" autocapitalize="none" spellcheck="false" required>
          <label for="liPass">Password</label><input id="liPass" type="password" autocomplete="current-password" required>
          <button class="btn" type="submit" ${P.busy ? 'disabled' : ''}>${P.busy ? 'Signing in…' : 'Sign in'}</button>
          <p class="pf-hint pf-links"><a href="#/auth/forgot" data-page="auth" data-arg="forgot" data-act="pfclose">Forgot password?</a> <a href="#/auth/magic" data-page="auth" data-arg="magic" data-act="pfclose">Email me a sign-in link</a></p></form>`
        : `<form id="signupForm" class="pf-form" novalidate>
          <label for="suName">Display name</label><input id="suName" autocomplete="nickname" maxlength="40" placeholder="How your name appears">
          <label for="suUser">Username</label><input id="suUser" autocomplete="username" maxlength="20" placeholder="3–20 letters, numbers, . or _" required>
          <label for="suEmail">Email</label><input id="suEmail" type="email" autocomplete="email" spellcheck="false" placeholder="you@example.com" required>
          <label for="suPass">Password</label><input id="suPass" type="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters" required>
          <label for="suPass2">Confirm password</label><input id="suPass2" type="password" autocomplete="new-password" required>
          <label class="fla-check"><input type="checkbox" id="suAdult" required> I'm 18 or older (21 where my state requires it)</label>
          <label class="fla-check"><input type="checkbox" id="suTerms" required> I accept the <a href="#/legal/terms" target="_blank" rel="noopener">Terms</a> and <a href="#/legal/privacy" target="_blank" rel="noopener">Privacy Policy</a></label>
          <button class="btn" type="submit" ${P.busy ? 'disabled' : ''}>${P.busy ? 'Creating…' : 'Create account'}</button>
          ${S.fav.length + S.favPlayers.length ? `<p class="pf-hint">Your ${S.fav.length + S.favPlayers.length} guest favourites will move into the new account.</p>` : ''}</form>`}
      <div class="pf-err" role="alert">${esc(P.err)}</div>
      <p class="pf-hint">Your profile and favourites are saved to your account, so they follow you to any device.</p>`;
  } else {
    const since = new Date(me.created * 1000).toLocaleDateString([], { month: 'long', year: 'numeric' });
    body = `<div class="pf-card">${avatarHTML('lg')}<div><strong id="pfDisplay">${esc(me.display)}</strong><span>@${esc(me.username)}</span><small>Member since ${esc(since)}</small></div></div>
      ${me.prefs?.bio && !P.edit ? `<p class="pf-bio">${esc(me.prefs.bio)}</p>` : ''}
      <button class="btn ghost pf-editbtn" data-page="profile" data-act="pfclose">My profile page: record, stats and themes</button>
      <button class="btn ghost pf-editbtn" data-page="account" data-arg="${me.plan?.paid ? 'billing' : 'profile'}" data-act="pfclose">Account, security and plan${me.plan ? ` <span class="pl">${esc(me.plan.name)}</span>` : ''}</button>
      ${me.email && !me.email_verified ? '<p class="pf-hint">Confirm your email to keep your account safe. <a href="#/account/profile" data-page="account" data-arg="profile" data-act="pfclose">Send the link again</a></p>' : !me.email ? '<p class="pf-hint">Add an email so you can get back in if you forget your password. <a href="#/account/profile" data-page="account" data-arg="profile" data-act="pfclose">Add email</a></p>' : ''}
      <div class="pf-stats"><span><b class="num">${S.fav.length}</b> teams</span><span><b class="num">${S.favPlayers.length}</b> players</span><span><b class="num">${S.favLeagues.length}</b> leagues</span></div>
      ${P.edit ? `<form id="editForm" class="pf-form">
          <label for="edName">Display name</label><input id="edName" maxlength="40" value="${esc(me.display)}">
          <label for="edBio">Bio</label><textarea id="edBio" maxlength="280" rows="3" placeholder="Who you support, what you follow">${esc(me.prefs?.bio || '')}</textarea>
          <span class="pf-label" id="colLbl">Avatar colour</span><div class="pf-colors" role="radiogroup" aria-labelledby="colLbl">${COLORS.map(c => `<button type="button" role="radio" aria-checked="${(me.prefs?.color || COLORS[3]) === c}" aria-label="Colour ${c}" data-act="pfcolor" data-to="${c}" style="--av:${c}"></button>`).join('')}</div>
          <div class="pf-row"><button class="btn" type="submit">Save profile</button><button class="btn ghost" type="button" data-act="pfedit">Cancel</button></div></form>`
        : `<button class="btn ghost pf-editbtn" data-act="pfedit">Edit profile</button>`}`;
  }
  const teamResults = P.resT.map(t => `<button class="pf-res" data-act="addT" data-to="${esc(t.id)}"><img src="${esc(t.logo)}" alt=""><span>${esc(t.name)}<small>${esc(t.lgName)}</small></span><b>${isFav(t.id) ? flIcon('star', 16, { fill: true, label: 'Following' }) : flIcon('plus', 16, { label: 'Follow' })}</b></button>`).join('');
  const playerResults = P.resP.map(p => `<button class="pf-res" data-act="addP" data-to="${esc(p.id)}">${face(p.name, p.team, p.photo, 'mini')}<span>${esc(p.name)}<small>${esc(p.team)}</small></span><b>${isFavPlayer(p.id) ? flIcon('star', 16, { fill: true, label: 'Following' }) : flIcon('plus', 16, { label: 'Follow' })}</b></button>`).join('');
  el.innerHTML = `<div class="pf-head"><h2 id="profileTitle">${me ? 'Your profile' : 'Profile'}</h2><button class="icon-btn x" data-act="pfclose" aria-label="Close profile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="pf-body">${body}${profilePicksHTML()}
      <section class="pf-sec" aria-labelledby="fT"><h5 id="fT">Favourite teams</h5>${S.fav.map(favTeamRow).join('') || '<p class="pf-empty">No teams yet. Add one below, or tap Follow on any team page.</p>'}
        <label class="mk-q pf-add"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="pfAddT" type="search" placeholder="Add a team" value="${esc(P.addT)}" aria-label="Search for a team to follow"></label>${teamResults}</section>
      <section class="pf-sec" aria-labelledby="fP"><h5 id="fP">Favourite players</h5>${S.favPlayers.map(favPlayerRow).join('') || '<p class="pf-empty">No players yet. Add one below, or tap Follow on a player page.</p>'}
        <label class="mk-q pf-add"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="pfAddP" type="search" placeholder="Add a player" value="${esc(P.addP)}" aria-label="Search for a player to follow"></label>${playerResults}</section>
      <section class="pf-sec" aria-labelledby="fL"><h5 id="fL">Your leagues</h5>
        <p class="pf-empty" style="margin-bottom:8px">${S.favLeagues.length ? 'These come first in the sidebar and the match list. Drag them, or use the arrows, to change the order.' : 'Star a league and it moves to the top of the sidebar and the match list.'}</p>
        <ol class="lg-order" id="lgOrder">${favLeagueList().map((l, i, a) => `<li draggable="true" data-slug="${l.slug}"><span class="grip" aria-hidden="true">⋮⋮</span>${l.logo ? `<img src="${esc(l.logo)}" alt="">` : ''}<span class="nm">${esc(l.name)}</span>
          <button class="x" data-act="lgUp" data-to="${l.slug}" aria-label="Move ${esc(l.name)} up" ${i ? '' : 'disabled'}>${flIcon('up', 16)}</button><button class="x" data-act="lgDown" data-to="${l.slug}" aria-label="Move ${esc(l.name)} down" ${i < a.length - 1 ? '' : 'disabled'}>${flIcon('down', 16)}</button><button class="x" data-act="favL" data-to="${l.slug}" aria-label="Unstar ${esc(l.name)}">${flIcon('x', 16)}</button></li>`).join('')}</ol>
        <span class="pf-label">Add a league</span><div class="pf-chips" style="margin-top:6px">${LEAGUES.filter(l => !S.favLeagues.includes(l.slug)).map(l => `<button class="qf" data-act="favL" data-to="${l.slug}" aria-label="Star ${esc(l.name)}">${l.logo ? `<img src="${esc(l.logo)}" alt="" style="width:16px;height:16px;object-fit:contain">` : ''}${flIcon('star', 16)}${esc(l.name)}</button>`).join('')}</div></section>
      ${me ? `<div class="pf-foot"><button class="btn ghost" data-act="logout">Log out</button>
        <button class="linkbtn pf-delete" data-page="account" data-arg="data" data-act="pfclose">Delete account</button></div>` : ''}
    </div>`;
  if (keep && $(keep)) { $(keep).focus(); if (caret != null && $(keep).setSelectionRange) try { $(keep).setSelectionRange(caret, caret) } catch { /* this element can't take that here: nothing to do */ } }
}
let pfT;
async function profileSearch(kind, q){
  S.prof[kind === 'team' ? 'addT' : 'addP'] = q;
  clearTimeout(pfT);
  if (q.trim().length < 2) { S.prof[kind === 'team' ? 'resT' : 'resP'] = []; return renderProfile() }
  pfT = setTimeout(async () => {
    try {
      const d = await cj(`https://site.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(q)}&type=${kind === 'team' ? 'team' : 'player'}&sport=soccer&limit=6`);
      if (kind === 'team') S.prof.resT = (d.items || []).map(t => ({ id: t.id, name: t.displayName, lg: t.defaultLeagueSlug || t.league, lgName: LG[t.defaultLeagueSlug]?.name || '', logo: t.logos?.[0]?.href || imgTeam(t.displayName) }));
      else S.prof.resP = (d.items || []).map(p => ({ id: p.id, name: p.displayName, team: (p.teamRelationships?.[0]?.displayName || '').replace(/\s*\(.*\)$/, ''), photo: '' }));
    } catch (e) { window.flLog?.('index', e) }
    renderProfile();
  }, 250);
}
function profileAct(a, el){
  const P = S.prof;
  if (a === 'pfclose') return closeProfile();
  if (a === 'pfmode') { P.mode = el.dataset.to; P.err = ''; return renderProfile() }
  if (a === 'pfedit') { P.edit = !P.edit; return renderProfile() }
  if (a === 'pfdel') { P.del = !P.del; return renderProfile() }
  if (a === 'pfcolor') { S.me.prefs = { ...S.me.prefs, color: el.dataset.to }; renderProfileBtn(); return renderProfile() }
  if (a === 'unfavT') { S.fav = S.fav.filter(t => String(t.id) !== el.dataset.to); savePrefs(); render(); return renderProfile() }
  if (a === 'unfavP') { S.favPlayers = S.favPlayers.filter(p => String(p.id) !== el.dataset.to); savePrefs(); render(); return renderProfile() }
  if (a === 'favL') return toggleLeagueFav(el.dataset.to);
  if (a === 'lgUp' || a === 'lgDown') return moveLeague(el.dataset.to, a === 'lgUp' ? -1 : 1);
  if (a === 'addT') { const t = P.resT.find(x => String(x.id) === el.dataset.to); if (t && !isFav(t.id)) { S.fav = [...S.fav, { id: t.id, name: t.name, logo: t.logo, lg: t.lg }]; savePrefs(); render() } return renderProfile() }
  if (a === 'addP') { const p = P.resP.find(x => String(x.id) === el.dataset.to); if (p && !isFavPlayer(p.id)) { S.favPlayers = [...S.favPlayers, p]; savePrefs(); render() } return renderProfile() }
  if (a === 'logout') return api('/api/auth/logout', {}).finally(() => { S.me = null; document.dispatchEvent(new CustomEvent('fl:me')); P.edit = P.del = false; renderProfileBtn(); render(); renderProfile(); toast('Logged out. Your favourites stay on this device as a guest.'); if (window.FL_GATED) location.reload() });
}
async function profileSubmit(form){
  const P = S.prof; P.err = '';
  try {
    if (form.id === 'loginForm') {
      P.busy = true; renderProfile();
      const d = await api('/api/auth/login', { username: $('liUser').value, password: $('liPass').value });
      if (d.need2fa) { P.busy = false; closeProfile(); return window.flAuth?.twofa(d.ticket) }
      const guest = { t: S.fav, p: S.favPlayers, l: S.favLeagues };
      adoptUser(d.user);
      if (guest.t.length || guest.p.length || guest.l.length) {   // keep anything added while logged out
        S.fav = unionBy(S.fav, guest.t); S.favPlayers = unionBy(S.favPlayers, guest.p); S.favLeagues = [...new Set([...S.favLeagues, ...guest.l])]; savePrefs(); render() }
      toast(`Welcome back, ${d.user.display}.`);
    } else if (form.id === 'signupForm') {
      if ($('suPass').value !== $('suPass2').value) throw new Error("The two passwords don't match.");
      if (!$('suAdult').checked) throw new Error("Tick the box to confirm you're 18 or older.");
      if (!$('suTerms').checked) throw new Error('Tick the box to accept the Terms and Privacy Policy.');
      P.busy = true; renderProfile();
      const tv = (await api('/api/me')).terms;
      const d = await api('/api/auth/signup', { display: $('suName').value || $('suUser').value, username: $('suUser').value, password: $('suPass').value, email: $('suEmail').value, adult: true, terms: tv,
        prefs: { favTeams: S.fav, favPlayers: S.favPlayers, favLeagues: S.favLeagues, color: COLORS[Math.floor(Math.random() * COLORS.length)] } });
      try { sessionStorage.setItem('fl.newAccount', '1') } catch { /* storage blocked (private browsing): carry on without it */ }
      adoptUser(d.user); toast(`Profile created. Check ${d.user.email} for a link to confirm your email.`);
    } else if (form.id === 'editForm') {
      const d = await api('/api/me/prefs', { display: $('edName').value, bio: $('edBio').value, color: S.me.prefs?.color || COLORS[3] });
      S.me = d.user; P.edit = false; renderProfileBtn(); toast('Profile saved.');
    } else if (form.id === 'delForm') {
      await api('/api/me/delete', { password: $('delPass').value });
      S.me = null; P.del = false; renderProfileBtn(); render(); toast('Account deleted.');
    }
  } catch (err) { P.err = err.message; if (form.id === 'delForm' || form.id === 'editForm') toast(err.message) }
  P.busy = false; renderProfile();
}

/* ---------- competitions ESPN no longer updates, served from FotMob instead ---------- */
const FM_SOURCE = { 'isr.1': 127 };
const FM_IMGS = 'https://images.fotmob.com/image_resources';
if (LG['isr.1']) LG['isr.1'].logo = `${FM_IMGS}/logo/leaguelogo/127.png`;
const FM_TABS = [['lineups','Lineups'],['stats','Stats'],['events','Timeline'],['odds','Odds'],['insight','Prediction'],['table','Table']];
const FM_PALETTE = ['#C8102E','#1D4ED8','#15803D','#D97706','#0EA5E9','#0E7490','#BE185D','#4D7C0F','#B45309','#1E3A8A','#9F1239','#047857'];
const fmColor = name => { let h = 0; for (const c of name || '') h = (h * 31 + c.charCodeAt(0)) >>> 0; return FM_PALETTE[h % FM_PALETTE.length].slice(1) };
const abbrOf = n => { const w = (n || '').replace(/\b(FC|SC|F\.C\.)\b/g, '').split(/[\s-]+/).filter(Boolean); const a = w.map(x => x[0]).join('').toUpperCase(); return (a.length >= 3 ? a : (a + (w[w.length - 1] || '').slice(1).toUpperCase())).slice(0, 3) };
function normFM(f, slug){
  const state = f.finished || f.cancelled ? 'post' : f.started ? 'in' : 'pre';
  const side = (t, i) => ({ id: 'fm' + t.id, fmId: t.id, name: t.short || t.name, full: t.name, abbr: abbrOf(t.short || t.name), logo: t.logo,
    color: fmColor(t.name), alt: null, score: f.score ? String(f.score[i]) : '', winner: f.finished && f.score ? f.score[i] > f.score[1 - i] : false, form: '' });
  const home = side(f.home, 0), away = side(f.away, 1);
  const [hc, ac] = teamColors(home, away);
  teamNames.set(home.id, home.full); teamNames.set(away.id, away.full);
  return { id: 'fm' + f.id, fmId: f.id, src: 'fm', slug, league: LG[slug], date: new Date(f.utc), state, completed: f.finished,
    detail: f.cancelled ? 'Cancelled' : f.finished ? (f.reason || 'FT') : f.started ? (f.live || 'Live') : '', desc: f.finished ? 'Full Time' : f.cancelled ? 'Cancelled' : '',
    clock: f.live || '', home, away, hc, ac, venue: '', city: '', note: f.round ? `Round ${f.round}` : '', broadcast: '' };
}
// matches opened from a fixture list for another day live here, so they never appear in today's list
S.extra = new Map();
/* The league tables and fixtures from FotMob (/api/fm/league). When FotMob turns us away (the server answers 503 with
   Retry-After, see relay.py Refused) or the request fails, nothing asks again until that time has passed (five minutes
   for an ordinary failure): the table and fixtures say so where they would have been, and no loop of requests runs. */
const FM_WAIT = 5 * 60000;
// the rest the server asked for is kept in this browser, so a reload or another tab does not ask again until then
const fmDown = () => {
  if (!S.fmDown) try { const v = JSON.parse(localStorage.getItem('fl.fmDown') || 'null'); if (v && v.until > Date.now()) S.fmDown = v } catch { /* storage blocked */ }
  return S.fmDown && Date.now() < S.fmDown.until ? S.fmDown : null;
};
const fmRest = v => { S.fmDown = v; try { v ? localStorage.setItem('fl.fmDown', JSON.stringify(v)) : localStorage.removeItem('fl.fmDown') } catch { /* storage blocked */ } };
// the Soccer list is what is on screen: not another sport, a page (Home, the Lab, a profile) or a profile address
function fmWanted(){
  const h = (location.hash.match(/^#\/([a-z-]+)/) || [])[1] || '';
  if (window.flPages?.current?.()) return false;
  // only on the Soccer page itself: Home ('' or #/) opens on the hub even when Soccer is the remembered sport, and it
  // asked FotMob on every first load (live review of v1.75, Dec 9: a 503 from the FotMob rest on Home)
  return h === 'soccer';
}
// arriving on Soccer later reads the league then, once
// (a typed or linked address fires hashchange; the sport chips, Back and Forward change it with history, fl:address and popstate)
const fmArrive = () => setTimeout(() => { if (fmWanted() && !fmDown() && Object.keys(FM_SOURCE).some(s => !S.fmLeague?.[s])) loadDay(Object.keys(FM_SOURCE)) }, 0);
addEventListener('hashchange', fmArrive); addEventListener('popstate', fmArrive); document.addEventListener('fl:address', fmArrive);
/* The last good table and fixture list are also kept on this device for a week. The server keeps its own copy, but only
   in memory: after a restart while FotMob is refusing it has nothing, and the page used to lose the league (live review,
   2:50 AM ET Dec 9). A kept copy is always marked stale with the time it was read, never passed off as current. */
const FM_KEEP = 7 * 864e5;
const fmKept = slug => { try { const v = JSON.parse(localStorage.getItem('fl.fmLg.' + slug) || 'null');
  return v && v.d?.table && Date.now() - v.at < FM_KEEP ? { ...v.d, stale: v.d.stale || Math.floor(v.at / 1000) } : null } catch { return null } };
const fmKeep = (slug, d) => { try { localStorage.setItem('fl.fmLg.' + slug, JSON.stringify({ at: (d.stale || d.fetched) * 1000 || Date.now(), d })) } catch { /* storage full or blocked */ } };
async function fmLeague(slug){
  const kept = () => { const k = fmKept(slug); if (k) return k; throw new Error('FotMob is resting') };
  if (fmDown()) return kept();
  const url = `/api/fm/league?id=${FM_SOURCE[slug]}`, hit = timed.get(url);
  if (hit && Date.now() - hit.t < 55000) return hit.p;
  const p = fetch(url).then(async r => {
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.error) {
      const ra = +r.headers.get('retry-after') || 0;
      fmRest({ until: Date.now() + (ra ? ra * 1000 : FM_WAIT), refused: d.error === 'unavailable', at: Date.now() });
      return kept();
    }
    if (S.fmDown) fmRest(null); fmKeep(slug, d); return d;
  }, () => { fmRest({ until: Date.now() + FM_WAIT, refused: false, at: Date.now() }); return kept() });   // no answer at all: same wait
  timed.set(url, { t: Date.now(), p }); p.catch(() => timed.delete(url));
  return p;
}
// where the table or fixtures would have been, while FotMob is not answering
function fmDownLine(what){
  const d = fmDown(), when = d ? new Date(d.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const text = d?.refused ? `The ${what} isn’t available right now: FotMob, our source for this league, is turning requests away. We’ll check again at ${when}.`
    : `The ${what} didn’t load. We’ll check again at ${when}.`;
  return window.flFeeds?.inline ? flFeeds.inline(text) : `<div class="note" role="status">${esc(text)}</div>`;
}
async function loadFMDay(slug){
  const L = await fmLeague(slug); S.serverOK = true;
  S.fmLeague ??= {}; S.fmLeague[slug] = L;
  for (const f of L.fixtures || []) { if (!f.utc || f.tbd) continue; const d = new Date(f.utc);
    // from a kept copy, a match that has kicked off since (or was live then) is in a state we no longer know: leave it out
    if (L.stale && !f.finished && !f.cancelled && (f.started || d <= Date.now())) continue;
    if (sameDay(d, S.date)) S.events.set('fm' + f.id, normFM(f, slug)) }
}
async function fmSummary(e){
  const d = await getJSON(`/api/fm/match?id=${e.fmId}`); if (d.error) throw new Error(d.error);
  const [h, a] = d.teams;
  if (h && a) { e.home.score = h.score != null ? String(h.score) : e.home.score; e.away.score = a.score != null ? String(a.score) : e.away.score }
  e.state = d.finished || d.cancelled ? 'post' : d.started ? 'in' : 'pre'; e.clock = d.live || e.clock; e.venue = d.venue || e.venue;
  if (d.finished) e.detail = d.reason || 'FT';
  const keyEvents = d.events.filter(x => x.type === 'Goal').map(x => ({ scoringPlay: true, team: { id: x.isHome ? e.home.id : e.away.id },
    participants: [{ athlete: { displayName: x.player } }], clock: { displayValue: `${x.time}${x.added ? '+' + x.added : ''}'` },
    type: { text: x.ownGoal ? 'Own goal' : x.penalty === true ? 'Penalty' : 'Goal' } }));
  e.fm = { ...d.lineup, url: d.url };
  return { fm: d, keyEvents, gameInfo: { attendance: d.attendance } };
}
function fmTableHTML(L, hl = []){
  if (!L?.table?.length) return `<div class="note">No table published yet.</div>`;
  return `<div class="tbl-wrap"><table><thead><tr><th>#</th><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Goals</th><th>GD</th><th>Pts</th></tr></thead><tbody>
    ${L.table.map(r => `<tr class="${hl.includes(String(r.id)) || isFav('fm' + r.id) ? 'hl' : ''}"><td class="r num">${r.color ? `<i style="background:${esc(r.color)}"></i>` : ''}${esc(r.rank)}</td>
      <td class="t"><img src="${esc(r.logo)}" alt="" loading="lazy"><button class="linkbtn" data-team="fm${esc(r.id)}">${esc(r.name)}</button></td>
      <td>${esc(r.played)}</td><td>${esc(r.wins)}</td><td>${esc(r.draws)}</td><td>${esc(r.losses)}</td><td>${esc(r.goals)}</td><td>${r.gd > 0 ? '+' : ''}${esc(r.gd)}</td><td class="pts">${esc(r.pts)}</td></tr>`).join('')}</tbody></table></div>
    ${L.legend?.length ? `<div class="notes">${L.legend.map(x => `<span><i style="background:${esc(x.color)}"></i>${esc(x.title)}</span>`).join('')}</div>` : ''}
    <p class="srcnote"${L.stale ? ' data-fl-stale' : ''}>${L.stale ? `FotMob isn’t answering right now, so this is the table from ${esc(fmWhen(L.stale))}. ` : ''}${esc(L.season || '')} table from <a href="https://www.fotmob.com/leagues/${esc(L.id)}" target="_blank" rel="noopener">FotMob</a>.</p>`;
}
function fmFixtureRow(f, teamFm){
  const done = f.finished, mine = teamFm && String(f.away.id) === String(teamFm) ? 'away' : 'home';
  const res = done && f.score && teamFm ? (f.score[mine === 'home' ? 0 : 1] > f.score[mine === 'home' ? 1 : 0] ? 'W' : f.score[0] === f.score[1] ? 'D' : 'L') : '';
  const d = new Date(f.utc);
  return `<button class="fx fx-btn" data-fmmatch="${esc(f.id)}" aria-label="${esc(`${f.home.name} ${done && f.score ? f.score.join(' – ') : 'versus'} ${f.away.name}, ${d.toLocaleDateString()}`)}">
    <span class="d">${f.tbd ? 'TBC' : esc(fmtDate(d))}<br>${done || f.tbd ? '' : d.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
    <span class="vs fmvs"><img src="${esc(f.home.logo)}" alt=""><span>${esc(f.home.short || f.home.name)}</span><b class="num">${done && f.score ? esc(f.score.join('–')) : f.started ? `<span class="pill live">${esc(f.live || 'Live')}</span>` : 'vs'}</b><span>${esc(f.away.short || f.away.name)}</span><img src="${esc(f.away.logo)}" alt=""></span>
    <span class="r">${res ? `<span class="res ${res}">${res}</span>` : f.tournament ? `<small style="color:var(--muted);font-family:var(--f-body);font-weight:500">${esc(f.tournament)}</small>` : ''}</span></button>`;
}
function openFMMatch(id, slug){
  const L = Object.values(S.fmLeague || {}).find(x => x.fixtures?.some(f => f.id === String(id)));
  const f = L?.fixtures.find(x => x.id === String(id));
  const sl = slug || Object.keys(FM_SOURCE).find(k => FM_SOURCE[k] === L?.id) || 'isr.1';
  if (!S.events.has('fm' + id)) {
    if (f) S.extra.set('fm' + id, normFM(f, sl));
    else { // a cup or European match from a team's fixture list: start from a stub and fill it from the match page
      const stub = { id: String(id), utc: new Date().toISOString(), home: { id: '0', name: '…', logo: '' }, away: { id: '0', name: '…', logo: '' }, score: null, started: false, finished: false };
      const e = normFM(stub, sl); S.extra.set('fm' + id, e);
      getJSON(`/api/fm/match?id=${id}`).then(d => { if (!d.teams?.length) return; const [h, a] = d.teams;
        Object.assign(e, normFM({ id: String(id), utc: d.utc, home: h, away: a, score: d.finished || d.started ? [h.score, a.score] : null, started: d.started, finished: d.finished, live: d.live, reason: d.reason }, sl),
          { league: { ...LG[sl], name: d.league?.name || LG[sl].name } });
        if (S.sel === e.id) renderSheet() }).catch(() => {});
    }
  }
  const stack = S.stack.filter(x => x.type !== 'match');
  select('fm' + id);
  if (stack.length) S.stack = [...stack, { type: 'match', id: 'fm' + id }];
}
function fmMatchPane(e){
  if (S.tab === 'odds') return booksBlock(e) + `<div class="grp-name bk-kx">Kalshi live markets</div>` + oddsPane(e);
  const s = S.summary;
  if (!s) return `<div class="skel" style="height:260px"></div>`;
  if (s.error || !s.fm) return `<div class="note">Couldn't load this match from FotMob. It retries on the next refresh.</div>`;
  const d = s.fm;
  if (S.tab === 'lineups') return matchFMBlock(e) + (e.state === 'pre' ? matchNewsBlock(e) : '');
  if (S.tab === 'stats') {
    if (!d.stats.length) return `<div class="note">${e.state === 'pre' ? 'Team stats appear here from kick-off.' : 'No stats published for this match.'}</div>`;
    const num = v => parseFloat(String(v ?? '').replace(/[^\d.]/g, '')) || 0;
    /* the same comparison rows as the ESPN stats pane (statsPane): the shared bar track, the side with more in gold */
    const bar = (v, max, cls, on) => `<span class="kit-bar-t md-cmp-t ${cls}${on ? ' lead' : ''}" aria-hidden="true"><span class="kit-bar-f" style="width:${(Math.max(0, v) / max * 100).toFixed(1)}%"></span></span>`;
    return d.stats.map(g => `<div class="sub-h"><h5>${esc(g.title)}</h5></div><div class="md-cmp">` + g.rows.map((r, i) => {
      const h = num(r.home), a = num(r.away), poss = /possession/i.test(r.title), max = poss ? 100 : Math.max(h, a, 1), lead = h === a ? '' : h > a ? 'h' : 'a', pc = poss ? '%' : '';
      return `<div class="md-cmp-r" style="--i:${i}" role="img" aria-label="${esc(`${r.title}: ${e.home.name} ${r.home}${pc}, ${e.away.name} ${r.away}${pc}`)}">
        <b class="num${lead === 'h' ? ' lead' : ''}" aria-hidden="true">${esc(r.home)}${pc}</b>${bar(h, max, 'l', lead === 'h')}<em aria-hidden="true">${esc(r.title)}</em>${bar(a, max, 'r', lead === 'a')}<b class="num${lead === 'a' ? ' lead' : ''}" aria-hidden="true">${esc(r.away)}${pc}</b></div>` }).join('') + `</div>`).join('')
      + `<p class="srcnote">Stats from <a href="${esc(d.url)}" target="_blank" rel="noopener">FotMob</a>${d.referee ? ` · Referee ${esc(d.referee)}` : ''}.</p>`;
  }
  if (S.tab === 'events') {
    const evs = d.events.filter(x => /Goal|Card|Substitution|Half|Penalty|Var/i.test(x.type));
    if (!evs.length) return `<div class="note">${e.state === 'pre' ? 'Goals, cards and substitutions appear here once the match starts.' : 'No events published.'}</div>`;
    return `<ul class="events">${evs.slice().reverse().map(x => {
      if (x.type === 'Half') return `<li class="ev period">${x.time >= 90 ? 'Full time' : 'Half time'} · ${esc(x.homeScore)}–${esc(x.awayScore)}</li>`;
      const t = x.type === 'Card' ? (/red/i.test(x.card) ? 'red-card' : 'yellow-card') : x.type === 'Substitution' ? 'substitution' : x.type === 'Goal' ? 'goal' : '';
      const who = x.type === 'Substitution' ? x.in : x.player, sub = x.type === 'Substitution' ? (x.out ? 'off: ' + x.out : '') : x.type === 'Goal' ? (x.assist || (x.ownGoal ? 'own goal' : '')) : (x.card || '');
      const body = `<div><span class="who">${x.isHome ? '' : icon(t) + ' '}${esc(who || '')}${x.isHome ? ' ' + icon(t) : ''}</span><small>${esc(sub)}</small></div>`;
      return `<li class="ev"><div class="h">${x.isHome ? body : ''}</div><span class="min">${esc(x.time)}${x.added ? '+' + esc(x.added) : ''}'</span><div>${x.isHome ? '' : body}</div></li>` }).join('')}</ul>`;
  }
  if (S.tab === 'table') {
    const L = S.fmLeague?.[e.slug];
    if (!L && fmDown()) return fmDownLine('league table');
    if (!L) { loadFMDay(e.slug).catch(() => {}).finally(() => S.tab === 'table' && renderSheet()); return `<div class="skel" style="height:300px"></div>` }
    return fmTableHTML(L, [e.home.fmId, e.away.fmId]);
  }
  return '';
}

/* FotMob team pages */
async function openFMTeam(ref){
  if (viewBlocked({ type: 'fmteam' })) return; pushView({ type: 'fmteam', id: ref.id || ref.espn, tab: 'calendar' });
  const v = S.stack[S.stack.length-1];
  try {
    let name = ref.name;
    if (!ref.id && ref.espn) { const r = await cj(`${BASE}/all/teams/${ref.espn}/schedule`); name = r.team?.displayName }
    const d = await cjT(ref.id ? `/api/fm/team?id=${ref.id}` : `/api/fm/team?name=${encodeURIComponent(name || '')}`, 5 * 60e3);
    if (d.error) throw new Error(d.error);
    v.fmTeam = d; v.id = d.id; v.data = { team: { displayName: d.name }, lg: 'isr.1' }; v.tab = 'calendar';
    if (!S.fmLeague?.['isr.1']) await loadFMDay('isr.1').catch(() => {});
  } catch { v.data = { error: true } }
  if (S.stack.includes(v)) renderSheet();
}
function fmTeamHero(v, back){
  const t = v.fmTeam, sq = t?.squad || [];
  v.color = '#' + fmColor(t?.name || '');
  const row = S.fmLeague?.['isr.1']?.table?.find(r => String(r.id) === String(t?.id));
  const form = (t?.fixtures || []).filter(f => f.finished && f.score).slice(-5).map(f => { const i = String(f.home.id) === String(t.id) ? 0 : 1; return f.score[i] > f.score[1 - i] ? 'W' : f.score[0] === f.score[1] ? 'D' : 'L' });
  const ages = sq.map(p => p.age).filter(Boolean), value = sq.reduce((a, p) => a + (p.value || 0), 0);
  return `<div class="hero solo" style="--tc:${v.color}">${topBar(back)}
    <div class="thead">${t ? `<img class="crest" src="${esc(t.crest)}" alt="">` : ''}<div><h3>${window.flSkel ? flSkel.title(t?.name) : esc(t?.name || '')}</h3>
      <p>${row ? `<span>${esc(row.rank)}${['th','st','nd','rd'][(row.rank % 10 > 3 || [11,12,13].includes(row.rank % 100)) ? 0 : row.rank % 10]} in ${esc(LG['isr.1'].name)} · ${esc(row.pts)} pts</span>` : ''}${t?.coach ? `<span>Manager: ${esc(t.coach)}</span>` : ''}</p>
      ${form.length ? `<div class="form" style="margin-top:8px" aria-label="Last ${form.length} results">${form.map(x => `<i class="${x}">${x}</i>`).join('')}</div>` : ''}
      ${t ? `<button class="favbtn" data-act="fmfav" aria-pressed="${isFav('fm' + t.id)}">${isFav('fm' + t.id) ? flIcon('star', 16, { fill: true }) + 'Following' : flIcon('star', 16) + 'Follow'}</button>` : ''}</div></div>
    ${t ? `<div class="tiles"><div class="tile"><b class="num">${sq.length}</b><span>Squad size</span></div><div class="tile"><b class="num">${ages.length ? (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1) : '–'}</b><span>Average age</span></div>
      <div class="tile"><b class="num">${new Set(sq.map(p => p.country)).size}</b><span>Nationalities</span></div><div class="tile"><b class="num">${value ? eur(value) : '–'}</b><span>Squad value</span></div></div>` : ''}</div>`;
}
function fmTeamPane(v){
  const t = v.fmTeam;
  if (v.tab === 'calendar') return calendarPane(v);
  if (v.tab === 'squad') return fmSquad(v);
  if (v.tab === 'fixtures') {
    const fx = t.fixtures || [], up = fx.filter(f => !f.finished && !f.cancelled), done = fx.filter(f => f.finished).reverse();
    return `<h5>Upcoming</h5>${up.slice(0, 10).map(f => fmFixtureRow(f, t.id)).join('') || '<div class="note">No fixtures scheduled.</div>'}
      <div class="sub-h"><h5>Results</h5><small>All competitions this season</small></div>${done.map(f => fmFixtureRow(f, t.id)).join('') || '<div class="note">No results yet.</div>'}`;
  }
  if (v.tab === 'table') return !S.fmLeague?.['isr.1'] && fmDown() ? fmDownLine('league table') : fmTableHTML(S.fmLeague?.['isr.1'], [t.id]);
  if (v.tab === 'transfers') return clubTransfersPane(v);
  return '';
}

/* ---------- league "upcoming / results" lists and team calendars ---------- */
S.lgMode = store.get('fl.lgMode', 'upcoming');   // what a league's match list shows: 'day', 'upcoming' or 'results'
S.lgSched = {};
const ym = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
const leagueModeOn = () => scopeLeague() && S.lgMode !== 'day' && S.filter !== 'live' && S.page !== 'transfers';
async function loadLeagueSched(slug, mode){
  const key = `${slug}|${mode}`, now = new Date();
  S.lgSched[key] = { loading: true };
  try {
    let evs = [];
    if (FM_SOURCE[slug]) {
      if (!S.fmLeague?.[slug]) await loadFMDay(slug);
      evs = (S.fmLeague[slug].fixtures || []).filter(f => f.utc && !f.tbd).map(f => normFM(f, slug));
    } else {
      // ESPN takes one whole month per request (date ranges are refused)
      const months = mode === 'upcoming' ? [0, 1, 2] : [0, -1, -2];
      const res = await Promise.allSettled(months.map(n => cj(`${BASE}/${slug}/scoreboard?dates=${ym(addMonths(now, n))}`)));
      for (const r of res) if (r.status === 'fulfilled') for (const ev of r.value.events || []) { const m = norm(ev, slug); if (m) evs.push(m) }
    }
    const seen = new Set(); evs = evs.filter(e => !seen.has(e.id) && seen.add(e.id));
    evs = mode === 'upcoming'
      ? evs.filter(e => e.state !== 'post' && e.date > now - 4 * 36e5).sort((a, b) => a.date - b.date).slice(0, 40)
      : evs.filter(e => e.state === 'post').sort((a, b) => b.date - a.date).slice(0, 40);
    evs.forEach(e => { if (!S.events.has(e.id)) S.extra.set(e.id, e) });
    S.lgSched[key] = { events: evs, at: Date.now() };
  } catch { S.lgSched[key] = { error: true } }
  if (S.scope === slug) render();
  if (mode === 'upcoming') loadListOdds().catch(() => {});
}
function leagueModesHTML(){
  return `<div class="seg lgmodes" id="lgModes" role="tablist" aria-label="Which matches">${[['upcoming','Upcoming'],['results','Results'],['day','By day']].map(([k, l]) =>
    `<button role="tab" aria-selected="${S.lgMode === k}" class="${S.lgMode === k ? 'on' : ''}" data-act="lgmode" data-to="${k}">${l}</button>`).join('')}</div>`;
}
function renderLeagueSched(){
  const slug = scopeLeague(), key = `${slug}|${S.lgMode}`, sc = S.lgSched[key];
  $('listTitle').textContent = LG[slug].name + (S.filter !== 'all' ? ' · ' + QUICK_LABEL[S.filter] : '');
  if (!sc || (!sc.loading && !sc.events && !sc.error) || (sc.at && Date.now() - sc.at > 120000)) { if (!sc?.loading) loadLeagueSched(slug, S.lgMode) }
  if (!sc || sc.loading) { $('listCount').textContent = S.lgMode === 'upcoming' ? 'Next matches' : 'Latest results'; $('groups').innerHTML = '<div class="cards"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>'; return }
  if (sc.error) { $('groups').innerHTML = flKit.state({ kind: 'error', center: true, title: "Couldn't load matches", body: 'Check your connection and try again.', actions: [{ label: 'Try again', attrs: 'data-kit-reload' }] }); return }
  const q = S.q.trim().toLowerCase();
  const evs = sc.events.filter(e => quickOk(e) && (!q || `${e.home.full} ${e.away.full}`.toLowerCase().includes(q)));
  $('listCount').innerHTML = `${S.lgMode === 'upcoming' ? 'Next' : 'Last'} ${evs.length} match${evs.length === 1 ? '' : 'es'}`;
  if (!evs.length && S.filter !== 'all') { $('groups').innerHTML = flKit.empty({ icon: S.filter === 'fav' ? 'star' : 'filter', title: S.filter === 'fav' ? `None of your teams in ${LG[slug].name}` : `No ${QUICK_LABEL[S.filter]} matches`, body: S.filter === 'fav' ? 'Follow a team from this league to see its matches here.' : `Nothing in ${LG[slug].name} matches this filter.`, actions: [{ label: 'Show every match', attrs: 'data-f="all"' }] }); return }
  if (!evs.length) { $('groups').innerHTML = flKit.empty({ title: S.lgMode === 'upcoming' ? 'No upcoming matches' : 'No recent results', body: S.lgMode === 'upcoming' ? 'Nothing is scheduled in the next three months. The season may be over or on a break.' : 'No finished matches in the last three months.' }); return }
  const days = new Map();
  for (const e of evs) { const k = e.date.toDateString(); if (!days.has(k)) days.set(k, []); days.get(k).push(e) }
  const today = new Date().toDateString(), tmrw = new Date(Date.now() + 864e5).toDateString(), yest = new Date(Date.now() - 864e5).toDateString();
  $('groups').innerHTML = [...days].map(([k, list]) => { const d = new Date(k);
    const label = k === today ? 'Today' : k === tmrw ? 'Tomorrow' : k === yest ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
    const days_ = Math.round((new Date(k) - new Date(today)) / 864e5);
    return `<div class="group"><div class="group-h day-h"><strong>${esc(label)}</strong>${S.lgMode === 'upcoming' && days_ > 1 ? `<span>· in ${days_} days</span>` : ''}</div><div class="cards">${list.map(card).join('')}</div></div>` }).join('');
}

/* team calendar */
function calItemsESPN(v){
  const all = [...(v.data.results || []), ...(v.data.fixtures || [])];
  return all.map(e => { const x = resultFor(e, v.id); if (!x) return null;
    const lg = e.league || {}, st = e.competitions?.[0]?.status?.type?.state;
    const sc = x.score.split('–').map(Number);
    return { key: 'e' + e.id, date: new Date(e.date), home: x.home, opp: { name: x.op.team.shortDisplayName || x.op.team.displayName, logo: logoOf(x.op.team) },
      league: { name: lg.abbreviation || lg.shortName || lg.name || '', logo: LG[lg.slug]?.logo || (lg.alternateId ? `https://a.espncdn.com/i/leaguelogos/soccer/500/${lg.alternateId}.png` : '') },
      state: st || (x.r ? 'post' : 'pre'), score: x.r ? sc : null, result: x.r, open: { espn: e, slug: lg.slug || v.data.lg } } }).filter(Boolean);
}
function calItemsFM(v){
  const t = v.fmTeam;
  return (t.fixtures || []).filter(f => f.utc && !f.tbd).map(f => { const home = String(f.home.id) === String(t.id), op = home ? f.away : f.home;
    const res = f.finished && f.score ? (f.score[home ? 0 : 1] > f.score[home ? 1 : 0] ? 'W' : f.score[0] === f.score[1] ? 'D' : 'L') : null;
    return { key: 'f' + f.id, date: new Date(f.utc), home, opp: { name: op.short || op.name, logo: op.logo },
      league: { name: f.tournament || '', logo: f.leagueId ? `${FM_IMGS}/logo/leaguelogo/${f.leagueId}.png` : '' },
      state: f.finished ? 'post' : f.started ? 'in' : 'pre', score: f.score ? (home ? f.score : [f.score[1], f.score[0]]) : null, result: res, open: { fm: f.id } } });
}
function calendarPane(v){
  const items = v.type === 'fmteam' ? calItemsFM(v) : calItemsESPN(v);
  v.calItems = items;
  if (!v.calMonth) { const next = items.filter(i => i.state !== 'post').sort((a, b) => a.date - b.date)[0]; const d = next?.date || new Date(); v.calMonth = new Date(d.getFullYear(), d.getMonth(), 1, 12) }
  const m = v.calMonth, y = m.getFullYear(), mo = m.getMonth();
  const inMonth = items.filter(i => i.date.getFullYear() === y && i.date.getMonth() === mo).sort((a, b) => a.date - b.date);
  const byDay = new Map(); inMonth.forEach(i => { const k = i.date.getDate(); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(i) });
  const first = new Date(y, mo, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, mo + 1, 0).getDate();
  const wk = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString([], { weekday: 'short' }));
  const today = new Date();
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<div class="cal-cell blank" aria-hidden="true"></div>';
  for (let d = 1; d <= days; d++) {
    const list = byDay.get(d) || [], isToday = today.getFullYear() === y && today.getMonth() === mo && today.getDate() === d;
    if (!list.length) { cells += `<div class="cal-cell${isToday ? ' today' : ''}"><span class="dn">${d}</span></div>`; continue }
    const i = list[0], idx = items.indexOf(i);
    const bottom = i.state === 'post' && i.score ? `<span class="cal-res ${i.result || ''}">${esc(i.score.join('–'))}</span>` : i.state === 'in' ? `<span class="cal-res live">LIVE</span>` : `<span class="cal-time">${i.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`;
    cells += `<button class="cal-cell has ${i.home ? 'home' : 'away'}${isToday ? ' today' : ''}${i.state === 'post' ? ' done' : ''}" data-calopen="${idx}"
      aria-label="${esc(`${i.date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}: ${i.home ? 'home against' : 'away at'} ${i.opp.name}, ${i.league.name}${i.score ? ', ' + i.score.join(' to ') + ' ' + ({ W: 'win', D: 'draw', L: 'loss' }[i.result] || '') : ''}`)}">
      <span class="dn">${d}</span>${i.league.logo ? `<img class="cal-lg" src="${esc(i.league.logo)}" alt="" title="${esc(i.league.name)}" loading="lazy">` : ''}<span class="ha">${i.home ? 'H' : 'A'}</span>
      <img class="cal-op" src="${esc(i.opp.logo)}" alt="" loading="lazy"><span class="cal-opn">${esc(i.opp.name)}</span>${bottom}${list.length > 1 ? `<span class="cal-more">+${list.length - 1}</span>` : ''}</button>`;
  }
  const label = m.toLocaleDateString([], { month: 'long', year: 'numeric' });
  const played = inMonth.filter(i => i.result), w = played.filter(i => i.result === 'W').length, dr = played.filter(i => i.result === 'D').length, l = played.filter(i => i.result === 'L').length;
  return `<div class="cal-head"><button class="dnav" data-act="calmove" data-to="-1" aria-label="Previous month">${flIcon('left', 16)}</button><h4>${esc(label)}</h4><button class="dnav" data-act="calmove" data-to="1" aria-label="Next month">${flIcon('right', 16)}</button>
      <button class="btn ghost" data-act="caltoday">This month</button></div>
    <div class="cal-legend"><span><i class="ha-dot home">H</i>Home</span><span><i class="ha-dot away">A</i>Away</span>${played.length ? `<span class="cal-rec">${w}W · ${dr}D · ${l}L this month</span>` : ''}</div>
    <div class="cal-grid" role="grid" aria-label="${esc(label)} fixtures">${wk.map(x => `<div class="cal-wd" role="columnheader">${esc(x)}</div>`).join('')}${cells}</div>
    <div class="sub-h"><h5>${esc(label)}</h5><small>${inMonth.length} match${inMonth.length === 1 ? '' : 'es'}</small></div>
    ${inMonth.map(i => `<button class="agenda" data-calopen="${items.indexOf(i)}"><span class="ag-d"><b>${i.date.getDate()}</b>${esc(i.date.toLocaleDateString([], { weekday: 'short' }))}</span>
      ${i.league.logo ? `<img class="ag-lg" src="${esc(i.league.logo)}" alt="">` : '<span class="ag-lg"></span>'}<span class="ha ${i.home ? 'home' : 'away'}">${i.home ? 'H' : 'A'}</span>
      <img class="ag-op" src="${esc(i.opp.logo)}" alt=""><span class="ag-n">${i.home ? 'vs' : 'at'} <strong>${esc(i.opp.name)}</strong><small>${esc(i.league.name)}</small></span>
      <span class="ag-r">${i.score ? `<span class="cal-res ${i.result || ''}">${esc(i.score.join('–'))}</span>` : esc(i.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span></button>`).join('') || '<p class="note">No matches this month.</p>'}`;
}
function openCalItem(v, idx){
  const i = v.calItems?.[idx]; if (!i) return;
  if (i.open.fm) return openFMMatch(i.open.fm);
  const m = norm(i.open.espn, i.open.slug || 'all'); if (!m) return;
  if (!S.events.has(m.id)) S.extra.set(m.id, m);
  select(m.id);
}

/* ---------- prediction checkpoints: a day before and 30 minutes before kick-off ---------- */
// At each checkpoint the app re-reads the lineups (predicted a day out, usually confirmed ~1 hour before)
// and the injury list, re-runs the prediction, and keeps a snapshot so you can see how it moved and why.
const DAY = 864e5, HALF_HOUR = 18e5;
const CHECKPOINTS = [['day', DAY, 'Day before'], ['final', HALF_HOUR, '30 min before']];
function stageDue(e, now = Date.now()){
  const to = e.date - now;
  if (e.state !== 'pre' || to <= 0) return null;
  return to <= HALF_HOUR ? 'final' : to <= DAY ? 'day' : null;
}
const snapsOf = e => store.get(`fl.snap.${e.id}`, []);
// re-read lineups and injuries; fresh = skip the in-page caches
async function ensureTeamNews(e, fresh){
  if (S.serverOK === false) return;
  const jobs = [];
  if (fresh || !e.news) {
    e.news = e.news || { home: null, away: null };
    for (const side of ['home', 'away']) jobs.push(getJSON(`/api/tm/squad?team=${encodeURIComponent(e[side].full || e[side].name)}${fresh ? '&t=' + Date.now() : ''}`)
      .then(d => { if (!d.error) e.news[side] = d; else e.news[side] = e.news[side] || { error: true } }).catch(() => { e.news[side] = e.news[side] || { error: true } }));
  }
  if (e.src === 'fm') { if (fresh) jobs.push(fmSummary(e).then(d => { if (S.sel === e.id) S.summary = d }).catch(() => {})) }
  else if (fresh || !e.fm || e.fm.error) jobs.push(fmLineup(e.home.full || e.home.name, e.away.full || e.away.name, e.date, fresh)
    .then(d => { e.fm = d }).catch(() => { if (!e.fm) e.fm = { error: true } }));
  if (KX[e.slug]) jobs.push(loadMatchOdds(e).catch(() => {}));
  await Promise.allSettled(jobs);
}
// how much of a side's best eleven (by Transfermarkt value) is actually starting
function lineupStrength(e, side){
  const lu = e.fm && !e.fm.loading && !e.fm.error ? e.fm[side] : null;
  const squad = e.news?.[side]?.players;
  if (!lu?.starters?.length || !squad?.length) return null;
  const vals = squad.map(p => p.value || 0).sort((a, b) => b - a);
  const full = vals.slice(0, 11).reduce((a, b) => a + b, 0), median = vals[Math.floor(vals.length / 2)] || 0;
  if (!full) return null;
  const starters = lu.starters.map(p => tmMatch(e.news[side], p.name));
  const xi = starters.reduce((a, m) => a + (m?.value ?? median), 0);
  const startingIds = new Set(starters.filter(Boolean).map(m => m.tmId));
  const missing = squad.filter(p => !startingIds.has(p.tmId) && (p.value || 0) >= (vals[10] || 0)).sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, 4)
    .map(p => ({ name: p.name, value: p.value, photo: p.photo, why: p.status ? p.status.text.replace(/ - Return.*$/, '') : 'not in the starting XI' }));
  return { r: Math.min(1.08, xi / full), missing };
}
function snapshot(e, stage){
  const P = predict(e); if (!P.ready) return null;
  const list = snapsOf(e);
  const s = { stage, at: Date.now(), final: P.final, pick: P.pick, top: P.top, score: P.score, lineup: P.lineup?.type || null, strength: P.strength ? 'recent' : null,
    rH: P.lineup?.rH ?? null, rA: P.lineup?.rA ?? null, outH: P.outH, outA: P.outA,
    missH: (P.lineup?.missH || []).map(m => m.name), missA: (P.lineup?.missA || []).map(m => m.name) };
  const i = list.findIndex(x => x.stage === stage);
  if (i >= 0) list[i] = s; else list.push(s);
  store.set(`fl.snap.${e.id}`, list.slice(-6));
  return s;
}
const watched = e => e.id === S.sel || S.picks.some(p => p.id === e.id) || isFav(e.home.id) || isFav(e.away.id);
let cpBusy = false;
async function runCheckpoints(){
  // with the server running, it writes the scheduled forecasts itself (forecast.js shows them)
  if (cpBusy || document.hidden || S.serverOK !== false) return; cpBusy = true;
  try {
    const now = Date.now(), seen = new Set();
    const pool = [...S.events.values(), ...S.extra.values()].filter(e => !seen.has(e.id) && seen.add(e.id));
    for (const e of pool) {
      const stage = stageDue(e, now); if (!stage || !watched(e)) continue;
      if (snapsOf(e).some(x => x.stage === stage)) continue;
      const before = snapsOf(e).slice(-1)[0];
      await ensureTeamNews(e, true);
      const s = snapshot(e, stage); if (!s) continue;
      if (stage === 'final' || (before && before.pick !== s.pick)) {
        const moved = before ? Math.round((s.final[s.pick] - (before.final[s.pick] || 0)) * 100) : 0;
        const t = document.createElement('div'); t.className = 'toast';
        t.innerHTML = `<b>${stage === 'final' ? 'Lineups' : 'Update'}</b><span>${esc(e.home.name)} v ${esc(e.away.name)}<br><span style="opacity:.75">${esc(pickLabel(e, s.pick))} · ${pct(s.top)}%${moved ? ` (${moved > 0 ? '+' : ''}${moved})` : ''}${s.lineup === 'standard' || s.lineup === 'confirmed' ? ' · lineups confirmed' : ''}</span></span>`;
        t.onclick = () => { S.tab = 'insight'; S.tabForced = true; select(e.id) };
        $('toasts').appendChild(t); setTimeout(() => t.remove(), 12000);
        $('announce').textContent = `Prediction updated for ${e.home.name} versus ${e.away.name}: ${pickLabel(e, s.pick)}, ${pct(s.top)} percent.`;
      }
      if (S.sel === e.id && S.tab === 'insight') renderSheet();
      if (S.page === 'picks') renderPicks();
    }
  } finally { cpBusy = false }
}
flSchedule.every('soccer:checkpoints', 60000, runCheckpoints);
setTimeout(runCheckpoints, 8000);

const LINEUP_LABEL = { standard: 'Confirmed lineups', confirmed: 'Confirmed lineups', predicted: 'Predicted lineups', lastStarting11: 'Last starting XI (predictions not out yet)' };
function teamNewsBlock(e, P){
  const lu = e.fm && !e.fm.loading && !e.fm.error ? e.fm : null;
  if (!lu && !e.news) return '';
  const confirmed = lu && (lu.type === 'standard' || lu.type === 'confirmed');
  const flagged = k => (lu?.[k]?.starters || []).filter(p => tmMatch(e.news?.[k], p.name)?.status);
  const pitch = lu ? xiPitch(['home','away'].map(k => ({ side: k, col: k === 'home' ? e.hc : e.ac, name: e[k].name, formation: lu[k]?.formation,
    players: xiFromFM(lu[k], e[k].full || e[k].name, e).map(p => { const m = tmMatch(e.news?.[k], p.name); return { ...p, photo: p.photo || m?.photo, warn: !!m?.status, note: m?.status ? `listed ${m.status.kind}: ${m.status.text}` : '' } }) })),
    confirmed ? 'Confirmed lineups' : 'Expected lineups') : '';
  const side = k => { const st = P.lineup?.[k === 'home' ? 'rH' : 'rA'], miss = P.lineup?.[k === 'home' ? 'missH' : 'missA'] || [];
    const out = (e.news?.[k]?.players || []).filter(p => p.status), fl = flagged(k);
    return `<div class="tn-side"><div class="head"><i style="background:var(--cmp-${k === 'home' ? 'h' : 'a'},${k === 'home' ? e.hc : e.ac})"></i>${esc(e[k].name)}${lu?.[k]?.formation ? `<small>${esc(lu[k].formation)}</small>` : ''}</div>
      ${st != null ? `<div class="tn-str"><span>Strength of starting XI</span><b class="num">${Math.round(st * 100)}%</b><i><em style="width:${Math.min(100, st * 100)}%;background:${k === 'home' ? e.hc : e.ac}"></em></i></div>` : ''}
      ${fl.length ? `<p class="tn-miss tn-warn-n"><span class="xp-warn" aria-hidden="true">!</span> ${fl.map(p => esc(p.last || p.name)).join(', ')} ${fl.length > 1 ? 'are' : 'is'} expected to start but listed as injured or suspended. The confirmed lineup 30 minutes before kick-off settles it.</p>` : ''}
      ${miss.length ? `<p class="tn-miss"><strong>Notable absences:</strong> ${miss.map(m => `${esc(m.name)} <span>(${esc(m.why)})</span>`).join(', ')}</p>` : ''}
      ${out.length ? `<ul class="tn-out">${out.slice(0, 6).map(p => `<li>${face(p.name, e[k].full, p.photo, 'mini')}<span>${esc(p.name)}<small>${esc(p.status.text.replace(/ - Return expected on /, ' · back '))}</small></span>${statusBadge(p.status, true)}</li>`).join('')}</ul>` : e.news?.[k]?.players ? `<p class="tn-miss">No injuries or suspensions reported.</p>` : ''}</div>` };
  return `<div class="sub-h"><h5>Team news</h5><small>${lu ? `<span class="conf ${confirmed ? 'high' : 'medium'}">${esc(LINEUP_LABEL[lu.type] || 'Lineups')}</span>` : 'Lineups not published yet'}</small></div>
    ${pitch}<div class="tn">${side('home')}${side('away')}</div>`;
}
function timelineBlock(e){
  const snaps = snapsOf(e), due = stageDue(e), to = e.date - Date.now();
  const nextCp = CHECKPOINTS.find(([k, ms]) => to > ms && !snaps.some(s => s.stage === k));
  const next = e.state !== 'pre' ? '' : nextCp ? `Next update: ${nextCp[2].toLowerCase()} kick-off, ${new Date(e.date - nextCp[1]).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`
    : due === 'day' && !snaps.some(s => s.stage === 'final') ? `Final update at ${new Date(e.date - HALF_HOUR).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, when lineups are usually confirmed` : '';
  const auto = watched(e) ? '' : ' Follow a team or save a pick to have this update automatically while the app is open.';
  if (!snaps.length && !next) return '';
  return `<div class="sub-h"><h5>Prediction updates</h5><small>${esc(next)}</small></div>
    ${snaps.length ? `<ol class="cp">${snaps.map((s, i) => { const prev = snaps[i - 1], d = prev ? Math.round((s.final[s.pick] - (prev.final[s.pick] || 0)) * 100) : null;
      return `<li><span class="cp-dot ${s.stage}"></span><div><strong>${esc(CHECKPOINTS.find(c => c[0] === s.stage)?.[2] || 'Earlier')}</strong> <small>${esc(new Date(s.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }))}${s.lineup ? ' · ' + esc((LINEUP_LABEL[s.lineup] || '').replace(/ \(.*\)/, '')) : ''}</small>
        <p>${esc(pickLabel(e, s.pick))} · ${pct(s.top)}%${d ? ` <em class="${d > 0 ? 'up' : 'down'}">${d > 0 ? flIcon('up', 12, { label: 'Up' }) : flIcon('down', 12, { label: 'Down' })}${Math.abs(d)}</em>` : ''} · ${esc(s.score.join('–'))}${prev && prev.pick !== s.pick ? ' · <em class="down">pick changed</em>' : ''}</p>
        ${(s.missH.length || s.missA.length) ? `<small>Missing: ${esc([...s.missH, ...s.missA].join(', '))}</small>` : ''}</div></li>` }).join('')}</ol>` : ''}
    <p class="pf-hint">Updates run 24 hours and 30 minutes before kick-off while Floodlight is open on any of your devices.${auto}</p>`;
}

/* ---------- match predictions ---------- */
// A small, explainable model: each side's expected goals come from its scoring and conceding rates in the league
// table (shrunk toward the league average early in a season), nudged for home advantage, recent form and injuries.
// A Poisson grid turns expected goals into win / draw / loss chances, over 2.5, both teams to score and likely scores.
// Where Kalshi trades the match, the shown prediction blends the model with the market price.
// the soccer model's constants live in model/soccer.js (flModel.soccer.C)
S.standCache = {}; S.standFail = {};
S.picks = store.get('fl.picks', []);
// the league whose table a match is read against: its own, or the one its summary (or the list's league index) named
const tableSlug = e => e.summarySlug || e.slug;
function standingsFor(slug){
  // "all" is ESPN's list of every competition, not a league: it has no table and ESPN answers HTTP 400 (live review,
  // 5:40 AM ET Dec 9: that 400 read as "The league table didn't load"). No request; the match predicts as a
  // competition with no table until its real league is known.
  if (!slug || slug === 'all') return {};
  // a table that failed to load is remembered as failed (so predict() can say so) and asked for again after 5 minutes
  const was = S.standCache[slug];
  if (was && !(S.standFail[slug] && Date.now() - S.standFail[slug] > 5 * 60000)) return was.loading ? null : was;
  S.standCache[slug] = { loading: true };
  const done = (map, failed) => { S.standCache[slug] = map; if (failed) S.standFail[slug] = Date.now(); else delete S.standFail[slug]; rerenderPredictions() };
  if (FM_SOURCE[slug]) {
    const use = L => { const m = {}; for (const r of L?.table || []) { const [gf, ga] = String(r.goals || '0-0').split('-').map(Number); m['fm' + r.id] = { gp: r.played, w: r.wins, d: r.draws, l: r.losses, gf, ga, pts: r.pts, rank: r.rank } } return m };
    (S.fmLeague?.[slug] ? Promise.resolve() : loadFMDay(slug)).then(() => done(use(S.fmLeague?.[slug]))).catch(() => done({}, true));
  } else {
    cj(`${BASE2}/${slug}/standings`).then(d => {
      const m = {};
      for (const g of (d.children?.length ? d.children : d.standings ? [d] : [])) for (const x of g.standings?.entries || []) {
        const v = n => +((x.stats || []).find(s => s.name === n)?.value) || 0;
        m[x.team?.id] = { gp: v('gamesPlayed'), w: v('wins'), d: v('ties'), l: v('losses'), gf: v('pointsFor'), ga: v('pointsAgainst'), pts: v('points'), rank: v('rank') };
      }
      done(m);
    }).catch(() => done({}, true));
  }
  return null;
}
// A team's recent results in all competitions (ESPN's team schedule, the feed the team page reads), for the
// no-table fallback in predict(). Failed: remembered and asked for again after 5 minutes, like a table.
S.recentCache = {};
function recentFor(id){
  if (id == null || id === '') return { failed: true };
  const was = S.recentCache[id];
  if (was && !(was.failed && Date.now() - was.failed > 5 * 60000)) return was;
  S.recentCache[id] = { loading: true };
  cj(`${BASE}/all/teams/${id}/schedule`).then(d => { S.recentCache[id] = { events: d.events || [] } })
    .catch(() => { S.recentCache[id] = { failed: Date.now() } }).finally(rerenderPredictions);
  return S.recentCache[id];
}
// Safety net: however many loads finish, the open match redraws at most a few times a second.
let rrT, rrLast = 0; function rerenderPredictions(){ clearTimeout(rrT); rrT = setTimeout(() => { rrLast = Date.now();
  if (S.page === 'picks') renderPicks();
  if (S.mdWait && S.sport === 'soccer' && !S.page && !window.flPages?.current?.() && !window.flHub?.on?.()) { S.mdWait = false; render() }   // the hub's cards were waiting on a table
  if (S.sel && (S.tab === 'insight' || S.tab === 'centre') && S.stack[S.stack.length-1]?.type === 'match') renderSheet();
}, Math.max(60, 400 - (Date.now() - rrLast))) }
const formPts = flModel.soccer.formPts;
const { poisPmf: pois } = flCore;
function predict(e){
  const lg = tableSlug(e); let tbl = standingsFor(lg), tableFrom = null;
  const key = side => e.src === 'fm' ? e[side].id : e[side].id;
  // a cup (a table with no rows): with game models v2 on, the league table both teams play in, if the page has it
  if (tbl && !Object.values(tbl).some(r => r.gp) && flModel.blend.flagV2()) {
    const ok = Object.fromEntries(Object.entries(S.standCache || {}).filter(([k]) => !S.standFail?.[k]));
    const alt = flModel.soccer.sharedTable(ok, key('home'), key('away'), lg);
    if (alt) { tbl = alt.table; tableFrom = alt.slug }
  }
  let H = tbl?.[key('home')], A = tbl?.[key('away')];
  let rows = tbl ? Object.values(tbl).filter(r => r.gp) : [];
  // Honest "not ready": no table yet, a table that failed, or a league table without one of the two sides is not a
  // prediction. Kept on purpose: a competition with no table at all (a cup) still predicts from form and the market,
  // and keyFactors() says so in words, but only when at least one of those is there.
  const ml0 = S.odds.get(e.id)?.ml, hasMarket = !!(ml0?.home && ml0?.away), hasForm = formPts(e.home.form) != null && formPts(e.away.form) != null;
  let reason = !tbl ? 'loading' : S.standFail?.[lg] ? 'standings-failed' : rows.length && (!H || !A) ? 'team-missing' : !rows.length && !hasMarket && !hasForm ? 'no-inputs' : null;
  // No usable table (it failed, a side is missing, or a cup with no shared table): with game models v2 on, each side's
  // own last results in all competitions stand in, labelled lower confidence. Not enough results keeps the reason.
  let strength = null; const why0 = reason, noTable = reason === 'standings-failed' || reason === 'team-missing' || (tbl && !rows.length && !tableFrom);
  if (noTable && e.src !== 'fm' && flModel.blend.flagV2()) {
    const rh = recentFor(key('home')), ra = recentFor(key('away'));
    if (rh.loading || ra.loading) reason = 'loading';
    else if (rh.events && ra.events) {
      const RH = flModel.soccer.recentRow(rh.events, key('home'), e.id), RA = flModel.soccer.recentRow(ra.events, key('away'), e.id);
      if (RH && RA) { H = RH; A = RA; rows = [RH, RA]; reason = null; strength = { why: why0 === 'standings-failed' ? 'failed' : why0 === 'team-missing' ? 'missing' : 'none',
        lgH: RH.league, lgA: RA.league, cross: !!(RH.league && RA.league && RH.league !== RA.league) } }
    }
  }
  const outH = (e.news?.home?.players || []).filter(p => p.status).length, outA = (e.news?.away?.players || []).filter(p => p.status).length;
  const sH = lineupStrength(e, 'home'), sA = lineupStrength(e, 'away');
  // the math is in model/soccer.js; this reads the page and passes the inputs
  // recent results already hold the last five, so form isn't counted a second time on top of them
  const M = flModel.soccer.model({ H, A, rows, formH: strength ? null : e.home.form, formA: strength ? null : e.away.form, outH, outA, sH, sA, ml: S.odds.get(e.id)?.ml, v2: flModel.blend.flagV2('soccerDC') });
  const lineup = sH && sA ? { type: e.fm?.type, rH: sH.r, rA: sA.r, missH: sH.missing, missA: sA.missing } : e.fm?.type ? { type: e.fm.type } : null;
  return { ready: !reason, reason, H, A, ...M, outH, outA, lineup, tableFrom, tableName: tableFrom ? LG[tableFrom]?.name || tableFrom : null, strength, lowConf: !!strength };
}
// the label on any prediction that rests on recent results instead of a table
const lowTag = P => P.lowConf ? ` <small class="fc-tag low" title="No usable league table: built from each side's recent results, not adjusted for the level of opposition">Lower confidence</small>` : '';
// why a prediction rests on recent results, in one or two plain sentences (keyFactors and reasons)
function lowConfText(e, P){ const st = P.strength, lg = sl => LG[sl]?.name || null;
  const why = st.why === 'failed' ? 'The league table didn’t load' : st.why === 'missing' ? 'One of these teams isn’t in the league table' : 'This competition has no table the two teams share';
  return `${why}, so the model rates each side on its own recent results in all competitions.${st.cross ? ` They play in different leagues${lg(st.lgH) && lg(st.lgA) ? ` (${lg(st.lgH)} and ${lg(st.lgA)})` : ''}, and these numbers aren’t adjusted for the level of opposition.` : ' These numbers aren’t adjusted for the level of opposition.'}` }
/* the same reasoning as reasons(), cut into short cards for the prediction panel */
function keyFactors(e, P){
  const out = [], hn = e.home.name, an = e.away.name, ppg = r => r?.gp ? r.pts / r.gp : null;
  if (P.tableFrom) out.push({ ico: 'table', title: 'Table used', text: `This competition has no table, so the model uses the ${P.tableName} table, where both teams play.` });
  if (P.strength) out.push({ ico: 'info', title: 'Lower confidence', text: lowConfText(e, P) });
  if (P.strength) { const r = x => `${(x.gf / x.gp).toFixed(1)} and concede ${(x.ga / x.gp).toFixed(1)}`, gd = x => (x.gf - x.ga) / x.gp;
    out.push({ ico: 'goals', side: gd(P.H) > gd(P.A) + .1 ? 'home' : gd(P.A) > gd(P.H) + .1 ? 'away' : '', title: 'Recent results', text: `Over their last ${P.H.gp}, ${hn} won ${P.H.w}, drew ${P.H.d}, lost ${P.H.l}, and score ${r(P.H)} a game. Over their last ${P.A.gp}, ${an} won ${P.A.w}, drew ${P.A.d}, lost ${P.A.l}, and score ${r(P.A)}.` }) }
  else if (P.H?.gp && P.A?.gp) {
    const a = ppg(P.H), b = ppg(P.A);
    if (Math.abs(a - b) >= .05) out.push({ ico: 'table', side: a > b ? 'home' : 'away', title: 'League standing', text: `${a > b ? hn : an} take ${Math.max(a, b).toFixed(2)} points a game against ${Math.min(a, b).toFixed(2)}${P.H.rank && P.A.rank ? `, ${ord(a > b ? P.H.rank : P.A.rank)} against ${ord(a > b ? P.A.rank : P.H.rank)} in the table` : ''}.` });
    const gH = P.H.gf / P.H.gp, gA = P.A.gf / P.A.gp, cH = P.H.ga / P.H.gp, cA = P.A.ga / P.A.gp;
    out.push({ ico: 'goals', side: gH - cH > gA - cA + .1 ? 'home' : gA - cA > gH - cH + .1 ? 'away' : '', title: 'Attack and defence', text: `${hn} score ${gH.toFixed(1)} and concede ${cH.toFixed(1)} a game. ${an} score ${gA.toFixed(1)} and concede ${cA.toFixed(1)}.` });
  } else out.push({ ico: 'info', title: 'No league table', text: `There is no table for this competition, so both sides start as average and form and the market carry more weight.` });
  if (P.fh != null && P.fa != null) out.push({ ico: 'form', side: Math.abs(P.fh - P.fa) > .15 ? (P.fh > P.fa ? 'home' : 'away') : '', title: 'Recent form', text: `${hn} ${(e.home.form || '').slice(-5)}, ${an} ${(e.away.form || '').slice(-5)} over the last five.` });
  out.push({ ico: 'home', side: 'home', title: 'Home advantage', text: `${hn} are at home, worth roughly a 10% lift to the goals they are expected to score.` });
  if (P.lineup?.rH != null) { const conf = P.lineup.type === 'standard' || P.lineup.type === 'confirmed', miss = l => l.length ? ` without ${l.slice(0, 2).map(x => x.name).join(' and ')}` : '';
    out.push({ ico: 'squad', side: Math.abs(P.lineup.rH - P.lineup.rA) > .08 ? (P.lineup.rH > P.lineup.rA ? 'home' : 'away') : '', title: conf ? 'Confirmed lineups' : 'Predicted lineups', text: `${hn} field ${Math.round(P.lineup.rH * 100)}% of their strongest eleven${miss(P.lineup.missH)}. ${an} field ${Math.round(P.lineup.rA * 100)}%${miss(P.lineup.missA)}.` }) }
  else if (P.outH || P.outA) out.push({ ico: 'squad', side: P.outH === P.outA ? '' : P.outH < P.outA ? 'home' : 'away', title: 'Missing players', text: `${hn} have ${P.outH} out, ${an} have ${P.outA}.` });
  if (P.market) { const fav = ['home', 'draw', 'away'].reduce((a, b) => P.market[b] > P.market[a] ? b : a);
    out.push({ ico: 'market', side: fav === 'draw' ? '' : fav, title: 'The market', text: `Kalshi traders ${fav === 'draw' ? 'see a draw as the likeliest result' : `make ${e[fav].name} the favourite`} at ${pct(P.market[fav])}%. The model alone says ${pct(P.model[fav])}%.` }) }
  return out;
}
// one plain sentence for a two-way prediction, shared by the other sports
function bbLine(e, P, solo){ const fav = e[P.pick].name, other = e[P.pick === 'home' ? 'away' : 'home'].name, are = solo ? 'is' : 'are', have = solo ? 'has' : 'have';
  return P.top >= .72 ? `${fav} ${are} the clear favourite${solo ? '' : 's'}. An upset would be a surprise.` : P.top >= .6 ? `${fav} ${are} favoured, but ${other} ${have} a real chance.` : `Close to a coin flip. ${fav} ${have} a slight edge.` }
const pickLabel = (e, k) => k === 'draw' ? 'Draw' : `${e[k].name} win`;
const ord = n => n + (['th','st','nd','rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]);
function reasons(e, P){
  const out = [], hn = e.home.name, an = e.away.name, ppg = r => r?.gp ? r.pts / r.gp : null;
  if (P.tableFrom) out.push(`This competition has no table, so the model uses the ${P.tableName} table, where both teams play.`);
  if (P.strength) out.push(`Lower confidence. ${lowConfText(e, P)}`, `Last ${P.H.gp}: ${hn} ${P.H.w}-${P.H.d}-${P.H.l}, ${P.H.gf} scored and ${P.H.ga} conceded. Last ${P.A.gp}: ${an} ${P.A.w}-${P.A.d}-${P.A.l}, ${P.A.gf} scored and ${P.A.ga} conceded.`);
  else if (P.H?.gp && P.A?.gp) {
    const a = ppg(P.H), b = ppg(P.A);
    out.push(`${a > b ? hn : an} take more points per game (${Math.max(a, b).toFixed(2)} vs ${Math.min(a, b).toFixed(2)})${P.H.rank && P.A.rank ? `, sitting ${ord(a > b ? P.H.rank : P.A.rank)} against ${ord(a > b ? P.A.rank : P.H.rank)}` : ''}.`);
    const gH = P.H.gf / P.H.gp, gA = P.A.gf / P.A.gp, cH = P.H.ga / P.H.gp, cA = P.A.ga / P.A.gp;
    out.push(`${hn} score ${gH.toFixed(1)} and concede ${cH.toFixed(1)} a game; ${an} score ${gA.toFixed(1)} and concede ${cA.toFixed(1)}.`);
    if (Math.min(P.H.gp, P.A.gp) < 6) out.push(`It's early in the season (${Math.min(P.H.gp, P.A.gp)} games), so these numbers are pulled toward the league average and carry less weight.`);
  } else out.push(`There's no league table for this competition, so the model treats both sides as average and leans on form and the market.`);
  if (P.fh != null || P.fa != null) {
    const f = (n, s) => s ? `${n} ${s.slice(-5).split('').join('')}` : null;
    out.push(`Recent form: ${[f(hn, e.home.form), f(an, e.away.form)].filter(Boolean).join(', ')}${P.fh != null && P.fa != null && Math.abs(P.fh - P.fa) > .25 ? ` — a clear edge to ${P.fh > P.fa ? hn : an}` : ''}.`);
  }
  out.push(`${hn} are at home, worth roughly a 10% boost to their expected goals.`);
  if (P.lineup?.rH != null) {
    const conf = P.lineup.type === 'standard' || P.lineup.type === 'confirmed';
    const m = (n, l) => l.length ? ` without ${l.slice(0, 2).map(x => x.name).join(' and ')}` : '';
    out.push(`${conf ? 'Confirmed' : 'Predicted'} lineups: ${hn} field ${Math.round(P.lineup.rH * 100)}% of their strongest eleven${m(hn, P.lineup.missH)}, ${an} ${Math.round(P.lineup.rA * 100)}%${m(an, P.lineup.missA)}.${Math.abs(P.lineup.rH - P.lineup.rA) > .08 ? ` That tilts things toward ${P.lineup.rH > P.lineup.rA ? hn : an}.` : ''}`);
  } else if (P.outH || P.outA) out.push(`Missing players: ${hn} ${P.outH}, ${an} ${P.outA}${P.outH !== P.outA ? `, which slightly favours ${P.outH < P.outA ? hn : an}` : ''}.`);
  out.push(`Expected goals: ${hn} ${P.lh.toFixed(2)}, ${an} ${P.la.toFixed(2)}.`);
  if (P.market) {
    const fav = ['home', 'draw', 'away'].reduce((a, b) => P.market[b] > P.market[a] ? b : a);
    const gap = ['home', 'draw', 'away'].map(k => [k, P.model[k] - P.market[k]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    out.push(`Kalshi traders ${fav === 'draw' ? 'see a draw as the most likely result' : `make ${e[fav].name} the favourite`} at ${pct(P.market[fav])}%.${Math.abs(gap[1]) >= .05 ? ` The model is ${gap[1] > 0 ? 'more' : 'less'} confident than the market on ${gap[0] === 'draw' ? 'a draw' : e[gap[0]].name + ' winning'} (${pct(P.model[gap[0]])}% vs ${pct(P.market[gap[0]])}%).` : ' The model broadly agrees.'}`);
  }
  if (P.v2) out.push('Low scores use the Dixon-Coles correction (0-0 and 1-1 a little likelier than two independent scorers), as the scheduled forecasts do.');
  return out;
}
const RG = `<p class="rg">Predictions are estimates for analysis and fun, not financial advice, and no result is ever certain. If you bet, only stake what you can afford to lose. If gambling stops being fun, help is available, for example at 1-800-GAMBLER in the US.</p>`;
function probBar(e, f){
  return `<div class="pbar" role="img" aria-label="${esc(`${e.home.name} ${pct(f.home)} percent, draw ${pct(f.draw)} percent, ${e.away.name} ${pct(f.away)} percent`)}">
    <i style="flex-grow:${f.home};background:var(--cmp-h,${e.hc})"><span>${pct(f.home)}%</span></i><i style="flex-grow:${f.draw};background:var(--draw)"><span>${pct(f.draw)}%</span></i><i style="flex-grow:${f.away};background:var(--cmp-a,${e.ac})"><span>${pct(f.away)}%</span></i></div>`;
}
/* the full picture behind a soccer prediction: every scoreline, and every market that falls out of it */
const DC_RHO = flModel.soccer.C.DC_RHO;   // low scores are a little more linked than plain Poisson says (Dixon-Coles)
function scoreGrid(P){
  const N = 9, g = []; let wh = 0, wd = 0, wa = 0;
  for (let i = 0; i <= N; i++) { g.push([]); for (let j = 0; j <= N; j++) {
    const tau = !i && !j ? 1 - P.lh * P.la * DC_RHO : !i && j === 1 ? 1 + P.lh * DC_RHO : i === 1 && !j ? 1 + P.la * DC_RHO : i === 1 && j === 1 ? 1 - DC_RHO : 1;
    const p = pois(i, P.lh) * pois(j, P.la) * Math.max(.2, tau); g[i].push(p); if (i > j) wh += p; else if (i === j) wd += p; else wa += p } }
  // tilt the grid so its home/draw/away totals equal the headline numbers, which also carry the market and the lineups
  const kh = P.final.home / wh, kd = P.final.draw / wd, ka = P.final.away / wa;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) g[i][j] *= i > j ? kh : i === j ? kd : ka;
  return g;
}
function predDepthData(P){
  const g = scoreGrid(P), sum = f => { let s = 0; for (let i = 0; i < g.length; i++) for (let j = 0; j < g.length; j++) if (f(i, j)) s += g[i][j]; return s };
  const f = P.final, tot = [0, 1, 2, 3, 4].map(n => sum((i, j) => i + j === n)); tot.push(Math.max(0, 1 - tot.reduce((a, b) => a + b, 0)));
  const margin = [-3, -2, -1, 0, 1, 2, 3].map(m => [m, sum((i, j) => m === -3 ? i - j <= -3 : m === 3 ? i - j >= 3 : i - j === m)]);
  return { g, tot, margin, o15: sum((i, j) => i + j > 1), o25: P.o25 ?? sum((i, j) => i + j > 2), o35: sum((i, j) => i + j > 3), btts: P.btts ?? sum((i, j) => i && j),
    csH: sum((i, j) => !j), csA: sum((i, j) => !i), nilH: sum((i, j) => i > j && !j), nilA: sum((i, j) => j > i && !i),
    dnbH: f.home / (f.home + f.away), dnbA: f.away / (f.home + f.away), hx: f.home + f.draw, xa: f.away + f.draw, ha: f.home + f.away,
    h2: sum((i, j) => i >= 2), a2: sum((i, j) => j >= 2) };
}
const fairUS = p => p <= 0 || p >= 1 ? '—' : p >= .5 ? '−' + Math.round(100 * p / (1 - p)) : '+' + Math.round(100 * (1 - p) / p);
function predDepth(e, P, part){
  const D = predDepthData(P), hn = e.home.abbr || e.home.name, an = e.away.abbr || e.away.name, H = esc(e.home.name), A = esc(e.away.name);
  const top = Math.max(...D.g.slice(0, 6).flatMap(r => r.slice(0, 6)));
  const cell = (i, j) => { const p = D.g[i][j], on = i === P.score[0] && j === P.score[1];
    return `<i class="${i > j ? 'h' : i < j ? 'a' : 'd'}${on ? ' on' : ''}" style="--v:${(p / top).toFixed(3)}" tabindex="0" data-tip="${H} ${i}–${j} ${A} · ${(p * 100).toFixed(1)}% · fair ${fairUS(p)}"><b class="num">${p >= .005 ? Math.round(p * 100) : ''}</b></i>` };
  const grid = `<div class="sg" role="img" aria-label="Chance of every scoreline up to five goals each" style="--hc:${e.hc};--ac:${e.ac}">
      <span class="sg-x">${esc(an)} goals</span><span class="sg-y">${esc(hn)} goals</span>
      <div class="sg-g"><u></u>${[0, 1, 2, 3, 4, 5].map(j => `<u class="num">${j}</u>`).join('')}
        ${[0, 1, 2, 3, 4, 5].map(i => `<u class="num">${i}</u>` + [0, 1, 2, 3, 4, 5].map(j => cell(i, j)).join('')).join('')}</div>
      <p class="sg-k"><span><i style="background:var(--cmp-h,${e.hc})"></i>${H} win</span><span><i style="background:var(--draw)"></i>Draw</span><span><i style="background:var(--cmp-a,${e.ac})"></i>${A} win</span><span class="sg-n">Numbers are % chance. Hover a square for the fair price.</span></p></div>`;
  const tmax = Math.max(...D.tot), totals = `<div class="gd" role="img" aria-label="Chance of each total number of goals">${D.tot.map((p, n) =>
      `<div class="gd-c${p === tmax ? ' on' : ''}" data-tip="${n === 5 ? '5 or more' : n} goal${n === 1 ? '' : 's'} · ${(p * 100).toFixed(1)}%"><b class="num">${pct(p)}%</b><i style="height:${Math.max(4, p / tmax * 100).toFixed(1)}%"></i><span class="num">${n === 5 ? '5+' : n}</span></div>`).join('')}</div>`;
  const mmax = Math.max(...D.margin.map(x => x[1])), margins = `<div class="gd mg" role="img" aria-label="Chance of each winning margin" style="--hc:${e.hc};--ac:${e.ac}">${D.margin.map(([m, p]) =>
      `<div class="gd-c ${m > 0 ? 'h' : m < 0 ? 'a' : 'd'}" data-tip="${m === 0 ? 'Draw' : `${m > 0 ? H : A} by ${Math.abs(m)}${Math.abs(m) === 3 ? ' or more' : ''}`} · ${(p * 100).toFixed(1)}%"><b class="num">${pct(p)}%</b><i style="height:${Math.max(4, p / mmax * 100).toFixed(1)}%"></i><span class="num">${m === 0 ? 'X' : (Math.abs(m) === 3 ? '3+' : Math.abs(m))}</span></div>`).join('')}
      <small class="mg-l">${esc(an)} by</small><small class="mg-r">${esc(hn)} by</small></div>`;
  const row = (label, p) => `<div class="mk-r"><span>${label}</span><i><s style="width:${(p * 100).toFixed(1)}%"></s></i><b class="num">${pct(p)}%</b><em class="num">${fairUS(p)}</em></div>`;
  const group = (t, rows) => `<div class="mk-g"><h6>${t}</h6>${rows.map(r => row(...r)).join('')}</div>`;
  const markets = `<div class="mk">${group('Result', [[`${H}`, P.final.home], ['Draw', P.final.draw], [`${A}`, P.final.away]])}
      ${group('Double chance', [[`${esc(hn)} or draw`, D.hx], [`${esc(an)} or draw`, D.xa], ['No draw', D.ha]])}
      ${group('Draw no bet', [[H, D.dnbH], [A, D.dnbA]])}
      ${group('Total goals', [['Over 1.5', D.o15], ['Over 2.5', D.o25], ['Over 3.5', D.o35], ['Under 2.5', 1 - D.o25]])}
      ${group('Goals by team', [['Both teams score', D.btts], [`${esc(hn)} score 2+`, D.h2], [`${esc(an)} score 2+`, D.a2]])}
      ${group('Clean sheets', [[`${esc(hn)} clean sheet`, D.csH], [`${esc(an)} clean sheet`, D.csA], [`${esc(hn)} win to nil`, D.nilH], [`${esc(an)} win to nil`, D.nilA]])}</div>`;
  if (part === 'mk') return `<div class="sub-h"><h5>Every market</h5><small>Chance · fair price</small></div><p class="pv-lead">The fair price is what the odds would be with no bookmaker margin. A book offering better than this is good value by the model.</p>${markets}`;
  return `<div class="sub-h"><h5>Every scoreline</h5><small>${P.lh.toFixed(2)} v ${P.la.toFixed(2)} expected goals</small></div><p class="pv-lead">Each square is one final score. Brighter means more likely, and the outlined square is the single likeliest.</p>${grid}
    <div class="pd-2"><div><div class="sub-h"><h5>Total goals</h5></div>${totals}</div><div><div class="sub-h"><h5>Winning margin</h5></div>${margins}</div></div>`;
}
// What if: slide either attack up or down and the chances, the likely score and the goal markets follow.
const wiCalc = flModel.soccer.whatIf;   // model/soccer.js
// players out, soccer: each player's share of the best eleven's Transfermarkt value stands in for his share of the attack
function soccerOutHTML(e, P){
  if (typeof flPredDeep === 'undefined' || !P?.lh) return '';
  const side = k => { const sq = (e.news?.[k]?.players || []).filter(p => p.value).sort((a, b) => b.value - a.value), xi = sq.slice(0, 11).reduce((a, p) => a + p.value, 0) || 1;
    return sq.slice(0, 14).map(p => ({ name: p.name, share: Math.min(.3, p.value / xi), note: [p.position, p.valueText || ''].filter(Boolean).join(' · ') })) };
  return `<div class="wx-soccer"><div class="wi-h"><h5>Players out</h5><small>Mark who misses the match</small></div>` + flPredDeep.whatIfOnly({ key: 'soc:' + e.id, home: { name: e.home.name, short: e.home.abbr || e.home.name }, away: { name: e.away.name, short: e.away.abbr || e.away.name },
    model: { kind: 'poisson', mean: [P.lh, P.la], unit: 'goals', draw: true, replace: .6 }, roster: async () => ({ home: side('home'), away: side('away') }),
    method: "How it's estimated: each player's share of his team's best eleven by Transfermarkt value stands in for his share of its goal threat. When he is out the team keeps 60% of that, and the goal expectations, win, draw and loss chances are recomputed." }) + '</div>';
}
function whatIfHTML(e, P){
  const w = S.wi?.id === e.id ? S.wi : { h: 0, a: 0 };
  const sl = (k, name, col) => `<label class="wi-s" style="--c:${col}"><span>${esc(name)} attack</span><input type="range" min="-50" max="50" step="5" value="${w[k]}" data-wi="${k}" aria-label="${esc(name)} attack, percent change"><b class="num" data-wiv="${k}">${w[k] > 0 ? '+' : ''}${w[k]}%</b></label>`;
  return `<div class="wi" id="wi" data-id="${esc(e.id)}" data-lh="${P.lh}" data-la="${P.la}" data-f="${P.final.home},${P.final.draw},${P.final.away}" style="--hc:${e.hc};--ac:${e.ac}">
    <div class="wi-h"><h5>What if</h5><small>Slide an attack up or down and watch the match tilt</small><button class="linkbtn" data-act="wireset">Reset</button></div>
    ${sl('h', e.home.abbr || e.home.name, e.hc)}${sl('a', e.away.abbr || e.away.name, e.ac)}
    <div class="pbar wi-bar" aria-hidden="true"><i data-wib="home" style="background:var(--cmp-h,${e.hc})"><span></span></i><i data-wib="draw" style="background:var(--draw)"><span></span></i><i data-wib="away" style="background:var(--cmp-a,${e.ac})"><span></span></i></div>
    <div class="wi-out" aria-live="polite"><div><b class="num" data-wio="xg"></b><span>Expected goals</span></div><div><b class="num" data-wio="score"></b><span>Likeliest score</span></div><div><b class="num" data-wio="o25"></b><span>Over 2.5</span></div><div><b class="num" data-wio="btts"></b><span>Both score</span></div></div></div>`;
}
function wiPaint(){
  const el = document.getElementById('wi'); if (!el) return;
  const w = S.wi?.id === el.dataset.id ? S.wi : { h: 0, a: 0 }, lh0 = +el.dataset.lh, la0 = +el.dataset.la, f = el.dataset.f.split(',').map(Number);
  const lh = lh0 * (1 + w.h / 100), la = la0 * (1 + w.a / 100), base = wiCalc(lh0, la0), now = wiCalc(lh, la);
  // keep the headline numbers (which carry the market and the lineups) as the starting point, and move them by how much the goal model moved
  const raw = ['home', 'draw', 'away'].map((k, i) => f[i] * now[k] / Math.max(1e-6, base[k])), t = raw.reduce((a, b) => a + b, 0);
  ['home', 'draw', 'away'].forEach((k, i) => { const seg = el.querySelector(`[data-wib="${k}"]`), p = raw[i] / t; seg.style.flexGrow = p; seg.firstChild.textContent = pct(p) + '%' });
  const set = (k, v) => { el.querySelector(`[data-wio="${k}"]`).textContent = v };
  set('xg', `${lh.toFixed(2)}–${la.toFixed(2)}`); set('score', `${now.score[0]}–${now.score[1]}`); set('o25', pct(now.o25) + '%'); set('btts', pct(now.btts) + '%');
  for (const k of ['h', 'a']) { el.querySelector(`[data-wiv="${k}"]`).textContent = (w[k] > 0 ? '+' : '') + w[k] + '%'; const inp = el.querySelector(`[data-wi="${k}"]`); if (document.activeElement !== inp) inp.value = w[k]; inp.style.setProperty('--v', (w[k] + 50) + '%') }
  el.classList.toggle('moved', !!(w.h || w.a));
}
document.addEventListener('input', ev => { const k = ev.target.dataset?.wi; if (!k) return; const el = document.getElementById('wi'); if (!el) return;
  if (S.wi?.id !== el.dataset.id) S.wi = { id: el.dataset.id, h: 0, a: 0 }; S.wi[k] = +ev.target.value; wiPaint() });
function predEdge(e, P){
  let edge = '';
  if (P.market) {
    const ks = ['home', 'draw', 'away'].map(k => ({ k, g: P.model[k] - P.market[k] })).sort((a, b) => b.g - a.g), b = ks[0];
    const name = b.k === 'draw' ? 'the draw' : esc(e[b.k].name);
    edge = b.g >= .04 ? `<div class="edge up"><b>Model edge</b><p>The stats model rates ${name} at <strong class="num">${pct(P.model[b.k])}%</strong>, the market prices it at <strong class="num">${pct(P.market[b.k])}%</strong>. That is a <strong class="num">${pct(b.g)}</strong> point gap, with a fair price of <strong class="num">${fairUS(P.model[b.k])}</strong> against the market's <strong class="num">${fairUS(P.market[b.k])}</strong>.</p></div>`
      : `<div class="edge"><b>No edge</b><p>The stats model and the market are within ${Math.max(1, pct(Math.abs(b.g)))} points on every outcome, so the price looks fair.</p></div>`;
  }
  return edge;
}
function insightPane(e, lite){
  if (e.state === 'pre' && S.serverOK !== false && !e.tnLoading && (!e.news || (!e.fm && e.src !== 'fm'))) {
    e.tnLoading = true; ensureTeamNews(e, false).finally(() => { e.tnLoading = false; rerenderPredictions() });
  }
  if (e.state === 'pre' && !e.tnLoading && e.news) {
    const due = stageDue(e), snaps = snapsOf(e);
    if (due && !snaps.some(x => x.stage === due) && !e.cpLoading && e.cpTried !== due) { e.cpLoading = true; e.cpTried = due; ensureTeamNews(e, true).then(() => snapshot(e, due)).finally(() => { e.cpLoading = false; rerenderPredictions() }) }
    else if (!due && !snaps.length) snapshot(e, 'early');
  }
  if (KX[e.slug] && !S.odds.get(e.id)?.ml && oddsDue(e)) loadMatchOdds(e).then(rerenderPredictions).catch(() => {});
  let P = predict(e);
  if (!P.ready) return P.reason === 'loading' ? `<div class="skel" style="height:280px"></div>` : flCore.notReadyNote(P);
  P = fcApplySoccer(e, P);
  const post = e.state === 'post', hs = +e.home.score, as = +e.away.score;
  const actual = post ? (hs > as ? 'home' : hs < as ? 'away' : 'draw') : null;
  const myPick = S.picks.find(p => p.id === e.id);
  const PV = [['sum', 'Verdict'], ['why', 'Why'], ['wi', 'What if'], ['scores', 'Scorelines'], ['mk', 'Markets']], pv = PV.some(x => x[0] === S.pv) ? S.pv : 'sum';
  const nav = `<div class="pv-nav" role="tablist" aria-label="Prediction views">${PV.map(([k, l]) => `<button role="tab" aria-selected="${pv === k}" class="${pv === k ? 'on' : ''}" data-act="pv" data-to="${k}">${l}</button>`).join('')}</div>`;
  const fav = P.pick === 'draw' ? null : e[P.pick].name, other = P.pick === 'home' ? e.away.name : e.home.name;
  const line = P.pick === 'draw' ? `Nothing between them. A draw is the single likeliest result.`
    : P.top >= .62 ? `${fav} are clear favourites. An upset would be a surprise.` : P.top >= .48 ? `${fav} are favourites, but ${other} have a real chance.` : `Close to a coin flip. ${fav} have a slight edge.`;
  let body = '';
  if (pv === 'sum' || lite) {
    const vdHTML = flPred({ key: 'soccer:' + e.id, home: { name: e.home.name, short: e.home.abbr || e.home.name, logo: e.home.logo, col: e.hc }, away: { name: e.away.name, short: e.away.abbr || e.away.name, logo: e.away.logo, col: e.ac },
      probs: P.final, pick: P.pick, pickLabel: pickLabel(e, P.pick), line, conf: P.conf, tag: fcTag(P) + lowTag(P), split: P.split, splitKey: 'soccer', score: P.score, scoreNote: 'The single likeliest final score.',
      extra: [{ v: `${P.lh.toFixed(1)}–${P.la.toFixed(1)}`, l: 'Expected goals' }, { v: pct(P.o25) + '%', l: 'Over 2.5 goals' }, { v: pct(P.btts) + '%', l: 'Both score' }],
      factors: lite ? null : keyFactors(e, P), my: myPick?.pick, final: post ? { actual, text: `finished ${e.home.score}–${e.away.score}` } : null, pickAttr: k => `data-act="mypick" data-to="${k}"` });
    const pgHTML = '';
    if (lite) return vdHTML + pgHTML;
    body = vdHTML + pgHTML + `${P.market ? `<div class="sub-h"><h5>Model vs market</h5><small>Kalshi</small></div>
      <div class="vs-table">${['home','draw','away'].map(k => { const g = P.model[k] - P.market[k];
        return `<div><span>${esc(k === 'draw' ? 'Draw' : e[k].name)}</span><b class="num">${pct(P.model[k])}%</b><b class="num">${pct(P.market[k])}%</b><em class="num ${g > .03 ? 'up' : g < -.03 ? 'down' : ''}">${g > 0 ? '+' : ''}${pct(g)}</em></div>` }).join('')}
        <div class="vs-h"><span></span><small>Model</small><small>Market</small><small>Gap</small></div></div>${predEdge(e, P)}` : ''}
      ${teamNewsBlock(e, P)}${propsBlock(e)}${S.serverOK !== false ? fcBlock(e) : ''}`;
  } else if (pv === 'why') {
    body = `<div class="sub-h"><h5>Why ${esc(pickLabel(e, P.pick).toLowerCase())}</h5><small>What the model looked at</small></div>
      <ol class="why2">${reasons(e, P).map((r, i) => `<li style="--i:${i}"><b class="num">${String(i + 1).padStart(2, '0')}</b><p>${esc(r)}</p></li>`).join('')}</ol>${deepResearchBlock(e, P)}`;
  } else if (pv === 'wi') body = whatIfHTML(e, P) + soccerOutHTML(e, P);
  else body = predDepth(e, P, pv);
  return nav + `<div class="pv" data-pv="${pv}">${body}</div>` + RG;
}

/* deep research with Claude (uses the same saved API key as predicted lineups) */
function deepResearchBlock(e, P){
  const saved = store.get(`fl.res.${e.id}`, null), key = store.get('fl.key', '');
  if (saved) return `<div class="ai"><h4>Match report</h4><p class="pf-hint">Written ${esc(new Date(saved.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} from news at the time.</p>
      <p style="color:var(--fg)">${esc(saved.summary || '')}</p>
      ${saved.prediction ? `<p><strong style="color:var(--fg)">Verdict: ${esc(saved.prediction.outcome)}${saved.prediction.score ? `, ${esc(saved.prediction.score)}` : ''}</strong> <span class="conf ${/high/i.test(saved.prediction.confidence) ? 'high' : /low/i.test(saved.prediction.confidence) ? 'low' : 'medium'}">${esc(saved.prediction.confidence || '')}</span></p>` : ''}
      ${saved.factors?.length ? `<h5>Key factors</h5><ul class="why">${saved.factors.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      ${saved.risks?.length ? `<h5>What could go differently</h5><ul class="why">${saved.risks.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      ${saved.sources?.length ? `<h5>Sources</h5><ul class="srcs">${saved.sources.slice(0, 8).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || s.url)}</a></li>`).join('')}</ul>` : ''}
      <div style="margin-top:10px"><button class="btn ghost" data-act="research">Write it again</button></div><div id="resStatus" role="status" aria-live="polite"></div></div>`;
  return `<div class="ai"><h4>Detailed preview</h4><p>Claude reads the latest team news, injuries, press conferences and tactical previews from credible outlets, then writes a full preview with a verdict and its sources.</p>
    ${key ? `<button class="btn" data-act="research" id="resBtn">Write the preview</button>` : `<p class="pf-hint">Add an Anthropic API key on any team's Predicted XI tab to turn this on. Each report costs a few cents on your own key.</p>`}
    <div id="resStatus" role="status" aria-live="polite"></div></div>`;
}
async function runResearch(e){
  const st = $('resStatus'), btn = $('resBtn'); if (btn) btn.disabled = true;
  if (!window.claudePredict) { st.innerHTML = `<div class="err">The Claude client didn't load. Reload the page and try again.</div>`; return }
  st.innerHTML = `<p class="note" style="text-align:left;padding:10px 0 0">Reading the news… usually 30–90 seconds.</p>`;
  const P = predict(e);
  const prompt = `Today is ${new Date().toISOString().slice(0, 10)}. Write a preview of ${e.home.full} vs ${e.away.full} (${e.league.name}), kick-off ${e.date.toUTCString()}, ${e.home.full} at home.
Search for recent credible coverage (club sites, BBC Sport, ESPN, The Athletic, Sky Sports, Reuters, AP, reputable national outlets): team news, injuries and suspensions, likely lineups, manager comments, form, head-to-head and tactical match-ups.
${P.ready ? `For context, a statistical model gives ${e.home.name} ${pct(P.model.home)}%, draw ${pct(P.model.draw)}%, ${e.away.name} ${pct(P.model.away)}%${P.market ? `, and Kalshi prices them at ${pct(P.market.home)}% / ${pct(P.market.draw)}% / ${pct(P.market.away)}%` : ''}.` : 'There is no statistical model figure for this game yet.'}
Give an honest, balanced verdict. This is analysis for a fan, not betting advice: do not recommend stakes or tell the reader to bet.
Reply with one JSON object only: {"summary":"3-5 sentences","prediction":{"outcome":"e.g. Arsenal win","score":"2-1","confidence":"low|medium|high"},"factors":["..."],"risks":["..."],"sources":[{"title":"","url":""}]}`;
  try {
    const { text, sources } = await window.claudePredict({ apiKey: store.get('fl.key', ''), prompt });
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/), raw = m ? m[1] : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    const r = JSON.parse(raw);
    const seen = new Set((r.sources || []).map(s => s.url));
    r.sources = [...(r.sources || []), ...sources.filter(s => !seen.has(s.url))].slice(0, 8);
    r.at = Date.now(); store.set(`fl.res.${e.id}`, r); renderSheet();
  } catch (err) { if (btn) btn.disabled = false; st.innerHTML = `<div class="err">${esc(err.friendly || (err instanceof SyntaxError ? 'The report came back in an unexpected format. Try again.' : err.message || 'Something went wrong.'))}</div>` }
}

/* your picks */
function savePicks(){ store.set('fl.picks', S.picks); if (S.me) { clearTimeout(saveT); saveT = setTimeout(() => api('/api/me/prefs', { picks: S.picks }).then(d => { S.me = d.user }).catch(() => {}), 400) } }
function setMyPick(e, k){
  const i = S.picks.findIndex(p => p.id === e.id);
  if (i >= 0 && S.picks[i].pick === k) S.picks.splice(i, 1);
  else { const p = { id: e.id, src: e.src || 'espn', slug: e.slug, fmId: e.fmId, date: e.date.toISOString(), home: e.home.name, away: e.away.name, homeLogo: e.home.logo, awayLogo: e.away.logo, pick: k, made: Date.now() };
    if (i >= 0) S.picks[i] = p; else S.picks.push(p) }
  savePicks(); $('announce').textContent = i >= 0 && !S.picks.find(p => p.id === e.id) ? 'Pick removed' : `Saved your pick: ${pickLabel(e, k)}`;
  renderSheet(); if (S.page === 'picks') renderPicks();
}
function settlePicks(){
  let changed = false;
  for (const p of S.picks) { if (p.result) continue; const e = S.events.get(p.id);
    if (e && e.state === 'post' && e.home.score !== '') { const hs = +e.home.score, as = +e.away.score; p.final = `${hs}–${as}`; p.result = (hs > as ? 'home' : hs < as ? 'away' : 'draw') === p.pick ? 'won' : 'lost'; changed = true } }
  if (changed) savePicks();
}

/* predictions page */
function openPicks(){ S.page = 'picks'; hideResults(); closeDatePanel(); render(); window.scrollTo({ top: 0 }) }
function renderPicks(){
  const el = $('picks'); if (!el || S.page !== 'picks') return;
  if (S.picksTab === 'record' && typeof renderRecord === 'function') return renderRecord(el);
  settlePicks();
  const evs = [...S.events.values()].filter(e => (!S.scope || !LG[S.scope] || e.slug === LG[S.scope].slug) && e.state !== 'post');
  const preds = evs.map(e => ({ e, P: predict(e) })).filter(x => x.P.ready).sort((a, b) => b.P.top - a.P.top);
  const pending = evs.length - preds.length;
  const settled = S.picks.filter(p => p.result), won = settled.filter(p => p.result === 'won').length;
  const open = S.picks.filter(p => !p.result).sort((a, b) => new Date(a.date) - new Date(b.date));
  const dayLabel = sameDay(S.date, new Date()) ? 'today' : S.date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
  // category filters (predfilter.js): region, league, confidence, kick-off, value against Kalshi, my teams
  const PF_CATS = [...new Set(LEAGUES.map(l => l.region)), 'More'].map(r => [r, r === 'More' ? 'Other competitions' : r]);
  const items = preds.map(({ e, P }) => ({ e, P, id: e.id, lg: LG[e.slug] && e.slug !== 'all' ? e.slug : 'x:' + (e.league?.name || ''), lgName: LG[e.slug] && e.slug !== 'all' ? LG[e.slug].name : (e.league?.name || 'Other'),
    cat: LG[e.slug] && e.slug !== 'all' ? LG[e.slug].region : 'More', order: LEAGUES.findIndex(l => l.slug === e.slug) + 1 || 99, date: e.date, live: e.state === 'in', conf: P.conf, top: P.top,
    edge: P.market ? P.model[P.pick] - P.market[P.pick] : null, fav: isFav(e.home.id) || isFav(e.away.id) }));
  const shown = typeof PFX === 'undefined' ? items : PFX.apply('soccer', items);
  const countTxt = `${preds.length} match${preds.length === 1 ? '' : 'es'} ${esc(dayLabel)}${S.scope && LG[S.scope] ? ' · ' + esc(LG[S.scope].name) : ''}`;
  el.innerHTML = `${typeof recTabs === 'function' ? recTabs(countTxt) : `<div class="livebar"><h2>Predictions</h2><span class="count">${countTxt}</span></div>`}
    <div class="tiles"><div class="tile"><b class="num">${S.picks.length}</b><span>Your picks</span></div><div class="tile"><b class="num">${settled.length ? `${won}/${settled.length}` : '–'}</b><span>Correct so far</span></div>
      <div class="tile"><b class="num">${settled.length ? Math.round(won / settled.length * 100) + '%' : '–'}</b><span>Hit rate</span></div><div class="tile"><b class="num">${open.length}</b><span>Waiting on result</span></div></div>
    ${S.picks.length ? `<div class="sub-h"><h5>Your picks</h5><small>Saved ${S.me ? 'to your profile' : 'in this browser'}</small></div>
      <div class="mypicks">${[...open, ...settled.slice(-10).reverse()].map(p => `<button class="mypick ${p.result || 'open'}" data-ev="${esc(p.id)}"><img src="${esc(p.homeLogo || '')}" alt=""><span>${esc(p.home)} vs ${esc(p.away)}<small>${esc(new Date(p.date).toLocaleDateString([], { day: 'numeric', month: 'short' }))} · you picked <strong>${esc(p.pick === 'draw' ? 'Draw' : p[p.pick])}</strong></small></span>
        <em>${p.result === 'won' ? `${flIcon('check', 14, { label: 'Won' })} ${esc(p.final)}` : p.result === 'lost' ? `${flIcon('x', 14, { label: 'Lost' })} ${esc(p.final)}` : 'Pending'}</em></button>`).join('')}</div>` : ''}
    <div class="sub-h"><h5>Predictions ${esc(dayLabel)}</h5><small>${pending ? `${pending} still loading` : ''}</small></div>
    ${typeof PFX === 'undefined' ? '' : PFX.bar('soccer', items, PF_CATS)}
    <div class="cards">${shown.map(({ e, P }) => `<button class="m pred-card" data-ev="${esc(e.id)}" data-tab-to="insight" style="--hc:${e.hc};--ac:${e.ac}" aria-label="${esc(`${e.home.full} versus ${e.away.full}: prediction ${pickLabel(e, P.pick)}, ${pct(P.top)} percent, ${P.conf}${P.lowConf ? ', lower confidence' : ''}. Most likely score ${P.score.join(' to ')}`)}">
        <div class="st">${e.state === 'in' ? `<span class="min" style="color:var(--live)">${esc(e.clock)}</span>LIVE` : `<span class="ko">${e.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>`}</div>
        <div class="tms"><div class="tm"><img src="${esc(e.home.logo)}" alt="" loading="lazy"><span>${esc(e.home.name)}</span></div><div class="tm"><img src="${esc(e.away.logo)}" alt="" loading="lazy"><span>${esc(e.away.name)}</span></div>
          ${probBar(e, P.final)}
          <div class="pc-chips"><span><b class="num">${P.lh.toFixed(1)}–${P.la.toFixed(1)}</b>xG</span><span><b class="num">${pct(P.o25)}%</b>O2.5</span><span><b class="num">${pct(P.btts)}%</b>BTTS</span>${(() => { if (!P.market) return ''; const b = ['home', 'draw', 'away'].map(k => [k, P.model[k] - P.market[k]]).sort((x, y) => y[1] - x[1])[0]; return b[1] >= .04 ? `<span class="edge-c"><b class="num">+${pct(b[1])}</b>${esc(b[0] === 'draw' ? 'Draw' : e[b[0]].abbr || e[b[0]].name)} edge</span>` : '' })()}</div></div>
        <div class="pc-side"><span class="conf ${P.conf === 'Strong' ? 'high' : P.conf === 'Lean' ? 'medium' : 'low'}">${P.conf}</span><b>${esc(pickLabel(e, P.pick))}</b><small class="num">${P.score.join('–')} · ${pct(P.top)}%${S.picks.find(p => p.id === e.id) ? ` · ${flIcon('star', 12, { fill: true })} picked` : ''}</small><small class="pfx-lg">${esc(LG[e.slug] && e.slug !== 'all' ? LG[e.slug].name : e.league?.name || '')}</small>${P.lowConf ? '<small class="cp-tag low">Lower confidence</small>' : ''}${(() => { const sn = snapsOf(e).slice(-1)[0]; return sn && sn.stage !== 'early' ? `<small class="cp-tag ${sn.stage}">${sn.stage === 'final' ? 'Lineups in' : 'Day-before update'}</small>` : '' })()}</div></button>`).join('')
      || (typeof PFX !== 'undefined' && PFX.empty('soccer', items.length)) || (pending ? '<div class="skel"></div><div class="skel"></div>' : flKit.empty({ icon: 'chart', title: 'No upcoming matches', body: 'Pick another day with the date bar on the match list, or choose a different league.' }))}</div>
    <p class="srcnote">The model uses each team's goals scored and conceded per game, points per game, recent form, home advantage and reported absences; where Kalshi trades a match, the prediction is 60% market, 40% model. Tap a match for the full explanation.</p>${RG}`;
}

/* ---------- events ---------- */
document.addEventListener('click', ev => {
  if (!ev.target.closest('.search')) hideResults();
  if (S.dateOpen && !ev.target.closest('.datebar, #datePanel')) closeDatePanel();
  if (!ev.target.closest('.prefwrap')) closePrefs();
  if (ev.target.closest('#profileBtn')) return $('profile').hidden ? openProfile() : closeProfile();
  if (ev.target.id === 'profileScrim') return closeProfile();
  if (!$('profile').hidden && ev.target.closest('#profile [data-team], #profile [data-player]')) closeProfile();
  const t = ev.target.closest('[data-calopen],[data-fmmatch],[data-ev],[data-f],[data-date],[data-pname],[data-tab],[data-pm],[data-psentry],[data-team],[data-player],[data-act],[data-pref],#closeBtn,#themeBtn,#prefsBtn'); if (!t) return;
  if (t.dataset.team) { hideResults(); return openTeam(t.dataset.team, t.dataset.lg) }
  if ((t.dataset.player || t.dataset.pname) && t.closest('#pane') && S.stack[S.stack.length-1]?.type === 'match' && ['pitch','lineups'].includes(S.tab)) {
    const e = S.events.get(S.sel); if (e && e.state !== 'pre') return openMatchPlayer(e, matchRef(t)) }
  if (t.dataset.player) { hideResults(); return openPlayer(t.dataset.player) }
  if (t.dataset.act) return act(t.dataset.act, t, ev);
  if (t.dataset.fmmatch) return openFMMatch(t.dataset.fmmatch);
  if (t.dataset.calopen != null) return openCalItem(S.stack[S.stack.length-1], +t.dataset.calopen);
  if (t.dataset.ev) { if (S.page === 'transfers') { leaveMarket(); render() }
    if (t.dataset.tabTo) { S.tab = t.dataset.tabTo; S.tabForced = true } else if (S.tabForced) { S.tab = 'pitch'; S.tabForced = false }
    return select(t.dataset.ev) }
  if (t.dataset.f) { leaveMarket(); const f = t.dataset.f, before = S.scope;
    if (QUICK.includes(f)) { S.filter = f; if (t.hasAttribute('data-global')) S.scope = null; else if (f === 'all' && S.scope) { S.lgMode = 'upcoming'; store.set('fl.lgMode', 'upcoming') } }   // the chips filter inside the chosen league
    else if (LG[f]) { S.scope = f; if (f !== before) { S.lgMode = 'upcoming'; store.set('fl.lgMode', 'upcoming') } }   // picking a league starts on its upcoming games
    store.set('fl.filter', S.filter); store.set('fl.scope', S.scope); render(); window.scrollTo({top:0});
    if (scopeLeague() && S.scope !== before) openLeague(scopeLeague());
    else if (!S.scope && S.stack[0]?.type === 'league') closeSheet(true);
    return }
  if (t.dataset.date) { leaveMarket(); const [y, m, d] = t.dataset.date.split('-').map(Number); return goToDate(new Date(y, m - 1, d, 12)) }
  if (t.dataset.pname) { hideResults(); return openPlayerByName(t.dataset.pname) }
  if (t.dataset.tab) { const v = S.stack[S.stack.length-1]; if (v && v.type !== 'match') v.tab = t.dataset.tab; else S.tab = t.dataset.tab; renderSheet(); return }
  if (t.dataset.psentry) { const top = S.stack[S.stack.length-1]; top.entry = t.dataset.psentry; return renderSheet() }
  if (t.dataset.pm) { S.pitchMode = t.dataset.pm; renderSheet(); return }
  if (t.id === 'closeBtn') return closeSheet();
});
function closePrefs(){ if ($('prefsHost')?.innerHTML) { $('prefsHost').innerHTML = ''; $('prefsBtn').setAttribute('aria-expanded','false') } }
document.addEventListener('change', ev => {
  const id = ev.target.id, top = S.stack[S.stack.length-1];
  if (id === 'datePick' && ev.target.value) { const [y, m, d] = ev.target.value.split('-').map(Number); return goToDate(new Date(y, m - 1, d, 12)) }
  if (id === 'tcSeason') { top.season = +ev.target.value; top.page = 1; return loadTC(top) }
  if (id === 'trSeason') { top.trSeason = +ev.target.value; return renderSheet() }
  if (id === 'fxSeason') { top.fxSeason = +ev.target.value; return renderSheet() }
  if (id === 'ttSeason') { top.tblSeason = +ev.target.value; return renderSheet() }
  if (id === 'mtSeason') { S.tblSeason = +ev.target.value; return renderSheet() }
  if (id === 'lgSeason') { top.season = +ev.target.value; return renderSheet() }
  if (id === 'psSeason') { top.entry = ev.target.value; return renderSheet() }
  if (id === 'mkDay' && ev.target.value) { S.mk.day = ev.target.value; return loadMarket() }
  if (id === 'mkSeason') { S.mk.season = +ev.target.value; return loadMarket() }
  const mkMap = { mkSort: 'sort', mkType: 'type', mkPos: 'pos', mkAge: 'age', mkFee: 'minFee', mkLeague: 'league' };
  if (mkMap[id]) { S.mk[mkMap[id]] = id === 'mkFee' ? +ev.target.value : ev.target.value; S.mk.show = 150; return renderMarket() }
  if (id === 'prefContrast') S.prefs.contrast = ev.target.checked;
  else if (id === 'prefMotion') S.prefs.motion = ev.target.checked;
  else if (id === 'prefAlerts') return store.set('fl.alerts', ev.target.checked);
  else return;
  store.set('fl.prefs', S.prefs); applyPrefs();
});
document.addEventListener('keydown', ev => {
  if (!$('profile').hidden) {
    if (ev.key === 'Escape') { closeProfile(); return }
    if (ev.key === 'Tab') { // keep keyboard focus inside the open profile panel
      const f = [...$('profile').querySelectorAll('button, input, textarea, select, a[href]')].filter(x => !x.disabled && x.offsetParent);
      if (f.length && ev.shiftKey && document.activeElement === f[0]) { f[f.length-1].focus(); ev.preventDefault() }
      else if (f.length && !ev.shiftKey && document.activeElement === f[f.length-1]) { f[0].focus(); ev.preventDefault() }
    }
  }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('g[data-player],g[data-pname]')) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); return }
  if (ev.key === 'Escape' && $('prefsHost')?.innerHTML) { closePrefs(); $('prefsBtn').focus(); return }
  if (ev.key === 'Escape' && S.dateOpen && ev.target.closest?.('#datePanel')) { S.dateOpen = false; store.set('fl.dateOpen', false); renderDates(); $('dateToggle').focus(); return }
  if (ev.key === 'Escape' && S.big) { setBig(false); return }
  if (ev.key === 'Escape' && (S.sel || $('sheet').classList.contains('open'))) { const id = S.sel; closeSheet(); document.querySelector(`[data-ev="${id}"]`)?.focus(); return }
  if (ev.target.classList?.contains('tab') && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
    const v = S.stack[S.stack.length-1], info = v && v.type !== 'match', list = S.curTabs || TABS, cur = info ? v.tab : S.tab;
    const i = list.findIndex(t=>t[0]===cur); const n = (i + (ev.key==='ArrowRight'?1:-1) + list.length) % list.length;
    if (info) v.tab = list[n][0]; else S.tab = list[n][0]; S.focusTab = true; renderSheet(); ev.preventDefault();
  }
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'pfAddT') profileSearch('team', ev.target.value);
  if (ev.target.id === 'pfAddP') profileSearch('player', ev.target.value);
});
let mkT; document.addEventListener('input', ev => { if (ev.target.id !== 'mkQ') return; clearTimeout(mkT); mkT = setTimeout(() => { S.mk.q = ev.target.value; S.mk.show = 150; renderMarket() }, 200) });
// the header box is the global search on every page (search.js): it never filters the Soccer list (live review 5:40,
// Dec 8: typing on #/soccer left "No matches" under the box)
let qT; $('q').addEventListener('input', ev => { clearTimeout(qT); qT = setTimeout(() => searchAll(ev.target.value), 220) });
$('q').addEventListener('focus', ev => { if (ev.target.value.trim().length > 1) searchAll(ev.target.value) });
$('q').addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { hideResults(); return }
  if (ev.key === 'ArrowDown') { const f = $('sres').querySelector('button'); if (f) { f.focus(); ev.preventDefault() } }
  if (ev.key === 'Enter') { const f = $('sres').querySelector('button[data-team],button[data-player]'); if (f) f.click() }
});
$('sres').addEventListener('keydown', ev => {
  const bs = [...$('sres').querySelectorAll('button')], i = bs.indexOf(document.activeElement);
  if (ev.key === 'ArrowDown' && i < bs.length-1) { bs[i+1].focus(); ev.preventDefault() }
  if (ev.key === 'ArrowUp') { (i > 0 ? bs[i-1] : $('q')).focus(); ev.preventDefault() }
  if (ev.key === 'Escape') { hideResults(); $('q').focus() }
});

// pitch tooltips
let tipEl;
function showTip(ev){
  const g = ev.target.closest?.('#sheet [data-tip]'); const wrap = g?.closest('.pitch-wrap');
  if (!g || !wrap) { tipEl?.remove(); tipEl = null; return }
  tipEl?.remove(); tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.textContent = g.dataset.tip;
  const r = g.getBoundingClientRect(), w = wrap.getBoundingClientRect();
  tipEl.style.left = Math.min(Math.max(r.left + r.width/2 - w.left, 110), w.width - 110) + 'px'; tipEl.style.top = (r.top - w.top) + 'px';
  wrap.appendChild(tipEl);
}
document.addEventListener('pointerover', showTip); document.addEventListener('focusin', showTip);

/* ---------- refresh loop ---------- */
function liveSlugs(){ return [...new Set([...S.events.values()].filter(e => e.state === 'in' || (e.state==='pre' && Math.abs(e.date - Date.now()) < 15*60e3)).map(e=>e.slug))] }
// the leagues with a match in play, every 20 s; every league, every 3 minutes. Both rest while the tab is hidden and
// catch up once when it is seen again (flSchedule in core.js)
flSchedule.every('soccer:live', 20000, () => loadDay(liveSlugs()), { when: () => liveSlugs().length > 0 && sameDay(S.date, new Date()) });
flSchedule.every('soccer:day', 180000, () => loadDay());
// "Try again" on a league table that failed to load (states.js draws the line), and a source tried again from the header
document.addEventListener('click', ev => {
  const b = ev.target.closest?.('[data-lgtblretry],[data-mttblretry],[data-tttblretry]'); if (!b) return;
  window.flFeeds?.wake(); b.disabled = true; b.textContent = 'Trying…';
  if (b.hasAttribute('data-lgtblretry') && S.stack[0]?.type === 'league') { S.stack[0].key = null; return renderSheet() }
  if (b.hasAttribute('data-mttblretry')) { const e = S.events.get(S.sel); if (e) return loadTable(e) }
  const v = S.stack[S.stack.length-1]; if (b.hasAttribute('data-tttblretry') && v) return loadTeamTable(v);
});
document.addEventListener('fl:feedretry', ev => { if (ev.detail?.ok && S.sport === 'soccer' && !document.hidden) loadDay(); else if (ev.detail?.ok) render() });
flSchedule.every('soccer:summary', 25000, () => loadSummary(), { when: () => S.events.get(S.sel)?.state === 'in' });
// a match's odds while its Odds tab is open: every 20 s while it is in play, else once a minute
flSchedule.every('soccer:match-odds', () => S.events.get(S.sel)?.state === 'in' ? 20000 : 60000, () => { const e = S.events.get(S.sel); if (!e || S.tab !== 'odds' || S.stack[S.stack.length-1]?.type !== 'match') return;
  return loadMatchOdds(e).then(() => { if (S.tab === 'odds' && S.sel === e.id) renderSheet() }).catch(() => {}) });

// tell the viewer when a newer version of the app is on the server, instead of silently running the old one
let appVersion = null;
async function checkVersion(){
  try {
    const { v, build } = await fetch('/api/version', { cache: 'no-store' }).then(r => r.json());
    // a built page knows its own build: only a different live build is a new version (a restart of the same build moves v)
    const running = document.documentElement.dataset.build;
    if (build && running) { if (build !== running) window.flApp?.updated?.(build); return }
    if (appVersion == null) { appVersion = v; return }
    if (v !== appVersion) window.flApp?.updated?.();   // the same notice, and the same move to the new build, as the service worker's (pwa.js)
  } catch (e) { window.flLog?.('index', e) }
}
// "Floodlight was updated": every 5 minutes, and when the window comes back into focus
flSchedule.every('version', 5 * 60000, checkVersion, { focus: true });
(function init(){
  checkVersion();
  applyPrefs(); renderProfileBtn(); loadMe();
  S.filter = store.get('fl.filter', 'all'); S.scope = store.get('fl.scope', null);
  if (!QUICK.includes(S.filter)) { if (LG[S.filter] && S.filter !== 'all') S.scope = S.filter; S.filter = 'all' }   // older saved state kept the league in the filter
  if (S.scope && !LG[S.scope]) S.scope = null;
  S.sort = store.get('fl.sort', 'league');
  S.view = store.get('fl.mdView', 'cards') === 'rows' ? 'rows' : 'cards';   // the Soccer list: big cards, or compact rows by league
  S.dateOpen = false;
  render(); loadDay();
  if (scopeLeague() && store.get('fl.sport', 'soccer') === 'soccer' && matchMedia('(min-width:821px)').matches) openLeague(scopeLeague());
})();
