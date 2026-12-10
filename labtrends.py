"""Floodlight Lab · the research pool behind Trend Finder, Streaks, Matchups and the splits module.

GET /api/lab/pool?sport=nba returns, for the players with posted lines today, their recent game logs (every stat the
Lab already reads) and their lines, each marked open or not by the verified market service's own rule (markets.evaluate,
read only: nothing is recorded, so the board's market record is never touched). The pages compute every trend, streak,
defense-vs-position cell and split from this one answer (trendcore.js), so filtering is instant and a shared address
always reproduces the same result.

No new data source: the lines are the ones the board reads (discord_bot.dfs_lines) and the games are the ones the Lab
player screen reads (discord_bot.load_player, deepened like the board). Cached for 15 minutes, like the board, and
cached-first like the board (live review of v1.110: Matchups and Splits said "Today's update didn't load" after a
deploy, because the first read after a restart built 40 players' logs while the page's 45 s timer ran, and the pool
also fell out of the shared memo when it filled): an answer up to 6 hours old comes back at once while one fresh read
runs behind it, the last answer per sport is kept on disk so a restart serves it at once, and a second visitor waits
for the read already running instead of starting another. A kept answer says stale: true; its lines whose game has
started since are marked closed, the same way the page treats its own saved copy. A read with nothing kept answers within
25 seconds with the players read so far (partial: {read, of}) and the full read follows behind it. Tonight's opponent
comes from the schedule event the market service matched for each line (markets.evaluate), not the book's own field.

Shape (compact, columns once):
  {sport, at, fetched, cols: [stat keys], labels: {key: label}, next: {TEAM: {start, opp, home}},
   prior: {key: {over, under, k, fitted}},
   players: [{name, team, teamName, opp, pos, photo, fid, start, lines: [{k, line, books, open, start, why, pOver}],
              g: [[when, oppAbbr, home (1/0/None), res ('W'/'L'/'D'/''), minutes, v1, v2, ...]]}]}
  next: each team's next game on the schedule (markets._schedule, read only), so a team without a game tonight shows
  when it plays next.
  g is newest first; v1.. follow cols, None where the stat wasn't recorded.
  prior: each stat's Beta prior from model/params/props_prior.json (propprior.py), so the pages can shrink any hit rate
  they count the same way the board does: (hits + k·m) / (games + k). pOver: the market's no-vig over chance at that
  exact line, books averaged (propprior.market_side), None when no book prices both sides. Edge = shrunk rate − market.

No lines open right now (the morning before lines post, or after the last game started): the pool is the most recent
slate instead, from the verified market record (markets.snapshot: each prop's last line before its game), and says so
with slate: "YYYY-MM-DD". Its lines carry slate: true and open: false, and the pages label them with that date. Never
an empty page while any slate is on record.
"""
import concurrent.futures as cf
import json
import threading
import time
from pathlib import Path

import discord_bot as bot
import markets
import players
import propprior
import teamcheck

TTL = 900
KEEP = 6 * 3600       # an answer this old is still handed back at once while a fresh one is read
RETRY = 60            # a fresh read behind the page that failed is not tried again for a minute
POOL_FILE = None      # the server sets this: the last answer per sport, kept across restarts
_P = {"read": {}, "busy": set(), "failed": {}, "asked": {}, "locks": {}, "lock": threading.Lock()}
BUDGET = 25           # seconds a visitor waits on a cold read; the players not read by then follow from the read behind it
_EX = cf.ThreadPoolExecutor(8, thread_name_prefix="labpool")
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
    """(open, why, start, opp): the verified market service's verdict for the line, and the opponent from today's
    schedule (the event it matched), so tonight's matchup never depends on a book filling in its opponent field."""
    try:
        import lab
        row = dict(r, **lab._who(sport, r))
        rv, _per, ev, _me, op = markets.evaluate(row, ctx)
        opp = teamcheck.canon(sport, (op or {}).get("abbr")) or (op or {}).get("abbr") or "" if ev else ""
        return rv["status"] == "open", ("" if rv["status"] == "open" else rv.get("reason") or rv.get("label") or ""), rv.get("start"), opp
    except Exception as e:
        return False, f"Not checked ({type(e).__name__})", None, ""


