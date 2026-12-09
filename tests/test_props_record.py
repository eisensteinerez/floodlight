"""tools/props_record.py: the props record by group, and rule filters judged on the newer picks.
Run: python3 -m pytest tests/test_props_record.py"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "tools"))
sys.path.insert(0, os.path.dirname(HERE))
import props_record as PR  # noqa: E402

NOW = 1_800_000_000


def entry(i, won, k="ast", sport="nhl", edge=8, sedge=6, hit=.8, n=10, market=.6, line=.5, side="under"):
    return {"sport": sport, "k": k, "label": k, "line": line, "side": side, "result": "won" if won else "lost", "state": "won" if won else "lost",
            "start": NOW - 86400 * (200 - i), "ours": .7, "market": market, "edge": edge, "sedge": sedge,
            "first": {"line": line, "side": side, "ours": .7, "market": market, "hit": hit, "n": n}, "receipt": {"supportedEdge": sedge, "rawEdge": edge}}


def test_units_match_the_track_record_arithmetic_and_groups_add_up():
    E = [entry(i, i % 2 == 0) for i in range(20)] + [entry(20 + i, False, k="goals") for i in range(10)]
    R = PR.run(E, NOW)
    assert R["overall"]["n"] == 30
    t = {x["group"]: x for x in R["tables"]["Prop type"]}
    assert sum(x["n"] for x in t.values()) == 30
    assert t["NHL · goals"]["units"] == -10.0


def test_the_rule_is_chosen_on_the_older_picks_and_the_agreed_edge_is_capped():
    E = [entry(i, i % 2 == 0) for i in range(30)] + [entry(30 + i, False, k="goals") for i in range(12)]
    R = PR.run(E, NOW)
    F = R["filters"]
    assert F["split"]["old"] + F["split"]["new"] == 42
    assert F["chosen"] in PR.FILTERS and all("rule" in x for x in F["after"])
    rows = PR.rows([entry(0, True, edge=9, sedge=9, hit=.6, market=.6)], NOW)
    assert rows[0]["edgeMkt"] is not None and rows[0]["agreed"] <= max(0, rows[0]["edgeMkt"]) + 1
