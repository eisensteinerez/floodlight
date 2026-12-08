"""Prompt 5 ops hardening: /api/grading/status shows when each grader last ran and when the record was last backed up
(times only, nothing else), and the owner's 3-hour "grading overdue" check fires only when picks are waiting.
Run: python3 -m pytest tests/test_grading_ops.py"""
import os
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import gradebook as GB  # noqa: E402

NOW = 1_795_000_000
H = 3600


def books(*entries):
    rec = types.SimpleNamespace(RECORD={}, counts=lambda: {"pending": 0})
    prop = types.SimpleNamespace(BOOK={str(i): e for i, e in enumerate(entries)}, counts=lambda: {"pending": len(entries)})
    return rec, prop


def reset(**kw):
    GB.STATUS.update({"by": None, "at": 0, "server_at": 0, "github_at": 0, "mirror_at": 0, "errors": []})
    GB.STATUS.update(kw)


def test_status_adds_run_and_backup_times_and_keeps_the_old_shape():
    reset(by="github", at=NOW - H, server_at=NOW - 60, github_at=NOW - H, mirror_at=NOW - 2 * H)
    rec, prop = books()
    s = GB.status(rec, prop, False)
    for k in ("matches", "props", "pending", "lastGraded", "lastRun", "github", "storage", "errors", "now"):
        assert k in s, k   # every field the pages read before is still there
    assert s["runs"] == {"server": NOW - 60, "github": NOW - H}
    assert s["backup"] == {"at": NOW - 2 * H}
    # times only: nothing in the new fields but numbers or None
    assert all(v is None or isinstance(v, int) for v in list(s["runs"].values()) + list(s["backup"].values()))


def test_overdue_only_when_picks_wait_and_no_run_for_three_hours():
    old = {"start": NOW - 5 * H}
    reset(at=NOW - 4 * H)
    assert GB.overdue(*books(old), now=NOW) == (4.0, 1)
    reset(at=NOW - 2 * H)
    assert GB.overdue(*books(old), now=NOW) is None              # graded two hours ago
    reset(at=NOW - 4 * H, github_at=NOW - 30 * 60)
    assert GB.overdue(*books(old), now=NOW) is None              # GitHub ran half an hour ago
    reset(at=NOW - 10 * H)
    assert GB.overdue(*books({"start": NOW - 5 * H, "result": "won"}, {"start": NOW + H}), now=NOW) is None   # nothing due
    assert GB.overdue(*books({"start": NOW - 5 * H, "test": True}), now=NOW) is None                       # test picks don't count


def test_no_run_since_start_waits_three_hours_of_uptime():
    reset()
    boot = GB.BOOT_AT
    try:
        GB.BOOT_AT = NOW - H
        assert GB.overdue(*books({"start": NOW - 5 * H}), now=NOW) is None
        GB.BOOT_AT = NOW - 4 * H
        assert GB.overdue(*books({"start": NOW - 5 * H}), now=NOW) == (None, 1)
    finally:
        GB.BOOT_AT = boot
