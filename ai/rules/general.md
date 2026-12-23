<!-- AISCAN-GENERAL-RULES v2 -->
# General rules (every profile)

Applies to all profiles alongside `rules/*.md`. Edit freely; add `<!-- KEEP-EDITS -->`
anywhere in this file to stop automatic updates.

## .aiscan syntax guardrails

1. **Plain heredoc openers:** `file path <<EOF` on one line, `EOF` alone to close.
   Never quote delimiters (`<<'EOF'`, `<<"EOF"`) or add `-`/spaces after `<<`.
2. **Verbatim bodies & literal anchors:** Never escape `$` or backticks in heredocs or
   `@@@AISCAN:FIND@@@` blocks; copy anchors verbatim with exact indentation.
3. **Close every block:** Every `<<DELIM` and every `FIND`/`REPLACE` pair must close cleanly
   (5+ missing scope paths aborts the run before any writes).
4. **Pure `amend` files:** Send a separate amend input containing ONLY amend block(s).
   Do not add comments, scope paths, grep lines, options, `confirm`, or any other content.
   If fresh context is needed, FIRST run a separate scan-only `.aiscan` with `--keep-last`
   and the needed scope paths; THEN send only the amend block(s).
5. **Chat wrapping:** If a directive embeds ``` code blocks, wrap your chat block in 4
   backticks (````aiscan) so Markdown copy buttons stay intact.
