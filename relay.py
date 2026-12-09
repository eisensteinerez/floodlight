"""Floodlight · relay: how the server passes an outside feed on to the pages without hammering it or going blank.

1. Shelf(ttl, keep): one copy per address.
   - Fresh (younger than ttl): served as it is, no request.
   - Older than ttl: served at once, and one background request fetches a new copy (stale-while-revalidate).
   - No copy yet: the first caller fetches it; anyone asking for the same address meanwhile waits for that one request
     instead of sending their own (request coalescing).
   - The provider fails: the last good copy (younger than keep) is served and marked stale, so the page can say
     "showing the last update from 9:41 PM" instead of failing. With no copy, the error goes back to the caller.
   - The provider says Retry-After (429 or 503): no request goes to it until then (at most 10 minutes); copies are
     served meanwhile.
   Used for Kalshi (90 s per query) and FotMob league tables (60 s).

2. image(url): a picture from an allowed host (FotMob, Transfermarkt, ESPN's CDN), fetched once, kept on disk and
   in memory, and served from here with a long cache life. The page never waits on, or leaks its visitors to, the
   picture host, and a host that rate-limits us no longer breaks every crest on the page.

No new provider, no paid service: these are the same addresses the server already read.
"""
import hashlib
import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

D = {"cache_dir": None, "ua": "Mozilla/5.0 (Floodlight)", "now": time.time, "spawn": None}
REST_MAX = 600


def setup(**deps):
    D.update({k: v for k, v in deps.items() if v is not None})


def _now():
    return D["now"]()


def _retry_after(e):
    """Seconds from a Retry-After header on an HTTP error, or None."""
    try:
        v = (getattr(e, "headers", None) or {}).get("Retry-After")
        return max(0, min(REST_MAX, int(float(v)))) if v else None
    except (TypeError, ValueError):
        return None


class Stale(Exception):
    pass


class Refused(Stale):
    """The provider turned us away (401 or 403: a key it wants and we don't have, or one that expired). Asking again
    soon won't change that, so the shelf rests for REFUSED_REST and callers get this at once, with no request."""
    def __init__(self, msg, wait):
        super().__init__(msg)
        self.wait = max(1, int(wait))


REFUSED_REST = 1800   # 30 minutes


SAVE_EVERY = 60   # a shelf with a file writes it at most once a minute (and at once when the provider refuses us)


class Shelf:
    def __init__(self, name, ttl, keep, fetch, limit=500, file=None):
        self.name, self.ttl, self.keep, self.fetch, self.limit = name, ttl, keep, fetch, limit
        self.copies = {}       # key -> (saved_at, data)
        self.flight = {}       # key -> threading.Event while one request is out
        self.errors = {}       # key -> the last error, for the callers that waited on it
        self.rest_until = 0    # Retry-After from the provider
        self.refused = None    # (status, at) while the provider is turning us away
        self.lock = threading.Lock()
        self.stats = {"hit": 0, "stale": 0, "fetch": 0, "joined": 0, "failed": 0, "rested": 0}
        # file: the copies and the rest are kept on disk, so a restart (every deploy) still has the last good copy and
        # doesn't ask a provider that turned us away again at once (FotMob, live review of v1.75, Dec 9)
        self.file, self.saved = (Path(file) if file else None), 0
        self._load()

    def _load(self):
        if not self.file:
            return
        try:
            d = json.loads(self.file.read_text())
            now = _now()
            self.copies = {k: (float(at), data) for k, at, data in d.get("copies") or [] if now - float(at) < self.keep}
            self.rest_until = float(d.get("rest_until") or 0)
            self.refused = tuple(d["refused"]) if d.get("refused") and self.rest_until > now else None
        except FileNotFoundError:
            pass
        except Exception as e:   # a broken file: start empty, as before
            print(f"relay: {self.name} shelf file unreadable ({type(e).__name__}); starting empty", flush=True)

    def save(self, force=False):
        if not self.file or (not force and _now() - self.saved < SAVE_EVERY):
            return
        self.saved = _now()
        with self.lock:
            d = {"copies": [[k, at, data] for k, (at, data) in self.copies.items()], "rest_until": self.rest_until,
                 "refused": list(self.refused) if self.refused else None}
        try:
            self.file.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.file.with_suffix(".tmp")
            tmp.write_text(json.dumps(d, separators=(",", ":")))
            tmp.replace(self.file)
        except Exception as e:
            print(f"relay: couldn't save the {self.name} shelf ({type(e).__name__}: {e})", flush=True)

    def _store(self, key, data):
        with self.lock:
            self.copies[key] = (_now(), data)
            if len(self.copies) > self.limit:   # drop the oldest copies past the limit
                for k, _ in sorted(self.copies.items(), key=lambda kv: kv[1][0])[: len(self.copies) - self.limit]:
                    self.copies.pop(k, None)
        self.save()

    def _go(self, key, arg):
        """One request for key; whoever else asks meanwhile waits on it. Returns data or raises."""
        try:
            self.stats["fetch"] += 1
            data = self.fetch(arg)
            self._store(key, data)
            self.errors.pop(key, None)
            self.refused = None
            return data
        except Exception as e:
            self.stats["failed"] += 1
            if isinstance(e, urllib.error.HTTPError) and e.code in (401, 403):
                now = _now()
                self.refused = (e.code, now)
                self.rest_until = max(self.rest_until, now + REFUSED_REST)
                self.errors[key] = e
                self.save(force=True)
                print(f"relay: {self.name} refused us (HTTP {e.code}); not asking again for {REFUSED_REST // 60} minutes", flush=True)
                raise Refused(f"{self.name} refused our requests (HTTP {e.code})", self.rest_until - now) from e
            ra = _retry_after(e) if isinstance(e, urllib.error.HTTPError) and e.code in (429, 503) else None
            if ra:
                self.rest_until = max(self.rest_until, _now() + ra)
            self.errors[key] = e
            raise
        finally:
            with self.lock:
                ev = self.flight.pop(key, None)
            if ev:
                ev.set()

    def _refresh_behind(self, key, arg):
        with self.lock:
            if key in self.flight:
                return
            self.flight[key] = threading.Event()

        def run():
            try:
                self._go(key, arg)
            except Exception:
                pass
        (D["spawn"] or (lambda f: threading.Thread(target=f, daemon=True).start()))(run)

    def get(self, key, arg=None):
        """(data, saved_at, stale). stale is True when the copy shown is older than it should be: the provider is resting
        us, or the copy is over three ttl old (the background refreshes behind it keep failing)."""
        arg = key if arg is None else arg
        now = _now()
        with self.lock:
            hit = self.copies.get(key)
        if hit and now - hit[0] < self.ttl:
            self.stats["hit"] += 1
            return hit[1], hit[0], False
        resting = now < self.rest_until
        if hit and now - hit[0] < self.keep:
            if resting:
                self.stats["rested"] += 1
                return hit[1], hit[0], True
            self._refresh_behind(key, arg)    # serve this copy now, the next caller gets the new one
            self.stats["stale"] += 1
            return hit[1], hit[0], now - hit[0] >= 3 * self.ttl
        if resting:
            self.stats["rested"] += 1
            if self.refused:
                raise Refused(f"{self.name} refused our requests (HTTP {self.refused[0]})", self.rest_until - now)
            raise Stale(f"{self.name} asked us to wait")
        with self.lock:
            ev = self.flight.get(key)
            mine = ev is None
            if mine:
                self.flight[key] = threading.Event()
            else:
                self.stats["joined"] += 1
        if mine:   # past keep a copy is too old to show, so a failure here goes back to the caller
            return self._go(key, arg), _now(), False
        ev.wait(30)
        with self.lock:
            got = self.copies.get(key)
        if got and _now() - got[0] < self.keep:
            return got[1], got[0], False
        if self.refused:
            raise Refused(f"{self.name} refused our requests (HTTP {self.refused[0]})", self.rest_until - _now())
        raise self.errors.get(key) or Stale(f"{self.name} did not answer")


