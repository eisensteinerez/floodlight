/* Floodlight · the landing page signed-out visitors see on the hosted site (drawn by access.js inside #flGate).
   It answers four things in order: what Floodlight is, why it is useful, why to trust it, and what it costs.
   Sections: a centred hero over the product window (a sample prop board and a player's game log that work: choose a
   player, drag the line), the record in brief, three features, the record in full (real counts from
   /api/grading/status), how it works, plans (from /api/plans when paid plans are on, otherwise the planned prices
   marked as not on sale yet), questions, and a last sign-up button. Sections fade in and numbers count up once
   (motion.js), unless the visitor asks for reduced motion.
   Nothing here claims picks will win. Performance is published by the rule in Erez's plan: under 25 graded picks it
   says "Early results"; 25 to 99 shows the record with a limited-sample warning; from 100 the full numbers.
   The sign-in card itself still comes from access.js (card()); this file only gives it a dialog to sit in.
   window.flLanding = { page(), mount(root), open(), close(), help() } */
(() => {
  const { esc } = flCore;
  const T = (n, p) => window.flTrack?.(n, p);
  const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true" width="28" height="28"><rect x="14.5" y="12" width="3" height="18" rx="1" fill="currentColor"/><rect x="5" y="3" width="22" height="10" rx="2" fill="currentColor"/><g fill="var(--accent)"><circle cx="9.5" cy="8" r="2.2"/><circle cx="16" cy="8" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/></g></svg>`;
  const X = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`;

  /* ---------- the product window: a prop board and a player's game log, working ----------
     Sample players with sample numbers, labelled as such: nothing here is a real line or a real result. Choosing a row
     opens that player's last 20 games; moving the line recounts every hit rate, in the board as well. Newest game on
     the right. */
  const SAMPLES = [
    { id: 'g', name: 'Sample guard', ini: 'SG', stat: 'Points', unit: 'points', line: 24.5, span: 8, top: 36, games: [19, 31, 24, 22, 28, 17, 26, 30, 21, 25, 33, 23, 27, 20, 29, 24, 32, 26, 22, 28] },
    { id: 'f', name: 'Sample forward', ini: 'SF', stat: 'Rebounds', unit: 'rebounds', line: 8.5, span: 4, top: 15, games: [7, 11, 9, 6, 10, 12, 8, 9, 13, 7, 10, 9, 5, 11, 8, 10, 12, 9, 7, 11] },
    { id: 'p', name: 'Sample playmaker', ini: 'SP', stat: 'Assists', unit: 'assists', line: 7.5, span: 4, top: 14, games: [8, 9, 6, 10, 7, 8, 9, 5, 8, 11, 7, 9, 6, 8, 10, 7, 9, 12, 8, 6] },
    { id: 'w', name: 'Sample wing', ini: 'SW', stat: '3-pointers', unit: '3-pointers', line: 2.5, span: 2, top: 6, games: [3, 1, 4, 2, 3, 5, 2, 3, 1, 4, 3, 2, 3, 0, 4, 3, 2, 5, 3, 3] },
    { id: 'b', name: 'Sample big', ini: 'SB', stat: 'Points + rebounds', unit: 'points and rebounds', line: 31.5, span: 8, top: 46, games: [29, 35, 27, 33, 38, 30, 26, 34, 31, 36, 28, 33, 40, 29, 32, 35, 27, 37, 30, 34] },
  ];
  const EX = { s: SAMPLES[0], line: SAMPLES[0].line, lines: Object.fromEntries(SAMPLES.map(s => [s.id, s.line])) };
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  const med = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2 };
  const fmt1 = x => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, '');
  const hits = (s, line, n) => s.games.slice(-n).filter(x => x > line).length;
  /* the same hit-rate tones as flKit.tone (kit.js is not in the landing bundle, so the five steps are repeated here) */
  const tone = r => r >= .7 ? 'is-hit2' : r >= .55 ? 'is-hit' : r > .45 ? 'is-even' : r > .3 ? 'is-miss' : 'is-miss2';
  const chip = (s, line, n) => { const h = hits(s, line, n); return `<span class="lp-hr ${tone(h / n)}"><b>${Math.round(h / n * 100)}%</b><small>${h}/${n}</small></span>` };
  const boardRow = s => { const line = EX.lines[s.id], on = s === EX.s;
    return `<tr class="${on ? 'on' : ''}" data-row="${s.id}"><th scope="row"><button type="button" data-lp-s="${s.id}" aria-pressed="${on}"><span class="lp-av" aria-hidden="true">${s.ini}</span><span class="lp-who"><b>${s.name}</b><small>${s.stat}</small></span></button></th>
      <td class="lp-ln">${line}</td><td>${chip(s, line, 5)}</td><td>${chip(s, line, 10)}</td><td class="lp-l20">${chip(s, line, 20)}</td></tr>` };
  function bars(s, line) {
    return `${s.games.map((v, i) => `<i class="${v > line ? 'ov' : ''}" style="--h:${(v / s.top * 100).toFixed(2)}%;--d:${i * 22}ms" data-v="${v}"></i>`).join('')}<span class="lp-line"><em id="lpLineTag">${line}</em></span>`;
  }
  function productWindow() {
    const s = EX.s;
    return `<div class="lp-win" id="lpWin">
      <div class="lp-win-bar"><span class="lp-win-t">Prop board</span><span class="lp-win-pill" aria-hidden="true">Basketball</span><span class="kit-tag lp-ex-tag">Sample data</span></div>
      <div class="lp-win-b">
        <div class="lp-board">
          <table aria-label="Sample prop board. Choose a player to see their games.">
            <thead><tr><th scope="col">Player</th><th scope="col">Line</th><th scope="col"><abbr title="Last 5 games">L5</abbr></th><th scope="col"><abbr title="Last 10 games">L10</abbr></th><th scope="col" class="lp-l20"><abbr title="Last 20 games">L20</abbr></th></tr></thead>
            <tbody id="lpBoard">${SAMPLES.map(boardRow).join('')}</tbody></table>
          <p class="lp-board-f">Hit rate over each window: how often the player cleared the line.</p>
        </div>
        <figure class="lp-ex" aria-labelledby="lpExCap">
          <div class="lp-ex-top"><span class="lp-ex-av" aria-hidden="true" id="lpExAv">${s.ini}</span><div><b id="lpExName">${s.name}</b><span id="lpExStat">${s.stat}, last 20 games</span></div></div>
          <div class="lp-bars" id="lpBars" style="--at:${(EX.line / s.top * 100).toFixed(2)}%" aria-hidden="true">${bars(s, EX.line)}</div>
          <ul class="kit-gl-key lp-key" aria-hidden="true"><li><i class="o"></i>Cleared the line</li><li><i class="u"></i>Fell short</li><li><i class="l"></i>The line</li></ul>
          <label class="lp-slide" for="lpLine"><span>Move the line</span>
            <input type="range" id="lpLine" min="${s.line - s.span}" max="${s.line + s.span}" step="1" value="${EX.line}" aria-valuetext="Line ${EX.line} ${s.unit}"></label>
          <dl class="lp-rates" id="lpRates"></dl>
          <figcaption id="lpExCap" class="lp-cap">Solid bars cleared the line, outlined bars fell short. The Lab shows every player, team and stat this way.</figcaption>
          <p class="sr-only" role="status" aria-live="polite" id="lpSay"></p>
        </figure>
      </div></div>`;
  }
  function paintExample(line) {
    const s = EX.s, el = document.getElementById('lpBars'), rates = document.getElementById('lpRates'); if (!el || !rates) return;
    EX.line = EX.lines[s.id] = line;
    el.style.setProperty('--at', (line / s.top * 100).toFixed(2) + '%');
    document.getElementById('lpLineTag').textContent = line;
    el.querySelectorAll('i').forEach(b => b.classList.toggle('ov', +b.dataset.v > line));
    const rows = [['Last 5', hits(s, line, 5), 5], ['Last 10', hits(s, line, 10), 10], ['Last 20', hits(s, line, 20), 20]];
    rates.innerHTML = rows.map(([k, h, n]) => `<div class="${tone(h / n)}"><dt>${k}</dt><dd><b>${Math.round(h / n * 100)}%</b><small>${h} of ${n}</small></dd></div>`).join('')
      + `<div class="is-avg"><dt>Average</dt><dd><b>${fmt1(avg(s.games))}</b><small>median ${fmt1(med(s.games))}</small></dd></div>`;
    const tr = document.querySelector(`#lpBoard tr[data-row="${s.id}"]`); if (tr) tr.outerHTML = boardRow(s);
    return rows;
  }
  function pickSample(id, focus) {
    const s = SAMPLES.find(x => x.id === id); if (!s || s === EX.s) return;
    EX.s = s; EX.line = EX.lines[s.id];
    document.getElementById('lpBoard').innerHTML = SAMPLES.map(boardRow).join('');
    document.getElementById('lpExAv').textContent = s.ini; document.getElementById('lpExName').textContent = s.name; document.getElementById('lpExStat').textContent = `${s.stat}, last 20 games`;
    const el = document.getElementById('lpBars'), range = document.getElementById('lpLine');
    el.innerHTML = bars(s, EX.line);
    range.min = s.line - s.span; range.max = s.line + s.span; range.value = EX.line; range.setAttribute('aria-valuetext', `Line ${EX.line} ${s.unit}`);
    const rows = paintExample(EX.line);
    if (focus) document.querySelector(`#lpBoard [data-lp-s="${s.id}"]`)?.focus();
    document.getElementById('lpSay').textContent = `${s.name}, ${s.stat}, line ${EX.line}: over in ${rows[1][1]} of the last 10 and ${rows[2][1]} of the last 20.`;
  }

  /* ---------- three features, each with a small honest picture of the real screen ---------- */
  const G = SAMPLES[0];
  const shots = {
    board: `<div class="lp-shot lp-mini-board" aria-hidden="true">
        ${SAMPLES.slice(0, 3).map(s => `<div class="lp-mb"><span class="lp-av">${s.ini}</span><span class="lp-who"><b>${s.name}</b><small>${s.stat} ${s.line}</small></span>${chip(s, s.line, 10)}</div>`).join('')}
        <p class="lp-shot-f">Books and pick’em apps on one screen</p></div>`,
    rates: `<div class="lp-shot lp-mini-rates" aria-hidden="true">
        <div class="lp-mr">${[5, 10, 20].map(n => { const h = hits(G, G.line, n); return `<span class="${tone(h / n)}"><small>L${n}</small><b>${Math.round(h / n * 100)}%</b><em>${h} of ${n}</em></span>` }).join('')}</div>
        <div class="lp-mbars" style="--at:${(G.line / G.top * 100).toFixed(2)}%">${G.games.slice(-10).map(v => `<i class="${v > G.line ? 'ov' : ''}" style="--h:${(v / G.top * 100).toFixed(2)}%"></i>`).join('')}<span></span></div>
        <p class="lp-shot-f">Sample guard, over ${G.line} points</p></div>`,
    receipt: `<div class="lp-shot lp-receipt" aria-hidden="true">
        <div class="lp-shot-h"><b>Prediction receipt</b><span class="kit-tag">Example</span></div>
        <dl><div><dt>Pick</dt><dd>Sample guard over 24.5 points</dd></div>
          <div><dt>Published</dt><dd>4:12 PM, locked before the start</dd></div>
          <div><dt>Line and price</dt><dd>24.5 at −110</dd></div>
          <div><dt>Result</dt><dd><span class="kit-tag is-hit">Hit</span> 27 points</dd></div>
          <div><dt>Closing line</dt><dd>25.5</dd></div></dl></div>`,
  };
  const FEATURES = [
    ['board', 'Research boards', 'Look up any player, team or prop in the Lab. Compare lines from the books and pick’em apps on one screen, and save the boards you come back to.'],
    ['rates', 'L5, L10 and L20 hit rates', 'See every recent game against the line. Last 5, 10 and 20 games, this season, home and away, and against tonight’s opponent, side by side.'],
    ['receipt', 'A transparent track record', 'Each prediction is saved with its line, price and time before the game starts, and it can’t be edited afterwards. After the final, it is graded from the official result. The record keeps the misses next to the hits.'],
  ];
  /* also inside: the two things around the research */
  const ALSO = [
    ['Live match centre', 'Scores across soccer, NFL, NBA, WNBA, MLB, NHL, college sports, tennis, UFC and boxing. Open any game for the box score, lineups, injuries and play by play.'],
    ['Alerts', 'Follow a team, a player or a pick. Floodlight tells you when a line moves, an injury report changes, a game is about to start or a prediction is graded.'],
  ];
  const STEPS = [
    ['Look it up', 'Search a player, a team or a prop. The Lab opens every recent game against the line.'],
    ['Read the evidence', 'Hit rates over the last 5, 10 and 20 games, the splits, injuries, and how the line moved across the books.'],
    ['Follow it to the final', 'Follow a team, a player or a pick. Predictions are locked before the start and graded from the official result, misses included.'],
  ];
  const SPORTS = ['Soccer', 'NFL', 'NBA', 'WNBA', 'MLB', 'NHL', 'College sports', 'Tennis', 'UFC', 'Boxing'];

  /* ---------- plans: the server's list when paid plans are on, the planned prices otherwise ---------- */
  const PLANNED = [
    { id: 'free', name: 'Free', price_cents: 0, interval: null, features: ['Live scores and match centre', 'Player profiles', 'Five Lab searches a day', 'One saved board'] },
    { id: 'plus', name: 'Plus', price_cents: 499, interval: 'month', trial_days: 7, features: ['Unlimited Lab searches and boards', 'Last 5, 10, 20 and season splits', 'Line movement and book comparison', 'Predictions with full Pick history', 'Advanced alerts'] },
    { id: 'plus_annual', name: 'Plus, yearly', price_cents: 2999, interval: 'year', trial_days: 7, features: ['Everything in Plus', 'About $2.50 a month, billed once a year'] },
    { id: 'group', name: 'Group', price_cents: 999, interval: 'month', features: ['Plus for five accounts', 'Private prediction competitions'] },
  ];
  const money = c => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100);
  function planCard(p, live) {
    const per = p.interval === 'year' ? 'a year' : p.interval === 'month' ? 'a month' : '';
    return `<article class="lp-plan${p.id === 'plus' ? ' lead' : ''}"><h3>${esc(p.name)}</h3>
      <p class="lp-price"><b>${p.price_cents ? money(p.price_cents) : '$0'}</b>${per ? `<span>${per}</span>` : '<span>forever</span>'}</p>
      ${p.trial_days && live ? `<p class="lb">${p.trial_days}-day free trial, then ${money(p.price_cents)} ${per}. Cancel any time from your account.</p>` : ''}
      <ul>${(p.features || []).slice(0, 6).map(f => `<li>${esc(f)}</li>`).join('')}</ul></article>`;
  }
  function drawPlans(list, live) {
    const box = document.getElementById('lpPlans'); if (!box) return;
    box.innerHTML = `<div class="lp-plans">${list.map(p => planCard(p, live)).join('')}</div>
      <p class="lp-note">${live ? 'Prices include no hidden fees. Your renewal price is shown before you pay, and you can cancel from your account without contacting support.'
        : 'Paid plans aren’t on sale yet. Every account gets all of Floodlight free while the prediction record builds. When plans start, you’ll see the exact price before paying anything.'}</p>
      ${live ? '<a class="bt ghost" href="/pricing">Compare plans in detail</a>' : ''}`;
  }
  async function loadPlans() {
    try {
      const r = await fetch('/api/plans', { credentials: 'same-origin' }); if (!r.ok) throw 0;
      const d = await r.json(), list = Array.isArray(d) ? d : d.plans;
      if (!Array.isArray(list) || !list.length || d.on_sale === false) throw 0;   // on_sale: billing.py says paid plans can be bought
      drawPlans(list, true);
    } catch { drawPlans(PLANNED, false) }
  }

  /* ---------- verified performance: counts from the grader, published by sample size ----------
     Two records, never one number: game picks (match forecasts) and player props are different kinds of pick, so each
     has its own count, its own sample-size tier (under 25: early results; 25 to 99: small sample; 100+: full) and its
     own baseline: for game picks, always picking the market favourite over the same games; for props, the break-even
     hit rate at the prices units are paid at. The range is the Wilson 95% interval (recordmath.js). */
  const KINDS = [
    ['games', 'matches', 'Game picks', 'Who wins a match, from our game model, locked at kick-off.'],
    ['props', 'props', 'Player props', 'Over or under a player’s line, graded on the line it was published at.']];
  function recordCard(s, [key, ck, name, line]) {
    const R = window.flRecordMath, c = s[ck] || {}, r = (s.records || {})[key];
    const won = r ? r.won : (c.won || 0), lost = r ? r.lost : (c.lost || 0), n = won + lost;
    const id = `lpRec-${key}`, t = R ? R.tier(n) : n < 25 ? 'early' : n < 100 ? 'small' : 'full';
    let body;
    if (t === 'early') body = `<p class="lp-rec-tier"><span class="kit-tag">Early results</span></p>${n ? `<p class="lp-rec-early"><b>${won}–${lost}</b><span>hits–misses</span></p>` : ''}<p>${n ? `${n} graded so far.` : 'None graded yet.'} A hit rate is published from 25 graded.</p>`;
    else {
      const iv = R && R.wilson(won, n), pc = v => `${Math.round(v * 100)}%`;
      let base = '';
      if (key === 'games') {
        const f = r && r.fav;
        base = !f || !f.n ? 'Always picking the market favourite: – (no market price was saved for these games)'
          : f.n < 25 ? `Always picking the market favourite: – (${f.n} of these games had a saved market price; shown from 25)`
          : `Always picking the market favourite: ${pc(f.won / f.n)} over the ${f.n} of these games with a saved market price`;
      } else base = r && r.breakEven != null ? `Break-even at the saved prices: ${(r.breakEven * 100).toFixed(1)}% (${r.priced} priced)` : 'Break-even: – (no price was saved for these props)';
      body = `<p class="lp-rec-tier"><span class="kit-tag">${t === 'small' ? 'Limited sample' : 'Results'}</span></p>
        <dl class="lp-recnums"><div><dt>Hits</dt><dd data-count="lp-${key}-w">${won}</dd></div><div><dt>Misses</dt><dd data-count="lp-${key}-l">${lost}</dd></div><div class="lp-rec-rate"><dt>Hit rate</dt><dd data-count="lp-${key}-r">${pc(won / n)}</dd></div></dl>
        <ul class="lp-recbase">${iv ? `<li>With ${n} graded, the hit rate is likely between ${pc(iv[0])} and ${pc(iv[1])}.</li>` : ''}<li>${esc(base)}</li></ul>
        ${t === 'small' ? '<p class="lp-rec-note">A limited sample: expect this to move a lot. Full reporting starts at 100.</p>' : ''}`;
    }
    return `<article class="lp-rec-k" aria-labelledby="${id}" data-rec="${key}" data-n="${n}"><h3 class="lp-rec-h" id="${id}">${name}</h3><p class="lp-rec-what">${line}</p>${body}</article>`;
  }
  /* U2: "Loading" sits in a small status line; after 8 seconds it turns into a slow state with Try again */
  const REC_SLOW = 8000;
  async function loadRecord() {
    const box = document.getElementById('lpRecord'); if (!box) return;
    const run = (L.rec = (L.rec || 0) + 1);
    box.removeAttribute('data-slow'); box.innerHTML = '<p class="lb lp-rec-wait" role="status">Loading the record…</p>';
    const slow = setTimeout(() => { if (run !== L.rec) return; box.dataset.slow = '1';
      box.innerHTML = '<div class="lp-rec-slow"><p role="status">The record is taking longer than usual to load.</p><button type="button" class="bt ghost sm" data-lp="record">Try again</button></div>' }, REC_SLOW);
    let s;
    try { const r = await fetch('/api/grading/status', { credentials: 'same-origin' }); if (!r.ok) throw 0; s = await r.json() } catch { s = null }
    clearTimeout(slow); if (run !== L.rec) return;
    if (!s) { box.innerHTML = `<p class="lp-rec-empty">The pick record couldn’t be loaded just now. It is public to members in Pick history.</p>`; return }
    const sum = k => (s.matches?.[k] || 0) + (s.props?.[k] || 0);
    const push = sum('push'), voided = sum('void'), waiting = sum('published') + sum('locked') + sum('started') + sum('pending');
    const last = s.lastGraded ? new Date(s.lastGraded * 1000).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) : '';
    box.innerHTML = `<div class="lp-rec-two">${KINDS.map(k => recordCard(s, k)).join('')}</div>
      <p class="lp-rec-fine">Two separate records: a hit rate is never added up across game picks and player props. Past results don’t guarantee future ones.</p>
      <ul class="lp-recmeta"><li>${waiting} waiting for their games</li>${push + voided ? `<li>${push} ${push === 1 ? 'push' : 'pushes'} and ${voided} voided, not counted as hits or misses</li>` : ''}${last ? `<li>Last graded ${esc(last)}</li>` : ''}</ul>`;
    proof(s, waiting);
    if (box.closest('[data-rv]')?.classList.contains('is-in') !== false) window.flMotion?.countAll(box);
  }
  /* The strip under the hero: the same public counts, as four figures. A hit rate only from 25 graded picks of that
     kind (hits–misses before that), "Limited sample" under 100, and the two kinds are never added into one rate. If the
     record can't be read, the strip keeps the three rules it started with. */
  function proof(s, waiting) {
    const el = document.getElementById('lpProof'); if (!el) return;
    const R = window.flRecordMath, kind = ([key, ck, name]) => { const c = s[ck] || {}, r = (s.records || {})[key], won = r ? r.won : (c.won || 0), lost = r ? r.lost : (c.lost || 0), n = won + lost;
      const t = R ? R.tier(n) : n < 25 ? 'early' : n < 100 ? 'small' : 'full';
      return { name, n, fig: !n ? '–' : t === 'early' ? `${won}–${lost}` : `${Math.round(won / n * 100)}%`, sub: !n ? 'none graded yet' : t === 'early' ? 'hits–misses, early results' : `${won}–${lost}${t === 'small' ? ' · limited sample' : ''}` } };
    const [g, p] = KINDS.map(kind), total = g.n + p.n;
    if (!total && !waiting) return;
    const cell = (k, fig, label, sub) => `<div class="lp-proof-c"><dt>${label}</dt><dd><b${/–/.test(String(fig)) ? '' : ` data-count="lp-proof-${k}"`}>${fig}</b><small>${sub}</small></dd></div>`;
    el.innerHTML = `<dl class="lp-proof-l">${cell('n', total, 'Picks graded', 'in public, misses included')}${cell('g', g.fig, g.name, g.sub)}${cell('p', p.fig, p.name, p.sub)}${cell('w', waiting, 'Locked and waiting', 'for their games to finish')}</dl>`;
    el.dataset.live = '1'; window.flMotion?.countAll(el);
  }

  const FAQ = [
    ['What is Floodlight?', 'A research site for sports fans who follow player lines. It puts live scores, player and team history, lines from several books, injuries and line movement in one place, and keeps a graded record of its own predictions.'],
    ['Does Floodlight take bets?', 'No. Floodlight never takes or places bets and never holds money. It shows research. What you do with it is up to you.'],
    ['Will it tell me which picks will win?', 'No one can. Floodlight shows the evidence behind a line: how often it has cleared, the splits, injuries and how the line moved. Predictions are estimates, and every one is graded in public, misses included.'],
    ['Where does the data come from?', 'League and team feeds for scores, schedules and box scores; sportsbooks and pick’em apps for lines and prices; official injury reports. Each source’s freshness is shown on the Trust and data page, and corrections are logged there.'],
    ['How are predictions graded?', 'A prediction is saved before its game starts and can’t be changed. After the final, it is graded from the official result as a hit, miss, push or void. If a grade was wrong, the correction is shown next to it.'],
    ['What does it cost?', 'There is always a free plan. A paid plan shows its exact price and renewal date before you pay, and you can cancel it from your account at any time, without contacting support.'],
    ['What if I can’t get into my account?', 'Use Help and contact at the bottom of this page. Tell us your username and an email to reach you, and we’ll answer within one business day.'],
    ['Who can use it?', 'Floodlight is for adults. Where it covers betting lines, you must be 21 or older and follow the law where you live.'],
  ];

  const ARROW = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
  function page() {
    return `<div class="lp">
      <a class="skip lp-skip" href="#lpMain">Skip to content</a>
      <header class="lp-nav"><div class="lp-nav-in"><a class="lp-brand" href="#lpMain" translate="no">${LOGO}<span>Floodlight</span></a>
        <nav aria-label="Landing page"><a href="#lpFeat">Features</a><a href="#lpTrust">Track record</a><a href="#lpHow">How it works</a><a href="#lpPrice">Pricing</a><button type="button" class="lp-link" data-lp="help">Help</button></nav>
        <div class="lp-nav-acts"><button type="button" class="bt ghost sm" data-g="login" data-lp-where="nav">Log in</button><button type="button" class="bt sm" data-g="signup" data-lp-where="nav">Try it free</button></div></div></header>
      <main id="lpMain" tabindex="-1">
        <section class="lp-hero" aria-labelledby="lpH1">
          <div class="lp-hero-t">
            <p class="lp-eyebrow"><i aria-hidden="true"></i>Sports research, graded in public</p>
            <h1 id="lpH1">Every line, checked against <em>every game.</em></h1>
            <p class="lp-lead">Check any player line against every recent game, compare the books, and follow injuries and line moves. Every prediction is locked before the start and graded in public, misses included.</p>
            <div class="lp-cta"><button type="button" class="bt lp-big" data-g="signup" data-lp-where="hero">Try Floodlight free${ARROW}</button><a class="bt ghost lp-big" href="#lpHow" data-lp-where="how">See how it works</a></div>
            <p class="lp-fine">Free to start, no card needed. For adults 21 and over.</p>
          </div>
          ${productWindow()}
          <ul class="lp-sports" aria-label="Sports covered">${SPORTS.map(x => `<li>${x}</li>`).join('')}</ul>
        </section>
        <section class="lp-proof" id="lpProof" aria-label="The record in brief">
          <ul class="lp-proof-l lp-proof-rules"><li><b>Locked before the start</b><small>A prediction can’t be edited once it is published</small></li><li><b>Graded from official results</b><small>Hit, miss, push or void, after the final</small></li><li><b>Misses stay on the record</b><small>Nothing is quietly removed</small></li></ul>
        </section>
        <section class="lp-feats" id="lpFeat" aria-labelledby="lpFeatH" tabindex="-1">
          <header class="lp-sec-h" data-rv><p class="lp-eyebrow">What you get</p><h2 id="lpFeatH">Understand the evidence behind each line</h2></header>
          <div class="lp-feat-g">${FEATURES.map(([k, h, p], i) => `<article class="lp-feat" aria-labelledby="lpF-${k}" data-rv style="--rv:${i * 90}ms">${shots[k]}<h3 id="lpF-${k}">${h}</h3><p>${p}</p></article>`).join('')}</div>
          <div class="lp-also" data-rv>${ALSO.map(([h, p]) => `<article><h3>${h}</h3><p>${p}</p></article>`).join('')}</div>
        </section>
        <section class="lp-trust" id="lpTrust" aria-labelledby="lpTrustH" tabindex="-1">
          <header class="lp-sec-h lp-trust-t" data-rv><p class="lp-eyebrow">Live from the record</p><h2 id="lpTrustH">A track record you can check</h2>
            <p>Floodlight publishes its own record. Predictions are locked before the start, graded from official results, and never quietly removed. We only publish a hit rate once enough predictions are graded to mean something.</p></header>
          <div class="lp-rec" id="lpRecord" data-rv><p class="lb lp-rec-wait" role="status">Loading the record…</p></div>
          <ul class="lp-rules" data-rv><li><b>Under 25 graded</b>early results only</li><li><b>25 to 99 graded</b>shown with a limited-sample warning</li><li><b>100 or more</b>full reporting by sport, market and confidence</li></ul>
        </section>
        <section class="lp-how" id="lpHow" aria-labelledby="lpHowH" tabindex="-1">
          <header class="lp-sec-h" data-rv><p class="lp-eyebrow">How it works</p><h2 id="lpHowH">From a line to a graded result</h2></header>
          <ol class="lp-steps">${STEPS.map(([h, p], i) => `<li data-rv style="--rv:${i * 90}ms"><span class="lp-step-n" aria-hidden="true">${i + 1}</span><h3>${h}</h3><p>${p}</p></li>`).join('')}</ol>
        </section>
        <section class="lp-price" id="lpPrice" aria-labelledby="lpPriceH" tabindex="-1">
          <header class="lp-sec-h" data-rv><p class="lp-eyebrow">Pricing</p><h2 id="lpPriceH">Plans and pricing</h2></header>
          <div id="lpPlans"><p class="lb" role="status">Loading plans…</p></div>
        </section>
        <section class="lp-faq" aria-labelledby="lpFaqH">
          <header class="lp-sec-h" data-rv><p class="lp-eyebrow">FAQ</p><h2 id="lpFaqH">Questions</h2></header>
          <div class="lp-faq-l">${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
        </section>
        <section class="lp-end" aria-labelledby="lpEndH">
          <div class="lp-end-in" data-rv>
            <h2 id="lpEndH">Start with the free plan</h2>
            <p>Create an account in under a minute. You can look around before deciding anything.</p>
            <button type="button" class="bt lp-big" data-g="signup" data-lp-where="end">Try Floodlight free${ARROW}</button>
            <p class="lp-fine">Free to start, no card needed. For adults 21 and over.</p>
          </div>
        </section>
      </main>
      <footer class="lp-foot">
        <p>Floodlight shows research, not betting advice. Past results don’t guarantee future results. 21+. If gambling stops being fun, call or text 1-800-GAMBLER.</p>
        <nav aria-label="Policies and help"><a href="#/legal/terms">Terms</a><a href="#/legal/privacy">Privacy</a><a href="#/legal/cookies">Cookies</a><a href="#/legal/refunds">Refunds</a><a href="#/legal/disclaimer">Prediction disclaimer</a><a href="#/legal/data-sources">Data sources</a><button type="button" class="lp-link" data-lp="help">Help and contact</button></nav>
      </footer>
      <dialog class="lp-dlg" id="flgDlg" aria-labelledby="flgDlgH">
        <h2 class="sr-only" id="flgDlgH">Your Floodlight account</h2>
        <button type="button" class="ib lp-dlg-x" data-lp="close" aria-label="Close">${X}</button>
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
    (d.querySelector('#flgSlot input:not([type=hidden]):not([tabindex="-1"]), #flgSlot button') || d.querySelector('.lp-dlg-x'))?.focus();
  }
  function close() { const d = dlg(); if (d?.open) d.close() }
  function help(msg) { const s = document.getElementById('flgSlot'); if (!s) return; s.innerHTML = helpForm(msg); open() }

  function mount(root) {
    // drawn again after Plans or a policy (access.js): paint the pieces each time, add the listeners once
    paintExample(EX.line);
    window.flMotion?.reveal(root.querySelector('.lp'));
    loadRecord(); loadPlans();
    const nav = root.querySelector('.lp-nav'), stuck = () => nav?.classList.toggle('stuck', scrollY > 8);
    if (L.ready) return stuck(); L.ready = true;
    addEventListener('scroll', () => root.querySelector('.lp-nav')?.classList.toggle('stuck', scrollY > 8), { passive: true }); stuck();
    T('landing_view', { once: true });
    let sayT = 0;
    root.addEventListener('input', ev => {
      const range = ev.target; if (range.id !== 'lpLine') return;
      const v = +range.value, rows = paintExample(v); range.setAttribute('aria-valuetext', `Line ${v} ${EX.s.unit}`);
      clearTimeout(sayT); sayT = setTimeout(() => { document.getElementById('lpSay').textContent = `Line ${v}: over in ${rows[1][1]} of the last 10 and ${rows[2][1]} of the last 20.` }, 500);
      T('landing_cta', { where: 'example', once: true });
    });
    root.addEventListener('click', ev => {
      const w = ev.target.closest?.('[data-lp-where]'); if (w) T('landing_cta', { where: w.dataset.lpWhere });
      const pick = ev.target.closest?.('[data-lp-s]'); if (pick) { T('landing_cta', { where: 'board', once: true }); return pickSample(pick.dataset.lpS, true) }
      const a = ev.target.closest?.('[data-lp]')?.dataset.lp;
      if (a === 'close') return close();
      if (a === 'help') return help();
      if (a === 'record') return loadRecord();
      const jump = ev.target.closest?.('a[href^="#lp"]');
      if (jump) { const t = document.querySelector(jump.getAttribute('href')); if (t) { ev.preventDefault(); t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); t.focus({ preventScroll: true }) } }
    });
    const d = dlg();
    d?.addEventListener('close', () => { if (L.from?.isConnected) L.from.focus() });
    d?.addEventListener('click', ev => { if (ev.target === d) close() });   // a click on the backdrop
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
