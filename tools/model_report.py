"""Model report card: one static page (model-report.html) drawn from the committed held-out reports.

  python3 tools/model_report.py        # rewrites model-report.html

Every figure on the page is read from reports/props-heldout-latest.json, reports/game-calibration-latest.json,
reports/market-blend-latest.json, reports/props-thresholds-latest.json and model/params/stack.json: nothing is typed
by hand, and tests/test_model_report.py fails when the page and the reports disagree (run this tool again after a
report changes). Colours, corners and timing come from tokens.css (the Stadium Gold theme); the page sets no colour of
its own. Chart labels are HTML at a fixed size over a plot that stretches, so no label is drawn under 12 px at any width.
"""
import datetime
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "model-report.html")
SPORT = {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "nfl": "NFL", "soccer": "Soccer", "cbb": "College basketball",
         "fbs": "College football", "cfb": "College football"}
STAT = {"pts": "Points", "reb": "Rebounds", "ast": "Assists", "3pm": "3-pointers made", "stl": "Steals", "blk": "Blocks", "goals": "Goals",
        "sog": "Shots on goal", "pk": "Pitcher strikeouts", "shots": "Shots", "sot": "Shots on target"}
ORDER = ["nba", "nhl", "mlb", "soccer"]
SHOW, FEW = 30, 200          # a range is drawn from 30 player-games, and drawn solid from 200
# The theme's own faces (tokens.css): Montserrat for display, Barlow for text and figures, Syne for the wordmark.
FONTS = "https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Montserrat:wght@700;800&family=Syne:wght@800&display=swap"
e = html.escape
pc = lambda x, d=1: "–" if x is None else f"{x * 100:.{d}f}%"
num = lambda n: "–" if n is None else f"{n:,}"
sign = lambda x, d=2: "–" if x is None else ("+" if x > 0 else "−" if x < 0 else "") + f"{abs(x):.{d}f}"
low = lambda name: name if name.isupper() else name.lower()   # "NBA" stays, "Soccer" reads "soccer" inside a sentence


