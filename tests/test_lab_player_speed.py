"""The Lab's player lookup, fast and honest (Lab speed review, Dec 12 2026: Desmond Bane took 10.8 s cold, every
upstream read in turn; soccer players failed with "A data source didn't answer"; the header said "##3 · G").

The fake upstream is tests/perf/lab_player_latency.py's, with every wait x SCALE: serial, a cold lookup costs
10.4 s x SCALE. Run: python3 -m pytest tests/test_lab_player_speed.py"""
import io
import os
import sys
import threading
import time
import urllib.error

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.join(HERE, "perf"))
import discord_bot as bot  # noqa: E402
import lab  # noqa: E402
import upstream  # noqa: E402
import lab_player_latency as LP  # noqa: E402

SCALE = 0.2
SERIAL = sum((LP.LAT["search"], 4 * LP.LAT["gamelog"], LP.LAT["athlete"], LP.LAT["dfs"], LP.LAT["check"])) * SCALE   # 2.08 s


@pytest.fixture()
def fake():
    f, keep = LP.install(SCALE)
    LP.cold()
    yield f
    LP.uninstall(keep)
    LP.cold()
    time.sleep(0.05)


def ask(**q):
    t0 = time.time()
    st, d = lab.handle("player", {"sport": "nba", "name": "Desmond Bane", "stat": "reb", **q}, signed_in=True)
    return time.time() - t0, st, d


def wait_for(cond, s=3.0):
    t0 = time.time()
    while time.time() - t0 < s:
        if cond():
            return True
        time.sleep(0.02)
    return False


# ---------- speed ----------
def test_a_cold_lookup_costs_the_slowest_chain_not_the_sum(fake):
    took, st, d = ask()
    assert st == 200 and len(d["games"]) == 160 and d["deep"] is True and d["partial"] == [] and len(d["lines"]) == 1
    # search, then the games and the older seasons side by side; the lines (2.0 + 1.0) alongside: about 3.0 x SCALE
    assert took < 0.55 * SERIAL, f"{took:.2f}s for a cold lookup, {SERIAL:.2f}s if every read ran in turn"
    assert len(fake.calls) == len(set(fake.calls)) == 8   # every read once


