// flData (one cache for JSON answers) and flSchedule (the one timer) in core.js, on a fake clock.
// Run: node tests/data_client.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok', name) };

function world() {
  let now = 1_000_000, seq = 0; const timers = new Map(), listeners = {}, docListeners = {};
  const clock = {
    now: () => now,
    setTimeout: (f, ms = 0) => { const id = ++seq; timers.set(id, { at: now + ms, f }); return id },
    clearTimeout: id => timers.delete(id),
    async advance(ms) {   // run every timer that falls due, in order, letting promises settle in between
      const end = now + ms;
      for (;;) {
        await new Promise(r => setImmediate(r));
        const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]); now = next[1].at; next[1].f();
      }
      now = end; await new Promise(r => setImmediate(r));
    },
  };
  const document = { hidden: false, addEventListener: (k, f) => (docListeners[k] ||= []).push(f) };
  const win = { addEventListener: (k, f) => (listeners[k] ||= []).push(f), location: { hostname: 'example.com' }, document };
  class FakeDate extends Date { static now() { return now } }
  const ctx = vm.createContext({ ...win, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, Date: FakeDate, Math, Promise, AbortController, console, JSON, String, Error, Map, Set, Object, Array, Number });
  ctx.globalThis = ctx; ctx.window = ctx;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'core.js'), 'utf8'), ctx);
  const fire = (k, onDoc) => (onDoc ? docListeners : listeners)[k]?.forEach(f => f());
  return { clock, ctx, document, fire };
}
const deferred = () => { let ok, no; const p = new Promise((a, b) => { ok = a; no = b }); return { p, ok, no } };

