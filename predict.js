/* Floodlight · the prediction panel. One layout shared by every sport:
   the verdict with a confidence ring, a win-probability bar in the two team colours, the predicted score as a scoreboard,
   your own pick with what everyone else picked, and the key factors as cards.
   A sport hands over plain facts and gets the markup back. The <fl-pred> element plays the entrance once per game,
   counts the numbers up and fills in the community split. */
(() => {
  const { esc } = flCore;
  const pc = p => Math.round((p || 0) * 100);
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.dataset.motion === 'reduce';
  const ICO = {
    table: '<path d="M4 6h16M4 12h16M4 18h10"/>', goals: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4 3-1.500 4.500h-5L8 10.500z"/>', form: '<path d="M3 17l5-5 4 3 8-9"/><path d="M15 6h5v5"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', squad: '<circle cx="9" cy="8" r="3"/><path d="M3 20c.6-3.600 3-5.500 6-5.500s5.400 1.900 6 5.500M16 5.200a3 3 0 0 1 0 5.600M21 20c-.3-2.600-1.500-4.300-3.300-5"/>',
    market: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', rest: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', star: '<path d="M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.100L12 17l-5.600 3 1.200-6.100L3 9.600l6.300-.8z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>' };
  const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ICO.info}</svg>`;
  const CHECK = '<svg class="pr-ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';

  /* ---------- what everyone picked ---------- */
  const splits = new Map();                // key -> { home, draw, away, n }
  const asked = new Map();
  let off = false;                         // no server behind the page (or not signed in): leave the split out quietly
  function load(key) {
    if (off || !key || Date.now() - (asked.get(key) || 0) < 30000) return; asked.set(key, Date.now());
    fetch('/api/picks/split?keys=' + encodeURIComponent(key), { credentials: 'same-origin' }).then(r => { if (!r.ok) throw r.status; return r.json() })
      .then(d => { if (d.splits?.[key]) { splits.set(key, d.splits[key]); paint(key) } }).catch(() => { off = true });
  }
  function vote(key, pick) {
    if (off || !key) return;
    fetch('/api/picks/vote', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, pick }) })
      .then(r => { if (!r.ok) throw r.status; return r.json() }).then(d => { if (d.split) { splits.set(key, d.split); paint(key) } }).catch(() => {});
  }
  function splitHTML(key, sides) {
    const s = splits.get(key); if (!s || !s.n) return '';
    return `<div class="pr-split-h"><span>Community</span><small class="num">${s.n} pick${s.n === 1 ? '' : 's'}</small></div>
      <div class="pr-split-bar">${sides.map(([k, , col]) => s[k] ? `<i style="flex:${s[k]};background:${col}"></i>` : '').join('')}</div>
      <div class="pr-split-l">${sides.map(([k, nm]) => `<span><b class="num">${pc(s[k] / s.n)}%</b> ${esc(nm)}</span>`).join('')}</div>`;
  }
  function paint(key) { document.querySelectorAll('fl-pred').forEach(el => { if (el.dataset.k === key) { const box = el.querySelector('.pr-split'); if (box) box.innerHTML = splitHTML(key, el._sides || []) } }) }

  /* picks for sports that keep no pick list of their own: remembered in this browser, and counted in the community split */
  const mine = { all: (() => { try { return JSON.parse(localStorage.getItem('fl.sidepicks') || '{}') } catch { return {} } })(),
    get(k) { return this.all[k] }, set(k, v) { if (v) this.all[k] = v; else delete this.all[k]; const ks = Object.keys(this.all); if (ks.length > 400) delete this.all[ks[0]]; try { localStorage.setItem('fl.sidepicks', JSON.stringify(this.all)) } catch { /* storage blocked (private browsing): carry on without it */ } } };

  /* turn a sport's plain-sentence reasons into factor cards */
  const KIND = [[/\b(at home|home (court|ice|field|advantage)|on the road|neutral)\b/i, 'home', 'Home advantage'], [/\b(market|books?|sportsbooks?|kalshi|odds|traders|line|priced?)\b/i, 'market', 'The market'],
    [/\b(form|streak|last (five|ten|\d+)|won \d+ of|recent)\b/i, 'form', 'Recent form'], [/\b(injur|missing|without|lineup|starter|pitcher|goalie|quarterback|rest|back-to-back|era|fip)\b/i, 'squad', 'Who is playing'],
    [/\b(rank|ranking|ranked|standing|record|seed|table|world no)\b/i, 'table', 'Standing'], [/\b(scor|points?|goals?|runs?|per game|margin|allow|conced)\b/i, 'goals', 'Scoring'], [/\b(espn|predictor|forecast)\b/i, 'star', 'Second opinion']];
  const fromReasons = (list, o) => (list || []).map(t => { const k = KIND.find(x => x[0].test(t)) || [0, 'info', 'Worth knowing']; const h = o && t.indexOf(o.home) , a = o && t.indexOf(o.away);
    return { ico: k[1], title: k[2], text: t, side: !o ? '' : h === 0 ? 'home' : a === 0 ? 'away' : '' } });

  /* a tap on a pick button also counts as a vote; the sport's own handler still saves the pick as before */
  let justPicked = null;
  document.addEventListener('click', ev => { const b = ev.target.closest?.('.pr-pick[data-vote]'); if (!b) return;
    const on = b.getAttribute('aria-pressed') === 'true'; justPicked = on ? null : b.dataset.vote + '|' + b.dataset.side; vote(b.dataset.vote, on ? '' : b.dataset.side);
    if (b.dataset.own) { mine.set(b.dataset.vote, on ? '' : b.dataset.side); setTimeout(() => { if (typeof renderSheet === 'function') renderSheet() }) } }, true);

  /* ---------- markup ---------- */
  /* o = { key, home:{name,short,logo,col}, away:{…}, probs:{home,draw?,away}, pick:'home'|'draw'|'away', pickLabel, line, conf:'Strong'|'Lean'|'Toss-up', tag,
           score:[h,a], scoreNote, extra:[{v,l}], factors:[{ico,title,text,side}], my, final:{actual, text}, pickAttr: side => 'data-…', hint } */
  /* the pick's three numbers kept apart (Prompt 8): what the model alone says, what the market says, and the gap in
     points. A "Model vs market" or "In line with the market" tag only when a threshold was fitted on graded games
     (model/blend.js gapTag); with none, no tag. o.split = { model, market, gap } for the picked side. */
  /* Dec 2026 (Predictions queue, item 1): one set of numbers everywhere. The first line is the forecast we publish and
     grade (the same chance as the pick above it, the Games board and the drawer) against the market, and the gap
     between those two. The team model on its own is one ingredient of that forecast (blended with the market and,
     in football, ESPN's forecast), so it gets its own quieter line and never sits beside the market as if it were the
     pick's number. The gap tag still reads the model-alone gap, which is what its threshold was fitted on. */
  /* Dec 9 (supervisor review): on a priced soccer or NBA game the page models now show the market's own chance (the
     Model thread's market blend, mix 0: no mix with our model beat it on held-out games). Then the first line says
     "Market", not "Floodlight", and the Floodlight model gets its own line with its gap to the market, so the two
     numbers can't be read the other way round. Elsewhere the forecast is a blend: "Floodlight" against "Market". */
  const splitLine = o => { const s = o.split; if (!s || o.final) return '';
    const sg = g => g > 0 ? '+' + g : g < 0 ? '−' + -g : '0', mk = typeof s.market === 'number' ? s.market : null;
    const ours = typeof s.shown === 'number' ? s.shown : typeof s.model === 'number' ? s.model : null; if (ours == null) return '';
    const tag = s.gap != null && window.flModel?.blend ? window.flModel.blend.gapTag(o.splitKey || '', s.gap) : null, tg = tag ? ` <b>${esc(tag)}</b>` : '';
    const gap = mk == null ? null : pc(ours) - pc(mk), mdl = typeof s.model === 'number' ? s.model : null;
    if (mk != null && mdl != null && Math.abs(ours - mk) < .001 && pc(mdl) !== pc(ours)) {
      const d = pc(mdl) - pc(mk), where = /soccer/.test(o.splitKey || '') ? 'soccer game' : /nba/.test(o.splitKey || '') ? 'NBA game' : 'game';
      return `<p class="pr-note pr-split is-mkt" title="Market: the betting market's chance with the margin removed. It is the chance shown above.">Market ${pc(mk)}% · the chance shown above</p>`
        + `<small class="pr-alone pr-model">Floodlight model ${pc(mdl)}% · ${Math.abs(d)} ${Math.abs(d) === 1 ? 'pt' : 'pts'} ${d > 0 ? 'above' : 'below'} the market. On a priced ${where} the market’s own chance tested more accurate than any mix with our model, so it is the one shown.${tg}</small>`;
    }
    const alone = mdl != null && typeof s.shown === 'number' && pc(mdl) !== pc(s.shown)
      ? `<small class="pr-alone">Floodlight model on its own: ${pc(mdl)}%. The forecast above blends it with the market${o.splitKey && !/soccer/.test(o.splitKey) ? ' and other forecasts' : ''}.${tg}</small>` : tag ? `<small class="pr-alone"><b>${esc(tag)}</b></small>` : '';
    return `<p class="pr-note pr-split" title="Floodlight: the forecast we publish. Market: the betting market's chance with the margin removed. Gap: the difference in points.">Floodlight ${pc(ours)}% · ${mk != null ? `Market ${pc(mk)}% · Gap ${sg(gap)}` : 'No market price yet'}</p>${alone}` };
  window.flPred = function (o) {
    const three = o.probs.draw != null, sides = [['home', o.home.short || o.home.name, o.home.col || 'var(--muted)']].concat(three ? [['draw', 'Draw', 'var(--line-2)']] : [], [['away', o.away.short || o.away.name, o.away.col || 'var(--muted)']]);
    if (o.flip) sides.reverse();           // American sports list the away team first
    const L = o.flip ? o.away : o.home, R = o.flip ? o.home : o.away, sc = o.score ? (o.flip ? [o.score[1], o.score[0]] : o.score) : null;
    if (!o.pickAttr && o.my === undefined) o.my = mine.get(o.key) || null;
    const post = !!o.final;
    /* a toss-up says so: "Too close to call", the three chances, and the side we pick worded as the model, with how
       close it is: "Our pick, within 6 points" (brief Part 15.1: no "Slight lean"). The stored forecast, the pick and its
       grading are the same; only the words change. */
    const toss = o.conf === 'Toss-up', nameOf = k => k === 'draw' ? 'Draw' : (o[k].name || o[k].short);
    const ranked = sides.map(([k]) => pc(o.probs[k] || 0)).sort((x, y) => y - x), gap = ranked.length > 1 ? ranked[0] - ranked[1] : 0;
    const within = `within ${gap} point${gap === 1 ? '' : 's'}`;
    const head = toss ? o.tossHead || 'Too close to call' : o.pickLabel;
    const sub = toss ? `${sides.map(([k]) => `${nameOf(k)} ${pc(o.probs[k] || 0)}%`).join(' · ')}. Our pick: ${nameOf(o.pick)}, ${within}.` : o.line;
    const tagText = toss ? `Our pick, ${within}` : 'Our pick';
    const called = post && o.final.actual === o.pick, outText = called ? 'Called it' : 'Missed';
    // after the match: a note only when you saved a pick of your own
    const note = post ? (o.my ? (o.my === o.final.actual ? 'You called it' : `You picked ${nameOf(o.my)} · Not this time`) : '') : o.my ? 'Saved. Tap it again to remove' : o.hint || 'Tap a card to save your own pick and track it in your profile';
    const FAIR = 'Fair price: the odds that match our chance with no bookmaker margin.';
    const lvl = o.conf === 'Strong' ? 'hi' : o.conf === 'Lean' ? 'mid' : 'lo';
    const crest = t => t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy">` : '';
    const board = sc ? `<div class="pr-card pr-score"><small class="pr-k">${post ? 'We predicted' : 'Predicted score'}</small>
        <div class="pr-sb"><span>${crest(L)}<em>${esc(L.short || L.name)}</em></span><b class="num"><i data-n="${+sc[0]}">${esc(sc[0])}</i><u>:</u><i data-n="${+sc[1]}">${esc(sc[1])}</i></b><span>${crest(R)}<em>${esc(R.short || R.name)}</em></span></div>
        ${o.scoreNote ? `<p class="pr-note">${esc(o.scoreNote)}</p>` : ''}${o.extra?.length ? `<div class="pr-x">${o.extra.map(x => `<span><b class="num">${esc(x.v)}</b>${esc(x.l)}</span>`).join('')}</div>` : ''}</div>` : '';
    const fair = p => p > 0 && p < 1 ? (p >= .5 ? '−' + Math.round(p / (1 - p) * 100) : '+' + Math.round((1 - p) / p * 100)) : '';
    // the verdict is three (or two) tall cards: the chance of each result fills the card from the bottom, and a tap saves it as your pick
    const picks = `<div class="pr-picks${three ? ' three' : ''}">${sides.map(([k, nm, col]) => { const mine = o.my === k, hit = post && o.final.actual === k, ours = o.pick === k, pr = o.probs[k] || 0;
          const inner = `${ours ? `<em class="pr-tag">${esc(tagText)}</em>` : ''}${k === 'draw' ? '<u>=</u>' : crest(o[k])}<span title="${esc(k === 'draw' ? nm : o[k].name || nm)}">${esc(k === 'draw' ? nm : o[k].name || nm)}</span><b class="num"><i>${pc(pr)}</i><span class="pct">%</span></b>${fair(pr) ? `<small class="pr-odds num" title="${FAIR}">fair ${fair(pr)}<span class="sr-only">. ${FAIR}</span></small>` : ''}<i class="pr-fill" style="height:${Math.max(4, Math.round(pr * 100))}%"></i>${mine ? CHECK : ''}`;
          return post ? `<div class="pr-pick${ours ? ' ours' : ''}${mine ? ' mine' : ''}${hit ? ' hit' : ''}" data-side="${k}" style="--c:${col}">${inner}</div>`
            : `<button class="pr-pick${ours ? ' ours' : ''}${mine ? ' mine' : ''}" style="--c:${col}" ${o.pickAttr ? o.pickAttr(k) : 'data-own="1"'} data-vote="${esc(o.key || '')}" data-side="${k}" aria-pressed="${mine}" aria-label="${esc(`Pick ${k === 'draw' ? 'a draw' : nm}, ${pc(pr)} percent${ours ? `, ${tagText.toLowerCase()}` : ''}${fair(pr) ? `, fair price ${fair(pr)}` : ''}`)}" title="${fair(pr) ? FAIR : ''}">${inner}</button>` }).join('')}</div>
        ${note ? `<p class="pr-note pr-hint">${esc(note)}</p>` : ''}`;
    const crowd = `<div class="pr-card pr-you"><small class="pr-k">How people picked</small><div class="pr-split">${splitHTML(o.key, sides)}</div>
        <p class="pr-note">${esc(o.conf === 'Strong' ? 'Our pick stands well clear of the other results.' : o.conf === 'Lean' ? 'Our pick has a modest edge.' : 'Too close to call: no result stands clear.')}</p></div>`;
    const factors = o.factors?.length ? `<div class="pr-fh"><h5>Key factors</h5><small>What moved the prediction</small></div>
      <div class="pr-factors">${o.factors.map((f, i) => `<div class="pr-f${f.side ? ' ' + f.side : ''}" style="--i:${i};--c:${f.side === 'home' ? o.home.col : f.side === 'away' ? o.away.col : 'var(--line-2)'}"><span class="pr-fi">${ico(f.ico)}</span><div><b>${esc(f.title)}</b><p>${esc(f.text)}</p></div></div>`).join('')}</div>` : '';
    return `<fl-pred class="pr" data-k="${esc(o.key || '')}" style="--hc:${L.col || 'var(--muted)'};--ac:${R.col || 'var(--muted)'}">
      <div class="pr-card pr-verdict"><div class="pr-vh"><div class="pr-v"><small class="pr-k">${esc(post ? 'Pre-game prediction' : 'Floodlight prediction')}${o.tag || ''}</small>
          <h4>${esc(head)}</h4>${sub ? `<p>${esc(sub)}</p>` : ''}${splitLine(o)}${post ? `<span class="pr-out ${called ? 'ok' : 'miss'}">${outText}${o.final.text ? ' · ' + esc(o.final.text) : ''}</span>` : ''}</div>
        <span class="pr-conf ${lvl}" title="How far our pick stands clear of the other results">${esc(o.conf === 'Toss-up' ? 'Toss-up' : o.conf + ' pick')}</span></div>${picks}</div>
      <div class="pr-row">${board}${crowd}</div>${factors}</fl-pred>`;
  };
  window.flPred.ico = ico; window.flPred.fromReasons = fromReasons; window.flPred.mine = k => mine.get(k);

  /* ---------- the element ---------- */
  const played = new Set();
  customElements.define('fl-pred', class extends HTMLElement {
    connectedCallback() {
      const k = this.dataset.k || '';
      this._sides = [...this.querySelectorAll('.pr-pick')].map(b => [b.dataset.side, b.querySelector('span')?.textContent || '', b.style.getPropertyValue('--c')]).filter(s => s[0]);
      if (justPicked && justPicked.startsWith(k + '|')) { this.querySelector(`.pr-pick[data-side="${justPicked.slice(k.length + 1)}"]`)?.classList.add('now'); justPicked = null }
      load(k);
      if (played.has(k) || still()) return; played.add(k);
      this.classList.add('fresh'); setTimeout(() => this.classList.remove('fresh'), 1600);
      // the numbers are written final in the HTML; only the bars grow (arena.css .pr.fresh), and not at all with reduced motion
    }
  });
})();
