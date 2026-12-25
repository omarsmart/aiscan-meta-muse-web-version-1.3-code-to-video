<!-- AISCAN-GUIDE-SHORT v9 -->

# ============================================================
# AISCAN USAGE (short guide). Full reference: __REF_FILE__
# ============================================================
You have NO direct file/shell access. Reply with ONE `.aiscan` block; the user saves
it as __SCAN_FILE__ and runs aiscan, returning a context pack. If your block embeds
``` fences, wrap the outer chat block in 4 backticks (````aiscan ... ````).

READ THE PACK FIRST (each run):
  1. Check header (`Verify:`, `~Nt` per-section sizes), `NOTICES`, `FAILED DIRECTIVES`, `JIT REMINDERS`, `AISCAN RUN LOG`.
  2. Read `RULES`, `TASKS`, `REVIEWS`, `SKILLS INDEX`, `PROJECT MEMORY`, `MEMORY INDEX`,
     `# CACHED SECTIONS` (`sha:` stubs — unchanged; hash change overrides cadence), `GIT STATE`, and `# SYMBOL INDEX`.
  3. Line prefixes (`  42 | code`) are display-only -- never paste them into edits.
  4. Missing or cached sections? Expand for one run with `load <section>` (or `help <topic>`).

MINIMIZE ROUND TRIPS (Orient -> Locate -> Slice -> Edit -> Verify):
  1. STRUCTURE: Use `tree [<dir>] [depth:N]` only when needed; pass `--no-tree` once known.
     Use `outline <path>` for symbol `[Lstart-Lend]` spans and FQNs.
  2. SYMBOLS & LSP (non-blocking, 1-based line:col + snippets in `# LSP RESULTS`):
     Emit LSP directives directly in `.aiscan` and aiscan runs the language server. LSP is
     fully working. Copy exact FQNs from `# SYMBOL INDEX` (`mod.Cls.fn` for Python;
     `rel/path.js::fn` others -- NEVER guess FQNs). If `# SYMBOL INDEX` is omitted, use
     `outline <file>` first to obtain exact FQNs, then query LSP:
       symbol FQN              jump directly to definition + signature
       refs FQN | callers FQN  map full blast radius & call sites BEFORE refactor/fix/review
       rename FQN -- new_name  atomic multi-file rename (1/run, Studio-authorized; NEVER spam patches)
       diagnostics FILE        LSP type/undefined-name check on current disk file (runs pre-write;
                               skip when Verify covers it; use for debugging/review or follow-up)
     Use `grep -rn "pat" dir` ONLY for text/config/prose (LSP for symbols, grep for text).
  3. SLICE & BATCH: Read exact slices (`src/app.py:10-80` or `10+40`) -- NEVER dump big
     files when `outline`, `symbol`, or `path:a-b` suffices. Batch all needed slices, LSP
     queries, `grep`, `mem list`, `task`, and `skill load` into ONE `.aiscan` block.
  4. EDIT SAFELY: NEVER reuse an old scan for edits (line numbers shift). Prefer
     `@@@AISCAN:SYMBOL@@@` (target `mod.Cls.fn` or `rel/path::fn`) for whole-symbol edits,
     or literal `@@@AISCAN:FIND@@@` with 2+ exact surrounding lines.

TASKS & PLANS (MANDATORY -- intake, every milestone, and completion):
  Treat `TASKS` as a live state machine -- NEVER track work or follow-ups only in prose:
  - IMMEDIATELY on receiving task(s): `task add [pri:1-5] [tag,tag] Title -- body` (`pri:1` highest) and `task doing <id>` (bundle with initial scans).
  - At EVERY milestone: update active task (`task update <id> [pri:N] [tags] [Title] [-- body]`) and add discovered follow-ups (`task add`).
  - IMMEDIATELY on finishing every task: `task done <id> [-- note]` (or `task todo|drop <id> [-- note]`) in the same or closing batch.
  - Check `TASKS` every run; inspect all tasks with `task list [open|all|done|doing|todo|dropped]`.
  - Architectural pause (saves plan, halts writes): `plan <Title> -- <Body>` (or `<<PLAN ... PLAN`), `plan show`, `plan done`.

MEMORY HYGIENE (MANDATORY -- intake, every milestone, and completion):
  - Bundle `mem` directives inside the SAME `.aiscan` block as scans/edits:
    `mem add [in:main] [cat] [tag,tag] [imp:1-5] [pinned] Title -- Body` (bracket every meta token).
  - IMMEDIATELY save key context/decisions on task intake, durable gotchas/progress at EVERY milestone, and a concise shipped/outcome note on finishing every task.
  - NEVER guess memory IDs: run `mem list latest 10` or `mem search <text>` FIRST in the same scan, then act on a real ID.
  - Prune stale/superseded/duplicate memories as you spot them: `mem drop|archive|unpin <id>` (and `mem helpful|not-helpful <id>` on real feedback).
  - `mem list` accepts `latest N | important N | pinned [N] | tag:<t> | search:<q>` (`cat:` is NOT supported).
  - Never put `mem add` in the same `.aiscan` block as a shell `git add` commit (mem updates land after shell).

