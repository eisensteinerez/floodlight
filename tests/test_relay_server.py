"""The server's use of relay.py: FotMob tables keep the last good copy and say so; Kalshi queries share one cached
request; pictures are served from here with a long cache life. Run: python3 -m pytest tests/test_relay_server.py"""
import io
import json
import os
import sys
import tempfile
import urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
os.environ.setdefault("FLOODLIGHT_DATA_DIR", tempfile.mkdtemp())

import relay  # noqa: E402

_argv, sys.argv = sys.argv, ["server.py"]   # server.py reads its port from the command line when imported
try:
    import server  # noqa: E402
finally:
    sys.argv = _argv

LEAGUE = {"details": {"name": "Premier League", "selectedSeason": "2026/2027"},
          "table": [{"data": {"table": {"all": [{"idx": 1, "id": 8456, "name": "Man City", "shortName": "MCI", "played": 15, "pts": 35}]}}}]}


def test_league_table_keeps_the_last_good_copy_and_marks_it(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    relay.setup(now=lambda: clock["t"], spawn=lambda f: f())
    state = {"up": True}

    def fake(url, ttl, as_json=False):
        if not state["up"]:
            raise urllib.error.HTTPError(url, 502, "Bad Gateway", {}, io.BytesIO(b""))
        return json.loads(json.dumps(LEAGUE))
    monkeypatch.setattr(server, "_fetch", fake)
    server.FM_LEAGUES_SHELF.copies.clear()
    a = server.fm_league(47)
    assert a["table"][0]["name"] == "Man City" and "stale" not in a
    state["up"] = False
    clock["t"] += 600
    b = server.fm_league(47)
    assert b["table"] == a["table"] and b["stale"] == 1_800_000_000 and b["fetched"] == 1_800_000_000


def test_kalshi_queries_are_cached_and_coalesced(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    relay.setup(now=lambda: clock["t"], spawn=lambda f: f())
    calls = []
    monkeypatch.setattr(server, "_fetch", lambda url, ttl, as_json=False: calls.append(url) or {"events": [{"t": len(calls)}]})
    server.KALSHI_SHELF.copies.clear()
    q = "events?series_ticker=KXNHL&status=open"
    for _ in range(5):
        server.KALSHI_SHELF.get(q)
    assert calls == [server.KALSHI + q]
    clock["t"] += 91
    assert server.KALSHI_SHELF.get(q)[0] == {"events": [{"t": 1}]} and len(calls) == 2   # old copy now, new one behind it


def test_pictures_come_from_this_server_with_a_week_of_cache(monkeypatch):
    png = b"\x89PNG\r\n\x1a\n" + b"\0" * 64
    monkeypatch.setattr(relay, "_download", lambda u: ("image/png", png))
    relay._mem.clear()
    relay.setup(cache_dir=tempfile.mkdtemp())
    sent = {}

    class H:
        wfile = io.BytesIO()
        def send_response(self, c): sent["code"] = c
        def send_header(self, k, v): sent[k] = v
        def end_headers(self): pass
    h = H()
    server_handler = next(c for c in vars(server).values() if isinstance(c, type) and hasattr(c, "send_picture"))
    server_handler.send_picture(h, "https://images.fotmob.com/image_resources/logo/teamlogo/9825.png")
    assert sent["code"] == 200 and sent["Content-Type"] == "image/png" and "max-age=604800" in sent["Cache-Control"]
    assert h.wfile.getvalue() == png


def teardown_function(_):
    import time
    relay.setup(now=time.time)
    relay.D["spawn"] = None
