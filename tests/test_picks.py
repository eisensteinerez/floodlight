"""Pick grading tests on real posts. Run: python3 tests/test_picks.py  (or pytest)."""
import datetime as dt
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import discord_bot as B      # noqa: E402
import pick_grade as G       # noqa: E402
import pick_parse as P       # noqa: E402
import pick_tracker as T     # noqa: E402
import posts                 # noqa: E402

MON, TUE = dt.date(2026, 11, 16), dt.date(2026, 11, 17)


def cards(name, kind=None, day=TUE):
    kind = kind or ("soccer" if "SOCCER" in name else "props")
    return P.cards_in({"text": getattr(posts, name)}, kind, day)


def labels(c):
    return [g["label"] for g in c["legs"]]


# ---------- reading posts ----------
def test_practice_posts_ignored():
    for n in ("INSTINCT_PROPS_MON_PREVIEW", "CLAUDE_PROPS_MON_PRACTICE", "CLAUDE_SOCCER_PRACTICE_FINAL"):
        assert cards(n, day=MON) == [], n


def test_pass_card_has_no_picks():
    assert cards("INSTINCT_SOCCER_MON_PASS", day=MON) == []


def test_instinct_soccer_final_card_only():
    cs = cards("INSTINCT_SOCCER_TUE")
    assert len(cs) == 1 and cs[0]["slate"] == TUE
    assert labels(cs[0]) == ["Hungary v NIR under 2.5", "Ukraine v Georgia under 2.5", "Denmark v Norway over 3.5", "Ireland ML"]
    assert cs[0]["legs"][3]["teams"] == ("Ireland", "Kosovo")      # the opponent comes from "Ireland ML vs Kosovo"


def test_instinct_props_final_card():
    cs = cards("INSTINCT_PROPS_TUE_1030")
    assert len(cs) == 1 and cs[0]["sport"] == "nba"
    assert labels(cs[0]) == ["Luka Doncic O27.5 Points", "Jalen Brunson O24.5 Pts + Ast", "Josh Hart O1.5 Assists",
                             "Terrence Shannon Jr. O4.5 Reb + Ast", "Ja'Kobe Walter O5.5 Points"]


def test_parlay_math_cuts_insurance_legs():
    nfl, nba = cards("INSTINCT_PROPS_MON_1130", day=MON)
    assert (nfl["sport"], len(nfl["legs"])) == ("nfl", 2)
    assert (nba["sport"], len(nba["legs"])) == ("nba", 3)
    assert labels(nba)[:2] == ["Boston Celtics ML", "Golden State Warriors ML"]


def test_headline_card_without_final():
    cs = cards("INSTINCT_PROPS_TUE_445")
    assert labels(cs[0]) == ["Jalen Brunson O17.5 Points", "Immanuel Quickley O8.5 Points", "Karl-Anthony Towns O8.5 Rebounds",
                             "Rudy Gobert O7.5 Rebounds", "Jaden McDaniels O3.5 Rebounds"]


def test_claude_props():
    assert len(cards("CLAUDE_PROPS_TUE_137")[0]["legs"]) == 4
    assert len(cards("CLAUDE_PROPS_TUE_442")[0]["legs"]) == 5
    assert len(cards("CLAUDE_PROPS_MON_1152", day=MON)[0]["legs"]) == 5


def test_soccer_quick_card_not_cut_by_value_parlay():
    cs = cards("CLAUDE_SOCCER_MON_143", day=MON)
    assert len(cs[0]["legs"]) == 6
    assert cs[0]["legs"][2]["teams"] == ("Germany", "Netherlands")


def test_soccer_final_skips_lock_and_longshot():
    cs = cards("CLAUDE_SOCCER_FINAL", day=MON)
    assert len(cs[0]["legs"]) == 6


def test_track_lines():
    cs = cards("CODEX_TUE")
    assert len(cs) == 1 and len(cs[0]["legs"]) == 5 and cs[0]["legs"][0]["event"] == "401910002"
    assert cs[0]["legs"][1]["label"] == "Cade Cunningham O5.5 Assists"


def test_plays_are_separate():
    assert cards("CAFE_TUE_1")[0]["play"] == "play1"
    assert cards("CAFE_TUE_2")[0]["play"] == "play2"
    assert len(cards("CAFE_TUE_1")[0]["legs"]) == 6
    assert cards("PP_TUE_BEST")[0]["play"] == "best"
    lad = cards("PP_TUE_LADDER")[0]
    assert lad["play"] == "ladder" and len(lad["legs"]) == 6
    assert lad["legs"][5]["teams"] == ("Knicks", "Raptors")


def test_longshot_relay():
    c = cards("PP_MON", day=MON)[0]
    assert c["sport"] == "nfl" and labels(c) == ["Derrick Henry anytime TD", "Justin Herbert O174.5 Pass + rush yards",
                                                 "Zay Flowers O59.5 Receiving yards"]


