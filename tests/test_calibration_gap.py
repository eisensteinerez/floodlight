"""tools/calibration_gap.py: the interval and scoring arithmetic against known values, and that it only reads."""
import importlib.util
import json
import math
from pathlib import Path

spec = importlib.util.spec_from_file_location("calibration_gap", Path(__file__).resolve().parent.parent / "tools" / "calibration_gap.py")
cg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cg)


def test_wilson_known_values():
    lo, hi = cg.wilson(84, 133)            # the owner's record: 84 of 133
    assert abs(lo - 0.5470) < 5e-4 and abs(hi - 0.7088) < 5e-4
    lo, hi = cg.wilson(5, 10)              # textbook: 5 of 10 -> 0.2366 to 0.7634
    assert abs(lo - 0.2366) < 5e-4 and abs(hi - 0.7634) < 5e-4
    assert cg.wilson(0, 0) is None
    lo, hi = cg.wilson(0, 20)
    assert lo == 0 and abs(hi - 0.1611) < 5e-4


def test_brier_and_log_loss():
    assert abs(cg.brier([0.7, 0.7], [1, 0]) - 0.29) < 1e-12
    assert cg.brier([1, 0], [1, 0]) == 0
    assert abs(cg.log_loss([0.5, 0.5], [1, 0]) - math.log(2)) < 1e-12
    assert abs(cg.log_loss([0.8], [0]) + math.log(0.2)) < 1e-12
    assert cg.brier([], []) is None and cg.log_loss([], []) is None


def test_z_gap_matches_the_hand_sum():
    z = cg.z_gap(0.71, 84 / 133, 133)
    assert abs(z - (0.71 - 84 / 133) / math.sqrt(0.71 * 0.29 / 133)) < 1e-12 and 1.9 < z < 2.1


def test_report_reads_only(tmp_path):
    now = 2_000_000_000
    rec = {"entries": [{"key": f"m{i}", "sport": "football", "lg": "nfl", "ko": now - 86400, "made": now - 2 * 86400, "pick": "home", "top": 0.7,
                        "market": {"home": 0.65, "away": 0.35}, "final": [21, 14] if i % 3 else [10, 17], "result": "won" if i % 3 else "lost"} for i in range(30)]}
    props = {"entries": [{"key": f"p{i}", "sport": "nba", "start": now - 86400, "ours": 0.6, "market": 0.55, "result": "won" if i % 2 else "lost"} for i in range(20)]
             + [{"key": "void", "sport": "nba", "start": now - 86400, "ours": 0.6, "result": "void"}]}
    rf, pf = tmp_path / "r.json", tmp_path / "p.json"
    rf.write_text(json.dumps(rec)); pf.write_text(json.dumps(props))
    before = (rf.read_bytes(), pf.read_bytes())
    out = tmp_path / "report.md"
    cg.main(["--record", str(rf), "--props", str(pf), "--out", str(out), "--now", str(now)])
    assert (rf.read_bytes(), pf.read_bytes()) == before
    text = out.read_text()
    for h in ("## All graded picks", "## By sport", "## By pick type", "## By source", "## By model version", "## Reliability buckets",
              "## Time before start", "## Model and market disagreement", "## Where the gap sits"):
        assert h in text
    assert "| All | 50 |" in text            # the void is left out
    assert "| NFL | 30 |" in text and "| NBA | 20 |" in text
