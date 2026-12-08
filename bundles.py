"""Floodlight · the built files in dist/ (Prompt 4, tools/build.mjs).

The page is served from dist/ only while dist/ matches the source files. dist/manifest.json lists a hash of every source
file it was built from. When a source file changes after the build (someone edited a script and didn't run
`node tools/build.mjs`), the server notices and serves the unbundled files again, so the page never runs old code.
The check reads only file sizes and times on each request, and hashes the files again only when one of those changed.

FLOODLIGHT_BUNDLES=0 always serves the unbundled files.
"""
import hashlib
import json
import os
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
_lock = threading.Lock()
_seen = {"stamp": None, "manifest": None}


def _stamp(names):
    out = []
    for n in names:
        try:
            st = (ROOT / n).stat()
            out.append((n, st.st_mtime_ns, st.st_size))
        except OSError:
            out.append((n, None, None))
    return tuple(out)


def manifest():
    """dist/manifest.json while it matches the source files, otherwise None."""
    if os.environ.get("FLOODLIGHT_BUNDLES") == "0":
        return None
    try:
        raw = (DIST / "manifest.json").read_bytes()
    except OSError:
        return None
    with _lock:
        try:
            m = json.loads(raw)
            sources = m["sources"]
        except (ValueError, KeyError, TypeError):
            return None
        stamp = (hashlib.sha1(raw).hexdigest(), _stamp(sorted(sources)))
        if _seen["stamp"] != stamp:
            fresh = True
            for name, want in sources.items():
                try:
                    have = hashlib.sha256((ROOT / name).read_bytes()).hexdigest()[:16]
                except OSError:
                    have = None
                if have != want:
                    fresh = False
                    print(f"bundles: {name} changed since the last build, serving the unbundled files (run: node tools/build.mjs)", flush=True)
                    break
            if fresh:
                fresh = all((DIST / f).is_file() for f in [*m.get("files", []), *m.get("brotli", []), *m.get("pages", []), m.get("sw", "sw.js")])
            _seen["stamp"], _seen["manifest"] = stamp, (m if fresh else None)
        return _seen["manifest"]


def page_for(signed_out_on_gated_site):
    """The dist/ page to serve for "/", or None for the unbundled index.html."""
    m = manifest()
    if not m:
        return None
    return DIST / ("landing.html" if signed_out_on_gated_site else "index.html")


def asset(name):
    """dist/<name> when it belongs to the current build, otherwise None."""
    m = manifest()
    if not m or name not in m.get("files", ()):
        return None
    return DIST / name


def service_worker():
    """dist/sw.js (this build's cache name and the files it keeps at install), or None for the plain sw.js."""
    m = manifest()
    return DIST / m.get("sw", "sw.js") if m else None


def build_id():
    m = manifest()
    return m.get("build") if m else None
