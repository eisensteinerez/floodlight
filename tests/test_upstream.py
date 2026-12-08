"""upstream.py: the failure classifier, retries with backoff on a fake clock, the ESPN host fallback, the per-provider
cap, the 24-hour report, and grading that keeps a pick pending (never "not graded", never void) while ESPN fails.
Run: python3 -m pytest tests/test_upstream.py"""
import datetime as dt
import email.message
import gzip
import io
import json
import os
import socket
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import urllib.response

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import upstream as U  # noqa: E402

U.D["log"] = "off"


def resp(body=b'{"ok":1}', status=200, ctype="application/json", url="https://x"):
    h = email.message.Message()
    h["Content-Type"] = ctype
    return urllib.response.addinfourl(io.BytesIO(body), h, url, status)


def http_err(code, retry_after=None, url="https://x"):
    h = email.message.Message()
    if retry_after is not None:
        h["Retry-After"] = str(retry_after)
    return urllib.error.HTTPError(url, code, "nope", h, io.BytesIO(b""))


class Fake:
    """A urlopen that answers from a script: each item is a response, an exception, or a function of the request."""
    def __init__(self, *script):
        self.script, self.calls = list(script), []

    def __call__(self, req, *a, **kw):
        self.calls.append(req)
        x = self.script.pop(0) if len(self.script) > 1 else self.script[0]
        x = x(req) if callable(x) and not isinstance(x, BaseException) else x
        if isinstance(x, BaseException):
            raise x
        return x


def fresh():
    U._stats.clear()
    U._events.clear()
    waits = []
    U.D.update(sleep=waits.append, random=lambda: 1.0, now=time.time)
    return waits


# ---------- the classifier ----------
def test_classifier_names_every_failure_type():
    assert U.classify_error(http_err(403)) == ("http_403", 403)
    assert U.classify_error(http_err(429)) == ("http_429", 429)
    assert U.classify_error(http_err(503)) == ("http_5xx", 503)
    assert U.classify_error(http_err(404)) == ("http_4xx", 404)
    assert U.classify_error(socket.timeout("timed out"))[0] == "timeout"
    assert U.classify_error(urllib.error.URLError(socket.timeout("timed out")))[0] == "timeout"
    assert U.classify_error(urllib.error.URLError("[Errno -2] Name or service not known"))[0] == "network"
    assert U.classify_body(200, b"") == "empty"
    assert U.classify_body(200, b"   \n") == "empty"
    assert U.classify_body(204, b"") == "ok"
    block = b"<!DOCTYPE html><html><head><title>Access Denied</title></head><body>Reference #18.abc</body></html>"
    assert U.classify_body(200, block, "text/html") == "html_block"
    assert U.classify_body(200, b"<html><body>Welcome</body></html>", "text/html", want_json=True) == "html_block"
    assert U.classify_body(200, b"<html><body>Welcome</body></html>", "text/html", want_json=False) == "ok"
    assert U.classify_body(200, b'{"error":"Unauthorized"}') == "json_error"
    assert U.classify_body(200, b'{"code":400,"message":"Bad season"}') == "json_error"
    assert U.classify_body(200, b'{"events":[1,2,3],"leagues":[]}') == "ok"
    assert U.classify_body(200, gzip.compress(b'{"events":[]}')) == "ok"
    assert U.classify_body(200, gzip.compress(block)) == "html_block"


def test_providers_and_families_never_carry_the_query():
    assert U.provider_of("https://site.web.api.espn.com/apis/common/v3/search?query=x") == "ESPN"
    assert U.provider_of("https://api.sleeper.app/lines/available") == "Sleeper"
    assert U.provider_of("https://api.stripe.com/v1/charges") is None          # billing passes straight through
    assert U.provider_of("https://discord.com/api/v10/webhooks/1/2") is None   # Discord keeps its own back-off
    f = U.family("https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/4065648/gamelog?season=2027&token=secret")
    assert f == "nba athletes gamelog" and "secret" not in f and "4065648" not in f


