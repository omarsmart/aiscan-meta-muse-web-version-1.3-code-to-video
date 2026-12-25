import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Clipboard,
  Eye,
  FileCode2,
  Filter,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { DiffModal } from '../components/diff-viewer';
import { Select } from '../components/select';
import { get, patch, StudioApiError } from '../lib/api';
import { useStudioTopic } from '../lib/events';

interface FindingItem {
  id: string;
  status: 'open' | 'resolved' | 'waived' | string;
  severity: string;
  title: string;
  body?: string;
  file?: string;
  line?: number;
}

interface ReviewItem {
  id: string;
  status: string;
  title: string;
  created?: string;
  updated?: string;
  run?: number;
  cycles: number;
  commit?: { hash?: string; subject?: string };
  origin?: { model?: string };
  files?: Array<{ path: string; kind?: string }>;
  findings?: FindingItem[];
  human_override?: boolean;
  open_findings_count: number;
  reviewer_brief?: string;
  fixer_brief?: string;
  reviewer?: { model?: string };
  fixer?: { model?: string };
}

interface ReviewStats {
  total: number;
  findings_per_review: number;
  cycles: number;
  human_overrides: number;
  by_status: Record<string, number>;
  by_severity: Record<string, number>;
  by_model: Record<string, { reviews: number; findings: number }>;
}

interface ReviewsResponse {
  reviews: ReviewItem[];
  stats: ReviewStats;
}

interface DiffResponse {
  diff: string;
  note?: string;
}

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

const inputClass = 'w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]';

