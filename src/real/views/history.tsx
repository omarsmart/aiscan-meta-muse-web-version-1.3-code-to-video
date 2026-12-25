import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  FolderOpen,
  History as HistoryIcon,
  Loader2,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { DiffModal, DiffViewer } from '../components/diff-viewer';
import { get, post, StudioApiError } from '../lib/api';
import { Select } from '../components/select';
import { useStudioTopic } from '../lib/events';

interface HistoryEntry {
  hash: string;
  path?: string;
  kind: 'patch' | 'overwrite' | 'ui-edit' | 'revert' | string;
  at?: string;
  reason?: string;
  pairs?: number;
  backup?: string;
  reverted?: boolean;
  reverts?: string;
  note?: string;
  revertible?: boolean;
}

interface HistoryResponse {
  entries: HistoryEntry[];
  total: number;
}

interface DiffResponse {
  kind: string;
  path: string;
  note?: string;
  diff: string;
}

interface RevertResponse {
  reverted: boolean;
  message: string;
}

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

const KIND_LABELS: Record<string, string> = {
  patch: 'patch',
  overwrite: 'overwrite',
  'ui-edit': 'Studio edit',
  revert: 'revert',
};

const KIND_OPTIONS = ['all', 'patch', 'overwrite', 'ui-edit', 'revert'] as const;
type KindFilter = (typeof KIND_OPTIONS)[number];

const inputClass =
  'w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]';

function formatAgo(iso?: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof StudioApiError ? `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}` : fallback;
}

