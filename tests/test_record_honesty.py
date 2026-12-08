"""Prompt 9: the landing page's two records come from /api/grading/status. Game picks and player props are counted
apart, each with its baseline: "always the market favourite" over the same graded games, and the break-even hit rate
at the prices units are paid at. Counts only, no picks; Python agrees with recordmath.js on the same entries.
Run: python3 -m pytest tests/test_record_honesty.py"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

import gradebook as GB  # noqa: E402
import propbook as PB  # noqa: E402
import record as R  # noqa: E402

GAMES = [
    {"key": "g1", "ko": 1, "result": "won", "actual": "home", "market": {"home": 0.6, "away": 0.4}},
    {"key": "g2", "ko": 1, "result": "lost", "actual": "away", "market": {"pH": 0.7}},
    {"key": "g3", "ko": 1, "result": "won", "actual": "draw", "market": {"home": 0.3, "draw": 0.4, "away": 0.3}},
    {"key": "g4", "ko": 1, "result": "won", "actual": "home", "market": None},
    {"key": "g5", "ko": 1, "result": "push", "actual": "draw", "market": {"home": 0.5, "away": 0.4}},
    {"key": "g6", "ko": 1, "result": "won", "actual": "home", "market": {"home": 0.9, "away": 0.1}, "test": True},
]
PROPS = [
    {"key": "p1", "start": 1, "sport": "nba", "result": "won", "market": 0.55, "first": {"price": -110}},
    {"key": "p2", "start": 1, "sport": "nba", "result": "lost", "market": 0.5, "first": {"price": None}},
    {"key": "p3", "start": 1, "sport": "nba", "result": "lost", "market": None, "first": {}},
    {"key": "p4", "start": 1, "sport": "nba", "result": "void", "market": 0.5, "first": {"price": 100}},
]


def fill():
    R.RECORD.clear()
    R.RECORD.update({e["key"]: dict(e) for e in GAMES})
    PB.BOOK.clear()
    PB.BOOK.update({e["key"]: dict(e) for e in PROPS})


def test_game_record_and_favourite_baseline():
    fill()
    assert R.baseline() == {"won": 3, "lost": 1, "fav": {"n": 3, "won": 2, "missing": 1}}


def test_props_record_and_break_even():
    fill()
    b = PB.baseline()
    assert (b["won"], b["lost"], b["priced"]) == (1, 2, 2)
    assert abs(b["breakEven"] - (1 / (1 + 100 / 110) + 0.5) / 2) < 1e-4   # -110 (52.4%) and the 50% no-vig chance


def test_status_carries_both_records_apart():
    fill()
    s = GB.status(R, PB, False)
    assert set(s["records"]) == {"games", "props"}
    assert s["records"]["games"]["won"] == 3 and s["records"]["props"]["won"] == 1
    assert "picks" not in json.dumps(s["records"])   # counts only


def test_python_matches_recordmath_js():
    js = """const R = require(%r); const g = %s, p = %s;
const fb = R.favBaseline(g.filter(e => !e.test)); const decs = p.filter(e => e.result === 'won' || e.result === 'lost').map(e => R.dec((e.first || {}).price, e.market)).filter(Boolean);
console.log(JSON.stringify({ fav: { n: fb.n, won: fb.won, missing: fb.missing }, be: R.breakEven(decs), priced: decs.length }))""" % (
        os.path.join(ROOT, "recordmath.js"), json.dumps(GAMES), json.dumps(PROPS))
    out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    fill()
    assert out["fav"] == R.baseline()["fav"]
    b = PB.baseline()
    assert out["priced"] == b["priced"] and abs(out["be"] - b["breakEven"]) < 1e-4
