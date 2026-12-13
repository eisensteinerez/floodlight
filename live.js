/* Floodlight · Live: every game of the day, in every sport, on one page (premium redesign v3, Dec 13 2026, brief part 12).
   It reads the same list Home keeps fresh (home.js) and only draws it.
   - One compact toolbar: Live / Upcoming / Finished / All, a day stepper, a sport menu and a Filters button. Everything
     secondary (show only, where to watch, order, layout, spoiler-free) sits in the Filters panel: a popover on a wide
     screen, a bottom sheet on a phone. Every filter and saved choice from before still works (same keys).
   - Games are grouped by sport, then league or competition, with the reader's teams first. A league header carries its
     mark, name, game count and a fold toggle (remembered). Each game is one full-width row, FotMob style: crest, name,
     right-aligned tabular score, and a fixed status column in each sport's own words (Q4 · 4:12, HT, 67', Top 7th,
     P2 · 12:10, Final, 7:30 PM). On a wide screen the leagues sit in two columns and rows carry TV and pick context.
   - Live updates patch the rows in place (morph.js): only a changed score flashes, scroll and folds stay put.
   - Freshness: "Updated 20 s ago" with a green dot while the scores are current. The scores count as late once three
     polling intervals pass without a successful read (90 s while games are live, 3 min otherwise, 6 min on data saver):
     the dot turns amber, the line says "Delayed · last update …" with Try again, and no row shows a live dot. */
