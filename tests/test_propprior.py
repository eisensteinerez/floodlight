"""Shrunk prop hit rates and the edge against the market on board rows (propprior.py).
Run: python3 -m pytest tests/test_propprior.py"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

import propprior as PP  # noqa: E402

ST = {"nhl:goals": {"k": 30, "over": 0.27, "under": 0.75}, "nba:pts": {"k": 8, "over": 0.5, "under": 0.5}}


def row(**kw):
    r = {"side": "under", "k": "goals", "line": 0.5, "l10": {"n": 10, "hit": 10, "push": 0}, "l5": {"n": 5, "hit": 5, "push": 0}, "l20": {"n": 20, "hit": 17, "push": 0},
         "offers": [{"line": 0.5, "pOver": 0.28}, {"line": 0.5, "pOver": 0.30}, {"line": 1.5, "pOver": 0.1}]}
    r.update(kw)
    return r


def test_ten_of_ten_is_not_certain():
    a = PP.adjust("nhl", "goals", "under", {"n": 10, "hit": 10, "push": 0}, ST)
    assert a["prior"] == "fitted" and abs(a["rate"] - (10 + 30 * 0.75) / 40) < 1e-4 and a["rate"] < 0.85


def test_pushes_leave_the_sample_and_no_games_is_none():
    a = PP.adjust("nba", "pts", "over", {"n": 10, "hit": 6, "push": 2}, ST)
    assert a["n"] == 8 and abs(a["rate"] - (6 + 8 * 0.5) / 16) < 1e-4
    assert PP.adjust("nba", "pts", "over", {"n": 0, "hit": 0, "push": 0}, ST) is None and PP.adjust("nba", "pts", "over", None, ST) is None


def test_an_unfitted_stat_gets_a_neutral_prior_and_says_so():
    a = PP.adjust("nhl", "ppp", "under", {"n": 10, "hit": 10, "push": 0}, ST)
    assert a["prior"] == "neutral" and a["m"] == 0.5 and a["k"] == 19.0   # the median of the fitted strengths (8, 30)


def test_market_side_uses_only_the_exact_line_and_flips_for_the_under():
    assert abs(PP.market_side(row()["offers"], 0.5, "under") - 0.71) < 1e-9
    assert abs(PP.market_side(row()["offers"], 0.5, "over") - 0.29) < 1e-9
    assert PP.market_side([{"line": 1.5, "pOver": 0.4}], 0.5, "over") is None


def test_row_fields_edge_is_shrunk_rate_minus_market():
    f = PP.row_fields("nhl", row(), ST)
    assert f["pMkt"] == 0.71 and abs(f["edgeMkt"] - round((f["adj"]["l10"]["rate"] - 0.71) * 100, 1)) < 1e-9
    assert f["adj"]["l20"]["n"] == 20
    assert PP.row_fields("nhl", row(offers=[]), ST)["edgeMkt"] is None


def test_the_shipped_prior_file_when_present_is_fitted_and_checked():
    p = os.path.join(ROOT, "model", "params", "props_prior.json")
    if not os.path.exists(p):
        return
    S = json.load(open(p))["stats"]
    for k, v in S.items():
        assert 0 < v["over"] < 1 and 0 < v["under"] < 1 and v["k"] > 0, k
        assert v["heldOut"]["shrunkLogLoss"] < v["heldOut"]["rawLogLoss"], k


def test_anytime_goal_uses_the_goals_prior():
    S = {"nhl:goals": {"k": 12, "over": 0.4, "under": 0.85}}
    assert PP.prior("nhl", "g1", "under", S) == (0.85, 12.0, "fitted")


def test_both_sides_get_their_own_record_against_their_own_price():
    S = {"nhl:pts": {"k": 16, "over": 0.53, "under": 0.73}}
    r = {"side": "over", "k": "pts", "line": .5, "l10": {"hit": 7, "n": 10, "push": 0}, "offers": [{"pOver": .7, "line": .5}]}
    b = PP.row_fields("nhl", r, S)["bySide"]
    assert b["over"]["adj10"]["hit"] == 7 and b["under"]["adj10"]["hit"] == 3
    assert b["over"]["pMkt"] == .7 and abs(b["under"]["pMkt"] - .3) < 1e-9
    assert b["over"]["edgeMkt"] == PP.row_fields("nhl", r, S)["edgeMkt"]
