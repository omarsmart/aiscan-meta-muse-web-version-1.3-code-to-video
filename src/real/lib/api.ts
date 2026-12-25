// @ts-nocheck
export type JsonObject = Record<string, unknown>;

export class StudioApiError extends Error {
  readonly status: number;
  readonly data: JsonObject;
  readonly hint: string;

  constructor(status: number, data: JsonObject = {}) {
    super(typeof data.error === 'string' ? data.error : `HTTP ${status}`);
    this.name = 'StudioApiError';
    this.status = status;
    this.data = data;
    this.hint = typeof data.hint === 'string' ? data.hint : '';
  }
}

let csrf = '';
let csrfPromise: Promise<string> | null = null;
export const setCsrf = (value: string): void => { csrf = value; };

async function refreshCsrf(): Promise<string> {
  if (!csrfPromise) {
    csrfPromise = getSession()
      .then((session) => (typeof session.csrf === 'string' ? session.csrf : csrf))
      .finally(() => { csrfPromise = null; });
  }
  return csrfPromise;
}

async function ensureCsrf(): Promise<string> {
  return csrf || refreshCsrf();
}

function isBadCsrfError(status: number, data: unknown): boolean {
  return status === 403 && typeof data === 'object' && data !== null && (data as JsonObject).error === 'bad CSRF token';
}

const MOCK_EDITOR_TEXT = [
  "--no-tree",
  "--shell-timeout 600",
  "overwrite src/studio/Intro.tsx <<INTROEOF",
  'import { useThree } from "@react-three/fiber";',
  'import { Video } from "@remotion/media";',
  'import { ThreeCanvas } from "@remotion/three";',
  'import React, { useCallback, useEffect, useMemo, useState } from "react";',
  "import {",
  "  AbsoluteFill,",
  "  interpolate,",
  "  spring,",
  "INTROEOF",
  "overwrite src/studio/Outro.tsx <<OUTROEOF",
  'import React from "react";',
  'import { AbsoluteFill, useCurrentFrame } from "remotion";',
  "OUTROEOF",
  "mem add [in:main] [decision] [video,intro] [imp:4] intro rebuilt hook to fix",
  "shell --every npx remotion still src/index.ts Intro out/intro-150.png --frame=150 && echo INTRO_OK",
].join("\n");