def test_two_people_opening_the_same_player_share_one_read(fake):
    out = []
    ts = [threading.Thread(target=lambda: out.append(ask())) for _ in range(3)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert [o[1] for o in out] == [200, 200, 200] and all(len(o[2]["games"]) == 160 for o in out)
    assert sorted(fake.calls) == sorted(set(fake.calls)) and len(fake.calls) == 8, fake.calls


def test_fast_answers_before_the_older_seasons_and_says_so(fake, monkeypatch):
    monkeypatch.setitem(LP.LAT, "gamelog", 1.5)
    slow_old = {"n": 0}
    real = fake._read

    def read(url):   # the two older seasons are slow today
        if "season=" in url and int(url.rsplit("season=", 1)[1]) <= bot.cur_season("nba") - 2:
            slow_old["n"] += 1
            time.sleep(3.0 * SCALE)
        return real(url)
    fake._read = read
    took, st, d = ask(fast="1")
    assert st == 200 and d["mode"] == "fast" and d["partial"] == ["deep"] and d["deep"] is False
    assert d["missing"] == {"deep": "Older seasons are still loading."}
    assert len(d["games"]) == 80 and isinstance(d["at"], int) and d["lines"]
    assert took < 0.9, took
    # the older seasons kept reading behind the answer: deep=1 (or the default) has them, without reading them again
    assert wait_for(lambda: lab._DEEP.peek(("nba", LP.PID)) is not None)
    took2, st2, d2 = ask(deep="1")
    assert st2 == 200 and d2["deep"] is True and d2["partial"] == [] and len(d2["games"]) == 160 and took2 < 0.1
    assert slow_old["n"] == 2


def test_fast_includes_the_older_seasons_when_they_are_kept(fake):
    ask()
    took, st, d = ask(fast="1")
    assert d["deep"] is True and len(d["games"]) == 160 and d["partial"] == [] and took < 0.05


# ---------- kept answers ----------
def test_a_kept_answer_comes_back_at_once_with_its_own_time_and_is_read_again_behind_it(fake):
    _, _, first = ask()
    key = ("nba", bot.norm("Desmond Bane"), "")
    at, p = lab._PLAYERS.peek(key)
    old = at - 400   # older than PLAYER_FRESH, younger than PLAYER_KEEP
    lab._PLAYERS.put(key, old, p)
    with bot._lock:   # the bot's own copies are as old
        for k, (t, v) in list(bot._cache.items()):
            bot._cache[k] = (t - 400, v)
    for k, (t, v) in list(fake.kept.items()):
        fake.kept[k] = (t - 1000, v)
    fake.calls.clear()
    took, st, d = ask()
    assert took < 0.05 and d["at"] == int(old) and d["refreshing"] is True and len(d["games"]) == 160
    # one fresh read ran behind the answer: this season and last again, not the finished older seasons
    assert wait_for(lambda: lab._PLAYERS.peek(key)[0] > old + 300)
    assert not any("season=%d" % (bot.cur_season("nba") - 2) in c for c in fake.calls)
    _, _, d2 = ask()
    assert d2["refreshing"] is False and d2["at"] > d["at"]


def test_an_answer_older_than_keep_is_read_again_before_answering(fake):
    ask()
    key = ("nba", bot.norm("Desmond Bane"), "")
    at, p = lab._PLAYERS.peek(key)
    lab._PLAYERS.put(key, at - lab.PLAYER_KEEP - 5, p)
    with bot._lock:
        bot._cache.clear()
    fake.kept.clear()
    took, st, d = ask()
    assert d["refreshing"] is False and d["at"] >= int(at) and took > 0.3


def test_a_failed_read_is_not_kept(fake):
    keep = fake._read

    def down(url):
        raise urllib.error.URLError("no route")
    fake._read = down
    took, st, d = ask()
    assert st in (404, 502, 503)
    fake._read = keep
    took, st, d = ask()
    assert st == 200 and len(d["games"]) == 160


# ---------- one slow provider doesn't fail the page ----------
def test_slow_lines_leave_the_games_and_say_lines_are_missing(fake, monkeypatch):
    monkeypatch.setattr(lab, "LINES_GRACE", 0.15)
    monkeypatch.setitem(LP.LAT, "check", 8.0)   # the market checks hang
    took, st, d = ask(fast="1")
    assert st == 200 and d["lines"] == [] and "lines" in d["partial"] and d["missing"]["lines"]
    assert len(d["games"]) >= 80 and d["linesAt"] is None
    assert took < 0.7 + 0.15 + 0.2, took


def test_failed_lines_leave_the_games(fake, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("PrizePicks 403")
    monkeypatch.setattr(lab.markets, "check_lines", boom)
    took, st, d = ask()
    assert st == 200 and d["lines"] == [] and d["partial"] == ["lines"] and len(d["games"]) == 160


def test_slow_extras_leave_the_header_without_crest(fake, monkeypatch):
    monkeypatch.setattr(lab, "EXTRAS_WAIT", 0.1)
    real = bot.load_player

    def bare(s, n, t=None):   # an older answer shape: no position, crest or jersey from load_player
        p = real(s, n, t)
        return {k: v for k, v in p.items() if k not in ("pos", "crest", "num")}
    monkeypatch.setattr(bot, "load_player", bare)
    monkeypatch.setattr(lab, "_extras", lambda s, p, n: (time.sleep(1), {"pos": "G"})[1])
    took, st, d = ask()
    assert st == 200 and "extras" in d["partial"] and d["pos"] == "" and took < 1.0


# ---------- the header ----------
def test_position_has_one_hash():
    assert lab.pos_label("#3", "G") == "#3 · G"
    assert lab.pos_label("3", "G") == "#3 · G"
    assert lab.pos_label(" ##22 ", "") == "#22"
    assert lab.pos_label("", "SG") == "SG" and lab.pos_label(None, None) == ""


def test_the_answer_header_reads_one_hash(fake):
    _, st, d = ask()
    assert d["pos"] == "#3 · G" and "orl.png" in d["crest"]


# ---------- soccer ----------
@pytest.mark.parametrize("exc,reason", [
    (urllib.error.HTTPError("https://www.fotmob.com/api/data/playerData?id=1", 401, "Unauthorized", {}, io.BytesIO(b"")), "refused"),
    (TimeoutError("timed out"), "timeout"),
    (AttributeError("'str' object has no attribute 'get'"), "unreadable"),
])
def test_soccer_says_which_source_failed_and_how(monkeypatch, exc, reason):
    lab.reset()
    monkeypatch.setitem(bot.D, "fm_player", lambda pid, name, club: (_ for _ in ()).throw(exc))
    monkeypatch.setitem(bot.D, "dfs", LP.Fake(0))
    with bot._lock:
        bot._cache.clear()
    st, d = lab.handle("player", {"sport": "soccer", "name": "Bukayo Saka"}, signed_in=True)
    assert st == 503 and d["source"] == "FotMob" and d["reason"] == reason and "FotMob" in d["error"] and d["retryAfter"] > 0
    assert "A data source didn't answer" not in d["error"]


def test_a_refused_fotmob_says_when_to_come_back(monkeypatch):
    import relay
    lab.reset()
    monkeypatch.setitem(bot.D, "fm_player", lambda pid, name, club: (_ for _ in ()).throw(relay.Refused("FotMob refused our requests (HTTP 401)", 1500)))
    monkeypatch.setitem(bot.D, "dfs", LP.Fake(0))
    with bot._lock:
        bot._cache.clear()
    st, d = lab.handle("player", {"sport": "soccer", "name": "Erling Haaland"}, signed_in=True)
    assert st == 503 and d["retryAfter"] == 1500 and "about 25 minutes" in d["error"]


def test_soccer_position_comes_from_fotmobs_primary_position(monkeypatch):
    lab.reset()
    rec = [{"id": 4000 + i, "utc": f"2026-12-{10 - i:02d}T15:00:00Z", "league": "Premier League", "opponent": "Arsenal", "home": i % 2 == 0,
            "score": [2, None] if i == 3 else [2, 1], "minutes": 90, "goals": 1, "assists": 0, "rating": "7.5", "played": True} for i in range(6)]
    monkeypatch.setitem(bot.D, "fm_player", lambda pid, name, club: {"id": 737066, "name": "Erling Haaland", "team": {"id": 8456, "name": "Manchester City"},
                                                                     "recent": rec, "primaryPosition": "Striker", "photo": ""})
    monkeypatch.setitem(bot.D, "fm_matchstats", lambda mid=None: {"players": []})
    monkeypatch.setitem(bot.D, "dfs", LP.Fake(0))
    with bot._lock:
        bot._cache.clear()
    st, d = lab.handle("player", {"sport": "soccer", "name": "Erling Haaland"}, signed_in=True)
    assert st == 200 and d["pos"] == "Striker" and "8456" in d["crest"] and len(d["games"]) == 6
    assert next(g for g in d["games"] if g["id"] == "4003")["res"] == ""   # a half-blank score: no result, no crash


# ---------- warming ----------
def test_warm_answers_at_once_and_the_click_after_is_kept(fake):
    t0 = time.time()
    st, d = lab.handle("player", {"sport": "nba", "name": "Desmond Bane", "warm": "1"}, signed_in=True)
    assert st == 202 and d == {"warm": False, "at": None} and time.time() - t0 < 0.05
    key = ("nba", bot.norm("Desmond Bane"), "")
    assert wait_for(lambda: lab._PLAYERS.peek(key) is not None and lab._DEEP.peek(("nba", LP.PID)) is not None)
    took, st, d = ask()
    assert st == 200 and took < 0.4 and len(d["games"]) == 160   # at most the lines' remaining wait
    st, d = lab.handle("player", {"sport": "nba", "name": "Desmond Bane", "warm": "1"}, signed_in=True)
    assert d["warm"] is True


# ---------- the bot's shared reads ----------
def test_memo_shares_one_read_between_callers_and_its_failure_too():
    calls = []

    def slow():
        calls.append(1)
        time.sleep(0.2)
        return 42
    key = ("t-memo", time.time())
    out = []
    ts = [threading.Thread(target=lambda: out.append(bot.memo(key, 60, slow))) for _ in range(4)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert out == [42] * 4 and len(calls) == 1

    def bad():
        calls.append(2)
        time.sleep(0.1)
        raise LookupError("nope")
    key, errs = ("t-memo-bad", time.time()), []

    def go():
        try:
            bot.memo(key, 60, bad)
        except LookupError as e:
            errs.append(str(e))
    ts = [threading.Thread(target=go) for _ in range(3)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert errs == ["nope"] * 3 and calls.count(2) == 1
    with bot._lock:
        assert key not in bot._cache   # a failure is not kept


def test_par_runs_at_once_and_counts_failures_as_the_callers():
    m = upstream.mark()
    t0 = time.time()

    def fail():
        upstream.record("ESPN", False, "timeout", None, 5, 0, "gamelog", "site.web.api.espn.com")
        return "x"
    out = bot.par(lambda: time.sleep(0.2) or 1, lambda: time.sleep(0.2) or 2, fail)
    assert out == [1, 2, "x"] and time.time() - t0 < 0.35
    bad = upstream.failed_since(m, this_thread=True)   # /research and grading still see a helper thread's failure
    assert bad and bad["provider"] == "ESPN" and bad["cls"] == "timeout"


def test_a_shared_read_hands_its_failures_to_the_callers_that_waited():
    key = ("t-adopt", time.time())

    def fail():
        upstream.record("ESPN", False, "http_5xx", 503, 5, 0, "gamelog", "site.web.api.espn.com")
        time.sleep(0.15)
        raise LookupError("no games")
    seen = []

    def go():
        m = upstream.mark()
        try:
            bot.memo(key, 60, fail)
        except LookupError:
            pass
        seen.append(upstream.failed_since(m, this_thread=True))
    ts = [threading.Thread(target=go) for _ in range(2)]
    ts[0].start()
    time.sleep(0.03)
    ts[1].start()
    [t.join() for t in ts]
    assert len(seen) == 2 and all(s and s["cls"] == "http_5xx" for s in seen)


def test_background_reads_leave_slots_for_people():
    """A warm-up holds at most BG_CAP of ESPN's slots, so a person's lookup starts at once."""
    upstream._gates.pop("ESPN", None)
    upstream._gates.pop("bg:ESPN", None)
    live, peak, lock = [0], [0], threading.Lock()

    def slow(req, *a, **kw):
        with lock:
            live[0] += 1
            peak[0] = max(peak[0], live[0])
        time.sleep(0.15)
        with lock:
            live[0] -= 1
        from test_upstream import resp
        return resp()

    def warm():
        with upstream.background():
            upstream.call(slow, "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/1/gamelog", timeout=5)
    ts = [threading.Thread(target=warm) for _ in range(6)]
    [t.start() for t in ts]
    time.sleep(0.05)
    assert peak[0] == upstream.BG_CAP["ESPN"]
    t0 = time.time()
    upstream.call(slow, "https://site.web.api.espn.com/apis/common/v3/search?query=x", timeout=5)
    assert time.time() - t0 < 0.25   # no queue behind the warm-up
    [t.join() for t in ts]


def test_season_ttls_follow_whether_the_season_is_finished():
    y = bot.cur_season("nba")
    assert bot.season_ttl("nba", y) == bot.SEASON_TTL
    assert bot.season_ttl("nba", y - 1) == bot.LAST_SEASON_TTL and bot.season_ttl("nba", y - 3) == bot.OLD_SEASON_TTL
    with bot.fresh(120):
        assert bot.season_ttl("nba", y) == 120 and bot.season_ttl("nba", y - 2) == bot.OLD_SEASON_TTL
