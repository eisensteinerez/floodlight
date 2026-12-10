"""Floodlight pick'em lines: PrizePicks and Sleeper player props for a whole league at once.

  /api/dfs/lines?sport=nba|wnba|nfl|mlb|nhl|soccer|cfb|cbb|tennis

PrizePicks posts a line per player and stat (standard, plus easier "goblin" and harder "demon" lines) at fixed
payouts, so it has no odds. Sleeper posts a line with a payout multiplier for each side; the two multipliers give
the chance Sleeper puts on the over. Both are unofficial public feeds that can change or block outside apps, so
each source fails on its own and the reason is passed to the page. The last result per source is written to
.floodlight-cache/dfs-status.json to make problems easy to see.
"""
import gzip
import json
import re
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
PP_LEAGUES = {"nba": 7, "wnba": 3, "nfl": 9, "mlb": 2, "nhl": 8, "soccer": 82, "cfb": 15, "cbb": 20, "tennis": 5}
SLEEPER_SPORT = {"nba": "nba", "wnba": "wnba", "nfl": "nfl", "mlb": "mlb", "nhl": "nhl", "soccer": "soccer", "cfb": "cfb", "cbb": "cbb", "tennis": "tennis"}
STATUS = Path(__file__).resolve().parent / ".floodlight-cache" / "dfs-status.json"
_cache, _lock, _status = {}, threading.Lock(), {}


def _get(url, ttl, headers=None):
    now = time.time()
    with _lock:
        hit = _cache.get(url)
        if hit and now - hit[0] < ttl:
            return hit[1]
    h = {"User-Agent": UA, "Accept": "application/json", "Accept-Language": "en-US,en;q=0.9", "Accept-Encoding": "gzip"}
    h.update(headers or {})
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=20) as r:
        body = r.read()
        if r.headers.get("Content-Encoding") == "gzip":
            body = gzip.decompress(body)
    data = json.loads(body)
    with _lock:
        _cache[url] = (now, data)
    return data


def _note(source, sport, ok, detail):
    _status[f"{source}:{sport}"] = {"ok": ok, "detail": str(detail)[:300], "at": time.strftime("%Y-%m-%d %H:%M:%S")}
    try:
        STATUS.parent.mkdir(exist_ok=True)
        STATUS.write_text(json.dumps(_status, indent=1))
    except OSError:
        pass


# PrizePicks answers 429 (too many requests) or 403 when we read too often. Every sport is a separate read from one
# host, so after a refusal all reads stop for a while (the Retry-After it sends, else these) and the last good lines are
# shown, marked with their time; asking again at once only keeps the refusal going (live review, Dec 9).
PP_REST = {429: 10 * 60, 403: 30 * 60}
PP = {"until": 0, "code": 0, "since": 0}   # since: the first of an unbroken run of 403 refusals (a block, not a busy minute)


def blocked():
    """When PrizePicks has refused this server with HTTP 403 on every read since: that time, else 0. The pages then show
    Sleeper's lines without a warning on every visit; Trust and data and the owner monitor keep the refusal itself."""
    return PP["since"] if PP["code"] == 403 else 0


class Resting(Exception):
    pass


def prizepicks(sport):
    lid = PP_LEAGUES.get(sport)
    if not lid:
        return []
    now = time.time()
    if now < PP["until"]:
        raise Resting(f"PrizePicks refused our reads (HTTP {PP['code']}); not asking again until {time.strftime('%H:%M', time.gmtime(PP['until']))} UTC")
    try:
        d = _get(f"https://api.prizepicks.com/projections?league_id={lid}&per_page=1000&single_stat=true&game_mode=pickem", 120,
                 {"Origin": "https://app.prizepicks.com", "Referer": "https://app.prizepicks.com/"})
    except urllib.error.HTTPError as e:
        if e.code in PP_REST:
            try:
                wait = int(e.headers.get("Retry-After") or 0)
            except (TypeError, ValueError, AttributeError):
                wait = 0
            PP.update(until=time.time() + min(max(wait, PP_REST[e.code]), 3600), code=e.code)
            if e.code == 403 and not PP["since"]:
                PP["since"] = time.time()
        raise
    PP.update(code=0, since=0)
    people = {}
    for x in d.get("included") or []:
        if x.get("type") in ("new_player", "player"):
            a = x.get("attributes") or {}
            people[str(x.get("id"))] = {"name": a.get("display_name") or a.get("name"), "team": a.get("team") or a.get("team_name"),
                                        "pos": a.get("position"), "img": a.get("image_url")}
    out = []
    for p in d.get("data") or []:
        a = p.get("attributes") or {}
        rel = ((p.get("relationships") or {}).get("new_player") or {}).get("data") or {}
        who = people.get(str(rel.get("id"))) or {}
        if not who.get("name") or a.get("line_score") is None or a.get("status") not in (None, "pre_game"):
            continue
        if _started(a.get("start_time")):   # a line still posted after its game began is not a market anyone can take
            continue
        out.append({"book": "prizepicks", "player": who["name"], "team": who.get("team"), "pos": who.get("pos"), "stat": a.get("stat_type") or "",
                    "line": float(a["line_score"]), "kind": a.get("odds_type") or "standard", "start": a.get("start_time"),
                    "opp": a.get("description"), "img": who.get("img"), "mid": f"prizepicks:{p.get('id')}" if p.get("id") else "", "status": a.get("status") or "pre_game"})
    return out