def _next(sport, ctx, now=None):
    """Each team's next game from the schedule the market service already reads (three days back to eight ahead):
    {TEAM: {start, opp, home}}, a game under way included. Teams with nothing scheduled are left out, so a page can say
    when a team plays next instead of "No game tonight". Empty when the schedule didn't load."""
    now = now or time.time()
    out = {}
    evs = sorted(((ctx or {}).get("schedule") or {}).get("events") or [], key=lambda e: e.get("start") or 0)
    for e in evs:
        st = e.get("start")
        if not st or e.get("status") in ("final", "cancelled", "postponed") or st < now - 5 * 3600 or len(e.get("teams") or []) != 2:
            continue
        a, b = e["teams"]
        for me, op in ((a, b), (b, a)):
            t = teamcheck.canon(sport, me.get("abbr")) or str(me.get("abbr") or "").upper()
            if t and t not in out:
                out[t] = {"start": int(st), "opp": teamcheck.canon(sport, op.get("abbr")) or str(op.get("abbr") or op.get("name") or "").upper(), "home": bool(me.get("home"))}
    return out


def _slate_rows(sport, now=None):
    """The most recent game day in the verified market record that has started, as rows shaped like _rows():
    each player's last line before the game (closingLine), PrizePicks' standard line first, else the most common."""
    now = now or time.time()
    today = markets.day_key(now)
    ms = [m for m in markets.snapshot(sport) if m.get("eventDay") and m.get("player") and m.get("stat") and (m.get("closingLine") if m.get("closingLine") is not None else m.get("line")) is not None]
    days = sorted({m["eventDay"] for m in ms if m["eventDay"] <= today and (m.get("start") or 0) <= now}, reverse=True)
    if not days:
        return None, {}
    day = days[0]
    rows = {}
    for m in ms:
        if m["eventDay"] != day:
            continue
        k = m["stat"]
        sd = bot.STAT[bot.stat_sport(sport)].get(k)
        if not sd or sd["deep"] or k in ("dd", "g1"):
            continue
        line = m["closingLine"] if m.get("closingLine") is not None else m["line"]
        r = rows.setdefault((bot.norm(m["player"]), k), {"player": m["player"], "team": m.get("team") or m.get("teamName"), "opp": m.get("oppAbbr") or m.get("oppName"),
                                                       "k": k, "offers": [], "side": "over"})
        r["offers"].append({"book": m.get("provider") or "", "line": line, "kind": m.get("kind"), "start": m.get("start"), "pOver": (m.get("price") or {}).get("pOver")})
    for r in rows.values():
        std = next((x for x in r["offers"] if x.get("book") == "prizepicks" and x.get("kind") in (None, "standard")), None)
        if std:
            r["line"] = std["line"]
        else:
            cnt = {}
            for x in r["offers"]:
                cnt[x["line"]] = cnt.get(x["line"], 0) + 1
            r["line"] = max(cnt, key=cnt.get)
    return day, rows


def build(sport, budget=None):
    if sport not in bot.SPORTS:
        raise LookupError("Pick a sport.")
    t0 = time.time()
    d = bot.dfs_lines(sport)
    ctx = _ctx(sport, d)
    ctx["next"] = nx = _next(sport, ctx)
    if budget is not None:   # the lines and the schedule came first: the players get what is left of the visitor's wait
        budget = max(min(5, budget), budget - (time.time() - t0))
    out = _assemble(sport, _rows(sport, d.get("lines")), ctx, budget=budget)
    import lab
    errs, _, fb = lab.fallback(d.get("errors"), {})   # PrizePicks blocked while Sleeper answers: not a page warning (lab.fallback)
    base = {"sport": sport, "at": int(time.time()), "fetched": d.get("fetched"), "errors": sorted(errs.keys()), "next": nx, **({"fallback": fb} if fb else {})}
    if any(ln["open"] for p in out["players"] for ln in p["lines"]):
        return dict(base, **out)
    # nothing open: the most recent slate on record, labelled with its date
    day, rows = _slate_rows(sport)
    if rows:
        sl = _assemble(sport, rows, ctx, slate=day, budget=budget)
        if sl["players"]:
            return dict(base, slate=day, **sl)
    if out["players"]:   # today's lines are all closed (the games started) and nothing older is on record: they are the slate
        st = min((ln["start"] for p in out["players"] for ln in p["lines"] if ln.get("start")), default=None)
        day = markets.day_key(st) if st else markets.day_key(time.time())
        for p in out["players"]:
            for ln in p["lines"]:
                ln["slate"] = True
        return dict(base, slate=day, **out)
    return dict(base, **out)


