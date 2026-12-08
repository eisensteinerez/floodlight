// U5 (Dec 8 review): when today's games are over, Home points at what is next; a page left open across midnight moves
// to the new day; the UFC and boxing tiles always give a date, a countdown or an honest "nothing announced".
// Run: node tests/ui_dec8/u5_day_over.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name, sel) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'ux-dec8', SHOTS); fs.mkdirSync(d, { recursive: true });
  const el = sel ? p.locator(sel).first() : null; if (el && await el.count()) { await el.scrollIntoViewIfNeeded().catch(() => {}); await el.screenshot({ path: path.join(d, name + '.png') }) } else await p.screenshot({ path: path.join(d, name + '.png') }) };
const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const TZ = 'America/New_York', H = 36e5;
const et = (y, mo, d, h, mi = 0) => Date.UTC(y, mo - 1, d, h + 5, mi);          // Eastern Standard Time in December
const ymdET = t => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t).replace(/-/g, '');

const team = (id, name, short, abbr) => ({ id, displayName: name, shortDisplayName: short, abbreviation: abbr, color: '333333', logo: '' });
const T = { phi: team('21', 'Philadelphia Eagles', 'Eagles', 'PHI'), lv: team('13', 'Las Vegas Raiders', 'Raiders', 'LV'), den: team('7', 'Denver Nuggets', 'Nuggets', 'DEN'),
  phx: team('21', 'Phoenix Suns', 'Suns', 'PHX'), min: team('16', 'Minnesota Timberwolves', 'Timberwolves', 'MIN'), mem: team('29', 'Memphis Grizzlies', 'Grizzlies', 'MEM'),
  bos: team('2', 'Boston Celtics', 'Celtics', 'BOS'), lal: team('13', 'Los Angeles Lakers', 'Lakers', 'LAL') };
const comp = (id, a, b, state, sa, sb, t, extra = {}) => ({ id, date: new Date(t).toISOString(), name: `${a.displayName} at ${b.displayName}`,
  competitions: [{ id, date: new Date(t).toISOString(), venue: { fullName: 'Stand-in Arena' }, broadcasts: extra.tv ? [{ market: 'national', names: extra.tv }] : [],
    competitors: [{ homeAway: 'home', team: b, score: state === 'pre' ? '' : String(sb), records: [{ summary: '10-5' }], winner: state === 'post' && sb > sa },
                  { homeAway: 'away', team: a, score: state === 'pre' ? '' : String(sa), records: [{ summary: '9-6' }], winner: state === 'post' && sa > sb }],
    status: { type: { state, completed: state === 'post', shortDetail: state === 'post' ? 'Final' : '', detail: '', description: state === 'post' ? 'Final' : 'Scheduled' } } }] });

/* Tuesday Dec 8 is over (two NBA finals); Wednesday Dec 9 has an NFL night game on national TV and an NBA game */
const TODAY = [['basketball/nba', comp('501', T.den, T.phx, 'post', 110, 101, et(2026, 12, 8, 19))], ['basketball/nba', comp('502', T.bos, T.lal, 'post', 99, 104, et(2026, 12, 8, 20))]];
const TMRW = [['football/nfl', comp('601', T.lv, T.phi, 'pre', 0, 0, et(2026, 12, 9, 20, 15), { tv: ['ESPN'] })], ['basketball/nba', comp('602', T.min, T.mem, 'pre', 0, 0, et(2026, 12, 9, 19, 30))]];
const FRIDAY = [['basketball/nba', comp('701', T.min, T.mem, 'pre', 0, 0, et(2026, 12, 11, 19))]];
const ufcEv = (id, name, t, state) => ({ id, name, date: new Date(t).toISOString(), competitions: [{ date: new Date(t).toISOString(), type: { text: 'Lightweight' }, status: { type: { state, shortDetail: '' } }, venue: { fullName: 'T-Mobile Arena', address: { city: 'Las Vegas' } },
  competitors: [{ athlete: { displayName: 'Fighter One' }, records: [{ summary: '20-2-0' }], winner: state === 'post' }, { athlete: { displayName: 'Fighter Two' }, records: [{ summary: '18-3-0' }] }] }] });
const UFC_NEXT = [ufcEv('u1', 'UFC 999', et(2026, 12, 5, 22), 'post'), ufcEv('u2', 'UFC 1000', et(2026, 12, 12, 22), 'pre')];
const UFC_PAST = [ufcEv('u1', 'UFC 999', et(2026, 12, 5, 22), 'post')];
const UFC_LIVE = [ufcEv('u3', 'UFC Fight Night', et(2026, 12, 8, 21), 'in')];
const BOX = [{ id: 'b1', series: 'Fight Night at the Garden', name: 'Fight Night', a: 'Boxer One', b: 'Boxer Two', ts: et(2026, 12, 19, 21), venue: 'Madison Square Garden', city: 'New York', status: 'NS' }];

