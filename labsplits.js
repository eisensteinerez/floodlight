/* Floodlight · the Lab's Splits section (lab.html, player and team pages, Dec 11 editorial redesign).
   One comparison section in place of three cards:
     - a quiet context line: stat, side and line, season(s), the games counted;
     - a compact toolbar: Season, Venue and Opponent always visible; Minutes, Rest, Result and Competition in a
       "More filters" panel; the active filters as removable chips, and Reset;
     - situational splits (Venue, Result, Workload, Schedule, Competition) as aligned dot plots on one 0–100% scale,
       with the whole filtered sample's rate as a reference line, and hits/decided, rate and average in aligned columns;
     - the opponents as a sortable table, tonight's opponent first, a few rows until "View all opponents".
   The filters are lab.html's own (S.venue, S.season, …): a change re-renders the whole page, so the hit tiles, chart and
   these splits always count the same games. Splits count every game that passes the filters, not the L5/L10 window.

     flLabSplits.model(p, gs, o) -> { all, groups, opps, seasons, mixed, nextRest }  pure, for the tests
     flLabSplits.html(p, gs, o)  -> the section's markup
       p: lab.html's player or team (p.games newest first, each with season and rest set by lab.html)
       gs: the games that pass the filters for this stat; o: { k, stat, line, side, yes, f: the filters, sameOpp }
     flLabSplits.bind({ state, render, nextOpp }) -> wires the chips, Reset, More filters, row selection and sorting
     flLabSplits.bar(p, o)       -> the filter toolbar alone (the Lab shows it above the chart, inside a .lsp box, and
                                    passes o.bar = false to html() so the Splits tab doesn't repeat it)

   Counting: a game that lands on the line is a push and leaves the rate (hits / decided games). Under 5 decided games a
   row shows its count and "Small sample", never a rate; 5–9 shows the rate, also marked "Small sample". Nothing is
   estimated, and a gap between two rows is never called significant. */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = v => v == null || !isFinite(v) ? '–' : Number.isInteger(v) ? String(v) : Math.abs(v) >= 1 ? (+v.toFixed(1)).toString() : (+v.toFixed(2)).toString();
  const f1 = v => v == null ? '–' : fmt(Math.round(v * 10) / 10);
  const pc = x => x == null ? '–' : Math.round(x * 100) + '%';
  const MIN_N = 5, SMALL_N = 10, OPP_ROWS = 6;
  const FIGHT = new Set(['ufc', 'boxing']);
  const MARKS = new Set(['nba', 'wnba', 'nfl', 'nhl']);   // ESPN's own logos, keyed by the same abbreviation its game logs use

  function rate(gs, k, line, side) {
    let hit = 0, push = 0, sum = 0, n = 0;
    for (const g of gs) { const v = g.v?.[k]; if (v == null) continue; n++; sum += v; if (v === line) push++; else if (side === 'over' ? v > line : v < line) hit++ }
    const dec = n - push;
    return { n, hit, push, dec, pct: dec ? hit / dec : null, avg: n ? sum / n : null };
  }

  // minutes bands that mean something in each sport (time on ice for hockey)
  const BANDS = {
    nba: [[0, 24, 'Under 24 min'], [24, 30, '24–29 min'], [30, 36, '30–35 min'], [36, 99, '36+ min']],
    wnba: [[0, 20, 'Under 20 min'], [20, 26, '20–25 min'], [26, 32, '26–31 min'], [32, 99, '32+ min']],
    nhl: [[0, 14, 'Under 14 min'], [14, 18, '14–17 min'], [18, 22, '18–21 min'], [22, 99, '22+ min']],
    soccer: [[0, 45, 'Under 45 min'], [45, 70, '45–69 min'], [70, 85, '70–84 min'], [85, 200, '85+ min']],
  };
  // days off before the game (lab.html g.rest); more than 30 is a season break, not rest
  const REST = {
    nfl: [[0, 5, 'Short week'], [6, 7, 'Regular week'], [8, 30, 'Extra rest']],
    soccer: [[0, 2, '2 days off or fewer'], [3, 4, '3–4 days off'], [5, 30, '5+ days off']],
    _: [[0, 0, 'Back-to-back'], [1, 1, '1 day off'], [2, 2, '2 days off'], [3, 30, '3+ days off']],
  };
  const restBands = sport => REST[sport] || REST._;
  const dayOf = s => new Date(String(s).slice(0, 10) + 'T12:00:00');
  // a start time (an instant) as this browser's calendar day: a 7:30 PM tip-off is already tomorrow in UTC
  const localDay = s => { if (!/T\d/.test(String(s))) return dayOf(s); const d = new Date(s); return isNaN(d) ? dayOf(s) : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12) };

  function model(p, gs, o) {
    const { k, line, side } = o, f = o.f || {}, R = list => rate(list, k, line, side), sport = p.sport, team = p.kind === 'team';
    const all = R(gs), groups = [];
    const row = (id, label, list, off) => ({ id, label, off: off || '', ...R(list) });
    // Venue
    const vOff = v => f.venue && f.venue !== 'all' && f.venue !== v ? `Left out by the ${f.venue === 'home' ? 'Home only' : 'Away only'} filter` : '';
    if (!FIGHT.has(sport)) groups.push({ id: 'venue', label: 'Venue', rows: [row('venue:home', 'Home', gs.filter(g => g.home === true), vOff('home')), row('venue:away', 'Away', gs.filter(g => g.home === false), vOff('away'))] });
    // Result (not for the win market itself, where it would only repeat the answer)
    if (k !== 'win') {
      const rs = [['W', 'Wins'], ...(sport === 'soccer' ? [['D', 'Draws']] : []), ['L', 'Losses']];
      const rOff = v => f.res && f.res !== 'all' && f.res !== v ? `Left out by the ${(rs.find(x => x[0] === f.res) || [, f.res])[1]} filter` : '';
      groups.push({ id: 'result', label: 'Result', rows: rs.map(([v, l]) => row('result:' + v, l, gs.filter(g => g.res === v), rOff(v))) });
    }
    // Workload: the sport's minute bands with games in them
    if (!team && BANDS[sport] && p.games.some(g => g.min != null)) {
      const rows = BANDS[sport].map(([a, b, l]) => row('min:' + a, l, gs.filter(g => g.min != null && g.min >= a && g.min < b))).filter(r => r.n);
      groups.push({ id: 'workload', label: 'Workload', rows, none: rows.length ? '' : 'No minutes on record for these games.' });
    }
    // Schedule: days off before the game
    let nextRest = null;
    if (!FIGHT.has(sport)) {
      const bands = restBands(sport), rOff = f.rest && f.rest !== 'all';
      const keep = g => g.rest != null && g.rest <= 30;
      const rows = bands.map(([a, b, l]) => row('rest:' + a, l, gs.filter(g => keep(g) && g.rest >= a && g.rest <= b))).filter(r => r.n);
      // tonight's rest, when the next game's date is known: the days between the last game and the next one
      // o.nextOver: the listed game is already over (a stale schedule, lab.html decides), so no "Next game" rest to mark
      const last = p.games[0]?.date, nd = o.nextOver ? null : p.next?.date;
      if (last && nd) { const d = Math.round((localDay(nd) - dayOf(last)) / 864e5) - 1; if (d >= 0 && d <= 30) { const b = bands.find(([a, z]) => d >= a && d <= z); if (b) nextRest = { id: 'rest:' + b[0], days: d, label: b[2] } } }
      groups.push({ id: 'schedule', label: 'Schedule', rows, none: rows.length ? '' : 'No rest days on record for these games.', note: rOff ? 'The Rest filter is on, so only that rest is counted.' : '' });
    }
    // Competition: regular season, playoffs (or a soccer player's competitions)
    if (!FIGHT.has(sport)) {
      const comps = [...new Set(p.games.map(g => g.comp).filter(Boolean))];
      if (comps.length) {
        const cOff = c => f.comp && f.comp !== 'all' && f.comp !== c ? `Left out by the ${f.comp} filter` : '';
        const rows = comps.map(c => row('comp:' + c, c, gs.filter(g => g.comp === c), cOff(c))).filter(r => r.n || r.off);
        groups.push({ id: 'competition', label: 'Competition', rows, note: comps.length === 1 ? `Only ${comps[0].toLowerCase()} games on record.` : '' });
      }
    }
    // Opponents
    const by = new Map();
    for (const g of gs) { const key = g.opp || g.oppAbbr; if (!key) continue; if (!by.has(key)) by.set(key, { opp: g.opp || g.oppAbbr, abbr: g.oppAbbr || '', games: [] }); by.get(key).games.push(g) }
    const opps = [...by.values()].map(x => ({ opp: x.opp, abbr: x.abbr, ...R(x.games) }));
    const seasons = [...new Set(gs.map(g => g.season).filter(Boolean))].sort().reverse();
    return { all, groups, opps, seasons, mixed: (!f.season || f.season === 'all') && seasons.length > 1, nextRest };
  }

  /* ---------- markup ---------- */
  const UI = { who: '', more: false, sel: '', osort: { col: 'n', dir: -1 }, allOpp: false };
  const sideWord = o => o.yes ? (o.side === 'over' ? 'Yes' : 'No') : (o.side === 'over' ? 'Over' : 'Under');
  const rateLabel = o => o.yes ? `${sideWord(o)} rate` : `${sideWord(o)} hit rate`;
  const small = r => r.dec < SMALL_N;
  const restName = { b2b: 'Back-to-back', 1: '1 day off', 2: '2+ days off' };

  function chips(p, f, nextOpp) {
    const out = [];
    if (f.season && f.season !== 'all') out.push(['season', `Season ${f.season}`]);
    if (f.venue && f.venue !== 'all') out.push(['venue', f.venue === 'home' ? 'Home only' : 'Away only']);
    if (f.opp) out.push(['opp', `vs ${f.opp}${nextOpp && nextOpp === f.opp ? ' (next)' : ''}`]);
    if (f.minMin || f.maxMin) out.push(['min', f.minMin && f.maxMin ? `${f.minMin}–${f.maxMin} min` : f.minMin ? `${f.minMin}+ min` : `Up to ${f.maxMin} min`]);
    if (f.rest && f.rest !== 'all') out.push(['rest', restName[f.rest] || f.rest]);
    if (f.res && f.res !== 'all') out.push(['res', { W: 'Wins', L: 'Losses', D: 'Draws' }[f.res] || f.res]);
    if (f.comp && f.comp !== 'all') out.push(['comp', f.comp]);
    return out;
  }
  // the default is every game: All opponents included (fix round F1: the Opponent control is a real filter, off by default)