(() => {
  const { esc } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const SPORTS = [['all', 'All sports'], ['soccer', 'Soccer'], ['football', 'Football'], ['basketball', 'Basketball'], ['baseball', 'Baseball'], ['hockey', 'Hockey'], ['tennis', 'Tennis'], ['ufc', 'UFC']];
  const SPORT_ORDER = SPORTS.map(s => s[0]);
  /* The reader's choices are kept in this browser, so leaving Live and coming back finds the page as it was. */
  const KEEP = 'fl.liveF';
  const kept = (() => { try { return JSON.parse(localStorage.getItem(KEEP) || '{}') } catch { return {} } })();
  // view: 'compact' is the row list (the default since v3), 'cards' the old card grid for whoever picked it
  const L = { sport: kept.sport || 'all', show: ['live', 'next', 'done', 'all'].includes(kept.show) ? kept.show : 'live', only: kept.only || 'all', watch: kept.watch || 'any', sort: kept.sort || 'big', day: 0, dshow: '', timer: null, more: new Set(), fold: new Set(kept.fold || []),
    view: (() => { try { return localStorage.getItem('fl.liveView') === 'cards' ? 'cards' : 'compact' } catch { return 'compact' } })() };
  const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify({ sport: L.sport, show: L.show, only: L.only, watch: L.watch, sort: L.sort, fold: [...L.fold].slice(-60) })) } catch { /* storage blocked (private browsing): carry on without it */ } };
  const hub = () => window.flHub;
  const hubAttr = g => `data-live="${esc(g.sport)}|${esc(g.lg || '')}|${esc(g.id)}"`;
  const slug = s => String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'x';

  /* what the filters read, all from the scoreboard */
  const CLOSE = { football: 8, basketball: 6, hockey: 1, soccer: 1, baseball: 2 };
  const gap = g => Math.abs((+g.a.score || 0) - (+g.b.score || 0));
  const isClose = g => g.state === 'in' && CLOSE[g.sport] != null && g.a.score !== '' && gap(g) <= CLOSE[g.sport];
  const isOT = g => g.state !== 'pre' && /\b(OT|\d?OT|overtime|extra time|ET|AET|SO|shootout|penalties|pens)\b/i.test(`${g.clock} ${g.final}`);
  function upset(g) {   // a ranked side behind a lower-ranked or unranked one, or the market's clear favourite behind
    if (g.state === 'pre' || g.a.score === '') return false;
    const lead = +g.a.score > +g.b.score ? g.a : +g.b.score > +g.a.score ? g.b : null; if (!lead) return false;
    const trail = lead === g.a ? g.b : g.a;
    if (trail.rank && (!lead.rank || lead.rank > trail.rank)) return true;
    return trail.ml != null && trail.ml >= .65;
  }
  /* Show only: each label says what it keeps without needing the row around it, and each has one line saying how a game
     qualifies (shown under the option, read with it, and used in the empty state). */
  const ONLY = [['all', 'Every game'], ['close', 'Close games'], ['upset', 'Potential upsets'], ['ot', 'Overtime'], ['tv', 'On TV'], ['mine', 'My teams'], ['pred', 'Predictions available']];
  const ONLY_WHY = { all: 'No filter: every game for the day and sport you picked.', close: 'Games in play where the margin is within a score or two for the sport.',
    upset: 'Games where a ranked team or the betting favourite is behind.', ot: 'Games that went to overtime, extra time or a shootout.', tv: 'Games on a national TV network in the US listing.',
    mine: 'Games of the teams you follow and games on your watchlist.', pred: 'Games Floodlight has published a pre-game prediction for.' };
  const ONLY_NONE = { close: 'close games', upset: 'potential upsets', ot: 'games in overtime', tv: 'games on national TV', mine: 'games from your teams', pred: 'games with a prediction' };
  /* Where to watch: broadcast.js sorts each game's channels from the feed's own market and type. */
  const WATCH = window.flTV?.FILTERS || [['any', 'Any']];
  const watchOk = g => !window.flTV || window.flTV.test(L.watch, g.watch);
  const nat = g => !!g.tvNat, onAir = g => !!(g.watch ? g.watch.all.length : g.tv);
  const hasPick = g => !!window.flMC?.hasPick?.(g);
  const ONLY_F = { all: () => true, close: isClose, ot: isOT, upset, tv: g => nat(g), mine: g => mine(g), pred: hasPick };

  /* score changes seen from this tab: the "just scored" order and tag, and the brief highlight on the score that moved */
  const scored = new Map(), lastScore = new Map(), hot = new Map();
  let hotT = 0;
  function track() {
    const now = Date.now();
    for (const g of hub()?.games() || []) {
      if (g.state === 'pre') continue;
      const k = `${g.a.score}-${g.b.score}`, was = lastScore.get(g.key);
      if (was != null && was !== k) { const [wa, wb] = was.split('-'); scored.set(g.key, now); hot.set(g.key, { until: now + 6000, a: wa !== String(g.a.score), b: wb !== String(g.b.score) }) }
      lastScore.set(g.key, k);
    }
    // the highlight goes once its six seconds are up, even if no new score arrives
    if (hot.size) { clearTimeout(hotT); hotT = setTimeout(() => { const t = Date.now(); for (const [k, h] of hot) if (h.until <= t) hot.delete(k); redraw() }, 6100) }
  }
  const hotOf = g => { const h = hot.get(g.key); return h && h.until > Date.now() ? h : null };
  const agoS = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 10 ? 'just now' : s < 60 ? `${Math.floor(s / 5) * 5} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago` };
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : `${m} min ago` };
  const DAYS = 3;   // the stepper reaches three days either side of today
  const dayDate = o => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + o); return d };
  const dayWords = o => Math.abs(o) === 1 ? dayLabel(o).toLowerCase() : `on ${dayLabel(o)}`;   // "yesterday", "on Tue, Dec 15"
  const dayLabel = o => o === 0 ? 'Today' : o === -1 ? 'Yesterday' : o === 1 ? 'Tomorrow' : dayDate(o).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const hm = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  /* ---------- status in each sport's own words ---------- */
  const ordN = s => { const m = /(\d+)/.exec(s); return m ? +m[1] : 0 };
  const sfx = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  function liveWord(g, raw) {
    const s = raw.replace(/\s+/g, ' ').trim(), sp = g.sport;
    if (sp === 'soccer') {
      if (/^HT$|half ?time/i.test(s)) return 'HT';
      const m = /(\d+)'?\s*(?:\+\s*(\d+)'?)?/.exec(s); if (m && /'/.test(s)) return m[2] ? `${m[1]}+${m[2]}'` : `${m[1]}'`;
      return s || 'Live';
    }
    if (sp === 'baseball') {
      const m = /^(top|bot(?:tom)?|mid(?:dle)?|end)\b\D*(\d+)/i.exec(s);
      if (m) return `${{ t: 'Top', b: 'Bot', m: 'Mid', e: 'End' }[m[1][0].toLowerCase()]} ${sfx(+m[2])}`;
      return s || 'Live';
    }
    if (sp === 'basketball' || sp === 'football' || sp === 'hockey') {
      if (/half ?time/i.test(s)) return 'HT';
      const halves = sp === 'basketball' && /half/i.test(s) && !/half ?time/i.test(s), P = sp === 'hockey' ? 'P' : halves ? 'H' : 'Q';
      const clock = (/(\d{1,2}:\d{2}(?:\.\d)?)/.exec(s) || [])[1] || '';
      let per = '';
      const ot = /(\d)\s*OT\b/i.exec(s);
      if (ot) per = `${ot[1]}OT`; else if (/\bOT\b|overtime/i.test(s)) per = 'OT'; else if (/\bSO\b|shootout/i.test(s)) per = 'SO';
      else { const m = /\b([QPH])(\d)\b/.exec(s) || /\b(\d)(?:st|nd|rd|th)\b/i.exec(s); if (m) per = P + (m[2] || m[1]) }
      if (/^end\b|^end of/i.test(s)) return per ? `End ${per}` : 'End';
      if (/intermission/i.test(s)) return per ? `${per} break` : 'Break';
      return per && clock ? `${per} · ${clock}` : per || clock || s || 'Live';
    }
    return s || 'Live';
  }
  function finalWord(g, raw) {
    const s = String(raw || '').trim();
    if (g.sport === 'soccer') return /aet|pen/i.test(s) ? s.replace(/^FT[-\s]*/i, '') || 'FT' : 'FT';
    const ot = /(\d)\s*OT\b/i.exec(s); if (ot) return `Final · ${ot[1]}OT`;
    if (/\bOT\b|overtime/i.test(s)) return 'Final · OT';
    if (/\bSO\b|shootout/i.test(s)) return 'Final · SO';
    const inn = /final\/(\d+)/i.exec(s); if (g.sport === 'baseball' && inn) return `Final · ${inn[1]}`;
    return 'Final';
  }
  // { t: what the status column says, k: 'pre' | 'in' | 'post' | 'off', said: the words a screen reader hears }
  function statusOf(g) {
    if (g.note && /postpon/i.test(g.note)) return { t: 'Postponed', k: 'off', said: 'postponed' };
    if (g.note && /cancel/i.test(g.note)) return { t: 'Cancelled', k: 'off', said: 'cancelled' };
    if (g.note && /suspend|delay/i.test(g.note) && g.state !== 'post') return { t: /suspend/i.test(g.note) ? 'Suspended' : 'Delayed', k: 'off', said: g.note.toLowerCase() };
    if (g.state === 'pre') return { t: hm(g.date), k: 'pre', said: `starts ${hm(g.date)}` };
    if (g.state === 'post') { const t = finalWord(g, g.final); return { t, k: 'post', said: t.replace(' · ', ', ').replace(/^FT$/, 'full time').toLowerCase() } }
    const t = liveWord(g, g.clock || '');
    return { t, k: 'in', said: `live, ${t.replace(/\bQ(\d)/, (_, n) => `${sfx(+n)} quarter`).replace(/\bP(\d)/, (_, n) => `${sfx(+n)} period`).replace(/\bH(\d)/, (_, n) => `${sfx(+n)} half`).replace(/^HT$/, 'half time').replace(' · ', ' ')}` };
  }

  /* ---------- grouping ---------- */
  const TOP_SOCCER = /premier league|laliga|la liga|bundesliga|serie a|ligue 1|champions league|europa league|conference league|mls|fa cup|copa|eredivisie|liga mx|world cup|euro\b|nations league/i;
  const YOUTH = /\bu-?(1[5-9]|2[0-3])\b|youth|under-?\d|reserves|friendl/i;
  // a soccer game names its competition; when the feed leaves that out, the league code (eng.1) is turned back into its name
  const lgNamed = code => { try { const r = (typeof LEAGUES !== 'undefined' ? LEAGUES : []).find(l => l[1] === code); return r ? r[2] : '' } catch (e) { return '' } };
  const comp = g => g.sport === 'soccer' ? (g.lgName || lgNamed(g.league) || 'Soccer') : g.short || g.sport;
  const mine = g => { try { return !!(window.flHome?.isMine?.(g) || window.flHome?.watching?.(g.key)) } catch { return false } };
  function pop(g) {   // how much a game is likely to matter to most people: league weight, ranks, TV, a top soccer league; youth and friendlies sink
    const c = comp(g); let p = (g.weight || 3) * 10 + (g.a.rank ? 8 : 0) + (g.b.rank ? 8 : 0) + (nat(g) ? 6 : onAir(g) ? 2 : 0) + (mine(g) ? 60 : 0);
    if (g.sport === 'soccer') p += TOP_SOCCER.test(c) && !YOUTH.test(c) ? 30 : 0;
    if (YOUTH.test(c) || YOUTH.test(`${g.a.full} ${g.b.full}`)) p -= 35;
    return p;
  }
  const evenness = g => g.a.ml != null && g.b.ml != null ? Math.abs(g.a.ml - g.b.ml) : g.state === 'in' ? gap(g) / 10 + .5 : 9;
  const SORTS = { soon: (a, b) => a.date - b.date, pop: (a, b) => pop(b) - pop(a), close: (a, b) => (a.state === 'in' && b.state === 'in' ? gap(a) - gap(b) : evenness(a) - evenness(b)) || a.date - b.date,
    ranked: (a, b) => (!!(b.a.rank || b.b.rank) - !!(a.a.rank || a.b.rank)) || (Math.min(a.a.rank || 99, a.b.rank || 99) - Math.min(b.a.rank || 99, b.b.rank || 99)) || a.date - b.date,
    tv: (a, b) => (nat(b) - nat(a)) || (onAir(b) - onAir(a)) || pop(b) - pop(a), mine: (a, b) => (mine(b) - mine(a)) || a.date - b.date, just: (a, b) => (scored.get(b.key) || 0) - (scored.get(a.key) || 0) };
  const SORT_NAMES = [['big', 'By competition'], ['soon', 'Starting soonest'], ['pop', 'Most popular'], ['close', 'Closest matchup'], ['ranked', 'Ranked teams first'], ['tv', 'National TV first'], ['mine', 'My teams first']];
  const STATE_RANK = { in: 0, pre: 1, post: 2 };
  const inGroup = show => show === 'done' ? (a, b) => b.date - a.date : show === 'all' ? (a, b) => (STATE_RANK[a.state] - STATE_RANK[b.state]) || (a.state === 'post' ? b.date - a.date : a.date - b.date) : SORTS.soon;
  const FLAT = 24, CAP = 8, LONG = 40;   // a long night caps each league at eight rows with "Show all"
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const CHEV = '<svg class="lw-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  /* one league (or "Your teams", or one ordered list): a header row that folds, then its rows */
  function group(id, title, gs, o = {}) {
    const folded = o.fold !== false && L.fold.has(id), all = L.more.has(id), cap = o.cap || 0, shown = cap && !all ? gs.slice(0, cap) : gs, hid = gs.length - shown.length, hid$ = 'lvh-' + slug(id);
    const live = gs.filter(g => g.state === 'in').length, count = `${plural(gs.length, 'game', 'games')}${live && live < gs.length ? ` · ${live} live` : ''}`;
    const mark = `<span class="lw-mark" aria-hidden="true">${o.icon ? ic(o.icon, 16) : ''}</span>`;
    const head = o.fold === false ? `<h2 class="lw-gh" id="${hid$}"><span class="lw-ghb">${mark}<span class="lw-gn">${esc(title)}</span><span class="lw-gc">${count}</span></span></h2>`
      : `<h2 class="lw-gh" id="${hid$}"><button type="button" class="lw-ghb lw-fold" aria-expanded="${!folded}" data-livefold="${esc(id)}">${mark}<span class="lw-gn">${esc(title)}</span><span class="lw-gc">${count}</span>${CHEV}</button></h2>`;
    const body = folded ? '' : `${L.view === 'cards' ? `<div class="g4 hm-cards lw-cards">${shown.map(card).join('')}</div>` : `<div class="lw-rows">${shown.map(g => row(g, o.flat)).join('')}</div>`}
      ${hid > 0 ? `<button type="button" class="lw-more" data-livemore="${esc(id)}">Show all ${gs.length} ${esc(o.noun || 'games')}</button>` : all && cap && gs.length > cap ? `<button type="button" class="lw-more" data-liveless="${esc(id)}">Show fewer</button>` : ''}`;
    return `<section class="lw-g${folded ? ' folded' : ''}${o.cls ? ' ' + o.cls : ''}" aria-labelledby="${hid$}" data-lvsec="${esc(id)}">${head}${body}</section>`;
  }
  function arrange(list, show) {
    if (L.sort !== 'big') {   // one ordered list, a page at a time, each row naming its league
      const sorted = [...list].sort(SORTS[L.sort] || SORTS.soon), name = (SORT_NAMES.find(x => x[0] === L.sort) || [])[1] || (L.sort === 'just' ? 'Just scored first' : 'Ordered');
      return [group('flat', name, sorted, { cap: FLAT, fold: false, flat: true, icon: 'live', noun: show === 'live' ? 'live games' : 'games' })];
    }
    const out = [], sort = inGroup(show), cap = list.length > LONG ? CAP : 0;
    const my = list.filter(mine).sort(sort), used = new Set(my.map(g => g.key));
    if (my.length) out.push(group('mine', 'Your teams', my, { icon: 'star', flat: true, cap }));
    const groups = new Map();
    for (const g of list) { if (used.has(g.key)) continue; const k = comp(g); if (!groups.has(k)) groups.set(k, { k, sport: g.sport, gs: [] }); groups.get(k).gs.push(g) }
    // sport, then league: a sport ranks by its biggest league, a league by its biggest game
    const gp = x => Math.max(...x.gs.map(pop)), sportTop = new Map();
    for (const x of groups.values()) sportTop.set(x.sport, Math.max(sportTop.get(x.sport) ?? -1e9, gp(x)));
    const order = [...groups.values()].sort((x, y) => (sportTop.get(y.sport) - sportTop.get(x.sport)) || (SPORT_ORDER.indexOf(x.sport) - SPORT_ORDER.indexOf(y.sport)) || (gp(y) - gp(x)));
    // folding is remembered by competition name, so "NCAAB" stays folded tomorrow too
    for (const x of order) out.push(group('c:' + x.k, x.k, x.gs.sort(sort), { cap, icon: x.sport, noun: `${x.k} games` }));
    return out;
  }

  /* ---------- one game: a row ---------- */
  const ini = n => { const w = String(n || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().split(/\s+/).filter(Boolean); return !w.length ? '' : w.length === 1 ? w[0].slice(0, 2).toUpperCase() : (w[0][0] + w[1][0]).toUpperCase() };
  // a crest, or the team's initials on its own colour (low strength) when the feed has no logo or the picture fails
  const crest = t => `<span class="lw-logo"${t.color ? ` style="--tc:${esc(t.color)}"` : ''}>${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy" decoding="async" onerror="this.nextElementSibling.hidden=false;this.remove()">` : ''}<span class="lw-ini" aria-hidden="true"${t.logo ? ' hidden' : ''}>${esc(ini(t.full || t.name))}</span></span>`;
  const sp = g => g.state !== 'pre' && !!window.flMC?.spoil(g.key);
  function said(g, st) {
    const hide = sp(g), A = g.a.full || g.a.name, B = g.b.full || g.b.name;
    return `${A} ${g.state === 'pre' || hide || st.k === 'off' && g.a.score === '' ? 'v' : `${g.a.score} to ${g.b.score}`} ${B}, ${st.said}${hide ? ', score hidden by spoiler-free mode' : ''}${g.tv ? `, on ${g.tv}` : ''}`;
  }
  function row(g, flat) {
    const st = statusOf(g), hide = sp(g), h = hotOf(g), post = g.state === 'post' && !hide;
    const team = (t, o, side) => { const nm = t.name || t.full, full = t.full && t.full !== nm ? t.full : '', ab = t.ab && t.ab.toLowerCase() !== String(nm).toLowerCase() ? t.ab : '';
      return `<span class="lw-t${post && o.winner ? ' lose' : ''}${post && t.winner ? ' win' : ''}">${crest(t)}<span class="lw-nm">${t.rank ? `<em class="lw-rk">${esc(t.rank)}</em>` : ''}<span class="n-s">${esc(nm)}</span>${full ? `<span class="n-f">${esc(full)}</span>` : ''}${ab ? `<span class="n-a">${esc(ab)}</span>` : ''}</span>${t.record ? `<small class="lw-rec num">${esc(t.record)}</small>` : ''}${g.state === 'pre' || (st.k === 'off' && t.score === '') ? '' : `<b class="lw-sc num${h?.[side] ? ' bump' : ''}">${hide ? '<span aria-hidden="true">–</span>' : esc(t.score)}</b>`}</span>` };
    const x = [g.tv ? `<span class="lw-tv">${ic('tv', 14)}<span>${esc(g.tv)}</span></span>` : '', hasPick(g) ? '<span class="lw-pick">Pick</span>' : '', just(g)].filter(Boolean).join('');
    return `<button type="button" class="lw-row k-${st.k}" ${hubAttr(g)} aria-label="${esc(said(g, st))}">
      <span class="lw-st"><span class="lw-stt num">${st.k === 'in' ? '<i class="lw-dot" aria-hidden="true"></i>' : ''}${esc(st.t)}</span>${flat ? `<small class="lw-lgt">${esc(comp(g))}</small>` : ''}</span>
      <span class="lw-ts">${team(g.a, g.b, 'a')}${team(g.b, g.a, 'b')}</span>${x ? `<span class="lw-x">${x}</span>` : ''}</button>`;
  }
  // a tag on a game whose score changed in the last few minutes, unless its score is hidden
  const just = g => { const t = scored.get(g.key); return t && Date.now() - t < 5 * 60000 && g.state === 'in' && !sp(g) ? `<span class="lw-just">Scored ${ago(t)}</span>` : '' };
  // the card layout (Filters, Layout: Cards): the same card Home draws
  const TINT = 'var(--muted)';
  const cardFacts = g => ({ id: 'lv' + g.key, hc: g.a.color || TINT, ac: g.b.color || TINT, label: said(g, statusOf(g)), state: g.state, lg: g.lgName || g.short, tv: g.tv,
    a: { name: g.a.name, ab: g.a.ab, logo: g.a.logo, score: g.a.score, rank: g.a.rank, lose: g.state === 'post' && g.b.winner, win: g.a.winner }, b: { name: g.b.name, ab: g.b.ab, logo: g.b.logo, score: g.b.score, rank: g.b.rank, lose: g.state === 'post' && g.a.winner, win: g.b.winner },
    clock: statusOf(g).t, final: g.final, note: g.note, date: g.date, ...(sp(g) ? { spoil: true } : {}) });
  const card = g => window.flCard ? window.flCard({ ...cardFacts(g), attrs: hubAttr(g), extra: just(g) }) : row(g);

  /* ---------- freshness ---------- */
  const STALE_X = 3;   // the scores count as late after three polling intervals without a successful read
  const pollMs = () => (hub()?.games?.() || []).some(g => g.state === 'in') ? 30000 : 60000;
  const everyMs = () => window.flSaver?.() ? 120000 : pollMs();
  // only the scoreboards this page reads (ESPN's, through Home's loader); a sport page's own feed failing is not Live's news
  const badBoards = () => (window.flFeeds?.bad?.() || []).filter(r => r.kind === 'scoreboard' && r.espn);
  const andList = xs => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
  function fresh() {
    const at0 = hub()?.at?.() || 0, every = everyMs(), bad = badBoards();
    // every scoreboard this page reads is failing: Home's board time says when it last tried, not when it last worked
    const known = (window.flFeeds?.list?.() || []).filter(r => r.kind === 'scoreboard' && r.espn), down = known.length > 0 && known.every(r => r.bad);
    const at = down ? Math.max(0, ...known.map(r => r.good || 0)) : at0;
    return { at, tried: at0, every, down, stale: L.day === 0 && (down || (!!at && Date.now() - at > STALE_X * every)), bad };
  }
  function freshLine(F, quiet) {
    if (F.down && !F.at) return `<p class="lw-fresh is-late" data-fl-stale><span class="lw-fdot late" aria-hidden="true"></span><span><b>Scores unavailable</b> · nothing has loaded yet</span></p>`;
    if (!F.at) return `<p class="lw-fresh" role="status"><span class="lw-fdot wait" aria-hidden="true"></span>Loading scores…</p>`;
    if (L.day !== 0) return `<p class="lw-fresh"><span>Scores ${esc(dayWords(L.day).replace(/^on /, 'for '))} · updated <span data-lvago="${F.at}">${agoS(F.at)}</span></span></p>`;
    if (F.stale) return `<p class="lw-fresh is-late" data-fl-stale><span class="lw-fdot late" aria-hidden="true"></span><span><b>Delayed</b> · last update <span data-lvago="${F.at}">${agoS(F.at)}</span></span>${quiet ? '' : '<button type="button" class="lw-retry" data-liveretry>Try again</button>'}</p>`;
    return `<p class="lw-fresh"><span class="lw-fdot ok" aria-hidden="true"></span><span>Updated <span data-lvago="${F.at}">${agoS(F.at)}</span><span class="lw-every"> · every ${Math.round(F.every / 1000) >= 60 ? `${Math.round(F.every / 60000)} min` : `${Math.round(F.every / 1000)} s`}</span></span></p>`;
  }

  /* ---------- the page ---------- */
  const showFor = () => L.day === 0 ? L.show : L.dshow || (L.day < 0 ? 'done' : 'next');
  const SHOWS = () => L.day === 0 ? [['live', 'Live'], ['next', 'Upcoming'], ['done', 'Finished'], ['all', 'All']] : L.day < 0 ? [['done', 'Finished'], ['all', 'All']] : [['next', 'Upcoming'], ['all', 'All']];
  let lastCount = 0;
  function render(el) {
    if (!el.querySelector(':scope > #lvMain')) { el.innerHTML = `<div class="lw" id="lvMain"></div>${sheetShell()}`; bindSheet(el) }
    const main = el.querySelector('#lvMain');
    const H = hub(), games = H?.games() || [], ready = !!H?.at(), today = L.day === 0, F = fresh();
    const ufcLive = today ? (H?.ufc() || []).filter(e => e.state === 'in') : [];
    const inSport = g => L.sport === 'all' || g.sport === L.sport, only = ONLY_F[L.only] || ONLY_F.all;
    const by = { live: games.filter(g => g.state === 'in'), next: games.filter(g => g.state === 'pre'), done: games.filter(g => g.state === 'post'), all: games };
    const show = showFor(), keepF = g => inSport(g) && only(g) && watchOk(g);
    const list = (by[show] || by.all).filter(keepF);
    const n = k => (by[k] || []).filter(keepF).length + (k === 'live' && (L.sport === 'all' || L.sport === 'ufc') && L.only === 'all' ? ufcLive.length : 0);
    const liveIn = k => by.live.filter(g => k === 'all' || g.sport === k).length + ((k === 'all' || k === 'ufc') ? ufcLive.length : 0);
    if ((L.sort === 'just' && show !== 'live') || (L.sort === 'soon' && show === 'done') || !(L.sort in SORTS || L.sort === 'big')) L.sort = 'big';
    const ufcRows = show === 'live' && L.only === 'all' && (L.sport === 'all' || L.sport === 'ufc') ? ufcLive : [];
    // just finished: today's games that ended in the last five hours stay in view under the live ones
    const recent = today && show === 'live' && L.only === 'all' && L.sort === 'big' ? by.done.filter(inSport).filter(watchOk).filter(g => Date.now() - g.date < 5 * 3600e3).sort((a, b) => b.date - a.date).slice(0, 6) : [];
    const sName = (SPORTS.find(x => x[0] === L.sport) || [])[1] || '', wName = (WATCH.find(x => x[0] === L.watch) || [])[1] || '';
    const sp$ = L.sport !== 'all' ? `${sName.toLowerCase()} ` : '';
    const nextUp = by.next.filter(inSport).sort((a, b) => a.date - b.date)[0];
    const none = !games.length ? [today ? 'No games today' : `No games ${dayWords(L.day)}`, 'None of the scoreboards we read lists a game for this day.', L.day < DAYS ? `day:${L.day + 1}` : 'day:0', L.day < DAYS ? `See ${L.day + 1 === 1 ? 'tomorrow' : dayLabel(L.day + 1)}` : 'Back to today']
      : L.watch !== 'any' && L.only === 'all' ? [`No ${sp$}games match “${wName}”`, L.watch === 'unknown' ? 'Every game here lists at least one channel.' : 'The feed lists US channels only; a game with no listing shows under “Unknown availability”.', 'watch:any', `Clear “${wName}”`]
      : L.only !== 'all' ? [`No ${sp$}${ONLY_NONE[L.only] || 'games'} ${show === 'live' ? 'right now' : show === 'next' ? 'to come' : show === 'done' ? 'among the results' : 'for this day'}`, ONLY_WHY[L.only] || '', 'only:all', `Clear “${(ONLY.find(x => x[0] === L.only) || [])[1] || ''}”`]
      : show === 'live' ? [`No ${sp$}games live right now`, nextUp ? `Next up: ${nextUp.a.name} v ${nextUp.b.name}, ${hm(nextUp.date)}.` : 'Nothing else is scheduled today in this sport.', nextUp ? 'show:next' : 'show:done', nextUp ? `See upcoming (${n('next')})` : 'See finished games']
      : show === 'next' ? [today ? `No more ${sp$}games to start today` : `No ${sp$}games scheduled`, today ? 'Every game on today’s board has started or finished.' : 'Try another day or sport.', today ? 'show:all' : 'day:0', today ? 'See all of today' : 'Back to today']
      : show === 'done' ? [today ? `No ${sp$}games have finished yet` : `No ${sp$}results for this day`, today ? 'Results from today’s games collect here.' : 'Try another day or sport.', today ? 'show:live' : 'day:0', today ? 'See what is live' : 'Back to today']
      : [`No ${sp$}games for this day`, 'Try another sport.', 'sport:all', 'Show every sport'];
    const scope = [L.only !== 'all' ? ['only', (ONLY.find(x => x[0] === L.only) || [])[1]] : null, L.watch !== 'any' ? ['watch', wName] : null, L.sort !== 'big' ? ['sort', (SORT_NAMES.find(x => x[0] === L.sort) || [])[1] || 'Just scored first'] : null].filter(Boolean);
    const filtN = scope.length;
    // a scoreboard that failed while others answered: one line where its games would be (states.js has the details)
    const late = ready && F.bad.length && !F.down ? F.bad.filter(r => L.sport === 'all' || r.sport === L.sport) : [];
    const lateLine = late.length && window.flFeeds?.inline ? window.flFeeds.inline(`${andList([...new Set(late.map(r => r.name.replace(/ (scores|data)$/i, '')))].slice(0, 3))} scores are delayed.${Math.max(...late.map(r => r.good || 0)) ? ` Showing the last good update from ${hm(new Date(Math.max(...late.map(r => r.good || 0))))}.` : ''}`, 'data-liveretry') : '';
    let bodyH;
    if (!ready) {
      const waiting = window.flSkel?.within ? window.flSkel.within('live:board', redraw) : true;
      bodyH = waiting ? `<div class="lw-skel" aria-hidden="true">${'<div class="lw-skg"><i class="skl"></i>' + '<i class="skl"></i>'.repeat(3) + '</div>'}${'<div class="lw-skg"><i class="skl"></i>' + '<i class="skl"></i>'.repeat(2) + '</div>'}</div>`
        : (window.flFeeds?.inline || (t => `<p role="status">${esc(t)}</p>`))(F.bad.length ? 'Scores didn’t load. Our source isn’t answering right now.' : 'Scores are taking longer than usual to load.', 'data-liveretry');
    } else if (F.down && !games.length) {
      bodyH = (window.flFeeds?.inline || (t => `<p role="status">${esc(t)}</p>`))('Scores didn’t load. Our source isn’t answering right now, so we can’t say which games are on.', 'data-liveretry');
    } else if (!list.length && !ufcRows.length) {
      bodyH = `<div class="lw-empty">${ic('live', 22)}<div><b>${esc(none[0])}</b><p>${esc(none[1])}</p></div><button type="button" class="bt ghost sm" data-livego2="${esc(none[2])}">${esc(none[3])}</button></div>`;
    } else bodyH = '';
    const groups = ready && (list.length || ufcRows.length) ? [
      ...(ufcRows.length ? [`<section class="lw-g" aria-labelledby="lvh-ufc" data-lvsec="ufc"><h2 class="lw-gh" id="lvh-ufc"><span class="lw-ghb"><span class="lw-mark" aria-hidden="true">${ic('ufc', 16)}</span><span class="lw-gn">UFC</span><span class="lw-gc">${plural(ufcRows.length, 'event', 'events')}</span></span></h2><div class="lw-rows">${ufcRows.map(e => `<button type="button" class="lw-row k-in lw-ufc" data-livego="ufc" aria-label="${esc(`${e.name}, live${e.live ? `: ${e.live.a.name} v ${e.live.b.name}, ${e.live.detail}` : ''}. Open fight night`)}"><span class="lw-st"><span class="lw-stt num"><i class="lw-dot" aria-hidden="true"></i>Live</span></span><span class="lw-ts"><span class="lw-t"><span class="lw-nm"><span class="n-s">${esc(e.name)}</span></span></span><span class="lw-t lw-sub"><span class="lw-nm"><span class="n-s">${esc(e.live ? `${e.live.a.name} v ${e.live.b.name} · ${e.live.detail}` : 'Fight night under way')}</span></span></span></span></button>`).join('')}</div></section>`] : []),
      ...arrange(list, show),
      ...(recent.length ? [group('recent', 'Just finished', recent, { fold: false, flat: true, icon: 'check', cls: 'lw-recent' })] : [])] : [];
    lastCount = list.length + ufcRows.length;
    const html = `<header class="lw-head"><div class="lw-top"><h1 class="pg-title lw-h1">Live</h1>${freshLine(F, !!lateLine || (F.down && !games.length))}</div>
      <div class="lw-bar">
        <div class="seg lw-show" role="radiogroup" aria-label="Show">${SHOWS().map(([k, l]) => { const on = show === k, c = n(k); return `<button type="button" role="radio" aria-checked="${on}" class="${on ? 'on' : ''}" tabindex="${on ? 0 : -1}" data-liveshow="${k}">${l}${ready && c ? `<b class="lw-n num${k === 'live' ? ' is-live' : ''}" aria-label="${c} ${k === 'live' ? 'live' : 'games'}">${c}</b>` : ''}</button>` }).join('')}</div>
        <div class="lw-day" role="group" aria-label="Day"><button type="button" class="lw-ib" data-liveday="${L.day - 1}" ${L.day <= -DAYS ? 'disabled' : ''} aria-label="Previous day${L.day > -DAYS ? `: ${esc(dayLabel(L.day - 1))}` : ''}">${ic('left', 18)}</button><span class="lw-dayl" aria-live="polite">${esc(dayLabel(L.day))}</span><button type="button" class="lw-ib" data-liveday="${L.day + 1}" ${L.day >= DAYS ? 'disabled' : ''} aria-label="Next day${L.day < DAYS ? `: ${esc(dayLabel(L.day + 1))}` : ''}">${ic('right', 18)}</button></div>
        <label class="lw-sport lw-daysel"><span class="sr-only">Day</span><select id="lvDay" aria-label="Day">${Array.from({ length: DAYS * 2 + 1 }, (_, i) => i - DAYS).map(o => `<option value="${o}"${L.day === o ? ' selected' : ''}>${esc(dayLabel(o))}</option>`).join('')}</select></label>
        <label class="lw-sport"><span class="sr-only">Sport</span>${ic(L.sport === 'all' ? 'live' : L.sport, 16)}<select id="lvSport" aria-label="Sport">${SPORTS.map(([k, l]) => `<option value="${k}"${L.sport === k ? ' selected' : ''}>${esc(l)}${today && k !== 'all' && liveIn(k) ? ` · ${liveIn(k)} live` : ''}</option>`).join('')}</select></label>
        <button type="button" class="lw-fbtn${filtN ? ' on' : ''}" id="lvFiltBtn" aria-haspopup="dialog" aria-expanded="${!!sheetOpen()}" aria-controls="lvFilt">${ic('filter', 16)}<span class="lw-fbl">Filters</span>${filtN ? `<b class="num" aria-label="${filtN} on">${filtN}</b>` : ''}</button>
      </div>
      ${scope.length ? `<div class="lw-scope" role="group" aria-label="Filters in use">${scope.map(([k, l]) => `<button type="button" class="lw-chip" data-liveclear="${k}" aria-label="Remove filter: ${esc(l)}">${esc(l)}${ic('x', 14)}</button>`).join('')}<button type="button" class="lk" data-livereset>Clear all</button></div>` : ''}</header>
      ${lateLine}${bodyH}${groups.length ? `<div class="lw-list${groups.length > 1 ? ' two' : ''}${F.stale ? ' is-stale' : ''}${L.view === 'cards' ? ' is-cards' : ''}">${groups.join('')}</div>` : ''}`;
    // the refresh patches the page in place (morph.js), so a row, a switch or the menu the reader is on is not rebuilt
    if (window.flMorph) window.flMorph(main, html); else main.innerHTML = html;
    paintSheet(el, show);
  }

  /* ---------- the Filters panel: a popover on a wide screen, a bottom sheet on a phone ---------- */
  const phone = () => matchMedia('(max-width: 640px)').matches;
  const dlg = () => document.getElementById('lvFilt');
  const sheetOpen = () => dlg()?.open;
  const sheetShell = () => `<dialog class="fl-dialog lw-filt" id="lvFilt" aria-labelledby="lvFiltH"><div class="fl-dialog__head"><h2 id="lvFiltH">Filters</h2><button type="button" class="fl-dialog__x" data-livefilt="close" aria-label="Close filters">${ic('x', 18)}</button></div><div class="fl-dialog__body" id="lvFiltBody"></div><div class="fl-dialog__foot" id="lvFiltFoot"></div></dialog>`;
  function paintSheet(el, show) {
    const body = el.querySelector('#lvFiltBody'), foot = el.querySelector('#lvFiltFoot'); if (!body) return;
    const sorts = [...SORT_NAMES.slice(0, 1), ...(show === 'live' ? [['just', 'Just scored first']] : []), ...SORT_NAMES.slice(1)].filter(([k]) => !(show === 'done' && k === 'soon'));
    const html = `<fieldset class="lw-fs"><legend>Show only</legend><div class="lw-opts">${ONLY.map(([k, l]) => `<div class="lw-opt${L.only === k ? ' on' : ''}"><button type="button" aria-pressed="${L.only === k}" data-liveonly="${k}" aria-describedby="lvWhy-${k}">${esc(l)}</button><small id="lvWhy-${k}">${esc(ONLY_WHY[k])}</small></div>`).join('')}</div></fieldset>
      <div class="lw-f2">${window.flTV ? `<label class="lw-sel"><span>Where to watch</span><select class="fl-select" id="lvWatch">${WATCH.map(([k, l]) => `<option value="${k}"${L.watch === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>` : ''}
        <label class="lw-sel"><span>Order</span><select class="fl-select" id="lvSort">${sorts.map(([k, l]) => `<option value="${k}"${L.sort === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
      <fieldset class="lw-fs"><legend>Display</legend><div class="lw-disp"><div class="seg" role="radiogroup" aria-label="Layout">${[['compact', 'Rows'], ['cards', 'Cards']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${L.view === k}" class="${L.view === k ? 'on' : ''}" tabindex="${L.view === k ? 0 : -1}" data-liveview="${k}">${l}</button>`).join('')}</div>
        <label class="lw-sw"><input class="sw" type="checkbox" role="switch" id="lvSpoil" ${window.flMC?.spoilAll() ? 'checked' : ''}><span>Spoiler-free<small>Hide scores until I reveal them</small></span></label></div></fieldset>`;
    if (window.flMorph) window.flMorph(body, html); else body.innerHTML = html;
    const f = `<button type="button" class="bt ghost" data-livereset>Reset</button><button type="button" class="bt" data-livefilt="close">${lastCount ? `Show ${plural(lastCount, 'game', 'games')}` : 'Done'}</button>`;
    if (window.flMorph) window.flMorph(foot, f); else foot.innerHTML = f;
  }
  function openSheet(on) {
    const d = dlg(), btn = document.getElementById('lvFiltBtn'); if (!d) return;
    if (on && !d.open) {
      const asSheet = phone(); d.classList.toggle('is-pop', !asSheet);
      if (asSheet) { d.removeAttribute('style'); d.showModal(); document.documentElement.classList.add('lw-lock') }
      else { place(d); d.show() }
      btn?.setAttribute('aria-expanded', 'true');
      (d.querySelector('[data-liveonly][aria-pressed="true"]') || d.querySelector('button'))?.focus();
    } else if (!on && d.open) {
      d.close(); document.documentElement.classList.remove('lw-lock'); btn?.setAttribute('aria-expanded', 'false');
      if (d.contains(document.activeElement) || document.activeElement === document.body) btn?.focus();
    }
  }
  // the popover sits under its button, right edges aligned, and never runs past the bottom of the window
  function place(d) { const r = document.getElementById('lvFiltBtn')?.getBoundingClientRect(); if (!r) return; const top = Math.round(r.bottom + 8);
    d.style.top = top + 'px'; d.style.right = Math.max(12, Math.round(innerWidth - r.right)) + 'px'; d.style.maxHeight = Math.max(280, innerHeight - top - 16) + 'px' }
  function bindSheet(el) {
    const d = el.querySelector('#lvFilt');
    d.addEventListener('close', () => { document.documentElement.classList.remove('lw-lock'); document.getElementById('lvFiltBtn')?.setAttribute('aria-expanded', 'false') });
    d.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); openSheet(false) } });
    // a tap on the dimmed page behind the sheet closes it (the dialog element itself is the backdrop's target)
    d.addEventListener('click', ev => { if (ev.target === d && d.matches(':modal')) { const r = d.getBoundingClientRect(); if (ev.clientY < r.top || ev.clientX < r.left || ev.clientX > r.right) openSheet(false) } });
  }
  document.addEventListener('pointerdown', ev => { const d = dlg(); if (d?.open && d.classList.contains('is-pop') && !d.contains(ev.target) && !ev.target.closest?.('#lvFiltBtn')) openSheet(false) }, true);
  addEventListener('scroll', () => { const d = dlg(); if (d?.open && d.classList.contains('is-pop')) place(d) }, { passive: true });
  addEventListener('resize', () => { const d = dlg(); if (d?.open && d.classList.contains('is-pop')) { if (phone()) openSheet(false); else place(d) } });

  const page = () => document.getElementById('pg-live');
  const FOCUS_KEYS = ['data-live', 'data-liveshow', 'data-liveview', 'data-liveonly', 'data-liveday', 'data-livefold', 'data-livemore', 'data-liveclear'];
  const redraw = () => { const el = page(); if (!el || el.hidden) return; const a = document.activeElement, key = el.contains(a) ? (a.id ? '#' + a.id : FOCUS_KEYS.map(k => a.hasAttribute(k) ? `[${k}="${CSS.escape(a.getAttribute(k))}"]` : '').find(Boolean)) : null;
    render(el); if (key && !el.contains(document.activeElement)) el.querySelector(key)?.focus({ preventScroll: true }) };
  document.addEventListener('fl:hub', () => { track(); redraw() }); document.addEventListener('fl:hubday', redraw); document.addEventListener('fl:spoil', redraw); document.addEventListener('fl:fc', () => { if (L.only === 'pred' || page()?.querySelector('.lw-x')) redraw() });
  document.addEventListener('fl:feeds', () => { const el = page(); if (el && !el.hidden) redraw() });
  document.addEventListener('change', ev => {
    const id = ev.target.id; if (!['lvSpoil', 'lvSort', 'lvWatch', 'lvSport', 'lvDay'].includes(id)) return;
    if (id === 'lvDay') { L.more.clear(); setDay(+ev.target.value); return document.getElementById(id)?.focus() }
    if (id === 'lvSpoil') return window.flMC?.setSpoilAll(ev.target.checked);
    if (id === 'lvSort') L.sort = ev.target.value; else if (id === 'lvWatch') { L.watch = ev.target.value; L.more.clear() } else { L.sport = ev.target.value; L.more.clear() }
    keep(); redraw(); document.getElementById(id)?.focus();
  });
  document.addEventListener('click', ev => {
    const el = page(); if (!el || el.hidden || !el.contains(ev.target)) return;
    const fb = ev.target.closest('#lvFiltBtn'); if (fb) return openSheet(!sheetOpen());
    if (ev.target.closest('[data-livefilt="close"]')) return openSheet(false);
    if (ev.target.closest('[data-liveretry]')) { window.flFeeds?.wake?.(); window.flSkel?.restart?.('live:board'); hub()?.load(true); return redraw() }
    const mo = ev.target.closest('[data-livemore]'); if (mo) { const id = mo.dataset.livemore, n = mo.closest('.lw-g')?.querySelectorAll('[data-live]').length || 0; L.more.add(id); redraw();
      // focus the first game that was hidden, so the keyboard carries on where the list was cut
      const now = page()?.querySelector(`[data-lvsec="${CSS.escape(id)}"]`); return (now?.querySelectorAll('[data-live]')[n] || now?.querySelector('[data-liveless]'))?.focus() }
    const le = ev.target.closest('[data-liveless]'); if (le) { L.more.delete(le.dataset.liveless); redraw(); return page()?.querySelector(`[data-lvsec="${CSS.escape(le.dataset.liveless)}"] .lw-ghb`)?.focus?.() }
    const fo = ev.target.closest('[data-livefold]'); if (fo) { const id = fo.dataset.livefold; L.fold.has(id) ? L.fold.delete(id) : L.fold.add(id); keep(); redraw(); return page()?.querySelector(`[data-livefold="${CSS.escape(id)}"]`)?.focus() }
    const o = ev.target.closest('[data-liveonly]'); if (o) { L.only = L.only === o.dataset.liveonly && o.dataset.liveonly !== 'all' ? 'all' : o.dataset.liveonly; L.more.clear(); keep(); redraw(); return el.querySelector(`[data-liveonly="${o.dataset.liveonly}"]`)?.focus() }
    const cl = ev.target.closest('[data-liveclear]'); if (cl) { const k = cl.dataset.liveclear; if (k === 'only') L.only = 'all'; else if (k === 'watch') L.watch = 'any'; else L.sort = 'big'; keep(); redraw(); return (el.querySelector('[data-liveclear]') || el.querySelector('#lvFiltBtn'))?.focus() }
    if (ev.target.closest('[data-livereset]')) { const inSheet = !!ev.target.closest('#lvFilt'); L.only = 'all'; L.watch = 'any'; L.sort = 'big'; L.more.clear(); keep(); redraw(); return (inSheet ? el.querySelector('[data-liveonly="all"]') : el.querySelector('#lvFiltBtn'))?.focus() }
    const dy = ev.target.closest('[data-liveday]'); if (dy) { if (dy.disabled) return; const back = +dy.dataset.liveday < L.day; L.more.clear(); setDay(+dy.dataset.liveday); const bs = [...el.querySelectorAll('.lw-day .lw-ib')], b = bs[back ? 0 : 1]; return (b && !b.disabled ? b : bs.find(x => !x.disabled))?.focus() }
    const g2 = ev.target.closest('[data-livego2]'); if (g2) { const [k, v] = g2.dataset.livego2.split(':'); if (k === 'only') L.only = v; else if (k === 'watch') L.watch = v; else if (k === 'sport') L.sport = v; else if (k === 'show') { if (L.day === 0) L.show = v; else L.dshow = v } else if (k === 'day') return setDay(+v); keep(); redraw(); return el.querySelector('[data-liveshow][aria-checked="true"]')?.focus() }
    const w = ev.target.closest('[data-liveshow]'); if (w) { if (L.day === 0) L.show = w.dataset.liveshow; else L.dshow = w.dataset.liveshow; L.more.clear(); keep(); redraw(); return el.querySelector(`[data-liveshow="${w.dataset.liveshow}"]`)?.focus() }
    const v = ev.target.closest('[data-liveview]'); if (v) { L.view = v.dataset.liveview; try { localStorage.setItem('fl.liveView', L.view) } catch { /* storage blocked (private browsing): carry on without it */ } redraw(); return el.querySelector(`[data-liveview="${L.view}"]`)?.focus() }
    const u = ev.target.closest('[data-livego]'); if (u) { openSheet(false); window.flPages.hide(); return document.querySelector('.tbs[data-sport="ufc"]')?.click() }
    const g = ev.target.closest('[data-live]'); if (!g) return;
    openSheet(false);
    const [sport, lg, id] = g.dataset.live.split('|'); window.flPages.hide(); hub()?.open({ sport, lg, id });
  });
  function setDay(o) { L.day = Math.max(-DAYS, Math.min(DAYS, o)); L.dshow = ''; hub()?.setDay?.(dayDate(L.day)); redraw() }
  // the "updated" time ticks, and the line turns to "Delayed" by itself when the reads stop arriving
  let wasStale = false;
  flSchedule.every('live:ago', 5000, () => { const el = page(); if (!el || el.hidden) return;
    el.querySelectorAll('[data-lvago]').forEach(t => { const x = agoS(+t.dataset.lvago); if (t.textContent !== x) t.textContent = x });
    const s = fresh().stale; if (s !== wasStale) { wasStale = s; redraw() } });
  window.flPages?.add('live', { title: 'Live', render, fresh: true,
    /* Home's glance numbers open the list they count: "show:live,watch:national". Any other filter is cleared, so the
       list matches the number that was pressed. */
    onShow(el, arg) { const kv = Object.fromEntries(String(arg || '').split(',').map(x => x.split(':')).filter(x => x.length === 2));
      if (kv.show || kv.watch || kv.only) { L.day = 0; L.sport = 'all'; L.only = ONLY.some(x => x[0] === kv.only) ? kv.only : 'all'; L.more.clear(); if (['live', 'next', 'done', 'all'].includes(kv.show)) L.show = kv.show; L.watch = WATCH.some(x => x[0] === kv.watch) ? kv.watch : 'any'; keep(); redraw() }
      if (L.day) setDay(L.day); else hub()?.today(); L.timer?.stop();
      // every 30 s while a game is in play, else once a minute; rests while the tab is hidden
      L.timer = flSchedule.every('live:poll', pollMs, () => { if (!L.day && !(window.flSaver?.() && Date.now() - (hub()?.at() || 0) < 12e4)) return hub()?.load(true) }) },
    onHide() { L.timer?.stop(); L.timer = null; openSheet(false); if (L.day) hub()?.today() } });
  window.flLive = { statusOf };   // the status wording, for tests and the match centre
})();
