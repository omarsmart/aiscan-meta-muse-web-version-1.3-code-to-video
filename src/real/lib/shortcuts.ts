// @ts-nocheck
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getPrefJson, setPrefJson } from './prefs';

export type ShortcutScope = 'global' | 'run' | 'git';
export type ShortcutGroup = 'Global' | 'Navigation' | 'Run' | 'Run: Log' | 'Run: Context & Options' | 'Run: Pack Tools' | 'Git';

export type ShortcutId =
  | 'global.palette'
  | 'global.rail'
  | 'global.shortcuts'
  | 'global.fullscreen'
  | 'nav.run'
  | 'nav.agent'
  | 'nav.files'
  | 'nav.search'
  | 'nav.memory'
  | 'nav.tasks'
  | 'nav.notes'
  | 'nav.reviews'
  | 'nav.library'
  | 'nav.history'
  | 'nav.git'
  | 'nav.packs'
  | 'nav.overview'
  | 'nav.settings'
  | 'nav.prev'
  | 'nav.next'
  | 'run.save'
  | 'run.start'
  | 'run.dry'
  | 'run.cancel'
  | 'run.preview'
  | 'run.paste'
  | 'run.pasteRun'
  | 'run.pasteRunCopy'
  | 'run.pasteRunLog'
  | 'run.clearEditor'
  | 'run.loadLast'
  | 'run.promptStart'
  | 'run.promptContinue'
  | 'run.terminal'
  | 'run.keyboard'
  | 'run.wrapEditor'
  | 'run.wrapLog'
  | 'run.copyLog'
  | 'run.clearLog'
  | 'run.logFullscreen'
  | 'run.addContext'
  | 'run.clearContext'
  | 'run.restageLast'
  | 'run.autoClear'
  | 'run.cadence'
  | 'run.authorize'
  | 'run.options'
  | 'run.packView'
  | 'run.packCopy'
  | 'run.packCopyAll'
  | 'run.packDownload'
  | 'run.packShare'
  | 'run.packBudget'
  | 'run.packZip'
  | 'git.pull'
  | 'git.push'
  | 'git.commit';

export interface ShortcutDef {
  id: ShortcutId;
  group: ShortcutGroup;
  scope: ShortcutScope;
  label: string;
  defaultKeys: string;
  note?: string;
}

export const PREF_KEYBINDINGS = 'keybindings.overrides';
export const CHORD_TIMEOUT_MS = 1200;

