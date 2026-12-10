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
    for sh in (server.FM_LEAGUES_SHELF, server.FM_LINEUP_SHELF):   # the shelves load a file kept from earlier runs
        sh.copies.clear(); sh.rest_until = 0; sh.refused = None; sh.file = None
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


def _reset_fm():
    for s in (server.FM_LEAGUES_SHELF, server.FM_LINEUP_SHELF):
        s.copies.clear()
        s.errors.clear()
        s.rest_until, s.refused = 0, None
        s.file = None   # no file kept between tests


def test_a_week_old_table_is_still_shown_when_fotmob_refuses(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    relay.setup(now=lambda: clock["t"], spawn=lambda f: f())
    state = {"up": True}

    def fake(url, ttl, as_json=False):
        if not state["up"]:
            raise urllib.error.HTTPError(url, 401, "Unauthorized", {}, io.BytesIO(b""))
        return json.loads(json.dumps(LEAGUE))
    monkeypatch.setattr(server, "_fetch", fake)
    _reset_fm()
    a = server.fm_league(127)
    state["up"] = False
    clock["t"] += 6 * 86400          # six days on: older than the old 12 hours, inside the week
    b = server.fm_league(127)
    assert b["table"] == a["table"] and b["stale"] == 1_800_000_000
    _reset_fm()


def test_a_refused_lineup_rests_fotmob_and_sends_no_more_requests(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    relay.setup(now=lambda: clock["t"], spawn=lambda f: f())
    calls = []

    def refuse(url, ttl, as_json=False):
        calls.append(url)
        raise urllib.error.HTTPError(url, 401, "Unauthorized", {}, io.BytesIO(b""))
    monkeypatch.setattr(server, "_fetch", refuse)
    _reset_fm()
    for fn in (lambda: server.fm_lineup("20261209", "Arsenal", "Chelsea"), lambda: server.fm_lineup("20261209", "Leeds", "Fulham"),
               lambda: server.fm_league(127)):
        try:
            fn()
            raise AssertionError("expected a refusal")
        except relay.Refused as e:
            assert 0 < e.wait <= relay.REFUSED_REST
    assert len(calls) == 1           # the first 401 only: the second lineup and the league table did not ask
    _reset_fm()


def test_the_last_good_lineup_is_served_and_marked_while_fotmob_refuses(monkeypatch):
    clock = {"t": 1_800_000_000.0}
    relay.setup(now=lambda: clock["t"], spawn=lambda f: f())
    state = {"up": True}
    good = {"type": "predicted", "home": {"name": "Arsenal"}, "away": {"name": "Chelsea"}}

    def lineup(key):
        if not state["up"]:
            raise urllib.error.HTTPError("x", 401, "Unauthorized", {}, io.BytesIO(b""))
        return dict(good)
    monkeypatch.setattr(server, "_fm_lineup", lineup)
    _reset_fm()
    assert "stale" not in server.fm_lineup("20261209", "Arsenal", "Chelsea")
    state["up"] = False
    clock["t"] += 3600
    try:
        server.fm_lineup("20261209", "Leeds", "Fulham")      # no copy of this one: refused, and FotMob rests
    except relay.Refused:
        pass
    b = server.fm_lineup("20261209", "Arsenal", "Chelsea")
    assert b["home"]["name"] == "Arsenal" and b["stale"] == 1_800_000_000
    _reset_fm()


def test_after_a_401_no_fotmob_address_is_asked_until_the_rest_ends(monkeypatch):
    # live review of v1.75: the league shelf rested after a 401, but match, player and lineup reads went out anyway
    import time as _t
    relay.setup(now=_t.time, spawn=lambda f: f())
    _reset_fm()
    server._cache.clear()
    asked = []

    def urlopen(req, timeout=20):
        asked.append(req.full_url)
        raise urllib.error.HTTPError(req.full_url, 401, "Unauthorized", {}, io.BytesIO(b""))
    monkeypatch.setattr(server.urllib.request, "urlopen", urlopen)
    try:
        server.fm_match("4500000")
    except relay.Refused:
        pass
    except urllib.error.HTTPError:
        pass
    assert len(asked) == 1
    for call in (lambda: server.fm_match("4500001"), lambda: server.fm_league(127), lambda: server.fm_lineup("20261209", "A", "B")):
        try:
            call()
        except relay.Refused:
            pass
    assert len(asked) == 1, asked                    # nothing else went to FotMob while it rests us
    assert server.FM_LEAGUES_SHELF.rest_until > _t.time() + 1700
    _reset_fm()
    relay.D["spawn"] = None
