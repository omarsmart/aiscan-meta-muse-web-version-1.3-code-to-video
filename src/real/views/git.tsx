import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  FileCode2,
  FolderOpen,
  GitBranch,
  GitCommit,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { DiffModal, DiffViewer } from '../components/diff-viewer';
import { get, post, StudioApiError } from '../lib/api';
import { useStudioTopic } from '../lib/events';
import { getPref, setPref } from '../lib/prefs';
import {
  hasOpenModal,
  matchesBinding,
  parseChord,
  useShortcuts,
  withShortcutTip,
  type ShortcutId,
} from '../lib/shortcuts';

interface GitFile {
  x: string;
  y: string;
  path: string;
  orig?: string;
  untracked?: boolean;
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
  fetchError?: string;
  fetchCooldown?: number;
  stagedCount?: number;
  unstagedCount?: number;
  untrackedCount?: number;
  clean?: boolean;
  files?: GitFile[];
}

interface GitCommitItem {
  hash: string;
  author: string;
  when: string;
  subject: string;
}

interface GitLogResponse {
  commits: GitCommitItem[];
  reason?: string;
}

interface DiffResponse {
  diff: string;
  note?: string;
}

interface CommitDetailResponse {
  info: {
    hash: string;
    author: string;
    email: string;
    date: string;
    message: string;
  };
  stat: string;
  diff: string;
}

interface SelectedFileTarget {
  kind: 'file';
  file: GitFile;
  staged: boolean;
}

interface SelectedCommitTarget {
  kind: 'commit';
  hash: string;
  subject: string;
  author: string;
  when: string;
}

type InspectorTarget = SelectedFileTarget | SelectedCommitTarget;

const inputClass =
  'w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]';

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof StudioApiError ? `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}` : fallback;
}

function statusCode(f: GitFile, staged: boolean): string {
  const code = staged ? f.x : f.y;
  return code === ' ' || code === '?' ? (staged ? 'A' : '?') : code;
}

function statusBadgeClass(code: string): string {
  if (code === 'A' || code === '?' || code === 'C') return 'bg-[color-mix(in_srgb,var(--ok)_16%,transparent)] text-[var(--ok)]';
  if (code === 'D') return 'bg-[color-mix(in_srgb,var(--err)_16%,transparent)] text-[var(--err)]';
  return 'bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn)]';
}

