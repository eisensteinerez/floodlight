"""Floodlight saved data: accounts, sessions, forecasts and settings.

Always written to the local cache folder. When DATABASE_URL is set (a free Neon Postgres database, for example),
each file is also kept in the database, because free hosts like Render wipe their disk whenever the site sleeps
or restarts. On start the database copy wins.
"""
import json
import os
import re
import ssl
import threading
import urllib.parse
from pathlib import Path

# Accept the connection string even if it was pasted with "psql" or quotes around it.
_m = re.search(r"postgres(?:ql)?://[^\s'\"]+", os.environ.get("DATABASE_URL") or "")
URL = _m.group(0) if _m else ""
_lock = threading.Lock()
_conn = None


def _db():
    global _conn
    if _conn is None:
        import pg8000.native
        u = urllib.parse.urlparse(URL)
        params = urllib.parse.parse_qs(u.query)
        need_ssl = params.get("sslmode", ["require"])[0] != "disable"
        _conn = pg8000.native.Connection(
            user=urllib.parse.unquote(u.username or ""), password=urllib.parse.unquote(u.password or ""),
            host=u.hostname, port=u.port or 5432, database=(u.path or "/").lstrip("/") or "postgres",
            ssl_context=ssl.create_default_context() if need_ssl else None, timeout=20)
        _conn.run("CREATE TABLE IF NOT EXISTS floodlight_kv (name TEXT PRIMARY KEY, data TEXT NOT NULL, "
                  "updated TIMESTAMPTZ NOT NULL DEFAULT now())")
    return _conn


def _run(sql, **kw):
    """Run a query, reconnecting once if the database dropped the connection while the site slept."""
    global _conn
    for attempt in (1, 2):
        try:
            return _db().run(sql, **kw)
        except Exception:
            try:
                if _conn is not None:
                    _conn.close()
            except Exception:
                pass
            _conn = None
            if attempt == 2:
                raise


def enabled():
    return bool(URL)


def load(path, default):
    path = Path(path)
    if URL:
        try:
            with _lock:
                rows = _run("SELECT data FROM floodlight_kv WHERE name = :n", n=path.name)
            if rows:
                return json.loads(rows[0][0])
        except Exception as e:
            print(f"storage: couldn't read {path.name} from the database: {e}")
    try:
        return json.loads(path.read_text())
    except Exception:
        return default


def save(path, data):
    path = Path(path)
    text = json.dumps(data)
    path.parent.mkdir(exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(text)
    tmp.replace(path)
    try:
        path.chmod(0o600)
    except Exception:
        pass
    if URL:
        try:
            with _lock:
                _run("INSERT INTO floodlight_kv (name, data, updated) VALUES (:n, :d, now()) "
                     "ON CONFLICT (name) DO UPDATE SET data = EXCLUDED.data, updated = now()", n=path.name, d=text)
        except Exception as e:
            print(f"storage: couldn't save {path.name} to the database: {e}")


# ---------- kept answers for a cold start ----------
# Render wipes the disk on every restart and deploy, so a cache kept only on disk is empty when the first visitor comes
# (supervisor review of v1.140: Home took about 6 s; /api/box/cards took 9 s after a deploy). keep() writes the disk
# copy every time and the database copy at most once every `every` seconds, in the background, and never one bigger
# than KEEP_CAP. kept() reads it back on start (the database copy wins, as with load()).
KEEP_CAP = 2_000_000
_kept_at = {}
SPAWN = lambda fn: threading.Thread(target=fn, daemon=True, name="storage-keep").start()


def keep(path, data, every=600, now=None):
    """-> True when the database copy was (scheduled to be) written."""
    import time
    path = Path(path)
    text = json.dumps(data, separators=(",", ":"), default=str)
    try:
        path.parent.mkdir(exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(text)
        tmp.replace(path)
    except Exception as e:
        print(f"storage: couldn't keep {path.name} on disk: {e}")
    t = time.time() if now is None else now
    if not URL or t - _kept_at.get(path.name, 0) < every or len(text) > KEEP_CAP:
        return False
    _kept_at[path.name] = t

    def put():
        try:
            with _lock:
                _run("INSERT INTO floodlight_kv (name, data, updated) VALUES (:n, :d, now()) "
                     "ON CONFLICT (name) DO UPDATE SET data = EXCLUDED.data, updated = now()", n=path.name, d=text)
        except Exception as e:
            print(f"storage: couldn't keep {path.name} in the database: {e}")
    SPAWN(put)
    return True


def kept(path, default=None):
    return load(path, default)
