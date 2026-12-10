"""The model report card (model-report.html) is built from the committed reports by tools/model_report.py.

These checks fail when the page and the reports disagree, when the page types a colour of its own or a text size under
12 px, or when the server would not serve it. After a report changes: python3 tools/model_report.py
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import model_report  # noqa: E402


def page():
    with open(os.path.join(ROOT, "model-report.html"), encoding="utf-8") as f:
        return f.read()


def css(html):
    return re.search(r"<style>(.*?)</style>", html, re.S).group(1)


def load(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return json.load(f)


def prop_sets():
    """Each prop type with a range worth drawing, as (sport, held-out player-games, ranges), read straight from the report."""
    out = []
    for r in load("reports", "props-heldout-latest.json"):
        if r.get("missing"):
            continue
        rel, chosen = r.get("rel") or {}, (r.get("fit") or {}).get("chosen")
        bs = rel["mapped"] if chosen and isinstance(rel.get("mapped"), list) else rel.get("meter") or []
        bs = [b for b in bs if b.get("n") and b.get("said") is not None and b.get("rate") is not None]
        if any(b["n"] >= model_report.SHOW for b in bs):
            out.append((r["key"].split(":")[1], (r.get("held") or {}).get("n") or sum(b["n"] for b in bs), bs))
    return out


def test_page_is_built_from_the_reports():
    assert page() == model_report.build(), "model-report.html is out of date: run python3 tools/model_report.py"


def test_server_serves_the_page():
    with open(os.path.join(ROOT, "server.py"), encoding="utf-8") as f:
        assert re.search(r'PUBLIC_FILES\s*\|?=\s*\{[^}]*"model-report\.html"', f.read()), "model-report.html is missing from PUBLIC_FILES in server.py"


def test_headline_numbers_match_the_reports():
    html, held = page(), {}
    for sport, n, _ in prop_sets():
        held[sport] = max(held.get(sport, 0), n)
    games = sum(v.get("held") or 0 for v in load("reports", "game-calibration-latest.json")["sports"].values())
    H = load("reports", "props-thresholds-latest.json")
    for n in (sum(held.values()), games, H["picks"]):
        assert n and f'<dd class="mr-n">{n:,}</dd>' in html, n
    every = H["rows"][0]
    assert f'{every["won"]:,} won, ' in html and f'{abs(every["units"]):.2f} units' in html


def test_every_drawn_range_is_on_a_chart_and_in_the_table():
    html, drawn, rows = page(), 0, 0
    for _, _, bs in prop_sets():
        for b in bs:
            rows += 1
            if b["n"] >= model_report.SHOW:
                drawn += 1
                assert f'data-tip="Said {b["said"] * 100:.1f}%&#10;Happened {b["rate"] * 100:.1f}%&#10;{b["n"]:,} player-games"' in html, b
    assert drawn and html.count('class="mr-pt') == drawn          # no dot without a range behind it
    assert re.search(r"<details>.*?</details>", html, re.S).group(0).count('<tr><th scope="row">') == rows
    assert html.count('<article class="mr-c') == len(prop_sets()) and html.count('<article class="mr-c mr-big">') == 1


def test_no_colour_of_its_own_and_no_text_under_12px():
    html = page()
    c = css(html)
    assert not re.search(r"#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(|\boklab\(", c), "the page takes every colour from tokens.css"
    assert not re.search(r'style="[^"]*(?:#[0-9a-fA-F]{3,8}\b|rgb|hsl)', html)
    assert re.fullmatch(r"#[0-9A-Fa-f]{6}", model_report.theme_color()), "the browser chrome colour comes from --theme-color in tokens.css"
    sizes = [float(x) for x in re.findall(r"font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px", c)]
    assert sizes and min(sizes) >= 12, sorted(set(sizes))
    assert "<text" not in html, "chart labels are HTML at a fixed size: SVG text shrinks with its drawing"


def test_motion_is_optional_and_figures_are_tabular():
    c = css(page())
    assert "font-variant-numeric:tabular-nums" in c
    still = re.sub(r"@media \(prefers-reduced-motion:no-preference\)\{.*?\n\}", "", c, flags=re.S)
    assert still != c and "animation" not in still, "every animation sits inside prefers-reduced-motion: no-preference"


def test_rule_names():
    assert model_report.rule("old: recommended as published (supported edge > 0)") == ("Old rules", "recommended as published (supported edge > 0)")
    assert model_report.rule("new, minimums from the older picks only") == ("New rules", "minimums from the older picks only")
    assert model_report.rule("old") == ("Old rules", "")
    assert model_report.rule("every graded prop (what the record counts)") == ("Every graded prop", "what the record counts")
    assert model_report.rule("older picks") == ("Older picks", "")   # a word that only starts with "old" is not the old rules
