/* Floodlight · the Lab's trend maths: Trend Finder, Streaks, Matchups (defense vs position) and the splits module.
   Pure functions over the research pool (/api/lab/pool, labtrends.py): today's players with posted lines, their
   recent game logs and lines. Nothing here fetches, estimates or invents a number: every figure is a count of games
   that happened, and every result carries the n it rests on. A figure on fewer than MIN_N (5) games is not shown.
     flTrend.parse(pool)                 -> { sport, cols, labels, players: [{ name, team, opp, pos, grp, lines, games }] }
     flTrend.games(p, k)                 -> the player's games that have stat k: [{ t, date, opp, home, res, min, rest, prev, v }]
     flTrend.narrow(games, f, ctx)       -> the games that pass the filters (venue, vs, rest, after, minutes, teammate)
     flTrend.find(model, q)              -> Trend Finder results, ranked
     flTrend.streaks(model, o)           -> active over/under runs against tonight's line, longest first
     flTrend.dvp(model, k, o)            -> defense vs position: { groups, teams: [{ team, cells: { grp: cell } }] }
     flTrend.split(games, line, side, o) -> the splits module's rows
     flTrend.toQuery / fromQuery         -> a query <-> its shareable address
   games are newest first everywhere, as the rest of the Lab keeps them. */
