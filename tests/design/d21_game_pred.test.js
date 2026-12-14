// The game page's Prediction card (matchcentre.js predBlock): the pick's chance against the market's as the kit's
// Model-vs-Market bars (flKit.mvm), with the gap in points, instead of a sentence. One forecast item, in the shape
// /api/forecast/list answers with (forecaster.py upcoming()), can read three ways:
//   blended    the published chance mixes the model and the market (football): "Floodlight" against "Market"
//   no price   one bar and "No market price, so no gap"; nothing is drawn for a number that is not there
//   market's   the published chance is the market's own (a priced soccer or NBA game since Dec 9): the bars set the
//              "Floodlight model" against the market, a line says whose number the published one is, and the strip
//              under the scoreboard carries the same two numbers
// Also here: the verdict after the final, the bars' one grow-in (not replayed by a refresh, off with reduced motion)
// and the plain sentence when the kit is not on the page. Football games, because those are the game pages the list
// has forecasts for (the NFL and ranked college games). The rule for the market's own chance is read from the numbers
// alone, so it is checked on the college game, whose strip is a note with a spoken label (the Lab has no props for it).
// Every number is made up for the test and only ever served to the test browser.
// Run: node tests/design/d21_game_pred.test.js [--shots before|after]
//   --shots before  on the code before a change: only the pictures are taken, the checks are for the code after it
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('../ui_dec8/harness');
const { BOARD } = require('../ui_stub');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '', PICS = SHOTS === 'before';
const shot = async (p, name, sel, o = {}) => { if (!SHOTS || (PICS && o.afterOnly)) return; const d = path.join(ROOT, 'docs', 'releases', 'next'); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, `${name}-${SHOTS}.png`);
  if (sel) await (await p.$(sel)).screenshot({ path: f }); else await p.screenshot({ path: f }) };

// two more stand-in games (the shared stand-ins have one upcoming and one live NFL game): an NFL final, Kansas City 27
// Buffalo 24, and an upcoming college game
const clone = (from, id) => { const e = JSON.parse(JSON.stringify(from)); e.id = e.competitions[0].id = id; return e };
const fin = clone(BOARD['football/nfl'][1], '402003'), fc = fin.competitions[0];
fin.date = fc.date = new Date(Date.now() - 5 * 36e5).toISOString();
fc.status.type = { state: 'post', completed: true, shortDetail: 'Final', detail: 'Final', description: 'Final' };
Object.assign(fc.competitors[0], { score: '27', winner: true }); Object.assign(fc.competitors[1], { score: '24', winner: false });
BOARD['football/nfl'].push(fin);
const cfb = clone(BOARD['football/nfl'][0], '402004'), team = (id, name, short, abbr, color) => ({ id, displayName: name, shortDisplayName: short, abbreviation: abbr, color, logo: '' });
cfb.name = 'Georgia Bulldogs at Alabama Crimson Tide';
cfb.competitions[0].competitors[0].team = team('333', 'Alabama Crimson Tide', 'Alabama', 'ALA', '9E1B32'); cfb.competitions[0].competitors[1].team = team('61', 'Georgia Bulldogs', 'Georgia', 'UGA', '1A1A1A');
BOARD['football/college-football'] = [cfb];

const NOW = Math.round(Date.now() / 1000);
const item = (lg, id, home, away, pick, probs, market, model, conf = 'Lean') => ({ key: `football:${id}`, sport: 'football', lg, id, src: 'espn', ko: NOW + 3 * 3600, home, away, pick, top: probs[pick], conf, stage: 'now', at: NOW - 7200,
  probs, market, model, score: null, xg: null, o25: null, btts: null, margin: null, total: null, ai: false });
const PHI = 'Philadelphia Eagles', LV = 'Las Vegas Raiders', KC = 'Kansas City Chiefs', BUF = 'Buffalo Bills', ALA = 'Alabama Crimson Tide', UGA = 'Georgia Bulldogs';
const BLEND = item('nfl', '402001', PHI, LV, 'home', { home: .64, away: .36 }, { home: .59, away: .41 }, { home: .67, away: .33 });
const NOPRICE = item('nfl', '402002', KC, BUF, 'away', { home: .46, away: .54 }, null, { home: .46, away: .54 }, 'Toss-up');
const LED = item('fbs', '402004', ALA, UGA, 'home', { home: .58, away: .42 }, { home: .58, away: .42 }, { home: .61, away: .39 });
const FINAL = item('nfl', '402003', KC, BUF, 'home', { home: .57, away: .43 }, { home: .55, away: .45 }, { home: .6, away: .4 });

