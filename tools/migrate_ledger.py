"""Bring a saved copy of the pick record to ledger schema 2 (gradebook.migrate_model_info).

The live server migrates its own record when it loads (record.setup, propbook.setup) and every copy it merges in, so
nothing has to be run by hand there. This tool is for a file: a backup, the GitHub copy, or an /api/record export.

  python3 tools/migrate_ledger.py --game record.json [--prop props.json] [--write]

Without --write it only reports what would change. Receipts are never touched, so every receipt still verifies.
Accepts either the server's own file (key -> pick) or an API export ({"entries": [...]})."""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import gradebook  # noqa: E402


def run(path, kind, write):
    data = json.load(open(path))
    picks = data.get("entries") if isinstance(data, dict) and isinstance(data.get("entries"), list) else list(data.values()) if isinstance(data, dict) else data
    picks = [p for p in picks if isinstance(p, dict)]
    changed = sum(1 for p in picks if gradebook.migrate_model_info(p, kind))
    bad = sum(1 for p in picks if isinstance(p.get("receipt"), dict) and not gradebook.receipt_ok(p["receipt"]))
    print(f"{path}: {changed} of {len(picks)} {kind} picks brought to schema {gradebook.LEDGER_SCHEMA}"
          f"{'' if write else ' (dry run: nothing written)'}; receipts failing to verify: {bad}")
    if write and changed:
        tmp = path + ".tmp"
        json.dump(data, open(tmp, "w"))
        os.replace(tmp, path)
    return changed


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    a.add_argument("--game", help="match forecasts (record.json or /api/record export)")
    a.add_argument("--prop", help="player props (propbook.json or /api/props/record export)")
    a.add_argument("--write", action="store_true")
    o = a.parse_args()
    for path, kind in ((o.game, "game"), (o.prop, "prop")):
        if path:
            run(path, kind, o.write)
