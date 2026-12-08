"""Prompt 6: every new pick keeps what the model alone said, the market's no-vig chance (with who priced it and when),
the number shown and the closing price, beside its receipt and never inside it. Old receipts still verify, an old
copy of the record merges cleanly with a new one, and the numbers survive the trip through site_grader.py's sealed copy.
Run: python3 -m pytest tests/test_model_ledger.py"""
import json
import os
import sys
import tempfile
import threading
import types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import gradebook as GB  # noqa: E402
import propbook as PB  # noqa: E402
import record as R  # noqa: E402

NOW = 1_795_000_000
START = NOW + 3 * 3600
BOARD = {"nba": {"rows": [{"player": "Jalen Brunson", "k": "pts", "line": 26.5, "offers": [{"book": "prizepicks", "line": 26.5}]}]}}
FIX = json.load(open(os.path.join(HERE, "fixtures", "receipts_before_p6.json")))


def books():
    PB.BOOK.clear()
    PB.setup(cache_dir=tempfile.mkdtemp(), board=lambda s: BOARD.get(s, {"rows": []}), grade=lambda g, s: (None, ""), mlb=lambda g, s: (None, ""), loop=False)


def prop(**kw):
    p = {"sport": "nba", "player": "Jalen Brunson", "team": "NY", "opp": "BOS", "k": "pts", "label": "Points", "line": 26.5, "side": "over",
         "ours": 0.64, "market": 0.52, "start": START, "books": ["prizepicks"], "conf": "medium", "provider": "PrizePicks", "verifiedAt": NOW - 60,
         "modelVersion": "props-meter-1", "modelProb": 0.64, "blendedProb": 0.64}
    p.update(kw)
    return p


def test_receipts_made_before_prompt_6_still_verify():
    for k, r in FIX.items():
        if not k.startswith("_"):
            assert GB.receipt_ok(r), k


def test_a_new_prop_keeps_model_market_blend_and_close_outside_its_receipt():
    books()
    assert PB.seen([prop()], now=NOW) == 1
    e = list(PB.BOOK.values())[0]
    mi = e["modelInfo"]
    assert mi == {"model_version": "props-meter-1", "model_prob": 0.64, "market_prob": 0.52, "market_provider": "PrizePicks", "market_at": NOW - 60,
                  "blended_prob": 0.64, "close_market_prob": 0.52, "close_at": NOW, "raw_prob": None,
                  # ledger schema 2: the same chances as published (a prop is published when it is first seen)
                  "published_at": NOW - 60, "published_model_prob": 0.64, "published_market_prob": 0.52, "published_blended_prob": 0.64, "schema": 2}
    assert GB.receipt_ok(e["receipt"]) and not any(k in e["receipt"] for k in GB.MODEL_INFO_FIELDS + ("modelInfo",))
    # the receipt is the same one the code made before Prompt 6 for the same prop
    assert e["receipt"]["sha"] == PB.make_receipt(e["key"], {**prop(), "books": ["prizepicks"]}, e["first"])["sha"]
    # a later reading before the lock moves only the closing price
    PB.seen([prop(market=0.55, ours=0.61)], now=NOW + 1800)
    mi = PB.BOOK[e["key"]]["modelInfo"]
    assert (mi["model_prob"], mi["market_prob"], mi["close_market_prob"], mi["close_at"]) == (0.64, 0.52, 0.55, NOW + 1800)


def test_a_page_that_sends_no_model_fields_still_gets_the_shown_chance():
    books()
    p = prop()
    for k in ("modelVersion", "modelProb", "blendedProb"):
        p.pop(k)
    PB.seen([p], now=NOW)
    mi = list(PB.BOOK.values())[0]["modelInfo"]
    assert mi["model_version"] is None and mi["model_prob"] == 0.64 and mi["blended_prob"] == 0.64


