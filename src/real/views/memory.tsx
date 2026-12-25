import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Loader2,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { del, get, patch, post, StudioApiError } from '../lib/api';
import { useStudioEvents, useStudioTopic } from '../lib/events';
import { Select } from '../components/select';

type ArchivedFilter = 'hide' | 'only' | 'all';

interface MemoryEntry {
  id: string;
  title: string;
  body: string;
  category: string;
  tags: string[];
  importance: number;
  pinned: boolean;
  archived?: boolean;
  expired?: boolean;
  created?: string;
  updated: string;
  helpful_count: number;
  not_helpful_count: number;
  store?: string;
}

interface MemoriesResponse {
  entries: MemoryEntry[];
  total: number;
  tags: string[];
  categories: string[];
  stores: string[];
  active: string[];
  pinnedCount: number;
  pinnedLimit: number;
}

interface MemoryDraft {
  title: string;
  body: string;
  category: string;
  importance: number;
  tags: string;
  pinned: boolean;
}

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

const MAX_TITLE = 200;
const MAX_BODY = 20000;
const MAX_TAGS = 20;
const BODY_COLLAPSE_THRESHOLD = 220;

const inputClass = 'w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]';

function errorText(cause: unknown, fallback = 'Unable to update memories.'): string {
  return cause instanceof StudioApiError ? `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}` : fallback;
}

function formatAgo(iso: string): string {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function cleanTags(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = part.trim().replace(/[\s,\[\]]+/g, '-').slice(0, 40);
    if (cleaned && !out.includes(cleaned)) out.push(cleaned);
  }
  return out;
}

