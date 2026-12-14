"""Floodlight Lab: the research screen that opens inside Discord (a Discord Activity) or in a browser.

/lab in Discord checks the member's role like the other commands, leaves a short-lived "ticket" for that channel and
answers with LAUNCH_ACTIVITY. Discord then opens https://<app id>.discordsays.com/ in the channel, which its proxy
forwards to this server's root with ?frame_id=...&channel_id=... in the address; server.py serves lab.html for that.
The page swaps the channel's ticket for a signed pass (12 hours) and sends it with every /api/lab/ request, so the
Activity works without a site login. The browser link /lab posts carries the same kind of pass in its address.

All the numbers come from discord_bot.py's loaders (ESPN, MLB StatsAPI, FotMob, PrizePicks and Sleeper), cached the
same way, so the Lab costs nothing to run and calls no paid API.

  GET /lab                         the page (also served at / when Discord opens the Activity)
  GET /api/lab/session             ?channel_id=&instance_id= (Activity) or ?t= (browser link) -> {token, player, sport}
  GET /api/lab/player              ?sport=&name=   a player's games with every stat, their posted lines and summary numbers
  GET /api/lab/team                ?sport=&name=   a team's results (scores, totals, margins), next game and its lines, season stats, roster
  GET /api/lab/board               ?sport=         today's posted lines ranked by recent hit rate
  GET /api/lab/pool                ?sport=         the research pool: today's players with lines, their game logs and open lines (labtrends.py)
  GET /api/lab/img                 ?u=             player photos through this server (Discord's Activity sandbox blocks other hosts)
"""
import storage
import base64
import hashlib
import hmac
import json
import os
import re
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

import discord_bot as bot
import propprior
import players
import teamcheck
import labfight   # UFC and boxing fighters in the same shape as a player
import markets    # the verified market service: which lines are open right now
import upstream

PASS_HOURS = 12
TICKET_MIN = 15
IMG_HOSTS = ("fonts.gstatic.com", "a.espncdn.com", "img.mlbstatic.com", "www.mlbstatic.com", "images.fotmob.com", "img.a.transfermarkt.technology", "secure.espncdn.com", "upload.wikimedia.org")

_tickets, _instances, _imgs = {}, {}, {}
_lock = threading.Lock()


def _key():
    s = os.environ.get("DISCORD_BOT_TOKEN") or os.environ.get("DISCORD_PUBLIC_KEY") or "floodlight-lab-local"
    return hashlib.sha256(("lab:" + s).encode()).digest()


def make_pass(who="", hours=PASS_HOURS):
    body = base64.urlsafe_b64encode(json.dumps({"u": who, "x": int(time.time() + hours * 3600)}).encode()).decode().rstrip("=")
    sig = base64.urlsafe_b64encode(hmac.new(_key(), body.encode(), hashlib.sha256).digest()[:18]).decode().rstrip("=")
    return f"{body}.{sig}"


def check_pass(tok):
    try:
        body, sig = str(tok or "").split(".")
        want = base64.urlsafe_b64encode(hmac.new(_key(), body.encode(), hashlib.sha256).digest()[:18]).decode().rstrip("=")
        if not hmac.compare_digest(sig, want):
            return False
        return json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))).get("x", 0) > time.time()
    except Exception:
        return False


def ticket(channel_id, opts, user=""):
    """/lab was used in this channel by a member: the Activity that opens there in the next minutes may get a pass."""
    with _lock:
        now = time.time()
        for k in [k for k, v in _tickets.items() if now - v["at"] > TICKET_MIN * 60]:
            _tickets.pop(k, None)
        _tickets[str(channel_id)] = {"at": now, "player": (opts.get("player") or "").strip(), "team": (opts.get("team") or "").strip(),
                                     "sport": opts.get("sport") or "", "user": user}


def session(q, signed_in=False):
    """-> (status, obj)"""
    if not q.get("t") and not q.get("channel_id"):   # opened straight in a browser: a site login is enough
        if signed_in:
            return 200, {"token": make_pass("site"), "player": q.get("player") or "", "team": q.get("team") or "", "sport": q.get("sport") or ""}
        return 403, {"error": "Type /lab in the Floodlight Discord to open the Lab, or log in to Floodlight first.", "need": "lab"}
    if q.get("t"):
        if not check_pass(q["t"]):
            return 403, {"error": "This Lab link has expired. Use /lab in Discord for a new one."}
        return 200, {"token": q["t"], "player": q.get("player") or "", "team": q.get("team") or "", "sport": q.get("sport") or ""}
    ch, inst = str(q.get("channel_id") or ""), str(q.get("instance_id") or "")
    with _lock:
        now = time.time()
        if inst and inst in _instances and now - _instances[inst]["at"] < PASS_HOURS * 3600:
            t = _instances[inst]
        else:
            t = _tickets.get(ch)
            if not t or now - t["at"] > TICKET_MIN * 60:
                return 403, {"error": "Type /lab in the channel to open the Lab.", "need": "lab"}
            if inst:
                _instances[inst] = t
                if len(_instances) > 500:
                    for k in sorted(_instances, key=lambda k: _instances[k]["at"])[:250]:
                        _instances.pop(k, None)
    return 200, {"token": make_pass(t.get("user") or ""), "player": t.get("player") or "", "team": t.get("team") or "", "sport": t.get("sport") or ""}


def browser_link(opts, user=""):
    site = bot.SITE.rstrip("/")
    if not site:
        return ""
    q = {"t": make_pass(user)}
    for k in ("player", "team"):
        if opts.get(k):
            q[k] = opts[k]
    if opts.get("sport"):
        q["sport"] = opts["sport"]
    return f"{site}/lab?{urllib.parse.urlencode(q)}"


def img_url(u, w=None):
    """A picture through this server. w: the width the page draws it at (CSS px x 2); ESPN pictures are then fetched at
    that size instead of the 1040 px original (a headshot drops from about 300 KB to about 30 KB)."""
    if not u:
        return ""
    return f"/api/lab/img?u={urllib.parse.quote(u, safe='')}" + (f"&w={_img_w(w)}" if _img_w(w) else "")


IMG_WIDTHS = (64, 128, 256, 512)   # a few sizes only, so the kept copies are shared between pages
IMG_KEEP_BYTES = 24_000_000        # pictures kept in memory, oldest out first (was 150 pictures, whatever their size)
_img_bytes = [0]


def _img_w(w):
    try:
        w = int(w or 0)
    except (TypeError, ValueError):
        return 0
    return next((x for x in IMG_WIDTHS if x >= w), IMG_WIDTHS[-1]) if w > 0 else 0


def _sized(u, w):
    """ESPN's own resizer for its pictures (a.espncdn.com/combiner/i), or None for other hosts."""
    p = urllib.parse.urlparse(u)
    if not w or p.hostname != "a.espncdn.com" or not p.path.startswith("/i/") or not p.path.endswith(".png"):
        return None
    h = round(w * 0.73) if "/headshots/" in p.path else w   # headshots are 1040 x 760
    return f"https://a.espncdn.com/combiner/i?img={urllib.parse.quote(p.path)}&w={w}&h={h}&scale=crop&cquality=60"


def _img_get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=12) as r:
        return r.headers.get("Content-Type") or "image/png", r.read(2_000_000)


def img(u, w=None):
    """-> (status, content_type, bytes)"""
    p = urllib.parse.urlparse(u or "")
    if p.scheme != "https" or p.hostname not in IMG_HOSTS:
        return 400, "text/plain", b"not allowed"
    w = _img_w(w)
    key = (u, w)
    with _lock:
        hit = _imgs.pop(key, None)
        if hit:
            _imgs[key] = hit   # most recently used last
    if hit:
        return 200, hit[0], hit[1]
    ct = data = None
    small = _sized(u, w)
    if small:
        try:
            ct, data = _img_get(small)
            if not ct.startswith("image/"):
                ct = data = None
        except Exception:
            ct = data = None   # the resizer failed: the full picture below
    if data is None:
        try:
            ct, data = _img_get(u)
        except Exception:
            return 404, "text/plain", b""
    if not (ct.startswith("image/") or (p.hostname == "fonts.gstatic.com" and "font" in ct)):
        return 404, "text/plain", b""
    with _lock:
        old = _imgs.pop(key, None)
        _img_bytes[0] += len(data) - (len(old[1]) if old else 0)
        _imgs[key] = (ct, data)
        while _img_bytes[0] > IMG_KEEP_BYTES and len(_imgs) > 1:
            k = next(iter(_imgs))
            _img_bytes[0] -= len(_imgs.pop(k)[1])
    return 200, ct, data


# each theme's faces, the same families index.html loads for it
THEME_FONTS = {
    "night-match": "Syne:wght@600..800&family=Manrope:wght@400..800",
    "team-colors": "Outfit:wght@400..900",
    "members-club": "Instrument+Serif:ital@0;1&family=Hanken+Grotesk:wght@400..800",
    "aurora-glass": "Sora:wght@200..800",
    "chrono": "Jost:wght@200..700",
    "stadium-gold": "Syne:wght@800",
}
_fonts = {}


