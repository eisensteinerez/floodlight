"""The combination step on the server: the same fitted stacks as model/blend.js (tests/test_blend.py checks they agree).

stack(key, inputs, fallback) -> (chance, 'fitted' | 'default'). A stack fitted by tools/fit_stack.mjs is
s(b0 + b1 logit(model) + b2 logit(market) + b3 logit(espn)) for one key ('nfl', 'soccer:home', ...) and one set of inputs
present ('model+market', 'model+market+espn'); it is saved in model/params/stack.json only when held-out graded games
showed it beat the hand-set weights. With no saved stack (the shipped file is empty) the fallback, the forecaster's own
hand-set weights, runs unchanged. A plain mix saved as {"mix": w} (tools/market_blend.mjs) is w*model + (1 - w)*market,
read only when the inputs are exactly model+market, as in model/blend.js; mix 0 publishes the market's chance alone.
"""
import json
import math
from pathlib import Path

PATH = Path(__file__).resolve().parent / "model" / "params" / "stack.json"
NAMES = ("model", "market", "espn")
EPS = 1e-6
_cache = {"mtime": None, "params": None}


def load(path=PATH):
    try:
        mt = path.stat().st_mtime
    except OSError:
        return None
    if _cache["mtime"] != mt:
        try:
            j = json.loads(path.read_text())
        except (OSError, ValueError):
            j = None
        _cache.update(mtime=mt, params=j if isinstance(j, dict) and (j.get("stacks") or j.get("gap")) else None)
    return _cache["params"]


def _logit(p):
    q = min(1 - EPS, max(EPS, p))
    return math.log(q / (1 - q))


def stack(key, inputs, fallback, params=None):
    P = params if params is not None else load()
    have = [n for n in NAMES if isinstance(inputs.get(n), (int, float)) and not isinstance(inputs.get(n), bool) and math.isfinite(inputs[n])]
    g = (((P or {}).get("stacks") or {}).get(key) or {}).get("+".join(have))
    # a plain weighted mix of the model and the market; mix 0 is the market's chance alone
    w = (g or {}).get("mix")
    if have == ["model", "market"] and isinstance(w, (int, float)) and not isinstance(w, bool) and 0 <= w <= 1:
        return w * inputs["model"] + (1 - w) * inputs["market"], "fitted"
    if g and isinstance(g.get("b"), list) and len(g["b"]) == len(have) + 1:
        z = g["b"][0] + sum(g["b"][i + 1] * _logit(inputs[n]) for i, n in enumerate(have))
        return 1 / (1 + math.exp(-z)), "fitted"
    return fallback(), "default"
