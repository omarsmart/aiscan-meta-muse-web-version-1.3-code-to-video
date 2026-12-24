// @ts-nocheck
import { useEffect, useRef, useState } from 'react';
import { FileCode2, FolderGit2, Layers, Sparkles, X } from 'lucide-react';
import { get } from '../lib/api';
import { Select } from './select';

// Shared one-time context picker used by both RunView and AgentView.
// Mirrors the exact /api/cadence, /api/find?meta=1, and onDemand contracts.

export interface CadenceEntryMeta {
  path: string;
  category: string;
  title: string;
  exists: boolean;
  ok: boolean;
  sizeBytes: number;
  approxTokens: number;
  description?: string;
  scope?: string;
  mode?: string | number;
}

export interface CadenceResponse {
  entries: CadenceEntryMeta[];
  onDemandSections: Array<{ id: string; label: string; hint: string }>;
  nextPack: number;
}

export interface FindResponse {
  files: string[];
  items?: Array<{ path: string; sizeBytes: number; approxTokens: number }>;
}

export interface OdFile {
  path: string;
  start?: number;
  end?: number;
  approxTokens?: number;
}

export interface OdSkill {
  name: string;
  approxTokens?: number;
}

export interface OdSection {
  id: string;
  label: string;
}

export interface OdSnapshot {
  files: OdFile[];
  skills: OdSkill[];
  sections: OdSection[];
  memQueries: string[];
  guide: string;
}

export type ContextPickerTab = 'files' | 'docs' | 'skills' | 'sections';

export const EMPTY_OD_SNAPSHOT: OdSnapshot = {
  files: [],
  skills: [],
  sections: [],
  memQueries: [],
  guide: '',
};

export function countOdItems(s: OdSnapshot): number {
  return s.files.length + s.skills.length + s.sections.length + s.memQueries.length + (s.guide ? 1 : 0);
}

export function estimateOdTokens(s: OdSnapshot): number {
  let tok = 0;
  for (const f of s.files) tok += Number(f.approxTokens || 0);
  for (const sk of s.skills) tok += Number(sk.approxTokens || 0);
  if (s.guide === 'short') tok += 900;
  if (s.guide === 'full') tok += 2800;
  return tok;
}

export function buildOnDemandPayload(s: OdSnapshot): Record<string, unknown> | null {
  if (!countOdItems(s)) return null;
  const out: Record<string, unknown> = {};
  if (s.files.length) {
    out.files = s.files.map((f) => (f.start ? { path: f.path, start: f.start, end: f.end || f.start } : { path: f.path }));
  }
  if (s.skills.length) out.skills = s.skills.map((x) => x.name);
  if (s.sections.length) out.sections = s.sections.map((x) => x.id);
  if (s.memQueries.length) out.memQueries = s.memQueries;
  if (s.guide) out.guide = s.guide;
  return out;
}

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function ContextChips({
  staged, onRemoveFile, onRemoveSkill, onRemoveSection, onRemoveMemQuery, onClearGuide,
}: {
  staged: OdSnapshot;
  onRemoveFile: (index: number) => void;
  onRemoveSkill: (index: number) => void;
  onRemoveSection: (index: number) => void;
  onRemoveMemQuery: (index: number) => void;
  onClearGuide: () => void;
}) {
  if (!countOdItems(staged)) return null;
  return (
    <div className="od-chips ctx-chips" role="list" aria-label="Attached context">
      {staged.files.map((f, i) => (
        <span key={`f-${i}-${f.path}`} className="chip accent od-chip" role="listitem">
          <span className="muted">file</span>
          <span className="mono">{f.start ? `${f.path}:${f.start}-${f.end || f.start}` : f.path}</span>
          {f.approxTokens ? <span className="muted">~{f.approxTokens.toLocaleString()}t</span> : null}
          <button type="button" className="od-x" aria-label={`Remove ${f.path}`} onClick={() => onRemoveFile(i)}>×</button>
        </span>
      ))}
      {staged.skills.map((s, i) => (
        <span key={`s-${i}-${s.name}`} className="chip accent od-chip" role="listitem">
          <span className="muted">skill</span>
          <span className="mono">{s.name}</span>
          <button type="button" className="od-x" aria-label={`Remove skill ${s.name}`} onClick={() => onRemoveSkill(i)}>×</button>
        </span>
      ))}
      {staged.sections.map((sec, i) => (
        <span key={`sec-${i}-${sec.id}`} className="chip od-chip" role="listitem">
          <span className="muted">section</span>
          <span>{sec.label || sec.id}</span>
          <button type="button" className="od-x" aria-label={`Remove section ${sec.id}`} onClick={() => onRemoveSection(i)}>×</button>
        </span>
      ))}
      {staged.memQueries.map((q, i) => (
        <span key={`mq-${i}-${q}`} className="chip od-chip" role="listitem">
          <span className="muted">mem</span>
          <span>{q}</span>
          <button type="button" className="od-x" aria-label={`Remove memory query ${q}`} onClick={() => onRemoveMemQuery(i)}>×</button>
        </span>
      ))}
      {staged.guide && (
        <span className="chip warn od-chip" role="listitem">
          <span>guide:{staged.guide}</span>
          <button type="button" className="od-x" aria-label="Remove guide override" onClick={onClearGuide}>×</button>
        </span>
      )}
    </div>
  );
}