def load(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return json.load(f)


def theme_color():
    """The Stadium Gold page colour, read from tokens.css for the browser's own chrome (the page types no colour)."""
    with open(os.path.join(ROOT, "tokens.css"), encoding="utf-8") as f:
        m = re.search(r'\[data-theme="stadium-gold"\][^{]*\{[^}]*?--theme-color:\s*(#[0-9A-Fa-f]{6})', f.read(), re.S)
    return m.group(1) if m else ""


def chart(bs, lo, hi, title, big=False):
    """Said against happened on one square plot. Places are percentages of the plot, so the plot stretches and the labels do not."""
    at = lambda v: (v - lo) / (hi - lo) * 100
    px, py = (lambda v: f"{at(v):.2f}"), (lambda v: f"{100 - at(v):.2f}")
    ticks = [lo + i / 10 for i in range(int(round((hi - lo) * 10)) + 1)]
    pts = [b for b in bs if b["n"] >= SHOW]
    solid = [b for b in pts if b["n"] >= FEW]
    dots = "".join(
        f'<i class="mr-pt{"" if b["n"] >= FEW else " few"}{" r" if at(b["said"]) >= 45 else ""}" style="left:{px(b["said"])}%;top:{py(b["rate"])}%;--i:{i}" '
        f'data-tip="Said {pc(b["said"])}&#10;Happened {pc(b["rate"])}&#10;{num(b["n"])} player-games"></i>' for i, b in enumerate(pts))
    line = (f'<svg class="mr-l" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><polyline class="mr-line" points="'
            + " ".join(f"{px(b['said'])},{py(b['rate'])}" for b in solid) + '"/></svg>') if len(solid) > 1 else ""
    notes = '<span class="mr-ann a">Happened more often than we said</span><span class="mr-ann b">Happened less often than we said</span>' if big else ""
    label = f"{title}: what the model said against how often it happened, in {len(pts)} ranges. The table under the charts has every number."
    return (f'<div class="mr-fig" role="img" aria-label="{e(label)}">'
            f'<div class="mr-y">{"".join(f"""<span style="top:{py(v)}%">{v * 100:.0f}%</span>""" for v in ticks)}</div>'
            f'<div class="mr-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
            f'<path class="mr-grid" d="{"".join(f"M0 {py(v)}H100" for v in ticks)}"/><path class="mr-diag" d="M0 100L100 0"/></svg>{line}{notes}{dots}</div>'
            f'<div class="mr-x">{"".join(f"""<span style="left:{px(v)}%">{v * 100:.0f}%</span>""" for v in ticks[::-1][::2])}</div></div>')


def props():
    items = []
    for r in load("reports", "props-heldout-latest.json"):
        if r.get("missing"):
            continue
        _, sp, k = r["key"].split(":")
        rel, chosen = r.get("rel") or {}, (r.get("fit") or {}).get("chosen")
        mapped = chosen and isinstance(rel.get("mapped"), list)
        bs = [b for b in (rel["mapped"] if mapped else rel.get("meter") or []) if b.get("n") and b.get("said") is not None and b.get("rate") is not None]
        if any(b["n"] >= SHOW for b in bs):
            n = sum(b["n"] for b in bs)
            items.append({"sp": sp, "name": f'{SPORT.get(sp, sp.upper())} {STAT.get(k, k).lower()}', "map": chosen if mapped else None, "bs": bs,
                          "held": (r.get("held") or {}).get("n") or n, "said": sum(b["said"] * b["n"] for b in bs) / n, "hap": sum(b["rate"] * b["n"] for b in bs) / n})
    items.sort(key=lambda it: ORDER.index(it["sp"]) if it["sp"] in ORDER else 9)
    drawn = lambda it: [b for b in it["bs"] if b["n"] >= SHOW]
    lo, hi = int(min(min(b["said"], b["rate"]) for it in items for b in drawn(it)) * 10) / 10, 1.0   # one scale for every chart
    pair = lambda it: f'<dl class="mr-pair"><div><dt>Model said</dt><dd>{pc(it["said"])}</dd></div><div><dt>Happened</dt><dd>{pc(it["hap"])}</dd></div></dl>'
    kept = lambda it: f'Corrected ({e(it["map"])})' if it["map"] else "Raw model, no correction kept"
    lead = max(items, key=lambda it: (it["held"], len(drawn(it))))   # the largest sample is drawn large, and teaches the rest
    top = max(drawn(lead), key=lambda b: b["n"])
    big = (f'<article class="mr-c mr-big"><div class="mr-biga"><h3>{e(lead["name"])}</h3>'
           f'<p>The largest sample on the page, {num(lead["held"])} player-games, and a guide to reading the rest.</p>{pair(lead)}'
           f'<p>In its busiest range the model said {pc(top["said"])} and it happened {pc(top["rate"])} of the time, over {num(top["n"])} player-games.</p></div>'
           f'<div class="mr-bigfig"><p class="mr-axis" aria-hidden="true">Happened</p>{chart(lead["bs"], lo, hi, lead["name"], True)}<p class="mr-axis x" aria-hidden="true">Model said</p></div>'
           f'<div class="mr-bigb"><ul class="mr-key"><li><i class="k1" aria-hidden="true"></i>Each dot is one range of the model’s chance</li>'
           f'<li><i class="k2" aria-hidden="true"></i>Hollow dot: under {FEW} player-games</li><li><i class="k3" aria-hidden="true"></i>Dashed line: said equals happened</li></ul>'
           f'<p class="mr-sub">{kept(lead)}</p></div></article>')
    cards = "".join(f'<article class="mr-c"><h3>{e(it["name"])}</h3>{pair(it)}{chart(it["bs"], lo, hi, it["name"])}'
                    f'<p class="mr-sub">{num(it["held"])} <span class="mr-nb">player-games</span><br>{kept(it)}</p></article>' for it in items if it is not lead)
    rows = "".join(
        f'<tr><th scope="row">{e(it["name"])}</th><td class="n">{b["lo"] * 100:.0f}–{b["hi"] * 100:.0f}%</td><td class="n">{num(b["n"])}</td>'
        f'<td class="n">{pc(b["said"])}</td><td class="n">{pc(b["rate"])}</td><td class="n">{sign((b["rate"] - b["said"]) * 100, 1)}</td>'
        f'<td>{"" if b["n"] >= FEW else f"Under {FEW}" if b["n"] >= SHOW else f"Under {SHOW}, not drawn"}</td></tr>' for it in items for b in it["bs"])
    per_sport = {}
    for it in items:
        per_sport[it["sp"]] = max(per_sport.get(it["sp"], 0), it["held"])
    return big + cards, rows, sum(per_sport.values()), len(items)


def games():
    cols = (("model", "Model alone"), ("market", "Market alone"), ("today", "Blend before"), ("blend", "Blend now"))
    rows = []
    for k, v in (load("reports", "market-blend-latest.json").get("sports") or {}).items():
        ll = {c: ((v.get("scores") or {}).get(c) or {}).get("logLoss") for c, _ in cols}
        best = min((z for z in ll.values() if z is not None), default=None)
        rows.append(f'<tr><th scope="row">{e(SPORT.get(k, k.upper()))}<small>{num(v.get("held"))} priced games tested</small></th>' + "".join(
            f'<td class="n best">{z:.4f}<span class="mr-vh"> (best)</span></td>' if z is not None and z == best else f'<td class="n">{"–" if z is None else f"{z:.4f}"}</td>'
            for z in ll.values()) + "</tr>")
    stacks = load("model", "params", "stack.json").get("stacks") or {}
    led = sorted({SPORT.get(k.split(":")[0], k) for k, v in stacks.items() if (v.get("model+market") or {}).get("mix") == 0})
    held = sum((v.get("held") or 0) for v in (load("reports", "game-calibration-latest.json").get("sports") or {}).values())
    return "".join(rows), led, held, [name for _, name in cols]


def rule(s):
    """A report's rule as a short name and the rest: 'old: recommended as published' gives ('Old rules', 'recommended as published')."""
    for pre, name in (("old", "Old rules"), ("new", "New rules")):
        if s.lower() == pre or s.lower().startswith(pre) and s[len(pre):len(pre) + 1] in (":", ","):
            return name, s[len(pre) + 1:].strip()
    if s.endswith(")") and " (" in s:
        a, b = s[:-1].split(" (", 1)
        return a[:1].upper() + a[1:], b
    return s[:1].upper() + s[1:], ""


def record():
    H = load("reports", "props-thresholds-latest.json")

    def row(x):
        name, more = rule(x["rule"])
        return (f'<tr><th scope="row">{e(name)}{"<small>" + e(more) + "</small>" if more else ""}</th><td class="n">{num(x.get("won"))} of {num(x.get("n"))}</td>'
                f'<td class="n">{pc(x["won"] / x["n"]) if x.get("n") else "–"}</td><td class="n">{sign(x.get("units"))}</td></tr>')
    O = H.get("heldOut") or {}
    return H, "".join(row(x) for x in H.get("rows") or []), O, "".join(row(x) for x in O.get("rows") or [])


def wrap(table, name=""):
    """A table in its scroll box. Only a table that scrolls sideways on a phone is a named region that takes focus."""
    region = f' role="region" aria-label="{e(name)}" tabindex="0"' if name else ""
    return f'<div class="mr-tw"{region}><table>{table}</table></div>'


CSS = """
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:400 16px/1.5 var(--font-body);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
a{color:inherit;text-underline-offset:3px}
a:focus-visible,summary:focus-visible,.mr-tw:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
p{margin:0}
.mr-top,.mr{max-width:1120px;margin:0 auto;padding-left:24px;padding-right:24px}
.mr-top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-top:12px}
.mr-brand{display:inline-flex;align-items:center;min-height:44px;font:800 20px/1 var(--font-brand,var(--font-display));letter-spacing:.02em;text-decoration:none}
.mr-brand:hover{text-decoration:underline}
.mr-k,.mr-hero dt,.mr-pair dt,.mr-axis,thead th{font:600 12px/1.3 var(--font-body);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.mr{padding-top:40px;padding-bottom:64px}
h1{margin:0 0 16px;font:var(--display-weight) clamp(32px,5vw,56px)/1.05 var(--font-display);letter-spacing:var(--display-track);text-wrap:balance}
h2{margin:64px 0 8px;font:var(--display-weight) 24px/1.2 var(--font-display);letter-spacing:var(--display-track);text-wrap:balance}
h3{margin:0 0 12px;font:600 16px/1.25 var(--font-body)}
.mr-lede{max-width:60ch;font-size:18px;color:var(--text-2);text-wrap:pretty}
.mr-note{max-width:72ch;margin-bottom:24px;color:var(--text-2);text-wrap:pretty}
.mr-hero{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:32px 0 0;border:1px solid var(--border-2);border-radius:var(--radius-tile);background:var(--surface)}
.mr-hero>div{padding:16px 24px;border-left:1px solid var(--border)}.mr-hero>div:first-child{border-left:0}
.mr-hero dd{margin:0}
.mr-hero .mr-n{margin:8px 0 4px;font:var(--display-weight) 40px/1 var(--font-display);letter-spacing:var(--display-track)}
.mr-sub{font-size:14px;line-height:1.4;color:var(--text-2)}.mr-nb{white-space:nowrap}
.mr-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
.mr-c{min-width:0;padding:16px;border:1px solid var(--border);border-radius:var(--radius-tile);background:var(--surface)}
.mr-pair{display:flex;gap:24px;margin:0 0 12px}
.mr-pair dd{margin:4px 0 0;font:700 24px/1.1 var(--font-display);letter-spacing:var(--display-track)}
.mr-c>.mr-sub{margin-top:4px}
.mr-big{grid-column:1/-1;display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);grid-template-rows:auto 1fr;column-gap:40px;padding:24px;border-color:var(--border-2)}
.mr-bigfig{grid-column:1;grid-row:1/3}.mr-biga{grid-column:2;grid-row:1}.mr-bigb{grid-column:2;grid-row:2}
.mr-big h3{margin-bottom:8px;font:var(--display-weight) 24px/1.2 var(--font-display);letter-spacing:var(--display-track)}
.mr-big p{max-width:52ch;color:var(--text-2);text-wrap:pretty}
.mr-big .mr-pair{gap:40px;margin:24px 0 16px}.mr-big .mr-pair dd{font-size:40px;line-height:1}
.mr-axis{margin:0 12px 8px 40px}.mr-axis.x{margin-top:4px;margin-bottom:0;text-align:center}
.mr-key{display:grid;gap:8px;max-width:52ch;margin:24px 0 16px;padding:16px 0 0;border-top:1px solid var(--border);list-style:none;font-size:14px;line-height:1.4;color:var(--text-2)}
.mr-key li{display:flex;align-items:center;gap:12px}
.mr-key i{flex:none;position:relative;width:28px;height:12px}
.mr-key i::before,.mr-key i::after{content:"";position:absolute}
.k1::before{left:0;right:0;top:5px;height:2px;background:var(--accent)}
.k1::after,.k2::after{left:10px;top:2px;width:8px;height:8px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--surface)}
.k2::after{left:9px;top:1px;width:10px;height:10px;background:var(--surface);box-shadow:inset 0 0 0 2px var(--accent)}
.k3::before{left:0;right:0;top:5px;border-top:1px dashed var(--muted)}
.mr-fig{display:grid;grid-template-columns:40px minmax(0,1fr);padding-right:12px;font:500 12px/1 var(--font-body);color:var(--muted)}
.mr-y,.mr-x,.mr-plot{position:relative}
.mr-plot{aspect-ratio:1}
.mr-plot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.mr-y span{position:absolute;right:8px;transform:translateY(-50%)}
.mr-x{grid-column:2;height:24px}.mr-x span{position:absolute;top:8px;transform:translateX(-50%)}
.mr-grid,.mr-diag,.mr-line{fill:none;vector-effect:non-scaling-stroke}
.mr-grid{stroke:var(--border);stroke-width:1}.mr-diag{stroke:var(--muted);stroke-width:1;stroke-dasharray:3 3}
.mr-line{stroke:var(--accent);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.mr-ann{position:absolute;max-width:45%;line-height:1.3}.mr-ann.a{left:8px;top:8px}.mr-ann.b{right:8px;bottom:8px;text-align:right}
.mr-pt{position:absolute;width:24px;height:24px;margin:-12px 0 0 -12px;font-style:normal}
.mr-pt::before{content:"";position:absolute;inset:8px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--surface)}
.mr-pt.few::before{inset:7px;background:var(--surface);box-shadow:inset 0 0 0 2px var(--accent)}
.mr-pt::after{content:attr(data-tip);position:absolute;left:0;bottom:100%;z-index:2;padding:8px;border:1px solid var(--border-2);border-radius:calc(var(--radius-tile) - 4px);background:var(--bg);color:var(--text);line-height:1.4;white-space:pre;opacity:0;visibility:hidden;pointer-events:none;transition:opacity var(--t-fast,.15s),visibility var(--t-fast,.15s)}
.mr-pt.r::after{left:auto;right:0}
.mr-pt:hover{z-index:3}.mr-pt:hover::after{opacity:1;visibility:visible}
.mr-tw{position:relative;overflow-x:auto;border:1px solid var(--border);border-radius:var(--radius-tile);background:var(--surface)}
.mr-tw+.mr-tw{margin-top:16px}
table{width:100%;border-collapse:collapse;font-size:14px;line-height:1.4}
caption{padding:12px 16px 0;text-align:left;font-weight:600;color:var(--text)}
th,td{padding:8px 16px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top;white-space:nowrap}
tbody tr:last-child>*{border-bottom:0}
thead th{padding-top:12px;padding-bottom:12px;vertical-align:bottom;white-space:normal}
tbody th{min-width:124px;font-weight:600;white-space:normal}
tbody th small{display:block;font-size:14px;font-weight:400;color:var(--text-2)}
.n{text-align:right}td.best{font-weight:700}
.mr-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
tbody tr:hover>*{background:var(--surface-2)}
details{margin-top:16px}
summary{padding:12px 0;cursor:pointer;font-size:14px;font-weight:600;touch-action:manipulation}
footer{margin-top:64px;padding-top:16px;border-top:1px solid var(--border);font-size:14px;color:var(--text-2)}
footer a{color:var(--text)}
@media (max-width:1099px){.mr-cards{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:859px){.mr-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:759px){.mr-big{display:block}.mr-bigfig{max-width:400px;margin:8px 0}}
@media (max-width:639px){.mr-top,.mr{padding-left:16px;padding-right:16px}.mr{padding-top:24px}.mr-hero{grid-template-columns:minmax(0,1fr)}.mr-hero>div{border-left:0;border-top:1px solid var(--border)}.mr-hero>div:first-child{border-top:0}.mr-big{padding:16px}.mr-big .mr-pair dd{font-size:32px}th,td{padding:8px}tbody th{min-width:96px}caption{padding:12px 8px 0}}
@media (max-width:399px){thead th{letter-spacing:.02em}tbody th{min-width:80px}}
@media (max-width:559px){.mr-cards{grid-template-columns:minmax(0,1fr)}}
@media (min-width:375px) and (max-width:559px){
.mr-c:not(.mr-big){display:grid;grid-template-columns:minmax(0,1fr) minmax(212px,58%);grid-template-rows:auto auto 1fr;column-gap:12px}
.mr-c:not(.mr-big) h3{grid-column:1/-1;grid-row:1}
.mr-c:not(.mr-big) .mr-pair{grid-column:1;grid-row:2;display:block;margin:0}.mr-c:not(.mr-big) .mr-pair div+div{margin-top:12px}
.mr-c:not(.mr-big) .mr-fig{grid-column:2;grid-row:2/4}
.mr-c:not(.mr-big) .mr-sub{grid-column:1;grid-row:3;margin-top:12px}
}
@media (prefers-reduced-motion:no-preference){
.mr-l{animation:mr-draw .2s var(--ease,ease-out) both}
.mr-pt{animation:mr-in var(--t-fast,.15s) ease-out both;animation-delay:calc(var(--i)*30ms + 60ms)}
}
@keyframes mr-draw{from{clip-path:inset(-8px 100% -8px -8px)}to{clip-path:inset(-8px)}}
@keyframes mr-in{from{opacity:0}}
"""


def build():
    cards, prows, pgames, ptypes = props()
    grows, led, gheld, gcols = games()
    H, rrows, O, orows = record()
    all_ = (H.get("rows") or [{}])[0]
    tc = theme_color()
    try:
        d = datetime.date.fromisoformat(str(H.get("generated")))
        when = f"{d:%b} {d.day}, {d.year}"
    except ValueError:
        when = str(H.get("generated"))
    head = lambda *hs: "<thead><tr>" + "".join(f'<th scope="col"{" class=n" if h.startswith(">") else ""}>{e(h.lstrip(">"))}</th>' for h in hs) + "</tr></thead>"
    rules = ("Rules", ">Won", ">Hit rate", ">Units")
    return f"""<!doctype html>
<html lang="en" data-theme="stadium-gold" data-scheme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Model report card | Floodlight</title>
<meta name="description" content="How Floodlight’s numbers held up on games and player-games the models had not seen.">
{f'<meta name="theme-color" content="{tc}">' if tc else ""}
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="{e(FONTS)}">
<style>{CSS}</style>
</head>
<body>
<header class="mr-top"><a class="mr-brand" href="/" translate="no">Floodlight</a><span class="mr-k">Model report card</span></header>
<main class="mr">
<h1>When we say 70%, does it happen 70% of the time?</h1>
<p class="mr-lede">Every number here comes from games the models had not seen when they were built, or from the graded record. Where we were wrong, that is on the page too.</p>
<dl class="mr-hero">
<div><dt>Player-games tested</dt><dd class="mr-n">{num(pgames)}</dd><dd class="mr-sub">one player in one game, across {ptypes} prop types</dd></div>
<div><dt>Games tested</dt><dd class="mr-n">{num(gheld)}</dd><dd class="mr-sub">match forecasts checked against results</dd></div>
<div><dt>Props graded, last {H.get("days")} days</dt><dd class="mr-n">{num(H.get("picks"))}</dd><dd class="mr-sub">{num(all_.get("won"))} won, {sign(all_.get("units"))} units, too few to judge</dd></div>
</dl>

<h2>Player props: said against happened</h2>
<p class="mr-note">Past prop lines are not kept by any source we read, so each player-game is judged at a stand-in line set from the player’s previous 10 games, not a posted line. Each chance is for the side the model prefers. Any correction was fitted on the older 60% of player-games, and every chart shows the newer 40%.</p>
<div class="mr-cards">{cards}</div>
<details><summary>See every number behind these charts</summary>
{wrap(head("Prop", ">Model’s range", ">Player-games", ">Model said", ">Happened", ">Gap, points", "Note") + f"<tbody>{prows}</tbody>", "Every range behind the prop charts")}
</details>

<h2>Match forecasts against the market</h2>
<p class="mr-note">Log loss scores a forecast by how much chance it gave to what happened, on priced games the models had not seen. Lower is better, and the best in each row is in bold.{" On priced " + " and ".join(low(s) for s in led) + " games the market alone beat our blend, so the blend is now the market’s number there, with the model’s shown beside it." if led else ""}</p>
{wrap(head("Sport", *(">" + c for c in gcols)) + f"<tbody>{grows}</tbody>")}

<h2>Player props on the live record</h2>
<p class="mr-note">The last {H.get("days")} days of graded props under the old ranking rules and the new ones, on the same picks. The new minimums were read off these same picks, so the second table is the fairer test: minimums set on the older {num(O.get("older"))} picks, then applied to the newer {num(O.get("newer"))}. Neither sample is big enough to call.</p>
{wrap(f'<caption>All {num(H.get("picks"))} picks</caption>' + head(*rules) + f"<tbody>{rrows}</tbody>")}
{wrap(f'<caption>Newer {num(O.get("newer"))} picks only</caption>' + head(*rules) + f"<tbody>{orows}</tbody>")}

<footer>Every number on this page is read from Floodlight’s test reports and the graded record of {e(when)}. None is typed by hand. <a href="/">Back to Floodlight</a></footer>
</main>
</body>
</html>
"""


if __name__ == "__main__":
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(build())
    print("wrote", OUT)