# ---------- retries and backoff on a fake clock ----------
def test_retries_5xx_with_exponential_backoff_then_answers():
    waits = fresh()
    fake = Fake(http_err(503), http_err(502), resp())
    r = U.call(fake, "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard", timeout=5)
    assert json.loads(r.read()) == {"ok": 1}
    assert len(fake.calls) == 3
    assert waits == [1.0, 2.0]                     # BASE * 2**n with the jitter at its top
    U.D["random"] = lambda: 0.25
    waits.clear()
    U.call(Fake(socket.timeout("timed out"), resp()), "https://api.sleeper.app/v1/state/nba", timeout=5)
    assert waits == [0.25]                         # full jitter: anywhere from 0 up to the cap
    rep = {r["provider"]: r for r in U.report()}
    assert rep["ESPN"]["failed"] == 2 and rep["ESPN"]["ok"] == 1 and rep["ESPN"]["byClass"] == {"http_5xx": 2}
    assert rep["Sleeper"]["byClass"] == {"timeout": 1}


def test_429_honours_a_short_retry_after_and_gives_up_after_three_tries():
    waits = fresh()
    fake = Fake(http_err(429, retry_after=3))
    try:
        U.call(fake, "https://api.prizepicks.com/projections?league_id=7", timeout=5)
        assert False, "should raise"
    except urllib.error.HTTPError as e:
        assert e.code == 429
    assert len(fake.calls) == 3 and waits == [3.0, 3.0]
    waits.clear()
    U.call(Fake(http_err(429, retry_after=500), resp()), "https://api.prizepicks.com/leagues", timeout=5)
    assert waits == [U.MAX_WAIT]                   # a long Retry-After is capped


def test_no_retry_for_403_posts_or_transfermarkt():
    waits = fresh()
    fake = Fake(http_err(403))
    try:
        U.call(fake, "https://api.sleeper.app/v1/state/nba", timeout=5)
    except urllib.error.HTTPError:
        pass
    assert len(fake.calls) == 1 and waits == []
    fake = Fake(http_err(503))
    try:
        U.call(fake, urllib.request.Request("https://api.sleeper.app/v1/x", data=b"{}", method="POST"), timeout=5)
    except urllib.error.HTTPError:
        pass
    assert len(fake.calls) == 1
    fake = Fake(http_err(503))
    try:
        U.call(fake, "https://www.transfermarkt.com/x", timeout=5)
    except urllib.error.HTTPError:
        pass
    assert len(fake.calls) == 1


def test_backoff_never_waits_longer_than_the_cap():
    U.D["random"] = lambda: 1.0
    assert [U.backoff(n) for n in (1, 2, 3, 4, 8)] == [1.0, 2.0, 4.0, 6.0, 6.0]


# ---------- headers, the ESPN fallback and the cap ----------
def test_headers_are_made_consistent_and_untracked_hosts_are_untouched():
    fresh()
    fake = Fake(resp())
    U.call(fake, urllib.request.Request("https://site.api.espn.com/apis/site/v2/x", headers={"User-Agent": "Mozilla/5.0"}), timeout=5)
    h = dict(fake.calls[0].header_items())
    assert h["User-agent"] == U.UA and "Accept" in h and "Accept-language" in h
    fake = Fake(resp())
    U.call(fake, urllib.request.Request("https://api.stripe.com/v1/x", headers={"User-Agent": "Stripe/1"}), timeout=5)
    assert dict(fake.calls[0].header_items()) == {"User-agent": "Stripe/1"} and "Stripe" not in {r["provider"] for r in U.report()}


def test_espn_falls_back_to_the_other_host():
    waits = fresh()
    fake = Fake(lambda req: http_err(403) if "site.web.api" in req.full_url else resp(b'{"items":[1]}'))
    r = U.call(fake, "https://site.web.api.espn.com/apis/common/v3/search?query=tatum", timeout=5)
    assert json.loads(r.read()) == {"items": [1]}
    assert [c.host for c in fake.calls] == ["site.web.api.espn.com", "site.api.espn.com"] and waits == []
    fake = Fake(resp(b"<!DOCTYPE html><html><title>Access Denied</title></html>", ctype="text/html"), resp(b'{"events":[]}'))
    r = U.call(fake, "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard", timeout=5)
    assert json.loads(r.read()) == {"events": []} and fake.calls[1].host == "site.web.api.espn.com"
    assert U._espn_twin("https://sports.core.api.espn.com/v2/sports/basketball") is None