function mockFor(method: string, path: string): unknown {
  const clean = path.split("?")[0];
  if (clean === "/api/session") {
    return {
      version: "studio-1",
      root: "/home/omar-smart/Projects/videos/video-studio",
      rootName: "video-studio",
      profile: "main",
      profiles: ["main"],
      csrf: "mock",
      busy: false,
      hasKey: true,
      auto: false,
      limits: { maxFile: 5242880, maxBody: 10485760 },
    };
  }
  if (clean === "/api/packs") {
    const rows: Array<[string, number]> = [
      ["20261224_202205", 4464], ["20261224_202145", 4472], ["20261224_201741", 4710],
      ["20261224_201649", 4702], ["20261224_201415", 4673], ["20261224_201352", 4638],
      ["20261224_201308", 4783], ["20261224_201224", 4786], ["20261224_201205", 4793],
      ["20261224_200949", 4860], ["20261224_200838", 4884], ["20261224_200811", 4897],
      ["20261224_200512", 4912], ["20261224_195844", 4930], ["20261224_195201", 4955],
      ["20261224_194733", 4981], ["20261224_194102", 5014], ["20261224_193518", 5042],
      ["20261224_192844", 5077], ["20261224_192109", 5103], ["20261224_191452", 5138],
      ["20261224_190731", 5164], ["20261224_185956", 5199], ["20261224_185214", 5226],
    ];
    return {
      packs: rows.map(([ts, approxTokens]) => ({
        ts,
        ext: "txt",
        size: approxTokens * 4,
        approxTokens,
        parts: [{ part: 1, name: "pack.txt" }],
      })),
    };
  }
  if (clean.startsWith("/api/packs/") && clean.endsWith("/breakdown")) {
    return {
      totalTokens: 4464,
      signalTokens: 3660,
      signalPct: 82,
      overheadTokens: 804,
      overheadPct: 18,
      sections: [
        { name: "FILE CONTENTS", tokens: 2990, pct: 67, kind: "files" },
        { name: "PROJECT MEMORY", tokens: 625, pct: 14, kind: "memory" },
        { name: "TASKS", tokens: 223, pct: 5, kind: "tasks" },
        { name: "GIT STATE", tokens: 179, pct: 4, kind: "git" },
        { name: "SYMBOL INDEX", tokens: 447, pct: 10, kind: "symbols" },
      ],
      files: [
        { path: "src/studio/RealPage.tsx", tokens: 892, pct: 20 },
        { path: "src/real/lib/api.ts", tokens: 625, pct: 14 },
        { path: "src/studio/Showcase.tsx", tokens: 446, pct: 10 },
      ],
    };
  }
  if (clean === "/api/aiscan" && method === "GET") {
    return { text: MOCK_EDITOR_TEXT, hasLast: true };
  }
  if (clean === "/api/aiscan/last") {
    return { exists: true, text: MOCK_EDITOR_TEXT };
  }
  if (clean === "/api/aiscan/lint") {
    return {
      directives: [
        { n: 1, verb: "overwrite", target: "src/studio/Intro.tsx", head: "overwrite src/studio/Intro.tsx", start: 0, end: 0 },
        { n: 2, verb: "overwrite", target: "src/studio/Outro.tsx", head: "overwrite src/studio/Outro.tsx", start: 0, end: 0 },
        { n: 3, verb: "mem", head: "mem add [in:main] [decision] [video,intro]", start: 0, end: 0 },
        { n: 4, verb: "shell", head: "shell --every npx remotion still Intro", start: 0, end: 0 },
      ],
      counts: { total: 4, directives: 4, file: 2, files: 2, shell: 1, mem: 1, patch: 0, git: 0 },
      needsKey: true,
      hasConfirm: true,
      wouldAbort: false,
      missingCount: 0,
      abortLimit: 20,
      missingPaths: [],
      warnings: [],
      isAmend: false,
      hasLast: true,
      errors: [],
    };
  }
  if (clean === "/api/run" && method === "GET") {
    return {
      running: false,
      id: 23,
      lines: [
        "$ run #23   [authorized]",
        "Processing 3 directive(s)\u2026",
        "  [OK  ] load: git (HEAD daa249b)",
        "  [OK  ] load: reviews (R1\u2013R6)",
        "  [OK  ] task list: all: 52 task(s)",
        "  [OK  ] load: reviews (R1\u2013R6)",
        "Run summary: 4 applied, 0 skipped (already applied), 0 failed.",
        "Profile:        main (ai/profiles/main)",
        "Scan file:      ai/profiles/main/.aiscan",
        "Content scope:  (empty - no paths in .aiscan)",
        "Tree:           disabled (empty scope)",
        "Rules:          off (no auto-load) \u2014 2 file(s)",
        "Specs:          off (no auto-load) (0 spec(s))",
        "Usage guide:    off (no auto-load)",
        "Important files: off (no auto-load)",
        "Grep commands:  0 (ignore patterns applied)",
        "Memory:         38 visible / 38 total (5 pinned)",
        ".aiscan options: 1 token(s) applied",
        "Output dir:     ai/profiles/main/contexts",
        "Zip dir:        ai/profiles/main/contexts/zips",
        "Max file size:  5.00 MB",
        "Max chunk size: 5.00 MB",
        "Verify:         disabled (set verify.enabled=true)",
        "  detected: quick='npx jest --findRelatedTests {files}'",
        "  detected: full='npx tsc --noEmit && npx jest'",
        "  recipes: aiscan --verify-templates",
        "Scanning project files\u2026",
        "Walking src/real, src/studio\u2026",
        "Found 214 history entries, 52 tasks, 6 reviews",
        "Building context pack\u2026",
        "  - tree: disabled (empty scope)",
        "  - rules: agent.md, project.md",
        "  - specs: 0 spec(s)",
        "  - git log: 20 commit(s), HEAD daa249b",
        "  - task list: all: 52 task(s)",
        "  - reviews: R1\u2013R6",
        "  - memory: 38 visible / 38 total (5 pinned)",
        "  - pack manifest: full listing in pack",
        "  - token estimate: 56,233 / 2,106,000 (2.7%)",
        "  - write: ai/profiles/main/contexts/20261224_190012.txt",
        "  - chunk plan: 1 chunk(s)",
        "  - largest file: src/real/styles.compiled.css",
        "\u2014 finished with exit code 0",
      ],
    };
  }
  if (clean === "/api/run") return { id: 14 };
  if (clean === "/api/history") {
    const paths = ["src/studio/RealPage.tsx", "src/real/lib/api.ts", "src/studio/Showcase.tsx", "src/real/views/agent.tsx", "src/real/views/files.tsx", "src/real/views/git.tsx", "src/real/views/library.tsx", "src/real/views/tasks.tsx", "src/real/views/reviews.tsx", "src/studio/kit.tsx"];
    const reasons = ["agent layout proportions and log below user card", "seed matches real layout", "caption matches screen", "block expanded like real screenshot", "real view transplant", "vibrant palette tokens", "nav indicator polish", "show done by default", "auto select current entry", "margin to look natural"];
    const older = Array.from({ length: 196 }, (_, i) => ({
      hash: ((i + 7) * 2654435761 >>> 0).toString(16).padStart(8, "0") + ((i + 13) * 2246822519 >>> 0).toString(16).padStart(8, "0"),
      path: paths[i % paths.length],
      kind: i % 5 === 4 ? "overwrite" : "patch",
      at: new Date(Date.UTC(2026, 11, 24, 18, 50) - i * 37 * 60000).toISOString(),
      reason: reasons[i % reasons.length],
      pairs: i % 5 === 4 ? undefined : (i % 3) + 1,
      revertible: true,
    }));
    return {
      total: 217,
      entries: [
        { hash: "d6d079cf000000000000000000000001", path: "src/real/components/agent-timeline.tsx", kind: "patch", at: "2026-12-24T19:17:53.000000+00:00", reason: "block expanded like real screenshot", pairs: 1, revertible: true },
        { hash: "eda7db95f4a600000000000000000002", path: "src/studio/RealPage.tsx", kind: "patch", at: "2026-12-24T19:16:53.928718+00:00", reason: "agent layout proportions and log below user card", pairs: 3, revertible: true },
        { hash: "b43ad6b9000000000000000000000003", path: "src/real/lib/api.ts", kind: "patch", at: "2026-12-24T19:16:20.000000+00:00", reason: "agent seed matches real layout", pairs: 2, revertible: true },
        { hash: "649ec66c000000000000000000000004", path: "src/studio/RealPage.tsx", kind: "patch", at: "2026-12-24T19:06:53.000000+00:00", reason: "agent float log below user card", pairs: 1, revertible: true },
        ...older,
      ],
    };
  }
  if (clean === "/api/history-old-seed") {
    return {
      total: 214,
      entries: [
        { hash: "6cd30502a1b2c3d4e5f60718293a4b5c", path: "src/studio/RealPage.tsx", kind: "patch", at: "2026-12-24T14:25:00+01:00", reason: "chip never wraps", pairs: 1, revertible: true },
        { hash: "88f743d7a1b2c3d4e5f60718293a4b5c", path: "src/studio/Finale.tsx", kind: "overwrite", at: "2026-12-24T14:02:00+01:00", reason: "file create, 19213 bytes", revertible: true },
        { hash: "595f1a4fa1b2c3d4e5f60718293a4b5c", path: "src/studio/Finale.tsx", kind: "overwrite", at: "2026-12-24T14:10:00+01:00", reason: "file create, 12254 bytes", revertible: true },
        { hash: "cc7d7b9ea1b2c3d4e5f60718293a4b5c", path: "src/studio/Showcase.tsx", kind: "patch", at: "2026-12-24T14:10:00+01:00", reason: "finale after settings", pairs: 1, revertible: true },
        { hash: "dd29bf22a1b2c3d4e5f60718293a4b5c", path: "src/studio/ContextSafe.tsx", kind: "patch", at: "2026-12-24T13:52:00+01:00", reason: "context panel below subheading", pairs: 1, revertible: true },
        { hash: "cb4af144a1b2c3d4e5f60718293a4b5c", path: "src/studio/Showcase.tsx", kind: "overwrite", at: "2026-12-24T13:52:00+01:00", reason: "file create, 21930 bytes", revertible: true },
        { hash: "82fb77b1a1b2c3d4e5f60718293a4b5c", path: "src/studio/RealPage.tsx", kind: "patch", at: "2026-12-24T13:47:00+01:00", reason: "run scene imports", pairs: 1, revertible: true },
        { hash: "a90deda0a1b2c3d4e5f60718293a4b5c", path: "src/studio/MemoryModes.tsx", kind: "overwrite", at: "2026-12-24T13:36:00+01:00", reason: "memory modes scene", revertible: true },
        { hash: "7664202aa1b2c3d4e5f60718293a4b5c", path: "src/real/views/run.tsx", kind: "overwrite", at: "2026-12-24T03:12:00+01:00", reason: "real Run transplant", revertible: true },
        { hash: "d5eabad0a1b2c3d4e5f60718293a4b5c", path: "src/studio/Outro.tsx", kind: "overwrite", at: "2026-12-24T03:12:00+01:00", reason: "outro credit", revertible: true },
      ],
    };
  }
  if (clean.startsWith("/api/history/") && clean.endsWith("/diff")) {
    return {
      kind: "patch",
      path: "src/studio/RealPage.tsx",
      note: "agent layout proportions and log below user card",
      diff: [
        "--- src/studio/RealPage.tsx pair 1 (find)",
        "+++ src/studio/RealPage.tsx pair 1 (replace)",
        "@@ -1 +1 @@",
        '-    ".studio-shell .agent-float-log { left:auto !important; right:16px !important; top:58px !important; width:408px !important; height:318px !important; border:1px solid rgba(201,194,255,0.55) !important; border-radius:16px !important; background:rgba(13,13,36,0.96) !important; box-shadow:0 24px 60px rgba(0,0,0,0.55), 0 0 44px rgba(124,108,255,0.35) !important; }",',
        '+    ".studio-shell .agent-float-log { left:auto !important; right:16px !important; top:252px !important; width:324px !important; height:300px !important; border:1px solid rgba(201,194,255,0.55) !important; border-radius:16px !important; background:rgba(13,13,36,0.90) !important; box-shadow:0 24px 60px rgba(0,0,0,0.55), 0 0 44px rgba(124,108,255,0.35) !important; }",',
        "--- src/studio/RealPage.tsx pair 2 (find)",
        "+++ src/studio/RealPage.tsx pair 2 (replace)",
        "@@ -1 +1,4 @@",
        '-    ".studio-shell .agent-timeline { padding-right:442px !important; }",',
        '+    ".studio-shell .agent-timeline { padding-right:356px !important; }",',
        '+    ".studio-shell .agent-card-user { width:min(556px,100%) !important; margin-right:-356px !important; }",',
        '+    ".studio-shell .agent-card-agent { width:min(1020px,100%) !important; max-width:min(1020px,100%) !important; }",',
        '+    ".studio-shell .agent-outcome-pill { width:min(1020px,100%) !important; max-width:min(1020px,100%) !important; }",',
        "--- src/studio/RealPage.tsx pair 3 (find)",
        "+++ src/studio/RealPage.tsx pair 3 (replace)",
        "@@ -1 +1 @@",
        '-    ".studio-shell .agent-float-log { right:16px !important; }",',
        '+    ".studio-shell .agent-float-log { right:40px !important; }",',
      ].join("\n"),
    };
  }
  if (clean === "/api/skills") {
    return {
      skills: [
        { name: "commit-messages", description: "Write clean, conventional commit messages with a clear subject and a body that explains why, not just what.", scope: "shared", path: "ai/skills/commit-messages.md" },
        { name: "debugging", description: "A disciplined debugging workflow: reproduce first, isolate the cause, fix the root, verify the fix.", scope: "shared", path: "ai/skills/debugging.md" },
        { name: "lsp-debugging", description: "Diagnose why LSP features (diagnostics, hover, go-to-definition) are not working, and restore them.", scope: "shared", path: "ai/skills/lsp-debugging.md" },
        { name: "refactor-safely", description: "Refactor in small, verifiable steps that keep behavior identical and tests green at every step.", scope: "shared", path: "ai/skills/refactor-safely.md" },
        ...["aiscan", "aiscan-pack-lean", "aiscan-review", "cadence", "remotion-video", "expo-app", "code-review", "testing", "documentation", "api-design", "database-design", "security-review", "performance", "accessibility", "git-workflow", "release-notes", "migration", "error-handling", "logging", "caching", "queues", "auth", "payments", "file-uploads", "search", "notifications", "deployment", "docker", "ci-cd", "typescript", "react", "nextjs", "python", "laravel"].map((name) => ({ name, description: "Shared AiScan skill, loadable by name.", scope: "shared", path: "ai/skills/" + name + ".md" })),
      ],
    };
  }
  if (clean === "/api/starter") {
    return {
      missing: 0,
      files: [
        { path: "AGENTS.md", exists: true },
        { path: "ai/config.json", exists: true },
        { path: ".aiignore", exists: true },
        { path: ".gitignore", exists: true },
        { path: "ai/profiles/main/rules/agent.md", exists: true },
        { path: "ai/profiles/main/rules/project.md", exists: true },
        { path: "ai/skills/commit-messages.md", exists: true },
        { path: "ai/skills/debugging.md", exists: true },
        { path: "ai/skills/lsp-debugging.md", exists: true },
        { path: "ai/skills/refactor-safely.md", exists: true },
        { path: "ai/templates/sample.aiscan", exists: true },
        { path: "ai/templates/review.aiscan", exists: true },
      ],
    };
  }
  if (clean.includes("prompts")) {
    return {
      total: 1,
      prompts: [
        { id: "UP1", ts: "2026-12-24T01:12:00+01:00", text: "i want to build a school management system with next.js but first tell me what features a school management system needs to have and the database structure needed for it" },
      ],
    };
  }
  if (clean === "/api/reviews") {
    if (path.includes("view=overview")) {
      return {
        stats: { total: 2, findings_per_review: 0, cycles: 0, human_overrides: 0, by_status: { "not-reviewed": 2 }, by_severity: {}, by_model: {} },
        reviews: [
          { id: "R1", status: "not-reviewed", title: "feat(video): vibrant companion automation intro outro showcase", cycles: 0, commit: { hash: "47b1b9f", subject: "feat(video): vibrant companion automation intro outro showcase" }, files: [], open_findings_count: 0, findings: [] },
          { id: "R2", status: "not-reviewed", title: "chore(video): remove starter Scene composition", cycles: 0, commit: { hash: "a90deda", subject: "chore(video): remove starter Scene composition" }, files: [], open_findings_count: 0, findings: [] },
        ],
      };
    }
    return {
      stats: {
        total: 6,
        findings_per_review: 1.8,
        cycles: 6,
        human_overrides: 0,
        by_status: { patched: 3, "not-reviewed": 2, fixing: 1 },
        by_severity: { medium: 7, low: 4 },
        by_model: { "gpt-4o": { reviews: 2, findings: 6 }, "claude-sonnet-4-5": { reviews: 2, findings: 6 }, "Muse Spark 1.3": { reviews: 1, findings: 5 } },
      },
      reviews: [
        {
          id: "R1", status: "not-reviewed", title: "feat(review): wire review directives end-to-end + fix findings heredoc extraction",
          cycles: 0, commit: { hash: "679e44", subject: "feat(review): wire review directives end-to-end + fix findings heredoc extraction" },
          files: [], open_findings_count: 0, findings: [],
        },
        {
          id: "R2", status: "patched", title: "feat(studio): add T30 studio review interface and API routes",
          run: 577, cycles: 1, commit: { hash: "ecf7a19", subject: "feat(studio): add T30 studio review interface and API routes" },
          reviewer: { model: "gpt-4o" }, fixer: { model: "claude-sonnet-4-5" },
          files: [
            { path: "aiscan/studio/reviews.py", kind: "patch" },
            { path: "aiscan/studio/server.py", kind: "patch" },
            { path: "aiscan/review.py", kind: "patch" },
            { path: "studio/src/views/reviews.tsx", kind: "patch" },
            { path: "tests/test_reviews.py", kind: "patch" },
          ],
          open_findings_count: 0,
          findings: [
            { id: "F1", status: "resolved", severity: "medium", title: "Open findings count did not refresh after patch", file: "studio/src/views/reviews.tsx", line: 117 },
            { id: "F2", status: "resolved", severity: "medium", title: "Payload dialog did not close on Escape", file: "studio/src/views/reviews.tsx", line: 108 },
            { id: "F3", status: "resolved", severity: "low", title: "Actor filter missed fixer-only models", file: "studio/src/views/reviews.tsx", line: 145 },
            { id: "F4", status: "resolved", severity: "low", title: "Diff route accepted unknown review id", file: "aiscan/studio/reviews.py", line: 64 },
          ],
          reviewer_brief: [
            "# REVIEW R2 — patched",
            "Commit ecf7a19 · branch main · run 577",
            "Subject: feat(studio): add T30 studio review interface and API routes",
            "",
            "## YOUR ROLE: REVIEWER",
            "Declare your own model name (\"<your-exact-model-id>\"). Do NOT use",
            "placeholder names; it is required on every review mutation.",
            "",
            "## WORKFLOW (SCAN FIRST IF NEEDED, THEN REVIEW)",
            "1. **Need surrounding lines, full files, or omitted diffs first?**",
            "   Output ONLY a read-only `.aiscan` scan block (NO `confirm`, NO `review` lines).",
            "   The user runs it and pastes back a context pack with those exact files/slices:",
            "```aiscan",
            "--no-tree",
            "--just-files",
            "path/to/file ...",
            "```",
          ].join("\n"),
          fixer_brief: [
            "# REVIEW R2 — patched",
            "Commit ecf7a19 · branch main · run 577",
            "Subject: feat(studio): add T30 studio review interface and API routes",
            "",
            "## YOUR ROLE: FIXER",
            "Apply fixes for open findings only, then mark each finding patched",
            "with your exact model name.",
          ].join("\n"),
        },
        {
          id: "R3", status: "patched", title: "feat(skills): add reviewer and fixer start skills",
          cycles: 1, commit: { hash: "45894d", subject: "feat(skills): add reviewer and fixer start skills" },
          reviewer: { model: "claude-sonnet-4-20250514" }, fixer: { model: "ai-fixer-self-attested" },
          files: [{ path: "ai/skills/reviewer.md", kind: "patch" }, { path: "ai/skills/fixer.md", kind: "patch" }],
          open_findings_count: 0, findings: [],
        },
        {
          id: "R4", status: "patched", title: "fix(review): improve harness UX for AI agents",
          cycles: 1, commit: { hash: "499b84", subject: "fix(review): improve harness UX for AI agents" },
          reviewer: { model: "gpt-4o" }, fixer: { model: "claude-sonnet-4-5" },
          files: [{ path: "aiscan/review.py", kind: "patch" }],
          open_findings_count: 0, findings: [],
        },
        {
          id: "R5", status: "fixing", title: "update",
          cycles: 1, commit: { hash: "e7e1b8", subject: "update" },
          reviewer: { model: "Muse Spark 1.3" }, fixer: { model: "Manus" },
          files: [], open_findings_count: 5,
          findings: [
            { id: "F1", status: "open", severity: "medium", title: "Finding 1 awaiting fix", file: "aiscan/review.py", line: 1 },
            { id: "F2", status: "open", severity: "medium", title: "Finding 2 awaiting fix", file: "aiscan/review.py", line: 2 },
            { id: "F3", status: "open", severity: "medium", title: "Finding 3 awaiting fix", file: "aiscan/review.py", line: 3 },
            { id: "F4", status: "open", severity: "low", title: "Finding 4 awaiting fix", file: "aiscan/review.py", line: 4 },
            { id: "F5", status: "open", severity: "low", title: "Finding 5 awaiting fix", file: "aiscan/review.py", line: 5 },
          ],
        },
        {
          id: "R6", status: "not-reviewed", title: "docs(amend): enforce amend-only anchor recovery",
          cycles: 0, commit: { hash: "bafbfe", subject: "docs(amend): enforce amend-only anchor recovery" },
          files: [], open_findings_count: 0, findings: [],
        },
      ],
    };
  }
  if (clean === "/api/reviews-old-seed") {
    return {
      stats: {
        total: 3,
        findings_per_review: 1.7,
        cycles: 5,
        human_overrides: 1,
        by_status: { patched: 2, reviewed: 1 },
        by_severity: { high: 1, medium: 3, low: 1 },
        by_model: { "Muse Spark 1.3": { reviews: 3, findings: 5 } },
      },
      reviews: [
        {
          id: "R2", status: "patched", title: "Blueprint scenes: captions must match screen",
          created: "2026-12-24T13:02:00+01:00", updated: "2026-12-24T13:52:00+01:00", run: 13, cycles: 2,
          commit: { hash: "a90deda", subject: "feat(video): blueprint scenes" },
          origin: { model: "Muse Spark 1.3" }, reviewer: { model: "Muse Spark 1.3" }, fixer: { model: "Muse Spark 1.3" },
          files: [{ path: "src/studio/RealPage.tsx", kind: "patch" }, { path: "src/studio/ContextSafe.tsx", kind: "patch" }],
          open_findings_count: 0,
          findings: [
            { id: "F1", status: "resolved", severity: "high", title: "Automation claim sat on manual Run scene", file: "src/studio/RealPage.tsx", line: 210 },
            { id: "F2", status: "resolved", severity: "medium", title: "Context panel overlapped subheading", file: "src/studio/ContextSafe.tsx", line: 64 },
          ],
        },
        {
          id: "R1", status: "patched", title: "Intro and outro: credit line and palette",
          created: "2026-12-24T03:12:00+01:00", updated: "2026-12-24T12:41:00+01:00", run: 9, cycles: 2,
          commit: { hash: "7664202", subject: "feat(studio): real Run transplant" },
          origin: { model: "Muse Spark 1.3" }, reviewer: { model: "Muse Spark 1.3" }, fixer: { model: "Muse Spark 1.3" },
          files: [{ path: "src/studio/Intro.tsx", kind: "overwrite" }, { path: "src/studio/Outro.tsx", kind: "overwrite" }],
          open_findings_count: 0,
          findings: [
            { id: "F1", status: "resolved", severity: "medium", title: "Muted palette, icons read low quality", file: "src/studio/Intro.tsx", line: 40 },
            { id: "F2", status: "waived", severity: "low", title: "Hook pacing, accepted by human", file: "src/studio/Intro.tsx", line: 88 },
          ],
        },
        {
          id: "R3", status: "reviewed", title: "Invented pages vs real components",
          created: "2026-12-24T14:11:00+01:00", updated: "2026-12-24T14:29:00+01:00", run: 14, cycles: 1,
          origin: { model: "Muse Spark 1.3" }, reviewer: { model: "Muse Spark 1.3" },
          files: [{ path: "src/studio/Finale.tsx", kind: "overwrite" }, { path: "src/studio/Showcase.tsx", kind: "overwrite" }],
          open_findings_count: 1,
          findings: [
            { id: "F1", status: "open", severity: "medium", title: "History, Library, Reviews must be real views, cards must not clip", file: "src/studio/Finale.tsx", line: 1 },
          ],
        },
      ],
    };
  }
  if (clean.startsWith("/api/reviews/") && clean.includes("/diff")) {
    return { note: "finding diff", diff: ["--- a/src/studio/RealPage.tsx", "+++ b/src/studio/RealPage.tsx", "@@ Chip @@", "-    display: \"inline-block\",", "+    display: \"inline-flex\", flexShrink: 0,"].join("\n") };
  }
  if (clean === "/api/automation/status") {
    return {
      configured: true, enabled: true, provider: "arena", model: "deepseek-v4p1-flash-1214",
      defaults: { provider: "arena", model: "deepseek-v4p1-flash-1214" },
      providers: [
        { id: "arena", name: "arena", label: "Arena", models: ["deepseek-v4p1-flash-1214"], key_source: "env:ARENA_API_KEY", key_env: "ARENA_API_KEY", env: "ARENA_API_KEY", has_key: true, key_present: true, configured: true, public_models: true, base_url: "https://api.arena.ai/v1" },
        { id: "openai", name: "openai", label: "OpenAI", models: ["gpt-5.2"], key_source: "env:OPENAI_API_KEY", key_env: "OPENAI_API_KEY", env: "OPENAI_API_KEY", has_key: true, key_present: true, configured: true, public_models: true, base_url: "https://api.openai.com/v1" },
        { id: "gemini", name: "gemini", label: "Gemini", models: ["gemini-3-pro"], key_source: "env:GEMINI_API_KEY", key_env: "GEMINI_API_KEY", env: "GEMINI_API_KEY", has_key: true, key_present: true, configured: true, public_models: true, base_url: "https://generativelanguage.googleapis.com/v1beta" },
        { id: "openrouter", name: "openrouter", label: "OpenRouter", models: ["claude-sonnet-4.5"], key_source: "env:OPENROUTER_API_KEY", key_env: "OPENROUTER_API_KEY", env: "OPENROUTER_API_KEY", has_key: true, key_present: true, configured: true, public_models: true, base_url: "https://openrouter.ai/api/v1" },
        { id: "anthropic", name: "anthropic", label: "Anthropic", models: ["claude-sonnet-4.5"], key_source: "env:ANTHROPIC_API_KEY", key_env: "ANTHROPIC_API_KEY", env: "ANTHROPIC_API_KEY", has_key: true, key_present: true, configured: true, public_models: true, base_url: "https://api.anthropic.com/v1" },
      ],
      state: "idle", running: false, workflow: "supervised", mode: "autopilot",
      pending: null, approval: null, transcript: [],
      modes: ["supervised", "autopilot", "plan-only"],
      workflows: ["task", "start", "continue"],
      manualPack: null,
      session: {
        id: "showcase-polish",
        goal: "Inspect and tell me latest works and open tasks",
        mode: "autopilot", workflow: "task", provider: "arena", model: "deepseek-v4p1-flash-1214",
        transcript: "showcase-polish.jsonl", imported: false, status: "done", reason: "",
        turns: 24, totalTokens: 26381, pricedTurns: 0, unpricedTurns: 24,
        costTotal: null,
        ledger: ["run #23 OK"],
        lastBlock: "--no-tree\nload git\nload reviews\ntask list all\nload reviews",
        replyText: "Hi — the pack already answers most of this.", started: 1766600000000, pending: null,
      },
      transcripts: [
        { file: "showcase-polish.jsonl", sessionId: "showcase-polish", goal: "Inspect and tell me latest works and open tasks", mode: "autopilot", workflow: "task", status: "done", reason: "", turns: 24, totalTokens: 26381, lastBlock: "--no-tree\nload git\nload reviews\ntask list all\nload reviews" },
        { file: "companion-collapse.jsonl", sessionId: "companion-collapse", goal: "Companion collapse fix", mode: "supervised", workflow: "task", status: "done", reason: "", turns: 3, totalTokens: 28410, lastBlock: "--no-tree\nshell --every grep -n collapse src/studio/RealPage.tsx" },
      ],
      events: [], files: [],
      usage: { tokens: 13067, runs: 5 }, ejectable: true,
    };
  }
  if (clean === "/api/automation/transcript") {
    return {
      file: "showcase-polish.jsonl",
      events: [
        { event: "user_message", turn: 23, workflow: "task", mode: "autopilot",
          text: "hi, inspect and tell me latest works and open tasks" },
        { event: "model_reply", turn: 23, model: "accounts/fireworks/models/deepseek-v4p1-flash-1214",
          total_tokens: 20125,
          prose: "The pack is fresh (HEAD `daa249b`, 52 tasks, reviews R1–R6, git status clean-ish with modified `.aiscan` state files). Let me pull the git log, task list, and reviews to see the latest work and open tasks.",
          block: "--no-tree\nload git\nload reviews\ntask list all\nload reviews",
          verbs: ["load", "load", "task"], kinds: ["read", "state"] },
        { event: "run_outcome", turn: 23, ok: true,
          summary: "exit 0, pack 20261224_190012.txt" },
        { event: "model_reply", turn: 24, model: "accounts/fireworks/models/deepseek-v4p1-flash-1214",
          total_tokens: 24555,
          prose: "Hi — the pack already answers most of this, so here it is from the fresh data (HEAD \u0060daa249b\u0060, task list \u0060all: 52 task(s)\u0060, reviews R1–R6):\n\n**Latest work (newest → oldest)**\n- \u0060daa249b\u0060 — fix(harness): notice superfluous BRE backslash stripping in builtin grep (T138)\n- \u00607248c5f\u0060 — fix(harness): translate BRE grep \u0060\\|\u0060 patterns and catch malformed patch markers\n- \u00605bec129\u0060 — fix(harness): lean run confirmation, scope lock, and manual skip footer (T137)\n- \u00601609489\u0060 — perf(automation): compact guard snapshots in JSONL transcripts (T136)\n- \u006049c98ac\u0060 — fix(automation): pass \u0060--force-pack\u0060 to Studio runner and harden loop/guard\n- \u0060f5f26ba\u0060 — docs(readme): known limitations + companion 2.8.0 (this session's earlier docs commit)\n- \u00609e7fd27\u0060 — \u0022latest phone work\u0022; \u006083b8aa4\u0060 — fix(automation): force pack on write-only turns (T135)\n\nSo the latest thrust is **harness/automation hardening (T135–T138)**: BRE grep \u0060\\|\u0060 translation and superfluous-backslash notice (that's the grep alternation caveat I documented in the README being actually fixed), malformed patch-marker detection, lean run confirmation + scope lock, and compact guard snapshots in transcripts." },
      ],
    };
  }
  if (clean === "/api/automation/models") return { models: ["deepseek-v4p1-flash-1214", "claude-sonnet-4.5", "gpt-5.2", "gemini-3-pro"] };
  if (clean === "/api/tree") {
    const dir = new URLSearchParams(path.split("?")[1] || "").get("path") || "";
    const trees: Record<string, unknown[]> = {
      "": [
        { name: ".agents", path: ".agents", dir: true },
        { name: ".claude", path: ".claude", dir: true },
        { name: "ai", path: "ai", dir: true },
        { name: "node_modules", path: "node_modules", dir: true, ignored: true },
        { name: "public", path: "public", dir: true },
        { name: "scripts", path: "scripts", dir: true },
        { name: "src", path: "src", dir: true },
        { name: "package.json", path: "package.json", dir: false, size: 1710 },
        { name: "README.md", path: "README.md", dir: false, size: 1771 },
        { name: "remotion.config.ts", path: "remotion.config.ts", dir: false, size: 412 },
        { name: "tsconfig.json", path: "tsconfig.json", dir: false, size: 603 },
      ],
      ai: [
        { name: "examples", path: "ai/examples", dir: true },
        { name: "guides", path: "ai/guides", dir: true },
        { name: "profiles", path: "ai/profiles", dir: true },
        { name: "rules", path: "ai/rules", dir: true },
        { name: "skills", path: "ai/skills", dir: true },
        { name: ".aiignore", path: "ai/.aiignore", dir: false, size: 355, ignored: true },
        { name: ".aiscan-active", path: "ai/.aiscan-active", dir: false, size: 5, ignored: true },
        { name: ".aiscan-reference.md", path: "ai/.aiscan-reference.md", dir: false, size: 28672, ignored: true },
        { name: ".aiscan-state.json", path: "ai/.aiscan-state.json", dir: false, size: 475, ignored: true },
        { name: ".aiscan-studio.json", path: "ai/.aiscan-studio.json", dir: false, size: 329, protected: true },
        { name: ".aiscan_gate1_cache.json", path: "ai/.aiscan_gate1_cache.json", dir: false, size: 24576, ignored: true },
        { name: ".aiscan_patches.jsonl", path: "ai/.aiscan_patches.jsonl", dir: false, size: 14336, protected: true },
        { name: "validators.json", path: "ai/validators.json", dir: false, size: 8499, ignored: true },
      ],
      "ai/guides": [
        { name: "usage-full.md", path: "ai/guides/usage-full.md", dir: false, size: 66560, ignored: true },
        { name: "usage-short.md", path: "ai/guides/usage-short.md", dir: false, size: 9318, ignored: true },
      ],
      scripts: [
        { name: "build-studio.mjs", path: "scripts/build-studio.mjs", dir: false, size: 4210 },
        { name: "render.mjs", path: "scripts/render.mjs", dir: false, size: 1830 },
      ],
    };
    return { truncated: false, entries: trees[dir] || [] };
  }
  if (clean === "/api/file") {
    return {
      name: "Showcase.tsx", etag: "mock-etag", eol: "lf", readonly: false, language: "tsx", size: 3323,
      content: [
        "import React from \"react\";",
        "import { AbsoluteFill, Sequence, useCurrentFrame } from \"remotion\";",
        "import { Outro } from \"./Outro\";",
        "import { TitleScene, ProblemScene, TITLE_FRAMES, PROBLEM_FRAMES } from \"./TitleProblem\";",
        "import { ContextScene, SafeScene, CONTEXT_FRAMES, SAFE_FRAMES } from \"./ContextSafe\";",
        "import { ProgressBar } from \"./kit\";",
        "import { MemoryScene, ModesScene, MEMORY_FRAMES, MODES_FRAMES } from \"./MemoryModes\";",
        "import { BridgeScene, ProofScene, FeatureWallScene } from \"./Finale\";",
        "import {",
        "  RealAgent, RealFiles, RealGit, RealHistory, RealLibrary, RealMemory, RealNotes,",
        "  RealOverview, RealPacks, RealReviews, RealRunPage, RealSearch, RealSettings, RealTasks,",
        "} from \"./RealPage\";",
        "",
        "const PAGE_FRAMES = 120;",
        "const AGENT_FRAMES = 180;",
        "export const RUN_FRAMES = 240;",
        "const OutroAny = Outro as React.FC<any>;",
        "export const SHOWCASE_FRAMES =",
        "  TITLE_FRAMES + PROBLEM_FRAMES + RUN_FRAMES + CONTEXT_FRAMES + SAFE_FRAMES +",
        "  MEMORY_FRAMES + MODES_FRAMES + PAGE_FRAMES * 12 + AGENT_FRAMES + 210 + 150 + 150 + 180;",
        "",
        "export const Showcase: React.FC = () => {",
        "  const frame = useCurrentFrame();",
        "  let at = 0;",
        "  const take = (frames: number) => {",
        "    const from = at;",
        "    at += frames;",
        "    return { from, durationInFrames: frames };",
        "  };",
        "  return (",
        "    <AbsoluteFill style={{ backgroundColor: \"#000\" }}>",
      ].join("\n"),
    };
  }
  if (clean === "/api/search") {
    return {
      scanned: 148, truncated: false,
      results: [
        { path: "src/real/views/agent.tsx", line: 17, text: "import { AgentTimeline } from '../components/agent-timeline';", start: 10, end: 15 },
        { path: "src/real/views/agent.tsx", line: 803, text: "<AgentTimeline", start: 1, end: 6 },
        { path: "src/real/components/agent-timeline.tsx", line: 372, text: "export function AgentTimeline({", start: 17, end: 22 },
        { path: "src/studio/RealPage.tsx", line: 79, text: "  agent: [\".aiscan block\", \"Run OK\"],", start: 2, end: 7 },
      ],
    };
  }
  if (clean === "/api/memories") {
    const mk = (id: string, title: string, body: string, category: string, tags: string[], importance: number, pinned: boolean) => ({
      id, title, body, category, tags, importance, pinned, store: "main",
      created: "2026-12-20T10:00:00+01:00", updated: "2026-12-24T14:11:00+01:00",
    });
    return {
      total: 37, pinnedCount: 5, pinnedLimit: 8,
      tags: ["studio", "companion", "video", "decision", "memory", "agent"],
      categories: ["decision", "preference", "fact", "workflow"],
      stores: ["main"], active: ["main"],
      entries: [
        mk("m1", "Real components first", "Blueprint controls pacing and captions only. Page structure, labels and buttons come from the real view source.", "decision", ["studio", "video"], 5, true),
        mk("m2", "No render till polishing done", "Stills only until the user calls polishing complete. Nothing half-hidden at the footer.", "decision", ["video"], 5, true),
        mk("m3", "Companion collapses immediately", "Auto-collapse fires right after the action, never on an idle timer.", "preference", ["companion"], 5, true),
        mk("m4", "Memory is user-owned", "Visible, editable, likable, searchable, exportable via Google Drive sync.", "decision", ["memory"], 5, true),
        mk("m5", "Exact video credit", "Video Made with AiScan x Web version of 【entity-Muse¦canonical_name=Muse】 1.3. Web version describes 【entity-Muse¦canonical_name=Muse】, never AiScan.", "fact", ["video"], 5, true),
        mk("m6", "Never run tsc", "Gate 1 syntax validation via esbuild, plus still renders. That is the check.", "workflow", ["studio"], 4, false),
        mk("m7", "Vibrant palette", "StudioRun colors: #090918, #7c6cff, #c9c2ff, #7ee2a8, #9fd8c9, #ffcf87.", "preference", ["video", "studio"], 4, false),
        mk("m8", "Buttons never wrap", "Nowrap, fixed height, icon and label on one line. Wrapping pills are a fail.", "workflow", ["studio"], 4, false),
      ],
    };
  }
  if (clean === "/api/tasks") {
    if (path.includes("status=open")) {
      const open = [
        { id: "T2", title: "Studio shell and Tasks page", body: "Port design tokens, sidebar shell, task cards with CSS line-clamp.", priority: 1, tags: ["video", "remotion", "pages", "ui"], status: "doing" },
        { id: "T4", title: "Remaining Studio pages: real views and captions", body: "Match every remaining Studio page to its real view.", priority: 2, tags: ["studio", "video"], status: "doing" },
        { id: "T9", title: "Batch 4: Studio page scenes in nav order", body: "Every Studio page as a real component scene, in nav order.", priority: 2, tags: ["studio", "video"], status: "doing" },
        { id: "T10", title: "Batch 5: Bridge, Proof, Feature Wall, Outro, final render", body: "Finish bridge, proof, feature wall and outro with exact credit line.", priority: 3, tags: ["video", "showcase"], status: "doing" },
        { id: "T5", title: "Full showcase sequence and final render", body: "Polish pass, then render full sequence. Render only when user says polishing done.", priority: 3, tags: ["video", "showcase"], status: "todo" },
      ];
      return { tasks: open, entries: open, total: open.length };
    }
    const tasks = [
      { id: "T5", title: "Full showcase sequence and final render", body: "Polish pass, then render full sequence. Render only when user says polishing done.", priority: 5, tags: ["video", "showcase"], status: "todo" },
      { id: "T2", title: "Companion story: buttons and automation", body: "Companion buttons and automation story.", priority: 4, tags: ["companion", "video"], status: "doing" },
      { id: "T4", title: "Manual fallback framing", body: "Manual pasting is the rare fallback.", priority: 4, tags: ["companion", "video"], status: "doing" },
      { id: "T9", title: "Studio page scenes in nav order", body: "Every Studio page as a real component scene, in nav order. Captions must match what is on screen.", priority: 5, tags: ["studio", "video"], status: "doing" },
      { id: "T10", title: "Bridge, proof, feature wall, outro", body: "Finish bridge/proof/feature wall/outro with exact credit line.", priority: 4, tags: ["video", "showcase"], status: "doing" },
      { id: "T1", title: "Verify template renders", body: "", priority: 1, tags: ["video"], status: "done" },
      { id: "T6", title: "Batch 1: title, problem, run", body: "Hook, problem statement, animated run scene.", priority: 1, tags: ["video"], status: "done" },
      { id: "T7", title: "Batch 2: context, safe, memory modes", body: "Context-safe claim and memory mode cards.", priority: 1, tags: ["video"], status: "done" },
      { id: "T8", title: "Batch 3: agent to memory pages", body: "Agent, search, files, library, history, git, packs, overview, settings, memory, tasks, notes, reviews.", priority: 1, tags: ["video"], status: "done" },
      { id: "T3", title: "Outro credit line", body: "Video Made with AiScan x Web version of Claude 1.3", priority: 1, tags: ["video"], status: "done" },
    ];
    return { tasks, entries: tasks, total: tasks.length };
  }
  if (clean === "/api/notes") {
    const notes = [
      { id: "n1", title: "Polish list", content: "Real pages everywhere. Height budgets. Buttons nowrap. Captions match screen.", created: "2026-12-24T14:11:00+01:00", updated: "2026-12-24T14:29:00+01:00", pinned: true, tags: ["video"] },
      { id: "n2", title: "Outro credit", content: "AiScan built by Omar Smart, Founder of AmadeTech. amadetech.kesug.com", created: "2026-12-24T12:41:00+01:00", updated: "2026-12-24T12:41:00+01:00", pinned: true, tags: ["video"] },
      { id: "n3", title: "Companion story", content: "Buttons and automation lead. Manual pasting is a rare fallback, never the headline.", created: "2026-12-23T21:00:00+01:00", updated: "2026-12-23T21:00:00+01:00", pinned: true, tags: ["companion"] },
    ];
    return { notes, entries: notes, total: notes.length };
  }
  if (clean === "/api/git/status") {
    const deleted = new Set(["demo.gif", "public/phone.mp4", "public/tablet.mp4", "public/tasks-screen.mp4", "src/Phone.tsx", "public/favicon.ico", "src/Tablet.tsx", "src/TasksScreen.tsx"]);
    const untracked = new Set(["out/intro.png", "out/agent.png", "out/files.png"]);
    const names = ["ai/.aiscan-studio.json", "ai/.aiscan_gate1_cache.json", "ai/profiles/main/.aiscan", "ai/profiles/main/.aiscan.last", "ai/profiles/main/.aiscan_patches.jsonl", "ai/profiles/main/.aiscan_state.json", "ai/profiles/main/.aiscan_token_state.json", "ai/profiles/main/memories/main.jsonl", "ai/profiles/main/tasks.jsonl", "demo.gif", "public/phone.mp4", "public/tablet.mp4", "public/tasks-screen.mp4", "remotion.config.ts", "src/Phone.tsx", "src/studio/RealPage.tsx", "src/studio/Showcase.tsx", "src/studio/Finale.tsx", "src/studio/TitleProblem.tsx", "src/studio/ContextSafe.tsx", "src/studio/MemoryModes.tsx", "src/studio/kit.tsx", "src/studio/Outro.tsx", "src/real/lib/api.ts", "src/real/views/files.tsx", "src/real/views/agent.tsx", "src/real/views/git.tsx", "src/real/views/library.tsx", "src/real/views/settings.tsx", "src/real/views/search.tsx", "src/real/views/history.tsx", "src/real/views/overview.tsx", "src/real/views/packs.tsx", "src/real/views/reviews.tsx", "src/real/views/notes.tsx", "src/real/views/memory.tsx", "src/real/views/tasks.tsx", "src/real/views/run.tsx", "src/real/components/agent-timeline.tsx", "src/real/components/agent-log-panel.tsx", "src/real/styles.compiled.css", "src/index.ts", "src/Root.tsx", "package.json", "package-lock.json", "tsconfig.json", "README.md", "public/favicon.ico", "src/Tablet.tsx", "src/TasksScreen.tsx", "out/intro.png", "out/agent.png", "out/files.png", "src/real/AppShell.tsx", "src/real/components/sidebar.tsx", "ai/guides/usage-short.md", "ai/skills/remotion-video.md", "scripts/build-studio.mjs", ".gitignore"];
    const files = names.map((path) => untracked.has(path)
      ? { x: "?", y: "?", path, untracked: true }
      : { x: " ", y: deleted.has(path) ? "D" : "M", path });
    return { available: true, branch: "main", track: "origin/main", ahead: 0, behind: 0, hasRemote: true, fetchedAt: null, fetchCooldown: 0, stagedCount: 0, unstagedCount: 56, untrackedCount: 3, clean: false, files };
  }
  if (clean === "/api/git/log") {
    const commits = [
      { hash: "a90deda", subject: "chore(video): remove starter Scene composition", author: "Aiscan x Muse Spark 1.3", when: "18 hours ago" },
      { hash: "47b1b9f", subject: "feat(video): vibrant palette, page frame, progress bar, caption pill", author: "Aiscan x Muse Spark 1.3", when: "18 hours ago" },
      { hash: "c5e0b0f", subject: "fix(video): mock pack text and editor seed", author: "Aiscan x Muse Spark 1.3", when: "19 hours ago" },
      { hash: "7664202", subject: "feat(video): real Run transplant committed", author: "Aiscan x Muse Spark 1.3", when: "19 hours ago" },
      { hash: "63593eb", subject: "feat(video): Intro outro showcase scenes", author: "Aiscan x Muse Spark 1.3", when: "20 hours ago" },
      { hash: "d5eabad", subject: "feat(video): outro credit and builder line", author: "Aiscan x Muse Spark 1.3", when: "20 hours ago" },
    ];
    return { commits };
  }
  if (clean === "/api/git/show") {
    const hash = new URLSearchParams(path.split("?")[1] || "").get("hash") || "47b1b9f";
    return {
      info: {
        hash,
        author: "Aiscan x Muse Spark 1.3",
        email: "codereel@localhost",
        date: "Thu Dec 24 02:36:57 2026 +0100",
        message: "feat(video): vibrant palette, page frame, progress bar, caption pill\n\nVibrant palette tokens, dot-grid page frame with brand header, section label, caption pill and progress bar. Blueprint scenes wired in nav order.",
      },
      stat: " src/studio/kit.tsx      |  84 +++++++++++++++\n src/studio/RealPage.tsx | 210 +++++++++++++++++++++++++++++++\n src/studio/Showcase.tsx |  96 +++++++++++++\n 3 files changed, 340 insertions(+), 50 deletions(-)",
      diff: [
        "diff --git a/src/studio/kit.tsx b/src/studio/kit.tsx",
        "--- a/src/studio/kit.tsx",
        "+++ b/src/studio/kit.tsx",
        "@@ -1,6 +1,12 @@",
        " import React from \"react\";",
        " import { interpolate, useCurrentFrame } from \"remotion\";",
        "+export const PALETTE = {",
        "+  bg: \"#07071a\", violet: \"#7c6cff\", mint: \"#9fd8c9\",",
        "+  amber: \"#ffcf87\", ink: \"#f2f0ff\",",
        "+};",
        "+export const ProgressBar: React.FC = () => {",
        "+  const frame = useCurrentFrame();",
        "+  const p = interpolate(frame, [0, 120], [0, 1]);",
        "+  return <div style={{ width: `${p * 100}%` }} />;",
        "+};",
      ].join("\n"),
    };
  }
  if (clean === "/api/git/diff") {
    return { diff: "diff --git a/src/studio/RealPage.tsx b/src/studio/RealPage.tsx\n--- a/src/studio/RealPage.tsx\n+++ b/src/studio/RealPage.tsx\n@@ -64,7 +64,7 @@\n-  \".studio-shell .agent-float-log { right:16px; }\",\n+  \".studio-shell .agent-float-log { right:40px; }\",\n" };
  }
  if (clean === "/api/tokens") return { used: 36980, estimated: 36980, session: 36980, total: 1000000, limit: 1000000, pct: 3.7, percent: 3.7, warn_pct: 80, run_count: 41, last_pack: 6088 };
  if (clean === "/api/profiles") return { profiles: ["main"], active: "main" };
  if (clean === "/api/profile/active") return { profile: "main", name: "main", active: "main" };
  if (clean === "/api/bridge/info") return { connected: true, version: "1.6.5", companion: true };
  if (clean === "/api/config") {
    const cfg = {
      profile: "main", provider: "arena", model: "deepseek-v4p1-flash-1214",
      companion: { enabled: true, autoPaste: true, autoCollapse: true, autoSend: false, dock: "right" },
      agent: { provider: "arena", workflow: "supervised", model: "deepseek-v4p1-flash-1214" },
      automation: { provider: "arena", workflow: "supervised", enabled: true },
      caps: { session: 1000000, paste: 100000 }, lsp: { enabled: false, languages: {} },
      memory: { pinnedLimit: 8, sync: "google-drive" },
      git: { autoCommit: false, verifyBeforeCommit: true },
      verify: { enabled: false, quick: "", full: "" },
      studio: { theme: "vibrant", lean: true },
      ui: { theme: "vibrant", density: "comfortable" },
      packs: { maxFileSize: 5242880, maxChunkSize: 5242880 },
      search: { maxResults: 200 },
      run: { authorize: true, cap: 0 },
      bridge: { enabled: true, port: 0 },
      providers: {},
      keys: {},
      theme: "vibrant", lean: true, authorize: true,
      effective: {
        auto: false, "run.authorize": true, "studio.lean": true,
        "companion.enabled": true, "companion.auto_collapse": true,
        "agent.workflow": "supervised", "agent.provider": "arena",
        "caps.session": 1000000, "caps.paste": 100000,
        "memory.pinned_limit": 8, "git.verify_before_commit": true,
      },
      groups: [], providers: [], models: [], cadence: [], rows: [], items: [],
      actions: [], keys: [], scopes_list: [], entries: [], fields: [], options: [],
      spec: {
        "run.authorize": ["bool", true, []],
        "studio.lean": ["bool", true, []],
        "companion.enabled": ["bool", true, []],
        "companion.auto_collapse": ["bool", true, []],
        "agent.workflow": ["choice", "supervised", ["supervised", "autonomous"]],
        "agent.provider": ["string", "arena", []],
        "caps.session": ["int", 0, 10000000, 1000000, []],
        "caps.paste": ["int", 0, 1000000, 100000, []],
        "memory.pinned_limit": ["int", 0, 32, 8, []],
        "git.verify_before_commit": ["bool", true, []],
      },
      help: {
        "run.authorize": "Require authorization before a run executes.",
        "studio.lean": "Lean studio layout.",
        "companion.enabled": "Companion dock inside web AI chats.",
        "companion.auto_collapse": "Collapse immediately after an action fires.",
        "agent.workflow": "Supervised or autonomous agent loop.",
        "agent.provider": "Automation provider.",
        "caps.session": "Session token cap.",
        "caps.paste": "Paste size cap.",
        "memory.pinned_limit": "Maximum pinned memories.",
        "git.verify_before_commit": "Verify before commit.",
      },
      scopes: {
        general: { path: "ai/config.json", warnings: [], flat: { "run.authorize": true, "studio.lean": true, "companion.enabled": true, "companion.auto_collapse": true, "agent.workflow": "supervised", "agent.provider": "arena", "caps.session": 1000000, "caps.paste": 100000, "memory.pinned_limit": 8, "git.verify_before_commit": true } },
        profile: { path: "ai/profiles/main/config.json", warnings: [], flat: { "run.authorize": true, "studio.lean": true, "companion.enabled": true, "companion.auto_collapse": true, "agent.workflow": "supervised", "agent.provider": "arena", "caps.session": 1000000, "caps.paste": 100000, "memory.pinned_limit": 8, "git.verify_before_commit": true } },
      },
    };
    return { ...cfg, config: cfg, values: cfg, settings: cfg, groups: cfg };
  }
  if (clean === "/api/overview") return { views: 14, memories: 37, pinned: 5, runs: 214, tokenPct: 4, branch: "main", head: "a90deda" };
  if (clean.startsWith("/api/config/")) return { groups: {}, fields: [], values: {}, config: {} };
  if (clean === "/api/settings") return { config: {}, values: {}, groups: {} };
  if (clean === "/api/lsp/status") return { configured: [], languages: {} };
  if (clean === "/api/cadence") {
    const entry = (path: string, category: string, title: string, mode: string, sizeBytes: number, approxTokens: number, scope = "profile", extra: Record<string, unknown> = {}) => ({
      path, category, title, description: "", scope, mode, explicitMode: mode,
      active: true, exists: true, ok: true, problem: "", sizeBytes, approxTokens, nextIn: mode === "off" ? null : 0, ...extra,
    });
    return {
      entries: [
        entry("ai/guides/usage-short.md", "guides", "Usage Guide (short)", "3", 9296, 2324, "profile"),
        entry("ai/guides/usage-full.md", "guides", "Usage Guide (full)", "off", 66603, 16650, "general", { active: false, ok: false, problem: "too large (66603 bytes > 65536 byte cap)" }),
        entry("ai/.aiscan-reference.md", "guides", "Directives Reference", "off", 29116, 7279, "general"),
        entry("ai/rules/general.md", "rules", "General rules (every profile)", "off", 1200, 300, "general"),
        entry("ai/profiles/main/rules/agent.md", "rules", "Agent Rules", "off", 1604, 401, "profile"),
        entry("ai/profiles/main/rules/project.md", "rules", "Project Rules", "off", 466, 116, "profile"),
        ...(() => {
          const names = ["aiscan", "aiscan-pack-lean", "aiscan-review", "cadence", "remotion-video", "expo-app", "code-review", "testing", "documentation", "api-design", "database-design", "security-review", "performance", "accessibility", "git-workflow", "release-notes", "migration", "error-handling", "logging", "caching", "queues", "auth", "payments", "file-uploads", "search", "notifications", "deployment", "docker", "ci-cd", "typescript", "react", "nextjs", "python", "laravel", "ui-design", "animation", "state-management", "forms"];
          const raw = names.map((_, i) => 800 + ((i * 197) % 900));
          const diff = 65824 - raw.reduce((sum, tok) => sum + tok, 0);
          return names.map((name, i) => {
            const tok = raw[i] + Math.floor(diff / names.length) + (i < diff % names.length ? 1 : 0);
            return entry("ai/skills/" + name + "/SKILL.md", "skills", name, "off", tok * 4, tok, "general");
          });
        })(),
        entry("README.md", "docs", "Project readme", "off", 2940, 735, "general"),
        entry("docs/showcase.md", "docs", "Showcase notes", "off", 4800, 1200, "general"),
      ],
      settings: {
        "usage.every": 3, "rules.every": 0, "tasks.every": 3,
        "usage.short": true, "skills.index": false, "specs.pointers": true,
        "specs.auto_load": false, "build_steps.auto_load": false, "important.auto_load": false,
      },
      mem: { count: 46, every: 1, nextIn: 0 },
      summary: {
        alwaysCount: 0, alwaysTokens: 0, everyCount: 1, everyTokens: 2324,
        dueNextPackTokens: 2324, offCount: 45, offTokens: 92505,
        activeEntries: 1, maxEntries: 60, activeBytes: 9296, maxTotalBytes: 524288,
      },
      nextPack: 27,
      profile: "main",
    };
  }
  if (clean.includes("/find")) {
    const files = ["README.md", "docs/architecture.md", "ai/profiles/main/rules/agent.md", "ai/profiles/main/rules/project.md", "src/studio/Showcase.tsx", "src/studio/RealPage.tsx"];
    return { files, suggestions: files, items: files.map((path) => ({ path, sizeBytes: 4096, approxTokens: 1024 })) };
  }
  if (clean.startsWith("/api/cadence/estimate")) {
    return { path: "", sizeBytes: 48213, totalLines: 812, approxTokens: 12053, start: null, end: null };
  }
  return {};
}