(async () => {
  /* ---------- flData ---------- */
  await t('a fresh answer is reused without a request; many callers share one request', async () => {
    const { ctx, clock } = world(); let calls = 0; const d = deferred();
    const fetcher = () => { calls++; return d.p };
    const a = ctx.flData.get('/x', { ttl: 60000, fetcher }), b = ctx.flData.get('/x', { ttl: 60000, fetcher });
    d.ok({ v: 1 }); assert.deepStrictEqual([await a, await b].map(x => x.v), [1, 1]); assert.strictEqual(calls, 1);
    await clock.advance(30000); assert.strictEqual((await ctx.flData.get('/x', { ttl: 60000, fetcher })).v, 1); assert.strictEqual(calls, 1);
  });
  await t('stale while revalidate: the old answer at once, a new one in the background, then the new one', async () => {
    const { ctx, clock } = world(); let v = 0;
    const fetcher = () => Promise.resolve({ v: ++v });
    assert.strictEqual((await ctx.flData.get('/s', { ttl: 1000, fetcher })).v, 1);
    await clock.advance(1500);
    assert.strictEqual((await ctx.flData.get('/s', { ttl: 1000, fetcher })).v, 1, 'stale answer first');
    await clock.advance(0);
    assert.strictEqual((await ctx.flData.get('/s', { ttl: 1000, fetcher })).v, 2, 'then the revalidated one');
    await clock.advance(1000 + 10000 + 1);   // past ttl + stale: waits for the new answer
    assert.strictEqual((await ctx.flData.get('/s', { ttl: 1000, fetcher })).v, 3);
  });
  await t('a failed request is not kept; the last good answer stays', async () => {
    const { ctx, clock } = world(); let fail = true;
    const fetcher = () => fail ? Promise.reject(new Error('502')) : Promise.resolve({ ok: 1 });
    await assert.rejects(ctx.flData.get('/f', { fetcher }));
    assert.strictEqual(ctx.flData.age('/f'), null);
    fail = false; assert.strictEqual((await ctx.flData.get('/f', { fetcher })).ok, 1);
    fail = true; await clock.advance(61000);
    assert.strictEqual((await ctx.flData.get('/f', { fetcher })).ok, 1, 'stale answer while the refresh fails');
    await clock.advance(0); assert.ok(ctx.flData.age('/f') >= 61000, 'the failure did not replace it');
  });
  await t('route-bound requests are cancelled when the address changes', async () => {
    const { ctx, fire } = world(); let seen;
    const fetcher = (u, { signal }) => new Promise((ok, no) => { seen = signal; signal.addEventListener('abort', () => no(new Error('aborted'))) });
    const p = ctx.flData.get('/r', { route: true, fetcher });
    fire('hashchange'); await assert.rejects(p, /aborted/); assert.ok(seen.aborted);
    let s2; ctx.flData.get('/r2', { route: true, fetcher: (u, { signal }) => { s2 = signal; return new Promise(() => {}) } });
    assert.ok(!s2.aborted, 'a new page gets a new signal');
  });
  await t('at most 400 answers are kept', async () => {
    const { ctx } = world();
    for (let i = 0; i < 450; i++) await ctx.flData.get('/k' + i, { fetcher: () => Promise.resolve(i) });
    assert.strictEqual(ctx.flData.size(), 400); assert.strictEqual(ctx.flData.age('/k0'), null);
  });
  await t('backoff: 1x, 2x, 4x the base with jitter, capped', async () => {
    const { ctx } = world(); const b = ctx.flCore.backoff;
    for (let i = 0; i < 50; i++) { const w1 = b(1, 600), w3 = b(3, 600), wc = b(20, 600); assert.ok(w1 >= 300 && w1 <= 600); assert.ok(w3 >= 1200 && w3 <= 2400); assert.ok(wc <= 30000) }
  });

  /* ---------- flSchedule ---------- */
  await t('runs every period while the tab is seen', async () => {
    const { ctx, clock } = world(); let runs = 0;
    ctx.flSchedule.every('a', 60000, () => { runs++ });
    await clock.advance(5 * 60000); assert.strictEqual(runs, 5);
  });
  await t('nothing runs while hidden; one catch-up run when seen again', async () => {
    const { ctx, clock, document, fire } = world(); let runs = 0;
    ctx.flSchedule.every('h', 60000, () => { runs++ });
    document.hidden = true; await clock.advance(30 * 60000); assert.strictEqual(runs, 0);
    document.hidden = false; fire('visibilitychange', true); await clock.advance(0); assert.strictEqual(runs, 1);
    await clock.advance(60000); assert.strictEqual(runs, 2, 'and the normal rhythm again');
  });
  await t('backs off after failures (2x, 4x, 8x) and returns to normal after a success', async () => {
    const { ctx, clock } = world(); const at = []; let fail = true;
    ctx.flSchedule.every('b', 10000, () => { at.push(ctx.Date.now()); if (fail) throw new Error('down') });
    await clock.advance(10000 + 20000 + 40000 + 80000 + 80000);
    const gaps = at.slice(1).map((x, i) => x - at[i]); assert.deepStrictEqual(gaps, [20000, 40000, 80000, 80000]);
    fail = false; await clock.advance(80000); const k = at.length; await clock.advance(10000); assert.strictEqual(at.length, k + 1);
  });
  await t('when() skips a turn; focus runs at once, at most every 30 s', async () => {
    const { ctx, clock, fire } = world(); let runs = 0, on = false;
    ctx.flSchedule.every('w', 60000, () => { runs++ }, { when: () => on, focus: true });
    await clock.advance(120000); assert.strictEqual(runs, 0);
    on = true; fire('focus'); await clock.advance(0); assert.strictEqual(runs, 1);
    fire('focus'); await clock.advance(0); assert.strictEqual(runs, 1, 'not twice within 30 s');
    const h = ctx.flSchedule.list().find(x => x.name === 'w'); assert.strictEqual(h.ms, 60000);
  });
  await t('stop() ends a task; a second every() with the same name replaces the first', async () => {
    const { ctx, clock } = world(); let a = 0, b = 0;
    const h = ctx.flSchedule.every('x', 1000, () => { a++ }); ctx.flSchedule.every('x', 1000, () => { b++ });
    await clock.advance(3000); assert.deepStrictEqual([a, b], [0, 3]);
    ctx.flSchedule.stop('x'); h.stop(); await clock.advance(3000); assert.strictEqual(b, 3); assert.strictEqual(ctx.flSchedule.list().length, 0);
  });
  console.log(`\n${n} tests passed`);
})().catch(e => { console.error('FAIL', e); process.exit(1) });
