"""The research pool behind Trend Finder, Streaks and Matchups (labtrends.py). Run: python3 -m pytest tests/test_labtrends.py"""
import datetime as dt
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import discord_bot as bot  # noqa: E402
import lab  # noqa: E402
import labtrends  # noqa: E402
import markets  # noqa: E402

NOW = time.time()


def _game(i, pts, opp="BOS", home=True, res="W", mins=34):
    return {"id": f"g{i}", "date": dt.datetime.fromtimestamp(NOW - (i + 1) * 2 * 86400, dt.timezone.utc), "opp": opp, "oppAbbr": opp, "home": home,
            "res": res, "min": mins, "raw": {}, "_pts": pts}


def _setup(monkeypatch, lines, players, schedule=None):
    bot._cache.pop(("labpool", "nba"), None)
    monkeypatch.setattr(bot, "dfs_lines", lambda sport: {"lines": lines, "errors": {}, "fetched": NOW - 60})
    monkeypatch.setattr(bot, "load_player", lambda sport, name, team=None: players[name])
    monkeypatch.setattr(lab, "_deeper", lambda sport, p: p)
    # every stat reads the fake game's _pts, so the test doesn't depend on ESPN's box-score layout
    fake = {k: dict(v, get=(lambda g, k=k: g["_pts"] if k == "pts" else None)) for k, v in bot.STAT["nba"].items()}
    monkeypatch.setitem(bot.STAT, "nba", fake)
    ev = {"id": "e1", "start": NOW + 3 * 3600, "status": "scheduled", "league": "nba",
          "teams": [{"id": "1", "abbr": "MIN", "name": "Minnesota Timberwolves", "names": {"min", "minnesota timberwolves", "timberwolves"}, "home": True},
                    {"id": "2", "abbr": "MEM", "name": "Memphis Grizzlies", "names": {"mem", "memphis grizzlies", "grizzlies"}, "home": False}]}
    sched = schedule if schedule is not None else {"ok": True, "at": NOW, "events": [ev], "error": ""}
    monkeypatch.setattr(markets, "_schedule", lambda sport: sched)
    monkeypatch.setattr(markets, "_injuries", lambda sport: {"ok": True, "at": NOW, "players": {}})
    monkeypatch.setattr(markets, "find_event", lambda names, events, start, now: (ev, ev["teams"][0], ev["teams"][1]) if events else (None, None, None))


def test_pool_has_logs_lines_and_open_flags(monkeypatch):
    start = dt.datetime.fromtimestamp(NOW + 3 * 3600, dt.timezone.utc).isoformat()
    lines = [{"player": "Anthony Edwards", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 25.5, "book": "prizepicks", "kind": "standard", "start": start},
             {"player": "Anthony Edwards", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 26.5, "book": "sleeper", "start": start},
             {"player": "Few Games", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 10.5, "book": "prizepicks", "start": start}]
    players = {"Anthony Edwards": {"name": "Anthony Edwards", "fid": "", "team": "Minnesota Timberwolves", "teamAbbr": "MIN", "photo": "",
                                   "games": [_game(i, 20 + i, opp="MEM" if i % 3 == 0 else "BOS", home=i % 2 == 0, res="L" if i % 4 == 0 else "W") for i in range(12)]},
               "Few Games": {"name": "Few Games", "fid": "", "team": "", "teamAbbr": "MIN", "photo": "", "games": [_game(i, 5) for i in range(3)]}}
    _setup(monkeypatch, lines, players)
    out = labtrends.pool("nba")
    assert out["sport"] == "nba" and "pts" in out["cols"] and out["labels"]["pts"] == "Points"
    assert [p["name"] for p in out["players"]] == ["Anthony Edwards"], "a player with fewer than 5 games is left out"
    p = out["players"][0]
    assert p["team"] == "MIN" and p["opp"] == "MEM"
    assert len(p["g"]) == 12
    row = p["g"][0]
    i = out["cols"].index("pts")
    assert row[1] == "MEM" and row[2] == 1 and row[3] == "L" and row[4] == 34 and row[5 + i] == 20
    assert p["lines"][0]["k"] == "pts" and p["lines"][0]["line"] == 25.5, "PrizePicks' standard line is the main line"
    assert p["lines"][0]["books"] == ["prizepicks", "sleeper"]
    assert p["lines"][0]["open"] is True, p["lines"][0]
    # cached: a second call doesn't read the lines again
    monkeypatch.setattr(bot, "dfs_lines", lambda sport: (_ for _ in ()).throw(AssertionError("read again")))
    assert labtrends.pool("nba") is out


def test_no_schedule_means_not_open(monkeypatch):
    start = dt.datetime.fromtimestamp(NOW + 3 * 3600, dt.timezone.utc).isoformat()
    lines = [{"player": "Anthony Edwards", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 25.5, "book": "prizepicks", "start": start}]
    players = {"Anthony Edwards": {"name": "Anthony Edwards", "fid": "", "team": "", "teamAbbr": "MIN", "photo": "", "games": [_game(i, 30) for i in range(8)]}}
    _setup(monkeypatch, lines, players, schedule={"ok": False, "at": None, "events": [], "error": "down"})
    p = labtrends.pool("nba")["players"][0]
    assert p["lines"][0]["open"] is False and "schedule" in p["lines"][0]["why"]


def test_nothing_is_recorded_in_the_market_record(monkeypatch):
    start = dt.datetime.fromtimestamp(NOW + 3 * 3600, dt.timezone.utc).isoformat()
    lines = [{"player": "Anthony Edwards", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 25.5, "book": "prizepicks", "start": start, "mid": "pp1"}]
    players = {"Anthony Edwards": {"name": "Anthony Edwards", "fid": "", "team": "", "teamAbbr": "MIN", "photo": "", "games": [_game(i, 30) for i in range(8)]}}
    _setup(monkeypatch, lines, players)
    before = dict(markets.S["markets"])
    labtrends.pool("nba")
    assert markets.S["markets"] == before


def test_fights_have_no_pool():
    assert labtrends.pool("ufc")["players"] == []
    st, out = lab.handle("pool", {"sport": "boxing"}, signed_in=True)
    assert st == 200 and out["players"] == []
