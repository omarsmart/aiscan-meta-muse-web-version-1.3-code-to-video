// @ts-nocheck
import { useEffect, useState } from 'react';
import { Copy, Download, RefreshCw, Trash2, X } from 'lucide-react';
import { getLspLogs, getLspStatus, postLspAction, postLspRenamePreview, type LspFrame, type LspStatusResponse, type RenamePreviewResponse } from '../lib/api';
import { useClipboard } from '../lib/clipboard';

export function LspModal({ isOpen, onClose, onOpenRename }: { isOpen: boolean; onClose: () => void; onOpenRename: () => void }) {
  const [status, setStatus] = useState<LspStatusResponse | null>(null);
  const [activeLang, setActiveLang] = useState<string>('');
  const [logs, setLogs] = useState<LspFrame[]>([]);
  const [totalFrames, setTotalFrames] = useState(0);
  const [liveTail, setLiveTail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const { copyWithFallback } = useClipboard();

  const loadStatus = async () => {
    try {
      const res = await getLspStatus();
      setStatus(res);
      const all = Array.from(new Set([...(res.configured || []), ...Object.keys(res.languages || {})]));
      if (!activeLang || !all.includes(activeLang)) {
        setActiveLang(all[0] || '');
      }
    } catch {
      // quiet fail
    }
  };

  const loadLogs = async (lang: string) => {
    if (!lang) return;
    try {
      const res = await getLspLogs(lang, 500);
      setLogs(res.frames || []);
      setTotalFrames(res.total_frames || 0);
    } catch (e: any) {
      setMsg(e?.message || 'Could not load logs');
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && activeLang) {
      void loadLogs(activeLang);
    }
  }, [isOpen, activeLang]);

  // Visibility-aware live tail: 2s while visible, 5s while hidden (legacy parity).
  useEffect(() => {
    if (!isOpen || !liveTail || !activeLang) return;
    let timer = 0;
    const tick = () => {
      void loadLogs(activeLang);
      timer = window.setTimeout(tick, document.hidden ? 5000 : 2000);
    };
    timer = window.setTimeout(tick, 2000);
    const onVis = () => {
      if (!document.hidden) {
        window.clearTimeout(timer);
        timer = window.setTimeout(tick, 2000);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isOpen, liveTail, activeLang]);

  if (!isOpen) return null;

  const allLangs = Array.from(new Set([...(status?.configured || []), ...Object.keys(status?.languages || {})]));
  const currentSt = status?.languages?.[activeLang];

  const handleAction = async (action: 'restart' | 'clear') => {
    if (!activeLang) return;
    setLoading(true);
    try {
      await postLspAction(action, activeLang);
      await loadStatus();
      await loadLogs(activeLang);
    } catch (e: any) {
      setMsg(e?.message || `Failed to ${action}`);
    } finally {
      setLoading(false);
    }
  };

  const logsText = () => logs.map((f) => `[${new Date(f.ts * 1000).toISOString()}] ${f.direction === 'out' ? '->' : '<-'} ${JSON.stringify(f.payload)}`).join('\n');

  const copyLogs = async () => {
    await copyWithFallback(logsText(), 'LSP log copied');
  };

  const downloadLogs = () => {
    const blob = new Blob([logsText()], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aiscan-lsp-${activeLang}-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl">
        <header className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-[var(--text)]">LSP Servers</h2>
            <button
              type="button"
              onClick={() => { onClose(); onOpenRename(); }}
              className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]"
            >
              Rename
            </button>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]" aria-label="Close LSP servers">
            <X size={18} />
          </button>
        </header>
        <div className="flex flex-1 flex-col overflow-y-auto p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {allLangs.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setActiveLang(lang)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeLang === lang ? 'bg-[var(--accent)] text-black' : 'bg-white/5 text-[var(--muted)] hover:bg-white/10'
                }`}
              >
                {lang}
              </button>
            ))}
            {allLangs.length === 0 && (
              <span className="text-xs text-[var(--muted)]">No LSP servers configured. Add an entry to ai/.aiscan_lsp.json.</span>
            )}
          </div>
          {currentSt && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-xs">
              <div className="lsp-slot flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Status</span>
                <span className={currentSt.running ? 'font-semibold text-emerald-400' : 'font-semibold text-rose-400'}>
                  {currentSt.running ? 'ready' : 'crashed'}
                </span>
              </div>
              <div className="lsp-slot flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-[var(--muted)]">PID</span>
                <code className="text-[var(--text)]">{currentSt.pid ?? '—'}</code>
              </div>
              <div className="lsp-slot flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Uptime</span>
                <span className="text-[var(--text)]">{Math.floor(currentSt.uptime_seconds)}s</span>
              </div>
              <div className="lsp-slot flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Frames</span>
                <span className="text-[var(--text)]">{currentSt.frames}</span>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || !activeLang}
              onClick={() => handleAction('restart')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--text)] hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Restart
            </button>
            <button
              type="button"
              disabled={loading || !activeLang}
              onClick={() => handleAction('clear')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--text)] hover:bg-white/10 disabled:opacity-50"
            >
              <Trash2 size={14} />
              Clear logs
            </button>
            <span className="flex-1" />
            <button
              type="button"
              disabled={logs.length === 0}
              onClick={copyLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:bg-white/10 disabled:opacity-40"
              title="Copy logs"
              aria-label="Copy logs"
            >
              <Copy size={13} />
            </button>
            <button
              type="button"
              disabled={logs.length === 0}
              onClick={downloadLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:bg-white/10 disabled:opacity-40"
              title="Download logs"
              aria-label="Download logs"
            >
              <Download size={13} />
            </button>
          </div>
          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-black/40">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-2 text-xs text-[var(--muted)]">
              <span>{logs.length} of {totalFrames} frames</span>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={liveTail}
                  onChange={(e) => setLiveTail(e.target.checked)}
                  className="rounded"
                />
                Live tail (2s)
              </label>
            </div>
            <div className="flex-1 overflow-y-auto p-4 font-mono text-xs space-y-3">
              {logs.map((f, i) => (
                <div key={i} className="lsp-frame rounded border border-white/5 bg-white/5 p-2">
                  <div className="flex items-baseline gap-2 text-[10px] text-[var(--muted)] mb-1">
                    <span>[{new Date(f.ts * 1000).toLocaleTimeString()}]</span>
                    <span>{f.direction === 'out' ? '→' : '←'}</span>
                    <span className="font-semibold text-[var(--accent)]">{String((f.payload as any)?.method || '')}</span>
                  </div>
                  <pre className="overflow-x-auto whitespace-pre-wrap text-[var(--text)] opacity-90">
                    {JSON.stringify(f.payload, null, 2)}
                  </pre>
                </div>
              ))}
              {logs.length === 0 && <span className="text-[var(--muted)]">No logs recorded yet.</span>}
            </div>
          </div>
          {msg && <p className="text-xs text-rose-400">{msg}</p>}
        </div>
      </div>
    </div>
  );
}

export function RenameModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [fqn, setFqn] = useState('');
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<RenamePreviewResponse | null>(null);
  const [error, setError] = useState('');
  const { copyWithFallback } = useClipboard();

  if (!isOpen) return null;

  const handlePreview = async () => {
    if (!fqn.trim() || !newName.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await postLspRenamePreview(fqn.trim(), newName.trim());
      setPreview(res);
    } catch (e: any) {
      setError(e?.message || 'Preview failed');
    } finally {
      setLoading(false);
    }
  };

  const copyDirective = async () => {
    if (!fqn.trim() || !newName.trim()) return;
    await copyWithFallback(`rename ${fqn.trim()} -- ${newName.trim()}`, 'Directive copied. Paste into .aiscan and run.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-2xl">
        <header className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4">
          <h2 className="text-lg font-semibold text-[var(--text)]">Rename a symbol</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]" aria-label="Close rename">
            <X size={18} />
          </button>
        </header>
        <div className="flex flex-col space-y-4 overflow-y-auto p-6">
          <label className="flex flex-col gap-1.5 text-xs text-[var(--muted)]">
            Symbol FQN (from SYMBOL INDEX)
            <input
              type="text"
              value={fqn}
              onChange={(e) => setFqn(e.target.value)}
              placeholder="aiscan.analysis.build_symbol_index"
              className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-[var(--muted)]">
            New name
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="new_name"
              className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={loading || !fqn.trim() || !newName.trim()}
              onClick={handlePreview}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-50"
            >
              {loading ? 'Resolving…' : 'Preview'}
            </button>
            <button
              type="button"
              disabled={!fqn.trim() || !newName.trim()}
              onClick={copyDirective}
              className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs text-[var(--text)] hover:bg-white/10 disabled:opacity-50"
            >
              Copy directive
            </button>
          </div>
          {error && <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</div>}
          {preview && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-400">
                  Ready: {preview.edit_count} edit(s) across {preview.file_count} file(s)
                </span>
              </div>
              {preview.diffs?.map((d, i) => (
                <details key={i} className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 text-xs" open>
                  <summary className="cursor-pointer font-mono text-[var(--text)]">{d.path} ({d.edit_count} edit(s))</summary>
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] text-[var(--muted)]">{d.diff}</pre>
                </details>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