async function game(B, w, m, o = {}) {
  const p = await B.page(w, '#/football', { sport: 'football', tz: 'America/New_York', before: async ctx => {
    if (SHOTS) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.continue());
    await ctx.route('**/api/forecast/list', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ matches: [m], now: NOW }) })) } });
  if (o.media) await p.emulateMedia(o.media);
  if (o.prep) await p.evaluate(o.prep);
  await p.waitForFunction(id => (window.flHub?.games?.() || []).some(g => String(g.id) === id), m.id, { timeout: 15000 });
  await p.evaluate(id => window.flMC.open({ sport: 'football', id }, document.querySelector('button')), m.id);
  await p.click('[data-gztab="info"]').catch(() => {});   // v4: the pick sits in the Match info tab (an upcoming game opens on it)
  await p.waitForSelector('#gxs-pred', { timeout: 15000 }); await p.waitForTimeout(o.wait ?? 900);   // a moment for the card to settle
  return p;
}
const read = p => p.evaluate(() => { const txt = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '', parts = e => e ? [...e.children].map(txt).filter(Boolean).join(' ') : '';
  const c = document.querySelector('#gxs-pred'), k = c.querySelector('.kit-mvm'), cs = getComputedStyle;
  const rows = [...c.querySelectorAll('.kit-mvm-r')].map(r => { const tr = r.querySelector('.kit-mvm-t').getBoundingClientRect(), f = r.querySelector('.kit-mvm-t i').getBoundingClientRect(), v = r.querySelector('.kit-mvm-v');
    return { ours: r.classList.contains('is-ours'), name: txt(r.querySelector('.kit-mvm-n')), v: txt(v), fill: Math.round(f.width / tr.width * 100), tabular: /tnum/.test(cs(v).fontFeatureSettings) || /tabular-nums/.test(cs(v).fontVariantNumeric) } });
  const strip = document.querySelector('#flMC .gz-hero .gc-pick');
  return { said: k?.getAttribute('aria-label') || '', role: k?.getAttribute('role') || '', rows, gap: parts(c.querySelector('.kit-mvm-gap')), none: txt(c.querySelector('.kit-mvm-none')), pick: txt(c.querySelector('.gx-pick')),
    built: txt(c.querySelector('.gx-built')), verdict: txt(c.querySelector('.gx-verdict')), note: txt(c.querySelector('.gx-pnote')), wide: document.documentElement.scrollWidth > innerWidth, cut: c.scrollWidth > c.clientWidth + 1,
    strip: strip ? { tag: strip.tagName, bars: [...strip.querySelectorAll('.gc-bar')].map(parts), said: strip.getAttribute('aria-label') || '' } : null } });
// for the pictures: the card on screen, and the page left at its top when the card already is (the strip under the scoreboard stays in the picture)
// the readability rules d12_readability.test.js audits pages with, kept to this card: no text under 12 px, notes
// (paragraphs) at 13 px or more, and 4.5:1 against what is actually behind the text (3:1 when large)
const READABLE = () => {
  const parse = c => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 1] };
  const lum = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const bgOf = el => { const stack = []; for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n);
      if (s.backgroundImage !== 'none' && !/gradient/.test(s.backgroundImage)) return null;
      const stops = /gradient/.test(s.backgroundImage) ? (s.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(parse).filter(x => (x[3] ?? 1) >= .99) : [];
      if (stops.length) { stack.push([0, 1, 2].map(i => stops.reduce((t, x) => t + x[i], 0) / stops.length).concat(1)); break }
      const c = parse(s.backgroundColor); if (c[3] === undefined) c[3] = 1; if (c[3] > 0) { stack.push(c); if (c[3] >= .99) break } }
    let base = [10, 11, 13]; for (const c of stack.reverse()) base = base.map((v, i) => v * (1 - c[3]) + c[i] * c[3]); return base };
  const bad = [];
  for (const el of document.querySelectorAll('#gxs-pred *')) {
    const txt = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(); if (!txt || !/[A-Za-z0-9]/.test(txt) || el.closest('.sr-only,[aria-hidden="true"]')) continue;
    const s = getComputedStyle(el), fs = parseFloat(s.fontSize), fg = parse(s.color), a = fg[3] ?? 1, bg = bgOf(el), where = `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${txt.slice(0, 24)}"`;
    if (fs < 11.95) bad.push(`${where}: ${fs}px`); else if (el.tagName === 'P' && fs < 12.95) bad.push(`${where}: a note at ${fs}px`);
    if (!bg) continue;
    const col = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a)), L1 = lum(col), L2 = lum(bg), cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    if (cr < (fs >= 24 || (fs >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5) - .05) bad.push(`${where}: contrast ${cr.toFixed(2)}`);
  }
  return bad;
};
const intoView = p => p.evaluate(() => { const c = document.querySelector('#gxs-pred'), b = c.getBoundingClientRect(); if (b.top < 0 || b.bottom > innerHeight) c.scrollIntoView({ block: 'center' }) }).then(() => p.waitForTimeout(250));

