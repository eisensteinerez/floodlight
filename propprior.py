"""Floodlight · shrunk hit rates for player props (model/params/props_prior.json, fitted by tools/props_heldout.mjs).

A last-10 hit rate of 10 of 10 is not a 100% chance. Each stat has a Beta prior per side: m is how often that side of
a line cleared across all players in the real box scores the backtest read, and k (in games) is the strength that
predicted the next game best on the training part. The shrunk rate is (hits + k·m) / (games + k), with pushes left
out. A stat the backtest did not cover gets a weak, neutral prior (m = 50%, k = the median fitted k) and says so.

adjust(sport, stat, side, rec)  -> {"rate", "hit", "n", "k", "m", "prior": "fitted" | "neutral"} or None (no games)
market_side(offers, line, side) -> the market's no-vig chance for that side at that exact line (books averaged), or None
row_fields(sport, row)          -> the fields lab.py adds to a board row: adj (L5, L10, L20), pMkt and edgeMkt (points)
                                   for the board's side, and bySide {over, under: {adj10, pMkt, edgeMkt}} for either side
"""
import json
import os
import statistics

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model", "params", "props_prior.json")
_P = {"stats": None, "mtime": None}
# board stat keys that are the same count as a fitted stat: an anytime goal is goals at the 0.5 line
ALIAS = {"nhl:g1": "nhl:goals"}


def load(path=PATH):
    try:
        mt = os.path.getmtime(path)
    except OSError:
        return {}
    if _P["mtime"] != mt:
        try:
            with open(path) as f:
                _P["stats"] = (json.load(f) or {}).get("stats") or {}
        except (OSError, ValueError):
            _P["stats"] = {}
        _P["mtime"] = mt
    return _P["stats"] or {}


def prior(sport, stat, side, stats=None):
    S = load() if stats is None else stats
    key = f"{sport}:{stat}"
    p = S.get(ALIAS.get(key, key))
    if p and isinstance(p.get(side), (int, float)) and p.get("k"):
        return float(p[side]), float(p["k"]), "fitted"
    ks = [float(v["k"]) for v in S.values() if isinstance(v, dict) and v.get("k")]
    return 0.5, (statistics.median(ks) if ks else 10.0), "neutral"


def adjust(sport, stat, side, rec, stats=None):
    """rec: a hit-rate record {"hit", "n", "push"} (discord_bot.rate)."""
    if not rec:
        return None
    n = (rec.get("n") or 0) - (rec.get("push") or 0)
    if n <= 0:
        return None
    m, k, kind = prior(sport, stat, side, stats)
    h = rec.get("hit") or 0
    return {"rate": round((h + k * m) / (n + k), 4), "hit": h, "n": n, "k": k, "m": round(m, 4), "prior": kind}


def market_side(offers, line, side):
    ps = [o.get("pOver") for o in offers or [] if isinstance(o.get("pOver"), (int, float)) and o.get("line") == line]
    if not ps:
        return None
    p = sum(ps) / len(ps)
    return p if side == "over" else 1 - p


def row_fields(sport, r, stats=None):
    side, k = r.get("side"), r.get("k")
    adj = {w: adjust(sport, k, side, r.get(w), stats) for w in ("l5", "l10", "l20")}
    pm = market_side(r.get("offers"), r.get("line"), side)
    a = adj.get("l10")
    # both sides, so a pick that takes the other side of the board's line (edge.js picks the side the meter prefers)
    # gets its own record against its own price: the other side's hits are the games that neither pushed nor hit
    by = {}
    rec = r.get("l10") or {}
    for sd in ("over", "under"):
        if sd == side:
            o = rec
        elif rec.get("n"):
            o = {"hit": (rec.get("n") or 0) - (rec.get("push") or 0) - (rec.get("hit") or 0), "n": rec.get("n"), "push": rec.get("push") or 0}
        else:
            o = None
        aa = adjust(sport, k, sd, o, stats)
        ps = market_side(r.get("offers"), r.get("line"), sd)
        by[sd] = {"adj10": aa, "pMkt": None if ps is None else round(ps, 4), "edgeMkt": None if ps is None or not aa else round((aa["rate"] - ps) * 100, 1)}
    return {"adj": adj, "pMkt": None if pm is None else round(pm, 4),
            "edgeMkt": None if pm is None or not a else round((a["rate"] - pm) * 100, 1), "bySide": by}
