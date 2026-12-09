"""tools/prop_min_edge.py: the minimum edge per prop market from the record's calibration buckets, and market.js
carrying the same table (MIN_EDGE) and the same line buckets. Run: python3 -m pytest tests/test_prop_min_edge.py"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "tools"))

import prop_min_edge as PM  # noqa: E402
import recordstats as RS  # noqa: E402

NOW = 1_800_000_000


def e(i, won, sport="nhl", k="ast", line=.5, ours=.75, market=.6):
    return {"key": f"k{i}", "sport": sport, "k": k, "label": k, "line": line, "side": "under", "result": "won" if won else "lost",
            "state": "won" if won else "lost", "start": NOW - 86400 * 3 - i * 60, "ours": ours, "market": market, "edge": 10, "sedge": 8,
            "first": {"line": line, "side": "under", "ours": ours, "market": market, "hit": .7, "n": 10}, "receipt": {"supportedEdge": 8, "rawEdge": 10}}


def test_levels_fall_back_and_need_30_picks():
    E = [e(i, i % 2 == 0) for i in range(40)] + [e(100 + i, i % 5 != 0, sport="nba", k="pts", line=24.5, ours=.6) for i in range(30)] \
        + [e(200 + i, False, sport="nfl", k="ryd", line=60.5) for i in range(5)]
    T = PM.run(E, NOW)["markets"]
    assert T["nhl:ast:0.5"]["min"] == 25 and T["nhl:ast:0.5"]["level"] == "market"     # said 75, won 50
    assert T["nba:pts:20+"]["min"] == 0                                                 # said 60, won 80: no minimum
    assert T["all"]["small"] and T["all"]["min"] == 0 and T["all"]["graded"] == 5       # NFL alone: 5 picks
    assert PM.lookup(T, "nhl", "ast", .5) == ("nhl:ast:0.5", 25) and PM.lookup(T, "nfl", "ryd", 60.5) == ("all", 0)


def test_market_js_carries_the_shipped_table_and_buckets():
    shipped = {k: v["min"] for k, v in json.load(open(os.path.join(ROOT, "model", "params", "prop_min_edge.json")))["markets"].items()}
    src = open(os.path.join(ROOT, "market.js")).read()
    js = {k: int(v) for k, v in re.findall(r"'([a-z0-9:.–+]+)': (\d+)", re.search(r"const MIN_EDGE = \{(.*?)\};", src).group(1))}
    assert js == shipped
    assert [RS.line_bucket(x) for x in (.5, 1.5, 3.5, 7.5, 19.5, 20.5)] == ["0.5", "1.5", "2.5–4.5", "5.5–9.5", "10–19.5", "20+"]
    assert "'0.5' : +l <= 1.5 ? '1.5' : +l <= 4.5 ? '2.5–4.5' : +l <= 9.5 ? '5.5–9.5' : +l < 20 ? '10–19.5' : '20+'" in src
