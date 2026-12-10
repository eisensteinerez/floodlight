"""PrizePicks refusals (live review, Dec 9: every sport's PrizePicks read answered 429 or 403 and was asked again on every
board read). After a 429 or 403 no sport asks PrizePicks again for a while (its Retry-After, at least 10 minutes for 429
and 30 for 403, at most an hour); the board falls back to the last good lines meanwhile (tests/test_dfs_last_good.py).
Run: python3 -m pytest tests/test_dfs_rest.py"""
import email.message
import os
import sys
import urllib.error

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import dfs  # noqa: E402


def refused(code, retry=None):
    h = email.message.Message()
    if retry is not None:
        h["Retry-After"] = str(retry)
    return urllib.error.HTTPError("https://api.prizepicks.com/projections", code, "refused", h, None)


@pytest.fixture
def pp(monkeypatch):
    calls, clock = [], {"t": 1_000_000.0}
    monkeypatch.setattr(dfs.time, "time", lambda: clock["t"])
    dfs.PP.update(until=0, code=0, since=0)
    answer = {"err": None}

    def get(url, ttl, headers=None):
        calls.append(url)
        if answer["err"]:
            raise answer["err"]
        return {"data": [], "included": []}
    monkeypatch.setattr(dfs, "_get", get)
    yield calls, clock, answer
    dfs.PP.update(until=0, code=0, since=0)


@pytest.mark.parametrize("code,rest", [(429, 600), (403, 1800)])
def test_a_refusal_stops_every_sport_reading_prizepicks_for_a_while(pp, code, rest):
    calls, clock, answer = pp
    answer["err"] = refused(code)
    with pytest.raises(urllib.error.HTTPError):
        dfs.prizepicks("nba")
    for s in ("nfl", "nhl", "nba", "soccer"):
        with pytest.raises(dfs.Resting, match=f"HTTP {code}"):
            dfs.prizepicks(s)
    assert len(calls) == 1
    answer["err"] = None
    clock["t"] += rest - 5
    with pytest.raises(dfs.Resting):
        dfs.prizepicks("nhl")
    clock["t"] += 10
    assert dfs.prizepicks("nhl") == [] and len(calls) == 2


def test_retry_after_is_honoured_up_to_an_hour(pp):
    calls, clock, answer = pp
    answer["err"] = refused(429, retry=7200)
    with pytest.raises(urllib.error.HTTPError):
        dfs.prizepicks("nba")
    assert dfs.PP["until"] - clock["t"] == 3600


def test_other_failures_do_not_rest(pp):
    calls, clock, answer = pp
    answer["err"] = refused(500)
    for _ in range(3):
        with pytest.raises(urllib.error.HTTPError):
            dfs.prizepicks("nba")
    assert len(calls) == 3


def test_while_resting_the_board_gets_the_last_good_lines(pp, tmp_path):
    from pathlib import Path
    calls, clock, answer = pp
    keep_sl = dfs.sleeper
    dfs.LAST.update(file=Path(tmp_path) / "dfs-last.json", data={"prizepicks:nba": {"at": int(clock["t"]) - 60, "lines": [{"book": "prizepicks", "player": "A", "line": 20.5, "start": None}]}}, saved=0)
    dfs.sleeper = lambda s: []
    try:
        dfs.PP.update(until=clock["t"] + 600, code=429)
        v = dfs.lines("nba")
        assert "Resting" in v["errors"]["prizepicks"] and [x["player"] for x in v["lines"]] == ["A"] and not calls
    finally:
        dfs.sleeper = keep_sl


def test_a_run_of_403s_is_a_block_and_one_good_read_ends_it(pp):
    """Live review of v1.110: PrizePicks refuses this server with 403 on every read. blocked() dates the run from its first
    refusal (rests in between don't reset it); a 429 is a busy minute, not a block; a good read clears it."""
    calls, clock, answer = pp
    answer["err"] = refused(403)
    with pytest.raises(urllib.error.HTTPError):
        dfs.prizepicks("nba")
    first = clock["t"]
    assert dfs.blocked() == first
    clock["t"] += 1801
    with pytest.raises(urllib.error.HTTPError):
        dfs.prizepicks("nba")
    assert dfs.blocked() == first, "still the same run"
    clock["t"] += 1801
    answer["err"] = None
    assert dfs.prizepicks("nba") == [] and dfs.blocked() == 0
    answer["err"] = refused(429)
    with pytest.raises(urllib.error.HTTPError):
        dfs.prizepicks("nba")
    assert dfs.blocked() == 0


def test_the_pages_fall_back_to_sleeper_quietly(monkeypatch):
    import discord_bot as bot
    import lab

    class D:
        since = 1_000_000

        def blocked(self):
            return self.since
    d = D()
    monkeypatch.setitem(bot.D, "dfs", d)
    errs = {"prizepicks": "Resting: PrizePicks refused our reads (HTTP 403)"}
    provs = {"prizepicks": {"ok": False, "at": None, "error": "x"}, "sleeper": {"ok": True, "at": 5, "error": ""}}
    e, p, fb = lab.fallback(errs, provs)
    assert e == {} and list(p) == ["sleeper"] and fb == {"from": "prizepicks", "to": "sleeper", "since": 1_000_000}
    assert errs and "prizepicks" in provs, "the inputs (the market record's own) are not changed"
    # Sleeper down too: both refusals stay, so the page says nothing is answering
    e, p, fb = lab.fallback(dict(errs, sleeper="URLError"), provs)
    assert set(e) == {"prizepicks", "sleeper"} and fb is None
    # not a block (a 429 or a timeout): the warning stays
    d.since = 0
    e, p, fb = lab.fallback(errs, provs)
    assert e == errs and fb is None