export async function request<T>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
  void body;
  void retried;
  void ensureCsrf;
  void isBadCsrfError;
    return mockFor(method, path) as T;
}
const MOCK_PACK_TEXT = [
  "# ============================================================",
  "# AI CONTEXT PACK",
  "# ============================================================",
  "# Generated: 2026-12-24T01:09:32+00:00",
  "# Root: /home/omar-smart/Projects/videos/video-studio",
  "# Content scope: src/studio/Intro.tsx, src/studio/Outro.tsx",
  "# ============================================================",
  "# STATE PULSE",
  "# ============================================================",
  "branch main, doing T2, reviews none",
  "# ============================================================",
  "# TASKS",
  "# ============================================================",
  "- [doing] T2 Studio shell and Tasks page",
  "- [todo] T3 3D intro and outro",
  "- [todo] T4 Remaining Studio pages",
  "# ============================================================",
  "# FILE CONTENTS",
  "# ============================================================",
  "### src/studio/Intro.tsx",
  'import React from "react";',
  "export const Intro = () => null;",
].join("\n");
if (typeof window !== "undefined" && !(window as unknown as { __mockFetch?: boolean }).__mockFetch) {
  const realFetch = window.fetch.bind(window);
  (window as unknown as { __mockFetch?: boolean }).__mockFetch = true;
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = url.startsWith("http") ? new URL(url).pathname : url.split("?")[0];
    if (path.startsWith("/api/packs/") && !path.endsWith("/breakdown")) {
      return new Response(MOCK_PACK_TEXT, { status: 200, headers: { "Content-Type": "text/plain" } });
    }
    if (path.startsWith("/api/")) {
      return new Response(JSON.stringify(mockFor(init?.method ?? "GET", url)), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return realFetch(input, init);
  }) as typeof window.fetch;
}
export const get = <T>(path: string): Promise<T> => request<T>('GET', path);
export const post = <T>(path: string, body: unknown = {}): Promise<T> => request<T>('POST', path, body);
export const put = <T>(path: string, body: unknown = {}): Promise<T> => request<T>('PUT', path, body);
export const patch = <T>(path: string, body: unknown = {}): Promise<T> => request<T>('PATCH', path, body);
export const del = <T>(path: string): Promise<T> => request<T>('DELETE', path);

