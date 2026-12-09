"""Predictions' Games tab (live review of v1.122): the skeleton showed for 10-15 s because /api/forecast/list, an
in-memory read, waited for one of the few API threads behind six sports' slow player-line boards. It is a quick
request now, and the forecaster hands back its last list instead of waiting while it saves.
Run: python3 -m pytest tests/test_forecast_list_quick.py"""
import os
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
sys.path.insert(0, HERE)
from test_accounts_billing import _port  # noqa: E402

import forecaster  # noqa: E402


def _start():
    port, data = _port(), tempfile.mkdtemp(prefix="fl-fclist-")
    env = {**os.environ, "FLOODLIGHT_DATA_DIR": data, "FLOODLIGHT_OPEN": "1", "FLOODLIGHT_API_THREADS": "2", "FLOODLIGHT_TEST_SLOW": "1"}
    for k in ("PORT", "RENDER", "DATABASE_URL", "STRIPE_SECRET_KEY", "RESEND_API_KEY", "DISCORD_BOT_TOKEN"):
        env.pop(k, None)
    p = subprocess.Popen([sys.executable, "server.py", str(port)], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    for _ in range(100):
        try:
            urllib.request.urlopen(base + "/api/version", timeout=1)
            break
        except Exception:
            time.sleep(0.2)
    return p, base


def test_the_forecast_list_does_not_wait_behind_slow_requests():
    p, base = _start()
    try:
        for _ in range(2):   # every API thread busy, as when Predictions asks for six sports' lines at once
            threading.Thread(target=lambda: urllib.request.urlopen(base + "/api/test/slow?s=6", timeout=20).read(), daemon=True).start()
        time.sleep(0.6)
        t = time.time()
        with urllib.request.urlopen(base + "/api/forecast/list", timeout=20) as r:
            assert r.status == 200 and b'"matches"' in r.read()
        took = time.time() - t
        assert took < 2, f"the forecast list waited {took:.1f} s for a thread"
    finally:
        p.terminate()
        p.wait(5)


def test_upcoming_hands_back_the_last_list_while_the_forecaster_is_saving():
    now = time.time()
    forecaster.TRACKED["soccer:t1"] = {"sport": "soccer", "id": "t1", "ko": now + 3600, "home": "A", "away": "B"}
    forecaster.FORECASTS["soccer:t1"] = {"snaps": [{"pick": "home", "final": {"home": .5, "draw": .3, "away": .2}, "top": .5}]}
    try:
        first = forecaster.upcoming()
        assert [m["key"] for m in first] == ["soccer:t1"]
        with forecaster._lock:   # a save in progress (forecasts written to disk and the database under the lock)
            out = {}
            th = threading.Thread(target=lambda: out.update(v=forecaster.upcoming(), t=time.time()))
            t = time.time()
            th.start()
            th.join(3)
        assert out and out["t"] - t < 1, "upcoming() waited for the lock"
        assert out["v"] == first
    finally:
        forecaster.TRACKED.pop("soccer:t1", None)
        forecaster.FORECASTS.pop("soccer:t1", None)
