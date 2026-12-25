import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  Clipboard,
  FileText,
  FolderGit2,
  Layers,
  Loader2,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { ViewId } from '../components/app-shell';
import { get, StudioApiError } from '../lib/api';
import { useClipboard } from '../lib/clipboard';
import { useStudioEvents, useStudioTopic } from '../lib/events';
import {
  assemblePackText,
  downloadPackFile,
  getCachedPackText,
  prefetchPack,
  splitPackCached,
  usePasteLimit,
} from '../lib/pack-chunker';
import { useSession } from '../lib/session';

interface TaskSummary {
  id: string;
  title: string;
  priority: number;
  status: 'todo' | 'doing' | 'done';
  tags?: string[];
}

interface TasksResponse {
  tasks: TaskSummary[];
}

interface TokensResponse {
  estimated: number;
  limit: number;
  pct: number;
  warn_pct: number;
  run_count: number;
  last_pack: number;
}

interface PackEntry {
  ts: string;
  ext: 'txt' | 'json';
  size: number;
  approxTokens: number;
  parts: Array<{ part: number; name: string }>;
}

interface PacksResponse {
  packs: PackEntry[];
}

interface PackBreakdownSection {
  name: string;
  chars: number;
  tokens: number;
  pct: number;
  kind: 'signal' | 'overhead';
}

interface PackBreakdownResponse {
  totalTokens: number;
  signalTokens: number;
  overheadTokens: number;
  signalPct: number;
  overheadPct: number;
  sections: PackBreakdownSection[];
}

interface GitFile {
  x: string;
  y: string;
  path: string;
  orig?: string;
  secret?: boolean;
}

interface GitStatusResponse {
  available: boolean;
  reason?: string;
  branch?: string;
  track?: string;
  ahead?: number;
  behind?: number;
  hasRemote?: boolean;
  fetchedAt?: string | null;
  clean?: boolean;
  files?: GitFile[];
}

interface ReviewSummary {
  id: string;
  status: string;
  title?: string;
  open_findings_count: number;
}