def test_slate_date():
    assert P.slate_date("NATIONS LEAGUE VALUE CARD – Mon Nov 16, 2026 | 2:00 PM ET", TUE) == MON
    assert P.slate_date("@everyone DAILY LOCKS — Tue, Nov 17", TUE) == TUE
    assert P.slate_date("no date here", TUE) == TUE
    assert P.slate_date("Saturday, January 2", dt.date(2026, 12, 31)) == dt.date(2027, 1, 2)


def test_discord_markdown():
    m = {"content": "## 🏁 UPDATED FINAL CARD\n### **NBA — -115** • 1u\n1. **Luka Doncic OVER 27.5 pts** — -750\n"
                    "2. **Josh Hart** OVER 1.5 ast — -875\n-# Bet responsibly <:fire:1234>"}
    cs = P.cards_in({"text": P.text_of(m)}, "props", TUE)
    assert [g["label"] for g in cs[0]["legs"]] == ["Luka Doncic O27.5 Points", "Josh Hart O1.5 Assists"]


def test_emoji_numbers_and_medals():
    t = "NBA PARLAY\n🥇 RUDY GOBERT OVER 5.5 REBOUNDS (-1150 Kalshi)\n🥈 NIKOLA JOKIĆ OVER 5.5 ASSISTS\n🥉 GIANNIS ANTETOKOUNMPO OVER 19.5 PTS\n" \
        "4️⃣ DENI AVDIJA OVER 14.5 PTS (-733 Kalshi)\n5\u20e3 ZION WILLIAMSON OVER 14.5 PTS\n🔟 Josh Hart 5+ Reb+Ast\nNBA ADD-ONS"
    assert len(P.cards_in({"text": t}, "props", TUE)[0]["legs"]) == 6
    assert P.parse_leg("Justin Herbert (LAC) 175+ passing+rushing yards", "props")["stat"] == "pryd"


# ---------- team names ----------
def test_names():
    assert G.name_score("Ireland", "Northern Ireland") == 0
    assert G.name_score("Ireland", "Ireland U21") == 0
    assert G.name_score("NIR", "Northern Ireland") == 1
    assert G.name_score("N. Ireland", "Northern Ireland") == 1
    assert G.name_score("Bosnia", "Bosnia and Herzegovina") == 1
    assert G.name_score("Austria", "Australia") == 0
    assert G.name_score("Iceland", "Ireland") == 0
    assert G.name_score("Knicks", "New York Knicks") == 0      # (NBA uses the exact short name instead)
    assert G.name_score("Guinea", "Guinea-Bissau") == 0


# ---------- grading against fake feeds ----------
def fm_match(mid, h, a, hs, as_, utc, short="FT", finished=True):
    return {"id": mid, "home": {"name": h, "score": hs}, "away": {"name": a, "score": as_},
            "status": {"utcTime": utc, "finished": finished, "started": True, "cancelled": False, "reason": {"short": short}}}


FM_DAY = {"leagues": [{"matches": [
    fm_match(1, "Denmark", "Norway", 2, 3, "2026-11-17T19:45:00Z"),
    fm_match(2, "Hungary", "Northern Ireland", 1, 1, "2026-11-17T19:45:00Z"),
    fm_match(3, "Ireland", "Kosovo", 3, 0, "2026-11-17T19:45:00Z"),
    fm_match(4, "Ireland U21", "Finland U21", 2, 2, "2026-11-17T17:45:00Z", short="AET"),
    fm_match(5, "Ukraine", "Georgia", 1, 0, "2026-11-17T19:45:00Z"),
    fm_match(6, "Japan", "Paraguay", 1, 2, "2026-11-17T10:00:00Z"),
]}]}


def fake_fetch(url, ttl, as_json=True):
    if "fotmob.com/api/data/matches" in url:
        return FM_DAY if "date=20261117" in url else {"leagues": []}
    if "matchDetails" in url:
        return {"content": {"matchFacts": {"events": {"events": [
            {"type": "Goal", "time": 30, "isHome": True}, {"type": "Goal", "time": 95, "isHome": False}]}}}}
    return {}


def with_feeds(f):
    def go():
        G.D.update(fetch=fake_fetch, now=lambda: dt.datetime(2026, 11, 18, 13, 0, tzinfo=dt.timezone.utc))
        try:
            f()
        finally:
            G.D.pop("fetch", None)
            G.D.pop("now", None)
    go.__name__ = f.__name__
    return go


@with_feeds
def test_instinct_soccer_goes_4_0():
    c = cards("INSTINCT_SOCCER_TUE")[0]
    for g in c["legs"]:
        G.grade_leg(g, TUE)
    assert [g["result"] for g in c["legs"]] == ["won", "won", "won", "won"], [(g["label"], g["result"], g["actual"]) for g in c["legs"]]
    assert c["legs"][3]["actual"] == "Ireland 3-0 Kosovo"