export function ContextPickerModal({
  onClose, stagedFiles, stagedSkills, stagedSections, stagedMemQueries, stagedGuide,
  totalStaged, odTokens,
  onAddFile, onToggleSkill, onToggleSection, onAddMemQuery, onSetGuide, onClearAll,
  title = 'Add one-time context for next run',
  initialTab = 'files',
}: {
  onClose: () => void;
  stagedFiles: OdFile[];
  stagedSkills: OdSkill[];
  stagedSections: OdSection[];
  stagedMemQueries: string[];
  stagedGuide: string;
  totalStaged: number;
  odTokens: number;
  onAddFile: (path: string, start: string, end: string, approxTokens?: number) => Promise<boolean> | boolean;
  onToggleSkill: (name: string, approxTokens?: number) => void;
  onToggleSection: (sec: OdSection) => void;
  onAddMemQuery: (q: string) => boolean;
  onSetGuide: (g: string) => void;
  onClearAll: () => void;
  title?: string;
  initialTab?: ContextPickerTab;
}) {
  const [tab, setTab] = useState<ContextPickerTab>(initialTab);
  const [cadence, setCadence] = useState<CadenceResponse | null>(null);
  const [findItems, setFindItems] = useState<Array<{ path: string; sizeBytes: number; approxTokens: number }>>([]);
  const [qText, setQText] = useState('');
  const [startLine, setStartLine] = useState('');
  const [endLine, setEndLine] = useState('');
  const [memInput, setMemInput] = useState('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void get<CadenceResponse>('/api/cadence').then(setCadence).catch(() => {});
    void get<FindResponse>('/api/find?meta=1').then((res) => setFindItems(res.items || [])).catch(() => {});
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const searchFiles = (query: string) => {
    setQText(query);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      const qs = new URLSearchParams({ q: query, meta: '1' }).toString();
      void get<FindResponse>(`/api/find?${qs}`)
        .then((res) => setFindItems(res.items || []))
        .catch(() => setFindItems([]));
    }, 180);
  };

  const tabs: Array<[ContextPickerTab, string, typeof FileCode2]> = [
    ['files', 'Files', FileCode2],
    ['docs', 'AI Docs', FolderGit2],
    ['skills', 'Skills', Sparkles],
    ['sections', 'Memory & Sections', Layers],
  ];

  return (
    <div className="modal-back ctx-modal-back" role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wide ctx-modal">
        <div className="modal-head">
          <strong>{title}</strong>
          <button type="button" className="ib small" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body ctx-modal-body">
          <div className="od-picker-tabs ctx-tabs" role="tablist">
            {tabs.map(([id, label, Icon]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id}
                className={`btn small ctx-tab ${tab === id ? 'primary' : ''}`}
                onClick={() => setTab(id)}>
                <Icon size={13} />{label}
              </button>
            ))}
          </div>
          <div className="muted small ctx-summary">
            {totalStaged ? `${totalStaged} staged (~${odTokens.toLocaleString()} tok)` : 'Nothing staged yet'}
          </div>

          {tab === 'files' && (
            <div className="ctx-pane">
              <div className="ctx-filter-row">
                <input type="search" className="input ctx-search" value={qText}
                  onChange={(e) => searchFiles(e.target.value)}
                  placeholder="Filter project files (e.g. api.py)…"
                  aria-label="Filter project files" />
                <input type="number" min={1} className="input od-range ctx-line" value={startLine}
                  onChange={(e) => setStartLine(e.target.value)}
                  placeholder="Start line" aria-label="Start line" />
                <input type="number" min={1} className="input od-range ctx-line" value={endLine}
                  onChange={(e) => setEndLine(e.target.value)}
                  placeholder="End line" aria-label="End line" />
              </div>
              <div className="muted small ctx-note">
                Optional line range applies when clicking + Add on any file below.
              </div>
              <div className="od-list ctx-list">
                {findItems.length ? findItems.slice(0, 40).map((it) => {
                  const staged = stagedFiles.some((f) => f.path === it.path);
                  return (
                    <div key={it.path} className="od-row ctx-row">
                      <span className="mono small ctx-row-path">{it.path}</span>
                      <span className="muted small ctx-row-meta">
                        {fmtSize(it.sizeBytes || 0)} · ~{(it.approxTokens || 0).toLocaleString()} tok
                      </span>
                      <button type="button" className={`btn small ${staged ? 'primary' : ''}`}
                        onClick={() => void onAddFile(it.path, startLine, endLine, it.approxTokens || 0)}>
                        {staged ? 'Add range / +1' : '+ Add'}
                      </button>
                    </div>
                  );
                }) : <p className="muted small ctx-empty">No matching files.</p>}
              </div>
            </div>
          )}

          {tab === 'docs' && cadence && (
            <div className="od-list ctx-list">
              {cadence.entries.filter((e) => ['guides', 'rules', 'specs', 'docs'].includes(e.category)).map((e) => {
                const staged = stagedFiles.some((f) => f.path === e.path && !f.start);
                return (
                  <div key={e.path} className="od-row ctx-row">
                    <span className="chip">{e.category}</span>
                    <div className="ctx-row-main">
                      <div className="small"><strong>{e.title || e.path}</strong></div>
                      <div className="mono muted small ctx-row-path">{e.path}</div>
                    </div>
                    <span className="chip">{e.mode === 'always' ? 'always' : e.mode === 'off' ? 'off' : `every ${e.mode}`}</span>
                    <span className="muted small ctx-row-meta">~{(e.approxTokens || 0).toLocaleString()} tok</span>
                    <button type="button" className={`btn small ${staged ? 'primary' : ''}`}
                      disabled={!e.exists || !e.ok}
                      onClick={() => void onAddFile(e.path, '', '', e.approxTokens || 0)}>
                      {staged ? 'Staged ✓' : '+ Use once'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'skills' && cadence && (
            <div className="od-list ctx-list">
              {cadence.entries.filter((e) => e.category === 'skills').map((s) => {
                const staged = stagedSkills.some((x) => x.name === s.title);
                return (
                  <div key={s.path} className="od-row ctx-row">
                    <div className="ctx-row-main">
                      <div className="small">
                        <strong>{s.title}</strong> {s.scope && <span className="chip">{s.scope}</span>}
                      </div>
                      {s.description && <div className="muted small">{s.description}</div>}
                    </div>
                    <span className="muted small ctx-row-meta">~{(s.approxTokens || 0).toLocaleString()} tok</span>
                    <button type="button" className={`btn small ${staged ? 'primary' : ''}`}
                      onClick={() => onToggleSkill(s.title, s.approxTokens || 0)}>
                      {staged ? 'Staged ✓' : '+ Use once'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'sections' && cadence && (
            <div className="ctx-sections">
              <div className="field">
                <span>Memory query (--mem-query)</span>
                <div className="ctx-filter-row">
                  <input type="text" className="input ctx-search" value={memInput}
                    onChange={(e) => setMemInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && memInput.trim()) {
                        e.preventDefault();
                        if (onAddMemQuery(memInput)) setMemInput('');
                      }
                    }}
                    placeholder="Memory search term (e.g. zipapp, lsp)…"
                    aria-label="Memory search term" />
                  <button type="button" className="btn small"
                    onClick={() => { if (onAddMemQuery(memInput)) setMemInput(''); }}>
                    + Add query
                  </button>
                </div>
                {stagedMemQueries.length > 0 && (
                  <div className="ctx-mem-chips">
                    {stagedMemQueries.map((q) => <span key={q} className="chip">{q}</span>)}
                  </div>
                )}
              </div>
              <div className="field">
                <span>Usage guide for this run</span>
                <Select className="input ctx-guide-select" value={stagedGuide}
                  aria-label="Usage guide for this run"
                  onChange={(v) => onSetGuide(v)}
                  options={[
                    { value: '', label: 'Usage guide: keep cadence' },
                    { value: 'short', label: 'Usage guide: short once (~900 tok)' },
                    { value: 'full', label: 'Usage guide: full once (~2.8k tok)' },
                    { value: 'off', label: 'Usage guide: off for this run' },
                  ]} />
              </div>
              <div className="field">
                <span>On-demand sections (--load-section)</span>
                <div className="od-list ctx-list">
                  {cadence.onDemandSections.map((sec) => {
                    const checked = stagedSections.some((x) => x.id === sec.id);
                    return (
                      <label key={sec.id} className="od-row check ctx-check-row">
                        <input type="checkbox" checked={checked}
                          onChange={() => onToggleSection({ id: sec.id, label: sec.label })} />
                        <strong className="small">{sec.label}</strong>
                        <span className="muted small">{sec.hint}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClearAll}>Clear all</button>
          <button type="button" className="btn primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
