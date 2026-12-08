"""Prompt 6: the server's forecaster.py (the source of truth for every graded match pick) and the browser's model
package (model/base.js) share their primitives: the normal curve, the Poisson chance, American odds and the margin
removal. This checks they agree on a grid of inputs, so the two sides can't drift apart on the basics.
The models themselves differ on purpose; model/README.md lists how. Run: python3 -m pytest tests/test_model_parity.py"""
import json
import os
import shutil
import subprocess
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

import forecaster as F  # noqa: E402

XS = [-3.2, -2, -1.3, -.6, -.1, 0, .25, .8, 1.5, 2.4, 3.9]
POIS = [(k, lam) for lam in (.2, .9, 1.35, 2.7, 4.5) for k in range(0, 9)]
ML = [-450, -200, -110, 100, 105, 150, 320, 0]
JS = """
const B = require(%r);
const out = { phi: XS.map(B.Phi), phiAS: XS.map(B.phiAS), pois: POIS.map(([k, l]) => B.poisPmf(k, l)), ml: ML.map(B.american),
  devig: [B.noVig([.55, .5]), B.noVig([.41, .29, .37])] };
console.log(JSON.stringify(out));
"""


@pytest.fixture(scope="module")
def js():
    if not shutil.which("node"):
        pytest.skip("node is not installed")
    code = f"const XS = {json.dumps(XS)}, POIS = {json.dumps(POIS)}, ML = {json.dumps(ML)};" + JS % os.path.join(ROOT, "model", "base.js")
    return json.loads(subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True).stdout)


def test_normal_curve_agrees(js):
    for x, a, b in zip(XS, js["phi"], js["phiAS"]):
        assert abs(F.phi(x) - a) < 1e-6, x      # core.js erf (Abramowitz and Stegun 7.1.26) against math.erf
        assert abs(F.phi(x) - b) < 1e-6, x      # the 26.2.17 curve the basketball and football page models use


def test_poisson_agrees(js):
    for (k, lam), a in zip(POIS, js["pois"]):
        assert abs(F.pois(k, lam) - a) < 1e-12, (k, lam)


def test_american_odds_and_margin_removal_agree(js):
    for ml, a in zip(ML, js["ml"]):
        assert F.american_to_p(ml) == pytest.approx(a) if a is not None else F.american_to_p(ml) is None
    assert F.devig(.55, .5) == pytest.approx(js["devig"][0])
    assert F.devig(.41, .29, .37) == pytest.approx(js["devig"][1])


def test_forecasts_carry_their_model_version():
    assert set(F.MODEL_VERSION) == {"soccer", "football", "basketball"}
    assert all(v.endswith("-server-1") for v in F.MODEL_VERSION.values())