def fonts_css(theme="night-match"):
    """Google's font sheet for one theme with the font files pointed at this server, so the Lab's type also loads inside Discord."""
    if theme == "floodlight" or theme not in THEME_FONTS:
        return ""   # Floodlight (the default) uses Inter, self-hosted and declared in tokens.css
    if not _fonts.get(theme):
        try:
            url = f"https://fonts.googleapis.com/css2?family={THEME_FONTS[theme]}&display=swap"
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"})
            css = urllib.request.urlopen(req, timeout=10).read().decode()
            # the Latin files are enough; the other scripts would only add requests
            blocks = re.findall(r"/\* ([a-z-]+) \*/\s*(@font-face\s*{[^}]*})", css)
            keep = [b for name, b in blocks if name == "latin"] or [b for _, b in blocks]
            css = "\n".join(keep) if keep else css
            _fonts[theme] = re.sub(r"url\((https://fonts\.gstatic\.com/[^)]+)\)", lambda m: f"url({img_url(m.group(1))})", css)
        except Exception:
            return ""
    return _fonts[theme]


def _extras(sport, p, name):
    """The team crest (it lights the player card), position and jersey, best effort. load_player reads them from the
    same pages it reads the team from (no extra call); this is the fallback for a player answer that lacks them."""
    if any(k in p for k in ("pos", "crest", "num")):
        return {"crest": p.get("crest") or "", "pos": p.get("pos") or "", "num": p.get("num") or ""}
    out = {"crest": "", "pos": ""}
    try:
        if sport == "soccer":
            d = bot.D["fm_player"](None, name, "") or {}
            tid = (d.get("team") or {}).get("id")
            out["crest"] = f"https://images.fotmob.com/image_resources/logo/teamlogo/{tid}.png" if tid else ""
            out["pos"] = d.get("primaryPosition") or d.get("position") or ""   # fm_player names it primaryPosition
        elif sport == "mlb":
            d = (bot.get_json(f"{bot.SAPI}/people/{p['id']}?hydrate=currentTeam", 86400).get("people") or [{}])[0]
            tid = (d.get("currentTeam") or {}).get("id")
            out["crest"] = f"https://www.mlbstatic.com/team-logos/{tid}.svg" if tid else ""
            out["pos"] = (d.get("primaryPosition") or {}).get("abbreviation") or ""
        else:
            lg = p.get("lg") or (bot.find_player(sport, name) or {}).get("lg") or sport
            path = f"{bot.ESPN_PATH[sport].split('/')[0]}/{lg}"
            a = bot.get_json(f"{bot.ESPN_WEB}/sports/{path}/athletes/{p['id']}", 86400).get("athlete") or {}
            t = a.get("team") or {}
            out["crest"] = ((t.get("logos") or [{}])[0]).get("href") or ""
            out["pos"] = (a.get("position") or {}).get("abbreviation") or ""
            out["num"] = a.get("displayJersey") or ""
    except Exception:
        pass
    return out


def pos_label(num, pos):
    """"#3 · G". ESPN's displayJersey already carries the "#" (the page showed "##3 · G", Dec 12)."""
    n = str(num or "").strip().lstrip("#").strip()
    return " · ".join(x for x in ("#" + n if n else "", str(pos or "").strip()) if x)


# ---------- the data ----------
def _r(v, d=2):
    return None if v is None else round(v, d) if isinstance(v, float) else v


def _THREAD(fn):
    """The player shelves' helper threads (their own, so a test that holds the board's SPAWN back doesn't hold these)."""
    threading.Thread(target=fn, daemon=True, name="lab-player").start()


class Shelf:
    """Answers kept by key, read at most once at a time.
      - younger than `fresh`: answered as they are;
      - younger than `keep`: answered at once, dated by their own time, while one new read runs behind them;
      - otherwise read now. Callers asking for a key that is being read wait for that read (no second fetch).
    A read that fails is not kept: the next caller tries again (and an older copy, if any, stays on the shelf)."""

    def __init__(self, name, fresh, keep, size=300):
        self.name, self.fresh, self.keep, self.size = name, fresh, keep, size
        self.d, self.busy, self.lock, self.gen = {}, {}, threading.Lock(), 0

    def peek(self, key):
        with self.lock:
            return self.d.get(key)

    def put(self, key, at, val):
        with self.lock:
            self.d[key] = (at, val)
            if len(self.d) > self.size:
                for k in sorted(self.d, key=lambda k: self.d[k][0])[: len(self.d) - self.size]:
                    self.d.pop(k, None)

    def clear(self):
        """Forget everything, reads in flight included (what they bring back is not kept)."""
        with self.lock:
            self.d.clear()
            self.busy.clear()
            self.gen += 1

    def start(self, key, fn, background=False):
        """The read in flight for key (one is started if none): a Future of (at, value)."""
        from concurrent.futures import Future
        with self.lock:
            fut = self.busy.get(key)
            if fut is not None:
                return fut
            fut = self.busy[key] = Future()
            gen = self.gen

        def run():
            try:
                if background:
                    with upstream.background():
                        at, val = fn()
                else:
                    at, val = fn()
                if gen == self.gen:
                    self.put(key, at, val)
                fut.set_result((at, val))
            except BaseException as e:
                if background:
                    print(f"lab: {self.name} refresh {key} failed: {type(e).__name__}: {e}")
                fut.set_exception(e)
            finally:
                with self.lock:
                    if self.busy.get(key) is fut:
                        self.busy.pop(key, None)
        _THREAD(run)
        return fut

    def read(self, key, fn, wait=None, now=None):
        """-> (at, value, state): state "fresh", "stale" (from the shelf, a new read running behind it) or "new".
        wait: seconds to wait for a new read (None: as long as it takes); past it, TimeoutError (the read goes on and
        lands on the shelf for the next caller)."""
        now = now or time.time()
        hit = self.peek(key)
        if hit and now - hit[0] < self.fresh:
            return hit[0], hit[1], "fresh"
        if hit and now - hit[0] < self.keep:
            self.start(key, fn, background=True)
            return hit[0], hit[1], "stale"
        at, val = self.start(key, fn).result(timeout=wait)
        return at, val, "new"


# How long each part of a player answer is kept (Lab speed review, Dec 12). The games: 5 minutes as they are, then up
# to 6 hours answered at once (dated by their own "at") while a fresh read runs behind them; this season's game log
# itself is read again after 5 minutes (bot.fresh), so a finished game shows within minutes. The lines: a minute, then
# up to 15 minutes the same way (the board's own rule). The older seasons are finished: a day, then a week.
PLAYER_FRESH, PLAYER_KEEP = 300, 6 * 3600
LINES_FRESH, LINES_KEEP = 60, 900
DEEP_FRESH, DEEP_KEEP = 86400, 7 * 86400
LINES_GRACE = 2.0      # fast=1: seconds the answer waits for the lines once the games are in
LINES_WAIT = 10.0      # the full answer: the same, longer
EXTRAS_WAIT = 1.5      # crest and position, when load_player didn't bring them
DEEP_WAIT = 12.0       # the full answer waits this long for the two older seasons, then answers without them
DEEP_LAG = 0.05        # the older seasons start this long after this season's, which go first
_PLAYERS = Shelf("player", PLAYER_FRESH, PLAYER_KEEP, size=200)
_LINES = Shelf("lines", LINES_FRESH, LINES_KEEP, size=400)
_DEEP = Shelf("deep", DEEP_FRESH, DEEP_KEEP, size=150)
_SOCCER_DEEP = Shelf("soccer-deep", PLAYER_FRESH, PLAYER_KEEP, size=100)
# The player's team schedule (ESPN), for the games the player missed: the same 30 minutes the Matchup tool keeps a
# schedule for, then up to 6 hours answered at once while a new read runs behind it.
SCHED_FRESH, SCHED_KEEP = 1800, 6 * 3600
SCHED_WAIT = 1.5       # the full answer waits this long for the schedule, then answers without the missed games
_SCHED = Shelf("schedule", SCHED_FRESH, SCHED_KEEP, size=200)


def reset():
    """Forget every kept player answer (tests, and tests/perf/lab_player_latency.py's cold start)."""
    for s in (_PLAYERS, _LINES, _DEEP, _SOCCER_DEEP, _SCHED):
        s.clear()


class SourceDown(Exception):
    """An outside source failed while a player was read: the page gets 503 with the source named and plain words."""

    def __init__(self, msg, source, retry=60, cls=""):
        super().__init__(msg)
        self.source, self.retry, self.cls = source, int(retry), cls