def _assemble(sport, rows, ctx, slate=None, budget=None):
    import lab   # lab imports this module lazily; the deepening and photo helpers are the Lab's own
    per = {}
    for r in rows.values():
        per.setdefault(bot.norm(r["player"]), []).append(r)
    order = sorted(per, key=lambda n: -len(per[n]))[:MAX_PLAYERS]
    defs = [(k, s) for k, s in bot.STAT[bot.stat_sport(sport)].items() if not s["deep"]]
    cols = [k for k, _ in defs]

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
        lines, start, sched_opp = [], None, ""
        for r in per[n]:
            r = dict(r, fid=p.get("fid") or "")
            ok, why, st, so = (False, f"Slate of {slate}", None, "") if slate else _open(sport, r, ctx)
            sched_opp = sched_opp or so
            st = st or markets.ts(next((o.get("start") for o in r["offers"] if o.get("start")), None))
            start = start or st
            ln = {"k": r["k"], "line": r["line"], "books": sorted({o.get("book") for o in r["offers"] if o.get("book")}), "open": ok, "why": why,
                  "start": int(st) if st else None}
            pm = propprior.market_side(r["offers"], r["line"], "over")
            ln["pOver"] = None if pm is None else round(pm, 4)
            if slate:
                ln["slate"] = True
            lines.append(ln)
        team = (rec or {}).get("teamAbbr") or teamcheck.canon(sport, first.get("team")) or (first.get("team") or "")
        if not sched_opp and not slate:   # the market service matched no event for these lines: the team's next game on the schedule, when it is within the day
            nx = (ctx.get("next") or {}).get(str(team).upper())
            if nx and nx["start"] - time.time() < 20 * 3600:
                sched_opp = nx["opp"]
        return {"name": p["name"], "team": team, "teamName": (rec or {}).get("teamName") or p.get("team") or "",
                "opp": sched_opp or teamcheck.canon(sport, first.get("opp")) or (first.get("opp") or ""), "pos": (rec or {}).get("pos") or "",
                "photo": lab.img_url((rec or {}).get("photo") or p.get("photo")), "fid": p.get("fid") or "", "start": int(start) if start else None,
                "lines": lines, "g": g}

    # every player at once (8 at a time); a visitor's cold read stops waiting after `budget` seconds and says how many
    # players it holds (partial), while the rest keep loading into the caches for the full read behind it
    futs = [_EX.submit(one, n) for n in order]
    done, late = cf.wait(futs, timeout=budget)
    out = [f.result() for f in futs if f in done and not f.exception() and f.result()]
    d = {"cols": cols, "labels": {k: s["l"] for k, s in defs}, "players": out, "prior": _priors(sport, cols)}
    if late:
        d["partial"] = {"read": len(order) - len(late), "of": len(order)}
    return d


def _priors(sport, cols):
    """Each stat's prior for both sides (propprior.prior): m per side, k in games, and whether it was fitted or neutral."""
    out = {}
    for k in cols:
        mo, kk, kind = propprior.prior(sport, k, "over")
        mu, _, _ = propprior.prior(sport, k, "under")
        out[k] = {"over": round(mo, 4), "under": round(mu, 4), "k": kk, "fitted": kind == "fitted"}
    return out


def _store(sport, d):
    with _P["lock"]:
        _P["read"][sport] = d
        _P["failed"].pop(sport, None)
    _save()


def _again(sport):
    try:
        _store(sport, build(sport))
    except Exception as e:
        print(f"labtrends: pool {sport} read failed: {type(e).__name__}: {e}")
        with _P["lock"]:
            _P["failed"][sport] = time.time()
    finally:
        with _P["lock"]:
            _P["busy"].discard(sport)


