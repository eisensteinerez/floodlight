"""The verified market service (markets.py): Erez's acceptance tests before selling (item 1).

  1. A prop disappears when its game starts.
  2. Yesterday's cached prop cannot become today's prop.
  3. A player cannot appear against the wrong opponent.
  4. An unavailable provider cannot appear "verified seconds ago".
  5. A ruled-out player is immediately removed.
  6. Predictions and Prop Explorer show the same active lines (both read lab.board, which is refresh()'s output).
  7. Home's "Hot right now" agrees with Prop Explorer (one rule, decided on the server).
  8. Changing time zones does not move a market onto the wrong day.
Plus the stored fields every market must carry. The browser half is tests/markets_feed.test.js.
Run: python3 -m pytest tests/test_markets.py"""
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import markets as M  # noqa: E402

H = 3600
NOW = 1795453200          # 2026-11-23 17:00 UTC, Monday 12:00 PM in New York


def team(id_, abbr, name, short):
    return {"id": id_, "abbreviation": abbr, "displayName": name, "shortDisplayName": short}


DAL, PHI, NYG, WSH, CLE, PIT = (team("6", "DAL", "Dallas Cowboys", "Cowboys"), team("21", "PHI", "Philadelphia Eagles", "Eagles"),
                                team("19", "NYG", "New York Giants", "Giants"), team("28", "WSH", "Washington Commanders", "Commanders"),
                                team("5", "CLE", "Cleveland Browns", "Browns"), team("23", "PIT", "Pittsburgh Steelers", "Steelers"))


def ev(id_, start, home, away, state="pre", name=""):
    return {"id": id_, "date": M.iso(start), "competitions": [{"status": {"type": {"state": state, "completed": state == "post", "name": name}},
                                                              "competitors": [{"homeAway": "home", "team": home}, {"homeAway": "away", "team": away}]}]}


def sched(*evs):
    return {"ok": True, "at": NOW, "events": M.events_from({"events": list(evs)}, "nfl")}


def row(player="Jalen Hurts", team_="PHI", opp="NYG", start=NOW + 3 * H, books=(("prizepicks", "pp1"), ("sleeper", "sl1")), line=225.5, l10=.8, l5=.8, n=10, **kw):
    offers = []
    for b, mid in books:
        o = {"book": b, "line": line, "kind": "standard", "mid": f"{b}:{mid}", "status": "pre_game" if b == "prizepicks" else "active"}
        if b == "prizepicks":
            o.update(start=M.iso(start) if start else None, opp=opp)
        else:
            o.update(pOver=.52)
        offers.append(o)
    r = {"player": player, "team": team_, "opp": opp if any(b == "prizepicks" for b, _ in books) else "", "k": "py", "label": "Pass yards", "line": line, "side": "over",
         "l5": l5, "l10": l10, "l20": .7, "n": n, "fid": f"nfl:{player.lower().replace(' ', '')}", "offers": offers, "hold": False}
    r.update(kw)
    return r


def fresh(tmp=None):
    M.S.update(markets={}, seen={}, watch={}, providers={}, schedules={}, injuries={}, loaded=True, saved=1e18)   # saved far ahead: no disk writes
    M.D["file"] = os.path.join(tmp or tempfile.mkdtemp(), "markets.json")


TODAY = sched(ev("401", NOW + 3 * H, PHI, NYG), ev("402", NOW + 3 * 24 * H, DAL, WSH))
NOINJ = {"ok": True, "players": {}}


def run(rows, now=NOW, schedule=TODAY, injuries=NOINJ, fetched=None, errors=None):
    return M.refresh("nfl", rows, fetched=fetched if fetched is not None else now - 120, errors=errors, schedule=schedule, injuries=injuries, now=now)


