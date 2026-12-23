---
name: debugging
description: Use when something is broken and the cause is not yet known
---

# Debugging with aiscan

Work in small, checkable steps. Do not guess a fix before you have evidence.

1. **State the symptom** in one sentence: what happens, what should happen, how to
   reproduce it.
2. **Ask for exactly the code involved.** Scope only the failing file and the
   code that calls it, or use a grep scope for the error text or function name.
   Smaller packs get better answers.
3. **Form one hypothesis** and say what would prove it wrong.
4. **Make the smallest change that tests it** (a `patch`, or a temporary log line).
5. **Verify with a command.** Add `shell --every <command>` (for example
   `pytest -q` or `npx tsc --noEmit`) so the run reports the real result. Shell
   directives need the confirm key.
6. **Record the cause** once it is understood: `mem add [gotcha] [area] Short
   title -- symptom, cause, fix`. Do not store secrets or one-off noise.

When a run fails, read the `[FAIL]` lines first. They name the directive number
and the reason.
