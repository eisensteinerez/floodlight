"""Props coverage: for each sport, how many posted lines reach the board with a price we can turn into an edge.

  python3 tools/props_coverage.py [--sports nba,nfl,nhl,mlb,wnba,soccer]

Read-only (a scratch cache folder), the board's own sources (dfs.lines: PrizePicks and Sleeper) and its own steps (discord_bot.props_board).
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


def _wire():
    """The server's own loaders, as server.py hands them to the bot when it starts (no Discord, no port)."""
    import server
    bot.D.update(fetch=server.fetch, similar=server.similar, fm_player=server.fm_player, fm_matchstats=server.fm_matchstats,
                 fm_lineup=server.fm_lineup, odds=server.odds, dfs=server.dfs, fm_team=server.fm_team)
    import tempfile
    from pathlib import Path
    import markets
    markets.setup(file=Path(tempfile.mkdtemp()) / "markets.json",
                  schedule=markets.espn_schedule(bot.get_json, bot.ESPN, bot.ESPN_PATH),
                  injuries=markets.espn_injuries(bot.get_json, bot.ESPN, bot.ESPN_PATH, markets.injury_level))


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
        import lab
        b = lab._board_fetch(sport, count)
    except Exception as e:
        out["board"] = {"error": f"{type(e).__name__}: {e}"[:200]}
        b = None
    try:
        import labtrends
        t = labtrends.build(sport)
        L2 = [ln for p in t.get("players") or [] for ln in p["lines"]]
        out["trends"] = {"players": len(t.get("players") or []), "lines": len(L2), "open": sum(1 for x in L2 if x["open"]),
                         "pOver": sum(1 for x in L2 if x.get("pOver") is not None), "slate": t.get("slate"), "fallback": t.get("fallback"),
                         "closedWhy": dict(collections.Counter((x.get("why") or "")[:60] for x in L2 if not x["open"]).most_common(6))}
    except Exception as e:
        out["trends"] = {"error": f"{type(e).__name__}: {e}"[:200]}
    if b is None:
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
    _wire()
    a = argparse.ArgumentParser()
    a.add_argument("--sports", default="nba,nfl,nhl,mlb,wnba,soccer")
    a.add_argument("--count", type=int, default=24)
    x = a.parse_args()
    for s in x.sports.split(","):
        try:
            print(json.dumps(sport_report(s, x.count)))
        except Exception as e:
            print(json.dumps({"sport": s, "error": f"{type(e).__name__}: {e}"[:200]}))