# ---------- every market carries the required fields ----------
def test_an_open_market_carries_every_required_field():
    fresh()
    v = run([row()])
    assert len(v["rows"]) == 1 and not v["removed"]
    r = v["rows"][0]
    assert r["status"] == "open" and r["eventId"] == "401" and r["opp"] == "NYG" and r["oppId"] == "19" and r["teamId"] == "21"
    assert r["start"] == M.iso(NOW + 3 * H) and r["verifiedAt"] == NOW - 120 and r["firstSeen"] == NOW
    m = M.get(r["mid"])
    for k in ("id", "providerMarketId", "eventId", "playerId", "teamId", "oppId", "sport", "league", "stat", "side", "line", "provider", "price", "start", "tz",
              "status", "verifiedAt", "firstSeen", "closingLine", "removalReason", "openLine"):
        assert k in m, k
    assert m["providerMarketId"] == "prizepicks:pp1" and m["provider"] == "prizepicks" and m["eventDay"] == "2026-11-23"
    assert set(M.STATUS) == {"open", "suspended", "closed", "started", "expired", "voided", "postponed", "missing_matchup", "player_out", "provider_unavailable", "awaiting_verification"}


# ---------- 1. a prop disappears when its game starts ----------
def test_a_prop_disappears_when_its_game_starts():
    fresh()
    assert run([row()])["rows"]
    later = run([row()], now=NOW + 3 * H + 60, schedule=sched(ev("401", NOW + 3 * H, PHI, NYG, "in")))
    assert not later["rows"]
    assert later["removed"][0]["status"] == "started"
    # the record keeps the closing line from the last open reading
    m = next(x for x in M.snapshot("nfl") if x["provider"] == "prizepicks")
    assert m["status"] == "started" and m["closingLine"] == 225.5


def test_a_line_the_provider_still_lists_after_the_start_is_not_shown_even_if_the_schedule_is_late():
    fresh()
    v = run([row(start=NOW - 60)], schedule=sched(ev("401", NOW - 60, PHI, NYG, "pre")))
    assert not v["rows"] and v["removed"][0]["status"] == "started"


def test_a_market_missing_from_the_next_read_after_the_start_is_filed_started():
    fresh()
    run([row()])
    run([], now=NOW + 4 * H, schedule=sched(ev("401", NOW + 3 * H, PHI, NYG, "in")))
    assert {m["status"] for m in M.snapshot("nfl")} == {"started"}


