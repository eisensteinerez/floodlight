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
    ['watchlist', 'star', 'Watchlist', 'The players and lines you follow, and what changed', () => { const n = (window.flBoards?.list?.() || []).reduce((a, b) => a + (b.items || []).length, 0); return { n, label: n === 1 ? 'saved item' : 'saved items' } }, '#/boards'],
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

  /* the pills and tiles. markets: the open verified markets, or null while they load */
  function draw(box, markets, o = {}) {
    if (!box) return;
    if (!markets) { const c = cached(); if (c) { markets = c.markets; o = { ...o, asOf: c.at } } }
    const all = markets ? rowsOf(markets) : null, P = all ? sportOf(all) : { sport: 'all', note: '' }, sp = P.sport, rows = all ? (sp === 'all' ? all : all.filter(r => r.sport === sp)) : null;
    const pills = all && all.length ? sportsHtml({ value: sp, all: true, counts: countRows(all), label: 'Sport' }) + (P.note ? `<p class="lab-ph-n lh-note" role="status">${esc(P.note)}</p>` : '') : '';
    const ctx = { markets: markets || [], rows: rows || [], sport: sp };
    const tiles = TILES.map(([k, icon, name, line, count, fall]) => {
      const s = sub(k), href = s ? `#/lab/${k}` : fall, t = s?.tile || {};
      let c = null; if (rows) { let own = null; try { own = count(ctx) } catch (e) { own = null }
        try { c = (s?.count ? s.count(ctx) : null) ?? own } catch (e) { c = own }
        if (c && c.n === 0 && own?.n > 0) c = own }   // a page's own count first; ours while it has none, or when it reads 0 while tonight's board has lines (its data still loading)
      const num = !rows ? `<span class="lh-n">${window.flKit?.skel ? flKit.skel('line', 1, '7em') : ''}<span class="sr-only">Counting</span></span>`
        : c && c.n != null ? `<span class="lh-n"><b>${c.n}</b> ${esc(c.label || '')}</span>` : `<span class="lh-n lh-n0">Open</span>`;
      return `<a class="lh-tile" href="${href}${k === 'explorer' && sp !== 'all' ? '?sport=' + sp : ''}" data-lhtile="${k}"><span class="lh-ti" aria-hidden="true">${ic(icon, 20)}</span>
        <span class="lh-tt"><b>${esc(t.name || name)}</b><span>${esc(t.line || line)}</span></span>${num}</a>`;
    }).join('');
    // the hub (Tonight in the Lab) has its own place under the page head (#labGlance); with none, it sits above the tiles
    const gl = document.getElementById('labGlance'), gh = glance(all, sp, 'h2', { at: o.asOf || o.at || null, cached: !!o.asOf });
    if (gl && box.isConnected) { const first = !gl.querySelector('.lh-xr'); gl.innerHTML = gh; if (first) countUp(gl) }
    box.innerHTML = `${pills}${gl && box.isConnected ? '' : gh}<nav class="lh-tiles" aria-label="Lab tools">${tiles}</nav>`;
    // a count skeleton shows for 8 seconds at most: a slow board leaves the tiles saying "Open", and the next draw fills them
    clearTimeout(box._lhSlow); if (!rows) box._lhSlow = setTimeout(() => { if (!box.isConnected) return;
      box.querySelectorAll('.lh-n').forEach(n => { if (n.querySelector('.sr-only')) { n.className = 'lh-n lh-n0'; n.textContent = 'Open' } });
      const g = document.getElementById('labGlance'); if (g?.querySelector('.is-wait')) g.innerHTML = '' }, 8000);   // the hub's skeleton goes too: 8 seconds at most
  }

  /* the hub's big figures count up once when they first arrive (about 200 ms, eased): the real number from the first
     frame for screen readers (the text is set, only the painted digits run), none of it with reduced motion */
  function countUp(el) {
    if (window.flKit?.reduced?.() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const b of el.querySelectorAll('[data-lhn]')) {
      const m = /^([+−-]?)(\d+)(.*)$/.exec(b.dataset.lhn); if (!m || +m[2] < 2) continue;
      const to = +m[2], t0 = performance.now(), dur = 220; b.classList.add('is-run');
      const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); b.textContent = `${m[1]}${Math.round(to * e)}${m[3]}`; if (k < 1) requestAnimationFrame(step); else { b.textContent = b.dataset.lhn; b.classList.remove('is-run') } };
      requestAnimationFrame(step);
    }
  }
  /* The Lab's front door (Erez's Lab Core queue 9, item 1): one hub across every sport with lines, three Stadium Gold
     cards side by side. Top edges tonight (the one Edge, flMarket.edge: Floodlight's chance minus the market's, in
     points), Biggest streaks, and quick links to the Prop Board, Trends and the Lab's tools. Every row and link carries a
     mini chart from the shared component (flKit.compact: the last 10 against tonight's line; flKit.bar for lines by
     sport) and names its sample. A card with nothing behind it says so in words; nothing is shown as a made-up zero.
     With no lines open it reads the last slate this browser kept, dated and marked closed (live review, msg-18). */
  const EDGE = window.flMarket?.EDGE_LABEL || 'Edge';
  const edgeOf = r => { const e = window.flMarket?.edge ? flMarket.edge(r.p) : r.lean?.edge; return typeof e === 'number' && isFinite(e) ? e : null };
  const mini = (r, w = 120) => { const gs = r.p?.games || []; if (gs.length < 5 || !window.flKit?.compact) return '';
    return `<span class="lh-xc">${flKit.compact({ games: gs, line: r.line, side: r.side, stat: r.label, n: 10, w, h: 36, pill: false })}</span>` };
  const oneEach = list => { const seen = new Set(); return list.filter(r => { const k = `${r.sport}|${r.name}`; if (seen.has(k)) return false; seen.add(k); return true }) };
  function glance(rows, sp, h = 'h2', m = {}) {
    // loading: the hub's own shape (a title, then three cards of rows), never a generic bar; 8 s at most (draw's own timer)
    if (!rows) { const rowS = '<span class="lh-sk-r"><span class="skl lh-sk-a"></span><span class="skl lh-sk-c"></span><span class="skl lh-sk-v"></span></span>';
      return `<div class="lh-glance lh-x is-wait" aria-hidden="true"><span class="skl lh-sk-t"></span><div class="lh-xg">${[0, 1, 2].map(() => `<div class="lh-xcard"><span class="skl lh-sk-h"></span>${rowS.repeat(3)}</div>`).join('')}</div></div>` }
    let src = rows, past = null;
    if (!src.length) { const sl = store.get('fl.pbSlate', null); if (sl?.markets?.length) { src = B.rows(sl.markets); past = sl.at } }
    if (!src.length) return '';
    const q = o => { const s = B.encode({ ...B.DEFAULTS, ...o }); return '#/lab/explorer' + (s ? '?' + s : '') }, tab = (k, fall) => sub(k) ? `#/lab/${k}` : fall;
    const tag = r => SPORT[r.sport] || String(r.sport).toUpperCase(), l10 = r => r.w.l10 && r.w.l10.dec ? `${r.w.l10.hit} of last ${r.w.l10.dec}` : '';
    const games = new Set(src.map(r => r.game)).size, by = countRows(src), sports = ORDER.filter(k => by[k]).concat(Object.keys(by).filter(k => !ORDER.includes(k) && by[k]));
    const edges = oneEach(src.filter(r => edgeOf(r) > 0).sort((a, b) => edgeOf(b) - edgeOf(a) || (b.w.l10?.dec || 0) - (a.w.l10?.dec || 0))).slice(0, 5);
    const runs = oneEach(src.filter(r => r.streak >= 3).sort((a, b) => b.streak - a.streak || (b.w.l10?.rate ?? 0) - (a.w.l10?.rate ?? 0))).slice(0, 5);
    const hot = src.filter(r => r.w.l10 && r.w.l10.dec >= 8 && r.w.l10.rate >= .7), top = [...hot].sort((a, b) => b.w.l10.rate - a.w.l10.rate || b.w.l10.dec - a.w.l10.dec)[0];
    const mt = src.filter(r => r.rank && r.rank.of >= 3 && r.rank.fav === 1).sort((a, b) => (b.w.l10?.rate ?? 0) - (a.w.l10?.rate ?? 0) || (b.rank.games || 0) - (a.rank.games || 0))[0];
    const row = (r, i, k, big, unit, extra, lead = '') => `<li${lead ? ' class="is-lead"' : ''}><a class="lh-xr${lead ? ' is-lead' : ''}" href="${esc(q({ sport: r.sport, q: r.name }))}" data-lhgl="${k}" data-i="${i}"><span class="lh-xi" aria-hidden="true">${i + 1}</span>${lead ? `<span class="lh-xf" aria-hidden="true">${face(r.photo, r.name, 'av-md', r)}</span>` : ''}
        <span class="lh-xw"><b>${esc(r.name)}</b><small><span class="lh-xt">${esc(tag(r))}</span>${esc(propText(r))}</small><small class="lh-xn">${esc(extra)}</small></span>
        ${mini(r, lead ? 150 : 120)}<span class="lh-xv"><b class="lh-glb" data-lhn="${esc(big)}">${esc(big)}</b><small>${esc(unit)}</small></span>${lead}</a></li>`;
    const none = (t, b) => `<div class="lh-x0"><b>${esc(t)}</b><span>${esc(b)}</span></div>`;
    const card = (k, title, sub, href, go, body) => `<article class="lh-xcard is-${k}" aria-labelledby="lhX${k}"><div class="lh-xh"><h3 id="lhX${k}">${esc(title)}</h3>
        <a class="lh-xgo" href="${esc(href)}">${esc(go)}${ic('right', 14)}<span class="sr-only"> (${esc(title)})</span></a></div><p class="lh-xs">${esc(sub)}</p>${body}</article>`;
    const edgeCard = card('edge', 'Top edges tonight', `${EDGE}: our chance minus the market's, in points. The chart is the last 10 games against the line.`, q({}), 'Prop Board',
      edges.length ? `<ol class="lh-xl">${edges.map((r, i) => row(r, i, i ? 'gap' + i : 'gap', `+${edgeOf(r)}`, 'pts edge', [(i || !window.flKit?.versus) && r.lean?.chance != null && r.lean?.market != null ? `Ours ${B.pc(r.lean.chance)}, market ${B.pc(r.lean.market)}` : '', l10(r)].filter(Boolean).join(' · '),
        !i && r.lean?.chance != null && r.lean?.market != null && window.flKit?.versus ? `<div class="lh-xvs">${flKit.versus({ ours: r.lean.chance, market: r.lean.market })}</div>` : '')).join('')}</ol>`
        : none('No line has a market price to compare yet', 'An edge needs a two-sided price from a book. The Prop Board shows every line meanwhile.'));
    const runCard = card('run', 'Biggest streaks', 'Games in a row on the lean side of tonight\'s line.', tab('streaks', q({ streak: 3, sort: 'streak', dir: 'desc' })), 'Streaks',
      runs.length ? `<ol class="lh-xl">${runs.map((r, i) => row(r, i, i ? 'run' + i : 'run', String(r.streak), 'in a row', l10(r))).join('')}</ol>`
        : none('No run of 3 or more tonight', 'Streaks lists every run as soon as one starts.'));
    const most = Math.max(1, ...sports.map(k => by[k]));
    const sportBars = window.flKit?.bar ? `<div class="kit-bars lh-xb">${sports.slice(0, 4).map(k => flKit.bar({ label: SPORT[k] || k.toUpperCase(), value: by[k], max: most, text: String(by[k]), aria: `${SPORT[k] || k}: ${by[k]} ${by[k] === 1 ? 'line' : 'lines'}` })).join('')}</div>` : '';
    const quick = (k, title, href, big, what, chart, foot, more = '') => `<div class="lh-xq is-${k}"><a class="lh-xqa" href="${esc(href)}" data-lhgl="${k}"><span class="lh-xqt">${esc(title)}${ic('right', 14)}</span>
        <span class="lh-xqn"><b class="lh-glb" data-lhn="${esc(big)}">${esc(big)}</b> <span>${esc(what)}</span></span></a>${chart}${foot ? `<small class="lh-xqf">${esc(foot)}</small>` : ''}${more}</div>`;
    const tools = [['matchup', 'Matchups'], ['splits', 'Splits'], ['compare', 'Compare'], ['slip', 'Slip']].map(([k, l]) => `<a class="cx" href="${esc(k === 'matchup' ? tab('matchups', '#/lab/matchup') : k === 'splits' ? tab('splits', '#/lab') : k === 'compare' ? '#/lab/compare' : '#/lab/slip')}">${l}</a>`).join('');
    const links = `<nav class="lh-xcard is-links" aria-labelledby="lhXlinks"><div class="lh-xh"><h3 id="lhXlinks">Quick links</h3></div>
      ${quick('lines', 'Prop Board', q({}), String(src.length), `${past ? 'lines on the last slate' : src.length === 1 ? 'line open' : 'lines open'} · ${games} ${games === 1 ? 'game' : 'games'}`, sportBars, '')}
      ${quick('trends', 'Trends', tab('trends', '#/lab/trends'), String(hot.length), hot.length === 1 ? 'line at 70%+ of its last 10' : 'lines at 70%+ of their last 10', top ? mini(top, 150) : '', top ? `Top: ${top.name}, ${propText(top)}, ${l10(top)}` : '')}
      ${quick('match', 'Tools', mt ? tab('matchups', '#/lab/matchup') : '#/lab/compare', mt ? (mt.opp || '') : String(TILES.length), mt ? `allows the most ${String(mt.label).toLowerCase()}` : 'tools in the Lab', mt ? mini(mt, 150) : '',
        mt ? `${mt.name}, ${propText(mt)} · rank ${mt.rank.r} of ${mt.rank.of}${mt.rank.games ? `, n = ${mt.rank.games} games` : ''}` : '', `<div class="lh-xtools">${tools}</div>`)}</nav>`;
    const day = past ? new Date(past).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '';
    return `<section class="lh-glance lh-x" aria-labelledby="lhGlT"><div class="lh-glh"><${h} class="lh-glt" id="lhGlT">${past ? `The last slate in the Lab <span class="lb">${esc(day)}, closed</span>` : 'Tonight in the Lab'}</${h}>${past ? '' : upd(m.at, m.cached)}</div>
      <div class="lh-xg">${edgeCard}${runCard}${links}</div></section>`;
  }

  /* Tonight's hottest: the five best last-10 hit rates, one card per player. Lines with 8 or more games come first;
     when fewer than five have that many, lines with 5 to 7 games fill the rest. Each card says how many games are behind it. */
  function top5(rows, mix) {
    let out = B.hottest(rows, 5);
    // a sport mix: the best line of each sport first (best first), then the next best of any sport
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
  function hottest(box, markets, o = {}) {
    if (!box) return false;
    if (!markets) { const c = cached(); if (!c) return false; markets = c.markets; o = { ...o, asOf: c.at } }
    let all = rowsOf(markets || []), past = null;
    // nothing open: the last slate this browser saw (the Prop Board keeps it), clearly dated, never a hollow page
    if (!all.length) { const sl = store.get('fl.pbSlate', null); if (sl?.markets?.length) { all = B.rows(sl.markets); past = sl.at } }
    // a sport someone chose (and that has lines) narrows it; otherwise it mixes every sport with lines tonight
    const P = sportOf(all), sp = P.asked && P.asked !== 'all' && !P.switched ? P.sport : 'all', rows = sp === 'all' ? all : all.filter(r => r.sport === sp), hot = top5(rows, sp === 'all');
    const day = t => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const head = past ? `<div class="sec-h"><h2>Hottest on the last slate</h2><span class="lb">No lines are open now. These are from ${esc(day(past))} and have closed.</span></div>`
      : `<div class="sec-h"><h2>Tonight’s hottest</h2><span class="lb">${sp === 'all' ? 'The best last-10 hit rates across every sport with lines tonight' : `The best last-10 hit rates in ${esc(SPORT[sp] || sp.toUpperCase())}`}. Every card says how many games stand behind it.</span></div>`;
    if (!hot.length) { box.innerHTML = head + (window.flKit ? flKit.state({ kind: 'empty', title: o.denied ? 'The Lab is switched off for your account' : rows.length ? 'No line has 5 or more games behind it yet' : 'No lines are open right now',
      body: o.denied ? 'Ask your admin to switch it on.' : rows.length ? 'The Prop Board lists every open line with the games it has.' : 'Providers post most player lines on the morning of the game. The Prop Board says when they usually post and can tell you when they do.',
      action: o.denied ? null : { label: 'Open the Prop Board', attrs: 'data-lhgo="explorer"' } }) : ''); return true }
    box.innerHTML = head + `<ul class="lh-hot">${hot.map(r => { const w = r.w.l10, lean = r.lean;
      return `<li><button type="button" class="lh-card" data-labopen="${esc(JSON.stringify({ sport: r.sport, player: r.name, stat: r.k, line: r.line, side: r.side }))}" aria-label="${esc(`${r.name}, ${propText(r)}: ${w.hit} of last ${w.dec}. Open the player page`)}">
        <span class="lh-who">${face(r.photo, r.name, 'av-md', r)}<span class="lh-nm"><b>${esc(r.name)}</b><small>${esc(r.gameLabel)}${r.start ? ` · ${esc(when(r.start))}` : ''}</small></span></span>
        <span class="lh-prop">${esc(propText(r))}</span>
        <span class="lh-fig"><b class="lh-pct">${B.pc(w.rate)}</b><small>${w.hit} of last ${w.dec}</small></span>
        <span class="lh-spark">${window.flKit?.spark ? flKit.spark({ games: r.p.games || [], line: r.line, side: r.side, n: 10, w: 240, h: 56 }) : B.spark(r.last10, r.line, r.side, { w: 240, h: 56 })}</span>
        <span class="lh-lean">${lean.chance != null ? `<span>Our lean <b>${sideWord(r)} ${B.pc(lean.chance)}</b></span>` : `<span>Our lean <b>${sideWord(r)}</b></span>`}${lean.conf ? `<span class="lh-conf c-${lean.conf.toLowerCase()}">${esc(lean.conf)} confidence</span>` : ''}</span></button></li>` }).join('')}</ul>`;
    return true;
  }

  document.addEventListener('click', ev => {
    const pg = document.getElementById('pg-lab'); if (!pg || pg.hidden || !pg.contains(ev.target)) return;
    const g = ev.target.closest('[data-lhgo]'); if (g) { location.hash = '#/lab/' + g.dataset.lhgo }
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

  /* "How to use the Lab": three steps at the top of the Lab home (filter, find the edge, add to the slip), each a link to
     where it happens. Hidden for good with its close button: kept in this browser and, signed in, on the account
     (prefs labOff), so it stays hidden on every device. A link under the page brings it back. (live review, msg-21) */
  const HOW = [
    ['filter', '1', 'Filter', 'Pick a sport and a prop on the Prop Board. Filters adds side, team, L10 and more.', '#/lab/explorer', 'Open the Prop Board'],
    ['edge', '2', 'Beat the price', 'Sort by hit rate vs market: how often the player cleared the line, against the market’s price, with the games behind it.', '#/lab/explorer?sort=edge', 'Sort by hit rate vs market'],
    ['slip', '3', 'Add to slip', 'Tap + on a line and choose Add to slip. The Slip shows each leg’s hit rates side by side.', '#/lab/slip', 'Open your Slip'],
  ];
  const me = () => window.S?.me || null;
  const howOff = () => store.get('fl.labHow', '') === 'off' || !!me()?.prefs?.labOff?.includes?.('how');
  function setHow(off) {
    store.set('fl.labHow', off ? 'off' : 'on');
    const u = me(); if (u && typeof window.api === 'function') { const cur = (u.prefs?.labOff || []).filter(x => x !== 'how'), next = off ? [...cur, 'how'] : cur;
      u.prefs = { ...u.prefs, labOff: next }; window.api('/api/me/prefs', { labOff: next }).then(d => { if (d?.user) window.S.me = d.user }).catch(() => {}) }
  }
  function how(box, again) {
    if (!box) return; const off = howOff();
    box.hidden = off; if (again) again.hidden = !off;
    if (off) { box.innerHTML = ''; return }
    box.innerHTML = `<div class="lab-how-h"><h2 id="labHowH">How to use the Lab</h2><button type="button" class="ib lab-how-x" data-labhow="hide" aria-label="Hide How to use the Lab">${ic('x', 18)}</button></div>
      <ol class="lab-how-l">${HOW.map(([k, n, t, d, href, go]) => `<li class="lab-how-s"><span class="lab-how-n" aria-hidden="true">${n}</span><span class="lab-how-t"><b>${esc(t)}</b><span>${esc(d)}</span><a class="lab-how-a" href="${href}" data-labhow-go="${k}">${esc(go)}${ic('arrow', 14)}</a></span></li>`).join('')}</ol>`;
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
    const acts = o.actions || ['copy', 'glossary', 'help'], A = {
      copy: `<button type="button" class="bt ghost sm" data-labui="copy">${ic('share', 16)}<span class="lab-ph-tx">Copy link</span></button>`,
      glossary: `<a class="bt ghost sm" href="#/lab/glossary">${ic('book', 16)}<span class="lab-ph-tx">Glossary</span></a>`,
      help: `<button type="button" class="bt ghost sm lab-ph-q" data-labui="help" aria-label="How the Lab works">?</button>` };
    return `<header class="lab-ph"><div class="lab-ph-t"><div class="lab-ph-e">${esc(o.eyebrow || 'The Lab')}</div><h1 class="pg-title" id="${esc(o.id || 'labPhT')}" tabindex="-1">${esc(o.title || '')}</h1>${o.sub ? `<p class="lab-ph-s">${esc(o.sub)}</p>` : ''}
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
