---
name: refactor-safely
description: Use when restructuring code without changing behaviour (rename, split, move)
---

# Refactor safely

A refactor changes structure, never behaviour. Keep each step small enough to
revert on its own.

1. **Pin the behaviour first.** Find or add a test (or a `shell` check) that
   passes before you start. No safety net, no refactor.
2. **One kind of change per run:** rename, or move, or split. Not all at once.
3. **Find every use before you change a name.** Use a grep scope for the old name
   so the pack shows each call site, including strings, config and docs.
4. **Prefer `file` plus `patch` over `overwrite`.** An overwrite replaces the
   whole file and needs the key. Patches leave unrelated lines untouched.
5. **Run the check after each step** with `shell --every <test command>`.
6. **If a step breaks things,** revert it (`--revert-patch <hash>`, hashes are in
   the applied-patches list) and take a smaller step.
7. **Finish with a memory** only if you made a decision worth keeping (why the
   structure changed).
