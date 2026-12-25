import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, Pencil, RefreshCw, RotateCcw, Save, Search, Users,
} from 'lucide-react';
import { post } from '../lib/api';
import { useToast } from '../lib/toast';
import {
  AGENT_ROLE_LABELS, AGENT_ROLES,
  type AgentProvider, type AgentRole, type AgentRolePreset,
} from './agent-types';
import { Select } from './select';

interface RolePresetsProps {
  providers: AgentProvider[];
  roles?: Partial<Record<AgentRole, AgentRolePreset>>;
  defaults: { provider: string; model: string };
  modelsByProvider: Record<string, string[]>;
  onModelsFetched: (provider: string, models: string[]) => void;
  onChanged: () => void | Promise<void>;
}

const ROLE_HINTS: Record<AgentRole, string> = {
  starter: 'Used for Start Project workflows',
  continuer: 'Used for Continue Project workflows',
  reviewer: 'Used for code review passes',
  fixer: 'Used for applying review fixes',
};

export function AgentRolePresets({
  providers, roles, defaults, modelsByProvider, onModelsFetched, onChanged,
}: RolePresetsProps) {
  const { toast, errToast } = useToast();
  const [open, setOpen] = useState(false);
  const [activeRole, setActiveRole] = useState<AgentRole | null>(null);
  const [draftProv, setDraftProv] = useState('');
  const [draftModel, setDraftModel] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [customModel, setCustomModel] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [busy, setBusy] = useState(false);
  const autoFetchedRef = useRef<Set<string>>(new Set());

  const configuredCount = AGENT_ROLES.filter((r) => roles?.[r]?.provider).length;
  const models = draftProv ? (modelsByProvider[draftProv] ?? []) : [];
  const selectedProv = providers.find((p) => p.name === draftProv);
  const canFetch = Boolean(selectedProv && (selectedProv.key_source !== 'none' || selectedProv.public_models));
  const showSelect = models.length > 0 && !customModel;

  const filteredModels = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return models;
    return models.filter((m) => m.toLowerCase().includes(q));
  }, [models, filterText]);

  const selectRole = (role: AgentRole) => {
    if (activeRole === role) {
      setActiveRole(null);
      return;
    }
    const preset = roles?.[role];
    setActiveRole(role);
    setDraftProv(preset?.provider || defaults.provider || '');
    setDraftModel(preset?.model || (preset?.provider ? '' : defaults.model || ''));
    setFilterOpen(false);
    setFilterText('');
    setCustomModel(false);
  };

  useEffect(() => {
    if (!open || !activeRole || !draftProv || !canFetch || models.length > 0) return;
    if (autoFetchedRef.current.has(draftProv)) return;
    autoFetchedRef.current.add(draftProv);
    let cancelled = false;
    setFetching(true);
    post<{ models: string[] }>('/api/automation/models', { provider: draftProv })
      .then((res) => {
        if (!cancelled) onModelsFetched(draftProv, res.models);
      })
      .catch(() => {
        /* keep manual fallback quiet during auto-fetch */
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });
    return () => { cancelled = true; };
  }, [open, activeRole, draftProv, canFetch, models.length, onModelsFetched]);

  const fetchModels = async () => {
    if (!draftProv || fetching) return;
    setFetching(true);
    autoFetchedRef.current.add(draftProv);
    try {
      const res = await post<{ models: string[] }>('/api/automation/models', { provider: draftProv });
      onModelsFetched(draftProv, res.models);
      toast(res.models.length
        ? `Fetched ${res.models.length} official models.`
        : 'No models returned — type a model id.',
      res.models.length ? 'ok' : 'info');
    } catch (cause) {
      errToast(cause);
    } finally {
      setFetching(false);
    }
  };

  const saveRole = async () => {
    if (!activeRole || busy) return;
    const prov = draftProv.trim();
    const mod = draftModel.trim();
    if (!prov) {
      toast('Pick a provider first.', 'err');
      return;
    }
    if (!mod || /[\x00-\x1f]/.test(mod)) {
      toast('Pick or enter a valid model ID.', 'err');
      return;
    }
    setBusy(true);
    try {
      await post('/api/automation/roles', { role: activeRole, provider: prov, model: mod });
      toast(`${AGENT_ROLE_LABELS[activeRole]} preset saved.`, 'ok');
      await onChanged();
    } catch (cause) {
      errToast(cause);
    } finally {
      setBusy(false);
    }
  };

  const clearRole = async (role: AgentRole) => {
    if (busy) return;
    setBusy(true);
    try {
      await post('/api/automation/roles', { role, clear: true });
      toast(`${AGENT_ROLE_LABELS[role]} reset to default.`, 'ok');
      setDraftProv(defaults.provider || '');
      setDraftModel(defaults.model || '');
      await onChanged();
    } catch (cause) {
      errToast(cause);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="agent-setup agent-roles">
      <button type="button" className="agent-roles-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        <Users size={15} />
        <strong>Role Presets</strong>
        <span className="spacer" />
        <span className={`chip ${configuredCount > 0 ? 'accent' : ''}`}>
          {configuredCount > 0 ? `${configuredCount} set` : 'defaults'}
        </span>
      </button>

      {open && (
        <div className="agent-roles-list">
          {AGENT_ROLES.map((role) => {
            const preset = roles?.[role];
            const isActive = activeRole === role;
            const summary = preset?.provider
              ? `${preset.provider}${preset.model ? ` / ${preset.model}` : ''}`
              : 'uses default';
            return (
              <div key={role} className={`agent-role-item ${isActive ? 'is-open' : ''}`}>
                <button type="button" className="agent-role-head"
                  aria-expanded={isActive}
                  onClick={() => selectRole(role)}>
                  <span className="agent-role-name">{AGENT_ROLE_LABELS[role]}</span>
                  <span className={`agent-role-summary ${preset?.provider ? 'mono' : 'muted'}`} title={summary}>
                    {summary}
                  </span>
                  {isActive ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>

                {isActive && (
                  <div className="agent-role-editor">
                    <p className="agent-hint agent-role-hint">{ROLE_HINTS[role]}</p>
                    <label>Provider</label>
                    <Select className="input" value={draftProv}
                      aria-label="Provider"
                      onChange={(next) => {
                        const picked = providers.find((p) => p.name === next);
                        setDraftProv(next);
                        setDraftModel(picked?.model || (next === defaults.provider ? defaults.model : '') || '');
                        setFilterText('');
                        setFilterOpen(false);
                        setCustomModel(false);
                      }}
                      options={[
                        { value: '', label: 'Select provider…' },
                        ...providers.map((p) => ({
                          value: p.name,
                          label: `${p.name}${p.key_source === 'none' ? (p.public_models ? ' (public)' : ' (no key)') : ''}`,
                        })),
                      ]} />

                    <div className="agent-field-head">
                      <label htmlFor={`role-model-${role}`}>Model</label>
                      <span className="spacer" />
                      {models.length > 0 && (
                        <span className="agent-field-meta">{models.length} official</span>
                      )}
                      {showSelect && models.length > 10 && (
                        <button type="button" className={`ib tiny ${filterOpen ? 'is-on' : ''}`}
                          title="Filter official models" aria-label="Filter official models"
                          onClick={() => setFilterOpen((v) => !v)}>
                          <Search size={13} />
                        </button>
                      )}
                      {models.length > 0 && (
                        <button type="button" className={`ib tiny ${customModel ? 'is-on' : ''}`}
                          title={customModel ? 'Pick from official models' : 'Enter custom model ID'}
                          aria-label={customModel ? 'Pick from official models' : 'Enter custom model ID'}
                          onClick={() => { setCustomModel((v) => !v); setFilterOpen(false); }}>
                          <Pencil size={13} />
                        </button>
                      )}
                    </div>

                    {showSelect ? (
                      <>
                        {filterOpen && (
                          <input className="input" value={filterText} autoFocus
                            placeholder="Search official models…"
                            aria-label="Filter official models"
                            onChange={(e) => setFilterText(e.target.value)} />
                        )}
                        <Select className="input" value={draftModel}
                          aria-label="Model"
                          onChange={(v) => setDraftModel(v)}
                          options={[
                            { value: '', label: filteredModels.length ? 'Pick a model…' : 'No matching models' },
                            ...(draftModel.trim() && !models.includes(draftModel.trim())
                              ? [{ value: draftModel, label: `${draftModel} (custom)` }]
                              : []),
                            ...filteredModels.map((m) => ({ value: m, label: m })),
                          ]} />
                      </>
                    ) : (
                      <input id={`role-model-${role}`} className="input" value={draftModel}
                        placeholder="Model id…" disabled={!draftProv}
                        onChange={(e) => setDraftModel(e.target.value)} />
                    )}

                    <div className="agent-btn-row">
                      <button type="button" className="btn primary small"
                        disabled={busy || !draftProv || !draftModel.trim()}
                        onClick={() => void saveRole()}>
                        <Save size={14} /><span>Save</span>
                      </button>
                      <button type="button" className="ib small"
                        title="Refresh official models" aria-label="Fetch models"
                        disabled={!draftProv || fetching}
                        onClick={() => void fetchModels()}>
                        <RefreshCw size={14} className={fetching ? 'is-spin' : ''} />
                      </button>
                      <span className="spacer" />
                      {preset?.provider && (
                        <button type="button" className="ib small danger"
                          title="Reset to default" aria-label="Reset role preset"
                          disabled={busy}
                          onClick={() => void clearRole(role)}>
                          <RotateCcw size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
