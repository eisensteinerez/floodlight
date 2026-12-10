/* Floodlight · #/styleguide (admins only): every piece of the kit (design system v2) in every state, on sample data
   that says it is sample data, in any of the six themes. The page is the kit's documentation: a component that isn't
   here doesn't exist yet. Tokens are in tokens.css (--k-*), styles in themes.css (.kit-*), renderers in kit.js. */
(() => {
  const esc = s => flCore.esc(s);
  const K = () => window.flKit;
  const admin = () => window.S?.me ? !!window.flAdmin?.owner?.() : window.FL_GATED === false;   // signed in: owners and admins; a local open build with nobody signed in: yes
  const THEMES = () => Object.entries(window.FL_THEMES_ALL || window.FL_THEMES || {}).map(([id, t]) => [id, t[3] || id, t[0]]);
  // sample games, newest first: a points log that sits around a 24.5 line, clearly labelled as sample data on the page
  const D = 864e5, now = Date.now();
  const opps = ['BOS', 'MIA', 'NYK', 'PHI', 'MIL', 'CHI', 'ATL', 'TOR', 'BKN', 'WAS', 'BOS', 'ORL', 'DET', 'CLE', 'IND'];
  const vals = [28, 22, 31, 19, 27, 24, 30, 21, 26, 29, 23, 25, 20, 27, 24];
  const GAMES = vals.map((v, i) => ({ v, oppAbbr: opps[i], opp: opps[i], home: i % 2 === 0, min: 34 - (i % 4), date: new Date(now - (i + 2) * 2 * D).toISOString() }));

  const sw = (name, v, note) => `<li class="sg-sw"><i style="background:var(${v})"></i><b>${esc(name)}</b><code>${esc(v)}</code>${note ? `<small>${esc(note)}</small>` : ''}</li>`;
  const sec = (id, title, sub, body) => `<section class="sg-sec" aria-labelledby="sg-${id}"><header class="sg-sh"><h2 id="sg-${id}">${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}</header>${body}</section>`;

  // who is signed in can arrive after the page drew (an open local build draws it at once): draw again when it does
  document.addEventListener('fl:me', () => { const el = document.getElementById('pg-styleguide'); if (el && !el.hidden && el.querySelector('#sgRoot') && !admin()) render(el) });
  function render(el) {
    if (!admin()) {   // who is signed in can arrive a moment after the page: look again for a few seconds before saying no
      el.innerHTML = `<div class="kit sg"><h1 class="sg-h1">Styleguide</h1><p class="kit-meta" role="status">This page is for admins.</p></div>`;
      const t0 = Date.now(), again = () => { if (el.hidden) return; if (admin()) return render(el); if (Date.now() - t0 < 6000) setTimeout(again, 300) };
      setTimeout(again, 300); return;
    }
    const k = K(); if (!k) { el.innerHTML = '<p class="kit-meta" role="status">The kit didn’t load. Reload the page.</p>'; return }
    const ws = k.windows(GAMES, { line: 24.5, side: 'over', opp: 'Boston', oppAbbr: 'BOS' });
    const cur = document.documentElement.dataset.theme;
    el.innerHTML = `<div class="kit sg" id="sgRoot">
      <header class="sg-top"><div><h1 class="sg-h1">Styleguide</h1><p class="kit-meta">Design system v3: the tokens and the shared components every screen is built from (docs/components.md). Sample data throughout.</p></div>
        <label class="sg-th">Theme <select id="sgTheme">${THEMES().map(([id, n]) => `<option value="${esc(id)}"${id === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label></header>
      <nav class="kit-chips is-scroll sg-nav" aria-label="Sections">${[['tokens', 'Tokens'], ['type', 'Type'], ['cards', 'Cards'], ['chips', 'Chips'], ['hit', 'Hit rates'], ['v3', 'Badges'], ['mvm', 'Model v market'], ['bars', 'Stat bars'], ['chart', 'Game log'], ['table', 'Table'], ['dt', 'Data table'], ['fbar', 'Filter bar'], ['skel', 'Skeletons'], ['states', 'States']].map(([a, b]) => `<a class="kit-chip" href="#sg-${a}" data-sgjump="sg-${a}">${b}</a>`).join('')}</nav>

      ${sec('tokens', 'Colour', 'Surfaces and ink come from the theme. Hit and miss are the only status colours; each always comes with a number or a word.', `
        <ul class="sg-sws">${sw('Background', '--k-bg')}${sw('Surface', '--k-surface', 'cards')}${sw('Raised', '--k-raised', 'menus, tooltips')}${sw('Sunken', '--k-sunken', 'tiles inside a card')}
        ${sw('Ink', '--k-ink', 'primary text')}${sw('Ink 2', '--k-ink-2', 'secondary')}${sw('Ink 3', '--k-ink-3', 'muted, labels')}${sw('Accent', '--k-accent', 'selection, the line, one action')}
        ${sw('Hit', '--k-hit', 'over the line, a win')}${sw('Miss', '--k-miss', 'under the line, a loss')}${sw('Hit ink', '--k-hit-ink', 'hit as text')}${sw('Miss ink', '--k-miss-ink', 'miss as text')}</ul>
        <div class="sg-row"><div><h3 class="sg-h3">Corners</h3><div class="sg-radii">${['xs', 'sm', 'md', 'lg', 'xl'].map(r => `<span style="border-radius:var(--k-r-${r})"><code>--k-r-${r}</code></span>`).join('')}</div></div>
        <div><h3 class="sg-h3">Depth</h3><div class="sg-elev">${['e1', 'e2', 'e3'].map(e => `<span style="box-shadow:var(--k-${e})"><code>--k-${e}</code></span>`).join('')}</div></div>
        <div><h3 class="sg-h3">Space</h3><div class="sg-space">${[1, 2, 3, 4, 5, 6, 7, 8].map(s => `<span><i style="width:var(--k-${s})"></i><code>--k-${s}</code></span>`).join('')}</div></div></div>`)}

      ${sec('type', 'Type', 'One family for the interface; figures in tabular numerals so columns line up. The display face is for the landing page and the hero score.', `
        <div class="sg-type">${[['fig', 'Figure 44', '56.4%'], ['3xl', 'Title 36', 'LeBron James'], ['2xl', 'Heading 28', 'Prop explorer'], ['xl', 'Subhead 22', 'Over 24.5 points'], ['lg', 'Lead 18', 'Tonight vs Boston, 7:30 PM'], ['base', 'Body 16', 'Hit rates describe past games, not the next one.'], ['md', 'Dense 14', 'Lakers v Celtics · NBA'], ['sm', 'Small 13', 'Verified 2 minutes ago'], ['xs', 'Label 12', 'Supported edge']].map(([s, n, t]) => `<div class="sg-tr"><code>${n}</code><span style="font-size:var(--k-fs-${s});font-weight:${['fig', '3xl', '2xl', 'xl'].includes(s) ? 'var(--k-w-fig)' : 'var(--k-w-reg)'};line-height:var(--k-lh-tight)">${esc(t)}</span></div>`).join('')}</div>`)}

      ${sec('cards', 'Cards', 'One card. Surface for content, raised for things over content, sunken for tiles inside a card. Corners nest: inner = outer − padding.', `
        <div class="sg-grid3"><article class="kit-card"><div class="kit-card-h"><h3>Surface</h3><p>default</p></div><p class="kit-meta">Content blocks, tables, the line card.</p></article>
        <article class="kit-card is-raised"><div class="kit-card-h"><h3>Raised</h3><p>.is-raised</p></div><p class="kit-meta">Menus, tooltips, sheets.</p></article>
        <article class="kit-card"><div class="kit-card-h"><h3>With tiles</h3><p>.is-sunken inside</p></div><div class="kit-card is-sunken" style="border-radius:var(--k-r-md);padding:var(--k-3)"><span class="kit-fig">25.6<small>pts</small></span><p class="kit-meta">Last 10 average</p></div></article></div>`)}

      ${sec('chips', 'Chips', 'Filters and choices. Pressed is the ink colour, so the accent stays free for the line. 36 px tall, 44 px to touch.', `
        <div class="kit-chips" role="group" aria-label="Sample filter"><button type="button" class="kit-chip" aria-pressed="true">All sports <span class="kit-chip-n">48</span></button><button type="button" class="kit-chip" aria-pressed="false">NBA <span class="kit-chip-n">31</span></button><button type="button" class="kit-chip" aria-pressed="false">NFL <span class="kit-chip-n">12</span></button><button type="button" class="kit-chip" aria-pressed="false" disabled>NHL <span class="kit-chip-n">0</span></button></div>
        <h3 class="sg-h3">Scrolling row (phones)</h3><div class="kit-chips is-scroll" role="group" aria-label="Sample stats">${['Points', 'Rebounds', 'Assists', '3-pointers', 'Pts + Reb + Ast', 'Steals', 'Blocks', 'Turnovers'].map((s, i) => `<button type="button" class="kit-chip" aria-pressed="${i === 0}">${s}</button>`).join('')}</div>
        <h3 class="sg-h3">Tags and grades</h3><div class="kit-chips"><span class="kit-tag">Hot</span><span class="kit-tag is-hit">Called it</span><span class="kit-tag is-miss">Missed</span><span class="kit-grade g-A">A</span><span class="kit-grade g-B">B</span><span class="kit-grade g-C">C</span><span class="kit-grade g-D">D</span></div>`)}

      ${sec('hit', 'Hit rates', 'The windows behind a line: last 5, 10 and 20, against tonight’s opponent, and the season. Tone follows the rate (70%+, 55%+, even, 45% or less, 30% or less); the number and the games are always shown.', `
        ${k.strip(ws)}
        <h3 class="sg-h3">As chips (the board)</h3><div class="kit-chips">${ws.map(w => k.hr(w)).join('')}${k.hr({ short: 'L10', label: 'Last 10', hit: 0, n: 0, push: 0, dec: 0, rate: null })}</div>
        <h3 class="sg-h3">Every tone</h3><div class="kit-chips">${[[9, 10], [6, 10], [5, 10], [4, 10], [2, 10]].map(([h, n]) => k.hr({ short: 'L10', label: 'Last 10', hit: h, n, push: 0, dec: n, rate: h / n })).join('')}</div>`)}

      ${sec('v3', 'Faces, sparklines and badges', 'A headshot or logo always has its monogram underneath, so a missing picture is never broken. The sparkline is the last 10 games against the line. A streak needs 3 games; the confidence pill is the chance and the evidence grade. Sample data.', `
        <div class="sg-flex">${k.face({ name: 'Sample Guard', size: 56 })}${k.face({ name: 'Sample Wing', size: 40, src: '/sg-missing-photo.png' })}${k.face({ name: 'Boston', kind: 'team', size: 40 })}${k.face({ name: 'Lakers', size: 24 })}</div>
        <h3 class="sg-h3">Sparkline</h3><div class="sg-flex">${k.spark({ games: GAMES, line: 24.5, side: 'over' })}${k.spark({ games: GAMES, line: 27.5, side: 'over' })}${k.spark({ games: GAMES, line: 24.5, side: 'under' })}</div>
        ${k.compact ? `<h3 class="sg-h3">Compact chart (rows and cards)</h3><div class="sg-flex">${k.compact({ games: GAMES, line: 24.5, side: 'over' })}${k.compact({ games: [0, 0, 1, 0, 0, 0, 2, 0, 0, 0].map(v => ({ v })), line: .5, side: 'under' })}${k.updated ? k.updated(Date.now() - 4 * 6e4, { cached: true }) : ''}</div>` : ''}
        <h3 class="sg-h3">Streaks</h3><div class="sg-flex">${k.streak({ games: [{ v: 30 }, { v: 28 }, { v: 26 }, { v: 25 }, { v: 20 }], line: 24.5, side: 'over' })}${k.streak({ games: [{ v: 20 }, { v: 21 }, { v: 19 }, { v: 30 }], line: 24.5, side: 'over' })}${k.streak({ games: [{ v: 30 }, { v: 20 }], line: 24.5 }) || '<span class="kit-meta">2 games: no badge</span>'}</div>
        <h3 class="sg-h3">Confidence</h3><div class="sg-flex">${['A', 'B', 'C', 'D'].map((g, i) => k.conf({ p: [.68, .61, .56, .52][i], grade: g })).join('')}${k.conf({ grade: 'B' })}</div>
        <h3 class="sg-h3">Tabs that scroll</h3><div class="sg-narrow">${k.tabs({ items: [['sum', 'Summary'], ['box', 'Box score'], ['odds', 'Odds'], ['pred', 'Prediction'], ['inj', 'Injuries'], ['stand', 'Standings'], ['h2h', 'Head to head']], on: 'box', label: 'Sample tabs', attr: 'data-sgtab' })}</div>`)}

      ${sec('mvm', 'Floodlight against the market', 'Two bars on one scale and the gap in points. Without a market price it says so instead of drawing a gap.', `
        <div class="sg-grid3"><div class="kit-card">${k.mvm({ ours: .62, market: .55 })}</div><div class="kit-card">${k.mvm({ ours: .48, market: .53 })}</div><div class="kit-card">${k.mvm({ ours: .58 })}</div></div>`)}

      ${sec('bars', 'Stat bars', 'A label, a track, the value. The thin accent mark is the line (or the market’s number), drawn the same way everywhere.', `
        <div class="kit-bars sg-narrow">${k.bar({ label: 'Our chance', value: .56, text: '56%', tone: 'is-hit', mark: .52, aria: 'Our chance 56%, market 52%' })}${k.bar({ label: 'Market', value: .52, text: '52%' })}
        ${k.bar({ label: 'Minutes, L5', value: 35.2, max: 48, text: '35.2', sub: 'L20 33.9' })}${k.bar({ label: 'Usage', value: .29, text: '29%', tone: 'is-miss', mark: .31, aria: 'Usage 29%, season 31%' })}</div>`)}

      ${sec('chart', 'Game log vs the line', 'The money chart: a bar per game, the line in the accent, over and under in hit and miss. Hover or use the arrow keys to read a game; move the line and the hit rates follow. Sample data.', `
        <div class="kit-card" id="sgLab"></div>`)}

      ${sec('calibration', 'Calibration', 'Did our 70% picks win about 70% of the time? A dot per range at the chance we gave and the share that won; the dashed diagonal is perfect, and the stem from a dot to it is that range’s gap. Hollow under 10 picks. The tiles sum it up: the overall gap, the average gap per range, and a verdict computed from the likely range. Sample data.', `
        <div class="kit-card">${K().calGap ? K().calGap({ n: 133, won: 84, said: .71 }, [{ label: '60–69%', n: 55, won: 34, said: .64, rate: 34 / 55 }, { label: '70–79%', n: 38, won: 23, said: .76, rate: 23 / 38 }, { label: '80–89%', n: 32, won: 22, said: .85, rate: 22 / 32 }, { label: '90%+', n: 8, won: 5, said: .93, rate: 5 / 8 }]) + K().reliability([{ label: '60–69%', n: 55, won: 34, said: .64, rate: 34 / 55 }, { label: '70–79%', n: 38, won: 23, said: .76, rate: 23 / 38 }, { label: '80–89%', n: 32, won: 22, said: .85, rate: 22 / 32 }, { label: '90%+', n: 8, won: 5, said: .93, rate: 5 / 8 }], { id: 'sg-rel' }) : ''}</div>`)}

      ${sec('table', 'Table', 'Dense rows, names left, numbers right in tabular figures, a sticky head with sort buttons.', `
        <div class="kit-tw"><table class="kit-table"><thead><tr><th scope="col">Player</th><th scope="col">Line</th><th scope="col" class="n" aria-sort="descending"><button type="button">L10</button></th><th scope="col" class="n"><button type="button">Season</button></th><th scope="col" class="n"><button type="button">Edge</button></th><th scope="col">Evidence</th></tr></thead>
        <tbody>${[['Sample guard', 'Lakers v Celtics', 'Over 24.5 points', [7, 10], [31, 52], '+10', 'A'], ['Sample wing', 'Wolves v Grizzlies', 'Over 26.5 points', [6, 10], [28, 50], '+6', 'B'], ['Sample center', 'Wolves v Grizzlies', 'Under 11.5 rebounds', [4, 10], [22, 49], '+2', 'C']].map(r => `<tr><td><div class="kit-who"><span><b>${r[0]}</b><small>${r[1]}</small></span></div></td><td>${r[2]}</td><td class="n">${k.hr({ short: 'L10', label: 'Last 10', hit: r[3][0], n: r[3][1], dec: r[3][1], push: 0, rate: r[3][0] / r[3][1] }, ' ')}</td><td class="n">${k.hr({ short: 'Season', label: 'This season', hit: r[4][0], n: r[4][1], dec: r[4][1], push: 0, rate: r[4][0] / r[4][1] }, ' ')}</td><td class="n"><b>${r[5]}</b></td><td><span class="kit-grade g-${r[6]}">${r[6]}</span></td></tr>`).join('')}</tbody></table></div>`)}

      ${sec('dt', 'Data table', 'flKit.table: sortable from the head, and past 150 rows only the rows on screen are drawn. Sample rows.', `<div id="sgDt"></div>`)}

      ${sec('fbar', 'Filter bar', 'Search, sort and actions in one row that stays under the top bar on wide screens. The bar and its list share a parent.', k.filterBar({ label: 'Sample filters', search: { id: 'sgQ', label: 'Find a player', placeholder: 'Find a player…' }, sort: { id: 'sgSort', options: [['edge', 'Best edge'], ['hit', 'Best L10'], ['soon', 'Starting soon']], value: 'edge' }, actions: '<button type="button" class="bt ghost">Filters</button>', say: '3 sample lines' }))}

      ${sec('skel', 'Skeletons', 'The same size as what will arrive, so nothing jumps. Shown for 8 seconds at most, then the slow state (states.js).', `
        <div class="sg-grid3"><div class="kit-card" aria-busy="true"><div class="sg-sk">${k.skel('line', 1, '40%')}${k.skel('fig')}${k.skel('line', 2, ['90%', '70%'])}</div></div>
        <div class="kit-card" aria-busy="true"><div class="kit-chips">${k.skel('chip', 4)}</div></div><div class="kit-card" aria-busy="true">${k.skel('bar')}</div></div>`)}

      ${sec('states', 'Empty, slow and failed', 'One component for each. A state takes the place of what it describes; it never sits above a list that loaded, and a view shows one at most. Outside feeds that fail are also counted once in the header’s “Some data delayed”.', `
        <div class="sg-grid3">${k.state({ kind: 'empty', title: 'No open lines for your filters', body: 'Clear the name to see all 47 open lines.', actions: [{ label: 'Clear the name' }, { label: 'Show all 47' }] })}
        ${k.state({ kind: 'slow', title: 'Still waiting for tonight’s lines', body: 'The providers usually answer in a few seconds. This has taken 12.', action: { label: 'Try again' } })}
        ${k.state({ kind: 'error', title: 'PrizePicks didn’t answer', body: 'Sleeper’s lines are shown. We’ll check again in 5 minutes.', action: { label: 'Try again' } })}</div>
        <h3 class="sg-h3">Inline, where one list would have been</h3>${k.state({ kind: 'error', inline: true, title: 'Scores for this league are delayed.', action: { label: 'Try again' } })}
        <h3 class="sg-h3">Rules</h3><ul class="sg-rules"><li>Skeletons show for 8 seconds at most, then the slow state with Try again.</li><li>Plain “Loading…” text only in a small status line, never a heading.</li><li>No banner above data that did load. If part of a list failed, say so in one line at the end of the list.</li><li>One notice per view. The header’s “Some data delayed” stands for every failed feed; a page adds one inline line where the missing data would be.</li><li>Empty says what would be here and the one thing to do next.</li></ul>`)}
    </div>`;
    if (k.table) { const rows = [['Sample guard', 'Points', 24.5, .7, .62, 'A'], ['Sample wing', 'Points', 26.5, .6, .58, 'B'], ['Sample center', 'Rebounds', 11.5, .4, .53, 'C'], ['Sample forward', 'Assists', 5.5, .5, .55, 'B']].map(([n, st, ln, l10, p, g]) => ({ n, st, ln, l10, p, g }));
      k.table(el.querySelector('#sgDt'), { caption: 'Sample lines', rows, rowKey: r => r.n, sort: { key: 'p', dir: 'desc' }, cols: [
        { key: 'n', label: 'Player', cell: r => `<span class="kit-who">${k.face({ name: r.n, size: 32 })}<b>${esc(r.n)}</b></span>`, sort: r => r.n },
        { key: 'st', label: 'Prop', cell: r => esc(r.st) }, { key: 'ln', label: 'Line', num: true, sort: r => r.ln, cell: r => k.fmt(r.ln) },
        { key: 'l10', label: 'L10', num: true, sort: r => r.l10, cell: r => k.pc(r.l10) }, { key: 'p', label: 'Confidence', sort: r => r.p, cell: r => k.conf({ p: r.p, grade: r.g }) }] }) }
    k.lineLab(el.querySelector('#sgLab'), { games: GAMES, line: 24.5, side: 'over', stat: 'Points', opp: 'Boston', oppAbbr: 'BOS', n: 10 });
    el.querySelector('#sgTheme').addEventListener('change', e => preview(el, e.target.value));
    el.querySelectorAll('[data-sgjump]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); const t = document.getElementById(a.dataset.sgjump); t?.scrollIntoView({ block: 'start', behavior: K().reduced() ? 'auto' : 'smooth' }); t?.setAttribute('tabindex', '-1'); t?.focus({ preventScroll: true }) }));
  }
  // preview another theme on this page only (nothing saved): the tokens scope to the attribute, fonts load for it
  function preview(el, id) {
    const T = (window.FL_THEMES_ALL || window.FL_THEMES)?.[id], root = el.querySelector('#sgRoot'); if (!T || !root) return;
    if (id === document.documentElement.dataset.theme) { root.removeAttribute('data-theme-preview'); root.removeAttribute('data-scheme'); root.classList.remove('tok-scope'); return }
    root.setAttribute('data-theme-preview', id); root.setAttribute('data-scheme', T[0]); root.classList.add('tok-scope');
    if (!T[2]) return;   // a self-hosted face (Floodlight): nothing to fetch
    const href = 'https://fonts.googleapis.com/css2?family=' + T[2] + '&display=swap';
    if (![...document.querySelectorAll('link[data-sgfont]')].some(l => l.href === href)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.dataset.sgfont = '1'; document.head.appendChild(l) }
  }
  const add = () => window.flPages?.add('styleguide', { title: 'Styleguide', fresh: true, render });   // anyone may open the address; the page itself says it is for admins
  if (window.flPages) add(); else document.addEventListener('DOMContentLoaded', add);
})();
