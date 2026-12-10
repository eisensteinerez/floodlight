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
    monkeypatch.setattr(labtrends, "_P", {"read": {}, "busy": set(), "failed": {}, "asked": {}, "locks": {}, "lock": __import__("threading").Lock()})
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


def test_no_open_lines_falls_back_to_the_last_slate(monkeypatch):
    """Before lines post: the most recent slate in the market record, labelled with its date, never an empty pool."""
    players = {"Anthony Edwards": {"name": "Anthony Edwards", "fid": "", "team": "", "teamAbbr": "MIN", "photo": "", "games": [_game(i, 24 + i % 3) for i in range(10)]}}
    _setup(monkeypatch, [], players)
    y = NOW - 86400
    day = markets.day_key(y)
    recs = [{"sport": "nba", "player": "Anthony Edwards", "stat": "pts", "provider": "prizepicks", "kind": "standard", "line": 26.5, "closingLine": 25.5,
             "team": "MIN", "oppAbbr": "DEN", "start": y, "eventDay": day},
            {"sport": "nba", "player": "Anthony Edwards", "stat": "pts", "provider": "sleeper", "line": 24.5, "closingLine": 24.5,
             "team": "MIN", "oppAbbr": "DEN", "start": y, "eventDay": day},
            {"sport": "nba", "player": "Old Slate", "stat": "pts", "provider": "prizepicks", "line": 9.5, "closingLine": 9.5,
             "team": "MIN", "oppAbbr": "DEN", "start": y - 86400 * 3, "eventDay": markets.day_key(y - 86400 * 3)}]
    monkeypatch.setattr(markets, "snapshot", lambda sport=None, status=None: recs)
    out = labtrends.pool("nba")
    assert out["slate"] == day
    p = out["players"][0]
    assert p["name"] == "Anthony Edwards" and p["opp"] == "DEN"
    ln = p["lines"][0]
    assert ln["line"] == 25.5 and ln["slate"] is True and ln["open"] is False, "the closing PrizePicks line of that day"
    assert ln["books"] == ["prizepicks", "sleeper"]


def test_pool_carries_the_market_chance_and_each_stats_prior(monkeypatch):
    """Edge on the Lab pages = the shrunk hit rate minus the market's chance: the pool carries both inputs, nothing new."""
    start = dt.datetime.fromtimestamp(NOW + 3 * 3600, dt.timezone.utc).isoformat()
    lines = [{"player": "Anthony Edwards", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 25.5, "book": "prizepicks", "kind": "standard", "start": start},
             {"player": "Anthony Edwards", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 25.5, "book": "fanduel", "pOver": .52, "start": start},
             {"player": "Anthony Edwards", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 25.5, "book": "draftkings", "pOver": .48, "start": start},
             {"player": "Anthony Edwards", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 26.5, "book": "betmgm", "pOver": .30, "start": start},
             {"player": "Julius Randle", "team": "MIN", "opp": "MEM", "stat": "Points", "line": 19.5, "book": "prizepicks", "start": start}]
    games = [_game(i, 20 + i) for i in range(8)]
    players = {"Anthony Edwards": {"name": "Anthony Edwards", "fid": "", "team": "", "teamAbbr": "MIN", "photo": "", "games": games},
               "Julius Randle": {"name": "Julius Randle", "fid": "", "team": "", "teamAbbr": "MIN", "photo": "", "games": games}}
    _setup(monkeypatch, lines, players)
    out = labtrends.pool("nba")
    by = {p["name"]: p["lines"][0] for p in out["players"]}
    assert by["Anthony Edwards"]["pOver"] == 0.5, "books at the exact line, averaged; the 26.5 price is left out"
    assert by["Julius Randle"]["pOver"] is None, "no book priced it: no market chance, never a guess"
    pr = out["prior"]["pts"]
    assert pr["fitted"] is True and pr["k"] > 0 and 0 < pr["over"] < 1 and 0 < pr["under"] < 1
    assert set(out["prior"]) == set(out["cols"])


