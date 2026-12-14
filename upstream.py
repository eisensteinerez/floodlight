"""Every server-side read from an outside data provider, watched and made sturdier in one place.

install() wraps urllib.request.urlopen once at server start. Calls to a known data provider (ESPN, Sleeper, PrizePicks,
FotMob, Flashscore, Kalshi, MLB, NHL, TheSportsDB, Transfermarkt and the rest of PROVIDERS) then get:

  - one log line each, prefixed "upstream:": provider, endpoint family, status, latency, size and a failure class.
    The query string is never logged (it can carry ids or keys), only the host and a path family.
  - a failure class: timeout, http_403, http_429, http_5xx, http_4xx, html_block (a 200 that is a block page),
    empty (a 200 with no body), json_error (a small JSON answer that is only an error), network (DNS, refused, reset).
  - consistent headers: a full browser User-Agent, Accept and Accept-Language when the caller left them out or sent
    a bare "Mozilla/5.0".
  - retries for reads (GET only) on 429, 5xx and timeouts: two more tries, exponential backoff with full jitter,
    honouring a short Retry-After. Transfermarkt keeps its own cool-down (server.fetch) and is never retried here.
  - a per-provider cap on calls in flight, so one busy feed can't take every slot of the 6-request server.
  - ESPN host fallback: a read from site.api.espn.com that fails is tried once on site.web.api.espn.com, and the
    other way round (both hosts serve /apis/site/v2 and /apis/common/v3).

Everything else (Discord, Stripe, email, GitHub, the site itself) passes straight through, untouched and unlogged.

What is kept, in memory only and bounded: per provider, 24 hourly buckets of good and failed calls by class, the last
good time, the last failure, and the last 60 calls. report() gives the 24-hour success rate for the Admin Trust and
data table; probe() runs one cheap read per provider for the owner (GET /api/admin/probe).

Callers that must not mistake an outage for an answer use mark() and failed_since(): grading keeps a pick pending,
and /research says which provider failed and when it last answered, instead of "couldn't find that player".

Work split across threads keeps that promise: carry(fn) runs fn in a helper thread with its reads counted as the
caller's (failed_since(this_thread=True) still sees them), and adopt() hands a caller the failures of a read it shared
with another thread (discord_bot.memo). with background(): marks reads nobody is waiting for (the boards kept warm,
a cached answer refreshed behind the page); they use at most BG_CAP of a provider's slots, so a person's lookup never
queues behind a warm-up (Lab speed review, Dec 12).
"""
import collections
import gzip
import io
import json
import os
import random
import re
import socket
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.response
import zlib

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"

# host suffix -> provider. The first match wins, so the more specific suffix comes first.
PROVIDERS = [
    ("sports.core.api.espn.com", "ESPN"), ("espn.com", "ESPN"),
    ("sleeper.app", "Sleeper"), ("sleeper.com", "Sleeper"),
    ("prizepicks.com", "PrizePicks"),
    ("fotmob.com", "FotMob"),
    ("flashscore.ninja", "Flashscore"), ("flashscore.com", "Flashscore"), ("lsapp.eu", "Flashscore"), ("livesport.services", "Flashscore"),
    ("kalshi.com", "Kalshi"),
    ("polymarket.com", "Polymarket"),
    ("statsapi.mlb.com", "MLB"),
    ("nhle.com", "NHL"),
    ("thesportsdb.com", "TheSportsDB"),
    ("transfermarkt.technology", "Transfermarkt"), ("transfermarkt.com", "Transfermarkt"),
    ("ufc.com", "UFC"),
    ("koreabaseball.com", "KBO"), ("rebas.tw", "CPBL"), ("baseball.yahoo.co.jp", "NPB"), ("bananaball.com", "Banana Ball"),
    ("fanduel.com", "FanDuel"), ("draftkings.com", "DraftKings"),
]
NO_RETRY = {"Transfermarkt"}            # has its own cool-down in server.fetch
CAP = {"ESPN": 4, "Transfermarkt": 2}   # calls in flight at once; other providers 3
CAP_DEFAULT = 3
BG_CAP = {"ESPN": 2}                    # slots background reads may hold at once; other providers CAP_DEFAULT - 1
CAP_WAIT = 20                           # seconds to wait for a slot before going ahead anyway (never fail on the cap)
TRIES = 3                               # the first try and two retries
BASE, MAX_WAIT = 0.5, 6.0               # backoff: a random wait up to BASE * 2**n seconds, never above MAX_WAIT
LABEL = {"ok": "answered", "timeout": "timed out", "http_403": "refused (403)", "http_429": "rate limited (429)", "http_5xx": "server error (5xx)",
         "http_4xx": "bad request (4xx)", "html_block": "sent a block page", "empty": "sent an empty answer", "json_error": "sent an error",
         "network": "couldn't be reached"}
