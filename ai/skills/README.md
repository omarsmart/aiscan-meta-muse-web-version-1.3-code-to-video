# Skills

Reusable how-to files the AI can load on demand. aiscan lists them in every
pack (SKILLS INDEX); load one with `skill load <name>` in .aiscan, or pin one
with `always add ai/skills/<name>.md`.

Two layouts are supported (this README is ignored):

    ai/skills/<name>/SKILL.md     (Agent Skills style, with frontmatter)
    ai/skills/<name>.md           (flat file)

Frontmatter (optional for flat files):

    ---
    name: build-smart-zip
    description: One line saying when to use this skill
    ---

Per-profile skills go in ai/profiles/<profile>/skills/ and override a shared
skill of the same name. The project's .claude/skills/ is read too.
