"""/api/record/stats (recordstats.py): the record in chart-ready shape. Counts follow Pick history's rules, every
figure carries its sample size, small groups show counts only, and the arithmetic agrees with recordmath.js.
Run: python3 -m pytest tests/test_recordstats.py"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

import recordstats as RS  # noqa: E402

NOW = 1_800_000_000
DAY = 86400


def match(i, result, conf="Strong", lg="nfl", top=0.7, market=None, first=None, ko=None):
    return {"key": f"m{i}", "sport": "football", "lg": lg, "ko": ko or NOW - 2 * DAY - i * 600, "pick": "home", "top": top, "conf": conf,
            "market": market, "result": result, "first": first or {}}


def prop(i, result, sport="nba", k="pts", label="Points", ours=0.6, market=0.55, price=None, conf="High", start=None, state=None, clv=None):
    return {"key": f"p{i}", "sport": sport, "k": k, "label": label, "start": start or NOW - 3 * DAY - i * 600, "ours": ours, "market": market,
            "first": {"price": price, "market": market, "line": 20.5, "side": "over"}, "close": {}, "side": "over", "conf": conf,
            "result": result, "state": state or result, "clv": clv or {"beat": None}}


def test_graded_rules_push_void_future_and_test_picks():
    ms = [match(0, "won"), match(1, "lost"), match(2, "push"), match(3, "won", ko=NOW + DAY), {**match(4, "won"), "test": True}]
    ps = [prop(0, "won"), prop(1, "void"), prop(2, None, state="locked")]
    t = RS.build(ms, ps, NOW)["totals"]
    assert (t["n"], t["won"], t["lost"], t["push"], t["void"]) == (3, 2, 1, 1, 1)
    assert t["tier"] == "early" and t["rate"] is None and t["ci"] is None and t["units"] is None and t["gap"] is None


def test_small_tier_shows_rate_range_units_and_gap():
    ps = [prop(i, "won" if i < 18 else "lost", ours=0.7, market=0.5) for i in range(30)]
    t = RS.build([], ps, NOW)["totals"]
    assert t["tier"] == "small" and abs(t["rate"] - 0.6) < 1e-9
    assert abs(t["gap"] - (0.6 - 0.7) * 100) < 1e-9
    assert t["staked"] == 30 and abs(t["units"] - (18 * 1.0 - 12)) < 1e-9 and abs(t["roi"] - 6 / 30) < 1e-9
    assert t["ci"][0] < 0.6 < t["ci"][1]


def test_groups_by_confidence_sport_and_prop_type_add_up():
    ms = [match(i, "won" if i % 3 else "lost", conf=["Strong", "Lean", "Toss-up"][i % 3], lg=["nfl", "fbs"][i % 2]) for i in range(40)]
    ps = [prop(i, "won" if i % 2 else "lost", sport=["nba", "nhl"][i % 2], k=["pts", "ast"][i % 2], label=["Points", "Assists"][i % 2]) for i in range(30)]
    o = RS.build(ms, ps, NOW)
    for k in ("byKind", "byConfidence", "bySport"):
        assert sum(g["n"] for g in o[k]) == o["totals"]["n"], k
    assert sum(g["n"] for g in o["byPropType"]) == 30
    assert [g["key"] for g in o["byConfidence"]][:2] == ["Strong", "High"]   # the fixed order, strongest first
    assert {g["key"] for g in o["byPropType"]} == {"nba:pts", "nhl:ast"} and {g["label"] for g in o["byPropType"]} == {"NBA · Points", "NHL · Assists"}
    assert all(g["tier"] == "early" and g["rate"] is None for g in o["byPropType"])   # 15 each: counts only


def test_units_over_time_ends_at_the_total():
    ps = [prop(i, "won" if i % 2 else "lost", price=-110 if i % 3 else None, market=0.52, start=NOW - (i % 7 + 1) * DAY) for i in range(40)]
    o = RS.build([], ps, NOW)
    pts = o["unitsOverTime"]
    assert [p["date"] for p in pts] == sorted(p["date"] for p in pts) and len(pts) == 7
    assert pts[-1]["cumN"] == o["totals"]["n"] and pts[-1]["cumStaked"] == o["totals"]["staked"]
    assert abs(pts[-1]["cumUnits"] - o["totals"]["units"]) < 1e-3
    assert abs(sum(p["units"] for p in pts) - o["totals"]["units"]) < 1e-3


def test_reliability_needs_ten_picks_a_range():
    ps = [prop(i, "won" if i < 7 else "lost", ours=0.75) for i in range(12)] + [prop(100 + i, "won", ours=0.55) for i in range(4)]
    rel = {r["label"]: r for r in RS.build([], ps, NOW)["reliability"]}
    assert rel["70–79%"]["n"] == 12 and abs(rel["70–79%"]["rate"] - 7 / 12) < 1e-9 and not rel["70–79%"]["few"]
    assert rel["50–59%"]["n"] == 4 and rel["50–59%"]["rate"] is None and rel["50–59%"]["few"]


def test_closing_line_and_model_against_market():
    first = {"pick": "home", "market": {"home": 0.50, "away": 0.50}}
    ms = [match(0, "won", market={"home": 0.55, "away": 0.45}, first=first), match(1, "lost", market={"home": 0.48, "away": 0.52}, first=first),
          match(2, "won", market={"home": 0.502, "away": 0.498}, first=first)]   # a move under half a point is no verdict
    ps = [prop(0, "won", clv={"beat": True}), prop(1, "lost", clv={"beat": False}, state="locked")]   # not judged before the lock ends
    t = RS.build(ms, ps, NOW)["totals"]
    assert (t["clv"]["n"], t["clv"]["beat"]) == (3, 2)
    vm = t["vsMarket"]
    assert vm["n"] == 5 and vm["modelBrier"] is not None and vm["marketBrier"] is not None and vm["modelLogLoss"] > 0


def test_window_and_kind_filters():
    ms = [match(i, "won", ko=NOW - (i + 1) * DAY) for i in range(10)]
    ps = [prop(i, "won", start=NOW - (i + 1) * DAY) for i in range(10)]
    assert RS.build(ms, ps, NOW, days=7)["totals"]["n"] == 14
    assert RS.build(ms, ps, NOW, kind="prop")["totals"]["n"] == 10
    assert RS.build(ms, ps, NOW, kind="match")["byPropType"] == []


def test_python_matches_recordmath_js():
    cases = [(0, 0), (3, 10), (43, 75), (84, 133), (100, 100)]
    prices = [(-110, None), (150, None), (None, 0.55), (None, 0.99), (0, None), (None, None)]
    js = """const R = require(%r); console.log(JSON.stringify({ w: %s.map(([k, n]) => R.wilson(k, n)), d: %s.map(([p, m]) => R.dec(p, m)) }))""" % (
        os.path.join(ROOT, "recordmath.js"), json.dumps(cases), json.dumps(prices))
    out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    for (k, n), w in zip(cases, out["w"]):
        mine = RS.wilson(k, n)
        assert (mine is None and w is None) or all(abs(a - b) < 1e-12 for a, b in zip(mine, w))
    for (p, m), d in zip(prices, out["d"]):
        mine = RS.dec(p, m)
        assert (mine is None and d is None) or abs(mine - d) < 1e-12


def test_endpoint_reads_both_records(monkeypatch):
    _argv, sys.argv = sys.argv, [sys.argv[0]]   # server.py reads a port from the command line when it is imported
    import server
    sys.argv = _argv
    import record
    import propbook
    import time
    t = time.time() - DAY   # the server judges "started" against the real clock
    monkeypatch.setattr(record, "entries", lambda **kw: [match(i, "won", ko=t - i) for i in range(3)])
    monkeypatch.setattr(propbook, "entries", lambda **kw: [prop(i, "lost", start=t - i) for i in range(2)])
    server._RSTATS.clear()
    o = server.record_stats(0, "all")
    assert o["version"] == RS.VERSION and o["totals"]["n"] == 5 and json.dumps(o)


def test_calibration_groups_carry_reliability_and_market_scores():
    ms = [match(i, "won" if i % 3 else "lost", top=0.62 + (i % 4) / 20) for i in range(30)]
    ps = [prop(i, "won" if i % 2 else "lost", sport=["nba", "nhl"][i % 2], ours=0.7, market=0.6) for i in range(30)]
    c = RS.calibration(ms, ps, NOW)
    assert c["all"]["n"] == 60 and len(c["all"]["reliability"]) == 6
    assert sum(b["n"] for b in c["all"]["reliability"]) == 60
    assert {g["key"] for g in c["byKind"]} == {"match", "prop"}
    props = next(g for g in c["byKind"] if g["key"] == "prop")
    assert props["vsMarket"]["n"] == 30 and props["vsMarket"]["marketBrier"] is not None
    assert all(g["rate"] is None for g in c["byPropType"])   # 15 each: under 25, counts only
    # one series per sport and market, each with its own reliability ranges and n
    keys = {g["key"] for g in c["bySportMarket"]}
    assert any(k.startswith("match:") and k.endswith(":Moneyline") or k.endswith(":Match result (1X2)") for k in keys)
    assert sum(g["n"] for g in c["bySportMarket"]) == 60
    assert all(len(g["reliability"]) == 6 and " · " in g["label"] for g in c["bySportMarket"])


def test_stats_endpoint_live_and_backtest(monkeypatch):
    _argv, sys.argv = sys.argv, [sys.argv[0]]
    import server
    sys.argv = _argv
    import record
    import propbook
    import time
    t = time.time() - DAY
    monkeypatch.setattr(record, "entries", lambda **kw: [match(i, "won", ko=t - i) for i in range(3)])
    monkeypatch.setattr(propbook, "entries", lambda **kw: [prop(i, "lost", start=t - i) for i in range(2)])
    server._CALSTATS.clear()
    o = server.calibration_stats(0)
    assert o["version"] == "calibration-stats-1" and o["live"]["all"]["n"] == 5
    assert set(o["backtest"]) == {"games", "props", "blend"} and json.dumps(o)
    assert server._prop_market("prop:nhl:goals") == "NHL · Goals"