export const SHORTCUT_DEFS: readonly ShortcutDef[] = [
  { id: 'global.palette', group: 'Global', scope: 'global', label: 'Open command palette', defaultKeys: 'Mod+K' },
  { id: 'global.rail', group: 'Global', scope: 'global', label: 'Toggle navigation rail', defaultKeys: 'Mod+B' },
  { id: 'global.shortcuts', group: 'Global', scope: 'global', label: 'Keyboard shortcuts cheat sheet', defaultKeys: 'Mod+/', note: 'Also ? when not typing (while at default)' },
  { id: 'global.fullscreen', group: 'Global', scope: 'global', label: 'Toggle full screen', defaultKeys: '' },

  { id: 'nav.run', group: 'Navigation', scope: 'global', label: 'Go to Run', defaultKeys: 'g r' },
  { id: 'nav.agent', group: 'Navigation', scope: 'global', label: 'Go to Agent', defaultKeys: 'g a' },
  { id: 'nav.files', group: 'Navigation', scope: 'global', label: 'Go to Files', defaultKeys: 'g f' },
  { id: 'nav.search', group: 'Navigation', scope: 'global', label: 'Go to Search', defaultKeys: 'g s' },
  { id: 'nav.memory', group: 'Navigation', scope: 'global', label: 'Go to Memory', defaultKeys: 'g m' },
  { id: 'nav.tasks', group: 'Navigation', scope: 'global', label: 'Go to Tasks', defaultKeys: 'g t' },
  { id: 'nav.notes', group: 'Navigation', scope: 'global', label: 'Go to Notes', defaultKeys: 'g n' },
  { id: 'nav.reviews', group: 'Navigation', scope: 'global', label: 'Go to Reviews', defaultKeys: 'g v' },
  { id: 'nav.library', group: 'Navigation', scope: 'global', label: 'Go to Library', defaultKeys: 'g l' },
  { id: 'nav.history', group: 'Navigation', scope: 'global', label: 'Go to History', defaultKeys: 'g h' },
  { id: 'nav.git', group: 'Navigation', scope: 'global', label: 'Go to Git', defaultKeys: 'g g' },
  { id: 'nav.packs', group: 'Navigation', scope: 'global', label: 'Go to Packs', defaultKeys: 'g p' },
  { id: 'nav.overview', group: 'Navigation', scope: 'global', label: 'Go to Overview', defaultKeys: 'g o' },
  { id: 'nav.settings', group: 'Navigation', scope: 'global', label: 'Go to Settings', defaultKeys: 'g ,' },
  { id: 'nav.prev', group: 'Navigation', scope: 'global', label: 'Previous view', defaultKeys: 'Alt+[' },
  { id: 'nav.next', group: 'Navigation', scope: 'global', label: 'Next view', defaultKeys: 'Alt+]' },

  { id: 'run.save', group: 'Run', scope: 'run', label: 'Save .aiscan', defaultKeys: 'Mod+S' },
  { id: 'run.start', group: 'Run', scope: 'run', label: 'Run .aiscan', defaultKeys: 'Mod+Enter' },
  { id: 'run.dry', group: 'Run', scope: 'run', label: 'Dry run (diff preview only)', defaultKeys: 'Mod+Shift+Enter' },
  { id: 'run.cancel', group: 'Run', scope: 'run', label: 'Cancel running job', defaultKeys: 'Alt+X' },
  { id: 'run.preview', group: 'Run', scope: 'run', label: 'Preview changes', defaultKeys: 'Alt+P' },
  { id: 'run.paste', group: 'Run', scope: 'run', label: 'Paste clipboard into editor', defaultKeys: 'Alt+V' },
  { id: 'run.pasteRun', group: 'Run', scope: 'run', label: 'Paste and run', defaultKeys: 'Alt+R' },
  { id: 'run.pasteRunCopy', group: 'Run', scope: 'run', label: 'Paste, run and copy context back', defaultKeys: 'Alt+Shift+C' },
  { id: 'run.pasteRunLog', group: 'Run', scope: 'run', label: 'Paste, run and open log full screen', defaultKeys: 'Alt+Shift+L' },
  { id: 'run.clearEditor', group: 'Run', scope: 'run', label: 'Clear editor', defaultKeys: '' },
  { id: 'run.loadLast', group: 'Run', scope: 'run', label: 'Load last (.aiscan.last)', defaultKeys: 'Alt+L' },
  { id: 'run.promptStart', group: 'Run', scope: 'run', label: 'Start-project prompt', defaultKeys: '' },
  { id: 'run.promptContinue', group: 'Run', scope: 'run', label: 'Continue prompt', defaultKeys: '' },
  { id: 'run.terminal', group: 'Run', scope: 'run', label: 'Toggle shell terminal', defaultKeys: 'Mod+`' },
  { id: 'run.keyboard', group: 'Run', scope: 'run', label: 'Show on-screen keyboard', defaultKeys: '' },
  { id: 'run.wrapEditor', group: 'Run', scope: 'run', label: 'Toggle editor word wrap', defaultKeys: 'Alt+Z' },

  { id: 'run.wrapLog', group: 'Run: Log', scope: 'run', label: 'Toggle log word wrap', defaultKeys: 'Alt+Shift+Z' },
  { id: 'run.copyLog', group: 'Run: Log', scope: 'run', label: 'Copy log', defaultKeys: '' },
  { id: 'run.clearLog', group: 'Run: Log', scope: 'run', label: 'Clear log', defaultKeys: '' },
  { id: 'run.logFullscreen', group: 'Run: Log', scope: 'run', label: 'Open log full screen', defaultKeys: 'Alt+M' },

  { id: 'run.addContext', group: 'Run: Context & Options', scope: 'run', label: 'Add one-time context', defaultKeys: 'Alt+A' },
  { id: 'run.clearContext', group: 'Run: Context & Options', scope: 'run', label: 'Clear staged context', defaultKeys: '' },
  { id: 'run.restageLast', group: 'Run: Context & Options', scope: 'run', label: 'Re-stage last context', defaultKeys: 'Alt+Shift+A' },
  { id: 'run.autoClear', group: 'Run: Context & Options', scope: 'run', label: 'Toggle auto-clear staged context', defaultKeys: '' },
  { id: 'run.cadence', group: 'Run: Context & Options', scope: 'run', label: 'Open Cadence settings', defaultKeys: '' },
  { id: 'run.authorize', group: 'Run: Context & Options', scope: 'run', label: 'Toggle authorize this run', defaultKeys: 'Alt+U' },
  { id: 'run.options', group: 'Run: Context & Options', scope: 'run', label: 'Open Run options', defaultKeys: 'Alt+O' },

  { id: 'run.packView', group: 'Run: Pack Tools', scope: 'run', label: 'View latest pack', defaultKeys: '' },
  { id: 'run.packCopy', group: 'Run: Pack Tools', scope: 'run', label: 'Copy latest pack / active part', defaultKeys: 'Alt+C' },
  { id: 'run.packCopyAll', group: 'Run: Pack Tools', scope: 'run', label: 'Copy all pack parts', defaultKeys: '' },
  { id: 'run.packDownload', group: 'Run: Pack Tools', scope: 'run', label: 'Download pack file', defaultKeys: '' },
  { id: 'run.packShare', group: 'Run: Pack Tools', scope: 'run', label: 'Share pack file', defaultKeys: '' },
  { id: 'run.packBudget', group: 'Run: Pack Tools', scope: 'run', label: 'Open token budget', defaultKeys: 'Alt+B' },
  { id: 'run.packZip', group: 'Run: Pack Tools', scope: 'run', label: 'Download pack as zip', defaultKeys: '' },

  { id: 'git.pull', group: 'Git', scope: 'git', label: 'Pull from upstream', defaultKeys: 'Mod+Shift+L' },
  { id: 'git.push', group: 'Git', scope: 'git', label: 'Push to upstream', defaultKeys: 'Mod+Shift+P' },
  { id: 'git.commit', group: 'Git', scope: 'git', label: 'Commit staged changes (composer)', defaultKeys: 'Mod+Enter' },
];

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  'Global',
  'Navigation',
  'Run',
  'Run: Log',
  'Run: Context & Options',
  'Run: Pack Tools',
  'Git',
];

