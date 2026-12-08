"""Prompt 6: the backtest's ledger mode scores the stored chances exactly the way tools/calibration_gap.py does (the
report behind "the 71% against 63%"), so the calibration-gap table can be rebuilt offline from the same files.
Uses the synthetic fixture. Run: python3 -m pytest tests/test_backtest_ledger.py"""
import json
import os
import shutil
import subprocess
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "tools"))

import calibration_gap as CG  # noqa: E402

PROPS = os.path.join(HERE, "fixtures", "backtest", "nba_props.json")


def test_ledger_mode_matches_calibration_gap(tmp_path):
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    subprocess.run(["node", os.path.join(ROOT, "tools", "backtest.mjs"), "--ledger", "--props", PROPS, "--out", str(tmp_path), "--name", "ledger", "--quiet"], check=True)
    js = json.load(open(tmp_path / "ledger.json"))
    rows, _ = CG.load(props=PROPS, record=os.path.join(HERE, "fixtures", "none.json"), now=2_000_000_000)
    ps, ys = [r["p"] for r in rows], [r["y"] for r in rows]
    assert js["model"]["n"] == len(rows) > 400
    assert js["model"]["brier"] == pytest.approx(CG.brier(ps, ys), abs=1e-12)
    assert js["model"]["logLoss"] == pytest.approx(CG.log_loss(ps, ys), abs=1e-12)
    assert (tmp_path / "ledger.md").read_text().startswith("# Backtest: stored chances")
