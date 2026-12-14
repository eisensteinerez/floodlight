"""The games a player missed (W2, Dec 13 2026). ESPN's game log leaves out the games a player did not play, so the Lab's
chart could never draw a DNP. lab.player now joins the team's ESPN schedule (finished games, this season, current team
from the player record) and lists the games with no game-log row under "missed" (v: None, dnp: True, a reason only when
one is known). "games" is unchanged; with no team id or no schedule the answer is as it was ("missed": [],
"missedChecked": False).

The network is blocked here: the schedule is a fixture shaped like ESPN's /teams/{id}/schedule answer, served by
tests/perf/lab_player_latency.py's fake upstream. Run: python3 -m pytest -q tests/test_lab_missed.py"""
import datetime as dt
import os
import sys
import time

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.join(HERE, "perf"))
import discord_bot as bot  # noqa: E402
import lab  # noqa: E402
import lab_player_latency as LP  # noqa: E402

TEAM = "19"   # Orlando, as in the fake's game log
UTC = dt.timezone.utc


def ev(eid, date, opp="PHI", home=True, us=110, them=100, state="post", name="STATUS_FINAL", season="Regular Season"):
    """One event as ESPN's team schedule lists it."""
    done = name == "STATUS_FINAL"
    sc = (lambda v: {"value": float(v), "displayValue": str(v)}) if done else (lambda v: None)
    return {"id": eid, "date": date, "seasonType": {"name": season},
            "competitions": [{"status": {"type": {"name": name, "state": state, "completed": done, "description": name.replace("STATUS_", "").title()}},
                              "competitors": [{"id": TEAM, "homeAway": "home" if home else "away", "score": sc(us), "team": {"id": TEAM, "abbreviation": "ORL"}},
                                              {"id": "20", "homeAway": "away" if home else "home", "score": sc(them),
                                               "team": {"id": "20", "abbreviation": opp, "displayName": f"{opp} Team"}}]}]}


def schedule():
    """The fake's player played ids 2027000-2027019 on Nov 1-20 2026 (00:30Z). Around them: a game before his first
    one for this team (a trade: not his to miss), two games he missed in between, one postponed, two after his last
    game (he is listed Out now), and one still to come."""
    played = [ev(f"2027{i:03d}", f"2026-11-{i + 1:02d}T00:30Z") for i in range(20)]
    return {"events": [ev("T0", "2026-10-25T23:00Z", opp="BOS")] + played + [
        ev("M1", "2026-11-05T23:00Z", opp="NYK", home=False, us=99, them=104),
        ev("M2", "2026-11-12T23:00Z", opp="MIA"),
        ev("P1", "2026-11-14T23:00Z", opp="ATL", state="post", name="STATUS_POSTPONED"),
        ev("A1", "2026-11-22T23:00Z", opp="CHI", us=101, them=106),
        ev("A2", "2026-11-24T23:00Z", opp="DET", home=False),
        ev("F1", "2027-01-30T23:00Z", opp="CLE", state="pre", name="STATUS_SCHEDULED"),
    ]}


REC = {"fid": "nba:" + LP.PID, "sport": "nba", "pid": LP.PID, "name": "Desmond Bane", "teamId": TEAM, "teamAbbr": "ORL", "teamName": "Orlando Magic",
       "pos": "G", "active": False, "injury": "Out"}


@pytest.fixture()
def fake(monkeypatch):
    f, keep = LP.install(0.02)
    LP.cold()
    f.sched = schedule()
    real = f._answer

    def answer(url):
        if f"/teams/{TEAM}/schedule?season=" in url:
            time.sleep(f.slow.get(url, 0) * f.scale)
            if isinstance(f.sched, Exception):
                raise f.sched
            return f.sched
        return real(url)
    f._answer = answer
    yield f
    LP.uninstall(keep)
    LP.cold()
    time.sleep(0.05)


def with_record(monkeypatch, rec=REC):
    """The player record (players.py) knows the player's team: what the schedule join needs."""
    import players
    monkeypatch.setattr(players, "get", lambda fid, fetch_missing=True: dict(rec, fid=fid) if rec else None)
    monkeypatch.setattr(lab.players, "view", lambda r: None)


