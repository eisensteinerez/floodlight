"""The Lab's team lookup (Matchup tool) reads ESPN's five team pages at once (live review 5:40, Dec 8: "Loading Boston
Celtics…" sat past 30 seconds while ESPN was slow). Run: python3 -m pytest tests/test_lab_team_parallel.py"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import discord_bot as bot  # noqa: E402
import lab  # noqa: E402


def test_the_team_reads_run_at_once_and_a_failed_one_is_left_out():
    keep = bot.get_json
    ev = lambda i, done: {"id": str(i), "date": "2026-11-%02dT00:00Z" % (i + 1), "competitions": [{"status": {"type": {"completed": done, "state": "post" if done else "pre"}},
                          "competitors": [{"id": "2", "homeAway": "home", "score": "110", "team": {"id": "2"}}, {"id": "13", "homeAway": "away", "score": "100", "team": {"id": "13", "displayName": "Los Angeles Lakers", "abbreviation": "LAL"}}]}]}

    def fake(url, ttl):
        if url.endswith("/teams"):
            return {"sports": [{"leagues": [{"teams": [{"team": {"id": "2", "displayName": "Boston Celtics", "abbreviation": "BOS", "logos": []}}]}]}]}
        time.sleep(1)
        if url.endswith("/statistics"):
            raise RuntimeError("HTTPError 503")
        if "schedule" in url:
            return {"events": [ev(1, True), ev(2, False)]}
        if url.endswith("/roster"):
            return {"athletes": [{"displayName": "Jayson Tatum", "position": {"abbreviation": "F"}}]}
        return {"team": {"record": {"items": [{"summary": "20-5"}]}, "standingSummary": "1st in East"}}
    bot.get_json = fake
    try:
        t0 = time.time()
        t = lab._espn_team("nba", "Boston Celtics")
        took = time.time() - t0
    finally:
        bot.get_json = keep
    assert took < 2.5, f"the reads ran one after another: {took:.1f}s"
    assert t["name"] == "Boston Celtics" and t["record"] == "20-5" and t["standing"] == "1st in East"
    assert len(t["games"]) == 2 and len(t["upcoming"]) == 2 and t["roster"][0]["name"] == "Jayson Tatum" and t["seasonStats"] == []