export const getCsrf = (): string => csrf;

export const qs = (o: Record<string, unknown>): string =>
  Object.entries(o)
    .filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');

export const fsExportUrl = (path: string, includeIgnored = false): string => {
  const q = qs({ path, ignored: includeIgnored ? 1 : '' });
  return `/api/fs/export?${q}`;
};

export const fsCopy = (paths: string[], destDir: string, conflict = 'fail') =>
  post<{ count: number }>('/api/fs/copy', { paths, dest_dir: destDir, conflict });

export const fsMove = (paths: string[], destDir: string, conflict = 'fail') =>
  post<{ count: number; moved: Array<{ from: string; to: string }> }>('/api/fs/move', { paths, dest_dir: destDir, conflict });

export const fsZip = (paths: string[], dest: string, conflict = 'fail', includeIgnored = false) =>
  post<{ path: string; size: number }>('/api/fs/zip', { paths, dest, conflict, include_ignored: includeIgnored });

export const fsUnzip = (path: string, destDir: string, conflict = 'fail') =>
  post<{ count: number; dest_dir: string }>('/api/fs/unzip', { path, dest_dir: destDir, conflict });

export async function uploadRaw(
  params: { dir: string; relpath: string; conflict: string; extract?: string },
  fileOrBlob: File | Blob,
  retried = false,
): Promise<{ count?: number; path?: string }> {
  const query = qs(params);
  const token = await ensureCsrf();
  const response = await fetch(`/api/fs/upload?${query}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Studio-CSRF': token,
    },
    body: fileOrBlob,
  });
  const contentType = response.headers.get('Content-Type') || '';
  const data: unknown = contentType.includes('json') ? await response.json() : await response.text();
  if (!response.ok) {
    if (!retried && isBadCsrfError(response.status, data)) {
      await refreshCsrf();
      return uploadRaw(params, fileOrBlob, true);
    }
    throw new StudioApiError(
      response.status,
      typeof data === 'object' && data !== null ? (data as JsonObject) : { error: String(data).slice(0, 200) },
    );
  }
  return data as { count?: number; path?: string };
}

export async function skillInspectUploadRaw<T = JsonObject>(
  filename: string,
  fileOrBlob: File | Blob,
  retried = false,
): Promise<T> {
  const query = qs({ name: filename, mode: 'raw' });
  const token = await ensureCsrf();
  const response = await fetch(`/api/skills/inspect-upload?${query}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Studio-CSRF': token,
    },
    body: fileOrBlob,
  });
  const contentType = response.headers.get('Content-Type') || '';
  const data: unknown = contentType.includes('json') ? await response.json() : await response.text();
  if (!response.ok) {
    if (!retried && isBadCsrfError(response.status, data)) {
      await refreshCsrf();
      return skillInspectUploadRaw<T>(filename, fileOrBlob, true);
    }
    throw new StudioApiError(
      response.status,
      typeof data === 'object' && data !== null ? (data as JsonObject) : { error: String(data).slice(0, 200) },
    );
  }
  return data as T;
}