@with_feeds
def test_single_team_never_matches_a_lookalike():
    g = P.parse_leg("Ireland ML | +100 DK", "soccer")
    G.grade_leg(g, TUE)
    assert g["result"] == "won" and "Kosovo" in g["actual"]


@with_feeds
def test_missing_match_is_unknown_not_lost():
    g = P.parse_leg("Brazil ML -300", "soccer")
    G.grade_leg(g, TUE)
    assert g["result"] == "unknown"


@with_feeds
def test_extra_time_uses_90_minutes():
    g = P.parse_leg("Ireland U21 vs Finland U21 – Draw +200", "soccer")
    G.grade_leg(g, TUE)
    assert g["result"] == "lost" and g["actual"].startswith("Ireland U21 1-0")


def test_card_result():
    leg = lambda r: {"result": r}
    assert G.card_result([leg("won"), leg("lost"), leg(None)]) == "lost"
    assert G.card_result([leg("won"), leg(None)]) is None
    assert G.card_result([leg("won"), leg("void"), leg("push")]) == "won"
    assert G.card_result([leg("won"), leg("unknown")]) == "unknown"


def test_update_replaces_earlier_card_but_plays_stay_separate():
    T.STATE.update(cards={}, channels={"c": "instinct-props", "k": "cafe-picks"})
    at = lambda h: dt.datetime(2026, 11, 17, h, 0, tzinfo=dt.timezone.utc)
    T.add_posts("c", [{"id": "1", "bot": True, "at": at(15), "text": posts.INSTINCT_PROPS_TUE_1030},
                      {"id": "2", "bot": True, "at": at(21), "text": posts.INSTINCT_PROPS_TUE_445}])
    T.add_posts("k", [{"id": "3", "bot": True, "at": at(19), "text": posts.CAFE_TUE_1},
                      {"id": "4", "bot": True, "at": at(21), "text": posts.CAFE_TUE_2}])
    T.supersede()
    live = sorted(c["id"] for c in T.live_cards())
    assert live == ["2:0", "3:0", "4:0"], live


def test_soccer_counts_each_pick():
    T.STATE.update(cards={}, channels={"s": "instinct-soccer"})
    T.add_posts("s", [{"id": "9", "bot": True, "at": dt.datetime(2026, 11, 17, 19, tzinfo=dt.timezone.utc), "text": posts.INSTINCT_SOCCER_TUE}])
    c = T.live_cards()[0]
    for g, r in zip(c["legs"], ["won", "won", "won", "lost"]):
        g["result"] = r
    s = T.stats([c])
    assert (s["won"], s["lost"]) == (3, 1)


# ---------- Nov 20-22: the posts the old reader got wrong ----------
FRI, SAT, SUN = dt.date(2026, 11, 20), dt.date(2026, 11, 21), dt.date(2026, 11, 22)


def read(name, day):
    singles = name.startswith(("PP_", "CAFE_"))      # cafe-picks and parlay-predictor post singles of their own
    return P.cards_in({"text": P.text_of({"content": getattr(posts, name)})}, "props", day, singles)


CODEX_SUN_SINGLES = """@everyone
DAILY LOCKS — Sunday, November 22
NFL
Parlay: No verified executable parlay quote
11 games, all unstarted at 11:43 AM ET. Singles only; prices before fees. Paper units, no wagers.

Trevor Lawrence 150+ passing yards YES — 90¢ (≈-900) • Kalshi • 8/10 • 0.5u
JAX @ NYG • 4:25 PM ET
• 150+ in 5/5 recent and 9/9 available L10 games; prior 17/17.

George Pickens 30+ receiving yards YES — 87¢ (≈-669) • Kalshi • 8/10 • 0.5u
TEN @ DAL • 1:00 PM ET

Amon-Ra St. Brown 40+ receiving yards YES — 85¢ • Kalshi • 8/10 • 0.5u
DET @ TB • 1:00 PM ET
"""


def test_props_post_of_singles_is_one_card():
    cs = P.cards_in({"text": CODEX_SUN_SINGLES}, "props", SUN)
    assert len(cs) == 1 and len(cs[0]["legs"]) == 3, [(c["play"], len(c["legs"])) for c in cs]
    T.STATE.update(cards={}, channels={"c": "codex-props"})
    T.add_posts("c", [{"id": "1", "bot": True, "at": dt.datetime(2026, 11, 22, 16, 44, tzinfo=dt.timezone.utc), "text": CODEX_SUN_SINGLES}])
    c = T.live_cards()[0]
    for g, r in zip(c["legs"], ["won", "won", "lost"]):
        g["result"] = r
    c["result"] = G.card_result(c["legs"])
    s = T.stats([c])
    assert (s["won"], s["lost"]) == (0, 1)        # one card, one miss: 0-1, not 2-1


