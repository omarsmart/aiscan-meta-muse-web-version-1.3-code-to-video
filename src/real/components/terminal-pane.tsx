// @ts-nocheck
// Docked shell terminal. Port of legacy terminal.js against POST /api/terminal/exec
// ({command, timeout, cwd}); server clamps timeout 1..300s and confines to root.
import { useLayoutEffect, useRef, useState } from 'react';
import { Copy, Maximize2, Minimize2, Trash2, X } from 'lucide-react';
import { execTerminal } from '../lib/api';
import { useClipboard } from '../lib/clipboard';
import { Select } from './select';
import { useToast } from '../lib/toast';

interface OutLine { id: number; text: string; cls: string; }

export function TerminalPane({ onClose }: { onClose: () => void }) {
  const { copyWithFallback } = useClipboard();
  const { errToast } = useToast();
  const [lines, setLines] = useState<OutLine[]>([]);
  const [cmd, setCmd] = useState('');
  const [timeout, setTimeoutS] = useState(30);
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const idRef = useRef(0);
  const outRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const el = outRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, full]);

  const push = (text: string, cls = '') => {
    setLines((prev) => [...prev, { id: ++idRef.current, text, cls }]);
  };

  const run = async () => {
    const command = cmd.trim();
    if (!command || busy) return;
    setCmd('');
    push(`$ ${command}`, 'l-dim');
    setBusy(true);
    try {
      const r = await execTerminal(command, timeout, '');
      if (r.stdout) push(r.stdout);
      if (r.stderr) push(r.stderr, 'l-err');
      if (r.timeout) push(`[Command timed out after ${timeout}s]`, 'l-warn');
      else if (r.rc !== 0) push(`[Exited with code ${r.rc}]`, 'l-fail');
    } catch (cause) {
      errToast(cause);
      push(cause instanceof Error ? cause.message : String(cause), 'l-err');
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className={`term-pane ${full ? 'is-fullscreen' : ''}`}>
      <div className="term-head">
        <span className="mono small" style={{ color: 'var(--accent)' }}>Terminal</span>
        <span className="spacer" />
        <button type="button" className="ib small" aria-label="Copy" title="Copy output" onClick={() => void copyWithFallback(lines.map((l) => l.text).join('\n'), 'Terminal output copied')}><Copy size={13} /></button>
        <button type="button" className="ib small" aria-label="Clear" title="Clear output" onClick={() => setLines([])}><Trash2 size={13} /></button>
        <button type="button" className="ib small" aria-label="Fullscreen" title="Fullscreen" onClick={() => setFull((f) => !f)}>{full ? <Minimize2 size={13} /> : <Maximize2 size={13} />}</button>
        <button type="button" className="ib small" aria-label="Close" title="Close terminal" onClick={onClose}><X size={13} /></button>
      </div>
      <div ref={outRef} className="console term-out" role="log" aria-live="polite">
        {lines.length ? lines.map((l) => <div key={l.id} className={l.cls}>{l.text}</div>) : <span className="muted">Run shell commands in the project root. Output appears here.</span>}
      </div>
      <div className="term-input-row">
        <span className="mono small" style={{ padding: '0 10px', color: 'var(--accent)' }}>$</span>
        <input
          ref={inputRef}
          className="term-input mono"
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void run(); }}
          placeholder="Enter shell command…"
          aria-label="Shell command"
          autoComplete="off" autoCapitalize="off" spellCheck={false}
        />
        <Select className="term-timeout mono" aria-label="Command timeout" value={String(timeout)}
          onChange={(v) => setTimeoutS(Number(v))}
          options={[5, 15, 30, 60, 120, 300].map((v) => ({ value: String(v), label: `${v}s` }))} />
        <button type="button" className="btn primary small" disabled={busy} onClick={() => void run()}>{busy ? 'Running…' : 'Run'}</button>
      </div>
    </div>
  );
}
