/* Floodlight · the small helpers every page shares (window.flCore). Loaded first, before any other script, in the
   site (index.html) and the Lab (lab.html). One copy of each, so they can't drift:

     esc(s)                      HTML-escape any value (null and undefined give '')
     pct(x, o)                   a chance as a whole percent: pct(.634) -> 63. o.label: '63%' and '–' for null; o.dp: decimals
     clamp(v, lo, hi)            v kept between lo and hi
     erf(x), Phi(z)              the error function (Abramowitz and Stegun 7.1.26) and the standard normal CDF
     poisPmf(k, l), poisCdf(k, l), poisDist(l, n)   Poisson: P(X = k), P(X <= k) (capped at 1), and [P(0) .. P(n-1)]
     fetchJSON(url, o)           a JSON request; see below
     flLog(scope, err)           a caught error, kept instead of swallowed; see below
     flData.get(url, o)          one cache for JSON answers: an expiry per URL, the last answer while a new one loads,
                                 one request for many callers, and route-bound requests cancelled on a page change
     flSchedule.every(name, ms, fn, o)   the one timer: pauses in a hidden tab, backs off after failures, catches up
                                 once when the tab is seen again
     asOf(t, label)              "as of 7:41 PM" with a <time> element, for a list or board that has no time yet ('' for no t)
     notReady(reason), notReadyNote(P)   a predictor with missing inputs answers {ready: false, reason} and the
                                 page shows one plain line instead of a probability

   The numbers here are the ones the pages computed before they shared them (tests/core.test.js pins them). */
