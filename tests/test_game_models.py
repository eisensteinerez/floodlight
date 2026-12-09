"""Prompt 8: the server's forecaster.py (the source of truth for graded match picks) and the page's model package agree
on the pieces they now share: the Dixon-Coles grid, the position-weighted injury cost and the combination step; and
with no fitted stack, the forecaster's blend is exactly the hand-set weights it always used.
Run: python3 -m pytest tests/test_game_models.py"""
import datetime
import json
import os
import shutil
import subprocess
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

import blend as BLD  # noqa: E402
import forecaster as F  # noqa: E402

TODAY = datetime.date.today()
DAY = lambda n: (TODAY - datetime.timedelta(days=n)).isoformat()  # noqa: E731
INJ = [{"id": "9", "name": "Starter QB", "pos": "QB", "status": "Out", "date": DAY(3)}, {"id": "8", "name": "Backup QB", "pos": "QB", "status": "Out", "date": DAY(3)},
       {"id": "1", "name": "WR", "pos": "WR", "status": "Doubtful", "date": DAY(2)}, {"id": "2", "name": "CB", "pos": "CB", "status": "Questionable", "date": DAY(1)},
       {"id": "3", "name": "LB", "pos": "LB", "status": "Injured Reserve", "date": DAY(40)}, {"id": "4", "name": "OT", "pos": "OT", "status": "Injured Reserve", "date": DAY(5)},
       {"id": "5", "name": "K", "pos": "K", "status": "Suspension", "date": DAY(2)}, {"id": "6", "name": "X", "pos": "ATH", "status": "Out", "date": DAY(2)}]
CASES = [(1.4, 1.1), (.6, .5), (2.6, .9), (1.0, 1.0)]
STACK = {"stacks": {"nfl": {"model+market": {"b": [.05, .3, .85]}, "model+market+espn": {"b": [0, .2, .6, .3]}}}}
INPUTS = [{"model": .55, "market": .62}, {"model": .3, "market": .41, "espn": .37}, {"model": .7}]


@pytest.fixture(scope="module")
def js():
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    code = f"""global.window = global; require({os.path.join(ROOT, 'core.js')!r});
const SO = require({os.path.join(ROOT, 'model', 'soccer.js')!r}), FB = require({os.path.join(ROOT, 'model', 'football.js')!r}), BL = require({os.path.join(ROOT, 'model', 'blend.js')!r});
const CASES = {json.dumps(CASES)}, INJ = {json.dumps(INJ)}, STACK = {json.dumps(STACK)}, INPUTS = {json.dumps(INPUTS)};
console.log(JSON.stringify({{
  dc: CASES.map(([h, a]) => {{ const g = SO.dcGrid(h, a, -0.08, 8); return [g.home, g.draw, g.away, g.o25, g.btts] }}),
  inj: [6, 6.5, 5.5].map(q => FB.injuryPoints(INJ, {{ qbId: '9', qbPts: q, today: {TODAY.isoformat()!r} }}).pts),
  stack: INPUTS.map(x => BL.stack('nfl', x, () => -1, STACK).p)
}}))"""
    return json.loads(subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True).stdout)


def test_dixon_coles_grid_agrees(js):
    for (lh, la), want in zip(CASES, js["dc"]):
        ph, pd, pa, o25, btts, _ = F.dc_grid(lh, la)
        t = ph + pd + pa
        for a, b in zip((ph / t, pd / t, pa / t, o25 / t, btts / t), want):
            assert abs(a - b) < 1e-9, (lh, la)


def test_injury_cost_by_position_agrees(js):
    for qb, want in zip((6, 6.5, 5.5), js["inj"]):
        L = {"qb": qb}
        d = {"qb": {"home": {"id": "9"}}, "injuries": {"home": INJ}}
        hits, qb_out = F.injury_cost(d, L)
        assert abs(hits["home"] - want) < 1e-9
        assert qb_out["home"]["name"] == "Starter QB"
    # the quarterback is worth far more than any other position
    hits, _ = F.injury_cost({"qb": {"home": {"id": "9"}}, "injuries": {"home": [INJ[0]]}}, F.FB["nfl"])
    hits2, _ = F.injury_cost({"qb": {"home": {"id": "9"}}, "injuries": {"home": [INJ[2] | {"status": "Out"}]}}, F.FB["nfl"])
    assert hits["home"] == 6.0 and hits2["home"] == .6


def test_stack_agrees(js):
    for x, want in zip(INPUTS, js["stack"]):
        p, how = BLD.stack("nfl", x, lambda: -1, STACK)
        assert abs(p - want) < 1e-12
        assert how == ("default" if want == -1 else "fitted")


def test_no_fitted_stack_keeps_the_hand_set_weights():
    # the shipped stacks: only leagues whose blend beat what was shown on held-out games (log loss AND Brier).
    # The soccer and NBA ones are plain mixes ({mix}, tools/market_blend.mjs) that blend.py reads like model/blend.js
    stacks = json.load(open(os.path.join(ROOT, "model", "params", "stack.json")))["stacks"]
    assert set(stacks) <= {"nba", "cbb", "soccer:home", "soccer:draw", "soccer:away"}
    assert all("b" not in v["model+market"] for k, v in stacks.items() if k.startswith("soccer:"))
    for k, v in stacks.items():
        h = v["model+market"]["heldOut"]
        assert h["after"]["logLoss"] < h["before"]["logLoss"] and h["after"]["brier"] < h["before"]["brier"], k
    # mix 0: the market's chance alone, for soccer and for NBA when ESPN's number is missing (as on the page)
    p, how = BLD.stack("soccer:home", {"model": .5, "market": .4}, lambda: .6 * .4 + .4 * .5)
    assert how == "fitted" and abs(p - .4) < 1e-12
    p, how = BLD.stack("nba", {"model": .5, "market": .7}, lambda: -1)
    assert how == "fitted" and abs(p - .7) < 1e-12
    p, how = BLD.stack("nba", {"model": .5, "market": .7, "espn": .6}, lambda: -1)
    assert how == "default" and p == -1
    p, how = BLD.stack("x", {"model": .5, "market": .4}, lambda: .44, {"stacks": {"x": {"model+market": {"mix": .25}}}})
    assert how == "fitted" and abs(p - (.25 * .5 + .75 * .4)) < 1e-12
    d = {"lg": "nfl", "home": {"row": {"gp": 10, "gf": 260, "ga": 200}, "id": "1"}, "away": {"row": {"gp": 10, "gf": 210, "ga": 230}, "id": "2"},
         "market": {"pH": .64, "margin": 3.5, "total": 44.5}, "fpi": .6, "form": {}, "qb": {}, "injuries": {}}
    M = F.model_football(d)
    want = (.55 * .64 + .25 * .6 + .2 * M["model"]["pH"]) / 1.0
    assert abs(M["blend"]["home"] - want) < 1e-12 and M["how"] == "default"