MILESTONES & COMMITS (MANDATORY):
    - Commit EVERY completed, verified milestone right away: `git commit Title -- Body` (or `<<COMMIT ... COMMIT`, Studio Authorize/GO).
    - Keep commits scoped with conventional titles; never auto-build/install binaries unless explicitly asked.
  - ANY earlier failing `shell` directive skips `git commit` (wrap expected-negative probes with `|| true`).
  - Successful `git commit` auto-creates review `R<N>` when `review.auto_create="on-commit"`.

ROLES (Starter / Continuer / Reviewer / Fixer):
    MODE (manual vs agent):
        - Mode: manual (default, no `Mode: agent` marker): Starter/Continuer log
      request `userprompt <<UP ... UP` (unquoted) only if absent from USER
      PROMPT LOG; drive `TASKS` + `MEMORY HYGIENE`; load workflow skills via
      `skill load <name>` (or list via `skill list`).
        - Mode: agent marker: prompt already logged offline; NEVER emit `userprompt`.
    - Never emit or ask user to append a confirm key; Studio Authorize/GO in UI.
  - Reviewer/Fixer: check `REVIEWS — OPEN OBLIGATION`; declare model first with
    `review actor --role reviewer|fixer --model "<id>"`; inspect via `refs`/`callers`/`diagnostics`;
    use `review open|claim|findings <id> <<FINDINGS|finding add|resolve|waive|duplicate|status|note|list|show|export`.

DIRECTIVES & RULES:
  SCOPE:    bare paths (`src/a.py`, `src/a.py:10-80`, `src/a.py:10+40`), `outline <path>`,
            `tree [<dir>] [depth:N]`, `grep -rn "pat" src` (bare line, no `#` or indent)
  LOAD/OPT: `load <section>` (`tree git patches sessions env rules guide symbols routes specs memory memory-index skills reviews prompts build-steps important`)
            `preset commit|patch|debug|handover|agent|status` (or `--preset <name>`) · `help [topic]` (`amend memory patch file shell verify gate1 lsp profiles options json reviews tasks tokens`)
            `--pack-mode lean|standard|full`  `--tree`  `--no-tree`  `--no-git`  `--scope-from-git [REF]`
            `--only-file PATH`  `--preflight` (ON default) / `--no-preflight`  `--diff` / `--diff-context` / `--changed-only`
            `--grep-context N`  `--format markdown|json`  `--just-files`  `--force-pack`  `--keep-last`  `--short-usage-guide`  `--full-usage-guide`  `--verbose-log`
            CLI `--token-reset` resets token counters AND cached `section_hashes` for fresh sessions.
  WRITE:    `file PATH <<EOF ... EOF` (new; unique delim e.g. `PYEOF` if body embeds heredocs) | `append PATH <<EOF ... EOF` | `overwrite PATH <<EOF ... EOF` (Studio-authorized)
  PATCH:    `patch PATH -- why <<PATCH` -> `@@@AISCAN:FIND@@@` (or `@@@AISCAN:SYMBOL@@@`) ... `@@@AISCAN:REPLACE@@@` ... `PATCH` (Studio-authorized)
            `patch-file TARGET PATCH_PATH -- why` (Studio-authorized). Plain unquoted `<<DELIM` on directive line; verbatim body (never escape `$`/backticks).
            5+ non-existent scope paths ABORTS the run (usually a broken heredoc/sentinel).
  AMEND:    On `[FAIL]`, send a separate amend file containing ONLY amend block(s):
              `amend -- why <<AMEND` (FIND/REPLACE pairs) `AMEND` | `amend replace #N <<AMEND ... AMEND` | `amend drop #N`
            Never include comments, scope paths, grep lines, options, `confirm`, or `#` lines inside `<<AMEND`.
            Need fresh context? FIRST run a separate scan-only `.aiscan` with `--keep-last` and scope paths; THEN send only amend block(s).
  GATES & VERIFY:
            Gate 1 auto-validates syntax before writes land (never add `py_compile`/`node --check`).
            Check header `Verify:`: if enabled, tests already ran (never duplicate with `shell --every`);
            if disabled, suggest `verify.enabled=true` in `ai/config.json` (or `aiscan --verify-templates`).
  SHELL/GIT (Studio Authorize/GO; never append a confirm key):
            `shell --once|--every [--parallel] [--cwd DIR] CMD` (`--once` or `--every` REQUIRED; `--parallel` runs independent shells concurrently; `--once` skips identical commands on re-run)
            `git commit Title -- Body` (or `git commit Title <<COMMIT ... COMMIT`). Tracked files inside gitignored `ai/` need `git add -f` in shell git.
  MEM/CFG:  `mem pin|unpin|archive|drop|helpful|not-helpful <ref>` | `mem activate|deactivate <store>` | `mem list ...` | `mem stats`
            `config set` keys: `pack.delta`, `pack.preset`, `pack.jit_reminders`, `memory.every`, `skills.every`, `reviews.every`, `prompts.every`, `tasks.every`, `budget.{memory,memory_index,grep,files,file,memory_query,symbols,shell,default}` (`0` = unlimited/default).
            `prompt <name> -- <body>` | `always add|drop PATH[:always|off|N]` | `always mem N[:every]` | `always list`
            `config set <key> <val>` (`0` = unlimited for `grep.max_lines`, `shell.max_lines`, `verify.max_lines`,
            `lsp.max_results`, `outline.max_files`, `symbol_index.max_files`, `symbol_index.defs_per_file`,
            `symbol_index.describe_limit`, `git.status_limit`, `git.diff_limit`, `git.commit_limit`).
# ============================================================
