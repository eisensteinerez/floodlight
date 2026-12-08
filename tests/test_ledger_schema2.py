"""Ledger schema 2 (8 December 2026): every pick keeps the model-alone chance, the market's no-vig chance and the
chance shown, both as published and (for game picks) at kick-off. The migration brings older picks to the same
shape without estimating anything and without touching a receipt. Run: python3 -m pytest tests/test_ledger_schema2.py"""
import copy
import json
import os
import subprocess
import sys
import tempfile
import threading
import types

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

import gradebook as GB  # noqa: E402
import record as R  # noqa: E402

NOW = 1_795_000_000
FIX = json.load(open(os.path.join(HERE, "fixtures", "receipts_before_p6.json")))


def test_a_game_pick_keeps_its_published_chances_apart_from_the_kickoff_ones():
    R.RECORD.clear()
    first = {"stage": "week", "at": NOW - 3 * 86400, "pick": "home", "top": 0.61, "version": "soccer-server-1",
             "model": {"home": 0.7, "draw": 0.18, "away": 0.12}, "final": {"home": 0.61, "draw": 0.23, "away": 0.16},
             "market": {"home": 0.55, "draw": 0.25, "away": 0.2, "book": "ESPN BET"}}
    last = {**first, "stage": "final", "at": NOW - 1800, "top": 0.58, "model": {"home": 0.66, "draw": 0.2, "away": 0.14},
            "final": {"home": 0.58, "draw": 0.24, "away": 0.18}, "market": {"home": 0.53, "draw": 0.26, "away": 0.21, "book": "ESPN BET"}}
    fc = types.SimpleNamespace(_lock=threading.Lock(), TRACKED={"k1": {"sport": "soccer", "lg": "eng.1", "id": "1", "ko": NOW - 60, "home": "A", "away": "B"}},
                               FORECASTS={"k1": {"snaps": [first, last], "ko": NOW - 60}})
    R.setup(fetch=None, forecaster=fc, cache_dir=tempfile.mkdtemp(), loop=False)
    R.log_kickoffs(now=NOW)
    mi = R.RECORD["k1"]["modelInfo"]
    assert (mi["published_model_prob"], mi["published_market_prob"], mi["published_blended_prob"], mi["published_at"]) == (0.7, 0.55, 0.61, NOW - 3 * 86400)
    assert (mi["model_prob"], mi["market_prob"], mi["blended_prob"]) == (0.66, 0.53, 0.58)
    assert mi["schema"] == GB.LEDGER_SCHEMA == 2


def test_migration_marks_old_picks_and_never_invents_a_number():
    old_game = {"key": "g", "ko": NOW, "pick": "home", "first": {"at": NOW - 99, "pick": "home", "probs": {"home": 0.6, "away": 0.4}, "market": {"home": 0.52, "away": 0.48}}}
    assert GB.migrate_model_info(old_game, "game")
    mi = old_game["modelInfo"]
    assert mi["missing"] == "before versioning" and mi["schema"] == 2
    assert all(mi[k] is None for k in GB.MODEL_INFO_FIELDS), "a pick from before versioning gets no numbers at all"
    assert not GB.migrate_model_info(old_game, "game"), "idempotent"


def test_migration_of_a_schema1_pick_copies_only_what_it_saved_at_publication():
    p1 = {"model_version": "props-meter-1", "model_prob": 0.64, "market_prob": 0.52, "market_provider": "PrizePicks", "market_at": NOW - 60,
          "blended_prob": 0.64, "close_market_prob": 0.55, "close_at": NOW, "raw_prob": None}
    prop = {"key": "p", "start": NOW + 3600, "first": {"at": NOW - 60}, "modelInfo": dict(p1)}
    assert GB.migrate_model_info(prop, "prop")
    mi = prop["modelInfo"]
    assert (mi["published_model_prob"], mi["published_market_prob"], mi["published_blended_prob"], mi["published_at"]) == (0.64, 0.52, 0.64, NOW - 60)
    assert mi["close_market_prob"] == 0.55
    g1 = {"model_version": "soccer-server-1", "model_prob": 0.66, "market_prob": 0.53, "blended_prob": 0.58}
    game = {"key": "g", "ko": NOW, "pick": "home", "modelInfo": dict(g1),
            "first": {"at": NOW - 999, "pick": "home", "probs": {"home": 0.61, "draw": 0.23, "away": 0.16}, "market": {"home": 0.55, "draw": 0.25, "away": 0.2}}}
    GB.migrate_model_info(game, "game")
    mi = game["modelInfo"]
    assert (mi["published_blended_prob"], mi["published_market_prob"], mi["published_model_prob"]) == (0.61, 0.55, None), "the model alone at publication was never saved"
    flipped = {"key": "f", "ko": NOW, "pick": "away", "modelInfo": dict(g1), "first": {"at": NOW - 999, "pick": "home", "probs": {"home": 0.6}, "market": {"home": 0.5}}}
    GB.migrate_model_info(flipped, "game")
    assert flipped["modelInfo"]["published_blended_prob"] is None, "a first forecast on the other side says nothing about this one"


def test_every_old_receipt_still_verifies_after_the_migration():
    for k, r in FIX.items():
        if k.startswith("_"):
            continue
        e = {"key": k, "pick": "home", "first": {"at": NOW, "pick": "home"}, "receipt": copy.deepcopy(r)}
        GB.migrate_model_info(e, "prop" if k.startswith("prop") else "game")
        assert GB.receipt_ok(e["receipt"]), k
        assert "modelInfo" not in e["receipt"]


def test_the_migration_tool_dry_runs_then_writes():
    d = tempfile.mkdtemp()
    src = os.path.join(d, "record.json")
    json.dump({"entries": [{"key": "g", "ko": NOW, "pick": "home", "first": {}}]}, open(src, "w"))
    out = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "migrate_ledger.py"), "--game", src], capture_output=True, text=True, check=True).stdout
    assert "1 of 1" in out and "dry run" in out
    assert "modelInfo" not in json.load(open(src))["entries"][0]
    subprocess.run([sys.executable, os.path.join(ROOT, "tools", "migrate_ledger.py"), "--game", src, "--write"], capture_output=True, text=True, check=True)
    assert json.load(open(src))["entries"][0]["modelInfo"]["schema"] == 2