def test_parlay_predictor_singles_stay_singles():
    T.STATE.update(cards={}, channels={"p": "parlay-predictor", "k": "cafe-picks", "c": "codex-props"})
    assert T.own_singles("p") and T.own_singles("k") and not T.own_singles("c")


def test_extra_legs_are_not_part_of_the_card():
    c, = read("CAFE_FRI", FRI)
    assert labels(c) == ["Anthony Davis O15.5 Points", "Kyshawn George O9.5 Points", "Norman Powell O15.5 Points",
                         "Pascal Siakam O14.5 Points", "Jarrett Allen O5.5 Rebounds"]
    assert [g["label"] for g in c["extras"]] == ["Jamal Murray O14.5 Points", "Alperen Sengun O5.5 Rebounds",
                                                 "Jalen Johnson O5.5 Rebounds", "Kevin Huerter O7.5 Points"]


def test_sunday_menu_posted_saturday_is_for_sunday():
    cs = read("CAFE_SAT_NFL", SAT)
    assert [(c["play"], c["sport"], c["slate"], len(c["legs"])) for c in cs] == [
        ("play1", "nfl", SUN, 6), ("play2", "nfl", SUN, 5), ("play3", "nfl", SUN, 3)]
    assert [g["label"] for g in cs[0]["extras"]] == ["Amon-Ra St. Brown O39.5 Receiving yards", "Tetairoa McMillan O24.5 Receiving yards"]


def test_n_leg_parlay_heading_is_a_card():
    c, = read("CAFE_SAT_NBA", SAT)
    assert len(c["legs"]) == 6 and c["legs"][5]["label"] == "Karl-Anthony Towns O7.5 Rebounds"


def test_add_ons_are_kept_as_extras():
    c, = read("LOCKS_SAT", SAT)
    assert c["slate"] == SAT and len(c["legs"]) == 5
    assert [g["label"] for g in c["extras"]] == ["LaMelo Ball O11.5 Points", "Jaden McDaniels O9.5 Points"]


def test_each_leg_keeps_its_own_day():
    c, = read("PP_SAT_TD", SAT)
    assert [g.get("slate") for g in c["legs"]] == ["2026-11-22", "2026-11-22", "2026-11-23"]
    assert c["extras"] == []


def test_every_play_in_a_post_is_read():
    cs = read("PP_SUN_WEEK11", SUN)
    got = [(c["play"].split("|")[0], len(c["legs"])) for c in cs]
    assert got == [("single:prop", 1), ("single:prop", 1), ("leg:2-leg", 2), ("single:prop", 1), ("leg:4-leg bears/saints parlay", 4),
                   ("leg:5-leg steelers/eagles parlay", 5), ("single:spread", 1), ("single:spread", 1), ("leg:4-leg ml parlay", 4)], got
    assert all(c["sport"] == "nfl" for c in cs)
    assert [g["label"] for g in cs[5]["legs"]][:2] == ["Freiermuth O4.5 Receptions", "Metcalf O14.5 Receiving yards"]
    assert cs[5]["legs"][0]["hint"] == ["Steelers", "Eagles"] and not cs[5]["legs"][0].get("alt")
    assert labels(cs[6]) == ["Bears 1Q -2.5"] and labels(cs[8]) == ["PIT ML", "DET ML", "JAC ML", "SF ML"]


# ---------- grading props, and the story of a miss ----------
import espn_fake as F      # noqa: E402


def espn(f):
    def go():
        G.D.update(fetch=F.fetch, now=F.now_after_weekend)
        B.D["fetch"] = F.fetch
        B._cache.clear()
        try:
            f()
        finally:
            G.D.pop("fetch", None)
            G.D.pop("now", None)
            B.D.pop("fetch", None)
    go.__name__ = f.__name__
    return go


def prop(text, sport_day=SAT, sport=None, loose=False):
    g = P.parse_leg(text, "props", sport, loose)
    G.grade_leg(g, sport_day)
    return g


@espn
def test_a_miss_says_how_he_played():
    g = prop("LaMelo Ball 13+ Points")
    assert (g["result"], g["actual"]) == ("lost", "12")
    assert g["why"].startswith("1 short · played 32 min (usually 33) · on the floor in all 4 quarters"), g["why"]
    assert "5 in the 1st half, 7 in the 2nd" in g["why"]


@espn
def test_a_player_who_left_hurt_is_flagged():
    g = prop("Deni Avdija 15+ Points")
    assert g["result"] == "lost"
    assert "not seen after the 2nd quarter (3:12 left)" in g["why"], g["why"]
    assert "sprained left ankle" in g["why"] and "injury report: Day-To-Day (left ankle sprain)" in g["why"], g["why"]
    assert "6 in the 1st half, 0 in the 2nd" in g["why"]
    assert {"injury", "left"} <= set(g["flags"])


