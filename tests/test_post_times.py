"""When lines usually post (markets.py post_times), for the Lab's "No lines posted yet" state (U8).
The first sighting of any line for a provider's game day is kept for 14 days; the median of those times, measured from
that day's midnight in New York, is what the page may say. Fewer than three game days, and it says nothing.
Run: python3 -m pytest tests/test_post_times.py"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))

import markets as M  # noqa: E402
from test_markets import NOW, H, fresh, row, run  # noqa: E402

D = 86400


def clean():
    fresh()
    M.S["posts"] = {}


def test_the_first_sighting_of_a_game_day_is_recorded_once_per_provider():
    clean()
    run([row()])                                   # Monday 12:00 PM ET, for Monday's game
    run([row(player="Saquon Barkley")], now=NOW + H)
    assert M.S["posts"] == {"nfl|prizepicks|2026-11-23": NOW, "nfl|sleeper|2026-11-23": NOW}


def test_the_median_first_post_time_over_the_last_14_days():
    clean()

    from zoneinfo import ZoneInfo
    at = lambda day, h, m=0: int(M.dt.datetime(*map(int, day.split("-")), h, m, tzinfo=ZoneInfo("America/New_York")).timestamp())
    for day, h, mi in (("2026-11-20", 10, 30), ("2026-11-21", 11, 0), ("2026-11-22", 11, 30)):
        M.S["posts"][f"nfl|prizepicks|{day}"] = at(day, h, mi)
    M.S["posts"]["nfl|sleeper|2026-11-22"] = at("2026-11-22", 9)                 # one day only: not enough to say anything
    M.S["posts"]["nfl|prizepicks|2026-11-01"] = at("2026-11-01", 2)              # older than 14 days: ignored
    M.S["posts"]["nba|prizepicks|2026-11-22"] = at("2026-11-22", 1)              # another sport
    assert M.post_times("nfl", NOW) == {"prizepicks": {"days": 3, "median": 11 * H}}
    # a line first seen the evening before its game day counts as a negative time
    M.S["posts"]["nfl|prizepicks|2026-11-23"] = at("2026-11-22", 20)
    M.S["posts"]["nfl|prizepicks|2026-11-19"] = at("2026-11-18", 21)
    assert M.post_times("nfl", NOW)["prizepicks"] == {"days": 5, "median": 10 * H + 1800}   # -4 h, -3 h, 10:30, 11:00, 11:30


def test_the_board_carries_the_post_times():
    clean()
    v = run([row()])
    assert v["posts"] == {}                         # one game day on record: nothing to say yet
