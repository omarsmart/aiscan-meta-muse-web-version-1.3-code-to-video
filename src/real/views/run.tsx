// @ts-nocheck
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bot, Clipboard, Copy, Eye, FileText, FlaskConical, History, Keyboard, Maximize2, Play, Plus, RefreshCw, Rocket, Save, Send, Sliders, Square, Terminal, Trash2, WrapText, X } from 'lucide-react';
import { estimateCadence, get, getRunStatus, post, put, qs, StudioApiError } from '../lib/api';
import { useStudioEvents, useStudioTopic } from '../lib/events';
import { useToast } from '../lib/toast';
import { useClipboard } from '../lib/clipboard';
import { useCommands } from '../lib/commands';
import { getPref, setPref, getPrefNum, setPrefNum } from '../lib/prefs';
import { assemblePackText, getCachedPackText, getPasteLimit, notifyPackPartCopied, prefetchPack, splitPackCached } from '../lib/pack-chunker';
import {
  hasOpenModal,
  isInCodeMirror,
  isTypingTarget,
  matchesBinding,
  parseChord,
  RUN_SHORTCUT_IDS,
  useShortcuts,
  withShortcutTip,
  type ShortcutId,
} from '../lib/shortcuts';
import { CmEditor, type CmEditorHandle } from '../components/cm-editor';
import { PackActions, type PackActionsHandle } from '../components/pack-actions';
import { Select } from '../components/select';
import { TerminalPane } from '../components/terminal-pane';
import { DiffText } from '../components/diff-text';
import { LspModal, RenameModal } from '../components/lsp-modal';
import { ContextPickerModal } from '../components/context-picker';

interface LintResponse {
  directives: Array<{ n: number; verb: string; target?: string; head: string; start: number; end: number }>;
  counts: Record<string, number>;
  needsKey: boolean;
  hasConfirm: boolean;
  wouldAbort: boolean;
  missingCount: number;
  abortLimit: number;
  missingPaths: Array<{ path: string }>;
  warnings: string[];
  isAmend: boolean;
  hasLast: boolean;
  amendApplies?: boolean;
  errors?: string[];
  lastDirectives?: unknown[];
}
interface PreviewItem { n?: number; verb: string; target: string; status: string; needsKey?: boolean; detail?: string; reason?: string; diff?: string; start?: number; end?: number; }
interface PreviewResponse { items: PreviewItem[]; counts: { error: number; refused: number; skip: number; ok: number }; }
interface CadenceEntryMeta { path: string; category: string; title: string; exists: boolean; ok: boolean; sizeBytes: number; approxTokens: number; description?: string; scope?: string; mode?: string | number; }
interface CadenceResponse { entries: CadenceEntryMeta[]; onDemandSections: Array<{ id: string; label: string; hint: string }>; nextPack: number; }
interface FindResponse { files: string[]; items?: Array<{ path: string; sizeBytes: number; approxTokens: number }>; }
interface HandoverResponse { text: string; approxTokens: number; }
interface PackItem { ts: string; ext: 'txt' | 'json'; size: number; approxTokens: number; parts: Array<{ part: number; name: string }>; }
interface PacksResponse { packs: PackItem[]; }
interface FailureItem { text: string; n: number | null; a: number | null; b: number | null; extra: string[]; }
interface OdFile { path: string; start?: number; end?: number; approxTokens?: number; }
interface OdSkill { name: string; approxTokens?: number; }
interface OdSection { id: string; label: string; }
interface OdSnapshot { files: OdFile[]; skills: OdSkill[]; sections: OdSection[]; memQueries: string[]; guide: string; }
interface RunDoneEvent { id: number; exitCode: number; packs?: string[]; }
interface LogEntry { id: number; text: string; cls: string; }

const OPTION_FLAGS: Array<[string, string]> = [
  ['--just-files', 'Just files'], ['--no-tree', 'No tree'], ['--no-git', 'No git'],
  ['--no-usage-guide', 'No usage guide'], ['--short-usage-guide', 'Short guide'], ['--full-usage-guide', 'Full guide'],
  ['--verbose-log', 'Verbose log'], ['--zip', 'Zip'],
];
const DRY_FLAGS = ['--dry-run-files', '--dry-run-patches', '--dry-run-shell', '--diff-preview'];
const EXCLUSIVE: Record<string, string[]> = {
  '--tree': ['--no-tree'],
  '--no-tree': ['--tree'],
  '--full-usage-guide': ['--short-usage-guide', '--no-usage-guide'],
  '--short-usage-guide': ['--full-usage-guide', '--no-usage-guide'],
  '--no-usage-guide': ['--full-usage-guide', '--short-usage-guide'],
};
const PV_OK = new Set(['create', 'append', 'overwrite', 'patch', 'shell', 'commit']);
const LOG_CAP = 5000;
const MAX_OD_FILES = 40;
const MAX_MEM_QUERIES = 10;

