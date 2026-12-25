import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Boxes, Check, Copy, Download, Eye, FileText, Layers, Loader2, Plug, RefreshCw, Share2, WrapText, X } from 'lucide-react';
import { get, post, StudioApiError } from '../lib/api';
import { buildCompanionUserScript, COMPANION_VERSION } from '../lib/companion-script';
import { useClipboard } from '../lib/clipboard';
import { useStudioTopic } from '../lib/events';
import { Select } from '../components/select';
import {
  assemblePackText,
  canSharePackFiles,
  downloadPackFile,
  fetchPackPartCached,
  formatCharCap,
  getCachedPartText,
  PASTE_LIMIT_PRESETS,
  sharePackFile,
  splitPackCached,
  usePasteLimit,
  type PasteChunk,
} from '../lib/pack-chunker';

interface PackPart {
  part: number;
  name: string;
}

interface PackItem {
  ts: string;
  ext: 'txt' | 'json';
  size: number;
  approxTokens: number;
  parts: PackPart[];
}

interface PacksResponse {
  packs: PackItem[];
}

interface BudgetSection {
  name: string;
  chars: number;
  tokens: number;
  pct: number;
  kind: 'signal' | 'overhead';
}

interface BudgetFile {
  path: string;
  chars: number;
  tokens: number;
  pct: number;
}

interface PackBreakdownResponse {
  totalTokens: number;
  totalChars: number;
  signalTokens: number;
  signalChars: number;
  overheadTokens: number;
  overheadChars: number;
  signalPct: number;
  overheadPct: number;
  sections: BudgetSection[];
  files: BudgetFile[];
}

