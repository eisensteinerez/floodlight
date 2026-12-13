"""W6 (Dec 13 2026): docs/definitions.md says a percentage is rounded one way everywhere, so the Edge saved in the
record (propbook.py) equals the Edge a page shows (statread.js flRead.pctNum, edge.js, home.js: Math.round(x * 100)).
This pins the Python and JavaScript rules to each other on a grid that includes the half-way cases.
Run: python3 -m pytest -q tests/test_definitions.py"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

import propbook as PB  # noqa: E402

GRID = [i / 1000 for i in range(0, 1001)] + [0.125, 0.145, 0.375, 0.615, 0.645, 0.655, 29 / 200, 1 / 3, 2 / 3]


def _js(values):
    code = ("const R = require(process.argv[1]); const xs = JSON.parse(process.argv[2]);"
            "process.stdout.write(JSON.stringify(xs.map(R.pctNum)))")
    out = subprocess.run(["node", "-e", code, os.path.join(ROOT, "statread.js"), json.dumps(values)], capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def test_percent_rounding_matches_the_page():
    assert [PB._pct(x) for x in GRID] == _js(GRID)


def test_edge_is_rounded_chances_then_the_difference():
    # ours 64.5%, market 51.5%: both round half up first (65 and 52), so the Edge is 13, never round(13.0) from the raw gap
    ours, market = 0.645, 0.515
    assert PB._pct(ours) - PB._pct(market) == _js([ours])[0] - _js([market])[0]
