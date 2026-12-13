/* Floodlight · the landing page signed-out visitors see on the hosted site (drawn by access.js inside #flGate).
   Dec 12 2026 redesign (Agent 8): the product is the centrepiece. A compact headline beside the real interactive chart
   (flchart.js) with a real example, Desmond Bane's game log and the Sleeper lines captured on Dec 12, clearly labelled as
   an example; four short feature rows with small pieces of the real interface drawn from the same games; the record in
   full (real counts from /api/grading/status); the plans (from /api/plans, i.e. plans.json); questions; a last button.
   No section waits to be scrolled to and nothing counts up (Erez, Dec 11).
   Nothing here claims picks will win. Performance is published by the rule in Erez's plan: under 25 graded picks it says
   "Early results"; 25 to 99 shows the record with a limited-sample warning; from 100 the full numbers.
   The sign-in card itself still comes from access.js (card()); this file only gives it a dialog to sit in.
   Styles: rd-landing.css (root .lnd). window.flLanding = { page(), mount(root), open(), close(), help() } */
(() => {
  const { esc } = flCore;
  const T = (n, p) => window.flTrack?.(n, p);
  const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true" width="24" height="24"><rect x="14.5" y="12" width="3" height="18" rx="1" fill="currentColor"/><rect x="5" y="3" width="22" height="10" rx="2" fill="currentColor"/><g fill="var(--accent)"><circle cx="9.5" cy="8" r="2.2"/><circle cx="16" cy="8" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/></g></svg>`;
  const X = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;

  /* ---------- the example: Desmond Bane's real game log (tests/fixtures/real/bane.txt, captured Dec 12 2026) ----------
     Newest first: yymmdd opp H|A W|L score minutes points rebounds assists. Lines are the Sleeper lines captured on Dec 12
     for his next game (at PHI). Factual public sports data; no logos, only the team abbreviation. */
  const LOG = '261211 CHI H L 106-101 34 19 2 2|261206 CLE A W 118-105 35 20 3 3|261203 DAL A W 104-96 36 22 2 2|261129 DET A W 108-101 34 27 6 2|261128 WSH A W 116-91 29 7 3 5|261125 DET H L 104-86 34 21 1 5|261123 WSH A L 116-96 33 17 1 5|261121 BKN A W 113-111 31 21 2 3|261119 PHI H L 121-116 38 15 3 3|261117 BOS A W 115-105 39 24 8 5|261114 MIL H W 107-99 35 21 5 3|261112 UTAH A W 123-108 34 25 3 2|261111 SAC A W 107-100 36 15 6 4|261106 PHX A L 117-104 32 15 6 0|261103 WSH H L 103-94 36 20 3 3|261101 BOS H L 108-97 40 19 2 1|261030 TOR A W 121-114 39 28 2 6|261028 TOR A L 129-99 34 13 5 4|261025 NY A W 111-102 35 22 6 2|261023 MIN H L 115-93 27 5 2 0';
  const GAMES = LOG.split('|').map(r => { const [d, opp, ha, res, score, min, pts, reb, ast] = r.split(' ');
    return { id: 'ex-' + d, date: `20${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4, 6)}T00:00:00`, opp, oppAbbr: opp, home: ha === 'H', res, score, min: +min, s: { pts: +pts, reb: +reb, ast: +ast, pra: +pts + +reb + +ast } } }).reverse();   // oldest first
  const STATS = { pts: ['Points', 17.5, 'points'], reb: ['Rebounds', 3.5, 'rebounds'], ast: ['Assists', 2.5, 'assists'], pra: ['Pts + Reb + Ast', 24.5, 'points + rebounds + assists'] };
  const XL = { pts: 'Points', reb: 'Rebounds', ast: 'Assists' };
  const games = (k, n) => GAMES.slice(-n).map(g => ({ ...g, v: g.s[k], extra: Object.keys(XL).filter(x => x !== k).map(x => ({ k: x, l: XL[x], v: g.s[x] })) }));
  const vals = (k, n, f) => GAMES.slice(-n).filter(f || (() => true)).map(g => g.s[k]);
  const EX = { k: 'pts', n: 10, side: 'over', line: 17.5, chart: null };
  const sum = (v, line, side) => window.flChart ? flChart.summary(v, line, side) : (() => { const d = v.filter(x => x !== line), hit = d.filter(x => side === 'under' ? x < line : x > line).length; return { n: v.length, hit, pct: d.length ? hit / d.length : null } })();
  const pc = x => x == null ? '–' : Math.round(x * 100) + '%';
  const n1 = v => window.flChart ? flChart.num(v) : String(v);
  const tone = p => p == null ? '' : p > .55 ? 'is-good' : p < .45 ? 'is-bad' : '';
  function describe() {   // the shared wording (statread.js) when it is there, so the example reads like the Lab
    const v = vals(EX.k, EX.n), R = window.flRead?.describe?.({ values: v, line: EX.line, side: EX.side, window: `last ${EX.n}` });
    if (R) return { hit: R.words.hit, avg: R.words.avg, sample: R.words.sample, tone: R.tone === 'good' ? 'is-good' : R.tone === 'bad' ? 'is-bad' : '' };
    const s = sum(v, EX.line, EX.side); return { hit: `${EX.side === 'under' ? 'Under' : 'Over'} ${EX.line} in ${s.hit} of last ${EX.n} (${pc(s.pct)})`, avg: '', sample: '', tone: tone(s.pct) };
  }
  const seg = (name, key, items) => `<div class="fl-seg fl-seg--sm" role="group" aria-label="${name}">${items.map(([v, l]) => `<button type="button" data-lx="${key}" data-v="${v}" aria-pressed="${String(EX[key]) === String(v)}">${l}</button>`).join('')}</div>`;
  const caption = () => `Example: Desmond Bane, ${STATS[EX.k][2]}, last ${EX.n} games (to Dec 11). Line from Sleeper, captured Dec 12.`;
  function demo() {
    return `<figure class="lnd-demo lp-ex" id="lpDemo" aria-labelledby="lpDemoCap">
      <div class="lnd-demo-top">
        <div class="lnd-who"><b>Desmond Bane</b><span>ORL · Guard</span></div>
        <span class="lnd-tag">Example</span>
      </div>
      <div class="lnd-ctl">${seg('Stat', 'k', [['pts', 'Points'], ['reb', 'Rebounds'], ['pra', 'PRA']])}${seg('Games', 'n', [[5, 'L5'], [10, 'L10'], [20, 'L20']])}${seg('Side', 'side', [['over', 'Over'], ['under', 'Under']])}</div>
      <p class="lnd-read" id="lpRead"></p>
      <div class="lnd-chart" id="lpChart"></div>
      <figcaption class="lnd-cap" id="lpDemoCap"><span id="lpCapT">${caption()}</span> <span class="lnd-how">Drag the dashed line, or focus its tag and use the arrow keys.</span></figcaption>
    </figure>`;
  }
  function read() {
    const el = document.getElementById('lpRead'); if (!el) return; const d = describe();
    el.innerHTML = `<b class="${d.tone}">${esc(d.hit)}</b>${d.avg ? `<span>${esc(d.avg)}</span>` : ''}${d.sample ? `<span>${esc(d.sample)}</span>` : ''}`;
  }
  function drawChart() {
    const el = document.getElementById('lpChart'); if (!el || !window.flChart) return;
    EX.chart?.destroy?.();
    EX.chart = flChart.create(el, { games: games(EX.k, EX.n), line: EX.line, side: EX.side, label: STATS[EX.k][0], player: 'Desmond Bane',
      height: innerWidth >= 1100 ? 330 : innerWidth >= 640 ? 300 : 260,
      onLine: l => { EX.line = l; read(); T('landing_cta', { where: 'example', once: true }) } });
    read();
  }
  function setEx(key, v) {
    if (key === 'k') { EX.k = v; EX.line = STATS[v][1] } else if (key === 'n') EX.n = +v; else EX.side = v;
    document.querySelectorAll(`#lpDemo [data-lx="${key}"]`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
    EX.chart?.update({ games: games(EX.k, EX.n), line: EX.line, side: EX.side, label: STATS[EX.k][0] });
    document.getElementById('lpCapT').textContent = caption(); read();
    T('landing_cta', { where: 'example', once: true });
  }

  /* ---------- four feature rows, each with a small piece of the real interface, from the same real games ---------- */
  function boardShot() {
    const row = k => { const [l, line] = STATS[k], c = n => { const s = sum(vals(k, n), line, 'over'); return `<td class="num ${tone(s.pct)}">${pc(s.pct)}</td>` };
      return `<tr><th scope="row">${l}</th><td class="num">${line}</td>${c(5)}${c(10)}${c(20)}<td class="lnd-mini">${window.flChart ? flChart.mini(vals(k, 10), { line, side: 'over', w: 96, h: 24, label: l }) : ''}</td></tr>` };
    return `<div class="lnd-shot"><table class="fl-table lnd-tbl"><caption class="sr-only">Example: Desmond Bane's Sleeper lines on Dec 12 and how often each went over</caption>
      <thead><tr><th scope="col">Stat</th><th scope="col" class="num">Line</th><th scope="col" class="num">L5</th><th scope="col" class="num">L10</th><th scope="col" class="num">L20</th><th scope="col"><span class="sr-only">Last 10 games</span></th></tr></thead>
      <tbody>${['pts', 'reb', 'ast', 'pra'].map(row).join('')}</tbody></table></div>`;
  }
  function splitShot() {
    const cut = [['L5', 5], ['L10', 10], ['L20', 20], ['Home', 20, g => g.home], ['Away', 20, g => !g.home]];
    return `<div class="lnd-shot"><dl class="lnd-splits">${cut.map(([l, n, f]) => { const v = vals('pts', n, f), s = sum(v, 17.5, 'over');
      return `<div><dt>${l}</dt><dd><b class="${tone(s.pct)}">${pc(s.pct)}</b><small>${s.hit} of ${s.n}</small></dd></div>` }).join('')}</dl>
      <p class="lnd-shot-f">Desmond Bane, over 17.5 points. Home and away from his last 20 games.</p></div>`;
  }
  function numbersShot() {
    const s = sum(vals('pts', 10), 17.5, 'over');
    return `<div class="lnd-shot lnd-nums"><div><span class="lnd-k">Hit rate <em>history</em></span><b class="${tone(s.pct)}">${pc(s.pct)}</b><small>Over 17.5 in ${s.hit} of the last 10</small></div>
      <div><span class="lnd-k">Model estimate <em>forecast</em></span><b class="is-dim">–</b><small>Shown in the Lab for open lines, with its inputs</small></div></div>`;
  }
  const freshShot = () => `<div class="lnd-shot"><ul class="lnd-src">
      <li><span>Game logs</span><b>League box scores</b><small>Through Dec 11</small></li>
      <li><span>Lines</span><b>Sleeper</b><small>Captured Dec 12</small></li>
      <li><span>Injuries</span><b>Official reports</b><small>Time-stamped</small></li></ul>
      <p class="lnd-shot-f"><i class="lnd-dot" aria-hidden="true"></i>When a source is late, the page says “Some data delayed” and shows what’s missing.</p></div>`;
  const FEATURES = [
    ['Prop Board', 'Every open line in one table', 'Lines from the books and pick’em apps, with the last 5, 10 and 20 games against each. Sort, filter and open any row.', boardShot],
    ['Splits', 'The same line, cut every way', 'Recent form, home and away, and against tonight’s opponent, each with its sample size.', splitShot],
    ['The numbers', 'History and forecast, never mixed', 'Hit rates describe past games. The model estimate is labelled as an estimate and kept apart.', numbersShot],
    ['Sources', 'Every number says where it’s from', 'Each feed shows its source and when it was last checked, on the page and in Trust and data.', freshShot],
  ];

  /* ---------- plans: the server's list (plans.json), short ---------- */
  const money = c => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100);
  function planCard(p, live) {
    const per = p.interval === 'year' ? 'a year' : p.interval === 'month' ? 'a month' : 'forever';
    return `<article class="lnd-plan${p.recommended && p.interval === 'month' ? ' is-lead' : ''}"><h3>${esc(p.name)}</h3>
      <p class="lnd-cost"><b>${p.price_cents ? money(p.price_cents) : '$0'}</b><span>${per}</span></p>
      ${p.blurb ? `<p class="lnd-plan-b">${esc(p.blurb)}</p>` : ''}
      ${p.trial_days && live ? `<p class="lnd-plan-t">${p.trial_days}-day free trial. Cancel any time from your account.</p>` : ''}
      <ul>${(p.features || []).slice(0, 3).map(f => `<li>${esc(f)}</li>`).join('')}</ul></article>`;
  }
  async function loadPlans() {
    const box = document.getElementById('lpPlans'); if (!box) return;
    try {
      const r = await fetch('/api/plans', { credentials: 'same-origin' }); if (!r.ok) throw 0;
      const d = await r.json(), list = Array.isArray(d) ? d : d.plans, live = d.on_sale !== false;   // on_sale: billing.py says paid plans can be bought
      if (!Array.isArray(list) || !list.length) throw 0;
      box.innerHTML = `<div class="lnd-plans">${list.map(p => planCard(p, live)).join('')}</div>
        <p class="lnd-note">${live ? 'No hidden fees. The renewal price is shown before you pay, and you can cancel from your account.' : 'Paid plans aren’t on sale yet, so every account gets all of Floodlight free for now. You’ll see the exact price before paying anything.'}
          <a href="#/pricing" data-page="pricing">Compare plans</a></p>`;
    } catch { box.innerHTML = `<p class="lnd-note">The plans didn’t load. <a href="#/pricing" data-page="pricing">Open the plans page</a>.</p>` }
  }

  /* ---------- verified performance: counts from the grader, published by sample size ----------
     Two records, never one number: game picks (match forecasts) and player props are different kinds of pick, so each
     has its own count, its own sample-size tier (under 25: early results; 25 to 99: small sample; 100+: full) and its
     own baseline: for game picks, always picking the market favourite over the same games; for props, the break-even
     hit rate at the prices units are paid at. The range is the Wilson 95% interval (recordmath.js). */
  const KINDS = [
    ['games', 'matches', 'Game picks', 'Who wins a match, from our game model, locked at kick-off.'],
    ['props', 'props', 'Player props', 'Over or under a player’s line, graded on the line it was published at.']];
  const counts = (s, key, ck) => { const c = s[ck] || {}, r = (s.records || {})[key], won = r ? r.won : (c.won || 0), lost = r ? r.lost : (c.lost || 0), n = won + lost;
    return { r, won, lost, n, t: window.flRecordMath ? flRecordMath.tier(n) : n < 25 ? 'early' : n < 100 ? 'small' : 'full' } };
  function recordCard(s, [key, ck, name, line]) {
    const { r, won, lost, n, t } = counts(s, key, ck), id = `lpRec-${key}`;
    let body;
    if (t === 'early') body = `<p class="lnd-rec-tier"><span class="kit-tag">Early results</span></p>${n ? `<p class="lnd-rec-early"><b>${won}–${lost}</b><span>hits–misses</span></p>` : ''}<p class="lnd-rec-p">${n ? `${n} graded so far.` : 'None graded yet.'} A hit rate is published from 25 graded.</p>`;
    else {
      const iv = window.flRecordMath?.wilson(won, n);
      let base = '';
      if (key === 'games') {
        const f = r && r.fav;
        base = !f || !f.n ? 'Always picking the market favourite: – (no market price was saved for these games)'
          : f.n < 25 ? `Always picking the market favourite: – (${f.n} of these games had a saved market price; shown from 25)`
          : `Always picking the market favourite: ${pc(f.won / f.n)} over the ${f.n} of these games with a saved market price`;
      } else base = r && r.breakEven != null ? `Break-even at the saved prices: ${(r.breakEven * 100).toFixed(1)}% (${r.priced} priced)` : 'Break-even: – (no price was saved for these props)';
      body = `<p class="lnd-rec-tier"><span class="kit-tag">${t === 'small' ? 'Limited sample' : 'Results'}</span></p>
        <dl class="lnd-recnums"><div><dt>Hits</dt><dd>${won}</dd></div><div><dt>Misses</dt><dd>${lost}</dd></div><div><dt>Hit rate</dt><dd>${pc(won / n)}</dd></div></dl>
        <ul class="lnd-recbase">${iv ? `<li>With ${n} graded, the hit rate is likely between ${pc(iv[0])} and ${pc(iv[1])}.</li>` : ''}<li>${esc(base)}</li></ul>
        ${t === 'small' ? '<p class="lnd-rec-p">A limited sample: expect this to move a lot. Full reporting starts at 100.</p>' : ''}`;
    }
    return `<article class="lp-rec-k lnd-rec-k" aria-labelledby="${id}" data-rec="${key}" data-n="${n}"><h3 id="${id}">${name}</h3><p class="lnd-rec-what">${line}</p>${body}</article>`;
  }
  /* U2: "Loading" sits in a small status line; after 8 seconds it turns into a slow state with Try again */
  const REC_SLOW = 8000;
  async function loadRecord() {
    const box = document.getElementById('lpRecord'); if (!box) return;
    const run = (L.rec = (L.rec || 0) + 1);
    box.removeAttribute('data-slow'); box.innerHTML = '<p class="lnd-wait" role="status">Loading the record…</p>';
    const slow = setTimeout(() => { if (run !== L.rec) return; box.dataset.slow = '1';
      box.innerHTML = '<div class="lnd-rec-slow"><p role="status">The record is taking longer than usual to load.</p><button type="button" class="fl-btn" data-lp="record">Try again</button></div>' }, REC_SLOW);
    let s;
    try { const r = await fetch('/api/grading/status', { credentials: 'same-origin' }); if (!r.ok) throw 0; s = await r.json() } catch { s = null }
    clearTimeout(slow); if (run !== L.rec) return;
    if (!s) { box.innerHTML = `<p class="lnd-rec-empty">The record didn’t load just now. Members can always see it in the Track record.</p>`; return }
    const add = k => (s.matches?.[k] || 0) + (s.props?.[k] || 0);
    const push = add('push'), voided = add('void'), waiting = add('published') + add('locked') + add('started') + add('pending');
    const last = s.lastGraded ? new Date(s.lastGraded * 1000).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) : '';
    box.innerHTML = `<div class="lnd-rec-two">${KINDS.map(k => recordCard(s, k)).join('')}</div>
      <ul class="lnd-recmeta"><li>Two separate records: a hit rate is never added up across game picks and player props.</li>${waiting ? `<li>${waiting} waiting for their games</li>` : ''}${push + voided ? `<li>${push} ${push === 1 ? 'push' : 'pushes'} and ${voided} voided, not counted as hits or misses</li>` : ''}${last ? `<li>Last graded ${esc(last)}</li>` : ''}<li>Past results don’t guarantee future ones.</li></ul>`;
    proof(s, waiting);
  }
  /* The strip under the hero: the same public counts. A hit rate only from 25 graded picks of that kind (hits–misses
     before that), "limited sample" under 100, and the two kinds are never added into one rate. With nothing graded and
     nothing waiting, it keeps the three rules it started with. */
  function proof(s, waiting) {
    const el = document.getElementById('lpProof'); if (!el) return;
    const kind = ([key, ck, name]) => { const { won, lost, n, t } = counts(s, key, ck);
      return { name, n, fig: !n ? '–' : t === 'early' ? `${won}–${lost}` : pc(won / n), sub: !n ? 'none graded yet' : t === 'early' ? 'hits–misses, early results' : `${won}–${lost}${t === 'small' ? ' · limited sample' : ''}` } };
    const [g, p] = KINDS.map(kind), total = g.n + p.n;
    if (!total && !waiting) return;
    const cell = (fig, label, sub) => `<div class="lnd-proof-c"><dt>${label}</dt><dd><b>${fig}</b><small>${sub}</small></dd></div>`;
    el.innerHTML = `<dl class="lnd-proof-l">${cell(total, 'Picks graded', 'in public, misses included')}${cell(g.fig, g.name, g.sub)}${cell(p.fig, p.name, p.sub)}${cell(waiting, 'Locked and waiting', 'for their games to finish')}</dl>`;
    el.dataset.live = '1';
  }

  const FAQ = [
    ['Does Floodlight take bets?', 'No. Floodlight never takes or places bets and never holds money. It shows research. What you do with it is up to you.'],
    ['Will it tell me which picks will win?', 'No one can. Floodlight shows the evidence behind a line: how often it has cleared, the splits, injuries and how the line moved. Predictions are estimates, and every one is graded in public, misses included.'],
    ['Where does the data come from?', 'League and team feeds for scores, schedules and box scores; sportsbooks and pick’em apps for lines and prices; official injury reports. Each source’s freshness is shown on the Trust and data page, and corrections are logged there.'],
    ['How are predictions graded?', 'A prediction is saved before its game starts and can’t be changed. After the final, it is graded from the official result as a hit, miss, push or void. If a grade was wrong, the correction is shown next to it.'],
    ['What if I can’t get into my account?', 'Use Help and contact at the bottom of this page. Tell us your username and an email to reach you, and we’ll answer within one business day.'],
    ['Who can use it?', 'Floodlight is for adults. Where it covers betting lines, you must be 21 or older and follow the law where you live.'],
  ];
  const SPORTS = 'NBA, NFL, MLB, NHL, WNBA, college sports, soccer, tennis, UFC and boxing';

  function page() {
    return `<div class="lnd">
      <a class="skip lnd-skip" href="#lpMain">Skip to content</a>
      <header class="lnd-nav"><div class="lnd-nav-in"><a class="lnd-brand" href="#lpMain" translate="no">${LOGO}<span>Floodlight</span></a>
        <nav aria-label="Landing page"><a href="#lpFeat">Product</a><a href="#lpTrust">Track record</a><a href="#lpPrice">Pricing</a><button type="button" data-lp="help">Help</button></nav>
        <div class="lnd-nav-acts"><button type="button" class="fl-btn fl-btn--ghost" data-g="login" data-lp-where="nav">Sign in</button><button type="button" class="fl-btn fl-btn--primary" data-g="signup" data-lp-where="nav">Start free</button></div></div></header>
      <main id="lpMain" tabindex="-1">
        <section class="lnd-hero" aria-labelledby="lpH1">
          <div class="lnd-hero-t">
            <h1 id="lpH1">Every line, checked against every game</h1>
            <p class="lnd-lead">See how a player did against tonight’s line in each recent game, compare the books, and check our own predictions, graded in public with the misses left in.</p>
            <div class="lnd-cta"><button type="button" class="fl-btn fl-btn--primary fl-btn--lg" data-g="signup" data-lp-where="hero">Create a free account</button><a class="fl-btn fl-btn--lg lnd-sec" href="#lpTrust" data-lp-where="record">See the track record</a></div>
            <p class="lnd-fine">Free to start, no card needed. For adults 21 and over.</p>
          </div>
          ${demo()}
        </section>
        <section class="lnd-proof" id="lpProof" aria-label="The record in brief">
          <ul class="lnd-proof-l lnd-rules"><li><b>Locked before the start</b><small>A prediction can’t be edited once it is published</small></li><li><b>Graded from official results</b><small>Hit, miss, push or void, after the final</small></li><li><b>Misses stay on the record</b><small>Nothing is quietly removed</small></li></ul>
        </section>
        <section class="lnd-feats" id="lpFeat" aria-labelledby="lpFeatH" tabindex="-1">
          <header class="lnd-sec-h"><h2 id="lpFeatH">What you can check</h2><p>Covers ${SPORTS}.</p></header>
          ${FEATURES.map(([k, h, p, shot], i) => `<article class="lnd-feat" aria-labelledby="lpF${i}"><div class="lnd-feat-t"><p class="lnd-feat-k">${k}</p><h3 id="lpF${i}">${h}</h3><p>${p}</p></div>${shot()}</article>`).join('')}
        </section>
        <section class="lnd-trust" id="lpTrust" aria-labelledby="lpTrustH" tabindex="-1">
          <header class="lnd-sec-h"><h2 id="lpTrustH">A track record you can check</h2>
            <p>Predictions are locked before the start, graded from official results and never quietly removed. A hit rate is only published once enough are graded to mean something.</p></header>
          <div class="lnd-rec" id="lpRecord"><p class="lnd-wait" role="status">Loading the record…</p></div>
          <ul class="lnd-tiers"><li><b>Under 25 graded</b>early results only</li><li><b>25 to 99 graded</b>shown with a limited-sample warning</li><li><b>100 or more</b>full reporting by sport, market and confidence</li></ul>
        </section>
        <section class="lnd-price" id="lpPrice" aria-labelledby="lpPriceH" tabindex="-1">
          <header class="lnd-sec-h"><h2 id="lpPriceH">Pricing</h2><p>There is always a free plan.</p></header>
          <div id="lpPlans"><p class="lnd-wait" role="status">Loading plans…</p></div>
        </section>
        <section class="lnd-faq" aria-labelledby="lpFaqH">
          <header class="lnd-sec-h"><h2 id="lpFaqH">Questions</h2></header>
          <div class="lnd-faq-l">${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
        </section>
        <section class="lnd-end" aria-labelledby="lpEndH">
          <h2 id="lpEndH">Start with the free plan</h2>
          <p>Create an account in under a minute and look around before deciding anything.</p>
          <button type="button" class="fl-btn fl-btn--primary fl-btn--lg" data-g="signup" data-lp-where="end">Create a free account</button>
          <p class="lnd-fine">Free to start, no card needed. For adults 21 and over.</p>
        </section>
      </main>
      <footer class="lnd-foot">
        <p>Floodlight shows research, not betting advice. Past results don’t guarantee future results. 21+. If gambling stops being fun, call or text 1-800-GAMBLER.</p>
        <nav aria-label="Policies and help"><a href="#/legal/terms">Terms</a><a href="#/legal/privacy">Privacy</a><a href="#/legal/cookies">Cookies</a><a href="#/legal/refunds">Refunds</a><a href="#/legal/disclaimer">Prediction disclaimer</a><a href="#/legal/data-sources">Data sources</a><button type="button" data-lp="help">Help and contact</button></nav>
      </footer>
      <dialog class="lp-dlg lnd-dlg" id="flgDlg" aria-labelledby="flgDlgH">
        <h2 class="sr-only" id="flgDlgH">Your Floodlight account</h2>
        <button type="button" class="fl-btn fl-btn--ghost fl-btn--icon lnd-dlg-x" data-lp="close" aria-label="Close">${X}</button>
        <div id="flgSlot"></div>
      </dialog>
    </div>`;
  }

  /* ---------- help while signed out: get back into an account, billing, or a question ---------- */
  function helpForm(msg) {
    return `<div class="flg-card lp-help" id="lpHelp"><h2 class="flg-h">Contact support</h2>
      <p>Can’t get into your account, or have a question before joining? Leave your email and we’ll answer within one business day.</p>
      <form id="lpHelpForm" novalidate>
        <label for="lpHk">What do you need?</label>
        <select class="inp" id="lpHk" name="kind"><option value="account">I can’t get into my account</option><option value="billing">A billing question</option><option value="question">Something else</option></select>
        <label for="lpHe">Email</label><input class="inp" id="lpHe" name="email" type="email" autocomplete="email" spellcheck="false" required placeholder="you@example.com…">
        <label for="lpHt">What happened?</label><textarea class="inp" id="lpHt" name="text" rows="4" maxlength="4000" required placeholder="Your username, if you have one, and what you tried…"></textarea>
        <input type="text" name="website" tabindex="-1" autocomplete="off" class="lp-hp" aria-hidden="true">
        <button class="btn" type="submit">Send to support</button>
      </form>
      <div class="flg-err" role="alert">${esc(msg || '')}</div>
      <button type="button" class="flg-forgot" data-g="login">Back to log in</button></div>`;
  }

  const L = { from: null, ready: false };
  function dlg() { return document.getElementById('flgDlg') }
  function open(from) {
    const d = dlg(); if (!d) return;
    L.from = from || document.activeElement;
    if (!d.open) { try { d.showModal() } catch { d.setAttribute('open', '') } }
    (d.querySelector('#flgSlot input:not([type=hidden]):not([tabindex="-1"]), #flgSlot button') || d.querySelector('.lnd-dlg-x'))?.focus();
  }
  function close() { const d = dlg(); if (d?.open) d.close() }
  function help(msg) { const s = document.getElementById('flgSlot'); if (!s) return; s.innerHTML = helpForm(msg); open() }

  function mount(root) {
    // drawn again after Plans or a policy (access.js): paint the pieces each time, add the listeners once
    drawChart(); loadRecord(); loadPlans();
    const d = dlg();
    d?.addEventListener('close', () => { if (L.from?.isConnected) L.from.focus() });
    d?.addEventListener('click', ev => { if (ev.target === d) close() });   // a click on the backdrop
    const stuck = () => root.querySelector('.lnd-nav')?.classList.toggle('stuck', scrollY > 8);
    if (L.ready) return stuck(); L.ready = true;
    addEventListener('scroll', stuck, { passive: true }); stuck();
    T('landing_view', { once: true });
    root.addEventListener('click', ev => {
      const w = ev.target.closest?.('[data-lp-where]'); if (w) T('landing_cta', { where: w.dataset.lpWhere });
      const x = ev.target.closest?.('[data-lx]'); if (x) return setEx(x.dataset.lx, x.dataset.v);
      const a = ev.target.closest?.('[data-lp]')?.dataset.lp;
      if (a === 'close') return close();
      if (a === 'help') return help();
      if (a === 'record') return loadRecord();
      const jump = ev.target.closest?.('a[href^="#lp"]');
      if (jump) { const t = document.querySelector(jump.getAttribute('href')); if (t) { ev.preventDefault(); t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); t.focus({ preventScroll: true }) } }
    });
    root.addEventListener('submit', async ev => {
      if (ev.target.id !== 'lpHelpForm') return; ev.preventDefault();
      const f = ev.target, btn = f.querySelector('button[type=submit]'), err = document.querySelector('#lpHelp .flg-err');
      const body = { kind: f.kind.value, email: f.email.value.trim(), text: f.text.value.trim(), website: f.website.value, vid: window.flTrack?.vid?.() || '',
        context: { page: 'landing', device: window.flTrack?.device?.() || '', tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '', lang: navigator.language || '' } };
      if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(body.email)) { err.textContent = 'Add the email address we should answer.'; return f.email.focus() }
      if (body.text.length < 10) { err.textContent = 'Describe what happened in a sentence or two.'; return f.text.focus() }
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const r = await fetch('/api/support/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
        const out = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(out.error || 'It didn’t send.');
        const t = out.ticket || {};
        document.getElementById('flgSlot').innerHTML = `<div class="flg-card" id="lpHelpDone"><h2 class="flg-h" tabindex="-1">Ticket ${esc(t.id || '')} received</h2>
          <p>We’ll answer at ${esc(body.email)} within ${t.replyDays || 1} business day${(t.replyDays || 1) === 1 ? '' : 's'}. Keep the ticket number in case you need to follow up.</p>
          <button type="button" class="btn" data-lp="close">Done</button></div>`;
        document.querySelector('#lpHelpDone .flg-h')?.focus();
      } catch (e) { btn.disabled = false; btn.textContent = 'Send to support'; err.textContent = `${e.message} Your message is still here, so try again in a minute.` }
    });
  }

  window.flLanding = { page, mount, open, close, help };
})();
