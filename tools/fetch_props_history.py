#!/usr/bin/env python3
"""Player game logs for the props backtest (tools/props_heldout.mjs), from the sources the site already reads:

  nba_logs.json     ESPN NBA box scores (two seasons): minutes, points, rebounds, assists, threes, steals, blocks, starter
  nhl_logs.json     ESPN NHL box scores (two seasons): time on ice, goals, assists, points, shots on goal
  mlb_logs.json     MLB Stats API box scores (2024 and 2025 regular seasons): pitchers' strikeouts, outs, batters faced, starter
  soccer_logs.json  ESPN match summaries for the Premier League, LaLiga, Bundesliga, Serie A and Ligue 1: shots,
                    shots on target, starter

Each file is { _note, players: { "<name, lower case>": { games: [{ date, home, min, opp, starter, stats: {...} }] } } },
the shape tools/backtest.mjs reads. Nothing is filled in: a player with no number for a game has no entry for it.

Also prints what Kalshi lists as player-prop series (--probe), to see whether past posted lines exist anywhere we
already read. The cloud sessions' proxy blocks these hosts, so this runs in GitHub Actions (props-history.yml).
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
MLB = "https://statsapi.mlb.com/api/v1"
KALSHI = "https://api.elections.kalshi.com/trade-api/v2"
UA = {"User-Agent": "floodlight-backtest/1.0"}
NBA_SEASONS = [("2025-10-21", "2026-04-12"), ("2026-10-20", "2026-12-07")]
NHL_SEASONS = [("2025-10-07", "2026-04-16"), ("2026-10-07", "2026-12-07")]
SAMPLE = {}   # the first box-score labels seen per sport, printed so a parser can be checked against the real feed
MLB_SEASONS = [("2024-03-20", "2024-09-30"), ("2025-03-18", "2025-09-28")]
SOCCER = ["eng.1", "esp.1", "ger.1", "ita.1", "fra.1"]
SOCCER_SEASONS = [("2024-08-01", "2025-05-31"), ("2025-08-01", "2026-05-31"), ("2026-08-01", "2026-12-07")]


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001 - a page that fails is reported and skipped, never invented
            if i == tries - 1:
                print(f"  failed {url}: {e}", file=sys.stderr)
                return None
            time.sleep(2 * (i + 1))


def days(a, b):
    d, e = dt.date.fromisoformat(a), dt.date.fromisoformat(b)
    while d <= e:
        yield d
        d += dt.timedelta(days=1)


def months(a, b):
    d, e = dt.date.fromisoformat(a).replace(day=1), dt.date.fromisoformat(b)
    while d <= e:
        yield d
        d = (d.replace(day=28) + dt.timedelta(days=4)).replace(day=1)


def pool(fn, items, n=12, label=""):
    out = []
    with ThreadPoolExecutor(max_workers=n) as ex:
        for i, r in enumerate(ex.map(fn, items)):
            out.append(r)
            if i % 1000 == 999:
                print(f"  {label}: {i + 1}/{len(items)}", file=sys.stderr)
    return out


def add(P, name, g):
    if not name:
        return
    P.setdefault(name.lower(), {"games": []})["games"].append(g)


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


# ---------- NBA ----------
def nba():
    ids = []
    for a, b in NBA_SEASONS:
        for d in days(a, b):
            j = get(f"{ESPN}/basketball/nba/scoreboard?dates={d:%Y%m%d}&limit=200")
            for ev in (j or {}).get("events") or []:
                c = (ev.get("competitions") or [{}])[0]
                if ((c.get("status") or {}).get("type") or {}).get("completed"):
                    ids.append((ev["id"], (ev.get("date") or "")[:10]))
            time.sleep(.08)
    print(f"nba: {len(ids)} finished games", file=sys.stderr)

    def one(x):
        gid, date = x
        j = get(f"{ESPN}/basketball/nba/summary?event={gid}", tries=2)
        if not j:
            return []
        teams = (j.get("boxscore") or {}).get("players") or []
        comp = ((j.get("header") or {}).get("competitions") or [{}])[0]
        side = {str((c.get("team") or {}).get("id")): c.get("homeAway") for c in comp.get("competitors") or []}
        names = {str((t.get("team") or {}).get("id")): (t.get("team") or {}).get("abbreviation") for t in teams}
        rows = []
        for t in teams:
            tid = str((t.get("team") or {}).get("id"))
            opp = next((a for k, a in names.items() if k != tid), "")
            st = (t.get("statistics") or [{}])[0]
            keys = [k.lower() for k in st.get("labels") or st.get("names") or []]
            for a in st.get("athletes") or []:
                if a.get("didNotPlay") or not a.get("stats"):
                    continue
                v = dict(zip(keys, a["stats"]))
                mn, pts = num(v.get("min")), num(v.get("pts"))
                if mn is None or pts is None:
                    continue
                SAMPLE.setdefault("nba", keys)
                st = {"pts": pts}
                for k, lab in (("reb", "reb"), ("ast", "ast"), ("stl", "stl"), ("blk", "blk")):
                    if num(v.get(lab)) is not None:
                        st[k] = num(v.get(lab))
                made = made_of(v.get("3pt"))
                if made is not None:
                    st["3pm"] = made
                rows.append(((a.get("athlete") or {}).get("displayName"), {"date": date, "home": side.get(tid) == "home", "min": mn, "opp": opp, "oppAbbr": opp,
                                                                         "starter": bool(a.get("starter")), "stats": st}))
        return rows
    P = {}
    for rows in pool(one, ids, label="nba summaries"):
        for name, g in rows:
            add(P, name, g)
    return P


def made_of(v):
    """'3-7' (made-attempted, as ESPN's box score writes threes) -> 3.0"""
    try:
        return float(str(v).split("-")[0])
    except (TypeError, ValueError):
        return None


def toi(v):
    """'18:42' -> 18.7 minutes"""
    try:
        m, _, sec = str(v).partition(":")
        return int(m) + int(sec or 0) / 60
    except ValueError:
        return None


# ---------- NHL ----------
def nhl():
    ids = []
    for a, b in NHL_SEASONS:
        for d in days(a, b):
            j = get(f"{ESPN}/hockey/nhl/scoreboard?dates={d:%Y%m%d}&limit=200")
            for ev in (j or {}).get("events") or []:
                c = (ev.get("competitions") or [{}])[0]
                if ((c.get("status") or {}).get("type") or {}).get("completed"):
                    ids.append((ev["id"], (ev.get("date") or "")[:10]))
            time.sleep(.08)
    print(f"nhl: {len(ids)} finished games", file=sys.stderr)

    def one(x):
        gid, date = x
        j = get(f"{ESPN}/hockey/nhl/summary?event={gid}", tries=2)
        if not j:
            return []
        teams = (j.get("boxscore") or {}).get("players") or []
        comp = ((j.get("header") or {}).get("competitions") or [{}])[0]
        side = {str((c.get("team") or {}).get("id")): c.get("homeAway") for c in comp.get("competitors") or []}
        names = {str((t.get("team") or {}).get("id")): (t.get("team") or {}).get("abbreviation") for t in teams}
        rows = []
        for t in teams:
            tid = str((t.get("team") or {}).get("id"))
            opp = next((a for k, a in names.items() if k != tid), "")
            # skaters come in groups (forwards, defense) and goalies in their own; a goalie line has no goals column
            for grp in t.get("statistics") or []:
                keys = [str(k).lower() for k in grp.get("keys") or []]
                labs = [str(k).lower() for k in grp.get("labels") or grp.get("names") or []]
                if len(SAMPLE.get("nhl", [])) < 3:
                    SAMPLE.setdefault("nhl", []).append({"name": grp.get("name"), "keys": keys, "labels": labs})
                for a in grp.get("athletes") or []:
                    if a.get("didNotPlay") or not a.get("stats"):
                        continue
                    vk, vl = dict(zip(keys, a["stats"])), dict(zip(labs, a["stats"]))
                    pick = lambda *ns: next((num(d[n]) for d in (vk, vl) for n in ns if n in d and num(d[n]) is not None), None)
                    g, ast, sog = pick("goals", "g"), pick("assists", "a"), pick("shotstotal", "shots", "s", "sog")
                    if g is None or ast is None:
                        continue
                    mins = toi(vk.get("timeonice") or vl.get("toi"))
                    st = {"goals": g, "ast": ast, "pts": g + ast}
                    if sog is not None:
                        st["sog"] = sog
                    rows.append(((a.get("athlete") or {}).get("displayName"), {"date": date, "home": side.get(tid) == "home", "min": mins, "opp": opp, "oppAbbr": opp,
                                                                             "starter": bool(a.get("starter")), "stats": st}))
        return rows
    P = {}
    for rows in pool(one, ids, label="nhl summaries"):
        for name, g in rows:
            add(P, name, g)
    return P


# ---------- MLB ----------
def ip_outs(s):
    try:
        w, _, f = str(s).partition(".")
        return int(w) * 3 + int(f or 0)
    except ValueError:
        return None


def mlb():
    pks = []
    for a, b in MLB_SEASONS:
        j = get(f"{MLB}/schedule?sportId=1&gameType=R&startDate={a}&endDate={b}")
        for d in (j or {}).get("dates") or []:
            for g in d.get("games") or []:
                if (g.get("status") or {}).get("abstractGameState") == "Final":
                    pks.append((g["gamePk"], d["date"]))
    print(f"mlb: {len(pks)} finished games", file=sys.stderr)

    def one(x):
        pk, date = x
        j = get(f"{MLB}/game/{pk}/boxscore", tries=2)
        if not j:
            return []
        T = j.get("teams") or {}
        rows = []
        for side in ("home", "away"):
            t, o = T.get(side) or {}, T.get("away" if side == "home" else "home") or {}
            opp = (o.get("team") or {}).get("abbreviation") or (o.get("team") or {}).get("name") or ""
            order = t.get("pitchers") or []
            for i, pid in enumerate(order):
                p = (t.get("players") or {}).get(f"ID{pid}") or {}
                s = (p.get("stats") or {}).get("pitching") or {}
                k, bf = s.get("strikeOuts"), s.get("battersFaced")
                if k is None or not bf:
                    continue
                rows.append(((p.get("person") or {}).get("fullName"), {"date": date, "home": side == "home", "min": None, "opp": opp, "oppAbbr": opp,
                                                                       "starter": i == 0, "stats": {"pk": k, "outs": ip_outs(s.get("inningsPitched")), "bf": bf}}))
        return rows
    P = {}
    for rows in pool(one, pks, label="mlb boxscores"):
        for name, g in rows:
            add(P, name, g)
    return P


# ---------- soccer ----------
def soccer():
    ids = []
    for lg in SOCCER:
        for a, b in SOCCER_SEASONS:
            for m in months(a, b):
                j = get(f"{ESPN}/soccer/{lg}/scoreboard?dates={m:%Y%m}")
                for ev in (j or {}).get("events") or []:
                    c = (ev.get("competitions") or [{}])[0]
                    if ((c.get("status") or {}).get("type") or {}).get("completed"):
                        ids.append((lg, ev["id"], (ev.get("date") or "")[:10]))
                time.sleep(.08)
    ids = list({x[1]: x for x in ids}.values())
    print(f"soccer: {len(ids)} finished matches", file=sys.stderr)

    def one(x):
        lg, gid, date = x
        j = get(f"{ESPN}/soccer/{lg}/summary?event={gid}", tries=2)
        if not j:
            return []
        R = j.get("rosters") or []
        abbr = {r.get("homeAway"): (r.get("team") or {}).get("abbreviation") or (r.get("team") or {}).get("displayName") for r in R}
        rows = []
        for r in R:
            ha = r.get("homeAway")
            opp = abbr.get("away" if ha == "home" else "home") or ""
            for p in r.get("roster") or []:
                if not (p.get("starter") or p.get("subbedIn")):
                    continue
                s = {x.get("name"): x.get("value") for x in p.get("stats") or []}
                sh, sot = num(s.get("totalShots")), num(s.get("shotsOnTarget"))
                if sh is None or sot is None:
                    continue
                rows.append(((p.get("athlete") or {}).get("displayName"), {"date": date, "home": ha == "home", "min": None, "opp": opp, "oppAbbr": opp,
                                                                         "starter": bool(p.get("starter")), "stats": {"shots": sh, "sot": sot}}))
        return rows
    P = {}
    for rows in pool(one, ids, label="soccer summaries"):
        for name, g in rows:
            add(P, name, g)
    return P


def probe():
    j = get(f"{KALSHI}/series?category=Sports")
    S = (j or {}).get("series") or []
    hits = [s for s in S if any(k in (s.get("ticker", "") + " " + s.get("title", "")).upper() for k in ("PTS", "POINTS", "STRIKEOUT", "SHOT", "PLAYER"))]
    print(f"kalshi: {len(S)} sports series; player-prop-like: {json.dumps([[s.get('ticker'), s.get('title')] for s in hits][:60])}", file=sys.stderr)
    for s in hits[:6]:
        m = get(f"{KALSHI}/markets?series_ticker={s['ticker']}&status=settled&limit=3")
        print(f"kalshi {s['ticker']} settled sample: {json.dumps((m or {}).get('markets') or [])[:900]}", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="history")
    ap.add_argument("--only", default="mlb,nba,soccer,nhl")
    ap.add_argument("--probe", action="store_true")
    o = ap.parse_args()
    if o.probe:
        probe()
    os.makedirs(o.out, exist_ok=True)
    stamp = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    for k in o.only.split(","):
        P = {"nba": nba, "mlb": mlb, "soccer": soccer, "nhl": nhl}[k]()
        for v in P.values():
            v["games"].sort(key=lambda g: g["date"])
        with open(os.path.join(o.out, f"{k}_logs.json"), "w") as f:
            json.dump({"_note": f"Real box scores fetched {stamp} by tools/fetch_props_history.py.", "players": P}, f)
        print(f"{k}: {len(P)} players, {sum(len(v['games']) for v in P.values())} player-games", file=sys.stderr)
        if k in SAMPLE:
            print(f"{k} box-score columns: {json.dumps(SAMPLE[k])[:1200]}", file=sys.stderr)


if __name__ == "__main__":
    main()
