/* Floodlight · the Lab's pocket: what you keep while you research, reachable from any prop row or card.
   - Quick actions on a line: Compare, Watch, Add to slip and Copy link (flLabActs.html(item)). One click handler for the
     whole site; every button for the same player or line is redrawn when one changes, so a row, a card and the research
     panel never disagree. On a focused row the same actions are on the keys c, w, s and l.
   - What is kept: the watchlist (players and props), the research slip (legs) and the compare set (2 to 4 players on one
     stat). Each is kept in this browser and, for a signed-in member, in the account (prefs labWatch, labSlip), merged
     on sign-in with the newest copy of each item winning.
   - The Lab dock: Compare, Watchlist and Slip with their counts, and the "?" that opens the glossary, on saved boards and on
     these pages when they open on their own. The Lab itself has its own menu (labpage.js), so the dock steps aside there.
   - The glossary drawer (L10, H2H, DvP, CLV, confidence, edge and the rest), keyboard shortcuts help (press ?), and a
     short Lab tour opened only on request (from the glossary or the shortcuts). Nothing opens by itself on a first visit:
     a small one-time hint (flLabActs.hint) appears the first time someone opens the Prop Board or drags a chart's line.
   Nothing here fetches a number or makes one up. The pages (labdesk.js) read the verified market feed and /api/lab/player.
     flLabActs.item(pick)            -> the plain record a quick action keeps (sport, name, team, opp, k, label, line, side…)
     flLabActs.html(pick, o)         -> the four quick-action buttons; o.only: ['watch','slip'] to show fewer, o.size: 'sm'
     flLabActs.watch / slip / compare -> { list, has(item), toggle(item), remove(key), clear() }
     flLabActs.glossary(term?) · flLabActs.shortcuts() · flLabActs.tour() · flLabActs.hint(key, html) · flLabActs.term(key) -> { name, short, long }
     flLabActs.keys.add({ keys, what, where })   another Lab page lists its own shortcuts in the help
   document event 'fl:labstash' { what: 'watch' | 'slip' | 'compare' } after any change. */
