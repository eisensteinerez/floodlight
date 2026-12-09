"""Floodlight · the track record in chart-ready shape: /api/record/stats.

One answer the Predictions, Home and Lab pages can chart without re-deriving anything: hit rate by confidence tag, by
sport and by prop type, a reliability table, a units-over-time series and the closing-line and market comparison.
Real graded picks only (record.py match forecasts and propbook.py player props); test picks never count.

The arithmetic is Pick history's (history.js stats, recordmath.js), so the page and this endpoint agree:
- graded: a hit or a miss whose start has passed. A push, void or unknown result is counted apart, never as a hit.
- hit rate and its 95% range: Wilson, as recordmath.wilson.
- said: the average chance we gave the graded picks; gap = hit rate minus said, in points (negative: too confident).
- units: 1 unit a pick, paid at the book's saved price, else at the market's no-vig chance (recordmath.dec). Picks
  with neither are not staked; `staked` says how many are.
- closing line: did the market's chance for our side rise between publication and the lock (props: propbook.clv;
  matches: the first reading's market against the locked one, same pick, a move of half a point or more).
- model against market, on graded picks that saved both chances: Brier and log loss of each, for the side we picked.
Sample sizes travel with every figure. Under 25 graded picks a group shows counts only (rate, range, units, ROI and
gap are null, `tier` "early"); 25 to 99 is "small" (show it with a limited-sample label); 100 and over is "full".
A reliability range needs 10 picks before its rate is given. Nothing is estimated beyond the graded picks."""
import datetime as dt
import math

VERSION = "record-stats-1"
EARLY, FULL, CAL_MIN = 25, 100, 10
ET = dt.timezone(dt.timedelta(hours=-5))   # the day a game belongs to, as propbook.game_day (fixed offset is enough for a date)
LG = {"nfl": "NFL", "fbs": "College football", "fcs": "College football (FCS)", "ufl": "UFL"}
PROP_SPORT = {"nba": "NBA", "wnba": "WNBA", "nfl": "NFL", "nhl": "NHL", "mlb": "MLB", "soccer": "Soccer"}
CONF_ORDER = ["Strong", "High", "Lean", "Medium", "Toss-up", "Low"]
CAL = [(0, 50, "Under 50%"), (50, 60, "50–59%"), (60, 70, "60–69%"), (70, 80, "70–79%"), (80, 90, "80–89%"), (90, 101, "90%+")]
EPS = 1e-6


def line_bucket(line):
    """The line's bucket for per-market figures: 0.5, 1.5, 2.5–4.5, 5.5–9.5, 10–19.5, 20+ (None when unknown)."""
    if not isinstance(line, (int, float)) or isinstance(line, bool):
        return None
    return "0.5" if line <= .5 else "1.5" if line <= 1.5 else "2.5–4.5" if line <= 4.5 else "5.5–9.5" if line <= 9.5 else "10–19.5" if line < 20 else "20+"


def tier(n):
    return "early" if n < EARLY else "small" if n < FULL else "full"