def _why(e):
    """(class, seconds to wait) for a failed read."""
    import socket
    import urllib.error
    if type(e).__name__ == "Refused":   # relay.Refused: the FotMob circuit breaker after a 401/403 (server._fm_guard)
        return "refused", getattr(e, "wait", 1800)
    if isinstance(e, urllib.error.HTTPError):
        return ("refused", 1800) if e.code in (401, 403) else ("rate_limited", 120) if e.code == 429 else ("http_%d" % e.code, 60)
    if isinstance(e, (socket.timeout, TimeoutError)) or "timed out" in str(e).lower():
        return "timeout", 60
    if isinstance(e, urllib.error.URLError):
        return "network", 60
    if isinstance(e, (ValueError, KeyError, TypeError, AttributeError, IndexError)):
        return "unreadable", 300
    return "failed", 60


def _soccer_down(e):
    cls, wait = _why(e)
    mins = max(1, round(wait / 60))
    msg = {"refused": f"Soccer player stats come from FotMob, and FotMob is turning our requests away right now. Try again in about {mins} minutes.",
           "rate_limited": "FotMob asked us to slow down. Try again in a couple of minutes.",
           "timeout": "FotMob, where soccer player stats come from, didn't answer in time. Try again in a minute.",
           "unreadable": "FotMob sent an answer we couldn't read. We've logged it; try again later.",
           }.get(cls, "FotMob, where soccer player stats come from, didn't answer. Try again in a minute.")
    return SourceDown(msg, "FotMob", wait, cls)


def _nothing():
    import contextlib
    return contextlib.nullcontext()


def _kick(shelf, key, fn):
    """Start reading key behind the caller unless the shelf already has it fresh."""
    hit = shelf.peek(key)
    if not hit or time.time() - hit[0] >= shelf.fresh:
        shelf.start(key, fn, background=upstream.is_background())


def _core_read(sport, name, team):
    """The player's games for this season and last, and the header (team, photo, position): (at, player). Once the
    player is found, the older seasons and the lines start reading alongside the games instead of after them."""
    m = upstream.mark()
    if sport != "soccer":
        try:
            o = bot.find_player(sport, name, team)   # bot.memo: load_player's own lookup below shares it
        except Exception:
            o = None
        if o and o.get("id"):
            lite = {"id": str(o["id"]), "name": o.get("name") or name, "lg": o.get("lg") or "", "fid": o.get("fid") or f"{sport}:{o['id']}"}
            _kick(_LINES, (sport, lite["fid"]), lambda: _lines_read(sport, lite))
            bg = upstream.is_background()

            def deep_after():   # a moment later, so this season's reads take ESPN's slots first (4 at once, upstream.CAP)
                time.sleep(DEEP_LAG)
                with (upstream.background() if bg else _nothing()):
                    _kick(_DEEP, (sport, lite["id"]), lambda: _deep_read(sport, lite))
            _THREAD(deep_after)
    try:
        with bot.fresh(PLAYER_FRESH):
            p = bot.load_player(sport, name, team)
    except LookupError:
        bad = upstream.failed_since(m, this_thread=True)
        if bad and sport != "soccer":   # "no games found" while the provider was failing is the outage talking
            raise SourceDown(f"{bad['provider']}, where these game logs come from, didn't answer ({bad['label']}). Try again in a minute.",
                             bad["provider"], 60, bad["cls"])
        raise
    except Exception as e:
        if sport == "soccer":
            print(f"lab: soccer player {name!r}: FotMob {type(e).__name__}: {e}")
            down = _soccer_down(e)
            if down.cls == "unreadable":   # could be FotMob's shape changing or our own reading of it: the trace says which
                import traceback
                traceback.print_exc()
            raise down from e
        raise
    return p.get("at") or time.time(), p


def _season_path(sport, p):
    lg = p.get("lg") or (bot.find_player(sport, p["name"]) or {}).get("lg") or sport
    return f"{bot.ESPN_PATH[sport].split('/')[0]}/{lg}"


def _deep_read(sport, p):
    """The two seasons behind the two load_player reads, read at once: (at, games). A failure is raised (not kept as
    "no games")."""
    if sport == "mlb":
        y = time.gmtime().tm_year
        a, b = bot.par(lambda: bot.mlb_season(p["id"], y - 2, strict=True), lambda: bot.mlb_season(p["id"], y - 3, strict=True))
    else:
        path, y = _season_path(sport, p), bot.cur_season(sport)
        a, b = bot.par(lambda: bot.espn_season(path, p["id"], y - 2, strict=True), lambda: bot.espn_season(path, p["id"], y - 3, strict=True))
    return time.time(), a + b


def _merge(p, more):
    seen = {g["id"] for g in p["games"]}
    games = p["games"] + [g for g in more if g["id"] not in seen]
    return {**p, "games": sorted(games, key=lambda g: g["date"], reverse=True)}


def _deeper(sport, p):
    """Two more seasons behind the two the bot loads, so the Lab can go back 100+ games (the board and the research pool
    use this too). Kept a day (finished seasons); on a failure the player comes back as it was."""
    try:
        _, more, _ = _DEEP.read((sport, str(p["id"])), lambda: _deep_read(sport, p))
    except Exception:
        return p
    return _merge(p, more)


def _soccer_deep_read(p):
    bot.soccer_deep(p, 20)
    return time.time(), True


def _lines_read(sport, p):
    """The player's posted lines, through the verified market service's checks (markets.py): (at, {lines, gone})."""
    n, dl = bot.norm(p["name"]), bot.dfs_lines(sport)
    lines = []
    for x in dl.get("lines") or []:
        if bot.norm(x.get("player")) == n:
            k = bot.stat_key(sport, x.get("stat"))
            if k:
                lines.append({"k": k, "line": x["line"], "book": x.get("book"), "kind": x.get("kind") or "standard", "pOver": x.get("pOver"),
                              "opp": x.get("opp") or "", "start": x.get("start") or "", "team": x.get("team") or "", "mid": x.get("mid") or "", "status": x.get("status") or ""})
    # only the lines the verified market service has open (markets.py): the same checks as the board
    book_team0 = next((x["team"] for x in lines if x.get("team")), "")
    lines, gone = markets.check_lines(sport, p["name"], teamcheck.canon(sport, book_team0) or book_team0, p.get("fid") or "", lines, fetched=dl.get("fetched"), errors=dl.get("errors"))
    return time.time(), {"lines": lines, "gone": gone}


def _warm_dfs(sport):
    try:
        bot.dfs_lines(sport)   # bot.memo: shared with any other reader of the same sport's lines
    except Exception as e:
        print(f"lab: lines for {sport} didn't load: {type(e).__name__}: {e}")


# ---------- the games a player missed (DNP) ----------
# ESPN's game log lists only the games a player appeared in. The team's schedule lists every game, so a finished team
# game with no game-log row is a game the player missed. Only ESPN sports (NBA, WNBA, NFL, NHL), only this season, only
# the current team (the player record's teamId), and only from the player's first game for that team, so a traded
# player's new team's earlier games never count as "missed". Without the team id or the schedule, nothing is added
# (the answer is as it was). The missed games come in their own list, "missed", so every existing reader of "games"
# is unchanged: each entry has the game's own fields, v: None, dnp: True, and a reason only when one is known.
SCHED_SPORTS = ("nba", "wnba", "nfl", "nhl")
PPD = re.compile(r"postpon|suspend|cancel|forfeit", re.I)


def _sched_read(sport, team_id):
    """(at, [game]): the team's games this season from ESPN's team schedule, finished or called off."""
    path, y = bot.ESPN_PATH[sport], bot.cur_season(sport)
    d = bot.get_json(f"{bot.ESPN}/{path}/teams/{team_id}/schedule?season={y}", SCHED_FRESH)
    return time.time(), _sched_games(d, team_id)


def _sched_games(d, team_id):
    """ESPN team schedule JSON -> [{id, date (datetime), opp, oppAbbr, home, comp, res, score, status}] for the games
    that finished ("final") or were called off ("postponed", "suspended", "canceled"); games still to come are left out."""
    out = []
    for ev in (d or {}).get("events") or []:
        c0 = (ev.get("competitions") or [{}])[0]
        cs = c0.get("competitors") or []
        us = next((x for x in cs if str(x.get("id")) == str(team_id) or str((x.get("team") or {}).get("id")) == str(team_id)), None)
        them = next((x for x in cs if x is not us), None)
        date = bot.parse_date(ev.get("date"))
        if not us or not them or not date:
            continue
        st = (c0.get("status") or ev.get("status") or {}).get("type") or {}
        word = " ".join(str(st.get(k) or "") for k in ("name", "description", "detail"))
        if st.get("completed"):
            status = "final"
        elif PPD.search(word):
            status = {"postpon": "postponed", "suspend": "suspended", "cancel": "canceled", "forfeit": "forfeit"}[PPD.search(word).group(0).lower()]
        else:
            continue
        sc = lambda x: (x.get("score") or {}).get("value") if isinstance(x.get("score"), dict) else x.get("score")
        a, b = bot.num(sc(us)), bot.num(sc(them))
        ot = them.get("team") or {}
        res = "" if status != "final" or a is None or b is None else "W" if a > b else "L" if a < b else "D"
        out.append({"id": str(ev.get("id")), "date": date, "opp": ot.get("displayName") or "", "oppAbbr": ot.get("abbreviation") or "",
                    "home": us.get("homeAway") == "home", "comp": (ev.get("seasonType") or {}).get("name") or "",
                    "res": res, "score": f"{bot.fmt(a)}-{bot.fmt(b)}" if res else "", "status": status})
    return out