export async function downloadBlob(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  fallbackName = 'download',
  retried = false,
): Promise<string> {
  const headers: Record<string, string> = {};
  if (method !== 'GET') headers['X-Studio-CSRF'] = await ensureCsrf();
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const contentType = response.headers.get('Content-Type') || '';
    const errData: unknown = contentType.includes('json') ? await response.json() : await response.text();
    if (!retried && method !== 'GET' && isBadCsrfError(response.status, errData)) {
      await refreshCsrf();
      return downloadBlob(method, path, body, fallbackName, true);
    }
    throw new StudioApiError(
      response.status,
      typeof errData === 'object' && errData !== null ? (errData as JsonObject) : { error: String(errData || `Download failed: HTTP ${response.status}`).slice(0, 200) },
    );
  }
  const disposition = response.headers.get('Content-Disposition') || '';
  let filename = fallbackName;
  const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
  if (match) {
    try { filename = decodeURIComponent(match[1]); } catch { filename = match[1]; }
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}

export interface StudioSessionLimits {
  maxFile: number;
  maxBody: number;
  maxCadenceEntries?: number;
  maxCadenceTotalBytes?: number;
}

export interface StudioSession {
  version?: string;
  root?: string;
  rootName?: string;
  profile?: string;
  profiles?: string[];
  csrf?: string;
  busy?: boolean;
  hasKey?: boolean;
  auto?: boolean;
  limits?: StudioSessionLimits;
  [key: string]: unknown;
}

