# Agent notes (read when needed)

Long-form notes moved out of `CLAUDE.md` on 14 December 2026 so they are not loaded on every step. `CLAUDE.md`
holds the standing rules; read the section here that fits the task.

## Design toolset (for design and visual work)

The nine design skills used on website tasks:
- frontend-design: a bold, deliberate visual direction instead of a generic one
- ui-ux-pro-max: layout, spacing, type and colour systems
- web-design-guidelines: check every screen against the web interface guidelines
- unslop: strip the generic "AI look" from layout and copy
- design-system: keep buttons, cards and colours consistent
- design-critique: review each screen for hierarchy and clutter
- ux-copy: sharper labels, empty states and instructions
- dataviz: cleaner charts and stat tiles
- accessibility-review: contrast, readability, focus and keyboard use

If a skill isn't installed in the session, read its copy in `~/Documents/Floodlight/_design-skills/`, or fetch it:
- frontend-design: https://github.com/anthropics/skills (skills/frontend-design)
- web-design-guidelines: https://github.com/vercel-labs/agent-skills (skills/web-design-guidelines)
  plus https://github.com/vercel-labs/web-interface-guidelines (command.md)
- ui-ux-pro-max, design-system: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- design-critique, ux-copy, accessibility-review: https://github.com/anthropics/knowledge-work-plugins (design/skills)
- javascript-pro (for the JS): https://github.com/Jeffallan/claude-skills (skills/javascript-pro)
- dataviz: built into Claude Code sessions
- unslop: in the Claude plugin directory ("unslop" by Jean-Luc Winkler); install it there

## Loading, late and failed data (from U2, `states.js`)

- A skeleton may show for 8 seconds at most (premium brief, Dec 2026). After that, show a slow state with a
  "Try again" button.
- Plain "Loading…" text is only allowed in a small `role="status"` line, never in a heading. A heading waiting for
  its text uses `flSkel.title(name)`.
- A failed outside feed is recorded once by `flFeedErr` (the fetch watch in `states.js` does it for you). The user
  sees the header's "Some data delayed" notice and an inline `flFeeds.inline(...)` line where the data would have
  been. Raw upstream text goes only to the console and to Trust and data.
- No extra automatic retries: `states.js` already retries a source at most twice (after 2 s, then 6 s), then rests
  it for 5 minutes.

## Theme files

Theme tokens (colours, fonts, radii, spacing, timing) live in `tokens.css`, one block per theme (Stadium Gold starts
at the "Stadium Gold" comment). Shared components are in `themes.css`, page styles in `pages.css`.

## Obsidian vault

Erez's notes live at `/Users/erezeisenstein/Claude- FloodLight/Floodlight` on his Mac (Home, Workstreams, Decisions,
Open issues). Colour code: 🟢 done, 🟠 in progress, 🔴 broken, 🟣 decision, 🔵 index. Read a note only when the task
needs its context.

## Earlier rules, now replaced

- "Work on the `redesign` branch; never merge into main without Erez's go-ahead." Replaced 14 Dec 2026 by: branch
  from latest main, merge on green CI (see `CLAUDE.md`).
- "Read the whole vault before any website work and write it up when done." Replaced by one short line per task.
- "Use all nine design skills on every website task." `CLAUDE.md` now points design and visual work to the toolset
  above.
