/* Floodlight · matchup cards. One card and one featured card shared by every sport.
   A sport hands over plain facts (teams, score, state, clock) and gets the markup back, so every sport looks the same
   and a change to the card is made once, here. */
(() => {
  const { esc } = flCore;
  const BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Ccircle cx='5' cy='5' r='4' fill='%23777'/%3E%3C/svg%3E";
  const TV = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/></svg>';

  /* a score that has just changed flashes for a few seconds, however many times the list is redrawn meanwhile */
  const seen = new Map(), hot = new Map();
  function bump(id, a, b) {
    if (id == null) return [false, false];
    const was = seen.get(id), now = Date.now(); seen.set(id, [a, b]);
    if (was && (was[0] !== a || was[1] !== b)) hot.set(id, { until: now + 6000, a: was[0] !== a, b: was[1] !== b });
    const h = hot.get(id); if (h && h.until < now) { hot.delete(id); return [false, false] }
    return h ? [h.a, h.b] : [false, false];
  }

  /* countdown text for a start time: hours and minutes far out, minutes inside the last hour */
  function untilText(ts) {
    const s = Math.round((ts - Date.now()) / 1000); if (s <= 0) return 'Starting';
    if (s >= 86400) return '';
    // one format everywhere: "in 2h 46m", and "in 31m" inside the last hour
    if (s >= 3600) return `in ${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}m`;
    return `in ${Math.max(1, Math.ceil(s / 60))}m`;
  }
  setInterval(() => { if (document.hidden) return; document.querySelectorAll('[data-cd]').forEach(el => { const t = untilText(+el.dataset.cd); if (t && el.textContent !== t) el.textContent = t }) }, 1000);

  /* One team mark on every screen (v3 fix round, QA P2-13: the Celtics showed as BOS, BC and CE on three screens). The
     official abbreviation when the feed has one (BOS); the initials only when it has none: two words give their first
     letters (Real Madrid, RM), one word its first two (Arsenal, AR). Live, the match centre, the cards, the shell's
     picture fallback and soccer all call this. flTeamMark({ abbr | ab | abbreviation, full | name }) or flTeamMark('Name') */
  const words = n => String(n || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  function flTeamMark(t, alt) {
    if (t == null || typeof t !== 'object') t = { name: t };
    const ab = String(t.abbr || t.ab || t.abbreviation || '').trim();
    if (ab && ab.length <= 4 && /^[\p{L}\p{N}&]+$/u.test(ab)) return ab.toUpperCase();
    const w = words(t.full || t.displayName || t.name || alt);
    return !w.length ? '' : w.length === 1 ? w[0].slice(0, 2).toUpperCase() : (w[0][0] + w[1][0]).toUpperCase();
  }
  window.flTeamMark = flTeamMark;
  // the fallback lives in a data attribute: BLANK holds quotes, which broke the inline handler ("Unexpected identifier 'http'")
  const abbrAttr = t => { const ab = t.abbr || t.ab; return ab ? ` data-abbr="${esc(ab)}"` : '' };
  const logo = (t, cls) => `<img class="${cls}" src="${esc(t.logo || BLANK)}" alt="" loading="lazy" decoding="async" data-fb="${esc(BLANK)}"${abbrAttr(t)} ${t.onerr || `onerror="this.onerror=null;this.src=this.dataset.fb"`}>`;
  // a team with no logo at all gets its badge straight away (the same badge a failed picture becomes)
  const ini = (t, cls) => `<span class="fl-mono ${cls}" aria-hidden="true">${esc(flTeamMark(t))}</span>`;
  const badge = (o) => o.state === 'in' ? '<span class="mx-badge live"><i></i>Live</span>' : o.state === 'post' ? '<span class="mx-badge">Final</span>' : `<span class="mx-badge">${esc(o.note || 'Upcoming')}</span>`;
  const time = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?([AP]M)$/i, '<small>$1</small>');
  // Team Colors paints a card in the two teams' own colours: each is darkened until white type on it passes 4.5:1,
  // the away side falls back to its second colour when the two are too alike, and a team with no colour gets the theme's pair.
  const rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, n >> 8 & 255, n & 255] };
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]) };
  const safe = h => { let c = rgb(h); if (!c) return null; for (let i = 0; i < 60 && 1.05 / (lum(c) + .05) < 4.5; i++) c = c.map(v => Math.round(v * .94)); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('') };
  const near = (a, b) => { const x = rgb(a), y = rgb(b); return !!x && !!y && Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 70 };
  const colours = o => { const h = safe(o.hc); let a = safe(o.ac); if (h && a && near(h, a)) { const a2 = safe(o.ac2); a = a2 && !near(h, a2) ? a2 : null }
    return `--hc:${o.hc || 'var(--muted)'};--ac:${o.ac || 'var(--muted)'};--hcs:${h || 'var(--team-a)'};--acs:${a || 'var(--team-b)'}` };
  window.flTeamColours = colours;
  // No purple on the site, team colours included: a violet or magenta club colour is turned to the nearest blue
  // (same lightness and strength) before the game card and the scoreboard paint with it.
  const noPurple = h => { const c = rgb(h); if (!c) return h;
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < .08) return h;
    let hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hue = (hue * 60 + 360) % 360;
    if (hue < 250 || hue > 335) return h;
    const l = (mx + mn) / 2, sat = d / (1 - Math.abs(2 * l - 1)), H = hue > 300 ? 350 : 222, C = (1 - Math.abs(2 * l - 1)) * sat, X = C * (1 - Math.abs((H / 60) % 2 - 1)), m = l - C / 2;
    const [R, G, B] = H >= 300 ? [C, 0, X] : [0, X, C];
    return '#' + [R, G, B].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('') };
  const gameColours = o => colours({ ...o, hc: noPurple(o.hc), ac: noPurple(o.ac), ac2: noPurple(o.ac2) });
  window.flGameColours = gameColours;
  // the watch dial some themes draw around the featured score: 60 ticks, 12 longer ones, and an arc for the minutes played
  const dial = o => { const m = /^(\d+)(?:\+\d+)?'/.exec(o.clock || ''), p = o.progress != null ? o.progress : o.state === 'post' ? 1 : o.state !== 'in' ? 0 : /^HT/i.test(o.clock || '') ? .5 : m ? Math.min(1, +m[1] / 90) : 0;
    return `<svg class="mx-dial" viewBox="0 0 300 300" aria-hidden="true"><circle class="d-min" cx="150" cy="150" r="140"/><circle class="d-maj" cx="150" cy="150" r="140"/><circle class="d-ring" cx="150" cy="150" r="122"/>${p > 0 ? `<circle class="d-arc" cx="150" cy="150" r="122" pathLength="100" stroke-dasharray="${(p * 100).toFixed(1)} 100" transform="rotate(-90 150 150)"/>` : ''}</svg>` };
  function middle(o, big) {
    if (o.state === 'pre') { const cd = o.date && !o.note ? untilText(+o.date) : '';
      return `<span class="mx-mid pre">${big ? dial(o) : ''}<b class="mx-time num">${o.time ? esc(o.time) : o.date ? time(o.date) : ''}</b>${cd ? `<small class="mx-cd num" data-cd="${+o.date}">${cd}</small>` : `<small>${esc(o.sub || (o.date ? o.date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) : ''))}</small>`}</span>` }
    if (o.spoil) return `<span class="mx-mid spoil">${big ? dial({ ...o, clock: '', progress: 0 }) : ''}<span class="mx-sc num" aria-hidden="true"><b>–</b><i>:</i><b>–</b></span><small>${o.state === 'in' && o.clock ? `${esc(o.clock)} · ` : ''}Score hidden<span class="sr-only"> by spoiler-free mode</span></small></span>`;   // spoiler-free: the clock stays, it gives nothing away
    const [fa, fb] = o.state === 'in' ? bump(o.id, String(o.a.score), String(o.b.score)) : [false, false];
    return `<span class="mx-mid">${big ? dial(o) : ''}<span class="mx-sc num" style="--sc-n:${String(o.a.score ?? '').length + String(o.b.score ?? '').length + 1}"><b class="${o.a.lose ? 'lose' : ''}${fa ? ' bump' : ''}">${esc(o.a.score)}</b><i>:</i><b class="${o.b.lose ? 'lose' : ''}${fb ? ' bump' : ''}">${esc(o.b.score)}</b></span><small class="${o.state === 'in' ? 'on' : ''}">${esc(o.state === 'in' ? o.clock : o.final || 'Final')}</small></span>`;
  }
  // A name keeps whole words. When its column gets too narrow for the longest word (a wide three-digit score beside it),
  // CSS swaps in the team's short code; the bucket says how long that longest word is.
  const abOf = t => { const ab = String(t.ab || '').trim(); return ab && ab.toLowerCase() !== String(t.name ?? '').toLowerCase() ? ab : '' };
  const nameHtml = t => { const ab = abOf(t); return ab ? `<span class="nm-f">${esc(t.name)}</span><span class="nm-a">${esc(ab)}</span>` : esc(t.name) };
  const nameCls = t => { if (!abOf(t)) return ''; const L = Math.max(0, ...String(t.name ?? '').split(/\s+/).map(w => w.length)); return ` has-ab nm-${Math.min(14, Math.max(3, L))}` };
  /* the longest word in a team name, so a theme can size names to fit their column (Stadium Gold does) */
  const nl = n => Math.max(4, ...String(n || '').split(/\s+/).map(w => w.length));
  const side = (t, extra = '') => `<span class="mx-t${t.lose ? ' lose' : ''}${t.win ? ' win' : ''}">${logo({ ...t, onerr: `data-name="${esc(t.name)}"` }, 'mx-logo')}<span class="mx-n${nameCls(t)}" style="--nl:${nl(t.name)}">${t.rank ? `<em class="mx-rk" title="Ranked ${esc(String(t.rank).replace(/^#/, ''))}"><span class="sr-only">ranked </span>#${esc(String(t.rank).replace(/^#/, ''))}</em>` : ''}${nameHtml(t)}</span>${t.record ? `<small class="mx-rec" title="Season record"><span class="sr-only">record </span>${esc(t.record)}</small>` : ''}${extra}</span>`;

  /* the standard card: crest and name either side, score or start time in the middle */
  window.flCard = function (o) {
    // The spoken name is the sentence in o.label (teams in full, score or start, channel), read first; the badge, crests
    // and score it summarises are hidden from screen readers so nothing is said twice. Anything extra under the card
    // (prices, the reason it is listed) is still read after it.
    const hide = o.label ? ' aria-hidden="true"' : '';
    if (o.gc) return gameCard(o, hide);
    if (o.compact) return compactCard(o, hide);
    return `<button class="m mx ${o.state === 'in' ? 'is-live' : o.state === 'post' ? 'is-final' : 'is-pre'}${o.cls ? ' ' + o.cls : ''}" ${o.attrs || ''} style="${colours(o)}">${o.label ? `<span class="sr-only">${esc(o.label)}</span>` : ''}
      <span class="mx-top"${hide}>${badge(o)}${o.lg ? `<span class="mx-lg">${esc(o.lg)}</span>` : ''}${o.tv ? `<span class="mx-tv" title="${esc(o.tv)}">${TV}<span class="mx-tvn">${esc(o.tv)}</span></span>` : ''}</span>
      <span class="mx-main"${hide}>${side(o.a)}${middle(o)}${side(o.b)}</span>${o.extra ? `<span class="mx-x">${o.extra}</span>` : ''}</button>`;
  };

  /* The compact score card (v4, the prototype's .compact, for strips of games): the competition and the time on top
     (red with a dot while live), then one line per team: a small crest on the team's colour, the team's mark (BOS) and
     the score on the right. flCard({ compact: true, ...the same facts }) */
  function compactCard(o, hide) {
    const live = o.state === 'in', pre = o.state === 'pre';
    const when = live ? (o.spoil ? 'Live' : o.clock || 'Live') : o.state === 'post' ? (o.final || 'Final') : o.note || o.time || (o.date ? o.date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
    const [fa, fb] = live && !o.spoil ? bump(o.id, String(o.a.score), String(o.b.score)) : [false, false];
    const line = (t, hot) => `<span class="cpt-l${t.lose ? ' lose' : ''}"><span class="cpt-c" style="--tc:${esc(t.color || 'var(--muted)')}">${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</span><span class="cpt-n">${esc(flTeamMark(t) || t.name || '')}</span><b class="num${hot ? ' bump' : ''}">${pre ? '' : o.spoil ? '<span aria-hidden="true">–</span>' : esc(t.score ?? '')}</b></span>`;
    return `<button type="button" class="compact cpt ${live ? 'is-live' : o.state === 'post' ? 'is-final' : 'is-pre'}${o.cls ? ' ' + o.cls : ''}" ${o.attrs || ''}>${o.label ? `<span class="sr-only">${esc(o.label)}</span>` : ''}
      <span class="cpt-h"${hide}><small>${esc(o.lg || '')}</small><small class="${live ? 'on' : ''}">${live ? '<i aria-hidden="true">●</i> ' : ''}${esc(when)}</small></span><span class="cpt-ls"${hide}>${line({ ...o.a, color: o.a.color || o.hc }, fa)}${line({ ...o.b, color: o.b.color || o.ac }, fb)}</span>${o.extra ? `<span class="mx-x">${o.extra}</span>` : ''}</button>`;
  }

  /* The game card of the sport pages (o.gc): the same facts as the standard card, drawn large. Both teams' colours come
     in from the sides, the score is the biggest thing on it, a live game carries a pulsing dot beside its clock, and a
     thin bar along the bottom splits the win chance (o.sliver: { a, d, b }, each 0 to 1, or left out when nobody has
     priced it). Under the card, Floodlight's pick (o.pick: { name, tag, tone: 'hi' | 'mid' | 'lo', model, market,
     hit, href, said }): the confidence tag in the accent, the model's chance beside the market's, and a link to that
     game's props in the Lab. Model and market are whatever the sport hands over; a figure it doesn't have is not drawn. */
  const pc = v => Math.round(v * 100);
  function sliver(o) {
    const s = o.sliver; if (!s || !(s.a > 0) || !(s.b > 0)) return '';
    return `<span class="gc-sliver" aria-hidden="true" title="${esc(s.title || 'Win chance')}"><i class="a" style="flex:${s.a}"></i>${s.d > 0 ? `<i class="d" style="flex:${s.d}"></i>` : ''}<i class="b" style="flex:${s.b}"></i></span>`;
  }
  function pickStrip(p) {
    if (!p) return '';
    const bar = (label, v, k) => v == null ? '' : `<span class="gc-bar ${k}"><em>${label}</em><i><u style="width:${Math.max(2, Math.min(100, pc(v)))}%"></u></i><b class="num">${pc(v)}%</b></span>`;
    const res = p.hit == null ? '' : `<span class="gc-tag ${p.hit ? 'hit' : 'miss'}">${p.hit ? 'Hit' : 'Miss'}</span>`;
    const body = `<span class="gc-pk"><span class="gc-tag ${esc(p.tone || 'lo')}">${esc(p.tag || 'Pick')}</span>${res}<b>${esc(p.name || '')}</b>${p.note ? `<small class="gc-note num">${esc(p.note)}</small>` : ''}</span><span class="gc-mm">${bar(p.label || 'Model', p.model, 'mdl')}${bar('Market', p.market, 'mkt')}</span>`;
    return p.href ? `<a class="gc-pick" href="${esc(p.href)}">${body}<span class="sr-only">. ${esc(p.hrefLabel || 'Open the props for this game in the Lab')}</span><span class="gc-go" aria-hidden="true">Props<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></a>`
      : `<div class="gc-pick"${p.said ? ` role="note" aria-label="${esc(p.said)}"` : ''}>${body}</div>`;
  }
  function gameCard(o, hide) {
    const st = o.state === 'in' ? 'is-live' : o.state === 'post' ? 'is-final' : 'is-pre';
    const top = o.state === 'in' ? `<span class="gc-live"><i></i>${esc(o.spoil ? 'Live' : o.clock || 'Live')}</span>` : o.state === 'post' ? `<span class="gc-st">${esc(o.final || 'Final')}</span>` : `<span class="gc-st">${esc(o.note || 'Upcoming')}</span>`;
    const team = t => `<span class="gc-t${t.lose ? ' lose' : ''}">${t.logo ? logo({ ...t, onerr: `data-name="${esc(t.name)}"` }, 'gc-logo') : ini(t, 'gc-logo')}<span class="gc-n">${t.rank ? `<em class="mx-rk">#${esc(String(t.rank).replace(/^#/, ''))}</em>` : ''}${esc(t.name)}</span>${t.record ? `<small class="gc-rec">${esc(t.record)}</small>` : ''}</span>`;
    let mid;
    if (o.state === 'pre') { const cd = o.date && !o.note ? untilText(+o.date) : '';
      mid = `<span class="gc-mid pre"><b class="gc-time num">${o.time ? esc(o.time) : o.date ? time(o.date) : ''}</b>${cd ? `<small class="num" data-cd="${+o.date}">${cd}</small>` : `<small>${esc(o.sub || (o.date ? o.date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) : ''))}</small>`}</span>` }
    else if (o.spoil) mid = `<span class="gc-mid"><span class="gc-sc num" aria-hidden="true"><b>–</b><i>:</i><b>–</b></span><small>Score hidden<span class="sr-only"> by spoiler-free mode</span></small></span>`;
    else { const [fa, fb] = o.state === 'in' ? bump(o.id, String(o.a.score), String(o.b.score)) : [false, false];
      mid = `<span class="gc-mid"><span class="gc-sc num${String(o.a.score).length + String(o.b.score).length > 4 ? ' long' : ''}"><b class="${o.a.lose ? 'lose' : ''}${fa ? ' bump' : ''}">${esc(o.a.score)}</b><i>:</i><b class="${o.b.lose ? 'lose' : ''}${fb ? ' bump' : ''}">${esc(o.b.score)}</b></span>${o.under ? `<small>${esc(o.under)}</small>` : ''}</span>` }
    return `<div class="gc ${st}${o.cls ? ' ' + o.cls : ''}${o.pick ? ' has-pick' : ''}" style="${gameColours(o)}"><button type="button" class="gc-b" ${o.attrs || ''}>${o.label ? `<span class="sr-only">${esc(o.label)}</span>` : ''}
      <span class="gc-top"${hide}>${top}${o.lg ? `<span class="gc-lg">${o.lgLogo ? `<img src="${esc(o.lgLogo)}" alt="" data-name="${esc(o.lg)}">` : ''}${esc(o.lg)}</span>` : ''}${o.tv ? `<span class="gc-tv" title="${esc(o.tv)}">${TV}<span>${esc(o.tv)}</span></span>` : ''}</span>
      <span class="gc-main"${hide}>${team(o.a)}${mid}${team(o.b)}</span>${o.extra ? `<span class="gc-x">${o.extra}</span>` : ''}${sliver(o)}</button>${pickStrip(o.pick)}</div>`;
  }
  window.flGamePick = pickStrip;
  /* The pick strip and win-chance sliver for a two-way game, from that sport's own forecast P ({pH, pick, top, conf,
     market}: the home side's chance, the side picked, and the market's reading of the home side when there is one).
     o.first is the side the card draws on the left, o.lab the Lab's name for the sport when it has props for it.
     Nothing is worked out here: a forecast that is not ready gives no strip. */
  const LEAN = { Strong: ['Strong lean', 'hi'], Lean: ['Lean', 'mid'], 'Toss-up': ['Toss-up', 'lo'] };
  // the same strip for a game page's scoreboard, with the forecast's predicted score when it gives one ([home, away])
  window.flGameHero = (P, e, o = {}) => {
    const L = window.flGameLean(P, e, o); if (!L.pick) return '';
    const sc = Array.isArray(P.score) && P.score.every(v => Number.isFinite(+v)) ? P.score : null;
    return pickStrip({ ...L.pick, note: sc ? `Predicted score: ${e.home.abbr || e.home.name} ${sc[0]}, ${e.away.abbr || e.away.name} ${sc[1]}` : '' });
  };
  window.flGameLean = (P, e, o = {}) => {
    if (!P || P.ready === false || !(P.pH > 0 && P.pH < 1) || !e?.[P.pick]) return {};
    const home = P.pick === 'home', t = e[P.pick], tag = LEAN[P.conf] || ['Lean', 'mid'], model = P.top ?? (home ? P.pH : 1 - P.pH);
    const market = P.market != null && P.market > 0 && P.market < 1 ? (home ? P.market : 1 - P.market) : null, vs = `${e.away.name} at ${e.home.name}`;
    const left = o.first === 'home' ? P.pH : 1 - P.pH;
    return { sliver: { a: left, b: 1 - left, title: 'Our win chance' },
      pick: { name: t.name, tag: tag[0], tone: tag[1], model, market, label: 'Floodlight',   // one chance: the forecast's own final figure
        said: `Floodlight’s lean: ${t.name}, ${tag[0].toLowerCase()}, model ${pc(model)} percent${market != null ? `, market ${pc(market)} percent` : ''}`,
        href: o.lab ? `#/lab/explorer?sport=${o.lab}&q=${encodeURIComponent(t.name)}` : '', hrefLabel: `Open the props for ${vs} in the Lab` } };
  };
  // a big crest that will not load becomes the team's initials (the shell's monogram only covers pictures up to 72px;
  // fx.js leaves a grey dot once its own retry has failed, and that dot is what this replaces)
  const mono = img => {
    const txt = flTeamMark({ abbr: img.dataset.abbr, name: img.alt || img.dataset.name || img.parentElement?.querySelector('strong')?.textContent.replace(/^#\d+\s+/, '') || '' });
    if (!txt || !img.isConnected) return;
    const m = document.createElement('span'); m.className = 'fl-mono ' + img.className; m.setAttribute('aria-hidden', 'true');
    m.textContent = txt;
    img.replaceWith(m);
  };
  const big = img => img instanceof HTMLImageElement && img.matches('.gc-logo, .mx-logo, .md-sb-crest, #sheet .hero > .board .side > img');
  document.addEventListener('load', ev => { const img = ev.target; if (big(img) && (/^data:image\/svg/.test(img.getAttribute('src') || '') || img.naturalWidth <= 1)) mono(img) }, true);   // the grey dot, or the 1 px blank a missing logo falls back to
  document.addEventListener('error', ev => {
    const img = ev.target; if (!big(img)) return; const src = img.getAttribute('src');
    setTimeout(() => { if (img.getAttribute('src') === src && !(img.complete && img.naturalWidth)) mono(img) }, 80);
  }, true);

  /* the featured card at the top of a day: the same facts, larger, with room for a playing-surface graphic or other panel */
  window.flFeature = function (o) {
    // as: 'article' when the card holds its own buttons (Home); a card that is one big button otherwise
    const tag = o.as || 'button';
    return `<${tag} class="ftr ${o.state === 'in' ? 'is-live' : o.state === 'post' ? 'is-final' : 'is-pre'}${o.panel ? ' has-panel' : ''}${o.cls ? ' ' + o.cls : ''}" ${o.attrs || ''} style="${colours(o)}" aria-label="${esc(o.label || '')}">
      <span class="ftr-body"><span class="mx-top">${badge(o)}${o.lg ? `<span class="mx-lg">${o.lgLogo ? `<img src="${esc(o.lgLogo)}" alt="">` : ''}${esc(o.lg)}</span>` : ''}${o.venue ? `<span class="mx-lg ftr-venue">${esc(o.venue)}</span>` : ''}${o.tv ? `<span class="mx-tv">${TV}${esc(o.tv)}</span>` : ''}</span>
        <span class="mx-main">${side(o.a, o.a.under || '')}${middle(o, true)}${side(o.b, o.b.under || '')}</span>${o.below || ''}${o.foot ? `<span class="ftr-foot">${esc(o.foot)}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>` : ''}${o.acts ? `<span class="ftr-acts">${o.acts}</span>` : ''}</span>
      ${o.panel ? `<span class="ftr-panel">${o.panel}</span>` : ''}</${tag}>`;
  };
  window.flCard.untilText = untilText;

  /* <fl-tilt>: a card that leans toward the pointer, like a trading card held in the hand (transform only, off for reduced motion) */
  customElements.define('fl-tilt', class extends HTMLElement {
    connectedCallback() {
      if (matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.dataset.motion === 'reduce' || matchMedia('(hover:none)').matches) return;
      let raf = 0;
      this.addEventListener('pointermove', ev => { const r = this.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
        cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { this.style.setProperty('--ry', ((x - .5) * 22).toFixed(1) + 'deg'); this.style.setProperty('--rx', ((.5 - y) * 18).toFixed(1) + 'deg'); this.style.setProperty('--mx', (x * 100).toFixed(0) + '%'); this.style.setProperty('--my', (y * 100).toFixed(0) + '%'); this.classList.add('tilting') }) });
      this.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); this.classList.remove('tilting'); this.style.setProperty('--rx', '0deg'); this.style.setProperty('--ry', '0deg') });
    }
  });
})();

/* Loading and error states shared by every sport: a shimmer that has the shape of a match page while it loads,
   and a friendly message with a button instead of a blank or frozen panel. */
window.flSkeleton = () => `<div class="fl-skel" aria-busy="true" aria-label="Loading">
  <div class="fl-skel-hero"><i class="sk-c"></i><i class="sk-s"></i><i class="sk-c"></i></div>
  <div class="fl-skel-tabs">${'<i></i>'.repeat(5)}</div>
  <div class="fl-skel-grid"><i></i><i></i><i></i><i></i></div></div>`;
window.flErrorState = (title, text, act, label = 'Try again', attr = 'data-act') => `<div class="fl-err" role="alert">
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>
  <b>${String(title).replace(/</g, '&lt;')}</b><p>${String(text).replace(/</g, '&lt;')}</p>
  ${act ? `<button class="btn fl-err-btn" ${attr}="${act}">${act === 'closesheet' ? 'Close' : label}</button>` : ''}</div>`;