def _fresh_store(monkeypatch, builds, at=None):
    import threading
    monkeypatch.setattr(labtrends, "_P", {"read": {}, "busy": set(), "failed": {}, "asked": {}, "locks": {}, "lock": threading.Lock()})

    def build(sport, budget=None):
        builds.append(sport)
        time.sleep(0.05)
        return {"sport": sport, "at": int(time.time()), "players": [], "n": len(builds)}
    monkeypatch.setattr(labtrends, "build", build)


def test_pool_is_cached_first(monkeypatch):
    """Live review of v1.110: an old answer comes back at once while one fresh read runs behind it; started lines close."""
    builds = []
    _fresh_store(monkeypatch, builds)
    now = time.time()
    labtrends._P["read"]["nba"] = {"sport": "nba", "at": int(now) - 1200, "n": 0, "players": [
        {"name": "A", "lines": [{"k": "pts", "open": True, "start": int(now) - 60}, {"k": "reb", "open": True, "start": int(now) + 3600}]}]}
    d = labtrends.pool("nba")
    assert d["n"] == 0 and d["stale"] is True, "the kept answer, without waiting"
    a, b = d["players"][0]["lines"]
    assert a["open"] is False and a["why"] == "Started since this was read" and b["open"] is True
    assert labtrends._P["read"]["nba"]["players"][0]["lines"][0]["open"] is True, "the kept copy itself is not changed"
    for _ in range(100):
        if labtrends._P["read"]["nba"]["n"] == 1:
            break
        time.sleep(0.02)
    assert builds == ["nba"] and labtrends.pool("nba")["n"] == 1 and "stale" not in labtrends.pool("nba")


def test_pool_one_read_at_a_time_and_too_old_is_read_now(monkeypatch):
    import threading
    builds = []
    _fresh_store(monkeypatch, builds)
    labtrends._P["read"]["nhl"] = {"sport": "nhl", "at": int(time.time()) - 7 * 3600, "n": 0, "players": []}
    out = []
    ts = [threading.Thread(target=lambda: out.append(labtrends.pool("nhl"))) for _ in range(4)]
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    assert builds == ["nhl"] and {d["n"] for d in out} == {1}, "four visitors, one read"


def test_pool_survives_a_restart(monkeypatch, tmp_path):
    builds = []
    _fresh_store(monkeypatch, builds)
    monkeypatch.setattr(labtrends, "POOL_FILE", tmp_path / "lab-pools.json")
    labtrends.pool("nfl")
    _fresh_store(monkeypatch, builds)
    labtrends.load()
    assert labtrends.pool("nfl")["n"] == 1 and builds == ["nfl"], "read back from disk, not built again"
    assert "nfl" in labtrends._P["asked"]


def test_a_failed_background_read_keeps_the_old_answer_and_waits_a_minute(monkeypatch):
    builds = []
    _fresh_store(monkeypatch, builds)
    monkeypatch.setattr(labtrends, "build", lambda sport: builds.append(sport) or (_ for _ in ()).throw(RuntimeError("ESPN down")))
    labtrends._P["read"]["nba"] = {"sport": "nba", "at": int(time.time()) - 1200, "n": 0, "players": []}
    assert labtrends.pool("nba")["n"] == 0
    for _ in range(100):
        if "nba" in labtrends._P["failed"]:
            break
        time.sleep(0.02)
    assert labtrends.pool("nba")["n"] == 0 and builds == ["nba"], "not tried again within a minute"


def _one(monkeypatch, opp="MEM", n=8):
    start = dt.datetime.fromtimestamp(NOW + 3 * 3600, dt.timezone.utc).isoformat()
    lines = [{"player": "Anthony Edwards", "team": "MIN", "opp": opp, "stat": "Points", "line": 25.5, "book": "prizepicks", "kind": "standard", "start": start}]
    players = {"Anthony Edwards": {"name": "Anthony Edwards", "fid": "", "team": "", "teamAbbr": "MIN", "photo": "", "games": [_game(i, 20 + i) for i in range(n)]}}
    _setup(monkeypatch, lines, players)
    return lines, players