export async function getSession(): Promise<StudioSession> {
  const session = await get<StudioSession>('/api/session');
  if (typeof session.csrf === 'string') setCsrf(session.csrf);
  return session;
}

export interface LspServerStatus {
  command: string;
  running: boolean;
  pid: number | null;
  uptime_seconds: number;
  frames: number;
}

export interface LspStatusResponse {
  configured: string[];
  languages: Record<string, LspServerStatus>;
}

export interface LspFrame {
  ts: number;
  direction: 'in' | 'out';
  payload: Record<string, unknown>;
}

export interface LspLogsResponse {
  language: string;
  total_frames: number;
  frames: LspFrame[];
}

export interface RenameDiff {
  path: string;
  edit_count: number;
  diff: string;
}

export interface RenamePreviewResponse {
  ready: boolean;
  file_count: number;
  edit_count: number;
  warnings?: string[];
  diffs?: RenameDiff[];
}

export const getLspStatus = () => get<LspStatusResponse>('/api/lsp/status');
export const getLspLogs = (lang: string, n = 500) => get<LspLogsResponse>(`/api/lsp/logs?${qs({ lang, n })}`);
export const postLspAction = (action: string, language: string) => post('/api/lsp/action', { action, language });
export const postLspRenamePreview = (fqn: string, newName: string) => post<RenamePreviewResponse>('/api/lsp/rename-preview', { fqn, new_name: newName });

