import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Eye, Loader2, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { Select } from '../components/select';
import { del, get, patch, post, StudioApiError } from '../lib/api';
import { useStudioTopic } from '../lib/events';

export type TaskStatus = 'todo' | 'doing' | 'done';
export interface Task { id: string; title: string; body?: string; priority: number; tags: string[]; status: TaskStatus; }
interface TaskResponse { tasks: Task[]; }
interface Draft { title: string; body: string; priority: number; tags: string; }
type TaskGroupFilter = { kind: 'status'; status: TaskStatus | 'all' } | { kind: 'tag'; tag: string };
const columns: Array<{ status: TaskStatus; label: string }> = [{ status: 'doing', label: 'In progress' }, { status: 'todo', label: 'To do' }, { status: 'done', label: 'Done' }];
const emptyDraft: Draft = { title: '', body: '', priority: 3, tags: '' };
function messageFor(error: unknown): string { return error instanceof StudioApiError ? `${error.message}${error.hint ? ` — ${error.hint}` : ''}` : 'Unable to update tasks.'; }

export function TasksView({ active }: { active?: boolean }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [showDone, setShowDone] = useState(true);
  const [quickTitle, setQuickTitle] = useState('');
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<Task | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [groupModal, setGroupModal] = useState<TaskGroupFilter | null>(null);
  const [groupQuery, setGroupQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await get<TaskResponse>(`/api/tasks?status=${showDone ? 'all' : 'open'}`);
      setTasks(response.tasks || []);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setLoading(false);
    }
  }, [showDone]);

  const hasLoadedRef = useRef(false);
  const lastShowDoneRef = useRef(showDone);
  useEffect(() => {
    if (active && (!hasLoadedRef.current || tasks.length === 0 || lastShowDoneRef.current !== showDone)) {
      hasLoadedRef.current = true;
      lastShowDoneRef.current = showDone;
      void load();
    }
  }, [load, active, tasks.length, showDone]);

  useStudioTopic(['tasks', 'profile'], () => {
    if (active) void load();
  });

  useEffect(() => {
    if (!groupModal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (editorOpen) {
        setEditorOpen(false);
        setEditing(null);
      } else {
        setGroupModal(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [groupModal, editorOpen]);

  const visibleColumns = showDone ? columns : columns.slice(0, 2);
  const grouped = useMemo(
    () => new Map(visibleColumns.map(({ status }) => [status, tasks.filter((task) => task.status === status)])),
    [tasks, visibleColumns],
  );

  const groupBaseTasks = useMemo(() => {
    if (!groupModal) return [];
    if (groupModal.kind === 'tag') return tasks.filter((task) => task.tags.includes(groupModal.tag));
    return groupModal.status === 'all' ? tasks : tasks.filter((task) => task.status === groupModal.status);
  }, [tasks, groupModal]);

  const groupTasks = useMemo(() => {
    const q = groupQuery.trim().toLowerCase();
    if (!q) return groupBaseTasks;
    return groupBaseTasks.filter(
      (task) =>
        task.id.toLowerCase().includes(q)
        || task.title.toLowerCase().includes(q)
        || (task.body || '').toLowerCase().includes(q)
        || task.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }, [groupBaseTasks, groupQuery]);

  const openGroup = (filter: TaskGroupFilter) => {
    setGroupQuery('');
    setGroupModal(filter);
    if (((filter.kind === 'status' && (filter.status === 'done' || filter.status === 'all')) || filter.kind === 'tag') && !showDone) {
      setShowDone(true);
    }
  };

  const switchGroup = (filter: TaskGroupFilter) => {
    setGroupModal(filter);
    if (((filter.kind === 'status' && (filter.status === 'done' || filter.status === 'all')) || filter.kind === 'tag') && !showDone) {
      setShowDone(true);
    }
  };

  const updateTask = async (task: Task, changes: Partial<Task>) => {
    setError('');
    try {
      await patch(`/api/tasks/${task.id}`, changes);
      await load();
    } catch (cause) {
      setError(messageFor(cause));
    }
  };

  const addQuick = async () => {
    const title = quickTitle.trim();
    if (!title) return;
    if (title.length > 240) {
      setError('Task titles must be 240 characters or fewer.');
      return;
    }
    setSaving(true);
    try {
      await post('/api/tasks', { title });
      setQuickTitle('');
      await load();
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setSaving(false);
    }
  };

  const openEditor = (task?: Task) => {
    setEditing(task || null);
    setEditorOpen(true);
    setDraft(
      task
        ? { title: task.title, body: task.body || '', priority: task.priority, tags: task.tags.join(', ') }
        : emptyDraft,
    );
  };

  const saveDraft = async () => {
    const title = draft.title.trim();
    if (!title) {
      setError('A task title is required.');
      return;
    }
    if (title.length > 240) {
      setError('Task titles must be 240 characters or fewer.');
      return;
    }
    const payload = {
      title,
      body: draft.body,
      priority: Number(draft.priority),
      tags: draft.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    };
    setSaving(true);
    try {
      if (editing) await patch(`/api/tasks/${editing.id}`, payload);
      else await post('/api/tasks', payload);
      setEditing(null);
      setEditorOpen(false);
      await load();
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (task: Task) => {
    if (!window.confirm(`Delete ${task.id} permanently?`)) return;
    setError('');
    try {
      await del(`/api/tasks/${task.id}`);
      await load();
    } catch (cause) {
      setError(messageFor(cause));
    }
  };

  const input = 'w-full rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-2.5 text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]';

  const statusDot = (status: TaskStatus) => (status === 'doing' ? 'var(--warn)' : status === 'done' ? 'var(--ok)' : 'var(--info)');
  const statusLabel = (status: TaskStatus) => columns.find((col) => col.status === status)?.label || status;

  const editorCard = (
    <div
      className="grid w-full max-w-2xl gap-3 rounded-xl border border-[color-mix(in_srgb,var(--accent)_28%,var(--line))] bg-[var(--surface-raised)] p-4 shadow-2xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-editor-title"
    >
      <div className="flex items-center justify-between">
        <h2 id="task-editor-title" className="text-base font-semibold text-[var(--text)]">
          {editing ? `Edit ${editing.id}` : 'New task'}
        </h2>
        <button
          type="button"
          className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
          onClick={() => { setEditorOpen(false); setEditing(null); }}
          aria-label="Close editor"
        >
          <X size={17} />
        </button>
      </div>
      <label className="grid gap-1.5 text-xs text-[var(--muted)]">
        Title
        <input
          className={input}
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          autoFocus
          maxLength={240}
        />
      </label>
      <label className="grid gap-1.5 text-xs text-[var(--muted)]">
        Details
        <textarea
          className={input}
          rows={5}
          value={draft.body}
          onChange={(event) => setDraft({ ...draft, body: event.target.value })}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <label className="grid gap-1.5 text-xs text-[var(--muted)]">
          Priority
          <Select
            className={input}
            value={String(draft.priority)}
            onChange={(value) => setDraft({ ...draft, priority: Number(value) })}
            aria-label="Priority"
            options={[1, 2, 3, 4, 5].map((priority) => ({
              value: String(priority),
              label: `p${priority}${priority === 1 ? ' (highest)' : ''}`,
            }))}
          />
        </label>
        <label className="grid gap-1.5 text-xs text-[var(--muted)]">
          Tags
          <input
            className={input}
            value={draft.tags}
            onChange={(event) => setDraft({ ...draft, tags: event.target.value })}
            placeholder="design, ui"
          />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm text-[var(--text)] hover:bg-[var(--hover)]"
          onClick={() => { setEditorOpen(false); setEditing(null); }}
        >
          Cancel
        </button>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
          onClick={() => void saveDraft()}
          disabled={saving}
        >
          {saving && <Loader2 size={15} className="animate-spin" />}
          Save
        </button>
      </div>
    </div>
  );

  const renderActions = (task: Task) => (
    <div className="flex items-center gap-1.5">
      {task.status === 'todo' && (
        <button
          type="button"
          className="inline-flex items-center justify-center rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
          onClick={() => void updateTask(task, { status: 'doing' })}
          aria-label={`Start ${task.id}`}
          title="Start"
        >
          <ChevronRight size={14} />
        </button>
      )}
      {task.status === 'doing' && (
        <button
          type="button"
          className="inline-flex items-center justify-center rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
          onClick={() => void updateTask(task, { status: 'todo' })}
          aria-label={`Move ${task.id} back to To do`}
          title="Move back"
        >
          <ChevronLeft size={14} />
        </button>
      )}
      <button
        type="button"
        className="inline-flex items-center justify-center rounded-md border border-[var(--accent)]/30 p-1.5 text-[var(--accent-strong)] hover:bg-[var(--hover)]"
        onClick={() => void updateTask(task, { status: task.status === 'done' ? 'todo' : 'done' })}
        aria-label={task.status === 'done' ? `Reopen ${task.id}` : `Complete ${task.id}`}
        title={task.status === 'done' ? 'Reopen' : 'Complete'}
      >
        {task.status === 'done' ? <RefreshCw size={14} /> : <Check size={14} />}
      </button>
      <button
        type="button"
        className="inline-flex items-center justify-center rounded-md border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
        onClick={() => openEditor(task)}
        aria-label={`Edit ${task.id}`}
        title="Edit"
      >
        <Pencil size={14} />
      </button>
      <button
        type="button"
        className="ml-auto inline-flex items-center justify-center rounded-md border border-[color-mix(in_srgb,var(--err)_35%,transparent)] p-1.5 text-[var(--err)] hover:bg-[color-mix(in_srgb,var(--err)_12%,transparent)]"
        onClick={() => void remove(task)}
        aria-label={`Delete ${task.id}`}
        title="Delete"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );

  const groupHeading = groupModal
    ? groupModal.kind === 'tag'
      ? `#${groupModal.tag}`
      : groupModal.status === 'all'
        ? 'All tasks'
        : statusLabel(groupModal.status)
    : '';

  return (
    <section className="flex h-full min-h-0 flex-col" aria-labelledby="tasks-title">
      <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
        <h1 id="tasks-title" className="text-base font-semibold tracking-[-.01em] text-[var(--text)]">Tasks</h1>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)]"
            onClick={() => openGroup({ kind: 'status', status: 'all' })}
            aria-label="View all tasks in dialog"
            title="View task groups in a scrollable dialog"
          >
            <Eye size={14} />
            <span>View group</span>
          </button>
          <button
            type="button"
            className="rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] transition hover:bg-[var(--hover)] disabled:opacity-50"
            onClick={() => void load()}
            aria-label="Refresh tasks"
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <input
          className={`${input} min-w-0 flex-1 basis-full sm:basis-64`}
          value={quickTitle}
          onChange={(event) => setQuickTitle(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') void addQuick(); }}
          placeholder="Add a task and press Enter…"
          aria-label="Quick add task"
          maxLength={240}
        />
        <button
          type="button"
          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 text-sm font-semibold text-black transition hover:bg-[var(--accent-strong)] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
          onClick={() => void addQuick()}
          disabled={saving || !quickTitle.trim()}
        >
          <Plus size={16} />
          Add task
        </button>
        <button
          type="button"
          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--line)] px-3 text-sm text-[var(--text)] transition hover:bg-[var(--hover)] sm:flex-none"
          onClick={() => openEditor()}
        >
          <Plus size={16} />
          Detailed
        </button>
        <label className="flex w-full items-center gap-2 px-1 text-xs text-[var(--muted)] sm:w-auto">
          <input type="checkbox" checked={showDone} onChange={(event) => setShowDone(event.target.checked)} /> Show done
        </label>
      </div>

      {error && (
        <div className="my-3 flex items-center gap-2 rounded-lg border border-[color-mix(in_srgb,var(--err)_40%,transparent)] bg-[color-mix(in_srgb,var(--err)_12%,transparent)] px-3 py-2.5 text-sm text-[var(--err)]" role="alert">
          <X size={16} />
          {error}
        </div>
      )}

      {editorOpen && !groupModal && <div className="mb-6 mt-3">{editorCard}</div>}

      {loading && !tasks.length ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-sm text-[var(--muted)]" aria-live="polite">
          <Loader2 className="animate-spin" />
          Loading tasks…
        </div>
      ) : (
        <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visibleColumns.map(({ status, label }) => {
            const items = grouped.get(status) || [];
            return (
              <section
                className="flex min-h-0 flex-col min-w-0 rounded-xl border border-[var(--line)] bg-[color-mix(in_srgb,var(--surface-raised)_72%,transparent)] p-3"
                key={status}
                aria-labelledby={`column-${status}`}
              >
                <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                  <h2 id={`column-${status}`} className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--text)]">
                    <span className="dot" style={{ background: statusDot(status) }} aria-hidden="true" />
                    {label}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[11px] text-[var(--muted)]">{items.length}</span>
                    <button
                      type="button"
                      className="rounded-md border border-[var(--line)] p-1 text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)]"
                      onClick={() => openGroup({ kind: 'status', status })}
                      aria-label={`View ${label} tasks`}
                      title={`View ${label} tasks in scrollable dialog`}
                    >
                      <Eye size={13} />
                    </button>
                  </div>
                </div>
                {items.length ? (
                  <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto">
                    {items.map((task) => (
                      <article className="grid shrink-0 gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] p-3.5" key={task.id}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2 py-1 text-[11px] text-[var(--accent-strong)]">{task.id}</span>
                          <span className="rounded-full bg-[var(--hover)] px-2 py-1 text-[11px] text-[var(--muted)]" title="Priority">p{task.priority}</span>
                        </div>
                        <h3 className="text-sm font-semibold leading-snug text-[var(--text)]">{task.title}</h3>
                        {task.body && (
                          <p className="line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-[var(--muted)]" title={task.body}>
                            {task.body}
                          </p>
                        )}
                        {task.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 text-[11px] text-[var(--accent-strong)]">
                            {task.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                className="rounded px-1 py-0.5 hover:bg-[var(--hover)] hover:underline"
                                onClick={() => openGroup({ kind: 'tag', tag })}
                                title={`View #${tag} tasks`}
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}
                        {renderActions(task)}
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="grid min-h-28 flex-1 place-items-center rounded-lg border border-dashed border-[var(--line)] text-xs text-[var(--muted)]">
                    Nothing here yet.
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {groupModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-group-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setGroupModal(null);
          }}
        >
          <div className="flex h-[85dvh] max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl">
            <div className="shrink-0 space-y-2.5 border-b border-[var(--line)] px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {groupModal.kind === 'status' && groupModal.status !== 'all' && (
                    <span className="dot" style={{ background: statusDot(groupModal.status) }} aria-hidden="true" />
                  )}
                  <h2 id="task-group-title" className="truncate text-sm font-semibold text-[var(--text)]">
                    {groupHeading}
                  </h2>
                  <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                    {groupTasks.length}
                  </span>
                </div>
                <button
                  type="button"
                  className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                  onClick={() => setGroupModal(null)}
                  aria-label="Close task group dialog"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {columns.map(({ status, label }) => {
                  const activeTab = groupModal.kind === 'status' && groupModal.status === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                        activeTab
                          ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-strong)] font-medium'
                          : 'border-[var(--line)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
                      }`}
                      onClick={() => switchGroup({ kind: 'status', status })}
                    >
                      <span className="dot" style={{ background: statusDot(status) }} aria-hidden="true" />
                      {label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs transition ${
                    groupModal.kind === 'status' && groupModal.status === 'all'
                      ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-strong)] font-medium'
                      : 'border-[var(--line)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
                  }`}
                  onClick={() => switchGroup({ kind: 'status', status: 'all' })}
                >
                  All
                </button>
                {groupModal.kind === 'tag' && (
                  <span className="inline-flex items-center rounded-full border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-strong)]">
                    #{groupModal.tag}
                  </span>
                )}
                <input
                  type="search"
                  className="ml-auto min-w-[140px] flex-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] outline-none transition focus:border-[var(--accent)] sm:max-w-[220px]"
                  value={groupQuery}
                  onChange={(event) => setGroupQuery(event.target.value)}
                  placeholder="Filter tasks…"
                  aria-label="Filter tasks in group"
                  maxLength={120}
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2.5">
              {loading && !tasks.length ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--muted)]">
                  <Loader2 size={15} className="animate-spin" />
                  Loading tasks…
                </div>
              ) : groupTasks.length ? (
                groupTasks.map((task) => (
                  <article
                    key={task.id}
                    className="grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2 py-0.5 text-[11px] font-mono text-[var(--accent-strong)]">
                        {task.id}
                      </span>
                      <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[11px] text-[var(--muted)]" title="Priority">
                        p{task.priority}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                        <span className="dot" style={{ background: statusDot(task.status) }} aria-hidden="true" />
                        {statusLabel(task.status)}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold leading-snug text-[var(--text)] break-words">
                      {task.title}
                    </h3>
                    {task.body && (
                      <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--muted)]">
                        {task.body}
                      </p>
                    )}
                    {task.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 text-[11px] text-[var(--accent-strong)]">
                        {task.tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            className="rounded px-1 py-0.5 hover:bg-[var(--hover)] hover:underline"
                            onClick={() => switchGroup({ kind: 'tag', tag })}
                            title={`Filter by #${tag}`}
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}
                    {renderActions(task)}
                  </article>
                ))
              ) : (
                <div className="grid place-items-center gap-2 rounded-lg border border-dashed border-[var(--line)] p-8 text-center text-xs text-[var(--muted)]">
                  <span>No tasks match this group.</span>
                  {groupQuery && (
                    <button
                      type="button"
                      className="rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
                      onClick={() => setGroupQuery('')}
                    >
                      Clear filter
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-4 py-2.5">
              <span className="text-xs text-[var(--muted)]">
                {groupTasks.length} of {groupBaseTasks.length} task(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
                  onClick={() => openEditor()}
                >
                  <Plus size={14} />
                  New task
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]"
                  onClick={() => setGroupModal(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editorOpen && groupModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setEditorOpen(false);
              setEditing(null);
            }
          }}
        >
          {editorCard}
        </div>
      )}
    </section>
  );
}