def _missed(games, sched, injury=""):
    """The team's games this player has no game-log row for, newest first, as entries shaped like "games" ones with
    v: None and dnp: True. games: the player's own (ids and dates); sched: _sched_games. Starts at the player's first
    game that is on this schedule (a traded player's new team only); none when no game of theirs is on it. injury: the
    player's roster status now ("Out", "Day-To-Day"); given as the reason only for the games after their last game,
    the stretch the status can explain, and worded as today's status, not as a fact about each game."""
    ids = {str(g["id"]) for g in games}
    mine = [x for x in sched if x["id"] in ids]
    if not mine:
        return []
    first, last = min(x["date"] for x in mine), max(x["date"] for x in mine)
    out = []
    for x in sorted(sched, key=lambda x: x["date"], reverse=True):
        if x["id"] in ids or x["date"] < first:
            continue
        called_off = x["status"] != "final"
        reason = x["status"].title() if called_off else (f"Roster status now: {injury}" if injury and x["date"] > last else "")
        out.append({"id": x["id"], "date": x["date"].isoformat(), "opp": x["opp"], "oppAbbr": x["oppAbbr"], "home": x["home"], "comp": x["comp"],
                    "res": x["res"], "score": x["score"], "min": None, "v": None, "dnp": not called_off, "status": x["status"], "reason": reason})
    return out


def _missed_for(sport, p, rec, fast):
    """(missed, checked): the missed games, and whether the schedule was read at all (False: nothing could be said)."""
    tid = (rec or {}).get("teamId")
    if sport not in SCHED_SPORTS or not tid:
        return [], False
    try:
        _, sched, _ = _SCHED.read((sport, str(tid)), lambda: _sched_read(sport, tid), wait=0 if fast else SCHED_WAIT)
    except Exception as e:
        if not _is_timeout(e):
            print(f"lab: schedule for {sport} team {tid}: {type(e).__name__}: {e}")
        return [], False
    try:
        y0 = bot.season_start(sport)
        return _missed([g for g in p["games"] if g["date"] >= y0], [x for x in sched if x["date"] >= y0], (rec or {}).get("injury") or ""), True
    except Exception as e:   # a schedule shaped differently than expected costs the missed games, never the answer
        print(f"lab: missed games for {p.get('name')}: {type(e).__name__}: {e}")
        return [], False


MISSING_SOCCER = "Match details (shots, passes, tackles) are still loading."
MISSING = {"deep": "Older seasons are still loading.", "lines": "Today's lines didn't load in time.", "extras": "Team crest and position didn't load."}


def player(sport, name, stat="", q_team="", mode="full"):
    """A player's games, posted lines and header. mode "full" (the default, as before): every season the Lab reads,
    waiting up to DEEP_WAIT for the two older ones. mode "fast": this season and last, the lines and the header as soon
    as they are in; the older seasons come with it only when already kept, else partial lists "deep" and they are read
    behind the answer (ask again with deep=1, or without fast, to get them).
    Every answer carries at (when its games were read), linesAt, partial (what is missing) and missing (plain words)."""
    if sport not in bot.SPORTS:
        raise LookupError("Pick a sport.")
    if not (name or "").strip():
        raise LookupError("Type a player's name.")
    name, fast = name.strip(), mode == "fast"
    t0 = time.time()
    took = {}
    key = (sport, bot.norm(name), teamcheck.canon(sport, q_team) or "")
    if not _PLAYERS.peek(key):   # a cold player: the sportsbook lines are read alongside the games, not after them
        _THREAD(lambda: _warm_dfs(sport))
    at, p, state = _PLAYERS.read(key, lambda: _core_read(sport, name, q_team))
    took["games"] = time.time() - t0
    rec0 = players.get(p["fid"], False) if p.get("fid") and sport in SCHED_SPORTS else None
    if rec0 and rec0.get("teamId"):   # the team's schedule starts reading now, alongside the older seasons and the lines
        _kick(_SCHED, (sport, str(rec0["teamId"])), lambda: _sched_read(sport, rec0["teamId"]))
    partial, missing = [], {}
    deep, deep_at = False, None
    t1 = time.time()
    if sport == "soccer":   # FotMob's per-match stats (shots, passes...) for the last 20 matches
        try:
            # keyed by the read of the games too: a new read brings new game objects, which need their own pass
            _SOCCER_DEEP.read(("soccer", str(p["id"]), int(at)), lambda: _soccer_deep_read(p), wait=0 if fast else DEEP_WAIT)
            deep = True
        except Exception as e:
            if not _is_timeout(e):
                print(f"lab: soccer match stats for {name}: {type(e).__name__}: {e}")
            partial.append("deep")
        took["deep"] = time.time() - t1
    else:
        _kick(_LINES, (sport, p.get("fid") or bot.norm(p["name"])), lambda: _lines_read(sport, p))   # both at once, then wait
        try:
            deep_at, more, _ = _DEEP.read((sport, str(p["id"])), lambda: _deep_read(sport, p), wait=0 if fast else DEEP_WAIT)
            p, deep = _merge(p, more), True
        except Exception as e:
            if not _is_timeout(e):
                print(f"lab: older seasons for {name}: {type(e).__name__}: {e}")
            partial.append("deep")
        took["deep"] = time.time() - t1
    t1 = time.time()
    lines, gone, lines_at = [], [], None
    try:
        lines_at, lv, _ = _LINES.read((sport, p.get("fid") or bot.norm(p["name"])), lambda: _lines_read(sport, p), wait=LINES_GRACE if fast else LINES_WAIT)
        lines, gone = lv["lines"], lv["gone"]
    except Exception as e:
        if not _is_timeout(e):
            print(f"lab: lines for {name}: {type(e).__name__}: {e}")
        partial.append("lines")
    took["lines"] = time.time() - t1
    t1 = time.time()
    ex = {"crest": "", "pos": ""}
    if any(k in p for k in ("pos", "crest", "num")):
        ex = _extras(sport, p, name)
    else:
        from concurrent.futures import Future
        fut = Future()
        _THREAD(lambda: fut.set_result(_extras(sport, p, name)))
        try:
            ex = fut.result(timeout=EXTRAS_WAIT)
        except Exception:
            partial.append("extras")
    took["extras"] = time.time() - t1
    rec = players.get(p["fid"], False) if p.get("fid") else None
    if rec and rec.get("teamId"):   # the crest of the record's team, not of whatever the player's own page says
        ex["crest"] = (f"https://www.mlbstatic.com/team-logos/{rec['teamId']}.svg" if sport == "mlb"
                       else f"https://a.espncdn.com/i/teamlogos/{sport}/500/{str(rec.get('teamAbbr') or '').lower()}.png")
    sp = bot.stat_sport(sport)
    defs = bot.STAT[sp]
    games = []
    for g in p["games"][:400]:
        v = {}
        for k, sd in defs.items():
            try:
                x = sd["get"](g)
            except Exception:
                x = None
            if x is not None:
                v[k] = _r(x)
        if v:
            games.append({"id": g["id"], "date": g["date"].isoformat(), "opp": g["opp"], "oppAbbr": g.get("oppAbbr") or "", "home": g["home"],
                          "comp": g.get("comp") or "", "res": g.get("res") or "", "score": g.get("score") or "", "min": _r(g.get("min"), 1), "v": v})
    stats = [{"k": k, "l": sd["l"], "n": sum(1 for g in games if k in g["v"])} for k, sd in defs.items()]
    stats = [s for s in stats if s["n"]]
    missed, missed_ok = _missed_for(sport, p, rec0, fast)
    # the books' team for this name against the team of the player whose games these are
    book_team = next((x["team"] for x in lines if x.get("team")), "")
    ok = teamcheck.same(sport, book_team, p.get("teamAbbr"))
    team_note = teamcheck.note(sport, book_team, p.get("teamAbbr"), p.get("team"), "MLB" if sport == "mlb" else "ESPN")
    nxt = next(({"opp": x["opp"], "date": x["start"], "home": None} for x in lines if x.get("opp")), None)
    took["total"] = time.time() - t0
    print(f"lab: player {sport} {name!r} mode={mode} games={state} {took['games']:.2f}s deep={'kept' if deep and took.get('deep', 0) < 0.05 else 'read' if deep else 'later'} "
          f"{took.get('deep', 0):.2f}s lines={took['lines']:.2f}s extras={took['extras']:.2f}s total={took['total']:.2f}s partial={','.join(partial) or '-'}")
    return {"sport": sport, "sportLabel": bot.SPORTS[sport], "name": p["name"], "team": p.get("team") or "", "photo": img_url(p.get("photo")),
            "thumb": img_url(p.get("photo"), 256),   # the same face at 256 px wide, for avatars and the hero (2x a 128 px box)
            "crest": img_url(ex.get("crest")), "pos": pos_label(ex.get("num"), ex.get("pos")), "next": nxt,
            "want": bot.stat_key(sport, stat) if stat else None, "teamOk": ok, "teamNote": team_note, "bookTeam": book_team,
            "fid": p.get("fid") or "", "registry": players.view(players.get(p["fid"], False)) if p.get("fid") else None,
            "seasonStart": bot.season_start(sport).isoformat(), "stats": stats, "games": games, "missed": missed, "missedChecked": missed_ok, "lines": lines, "linesGone": gone[:12],
            # never stale data passed off as live: when the games were read, when the lines were, and what is missing
            "at": int(at), "linesAt": int(lines_at) if lines_at else None, "deep": deep, "partial": partial,
            "missing": {k: (MISSING_SOCCER if sport == "soccer" and k == "deep" else MISSING[k]) for k in partial}, "refreshing": state == "stale", "mode": mode, "ms": int(took["total"] * 1000)}


