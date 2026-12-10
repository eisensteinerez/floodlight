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
    monkeypatch.setattr(lab, "_OUT", {"done": {}, "locks": {}, "busy": set(), "lock": threading.Lock()})
    monkeypatch.setattr(lab, "_board_checked", lambda sport, b, tz: {"sport": sport, "rows": [], "at": b["at"], "checked": True})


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
    # the main leagues stay warm after another sport is asked for (live review of v1.75: Home's Top plays waited on cold boards)
    assert reads == ["nba", "nhl", "nba", "nhl", "mlb"]


def test_warm_starts_within_seconds_and_covers_every_sport_home_reads(monkeypatch):
    # Home's Top plays asks every sport's board (edge.js SPORTS); a sport left cold made the first visitor after a
    # deploy wait on skeletons. warm() now starts at once and reads them all.
    reads = []
    _reset(monkeypatch, reads)
    slept = []
    def sleep(s):   # the first sleep is the wait after start; the second ends the loop
        slept.append(s)
        if len(slept) > 1:
            raise SystemExit
    try:
        lab.warm(sleep=sleep)
    except SystemExit:
        pass
    assert slept[0] <= 5, f"the first read waits {slept[0]} s after start"
    assert set(reads) == set(lab.bot.SPORTS), reads


def test_boards_are_kept_on_disk_and_read_back_after_a_restart(monkeypatch, tmp_path):
    reads = []
    _reset(monkeypatch, reads)
    f = tmp_path / "boards.json"
    monkeypatch.setattr(lab, "BOARD_FILE", f)
    b = lab.board_read("nba")
    lab.save_boards(force=True)
    assert f.exists()
    monkeypatch.setattr(lab, "_BOARDS", {"read": {}, "busy": set(), "asked": {}, "locks": {}, "lock": threading.Lock()})
    lab.load_boards()
    assert lab._BOARDS["read"]["nba"]["at"] == b["at"]
    assert lab.board_read("nba")["n"] == b["n"] and reads == ["nba"]     # served from the kept read, no new read


def test_a_kept_board_older_than_six_hours_is_not_read_back(monkeypatch, tmp_path):
    import json
    reads = []
    _reset(monkeypatch, reads)
    f = tmp_path / "boards.json"
    f.write_text(json.dumps({"nhl": {"sport": "nhl", "rows": [], "at": int(time.time()) - 7 * 3600}}))
    monkeypatch.setattr(lab, "BOARD_FILE", f)
    lab.load_boards()
    assert "nhl" not in lab._BOARDS["read"]


def test_warm_checks_each_board_ahead_of_the_first_visitor(monkeypatch):
    # supervisor review of v1.140: after a deploy the first Lab board a sport was asked for took 0.8 to 7 s to check
    reads = []
    _reset(monkeypatch, reads)
    checked = []
    monkeypatch.setattr(lab, "_board_checked", lambda sport, b, tz: checked.append(sport) or {"sport": sport, "rows": [], "at": b["at"]})
    def sleep(s):
        if s == 600:
            raise SystemExit
    try:
        lab.warm(sports=("nba", "nhl"), every=600, first=0, sleep=sleep)
    except SystemExit:
        pass
    assert checked == ["nba", "nhl"]
    assert ("nba", 24, "") in lab._OUT["done"] and ("nhl", 24, "") in lab._OUT["done"]
    n = len(checked)
    lab.board("nba")   # the first visitor: answered from the check made ahead, nothing worked out again
    assert len(checked) == n


def test_a_board_kept_from_before_a_restart_is_checked_ahead_without_a_new_read(monkeypatch, tmp_path):
    reads = []
    _reset(monkeypatch, reads)
    lab._BOARDS["read"]["nfl"] = {"sport": "nfl", "rows": [], "at": int(time.time()) - 60, "n": 0}
    assert lab.precheck("nfl") is True
    assert reads == [] and ("nfl", 24, "") in lab._OUT["done"]
    assert lab.precheck("nfl") is False, "a fresh check is not worked out again"
    assert lab.precheck("mlb") is False, "a sport never read is left to warm()"


def test_boards_go_through_the_kept_copy_that_survives_a_render_restart(monkeypatch, tmp_path):
    # Render wipes the disk on a restart: the boards are kept through storage.keep (disk, and the database when set)
    reads = []
    _reset(monkeypatch, reads)
    got = []
    monkeypatch.setattr(lab.storage, "keep", lambda path, data, every=600: got.append((path, every, sorted(data))))
    monkeypatch.setattr(lab, "BOARD_FILE", tmp_path / "lab-boards.json")
    lab.board_read("nba")
    lab.save_boards(force=True)
    assert got and got[-1][0] == tmp_path / "lab-boards.json" and got[-1][1] == 600 and got[-1][2] == ["nba"]


def test_a_check_from_the_last_warm_pass_is_still_answered_at_once(monkeypatch):
    # supervisor review, Dec 10 (Prop Board repeat visit): the nfl, nhl and mlb boards took 4.3 to 6.2 s on the server.
    # warm() checks each board every 10 minutes plus the pass itself, and a check was kept for exactly 10 minutes, so a
    # visitor just before the next pass paid for the whole check. A check is now kept for the pages' own 15 minutes.
    reads = []
    _reset(monkeypatch, reads)
    checked = []
    monkeypatch.setattr(lab, "_board_checked", lambda sport, b, tz: checked.append(sport) or {"sport": sport, "rows": [], "at": b["at"]})
    monkeypatch.setattr(lab, "SPAWN", lambda fn: None)
    b = {"sport": "nfl", "rows": [], "at": int(time.time()) - 60, "n": 0}
    lab._BOARDS["read"]["nfl"] = b
    out = {"sport": "nfl", "rows": [], "at": b["at"]}
    lab._OUT["done"][("nfl", 24, "")] = (time.time() - 600 - 90, b, out)   # the last pass's check, 11.5 minutes old
    assert lab.board("nfl") is out and checked == [], "the visitor waited for a fresh check"
    assert lab.OUT_KEEP <= lab.BOARD_TTL, "a check is never kept longer than the board it was made from"