export const NAV_SHORTCUT_BY_VIEW: Record<string, ShortcutId> = {
  run: 'nav.run',
  agent: 'nav.agent',
  files: 'nav.files',
  search: 'nav.search',
  memory: 'nav.memory',
  tasks: 'nav.tasks',
  notes: 'nav.notes',
  reviews: 'nav.reviews',
  library: 'nav.library',
  history: 'nav.history',
  git: 'nav.git',
  packs: 'nav.packs',
  overview: 'nav.overview',
  settings: 'nav.settings',
};

export const VIEW_BY_NAV_SHORTCUT: Record<string, string> = Object.fromEntries(
  Object.entries(NAV_SHORTCUT_BY_VIEW).map(([view, id]) => [id, view]),
);

export const DEFAULT_BINDINGS: Record<ShortcutId, string> = Object.fromEntries(
  SHORTCUT_DEFS.map((d) => [d.id, d.defaultKeys]),
) as Record<ShortcutId, string>;

const DEF_BY_ID: Record<ShortcutId, ShortcutDef> = Object.fromEntries(
  SHORTCUT_DEFS.map((d) => [d.id, d]),
) as Record<ShortcutId, ShortcutDef>;

export const SHORTCUT_IDS: readonly ShortcutId[] = SHORTCUT_DEFS.map((d) => d.id);
export const RUN_SHORTCUT_IDS: readonly ShortcutId[] = SHORTCUT_DEFS.filter((d) => d.scope === 'run').map((d) => d.id);