// ---- Run / packs / terminal contracts (verified against aiscan/studio/api.py) ----
export interface PackBreakdownSection { name: string; tokens: number; pct: number; kind?: string; }
export interface PackBreakdownFile { path: string; tokens: number; pct: number; }
export interface PackBreakdown {
  totalTokens: number;
  signalTokens?: number;
  signalPct?: number;
  overheadTokens?: number;
  overheadPct?: number;
  sections: PackBreakdownSection[];
  files: PackBreakdownFile[];
}
export interface CadenceEstimate { path: string; sizeBytes: number; totalLines: number; approxTokens: number; start: number | null; end: number | null; }
export interface TerminalResult { rc: number; stdout: string; stderr: string; timeout: boolean; }
export interface RunStatus { running: boolean; id: number; lines: string[]; }

export async function fetchPackText(ts: string, ext: string, part: number): Promise<string> {
  const r = await fetch(`/api/packs/${ts}?${qs({ ext, part })}`, { credentials: 'same-origin' });
  if (!r.ok) throw new StudioApiError(r.status, { error: `HTTP ${r.status}` });
  return r.text();
}
export const getPackBreakdown = (ts: string, ext: string) => get<PackBreakdown>(`/api/packs/${ts}/breakdown?${qs({ ext })}`);
export const estimateCadence = (path: string, start?: number, end?: number) =>
  get<CadenceEstimate>(`/api/cadence/estimate?${qs({ path, start: start ?? '', end: end ?? '' })}`);
export const execTerminal = (command: string, timeout = 30, cwd = '') =>
  post<TerminalResult>('/api/terminal/exec', { command, timeout, cwd });
export const getRunStatus = () => get<RunStatus>('/api/run');