def test_tonights_opponent_comes_from_the_schedule_when_the_book_leaves_it_out(monkeypatch):
    _one(monkeypatch, opp="")
    p = labtrends.pool("nba")["players"][0]
    assert p["opp"] == "MEM", "the event the market service matched names the opponent"


def test_a_cold_read_answers_within_the_budget_and_says_how_many_players_it_holds(monkeypatch):
    lines, players = _one(monkeypatch)
    lines.append(dict(lines[0], player="Slow Player"))
    players["Slow Player"] = dict(players["Anthony Edwards"], name="Slow Player")
    real = bot.load_player
    monkeypatch.setattr(bot, "load_player", lambda sport, name, team=None: (time.sleep(1.5), real(sport, name, team))[1] if name == "Slow Player" else real(sport, name, team))
    monkeypatch.setattr(labtrends, "BUDGET", 0.5)
    behind = []
    monkeypatch.setattr(labtrends, "_behind", lambda sport, now: behind.append(sport))
    t0 = time.time()
    d = labtrends.pool("nba")
    assert time.time() - t0 < 1.4, "the visitor did not wait for the slow player"
    assert [p["name"] for p in d["players"]] == ["Anthony Edwards"] and d["partial"] == {"read": 1, "of": 2}
    assert behind == ["nba"], "the full read starts behind the partial answer"
    assert labtrends.pool("nba") is d and behind == ["nba", "nba"], "a partial answer keeps asking for the full read"
    time.sleep(1.2)
    full = labtrends.build("nba")
    assert sorted(p["name"] for p in full["players"]) == ["Anthony Edwards", "Slow Player"] and "partial" not in full


def _ev(i, start, a, b, status="scheduled"):
    t = lambda ab, home: {"id": ab, "abbr": ab, "name": ab, "names": {ab.lower()}, "home": home}
    return {"id": f"x{i}", "start": start, "status": status, "league": "nba", "teams": [t(a, True), t(b, False)]}


def test_each_team_s_next_game_comes_from_the_schedule(monkeypatch):
    evs = [_ev(1, NOW - 86400, "BOS", "NYK", "final"),            # yesterday's game is over: not "next"
           _ev(2, NOW + 2 * 86400, "BOS", "MIA"),                # Boston's next game, at home
           _ev(3, NOW + 5 * 86400, "MIA", "BOS"),                # a later one doesn't replace it
           _ev(4, NOW - 3600, "LAL", "DEN", "live"),             # a game under way counts
           _ev(5, NOW + 86400, "PHX", "SAC", "postponed")]       # a postponed game is not a next game
    nx = labtrends._next("nba", {"schedule": {"ok": True, "events": evs}}, now=NOW)
    assert nx["BOS"] == {"start": int(NOW + 2 * 86400), "opp": "MIA", "home": True}
    assert nx["MIA"]["opp"] == "BOS" and nx["MIA"]["home"] is False
    assert nx["DEN"]["opp"] == "LAL" and "NYK" not in nx and "PHX" not in nx
    assert labtrends._next("nba", {"schedule": None}) == {}, "no schedule: nothing is made up"
    _one(monkeypatch)
    out = labtrends.pool("nba")
    assert out["next"]["MIN"]["opp"] == "MEM" and out["next"]["MEM"]["home"] is False, "the pool carries it"


def test_a_line_the_service_matched_to_no_game_takes_the_team_s_game_today_from_the_schedule(monkeypatch):
    _one(monkeypatch, opp="")
    monkeypatch.setattr(markets, "find_event", lambda names, events, start, now: (None, None, None))
    p = labtrends.pool("nba")["players"][0]
    assert p["opp"] == "MEM", "Minnesota's game today on the schedule names the opponent"
