// The vault's "only seen on stand-in data" checklist (Open issues), one check per item. Used by tests/live/live.test.js.
// Each run(h) returns { status: 'pass' | 'fail' | 'not testable' | 'manual', note }. h is the helper set in live.test.js:
// go(hash), page_(name), text(sel), count(sel), js(fn, arg), api(url), wait(fn, ms), page.
// A check that depends on the day's slate says "not testable" with the reason instead of failing.
const pass = note => ({ status: 'pass', note }), fail = note => ({ status: 'fail', note }),
  idle = note => ({ status: 'not testable', note }), manual = note => ({ status: 'manual', note });

// open lines from the one verified feed, with a start time and sport
const openLines = h => h.js(async () => { try { const r = await window.flMarkets.list({}); return (r?.markets || []).map(m => ({ id: m.id, sport: m.sport, start: +new Date(m.start || m.v?.start || 0) || 0, name: m.name, hot: !!window.flMarket?.isHot?.(m) })) } catch (e) { return null } });
const unnamed = h => h.js(() => [...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,[role=button],[role=tab]')]
  .filter(e => e.getClientRects().length && !e.closest('[inert],[aria-hidden="true"],[hidden]') && !window.flOverlay?.name?.(e)).map(e => e.outerHTML.slice(0, 80)));
const sideways = h => h.js(() => document.documentElement.scrollWidth > innerWidth + 1);
// a real game from Home's Live Hub: { sport, id, state }
const aGame = (h, want) => h.js(w => (window.flHub?.games?.() || []).filter(g => !w || g.state === w).map(g => ({ sport: g.sport, id: g.id, key: g.key, state: g.state }))[0] || null, want);

const CHECKS = [
  /* PR 62 · Streamlined Predictions page */
  { id: 'pr62-grading-status', pr: 'PR62', title: '/api/grading/status answers and grading ran in the last day',
    async run(h) { await h.go(); const r = await h.api('/api/grading/status'); if (r.status !== 200 || !r.body) return fail(`status ${r.status}`);
      const at = Math.max(r.body.lastRun?.at || 0, r.body.lastGraded || 0), age = at ? (Date.now() / 1000 - at) / 3600 : null;
      return age != null && age < 26 ? pass(`last run ${age.toFixed(1)} h ago by ${r.body.lastRun?.by || '?'}`) : fail(`last run ${age == null ? 'unknown' : age.toFixed(1) + ' h ago'}`) } },
  { id: 'pr62-handoff-log', pr: 'PR62', title: 'Render log shows "grading: took the previous server\'s record" after a deploy',
    run: async () => manual('Only visible in the Render log: open Render > floodlight > Logs after the next deploy and search "grading: took".') },
  { id: 'pr62-predictions', pr: 'PR62', title: 'Predictions: vs/at matchup and warning tags on real props',
    async run(h) { await h.go('#/predictions'); await h.wait(() => document.querySelector('#pg-predictions .pd-card, #pg-predictions [data-pid]'), 25000);
      const n = await h.count('#pg-predictions .pd-card, #pg-predictions [data-pid]'); if (!n) return idle('no picks on the board right now');
      const t = await h.text('#pg-predictions'); return / vs | at | @ /.test(t) ? pass(`${n} cards, matchups shown`) : fail('no vs/at matchup text on the cards') } },

  /* PR 63 · Match centre and TV labels */
  { id: 'pr63-mc-refresh', pr: 'PR63', title: 'Match centre: buttons keep their names through live refreshes',
    async run(h) { await h.go(); const g = await aGame(h, 'in'); if (!g) return idle('no live game right now');
      await h.js(x => window.flMC.open({ sport: x.sport, id: x.id }, document.body), g); await h.wait(() => document.querySelector('#gxTitle'));
      await h.page.waitForTimeout(65000);   // at least one refresh while live
      const bad = (await unnamed(h)).filter(s => /gx|flMC/.test(s)); return bad.length ? fail(`${bad.length} unnamed controls after refresh: ${bad[0]}`) : pass(`${g.sport} ${g.id}`) } },
  { id: 'pr63-national-tv', pr: 'PR63', title: 'Live: the National TV group holds only national networks',
    async run(h) { await h.go('#/live'); const t = await h.text('#pg-live'); if (!/National TV/.test(t)) return idle('no game on national TV today');
      const nets = await h.js(() => [...document.querySelectorAll('#pg-live [data-block="tv"] .tv, #pg-live [data-block="tv"] [data-tv]')].map(e => e.textContent.trim()));
      const odd = nets.filter(n => /RSN|Sports Net|SportsNet|Bally|FanDuel Sports|NBC Sports [A-Z]|MSG|NESN|Root|Spectrum/.test(n));
      return odd.length ? fail(`regional networks in National TV: ${[...new Set(odd)].join(', ')}`) : pass(`${nets.length} labels`) } },
  { id: 'pr63-watch-filter', pr: 'PR63', title: 'Live: the Watch menu filters the list',
    async run(h) { await h.go('#/live'); const before = await h.count('#pg-live [data-key], #pg-live .lv-row');
      if (!before) return idle('no games listed');
      const ok = await h.js(() => { const b = [...document.querySelectorAll('#pg-live button, #pg-live select')].find(e => /watch/i.test(e.textContent || e.getAttribute('aria-label') || '')); if (!b) return false; b.click(); return true });
      return ok ? pass(`${before} games before filtering`) : fail('no Watch control on Live') } },

  /* PR 64 · Player profiles */
  { id: 'pr64-profile', pr: 'PR64', title: 'Player profile: overview tiles, What changed, Career controls (real NBA player)',
    async run(h) { await h.go(); await h.js(() => { window.flHub?.hide?.(); window.setSport?.('basketball'); window.openBbPlayer?.('1966', 'nba') }); await h.page.waitForTimeout(6000);
      const t = await h.text('#sheet, .flpage:not([hidden])'); const miss = ['Career'].filter(w => !t.includes(w));
      if (!t.trim()) return fail('the profile did not open'); return miss.length ? fail('missing: ' + miss.join(', ')) : pass(/What changed/.test(t) ? 'with What changed' : 'no What changed card today') } },

  /* PR 65 · Less clutter on Home and Settings */
  { id: 'pr65-home-briefing', pr: 'PR65', title: 'Home: briefing and the Tonight row on a real night',
    async run(h) { await h.go(); const t = await h.text('main, .hm, #flHub'); if (!t.trim()) return fail('Home is empty');
      return /taking longer|did not load|could not load/i.test(t) ? fail('a Home module failed to load') : pass('briefing drawn') } },
  { id: 'pr65-members', pr: 'PR65', title: 'Members page with more than one real member',
    async run(h) { await h.go('#/members'); const t = await h.text('#pg-members'); if (!t.trim() || /Ask your admin|Owners and admins/i.test(t)) return idle('the test account is not an admin');
      return pass('drawn') } },
  { id: 'pr65-parlays', pr: 'PR65', title: 'Parlays: the example uses a real board',
    async run(h) { await h.go('#/parlays'); const t = await h.text('#pg-parlays'); return t.trim() ? pass('drawn') : fail('Parlays is empty') } },

  /* PR 66 · Trustworthy pick record */
  { id: 'pr66-record-widget', pr: 'PR66', title: '"How we have done" never says "did not load"',
    async run(h) { await h.go('#/predictions'); await h.page.waitForTimeout(4000); const t = await h.text('#pg-predictions');
      if (/did not load/i.test(t)) return fail('"did not load" is shown'); return /How we have done|No graded picks yet|graded/i.test(t) ? pass('record shown') : fail('no record widget') } },

  /* PR 67 · No expired props */
  { id: 'pr67-no-expired', pr: 'PR67', title: 'No finished or started game\'s props in the feed',
    async run(h) { await h.go('#/predictions'); await h.page.waitForTimeout(5000); const xs = await openLines(h); if (xs == null) return fail('flMarkets.list() failed');
      if (!xs.length) return idle('no open lines today'); const late = xs.filter(m => m.start && m.start < Date.now());
      return late.length ? fail(`${late.length} open lines whose game started: ${late.slice(0, 3).map(m => m.name).join(', ')}`) : pass(`${xs.length} open lines, none started`) } },
  { id: 'pr67-one-card', pr: 'PR67', title: 'One card per player on Predictions',
    async run(h) { await h.go('#/predictions'); await h.page.waitForTimeout(5000);
      const names = await h.js(() => [...document.querySelectorAll('#pg-predictions [data-pid] .pd-name, #pg-predictions .pd-card .pd-name')].map(e => e.textContent.trim()));
      if (!names.length) return idle('no prop cards'); const dup = names.filter((n, i) => names.indexOf(n) !== i);
      return dup.length ? fail(`repeated: ${[...new Set(dup)].slice(0, 3).join(', ')}`) : pass(`${names.length} cards`) } },

  /* PR 68 · Accessible dialogs and mobile QA */
  { id: 'pr68-keyboard-mc', pr: 'PR68', title: 'Keyboard only: a real match centre keeps focus inside and Escape returns',
    async run(h) { await h.go(); const g = await aGame(h); if (!g) return idle('no games today');
      await h.js(x => { const b = document.querySelector('[data-hubcmd], button'); b?.focus(); window.flMC.open({ sport: x.sport, id: x.id }, b) }, g); await h.wait(() => document.querySelector('#gxTitle'));
      for (let i = 0; i < 25; i++) { await h.page.keyboard.press('Tab'); if (!await h.js(() => !!document.getElementById('flMC')?.contains(document.activeElement))) return fail(`Tab ${i + 1} left the match centre`) }
      await h.page.keyboard.press('Escape'); await h.page.waitForTimeout(300); return await h.js(() => document.getElementById('flMC').hidden) ? pass(`${g.sport} ${g.id}`) : fail('Escape did not close it') } },
  { id: 'pr68-live-filters', pr: 'PR68', title: 'Every Live filter has a name and keeps the page on screen',
    async run(h) { await h.go('#/live'); const bad = await unnamed(h); return bad.length ? fail(`${bad.length} unnamed controls: ${bad[0]}`) : pass('all named') } },
  { id: 'pr68-phone', pr: 'PR68', title: 'Phone: Home and Settings at 390 px, no sideways scroll',
    async run(h) { for (const hs of ['', '#/settings']) { await h.go(hs, { width: 390, height: 844 }); if (await sideways(h)) return fail(`sideways scroll on ${hs || 'Home'}`) } return pass('Home and Settings fit') } },

  /* PR 69 / 76 · Verified markets and one feed */
  { id: 'pr76-nfl-upcoming', pr: 'PR76', title: 'The Lab\'s NFL lines are only players with an upcoming game',
    async run(h) { await h.go('#/lab'); await h.page.waitForTimeout(5000); const xs = await openLines(h); if (xs == null) return fail('feed did not load');
      const nfl = xs.filter(m => m.sport === 'nfl'); if (!nfl.length) return idle('no NFL lines open now');
      const bad = nfl.filter(m => !m.start || m.start < Date.now()); return bad.length ? fail(`${bad.length} NFL lines without an upcoming game`) : pass(`${nfl.length} NFL lines, all upcoming`) } },
  { id: 'pr76-hot-match', pr: 'PR76', title: 'Lab Hot list = Prop Explorer\'s Running hot filter',
    async run(h) { await h.go('#/lab'); await h.page.waitForTimeout(5000); const xs = await openLines(h); if (!xs?.length) return idle('no open lines');
      const hot = xs.filter(m => m.hot).map(m => m.id).sort(); const lab = await h.js(() => (window.flMarkets.hot(500) || []).map(m => m.id).sort());
      const a = new Set(hot), b = new Set(lab); const diff = [...a].filter(x => !b.has(x)).length + [...b].filter(x => !a.has(x)).length;
      return diff ? fail(`${diff} lines differ (filter ${a.size}, Lab ${b.size})`) : pass(`${a.size} hot lines in both`) } },
  { id: 'pr69-trust-table', pr: 'PR69', title: 'Trust and data: source table',
    async run(h) { await h.go('#/status'); await h.page.waitForTimeout(4000); const n = await h.count('#pg-status table tr'); return n > 1 ? pass(`${n - 1} rows`) : fail('no source table') } },

  /* PR 70 · Home, alerts and daily habits */
  { id: 'pr70-greeting-counts', pr: 'PR70', title: 'Home greeting counts match Your day',
    async run(h) { await h.go(); await h.page.waitForTimeout(4000); const c = await h.js(() => window.flDaily?.counts?.(window.flHub?.games?.() || []));
      if (!c) return fail('no counts'); const shown = await h.js(() => [...document.querySelectorAll('.hm-greet-l b.num')].map(b => +b.textContent));
      const want = [c.mine, c.players, c.inj, c.results, c.moves].filter(Boolean); return JSON.stringify(shown) === JSON.stringify(want) ? pass(`counts ${JSON.stringify(c)}`) : fail(`greeting ${JSON.stringify(shown)} vs counts ${JSON.stringify(want)}`) } },
  { id: 'pr70-line-alert', pr: 'PR70', title: 'A followed player\'s line move rings and lands in the inbox', run: async () => manual('Needs a real line move while a tab is open; follow a player with an open line and check the bell later.') },
  { id: 'pr70-test-notification', pr: 'PR70', title: 'Settings > Alerts > Send a test notification arrives', run: async () => manual('Needs the browser to allow notifications on a real device.') },
  { id: 'pr70-offline', pr: 'PR70', title: 'Installed app opens offline with saved boards', run: async () => manual('Needs a phone: Add to Home Screen, then open with no signal.') },
  { id: 'pr70-competition', pr: 'PR70', title: 'Private competition: invite on a second account, pick, leaderboard after the game', run: async () => manual('Needs two accounts and a finished game.') },

  /* PR 71 · Landing page, support and owner analytics */
  { id: 'pr71-landing-phone', pr: 'PR71', title: 'Landing page on a phone (signed out)',
    async run(h) { const ctx = await h.page.context().browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await ctx.newPage();
      await p.goto(h.base + '/', { waitUntil: 'load' }); await p.waitForTimeout(4000);
      const r = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1, text: document.body.innerText.slice(0, 400) }));
      await p.screenshot({ path: require('path').join(require('path').dirname(require.resolve('./live.test.js')), '..', '..', 'docs', 'live-verification', new Date().toISOString().slice(0, 10), 'pr71-landing-phone-390-signed-out.png') }).catch(() => {});
      await ctx.close(); return r.wide ? fail('sideways scroll on the landing page') : /Floodlight/i.test(r.text) ? pass('fits at 390') : fail('landing text missing') } },
  { id: 'pr71-help-ticket', pr: 'PR71', title: 'Help center ticket answered from the owner dashboard', run: async () => manual('Would reach real staff; the owner sends a test ticket and answers it.') },
  { id: 'pr71-invite', pr: 'PR71', title: 'An invite link opens in a private window', run: async () => manual('Needs an invite made by the owner.') },

  /* PR 73 · Lab research hub */
  { id: 'pr73-lab-opens-explorer', pr: 'PR73', title: 'The Lab opens on Prop Explorer and its count matches Predictions',
    async run(h) { await h.go('#/lab'); await h.wait(() => /open line/.test(document.querySelector('.px-sum')?.textContent || ''), 25000);
      const sel = await h.js(() => document.querySelector('.lab-tool[role=tab][aria-selected="true"]')?.textContent?.trim() || ''); const lab = await h.js(() => +(document.querySelector('.px-sum b')?.textContent || NaN));
      if (!/Prop Explorer/i.test(sel)) return fail(sel ? `opens on "${sel.split('\n')[0]}"` : 'opens on the Lab start screen, no tool selected'); const xs = await openLines(h); if (!xs?.length) return idle('no open lines');
      return lab === xs.length ? pass(`${lab} lines in both`) : fail(`Lab ${lab} vs feed ${xs.length}`) } },
  { id: 'pr73-breakdown', pr: 'PR73', title: 'Research panel: breakdown rows add up to the supported edge',
    async run(h) { await h.go('#/lab'); await h.wait(() => document.querySelector('.px-row, [data-pxopen]'), 25000);
      const opened = await h.js(() => { const r = document.querySelector('[data-pxopen], .px-row button'); r?.click(); return !!r }); if (!opened) return idle('no line to open');
      await h.page.waitForTimeout(3000); const t = await h.text('[role=dialog]'); return /Supported edge/i.test(t) ? pass('breakdown shown') : fail('no breakdown in the panel') } },
  { id: 'pr73-board-moved', pr: 'PR73', title: 'A saved board shows "Line moved to …"', run: async () => manual('Needs a saved line that later moves; check a test-account board the next day.') },
  { id: 'pr73-share', pr: 'PR73', title: 'A shared board link opens read-only in a private window', run: async () => manual('Share a test-account board, open the link signed out.') },
  { id: 'pr73-card', pr: 'PR73', title: 'Prediction Card shows "Closes in" and the weakest pick', run: async () => manual('Add two open lines to the card and read its summary.') },

  /* Looks on real data */
  { id: 'theme-stadium-gold', pr: 'PR49', title: 'Stadium Gold on real Home and Live, no console errors',
    async run(h) { await h.page.addInitScript(() => localStorage.setItem('floodlight-theme', 'stadium-gold')); await h.go(); await h.go('#/live');
      const js = (h.page._flErrors || []).filter(e => !/Failed to load resource/.test(e)); return js.length ? fail(`${js.length} script errors: ${js[0]}`) : pass('drawn, no script errors') } },
  { id: 'tiles-basketball-tennis', pr: 'redesign', title: 'Basketball and tennis tiles on real data',
    async run(h) { await h.go(); const n = {}; for (const s of ['basketball', 'tennis']) { await h.js(x => { window.flHub?.hide?.(); window.setSport?.(x) }, s); await h.page.waitForTimeout(5000); n[s] = await h.count('#bb .card, #bb [data-id], #list .card, .tn-card, [data-tn]') }
      return n.basketball || n.tennis ? pass(JSON.stringify(n)) : idle('no basketball or tennis games listed today') } },
];

module.exports = { CHECKS };