def _is_timeout(e):
    from concurrent.futures import TimeoutError as FutTimeout
    return isinstance(e, (FutTimeout, TimeoutError))


def warm_player(sport, name, q_team=""):
    """GET /api/lab/player?...&warm=1: start reading a player the page is likely to open (a row hovered or focused),
    answer at once with no data. The reads land on the shelves, so the click that follows is answered from them."""
    if sport not in bot.SPORTS or not (name or "").strip():
        raise LookupError("Pick a sport and a player.")
    name = name.strip()
    key = (sport, bot.norm(name), teamcheck.canon(sport, q_team) or "")
    hit = _PLAYERS.peek(key)
    if hit and time.time() - hit[0] < PLAYER_FRESH:
        return {"warm": True, "at": int(hit[0])}

    def go():
        with upstream.background():
            try:
                player(sport, name, "", q_team, mode="fast")
            except Exception as e:
                print(f"lab: warming {sport} {name!r}: {type(e).__name__}: {e}")
    _THREAD(go)
    return {"warm": False, "at": int(hit[0]) if hit else None}


# ---------- the board, kept warm ----------
# Reading the books and every player's recent games takes several seconds on a cold start. Each sport's last read is
# kept here: under 15 minutes old it is handed back as is; older (up to 6 hours) it is handed back at once, dated by
# its own "at", while one fresh read runs behind it. Only a sport never read waits. warm() keeps the sports people
# have asked for (and the main leagues at start) read ahead of time, so the first visitor doesn't wait either.
BOARD_TTL, BOARD_KEEP = 900, 6 * 3600
_BOARDS = {"read": {}, "busy": set(), "asked": {}, "locks": {}, "lock": threading.Lock()}


def _board_fetch(sport, count):
    return dict(bot.props_board(sport, None, count, None if sport == "soccer" else _deeper), at=int(time.time()))


def _board_again(sport, count):
    try:
        with upstream.background():   # nobody waits on this read: it leaves ESPN slots free for a person's lookup
            b = _board_fetch(sport, count)
        with _BOARDS["lock"]:
            _BOARDS["read"][sport] = b
        save_boards()
    except Exception as e:
        print(f"lab: board {sport} read failed: {type(e).__name__}: {e}")
    finally:
        with _BOARDS["lock"]:
            _BOARDS["busy"].discard(sport)


def board_read(sport, count=24, now=None, asked=True):
    """The raw board for a sport (see the note above): fresh, the last read while a new one runs, or a read now."""
    now = now or time.time()
    with _BOARDS["lock"]:
        if asked:
            _BOARDS["asked"][sport] = now
        b = _BOARDS["read"].get(sport)
        age = now - b["at"] if b else None
        if b and age < BOARD_TTL:
            return b
        if b and age < BOARD_KEEP:
            if sport not in _BOARDS["busy"]:
                _BOARDS["busy"].add(sport)
                threading.Thread(target=_board_again, args=(sport, count), daemon=True, name=f"lab-board-{sport}").start()
            return b
        lk = _BOARDS["locks"].setdefault(sport, threading.Lock())
    with lk:   # one cold read per sport: a second visitor waits for the first read instead of starting another
        with _BOARDS["lock"]:
            b = _BOARDS["read"].get(sport)
        if b and time.time() - b["at"] < BOARD_TTL:
            return b
        b = _board_fetch(sport, count)
        with _BOARDS["lock"]:
            _BOARDS["read"][sport] = b
        save_boards()
        return b


# The last read of each board is also kept on disk, so a restart (every deploy) serves it at once, dated by its own
# "at", while warm() reads it again (live review of v1.75: Top plays sat on skeletons after deploys).
BOARD_FILE = None
SAVE_EVERY = 60
KEEP_DB_EVERY = 600
_saved = {"at": 0}


def save_boards(force=False):
    if not BOARD_FILE or (not force and time.time() - _saved["at"] < SAVE_EVERY):
        return
    _saved["at"] = time.time()
    with _BOARDS["lock"]:
        d = dict(_BOARDS["read"])
    try:
        # the disk copy, and every 10 minutes the database copy: Render wipes the disk on a restart, so only the
        # database copy reaches the first visitor after a deploy (supervisor review of v1.140)
        storage.keep(BOARD_FILE, d, every=KEEP_DB_EVERY)
    except Exception as e:
        print(f"lab: couldn't keep the boards ({type(e).__name__}: {e})")


def load_boards():
    if not BOARD_FILE:
        return
    try:
        d = storage.kept(BOARD_FILE, None)
        if d is None:
            return
    except Exception as e:
        print(f"lab: kept boards unreadable ({type(e).__name__}); starting cold")
        return
    now = time.time()
    with _BOARDS["lock"]:
        for sp, b in (d or {}).items():
            if isinstance(b, dict) and sp in bot.SPORTS and now - (b.get("at") or 0) < BOARD_KEEP and sp not in _BOARDS["read"]:
                _BOARDS["read"][sp] = b


def warm(sports=None, every=600, first=2, sleep=time.sleep):
    """Background loop: read every sport's board right after start (Home's Top plays asks them all), then every 10
    minutes read again the main ones and each sport asked for in the last 6 hours, so a board is never older than the
    15 minutes the pages expect and the first visitor after a deploy doesn't wait."""
    sports = tuple(sports or bot.SPORTS)
    sleep(first)
    while True:
        now = time.time()
        with _BOARDS["lock"]:
            want = list(dict.fromkeys([*sports, *(s for s, t in _BOARDS["asked"].items() if now - t < BOARD_KEEP)]))
        for sp in want:
            if sp not in bot.SPORTS:
                continue
            with _BOARDS["lock"]:
                b = _BOARDS["read"].get(sp)
                read = not (sp in _BOARDS["busy"] or (b and now - b["at"] < every))
                if read:
                    _BOARDS["busy"].add(sp)
            if read:
                _board_again(sp, 24)
            with upstream.background():
                precheck(sp)
        sleep(every)


def precheck(sport, count=24):
    """Work out the checked board the pages ask for (no time zone, 24 rows) ahead of them, so the first visitor after a
    start doesn't wait for the market checks (0.8 to 7 s a sport on Render, supervisor review of v1.140). A board kept
    from before the restart is checked as well, and answered with its own "at"."""
    with _BOARDS["lock"]:
        if sport not in _BOARDS["read"]:
            return False
    with _OUT["lock"]:
        hit = _OUT["done"].get((sport, count, ""))
    if hit and time.time() - hit[0] < OUT_TTL:
        return False
    try:
        board(sport, count)
        return True
    except Exception as e:
        print(f"lab: couldn't check the {sport} board ahead ({type(e).__name__}: {e})")
        return False


def fallback(errors, providers):
    """PrizePicks refusing this server (HTTP 403 on every read since dfs.blocked()) while Sleeper answers: the pages get
    the lines without PrizePicks in errors or providers, and fallback says so once ({from, to, since}), so no page warns
    "PrizePicks didn't answer" on every visit (live review of v1.110). The verified market record, Trust and data and the
    owner monitor still have the refusal. -> (errors, providers, fallback or None)"""
    errors, providers = errors or {}, providers or {}
    d = bot.D.get("dfs")
    since = d.blocked() if d is not None and hasattr(d, "blocked") else 0
    if not since or "prizepicks" not in errors or "sleeper" in errors:
        return errors, providers, None
    return ({k: v for k, v in errors.items() if k != "prizepicks"}, {k: v for k, v in providers.items() if k != "prizepicks"},
            {"from": "prizepicks", "to": "sleeper", "since": int(since)})


