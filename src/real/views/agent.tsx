import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot, ClipboardCopy, ClipboardPaste, Compass, Cpu, ExternalLink, FileCode2, PanelRight,
  Play, Plus, RefreshCw, Rocket, Save, Send, Sparkles, Square, X,
} from 'lucide-react';
import { get, post } from '../lib/api';
import { useStudioEvents } from '../lib/events';
import { useToast } from '../lib/toast';
import { useClipboard } from '../lib/clipboard';
import { useCommands } from '../lib/commands';
import { getPrefJson, setPrefJson } from '../lib/prefs';
import {
  buildOnDemandPayload, countOdItems, EMPTY_OD_SNAPSHOT, estimateOdTokens,
  ContextChips, ContextPickerModal,
  type ContextPickerTab, type OdSection, type OdSnapshot,
} from '../components/context-picker';
import { AgentTimeline } from '../components/agent-timeline';
import { AgentComposer } from '../components/agent-composer';
import { AgentProviderSetup } from '../components/agent-provider-setup';
import { AgentRolePresets } from '../components/agent-role-presets';
import { Select } from '../components/select';
import {
  AGENT_ACTIVE_STATUSES, AGENT_RUNNING_STATUSES, agentStatusChip, agentStatusLabel,
  formatAgentCost, formatAgentCostTotal, modeLabel, workflowLabel,
  type AgentEvent, type AgentSession, type AgentStatus, type AgentTranscriptItem,
  type AgentWorkflow,
} from '../components/agent-types';

type StarterTab = AgentWorkflow | 'import';

