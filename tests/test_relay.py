"""relay.py: the server's cache for outside feeds (Kalshi, FotMob tables) and pictures. Run: python3 -m pytest tests/test_relay.py"""
import io
import os
import sys
import tempfile
import threading
import time
import urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import relay  # noqa: E402

CLOCK = {"t": 1_800_000_000.0}


def setup_function(_):
    CLOCK["t"] = 1_800_000_000.0
    relay.setup(now=lambda: CLOCK["t"], spawn=lambda f: f())   # background refreshes run at once, in order


def test_fresh_copy_is_served_without_a_request_and_old_one_refreshes_behind():
    calls = []
    sh = relay.Shelf("Kalshi", ttl=90, keep=6 * 3600, fetch=lambda u: calls.append(u) or {"n": len(calls)})
    assert sh.get("a") == ({"n": 1}, CLOCK["t"], False)
    CLOCK["t"] += 60
    assert sh.get("a")[0] == {"n": 1} and len(calls) == 1          # within 90 s: no request
    CLOCK["t"] += 60
    data, at, stale = sh.get("a")                                  # past 90 s: the old copy now, a new one behind it
    assert data == {"n": 1} and not stale and len(calls) == 2
    assert sh.get("a")[0] == {"n": 2}


def test_a_failing_provider_serves_the_last_good_copy_marked_stale():
    state = {"up": True}

    def fetch(u):
        if not state["up"]:
            raise urllib.error.URLError("down")
        return {"rows": 20}
    sh = relay.Shelf("FotMob", ttl=60, keep=12 * 3600, fetch=fetch)
    sh.get("league:47")
    state["up"] = False
    CLOCK["t"] += 400                       # well past three refresh periods, every refresh failing
    data, at, stale = sh.get("league:47")
    assert data == {"rows": 20} and stale and at == 1_800_000_000.0
    CLOCK["t"] += 13 * 3600                 # past keep: too old to show, the caller hears the failure
    try:
        sh.get("league:47")
        assert False, "a 13-hour-old table was served"
    except urllib.error.URLError:
        pass


def test_retry_after_rests_the_provider_and_copies_are_served_meanwhile():
    calls = []

    def fetch(u):
        calls.append(u)
        if len(calls) > 1:
            raise urllib.error.HTTPError(u, 429, "Too Many Requests", {"Retry-After": "120"}, io.BytesIO(b""))
        return {"events": []}
    sh = relay.Shelf("Kalshi", ttl=90, keep=6 * 3600, fetch=fetch)
    sh.get("q")
    CLOCK["t"] += 100
    sh.get("q")                              # the refresh behind gets 429, Retry-After 120
    assert len(calls) == 2 and sh.rest_until == CLOCK["t"] + 120
    CLOCK["t"] += 60
    assert sh.get("q") == ({"events": []}, 1_800_000_000.0, True) and len(calls) == 2   # resting: no request, copy marked stale
    try:
        sh.get("other")
        assert False
    except relay.Stale:
        pass
    assert len(calls) == 2


def test_many_callers_at_once_share_one_request():
    relay.setup(spawn=None)
    gate, calls = threading.Event(), []

    def fetch(u):
        calls.append(u)
        gate.wait(2)
        return {"ok": True}
    sh = relay.Shelf("Kalshi", ttl=90, keep=3600, fetch=fetch)
    out = []
    ts = [threading.Thread(target=lambda: out.append(sh.get("same")[0])) for _ in range(8)]
    for t in ts:
        t.start()
    time.sleep(0.2)
    gate.set()
    for t in ts:
        t.join(3)
    assert len(calls) == 1 and out == [{"ok": True}] * 8 and sh.stats["joined"] == 7


def test_pictures_only_from_allowed_hosts_and_never_svg(monkeypatch):
    relay.setup(cache_dir=tempfile.mkdtemp())
    png = b"\x89PNG\r\n\x1a\n" + b"\0" * 40
    got = []
    monkeypatch.setattr(relay, "_download", lambda u: got.append(u) or (relay._kind(png), png))
    url = "https://images.fotmob.com/image_resources/logo/teamlogo/8456.png"
    assert relay.image(url) == ("image/png", png)
    relay._mem.clear()
    assert relay.image(url) == ("image/png", png) and len(got) == 1     # the second time comes from disk
    for bad in ("http://images.fotmob.com/x.png", "https://evil.example/x.png", "https://images.fotmob.com.evil.example/x.png", "file:///etc/passwd"):
        try:
            relay.image(bad)
            assert False, bad
        except ValueError:
            pass
    assert relay._kind(b"<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>") is None


def teardown_module(_):
    relay.setup(now=time.time)
    relay.D["spawn"] = None


def test_a_provider_that_refuses_us_is_not_asked_again_for_half_an_hour():
    """Live review 12:50 ET item 5: /api/fm/league kept answering 502 "upstream 401", one request after another.
    A 401 or 403 is not a blip: the shelf rests, says why and for how long, and asks again only after that."""
    calls = []

    def fetch(u):
        calls.append(u)
        raise urllib.error.HTTPError("https://www.fotmob.com/api/data/leagues?id=127", 401, "Unauthorized", {}, io.BytesIO(b""))
    sh = relay.Shelf("FotMob", ttl=60, keep=12 * 3600, fetch=fetch)
    for _ in range(5):
        try:
            sh.get("league:127", 127)
            assert False, "a refused request was served"
        except relay.Refused as e:
            assert 0 < e.wait <= relay.REFUSED_REST and "HTTP 401" in str(e)   # how long until we ask again
        CLOCK["t"] += 60
    assert len(calls) == 1                       # five callers over five minutes: one request to FotMob
    CLOCK["t"] += relay.REFUSED_REST             # the rest is over: one more try
    try:
        sh.get("league:127", 127)
    except relay.Refused:
        pass
    assert len(calls) == 2


def test_a_refusal_after_a_good_copy_keeps_serving_that_copy_marked_stale():
    state = {"ok": True}

    def fetch(u):
        if not state["ok"]:
            raise urllib.error.HTTPError("https://www.fotmob.com/api/data/leagues?id=127", 403, "Forbidden", {}, io.BytesIO(b""))
        return {"rows": 14}
    sh = relay.Shelf("FotMob", ttl=60, keep=12 * 3600, fetch=fetch)
    sh.get("league:127", 127)
    state["ok"] = False
    CLOCK["t"] += 120                            # the refresh behind the copy is refused
    sh.get("league:127", 127)
    CLOCK["t"] += 60
    data, at, stale = sh.get("league:127", 127)
    assert data == {"rows": 14} and stale