(() => {
  const root = document.documentElement;
  const { esc } = flCore;
  const ic = (n, s = 18) => window.flShell?.ic?.(n, s) || '';
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const norm = s => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const fmt = v => v == null || v === '' || isNaN(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const SPORT = { nba: 'NBA', wnba: 'WNBA', nfl: 'NFL', nhl: 'NHL', mlb: 'MLB', soccer: 'Soccer', ufc: 'UFC', boxing: 'Boxing' };
  const say = t => { const a = document.getElementById('announce'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = t }, 30) } };
  const track = (ev, o) => { try { window.flTrack?.(ev, o) } catch (e) { /* usage statistics must never break the page */ } };
  const isLab = name => /^lab/.test(String(name || '')) || name === 'boards' || name === 'board';
  const here = () => root.dataset.page || '';
  const typing = el => !!el && (/^(input|textarea|select)$/i.test(el.tagName) || el.isContentEditable);

  /* ---------- the record a quick action keeps ---------- */
  const startMs = v => v == null || v === '' ? null : v instanceof Date ? +v : typeof v === 'number' ? (v > 1e11 ? v : v * 1000) : (Date.parse(v) || null);
  function item(p) {
    if (!p) return null;
    const name = p.name || p.player || '';
    const side = p.side === 'under' ? 'under' : 'over', label = p.label || '';
    return { sport: p.sport || '', name, team: p.team || '', teamName: p.teamName || '', opp: p.opp || '', photo: p.photo || '', k: p.k || '', label, line: p.line ?? null, side,
      yes: !!p.yes, start: startMs(p.start), gameKey: p.gameKey || '', mid: p.mid || '',
      text: p.text || (p.k ? (p.yes ? `${label}: ${side === 'under' ? 'No' : 'Yes'}` : `${side === 'under' ? 'Under' : 'Over'} ${fmt(p.line)} ${String(label).toLowerCase()}`) : '') };
  }
  const pKey = it => `p:${it.sport}:${norm(it.name)}`;
  const qKey = it => `q:${it.sport}:${norm(it.name)}:${it.k}`;
  const legKey = it => `${it.sport}:${norm(it.name)}:${it.k}`;

  /* ---------- what is kept ---------- */
  const T = { watch: store.get('fl.labWatch', []), slip: store.get('fl.labSlip', []), cmp: store.get('fl.labCompare', { sport: '', k: '', players: [] }), gone: store.get('fl.labGone', []) };
  if (!Array.isArray(T.watch)) T.watch = []; if (!Array.isArray(T.slip)) T.slip = [];
  if (!T.cmp || !Array.isArray(T.cmp.players)) T.cmp = { sport: '', k: '', players: [] };
  const me = () => { try { return window.S?.me || null } catch (e) { return null } };
  let sendT = 0;
  function save(what) {
    store.set('fl.labWatch', T.watch); store.set('fl.labSlip', T.slip); store.set('fl.labCompare', T.cmp);
    store.set('fl.labGone', T.gone.filter(g => Date.now() - g.at < 60 * 864e5).slice(-200));
    if (what !== 'compare' && me() && typeof api === 'function') { clearTimeout(sendT); sendT = setTimeout(() => {
      try { api('/api/me/prefs', { labWatch: T.watch.slice(0, 150), labSlip: T.slip.slice(0, 20) }).then(d => { if (d?.user) window.S.me = d.user }).catch(e => flCore.flLog('labacts', e)) } catch (e) { flCore.flLog('labacts', e) } }, 600) }
    paint(); dock(); document.dispatchEvent(new CustomEvent('fl:labstash', { detail: { what } }));
  }
  // on sign-in: the account's copy and this browser's, the newest of each item wins; an item removed here stays removed
  document.addEventListener('fl:me', () => {
    const pf = me()?.prefs; if (!pf) return;
    const dead = new Set(T.gone.map(g => g.key));
    const merge = (mine, theirs, keyOf) => { const by = new Map(); for (const x of [...(theirs || []), ...mine]) { if (!x || !x.name) continue; const k = keyOf(x), o = by.get(k); if (!o || (x.at || 0) > (o.at || 0)) by.set(k, x) } return [...by.values()].filter(x => !dead.has(keyOf(x))) };
    const w = merge(T.watch, Array.isArray(pf.labWatch) ? pf.labWatch : [], x => x.key || pKey(x)), s = merge(T.slip, Array.isArray(pf.labSlip) ? pf.labSlip : [], legKey);
    const changed = JSON.stringify(w) !== JSON.stringify(pf.labWatch || []) || JSON.stringify(s) !== JSON.stringify(pf.labSlip || []);
    T.watch = w; T.slip = s; if (changed && (w.length || s.length)) save('watch'); else { paint(); dock() }
  });

  const watch = {
    list: () => T.watch.slice(),
    key: (it, kind = 'prop') => kind === 'player' || !it.k ? pKey(it) : qKey(it),
    has(it, kind) { const k = watch.key(it, kind); return T.watch.some(w => w.key === k) },
    toggle(p, kind = 'prop') {
      const it = item(p); if (!it?.name) return false; const key = watch.key(it, kind);
      if (T.watch.some(w => w.key === key)) { watch.remove(key); return false }
      T.gone = T.gone.filter(g => g.key !== key);
      // the lines open at the moment of starring, so the watchlist can say what moved since: this line, or every open line of a player
      const isPlayer = key.startsWith('p:'), open = isPlayer ? (window.flMarkets?.open?.(it.sport) || []).filter(p => norm(p.name) === norm(it.name)) : [];
      const lines = isPlayer ? Object.fromEntries(open.map(p => [p.k, p.line])) : it.k && it.line != null ? { [it.k]: it.line } : {};
      T.watch.unshift({ key, kind: isPlayer ? 'player' : 'prop', ...it, at: Date.now(), first: lines, seen: { at: Date.now(), lines, st: null } });
      track('lab_watch', { sport: it.sport }); save('watch'); return true;
    },
    remove(key) { const was = T.watch.find(w => w.key === key); T.watch = T.watch.filter(w => w.key !== key); T.gone.push({ key, at: Date.now() }); save('watch'); return was },
    restore(w) { if (!w || T.watch.some(x => x.key === w.key)) return; T.gone = T.gone.filter(g => g.key !== w.key); T.watch.unshift(w); save('watch') },
    // what the watchlist page saw on this visit, so the next visit can say what changed
    seen(key, snap) { const w = T.watch.find(x => x.key === key); if (!w) return; w.seen = { ...snap, at: Date.now() };
      // a line first seen after starring (none was open then) becomes that line's starting point
      w.first = { ...(snap.lines || {}), ...(w.first || {}) } },
    commit() { save('watch') },
  };
  const slip = {
    list: () => T.slip.slice(),
    has: p => { const it = item(p); return !!it && T.slip.some(l => legKey(l) === legKey(it)) },
    toggle(p) {
      const it = item(p); if (!it?.k) return false; const k = legKey(it);
      if (T.slip.some(l => legKey(l) === k)) { slip.remove(k); return false }
      if (T.slip.length >= 12) { notice('The slip holds 12 legs. Remove one to add another.', { label: 'Open slip', href: '#/lab/slip' }); return false }
      T.gone = T.gone.filter(g => g.key !== 's:' + k); T.slip.push({ ...it, at: Date.now() }); track('lab_slip_add', { sport: it.sport }); save('slip'); return true;
    },
    side(k, side) { const l = T.slip.find(x => legKey(x) === k); if (!l || (side !== 'over' && side !== 'under')) return; l.side = side; l.at = Date.now(); l.text = item(l).text.replace(/^(Over|Under)/, side === 'under' ? 'Under' : 'Over'); if (l.yes) l.text = `${l.label}: ${side === 'under' ? 'No' : 'Yes'}`; save('slip') },
    remove(k) { const was = T.slip.find(l => legKey(l) === k); T.slip = T.slip.filter(l => legKey(l) !== k); T.gone.push({ key: 's:' + k, at: Date.now() }); save('slip'); return was },
    clear() { const was = T.slip; T.slip = []; save('slip'); return was },
    restore(xs) { T.slip = xs.slice(0, 12); save('slip') },
    key: legKey,
  };
  const compare = {
    get: () => ({ ...T.cmp, players: T.cmp.players.slice() }),
    has: p => { const it = item(p); return !!it && T.cmp.sport === it.sport && T.cmp.players.some(x => norm(x.name) === norm(it.name)) },
    add(p) {
      const it = item(p); if (!it?.name) return 'none';
      let fresh = false;
      if (T.cmp.sport && T.cmp.sport !== it.sport) { T.cmp = { sport: '', k: '', players: [] }; fresh = true }
      if (T.cmp.players.some(x => norm(x.name) === norm(it.name))) { if (it.k) T.cmp.k = it.k; save('compare'); return 'there' }
      if (T.cmp.players.length >= 4) return 'full';
      T.cmp.sport = it.sport; if (!T.cmp.k && it.k) T.cmp.k = it.k;
      T.cmp.players.push({ name: it.name, team: it.team, teamName: it.teamName, opp: it.opp, photo: it.photo, at: Date.now() });
      track('lab_compare_add', { sport: it.sport }); save('compare'); return fresh ? 'fresh' : 'added';
    },
    remove(name) { T.cmp.players = T.cmp.players.filter(x => norm(x.name) !== norm(name)); if (!T.cmp.players.length) T.cmp = { sport: T.cmp.sport, k: T.cmp.k, players: [] }; save('compare') },
    set(o) { T.cmp = { ...T.cmp, ...o }; save('compare') },
    clear() { T.cmp = { sport: T.cmp.sport, k: T.cmp.k, players: [] }; save('compare') },
  };

  /* ---------- a short message with one action (Open, Undo) ---------- */
  /* one toast for the whole site (shell.js flToast, styled in rd-base.css): one close button, at most one action. The
     older Lab toast below (its own × inside the shared toast-x, so two crosses showed) is kept only for a page without it. */
  function notice(text, act) {
    if (window.flToast) { window.flToast(text, { key: 'la:' + text, action: act ? { label: act.label, href: act.href, run: act.run } : undefined }); return }
    const host = document.getElementById('toasts'); say(text); if (!host) return;
    const d = document.createElement('div'); d.className = 'toast la-toast';
    d.innerHTML = `<span>${esc(text)}</span>${act ? (act.href ? `<a class="la-ta" href="${esc(act.href)}">${esc(act.label)}</a>` : `<button type="button" class="la-ta">${esc(act.label)}</button>`) : ''}<button type="button" class="toast-x" aria-label="Dismiss">${ic('x', 14)}</button>`;
    d.querySelector('.toast-x').onclick = () => d.remove();
    const a = d.querySelector('.la-ta'); if (a) a.addEventListener('click', ev => { if (act.run) { ev.preventDefault(); act.run() } d.remove() });
    host.querySelectorAll('.la-toast').forEach(x => x.remove()); host.appendChild(d);
    let t = setTimeout(() => d.remove(), 6000);
    d.addEventListener('pointerenter', () => clearTimeout(t)); d.addEventListener('focusin', () => clearTimeout(t));
    d.addEventListener('pointerleave', () => { t = setTimeout(() => d.remove(), 3000) });
  }

  /* ---------- the four quick actions ---------- */
  const enc = it => esc(JSON.stringify(it));
  function html(p, o = {}) {
    const it = item(p); if (!it?.name) return '';
    const only = o.only || ['compare', 'watch', 'slip', 'link'], who = `${it.name}${it.text ? ', ' + it.text : ''}`;
    const w = watch.has(it, it.k ? 'prop' : 'player'), s = it.k && slip.has(it), c = compare.has(it);
    const b = (a, label, icon, pressed, title) => `<button type="button" class="la-b" data-la="${a}" data-la-k="${esc(a === 'watch' ? watch.key(it, it.k ? 'prop' : 'player') : a === 'slip' ? legKey(it) : a === 'compare' ? `c:${it.sport}:${norm(it.name)}` : '')}"${pressed == null ? '' : ` aria-pressed="${pressed}"`} aria-label="${esc(label)}" title="${esc(title)}">${ic(icon, o.size === 'sm' ? 16 : 18)}</button>`;
    return `<span class="la${o.size === 'sm' ? ' la-sm' : ''}" role="group" aria-label="${esc('Actions for ' + who)}" data-la-item="${enc(it)}">${[
      only.includes('compare') ? b('compare', `${c ? 'In Compare' : 'Compare'}: ${it.name}`, 'compare', c, c ? 'In Compare (c)' : 'Compare (c)') : '',
      only.includes('watch') ? b('watch', `Watch ${who}`, 'star', w, w ? 'Watching (w)' : 'Watch (w)') : '',
      only.includes('slip') && it.k ? b('slip', `Add to slip: ${who}`, s ? 'check' : 'ticket', !!s, s ? 'On your slip (s)' : 'Add to slip (s)') : '',
      only.includes('link') && it.k ? b('link', `Copy a link to ${who}`, 'share', null, 'Copy link (l)') : ''].join('')}</span>`;
  }
  // every button for the same thing reads the same after a change, wherever it is drawn
  function paint() {
    document.querySelectorAll('.la[data-la-item]').forEach(g => {
      let it; try { it = JSON.parse(g.dataset.laItem) } catch (e) { return }
      g.querySelectorAll('[data-la]').forEach(b => {
        const a = b.dataset.la;
        if (a === 'watch') { const on = watch.has(it, it.k ? 'prop' : 'player'); b.setAttribute('aria-pressed', on); b.title = on ? 'Watching (w)' : 'Watch (w)' }
        if (a === 'slip') { const on = slip.has(it); b.setAttribute('aria-pressed', on); b.title = on ? 'On your slip (s)' : 'Add to slip (s)'; b.innerHTML = ic(on ? 'check' : 'ticket', g.classList.contains('la-sm') ? 16 : 18) }
        if (a === 'compare') { const on = compare.has(it); b.setAttribute('aria-pressed', on); b.title = on ? 'In Compare (c)' : 'Compare (c)' }
      });
    });
  }
  async function copyLink(it) {
    const url = new URL(location.href); url.hash = '#/lab'; url.search = '';
    url.searchParams.set('px', [it.sport, it.name, it.k, it.line, it.side].join('|'));
    const link = window.flRef?.link ? window.flRef.link(url.toString()) : url.toString();
    try { await navigator.clipboard.writeText(link); notice(`Link copied: ${it.name}, ${it.text}`) } catch (e) { notice('Copy this link: ' + link) }
    track('lab_copy_link', { sport: it.sport });
  }
  function act(a, it, from) {
    if (a === 'watch') { const kind = it.k ? 'prop' : 'player', on = watch.toggle(it, kind); notice(on ? `Added to your watchlist: ${it.name}${it.k ? ', ' + it.text : ''}` : `Removed ${it.name} from your watchlist`, { label: 'Undo', run: () => watch.toggle(it, kind) }) }
    else if (a === 'slip') { const had = slip.has(it), on = slip.toggle(it); if (on) notice(`Added to slip: ${it.name}, ${it.text} (${T.slip.length} ${T.slip.length === 1 ? 'leg' : 'legs'})`, { label: 'Open slip', href: '#/lab/slip' }); else if (had) notice(`Removed from slip: ${it.name}, ${it.text}`) }
    else if (a === 'compare') {
      const r = compare.add(it), n = T.cmp.players.length;
      if (r === 'full') notice('Compare holds 4 players. Remove one to add another.', { label: 'Open Compare', href: '#/lab/compare' });
      else notice(r === 'there' ? `${it.name} is already in Compare` : r === 'fresh' ? `Started a new ${SPORT[it.sport] || ''} compare with ${it.name}` : `Added ${it.name} to Compare (${n} of 4)`, { label: n >= 2 ? 'Compare now' : 'Open Compare', href: '#/lab/compare' });
    }
    else if (a === 'link') copyLink(it);
    if (from?.isConnected) from.focus({ preventScroll: true });
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-la]'); if (!b) return;
    const g = b.closest('[data-la-item]'); if (!g) return;
    ev.preventDefault(); ev.stopPropagation();
    let it; try { it = JSON.parse(g.dataset.laItem) } catch (e) { return }
    act(b.dataset.la, it, b);
  }, true);

  /* ---------- the glossary: what every number on a Lab page means ---------- */
  const TERMS = [
    ['line', 'Line', 'The number a player has to beat.', 'The total a provider posts for one player and one stat tonight, such as 25.5 points. Over means more than the line, under means fewer. A whole-number line can land exactly on it: that is a push.'],
    ['hit', 'Hit rate', 'How often the player beat the line.', 'The share of games in a window where the player finished on the side we show (over or under) of tonight’s line. Pushes are left out, and the count beside it (7/10) is always the sample.'],
    ['l10', 'L5, L10, L20', 'The last 5, 10 or 20 games.', 'Hit rate over the player’s most recent 5, 10 or 20 games against tonight’s line, newest first. L5 shows current form, L20 is steadier. “Season” is every game this season.'],
    ['n', 'Sample size (n)', 'How many games stand behind a number.', 'Every rate in the Lab shows its sample: 7/10 means 7 hits in 10 games that counted. Small samples swing a lot, so 3/3 says far less than 14/20. Where a split has fewer than 5 games, the Lab hides the rate and shows only n.'],
    ['h2h', 'H2H', 'Head to head: games against tonight’s opponent.', 'Hit rate in the player’s games against tonight’s opponent, from the games on record (this season and last). Often a small sample: read it with its n.'],
    ['dvp', 'DvP', 'Defense vs position.', 'How much an opponent allows to players at one position for one stat, against those players’ own averages. Rank 1 allows the most (the softest matchup). Counted from the game logs Floodlight stores, and only from 5 games up.'],
    ['avg', 'Average vs line', 'The player’s average, set against tonight’s line.', 'The mean of the games in the window minus the line. +3.2 means the player has averaged 3.2 more than tonight’s number. One big game can pull an average, so the median sits beside it.'],
    ['streak', 'Streak', 'Games in a row on one side of the line.', 'How many of the player’s latest games in a row finished over (or under) tonight’s line, counting back from the most recent.'],
    ['lean', 'Our lean', 'The side Floodlight’s numbers prefer.', 'Over or under: the side our own estimate says is more likely than not, from the player’s games. It is chosen before looking at any price, so a lean can disagree with the market.'],
    ['conf', 'Confidence', 'How much evidence stands behind a lean.', 'A grade from the amount of evidence, not the size of the edge: games on record, whether the recent windows agree, how the matchup and price were checked, and availability. A big edge on thin evidence still reads low.'],
    ['edge', 'Edge', 'Our chance minus the market’s.', 'In percentage points: our estimate for a side minus the chance the provider’s price implies, with the provider’s margin taken out. Supported edge is what is left after cuts for a small sample, injuries, a moving line and data quality. No price, no edge.'],
    ['clv', 'CLV', 'Closing line value.', 'How a line compared with where the market closed just before the game. Beating the closing line (taking 24.5 when it closed at 25.5 on an over) is the best long-run sign that a read was sharp, whatever the single result.'],
    ['season', 'Season', 'Every game this season.', 'The hit rate over all of the player’s games this season against tonight’s line. The steadiest window, but slow to show a change in role or form.'],
    ['split', 'Home and away', 'Games at home, and games on the road.', 'The hit rate in home games and in away games, each against tonight’s line. A split with fewer than 5 games shows only its count.'],
    ['median', 'Median', 'Median is the middle result when the games are ordered from lowest to highest.', 'Half of the games finished above it and half below. Unlike the average, one huge night barely moves it.'],
    ['mins', 'Minutes', 'Playing time, averaged.', 'The player’s average minutes over the last 5 games. Fewer minutes than usual is often the first sign of a changed role.'],
    ['matchup', 'Matchup notes', 'Tonight’s opponent, in numbers we keep.', 'Where tonight’s game is, how the player has done against this opponent before (with the number of games), and the opponent’s defense-vs-position rank when there are enough games to rank it.'],
    ['sedge', 'Supported edge', 'The edge that survives our doubts.', 'Our edge after cuts for a small sample, injuries, lineup doubt, a moving line and data quality, in percentage points. It needs a posted price: no price, no edge. The letter beside it is the evidence grade.'],
    ['edgemkt', 'Hit rate vs market', 'Our adjusted hit rate minus the market’s chance. Not the Edge.', 'In percentage points: the adjusted last-10 hit rate for the side shown, minus the chance the market’s two-sided price implies. +6 means the player cleared this line more often than the price suggests. It needs a price on both sides, and it is only shown for tonight’s posted line. The games behind it are shown beside it.'],
    ['adj', 'Adjusted hit rate', 'A hit rate pulled toward the stat’s usual rate.', 'A raw 10 of 10 is rarely 100% next time. The adjusted rate blends the player’s record with how often that stat usually clears, weighted by how many games there are, so a short record counts for less. The raw count (hit/games) is always shown with it.'],
    ['push', 'Push', 'A game that landed exactly on the line.', 'Neither over nor under. Pushes are left out of every hit rate, so 7/9 can come from 10 games.'],
    ['best', 'Best line', 'The friendliest line any provider posts.', 'For the lean side: the lowest line for an over, the highest for an under. Where providers disagree, the Prop Board shows which one posts it.'],
    ['hot', 'Hot', 'A line the player keeps clearing.', 'Cleared in 7 of the last 10 games and 3 of the last 5, with 8 or more games on record. A description of past games, not a prediction.'],
    ['opprank', 'Opp rank', 'How much tonight’s opponent allows in this stat.', 'Compared with each player’s own average, from the games of every player on tonight’s board. 1 allows the most. Not split by position: DvP is the same idea by position.'],
    ['chance', 'Model chance', 'Our estimate for the lean side.', 'Also shown as “Our chance”. The meter’s chance that the lean side lands, from the player’s games, calibrated on graded picks where that made it more accurate. It is an estimate, not a promise.'],
    ['mkt', 'Market chance', 'What the price implies.', 'The chance a provider’s two-sided price implies, with its margin taken out. Shown only where a provider posts both sides.'],
    ['move', 'Line move', 'The line changed since it was first posted.', 'The difference between the line a provider posts now and the line it opened at. “Moved for” means the move made our side easier; “moved against” means harder.'],
    ['joint', 'Joint hit rate', 'How often legs hit together.', 'On the slip: of the past games where every leg in a group played (the same player, or teammates on the same date), how many saw all of them hit. Shown only from 5 shared games up, always with the count.'],
    ['units', 'Units', 'Profit counted as if every pick risked the same stake.', 'One unit is one equal stake. A winning pick adds what its saved price paid (+0.91 at -110), a loss takes away 1, and a push counts 0. Picks with no saved price are left out, so the count beside units is always the priced picks. Units are a record of past results, not a forecast.'],
    ['corr', 'Correlation', 'Legs that rise and fall together.', 'Two legs are correlated when one hitting makes the other more (or less) likely, such as a point guard’s assists and a teammate’s points. The slip compares how often the legs hit together with what you would expect if they were unrelated.'],
  ];
  const TERM = Object.fromEntries(TERMS.map(([k, name, short, long]) => [k, { key: k, name, short, long }]));
  /* ---------- the "?" beside a stat term: what it means, on the spot ----------
     flLabActs.tip(key, label) -> the label with a small "?" toggletip. Click (or Enter) pins the meaning open, hovering shows
     it, Esc or a click elsewhere closes it. Any element on a page marked data-laterm="key" gets the same "?" after its
     text, so another Lab file opts in with one attribute and no import. The full list is the glossary (#/lab/glossary). */
  function tip(k, label) {
    const t = TERM[k], l = label ?? t?.name ?? k; if (!t) return esc(l);
    return l ? `<span class="la-tip">${esc(l)}${qBtn(k, l)}</span>` : qBtn(k, t.name);   // an empty label: the "?" alone, named for the term
  }
  // every meaning on the spot links to the full entry on the Glossary page (#/lab/glossary?t=key opens on that term)
  const glHref = k => `#/lab/glossary?t=${encodeURIComponent(k)}`;
  const glLink = (k, kb) => `<a class="la-bub-g" href="${glHref(k)}" data-labg="${esc(k)}">More in the Glossary${kb ? `<span class="la-bub-k"> · ${kb}</span>` : ''}</a>`;
  const qBtn = (k, l) => `<button type="button" class="la-q" data-latip="${esc(k)}" aria-expanded="false" aria-label="What ${esc(l)} means"><span aria-hidden="true">?</span></button>`;
  const TP = { el: null, btn: null, pin: false, t: 0, at: null };
  function showTip(btn, pin) {
    const t = TERM[btn.dataset.latip]; if (!t) return;
    clearTimeout(TP.t);
    if (TP.btn && TP.btn !== btn) hideTip();
    let el = TP.el; if (!el || !el.isConnected) { el = TP.el = document.createElement('div'); el.className = 'la-bub'; el.id = 'laBub'; el.setAttribute('role', 'tooltip'); document.body.appendChild(el) }
    el.innerHTML = `<b>${esc(t.name)}</b><span class="la-bub-s">${esc(t.short)}</span><span class="la-bub-l">${esc(t.long)}</span>${glLink(t.key, pin ? 'Tab' : '')}`;
    TP.btn = btn; TP.pin = TP.pin || !!pin; btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-describedby', 'laBub'); el.hidden = false;
    const r = btn.getBoundingClientRect(), w = Math.min(300, innerWidth - 24); el.style.width = w + 'px'; TP.at = [r.left, r.top];
    const h = el.offsetHeight, below = r.bottom + 8 + h <= innerHeight - 8;
    el.style.left = Math.round(Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2))) + 'px';
    el.style.top = Math.round(below ? r.bottom + 8 : Math.max(8, r.top - 8 - h)) + 'px';
    el.dataset.at = below ? 'below' : 'above';
  }
  function hideTip() { clearTimeout(TP.t); if (TP.el) TP.el.hidden = true; if (TP.btn) { TP.btn.setAttribute('aria-expanded', 'false'); TP.btn.removeAttribute('aria-describedby') } TP.btn = null; TP.pin = false }
  document.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-latip]');
    if (b) { ev.preventDefault(); ev.stopPropagation(); if (TP.btn === b && TP.pin) return hideTip(); TP.pin = false; return showTip(b, true) }
    if (ev.target.closest?.('.la-bub a')) { hideTip(); hideLabel(); track('lab_tip_glossary', { term: ev.target.closest('a').dataset.labg || '' }); return }   // the link follows on to the Glossary
    if (TP.btn && !ev.target.closest?.('.la-bub')) hideTip();
  }, true);
  document.addEventListener('pointerover', ev => { if (ev.pointerType === 'touch') return; const b = ev.target.closest?.('[data-latip]'); if (!b || TP.pin) return; clearTimeout(TP.t); TP.t = setTimeout(() => showTip(b, false), 120) });
  document.addEventListener('pointerout', ev => { const b = ev.target.closest?.('[data-latip]'); if (!b) return; clearTimeout(TP.t); if (!TP.pin && TP.btn === b) TP.t = setTimeout(hideTip, 250) });
  // the bubble holds a link, so the pointer can cross onto it: it stays open while hovered and closes once the pointer leaves
  document.addEventListener('pointerover', ev => { if (TP.el && ev.target.closest?.('#laBub')) clearTimeout(TP.t) });
  document.addEventListener('pointerout', ev => { if (!TP.el || TP.pin || !ev.target.closest?.('#laBub') || ev.relatedTarget?.closest?.('#laBub')) return; clearTimeout(TP.t); TP.t = setTimeout(hideTip, 250) });
  // keyboard: with the meaning pinned open, Tab from its "?" moves to the Glossary link; Shift+Tab or Esc goes back to the "?"
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Tab' || !TP.btn || TP.el?.hidden) return;
    const a = TP.el.querySelector('a');
    if (ev.target === TP.btn && TP.pin && !ev.shiftKey && a) { ev.preventDefault(); a.focus() }
    else if (ev.target === a && ev.shiftKey) { ev.preventDefault(); TP.btn.focus() }
    else if (ev.target === a) { const b = TP.btn; ev.preventDefault(); hideTip(); b.focus() }
  }, true);
  document.addEventListener('focusout', ev => { if (TP.pin || !TP.btn || ev.target !== TP.btn) return; if (!TP.el?.contains(ev.relatedTarget)) hideTip() });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && TP.btn && !TP.el?.hidden) { const b = TP.btn; hideTip(); b.focus?.(); ev.stopPropagation() } }, true);
  // a scroll that moves its "?" closes the meaning; a late scroll event from before it opened (the one that brought the
  // "?" into view) leaves it alone
  addEventListener('scroll', () => { if (!TP.btn || TP.el?.hidden) return; const r = TP.btn.getBoundingClientRect(), a = TP.at || [0, 0]; if (!TP.btn.isConnected || Math.abs(r.left - a[0]) > 2 || Math.abs(r.top - a[1]) > 2) hideTip() }, { passive: true, capture: true });
  addEventListener('resize', () => { if (TP.btn) hideTip() });
  // data-laterm="key": the "?" goes after the element's text, or after the element when it is a button or a link itself
  function decorate(rootEl = document) {
    for (const el of rootEl.querySelectorAll('[data-laterm]:not([data-laterm-on])')) {
      const k = el.dataset.laterm; el.setAttribute('data-laterm-on', ''); if (!TERM[k]) continue;
      const label = (el.textContent || TERM[k].name).trim(), tmp = document.createElement('span'); tmp.innerHTML = qBtn(k, label); const b = tmp.firstChild;
      const host = el.closest('button,a,summary,label'); if (host) host.after(b); else el.appendChild(b);
    }
  }
  /* ---------- every stat label in the Lab explains itself (msg-19): a label whose whole text is a term (L10, Edge,
     Hit rate, Streak, DvP and the rest) shows the glossary's short meaning on hover, or on focus for headings. Additive:
     it marks labels with data-slt and never changes their text. Labels with their own "?" or tip are left alone. ---------- */
  const LABEL_TERM = { 'L5': 'l10', 'L10': 'l10', 'L20': 'l10', 'LAST 10': 'l10', 'SEASON': 'season', 'H2H': 'h2h', 'EDGE': 'edge', 'EDGE VS MARKET': 'edgemkt', 'HIT RATE VS MARKET': 'edgemkt', 'VS MARKET': 'edgemkt', 'HIT RATE': 'hit', 'HIT RATES': 'hit',
    'STREAK': 'streak', 'STREAKS': 'streak', 'DVP': 'dvp', 'OPP RANK': 'opprank', 'AVG': 'avg', 'AVERAGE': 'avg', 'MEDIAN': 'median', 'CLV': 'clv', 'PUSH': 'push', 'BEST LINE': 'best', 'COMBINED L10': 'l10', 'ALL LEGS HIT': 'joint',
    'EDGE NOW': 'edgemkt', 'MODEL': 'chance', 'MODEL CHANCE': 'chance', 'OUR CHANCE': 'chance', 'MARKET': 'mkt', 'MARKET CHANCE': 'mkt', 'FLOODLIGHT CHANCE': 'chance', 'UNITS': 'units', 'UNITS WON': 'units' };
  const LABEL_SEL = 'th, dt, small, figcaption b, .lb, label > span, .kit-chip, .pb-wh';
  const ownText = el => { let t = ''; for (const n of el.childNodes) if (n.nodeType === 3) t += n.textContent; else if (n.nodeType === 1 && !n.matches('.la-q,.sr-only,svg,.pb-ar')) t += n.textContent; return t.replace(/\s+/g, ' ').trim() };
  function labelTerms(rootEl) {
    for (const el of rootEl.querySelectorAll(`:is(${LABEL_SEL}):not([data-slt0])`)) {
      el.setAttribute('data-slt0', '');
      if (el.closest('[data-tip],[data-latip],.la-tip,.la-bub,.ld-shr,.ld-gl,.la-drw,.la-tour,[contenteditable]') || el.querySelector('.la-q,[data-tip]') || el.nextElementSibling?.matches?.('.la-q')) continue;
      const k = LABEL_TERM[ownText(el).toUpperCase()]; if (!k || !TERM[k] || el.textContent.length > 24) continue;
      el.dataset.slt = k; el.classList.add('la-st');
      // headings take focus so a keyboard reaches the meaning too; the small labels inside a row's pills stay out of the tab order
      if (el.matches('th, dt, .lb, figcaption b, .pb-wh') && !el.matches('button, a, [tabindex]') && !el.closest('button, a, [role="img"]')) el.tabIndex = 0;
    }
  }
  const LT = { el: null, on: null, t: 0 };
  function showLabel(el, kb) {
    const t = TERM[el.dataset.slt]; if (!t) return; clearTimeout(LT.t);
    let b = LT.el; if (!b || !b.isConnected) { b = LT.el = document.createElement('div'); b.className = 'la-bub la-stb'; b.id = 'laStb'; b.setAttribute('role', 'tooltip'); document.body.appendChild(b) }
    b.innerHTML = `<b>${esc(t.name)}</b><span class="la-bub-s">${esc(t.short)}</span>${glLink(t.key, kb ? 'Enter' : '')}`;
    LT.on = el; el.setAttribute('aria-describedby', 'laStb'); b.hidden = false;
    const r = el.getBoundingClientRect(), w = Math.min(260, innerWidth - 24); b.style.width = w + 'px';
    const h = b.offsetHeight, below = r.bottom + 8 + h <= innerHeight - 8;
    b.style.left = Math.round(Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2))) + 'px';
    b.style.top = Math.round(below ? r.bottom + 8 : Math.max(8, r.top - 8 - h)) + 'px';
  }
  function hideLabel() { clearTimeout(LT.t); if (LT.el) LT.el.hidden = true; LT.on?.removeAttribute('aria-describedby'); LT.on = null }
  document.addEventListener('pointerover', ev => { if (ev.pointerType === 'touch') return; const el = ev.target.closest?.('[data-slt]'); if (!el) return; clearTimeout(LT.t); LT.t = setTimeout(() => showLabel(el), 150) });
  document.addEventListener('pointerout', ev => { const el = ev.target.closest?.('[data-slt]'); if (!el) return; clearTimeout(LT.t); if (LT.on === el || !LT.on) LT.t = setTimeout(hideLabel, 250) });
  // the pointer can cross from a label onto its bubble to reach the Glossary link
  document.addEventListener('pointerover', ev => { if (LT.el && ev.target.closest?.('#laStb')) clearTimeout(LT.t) });
  document.addEventListener('pointerout', ev => { if (!LT.el || !ev.target.closest?.('#laStb') || ev.relatedTarget?.closest?.('#laStb')) return; clearTimeout(LT.t); LT.t = setTimeout(hideLabel, 250) });
  document.addEventListener('focusin', ev => { const el = ev.target.closest?.('[data-slt]'); if (el && el === ev.target) showLabel(el, true); else if (LT.on && !ev.target.closest?.('.la-bub')) hideLabel() });
  // Enter on a focused label opens its full entry in the Glossary
  document.addEventListener('keydown', ev => { if (ev.key !== 'Enter' || ev.target !== LT.on || !ev.target.matches?.('[data-slt][tabindex]')) return; ev.preventDefault(); const k = ev.target.dataset.slt; hideLabel(); track('lab_tip_glossary', { term: k }); location.hash = glHref(k) });
  document.addEventListener('focusout', ev => { if (LT.on && ev.target === LT.on) hideLabel() });
  document.addEventListener('click', ev => { const el = ev.target.closest?.('[data-slt]'); if (el && ev.pointerType !== 'mouse' && !el.closest('button,a')) { LT.on === el ? hideLabel() : showLabel(el) } else if (LT.on) hideLabel() });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && LT.on && !LT.el?.hidden) { hideLabel(); ev.stopPropagation() } }, true);
  addEventListener('scroll', () => { if (LT.on) hideLabel() }, { passive: true, capture: true });
  let sltT = 0;
  const scanLabels = () => { if (sltT) return; sltT = setTimeout(() => { sltT = 0; const r = document.getElementById('pg-lab'); if (r && !r.hidden) labelTerms(r) }, 250) };
  let decT = 0;
  if (typeof MutationObserver === 'function' && document.documentElement) new MutationObserver(() => { scanLabels(); if (decT) return; decT = requestAnimationFrame(() => { decT = 0; decorate() }) }).observe(document.documentElement, { childList: true, subtree: true });
  const G = { el: null, from: null };
  function glossary(focusTerm) {
    if (G.el) closeDrawer(true);
    G.from = document.activeElement;
    const el = document.createElement('div'); el.className = 'la-drw';
    el.innerHTML = `<div class="la-scrim" data-lad="close"></div><section class="la-sheet" role="dialog" aria-modal="true" aria-labelledby="laGlT">
      <header class="la-sh"><div><h2 id="laGlT">Lab glossary</h2><p class="lb">What each number means and how many games stand behind it</p></div><button type="button" class="ib" data-lad="close" aria-label="Close the glossary">${ic('x', 18)}</button></header>
      <div class="la-sf"><label class="sr-only" for="laGlQ">Find a term</label><input id="laGlQ" type="search" placeholder="Find a term, like L10 or CLV…" autocomplete="off" spellcheck="false"></div>
      <dl class="la-gl" id="laGl">${TERMS.map(([k, name, short, long]) => `<div class="la-gi" id="la-term-${k}" data-term="${k}" data-q="${esc(norm(name + ' ' + short + ' ' + long))}" tabindex="-1"><dt>${esc(name)}</dt><dd><b>${esc(short)}</b> ${esc(long)}</dd></div>`).join('')}</dl>
      <p class="la-gl-none lb" id="laGlNone" hidden>No term matches. Try “hit”, “line” or “edge”.</p>
      <footer class="la-sfoot"><button type="button" class="lk" data-lad="keys">${ic('grid', 16)}Keyboard shortcuts</button><button type="button" class="lk" data-lad="tour">${ic('help', 16)}Take the Lab tour</button></footer></section>`;
    document.body.appendChild(el); G.el = el; root.classList.add('la-open');
    const q = el.querySelector('#laGlQ');
    q.addEventListener('input', () => { const v = norm(q.value); let n = 0; el.querySelectorAll('.la-gi').forEach(x => { const on = !v || x.dataset.q.includes(v); x.hidden = !on; if (on) n++ }); el.querySelector('#laGlNone').hidden = n > 0 });
    const t = focusTerm && el.querySelector(`#la-term-${CSS.escape(focusTerm)}`);
    if (t) { t.classList.add('on'); t.scrollIntoView({ block: 'center' }); t.focus() } else q.focus({ preventScroll: true });
    track('lab_glossary', { term: focusTerm || '' });
  }
  function closeDrawer(silent) { if (!G.el) return; G.el.remove(); G.el = null; root.classList.remove('la-open'); if (!silent && G.from?.isConnected) G.from.focus({ preventScroll: true }) }

  /* ---------- keyboard shortcuts ---------- */
  const KEYS = [
    { keys: ['?'], what: 'Show these shortcuts', where: 'Lab' },
    { keys: ['g', 'b'], what: 'Go to the Prop Board', where: 'Lab', then: true },
    { keys: ['g', 'c'], what: 'Go to Compare', where: 'Lab', then: true },
    { keys: ['g', 'w'], what: 'Go to Watchlist', where: 'Lab', then: true },
    { keys: ['g', 's'], what: 'Go to Slip Builder', where: 'Lab', then: true },
    { keys: ['g', 'l'], what: 'Go to the Lab home', where: 'Lab', then: true },
    { keys: ['c'], what: 'Compare the focused player', where: 'A focused line' },
    { keys: ['w'], what: 'Watch the focused line', where: 'A focused line' },
    { keys: ['s'], what: 'Add the focused line to your slip', where: 'A focused line' },
    { keys: ['l'], what: 'Copy a link to the focused line', where: 'A focused line' },
    { keys: [/Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Ctrl', 'K'], what: 'Search players and teams', where: 'Anywhere', plus: true },
    { keys: ['Esc'], what: 'Close a panel or drawer', where: 'Anywhere' },
  ];
  const keys = { add(k) { if (k?.keys?.length && k.what && !KEYS.some(x => x.what === k.what)) { KEYS.splice(KEYS.length - 2, 0, { where: 'Lab', ...k }) } }, list: () => KEYS.slice() };
  function shortcuts() {
    if (G.el) closeDrawer(true);
    G.from = document.activeElement;
    const groups = [...new Set(KEYS.map(k => k.where))];
    const kb = k => k.keys.map(x => `<kbd>${esc(x)}</kbd>`).join(k.then ? '<span class="la-then">then</span>' : k.plus ? '<span class="la-then">+</span>' : '<span class="la-then">or</span>');
    const el = document.createElement('div'); el.className = 'la-drw la-keysd';
    el.innerHTML = `<div class="la-scrim" data-lad="close"></div><section class="la-sheet la-keys" role="dialog" aria-modal="true" aria-labelledby="laKyT">
      <header class="la-sh"><div><h2 id="laKyT">Keyboard shortcuts</h2><p class="lb">They work while you’re not typing in a box</p></div><button type="button" class="ib" data-lad="close" aria-label="Close keyboard shortcuts">${ic('x', 18)}</button></header>
      <div class="la-kb">${groups.map(g => `<section><h3>${esc(g)}</h3><dl>${KEYS.filter(k => k.where === g).map(k => `<div><dt>${kb(k)}</dt><dd>${esc(k.what)}</dd></div>`).join('')}</dl></section>`).join('')}</div>
      <footer class="la-sfoot"><button type="button" class="lk" data-lad="gloss">${ic('book', 16)}Open the glossary</button><button type="button" class="lk" data-lad="tour">${ic('help', 16)}Take the Lab tour</button></footer></section>`;
    document.body.appendChild(el); G.el = el; root.classList.add('la-open');
    el.querySelector('.ib').focus();
  }
  document.addEventListener('click', ev => {
    const d = ev.target.closest?.('[data-lad]'); if (!d) return;
    const a = d.dataset.lad;
    if (a === 'close') return closeDrawer();
    if (a === 'keys') return shortcuts();
    if (a === 'gloss') return glossary();
    if (a === 'tour') { closeDrawer(true); return tour() }
  });
  document.addEventListener('click', ev => { const t = ev.target.closest?.('[data-lagloss]'); if (!t) return; ev.preventDefault(); glossary(t.dataset.lagloss || '') });
  // inside a drawer: Tab stays in it, Esc closes it
  document.addEventListener('keydown', ev => {
    if (!G.el) return;
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return closeDrawer() }
    if (ev.key !== 'Tab') return;
    const f = [...G.el.querySelectorAll('button,input,a[href],[tabindex="0"]')].filter(x => !x.hidden && x.offsetParent !== null);
    if (!f.length) return; const i = f.indexOf(document.activeElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus() } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus() }
  }, true);
  let gPending = 0;
  const GO = { b: '#/lab/explorer', c: '#/lab/compare', w: '#/lab/watchlist', s: '#/lab/slip', l: '#/lab' };
  document.addEventListener('keydown', ev => {
    if (G.el || ev.metaKey || ev.ctrlKey || ev.altKey || typing(ev.target) || !isLab(here())) return;
    if ([...document.querySelectorAll('[role="dialog"][aria-modal="true"]:not([hidden])')].some(d => d.getClientRects().length)) return;   // another panel is open: its keys win
    if (ev.key === '?') { ev.preventDefault(); return shortcuts() }
    if (gPending && Date.now() - gPending < 1200 && GO[ev.key]) { ev.preventDefault(); gPending = 0; location.hash = GO[ev.key]; return }
    gPending = ev.key === 'g' ? Date.now() : 0; if (ev.key === 'g') return;
    // the four actions on the focused row or card
    const A = { c: 'compare', w: 'watch', s: 'slip', l: 'link' }[ev.key]; if (!A) return;
    const host = ev.target.closest?.('[data-la-item]') || ev.target.closest?.('tr,li,article,.card,[data-la-host]')?.querySelector('[data-la-item]');
    if (!host) return; const b = host.querySelector(`[data-la="${A}"]`); if (!b) return;
    ev.preventDefault(); let it; try { it = JSON.parse(host.dataset.laItem) } catch (e) { return } act(A, it, document.activeElement);
  });

  /* ---------- the Lab dock: what you've gathered, and help, on every Lab page ---------- */
  let dk = null;
  /* only when it holds something, and it folds down to one small pill (remembered on this browser) */
  function dock() {
    const n = { c: T.cmp.players.length, w: T.watch.length, s: T.slip.length }, total = n.c + n.w + n.s;
    const on = isLab(here()) && here() !== 'lab' && !root.classList.contains('lab-embed') && total > 0;
    if (!on) { if (dk) dk.hidden = true; return }
    if (!dk) { dk = document.createElement('nav'); dk.className = 'la-dock'; dk.setAttribute('aria-label', 'Your Lab tools'); document.body.appendChild(dk) }
    const pg = ({ compare: 'labcompare', watchlist: 'labwatch', slip: 'labslip' })[(/^#\/lab\/(compare|watchlist|slip)\b/.exec(location.hash) || [])[1]] || '';
    const min = store.get('fl.labDock', '') === 'min', hadFocus = dk.contains(document.activeElement);
    const a = (href, page, icon, label, count) => !count ? '' : `<a href="${href}" class="la-dk${pg === page ? ' on' : ''}"${pg === page ? ' aria-current="page"' : ''}>${ic(icon, 16)}<span class="la-dk-t">${label}</span><b class="num" aria-label="${count} ${label === 'Watchlist' ? 'watched' : label === 'Slip' ? (count === 1 ? 'leg' : 'legs') : 'players'}">${count}</b></a>`;
    const tog = `<button type="button" class="la-dk la-dk-m" data-ladock aria-expanded="${!min}" aria-label="${min ? `Show your Lab tools (${total} kept)` : 'Fold your Lab tools away'}">${min ? `${ic('grid', 16)}<b class="num" aria-hidden="true">${total}</b>` : ic('down', 16)}</button>`;
    dk.classList.toggle('is-min', min);
    dk.innerHTML = min ? tog : `${a('#/lab/compare', 'labcompare', 'compare', 'Compare', n.c)}${a('#/lab/watchlist', 'labwatch', 'star', 'Watchlist', n.w)}${a('#/lab/slip', 'labslip', 'ticket', 'Slip', n.s)}${tog}`;
    dk.hidden = false;
    if (hadFocus) dk.querySelector('[data-ladock]')?.focus({ preventScroll: true });
  }
  document.addEventListener('click', ev => { if (!ev.target.closest?.('[data-ladock]')) return; store.set('fl.labDock', store.get('fl.labDock', '') === 'min' ? '' : 'min'); dock() });
  addEventListener('hashchange', () => dock());
  document.addEventListener('fl:page', () => { dock(); hintsFor() });
  addEventListener('hashchange', () => setTimeout(hintsFor, 400));

  /* ---------- one-time hints (Dec 12 redesign): a small note, once, the first time a feature is used; never blocking,
     never back once dismissed or shown (fl.hints) ---------- */
  const HN = { el: null, t: 0 };
  const HINTS = {
    board: '<b>Prop Board.</b> Each row is an open line. “L10 7/10” means over in 7 of the last 10 games. Select a row for its chart.',
    line: '<b>The numbers follow the line.</b> As you move it, the bars recolour and the hit rate recounts. The arrow keys move it in steps.',
  };
  function hideHint() { clearTimeout(HN.t); HN.el?.remove(); HN.el = null }
  /* QA (premium v3, P2-11): a hint belongs to the screen it was shown on, and never sits over a sheet or a dialog. It is
     not shown while one is open (and stays unseen, so it can come once later), and it goes as soon as the route
     changes, a sheet opens, or the reader clicks anything else. */
  const routeKey = () => (location.hash || '#/').split('?')[0];
  const sheetOpen = () => [...document.querySelectorAll('[aria-modal="true"],[role="dialog"],.fl-sheet.is-open,.flsheet')].some(e => e.getClientRects().length && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden');
  function hint(key, html) {
    const seen = store.get('fl.hints', {}); if (seen[key] || HN.el || root.classList.contains('lab-embed') || sheetOpen()) return false;
    store.set('fl.hints', { ...seen, [key]: Date.now() });
    const el = document.createElement('div'); el.className = 'fl-hint'; el.setAttribute('role', 'status'); el.dataset.hint = key;
    el.innerHTML = `<p>${html || HINTS[key] || ''}</p><button type="button" class="fl-btn fl-btn--ghost fl-btn--sm" data-lahint aria-label="Dismiss the tip">${ic('x', 16)}</button>`;
    document.body.appendChild(el); HN.el = el; HN.route = routeKey(); HN.t = setTimeout(hideHint, 15000); track('hint', { key });
    return true;
  }
  document.addEventListener('click', ev => { if (HN.el && (ev.target.closest?.('[data-lahint]') || !HN.el.contains(ev.target))) hideHint() }, true);
  const leftScreen = () => { if (HN.el && routeKey() !== HN.route) hideHint() };
  addEventListener('hashchange', leftScreen); addEventListener('popstate', leftScreen); document.addEventListener('fl:page', leftScreen);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && HN.el) hideHint() });
  // a chart's line, here or in the Lab's workspace frame (lab.html, same origin): the first drag or arrow key shows the tip
  const lineUsed = ev => { const t = ev.target?.closest?.('.flc-ln,.flc-tag'); if (!t || (ev.type === 'keydown' && !/^(Arrow|Page)/.test(ev.key))) return; setTimeout(() => hint('line'), ev.type === 'keydown' ? 600 : 900) };
  const watchLine = d => { if (!d || d.__flHint) return; d.__flHint = 1; d.addEventListener('pointerdown', lineUsed, true); d.addEventListener('keydown', lineUsed, true) };
  watchLine(document);
  function hintsFor() {
    if (!isLab(here())) return hideHint();
    if (/^#\/lab\/explorer\b/.test(location.hash)) setTimeout(() => /^#\/lab\/explorer\b/.test(location.hash) && hint('board'), 1200);
    const f = document.getElementById('labFrame'); if (!f || f.__flHint) return; f.__flHint = 1;
    const wire = () => { try { watchLine(f.contentDocument) } catch { /* another origin: no tip */ } };
    f.addEventListener('load', wire); wire();
  }

  /* ---------- the Lab tour: three short cards, opened only on request (glossary or shortcuts footer) ---------- */
  // [title, text, where it lives, the link's words]: the three places a first visit needs (live review msg-18)
  const TOUR = [
    ['Prop Board', 'Every open player line tonight in one table, with how often each player beat it. “L10 7/10” means over in 7 of the last 10 games; the small number is the sample. Select a row for its chart.', '#/lab/explorer', 'Open the Prop Board'],
    ['Trends', 'Players who keep clearing the same line, and the longest runs, each with the games behind it. A good place to find a line worth a closer look.', '#/lab/trends', 'Open Trends'],
    ['Slip', 'Add lines with + or Add to slip. The Slip shows each leg’s hit rates, flags legs from the same game, and counts how often they hit together. Research only: no bets, no payouts.', '#/lab/slip', 'Open the Slip'],
  ];
  const TR = { el: null, i: 0 };
  function tour() {
    if (TR.el) return; hideHint();
    TR.i = 0; const el = document.createElement('section'); el.className = 'la-tour'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'false'); el.setAttribute('aria-labelledby', 'laTourT');
    document.body.appendChild(el); TR.el = el; drawTour(); track('lab_tour', { step: 1 });
    el.querySelector('[data-latour="next"]')?.focus({ preventScroll: true });
  }
  function drawTour() {
    const [h, p, href, go] = TOUR[TR.i], last = TR.i === TOUR.length - 1;
    TR.el.innerHTML = `<button type="button" class="ib la-tour-x" data-latour="skip" aria-label="Close the tour for good">${ic('x', 16)}</button><p class="la-tour-n lb">Lab tour · ${TR.i + 1} of ${TOUR.length}</p><h2 id="laTourT" tabindex="-1">${esc(h)}</h2><p>${esc(p)}</p>
      ${href ? `<a class="lk la-tour-go" href="${esc(href)}">${esc(go)}${ic('right', 14)}</a>` : ''}
      <div class="la-tour-dots" aria-hidden="true">${TOUR.map((_, i) => `<i class="${i === TR.i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="la-tour-a"><button type="button" class="lk" data-latour="skip">${last ? 'Close' : 'Don’t show again'}</button><span>${TR.i ? '<button type="button" class="bt ghost sm" data-latour="back">Back</button>' : ''}<button type="button" class="bt sm" data-latour="next">${last ? 'Done' : 'Next'}</button></span></div>`;
  }
  function endTour(how) { if (!TR.el) return; TR.el.remove(); TR.el = null; store.set('fl.labTour', how || 'done'); track('lab_tour_end', { how, step: TR.i + 1 }) }
  document.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-latour]'); if (!b || !TR.el) return; const a = b.dataset.latour;
    if (a === 'skip') return endTour(TR.i === TOUR.length - 1 ? 'done' : 'skipped');
    if (a === 'next') { if (TR.i === TOUR.length - 1) return endTour('done'); TR.i++ } else if (a === 'back') TR.i = Math.max(0, TR.i - 1);
    drawTour(); TR.el.querySelector('#laTourT')?.focus({ preventScroll: true }); say(`${TOUR[TR.i][0]}. Step ${TR.i + 1} of ${TOUR.length}.`);
  });
  // Esc closes it for good wherever focus is, unless a dialog or a tip is open (Esc belongs to that first)
  document.addEventListener('keydown', ev => { if (TR.el && ev.key === 'Escape' && !G.el && !(TP.btn && !TP.el?.hidden)) { ev.preventDefault(); const was = TR.el.contains(document.activeElement); endTour('skipped'); if (was) document.querySelector('.lab-ph h1,#labNav a[aria-current="page"]')?.focus({ preventScroll: true }) } });
  // the tour belongs to the Lab: another page closes it (it was already counted as seen)
  document.addEventListener('fl:page', ev => { if (TR.el && (ev.detail?.name || here()) !== 'lab') { TR.el.remove(); TR.el = null } });

  /* ---------- the quick-add "+" (for board rows and cards): one button that opens a two-item menu, Add to slip and
     Watch, and says what happened in a toast. plus(p) returns the button's HTML; the clicks are handled here, before the
     row's own click, so pressing "+" never opens the row. ---------- */
  const PM = { el: null, btn: null };
  function plus(p, o = {}) {
    const it = item(p); if (!it?.name || !it.k) return '';
    const who = `${it.name}, ${it.text}`;
    return `<span class="la-plus${o.size === 'sm' ? ' la-sm' : ''}" data-la-item="${enc(it)}"><button type="button" class="la-pb" data-laplus="" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(`Add ${who} to your slip or watchlist`)}" title="Add to slip or watchlist">${ic('plus', o.size === 'sm' ? 16 : 18)}</button></span>`;
  }
  function closePlus(back) {
    if (!PM.el) return; PM.el.remove(); PM.el = null; const b = PM.btn; PM.btn = null;
    if (b) { b.setAttribute('aria-expanded', 'false'); if (back && b.isConnected) b.focus({ preventScroll: true }) }
  }
  // the menu sits under its "+" (above it near the bottom of the screen) and follows it on scroll; it closes once the "+" leaves the screen
  function placePlus() {
    const m = PM.el, b = PM.btn; if (!m || !b) return; const r = b.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = innerHeight;
    if (!b.isConnected || r.bottom < 0 || r.top > vh) return closePlus();
    const mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(vw - mw - 8, r.right - mw)) + 'px';
    m.style.top = (r.bottom + 6 + mh > vh - 8 ? Math.max(8, r.top - mh - 6) : r.bottom + 6) + 'px';
  }
  function openPlus(btn) {
    let it; try { it = JSON.parse(btn.closest('[data-la-item]').dataset.laItem) } catch (e) { return }
    closePlus(); PM.btn = btn; btn.setAttribute('aria-expanded', 'true');
    const s = slip.has(it), w = watch.has(it, 'prop');
    const m = document.createElement('div'); m.className = 'la-pm'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', `Add ${it.name}, ${it.text}`);
    m.innerHTML = `<button type="button" role="menuitem" data-lapm="slip">${ic(s ? 'check' : 'ticket', 16)}<span>${s ? 'On your slip: take it off' : 'Add to slip'}</span></button>
      <button type="button" role="menuitem" data-lapm="watch">${ic('star', 16)}<span>${w ? 'Watching: stop' : 'Watch this line'}</span></button>`;
    m._it = it; document.body.appendChild(m); PM.el = m;
    placePlus();
    m.querySelector('[role="menuitem"]').focus({ preventScroll: true });
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-laplus]');
    if (b) { ev.preventDefault(); ev.stopPropagation(); return PM.btn === b ? closePlus(true) : openPlus(b) }
    const mi = ev.target.closest?.('[data-lapm]');
    if (mi && PM.el?.contains(mi)) { ev.preventDefault(); ev.stopPropagation(); const it = PM.el._it; closePlus(true); act(mi.dataset.lapm, it, 'plus'); return }
    if (PM.el && !PM.el.contains(ev.target)) closePlus();
  }, true);
  document.addEventListener('keydown', ev => {
    if (!PM.el) return;
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return closePlus(true) }
    if (ev.key === 'Tab') return closePlus();
    const items = [...PM.el.querySelectorAll('[role="menuitem"]')], i = items.indexOf(document.activeElement);
    if (/^(ArrowDown|ArrowUp|Home|End)$/.test(ev.key)) { ev.preventDefault(); const j = ev.key === 'Home' ? 0 : ev.key === 'End' ? items.length - 1 : (i + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[j].focus() }
  }, true);
  addEventListener('scroll', () => placePlus(), { passive: true, capture: true });
  addEventListener('resize', () => closePlus());
  addEventListener('hashchange', () => closePlus());

  window.flLabActs = { labelTerms, LABEL_TERM, item, html, plus, paint, watch, slip, compare, notice, glossary, shortcuts, tour, hint, keys, act, TERMS: TERM, TERM_LIST: TERMS, term: k => TERM[k] || null, tip, decorate, hideTip, norm,
    counts: () => ({ compare: T.cmp.players.length, watch: T.watch.length, slip: T.slip.length }) };
  // the Prop Board's inspector (labpage.js, Lab Core) calls these with a verified market; each says what it did
  window.flLabActions = { compare: p => act('compare', item(p)), watch: p => act('watch', item(p)), slip: p => act('slip', item(p)), link: p => act('link', item(p)),
    has: p => { const it = item(p); return { compare: compare.has(it), watch: watch.has(it, it?.k ? 'prop' : 'player'), slip: slip.has(it) } } };
  dock();
})();