def wilson(k, n, z=1.96):
    if not n:
        return None
    p, z2 = k / n, z * z
    d = 1 + z2 / n
    c = (p + z2 / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / d
    return [max(0.0, c - h), min(1.0, c + h)]


def dec(price, mkt):
    """Decimal odds a pick is paid at: the book's price when saved, else the market's no-vig chance (recordmath.dec)."""
    if isinstance(price, (int, float)) and not isinstance(price, bool) and price != 0:
        return 1 + price / 100 if price > 0 else 1 + 100 / -price
    if isinstance(mkt, (int, float)) and 0.02 < mkt < 0.98:
        return 1 / mkt
    return None


def _num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def _day(t):
    return dt.datetime.fromtimestamp(t, dt.timezone.utc).astimezone(ET).date().isoformat()


def _conf(c):
    """The confidence tag as Pick history groups it: first letter upper case ("lean" and "Lean" are one tag)."""
    c = str(c or "")
    return c[:1].upper() + c[1:]


def from_match(e):
    mk = e.get("market") if isinstance(e.get("market"), dict) else {}
    pick = e.get("pick")
    m = _num(mk.get(pick))
    first = e.get("first") or (e.get("readings") or [None])[0] or {}
    fm = first.get("market") if isinstance(first.get("market"), dict) else {}
    m0 = _num(fm.get(pick))
    same = first.get("pick") == pick
    beat = (m > m0) if (m is not None and m0 is not None and same and abs(m - m0) >= 0.005) else None
    move = (m - m0) * 100 if (m is not None and m0 is not None and same) else None
    sport = "Soccer" if e.get("sport") == "soccer" else LG.get(e.get("lg"), "Football")
    return {"kind": "match", "key": e.get("key"), "t": _num(e.get("ko")), "sport": sport, "type": None, "typeLabel": None,
            "market": "Match result (1X2)" if e.get("sport") == "soccer" else "Moneyline",
            "conf": _conf(e.get("conf")), "ours": _num(e.get("top")), "mkt": m, "price": None, "result": e.get("result"),
            "clv": beat, "move": move}


def from_prop(e):
    sp = e.get("sport") or ""
    first, close, state = e.get("first") or {}, e.get("close") or {}, e.get("state")
    clv = e.get("clv") or {}
    open_ = state in ("published", "locked")
    move = None
    if not open_ and first and close and first.get("line") == close.get("line") and _num(first.get("market")) is not None and _num(close.get("market")) is not None:
        side = e.get("side")
        ma = first["market"] if first.get("side") == side else 1 - first["market"]
        mb = close["market"] if close.get("side") == side else 1 - close["market"]
        move = (mb - ma) * 100
    return {"kind": "prop", "key": e.get("key"), "t": _num(e.get("start")), "sport": PROP_SPORT.get(sp, sp.upper()),
            "type": f"{sp}:{e.get('k')}", "typeLabel": f"{PROP_SPORT.get(sp, sp.upper())} · {e.get('label') or e.get('k')}",
            "market": e.get("label") or e.get("k") or "Prop",
            "conf": _conf(e.get("conf")), "ours": _num(e.get("ours")), "mkt": _num(e.get("market")), "price": _num(first.get("price")),
            "result": e.get("result"), "clv": None if open_ else clv.get("beat"), "move": move, "side": e.get("side") or first.get("side"),
            "line": _num(e.get("line", first.get("line"))), "rec": e.get("rec")}


def _graded(r, now):
    return r["result"] in ("won", "lost") and r["t"] is not None and r["t"] <= now


def _ll(p, y):
    p = min(1 - EPS, max(EPS, p))
    return -math.log(p if y else 1 - p)


def stats(rs, now, key=None, label=None):
    """One group's figures, with its sample sizes. Rates, ranges, units, ROI and the gap are null under 25 graded."""
    over = [r for r in rs if r["t"] is not None and r["t"] <= now]
    g = [r for r in rs if _graded(r, now)]
    n, won = len(g), sum(1 for r in g if r["result"] == "won")
    said = sum(r["ours"] or 0 for r in g) / n if n else None
    paid = [(r, dec(r["price"], r["mkt"])) for r in g]
    paid = [(r, d) for r, d in paid if d]
    units = sum((d - 1) if r["result"] == "won" else -1 for r, d in paid)
    both = [r for r in g if r["ours"] is not None and r["mkt"] is not None]
    ys = [1 if r["result"] == "won" else 0 for r in both]
    cl = [r for r in rs if r["clv"] is not None]
    mv = [r["move"] for r in over if r["move"] is not None]
    shown = n >= EARLY
    rate = won / n if n else None
    out = {"n": n, "won": won, "lost": n - won,
           "push": sum(1 for r in over if r["result"] == "push"), "void": sum(1 for r in over if r["result"] == "void"),
           "tier": tier(n), "rate": rate if shown else None, "ci": wilson(won, n) if shown else None,
           "said": said if shown else None, "gap": (rate - said) * 100 if shown and said is not None else None,
           "staked": len(paid), "stakedWon": sum(1 for r, _ in paid if r["result"] == "won"),
           "units": units if shown and paid else None, "roi": units / len(paid) if shown and paid else None,
           "vsMarket": {"n": len(both),
                        "modelBrier": sum((r["ours"] - y) ** 2 for r, y in zip(both, ys)) / len(both) if both else None,
                        "marketBrier": sum((r["mkt"] - y) ** 2 for r, y in zip(both, ys)) / len(both) if both else None,
                        "modelLogLoss": sum(_ll(r["ours"], y) for r, y in zip(both, ys)) / len(both) if both else None,
                        "marketLogLoss": sum(_ll(r["mkt"], y) for r, y in zip(both, ys)) / len(both) if both else None},
           "clv": {"n": len(cl), "beat": sum(1 for r in cl if r["clv"]), "rate": sum(1 for r in cl if r["clv"]) / len(cl) if cl else None,
                   "moveN": len(mv), "move": sum(mv) / len(mv) if mv else None}}
    if key is not None:
        out = {"key": key, "label": label or key, **out}
    return out


def _groups(rs, now, keyf, labelf=None, order=None):
    m = {}
    for r in rs:
        k = keyf(r)
        if k:
            m.setdefault(k, []).append(r)
    out = [stats(xs, now, k, labelf(xs[0]) if labelf else k) for k, xs in m.items()]
    out = [x for x in out if x["n"] or x["clv"]["n"]]
    if order:
        out.sort(key=lambda x: (order.index(x["key"]) if x["key"] in order else len(order), -x["n"]))
    else:
        out.sort(key=lambda x: -x["n"])
    return out


def reliability(rs, now):
    g = [r for r in rs if _graded(r, now) and r["ours"] is not None]
    out = []
    for lo, hi, label in CAL:
        xs = [r for r in g if lo <= r["ours"] * 100 < hi]
        n, won = len(xs), sum(1 for r in xs if r["result"] == "won")
        ok = n >= CAL_MIN
        out.append({"label": label, "lo": lo / 100, "hi": min(hi, 100) / 100, "n": n, "won": won,
                    "said": sum(r["ours"] for r in xs) / n if n else None, "rate": won / n if ok else None,
                    "ci": wilson(won, n) if ok else None, "few": not ok})
    return out


def units_series(rs, now):
    """Units by the day the games were played (Eastern), with running totals. Priced graded picks only, 1 unit each."""
    days = {}
    for r in sorted((r for r in rs if _graded(r, now)), key=lambda r: r["t"]):
        d = days.setdefault(_day(r["t"]), {"n": 0, "won": 0, "staked": 0, "units": 0.0})
        d["n"] += 1
        d["won"] += r["result"] == "won"
        x = dec(r["price"], r["mkt"])
        if x:
            d["staked"] += 1
            d["units"] += (x - 1) if r["result"] == "won" else -1
    pts, cn, cw, cs, cu = [], 0, 0, 0, 0.0
    for day in sorted(days):
        d = days[day]
        cn, cw, cs, cu = cn + d["n"], cw + d["won"], cs + d["staked"], cu + d["units"]
        pts.append({"date": day, "n": d["n"], "won": d["won"], "staked": d["staked"], "units": round(d["units"], 4),
                    "cumN": cn, "cumWon": cw, "cumStaked": cs, "cumUnits": round(cu, 4)})
    return pts


def build(matches, props, now, days=0, kind="all"):
    rows = [from_match(e) for e in matches or [] if not e.get("test")] + [from_prop(e) for e in props or [] if not e.get("test")]
    since = now - days * 86400 if days else None
    rows = [r for r in rows if r["t"] is not None and (since is None or r["t"] >= since) and (kind == "all" or r["kind"] == kind)]
    props_only = [r for r in rows if r["kind"] == "prop"]
    return {
        "version": VERSION, "now": int(now), "window": {"days": days, "from": int(since) if since else None, "kind": kind},
        "tiers": {"early": EARLY, "full": FULL, "reliabilityMin": CAL_MIN},
        "basis": "Graded picks only (hits and misses whose start has passed). Units: 1 unit a pick at the book's saved price, "
                 "else at the market's no-vig chance; picks with neither are not staked. Rates, ranges, units, ROI and the gap "
                 "are null under 25 graded picks.",
        "totals": stats(rows, now),
        "byKind": _groups(rows, now, lambda r: r["kind"], lambda r: "Match forecasts" if r["kind"] == "match" else "Player props", ["match", "prop"]),
        "byConfidence": _groups(rows, now, lambda r: r["conf"], order=CONF_ORDER),
        "bySport": _groups(rows, now, lambda r: r["sport"]),
        "byPropType": _groups(props_only, now, lambda r: r["type"], lambda r: r["typeLabel"]),
        "reliability": reliability(rows, now),
        "unitsOverTime": units_series(rows, now),
    }


def _rel_group(rs, now, key, label):
    g = [r for r in rs if _graded(r, now) and r["ours"] is not None]
    s = stats(rs, now)
    return {"key": key, "label": label, "n": s["n"], "tier": s["tier"], "said": s["said"], "rate": s["rate"], "ci": s["ci"], "gap": s["gap"],
            "reliability": reliability(rs, now), "vsMarket": s["vsMarket"], "clv": s["clv"], "rated": len(g)}


def calibration(matches, props, now, days=0):
    """/api/stats/calibration's live half: reliability (said against happened, six ranges with n) and the Brier and
    log loss of our chance and the market's, for all picks, each kind, each sport, each prop type and each sport and market."""
    rows = [from_match(e) for e in matches or [] if not e.get("test")] + [from_prop(e) for e in props or [] if not e.get("test")]
    since = now - days * 86400 if days else None
    rows = [r for r in rows if r["t"] is not None and (since is None or r["t"] >= since)]

    def by(keyf, labelf, xs):
        m = {}
        for r in xs:
            k = keyf(r)
            if k:
                m.setdefault(k, []).append(r)
        out = [_rel_group(v, now, k, labelf(v[0])) for k, v in m.items()]
        return sorted([x for x in out if x["n"]], key=lambda x: -x["n"])
    return {"all": _rel_group(rows, now, "all", "All picks"),
            "byKind": by(lambda r: r["kind"], lambda r: "Match forecasts" if r["kind"] == "match" else "Player props", rows),
            "bySport": by(lambda r: r["sport"], lambda r: r["sport"], rows),
            "byPropType": by(lambda r: r["type"], lambda r: r["typeLabel"], [r for r in rows if r["kind"] == "prop"]),
            # one group per sport and market (Soccer · Match result, NBA · Moneyline, NHL · Goals ...): the calibration chart's series
            "bySportMarket": by(lambda r: f"{r['kind']}:{r['sport']}:{r['market']}", lambda r: f"{r['sport']} · {r['market']}", rows)}


# prop types the board does not rank, and why (the same list as market.js UNRANKED; tests/test_prop_types.py checks)
UNRANKED = {"nhl:goals": "NHL goal props lost money on our graded record (14 picks, 6 won, −5.6 units), so they are not ranked"}


def _type_row(rs, now, key, label):
    s = stats(rs, now, key, label)
    g = [r for r in rs if _graded(r, now) and r["mkt"] is not None]
    mkt = sum(r["mkt"] for r in g) / len(g) if g else None
    shown = s["n"] >= EARLY
    s.update(marketSaid=mkt if shown else None, marketN=len(g),
             # how far the hit rate beat (or missed) the market's own chance on the same picks, in points
             vsMarketPts=(s["rate"] - sum(r["mkt"] for r in g) / len(g)) * 100 if shown and g and s["rate"] is not None else None)
    s.pop("clv", None)
    return s


def prop_types(props, now, days=0, sport=None):
    """/api/stats/props: how each prop type has done on the graded record (Lab and Predictions show it beside a prop).
    One row per sport and stat with the Track record's own arithmetic (stats(): n, won, lost, rate and its 95% range,
    units at the saved price, ROI; rates and units null under 25 graded), the market's average chance on the same picks,
    and over and under apart. ranked: false when the board leaves the type out (UNRANKED), with why."""
    rows = [from_prop(e) for e in props or [] if not e.get("test")]
    since = now - days * 86400 if days else None
    rows = [r for r in rows if r["t"] is not None and (since is None or r["t"] >= since)]
    if sport:
        rows = [r for r in rows if r["type"].split(":")[0] == sport]
    m = {}
    for r in rows:
        m.setdefault(r["type"], []).append(r)
    out = []
    for k, xs in m.items():
        row = _type_row(xs, now, k, xs[0]["typeLabel"])
        if not row["n"]:
            continue
        sp, _, stat = k.partition(":")
        row.update(sport=sp, stat=stat, ranked=k not in UNRANKED, why=UNRANKED.get(k),
                   sides=[_type_row([r for r in xs if r["side"] == sd], now, sd, sd.capitalize()) for sd in ("over", "under")])
        row["sides"] = [x for x in row["sides"] if x["n"]]
        out.append(row)
    out.sort(key=lambda x: -x["n"])
    return {"version": "prop-types-2", "now": int(now), "window": {"days": days, "from": int(since) if since else None, "sport": sport or None},
            "tiers": {"early": EARLY, "full": FULL},
            "basis": "Graded player props only (hits and misses whose start has passed), from the props record. Units: 1 unit a pick at "
                     "the book's saved price, else at the market's no-vig chance. Rates, ranges, units, ROI and the market comparison "
                     "are null under 25 graded picks; n, won and lost are always shown.",
            "totals": _type_row(rows, now, "all", "All player props"), "types": out, "markets": prop_markets(rows, now),
            "smallSample": SMALL_MARKET, "minEdge": _min_edge_meta()}


SMALL_MARKET = 30
_MIN = {"mtime": None, "t": None}


def _min_edge_table():
    """model/params/prop_min_edge.json's markets (tools/prop_min_edge.py), the same table as market.js MIN_EDGE."""
    import os
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "model", "params", "prop_min_edge.json")
    try:
        mt = os.path.getmtime(path)
        if _MIN["mtime"] != mt:
            import json
            _MIN.update(mtime=mt, t=json.load(open(path)))
    except (OSError, ValueError):
        _MIN.update(mtime=None, t=None)
    return _MIN["t"] or {}