interface ReviewsResponse {
  reviews: ReviewSummary[];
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

export function OverviewView({ onNavigate }: { onNavigate: (view: ViewId) => void }) {
  const { session, refreshSession } = useSession();
  const { connected, running } = useStudioEvents();

  const [tasks, setTasks] = useState<TaskSummary[]>([]);
  const [tokens, setTokens] = useState<TokensResponse | null>(null);
  const [packs, setPacks] = useState<PackEntry[]>([]);
  const [git, setGit] = useState<GitStatusResponse | null>(null);
  const [reviews, setReviews] = useState<ReviewSummary[]>([]);

  const [loading, setLoading] = useState(true);
  const [breakdown, setBreakdown] = useState<PackBreakdownResponse | null>(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [bannerError, setBannerError] = useState('');

  const loadTasks = useCallback(async () => {
    const res = await get<TasksResponse>('/api/tasks?status=open');
    setTasks(res.tasks || []);
  }, []);

  const loadTokens = useCallback(async () => {
    const res = await get<TokensResponse>('/api/tokens');
    setTokens(res);
  }, []);

  const loadPacks = useCallback(async () => {
    const res = await get<PacksResponse>('/api/packs');
    setPacks(res.packs || []);
    setBreakdown(null);
  }, []);

  const loadGit = useCallback(async () => {
    const res = await get<GitStatusResponse>('/api/git/status');
    setGit(res);
  }, []);

  const loadReviews = useCallback(async () => {
    const res = await get<ReviewsResponse>('/api/reviews?view=overview');
    setReviews(res.reviews || []);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setBannerError('');
    const results = await Promise.allSettled([
      loadTasks(),
      loadTokens(),
      loadPacks(),
      loadGit(),
      loadReviews(),
    ]);
    const firstErr = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (firstErr) {
      setBannerError(errorMessage(firstErr.reason, 'Some workspace metrics could not be loaded.'));
    }
    setLoading(false);
  }, [loadGit, loadPacks, loadReviews, loadTasks, loadTokens]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useStudioTopic(['tasks', 'profile'], () => { void loadTasks().catch(() => {}); });
  useStudioTopic(['tokens', 'packs', 'profile'], () => {
    void loadTokens().catch(() => {});
    void loadPacks().catch(() => {});
  });
  useStudioTopic(['history', 'packs', 'files'], () => { void loadGit().catch(() => {}); });
  useStudioTopic(['reviews', 'profile'], () => { void loadReviews().catch(() => {}); });

  const openTasks = useMemo(() => {
    const doing = tasks.filter((t) => t.status === 'doing');
    const todo = tasks.filter((t) => t.status === 'todo');
    return { doing, todo, ordered: [...doing, ...todo].slice(0, 5) };
  }, [tasks]);

  const openReviews = useMemo(
    () => reviews.filter((r) => r.status !== 'closed'),
    [reviews],
  );

  const { copyWithFallback } = useClipboard();
  const [pasteLimit] = usePasteLimit();
  const [packPartIdx, setPackPartIdx] = useState(1);
  const latestPack = packs[0] || null;

  useEffect(() => {
    setPackPartIdx(1);
  }, [latestPack?.ts, latestPack?.ext, pasteLimit]);

  useEffect(() => {
    if (latestPack) prefetchPack(latestPack, pasteLimit);
  }, [latestPack, pasteLimit]);

  const inspectBreakdown = async () => {
    if (!latestPack) return;
    if (breakdown) {
      setBreakdown(null);
      return;
    }
    setBreakdownLoading(true);
    try {
      const res = await get<PackBreakdownResponse>(`/api/packs/${latestPack.ts}/breakdown?ext=${latestPack.ext}`);
      setBreakdown(res);
    } catch (cause) {
      setBannerError(errorMessage(cause, 'Unable to load pack breakdown.'));
    } finally {
      setBreakdownLoading(false);
    }
  };

  const copyLatestPack = async () => {
    if (!latestPack) return;
    try {
      const cached = getCachedPackText(latestPack.ts, latestPack.ext, latestPack.parts, latestPack.size);
      const full = cached !== null
        ? cached
        : await assemblePackText(latestPack.ts, latestPack.ext, latestPack.parts, latestPack.size);
      const list = splitPackCached(latestPack.ts, latestPack.ext, latestPack.parts, full, pasteLimit, latestPack.size);
      const idx = Math.max(0, Math.min(list.length - 1, packPartIdx - 1));
      const active = list[idx];
      const msg = list.length > 1
        ? `Copied part ${active.part}/${list.length}${active.part === list.length ? ' (Final)' : ''}`
        : `Copied pack (${fmtBytes(active.text.length)})`;
      const ok = await copyWithFallback(active.text, msg);
      if (!ok) {
        setCopyStatus('error');
        setTimeout(() => setCopyStatus('idle'), 2600);
        return;
      }
      if (list.length > 1) setPackPartIdx(active.part < list.length ? active.part + 1 : 1);
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2200);
    } catch {
      setCopyStatus('error');
      setTimeout(() => setCopyStatus('idle'), 2600);
    }
  };

  const downloadLatestTxt = async () => {
    if (!latestPack) return;
    try {
      const full = getCachedPackText(latestPack.ts, latestPack.ext, latestPack.parts, latestPack.size)
        ?? await assemblePackText(latestPack.ts, latestPack.ext, latestPack.parts, latestPack.size);
      downloadPackFile(latestPack.ts, latestPack.ext, full);
    } catch (cause) {
      setBannerError(errorMessage(cause, 'Unable to download pack.'));
    }
  };

  return (
    <section className="mx-auto max-w-[1500px] space-y-6" aria-labelledby="overview-title">
      <div className="rounded-2xl border border-[var(--line)] bg-[linear-gradient(145deg,color-mix(in_srgb,var(--surface-raised)_94%,transparent),color-mix(in_srgb,var(--accent)_7%,var(--surface-raised)))] p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--accent-strong)]">
                Workspace Command Center
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  running
                    ? 'border-[var(--accent)]/40 bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-strong)]'
                    : connected
                      ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200'
                      : 'border-amber-400/35 bg-amber-400/10 text-amber-200'
                }`}
              >
                <Activity size={11} className={running ? 'animate-pulse' : ''} />
                {running ? 'Run active' : connected ? 'Live SSE' : 'Reconnecting'}
              </span>
            </div>

            <h1 id="overview-title" className="mt-3 text-4xl font-semibold tracking-[-.05em] text-[var(--text)] sm:text-6xl">
              {session?.rootName || 'AiScan Studio'}
            </h1>
            {session?.root && (
              <p className="mt-2 break-all font-mono text-xs text-[var(--muted)]">{session.root}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void refreshSession();
              void loadAll();
            }}
            disabled={loading}
            aria-label="Refresh workspace overview"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-black transition hover:bg-[var(--accent-strong)]"
          >
            Tasks ({tasks.length})
            <ArrowRight size={14} />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('notes')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] transition hover:bg-white/10"
          >
            Notes
          </button>
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] transition hover:bg-white/10"
          >
            <Search size={13} />
            Search
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] transition hover:bg-white/10"
          >
            Profile: {session?.profile || 'main'}
          </button>
          <span className="ml-auto hidden items-center gap-1.5 text-xs text-[var(--muted)] sm:inline-flex">
            Press <kbd className="rounded border border-[var(--line)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text)]">Ctrl+K</kbd> to jump anywhere
          </span>
        </div>
      </div>

      {bannerError && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-xs text-amber-200" role="alert">
          <AlertTriangle size={15} />
          {bannerError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Open Tasks */}
        <article className="flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-[var(--accent-strong)]" />
              <h2 className="text-base font-semibold text-[var(--text)]">Open Tasks</h2>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2 py-0.5 text-[var(--accent-strong)]">
                {openTasks.doing.length} doing
              </span>
              <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[var(--muted)]">
                {openTasks.todo.length} to do
              </span>
            </div>
          </div>

          <div className="mt-4 flex-1 space-y-2">
            {loading && !tasks.length ? (
              <div className="flex items-center gap-2 py-6 text-xs text-[var(--muted)]">
                <Loader2 size={14} className="animate-spin" />
                Loading tasks…
              </div>
            ) : openTasks.ordered.length ? (
              openTasks.ordered.map((task) => (
                <div key={task.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-[var(--accent-strong)]">{task.id}</span>
                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-[var(--muted)]">p{task.priority}</span>
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${task.status === 'doing' ? 'bg-emerald-400/15 text-emerald-200' : 'bg-white/5 text-[var(--muted)]'}`}>
                        {task.status}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm text-[var(--text)]">{task.title}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-6 text-xs text-[var(--muted)]">No open tasks. Add one from the Tasks view.</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="mt-4 inline-flex items-center gap-1.5 self-start text-xs font-medium text-[var(--accent-strong)] hover:underline"
          >
            Manage tasks
            <ArrowRight size={13} />
          </button>
        </article>

        {/* Latest Context Pack & Token Session */}
        <article className="flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package size={16} className="text-[var(--accent-strong)]" />
              <h2 className="text-base font-semibold text-[var(--text)]">Context Pack &amp; Token Budget</h2>
            </div>
            {tokens && (
              <span className="text-xs text-[var(--muted)]">
                {tokens.run_count} run(s)
              </span>
            )}
          </div>

          <div className="mt-4 space-y-4">
            {tokens && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--muted)]">Token session</span>
                  <span className="font-mono text-[var(--text)]">
                    {tokens.estimated.toLocaleString()} / {tokens.limit.toLocaleString()} ({tokens.pct.toFixed(1)}%)
                  </span>
                </div>
                <div
                  className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface-raised)]"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(tokens.pct)}
                >
                  <div
                    className={`h-full transition-all ${
                      tokens.pct >= tokens.warn_pct
                        ? 'bg-pink-400'
                        : tokens.pct >= tokens.warn_pct * 0.8
                          ? 'bg-amber-400'
                          : 'bg-[var(--accent)]'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, tokens.pct))}%` }}
                  />
                </div>
              </div>
            )}

            {latestPack ? (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[var(--text)]">{fmtTs(latestPack.ts)}</div>
                    <div className="mt-0.5 text-xs text-[var(--muted)]">
                      {latestPack.ext}{latestPack.parts.length > 1 ? ` ×${latestPack.parts.length}` : ''} · {fmtBytes(latestPack.size)} · ~{latestPack.approxTokens.toLocaleString()} tokens
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copyLatestPack()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]"
                    >
                      {copyStatus === 'copied' ? <Check size={13} /> : <Clipboard size={13} />}
                      {copyStatus === 'copied' ? 'Copied' : copyStatus === 'error' ? 'Copy failed' : (pasteLimit > 0 ? `Copy part ${packPartIdx}` : 'Copy pack')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void downloadLatestTxt()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-white/10"
                    >
                      <FileText size={13} />
                      .{latestPack.ext}
                    </button>
                    <button
                      type="button"
                      onClick={() => void inspectBreakdown()}
                      disabled={breakdownLoading}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-white/10 disabled:opacity-50"
                    >
                      {breakdownLoading ? <Loader2 size={13} className="animate-spin" /> : <Layers size={13} />}
                      {breakdown ? 'Hide budget' : 'Signal budget'}
                    </button>
                  </div>
                </div>

                {breakdown && (
                  <div className="space-y-2 border-t border-[var(--line)] pt-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-emerald-200">Signal: {breakdown.signalPct}% (~{breakdown.signalTokens.toLocaleString()} tok)</span>
                      <span className="text-[var(--muted)]">Overhead: {breakdown.overheadPct}% (~{breakdown.overheadTokens.toLocaleString()} tok)</span>
                    </div>
                    <div className="space-y-1">
                      {breakdown.sections.slice(0, 5).map((sec) => (
                        <div key={sec.name} className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                          <span className="truncate">{sec.name}</span>
                          <span className="shrink-0 font-mono">~{sec.tokens.toLocaleString()} ({sec.pct}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--muted)]">No context packs generated yet for this profile.</p>
            )}
          </div>
        </article>

        {/* Working Tree (Git) */}
        <article className="flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FolderGit2 size={16} className="text-[var(--accent-strong)]" />
              <h2 className="text-base font-semibold text-[var(--text)]">Working Tree</h2>
            </div>
            {git?.available && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2 py-0.5 font-mono text-[var(--accent-strong)]">
                  {git.branch || '(detached)'}
                </span>
                {git.hasRemote && (git.ahead || git.behind) ? (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono ${
                      git.behind
                        ? 'bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-strong)]'
                        : 'border border-[var(--line)] text-[var(--muted)]'
                    }`}
                    title={git.behind ? `${git.behind} unpulled commit(s) available` : `${git.ahead} commit(s) ahead`}
                  >
                    {git.ahead ? `↑${git.ahead}` : ''}
                    {git.ahead && git.behind ? ' ' : ''}
                    {git.behind ? `↓${git.behind}` : ''}
                  </span>
                ) : null}
                <span className={`rounded-full px-2 py-0.5 ${git.clean ? 'bg-emerald-400/15 text-emerald-200' : 'bg-amber-400/15 text-amber-200'}`}>
                  {git.clean ? 'clean' : `${git.files?.length || 0} change(s)`}
                </span>
              </div>
            )}
          </div>

          <div className="mt-4 flex-1">
            {!git ? (
              <div className="flex items-center gap-2 py-4 text-xs text-[var(--muted)]">
                <Loader2 size={14} className="animate-spin" />
                Checking working tree…
              </div>
            ) : !git.available ? (
              <p className="text-xs text-[var(--muted)]">Git status unavailable: {git.reason || 'not a git repository'}.</p>
            ) : git.clean ? (
              <p className="text-xs text-[var(--muted)]">Working tree is clean{git.track ? ` (${git.track})` : ''}.</p>
            ) : (
              <div className="space-y-1.5">
                {(git.files || []).slice(0, 6).map((file) => (
                  <div key={`${file.x}${file.y}:${file.path}`} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs">
                    <span className="min-w-0 truncate font-mono text-[var(--text)]">
                      <span className="mr-2 text-[var(--accent-strong)]">{`${file.x}${file.y}`.replace(/ /g, '·')}</span>
                      {file.orig ? `${file.orig} → ${file.path}` : file.path}
                    </span>
                    {file.secret && <span className="shrink-0 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-200">secret</span>}
                  </div>
                ))}
                {(git.files?.length || 0) > 6 && (
                  <p className="pt-1 text-[11px] text-[var(--muted)]">+{(git.files?.length || 0) - 6} more modified file(s)</p>
                )}
              </div>
            )}
          </div>
        </article>

        {/* Review Obligations & Safety */}
        <article className="flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-[var(--accent-strong)]" />
              <h2 className="text-base font-semibold text-[var(--text)]">Reviews &amp; Guardrails</h2>
            </div>
            <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-xs text-[var(--muted)]">
              {openReviews.length} open
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-2">
            {openReviews.slice(0, 4).map((rev) => (
              <div key={rev.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[var(--accent-strong)]">{rev.id}</span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-[var(--muted)]">{rev.status}</span>
                  </div>
                  <p className="mt-1 truncate text-[var(--text)]">{rev.title || 'Pending review'}</p>
                </div>
                <span className={`shrink-0 font-mono ${rev.open_findings_count > 0 ? 'text-amber-200' : 'text-[var(--muted)]'}`}>
                  {rev.open_findings_count} finding(s)
                </span>
              </div>
            ))}
            {openReviews.length === 0 && (
              <p className="text-xs text-[var(--muted)]">No open review obligations.</p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
            <span>
              Confirm key: {session?.hasKey ? <strong className="text-emerald-200">present</strong> : <strong className="text-amber-200">not created yet</strong>}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="font-medium text-[var(--accent-strong)] hover:underline"
            >
              Configure Studio →
            </button>
          </div>
        </article>
      </div>
    </section>
  );
}