def board(sport, count=24, tz=None):
    """The board every page reads: the posted lines ranked by recent hit rate, checked by the verified market service
    (markets.py). Only open markets are in rows; the rest are in removed with their status and reason."""
    if sport not in bot.SPORTS:
        raise LookupError("Pick a sport.")
    # "at" is when the books were actually read; the board is kept for 15 minutes, and the pages show its age
    b = board_read(sport, count)
    # The checked board is the same for every reader: it is worked out once and kept for OUT_TTL seconds (and at once
    # again when a new read of the books lands), instead of again for each of the six requests a page sends; the
    # player and market checks took several seconds a request on Render (perf sweep, msg-21)
    key = (sport, count, tz or "")
    now = time.time()
    with _OUT["lock"]:
        hit = _OUT["done"].get(key)
        if hit and hit[1] is b and now - hit[0] < OUT_TTL:
            return hit[2]
        # cached first: a checked board up to OUT_KEEP old is answered at once and worked out again behind the answer
        # (mlb took 7 s to check on Render when a new read of the books landed, perf sweep msg-21)
        if hit and now - hit[0] < OUT_KEEP:
            if key not in _OUT["busy"]:
                _OUT["busy"].add(key)
                SPAWN(lambda: _board_again_checked(key, sport, count, tz))
            return hit[2]
        lk = _OUT["locks"].setdefault(key, threading.Lock())
    with lk:   # one worker per board: a second reader waits for the first instead of doing the same work
        with _OUT["lock"]:
            hit = _OUT["done"].get(key)
        if hit and hit[1] is b and time.time() - hit[0] < OUT_TTL:
            return hit[2]
        out = _board_checked(sport, b, tz)
        with _OUT["lock"]:
            _OUT["done"][key] = (time.time(), b, out)   # the same read of the books (the very object), not one from the same second
        return out


def _board_again_checked(key, sport, count, tz):
    try:
        with upstream.background():
            b = board_read(sport, count, asked=False)
            out = _board_checked(sport, b, tz)
        with _OUT["lock"]:
            _OUT["done"][key] = (time.time(), b, out)
    except Exception as e:
        print(f"lab: board {sport} check failed: {type(e).__name__}: {e}")
    finally:
        with _OUT["lock"]:
            _OUT["busy"].discard(key)


SPAWN = lambda fn: threading.Thread(target=fn, daemon=True, name="lab-board-check").start()
OUT_KEEP = BOARD_TTL   # 15 minutes, the pages' own rule: longer than a warm() cycle (10 min plus the pass), so its check is always answered at once
OUT_TTL = 45
_OUT = {"done": {}, "locks": {}, "busy": set(), "lock": threading.Lock()}


def _board_checked(sport, b, tz):
    rows = board_rows(sport, b)
    v = markets.refresh(sport, rows, fetched=b.get("fetched") or b.get("at"), errors=b.get("errors"), tz=tz or markets.LEAGUE_TZ)
    errors, providers, fb = fallback(b["errors"], v["providers"])
    out = {"sport": sport, "rows": v["rows"], "removed": v["removed"], "counts": v["counts"], "providers": providers, "schedule": v["schedule"],
           "injuries": v["injuries"], "checked": b["lines"], "errors": errors, "at": b.get("at"), "fetched": b.get("fetched"), "ttl": 900, "verified": True,
           "posts": v.get("posts") or {}}
    if fb:
        out["fallback"] = fb
    return out


def board_rows(sport, b):
    """The board's rows with the player record's team on each (players.py), before the market checks."""
    rows = [dict(_row(sport, r), **_who(sport, r)) for r in b["rows"]]
    if sport in players.SPORTS:
        players.check_board(sport, [(players.get(r.get("fid"), False) if r.get("fid") else None, r.get("team")) for r in b["rows"]])
    return rows


def _began(start, now):
    if not start:
        return False
    try:
        import datetime as _dt
        t = _dt.datetime.fromisoformat(str(start).replace("Z", "+00:00"))
        return (t if t.tzinfo else t.replace(tzinfo=_dt.timezone.utc)).timestamp() <= now
    except ValueError:
        return False


def _who(sport, r):
    """Who the prop is for, from the player record (players.py): the team every page shows, whether it is verified,
    and what the checks found. With no record (soccer, or a name no roster lists) the books' team stays, unverified."""
    book = next((x.get("book") for x in r.get("offers") or [] if x.get("book")), "the books")
    canon = lambda t: teamcheck.canon(sport, t) or (t or "")
    out = {"bookTeam": r.get("team") or "", "team": canon(r.get("team")), "opp": canon(r.get("opp")), "fid": r.get("fid") or "",
           "teamName": "", "teamStatus": "unknown", "rosterAt": None, "prev": None, "flags": [], "hold": False}
    rec = players.get(r["fid"], False) if sport in players.SPORTS and r.get("fid") else None
    if not rec:
        return out
    codes, note = players.check_row(sport, rec, book, r.get("team"), r.get("opp"))
    v = players.view(rec)
    # the ESPN athlete id, so the Prop Board can open the player's own page (#/player/<league>/<name>-<id>)
    out["espnId"] = str(v.get("pid") or "") if v.get("provider") == "espn" else ""
    out.update(team=v["teamAbbr"] or out["team"], teamName=v["teamName"], teamStatus=v["status"], rosterAt=v["rosterAt"], prev=v["prev"],
               flags=codes, hold=v["status"] == "checking" or any(c in players.ROW_HOLD for c in codes))
    if note:
        out["teamNote"], out["teamOk"] = note, False if out["hold"] else out.get("teamOk")
    return out


def _row(sport, r):
    return {"player": r["player"], "team": r.get("team") or "", "opp": r.get("opp") or next((x.get("opp") for x in r["offers"] if x.get("opp")), "") or "", "k": r["k"], "label": r["label"], "line": r["line"],
             "side": r["side"], "l5": r["l5"]["pct"], "l10": r["l10"]["pct"], "l20": r["l20"]["pct"], "avg": _r(r["avg"]),
             "books": sorted({x["book"] for x in r["offers"]}),
             # what the site's own pages need to show the same heat reading the Lab shows for this player and line:
             # the games behind the hit rates (value, home or away, minutes), newest first, and every posted price
             "games": [[_r(v), None if h is None else int(bool(h)), _r(m, 1), o, oa, (d[0] or "") if d else ""] for v, h, m, o, oa, *d in r.get("recent") or []],
             "offers": [{"book": x.get("book"), "line": x.get("line"), "kind": x.get("kind") or "standard", "pOver": x.get("pOver"), "mid": x.get("mid") or "", "status": x.get("status") or "", "at": x.get("at"), "game": x.get("game") or ""} for x in r["offers"]],
             "start": next((x.get("start") for x in r["offers"] if x.get("start")), None), "photo": img_url(r.get("photo")),
             "n": r["l10"].get("n"), "hit": r["l10"].get("hit"),
             # the hit rates shrunk toward the stat's own prior (propprior.py), the market's chance for this side, and
             # the shrunk last-10 rate minus that chance in points: the board's edge against the market
             **propprior.row_fields(sport, r),
             # the book's team against the team of the player whose games were read (None: can't tell)
             "teamOk": r.get("team_ok"), "foundTeam": r.get("found_team") or "",
             "teamNote": teamcheck.note(sport, r.get("team"), r.get("found_abbr"), r.get("found_team"), "MLB" if sport == "mlb" else "ESPN") if r.get("team_ok") is False else ""}


# ---------- teams ----------
UNIT = {"nba": "points", "wnba": "points", "nfl": "points", "nhl": "goals", "mlb": "runs", "soccer": "goals"}


def _team_stats(unit):
    U = unit.title()
    return [{"k": "pf", "l": f"Team {unit}"}, {"k": "pa", "l": f"{U} allowed"}, {"k": "tot", "l": f"Game total ({unit})"},
            {"k": "mar", "l": "Margin (vs spread)"}, {"k": "win", "l": "Win"}, {"k": "btts", "l": "Both teams score"}, {"k": "cs", "l": "Clean sheet / shutout"}]


def _game(gid, date, opp, opp_abbr, home, us, them, comp=""):
    us, them = bot.num(us), bot.num(them)
    if us is None or them is None or not date:
        return None
    v = {"pf": us, "pa": them, "tot": us + them, "mar": us - them, "win": 1 if us > them else 0, "btts": int(us > 0 and them > 0), "cs": int(them == 0)}
    return {"id": str(gid), "date": date.isoformat(), "opp": opp or "", "oppAbbr": opp_abbr or "", "home": home, "comp": comp,
            "res": "W" if us > them else "L" if us < them else "D", "score": f"{bot.fmt(us)}-{bot.fmt(them)}", "min": None, "v": v}


def _pick(cands, name):
    """cands: [(id, [names...], extra)] -> best match by name"""
    n = bot.norm(name)
    best, sc = None, 0
    for c in cands:
        for alias in c[1]:
            a = bot.norm(alias)
            if not a:
                continue
            s = 3 if a == n else 2 if (n in a.split() or a in n.split()) else 1.5 if (n in a or a in n) else 0
            if s > sc:
                best, sc = c, s
    return best


