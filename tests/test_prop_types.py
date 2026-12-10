"""/api/stats/props (recordstats.prop_types): each prop type's graded record for Lab and Predictions. Same counting
rules as the Track record, sample sizes always present, rates and units hidden under 25 graded, over and under apart,
and the unranked list the same as the board's (market.js UNRANKED). Run: python3 -m pytest tests/test_prop_types.py"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))

import recordstats as RS  # noqa: E402
from test_recordstats import DAY, NOW, prop  # noqa: E402


def test_types_counts_units_and_sides():
    ps = ([prop(i, "won" if i < 18 else "lost", market=0.5, price=-110) for i in range(30)]
          + [{**prop(100 + i, "won" if i < 6 else "lost", sport="nhl", k="goals", label="Goals", market=0.45), "side": "under"} for i in range(14)]
          + [prop(200, "void", sport="nhl", k="goals", label="Goals"), {**prop(201, "won"), "test": True}, prop(202, None, state="locked", start=NOW + DAY)])
    d = RS.prop_types(ps, NOW)
    t = {x["key"]: x for x in d["types"]}
    nba, nhl = t["nba:pts"], t["nhl:goals"]
    assert (nba["n"], nba["won"], nba["lost"], nba["tier"]) == (30, 18, 12, "small")
    assert abs(nba["rate"] - .6) < 1e-12 and abs(nba["units"] - (18 * 100 / 110 - 12)) < 1e-9 and nba["ranked"] and nba["why"] is None
    assert abs(nba["marketSaid"] - .5) < 1e-12 and abs(nba["vsMarketPts"] - 10) < 1e-9
    assert [s["key"] for s in nba["sides"]] == ["over"] and nba["sides"][0]["n"] == 30
    # under 25 graded: counts only, and the board's reason it is not ranked
    assert (nhl["n"], nhl["won"], nhl["void"]) == (14, 6, 1) and nhl["rate"] is None and nhl["units"] is None and nhl["vsMarketPts"] is None
    assert nhl["ranked"] is False and "not ranked" in nhl["why"] and nhl["sport"] == "nhl" and nhl["stat"] == "goals"
    assert [s["key"] for s in nhl["sides"]] == ["under"]
    assert d["totals"]["n"] == 44 and [x["key"] for x in d["types"]] == ["nba:pts", "nhl:goals"]
    assert [x["key"] for x in RS.prop_types(ps, NOW, sport="nhl")["types"]] == ["nhl:goals"]
    assert RS.prop_types(ps, NOW, days=1)["types"] == []


def test_unranked_matches_the_board():
    src = open(os.path.join(os.path.dirname(HERE), "market.js")).read()
    js = dict(re.findall(r"'([a-z]+:[a-z0-9]+)': '([^']+)'", re.search(r"const UNRANKED = \{(.*?)\};", src).group(1)))
    assert js == RS.UNRANKED


def test_markets_by_sport_stat_and_line_bucket_with_small_sample_flag_and_recommended():
    ps = ([{**prop(i, "won" if i < 20 else "lost", market=0.5, price=-110), "line": 24.5, "first": {"price": -110, "market": 0.5, "line": 24.5, "side": "over"}, "rec": i % 2 == 0}
           for i in range(32)]
          + [{**prop(100 + i, "won" if i < 5 else "lost", sport="nhl", k="sog", label="Shots on goal", market=0.6), "line": .5,
              "first": {"market": 0.6, "line": .5, "side": "under"}} for i in range(12)])
    d = RS.prop_types(ps, NOW)
    m = {x["key"]: x for x in d["markets"]}
    nba, nhl = m["nba:pts:20+"], m["nhl:sog:0.5"]
    assert (nba["n"], nba["won"], nba["smallSample"]) == (32, 20, False) and abs(nba["rate"] - 20 / 32) < 1e-12
    assert abs(nba["units"] - (20 * 100 / 110 - 12)) < 1e-3 and nba["label"] == "NBA · Points 20+"
    assert nba["recommended"]["n"] == 16 and nba["minEdgeFrom"] in ("nba", "all", None)
    # under 30 graded: shown, flagged small sample; no rec marks at all: recommended is null (history before the minimums)
    assert (nhl["n"], nhl["won"], nhl["smallSample"], nhl["recommended"]) == (12, 5, True, None) and nhl["rate"] is not None
    assert d["smallSample"] == 30


def test_a_new_prop_is_marked_recommended_from_its_supported_edge():
    import tempfile
    import propbook as PB
    from test_grading_flow import BOARD, NOW as T0, prop as pb_prop
    PB.BOOK.clear()
    PB.setup(cache_dir=tempfile.mkdtemp(), board=lambda s: BOARD.get(s, {"rows": []}), grade=lambda g, s: (None, ""), mlb=lambda g, s: (None, ""), loop=False)
    PB.seen([pb_prop(sedge=0)], now=T0)
    e = list(PB.BOOK.values())[0]
    assert e["rec"] is False and PB.entries(now=T0)[0]["rec"] is False
    PB.seen([pb_prop(sedge=9)], now=T0 + 600)            # a later reading never changes the mark
    assert e["rec"] is False
    PB.BOOK.clear()
    PB.seen([pb_prop()], now=T0)                        # no supported edge sent: no mark
    assert "rec" not in list(PB.BOOK.values())[0]
    PB.BOOK.clear()
