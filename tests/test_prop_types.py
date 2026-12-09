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
