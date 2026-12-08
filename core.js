/* Floodlight · the small helpers every page shares (window.flCore). Loaded first, before any other script, in the
   site (index.html) and the Lab (lab.html). One copy of each, so they can't drift:

     esc(s)                      HTML-escape any value (null and undefined give '')
     pct(x, o)                   a chance as a whole percent: pct(.634) -> 63. o.label: '63%' and '–' for null; o.dp: decimals
     clamp(v, lo, hi)            v kept between lo and hi
     erf(x), Phi(z)              the error function (Abramowitz and Stegun 7.1.26) and the standard normal CDF
     poisPmf(k, l), poisCdf(k, l), poisDist(l, n)   Poisson: P(X = k), P(X <= k) (capped at 1), and [P(0) .. P(n-1)]
     fetchJSON(url, o)           a JSON request; see below
     flLog(scope, err)           a caught error, kept instead of swallowed; see below

   The numbers here are the ones the pages computed before they shared them (tests/core.test.js pins them). */
(function (root) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function pct(x, o) {
    if (!o) return Math.round(x * 100);
    if (x == null) return o.dash ?? '–';
    const v = o.dp ? Math.round(x * 100 * 10 ** o.dp) / 10 ** o.dp : Math.round(x * 100);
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
  async function fetchJSON(url, o = {}) {
    const method = o.method || (o.body !== undefined ? 'POST' : 'GET'), tries = method === 'GET' ? 1 + (o.retries || 0) : 1;
    const init = { method, credentials: o.credentials || 'same-origin' };
    if (o.cache) init.cache = o.cache;
    if (o.headers) init.headers = { ...o.headers };
    if (o.body !== undefined) { init.headers = { 'Content-Type': 'application/json', ...(init.headers || {}) }; init.body = typeof o.body === 'string' ? o.body : JSON.stringify(o.body) }
    let last;
    for (let i = 0; i < tries; i++) {
      if (i) await new Promise(r => setTimeout(r, 600 * i));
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

  const api = { esc, pct, clamp, erf, Phi, poisPmf, poisCdf, poisDist, fetchJSON, flLog, logs: () => LOGS.slice() };
  root.flCore = api; root.flLog = flLog;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