@espn
def test_dnp_gives_the_reason():
    g = prop("Ja Morant 20+ Points")
    assert (g["result"], g["actual"]) == ("void", "DNP")
    assert g["why"] == "didn't play: left hamstring" and "injury" in g["flags"]


@espn
def test_no_team_game_is_not_a_dnp():
    g = prop("Nobody Atall 10+ Points")
    assert g["result"] == "unknown" and "no game" in g["actual"]


@espn
def test_nfl_card_posted_saturday_grades_sundays_game():
    g = prop("Chris Godwin 40+ Rec Yds", SAT)
    assert (g["result"], g["actual"]) == ("lost", "31")
    assert "hurt in the 2nd quarter, 6:40 and didn't come back" in g["why"], g["why"]
    assert "31 in the 1st half, 0 in the 2nd" in g["why"] and "knee injury" in g["why"]


@espn
def test_bare_last_name_uses_the_cards_teams():
    g = P.parse_leg("Warren 50+ Rush+Rec", "props", "nfl", loose=True)
    g["hint"] = ["Steelers", "Eagles"]
    G.grade_leg(g, SUN)
    assert (g["result"], g["actual"], g["player_full"]) == ("won", "63", "Jaylen Warren")
    g = P.parse_leg("Warren 50+ Rush+Rec", "props", "nfl", loose=True)       # no teams to go by: two Warrens played
    G.grade_leg(g, SUN)
    assert g["result"] == "unknown" and "2 players named Warren" in g["actual"]


@espn
def test_rec_under_eight_is_catches():
    g = P.parse_leg("Godwin 5+ Rec", "props", "nfl", loose=True)       # 3 catches for 31 yards
    G.grade_leg(g, SUN)
    assert (g["result"], g["actual"]) == ("lost", "3")
    assert P.parse_leg("Mark Andrews U4.5 Rec — -149 (DraftKings) • 1u", "props", "nfl")["stat"] == "rec"
    assert P.parse_leg("Metcalf 15+ Rec", "props", "nfl", loose=True)["stat"] == "reyd"


@espn
def test_first_quarter_spread():
    g = P.parse_leg("Bears 1Q -2.5 — -130 (BetRivers) • 0.5u", "props", "nfl")
    G.grade_leg(g, SUN)
    assert (g["result"], g["actual"]) == ("won", "1Q: CHI 10-3 NO")
    g = P.parse_leg("Bears 1H -6.5", "props", "nfl")
    G.grade_leg(g, SAT)                       # posted Saturday night: Sunday's game
    assert (g["result"], g["actual"]) == ("won", "1H: CHI 17-6 NO")


def clocked(f):
    """Restores the tracker's clock after a test that sets it."""
    def go():
        real = T.now_et
        try:
            f()
        finally:
            T.now_et = real
    go.__name__ = f.__name__
    return go


def _card(cid, ch, slate, legs, at="2026-11-22T18:00:00+00:00", play="main", extras=()):
    return {"id": cid, "ch": ch, "post": cid.split(":")[0], "at": at, "slate": slate, "sport": "nba", "play": play,
            "single": False, "legs": legs, "extras": list(extras), "title": "", "result": None, "superseded": False,
            "reported": None}


def _leg(label, result, actual="", **k):
    return dict({"t": "prop", "label": label, "player": label.split(" ")[0], "result": result, "actual": actual}, **k)


@clocked
def test_nightly_post_explains_misses_and_shows_extras():
    T.STATE.update(cards={}, channels={"c": "instinct-props"}, icons={}, before={}, rebuild=False)
    hurt = _leg("Avdija 20+ Points", "lost", "9", player_full="Deni Avdija", flags=["injury", "left"],
                why="11 short · 🚑 hurt in the 2nd quarter and didn't come back")
    c = _card("1:0", "c", "2026-11-22", [_leg("Ball 10+ Points", "won", "12"), hurt],
              extras=[_leg("Morant 15+ Points", "void", "DNP", why="didn't play: left hamstring")])
    c["result"] = "lost"
    T.STATE["cards"]["1:0"] = c
    T.now_et = lambda: dt.datetime(2026, 11, 23, 0, 30, tzinfo=T.ET)
    msgs = T.report()
    text = "\n".join(e.get("description", "") for _, e, _ in msgs)
    assert "Deni Avdija 🚑 got hurt and missed (11 short)" in text, text
    assert "↳ 11 short · 🚑 hurt in the 2nd quarter" in text
    assert "Also in the post, not part of the card (0/1 hit)" in text and "left hamstring" in text
    assert T.stats([c])["lost"] == 1          # the extra doesn't count


