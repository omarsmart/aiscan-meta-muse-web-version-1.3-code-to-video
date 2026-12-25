import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, type ViewUpdate } from '@codemirror/view';
import { setDiagnostics, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import { cmBaseExtensions, getCspNonce } from '../lib/cm-base';
import { Select } from '../components/select';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  File as FileIcon,
  FileArchive,
  FileCode2,
  Folder,
  FolderOpen,
  Keyboard,
  MoreVertical,
  Plus,
  RefreshCw,
  Save,
  Upload,
  WrapText,
  X,
} from 'lucide-react';
import {
  get,
  post,
  put,
  StudioApiError,
  fsCopy,
  fsMove,
  fsZip,
  fsUnzip,
  uploadRaw,
  downloadBlob,
  fsExportUrl,
  qs,
} from '../lib/api';
import { useStudioTopic } from '../lib/events';
import { getPref, setPref, getPrefNum, setPrefNum } from '../lib/prefs';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface TreeEntry {
  name: string;
  path: string;
  dir: boolean;
  size?: number;
  secret?: boolean;
  protected?: boolean;
  ignored?: boolean;
}
interface TreeResponse {
  entries: TreeEntry[];
  truncated?: boolean;
}
interface FileDetail {
  name: string;
  content: string;
  etag: string;
  eol?: 'lf' | 'crlf';
  readonly: boolean;
  reason?: string;
  language: string;
  secretWarning?: string;
  size: number;
}
interface ServerDiagnostic {
  severity: number;
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  message: string;
}
interface DiagResponse {
  diagnostics?: ServerDiagnostic[];
}
interface TabState {
  path: string;
  name: string;
  doc: string;
  etag: string;
  eol: 'lf' | 'crlf';
  readonly: boolean;
  reason: string;
  language: string;
  dirty: boolean;
  stale: boolean;
  secretWarning?: string;
  size: number;
  diagnostics: ServerDiagnostic[];
  diagError: boolean;
  analyzing: boolean;
  diagUnsupported: boolean;
}
type ToastKind = 'ok' | 'error' | 'info';
interface ActionChoice {
  label: string;
  kind?: 'primary' | 'danger';
  value: string | null;
}
interface ActionState {
  title: string;
  body?: string;
  list?: string[];
  actions: ActionChoice[];
  resolve: (value: string | null) => void;
}
interface PromptState {
  title: string;
  label: string;
  initial: string;
  actionLabel: string;
  placeholder?: string;
  validate: (raw: string) => string | null;
  resolve: (value: string | null) => void;
}
interface DestConfig {
  title: string;
  subtitle?: string;
  actionLabel: string;
  defaultDir: string;
  blockedPrefixes?: string[];
  resolve: (v: string | null) => void;
}
interface UploadItem {
  file: File;
  relpath: string;
}

// ---------------------------------------------------------------------------
// Constants & utilities
// ---------------------------------------------------------------------------
const MAX_UPLOAD_BYTES = 64 * 1024 * 1024;
const MAX_UPLOAD_ITEMS = 500;
const BLOCKED_EXPORT_RE = /git internal|secret|confirm key|token file/i;
const RECENT_DIRS_KEY = 'studio.files.recentDirs';
const TREE_W_MIN = 200;
const TREE_W_MAX = 480;
const TREE_W_DEF = 280;

