#!/usr/bin/env python3
"""Past results from ESPN's public scoreboards (the source the site already reads), for the held-out backtest
(tools/heldout_v2.mjs). Writes one JSON file per group to --out (default history/):

  cbb.json     men's college basketball (all of Division I), with the AP rank each team carried into the game
  nba.json     NBA regular season
  soccer.json  Premier League, LaLiga, Bundesliga, Serie A and Ligue 1

Every game is { date, lg, id, home, away, hs, as, neutral, rankH, rankA, market } where market is the
bookmaker's no-vig chance (home for basketball, { home, draw, away } for soccer) when ESPN still lists the moneyline
for that game, else null. Nothing is filled in: a game ESPN has no score or odds for is left out or left null.

The cloud sessions' proxy blocks ESPN, so this runs in GitHub Actions (.github/workflows/history.yml) and the files
come back as a build artifact. Run locally: python3 tools/fetch_history.py --out history
"""
import argparse
import datetime as dt
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ESPN = "https://site.api.espn.com/apis/site/v2/sports"
UA = {"User-Agent": "floodlight-backtest/1.0"}

SEASONS = {
    "cbb": [("2025-11-03", "2026-04-06"), ("2026-11-02", "2026-12-07")],
    "nba": [("2025-10-21", "2026-04-12"), ("2026-10-20", "2026-12-07")],
    "soccer": [("2024-08-15", "2025-05-31"), ("2025-08-08", "2026-05-31"), ("2026-08-14", "2026-12-07")],
}
SOCCER = ["eng.1", "esp.1", "ger.1", "ita.1", "fra.1"]
SAMPLE = {"cbb": [], "nba": [], "soccer": []}   # a few raw odds blocks, printed so the log shows what ESPN keeps


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001 - a day that fails is reported and skipped, never invented
            if i == tries - 1:
                print(f"  failed {url}: {e}", file=sys.stderr)
                return None
            time.sleep(2 * (i + 1))


def american(v):
    if v is None:
        return None
    s = str(v).strip().upper()
    if s in ("EVEN", "EV", "PK"):
        return 100.0
    try:
        x = float(s.replace("+", ""))
    except ValueError:
        return None
    return x if abs(x) >= 100 else None


def p_of(a):
    return None if a is None else (100 / (a + 100) if a > 0 else -a / (-a + 100))


def moneylines(odds):
    """(home, draw, away) American prices from ESPN's odds block, closing line when there is one."""
    for o in odds or []:
        if not isinstance(o, dict):
            continue
        h, d, a = (o.get("homeTeamOdds") or {}).get("moneyLine"), (o.get("drawOdds") or {}).get("moneyLine"), (o.get("awayTeamOdds") or {}).get("moneyLine")
        ml = o.get("moneyline") or {}
        pick = lambda side: ((ml.get(side) or {}).get("close") or {}).get("odds") or ((ml.get(side) or {}).get("open") or {}).get("odds")
        h, d, a = american(h) or american(pick("home")), american(d) or american(pick("draw")), american(a) or american(pick("away"))
        if h and a:
            return h, d, a
    return None, None, None


def opening(odds):
    """(home, draw, away) American opening prices from ESPN's odds block (moneyline.<side>.open), or Nones. Kept
    beside the closing line so tools/model_vs_market.mjs can ask whether the close moved toward the model's side."""
    for o in odds or []:
        if not isinstance(o, dict):
            continue
        ml = o.get("moneyline") or {}
        pick = lambda side: american(((ml.get(side) or {}).get("open") or {}).get("odds"))
        h, d, a = pick("home"), pick("draw"), pick("away")
        if h and a:
            return h, d, a
    return None, None, None


def no_vig(h, d, a, three_way):
    if three_way and h and d and a:
        ps = [p_of(h), p_of(d), p_of(a)]
        return {"home": ps[0] / sum(ps), "draw": ps[1] / sum(ps), "away": ps[2] / sum(ps)}
    if not three_way and h and a:
        ph, pa = p_of(h), p_of(a)
        return ph / (ph + pa)
    return None


def rank(c):
    r = (c.get("curatedRank") or {}).get("current")
    return r if isinstance(r, int) and 1 <= r <= 25 else None


def parse(ev, lg, three_way):
    comp = (ev.get("competitions") or [{}])[0]
    if not ((comp.get("status") or {}).get("type") or {}).get("completed"):
        return None
    side = {c.get("homeAway"): c for c in comp.get("competitors") or []}
    H, A = side.get("home"), side.get("away")
    if not H or not A:
        return None
    try:
        hs, as_ = float(H.get("score")), float(A.get("score"))
    except (TypeError, ValueError):
        return None
    g = {"date": (ev.get("date") or "")[:10], "lg": lg, "id": str(ev.get("id")), "home": str((H.get("team") or {}).get("id") or H.get("id")),
         "away": str((A.get("team") or {}).get("id") or A.get("id")), "hs": hs, "as": as_, "neutral": bool(comp.get("neutralSite")),
         "rankH": rank(H), "rankA": rank(A), "market": None, "marketOpen": None,
         "abbrH": (H.get("team") or {}).get("abbreviation"), "abbrA": (A.get("team") or {}).get("abbreviation")}
    o0 = next((o for o in comp.get("odds") or [] if isinstance(o, dict)), {})
    sp = o0.get("spread")
    g["spread"] = float(sp) if isinstance(sp, (int, float)) else None    # the home side's points, as ESPN lists it
    g["details"] = o0.get("details")
    if o0 and len(SAMPLE[lg if not three_way else "soccer"]) < 3:
        SAMPLE[lg if not three_way else "soccer"].append(o0)
    h, d, a = moneylines(comp.get("odds"))
    if three_way and h and d and a:
        ps = [p_of(h), p_of(d), p_of(a)]
        s = sum(ps)
        g["market"] = {"home": ps[0] / s, "draw": ps[1] / s, "away": ps[2] / s}
    elif not three_way and h and a:
        ph, pa = p_of(h), p_of(a)
        g["market"] = ph / (ph + pa)
    g["marketOpen"] = no_vig(*opening(comp.get("odds")), three_way)
    return g