def _all(reads):
    """{key: (url, ttl)} -> {key: json}, read at once; a read that fails is left out."""
    from concurrent.futures import ThreadPoolExecutor
    stale = getattr(bot._reads, "stale_ok", False) if hasattr(bot, "_reads") else False

    def one(u):
        if stale:
            bot._reads.stale_ok = True
        return bot.get_json(*u)
    out = {}
    with ThreadPoolExecutor(max_workers=len(reads) or 1) as ex:
        futs = {k: ex.submit(one, u) for k, u in reads.items()}
        for k, f in futs.items():
            try:
                out[k] = f.result()
            except Exception:
                pass
    return out


def _espn_team(sport, name):
    path = bot.ESPN_PATH[sport]
    d = bot.get_json(f"{bot.ESPN}/{path}/teams", 86400)
    teams = [x.get("team") or {} for lg in (d.get("sports") or [{}])[0].get("leagues") or [] for x in lg.get("teams") or []]
    c = _pick([(t.get("id"), [t.get("displayName"), t.get("shortDisplayName"), t.get("nickname"), t.get("name"), t.get("abbreviation"), t.get("location")], t) for t in teams], name)
    if not c:
        raise LookupError(f"Couldn't find a {bot.SPORTS[sport]} team called {name}.")
    t, tid = c[2], c[0]
    logo = ((t.get("logos") or [{}])[0]).get("href") or ""
    y = bot.cur_season(sport)
    # the five ESPN reads at once instead of one after another (live review 5:40, Dec 8: the Matchup tool's team lookup
    # sat past 30 seconds when ESPN was slow); each one that fails is left out, as before
    got = _all({"info": (f"{bot.ESPN}/{path}/teams/{tid}", 3600), "s0": (f"{bot.ESPN}/{path}/teams/{tid}/schedule?season={y}", 1800),
                "s1": (f"{bot.ESPN}/{path}/teams/{tid}/schedule?season={y - 1}", 1800), "roster": (f"{bot.ESPN}/{path}/teams/{tid}/roster", 6 * 3600),
                "stats": (f"{bot.ESPN}/{path}/teams/{tid}/statistics", 6 * 3600)})
    info = (got.get("info") or {}).get("team") or {}
    games, upcoming = [], []
    for sch in (got.get("s0"), got.get("s1")):
        if sch is None:
            continue
        for ev in sch.get("events") or []:
            c0 = (ev.get("competitions") or [{}])[0]
            cs = c0.get("competitors") or []
            us = next((x for x in cs if str(x.get("id")) == str(tid)), None)
            them = next((x for x in cs if x is not us), None)
            if not us or not them:
                continue
            st = ((c0.get("status") or {}).get("type") or {})
            sc = lambda x: (x.get("score") or {}).get("value") if isinstance(x.get("score"), dict) else x.get("score")
            ot = them.get("team") or {}
            if st.get("completed"):
                g = _game(ev.get("id"), bot.parse_date(ev.get("date")), ot.get("displayName"), ot.get("abbreviation"), us.get("homeAway") == "home",
                          sc(us), sc(them), (ev.get("seasonType") or {}).get("name") or "")
                if g:
                    games.append(g)
            elif st.get("state") == "pre":
                upcoming.append({"date": ev.get("date"), "opp": ot.get("displayName") or "", "home": us.get("homeAway") == "home"})
    roster = []
    try:
        r = got.get("roster") or {}
        ath = r.get("athletes") or []
        flat = [a for grp in ath for a in (grp.get("items") or [])] if ath and "items" in ath[0] else ath
        for a in flat:
            roster.append({"name": a.get("displayName") or a.get("fullName") or "", "pos": (a.get("position") or {}).get("abbreviation") or "",
                           "num": a.get("jersey") or "", "photo": img_url((a.get("headshot") or {}).get("href") or ""),
                           "out": ((a.get("injuries") or [{}])[0] or {}).get("status") or ""})
    except Exception:
        pass
    stats, season_label = [], ""
    try:
        if got.get("stats") is not None:
            stats, season_label = _espn_team_stats(got["stats"])
    except Exception:
        pass
    rec = ((info.get("record") or {}).get("items") or [{}])[0].get("summary") or ""
    return {"id": str(tid), "name": t.get("displayName") or name, "abbr": t.get("abbreviation") or "", "logo": img_url(logo), "record": rec,
            "standing": info.get("standingSummary") or "", "games": games, "upcoming": upcoming, "roster": roster, "seasonStats": stats[:80],
            "statsSeason": season_label}


def _espn_team_stats(sd):
    """ESPN's team statistics as rows, and the season they cover. The same stat is listed under several categories
    (games played under every one): it is kept once. "v" is the season figure; "pg" is per game, only where ESPN gives
    one that differs from the figure itself, and the page labels it as per game."""
    res = sd.get("results") or {}
    cats = (res.get("stats") or {}).get("categories") or []
    seen, out = set(), []
    for cat in cats:
        for x in cat.get("stats") or []:
            label = x.get("displayName") or x.get("name") or ""
            v = x.get("displayValue")
            if not label or v in (None, "", "0", "0.0", "0.00") or label.lower() in seen:
                continue
            seen.add(label.lower())
            pg = x.get("perGameDisplayValue") or ""
            per_game_label = bool(re.search(r"game|average|avg|%|percent|pct|rating|ratio", label, re.I))   # already per game, a rate, or games played
            out.append({"cat": cat.get("displayName") or cat.get("name") or "", "l": label, "v": v,
                        "pg": "" if per_game_label or pg in ("", v) else pg, "rank": x.get("rankDisplayValue") or ""})
    season = sd.get("season") or res.get("season") or {}
    label = season.get("displayName") or (str(season.get("year")) if season.get("year") else "") if isinstance(season, dict) else ""
    return out, label


MLB_STATS = {   # what each MLB team stat means, said plainly: in pitching, runs, hits and home runs are the ones allowed
    "Hitting": [("avg", "Batting average"), ("obp", "On-base %"), ("slg", "Slugging %"), ("ops", "OPS"), ("runs", "Runs scored"), ("homeRuns", "Home runs"),
                ("hits", "Hits"), ("strikeOuts", "Strikeouts (batting)"), ("baseOnBalls", "Walks drawn"), ("stolenBases", "Stolen bases")],
    "Pitching": [("era", "ERA"), ("whip", "WHIP"), ("saves", "Saves"), ("strikeOuts", "Strikeouts (pitching)"), ("baseOnBalls", "Walks allowed"),
                 ("runs", "Runs allowed"), ("hits", "Hits allowed"), ("homeRuns", "Home runs allowed"), ("strikeoutsPer9Inn", "Strikeouts per 9 innings"),
                 ("walksPer9Inn", "Walks per 9 innings")],
}


def _mlb_team(name):
    d = bot.get_json(f"{bot.SAPI}/teams?sportId=1", 86400)
    c = _pick([(t.get("id"), [t.get("name"), t.get("teamName"), t.get("abbreviation"), t.get("locationName"), t.get("clubName")], t) for t in d.get("teams") or []], name)
    if not c:
        raise LookupError(f"Couldn't find an MLB team called {name}.")
    t, tid = c[2], c[0]
    y = dt_now().year
    games, upcoming, w, l = [], [], 0, 0
    for yr in (y, y - 1):
        try:
            sch = bot.get_json(f"{bot.SAPI}/schedule?sportId=1&teamId={tid}&season={yr}&gameType=R,F,D,L,W", 1800)
        except Exception:
            continue
        for day in sch.get("dates") or []:
            for g in day.get("games") or []:
                home = str(g["teams"]["home"]["team"]["id"]) == str(tid)
                us, them = (g["teams"]["home"], g["teams"]["away"]) if home else (g["teams"]["away"], g["teams"]["home"])
                if (g.get("status") or {}).get("abstractGameState") == "Final":
                    x = _game(g.get("gamePk"), bot.parse_date(g.get("gameDate")), them["team"].get("name"), "", home, us.get("score"), them.get("score"),
                              "Postseason" if g.get("gameType") in ("F", "D", "L", "W") else "Regular season")
                    if x:
                        games.append(x)
                elif (g.get("status") or {}).get("abstractGameState") == "Preview":
                    upcoming.append({"date": g.get("gameDate"), "opp": them["team"].get("name") or "", "home": home})
    roster = []
    try:
        for r in bot.get_json(f"{bot.SAPI}/teams/{tid}/roster?rosterType=active", 6 * 3600).get("roster") or []:
            pid = (r.get("person") or {}).get("id")
            roster.append({"name": (r.get("person") or {}).get("fullName") or "", "pos": (r.get("position") or {}).get("abbreviation") or "", "num": r.get("jerseyNumber") or "",
                           "photo": img_url(f"https://img.mlbstatic.com/mlb-photos/image/upload/w_120,q_auto:best/v1/people/{pid}/headshot/67/current") if pid else "", "out": ""})
    except Exception:
        pass
    stats = []
    try:
        sd = bot.get_json(f"{bot.SAPI}/teams/{tid}/stats?stats=season&group=hitting,pitching&season={y}", 6 * 3600)
        for grp in sd.get("stats") or []:
            cat = ((grp.get("group") or {}).get("displayName") or "").title()
            st = ((grp.get("splits") or [{}])[0] or {}).get("stat") or {}
            for k, label in MLB_STATS.get(cat, []):
                if st.get(k) not in (None, ""):
                    stats.append({"cat": cat, "l": label, "v": str(st[k]), "pg": "", "rank": ""})
    except Exception:
        pass
    return {"id": str(tid), "name": t.get("name") or name, "abbr": t.get("abbreviation") or "", "logo": img_url(f"https://www.mlbstatic.com/team-logos/{tid}.svg"),
            "record": "", "standing": "", "games": games, "upcoming": upcoming, "roster": roster, "seasonStats": stats, "statsSeason": f"{y} regular season" if stats else ""}


