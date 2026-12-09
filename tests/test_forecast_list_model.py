"""forecaster.upcoming() (/api/forecast/list) carries the model's own chances next to the published ones, in the same
shape as "probs", so the Games board can show "Market X%" and "Floodlight model Y%" from one row.
Run: python3 -m pytest tests/test_forecast_list_model.py"""
import os
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import forecaster as F  # noqa: E402


def _with(tracked, forecasts):
    old = dict(F.TRACKED), dict(F.FORECASTS)
    F.TRACKED.clear(); F.TRACKED.update(tracked)
    F.FORECASTS.clear(); F.FORECASTS.update(forecasts)
    try:
        return {e["key"]: e for e in F.upcoming()}
    finally:
        F.TRACKED.clear(); F.TRACKED.update(old[0])
        F.FORECASTS.clear(); F.FORECASTS.update(old[1])


def test_model_field_soccer_football_and_missing():
    ko = time.time() + 3600
    snap = lambda **k: {"stage": "now", "at": time.time(), "pick": "home", "top": .5, **k}
    out = _with(
        {"s": {"sport": "soccer", "id": "1", "ko": ko}, "b": {"sport": "football", "lg": "nba", "id": "2", "ko": ko},
         "x": {"sport": "football", "lg": "nfl", "id": "3", "ko": ko}},
        {"s": {"snaps": [snap(final={"home": .5, "draw": .3, "away": .2}, market={"home": .5, "draw": .3, "away": .2},
                              model={"home": .41234, "draw": .3, "away": .28766})]},
         "b": {"snaps": [snap(final={"home": .62, "away": .38}, market={"pH": .62}, model={"margin": 3.1, "pH": .58, "total": 221})]},
         "x": {"snaps": [snap(final={"home": .55, "away": .45})]}})
    assert out["s"]["model"] == {"home": .412, "draw": .3, "away": .288}
    assert out["b"]["model"] == {"home": .58, "away": .42}
    assert out["x"]["model"] is None
    assert out["s"]["probs"] == {"home": .5, "draw": .3, "away": .2}
