# Changelog

Each merge into `main` gets an entry here and a `v1.x.y` tag on its merge commit, so any release can be found and
rolled back on its own (`git revert -m 1 <merge commit>`, or redeploy the previous tag). Model changes also bump the
model version that is saved with every new pick, so receipts made before a change keep verifying.

`v1.0.0` marks `main` as it stood before this file (PR 96, props model v2 behind a flag).

## v1.1.0: calibration layer (model)

- **What:** a calibration step for graded picks (`model/calibrate.js`, `calibration.py`): temperature, Platt, shrink
  toward the base rate (further when a reading rests on few games) and isotonic, fitted per sport and market by
  `tools/fit_calibration.mjs` on graded picks, kept only when held-out picks are better on log loss and Brier and no
  worse on calibration error.
- **Live effect today:** none. `model/params/calibration.json` ships empty, because the real ledger has not been fitted
  yet. Every chance, label and pick is unchanged.
- **Ledger:** `modelInfo.raw_prob` (the chance before calibration) is stored beside the receipt; the record and props
  exports now include `modelInfo`. Old receipts still verify.
- **Roll back:** revert the merge commit; nothing stored needs undoing.
