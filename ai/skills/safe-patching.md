---
name: safe-patching
description: Use before writing any `patch` directive, so the FIND anchor matches the first time
---

# Safe patching

A `patch` only works if its FIND text appears **exactly once** in the target file.

1. **Look first.** Never patch a file you have not seen in this chat. Ask for it
   with a scope line (`src/app.py`) and wait for the pack. Line numbers and text
   shift after every change, so never reuse an old scan for new edits.
2. **Copy the anchor, do not retype it.** Keep indentation, spacing and quotes
   exactly. `$` and backticks are written plainly. Never `\$`.
3. **Make it unique and small.** 2 to 4 lines that appear once. If the same text
   appears twice, add a neighbouring line that makes it unique.
4. **One concern per patch**, with a one-line reason after `--`.
5. **Close everything.** Every `<<PATCH` needs its `PATCH` closer on its own line,
   and every FIND needs its REPLACE.

Shape (the delimiter sits on the SAME line as `<<`, never quoted):

    patch src/app.py -- rename helper <<PATCH
    @@@AISCAN:FIND@@@
    def old_name(x):
    @@@AISCAN:REPLACE@@@
    def new_name(x):
    PATCH

If one anchor misses, do not resend the whole `.aiscan`. Send an amend file
holding only `amend` blocks for the failed directive number.

Patches need the confirm key (`confirm <key>` at the bottom of `.aiscan`).
