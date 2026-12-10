"""Props logging stopped from Nov 24 to Dec 8 and nothing said so (the site grader's daily counts stayed at the same 76
props for two weeks). The owner checks (health.watch) now raise "logging:props" when the props record, which was
logging in the last two weeks, has taken in nothing new for 30 hours. Run: python3 -m pytest tests/test_props_logging_alert.py"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import health  # noqa: E402

T0 = 1795453200
H = 3600


def setup(monkeypatch, entries):
    sent = []
    monkeypatch.setitem(health.D, "now", lambda: T0)
    monkeypatch.setitem(health.D, "fetch", None)
    monkeypatch.setitem(health.D, "players", None)
    monkeypatch.setitem(health.D, "propbook", lambda: entries)
    monkeypatch.setitem(health.D, "send", sent.append)
    monkeypatch.setitem(health.S, "feeds", {})
    monkeypatch.setitem(health.S, "alerts", [])
    monkeypatch.setitem(health.S, "sent", {})
    return sent


def entry(at, result="won"):
    return {"key": f"nba|p|pts|{at}", "sport": "nba", "start": at + 3 * H, "result": result, "first": {"at": at}}


def test_no_new_prop_for_30_hours_after_two_weeks_of_logging_raises_an_alert(monkeypatch):
    setup(monkeypatch, [entry(T0 - 40 * H), entry(T0 - 5 * 24 * H)])
    assert "logging:props" in health.watch()


def test_a_prop_logged_today_raises_nothing(monkeypatch):
    setup(monkeypatch, [entry(T0 - 2 * H, None), entry(T0 - 40 * H)])
    assert "logging:props" not in health.watch()


def test_a_record_that_has_not_logged_for_two_weeks_is_not_alerted_every_day(monkeypatch):
    setup(monkeypatch, [entry(T0 - 20 * 24 * H)])
    assert "logging:props" not in health.watch()


def test_an_empty_record_raises_nothing(monkeypatch):
    setup(monkeypatch, [])
    assert "logging:props" not in health.watch()
