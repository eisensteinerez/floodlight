"""dfs.lines keeps each source's last good read (live review, Dec 8: Prop Explorer showed 0 open lines while PrizePicks
didn't answer). A failed source gives back its last good lines for games still to start, each with the time it was read,
and still reports the error, so markets.py shows them as stale and never as current. Run: python3 -m pytest tests/test_dfs_last_good.py"""
import os
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import dfs  # noqa: E402
import storage  # noqa: E402

LATER = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 3 * 3600))
EARLIER = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - 600))


def setup(tmp, pp, sl):
    dfs.LAST.update(file=Path(tmp) / "dfs-last.json", data=None, saved=0)
    dfs.prizepicks, dfs.sleeper = pp, sl


def fail(sport):
    raise RuntimeError("HTTPError 403")


def test_a_failed_source_returns_its_last_good_lines_with_their_read_time():
    keep = dfs.prizepicks, dfs.sleeper
    tmp = tempfile.mkdtemp()
    try:
        setup(tmp, lambda s: [{"book": "prizepicks", "player": "A", "line": 20.5, "start": LATER}, {"book": "prizepicks", "player": "B", "line": 5.5, "start": EARLIER}],
              lambda s: [{"book": "sleeper", "player": "C", "line": 10.5}])
        first = dfs.lines("nba")
        assert not first["errors"] and not first["stale"] and len(first["lines"]) == 3 and all(x["at"] == first["fetched"] for x in first["lines"])
        # a restart (memory gone) and PrizePicks fails: its kept line for the game still to come is back, with its time
        setup(tmp, fail, lambda s: [{"book": "sleeper", "player": "C", "line": 11.5}])
        v = dfs.lines("nba")
        assert v["errors"]["prizepicks"].startswith("RuntimeError") and v["stale"]["prizepicks"] == first["fetched"]
        pp = [x for x in v["lines"] if x["book"] == "prizepicks"]
        assert [x["player"] for x in pp] == ["A"] and pp[0]["at"] == first["fetched"]   # B's game has started: not kept
        assert [x["line"] for x in v["lines"] if x["book"] == "sleeper"] == [11.5]
        # older than 12 hours: nothing is kept, the source is just down
        d = storage.load(Path(tmp) / "dfs-last.json", {})
        d["prizepicks:nba"]["at"] -= dfs.KEEP + 60
        dfs.LAST.update(data=d)
        v = dfs.lines("nba")
        assert "prizepicks" in v["errors"] and "prizepicks" not in v["stale"] and not [x for x in v["lines"] if x["book"] == "prizepicks"]
        # nothing ever read: an error and no lines
        setup(tempfile.mkdtemp(), fail, fail)
        v = dfs.lines("nba")
        assert not v["lines"] and set(v["errors"]) == {"prizepicks", "sleeper"} and not v["stale"]
    finally:
        dfs.prizepicks, dfs.sleeper = keep