function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes / 1024; let idx = 0;
  while (val >= 1024 && idx < units.length - 1) { val /= 1024; idx += 1; }
  return `${val.toFixed(val >= 10 ? 0 : 1)} ${units[idx]}`;
}
function fmtTs(ts: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})$/.exec(ts);
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : ts;
}
function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof StudioApiError ? `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}` : fallback;
}
function stripAiscanFence(raw: string): string {
  const norm = String(raw || '').replace(/\r\n/g, '\n');
  const lines = norm.split('\n');
  let first = 0;
  while (first < lines.length && !lines[first].trim()) first++;
  let last = lines.length - 1;
  while (last >= first && !lines[last].trim()) last--;
  const openM = first < last ? lines[first].trim().match(/^(`{3,}|~{3,})(?:aiscan|text|sh|bash|plaintext|markdown|md)?\s*$/i) : null;
  if (openM) {
    const ch = openM[1][0];
    const closeRe = new RegExp(`^${ch}{${openM[1].length},}\\s*$`);
    if (closeRe.test(lines[last].trim())) {
      return lines.slice(first + 1, last).join('\n') + (norm.endsWith('\n') ? '\n' : '');
    }
  }
  return raw;
}
function removeSpans(text: string, spans: Array<[number, number]>): string {
  const lines = text.split('\n');
  const drop = new Set<number>();
  for (const [a, b] of spans) for (let i = a - 1; i <= b - 1; i++) drop.add(i);
  return lines.filter((_, i) => !drop.has(i)).join('\n');
}
function fixRequest(f: FailureItem): string {
  return [
    `Directive ${f.n != null ? '#' + f.n : ''}${f.a ? ` (lines ${f.a}-${f.b} of the last .aiscan)` : ''} failed:`,
    f.text, ...f.extra, '',
    'Do NOT resend the whole .aiscan. Send ONLY an amend file: FIND/REPLACE pairs inside',
    '  amend -- why <<AMEND ... AMEND',
    f.n != null ? `or swap the directive wholesale with  amend replace #${f.n} <<AMEND ... AMEND  (or  amend drop #${f.n}).` : '',
    'FIND anchors must match the file exactly (no escaping of $ or backticks).',
  ].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
}
function fixRequestAll(fails: FailureItem[]): string {
  const out = [`${fails.length} directive(s) failed in the last run.`, 'Do NOT resend the whole .aiscan. Send ONLY the amendments for the failing directives below.', ''];
  fails.forEach((f, i) => {
    out.push(`=== Failure ${i + 1}: ${f.n != null ? 'Directive #' + f.n : 'Directive'} ${f.a ? `(lines ${f.a}-${f.b})` : ''} ===`);
    out.push(f.text);
    if (f.extra.length) out.push(...f.extra);
    out.push('');
    if (f.n != null) out.push(`To fix this, use: amend replace #${f.n} <<AMEND ... AMEND (or amend drop #${f.n})`);
    out.push('');
  });
  out.push('FIND anchors must match the file exactly (no escaping of $ or backticks).');
  return out.join('\n');
}
function amendSkeleton(f: FailureItem): string {
  return `# amend for directive #${f.n} (${f.text.slice(0, 80)})\namend replace #${f.n} <<AMEND\n# paste the corrected directive #${f.n} here\nAMEND\n`;
}

class LogClassifier {
  private inDiff = false;
  reset() { this.inDiff = false; }
  classify(l: string): string {
    if (/-{5} diff preview:/.test(l)) { this.inDiff = true; return 'l-dim'; }
    if (/-{5} end preview:/.test(l)) { this.inDiff = false; return 'l-dim'; }
    if (this.inDiff) {
      const t = l.replace(/^ {2}/, '');
      if (t.startsWith('+++') || t.startsWith('---')) return 'l-dim';
      if (t.startsWith('@@')) return 'l-warn';
      if (t.startsWith('+')) return 'l-ok';
      if (t.startsWith('-')) return 'l-fail';
      return 'l-dim';
    }
    if (/\[FAIL\]|✗|ABORTED|error:/i.test(l)) return 'l-fail';
    if (/⚠|warn/i.test(l)) return 'l-warn';
    if (/\[OK\s*\]|✓/.test(l)) return 'l-ok';
    if (/^\s*(Scanning|Walking|Found|Processing)/.test(l)) return 'l-dim';
    return '';
  }
}
class FailTracker {
  fails: FailureItem[] = [];
  private cur: FailureItem | null = null;
  reset() { this.fails = []; this.cur = null; }
  track(l: string): boolean {
    const mOld = /^\s*\[FAIL\]\s*(.*)$/.exec(l);
    if (mOld) {
      const tag = /\[\.aiscan #(\d+), lines (\d+)-(\d+)\]/.exec(mOld[1]);
      this.cur = { text: mOld[1].replace(/\s*\[\.aiscan #\d+, lines \d+-\d+\]/, ''), n: tag ? Number(tag[1]) : null, a: tag ? Number(tag[2]) : null, b: tag ? Number(tag[3]) : null, extra: [] };
      this.fails.push(this.cur);
      return true;
    }
    const mPre = /^\s*✗ Directive #(\d+):\s*(.*)$/.exec(l);
    if (mPre) {
      this.cur = { text: mPre[2], n: Number(mPre[1]), a: null, b: null, extra: [] };
      this.fails.push(this.cur);
      return true;
    }
    if (/^\s*PREFLIGHT FAILED:/.test(l)) { this.cur = null; return false; }
    if (this.cur && /^\s{2,}\S|^nearest match|^[> ] L\d+:/.test(l) && !/^\s*\[(OK|FAIL)/.test(l) && this.cur.extra.length < 250) {
      this.cur.extra.push(l);
      return true;
    }
    this.cur = null;
    return false;
  }
}

export function RunView({ active = true, onOpenCadence, onOpenAgent }: { active?: boolean; onOpenFiles?: (path: string, line?: number) => void; onOpenCadence?: () => void; onOpenAgent?: () => void }) {
  const { running, subscribe } = useStudioEvents();
  const { toast, errToast } = useToast();
  const { copyText, copyWithFallback, getText } = useClipboard();
  const { register } = useCommands();
  const { bindings } = useShortcuts();

  const editorRef = useRef<CmEditorHandle>(null);
  const packActionsRef = useRef<PackActionsHandle | null>(null);
  const consoleRef = useRef<HTMLDivElement>(null);
  const modalConsoleRef = useRef<HTMLDivElement>(null);
  const failBoxRef = useRef<HTMLDivElement>(null);
  const classifierRef = useRef(new LogClassifier());
  const trackerRef = useRef(new FailTracker());
  const logIdRef = useRef(0);
  const nearBottomRef = useRef(true);
  const modalNearBottomRef = useRef(true);
  const currentRunRef = useRef(0);
  const lintTokenRef = useRef(0);
  const lintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waitersRef = useRef(new Map<number, (d: RunDoneEvent) => void>());
  const dirtyRef = useRef(false);
  const runningRef = useRef(running);
  runningRef.current = running;

  const [dirty, setDirty] = useState(false);
  const [hasLast, setHasLast] = useState(false);
  const [authorize, setAuthorize] = useState(false);
  const [packMode, setPackMode] = useState('');
  const [treeToggle, setTreeToggle] = useState(false);
  const [flagState, setFlagState] = useState<Record<string, boolean>>({});
  const [autoFix, setAutoFix] = useState(() => getPref('autoFix', false));
  const [optionsModal, setOptionsModal] = useState(false);
  const [odFiles, setOdFiles] = useState<OdFile[]>([]);
  const [odSkills, setOdSkills] = useState<OdSkill[]>([]);
  const [odSections, setOdSections] = useState<OdSection[]>([]);
  const [odMemQueries, setOdMemQueries] = useState<string[]>([]);
  const [odGuide, setOdGuide] = useState('');
  const [odAutoClear, setOdAutoClear] = useState(() => getPref('od.autoClear', true));
  const [lastOd, setLastOd] = useState<OdSnapshot | null>(null);
  const [pickerModal, setPickerModal] = useState(false);
  const [lint, setLint] = useState<LintResponse | null>(null);
  const [lintErr, setLintErr] = useState('');
  const [lintTick, setLintTick] = useState(0);
  const [logLines, setLogLines] = useState<LogEntry[]>([]);
  const [wrapLog, setWrapLog] = useState(() => getPref('wrap.log', true));
  const [wrapEditor, setWrapEditor] = useState(() => getPref('wrap.aiscan', true));
  const [fails, setFails] = useState<FailureItem[]>([]);
  const [latestPack, setLatestPack] = useState<PackItem | null>(null);
  const latestPackRef = useRef<PackItem | null>(null);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [preview, setPreview] = useState<{ items: Array<PreviewItem & { enabled: boolean; showDiff?: boolean }>; counts: PreviewResponse['counts']; auth: boolean } | null>(null);
  const [handover, setHandover] = useState<{ title: string; text: string; approxTokens: number; wrap: boolean } | null>(null);
  const [termOpen, setTermOpen] = useState(false);
  const [lspOpen, setLspOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [logHeight, setLogHeight] = useState(() => getPrefNum('run.logHeight', 220));
  const [dragging, setDragging] = useState(false);

  const totalStaged = odFiles.length + odSkills.length + odSections.length + odMemQueries.length + (odGuide ? 1 : 0);
  const odTokens = useMemo(() => {
    let tok = 0;
    for (const f of odFiles) tok += Number(f.approxTokens || 0);
    for (const s of odSkills) tok += Number(s.approxTokens || 0);
    if (odGuide === 'short') tok += 900;
    else if (odGuide === 'full') tok += 2800;
    return tok;
  }, [odFiles, odSkills, odGuide]);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    setDirty(true);
    setLintTick((t) => t + 1);
  }, []);

  const updateNearBottom = useCallback((el: HTMLDivElement, ref: { current: boolean }) => {
    if (el.clientHeight <= 0 || el.scrollHeight <= el.clientHeight) return;
    ref.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  }, []);

  const appendLog = useCallback((text: string, cls?: string) => {
    const entry: LogEntry = { id: ++logIdRef.current, text, cls: cls ?? classifierRef.current.classify(text) };
    const changed = trackerRef.current.track(text);
    setLogLines((prev) => {
      const next = [...prev, entry];
      return next.length > LOG_CAP ? next.slice(next.length - LOG_CAP) : next;
    });
    if (changed) setFails([...trackerRef.current.fails]);
  }, []);

  const resetLog = useCallback(() => {
    classifierRef.current.reset();
    trackerRef.current.reset();
    setLogLines([]);
    setFails([]);
    nearBottomRef.current = true;
    modalNearBottomRef.current = true;
  }, []);

  const loadPacks = useCallback(async () => {
    try {
      const res = await get<PacksResponse>('/api/packs');
      const next = res.packs?.[0] || null;
      latestPackRef.current = next;
      setLatestPack(next);
      if (next) prefetchPack(next, getPasteLimit());
    } catch { /* offline */ }
  }, []);

  const loadAiscan = useCallback(async (force = false) => {
    try {
      const res = await get<{ text: string; hasLast: boolean }>('/api/aiscan');
      if (force || !dirtyRef.current) {
        editorRef.current?.setDoc(res.text || '');
        dirtyRef.current = false;
        setDirty(false);
        setLintTick((t) => t + 1);
      } else {
        toast('.aiscan changed on disk; your edits are kept', 'info');
      }
      setHasLast(Boolean(res.hasLast));
    } catch (cause) { errToast(cause); }
  }, [toast, errToast]);

  const restore = useCallback(async () => {
    try {
      const st = await getRunStatus();
      currentRunRef.current = st.id;
      resetLog();
      for (const ln of st.lines || []) appendLog(ln);
    } catch { /* ignore */ }
  }, [appendLog, resetLog]);

  useEffect(() => {
    void loadAiscan(true);
    void loadPacks();
    void restore();
  }, [loadAiscan, loadPacks, restore]);

  useEffect(() => {
    if (lintTimerRef.current) clearTimeout(lintTimerRef.current);
    lintTimerRef.current = setTimeout(() => {
      const text = editorRef.current?.getDoc() || '';
      const token = ++lintTokenRef.current;
      if (!text.trim()) { setLint(null); setLintErr(''); return; }
      void post<LintResponse>('/api/aiscan/lint', { text })
        .then((d) => { if (token === lintTokenRef.current) { setLint(d); setLintErr(''); } })
        .catch((cause) => { if (token === lintTokenRef.current) { setLint(null); setLintErr(errorMessage(cause, 'Lint failed.')); } });
    }, 450);
    return () => { if (lintTimerRef.current) clearTimeout(lintTimerRef.current); };
  }, [lintTick]);

  useStudioTopic(['aiscan', 'packs', 'profile'], () => {
    void loadAiscan(false);
    void loadPacks();
  });

  useEffect(() => {
    const unsubStart = subscribe<{ id: number; flags?: string[]; authorized?: boolean }>('run-start', (data) => {
      currentRunRef.current = data.id;
      resetLog();
      appendLog(`$ run #${data.id} ${data.flags?.join(' ') || ''}${data.authorized ? '  [authorized]' : ''}`, 'l-ok');
    });
    const unsubRun = subscribe<{ id: number; line?: string }>('run', (data) => {
      if (data.id === currentRunRef.current) appendLog(data.line || '');
    });
    const unsubDone = subscribe<RunDoneEvent>('run-done', (data) => {
      if (data.id !== currentRunRef.current) return;
      appendLog(`— finished with exit code ${data.exitCode}`, data.exitCode === 0 ? 'l-ok' : 'l-fail');
      void loadPacks();
      void loadAiscan(false);
      const w = waitersRef.current.get(data.id);
      if (w) { waitersRef.current.delete(data.id); w(data); }
      window.setTimeout(() => {
        if (trackerRef.current.fails.length > 0) failBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 350);
      if (autoFix && trackerRef.current.fails.length) {
        void copyText(fixRequestAll(trackerRef.current.fails)).then((ok) =>
          toast(ok ? 'Fix request copied: paste it to the AI' : 'Could not copy automatically: use "Copy Unified Fix Request"', ok ? 'ok' : 'info', 4000));
      }
      toast(data.exitCode === 0 ? 'Run finished' : `Run ended with code ${data.exitCode}`, data.exitCode === 0 ? 'ok' : 'err');
    });
    const unsubOnline = subscribe('online', () => { void restore(); });
    return () => { unsubStart(); unsubRun(); unsubDone(); unsubOnline(); };
  }, [subscribe, appendLog, resetLog, loadPacks, loadAiscan, restore, autoFix, copyText, toast]);

  useLayoutEffect(() => {
    if (!active || !nearBottomRef.current) return;
    const el = consoleRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logLines, active, wrapLog, logHeight, fails.length]);

  useLayoutEffect(() => {
    if (logModalOpen) modalNearBottomRef.current = true;
  }, [logModalOpen]);

  useLayoutEffect(() => {
    if (!logModalOpen || !modalNearBottomRef.current) return;
    const el = modalConsoleRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logLines, logModalOpen, wrapLog]);

  const activeFlags = useCallback((dry: boolean) => {
    const out: string[] = [];
    if (packMode) out.push(`--pack-mode=${packMode}`);
    if (treeToggle) out.push('--tree');
    for (const [f, on] of Object.entries(flagState)) if (on) out.push(f);
    if (dry) for (const f of DRY_FLAGS) if (!out.includes(f)) out.push(f);
    return out;
  }, [packMode, treeToggle, flagState]);

  const buildOnDemand = useCallback(() => {
    if (!odFiles.length && !odSkills.length && !odSections.length && !odMemQueries.length && !odGuide) return null;
    return {
      files: odFiles.length ? odFiles.map((f) => (f.start ? { path: f.path, start: f.start, end: f.end || f.start } : { path: f.path })) : undefined,
      skills: odSkills.length ? odSkills.map((s) => s.name) : undefined,
      sections: odSections.length ? odSections.map((s) => s.id) : undefined,
      memQueries: odMemQueries.length ? [...odMemQueries] : undefined,
      guide: odGuide || undefined,
    };
  }, [odFiles, odSkills, odSections, odMemQueries, odGuide]);

  const clearStaged = useCallback(() => {
    setOdFiles([]); setOdSkills([]); setOdSections([]); setOdMemQueries([]); setOdGuide('');
  }, []);

  const startRun = useCallback(async (dry = false): Promise<number | null> => {
    const text = editorRef.current?.getDoc() || '';
    if (!text.trim()) { toast('Nothing to run: paste an .aiscan first', 'info'); return null; }
    resetLog();
    const onDemand = dry ? null : buildOnDemand();
    const snap: OdSnapshot | null = onDemand ? { files: odFiles.map((x) => ({ ...x })), skills: odSkills.map((x) => ({ ...x })), sections: odSections.map((x) => ({ ...x })), memQueries: [...odMemQueries], guide: odGuide } : null;
    try {
      const r = await post<{ id: number }>('/api/run', { text, authorize: authorize && !dry, flags: activeFlags(dry), onDemand });
      currentRunRef.current = r.id;
      dirtyRef.current = false;
      setDirty(false);
      if (snap) {
        setLastOd(snap);
        if (odAutoClear) clearStaged();
      }
      if (!dry) {
        window.setTimeout(() => {
          scrollKeepView(consoleRef.current);
        }, 150);
      }
      return r.id;
    } catch (cause) {
      errToast(cause);
      appendLog(errorMessage(cause, 'Run failed to start.'), 'l-fail');
      return null;
    }
  }, [toast, errToast, resetLog, buildOnDemand, odFiles, odSkills, odSections, odMemQueries, odGuide, authorize, activeFlags, odAutoClear, clearStaged, appendLog]);

  const saveAiscan = useCallback(async () => {
    try {
      await put('/api/aiscan', { text: editorRef.current?.getDoc() || '' });
      dirtyRef.current = false;
      setDirty(false);
      setLintTick((t) => t + 1);
      toast('.aiscan saved', 'ok', 1500);
    } catch (cause) { errToast(cause); }
  }, [toast, errToast]);

  const handlersRef = useRef({ save: saveAiscan, run: startRun, running });
  handlersRef.current = { save: saveAiscan, run: startRun, running };

  const runShortcutRef = useRef<{
    active: boolean;
    bindings: Record<ShortcutId, string>;
    dispatch: Partial<Record<ShortcutId, () => void>>;
  }>({ active, bindings, dispatch: {} });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const s = runShortcutRef.current;
      if (!s.active || hasOpenModal()) return;
      for (const id of RUN_SHORTCUT_IDS) {
        const combo = s.bindings[id];
        if (!combo || parseChord(combo)) continue;
        if (!matchesBinding(event, combo)) continue;
        if (isTypingTarget(event.target) && !combo.includes('+')) continue;
        if (isInCodeMirror(event.target) && /^mod\+\/$/i.test(combo)) continue;
        const fn = s.dispatch[id];
        if (!fn) continue;
        event.preventDefault();
        fn();
        return;
      }
    };
    const onChord = (ev: Event) => {
      const s = runShortcutRef.current;
      if (!s.active || hasOpenModal()) return;
      const id = (ev as CustomEvent<{ id?: ShortcutId }>).detail?.id;
      if (!id) return;
      const fn = s.dispatch[id];
      if (fn) fn();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('studio:shortcut', onChord as EventListener);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('studio:shortcut', onChord as EventListener);
    };
  }, []);

  useEffect(() => {
    const un = [
      register({ id: 'run:now', label: 'Run .aiscan', hint: 'Run panel', run: () => { void handlersRef.current.run(false); } }),
      register({ id: 'run:dry', label: 'Dry run .aiscan', hint: 'diff preview, no writes', run: () => { void handlersRef.current.run(true); } }),
      register({ id: 'run:save', label: 'Save .aiscan', hint: 'Ctrl/Cmd+S', run: () => { void handlersRef.current.save(); } }),
      register({ id: 'run:terminal', label: 'Toggle terminal', hint: 'Run panel', run: () => setTermOpen((v) => !v) }),
      register({ id: 'run:lsp', label: 'LSP servers & logs', hint: 'Tooling', run: () => setLspOpen(true) }),
      register({ id: 'run:focus-editor', label: 'Focus .aiscan editor', hint: 'Run panel', run: () => editorRef.current?.focus() }),
      register({ id: 'run:stage-skill', label: 'Stage a skill for next run', hint: 'Run panel', run: (...args: unknown[]) => { const name = String(args[0] || ''); if (name) stageSkillRef.current(name); } }),
      register({ id: 'run:loadAiscan', label: 'Load text into the .aiscan editor', hint: 'Run panel', run: (...args: unknown[]) => { const text = String(args[0] || ''); if (text) { editorRef.current?.setDoc(text); markDirty(); editorRef.current?.focus(); } } }),
    ];
    return () => { for (const u of un) u(); };
  }, [register, markDirty]);

  const stageSkill = useCallback((name: string, approxTokens = 0) => {
    if (!name) return;
    setOdSkills((prev) => (prev.some((s) => s.name === name) ? prev : [...prev, { name, approxTokens }]));
    toast(`Staged skill “${name}” for next run`, 'ok', 1800);
  }, [toast]);
  const stageSkillRef = useRef(stageSkill);
  stageSkillRef.current = stageSkill;

  const addOdFile = useCallback(async (path: string, startStr: string, endStr: string, approxTokens = 0): Promise<boolean> => {
    const cleanPath = String(path || '').trim();
    if (!cleanPath || cleanPath.startsWith('/') || cleanPath.includes('..')) {
      toast('Enter a valid relative project file path.', 'err');
      return false;
    }
    let sNum: number | undefined;
    let eNum: number | undefined;
    if (startStr.trim()) {
      sNum = Number(startStr);
      eNum = endStr.trim() ? Number(endStr) : sNum;
      if (!Number.isInteger(sNum) || sNum < 1 || !Number.isInteger(eNum) || eNum < sNum || eNum > 2000000) {
        toast('Line range must be valid positive integers with end >= start.', 'err');
        return false;
      }
    }
    if (odFiles.length >= MAX_OD_FILES) { toast(`Maximum ${MAX_OD_FILES} one-time files per run.`, 'err'); return false; }
    if (odFiles.some((f) => f.path === cleanPath && (f.start || null) === (sNum || null) && (f.end || null) === (eNum || null))) {
      toast('Already staged for this run', 'info', 1500);
      return true;
    }
    let tok = approxTokens;
    if (sNum || !tok) {
      try {
        const est = await estimateCadence(cleanPath, sNum, eNum);
        tok = est.approxTokens;
      } catch (cause) { errToast(cause); return false; }
    }
    setOdFiles((prev) => [...prev, { path: cleanPath, start: sNum, end: eNum, approxTokens: tok }]);
    return true;
  }, [odFiles, toast, errToast]);

  const addMemQuery = useCallback((q: string): boolean => {
    const v = q.trim();
    if (!v || v.length > 200) { toast('Enter a memory search query (1..200 chars).', 'err'); return false; }
    if (odMemQueries.length >= MAX_MEM_QUERIES) { toast(`At most ${MAX_MEM_QUERIES} memory queries per run.`, 'err'); return false; }
    if (!odMemQueries.includes(v)) setOdMemQueries((prev) => [...prev, v]);
    return true;
  }, [odMemQueries, toast]);

  const setFlag = useCallback((flag: string, on: boolean) => {
    setFlagState((prev) => {
      const next = { ...prev, [flag]: on };
      if (on) for (const other of EXCLUSIVE[flag] || []) next[other] = false;
      return next;
    });
    if (flag === '--tree' && on) setTreeToggle(false);
  }, []);
  const setTree = useCallback((on: boolean) => {
    setTreeToggle(on);
    if (on) setFlagState((prev) => ({ ...prev, '--no-tree': false }));
  }, []);

  const optCount = (packMode ? 1 : 0) + (treeToggle ? 1 : 0) + Object.values(flagState).filter(Boolean).length + (autoFix ? 1 : 0);
  const optSummary = useMemo(() => {
    const parts: string[] = [];
    if (packMode) parts.push(packMode);
    if (treeToggle) parts.push('tree');
    for (const [f, on] of Object.entries(flagState)) if (on) parts.push(f.replace(/^--/, ''));
    if (autoFix) parts.push('auto-fix');
    return parts.join(' · ');
  }, [packMode, treeToggle, flagState, autoFix]);

  const scrollKeepView = useCallback((el: HTMLElement | null) => {
    if (!el || window.innerWidth > 720) return;
    const area = el.closest('.run-scroll-area') as HTMLElement | null;
    const kv = area || (el.closest('.keep-view.is-active') as HTMLElement | null);
    if (kv) kv.scrollTo({ top: kv.scrollHeight, behavior: 'smooth' });
  }, []);

  const pasteClip = useCallback(async () => {
    const raw = await getText('Paste into .aiscan');
    if (raw == null) return;
    editorRef.current?.setDoc(stripAiscanFence(raw));
    markDirty();
    const dom = editorRef.current?.view?.dom;
    if (dom) dom.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [getText, markDirty]);

  const copyContextPack = useCallback(async (ts?: string) => {
    try {
      const cur = latestPackRef.current;
      let p: PackItem | undefined = cur && (!ts || cur.ts === ts) ? cur : undefined;
      if (!p) {
        const { packs } = await get<PacksResponse>('/api/packs');
        p = ts ? packs.find((x) => x.ts === ts) : packs[0];
        if (!ts && packs[0]) {
          latestPackRef.current = packs[0];
          setLatestPack(packs[0]);
        }
      }
      if (!p) { toast('No context pack to copy yet', 'info'); return; }
      const cap = getPasteLimit();
      const cached = getCachedPackText(p.ts, p.ext, p.parts, p.size);
      const full = cached !== null ? cached : await assemblePackText(p.ts, p.ext, p.parts, p.size);
      const chunks = splitPackCached(p.ts, p.ext, p.parts, full, cap, p.size);
      if (chunks.length > 1) {
        const first = chunks[0];
        const ok = await copyWithFallback(
          first.text,
          `Copied Part 1/${chunks.length} (${first.text.length.toLocaleString()} chars) — tap 2/${chunks.length} in Pack Actions for next part`,
        );
        if (ok) notifyPackPartCopied(p.ts, p.ext, 1, chunks.length);
        return;
      }
      const note = p.parts.length > 1 ? ` (all ${p.parts.length} parts combined)` : '';
      await copyWithFallback(full, `Context copied: ${fmtBytes(full.length)}, ~${Math.round(full.length / 4).toLocaleString()} tokens${note}`);
    } catch (cause) { errToast(cause); }
  }, [toast, errToast, copyWithFallback]);

  const waitRun = useCallback((id: number) => new Promise<RunDoneEvent>((res) => { waitersRef.current.set(id, res); }), []);

  const pasteAndRun = useCallback(async (opts: { copyBack?: boolean; openLog?: boolean } = {}) => {
    if (runningRef.current) { toast('A run is already in progress', 'info'); return; }
    const raw = await getText('Paste and run');
    if (raw == null) return;
    const text = stripAiscanFence(raw);
    if (!text.trim()) { toast('The clipboard is empty', 'info'); return; }
    editorRef.current?.setDoc(text);
    markDirty();
    const id = await startRun(false);
    if (id == null) return;
    if (opts.openLog) setLogModalOpen(true);
    if (opts.copyBack) {
      const d = await waitRun(id);
      if (!d.packs || !d.packs.length) {
        const st = await getRunStatus().catch(() => null);
        const lines = st?.lines ?? [];
        if (lines.length) { await copyWithFallback(lines.join('\n'), `No context pack, log copied (${lines.length} lines)`); return; }
        toast('The run produced no context pack and the log is empty', 'info', 4000);
        return;
      }
      await copyContextPack(d.packs[0]);
    }
  }, [getText, toast, markDirty, startRun, waitRun, copyContextPack]);

  const copyLog = useCallback(async () => {
    if (!logLines.length) { toast('The log is empty', 'info'); return; }
    await copyWithFallback(logLines.map((e) => e.text).join('\n'), `Log copied (${logLines.length} lines)`);
  }, [logLines, toast, copyWithFallback]);

  const openPreview = useCallback(async () => {
    const text = editorRef.current?.getDoc() || '';
    if (!text.trim()) { toast('Nothing to preview: paste an .aiscan first', 'info'); return; }
    try {
      const d = await post<PreviewResponse>('/api/aiscan/preview', { text });
      if (!d.items.length) { toast('No file, patch, shell or commit directives to preview', 'info'); return; }
      setPreview({
        items: d.items.map((it) => ({ ...it, enabled: PV_OK.has(it.status) })),
        counts: d.counts,
        auth: authorize,
      });
    } catch (cause) { errToast(cause); }
  }, [authorize, toast, errToast]);

  const applyPreview = useCallback((dry: boolean) => {
    if (!preview) return;
    if (!preview.items.some((it) => it.enabled)) { toast('Nothing selected', 'info'); return; }
    const text = editorRef.current?.getDoc() || '';
    const drop = preview.items.filter((it) => !it.enabled && it.start).map((it) => [it.start!, it.end!] as [number, number]);
    if (drop.length) {
      editorRef.current?.setDoc(removeSpans(text, drop));
      markDirty();
      toast(`${drop.length} directive(s) removed from the editor text`, 'info', 2500);
    }
    setAuthorize(preview.auth);
    setPreview(null);
    void handlersRef.current.run(dry);
  }, [preview, toast, markDirty]);

  const promptDoc = useCallback(async (mode: 'start' | 'continue') => {
    const label = mode === 'start' ? 'Start-project prompt' : 'Continue prompt';
    try {
      toast(`Generating the ${label.toLowerCase()}…`, 'info', 1500);
      const d = await post<HandoverResponse>('/api/handover', { mode });
      setHandover({ title: label, text: d.text, approxTokens: d.approxTokens, wrap: getPref('wrap.view', true) });
    } catch (cause) { errToast(cause); }
  }, [toast, errToast]);

  const loadLast = useCallback(async () => {
    try {
      const d = await get<{ exists: boolean; text: string }>('/api/aiscan/last');
      if (!d.exists) { toast('No previous .aiscan yet'); return; }
      editorRef.current?.setDoc(d.text);
      markDirty();
    } catch (cause) { errToast(cause); }
  }, [toast, errToast, markDirty]);

  const cancelRun = useCallback(async () => {
    try { await post('/api/run/cancel'); toast('Cancelling…'); } catch (cause) { errToast(cause); }
  }, [toast, errToast]);

  const startSkeleton = useCallback((f: FailureItem) => {
    if (!window.confirm(`Replace the editor with an amend skeleton for #${f.n}? The current .aiscan stays available as .aiscan.last.`)) return;
    editorRef.current?.setDoc(amendSkeleton(f));
    markDirty();
    editorRef.current?.focus();
  }, [markDirty]);

  const onResizerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    const startY = e.clientY;
    const startH = logHeight;
    const move = (ev: PointerEvent) => {
      const max = Math.round(window.innerHeight * 0.6);
      setLogHeight(Math.max(120, Math.min(max, startH + (startY - ev.clientY))));
    };
    const up = () => {
      setDragging(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setLogHeight((h) => { setPrefNum('run.logHeight', h); return h; });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }, [logHeight]);

  runShortcutRef.current = {
    active,
    bindings,
    dispatch: {
      'run.save': () => { if (!running) void saveAiscan(); },
      'run.start': () => { if (!running) void startRun(false); },
      'run.dry': () => { if (!running) void startRun(true); },
      'run.cancel': () => { if (running) void cancelRun(); },
      'run.preview': () => { if (!running) void openPreview(); },
      'run.paste': () => { if (!running) void pasteClip(); },
      'run.pasteRun': () => { if (!running) void pasteAndRun({}); },
      'run.pasteRunCopy': () => { if (!running) void pasteAndRun({ copyBack: true }); },
      'run.pasteRunLog': () => { if (!running) void pasteAndRun({ openLog: true }); },
      'run.clearEditor': () => { if (!running) { editorRef.current?.setDoc(''); markDirty(); } },
      'run.loadLast': () => { if (hasLast) void loadLast(); },
      'run.promptStart': () => { void promptDoc('start'); },
      'run.promptContinue': () => { void promptDoc('continue'); },
      'run.terminal': () => { setTermOpen((v) => !v); },
      'run.keyboard': () => { editorRef.current?.showKeyboard(); },
      'run.wrapEditor': () => { setWrapEditor((w) => { setPref('wrap.aiscan', !w); return !w; }); },
      'run.wrapLog': () => { setWrapLog((w) => { setPref('wrap.log', !w); return !w; }); },
      'run.copyLog': () => { void copyLog(); },
      'run.clearLog': () => { resetLog(); },
      'run.logFullscreen': () => { setLogModalOpen(true); },
      'run.addContext': () => { setPickerModal(true); },
      'run.clearContext': () => { if (totalStaged > 0) clearStaged(); },
      'run.restageLast': () => {
        if (totalStaged === 0 && lastOd) {
          setOdFiles(lastOd.files.map((x) => ({ ...x })));
          setOdSkills(lastOd.skills.map((x) => ({ ...x })));
          setOdSections(lastOd.sections.map((x) => ({ ...x })));
          setOdMemQueries([...lastOd.memQueries]);
          setOdGuide(lastOd.guide);
        }
      },
      'run.autoClear': () => { setOdAutoClear((v) => { setPref('od.autoClear', !v); return !v; }); },
      'run.cadence': () => { onOpenCadence?.(); },
      'run.authorize': () => { setAuthorize((v) => !v); },
      'run.options': () => { setOptionsModal(true); },
      'run.packView': () => { packActionsRef.current?.openView(); },
      'run.packCopy': () => { packActionsRef.current?.copyPart(); },
      'run.packCopyAll': () => { packActionsRef.current?.copyAll(); },
      'run.packDownload': () => { packActionsRef.current?.downloadTxt(); },
      'run.packShare': () => { packActionsRef.current?.shareTxt(); },
      'run.packBudget': () => { packActionsRef.current?.openBudget(); },
      'run.packZip': () => { packActionsRef.current?.downloadZip(); },
    },
  };

  const statusText = running ? 'running…' : dirty ? 'unsaved edits' : 'idle';

  return (
    <section className="view-pane run-pane" aria-labelledby="run-title">
      <h1 id="run-title" className="sr-only">Run</h1>
      <div className="run-toolbar">
        <button type="button" className="ib" disabled={running} aria-label="Paste" title={withShortcutTip('Paste the clipboard into the editor', bindings['run.paste'])} onClick={() => void pasteClip()}><Clipboard size={16} /></button>
        <button type="button" className="ib" disabled={!dirty || running} aria-label="Save" title={withShortcutTip('Save .aiscan', bindings['run.save'])} onClick={() => void saveAiscan()}><Save size={16} /></button>
        <button type="button" className="ib" disabled={!hasLast} aria-label="Load last" title={withShortcutTip('Load the previous .aiscan (.aiscan.last)', bindings['run.loadLast'])} onClick={() => void loadLast()}><History size={16} /></button>
        <button type="button" className="ib" aria-label="Start project prompt" title={withShortcutTip('Start-project prompt for a new AI chat', bindings['run.promptStart'])} onClick={() => void promptDoc('start')}><Rocket size={16} /></button>
        <button type="button" className="ib" aria-label="Continue prompt" title={withShortcutTip('Continue prompt for a fresh AI chat', bindings['run.promptContinue'])} onClick={() => void promptDoc('continue')}><RefreshCw size={16} /></button>
        <button type="button" className={`ib ${termOpen ? 'on' : ''}`} aria-label="Terminal" title={withShortcutTip('Toggle shell terminal', bindings['run.terminal'])} onClick={() => setTermOpen((v) => !v)}><Terminal size={16} /></button>
        <button type="button" className="ib" aria-label="Agent" title="Go to the Agent view (automation loop)" onClick={() => onOpenAgent?.()}><Bot size={16} /></button>
        <span className="spacer" />
        <button type="button" className="ib" aria-label="Show keyboard" title={withShortcutTip('Show the on-screen keyboard (if tapping the editor does not)', bindings['run.keyboard'])} onClick={() => editorRef.current?.showKeyboard()}><Keyboard size={16} /></button>
        <button type="button" className={`ib ${wrapEditor ? 'on' : ''}`} aria-label="Wrap long lines in the .aiscan editor" aria-pressed={wrapEditor} title={withShortcutTip('Wrap long lines in the .aiscan editor', bindings['run.wrapEditor'])} onClick={() => setWrapEditor((w) => { setPref('wrap.aiscan', !w); return !w; })}><WrapText size={16} /></button>
        <span className="chip run-status"><span className={`dot ${running ? 'run' : ''}`} />{statusText}</span>
      </div>

      <div className="run-workspace">
      <div className="run-split">
        <div className="run-scroll-area">
        <div className="run-main">
          <div className="editor-wrap">
            <CmEditor ref={editorRef} language="text" wrap={wrapEditor} placeholder="Paste the AI’s .aiscan here…" onChange={markDirty} onSave={() => void saveAiscan()} />
          </div>
          <div className="lint-col">
            <div className="lint-box" aria-label="Directive outline and lint">
              {lintErr && <div className="banner err">{lintErr}</div>}
              {!lint && !lintErr && <span className="muted">Lint appears here as you edit.</span>}
              {lint && lint.isAmend && (
                <>
                  <div className="row">
                    <span className="chip accent">amend file</span>
                    {!lint.hasLast && <span className="chip err">no .aiscan.last to amend</span>}
                    {lint.amendApplies === true && <span className="chip ok">applies cleanly</span>}
                  </div>
                  {(lint.errors || []).map((m, i) => <div key={i} className="banner err">{m}</div>)}
                  {lint.lastDirectives?.length ? <div className="muted">Last .aiscan has {lint.lastDirectives.length} numbered directive(s): use amend replace #N / drop #N.</div> : null}
                </>
              )}
              {lint && !lint.isAmend && (
                <>
                  <div className="row">
                    <span className="chip accent">{lint.directives.length} directive(s)</span>
                    {Object.entries(lint.counts || {}).filter(([, v]) => v).map(([k, v]) => <span key={k} className="chip">{v} {k}</span>)}
                    {lint.needsKey && <span className={`chip ${lint.hasConfirm ? 'ok' : 'warn'}`}>{lint.hasConfirm ? 'confirm line present' : 'needs confirm key'}</span>}
                  </div>
                  {lint.wouldAbort && (
                    <div className="banner err">
                      This run would ABORT: {lint.missingCount} scope path(s) don't exist (limit {lint.abortLimit}). Likely a broken heredoc opener or unclosed anchor. First: {lint.missingPaths.slice(0, 3).map((m) => m.path).join(' | ')}
                    </div>
                  )}
                  {!lint.wouldAbort && lint.missingCount > 0 && (
                    <div className="banner">{lint.missingCount} scope path(s) don't exist: {lint.missingPaths.slice(0, 4).map((m) => m.path).join(', ')}</div>
                  )}
                  {(lint.warnings || []).map((w, i) => <div key={i} className="banner">{w}</div>)}
                  {lint.needsKey && !authorize && <div className="muted">Tick “Authorize this run” to let key-gated directives execute.</div>}
                  {lint.directives.length > 0 && (
                    <div className="outline">
                      {lint.directives.map((x) => (
                        <button key={x.n} type="button" className="o" title={`lines ${x.start}-${x.end}`} onClick={() => editorRef.current?.gotoLine(x.start, x.end)}>
                          <span className="n">#{x.n}</span>
                          <span className="t">{x.verb} {x.target || x.head.slice(0, 60)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="run-log" style={{ height: logHeight }}>
          <div className="log-head">
            <strong className="small">Log</strong>
            <span className={`chip ${running ? 'accent' : ''}`}>{running ? 'Running…' : 'Idle'}</span>
            <span className="spacer" />
            <button type="button" className={`ib small ${wrapLog ? 'on' : ''}`} aria-label="Wrap long log lines" aria-pressed={wrapLog} title={withShortcutTip('Wrap long log lines', bindings['run.wrapLog'])} onClick={() => setWrapLog((w) => { setPref('wrap.log', !w); return !w; })}><WrapText size={16} /></button>
            <button type="button" className="ib small" aria-label="Copy log" title={withShortcutTip('Copy log', bindings['run.copyLog'])} onClick={() => void copyLog()}><Copy size={16} /></button>
            <button type="button" className="ib small" aria-label="Clear log" title={withShortcutTip('Clear log', bindings['run.clearLog'])} onClick={resetLog}><Trash2 size={16} /></button>
            <button type="button" className="ib small" aria-label="Open log full screen" title={withShortcutTip('Open log full screen', bindings['run.logFullscreen'])} onClick={() => setLogModalOpen(true)}><Maximize2 size={16} /></button>
          </div>
          <div ref={consoleRef} role="log" aria-live="polite" className={`console ${wrapLog ? '' : 'nowrap'}`} onScroll={(e) => updateNearBottom(e.currentTarget, nearBottomRef)}>
            {logLines.length ? logLines.map((l) => <div key={l.id} className={l.cls}>{l.text || ' '}</div>) : <span className="muted">Log output appears here when you run an .aiscan.</span>}
          </div>
          {fails.length > 0 && (
            <div className="fail-box" ref={failBoxRef}>
              <div className="row">
                <strong className="err-text">{fails.length} directive(s) failed</strong>
                <span className="spacer" />
                <button type="button" className="btn small primary" onClick={() => void copyWithFallback(fixRequestAll(fails), 'Unified fix request copied: paste it to the AI')}>Copy Unified Fix Request</button>
              </div>
              <span className="muted small">Do not resend the whole .aiscan: ask for an amend.</span>
              {fails.map((f, idx) => (
                <div key={idx} className="fail">
                  <div className="row">
                    {f.n != null && <span className="chip err">#{f.n}</span>}
                    {f.a ? <span className="muted">lines {f.a}-{f.b}</span> : null}
                    <span className="mono small" style={{ wordBreak: 'break-word' }}>{f.text.slice(0, 800)}</span>
                  </div>
                  {f.extra.length > 0 && <pre>{f.extra.join('\n')}</pre>}
                  <div className="row">
                    <button type="button" className="btn small ghost" onClick={() => void copyWithFallback(fixRequest(f), 'Fix request copied: paste it to the AI')}>Copy fix request</button>
                    {f.n != null && <button type="button" className="btn small ghost" onClick={() => startSkeleton(f)}>Start amend file</button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className={`resizer ${dragging ? 'drag' : ''}`} role="separator" aria-orientation="horizontal" aria-label="Resize log" onPointerDown={onResizerDown} />
        </div>
        {termOpen && <TerminalPane onClose={() => setTermOpen(false)} />}
      </div>
      </div>

      <div className="actionbar" aria-label="Run actions">
        <div className="od-bar">
          <button type="button" className="btn small" title={withShortcutTip('Add one-time context', bindings['run.addContext'])} onClick={() => setPickerModal(true)}><Plus size={16} />Add context</button>
          {totalStaged > 0
            ? <span className="chip ok">{totalStaged} staged{odTokens ? ` · ~${odTokens.toLocaleString()} tok` : ''}</span>
            : <span className="muted od-empty">No one-time context staged</span>}
          {totalStaged > 0 && <button type="button" className="btn small ghost" title={withShortcutTip('Clear staged context', bindings['run.clearContext'])} onClick={clearStaged}>Clear</button>}
          {totalStaged === 0 && lastOd && (
            <button type="button" className="btn small ghost" title={withShortcutTip('Re-stage last context', bindings['run.restageLast'])} onClick={() => { setOdFiles(lastOd.files.map((x) => ({ ...x }))); setOdSkills(lastOd.skills.map((x) => ({ ...x }))); setOdSections(lastOd.sections.map((x) => ({ ...x }))); setOdMemQueries([...lastOd.memQueries]); setOdGuide(lastOd.guide); }}>Re-stage last</button>
          )}
          <span className="spacer" />
          <label className="check" title={withShortcutTip('Clear staged items automatically after a run starts', bindings['run.autoClear'])}>
            <input type="checkbox" checked={odAutoClear} onChange={(e) => { setOdAutoClear(e.target.checked); setPref('od.autoClear', e.target.checked); }} />
            Auto-clear
          </label>
          {onOpenCadence && <button type="button" className="btn small ghost" title={withShortcutTip('Open Cadence settings', bindings['run.cadence'])} onClick={onOpenCadence}>Cadence…</button>}
        </div>
        {totalStaged > 0 && (
          <div className="od-chips">
            {odFiles.map((f, i) => (
              <span key={`f-${i}`} className="chip accent od-chip">
                <span className="muted">file</span>
                <span className="mono">{f.start ? `${f.path}:${f.start}-${f.end || f.start}` : f.path}</span>
                {f.approxTokens ? <span className="muted">~{f.approxTokens.toLocaleString()}t</span> : null}
                <button type="button" className="od-x" aria-label={`Remove ${f.path}`} onClick={() => setOdFiles((prev) => prev.filter((_, idx) => idx !== i))}>×</button>
              </span>
            ))}
            {odSkills.map((s, i) => (
              <span key={`s-${i}`} className="chip accent od-chip">
                <span className="muted">skill</span><span className="mono">{s.name}</span>
                <button type="button" className="od-x" aria-label={`Remove skill ${s.name}`} onClick={() => setOdSkills((prev) => prev.filter((_, idx) => idx !== i))}>×</button>
              </span>
            ))}
            {odSections.map((sec, i) => (
              <span key={`sec-${i}`} className="chip od-chip">
                <span className="muted">section</span><span>{sec.label || sec.id}</span>
                <button type="button" className="od-x" aria-label={`Remove section ${sec.id}`} onClick={() => setOdSections((prev) => prev.filter((_, idx) => idx !== i))}>×</button>
              </span>
            ))}
            {odMemQueries.map((q, i) => (
              <span key={`mq-${i}`} className="chip od-chip">
                <span className="muted">mem</span><span>{q}</span>
                <button type="button" className="od-x" aria-label={`Remove memory query ${q}`} onClick={() => setOdMemQueries((prev) => prev.filter((_, idx) => idx !== i))}>×</button>
              </span>
            ))}
            {odGuide && (
              <span className="chip warn od-chip">
                <span>guide:{odGuide}</span>
                <button type="button" className="od-x" aria-label="Remove guide override" onClick={() => setOdGuide('')}>×</button>
              </span>
            )}
          </div>
        )}
        <div className="ab-main">
          <div className="btn-group">
            {running ? (
              <>
                {/* Mobile (<=720px): Cancel replaces Run in the same slot — legacy .ib danger style */}
                <button type="button" className="ib danger !hidden max-[720px]:!inline-flex" aria-label="Cancel" title={withShortcutTip('Cancel the running job', bindings['run.cancel'])} onClick={() => void cancelRun()}><Square size={16} /></button>
                {/* Desktop (>720px): Run stays disabled with label */}
                <button type="button" className="btn primary max-[720px]:!hidden" disabled aria-label={withShortcutTip('Run', bindings['run.start'])} title={withShortcutTip('Run', bindings['run.start'])}><Play size={16} /><span className="lbl">Run</span></button>
              </>
            ) : (
              <button type="button" className="btn primary" onClick={() => void startRun(false)} title={withShortcutTip('Run', bindings['run.start'])}><Play size={16} /><span className="lbl">Run</span></button>
            )}
            <button type="button" className="ib" disabled={running} aria-label="Preview…" title={withShortcutTip('Preview: see what each directive would change before anything runs', bindings['run.preview'])} onClick={() => void openPreview()}><Eye size={16} /></button>
            <button type="button" className="ib" disabled={running} aria-label="Dry run" title={withShortcutTip('Dry run: no writes, no shell, diff preview only', bindings['run.dry'])} onClick={() => void startRun(true)}><FlaskConical size={16} /></button>
            {running && <button type="button" className="ib danger max-[720px]:!hidden" aria-label="Cancel" title={withShortcutTip('Cancel the running job', bindings['run.cancel'])} onClick={() => void cancelRun()}><Square size={16} /></button>}
          </div>
          <div className="btn-group" role="group" aria-label="Clipboard shortcuts">
            <button type="button" className="ib" disabled={running} aria-label="Paste" title={withShortcutTip('Paste into editor', bindings['run.paste'])} onClick={() => void pasteClip()}><Clipboard size={16} /></button>
            <button type="button" className="ib" disabled={running} aria-label="Clear editor" title={withShortcutTip('Clear editor', bindings['run.clearEditor'])} onClick={() => { editorRef.current?.setDoc(''); markDirty(); }}><Trash2 size={16} /></button>
            <button type="button" className="ib" disabled={running} aria-label="Paste and run" title={withShortcutTip('Paste the clipboard into .aiscan and run it', bindings['run.pasteRun'])} onClick={() => void pasteAndRun({})}><Clipboard size={16} /><Play size={16} /></button>
            <button type="button" className="ib" disabled={running} aria-label="Paste, run and copy context back" title={withShortcutTip('Paste, run, then copy the new context pack back to the clipboard', bindings['run.pasteRunCopy'])} onClick={() => void pasteAndRun({ copyBack: true })}><Clipboard size={16} /><Play size={16} /><Copy size={16} /></button>
            <button type="button" className="ib" disabled={running} aria-label="Paste, run and open the log full screen" title={withShortcutTip('Paste, run and watch the log in a full-screen dialog', bindings['run.pasteRunLog'])} onClick={() => void pasteAndRun({ openLog: true })}><Clipboard size={16} /><Play size={16} /><Maximize2 size={16} /></button>
          </div>
          <div className="packbox">
            {latestPack ? (
              <>
                <span className="pack-info">
                  <span className="mono">{fmtTs(latestPack.ts)}</span>
                  <span className="muted">{fmtBytes(latestPack.size)} · ~{latestPack.approxTokens.toLocaleString()} tok</span>
                </span>
                <PackActions pack={latestPack} actionRef={packActionsRef} />
              </>
            ) : <span className="muted small">No pack yet</span>}
          </div>
        </div>
        <div className="ab-opts">
          <label className="check" title={withShortcutTip('Pass the confirm key (server-side) so overwrite / patch / shell / commit directives run. The key never reaches the browser.', bindings['run.authorize'])}>
            <input id="run-auth" type="checkbox" checked={authorize} onChange={(e) => setAuthorize(e.target.checked)} />
            <span className="max-[720px]:hidden">Authorize this run</span>
            <span className="hidden max-[720px]:inline">Auth</span>
          </label>
          <button type="button" className={`ib ${optCount ? 'on' : ''}`} aria-label="Options" title={withShortcutTip(`Options${optCount ? ` (${optCount})` : ''}: pack mode, flags, usage guide override, auto-fix`, bindings['run.options'])} onClick={() => setOptionsModal(true)}>
            <Sliders size={16} />
            {optCount > 0 && <span className="opt-badge">{optCount}</span>}
          </button>
          <span id="run-pack-selects" className="pack-selects" />
          {optSummary && <span className="muted small opt-summary">{optSummary}</span>}
        </div>
      </div>

      {optionsModal && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Run options" onMouseDown={(e) => { if (e.target === e.currentTarget) setOptionsModal(false); }}>
          <div className="modal">
            <div className="modal-head">
              <strong>Run options</strong>
              <button type="button" className="ib" aria-label="Close" onClick={() => setOptionsModal(false)}><X size={16} /></button>
            </div>
            <div className="modal-body opt-grid">
              <label className="field">
                <span>Pack mode override</span>
                <Select
                  className="input"
                  value={packMode}
                  onChange={(value) => setPackMode(value)}
                  aria-label="Pack mode override"
                  options={[
                    { value: '', label: 'Mode: config' },
                    { value: 'lean', label: 'Mode: lean' },
                    { value: 'standard', label: 'Mode: standard' },
                    { value: 'full', label: 'Mode: full' },
                  ]}
                />
              </label>
              <div className="field">
                <span>Tree &amp; Context flags</span>
                <div className="row small">
                  <label className="check"><input type="checkbox" checked={treeToggle} onChange={(e) => setTree(e.target.checked)} />Tree (--tree)</label>
                  {OPTION_FLAGS.map(([f, label]) => (
                    <label key={f} className="check"><input type="checkbox" checked={Boolean(flagState[f])} onChange={(e) => setFlag(f, e.target.checked)} />{label}</label>
                  ))}
                </div>
              </div>
              <div className="field">
                <span>Automation</span>
                <label className="check">
                  <input type="checkbox" checked={autoFix} onChange={(e) => { setAutoFix(e.target.checked); setPref('autoFix', e.target.checked); }} />
                  Copy a fix request automatically on failure
                </label>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => { setPackMode(''); setTreeToggle(false); setFlagState({}); setAutoFix(false); setPref('autoFix', false); }}>Reset</button>
              <button type="button" className="btn primary" onClick={() => setOptionsModal(false)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Preview changes" onMouseDown={(e) => { if (e.target === e.currentTarget) setPreview(null); }}>
          <div className="modal wide">
            <div className="modal-head">
              <strong>Preview: {preview.items.length} directive(s)</strong>
              <button type="button" className="ib" aria-label="Close" onClick={() => setPreview(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="row" style={{ marginBottom: 8 }}>
                <span className="chip err">{preview.counts.error} error(s)</span>
                <span className="chip warn">{preview.counts.refused} refused</span>
                <span className="chip">{preview.counts.skip} skipped</span>
                <span className="spacer" />
                {(preview.counts.error > 0 || preview.counts.refused > 0) && (
                  <button type="button" className="btn small primary" onClick={() => {
                    const errs = preview.items.filter((i) => i.status === 'error' || i.status === 'refused');
                    void copyWithFallback(errs.map((e) => `#${e.n} ${e.verb} ${e.target}: ${e.detail}`).join('\n'), 'All errors copied');
                  }}>Copy All Errors</button>
                )}
                <span className="muted small">Nothing has been written. Untick a directive to drop it.</span>
              </div>
              {preview.items.some((i) => i.needsKey) && (
                <label className="check" style={{ margin: '6px 0' }}>
                  <input type="checkbox" checked={preview.auth} onChange={(e) => setPreview((p) => p ? { ...p, auth: e.target.checked } : p)} />
                  Authorize this run (key-gated directives need it)
                </label>
              )}
              <div style={{ display: 'grid', gap: 8 }}>
                {preview.items.map((it, idx) => {
                  const usable = PV_OK.has(it.status) || it.status === 'skip';
                  const tone = it.status === 'error' || it.status === 'refused' ? 'err' : it.status === 'skip' ? '' : 'ok';
                  return (
                    <div key={idx} className="pv-item">
                      <div className="pv-head">
                        <input type="checkbox" checked={it.enabled} disabled={!usable} onChange={(e) => {
                          const val = e.target.checked;
                          setPreview((p) => p ? { ...p, items: p.items.map((item, i) => i === idx ? { ...item, enabled: val } : item) } : p);
                        }} />
                        {it.n != null && <span className="chip">#{it.n}</span>}
                        <strong>{it.verb}</strong>
                        <span className={`chip ${tone}`}>{it.status}</span>
                        {it.needsKey && <span className="chip warn">needs key</span>}
                        <span className="spacer" />
                        {it.diff && <button type="button" className="btn small" onClick={() => setPreview((p) => p ? { ...p, items: p.items.map((item, i) => i === idx ? { ...item, showDiff: !item.showDiff } : item) } : p)}>Diff</button>}
                        {(it.status === 'error' || it.status === 'refused') && (
                          <button type="button" className="btn small ghost" onClick={() => void copyWithFallback(`Directive #${it.n} (${it.verb} ${it.target}) failed:\n${it.detail}`, 'Error copied')}>Copy</button>
                        )}
                      </div>
                      <div className="pv-target mono">{it.target}</div>
                      {(it.detail || it.reason) && <div className="pv-detail">{it.detail || it.reason}</div>}
                      {it.showDiff && it.diff && <DiffText text={it.diff} />}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setPreview(null)}>Cancel</button>
              <button type="button" className="btn" onClick={() => applyPreview(true)}>Dry run selected</button>
              <button type="button" className="btn primary" onClick={() => applyPreview(false)}>Apply selected</button>
            </div>
          </div>
        </div>
      )}

      {handover && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label={handover.title} onMouseDown={(e) => { if (e.target === e.currentTarget) setHandover(null); }}>
          <div className="modal wide tall">
            <div className="modal-head">
              <strong>{handover.title} (~{handover.approxTokens.toLocaleString()} tokens)</strong>
              <button type="button" className="ib" aria-label="Close" onClick={() => setHandover(null)}><X size={16} /></button>
            </div>
            <div className="modal-body prompt-view flex flex-col flex-1 min-h-0 overflow-hidden">
              <CmEditor className="flex-1 min-h-0" initialDoc={handover.text} readOnly language="markdown" wrap={handover.wrap} />
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" aria-label="Close" title="Close" onClick={() => setHandover(null)}><X size={16} /><span className="lbl">Close</span></button>
              <button type="button" className="btn" aria-label="Wrap" title="Toggle word wrap" onClick={() => setHandover((h) => { if (!h) return h; const wrap = !h.wrap; setPref('wrap.view', wrap); return { ...h, wrap }; })}><WrapText size={16} /><span className="lbl">Wrap</span></button>
              <button type="button" className="btn primary" aria-label="Copy" title="Copy the prompt to the clipboard" onClick={() => void copyWithFallback(handover.text, 'Copied: paste it into a fresh chat')}><Copy size={16} /><span className="lbl">Copy</span></button>
            </div>
          </div>
        </div>
      )}

      {logModalOpen && (
        <div className="modal-back full" role="dialog" aria-modal="true" aria-label="Run log">
          <div className="modal">
            <div className="modal-head">
              <strong>Run log ({logLines.length} lines)</strong>
              <button type="button" className="ib" aria-label="Close" onClick={() => setLogModalOpen(false)}><X size={16} /></button>
            </div>
            <div className="modal-body logdlg">
              <div ref={modalConsoleRef} role="log" aria-live="polite" className={`console ${wrapLog ? '' : 'nowrap'}`} onScroll={(e) => updateNearBottom(e.currentTarget, modalNearBottomRef)}>
                {logLines.map((l) => <div key={l.id} className={l.cls}>{l.text || ' '}</div>)}
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setLogModalOpen(false)}><X size={16} />Close</button>
              <button type="button" className="btn" onClick={() => setWrapLog((w) => { setPref('wrap.log', !w); return !w; })}><WrapText size={16} />Wrap</button>
              <button type="button" className="btn" onClick={() => void copyLog()}><Copy size={16} />Copy log</button>
              <button type="button" className="btn" onClick={() => void copyContextPack()}><FileText size={16} />Copy context</button>
              <button type="button" className="btn" onClick={resetLog}><Trash2 size={16} />Clear log</button>
              <button type="button" className="btn" onClick={() => void pasteAndRun({})}><Clipboard size={16} /><Play size={16} />Paste &amp; Run</button>
              <button type="button" className="btn primary" onClick={() => void pasteAndRun({ copyBack: true })}><Clipboard size={16} /><Play size={16} /><Send size={16} />Paste, run &amp; copy</button>
            </div>
          </div>
        </div>
      )}

      {pickerModal && (
        <ContextPickerModal
          onClose={() => setPickerModal(false)}
          stagedFiles={odFiles}
          stagedSkills={odSkills}
          stagedSections={odSections}
          stagedMemQueries={odMemQueries}
          stagedGuide={odGuide}
          totalStaged={totalStaged}
          odTokens={odTokens}
          onAddFile={addOdFile}
          onToggleSkill={(name, approxTokens) => setOdSkills((prev) => prev.some((s) => s.name === name) ? prev.filter((s) => s.name !== name) : [...prev, { name, approxTokens }])}
          onToggleSection={(sec) => setOdSections((prev) => prev.some((s) => s.id === sec.id) ? prev.filter((s) => s.id !== sec.id) : [...prev, sec])}
          onAddMemQuery={addMemQuery}
          onSetGuide={setOdGuide}
          onClearAll={clearStaged}
        />
      )}

      <LspModal isOpen={lspOpen} onClose={() => setLspOpen(false)} onOpenRename={() => { setLspOpen(false); setRenameOpen(true); }} />
      <RenameModal isOpen={renameOpen} onClose={() => setRenameOpen(false)} />
    </section>
  );
}