const RESERVED_WARN = new Set([
  'mod+w',
  'mod+t',
  'mod+n',
  'mod+q',
  'mod+r',
  'mod+shift+p',
  'mod+shift+n',
  'mod+shift+t',
]);

const CODE_TOKEN_MAP: Record<string, string> = {
  Backquote: '`',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Minus: '-',
  Equal: '=',
  Space: 'Space',
  Enter: 'Enter',
  Escape: 'Escape',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
};

export type ShortcutOverrides = Partial<Record<ShortcutId, string>>;

export interface BindingValidation {
  ok: boolean;
  error?: string;
  warning?: string;
}

export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  const plat = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || '';
  return /mac/i.test(plat);
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if ((target as HTMLElement).isContentEditable) return true;
  if (target.closest('[contenteditable="true"], [role="textbox"], .cm-editor, .cm-content')) return true;
  return false;
}

export function isInCodeMirror(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('.cm-editor, .cm-content'));
}

export function hasOpenModal(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('[aria-modal="true"]'));
}

function normalizeKeyToken(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (low === ' ' || low === 'space' || low === 'spacebar') return 'Space';
  if (low === 'esc' || low === 'escape') return 'Escape';
  if (low === 'return' || low === 'enter') return 'Enter';
  if (low === 'arrowup' || low === 'up') return 'ArrowUp';
  if (low === 'arrowdown' || low === 'down') return 'ArrowDown';
  if (low === 'arrowleft' || low === 'left') return 'ArrowLeft';
  if (low === 'arrowright' || low === 'right') return 'ArrowRight';
  if (low === 'tab') return 'Tab';
  if (low === 'backspace') return 'Backspace';
  if (low === 'delete' || low === 'del') return 'Delete';
  if (/^f([1-9]|1[0-2])$/i.test(s)) return s.toUpperCase();
  if (s.length === 1) return /^[a-z]$/i.test(s) ? s.toUpperCase() : s;
  return s;
}

export function normalizeBinding(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const chord = trimmed.split(/\s+/);
  if (chord.length === 2 && !chord[0].includes('+') && !chord[1].includes('+')) {
    const a = normalizeKeyToken(chord[0]).toLowerCase();
    const b = normalizeKeyToken(chord[1]).toLowerCase();
    return a && b ? `${a} ${b}` : '';
  }
  const parts = trimmed.split('+').map((p) => p.trim()).filter(Boolean);
  let mod = false;
  let alt = false;
  let shift = false;
  let key = '';
  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'mod' || low === 'ctrl' || low === 'control' || low === 'cmd' || low === 'meta' || low === 'command') mod = true;
    else if (low === 'alt' || low === 'option' || low === 'opt') alt = true;
    else if (low === 'shift') shift = true;
    else key = normalizeKeyToken(part);
  }
  if (!key) return '';
  const out: string[] = [];
  if (mod) out.push('Mod');
  if (alt) out.push('Alt');
  if (shift) out.push('Shift');
  out.push(key);
  return out.join('+');
}

export function bindingKey(binding: string): string {
  return normalizeBinding(binding).toLowerCase();
}

export function parseChord(binding: string): [string, string] | null {
  const norm = normalizeBinding(binding);
  if (!norm || norm.includes('+')) return null;
  const parts = norm.split(' ');
  if (parts.length !== 2) return null;
  return [parts[0].toLowerCase(), parts[1].toLowerCase()];
}