# ---------- 2. yesterday's cached prop cannot become today's ----------
def test_a_line_with_no_start_does_not_jump_to_a_game_days_away():
    """The Joe Milton case: a Sleeper line with no start time for a team whose next game is Thursday."""
    fresh()
    v = run([row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm1"),))])
    assert not v["rows"]
    assert v["removed"][0]["status"] == "missing_matchup"


def _weekly(watch_from, next_in=4 * 24 * H):
    fresh()
    sunday = NOW - 30 * H
    M.S["watch"]["nfl"] = {"from": watch_from(sunday), "to": NOW - 600}
    return sched(ev("400", sunday, DAL, WSH, "post"), ev("402", NOW + next_in, DAL, NYG))


def test_a_weekly_line_posted_after_the_last_game_binds_to_the_next_game():
    """Live review Dec 9: on a Wednesday 50 Sleeper NFL lines (no start time) for Sunday's games were dropped as more
    than a day and a half away. Watched since before the team's last game, a line first seen after it can only be for
    the next one."""
    s = _weekly(lambda sunday: sunday - 7 * H)
    r = [row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm2"),))]
    v = run(r, schedule=s)
    assert not v["rows"] and v["removed"][0]["status"] == "missing_matchup"   # the first sight: no history yet
    v = run(r, now=NOW + 600, fetched=NOW + 480, schedule=s)
    assert len(v["rows"]) == 1 and v["rows"][0]["eventId"] == "402" and v["rows"][0]["opp"] == "NYG"


def test_a_weekly_line_stays_off_when_we_were_not_watching_before_the_last_game():
    s = _weekly(lambda sunday: sunday + 6 * H)   # the server started after Sunday's game: the line could be Sunday's
    r = [row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm3"),))]
    run(r, schedule=s)
    v = run(r, now=NOW + 600, fetched=NOW + 480, schedule=s)
    assert not v["rows"] and v["removed"][0]["status"] == "missing_matchup"


def test_a_line_with_no_start_never_binds_more_than_eight_days_ahead():
    s = _weekly(lambda sunday: sunday - 7 * H, next_in=9 * 24 * H)
    r = [row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm4"),))]
    run(r, schedule=s)
    v = run(r, now=NOW + 600, fetched=NOW + 480, schedule=s)
    assert not v["rows"] and v["removed"][0]["status"] == "missing_matchup"


def test_a_read_after_a_long_silence_starts_watching_again():
    fresh()
    M.S["watch"]["nfl"] = {"from": NOW - 5 * 86400, "to": NOW - 3 * H}
    run([row()])
    assert M.S["watch"]["nfl"] == {"from": NOW, "to": NOW}
    run([row()], now=NOW + 600, fetched=NOW + 480)
    assert M.S["watch"]["nfl"] == {"from": NOW, "to": NOW + 600}
    run([row()], now=NOW + 1200, fetched=NOW + 1100, errors={"prizepicks": "429", "sleeper": "429"})
    assert M.S["watch"]["nfl"]["to"] == NOW + 600   # every provider failed: not watching


def _wk(id_, start, home, away, week, year=2026, stype=2, state="pre"):
    e = ev(id_, start, home, away, state)
    e.update(week={"number": week}, season={"year": year, "type": stype})
    return e


def _sl(game, mid="", player="Joe Milton"):
    r = row(player=player, team_="DAL", opp="", books=(("sleeper", mid or "x"),))
    for o in r["offers"]:
        o["game"], o["mid"] = game, mid
    return r


def test_a_sleeper_nfl_line_for_this_weeks_game_binds_by_its_game_id():
    """Live, Dec 9: Sleeper's NFL lines carry no start time and no line id, but their game id names the week
    (202611403: season 2026, regular season, week 14). A line for the week of the team's next game binds to it."""
    fresh()
    s = sched(_wk("400", NOW - 30 * H, DAL, WSH, 13, state="post"), _wk("402", NOW + 4 * 24 * H, DAL, NYG, 14))
    v = run([_sl("202611403")], schedule=s)
    assert len(v["rows"]) == 1 and v["rows"][0]["eventId"] == "402" and v["rows"][0]["opp"] == "NYG"


def test_a_sleeper_line_for_another_week_or_without_a_game_id_stays_off():
    for game in ("202611303", "", "abc", "202511403", "202631403"):
        fresh()
        s = sched(_wk("400", NOW - 30 * H, DAL, WSH, 13, state="post"), _wk("402", NOW + 4 * 24 * H, DAL, NYG, 14))
        v = run([_sl(game)], schedule=s)
        assert not v["rows"] and v["removed"][0]["status"] == "missing_matchup", game


def test_the_week_rule_is_nfl_regular_season_only_and_within_eight_days():
    fresh()
    s = sched(_wk("402", NOW + 4 * 24 * H, DAL, NYG, 14, stype=3))
    assert not run([_sl("202611403")], schedule=s)["rows"]
    fresh()
    s = sched(_wk("402", NOW + 9 * 24 * H, DAL, NYG, 14))
    assert not run([_sl("202611403")], schedule=s)["rows"]


def test_a_provider_line_first_seen_before_the_teams_last_game_belongs_to_that_game():
    fresh()
    sunday = NOW - 24 * H
    # Sunday: the Sleeper line was first seen for Sunday's game
    run([row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm1"),))], now=sunday - 6 * H, fetched=sunday - 6 * H - 60,
        schedule=sched(ev("400", sunday, DAL, WSH)))
    # Monday: Sunday's game is over, the same line is still listed, and a Dallas game is now within a day and a half
    mon = sched(ev("400", sunday, DAL, WSH, "post"), ev("402", NOW + 30 * H, DAL, NYG))
    v = run([row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm1"),))], schedule=mon)
    assert not v["rows"]
    assert v["removed"][0]["status"] == "expired"


def test_a_line_whose_only_game_is_over_is_never_today():
    fresh()
    v = run([row(start=None, books=(("sleeper", "s9"),))], schedule=sched(ev("401", NOW - 20 * H, PHI, NYG, "post")))
    assert not v["rows"] and v["removed"][0]["status"] in ("closed", "expired")


# ---------- 3. never against the wrong opponent ----------
def test_a_player_cannot_appear_against_the_wrong_opponent():
    fresh()
    v = run([row(opp="DAL")])
    assert not v["rows"]
    assert v["removed"][0]["status"] == "missing_matchup" and "opponent" in v["removed"][0]["reason"]


def test_a_player_whose_team_has_no_game_is_missing_a_matchup():
    fresh()
    v = run([row(player="Myles Garrett", team_="CLE", opp="PIT")])
    assert not v["rows"] and v["removed"][0]["status"] == "missing_matchup"


def test_a_player_whose_team_is_being_checked_waits():
    fresh()
    v = run([row(hold=True)])
    assert not v["rows"] and v["removed"][0]["status"] == "awaiting_verification"


# ---------- 4. an unavailable provider is never "verified seconds ago" ----------
def test_verified_time_is_the_providers_read_not_the_request():
    fresh()
    v = run([row()], fetched=NOW - 600)
    assert v["rows"][0]["verifiedAt"] == NOW - 600


def test_an_unavailable_provider_keeps_its_old_time_and_its_lines_leave_the_board():
    fresh()
    run([row()], fetched=NOW - 60)
    # 20 minutes later PrizePicks fails; only Sleeper's line comes back
    later = run([row(books=(("sleeper", "sl1"),), opp="")], now=NOW + 1200, fetched=NOW + 1150, errors={"prizepicks": "HTTPError 403"})
    pp = next(m for m in M.snapshot("nfl") if m["provider"] == "prizepicks")
    assert pp["status"] == "provider_unavailable" and pp["verifiedAt"] == NOW - 60
    assert later["providers"]["prizepicks"]["ok"] is False and later["providers"]["prizepicks"]["at"] == NOW - 60
    assert all(o["book"] == "sleeper" for r in later["rows"] for o in r["offers"])


def test_a_line_not_reverified_for_90_minutes_awaits_verification():
    fresh()
    v = run([row()], fetched=NOW - M.MAX_AGE - 60)
    assert not v["rows"] and v["removed"][0]["status"] == "awaiting_verification"


def test_a_suspended_line_is_not_shown():
    fresh()
    r = row(books=(("prizepicks", "pp1"),))
    r["offers"][0]["status"] = "suspended"
    v = run([r])
    assert not v["rows"] and v["removed"][0]["status"] == "suspended"


# ---------- 5. a ruled-out player is removed at once ----------
def test_a_ruled_out_player_is_removed_immediately():
    fresh()
    assert run([row()])["rows"]
    v = run([row()], injuries={"ok": True, "players": {"jalen hurts": {"status": "Out", "lv": "out"}}})
    assert not v["rows"] and v["removed"][0]["status"] == "player_out"
    assert M.injury_level("Out") == "out" and M.injury_level("Questionable") == "questionable" and M.injury_level("Active") == "active"


def test_a_questionable_player_stays_open():
    fresh()
    assert run([row()], injuries={"ok": True, "players": {"jalen hurts": {"status": "Questionable", "lv": "questionable"}}})["rows"]


# ---------- 6. one feed for every page ----------
def test_predictions_and_prop_explorer_get_the_same_active_lines():
    """Both pages read /api/lab/board (Predictions through edge.js, Prop Explorer in lab.html) and /api/markets returns
    the same rows: the same input gives the same open set, and no page reads the books any other way."""
    fresh()
    rows = [row(), row(player="Saquon Barkley", line=95.5), row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm1"),)), row(player="X", opp="DAL")]
    a = run([dict(r) for r in rows])
    b = run([dict(r) for r in rows])
    assert [r["mid"] for r in a["rows"]] == [r["mid"] for r in b["rows"]] == [r["mid"] for r in a["rows"] if r["status"] == "open"]
    assert {r["player"] for r in a["rows"]} == {"Jalen Hurts", "Saquon Barkley"}
    src = {f: open(os.path.join(os.path.dirname(HERE), f)).read() for f in ("predictions.js", "labpage.js", "parlays.js", "home.js", "search.js", "profile.js", "labtools.js", "alerts.js", "lab.html")}
    for f, text in src.items():   # nobody reads the pick'em apps' raw lines for a board
        assert "/api/dfs/lines" not in text, f


# ---------- 7. hot agrees everywhere ----------
def test_hot_is_decided_once_on_the_server():
    fresh()
    v = run([row(l10=.8, l5=.8, n=10), row(player="Saquon Barkley", l10=.6, l5=.6), row(player="DeVonta Smith", l10=.9, l5=.4)])
    hot = {r["player"] for r in v["rows"] if r["hot"]}
    assert hot == {"Jalen Hurts"}
    assert not M.is_hot({"l10": .9, "l5": .8, "n": 5})   # too few games


# ---------- 8. time zones never move a market onto the wrong day ----------
def test_a_late_game_is_the_same_market_in_every_time_zone():
    fresh()
    late = NOW + 11 * H + 30 * 60    # 11:30 PM in New York = Tuesday 06:30 in Tel Aviv
    v = run([row(start=late)], schedule=sched(ev("401", late, PHI, NYG)))
    r = v["rows"][0]
    assert r["eventDay"] == "2026-11-23" and r["start"] == M.iso(late)
    assert M.day_key(late, "America/New_York") == "2026-11-23" and M.day_key(late, "Asia/Jerusalem") == "2026-11-24"
    # the provider's time written with an offset is the same instant
    o = row(start=late)
    o["offers"][0]["start"] = "2026-11-23T23:30:00-05:00"
    assert run([o], schedule=sched(ev("401", late, PHI, NYG)))["rows"]


def test_a_provider_date_a_day_off_the_schedule_is_not_matched():
    fresh()
    v = run([row(start=NOW + 3 * H + 24 * H)], schedule=sched(ev("401", NOW + 3 * H, PHI, NYG)))
    assert not v["rows"] and v["removed"][0]["status"] == "missing_matchup"


# ---------- soccer: no league schedule, so the provider's start and opponent are both required ----------
def test_soccer_needs_the_providers_start_and_opponent():
    fresh()
    ok = M.refresh("soccer", [row(player="Bukayo Saka", team_="ARS", opp="CHE")], fetched=NOW - 60, schedule=None, injuries=None, now=NOW)
    assert ok["rows"] and ok["rows"][0]["matchup"] == "provider"
    no = M.refresh("soccer", [row(player="Cole Palmer", team_="CHE", opp="", books=(("sleeper", "cp"),))], fetched=NOW - 60, schedule=None, injuries=None, now=NOW)
    assert not no["rows"] and no["removed"][0]["status"] == "missing_matchup"


# ---------- the owner's data monitoring ----------
def test_monitor_counts_problems():
    fresh()
    run([row(), row(player="X", opp="DAL")])
    run([row(books=(("sleeper", "sl1"),), opp="")], now=NOW + 600, errors={"prizepicks": "HTTPError 403"})
    rep = M.monitor(now=NOW + 600)
    by = {c["key"]: c["n"] for c in rep["checks"]}
    assert by["providers"] == 1 and by["no_event"] >= 1


def test_a_provider_id_reposted_with_a_new_number_is_a_new_posting():
    fresh()
    sunday = NOW - 24 * H
    run([row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm1"),))], now=sunday - 6 * H, fetched=sunday - 6 * H - 60, schedule=sched(ev("400", sunday, DAL, WSH)))
    mon = sched(ev("400", sunday, DAL, WSH, "post"), ev("402", NOW + 30 * H, DAL, NYG))
    v = run([row(player="Joe Milton", team_="DAL", opp="", books=(("sleeper", "jm1"),), line=180.5)], schedule=mon)
    assert v["rows"] and v["rows"][0]["eventId"] == "402"


def test_the_public_summary_counts_open_and_removed_markets_and_names_providers():
    fresh()
    run([row(), row(player="Saquon Barkley", start=NOW - H, books=(("prizepicks", "pp9"),))], errors={"sleeper": "timed out"})
    s = M.summary(now=NOW)
    nfl = next(x for x in s["sports"] if x["sport"] == "nfl")
    assert nfl["open"] == 1                          # Hurts on PrizePicks; his Sleeper line waits for Sleeper to answer
    assert nfl["removed"] == {M.LABEL["started"]: 1, M.LABEL["provider_unavailable"]: 1}
    names = {p["name"]: p["ok"] for p in nfl["providers"]}
    assert names["PrizePicks"] is True and names["Sleeper"] is False


# ---------- the rest of Erez's Phase 1 list ----------
def test_an_open_market_carries_the_names_price_availability_and_expiry():
    fresh()
    r = run([row()])["rows"][0]
    m = M.get(r["mid"])
    assert m["teamName"] == "Eagles" and m["oppName"] == "Giants" and m["eventStatus"] == "scheduled"
    assert m["availability"] == "Not on the injury report" and m["startLabel"].endswith("ET")
    # open until the start or until its read is 90 minutes old, whichever is first
    assert m["expiresAt"] == min(NOW + 3 * H, NOW - 120 + M.MAX_AGE)
    # PrizePicks posts no two-sided price, so no implied chance is made up; Sleeper's no-vig over chance is kept
    sl = next(x for x in M.snapshot("nfl") if x["provider"] == "sleeper")
    assert m["impliedProb"] is None and sl["impliedProb"] == .52
    assert r["availability"] and r["expiresAt"] and r["teamName"] == "Eagles"


def test_availability_says_when_the_injury_report_did_not_load():
    fresh()
    r = run([row()], injuries={"ok": False, "players": {}})["rows"][0]
    assert M.get(r["mid"])["availability"] == "Injury report not checked"


def test_a_postponed_game_does_not_stay_active():
    fresh()
    s = sched(ev("401", NOW + 3 * H, PHI, NYG, state="pre", name="STATUS_POSTPONED"))
    v = run([row()], schedule=s)
    assert not v["rows"]
    g = v["removed"][0]
    assert g["status"] == "postponed" and g["statusLabel"] == "Postponed" and g["message"] == "Event postponed"


def test_a_cancelled_game_is_voided():
    fresh()
    s = sched(ev("401", NOW + 3 * H, PHI, NYG, state="pre", name="STATUS_CANCELED"))
    g = run([row()], schedule=s)["removed"][0]
    assert g["status"] == "voided" and g["message"] == "Market closed"


def test_duplicate_provider_markets_are_normalized():
    fresh()
    # the same Sleeper market twice (two spellings of one name), and PrizePicks' line for it under the second spelling
    a = row(books=(("sleeper", "sl1"),), opp="")
    b = row(player="Jalen Hurts Jr.", books=(("sleeper", "sl1"), ("prizepicks", "pp1")))
    v = run([a, b])
    assert len(v["rows"]) == 1
    r = v["rows"][0]
    assert sorted(o["book"] for o in r["offers"]) == ["prizepicks", "sleeper"]
    assert len({m["id"] for m in M.snapshot("nfl")}) == len(M.snapshot("nfl")) == 2
    assert next(c for c in M.monitor(now=NOW)["checks"] if c["key"] == "duplicates")["n"] == 0


def test_a_provider_failure_keeps_its_last_good_line_marked_stale_never_current():
    fresh()
    # PrizePicks answered 40 minutes ago and fails now (Dec 8 decision): the line stays up so the board is never empty,
    # but with that read's time and stale=True, never "verified just now"
    run([row(books=(("prizepicks", "pp1"),))], now=NOW - 40 * 60, fetched=NOW - 40 * 60)
    v = run([row(books=(("prizepicks", "pp1"),))], fetched=NOW, errors={"prizepicks": "timed out"})
    r = v["rows"][0]
    assert r["verifiedAt"] == NOW - 40 * 60 and r["stale"] is True and r["offers"][0]["stale"] is True and v["providers"]["prizepicks"]["ok"] is False
    assert M.get(r["mid"])["expiresAt"] <= NOW + 3 * H   # never past the start
    # the kept line carries its own read time ("at", from dfs.py's last good copy), which wins over the provider record
    fresh()
    v = run([row(books=(("prizepicks", "pp1"),))], fetched=NOW, errors={"prizepicks": "timed out"})
    assert not v["rows"]
    o = row(books=(("prizepicks", "pp1"),))
    o["offers"][0]["at"] = NOW - 2 * H
    r = run([o], fetched=NOW, errors={"prizepicks": "timed out"})["rows"][0]
    assert r["verifiedAt"] == NOW - 2 * H and r["stale"] is True
    # within 30 minutes of its last good read it is not even called stale
    fresh()
    run([row(books=(("prizepicks", "pp1"),))], now=NOW - 600, fetched=NOW - 600)
    v = run([row(books=(("prizepicks", "pp1"),))], fetched=NOW, errors={"prizepicks": "timed out"})
    assert v["rows"][0]["verifiedAt"] == NOW - 600 and v["rows"][0]["stale"] is False
    # older than STALE_KEEP: taken off as unavailable
    fresh()
    o["offers"][0]["at"] = NOW - M.STALE_KEEP - 60
    v = run([o], fetched=NOW, errors={"prizepicks": "timed out"})
    assert not v["rows"] and v["removed"][0]["status"] == "provider_unavailable" and v["removed"][0]["message"] == "Data source temporarily unavailable"
    # a fresh read is never stale
    fresh()
    assert run([row()])["rows"][0]["stale"] is False


def test_a_failed_schedule_uses_its_last_good_copy_after_a_restart_and_drops_it_after_12_hours():
    tmp = tempfile.mkdtemp()
    fresh(tmp)
    calls = {"n": 0}

    def good(sport):
        return TODAY["events"]

    def bad(sport):
        calls["n"] += 1
        raise RuntimeError("HTTPError 400")
    M.D.update(schedule=good, now=lambda: NOW)
    try:
        M._schedule("nfl")
        M.S["saved"] = 0
        M.save(force=True)
        # a restart: memory is gone, the disk copy is read back
        M.S.update(markets={}, seen={}, providers={}, schedules={}, loaded=False)
        M.D["schedule"] = bad
        M._load()
        M.S["schedules"]["nfl"]["at"] -= M.READ_STALE   # older than cached-first serves, so the restart reads it again
        s = M._schedule("nfl")
        assert s["ok"] and len(s["events"]) == 2 and s["error"].startswith("RuntimeError") and calls["n"] == 1
        v = M.refresh("nfl", [row()], fetched=NOW - 60, injuries=NOINJ, now=NOW)
        assert len(v["rows"]) == 1 and v["rows"][0]["eventId"] == "401"
        # 12 hours on, the copy is too old: lines wait for the schedule again
        M.D["now"] = lambda: NOW + M.SCHED_KEEP + 60
        assert not M._schedule("nfl")["ok"]
    finally:
        M.D.update(schedule=None, now=__import__("time").time)


def test_the_schedule_reader_asks_one_day_at_a_time_because_espn_refuses_ranges():
    asked = []
    evs = {"20261123": ev("401", NOW + 3 * H, PHI, NYG), "20261126": ev("402", NOW + 3 * 24 * H, DAL, WSH)}

    def get_json(url, ttl):
        asked.append(url)
        d = url.split("dates=")[1].split("&")[0]
        if "-" in d:
            raise RuntimeError("HTTPError 400")
        if d == "20261124":
            raise RuntimeError("timed out")
        return {"events": [evs[d]] if d in evs else []}
    old = M.D.get("now")
    M.D["now"] = lambda: NOW
    try:
        got = M.espn_schedule(get_json, "E", {"nfl": "football/nfl"})("nfl")
    finally:
        M.D["now"] = old
    assert sorted(e["id"] for e in got) == ["401", "402"] and len(asked) == 12 and not any("-" in u.split("dates=")[1] for u in asked)


def test_a_market_the_provider_drops_says_the_provider_removed_it():
    fresh()
    run([row(books=(("prizepicks", "pp1"),))])
    v = run([], now=NOW + 600, fetched=NOW + 590)
    g = next(x for x in v["removed"] if x["status"] == "closed")
    assert g["message"] == "Provider removed the line"


def test_a_closed_market_stops_being_open_at_once_and_keeps_its_closing_line():
    fresh()
    r = run([row()])["rows"][0]
    v = run([row(start=NOW - 60)], now=NOW + 3 * H + 60, schedule=sched(ev("401", NOW + 3 * H, PHI, NYG, state="in")))
    m = M.get(r["mid"])
    assert m["status"] == "started" and m["closingLine"] == 225.5 and m["expiresAt"] <= NOW + 3 * H + 60 and not v["rows"]


def test_monitor_lists_every_source_with_its_last_good_read_and_the_missing_checks():
    fresh()
    run([row(), row(player="X", opp="DAL")])
    run([row(books=(("sleeper", "sl1"),), opp="")], now=NOW + 600, errors={"prizepicks": "HTTPError 403"})
    M.refresh("soccer", [row(player="Cole Palmer", team_="CHE", opp="", books=(("sleeper", "cp"),))], fetched=NOW + 540, schedule=None, injuries=None, now=NOW + 600)
    M.S["injuries"]["nba"] = {"ok": False, "at": None, "players": {}, "error": "Timeout"}
    rep = M.monitor(now=NOW + 600)
    by = {c["key"]: c for c in rep["checks"]}
    for k in ("providers", "delayed", "schedules", "injuries", "stale", "no_event", "no_opponent", "mismatch", "timezone", "duplicates"):
        assert k in by, k
    assert by["injuries"]["n"] == 1 and by["no_opponent"]["n"] >= 1
    src = {(x["kind"], x["key"]): x for x in rep["sources"]}
    pp = next(x for (kind, key), x in src.items() if kind == "provider" and key.endswith(":prizepicks"))
    sl = next(x for (kind, key), x in src.items() if kind == "provider" and key.endswith(":sleeper"))
    assert pp["state"] == "failed" and pp["name"] == "PrizePicks" and pp["error"] == "HTTPError 403" and pp["lastSuccess"]
    assert sl["state"] == "live" and sl["lastSuccess"]
    assert rep["sources"][0]["state"] == "failed"                                     # problems first


def test_a_source_asked_lately_whose_newest_read_is_old_is_delayed_and_one_nobody_asked_for_is_idle():
    fresh()
    run([row()])
    key = next(k for k in M.S["providers"] if k.endswith(":sleeper"))
    M.S["providers"][key].update(ok=True, at=NOW - 3 * H, checked=NOW - 60)
    assert next(x for x in M.monitor(now=NOW)["sources"] if x["key"] == key)["state"] == "delayed"
    M.S["providers"][key].update(checked=NOW - 3 * H)
    assert next(x for x in M.monitor(now=NOW)["sources"] if x["key"] == key)["state"] == "idle"


def test_a_failed_schedule_read_is_not_retried_on_every_board_request_for_a_minute():
    fresh()
    calls = {"n": 0}

    def bad(sport):
        calls["n"] += 1
        raise RuntimeError("timed out")
    clock = {"t": NOW}
    M.D.update(schedule=bad, now=lambda: clock["t"])
    try:
        for _ in range(5):
            assert not M._schedule("nfl")["ok"]
        assert calls["n"] == 1
        clock["t"] = NOW + M.SCHED_RETRY + 1
        M._schedule("nfl")
        assert calls["n"] == 2
    finally:
        M.D.update(schedule=None, now=__import__("time").time)


def test_the_schedule_reader_asks_the_days_at_once():
    import time as _t

    def get_json(url, ttl):
        _t.sleep(.3)
        return {"events": []}
    old = M.D.get("now")
    M.D["now"] = lambda: NOW
    try:
        t0 = _t.time()
        M.espn_schedule(get_json, "E", {"nfl": "football/nfl"})("nfl")
        took = _t.time() - t0
    finally:
        M.D["now"] = old
    assert took < 1.2, f"twelve 0.3 s reads took {took:.1f} s"


def test_cached_first_schedule_and_injuries():
    """Live review of v1.110: a board waited up to 8 s on twelve ESPN day reads every fifth minute. A recent read is used
    as it is; a stale one comes back at once while one fresh read runs behind it; a very old one is read now."""
    tmp = tempfile.mkdtemp()
    fresh(tmp)
    t = {"now": NOW}
    reads, spawned = [], []

    def good(sport):
        reads.append(sport)
        return TODAY["events"]
    M.D.update(schedule=good, injuries=lambda sport: reads.append("inj") or {}, now=lambda: t["now"], spawn=spawned.append)
    try:
        M._schedule("nfl")
        M._injuries("nfl")
        assert reads == ["nfl", "inj"]
        t["now"] = NOW + M.READ_FRESH - 1
        M._schedule("nfl")
        M._injuries("nfl")
        assert reads == ["nfl", "inj"] and not spawned, "fresh: used as it is"
        t["now"] = NOW + M.READ_FRESH + 1
        s = M._schedule("nfl")
        assert s["at"] == NOW and reads == ["nfl", "inj"] and len(spawned) == 1, "stale: the old copy at once, one read behind it"
        M._schedule("nfl")
        assert len(spawned) == 1, "one background read at a time"
        spawned.pop()()
        assert reads == ["nfl", "inj", "nfl"] and M.S["schedules"]["nfl"]["at"] == t["now"]
        assert not M._busy - {"injuries:nfl"}
        t["now"] = NOW + M.READ_STALE + 10
        M.S["injuries"]["nfl"]["at"] = NOW
        M._injuries("nfl")
        assert reads[-1] == "inj" and M.S["injuries"]["nfl"]["at"] == t["now"], "too old: read now"
    finally:
        M._busy.clear()
        M.D.update(schedule=None, injuries=None, spawn=None, now=__import__("time").time)
