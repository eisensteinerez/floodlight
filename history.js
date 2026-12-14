/* Floodlight · Pick history: every published pick, its state from publication to result, and how the record adds up.
   Two records on the server, read together (receipts included):
   - match forecasts (record.py): every forecast before kick-off is kept, the last one is locked at kick-off and graded;
   - player props (propbook.py): the first reading is the original and is never replaced, later readings are kept beside
     it, readings stop five minutes before the start, and the prop is graded on the original line.
   Grading runs on the server and, every hour, on GitHub (site_grader.py), which also keeps a copy of the record so a
   deploy can't lose it. /api/grading/status says when it last ran.
   Honest by construction: a miss stays on the list exactly like a hit, a push or void is never a hit, nothing is
   graded on a later line, test picks never appear, and a hit rate is only shown once there are enough graded picks. */
(() => {
  const { esc } = flCore;
  const ic = (n, s) => window.flShell?.ic?.(n, s) || '';
  const { pct } = flCore;
  const F = window.flFmt;   // fmt.js (core bundle, loaded before this one)
  const LG = { nfl: 'NFL', fbs: 'College football', fcs: 'College football (FCS)', ufl: 'UFL' };
  const PROP_SPORT = { nba: 'NBA', wnba: 'WNBA', nfl: 'NFL', nhl: 'NHL', mlb: 'MLB', soccer: 'Soccer' };
  const BOOK = { prizepicks: 'PrizePicks', sleeper: 'Sleeper', underdog: 'Underdog' };
  const SOCCER_LG = { 'eng.1': 'Premier League', 'esp.1': 'LaLiga', 'ita.1': 'Serie A', 'ger.1': 'Bundesliga', 'fra.1': 'Ligue 1', 'usa.1': 'MLS', 'eng.2': 'Championship',
    'ned.1': 'Eredivisie', 'por.1': 'Primeira Liga', 'sco.1': 'Scottish Premiership', 'mex.1': 'Liga MX', 'uefa.champions': 'Champions League', 'uefa.europa': 'Europa League', 'isr.1': "Israeli Premier League" };
  const GRADE_WORD = { A: 'A · Strong evidence', B: 'B · Good evidence', C: 'C · Limited evidence', D: 'D · Highly uncertain' };   // labcore.js's words
  const fmt = v => Number.isInteger(+v) ? String(+v) : (+v).toFixed(1);
  /* Performance is not advertised before it means something (Erez's rule):
     under 25 graded picks: "Early results", the record only (no hit rate, units, ROI or calibration);
     25 to 99: every figure, under a "Limited sample" warning; 100 and more: full reporting. */
  const EARLY = 25, FULL = 100;
  const MIN_RATE = EARLY;   // graded picks before a hit rate is shown at all
  const SMALL = FULL;       // under this, every figure says it is a small sample
  const tier = n => n < EARLY ? 'early' : n < FULL ? 'small' : 'full';
  const tierNote = (n, short) => n >= FULL ? '' : n < EARLY
    ? `<p class="hs-tier early" role="note"><b>Early results.</b> ${n} graded ${n === 1 ? 'pick' : 'picks'} so far${short ? '' : '. Hit rate, units and calibration appear at 25 graded picks, and full reporting at 100'}.</p>`
    : `<p class="hs-tier small" role="note"><b>Limited sample.</b> ${n} graded picks. ${short ? 'Figures can swing a lot until 100.' : 'These figures can swing a lot until 100 picks are graded; read them as a first look, not a track record.'}</p>`;
  const earlyNote = (n, short) => n < EARLY ? tierNote(n, short) : '';   // below the top of #/history only Early results is repeated
  /* the one sample-size note at the top of #/history (supervisor review, Dec 9: "Limited sample" once, not under every
     row): each kind is counted on its own, never added together, and the note names the kinds it covers */
  function sampleNote(rows) {
    const ks = TWO.map(([k, name]) => ({ name, n: rows.filter(e => e.kind === k && graded(e)).length })).filter(x => x.n && x.n < FULL);
    const say = xs => xs.map(x => `${x.name.toLowerCase()} ${x.n}`).join(', ').replace(/^./, c => c.toUpperCase());
    const early = ks.filter(x => x.n < EARLY), small = ks.filter(x => x.n >= EARLY);
    return (early.length ? `<p class="hs-tier early" role="note"><b>Early results.</b> ${say(early)} graded so far. Hit rate, units and calibration appear at ${EARLY} graded picks, and full reporting at ${FULL}.</p>` : '')
      + (small.length ? `<p class="hs-tier small" role="note"><b>Limited sample.</b> ${say(small)} graded picks. Figures can swing a lot until ${FULL} are graded, so read them as a first look, not a track record. This applies to every figure below.</p>` : '');
  }
  // nothing graded yet, in the words the spec fixes: never a hit rate, never a failure
  const zeroNote = waiting => `<p class="hs-tier early" role="status"><b>No graded picks yet.</b> ${waiting} ${waiting === 1 ? 'prediction is' : 'predictions are'} currently locked. Results will appear after ${waiting === 1 ? 'its game finishes' : 'their games finish'}.</p>`;
  /* ---------- what each number covers, and how far the actual rate can be from the expected one ----------
     Wilson 95% interval for k hits in n graded: the range the true hit rate is likely in, given this many picks. */
  const RM = window.flRecordMath;   // recordmath.js: the interval, prices, baselines, versions, overdue picks
  const wilson = (k, n, z) => RM.wilson(k, n, z);
  // the chip: computed from the interval, never written by hand. "near its edge" = inside, within a fifth of the width of a bound
  function verdict(said, iv) {
    if (said == null || !iv) return null; const [lo, hi] = iv, w = hi - lo;
    if (said > hi) return { k: 'below', t: 'Below expectation' };
    if (said < lo) return { k: 'above', t: 'Above expectation' };
    return { k: 'within', t: Math.min(said - lo, hi - said) < w / 5 ? 'Within the expected range, near its edge' : 'Within the expected range' };
  }
  const nPicks = n => `${n} ${n === 1 ? 'pick' : 'picks'}`;
  // which picks each headline number covers: the hit rate counts every graded pick, units and ROI only the priced ones
  function basis(S) {
    const lines = [S.staked === S.n ? `Hit rate, units and ROI cover all ${nPicks(S.n)} graded.`
      : S.staked ? `Hit rate covers all ${S.n} graded picks. Units and ROI cover the ${nPicks(S.staked)} that had a saved price.`
      : `Hit rate covers all ${S.n} graded picks. None had a saved price, so units and ROI are not tracked.`];
    if (S.staked && S.staked < S.n) lines.push(`Priced picks only: ${S.stakedWon}–${S.staked - S.stakedWon} (${pct(S.stakedWon / S.staked)}%).`);
    return `<div class="hs-basis">${lines.map(l => `<p>${l}</p>`).join('')}</div>`;
  }
  // "We expected 71% … Actual: 63% (84 of 133) … likely between 55% and 71%", with the chip; only from the 25-pick tier
  function expectation(S) {
    if (S.n < EARLY || S.said == null) return '';
    const iv = wilson(S.won, S.n), v = verdict(S.said, iv);
    return `<div class="hs-exp"><p>We expected <b class="num">${pct(S.said)}%</b> (the average chance we gave these picks). Actual: <b class="num">${pct(S.rate)}%</b> (${S.won} of ${S.n}). With this many picks the actual rate is likely between <span class="num">${pct(iv[0])}%</span> and <span class="num">${pct(iv[1])}%</span>.</p>
      ${v ? `<span class="hs-chip ${v.k}" data-verdict="${v.k}">${ic(v.k === 'within' ? 'check' : 'help', 14)}${esc(v.t)}</span>` : ''}</div>`;
  }
  /* The reliability chart: one dot per probability range, at (the chance we gave on average, the share that won).
     The diagonal is perfect calibration. Dot area follows the number of picks; under 10 picks a dot is hollow and says
     "too few". Plain SVG in token colours; every dot takes focus and has its sentence; the table stays under it. */
  const CAL_MIN = 10;
  // the reliability diagram is the design system's (kit.js flKit.reliability): one component on every page
  const relChart = (bs, id, o = {}) => window.flKit?.reliability ? flKit.reliability(bs, { id, min: CAL_MIN, ...o }) : '';
  const calBuckets = rows => { const g = rows.filter(e => graded(e) && e.ours != null);
    return CAL.map(([lo, hi, label]) => { const xs = g.filter(e => e.ours * 100 >= lo && e.ours * 100 < hi), n = xs.length, won = xs.filter(e => e.result === 'won').length;
      return { label, n, won, said: n ? xs.reduce((a, e) => a + e.ours, 0) / n : null, rate: n ? won / n : null } }) };
  // a units cell: the units, and which picks they cover; never a bare dash when the reason is "no price saved"
  const unitsCell = r => r.units == null ? '<span class="lb">Not tracked, no price saved</span>' : `${signed(r.units)}${r.staked < r.n ? ` <small class="lb">priced ${r.staked} of ${r.n}</small>` : ''}`;
  const RANGE = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [0, 'All time']];
  const KINDS = [['all', 'All picks'], ['match', 'Match forecasts'], ['prop', 'Player props']];
  const CAL = [[0, 50, 'Under 50%'], [50, 60, '50–59%'], [60, 70, '60–69%'], [70, 80, '70–79%'], [80, 90, '80–89%'], [90, 101, '90%+']];
  const EDGES = [[-1e9, 0, 'Below 0'], [0, 3, '0–2 points'], [3, 5, '3–4 points'], [5, 10, '5–9 points'], [10, 1e9, '10+ points']];
  const LEAD = [[0, 3600, 'Under 1 hour'], [3600, 6 * 3600, '1–6 hours'], [6 * 3600, 86400, '6–24 hours'], [86400, 1e12, 'Over a day']];
  const STATES = [['published', 'Published', 'Saved with its original numbers; readings are still added until the lock'], ['locked', 'Locked', 'Five minutes before the start: nothing changes from here'],
    ['started', 'Game started', 'Being played'], ['pending', 'Pending result', 'Over, waiting for the box score or final'], ['won', 'Hit', ''], ['lost', 'Miss', ''],
    ['push', 'Push', 'Landed on the line, or a tie'], ['void', 'Void', 'Did not play, or postponed'], ['unknown', 'Not graded', 'The result could not be found for certain'], ['corrected', 'Corrected', 'The result changed after a re-check']];
  const STATE_NAME = Object.fromEntries(STATES.map(([k, l]) => [k, l]));
  const Hs = { rows: null, props: null, upcoming: [], status: null, at: 0, err: '', propErr: '', statusErr: '', loading: false, gtab: 'all', gshown: 20, wBy: 'sport', wKind: 'match', tuKind: '', sport: 'all', kind: 'all', ver: 'all', res: 'all', days: 30, log: null, shown: 20, by: 'sport', open: new Set(), more: false, pos: false, cal: null, calKind: '', calKey: '', mk: null };
  const get = url => flCore.fetchJSON(url, { lenient: true, timeout: 45000, timeoutMessage: 'It took too long to answer.' });
  /* ---------- the record service ----------
     One request and one shape for every place that shows the record: this page and Predictions' "How we have done".
     Both read Hs through load(); a second caller while a read is running gets the same promise. A failed read is tried
     once more by itself before anything says it failed, and the grader's status (counts only, a cheap request) is enough
     to show the right empty state when the full record is slow. Every answer is announced with the fl:record event. */
  let inflight = null;
  const once = () => Promise.all([
    get('/api/record?receipts=1').then(d => { Hs.rows = d.entries || []; Hs.upcoming = d.upcoming || []; Hs.err = '' }, e => { Hs.err = e.message || 'It did not load.' }),
    get('/api/props/record?receipts=1').then(d => { Hs.props = d.entries || []; Hs.propErr = '' }, e => { Hs.props = Hs.props || []; Hs.propErr = e.message || 'It did not load.' }),
    get('/api/grading/status').then(d => { Hs.status = d; Hs.statusErr = '' }, e => { Hs.statusErr = e.message || 'It did not load.' })]);
  function load(force) {
    if (inflight) return inflight;
    if (!force && Hs.at && Date.now() - Hs.at < 60000) return Promise.resolve(Hs);
    Hs.loading = true; draw();
    inflight = once().then(() => Hs.err ? new Promise(ok => setTimeout(ok, 3000)).then(once) : null).then(() => {
      if (!Hs.err) Hs.at = Date.now();
      Hs.loading = false; inflight = null; draw();
      try { document.dispatchEvent(new CustomEvent('fl:record')) } catch (e) { globalThis.flLog?.('history', e) }
      return Hs });
    return inflight;
  }

  /* ---------- one shape for both records ---------- */
  // decimal odds a pick was priced at: the book's own price when one was saved, else the market's no-vig chance
  const dec = (price, mkt) => RM.dec(price, mkt);
  // the league a match was in: the soccer competition's name, or the football league
  const leagueOf = e => e.sport === 'soccer' ? SOCCER_LG[e.lg] || (e.lg ? String(e.lg).toUpperCase() : 'Soccer') : LG[e.lg] || 'Football';
  function fromMatch(e) {
    const mk = e.market && typeof e.market[e.pick] === 'number' ? e.market[e.pick] : null, fin = Array.isArray(e.final) ? `${e.final[0]}–${e.final[1]}` : '';
    const reads = e.readings || [], first = e.first || reads[0] || null;
    const mFirst = first?.market && typeof first.market[e.pick] === 'number' ? first.market[e.pick] : null;
    // closing line for a match: did the market's chance for our pick rise between our first forecast and kick-off?
    const clv = mFirst != null && mk != null && Math.abs(mk - mFirst) >= 0.005 && first?.pick === e.pick ? { beat: mk > mFirst, moved: `Market ${pct(mFirst)}% to ${pct(mk)}%` } : null;
    const move = mFirst != null && mk != null && first?.pick === e.pick ? (mk - mFirst) * 100 : null;   // closing-line move, in points of chance for our pick
    return { kind: 'match', key: e.key, t: e.ko, made: e.made || first?.at || null, move, sport: e.sport === 'soccer' ? 'Soccer' : LG[e.lg] || 'Football', league: leagueOf(e), evidence: null, providers: [mk == null ? 'No price saved' : 'Sportsbooks'],
      market: e.pick === 'draw' ? 'Match result: draw' : 'Match result: win', ours: e.top, mkt: mk, edge: mk == null ? null : pct(e.top) - pct(mk), conf: e.conf || '', result: e.result || null,
      state: e.state || (e.result || 'pending'), clv, clvNote: clv?.moved || '', price: null,
      title: e.pick === 'draw' ? 'Draw' : `${e[e.pick]} to win`, sub: fin ? `${e.home} ${fin} ${e.away}` : `${e.home} vs ${e.away}`, actual: fin, why: e.why || '', raw: e };
  }
  // how far the market moved for our side between publication and the close, at the same line, in points of chance
  function propMove(e) {
    const a = e.first, b = e.close; if (!a || !b || ['published', 'locked'].includes(e.state) || a.line !== b.line || a.market == null || b.market == null) return null;
    const mb = b.side === e.side ? b.market : 1 - b.market, ma = a.side === e.side ? a.market : 1 - a.market;
    return (mb - ma) * 100;
  }
  function fromProp(e) {
    const over = e.side === 'over', what = e.yes ? `${e.label}: ${over ? 'Yes' : 'No'}` : `${over ? 'Over' : 'Under'} ${fmt(e.line)} ${String(e.label).toLowerCase()}`;
    return { kind: 'prop', key: e.key, t: e.start, made: e.made || null, move: propMove(e), sedge: e.sedge ?? null, rec: typeof e.rec === 'boolean' ? e.rec : null, sport: PROP_SPORT[e.sport] || e.sport, league: PROP_SPORT[e.sport] || e.sport, evidence: e.evidence || e.receipt?.evidence || null, providers: (e.books || []).map(b => BOOK[b] || b).filter(Boolean), market: e.label,
      ours: e.ours, mkt: e.market, edge: e.edge, conf: e.conf || '', result: e.result || null, state: e.state || (e.result || 'pending'), price: e.first?.price ?? null,
      clv: e.clv && e.clv.beat != null && !['published', 'locked'].includes(e.state) ? e.clv : null, clvNote: e.clv?.moved || '',   // the close is only known after the lock
      title: `${e.player} ${what.charAt(0).toLowerCase() + what.slice(1)}`, sub: F.matchup(e.team, e.opp, typeof e.home === 'boolean' ? e.home : null), actual: e.actual || '', why: e.why || '', raw: e };
  }
  function fromUpcoming(e) {
    const mk = e.market && typeof e.market[e.pick] === 'number' ? e.market[e.pick] : null;
    return { kind: 'match', key: e.key, t: e.ko, made: e.made, sport: e.sport === 'soccer' ? 'Soccer' : LG[e.lg] || 'Football', league: leagueOf(e), evidence: null, providers: [], market: e.pick === 'draw' ? 'Match result: draw' : 'Match result: win',
      ours: e.top, mkt: mk, edge: mk == null ? null : pct(e.top) - pct(mk), conf: e.conf || '', result: null, state: e.state, clv: null, clvNote: '', price: null,
      title: e.pick === 'draw' ? 'Draw' : `${e[e.pick]} to win`, sub: `${e.home} vs ${e.away}`, actual: '', why: '', raw: { ...e, upcoming: true } };
  }
  const all = (matches, props, upcoming) => [...(matches || []).map(fromMatch), ...(props || []).map(fromProp), ...(upcoming || []).map(fromUpcoming)].sort((a, b) => b.t - a.t);
  // a hit or a miss whose start has passed: a pick for a game still to come is never counted, whatever it says
  const graded = e => (e.result === 'won' || e.result === 'lost') && !!e.t && e.t * 1000 <= Date.now();
  /* "Locked before start": the pick's first reading was saved before the game began, it was locked with those numbers,
     and the result was put on it by the grader (server or GitHub) from the final score or box score, not typed in. */
  const AUTO = new Set(['server', 'github']);
  function verified(e) {
    const r = e.raw || e, start = e.t || r.ko || r.start, first = r.first?.at || r.made || 0;
    if (!start || !first || first >= start) return false;
    if (e.kind === 'match' && !(r.locked && r.locked <= start + 60)) return false;
    return ['won', 'lost', 'push', 'void'].includes(e.result) && AUTO.has(r.by);
  }
  const lockBadge = e => verified(e) ? `<span class="pl fl-lock" title="Saved ${esc(new Date((e.raw?.first?.at || e.raw?.made || e.made) * 1000).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }))}, before the start, and graded automatically from the final result">${ic('check', 12)}Locked before start</span>` : '';
  function stats(rows) {
    const g = rows.filter(graded), won = g.filter(e => e.result === 'won').length, priced = g.filter(e => e.mkt != null);
    const vs = priced.length ? (priced.filter(e => e.result === 'won').length / priced.length - priced.reduce((a, e) => a + e.mkt, 0) / priced.length) * 100 : null;
    const cl = rows.filter(e => e.clv), beat = cl.filter(e => e.clv.beat).length;
    const paid = g.map(e => ({ e, d: dec(e.price, e.mkt) })).filter(x => x.d), units = paid.reduce((a, x) => a + (x.e.result === 'won' ? x.d - 1 : -1), 0);
    const edged = g.filter(e => typeof e.edge === 'number'), over = e => !!e.t && e.t * 1000 <= Date.now(), mv = rows.filter(e => typeof e.move === 'number' && over(e));
    return { n: g.length, won, lost: g.length - won, push: rows.filter(e => e.result === 'push' && over(e)).length, void: rows.filter(e => e.result === 'void' && over(e)).length,
      unknown: rows.filter(e => e.result === 'unknown' && over(e)).length, moveN: mv.length, move: mv.length ? mv.reduce((a, e) => a + e.move, 0) / mv.length : null, rate: g.length ? won / g.length : null, said: g.length ? g.reduce((a, e) => a + (e.ours || 0), 0) / g.length : null,
      vs, priced: priced.length, clvN: cl.length, clv: cl.length ? beat / cl.length : null, staked: paid.length, stakedWon: paid.filter(x => x.e.result === 'won').length, units: paid.length ? units : null, roi: paid.length ? units / paid.length : null,
      edge: edged.length ? edged.reduce((a, e) => a + e.edge, 0) / edged.length : null };
  }
  const group = (rows, keys) => { const m = new Map(); for (const e of rows) for (const k of [].concat(keys(e) ?? [])) { if (k == null || k === '') continue; (m.get(k) || m.set(k, []).get(k)).push(e) } return [...m].map(([k, xs]) => ({ k, ...stats(xs) })).filter(x => x.n || x.clvN) };
  const ordered = (list, xs) => xs.sort((a, b) => list.findIndex(x => x[2] === a.k) - list.findIndex(x => x[2] === b.k));
  const inBand = (list, v) => v == null ? null : (list.find(([lo, hi]) => v >= lo && v < hi) || [])[2] || null;
  const BY = {
    sport: ['Sport', rows => group(rows, e => e.sport).sort((a, b) => b.n - a.n)],
    league: ['League', rows => group(rows, e => e.league).sort((a, b) => b.n - a.n)],
    market: ['Market', rows => group(rows, e => e.market).sort((a, b) => b.n - a.n)],
    said: ['Confidence range', rows => ordered(CAL, group(rows, e => e.ours == null ? null : inBand(CAL, e.ours * 100)))],
    conf: ['Confidence label', rows => group(rows, e => e.conf ? e.conf.charAt(0).toUpperCase() + e.conf.slice(1) : null).sort((a, b) => b.n - a.n)],
    lead: ['Time before start', rows => ordered(LEAD, group(rows, e => e.made ? inBand(LEAD, e.t - e.made) : null))],
    edge: ['Edge', rows => { const xs = group(rows, e => e.edge == null ? 'No market price' : inBand(EDGES, e.edge)), at = k => k === 'No market price' ? 99 : EDGES.findIndex(x => x[2] === k); return xs.sort((a, b) => at(a.k) - at(b.k)) }],
    provider: ['Provider', rows => group(rows, e => e.providers).sort((a, b) => b.n - a.n)],
    evidence: ['Evidence quality', rows => { const xs = group(rows, e => e.evidence ? GRADE_WORD[e.evidence] || e.evidence : 'Not recorded'), at = k => k === 'Not recorded' ? 99 : 'ABCD'.indexOf(k[0]); return xs.sort((a, b) => at(a.k) - at(b.k)) }],
    sedge: ['Supported edge', rows => { const xs = group(rows, e => e.sedge == null ? 'Not recorded' : inBand(EDGES, e.sedge)), at = k => k === 'Not recorded' ? 99 : EDGES.findIndex(x => x[2] === k); return xs.sort((a, b) => at(a.k) - at(b.k)) }],
  };
  // a signed figure; one that rounds to zero at this many decimals has no sign (never "+0.0u")
  const signed = (v, d = 1) => { if (v == null) return '–'; const z = Math.abs(v) < .5 * Math.pow(10, -d); return (z ? '' : v > 0 ? '+' : '−') + Math.abs(v).toFixed(d) };
  // by sport, a sport under 25 graded says "Early results" (the record's own tier rule); other groupings show a rate from 10
  const groupRate = (r, by) => by === 'sport' && r.n < EARLY ? `<span class="lb" title="${r.won} of ${r.n} graded">Early results</span>` : rateCell(r);
  // the 95% range for a hit rate (Wilson), shown once there are enough picks to rate; under 25 it says limited
  const ivCell = (k, n, min = EARLY) => { if (!n || n < min) return '<span class="lb">–</span>'; const iv = wilson(k, n); return `${pct(iv[0])}–${pct(iv[1])}%${n < EARLY ? ' <small class="lb">limited</small>' : ''}` };
  // the actual hit rate as a short bar on 0–100%, with what we expected marked on it; only once a row can be rated
  const rateBar = (r, by) => r.n < (by === 'sport' ? EARLY : 10) || Hs.early || r.rate == null ? '' : `<span class="hs-rb${r.rate >= r.said ? ' is-up' : ''}" role="img" aria-label="${esc(`Hit rate ${pct(r.rate)}%, we expected ${pct(r.said)}%`)}"><span class="hs-rb-f" style="width:${(r.rate * 100).toFixed(1)}%"></span><i style="left:${(r.said * 100).toFixed(1)}%"></i></span>`;
  const rateCell = r => r.n >= 10 && !Hs.early ? `<b>${pct(r.rate)}%</b>` : r.n ? `<span class="lb" title="${r.n} graded: too few to rate">${r.won} of ${r.n}</span>` : '–';
  // fmt.js: one rule for "… ago" (singular and plural) and one date-and-time form with its zone ("Dec 11, 7:30 PM ET")
  const ago = t => F.ago(t);
  const when = t => `${F.date(t * 1000)}, ${F.time(t * 1000)}`;

  /* ---------- "How we have done": the same record and the same sums, short, for the Predictions page ----------
     Never a loading failure when the truth is "nothing graded yet": with no graded pick it says so and counts the picks
     waiting for their games. A failure is shown only when the record and the grader's status both did not answer. */
  const WAIT = new Set(['published', 'locked', 'started', 'pending']);
  const WBY = [['sport', 'Sport'], ['market', 'Market'], ['provider', 'Provider'], ['conf', 'Confidence']];
  const isWaiting = e => !e.result && WAIT.has(e.state);
  function summary(rows) {
    const S = stats(rows), cal = calBuckets(rows).filter(b => b.n);
    return { ...S, waiting: rows.filter(isWaiting).length, cal };
  }
  const waitingFromStatus = st => !st ? null : ['matches', 'props'].reduce((a, k) => a + [...WAIT].reduce((b, x) => b + ((st[k] || {})[x] || 0), 0), 0);
  // ok: (row) -> bool, the Predictions page's sport filter; kind: 'match' | 'prop' | 'all' (the board's own Kind filter).
  // Game picks and player props are never added together (Dec 2026): with both on the list, a switch picks one.
  function widget(ok = () => true, kind = 'all') {
    const both = ['match', 'prop'].filter(k => all(Hs.rows || [], Hs.props || [], []).some(e => e.kind === k && ok(e)));
    const K = kind === 'match' || kind === 'prop' ? kind : both.includes(Hs.wKind) ? Hs.wKind : both[0] || 'match';
    const sw = kind !== 'match' && kind !== 'prop' && both.length > 1 ? `<div class="seg hw-kind" role="radiogroup" aria-label="Kind of pick">${[['match', 'Game picks'], ['prop', 'Player props']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${K === k}" tabindex="${K === k ? 0 : -1}" data-hwkind="${k}" data-fk="hw-kind-${k}">${l}</button>`).join('')}</div>` : '';
    const head = `<div class="sec-h"><h2 id="hw-h">How we have done</h2></div>${sw}`;
    const ok0 = ok; ok = e => ok0(e) && e.kind === K;
    if (!Hs.rows && !Hs.status) {
      if (Hs.loading || inflight || !Hs.err) return `<section class="card pd-res-card hw" aria-labelledby="hw-h" aria-busy="true">${head}<i class="skl" style="height:18px;width:80%;display:block"></i></section>`;
      return `<section class="card pd-res-card hw" aria-labelledby="hw-h">${head}<p class="lb" role="status">We couldn’t reach the pick record just now. The record itself is safe on the server and on GitHub.</p><button type="button" class="bt sm ghost" data-hw="reload" data-fk="hw-retry">Try again</button></section>`;
    }
    const rows = all(Hs.rows, Hs.props, Hs.upcoming).filter(ok), S = summary(rows);
    const waiting = Hs.rows ? S.waiting : waitingFromStatus(Hs.status) || 0;
    const link = `<button type="button" class="lk" data-page="history" data-fk="hist">Open the track record</button>`;
    if (!S.n) return `<section class="card pd-res-card hw hw-zero" aria-labelledby="hw-h">${head}<p class="hw-big">No graded picks yet</p>
      <p>${waiting ? `${waiting} ${waiting === 1 ? 'prediction is' : 'predictions are'} currently locked.` : 'Each prediction is saved with its original numbers when it is published.'} Results will appear after ${waiting === 1 ? 'its game finishes' : 'their games finish'}.</p>
      ${S.push || S.void || S.unknown ? `<p class="lb">${[S.push && `${S.push} push`, S.void && `${S.void} void`, S.unknown && `${S.unknown} not graded`].filter(Boolean).join(', ')}: listed in the track record, never counted as hits or misses.</p>` : ''}${waiting || rows.length ? link : ''}</section>`;
    const rateOk = S.n >= MIN_RATE, by = WBY.find(x => x[0] === Hs.wBy) ? Hs.wBy : 'sport', groups = BY[by][1](rows).slice(0, 6);
    const cell = (k, v, sub) => `<div class="tile inset"><span class="lb">${k}</span><b class="fig num">${v}</b>${sub ? `<small class="lb">${sub}</small>` : ''}</div>`;
    if (tier(S.n) === 'early') return `<section class="card pd-res-card hw" aria-labelledby="hw-h">${head}${tierNote(S.n, true)}
      <div class="pd-tiles hw-tiles">${cell('Record', `${S.won}–${S.lost}${S.push ? `–${S.push}` : ''}`, `hits–misses${S.push ? '–pushes' : ''}${S.void ? ` · ${S.void} void` : ''}`)}${cell('Graded', S.n, `of ${EARLY} before figures are shown`)}</div>
      <p class="lb">${S.waiting ? `${S.waiting} ${S.waiting === 1 ? 'pick is' : 'picks are'} waiting for ${S.waiting === 1 ? 'its game' : 'their games'}. ` : ''}Every pick is listed, hits and misses alike.</p>${link}</section>`;
    return `<section class="card pd-res-card hw" aria-labelledby="hw-h">${head}${tierNote(S.n, true)}
      <div class="pd-tiles hw-tiles">
        ${cell('Record', `${S.won}–${S.lost}${S.push ? `–${S.push}` : ''}`, `hits–misses${S.push ? '–pushes' : ''}${S.void ? ` · ${S.void} void` : ''}`)}
        ${cell('Hit rate', rateOk ? pct(S.rate) + '%' : '–', rateOk ? `we expected ${pct(S.said)}%` : `${S.n} of ${MIN_RATE} graded needed`)}
        ${cell('Units', S.units == null ? '–' : signed(S.units), S.units == null ? 'not tracked, no price saved' : `ROI ${signed(S.roi * 100)}% over ${S.staked} priced`)}
        ${cell('Closing line', S.move == null ? '–' : signed(S.move) + ' pts', S.move == null ? 'once a line moves' : `average move for our side${S.clvN ? `, beat ${pct(S.clv)}% of ${S.clvN}` : ''}`)}</div>
      ${basis(S)}${expectation(S)}
      ${S.cal.length ? `<h3 class="hw-h3">Calibration by probability range</h3>${relChart(S.cal, 'hw-rel', { table: false })}<details class="hw-d"><summary data-fk="hw-cal">Show the numbers</summary><div class="tbx-wrap"><table class="tbx hs-tbl"><thead><tr><th scope="col">We said</th><th scope="col" class="r">Picks</th><th scope="col" class="r">Average</th><th scope="col" class="r">It hit</th></tr></thead>
        <tbody>${S.cal.map(b => `<tr><th scope="row">${esc(b.label)}</th><td class="r num">${b.n}</td><td class="r num">${pct(b.said)}%</td><td class="r num">${b.n >= 10 ? pct(b.rate) + '%' : `<span class="lb">${b.won} of ${b.n}</span>`}</td></tr>`).join('')}</tbody></table></div>
        <p class="lb">A range shows its hit rate from 10 graded picks.</p></details>` : ''}
      <div class="hw-by"><label class="fl-f hw-sel"><span>Record by</span><select class="inp" data-hwby data-fk="hw-by">${WBY.map(([k, l]) => `<option value="${k}"${k === by ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        ${groups.length ? `<div class="tbx-wrap"><table class="tbx hs-tbl hw-by-t"><thead><tr><th scope="col">${esc(BY[by][0])}</th><th scope="col" class="r">Hit–miss</th><th scope="col" class="r">Expected</th><th scope="col" class="r">Actual</th><th scope="col" class="r">Units</th></tr></thead>
          <tbody>${groups.map(r => `<tr><th scope="row">${esc(r.k)}</th><td class="r num">${r.won}–${r.lost}</td><td class="r num">${r.n ? pct(r.said) + '%' : '–'}</td><td class="r num">${groupRate(r, by)}</td><td class="r num">${unitsCell(r)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="lb">Nothing graded in this group yet.</p>'}</div>
      <p class="lb">${S.waiting ? `${S.waiting} published ${S.waiting === 1 ? 'pick is' : 'picks are'} locked, waiting for ${S.waiting === 1 ? 'its game' : 'their games'} to finish, and not counted yet. ` : ''}Only finished games are graded.</p>${link}</section>`;
  }
  document.addEventListener('keydown', ev => { const b = ev.target.closest?.('[data-hwkind]'); if (!b || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
    ev.preventDefault(); const o = b.parentElement.querySelector(`[data-hwkind]:not([data-hwkind="${b.dataset.hwkind}"])`); o?.click(); requestAnimationFrame(() => document.querySelector(`[data-hwkind="${o?.dataset.hwkind}"]`)?.focus()) });
  document.addEventListener('click', ev => { const b = ev.target.closest?.('[data-hwkind]'); if (!b) return; Hs.wKind = b.dataset.hwkind; try { document.dispatchEvent(new CustomEvent('fl:record')) } catch (e) { globalThis.flLog?.('history', e) } });
  document.addEventListener('change', ev => { const sel = ev.target.closest?.('[data-hwby]'); if (!sel) return; Hs.wBy = sel.value; try { document.dispatchEvent(new CustomEvent('fl:record')) } catch (e) { globalThis.flLog?.('history', e) } });
  document.addEventListener('click', ev => { if (ev.target.closest?.('[data-hw="reload"]')) load(true) });

  function breakdown(rows) {
    const [first, fn] = BY[Hs.by], xs = fn(rows);
    const tabs = Object.entries(BY).map(([k, [l]]) => `<button type="button" role="tab" id="hs-tab-${k}" aria-selected="${Hs.by === k}" aria-controls="hs-by" tabindex="${Hs.by === k ? 0 : -1}" class="cx" data-hsby="${k}" data-fk="by-${k}">${esc(l)}</button>`).join('');
    return `<section class="card hs-card" aria-labelledby="hs-by-h"><div class="sec-h"><h2 id="hs-by-h">Record by</h2><div class="cx-row scroll" role="tablist" aria-label="Group the record by">${tabs}</div></div>
      <div id="hs-by" role="tabpanel" aria-labelledby="hs-tab-${Hs.by}">${xs.length ? `<div class="tbx-wrap"><table class="tbx hs-tbl"><thead><tr><th scope="col">${esc(first)}</th><th scope="col" class="r">Graded</th><th scope="col" class="r">Hit–miss</th><th scope="col" class="r">Expected</th><th scope="col" class="r">Actual</th><th scope="col" class="r">Likely range</th><th scope="col" class="r">Units</th><th scope="col" class="r">ROI</th><th scope="col" class="r">Beat the close</th></tr></thead>
        <tbody>${xs.map(r => `<tr><th scope="row">${esc(r.k)}</th><td class="r num">${r.n}</td><td class="r num">${r.won}–${r.lost}</td><td class="r num">${r.n ? pct(r.said) + '%' : '–'}</td><td class="r num hs-act">${rateBar(r, Hs.by)}${groupRate(r, Hs.by)}</td><td class="r num">${Hs.early ? '–' : ivCell(r.won, r.n)}</td><td class="r num">${unitsCell(r)}</td><td class="r num">${r.roi == null ? '–' : signed(r.roi * 100) + '%'}</td><td class="r num">${r.clvN ? `${pct(r.clv)}% <small class="lb">of ${r.clvN}</small>` : '<span class="lb">–</span>'}</td></tr>`).join('')}</tbody></table></div>
        <p class="lb">${Hs.by === 'sport' ? `A sport with fewer than ${EARLY} graded picks shows Early results; expected is the average chance we gave its picks.` : 'A row with fewer than 10 graded picks shows the count, not a percentage.'} Likely range: the 95% range for the hit rate with that many picks, shown from ${EARLY}; a row under ${FULL} graded can still swing a lot.${Hs.by === 'provider' ? ' A prop posted on more than one app is counted under each of them.' : ''}${Hs.by === 'lead' ? ' Time before start is when the pick was first published.' : ''}${Hs.by === 'evidence' ? ' The grade is the one locked in the receipt when the pick was published. Match forecasts and picks published before grades were saved show as Not recorded.' : ''}</p>` : '<p class="lb">Nothing graded in this view yet.</p>'}</div></section>`;
  }

  function calibration(rows) {
    const g = rows.filter(e => graded(e) && e.ours != null), bs = calBuckets(rows);
    const shown = bs.filter(b => b.n || b.label !== 'Under 50%'), enough = b => b.n >= CAL_MIN;
    const diff = b => { if (!enough(b)) return b.n ? '<span class="lb">too few</span>' : '–'; const d = (b.rate - b.said) * 100; return `<span class="${Math.abs(d) < 5 ? '' : d > 0 ? 'hs-up' : 'hs-dn'}">${signed(d)} pts</span>` };
    const S = { n: g.length, won: g.filter(e => e.result === 'won').length, said: g.length ? g.reduce((a, e) => a + e.ours, 0) / g.length : null };
    return `<section class="card hs-card" aria-labelledby="hs-cal-h"><div class="sec-h"><h2 id="hs-cal-h">Calibration</h2><span class="lb">When we said 70%, did about 70% hit?</span></div>
      ${g.length ? earlyNote(g.length) : ''}${g.length >= EARLY ? (window.flKit?.calGap ? flKit.calGap(S, bs, { min: CAL_MIN }) : '') + relChart(bs, 'hs-rel', { table: false }) : ''}
      <details class="hw-d hs-nums"><summary data-fk="hs-nums">Show the numbers</summary>
      <div class="tbx-wrap"><table class="tbx hs-tbl"><thead><tr><th scope="col">Model range</th><th scope="col" class="r">Picks</th><th scope="col" class="r">We said</th><th scope="col" class="r">Actual hit rate</th><th scope="col" class="r">Likely range</th><th scope="col" class="r">Difference</th></tr></thead>
        <tbody>${shown.map(b => `<tr><th scope="row">${esc(b.label)}</th><td class="r num">${b.n || '–'}</td><td class="r num">${b.n ? pct(b.said) + '%' : '–'}</td><td class="r num">${enough(b) ? pct(b.rate) + '%' : b.n ? `<span class="lb">${b.won} of ${b.n}</span>` : '–'}</td><td class="r num">${ivCell(b.won, b.n, CAL_MIN)}</td><td class="r num">${diff(b)}</td></tr>`).join('')}</tbody></table></div></details>
      <p class="lb">A range is rated once it has 10 graded picks; until then its dot is hollow. A positive difference means we were too cautious in that range; a negative one means we were too sure. Likely range: the 95% range for that range's hit rate with its number of picks (Wilson); a range under ${EARLY} picks is marked limited.</p></section>`;
  }

  /* ---------- the receipt: everything about one pick ---------- */
  function receipt(e) {
    const r = e.raw, dl = pairs => `<dl class="hs-dl">${pairs.filter(p => p[1] != null && p[1] !== '').map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
    const p = v => v == null ? '–' : pct(v) + '%';
    let orig = '', reads = '';
    if (e.kind === 'prop') {
      const f = r.first || {};
      orig = dl([['Player', esc(r.player)], ['Team', esc(r.team || '–')], ['Opponent', esc(r.opp || '–')], ['Market', esc(r.label)], ['Line', esc(fmt(r.line))], ['Side', r.yes ? (r.side === 'over' ? 'Yes' : 'No') : (r.side === 'over' ? 'Over' : 'Under')],
        ['Model probability', p(f.ours ?? r.ours)], ['Market probability', p(f.market ?? r.market)], ['Book price', f.price != null ? signed(f.price, 0) : 'None (pick’em app)'],
        ['Edge', f.edge == null ? '–' : signed(f.edge, 0) + ' points'], ['Published', f.at ? esc(when(f.at)) : '–'], ['Data source', esc((f.books || r.books || []).map(b => BOOK[b] || b).join(', ') || '–')]]);
      const rs = (r.readings || []).slice(1);
      reads = rs.length ? `<div class="tbx-wrap"><table class="tbx hs-tbl"><caption class="lb">Later readings, saved beside the original. The pick is graded on the original line.</caption><thead><tr><th scope="col">Read</th><th scope="col" class="r">Line</th><th scope="col">Side</th><th scope="col" class="r">Ours</th><th scope="col" class="r">Market</th></tr></thead>
        <tbody>${rs.slice(-10).map(x => `<tr><th scope="row" class="num">${esc(when(x.at))}</th><td class="r num">${esc(fmt(x.line))}</td><td>${x.side === 'over' ? 'Over' : 'Under'}</td><td class="r num">${p(x.ours)}</td><td class="r num">${p(x.market)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="lb">No later readings: the line had not moved when it was locked.</p>';
    } else {
      const f = r.first || {}, side = k => k === 'draw' ? 'Draw' : r[k] || k;
      orig = dl([['First forecast', f.pick ? `${esc(side(f.pick))} · ${p(f.top)}` : '–'], ['Published', f.at ? esc(when(f.at)) : r.made ? esc(when(r.made)) : '–'],
        [r.upcoming ? 'Latest forecast' : 'Locked at kick-off', `${esc(side(r.pick))} · ${p(r.top)}`], ['Market probability', p(e.mkt)], ['Edge', e.edge == null ? '–' : signed(e.edge, 0) + ' points'],
        ['Predicted score', Array.isArray(r.score) ? esc(r.score.join('–')) : null], ['Data source', 'Floodlight forecast model, sportsbook prices with the margin removed']]);
      const rs = r.readings || [];
      reads = rs.length > 1 ? `<div class="tbx-wrap"><table class="tbx hs-tbl"><caption class="lb">Every forecast before kick-off. The last one is graded.</caption><thead><tr><th scope="col">Made</th><th scope="col">Pick</th><th scope="col" class="r">Ours</th><th scope="col" class="r">Market</th></tr></thead>
        <tbody>${rs.map(x => `<tr><th scope="row" class="num">${esc(when(x.at))}</th><td>${esc(side(x.pick))}</td><td class="r num">${p(x.top)}</td><td class="r num">${p(x.market && x.market[x.pick])}</td></tr>`).join('')}</tbody></table></div>` : (r.why_pick || []).length ? `<ul class="hs-why-list">${r.why_pick.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : '';
    }
    const res = e.result ? dl([['Result', esc(STATE_NAME[e.result] || e.result)], [e.kind === 'prop' ? 'Player stat' : 'Final score', esc(e.actual || '–')], ['How it was graded', esc(r.calc || r.why || '–')],
      ['Source', esc(r.source || '–')], ['Graded', r.graded ? esc(when(r.graded)) : '–'], ['Graded by', r.by === 'github' ? 'Floodlight grader on GitHub' : r.by === 'server' ? 'Floodlight server' : String(r.by || '').startsWith('admin') ? 'Corrected by an administrator' : '–']])
      : `<p class="lb">${esc(STATES.find(s => s[0] === e.state)?.[2] || 'Waiting for the result.')}</p>`;
    const cor = (r.corrections || []).length ? `<ul class="hs-cor">${r.corrections.map(c => `<li><b>${esc(STATE_NAME[c.from] || c.from)} → ${esc(STATE_NAME[c.to] || c.to)}</b> on ${esc(when(c.at))}${c.fromActual || c.toActual ? ` (${esc(c.fromActual || '–')} → ${esc(c.toActual || '–')})` : ''}${c.why ? `: ${esc(c.why)}` : ''}</li>`).join('')}</ul>` : '<p class="lb">No corrections.</p>';
    const ver = `<p class="lb hs-rc-ver">Model version: ${esc(RM.versionOf(e) || 'before versioning (saved before 8 December 2026, when versions started)')}</p>`;
    return `<div class="hs-rc"><section><h3>Original prediction</h3>${orig}${ver}${reads}</section><section><h3>Result</h3>${res}<h3>Correction history</h3>${cor}${fixForm(e)}</section></div>`;
  }
  /* Admin mode only: correct a wrong grade. The receipt is never touched; the change goes into the pick's correction
     history and the public correction log, and automatic re-grading leaves the pick alone from then on. */
  function fixForm(e) {
    if (!window.flAdmin?.on?.() || !e.t || e.t * 1000 > Date.now()) return '';
    const id = `hsfix-${String(e.key).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    return `<form class="hs-fix" data-hsfix="${esc(e.key)}" data-kind="${e.kind}" aria-labelledby="${id}-h"><h3 id="${id}-h">Correct this grade</h3>
      <div class="hs-fix-row"><label class="fl-f"><span>Grade</span><select class="inp" name="result" required>${[['won', 'Hit'], ['lost', 'Miss'], ['push', 'Push'], ['void', 'Void']].map(([k, l]) => `<option value="${k}"${e.result === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="fl-f"><span>${e.kind === 'prop' ? 'Player stat' : 'Final score'}</span><input class="inp" name="actual" value="${esc(e.actual || '')}" maxlength="40" autocomplete="off"></label></div>
      <label class="fl-f"><span>Why (shown in the public correction log)</span><textarea class="inp" name="why" rows="2" minlength="8" maxlength="200" required></textarea></label>
      <div class="hs-fix-row"><button type="submit" class="bt sm">Save correction</button><span class="lb" role="status" aria-live="polite" data-hsfixmsg></span></div></form>`;
  }

  /* ---------- Prompt 9: two records, baselines and ranges; picks waiting too long; the model changelog ---------- */
  const TWO = [['match', 'Game picks', 'Who wins a match, from our game model, locked at kick-off.'], ['prop', 'Player props', 'Over or under a player’s line, graded on the line it was published at.']];
  const pc = v => pct(v) + '%';
  function kindRecord(rows, kind) {
    const xs = rows.filter(e => e.kind === kind), S = stats(xs), g = xs.filter(graded);
    const paid = g.map(e => ({ e, d: dec(e.price, e.mkt) })).filter(x => x.d);
    return { S, iv: S.n >= EARLY ? RM.wilson(S.won, S.n) : null, roiIv: paid.length >= EARLY ? RM.roiInterval(paid.map(x => x.e.result === 'won' ? x.d - 1 : -1)) : null,
      fav: kind === 'match' ? RM.favBaseline(g.map(e => e.raw)) : null, be: kind === 'prop' ? RM.breakEven(paid.map(x => x.d)) : null, beN: paid.length, roll: RM.rolling(xs) };
  }
  function twoRecords(rows) {
    const kinds = TWO.filter(([k]) => Hs.kind === 'all' || Hs.kind === k);
    const card = ([k, name, line]) => {
      const { S, iv, roiIv, fav, be, beN, roll } = kindRecord(rows, k), id = `hs-two-${k}`, rated = S.n >= EARLY;
      const pairs = [['Record', S.n ? `${S.won}–${S.lost} <small class="lb">${nPicks(S.n)} graded</small>` : '<span class="lb">Nothing graded yet</span>'],
        ['Hit rate', rated ? `<b>${pc(S.rate)}</b> <small class="lb">likely ${pc(iv[0])} to ${pc(iv[1])}</small>` : `<span class="lb">Early results: shown from ${EARLY} graded</span>`]];
      if (k === 'match') pairs.push(['Always the market favourite', !fav.n ? '<span class="lb">– no market price was saved for these games</span>'
        : fav.n < EARLY ? `<span class="lb">${fav.won} of ${fav.n} won: too few games with a saved market price to rate (${EARLY})</span>` : `${pc(fav.rate)} <small class="lb">over the ${fav.n} of these games with a market price</small>`]);
      else pairs.push(['Break-even at the saved prices', be == null ? '<span class="lb">– no price was saved for these props</span>' : `${(be * 100).toFixed(1)}% <small class="lb">the hit rate that pays back, over ${beN} priced</small>`]);
      pairs.push(['Units', S.units == null ? '<span class="lb">Not tracked, no price saved</span>' : `${signed(S.units)} <small class="lb">ROI ${signed(S.roi * 100)}%${roiIv && roiIv[1] > roiIv[0] ? `, likely ${signed(roiIv[0] * 100)}% to ${signed(roiIv[1] * 100)}%` : roiIv ? '; no range, every priced pick had the same result' : S.staked < EARLY ? `; a range from ${EARLY} priced` : ''} over ${S.staked} priced</small>`]);
      pairs.push(['Calibration gap', !rated ? `<span class="lb">shown from ${EARLY} graded</span>` : (gp => `${gp > 0 ? '+' : gp < 0 ? '−' : ''}${Math.abs(gp)} pts <small class="lb">won ${pc(S.rate)} against the ${pc(S.said)} we said, likely ${signed(Math.round((iv[0] - S.said) * 100), 0)} to ${signed(Math.round((iv[1] - S.said) * 100), 0)} pts: ${S.said > iv[1] ? 'too confident' : S.said < iv[0] ? 'too cautious' : 'within what chance allows'}</small>`)(Math.round((S.rate - S.said) * 100))]);
      pairs.push(['Last 30 days', roll.n ? `${roll.won}–${roll.lost} <small class="lb">${nPicks(roll.n)} graded${roll.n >= EARLY ? `, ${pc(roll.rate)}` : ''}</small>` : '<span class="lb">Nothing graded in the last 30 days</span>']);
      return `<article class="hs-two-k" aria-labelledby="${id}" data-two="${k}"><h3 id="${id}">${name}</h3><p class="lb">${line}</p>${S.n ? earlyNote(S.n, true) : ''}
        <dl class="hs-dl">${pairs.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd class="num">${b}</dd></div>`).join('')}</dl></article>`;
    };
    return `<section class="card hs-card hs-two" aria-labelledby="hs-two-h"><div class="sec-h"><h2 id="hs-two-h">Game picks and player props</h2>${window.flShare ? `<button type="button" class="bt ghost sm" data-hs="share" data-fk="two-share">${window.flShare.ICON || ''}Share picture</button>` : ''}</div>
      <p class="lb">Two kinds of pick, two records: their hit rates are never added together. Ranges are 95% ranges for this many picks (Wilson for the hit rate, a bootstrap of the priced picks for ROI) and show from ${EARLY}.</p>
      <div class="hs-two-g">${kinds.map(card).join('')}</div></section>`;
  }
  /* ---------- v4 (Dec 13): the prototype's record card and "Graded results" ----------
     One card, two halves (game picks and player props are never added together): the big hit rate (or hits–misses
     while under 25 graded), wins and losses, the sample note, and one tile per graded pick, oldest to newest, from the
     real rows. Pushes, voids and picks that could not be graded are no tiles: they are counted under the tiles, never
     as hits or misses. Under it, the graded picks one a row with the Wilson 95% range per kind (recordmath.js). */
  const TILES = 20;
  const tilesOf = (rows, kind, n = TILES) => rows.filter(e => e.kind === kind && graded(e)).sort((a, b) => a.t - b.t).slice(-n);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  function recHalf(rows, [k, name], o) {
    const { S, iv, roll } = kindRecord(rows, k), t = tier(S.n), T = tilesOf(rows, k);
    const big = !S.n ? '–' : t === 'early' ? `${S.won}–${S.lost}` : pc(S.rate);
    /* on #/history the note at the top already says "Limited sample" once for the page */
    const note = !S.n ? 'Nothing graded yet' : t === 'early' ? `Early results · a hit rate is shown from ${EARLY} graded` : t === 'small' ? `${o.where === 'history' ? '' : 'Limited sample · '}${S.n} graded, likely ${pc(iv[0])}–${pc(iv[1])}` : `${S.n} graded · likely ${pc(iv[0])}–${pc(iv[1])}`;
    const off = [S.push && plural(S.push, 'push', 'pushes'), S.void && plural(S.void, 'void', 'voids'), S.unknown && `${S.unknown} not graded`].filter(Boolean);
    const say = T.length ? `Last ${T.length} graded ${name.toLowerCase()}, oldest to newest: ${T.filter(e => e.result === 'won').length} won, ${T.filter(e => e.result === 'lost').length} lost.` : `No graded ${name.toLowerCase()} yet.`;
    const tiles = T.length ? `<div class="fl-rec-tiles" role="img" aria-label="${esc(say)}">${T.map(e => `<i class="${e.result === 'won' ? 'is-w' : 'is-l'}" title="${esc(`${e.title} · ${e.result === 'won' ? 'Won' : 'Lost'}`)}"></i>`).join('')}</div>`
      : `<div class="fl-rec-tiles is-empty" role="img" aria-label="${esc(say)}">${'<i></i>'.repeat(TILES)}</div>`;
    const rated = S.n >= EARLY, more = o.more ? `<dl class="fl-rec-more">
        <div><dt>Units</dt><dd class="num${rated && S.units != null ? (S.units >= 0 ? ' is-up' : ' is-dn') : ''}">${S.units == null || !rated ? '–' : `${signed(S.units)}u`}</dd><dd class="lb">${S.units == null ? 'no price saved' : !rated ? `shown from ${EARLY} graded` : `ROI ${signed(S.roi * 100)}% · ${S.staked} priced`}</dd></div>
        <div><dt>Beat the close</dt><dd class="num">${S.clvN && rated ? pc(S.clv) : '–'}</dd><dd class="lb">${S.clvN ? `of ${S.clvN} where the line moved` : 'once a line moves'}</dd></div>
        <div><dt>Last 30 days</dt><dd class="num">${roll.n ? `${roll.won}–${roll.lost}` : '–'}</dd><dd class="lb">${roll.n ? (roll.n >= EARLY ? `${pc(roll.rate)} of ${roll.n}` : nPicks(roll.n)) : 'nothing graded'}</dd></div></dl>` : '';
    return `<div class="fl-rec-k" data-trk="${k}" role="group" aria-labelledby="trk-${o.id}-${k}"><h3 class="fl-rec-name" id="trk-${o.id}-${k}">${esc(name)}</h3>
      <div class="fl-rec-line"><b class="fl-rec-big">${big}</b><span class="fl-rec-wl"><span>${plural(S.won, 'win')} · ${plural(S.lost, 'loss', 'losses')}</span><small>${esc(note)}</small></span></div>
      ${tiles}<p class="fl-rec-cap">${T.length ? `Last ${T.length} graded, oldest to newest` : 'Tiles appear as picks are graded'}${off.length ? ` · ${off.join(', ')} listed, not counted` : ''}</p>${more}</div>`;
  }
  function recCard(rows, o = {}) {
    const kinds = TWO.filter(([k]) => o.where !== 'history' || Hs.kind === 'all' || Hs.kind === k);
    return `<section class="tr-box fl-rec" aria-labelledby="trk-h-${o.id}"><div class="fl-rec-top"><h2 id="trk-h-${o.id}">Track record</h2>${o.where === 'history' ? '' : '<button type="button" class="tr-gold" data-page="history">Details</button>'}</div>
      <div class="fl-rec-two">${kinds.map(k => recHalf(rows, k, o)).join('')}</div>
      <p class="fl-rec-fine">Two records: a hit rate is never added up across game picks and player props. Every pick is locked before the start and graded from the official result, and misses stay on the list.</p></section>`;
  }
  const GTABS = [['all', 'All'], ['won', 'Wins'], ['lost', 'Losses'], ['wait', 'Waiting']];
  function gradedCard(rows, o = {}) {
    const done = rows.filter(e => e.result && e.t && e.t * 1000 <= Date.now()), wait = rows.filter(isWaiting);
    const tabs = GTABS.filter(([k]) => k !== 'wait' || wait.length), cur = tabs.some(x => x[0] === Hs.gtab) ? Hs.gtab : 'all';
    const list = cur === 'wait' ? wait.slice().sort((a, b) => a.t - b.t) : done.filter(e => cur === 'all' || e.result === cur);
    const wil = TWO.filter(([k]) => rows.some(e => e.kind === k)).map(([k, name]) => { const g = rows.filter(e => e.kind === k && graded(e)), w = g.filter(e => e.result === 'won').length;
      if (g.length < EARLY) return `<span>${esc(name)}: ${plural(g.length, 'graded pick')}, a range is shown from ${EARLY}</span>`;
      const iv = RM.wilson(w, g.length); return `<span>${esc(name)} · 95% Wilson interval <b class="num">${pc(iv[0])} to ${pc(iv[1])}</b> · ${g.length} graded</span>` });
    const res = e => e.result === 'won' ? '<b class="tr-gres is-w">Won</b>' : e.result === 'lost' ? '<b class="tr-gres is-l">Lost</b>' : e.result === 'push' ? '<b class="tr-gres is-n">Push</b>' : e.result === 'void' ? '<b class="tr-gres is-n">Void</b>' : e.result === 'unknown' ? '<b class="tr-gres is-n">Not graded</b>' : `<b class="tr-gres is-n">${esc(STATE_NAME[e.state] || 'Waiting')}</b>`;
    const row = e => { const open = Hs.open.has(e.key), id = `tr-rc-${o.id}-${String(e.key).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      return `<li><div class="tr-gr"><time datetime="${new Date(e.t * 1000).toISOString()}">${esc(new Date(e.t * 1000).toLocaleDateString([], { month: 'short', day: 'numeric' }))}</time>
        <span class="tr-gt">${esc(e.title)}<small>${esc([e.sub, e.sport, RM.versionOf(e) ? `Model ${RM.versionOf(e)}` : 'Before versioning'].filter(Boolean).join(' · '))}</small></span>${res(e)}
        <button type="button" class="tr-grc" aria-expanded="${open}" aria-controls="${id}" data-trrc="${esc(e.key)}" data-fk="rc-${esc(e.key)}">${open ? 'Hide' : 'Receipt'}<span class="sr-only"> for ${esc(e.title)}</span></button></div>
        ${open ? `<div id="${id}">${lockBadge(e)}${receipt(e)}</div>` : ''}</li>` };
    const n = Hs.gshown || 20, hid = o.where === 'history' ? 'hs-every-h' : `tr-gh-${o.id}`;
    return `<section class="tr-box tr-graded" aria-labelledby="${hid}"><div class="tr-h"><h2 id="${hid}">Graded results</h2></div>
      ${wil.length ? `<p class="tr-wil">${wil.join('<br>')}</p>` : ''}
      <div class="tr-tabs" role="radiogroup" aria-label="Show">${tabs.map(([k, l]) => `<button type="button" role="radio" aria-checked="${cur === k}" tabindex="${cur === k ? 0 : -1}" data-trtab="${k}" data-fk="trtab-${k}">${esc(l)}${k === 'wait' ? ` <span class="num">${wait.length}</span>` : ''}</button>`).join('')}</div>
      ${list.length ? `<ul class="tr-gl">${list.slice(0, n).map(row).join('')}</ul>${list.length > n ? `<button type="button" class="bt ghost wide tr-gmore" data-trmore="1" data-fk="trmore">Show ${Math.min(40, list.length - n)} more of ${list.length}</button>` : ''}`
        : `<p class="tr-gempty">${cur === 'won' ? 'No wins in this view yet.' : cur === 'lost' ? 'No losses in this view.' : cur === 'wait' ? 'Nothing waiting for a result.' : 'No graded picks in this view yet. A pick shows here once its game is final.'}</p>`}</section>`;
  }
  /* the two cards for the Predictions page's Track record tab: every pick, no page filters */
  function protoRecord(o = {}) {
    const id = o.where || 'x';
    if (!Hs.rows) return Hs.err && !Hs.loading ? `<div class="tr-box"><p class="lb" role="status">The record didn’t load just now. It is kept safe on the server.</p><button type="button" class="tr-out" data-hw="reload">Try again</button></div>`
      : `<p class="sr-only" role="status">Loading the record.</p><div class="tr-box" aria-hidden="true"><i class="skl" style="display:block;height:96px"></i></div>`;
    const rows = all(Hs.rows, Hs.props, Hs.upcoming);
    return recCard(rows, { ...o, id, more: true }) + gradedCard(rows, { ...o, id });
  }
  const redrawProto = () => { if (document.getElementById('hsBody')) draw(); const pd = document.getElementById('pdRecTop'); if (pd) pd.innerHTML = protoRecord({ where: 'pred' }) };
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('[data-trtab],[data-trrc],[data-trmore]'); if (!t) return; const d = t.dataset;
    if (d.trtab) { Hs.gtab = d.trtab; Hs.gshown = 20 } else if (d.trrc) { Hs.open.has(d.trrc) ? Hs.open.delete(d.trrc) : Hs.open.add(d.trrc) } else if (d.trmore) Hs.gshown = (Hs.gshown || 20) + 40;
    const fk = d.fk; redrawProto(); if (fk) document.querySelector(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', ev => { const b = ev.target.closest?.('[data-trtab]'); if (!b || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return; ev.preventDefault();
    const bs = [...b.parentElement.querySelectorAll('[data-trtab]')], i = bs.indexOf(b), n = ev.key === 'Home' ? 0 : ev.key === 'End' ? bs.length - 1 : (i + (ev.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length;
    bs[n].click() });

  /* ---------- what the record covers, and why hit rate and profit differ (W6, brief 15.3) ----------
     Per kind: the graded count, the dates the graded picks span, the pushes and voids that are listed but never
     counted, and the picks still waiting. Then one plain paragraph on why a high hit rate is not proof of profit,
     with this record's own break-even when prices were saved. Nothing here is a new number: it is the same rows. */
  const dayTxt = t => F.date(t * 1000);
  function coverage(rows) {
    const kinds = TWO.filter(([k]) => (Hs.kind === 'all' || Hs.kind === k) && rows.some(e => e.kind === k)); if (!kinds.length) return '';
    const line = ([k, name]) => {
      const xs = rows.filter(e => e.kind === k), g = xs.filter(graded).sort((a, b) => a.t - b.t), S = stats(xs), wait = xs.filter(isWaiting).length;
      const span = g.length ? (g.length === 1 || dayTxt(g[0].t) === dayTxt(g[g.length - 1].t) ? `on ${dayTxt(g[0].t)}` : `from ${dayTxt(g[0].t)} to ${dayTxt(g[g.length - 1].t)}`) : '';
      const bits = [g.length ? `${nPicks(g.length)} graded ${span}` : 'nothing graded yet', S.push || S.void ? `${F.plural(S.push, 'push', 'pushes')} and ${F.plural(S.void, 'void')} listed, not counted` : '', wait ? `${wait} waiting for ${wait === 1 ? 'its game' : 'their games'}` : ''].filter(Boolean);
      return `<li><b>${esc(name)}</b> <span>${esc(bits.join(' · '))}</span></li>`;
    };
    const p = kindRecord(rows, 'prop'), be = Hs.kind !== 'match' && p.be != null ? ` On this record’s saved prices the break-even is <b class="num">${(p.be * 100).toFixed(1)}%</b>.` : '';
    return `<section class="hs-cov" aria-labelledby="hs-cov-h"><h2 id="hs-cov-h" class="sr-only">What the record covers</h2><ul class="hs-cov-l">${kinds.map(line).join('')}</ul>
      <details class="hs-why-d"><summary data-fk="hs-why">Why hit rate and profit can disagree</summary>
        <p>The hit rate counts hits and misses only. Profit depends on the price each pick paid: at −110 a pick needs 52.4% to break even, at +150 it needs 40%, at −200 it needs 66.7%. So a 60% hit rate on short prices can lose money, and 45% on long prices can make it.${be}</p>
        <p>Units pay 1 unit a pick at the saved price; a pick with no saved price counts toward the hit rate, not the units. The “likely” range beside a hit rate is the 95% range for that many picks: a short run of hits or misses inside it is ordinary variation, not a trend, and no past rate guarantees the next result.</p></details></section>`;
  }
  /* ---------- week by week (W6, brief 15.3: losing periods stay visible) ----------
     The selected kind (the same switch as the chart above), one row a week (Monday to Sunday, local time), newest first:
     record, units at the saved price (or wins minus losses while no price is saved), as a bar either side of zero.
     Above it, plainly: how many weeks lost, the longest run of misses and the deepest drop from a high. */
  const weekOf = t => { const d = new Date(t * 1000); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return Math.round(+d / 1000) };
  function weekly(rows) {
    const kinds = TWO.filter(([k]) => (Hs.kind === 'all' || Hs.kind === k) && rows.some(e => e.kind === k)); if (!kinds.length) return '';
    const K = kinds.some(([k]) => k === Hs.tuKind) ? Hs.tuKind : kinds[0][0], name = kinds.find(([k]) => k === K)[1];
    const xs = rows.filter(e => e.kind === K && e.t && e.t * 1000 <= Date.now() && ['won', 'lost', 'push', 'void'].includes(e.result)).sort((a, b) => a.t - b.t);
    const g = xs.filter(graded); if (g.length < TU_MIN) return '';
    const by = new Map();
    for (const e of xs) { const w = weekOf(e.t), o = by.get(w) || { t: w, w: 0, l: 0, p: 0, v: 0, u: 0, priced: 0 }; by.set(w, o);
      if (e.result === 'push') { o.p++; continue } if (e.result === 'void') { o.v++; continue }
      e.result === 'won' ? o.w++ : o.l++; const d = dec(e.price, e.mkt); if (d) { o.priced++; o.u += e.result === 'won' ? d - 1 : -1 } }
    const W = [...by.values()].filter(o => o.w + o.l), U = W.filter(o => o.priced).length >= 2;
    // the longest run of misses (pushes and voids neither break nor extend it) and the deepest drop from a running high
    let run = 0, best = { n: 0, a: 0, b: 0 }, cur = 0, peak = 0, dd = 0;
    g.forEach((e, i) => { if (e.result === 'lost') { run++; if (run > best.n) best = { n: run, a: g[i - run + 1].t, b: e.t } } else run = 0;
      const d = dec(e.price, e.mkt); cur += U ? (d ? (e.result === 'won' ? d - 1 : -1) : 0) : (e.result === 'won' ? 1 : -1); peak = Math.max(peak, cur); dd = Math.min(dd, cur - peak) });
    const val = o => U ? (o.priced ? Math.round(o.u * 10) / 10 : null) : o.w - o.l, lost = W.filter(o => (val(o) ?? 0) < 0).length, max = Math.max(1, ...W.map(o => Math.abs(val(o) || 0)));
    const fmtV = n => U ? `${signed(n)}u` : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
    const range = t => { const a = new Date(t * 1000), b = new Date(t * 1000); b.setDate(b.getDate() + 6); return a.getMonth() === b.getMonth() ? `${F.date(a)}–${b.getDate()}` : `${F.date(a)} – ${F.date(b)}` };
    const row = o => { const n = val(o), w = n == null ? 0 : Math.abs(n) / max * 50, dn = o.w + o.l;
      return `<li class="trks-r"><span class="trks-n num">${esc(range(o.t))}${o.t + 7 * 86400 > Date.now() / 1000 ? ' <small class="lb">so far</small>' : ''}</span><span class="trks-rec num">${o.w}–${o.l}<small class="lb">${dn >= 10 ? `${pc(o.w / dn)} of ${dn}` : `${nPicks(dn)}`}${o.p ? ` · ${F.plural(o.p, 'push', 'pushes')}` : ''}${o.v ? ` · ${o.v} void` : ''}</small></span>
        <span class="trks-bar" aria-hidden="true"><i class="trks-mid"></i>${n ? `<i class="trks-f ${n > 0 ? 'is-up' : 'is-dn'}" style="${n > 0 ? 'left' : 'right'}:50%;width:${w.toFixed(1)}%"></i>` : ''}</span>
        <b class="trks-v num ${n == null ? '' : n > 0 ? 'is-up' : n < 0 ? 'is-dn' : ''}">${n == null ? '<span class="lb">no price</span>' : fmtV(n)}</b></li>` };
    const facts = [`${F.plural(lost, 'losing week')} of ${W.length}`, best.n ? `longest run of misses ${best.n} (${best.a && dayTxt(best.a) !== dayTxt(best.b) ? `${dayTxt(best.a)} to ${dayTxt(best.b)}` : dayTxt(best.b)})` : 'no misses yet',
      dd < 0 ? `deepest drop from a high ${U ? `${signed(dd)}u` : `${Math.abs(dd)} more misses than hits`}` : 'never below its high'];
    return `<section class="card hs-card hs-wk" aria-labelledby="hs-wk-h"><div class="sec-h"><h2 id="hs-wk-h">Week by week</h2><span class="lb">${esc(name)} · ${U ? 'units at the saved price' : 'wins minus losses'}</span></div>
      <p class="hs-wk-s">${esc(facts.join(' · ').replace(/^./, c => c.toUpperCase()))}.</p>
      <ul class="trks-l" role="list">${[...W].reverse().slice(0, 26).map(row).join('')}</ul>
      <p class="lb">Every graded week is listed, losing weeks included. Weeks run Monday to Sunday${W.length > 26 ? '; the 26 most recent are shown' : ''}. Pushes and voids are listed, never counted.</p></section>`;
  }
  /* ---------- units over time (supervisor review, Dec 9): one kind at a time, a gold running-total line from a zero
     line, green where it stands above zero and red below, one point a day. Game picks and props are never added
     together, so they get a switch, not a shared axis. Under TU_MIN settled picks the chart says why it waits. ---------- */
  const TU_MIN = 10;
  const dayKey = t => { const d = new Date(t * 1000); d.setHours(12, 0, 0, 0); return Math.round(+d / 1000) };   // noon local: one stamp a day
  function unitDays(rows, k) {
    const xs = rows.filter(e => e.kind === k && (graded(e) || (e.result === 'push' && e.t && e.t * 1000 <= Date.now()))).sort((a, b) => a.t - b.t), by = new Map();
    for (const e of xs) { const d = dayKey(e.t), o = by.get(d) || { t: d, w: 0, l: 0, p: 0, u: 0, priced: 0 }; by.set(d, o);
      if (e.result === 'push') { o.p++; continue }
      e.result === 'won' ? o.w++ : o.l++; const dd = dec(e.price, e.mkt); if (dd) { o.priced++; o.u += e.result === 'won' ? dd - 1 : -1 } }
    let cum = 0, staked = 0, net = 0, W = 0, Lo = 0;
    const days = [...by.values()].map(o => { cum += o.u; staked += o.priced; net += o.w - o.l; W += o.w; Lo += o.l; return { ...o, u: +o.u.toFixed(3), cum: +cum.toFixed(3), staked, net, W, L: Lo } });
    // units need a saved price on at least two days; without that the line is the record itself: wins minus losses
    const priced = days.filter(d => d.staked).length >= 2;
    return { k, n: xs.filter(graded).length, days, staked, units: days.length ? days[days.length - 1].cum : 0, priced, W, L: Lo };
  }
  function unitsChart(rows) {
    const kinds = TWO.filter(([k]) => (Hs.kind === 'all' || Hs.kind === k) && rows.some(e => e.kind === k)); if (!kinds.length) return '';
    const sets = Object.fromEntries(kinds.map(([k]) => [k, unitDays(rows, k)]));
    // open on a kind with a line to draw: one with prices first, else the one with the most settled picks
    if (!kinds.some(([k]) => Hs.tuKind === k)) { const ok = kinds.filter(([k]) => sets[k].n >= TU_MIN); Hs.tuKind = ((ok.find(([k]) => sets[k].priced)) || ok.sort((a, b) => sets[b[0]].n - sets[a[0]].n)[0] || kinds[0])[0] }
    const K = Hs.tuKind, name = kinds.find(([k]) => k === K)[1], S = sets[K], U = S.priced;   // U: units; else wins minus losses
    const tabs = kinds.length > 1 ? `<div class="seg trku-kind" role="radiogroup" aria-label="Which record">${kinds.map(([k, l]) => `<button type="button" role="radio" aria-checked="${k === K}" class="${k === K ? 'on' : ''}" tabindex="${k === K ? 0 : -1}" data-hstu="${k}" data-fk="tu-${k}">${esc(l)} <small class="num">${sets[k].n}</small></button>`).join('')}</div>` : '';
    const head = body => `<section class="card hs-card tu" aria-labelledby="trku-h"><div class="sec-h"><h2 id="trku-h">${U ? 'Units over time' : 'Record over time'}</h2>${tabs}</div>${body}</section>`;
    if (S.n < TU_MIN) return head(`<p class="trku-wait">${esc(name)}: ${S.n} settled ${S.n === 1 ? 'pick' : 'picks'} so far. The chart starts at ${TU_MIN}, so a couple of early results don’t read as a trend.</p>`);
    const val = d => U ? d.cum : d.net, fmtV = v => U ? signed(v) : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
    const pts = U ? S.days.filter(d => d.staked) : S.days;
    // the line starts at zero the day before the first day, so it never opens with a jump at the left edge
    const P = [{ t: pts[0].t - 86400, cum: 0, net: 0, start: true }, ...pts], W = 720, H = 240, L = 4, R = 6, T = 14, B = 10;
    const t0 = P[0].t, t1 = P[P.length - 1].t, lo = Math.min(0, ...P.map(val)), hi = Math.max(0, ...P.map(val)), span = hi - lo || 1;
    const step = (U ? [.5, 1, 2, 5, 10, 20, 25, 50, 100] : [1, 2, 5, 10, 20, 25, 50, 100]).find(s => span / s <= 5) || 200, y0 = Math.floor(lo / step) * step, y1 = Math.max(Math.ceil(hi / step) * step, y0 + step);
    const x = t => L + (t - t0) / ((t1 - t0) || 1) * (W - L - R), y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const ticks = []; for (let v = y0; v <= y1 + 1e-9; v += step) ticks.push(+v.toFixed(2));
    const nD = Math.min(5, P.length), dIdx = [...new Set(Array.from({ length: nD }, (_, i) => Math.round(i * (P.length - 1) / ((nD - 1) || 1))))];
    const short = t => new Date(t * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' });
    const ln = P.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(val(p)).toFixed(1)}`).join(' ');
    const area = `${ln} L${x(t1).toFixed(1)} ${y(0).toFixed(1)} L${x(t0).toFixed(1)} ${y(0).toFixed(1)} Z`, id = 'tu' + K;
    const last = P[P.length - 1], lv = val(last), up = lv >= 0, roi = U && S.staked ? last.cum / S.staked : null;
    const say = U ? `${name}: ${signed(last.cum)} units after ${S.staked} priced picks over ${pts.length} days` : `${name}: ${S.W}–${S.L}, ${fmtV(lv)} wins over losses after ${S.n} settled picks over ${pts.length} days`;
    const data = esc(JSON.stringify({ L, R, W, t0, t1, n: name, u: U ? 1 : 0, p: P.filter(p => !p.start).map(p => [p.t, p.w, p.l, p.p, p.u, U ? p.cum : p.net, p.priced, +(y(val(p)) / H * 100).toFixed(2)]) }));
    const hero = U ? `<b class="num ${up ? 'is-up' : 'is-dn'}">${signed(last.cum)}u</b><span>${esc(name)} · ${S.staked} priced ${S.staked === 1 ? 'pick' : 'picks'}${roi == null ? '' : ` · ROI ${signed(roi * 100)}%`} · 1 unit each at the saved price</span>`
      : `<b class="num ${up ? 'is-up' : 'is-dn'}">${S.W}–${S.L}</b><span>${esc(name)} · ${S.n} settled · the line is wins minus losses (${fmtV(lv)}). Units appear once prices are saved on two days or more.</span>`;
    return head(`<div class="trku-hero">${hero}</div>
      <figure class="trku-fig" data-trku="${data}"><div class="trku-plot" tabindex="0" role="img" aria-label="${esc(say)}. Use the arrow keys to read it day by day."><div class="trku-in">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs>
          <clipPath id="${id}-a"><rect x="0" y="0" width="${W}" height="${y(0).toFixed(1)}"/></clipPath><clipPath id="${id}-b"><rect x="0" y="${y(0).toFixed(1)}" width="${W}" height="${(H - y(0)).toFixed(1)}"/></clipPath></defs>
          ${ticks.filter(v => v !== 0).map(v => `<line class="trku-g" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`).join('')}
          <path class="trku-up" clip-path="url(#${id}-a)" d="${area}"/><path class="trku-dn" clip-path="url(#${id}-b)" d="${area}"/>
          <line class="trku-0" x1="${L}" x2="${W - R}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>
          <path class="trku-ln" d="${ln}"/>
          <line class="trku-x" x1="0" x2="0" y1="${T}" y2="${H - B}" hidden/></svg>
        <span class="trku-dot" aria-hidden="true" hidden></span><span class="trku-end ${up ? 'is-up' : 'is-dn'}" aria-hidden="true" style="left:${(x(t1) / W * 100).toFixed(2)}%;top:${(y(lv) / H * 100).toFixed(2)}%"></span>
        <div class="trku-ax" aria-hidden="true">${ticks.map(v => `<span${v === 0 ? ' class="is-0"' : ''} style="top:${(y(v) / H * 100).toFixed(2)}%">${v === 0 ? '0' : U ? signed(v, step < 1 ? 1 : 0) : fmtV(v)}</span>`).join('')}</div>
        <div class="trku-tip" hidden></div></div></div>
        <div class="trku-dates" aria-hidden="true">${dIdx.map(i => `<span style="left:${(x(P[i].t) / W * 100).toFixed(2)}%">${esc(short(P[i].t))}</span>`).join('')}</div></figure>
      ${sportSplit(rows, K, U)}
      <details class="hw-d"><summary data-fk="trku-tbl">Show as a table</summary><div class="tbx-wrap"><table class="tbx hs-tbl"><thead><tr><th scope="col">Day</th><th scope="col" class="r">Record that day</th>${U ? '<th scope="col" class="r">Units that day</th><th scope="col" class="r">Running total</th>' : '<th scope="col" class="r">Record to date</th><th scope="col" class="r">Wins minus losses</th>'}</tr></thead>
        <tbody>${[...S.days].reverse().slice(0, 90).map(d => `<tr><th scope="row" class="num">${esc(short(d.t))}</th><td class="r num">${d.w}–${d.l}${d.p ? ` <small class="lb">${d.p} push</small>` : ''}</td>${U ? `<td class="r num">${d.priced ? signed(d.u) : '–'}</td><td class="r num">${signed(d.cum)}</td>` : `<td class="r num">${d.W}–${d.L}</td><td class="r num">${fmtV(d.net)}</td>`}</tr>`).join('')}</tbody></table></div></details>`);
  }
  /* the selected kind by sport (supervisor review, Dec 9): each sport's settled record and its units (or wins minus
     losses while no price is saved), as a bar either side of zero. Text carries the number; colour only repeats it. */
  function sportSplit(rows, K, U) {
    const xs = [...new Set(rows.filter(e => e.kind === K).map(e => e.sport))].map(sp => ({ sp, S: unitDays(rows.filter(e => e.sport === sp), K) })).filter(x => x.S.n).sort((a, b) => b.S.n - a.S.n);
    if (xs.length < 2) return '';
    const v = x => U ? (x.S.staked ? x.S.units : null) : x.S.W - x.S.L, max = Math.max(...xs.map(x => Math.abs(v(x) || 0)), U ? 1 : 1);
    const fmt = n => U ? `${signed(n)}u` : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
    const row = x => { const n = v(x), w = n == null ? 0 : Math.abs(n) / max * 50;
      return `<li class="trks-r"><span class="trks-n">${esc(x.sp || 'Other')}</span><span class="trks-rec num">${x.S.W}–${x.S.L}<small class="lb">${x.S.n < EARLY ? `${x.S.n} settled, early` : `${x.S.n} settled`}${U && x.S.staked && x.S.staked < x.S.n ? ` · priced ${x.S.staked}` : ''}</small></span>
        <span class="trks-bar" aria-hidden="true"><i class="trks-mid"></i>${n ? `<i class="trks-f ${n > 0 ? 'is-up' : 'is-dn'}" style="${n > 0 ? 'left' : 'right'}:50%;width:${w.toFixed(1)}%"></i>` : ''}</span>
        <b class="trks-v num ${n == null ? '' : n > 0 ? 'is-up' : n < 0 ? 'is-dn' : ''}">${n == null ? '<span class="lb">no price</span>' : fmt(n)}</b></li>` };
    return `<div class="trks"><h3 class="trks-h">By sport <span class="lb">${U ? 'units at the saved price, 1 a pick' : 'wins minus losses'}</span></h3><ul class="trks-l" role="list">${xs.map(row).join('')}</ul></div>`;
  }
  /* ---------- player props with a positive edge (Erez, msg-19): a view apart, never a change to what the record counts.
     A prop is in it when the supported edge saved at publish was above 0; one saved before that edge was recorded is
     left out here and counted, like every graded prop, in the record above. ---------- */
  function posEdge(rows) {
    const ps = rows.filter(e => e.kind === 'prop'); if (!ps.some(graded)) return '';
    const sw = `<button type="button" class="hs-pe-sw" role="switch" aria-checked="${Hs.pos}" data-hs="pos" data-fk="pos"><span class="hs-pe-k" aria-hidden="true"></span>Positive edge only</button>`;
    const head = body => `<section class="card hs-card hs-pe" aria-labelledby="hs-pe-h"><div class="sec-h"><h2 id="hs-pe-h">Player props with a positive edge</h2>${sw}</div>${body}</section>`;
    if (!Hs.pos) return head(`<p class="lb hs-pe-off">Turn on <b>Positive edge only</b> to see, apart from the record above, just the props published with a supported edge above 0. The record above always counts every graded prop.</p>`);
    // in: the prop cleared its market's minimum edge when published (rec, from Dec 9, 2026); before that mark existed,
    // its supported edge at publish was above 0. Nothing is re-graded or re-dated.
    const isPos = e => e.rec != null ? e.rec : typeof e.sedge === 'number' && e.sedge > 0, known = e => e.rec != null || typeof e.sedge === 'number';
    const g = ps.filter(graded), pos = ps.filter(e => known(e) && isPos(e)), nRec = g.filter(e => e.rec != null).length;
    const low = g.filter(e => known(e) && !isPos(e)).length, none = g.filter(e => !known(e)).length;
    const A = kindRecord(ps, 'prop').S, P = kindRecord(pos, 'prop');
    const col = (S, iv, name, cls) => { const rated = S.n >= EARLY;
      return `<div class="hs-pe-c${cls}"><h3>${name}</h3><dl>
        <div><dt>Record</dt><dd class="num">${S.n ? `${S.won}–${S.lost}` : '–'} <small class="lb">${nPicks(S.n)} graded</small></dd></div>
        <div><dt>Hit rate</dt><dd class="num">${rated ? `${pc(S.rate)} <small class="lb">likely ${pc(iv[0])}–${pc(iv[1])}</small>` : `<span class="lb">${S.n ? `shown from ${EARLY} graded` : 'nothing graded'}</span>`}</dd></div>
        <div><dt>Units</dt><dd class="num ${rated && S.units != null ? (S.units >= 0 ? 'is-up' : 'is-dn') : ''}">${!rated || S.units == null ? `<span class="lb">${S.units == null ? 'no price saved' : `shown from ${EARLY} graded`}</span>` : `${signed(S.units)}u <small class="lb">ROI ${signed(S.roi * 100)}% · ${S.staked} priced</small>`}</dd></div></dl></div>` };
    const allIv = A.n >= EARLY ? RM.wilson(A.won, A.n) : null;
    return head(`<p class="hs-pe-lead">A separate view: these picks are also in the record above, which counts every graded prop.</p>
      <div class="hs-pe-g">${col(P.S, P.iv, 'Positive edge only', ' is-on')}${col(A, allIv, 'Every graded prop', '')}</div>
      <p class="lb">Positive edge: ${nRec ? `the prop cleared its market’s minimum edge when it was published (marked from Dec 9, ${nRec} graded so far); before that mark, ` : ''}the supported edge saved when the prop was published was above 0. Left out of this view: ${low} graded ${low === 1 ? 'prop' : 'props'} ${nRec ? 'below that bar' : 'with a supported edge of 0 or below'}${none ? ` and ${none} saved before the supported edge was recorded` : ''}.${P.S.n && P.S.n < FULL ? ` ${P.S.n} graded is a small sample; read it as a first look.` : ''}</p>`);
  }
  /* ---------- player props by market (Erez, msg-20 4c): which prop types are strong, from the Model thread's
     /api/stats/props. Under 25 graded the API gives counts only, and so does this table: "6 of 14 won", early sample. ---------- */
  function loadMk() {
    const sp = Object.keys(PROP_SPORT).find(k => PROP_SPORT[k] === Hs.sport) || '', key = `${Hs.days}|${sp}`; if (Hs.mk && Hs.mk.key === key) return;
    Hs.mk = { key, wait: true };
    get(`/api/stats/props?days=${Hs.days}${sp ? `&sport=${sp}` : ''}`).then(x => { if (Hs.mk?.key === key) Hs.mk = { key, data: x || {} } }, e => { if (Hs.mk?.key === key) Hs.mk = { key, err: e?.message || 'It did not answer.' } }).then(() => draw());
  }
  function byMarket() {
    if (Hs.kind === 'match') return '';
    loadMk(); const M = Hs.mk;
    const head = body => `<section class="card hs-card hs-mk" aria-labelledby="hs-mk-h"><div class="sec-h"><h2 id="hs-mk-h">Player props by market</h2><span class="lb">Which prop types have been strong</span></div>${body}</section>`;
    if (M.wait) return head('<p class="lb" role="status">Loading the record by market…</p>');
    if (M.err) return head(`<p class="lb">The record by market didn’t load. <button type="button" class="lk" data-hs="mkretry" data-fk="mkretry">Try again</button></p>`);
    const per = Array.isArray(M.data.markets) && M.data.markets.length, SMALL = typeof M.data.smallSample === 'number' ? M.data.smallSample : 30;
    const ts = (per ? M.data.markets : M.data.types || []).filter(t => t && t.n);
    if (!ts.length) return head('<p class="lb">No graded props in this period yet.</p>');
    const v = x => x == null ? '<span class="lb">–</span>' : x, sg = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(Math.round(x))} pts`;
    const vsm = t => typeof t.vsMarketPts === 'number' ? t.vsMarketPts : t.rate != null && typeof t.marketSaid === 'number' ? (t.rate - t.marketSaid) * 100 : null;
    const sideTxt = t => (t.sides || []).filter(x => x.n).map(x => `${esc(x.label || x.key || '')} ${x.won}–${x.lost}${x.units != null ? ` (${signed(x.units)}u)` : ''}`).join(' · ');
    const recTxt = t => { const R = t.recommended; return !R || !R.n ? '' : `Cleared the minimum edge: ${R.won}–${R.lost}${R.units != null ? `, ${signed(R.units)}u` : ''}` };
    const row = t => { const early = t.rate == null, small = per ? !!t.smallSample : t.n < EARLY, x = vsm(t);
      const notes = [sideTxt(t), typeof t.minEdge === 'number' ? `Recommended from ${sg(t.minEdge).replace(' pts', '')} pts edge` : '', recTxt(t), t.ranked === false && t.why ? t.why : ''].filter(Boolean);
      return `<tr><th scope="row"><b>${esc(t.label)}</b>${small ? ' <span class="hs-mk-tag is-small">Small sample</span>' : ''}${t.ranked === false ? ` <span class="hs-mk-tag" title="${esc(t.why || '')}">Not ranked on the board</span>` : ''}${notes.map(n => `<small class="lb">${esc(n)}</small>`).join('')}</th>
        <td class="r num">${t.n}</td><td class="r num">${t.won}–${t.lost}</td>
        <td class="r num">${early ? `<span class="lb">${t.won} of ${t.n} won</span>` : `${pc(t.rate)}${t.ci ? ` <small class="lb">likely ${pc(t.ci[0])}–${pc(t.ci[1])}</small>` : ''}`}</td>
        <td class="r num">${early || x == null ? v(null) : sg(x)}</td>
        <td class="r num ${early || t.units == null ? '' : t.units >= 0 ? 'hs-up' : 'hs-dn'}">${early || t.units == null ? v(null) : `${signed(t.units)}u`}</td>
        <td class="r num">${early || t.roi == null ? v(null) : `${signed(t.roi * 100)}%`}</td></tr>` };
    const T = M.data.totals, tx = T ? vsm(T) : null;
    return head(`<div class="tbx-wrap"><table class="tbx hs-tbl hs-mk-t"><caption class="sr-only">Player props by market${per ? ' and line' : ''}: graded picks, record, hit rate, against the market's chance, units and ROI</caption><thead><tr><th scope="col">Market${per ? ' and line' : ''}</th><th scope="col" class="r">Graded</th><th scope="col" class="r">Won–lost</th><th scope="col" class="r">Hit rate</th><th scope="col" class="r">v market</th><th scope="col" class="r">Units</th><th scope="col" class="r">ROI</th></tr></thead>
      <tbody>${ts.map(row).join('')}</tbody>${T && T.n ? `<tfoot><tr><th scope="row">Every graded prop</th><td class="r num">${T.n}</td><td class="r num">${T.won}–${T.lost}</td><td class="r num">${T.rate == null ? v(null) : pc(T.rate)}</td><td class="r num">${tx == null ? v(null) : sg(tx)}</td><td class="r num ${T.units == null ? '' : T.units >= 0 ? 'hs-up' : 'hs-dn'}">${T.units == null ? v(null) : `${signed(T.units)}u`}</td><td class="r num">${T.roi == null ? v(null) : `${signed(T.roi * 100)}%`}</td></tr></tfoot>` : ''}</table></div>
      <p class="lb">${per ? `One row per market and line. Small sample: fewer than ${SMALL} graded picks, so the figures can swing a lot. ` : `Hit rate, units and ROI show from ${EARLY} graded picks; under that, the count only. `}v market: the hit rate minus the market’s average chance on the same picks, so above 0 means these picks beat the price. Units: 1 unit a pick at the saved price, else at the market’s chance. For the period chosen above${Hs.sport !== 'all' ? ` and ${esc(Hs.sport)}` : ''}.</p>`);
  }
  /* ---------- the 30-day backtest of the recommendation rules (Erez, msg-21/22): the Model thread's committed report,
     /api/stats/props backtest. The rules fitted on all 30 days beside the held-out test (fitted on the older picks,
     tried on the newer), so the in-sample row can't be read alone. Aggregates only, with the report's own date. ---------- */
  function rulesBacktest() {
    if (Hs.kind === 'match' || !Hs.mk?.data) return '';
    const BT = Hs.mk.data.backtest; if (!BT || !Array.isArray(BT.rows) || !BT.rows.length) return '';
    const name = (r, i) => i === 0 ? 'Every graded prop' : /^old/i.test(r.rule || '') ? 'Old rules' : /^new/i.test(r.rule || '') ? 'New rules' : String(r.rule || '');
    const tbl = (rows, cap) => `<div class="tbx-wrap"><table class="tbx hs-tbl hs-bt-t"><caption>${cap}</caption><thead><tr><th scope="col">Picks kept</th><th scope="col" class="r">Picks</th><th scope="col" class="r">Won–lost</th><th scope="col" class="r">Hit rate</th><th scope="col" class="r">Units</th><th scope="col" class="r">ROI</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr${/^new/i.test(r.rule || '') ? ' class="is-new"' : ''}><th scope="row"><b>${esc(name(r, i))}</b>${r.n < 30 ? ' <span class="hs-mk-tag is-small">Small sample</span>' : ''}${r.rule && r.rule.toLowerCase() !== name(r, i).toLowerCase() && r.rule !== 'old' ? `<small class="lb">${esc(r.rule)}</small>` : ''}</th><td class="r num">${r.n}</td><td class="r num">${r.won}–${r.n - r.won}</td><td class="r num">${r.n ? pc(r.won / r.n) : '–'}</td><td class="r num ${r.units >= 0 ? 'hs-up' : 'hs-dn'}">${signed(r.units)}u</td><td class="r num">${r.roi == null ? '–' : `${signed(r.roi * 100)}%`}</td></tr>`).join('')}</tbody></table></div>`;
    const H = BT.heldOut, held = H && Array.isArray(H.rows) && H.rows.length ? tbl(H.rows, `Held out: rules fitted on the older ${H.older} picks, tried on the newer ${H.newer}`) : '';
    return `<section class="card hs-card hs-bt" aria-labelledby="hs-bt-h"><div class="sec-h"><h2 id="hs-bt-h">Old rules v new: ${BT.days || 30}-day backtest</h2><span class="lb">Report of ${esc(BT.generated || '')}</span></div>
      <p class="hs-pe-lead">Which graded props each set of recommendation rules would have kept. The record itself always counts every graded prop.</p>
      <div class="hs-bt-g">${tbl(BT.rows, `All ${BT.rows[0].n} graded props, rules fitted on these same picks`)}${held}</div>
      <p class="lb">Read the held-out table first: rules fitted and scored on the same picks always look better than they will. Both samples are small, so these are a first look, not a result. All sports, the ${BT.days || 30} days to ${esc(BT.generated || 'the report date')}, whatever period is chosen above.</p></section>`;
  }
  /* ---------- calibration by sport and market (Erez, msg-19), from the Model thread's live buckets
     (/api/stats/calibration, live.bySportMarket: game picks and props never mixed), on the shared reliability chart.
     It follows the period buttons; a range under the API's minimum is drawn hollow with its count. ---------- */
  function loadCal() {
    const d = Hs.days; if (Hs.cal && Hs.cal.days === d) return;
    Hs.cal = { days: d, wait: true };
    get('/api/stats/calibration?days=' + d).then(x => { if (Hs.cal?.days === d) Hs.cal = { days: d, data: x || {} } }, e => { if (Hs.cal?.days === d) Hs.cal = { days: d, err: e?.message || 'It did not answer.' } }).then(() => draw());
  }
  function calSport() {
    loadCal(); const C = Hs.cal;
    const head = (body, tabs = '') => `<section class="card hs-card hs-cs" aria-labelledby="hs-cs-h"><div class="sec-h"><h2 id="hs-cs-h">Calibration by sport</h2>${tabs}</div><p class="lb hs-cs-q">When we said 70%, did about 70% win? Each range of chances against the share that won.</p>${body}</section>`;
    if (C.wait) return head('<p class="lb" role="status">Loading the calibration…</p>');
    if (C.err) return head(`<p class="lb">The calibration didn’t load. <button type="button" class="lk" data-hs="calretry" data-fk="calretry">Try again</button></p>`);
    const gs0 = (C.data.live?.bySportMarket || []).filter(g => g && g.n && Array.isArray(g.reliability));
    const kinds = TWO.filter(([k]) => (Hs.kind === 'all' || Hs.kind === k) && gs0.some(g => String(g.key).startsWith(k + ':')));
    if (!kinds.length) return head('<p class="lb">Nothing graded in this period yet, so there is nothing to compare.</p>');
    if (!kinds.some(([k]) => k === Hs.calKind)) Hs.calKind = kinds[0][0];
    const gs = gs0.filter(g => String(g.key).startsWith(Hs.calKind + ':'));
    if (!gs.some(g => g.key === Hs.calKey)) Hs.calKey = gs[0].key;
    const G = gs.find(g => g.key === Hs.calKey), MIN = C.data.tiers?.reliabilityMin || CAL_MIN;
    const tabs = kinds.length > 1 ? `<div class="seg" role="radiogroup" aria-label="Which record">${kinds.map(([k, l]) => `<button type="button" role="radio" aria-checked="${k === Hs.calKind}" class="${k === Hs.calKind ? 'on' : ''}" tabindex="${k === Hs.calKind ? 0 : -1}" data-hscalk="${k}" data-fk="calk-${k}">${esc(l)}</button>`).join('')}</div>` : '';
    const chips = `<div class="cx-row scroll hs-cs-g" role="radiogroup" aria-label="Sport and market">${gs.map(g => `<button type="button" class="cx" role="radio" aria-checked="${g.key === G.key}" tabindex="${g.key === G.key ? 0 : -1}" data-hscal="${esc(g.key)}" data-fk="cal-${esc(g.key)}">${esc(g.label)}<span class="gb-n num">${g.n}</span></button>`).join('')}</div>`;
    const bs = G.reliability.map(b => ({ label: b.label, n: b.n || 0, won: b.won || 0, said: b.said, rate: b.n ? (b.won || 0) / b.n : null }));
    const gap = typeof G.gap === 'number' ? Math.round(G.gap) : null;
    const sum = G.tier === 'early' || G.rate == null ? `<p class="hs-cs-s"><b>Early results.</b> ${nPicks(G.n)} graded for ${esc(G.label)}. Hit rates appear at ${EARLY}; a range with fewer than ${MIN} picks is drawn hollow, with its count.</p>`
      : `<p class="hs-cs-s">${esc(G.label)}: we said <b class="num">${pc(G.said)}</b> on average and <b class="num">${pc(G.rate)}</b> won${G.ci ? ` (likely ${pc(G.ci[0])}–${pc(G.ci[1])})` : ''}, across ${nPicks(G.n)}${gap == null ? '' : `: ${gap < 0 ? `${-gap} points too confident` : gap > 0 ? `${gap} points too cautious` : 'level'}`}.${G.n < FULL ? ' A first look until 100 are graded.' : ''}</p>`;
    const vm = G.vsMarket && G.vsMarket.n ? `<p class="lb">Against the market, on the ${G.vsMarket.n} of these with a saved market chance: Brier score ${(+G.vsMarket.modelBrier).toFixed(3)} ours, ${(+G.vsMarket.marketBrier).toFixed(3)} the market’s (lower is better).</p>` : '';
    return head(`${chips}<div class="hs-cs-b">${relChart(bs, 'hs-cs-rel', { min: MIN })}<div class="hs-cs-t">${sum}${vm}<p class="lb">Graded picks only, for the period chosen above. Game picks and player props are kept apart.</p></div></div>`, tabs);
  }
  // the crosshair: the pointer or the arrow keys pick a day; the tip gives that day's record and the running total
  function tuRead(fig, i) {
    const D = JSON.parse(fig.dataset.trku), plot = fig.querySelector('.trku-plot'), tip = fig.querySelector('.trku-tip'), xl = fig.querySelector('.trku-x'), dot = fig.querySelector('.trku-dot');
    i = Math.max(0, Math.min(D.p.length - 1, i)); fig.dataset.trkui = i;
    const [t, w, l, ps, u, cum, priced, yp] = D.p[i], px = D.L + (t - D.t0) / ((D.t1 - D.t0) || 1) * (D.W - D.L - D.R), fx = px / D.W * 100;
    xl.setAttribute('x1', px); xl.setAttribute('x2', px); xl.hidden = false;
    dot.hidden = false; dot.style.left = `${fx.toFixed(2)}%`; dot.style.top = `${yp}%`;
    tip.hidden = false; tip.style.left = `${Math.max(14, Math.min(86, fx)).toFixed(2)}%`;
    const date = new Date(t * 1000).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }), rec = `${w}–${l}${ps ? `, ${ps} push` : ''}`;
    const nv = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
    tip.innerHTML = D.u ? `<p>${esc(date)}</p><p><span>Record that day</span><b class="num">${rec}</b></p><p><span>Units that day</span><b class="num">${priced ? signed(u) : '–'}</b></p><p><span>Running total</span><b class="num">${signed(cum)}u</b></p>`
      : `<p>${esc(date)}</p><p><span>Record that day</span><b class="num">${rec}</b></p><p><span>Wins minus losses</span><b class="num">${nv(cum)}</b></p>`;
    plot.setAttribute('aria-label', D.u ? `${date}: ${D.n} ${rec} that day, ${priced ? signed(u) + ' units' : 'no priced pick'}; running total ${signed(cum)} units` : `${date}: ${D.n} ${rec} that day; wins minus losses ${nv(cum)}`);
  }
  const tuHide = plot => { for (const s of ['.trku-tip', '.trku-x', '.trku-dot']) { const e = plot.querySelector(s); if (e) e.hidden = true } };
  document.addEventListener('pointermove', ev => { const plot = ev.target.closest?.('.trku-plot'); if (!plot) return; const fig = plot.closest('.trku-fig'), r = (plot.querySelector('.trku-in') || plot).getBoundingClientRect(), D = JSON.parse(fig.dataset.trku);
    const tx = D.t0 + ((ev.clientX - r.left) / r.width * D.W - D.L) / (D.W - D.L - D.R) * (D.t1 - D.t0);
    tuRead(fig, D.p.reduce((b, p, j) => Math.abs(p[0] - tx) < Math.abs(D.p[b][0] - tx) ? j : b, 0)) });
  document.addEventListener('pointerout', ev => { const plot = ev.target.closest?.('.trku-plot'); if (!plot || plot.contains(ev.relatedTarget) || plot === document.activeElement) return; tuHide(plot) });
  document.addEventListener('keydown', ev => { const plot = ev.target.closest?.('.trku-plot'); if (!plot || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return; ev.preventDefault();
    const fig = plot.closest('.trku-fig'), D = JSON.parse(fig.dataset.trku), i = fig.dataset.trkui == null ? D.p.length : +fig.dataset.trkui;
    tuRead(fig, ev.key === 'Home' ? 0 : ev.key === 'End' ? D.p.length - 1 : i + (ev.key === 'ArrowRight' ? 1 : -1)) });
  document.addEventListener('focusout', ev => { const plot = ev.target.closest?.('.trku-plot'); if (plot) tuHide(plot) });
  // the calibration's kind switch and its sport-and-market chips move with the arrow keys too
  document.addEventListener('keydown', ev => { const b = ev.target.closest?.('#pg-history [data-hscalk],#pg-history [data-hscal]'); if (!b || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return; ev.preventDefault();
    const at = b.dataset.hscalk ? 'hscalk' : 'hscal', bs = [...b.parentElement.querySelectorAll(`[data-${at}]`)], i = bs.indexOf(b), n = ev.key === 'Home' ? 0 : ev.key === 'End' ? bs.length - 1 : (i + (ev.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length;
    const v = bs[n].dataset[at]; bs[n].click(); document.querySelector(`#pg-history [data-${at}="${CSS.escape(v)}"]`)?.focus() });
  // the Game picks / Player props switch moves with the arrow keys, like every radio group
  document.addEventListener('keydown', ev => { const b = ev.target.closest?.('#pg-history [data-hstu]'); if (!b || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return; ev.preventDefault();
    const bs = [...b.parentElement.querySelectorAll('[data-hstu]')], i = bs.indexOf(b), n = ev.key === 'Home' ? 0 : ev.key === 'End' ? bs.length - 1 : (i + (ev.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length;
    bs[n].click(); document.querySelector(`#pg-history [data-hstu="${bs[n].dataset.hstu}"]`)?.focus() });
  function shareRecord(btn) {
    const every = all(Hs.rows, Hs.props, Hs.upcoming), m = kindRecord(every, 'match'), p = kindRecord(every, 'prop');
    const val = r => r.S.n >= EARLY ? pc(r.S.rate) : r.S.n ? 'Early' : '–';
    window.flShare?.share({ file: 'floodlight-record', kicker: 'Floodlight pick record', title: 'Game picks and player props, graded in public',
      sub: `Two separate records. Game picks ${m.S.won}–${m.S.lost}, player props ${p.S.won}–${p.S.lost}.`,
      stats: [[`Game picks · ${m.S.won}–${m.S.lost}`, val(m), 'accent'], ['Market favourite, same games', m.fav && m.fav.n >= EARLY ? pc(m.fav.rate) : '–'],
        [`Player props · ${p.S.won}–${p.S.lost}`, val(p), 'accent'], ['Break-even at the price', p.be == null ? '–' : (p.be * 100).toFixed(1) + '%']],
      foot: 'Every pick locked before the start and graded from the official result. Research, not a guarantee.' }, btn);
  }
  function overdueList(rows) {
    const xs = RM.overdue(rows); if (!xs.length) return '';
    const reason = e => e.result === 'unknown' ? (e.why || 'The result could not be found for certain.') : e.why || (e.state === 'started' ? 'Still shown as being played.' : 'The final score or box score has not been found yet.');
    return `<section class="card hs-card hs-late" aria-labelledby="hs-late-h"><div class="sec-h"><h2 id="hs-late-h">Waiting too long for a grade</h2><span class="lb">${nPicks(xs.length)}</span></div>
      <p class="lb">Picks whose game started more than ${RM.OVERDUE_H} hours ago and still have no result. They are not counted until they are graded.</p>
      <ul class="hs-vlist">${xs.slice(0, 30).map(e => `<li><b>${esc(e.title)}</b> <span class="lb">${esc([e.sub, e.sport, `started ${when(e.t)}`].filter(Boolean).join(' · '))}</span><small>${esc(reason(e))}</small></li>`).join('')}</ul></section>`;
  }
  let logReq = null;
  function loadLog() { if (logReq) return; logReq = get('/model/changelog.json').then(d => { Hs.log = Array.isArray(d && d.entries) ? d.entries : [] }, () => { Hs.log = false }).then(draw) }
  function changelog() {
    loadLog();
    const L = Hs.log;
    const body = L === null ? '<p class="lb" role="status">Loading the changelog…</p>' : L === false ? '<p class="lb">The changelog did not load. It is kept in the repository as model/changelog.json.</p>'
      : !L.length ? '<p class="lb">No model changes recorded yet.</p>'
      : `<ol class="hs-log">${L.map(x => `<li><p><b>${esc(x.version)}</b> <span class="lb">${esc(x.date)}${x.pr ? ` · change ${esc(x.pr)}` : ''} · ${x.live ? 'in use' : 'built, switched off'}</span></p><p>${esc(x.what)}</p>${x.backtest ? `<p class="lb">Measured: ${esc(x.backtest)}</p>` : ''}</li>`).join('')}</ol>
        <p class="lb">Picks saved before versions started show as Before versioning. Use the Model version filter to see one version’s record.</p>`;
    return `<h3 class="hs-h3">Model changelog</h3>${body}`;
  }
  /* Methodology (v3 fix round, simplification rec 14): how the record is kept and the model changelog sit together in
     one closed disclosure at the foot of the page, out of the main flow. */
  function methodology() {
    return `<details class="card hs-how hs-logbox hs-meth"><summary data-fk="hs-log">Methodology and model changes</summary>
        <h3 class="hs-h3">How the record is kept</h3>
        <p>A pick is saved the moment it is published, with the player, team, opponent, market, line, side, our chance, the market’s chance, any book price, the edge, the time and where the line came from. Those numbers are never replaced. Later readings are saved beside them, and they stop five minutes before the start, when the pick is locked.</p>
        <p>After the game, the grader reads the final score or the player’s game log (ESPN; MLB’s own log for baseball) and grades the pick on its original line. It runs on the Floodlight server and every hour on GitHub, which also keeps a copy so a site update can’t lose a pick. A day later it checks the result once more in case a stat was corrected; any change is listed in the pick’s correction history.</p>
        <p>Hit rate counts hits and misses only. A push, a void (did not play, or postponed) and a pick that could not be graded are listed but never counted as hits. Units pay 1 unit a pick at the book’s price when one was saved, else at the market’s chance with the margin removed. Test picks are never shown or counted. Soccer props aren’t graded yet. This is a record of research, not betting advice.</p>
        ${changelog()}</details>`;
  }

  /* The grading status line. Where the record is stored and when the GitHub backup ran are operations notes: only the
     owner and admins see them (v3 fix round, QA P1-5). Members and visitors see when picks were last graded and how many
     are waiting, in neutral type, or nothing when there is nothing to say. */
  const staff = () => { try { return ['admin', 'owner', 'manager'].includes(window.S?.me?.role) } catch (e) { return false } };
  function statusLine() {
    const s = Hs.status; if (!s) return '';
    const run = s.lastRun?.at || s.lastGraded, gh = s.github?.at, stale = run && Date.now() / 1000 - run > 3 * 3600 && s.pending;
    const graded = s.lastGraded ? `Last graded ${ago(s.lastGraded)} (${esc(when(s.lastGraded))})` : '', wait = s.pending ? `${s.pending} waiting for a result` : '';
    if (!staff()) { const txt = [graded, wait].filter(Boolean).join(' · '); return txt ? `<p class="hs-status" role="status">${ic('check', 16)}<span>${txt}</span></p>` : '' }
    const where = s.storage === 'database' ? 'Kept in the database' : s.storage === 'github' ? `Backed up on GitHub ${ago(gh)}` : 'Kept on the server only, so a deploy can wipe it until the GitHub backup runs';
    return `<p class="hs-status is-ops${stale || s.storage === 'disk' ? ' warn' : ''}" role="status">${ic(stale || s.storage === 'disk' ? 'help' : 'check', 16)}<span><b class="hs-ops-tag">Owner view</b> ${graded || 'Nothing graded yet'}${s.lastRun?.at ? ` · grader last ran ${ago(s.lastRun.at)}${s.lastRun.by === 'github' ? ' on GitHub' : ''}` : ''}${wait ? ` · ${wait}` : ''} · ${esc(where)}</span></p>`;
  }
  document.addEventListener('fl:me', () => { if (document.getElementById('hsBody')) draw() });

  function render(el) {
    // v4: the prototype's title bar, "Track record" with a gold Predictions link
    el.innerHTML = `<div class="vst hs tr-page"><header class="pg-head tr-tb"><h1 class="pg-title" tabindex="-1">Track record</h1>
      <div><button type="button" class="tr-gold" data-page="predictions">Predictions</button></div></header><div id="hsBody" class="vst" aria-live="polite"></div></div>`;
    draw();
  }
  function draw() {
    const el = document.getElementById('hsBody'); if (!el) return;
    if (!Hs.rows) { el.innerHTML = Hs.err ? `<div class="card emp">${ic('help', 28)}<b>The record did not load</b><p>${esc(Hs.err)} This is a connection problem; the record itself is kept on the server and on GitHub.</p><button type="button" class="bt" data-hs="reload">Try again</button></div>`
      : `<div class="hs-tiles" aria-hidden="true">${'<i class="skl" style="height:96px;display:block"></i>'.repeat(4)}</div><div class="skl" style="height:260px"></div><div class="skl" style="height:320px"></div>`; return }
    const act = document.activeElement?.closest?.('#pg-history [data-fk]')?.dataset.fk;
    const every = all(Hs.rows, Hs.props, Hs.upcoming), since = Hs.days ? Date.now() / 1000 - Hs.days * 86400 : 0, sports = [...new Set(every.map(e => e.sport))];
    const vers = RM.versions(every), rows = RM.byVersion(every.filter(e => (e.t >= since || !e.result) && (Hs.kind === 'all' || e.kind === Hs.kind) && (Hs.sport === 'all' || e.sport === Hs.sport)), Hs.ver), S = stats(rows);
    const seg = (name, label, opts, cur) => `<div class="seg" role="radiogroup" aria-label="${label}">${opts.map(([k, l]) => `<button type="button" role="radio" aria-checked="${cur === k}" class="${cur === k ? 'on' : ''}" tabindex="${cur === k ? 0 : -1}" data-hs${name}="${k}" data-fk="${name}-${k}">${esc(l)}</button>`).join('')}</div>`;
    const small = S.n < SMALL, rateOk = S.n >= MIN_RATE, early = tier(S.n) === 'early'; Hs.early = early;
    const voided = rows.filter(e => e.result === 'void'), fixed = rows.filter(e => (e.raw?.corrections || []).length);
    el.innerHTML = `${statusLine()}<div class="pd-filters">${sports.length > 1 || Hs.sport !== 'all' ? `<div class="cx-row scroll" role="radiogroup" aria-label="Sport">${[['all', 'All sports'], ...sports.map(s => [s, s])].map(([k, l]) => `<button type="button" class="cx" role="radio" aria-checked="${Hs.sport === k}" tabindex="${Hs.sport === k ? 0 : -1}" data-hssport="${esc(k)}" data-fk="sp-${esc(k)}">${esc(l)}</button>`).join('')}</div>` : ''}
        <div class="pd-ctl">${seg('kind', 'Kind of pick', KINDS, Hs.kind)}${seg('days', 'Period', RANGE, Hs.days)}<label class="fl-f hs-ver"><span>Model version</span><select class="inp" data-hsver data-fk="ver"><option value="all">All versions</option>${vers.map(([v, n]) => `<option value="${esc(v)}"${Hs.ver === v ? ' selected' : ''}>${esc(v === RM.BEFORE ? 'Before versioning' : v)} (${n})</option>`).join('')}</select></label><span class="lb hs-at">${Hs.loading ? 'Checking…' : `Record read ${new Date(Hs.at || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}${Hs.err ? ' · the last check failed, showing the earlier reading' : ''}${Hs.propErr ? ' · the props record did not load' : ''}</span><button type="button" class="bt ghost sm" data-hs="reload" data-fk="reload"${Hs.loading ? ' disabled' : ''}>Refresh</button></div></div>
      ${rows.length ? (S.n ? sampleNote(rows) : zeroNote(rows.filter(isWaiting).length)) : ''}
      ${!rows.length ? `<div class="card emp">${ic('bars', 28) || ic('trophy', 28)}<b>No picks in this period</b><p>A pick lands here the moment it is published: a match forecast when the model first makes it, a player prop the first time the Predictions page shows it. Widen the period or choose another sport.</p></div>` : `
      ${recCard(rows, { where: 'history', id: 'history', more: true })}
      ${gradedCard(rows, { where: 'history', id: 'history' })}
      ${coverage(rows)}
      ${unitsChart(rows)}
      ${weekly(rows)}
      ${posEdge(rows)}
      ${byMarket()}
      ${rulesBacktest()}
      ${calSport()}
      ${overdueList(rows)}
      <details class="hs-more" data-hsmore${Hs.more ? ' open' : ''}><summary data-fk="more-sec"><span>${Hs.more ? 'Show less' : 'Show more'}</span><small>How we expected to do, each kind’s record in detail, calibration and the breakdowns</small></summary>
      ${early ? '' : basis(S) + expectation(S)}
      ${twoRecords(rows)}
      ${early ? '' : calibration(rows)}
      ${breakdown(rows)}
      ${voided.length || fixed.length ? `<section class="card hs-card" aria-labelledby="hs-vc-h"><div class="sec-h"><h2 id="hs-vc-h">Voided and corrected</h2><span class="lb">${voided.length} void · ${fixed.length} corrected</span></div>
        ${voided.length ? `<h3 class="hs-h3">Voided selections</h3><p class="lb">Listed, never counted as hits or misses.</p><ul class="hs-vlist">${voided.slice(0, 30).map(e => `<li><b>${esc(e.title)}</b> <span class="lb">${esc([e.sub, e.sport, new Date(e.t * 1000).toLocaleDateString([], { day: 'numeric', month: 'short' })].filter(Boolean).join(' · '))}</span>${e.why ? `<small>${esc(e.why)}</small>` : ''}</li>`).join('')}</ul>` : ''}
        ${fixed.length ? `<h3 class="hs-h3">Corrections</h3><p class="lb">A grade changed after it was first given. The original stays in the pick’s receipt, and every change is also in the <button type="button" class="lk" data-page="status" data-arg="corrections" data-fk="hs-trust">public correction log</button>.</p><ul class="hs-vlist">${fixed.slice(0, 30).map(e => { const c = e.raw.corrections[e.raw.corrections.length - 1];
          return `<li><b>${esc(e.title)}</b> <span class="lb">${esc(STATE_NAME[c.from] || c.from || 'Not graded')} → ${esc(STATE_NAME[c.to] || c.to)}${c.fromActual || c.toActual ? ` (${esc(c.fromActual || '–')} → ${esc(c.toActual || '–')})` : ''} · ${esc(when(c.at))}${c.admin ? ' · by an administrator' : ' · automatic re-check'}</span>${c.why ? `<small>${esc(c.why)}</small>` : ''}</li>` }).join('')}</ul>` : ''}</section>` : ''}
      </details>
      `}
      ${methodology()}`;
    if (act) [...document.querySelectorAll('#pg-history [data-fk]')].find(x => x.dataset.fk === act)?.focus({ preventScroll: true });
  }
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('#pg-history [data-hs],#pg-history [data-hssport],#pg-history [data-hsdays],#pg-history [data-hsres],#pg-history [data-hskind],#pg-history [data-hsby],#pg-history [data-hsrc],#pg-history [data-hstu],#pg-history [data-hscalk],#pg-history [data-hscal]'); if (!t) return; const d = t.dataset;
    if (d.hssport) { Hs.sport = d.hssport; Hs.shown = 20 } else if (d.hsdays != null) { Hs.days = +d.hsdays; Hs.shown = 20 } else if (d.hsres) { Hs.res = d.hsres; Hs.shown = 20 }
    else if (d.hskind) { Hs.kind = d.hskind; Hs.shown = 20 } else if (d.hsby) Hs.by = d.hsby; else if (d.hstu) Hs.tuKind = d.hstu
    else if (d.hscalk) Hs.calKind = d.hscalk; else if (d.hscal) Hs.calKey = d.hscal; else if (d.hs === 'pos') Hs.pos = !Hs.pos; else if (d.hs === 'calretry') Hs.cal = null; else if (d.hs === 'mkretry') Hs.mk = null
    else if (d.hsrc) { Hs.open.has(d.hsrc) ? Hs.open.delete(d.hsrc) : Hs.open.add(d.hsrc) }
    else if (d.hs === 'more') Hs.shown += 40; else if (d.hs === 'reload') { Hs.cal = null; Hs.mk = null; return load(true) } else if (d.hs === 'share') return shareRecord(t);
    draw();
  });
  // the "Show more" fold keeps its state across redraws; the summary bar's buttons scroll to their section
  document.addEventListener('toggle', ev => { const d = ev.target; if (!d.matches?.('#pg-history [data-hsmore]')) return; Hs.more = d.open; const s = d.querySelector('summary > span'); if (s) s.textContent = d.open ? 'Show less' : 'Show more' }, true);
  document.addEventListener('click', ev => { const b = ev.target.closest?.('#pg-history [data-hsjump]'); if (!b) return; const h = document.getElementById(b.dataset.hsjump); if (!h) return;
    h.closest('section')?.scrollIntoView({ behavior: window.flKit?.reduced?.() ? 'auto' : 'smooth', block: 'start' }); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }) });
  // the "Record by" tabs move with the arrow keys
  document.addEventListener('keydown', ev => {
    const t = ev.target.closest?.('#pg-history [data-hsby]'); if (!t || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) return;
    const ks = Object.keys(BY), i = ks.indexOf(Hs.by), n = ev.key === 'Home' ? 0 : ev.key === 'End' ? ks.length - 1 : (i + (ev.key === 'ArrowRight' ? 1 : -1) + ks.length) % ks.length;
    ev.preventDefault(); Hs.by = ks[n]; draw(); document.querySelector(`#pg-history [data-hsby="${ks[n]}"]`)?.focus();
  });
  document.addEventListener('change', ev => { const sel = ev.target.closest?.('#pg-history [data-hsver]'); if (!sel) return; Hs.ver = sel.value; Hs.shown = 20; draw() });
  document.addEventListener('submit', ev => {
    const f = ev.target.closest?.('[data-hsfix]'); if (!f) return; ev.preventDefault();
    const msg = f.querySelector('[data-hsfixmsg]'), body = { kind: f.dataset.kind, key: f.dataset.hsfix, result: f.result.value, actual: f.actual.value.trim(), why: f.why.value.trim() };
    msg.textContent = 'Saving…';
    fetch('/api/admin/grade', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(r => r.json().then(d => ({ ok: r.ok, d }))).then(({ ok, d }) => { if (!ok) { msg.textContent = d.error || 'It wasn’t saved. Try again.'; return }
        msg.textContent = d.changed ? 'Saved. The correction is in the history and the public log.' : 'Nothing changed.'; window.flAdmin?.say?.('Grade corrected.'); load(true) })
      .catch(() => { msg.textContent = 'It wasn’t saved. Check the connection and try again.' });
  });
  window.flPages?.add('history', { title: 'Track record', render, onShow() { load() } });
  window.flHistory = { stats, state: Hs, all, graded, verified, lockBadge, BY, MIN_RATE, EARLY, FULL, tier, load, summary, widget, kindRecord, twoRecords, protoRecord, recCard, gradedCard, overdueList, changelog, methodology, statusLine };
})();