def _behind(sport, now):
    """Start one fresh read behind the request (not while one runs, nor within a minute of a failed one)."""
    with _P["lock"]:
        if sport in _P["busy"] or now - _P["failed"].get(sport, 0) < RETRY:
            return
        _P["busy"].add(sport)
    threading.Thread(target=_again, args=(sport,), daemon=True, name=f"lab-pool-{sport}").start()


def _kept(d, now):
    """A kept answer as the page gets it: stale: true, and every line whose game has started since marked closed."""
    out = dict(d, stale=True, players=[])
    for p in d.get("players") or []:
        lines = [dict(ln, open=False, why="Started since this was read") if ln.get("open") and ln.get("start") and ln["start"] <= now else ln for ln in p.get("lines") or []]
        out["players"].append(dict(p, lines=lines))
    return out


def read(sport, now=None):
    """The pool for a sport: fresh (under 15 minutes), a kept one at once with a fresh read behind it (under 6 hours),
    else read now, one read per sport at a time."""
    now = now or time.time()
    with _P["lock"]:
        _P["asked"][sport] = now
        d = _P["read"].get(sport)
    age = now - (d.get("at") or 0) if d else None
    if d and age < TTL:
        if d.get("partial"):   # a cold read that answered with some players: the full read runs behind it
            _behind(sport, now)
        return d
    if d and age < KEEP:
        _behind(sport, now)
        return _kept(d, now)
    with _P["lock"]:
        lk = _P["locks"].setdefault(sport, threading.Lock())
    with lk:   # a second visitor waits for the read already running
        with _P["lock"]:
            d = _P["read"].get(sport)
        if d and time.time() - (d.get("at") or 0) < TTL:
            return d
        d = build(sport, budget=BUDGET)   # answers within BUDGET seconds; any players still loading follow behind it
        _store(sport, d)
        if d.get("partial"):
            _behind(sport, time.time())
        return d


def _save():
    if not POOL_FILE:
        return
    with _P["lock"]:
        d = dict(_P["read"])
    try:
        tmp = Path(POOL_FILE).with_suffix(".tmp")
        tmp.write_text(json.dumps(d, separators=(",", ":"), default=str))
        tmp.replace(POOL_FILE)
    except Exception as e:
        print(f"labtrends: couldn't keep the pools ({type(e).__name__}: {e})")


def load():
    """Read back the kept pools after a restart; they count as asked, so warm() reads them again first."""
    if not POOL_FILE:
        return
    try:
        d = json.loads(Path(POOL_FILE).read_text())
    except FileNotFoundError:
        return
    except Exception as e:
        print(f"labtrends: kept pools unreadable ({type(e).__name__}); starting cold")
        return
    now = time.time()
    with _P["lock"]:
        for sp, x in (d or {}).items():
            if isinstance(x, dict) and sp in bot.SPORTS and now - (x.get("at") or 0) < KEEP and sp not in _P["read"]:
                _P["read"][sp] = x
                _P["asked"].setdefault(sp, x.get("at") or now)


def warm(every=600, first=30, sleep=time.sleep):
    """Background loop: every 10 minutes, read again each sport's pool asked for in the last 6 hours (and the ones
    kept from before a restart), so Matchups, Trends and the splits module open on a current answer. It starts after
    the boards have had their first read."""
    sleep(first)
    while True:
        now = time.time()
        with _P["lock"]:
            want = [s for s, t in _P["asked"].items() if now - t < KEEP]
        for sp in want:
            with _P["lock"]:
                d = _P["read"].get(sp)
                if sp in _P["busy"] or (d and now - (d.get("at") or 0) < every) or now - _P["failed"].get(sp, 0) < RETRY:
                    continue
                _P["busy"].add(sp)
            _again(sp)
        sleep(every)


def pool(sport):
    if sport in ("ufc", "boxing"):
        return {"sport": sport, "at": int(time.time()), "cols": [], "labels": {}, "players": [], "note": "Fights have no player props, so there are no trends to find."}
    if sport not in bot.SPORTS:
        raise LookupError("Pick a sport.")
    return read(sport)