(function (root) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function pct(x, o) {
    if (!o) return Math.round(x * 100);
    if (x == null) return o.dash ?? '–';
    const f = 10 ** (o.dp || 0), v = Math.round(x * (100 * f)) / f;
    return o.label ? v + '%' : v;
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const erf = x => { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + .3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x)) };
  const Phi = z => .5 * (1 + erf(z / Math.SQRT2));
  const poisPmf = (k, l) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p };
  const poisCdf = (k, lam) => { if (k < 0) return 0; let s = 0, t = Math.exp(-lam); for (let i = 0; i <= k; i++) { s += t; t *= lam / (i + 1) } return Math.min(1, s) };
  const poisDist = (lam, n = 16) => { const out = []; let t = Math.exp(-lam); for (let i = 0; i < n; i++) { out.push(t); t *= lam / (i + 1) } return out };

  /* fetchJSON(url, o) -> the parsed body. An error carries .status (the HTTP status; 0 when there was no answer).
     o.method, o.body (an object is sent as JSON), o.headers, o.credentials, o.cache, o.signal
     o.timeout   ms before giving up, with o.timeoutMessage (default 'timeout')
     o.retries   extra tries for a GET that got no answer or a 5xx (never for a POST); a short wait between
     o.lenient   a body that isn't JSON reads as {} (the error then says o.fallback(status) or the status)
     o.message   (status, data) -> the error's text; default: data.error, else the status */
  // the wait before try n+1: grows 1x, 2x, 4x the base with "full jitter" (a random share of it), so many tabs that
  // failed together don't all ask again at the same moment
  const backoff = (n, base, cap = 30000) => Math.round(Math.min(cap, base * 2 ** (n - 1)) * (0.5 + Math.random() / 2));
  async function fetchJSON(url, o = {}) {
    const method = o.method || (o.body !== undefined ? 'POST' : 'GET'), tries = method === 'GET' ? 1 + (o.retries || 0) : 1;
    const init = { method, credentials: o.credentials || 'same-origin' };
    if (o.cache) init.cache = o.cache;
    if (o.headers) init.headers = { ...o.headers };
    if (o.body !== undefined) { init.headers = { 'Content-Type': 'application/json', ...(init.headers || {}) }; init.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body) }
    let last;
    for (let i = 0; i < tries; i++) {
      if (i) await new Promise(r => setTimeout(r, backoff(i, 600)));
      const ac = o.timeout || o.signal ? new AbortController() : null, timer = o.timeout ? setTimeout(() => ac.abort('timeout'), o.timeout) : 0;
      if (o.signal) { if (o.signal.aborted) ac.abort(o.signal.reason); else o.signal.addEventListener('abort', () => ac.abort(o.signal.reason), { once: true }) }
      try {
        const r = await fetch(url, ac ? { ...init, signal: ac.signal } : init);
        const data = o.lenient ? await r.json().catch(() => ({})) : r.ok ? await r.json() : await r.json().catch(() => ({}));
        if (!r.ok) {
          const e = new Error(o.message ? o.message(r.status, data) : (data && data.error) || String(r.status)); e.status = r.status; e.data = data;
          if (r.status >= 500 && i < tries - 1) { last = e; continue }
          throw e;
        }
        return data;
      } catch (e) {
        if (ac && ac.signal.aborted && ac.signal.reason === 'timeout') { const t = new Error(o.timeoutMessage || 'timeout'); t.status = 0; t.timeout = true; last = t }
        else if (e.status != null) throw e;
        else { if (e.status == null) e.status = 0; last = e }
        if (o.signal?.aborted || i === tries - 1) throw last;
      } finally { clearTimeout(timer) }
    }
    throw last;
  }

  /* flLog(scope, err): a caught error that used to vanish in an empty catch. In development (localhost) it goes to the
     console. Everywhere it is kept in a ring of the last 50 (flCore.logs()). A count per scope (never the message) goes
     with the usage statistics (analytics.js flTrack, so it is never sent when they are switched off or the browser asks
     not to be tracked), at most once a minute. */
  const LOGS = [], COUNTS = new Map();
  let sendAt = 0, timer = 0;
  const dev = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(root.location?.hostname || '');
  function send() {
    timer = 0; sendAt = Date.now();
    for (const [scope, n] of COUNTS) try { root.flTrack?.('client_error', { scope, n }) } catch (e) { /* a count must never throw */ }
    COUNTS.clear();
  }
  function flLog(scope, err) {
    const msg = err == null ? '' : String(err.message || err).slice(0, 200);
    LOGS.push({ at: Date.now(), scope: String(scope), msg }); if (LOGS.length > 50) LOGS.shift();
    if (dev()) try { console.warn('[fl]', scope, err) } catch (e) { /* no console */ }
    COUNTS.set(scope, (COUNTS.get(scope) || 0) + 1);
    if (!timer && typeof setTimeout === 'function') timer = setTimeout(send, Math.max(0, 60000 - (Date.now() - sendAt)));
  }


  /* ---------- flData: one cache for JSON answers ----------
     flData.get(url, o) -> a promise of the answer.
       o.ttl      ms an answer stays fresh (default 60 s). Within it, no request is made.
       o.stale    ms past the expiry when the last answer is still returned at once while a new one loads in the
                  background (stale-while-revalidate; default 10 × ttl; 0 = always wait for the new answer)
       o.fetcher  (url, { signal }) -> promise; default fetchJSON(url, o.fetch)
       o.key      the cache key when it isn't the URL
       o.route    true: cancelled when the page (the address after #) changes, as nobody is waiting for it any more
     Many callers asking for the same key share one request. A failed request is not kept. At most 400 answers are
     kept; the oldest go first. flData.age(key) is how old the kept answer is (ms, or null), flData.drop(prefix). */
  const DATA = new Map(), MAX_DATA = 400;
  let routeCtl = typeof AbortController === 'function' ? new AbortController() : null;
  function onRoute() { if (!routeCtl) return; routeCtl.abort('route'); routeCtl = new AbortController() }
  if (root.addEventListener) { root.addEventListener('hashchange', onRoute); root.addEventListener('popstate', onRoute) }
  function trim() { while (DATA.size > MAX_DATA) { const k = DATA.keys().next().value; DATA.delete(k) } }
  function dataGet(url, o = {}) {
    const key = o.key || url, ttl = o.ttl ?? 60000, stale = o.stale ?? ttl * 10, hit = DATA.get(key);
    const load = () => {
      const e = DATA.get(key) || {};
      if (e.p) return e.p;
      const signal = o.route && routeCtl ? routeCtl.signal : undefined;
      const p = (o.fetcher ? o.fetcher(url, { signal }) : fetchJSON(url, { ...(o.fetch || {}), signal }))
        .then(d => { e.p = null; e.data = d; e.at = Date.now(); e.has = true; DATA.delete(key); DATA.set(key, e); trim(); return d },
              err => { e.p = null; if (!e.has) DATA.delete(key); throw err });
      e.p = p; if (!DATA.has(key)) DATA.set(key, e); trim();
      return p;
    };
    if (hit && hit.has) {
      const age = Date.now() - hit.at;
      if (age < ttl) return Promise.resolve(hit.data);
      if (age < ttl + stale) { load().catch(e => flLog('flData', e)); return Promise.resolve(hit.data) }
    }
    return load();
  }
  const flData = {
    get: dataGet,
    age: key => { const e = DATA.get(key); return e && e.has ? Date.now() - e.at : null },
    drop: prefix => { for (const k of [...DATA.keys()]) if (!prefix || k.startsWith(prefix)) DATA.delete(k) },
    size: () => DATA.size,
  };

  /* ---------- flSchedule: the one timer ----------
     flSchedule.every(name, ms, fn, o) -> { stop(), run() }. fn runs every ms (a number, or a function giving one).
       o.when      () -> bool: skip this turn unless it is true (a page that isn't open, nothing live)
       o.hidden    'pause' (default): nothing runs while the tab is hidden; the turn that fell due runs once as soon
                   as the tab is seen again. 'run': keeps going (only for work that makes no request)
       o.backoff   after fn throws, rejects or returns false, the next turn waits 2x, 4x... (at most 8x, and 30 min)
       o.focus     also run when the window gets focus, at most once in o.focusGap ms (default 30 s)
     flSchedule.list() says what is registered: name, period, failures, runs. */
  const TASKS = new Map();
  const doc = () => root.document;
  const hidden = () => !!doc()?.hidden;
  function every(name, ms, fn, o = {}) {
    if (TASKS.has(name)) TASKS.get(name).stop();
    const t = { name, fails: 0, runs: 0, due: false, last: 0, timer: 0, stopped: false, busy: false };
    const period = () => (typeof ms === 'function' ? ms() : ms);
    const wait = () => { const p = period(); return t.fails && o.backoff !== false ? Math.min(p * 2 ** Math.min(t.fails, 3), 30 * 60000) : p };
    const arm = d => { clearTimeout(t.timer); if (!t.stopped) t.timer = setTimeout(tick, d ?? wait()) };
    async function run() {
      if (t.busy || t.stopped || (o.when && !o.when())) return;
      t.busy = true; t.last = Date.now(); t.runs++;
      try { const r = await fn(); t.fails = r === false ? t.fails + 1 : 0 } catch (e) { t.fails++; flLog('schedule:' + name, e) } finally { t.busy = false }
    }
    async function tick() {
      if (hidden() && o.hidden !== 'run') { t.due = true; return }   // asleep until the tab is seen again
      await run(); arm();
    }
    t.wake = () => { if (t.due && !t.stopped) { t.due = false; run().then(() => arm()) } };
    t.focus = () => { if (o.focus && !hidden() && Date.now() - t.last > (o.focusGap ?? 30000)) run() };
    t.stop = () => { t.stopped = true; clearTimeout(t.timer); if (TASKS.get(name) === t) TASKS.delete(name) };
    t.info = () => ({ name, ms: period(), fails: t.fails, runs: t.runs, due: t.due });
    t.kick = () => { if (!t.stopped && !hidden()) { t.fails = 0; t.due = false; run().then(() => arm()) } };
    TASKS.set(name, t); arm();
    return { stop: t.stop, run: () => run(), name };
  }
  if (root.document?.addEventListener) root.document.addEventListener('visibilitychange', () => { if (!hidden()) for (const t of [...TASKS.values()]) t.wake() });
  if (root.addEventListener) root.addEventListener('focus', () => { for (const t of [...TASKS.values()]) t.focus() });
  // kick(): every task runs once now (the server just woke up: sw.js 'fl-awake'), then keeps its own rhythm
  const flSchedule = { every, list: () => [...TASKS.values()].map(t => t.info()), stop: name => TASKS.get(name)?.stop(), kick: () => { for (const t of [...TASKS.values()]) t.kick() } };

  /* ---------- honest "not ready" ----------
     The five game predictors never guess from league averages when their inputs didn't load. They answer
     { ready: false, reason } and the page says so in one line. */
  const WHY = {
    loading: 'The numbers it needs are still loading.',
    'standings-failed': 'The league table didn’t load.',
    'team-missing': 'One of these teams isn’t in the league table yet.',
    'no-inputs': 'There’s no table, record or market price for this game yet.'
  };
  const notReady = reason => ({ ready: false, reason });
  const notReadyNote = P => `<div class="note" role="status"><b>Not enough data to predict yet.</b> ${esc(WHY[P?.reason] || WHY['no-inputs'])}</div>`;

  const asOf = (t, label = 'as of') => { if (!t) return ''; const d = new Date(t); if (isNaN(d)) return '';
    return `<span class="as-of">${esc(label)} <time datetime="${d.toISOString()}">${esc(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</time></span>` };

  const api = { esc, pct, clamp, erf, Phi, poisPmf, poisCdf, poisDist, fetchJSON, backoff, flLog, logs: () => LOGS.slice(), flData, flSchedule, asOf, notReady, notReadyNote };
  root.flCore = api; root.flLog = flLog; root.flData = flData; root.flSchedule = flSchedule;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
