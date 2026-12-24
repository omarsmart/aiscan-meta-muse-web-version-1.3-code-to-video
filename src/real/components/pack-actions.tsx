// @ts-nocheck
// Compact pack tool group: part picker, view, copy, copy-all, token budget, zip.
// Port of legacy packs.js packActions + showBudget.
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3, Check, Copy, Download, Eye, FileText, Share2, X } from 'lucide-react';
import { getPackBreakdown, type PackBreakdown } from '../lib/api';
import { useClipboard } from '../lib/clipboard';
import { useToast } from '../lib/toast';
import { getPref, setPref } from '../lib/prefs';
import {
  assemblePackText,
  canSharePackFiles,
  downloadPackFile,
  fetchPackPartCached,
  formatCharCap,
  getCachedPackText,
  getCachedPartText,
  getCachedSplitPack,
  notifyPackPartCopied,
  onPackPartCopied,
  PASTE_LIMIT_PRESETS,
  PREFETCH_MAX_BYTES,
  prefetchPack,
  sharePackFile,
  splitPackCached,
  usePasteLimit,
  type PasteChunk,
} from '../lib/pack-chunker';
import { CmEditor } from './cm-editor';
import { Select } from './select';

export interface PackLike { ts: string; ext: 'txt' | 'json'; size: number; approxTokens: number; parts: Array<{ part: number; name: string }>; }

export interface PackActionsHandle {
  openView: () => void;
  copyPart: () => void;
  copyAll: () => void;
  downloadTxt: () => void;
  shareTxt: () => void;
  openBudget: () => void;
  downloadZip: () => void;
}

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

function BudgetRow({ name, tokens, pct, warn }: { name: string; tokens: number; pct: number; warn?: boolean }) {
  return (
    <div className="budget-row">
      <span className="name" title={name}>{name}</span>
      <div className={`bar ${warn ? 'warn' : ''}`}><i style={{ width: `${Math.max(1, Math.min(100, pct))}%` }} /></div>
      <span className="muted">{tokens.toLocaleString()} tok · {pct}%</span>
    </div>
  );
}

