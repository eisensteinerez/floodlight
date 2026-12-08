"""Calibration on the server: the same fitted maps as model/calibrate.js, applied to the chance of the picked side.

The maps are fitted by tools/fit_calibration.mjs and saved in model/params/calibration.json, only for groups where the
held-out picks showed a win on log loss and Brier score without a worse calibration error. A group with no saved fit
is left exactly as it is, so the shipped (empty) file changes nothing. tests/test_calibration.py checks that this file
and model/calibrate.js give the same numbers.
"""
import json
import math
from pathlib import Path

PATH = Path(__file__).resolve().parent / "model" / "params" / "calibration.json"
EPS, LO, HI = 1e-6, .01, .99
_cache = {"mtime": None, "params": None}


def load(path=PATH):
    """The saved maps, re-read when the file changes; None when there are none."""
    try:
        mt = path.stat().st_mtime
    except OSError:
        return None
    if _cache["mtime"] != mt:
        try:
            j = json.loads(path.read_text())
        except (OSError, ValueError):
            j = None
        _cache.update(mtime=mt, params=j if isinstance(j, dict) and j.get("groups") else None)
    return _cache["params"]


def _logit(p):
    q = min(1 - EPS, max(EPS, p))
    return math.log(q / (1 - q))


def _sig(z):
    return 1 / (1 + math.exp(-z))


def _bound(p):
    return min(HI, max(LO, p))


def map_p(g, p, ev=None):
    m = (g or {}).get("method")
    if not m or not isinstance(p, (int, float)):
        return p
    if m == "temperature":
        return _bound(_sig(g["T"] * _logit(p)))
    if m == "platt":
        return _bound(_sig(g["a"] * _logit(p) + g["b"]))
    if m == "shrink":
        w = ev / (ev + g["k"]) if g.get("k") is not None and ev is not None and ev >= 0 and (ev + g["k"]) > 0 else g["w"]
        return _bound(g["r"] + (p - g["r"]) * w)
    if m == "isotonic":
        xs, ys = g.get("x") or [], g.get("y") or []
        if not xs:
            return p
        if p <= xs[0]:
            return _bound(ys[0])
        if p >= xs[-1]:
            return _bound(ys[-1])
        i = 1
        while xs[i] < p:
            i += 1
        f = (p - xs[i - 1]) / ((xs[i] - xs[i - 1]) or 1)
        return _bound(ys[i - 1] + f * (ys[i] - ys[i - 1]))
    return p


def chain(key):
    parts = [x for x in str(key or "").split(":") if x]
    return [":".join(parts[:i]) for i in range(len(parts), 0, -1)] + ["all"]


def apply(key, p, ev=None, params=None):
    """(calibrated chance, method or None, the group used or None)."""
    P = params if params is not None else load()
    groups = (P or {}).get("groups") or {}
    for k in chain(key):
        g = groups.get(k)
        if g and g.get("method"):
            return map_p(g, p, ev), g["method"], k
    return p, None, None


def pick_side(key, p, ev=None, params=None, floor=.5):
    """The picked side's chance, calibrated; a pick at or above 50% stays at least 50% (it remains the model's side)."""
    q, m, k = apply(key, p, ev, params)
    if m and p >= floor and q < floor:
        q = floor
    return q, m, k


def version_tag(params=None):
    P = params if params is not None else load()
    return "+" + str((P or {}).get("version") or "cal-1")
