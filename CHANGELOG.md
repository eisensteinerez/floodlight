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
- **Live effect today:** no chance changes. Fitted on the real ledger (133 graded picks), no map beat the raw chances
  on held-out picks, so `model/params/calibration.json` ships empty and every chance, label and pick is unchanged.
- **Ledger fix:** NFL and college football picks now save the market's chance (it was saved as `pH` and dropped), so
  new game picks count in units, ROI and closing-line value.
- **Analysis:** `docs/calibration-gap-2026-12-08.md` on the real ledger: the 71% vs 63% gap is all props (said 71%,
  won 57%, one evening of 75 props); game picks were on target (72% vs 71%).
- **Ledger:** `modelInfo.raw_prob` (the chance before calibration) is stored beside the receipt; the record and props
  exports now include `modelInfo`. Old receipts still verify.
- **Roll back:** revert the merge commit; nothing stored needs undoing.