function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes / 1024;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(val >= 10 ? 0 : 1)} ${units[idx]}`;
}

function fmtTs(ts: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})$/.exec(ts);
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : ts;
}

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof StudioApiError ? `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}` : fallback;
}

export function PacksView() {
  const { copyWithFallback } = useClipboard();
  const [pasteLimit, setPasteLimit] = usePasteLimit();
  const [packs, setPacks] = useState<PackItem[]>([]);
  const [selectedParts, setSelectedParts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [chunkCache, setChunkCache] = useState<Record<string, PasteChunk[]>>({});
  const [copiedSetByKey, setCopiedSetByKey] = useState<Record<string, number[]>>({});
  const [customCapOpen, setCustomCapOpen] = useState(false);
  const [customCapInput, setCustomCapInput] = useState('');
  const [bridgeModal, setBridgeModal] = useState<{ url: string; token: string; runEnabled: boolean; runToken: string; profile: string; rootName: string; assetVersion: string; assetsStale: boolean } | null>(null);
  const [bridgeLoading, setBridgeLoading] = useState(false);

  // View pack text modal
  const [viewModal, setViewModal] = useState<{ pack: PackItem; text: string; part: number; total: number } | null>(null);
  const [viewWrap, setViewWrap] = useState(true);

  // Budget modal
  const [budgetModal, setBudgetModal] = useState<{ pack: PackItem; data: PackBreakdownResponse } | null>(null);

  // Copied indicator
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const loadSeqRef = useRef(0);
  const shareSupported = useMemo(() => canSharePackFiles(), []);

  // Per-row loading keys — a slow pack must not lock every row
  const [viewLoadingKey, setViewLoadingKey] = useState<string | null>(null);
  const [budgetLoadingKey, setBudgetLoadingKey] = useState<string | null>(null);

  useEffect(() => {
    setChunkCache({});
    setCopiedSetByKey({});
    setSelectedParts({});
  }, [pasteLimit]);

  const flashCopied = useCallback((key: string) => {
    setCopiedKey(key);
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2500);
  }, []);

  useEffect(() => () => {
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const res = await get<PacksResponse>('/api/packs');
      if (seq !== loadSeqRef.current) return;
      setPacks(res.packs || []);
    } catch (cause) {
      if (seq !== loadSeqRef.current) return;
      setBanner({ kind: 'error', text: errorMessage(cause, 'Unable to load context packs.') });
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useStudioTopic(['packs', 'profile'], () => {
    void load();
  });

  const partKey = (pack: PackItem) => `${pack.ts}.${pack.ext}`;
  const getTotalParts = (pack: PackItem): number => {
    const cached = chunkCache[partKey(pack)];
    if (cached) return cached.length;
    if (pasteLimit > 0) return Math.max(1, Math.ceil(pack.size / Math.max(200, pasteLimit - 470)));
    return pack.parts.length;
  };
  const getActivePart = (pack: PackItem) => {
    const total = getTotalParts(pack);
    return Math.max(1, Math.min(total, selectedParts[partKey(pack)] || 1));
  };

  const ensureChunks = async (pack: PackItem): Promise<PasteChunk[]> => {
    const key = partKey(pack);
    if (chunkCache[key]) return chunkCache[key];
    const full = await assemblePackText(pack.ts, pack.ext, pack.parts, pack.size);
    const list = splitPackCached(pack.ts, pack.ext, pack.parts, full, pasteLimit, pack.size);
    setChunkCache((prev) => ({ ...prev, [key]: list }));
    return list;
  };

  const openViewModal = async (pack: PackItem) => {
    const partNum = getActivePart(pack);
    setViewLoadingKey(partKey(pack));
    try {
      if (pasteLimit > 0) {
        const list = await ensureChunks(pack);
        const idx = Math.max(0, Math.min(list.length - 1, partNum - 1));
        setViewModal({ pack, text: list[idx].text, part: list[idx].part, total: list.length });
      } else {
        const text = await fetchPackPartCached(pack.ts, pack.ext, Math.min(partNum, pack.parts.length), pack.size);
        setViewModal({ pack, text, part: partNum, total: pack.parts.length });
      }
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to fetch pack text.') });
    } finally {
      setViewLoadingKey(null);
    }
  };

  const copyPackPart = async (pack: PackItem) => {
    const key = partKey(pack);
    const partNum = getActivePart(pack);
    try {
      if (pasteLimit > 0) {
        const list = await ensureChunks(pack);
        const idx = Math.max(0, Math.min(list.length - 1, partNum - 1));
        const active = list[idx];
        const msg = list.length > 1
          ? `Copied part ${active.part}/${list.length}${active.part === list.length ? ' (Final)' : ''} · ${active.text.length.toLocaleString()} chars`
          : `Copied pack ${fmtTs(pack.ts)} (~${active.approxTokens.toLocaleString()} tokens)`;
        const ok = await copyWithFallback(active.text, msg);
        if (!ok) { setBanner({ kind: 'error', text: 'Clipboard copy was blocked.' }); return; }
        flashCopied(`${pack.ts}:${active.part}`);
        setCopiedSetByKey((prev) => {
          const cur = prev[key] || [];
          return cur.includes(active.part) ? prev : { ...prev, [key]: [...cur, active.part] };
        });
        setSelectedParts((prev) => ({ ...prev, [key]: active.part < list.length ? active.part + 1 : 1 }));
        setBanner({ kind: 'ok', text: msg });
        return;
      }
      const pNum = Math.min(partNum, pack.parts.length);
      const cached = getCachedPartText(pack.ts, pack.ext, pNum, pack.size);
      const text = cached !== null ? cached : await fetchPackPartCached(pack.ts, pack.ext, pNum, pack.size);
      const msg = `Copied pack ${fmtTs(pack.ts)} (~${Math.round(text.length / 4).toLocaleString()} tokens)`;
      const ok = await copyWithFallback(text, msg);
      if (!ok) { setBanner({ kind: 'error', text: 'Clipboard copy was blocked.' }); return; }
      flashCopied(`${pack.ts}:${pNum}`);
      if (pack.parts.length > 1) {
        setCopiedSetByKey((prev) => {
          const cur = prev[key] || [];
          return cur.includes(pNum) ? prev : { ...prev, [key]: [...cur, pNum] };
        });
        setSelectedParts((prev) => ({ ...prev, [key]: pNum < pack.parts.length ? pNum + 1 : 1 }));
      }
      setBanner({ kind: 'ok', text: msg });
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Clipboard copy was blocked.') });
    }
  };

  const copyAllParts = async (pack: PackItem) => {
    try {
      const combined = await assemblePackText(pack.ts, pack.ext, pack.parts, pack.size);
      const msg = `Copied all ${pack.parts.length} parts (~${Math.round(combined.length / 4).toLocaleString()} tokens)`;
      const ok = await copyWithFallback(combined, msg);
      if (!ok) { setBanner({ kind: 'error', text: 'Clipboard copy was blocked.' }); return; }
      flashCopied(`${pack.ts}:all`);
      setBanner({ kind: 'ok', text: msg });
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Clipboard copy was blocked.') });
    }
  };

  const downloadRawPack = async (pack: PackItem) => {
    try {
      const full = await assemblePackText(pack.ts, pack.ext, pack.parts, pack.size);
      const name = downloadPackFile(pack.ts, pack.ext, full);
      setBanner({ kind: 'ok', text: `Downloaded ${name}` });
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Download failed.') });
    }
  };

  const shareRawPack = async (pack: PackItem) => {
    try {
      const full = await assemblePackText(pack.ts, pack.ext, pack.parts, pack.size);
      await sharePackFile(pack.ts, pack.ext, full);
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'File share failed.') });
    }
  };

  const openBudgetModal = async (pack: PackItem) => {
    setBudgetLoadingKey(partKey(pack));
    try {
      const data = await get<PackBreakdownResponse>(`/api/packs/${pack.ts}/breakdown?ext=${pack.ext}`);
      setBudgetModal({ pack, data });
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Unable to compute pack breakdown.') });
    } finally {
      setBudgetLoadingKey(null);
    }
  };

  const openBridgeModal = async () => {
    setBridgeLoading(true);
    try {
      const info = await post<{ bridgeToken: string; runEnabled?: boolean; runToken?: string; profile?: string; rootName?: string; assetVersion?: string; assetsStale?: boolean }>('/api/bridge/info', {});
      setBridgeModal({
        url: window.location.origin,
        token: info.bridgeToken,
        runEnabled: Boolean(info.runEnabled),
        runToken: info.runToken || '',
        profile: info.profile || 'unknown',
        rootName: info.rootName || 'unknown',
        assetVersion: info.assetVersion || 'unknown',
        assetsStale: Boolean(info.assetsStale),
      });
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Unable to load bridge configuration.') });
    } finally {
      setBridgeLoading(false);
    }
  };

  const downloadCompanionScript = () => {
    if (!bridgeModal) return;
    const script = buildCompanionUserScript(bridgeModal.url, bridgeModal.token, bridgeModal.runToken, bridgeModal.rootName === 'unknown' ? '' : bridgeModal.rootName, bridgeModal.profile === 'unknown' ? '' : bridgeModal.profile);
    const blob = new Blob([script], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aiscan-companion.user.js';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setBanner({ kind: 'ok', text: `Downloaded companion v${COMPANION_VERSION} from ${bridgeModal.rootName} (${bridgeModal.url})` });
  };

  const copyCompanionScript = async () => {
    if (!bridgeModal) return;
    const script = buildCompanionUserScript(bridgeModal.url, bridgeModal.token, bridgeModal.runToken, bridgeModal.rootName === 'unknown' ? '' : bridgeModal.rootName, bridgeModal.profile === 'unknown' ? '' : bridgeModal.profile);
    const ok = await copyWithFallback(script, `Copied companion v${COMPANION_VERSION} from ${bridgeModal.rootName} (${bridgeModal.url})`);
    if (!ok) setBanner({ kind: 'error', text: 'Clipboard copy was blocked.' });
  };

  // Close modals with Escape + backdrop click
  useEffect(() => {
    if (!viewModal && !budgetModal && !bridgeModal && !customCapOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setViewModal(null);
        setBudgetModal(null);
        setBridgeModal(null);
        setCustomCapOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewModal, budgetModal, bridgeModal, customCapOpen]);

  return (
    <section className="flex h-full min-h-0 flex-col gap-3" aria-labelledby="packs-title">
      <header className="flex shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Boxes size={14} className="shrink-0 text-[var(--accent-strong)]" />
          <h1 id="packs-title" className="truncate text-base font-semibold tracking-[-.01em] text-[var(--text)]">Packs</h1>
          <span className="shrink-0 rounded-full border border-[var(--line)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)]">{packs.length}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={bridgeLoading}
            onClick={() => void openBridgeModal()}
            title="Auto-attach packs straight into ChatGPT / Claude / Gemini (no download/upload)"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 text-xs text-[var(--text)] transition hover:bg-white/10 disabled:opacity-50"
          >
            {bridgeLoading ? <Loader2 size={13} className="animate-spin" /> : <Plug size={13} />}
            <span className="hidden sm:inline">Web AI Bridge</span>
          </button>
          <Select
            aria-label="Paste char limit"
            title="Auto-split copied packs above this char limit with Part N/N wait/final guards"
            value={pasteLimit > 0 && !PASTE_LIMIT_PRESETS.some((p) => p.value === pasteLimit) ? 'custom_val' : String(pasteLimit)}
            onChange={(v) => {
              if (v === 'custom') {
                setCustomCapInput(String(pasteLimit || 30000));
                setCustomCapOpen(true);
                return;
              }
              if (v === 'custom_val') return;
              setPasteLimit(Number(v));
            }}
            options={[
              ...PASTE_LIMIT_PRESETS.map((p) => ({ value: String(p.value), label: `Paste cap: ${p.label}` })),
              ...(pasteLimit > 0 && !PASTE_LIMIT_PRESETS.some((p) => p.value === pasteLimit)
                ? [{ value: 'custom_val', label: `Paste cap: ${formatCharCap(pasteLimit)}` }]
                : []),
              { value: 'custom', label: 'Custom…' },
            ]}
            className="h-8 text-xs"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            aria-label="Refresh packs"
            title="Refresh packs"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </header>

      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex shrink-0 items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm ${
            banner.kind === 'error'
              ? 'border-pink-400/40 bg-pink-400/10 text-pink-200'
              : 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.kind === 'error' && <AlertCircle size={15} />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="rounded p-1 hover:bg-white/10" aria-label="Dismiss message">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-4 space-y-3">
          {loading && !packs.length ? (
            <div className="flex items-center gap-2 py-12 text-sm text-[var(--muted)]">
              <Loader2 size={16} className="animate-spin" />
              Loading context packs…
            </div>
          ) : packs.length ? (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                <table className="w-full text-left text-xs" aria-label="Context packs">
                  <thead className="border-b border-[var(--line)] text-[var(--muted)]">
                    <tr>
                      <th className="py-2.5 pl-4 pr-2 font-mono">When</th>
                      <th className="py-2.5 px-3">Format</th>
                      <th className="py-2.5 px-3">Size</th>
                      <th className="py-2.5 px-3">~Tokens</th>
                      <th className="py-2.5 pl-2 pr-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {packs.map((p) => {
                      const partNum = getActivePart(p);
                      const totalParts = getTotalParts(p);
                      const key = partKey(p);
                      const copiedList = copiedSetByKey[key] || [];
                      const partCopied = copiedKey === `${p.ts}:${partNum}`;
                      const allCopied = copiedKey === `${p.ts}:all`;
                      const rowLoading = viewLoadingKey === key;
                      return (
                        <tr key={`${p.ts}.${p.ext}`} className="hover:bg-white/5">
                          <td className="py-2.5 pl-4 pr-2 font-mono text-[var(--accent-strong)] whitespace-nowrap">{fmtTs(p.ts)}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{p.ext}{totalParts > 1 ? ` ×${totalParts}` : ''}</td>
                          <td className="py-2.5 px-3 text-[var(--muted)] whitespace-nowrap">{fmtBytes(p.size)}</td>
                          <td className="py-2.5 px-3 text-[var(--muted)] whitespace-nowrap">~{p.approxTokens.toLocaleString()}</td>
                          <td className="py-2.5 pl-2 pr-4">
                            <div className="flex flex-wrap items-center justify-end gap-1">
                              {totalParts > 1 && (
                                <Select
                                  value={String(partNum)}
                                  onChange={(value) => setSelectedParts((prev) => ({ ...prev, [key]: Number(value) }))}
                                  aria-label="Pack part"
                                  className="h-7 rounded border border-[var(--line)] bg-[var(--surface-raised)] px-1.5 text-xs text-[var(--text)]"
                                  options={Array.from({ length: totalParts }, (_, i) => i + 1).map((n) => ({
                                    value: String(n),
                                    label: `part ${n}/${totalParts}${n === totalParts ? ' (Final)' : ''}${copiedList.includes(n) ? ' ✓' : ''}`,
                                  }))}
                                />
                              )}
                              <button
                                type="button"
                                disabled={rowLoading}
                                onClick={() => void openViewModal(p)}
                                aria-label="View pack text"
                                title="View pack text"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                              >
                                <Eye size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyPackPart(p)}
                                aria-label={totalParts > 1 ? `Copy part ${partNum} of ${totalParts}` : 'Copy pack'}
                                title={partCopied ? 'Copied' : totalParts > 1 ? `Copy part ${partNum}/${totalParts}${partNum === totalParts ? ' (Final)' : ''}` : 'Copy pack'}
                                className={`inline-flex h-7 items-center justify-center gap-1 rounded-md bg-[var(--accent)] font-semibold text-black transition hover:bg-[var(--accent-strong)] ${totalParts > 1 ? 'px-2 text-[11px]' : 'w-7'}`}
                              >
                                {partCopied ? <Check size={14} /> : <Copy size={14} />}
                                {totalParts > 1 && <span className="font-mono">{partNum}/{totalParts}</span>}
                              </button>
                              {p.parts.length > 1 && pasteLimit === 0 && (
                                <button
                                  type="button"
                                  onClick={() => void copyAllParts(p)}
                                  aria-label={`Copy all ${p.parts.length} parts`}
                                  title={allCopied ? 'Copied all parts' : `Copy all ${p.parts.length} parts`}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--line)] px-1.5 text-[11px] text-[var(--text)] transition hover:bg-white/10"
                                >
                                  {allCopied ? <Check size={12} /> : <Copy size={12} />}
                                  <span className="font-mono">{p.parts.length}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void downloadRawPack(p)}
                                aria-label="Download pack file"
                                title={`Download as .${p.ext}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
                              >
                                <FileText size={14} />
                              </button>
                              {shareSupported && (
                                <button
                                  type="button"
                                  onClick={() => void shareRawPack(p)}
                                  aria-label="Share pack file"
                                  title="Share file directly"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
                                >
                                  <Share2 size={14} />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={budgetLoadingKey === key}
                                onClick={() => void openBudgetModal(p)}
                                aria-label="Pack token budget"
                                title="Where the tokens go"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                              >
                                <Layers size={14} />
                              </button>
                              <a
                                href={`/api/packs/${p.ts}/zip?ext=${p.ext}`}
                                download=""
                                aria-label="Download pack as zip"
                                title="Download pack as zip"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
                              >
                                <Download size={14} />
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div className="space-y-2 md:hidden">
                {packs.map((p) => {
                  const partNum = getActivePart(p);
                  const totalParts = getTotalParts(p);
                  const key = partKey(p);
                  const copiedList = copiedSetByKey[key] || [];
                  const partCopied = copiedKey === `${p.ts}:${partNum}`;
                  const allCopied = copiedKey === `${p.ts}:all`;
                  const rowLoading = viewLoadingKey === key;
                  return (
                    <article key={`${p.ts}.${p.ext}`} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs text-[var(--accent-strong)]">{fmtTs(p.ts)}</span>
                        <span className="shrink-0 font-mono text-[11px] text-[var(--muted)]">{p.ext}{totalParts > 1 ? ` ×${totalParts}` : ''}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                        <span>{fmtBytes(p.size)}</span>
                        <span>~{p.approxTokens.toLocaleString()} tok</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {totalParts > 1 && (
                          <Select
                            value={String(partNum)}
                            onChange={(value) => setSelectedParts((prev) => ({ ...prev, [key]: Number(value) }))}
                            aria-label="Pack part"
                            className="h-8 rounded border border-[var(--line)] bg-[var(--surface-raised)] px-1.5 text-xs text-[var(--text)]"
                            options={Array.from({ length: totalParts }, (_, i) => i + 1).map((n) => ({
                              value: String(n),
                              label: `part ${n}/${totalParts}${n === totalParts ? ' (Final)' : ''}${copiedList.includes(n) ? ' ✓' : ''}`,
                            }))}
                          />
                        )}
                        <button
                          type="button"
                          disabled={rowLoading}
                          onClick={() => void openViewModal(p)}
                          aria-label="View pack text"
                          title="View pack text"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyPackPart(p)}
                          aria-label={totalParts > 1 ? `Copy part ${partNum} of ${totalParts}` : 'Copy pack'}
                          title={partCopied ? 'Copied' : totalParts > 1 ? `Copy part ${partNum}/${totalParts}${partNum === totalParts ? ' (Final)' : ''}` : 'Copy pack'}
                          className={`inline-flex h-8 items-center justify-center gap-1 rounded-md bg-[var(--accent)] font-semibold text-black transition hover:bg-[var(--accent-strong)] ${totalParts > 1 ? 'px-2.5 text-xs' : 'w-8'}`}
                        >
                          {partCopied ? <Check size={14} /> : <Copy size={14} />}
                          {totalParts > 1 && <span className="font-mono">{partNum}/{totalParts}</span>}
                        </button>
                        {p.parts.length > 1 && pasteLimit === 0 && (
                          <button
                            type="button"
                            onClick={() => void copyAllParts(p)}
                            aria-label={`Copy all ${p.parts.length} parts`}
                            title={allCopied ? 'Copied all parts' : `Copy all ${p.parts.length} parts`}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--line)] px-2 text-[11px] text-[var(--text)] transition hover:bg-white/10"
                          >
                            {allCopied ? <Check size={12} /> : <Copy size={12} />}
                            <span className="font-mono">{p.parts.length}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void downloadRawPack(p)}
                          aria-label="Download pack file"
                          title={`Download as .${p.ext}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
                        >
                          <FileText size={14} />
                        </button>
                        {shareSupported && (
                          <button
                            type="button"
                            onClick={() => void shareRawPack(p)}
                            aria-label="Share pack file"
                            title="Share file directly"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
                          >
                            <Share2 size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={budgetLoadingKey === key}
                          onClick={() => void openBudgetModal(p)}
                          aria-label="Pack token budget"
                          title="Where the tokens go"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                        >
                          <Layers size={14} />
                        </button>
                        <a
                          href={`/api/packs/${p.ts}/zip?ext=${p.ext}`}
                          download=""
                          aria-label="Download pack as zip"
                          title="Download pack as zip"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--line)] text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
                        >
                          <Download size={14} />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-xs text-[var(--muted)]">No context packs yet. Run an .aiscan with scope paths.</p>
          )}
        </div>
      </div>

      {/* View pack text modal */}
      {viewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="View pack text"
          onClick={() => setViewModal(null)}
        >
          <div
            className="flex h-[min(85dvh,820px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <strong className="truncate font-mono text-sm text-[var(--text)]">
                Pack {fmtTs(viewModal.pack.ts)} (part {viewModal.part}/{viewModal.total})
              </strong>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewWrap((w) => !w)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${
                    viewWrap ? 'bg-white/10 text-[var(--text)]' : 'text-[var(--muted)] hover:bg-white/5'
                  }`}
                >
                  <WrapText size={13} />
                  Wrap
                </button>
                <button
                  type="button"
                  onClick={() => setViewModal(null)}
                  className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
                  aria-label="Close modal"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <pre
              className={`flex-1 min-h-0 overflow-auto p-4 font-mono text-xs leading-relaxed select-text ${
                viewWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre overflow-x-auto'
              }`}
            >
              {viewModal.text}
            </pre>
          </div>
        </div>
      )}

      {/* Token budget breakdown modal */}
      {budgetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Pack token budget"
          onClick={() => setBudgetModal(null)}
        >
          <div
            className="flex h-[min(85dvh,820px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <strong className="text-sm text-[var(--text)]">
                Pack budget: ~{budgetModal.data.totalTokens.toLocaleString()} tokens
              </strong>
              <button
                type="button"
                onClick={() => setBudgetModal(null)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
                aria-label="Close budget modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="overflow-auto p-5 space-y-5 text-xs">
              {/* Signal vs Overhead split */}
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3">
                <div className="flex items-center justify-between font-semibold">
                  <span>Signal vs Overhead</span>
                  <div className="flex gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] ${budgetModal.data.signalPct >= 50 ? 'bg-emerald-400/15 text-emerald-200' : 'bg-amber-400/15 text-amber-200'}`}>
                      Signal {budgetModal.data.signalPct}%
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] ${budgetModal.data.overheadPct > 50 ? 'bg-amber-400/15 text-amber-200' : 'bg-white/10 text-[var(--muted)]'}`}>
                      Overhead {budgetModal.data.overheadPct}%
                    </span>
                  </div>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full border border-[var(--line)] bg-amber-400/20 flex">
                  <div className="h-full bg-emerald-400" style={{ width: `${Math.max(1, budgetModal.data.signalPct)}%` }} />
                </div>

                <div className="grid gap-1.5 text-[11px] text-[var(--muted)]">
                  <div className="flex justify-between">
                    <span>Signal (files, outlines, diffs, greps, trees)</span>
                    <span className="font-mono">{budgetModal.data.signalTokens.toLocaleString()} tok ({budgetModal.data.signalPct}%)</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Overhead (guide, rules, memory, logs)</span>
                    <span className="font-mono">{budgetModal.data.overheadTokens.toLocaleString()} tok ({budgetModal.data.overheadPct}%)</span>
                  </div>
                </div>
              </div>

              {/* By section */}
              <div className="space-y-2">
                <h3 className="font-semibold text-sm text-[var(--text)]">By section</h3>
                <div className="space-y-1.5">
                  {budgetModal.data.sections.map((s) => (
                    <div key={s.name} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
                      <span className="truncate">{s.kind === 'overhead' ? `${s.name} (overhead)` : s.name}</span>
                      <span className="shrink-0 font-mono text-[var(--muted)]">
                        {s.tokens.toLocaleString()} tok · {s.pct}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Largest files */}
              {budgetModal.data.files?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-semibold text-sm text-[var(--text)]">
                    Largest files (top {Math.min(budgetModal.data.files.length, 40)})
                  </h3>
                  <div className="space-y-1.5">
                    {budgetModal.data.files.slice(0, 40).map((f) => (
                      <div key={f.path} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
                        <span className="font-mono truncate">{f.path}</span>
                        <span className="shrink-0 font-mono text-[var(--muted)]">
                          {f.tokens.toLocaleString()} tok · {f.pct}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-[var(--muted)]">
                To shrink overhead or files: use pack.mode=lean, line ranges (path:start-end), on-demand loaders (outline, load, help), or --just-files.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Custom paste limit modal */}
      {customCapOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Custom paste char limit"
          onClick={() => setCustomCapOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <strong className="text-sm text-[var(--text)]">Custom paste character limit</strong>
              <button type="button" onClick={() => setCustomCapOpen(false)} className="rounded-lg p-1 text-[var(--muted)] hover:bg-white/10" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <label className="grid gap-1.5 text-xs text-[var(--muted)]">
              Max characters per pasted chunk (min 1,000; 0 = No cap)
              <input
                type="number"
                min={0}
                step={1000}
                value={customCapInput}
                onChange={(e) => setCustomCapInput(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCustomCapOpen(false)} className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--text)] hover:bg-white/10">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  const n = Number(customCapInput);
                  if (!Number.isFinite(n) || (n !== 0 && n < 1000)) {
                    setBanner({ kind: 'error', text: 'Enter 0 (No cap) or at least 1000 characters.' });
                    return;
                  }
                  setPasteLimit(n);
                  setCustomCapOpen(false);
                }}
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]"
              >
                Save limit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Web AI Companion Bridge modal */}
      {bridgeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Web AI Bridge Companion"
          onClick={() => setBridgeModal(null)}
        >
          <div
            className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Plug size={15} className="text-[var(--accent-strong)]" />
                <strong className="text-sm text-[var(--text)]">Web AI Bridge Companion</strong>
              </div>
              <button
                type="button"
                onClick={() => setBridgeModal(null)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
                aria-label="Close bridge modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4 text-xs">
              <p className="text-[var(--muted)] leading-relaxed">
                Install the Tampermonkey / Violentmonkey userscript (Desktop or Android Firefox/Edge/Kiwi) to attach the latest AiScan context pack straight into ChatGPT, Claude, Gemini, DeepSeek, Qwen, Grok, or Perplexity with one click—no manual download or file picker needed.
              </p>

              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5" aria-label="Studio instance identity">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-[var(--muted)]">Companion <strong className="font-mono text-[var(--text)]">v{COMPANION_VERSION}</strong></span>
                  <span className="text-[var(--muted)]">Project <strong className="text-[var(--text)]">{bridgeModal.rootName}</strong></span>
                  <span className="text-[var(--muted)]">Profile <strong className="text-[var(--text)]">{bridgeModal.profile}</strong></span>
                  <span className="text-[var(--muted)]">Studio <strong className="font-mono text-[var(--text)]">{bridgeModal.url.replace(/^https?:\/\//, '')}</strong></span>
                  <span className="text-[var(--muted)]">Assets <strong className="font-mono text-[var(--text)]">{bridgeModal.assetVersion}</strong></span>
                </div>
                {bridgeModal.assetsStale ? (
                  <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-amber-200/90">
                    Studio assets were rebuilt after this Studio started. Restart Studio before copying, or you may install a stale companion.
                  </p>
                ) : null}
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--muted)]">Studio URL</span>
                  <button
                    type="button"
                    onClick={() => void copyWithFallback(bridgeModal.url, 'Copied Studio URL')}
                    className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--text)] hover:bg-white/10"
                  >
                    <Copy size={11} />
                    Copy
                  </button>
                </div>
                <div className="break-all font-mono text-[11px] text-[var(--accent-strong)]">{bridgeModal.url}</div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
                  <span className="text-[var(--muted)]">Read-only Bridge Token</span>
                  <button
                    type="button"
                    onClick={() => void copyWithFallback(bridgeModal.token, 'Copied Bridge Token')}
                    className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--text)] hover:bg-white/10"
                  >
                    <Copy size={11} />
                    Copy
                  </button>
                </div>
                <div className="break-all font-mono text-[11px] text-[var(--text)]">{bridgeModal.token}</div>
              </div>

              {bridgeModal.runEnabled ? (
                <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-300">Two-way loop enabled</span>
                    <button
                      type="button"
                      onClick={() => void copyWithFallback(bridgeModal.runToken, 'Copied Run Token')}
                      className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--text)] hover:bg-white/10"
                    >
                      <Copy size={11} />
                      Copy
                    </button>
                  </div>
                  <div className="break-all font-mono text-[11px] text-[var(--text)]">{bridgeModal.runToken}</div>
                  <p className="text-[11px] leading-relaxed text-amber-200/90">
                    The script can run .aiscan replies on this machine. Anyone holding this run token can execute code here — keep it private and enable only on trusted machines.
                  </p>
                </div>
              ) : (
                <p className="text-[11px] leading-relaxed text-[var(--muted)]">
                  Two-way loop (run replies from chat) is off. Set <code className="font-mono">bridge.allow_run=true</code> in <code className="font-mono">ai/config.json</code>, then reopen this dialog to embed a run token.
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={downloadCompanionScript}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]"
                >
                  <Download size={14} />
                  Download .user.js
                </button>
                <button
                  type="button"
                  onClick={() => void copyCompanionScript()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3.5 py-2 text-xs text-[var(--text)] hover:bg-white/10"
                >
                  <Copy size={14} />
                  Copy script
                </button>
              </div>

              <ol className="list-decimal pl-4 space-y-1 text-[11px] text-[var(--muted)]">
                <li>Download or copy the pre-configured script above and add it to Tampermonkey / Violentmonkey.</li>
                <li>Open your Web AI chat — an <strong>Attach AiScan</strong> button appears near the bottom-right (Alt+A).</li>
                <li>Tap it: small packs insert as text, oversized packs auto-attach as a <code className="font-mono">.txt</code> file (or fall back to guided Part 1/N…N/N paste).</li>
                <li>Use <strong>Copy reply</strong> to grab the AI's .aiscan block{bridgeModal.runEnabled ? ', or Run reply to execute it in Studio and auto-attach the fresh pack' : ''}.</li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
