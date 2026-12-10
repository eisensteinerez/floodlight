"""Player props record: where the units go, and which rule-based filters would have helped on held-out picks.

  python3 tools/props_record.py --props props.json [--out reports] [--now EPOCH]

props.json is a saved answer of /api/props/record?receipts=1 (the {"entries": [...]} shape) or the raw propbook ledger.
Read-only: it never grades, never writes a ledger and never calls an outside service. Every figure uses the Track
record's own arithmetic (recordstats.py: graded hits and misses only, 1 unit a pick at the saved price, else at the
market's no-vig chance), so the totals match the site.

1. Where the units go: by prop type, sport, side, line, supported edge and agreement (below), each with n, won, said,
   the market's chance, units and ROI.
2. Agreement: the props meter's edge (ours minus market) is one opinion; the player's own last 10 games at that line,
   shrunk toward the stat's base rate (propprior.py), minus the market's chance is another ("edge vs market"). A pick
   whose own record does not beat the price has only the meter behind it.
3. Filters, tested honestly: the picks are split by start time, older 60% and newer 40%. A short fixed list of rules
   is written down before looking (FILTERS). The rule used is the one with the best units per pick on the OLDER picks
   (at least 40% of them kept); the newer picks only report how it did. Adopt it only if it also helps there.
"""
import argparse
import json
import os
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import propprior  # noqa: E402
import recordstats as RS  # noqa: E402
from recordstats import UNRANKED  # noqa: E402

HELD = .4


def entries(path):
    d = json.load(open(path))
    if isinstance(d, dict) and isinstance(d.get("entries"), list):
        return d["entries"]
    if isinstance(d, dict):
        return list(d.values())
    return d if isinstance(d, list) else []


def rows(E, now):
    """One row per graded prop (won or lost), with the readings the filters need, from the first (locked) reading."""
    out = []
    for e in E:
        if e.get("test"):
            continue
        r = RS.from_prop(e)
        if not RS._graded(r, now):
            continue
        f = e.get("first") or {}
        rc = e.get("receipt") or {}
        sp, k, side, line = e.get("sport") or "", e.get("k") or "", e.get("side") or f.get("side"), e.get("line", f.get("line"))
        mkt = r["mkt"]
        hit, n = f.get("hit"), f.get("n")
        adj = propprior.adjust(sp, k, side, {"hit": round(hit * n), "n": n}) if isinstance(hit, (int, float)) and n else None
        sedge = rc.get("supportedEdge", e.get("sedge"))
        edge = e.get("edge") if e.get("edge") is not None else rc.get("rawEdge")
        out.append({**r, "sp": sp, "k": k, "side": side, "line": line, "edge": edge, "sedge": sedge,
                    "edgeMkt": None if adj is None or mkt is None else round((adj["rate"] - mkt) * 100, 1),
                    "l10": None if adj is None else hit, "conf": e.get("conf")})
        x = out[-1]
        # the ranking edge since msg-18 (market.js supported): never more than the player's own record beats the price
        x["agreed"] = (None if edge is None or sedge is None else
                       sedge if x["edgeMkt"] is None or edge <= 0 or x["edgeMkt"] >= edge else
                       round(max(0, x["edgeMkt"]) * (sedge / edge)))
    return sorted(out, key=lambda r: r["t"])


def units(g):
    paid = [(r, RS.dec(r["price"], r["mkt"])) for r in g]
    paid = [(r, d) for r, d in paid if d]
    u = sum((d - 1) if r["result"] == "won" else -1 for r, d in paid)
    return {"n": len(g), "won": sum(1 for r in g if r["result"] == "won"), "staked": len(paid), "units": round(u, 2),
            "roi": round(u / len(paid), 4) if paid else None,
            "said": round(sum(r["ours"] or 0 for r in g) / len(g), 4) if g else None,
            "market": (round(sum(r["mkt"] for r in g if r["mkt"] is not None) / max(1, sum(1 for r in g if r["mkt"] is not None)), 4)
                       if any(r["mkt"] is not None for r in g) else None)}


def bucket(v, cuts):
    if v is None:
        return "not known"
    for lo, hi, name in cuts:
        if lo <= v < hi:
            return name
    return cuts[-1][2]


SEDGE = [(-1e9, 5, "under 5"), (5, 10, "5 to 9"), (10, 15, "10 to 14"), (15, 1e9, "15 and over")]
AGREE = [(-1e9, 0, "record below the price"), (0, 5, "record 0 to 5 points above"), (5, 1e9, "record 5+ points above")]

