---
name: scoping-context
description: Use when you need code context and want the smallest useful pack
---

# Scoping context

Every token you ask for is spent. Ask for the minimum that lets you do the job.

- **Name exact files or folders** on their own lines at the top of `.aiscan`.
  Prefer `src/auth/login.py` over `src/`.
- **Search instead of guessing.** A grep scope pulls in only the matching places,
  which is ideal for "where is this used".
- **Only what changed:** the `--scope-from-git <ref>` option builds a pack of the
  files changed since a branch or commit.
- **Do not re-request** files you already have in this chat unless they changed.
- **Large projects:** start with the structure, then request the few files you
  need. Packs over the chunk size are split into parts automatically.
- **No secrets.** Secret-looking files (`.env`, keys, credentials) are excluded
  by default; never ask for them.

Ask for context in a short `.aiscan` containing only scope lines and nothing else.