export function validateBinding(raw: string): BindingValidation {
  const norm = normalizeBinding(raw);
  if (!raw.trim()) return { ok: true };
  if (!norm) return { ok: false, error: 'Press a valid key combination or two-key chord.' };
  const chord = parseChord(norm);
  if (chord) {
    const [a, b] = chord;
    if (a.length !== 1 || b.length !== 1) {
      return { ok: false, error: 'Chords must use two single keys (for example: g r).' };
    }
    return { ok: true };
  }
  const hasMod = norm.includes('Mod+') || norm.includes('Alt+');
  const key = norm.split('+').pop() || '';
  const isFn = /^F([1-9]|1[0-2])$/.test(key);
  if (!hasMod && !isFn && key !== '?') {
    return { ok: false, error: 'Use Ctrl/Cmd, Alt, a function key (F1–F12), ?, or a two-key chord (like g r).' };
  }
  const warn = RESERVED_WARN.has(norm.toLowerCase())
    ? 'Note: this combo may conflict with a browser shortcut.'
    : undefined;
  return { ok: true, warning: warn };
}

export function formatBinding(binding: string, mac = isMac()): string {
  const norm = normalizeBinding(binding);
  if (!norm) return '';
  if (parseChord(norm)) return norm;
  const parts = norm.split('+');
  const rendered = parts.map((p) => {
    if (p === 'Mod') return mac ? '⌘' : 'Ctrl';
    if (p === 'Alt') return mac ? '⌥' : 'Alt';
    if (p === 'Shift') return mac ? '⇧' : 'Shift';
    if (p === 'ArrowUp') return '↑';
    if (p === 'ArrowDown') return '↓';
    if (p === 'ArrowLeft') return '←';
    if (p === 'ArrowRight') return '→';
    if (p === 'Enter') return '↵';
    return p;
  });
  return mac ? rendered.join('') : rendered.join('+');
}

export function withShortcutTip(label: string, binding: string): string {
  const fmt = formatBinding(binding);
  return fmt ? `${label} (${fmt})` : label;
}

function eventCodeToken(event: KeyboardEvent): string {
  if (!event.code) return '';
  if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3);
  if (/^Digit[0-9]$/.test(event.code)) return event.code.slice(5);
  return CODE_TOKEN_MAP[event.code] || '';
}

function eventKeyToken(event: KeyboardEvent): string {
  if (event.altKey) {
    const fromCode = eventCodeToken(event);
    if (fromCode) return fromCode;
  }
  if (event.key === ' ') return 'Space';
  return normalizeKeyToken(event.key || '');
}

export function eventToBinding(event: KeyboardEvent): string | null {
  const k = event.key;
  if (k === 'Control' || k === 'Meta' || k === 'Shift' || k === 'Alt' || k === 'AltGraph') {
    return null;
  }
  const key = eventKeyToken(event);
  if (!key || key === 'Dead' || key === 'Unidentified') return null;
  const mod = event.metaKey || event.ctrlKey;
  const alt = event.altKey;
  const shift = event.shiftKey && !(key === '?' && !mod && !alt);
  const parts: string[] = [];
  if (mod) parts.push('Mod');
  if (alt) parts.push('Alt');
  if (shift) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

export function matchesBinding(event: KeyboardEvent, binding: string): boolean {
  const norm = normalizeBinding(binding);
  if (!norm || parseChord(norm)) return false;
  const parts = norm.split('+');
  const wantKey = (parts.pop() || '').toLowerCase();
  const wantMod = parts.includes('Mod');
  const wantAlt = parts.includes('Alt');
  const wantShift = parts.includes('Shift');

  const gotMod = event.metaKey || event.ctrlKey;
  if (gotMod !== wantMod || event.altKey !== wantAlt) return false;
  const isUnmodifiedSymbol = !wantMod && !wantAlt && !wantShift && wantKey.length === 1 && !/^[a-z0-9]$/i.test(wantKey);
  if (!isUnmodifiedSymbol && event.shiftKey !== wantShift) return false;

  const gotKey = eventKeyToken(event).toLowerCase();
  if (gotKey === wantKey) return true;
  if (event.key.toLowerCase() === wantKey) return true;
  if (wantAlt && eventCodeToken(event).toLowerCase() === wantKey) return true;
  return false;
}

export function matchesChordKey(event: KeyboardEvent, token: string): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey) return false;
  if (event.key.length !== 1) return false;
  return event.key.toLowerCase() === token.toLowerCase();
}

