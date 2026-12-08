"""The built bundles (Prompt 4, tools/build.mjs and bundles.py): dist/ is up to date with the source files, the server
serves the page from dist/ while it is, only the current build's files are served from /dist/, and an edited source
file makes the server fall back to the unbundled files instead of serving old code.
Run: python3 -m pytest tests/test_bundles.py   (after: node tools/build.mjs)"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
sys.path.insert(0, HERE)
from test_accounts_billing import _port  # noqa: E402

import bundles  # noqa: E402

MANIFEST = os.path.join(ROOT, "dist", "manifest.json")


def manifest():
    with open(MANIFEST) as f:
        return json.load(f)


def start(env_extra=None, gated=False):
    data = tempfile.mkdtemp(prefix="fl-bundles-")
    port = _port()
    env = {**os.environ, "FLOODLIGHT_DATA_DIR": data}
    for k in ("PORT", "RENDER", "FLOODLIGHT_OPEN", "FLOODLIGHT_BUNDLES", "DATABASE_URL", "STRIPE_SECRET_KEY", "RESEND_API_KEY", "DISCORD_BOT_TOKEN"):
        env.pop(k, None)
    env["RENDER" if gated else "FLOODLIGHT_OPEN"] = "1"
    env.update(env_extra or {})
    p = subprocess.Popen([sys.executable, "server.py", str(port)], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    for _ in range(100):
        try:
            urllib.request.urlopen(base + "/api/version", timeout=1)
            break
        except Exception:
            time.sleep(0.2)
    return p, base, data


def get(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


@pytest.fixture(scope="module")
def open_server():
    p, base, data = start()
    yield base
    p.terminate()
    p.wait(5)
    shutil.rmtree(data, ignore_errors=True)


def test_dist_is_up_to_date_with_the_sources():
    r = subprocess.run(["node", "tools/build.mjs", "--check"], cwd=ROOT, capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
    assert bundles.manifest() is not None


def test_every_page_script_is_in_one_bundle_in_page_order():
    html = open(os.path.join(ROOT, "index.html")).read()
    scripts = re.findall(r'<script src="([^"]+)"></script>', html)
    built = open(os.path.join(ROOT, "dist", "index.html")).read()
    order = re.findall(r'<script defer src="/dist/([a-z]+)\.[0-9a-f]+\.js"></script>', built)
    assert order[0] == "boot" and order[-1] == "members" and len(order) == len(set(order))
    for s in scripts:   # no page script is left as its own tag
        assert f'src="{s}"' not in built


def test_the_page_comes_from_dist(open_server):
    st, h, body = get(open_server + "/")
    assert st == 200 and b"/dist/boot." in body and b'<script src="core.js">' not in body
    assert h["Cache-Control"].startswith("no-cache")


def test_only_the_current_builds_files_are_served(open_server):
    m = manifest()
    for f in m["files"][:4]:
        st, h, body = get(open_server + "/dist/" + f)
        assert st == 200 and len(body) > 100, f
    for bad in ("/dist/boot.0000000000.js", "/dist/manifest.json", "/dist/../server.py", "/dist/.boot.src.js"):
        assert get(open_server + bad)[0] == 404, bad


def test_a_sourcemap_names_the_original_files(open_server):
    m = manifest()
    st, h, body = get(open_server + "/dist/" + m["js"]["boot"] + ".map")
    assert st == 200 and "json" in h["Content-Type"]
    srcs = json.loads(body)["sources"]
    assert "/access.js" in srcs and "/landing.js" in srcs


def test_without_bundles_the_page_is_unbundled():
    p, base, data = start({"FLOODLIGHT_BUNDLES": "0"})
    try:
        st, h, body = get(base + "/")
        assert st == 200 and b'<script src="core.js"></script>' in body and b"/dist/" not in body
        assert get(base + "/dist/" + manifest()["js"]["boot"])[0] == 404
    finally:
        p.terminate()
        p.wait(5)
        shutil.rmtree(data, ignore_errors=True)


def test_an_edited_source_file_falls_back_to_the_unbundled_page(monkeypatch, tmp_path):
    """Copy the site, change one script after the build: the copy's manifest no longer matches, so no bundles."""
    m = manifest()
    for name in m["sources"]:
        dst = tmp_path / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(os.path.join(ROOT, name), dst)
    shutil.copytree(os.path.join(ROOT, "dist"), tmp_path / "dist")
    monkeypatch.setattr(bundles, "ROOT", tmp_path)
    monkeypatch.setattr(bundles, "DIST", tmp_path / "dist")
    monkeypatch.setattr(bundles, "_seen", {"stamp": None, "manifest": None})
    monkeypatch.delenv("FLOODLIGHT_BUNDLES", raising=False)
    assert bundles.manifest() is not None and bundles.page_for(False).name == "index.html"
    with open(tmp_path / "home.js", "a") as f:
        f.write("\n// edited after the build\n")
    assert bundles.manifest() is None and bundles.page_for(False) is None and bundles.asset(m["js"]["boot"]) is None


def test_signed_out_visitors_get_the_landing_page_and_members_the_app():
    import accounts
    p, base, data = start(gated=True)
    try:
        m = manifest()
        st, h, body = get(base + "/")
        assert st == 200 and m["js"]["boot"].encode() in body and m["js"]["public"].encode() in body
        assert m["js"]["soccer"].encode() not in body and m["js"]["members"].encode() not in body
        assert "Cookie" in h["Vary"]
        req = urllib.request.Request(base + "/api/auth/signup", method="POST", headers={"Content-Type": "application/json"},
                                     data=json.dumps({"username": "bundle1", "password": "password123", "email": "bundle1@example.com",
                                                      "terms": accounts.TERMS_VERSION, "adult": True}).encode())
        with urllib.request.urlopen(req, timeout=10) as r:
            cookie = r.headers["Set-Cookie"].split(";", 1)[0]
        st, h, body = get(base + "/", {"Cookie": cookie})
        assert st == 200 and m["js"]["soccer"].encode() in body and m["js"]["members"].encode() in body
        st, h, body = get(base + "/", {"Cookie": "fl_session=not-a-real-session"})
        assert m["js"]["soccer"].encode() not in body
    finally:
        p.terminate()
        p.wait(5)
        shutil.rmtree(data, ignore_errors=True)


def test_built_files_are_sent_as_brotli_or_gzip_and_kept_for_a_year(open_server):
    f = manifest()["js"]["boot"]
    st, h, body = get(open_server + "/dist/" + f, {"Accept-Encoding": "gzip, deflate, br"})
    assert st == 200 and h["Content-Encoding"] == "br" and h["Cache-Control"] == "public, max-age=31536000, immutable"
    with open(os.path.join(ROOT, "dist", f + ".br"), "rb") as fh:
        assert body == fh.read()
    st, h, body = get(open_server + "/dist/" + f, {"Accept-Encoding": "gzip"})
    assert h["Content-Encoding"] == "gzip"
    st, h, body = get(open_server + "/dist/" + f)
    assert "Content-Encoding" not in h and b"readyState" in body[:200]
    assert h["X-Content-Type-Options"] == "nosniff" and h["Referrer-Policy"] == "strict-origin-when-cross-origin"
