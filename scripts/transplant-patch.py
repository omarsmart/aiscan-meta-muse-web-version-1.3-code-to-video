import pathlib
import re

api = pathlib.Path("src/real/lib/api.ts")
text = api.read_text()
mock = '''const MOCK_EDITOR_TEXT = [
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
].join("\\n");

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
    return {
      packs: [
        {
          ts: "20261224_010932",
          ext: "txt",
          size: 48213,
          approxTokens: 12053,
          parts: [{ part: 1, name: "pack.txt" }],
        },
      ],
    };
  }
  if (clean.startsWith("/api/packs/") && clean.endsWith("/breakdown")) {
    return {
      totalTokens: 12053,
      signalTokens: 9840,
      signalPct: 82,
      overheadTokens: 2213,
      overheadPct: 18,
      sections: [
        { name: "FILE CONTENTS", tokens: 8120, pct: 67, kind: "files" },
        { name: "PROJECT MEMORY", tokens: 1720, pct: 14, kind: "memory" },
        { name: "TASKS", tokens: 640, pct: 5, kind: "tasks" },
        { name: "GIT STATE", tokens: 520, pct: 4, kind: "git" },
        { name: "SYMBOL INDEX", tokens: 1053, pct: 9, kind: "symbols" },
      ],
      files: [
        { path: "src/studio/Intro.tsx", tokens: 2410, pct: 20 },
        { path: "src/studio/Outro.tsx", tokens: 1480, pct: 12 },
        { path: "src/real/views/run.tsx", tokens: 4230, pct: 35 },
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
      id: 13,
      lines: [
        "$ run #13   [authorized]",
        "  \\u2713 Gate 1 syntax: validated src/studio/Intro.tsx (tsx)",
        "  \\u2713 Gate 1 syntax: validated src/studio/Outro.tsx (tsx)",
        "Processing 2 file directive(s)\\u2026",
        "  [OK  ] overwrite: src/studio/Intro.tsx (8434 chars, backed up)",
        "  [OK  ] overwrite: src/studio/Outro.tsx (5022 chars, backed up)",
        "Processing 1 shell directive(s)\\u2026",
        "INTRO_OK   OUTRO_OK   TSC_OK",
      ],
    };
  }
  if (clean === "/api/run") return { id: 14 };
  if (clean === "/api/lsp/status") return { configured: [], languages: {} };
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
].join("\\n");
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
'''
text2, n = re.subn(
    r"(?:const MOCK_EDITOR_TEXT|export async function request).*?(?=^export const get =)",
    lambda _m: mock,
    text,
    flags=re.DOTALL | re.MULTILINE,
)
assert n == 1, "api request patch failed"
api.write_text(text2)

events = pathlib.Path("src/real/lib/events.tsx")
etext = events.read_text()
etext = etext.replace(
    "const [connected, setConnected] = useState(false);",
    "const [connected, setConnected] = useState(true);",
)
etext = etext.replace(
    "const es = new EventSource('/api/events');",
    "const es = { addEventListener: () => undefined, removeEventListener: () => undefined, close: () => undefined, onerror: null } as unknown as EventSource;",
)
events.write_text(etext)
print("PATCHED api + events")