// the scoreboards: each league's games on the asked-for Eastern day; the UFC board is undated
async function feeds(ctx, days, o = {}) {
  await ctx.route(/site\.api\.espn\.com\/apis\/site\/v2\/sports\/.*\/scoreboard/, r => {
    const u = new URL(r.request().url()), m = /sports\/([a-z-]+\/[a-z.\-_]+)\/scoreboard/.exec(u.pathname), key = m && m[1], d = u.searchParams.get('dates');
    const events = key === 'mma/ufc' ? (o.ufc || []) : d ? days.flat().filter(([k, e]) => k === key && ymdET(Date.parse(e.date)) === d).map(([, e]) => e) : [];
    return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ events, leagues: [{ abbreviation: (key || '').split('/')[1]?.toUpperCase() }] }) });
  });
  await ctx.route('**/api/box/cards*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events: o.box || [] }) }));
}
const home = (w, clock, days, o = {}) => B.page(w, '', { tz: TZ, clock, before: ctx => feeds(ctx, days, o) }).then(async p => { await p.waitForTimeout(1500); return p });
const brief = p => p.locator('#hub .hm-brief').first().innerText().catch(() => '');

let B;
(async () => {
  B = await boot();

  for (const w of [1280, 390]) await t(`${w}px 23:30 ET, today over: "Day over" keeps its recap and adds What's next with tomorrow's biggest game`, async () => {
    const p = await home(w, et(2026, 12, 8, 23, 30), [TODAY, TMRW]);
    const b = await brief(p);
    assert.match(b, /Everything today has finished · 2 finals/);
    await p.waitForSelector('#hub .hm-nx .hm-bi', { timeout: 8000 });
    const nx = await p.locator('#hub .hm-nx').innerText();
    assert.match(nx, /What’s next/); assert.match(nx, /Biggest game tomorrow/);
    assert.match(nx, /Tomorrow · NFL · Raiders–Eagles · 8:15 PM/); assert.match(nx, /Chosen because/);
    assert.doesNotMatch(nx, /Best prediction tomorrow/, 'no lines for tomorrow: no prediction row');
    assert.doesNotMatch(b, /Pick another day above/);
    await shot(p, `u5-home-next-${w}`, '#hub .hm-brief');
    await p.locator('#hub .hm-nx [data-hubday="1"]').click(); await p.waitForTimeout(1200);
    assert.strictEqual(await p.getAttribute('#hub .hm-day.on', 'data-hubday'), '1');
    assert.ok(await noOverflow(p)); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('tomorrow empty, Friday has games: "Nothing is scheduled tomorrow either. Next game: Fri 7:00 PM"', async () => {
    const p = await home(1280, et(2026, 12, 8, 23, 30), [TODAY, FRIDAY]);
    await p.waitForSelector('#hub .hm-nx .hm-nx-p', { timeout: 10000 });
    assert.match(await p.locator('#hub .hm-nx').innerText(), /Nothing is scheduled tomorrow either\. Next game: Fri 7:00 PM, Timberwolves–Grizzlies\./);
    await p.context().close();
  });

  await t('nothing for 7 days: "No games scheduled in the next 7 days."', async () => {
    const p = await home(1280, et(2026, 12, 8, 23, 30), [TODAY]);
    await p.waitForSelector('#hub .hm-nx .hm-nx-p', { timeout: 15000 });
    assert.match(await p.locator('#hub .hm-nx').innerText(), /No games scheduled in the next 7 days\./); await p.context().close();
  });

  await t('a past day that is over says so and offers "Back to today"', async () => {
    const p = await home(1280, et(2026, 12, 9, 12), [TODAY, TMRW]);
    await p.locator('#hub [data-hubday="-1"]').first().click(); await p.waitForTimeout(1500);
    const b = await brief(p); assert.match(b, /Everything on this day has finished/);
    assert.strictEqual(await p.locator('#hub .hm-brief [data-hubday="0"]').count(), 1); await p.context().close();
  });

  for (const w of [1280, 390]) await t(`${w}px left open across midnight (23:59:50 → 00:00:10 ET): Home moves to the new day once, without a reload`, async () => {
    const p = await home(w, et(2026, 12, 8, 23, 59) + 50e3, [TODAY, TMRW]);
    await shot(p, `u5-home-midnight-before-${w}`, '#hub');
    assert.match(await brief(p), /Day over/);
    // every toast and live-region message, recorded as it appears (a toast leaves after four seconds)
    await p.evaluate(() => { window.__said = []; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('toast')) window.__said.push('toast:' + n.textContent);
      for (const m of ms) if (m.type === 'characterData' || (m.target.getAttribute?.('role') === 'status' && m.target.classList?.contains('sr-only'))) window.__said.push('live:' + m.target.textContent) }).observe(document.body, { childList: true, subtree: true, characterData: true }) });
    await p.clock.runFor(20000); await p.waitForTimeout(1500);
    const st = await p.evaluate(() => ({ date: document.querySelector('#hub .hm-date')?.textContent, on: document.querySelector('#hub .hm-day.on')?.dataset.hubday,
      toasts: window.__said.filter(x => x.startsWith('toast:')).map(x => x.slice(6).replace(/\s*✕$/, '')), live: window.__said.filter(x => /^live:New day/.test(x)).length, yest: document.querySelector('#hub [data-hubday="-1"]')?.getAttribute('aria-label') || '' }));
    assert.match(st.date, /December 9/i); assert.strictEqual(st.on, '0');
    assert.deepStrictEqual(st.toasts.filter(x => /^New day: Wednesday, Dec 9\. Last night’s results are under Yesterday\.$/.test(x)).length, 1);
    assert.match(st.yest, /yesterday/i); assert.ok(st.live >= 1, 'said in the live region');
    assert.doesNotMatch(await brief(p), /Day over/);
    await shot(p, `u5-home-midnight-after-${w}`, '#hub');
    assert.ok(await noOverflow(p)); assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('00:30 ET loaded directly: today is the new day and its games, not last night\'s "Day over"', async () => {
    const p = await home(1280, et(2026, 12, 9, 0, 30), [TODAY, TMRW]);
    assert.match(await p.locator("#hub .hm-date").innerText(), /December 9/i); assert.doesNotMatch(await brief(p), /Day over/);
    await shot(p, `u5-home-0030-1280`, '#hub'); await p.context().close();
  });

  /* ---------- fight tiles ---------- */
  const fights = async (w, o) => { const p = await home(w, et(2026, 12, 8, 12), [TODAY, TMRW], o); await p.waitForTimeout(500); return p };
  const tiles = p => p.evaluate(() => [...document.querySelectorAll('#hub .hm-fight')].map(a => ({ text: a.innerText, live: !!a.querySelector('.pl.live'), cd: a.querySelector('.hm-cd') ? [...a.querySelectorAll('.hm-cd .fig')].map(x => +x.textContent) : null,
    btn: a.querySelector('[data-hubgo]')?.textContent, aria: a.querySelector('[data-hubgo]')?.getAttribute('aria-label') || '' })));
  for (const w of [1280, 390]) await t(`${w}px UFC in 4 days: date with ET, a countdown in days and hours, a labelled button; boxing likewise`, async () => {
    const p = await fights(w, { ufc: UFC_NEXT, box: BOX }), ts = await tiles(p);
    const u = ts.find(x => /UFC 1000/.test(x.text)); assert.ok(u, JSON.stringify(ts));
    assert.match(u.text, /Sat, Dec 12 · 10:00 PM ET/); assert.strictEqual(u.cd[0], 4); assert.ok(u.cd[1] >= 9 && u.cd[1] <= 10, String(u.cd));
    assert.strictEqual(u.btn, 'Open the card'); assert.strictEqual(u.aria, 'Open the UFC 1000 card, Saturday, December 12');
    const bx = ts.find(x => /Fight Night at the Garden/.test(x.text)); assert.ok(bx); assert.match(bx.text, /Sat, Dec 19 · 9:00 PM ET/); assert.ok(bx.cd);
    assert.ok(!ts.some(x => /UFC 999/.test(x.text)), 'a past card is never the "Next" tile');
    await shot(p, `u5-home-fights-${w}`, '#hub .hm-fight');
    assert.ok(await noOverflow(p)); await p.context().close();
  });
  await t('only past UFC events: "No UFC event announced yet" with the last event and "See results"', async () => {
    const p = await fights(1280, { ufc: UFC_PAST }), u = (await tiles(p))[0];
    assert.match(u.text, /No UFC event announced yet/); assert.match(u.text, /Last event: UFC 999 · Dec 5/); assert.strictEqual(u.btn, 'See results'); assert.strictEqual(u.cd, null);
    await p.context().close();
  });
  await t('a UFC card on now: the Live pill and "Follow live"', async () => {
    const p = await fights(1280, { ufc: UFC_LIVE }), u = (await tiles(p))[0];
    assert.ok(u.live); assert.strictEqual(u.btn, 'Follow live'); await p.context().close();
  });
  await t('no boxing events: no boxing tile; no tile ever has a button without a date, a countdown or "not announced"', async () => {
    for (const ufc of [UFC_NEXT, UFC_PAST, UFC_LIVE, []]) {
      const p = await fights(1280, { ufc, box: [] }), ts = await tiles(p);
      assert.ok(!ts.some(x => /boxing/i.test(x.text)));
      for (const x of ts) assert.ok(/ ET\b/.test(x.text) || x.cd || /not announced|announced yet/i.test(x.text), x.text);
      if (!ufc.length) assert.strictEqual(ts.length, 0);
      await p.context().close();
    }
  });

  await done(B);
})();
