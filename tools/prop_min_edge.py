"""Minimum edge per prop market, from the calibration buckets of the graded props record.

  python3 tools/prop_min_edge.py --props props.json [--now EPOCH] [--write]

A market is sport, stat and line bucket (recordstats.line_bucket: 0.5, 1.5, 2.5–4.5, 5.5–9.5, 10–19.5, 20+). Our chance
on a group of graded picks is compared with what happened in the Track record's reliability buckets (recordstats.CAL:
under 50%, 50–59% ...); the gap is the pick-weighted average of (said − won) over the buckets, in points.
When we said more than happened, an edge smaller than that gap is the gap, not an edge: it becomes the market's minimum
edge (market.js MIN_EDGE). A level is used only with 30+ graded picks in such buckets; below that the market falls back
to its sport and line bucket, then its sport, then "all": every prop with no level of its own (flagged small under 30). A gap below 0 (we said less than happened) sets no minimum.

--write saves model/params/prop_min_edge.json; tests/test_prop_min_edge.py checks market.js carries the same table.
Read-only otherwise: no grading, no outside service. Prints the table only, never the record's entries.
"""
import argparse
import json
import os
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "tools"))
import recordstats as RS  # noqa: E402
import props_record as PR  # noqa: E402

PATH = os.path.join(ROOT, "model", "params", "prop_min_edge.json")
MIN_N = 30


def gap(rs, now):
    """(gap in points or None, picks used, said, won): every reliability bucket, weighted by its picks."""
    bs = [b for b in RS.reliability(rs, now) if b["n"] and b["said"] is not None]
    n = sum(b["n"] for b in bs)
    if not n:
        return None, 0, None, None
    said = sum(b["said"] * b["n"] for b in bs) / n
    won = sum(b["won"] for b in bs) / n
    return round((said - won) * 100, 1), n, round(said, 4), round(won, 4)


LEVELS = {"market": lambda r: f"{r['sp']}:{r['k']}:{RS.line_bucket(r['line'])}", "sportLine": lambda r: f"{r['sp']}:{RS.line_bucket(r['line'])}",
          "sport": lambda r: r["sp"]}


def table(rs, now, min_n=MIN_N):
    out = {}
    for name, key in LEVELS.items():
        g = {}
        for r in rs:
            g.setdefault(key(r), []).append(r)
        for k, xs in g.items():
            gp, n, said, won = gap(xs, now)
            if gp is not None and n >= min_n:
                out[k] = {"min": max(0, round(gp)), "gap": gp, "n": n, "graded": len(xs), "said": said, "won": won, "level": name}
    # "all": the props that have no level of their own (so one sport's misses don't set another sport's minimum)
    rest = [r for r in rs if not any(key(r) in out for key in LEVELS.values())]
    gp, n, said, won = gap(rest, now)
    if gp is not None:   # under 30 picks it is shown but sets no minimum
        out["all"] = {"min": max(0, round(gp)) if n >= min_n else 0, "gap": gp, "n": n, "graded": len(rest), "said": said, "won": won, "level": "all",
                      **({"small": True} if n < min_n else {})}
    return dict(sorted(out.items()))


def lookup(T, sport, k, line):
    for key in (f"{sport}:{k}:{RS.line_bucket(line)}", f"{sport}:{RS.line_bucket(line)}", sport, "all"):
        if key in T:
            return key, T[key]["min"]
    return None, 0


def run(E, now=None):
    now = now or time.time()
    rs = PR.rows(E, now)
    return {"version": "prop-min-edge-1", "generated": time.strftime("%Y-%m-%d", time.gmtime(now)), "graded": len(rs),
            "source": "tools/prop_min_edge.py on the graded props record (/api/props/record): said against won in the reliability buckets",
            "rule": f"min = max(0, round(said - won)) in points over the reliability buckets; a level needs {MIN_N}+ graded picks, "
                    "else the market falls back to sport and line bucket, sport, then all props without a level of their own",
            "markets": table(rs, now)}


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--props", required=True)
    a.add_argument("--now", type=float)
    a.add_argument("--write", action="store_true")
    x = a.parse_args()
    R = run(PR.entries(x.props), x.now)
    if x.write:
        json.dump(R, open(PATH, "w"), indent=1, ensure_ascii=False)
        open(PATH, "a").write("\n")
    print(json.dumps(R, indent=1, ensure_ascii=False))