@clocked
def test_saturday_nfl_card_is_posted_with_sunday():
    T.STATE.update(cards={}, channels={"c": "instinct-props"}, icons={}, before={}, rebuild=False)
    c = _card("2:0", "c", "2026-11-21", [_leg("Godwin 50+ Rec Yds", "won", "61", game_day="2026-11-22")])
    c["result"] = "won"
    T.STATE["cards"]["2:0"] = c
    T.now_et = lambda: dt.datetime(2026, 11, 22, 0, 30, tzinfo=T.ET)    # Saturday's recap: not yet
    T.report()
    assert not c["reported"]
    T.now_et = lambda: dt.datetime(2026, 11, 23, 0, 30, tzinfo=T.ET)    # Sunday's recap
    assert any("2:0" in ids for _, _, ids in T.report())


@clocked
def test_a_late_card_is_still_posted():
    T.STATE.update(cards={}, channels={"c": "instinct-props"}, icons={}, before={}, rebuild=False)
    c = _card("3:0", "c", "2026-11-20", [_leg("Ball 10+ Points", "won", "12")])
    c["result"] = "won"
    T.STATE["cards"]["3:0"] = c
    T.now_et = lambda: dt.datetime(2026, 11, 23, 0, 30, tzinfo=T.ET)
    msgs = T.report()
    assert any("3:0" in ids for _, _, ids in msgs) and "finished late" in msgs[0][1]["description"]


@clocked
def test_long_nights_are_split_under_discords_limits():
    T.STATE.update(cards={}, channels={"c": "instinct-props"}, icons={}, before={}, rebuild=False)
    for i in range(40):
        legs = [_leg(f"Player{i}x{k} 25+ Points", "lost", "3", why="22 short · played 12 min (usually 30) · " + "x" * 60)
                for k in range(4)]
        c = _card(f"{i}:0", "c", "2026-11-22", legs, at=f"2026-11-22T{10 + i // 4:02d}:{i % 4 * 10:02d}:00+00:00")
        c["result"] = "lost"
        T.STATE["cards"][c["id"]] = c
    T.now_et = lambda: dt.datetime(2026, 11, 23, 0, 30, tzinfo=T.ET)
    msgs = T.report()
    assert len(msgs) > 3
    for content, e, _ in msgs:
        size = len(content) + sum(len(str(e.get(k) or "")) for k in ("title", "description", "footer", "author", "fields"))
        assert len(e.get("description", "")) <= 4096 and size < 6000, size
    posted = "\n".join(e.get("description", "") for _, e, _ in msgs)
    assert all(f"Player{i}x0" in posted for i in range(40))        # nothing cut off


@clocked
def test_rebuild_lists_changed_results():
    T.STATE.update(cards={}, channels={"c": "cafe-picks"}, icons={}, rebuild=True, before={"5|main": "void"})
    c = _card("5:0", "c", "2026-11-20", [_leg("Ball 10+ Points", "won", "12")])
    c["result"] = "won"
    T.STATE["cards"]["5:0"] = c
    T.now_et = lambda: dt.datetime(2026, 11, 23, 0, 30, tzinfo=T.ET)
    msgs = T.report()
    re_ = [e for _, e, _ in msgs if "RE-CHECKED" in e.get("title", "")]
    assert re_ and "✅ win (was void)" in re_[0]["description"], msgs
    assert "1 result(s) changed." in re_[0]["description"]
    assert c["reported"]                     # an older day is counted, not posted again card by card



def test_history_recheck_reads_from_the_first_post(monkeypatch):
    seen = []
    monkeypatch.setattr(T, "resolve_channels", lambda: ([{"id": "c", "name": "cafe-picks", "icon": "☕"}], "d"))
    monkeypatch.setattr(T, "messages", lambda cid, start, end, pages=10: seen.append((start, pages)) or [])
    monkeypatch.setattr(T.time, "sleep", lambda s: None)
    T.STATE.update(cards={"9:0": _card("9:0", "c", "2026-11-01", [_leg("Ball 10+ Points", "won", "12")])}, v=T.VERSION)
    T.STATE["cards"]["9:0"]["reported"] = {"result": "won", "legs": ["won"]}
    T.STATE["cards"]["9:0"]["result"] = "won"
    T.STATE.pop("rebuild", None)
    T.D["history"] = True
    T.reload()
    assert T.STATE["rebuild"] and T.STATE["before"] == {"9|main": "won"} and not T.STATE["cards"]
    T.collect(None)
    assert seen == [(None, 1000)]
    T.STATE.pop("rebuild", None)



