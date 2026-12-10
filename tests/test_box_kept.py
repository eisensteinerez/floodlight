"""Fight nights kept across a restart (boxing.save_days / load_days / warm). Render wipes the disk on a restart, and the
first /api/box/cards after the v1.141 deploy took 9 s (supervisor review of v1.140)."""
import datetime
import threading
import time

import boxing
import storage


def _fresh(monkeypatch, tmp_path, calls):
    monkeypatch.setattr(boxing, "_days", {})
    monkeypatch.setattr(boxing, "_busy", threading.Lock())
    monkeypatch.setattr(boxing, "DAYS_FILE", tmp_path / "box-days.json")
    monkeypatch.setattr(storage, "URL", "")
    monkeypatch.setattr(boxing, "SPAWN", lambda fn: None)
    def get(url, ttl, headers, as_json=True):
        calls.append(url)
        d = url.split("d=")[1].split("&")[0]
        return {"events": [{"idEvent": "e" + d, "strEvent": "A vs B", "dateEvent": d, "idLeague": str(boxing.LEAGUE)}]} if d.endswith("5") else {"events": []}
    monkeypatch.setattr(boxing.fs, "_get", get)


def test_a_restart_answers_from_the_kept_nights_without_waiting(monkeypatch, tmp_path):
    calls = []
    _fresh(monkeypatch, tmp_path, calls)
    for _ in range(4):
        boxing._refresh()
    first = boxing.cards()
    assert first["events"] and not first["partial"]
    # the restart: memory is empty, the disk copy (or the database copy) is what is left
    monkeypatch.setattr(boxing, "_days", {})
    calls.clear()
    assert boxing.load_days() == boxing.BACK + boxing.AHEAD + 1
    again = boxing.cards()
    assert calls == [], "the first visitor after a restart waited for TheSportsDB"
    assert [e["id"] for e in again["events"]] == [e["id"] for e in first["events"]]


def test_kept_nights_keep_their_own_read_time(monkeypatch, tmp_path):
    calls = []
    _fresh(monkeypatch, tmp_path, calls)
    today = datetime.datetime.utcnow().date().isoformat()
    storage.keep(boxing.DAYS_FILE, {today: [time.time() - 3600, []], "1999-01-01": [time.time(), []]})
    boxing.load_days()
    assert boxing._days[today][0] < time.time() - 3500, "an old day must stay old, so it is read again behind the answer"
    missing, old = boxing._stale()
    assert old


def test_warm_reads_every_day_in_rounds(monkeypatch, tmp_path):
    calls = []
    _fresh(monkeypatch, tmp_path, calls)
    slept = []
    boxing.warm(rounds=5, gap=30, sleep=slept.append)
    assert boxing._stale() == (0, False)
    assert len(calls) == boxing.BACK + boxing.AHEAD + 1
    assert len(slept) == 3, slept   # 46 days at 14 a round: four rounds, a pause between them
