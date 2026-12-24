// @ts-nocheck
import { useMemo, useState } from 'react';
import { Check, Clipboard, Copy, Maximize2, Minimize2, WrapText, X } from 'lucide-react';
import { useClipboard } from '../lib/clipboard';

interface DiffViewerProps {
  diff: string;
  note?: string;
  title?: string;
  onClose?: () => void;
}

interface ParsedLine {
  text: string;
  type: 'meta' | 'hunk' | 'add' | 'del' | 'normal';
}

function parseDiff(raw: string): ParsedLine[] {
  if (!raw || !raw.trim()) return [];
  return raw.split('\n').map((line) => {
    if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index ')) {
      return { text: line, type: 'meta' };
    }
    if (line.startsWith('@@')) {
      return { text: line, type: 'hunk' };
    }
    if (line.startsWith('+')) {
      return { text: line, type: 'add' };
    }
    if (line.startsWith('-')) {
      return { text: line, type: 'del' };
    }
    return { text: line, type: 'normal' };
  });
}

export function DiffViewer({ diff, note }: { diff: string; note?: string }) {
  const [wrap, setWrap] = useState(true);
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => parseDiff(diff), [diff]);
  const { copyWithFallback } = useClipboard();

  const copyDiff = async () => {
    const ok = await copyWithFallback(diff, 'Diff copied to clipboard');
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2 text-[var(--muted)]">
        <span className="font-mono">{note || `${lines.length} lines`}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWrap((w) => !w)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              wrap ? 'bg-white/10 text-[var(--text)]' : 'hover:bg-white/5'
            }`}
          >
            <WrapText size={13} />
            {wrap ? 'Wrap' : 'No wrap'}
          </button>
          <button
            type="button"
            onClick={() => void copyDiff()}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2 py-1 hover:bg-white/10 hover:text-[var(--text)]"
          >
            {copied ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
            {copied ? 'Copied' : 'Copy diff'}
          </button>
        </div>
      </div>

      <pre
        className={`max-h-[65vh] overflow-auto p-3 font-mono text-[11px] leading-relaxed select-text ${
          wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre overflow-x-auto'
        }`}
      >
        {lines.length ? (
          lines.map((line, idx) => {
            const cls =
              line.type === 'meta'
                ? 'text-[var(--muted)] opacity-80'
                : line.type === 'hunk'
                  ? 'text-amber-300 font-semibold bg-amber-400/10 px-1 rounded'
                  : line.type === 'add'
                    ? 'text-emerald-300 bg-emerald-400/10 px-1 rounded'
                    : line.type === 'del'
                      ? 'text-pink-300 bg-pink-400/10 px-1 rounded'
                      : 'text-[var(--text)]';
            return (
              <div key={idx} className={cls}>
                {line.text || ' '}
              </div>
            );
          })
        ) : (
          <span className="text-[var(--muted)]">(no textual difference)</span>
        )}
      </pre>
    </div>
  );
}

export function DiffModal({ diff, note, title, onClose }: DiffViewerProps) {
  const [full, setFull] = useState(false);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Diff viewer'}
    >
      <div
        className={`flex flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl transition-all ${
          full ? 'fixed inset-4 w-auto max-w-none' : 'w-full max-w-4xl'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <strong className="truncate text-sm text-[var(--text)]">{title || 'Diff'}</strong>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFull((f) => !f)}
              className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
              aria-label={full ? 'Exit full screen' : 'Full screen'}
            >
              {full ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
              aria-label="Close diff"
            >
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="p-4 overflow-auto flex-1">
          <DiffViewer diff={diff} note={note} />
        </div>
      </div>
    </div>
  );
}
