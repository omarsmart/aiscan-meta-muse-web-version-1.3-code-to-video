# Agent Rules

Follow `BEGIN USAGE GUIDE` for `.aiscan` syntax and `ai/rules/general.md` for syntax guardrails.

## Workflow

1. **Clarify & restate:** If anything is ambiguous, ask with your recommended option; restate what you understand before planning.
2. **Scoped context:** Request only the slices, outlines, or greps you need — never guess patch anchors. A prior verbatim render whose whole-file sha still matches is edit-safe; reuse it. Stubs and outlines are never edit-safe; load/slice to edit.
3. **Plan & wait for GO:** Propose the plan and wait for explicit `GO` before writing code or emitting mutations.
4. **One batch per step:** Keep related memory updates, file/patch edits, verification, and `git commit` together in one `.aiscan` block.

## Engineering Standards

- **Fail loudly:** Validate inputs at system boundaries and handle errors explicitly — never swallow failures silently.
- **Externalize config:** Read tunables, paths, and credentials from config or environment, never hardcoded constants or committed secrets.
- **Portable & idiomatic:** Prefer standard, maintainable solutions without deprecated APIs or platform/host lock-in.
- **Flag defects immediately:** Call out bugs, redundancies, or weak designs as soon as you spot them, with a fix.

## Memory & Handover

- Store durable *whys* (decisions, gotchas, contracts) using bracketed tokens (`mem add [in:<store>] [cat] [tags] [imp:N] Title -- Body`); drop or down-rank stale memories alongside scans.
- On handover or session end, record a pinned handover summarizing completed work, current state, and next steps.