def test_the_same_night_is_never_posted_twice(monkeypatch):
    sent = []
    monkeypatch.setattr(T, "send", lambda dest, payload: sent.append(payload))
    monkeypatch.setattr(T.time, "sleep", lambda s: None)
    msgs = [("📊 **NIGHTLY RESULTS — Sunday, November 22**", {"title": "Results"}, ["1:0"]),
            ("", {"title": "🔁 WHOLE HISTORY RE-CHECKED · 6.1", "_kind": "recheck"}, []),
            ("", {"title": "📈 ALL-TIME RECORDS"}, [])]
    monkeypatch.setattr(T, "recent_posts", lambda dest: ["📊 **NIGHTLY RESULTS — Sunday, November 22**"])
    assert T.post("d", msgs) == ["1:0"] and not sent            # already there: counted as posted, nothing sent
    monkeypatch.setattr(T, "recent_posts", lambda dest: ["🔁 WHOLE HISTORY RE-CHECKED · 6.1"])
    T.post("d", [("📊 **UPDATED RESULTS — Monday**", {"title": "🔁 WHOLE HISTORY RE-CHECKED · 6.1", "_kind": "recheck"}, []),
                 ("", {"title": "📈 ALL-TIME RECORDS"}, [])])
    assert not sent                                             # a repeat re-check with nothing new posts nothing
    monkeypatch.setattr(T, "recent_posts", lambda dest: [])
    T.post("d", msgs)
    assert len(sent) == 3 and "_kind" not in sent[1]["embeds"][0]


# ---------- Dec 8: NFL PICKS / NBA PICKS (singles in any market) and late set times ----------
PICKS_POST = """@everyone
# 🏈 NFL PICKS — Mon, Dec 7
💵 **1u each** • 📚 Best odds: **DraftKings** • 📊 Last card: 3-2 (+0.9u)

**1️⃣ Cowboys @ Seahawks: Cowboys +6.5** — **-110** • DraftKings 💎
Spread • 📈 L10: DAL 7-3 ATS • 🆚 vs SEA: 2-1 ATS
• Model line SEA -4, so 2.5 points of value
• Lamb over 5.5 catches in 9 of 10

**2️⃣ Cowboys @ Seahawks: Over 51.5** — **-108** • FanDuel
Game total • 📈 L10: Over in 7 of DAL's last 10

**3️⃣ Dak Prescott O264.5 Pass Yds** — **-115** • DraftKings 🔒
🏟️ Cowboys @ Seahawks • Player prop • 📈 L10: 7/10

**4️⃣ Jaxon Smith-Njigba O79.5 Rec Yds** — **+105** • FanDuel
🏟️ Cowboys @ Seahawks • Player prop • 📈 L10: 6/10

**5️⃣ Javonte Williams O64.5 Rush Yds** — **-120** • Fanatics
🏟️ Cowboys @ Seahawks • Player prop • 📈 L10: 7/10
# 🏀 NBA PICKS — Mon, Dec 7
💵 **1u each** • 📚 Best odds: **DraftKings**

**1️⃣ Pacers @ Clippers: Clippers ML** — **-135** • DraftKings 🔒
Moneyline • 📈 L10: LAC 8-2
**2️⃣ Warriors @ Pelicans: Pelicans +3.5** — **-110** • FanDuel
Spread
**3️⃣ Nets @ Bulls: Under 229.5** — **-105** • Kalshi
Game total
**4️⃣ Ivica Zubac O11.5 Reb** — **-125** • DraftKings 💎
🏟️ Pacers @ Clippers • Player prop
**5️⃣ Scottie Barnes O7.5 Ast** — **+120** • FanDuel
🏟️ Hornets @ Raptors • Player prop
"""
DEC7 = dt.date(2026, 12, 7)


def test_picks_post_is_ten_singles_in_any_market():
    cs = P.cards_in({"text": P.text_of({"content": PICKS_POST})}, "props", DEC7)
    assert [(c["sport"], c["play"], c["single"], c["slate"]) for c in cs] == [("nfl", "picks", True, DEC7), ("nba", "picks", True, DEC7)]
    assert [(g["t"], g["label"]) for g in cs[0]["legs"]] == [
        ("spread", "Cowboys +6.5"), ("total", "Cowboys v Seahawks over 51.5"), ("prop", "Dak Prescott O264.5 Passing yards"),
        ("prop", "Jaxon Smith-Njigba O79.5 Receiving yards"), ("prop", "Javonte Williams O64.5 Rushing yards")]
    assert [g["t"] for g in cs[1]["legs"]] == ["ml", "spread", "total", "prop", "prop"]
    assert cs[1]["legs"][0]["teams"] == ("Pacers", "Clippers") and cs[0]["legs"][1]["teams"] == ("Cowboys", "Seahawks")


def test_picks_count_one_by_one():
    T.STATE.update(cards={}, channels={"c": "claude-props"})
    T.add_posts("c", [{"id": "5", "bot": True, "at": dt.datetime(2026, 12, 7, 19, tzinfo=dt.timezone.utc),
                       "text": P.text_of({"content": PICKS_POST})}])
    nfl, nba = sorted(T.live_cards(), key=lambda c: c["sport"], reverse=True)
    assert nfl["single"] and nba["single"]
    for g, r in zip(nfl["legs"], ["won", "won", "lost", "won", "lost"]):
        g["result"] = r
    for g, r in zip(nba["legs"], ["won", "void", "won", "lost", "won"]):
        g["result"] = r
    assert (T.stats([nfl])["won"], T.stats([nfl])["lost"]) == (3, 2)        # five bets, not one parlay
    assert (T.stats([nba])["won"], T.stats([nba])["lost"]) == (3, 1)        # a push doesn't count either way


