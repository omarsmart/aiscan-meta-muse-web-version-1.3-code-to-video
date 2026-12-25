import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Clipboard,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { get, post, skillInspectUploadRaw, StudioApiError } from '../lib/api';
import { useStudioTopic } from '../lib/events';
import { Select } from '../components/select';

interface SkillItem {
  name: string;
  description: string;
  scope: string;
  path: string;
}

interface SkillsResponse {
  skills: SkillItem[];
}

interface StarterFile {
  path: string;
  exists: boolean;
}

interface StarterResponse {
  files: StarterFile[];
  missing: number;
}

interface PromptItem {
  id: string;
  ts: string;
  text: string;
}

interface PromptsResponse {
  prompts: PromptItem[];
  total: number;
}

interface SkillCandidate {
  id: string;
  suggestedName: string;
  format: string;
  files: Array<{ path: string; sizeBytes: number }>;
  totalBytes: number;
  description?: string;
  warnings?: string[];
  preview: string;
  truncatedPreview?: boolean;
}

interface InspectResponse {
  sourceType: string;
  resolvedUrl?: string;
  stageToken: string;
  candidates: SkillCandidate[];
}

interface SkillPick {
  id: string;
  checked: boolean;
  name: string;
  cand: SkillCandidate;
}

type LibraryTab = 'skills' | 'starter' | 'prompts';

const SKILL_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
const inputClass =
  'w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]';

function errorText(cause: unknown, fallback = 'Request failed.'): string {
  return cause instanceof StudioApiError ? `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}` : fallback;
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

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + step)));
  }
  return btoa(bin);
}