export function MemoryView({ active }: { active?: boolean }) {
  const { connected } = useStudioEvents();

  const [queryInput, setQueryInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState('');
  const [archived, setArchived] = useState<ArchivedFilter>('hide');
  const [store, setStore] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);

  const [data, setData] = useState<MemoriesResponse>({
    entries: [],
    total: 0,
    tags: [],
    categories: [],
    stores: [],
    active: [],
    pinnedCount: 0,
    pinnedLimit: 8,
  });
  const [loading, setLoading] = useState(true);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [flashedIds, setFlashedIds] = useState<Set<string>>(new Set());
  const seenRef = useRef<Map<string, string>>(new Map());
  const firstLoadRef = useRef(true);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollYRef = useRef(0); // kept for load() scroll capture

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<MemoryEntry | null>(null);
  const [draft, setDraft] = useState<MemoryDraft>({
    title: '',
    body: '',
    category: 'fact',
    importance: 2,
    tags: '',
    pinned: false,
  });
  const [editorError, setEditorError] = useState('');
  const [editorSaving, setEditorSaving] = useState(false);

  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(queryInput);
    }, 200);
    return () => clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => () => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
  }, []);

  const load = useCallback(async () => {
    const container = document.querySelector('.studio-content');
    if (container) scrollYRef.current = container.scrollTop;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
      if (category) params.set('category', category);
      if (tag) params.set('tag', tag);
      if (archived) params.set('archived', archived);
      if (store) params.set('store', store);
      if (pinnedOnly) params.set('pinned', '1');
      const qs = params.toString();
      const res = await get<MemoriesResponse>(`/api/memories${qs ? `?${qs}` : ''}`);
      setData(res);

      const changed = new Set<string>();
      for (const entry of res.entries || []) {
        if (!firstLoadRef.current && seenRef.current.get(entry.id) !== entry.updated) {
          changed.add(entry.id);
        }
        seenRef.current.set(entry.id, entry.updated);
      }
      firstLoadRef.current = false;

      if (changed.size > 0) {
        setFlashedIds(changed);
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
        flashTimerRef.current = setTimeout(() => setFlashedIds(new Set()), 1400);
      }
    } catch (cause) {
      setBanner({ kind: 'error', text: errorText(cause, 'Unable to load memories.') });
    } finally {
      setLoading(false);
    }
  }, [archived, category, debouncedQuery, pinnedOnly, store, tag]);

  const hasLoadedRef = useRef(false);
  const prevLoadRef = useRef(load);
  const dirtyRef = useRef(false);

  useEffect(() => {
    const loadChanged = prevLoadRef.current !== load;
    prevLoadRef.current = load;
    if (!hasLoadedRef.current || loadChanged) {
      if (active !== false) {
        hasLoadedRef.current = true;
        dirtyRef.current = false;
        void load();
      } else {
        dirtyRef.current = true;
      }
      return;
    }
    if (active !== false && dirtyRef.current) {
      dirtyRef.current = false;
      void load();
    }
  }, [load, active]);

  useStudioTopic(['memory', 'profile'], () => {
    if (active) void load();
  });

  // Scroll position now managed by AppShell per-view

  const mutateEntry = async (entry: MemoryEntry, payload: Record<string, unknown>) => {
    setMutatingId(entry.id);
    setBanner(null);
    try {
      await patch(`/api/memories/${encodeURIComponent(entry.id)}`, payload);
      await load();
    } catch (cause) {
      setBanner({ kind: 'error', text: errorText(cause) });
    } finally {
      setMutatingId(null);
    }
  };

  const openEditor = (entry: MemoryEntry | null) => {
    setEditingEntry(entry);
    setEditorError('');
    const categories = data.categories.length ? data.categories : ['fact'];
    setDraft(
      entry
        ? {
            title: entry.title,
            body: entry.body || '',
            category: entry.category || categories[0],
            importance: entry.importance || 2,
            tags: (entry.tags || []).join(', '),
            pinned: Boolean(entry.pinned),
          }
        : {
            title: '',
            body: '',
            category: categories.includes('fact') ? 'fact' : categories[0],
            importance: 2,
            tags: '',
            pinned: false,
          },
    );
    setEditorOpen(true);
  };

  const submitEditor = async (event: FormEvent) => {
    event.preventDefault();
    setEditorError('');
    const title = draft.title.trim();
    if (!title || title.length > MAX_TITLE) {
      setEditorError(`Title is required (max ${MAX_TITLE} characters).`);
      return;
    }
    if (draft.body.length > MAX_BODY) {
      setEditorError(`Body must be ${MAX_BODY.toLocaleString()} characters or fewer.`);
      return;
    }
    const tags = cleanTags(draft.tags);
    if (tags.length > MAX_TAGS) {
      setEditorError(`Enter at most ${MAX_TAGS} tags.`);
      return;
    }
    const importance = Number(draft.importance);
    if (!Number.isInteger(importance) || importance < 1 || importance > 5) {
      setEditorError('Importance must be between 1 and 5.');
      return;
    }

    setEditorSaving(true);
    try {
      const payload = {
        title,
        body: draft.body,
        category: draft.category,
        importance,
        tags,
        pinned: draft.pinned,
      };
      if (editingEntry) {
        await patch(`/api/memories/${encodeURIComponent(editingEntry.id)}`, payload);
      } else {
        await post('/api/memories', payload);
      }
      setEditorOpen(false);
      setEditingEntry(null);
      setBanner({ kind: 'ok', text: editingEntry ? 'Memory updated.' : 'Memory saved.' });
      await load();
    } catch (cause) {
      setEditorError(errorText(cause));
    } finally {
      setEditorSaving(false);
    }
  };

  const requestDelete = (entry: MemoryEntry) => {
    setConfirmState({
      title: `Delete "${entry.title}"?`,
      message: 'This memory will be permanently removed from the store.',
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        await del(`/api/memories/${encodeURIComponent(entry.id)}`);
        setBanner({ kind: 'ok', text: 'Memory deleted.' });
        await load();
      },
    });
  };

  const requestTrimPinned = () => {
    const cap = data.pinnedLimit || 8;
    setConfirmState({
      title: 'Trim pinned memories?',
      message: `Unpin oldest pinned memories beyond the cap of ${cap}?`,
      confirmLabel: 'Trim pinned',
      onConfirm: async () => {
        const res = await post<{ count: number }>('/api/memories/bulk-unpin', {
          keep_limit: true,
          store: store || undefined,
        });
        setBanner({ kind: 'ok', text: `Unpinned ${res.count} memory(s).` });
        await load();
      },
    });
  };

  const requestUnpinShown = () => {
    const ids = data.entries.filter((entry) => entry.pinned).map((entry) => entry.id);
    if (!ids.length) return;
    setConfirmState({
      title: `Unpin ${ids.length} visible memory(s)?`,
      message: 'All currently visible pinned memories will be unpinned.',
      confirmLabel: 'Unpin shown',
      danger: true,
      onConfirm: async () => {
        const res = await post<{ count: number }>('/api/memories/bulk-unpin', {
          ids,
          store: store || undefined,
        });
        setBanner({ kind: 'ok', text: `Unpinned ${res.count} memory(s).` });
        await load();
      },
    });
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const pinnedOver = data.pinnedCount > data.pinnedLimit;
  const hasVisiblePinned = useMemo(() => data.entries.some((entry) => entry.pinned), [data.entries]);
  const categoriesList = data.categories.length ? data.categories : ['fact'];

  return (
    <section className="mx-auto max-w-[1500px] space-y-5" aria-labelledby="memory-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 id="memory-title" className="text-base font-semibold tracking-[-.01em] text-[var(--text)]">Memory</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openEditor(null)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-black transition hover:bg-[var(--accent-strong)]"
          >
            <Plus size={15} />
            New memory
          </button>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Refresh memories"
            className="rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-4 space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <label className="relative sm:col-span-2">
            <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-[var(--muted)]" />
            <input
              type="search"
              value={queryInput}
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="Search title, body, tags…"
              aria-label="Search memories"
              className={`${inputClass} pl-9`}
            />
          </label>

          <Select
            value={category}
            onChange={setCategory}
            aria-label="Category"
            className={inputClass}
            options={[
              { value: '', label: 'All categories' },
              ...data.categories.map((cat) => ({ value: cat, label: cat })),
            ]}
          />

          <Select
            value={tag}
            onChange={setTag}
            aria-label="Tag"
            className={inputClass}
            options={[
              { value: '', label: 'All tags' },
              ...data.tags.map((t) => ({ value: t, label: `#${t}` })),
            ]}
          />

          <Select
            value={archived}
            onChange={(val) => setArchived(val as ArchivedFilter)}
            aria-label="Archived"
            className={inputClass}
            options={[
              { value: 'hide', label: 'Active' },
              { value: 'only', label: 'Archived' },
              { value: 'all', label: 'All' },
            ]}
          />

          <Select
            value={store}
            onChange={setStore}
            aria-label="Store"
            className={inputClass}
            options={[
              { value: '', label: 'Active stores' },
              { value: '*', label: 'All stores' },
              ...data.stores.map((s) => ({
                value: s,
                label: `@${s}${data.active.includes(s) ? ' (active)' : ''}`,
              })),
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="inline-flex items-center gap-2 text-[var(--muted)]">
            <input type="checkbox" checked={pinnedOnly} onChange={(event) => setPinnedOnly(event.target.checked)} />
            Pinned only
          </label>

          <span className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-0.5 text-[var(--muted)]">
            {data.entries.length} of {data.total}
          </span>

          <span
            className={`rounded-full px-2.5 py-0.5 ${
              pinnedOver
                ? 'bg-amber-400/15 text-amber-200'
                : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]'
            }`}
          >
            {data.pinnedCount}/{data.pinnedLimit} pinned
          </span>

          {pinnedOver && (
            <button
              type="button"
              onClick={requestTrimPinned}
              className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-amber-400/20"
            >
              Trim pinned to cap
            </button>
          )}

          {hasVisiblePinned && (
            <button
              type="button"
              onClick={requestUnpinShown}
              className="rounded-lg border border-pink-400/35 bg-pink-400/10 px-2.5 py-1 text-xs font-medium text-pink-200 hover:bg-pink-400/20"
            >
              Unpin shown
            </button>
          )}

          <span
            className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${
              connected
                ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200'
                : 'border-amber-400/35 bg-amber-400/10 text-amber-200'
            }`}
          >
            <Activity size={11} />
            {connected ? 'live' : 'reconnecting…'}
          </span>
        </div>
      </div>

      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm ${
            banner.kind === 'error'
              ? 'border-pink-400/40 bg-pink-400/10 text-pink-200'
              : 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.kind === 'error' && <AlertTriangle size={15} />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="rounded p-1 hover:bg-white/10" aria-label="Dismiss message">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Memory grid */}
      {loading && data.entries.length === 0 ? (
        <div className="flex items-center gap-2 py-12 text-sm text-[var(--muted)]" aria-live="polite">
          <Loader2 size={16} className="animate-spin" />
          Loading memories…
        </div>
      ) : data.entries.length === 0 ? (
        <div className="grid place-items-center rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-10 text-center text-sm text-[var(--muted)]">
          No memories match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.entries.map((entry) => {
            const expanded = expandedIds.has(entry.id);
            const isLong = (entry.body || '').length > BODY_COLLAPSE_THRESHOLD;
            const isFlashed = flashedIds.has(entry.id);
            const busy = mutatingId === entry.id;

            return (
              <article
                key={entry.id}
                className={`flex flex-col gap-3 rounded-2xl border p-4 transition ${
                  isFlashed
                    ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,var(--surface-raised))]'
                    : entry.pinned
                      ? 'border-[color-mix(in_srgb,var(--accent)_40%,var(--line))] bg-[var(--surface-raised)]'
                      : 'border-[var(--line)] bg-[var(--surface-raised)]'
                } ${entry.archived ? 'opacity-70' : ''}`}
              >
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2 py-0.5 font-medium text-[var(--accent-strong)]">
                    {entry.category}
                  </span>

                  <div className="inline-flex items-center gap-0.5" title="Importance (click to change)">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        disabled={busy}
                        aria-label={`Set importance ${star}`}
                        onClick={() => void mutateEntry(entry, { importance: star })}
                        className="rounded p-0.5 text-amber-300 transition hover:scale-110 disabled:opacity-50"
                      >
                        <Star size={12} fill={star <= entry.importance ? 'currentColor' : 'none'} />
                      </button>
                    ))}
                  </div>

                  {entry.pinned && (
                    <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-200">pinned</span>
                  )}
                  {entry.expired && (
                    <span className="rounded-full bg-pink-400/15 px-2 py-0.5 text-[11px] text-pink-200">expired</span>
                  )}

                  <span className="ml-auto font-mono text-[11px] text-[var(--muted)]">@{entry.store || '?'}</span>
                </div>

                <h2 className="text-sm font-semibold leading-snug text-[var(--text)]">{entry.title}</h2>

                {entry.body && (
                  <div className="space-y-1.5">
                    <p className={`whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--muted)] ${!expanded && isLong ? 'line-clamp-4' : ''}`}>
                      {entry.body}
                    </p>
                    {isLong && (
                      <button
                        type="button"
                        onClick={() => toggleExpanded(entry.id)}
                        className="text-xs font-medium text-[var(--accent-strong)] hover:underline"
                      >
                        {expanded ? 'Less' : 'More'}
                      </button>
                    )}
                  </div>
                )}

                {entry.tags?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {entry.tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTag((current) => (current === t ? '' : t))}
                        className={`rounded-full px-2 py-0.5 text-[11px] transition ${
                          tag === t
                            ? 'bg-[var(--accent)] font-semibold text-black'
                            : 'bg-white/5 text-[var(--accent-strong)] hover:bg-white/10'
                        }`}
                      >
                        #{t}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-auto space-y-2 border-t border-[var(--line)] pt-2.5">
                  <div className="break-all font-mono text-[11px] text-[var(--muted)]">
                    updated {formatAgo(entry.updated)} · 👍{entry.helpful_count} 👎{entry.not_helpful_count} · {entry.id}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void mutateEntry(entry, { pinned: !entry.pinned })}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                    >
                      <Pin size={11} />
                      {entry.pinned ? 'Unpin' : 'Pin'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void mutateEntry(entry, { archived: !entry.archived })}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                    >
                      {entry.archived ? <RotateCcw size={11} /> : <Archive size={11} />}
                      {entry.archived ? 'Restore' : 'Archive'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Mark ${entry.title} helpful`}
                      onClick={() => void mutateEntry(entry, { feedback: 'helpful' })}
                      className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-white/10 hover:text-emerald-200 disabled:opacity-50"
                    >
                      <ThumbsUp size={12} />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Mark ${entry.title} not helpful`}
                      onClick={() => void mutateEntry(entry, { feedback: 'not_helpful' })}
                      className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-white/10 hover:text-amber-200 disabled:opacity-50"
                    >
                      <ThumbsDown size={12} />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEditor(entry)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                    >
                      <Pencil size={11} />
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Delete ${entry.title}`}
                      onClick={() => requestDelete(entry)}
                      className="ml-auto rounded-md border border-pink-400/30 p-1.5 text-pink-200 hover:bg-pink-400/10 disabled:opacity-50"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* New / Edit memory modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="memory-editor-title">
          <form onSubmit={(event) => void submitEditor(event)} className="w-full max-w-lg space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 id="memory-editor-title" className="text-base font-semibold text-[var(--text)]">
                {editingEntry ? 'Edit memory' : 'New memory'}
              </h2>
              <button
                type="button"
                disabled={editorSaving}
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
                aria-label="Close editor"
              >
                <X size={16} />
              </button>
            </div>

            <label className="grid gap-1 text-xs text-[var(--muted)]">
              Title
              <input
                type="text"
                autoFocus
                maxLength={MAX_TITLE}
                value={draft.title}
                onChange={(event) => setDraft((prev) => ({ ...prev, title: event.target.value }))}
                className={inputClass}
              />
            </label>

            <label className="grid gap-1 text-xs text-[var(--muted)]">
              Body
              <textarea
                rows={7}
                maxLength={MAX_BODY}
                value={draft.body}
                onChange={(event) => setDraft((prev) => ({ ...prev, body: event.target.value }))}
                className={inputClass}
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs text-[var(--muted)]">
                Category
                <Select
                  value={draft.category}
                  onChange={(value) => setDraft((prev) => ({ ...prev, category: value }))}
                  options={categoriesList.map((cat) => ({ value: cat, label: cat }))}
                  className={inputClass}
                  aria-label="Category"
                />
              </label>

              <label className="grid gap-1 text-xs text-[var(--muted)]">
                Importance
                <Select
                  value={String(draft.importance)}
                  onChange={(value) => setDraft((prev) => ({ ...prev, importance: Number(value) }))}
                  options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} ${'★'.repeat(n)}` }))}
                  className={inputClass}
                  aria-label="Importance"
                />
              </label>
            </div>

            <label className="grid gap-1 text-xs text-[var(--muted)]">
              Tags (comma-separated, up to 20)
              <input
                type="text"
                value={draft.tags}
                onChange={(event) => setDraft((prev) => ({ ...prev, tags: event.target.value }))}
                placeholder="studio, decision, gotcha"
                className={inputClass}
              />
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--muted)]">
              <input
                type="checkbox"
                checked={draft.pinned}
                onChange={(event) => setDraft((prev) => ({ ...prev, pinned: event.target.checked }))}
              />
              Pinned (included in every context pack)
            </label>

            {editorError && (
              <div className="rounded-lg border border-pink-400/40 bg-pink-400/10 px-3 py-2 text-xs text-pink-200" role="alert">
                {editorError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={editorSaving}
                onClick={() => setEditorOpen(false)}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-[var(--text)] hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editorSaving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-50"
              >
                {editorSaving && <Loader2 size={13} className="animate-spin" />}
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation modal */}
      {confirmState && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="mem-confirm-title">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 id="mem-confirm-title" className="text-base font-semibold text-[var(--text)]">{confirmState.title}</h3>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
                aria-label="Close confirmation"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-sm text-[var(--muted)]">{confirmState.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-[var(--text)] hover:bg-white/10"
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
                      setBanner({ kind: 'error', text: errorText(cause) });
                      setConfirmState(null);
                    })
                    .finally(() => setConfirmBusy(false));
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                  confirmState.danger
                    ? 'bg-pink-400 text-black hover:bg-pink-300'
                    : 'bg-[var(--accent)] text-black hover:bg-[var(--accent-strong)]'
                }`}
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
