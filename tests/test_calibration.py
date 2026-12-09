"""The calibration layer on the server (calibration.py) gives the same numbers as the browser's model/calibrate.js,
the shipped parameter file changes nothing, and a fitted map reaches the forecast and the locked pick without
touching the receipt. Run: python3 -m pytest tests/test_calibration.py"""
import json
import os
import shutil
import subprocess
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

import calibration as CB  # noqa: E402
import forecaster as F  # noqa: E402
import gradebook  # noqa: E402
import record  # noqa: E402

MAPS = [{"method": "temperature", "T": .72}, {"method": "platt", "a": .81, "b": -.07}, {"method": "shrink", "r": .61, "w": .55},
        {"method": "shrink", "r": .58, "k": 9, "w": .5}, {"method": "isotonic", "x": [.52, .58, .66, .74, .86], "y": [.5, .54, .6, .63, .71]}]
PS = [.02, .3, .5, .51, .55, .6, .64, .7, .77, .83, .9, .97]
EVS = [None, 0, 3, 12, 40]


@pytest.fixture(scope="module")
def js():
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    code = (f"const C = require({os.path.join(ROOT, 'model', 'calibrate.js')!r}), MAPS = {json.dumps(MAPS)}, PS = {json.dumps(PS)}, EVS = {json.dumps(EVS)};"
            "console.log(JSON.stringify(MAPS.map(g => PS.map(p => EVS.map(e => C.map(g, p, e == null ? undefined : e))))))")
    return json.loads(subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True).stdout)


def test_python_and_js_maps_agree(js):
    for g, rows in zip(MAPS, js):
        for p, row in zip(PS, rows):
            for ev, want in zip(EVS, row):
                assert abs(CB.map_p(g, p, ev) - want) < 1e-9, (g["method"], p, ev)


def test_shipped_file_changes_no_game_pick():
    # the shipped maps are props (tools/props_heldout.mjs) and the page models' own chances (model:<sport>,
    # tools/game_calibration.mjs, applied only where no market is shown); no game:<league> group, so a graded
    # server pick is never remapped. Each carries the held-out check that justified it
    shipped = json.load(open(os.path.join(ROOT, "model", "params", "calibration.json")))
    assert all(k.startswith(("prop:", "model:")) for k in shipped["groups"])
    assert not any(k in shipped["groups"] for k in ("game", "all", "model", "prop"))
    for k, g in shipped["groups"].items():
        h = g["heldOut"]
        assert h["after"]["logLoss"] < h["before"]["logLoss"] and h["after"]["brier"] < h["before"]["brier"], k
    for p in PS:
        assert CB.apply("game:nfl", p) == (p, None, None)
    final = {"home": .62, "draw": .21, "away": .17}
    assert F.calibrate_final(final, "home", "game:soccer") == (final, None, None)


def test_group_chain_matches_js():
    assert CB.chain("prop:nba:pts") == ["prop:nba:pts", "prop:nba", "prop", "all"]
    assert CB.chain("game:nfl") == ["game:nfl", "game", "all"]


def test_a_fitted_map_reaches_the_forecast(monkeypatch):
    P = {"version": "cal-1", "groups": {"game": {"method": "shrink", "r": .6, "w": .5}}}
    monkeypatch.setattr(CB, "load", lambda path=CB.PATH: P)
    final = {"home": .7, "draw": .18, "away": .12}
    out, raw, cal = F.calibrate_final(final, "home", "game:soccer")
    assert raw == final and cal == {"method": "shrink", "group": "game"}
    assert abs(out["home"] - .65) < 1e-9 and abs(sum(out.values()) - 1) < 1e-9
    assert abs(out["draw"] / out["away"] - .18 / .12) < 1e-9          # the other outcomes keep their proportions
    # a two-way pick never drops below 50%, so the side stays the model's
    P["groups"]["game"] = {"method": "shrink", "r": .3, "w": 0}
    out, _, _ = F.calibrate_final({"home": .56, "away": .44}, "home", "game:nfl")
    assert out["home"] == .5 and abs(out["away"] - .5) < 1e-9
    assert CB.version_tag(P) == "+cal-1"


def test_locked_pick_keeps_the_raw_chance_beside_the_receipt():
    s = {"pick": "home", "version": "soccer-server-1+cal-1", "final": {"home": .65, "draw": .2, "away": .15}, "raw": {"home": .7, "draw": .18, "away": .12},
         "model": {"home": .66, "draw": .2, "away": .14}, "market": {"home": .6, "draw": .23, "away": .17, "book": "x"}, "at": 1000}
    mi = record.model_info(s)
    assert mi["blended_prob"] == .65 and mi["raw_prob"] == .7 and mi["model_version"] == "soccer-server-1+cal-1"
    s.pop("raw")
    assert record.model_info(s)["raw_prob"] is None
    assert "raw_prob" in gradebook.MODEL_INFO_FIELDS


def test_football_market_is_saved_on_game_picks():
    # gather_football saves the market as {pH, margin, ...}; before this fix the record dropped it, so no graded game
    # pick had a market chance and none counted in units, ROI or closing-line value
    fb = {"pH": .64, "margin": 3.5, "total": 44.5, "details": "KC -3.5", "book": "ESPN BET"}
    assert record._market_sides(fb) == {"home": .64, "away": .36}
    assert record._market_sides({"home": .5, "draw": .27, "away": .23, "book": "x"}) == {"home": .5, "draw": .27, "away": .23}
    assert record._market_sides({"pH": None}) is None and record._market_sides(None) is None
    r = record._reading({"at": 1, "pick": "away", "top": .6, "final": {"home": .4, "away": .6}, "market": fb})
    assert r["market"] == {"home": .64, "away": .36}
