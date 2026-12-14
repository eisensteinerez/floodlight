# Floodlight

Standing rules, kept short on purpose. Longer notes (design toolset, loading states, theme files, vault, old rules)
are in `docs/agent-notes.md`; other specs are in `docs/`. Read those only when the task needs them.

## Product rules
- No AI in picks. Never invent data. No new data sources.
- No legal, Stripe or pricing changes.
- Keep each sport's code separate (its own `<sport>.js` / `<sport>.py`).

## Design rules
- No purple anywhere.
- Text at least 12px.
- Stadium Gold tokens live in `tokens.css` (the "Stadium Gold" block). Link to it, don't paste it.
- Design and visual work: use the toolset in `docs/agent-notes.md`.

## Code rules
- New public files go in `PUBLIC_FILES` in `server.py`, or the server won't serve them.
- After changing any script, stylesheet, `index.html` or `sw.js`, run `node tools/build.mjs` (once: `npm install`)
  and commit `dist/`. New page scripts go in a bundle in `GROUPS` in `tools/build.mjs`, in page order.
- Loading, late and failed data follow `states.js` (rules in `docs/agent-notes.md`).
- One local preview only: `python3 server.py 8650`. Stop any other preview first.

## Shipping
- Branch from and rebase on latest main.
- One commit per section, with a clear message.
- Merge only on green CI. The merge becomes the next v1.x tag (`.github/workflows/release.yml`).
- One short CHANGELOG entry: a two to four line note in `changes/<name>.md` (see `changes/README.md`).
- Keep PR descriptions short.

## Working lean
- Screenshots only for visual changes: two widths (1440 and 390), saved to `docs/releases/next/`. Never paste them
  inline into the chat.
- Don't print whole files, long logs or full test output into the conversation. Use grep/head and summarise.
- Run only the relevant tests while iterating. Run the full suite once before the PR.
- Obsidian vault (`/Users/erezeisenstein/Claude- FloodLight/Floodlight`): append ONE short line per task, saying what
  changed and the PR number. No long write-ups.