function parentDir(p: string): string {
  const i = p.lastIndexOf('/');
  return i >= 0 ? p.slice(0, i) : '';
}
function cleanRel(p: string): string {
  return String(p || '').replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '').trim();
}
function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes / 1024;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) { val /= 1024; idx++; }
  return `${val.toFixed(val >= 10 ? 0 : 1)} ${units[idx]}`;
}
function errText(cause: unknown, fallback = 'Request failed.'): string {
  if (cause instanceof StudioApiError) return `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}`;
  return fallback;
}
// Client-side path validation (UX only — the server remains authoritative).
function validateRelPath(raw: string): { value: string; error: string | null } {
  const value = cleanRel(raw);
  if (!value) return { value, error: 'Enter a path relative to the project root.' };
  if (/(^|\/)\.\.?(\/|$)/.test(value)) return { value, error: 'Path cannot contain "." or ".." segments.' };
  if (/[<>:"|?*\x00-\x1f]/.test(value)) return { value, error: 'Path contains invalid characters.' };
  if (/^[a-zA-Z]:/.test(String(raw).trim())) return { value, error: 'Use a project-relative path, not a drive path.' };
  if (value.length > 512) return { value, error: 'Path is too long (max 512 characters).' };
  return { value, error: null };
}
function getRecentDirs(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_DIRS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string' && x.length > 0).slice(0, 4) : [];
  } catch { return []; }
}
function rememberDir(dir: string): void {
  const d = cleanRel(dir);
  if (!d) return;
  try {
    const next = [d, ...getRecentDirs().filter((x) => x !== d)].slice(0, 4);
    localStorage.setItem(RECENT_DIRS_KEY, JSON.stringify(next));
  } catch { /* private mode */ }
}
// LAN-http-safe clipboard: async API on secure contexts, execCommand fallback.
async function writeClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}
// readEntries returns at most 100 children per call — loop until an empty batch
// (legacy parity; the previous single-batch walk silently truncated big folders).
async function collectTransfer(dt: DataTransfer): Promise<UploadItem[]> {
  const items = dt.items ? [...dt.items] : [];
  const entries = items
    .map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null))
    .filter((e): e is FileSystemEntry => Boolean(e));
  if (entries.length) {
    const out: UploadItem[] = [];
    const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
      if (entry.isFile) {
        const fe = entry as FileSystemFileEntry;
        const file = await new Promise<File>((resolve, reject) => fe.file(resolve, reject));
        out.push({ file, relpath: prefix ? `${prefix}/${entry.name}` : entry.name });
        return;
      }
      if (entry.isDirectory) {
        const de = entry as FileSystemDirectoryEntry;
        const reader = de.createReader();
        const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
        for (;;) {
          const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
          if (!batch.length) break;
          for (const child of batch) await walk(child, nextPrefix);
        }
      }
    };
    for (const e of entries) await walk(e, '');
    if (out.length) return out;
  }
  return Array.from(dt.files || []).map((file) => ({
    file,
    relpath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
}

// ---------------------------------------------------------------------------
// CodeMirror setup (theme tokens follow all four app themes)
// ---------------------------------------------------------------------------
const cmTheme = EditorView.theme({
  '&': { backgroundColor: 'transparent', color: 'var(--text)', height: '100%' },
  '.cm-content': { fontFamily: 'var(--mono)', fontSize: '13px', lineHeight: '1.6' },
  '.cm-gutters': { backgroundColor: 'transparent', color: 'var(--muted)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--text) 5%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--text) 7%, transparent)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'var(--sel) !important' },
  '.cm-cursor': { borderLeftColor: 'var(--text)' },
  '.cm-tooltip': { backgroundColor: 'var(--surface-raised)', border: '1px solid var(--line)', borderRadius: '8px' },
});
async function languageExtension(lang: string): Promise<Extension | null> {
  const key = lang.toLowerCase();
  try {
    if (key === 'python' || key === 'py') {
      const mod = await import('@codemirror/lang-python');
      return mod.python();
    }
    if (key === 'javascript' || key === 'js' || key === 'jsx' || key === 'mjs' || key === 'cjs') {
      const mod = await import('@codemirror/lang-javascript');
      return mod.javascript({ jsx: true });
    }
    if (key === 'typescript' || key === 'ts' || key === 'tsx') {
      const mod = await import('@codemirror/lang-javascript');
      return mod.javascript({ jsx: true, typescript: true });
    }
    if (key === 'json') {
      const mod = await import('@codemirror/lang-json');
      return mod.json();
    }
    if (key === 'markdown' || key === 'md') {
      const mod = await import('@codemirror/lang-markdown');
      return mod.markdown();
    }
    if (key === 'css' || key === 'scss' || key === 'less') {
      const mod = await import('@codemirror/lang-css');
      return mod.css();
    }
    if (key === 'html' || key === 'htm') {
      const mod = await import('@codemirror/lang-html');
      return mod.html();
    }
    if (key === 'php') {
      const mod = await import('@codemirror/lang-php');
      return mod.php();
    }
  } catch {
    return null;
  }
  return null;
}
function posFromLineCol(state: EditorState, line: number, col: number): number {
  const clamped = Math.min(Math.max(0, line), state.doc.lines - 1);
  const info = state.doc.line(clamped + 1);
  return Math.min(info.from + Math.max(0, col), info.to);
}
function toCmDiagnostics(state: EditorState, serverDiags: ServerDiagnostic[]): CmDiagnostic[] {
  return serverDiags.map((d) => {
    const from = posFromLineCol(state, d.range.start.line, d.range.start.character);
    const to = posFromLineCol(state, d.range.end.line, d.range.end.character);
    return {
      from,
      to: Math.max(from, to),
      severity: d.severity === 1 ? 'error' : d.severity === 2 ? 'warning' : 'info',
      message: d.message,
    };
  });
}

// ---------------------------------------------------------------------------
// Shared modal shell — Escape/backdrop close, smoke-compatible .modal-foot
// ---------------------------------------------------------------------------
function ModalShell({
  title,
  subtitle,
  wide,
  tall,
  locked,
  onClose,
  foot,
  children,
}: {
  title: string;
  subtitle?: string;
  wide?: boolean;
  tall?: boolean;
  locked?: boolean;
  onClose: () => void;
  foot: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !locked) { ev.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [locked, onClose]);
  return (
    <div
      className="modal-back"
      onClick={(e) => { if (e.target === e.currentTarget && !locked) onClose(); }}
    >
      <div
        className={`modal${wide ? ' wide' : ''}${tall ? ' tall' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="min-w-0">
            <strong className="block truncate text-[13px] text-[var(--text)]">{title}</strong>
            {subtitle && <div className="truncate font-mono text-[11px] text-[var(--muted)]">{subtitle}</div>}
          </div>
          <button type="button" className="ib" onClick={onClose} disabled={locked} aria-label="Close" title="Close">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">{foot}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Destination picker (inline panel — legacy createDirPicker parity)
// ---------------------------------------------------------------------------
function DestPickerPanel({
  value,
  onChange,
  blockedPrefixes = [],
  showIgnored,
  selectedDir,
  onTreeChanged,
  onEnter,
}: {
  value: string;
  onChange: (dir: string) => void;
  blockedPrefixes?: string[];
  showIgnored: boolean;
  selectedDir: string;
  onTreeChanged?: () => void;
  onEnter?: () => void;
}) {
  const [inputValue, setInputValue] = useState(value);
  const [folders, setFolders] = useState<TreeEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [recentDirs, setRecentDirs] = useState<string[]>(() => getRecentDirs());
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [createErr, setCreateErr] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const seqRef = useRef(0);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => { setInputValue(value); }, [value]);
  useEffect(() => {
    const t = setTimeout(() => {
      const next = cleanRel(inputValue);
      if (next !== valueRef.current) onChange(next);
    }, 180);
    return () => clearTimeout(t);
  }, [inputValue, onChange]);

  useEffect(() => {
    const mySeq = ++seqRef.current;
    setLoading(true);
    setErrMsg('');
    void get<TreeResponse>(`/api/tree?${qs({ path: value, ignored: showIgnored ? 1 : '' })}`)
      .then((res) => {
        if (mySeq !== seqRef.current) return;
        setFolders((res.entries || []).filter((e) => e.dir && !e.secret));
      })
      .catch((cause) => {
        if (mySeq !== seqRef.current) return;
        const status = cause instanceof StudioApiError ? cause.status : 0;
        setErrMsg(
          status === 404
            ? `Folder "/${value}" does not exist yet — use + New folder or type a valid path.`
            : errText(cause, 'Cannot list folders'),
        );
      })
      .finally(() => { if (mySeq === seqRef.current) setLoading(false); });
  }, [value, showIgnored]);

  const isBlocked = (dir: string) =>
    blockedPrefixes.some((bp) => {
      const b = cleanRel(bp);
      return b && (dir === b || dir.startsWith(`${b}/`));
    });
  const setDir = (next: string) => {
    const clean = cleanRel(next);
    setInputValue(clean);
    onChange(clean);
  };
  const createSubfolder = async () => {
    const { value: sub, error } = validateRelPath(newName);
    if (error) { setCreateErr(error); return; }
    const target = value ? `${value}/${sub}` : sub;
    setCreateBusy(true);
    setCreateErr('');
    try {
      await post('/api/fs/mkdir', { path: target });
      rememberDir(target);
      setRecentDirs(getRecentDirs());
      setCreating(false);
      setNewName('');
      onTreeChanged?.();
      setDir(target);
    } catch (cause) {
      setCreateErr(errText(cause, 'Could not create folder'));
    } finally {
      setCreateBusy(false);
    }
  };
  const crumbs = value ? value.split('/') : [];
  const chipOpts = [
    { label: '/ Root', dir: '' },
    ...(selectedDir && !isBlocked(selectedDir) ? [{ label: `Current: /${selectedDir}`, dir: selectedDir }] : []),
    ...recentDirs.filter((r) => !isBlocked(r)).map((r) => ({ label: r, dir: r })),
  ];
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          className="input min-w-0 flex-1 font-mono text-[12px]"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter?.(); } }}
          placeholder="Project root (/) — type or pick below"
          aria-label="Target folder path"
        />
        <button type="button" className="btn small" onClick={() => setDir('')} title="Reset to project root">Root</button>
        <button
          type="button"
          className={`btn small${creating ? ' accent' : ''}`}
          onClick={() => { setCreating((v) => !v); setCreateErr(''); }}
          title="Create subfolder here"
          aria-pressed={creating}
        >
          <Plus size={14} /> <span className="lbl">New folder</span>
        </button>
      </div>
      {creating && (
        <div className="grid gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              className="input min-w-0 flex-1 font-mono text-[12px]"
              value={newName}
              onChange={(e) => { setNewName(e.target.value); setCreateErr(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void createSubfolder(); } }}
              placeholder={value ? `Create inside /${value}` : 'Create in project root'}
              aria-label="New subfolder name"
              autoFocus
            />
            <button type="button" className="btn small primary" disabled={createBusy || !newName.trim()} onClick={() => void createSubfolder()}>
              {createBusy ? 'Creating…' : 'Create'}
            </button>
          </div>
          {createErr && <div className="text-[11px] text-[var(--err)]">{createErr}</div>}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        {chipOpts.map((o) => (
          <button
            key={o.dir}
            type="button"
            onClick={() => setDir(o.dir)}
            className={`chip cursor-pointer${value === o.dir ? ' accent' : ''}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-0.5 text-[11px]">
        <button type="button" className={`dir-crumb${crumbs.length === 0 ? ' cur' : ''}`} onClick={() => setDir('')}>/</button>
        {crumbs.map((part, i) => {
          const sub = crumbs.slice(0, i + 1).join('/');
          const last = i === crumbs.length - 1;
          return (
            <span key={sub} className="flex items-center gap-0.5">
              <span className="text-[var(--muted)]">›</span>
              <button type="button" className={`dir-crumb${last ? ' cur' : ''}`} onClick={() => setDir(sub)}>{part}</button>
            </span>
          );
        })}
      </div>
      <div className="dir-list" role="listbox" aria-label="Folders">
        {loading ? (
          <div className="p-2.5 text-[11.5px] text-[var(--muted)]">Loading folders…</div>
        ) : errMsg ? (
          <div className="p-2.5 text-[11.5px] text-[var(--muted)]">{errMsg}</div>
        ) : (
          <>
            {value && (
              <button type="button" className="dir-item" onClick={() => setDir(parentDir(value))}>
                <ArrowUp size={14} className="flex-none text-[var(--muted)]" />
                <span className="flex-1 truncate">..</span>
                <span className="text-[10.5px] text-[var(--muted)]">/{parentDir(value) || 'root'}</span>
              </button>
            )}
            {folders.length === 0 && (
              <div className="p-2.5 text-[11.5px] text-[var(--muted)]">
                {value ? `No subfolders inside /${value}` : 'No subfolders in project root'}
              </div>
            )}
            {folders.map((e) => {
              const blk = isBlocked(e.path);
              return (
                <button
                  key={e.path}
                  type="button"
                  className="dir-item"
                  disabled={blk}
                  title={blk ? 'Cannot move a folder into itself' : `Select /${e.path}`}
                  onClick={() => setDir(e.path)}
                >
                  <Folder size={14} className="flex-none text-[var(--muted)]" />
                  <span className="flex-1 truncate">{e.name}</span>
                  {blk && <span className="chip text-[10px]">source</span>}
                  {e.protected && !e.secret && <span className="chip warn text-[10px]">protected</span>}
                  {e.ignored && <span className="chip text-[10px]">ignored</span>}
                </button>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

function DestPickerModal({
  config,
  selectedDir,
  showIgnored,
  onTreeChanged,
}: {
  config: DestConfig;
  selectedDir: string;
  showIgnored: boolean;
  onTreeChanged: () => void;
}) {
  const [dir, setDir] = useState(cleanRel(config.defaultDir));
  const cancel = () => { config.resolve(null); };
  const pick = () => { config.resolve(dir); };
  return (
    <ModalShell
      title={config.title}
      subtitle={config.subtitle}
      onClose={cancel}
      foot={
        <>
          <button type="button" className="btn" onClick={cancel}>Cancel</button>
          <button type="button" className="btn primary" onClick={pick}>{config.actionLabel}</button>
        </>
      }
    >
      <div className="grid gap-2">
        <DestPickerPanel
          value={dir}
          onChange={setDir}
          blockedPrefixes={config.blockedPrefixes}
          showIgnored={showIgnored}
          selectedDir={selectedDir}
          onTreeChanged={onTreeChanged}
          onEnter={pick}
        />
        <div className="font-mono text-[11px] text-[var(--muted)]">Destination: /{dir}</div>
      </div>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Zip composer — filename + destination + live preview in ONE modal (legacy)
// ---------------------------------------------------------------------------
function ZipModal({
  paths,
  defaultDir,
  defaultName,
  selectedDir,
  showIgnored,
  onCancel,
  onConfirm,
  onTreeChanged,
}: {
  paths: string[];
  defaultDir: string;
  defaultName: string;
  selectedDir: string;
  showIgnored: boolean;
  onCancel: () => void;
  onConfirm: (dest: string, dir: string) => void;
  onTreeChanged: () => void;
}) {
  const [name, setName] = useState(defaultName);
  const [dir, setDir] = useState(cleanRel(defaultDir));
  const [err, setErr] = useState('');
  const computeDest = (): string | null => {
    const { value, error } = validateRelPath(name);
    if (error) { setErr(error); return null; }
    const full = dir ? `${dir}/${value}` : value;
    return full.toLowerCase().endsWith('.zip') ? full : `${full}.zip`;
  };
  const preview = (() => {
    const { value, error } = validateRelPath(name);
    if (error) return 'Archive path: —';
    const full = dir ? `${dir}/${value}` : value;
    return `Archive path: /${full.toLowerCase().endsWith('.zip') ? full : `${full}.zip`}`;
  })();
  const confirm = () => {
    const dest = computeDest();
    if (dest) onConfirm(dest, dir);
  };
  return (
    <ModalShell
      title="Create Zip archive"
      subtitle={paths.length === 1 ? paths[0] : `${paths.length} items`}
      onClose={onCancel}
      foot={
        <>
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn primary" onClick={confirm}>Create Zip</button>
        </>
      }
    >
      <div className="grid gap-2">
        <label className="field">
          <span className="flex items-center gap-1.5"><FileArchive size={14} /> Archive filename</span>
          <input
            type="text"
            className="input font-mono text-[12px]"
            value={name}
            onChange={(e) => { setName(e.target.value); setErr(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confirm(); } }}
            placeholder="archive.zip"
            autoFocus
          />
        </label>
        {err && <div className="text-[11px] text-[var(--err)]">{err}</div>}
        <div className="text-[11px] text-[var(--muted)]">Target folder</div>
        <DestPickerPanel
          value={dir}
          onChange={setDir}
          showIgnored={showIgnored}
          selectedDir={selectedDir}
          onTreeChanged={onTreeChanged}
          onEnter={confirm}
        />
        <div className="font-mono text-[11px] text-[var(--muted)]">{preview}</div>
      </div>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Upload modal — dropzone, pickers, queue, conflict policy, progress, stop
// ---------------------------------------------------------------------------
function UploadModal({
  defaultDir,
  initialItems,
  selectedDir,
  showIgnored,
  onCancel,
  onDone,
  showToast,
  resolveConflict,
  onTreeChanged,
}: {
  defaultDir: string;
  initialItems: UploadItem[];
  selectedDir: string;
  showIgnored: boolean;
  onCancel: () => void;
  onDone: (summary: { uploaded: number; extracted: number; destDir: string }) => void;
  showToast: (text: string, kind?: ToastKind, ms?: number) => void;
  resolveConflict: (conflicts: string[]) => Promise<'rename' | 'overwrite' | null>;
  onTreeChanged: () => void;
}) {
  const [queue, setQueue] = useState<UploadItem[]>(initialItems);
  const [dir, setDir] = useState(cleanRel(defaultDir));
  const [conflict, setConflict] = useState<'fail' | 'rename' | 'overwrite'>('fail');
  const [extract, setExtract] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const abortedRef = useRef(false);
  const inputFilesRef = useRef<HTMLInputElement>(null);
  const inputFolderRef = useRef<HTMLInputElement>(null);

  const addItems = (list: UploadItem[]) => {
    if (!list.length) return;
    setQueue((prev) => {
      const next = [...prev, ...list];
      if (next.length > MAX_UPLOAD_ITEMS) {
        showToast(`Queue capped at ${MAX_UPLOAD_ITEMS} items`, 'info', 3000);
        return next.slice(0, MAX_UPLOAD_ITEMS);
      }
      return next;
    });
  };
  const runUpload = async (): Promise<void> => {
    if (busy) return;
    if (!queue.length) { showToast('Pick at least one file or folder first', 'info'); return; }
    const over = queue.find((q) => (q.file.size || 0) > MAX_UPLOAD_BYTES);
    if (over) { showToast(`${over.relpath} exceeds the 64 MB upload limit`, 'error', 5000); return; }
    setBusy(true);
    abortedRef.current = false;
    let uploaded = 0;
    let extracted = 0;
    let aborted = false;
    try {
      for (let i = 0; i < queue.length; i++) {
        if (abortedRef.current) { aborted = true; break; }
        const { file, relpath } = queue[i];
        const isZip = extract && file.name.toLowerCase().endsWith('.zip');
        setStatus(`${isZip ? 'Extracting' : 'Uploading'} ${i + 1}/${queue.length}: ${relpath}`);
        setProgress(Math.round((i / queue.length) * 100));
        const runOne = (choice: string) =>
          uploadRaw({ dir, relpath, conflict: choice, ...(isZip ? { extract: '1' } : {}) }, file);
        let result: { count?: number; path?: string } | null = null;
        if (conflict === 'fail') {
          try {
            result = await runOne('fail');
          } catch (cause) {
            if (cause instanceof StudioApiError && cause.status === 409) {
              const data = cause.data as { conflicts?: string[] };
              const list = Array.isArray(data.conflicts) ? data.conflicts : [];
              const choice = await resolveConflict(list);
              if (choice === null) { aborted = true; break; }
              result = await runOne(choice);
            } else {
              throw cause;
            }
          }
        } else {
          result = await runOne(conflict);
        }
        if (isZip) extracted += result?.count || 0;
        else uploaded += 1;
      }
      if (aborted) {
        setStatus('Upload cancelled.');
        showToast('Upload cancelled', 'info', 2500);
      } else {
        setProgress(100);
        setStatus('Done');
        onDone({ uploaded, extracted, destDir: dir });
      }
    } catch (cause) {
      showToast(errText(cause, 'Upload failed'), 'error', 5000);
      setStatus(errText(cause, 'Upload failed'));
    } finally {
      setBusy(false);
    }
  };
  const totalBytes = queue.reduce((s, q) => s + (q.file.size || 0), 0);
  return (
    <ModalShell
      title="Insert / Upload"
      wide
      locked={busy}
      onClose={onCancel}
      foot={
        <>
          {busy && (
            <button type="button" className="btn danger" onClick={() => { abortedRef.current = true; }}>Stop</button>
          )}
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="btn primary" onClick={() => void runUpload()} disabled={busy || !queue.length}>
            {busy ? 'Uploading…' : 'Upload'}
          </button>
        </>
      }
    >
      <div className="grid gap-2.5">
        <input
          ref={inputFilesRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            addItems(files.map((f) => ({ file: f, relpath: f.name })));
            if (inputFilesRef.current) inputFilesRef.current.value = '';
          }}
        />
        <input
          ref={inputFolderRef}
          type="file"
          multiple
          hidden
          // @ts-expect-error non-standard attribute, supported by browsers
          webkitdirectory=""
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            addItems(files.map((f) => ({
              file: f,
              relpath: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
            })));
            if (inputFolderRef.current) inputFolderRef.current.value = '';
          }}
        />
        <div
          className={`dropzone${dragOver ? ' drag-over' : ''}`}
          onDragOver={(e) => {
            if (e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files')) {
              e.preventDefault();
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setDragOver(false);
            addItems(await collectTransfer(e.dataTransfer));
          }}
          onClick={() => inputFilesRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputFilesRef.current?.click(); } }}
        >
          <Upload size={20} className="mx-auto mb-1.5 text-[var(--muted)]" />
          <div className="text-[13px] font-medium text-[var(--text)]">Drop files or folders here</div>
          <div className="text-[11px] text-[var(--muted)]">Max 64 MB per file · or use the pickers below</div>
        </div>
        <div className="flex gap-1.5">
          <button type="button" className="btn small" onClick={() => inputFilesRef.current?.click()}>Pick files</button>
          <button type="button" className="btn small" onClick={() => inputFolderRef.current?.click()}>Pick folder</button>
        </div>
        {queue.length > 0 && (
          <div className="upload-list">
            <div className="mb-1 flex items-center justify-between gap-2">
              <strong className="text-[11.5px] text-[var(--text)]">{queue.length} item(s) · {fmtBytes(totalBytes)}</strong>
              <button type="button" className="btn small" disabled={busy} onClick={() => setQueue([])}>Clear</button>
            </div>
            {queue.slice(0, 12).map((q, i) => (
              <div key={`${q.relpath}-${i}`} className="truncate text-[11px] text-[var(--muted)]">
                {q.relpath} ({fmtBytes(q.file.size || 0)})
              </div>
            ))}
            {queue.length > 12 && <div className="text-[11px] text-[var(--muted)]">+ {queue.length - 12} more…</div>}
          </div>
        )}
        <div className="text-[11px] text-[var(--muted)]">Target folder</div>
        <DestPickerPanel
          value={dir}
          onChange={setDir}
          showIgnored={showIgnored}
          selectedDir={selectedDir}
          onTreeChanged={onTreeChanged}
        />
        <label className="field">
          <span>On conflict</span>
          <Select
            className="input"
            value={conflict}
            onChange={(value) => setConflict(value as 'fail' | 'rename' | 'overwrite')}
            disabled={busy}
            options={[
              { value: 'fail', label: 'Ask if destination exists' },
              { value: 'rename', label: 'Rename (keep both)' },
              { value: 'overwrite', label: 'Overwrite existing' },
            ]}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={extract} onChange={(e) => setExtract(e.target.checked)} disabled={busy} />
          Extract .zip archives into target folder
        </label>
        {busy && (
          <div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hover)]">
              <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-1 truncate text-[11px] text-[var(--muted)]">{status}</div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Tree row (memoized — collapsed/leaf rows skip re-render on unrelated state)
// ---------------------------------------------------------------------------
interface TreeNodeProps {
  e: TreeEntry;
  depth: number;
  isExp: boolean;
  isChecked: boolean;
  isSel: boolean;
  isActive: boolean;
  selectMode: boolean;
  onRow: (e: TreeEntry) => void;
  onCheck: (path: string) => void;
  onActions: (e: TreeEntry) => void;
  children: ReactNode;
}
const TreeNode = memo(function TreeNode({
  e, depth, isExp, isChecked, isSel, isActive, selectMode, onRow, onCheck, onActions, children,
}: TreeNodeProps) {
  return (
    <div>
      <div
        className={`node${isSel || isActive ? ' sel' : ''}${selectMode && isChecked ? ' checked' : ''}`}
        role="treeitem"
        aria-selected={isSel || isActive}
        aria-expanded={e.dir ? isExp : undefined}
        tabIndex={0}
        title={e.path}
        onClick={() => onRow(e)}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onRow(e); }
        }}
      >
        {selectMode && (
          <input
            type="checkbox"
            className="tree-chk"
            checked={isChecked}
            onChange={() => onCheck(e.path)}
            onClick={(ev) => ev.stopPropagation()}
            aria-label={`Select ${e.name}`}
          />
        )}
        <span className="twisty">
          {e.dir ? (isExp ? <ChevronDown size={12} /> : <ChevronRight size={12} />) : null}
        </span>
        {e.dir
          ? (isExp ? <FolderOpen size={14} className="flex-none text-[var(--accent-strong)]" /> : <Folder size={14} className="flex-none text-[var(--muted)]" />)
          : <FileIcon size={14} className="flex-none text-[var(--muted)]" />}
        <span className="min-w-0 flex-1 truncate">{e.name}</span>
        {e.secret && <span className="chip warn px-1.5 text-[10px]">secret</span>}
        {e.protected && !e.secret && <span className="chip warn px-1.5 text-[10px]">protected</span>}
        {e.ignored && <span className="chip px-1.5 text-[10px]">ignored</span>}
        {!e.dir && typeof e.size === 'number' && (
          <span className="flex-none text-[10px] text-[var(--muted)]">{fmtBytes(e.size)}</span>
        )}
        <button
          type="button"
          className="ib small"
          onClick={(ev) => { ev.stopPropagation(); onActions(e); }}
          aria-label="Actions"
          title={`Actions for ${e.name}`}
        >
          <MoreVertical size={14} />
        </button>
      </div>
      {e.dir && isExp && <div className="children" role="group">{children}</div>}
      {depth < 0 && null}
    </div>
  );
});

// ---------------------------------------------------------------------------
// FilesView
// ---------------------------------------------------------------------------
export function FilesView({ pendingOpen }: { pendingOpen?: { path: string; line?: number; seq: number } | null }) {
  // Tabs
  const [tabs, setTabs] = useState<Record<string, TabState>>({});
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [editorEpoch, setEditorEpoch] = useState(0);
  const pendingLineRef = useRef<{ path: string; line: number } | null>(null);
  const lastHandledSeqRef = useRef(0);
  // Tree
  const [dirChildren, setDirChildren] = useState<Record<string, TreeEntry[]>>({});
  const [dirTruncated, setDirTruncated] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['', 'ai', 'ai/guides', 'scripts']));
  const [showIgnored, setShowIgnored] = useState(true);
  const [selectedDir, setSelectedDir] = useState('ai/guides');
  const [selectedPath, setSelectedPath] = useState<string | null>('ai/guides/usage-short.md');
  const [selectMode, setSelectMode] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [clipboard, setClipboard] = useState<{ mode: 'copy' | 'cut'; paths: string[] }>({ mode: 'copy', paths: [] });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [treeDragOver, setTreeDragOver] = useState(false);
  const [treeW, setTreeW] = useState(() => Math.min(TREE_W_MAX, Math.max(TREE_W_MIN, getPrefNum('files.treeW', TREE_W_DEF))));
  const [resizing, setResizing] = useState(false);
  // Editor prefs
  const [wrap, setWrap] = useState(() => getPref('wrap.files', true));
  // Modals / toast
  const [promptState, setPromptState] = useState<PromptState | null>(null);
  const [promptValue, setPromptValue] = useState('');
  const [promptErr, setPromptErr] = useState('');
  const [actionState, setActionState] = useState<ActionState | null>(null);
  const [destModal, setDestModal] = useState<DestConfig | null>(null);
  const [uploadModal, setUploadModal] = useState<{ defaultDir: string; initialItems: UploadItem[] } | null>(null);
  const [zipModal, setZipModal] = useState<{ paths: string[]; defaultDir: string; defaultName: string } | null>(null);
  const [diagModal, setDiagModal] = useState<string | null>(null);
  const [actionsModal, setActionsModal] = useState<{ entry: TreeEntry } | null>(null);
  const [saveConflict, setSaveConflict] = useState<{ tab: TabState; diskEtag: string } | null>(null);
  const [toast, setToast] = useState<{ text: string; kind: ToastKind } | null>(null);
  // Refs
  const editorViewRef = useRef<EditorView | null>(null);
  const editorStatesRef = useRef<Record<string, EditorState>>({});
  const prevActiveRef = useRef<string | null>(null);
  const lastWatchRef = useRef<string>('');
  const clientIdRef = useRef<string>('');
  const lintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const kbTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const langCompRef = useRef(new Compartment());
  const roCompRef = useRef(new Compartment());
  const wrapCompRef = useRef(new Compartment());
  const langSeqRef = useRef(0);
  const diagSeqRef = useRef<Record<string, number>>({});
  const diagUnsupportedRef = useRef<Set<string>>(new Set());
  const diagInFlightRef = useRef<Set<string>>(new Set());
  const diagPendingRef = useRef<Set<string>>(new Set());
  const analyzeFileRef = useRef<(path: string) => Promise<void>>(async () => {});
  const loadingDirsRef = useRef<Set<string>>(new Set());
  const checkBusyRef = useRef(false);
  const saveTabRef = useRef<(path: string) => Promise<void>>(async () => {});
  const kbProxyRef = useRef<HTMLInputElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<Record<string, TabState>>({});
  tabsRef.current = tabs;
  const activeTabRef = useRef<string | null>(null);
  activeTabRef.current = activeTab;
  const showIgnoredRef = useRef(false);
  showIgnoredRef.current = showIgnored;
  const expandedRef = useRef<Set<string>>(expanded);
  expandedRef.current = expanded;

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------
  const showToast = useCallback((text: string, kind: ToastKind = 'info', ms = 2500) => {
    setToast({ text, kind });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), ms);
  }, []);
  const updateTab = useCallback((path: string, patch: Partial<TabState> | ((prev: TabState) => TabState)) => {
    setTabs((prev) => {
      const cur = prev[path];
      if (!cur) return prev;
      const next = typeof patch === 'function' ? patch(cur) : { ...cur, ...patch };
      return { ...prev, [path]: next };
    });
  }, []);
  const askAction = useCallback((config: Omit<ActionState, 'resolve'>): Promise<string | null> =>
    new Promise((resolve) => {
      setActionState({ ...config, resolve: (v) => { setActionState(null); resolve(v); } });
    }), []);
  const askPrompt = useCallback((config: Omit<PromptState, 'resolve'>): Promise<string | null> =>
    new Promise((resolve) => {
      setPromptValue(config.initial);
      setPromptErr('');
      setPromptState({ ...config, resolve: (v) => { setPromptState(null); resolve(v); } });
    }), []);
  const openDestModal = useCallback((config: Omit<DestConfig, 'resolve'>): Promise<string | null> =>
    new Promise((resolve) => {
      setDestModal({ ...config, resolve: (v) => { setDestModal(null); resolve(v); } });
    }), []);
  const resolveConflict = useCallback(async (conflicts: string[]): Promise<'rename' | 'overwrite' | null> => {
    const choice = await askAction({
      title: 'Destination already exists',
      body: 'One or more targets already exist at the destination. Choose how to proceed:',
      list: conflicts,
      actions: [
        { label: 'Cancel', value: null },
        { label: 'Rename (keep both)', value: 'rename' },
        { label: 'Overwrite', kind: 'danger', value: 'overwrite' },
      ],
    });
    return choice === 'rename' || choice === 'overwrite' ? choice : null;
  }, [askAction]);

  // -------------------------------------------------------------------------
  // Tree loading (in-flight dedupe; refresh never resets scroll)
  // -------------------------------------------------------------------------
  const loadDir = useCallback(async (path: string): Promise<void> => {
    if (loadingDirsRef.current.has(path)) return;
    loadingDirsRef.current.add(path);
    try {
      const res = await get<TreeResponse>(`/api/tree?${qs({ path, ignored: showIgnoredRef.current ? 1 : '' })}`);
      setDirChildren((prev) => ({ ...prev, [path]: res.entries || [] }));
      setDirTruncated((prev) => ({ ...prev, [path]: Boolean(res.truncated) }));
    } catch (cause) {
      showToast(errText(cause, 'Could not load directory'), 'error');
    } finally {
      loadingDirsRef.current.delete(path);
    }
  }, [showToast]);
  const refreshTree = useCallback(async (): Promise<void> => {
    const paths = Array.from(new Set(['', ...expandedRef.current]));
    await Promise.all(paths.map((p) => loadDir(p)));
  }, [loadDir]);
  useEffect(() => {
    void refreshTree();
  }, [refreshTree, showIgnored]);
  useEffect(() => {
    void openFile('src/studio/Showcase.tsx');
  }, []);

  // -------------------------------------------------------------------------
  // Tab management
  // -------------------------------------------------------------------------
  const openFile = useCallback(async (path: string) => {
    if (!tabsRef.current[path]) {
      try {
        const res = await get<FileDetail>(`/api/file?${qs({ path })}`);
        const newTab: TabState = {
          path,
          name: res.name,
          doc: res.content,
          etag: res.etag,
          eol: res.eol || 'lf',
          readonly: res.readonly,
          reason: res.reason || '',
          language: res.language,
          dirty: false,
          stale: false,
          secretWarning: res.secretWarning,
          size: res.size,
          diagnostics: [],
          diagError: false,
          analyzing: false,
          diagUnsupported: false,
        };
        setTabs((prev) => ({ ...prev, [path]: newTab }));
        setActiveTab(path);
      } catch (cause) {
        showToast(errText(cause, 'Could not open file'), 'error');
        return;
      }
    } else {
      setActiveTab(path);
    }
    setDrawerOpen(false);
  }, [showToast]);
  const closeTab = useCallback(async (path: string) => {
    const tab = tabsRef.current[path];
    if (!tab) return;
    if (tab.dirty) {
      const choice = await askAction({
        title: 'Discard unsaved changes?',
        body: `${tab.name} has unsaved edits. Closing the tab discards them.`,
        actions: [
          { label: 'Cancel', value: null },
          { label: 'Discard', kind: 'danger', value: 'discard' },
        ],
      });
      if (choice !== 'discard') return;
    }
    delete editorStatesRef.current[path];
    const remaining = Object.keys(tabsRef.current).filter((p) => p !== path);
    setTabs((prev) => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
    if (activeTabRef.current === path) {
      prevActiveRef.current = null;
      setActiveTab(remaining[remaining.length - 1] || null);
      setEditorEpoch((n) => n + 1);
    }
  }, [askAction]);

  // -------------------------------------------------------------------------
  // LSP diagnostics
  // -------------------------------------------------------------------------
  const applyDiagnosticsToEditor = useCallback((serverDiags: ServerDiagnostic[]) => {
    const view = editorViewRef.current;
    if (!view) return;
    view.dispatch(setDiagnostics(view.state, toCmDiagnostics(view.state, serverDiags)));
  }, []);
  const analyzeFile = useCallback(async (path: string) => {
    const tab = tabsRef.current[path];
    if (!tab) return;
    if (tab.readonly || !tab.language || tab.language === 'text' || diagUnsupportedRef.current.has(path)) {
      updateTab(path, { diagnostics: [], diagError: false, analyzing: false });
      if (activeTabRef.current === path) applyDiagnosticsToEditor([]);
      return;
    }
    // One request per path at a time; if content changed while in flight,
    // re-run once after it settles (the server waits up to 3s per request).
    if (diagInFlightRef.current.has(path)) { diagPendingRef.current.add(path); return; }
    diagInFlightRef.current.add(path);
    const seq = (diagSeqRef.current[path] || 0) + 1;
    diagSeqRef.current[path] = seq;
    updateTab(path, { analyzing: true });
    const view = editorViewRef.current;
    const text = activeTabRef.current === path && view ? view.state.doc.toString() : tab.doc;
    try {
      const res = await post<DiagResponse>('/api/lsp/diagnostics', { lang: tab.language, file: path, text });
      if (diagSeqRef.current[path] !== seq || !tabsRef.current[path]) return;
      updateTab(path, { diagnostics: res.diagnostics || [], diagError: false, analyzing: false, diagUnsupported: false });
      if (activeTabRef.current === path) applyDiagnosticsToEditor(res.diagnostics || []);
    } catch (cause) {
      if (diagSeqRef.current[path] !== seq || !tabsRef.current[path]) return;
      if (cause instanceof StudioApiError && cause.status === 400) {
        // No LSP language maps to this extension — remember it so we never
        // re-probe (kills the 400 spam) and don't mislabel it "offline".
        diagUnsupportedRef.current.add(path);
        updateTab(path, { diagnostics: [], diagError: false, analyzing: false, diagUnsupported: true });
      } else {
        updateTab(path, { diagnostics: [], diagError: true, analyzing: false });
      }
      if (activeTabRef.current === path) applyDiagnosticsToEditor([]);
    } finally {
      diagInFlightRef.current.delete(path);
      if (diagPendingRef.current.delete(path)) void analyzeFileRef.current(path);
    }
  }, [applyDiagnosticsToEditor, updateTab]);
  analyzeFileRef.current = analyzeFile;
  const scheduleLiveLint = useCallback(() => {
    if (lintTimerRef.current) clearTimeout(lintTimerRef.current);
    lintTimerRef.current = setTimeout(() => {
      const p = activeTabRef.current;
      if (p) void analyzeFile(p);
    }, 800);
  }, [analyzeFile]);

  // -------------------------------------------------------------------------
  // Save flow
  // -------------------------------------------------------------------------
  const saveTab = useCallback(async (path: string) => {
    const tab = tabsRef.current[path];
    const view = editorViewRef.current;
    if (!tab || !view || tab.readonly) return;
    const content = activeTabRef.current === path ? view.state.doc.toString() : tab.doc;
    try {
      const res = await put<{ etag: string; size: number }>('/api/file', {
        path, content, etag: tab.etag, eol: tab.eol,
      });
      updateTab(path, { etag: res.etag, dirty: false, stale: false, size: res.size, doc: content });
      showToast(`Saved ${tab.name}`, 'ok', 1500);
      void analyzeFile(path);
    } catch (cause) {
      if (cause instanceof StudioApiError && cause.status === 409) {
        const data = cause.data as { etag?: string };
        if (data.etag) {
          setSaveConflict({ tab: { ...tab, doc: content }, diskEtag: data.etag });
          return;
        }
      }
      showToast(errText(cause, 'Save failed'), 'error');
    }
  }, [analyzeFile, showToast, updateTab]);
  saveTabRef.current = saveTab;

  // -------------------------------------------------------------------------
  // Editor mount (ref callback — host is conditionally rendered) + tab swap
  // -------------------------------------------------------------------------
  const loadTabIntoView = useCallback((view: EditorView, path: string) => {
    const tab = tabsRef.current[path];
    if (!tab) return;
    const saved = editorStatesRef.current[path];
    if (saved) {
      view.setState(saved);
    } else {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: tab.doc } });
    }
    applyDiagnosticsToEditor(tab.diagnostics);
    const pendingLine = pendingLineRef.current;
    if (pendingLine && pendingLine.path === path) {
      pendingLineRef.current = null;
      const total = view.state.doc.lines;
      const target = view.state.doc.line(Math.min(Math.max(1, pendingLine.line), total));
      view.dispatch({
        selection: { anchor: target.from },
        effects: EditorView.scrollIntoView(target.from, { y: 'center' }),
      });
      view.focus();
    }
  }, [applyDiagnosticsToEditor]);
  const attachEditorHost = useCallback((node: HTMLDivElement | null) => {
    if (!node) {
      const view = editorViewRef.current;
      if (view) {
        const prev = prevActiveRef.current;
        if (prev && tabsRef.current[prev]) {
          editorStatesRef.current[prev] = view.state;
        }
        view.destroy();
        editorViewRef.current = null;
        prevActiveRef.current = null;
      }
      delete (node as unknown as Record<string, unknown> | null)?.studioEditor;
      return;
    }
    if (editorViewRef.current) return;
    const current = activeTabRef.current;
    const currentTab = current ? tabsRef.current[current] : null;
    const baseExt: Extension[] = [
      ...cmBaseExtensions,
      keymap.of([{
        key: 'Mod-s',
        run: () => {
          const p = activeTabRef.current;
          if (p) void saveTabRef.current(p);
          return true;
        },
      }]),
      EditorView.updateListener.of((update: ViewUpdate) => {
        if (!update.docChanged) return;
        const p = activeTabRef.current;
        if (!p) return;
        // Programmatic setDoc (file load, disk refresh) must not mark the tab dirty.
        const userEdit = update.transactions.some((tr) =>
          tr.isUserEvent('input') || tr.isUserEvent('delete') || tr.isUserEvent('undo') || tr.isUserEvent('redo'));
        // Only flip dirty once — avoids a full re-render on every keystroke.
        if (userEdit && !tabsRef.current[p]?.dirty) updateTab(p, { dirty: true });
        scheduleLiveLint();
      }),
      cmTheme,
      langCompRef.current.of([]),
      roCompRef.current.of(
        currentTab?.readonly ? [EditorView.editable.of(false), EditorState.readOnly.of(true)] : [],
      ),
      wrapCompRef.current.of(getPref('wrap.files', true) ? EditorView.lineWrapping : []),
    ];
    // Studio CSP is style-src 'self' 'nonce-…' — without this every CM <style>
    // is blocked (unstyled editor + layout thrash). Same mechanism as cm-editor.
    const cspNonce = getCspNonce();
    if (cspNonce) baseExt.push(EditorView.cspNonce.of(cspNonce));
    const view = new EditorView({
      state: EditorState.create({ doc: '', extensions: baseExt }),
      parent: node,
    });
    editorViewRef.current = view;
    // smoke.mjs contract: the host exposes its EditorView as .studioEditor
    (node as HTMLDivElement & { studioEditor?: EditorView }).studioEditor = view;
    if (current && currentTab) {
      loadTabIntoView(view, current);
      prevActiveRef.current = current;
      void languageExtension(currentTab.language).then((ext) => {
        if (editorViewRef.current === view) {
          view.dispatch({ effects: langCompRef.current.reconfigure(ext || []) });
        }
      });
    }
  }, [loadTabIntoView, scheduleLiveLint, updateTab]);
  // Tab switch: stash outgoing state (per-tab undo), load incoming, analyze.
  useEffect(() => {
    const view = editorViewRef.current;
    if (!view) return;
    if (prevActiveRef.current === activeTab) return;
    const prev = prevActiveRef.current;
    if (prev && tabsRef.current[prev]) {
      editorStatesRef.current[prev] = view.state;
      const curDoc = view.state.doc.toString();
      if (curDoc !== tabsRef.current[prev].doc) updateTab(prev, { doc: curDoc });
    }
    prevActiveRef.current = activeTab;
    if (!activeTab) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: '' } });
      return;
    }
    if (!tabsRef.current[activeTab]) return;
    loadTabIntoView(view, activeTab);
    void analyzeFile(activeTab);
  }, [activeTab, editorEpoch, analyzeFile, loadTabIntoView, updateTab]);
  // Language + readOnly reconfigure — keyed ONLY on language/readonly, not the
  // whole tabs map (the old deps re-ran this on every keystroke).
  const activeTabState = activeTab ? tabs[activeTab] : null;
  const activeLanguage = activeTabState?.language;
  const activeReadonly = activeTabState?.readonly;
  useEffect(() => {
    const view = editorViewRef.current;
    if (!view || !activeTab || activeLanguage === undefined) return;
    const seq = ++langSeqRef.current;
    void languageExtension(activeLanguage).then((ext) => {
      if (langSeqRef.current !== seq || editorViewRef.current !== view) return;
      view.dispatch({ effects: langCompRef.current.reconfigure(ext || []) });
    });
    view.dispatch({
      effects: roCompRef.current.reconfigure(
        activeReadonly ? [EditorView.editable.of(false), EditorState.readOnly.of(true)] : [],
      ),
    });
  }, [activeTab, activeLanguage, activeReadonly]);
  // Wrap toggle (persisted)
  useEffect(() => {
    setPref('wrap.files', wrap);
    const view = editorViewRef.current;
    if (!view) return;
    view.dispatch({ effects: wrapCompRef.current.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [wrap]);

  // -------------------------------------------------------------------------
  // External change detection + watch registration
  // -------------------------------------------------------------------------
  const checkExternal = useCallback(async () => {
    if (checkBusyRef.current) return;
    checkBusyRef.current = true;
    try {
      void refreshTree();
      await Promise.all(Object.keys(tabsRef.current).map(async (path) => {
        const t = tabsRef.current[path];
        if (!t) return;
        try {
          const res = await get<FileDetail>(`/api/file?${qs({ path })}`);
          if (res.etag && res.etag !== t.etag) {
            if (!t.dirty) {
              // Drop the cached EditorState too — otherwise the next tab swap
              // would restore the OLD content over the fresh disk content.
              delete editorStatesRef.current[path];
              updateTab(path, { doc: res.content, etag: res.etag, size: res.size, stale: false });
              if (activeTabRef.current === path && editorViewRef.current) {
                const view = editorViewRef.current;
                view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: res.content } });
                editorStatesRef.current[path] = view.state;
              }
              showToast(`${t.name} updated from disk`, 'info', 2500);
            } else {
              updateTab(path, { stale: true });
            }
          }
        } catch (cause) {
          if (cause instanceof StudioApiError && cause.status === 404 && !t.stale) {
            updateTab(path, { stale: true });
          }
        }
      }));
    } finally {
      checkBusyRef.current = false;
    }
  }, [refreshTree, showToast, updateTab]);
  useEffect(() => {
    if (!clientIdRef.current) {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      clientIdRef.current = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return () => {
      if (lintTimerRef.current) clearTimeout(lintTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (kbTimerRef.current) clearTimeout(kbTimerRef.current);
    };
  }, []);
  const pushWatch = useCallback(async (force: boolean) => {
    const files = Object.values(tabsRef.current).map((t) => t.path);
    const dirs = Array.from(expandedRef.current);
    const key = JSON.stringify([files, dirs]);
    if (!force && key === lastWatchRef.current) return;
    lastWatchRef.current = key;
    try {
      await put('/api/watch', { client: clientIdRef.current, files, dirs });
    } catch {
      lastWatchRef.current = '';
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => { void pushWatch(false); }, 300);
    return () => clearTimeout(t);
  }, [pushWatch, tabs, expanded]);
  useEffect(() => {
    const id = setInterval(() => { void pushWatch(true); }, 30000);
    return () => clearInterval(id);
  }, [pushWatch]);
  useStudioTopic(['files', 'history'], () => { void checkExternal(); });
  // Cross-view open-file handoff buffered by App (works before first visit).
  useEffect(() => {
    if (!pendingOpen?.path || pendingOpen.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = pendingOpen.seq;
    if (pendingOpen.line && pendingOpen.line > 0) {
      pendingLineRef.current = { path: pendingOpen.path, line: pendingOpen.line };
    }
    if (activeTabRef.current === pendingOpen.path && tabsRef.current[pendingOpen.path] && editorViewRef.current) {
      const view = editorViewRef.current;
      if (pendingOpen.line && pendingOpen.line > 0) {
        pendingLineRef.current = null;
        const total = view.state.doc.lines;
        const target = view.state.doc.line(Math.min(Math.max(1, pendingOpen.line), total));
        view.dispatch({
          selection: { anchor: target.from },
          effects: EditorView.scrollIntoView(target.from, { y: 'center' }),
        });
      }
      view.focus();
      return;
    }
    void openFile(pendingOpen.path);
  }, [pendingOpen, openFile]);
  // Dirty guard on unload
  useEffect(() => {
    const handler = (ev: BeforeUnloadEvent) => {
      if (Object.values(tabsRef.current).some((t) => t.dirty)) {
        ev.preventDefault();
        ev.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  // -------------------------------------------------------------------------
  // File ops
  // -------------------------------------------------------------------------
  const setClipboardMode = useCallback((mode: 'copy' | 'cut', paths: string[]) => {
    if (!paths.length) return;
    setClipboard({ mode, paths: [...paths] });
    if (selectMode) { setSelectMode(false); setChecked(new Set()); }
    showToast(`${mode === 'cut' ? 'Cut' : 'Copied'} ${paths.length} item(s) — pick a folder and Paste`, 'info', 2800);
  }, [selectMode, showToast]);
  const withConflict = useCallback(async <T,>(runFn: (choice: string) => Promise<T>): Promise<T | null> => {
    try {
      return await runFn('fail');
    } catch (cause) {
      if (cause instanceof StudioApiError && cause.status === 409) {
        const data = cause.data as { conflicts?: string[] };
        const list = Array.isArray(data.conflicts) ? data.conflicts : [];
        const choice = await resolveConflict(list);
        if (choice === null) return null;
        return await runFn(choice);
      }
      throw cause;
    }
  }, [resolveConflict]);
  const updateTabPaths = useCallback((moves: Array<{ from: string; to: string }>) => {
    if (!moves.length) return;
    // Move cached editor states with the tabs so per-tab undo survives renames.
    const states = editorStatesRef.current;
    for (const m of moves) {
      for (const key of Object.keys(states)) {
        if (key === m.from || key.startsWith(`${m.from}/`)) {
          states[m.to + key.slice(m.from.length)] = states[key];
          delete states[key];
        }
      }
    }
    setTabs((prev) => {
      const next: Record<string, TabState> = {};
      const renamed: Record<string, string> = {};
      for (const [p, t] of Object.entries(prev)) {
        let newPath = p;
        for (const m of moves) {
          if (p === m.from || p.startsWith(`${m.from}/`)) {
            newPath = m.to + p.slice(m.from.length);
            break;
          }
        }
        if (newPath !== p) renamed[p] = newPath;
        next[newPath] = { ...t, path: newPath, name: newPath.split('/').pop() || newPath };
      }
      setActiveTab((cur) => (cur && renamed[cur] ? renamed[cur] : cur));
      return next;
    });
  }, []);
  const removeTabsUnder = useCallback((path: string) => {
    setTabs((prev) => {
      const next = { ...prev };
      for (const tp of Object.keys(next)) {
        if (tp === path || tp.startsWith(`${path}/`)) {
          delete next[tp];
          delete editorStatesRef.current[tp];
        }
      }
      return next;
    });
    const cur = activeTabRef.current;
    if (cur && (cur === path || cur.startsWith(`${path}/`))) {
      const remaining = Object.keys(tabsRef.current).filter((p) => p !== path && !p.startsWith(`${path}/`));
      prevActiveRef.current = null;
      setActiveTab(remaining[remaining.length - 1] || null);
      setEditorEpoch((n) => n + 1);
    }
  }, []);
  const pasteClipboard = useCallback(async (destDir: string) => {
    if (!clipboard.paths.length) return;
    const targetDir = cleanRel(destDir);
    const isCut = clipboard.mode === 'cut';
    const srcPaths = [...clipboard.paths];
    try {
      const res = await withConflict((c) => (isCut ? fsMove(srcPaths, targetDir, c) : fsCopy(srcPaths, targetDir, c)));
      if (!res) return;
      rememberDir(targetDir);
      if (isCut) {
        if ('moved' in res && Array.isArray(res.moved)) updateTabPaths(res.moved);
        setClipboard({ mode: 'copy', paths: [] });
      }
      await refreshTree();
      showToast(`${isCut ? 'Moved' : 'Copied'} ${res.count} item(s)`, 'ok', 2500);
    } catch (cause) {
      showToast(errText(cause, 'Paste failed'), 'error');
    }
  }, [clipboard, refreshTree, showToast, updateTabPaths, withConflict]);
  const exportSingle = useCallback(async (path: string, fallbackName: string) => {
    try {
      const name = await downloadBlob('GET', fsExportUrl(path, showIgnored), undefined, fallbackName);
      showToast(`Exported ${name}`, 'ok', 2500);
    } catch (cause) {
      showToast(errText(cause, 'Export failed'), 'error');
    }
  }, [showIgnored, showToast]);
  const exportPaths = useCallback(async (paths: string[]) => {
    if (!paths.length) return;
    if (paths.length === 1) {
      await exportSingle(paths[0], paths[0].split('/').pop() || 'download');
      return;
    }
    try {
      const name = await downloadBlob('POST', '/api/fs/export', { paths, include_ignored: showIgnored, name: 'export.zip' }, 'export.zip');
      showToast(`Exported ${name}`, 'ok', 2500);
    } catch (cause) {
      showToast(errText(cause, 'Export failed'), 'error');
    }
  }, [exportSingle, showIgnored, showToast]);
  const deletePaths = useCallback(async (paths: string[]) => {
    if (!paths.length) return;
    const choice = await askAction({
      title: `Delete ${paths.length} item(s)?`,
      body: 'This permanently removes the selected files and folders from disk.',
      list: paths,
      actions: [
        { label: 'Cancel', value: null },
        { label: 'Delete', kind: 'danger', value: 'delete' },
      ],
    });
    if (choice !== 'delete') return;
    let deleted = 0;
    for (const p of paths) {
      try {
        await post('/api/fs/delete', { path: p });
        deleted++;
        removeTabsUnder(p);
      } catch (cause) {
        showToast(errText(cause, `Delete failed: ${p}`), 'error');
      }
    }
    setSelectMode(false);
    setChecked(new Set());
    await refreshTree();
    if (deleted) showToast(`Deleted ${deleted} item(s)`, 'ok', 2500);
  }, [askAction, refreshTree, removeTabsUnder, showToast]);
  const movePaths = useCallback(async (paths: string[]) => {
    if (!paths.length) return;
    const def = paths.length === 1 ? parentDir(paths[0]) : selectedDir;
    const dest = await openDestModal({
      title: 'Move to folder',
      subtitle: paths.length === 1 ? `Moving: ${paths[0]}` : `Moving ${paths.length} selected items`,
      actionLabel: 'Move here',
      defaultDir: def,
      blockedPrefixes: paths,
    });
    if (dest === null) return;
    try {
      const res = await withConflict((c) => fsMove(paths, dest, c));
      if (!res) return;
      rememberDir(dest);
      if (Array.isArray(res.moved)) updateTabPaths(res.moved);
      if (selectMode) { setSelectMode(false); setChecked(new Set()); }
      await refreshTree();
      showToast(`Moved ${res.count} item(s)`, 'ok', 2500);
    } catch (cause) {
      showToast(errText(cause, 'Move failed'), 'error');
    }
  }, [openDestModal, refreshTree, selectMode, selectedDir, showToast, updateTabPaths, withConflict]);
  const zipPaths = useCallback((paths: string[]) => {
    if (!paths.length) return;
    setZipModal({
      paths,
      defaultDir: paths.length === 1 ? parentDir(paths[0]) : selectedDir,
      defaultName: paths.length === 1 ? `${paths[0].split('/').pop()}.zip` : 'archive.zip',
    });
  }, [selectedDir]);
  const runZip = useCallback(async (paths: string[], dest: string, destDir: string) => {
    try {
      const res = await withConflict((c) => fsZip(paths, dest, c, showIgnored));
      if (!res) return;
      rememberDir(destDir);
      if (selectMode) { setSelectMode(false); setChecked(new Set()); }
      await refreshTree();
      showToast(`Created ${res.path} (${fmtBytes(res.size)})`, 'ok', 3000);
    } catch (cause) {
      showToast(errText(cause, 'Zip failed'), 'error');
    }
  }, [refreshTree, selectMode, showIgnored, showToast, withConflict]);
  const unzipPath = useCallback(async (zipPath: string) => {
    const dest = await openDestModal({
      title: 'Extract Zip archive',
      subtitle: `Archive: ${zipPath}`,
      actionLabel: 'Extract here',
      defaultDir: parentDir(zipPath),
    });
    if (dest === null) return;
    try {
      const res = await withConflict((c) => fsUnzip(zipPath, dest, c));
      if (!res) return;
      rememberDir(dest);
      await refreshTree();
      showToast(`Extracted ${res.count} file(s) into /${res.dest_dir}`, 'ok', 3000);
    } catch (cause) {
      showToast(errText(cause, 'Unzip failed'), 'error');
    }
  }, [openDestModal, refreshTree, showToast, withConflict]);
  const renameNode = useCallback(async (entry: TreeEntry) => {
    const next = await askPrompt({
      title: 'Rename',
      label: 'New path relative to the project root',
      initial: entry.path,
      actionLabel: 'Rename',
      validate: (raw) => validateRelPath(raw).error,
    });
    if (!next) return;
    const clean = cleanRel(next);
    if (!clean || clean === entry.path) return;
    try {
      await post('/api/fs/rename', { path: entry.path, new_path: clean });
      updateTabPaths([{ from: entry.path, to: clean }]);
      await refreshTree();
      showToast(`Renamed to /${clean}`, 'ok', 2000);
    } catch (cause) {
      showToast(errText(cause, 'Rename failed'), 'error');
    }
  }, [askPrompt, refreshTree, showToast, updateTabPaths]);
  const deleteNode = useCallback(async (entry: TreeEntry) => {
    const choice = await askAction({
      title: `Delete ${entry.name}?`,
      body: entry.dir ? 'The folder and everything inside it will be removed from disk.' : 'The file will be removed from disk.',
      actions: [
        { label: 'Cancel', value: null },
        { label: 'Delete', kind: 'danger', value: 'delete' },
      ],
    });
    if (choice !== 'delete') return;
    try {
      await post('/api/fs/delete', { path: entry.path });
      removeTabsUnder(entry.path);
      await refreshTree();
      showToast(`Deleted ${entry.name}`, 'ok', 2000);
    } catch (cause) {
      showToast(errText(cause, 'Delete failed'), 'error');
    }
  }, [askAction, refreshTree, removeTabsUnder, showToast]);
  const newFile = useCallback(async () => {
    const raw = await askPrompt({
      title: 'New file',
      label: 'Path relative to the project root',
      initial: selectedDir ? `${selectedDir}/` : '',
      actionLabel: 'Create',
      placeholder: 'src/example.py',
      validate: (v) => validateRelPath(v).error,
    });
    if (!raw) return;
    const path = cleanRel(raw);
    try {
      await put('/api/file', { path, content: '' });
      await refreshTree();
      void openFile(path);
    } catch (cause) {
      showToast(errText(cause, 'Create failed'), 'error');
    }
  }, [askPrompt, openFile, refreshTree, selectedDir, showToast]);
  const newFolder = useCallback(async () => {
    const raw = await askPrompt({
      title: 'New folder',
      label: 'Path relative to the project root',
      initial: selectedDir ? `${selectedDir}/` : '',
      actionLabel: 'Create',
      placeholder: 'src/components',
      validate: (v) => validateRelPath(v).error,
    });
    if (!raw) return;
    const path = cleanRel(raw);
    try {
      await post('/api/fs/mkdir', { path });
      rememberDir(path);
      await refreshTree();
    } catch (cause) {
      showToast(errText(cause, 'Create failed'), 'error');
    }
  }, [askPrompt, refreshTree, selectedDir, showToast]);

  // -------------------------------------------------------------------------
  // Tree interactions (stable handlers for memoized rows)
  // -------------------------------------------------------------------------
  const toggleExpand = useCallback(async (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
    if (!dirChildren[path]) await loadDir(path);
  }, [dirChildren, loadDir]);
  const toggleChecked = useCallback((path: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);
  const onRow = useCallback((e: TreeEntry) => {
    setSelectedPath(e.path);
    setSelectedDir(e.dir ? e.path : parentDir(e.path));
    if (selectMode) { toggleChecked(e.path); return; }
    if (e.dir) { void toggleExpand(e.path); return; }
    void openFile(e.path);
  }, [openFile, selectMode, toggleChecked, toggleExpand]);
  const onActions = useCallback((e: TreeEntry) => setActionsModal({ entry: e }), []);
  // Mobile keyboard assist — selection-safe (proxy focus steals CM cursor).
  const showKeyboard = useCallback(() => {
    const view = editorViewRef.current;
    if (!view) { showToast('Open a file first', 'info'); return; }
    const sel = view.state.selection.main;
    if (kbTimerRef.current) clearTimeout(kbTimerRef.current);
    // Focus synchronously inside the tap gesture; a deferred focus() loses the mobile soft keyboard.
    view.focus();
    view.dispatch({ selection: sel });
  }, [showToast]);
  // Desktop tree resizer (persisted width, keyboard accessible)
  const onResizeStart = useCallback((ev: React.PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    const target = ev.currentTarget;
    target.setPointerCapture(ev.pointerId);
    setResizing(true);
    const move = (e: PointerEvent) => {
      const rect = splitRef.current?.getBoundingClientRect();
      if (!rect) return;
      const w = Math.min(TREE_W_MAX, Math.max(TREE_W_MIN, e.clientX - rect.left));
      setTreeW(w);
    };
    const up = (e: PointerEvent) => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      setResizing(false);
      const rect = splitRef.current?.getBoundingClientRect();
      if (rect) setPrefNum('files.treeW', Math.min(TREE_W_MAX, Math.max(TREE_W_MIN, e.clientX - rect.left)));
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }, []);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  const activeDiags = activeTabState?.diagnostics || [];
  const diagErrorCount = activeDiags.filter((d) => d.severity === 1).length;
  const diagWarnCount = activeDiags.filter((d) => d.severity === 2).length;
  const diagTab = diagModal ? tabs[diagModal] : null;
  const renderTree = (dirPath: string, depth: number): ReactNode => {
    const entries = dirChildren[dirPath] || [];
    if (!entries.length) {
      return depth === 0 ? <div className="px-3 py-2 text-[11.5px] text-[var(--muted)]">(empty)</div> : null;
    }
    return (
      <>
        {entries.map((e) => (
          <TreeNode
            key={e.path}
            e={e}
            depth={depth}
            isExp={e.dir && expanded.has(e.path)}
            isChecked={checked.has(e.path)}
            isSel={selectedPath === e.path}
            isActive={activeTab === e.path}
            selectMode={selectMode}
            onRow={onRow}
            onCheck={toggleChecked}
            onActions={onActions}
          >
            {e.dir && expanded.has(e.path) ? renderTree(e.path, depth + 1) : null}
          </TreeNode>
        ))}
        {dirTruncated[dirPath] && <div className="px-3 py-1 text-[11px] text-[var(--muted)]">list truncated</div>}
      </>
    );
  };
  const copyDiagnostics = async (tab: TabState) => {
    const text = tab.diagnostics
      .map((d) => `[${d.severity === 1 ? 'ERROR' : d.severity === 2 ? 'WARN' : 'INFO'}] ${tab.path}:${d.range.start.line + 1}:${d.range.start.character + 1} - ${d.message}`)
      .join('\n');
    const ok = await writeClipboard(text);
    showToast(ok ? 'Diagnostics copied for AI' : 'Copy failed — select the text manually', ok ? 'ok' : 'error', 2200);
  };
  const submitPrompt = () => {
    if (!promptState) return;
    const error = promptState.validate(promptValue);
    if (error) { setPromptErr(error); return; }
    promptState.resolve(promptValue);
  };
  return (
    <div id="view-files" className="files-pane view-pane">
      <div
        ref={splitRef}
        className={`split files${drawerOpen ? ' drawer-open' : ''}`}
        style={{ '--files-tree-w': `${treeW}px` } as CSSProperties}
      >
        {drawerOpen && (
          <button
            type="button"
            className="files-drawer-backdrop"
            aria-label="Close file tree"
            onClick={() => setDrawerOpen(false)}
          />
        )}
        {/* Left: tree */}
        <aside
          className={`pane tree-pane${treeDragOver ? ' drop-active' : ''}`}
          onDragEnter={(e) => {
            if (e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files')) {
              e.preventDefault();
              setTreeDragOver(true);
            }
          }}
          onDragOver={(e) => {
            if (e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files')) {
              e.preventDefault();
              setTreeDragOver(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setTreeDragOver(false);
          }}
          onDrop={async (e) => {
            setTreeDragOver(false);
            if (!e.dataTransfer?.types || ![...e.dataTransfer.types].includes('Files')) return;
            e.preventDefault();
            const items = await collectTransfer(e.dataTransfer);
            if (items.length) setUploadModal({ defaultDir: selectedDir, initialItems: items });
          }}
        >
          <div className="files-target-bar">
            <span className="flex-none text-[11px] text-[var(--muted)]">Target:</span>
            <button
              type="button"
              className="files-target-btn"
              title="Browse or change target folder for Upload / Paste"
              onClick={async () => {
                const picked = await openDestModal({
                  title: 'Choose target folder',
                  actionLabel: 'Use folder',
                  defaultDir: selectedDir,
                });
                if (picked !== null) setSelectedDir(picked);
              }}
            >
              /{selectedDir}
            </button>
            {selectedDir && (
              <button type="button" className="btn small" title="Reset target to project root (/)" onClick={() => setSelectedDir('')}>
                Root
              </button>
            )}
          </div>
          {(selectMode || clipboard.paths.length > 0) && (
            <div className="files-ops">
              {selectMode && (
                <div className="files-ops-row">
                  <span className="mr-auto text-[11px] text-[var(--muted)]">{checked.size} selected</span>
                  <button type="button" className="btn small" disabled={!checked.size} onClick={() => setClipboardMode('copy', Array.from(checked))}>Copy</button>
                  <button type="button" className="btn small" disabled={!checked.size} onClick={() => void movePaths(Array.from(checked))}>Move</button>
                  <button type="button" className="btn small" disabled={!checked.size} onClick={() => void exportPaths(Array.from(checked))}>Export</button>
                  <button type="button" className="btn small" disabled={!checked.size} onClick={() => zipPaths(Array.from(checked))}>Zip</button>
                  <button type="button" className="btn small danger" disabled={!checked.size} onClick={() => void deletePaths(Array.from(checked))}>Delete</button>
                  <button type="button" className="btn small" onClick={() => { setSelectMode(false); setChecked(new Set()); }}>Done</button>
                </div>
              )}
              {clipboard.paths.length > 0 && (
                <div className="files-ops-row">
                  <span className="mr-auto min-w-0 truncate text-[11px] text-[var(--muted)]">
                    {clipboard.mode === 'cut' ? 'Cut' : 'Copied'} {clipboard.paths.length} → /{selectedDir}
                  </span>
                  <button type="button" className="btn small primary" onClick={() => void pasteClipboard(selectedDir)}>Paste here</button>
                  <button
                    type="button"
                    className="btn small"
                    title="Choose another destination folder"
                    onClick={async () => {
                      const dest = await openDestModal({
                        title: `${clipboard.mode === 'cut' ? 'Move' : 'Copy'} ${clipboard.paths.length} item(s) to…`,
                        actionLabel: `${clipboard.mode === 'cut' ? 'Move' : 'Copy'} here`,
                        defaultDir: selectedDir,
                        blockedPrefixes: clipboard.mode === 'cut' ? clipboard.paths : [],
                      });
                      if (dest !== null) await pasteClipboard(dest);
                    }}
                  >
                    To…
                  </button>
                  <button type="button" className="btn small" onClick={() => setClipboard({ mode: 'copy', paths: [] })}>Clear</button>
                </div>
              )}
            </div>
          )}
          <div className="tree" role="tree" aria-label="Project files">
            {renderTree('', 0)}
          </div>
        </aside>
        <div
          className={`files-resizer${resizing ? ' drag' : ''}`}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize file tree"
          tabIndex={0}
          onPointerDown={onResizeStart}
          onDoubleClick={() => { setTreeW(TREE_W_DEF); setPrefNum('files.treeW', TREE_W_DEF); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              const next = Math.min(TREE_W_MAX, Math.max(TREE_W_MIN, treeW + (e.key === 'ArrowLeft' ? -16 : 16)));
              setTreeW(next);
              setPrefNum('files.treeW', next);
            }
          }}
        />
        {/* Right: editor */}
        <section className="pane editor-pane">
          <div className="tabs" role="tablist" aria-label="Open files">
            {Object.values(tabs).map((t) => (
              <div
                key={t.path}
                className={`tab${activeTab === t.path ? ' active' : ''}`}
                role="tab"
                aria-selected={activeTab === t.path}
                title={t.path}
                onClick={() => setActiveTab(t.path)}
              >
                <span className="min-w-0 truncate">{t.name}</span>
                {t.dirty && <span className="dirty" title="Unsaved changes">●</span>}
                {t.stale && <span className="dirty" title="Changed on disk since you opened it">⚠</span>}
                <button
                  type="button"
                  className="x"
                  onClick={(ev) => { ev.stopPropagation(); void closeTab(t.path); }}
                  aria-label="Close tab"
                  title="Close tab"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
          {activeTabState && (
            <div className="flex min-w-0 flex-none items-center gap-2 border-b border-[var(--line)] px-2.5 py-1 text-[11px]">
              <span className="min-w-0 truncate font-mono text-[var(--text)]">{activeTabState.path}</span>
              {activeTabState.readonly && (
                <span className="chip warn flex-none px-1.5 text-[10px]">read-only: {activeTabState.reason}</span>
              )}
              {activeTabState.secretWarning && (
                <span className="chip warn flex-none px-1.5 text-[10px]" title="Content matches a secret-looking pattern">may contain a secret</span>
              )}
              <span className="flex-none text-[var(--muted)]">{fmtBytes(activeTabState.size)}</span>
              {activeTabState.eol === 'crlf' && <span className="chip flex-none px-1.5 text-[10px]">CRLF</span>}
              <span className="flex-1" />
              {activeTabState.analyzing ? (
                <span className="chip flex-none">LSP analyzing…</span>
              ) : activeTabState.diagError ? (
                <span className="chip flex-none">LSP offline</span>
              ) : activeTabState.diagUnsupported ? (
                <span className="chip flex-none" title="No language server for this file type">no LSP</span>
              ) : diagErrorCount > 0 || diagWarnCount > 0 ? (
                <button
                  type="button"
                  className={`chip flex-none cursor-pointer ${diagErrorCount ? 'err' : 'warn'}`}
                  onClick={() => setDiagModal(activeTabState.path)}
                  title="View diagnostics"
                >
                  {diagErrorCount > 0 && <span className="inline-flex items-center gap-1"><AlertCircle size={11} /> {diagErrorCount}</span>}
                  {diagWarnCount > 0 && <span className="inline-flex items-center gap-1"><AlertTriangle size={11} /> {diagWarnCount}</span>}
                </button>
              ) : activeTabState.language && activeTabState.language !== 'text' ? (
                <span className="inline-flex flex-none items-center gap-1 text-[var(--ok)]"><CheckCircle2 size={11} /> No issues</span>
              ) : null}
            </div>
          )}
          {activeTabState ? (
            BLOCKED_EXPORT_RE.test(activeTabState.reason || '') ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2.5 p-6 text-center text-[12.5px] text-[var(--muted)]">
                <FileCode2 size={30} />
                <strong className="text-[var(--text)]">{activeTabState.name}</strong>
                <span>Not shown: {activeTabState.reason || 'unavailable'}.</span>
                <button type="button" className="btn small" onClick={() => void exportSingle(activeTabState.path, activeTabState.name)}>
                  <Download size={14} /> <span className="lbl">Export / Download</span>
                </button>
              </div>
            ) : (
              <div className="min-h-0 flex-1">
                <div ref={attachEditorHost} className="editor-host studioEditor" spellCheck={false} />
              </div>
            )
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-[12.5px] text-[var(--muted)]">
              <FileCode2 size={28} />
              <span>Select a file from the tree to begin editing.</span>
              <span className="chip">Ctrl/Cmd+S saves · ⋮ opens file actions</span>
            </div>
          )}
        </section>
      </div>
      {/* Bottom toolbar (legacy position — smoke asserts it follows .split) */}
      <div className="files-bar" role="toolbar" aria-label="File actions">
        <button
          type="button"
          className="ib drawer-toggle"
          aria-label="Files"
          aria-pressed={drawerOpen}
          title="Show or hide the file tree"
          onClick={() => setDrawerOpen((v) => !v)}
        >
          <Folder size={16} />
        </button>
        <button type="button" className="ib" aria-label="New file" title="New file" onClick={() => void newFile()}>
          <Plus size={16} />
        </button>
        <button type="button" className="ib" aria-label="New folder" title="New folder" onClick={() => void newFolder()}>
          <Folder size={16} />
        </button>
        <button
          type="button"
          className="ib"
          aria-label="Insert / Upload"
          title="Upload files, folders, or extract a zip archive"
          onClick={() => setUploadModal({ defaultDir: selectedDir, initialItems: [] })}
        >
          <Upload size={16} />
        </button>
        <button
          type="button"
          className={`ib${selectMode ? ' on' : ''}`}
          aria-label="Select multiple"
          aria-pressed={selectMode}
          title="Select multiple files or folders"
          onClick={() => { setSelectMode((v) => !v); setChecked(new Set()); }}
        >
          <CheckCircle2 size={16} />
        </button>
        <button type="button" className="ib" aria-label="Refresh" title="Refresh the tree" onClick={() => void refreshTree()}>
          <RefreshCw size={16} />
        </button>
        <button
          type="button"
          className={`ib${showIgnored ? ' on' : ''}`}
          aria-label="Show ignored files"
          aria-pressed={showIgnored}
          title="Show ignored files"
          onClick={() => setShowIgnored((v) => !v)}
        >
          <Eye size={16} />
        </button>
        <span className="spacer" />
        <button
          type="button"
          className="ib"
          aria-label="Show keyboard"
          title="Show the on-screen keyboard (if tapping the editor does not)"
          onClick={showKeyboard}
        >
          <Keyboard size={16} />
        </button>
        <button
          type="button"
          className={`ib${wrap ? ' on' : ''}`}
          aria-label="Wrap long lines"
          aria-pressed={wrap}
          title="Wrap long lines in the editor"
          onClick={() => setWrap((v) => !v)}
        >
          <WrapText size={16} />
        </button>
        <button
          type="button"
          className="ib primary"
          aria-label="Save"
          title="Save the file (Ctrl+S)"
          disabled={!activeTabState || activeTabState.readonly || !activeTabState.dirty}
          onClick={() => { if (activeTab) void saveTab(activeTab); }}
        >
          <Save size={16} /> <span className="lbl">Save</span>
        </button>
      </div>
      {/* Offscreen focus proxy for the mobile keyboard assist */}
      <input ref={kbProxyRef} className="kb-proxy" aria-hidden="true" tabIndex={-1} readOnly />
      {/* Toast */}
      {toast && (
        <div className={`toast ${toast.kind === 'error' ? 'err' : toast.kind}`} role="status" aria-live="polite">
          {toast.text}
        </div>
      )}
      {/* Prompt dialog (new file / new folder / rename) */}
      {promptState && (
        <ModalShell
          title={promptState.title}
          onClose={() => promptState.resolve(null)}
          foot={
            <>
              <button type="button" className="btn" onClick={() => promptState.resolve(null)}>Cancel</button>
              <button type="button" className="btn primary" onClick={submitPrompt}>{promptState.actionLabel}</button>
            </>
          }
        >
          <label className="field">
            <span>{promptState.label}</span>
            <input
              type="text"
              className="input font-mono text-[12px]"
              value={promptValue}
              placeholder={promptState.placeholder}
              onChange={(e) => { setPromptValue(e.target.value); setPromptErr(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitPrompt(); } }}
              autoFocus
            />
          </label>
          {promptErr && <div className="mt-1.5 text-[11px] text-[var(--err)]">{promptErr}</div>}
        </ModalShell>
      )}
      {/* Action dialog (confirm / conflict / discard) */}
      {actionState && (
        <ModalShell
          title={actionState.title}
          onClose={() => actionState.resolve(null)}
          foot={actionState.actions.map((a) => (
            <button
              key={a.label}
              type="button"
              className={`btn${a.kind ? ` ${a.kind}` : ''}`}
              onClick={() => actionState.resolve(a.value)}
            >
              {a.label}
            </button>
          ))}
        >
          {actionState.body && <p className="text-[12.5px] text-[var(--muted)]">{actionState.body}</p>}
          {actionState.list && actionState.list.length > 0 && (
            <div className="upload-list mt-2">
              {actionState.list.slice(0, 8).map((p) => <div key={p} className="truncate">{p}</div>)}
              {actionState.list.length > 8 && <div className="text-[var(--muted)]">+ {actionState.list.length - 8} more…</div>}
            </div>
          )}
        </ModalShell>
      )}
      {/* Destination picker */}
      {destModal && (
        <DestPickerModal
          config={destModal}
          selectedDir={selectedDir}
          showIgnored={showIgnored}
          onTreeChanged={() => void refreshTree()}
        />
      )}
      {/* Zip composer */}
      {zipModal && (
        <ZipModal
          paths={zipModal.paths}
          defaultDir={zipModal.defaultDir}
          defaultName={zipModal.defaultName}
          selectedDir={selectedDir}
          showIgnored={showIgnored}
          onCancel={() => setZipModal(null)}
          onConfirm={(dest, dir) => {
            const paths = zipModal.paths;
            setZipModal(null);
            void runZip(paths, dest, dir);
          }}
          onTreeChanged={() => void refreshTree()}
        />
      )}
      {/* Upload */}
      {uploadModal && (
        <UploadModal
          defaultDir={uploadModal.defaultDir}
          initialItems={uploadModal.initialItems}
          selectedDir={selectedDir}
          showIgnored={showIgnored}
          showToast={showToast}
          resolveConflict={resolveConflict}
          onTreeChanged={() => void refreshTree()}
          onCancel={() => setUploadModal(null)}
          onDone={async (summary) => {
            setUploadModal(null);
            rememberDir(summary.destDir);
            await refreshTree();
            showToast(
              [summary.uploaded ? `Uploaded ${summary.uploaded} file(s)` : '', summary.extracted ? `Extracted ${summary.extracted} file(s)` : '']
                .filter(Boolean).join(' · ') || 'Done',
              'ok',
              3000,
            );
          }}
        />
      )}
      {/* Diagnostics */}
      {diagTab && (
        <ModalShell
          title={`${diagTab.diagnostics.length} issues in ${diagTab.name}`}
          wide
          tall
          onClose={() => setDiagModal(null)}
          foot={
            <>
              <button type="button" className="btn" onClick={() => void copyDiagnostics(diagTab)}>
                <Copy size={14} /> <span className="lbl">Copy for AI</span>
              </button>
              <button type="button" className="btn" onClick={() => setDiagModal(null)}>Close</button>
            </>
          }
        >
          {diagTab.diagnostics.length === 0 ? (
            <div className="text-[12.5px] text-[var(--muted)]">No diagnostics.</div>
          ) : (
            <div className="grid gap-1.5">
              {diagTab.diagnostics.map((d, i) => (
                <div key={i} className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2">
                  <div className="flex items-center gap-2">
                    <span className={`chip px-1.5 text-[10px] ${d.severity === 1 ? 'err' : d.severity === 2 ? 'warn' : ''}`}>
                      {d.severity === 1 ? 'Error' : d.severity === 2 ? 'Warning' : 'Info'}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--muted)]">
                      {d.range.start.line + 1}:{d.range.start.character + 1}
                    </span>
                  </div>
                  <div className="mt-1 text-[12.5px] text-[var(--text)]">{d.message}</div>
                </div>
              ))}
            </div>
          )}
        </ModalShell>
      )}
      {/* Save conflict */}
      {saveConflict && (
        <ModalShell
          title="File changed on disk"
          onClose={() => setSaveConflict(null)}
          foot={
            <>
              <button type="button" className="btn" onClick={() => setSaveConflict(null)}>Cancel</button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const { tab } = saveConflict;
                  setSaveConflict(null);
                  delete editorStatesRef.current[tab.path];
                  setTabs((prev) => {
                    const next = { ...prev };
                    delete next[tab.path];
                    return next;
                  });
                  // Force the tab-sync effect to re-run even though the path
                  // (activeTab) is unchanged — otherwise the editor stays empty.
                  prevActiveRef.current = null;
                  setEditorEpoch((n) => n + 1);
                  void openFile(tab.path);
                }}
              >
                Reload from disk
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={async () => {
                  const { tab, diskEtag } = saveConflict;
                  setSaveConflict(null);
                  try {
                    const res = await put<{ etag: string; size: number }>('/api/file', {
                      path: tab.path, content: tab.doc, etag: diskEtag, eol: tab.eol,
                    });
                    updateTab(tab.path, { etag: res.etag, dirty: false, stale: false, size: res.size, doc: tab.doc });
                    showToast('Overwritten', 'ok');
                  } catch (cause) {
                    showToast(errText(cause, 'Overwrite failed'), 'error');
                  }
                }}
              >
                Overwrite disk
              </button>
            </>
          }
        >
          <p className="text-[12.5px] text-[var(--muted)]">
            <span className="font-mono text-[var(--text)]">{saveConflict.tab.path}</span> was modified after you opened it
            (an AI patch or another editor). Choose what to keep.
          </p>
        </ModalShell>
      )}
      {/* Node actions */}
      {actionsModal && (
        <ModalShell
          title={`Actions: ${actionsModal.entry.name}`}
          subtitle={actionsModal.entry.path}
          onClose={() => setActionsModal(null)}
          foot={<button type="button" className="btn" onClick={() => setActionsModal(null)}>Cancel</button>}
        >
          {(() => {
            const e = actionsModal.entry;
            const isZip = !e.dir && e.name.toLowerCase().endsWith('.zip');
            const close = () => setActionsModal(null);
            const item = 'btn ghost w-full justify-start';
            return (
              <div className="grid gap-1">
                <button type="button" className={item} onClick={() => { close(); void exportSingle(e.path, e.dir ? `${e.name}.zip` : e.name); }}>Export / Download</button>
                <button type="button" className={item} onClick={() => { close(); setClipboardMode('copy', [e.path]); }}>Copy</button>
                <button type="button" className={item} onClick={() => { close(); setClipboardMode('cut', [e.path]); }}>Cut (move on paste)</button>
                <button type="button" className={item} onClick={() => { close(); void movePaths([e.path]); }}>Move to…</button>
                {e.dir && (
                  <button type="button" className={item} onClick={() => { close(); setUploadModal({ defaultDir: e.path, initialItems: [] }); }}>Insert / Upload here…</button>
                )}
                <button type="button" className={item} onClick={() => { close(); zipPaths([e.path]); }}>Create Zip…</button>
                {isZip && (
                  <button type="button" className={item} onClick={() => { close(); void unzipPath(e.path); }}>Unzip here…</button>
                )}
                <button type="button" className={item} onClick={() => { close(); void renameNode(e); }}>Rename</button>
                <button type="button" className="btn ghost danger w-full justify-start" onClick={() => { close(); void deleteNode(e); }}>Delete</button>
              </div>
            );
          })()}
        </ModalShell>
      )}
    </div>
  );
}
