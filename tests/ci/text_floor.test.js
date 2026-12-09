// CI check (msg-19, item 3): no text on any page renders below 12 px. Every route at 1440 and 390 on the local server
// with stand-in feeds (tests/ui_stub.js); every visible element that holds its own text (and SVG text, at the size it is
// drawn) is measured from the browser's computed style, so a small size that a later rule lifts passes and a size that
// reaches the screen fails. Visually hidden text for screen readers (1 px clip) is not page text and is skipped.
// Run: node tests/ci/text_floor.test.js [--only home,lab] [--widths 1440,390]
const assert = require('assert');
const { boot, t, done } = require('../ui_dec8/harness');
const FLOOR = 12;
const arg = k => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1].split(',') : null;
const WIDTHS = (arg('--widths') || ['1440', '390']).map(Number);
const PLAYER = '#/go/' + new URLSearchParams({ k: 'player', sp: 'basketball', id: '1966', t: 'LeBron James', 'a.bbplayer': '1966', 'a.bbl': 'nba' });
const ROUTES = [
  ['home', ''], ['lab', '#/lab'], ['lab-explorer', '#/lab/explorer'], ['lab-compare', '#/lab/compare'], ['lab-trends', '#/lab/trends'],
  ['lab-matchups', '#/lab/matchups'], ['predictions', '#/predictions'], ['track-record', '#/track-record'],
  ['soccer', '#/soccer'], ['football', '#/football'], ['basketball', '#/basketball'], ['hockey', '#/hockey'], ['tennis', '#/tennis'], ['ufc', '#/ufc'],
  ['player', PLAYER],
  ['match', '#/basketball', async p => { await p.evaluate(() => window.flMC?.open({ sport: 'basketball', id: '401001' }, document.querySelector('button'))); await p.waitForSelector('#gxTitle', { timeout: 10000 }) }],
  ['landing', '', null, { signedOut: true }],
];
const ONLY = arg('--only'), routes = ONLY ? ROUTES.filter(r => ONLY.includes(r[0])) : ROUTES;

// in the page: every element with its own visible text, and its drawn size in CSS px
function small(floor) {
  const out = [], seen = new Set();
  const hidden = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || x.hidden) return true } return false };
  const srOnly = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const b = x.getBoundingClientRect(), s = getComputedStyle(x); if ((b.width <= 1 || b.height <= 1) && (s.overflow === 'hidden' || s.clip !== 'auto' || s.clipPath !== 'none')) return true } return false };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase()) + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : (e.className?.baseVal ? '.' + e.className.baseVal.trim().split(/\s+/)[0] : ''));
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    if (!n.nodeValue.trim()) continue;
    const e = n.parentElement; if (!e || seen.has(e) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TITLE)$/.test(e.tagName)) continue; seen.add(e);
    if (hidden(e) || srOnly(e)) continue;
    if (e.matches('.fl-mono, .gb-mono, .crest-ini') && e.closest('[aria-hidden="true"]')) continue;   // a club's initials standing in for its crest: a picture, hidden from readers
    const r = e.getClientRects(); if (!r.length) continue;
    let px = parseFloat(getComputedStyle(e).fontSize);
    if (e instanceof SVGElement) { const m = e.getScreenCTM?.(); if (m) px *= Math.hypot(m.a, m.b) }   // SVG text at the size it is drawn
    if (px < floor - 0.01) out.push({ el: name(e), parent: e.parentElement ? name(e.parentElement) : '', px: Math.round(px * 10) / 10, text: n.nodeValue.trim().slice(0, 40) });
  }
  return out;
}

(async () => {
  const B = await boot();
  for (const [key, hash, step, o = {}] of routes) for (const w of WIDTHS) await t(`${key} at ${w}: no text under ${FLOOR} px`, async () => {
    const p = await B.page(w, hash, o.signedOut ? { before: ctx => ctx.route(/\/api\/me$/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ user: null, gated: true, terms: '' }) })) } : {});
    if (step) await step(p);
    await p.waitForTimeout(2500);
    const bad = await p.evaluate(small, FLOOR);
    await p.context().close();
    const uniq = [...new Map(bad.map(b => [b.el + '|' + b.px, b])).values()];
    assert.deepStrictEqual(uniq, [], `${uniq.length} kinds of text under ${FLOOR} px:\n` + uniq.slice(0, 25).map(b => `   ${b.px}px ${b.el} (in ${b.parent}) "${b.text}"`).join('\n'));
  });
  await done(B);
})();