export function ReviewsView() {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'open' | 'all' | 'closed'>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [activeTab, setActiveTab] = useState<'briefs' | 'findings' | 'files'>('briefs');

  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [mobileEditing, setMobileEditing] = useState(false);

  const [activeDiff, setActiveDiff] = useState<{ title: string; diff: string; note?: string } | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [activePayload, setActivePayload] = useState<{ title: string; text: string } | null>(null);

  useEffect(() => {
    if (!activePayload) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActivePayload(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePayload]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await get<ReviewsResponse>('/api/reviews');
      setReviews(res.reviews || []);
      setStats(res.stats || null);
      setActiveId((res.reviews || []).some((r) => r.id === 'R2') ? 'R2' : null);
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Unable to load reviews.') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useStudioTopic(['reviews', 'profile'], () => {
    void load();
  });

  const activeReview = useMemo(
    () => reviews.find((r) => r.id === activeId) || null,
    [reviews, activeId],
  );

  const availableActors = useMemo(() => {
    const models = new Set<string>();
    for (const r of reviews) {
      if (r.origin?.model) models.add(r.origin.model);
      if (r.reviewer?.model) models.add(r.reviewer.model);
      if (r.fixer?.model) models.add(r.fixer.model);
    }
    return Array.from(models).sort();
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    let list = reviews;
    if (filterStatus === 'open') list = reviews.filter((r) => r.status !== 'closed');
    else if (filterStatus === 'closed') list = reviews.filter((r) => r.status === 'closed');

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          (r.id || '').toLowerCase().includes(q) ||
          (r.title || '').toLowerCase().includes(q) ||
          (r.reviewer?.model || '').toLowerCase().includes(q) ||
          (r.fixer?.model || '').toLowerCase().includes(q),
      );
    }
    if (actorFilter) {
      list = list.filter(
        (r) =>
          r.origin?.model === actorFilter ||
          r.reviewer?.model === actorFilter ||
          r.fixer?.model === actorFilter,
      );
    }
    return list;
  }, [reviews, filterStatus, searchQuery, actorFilter]);

  const selectReview = (id: string) => {
    setActiveId(id);
    setMobileEditing(true);
  };

  const showDiffModal = async (reviewId: string, path?: string, title = 'Diff') => {
    setDiffLoading(true);
    try {
      const url = path ? `/api/reviews/${encodeURIComponent(reviewId)}/diff?path=${encodeURIComponent(path)}` : `/api/reviews/${encodeURIComponent(reviewId)}/diff`;
      const res = await get<DiffResponse>(url);
      setActiveDiff({
        title,
        diff: res.diff || '',
        note: res.note || '',
      });
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to load diff.') });
    } finally {
      setDiffLoading(false);
    }
  };

  const transitionReview = async (reviewId: string, status: string, human = true) => {
    setBanner(null);
    try {
      await patch(`/api/reviews/${encodeURIComponent(reviewId)}/status`, { status, human });
      setBanner({ kind: 'ok', text: `Review status updated to ${status}.` });
      await load();
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to update review status.') });
    }
  };

  const resolveFinding = async (reviewId: string, findingId: string, action: 'resolve' | 'waive') => {
    setBanner(null);
    try {
      await patch(`/api/reviews/${encodeURIComponent(reviewId)}/findings/${encodeURIComponent(findingId)}`, {
        action,
        human: true,
      });
      setBanner({ kind: 'ok', text: `Finding ${findingId} ${action}d.` });
      await load();
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to update finding.') });
    }
  };

  const buildScanBlock = (r: ReviewItem): string => {
    const lines = ['--just-files', '--no-tree'];
    for (const f of r.files || []) {
      if (f.path) lines.push(f.path);
    }
    return lines.join('\n');
  };

  const writeClipboardText = async (text: string): Promise<boolean> => {
    try {
      if (window.isSecureContext && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to legacy copy path
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const copyTextPrompt = async (text?: string, okMsg = 'Copied to clipboard') => {
    if (!text) return;
    const ok = await writeClipboardText(text);
    if (!ok) {
      setBanner({ kind: 'error', text: 'Clipboard copy was blocked.' });
      return;
    }
    setBanner({ kind: 'ok', text: okMsg });
    setTimeout(() => setBanner(null), 2000);
  };

  const dispatchOpenFile = (path: string, line?: number) => {
    window.dispatchEvent(new CustomEvent('studio:open-file', { detail: { path, line } }));
  };

  return (
    <section className="flex h-full min-h-0 flex-col" aria-labelledby="reviews-title">
      <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
        <h1 id="reviews-title" className="text-base font-semibold tracking-[-.01em] text-[var(--text)]">Reviews</h1>
        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          aria-label="Refresh reviews"
          className="rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] transition hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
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
            {banner.kind === 'error' && <AlertCircle size={15} />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="rounded p-1 hover:bg-white/10" aria-label="Dismiss message">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Master-Detail Grid */}
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Sidebar list */}
        <aside className={`${mobileEditing ? 'hidden lg:flex' : 'flex'} min-h-0 min-w-0 flex-col border-b border-[var(--line)] lg:border-b-0 lg:border-r`} aria-label="Reviews list">
          <div className="flex shrink-0 flex-col gap-1.5 border-b border-[var(--line)] p-2.5">
            <label className="relative block">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-2 text-[var(--muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search id, title, model…"
                aria-label="Search reviews"
                className={`${inputClass} pl-7 text-xs`}
              />
            </label>

            <div className="flex gap-1.5">
              <Select
                value={actorFilter}
                onChange={(value) => setActorFilter(value)}
                aria-label="Filter by actor"
                className={`${inputClass} flex-1 text-xs`}
                options={[{ value: '', label: 'All Actors' }, ...availableActors.map((m) => ({ value: m, label: m }))]}
              />

              <Select
                value={filterStatus}
                onChange={(value) => setFilterStatus(value as 'open' | 'all' | 'closed')}
                aria-label="Filter by status"
                className={`${inputClass} flex-1 text-xs`}
                options={[
                  { value: 'open', label: 'Active' },
                  { value: 'all', label: 'All' },
                  { value: 'closed', label: 'Closed' },
                ]}
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-1" role="list" aria-label="Reviews">
            {loading && !reviews.length ? (
              <div className="flex items-center gap-2 p-3 text-xs text-[var(--muted)]">
                <Loader2 size={14} className="animate-spin" />
                Loading reviews…
              </div>
            ) : filteredReviews.length ? (
              filteredReviews.map((r) => {
                const current = r.id === activeId;
                const ts = Date.parse(r.updated || r.created || '');
                const statusColor = r.status === 'patched' || r.status === 'closed' ? 'bg-emerald-400/15 text-emerald-200' : 'bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-strong)]';

                return (
                  <button
                    key={r.id}
                    type="button"
                    role="listitem"
                    aria-current={current}
                    onClick={() => selectReview(r.id)}
                    className={`grid w-full gap-1 rounded-lg p-2.5 text-left transition ${
                      current ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]' : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${statusColor}`}>{r.status}</span>
                      <span className="font-mono text-[10px] text-[var(--muted)]">{r.id.replace(/^R/, '')}</span>
                    </div>
                    <div className="line-clamp-2 text-xs font-medium text-[var(--text)]" title={r.title || 'Untitled'}>
                      {r.title || 'Untitled'}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--muted)]">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        {r.reviewer?.model && <span>👁 {r.reviewer.model}</span>}
                        {r.fixer?.model && <span>🔧 {r.fixer.model}</span>}
                        <span className="font-mono">{r.commit?.hash?.slice(0, 6) || '—'}</span>
                      </div>
                      <span className={`shrink-0 ${r.open_findings_count > 0 ? 'text-pink-200' : 'text-emerald-200'}`}>
                        {r.open_findings_count} open
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs text-[var(--muted)]">No reviews match your filters.</div>
            )}
          </div>
        </aside>

        {/* Detail area */}
        <main className={`${mobileEditing ? 'flex' : 'hidden lg:flex'} min-h-0 min-w-0 flex-col bg-[var(--surface-raised)]`}>
          {activeReview ? (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Detail Header */}
              <div className="flex shrink-0 items-center gap-2 border-b border-[var(--line)] px-3 py-2">
                <button
                  type="button"
                  onClick={() => setMobileEditing(false)}
                  className="rounded-md border border-[var(--line)] px-2 py-1 text-xs text-[var(--muted)] hover:bg-white/10 lg:hidden"
                >
                  ←
                </button>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="font-mono text-xs text-[var(--muted)]">{activeReview.id}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${activeReview.status === 'patched' || activeReview.status === 'closed' ? 'bg-emerald-400/15 text-emerald-200' : 'bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-strong)]'}`}>
                    {activeReview.status}
                  </span>
                  {activeReview.human_override && (
                    <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-200">override</span>
                  )}
                  <span className="truncate text-xs text-[var(--muted)]">{activeReview.title || 'Untitled'}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={diffLoading}
                    onClick={() => void showDiffModal(activeReview.id, undefined, 'Full Commit Diff')}
                    className="rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] hover:bg-white/10 disabled:opacity-50"
                    title="View full diff"
                    aria-label="View full diff"
                  >
                    <FileCode2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void transitionReview(activeReview.id, 'patched', true)}
                    className="rounded-lg bg-[var(--accent)] p-2 text-black hover:bg-[var(--accent-strong)]"
                    title="Mark as patched"
                    aria-label="Mark as patched"
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void transitionReview(activeReview.id, 'closed', true)}
                    className="rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]"
                    title="Force close review"
                    aria-label="Force close review"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              {/* Sub-bar stats */}
              <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[11px] text-[var(--muted)]">
                <div>Commit: <code className="font-mono text-[var(--text)]">{activeReview.commit?.hash?.slice(0, 7) || 'none'}</code></div>
                <div>Cycles: <strong className="text-[var(--text)]">{activeReview.cycles}</strong></div>
                <div>Open: <strong className={activeReview.open_findings_count ? 'text-pink-200' : 'text-emerald-200'}>{activeReview.open_findings_count}</strong></div>
              </div>

              {/* Tabs */}
              <div className="flex shrink-0 border-b border-[var(--line)] px-2">
                {(['briefs', 'findings', 'files'] as const).map((tab) => {
                  const label = tab === 'briefs' ? 'Briefs' : tab === 'findings' ? `Findings (${activeReview.findings?.length || 0})` : `Files (${activeReview.files?.length || 0})`;
                  return (
                    <button
                      key={tab}
                      type="button"
                      aria-selected={activeTab === tab}
                      onClick={() => setActiveTab(tab)}
                      className={`border-b-2 px-3 py-2 text-[11px] font-medium transition ${
                        activeTab === tab
                          ? 'border-[var(--accent)] text-[var(--text)] font-semibold'
                          : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Tab contents */}
              <div className={activeTab === 'briefs' ? 'min-h-0 flex-1 flex flex-col overflow-hidden p-2.5 sm:p-3' : 'min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 space-y-2.5'}>
                {activeTab === 'briefs' && (
                  <section
                    aria-label="Review payloads"
                    className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]/60"
                  >
                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
                      <span className="text-[11px] font-semibold text-[var(--text)]">Payloads</span>
                      <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
                        3 cards · scroll to view
                      </span>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 sm:p-3 space-y-2.5">
                      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[11px] text-[var(--text)]">Reviewer Brief</strong>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActivePayload({ title: `${activeReview.id} — Reviewer Brief`, text: activeReview.reviewer_brief || 'No reviewer brief.' })}
                              className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Expand reviewer brief"
                              aria-label="Expand reviewer brief"
                            >
                              <Eye size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyTextPrompt(activeReview.reviewer_brief, 'Reviewer start prompt copied')}
                              className="rounded-md bg-[var(--accent)] p-1.5 text-black hover:bg-[var(--accent-strong)]"
                              title="Copy reviewer brief"
                              aria-label="Copy reviewer brief"
                            >
                              <Clipboard size={12} />
                            </button>
                          </div>
                        </div>
                        <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded border border-[var(--line)] bg-[var(--console-bg)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--muted)] sm:max-h-72">
                          {activeReview.reviewer_brief || 'No reviewer brief.'}
                        </pre>
                      </div>

                      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[11px] text-[var(--text)]">Fixer Brief</strong>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActivePayload({ title: `${activeReview.id} — Fixer Brief`, text: activeReview.fixer_brief || 'No fixer brief.' })}
                              className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Expand fixer brief"
                              aria-label="Expand fixer brief"
                            >
                              <Eye size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyTextPrompt(activeReview.fixer_brief, 'Fixer start prompt copied')}
                              className="rounded-md bg-[var(--accent)] p-1.5 text-black hover:bg-[var(--accent-strong)]"
                              title="Copy fixer brief"
                              aria-label="Copy fixer brief"
                            >
                              <Clipboard size={12} />
                            </button>
                          </div>
                        </div>
                        <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words rounded border border-[var(--line)] bg-[var(--console-bg)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--muted)] sm:max-h-72">
                          {activeReview.fixer_brief || 'No fixer brief.'}
                        </pre>
                      </div>

                      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[11px] text-[var(--text)]">Scan Block Payload</strong>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActivePayload({ title: `${activeReview.id} — Scan Block Payload`, text: buildScanBlock(activeReview) })}
                              className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Expand scan block"
                              aria-label="Expand scan block"
                            >
                              <Eye size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyTextPrompt(buildScanBlock(activeReview), 'Scan block copied')}
                              className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Copy scan block"
                              aria-label="Copy scan block"
                            >
                              <Clipboard size={12} />
                            </button>
                          </div>
                        </div>
                        <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded border border-[var(--line)] bg-[var(--console-bg)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--muted)] sm:max-h-60">
                          {buildScanBlock(activeReview)}
                        </pre>
                      </div>
                    </div>
                  </section>
                )}

                {activeTab === 'findings' && (
                  <div className="space-y-2">
                    {activeReview.findings?.length ? (
                      activeReview.findings.map((f) => (
                        <div key={f.id} className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-[var(--accent-strong)]">{f.id}</span>
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${f.status === 'open' ? 'bg-amber-400/15 text-amber-200' : 'bg-emerald-400/15 text-emerald-200'}`}>
                                {f.status}
                              </span>
                              <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[10px] text-[var(--muted)]">{f.severity}</span>
                            </div>
                            {f.status === 'open' && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void resolveFinding(activeReview.id, f.id, 'resolve')}
                                  className="rounded-md bg-[var(--accent)] p-1.5 text-black hover:bg-[var(--accent-strong)]"
                                  title="Resolve finding"
                                  aria-label="Resolve finding"
                                >
                                  <Check size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void resolveFinding(activeReview.id, f.id, 'waive')}
                                  className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]"
                                  title="Waive finding"
                                  aria-label="Waive finding"
                                >
                                  <SlidersHorizontal size={12} />
                                </button>
                              </div>
                            )}
                          </div>

                          <h3 className="text-xs font-semibold text-[var(--text)]">{f.title}</h3>
                          {f.body && <p className="whitespace-pre-wrap break-words text-[11px] text-[var(--muted)]">{f.body}</p>}
                          {f.file && (
                            <button
                              type="button"
                              onClick={() => dispatchOpenFile(f.file!, f.line)}
                              className="font-mono text-xs text-[var(--accent-strong)] hover:underline"
                            >
                              {f.file}{f.line ? `:${f.line}` : ''}
                            </button>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="p-6 text-center text-xs text-[var(--muted)]">No findings recorded for this review.</p>
                    )}
                  </div>
                )}

                {activeTab === 'files' && (
                  <div className="space-y-2">
                    {activeReview.files?.length ? (
                      activeReview.files.map((file) => (
                        <div key={file.path} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
                          <span className="font-mono text-[11px] text-[var(--text)] break-all">{file.path}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded border border-[var(--line)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)]">{file.kind || 'M'}</span>
                            <button
                              type="button"
                              disabled={diffLoading}
                              onClick={() => void showDiffModal(activeReview.id, file.path, file.path)}
                              className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                              title="View diff"
                              aria-label="View diff"
                            >
                              <FileCode2 size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => dispatchOpenFile(file.path)}
                              className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]"
                              title="Open file"
                              aria-label="Open file"
                            >
                              <ChevronRight size={12} />
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="p-6 text-center text-xs text-[var(--muted)]">No file change records.</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="space-y-4 max-w-sm">
                <ShieldCheck size={36} className="mx-auto text-[var(--muted)]" />
                <div>
                  <h2 className="text-base font-semibold text-[var(--text)]">No review selected</h2>
                  <p className="mt-1 text-xs text-[var(--muted)]">Pick a review from the sidebar to inspect cycles, briefs, and findings, or view aggregate statistics below.</p>
                </div>

                {stats && stats.total > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-2 text-left text-xs">
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                      <div className="text-[var(--muted)]">Total Reviews</div>
                      <div className="mt-1 text-lg font-bold text-[var(--text)]">{stats.total}</div>
                    </div>
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                      <div className="text-[var(--muted)]">Human Overrides</div>
                      <div className="mt-1 text-lg font-bold text-amber-200">{stats.human_overrides}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {activeDiff && (
        <DiffModal
          diff={activeDiff.diff}
          note={activeDiff.note}
          title={activeDiff.title}
          onClose={() => setActiveDiff(null)}
        />
      )}

      {activePayload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-payload-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActivePayload(null);
          }}
        >
          <div className="flex h-[85dvh] max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
              <strong id="review-payload-title" className="truncate text-sm text-[var(--text)]">
                {activePayload.title}
              </strong>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void copyTextPrompt(activePayload.text, `${activePayload.title} copied`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]"
                >
                  <Clipboard size={13} />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => setActivePayload(null)}
                  className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                  aria-label="Close payload dialog"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <pre className="min-h-0 flex-1 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words bg-[var(--console-bg)] p-4 font-mono text-xs leading-relaxed text-[var(--text)] select-text">
              {activePayload.text}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
