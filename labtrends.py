"""Floodlight Lab · the research pool behind Trend Finder, Streaks, Matchups and the splits module.

GET /api/lab/pool?sport=nba returns, for the players with posted lines today, their recent game logs (every stat the
Lab already reads) and their lines, each marked open or not by the verified market service's own rule (markets.evaluate,
read only: nothing is recorded, so the board's market record is never touched). The pages compute every trend, streak,
defense-vs-position cell and split from this one answer (trendcore.js), so filtering is instant and a shared address
always reproduces the same result.

No new data source: the lines are the ones the board reads (discord_bot.dfs_lines) and the games are the ones the Lab
player screen reads (discord_bot.load_player, deepened like the board). Cached for 15 minutes, like the board.

Shape (compact, columns once):
  {sport, at, fetched, cols: [stat keys], labels: {key: label},
   players: [{name, team, teamName, opp, pos, photo, fid, start, lines: [{k, line, books, open, start, why}],
              g: [[when, oppAbbr, home (1/0/None), res ('W'/'L'/'D'/''), minutes, v1, v2, ...]]}]}
  g is newest first; v1.. follow cols, None where the stat wasn't recorded.
"""
import concurrent.futures as cf
import time

import discord_bot as bot
import markets
import players
import teamcheck

TTL = 900
MAX_PLAYERS = 40      # the players with the most posted lines: the ones people are actually researching
MAX_GAMES = 82        # a season's worth for each player


def _when(d):
    try:
        return d.isoformat()[:16]
    except AttributeError:
        return str(d or "")[:16]


def _num(x):
    if x is None:
        return None
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return int(x) if x.is_integer() else round(x, 2)


def _rows(sport, lines):
    """The posted lines grouped per (player, stat), the board's way: PrizePicks' standard line, else the most common."""
    sd = bot.STAT[bot.stat_sport(sport)]
    rows = {}
    for x in lines or []:
        k = bot.stat_key(sport, x.get("stat"))
        if not k or sd[k]["deep"] or k in ("dd", "g1"):
            continue
        r = rows.setdefault((bot.norm(x["player"]), k), {"player": x["player"], "team": x.get("team"), "opp": x.get("opp"), "k": k, "offers": [], "side": "over"})
        r["offers"].append(x)
    for r in rows.values():
        std = next((x for x in r["offers"] if x.get("book") == "prizepicks" and x.get("kind") in (None, "standard")), None)
        if std:
            r["line"] = std["line"]
        else:
            cnt = {}
            for x in r["offers"]:
                cnt[x["line"]] = cnt.get(x["line"], 0) + 1
            r["line"] = max(cnt, key=cnt.get)
    return rows


def _ctx(sport, d):
    """The verified market service's context for evaluate(), read without recording anything."""
    markets._load()
    fetched = markets.ts(d.get("fetched")) or None
    errors = d.get("errors") or {}
    books = {o.get("book") for o in d.get("lines") or [] if o.get("book")} | set(errors) | {"prizepicks", "sleeper"}
    return {"now": markets.D["now"](), "sport": sport, "schedule": markets._schedule(sport), "injuries": markets._injuries(sport),
            "providers": {b: {"ok": b not in errors, "at": fetched, "error": errors.get(b, "")} for b in books}, "seen": markets.S.get("seen") or {}}


def _open(sport, r, ctx):
    try:
        import lab
        row = dict(r, **lab._who(sport, r))
        rv = markets.evaluate(row, ctx)[0]
        return rv["status"] == "open", ("" if rv["status"] == "open" else rv.get("reason") or rv.get("label") or ""), rv.get("start")
    except Exception as e:
        return False, f"Not checked ({type(e).__name__})", None


def build(sport):
    if sport not in bot.SPORTS:
        raise LookupError("Pick a sport.")
    import lab   # lab imports this module lazily; the deepening and photo helpers are the Lab's own
    d = bot.dfs_lines(sport)
    rows = _rows(sport, d.get("lines"))
    per = {}
    for r in rows.values():
        per.setdefault(bot.norm(r["player"]), []).append(r)
    order = sorted(per, key=lambda n: -len(per[n]))[:MAX_PLAYERS]
    defs = [(k, s) for k, s in bot.STAT[bot.stat_sport(sport)].items() if not s["deep"]]
    cols = [k for k, _ in defs]
    ctx = _ctx(sport, d)

    def one(n):
        first = per[n][0]
        try:
            p = bot.load_player(sport, first["player"], first.get("team"))
            if sport != "soccer" and len(p["games"]) < 60:
                p = lab._deeper(sport, p)
        except Exception:
            return None
        g = []
        for x in p["games"][:MAX_GAMES]:
            vals = []
            for _, s in defs:
                try:
                    vals.append(_num(s["get"](x)))
                except Exception:
                    vals.append(None)
            if all(v is None for v in vals):
                continue
            h = x.get("home")
            opp = x.get("oppAbbr") or ""
            g.append([_when(x.get("date")), teamcheck.canon(sport, opp) or opp or (x.get("opp") or "")[:4].upper(), None if h is None else int(bool(h)),
                      x.get("res") or "", _num(x.get("min"))] + vals)
        if len(g) < 5:
            return None
        rec = players.get(p["fid"], False) if p.get("fid") and sport in players.SPORTS else None
        lines, start = [], None
        for r in per[n]:
            r = dict(r, fid=p.get("fid") or "")
            ok, why, st = _open(sport, r, ctx)
            st = st or markets.ts(next((o.get("start") for o in r["offers"] if o.get("start")), None))
            start = start or st
            lines.append({"k": r["k"], "line": r["line"], "books": sorted({o.get("book") for o in r["offers"] if o.get("book")}), "open": ok, "why": why,
                          "start": int(st) if st else None})
        team = (rec or {}).get("teamAbbr") or teamcheck.canon(sport, first.get("team")) or (first.get("team") or "")
        return {"name": p["name"], "team": team, "teamName": (rec or {}).get("teamName") or p.get("team") or "",
                "opp": teamcheck.canon(sport, first.get("opp")) or (first.get("opp") or ""), "pos": (rec or {}).get("pos") or "",
                "photo": lab.img_url((rec or {}).get("photo") or p.get("photo")), "fid": p.get("fid") or "", "start": int(start) if start else None,
                "lines": lines, "g": g}

    with cf.ThreadPoolExecutor(4) as ex:
        out = [x for x in ex.map(one, order) if x]
    return {"sport": sport, "at": int(time.time()), "fetched": d.get("fetched"), "cols": cols, "labels": {k: s["l"] for k, s in defs},
            "players": out, "errors": sorted((d.get("errors") or {}).keys())}


def pool(sport):
    if sport in ("ufc", "boxing"):
        return {"sport": sport, "at": int(time.time()), "cols": [], "labels": {}, "players": [], "note": "Fights have no player props, so there are no trends to find."}
    return bot.memo(("labpool", sport), TTL, lambda: build(sport))
