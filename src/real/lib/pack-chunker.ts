// @ts-nocheck
import { useEffect, useState } from 'react';
import { fetchPackText } from './api';
import { getPrefNonNeg, setPrefNum } from './prefs';
import { splitPackForPaste as coreSplitPackForPaste, stripDiskChunkBanners } from './paste-chunk-core';

export const PREF_PASTE_LIMIT = 'paste.char_limit';
export const PREFETCH_MAX_BYTES = 4 * 1024 * 1024;

export const PASTE_LIMIT_PRESETS: Array<{ label: string; value: number }> = [
  { label: 'No cap', value: 0 },
  { label: '15k', value: 15000 },
  { label: '30k', value: 30000 },
  { label: '60k', value: 60000 },
  { label: '100k', value: 100000 },
];

export interface PasteChunk {
  part: number;
  total: number;
  text: string;
  rawChars: number;
  approxTokens: number;
}

export function getPasteLimit(): number {
  return getPrefNonNeg(PREF_PASTE_LIMIT, 0);
}

export function setPasteLimit(chars: number): void {
  const clean = Number.isFinite(chars) && chars > 0 ? Math.max(1000, Math.round(chars)) : 0;
  setPrefNum(PREF_PASTE_LIMIT, clean);
}

export function formatCharCap(chars: number): string {
  if (!chars || chars <= 0) return 'No cap';
  return chars >= 1000 ? `${Math.round(chars / 1000)}k` : String(chars);
}

