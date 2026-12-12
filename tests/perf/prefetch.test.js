// flPrefetch (states.js): one request per player however many callers ask, answers kept, a caller's abort stops only
// that caller, warm-ups are rate-limited and never spend a Free account's Lab search. No browser: the few globals
// states.js touches are stubbed. Run: node tests/perf/prefetch.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'states.js'), 'utf8');

function boot({ plan = null, conn = null } = {}) {
  const calls = [], pending = [];
  const store = new Map();
  const doc = { readyState: 'complete', addEventListener() {}, getElementById: () => null, querySelectorAll: () => [], querySelector: () => null,
    documentElement: { classList: { contains: () => false } }, createElement: () => ({}) };
  const win = {
    fetch(url, init) {
      calls.push({ url, init });
      return new Promise((res, rej) => {
        const p = { url, res, rej, init };
        pending.push(p);
        init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
      });
    },
  };
  const ctx = {
    window: win, document: doc, navigator: { connection: conn }, location: { href: 'http://x/', origin: 'http://x' }, console,
    MutationObserver: class { observe() {} }, requestAnimationFrame: f => 0, cancelAnimationFrame() {}, CustomEvent: class {},
    sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, flCore: { esc: s => s }, flLog() {},
    setTimeout, clearTimeout, AbortController, DOMException, URL, Response: class {}, Promise, JSON, Date, Map, Set, Math, String, Object, Array, Error, TypeError,
    addEventListener() {}, innerWidth: 1000,
  };
  if (plan) { win.flPlan = plan.plan; win.flEntitlements = plan.ent }
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const P = win.flPrefetch;
  if (plan) { win.flPlan = plan.plan; win.flEntitlements = plan.ent }
  return { P, calls, pending, win, ctx };
}
const answer = (p, d, status = 200) => p.res({ ok: status < 400, status, json: async () => d });
const tick = () => new Promise(r => setTimeout(r, 0));

(async () => {
  // shared: three callers, one request, then kept
  {
    const { P, calls, pending } = boot();
    const a = P.load('nba', 'Desmond Bane', { fast: true }), b = P.load('nba', 'desmond  bane', { fast: true }), c = P.load('nba', 'Désmond Bane', { fast: true });
    assert.strictEqual(calls.length, 1);
    assert.match(calls[0].url, /\/api\/lab\/player\?sport=nba&name=Desmond%20Bane&fast=1$/);
    answer(pending[0], { name: 'Desmond Bane', games: [1, 2], partial: ['deep'] });
    const [da, db, dc] = await Promise.all([a, b, c]);
    assert.ok(da === db && db === dc && da.games.length === 2);
    assert.strictEqual(P.peek('nba', 'Desmond Bane').name, 'Desmond Bane');
    await P.load('nba', 'Desmond Bane', { fast: true });
    assert.strictEqual(calls.length, 1, 'kept: no second request');
    // the full answer is its own request; once it has everything, a fast ask is answered from it
    const full = P.load('nba', 'Desmond Bane');
    assert.strictEqual(calls.length, 2);
    answer(pending[1], { name: 'Desmond Bane', games: [1, 2, 3, 4], partial: [] });
    assert.strictEqual((await full).games.length, 4);
  }
  // one caller's abort leaves the other waiting; when the last one leaves, the request stops
  {
    const { P, calls, pending } = boot();
    const ac1 = new AbortController(), ac2 = new AbortController();
    const a = P.load('nba', 'Ja Morant', { signal: ac1.signal }), b = P.load('nba', 'Ja Morant', { signal: ac2.signal });
    ac1.abort();
    await assert.rejects(a, e => e.name === 'AbortError');
    assert.ok(!calls[0].init.signal.aborted, 'still wanted by the second caller');
    ac2.abort();
    await assert.rejects(b, e => e.name === 'AbortError');
    assert.ok(calls[0].init.signal.aborted, 'nobody waits: the request stops');
    // switching players quickly: cancel everything but the new one
    P.load('nba', 'Player One').catch(() => {}); P.load('nba', 'Player Two').catch(() => {});
    P.cancel({ sport: 'nba', name: 'Player Two' });
    assert.ok(calls[1].init.signal.aborted && !calls[2].init.signal.aborted);
    // a failure reaches the caller with the server's words and is not kept
    const f = P.load('soccer', 'Bukayo Saka');
    answer(pending[pending.length - 1], { error: 'Soccer player stats come from FotMob, and FotMob is turning our requests away right now.', source: 'FotMob', retryAfter: 1800 }, 503);
    await assert.rejects(f, e => e.status === 503 && e.source === 'FotMob' && /FotMob/.test(e.message));
    assert.strictEqual(P.peek('soccer', 'Bukayo Saka'), null);
  }
  // warm-ups: once a minute per player, capped, low priority, skipped on Save-Data and for Free accounts
  {
    const { P, calls } = boot();
    assert.strictEqual(P.player('nba', 'Jalen Brunson'), true);
    assert.strictEqual(P.player('nba', 'Jalen Brunson'), false);
    assert.match(calls[0].url, /&warm=1$/);
    assert.strictEqual(calls[0].init.priority, 'low');
    for (let i = 0; i < 12; i++) P.player('nba', 'Player ' + i);
    assert.strictEqual(calls.length, 8, 'at most 8 warm-ups a minute');
  }
  {
    const { P, calls } = boot({ conn: { saveData: true } });
    assert.strictEqual(P.player('nba', 'Jalen Brunson'), false);
    assert.strictEqual(calls.length, 0);
  }
  {
    const free = { plan: { enforced: () => true }, ent: { canUseUnlimitedLab: () => false } };
    const { P, calls } = boot({ plan: free });
    // the server no longer counts a warm-up (&warm=1) as a Lab search (server.py, batch 1 integration), so warm-ups are
    // free by default; with the switch off, a Free account is never warmed (each would spend a search)
    assert.strictEqual(P.warmIsFree, true, 'warm-ups are free now that the server does not count them');
    P.warmIsFree = false;
    assert.strictEqual(P.player('nba', 'Jalen Brunson'), false, 'a Free account would spend a Lab search');
    assert.strictEqual(calls.length, 0);
    P.warmIsFree = true;
    assert.strictEqual(P.player('nba', 'Jalen Brunson'), true);
    assert.strictEqual(calls.length, 1);
    assert.match(calls[0].url, /&warm=1$/, 'a warm-up is marked, so the server can leave it uncounted');
  }
  console.log('prefetch: all passed');
})().catch(e => { console.error(e); process.exit(1) });