BLOCK_WORDS = (b"access denied", b"attention required", b"just a moment", b"cf-chl", b"captcha", b"request blocked", b"you have been blocked",
               b"errors.edgesuite.net", b"reference #", b"forbidden", b"too many requests", b"bot detection", b"incapsula")

D = {"sleep": time.sleep, "random": random.random, "now": time.time, "open": None, "log": os.environ.get("FLOODLIGHT_UPSTREAM_LOG", "all")}
_lock = threading.Lock()
_gates = {}
_stats = {}        # provider -> {"hours": {hour: [ok, fail, {cls: n}]}, "lastOk", "lastFail", "recent": deque}
_events = collections.deque(maxlen=400)   # (seq, provider, cls, at, quiet, thread): failures and stale reads, for failed_since()
_seq = [0]
_quiet = threading.local()
_owner = threading.local()   # .id: the thread a helper thread works for (carry); .bg: background reads (background)


def _ident():
    return getattr(_owner, "id", None) or threading.get_ident()


def provider_of(url):
    host = (urllib.parse.urlsplit(url).hostname or "").lower()
    for suffix, name in PROVIDERS:
        if host == suffix or host.endswith("." + suffix):
            return name
    return None


def family(url):
    """A short, query-free name for the kind of call: "site/v2 nba scoreboard", "common/v3 athletes gamelog"."""
    parts = [p for p in urllib.parse.urlsplit(url).path.split("/") if p]
    keep = []
    for p in parts:
        if p in ("apis", "api", "v1", "v2", "v3", "sports", "x", "feed", "trade-api", "json", "123"):
            if p in ("v2", "v3") and keep and keep[-1] in ("site", "common"):
                keep[-1] += "/" + p
            continue
        if any(c.isdigit() for c in p) and not p.isalpha():   # ids, dates, seasons; a feed code keeps its name ("df_sui")
            pre = re.match(r"[a-z]+(?:_[a-z]+)*", p)
            if "_" in p and pre:
                keep.append(pre.group())
            continue
        keep.append(p.split(".")[0][:24])
    return " ".join(keep[-3:]) or "/"


# ---------- the failure classifier ----------
def classify_error(e):
    """An exception from urlopen -> (class, status)."""
    if isinstance(e, urllib.error.HTTPError):
        c = e.code
        return ("http_403" if c == 403 else "http_429" if c == 429 else "http_5xx" if c >= 500 else "http_4xx"), c
    if isinstance(e, (socket.timeout, TimeoutError)):
        return "timeout", None
    if isinstance(e, urllib.error.URLError):
        r = e.reason
        if isinstance(r, (socket.timeout, TimeoutError)) or "timed out" in str(r).lower():
            return "timeout", None
        return "network", None
    if "timed out" in str(e).lower():
        return "timeout", None
    return "network", None


def _sniff(body, ctype=""):
    """The first few KB of a body as text, ungzipped when needed."""
    head = body[:16384]
    if head[:2] == b"\x1f\x8b":
        try:
            head = zlib.decompressobj(16 + zlib.MAX_WBITS).decompress(body, 16384)
        except Exception:
            return b""
    return head