export function AgentView({ onNavigate }: { onNavigate: (view: 'run') => void }) {
  const { subscribe } = useStudioEvents();
  const { toast, errToast } = useToast();
  const { copyWithFallback } = useClipboard();
  const { run: runCommand } = useCommands();
  const [data, setData] = useState<AgentStatus | null>(null);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [viewedFile, setViewedFile] = useState('');
  const [viewedMeta, setViewedMeta] = useState<AgentTranscriptItem | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [composerTab, setComposerTab] = useState<StarterTab | null>(null);
  const [railOpen, setRailOpen] = useState(false);
  const [railTab, setRailTab] = useState<'setup' | 'history'>('setup');
  const [emptyTab, setEmptyTab] = useState<'new' | 'history'>('new');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [modelsByProvider, setModelsByProvider] = useState<Record<string, string[]>>({});
  const [modelsBusy, setModelsBusy] = useState(false);
  const [modelsErr, setModelsErr] = useState('');
  const [switcherFilter, setSwitcherFilter] = useState('');
  const [, setPrefTick] = useState(0);
  const autoFetchedRef = useRef<Set<string>>(new Set());
  const activeSwitcherProvRef = useRef('');
  const [busy, setBusy] = useState('');
  const [replyText, setReplyText] = useState('');
  const [replyMode, setReplyMode] = useState('');
  const [handoverChoice, setHandoverChoice] = useState<'auto' | 'manual' | 'session'>('auto');
  const [staged, setStaged] = useState<OdSnapshot>(EMPTY_OD_SNAPSHOT);
  const [pickerTab, setPickerTab] = useState<ContextPickerTab | null>(null);
  const transcriptRef = useRef('');
  const fetchTimer = useRef<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [sendingCount, setSendingCount] = useState(0);
  const [retryPayload, setRetryPayload] = useState<{
    body: Record<string, unknown>;
    text: string;
    go: boolean;
  } | null>(null);
  const sendingRef = useRef(0);

  const liveSession: AgentSession | null = data?.session ?? null;
  const active = liveSession ? AGENT_ACTIVE_STATUSES.has(liveSession.status) : false;
  const running = liveSession ? AGENT_RUNNING_STATUSES.has(liveSession.status) : false;
  const waitingApproval = liveSession?.status === 'waiting_approval';

  const currentSession: AgentSession | null = liveSession && (!viewedFile || viewedFile === `${liveSession.id}.jsonl`)
    ? liveSession
    : viewedMeta
      ? {
          id: viewedMeta.sessionId || viewedMeta.file.replace(/\.jsonl$/, ''),
          goal: viewedMeta.goal,
          mode: viewedMeta.mode,
          workflow: viewedMeta.workflow,
          provider: data?.defaults.provider || '',
          model: data?.defaults.model || '',
          transcript: viewedMeta.file,
          imported: false,
          status: viewedMeta.status,
          reason: viewedMeta.reason,
          turns: viewedMeta.turns,
          totalTokens: viewedMeta.totalTokens,
          estimatedTokens: viewedMeta.estimatedTokens,
          missingUsageTurns: viewedMeta.missingUsageTurns,
          lastCost: viewedMeta.lastCost,
          costTotal: viewedMeta.costTotal,
          pricedTurns: viewedMeta.pricedTurns,
          unpricedTurns: viewedMeta.unpricedTurns,
          ledger: [],
          lastBlock: viewedMeta.lastBlock,
          replyText: viewedMeta.lastProse || '',
          started: 0,
          pending: null,
        }
      : null;

  const currentTranscriptFile = viewedFile || (liveSession?.id ? `${liveSession.id}.jsonl` : '');
  const effectiveMode = replyMode || currentSession?.mode || 'supervised';
  const manualPack = data?.manualPack ?? null;
  const hasOtherManualPack = Boolean(
    manualPack && (!currentSession?.sessionPackHash || manualPack.hash !== currentSession.sessionPackHash)
  );

  const refresh = useCallback(async (quiet = false) => {
    try {
      const res = await get<AgentStatus>('/api/automation/status');
      // Hold the previous session while a send is in flight so a transient
      // null status does not flash the empty "Start conversation" state.
      setData((prev) => (
        sendingRef.current > 0 && !res.session && prev?.session
          ? { ...res, session: prev.session }
          : res
      ));
      setLoadErr('');
    } catch (cause) {
      if (!quiet) errToast(cause);
      setLoadErr('Automation status unavailable.');
    }
  }, [errToast]);

  const fetchTranscript = useCallback(async (file: string) => {
    try {
      const res = await get<{ file: string; events: AgentEvent[] }>(
        `/api/automation/transcript?file=${encodeURIComponent(file)}`);
      setEvents(res.events);
    } catch {
      /* transient: next SSE event retries */
    }
  }, []);

  const scheduleTranscript = useCallback((file: string) => {
    if (fetchTimer.current !== null) window.clearTimeout(fetchTimer.current);
    fetchTimer.current = window.setTimeout(() => {
      fetchTimer.current = null;
      void fetchTranscript(file);
    }, 250);
  }, [fetchTranscript]);

  useEffect(() => {
    void refresh();
    return () => {
      if (fetchTimer.current !== null) window.clearTimeout(fetchTimer.current);
    };
  }, [refresh]);

  useEffect(() => {
    const un = subscribe<{ session?: AgentSession }>('automation', (payload) => {
      if (payload?.session) {
        let shouldFetchTranscript = true;
        setData((prev) => {
          const old = prev?.session;
          const next = payload.session!;
          if (old && old.id === next.id
              && old.status === next.status
              && old.turns === next.turns
              && old.lastBlock === next.lastBlock
              && (old.streamText ?? '') !== (next.streamText ?? '')) {
            shouldFetchTranscript = false;
          }
          return prev ? { ...prev, session: next } : prev;
        });
        if (!payload.session.id) return;
        const name = `${payload.session.id}.jsonl`;
        if (!viewedFile || viewedFile === name) {
          if (name !== transcriptRef.current) {
            transcriptRef.current = name;
            setEvents([]);
            shouldFetchTranscript = true;
          }
          if (shouldFetchTranscript) scheduleTranscript(name);
        }
      } else {
        void refresh(true);
      }
    });
    return un;
  }, [subscribe, refresh, scheduleTranscript, viewedFile]);

  useEffect(() => {
    if (!currentTranscriptFile) return;
    if (currentTranscriptFile !== transcriptRef.current) {
      transcriptRef.current = currentTranscriptFile;
      void fetchTranscript(currentTranscriptFile);
    }
  }, [currentTranscriptFile, fetchTranscript]);

  useEffect(() => {
    if (!active) return undefined;
    const t = window.setInterval(() => void refresh(true), 2000);
    return () => window.clearInterval(t);
  }, [active, refresh]);

  useEffect(() => {
    if (!data) return;
    const raw = getPrefJson<Record<string, string>>('automation.form', {});
    if (!raw.provider && data.defaults.provider) {
      setPrefJson('automation.form', { ...raw, provider: data.defaults.provider, model: data.defaults.model });
    }
  }, [data]);

  useEffect(() => {
    setReplyMode('');
    setHandoverChoice('auto');
  }, [currentSession?.id, currentSession?.mode, currentSession?.turns, manualPack?.hash]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && railOpen) setRailOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [railOpen]);

  const ejectToManual = useCallback(async (block: string): Promise<boolean> => {
    let markedEjected = true;
    try {
      await post('/api/automation/eject', {
        transcript: currentTranscriptFile,
        block,
      });
    } catch (cause) {
      markedEjected = false;
      const detail = cause instanceof Error ? cause.message : String(cause);
      toast(`Loaded into Run, but session could not be marked ejected: ${detail}`, 'err');
    }
    runCommand('run:loadAiscan', block);
    onNavigate('run');
    return markedEjected;
  }, [currentTranscriptFile, toast, runCommand, onNavigate]);

  const resolveProviderAndModel = useCallback(() => {
    const raw = getPrefJson<Record<string, string>>('automation.form', {});
    const provider = raw.provider || data?.defaults.provider || '';
    const model = raw.model || (provider === data?.defaults.provider ? data?.defaults.model : '') || '';
    return { provider, model, mode: raw.mode || 'supervised' };
  }, [data]);

  const updateFormPref = useCallback((patch: Partial<Record<'provider' | 'model' | 'mode', string>>) => {
    const raw = getPrefJson<Record<string, string>>('automation.form', {});
    setPrefJson('automation.form', { ...raw, ...patch });
    setPrefTick((n) => n + 1);
  }, []);

  const cacheModels = useCallback((prov: string, list: string[]) => {
    setModelsByProvider((prev) => ({ ...prev, [prov]: list }));
  }, []);

  const switchProvider = useCallback((nextProvider: string) => {
    const picked = (data?.providers ?? []).find((p) => p.name === nextProvider);
    const nextModel = picked?.model || (nextProvider === data?.defaults.provider ? data?.defaults.model : '') || '';
    updateFormPref({ provider: nextProvider, model: nextModel });
    setSwitcherFilter('');
    setModelsErr('');
  }, [data, updateFormPref]);

  const fetchSwitcherModels = useCallback(async (prov: string, quiet = false) => {
    if (!prov || modelsBusy) return;
    setModelsBusy(true);
    setModelsErr('');
    autoFetchedRef.current.add(prov);
    try {
      const res = await post<{ models: string[] }>('/api/automation/models', { provider: prov });
      cacheModels(prov, res.models);
      if (!quiet) {
        toast(res.models.length
          ? `Fetched ${res.models.length} official model(s).`
          : 'No models returned — type a model id.',
        res.models.length ? 'ok' : 'info');
      }
    } catch (cause) {
      if (activeSwitcherProvRef.current === prov) {
        setModelsErr(cause instanceof Error ? cause.message : 'Failed to fetch models.');
      }
      if (!quiet) errToast(cause);
    } finally {
      setModelsBusy(false);
    }
  }, [modelsBusy, cacheModels, toast, errToast]);

  const saveSwitcherDefault = useCallback(async (prov: string, mod: string) => {
    if (!prov || !mod.trim() || busy) {
      toast('Pick a provider and model first.', 'err');
      return;
    }
    setBusy('save-default');
    try {
      await post('/api/automation/setup', {
        provider: prov,
        model: mod.trim(),
        makeDefault: true,
      });
      toast(`Default set to ${prov} / ${mod.trim()}`, 'ok');
      await refresh(true);
    } catch (cause) {
      errToast(cause);
    } finally {
      setBusy('');
    }
  }, [busy, toast, errToast, refresh]);

  const openTranscript = useCallback((item: AgentTranscriptItem) => {
    setViewedFile(item.file);
    setViewedMeta(item);
    transcriptRef.current = item.file;
    setRailOpen(false);
    void fetchTranscript(item.file);
  }, [fetchTranscript]);

  const resume = (file: string) => {
    const doResume = async () => {
      const { provider, model, mode } = resolveProviderAndModel();
      if (!provider) {
        toast('Pick a provider before resuming.', 'err');
        setComposerTab('task');
        return;
      }
      setViewedFile(file);
      setViewedMeta(null);
      await post('/api/automation/resume', {
        provider,
        model,
        mode,
        transcript: file,
        handover: file === currentTranscriptFile ? handoverChoice : 'auto',
      });
      setHandoverChoice('auto');
      toast('Session resumed.', 'ok');
      await refresh(true);
    };
    setBusy(`resume:${file}`);
    doResume().catch(errToast).finally(() => setBusy(''));
  };

  const cancelRun = () => {
    const doCancel = async () => {
      await post('/api/automation/cancel', {});
      toast('Session cancelled.', 'info');
      await refresh(true);
    };
    setBusy('cancel');
    doCancel().catch(errToast).finally(() => setBusy(''));
  };

  const dispatchReply = async (
    body: Record<string, unknown>,
    snapshotText: string,
    go: boolean,
  ) => {
    sendingRef.current += 1;
    setSendingCount((count) => count + 1);
    setRetryPayload(null);
    try {
      await post('/api/automation/reply', body);
      setViewedFile(String(body.transcript));
      setViewedMeta(null);
      await refresh(true);
    } catch (cause) {
      setRetryPayload({ body, text: snapshotText, go });
      throw cause;
    } finally {
      sendingRef.current -= 1;
      setSendingCount((count) => Math.max(0, count - 1));
    }
  };

  const sendReply = (go = false) => {
    if (!currentTranscriptFile) {
      setComposerTab('task');
      return;
    }
    const { provider, model } = resolveProviderAndModel();
    if (!provider) {
      toast('Set up a provider first (Tools rail).', 'err');
      setRailOpen(true);
      return;
    }
    const onDemand = buildOnDemandPayload(staged);
    const text = replyText.trim();
    if (!go && !text && !onDemand) {
      toast('Write a message or attach context first.', 'err');
      return;
    }
    const body: Record<string, unknown> = {
      transcript: currentTranscriptFile,
      text,
      go,
      provider,
      model,
      handover: handoverChoice,
    };
    if (replyMode) body.mode = replyMode;
    if (onDemand) body.onDemand = onDemand;
    const snapshotText = replyText;
    // Free the composer and re-enable Send before the network round-trip.
    setReplyText('');
    setStaged(EMPTY_OD_SNAPSHOT);
    setReplyMode('');
    setHandoverChoice('auto');
    if (inputRef.current) inputRef.current.style.height = '';
    const run = async () => {
      if (waitingApproval) {
        await post('/api/automation/approve', { action: 'decline' });
        for (let i = 0; i < 20; i++) {
          const st = await get<AgentStatus>('/api/automation/status');
          if (!st.session || !AGENT_ACTIVE_STATUSES.has(st.session.status)) break;
          await new Promise((r) => window.setTimeout(r, 100));
        }
      }
      await dispatchReply(body, snapshotText, go);
    };
    run().catch(errToast);
  };

  const retrySend = () => {
    if (!retryPayload) return;
    const { body, text: snapshotText, go } = retryPayload;
    setRetryPayload(null);
    void dispatchReply(body, snapshotText, go).catch(errToast);
  };

  const addFile = (path: string, start: string, end: string, approxTokens?: number): boolean => {
    const sNum = start.trim() ? Number(start) : undefined;
    const eNum = end.trim() ? Number(end) : sNum;
    if (sNum !== undefined && (!Number.isInteger(sNum) || sNum < 1)) {
      toast('Start line must be a positive integer.', 'err');
      return false;
    }
    if (eNum !== undefined && sNum !== undefined && (!Number.isInteger(eNum) || eNum < sNum)) {
      toast('End line must be >= start line.', 'err');
      return false;
    }
    if (staged.files.length >= 40) {
      toast('Maximum 40 files attached per turn.', 'err');
      return false;
    }
    if (staged.files.some((f) => f.path === path && f.start === sNum && f.end === eNum)) {
      toast('That file slice is already attached.', 'info');
      return false;
    }
    setStaged((prev) => ({
      ...prev,
      files: [...prev.files, { path, start: sNum, end: eNum, approxTokens }],
    }));
    return true;
  };

  const toggleSkill = (name: string, approxTokens?: number) => {
    setStaged((prev) => ({
      ...prev,
      skills: prev.skills.some((s) => s.name === name)
        ? prev.skills.filter((s) => s.name !== name)
        : [...prev.skills, { name, approxTokens }],
    }));
  };

  const toggleSection = (sec: OdSection) => {
    setStaged((prev) => ({
      ...prev,
      sections: prev.sections.some((s) => s.id === sec.id)
        ? prev.sections.filter((s) => s.id !== sec.id)
        : [...prev.sections, sec],
    }));
  };

  const addMemQuery = (q: string): boolean => {
    const clean = q.trim();
    if (!clean || clean.length > 200) return false;
    if (staged.memQueries.length >= 10 || staged.memQueries.includes(clean)) return false;
    setStaged((prev) => ({ ...prev, memQueries: [...prev.memQueries, clean] }));
    return true;
  };

  const enabled = Boolean(data?.enabled);
  const transcripts = data?.transcripts ?? [];
  const providers = data?.providers ?? [];
  const saved = resolveProviderAndModel();
  const activeProv = providers.find((p) => p.name === saved.provider);
  const activeModels = modelsByProvider[saved.provider] ?? [];
  const switcherFiltered = switcherFilter.trim()
    ? activeModels.filter((m) => m.toLowerCase().includes(switcherFilter.trim().toLowerCase()))
    : activeModels;
  const activeCanFetch = Boolean(activeProv && (activeProv.key_source !== 'none' || activeProv.public_models));
  activeSwitcherProvRef.current = saved.provider;

  const startModelsVisible = emptyTab === 'new' || transcripts.length === 0;

  useEffect(() => {
    if ((!switcherOpen && !startModelsVisible) || !enabled || !saved.provider || !activeCanFetch) return;
    if (activeModels.length > 0 || autoFetchedRef.current.has(saved.provider)) return;
    void fetchSwitcherModels(saved.provider, true);
  }, [switcherOpen, startModelsVisible, enabled, saved.provider, activeCanFetch, activeModels.length, fetchSwitcherModels]);

  const providerReady = providers.some((p) => p.name === saved.provider && p.key_source !== 'none');
  const totalStaged = countOdItems(staged);
  const odTokens = estimateOdTokens(staged);
  const showGoBar = Boolean(
    enabled && currentSession && !active
    && currentSession.mode === 'plan-only'
    && (currentSession.status === 'waiting_input' || currentSession.status === 'plan_only' || currentSession.status === 'paused'),
  );
  const showStatusBanner = Boolean(
    enabled && currentSession && !active && currentSession.reason && (
      currentSession.status === 'paused'
      || currentSession.status === 'loop_detected'
      || currentSession.status === 'budget'
      || currentSession.status === 'error'
    ),
  );
  const shortWorkflow = currentSession?.workflow === 'continue'
    ? 'Continue'
    : currentSession?.workflow === 'start'
      ? 'Start'
      : 'Task';

  return (
    <section className="view-pane agent-pane" aria-labelledby="agent-title">
      <h1 id="agent-title" className="sr-only">Agent</h1>

      <div className="agent-toolbar">
        <div className="agent-toolbar-left">
          <button type="button" className="ib" aria-label="Refresh" title="Refresh automation status"
            onClick={() => void refresh()}><RefreshCw size={16} /></button>
          {currentSession ? (
            <>
              <span className="chip accent agent-toolbar-chip" title={workflowLabel(currentSession.workflow)}>
                {shortWorkflow}
              </span>
              <span className={`${agentStatusChip(currentSession.status)} agent-toolbar-chip`} title={agentStatusLabel(currentSession.status)}>
                {agentStatusLabel(currentSession.status)}
              </span>
              <span className="agent-toolbar-goal" title={currentSession.goal}>{currentSession.goal}</span>
            </>
          ) : (
            <span className={`chip ${enabled ? 'ok' : 'warn'} agent-toolbar-chip`}>{enabled ? 'ready' : 'disabled'}</span>
          )}
        </div>
        <div className="agent-toolbar-right">
          {data && enabled && (
            <button type="button" className={`chip agent-model-btn ${switcherOpen ? 'accent' : ''}`}
              title={saved.provider ? `Switch provider or model (${saved.provider}${saved.model ? ` / ${saved.model}` : ''})` : 'Switch provider or model'}
              aria-expanded={switcherOpen}
              onClick={() => setSwitcherOpen((v) => !v)}>
              <Cpu size={14} />
              <span className="agent-model-label">
                {saved.provider ? (
                  <>
                    <span className="agent-model-prov">{saved.provider}{saved.model ? ' / ' : ''}</span>
                    <span>{saved.model || ''}</span>
                  </>
                ) : 'Set model'}
              </span>
            </button>
          )}
          {active && (
            <button type="button" className="ib danger" title="Stop agent" aria-label="Stop"
              disabled={busy === 'cancel'} onClick={cancelRun}>
              <Square size={16} />
            </button>
          )}
          <button type="button" className={`ib ${railOpen ? 'is-on' : ''}`}
            aria-label="Toggle tools and setup" aria-expanded={railOpen} title="Tools, provider setup & history"
            onClick={() => setRailOpen((v) => !v)}><PanelRight size={16} /></button>
          <button type="button" className="btn primary small agent-new-btn" title="New conversation"
            disabled={!enabled || running || Boolean(busy)}
            onClick={() => setComposerTab('task')}>
            <Plus size={16} /><span className="lbl">New</span>
          </button>
        </div>
      </div>

      {switcherOpen && data && enabled && (
        <div className="agent-switcher" role="region" aria-label="Quick provider and model switcher">
          <div className="agent-switcher-row">
            <Select className="input" aria-label="Active provider" value={saved.provider}
              onChange={(v) => switchProvider(v)}
              options={[
                { value: '', label: 'Provider…' },
                ...providers.map((p) => ({
                  value: p.name,
                  label: `${p.name}${p.key_source === 'none' ? (p.public_models ? ' (public models)' : ' (no key)') : ''}`,
                })),
              ]} />
            <button type="button" className="ib" title="Fetch official models" aria-label="Fetch models"
              disabled={!saved.provider || modelsBusy}
              onClick={() => void fetchSwitcherModels(saved.provider)}>
              <RefreshCw size={16} className={modelsBusy ? 'is-spin' : ''} />
            </button>
            <button type="button" className="ib primary" title="Save as default provider & model"
              aria-label="Save as default"
              disabled={!saved.provider || !saved.model.trim() || Boolean(busy)}
              onClick={() => void saveSwitcherDefault(saved.provider, saved.model)}>
              <Save size={16} />
            </button>
            <button type="button" className="ib" title="Close switcher" aria-label="Close switcher"
              onClick={() => setSwitcherOpen(false)}>
              <X size={16} />
            </button>
          </div>
          <div className="agent-switcher-row">
            <input className="input agent-switcher-model" aria-label="Active model"
              value={saved.model}
              placeholder={activeProv?.model || 'Model id…'}
              disabled={!saved.provider}
              onChange={(e) => updateFormPref({ model: e.target.value })} />
            {activeModels.length > 15 && (
              <input className="input" aria-label="Filter official models"
                value={switcherFilter}
                placeholder="Filter…"
                onChange={(e) => setSwitcherFilter(e.target.value)} />
            )}
            {activeModels.length > 0 && (
              <Select className="input agent-switcher-select" aria-label="Official models"
                value={switcherFiltered.includes(saved.model) ? saved.model : ''}
                onChange={(v) => { if (v) updateFormPref({ model: v }); }}
                options={[
                  { value: '', label: switcherFiltered.length ? `Official (${switcherFiltered.length})…` : 'No match' },
                  ...switcherFiltered.map((m) => ({ value: m, label: m })),
                ]} />
            )}
          </div>
          {saved.provider && activeModels.length === 0 && !modelsBusy && !activeCanFetch && (
            <p className="agent-hint agent-switcher-hint">
              No API key saved for {saved.provider} — paste one in Tools &amp; Setup to fetch official models, or type a model id.
            </p>
          )}
          {modelsErr && (
            <p className="agent-hint err-text agent-switcher-hint">{modelsErr}</p>
          )}
        </div>
      )}

      <div className={`agent-body ${railOpen ? 'rail-open' : ''}`}>
        <div className="agent-main">
          {loadErr && <div className="banner err">{loadErr}</div>}
          {data?.settingsError && <div className="banner err">Settings error: {data.settingsError}</div>}

          {data && !enabled && (
            <div className="agent-empty">
              <Bot size={30} />
              <h2>Automation is disabled for this project</h2>
              <p>
                Set <code>&quot;automation&quot;: &#123; &quot;enabled&quot;: true &#125;</code> in <code>ai/config.json</code> by hand,
                then refresh. It is deliberately not settable from <code>.aiscan</code> or this view.
              </p>
              <button type="button" className="btn small"
                onClick={() => void copyWithFallback('"automation": {\n  "enabled": true\n},', 'Nested config snippet copied — paste into ai/config.json')}>
                <ClipboardCopy size={14} />Copy config snippet
              </button>
            </div>
          )}

          {data && enabled && !currentSession && (
            <div className="agent-empty">
              <Bot size={28} />
              <h2>Start a conversation</h2>
              <p>
                {providerReady
                  ? 'Pick a workflow or jump back into a recent conversation.'
                  : 'Set up a provider key in Tools, or import a manual reply (turn 1 runs without a key).'}
              </p>
              {transcripts.length > 0 && (
                <div className="agent-seg-tabs agent-empty-tabs" role="tablist" aria-label="Agent home views">
                  <button type="button" role="tab" aria-selected={emptyTab === 'new'}
                    className={emptyTab === 'new' ? 'is-on' : ''}
                    onClick={() => setEmptyTab('new')}>
                    <span>New</span>
                  </button>
                  <button type="button" role="tab" aria-selected={emptyTab === 'history'}
                    className={emptyTab === 'history' ? 'is-on' : ''}
                    onClick={() => setEmptyTab('history')}>
                    <span>History</span>
                    <span className="agent-tab-count">{transcripts.length}</span>
                  </button>
                </div>
              )}
              {(emptyTab === 'new' || transcripts.length === 0) ? (
                <>
                  {providers.length > 0 && (
                    <div className="agent-switcher agent-empty-model" role="group" aria-label="Provider and model">
                      <div className="agent-switcher-row">
                        <Select className="input" aria-label="Active provider" value={saved.provider}
                          onChange={(v) => switchProvider(v)}
                          options={[
                            { value: '', label: 'Select provider…' },
                            ...providers.map((p) => ({
                              value: p.name,
                              label: `${p.name}${p.key_source === 'none' ? (p.public_models ? ' (public models)' : ' (no key)') : ''}`,
                            })),
                          ]} />
                        <button type="button" className="ib" title="Fetch official models" aria-label="Fetch models"
                          disabled={!saved.provider || modelsBusy}
                          onClick={() => void fetchSwitcherModels(saved.provider)}>
                          <RefreshCw size={16} className={modelsBusy ? 'is-spin' : ''} />
                        </button>
                        <button type="button" className="ib primary" title="Save as default provider & model"
                          aria-label="Save as default"
                          disabled={!saved.provider || !saved.model.trim() || Boolean(busy)}
                          onClick={() => void saveSwitcherDefault(saved.provider, saved.model)}>
                          <Save size={16} />
                        </button>
                      </div>
                      <div className="agent-switcher-row">
                        <input className="input agent-switcher-model" aria-label="Active model"
                          value={saved.model}
                          placeholder={activeProv?.model || 'Model id…'}
                          disabled={!saved.provider}
                          onChange={(e) => updateFormPref({ model: e.target.value })} />
                        {activeModels.length > 15 && (
                          <input className="input" aria-label="Filter official models"
                            value={switcherFilter}
                            placeholder="Filter official models…"
                            onChange={(e) => setSwitcherFilter(e.target.value)} />
                        )}
                        {activeModels.length > 0 && (
                          <Select className="input agent-switcher-select" aria-label="Official models"
                            value={switcherFiltered.includes(saved.model) ? saved.model : ''}
                            onChange={(v) => { if (v) updateFormPref({ model: v }); }}
                            options={[
                              { value: '', label: switcherFiltered.length ? `Official (${switcherFiltered.length})…` : 'No matching official models' },
                              ...switcherFiltered.map((m) => ({ value: m, label: m })),
                            ]} />
                        )}
                      </div>
                      {saved.provider && activeModels.length === 0 && !modelsBusy && !activeCanFetch && (
                        <p className="agent-hint agent-switcher-hint">
                          No API key saved for {saved.provider} — add one in Tools &amp; Setup to fetch official models, or type a model id.
                        </p>
                      )}
                      {modelsErr && (
                        <p className="agent-hint err-text agent-switcher-hint">{modelsErr}</p>
                      )}
                    </div>
                  )}
                  <div className="agent-starter-grid">
                    <button type="button" className="agent-starter-card" disabled={active}
                      onClick={() => setComposerTab('continue')}>
                      <RefreshCw size={18} />
                      <strong>Continue Project</strong>
                      <span>Reads handover, tasks &amp; memories in Plan mode</span>
                    </button>
                    <button type="button" className="agent-starter-card" disabled={active}
                      onClick={() => setComposerTab('start')}>
                      <Compass size={18} />
                      <strong>Start New Project</strong>
                      <span>Guided Q&amp;A scoping → written plan → GO</span>
                    </button>
                    <button type="button" className="agent-starter-card" disabled={active}
                      onClick={() => setComposerTab('task')}>
                      <Play size={18} />
                      <strong>New Task</strong>
                      <span>Run from latest pack with optional context &amp; skills</span>
                    </button>
                    <button type="button" className="agent-starter-card" disabled={active}
                      onClick={() => setComposerTab('import')}>
                      <ClipboardPaste size={18} />
                      <strong>Import Reply</strong>
                      <span>Paste a manual AI reply &amp; continue here</span>
                    </button>
                  </div>
                  {!providerReady && (
                    <button type="button" className="btn" onClick={() => { setRailTab('setup'); setRailOpen(true); }}>
                      Set up a provider
                    </button>
                  )}
                </>
              ) : (
                <div className="agent-history-list agent-history-wide">
                  {transcripts.map((t) => {
                    const wf = t.workflow === 'continue' ? 'Continue' : t.workflow === 'start' ? 'Start' : 'Task';
                    return (
                      <div key={t.file} className="agent-history-row">
                        <div className="agent-history-top">
                          <span className={agentStatusChip(t.status)}>{agentStatusLabel(t.status)}</span>
                          <span className="agent-history-meta" title={`${workflowLabel(t.workflow)} · ${modeLabel(t.mode)} · ${t.turns}t · ${t.totalTokens.toLocaleString()} tok · session cost ${formatAgentCostTotal(t.costTotal, t.pricedTurns, t.unpricedTurns)}`}>
                            {wf} · {modeLabel(t.mode)} · {t.turns}t · {t.totalTokens.toLocaleString()} tok · {formatAgentCostTotal(t.costTotal, t.pricedTurns, t.unpricedTurns)}
                          </span>
                          <span className="spacer" />
                          <button type="button" className="ib small" title="Resume conversation" aria-label="Resume"
                            disabled={running || Boolean(busy)}
                            onClick={() => resume(t.file)}><Play size={14} /></button>
                        </div>
                        <button type="button" className="agent-history-open" onClick={() => openTranscript(t)} title={t.goal}>
                          <div className="agent-history-goal">{t.goal || t.file}</div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {currentSession && (
            <>
              <AgentTimeline
                session={currentSession}
                events={events}
                hideLastEndReason={showStatusBanner}
                onEject={ejectToManual}
                onDeclineAndReply={() => {
                  window.setTimeout(() => inputRef.current?.focus(), 60);
                }}
              />

              {enabled && (
                <div className="agent-dock">
                  {showStatusBanner && (
                    <div className={`agent-status-banner ${currentSession.status === 'error' ? 'is-err' : 'is-warn'}`}>
                      <span>
                        <strong>{agentStatusLabel(currentSession.status)}:</strong> {currentSession.reason}
                      </span>
                    </div>
                  )}

                  {!active && hasOtherManualPack && manualPack && (
                    <div className="agent-go-bar" role="region" aria-label="Manual pack handover">
                      <span>
                        Manual pack ({manualPack.scope.length ? manualPack.scope.slice(0, 3).join(', ') : manualPack.label}):
                      </span>
                      <button type="button"
                        className={`btn small${handoverChoice === 'auto' ? ' primary' : ''}`}
                        title="Adopt manual pack automatically on eject or overlapping files"
                        disabled={Boolean(busy)}
                        onClick={() => setHandoverChoice('auto')}>
                        <span>Auto</span>
                      </button>
                      <button type="button"
                        className={`btn small${handoverChoice === 'manual' ? ' primary' : ''}`}
                        title="Hand over latest manual pack into this agent session"
                        disabled={Boolean(busy)}
                        onClick={() => setHandoverChoice('manual')}>
                        <span>Use manual</span>
                      </button>
                      <button type="button"
                        className={`btn small${handoverChoice === 'session' ? ' primary' : ''}`}
                        title="Keep this session's own pack and ignore manual scans"
                        disabled={Boolean(busy)}
                        onClick={() => setHandoverChoice('session')}>
                        <span>Keep session</span>
                      </button>
                    </div>
                  )}

                  {showGoBar && (
                    <div className="agent-go-bar">
                      <span>Plan mode — review before running.</span>
                      <button type="button" className="btn primary small" disabled={Boolean(busy)}
                        onClick={() => sendReply(true)}>
                        <Rocket size={16} /><span>{busy === 'go' ? 'Executing…' : 'GO'}</span>
                      </button>
                    </div>
                  )}

                  <ContextChips
                    staged={staged}
                    onRemoveFile={(i) => setStaged((p) => ({ ...p, files: p.files.filter((_, idx) => idx !== i) }))}
                    onRemoveSkill={(i) => setStaged((p) => ({ ...p, skills: p.skills.filter((_, idx) => idx !== i) }))}
                    onRemoveSection={(i) => setStaged((p) => ({ ...p, sections: p.sections.filter((_, idx) => idx !== i) }))}
                    onRemoveMemQuery={(i) => setStaged((p) => ({ ...p, memQueries: p.memQueries.filter((_, idx) => idx !== i) }))}
                    onClearGuide={() => setStaged((p) => ({ ...p, guide: '' }))}
                  />

                  {(sendingCount > 0 || retryPayload) && (
                    <div role="status" aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5, margin: '2px 0 6px' }}>
                      {sendingCount > 0 && (
                        <span style={{ color: 'var(--muted)' }}>Sending…</span>
                      )}
                      {retryPayload && (
                        <>
                          <span style={{ color: 'var(--danger, #d9534f)' }}>
                            Send failed{retryPayload.text ? ` — ${retryPayload.text.slice(0, 60)}${retryPayload.text.length > 60 ? '…' : ''}` : ''}
                          </span>
                          <button type="button" className="btn small primary" onClick={retrySend}>
                            <RefreshCw size={14} /><span>Retry</span>
                          </button>
                          <button type="button" className="btn small" onClick={() => setRetryPayload(null)}>
                            <X size={14} /><span>Dismiss</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  <div className="agent-reply-box">
                    <textarea
                      ref={inputRef}
                      className="agent-reply-input"
                      rows={1}
                      value={replyText}
                      disabled={running || Boolean(busy)}
                      placeholder={
                        running
                          ? 'Agent is working…'
                          : waitingApproval
                            ? 'Approve above, or type feedback to decline & redirect…'
                            : currentSession.mode === 'plan-only'
                              ? 'Ask a question, refine the plan, or click GO…'
                              : 'Reply, give feedback, or attach context…'
                      }
                      aria-label="Reply to agent"
                      onChange={(e) => {
                        setReplyText(e.target.value);
                        const el = e.currentTarget;
                        el.style.height = 'auto';
                        el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) {
                          e.preventDefault();
                          if (!running && !busy && (replyText.trim() || totalStaged > 0)) {
                            sendReply(false);
                          }
                        }
                      }}
                    />
                    <div className="agent-reply-bar">
                      <button type="button" className="ib" disabled={running}
                        title="Attach context (files, sections, memory)" aria-label="Attach context"
                        onClick={() => setPickerTab('files')}>
                        <Plus size={16} />
                      </button>
                      <button type="button" className="ib" disabled={running}
                        title="Attach a skill" aria-label="Attach skill"
                        onClick={() => setPickerTab('skills')}>
                        <Sparkles size={16} />
                      </button>
                      <button type="button" className="ib" disabled={running}
                        title="Attach a file slice" aria-label="Attach file"
                        onClick={() => setPickerTab('files')}>
                        <FileCode2 size={16} />
                      </button>
                      {totalStaged > 0 && (
                        <span className="chip accent">~{odTokens.toLocaleString()}t</span>
                      )}
                      <span className="spacer" />
                      <Select
                        className="agent-mode-pill"
                        aria-label="Execution mode"
                        value={effectiveMode}
                        disabled={running}
                        size="sm"
                        options={[
                          { value: 'plan-only', label: 'Plan' },
                          { value: 'supervised', label: 'Supervised' },
                          { value: 'autopilot', label: 'Autopilot' },
                        ]}
                        onChange={(next) => setReplyMode(next as typeof effectiveMode)}
                      />
                      {running ? (
                        <button type="button" className="ib danger" title="Stop agent" aria-label="Stop"
                          disabled={busy === 'cancel'} onClick={cancelRun}>
                          <Square size={16} />
                        </button>
                      ) : (
                        <button type="button" className="ib primary"
                          title={waitingApproval ? 'Decline pending & send reply' : 'Send reply'}
                          aria-label={waitingApproval ? 'Redirect' : 'Send'}
                          disabled={Boolean(busy) || (!replyText.trim() && totalStaged === 0)}
                          onClick={() => sendReply(false)}>
                          <Send size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <aside className="agent-rail" aria-label="Agent tools">
          <div className="agent-rail-top">
            <div className="agent-rail-head">
              <strong>Tools &amp; Setup</strong>
              <button type="button" className="ib small" aria-label="Close rail" title="Close"
                onClick={() => setRailOpen(false)}><X size={16} /></button>
            </div>
            <div className="agent-seg-tabs" role="tablist" aria-label="Tools and setup sections">
              <button type="button" role="tab" aria-selected={railTab === 'setup'}
                className={railTab === 'setup' ? 'is-on' : ''}
                onClick={() => setRailTab('setup')}>
                <span>Setup</span>
              </button>
              <button type="button" role="tab" aria-selected={railTab === 'history'}
                className={railTab === 'history' ? 'is-on' : ''}
                onClick={() => setRailTab('history')}>
                <span>History</span>
                {transcripts.length > 0 && <span className="agent-tab-count">{transcripts.length}</span>}
              </button>
            </div>
          </div>

          {railTab === 'setup' ? (
            <div className="agent-rail-panel" role="tabpanel" aria-label="Setup">
              {currentSession && (
                <div className="agent-session-meta">
                  <div className="agent-meta-row">
                    <span className="muted">Workflow</span>
                    <span className="agent-meta-val">{workflowLabel(currentSession.workflow)}</span>
                  </div>
                  <div className="agent-meta-row">
                    <span className="muted">Model</span>
                    <span className="mono agent-meta-model" title={`${currentSession.provider || 'manual'}${currentSession.model ? ` / ${currentSession.model}` : ''}`}>
                      {currentSession.provider || 'manual'}{currentSession.model ? ` / ${currentSession.model}` : ''}
                    </span>
                  </div>
                  <div className="agent-meta-row">
                    <span className="muted">Turns</span>
                    <span className="agent-meta-val">{currentSession.turns}</span>
                  </div>
                  <div className="agent-meta-row">
                    <span className="muted">Tokens</span>
                    <span className="agent-meta-right">
                      <span className="agent-meta-val"
                        title={currentSession.missingUsageTurns
                          ? `${currentSession.totalTokens.toLocaleString()} reported tok; ${currentSession.missingUsageTurns} turn(s) omitted usage${currentSession.estimatedTokens ? ` (~${currentSession.estimatedTokens.toLocaleString()} est)` : ''}`
                          : `${currentSession.totalTokens.toLocaleString()} reported tokens`}>
                        {currentSession.totalTokens.toLocaleString()} tok
                        {currentSession.estimatedTokens ? ` + ~${currentSession.estimatedTokens.toLocaleString()} est` : ''}
                      </span>
                      {currentSession.lastBlock && (
                        <button type="button" className="ib tiny" title="Open last block in Run" aria-label="Open last block in Run"
                          onClick={() => ejectToManual(currentSession.lastBlock)}>
                          <ExternalLink size={13} />
                        </button>
                      )}
                    </span>
                  </div>
                  {(currentSession.turns > 0 || currentSession.costTotal) && (
                    <>
                      <div className="agent-meta-row">
                        <span className="muted">Last turn</span>
                        <span className="agent-meta-val"
                          title={currentSession.lastCost?.source
                            ? `Rate source: ${currentSession.lastCost.source}`
                            : 'No explicit provider/user rate or missing token usage for the last turn'}>
                          {currentSession.lastCost ? formatAgentCost(currentSession.lastCost) : 'unpriced'}
                        </span>
                      </div>
                      <div className="agent-meta-row">
                        <span className="muted">Session cost</span>
                        <span className="agent-meta-val"
                          title={`${currentSession.pricedTurns ?? 0} priced, ${currentSession.unpricedTurns ?? 0} unpriced${(currentSession.unpricedTurns ?? 0) > 0 ? ' — add per-model rates in automation.json for unpriced models' : ''}`}>
                          {formatAgentCostTotal(
                            currentSession.costTotal,
                            currentSession.pricedTurns,
                            currentSession.unpricedTurns)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}

              {data && (
                <AgentProviderSetup
                  providers={providers}
                  provider={saved.provider}
                  model={saved.model}
                  defaultProvider={data.defaults.provider}
                  defaultModel={data.defaults.model}
                  cachedModels={modelsByProvider[saved.provider]}
                  onModelsFetched={cacheModels}
                  onProvider={switchProvider}
                  onModel={(model) => updateFormPref({ model })}
                  onChanged={refresh}
                />
              )}
              {data && enabled && (
                <AgentRolePresets
                  providers={providers}
                  roles={data.roles}
                  defaults={data.defaults}
                  modelsByProvider={modelsByProvider}
                  onModelsFetched={cacheModels}
                  onChanged={refresh}
                />
              )}
            </div>
          ) : (
            <div className="agent-rail-panel" role="tabpanel" aria-label="History">
              {transcripts.length === 0 ? (
                <p className="agent-hint agent-tab-empty">No saved conversations yet.</p>
              ) : (
                <div className="agent-history-list">
                  {transcripts.map((t) => {
                    const isCurrent = currentTranscriptFile === t.file;
                    const wf = t.workflow === 'continue' ? 'Continue' : t.workflow === 'start' ? 'Start' : 'Task';
                    return (
                      <div key={`rail-${t.file}`}
                        className={`agent-history-row ${isCurrent ? 'is-current' : ''}`}
                        aria-current={isCurrent ? 'true' : undefined}>
                        <div className="agent-history-top">
                          <span className={agentStatusChip(t.status)}>{agentStatusLabel(t.status)}</span>
                          <span className="agent-history-meta" title={`${workflowLabel(t.workflow)} · ${t.turns}t · ${t.totalTokens.toLocaleString()} tok · session cost ${formatAgentCostTotal(t.costTotal, t.pricedTurns, t.unpricedTurns)}`}>
                            {wf} · {t.turns}t · {t.totalTokens.toLocaleString()} tok · {formatAgentCostTotal(t.costTotal, t.pricedTurns, t.unpricedTurns)}
                          </span>
                          <span className="spacer" />
                          <button type="button" className="ib small" title="Resume conversation" aria-label="Resume"
                            disabled={running || Boolean(busy)}
                            onClick={() => resume(t.file)}><Play size={14} /></button>
                        </div>
                        <button type="button" className="agent-history-open" onClick={() => openTranscript(t)} title={t.goal}>
                          <div className="agent-history-goal">{t.goal || t.file}</div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {composerTab !== null && data && (
        <AgentComposer
          data={data}
          initialTab={composerTab}
          onClose={() => setComposerTab(null)}
          onStarted={(sid) => {
            if (sid) {
              setViewedFile(`${sid}.jsonl`);
              setViewedMeta(null);
              transcriptRef.current = `${sid}.jsonl`;
              setEvents([]);
            }
            void refresh(true);
          }}
        />
      )}

      {pickerTab !== null && (
        <ContextPickerModal
          title="Attach context & skills to reply"
          initialTab={pickerTab}
          onClose={() => setPickerTab(null)}
          stagedFiles={staged.files}
          stagedSkills={staged.skills}
          stagedSections={staged.sections}
          stagedMemQueries={staged.memQueries}
          stagedGuide={staged.guide}
          totalStaged={totalStaged}
          odTokens={odTokens}
          onAddFile={addFile}
          onToggleSkill={toggleSkill}
          onToggleSection={toggleSection}
          onAddMemQuery={addMemQuery}
          onSetGuide={(guide) => setStaged((p) => ({ ...p, guide }))}
          onClearAll={() => setStaged(EMPTY_OD_SNAPSHOT)}
        />
      )}
    </section>
  );
}
