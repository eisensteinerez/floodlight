// Items 2a–2d (Dec 8): a crest that never loads becomes the team's initials; a league table served from the server's
// last good copy says how old it is and lights "Some data delayed"; Kalshi is a watched source; anything still
// loading after 8 seconds says so with Try again.
// Run: node tests/ui_dec8/items2.test.js
const assert = require('assert');
const { boot, t, done } = require('./harness');
const AT = Date.UTC(2026, 11, 8, 2, 41) / 1000;

(async () => {
  const B = await boot();

  await t('2a: a team crest the server cannot find becomes the team initials, not a hole', async () => {
    const p = await B.page(1280, '#/soccer', { sport: 'soccer', before: ctx => ctx.route(/\/api\/img\/team/, r => r.fulfill({ status: 404, body: '' })) });
    const r = await p.evaluate(() => new Promise(res => {
      const box = document.createElement('div'); box.id = 'crestBox';
      box.innerHTML = '<img class="crest" alt="" src="/api/img/team?name=Hapoel%20Beer%20Sheva&t=' + Date.now() + '">';
      document.body.appendChild(box);
      setTimeout(() => { const x = box.firstElementChild; res({ tag: x.tagName, text: x.textContent, cls: x.className, hidden: x.getAttribute('aria-hidden'), vis: getComputedStyle(x).visibility }) }, 1500);
    }));
    assert.deepStrictEqual({ tag: r.tag, text: r.text, hidden: r.hidden }, { tag: 'SPAN', text: 'HB', hidden: 'true' }, JSON.stringify(r));
    assert.ok(/crest-ini/.test(r.cls) && r.vis === 'visible', JSON.stringify(r));
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('2b: a FotMob table from the last good copy says how old it is, and "Some data delayed" names it', async () => {
    const p = await B.page(1280, '#/soccer', { sport: 'soccer', tz: 'America/New_York', clock: AT * 1000 + 6e5, before: ctx => ctx.route(/\/api\/fm\/league\?/, r => r.fulfill({ contentType: 'application/json', headers: { 'x-fl-stale': String(AT) },
      body: JSON.stringify({ id: 127, name: 'Ligat HaAl', season: '2026/2027', table: [{ rank: 1, id: '1', name: 'Hapoel Beer Sheva', played: 12, wins: 9, draws: 2, losses: 1, goals: '25-8', gd: 17, pts: 29 }], legend: [], fixtures: [], fetched: AT, stale: AT }) })) });
    await p.evaluate(() => fetch('/api/fm/league?id=127')); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const s = window.flFeeds.list().find(x => x.id === 'api:fm'); return { bad: s?.bad, stale: s?.stale, good: s?.good, line: s && window.flFeeds.line(s) } });
    assert.ok(r.bad && r.stale && r.good === AT * 1000, JSON.stringify(r));
    assert.match(r.line, /isn’t answering right now\. Showing the last good data from 9:41/);
    const html = await p.evaluate(at => fmTableHTML({ id: 127, season: '2026/2027', table: [{ rank: 1, id: '1', name: 'Hapoel Beer Sheva', pts: 29 }], stale: at }), AT);
    assert.match(html, /data-fl-stale>FotMob isn’t answering right now, so this is the table from 9:41/);
    // on screen, that stamp is the page's own late data: the header notice shows
    await p.evaluate(h => { const d = document.createElement('div'); d.id = 'tblBox'; d.innerHTML = h; document.querySelector('#view, main, body').prepend(d) }, html);
    await p.waitForTimeout(400);
    assert.ok(await p.evaluate(() => { const b = document.getElementById('syncWarn'); return !!b && !b.hidden }), 'no "Some data delayed" with a stale table on screen');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await t('2c: Kalshi is a watched source, so a failure or an old copy is named in the panel', async () => {
    const p = await B.page(1280, '#/soccer', { sport: 'soccer' });
    assert.strictEqual(await p.evaluate(() => window.flFeeds.sourceOf('/api/kalshi/events?series_ticker=KXNHL')?.id), 'api:kalshi');
    await p.context().close();
  });

  for (const w of [1280, 390]) await t(`2d ${w}: a spinner still going after 8 s says so, with Try again`, async () => {
    const p = await B.page(w, '#/soccer', { sport: 'soccer', clock: Date.now() });
    await p.evaluate(() => { const c = document.createElement('section'); c.className = 'card'; c.id = 'spinCard';
      c.innerHTML = '<p class="lb"><span class="pd-spin" aria-hidden="true"></span><b>Loading the game feed…</b></p>'; document.querySelector('#view, main, body').prepend(c) });
    await p.clock.runFor(10500); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const n = document.querySelector('#spinCard .fl-slow'); return n && { text: n.innerText, btn: !!n.querySelector('button'), w: n.getBoundingClientRect().width, vw: innerWidth } });
    assert.ok(r, 'no message after 10 s');
    assert.match(r.text, /taking longer than expected/); assert.ok(r.btn && r.w <= r.vw, JSON.stringify(r));
    await p.evaluate(() => document.querySelector('#spinCard .pd-spin').remove()); await p.clock.runFor(2500); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => !!document.querySelector('#spinCard .fl-slow')), false, 'the message stayed after the spinner went');
    assert.deepStrictEqual(p.errors, []); await p.context().close();
  });

  await done(B);
})();