export function HistoryView() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [revertibleOnly, setRevertibleOnly] = useState(false);

  const [selectedHash, setSelectedHash] = useState<string | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);

  const [activeDiff, setActiveDiff] = useState<{ hash: string; title: string; diff: string; note?: string } | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [expandDiff, setExpandDiff] = useState(false);

  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const diffCacheRef = useRef<Map<string, DiffResponse>>(new Map());
  const diffReqIdRef = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await get<HistoryResponse>('/api/history?limit=200');
      diffCacheRef.current.clear();
      setEntries(res.entries || []);
      setTotal(res.total || 0);
      const target = (res.entries || []).find((e) => e.hash.startsWith('eda7db95'));
      if (target) void inspectEntry(target, false);
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Unable to load history.') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useStudioTopic(['history', 'profile'], () => {
    void load();
  });

  useEffect(() => {
    if (!confirmState && !expandDiff) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (confirmState && !confirmBusy) setConfirmState(null);
      else if (expandDiff) setExpandDiff(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmState, confirmBusy, expandDiff]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (kindFilter !== 'all' && e.kind !== kindFilter) return false;
      if (revertibleOnly && !e.revertible) return false;
      if (!q) return true;
      return (
        (e.path || '').toLowerCase().includes(q)
        || (e.reason || '').toLowerCase().includes(q)
        || (e.note || '').toLowerCase().includes(q)
        || e.hash.toLowerCase().includes(q)
        || (KIND_LABELS[e.kind] || e.kind).toLowerCase().includes(q)
      );
    });
  }, [entries, kindFilter, revertibleOnly, query]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.hash === selectedHash) || null,
    [entries, selectedHash],
  );

  const inspectEntry = useCallback(async (entry: HistoryEntry, openMobile = true) => {
    setSelectedHash(entry.hash);
    if (openMobile) setMobileDetail(true);
    if (entry.kind === 'revert') {
      diffReqIdRef.current += 1;
      setDiffLoading(false);
      setActiveDiff(null);
      return;
    }

    const prefix = entry.hash.slice(0, 16);
    const cached = diffCacheRef.current.get(prefix);
    if (cached) {
      const label = KIND_LABELS[cached.kind] || cached.kind;
      setDiffLoading(false);
      setActiveDiff({
        hash: entry.hash,
        title: `${label}: ${cached.path}`,
        diff: cached.diff || '',
        note: cached.note || '',
      });
      return;
    }

    const reqId = ++diffReqIdRef.current;
    setDiffLoading(true);
    try {
      const res = await get<DiffResponse>(`/api/history/${encodeURIComponent(prefix)}/diff`);
      diffCacheRef.current.set(prefix, res);
      if (reqId !== diffReqIdRef.current) return;
      const label = KIND_LABELS[res.kind] || res.kind;
      setActiveDiff({
        hash: entry.hash,
        title: `${label}: ${res.path}`,
        diff: res.diff || '',
        note: res.note || '',
      });
    } catch (cause) {
      if (reqId === diffReqIdRef.current) {
        setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to inspect diff.') });
      }
    } finally {
      if (reqId === diffReqIdRef.current) setDiffLoading(false);
    }
  }, []);

  const openFile = (path?: string) => {
    if (!path) return;
    window.dispatchEvent(new CustomEvent('studio:open-file', { detail: { path } }));
  };

  const requestRevert = (entry: HistoryEntry) => {
    const label = KIND_LABELS[entry.kind] || entry.kind;
    setConfirmState({
      title: `Revert ${label} on ${entry.path || 'file'}?`,
      message: 'The current file content will be safely backed up before reverting.',
      confirmLabel: 'Revert file',
      onConfirm: async () => {
        const prefix = entry.hash.slice(0, 16);
        const res = await post<RevertResponse>(`/api/history/${encodeURIComponent(prefix)}/revert`);
        setBanner({ kind: 'ok', text: res.message || 'File reverted successfully.' });
        await load();
      },
    });
  };

  return (
    <section className="flex h-full min-h-0 flex-col gap-3" aria-labelledby="history-title">
      {/* Fixed native toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 id="history-title" className="text-base font-semibold tracking-[-.01em] text-[var(--text)]">History</h1>
          <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
            {filteredEntries.length}
            {total > entries.length ? `/${total}` : filteredEntries.length !== entries.length ? `/${entries.length}` : ''}
          </span>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          aria-label="Refresh history"
          title="Refresh history"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)] disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm ${
            banner.kind === 'error'
              ? 'border-[color-mix(in_srgb,var(--err)_40%,transparent)] bg-[color-mix(in_srgb,var(--err)_12%,transparent)] text-[var(--err)]'
              : 'border-[color-mix(in_srgb,var(--ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--ok)_12%,transparent)] text-[var(--ok)]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2 break-words">
            {banner.kind === 'error' && <AlertCircle size={15} className="shrink-0" />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="shrink-0 rounded p-1 hover:bg-[var(--hover)]" aria-label="Dismiss message">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Master-Detail Split */}
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(340px,1fr)_minmax(0,1.25fr)]">
        {/* Left Pane: Change Ledger */}
        <aside
          className={`${mobileDetail ? 'hidden lg:flex' : 'flex'} min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]`}
          aria-label="Change ledger"
        >
          <div className="shrink-0 space-y-2 border-b border-[var(--line)] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <HistoryIcon size={16} className="shrink-0 text-[var(--accent-strong)]" />
                <h2 className="text-sm font-semibold text-[var(--text)]">Change ledger</h2>
              </div>
              {total > entries.length && (
                <span className="text-[11px] text-[var(--muted)]">
                  Latest {entries.length} of {total}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="relative min-w-0 flex-1">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-[var(--muted)]" />
                <input
                  type="search"
                  value={query}
                  maxLength={120}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter path, reason, hash…"
                  aria-label="Filter history entries"
                  className={`${inputClass} pl-8`}
                />
              </label>

              <Select
                value={kindFilter}
                onChange={(value) => setKindFilter(value as KindFilter)}
                aria-label="Filter by change kind"
                className={`${inputClass} w-full sm:w-32`}
                options={[
                  { value: 'all', label: 'All kinds' },
                  ...KIND_OPTIONS.slice(1).map((k) => ({ value: k, label: KIND_LABELS[k] || k })),
                ]}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--muted)]">
                <input
                  type="checkbox"
                  checked={revertibleOnly}
                  onChange={(event) => setRevertibleOnly(event.target.checked)}
                />
                Revertible only
              </label>
              {(query || kindFilter !== 'all' || revertibleOnly) && (
                <button
                  type="button"
                  onClick={() => { setQuery(''); setKindFilter('all'); setRevertibleOnly(false); }}
                  className="text-xs text-[var(--accent-strong)] hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3">
            {loading && !entries.length ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--muted)]">
                <Loader2 size={15} className="animate-spin" />
                Loading history…
              </div>
            ) : filteredEntries.length ? (
              filteredEntries.map((e) => {
                const selected = e.hash === selectedHash;
                const summary = e.reason || e.note || (e.pairs ? `${e.pairs} pair(s)` : '—');
                return (
                  <article
                    key={e.hash}
                    onClick={() => void inspectEntry(e)}
                    className={`grid cursor-pointer gap-2 rounded-xl border p-3 transition ${
                      selected
                        ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))]'
                        : 'border-[var(--line)] bg-[var(--surface)] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]'
                    } ${e.reverted ? 'opacity-60' : ''}`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          e.kind === 'revert'
                            ? 'bg-[color-mix(in_srgb,var(--warn)_15%,transparent)] text-[var(--warn)]'
                            : 'bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-strong)]'
                        }`}
                      >
                        {KIND_LABELS[e.kind] || e.kind}
                      </span>
                      {e.reverted && (
                        <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
                          reverted
                        </span>
                      )}
                      <span className="font-mono text-[10.5px] text-[var(--muted)]">{e.hash.slice(0, 8)}</span>
                      <span className="ml-auto text-[11px] text-[var(--muted)]" title={e.at}>
                        {formatAgo(e.at)}
                      </span>
                    </div>

                    <div className="break-all font-mono text-xs font-medium text-[var(--text)]">
                      {e.path || '—'}
                    </div>

                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--muted)]">
                      {summary}
                    </p>

                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-0.5"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {e.kind !== 'revert' && (
                        <button
                          type="button"
                          onClick={() => void inspectEntry(e)}
                          className="rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--text)] transition hover:bg-[var(--hover)]"
                        >
                          Diff
                        </button>
                      )}
                      {e.path && (
                        <button
                          type="button"
                          onClick={() => openFile(e.path)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)]"
                        >
                          <FolderOpen size={12} />
                          Open
                        </button>
                      )}
                      {e.revertible && (
                        <button
                          type="button"
                          onClick={() => requestRevert(e)}
                          className="ml-auto inline-flex items-center gap-1 rounded-md border border-[color-mix(in_srgb,var(--err)_35%,transparent)] px-2.5 py-1 text-xs text-[var(--err)] transition hover:bg-[color-mix(in_srgb,var(--err)_12%,transparent)]"
                        >
                          <RotateCcw size={11} />
                          Revert
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            ) : entries.length ? (
              <div className="grid place-items-center gap-2 rounded-lg border border-dashed border-[var(--line)] p-8 text-center text-xs text-[var(--muted)]">
                <span>No history entries match your filters.</span>
                <button
                  type="button"
                  onClick={() => { setQuery(''); setKindFilter('all'); setRevertibleOnly(false); }}
                  className="rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-[var(--muted)]">Nothing recorded in history yet.</p>
            )}
          </div>
        </aside>

        {/* Right Pane: Entry & Diff Inspector */}
        <main
          className={`${mobileDetail ? 'flex' : 'hidden lg:flex'} min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]`}
          aria-label="History entry details"
        >
          {selectedEntry ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center gap-2 border-b border-[var(--line)] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => setMobileDetail(false)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-xs text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)] lg:hidden"
                >
                  <ChevronLeft size={13} />
                  Back
                </button>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                    selectedEntry.kind === 'revert'
                      ? 'bg-[color-mix(in_srgb,var(--warn)_15%,transparent)] text-[var(--warn)]'
                      : 'bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-strong)]'
                  }`}
                >
                  {KIND_LABELS[selectedEntry.kind] || selectedEntry.kind}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-xs font-medium text-[var(--text)]" title={selectedEntry.path}>
                  {selectedEntry.path || selectedEntry.hash.slice(0, 12)}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {activeDiff && activeDiff.hash === selectedEntry.hash && (
                    <button
                      type="button"
                      onClick={() => setExpandDiff(true)}
                      className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                      title="Expand diff in modal"
                      aria-label="Expand diff in modal"
                    >
                      <Maximize2 size={13} />
                    </button>
                  )}
                  {selectedEntry.path && (
                    <button
                      type="button"
                      onClick={() => openFile(selectedEntry.path)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
                      title="Open file in Files view"
                    >
                      <FolderOpen size={12} />
                      <span className="hidden sm:inline">Open</span>
                    </button>
                  )}
                  {selectedEntry.revertible && (
                    <button
                      type="button"
                      onClick={() => requestRevert(selectedEntry)}
                      className="inline-flex items-center gap-1 rounded-md border border-[color-mix(in_srgb,var(--err)_35%,transparent)] px-2 py-1 text-xs text-[var(--err)] hover:bg-[color-mix(in_srgb,var(--err)_12%,transparent)]"
                    >
                      <RotateCcw size={12} />
                      <span className="hidden sm:inline">Revert</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3">
                <div className="grid gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--muted)]">
                    <span>
                      Hash: <code className="font-mono text-[var(--text)]">{selectedEntry.hash.slice(0, 12)}</code>
                    </span>
                    {selectedEntry.at && (
                      <span>
                        When: <strong className="font-medium text-[var(--text)]">{formatAgo(selectedEntry.at)}</strong>{' '}
                        <span className="font-mono text-[10.5px]">({selectedEntry.at})</span>
                      </span>
                    )}
                    {selectedEntry.pairs != null && (
                      <span>
                        Pairs: <strong className="text-[var(--text)]">{selectedEntry.pairs}</strong>
                      </span>
                    )}
                  </div>
                  {(selectedEntry.reason || selectedEntry.note) && (
                    <p className="whitespace-pre-wrap break-words text-[var(--text)]">
                      {selectedEntry.reason || selectedEntry.note}
                    </p>
                  )}
                  {selectedEntry.reverts && (
                    <p className="font-mono text-[11px] text-[var(--muted)]">
                      Reverts entry: {selectedEntry.reverts}
                    </p>
                  )}
                </div>

                {selectedEntry.kind === 'revert' ? (
                  <div className="rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-xs text-[var(--muted)]">
                    Revert entry — select the original patch or overwrite entry to view its textual diff.
                  </div>
                ) : diffLoading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--muted)]">
                    <Loader2 size={15} className="animate-spin" />
                    Loading diff…
                  </div>
                ) : activeDiff && activeDiff.hash === selectedEntry.hash ? (
                  <DiffViewer diff={activeDiff.diff} note={activeDiff.note} />
                ) : null}
              </div>
            </div>
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="max-w-sm space-y-2">
                <HistoryIcon size={32} className="mx-auto text-[var(--muted)]" />
                <h2 className="text-sm font-semibold text-[var(--text)]">No entry selected</h2>
                <p className="text-xs text-[var(--muted)]">
                  Pick an entry from the change ledger to inspect its diff, metadata, or revert it safely.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>

      {expandDiff && activeDiff && (
        <DiffModal
          diff={activeDiff.diff}
          note={activeDiff.note}
          title={activeDiff.title}
          onClose={() => setExpandDiff(false)}
        />
      )}

      {confirmState && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={confirmState.title}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !confirmBusy) setConfirmState(null);
          }}
        >
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
              <h3 className="truncate text-sm font-semibold text-[var(--text)]">{confirmState.title}</h3>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                aria-label="Close confirmation dialog"
              >
                <X size={16} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <p className="text-xs leading-relaxed text-[var(--muted)] sm:text-sm">{confirmState.message}</p>
            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-4 py-3">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => {
                  setConfirmBusy(true);
                  void confirmState.onConfirm()
                    .then(() => setConfirmState(null))
                    .catch((cause) => {
                      setBanner({ kind: 'error', text: errorMessage(cause, 'Revert failed.') });
                      setConfirmState(null);
                    })
                    .finally(() => setConfirmBusy(false));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--err)] px-3.5 py-2 text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
              >
                {confirmBusy && <Loader2 size={13} className="animate-spin" />}
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