def days(a, b):
    d, e = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
    while d <= e:
        yield d
        d += dt.timedelta(days=1)


def months(a, b):
    d, e = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
    while d <= e:
        nxt = (d.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
        yield d, min(e, nxt - dt.timedelta(days=1))
        d = nxt


def fetch_basketball(key, path, extra=""):
    out, seen = [], set()
    for a, b in SEASONS[key]:
        for d in days(a, b):
            j = get(f"{ESPN}/basketball/{path}/scoreboard?dates={d:%Y%m%d}&limit=500{extra}")
            for ev in (j or {}).get("events") or []:
                g = parse(ev, key, False)
                if g and g["id"] not in seen:
                    seen.add(g["id"])
                    out.append(g)
            time.sleep(.12)
        print(f"{key} {a}..{b}: {len(out)} games so far", file=sys.stderr)
    return out


def add_pickcenter(games, path, three_way=False):
    """ESPN's scoreboard drops the odds once a game is over; the game summary keeps them (pickcenter, the block
    forecaster.py reads). One request a game, a few at a time. path: 'basketball/nba', 'soccer/eng.1', ..."""
    def one(g):
        j = get(f"{ESPN}/{path if '/' in path else 'basketball/' + path}/summary?event={g['id']}", tries=2)
        pc = next((o for o in (j or {}).get("pickcenter") or [] if isinstance(o, dict)), None)
        if not pc:
            return
        sp = pc.get("spread")
        g["spread"] = float(sp) if isinstance(sp, (int, float)) else g.get("spread")
        g["details"] = pc.get("details") or g.get("details")
        h, d, a = moneylines([pc])
        if three_way and h and d and a:
            ps = [p_of(h), p_of(d), p_of(a)]
            g["market"] = {"home": ps[0] / sum(ps), "draw": ps[1] / sum(ps), "away": ps[2] / sum(ps)}
        elif not three_way and h and a:
            ph, pa = p_of(h), p_of(a)
            g["market"] = ph / (ph + pa)
        g["marketOpen"] = g.get("marketOpen") or no_vig(*opening([pc]), three_way)
    todo = [g for g in games if g["market"] is None or g.get("marketOpen") is None]
    with ThreadPoolExecutor(max_workers=12) as ex:
        for i, _ in enumerate(ex.map(one, todo)):
            if i % 1000 == 999:
                print(f"  {path}: {i + 1}/{len(todo)} summaries", file=sys.stderr)
    return games


def fetch_soccer():
    out, seen = [], set()
    for lg in SOCCER:
        for a, b in SEASONS["soccer"]:
            for m0, m1 in months(a, b):
                if m0.day != 1:
                    m0 = m0.replace(day=1)
                # ESPN takes one whole month per soccer request (date ranges are refused, as soccer.js notes)
                j = get(f"{ESPN}/soccer/{lg}/scoreboard?dates={m0:%Y%m}")
                for ev in (j or {}).get("events") or []:
                    g = parse(ev, lg, True)
                    if g and g["id"] not in seen:
                        seen.add(g["id"])
                        out.append(g)
                time.sleep(.12)
        print(f"{lg}: {len(out)} games so far", file=sys.stderr)
    for lg in SOCCER:
        add_pickcenter([g for g in out if g["lg"] == lg], f"soccer/{lg}", three_way=True)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="history")
    ap.add_argument("--only", default="soccer,nba,cbb")
    o = ap.parse_args()
    os.makedirs(o.out, exist_ok=True)
    want = set(o.only.split(","))
    stamp = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    jobs = {"cbb": lambda: add_pickcenter(fetch_basketball("cbb", "mens-college-basketball", "&groups=50"), "mens-college-basketball"),
            "nba": lambda: add_pickcenter(fetch_basketball("nba", "nba"), "nba"), "soccer": fetch_soccer}
    for k in ("soccer", "nba", "cbb"):
        fn = jobs[k]
        if k not in want:
            continue
        games = sorted(fn(), key=lambda g: (g["date"], g["id"]))
        with open(os.path.join(o.out, f"{k}.json"), "w") as f:
            json.dump({"_note": f"ESPN scoreboards, fetched {stamp} by tools/fetch_history.py. Real results; market is null where ESPN lists no moneyline.",
                       "games": games}, f)
        print(f"{k}: {len(games)} games, {sum(1 for g in games if g['market'] is not None)} with a moneyline, {sum(1 for g in games if g.get('marketOpen') is not None)} with an opening line, {sum(1 for g in games if g.get('spread') is not None)} with a spread", file=sys.stderr)
        print(f"{k} odds sample: {json.dumps(SAMPLE[k])[:1500]}", file=sys.stderr)


if __name__ == "__main__":
    main()