def classify_body(status, body, ctype="", want_json=None):
    """A 2xx answer -> "ok" or the reason it isn't a real answer: empty, html_block or json_error."""
    if status == 204:
        return "ok"
    if not body or not body.strip():
        return "empty"
    head = _sniff(body).lstrip()
    if not head:
        return "ok"
    low = head[:4096].lower()
    if head[:1] == b"<":
        html = b"<html" in low or b"<!doctype html" in low
        if html and any(w in low for w in BLOCK_WORDS):
            return "html_block"
        if html and want_json:
            return "html_block"     # asked for JSON, got a web page: an interstitial or an error page
        return "ok"
    if head[:1] == b"{" and len(body) < 2048:
        try:
            d = json.loads(_sniff(body).decode("utf-8", "replace"))
        except ValueError:
            return "ok"
        if isinstance(d, dict) and (("error" in d and len(d) <= 4) or ("errors" in d and len(d) <= 3 and not d.get("data"))
                                    or (str(d.get("code", "")).isdigit() and int(d["code"]) >= 400 and len(d) <= 4)):
            return "json_error"
    return "ok"


# ---------- backoff ----------
def backoff(attempt, retry_after=None):
    """Seconds to wait before retry number attempt (1, 2 ...): full jitter on an exponential cap, or a short Retry-After."""
    if retry_after is not None:
        return max(0.0, min(MAX_WAIT, retry_after))
    return min(MAX_WAIT, BASE * (2 ** attempt)) * D["random"]()


def _retry_after(e):
    try:
        v = float((e.headers or {}).get("Retry-After"))
        return v if v >= 0 else None
    except Exception:
        return None


