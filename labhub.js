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
  const face = (src, name, cls) => window.flKit?.face ? window.flKit.face({ src, name, size: cls === 'av-sm' ? 36 : 48 }) : `<span class="avx ${cls || ''}">${src ? `<img src="${esc(src)}" alt="" width="48" height="48" loading="lazy" decoding="async" onerror="this.remove()">` : ''}<span aria-hidden="true">${initials(name)}</span></span>`;
  const when = t => { if (!t) return ''; const d = new Date(t), day = Math.floor((d - new Date().setHours(0, 0, 0, 0)) / 864e5);
    const hm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return day <= 0 ? hm : day === 1 ? `Tomorrow ${hm}` : d.toLocaleDateString([], { weekday: 'short' }) + ' ' + hm };
  const sideWord = r => r.yes ? (r.side === 'under' ? 'No' : 'Yes') : r.side === 'under' ? 'Under' : 'Over';
  const propText = r => r.yes ? `${r.label}: ${sideWord(r)}` : `${sideWord(r)} ${B.fmt(r.line)} ${String(r.label).toLowerCase()}`;

  /* the six ways into the Lab: [key, icon, name, what it is for, count(ctx), fallback address until the page exists] */
  const TILES = [
    ['explorer', 'bars', 'Prop Board', 'Every line tonight with its hit rates, sortable', c => ({ n: c.rows.length, label: c.rows.length === 1 ? 'prop tonight' : 'props tonight' }), '#/lab/explorer'],
    ['trends', 'trend', 'Trend Finder', 'Players who keep clearing the same line', c => { const n = c.rows.filter(r => r.w.l10 && r.w.l10.dec >= 8 && r.w.l10.rate >= .7).length; return { n, label: n === 1 ? 'line at 70%+ of last 10' : 'lines at 70%+ of last 10' } }, '#/lab/trends'],
    ['matchups', 'versus', 'Matchups', 'Which opponents give up the most on a stat', c => { const n = new Set(c.rows.map(r => r.game)).size; return { n, label: n === 1 ? 'game with lines' : 'games with lines' } }, '#/lab/matchup'],
    ['compare', 'compare', 'Compare', 'Players side by side on one stat', c => { const n = new Set(c.rows.map(r => `${r.sport}|${r.name}`)).size; return { n, label: n === 1 ? 'player with a line' : 'players with a line' } }, '#/lab/compare'],
    ['watchlist', 'star', 'Watchlist', 'The players and lines you follow, and what changed', () => { const n = (window.flBoards?.list?.() || []).reduce((a, b) => a + (b.items || []).length, 0); return { n, label: n === 1 ? 'saved item' : 'saved items' } }, '#/boards'],
    ['slip', 'ticket', 'Slip Builder', 'Props together, with how often they hit together', () => null, '#/parlays'],
  ];
  const sub = k => { try { return window.flLabSub?.get?.(k) || null } catch (e) { return null } };

  function sportsOf(rows) {
    const m = new Map(); for (const r of rows) m.set(r.sport, (m.get(r.sport) || 0) + 1);
    return [...m.entries()].sort((a, b) => (ORDER.indexOf(a[0]) + 1 || 99) - (ORDER.indexOf(b[0]) + 1 || 99));
  }
  let cache = { src: null, rows: [] };
  const rowsOf = markets => { if (cache.src !== markets) cache = { src: markets, rows: B.rows(markets || []) }; return cache.rows };
  const sportNow = rows => { const s = store.get('fl.labSport', 'all'); return s === 'all' || rows.some(r => r.sport === s) ? s : 'all' };

  /* the pills and tiles. markets: the open verified markets, or null while they load */
  function draw(box, markets) {
    if (!box) return;
    const all = markets ? rowsOf(markets) : null, sp = all ? sportNow(all) : 'all', rows = all ? (sp === 'all' ? all : all.filter(r => r.sport === sp)) : null;
    const pills = all && all.length ? `<div class="kit-chips is-scroll lh-sports" role="group" aria-label="Sport">${[['all', all.length], ...sportsOf(all)].map(([k, n]) =>
      `<button type="button" class="kit-chip" data-lhsport="${k}" aria-pressed="${k === sp}">${k === 'all' ? '' : `<span class="lh-sp-i" aria-hidden="true">${ic(ICON[k] || 'bars', 16)}</span>`}${k === 'all' ? 'All sports' : esc(SPORT[k] || k.toUpperCase())}<span class="kit-chip-n">${n}</span></button>`).join('')}</div>` : '';
    const ctx = { markets: markets || [], rows: rows || [], sport: sp };
    const tiles = TILES.map(([k, icon, name, line, count, fall]) => {
      const s = sub(k), href = s ? `#/lab/${k}` : fall, t = s?.tile || {};
      let c = null; if (rows) { try { c = s?.count ? s.count(ctx) : count(ctx) } catch (e) { c = null } }
      const num = !rows ? `<span class="lh-n">${window.flKit?.skel ? flKit.skel('line', 1, '7em') : ''}<span class="sr-only">Counting</span></span>`
        : c && c.n != null ? `<span class="lh-n"><b>${c.n}</b> ${esc(c.label || '')}</span>` : `<span class="lh-n lh-n0">Open</span>`;
      return `<a class="lh-tile" href="${href}${k === 'explorer' && sp !== 'all' ? '?sport=' + sp : ''}" data-lhtile="${k}"><span class="lh-ti" aria-hidden="true">${ic(t.icon || icon, 20)}</span>
        <span class="lh-tt"><b>${esc(t.name || name)}</b><span>${esc(t.line || line)}</span></span>${num}</a>`;
    }).join('');
    box.innerHTML = `${pills}<nav class="lh-tiles" aria-label="Lab tools">${tiles}</nav>`;
  }

  /* Tonight's hottest: the six best last-10 hit rates on 8+ games, one card per player */
  function hottest(box, markets, o = {}) {
    if (!box) return false;
    let all = rowsOf(markets || []), past = null;
    // nothing open: the last slate this browser saw (the Prop Board keeps it), clearly dated, never a hollow page
    if (!all.length) { const sl = store.get('fl.pbSlate', null); if (sl?.markets?.length) { all = B.rows(sl.markets); past = sl.at } }
    const sp = sportNow(all), rows = sp === 'all' ? all : all.filter(r => r.sport === sp), hot = B.hottest(rows, 6);
    const day = t => new Date(t).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const head = past ? `<div class="sec-h"><h2>Hottest on the last slate</h2><span class="lb">No lines are open now. These are from ${esc(day(past))} and have closed.</span></div>`
      : `<div class="sec-h"><h2>Tonight’s hottest</h2><span class="lb">Best hit rate over the last 10 games, 8 or more games played</span></div>`;
    if (!hot.length) { box.innerHTML = head + (window.flKit ? flKit.state({ kind: 'empty', title: o.denied ? 'The Lab is switched off for your account' : rows.length ? 'No line has 8 or more games behind it yet' : 'No lines are open right now',
      body: o.denied ? 'Ask your admin to switch it on.' : rows.length ? 'The Prop Board lists every open line with the games it has.' : 'Providers post most player lines on the morning of the game. The Prop Board says when they usually post and can tell you when they do.',
      action: o.denied ? null : { label: 'Open the Prop Board', attrs: 'data-lhgo="explorer"' } }) : ''); return true }
    box.innerHTML = head + `<ul class="lh-hot">${hot.map(r => { const w = r.w.l10, lean = r.lean;
      return `<li><button type="button" class="lh-card" data-labopen="${esc(JSON.stringify({ sport: r.sport, player: r.name, stat: r.k, line: r.line, side: r.side }))}" aria-label="${esc(`${r.name}, ${propText(r)}: ${w.hit} of last ${w.dec}. Open the player page`)}">
        <span class="lh-who">${face(r.photo, r.name, 'av-md')}<span class="lh-nm"><b>${esc(r.name)}</b><small>${esc(r.gameLabel)}${r.start ? ` · ${esc(when(r.start))}` : ''}</small></span></span>
        <span class="lh-prop">${esc(propText(r))}</span>
        <span class="lh-fig"><b class="lh-pct">${B.pc(w.rate)}</b><small>${w.hit} of last ${w.dec}</small></span>
        <span class="lh-spark">${(window.flKit?.spark ? flKit.spark({ games: r.p.games, line: r.line, side: r.side, n: 10, w: 132, h: 40 }) : '') || B.spark(r.last10, r.line, r.side, { w: 132, h: 40 })}</span>
        <span class="lh-lean">${lean.chance != null ? `<span>Our lean <b>${sideWord(r)} ${B.pc(lean.chance)}</b></span>` : `<span>Our lean <b>${sideWord(r)}</b></span>`}${lean.conf ? `<span class="lh-conf c-${lean.conf.toLowerCase()}">${esc(lean.conf)} confidence</span>` : ''}</span></button></li>` }).join('')}</ul>`;
    return true;
  }

  document.addEventListener('click', ev => {
    const pg = document.getElementById('pg-lab'); if (!pg || pg.hidden || !pg.contains(ev.target)) return;
    const s = ev.target.closest('[data-lhsport]'); if (s) { store.set('fl.labSport', s.dataset.lhsport); document.dispatchEvent(new CustomEvent('fl:labsport', { detail: { sport: s.dataset.lhsport } })); return }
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

  window.flLabHub = { draw, hottest, TILES, rowsOf, propText, when, face };
})();