(function (root) {
  const DAY = 864e5, MIN_N = 5;
  const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  const r1 = v => v == null ? null : Math.round(v * 10) / 10;
  const nm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const dayKey = t => { const d = new Date(t); return isNaN(d) ? '' : `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}` };

  /* positions, grouped so a cell has enough games: guards, forwards, centres; QB/RB/WR/TE; centres, wings, defence, goalies;
     pitchers and hitters. Soccer has no position on the record, so one group. */
  const GROUPS = {
    nba: [['G', 'Guards', /^(PG|SG|G)$/], ['F', 'Forwards', /^(SF|PF|F|GF|FC)$/], ['C', 'Centers', /^C$/]],
    nfl: [['QB', 'Quarterbacks', /^QB$/], ['RB', 'Running backs', /^(RB|FB|HB)$/], ['WR', 'Wide receivers', /^WR$/], ['TE', 'Tight ends', /^TE$/]],
    nhl: [['C', 'Centers', /^C$/], ['W', 'Wingers', /^(LW|RW|W|F)$/], ['D', 'Defensemen', /^D$/], ['G', 'Goalies', /^G$/]],
    mlb: [['P', 'Pitchers', /^(P|SP|RP)$/], ['H', 'Hitters', /^(?!P$|SP$|RP$).+/]],
    soccer: [['ALL', 'All players', /.*/]],
  };
  GROUPS.wnba = GROUPS.nba;
  const groups = sport => GROUPS[sport] || [['ALL', 'All players', /.*/]];
  const grpOf = (sport, pos) => { const p = String(pos || '').toUpperCase().trim(); if (sport === 'soccer') return 'ALL'; if (!p) return ''; return (groups(sport).find(g => g[2].test(p)) || [''])[0] };

  /* ---------- the pool ---------- */
  function parse(pool) {
    const cols = pool?.cols || [], sport = pool?.sport || '';
    const players = (pool?.players || []).map(p => {
      const rows = (p.g || []).map(r => { const t = Date.parse(r[0]); const v = {}; cols.forEach((k, i) => { const x = r[5 + i]; if (x != null) v[k] = +x }); return { t, date: r[0], opp: r[1] || '', home: r[2] == null ? null : !!r[2], res: r[3] || '', min: r[4], v } })
        .filter(g => !isNaN(g.t)).sort((a, b) => b.t - a.t);
      // rest days before each game and the game before it (the player's previous appearance)
      rows.forEach((g, i) => { const o = rows[i + 1]; g.prev = o || null; g.rest = o ? Math.max(0, Math.round((g.t - o.t) / DAY) - 1) : null });
      return { name: p.name, team: p.team || '', teamName: p.teamName || '', opp: p.opp || '', pos: p.pos || '', grp: grpOf(sport, p.pos), photo: p.photo || '', fid: p.fid || '',
        start: p.start ? p.start * 1000 : null, lines: (p.lines || []).map(l => ({ ...l, open: !!(l.open || (pool.slate && l.slate)), start: l.start ? l.start * 1000 : null })), all: rows };
    });
    return { sport, cols, labels: pool?.labels || {}, prior: pool?.prior || {}, players, at: pool?.at ? pool.at * 1000 : null, slate: pool?.slate || null, partial: pool?.partial || null, stale: !!pool?.stale,
      next: Object.fromEntries(Object.entries(pool?.next || {}).map(([t, x]) => [String(t).toUpperCase(), { start: x.start * 1000, opp: x.opp || '', home: !!x.home }])) };   // slate: no lines open, so the last slate's lines stand in (its date); next: each team's next game on the schedule (ms); stale: the server's kept answer while it reads a fresh one
  }
  // the games that recorded stat k, each with v as that number (the splits module and the kit chart read { v, opp, home, date, min })
  const games = (p, k) => (p?.all || []).filter(g => g.v[k] != null).map(g => ({ ...g, v: g.v[k], oppAbbr: g.opp }));
  const openLine = (p, k) => (p.lines || []).find(l => l.k === k && l.open) || null;
  // this season: back to the first break of more than 90 days (the off-season)
  function season(gs) { for (let i = 0; i + 1 < gs.length; i++) if (gs[i].t - gs[i + 1].t > 90 * DAY) return gs.slice(0, i + 1); return gs }

  /* ---------- filters ---------- */
  /* f: { venue: 'home'|'away', vs: team or 'tonight', rest: '0'|'1'|'2+', after: 'W'|'L', min: minutes, mate: name, mateMode: 'with'|'without' }
     ctx: { tonight: the player's opponent tonight, mateGames: the teammate's games (for with/without), defs: the set of teams f.def keeps }
     f.def: 'soft' | 'tough' keeps the games against the defenses that allow the most (soft) or the least (tough) of the stat
     to the player's position (defTeams) */
  function mateOk(g, mg) {
    if (!mg) return null;
    const oldest = mg.length ? mg[mg.length - 1].t : Infinity;
    if (g.t < oldest - DAY) return null;   // before the teammate's record starts: can't tell
    return mg.some(m => dayKey(m.t) === dayKey(g.t) && m.opp === g.opp);
  }
  function narrow(gs, f = {}, ctx = {}) {
    return gs.filter(g => {
      if (f.venue === 'home' && g.home !== true) return false;
      if (f.venue === 'away' && g.home !== false) return false;
      if (f.vs) { const o = f.vs === 'tonight' ? ctx.tonight : f.vs; if (!o || g.opp !== o) return false }
      if (f.rest) { if (g.rest == null || g.rest > 30) return false; if (f.rest === '0' && g.rest !== 0) return false; if (f.rest === '1' && g.rest !== 1) return false; if (f.rest === '2+' && g.rest < 2) return false }
      if (f.after) { if (!g.prev || !g.prev.res || (g.rest != null && g.rest > 30)) return false; if (g.prev.res !== f.after) return false }
      if (f.min) { if (g.min == null || g.min < +f.min) return false }
      if (f.mate && ctx.mateGames) { const ok = mateOk(g, ctx.mateGames); if (ok == null) return false; if ((f.mateMode === 'without') === ok) return false }
      if (f.def && ctx.defs) { if (!ctx.defs.has(g.opp)) return false }
      return true;
    });
  }
  const hasMinutes = model => model.players.some(p => p.all.some(g => g.min != null));
  const hasResults = model => model.players.some(p => p.all.some(g => g.res));

  /* ---------- a record against a line ---------- */
  function record(gs, line, side = 'over') {
    const over = side !== 'under', push = gs.filter(g => g.v === line).length, hit = gs.filter(g => over ? g.v > line : g.v < line).length, dec = gs.length - push;
    const avg = mean(gs.map(g => g.v));
    return { n: gs.length, hit, push, dec, rate: dec ? hit / dec : null, avg: r1(avg), diff: avg == null ? null : r1(over ? avg - line : line - avg) };
  }

  /* ---------- Trend Finder ----------
     q: { stat, side: 'over'|'under', need, of, line: 'posted' | number, who: 'all' | group | team, venue, vs, rest, after, min, mate, mateMode, minN }
     "Players who went OVER their line in 8 of their last 10 games": the last `of` games that pass the filters, a hit is
     a game over the line, a push sits out. A match needs need/of of the decided games and at least MIN_N games. */
  function find(model, q) {
    const out = [], k = q.stat, of = Math.max(1, +q.of || 10), need = Math.min(of, Math.max(1, +q.need || Math.ceil(of * .7))), side = q.side === 'under' ? 'under' : 'over';
    const minN = Math.max(MIN_N, +q.minN || 0), custom = q.line !== 'posted' && q.line != null && q.line !== '' && isFinite(+q.line);
    let considered = 0;
    for (const p of model.players) {
      if (q.who && q.who !== 'all' && p.grp !== q.who && p.team !== q.who) continue;
      const ln = openLine(p, k); if (!custom && !ln) continue;
      const line = custom ? +q.line : +ln.line;
      const all = games(p, k); if (!all.length) continue;
      considered++;
      let mateGames = null;
      if (q.mate) { const m = model.players.find(x => nm(x.name) === nm(q.mate)); if (!m || m.team !== p.team || nm(m.name) === nm(p.name)) continue; mateGames = m.all }
      const defs = q.def ? defTeams(model, k, p.grp, q.def) : null; if (q.def && !defs) continue;
      const pass = narrow(all, q, { tonight: p.opp, mateGames, defs }), win = pass.slice(0, of), rec = record(win, line, side);
      if (rec.n < minN || rec.rate == null || rec.rate < need / of - 1e-9) continue;
      out.push({ p, k, line, side, posted: !!ln && !custom, lineInfo: ln, ...rec, short: rec.n < of, games: win, l10: all.slice(0, 10) });
    }
    out.sort((a, b) => b.rate - a.rate || b.n - a.n || (b.diff ?? 0) - (a.diff ?? 0) || a.p.name.localeCompare(b.p.name));
    out.considered = considered;
    return out;
  }

  /* the trend in one sentence: "Over 24.5 points in 8 of the last 10 home games after a loss" */
  function sentence(r, label, q = {}) {
    const word = r.side === 'under' ? 'Under' : 'Over', fl = v => Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
    const bits = [q.venue === 'home' ? 'home' : q.venue === 'away' ? 'road' : ''].filter(Boolean).join(' ');
    const tail = [q.vs === 'tonight' ? `against ${r.p?.opp || 'tonight’s opponent'}` : q.vs ? `against ${q.vs}` : '', q.rest === '0' ? 'on a back-to-back' : q.rest === '1' ? 'on 1 day of rest' : q.rest === '2+' ? 'on 2+ days of rest' : '',
      q.after === 'L' ? 'after a loss' : q.after === 'W' ? 'after a win' : '', q.min ? `with ${q.min}+ minutes` : '', q.mate ? `${q.mateMode === 'with' ? 'with' : 'without'} ${q.mate}` : '', q.def === 'soft' ? 'against soft defenses' : q.def === 'tough' ? 'against tough defenses' : ''].filter(Boolean).join(', ');
    return `${word} ${fl(r.line)} ${String(label || '').toLowerCase()} in ${r.hit} of the last ${r.dec}${bits ? ' ' + bits : ''} ${r.dec === 1 ? 'game' : 'games'}${tail ? ' ' + tail : ''}`;
  }

  /* the "why this trend" line: the trend in short, plus the one split from this season that backs it most, when that
     split has 5+ decided games and clears at least 60% (and close to the trend's own rate). Splits the query already
     narrows by are skipped. "Over 24.5 points in 8 of last 10, 5 of 5 at home"
     -> { text, main, extra: { key, label, hit, dec, rate } | null } */
  function why(r, label, q = {}, model = null) {
    const word = r.side === 'under' ? 'Under' : 'Over', fl = v => Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
    const main = sentence(r, label, q).replace(' of the last ', ' of last ').replace(/ of last (\d+) games?$/, ' of last $1');
    const gs = season(games(r.p, r.k)), cand = [];
    const add = (key, lbl, list) => { const x = record(list, r.line, r.side); if (x.dec >= MIN_N && x.rate != null) cand.push({ key, label: lbl, hit: x.hit, dec: x.dec, rate: x.rate }) };
    if (!q.venue) { add('home', 'at home', gs.filter(g => g.home === true)); add('away', 'on the road', gs.filter(g => g.home === false)) }
    if (!q.vs && r.p.opp) add('opp', `vs ${r.p.opp}`, gs.filter(g => g.opp === r.p.opp));
    const last = gs[0];
    if (!q.rest && r.p.start && last) { const rest = Math.max(0, Math.round((r.p.start - last.t) / DAY) - 1);
      if (rest <= 30) { const b = rest === 0 ? ['0', 'on back-to-backs', g => g.rest === 0] : rest === 1 ? ['1', 'on 1 day of rest', g => g.rest === 1] : ['2+', 'on 2+ days of rest', g => g.rest != null && g.rest >= 2 && g.rest <= 30];
        add('rest' + b[0], b[1], gs.filter(b[2])) } }
    if (!q.def && model && r.p.opp) for (const w of ['soft', 'tough']) { const d = defTeams(model, r.k, r.p.grp, w); if (d && d.has(r.p.opp)) add(w, `vs ${w} defenses`, gs.filter(g => d.has(g.opp))) }
    const floor = Math.max(.6, (r.rate ?? 0) - .1);
    const extra = cand.filter(c => c.rate >= floor).sort((a, b) => b.rate - a.rate || b.dec - a.dec)[0] || null;
    return { main, extra, text: extra ? `${main}, ${extra.hit} of ${extra.dec} ${extra.label}` : main };
  }
  /* ---------- the model's edge (PR 198, propprior.py) ----------
     A hit rate shrunk toward the stat's own prior, so 10 of 10 is never read as certain: (hits + k·m) / (decided + k),
     m = how often that side clears for this stat across every player's box scores, k = the prior's weight in games.
     Edge = that shrunk rate minus the market's no-vig chance for the side at the same line, in points. No price (a line
     no book prices both ways, or a line the reader typed): no edge, never a guess. */
  function shrink(model, k, side, rec) {
    const pr = model?.prior?.[k], m = pr?.[side === 'under' ? 'under' : 'over'], kk = +pr?.k;
    if (!rec || !rec.dec || m == null || !(kk > 0)) return null;
    return { rate: (rec.hit + kk * m) / (rec.dec + kk), m, k: kk, fitted: !!pr.fitted, hit: rec.hit, dec: rec.dec };
  }
  // r: a Trend Finder row ({ k, side, line, hit, dec, lineInfo, posted }) or a streak ({ ..., l10 }): the record it ranks on
  function edge(model, r) {
    const rec = 'posted' in r ? r : r.l10, adj = shrink(model, r.k, r.side, rec);
    const po = r.lineInfo?.pOver, priced = po != null && isFinite(+po) && r.posted !== false && +r.lineInfo.line === +r.line;
    const mkt = priced ? (r.side === 'under' ? 1 - +po : +po) : null;
    return { adj, mkt, pts: adj && mkt != null ? Math.round((adj.rate - mkt) * 1000) / 10 : null, n: rec?.dec ?? 0 };
  }

  /* Trend Finder's order: edge (default: shrunk rate minus the market, unpriced rows after by shrunk rate), hit rate,
     sample size, or avg (the average's margin over the line on the chosen side) */
  const SORTS = ['edge', 'rate', 'n', 'avg'];
  function sortRows(out, by = 'edge', model = null) {
    const name = (a, b) => a.p.name.localeCompare(b.p.name), d = x => x.diff ?? -Infinity;
    const E = new Map(out.map(r => [r, r.edge || edge(model, r)])), ep = r => E.get(r).pts ?? -Infinity, sr = r => E.get(r).adj?.rate ?? r.rate ?? -1;
    const f = by === 'n' ? (a, b) => b.dec - a.dec || b.rate - a.rate || name(a, b)
      : by === 'avg' ? (a, b) => d(b) - d(a) || b.rate - a.rate || name(a, b)
      : by === 'rate' ? (a, b) => b.rate - a.rate || b.n - a.n || d(b) - d(a) || name(a, b)
      : (a, b) => ep(b) - ep(a) || sr(b) - sr(a) || b.dec - a.dec || name(a, b);
    out.forEach(r => { r.edge = E.get(r) });
    const s = out.slice().sort(f); s.considered = out.considered; return s;
  }

  /* ---------- Streaks: active runs against tonight's open line ---------- */
  function streak(gs, line) {
    if (!gs.length || gs[0].v === line) return null;
    const over = gs[0].v > line; let n = 0;
    for (const g of gs) { if (g.v === line || (g.v > line) !== over) break; n++ }
    return { n, side: over ? 'over' : 'under' };
  }
  /* o: { min: shortest run shown, side, stat, who } -> [{ p, k, line, n, side, l10: record, games }] longest first */
  function streaks(model, o = {}) {
    // o.win (5, 10 or 20): the window each row's hit rate is counted over (hr); o.rate: keep rows whose rate there is at
    // least this share (0.6 = 60%), counted only with 5 or more decided games in the window
    const out = [], min = Math.max(2, +o.min || 3), win = [5, 10, 20].includes(+o.win) ? +o.win : 10, rate = +o.rate || 0;
    for (const p of model.players) {
      if (o.who && o.who !== 'all' && p.grp !== o.who && p.team !== o.who) continue;
      for (const l of p.lines || []) {
        if (!l.open || (o.stat && o.stat !== 'all' && l.k !== o.stat)) continue;
        const gs = games(p, l.k), s = streak(gs, +l.line); if (!s || s.n < min) continue;
        if (o.side && o.side !== 'all' && s.side !== o.side) continue;
        const hr = record(gs.slice(0, win), +l.line, s.side); if (rate && !(hr.dec >= MIN_N && hr.rate >= rate - 1e-9)) continue;
        out.push({ p, k: l.k, line: +l.line, lineInfo: l, ...s, l10: record(gs.slice(0, 10), +l.line, s.side), hr: { ...hr, win }, total: gs.length, games: gs.slice(0, Math.max(12, s.n + 2)) });
      }
    }
    return out.sort((a, b) => b.n - a.n || (b.l10.rate ?? 0) - (a.l10.rate ?? 0) || a.p.name.localeCompare(b.p.name));
  }

  /* variety for a ranked list: at most `per` rows per player (the strongest kept), and inside each run of equal strength
     (o.key, default the run length n) the stats take turns, with "never above 0" rows (under 0.5, every game 0) last.
     -> { rows, hidden } where hidden counts the rows dropped by the per-player cap */
  const floor0 = r => r.side === 'under' && +r.line <= .5 && (r.games || []).length > 0 && r.games.every(g => +g.v === 0);
  function vary(rows, o = {}) {
    const per = o.per || 2, key = o.key || (r => r.n), seen = new Map(), kept = [];
    let hidden = 0;
    for (const r of rows) { const c = seen.get(r.p.name) || 0; if (c >= per) { hidden++; continue } seen.set(r.p.name, c + 1); kept.push(r) }
    const out = [];
    for (let i = 0; i < kept.length;) {
      let j = i; while (j < kept.length && key(kept[j]) === key(kept[i])) j++;
      const grp = kept.slice(i, j), plain = grp.filter(r => !floor0(r)), low = grp.filter(floor0), byK = new Map();
      for (const r of plain) { if (!byK.has(r.k)) byK.set(r.k, []); byK.get(r.k).push(r) }
      const qs = [...byK.values()]; while (qs.some(q => q.length)) for (const q of qs) if (q.length) out.push(q.shift());
      out.push(...low); i = j;
    }
    return { rows: out, hidden };
  }

  /* ---------- Splits: one plain line per card ----------
     takeaway(kind, rows, stat) -> { text, tone: 'up'|'dn'|'' } from the card's own rows ([label, record] pairs), never
     beyond them: two averages are "about the same" unless they differ by at least 10% of the larger one (and by 0.1).
     Every line ends with the games each side rests on, n = a/b. Under MIN_N games on a side, it says so instead. */
  function takeaway(kind, rows, stat) {
    const fl = v => Number.isInteger(+v) ? String(+v) : (+v).toFixed(1), st = String(stat || '').toLowerCase();
    const ok = (rows || []).filter(([, r]) => r && r.n >= MIN_N && r.avg != null), nn = xs => 'n = ' + xs.map(([, r]) => r ? r.n : 0).join('/');
    const apart = (a, b) => Math.abs(a - b) >= Math.max(.1, Math.max(Math.abs(a), Math.abs(b)) * .1);
    if (!rows || !rows.length) return null;
    if (ok.length < 2) return { text: `Too few games to compare yet: ${nn(rows)} (${MIN_N} each needed).`, tone: '' };
    if (kind === 'rest') {
      const hi = ok.reduce((x, y) => y[1].avg > x[1].avg ? y : x), lo = ok.reduce((x, y) => y[1].avg < x[1].avg ? y : x);
      const name = l => l === 'Back-to-back' ? 'on a back-to-back' : l === '1 day' ? 'on 1 day of rest' : `on ${l} of rest`;
      if (!apart(hi[1].avg, lo[1].avg)) return { text: `Rest makes little difference: ${fl(lo[1].avg)} to ${fl(hi[1].avg)} ${st}, ${nn(ok)}.`, tone: '' };
      return { text: `Best ${name(hi[0])}: ${fl(hi[1].avg)} vs ${fl(lo[1].avg)} ${st} ${name(lo[0])}, n = ${hi[1].n}/${lo[1].n}.`, tone: '' };
    }
    const [[, a], [, b]] = ok, n2 = `n = ${a.n}/${b.n}`, vs = `${fl(a.avg)} vs ${fl(b.avg)} ${st}`;
    const same = !apart(a.avg, b.avg), more = a.avg > b.avg;
    if (kind === 'form') return same ? { text: `In line with the season: ${fl(a.avg)} ${st} in the last 5 vs ${fl(b.avg)}, ${n2}.`, tone: '' }
      : { text: `${more ? 'Up' : 'Down'} lately: ${fl(a.avg)} ${st} in the last 5 vs ${fl(b.avg)} this season, ${n2}.`, tone: more ? 'up' : 'dn' };
    if (kind === 'venue') return same ? { text: `About the same home and away: ${vs}, ${n2}.`, tone: '' }
      : { text: `More ${st} ${more ? 'at home' : 'on the road'}: ${more ? vs : `${fl(b.avg)} vs ${fl(a.avg)} ${st}`}, ${more ? n2 : `n = ${b.n}/${a.n}`}.`, tone: '' };
    if (kind === 'def') return same ? { text: `About the same against tough and soft defenses: ${vs}, ${n2}.`, tone: '' }
      : more ? { text: `More ${st} against tough defenses than soft ones: ${vs}, ${n2}.`, tone: '' }
        : { text: `More ${st} against soft defenses: ${fl(b.avg)} vs ${fl(a.avg)} ${st} against tough ones, n = ${b.n}/${a.n}.`, tone: '' };
    return null;
  }

  /* ---------- Matchups: defense vs position ----------
     For one stat, every game this season of every pooled player in a position group, against the team they faced.
     A cell is that team against that group: the average the group put up, and the average against each player's own
     season average (so a cell full of stars isn't mistaken for a soft defense). Ranked 1 = allows the most above
     average. Cells on fewer than MIN_N games have no value and no rank. */
  /* o.last: only each defense's last N games (distinct days a pooled player faced it), e.g. 10; default this season */
  function dvp(model, k, o = {}) {
    const gl = groups(model.sport), cells = new Map(), teamsSeen = new Set(), last = +o.last || 0;
    const put = (team, grp, v, d, who, day) => { const key = team + '|' + grp; let c = cells.get(key); if (!c) cells.set(key, c = { team, grp, vals: [], diffs: [], who: new Set(), days: new Set() }); c.vals.push(v); c.diffs.push(d); c.who.add(who); c.days.add(day) };
    let keep = null;
    if (last) { const byOpp = new Map();
      for (const p of model.players) for (const g of season(games(p, k))) if (g.opp) { let m = byOpp.get(g.opp); if (!m) byOpp.set(g.opp, m = new Map()); m.set(dayKey(g.t), g.t) }
      keep = new Map([...byOpp].map(([opp, m]) => [opp, new Set([...m].sort((a, b) => b[1] - a[1]).slice(0, last).map(x => x[0]))])) }
    for (const p of model.players) {
      const gs = season(games(p, k)); if (gs.length < 3) continue;
      const grp = p.grp; if (!grp) continue;
      const avg = mean(gs.map(g => g.v));
      for (const g of gs) { if (!g.opp) continue; const day = dayKey(g.t); if (keep && !keep.get(g.opp)?.has(day)) continue;
        teamsSeen.add(g.opp); put(g.opp, grp, g.v, g.v - avg, p.name, day); put(g.opp, '*', g.v, g.v - avg, p.name, day) }
    }
    const grps = [...gl.map(g => g[0]), '*'];
    const teams = [...teamsSeen].map(team => ({ team, cells: {} }));
    for (const gk of grps) {
      const list = teams.map(t => { const c = cells.get(t.team + '|' + gk); if (!c) return null; const n = c.vals.length;
        const cell = { n, games: c.days.size, players: c.who.size, avg: n >= MIN_N ? r1(mean(c.vals)) : null, diff: n >= MIN_N ? r1(mean(c.diffs)) : null, rank: null }; t.cells[gk] = cell; return n >= MIN_N ? cell : null }).filter(Boolean);
      list.sort((a, b) => b.diff - a.diff || b.n - a.n).forEach((c, i) => { c.rank = i + 1; c.of = list.length });
    }
    const tonight = new Set(model.players.map(p => p.opp).concat(model.players.map(p => p.team)).filter(Boolean));
    teams.sort((a, b) => (a.cells['*']?.rank ?? 999) - (b.cells['*']?.rank ?? 999) || a.team.localeCompare(b.team));
    return { k, last, groups: gl.map(g => ({ key: g[0], label: g[1] })), teams, tonight };
  }
  // the props tonight a matchup cell touches: pooled players in that group whose opponent tonight is that team, with an open line on k
  function affected(model, team, grp, k) {
    return model.players.filter(p => p.opp === team && (grp === '*' || p.grp === grp)).map(p => { const l = openLine(p, k); if (!l) return null;
      const gs = games(p, k); return { p, k, line: +l.line, lineInfo: l, l10: record(gs.slice(0, 10), +l.line, 'over'), games: gs.slice(0, 10) } }).filter(Boolean);
  }
  // a short word for a rank: "3rd-most"
  const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) };

  /* ---------- the splits module ----------
     games: newest first { v, home, opp|oppAbbr, t|date, rest?, min }. o: { opp, mate: { name, games } }
     -> [{ tab, rows: [{ key, label, n, hit, dec, rate, avg, diff, hidden }] }] Every row says n; under MIN_N the rate is hidden. */
  function split(gs, line, side = 'over', o = {}) {
    gs = (gs || []).filter(g => g && g.v != null && isFinite(g.v)).map(g => ({ ...g, t: g.t ?? Date.parse(g.date), opp: g.opp && g.opp.length <= 5 ? g.opp : (g.oppAbbr || g.opp || '') }));
    gs.sort((a, b) => b.t - a.t);
    gs.forEach((g, i) => { if (g.rest == null) { const p = gs[i + 1]; g.rest = p ? Math.max(0, Math.round((g.t - p.t) / DAY) - 1) : null } });
    const row = (key, label, xs) => { const r = record(xs, line, side); return { key, label, ...r, hidden: r.n < MIN_N } };
    const tabs = [];
    tabs.push({ tab: 'recent', label: 'Recent', rows: [row('l5', 'Last 5', gs.slice(0, 5)), row('l10', 'Last 10', gs.slice(0, 10)), row('l20', 'Last 20', gs.slice(0, 20)), row('season', 'This season', season(gs))] });
    tabs.push({ tab: 'venue', label: 'Home and away', rows: [row('home', 'Home', gs.filter(g => g.home === true)), row('away', 'Away', gs.filter(g => g.home === false))] });
    const opp = o.opp || o.oppAbbr || '';
    tabs.push({ tab: 'opp', label: opp ? `vs ${opp}` : 'vs opponent', rows: opp ? [row('opp', `Against ${opp}`, gs.filter(g => g.opp === opp || nm(g.opp) === nm(opp)))] : [] , none: opp ? '' : 'No opponent tonight to compare against.' });
    const rs = gs.filter(g => g.rest != null && g.rest <= 30);
    tabs.push({ tab: 'rest', label: 'By rest', rows: [row('r0', 'Back-to-back', rs.filter(g => g.rest === 0)), row('r1', '1 day of rest', rs.filter(g => g.rest === 1)), row('r2', '2 or more days', rs.filter(g => g.rest >= 2))] });
    if (o.mate?.games?.length) {
      const mg = o.mate.games.map(g => ({ ...g, t: g.t ?? Date.parse(g.date), opp: g.opp && g.opp.length <= 5 ? g.opp : (g.oppAbbr || g.opp || '') }));
      const known = gs.map(g => [g, mateOk(g, mg)]).filter(x => x[1] != null);
      tabs.push({ tab: 'mate', label: 'Teammate', rows: [row('with', `With ${o.mate.name}`, known.filter(x => x[1]).map(x => x[0])), row('without', `Without ${o.mate.name}`, known.filter(x => !x[1]).map(x => x[0]))] });
    } else tabs.push({ tab: 'mate', label: 'Teammate', rows: [], none: o.mateNote || 'Pick a teammate to compare games with and without them.' });
    return tabs;
  }

  /* ---------- the player tools (Splits page) and the Lab hub's trend of the day ---------- */
  // the defenses at either end of the DvP ranking for stat k and a position group: soft = allow the most, tough = the least.
  // Top and bottom 10 when 20 or more teams are ranked, else the top and bottom third. -> Set of teams, or null (too few ranked)
  function defCut(of) { return of >= 20 ? 10 : Math.max(1, Math.floor(of / 3)) }
  function defTeams(model, k, grp, which) {
    model._dvp = model._dvp || {}; const d = model._dvp[k] || (model._dvp[k] = dvp(model, k));
    const key = grp && d.groups.some(g => g.key === grp) ? grp : '*';
    const ranked = d.teams.map(t => t.cells[key]).filter(c => c && c.rank); if (ranked.length < 6) return null;
    const of = ranked[0].of, cut = defCut(of), out = new Set();
    for (const t of d.teams) { const c = t.cells[key]; if (!c?.rank) continue; if (which === 'soft' ? c.rank <= cut : c.rank > of - cut) out.add(t.team) }
    out.cut = cut; out.of = of; out.grp = key; return out;
  }
  // last 10 against soft and against tough defenses (opponent-adjusted). -> { soft: rec + games, tough: rec + games, cut, of } | null
  function vsDefense(model, p, k, line, side = 'over') {
    const soft = defTeams(model, k, p.grp, 'soft'), tough = defTeams(model, k, p.grp, 'tough'); if (!soft || !tough) return null;
    const gs = games(p, k), pick = set => { const xs = gs.filter(g => set.has(g.opp)).slice(0, 10); return { ...record(xs, line, side), games: xs, hidden: xs.length < MIN_N } };
    return { soft: pick(soft), tough: pick(tough), all: { ...record(gs.slice(0, 10), line, side), hidden: Math.min(10, gs.length) < MIN_N }, cut: soft.cut, of: soft.of, grp: soft.grp };
  }
  // hit-rate heatmap: each stat with a line, against windows of the last N games. -> [{ k, line, cells: [{ w, label, ...rec, hidden }] }]
  const WINDOWS = [[5, 'L5'], [10, 'L10'], [15, 'L15'], [20, 'L20'], ['season', 'Season']];
  function heatmap(p, side = 'over', o = {}) {
    const lines = (p.lines || []).filter(l => l.open || o.any);
    return lines.map(l => { const gs = games(p, l.k); if (!gs.length) return null; const line = +l.line;
      return { k: l.k, line, cells: WINDOWS.map(([w, label]) => { const xs = w === 'season' ? season(gs) : gs.slice(0, w); const r = record(xs, line, side); return { w, label, ...r, hidden: r.dec < MIN_N || (w !== 'season' && xs.length < w) } }) } }).filter(Boolean);
  }
  // where a line sits in the player's games: percentile (games under it, a game on it counts half) and a histogram
  // gs newest first; o.n: how many recent games (default this season, at least 20 when the season is shorter)
  function distribution(gs, line, o = {}) {
    let xs = season(gs); if (xs.length < 20) xs = gs.slice(0, 20); if (o.n) xs = gs.slice(0, o.n);
    const vs = xs.map(g => g.v).filter(v => v != null && isFinite(v)), n = vs.length; if (!n) return { n: 0, hidden: true };
    const below = vs.filter(v => v < line).length, at = vs.filter(v => v === line).length, above = n - below - at;
    const sorted = [...vs].sort((a, b) => a - b), med = n % 2 ? sorted[n >> 1] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    const lo = Math.min(sorted[0], line), hi = Math.max(sorted[n - 1], line), span = hi - lo || 1;
    const nice = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100], step = nice.find(x => span / x <= 12) || Math.ceil(span / 12);
    const start = Math.floor(lo / step) * step, nb = Math.max(1, Math.floor((hi - start) / step) + 1);
    const bins = Array.from({ length: nb }, (_, i) => ({ lo: r1(start + i * step), hi: r1(start + (i + 1) * step), c: 0 }));
    for (const v of vs) bins[Math.min(nb - 1, Math.floor((v - start) / step))].c++;
    return { n, below, at, above, pct: (below + at / 2) / n, median: r1(med), min: sorted[0], max: sorted[n - 1], step, bins, line, hidden: n < MIN_N };
  }
  // performance with a teammate out: for every pooled teammate, the games inside their record that they didn't play.
  // Rows under MIN_N games out are hidden (with their n), never rated. -> [{ name, out: rec, in: rec, hidden }]
  function mateOut(model, p, k, line, side = 'over') {
    const gs = games(p, k);
    return model.players.filter(m => m !== p && m.team && m.team === p.team).map(m => {
      const known = gs.map(g => [g, mateOk(g, m.all)]).filter(x => x[1] != null);
      const out = record(known.filter(x => !x[1]).map(x => x[0]), line, side), inn = record(known.filter(x => x[1]).map(x => x[0]), line, side);
      // a teammate who never shows up in this player's games isn't "out" every night: the two logs don't line up, so say nothing
      return { name: m.name, pos: m.pos, out, in: inn, hidden: out.n < MIN_N || inn.n === 0, unmatched: inn.n === 0 && out.n > 0 };
    }).sort((a, b) => (a.hidden - b.hidden) || b.out.n - a.out.n);
  }
  // rest and travel, from the dates and home or away: back-to-backs at home and on the road, long rest, deep in a road
  // trip, and the first game home after one. Rows under MIN_N games are hidden.
  function restTravel(gs, line, side = 'over') {
    gs = (gs || []).filter(g => g && g.v != null && isFinite(g.v)).map(g => ({ ...g, t: g.t ?? Date.parse(g.date) })).sort((a, b) => b.t - a.t);
    gs.forEach((g, i) => { const p = gs[i + 1]; if (g.rest == null) g.rest = p ? Math.max(0, Math.round((g.t - p.t) / DAY) - 1) : null;
      let k = 0; for (let j = i; j < gs.length && gs[j].home === false; j++) { if (j > i && gs[j - 1].t - gs[j].t > 6 * DAY) break; k++ } g.trip = k;   // away games in a row, this one included
      g.backHome = g.home === true && !!p && p.home === false && gs[i + 2]?.home === false && (g.t - p.t) <= 6 * DAY });
    const ok = g => g.rest != null && g.rest <= 30;
    const row = (key, label, xs) => { const r = record(xs, line, side); return { key, label, ...r, hidden: r.n < MIN_N } };
    return [row('b2bh', 'Back-to-back at home', gs.filter(g => ok(g) && g.rest === 0 && g.home === true)), row('b2ba', 'Back-to-back on the road', gs.filter(g => ok(g) && g.rest === 0 && g.home === false)),
      row('r3', '3 or more days of rest', gs.filter(g => ok(g) && g.rest >= 3)), row('trip3', 'Road trip, game 3 or later', gs.filter(g => g.trip >= 3)),
      row('home1', 'First game home after a road trip', gs.filter(g => g.backHome))];
  }
  // trend of the day: up to n cards, one per player, from open lines only. Plain history, chosen by fixed rules:
  // the best last-10 hit rate (8+ of 10), the longest active streak (5+), a soft matchup (a top-3 DvP cell), and a line
  // far out in the player's own distribution (20th percentile or below, 80th or above, 20+ games). Every card has its n.
  function ofTheDay(model, o = {}) {
    const n = o.n || 3, cands = [], label = k => model.labels?.[k] || k, fl = v => Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
    const vals = gs => gs.slice(0, 10).reverse().map(g => g.v);
    for (const p of model.players) for (const l of p.lines || []) {
      if (!l.open) continue; const gs = games(p, l.k), line = +l.line; if (gs.length < 10) continue;
      const base = { sport: model.sport, name: p.name, team: p.team, opp: p.opp, pos: p.pos, photo: p.photo, k: l.k, stat: label(l.k), line, start: l.start || p.start, values: vals(gs), games: gs.slice(0, 10).map(g => ({ v: g.v, date: g.date, opp: g.opp, oppAbbr: g.oppAbbr, home: g.home, min: g.min })), slate: model.slate || null };   // games: newest first, for the chart's opponent and date
      for (const side of ['over', 'under']) {
        const r = record(gs.slice(0, 10), line, side); if (r.dec >= 8 && r.rate >= .8)
          cands.push({ ...base, kind: 'trend', side, n: r.n, hit: r.hit, dec: r.dec, rate: r.rate, score: 2 + r.rate + r.dec / 100,
            title: `${side === 'under' ? 'Under' : 'Over'} ${fl(line)} ${label(l.k).toLowerCase()} in ${r.hit} of the last ${r.dec}`, sub: `Average ${fl(r.avg)} in those games`, href: `#/lab/splits?sport=${model.sport}&player=${encodeURIComponent(p.name)}&stat=${l.k}${side === 'under' ? '&side=under' : ''}` });
      }
      const s = streak(gs, line); if (s && s.n >= 5) { const r = record(gs.slice(0, 10), line, s.side);
        cands.push({ ...base, kind: 'streak', side: s.side, n: gs.length, run: s.n, hit: r.hit, dec: r.dec, rate: r.rate, score: 2 + s.n / 10,
          title: `${s.side === 'under' ? 'Under' : 'Over'} ${fl(line)} ${label(l.k).toLowerCase()} in ${s.n} straight games`, sub: `${r.hit} of ${r.dec} in the last 10`, href: `#/lab/streaks?sport=${model.sport}&stat=${l.k}` }) }
      const d = distribution(gs, line); if (!d.hidden && d.n >= 20 && (d.pct <= .2 || d.pct >= .8)) { const side = d.pct <= .2 ? 'over' : 'under', r = record(gs.slice(0, d.n), line, side);
        cands.push({ ...base, kind: 'history', side, n: d.n, hit: r.hit, dec: r.dec, rate: r.rate, pct: d.pct, score: 1.5 + Math.abs(d.pct - .5),
          title: `Tonight’s ${fl(line)} is ${d.pct <= .2 ? 'low' : 'high'} for ${p.name.split(' ').slice(-1)[0]}: ${Math.round(d.pct * 100)}th percentile`, sub: `${side === 'over' ? 'Over' : 'Under'} it in ${r.hit} of ${r.dec} games this season`, href: `#/lab/splits?sport=${model.sport}&player=${encodeURIComponent(p.name)}&stat=${l.k}#history` }) }
      if (p.opp && p.grp) { model._dvp = model._dvp || {}; const dv = model._dvp[l.k] || (model._dvp[l.k] = dvp(model, l.k)), c = dv.teams.find(t => t.team === p.opp)?.cells[p.grp];
        if (c?.rank && c.rank <= 3 && c.of >= 6) { const r = record(gs.slice(0, 10), line, 'over');
          cands.push({ ...base, kind: 'matchup', side: 'over', n: c.n, hit: r.hit, dec: r.dec, rate: r.rate, rank: c.rank, of: c.of, score: 1.6 + (4 - c.rank) / 10 + (r.rate || 0) / 10,
            title: `${p.opp} allows the ${c.rank === 1 ? 'most' : ord(c.rank) + '-most'} ${label(l.k).toLowerCase()} to ${(groups(model.sport).find(g => g[0] === p.grp)?.[1] || 'that position').toLowerCase()}`, sub: `${p.name}: over ${fl(line)} in ${r.hit} of the last ${r.dec} · DvP from ${c.n} games`, href: `#/lab/matchups?sport=${model.sport}&stat=${l.k}&cell=${encodeURIComponent(p.opp + '|' + p.grp)}` }) } }
    }
    cands.sort((a, b) => b.score - a.score || b.n - a.n || a.name.localeCompare(b.name));
    // one card per player, and a mix of kinds before repeating one
    const out = [], seen = new Set(), kinds = new Set();
    for (const pass of [0, 1]) for (const c of cands) { if (out.length >= n) break; if (seen.has(c.name) || (!pass && kinds.has(c.kind))) continue; seen.add(c.name); kinds.add(c.kind); out.push(c) }
    return out.map(({ score, ...c }) => ({ ...c, id: `${c.kind}:${c.name}:${c.k}:${c.side}` }));
  }

  /* ---------- addresses: a query <-> ?sport=nba&stat=pts&side=over&need=8&of=10… ---------- */
  const QKEYS = ['stat', 'side', 'need', 'of', 'line', 'who', 'venue', 'vs', 'rest', 'after', 'min', 'mate', 'mateMode', 'minN', 'def', 'sort'];
  function toQuery(q, sport) {
    const u = new URLSearchParams(); if (sport) u.set('sport', sport);
    for (const k of QKEYS) { const v = q[k]; if (v != null && v !== '' && v !== false && !(k === 'who' && v === 'all') && !(k === 'line' && v === 'posted') && !(k === 'mateMode' && !q.mate) && !(k === 'sort' && v === 'edge')) u.set(k, String(v)) }
    return u.toString();
  }
  function fromQuery(s) {
    const u = new URLSearchParams(String(s || '').replace(/^\?/, '')), q = {};
    for (const k of QKEYS) if (u.has(k)) q[k] = u.get(k).slice(0, 40);
    if (q.need) q.need = Math.max(1, Math.min(20, parseInt(q.need) || 7)); if (q.of) q.of = Math.max(3, Math.min(20, parseInt(q.of) || 10));
    if (q.min) q.min = Math.max(0, Math.min(60, +q.min || 0)) || '';
    if (q.minN) q.minN = Math.max(5, Math.min(20, parseInt(q.minN) || 5));
    if (q.side && !['over', 'under'].includes(q.side)) delete q.side;
    if (q.def && !['soft', 'tough'].includes(q.def)) delete q.def;
    if (q.sort && !SORTS.includes(q.sort) || q.sort === 'edge') delete q.sort;
    if (q.line && q.line !== 'posted' && !isFinite(+q.line)) delete q.line;
    return { sport: (u.get('sport') || '').slice(0, 10), q };
  }

  /* ten starter trends per sport family: one click fills the builder (stat keys from discord_bot.STAT) */
  const STARTERS = {
    nba: [['Over in 8 of last 10, points', { stat: 'pts', side: 'over', need: 8, of: 10 }], ['Under in 7 of last 10, points', { stat: 'pts', side: 'under', need: 7, of: 10 }],
      ['Rebounds over, 4 of last 5', { stat: 'reb', side: 'over', need: 4, of: 5 }], ['Assists over at home, 7 of 10', { stat: 'ast', side: 'over', need: 7, of: 10, venue: 'home' }],
      ['PRA over after a loss', { stat: 'pra', side: 'over', need: 6, of: 8, after: 'L' }], ['Threes over on the road', { stat: '3pm', side: 'over', need: 7, of: 10, venue: 'away' }],
      ['Points over vs tonight’s opponent', { stat: 'pts', side: 'over', need: 4, of: 5, vs: 'tonight' }], ['Points under on a back-to-back', { stat: 'pts', side: 'under', need: 4, of: 5, rest: '0' }],
      ['Guards: assists over, 30+ minutes', { stat: 'ast', side: 'over', need: 7, of: 10, who: 'G', min: 30 }], ['Centers: rebounds over, 9 of 10', { stat: 'reb', side: 'over', need: 9, of: 10, who: 'C' }]],
    nfl: [['Passing yards over, 4 of last 5', { stat: 'pyd', side: 'over', need: 4, of: 5 }], ['Receiving yards over, 7 of 10', { stat: 'reyd', side: 'over', need: 7, of: 10 }],
      ['Rushing yards under, 4 of 5', { stat: 'ryd', side: 'under', need: 4, of: 5 }], ['Receptions over at home', { stat: 'rec', side: 'over', need: 4, of: 5, venue: 'home' }],
      ['Completions over, 8 of 10', { stat: 'pcmp', side: 'over', need: 8, of: 10 }], ['Rush + rec yards over after a loss', { stat: 'rryd', side: 'over', need: 4, of: 5, after: 'L' }],
      ['Receivers: targets over', { stat: 'tgt', side: 'over', need: 7, of: 10, who: 'WR' }], ['Tight ends: receptions over', { stat: 'rec', side: 'over', need: 4, of: 5, who: 'TE' }],
      ['Pass attempts under on the road', { stat: 'patt', side: 'under', need: 4, of: 5, venue: 'away' }], ['Interceptions under, 8 of 10', { stat: 'pint', side: 'under', need: 8, of: 10 }]],
    nhl: [['Shots on goal over, 8 of 10', { stat: 'sog', side: 'over', need: 8, of: 10 }], ['Points over, 4 of last 5', { stat: 'pts', side: 'over', need: 4, of: 5 }],
      ['Shots on goal under, 7 of 10', { stat: 'sog', side: 'under', need: 7, of: 10 }], ['Saves over, 4 of 5', { stat: 'sv', side: 'over', need: 4, of: 5 }],
      ['Shots over at home', { stat: 'sog', side: 'over', need: 7, of: 10, venue: 'home' }], ['Shots over on a back-to-back', { stat: 'sog', side: 'over', need: 3, of: 4, rest: '0' }],
      ['Defensemen: shots over', { stat: 'sog', side: 'over', need: 7, of: 10, who: 'D' }], ['Assists over after a loss', { stat: 'ast', side: 'over', need: 4, of: 6, after: 'L' }],
      ['Points over vs tonight’s opponent', { stat: 'pts', side: 'over', need: 3, of: 5, vs: 'tonight' }], ['Goalies: saves over on the road', { stat: 'sv', side: 'over', need: 4, of: 5, who: 'G', venue: 'away' }]],
    mlb: [['Pitcher strikeouts over, 4 of 5', { stat: 'pk', side: 'over', need: 4, of: 5 }], ['Hits + runs + RBIs over, 8 of 10', { stat: 'hrr', side: 'over', need: 8, of: 10 }],
      ['Total bases over, 7 of 10', { stat: 'tb', side: 'over', need: 7, of: 10 }], ['Hits allowed under, 4 of 5', { stat: 'pha', side: 'under', need: 4, of: 5 }],
      ['Pitching outs over at home', { stat: 'pout', side: 'over', need: 4, of: 5, venue: 'home' }], ['Hits over on the road', { stat: 'h', side: 'over', need: 7, of: 10, venue: 'away' }],
      ['Strikeouts over vs tonight’s opponent', { stat: 'pk', side: 'over', need: 2, of: 3, vs: 'tonight' }], ['Hitter strikeouts under, 8 of 10', { stat: 'so', side: 'under', need: 8, of: 10 }],
      ['Earned runs under, 4 of 5', { stat: 'per', side: 'under', need: 4, of: 5 }], ['Hitters: total bases after a loss', { stat: 'tb', side: 'over', need: 6, of: 8, who: 'H', after: 'L' }]],
    soccer: [['Shots over, 4 of last 5', { stat: 'shots', side: 'over', need: 4, of: 5 }], ['Goals + assists over, 3 of 5', { stat: 'ga', side: 'over', need: 3, of: 5 }],
      ['Shots on target over, 7 of 10', { stat: 'sot', side: 'over', need: 7, of: 10 }], ['Passes over, 8 of 10', { stat: 'passes', side: 'over', need: 8, of: 10 }],
      ['Shots over at home', { stat: 'shots', side: 'over', need: 4, of: 5, venue: 'home' }], ['Tackles over, 7 of 10', { stat: 'tackles', side: 'over', need: 7, of: 10 }],
      ['Goals over vs tonight’s opponent', { stat: 'goals', side: 'over', need: 2, of: 3, vs: 'tonight' }], ['Shots under on the road', { stat: 'shots', side: 'under', need: 4, of: 5, venue: 'away' }],
      ['Saves over, 4 of 5', { stat: 'saves', side: 'over', need: 4, of: 5 }], ['Fouls over after a loss', { stat: 'fouls', side: 'over', need: 3, of: 5, after: 'L' }]],
  };
  STARTERS.wnba = STARTERS.nba;
  // only the starters whose stat the pool has lines for (a starter that can never match is not offered)
  const starters = model => (STARTERS[model.sport] || []).filter(([, q]) => model.players.some(p => p.lines.some(l => l.k === q.stat && l.open)) && (!q.who || model.players.some(p => p.grp === q.who)));

  const api = { MIN_N, GROUPS, groups, grpOf, parse, games, openLine, season, narrow, mateOk, record, find, sortRows, SORTS, shrink, edge, takeaway, why, vary, floor0, streak, streaks, sentence, dvp, defTeams, vsDefense, heatmap, WINDOWS, distribution, mateOut, restTravel, ofTheDay, affected, ord, split, toQuery, fromQuery, STARTERS, starters, hasMinutes, hasResults, nm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.flTrend = api;
})(typeof window !== 'undefined' ? window : globalThis);
