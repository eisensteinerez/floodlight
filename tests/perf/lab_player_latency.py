"""The Lab's player lookup against a fake upstream with the latencies seen on the live site (Dec 12 2026, Desmond Bane,
GET /api/lab/player?sport=nba&name=Desmond%20Bane&stat=reb: 10.8 s cold, 0.6 s warm).

This sandbox can't reach ESPN, PrizePicks or Sleeper, so every outside read is answered here after a fixed wait:

  ESPN player search        0.6 s   (only when the roster record hasn't loaded)
  ESPN game log, a season   1.5 s   (four seasons: this one and last for the page, two older for the deep history)
  ESPN athlete page         0.8 s   (team, position, jersey)
  PrizePicks + Sleeper      2.0 s   (dfs.lines, every posted line for the sport)
  market checks             1.0 s   (markets.check_lines: schedule and injury reads behind the verified lines)

Serial, those add up to 0.6 + 4 x 1.5 + 0.8 + 2.0 + 1.0 = 10.4 s, which is the cold time seen live.

Run:  python3 tests/perf/lab_player_latency.py            (full latencies, about a minute)
      python3 tests/perf/lab_player_latency.py 0.2        (every wait x 0.2)
Prints one line per scenario: wall time, upstream reads, and what the answer said (games, lines, partial)."""
import json
import os
import sys
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "tests"))
import discord_bot as bot  # noqa: E402
import lab  # noqa: E402
import markets  # noqa: E402
import espn_fake  # noqa: E402

LAT = {"search": 0.6, "gamelog": 1.5, "athlete": 0.8, "dfs": 2.0, "check": 1.0}
PID = "3915195"


def season(y, n=40):
    rows = []
    for i in range(n):
        d = f"{y - 1 if i < 20 else y}-{11 if i < 20 else 2:02d}-{(i % 20) + 1:02d}T00:30Z"
        rows.append((f"{y}{i:03d}", d, "19", "20", "Philadelphia 76ers", espn_fake.nba_row(34, 18 + i % 7, 3 + i % 4, 3), "W"))
    return espn_fake.gamelog(rows)


class Fake:
    def __init__(self, scale=1.0):
        self.scale, self.calls, self.lock, self.kept = scale, [], threading.Lock(), {}

    def wait(self, k):
        time.sleep(LAT[k] * self.scale)

    def get_json(self, url, ttl):
        """Kept by address for ttl seconds, like server.fetch (no sharing of a read in flight, like server.fetch)."""
        with self.lock:
            hit = self.kept.get(url)
            if hit and time.time() - hit[0] < ttl:
                return hit[1]
        v = self._read(url)
        with self.lock:
            self.kept[url] = (time.time(), v)
        return v

    def _read(self, url):
        with self.lock:
            self.calls.append(url)
        if "/search?" in url:
            self.wait("search")
            return {"items": [{"id": PID, "league": "nba", "displayName": "Desmond Bane"}]}
        if "/gamelog" in url:
            self.wait("gamelog")
            return season(int(url.rsplit("season=", 1)[1]))
        if f"/athletes/{PID}" in url:
            self.wait("athlete")
            return {"athlete": {"team": {"displayName": "Orlando Magic", "abbreviation": "ORL", "logos": [{"href": "https://a.espncdn.com/i/teamlogos/nba/500/orl.png"}]},
                                "position": {"abbreviation": "G"}, "displayJersey": "#3"}}
        raise RuntimeError("unexpected read " + url)

    def lines(self, sport):
        with self.lock:
            self.calls.append("dfs:" + sport)
        self.wait("dfs")
        return {"lines": [{"player": "Desmond Bane", "stat": "Rebounds", "line": 3.5, "book": "sleeper", "team": "ORL", "opp": "PHI", "start": "2026-12-13T00:30:00Z"}],
                "errors": {}, "fetched": time.time()}

    def check_lines(self, sport, player, team, fid, lines, fetched=None, errors=None):
        with self.lock:
            self.calls.append("check:" + player)
        self.wait("check")
        return [dict(x, status="open", marketId="m1", verifiedAt=time.time()) for x in lines], []


def install(scale=1.0):
    f = Fake(scale)
    keep = {"get_json": bot.get_json, "dfs": bot.D.get("dfs"), "check": markets.check_lines}
    bot.get_json = f.get_json
    bot.D["dfs"] = f
    markets.check_lines = f.check_lines
    return f, keep


def uninstall(keep):
    bot.get_json = keep["get_json"]
    if keep["dfs"] is None:
        bot.D.pop("dfs", None)
    else:
        bot.D["dfs"] = keep["dfs"]
    markets.check_lines = keep["check"]


def cold():
    """Forget everything the server keeps, as after a deploy."""
    with bot._lock:
        bot._cache.clear()
    if isinstance(bot.get_json, type(Fake().get_json)) and hasattr(bot.get_json, "__self__"):
        bot.get_json.__self__.kept.clear()
    if hasattr(lab, "reset"):
        lab.reset()


def ask(extra=None):
    q = {"sport": "nba", "name": "Desmond Bane", "stat": "reb", **(extra or {})}
    t0 = time.time()
    st, d = lab.handle("player", q, signed_in=True)
    return time.time() - t0, st, d


def show(label, took, st, d, f):
    games = len(d.get("games") or []) if isinstance(d, dict) else 0
    print(json.dumps({"case": label, "s": round(took, 2), "status": st, "games": games, "lines": len(d.get("lines") or []),
                      "pos": d.get("pos"), "partial": d.get("partial") or [], "reads": len(f.calls)}))


def main(scale=1.0):
    f, keep = install(scale)
    try:
        cold()
        took, st, d = ask()
        show("cold, default", took, st, d, f)
        f.calls.clear()
        took, st, d = ask()
        show("warm, default", took, st, d, f)

        cold()
        f.calls.clear()
        out = []
        ts = [threading.Thread(target=lambda: out.append(ask())) for _ in range(2)]
        t0 = time.time()
        [t.start() for t in ts]
        [t.join() for t in ts]
        show("cold, two at once", time.time() - t0, out[0][1], out[0][2], f)

        cold()
        f.calls.clear()
        took, st, d = ask({"fast": "1"})
        show("cold, fast=1", took, st, d, f)
        took, st, d = ask({"deep": "1"})
        show("then deep=1", took, st, d, f)
    finally:
        uninstall(keep)
        time.sleep(0.1)


if __name__ == "__main__":
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 1.0)
