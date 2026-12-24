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
        "  \u2713 Gate 1 syntax: validated src/studio/Intro.tsx (tsx)",
        "  \u2713 Gate 1 syntax: validated src/studio/Outro.tsx (tsx)",
        "Processing 2 file directive(s)\u2026",
        "  [OK  ] overwrite: src/studio/Intro.tsx (8434 chars, backed up)",
        "  [OK  ] overwrite: src/studio/Outro.tsx (5022 chars, backed up)",
        "Processing 1 shell directive(s)\u2026",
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
