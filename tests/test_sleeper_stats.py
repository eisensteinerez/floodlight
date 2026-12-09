"""Sleeper's own stat names reach the board (msg-19): the combos and touchdown/yardage names it uses map to the same
keys as PrizePicks' names, in discord_bot.stat_key and in research.js (rsStatKey). Stats with no game-log column of
ours (first-quarter lines, Sleeper's fantasy points, longest completion, extra points) stay unmapped, so no line is
ranked against the wrong stat. Run: python3 -m pytest tests/test_sleeper_stats.py"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import discord_bot as bot  # noqa: E402

MAPPED = {"nba": {"points_and_rebounds": "pr", "points_and_assists": "pa", "rebounds_and_assists": "ra", "blocks_and_steals": "stocks", "points": "pts", "rebounds": "reb"},
          "nfl": {"anytime_touchdowns": "td", "passing_and_rushing_yards": "pryd", "field_goal_made": "fgm", "receiving_yards": "reyd"}}
UNMAPPED = {"nba": ["first_qtr_rebounds", "first_qtr_points", "fantasy_points"],
            "nfl": ["fantasy_points", "longest_passing_completion", "extra_point_made", "first_touchdown"]}


def test_server_maps_sleeper_names():
    for sp, m in MAPPED.items():
        for name, key in m.items():
            assert bot.stat_key(sp, name) == key, (sp, name)
    for sp, names in UNMAPPED.items():
        for name in names:
            assert bot.stat_key(sp, name) is None, (sp, name)


def test_research_page_maps_the_same():
    src = open(os.path.join(ROOT, "research.js")).read()
    block = src[src.index("const RS_ALIAS"):src.index("const rsStatKey")]
    for sp, m in MAPPED.items():
        part = re.search(r"\n  " + sp + r": \{(.*?)\}", block, re.S).group(1)
        for name, key in m.items():
            k = re.sub(r"[^a-z0-9]", "", name)
            if k in ("points", "rebounds", "receivingyards"):
                continue
            assert re.search(r"\b" + k + r": '" + re.escape(key) + "'", part), (sp, name)