def test_the_cap_limits_calls_in_flight_per_provider():
    fresh()
    U._gates.pop("Sleeper", None)
    live, peak, lock = [0], [0], threading.Lock()

    def slow(req, *a, **kw):
        with lock:
            live[0] += 1
            peak[0] = max(peak[0], live[0])
        time.sleep(0.05)
        with lock:
            live[0] -= 1
        return resp()
    ts = [threading.Thread(target=U.call, args=(slow, "https://api.sleeper.app/v1/state/nba"), kwargs={"timeout": 5}) for _ in range(9)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert peak[0] == U.CAP_DEFAULT


# ---------- the 24-hour report and the failure marks ----------
def test_report_keeps_24_hours_and_the_last_failure():
    fresh()
    t0 = 1_800_000_000
    U.record("ESPN", True, "ok", 200, at=t0 - 30 * 3600)            # older than a day: dropped from the rate
    for i in range(9):
        U.record("ESPN", True, "ok", 200, at=t0 - 3600 + i)
    U.record("ESPN", False, "http_403", 403, fam="common/v3 search", host="site.web.api.espn.com", at=t0 - 60)
    r = next(x for x in U.report(now=t0) if x["provider"] == "ESPN")
    assert (r["calls"], r["ok"], r["failed"], r["rate"]) == (10, 9, 1, 0.9)
    assert r["lastFail"]["cls"] == "http_403" and r["lastFail"]["label"] == "refused (403)" and r["lastOk"] == t0 - 3600 + 8


def test_failed_since_is_per_thread_and_skips_quiet_reads():
    fresh()
    m = U.mark()
    t = threading.Thread(target=U.record, args=("ESPN", False, "timeout"))
    t.start()
    t.join()
    assert U.failed_since(m) and U.failed_since(m, this_thread=True) is None
    with U.quiet():
        U.record("ESPN", False, "timeout")
    assert U.failed_since(m, this_thread=True) is None
    U.record("MLB", False, "http_5xx", 503)
    assert U.failed_since(m, ("ESPN",), this_thread=True) is None
    assert U.failed_since(m, ("MLB",), this_thread=True)["label"] == "server error (5xx)"


# ---------- grading keeps a pick pending while ESPN fails ----------
import discord_bot as B   # noqa: E402
import espn_fake as F     # noqa: E402
import pick_grade as G    # noqa: E402
import pick_parse as P    # noqa: E402


def espn(down):
    """An opener: while down["v"], every ESPN read is refused; otherwise the fake ESPN answers."""
    def opener(req, *a, **kw):
        if down["v"]:
            raise http_err(403, url=req.full_url)
        return resp(json.dumps(F.fetch(req.full_url, 0)).encode())
    return opener


def through_urlopen(url, ttl, as_json=True, **kw):
    with urllib.request.urlopen(urllib.request.Request(url), timeout=5) as r:
        return json.loads(r.read())


def with_espn(down):
    real = urllib.request.urlopen
    urllib.request.urlopen = espn(down)
    U.install()
    fresh()
    G.D.update(fetch=through_urlopen, now=F.now_after_weekend)
    B.D["fetch"] = through_urlopen
    B._cache.clear()

    def undo():
        U.uninstall()
        urllib.request.urlopen = real
        G.D.pop("fetch", None)
        G.D.pop("now", None)
        B.D.pop("fetch", None)
        B._cache.clear()
    return undo


def test_a_pick_stays_pending_while_espn_fails_and_grades_when_it_answers():
    down = {"v": True}
    undo = with_espn(down)
    try:
        sat = dt.date(2026, 11, 21)
        g = P.parse_leg("Ja Morant 20+ Points", "props", None, False)
        G.grade_leg(g, sat)
        assert g["result"] is None, g                      # not "unknown" (not graded) and not "void"
        assert "ESPN didn't answer" in g["retry"] and "will retry" in g["retry"]
        g = P.parse_leg("LaMelo Ball 13+ Points", "props", None, False)
        G.grade_leg(g, sat)
        assert g["result"] is None
        down["v"] = False                                  # ESPN answers again: the next run grades
        B._cache.clear()
        g = P.parse_leg("Ja Morant 20+ Points", "props", None, False)
        G.grade_leg(g, sat)
        assert (g["result"], g["actual"]) == ("void", "DNP") and "retry" not in g
        g = P.parse_leg("LaMelo Ball 13+ Points", "props", None, False)
        G.grade_leg(g, sat)
        assert (g["result"], g["actual"]) == ("lost", "12")
    finally:
        undo()


def test_the_site_record_never_gives_up_on_a_pick_during_an_outage():
    import propbook as PB
    down = {"v": True}
    undo = with_espn(down)
    try:
        PB.BOOK.clear()
        PB.setup(cache_dir=tempfile.mkdtemp(), board=lambda s: {"rows": [{"player": "Ja Morant", "k": "pts", "line": 19.5, "offers": [{"book": "prizepicks", "line": 19.5}]}]} if s == "nba" else {"rows": []},
                 grade=G.grade_prop, mlb=lambda g, s: (None, ""), loop=False)
        start = int(dt.datetime(2026, 11, 22, 0, 30, tzinfo=dt.timezone.utc).timestamp())   # Sat night in New York
        PB.seen([{"sport": "nba", "player": "Ja Morant", "team": "MEM", "opp": "NY", "k": "pts", "label": "Points", "line": 19.5, "side": "over",
                  "ours": 0.6, "market": 0.5, "start": start, "books": ["prizepicks"], "conf": "medium"}], now=start - 7200)
        e = list(PB.BOOK.values())[0]
        late = start + 6 * 86400                           # past the five-day give-up
        PB.grade_one(e, late)
        assert not e.get("result") and "ESPN didn't answer" in e["retry"]
        down["v"] = False
        B._cache.clear()
        PB.grade_one(e, late + 1800)
        assert e["result"] == "void" and "retry" not in e
    finally:
        PB.BOOK.clear()
        undo()


# ---------- Discord /research names the outage instead of "couldn't find" ----------
def test_research_names_the_failing_provider_and_its_last_good_time():
    down = {"v": True}
    undo = with_espn(down)
    try:
        U.record("ESPN", True, "ok", 200, at=1_795_000_000)             # its last good answer
        msg = B.run("research", {"sport": "nba", "player": "LaMelo Ball", "stat": "pts", "line": 12.5})
        d = msg["embeds"][0]["description"]
        assert "ESPN is unavailable from our server right now" in d and "refused (403)" in d, d
        assert "<t:1795000000:f>" in d and "Couldn't find" not in d
    finally:
        undo()


def test_a_real_not_found_still_says_not_found():
    undo = with_espn({"v": False})
    try:
        d = B.run("research", {"sport": "nba", "player": "Zzyzx Qwerty", "stat": "pts"})["embeds"][0]["description"]
        assert d.startswith("Couldn't find a NBA player called Zzyzx Qwerty"), d
    finally:
        undo()


def test_a_stale_copy_is_labelled_and_the_slow_reply_says_what_it_waits_on():
    fresh()
    B.COMMANDS["_t"] = lambda o: (U.note_stale("ESPN", 1_795_000_000), {"embeds": [{"description": "Last 10 games"}]})[1]
    try:
        d = B.run("_t", {})["embeds"][0]["description"]
        assert d.startswith("-# ⚠️ ESPN is unavailable from our server right now, showing the last reading from <t:1795000000:f>") and d.endswith("Last 10 games")
    finally:
        B.COMMANDS.pop("_t")
    m = U.mark()
    U.record("ESPN", False, "timeout")
    s = B.slow_reply(m, "research")["embeds"][0]["description"]
    assert "Still working on /research" in s and "ESPN is slow or unavailable" in s and "timed out" in s