def fake_forecaster(snaps, sport="soccer", lg="eng.1"):
    return types.SimpleNamespace(_lock=threading.Lock(), TRACKED={"k1": {"sport": sport, "lg": lg, "id": "740123", "ko": NOW - 60, "home": "Arsenal", "away": "Fulham"}},
                                 FORECASTS={"k1": {"snaps": snaps, "ko": NOW - 60}})


def test_a_locked_match_forecast_keeps_the_model_alone_and_the_market():
    R.RECORD.clear()
    snap = {"stage": "final", "at": NOW - 1800, "pick": "home", "top": 0.58, "conf": "Lean", "version": "soccer-server-1",
            "model": {"home": 0.66, "draw": 0.2, "away": 0.14}, "final": {"home": 0.58, "draw": 0.24, "away": 0.18},
            "market": {"home": 0.53, "draw": 0.26, "away": 0.21, "book": "ESPN BET"}, "home": "Arsenal", "away": "Fulham"}
    R.setup(fetch=None, forecaster=fake_forecaster([snap]), cache_dir=tempfile.mkdtemp(), loop=False)
    R.log_kickoffs(now=NOW)
    e = R.RECORD["k1"]
    assert e["modelInfo"] == {"model_version": "soccer-server-1", "model_prob": 0.66, "market_prob": 0.53, "market_provider": "ESPN BET",
                              "market_at": NOW - 1800, "blended_prob": 0.58, "close_market_prob": 0.53, "close_at": NOW - 1800, "raw_prob": None,
                              "published_at": NOW - 1800, "published_model_prob": 0.66, "published_market_prob": 0.53, "published_blended_prob": 0.58, "schema": 2}
    assert GB.receipt_ok(e["receipt"])
    # football: the model and the market give pH
    R.RECORD.clear()
    fsnap = {**snap, "pick": "away", "version": "football-server-1", "model": {"margin": -3, "pH": 0.41, "total": 44}, "final": {"home": 0.38, "away": 0.62},
             "market": {"pH": 0.36, "margin": -4, "book": "ESPN BET"}}
    R.D["forecaster"] = fake_forecaster([fsnap], "football", "nfl")
    R.log_kickoffs(now=NOW)
    mi = R.RECORD["k1"]["modelInfo"]
    assert (mi["model_prob"], mi["market_prob"], mi["blended_prob"]) == (0.59, 0.64, 0.62)


def test_an_old_copy_and_a_new_copy_merge_cleanly_and_survive_the_sealed_trip(monkeypatch):
    books()
    PB.seen([prop()], now=NOW)
    new = PB.snapshot()
    key = next(iter(new))
    old = {key: {k: v for k, v in new[key].items() if k != "modelInfo"}}
    old[key]["first"] = dict(old[key]["first"], at=old[key]["first"]["at"] - 600)   # the old copy saw it first
    for a, b in ((old, new), (new, old)):
        m = GB.merge(a, b)[key]
        assert m["modelInfo"] == new[key]["modelInfo"] and GB.receipt_ok(m["receipt"])
    # two new copies: the earliest numbers stand, the latest closing price wins
    later = json.loads(json.dumps(new))
    later[key]["modelInfo"].update(model_prob=0.7, close_market_prob=0.58, close_at=NOW + 3000)
    m = GB.merge(new, later)[key]["modelInfo"]
    assert (m["model_prob"], m["close_market_prob"], m["close_at"]) == (0.64, 0.58, NOW + 3000)
    # site_grader.py: the bundle goes through JSON (sealed when a token is set) and is absorbed on the other side
    R.RECORD.clear()
    blob = json.loads(json.dumps(GB.bundle(R, PB, "github")))
    books()
    assert GB.absorb(blob, R, PB) >= 1
    assert PB.BOOK[key]["modelInfo"] == new[key]["modelInfo"]
    monkeypatch.setenv("DISCORD_BOT_TOKEN", "test-only-token")
    if GB.can_seal():
        again = GB.unseal(GB.seal(blob))
        assert again["props"][key]["modelInfo"] == new[key]["modelInfo"]