def re_label(k):
    import re as _re
    return {"avg": "Batting average", "obp": "On-base %", "slg": "Slugging %", "ops": "OPS", "era": "ERA", "whip": "WHIP"}.get(k) or _re.sub(r"([A-Z0-9]+)", r" \1", k).capitalize()


def dt_now():
    import datetime as _dt
    return _dt.datetime.now(_dt.timezone.utc)


def _soccer_team(name):
    if not bot.D.get("fm_team"):
        raise LookupError("Soccer teams aren't available right now.")
    d = bot.D["fm_team"](name)
    if not d or d.get("error"):
        raise LookupError(f"Couldn't find {name} on FotMob.")
    tid, games, upcoming = str(d.get("id")), [], []
    for f in d.get("fixtures") or []:
        home = str((f.get("home") or {}).get("id")) == tid
        opp = (f.get("away") if home else f.get("home")) or {}
        if f.get("finished") and f.get("score"):
            g = _game(f.get("id"), bot.parse_date(f.get("utc")), opp.get("name"), (opp.get("short") or "")[:3], home,
                      f["score"][0 if home else 1], f["score"][1 if home else 0], f.get("tournament") or "")
            if g:
                games.append(g)
        elif not f.get("started") and not f.get("cancelled"):
            upcoming.append({"date": f.get("utc"), "opp": opp.get("name") or "", "home": home, "comp": f.get("tournament") or ""})
    roster = [{"name": m.get("name") or "", "pos": m.get("position") or m.get("group") or "", "num": m.get("number") or "", "photo": img_url(m.get("photo")),
               "out": (m.get("injury") or {}).get("text") or "", "g": m.get("goals"), "a": m.get("assists")} for m in d.get("squad") or []]
    return {"id": tid, "name": d.get("name") or name, "abbr": "", "logo": img_url(d.get("crest")), "record": "", "standing": d.get("coach") and f"Coach: {d['coach']}" or "",
            "games": games, "upcoming": upcoming, "roster": roster, "seasonStats": []}


def _next_event(sport, t, nxt):
    """The scoreboard entry for the team's next game that hasn't started (a game in progress has no pre-game lines)."""
    import datetime as _dt
    want = bot.norm(t["name"])
    when = bot.parse_date(nxt.get("date"))
    today = dt_now()
    for add in range(0, 9):
        d = today + _dt.timedelta(days=add)
        if when and d.date() > when.date() + _dt.timedelta(days=1):
            break
        for e in bot.events(sport, None, d.strftime("%Y%m%d")):
            if e["state"] != "pre":
                continue
            for side in ("home", "away"):
                if (sport != "soccer" and e[side]["id"] == t["id"]) or bot.norm(e[side]["name"]) == want:
                    return e
    return bot.find_game(sport, t["name"])


def team(sport, name):
    if sport not in bot.SPORTS:
        raise LookupError("Pick a sport.")
    if not (name or "").strip():
        raise LookupError("Type a team's name.")
    name = name.strip()

    def go():
        return _soccer_team(name) if sport == "soccer" else _mlb_team(name) if sport == "mlb" else _espn_team(sport, name)
    t = bot.memo(("labteam", sport, bot.norm(name)), 1800, go)
    games = sorted(t["games"], key=lambda g: g["date"], reverse=True)[:82]
    if not games:
        raise LookupError(f"No finished games found for {t['name']}.")
    unit = UNIT[sport]
    keys = ["pf", "pa", "tot", "mar", "win"] + (["btts", "cs"] if sport in ("soccer", "nhl") else ["cs"] if sport == "mlb" else [])
    stats = [dict(s, n=len(games)) for s in _team_stats(unit) if s["k"] in keys]
    up = sorted([u for u in t["upcoming"] if u.get("date")], key=lambda u: u["date"])
    nxt = up[0] if up else None
    lines = []
    if nxt:
        try:
            e = _next_event(sport, t, nxt)
            if e:
                home = bot.norm(e["home"]["name"]) == bot.norm(t["name"]) or e["home"]["id"] == t["id"]
                od, book = e.get("odds") or {}, ((e.get("odds") or {}).get("provider") or {}).get("name") or "DraftKings"
                sp = bot.num(od.get("spread"))
                if sp is not None:   # ESPN's spread is the home side's; covering means margin > -our spread
                    ours = sp if home else -sp
                    lines.append({"k": "mar", "line": -ours, "book": book, "kind": f"spread {'+' if ours > 0 else ''}{bot.fmt(ours)}", "pOver": None, "opp": nxt["opp"]})
                if bot.num(od.get("overUnder")) is not None:
                    lines.append({"k": "tot", "line": bot.num(od["overUnder"]), "book": book, "kind": "total", "pOver": None, "opp": nxt["opp"]})
                m = bot.market(e)
                if m:
                    lines.append({"k": "win", "line": 0.5, "book": book, "kind": "moneyline", "pOver": m["home" if home else "away"], "opp": nxt["opp"]})
                nxt["details"] = od.get("details") or ""
        except Exception:
            pass
    start = bot.season_start(sport)
    return {"kind": "team", "sport": sport, "sportLabel": bot.SPORTS[sport], "name": t["name"], "team": t.get("standing") or "", "photo": t["logo"], "abbr": t["abbr"],
            "record": t["record"], "unit": unit, "seasonStart": start.isoformat(), "stats": stats, "games": games, "missed": missed, "missedChecked": missed_ok, "lines": lines, "next": nxt,
            "roster": t["roster"][:60], "seasonStats": t["seasonStats"], "statsSeason": t.get("statsSeason") or "", "at": int(time.time())}


def handle(path, q, signed_in=False):
    """GET /api/lab/<path> -> (status, obj or (content_type, bytes))"""
    if path == "img":
        st, ct, data = img(q.get("u"), q.get("w"))
        return st, (ct, data)
    if path == "fonts.css":
        return 200, ("text/css; charset=utf-8", fonts_css(q.get("theme") or "").encode())
    if path == "session":
        return session(q, signed_in)
    if not signed_in and not check_pass(q.get("_pass")):
        return 401, {"error": "Your Lab pass expired. Type /lab in Discord again.", "need": "lab"}
    try:
        sp = q.get("sport") or "nba"
        if sp in ("ufc", "boxing"):   # fighters: one fight is one game
            if path == "player":
                d = labfight.ufc(q.get("name") or "") if sp == "ufc" else labfight.box(q.get("name") or "")
                d["photo"] = img_url(d.get("photo"))
                return 200, d
            if path == "team":
                raise LookupError("Fight sports have fighters, not teams. Search a fighter on the Player tab.")
            if path == "board":
                return 200, {"sport": sp, "rows": [], "checked": 0, "errors": [], "note": "Sportsbooks don't post player props for fights. Search a fighter to see every fight, stat by stat."}
        if path == "player":
            on = lambda k: str(q.get(k) or "").lower() in ("1", "true", "yes")
            if on("warm"):
                return 202, warm_player(sp, q.get("name") or "", (q.get("team") or "")[:8])
            mode = "fast" if on("fast") and not on("deep") else "full"
            return 200, player(sp, q.get("name") or "", q.get("stat") or "", (q.get("team") or "")[:8], mode=mode)
        if path == "team":
            return 200, team(sp, q.get("name") or "")
        if path == "board":
            return 200, board(sp)
        if path == "pool":   # Trend Finder, Streaks, Matchups and the splits module (labtrends.py)
            import labtrends
            return 200, labtrends.pool(sp)
    except LookupError as e:
        return 404, {"error": str(e)}
    except SourceDown as e:
        print(f"lab: /{path} {e.source} {e.cls}: {e}")
        return 503, {"error": str(e), "source": e.source, "reason": e.cls, "retryAfter": e.retry}
    except Exception as e:
        print(f"lab: /{path} failed: {type(e).__name__}: {e}")
        return 502, {"error": "A data source didn't answer. Try again in a minute."}
    return 404, {"error": "unknown"}
