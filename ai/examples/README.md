# Examples

Small `.aiscan` files you can copy from. They are never run automatically.

| File | Shows |
|---|---|
| 01-scan-a-folder.aiscan | asking for context with scope lines only |
| 02-create-and-patch.aiscan | `file` and `patch`, with the confirm key |
| 03-memory-and-tasks.aiscan | `mem add` and `task add` |
| 04-run-checks-and-commit.aiscan | `shell --every` before `git commit` |

Replace `REPLACE_WITH_YOUR_KEY` with the output of `python aiscan.py --show-key`
(or use "Authorize this run" in Studio, which never exposes the key).