function formatAgo(iso?: string): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function isHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function LibraryView({ onOpenCadence, onStageSkill }: { onOpenCadence?: () => void; onStageSkill?: (name: string) => void }) {
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [starter, setStarter] = useState<StarterResponse | null>(null);
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [promptTotal, setPromptTotal] = useState(0);

  const [mobileTab, setMobileTab] = useState<LibraryTab>('skills');
  const [starterExpanded, setStarterExpanded] = useState(false);
  const [skillQuery, setSkillQuery] = useState('');
  const [skillScope, setSkillScope] = useState('all');
  const [promptQuery, setPromptQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [promptLoading, setPromptLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // New skill modal
  const [newModal, setNewModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newScope, setNewScope] = useState('shared');
  const [newSaving, setNewSaving] = useState(false);
  const [newError, setNewError] = useState('');

  // Import skill modal
  const [importModal, setImportModal] = useState(false);
  const [importTab, setImportTab] = useState<'link' | 'upload' | 'paste'>('link');
  const [importUrl, setImportUrl] = useState('');
  const [importFilename, setImportFilename] = useState('');
  const [importMarkdown, setImportMarkdown] = useState('');
  const [importScope, setImportScope] = useState('shared');
  const [importConflict, setImportConflict] = useState('fail');
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [inspected, setInspected] = useState<InspectResponse | null>(null);
  const [picks, setPicks] = useState<SkillPick[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const promptReqIdRef = useRef(0);
  const promptQueryRef = useRef(promptQuery);
  promptQueryRef.current = promptQuery;
  const firstPromptRenderRef = useRef(true);

  const loadSkills = useCallback(async () => {
    const res = await get<SkillsResponse>('/api/skills');
    setSkills(res.skills || []);
  }, []);

  const loadStarter = useCallback(async () => {
    const res = await get<StarterResponse>('/api/starter');
    setStarter(res);
  }, []);

  const loadPrompts = useCallback(async (query: string) => {
    const reqId = ++promptReqIdRef.current;
    setPromptLoading(true);
    try {
      const res = await get<PromptsResponse>(`/api/prompts?q=${encodeURIComponent(query.trim())}`);
      if (reqId !== promptReqIdRef.current) return;
      setPrompts(res.prompts || []);
      setPromptTotal(res.total || 0);
    } catch (cause) {
      if (reqId === promptReqIdRef.current) {
        setBanner({ kind: 'error', text: errorText(cause, 'Unable to load prompt log.') });
      }
    } finally {
      if (reqId === promptReqIdRef.current) setPromptLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setBanner(null);
    try {
      await Promise.all([loadSkills(), loadStarter(), loadPrompts(promptQueryRef.current)]);
    } catch (cause) {
      setBanner({ kind: 'error', text: errorText(cause, 'Unable to load library.') });
    } finally {
      setLoading(false);
    }
  }, [loadPrompts, loadSkills, loadStarter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (firstPromptRenderRef.current) {
      firstPromptRenderRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void loadPrompts(promptQuery);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [promptQuery, loadPrompts]);

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  useEffect(() => {
    if (!newModal && !importModal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (importModal && !importBusy) setImportModal(false);
      else if (newModal && !newSaving) setNewModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newModal, newSaving, importModal, importBusy]);

  useStudioTopic(['skills', 'prompts', 'profile'], () => {
    void loadSkills().catch(() => {});
    void loadStarter().catch(() => {});
    void loadPrompts(promptQueryRef.current);
  });

  const skillScopes = useMemo(
    () => Array.from(new Set(skills.map((s) => s.scope).filter(Boolean))).sort(),
    [skills],
  );

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    return skills.filter((s) => {
      if (skillScope !== 'all' && s.scope !== skillScope) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q)
        || (s.description || '').toLowerCase().includes(q)
        || s.scope.toLowerCase().includes(q)
        || s.path.toLowerCase().includes(q)
      );
    });
  }, [skills, skillScope, skillQuery]);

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

  const copyToClipboard = async (text: string, key: string, okMsg: string) => {
    const ok = await writeClipboardText(text);
    if (!ok) {
      setBanner({ kind: 'error', text: 'Clipboard copy was blocked.' });
      return;
    }
    setCopiedKey(key);
    setBanner({ kind: 'ok', text: okMsg });
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const dispatchOpenFile = (path: string) => {
    window.dispatchEvent(new CustomEvent('studio:open-file', { detail: { path } }));
  };

  const restoreStarter = async () => {
    try {
      const r = await post<{ created: string[] }>('/api/starter', {});
      const count = r.created?.length || 0;
      setBanner({ kind: 'ok', text: count ? `Restored ${count} starter file(s).` : 'Starter kit was already complete.' });
      await Promise.all([loadStarter(), loadSkills()]);
    } catch (cause) {
      setBanner({ kind: 'error', text: errorText(cause, 'Unable to restore starter kit.') });
    }
  };

  const submitNewSkill = async (event: FormEvent) => {
    event.preventDefault();
    setNewError('');
    const name = newName.trim();
    const desc = newDesc.trim();
    if (!name) {
      setNewError('Skill name is required.');
      return;
    }
    if (name.length > 80 || !SKILL_NAME_RE.test(name)) {
      setNewError('Use lowercase letters, numbers, and dashes only (max 80 chars, e.g. build-smart-zip).');
      return;
    }
    if (desc.length > 300) {
      setNewError('Description must be 300 characters or fewer.');
      return;
    }
    setNewSaving(true);
    try {
      const r = await post<{ path: string }>('/api/skills', {
        name,
        description: desc,
        body: newBody,
        scope: newScope,
      });
      setNewModal(false);
      setNewName('');
      setNewDesc('');
      setNewBody('');
      setBanner({ kind: 'ok', text: `Created skill "${name}".` });
      await loadSkills();
      dispatchOpenFile(r.path);
    } catch (cause) {
      setNewError(errorText(cause));
    } finally {
      setNewSaving(false);
    }
  };

  const handleInspectResult = (res: InspectResponse) => {
    setInspected(res);
    setPicks(
      (res.candidates || []).map((c) => ({
        id: c.id,
        checked: true,
        name: c.suggestedName,
        cand: c,
      })),
    );
  };

  const runInspect = async (fn: () => Promise<InspectResponse>) => {
    setImportBusy(true);
    setImportError('');
    try {
      const res = await fn();
      handleInspectResult(res);
    } catch (cause) {
      setImportError(errorText(cause));
    } finally {
      setImportBusy(false);
    }
  };

  const inspectLink = () => {
    const url = importUrl.trim();
    if (!url || !isHttpUrl(url)) {
      setImportError('Enter a valid http:// or https:// skill URL.');
      return;
    }
    void runInspect(() => post<InspectResponse>('/api/skills/inspect-link', { url }));
  };

  const handleImportFiles = async (fileList: FileList | null) => {
    const files = [...(fileList || [])].filter((f) => {
      const rp = (f.webkitRelativePath || f.name || '').replace(/\\/g, '/');
      return rp && !rp.split('/').includes('.git');
    });
    if (!files.length) return;
    const isFolder = files.length > 1 || files.some((f) => (f.webkitRelativePath || '').includes('/'));
    if (!isFolder && files.length === 1) {
      const f = files[0];
      await runInspect(() => skillInspectUploadRaw<InspectResponse>(f.name, f));
      return;
    }

    await runInspect(async () => {
      const payload: Array<{ relpath: string; contentBase64: string }> = [];
      for (const f of files) {
        const buf = new Uint8Array(await f.arrayBuffer());
        payload.push({
          relpath: f.webkitRelativePath || f.name,
          contentBase64: bytesToBase64(buf),
        });
      }
      return post<InspectResponse>('/api/skills/inspect-upload', { files: payload });
    });
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (importBusy) return;
    void handleImportFiles(event.dataTransfer?.files || null);
  };

  const submitImport = async () => {
    if (!inspected) {
      setImportError('Fetch a link, upload a file/folder, or inspect Markdown first.');
      return;
    }
    const chosen = picks.filter((p) => p.checked).map((p) => ({ id: p.id, name: p.name.trim() }));
    if (!chosen.length) {
      setImportError('Select at least one skill to import.');
      return;
    }
    const badName = chosen.find((item) => !item.name || item.name.length > 80 || !SKILL_NAME_RE.test(item.name));
    if (badName) {
      setImportError(`Invalid skill name "${badName.name || '(empty)'}": use lowercase letters, numbers, and dashes.`);
      return;
    }
    setImportBusy(true);
    setImportError('');
    try {
      const r = await post<{ count: number; installed?: Array<{ path?: string }> }>('/api/skills/import', {
        stageToken: inspected.stageToken,
        scope: importScope,
        conflict: importConflict,
        items: chosen,
      });
      setBanner({ kind: 'ok', text: `Imported ${r.count} skill(s).` });
      setImportModal(false);
      setInspected(null);
      await loadSkills();
      if (r.installed && r.installed.length === 1 && r.installed[0].path) {
        dispatchOpenFile(r.installed[0].path);
      }
    } catch (cause) {
      setImportError(errorText(cause));
    } finally {
      setImportBusy(false);
    }
  };

  const starterMissing = starter?.missing ?? 0;
  const starterTotal = starter?.files.length ?? 0;
  const starterHave = starterTotal - starterMissing;

  return (
    <section className="flex h-full min-h-0 flex-col gap-3" aria-labelledby="library-title">
      {/* Fixed native toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 id="library-title" className="text-base font-semibold tracking-[-.01em] text-[var(--text)]">Library</h1>
          <span className="hidden rounded-full bg-[var(--hover)] px-2 py-0.5 text-[11px] text-[var(--muted)] sm:inline-flex">
            {skills.length} skills · {promptTotal} prompts
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            aria-label="Refresh library"
            title="Refresh library"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)] disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Mobile section tabs */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5 lg:hidden" role="tablist" aria-label="Library sections">
        {([
          { id: 'skills', label: `Skills (${skills.length})` },
          { id: 'starter', label: `Starter (${starterHave}/${starterTotal})` },
          { id: 'prompts', label: `Prompts (${promptTotal})` },
        ] as const).map((tab) => {
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobileTab(tab.id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs transition ${
                active
                  ? 'border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] font-semibold text-[var(--accent-strong)]'
                  : 'border-[var(--line)] bg-[var(--surface-raised)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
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
            {banner.kind === 'error' && <AlertTriangle size={15} className="shrink-0" />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="shrink-0 rounded p-1 hover:bg-[var(--hover)]" aria-label="Dismiss message">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Responsive split panes (desktop 2-col, mobile single active tab) */}
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)]">
        {/* Left column: Skills + Starter kit */}
        <div className={`${mobileTab === 'prompts' ? 'hidden lg:flex' : 'flex'} min-h-0 min-w-0 flex-col gap-3`}>
          {/* Skills pane */}
          <article
            className={`${mobileTab === 'starter' ? 'hidden lg:flex' : 'flex'} min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]`}
            aria-labelledby="skills-section-title"
          >
            <div className="shrink-0 space-y-2.5 border-b border-[var(--line)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <BookOpen size={16} className="shrink-0 text-[var(--accent-strong)]" />
                  <h2 id="skills-section-title" className="text-sm font-semibold text-[var(--text)]">Skills</h2>
                  <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                    {filteredSkills.length}{filteredSkills.length !== skills.length ? `/${skills.length}` : ''}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setImportModal(true); setInspected(null); setImportError(''); }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--hover)]"
                  >
                    <Upload size={13} />
                    Import skill
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNewModal(true); setNewName(''); setNewDesc(''); setNewBody(''); setNewError(''); }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-black transition hover:bg-[var(--accent-strong)]"
                  >
                    <Plus size={13} />
                    New skill
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="relative min-w-0 flex-1">
                  <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-[var(--muted)]" />
                  <input
                    type="search"
                    value={skillQuery}
                    onChange={(event) => setSkillQuery(event.target.value)}
                    placeholder="Filter skills by name, scope, path…"
                    aria-label="Filter skills"
                    maxLength={120}
                    className={`${inputClass} pl-8 py-1.5 text-xs`}
                  />
                </label>
                {skillScopes.length > 1 && (
                  <Select
                    value={skillScope}
                    onChange={setSkillScope}
                    aria-label="Filter skills by scope"
                    className={`${inputClass} w-full py-1.5 text-xs sm:w-36`}
                    options={[
                      { value: 'all', label: 'All scopes' },
                      ...skillScopes.map((sc) => ({ value: sc, label: sc })),
                    ]}
                  />
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
              {loading && !skills.length ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--muted)]">
                  <Loader2 size={15} className="animate-spin" />
                  Loading skills…
                </div>
              ) : filteredSkills.length ? (
                <div className="space-y-2">
                  {filteredSkills.map((s) => {
                    const loadKey = `load:${s.name}`;
                    const pinKey = `pin:${s.name}`;
                    return (
                      <div
                        key={`${s.scope}:${s.name}`}
                        className="grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 transition hover:border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <strong className="truncate text-sm font-semibold text-[var(--text)]">{s.name}</strong>
                            <span className="shrink-0 rounded-full border border-[var(--line)] bg-[var(--hover)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted)]">
                              {s.scope}
                            </span>
                          </div>
                          <span className="hidden truncate font-mono text-[11px] text-[var(--muted)] xl:inline" title={s.path}>
                            {s.path}
                          </span>
                        </div>

                        {s.description && (
                          <p className="text-xs leading-relaxed text-[var(--muted)] break-words">
                            {s.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            title="Stage this skill for one-time injection in the next Run pack"
                            onClick={() => onStageSkill?.(s.name)}
                            className="rounded-md border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-strong)] transition hover:bg-[var(--hover)]"
                          >
                            Use once
                          </button>
                          <button
                            type="button"
                            title="Configure recurring cadence for this skill in Settings"
                            onClick={onOpenCadence}
                            className="rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)]"
                          >
                            Cadence
                          </button>
                          <button
                            type="button"
                            onClick={() => dispatchOpenFile(s.path)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--text)] transition hover:bg-[var(--hover)]"
                          >
                            <FolderOpen size={12} />
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyToClipboard(`skill load ${s.name}`, loadKey, `Copied: skill load ${s.name}`)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)]"
                          >
                            {copiedKey === loadKey ? <Check size={12} className="text-[var(--ok)]" /> : <Clipboard size={12} />}
                            {copiedKey === loadKey ? 'Copied load' : 'Copy load'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyToClipboard(`always add ${s.path}:always`, pinKey, 'Copied always-add line')}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)]"
                          >
                            {copiedKey === pinKey ? <Check size={12} className="text-[var(--ok)]" /> : <Clipboard size={12} />}
                            {copiedKey === pinKey ? 'Copied pin' : 'Copy pin'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : skills.length ? (
                <div className="grid place-items-center gap-2 rounded-lg border border-dashed border-[var(--line)] p-8 text-center text-xs text-[var(--muted)]">
                  <span>No skills match "{skillQuery || skillScope}".</span>
                  <button
                    type="button"
                    onClick={() => { setSkillQuery(''); setSkillScope('all'); }}
                    className="rounded-md border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
                  >
                    Clear filter
                  </button>
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-[var(--muted)]">
                  No skills yet. Create or import one to get started.
                </p>
              )}
            </div>
          </article>

          {/* Starter kit pane */}
          <article
            className={`${mobileTab === 'skills' ? 'hidden lg:flex' : 'flex'} ${mobileTab === 'starter' ? 'min-h-0 flex-1' : 'shrink-0'} flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]`}
            aria-labelledby="starter-section-title"
          >
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 p-3">
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles size={16} className="shrink-0 text-[var(--accent-strong)]" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id="starter-section-title" className="text-sm font-semibold text-[var(--text)]">Starter kit</h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        starterMissing
                          ? 'bg-[color-mix(in_srgb,var(--warn)_15%,transparent)] text-[var(--warn)]'
                          : 'bg-[color-mix(in_srgb,var(--ok)_15%,transparent)] text-[var(--ok)]'
                      }`}
                    >
                      {starterHave}/{starterTotal} installed
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--muted)]">
                    Starter skills, sample .aiscan templates, and ignore presets.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {starter && starter.files.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStarterExpanded((v) => !v)}
                    aria-expanded={starterExpanded}
                    className="hidden rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)] lg:inline-flex"
                  >
                    {starterExpanded ? 'Hide files' : `Files (${starter.files.length})`}
                  </button>
                )}
                <button
                  type="button"
                  disabled={starterMissing === 0}
                  onClick={() => void restoreStarter()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--hover)] disabled:opacity-50"
                  title="Recreate kit files that are missing. Existing files are never overwritten."
                >
                  Restore missing
                </button>
              </div>
            </div>

            {starter && starter.files.length > 0 && (
              <div
                className={`${mobileTab === 'starter' ? 'flex-1 min-h-0' : starterExpanded ? 'max-h-44' : 'hidden'} overflow-y-auto overscroll-contain border-t border-[var(--line)] bg-[var(--surface)] p-3 text-xs`}
              >
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {starter.files.map((file) => (
                    <div key={file.path} className="flex min-w-0 items-center gap-2 font-mono">
                      <span className={file.exists ? 'shrink-0 text-[var(--ok)]' : 'shrink-0 text-[var(--warn)]'}>
                        {file.exists ? '✓' : '✗'}
                      </span>
                      {file.exists ? (
                        <button
                          type="button"
                          onClick={() => dispatchOpenFile(file.path)}
                          className="truncate text-left text-[var(--text)] hover:underline"
                          title={file.path}
                        >
                          {file.path}
                        </button>
                      ) : (
                        <span className="truncate text-[var(--muted)]" title={file.path}>
                          {file.path} (missing)
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>
        </div>

        {/* Right column: Prompt log pane */}
        <article
          className={`${mobileTab === 'prompts' ? 'flex' : 'hidden lg:flex'} min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-raised)]`}
          aria-labelledby="prompts-section-title"
        >
          <div className="shrink-0 space-y-2 border-b border-[var(--line)] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h2 id="prompts-section-title" className="text-sm font-semibold text-[var(--text)]">Prompt log</h2>
                <span className="rounded-full bg-[var(--hover)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                  {prompts.length}/{promptTotal}
                </span>
                {promptLoading && <Loader2 size={13} className="animate-spin text-[var(--muted)]" />}
              </div>
              <span className="text-[11px] text-[var(--muted)]">
                via <code className="text-[var(--accent-strong)]">userprompt</code>
              </span>
            </div>

            <label className="relative block">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-[var(--muted)]" />
              <input
                type="search"
                value={promptQuery}
                onChange={(event) => setPromptQuery(event.target.value)}
                placeholder="Search logged prompts…"
                aria-label="Search logged prompts"
                maxLength={200}
                className={`${inputClass} pl-8 py-1.5 text-xs`}
              />
            </label>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 space-y-2.5">
            {loading && !prompts.length ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--muted)]">
                <Loader2 size={15} className="animate-spin" />
                Loading prompts…
              </div>
            ) : prompts.length ? (
              prompts.map((p) => {
                const pKey = `prompt:${p.id}`;
                return (
                  <div key={p.id} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-[var(--muted)]">
                      <span className="rounded-full border border-[var(--line)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-strong)]">
                        {p.id}
                      </span>
                      <span title={p.ts}>{formatAgo(p.ts)}</span>
                      <button
                        type="button"
                        onClick={() => void copyToClipboard(p.text, pKey, `Copied prompt ${p.id}`)}
                        className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-[var(--text)]"
                      >
                        {copiedKey === pKey ? <Check size={12} className="text-[var(--ok)]" /> : <Clipboard size={12} />}
                        {copiedKey === pKey ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-[var(--text)]">
                      {p.text}
                    </pre>
                  </div>
                );
              })
            ) : (
              <p className="py-8 text-center text-xs text-[var(--muted)]">
                {promptQuery ? `No logged prompts match "${promptQuery}".` : 'Nothing logged yet.'}
              </p>
            )}
          </div>
        </article>
      </div>

      {/* New skill modal */}
      {newModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="New skill"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !newSaving) setNewModal(false);
          }}
        >
          <form
            onSubmit={(event) => void submitNewSkill(event)}
            className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
              <h3 className="text-base font-semibold text-[var(--text)]">New skill</h3>
              <button
                type="button"
                disabled={newSaving}
                onClick={() => setNewModal(false)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                aria-label="Close dialog"
              >
                <X size={16} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
              <label className="grid gap-1 text-xs text-[var(--muted)]">
                Name (lowercase, dashes)
                <input
                  type="text"
                  autoFocus
                  value={newName}
                  maxLength={80}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="build-smart-zip"
                  className={inputClass}
                />
              </label>

              <label className="grid gap-1 text-xs text-[var(--muted)]">
                Description
                <input
                  type="text"
                  value={newDesc}
                  maxLength={300}
                  onChange={(event) => setNewDesc(event.target.value)}
                  placeholder="One line: when should the AI use this?"
                  className={inputClass}
                />
              </label>

              <label className="grid gap-1 text-xs text-[var(--muted)]">
                Instructions
                <textarea
                  rows={8}
                  value={newBody}
                  maxLength={100000}
                  onChange={(event) => setNewBody(event.target.value)}
                  placeholder="# Instructions&#10;"
                  className={`${inputClass} font-mono text-xs`}
                />
              </label>

              <label className="grid gap-1 text-xs text-[var(--muted)]">
                Scope
                <Select
                  value={newScope}
                  onChange={setNewScope}
                  aria-label="Scope"
                  className={inputClass}
                  options={[
                    { value: 'shared', label: 'Shared (ai/skills/)' },
                    { value: 'profile', label: 'This profile only (profile/skills/)' },
                  ]}
                />
              </label>

              {newError && (
                <div
                  className="rounded-lg border border-[color-mix(in_srgb,var(--err)_40%,transparent)] bg-[color-mix(in_srgb,var(--err)_12%,transparent)] px-3 py-2 text-xs text-[var(--err)]"
                  role="alert"
                >
                  {newError}
                </div>
              )}
            </div>

            <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-4 py-3">
              <button
                type="button"
                disabled={newSaving}
                onClick={() => setNewModal(false)}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={newSaving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-50"
              >
                {newSaving && <Loader2 size={13} className="animate-spin" />}
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import skill modal */}
      {importModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Import skill"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !importBusy) setImportModal(false);
          }}
        >
          <div className="flex h-[85dvh] max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <h3 className="text-base font-semibold text-[var(--text)]">Import skill</h3>
              <button
                type="button"
                disabled={importBusy}
                onClick={() => setImportModal(false)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                aria-label="Close import dialog"
              >
                <X size={16} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 text-xs sm:p-5">
              <div className="flex flex-wrap gap-1.5 border-b border-[var(--line)] pb-3">
                {(['link', 'upload', 'paste'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setImportTab(id); setImportError(''); }}
                    className={`rounded-lg border px-3 py-1.5 font-medium transition ${
                      importTab === id
                        ? 'border-[var(--accent)] bg-[var(--accent)] font-semibold text-black'
                        : 'border-[var(--line)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
                    }`}
                  >
                    {id === 'link' ? 'From link' : id === 'upload' ? 'File / Zip / Folder' : 'Paste Markdown'}
                  </button>
                ))}
              </div>

              {importTab === 'link' && (
                <div className="space-y-2">
                  <label className="grid gap-1.5 text-[var(--muted)]">
                    Skill URL (raw .md, .zip archive, GitHub repo/tree/blob, GitLab, or Gist)
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="url"
                        value={importUrl}
                        maxLength={500}
                        onChange={(event) => setImportUrl(event.target.value)}
                        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); inspectLink(); } }}
                        placeholder="https://github.com/owner/repo"
                        className={`${inputClass} flex-1`}
                      />
                      <button
                        type="button"
                        disabled={importBusy || !importUrl.trim()}
                        onClick={inspectLink}
                        className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-3.5 py-2 font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-50"
                      >
                        Fetch &amp; preview
                      </button>
                    </div>
                  </label>
                </div>
              )}

              {importTab === 'upload' && (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".md,.markdown,.zip"
                    hidden
                    onChange={(event) => { void handleImportFiles(event.target.files); event.target.value = ''; }}
                  />
                  <input
                    ref={dirInputRef}
                    type="file"
                    //@ts-expect-error webkitdirectory is non-standard but supported
                    webkitdirectory=""
                    directory=""
                    multiple
                    hidden
                    onChange={(event) => { void handleImportFiles(event.target.files); event.target.value = ''; }}
                  />
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); fileInputRef.current?.click(); } }}
                    onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    className={`grid cursor-pointer place-items-center gap-1.5 rounded-xl border-2 border-dashed p-6 text-center transition ${
                      dragOver
                        ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]'
                        : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <Upload size={24} className="text-[var(--muted)]" />
                    <div className="font-medium text-[var(--text)]">Drop a .md skill, .zip bundle, or skill folder here</div>
                    <div className="text-[var(--muted)]">Or use the pickers below</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={importBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg border border-[var(--line)] px-3 py-2 text-[var(--text)] hover:bg-[var(--hover)]"
                    >
                      Choose .md / .zip file
                    </button>
                    <button
                      type="button"
                      disabled={importBusy}
                      onClick={() => dirInputRef.current?.click()}
                      className="rounded-lg border border-[var(--line)] px-3 py-2 text-[var(--text)] hover:bg-[var(--hover)]"
                    >
                      Choose folder
                    </button>
                  </div>
                </div>
              )}

              {importTab === 'paste' && (
                <div className="space-y-3">
                  <label className="grid gap-1 text-[var(--muted)]">
                    Filename (optional)
                    <input
                      type="text"
                      value={importFilename}
                      maxLength={200}
                      onChange={(event) => setImportFilename(event.target.value)}
                      placeholder="SKILL.md or my-skill.md"
                      className={inputClass}
                    />
                  </label>
                  <label className="grid gap-1 text-[var(--muted)]">
                    Skill Markdown
                    <textarea
                      rows={6}
                      value={importMarkdown}
                      maxLength={200000}
                      onChange={(event) => setImportMarkdown(event.target.value)}
                      placeholder="---\nname: my-skill\ndescription: When should the AI load this?\n---\n\n# Instructions\n"
                      className={`${inputClass} font-mono`}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={importBusy || !importMarkdown.trim()}
                    onClick={() => void runInspect(() => post<InspectResponse>('/api/skills/inspect-upload', { markdown: importMarkdown, filename: importFilename.trim() }))}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3.5 py-2 font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-50"
                  >
                    Inspect Markdown
                  </button>
                </div>
              )}

              {importBusy && (
                <div className="flex items-center gap-2 text-[var(--muted)]">
                  <Loader2 size={14} className="animate-spin" />
                  Inspecting skill source…
                </div>
              )}

              {importError && (
                <div
                  className="rounded-lg border border-[color-mix(in_srgb,var(--err)_40%,transparent)] bg-[color-mix(in_srgb,var(--err)_12%,transparent)] px-3 py-2 text-[var(--err)]"
                  role="alert"
                >
                  {importError}
                </div>
              )}

              {inspected && (
                <div className="space-y-4 border-t border-[var(--line)] pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2 py-0.5 font-medium text-[var(--accent-strong)]">
                      {inspected.sourceType}
                    </span>
                    {inspected.resolvedUrl && (
                      <span className="break-all font-mono text-[var(--muted)]">{inspected.resolvedUrl}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-[var(--muted)]">
                      Install scope
                      <Select
                        value={importScope}
                        onChange={setImportScope}
                        aria-label="Install scope"
                        className={inputClass}
                        options={[
                          { value: 'shared', label: 'Shared (ai/skills/)' },
                          { value: 'profile', label: 'This profile only (profile/skills/)' },
                          { value: 'project', label: 'Project (.claude/skills/)' },
                        ]}
                      />
                    </label>

                    <label className="grid gap-1 text-[var(--muted)]">
                      If name exists
                      <Select
                        value={importConflict}
                        onChange={setImportConflict}
                        aria-label="If name exists"
                        className={inputClass}
                        options={[
                          { value: 'fail', label: 'Fail if skill name exists' },
                          { value: 'rename', label: 'Auto-rename (<name>-2)' },
                          { value: 'overwrite', label: 'Overwrite existing skill' },
                        ]}
                      />
                    </label>
                  </div>

                  <div className="font-semibold text-[var(--text)]">{picks.length} skill(s) ready to import:</div>

                  <div className="space-y-3">
                    {picks.map((pk, index) => {
                      const c = pk.cand;
                      return (
                        <div key={pk.id} className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="checkbox"
                              checked={pk.checked}
                              onChange={(event) => {
                                const val = event.target.checked;
                                setPicks((prev) => prev.map((item, idx) => (idx === index ? { ...item, checked: val } : item)));
                              }}
                            />
                            <input
                              type="text"
                              value={pk.name}
                              maxLength={80}
                              onChange={(event) => {
                                const val = event.target.value;
                                setPicks((prev) => prev.map((item, idx) => (idx === index ? { ...item, name: val } : item)));
                              }}
                              aria-label="Skill name"
                              className={`${inputClass} min-w-0 flex-1 font-mono sm:max-w-xs`}
                            />
                            <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)]">{c.format}</span>
                            <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)]">{c.files.length} file(s) · {fmtBytes(c.totalBytes)}</span>
                          </div>

                          {c.description && <p className="text-[var(--muted)] break-words">{c.description}</p>}
                          {c.warnings && c.warnings.length > 0 && (
                            <p className="text-[var(--warn)]">{c.warnings.join(' · ')}</p>
                          )}

                          <div className="flex flex-wrap gap-1">
                            {c.files.map((file) => (
                              <span key={file.path} className="rounded bg-[var(--hover)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)] break-all">
                                {file.path}
                              </span>
                            ))}
                          </div>

                          <details className="text-[var(--muted)]">
                            <summary className="cursor-pointer hover:text-[var(--text)]">Preview Markdown</summary>
                            <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded border border-[var(--line)] bg-[var(--console-bg)] p-2.5 font-mono text-[10.5px] leading-relaxed text-[var(--text)]">
                              {c.preview + (c.truncatedPreview ? '\n… (preview truncated)' : '')}
                            </pre>
                          </details>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-4 py-3">
              <button
                type="button"
                disabled={importBusy}
                onClick={() => setImportModal(false)}
                className="rounded-lg border border-[var(--line)] px-3.5 py-2 text-xs text-[var(--text)] hover:bg-[var(--hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importBusy || !inspected || !picks.some((p) => p.checked)}
                onClick={() => void submitImport()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-50"
              >
                {importBusy && <Loader2 size={13} className="animate-spin" />}
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