export function GitView() {
  const [status, setStatus] = useState<GitStatusResponse | null>(null);
  const [commits, setCommits] = useState<GitCommitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string; action?: { label: string; onClick: () => void } } | null>(null);

  // Commit Composer
  const [commitMsg, setCommitMsg] = useState('');
  const [commitBody, setCommitBody] = useState('');
  const [commitAmend, setCommitAmend] = useState(false);
  const [commitBusy, setCommitBusy] = useState(false);

  // Inspector & selection
  const [target, setTarget] = useState<InspectorTarget | null>(null);
  const [mobilePane, setMobilePane] = useState<'changes' | 'commits' | 'inspector'>('changes');
  const [fileFilter, setFileFilter] = useState('');

  // Inspector diff content
  const [diffContent, setDiffContent] = useState<{ title: string; diff: string; note?: string } | null>(null);
  const [commitDetail, setCommitDetail] = useState<CommitDetailResponse | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [modalDiff, setModalDiff] = useState<{ title: string; diff: string; note?: string } | null>(null);

  // Confirmation dialogs
  const [discardTarget, setDiscardTarget] = useState<GitFile | null>(null);
  const [discardBusy, setDiscardBusy] = useState(false);
  const [secretWarn, setSecretWarn] = useState<{ paths: string[]; isAll: boolean } | null>(null);

  // Sync (pull/push)
  const [syncBusy, setSyncBusy] = useState<'pull' | 'push' | null>(null);
  const [pushConfirmOpen, setPushConfirmOpen] = useState(false);
  const [pushRemember, setPushRemember] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);

  const reqIdRef = useRef(0);

  const load = useCallback(async (opts?: { forceFetch?: boolean; clearBanner?: boolean }) => {
    setLoading(true);
    if (opts?.clearBanner) setBanner(null);
    try {
      const statusUrl = opts?.forceFetch ? '/api/git/status?fetch=1' : '/api/git/status';
      const [st, lg] = await Promise.all([
        get<GitStatusResponse>(statusUrl),
        get<GitLogResponse>('/api/git/log?n=40'),
      ]);
      setStatus(st);
      setCommits(lg.commits || []);
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Unable to inspect git repository.') });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!commits.length || target) return;
    const c = commits.find((x) => x.hash === '47b1b9f') || commits[0];
    void selectCommit(c);
    const el = rootRef.current?.querySelector('[aria-label="Source control panel"] .overflow-y-auto') as HTMLElement | null;
    if (el) el.scrollTop = el.scrollHeight;
  }, [commits]);

  useStudioTopic(['git', 'history', 'packs', 'files'], () => {
    void load();
  });

  useEffect(() => {
    if (!status?.available || !status.hasRemote) return;
    if (status.fetchCooldown === 0) return;
    const ms = Math.max(15, status.fetchCooldown || 60) * 1000;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (syncBusy !== null) return;
      const el = rootRef.current;
      if (!el || el.getClientRects().length === 0) return;
      void load();
    }, ms);
    return () => window.clearInterval(id);
  }, [load, status?.available, status?.hasRemote, status?.fetchCooldown, syncBusy]);

  useEffect(() => {
    if (!discardTarget && !secretWarn && !modalDiff && !pushConfirmOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (pushConfirmOpen) setPushConfirmOpen(false);
      else if (modalDiff) setModalDiff(null);
      else if (secretWarn) setSecretWarn(null);
      else if (discardTarget && !discardBusy) setDiscardTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [discardTarget, discardBusy, secretWarn, modalDiff, pushConfirmOpen]);

  const stagedFiles = useMemo(
    () => (status?.files || []).filter((f) => f.x !== ' ' && f.x !== '?'),
    [status],
  );

  const unstagedFiles = useMemo(
    () => (status?.files || []).filter((f) => f.y !== ' ' || f.untracked),
    [status],
  );

  const filteredStaged = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return stagedFiles;
    return stagedFiles.filter((f) => f.path.toLowerCase().includes(q) || (f.orig && f.orig.toLowerCase().includes(q)));
  }, [stagedFiles, fileFilter]);

  const filteredUnstaged = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return unstagedFiles;
    return unstagedFiles.filter((f) => f.path.toLowerCase().includes(q) || (f.orig && f.orig.toLowerCase().includes(q)));
  }, [unstagedFiles, fileFilter]);

  const selectFile = useCallback(async (file: GitFile, staged: boolean) => {
    const nextTarget: SelectedFileTarget = { kind: 'file', file, staged };
    setTarget(nextTarget);
    setMobilePane('inspector');
    setCommitDetail(null);
    const reqId = ++reqIdRef.current;
    setInspectorLoading(true);
    try {
      const q = file.untracked
        ? `path=${encodeURIComponent(file.path)}&untracked=1`
        : `path=${encodeURIComponent(file.path)}${staged ? '&staged=1' : ''}`;
      const res = await get<DiffResponse>(`/api/git/diff?${q}`);
      if (reqId !== reqIdRef.current) return;
      setDiffContent({
        title: `${file.path}${staged ? ' (staged)' : ''}`,
        diff: res.diff || '',
        note: res.note || '',
      });
    } catch (cause) {
      if (reqId === reqIdRef.current) {
        setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to generate diff.') });
      }
    } finally {
      if (reqId === reqIdRef.current) setInspectorLoading(false);
    }
  }, []);

  const selectCommit = useCallback(async (commit: GitCommitItem) => {
    const nextTarget: SelectedCommitTarget = {
      kind: 'commit',
      hash: commit.hash,
      subject: commit.subject,
      author: commit.author,
      when: commit.when,
    };
    setTarget(nextTarget);
    setMobilePane('inspector');
    setDiffContent(null);
    const reqId = ++reqIdRef.current;
    setInspectorLoading(true);
    try {
      const res = await get<CommitDetailResponse>(`/api/git/show?hash=${encodeURIComponent(commit.hash)}`);
      if (reqId !== reqIdRef.current) return;
      setCommitDetail(res);
      setDiffContent({
        title: `${commit.hash}: ${commit.subject}`,
        diff: res.diff || '',
        note: res.stat || '',
      });
    } catch (cause) {
      if (reqId === reqIdRef.current) {
        setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to inspect commit.') });
      }
    } finally {
      if (reqId === reqIdRef.current) setInspectorLoading(false);
    }
  }, []);

  const dispatchOpenFile = (path: string) => {
    window.dispatchEvent(new CustomEvent('studio:open-file', { detail: { path } }));
  };

  const handleStage = async (paths?: string[], stageAll = false, force = false) => {
    setBanner(null);
    if (stageAll && !force) {
      const secrets = (status?.files || []).filter((f) => f.secret);
      if (secrets.length > 0) {
        setSecretWarn({ paths: secrets.map((f) => f.path), isAll: true });
        return;
      }
    } else if (paths && !force) {
      const secret = (status?.files || []).filter((f) => paths.includes(f.path) && f.secret);
      if (secret.length > 0) {
        setSecretWarn({ paths: secret.map((f) => f.path), isAll: false });
        return;
      }
    }
    try {
      const payload = stageAll ? { all: true, force } : { paths, force };
      await post('/api/git/stage', payload);
      setSecretWarn(null);
      await load();
      if (target?.kind === 'file' && paths?.includes(target.file.path)) {
        void selectFile(target.file, true);
      }
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to stage file(s).') });
    }
  };

  const handleUnstage = async (paths?: string[], unstageAll = false) => {
    setBanner(null);
    try {
      const payload = unstageAll ? { all: true } : { paths };
      await post('/api/git/unstage', payload);
      await load();
      if (target?.kind === 'file' && paths?.includes(target.file.path)) {
        void selectFile(target.file, false);
      }
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Failed to unstage file(s).') });
    }
  };

  const handleDiscard = async (file: GitFile) => {
    setDiscardBusy(true);
    try {
      await post('/api/git/discard', { paths: [file.path] });
      setDiscardTarget(null);
      setBanner({ kind: 'ok', text: `Discarded changes in ${file.path}.` });
      if (target?.kind === 'file' && target.file.path === file.path) {
        setTarget(null);
        setDiffContent(null);
      }
      await load();
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, `Failed to discard ${file.path}.`) });
    } finally {
      setDiscardBusy(false);
    }
  };

  const handleCommit = async () => {
    const msg = commitMsg.trim();
    if (!msg && !commitAmend) {
      setBanner({ kind: 'error', text: 'Commit subject is required.' });
      return;
    }
    if (!stagedFiles.length && !commitAmend) {
      setBanner({ kind: 'error', text: 'Nothing staged to commit. Stage changes first.' });
      return;
    }
    setCommitBusy(true);
    setBanner(null);
    try {
      const res = await post<{ ok: boolean; hash: string; subject: string }>('/api/git/commit', {
        message: msg,
        body: commitBody.trim() || undefined,
        amend: commitAmend,
      });
      setBanner({ kind: 'ok', text: `Committed ${res.hash || 'HEAD'}: ${res.subject || msg}` });
      setCommitMsg('');
      setCommitBody('');
      setCommitAmend(false);
      await load();
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'Git commit failed.') });
    } finally {
      setCommitBusy(false);
    }
  };

  const handlePull = async () => {
    if (syncBusy) return;
    setBanner(null);
    setSyncBusy('pull');
    try {
      const res = await post<{ ok: boolean; summary: string; hint?: string; filesChanged?: number }>('/api/git/pull', {});
      if (res.ok) {
        if (res.summary === 'up-to-date') {
          setBanner({ kind: 'ok', text: 'Already up to date.' });
        } else {
          const n = res.filesChanged || 0;
          setBanner({ kind: 'ok', text: `Pulled from ${status?.track || 'upstream'}${n ? ` — ${n} file(s) changed` : ''}.` });
        }
        await load();
      } else {
        setBanner({ kind: 'error', text: res.hint || 'git pull failed.' });
      }
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'git pull failed.') });
    } finally {
      setSyncBusy(null);
    }
  };

  const doPush = async (setUpstream = false) => {
    if (syncBusy) return;
    setBanner(null);
    setSyncBusy('push');
    try {
      const res = await post<{ ok: boolean; summary: string; hint?: string; commitsPushed?: number }>('/api/git/push', setUpstream ? { setUpstream: true } : {});
      if (res.ok) {
        if (res.summary === 'up-to-date') {
          setBanner({ kind: 'ok', text: 'Everything up-to-date.' });
        } else {
          const n = res.commitsPushed || 0;
          setBanner({ kind: 'ok', text: `Pushed${n ? ` ${n} commit(s)` : ''} to ${status?.track || 'upstream'}.` });
        }
        await load();
      } else if (res.summary === 'no-upstream' && !setUpstream) {
        setBanner({
          kind: 'error',
          text: res.hint || 'Current branch has no upstream.',
          action: { label: 'Push with --set-upstream', onClick: () => void doPush(true) },
        });
      } else {
        setBanner({ kind: 'error', text: res.hint || 'git push failed.' });
      }
    } catch (cause) {
      setBanner({ kind: 'error', text: errorMessage(cause, 'git push failed.') });
    } finally {
      setSyncBusy(null);
    }
  };

  const handlePushClick = () => {
    if (syncBusy) return;
    if (getPref('git.push.skipConfirm', false)) {
      void doPush();
    } else {
      setPushRemember(false);
      setPushConfirmOpen(true);
    }
  };

  const confirmPush = (remember: boolean) => {
    if (remember) setPref('git.push.skipConfirm', true);
    setPushConfirmOpen(false);
    void doPush();
  };

  const { bindings } = useShortcuts();
  const syncRef = useRef({ pull: handlePull, push: handlePushClick, commit: handleCommit, bindings });
  syncRef.current = { pull: handlePull, push: handlePushClick, commit: handleCommit, bindings };

  useEffect(() => {
    const isVisible = () => {
      const el = rootRef.current;
      return Boolean(el && el.getClientRects().length > 0);
    };
    const onKey = (event: KeyboardEvent) => {
      if (!isVisible() || hasOpenModal()) return;
      const s = syncRef.current;
      const pullKey = s.bindings['git.pull'];
      const pushKey = s.bindings['git.push'];
      if (pullKey && !parseChord(pullKey) && matchesBinding(event, pullKey)) {
        event.preventDefault();
        void s.pull();
      } else if (pushKey && !parseChord(pushKey) && matchesBinding(event, pushKey)) {
        event.preventDefault();
        s.push();
      }
    };
    const onChord = (ev: Event) => {
      if (!isVisible() || hasOpenModal()) return;
      const id = (ev as CustomEvent<{ id?: ShortcutId }>).detail?.id;
      if (id === 'git.pull') void syncRef.current.pull();
      else if (id === 'git.push') syncRef.current.push();
      else if (id === 'git.commit') void syncRef.current.commit();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('studio:shortcut', onChord as EventListener);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('studio:shortcut', onChord as EventListener);
    };
  }, []);

  const onComposerKeyDown = (event: ReactKeyboardEvent) => {
    const commitKey = bindings['git.commit'];
    if (commitKey && !parseChord(commitKey) && matchesBinding(event.nativeEvent, commitKey)) {
      event.preventDefault();
      void handleCommit();
    }
  };

  const onToggleAmend = (checked: boolean) => {
    setCommitAmend(checked);
    if (checked && !commitMsg && commits.length > 0) {
      setCommitMsg(commits[0].subject || '');
    }
  };

  const totalChanges = (status?.files || []).length;
  const canCommit = (commitMsg.trim().length > 0 || commitAmend) && (stagedFiles.length > 0 || commitAmend) && !commitBusy;

  return (
    <section ref={rootRef} className="flex h-full min-h-0 flex-col gap-3" aria-labelledby="git-title">
      {/* Fixed native toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <GitBranch size={16} className="text-[var(--accent-strong)]" />
          <h1 id="git-title" className="text-base font-semibold tracking-[-.01em] text-[var(--text)]">Git</h1>
          {status?.available && (
            <>
              <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2.5 py-0.5 font-mono text-xs text-[var(--accent-strong)]">
                {status.branch || '(detached)'}
              </span>
              {status.hasRemote && (
                <span className="rounded-full border border-[var(--line)] bg-[var(--surface-raised)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)]">
                  {status.ahead ? `↑${status.ahead}` : ''}
                  {status.behind ? ` ↓${status.behind}` : ''}
                  {!status.ahead && !status.behind ? 'synced' : ''}
                </span>
              )}
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  status.clean ? 'bg-[color-mix(in_srgb,var(--ok)_15%,transparent)] text-[var(--ok)]' : 'bg-[color-mix(in_srgb,var(--warn)_15%,transparent)] text-[var(--warn)]'
                }`}
              >
                {status.clean ? 'clean' : `${totalChanges} change(s)`}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!status?.hasRemote || syncBusy !== null || loading}
            onClick={() => void handlePull()}
            aria-label="Pull from upstream"
            title={
              !status?.hasRemote
                ? 'No remote configured'
                : withShortcutTip(
                    status?.behind ? `Pull ${status.behind} commit(s) from upstream` : 'Pull from upstream',
                    bindings['git.pull'],
                  )
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
              status?.behind
                ? 'border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--accent)_14%,var(--surface-raised))] text-[var(--accent-strong)] hover:bg-[color-mix(in_srgb,var(--accent)_22%,var(--surface-raised))]'
                : 'border-[var(--line)] bg-[var(--surface-raised)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
            }`}
          >
            {syncBusy === 'pull' ? <Loader2 size={14} className="animate-spin" /> : <ArrowDown size={14} />}
            <span className="hidden sm:inline">Pull</span>
            {status?.behind ? (
              <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_22%,transparent)] px-1.5 font-mono text-[10px] text-[var(--accent-strong)]">
                {status.behind}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            disabled={!status?.hasRemote || syncBusy !== null || loading}
            onClick={handlePushClick}
            aria-label="Push to upstream"
            title={
              !status?.hasRemote
                ? 'No remote configured'
                : withShortcutTip(
                    status?.ahead ? `Push ${status.ahead} commit(s) to upstream` : 'Push to upstream',
                    bindings['git.push'],
                  )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)] disabled:opacity-50"
          >
            {syncBusy === 'push' ? <Loader2 size={14} className="animate-spin" /> : <ArrowUp size={14} />}
            <span className="hidden sm:inline">Push</span>
            {status?.ahead ? (
              <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_22%,transparent)] px-1.5 font-mono text-[10px] text-[var(--accent-strong)]">
                {status.ahead}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load({ forceFetch: true, clearBanner: true })}
            aria-label="Refresh git status and check remote"
            title={
              status?.fetchedAt
                ? `Refresh and fetch remote (last checked ${new Date(status.fetchedAt).toLocaleTimeString()})`
                : 'Refresh git status and check remote'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)] disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {status?.available && status.hasRemote && (status.behind || 0) > 0 && (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color-mix(in_srgb,var(--accent)_12%,var(--surface-raised))] px-3.5 py-2 text-xs text-[var(--text)]"
        >
          <span className="flex min-w-0 flex-1 items-center gap-2 break-words">
            <ArrowDown size={14} className="shrink-0 text-[var(--accent-strong)]" />
            <span>
              <strong className="font-semibold text-[var(--accent-strong)]">{status.behind}</strong>{' '}
              unpulled commit{status.behind === 1 ? '' : 's'} available
              {status.track ? ` (${status.track})` : ' on remote'}
              {status.fetchedAt ? (
                <span className="ml-1.5 text-[11px] text-[var(--muted)]">
                  · checked {new Date(status.fetchedAt).toLocaleTimeString()}
                </span>
              ) : null}
            </span>
          </span>
          <button
            type="button"
            disabled={syncBusy !== null || loading}
            onClick={() => void handlePull()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-50"
          >
            {syncBusy === 'pull' ? <Loader2 size={12} className="animate-spin" /> : <ArrowDown size={12} />}
            Pull now
          </button>
        </div>
      )}

      {status?.available && status.hasRemote && status.fetchError && (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--warn)_10%,var(--surface-raised))] px-3.5 py-1.5 text-[11px] text-[var(--warn)]"
        >
          <span className="flex min-w-0 flex-1 items-center gap-1.5 break-words">
            <AlertTriangle size={13} className="shrink-0" />
            <span>Couldn&apos;t check remote for updates: {status.fetchError}</span>
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load({ forceFetch: true })}
            className="shrink-0 rounded-md border border-[color-mix(in_srgb,var(--warn)_40%,transparent)] px-2 py-0.5 font-medium hover:bg-[var(--hover)] disabled:opacity-50"
          >
            Retry
          </button>
        </div>
      )}

      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm ${
            banner.kind === 'error'
              ? 'border-[color-mix(in_srgb,var(--err)_40%,transparent)] bg-[color-mix(in_srgb,var(--err)_12%,transparent)] text-[var(--err)]'
              : 'border-[color-mix(in_srgb,var(--ok)_40%,transparent)] bg-[color-mix(in_srgb,var(--ok)_12%,transparent)] text-[var(--ok)]'
          }`}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2 break-words">
            {banner.kind === 'error' && <AlertCircle size={15} className="shrink-0" />}
            {banner.text}
          </span>
          {banner.action && (
            <button
              type="button"
              onClick={banner.action.onClick}
              className="shrink-0 rounded-md border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] hover:bg-[var(--hover)]"
            >
              {banner.action.label}
            </button>
          )}
          <button type="button" onClick={() => setBanner(null)} className="shrink-0 rounded p-1 hover:bg-[var(--hover)]" aria-label="Dismiss message">
            <X size={14} />
          </button>
        </div>
      )}

      {loading && !status ? (
        <div className="flex flex-1 items-center justify-center gap-2 py-12 text-sm text-[var(--muted)]">
          <Loader2 size={16} className="animate-spin" />
          Loading git status…
        </div>
      ) : !status?.available ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-6 text-sm text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">Git unavailable</h2>
          <p className="mt-2">{status?.reason || 'This project root is not a Git repository.'}</p>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(360px,1fr)_minmax(0,1.25fr)]">
          {/* Left Pane: Composer + Changes + Commits */}
          <aside
            className={`${mobilePane === 'inspector' ? 'hidden lg:flex' : 'flex'} min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]`}
            aria-label="Source control panel"
          >
            {/* Commit Composer */}
            <div className="shrink-0 space-y-2.5 border-b border-[var(--line)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text)]">Commit</span>
                <span
                  className={`font-mono text-[10.5px] ${commitMsg.length > 72 ? 'text-[var(--warn)]' : 'text-[var(--muted)]'}`}
                  title="Recommended git subject limit is 72 chars"
                >
                  {commitMsg.length}/72
                </span>
              </div>

              <input
                type="text"
                value={commitMsg}
                maxLength={200}
                onChange={(event) => setCommitMsg(event.target.value)}
                onKeyDown={onComposerKeyDown}
                placeholder="Commit subject (e.g. fix(run): ensure log scrolls)…"
                aria-label="Commit subject"
                className={inputClass}
              />

              <textarea
                rows={2}
                value={commitBody}
                maxLength={4000}
                onChange={(event) => setCommitBody(event.target.value)}
                onKeyDown={onComposerKeyDown}
                placeholder="Optional description/body…"
                aria-label="Commit body"
                className={`${inputClass} resize-y font-mono text-xs`}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={commitAmend}
                    onChange={(event) => onToggleAmend(event.target.checked)}
                  />
                  Amend last commit
                </label>

                <button
                  type="button"
                  disabled={!canCommit}
                  onClick={() => void handleCommit()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-45"
                  title="Commit staged changes (Ctrl/Cmd+Enter)"
                >
                  {commitBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  <span>{commitAmend ? 'Amend commit' : 'Commit'}</span>
                </button>
              </div>
            </div>

            {/* Mobile section tabs & search */}
            <div className="shrink-0 space-y-2 border-b border-[var(--line)] p-3">
              <div className="flex items-center gap-1.5 lg:hidden" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobilePane === 'changes'}
                  onClick={() => setMobilePane('changes')}
                  className={`rounded-full border px-3 py-1 text-xs transition ${
                    mobilePane === 'changes'
                      ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] font-semibold text-[var(--accent-strong)]'
                      : 'border-[var(--line)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
                  }`}
                >
                  Changes ({totalChanges})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobilePane === 'commits'}
                  onClick={() => setMobilePane('commits')}
                  className={`rounded-full border px-3 py-1 text-xs transition ${
                    mobilePane === 'commits'
                      ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] font-semibold text-[var(--accent-strong)]'
                      : 'border-[var(--line)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
                  }`}
                >
                  Commits ({commits.length})
                </button>
              </div>

              <label className="relative block">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-[var(--muted)]" />
                <input
                  type="search"
                  value={fileFilter}
                  onChange={(event) => setFileFilter(event.target.value)}
                  placeholder="Filter changed files…"
                  aria-label="Filter changed files"
                  maxLength={120}
                  className={`${inputClass} pl-8`}
                />
              </label>
            </div>

            {/* Scrollable file lists + commits */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3">
              {/* Staged Changes section */}
              {(mobilePane === 'changes' || window.innerWidth >= 1024) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                      <span>Staged Changes</span>
                      <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[10.5px] text-[var(--muted)]">
                        {stagedFiles.length}
                      </span>
                    </div>
                    {stagedFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleUnstage(undefined, true)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                        title="Unstage all files"
                      >
                        <Minus size={11} />
                        Unstage all
                      </button>
                    )}
                  </div>

                  {stagedFiles.length ? (
                    filteredStaged.map((f) => {
                      const code = statusCode(f, true);
                      const isSelected = target?.kind === 'file' && target.file.path === f.path && target.staged;
                      return (
                        <div
                          key={`staged:${f.path}`}
                          onClick={() => void selectFile(f, true)}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-2 text-xs transition ${
                            isSelected
                              ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))]'
                              : 'border-[var(--line)] bg-[var(--surface)] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(code)}`}>
                              {code}
                            </span>
                            <span className="truncate font-mono text-[var(--text)]" title={f.path}>
                              {f.orig ? `${f.orig} → ${f.path}` : f.path}
                            </span>
                            {f.secret && (
                              <span className="shrink-0 rounded bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] px-1.5 py-0.5 text-[10px] text-[var(--warn)]">
                                secret
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => void selectFile(f, true)}
                              className="rounded-md border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Inspect staged diff"
                            >
                              Diff
                            </button>
                            <button
                              type="button"
                              onClick={() => dispatchOpenFile(f.path)}
                              className="rounded-md border border-[var(--line)] p-1 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Open file in editor"
                            >
                              <FolderOpen size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleUnstage([f.path])}
                              className="rounded-md border border-[var(--line)] p-1 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Unstage this file"
                            >
                              <Minus size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-lg border border-dashed border-[var(--line)] p-3 text-center text-xs text-[var(--muted)]">
                      No staged changes. Click (+) on changes below to stage.
                    </div>
                  )}
                </div>
              )}

              {/* Unstaged Changes section */}
              {(mobilePane === 'changes' || window.innerWidth >= 1024) && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between gap-2 px-1 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                      <span>Changes</span>
                      <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[10.5px] text-[var(--muted)]">
                        {unstagedFiles.length}
                      </span>
                    </div>
                    {unstagedFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleStage(undefined, true)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                        title="Stage all files"
                      >
                        <Plus size={11} />
                        Stage all
                      </button>
                    )}
                  </div>

                  {unstagedFiles.length ? (
                    filteredUnstaged.map((f) => {
                      const code = statusCode(f, false);
                      const isSelected = target?.kind === 'file' && target.file.path === f.path && !target.staged;
                      return (
                        <div
                          key={`unstaged:${f.path}`}
                          onClick={() => void selectFile(f, false)}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-2 text-xs transition ${
                            isSelected
                              ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))]'
                              : 'border-[var(--line)] bg-[var(--surface)] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(code)}`}>
                              {code}
                            </span>
                            <span className="truncate font-mono text-[var(--text)]" title={f.path}>
                              {f.orig ? `${f.orig} → ${f.path}` : f.path}
                            </span>
                            {f.secret && (
                              <span className="shrink-0 rounded bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] px-1.5 py-0.5 text-[10px] text-[var(--warn)]">
                                secret
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => void selectFile(f, false)}
                              className="rounded-md border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Inspect unstaged diff"
                            >
                              Diff
                            </button>
                            <button
                              type="button"
                              onClick={() => dispatchOpenFile(f.path)}
                              className="rounded-md border border-[var(--line)] p-1 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                              title="Open file in editor"
                            >
                              <FolderOpen size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDiscardTarget(f)}
                              className="rounded-md border border-[color-mix(in_srgb,var(--err)_35%,transparent)] p-1 text-[var(--err)] hover:bg-[color-mix(in_srgb,var(--err)_12%,transparent)]"
                              title="Discard changes in this file"
                            >
                              <Trash2 size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleStage([f.path])}
                              className="rounded-md bg-[var(--accent)] p-1 text-black hover:bg-[var(--accent-strong)]"
                              title="Stage this file"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-lg border border-dashed border-[var(--line)] p-3 text-center text-xs text-[var(--muted)]">
                      Working tree clean. No unstaged changes.
                    </div>
                  )}
                </div>
              )}

              {/* Recent commits section */}
              {(mobilePane === 'commits' || window.innerWidth >= 1024) && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between gap-2 px-1 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                      <GitCommit size={14} className="text-[var(--accent-strong)]" />
                      <span>Recent Commits</span>
                    </div>
                    <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[10.5px] text-[var(--muted)]">
                      {commits.length}
                    </span>
                  </div>

                  {commits.length ? (
                    commits.map((c) => {
                      const isSelected = target?.kind === 'commit' && target.hash === c.hash;
                      return (
                        <div
                          key={c.hash}
                          onClick={() => void selectCommit(c)}
                          className={`grid cursor-pointer gap-1 rounded-lg border p-2 text-xs transition ${
                            isSelected
                              ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))]'
                              : 'border-[var(--line)] bg-[var(--surface)] hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-[var(--accent-strong)]">
                              {c.hash}
                            </span>
                            <span className="text-[10.5px] text-[var(--muted)]">
                              {c.when}
                            </span>
                          </div>
                          <div className="truncate text-xs font-medium text-[var(--text)]" title={c.subject}>
                            {c.subject}
                          </div>
                          <div className="truncate text-[10.5px] text-[var(--muted)]">
                            {c.author}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-lg border border-dashed border-[var(--line)] p-3 text-center text-xs text-[var(--muted)]">
                      No commits recorded.
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* Right Pane: Inspector (File Diff or Commit Details) */}
          <main
            className={`${mobilePane === 'inspector' ? 'flex' : 'hidden lg:flex'} min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]`}
            aria-label="Git inspector"
          >
            {target ? (
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Header */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobilePane('changes')}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-xs text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)] lg:hidden"
                    >
                      <ChevronLeft size={13} />
                      Back
                    </button>
                    {target.kind === 'file' ? (
                      <>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${statusBadgeClass(
                            statusCode(target.file, target.staged),
                          )}`}
                        >
                          {target.staged ? 'STAGED' : 'CHANGES'}
                        </span>
                        <span className="truncate font-mono text-xs font-semibold text-[var(--text)]" title={target.file.path}>
                          {target.file.path}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="rounded bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-strong)]">
                          COMMIT
                        </span>
                        <span className="truncate text-xs font-semibold text-[var(--text)]" title={target.subject}>
                          {target.subject}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {diffContent && (
                      <button
                        type="button"
                        onClick={() => setModalDiff(diffContent)}
                        className="rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                        title="Expand diff in fullscreen modal"
                      >
                        <Maximize2 size={13} />
                      </button>
                    )}

                    {target.kind === 'file' && (
                      <>
                        <button
                          type="button"
                          onClick={() => dispatchOpenFile(target.file.path)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
                          title="Open file in editor"
                        >
                          <FolderOpen size={12} />
                          <span className="hidden sm:inline">Open</span>
                        </button>

                        {target.staged ? (
                          <button
                            type="button"
                            onClick={() => void handleUnstage([target.file.path])}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-xs text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                          >
                            <Minus size={12} />
                            Unstage
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setDiscardTarget(target.file)}
                              className="inline-flex items-center gap-1 rounded-md border border-[color-mix(in_srgb,var(--err)_35%,transparent)] px-2 py-1 text-xs text-[var(--err)] hover:bg-[color-mix(in_srgb,var(--err)_12%,transparent)]"
                            >
                              <Trash2 size={12} />
                              <span className="hidden sm:inline">Discard</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleStage([target.file.path])}
                              className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-1 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]"
                            >
                              <Plus size={12} />
                              Stage
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Body */}
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3">
                  {target.kind === 'commit' && commitDetail && (
                    <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--muted)]">
                        <span className="font-mono text-xs font-bold text-[var(--accent-strong)]">
                          {commitDetail.info.hash}
                        </span>
                        <span>{commitDetail.info.date}</span>
                      </div>
                      <div className="font-semibold text-sm text-[var(--text)]">
                        {commitDetail.info.message.split('\n')[0]}
                      </div>
                      {commitDetail.info.message.split('\n').slice(1).join('\n').trim() && (
                        <p className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-[var(--muted)]">
                          {commitDetail.info.message.split('\n').slice(1).join('\n').trim()}
                        </p>
                      )}
                      <div className="text-[11px] text-[var(--muted)]">
                        Author: <span className="text-[var(--text)]">{commitDetail.info.author}</span>{' '}
                        {commitDetail.info.email && `<${commitDetail.info.email}>`}
                      </div>
                    </div>
                  )}

                  {inspectorLoading ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-xs text-[var(--muted)]">
                      <Loader2 size={15} className="animate-spin" />
                      Loading diff…
                    </div>
                  ) : diffContent ? (
                    <DiffViewer diff={diffContent.diff} note={diffContent.note} />
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="grid flex-1 place-items-center p-8 text-center">
                <div className="max-w-sm space-y-2">
                  <FileCode2 size={32} className="mx-auto text-[var(--muted)]" />
                  <h2 className="text-sm font-semibold text-[var(--text)]">No selection</h2>
                  <p className="text-xs text-[var(--muted)]">
                    Select a staged file, modified file, or recent commit from the left pane to view diffs and details.
                  </p>
                </div>
              </div>
            )}
          </main>
        </div>
      )}

      {/* Push confirmation modal */}
      {pushConfirmOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm git push"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPushConfirmOpen(false);
          }}
        >
          <div className="w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--text)]">
              Push {status?.ahead ? `${status.ahead} commit(s)` : 'current branch'} to {status?.track || 'upstream'}?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
              This sends your local commits to the remote repository. Anyone with access will see them.
            </p>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--muted)]">
              <input
                type="checkbox"
                checked={pushRemember}
                onChange={(event) => setPushRemember(event.target.checked)}
              />
              Don&apos;t ask again for this repo
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPushConfirmOpen(false)}
                className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => confirmPush(pushRemember)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]"
              >
                <ArrowUp size={13} />
                Push
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discard confirmation modal */}
      {discardTarget && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Discard changes in ${discardTarget.path}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !discardBusy) setDiscardTarget(null);
          }}
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--text)]">
              Discard changes in {discardTarget.path}?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
              {discardTarget.untracked
                ? 'This untracked file will be permanently deleted from disk. This operation cannot be undone.'
                : 'All uncommitted modifications in this file will be reverted to the HEAD version. This operation cannot be undone.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={discardBusy}
                onClick={() => setDiscardTarget(null)}
                className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={discardBusy}
                onClick={() => void handleDiscard(discardTarget)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--err)] px-3.5 py-1.5 text-xs font-semibold text-black hover:opacity-90 disabled:opacity-50"
              >
                {discardBusy && <Loader2 size={13} className="animate-spin" />}
                Discard changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Secret file warning modal */}
      {secretWarn && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Secret files detected"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSecretWarn(null);
          }}
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[color-mix(in_srgb,var(--warn)_45%,transparent)] bg-[var(--surface-raised)] p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-[var(--warn)]">
              <AlertTriangle size={18} />
              <h3 className="text-base font-semibold text-[var(--text)]">Potential secrets detected</h3>
            </div>
            <p className="text-xs text-[var(--muted)]">
              The following file(s) match known secret patterns (.env, keys, credentials). Staging them may leak sensitive tokens:
            </p>
            <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2 font-mono text-xs text-[var(--warn)]">
              {secretWarn.paths.map((p) => (
                <div key={p} className="truncate">{p}</div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSecretWarn(null)}
                className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleStage(secretWarn.isAll ? undefined : secretWarn.paths, secretWarn.isAll, true)}
                className="rounded-lg bg-[var(--warn)] px-3.5 py-1.5 text-xs font-semibold text-black hover:opacity-90"
              >
                Force stage anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {modalDiff && (
        <DiffModal
          diff={modalDiff.diff}
          note={modalDiff.note}
          title={modalDiff.title}
          onClose={() => setModalDiff(null)}
        />
      )}
    </section>
  );
}