# ---------- pictures ----------
IMG_HOSTS = ("images.fotmob.com", "img.a.transfermarkt.technology", "tmssl.akamaized.net", "a.espncdn.com", "img.legaseriea.it")
IMG_MAX = 600_000
_mem, _mem_order, _img_lock, _img_flight = {}, [], threading.Lock(), {}
MEM_MAX = 400


def allowed(url):
    try:
        u = urllib.parse.urlsplit(url)
    except ValueError:
        return False
    return u.scheme == "https" and any(u.hostname == h or (u.hostname or "").endswith("." + h) for h in IMG_HOSTS)


def _kind(b):
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if b[:2] == b"\xff\xd8":
        return "image/jpeg"
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        return "image/webp"
    if b[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    return None   # SVG and anything else is refused: a picture must not carry script


def _disk(url):
    d = D.get("cache_dir")
    return Path(d) / "img" / (hashlib.sha1(url.encode()).hexdigest() + ".bin") if d else None


def _remember(url, item):
    with _img_lock:
        if url not in _mem:
            _mem_order.append(url)
        _mem[url] = item
        while len(_mem_order) > MEM_MAX:
            _mem.pop(_mem_order.pop(0), None)


def _download(url):
    req = urllib.request.Request(url, headers={"User-Agent": D["ua"], "Accept": "image/avif,image/webp,image/png,image/*;q=0.8"})
    with urllib.request.urlopen(req, timeout=12) as r:
        b = r.read(IMG_MAX + 1)
    if len(b) > IMG_MAX:
        raise ValueError("picture too large")
    kind = _kind(b)
    if not kind:
        raise ValueError("not a picture")
    return kind, b


def image(url):
    """(content type, bytes) for an allowed picture address; memory, then disk, then one download (shared by everyone
    asking for it at the same moment). Raises ValueError for an address that is not allowed or not a picture."""
    if not allowed(url):
        raise ValueError("host not allowed")
    with _img_lock:
        hit = _mem.get(url)
    if hit:
        return hit
    f = _disk(url)
    if f and f.exists():
        b = f.read_bytes()
        kind = _kind(b)
        if kind:
            _remember(url, (kind, b))
            return kind, b
    with _img_lock:
        ev = _img_flight.get(url)
        mine = ev is None
        if mine:
            ev = _img_flight[url] = threading.Event()
    if not mine:
        ev.wait(20)
        with _img_lock:
            hit = _mem.get(url)
        if hit:
            return hit
        raise ValueError("picture did not load")
    try:
        kind, b = _download(url)
        if f:
            try:
                f.parent.mkdir(parents=True, exist_ok=True)
                tmp = f.with_suffix(".tmp")
                tmp.write_bytes(b)
                tmp.replace(f)
            except OSError:
                pass   # a full or read-only disk: memory still has it
        _remember(url, (kind, b))
        return kind, b
    finally:
        with _img_lock:
            _img_flight.pop(url, None)
        ev.set()
