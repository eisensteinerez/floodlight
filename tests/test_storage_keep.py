"""storage.keep / storage.kept: a cache that reaches the first visitor after a Render restart (which wipes the disk).
The disk copy is written every time; the database copy at most once every `every` seconds, in the background, and
never one bigger than KEEP_CAP (supervisor review of v1.140: Home took about 6 s after a deploy)."""
import json

import storage


def _db(monkeypatch):
    rows = {}
    monkeypatch.setattr(storage, "URL", "postgres://x")
    monkeypatch.setattr(storage, "SPAWN", lambda fn: fn())
    monkeypatch.setattr(storage, "_kept_at", {})
    def run(sql, **kw):
        if sql.startswith("INSERT"):
            rows[kw["n"]] = kw["d"]
            return []
        return [[rows[kw["n"]]]] if kw["n"] in rows else []
    monkeypatch.setattr(storage, "_run", run)
    return rows


def test_disk_only_without_a_database(monkeypatch, tmp_path):
    monkeypatch.setattr(storage, "URL", "")
    f = tmp_path / "k.json"
    assert storage.keep(f, {"a": 1}) is False
    assert json.loads(f.read_text()) == {"a": 1}
    assert storage.kept(f) == {"a": 1}


def test_database_copy_at_most_every_ten_minutes(monkeypatch, tmp_path):
    rows = _db(monkeypatch)
    f = tmp_path / "k.json"
    assert storage.keep(f, {"v": 1}, every=600, now=1000) is True
    assert storage.keep(f, {"v": 2}, every=600, now=1300) is False
    assert json.loads(f.read_text()) == {"v": 2}, "the disk copy is always the newest"
    assert json.loads(rows["k.json"]) == {"v": 1}
    assert storage.keep(f, {"v": 3}, every=600, now=1700) is True
    assert json.loads(rows["k.json"]) == {"v": 3}


def test_after_a_restart_the_database_copy_is_read(monkeypatch, tmp_path):
    rows = _db(monkeypatch)
    f = tmp_path / "k.json"
    storage.keep(f, {"v": 1}, now=1000)
    f.unlink()   # Render wiped the disk
    assert storage.kept(f) == {"v": 1}
    assert storage.kept(tmp_path / "none.json", "default") == "default"


def test_too_big_stays_on_disk(monkeypatch, tmp_path):
    rows = _db(monkeypatch)
    monkeypatch.setattr(storage, "KEEP_CAP", 50)
    f = tmp_path / "big.json"
    assert storage.keep(f, {"x": "y" * 100}, now=1000) is False
    assert "big.json" not in rows and f.exists()