def ask(**q):
    st, d = lab.handle("player", {"sport": "nba", "name": "Desmond Bane", "stat": "reb", **q}, signed_in=True)
    assert st == 200, d
    return d


# ---------- the pure parts ----------
def test_schedule_keeps_finished_and_called_off_games_only():
    g = lab._sched_games(schedule(), TEAM)
    ids = [x["id"] for x in g]
    assert "F1" not in ids, "a game still to come is nobody's missed game"
    p1 = next(x for x in g if x["id"] == "P1")
    assert p1["status"] == "postponed" and p1["res"] == "" and p1["score"] == ""
    m1 = next(x for x in g if x["id"] == "M1")
    assert (m1["status"], m1["res"], m1["score"], m1["home"], m1["oppAbbr"]) == ("final", "L", "99-104", False, "NYK")


def test_missed_starts_at_the_first_game_for_this_team_and_reasons_only_what_is_known():
    games = [{"id": f"2027{i:03d}", "date": dt.datetime(2026, 11, i + 1, 0, 30, tzinfo=UTC)} for i in range(20)]
    m = lab._missed(games, lab._sched_games(schedule(), TEAM), injury="Out")
    ids = [x["id"] for x in m]
    assert ids == ["A2", "A1", "P1", "M2", "M1"], "newest first, the pre-trade game left out: %s" % ids
    by = {x["id"]: x for x in m}
    assert all(x["v"] is None and x["min"] is None for x in m), "a missed game has no value, never a zero"
    assert by["M1"]["dnp"] is True and by["M1"]["reason"] == "", "a game in the middle of his run: no reason is known"
    assert by["A1"]["reason"] == "Roster status now: Out", "after his last game the roster status can explain it, worded as today's"
    assert by["P1"]["dnp"] is False and by["P1"]["status"] == "postponed" and by["P1"]["reason"] == "Postponed", "a called-off game is not a DNP"
    assert set(by["M1"]) >= {"id", "date", "opp", "oppAbbr", "home", "comp", "res", "score", "min", "v"}, "shaped like a games entry"


def test_no_game_on_the_schedule_means_nothing_is_said():
    games = [{"id": "elsewhere", "date": dt.datetime(2026, 11, 1, tzinfo=UTC)}]
    assert lab._missed(games, lab._sched_games(schedule(), TEAM)) == []


# ---------- the player answer ----------
def test_the_answer_lists_missed_games_and_leaves_games_alone(fake, monkeypatch):
    with_record(monkeypatch)
    d = ask()
    assert d["missedChecked"] is True
    assert [x["id"] for x in d["missed"]] == ["A2", "A1", "P1", "M2", "M1"]
    assert all(x["v"] is None for x in d["missed"])
    assert all(isinstance(g["v"], dict) and g["v"] for g in d["games"]), "every games entry still has its stats"
    assert not ({g["id"] for g in d["games"]} & {x["id"] for x in d["missed"]})
    assert len(d["games"]) == 160 and d["partial"] == [], "the rest of the answer is as before"
    assert sum("/schedule?season=" in u for u in fake.calls) == 1, "one schedule read"


def test_no_team_id_no_schedule_read(fake, monkeypatch):
    with_record(monkeypatch, dict(REC, teamId=""))
    d = ask()
    assert d["missed"] == [] and d["missedChecked"] is False
    assert not any("/schedule" in u for u in fake.calls)


def test_a_failed_schedule_read_costs_only_the_missed_games(fake, monkeypatch):
    with_record(monkeypatch)
    fake.sched = RuntimeError("ESPN 503")
    d = ask()
    assert d["missed"] == [] and d["missedChecked"] is False
    assert len(d["games"]) == 160 and d["partial"] == []


def test_fast_mode_never_waits_for_the_schedule(fake, monkeypatch):
    with_record(monkeypatch)
    fake.slow[f"{bot.ESPN}/basketball/nba/teams/{TEAM}/schedule?season={bot.cur_season('nba')}"] = 50   # x 0.02 = 1 s
    t0 = time.time()
    d = ask(fast="1")
    assert d["missedChecked"] is False and d["missed"] == []
    assert time.time() - t0 < 0.9, "the answer did not wait for a slow schedule"