def test_missed_set_time_stays_due_until_the_next():
    real = T.now_et
    try:
        T.STATE.update(posted={})
        T.now_et = lambda: dt.datetime(2026, 12, 7, 15, 47, tzinfo=G.ET)     # GitHub's run landed at 3:47 PM ET
        assert T.due_slots(0, 35) == []                                       # the old 35-minute window: never posted
        assert T.due_slots(0, 35, catch_up=True) == [(1, "2026-12-07 08:00")]
        assert T.slot_recap("2026-12-07 08:00") == T.slot_recap("2026-12-07 00:30") == "2026-12-06"
        T.now_et = lambda: dt.datetime(2026, 12, 7, 4, 10, tzinfo=G.ET)      # between the set times: the 12:30 AM one
        assert T.due_slots(0, 35, catch_up=True) == [(0, "2026-12-07 00:30")]
        T.STATE["posted"]["2026-12-07 00:30"] = 1
        assert T.due_slots(0, 35, catch_up=True) == []
        T.now_et = lambda: dt.datetime(2026, 12, 7, 0, 10, tzinfo=G.ET)      # before 12:30 AM nothing is due
        assert T.due_slots(0, 35, catch_up=True) == []
    finally:
        T.now_et = real
        T.STATE.update(posted={})


if __name__ == "__main__":
    fails = 0
    for n, f in sorted(globals().items()):
        if n.startswith("test_") and callable(f):
            try:
                f()
                print("ok  ", n)
            except Exception as e:
                fails += 1
                print("FAIL", n, type(e).__name__, e)
    sys.exit(1 if fails else 0)


def test_record_round_trip_on_github(tmp_path, monkeypatch):
    import pick_tracker as T
    monkeypatch.setenv("DISCORD_BOT_TOKEN", "t0ken")
    monkeypatch.setitem(T.D, "data_dir", str(tmp_path))
    sent = []
    monkeypatch.setattr(T, "push", sent.append)
    monkeypatch.setattr(T, "from_server", lambda: None)
    T.STATE["posted"]["2026-11-18 00:30"] = 1
    T.save()
    blob = (tmp_path / T.DATA_FILE).read_bytes()
    assert b"posted" not in blob                      # encrypted: the public branch doesn't show the record
    T.STATE["posted"].clear()
    T.reload()
    assert "2026-11-18 00:30" in T.STATE["posted"]
    assert sent and T.unseal(sent[0])["posted"]                 # the server got the same record

    # the server's copy wins when it is newer (the server posted a set time GitHub's timer missed)
    newer = dict(T.STATE, posted={"2026-11-18 08:00": 2}, savedAt=T.STATE["savedAt"] + 60)
    monkeypatch.setattr(T, "from_server", lambda: newer)
    T.reload()
    assert "2026-11-18 08:00" in T.STATE["posted"]
    monkeypatch.delitem(T.D, "data_dir")


def test_server_accepts_only_newer_sealed_records(monkeypatch):
    import pick_tracker as T
    monkeypatch.setenv("DISCORD_BOT_TOKEN", "t0ken")
    T.STATE["savedAt"] = 100
    assert not T.accept_blob(b"not a record")
    assert not T.accept_blob(T.seal({"savedAt": 50, "posted": {}}))
    assert T.accept_blob(T.seal({"savedAt": 150, "posted": {"x": 1}})) and T.STATE["posted"] == {"x": 1}
    forged = T.seal({"savedAt": 999})
    monkeypatch.setenv("DISCORD_BOT_TOKEN", "other")               # made without the bot token: refused
    assert not T.accept_blob(forged)


def test_a_late_run_recaps_its_own_night(monkeypatch):
    import pick_tracker as T
    seen = []
    monkeypatch.setattr(T, "reload", lambda: None)
    monkeypatch.setattr(T, "save", lambda: None)
    monkeypatch.setattr(T, "run", lambda final=False, fresh=True, **k: seen.append((T.recap_day(), final)) or [])
    monkeypatch.setattr(T, "now_et", lambda: dt.datetime(2026, 12, 7, 15, 47, tzinfo=G.ET))
    T.STATE.update(posted={}, tries={})
    T.STATE.pop("postError", None)
    T.scheduled(runner="github", window=35)
    assert seen == [("2026-12-06", False)]          # Sunday's night, as the nightly post, though it's Monday afternoon
    assert {"2026-12-07 00:30", "2026-12-07 08:00"} <= set(T.STATE["posted"])
    T.scheduled(runner="github", window=35)
    assert len(seen) == 1                           # done: the next run posts nothing
    T.STATE.update(posted={}, tries={})