def _started(start):
    """True when an ISO start time is in the past (the line's game has begun)."""
    if not start:
        return False
    try:
        import datetime as dt
        t = dt.datetime.fromisoformat(str(start).replace("Z", "+00:00"))
        if t.tzinfo is None:
            t = t.replace(tzinfo=dt.timezone.utc)
        return t.timestamp() <= time.time()
    except ValueError:
        return False


def _sleeper_players(sport):
    for url in (f"https://api.sleeper.app/v1/players/{sport}", f"https://api.sleeper.app/players/{sport}"):
        try:
            d = _get(url, 12 * 3600)
            if isinstance(d, dict) and d:
                return d
        except Exception:
            continue
    return {}


def sleeper(sport):
    sp = SLEEPER_SPORT.get(sport)
    if not sp:
        return []
    d = _get("https://api.sleeper.app/lines/available?dynamic=true&include_preseason=true&eg=15.control", 120,
             {"Origin": "https://sleeper.com", "Referer": "https://sleeper.com/"})
    rows = d if isinstance(d, list) else d.get("lines") or d.get("data") or []
    rows = [x for x in rows if (x.get("sport") or "").lower() == sp and (x.get("subject_type") or "player") == "player" and x.get("status", "active") == "active"]
    players = _sleeper_players(sp) if rows else {}
    out = []
    for x in rows:
        p = players.get(str(x.get("subject_id"))) or {}
        name = p.get("full_name") or " ".join(filter(None, (p.get("first_name"), p.get("last_name"))))
        if not name:
            continue
        sides = {}
        for o in x.get("options") or []:
            k = (o.get("outcome") or "").lower()
            try:
                sides.setdefault(o.get("outcome_value"), {})[k] = float(o.get("payout_multiplier"))
            except (TypeError, ValueError):
                continue
        for line, s in sides.items():
            if line is None or "over" not in s and "under" not in s:
                continue
            # Sleeper posts no start time or opponent: the page finds the game on the league schedule, or leaves the line off the board
            row = {"book": "sleeper", "player": name, "team": p.get("team"), "pos": p.get("position"), "stat": x.get("wager_type") or x.get("market_type") or "",
                   "line": float(line), "overMult": s.get("over"), "underMult": s.get("under"),
                   "mid": f"sleeper:{x.get('line_id') or x.get('id')}" if (x.get("line_id") or x.get("id")) else "", "status": x.get("status") or "active", "game": x.get("game_id") or ""}
            if s.get("over") and s.get("under"):
                io, iu = 1 / s["over"], 1 / s["under"]
                row["pOver"] = round(io / (io + iu), 3)
            out.append(row)
    return out


# The last good read of each source, kept on disk (and in the database, storage.py) so an outage or a restart (every
# deploy restarts the server) does not empty the board: when a source fails, its last good lines for games still to
# start come back with the time they were read ("at"), and the error is still reported, so markets.py can show them
# as "last verified" and never as current (live review, Dec 8: Prop Explorer showed 0 lines while PrizePicks failed).
LAST = {"file": STATUS.parent / "dfs-last.json", "data": None, "saved": 0}
KEEP = 12 * 3600
SAVE_EVERY = 600   # the copy can be a few MB (every sport, both sources): the database gets it at most every 10 minutes


def _last():
    if LAST["data"] is None:
        try:
            import storage
            LAST["data"] = storage.load(LAST["file"], {}) or {}
        except Exception:
            LAST["data"] = {}
    return LAST["data"]


def _keep(name, sport, at, got):
    with _lock:
        _last()[f"{name}:{sport}"] = {"at": at, "lines": got}


def _save(now):
    with _lock:
        if LAST["data"] is None or now - LAST["saved"] < SAVE_EVERY:
            return
        LAST["saved"] = now
        data = dict(LAST["data"])
    try:
        import storage
        storage.save(LAST["file"], data)
    except Exception as e:
        print(f"dfs: couldn't keep the last good lines: {e}")


def _kept(name, sport, now):
    """The last good lines of one source for games still to start, read within KEEP, or [] with no time."""
    with _lock:
        k = _last().get(f"{name}:{sport}") or {}
    at = k.get("at") or 0
    if not at or now - at > KEEP:
        return [], None
    return [x for x in k.get("lines") or [] if not _started(x.get("start"))], at


def lines(sport):
    res, errors, stale = [], {}, {}
    now = int(time.time())
    for name, fn in (("prizepicks", prizepicks), ("sleeper", sleeper)):
        try:
            got = [dict(x, at=now) for x in fn(sport)]
            res += got
            _note(name, sport, True, f"{len(got)} lines")
            _keep(name, sport, now, got)
        except Exception as e:
            errors[name] = f"{type(e).__name__}: {e}"[:160]
            kept, at = _kept(name, sport, now)
            if kept:
                res += kept
                stale[name] = at
            _note(name, sport, False, errors[name] + (f" (showing {len(kept)} kept lines from {time.strftime('%H:%M', time.gmtime(at))} UTC)" if kept else ""))
    if len(errors) < 2:
        _save(now)
    return {"sport": sport, "lines": res, "errors": errors, "stale": stale, "fetched": now}


def handle(path, q):
    if path == "lines":
        sport = q.get("sport", "")
        if sport not in PP_LEAGUES:
            return 400, {"error": "unknown sport"}, 0
        return 200, lines(sport), 60
    return 404, {"error": "unknown endpoint"}, 0