export function sanitizeOverrides(raw: unknown): ShortcutOverrides {
  if (!raw || typeof raw !== 'object') return {};
  const out: ShortcutOverrides = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(k in DEF_BY_ID) || typeof v !== 'string') continue;
    const norm = normalizeBinding(v);
    if (v.trim() === '' || validateBinding(norm).ok) {
      out[k as ShortcutId] = norm;
    }
  }
  return out;
}

export function resolveBindings(overrides: ShortcutOverrides): Record<ShortcutId, string> {
  const out = { ...DEFAULT_BINDINGS };
  for (const id of SHORTCUT_IDS) {
    if (Object.prototype.hasOwnProperty.call(overrides, id)) {
      const val = overrides[id];
      if (typeof val === 'string') out[id] = val;
    }
  }
  return out;
}

export function detectConflicts(bindings: Record<ShortcutId, string>): Record<ShortcutId, ShortcutId[]> {
  const out = {} as Record<ShortcutId, ShortcutId[]>;
  for (const id of SHORTCUT_IDS) out[id] = [];
  for (let i = 0; i < SHORTCUT_DEFS.length; i += 1) {
    const a = SHORTCUT_DEFS[i];
    const ka = bindingKey(bindings[a.id]);
    if (!ka) continue;
    for (let j = i + 1; j < SHORTCUT_DEFS.length; j += 1) {
      const b = SHORTCUT_DEFS[j];
      const kb = bindingKey(bindings[b.id]);
      if (!kb || ka !== kb) continue;
      if (a.scope === 'global' || b.scope === 'global' || a.scope === b.scope) {
        out[a.id].push(b.id);
        out[b.id].push(a.id);
      }
    }
  }
  return out;
}

export function loadShortcutOverrides(): ShortcutOverrides {
  return sanitizeOverrides(getPrefJson<unknown>(PREF_KEYBINDINGS, {}));
}

export function saveShortcutOverrides(overrides: ShortcutOverrides): void {
  setPrefJson(PREF_KEYBINDINGS, sanitizeOverrides(overrides));
}

export function getShortcutLabel(id: ShortcutId): string {
  return DEF_BY_ID[id]?.label || id;
}

export function dispatchShortcutEvent(id: ShortcutId): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('studio:shortcut', { detail: { id } }));
}

export function useShortcuts() {
  const [overrides, setOverrides] = useState<ShortcutOverrides>(() => loadShortcutOverrides());

  useEffect(() => {
    const reload = () => setOverrides(loadShortcutOverrides());
    const onPref = (ev: Event) => {
      const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === PREF_KEYBINDINGS) reload();
    };
    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || ev.key.endsWith(PREF_KEYBINDINGS)) reload();
    };
    window.addEventListener('studio:pref', onPref as EventListener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('studio:pref', onPref as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const bindings = useMemo(() => resolveBindings(overrides), [overrides]);
  const conflicts = useMemo(() => detectConflicts(bindings), [bindings]);

  const setBinding = useCallback((id: ShortcutId, raw: string): BindingValidation => {
    const norm = normalizeBinding(raw);
    const check = validateBinding(norm);
    if (!check.ok) return check;
    const next: ShortcutOverrides = { ...loadShortcutOverrides() };
    if (norm === DEFAULT_BINDINGS[id]) delete next[id];
    else next[id] = norm;
    saveShortcutOverrides(next);
    setOverrides(next);
    return check;
  }, []);

  const resetBinding = useCallback((id: ShortcutId) => {
    const next: ShortcutOverrides = { ...loadShortcutOverrides() };
    delete next[id];
    saveShortcutOverrides(next);
    setOverrides(next);
  }, []);

  const resetAll = useCallback(() => {
    saveShortcutOverrides({});
    setOverrides({});
  }, []);

  return { bindings, overrides, conflicts, setBinding, resetBinding, resetAll };
}
