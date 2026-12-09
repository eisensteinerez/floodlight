"""Perf sweep (msg-21, item 3): the slowest /api answers on Home, the Lab and Predictions, measured live, made cached
first where it is safe. Fight cards (9 s) and tennis rankings (7.5 s) answer from what was read and refresh behind the
answer; the checked Lab board is worked out once per read of the books for every reader; member reads no longer queue
for an API thread; every data answer says how long it waited and worked (Server-Timing).
Run: python3 -m pytest tests/test_perf_sweep.py"""
import datetime
import json
import os
import sys
import tempfile
import threading
import time
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
os.environ.setdefault("FLOODLIGHT_DATA_DIR", tempfile.mkdtemp())

import boxing  # noqa: E402
import lab  # noqa: E402
import tennis  # noqa: E402

_argv, sys.argv = sys.argv, ["server.py"]
try:
    import server  # noqa: E402
finally:
    sys.argv = _argv


def test_fight_cards_answer_from_what_was_read_and_refresh_behind(monkeypatch):
    today = datetime.datetime.utcnow().date()
    old = time.time() - 7 * 3600   # every day past its time
    ev = {"id": "1", "name": "A vs B", "ts": today.isoformat() + "T20:00:00Z", "date": today.isoformat()}
    monkeypatch.setattr(boxing, "_days", {today.isoformat(): (old, [ev])})
    asked, spawned = [], []
    monkeypatch.setattr(boxing.fs, "_get", lambda *a, **k: asked.append(a[0]) or time.sleep(0.5) or {"events": []})
    monkeypatch.setattr(boxing, "SPAWN", lambda fn: spawned.append(fn))
    t = time.time()
    d = boxing.cards()
    assert time.time() - t < 0.2 and not asked, "the answer waited for the day requests"
    assert [e["id"] for e in d["events"]] == ["1"] and d["partial"] is True
    assert spawned, "the refresh runs behind the answer"
    spawned[0]()
    assert len(asked) == boxing.BATCH


def test_fight_cards_first_call_still_reads(monkeypatch):
    monkeypatch.setattr(boxing, "_days", {})
    asked = []
    monkeypatch.setattr(boxing.fs, "_get", lambda url, *a, **k: asked.append(url) or {"events": []})
    monkeypatch.setattr(boxing, "SPAWN", lambda fn: (_ for _ in ()).throw(AssertionError("no background read on a first call")))
    boxing.cards()
    assert any("eventsday" in u for u in asked)


def test_tennis_ranks_answer_old_readings_at_once_and_keep_them_across_a_deploy(monkeypatch, tmp_path):
    reads = []
    monkeypatch.setattr(tennis, "_rank_cache", {"abcdef12": (time.time() - 9 * 3600, {"id": "abcdef12", "rank": 4, "tour": "ATP", "photo": ""})})
    monkeypatch.setattr(tennis, "_rank_busy", set())
    def read(pid):   # as the real one: kept in the cache with its time
        reads.append(pid)
        rec = {"id": pid, "rank": 9, "tour": "WTA", "photo": ""}
        tennis._rank_cache[pid] = (time.time(), rec)
        return rec
    monkeypatch.setattr(tennis, "_profile_read", read)
    monkeypatch.setattr(tennis, "RANK_FILE", tmp_path / "tn-ranks.json")
    started = []
    monkeypatch.setattr(tennis, "SPAWN", lambda fn: started.append("tn-ranks") or fn())
    d = tennis.ranks("abcdef12,zzzzzz99")
    assert d["abcdef12"]["rank"] == 4   # the old reading, at once
    assert d["zzzzzz99"]["rank"] == 9   # never read before: read now
    assert started == ["tn-ranks"] and "abcdef12" in reads   # the old one read again behind the answer
    tennis.save_ranks()
    monkeypatch.setattr(tennis, "_rank_cache", {})
    tennis.load_ranks()
    assert set(tennis._rank_cache) == {"abcdef12", "zzzzzz99"}


def test_the_checked_board_is_worked_out_once_per_read(monkeypatch):
    b1, b2 = {"at": 1, "rows": [], "errors": {}, "lines": 0}, {"at": 2, "rows": [], "errors": {}, "lines": 0}
    cur = {"b": b1}
    monkeypatch.setattr(lab, "board_read", lambda sport, count=24: cur["b"])
    work = []
    monkeypatch.setattr(lab, "_board_checked", lambda sport, b, tz: work.append(b["at"]) or {"sport": sport, "at": b["at"]})
    monkeypatch.setattr(lab, "_OUT", {"done": {}, "locks": {}, "lock": threading.Lock()})
    out = [lab.board("nba") for _ in range(6)]
    assert work == [1] and all(o is out[0] for o in out)
    cur["b"] = b2   # a new read of the books lands
    assert lab.board("nba")["at"] == 2 and work == [1, 2]
    monkeypatch.setattr(lab, "OUT_TTL", 0)
    lab.board("nba")
    assert work == [1, 2, 2]


def test_six_readers_at_once_share_one_working_out(monkeypatch):
    b = {"at": 1, "rows": [], "errors": {}, "lines": 0}
    monkeypatch.setattr(lab, "board_read", lambda sport, count=24: b)
    work = []
    monkeypatch.setattr(lab, "_board_checked", lambda sport, bb, tz: work.append(1) or time.sleep(0.3) or {"ok": True})
    monkeypatch.setattr(lab, "_OUT", {"done": {}, "locks": {}, "lock": threading.Lock()})
    ts = [threading.Thread(target=lab.board, args=("nba",)) for _ in range(6)]
    [t.start() for t in ts]
    [t.join(5) for t in ts]
    assert work == [1]


def test_data_answers_carry_server_timing_and_member_reads_skip_the_queue():
    assert "/api/parlays" in server.Handler.QUICK and "/api/referrals" in server.Handler.QUICK
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{httpd.server_address[1]}/api/version", timeout=10) as r:
            st = r.headers.get("Server-Timing") or ""
        assert st.startswith("gate;dur=") and ", app;dur=" in st
        with urllib.request.urlopen(f"http://127.0.0.1:{httpd.server_address[1]}/api/forecast/list", timeout=10) as r:
            assert "app;dur=" in (r.headers.get("Server-Timing") or "")
    finally:
        httpd.shutdown()
