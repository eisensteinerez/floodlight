"""Calibration gap report: what the model said against what happened, read-only.

Reads the same two ledgers the Track record reads (record.py's record.json for match forecasts, propbook.py's
propbook.json for player props) and writes a Markdown report. It never writes to a ledger, never grades, never calls
an outside service. Inputs, in order of preference:
  --record FILE / --props FILE   a saved answer of /api/record?receipts=1 and /api/props/record?receipts=1
                                 (the {"entries": [...]} shape) or the raw ledger files (a dict keyed by pick)
  otherwise                      the local cache folder (.floodlight-cache/record.json, propbook.json), read only

  python tools/calibration_gap.py --out docs/calibration-gap-2026-12-08.md

For every graded pick (a hit or a miss; push, void and not graded are left out, as on the site) and per sport, pick
type, source, model version, probability range, time before start and model-market disagreement it reports: n, mean
stated chance, actual hit rate, Wilson 95% interval, Brier score and log loss, and the same scores for the market's
chance (where one was saved) and for "always the favourite".
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAL = [(0, 50, "Under 50%"), (50, 60, "50–59%"), (60, 70, "60–69%"), (70, 80, "70–79%"), (80, 90, "80–89%"), (90, 101, "90%+")]
LEAD = [(0, 3600, "Under 1 hour"), (3600, 6 * 3600, "1–6 hours"), (6 * 3600, 86400, "6–24 hours"), (86400, 1e12, "Over a day")]
GAP = [(0, 5, "Under 5 points"), (5, 10, "5–9 points"), (10, 1e9, "10+ points")]
LG = {"nfl": "NFL", "fbs": "College football", "fcs": "College football (FCS)", "ufl": "UFL"}
PROP_SPORT = {"nba": "NBA", "wnba": "WNBA", "nfl": "NFL", "nhl": "NHL", "mlb": "MLB", "soccer": "Soccer"}


# ---------- the arithmetic (unit-tested in tests/test_calibration_gap.py) ----------
def wilson(k, n, z=1.96):
    """Wilson score interval for k successes in n trials, or None for n = 0."""
    if not n:
        return None
    p, z2 = k / n, z * z
    d = 1 + z2 / n
    c = (p + z2 / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / d
    return max(0.0, c - h), min(1.0, c + h)


def brier(ps, ys):
    """Mean squared error of probabilities ps against outcomes ys (1 hit, 0 miss)."""
    return sum((p - y) ** 2 for p, y in zip(ps, ys)) / len(ps) if ps else None


def log_loss(ps, ys, eps=1e-6):
    """Mean negative log likelihood, probabilities clipped to [eps, 1 - eps]."""
    if not ps:
        return None
    t = 0.0
    for p, y in zip(ps, ys):
        p = min(1 - eps, max(eps, p))
        t -= math.log(p) if y else math.log(1 - p)
    return t / len(ps)


def z_gap(said, rate, n):
    """How many standard errors the actual rate is below (positive) the stated one, under the stated chance."""
    if not n or said is None or said <= 0 or said >= 1:
        return None
    return (said - rate) / math.sqrt(said * (1 - said) / n)


def band(bands, v):
    if v is None:
        return None
    return next((label for lo, hi, label in bands if lo <= v < hi), None)


# ---------- the ledgers, as one list of graded picks ----------
def _entries(data):
    if isinstance(data, dict) and isinstance(data.get("entries"), list):
        return data["entries"]
    if isinstance(data, dict):
        return [dict(v, key=v.get("key", k)) for k, v in data.items() if isinstance(v, dict)]
    return data if isinstance(data, list) else []


def _read(path):
    try:
        return json.loads(Path(path).read_text())
    except FileNotFoundError:
        return None


def _version(e):
    rc = e.get("receipt") or {}
    first = e.get("first") or {}
    mi = e.get("modelInfo") if isinstance(e.get("modelInfo"), dict) else {}   # saved since Prompt 6
    for v in (mi.get("model_version"), e.get("model_version"), rc.get("model_version") if isinstance(rc, dict) else None, first.get("model_version")):
        if isinstance(v, str) and v:
            return v
    return "Not recorded"


def from_match(e, now):
    """A graded match forecast (server forecaster.py, copied and locked by record.py at kick-off)."""
    if e.get("test") or e.get("result") not in ("won", "lost") or not e.get("ko") or e["ko"] > now or e.get("top") is None:
        return None
    mk = e.get("market") if isinstance(e.get("market"), dict) else {}
    m = mk.get(e.get("pick")) if isinstance(mk.get(e.get("pick")), (int, float)) else None
    fav = None
    if mk and isinstance(e.get("final"), list) and len(e["final"]) == 2:
        h, a = e["final"]
        winner = "home" if h > a else "away" if a > h else "draw"
        side, p = max(((k, v) for k, v in mk.items() if isinstance(v, (int, float))), key=lambda kv: kv[1], default=(None, None))
        if side:
            fav = (p, 1 if side == winner else 0)
    first = e.get("first") or (e.get("readings") or [{}])[0] or {}
    made = e.get("made") or first.get("at")
    return {"type": "Game", "sport": "Soccer" if e.get("sport") == "soccer" else LG.get(e.get("lg"), "Football"),
            "source": "Server (forecaster.py)", "version": _version(e), "p": e["top"], "y": 1 if e["result"] == "won" else 0,
            "mkt": m, "fav": fav, "lead": (e["ko"] - made) if made else None}


def from_prop(e, now):
    """A graded player prop (the chance the Predictions page showed when it first logged the line; propbook.py)."""
    if e.get("test") or e.get("result") not in ("won", "lost") or not e.get("start") or e["start"] > now:
        return None
    first = e.get("first") or {}
    p = e.get("ours", first.get("ours"))
    if p is None:
        return None
    m = e.get("market", first.get("market"))
    y = 1 if e["result"] == "won" else 0
    fav = (max(m, 1 - m), y if m >= 0.5 else 1 - y) if isinstance(m, (int, float)) else None
    made = e.get("made") or first.get("at")
    return {"type": "Prop", "sport": PROP_SPORT.get(e.get("sport"), e.get("sport") or "Other"), "source": "Page model (props, logged by propbook.py)",
            "version": _version(e), "p": p, "y": y, "mkt": m if isinstance(m, (int, float)) else None, "fav": fav,
            "lead": (e["start"] - made) if made else None}


def load(record=None, props=None, now=None):
    now = now or time.time()
    cache = ROOT / ".floodlight-cache"
    rec = _read(record) if record else _read(cache / "record.json")
    pro = _read(props) if props else _read(cache / "propbook.json")
    rows = [r for r in (from_match(e, now) for e in _entries(rec)) if r] + [r for r in (from_prop(e, now) for e in _entries(pro)) if r]
    return rows, {"record": rec is not None, "props": pro is not None}


# ---------- the tables ----------
def summarise(rows):
    n = len(rows)
    if not n:
        return None
    k = sum(r["y"] for r in rows)
    said = sum(r["p"] for r in rows) / n
    iv = wilson(k, n)
    mk = [r for r in rows if r["mkt"] is not None]
    fv = [r for r in rows if r["fav"]]
    return {"n": n, "won": k, "said": said, "rate": k / n, "lo": iv[0], "hi": iv[1], "z": z_gap(said, k / n, n),
            "brier": brier([r["p"] for r in rows], [r["y"] for r in rows]), "ll": log_loss([r["p"] for r in rows], [r["y"] for r in rows]),
            "mkt_n": len(mk), "mkt_brier": brier([r["mkt"] for r in mk], [r["y"] for r in mk]),
            "model_brier_on_mkt": brier([r["p"] for r in mk], [r["y"] for r in mk]),
            "mkt_ll": log_loss([r["mkt"] for r in mk], [r["y"] for r in mk]),
            "fav_n": len(fv), "fav_rate": sum(r["fav"][1] for r in fv) / len(fv) if fv else None,
            "fav_brier": brier([r["fav"][0] for r in fv], [r["fav"][1] for r in fv])}


def pct(v, d=0):
    return "–" if v is None else f"{v * 100:.{d}f}%"


def num(v, d=3):
    return "–" if v is None else f"{v:.{d}f}"


HEAD = "| {} | n | Said | Won | 95% range | Gap (SE) | Brier | Log loss | Market Brier (n) | Favourite won (n) |\n|---|---:|---:|---:|---|---:|---:|---:|---:|---:|"


def table(title, groups):
    out = [HEAD.format(title)]
    for name, rows in groups:
        s = summarise(rows)
        if not s:
            continue
        out.append(f"| {name} | {s['n']} | {pct(s['said'])} | {pct(s['rate'])} | {pct(s['lo'])}–{pct(s['hi'])} | {num(s['z'], 1)} | {num(s['brier'])} | {num(s['ll'])} | "
                   f"{num(s['mkt_brier'])} ({s['mkt_n']}) | {pct(s['fav_rate'])} ({s['fav_n']}) |")
    return "\n".join(out)


def by(rows, key, order=None):
    g = {}
    for r in rows:
        k = key(r)
        if k is not None:
            g.setdefault(k, []).append(r)
    keys = [o for o in order if o in g] if order else sorted(g, key=lambda k: -len(g[k]))
    return [(k, g[k]) for k in keys]


def report(rows, found, today):
    lines = [f"# Calibration gap, {today}", "",
             "Read-only analysis of graded picks: the chance we gave against the share that won. Push, void and not graded "
             "picks are left out, as on the site. *Gap (SE)* is how many standard errors the actual rate sits below the stated "
             "one (positive means over-confident). *Market Brier* scores the market's chance on the picks that saved one; "
             "*Favourite won* is the hit rate of always taking the market favourite on the same games or lines.", ""]
    if not rows:
        lines += ["**No graded picks were found.** Ledgers read: "
                  f"record {'found' if found['record'] else 'not found'}, props {'found' if found['props'] else 'not found'}. "
                  "Run this on the server (or point --record / --props at saved /api/record?receipts=1 answers) to fill the tables.", ""]
        return "\n".join(lines)
    lines += ["## All graded picks", "", table("Set", [("All", rows)]), "",
              "## By sport", "", table("Sport", by(rows, lambda r: r["sport"])), "",
              "## By pick type", "", table("Type", by(rows, lambda r: r["type"])), "",
              "## By source", "", table("Source", by(rows, lambda r: r["source"])), "",
              "## By model version", "", table("Version", by(rows, lambda r: r["version"])), "",
              "## Reliability buckets", "", table("We said", by(rows, lambda r: band(CAL, r["p"] * 100), [c[2] for c in CAL])), "",
              "## Time before start", "", table("Published", by(rows, lambda r: band(LEAD, r["lead"]) or "Not recorded", [c[2] for c in LEAD] + ["Not recorded"])), "",
              "## Model and market disagreement", "",
              table("Gap to market", by(rows, lambda r: band(GAP, abs(r["p"] - r["mkt"]) * 100) if r["mkt"] is not None else "No market saved", [c[2] for c in GAP] + ["No market saved"])), "",
              "## Where the gap sits", ""]
    lines += concentration(rows)
    return "\n".join(lines)


def concentration(rows):
    """Plain sentences: which slice carries most of the shortfall (expected hits minus actual hits)."""
    out = []
    total = sum(r["p"] - r["y"] for r in rows)
    for title, groups in (("probability range", by(rows, lambda r: band(CAL, r["p"] * 100))), ("sport", by(rows, lambda r: r["sport"])),
                          ("time before start", by(rows, lambda r: band(LEAD, r["lead"]) or "Not recorded")),
                          ("model and market disagreement", by(rows, lambda r: band(GAP, abs(r["p"] - r["mkt"]) * 100) if r["mkt"] is not None else "No market saved"))):
        short = sorted(((k, sum(r["p"] - r["y"] for r in xs), len(xs)) for k, xs in groups), key=lambda x: -x[1])
        if short and total > 0:
            k, s, n = short[0]
            out.append(f"- By {title}: **{k}** carries {s:.1f} of the {total:.1f} missing hits ({s / total:.0%}) from {n} picks.")
    if total <= 0:
        out.append(f"- There is no shortfall: actual hits are {-total:.1f} above what the stated chances imply.")
    s = summarise(rows)
    out += ["", f"With {s['n']} graded picks the 95% range for the hit rate is {pct(s['lo'])} to {pct(s['hi'])} "
                f"(about ±{(s['hi'] - s['lo']) * 50:.0f} points). A slice of 30 picks has a range about ±17 points wide, so a "
                "per-sport or per-bucket gap is a lead to test in the backtest, not a finding."]
    return out


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    a.add_argument("--record")
    a.add_argument("--props")
    a.add_argument("--out", default=str(ROOT / "docs" / f"calibration-gap-{time.strftime('%Y-%m-%d')}.md"))
    a.add_argument("--now", type=float, default=None, help="treat this Unix time as now (for saved fixtures)")
    o = a.parse_args(argv)
    rows, found = load(o.record, o.props, o.now)
    text = report(rows, found, time.strftime("%Y-%m-%d"))
    if o.out == "-":
        sys.stdout.write(text + "\n")
    else:
        Path(o.out).write_text(text + "\n")
        print(f"wrote {o.out}: {len(rows)} graded picks")


if __name__ == "__main__":
    main()