export function usePasteLimit(): [number, (chars: number) => void] {
  const [limit, setLimitState] = useState<number>(() => getPasteLimit());

  useEffect(() => {
    const sync = () => setLimitState(getPasteLimit());
    const onPref = (ev: Event) => {
      const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === PREF_PASTE_LIMIT) sync();
    };
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key === `studio.${PREF_PASTE_LIMIT}`) sync();
    };
    window.addEventListener('studio:pref', onPref as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('studio:pref', onPref as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return [limit, setPasteLimit];
}

// Chunking logic is the single source of truth in paste-chunk-core.ts
// (annotation-free so the Web AI Companion userscript can raw-inject it).
// Re-export the banners/strip helper and the typed splitter for Studio consumers.
export { chunkHeaderBanner, chunkFooterBanner, stripDiskChunkBanners } from './paste-chunk-core';

export const splitPackForPaste = coreSplitPackForPaste as (
  rawText: string,
  charLimit: number,
) => PasteChunk[];

const PART_CACHE_LIMIT = 12;
const FULL_CACHE_LIMIT = 6;
const SPLIT_CACHE_LIMIT = 6;

const partTextCache = new Map<string, { size?: number; text: string }>();
const partTextPromises = new Map<string, Promise<string>>();
const fullTextCache = new Map<string, { size?: number; text: string }>();
const fullTextPromises = new Map<string, Promise<string>>();
const splitPackCache = new Map<string, { size?: number; chunks: PasteChunk[] }>();

function lruSet<V>(map: Map<string, V>, key: string, val: V, limit: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  while (map.size > limit) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function lruGet<T extends { size?: number }>(map: Map<string, T>, key: string, size?: number): T | null {
  const hit = map.get(key);
  if (!hit) return null;
  if (size !== undefined && hit.size !== undefined && hit.size !== size) {
    map.delete(key);
    return null;
  }
  map.delete(key);
  map.set(key, hit);
  return hit;
}

function partsCacheKey(ts: string, ext: 'txt' | 'json', parts: Array<{ part: number }>): string {
  const ordered = parts.length ? parts : [{ part: 1 }];
  return `${ts}.${ext}.${ordered.map((p) => p.part).join(',')}`;
}

export function getCachedPartText(ts: string, ext: 'txt' | 'json', part: number, size?: number): string | null {
  return lruGet(partTextCache, `${ts}.${ext}#${part}`, size)?.text ?? null;
}

export async function fetchPackPartCached(
  ts: string,
  ext: 'txt' | 'json',
  part: number,
  size?: number,
): Promise<string> {
  const key = `${ts}.${ext}#${part}`;
  const cached = getCachedPartText(ts, ext, part, size);
  if (cached !== null) return cached;
  const inflight = partTextPromises.get(key);
  if (inflight) return inflight;
  const req = fetchPackText(ts, ext, part)
    .then((text) => {
      lruSet(partTextCache, key, { size, text }, PART_CACHE_LIMIT);
      return text;
    })
    .finally(() => {
      partTextPromises.delete(key);
    });
  partTextPromises.set(key, req);
  return req;
}

export function getCachedPackText(
  ts: string,
  ext: 'txt' | 'json',
  parts: Array<{ part: number }>,
  size?: number,
): string | null {
  const key = partsCacheKey(ts, ext, parts);
  const fullHit = lruGet(fullTextCache, key, size);
  if (fullHit) return fullHit.text;
  const ordered = parts.length ? parts : [{ part: 1 }];
  if (ordered.length === 1) {
    return getCachedPartText(ts, ext, ordered[0].part, size);
  }
  return null;
}

export async function assemblePackText(
  ts: string,
  ext: 'txt' | 'json',
  parts: Array<{ part: number }>,
  size?: number,
): Promise<string> {
  const key = partsCacheKey(ts, ext, parts);
  const cached = getCachedPackText(ts, ext, parts, size);
  if (cached !== null) return cached;
  const inflight = fullTextPromises.get(key);
  if (inflight) return inflight;
  const ordered = parts.length ? parts : [{ part: 1 }];
  const job = Promise.all(ordered.map((p) => fetchPackPartCached(ts, ext, p.part, size)))
    .then((texts) => {
      const full = texts.length <= 1
        ? (texts[0] || '')
        : texts.map((t) => stripDiskChunkBanners(t)).join('\n');
      lruSet(fullTextCache, key, { size, text: full }, FULL_CACHE_LIMIT);
      return full;
    })
    .finally(() => {
      fullTextPromises.delete(key);
    });
  fullTextPromises.set(key, job);
  return job;
}

export function getCachedSplitPack(
  ts: string,
  ext: 'txt' | 'json',
  parts: Array<{ part: number }>,
  charLimit: number,
  size?: number,
): PasteChunk[] | null {
  const key = `${partsCacheKey(ts, ext, parts)}|${charLimit}`;
  return lruGet(splitPackCache, key, size)?.chunks ?? null;
}

export function splitPackCached(
  ts: string,
  ext: 'txt' | 'json',
  parts: Array<{ part: number }>,
  rawText: string,
  charLimit: number,
  size?: number,
): PasteChunk[] {
  const cached = getCachedSplitPack(ts, ext, parts, charLimit, size);
  if (cached) return cached;
  const chunks = splitPackForPaste(rawText, charLimit);
  lruSet(splitPackCache, `${partsCacheKey(ts, ext, parts)}|${charLimit}`, { size, chunks }, SPLIT_CACHE_LIMIT);
  return chunks;
}

export function prefetchPack(
  pack: { ts: string; ext: 'txt' | 'json'; size: number; parts: Array<{ part: number }> } | null | undefined,
  charLimit = 0,
): void {
  if (!pack || pack.size > PREFETCH_MAX_BYTES) return;
  void assemblePackText(pack.ts, pack.ext, pack.parts, pack.size)
    .then((full) => {
      if (charLimit > 0) splitPackCached(pack.ts, pack.ext, pack.parts, full, charLimit, pack.size);
    })
    .catch(() => { /* best-effort background warmup */ });
}

export function packFilename(ts: string, ext: 'txt' | 'json', part?: number, total?: number): string {
  if (total && total > 1 && part) {
    const pad = String(total).length;
    return `aiscan_pack_${ts}_part${String(part).padStart(pad, '0')}of${total}.${ext}`;
  }
  return `aiscan_pack_${ts}.${ext}`;
}

export function downloadPackFile(ts: string, ext: 'txt' | 'json', text: string, part?: number, total?: number): string {
  const filename = packFilename(ts, ext, part, total);
  const mime = ext === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8';
  const blob = new Blob([text], { type: mime });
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

export function canSharePackFiles(): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false;
    }
    const probe = new File(['ok'], 'probe.txt', { type: 'text/plain' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function sharePackFile(
  ts: string,
  ext: 'txt' | 'json',
  text: string,
  part?: number,
  total?: number,
): Promise<'shared' | 'aborted' | 'unsupported'> {
  if (!canSharePackFiles()) return 'unsupported';
  const filename = packFilename(ts, ext, part, total);
  const mime = ext === 'json' ? 'application/json' : 'text/plain';
  const file = new File([text], filename, { type: mime });
  try {
    await navigator.share({ files: [file], title: filename });
    return 'shared';
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'AbortError') return 'aborted';
    throw cause;
  }
}

export function notifyPackPartCopied(ts: string, ext: string, part: number, total: number): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('studio:pack-copied', { detail: { ts, ext, part, total } }));
  }
}

export function onPackPartCopied(cb: (detail: { ts: string; ext: string; part: number; total: number }) => void): () => void {
  const handler = (ev: Event) => {
    const d = (ev as CustomEvent<{ ts?: string; ext?: string; part?: number; total?: number }>).detail;
    if (d && d.ts && d.ext && d.part && d.total) cb({ ts: d.ts, ext: d.ext, part: d.part, total: d.total });
  };
  window.addEventListener('studio:pack-copied', handler as EventListener);
  return () => window.removeEventListener('studio:pack-copied', handler as EventListener);
}
