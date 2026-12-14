/* Floodlight · the Prop Board's numbers (window.flBoardCore): what the board, the Lab home and other Lab pages share.
   Pure functions over the verified open markets (markets.js) and their game logs. Nothing is fetched or invented:
   every number is counted from the games a market already carries, and every count keeps its sample size.
   - rowOf(p): one market as a board row: the Floodlight grade (grade.js), hit rates of the lean side over L5, L10, L20, this season and against tonight's
     opponent (labcore.js splits, so they match the research panel), last-10 average against the line, the last 10 games,
     the current streak, our lean and confidence, and the best line a provider posts for that side.
   - rows(markets): every row, with the opponent rank filled in (oppRanks).
   - oppRanks(rows): for each sport and stat, how much each opponent allows compared with each player's own average,
     from the logs of every player on the board. Rank 1 allows the most. Not by position: positions are not in the logs.
   - why(row): plain factual chips for "Why this lean". No generated text.
   - filter (sport, stat, game, team and side take several values, comma separated), sort, PRESETS, encode/decode (the
     address), hottest(rows, n), spark(values, line, side).
   Tests: tests/boardcore.test.js. Spec: docs/lab-spec.md. */
(function (root) {
  const LC = () => root.flLabCore || (typeof require === 'function' ? require('./labcore.js') : null);
  // the Floodlight grade (grade.js), the same module the player workspace uses
  const GR = () => root.flGrade || (typeof require === 'function' ? (require('./grade.js'), root.flGrade || globalThis.flGrade) : null);
  const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  const tm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fmt = v => v == null || !isFinite(v) ? '–' : Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  const pc = r => r == null ? '–' : Math.round(r * 100) + '%';
  const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) };
  const signed = d => d > 0 ? `+${fmt(d)}` : d < 0 ? `−${fmt(-d)}` : '0';
  const MIN_N = 5;   // a hit rate is shown as a percentage only on 5 or more decided games; below that, only the count
  const CONF = { high: 'High', medium: 'Medium', low: 'Low' };
  const confOf = c => CONF[String(c || '').toLowerCase()] || null;
  const ms = t => t == null || t === '' ? null : typeof t === 'number' ? t : t instanceof Date ? +t : Date.parse(t) || null;

  /* the current streak on one side: games in a row, newest first, that finished on that side (a push ends it) */
  function streak(games, line, side) {
    let n = 0; const over = side !== 'under';
    for (const g of games || []) { if (g == null || g.v == null || isNaN(g.v)) continue; if (over ? g.v > line : g.v < line) n++; else break }
    return n;
  }
  /* the best line for a side across providers: the lowest for an over, the highest for an under */
  function best(p) {
    const offers = (p.offers || []).filter(o => o && o.line != null && isFinite(o.line));
    if (!offers.length) return p.line == null ? null : { line: +p.line, books: p.books || [], n: (p.books || []).length || 1, better: false };
    const over = p.side !== 'under', top = offers.reduce((a, o) => (over ? o.line < a : o.line > a) ? +o.line : a, +offers[0].line);
    const books = [...new Set(offers.filter(o => +o.line === top).map(o => o.book))];
    return { line: top, books, n: new Set(offers.map(o => o.book)).size, better: top !== +p.line };
  }
  const win = w => w ? { rate: w.rate, hit: w.hit, dec: w.n - w.push, n: w.n, push: w.push, shown: w.n - w.push >= MIN_N } : null;

  function rowOf(p) {
    const K = LC(), gs = (p.games || []).filter(g => g && g.v != null && !isNaN(g.v)), side = p.side === 'under' ? 'under' : 'over';
    const S = K.splits(gs, { line: p.line, side, yes: p.yes, opp: p.oppName || p.v?.event?.opp || p.opp, oppAbbr: p.v?.event?.oppAbbr || p.opp });
    const [l5, l10, l20, season] = S.windows.map(win), last10 = gs.slice(0, 10), avg10 = last10.length ? Math.round(mean(last10.map(g => g.v)) * 10) / 10 : null;
    const move = K.movement ? K.movement({ ...p, side }) : null;
    return { id: p.mid || p.id, p, sport: p.sport, name: p.name, team: p.team || '', opp: p.opp || '', k: p.k, label: p.label || p.k, line: +p.line, side, yes: !!p.yes,
      photo: p.photo || '', start: ms(p.start), game: p.gameKey || `${p.sport}:${[p.team, p.opp].filter(Boolean).sort().join('|')}`, home: p.v?.event?.home ?? p.home ?? null, gameLabel: matchup(p.team, p.opp, p.v?.event?.home ?? p.home ?? null),
      w: { l5, l10, l20, season, h2h: win(S.vsOpp) }, n: gs.length, avg10, diff: avg10 == null ? null : Math.round((avg10 - p.line) * 10) / 10,
      last10: last10.slice().reverse().map(g => g.v), streak: streak(gs, +p.line, side),
      lean: { side, chance: p.ours ?? null, conf: confOf(p.conf), market: p.market ?? null, edge: p.edge ?? null },
      // Edge (Model, propprior.py): the last-10 rate shrunk toward the stat's usual rate, minus the market's chance from a two-sided price, in points; null with no such price
      edgeM: typeof p.edgeMkt === 'number' ? p.edgeMkt : null, adj10: p.adj?.l10 || null,
      best: best({ ...p, side }), move: move && move.d ? move : null, rank: null, oppRaw: p.opp || '',
      /* the Floodlight grade, a historical fit (never a chance): 50% the last 10 games played, 30% every game on record,
         20% the last 5, on this line and side, all venues; DNP and pushes left out (grade.js) */
      grade: p.yes || !GR() ? null : GR().score([gs.slice(0, 10).map(g => +g.v), gs.map(g => +g.v), gs.slice(0, 5).map(g => +g.v)], +p.line, side),
      // stale: the provider missed its last read, so this is its last good line (kept up to 6 h, never past the start); at: that read
      stale: !!p.stale, at: ms(p.verifiedAt) || ms(p.at) || null };
  }

  /* opponent rank per sport and stat. Each game is compared with that player's own average (value / average); the
     ratios are averaged per opponent. An opponent needs MIN_N games to be ranked. -> Map('sport|k' -> { list, by }) */
  function oppRanks(rows) {
    const groups = new Map();
    for (const r of rows) {
      const key = `${r.sport}|${r.k}`; let g = groups.get(key); if (!g) groups.set(key, g = { acc: new Map(), players: new Set() });
      const pk = r.name; if (g.players.has(pk)) continue; g.players.add(pk);   // one log per player and stat
      const gs = (r.p.games || []).filter(x => x && x.v != null && !isNaN(x.v)), m = mean(gs.map(x => x.v));
      if (gs.length < MIN_N || !m) continue;
      for (const x of gs) { const o = tm(x.oppAbbr || x.opp); if (!o) continue; const a = g.acc.get(o) || { sum: 0, n: 0, name: x.oppAbbr || x.opp }; a.sum += x.v / m; a.n++; g.acc.set(o, a) }
    }
    const out = new Map();
    for (const [key, g] of groups) {
      const list = [...g.acc.entries()].filter(([, a]) => a.n >= MIN_N).map(([k, a]) => ({ k, name: a.name, ratio: a.sum / a.n, games: a.n })).sort((a, b) => b.ratio - a.ratio);
      list.forEach((x, i) => { x.r = i + 1 });
      out.set(key, { list, by: new Map(list.map(x => [x.k, x])), players: g.players.size });
    }
    return out;
  }
  // the rank a row's opponent holds; fav is 1 for the opponent most favourable to the row's side
  function rankFor(row, table, ext) {
    if (ext) { try { const x = ext(row.sport, row.k, row.opp, null), rk = x && (x.r ?? x.rank); if (rk && x.of) return { r: rk, of: x.of, games: x.games ?? x.n ?? null, src: 'dvp', fav: row.side === 'under' ? x.of + 1 - rk : rk } } catch (e) { /* an outside ranking must never break the board */ } }
    const t = table?.get(`${row.sport}|${row.k}`); if (!t || t.list.length < 3) return null;
    const x = t.by.get(tm(row.opp)) || t.by.get(tm(row.p.oppName)); if (!x) return null;
    const of = t.list.length;
    return { r: x.r, of, games: x.games, ratio: Math.round(x.ratio * 100) / 100, src: 'board', fav: row.side === 'under' ? of + 1 - x.r : x.r };
  }
  /* what counts as one open line, everywhere a count is shown (the Lab home, the Prop Board, the sport chips, Trend of
     the day): a player market with a number to clear. One rule, so no two places can disagree on how many lines are open. */
  const isLine = p => !!p && p.type !== 'match' && p.line != null && isFinite(p.line);
  // { total, by: { sport: n } } for a list of markets or rows
  function tally(list) { const by = {}; let total = 0; for (const p of list || []) { if (!(p && (p.p ? true : isLine(p)))) continue; by[p.sport] = (by[p.sport] || 0) + 1; total++ } return { total, by } }
  // "vs" at home or when the venue is not known, "@" away (flFmt.matchup, docs/definitions.md)
  const matchup = (team, opp, h) => root.flFmt ? root.flFmt.matchup(team, opp, h) : [team, opp].filter(Boolean).join(h === false ? ' @ ' : ' vs ');
  function rows(markets, o = {}) {
    const rs = (markets || []).filter(isLine).map(rowOf);
    /* one venue per game: two lines of the same game must never read "LAL vs BOS" and "LAL @ BOS". A team's venue known
       from any line of that game fills the lines that lack it; when the providers disagree the venue is not known, so
       every line of that game says "vs" (never a guess). */
    const venue = new Map(), vk = r => `${r.sport}|${tm(r.team)}|${tm(r.opp)}|${r.start || ''}`;
    for (const r of rs) if (r.home != null && r.team && r.opp) { const k = vk(r), v = venue.get(k); venue.set(k, v === undefined || v === r.home ? r.home : null) }
    for (const r of rs) { const v = venue.get(vk(r)); if (v !== undefined && v !== r.home) { r.home = v; r.gameLabel = matchup(r.team, r.opp, v) } }
    const table = oppRanks(rs), ext = o.ext || root.flMatchups?.rank || null;
    for (const r of rs) r.rank = rankFor(r, table, ext);
    return rs;
  }
  const third = r => r && r.of >= 3 ? (r.fav <= Math.ceil(r.of / 3) ? 'soft' : r.fav > r.of - Math.ceil(r.of / 3) ? 'tough' : 'mid') : null;

  /* "Why this lean": plain facts from the same numbers the row shows. tone: 'pos' supports the lean, 'neg' cuts against it */
  function why(row) {
    const out = [], S = row.side === 'under' ? 'Under' : 'Over', add = (t, tone, tip) => out.push({ t, tone, tip }), w = row.w;
    if (w.l10 && w.l10.dec >= MIN_N) add(`${S} in ${w.l10.hit} of last ${w.l10.dec}`, w.l10.rate >= .6 ? 'pos' : w.l10.rate <= .4 ? 'neg' : 'neu', `Last 10 games: ${w.l10.hit} finished ${S.toLowerCase()} ${fmt(row.line)}${w.l10.push ? `, ${w.l10.push} on the line` : ''}.`);
    if (row.avg10 != null && row.n >= MIN_N) { const good = row.side === 'under' ? row.diff < 0 : row.diff > 0;
      add(`Averaging ${fmt(row.avg10)} against a ${fmt(row.line)} line`, row.diff === 0 ? 'neu' : good ? 'pos' : 'neg', `Average of the last ${Math.min(10, row.n)} games.`) }
    if (row.streak >= 3) add(`${S} in ${row.streak} straight`, 'pos', `The last ${row.streak} games all finished ${S.toLowerCase()} ${fmt(row.line)}.`);
    const rk = row.rank, z = third(rk);
    if (rk && z !== 'mid') { const most = rk.r <= rk.of / 2, stat = String(row.label).toLowerCase(), opp = row.opp || 'Tonight’s opponent';
      add(`${opp} allows the ${ord(most ? rk.r : rk.of + 1 - rk.r)} ${most ? 'most' : 'fewest'} ${stat}`, z === 'soft' ? 'pos' : 'neg',
        rk.src === 'dvp' ? `Defense against the position, rank ${rk.r} of ${rk.of}.` : `Rank ${rk.r} of ${rk.of} opponents, from ${rk.games} games by players on tonight’s board, each compared with that player’s own average. Not split by position.`) }
    if (row.move) add(`Line moved ${signed(row.move.d)} since it opened`, row.move.easier > 0 ? 'pos' : 'neg', `Opened at ${fmt(row.move.from)}, now ${fmt(row.move.to)}.`);
    if (w.h2h && w.h2h.dec >= 2) add(`${S} in ${w.h2h.hit} of ${w.h2h.dec} against ${row.opp}`, w.h2h.rate >= .6 ? 'pos' : w.h2h.rate <= .4 ? 'neg' : 'neu', `Every game on record against ${row.opp}${w.h2h.dec < MIN_N ? '. A small sample' : ''}.`);
    if (w.season && w.season.dec >= 10 && w.season.dec > (w.l20?.dec || 0)) add(`${S} in ${pc(w.season.rate)} this season`, w.season.rate >= .55 ? 'pos' : w.season.rate <= .45 ? 'neg' : 'neu', `${w.season.hit} of ${w.season.dec} games this season.`);
    if (row.best && row.best.better) add(`Best line ${fmt(row.best.line)} at ${row.best.books.length} provider${row.best.books.length === 1 ? '' : 's'}`, 'pos', `Other providers post ${fmt(row.line)}.`);
    return out;
  }

  /* ---------- filters, sorts, presets, the address ---------- */
  const DEFAULTS = { sport: 'all', stat: 'all', game: 'all', team: 'all', min: 0, games: 0, side: 'all', conf: 'all', streak: 0, soft: false, q: '', sort: 'edge', dir: 'desc' };
  const PRESETS = [
    ['hot', 'Overs 70%+ L10', 'Overs that hit 70% or more of the last 10, on 10+ games', { side: 'over', min: 70, games: 10, sort: 'l10', dir: 'desc' }],
    ['fade', 'Unders 70%+ L10', 'Unders that hit 70% or more of the last 10, on 10+ games', { side: 'under', min: 70, games: 10, sort: 'l10', dir: 'desc' }],
    ['streaks', 'Long streaks', '5 or more games in a row on our pick’s side', { streak: 5, sort: 'streak', dir: 'desc' }],
    ['soft', 'Soft matchups', 'Opponents in the friendliest third for the stat', { soft: true, sort: 'rank', dir: 'asc' }],
  ];
  /* sport, stat, game, team and side take one value or several, comma separated (sport=nba,nhl): any of them matches.
     'all' (or nothing) matches every row. -> the chosen values as a list, or null for all */
  const pick = v => { if (v == null || v === '' || v === 'all') return null; const xs = String(v).split(',').map(x => x.trim()).filter(Boolean); return xs.length ? xs : null };
  const any = (v, x) => { const xs = pick(v); return !xs || xs.includes(String(x)) };
  function filter(rs, f) {
    f = { ...DEFAULTS, ...f }; const q = tm(f.q), min = (+f.min || 0) / 100;
    return rs.filter(r => any(f.sport, r.sport) && any(f.stat, r.k) && any(f.game, r.game) && any(f.team, r.team)
      && any(f.side, r.side) && (f.conf === 'all' || r.lean.conf === f.conf) && r.n >= (+f.games || 0)
      && (!min || (r.w.l10 && r.w.l10.dec >= MIN_N && r.w.l10.rate >= min - 1e-9)) && r.streak >= (+f.streak || 0)
      && (!f.soft || third(r.rank) === 'soft') && (!q || tm(`${r.name} ${r.team} ${r.opp} ${r.label}`).includes(q)));
  }
  const rate = w => w && w.dec >= MIN_N ? w.rate : w && w.dec ? w.rate - 2 : null;   // thin samples sort below any shown rate
  const CONF_N = { High: 3, Medium: 2, Low: 1 };
  const KEY = { player: r => r.name.toLowerCase(), prop: r => `${r.label} ${r.line}`.toLowerCase(), line: r => r.line, l5: r => rate(r.w.l5), l10: r => rate(r.w.l10), l20: r => rate(r.w.l20),
    season: r => rate(r.w.season), h2h: r => rate(r.w.h2h), avg: r => r.diff == null ? null : r.side === 'under' ? -r.diff : r.diff, streak: r => r.streak, rank: r => r.rank?.fav ?? null,
    lean: r => r.lean.chance, conf: r => CONF_N[r.lean.conf] || null, team: r => String(r.team || '').toLowerCase() || null, opp: r => String(r.opp || '').toLowerCase() || null,
    stat: r => `${String(r.label || r.k).toLowerCase()} ${r.side}`, fav: r => r.fav ? 1 : 0, best: r => r.best ? (r.side === 'under' ? r.best.line - r.line : r.line - r.best.line) : null, start: r => r.start, games: r => r.n, edge: r => r.edgeM, medge: r => r.lean.edge, mix: r => rate(r.w.l10),
    grade: r => r.grade ? r.grade.score : null, spec: r => r.spec ?? null, high: r => r.last10.length ? Math.max(...r.last10) : null, low: r => r.last10.length ? Math.min(...r.last10) : null };
  const SORT_DIR = { player: 'asc', prop: 'asc', line: 'asc', rank: 'asc', start: 'asc', team: 'asc', opp: 'asc', stat: 'asc' };
  /* the default order, "Best mix": the best last-10 hit rates, at most 2 lines a player, and the same prop (say Under 0.5
     goals) never twice in a row while another is within the next 8. Hit rate, or any column, shows every line. */
  const PER = 2;
  function mix(rs) {
    const seen = new Map(), pool = [], kind = r => `${r.sport}|${r.k}|${r.side}`;
    for (const r of sort(rs, 'l10', 'desc')) { const k = `${r.sport}|${r.name}`, c = seen.get(k) || 0; if (c >= PER) continue; seen.set(k, c + 1); pool.push(r) }
    const out = [];
    while (pool.length) {
      const last = out.length ? kind(out[out.length - 1]) : null; let j = 0;
      if (last && kind(pool[0]) === last) { const x = pool.slice(0, 8).findIndex(r => kind(r) !== last); if (x > 0) j = x }
      out.push(pool.splice(j, 1)[0]);
    }
    return out;
  }
  function sort(rs, key = 'l10', dir) {
    if (key === 'mix') return mix(rs);
    const get = KEY[key] || KEY.l10, d = (dir || (SORT_DIR[key] || 'desc')) === 'asc' ? 1 : -1;
    // Edge, biggest first: labcore's edgeCmp, the one Home's Top plays uses too (no market price last, by the shrunk rate)
    /* Edge (docs/definitions.md): the Model estimate minus the market's, in whole points (edge.js, flMarket.edge). The one
       ranking Home's Top plays, the Lab's Biggest edges and the board's "Edge" sort share, so their order is the same:
       biggest first, ties to the higher Model estimate, then the last-10 rate; lines with no two-sided price last. */
    if (key === 'medge') return rs.map((r, i) => [r, i]).sort((a, b) => { const x = a[0].lean.edge, y = b[0].lean.edge;
      if (x == null || y == null) return (x == null) - (y == null) || a[1] - b[1];
      return (y - x) * -d || (b[0].lean.chance ?? 0) - (a[0].lean.chance ?? 0) || (rate(b[0].w.l10) ?? -9) - (rate(a[0].w.l10) ?? -9) || a[1] - b[1] }).map(x => x[0]);
    if (key === 'edge' && d < 0 && LC()?.edgeCmp) return rs.map((r, i) => [r, i]).sort((a, b) => LC().edgeCmp(a[0], b[0]) || (rate(b[0].w.l10) ?? -9) - (rate(a[0].w.l10) ?? -9) || a[1] - b[1]).map(x => x[0]);
    return rs.map((r, i) => [r, get(r), i]).sort((a, b) => {
      if (a[1] == null && b[1] == null) return key === 'edge' ? ((b[0].adj10?.rate ?? -1) - (a[0].adj10?.rate ?? -1)) || a[2] - b[2] : a[2] - b[2];   // no market price: the shrunk rate decides
      if (a[1] == null) return 1; if (b[1] == null) return -1;   // empty values last, either way
      return (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) * d || (rate(b[0].w.l10) ?? -9) - (rate(a[0].w.l10) ?? -9) || a[2] - b[2];
    }).map(x => x[0]);
  }
  const LIST = new Set(['sport', 'stat', 'game', 'team', 'side']);   // the filters that take several values
  function encode(f) {
    const q = new URLSearchParams();
    for (const [k, d] of Object.entries(DEFAULTS)) { const v = f[k]; if (v == null || v === d || String(v) === String(d)) continue; q.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v)) }
    return q.toString();
  }
  function decode(qs) {
    const q = new URLSearchParams(qs || ''), f = { ...DEFAULTS };
    // older Prop explorer links quoted their strings (stat="pts"): the quotes are dropped
    for (const [k, d] of Object.entries(DEFAULTS)) { if (!q.has(k)) continue; const v = q.get(k).replace(/^"(.*)"$/, '$1');
      f[k] = typeof d === 'number' ? (isFinite(+v) ? +v : d) : typeof d === 'boolean' ? v === '1' || v === 'true' : v.slice(0, LIST.has(k) ? 400 : 60) }
    if (!(f.sort in KEY)) f.sort = DEFAULTS.sort; if (f.dir !== 'asc' && f.dir !== 'desc') f.dir = DEFAULTS.dir;
    if (q.has('preset')) { const p = PRESETS.find(x => x[0] === q.get('preset')); if (p) Object.assign(f, p[3]) }
    return f;
  }
  const presetOf = f => (PRESETS.find(([, , , s]) => Object.entries({ ...DEFAULTS, ...s }).every(([k, v]) => k === 'q' || k === 'sport' || k === 'stat' || k === 'game' || String(f[k]) === String(v))) || [])[0] || null;

  /* tonight's hottest: the best last-10 hit rates on 8 or more decided games, one card per player */
  function hottest(rs, n = 6) {
    const seen = new Set(), out = [];
    for (const r of sort(rs.filter(r => r.w.l10 && r.w.l10.dec >= 8 && r.n >= 8), 'l10', 'desc')) {
      const k = `${r.sport}|${r.name}`; if (seen.has(k)) continue; seen.add(k); out.push(r); if (out.length >= n) break;
    }
    return out;
  }

  /* the last games as small bars against the line: green finished on the side, red did not, grey on the line.
     values oldest first. -> an SVG string with its own text alternative */
  function spark(values, line, side, o = {}) {
    const vs = (values || []).filter(v => v != null && isFinite(v)); if (!vs.length) return '';
    const W = o.w || 84, H = o.h || 24, gap = 2, n = Math.max(vs.length, o.slots || 10), bw = (W - gap * (n - 1)) / n, top = Math.max(...vs, line) * 1.12 || 1;
    const y = v => H - Math.max(1.5, (v / top) * H), ly = Math.round(y(line)) + .5, over = side !== 'under';
    const hits = vs.filter(v => over ? v > line : v < line).length;
    const label = o.label || `Last ${vs.length}: ${vs.join(', ')} against a ${fmt(line)} line; ${hits} ${over ? 'over' : 'under'}`;
    const bars = vs.map((v, i) => { const cls = v === line ? 'sp-p' : (over ? v > line : v < line) ? 'sp-h' : 'sp-m', x = (n - vs.length + i) * (bw + gap), yy = y(v);
      return `<rect class="${cls}" x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - yy).toFixed(1)}" rx="${Math.min(2, bw / 3).toFixed(1)}"/>` }).join('');
    return `<svg class="fl-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label.replace(/"/g, '&quot;')}">${bars}<line class="sp-l" x1="0" x2="${W}" y1="${ly}" y2="${ly}"/></svg>`;
  }

  const api = { MIN_N, isLine, pick, LIST, SORT_DIR, tally, DEFAULTS, PRESETS, streak, best, rowOf, rows, oppRanks, third, why, filter, sort, mix, PER, encode, decode, presetOf, hottest, spark, fmt, pc, ord, signed, confOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.flBoardCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
