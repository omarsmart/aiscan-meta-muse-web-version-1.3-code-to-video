// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Keyboard, RotateCcw, Search, X } from 'lucide-react';
import {
  CHORD_TIMEOUT_MS,
  DEFAULT_BINDINGS,
  eventToBinding,
  formatBinding,
  getShortcutLabel,
  normalizeBinding,
  SHORTCUT_DEFS,
  SHORTCUT_GROUPS,
  useShortcuts,
  type ShortcutDef,
  type ShortcutId,
} from '../lib/shortcuts';

export function ShortcutsModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { bindings, overrides, conflicts, setBinding, resetBinding, resetAll } = useShortcuts();
  const [query, setQuery] = useState('');
  const [recordingId, setRecordingId] = useState<ShortcutId | null>(null);
  const [pendingChord, setPendingChord] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ id: ShortcutId; kind: 'err' | 'warn'; text: string } | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const chordTimerRef = useRef<number | null>(null);

  const clearChordTimer = () => {
    if (chordTimerRef.current !== null) {
      window.clearTimeout(chordTimerRef.current);
      chordTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      clearChordTimer();
      setRecordingId(null);
      setPendingChord(null);
      setFeedback(null);
      setConfirmResetAll(false);
      return;
    }
    setQuery('');
    const t = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  useEffect(() => () => clearChordTimer(), []);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (recordingId) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') {
          clearChordTimer();
          setRecordingId(null);
          setPendingChord(null);
          return;
        }
        const raw = eventToBinding(event);
        if (!raw) return;

        if (pendingChord) {
          clearChordTimer();
          if (!raw.includes('+') && raw.length === 1) {
            const combo = `${pendingChord} ${raw.toLowerCase()}`;
            const res = setBinding(recordingId, combo);
            if (res.ok) {
              setFeedback(res.warning ? { id: recordingId, kind: 'warn', text: res.warning } : null);
              setRecordingId(null);
              setPendingChord(null);
            } else {
              setFeedback({ id: recordingId, kind: 'err', text: res.error || 'Invalid chord.' });
              setPendingChord(null);
            }
          } else {
            setFeedback({ id: recordingId, kind: 'err', text: 'Second key of a chord must be a single unmodified key.' });
            setPendingChord(null);
          }
          return;
        }

        const norm = normalizeBinding(raw);
        if (!norm.includes('+') && norm.length === 1 && /^[a-z0-9]$/i.test(norm)) {
          const first = norm.toLowerCase();
          setPendingChord(first);
          setFeedback(null);
          clearChordTimer();
          chordTimerRef.current = window.setTimeout(() => {
            setPendingChord(null);
            setFeedback({ id: recordingId, kind: 'err', text: 'Press two keys quickly for a chord (like g r), or add Ctrl/Cmd or Alt.' });
          }, CHORD_TIMEOUT_MS + 1000);
          return;
        }

        const res = setBinding(recordingId, norm);
        if (res.ok) {
          setFeedback(res.warning ? { id: recordingId, kind: 'warn', text: res.warning } : null);
          setRecordingId(null);
        } else {
          setFeedback({ id: recordingId, kind: 'err', text: res.error || 'Invalid shortcut.' });
        }
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isOpen, recordingId, pendingChord, setBinding, onClose]);

  const overrideCount = Object.keys(overrides).length;
  const conflictCount = useMemo(
    () => Object.values(conflicts).filter((list) => list.length > 0).length,
    [conflicts],
  );

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (d: ShortcutDef) => {
      if (!q) return true;
      const cur = formatBinding(bindings[d.id]).toLowerCase();
      return `${d.label} ${d.group} ${d.id} ${bindings[d.id]} ${cur}`.toLowerCase().includes(q);
    };
    return SHORTCUT_GROUPS.map((group) => ({
      group,
      items: SHORTCUT_DEFS.filter((d) => d.group === group && match(d)),
    })).filter((g) => g.items.length > 0);
  }, [query, bindings]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !recordingId) onClose();
      }}
    >
      <div className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Keyboard size={16} className="shrink-0 text-[var(--accent-strong)]" />
            <h2 className="text-sm font-semibold text-[var(--text)]">Keyboard Shortcuts</h2>
            {overrideCount > 0 && (
              <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-strong)]">
                {overrideCount} custom
              </span>
            )}
            {conflictCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] px-2 py-0.5 text-[11px] font-medium text-[var(--warn)]">
                <AlertTriangle size={11} />
                {conflictCount} conflict{conflictCount === 1 ? '' : 's'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
          >
            <X size={14} />
          </button>
        </div>

        <div className="shrink-0 border-b border-[var(--line)] px-4 py-2.5">
          <label className="relative block">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-[var(--muted)]" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter shortcuts by action, group, or key…"
              aria-label="Filter keyboard shortcuts"
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <p className="mt-1.5 text-[11px] text-[var(--muted)]">
            Click <strong>Record</strong> to assign a key combo (e.g. Ctrl+Alt+P) or two-key chord (e.g. g d). Changes save locally per device.
          </p>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--muted)]">No shortcuts match &ldquo;{query}&rdquo;.</div>
          ) : (
            grouped.map(({ group, items }) => (
              <section key={group} className="space-y-1.5">
                <h3 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">{group}</h3>
                <div className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                  {items.map((def) => {
                    const current = bindings[def.id];
                    const isCustom = Object.prototype.hasOwnProperty.call(overrides, def.id);
                    const isRecording = recordingId === def.id;
                    const rowConflicts = conflicts[def.id] || [];
                    const rowFeedback = feedback?.id === def.id ? feedback : null;
                    return (
                      <div key={def.id} className="flex flex-col gap-1.5 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-[var(--text)]">{def.label}</span>
                            {isCustom && (
                              <span className="rounded bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-strong)]">
                                custom
                              </span>
                            )}
                          </div>
                          {def.note && <div className="text-[10.5px] text-[var(--muted)]">{def.note}</div>}
                          {rowConflicts.length > 0 && (
                            <div className="mt-0.5 flex items-center gap-1 text-[10.5px] text-[var(--warn)]">
                              <AlertTriangle size={11} className="shrink-0" />
                              Conflicts with: {rowConflicts.map(getShortcutLabel).join(', ')}
                            </div>
                          )}
                          {rowFeedback && (
                            <div className={`mt-0.5 text-[10.5px] ${rowFeedback.kind === 'err' ? 'text-[var(--err)]' : 'text-[var(--warn)]'}`}>
                              {rowFeedback.text}
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          {isRecording ? (
                            <span className="rounded-md border border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-strong)]">
                              {pendingChord ? `${pendingChord} → next key…` : 'Press keys… (Esc)'}
                            </span>
                          ) : current ? (
                            <kbd className="rounded-md border border-[var(--line)] bg-[var(--surface-raised)] px-2 py-0.5 font-mono text-[11px] text-[var(--text)]">
                              {formatBinding(current)}
                            </kbd>
                          ) : (
                            <span className="px-1.5 text-[11px] text-[var(--muted)]">Unbound</span>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              clearChordTimer();
                              setPendingChord(null);
                              setFeedback(null);
                              setRecordingId(isRecording ? null : def.id);
                            }}
                            className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                              isRecording
                                ? 'border-[var(--accent)] text-[var(--accent-strong)]'
                                : 'border-[var(--line)] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]'
                            }`}
                          >
                            {isRecording ? 'Cancel' : 'Record'}
                          </button>

                          {current && !isRecording && (
                            <button
                              type="button"
                              title="Unbind this shortcut"
                              onClick={() => {
                                setBinding(def.id, '');
                                setFeedback(null);
                              }}
                              className="rounded-md border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                            >
                              Disable
                            </button>
                          )}

                          {isCustom && !isRecording && (
                            <button
                              type="button"
                              title={`Reset to default (${DEFAULT_BINDINGS[def.id] ? formatBinding(DEFAULT_BINDINGS[def.id]) : 'Unbound'})`}
                              aria-label={`Reset ${def.label} to default`}
                              onClick={() => {
                                resetBinding(def.id);
                                setFeedback(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-1.5 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                            >
                              <RotateCcw size={11} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}

          <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[11px] text-[var(--muted)]">
            Fixed dialog controls: <kbd className="rounded border border-[var(--line)] px-1 font-mono text-[10px]">↑/↓</kbd> navigate palette ·{' '}
            <kbd className="rounded border border-[var(--line)] px-1 font-mono text-[10px]">↵</kbd> run selected ·{' '}
            <kbd className="rounded border border-[var(--line)] px-1 font-mono text-[10px]">Esc</kbd> cancel recording / close modal.
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            {overrideCount > 0 && !confirmResetAll && (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
              >
                <RotateCcw size={12} />
                Reset all defaults
              </button>
            )}
            {confirmResetAll && (
              <>
                <span className="text-[11px] text-[var(--warn)]">Reset all {overrideCount} custom key(s)?</span>
                <button
                  type="button"
                  onClick={() => {
                    resetAll();
                    setConfirmResetAll(false);
                    setFeedback(null);
                  }}
                  className="rounded-lg bg-[var(--err)] px-2.5 py-1 text-xs font-semibold text-black hover:opacity-90"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetAll(false)}
                  className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] hover:bg-[var(--hover)]"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