(async () => {
  const B = await boot();
  for (const w of [1440, 390]) await t(`blended forecast at ${w}: Floodlight against the market on one scale, the gap in points`, async () => {
    const p = await game(B, w, BLEND), r = await read(p);
    if (w === 1440 && SHOTS) { await p.setViewportSize({ width: 1440, height: 1000 }); await p.waitForTimeout(250) }
    await intoView(p); await shot(p, `game-pred-${w}`);
    if (!PICS) {
      assert.deepStrictEqual(p.errors, []); assert.strictEqual(r.role, 'img'); assert.strictEqual(r.said, 'Floodlight 64%, market 59%, gap +5.0 points');
      assert.deepStrictEqual(r.rows.map(x => [x.ours, x.name, x.v, x.fill]), [[true, 'Floodlight', '64%', 64], [false, 'Market', '59%', 59]]);
      assert.ok(r.rows.every(x => x.tabular), 'both figures are tabular'); assert.strictEqual(r.gap, 'Gap +5.0 pts'); assert.strictEqual(r.none, '');
      assert.strictEqual(r.pick, `Pick ${PHI}`, 'the chance is on the bars, not said twice'); assert.strictEqual(r.built, '');
      assert.match(r.note, /^From past games and posted prices\. A research estimate, not a guarantee\./);
      assert.deepStrictEqual(await p.evaluate(READABLE), [], 'readable: sizes and contrast'); assert.ok(!r.wide && !r.cut, 'nothing runs off the side');
      assert.deepStrictEqual(r.strip?.bars, ['Model 64%', 'Market 59%'], 'the strip under the scoreboard carries the same two numbers');
    }
    await p.context().close();
  });
  await t('no market price: one bar and a line that says so, no gap and no empty bar', async () => {
    const p = await game(B, 390, NOPRICE), r = await read(p);
    await intoView(p); await shot(p, 'game-pred-no-market-390', '#gxs-pred', { afterOnly: true });
    if (!PICS) {
      assert.deepStrictEqual(p.errors, []); assert.strictEqual(r.said, 'Floodlight 54%, no market price');
      assert.deepStrictEqual(r.rows.map(x => [x.name, x.v, x.fill]), [['Floodlight', '54%', 54]]); assert.strictEqual(r.none, 'No market price, so no gap'); assert.strictEqual(r.gap, '');
      assert.strictEqual(r.pick, `Pick ${BUF}`); assert.ok(!r.wide && !r.cut); assert.deepStrictEqual(await p.evaluate(READABLE), [], 'readable: sizes and contrast');
      assert.deepStrictEqual(r.strip?.bars, ['Model 54%'], 'and the strip draws no market bar either');
    }
    await p.context().close();
  });
  for (const w of [1440, 390]) await t(`the published chance is the market's own, at ${w}: the Floodlight model against the market, and the words say whose number it is`, async () => {
    const p = await game(B, w, LED), r = await read(p);
    await intoView(p); if (w === 390) await shot(p, 'game-pred-market-led-390', '#gxs-pred');
    if (!PICS) {
      assert.deepStrictEqual(p.errors, []); assert.strictEqual(r.said, 'Floodlight model 61%, market 58%, gap +3.0 points');
      assert.deepStrictEqual(r.rows.map(x => [x.ours, x.name, x.v, x.fill]), [[true, 'Floodlight model', '61%', 61], [false, 'Market', '58%', 58]]); assert.strictEqual(r.gap, 'Gap +3.0 pts');
      assert.strictEqual(r.built, 'For this pick Floodlight publishes the market’s own chance, 58%. The bars set the Floodlight model on its own against it.');
      assert.strictEqual(r.pick, `Pick ${ALA}`); assert.deepStrictEqual(await p.evaluate(READABLE), [], 'readable: sizes and contrast'); assert.ok(!r.wide && !r.cut);
      assert.deepStrictEqual(r.strip?.bars, ['Model 61%', 'Market 58%'], 'the strip shows the model on its own too, not the market twice');
      assert.strictEqual(r.strip.said, `Floodlight’s pick, made before the start: ${ALA}, lean, market 58 percent, the chance published for the pick, Floodlight model 61 percent`);
    }
    await p.context().close();
  });
  await t('after the final: the bars stay as made before the start, and the verdict follows them', async () => {
    const p = await game(B, 390, FINAL), r = await read(p);
    await intoView(p); await shot(p, 'game-pred-final-390', '#gxs-pred', { afterOnly: true });
    if (!PICS) {
      assert.deepStrictEqual(p.errors, []); assert.strictEqual(r.said, 'Floodlight 57%, market 55%, gap +2.0 points');
      assert.strictEqual(r.verdict, `Floodlight got this one right The pick was ${KC}; the result was a win for ${KC}.`);
      assert.match(r.note, /^Not changed after kick-off, so it can be checked against the result\./);
      const order = await p.evaluate(() => { const c = document.querySelector('#gxs-pred'), a = c.querySelector('.gx-mvm'), b = c.querySelector('.gx-verdict'); return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) });
      assert.ok(order, 'the verdict comes after the bars'); assert.ok(!r.wide && !r.cut); assert.deepStrictEqual(await p.evaluate(READABLE), [], 'readable: sizes and contrast');
    }
    await p.context().close();
  });
  if (!PICS) {
    await t('the bars are simply there (Erez, Dec 11: no chart entrance), and a redraw of the page keeps the same bars', async () => {
      const p = await game(B, 1440, BLEND, { wait: 0 });
      const a = await p.evaluate(() => { const i = [...document.querySelectorAll('#gxs-pred .kit-mvm-t i')]; i.forEach(e => { e.__first = true }); return i.map(e => getComputedStyle(e).animationName) });
      assert.deepStrictEqual(a, ['none', 'none']);
      await p.click('#flMC [data-gx="watch"]'); await p.waitForFunction(() => document.querySelector('#flMC [data-gx="watch"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5000 });
      const same = await p.evaluate(() => [...document.querySelectorAll('#gxs-pred .kit-mvm-t i')].map(e => e.__first === true));
      assert.deepStrictEqual(same, [true, true], 'the same two bars are still on the page after the redraw');
      await p.context().close();
    });
    await t('reduced motion, from the system or from Floodlight’s own setting: the bars are simply there', async () => {
      const p = await game(B, 1440, BLEND, { media: { reducedMotion: 'reduce' }, wait: 0 });
      assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll('#gxs-pred .kit-mvm-t i')].map(e => getComputedStyle(e).animationName)), ['none', 'none']);
      await p.context().close();
      const q = await game(B, 1440, BLEND, { prep: () => { document.documentElement.dataset.motion = 'reduce' }, wait: 0 });
      assert.deepStrictEqual(await q.evaluate(() => [...document.querySelectorAll('#gxs-pred .kit-mvm-t i')].map(e => getComputedStyle(e).animationName)), ['none', 'none']);
      assert.deepStrictEqual((await read(q)).rows.map(x => x.fill), [64, 59], 'and at their full length');
      await q.context().close();
    });
    await t('without the kit on the page the card still says the numbers in a sentence', async () => {
      const p = await game(B, 1440, BLEND, { prep: () => { window.flKit.mvm = undefined } }), r = await read(p);
      assert.deepStrictEqual(p.errors, []); assert.strictEqual(r.rows.length, 0); assert.strictEqual(r.pick, `Pick ${PHI} 64% · market 59%`);
      await p.context().close();
    });
  }
  await done(B);
})();
