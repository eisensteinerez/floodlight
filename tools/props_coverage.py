"""Props coverage: for each sport, how many posted lines reach the board with a price we can turn into an edge.

  python3 tools/props_coverage.py [--sports nba,nfl,nhl,mlb,wnba,soccer]

Read-only, the board's own sources (dfs.lines: PrizePicks and Sleeper) and its own steps (discord_bot.props_board).
Prints counts only, never the lines themselves: per book, lines read and lines with both sides priced (pOver); stat
names the board doesn't know (they never reach it); board rows, and rows with a two-sided price at the row's own line
(only those can have an edge in edge.js), per stat.
"""
import argparse
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import dfs  # noqa: E402
import discord_bot as bot  # noqa: E402


def sport_report(sport, count=24):
    d = dfs.lines(sport)
    L = d.get("lines") or []
    books = collections.Counter(x.get("book") for x in L)
    priced = collections.Counter(x.get("book") for x in L if x.get("pOver") is not None)
    unknown = collections.Counter(x.get("stat") for x in L if not bot.stat_key(sport, x.get("stat")))
    known = collections.Counter(bot.stat_key(sport, x.get("stat")) for x in L if bot.stat_key(sport, x.get("stat")))
    out = {"sport": sport, "errors": d.get("errors"), "stale": d.get("stale"), "lines": len(L), "byBook": dict(books), "pricedByBook": dict(priced),
           "unknownStats": dict(unknown.most_common(25)), "knownStats": dict(known.most_common(25))}
    try:
        b = bot.props_board(sport, count=count)
    except Exception as e:
        out["board"] = {"error": f"{type(e).__name__}: {e}"[:200]}
        return out
    rows = b.get("rows") or []
    at_line = lambda r: [o for o in r.get("offers") or [] if o.get("pOver") is not None and o.get("line") == r.get("line")]
    any_price = lambda r: [o for o in r.get("offers") or [] if o.get("pOver") is not None]
    by = collections.defaultdict(lambda: {"rows": 0, "edge": 0, "pricedOtherLine": 0, "noPrice": 0})
    for r in rows:
        g = by[r["k"]]
        g["rows"] += 1
        if at_line(r):
            g["edge"] += 1
        elif any_price(r):
            g["pricedOtherLine"] += 1
        else:
            g["noPrice"] += 1
    out["board"] = {"candidates": b.get("lines"), "rows": len(rows), "withEdge": sum(1 for r in rows if at_line(r)),
                    "byStat": {k: dict(v) for k, v in by.items()},
                    "lineSource": dict(collections.Counter("prizepicks" if any(o.get("book") == "prizepicks" for o in r.get("offers") or []) else "sleeper only" for r in rows))}
    return out


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--sports", default="nba,nfl,nhl,mlb,wnba,soccer")
    a.add_argument("--count", type=int, default=24)
    x = a.parse_args()
    for s in x.sports.split(","):
        try:
            print(json.dumps(sport_report(s, x.count)))
        except Exception as e:
            print(json.dumps({"sport": s, "error": f"{type(e).__name__}: {e}"[:200]}))