GROUPS = {
    "Prop type": lambda r: f"{r['sport']} · {r['market']}",
    "Sport": lambda r: r["sport"],
    "Side": lambda r: r["side"] or "–",
    "Line": lambda r: "0.5" if r["line"] == .5 else "1.5" if r["line"] == 1.5 else "2.5 and over",
    "Side and line": lambda r: f"{r['side']}, {'line 0.5' if r['line'] == .5 else 'line above 0.5'}",
    "Supported edge (points)": lambda r: bucket(r["sedge"], SEDGE),
    "Own record against the price (edge vs market)": lambda r: bucket(r["edgeMkt"], AGREE),
}


def table(rs):
    return {name: sorted(({"group": g, **units([r for r in rs if f(r) == g])} for g in {f(r) for r in rs}), key=lambda x: x["units"])
            for name, f in GROUPS.items()}


# the rules, fixed before the split is looked at; each keeps the picks for which it returns True
FILTERS = {
    "all picks (today)": lambda r, bad: True,
    "own record beats the price (edge vs market > 0)": lambda r, bad: r["edgeMkt"] is not None and r["edgeMkt"] > 0,
    "supported edge 10+": lambda r, bad: (r["sedge"] or 0) >= 10,
    "no unders at 0.5": lambda r, bad: not (r["line"] == .5 and r["side"] == "under"),
    "drop prop types that lost on the older picks (n 8+)": lambda r, bad: r["type"] not in bad,
    "own record beats the price, and supported edge 5+": lambda r, bad: r["edgeMkt"] is not None and r["edgeMkt"] > 0 and (r["sedge"] or 0) >= 5,
}
MIN_KEEP = .4
# written after the first run had been read, so their newer-pick numbers are not an untouched test: reported apart
AFTER = {
    "agreed edge > 0 (the ranking edge since this change)": lambda r, bad: (r["agreed"] or 0) > 0,
    "agreed edge > 0, and NHL goals not ranked": lambda r, bad: (r["agreed"] or 0) > 0 and r["type"] != "nhl:goals",
}


def test_filters(rs):
    cut = int(len(rs) * (1 - HELD))
    old, new = rs[:cut], rs[cut:]
    by = {}
    for r in old:
        by.setdefault(r["type"], []).append(r)
    bad = {t for t, g in by.items() if len(g) >= 8 and units(g)["units"] < 0}
    res = []
    for name, f in FILTERS.items():
        ko, kn = [r for r in old if f(r, bad)], [r for r in new if f(r, bad)]
        res.append({"rule": name, "old": units(ko), "new": units(kn), "keptOld": len(ko) / len(old) if old else 0})
    ok = [x for x in res if x["keptOld"] >= MIN_KEEP and x["old"]["roi"] is not None]
    chosen = max(ok, key=lambda x: x["old"]["roi"]) if ok else res[0]
    base = res[0]
    helps = chosen is not base and chosen["new"]["roi"] is not None and base["new"]["roi"] is not None and chosen["new"]["roi"] > base["new"]["roi"] and chosen["new"]["units"] > base["new"]["units"]
    after = [{"rule": name, "old": units([r for r in old if f(r, bad)]), "new": units([r for r in new if f(r, bad)]), "all": units([r for r in rs if f(r, bad)])}
             for name, f in AFTER.items()]
    return {"split": {"old": len(old), "new": len(new), "oldTo": old[-1]["t"] if old else None, "newFrom": new[0]["t"] if new else None},
            "badTypes": sorted(bad), "rules": res, "chosen": chosen["rule"], "helpsHeldOut": bool(helps), "after": after}


TOP = 10
SCORES = {
    # what the board ranked by before msg-18: the supported edge (market.js supported(), confidence cuts only)
    "before: supported edge": lambda r: r["sedge"],
    # since msg-18: the same edge, never more than the player's own record beats the price, and unranked types at 0
    "after: agreed edge": lambda r: 0 if r["type"] in UNRANKED else r["agreed"],
}


def top_daily(rs, n=TOP, since=None):
    """Each game day's top n plays by each score (positive scores only, ties by start time), then their hit rate and
    units. Days are split like the picks: the older 60% of days and the newer 40%; since (epoch) adds the days from
    that time on, which no rule here has seen."""
    days = {}
    for r in rs:
        days.setdefault(RS._day(r["t"]), []).append(r)
    order = sorted(days)
    cut = int(round(len(order) * (1 - HELD)))
    parts = {"all days": order, "older days": order[:cut], "newer days (held out)": order[cut:]}
    if since:
        sd = RS._day(since)
        parts["from %s on (after the change)" % sd] = [d for d in order if d >= sd]
    out = {"n": n, "days": {d: len(days[d]) for d in order}, "parts": []}
    for name, ds in parts.items():
        row = {"part": name, "days": len(ds), "pool": sum(len(days[d]) for d in ds)}
        picks = {}
        for sc, f in SCORES.items():
            got = []
            for d in ds:
                xs = sorted((r for r in days[d] if (f(r) or 0) > 0), key=lambda r: (-f(r), r["t"]))
                got += xs[:n]
            row[sc] = units(got)
            picks[sc] = {r["key"] for r in got}
        a, b = picks.values()
        row["same"] = len(a & b)
        out["parts"].append(row)
    return out


