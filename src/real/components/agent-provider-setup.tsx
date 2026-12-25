import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, ChevronDown, ChevronRight, KeyRound, Pencil, RefreshCw, Save, Search, Trash2,
} from 'lucide-react';
import { get, post, StudioApiError } from '../lib/api';
import { useToast } from '../lib/toast';
import { Select } from './select';
import type { AgentProvider } from './agent-types';

// Provider key setup (Phase 2 Slice C2, ported from the automation panel).
// The key is stored outside the project (server-side ~/.aiscan/automation.json)
// and never shown again after saving.

interface SetupProps {
  providers: AgentProvider[];
  provider: string;
  model: string;
  defaultProvider?: string;
  defaultModel?: string;
  cachedModels?: string[];
  onModelsFetched?: (provider: string, models: string[]) => void;
  onProvider: (provider: string) => void;
  onModel: (model: string) => void;
  onChanged: () => void | Promise<void>;
}

function keyBadgeLabel(selected: AgentProvider | undefined, keyMissing: boolean): string {
  if (!selected || keyMissing) return selected?.public_models ? 'public' : 'no key';
  if (selected.key_source === 'settings') return 'key saved';
  if (selected.key_source.startsWith('env:')) return 'env key';
  return selected.key_source;
}

export function AgentProviderSetup({
  providers, provider, model, defaultProvider, defaultModel,
  cachedModels, onModelsFetched, onProvider, onModel, onChanged,
}: SetupProps) {
  const { toast, errToast } = useToast();
  const selected = providers.find((p) => p.name === provider);
  const selectedBaseUrl = selected?.base_url ?? '';
  const keyMissing = !selected || selected.key_source === 'none';
  const canAutoFetch = Boolean(selected && (!keyMissing || selected.public_models));
  const needsConnection = Boolean(provider && (keyMissing || provider === 'custom' || selected?.error));
  const isSavedDefault = Boolean(
    defaultProvider && defaultModel
    && provider === defaultProvider
    && model.trim() === defaultModel,
  );
  const modelHint = selected?.model || 'e.g. gpt-4o / claude-sonnet-4';

  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(selectedBaseUrl);
  const [localModels, setLocalModels] = useState<string[]>([]);
  const [modelFilter, setModelFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [customModel, setCustomModel] = useState(false);
  const [connOpen, setConnOpen] = useState(needsConnection);
  const [fetchErr, setFetchErr] = useState('');
  const [fetching, setFetching] = useState(false);
  const [busy, setBusy] = useState('');
  const autoFetchedRef = useRef<Set<string>>(new Set());
  const activeProviderRef = useRef(provider);
  activeProviderRef.current = provider;

  const models = cachedModels ?? localModels;
  const showSelect = models.length > 0 && !customModel;

  // Reset transient inputs only when switching provider, NOT when providers reloads.
  useEffect(() => {
    setApiKey('');
    setLocalModels([]);
    setModelFilter('');
    setFilterOpen(false);
    setCustomModel(false);
    setFetchErr('');
  }, [provider]);

  useEffect(() => {
    setBaseUrl(selectedBaseUrl);
  }, [provider, selectedBaseUrl]);

  useEffect(() => {
    setConnOpen(needsConnection);
  }, [provider, needsConnection]);

  // Auto-fetch official catalog when provider has a saved key or public /models endpoint.
  useEffect(() => {
    if (!provider || !canAutoFetch || models.length > 0) return;
    if (autoFetchedRef.current.has(provider)) return;
    autoFetchedRef.current.add(provider);
    let cancelled = false;
    setFetching(true);
    setFetchErr('');
    post<{ models: string[] }>('/api/automation/models', { provider })
      .then((res) => {
        if (cancelled || activeProviderRef.current !== provider) return;
        setLocalModels(res.models);
        onModelsFetched?.(provider, res.models);
      })
      .catch((cause) => {
        if (cancelled || activeProviderRef.current !== provider) return;
        setFetchErr(cause instanceof Error ? cause.message : 'Failed to fetch models.');
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });
    return () => { cancelled = true; };
  }, [provider, canAutoFetch, models.length, onModelsFetched]);

  const filteredModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return models;
    return models.filter((m) => m.toLowerCase().includes(q));
  }, [models, modelFilter]);

  const act = async (name: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    try {
      await fn();
      await onChanged();
    } catch (cause) {
      errToast(cause);
    } finally {
      setBusy('');
    }
  };

  const validate = (requireModel: boolean): boolean => {
    if (!provider) {
      toast('Pick a provider first, arena for LMArena.', 'err');
      return false;
    }
    const base = baseUrl.trim();
    if (provider === 'custom' && !base) {
      toast('Base URL is required for a custom provider.', 'err');
      return false;
    }
    if (base && !base.startsWith('https://')
        && !base.startsWith('http://localhost')
        && !base.startsWith('http://127.0.0.1')) {
      toast('Base URL must use https, or http on localhost.', 'err');
      return false;
    }
    if (apiKey.trim() && /\s/.test(apiKey.trim())) {
      toast('API key must not contain whitespace.', 'err');
      return false;
    }
    if (requireModel && !model.trim()) {
      toast('Pick a model before saving this provider as default.', 'err');
      return false;
    }
    return true;
  };

  const saveSetup = () => void act('setup', async () => {
    const makeDefault = Boolean(model.trim());
    if (!validate(makeDefault)) return;
    await post('/api/automation/setup', {
      provider,
      baseUrl: baseUrl.trim(),
      model: model.trim(),
      apiKey: apiKey.trim(),
      makeDefault,
    });
    setApiKey('');
    toast(makeDefault ? 'Default provider saved.' : 'Provider setup saved.', 'ok');
  });

  const fetchModels = () => void act('models', async () => {
    if (!validate(false)) return;
    const target = provider;
    const current = providers.find((p) => p.name === target);
    setFetchErr('');
    setFetching(true);
    try {
      if (apiKey.trim() || baseUrl.trim() !== (current?.base_url ?? '')) {
        await post('/api/automation/setup', {
          provider: target,
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          apiKey: apiKey.trim(),
          makeDefault: false,
        });
        setApiKey('');
      }
      autoFetchedRef.current.add(target);
      const res = await post<{ models: string[] }>('/api/automation/models', { provider: target });
      if (activeProviderRef.current === target) {
        setLocalModels(res.models);
        onModelsFetched?.(target, res.models);
      }
      toast(res.models.length
        ? `Fetched ${res.models.length} official models.`
        : 'Provider returned no models. Type a model id instead.',
      res.models.length ? 'ok' : 'info');
    } catch (cause) {
      if (activeProviderRef.current === target) {
        setFetchErr(cause instanceof Error ? cause.message : 'Failed to fetch models.');
      }
      throw cause;
    } finally {
      setFetching(false);
    }
  });

  const clearKey = () => void act('clear-key', async () => {
    if (!provider) return;
    await post('/api/automation/setup', { provider, clearKey: true });
    setApiKey('');
    toast('Saved key cleared.', 'ok');
  });

  return (
    <div className="agent-setup">
      <div className="agent-setup-head">
        <KeyRound size={16} />
        <strong>Provider &amp; Model</strong>
        <span className="spacer" />
        {provider && (
          <span
            className={`chip ${keyMissing ? (selected?.public_models ? 'warn' : 'err') : 'ok'}`}
            title={selected?.key_source || 'none'}
          >
            {keyBadgeLabel(selected, keyMissing)}
          </span>
        )}
      </div>
      <div className="agent-setup-grid">
        <label>Provider</label>
        <Select className="input" aria-label="Provider" value={provider}
          onChange={(v) => onProvider(v)}
          options={[
            { value: '', label: 'Select provider…' },
            ...providers.map((p) => ({
              value: p.name,
              label: `${p.name}${p.key_source === 'none' ? (p.public_models ? ' (public)' : ' (no key)') : ''}`,
            })),
          ]} />

        <div className="agent-field-head">
          <label>Model</label>
          <span className="spacer" />
          {models.length > 0 && (
            <span className="agent-field-meta">
              {modelFilter.trim() ? `${filteredModels.length}/` : ''}{models.length} official
            </span>
          )}
          {isSavedDefault && <span className="chip accent agent-mini-chip">default</span>}
          {showSelect && models.length > 10 && (
            <button type="button" className={`ib tiny ${filterOpen ? 'is-on' : ''}`}
              title="Filter official models" aria-label="Filter official models"
              aria-expanded={filterOpen}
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
              <input className="input" value={modelFilter} autoFocus
                aria-label="Filter official models"
                placeholder="Search official models…"
                onChange={(e) => setModelFilter(e.target.value)} />
            )}
            <Select className="input" aria-label="Model"
              value={model}
              onChange={(v) => onModel(v)}
              options={[
                { value: '', label: filteredModels.length ? 'Pick a model…' : 'No matching models' },
                ...(model.trim() && !models.includes(model.trim())
                  ? [{ value: model, label: `${model} (custom)` }]
                  : []),
                ...filteredModels.map((m) => ({ value: m, label: m })),
              ]} />
          </>
        ) : (
          <input id="agent-setup-model" className="input" aria-label="Model" value={model}
            placeholder={modelHint} disabled={!provider}
            onChange={(e) => onModel(e.target.value)} />
        )}

        {provider && models.length === 0 && !fetching && keyMissing && !selected?.public_models && (
          <p className="agent-hint">Save an API key below to fetch official models, or type a model id.</p>
        )}
        {provider && fetchErr && (
          <p className="agent-hint err-text">{fetchErr}</p>
        )}

        {provider && (
          <div className="agent-conn">
            <button type="button" className="agent-conn-toggle"
              aria-expanded={connOpen}
              onClick={() => setConnOpen((v) => !v)}>
              {connOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <span>Connection &amp; API key</span>
              <span className="spacer" />
              <span className="agent-field-meta">{keyMissing ? 'required' : 'saved'}</span>
            </button>
            {connOpen && (
              <div className="agent-conn-body">
                <label htmlFor="agent-base">Base URL</label>
                <input id="agent-base" className="input" value={baseUrl}
                  placeholder="https://api.arena.ai/v1" disabled={!provider}
                  onChange={(e) => setBaseUrl(e.target.value)} />
                <label htmlFor="agent-key">API key</label>
                <input id="agent-key" className="input" type="password" autoComplete="off"
                  value={apiKey}
                  placeholder={keyMissing ? 'Paste API key' : 'Saved key hidden, paste to replace'}
                  disabled={!provider}
                  onChange={(e) => setApiKey(e.target.value)} />
              </div>
            )}
          </div>
        )}
      </div>
      <div className="agent-btn-row">
        {(() => {
          const hasModel = Boolean(model.trim());
          const cleanDefault = hasModel && isSavedDefault && !apiKey.trim()
            && baseUrl.trim() === selectedBaseUrl.trim();
          return (
            <button type="button"
              className={cleanDefault ? 'btn small agent-btn-saved' : 'btn primary small'}
              title={hasModel ? 'Save provider & model as default' : 'Save key/base URL'}
              disabled={!provider || Boolean(busy)} onClick={saveSetup}>
              {cleanDefault ? <Check size={16} /> : <Save size={16} />}
              <span>{hasModel ? (cleanDefault ? 'Default saved' : 'Save default') : 'Save key'}</span>
            </button>
          );
        })()}
        <button type="button" className="ib" title="Refresh official models from provider" aria-label="Fetch models"
          disabled={!provider || Boolean(busy) || fetching} onClick={fetchModels}>
          <RefreshCw size={16} className={fetching ? 'is-spin' : ''} />
        </button>
        <span className="spacer" />
        <button type="button" className="ib danger" title="Clear saved API key" aria-label="Clear saved key"
          disabled={!selected || selected.key_source !== 'settings' || Boolean(busy)}
          onClick={clearKey}>
          <Trash2 size={16} />
        </button>
      </div>
      {selected?.error && <p className="agent-hint err-text">{selected.error}</p>}
    </div>
  );
}

// Shared helper: status snapshot fetch, used by the view.
export async function fetchAgentStatus() {
  return get<import('./agent-types').AgentStatus>('/api/automation/status');
}

export { StudioApiError };
