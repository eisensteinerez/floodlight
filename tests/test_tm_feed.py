"""The Transfermarkt transfer feed (/api/tm/transfers/feed), live review of v1.122: Transfermarkt's bot wall answered
405 and every page load logged a 502. Now a 405 rests Transfermarkt like a 429, the last good list is served with its
age (X-FL-Stale), and with nothing kept the answer says when to ask again (Retry-After), so the page does not retry.
Run: python3 -m pytest tests/test_tm_feed.py"""
import io
import json
import os
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
os.environ.setdefault("FLOODLIGHT_DATA_DIR", tempfile.mkdtemp())

import relay  # noqa: E402

_argv, sys.argv = sys.argv, ["server.py"]
try:
    import server  # noqa: E402
finally:
    sys.argv = _argv

ROW = '<table class="items"><tbody></tbody></table>'


def _serve():
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{httpd.server_address[1]}"


def _get(url):
    try:
        with urllib.request.urlopen(url, timeout=10) as r:
            return r.status, dict(r.headers), json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), json.loads(e.read() or b"null")


def _reset(clock):
    relay.setup(now=lambda: clock["t"], spawn=lambda f: f())
    sh = server.TM_FEED_SHELF
    sh.copies.clear(); sh.errors.clear(); sh.flight.clear()
    sh.rest_until, sh.refused, sh.file = 0, None, None
    server._tm_state["cool_until"] = 0
    with server._lock:
        server._cache.clear()


def teardown_function(_):
    import time
    relay.setup(now=time.time)
    relay.D["spawn"] = None
    server._tm_state["cool_until"] = 0


_urlopen = urllib.request.urlopen


def _blocked(code):
    def urlopen(req, timeout=20):
        if isinstance(req, str):   # the test's own request to the local server
            return _urlopen(req, timeout=timeout)
        raise urllib.error.HTTPError(req.full_url, code, "Method Not Allowed", {}, io.BytesIO(b"<html>blocked</html>"))
    return urlopen


def test_a_405_from_transfermarkt_rests_it_like_a_429(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    _reset(clock)
    calls = []

    def urlopen(req, timeout=20):
        calls.append(req.full_url)
        return _blocked(405)(req)
    monkeypatch.setattr(server.urllib.request, "urlopen", urlopen)
    url = f"{server.TM}/transfers/neuestetransfers/statistik/plus/page/1"
    try:
        server.fetch(url, 120)
    except urllib.error.HTTPError as e:
        assert e.code == 405
    assert server._tm_state["cool_until"] > 0
    try:
        server.fetch(url + "?again", 120)
        raise AssertionError("should be cooling")
    except server.Cooling:
        pass
    assert len(calls) == 1   # the second ask never left the server


def test_the_last_good_feed_is_served_with_its_age_when_transfermarkt_blocks(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    _reset(clock)
    up = {"ok": True}

    def fetch(url, ttl, as_json=False, stale=0):
        if not up["ok"]:
            raise urllib.error.HTTPError(url, 405, "Method Not Allowed", {}, io.BytesIO(b""))
        return ROW
    monkeypatch.setattr(server, "fetch", fetch)
    monkeypatch.setattr(server, "feed_rows", lambda page, day: [{"player": "A. Player", "to": "Club"}])
    httpd, base = _serve()
    try:
        st, h, a = _get(base + "/api/tm/transfers/feed?kind=latest&page=1")
        assert st == 200 and a["transfers"] == [{"player": "A. Player", "to": "Club"}] and "X-FL-Stale" not in h
        assert set(a) == {"kind", "day", "page", "pages", "transfers", "fetched"}   # the shape is unchanged
        up["ok"] = False
        clock["t"] += 3600   # an hour later, Transfermarkt blocks us
        st, h, b = _get(base + "/api/tm/transfers/feed?kind=latest&page=1")
        assert st == 200 and b == a and h["X-FL-Stale"] == "1800000000"
    finally:
        httpd.shutdown()


def test_with_nothing_kept_the_answer_says_when_to_ask_again(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    _reset(clock)
    monkeypatch.setattr(server.urllib.request, "urlopen", _blocked(405))
    httpd, base = _serve()
    try:
        st, h, body = _get(base + "/api/tm/transfers/feed?kind=latest&page=1")
        assert st == 503 and int(h["Retry-After"]) > 60   # over a minute: states.js rests and does not retry
        assert body["error"] == "busy" and "blocked" not in json.dumps(body)   # no upstream text in the reply
        st2, h2, _ = _get(base + "/api/tm/transfers/feed?kind=day&day=2026-12-08&page=1")
        assert st2 == 503 and int(h2["Retry-After"]) > 60
    finally:
        httpd.shutdown()


def test_the_feed_is_kept_on_disk_across_a_restart(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    _reset(clock)
    f = os.path.join(tempfile.mkdtemp(), "tm-feed.json")
    sh = server.TM_FEED_SHELF
    sh.file = relay.Path(f)
    monkeypatch.setattr(server, "fetch", lambda url, ttl, as_json=False, stale=0: ROW)
    monkeypatch.setattr(server, "feed_rows", lambda page, day: [{"player": "B"}])
    d, old = server.tm_feed("latest", "", 1)
    sh.save(force=True)
    again = relay.Shelf("Transfermarkt", 120, server.TM_FEED_KEEP, lambda a: (_ for _ in ()).throw(RuntimeError("down")), file=f)
    assert again.copies["latest||1"][1] == d and old == 0