def fmt_u(x):
    return "–" if x is None else f"{x:+.2f}u"


def pc(x):
    return "–" if x is None else f"{x * 100:.1f}%"


def markdown(R):
    o = R["overall"]
    L = ["# Player props record: where the units go", "",
         f"Graded props (hits and misses), {o['n']} picks, {o['won']} won, {fmt_u(o['units'])} on {o['staked']} staked "
         f"(ROI {pc(o['roi'])}). We said {pc(o['said'])} on average; the market said {pc(o['market'])}; {pc(o['won'] / o['n'] if o['n'] else None)} won.",
         "", "1 unit a pick at the saved price, else at the market's no-vig chance (the Track record's own arithmetic).", ""]
    for name, rows_ in R["tables"].items():
        L += [f"## {name}", "", "| Group | n | Won | Said | Market | Units | ROI |", "|---|---:|---:|---:|---:|---:|---:|"]
        L += [f"| {x['group']} | {x['n']} | {x['won']} | {pc(x['said'])} | {pc(x['market'])} | {fmt_u(x['units'])} | {pc(x['roi'])} |" for x in rows_]
        L.append("")
    F = R["filters"]
    L += ["## Filters on held-out picks", "",
          f"Older {F['split']['old']} picks choose the rule (best ROI keeping at least {int(MIN_KEEP * 100)}% of them); the newer {F['split']['new']} only report it.",
          f"Prop types that lost on the older picks (n 8+): {', '.join(F['badTypes']) or 'none'}.", "",
          "| Rule | Older: kept | units | ROI | Newer: kept | units | ROI |", "|---|---:|---:|---:|---:|---:|---:|"]
    L += [f"| {x['rule']}{' (chosen)' if x['rule'] == F['chosen'] else ''} | {x['old']['n']} | {fmt_u(x['old']['units'])} | {pc(x['old']['roi'])} | {x['new']['n']} | {fmt_u(x['new']['units'])} | {pc(x['new']['roi'])} |" for x in F["rules"]]
    L += ["", f"Chosen on the older picks: **{F['chosen']}**. On the newer picks it {'beat' if F['helpsHeldOut'] else 'did not beat'} keeping every pick."]
    if F.get("after"):
        L += ["", "Written after the first run was read (so the newer picks were already seen; a guide, not a clean test):", "",
              "| Rule | Older: kept | units | ROI | Newer: kept | units | ROI | All: kept | units |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|"]
        L += [f"| {x['rule']} | {x['old']['n']} | {fmt_u(x['old']['units'])} | {pc(x['old']['roi'])} | {x['new']['n']} | {fmt_u(x['new']['units'])} | {pc(x['new']['roi'])} | {x['all']['n']} | {fmt_u(x['all']['units'])} |" for x in F["after"]]
    H = R.get("thresholds")
    if H:
        hr = lambda u: pc(u["won"] / u["n"]) if u["n"] else "–"
        L += ["", f"## Last {H['days']} days: old rules against new (msg-21)", "",
              f"{H['picks']} graded props in the window. Minimum edge per market: " + ", ".join(f"{k} {v}" for k, v in H["table"].items()) + ".", "",
              "| Rule | Picks | Won | Hit rate | Units | ROI |", "|---|---:|---:|---:|---:|---:|"]
        L += [f"| {x['rule']} | {x['n']} | {x['won']} | {hr(x)} | {fmt_u(x['units'])} | {pc(x['roi'])} |" for x in H["rows"]]
        O = H["heldOut"]
        L += ["", f"Held out: minimums fitted on the older {O['older']} picks only (" + ", ".join(f"{k} {v}" for k, v in H["tableOlder"].items()) +
              f"), then applied to the newer {O['newer']}:", "", "| Rule | Picks | Won | Hit rate | Units | ROI |", "|---|---:|---:|---:|---:|---:|"]
        L += [f"| {x['rule']} | {x['n']} | {x['won']} | {hr(x)} | {fmt_u(x['units'])} | {pc(x['roi'])} |" for x in O["rows"]]
    C = R.get("calibration")
    if C:
        L += ["", "## Said against won: NHL at a 0.5 line and the rest", "",
              "| Group | Range | n | Said | Won |", "|---|---|---:|---:|---:|"]
        for name, c in C.items():
            u = c["units"]
            L.append(f"| {name} (all) | | {u['n']} | {pc(u['said'])} | {pc(u['won'] / u['n'] if u['n'] else None)} |")
            L += [f"| {name} | {b['label']} | {b['n']} | {pc(b['said'])} | {pc(b['won'] / b['n']) if b['n'] >= RS.CAL_MIN else 'under 10 picks'} |" for b in c["buckets"] if b["n"]]
    T = R.get("top")
    if T:
        L += ["", f"## Top {T['n']} daily plays: the edge score before and after", "",
              "Each game day's top plays among the graded props, ranked by each score (positive scores only). "
              "Graded props per day: " + ", ".join(f"{d} {k}" for d, k in T["days"].items()) + ".", "",
              "| Part | Days | Before: picks | won | hit rate | units | After: picks | won | hit rate | units | In both |",
              "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|"]
        for x in T["parts"]:
            b, a = x["before: supported edge"], x["after: agreed edge"]
            hr = lambda u: pc(u["won"] / u["n"]) if u["n"] else "–"
            L.append(f"| {x['part']} | {x['days']} | {b['n']} | {b['won']} | {hr(b)} | {fmt_u(b['units'])} | {a['n']} | {a['won']} | {hr(a)} | {fmt_u(a['units'])} | {x['same']} |")
    return "\n".join(L) + "\n"