const isDefault = f => (!f.season || f.season === 'all') && (!f.venue || f.venue === 'all') && !f.minMin && !f.maxMin && (!f.rest || f.rest === 'all') && (!f.res || f.res === 'all') && (!f.comp || f.comp === 'all') && !f.opp;

  function toolbar(p, o, m) {
    const f = o.f, sel = (name, label, opts, extra = '') => `<label class="lsp-f"><span>${label}</span><select class="lsp-s" data-f="${name}"${extra}>${opts}</select></label>`;
    const op = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
    const seasons = [...new Set(p.games.map(g => g.season).filter(Boolean))].sort().reverse();
    const nx = o.nextOpp || '', sameOpp = o.sameOpp || ((g, x) => g.opp === x);
    const opps = [...new Map(p.games.map(g => [g.opp, g])).values()].filter(g => g.opp).sort((a, b) => a.opp.localeCompare(b.opp));
    const comps = [...new Set(p.games.map(g => g.comp).filter(Boolean))], hasMin = p.kind !== 'team' && p.games.some(g => g.min != null);
    const fight = FIGHT.has(p.sport);
    const more = [
      hasMin ? `<fieldset class="lsp-mins"><legend>Minutes played</legend><label class="lsp-f"><span>From</span><input class="lsp-s" type="number" inputmode="numeric" min="0" max="130" step="1" data-f="minMin" value="${f.minMin || ''}" placeholder="Any"></label><label class="lsp-f"><span>To</span><input class="lsp-s" type="number" inputmode="numeric" min="0" max="130" step="1" data-f="maxMin" value="${f.maxMin || ''}" placeholder="Any"></label></fieldset>` : '',
      fight ? '' : sel('rest', 'Rest', op('all', 'Any rest', f.rest === 'all') + op('b2b', 'Back-to-back', f.rest === 'b2b') + op('1', '1 day off', f.rest === '1') + op('2', '2+ days off', f.rest === '2')),
      sel('res', 'Result', op('all', 'Any result', f.res === 'all') + op('W', 'Wins', f.res === 'W') + (p.sport === 'soccer' ? op('D', 'Draws', f.res === 'D') : '') + op('L', 'Losses', f.res === 'L')),
      comps.length > 1 ? sel('comp', 'Competition', op('all', 'All competitions', f.comp === 'all') + comps.map(c => op(c, c, f.comp === c)).join('')) : '',
    ].filter(Boolean);
    const hiddenOn = ['minMin', 'maxMin', 'rest', 'res', 'comp'].filter(x => x === 'minMin' || x === 'maxMin' ? f[x] : f[x] && f[x] !== 'all').length - (f.minMin && f.maxMin ? 1 : 0);
    const ch = chips(p, f, nx), dflt = isDefault(f);
    return `<div class="lsp-bar" role="group" aria-label="Split filters">
      ${sel('season', 'Season', op('all', seasons.length > 1 ? `All seasons (${seasons.length})` : seasons[0] ? seasons[0] : 'All games', f.season === 'all') + (seasons.length > 1 ? seasons.map(x => op(x, x, f.season === x)).join('') : ''))}
      ${fight ? '' : sel('venue', 'Venue', op('all', 'Home and away', f.venue === 'all') + op('home', 'Home only', f.venue === 'home') + op('away', 'Away only', f.venue === 'away'))}
      ${sel('opp', 'Opponent', op('', 'All opponents', !f.opp) + (f.opp && !opps.some(g => sameOpp(g, f.opp)) ? op(f.opp, f.opp + (nx && f.opp === nx ? ' (next, no games yet)' : ''), true) : '') + opps.map(g => op(g.opp, g.opp + (nx && sameOpp(g, nx) ? ' (next)' : ''), !!f.opp && sameOpp(g, f.opp))).join(''))}
      ${more.length ? `<button type="button" class="lsp-btn" data-lsp="more" aria-expanded="${UI.more}" aria-controls="lspMore">More filters${hiddenOn ? ` <span class="lsp-cnt">${hiddenOn}</span><span class="sr-only"> on</span>` : ''}</button>` : ''}
      ${dflt ? '' : '<button type="button" class="lsp-btn is-quiet" data-lsp="reset">Reset</button>'}
    </div>
    ${more.length ? `<div class="lsp-more" id="lspMore" role="group" aria-label="More filters"${UI.more ? '' : ' hidden'}>${more.join('')}</div>` : ''}
    ${ch.length ? `<ul class="lsp-chips" aria-label="Active filters">${ch.map(([key, l]) => `<li><button type="button" class="lsp-chip" data-lspx="${key}" aria-label="Remove filter: ${esc(l)}">${esc(l)}<span aria-hidden="true">×</span></button></li>`).join('')}</ul>` : ''}`;
  }

  // one row of the dot plot table. The plot cell holds the reference line and the dot on the shared 0–100% scale.
  function sitRow(r, o, m) {
    const sel = UI.sel ? UI.sel === r.id : m.nextRest?.id === r.id, next = m.nextRest?.id === r.id;
    const tags = [next ? `<em class="lsp-tag is-next">Next game · ${m.nextRest.days === 0 ? 'back-to-back' : m.nextRest.days + (m.nextRest.days === 1 ? ' day off' : ' days off')}</em>` : '',
      !r.off && r.n && small(r) ? '<em class="lsp-tag">Small sample</em>' : ''].join('');
    const head = `<th scope="row" role="rowheader" class="lsp-l"><button type="button" class="lsp-rb" data-lspsel="${esc(r.id)}" aria-pressed="${sel}">${esc(r.label)}</button>${tags ? `<span class="lsp-tags">${tags}</span>` : ''}</th>`;
    if (r.off) return `<tr class="lsp-r is-off" role="row">${head}<td role="cell" class="lsp-why" colspan="4">${esc(r.off)}</td></tr>`;
    if (!r.n) return `<tr class="lsp-r is-off" role="row">${head}<td role="cell" class="lsp-why" colspan="4">No games in this sample</td></tr>`;
    const rated = r.dec >= MIN_N, x = rated ? (r.pct * 100).toFixed(1) : null;
    const aria = `${r.label}: ${rated ? `${pc(r.pct)}, ` : ''}${r.hit} of ${r.dec} decided games${r.push ? `, ${r.push} on the line` : ''}${o.yes ? '' : `, average ${f1(r.avg)}`}${rated ? '' : '. Too few games to rate'}`;
    return `<tr class="lsp-r${sel ? ' is-sel' : ''}${rated && small(r) ? ' is-small' : ''}" role="row">${head}
      <td role="cell" class="lsp-plot"><span class="lsp-pl" role="img" aria-label="${esc(aria)}"><i class="lsp-ref" style="left:${m.all.pct == null ? -9 : (m.all.pct * 100).toFixed(1)}%" aria-hidden="true"></i>${rated ? `<b class="lsp-dot" style="left:${x}%" aria-hidden="true"></b>` : ''}</span></td>
      <td role="cell" class="lsp-n lsp-pct">${rated ? pc(r.pct) : '–'}</td>
      <td role="cell" class="lsp-n lsp-hits">${r.hit}/${r.dec}</td>
      ${o.yes ? '' : `<td role="cell" class="lsp-n lsp-avg">${f1(r.avg)}</td>`}</tr>`;
  }

  function situational(o, m) {
    const ref = m.all.pct, cols = o.yes ? 4 : 5;
    const scale = `<span class="lsp-scale" aria-hidden="true"><i style="left:0">0%</i><i style="left:50%">50%</i><i style="left:100%">100%</i>${ref == null ? '' : `<b class="lsp-refl${ref > .85 ? ' is-end' : ref < .15 ? ' is-start' : ''}" style="left:${(ref * 100).toFixed(1)}%">All ${pc(ref)}</b>`}</span>`;
    const body = m.groups.map(g => `<tbody class="lsp-g" role="rowgroup"><tr class="lsp-gh" role="row"><th scope="rowgroup" role="columnheader" colspan="${cols}">${esc(g.label)}</th></tr>
      ${g.rows.length ? g.rows.map(r => sitRow(r, o, m)).join('') : `<tr class="lsp-r is-off" role="row"><td role="cell" class="lsp-why" colspan="${cols}">${esc(g.none || 'No games in this sample')}</td></tr>`}
      ${g.note ? `<tr class="lsp-gn" role="row"><td role="cell" colspan="${cols}">${esc(g.note)}</td></tr>` : ''}</tbody>`).join('');
    return `<div class="lsp-sit"><h3 class="lsp-h">By situation</h3>
      <table class="lsp-t${o.yes ? ' is-yes' : ''}" role="table" aria-label="${esc(rateLabel(o))} by situation, against the whole sample">
        <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="lsp-l">Split</th><th scope="col" role="columnheader" class="lsp-plot"><span class="sr-only">Dot plot, 0 to 100%, the line marks all games</span>${scale}</th>
          <th scope="col" role="columnheader" class="lsp-n">${esc(rateLabel(o))}</th><th scope="col" role="columnheader" class="lsp-n" title="Games that cleared, out of the games that didn’t land on the line">Hits</th>${o.yes ? '' : '<th scope="col" role="columnheader" class="lsp-n">Avg</th>'}</tr>
          <tr class="lsp-allr" role="row"><th scope="row" role="rowheader" class="lsp-l">All games</th><td role="cell" class="lsp-plot"><span class="lsp-pl" aria-hidden="true">${ref == null ? '' : `<i class="lsp-ref" style="left:${(ref * 100).toFixed(1)}%"></i>`}</span></td><td role="cell" class="lsp-n lsp-pct">${m.all.dec >= MIN_N ? pc(m.all.pct) : '–'}</td><td role="cell" class="lsp-n lsp-hits">${m.all.hit}/${m.all.dec}</td>${o.yes ? '' : `<td role="cell" class="lsp-n lsp-avg">${f1(m.all.avg)}</td>`}</tr></thead>
        ${body}</table></div>`;
  }

  function mark(p, x) {
    const ab = String(x.abbr || '').trim();
    if (!ab) return '<span class="lsp-mk is-none" aria-hidden="true"></span>';
    const img = MARKS.has(p.sport) && /^[a-z]{2,4}$/i.test(ab) ? `<img src="/api/lab/img?u=${encodeURIComponent(`https://a.espncdn.com/i/teamlogos/${p.sport}/500/${ab.toLowerCase()}.png`)}" alt="" width="20" height="20" loading="lazy" onload="this.parentNode.classList.add('is-img')" onerror="this.remove()">` : '';
    return `<span class="lsp-mk" aria-hidden="true"><span>${esc(ab.slice(0, 4))}</span>${img}</span>`;
  }
  function opponents(p, o, m) {
    const S = UI.osort, sameOpp = o.sameOpp || ((g, x) => g.opp === x), cur = o.f.opp || '';
    const val = (r, c) => c === 'name' ? r.opp : c === 'rate' ? (r.dec >= MIN_N ? r.pct : -1) : c === 'avg' ? (r.avg ?? -1) : r.n;
    const rows = m.opps.slice().sort((a, b) => { const x = val(a, S.col), y = val(b, S.col); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * S.dir || b.n - a.n || a.opp.localeCompare(b.opp) });
    // the opponent the filter picked leads (gold, it is the selection); with no filter, tonight's opponent leads, unmarked
    const nx = o.nextOpp || '', lead = cur || nx, pin = lead ? rows.findIndex(r => sameOpp({ opp: r.opp, oppAbbr: r.abbr }, lead)) : -1;
    const ordered = pin > 0 ? [rows[pin], ...rows.slice(0, pin), ...rows.slice(pin + 1)] : rows;
    const shown = UI.allOpp ? ordered : ordered.slice(0, OPP_ROWS);
    const th = (c, l, cls = '') => { const on = S.col === c; return `<th scope="col" role="columnheader" class="${cls}" aria-sort="${on ? (S.dir < 0 ? 'descending' : 'ascending') : 'none'}"><button type="button" class="lsp-sort${on ? ' is-on' : ''}" data-lspsort="${c}">${l}<span class="lsp-arr" aria-hidden="true">${on ? (S.dir < 0 ? '↓' : '↑') : ''}</span></button></th>` };
    const sortName = { n: 'games', rate: 'hit rate', avg: 'average', name: 'name' }[S.col];
    const row = r => { const on = !!cur && pin >= 0 && r === rows[pin], rated = r.dec >= MIN_N, isNext = nx && sameOpp({ opp: r.opp, oppAbbr: r.abbr }, nx);
      return `<tr class="lsp-or${on ? ' is-sel' : ''}" role="row"><th scope="row" role="rowheader" class="lsp-on"><button type="button" class="lsp-ob" data-lspopp="${esc(r.opp)}" aria-pressed="${on}">${mark(p, r)}<span class="lsp-onm">${esc(r.opp)}</span></button>${isNext || !rated || small(r) ? `<span class="lsp-otags">${isNext ? '<em class="lsp-tag is-next">Next</em>' : ''}${!rated || small(r) ? '<em class="lsp-tag">Small sample</em>' : ''}</span>` : ''}</th>
        <td role="cell" class="lsp-n">${r.n}</td>${o.yes ? '' : `<td role="cell" class="lsp-n">${f1(r.avg)}</td>`}<td role="cell" class="lsp-n lsp-orate"><b>${rated ? pc(r.pct) : '–'}</b><small>${r.hit}/${r.dec}</small></td></tr>` };
    const missing = cur && pin < 0 ? `<p class="lsp-meta">No games against ${esc(cur)} in this sample${nx && cur === nx ? ' yet' : ''}.</p>` : '';
    return `<div class="lsp-opp"><div class="lsp-oh"><h3 class="lsp-h">By opponent</h3><p class="lsp-meta" aria-live="polite">${m.opps.length} ${m.opps.length === 1 ? 'opponent' : 'opponents'} · sorted by ${sortName}${pin >= 0 ? `, ${esc(rows[pin].opp)} first` : ''}</p></div>
      ${missing}
      ${m.opps.length ? `<table class="lsp-t lsp-ot" role="table" aria-label="${esc(rateLabel(o))} by opponent"><thead role="rowgroup"><tr role="row">${th('name', 'Team', 'lsp-on')}${th('n', 'G', 'lsp-n')}${o.yes ? '' : th('avg', 'Avg', 'lsp-n')}${th('rate', esc(rateLabel(o)), 'lsp-n')}</tr></thead>
        <tbody role="rowgroup">${shown.map(row).join('')}</tbody></table>
        ${ordered.length > OPP_ROWS ? `<button type="button" class="lsp-btn is-quiet lsp-all" data-lsp="allopp" aria-expanded="${UI.allOpp}">${UI.allOpp ? 'Show fewer opponents' : `View all ${ordered.length} opponents`}</button>` : ''}` : '<p class="lsp-meta">No opponents in this sample.</p>'}</div>`;
  }

  function html(p, gs, o) {
    if (UI.who !== p.sport + '|' + p.name) Object.assign(UI, { who: p.sport + '|' + p.name, sel: '', allOpp: false, osort: { col: 'n', dir: -1 } });
    const m = model(p, gs, o), w = sideWord(o);
    const seasonTxt = o.f.season && o.f.season !== 'all' ? `Season ${o.f.season}` : m.seasons.length > 1 ? `${m.seasons.length} seasons combined (${m.seasons.slice().reverse().join(', ')})` : m.seasons[0] ? `Season ${m.seasons[0]}` : '';
    const ctx = [esc(o.stat), `${w}${o.yes ? '' : ' ' + fmt(o.line)}`, esc(seasonTxt), `${m.all.n} ${m.all.n === 1 ? 'game' : 'games'}${m.all.push ? ` (${m.all.push} on the line)` : ''}`].filter(Boolean).join(' · ');
    const mixed = m.mixed ? `<p class="lsp-warn">These splits mix ${m.seasons.length} seasons. <button type="button" class="lsp-lk" data-lspseason="${esc(m.seasons[0])}">Count ${esc(m.seasons[0])} only</button></p>` : '';
    if (!gs.length) return `<section class="lsp" aria-label="Splits"><p class="lsp-ctx">${ctx}</p>${o.bar === false ? '' : toolbar(p, o, m)}<p class="lsp-meta lsp-empty">No games pass these filters. Remove a filter or Reset to see the splits.</p></section>`;
    return `<section class="lsp" aria-label="Splits"><p class="lsp-ctx">${ctx}</p>${o.bar === false ? '' : toolbar(p, o, m)}${mixed}
      <div class="lsp-grid">${situational(o, m)}${opponents(p, o, m)}</div>
      <p class="lsp-meta lsp-foot">Every game that passes the filters counts, not only the last 5, 10 or 20. A game on the line is left out of the rate. Under ${MIN_N} decided games a split shows its count only, and under ${SMALL_N} it is marked Small sample. A gap between two splits is not a test of significance.</p></section>`;
  }

  /* ---------- events ---------- */
  let B = null;
  function bind(b) { B = b }
  const DEF = { season: 'all', venue: 'all', comp: 'all', res: 'all', rest: 'all', minMin: 0, maxMin: 0, opp: '' };
  function refocus(sel, fallback) { requestAnimationFrame(() => { const el = document.querySelector(sel) || (fallback && document.querySelector(fallback)); el?.focus({ preventScroll: true }) }) }
  function redraw() { const y = scrollY; B.render(); scrollTo(0, y) }
  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    if (!B) return; const t = e.target.closest?.('.lsp [data-lsp],.lsp [data-lspx],.lsp [data-lspsel],.lsp [data-lspsort],.lsp [data-lspopp],.lsp [data-lspseason]'); if (!t) return;
    const S = B.state();
    if (t.dataset.lsp === 'more') { UI.more = !UI.more; const box = document.getElementById('lspMore'); if (box) box.hidden = !UI.more; t.setAttribute('aria-expanded', UI.more); if (UI.more) box?.querySelector('input,select')?.focus(); return }
    if (t.dataset.lsp === 'allopp') { UI.allOpp = !UI.allOpp; redraw(); return refocus('.lsp [data-lsp="allopp"]') }
    // clearing the Opponent filter leaves H2H on the next opponent (lab.html h2hOpp), so the H2H tab keeps its games
    if (t.dataset.lsp === 'reset') { Object.assign(S, DEF); S.opp = ''; redraw(); return refocus('.lsp [data-f="season"]') }
    if (t.dataset.lspx) { const k = t.dataset.lspx; if (k === 'min') { S.minMin = 0; S.maxMin = 0 } else if (k === 'opp') S.opp = ''; else S[k] = DEF[k];
      redraw(); return refocus('.lsp [data-lspx]', '.lsp [data-f="season"]') }
    if (t.dataset.lspseason) { S.season = t.dataset.lspseason; redraw(); return refocus('.lsp [data-f="season"]') }
    if (t.dataset.lspsel) { const id = t.dataset.lspsel; UI.sel = t.getAttribute('aria-pressed') === 'true' ? '-' : id; redraw(); return refocus(`.lsp [data-lspsel="${CSS.escape(id)}"]`) }
    if (t.dataset.lspsort) { const c = t.dataset.lspsort; UI.osort = { col: c, dir: UI.osort.col === c ? -UI.osort.dir : c === 'name' ? 1 : -1 }; redraw(); return refocus(`.lsp [data-lspsort="${c}"]`) }
    if (t.dataset.lspopp) { const v = t.dataset.lspopp; S.opp = S.opp === v ? '' : v; redraw(); return refocus(`.lsp [data-lspopp="${CSS.escape(v)}"]`) }
  });
  // a filter changed in the toolbar re-renders the page (lab.html's change handler): give the control its focus back
  if (typeof document !== 'undefined') document.addEventListener('change', e => { const f = e.target.closest?.('.lsp [data-f]')?.dataset.f; if (f) refocus(`.lsp [data-f="${f}"]`) }, true);

  const api = { model, html, bind, rate, ui: UI, bar: (p, o) => toolbar(p, o, null), chips, isDefault };
  if (typeof window !== 'undefined') window.flLabSplits = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
