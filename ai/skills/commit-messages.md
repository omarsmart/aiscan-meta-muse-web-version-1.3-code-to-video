---
name: commit-messages
description: Use when ending a change with a `git commit` directive
---

# Commit messages

`git commit <Title> -- <Body>` stages **everything dirty, including untracked
files**, then commits. It needs the confirm key and is skipped if any patch or
overwrite in the same run failed.

- **Title:** imperative, under 72 characters, in the form `type(area): summary`
  (`fix(auth): reject expired refresh tokens`). Types: feat, fix, docs, refactor,
  test, chore.
- **Body:** why the change was made, not what the diff already shows. One or two
  sentences.
- **Put a check before it** (`shell --every <test command>`) so the commit only
  happens when the code works.
- **Last in the file**, after every file and patch directive, followed by
  `confirm <key>`.
- **Look at what is dirty first.** If unrelated work is sitting in the tree it
  will be committed too; ask the user before committing.

Example:

    shell --every pytest -q
    git commit fix(auth): reject expired refresh tokens -- Expiry was compared in local time, so tokens lived up to a day too long.
    confirm REPLACE_WITH_YOUR_KEY
