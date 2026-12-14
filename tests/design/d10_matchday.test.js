// Matchday: the Soccer hub's feed of game cards and the rebuilt match page, with the game card on the other sports.
// The hub lists the big seven leagues first as pills, shows live games first, then upcoming, then final, each as a
// team-colour card with our lean, a confidence tag and Model against Market bars; a stale list says "Updated hh:mm"
// and nothing louder. The match page has a scoreboard that leaves a sticky mini-score behind, tabs that scroll rather
// than clip at any width, and overview cards for the prediction, form, head to head and the table. No purple, and
// nothing is drawn for a match with no forecast and no market.
// Run: node tests/design/d10_matchday.test.js [--shots before|after]
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const FX = require('./fx_match');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const shot = async (p, name, full) => { if (!SHOTS) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); await p.screenshot({ path: path.join(d, `${name}-${SHOTS}.png`), fullPage: !!full }) };
// the soccer stand-in feeds are pinned to a clock; the other sports' stand-in games follow the real one
const open = async (B, w, hash, sport = 'soccer', fx = true) => { const p = await B.page(w, hash, { sport, tz: FX.TZ, ...(fx ? { clock: FX.NOW } : {}), before: async ctx => { await ctx.addInitScript(() => localStorage.setItem('floodlight-theme', 'floodlight')); if (fx) await FX.feeds(ctx) } }); await p.waitForTimeout(2500); return p };
const scrollBody = (p, y) => p.evaluate(y => { const b = document.querySelector('#sheet .sheet-body'); if (b && b.scrollHeight > b.clientHeight + 40) b.scrollTop = y; else window.scrollTo(0, y) }, y);

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) {
    await t(`soccer hub at ${w}: pills in order, a live-first feed of game cards, picks with bars, a quiet Updated line`, async () => {
      const p = await open(B, w, '#/soccer'); await p.waitForSelector('#groups .gc', { timeout: 15000 });
      const r = await p.evaluate(() => {
        const txt = s => [...document.querySelectorAll(s)].map(x => x.textContent.trim());
        return { chips: txt('#chips .chip').map(s => s.replace(/\s*\d+$/, '')), secs: txt('#groups .md-sec-h').map(s => s.replace(/\s*\d+$/, '')), cards: document.querySelectorAll('#groups .gc').length,
          lead: !!document.querySelector('.md-lead .gc.is-live'), picks: document.querySelectorAll('#groups .gc-pick').length, tags: txt('#groups .gc-tag'), bars: document.querySelectorAll('#groups .gc-bar.mdl').length,
          mkt: document.querySelectorAll('#groups .gc-bar.mkt').length, upd: document.querySelector('.md-upd')?.textContent || '', page: document.querySelector('.shell').innerText,
          over: document.documentElement.scrollWidth > innerWidth + 1, links: [...document.querySelectorAll('#groups a.gc-pick')].map(a => a.getAttribute('href')),
          view: txt('.md-view button') };
      });
      assert.deepStrictEqual(r.chips.slice(1, 8).map(s => s.split(/\s{2,}|\n/)[0]).length, 7);
      assert.ok(/Premier League/.test(r.chips[1]) && /Champions League/.test(r.chips[2]) && /MLS/.test(r.chips[7]), 'league pills out of order: ' + r.chips.join('|'));
      assert.deepStrictEqual(r.secs, ['Live now', 'Upcoming', 'Final']);
      assert.strictEqual(r.cards, FX.DAY.length, 'every match is one card');
      assert.ok(r.lead, 'the lead card is the live match'); assert.ok(r.picks >= 4 && r.bars >= 4 && r.mkt >= 3, JSON.stringify([r.picks, r.bars, r.mkt]));
      assert.ok(r.tags.every(x => ['Strong lean', 'Lean', 'Toss-up', 'Market favourite'].includes(x)), r.tags.join('|'));
      assert.ok(r.links.every(h => /^#\/lab\/explorer\?sport=soccer&q=/.test(h)), r.links.join(' '));
      assert.ok(/^Updated \d/.test(r.upd), r.upd); assert.ok(!/Scores as of|stale|cache|debug/i.test(r.page), 'a developer banner is showing');
      assert.deepStrictEqual(r.view, ['Cards', 'Compact']); assert.ok(!r.over, 'the page scrolls sideways');
      await shot(p, `soccer-hub-${w}`); await shot(p, `soccer-hub-full-${w}`, w === 1440);
      // the compact view: one row per match under its league, the same pick beside it
      await p.evaluate(() => { const b = document.querySelector('.md-view [data-v="rows"]'); b.scrollIntoView({ inline: 'end', block: 'nearest' }); b.click() });   // on a phone it is at the end of the scrolling filter row await p.waitForSelector('#groups .md-lg .md-row', { timeout: 5000 });
      const c = await p.evaluate(() => ({ rows: document.querySelectorAll('#groups .md-row').length, heads: [...document.querySelectorAll('#groups .md-lg-h h3')].map(x => x.textContent), over: document.documentElement.scrollWidth > innerWidth + 1 }));
      assert.strictEqual(c.rows, FX.DAY.length); assert.strictEqual(c.heads[0], 'Premier League'); assert.ok(!c.over);
      await shot(p, `soccer-hub-compact-${w}`);
      await p.context().close();
    });
    await t(`soccer match at ${w}: scoreboard, tabs that scroll and never clip, sticky mini-score, overview cards`, async () => {
      const p = await open(B, w, '#/match/m-pl1'); await p.waitForSelector('#sheet .md-sb', { timeout: 15000 }); await p.waitForTimeout(1200);
      const r = await p.evaluate(() => {
        const sh = document.querySelector('#sheet'), tabs = sh.querySelector('.tabs'), tr = tabs.getBoundingClientRect(), sr = sh.getBoundingClientRect();
        return { score: sh.querySelector('.md-sb-sc')?.textContent.replace(/\s/g, ''), live: !!sh.querySelector('.md-sb .gc-live'), form: sh.querySelectorAll('.md-sb .md-wdl i').length,
          tabs: [...tabs.querySelectorAll('.tab')].map(b => b.textContent.trim()), inside: tr.left >= sr.left - 1 && tr.right <= sr.right + 1, scrolls: getComputedStyle(tabs).overflowX,
          tabH: Math.min(...[...tabs.querySelectorAll('.tab')].map(b => b.getBoundingClientRect().height)), over: document.documentElement.scrollWidth > innerWidth + 1,
          cards: [...sh.querySelectorAll('.mc > .mc-c h3, .mc > .mc-c .mc-h')].map(x => x.textContent.trim().split('\n')[0]), bars: sh.querySelectorAll('.md-pv .gc-bar, .md-pv-r').length,
          lab: sh.querySelector('.md-pv-lab')?.getAttribute('href') || '' };
      });
      assert.strictEqual(r.score.replace('to', ''), '2:1'); assert.ok(r.live); assert.strictEqual(r.form, 10, 'five form chips a side');
      assert.deepStrictEqual(r.tabs.slice(0, 6), ['Overview', 'Stats', 'Lineups', 'Table', 'H2H', 'Our prediction']);
      assert.ok(r.inside, 'the tab row runs past the sheet'); assert.ok(/auto|scroll/.test(r.scrolls), r.scrolls); assert.ok(r.tabH >= 44, 'tab height ' + r.tabH); assert.ok(!r.over);
      assert.ok(/^#\/lab\/explorer\?sport=soccer/.test(r.lab), r.lab);
      const text = await p.evaluate(() => document.querySelector('#sheet .mc').innerText);
      for (const h of ['Key moments', 'Our prediction', 'Form', 'Head to head', 'Table']) assert.ok(text.includes(h), 'no ' + h + ' card');
      assert.ok(/Floodlight/.test(text) && /Market/.test(text), 'no Floodlight v Market');
      await shot(p, `soccer-match-${w}`);
      // every tab can be reached: the last one scrolls into view and the row still sits inside the sheet
      await p.evaluate(() => [...document.querySelectorAll('#sheet .tabs .tab')].pop().scrollIntoView({ inline: 'end', block: 'nearest' })); await p.waitForTimeout(300);
      const last = await p.evaluate(() => { const b = [...document.querySelectorAll('#sheet .tabs .tab')].pop().getBoundingClientRect(); return b.right <= innerWidth + 1 && b.left >= 0 });
      assert.ok(last, 'the last tab cannot be reached');
      await scrollBody(p, 900); await p.waitForTimeout(500);
      const s = await p.evaluate(() => { const m = document.querySelector('#sheet .md-stick'), mini = m.querySelector('.md-mini'), r = mini.getBoundingClientRect(); return { stuck: m.classList.contains('stuck'), shown: r.height > 20 && r.top >= 0 && r.bottom <= innerHeight, text: mini.textContent.replace(/\s+/g, ' ') } });
      assert.ok(s.stuck && s.shown, 'the mini-score is not stuck: ' + JSON.stringify(s)); assert.ok(/ARS/.test(s.text) && /MCI/.test(s.text) && /2/.test(s.text), s.text);
      await shot(p, `soccer-match-scrolled-${w}`);
      await p.context().close();
    });
  }
  await t('no purple: a violet team colour is painted as blue on the card and the scoreboard', async () => {
    const p = await open(B, 1280, '#/soccer');
    const r = await p.evaluate(() => { const hue = s => { const m = /--hcs:(#[0-9a-f]{6})/i.exec(s); if (!m) return null; const n = parseInt(m[1].slice(1), 16), R = (n >> 16) / 255, G = (n >> 8 & 255) / 255, B = (n & 255) / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn; if (d < .08) return null; let h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; return (h * 60 + 360) % 360 };
      return [hue(window.flGameColours({ hc: '#552583', ac: '#007a33' })), hue(window.flGameColours({ hc: '#c8102e', ac: '#007a33' }))] });
    assert.ok(r[0] != null && (r[0] < 250 || r[0] > 335), 'still purple: hue ' + r[0]); assert.ok(r[1] < 20 || r[1] > 340, 'a red was changed: ' + r[1]);
    await p.context().close();
  });
  await t('a goal toast sits below the header on a desktop and above the tab bar on a phone', async () => {
    for (const w of [1440, 390]) {
      const p = await open(B, w, '#/soccer');
      const r = await p.evaluate(() => { const host = document.querySelector('#toasts, .toasts'); if (!host) return null; const x = document.createElement('div'); x.className = 'toast'; x.textContent = 'Goal'; host.appendChild(x);
        const tr = x.getBoundingClientRect(), hd = document.querySelector('.topbar, header.top, .fl-top, header')?.getBoundingClientRect(), tb = document.querySelector('.fl-tabbar, .tabbar, nav.bottom')?.getBoundingClientRect();
        return { top: tr.top, bottom: tr.bottom, head: hd ? hd.bottom : 0, bar: tb && tb.height ? tb.top : innerHeight } });
      if (r) { if (w > 820) assert.ok(r.top >= r.head - 1, `toast over the header at ${w}: ${JSON.stringify(r)}`); else assert.ok(r.bottom <= r.bar + 1 && r.top > r.head, `toast over the bars at ${w}: ${JSON.stringify(r)}`) }
      await p.context().close();
    }
  });
  for (const sp of ['basketball', 'football', 'hockey']) await t(`${sp}: games are game cards; a pick strip only where that sport's forecast is ready`, async () => {
    for (const w of [1440, 390]) {
      const p = await open(B, w, '#/' + sp, sp, false); await p.waitForSelector('.cards .gc', { timeout: 15000 });
      const r = await p.evaluate(() => ({ cards: document.querySelectorAll('.cards .gc').length, old: document.querySelectorAll('.cards .mx').length, over: document.documentElement.scrollWidth > innerWidth + 1,
        clip: [...document.querySelectorAll('.cards .gc .gc-main')].some(m => m.scrollWidth > m.clientWidth + 1), picks: [...document.querySelectorAll('.cards .gc-pick')].map(x => x.textContent.replace(/\s+/g, ' ').trim()) }));
      assert.ok(r.cards >= 1 && !r.old, JSON.stringify(r)); assert.ok(!r.over && !r.clip, 'a card is cut off at ' + w);
      assert.ok(r.picks.every(x => /Floodlight\s*\d+%/.test(x)), r.picks.join('|'));
      await shot(p, `${sp}-hub-${w}`);
      await p.context().close();
    }
  });
  await t('game page (any sport): the stadium hero with both crests and the Match Centre tabs inside the sheet (v4)', async () => {
    for (const w of [1440, 390]) {
      // the match-centre overlay, as Home and Live open it
      const p = await open(B, w, '#/basketball', 'basketball', false); await p.evaluate(() => window.flMC.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 15000 }); await p.waitForTimeout(1200);
      const r = await p.evaluate(() => { const h = document.querySelector('#flMC .gz-hero'), nav = document.querySelector('#flMC .gz-tabs'), s = document.querySelector('.gx-sheet').getBoundingClientRect(), n = nav?.getBoundingClientRect();
        return { bg: getComputedStyle(h).backgroundImage, crests: h.querySelectorAll('.gx-title .gx-crest :is(img,.fl-mono)').length, inside: !n || (n.left >= s.left - 1 && n.right <= s.right + 1), over: document.documentElement.scrollWidth > innerWidth + 1 } });
      assert.ok(/gradient/.test(r.bg), 'no stadium photo panel behind the scoreboard'); assert.strictEqual(r.crests, 2); assert.ok(r.inside && !r.over);
      await shot(p, `game-basketball-${w}`);
      await p.context().close();
    }
  });
  await t('one countdown format on the cards: "in 2h 46m" or "in 31m", never a ticking mm:ss', async () => {
    const p = await open(B, 1440, '#/soccer'); await p.waitForSelector('#groups .gc [data-cd]', { timeout: 15000 });
    const cds = await p.evaluate(() => [...document.querySelectorAll('#groups [data-cd]')].map(x => x.textContent.trim()).filter(Boolean));
    assert.ok(cds.length >= 4, 'countdowns: ' + cds.length); assert.ok(cds.every(c => /^(in \d+h \d+m|in \d+m|Starting)$/.test(c)), cds.join('|'));
    await p.context().close();
  });
  for (const w of [1440, 390]) await t(`soccer at ${w}: Tables opens a league table as a page`, async () => {
    const p = await open(B, w, '#/soccer'); await p.waitForSelector('[data-act="tables"]', { timeout: 15000 });
    const b = p.locator('[data-act="tables"]').first(); await b.scrollIntoViewIfNeeded(); assert.match(await b.getAttribute('aria-label'), /^Tables: Premier League/);
    await b.click(); await p.waitForTimeout(2000);
    const r = await p.evaluate(() => { const s = document.querySelector('#sheet'), b = s.getBoundingClientRect(); return { open: s.classList.contains('open'), w: b.width, name: s.querySelector('h3')?.textContent, tab: s.querySelector('.tab.on')?.textContent.trim(), rows: s.querySelectorAll('.pane tr, .pane [role="row"], .pane li').length } });
    assert.ok(r.open && r.w >= Math.min(w, 900) - 40, JSON.stringify(r)); assert.strictEqual(r.name, 'Premier League'); assert.strictEqual(r.tab, 'Table'); assert.ok(r.rows >= 4, 'table rows: ' + r.rows);
    await shot(p, `soccer-tables-${w}`);
    await p.context().close();
  });
  for (const w of [1440, 390]) await t(`football game at ${w}: its own address, a full page, the scoreboard with our pick and predicted score, tabs that scroll`, async () => {
    const p = await open(B, w, '#/football', 'football', false); await p.waitForSelector('.cards .gc-b', { timeout: 15000 });
    await p.locator('.cards .gc-b').first().click(); await p.waitForTimeout(2000);
    const r = await p.evaluate(() => { const s = document.querySelector('#sheet'), b = s.getBoundingClientRect(), tabs = s.querySelector('.sheet-body > .tabs'), tr = tabs.getBoundingClientRect(), hero = s.querySelector('.hero');
      return { hash: location.hash, w: b.width, rail: !!document.querySelector('.shell > .rail')?.offsetParent, bg: getComputedStyle(hero).backgroundImage, crests: hero.querySelectorAll('.board .side :is(img,.fl-mono,.crest-ini)').length,
        pick: hero.querySelector('.gc-pick')?.textContent.replace(/\s+/g, ' ').trim() || '', bars: hero.querySelectorAll('.gc-pick .gc-bar').length, inside: tr.left >= b.left - 1 && tr.right <= b.right + 1, ox: getComputedStyle(tabs).overflowX,
        tabH: Math.min(...[...tabs.querySelectorAll('.tab')].map(x => x.getBoundingClientRect().height)), over: document.documentElement.scrollWidth > innerWidth + 1, rec: [...hero.querySelectorAll('.side .rec')].map(x => x.textContent.trim()) } });
    assert.match(r.hash, /^#\/match\/football\/\d+$/); assert.ok(r.w >= Math.min(w, 1200) - 80, 'not a full page: ' + r.w); if (w > 820) assert.ok(!r.rail, 'the league rail is still beside the game');
    assert.match(r.bg, /gradient/); assert.strictEqual(r.crests, 2); assert.ok(r.rec.every(x => /\d/.test(x)), 'records: ' + r.rec.join('|'));
    assert.match(r.pick, /(Strong lean|Lean|Toss-up).+Predicted score: \S+ \d+, \S+ \d+.*Floodlight ?\d+%/); assert.ok(r.bars >= 1 && r.bars <= 2, 'one chance of ours, and the market at most: ' + r.bars);
    assert.ok(!/Model/.test(r.pick), 'two chances of ours side by side');
    assert.ok(r.inside && /auto|scroll/.test(r.ox) && r.tabH >= 44 && !r.over, JSON.stringify(r));
    await shot(p, `football-game-${w}`);
    await p.evaluate(() => closeSheet()); await p.waitForTimeout(400); assert.strictEqual(await p.evaluate(() => location.hash), '#/football');
    await p.context().close();
    // the address opens the same page on its own
    const q = await open(B, w, r.hash, 'football', false); await q.waitForSelector('#sheet .hero > .board', { timeout: 15000 });
    assert.strictEqual(await q.evaluate(() => S.stack[0]?.type), 'fbgame'); assert.strictEqual(await q.evaluate(() => location.hash), r.hash);
    await q.context().close();
  });
  await done(B);
})();