def _min_edge_meta():
    t = _min_edge_table()
    return {"generated": t.get("generated"), "graded": t.get("graded"), "rule": t.get("rule")} if t else None


def min_edge_for(sport, k, line):
    T = _min_edge_table().get("markets") or {}
    b = line_bucket(line)
    for key in (f"{sport}:{k}:{b}", f"{sport}:{b}", sport, "all"):
        if key in T:
            return key, T[key].get("min", 0)
    return None, 0


def _plain(rs, now):
    """n, won, lost, hit rate, units and ROI with no hiding: for per-market rows, which carry smallSample instead."""
    g = [r for r in rs if _graded(r, now)]
    n, won = len(g), sum(1 for r in g if r["result"] == "won")
    paid = [(r, dec(r["price"], r["mkt"])) for r in g]
    paid = [(r, d) for r, d in paid if d]
    units = sum((d - 1) if r["result"] == "won" else -1 for r, d in paid)
    mk = [r["mkt"] for r in g if r["mkt"] is not None]
    return {"n": n, "won": won, "lost": n - won, "rate": won / n if n else None, "ci": wilson(won, n) if n else None,
            "staked": len(paid), "units": round(units, 4) if paid else None, "roi": units / len(paid) if paid else None,
            "said": sum(r["ours"] or 0 for r in g) / n if n else None, "marketSaid": sum(mk) / len(mk) if mk else None,
            "smallSample": n < SMALL_MARKET}


def prop_markets(rows, now):
    """One row per sport, stat and line bucket (NHL Shots on goal 0.5, NBA Points 20+): hit rate, units and n, flagged
    smallSample under 30 graded; the market's minimum edge (market.js MIN_EDGE) and how its recommended picks did (rec:
    the props that cleared it when they were published; only props published since the minimums exist carry it)."""
    m = {}
    for r in rows:
        b = line_bucket(r.get("line"))
        if b:
            m.setdefault((r["type"], b), []).append(r)
    out = []
    for (t, b), xs in m.items():
        row = _plain(xs, now)
        if not row["n"]:
            continue
        sp, _, stat = t.partition(":")
        mkey, mn = min_edge_for(sp, stat, xs[0].get("line"))
        rec = [r for r in xs if r.get("rec") is True]
        out.append({"key": f"{t}:{b}", "sport": sp, "stat": stat, "line": b, "label": f"{xs[0]['typeLabel']} {b}", **row,
                    "minEdge": mn, "minEdgeFrom": mkey, "ranked": t not in UNRANKED,
                    "recommended": _plain(rec, now) if any(r.get("rec") is not None for r in xs) else None})
    out.sort(key=lambda x: (-x["n"], x["key"]))
    return out