def calib(rs, now):
    """Said against won (the Track record's reliability buckets) for NHL props at a 0.5 line and every other prop: the
    evidence behind market.js MIN_EDGE (tools/prop_min_edge.py)."""
    half = lambda r: r["sp"] == "nhl" and r["line"] == .5
    return {name: {"units": units(g), "buckets": RS.reliability(g, now)}
            for name, g in (("NHL, line 0.5", [r for r in rs if half(r)]), ("every other prop", [r for r in rs if not half(r)]))}


def thresholds(rs, now, days=30):
    """msg-21: the graded props of the last `days` days under the old and the new rules, on the same picks.
    old: recommended as published (the supported edge saved with the pick above 0). new: that, and today's rules
    replayed from the saved readings: NHL goals unranked, the agreed edge above 0, and the raw edge at or above its
    market's minimum (tools/prop_min_edge.py). Held out: the minimums fitted on the older 60% of all graded picks only,
    applied to the newer 40%. The sample-size and absence cuts need each player's game log, which the record doesn't keep."""
    import prop_min_edge as PM
    win = [r for r in rs if r["t"] >= now - days * 86400]
    T = PM.table(rs, now)
    old_ok = lambda r: (r["sedge"] or 0) > 0
    new_ok = lambda T_: lambda r: old_ok(r) and r["type"] not in UNRANKED and (r["agreed"] or 0) > 0 and (r["edge"] or 0) >= PM.lookup(T_, r["sp"], r["k"], r["line"])[1]
    cut = int(len(rs) * (1 - HELD))
    older, newer = rs[:cut], rs[cut:]
    T_old = PM.table(older, now)
    return {"days": days, "picks": len(win), "table": {k: v["min"] for k, v in T.items()}, "tableOlder": {k: v["min"] for k, v in T_old.items()},
            "rows": [{"rule": "every graded prop (what the record counts)", **units(win)},
                     {"rule": "old: recommended as published (supported edge > 0)", **units([r for r in win if old_ok(r)])},
                     {"rule": "new: also NHL goals unranked, agreed edge > 0, Edge at or above the market's minimum", **units([r for r in win if new_ok(T)(r)])}],
            "heldOut": {"older": len(older), "newer": len(newer),
                        "rows": [{"rule": "every graded prop", **units(newer)}, {"rule": "old", **units([r for r in newer if old_ok(r)])},
                                 {"rule": "new, minimums from the older picks only", **units([r for r in newer if new_ok(T_old)(r)])}]}}


def run(E, now=None, since=None):
    now = now or time.time()
    rs = rows(E, now)
    return {"now": int(now), "overall": units(rs), "tables": table(rs), "filters": test_filters(rs), "top": top_daily(rs, TOP, since),
            "calibration": calib(rs, now), "thresholds": thresholds(rs, now)}


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--props", required=True)
    a.add_argument("--out")
    a.add_argument("--now", type=float)
    a.add_argument("--since", type=float, help="epoch: also report the days from then on (the edge score's release)")
    x = a.parse_args()
    R = run(entries(x.props), x.now, x.since)
    md = markdown(R)
    if x.out:
        os.makedirs(x.out, exist_ok=True)
        open(os.path.join(x.out, "props-record.md"), "w").write(md)
        json.dump(R, open(os.path.join(x.out, "props-record.json"), "w"), indent=1)
        # the old-against-new summary alone, for /api/stats/props "backtest" (aggregates only, no picks)
        json.dump({"generated": time.strftime("%Y-%m-%d", time.gmtime(R["now"])), **R["thresholds"]},
                  open(os.path.join(x.out, "props-thresholds-latest.json"), "w"), indent=1, ensure_ascii=False)
    sys.stdout.write(md)
