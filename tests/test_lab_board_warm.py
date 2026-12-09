"""The Lab board kept warm (lab.board_read, lab.warm): fresh boards are handed back as they are, older ones at once
while one fresh read runs behind them, and only a sport never read waits."""
import threading
import time

import lab


def _reset(monkeypatch, reads):
    monkeypatch.setattr(lab, "_BOARDS", {"read": {}, "busy": set(), "asked": {}, "locks": {}, "lock": threading.Lock()})
    def fetch(sport, count):
        reads.append(sport)
        return {"sport": sport, "rows": [], "lines": 0, "errors": [], "at": int(time.time()), "n": len(reads)}
    monkeypatch.setattr(lab, "_board_fetch", fetch)


def test_cold_read_then_fresh_copy(monkeypatch):
    reads = []
    _reset(monkeypatch, reads)
    a = lab.board_read("nba")
    b = lab.board_read("nba")
    assert reads == ["nba"] and a is b


def test_old_board_comes_back_at_once_and_is_read_again_behind_it(monkeypatch):
    reads = []
    _reset(monkeypatch, reads)
    lab._BOARDS["read"]["nhl"] = {"sport": "nhl", "rows": [], "at": int(time.time()) - 1200, "n": 0}
    b = lab.board_read("nhl")
    assert b["n"] == 0, "the last read, handed back without waiting"
    for _ in range(50):
        if lab._BOARDS["read"]["nhl"]["n"] == 1:
            break
        time.sleep(0.02)
    assert reads == ["nhl"] and lab._BOARDS["read"]["nhl"]["n"] == 1
    assert "nhl" not in lab._BOARDS["busy"]


def test_too_old_board_is_read_now(monkeypatch):
    reads = []
    _reset(monkeypatch, reads)
    lab._BOARDS["read"]["nfl"] = {"sport": "nfl", "rows": [], "at": int(time.time()) - 7 * 3600, "n": 0}
    assert lab.board_read("nfl")["n"] == 1 and reads == ["nfl"]


def test_warm_reads_the_main_leagues_then_what_was_asked(monkeypatch):
    reads = []
    _reset(monkeypatch, reads)
    rounds = []
    def sleep(s):
        rounds.append(s)
        if len(rounds) == 2:
            lab._BOARDS["asked"]["mlb"] = time.time()
            for sp in list(lab._BOARDS["read"]):
                lab._BOARDS["read"][sp]["at"] -= 3600
        if len(rounds) > 2:
            raise SystemExit
    try:
        lab.warm(sports=("nba", "nhl"), every=600, first=0, sleep=sleep)
    except SystemExit:
        pass
    assert reads == ["nba", "nhl", "mlb"]
