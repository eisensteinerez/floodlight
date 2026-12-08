"""Prompt 6: line_history.json keeps readings for 14 days; the price archive keeps each started game's opening and
closing no-vig prices after that, so a game-market backtest has a market baseline and a closing line to score against.
Run: python3 -m pytest tests/test_price_archive.py"""
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import linehist as LH  # noqa: E402

KO = 1_795_000_000


def reading(t, h, a, d=None):
    row = {"home": [h, None], "away": [a, None]}
    if d:
        row["draw"] = [d, None]
    return {"t": t, "ml": {"fanduel": row, "draftkings": {k: [v[0] * 1.01, None] for k, v in row.items()}}}


def test_a_started_game_keeps_its_open_and_close_after_the_readings_go():
    LH.setup(tempfile.mkdtemp())
    LH._hist.clear(); LH._archive.clear()
    LH._hist["nba|nba|knicks|celtics|2026-11-17"] = {"sport": "nba", "lg": "nba", "home": "Knicks", "away": "Celtics", "ko": KO,
                                                    "pts": [reading(KO - 86400, .55, .50), reading(KO - 600, .60, .45), reading(KO + 900, .9, .1)]}
    LH._prune(KO + 3600)
    row = LH._archive["nba|nba|knicks|celtics|2026-11-17"]
    assert row["open"]["t"] == KO - 86400 and row["open"]["home"] == round(.55 / 1.05, 4) and row["open"]["books"] == 2
    assert row["close"]["t"] == KO - 600 and row["close"]["home"] == round(.60 / 1.05, 4)   # the reading after the start is not the close
    LH._prune(KO + 30 * 86400)                       # the readings are gone; the archive row stays
    assert "nba|nba|knicks|celtics|2026-11-17" not in LH._hist and LH.archive()["nba|nba|knicks|celtics|2026-11-17"]["close"]["home"] == round(.60 / 1.05, 4)


def test_a_game_not_started_is_not_archived_and_three_way_prices_keep_the_draw():
    LH._hist.clear(); LH._archive.clear()
    LH._hist["soccer|eng.1|arsenal|fulham|2026-11-17"] = {"sport": "soccer", "lg": "eng.1", "home": "Arsenal", "away": "Fulham", "ko": KO,
                                                        "pts": [reading(KO - 3600, .5, .25, .3)]}
    LH._prune(KO - 60)
    assert not LH._archive
    LH._prune(KO + 60)
    c = LH._archive["soccer|eng.1|arsenal|fulham|2026-11-17"]["close"]
    assert abs(c["home"] + c["draw"] + c["away"] - 1) < 1e-3