export function PackActions({ pack, actionRef }: { pack: PackLike; actionRef?: MutableRefObject<PackActionsHandle | null> }) {
  const { copyWithFallback } = useClipboard();
  const { toast, errToast } = useToast();
  const [portalHost, setPortalHost] = useState<Element | null>(null);
  useEffect(() => {
    setPortalHost(document.getElementById('run-pack-selects'));
  }, []);
  const [pasteLimit, setPasteLimit] = usePasteLimit();
  const [part, setPart] = useState(1);
  const [copiedParts, setCopiedParts] = useState<number[]>([]);
  const [chunks, setChunks] = useState<PasteChunk[] | null>(null);
  const [customCapOpen, setCustomCapOpen] = useState(false);
  const [customCapInput, setCustomCapInput] = useState('');
  const [view, setView] = useState<{ text: string; wrap: boolean } | null>(null);
  const [budget, setBudget] = useState<PackBreakdown | null>(null);
  const rawCacheRef = useRef<{ key: string; text: string } | null>(null);
  const zipLinkRef = useRef<HTMLAnchorElement | null>(null);
  const shareSupported = useMemo(() => canSharePackFiles(), []);

  useEffect(() => {
    setPart(1);
    setCopiedParts([]);
    const preSplit = pasteLimit > 0
      ? getCachedSplitPack(pack.ts, pack.ext, pack.parts, pasteLimit, pack.size)
      : null;
    setChunks(preSplit);
    let cancelled = false;
    prefetchPack(pack, pasteLimit);
    if (pasteLimit > 0 && !preSplit && pack.size <= PREFETCH_MAX_BYTES) {
      void assemblePackText(pack.ts, pack.ext, pack.parts, pack.size)
        .then((full) => {
          if (cancelled) return;
          setChunks(splitPackCached(pack.ts, pack.ext, pack.parts, full, pasteLimit, pack.size));
        })
        .catch(() => {});
    }
    return () => { cancelled = true; };
  }, [pack.ts, pack.ext, pack.size, pack.parts, pasteLimit]);

  useEffect(() => onPackPartCopied((d) => {
    if (d.ts !== pack.ts || d.ext !== pack.ext) return;
    setCopiedParts((prev) => (prev.includes(d.part) ? prev : [...prev, d.part]));
    setPart(d.part < d.total ? d.part + 1 : 1);
  }), [pack.ts, pack.ext]);

  const loadFullText = useCallback(async (): Promise<string> => {
    const key = `${pack.ts}.${pack.ext}.${pack.size}`;
    if (rawCacheRef.current?.key === key) return rawCacheRef.current.text;
    const text = await assemblePackText(pack.ts, pack.ext, pack.parts, pack.size);
    rawCacheRef.current = { key, text };
    return text;
  }, [pack.ts, pack.ext, pack.size, pack.parts]);

  const ensureChunks = useCallback(async (): Promise<PasteChunk[]> => {
    if (chunks) return chunks;
    const cached = getCachedSplitPack(pack.ts, pack.ext, pack.parts, pasteLimit, pack.size);
    if (cached) {
      setChunks(cached);
      return cached;
    }
    const full = await loadFullText();
    const split = splitPackCached(pack.ts, pack.ext, pack.parts, full, pasteLimit, pack.size);
    setChunks(split);
    return split;
  }, [chunks, loadFullText, pack.ts, pack.ext, pack.parts, pack.size, pasteLimit]);

  const openView = async () => {
    try {
      if (pasteLimit > 0) {
        const list = await ensureChunks();
        const idx = Math.max(0, Math.min(list.length - 1, part - 1));
        setView({ text: list[idx].text, wrap: getPref('wrap.view', true) });
      } else {
        const text = await fetchPackPartCached(pack.ts, pack.ext, Math.min(part, pack.parts.length), pack.size);
        setView({ text, wrap: getPref('wrap.view', true) });
      }
    } catch (cause) { errToast(cause); }
  };

  const copyPart = async () => {
    try {
      if (pasteLimit > 0) {
        let list = chunks ?? getCachedSplitPack(pack.ts, pack.ext, pack.parts, pasteLimit, pack.size);
        if (!list) {
          const cachedFull = getCachedPackText(pack.ts, pack.ext, pack.parts, pack.size);
          if (cachedFull !== null) {
            list = splitPackCached(pack.ts, pack.ext, pack.parts, cachedFull, pasteLimit, pack.size);
            setChunks(list);
          } else {
            list = await ensureChunks();
          }
        }
        const idx = Math.max(0, Math.min(list.length - 1, part - 1));
        const active = list[idx];
        const label = list.length > 1
          ? `Copied part ${active.part}/${list.length}${active.part === list.length ? ' (Final)' : ''} · ${active.text.length.toLocaleString()} chars`
          : `Copied ${fmtBytes(active.text.length)} (~${active.approxTokens.toLocaleString()} tokens)`;
        const ok = await copyWithFallback(active.text, label);
        if (ok) {
          notifyPackPartCopied(pack.ts, pack.ext, active.part, list.length);
        }
        return;
      }
      const pNum = Math.min(part, pack.parts.length);
      const cachedPart = getCachedPartText(pack.ts, pack.ext, pNum, pack.size)
        ?? (pack.parts.length === 1 ? getCachedPackText(pack.ts, pack.ext, pack.parts, pack.size) : null);
      const text = cachedPart !== null
        ? cachedPart
        : await fetchPackPartCached(pack.ts, pack.ext, pNum, pack.size);
      const ok = await copyWithFallback(text, `Copied ${fmtBytes(text.length)} (~${Math.round(text.length / 4).toLocaleString()} tokens)`);
      if (ok && pack.parts.length > 1) {
        notifyPackPartCopied(pack.ts, pack.ext, pNum, pack.parts.length);
      }
    } catch (cause) { errToast(cause); }
  };

  const copyAll = async () => {
    try {
      const full = await loadFullText();
      await copyWithFallback(full, `Copied all ${pack.parts.length} parts (${fmtBytes(full.length)})`);
    } catch (cause) { errToast(cause); }
  };

  const downloadTxt = async () => {
    try {
      const full = await loadFullText();
      const name = downloadPackFile(pack.ts, pack.ext, full);
      toast(`Downloaded ${name}`, 'ok', 2200);
    } catch (cause) { errToast(cause); }
  };

  const shareTxt = async () => {
    try {
      const full = await loadFullText();
      const res = await sharePackFile(pack.ts, pack.ext, full);
      if (res === 'unsupported') toast('Direct file share requires HTTPS or localhost', 'info', 3000);
    } catch (cause) { errToast(cause); }
  };

  const openBudget = async () => {
    try { setBudget(await getPackBreakdown(pack.ts, pack.ext)); } catch (cause) { errToast(cause); }
  };

  useEffect(() => {
    if (!actionRef) return;
    actionRef.current = {
      openView: () => { void openView(); },
      copyPart: () => { void copyPart(); },
      copyAll: () => { if (pack.parts.length > 1 && pasteLimit === 0) void copyAll(); },
      downloadTxt: () => { void downloadTxt(); },
      shareTxt: () => { if (shareSupported) void shareTxt(); },
      openBudget: () => { void openBudget(); },
      downloadZip: () => { zipLinkRef.current?.click(); },
    };
    return () => { actionRef.current = null; };
  });

  const totalParts = chunks ? chunks.length : (pasteLimit > 0 ? Math.max(1, Math.ceil(pack.size / Math.max(200, pasteLimit - 470))) : pack.parts.length);
  const showStepper = totalParts > 1;
  const activePart = Math.max(1, Math.min(totalParts, part));
  const allCopied = showStepper && copiedParts.length >= totalParts;
  const isCustomPreset = pasteLimit > 0 && !PASTE_LIMIT_PRESETS.some((p) => p.value === pasteLimit);

  const selectsJsx = (
    <>
      <Select
        className="input part-sel"
        aria-label="Paste char limit"
        value={isCustomPreset ? 'custom_val' : String(pasteLimit)}
        onChange={(val) => {
          if (val === 'custom') {
            setCustomCapInput(String(pasteLimit || 30000));
            setCustomCapOpen(true);
            return;
          }
          if (val === 'custom_val') return;
          setPasteLimit(Number(val));
        }}
        options={[
          ...PASTE_LIMIT_PRESETS.map((p) => ({ value: String(p.value), label: `Cap: ${p.label}` })),
          ...(isCustomPreset ? [{ value: 'custom_val', label: `Cap: ${formatCharCap(pasteLimit)}` }] : []),
          { value: 'custom', label: 'Custom…' },
        ]}
      />
      {showStepper && (
        <Select
          className="input part-sel"
          aria-label="Pack part"
          value={String(activePart)}
          onChange={(val) => setPart(Number(val))}
          options={Array.from({ length: totalParts }, (_, i) => i + 1).map((n) => ({
            value: String(n),
            label: `part ${n}/${totalParts}${n === totalParts ? ' (Final)' : ''}${copiedParts.includes(n) ? ' ✓' : ''}`,
          }))}
        />
      )}
    </>
  );

  return (
    <span className="btn-group pack-tools">
      {portalHost ? createPortal(selectsJsx, portalHost) : selectsJsx}
      <button type="button" className="ib small" aria-label="View pack" title="View pack" onClick={() => void openView()}><Eye size={14} /></button>
      <button
        type="button"
        className={showStepper ? 'btn small primary' : 'ib small on'}
        aria-label={showStepper ? `Copy part ${activePart} of ${totalParts}` : 'Copy pack to clipboard'}
        title={showStepper ? `Copy part ${activePart}/${totalParts}${activePart === totalParts ? ' (Final)' : ''}` : 'Copy pack to clipboard'}
        onClick={() => void copyPart()}
      >
        {allCopied ? <Check size={14} /> : <Copy size={14} />}
        {showStepper && <span>{activePart}/{totalParts}</span>}
      </button>
      {pack.parts.length > 1 && pasteLimit === 0 && (
        <button type="button" className="btn small" title={`Copy all ${pack.parts.length} parts combined`} onClick={() => void copyAll()}>Copy all ({pack.parts.length})</button>
      )}
      <button type="button" className="ib small" aria-label="Download pack file" title={`Download as .${pack.ext} (ready for AI upload)`} onClick={() => void downloadTxt()}><FileText size={14} /></button>
      {shareSupported && (
        <button type="button" className="ib small" aria-label="Share pack file" title="Share file directly (Android / Share Sheet)" onClick={() => void shareTxt()}><Share2 size={14} /></button>
      )}
      <button type="button" className="ib small" aria-label="Token budget" title="Where the tokens go" onClick={() => void openBudget()}><BarChart3 size={14} /></button>
      <a ref={zipLinkRef} className="ib small" href={`/api/packs/${pack.ts}/zip?ext=${pack.ext}`} download="" aria-label="Download as zip" title="Download as zip"><Download size={14} /></a>

      {customCapOpen && (
        <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setCustomCapOpen(false); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Custom paste char limit">
            <div className="modal-head">
              <strong>Custom paste character limit</strong>
              <button type="button" className="ib" aria-label="Close" onClick={() => setCustomCapOpen(false)}><X size={15} /></button>
            </div>
            <div className="modal-body opt-grid">
              <label className="field">
                <span>Max characters per pasted chunk (min 1,000; 0 = No cap)</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  className="input"
                  value={customCapInput}
                  onChange={(e) => setCustomCapInput(e.target.value)}
                />
              </label>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setCustomCapOpen(false)}>Cancel</button>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  const n = Number(customCapInput);
                  if (!Number.isFinite(n) || (n !== 0 && n < 1000)) {
                    toast('Enter 0 (No cap) or at least 1000 characters', 'err');
                    return;
                  }
                  setPasteLimit(n);
                  setCustomCapOpen(false);
                }}
              >
                Save limit
              </button>
            </div>
          </div>
        </div>
      )}

      {view && (
        <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setView(null); }}>
          <div className="modal wide tall" role="dialog" aria-modal="true" aria-label={`Pack ${fmtTs(pack.ts)}`}>
            <div className="modal-head">
              <strong>Pack {fmtTs(pack.ts)} ({fmtBytes(view.text.length)})</strong>
              <button type="button" className="ib" aria-label="Close" onClick={() => setView(null)}><X size={15} /></button>
            </div>
            <div className="modal-body prompt-view flex flex-col flex-1 min-h-0 overflow-hidden">
              <CmEditor className="flex-1 min-h-0" initialDoc={view.text} readOnly language={pack.ext === 'json' ? 'json' : 'markdown'} wrap={view.wrap} />
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setView(null)}>Close</button>
              <button type="button" className="btn" onClick={() => setView((v) => { if (!v) return v; const wrap = !v.wrap; setPref('wrap.view', wrap); return { ...v, wrap }; })}>Wrap</button>
            </div>
          </div>
        </div>
      )}

      {budget && (
        <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setBudget(null); }}>
          <div className="modal wide" role="dialog" aria-modal="true" aria-label="Pack budget">
            <div className="modal-head">
              <strong>Pack budget: ~{budget.totalTokens.toLocaleString()} tokens</strong>
              <button type="button" className="ib" aria-label="Close" onClick={() => setBudget(null)}><X size={15} /></button>
            </div>
            <div className="modal-body">
              {budget.signalPct != null && budget.overheadPct != null && (
                <div className="card" style={{ marginBottom: 12 }}>
                  <div className="row" style={{ marginBottom: 6 }}>
                    <strong>Signal vs Overhead</strong>
                    <span className={`chip ${budget.signalPct >= 50 ? 'ok' : 'warn'}`}>Signal {budget.signalPct}%</span>
                    <span className={`chip ${budget.overheadPct > 50 ? 'warn' : ''}`}>Overhead {budget.overheadPct}%</span>
                  </div>
                  <BudgetRow name="Signal (files, outlines, diffs, greps, trees)" tokens={budget.signalTokens || 0} pct={budget.signalPct} />
                  <BudgetRow name="Overhead (guide, rules, memory, logs)" tokens={budget.overheadTokens || 0} pct={budget.overheadPct} warn={budget.overheadPct > 50} />
                </div>
              )}
              <h4>By section</h4>
              {budget.sections.map((s) => (
                <BudgetRow key={s.name} name={s.kind === 'overhead' ? `${s.name} (overhead)` : s.name} tokens={s.tokens} pct={s.pct} warn={s.pct > 40} />
              ))}
              {budget.files.length > 0 && (
                <>
                  <h4 style={{ marginTop: 14 }}>Largest files (top {Math.min(budget.files.length, 40)})</h4>
                  {budget.files.slice(0, 40).map((f) => <BudgetRow key={f.path} name={f.path} tokens={f.tokens} pct={f.pct} warn={f.pct > 15} />)}
                </>
              )}
              <p className="muted small" style={{ marginTop: 12 }}>
                To shrink overhead or files: use pack.mode=lean, line ranges (path:start-end), on-demand loaders (outline, load, help), or --just-files.
              </p>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn primary" onClick={() => setBudget(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </span>
  );
}