# ---------- keeping score ----------
def _hour(t):
    return int(t // 3600)


def record(provider, ok, cls, status=None, ms=0, size=0, fam="", host="", attempt=1, at=None, wait=0):
    at = at or D["now"]()
    with _lock:
        s = _stats.setdefault(provider, {"hours": {}, "lastOk": None, "lastFail": None, "recent": collections.deque(maxlen=60)})
        h = s["hours"].setdefault(_hour(at), [0, 0, {}])
        if ok:
            h[0] += 1
            s["lastOk"] = at
        else:
            h[1] += 1
            h[2][cls] = h[2].get(cls, 0) + 1
            s["lastFail"] = {"at": at, "cls": cls, "label": LABEL.get(cls, cls), "status": status, "family": fam, "host": host}
            _seq[0] += 1
            _events.append((_seq[0], provider, cls, at, bool(getattr(_quiet, "on", False)), _ident()))
        s["recent"].append({"at": round(at), "ok": ok, "cls": cls, "status": status, "ms": ms, "size": size, "family": fam, "host": host, "try": attempt})
        for k in [k for k in s["hours"] if k < _hour(at) - 23]:
            del s["hours"][k]
    if D["log"] == "all" or (not ok and D["log"] != "off"):
        print(f"upstream: provider={provider} family=\"{fam}\" host={host} status={status if status is not None else '-'} ms={ms} bytes={size} "
              f"result={cls} try={attempt}" + (f" wait={wait}" if wait else "") + (" bg=1" if getattr(_owner, "bg", False) else ""), file=sys.stderr, flush=True)


def note_stale(provider, saved_at):
    """A caller served its last good copy because the provider failed: /research says so."""
    with _lock:
        _seq[0] += 1
        _events.append((_seq[0], provider, "stale", saved_at, False, _ident()))


def mark():
    """A point in the failure log; failed_since(mark) lists what failed after it."""
    with _lock:
        return _seq[0]


def failed_since(m, providers=None, this_thread=False):
    """The newest failure after mark m, optionally only for some providers and only from this thread: a dict or None."""
    me = _ident()
    with _lock:
        evs = [e for e in _events if e[0] > m and not e[4] and e[2] != "stale" and (not providers or e[1] in providers) and (not this_thread or e[5] == me)]
    if not evs:
        return None
    seq, prov, cls, at = evs[-1][:4]
    return {"provider": prov, "cls": cls, "label": LABEL.get(cls, cls), "at": at, "lastOk": last_ok(prov)}


def stale_since(m, this_thread=True):
    me = _ident()
    with _lock:
        evs = [e for e in _events if e[0] > m and e[2] == "stale" and (not this_thread or e[5] == me)]
    return {"provider": evs[-1][1], "at": evs[-1][3]} if evs else None


def last_ok(provider):
    with _lock:
        s = _stats.get(provider)
        return s and s["lastOk"]


def adopt(m, ident):
    """Count as this thread's the failures and stale reads thread `ident` logged after mark m: a read this thread
    waited for instead of making it itself (discord_bot.memo shares one read between callers)."""
    me = _ident()
    if ident == me:
        return
    with _lock:
        for e in [e for e in _events if e[0] > m and e[5] == ident]:
            _seq[0] += 1
            _events.append((_seq[0], e[1], e[2], e[3], e[4], me))


def carry(fn):
    """fn, to run in a helper thread on behalf of the thread calling carry(): its reads are counted as the caller's
    (failed_since(this_thread=True)), and quiet()/background() carry over."""
    me, q, bg = _ident(), getattr(_quiet, "on", False), getattr(_owner, "bg", False)

    def run(*a, **kw):
        was = (getattr(_owner, "id", None), getattr(_quiet, "on", False), getattr(_owner, "bg", False))
        _owner.id, _quiet.on, _owner.bg = me, q, bg
        try:
            return fn(*a, **kw)
        finally:
            _owner.id, _quiet.on, _owner.bg = was
    return run


class background:
    """with upstream.background(): reads nobody is waiting for. They hold at most BG_CAP of a provider's slots, so the
    reads a person is waiting for always find one free."""
    def __enter__(self):
        self.was = getattr(_owner, "bg", False)
        _owner.bg = True
        return self

    def __exit__(self, *a):
        _owner.bg = self.was


def is_background():
    return bool(getattr(_owner, "bg", False))


class quiet:
    """with upstream.quiet(): failures here are still logged and counted, but failed_since() skips them (a nice-to-have
    read, such as the story of a miss, that must not hold up a grade)."""
    def __enter__(self):
        self.was = getattr(_quiet, "on", False)
        _quiet.on = True

    def __exit__(self, *a):
        _quiet.on = self.was


def report(now=None):
    """Per provider, the last 24 hours: calls, success rate, failures by class, last good time and last failure."""
    now = now or D["now"]()
    out = []
    with _lock:
        for p, s in _stats.items():
            hrs = [v for k, v in s["hours"].items() if k >= _hour(now) - 23]
            ok, bad = sum(h[0] for h in hrs), sum(h[1] for h in hrs)
            by = collections.Counter()
            for h in hrs:
                by.update(h[2])
            out.append({"provider": p, "calls": ok + bad, "ok": ok, "failed": bad, "rate": round(ok / (ok + bad), 3) if ok + bad else None,
                        "byClass": dict(by), "lastOk": s["lastOk"] and int(s["lastOk"]), "lastFail": dict(s["lastFail"], at=int(s["lastFail"]["at"])) if s["lastFail"] else None,
                        "recent": list(s["recent"])[-10:]})
    out.sort(key=lambda r: (-(r["failed"] or 0), r["provider"]))
    return out


# ---------- the wrapper ----------
def _gate(provider):
    with _lock:
        g = _gates.get(provider)
        if g is None:
            g = _gates[provider] = threading.BoundedSemaphore(CAP.get(provider, CAP_DEFAULT))
    return g


def _bg_gate(provider):
    key = "bg:" + provider
    with _lock:
        g = _gates.get(key)
        if g is None:
            cap = CAP.get(provider, CAP_DEFAULT)
            g = _gates[key] = threading.BoundedSemaphore(max(1, min(cap - 1, BG_CAP.get(provider, cap - 1))))
    return g


def _with_headers(req, provider):
    h = {k.lower(): v for k, v in req.header_items()}
    ua = h.get("user-agent", "")
    if not ua or ua == "Mozilla/5.0" or ua.startswith("Python-urllib"):
        req.add_header("User-Agent", UA)
    if "accept" not in h:
        req.add_header("Accept", "application/json, text/plain, */*")
    if "accept-language" not in h:
        req.add_header("Accept-Language", "en-GB,en;q=0.9")
    return req


def _espn_twin(url):
    p = urllib.parse.urlsplit(url)
    if not (p.path.startswith("/apis/site/v2/") or p.path.startswith("/apis/common/v3/")):
        return None
    other = {"site.api.espn.com": "site.web.api.espn.com", "site.web.api.espn.com": "site.api.espn.com"}.get(p.hostname or "")
    return urllib.parse.urlunsplit(p._replace(netloc=other)) if other else None


def _copy(req, url):
    r = urllib.request.Request(url, data=req.data, method=req.get_method())
    for k, v in req.header_items():
        r.add_header(k, v)
    return r


def _once(opener, req, timeout, provider, attempt, *a, **kw):
    """One request. Returns (response or None, error or None, class)."""
    url = req.full_url
    fam, host = family(url), urllib.parse.urlsplit(url).hostname or ""
    t0 = time.monotonic()
    g, bg = _gate(provider), (_bg_gate(provider) if getattr(_owner, "bg", False) else None)
    got_bg = bg.acquire(timeout=CAP_WAIT) if bg else False
    got = g.acquire(timeout=CAP_WAIT)
    waited = int((time.monotonic() - t0) * 1000)
    try:
        try:
            r = opener(req, timeout=timeout, *a, **kw) if timeout is not None else opener(req, *a, **kw)
            with r:
                body = r.read()
                status, headers, final = getattr(r, "status", None) or r.getcode(), r.headers, r.geturl()
        except Exception as e:
            cls, status = classify_error(e)
            record(provider, False, cls, status, int((time.monotonic() - t0) * 1000), 0, fam, host, attempt, wait=waited)
            return None, e, cls
    finally:
        if got:
            g.release()
        if got_bg:
            bg.release()
    ms = int((time.monotonic() - t0) * 1000)
    accept = (req.get_header("Accept") or "").lower()
    cls = classify_body(status, body, headers.get("Content-Type", ""), want_json=accept.startswith("application/json") and "html" not in accept)
    record(provider, cls == "ok", cls, status, ms, len(body), fam, host, attempt, wait=waited)
    resp = urllib.response.addinfourl(io.BytesIO(body), headers, final, status)
    return resp, None, cls


def call(opener, url, data=None, timeout=None, *a, **kw):
    req = url if isinstance(url, urllib.request.Request) else urllib.request.Request(url, data=data)
    if data is not None and isinstance(url, urllib.request.Request):
        req.data = data
    provider = provider_of(req.full_url)
    if not provider:
        return opener(url, data, timeout, *a, **kw) if timeout is not None else opener(url, data, *a, **kw)
    _with_headers(req, provider)
    reads = req.get_method() == "GET" and req.data is None
    tries = TRIES if reads and provider not in NO_RETRY else 1
    resp, err, cls = None, None, None
    for attempt in range(1, tries + 1):
        resp, err, cls = _once(opener, req, timeout, provider, attempt, *a, **kw)
        if err is None or cls not in ("http_429", "http_5xx", "timeout") or attempt == tries:
            break
        D["sleep"](backoff(attempt, _retry_after(err) if cls == "http_429" else None))
    if provider == "ESPN" and reads and (err is not None or cls in ("html_block", "empty")):
        twin = _espn_twin(req.full_url)
        if twin:
            r2, e2, c2 = _once(opener, _copy(req, twin), timeout, provider, tries + 1, *a, **kw)
            if e2 is None and c2 == "ok":
                return r2
    if err is not None:
        raise err
    return resp


def install():
    """Wrap urllib.request.urlopen once. Safe to call again."""
    cur = urllib.request.urlopen
    if getattr(cur, "_upstream", False):
        return
    D["open"] = cur

    def urlopen(url, data=None, timeout=socket._GLOBAL_DEFAULT_TIMEOUT, *a, **kw):
        return call(D["open"], url, data, timeout, *a, **kw)
    urlopen._upstream = True
    urllib.request.urlopen = urlopen


def uninstall():
    if getattr(urllib.request.urlopen, "_upstream", False) and D["open"]:
        urllib.request.urlopen = D["open"]


# ---------- the owner's probe ----------
FSIGN = "SW9D1eZo"
PROBES = [   # (label, provider, url, extra headers): one cheap read each, the same calls the site makes
    ("ESPN site.api scoreboard", "ESPN", "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?limit=1", {}),
    ("ESPN site.web.api player search (/research step 1)", "ESPN", "https://site.web.api.espn.com/apis/common/v3/search?query=tatum&type=player&sport=basketball&limit=1", {}),
    ("ESPN site.web.api game log (/research step 2)", "ESPN", "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/4065648/gamelog", {}),
    ("ESPN site.api game log (fallback host)", "ESPN", "https://site.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/4065648/gamelog", {}),
    ("ESPN core API", "ESPN", "https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba", {}),
    ("ESPN player search, bare \"Mozilla/5.0\" (the Mac's try path)", "ESPN", "https://site.web.api.espn.com/apis/common/v3/search?query=tatum&type=player&sport=basketball&limit=1",
     {"User-Agent": "Mozilla/5.0", "_raw": True}),
    ("Sleeper", "Sleeper", "https://api.sleeper.app/v1/state/nba", {}),
    ("PrizePicks", "PrizePicks", "https://api.prizepicks.com/leagues", {"Origin": "https://app.prizepicks.com", "Referer": "https://app.prizepicks.com/"}),
    ("FotMob", "FotMob", "https://www.fotmob.com/api/data/matches?date={today}", {}),
    ("Flashscore", "Flashscore", "https://global.flashscore.ninja/2/x/feed/f_3_0_0_en_1", {"x-fsign": FSIGN, "Referer": "https://www.flashscore.com/"}),
    ("Kalshi", "Kalshi", "https://api.elections.kalshi.com/trade-api/v2/exchange/status", {}),
    ("MLB", "MLB", "https://statsapi.mlb.com/api/v1/sports/1", {}),
    ("NHL", "NHL", "https://api-web.nhle.com/v1/schedule/now", {}),
    ("TheSportsDB", "TheSportsDB", "https://www.thesportsdb.com/api/v1/json/123/all_sports.php", {}),
]


def _probe_one(label, provider, url, headers, timeout):
    raw = headers.get("_raw")
    h = {k: v for k, v in headers.items() if not k.startswith("_")}
    req = urllib.request.Request(url, headers=h)
    if not raw:
        _with_headers(req, provider)
    opener = D["open"] if getattr(urllib.request.urlopen, "_upstream", False) else urllib.request.urlopen
    t0 = time.monotonic()
    out = {"label": label, "provider": provider, "host": urllib.parse.urlsplit(url).hostname, "family": family(url),
           "userAgent": "bare Mozilla/5.0" if raw else "browser"}
    try:
        with opener(req, timeout=timeout) as r:
            body = r.read()
            st = getattr(r, "status", None) or r.getcode()
            ct = r.headers.get("Content-Type", "")
            cls = classify_body(st, body, ct, want_json=True)
            out.update(status=st, bytes=len(body), contentType=ct.split(";")[0], result=cls,
                       server=r.headers.get("Server", ""), via=r.headers.get("Via", "") or r.headers.get("X-Cache", ""))
    except Exception as e:
        cls, st = classify_error(e)
        hdr = getattr(e, "headers", None) or {}
        out.update(status=st, result=cls, error=f"{type(e).__name__}: {str(e)[:120]}", server=hdr.get("Server", "") if hdr else "")
    out["ms"] = int((time.monotonic() - t0) * 1000)
    out["ok"] = out["result"] == "ok"
    out["label_result"] = LABEL.get(out["result"], out["result"])
    return out


def probe(timeout=10):
    """One cheap read per provider, no retries and no fallback, so the answer is the provider's own. Owner only."""
    import concurrent.futures as cf
    import datetime as dt
    today = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d")
    jobs = [(l, p, u.replace("{today}", today), h) for l, p, u, h in PROBES]
    with cf.ThreadPoolExecutor(4) as ex:
        res = list(ex.map(lambda j: _probe_one(*j, timeout), jobs))
    return {"at": int(D["now"]()), "results": res, "egress": os.environ.get("RENDER_SERVICE_NAME") and "render" or "local"}
