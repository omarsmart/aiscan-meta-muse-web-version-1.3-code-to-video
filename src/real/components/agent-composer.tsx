import { useEffect, useState } from 'react';
import {
  ClipboardPaste, Compass, Play, Plus, RefreshCw, Sparkles, X,
} from 'lucide-react';
import { post } from '../lib/api';
import { setPrefJson } from '../lib/prefs';
import { useToast } from '../lib/toast';
import {
  buildOnDemandPayload, countOdItems, EMPTY_OD_SNAPSHOT, estimateOdTokens,
  ContextChips, ContextPickerModal,
  type ContextPickerTab, type OdSection, type OdSnapshot,
} from './context-picker';
import { Select } from './select';
import {
  DEFAULT_AGENT_FORM, parseAgentBudget,
  type AgentFormPref, type AgentProvider, type AgentStatus, type AgentWorkflow,
} from './agent-types';

// New conversational agent session modal:
// supports Task, Project Start, Project Continue, and Import manual reply,
// with shared one-time context/skills attachment and plan-only default for
// Start/Continue so the user reviews the plan before saying GO.

type ComposerTab = AgentWorkflow | 'import';

const MODE_HINTS: Record<string, string> = {
  supervised: 'read/state blocks auto-run; writes, shell, commit and unknown blocks pause for your approval',
  'plan-only': 'conversational plan mode: asks questions & produces a plan — nothing executes until you click GO',
  autopilot: 'everything auto-runs except blocks with unknown directives (opt-in)',
};

const WORKFLOW_DESCRIPTIONS: Record<ComposerTab, string> = {
  task: 'Start from your latest context pack (or attach files/skills below).',
  start: 'Bootstrap a brand-new project: Q&A scoping → written plan → wait for GO.',
  continue: 'Resume from latest handover, rules, tasks, plan, and memories → summary → wait for GO.',
  import: 'Paste a manual AI reply (one fenced aiscan block) as turn 1, then continue here.',
};

export function AgentComposer({
  data, initialTab = 'task', onClose, onStarted,
}: {
  data: AgentStatus;
  initialTab?: ComposerTab;
  onClose: () => void;
  onStarted: (sessionId?: string) => void | Promise<void>;
}) {
  const { toast, errToast } = useToast();
  const providers = data.providers ?? [];
  const modes = data.modes?.length ? data.modes : ['supervised', 'plan-only', 'autopilot'];
  const [tab, setTab] = useState<ComposerTab>(initialTab);
  const [goal, setGoal] = useState('');
  const [importText, setImportText] = useState('');
  const targetForTab = (t: ComposerTab) => {
    const role = t === 'start' ? 'starter' : t === 'continue' ? 'continuer' : null;
    const preset = role ? data.roles?.[role] : undefined;
    if (preset?.provider) {
      return { provider: preset.provider, model: preset.model || '', role };
    }
    return { provider: data.defaults.provider || '', model: data.defaults.model || '', role: null };
  };
  const initialTarget = targetForTab(initialTab);
  const [form, setForm] = useState<AgentFormPref>(() => ({
    ...DEFAULT_AGENT_FORM,
    provider: initialTarget.provider,
    model: initialTarget.model,
    mode: initialTab === 'start' || initialTab === 'continue' ? 'plan-only' : 'supervised',
  }));
  const [providerDirty, setProviderDirty] = useState(false);
  const [modeDirty, setModeDirty] = useState(false);
  const [staged, setStaged] = useState<OdSnapshot>(EMPTY_OD_SNAPSHOT);
  const [pickerTab, setPickerTab] = useState<ContextPickerTab | null>(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (providerDirty) return;
    const next = targetForTab(tab);
    if (!form.provider && next.provider) {
      setForm((f) => ({
        ...f,
        provider: next.provider,
        model: f.model || next.model || '',
      }));
    }
  }, [tab, data.roles, data.defaults.provider, data.defaults.model, form.provider, providerDirty]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pickerTab === null) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, pickerTab]);

  const setField = (key: keyof AgentFormPref, value: string) => {
    if (key === 'provider' || key === 'model') setProviderDirty(true);
    if (key === 'mode') setModeDirty(true);
    setForm((f) => ({ ...f, [key]: value }));
  };

  const switchTab = (next: ComposerTab) => {
    setTab(next);
    setForm((f) => {
      const patch: Partial<AgentFormPref> = {};
      if (!modeDirty) {
        patch.mode = next === 'start' || next === 'continue' ? 'plan-only' : 'supervised';
      }
      if (!providerDirty) {
        const target = targetForTab(next);
        patch.provider = target.provider;
        patch.model = target.model;
      }
      return { ...f, ...patch };
    });
  };

  const selectProvider = (value: string) => {
    setProviderDirty(true);
    const picked = providers.find((p) => p.name === value);
    setForm((f) => ({
      ...f,
      provider: value,
      model: picked?.model || (value === data.defaults.provider ? data.defaults.model : '') || '',
    }));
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
    if (!clean) return false;
    if (clean.length > 200) {
      toast('Memory query must be under 200 characters.', 'err');
      return false;
    }
    if (staged.memQueries.length >= 10) {
      toast('Maximum 10 memory queries per turn.', 'err');
      return false;
    }
    if (staged.memQueries.includes(clean)) return false;
    setStaged((prev) => ({ ...prev, memQueries: [...prev.memQueries, clean] }));
    return true;
  };

  const buildBody = (requireGoal: boolean): Record<string, unknown> | null => {
    const maxTurns = parseAgentBudget(form.maxTurns, 1, 100);
    const maxTotalTokens = parseAgentBudget(form.maxTotalTokens, 0, 10000000);
    const maxWallSeconds = parseAgentBudget(form.maxWallSeconds, 0, 86400);
    const maxFailureStreak = parseAgentBudget(form.maxFailureStreak, 0, 20);
    if (maxTurns === null || maxTotalTokens === null ||
        maxWallSeconds === null || maxFailureStreak === null) {
      toast('Budgets must be whole numbers inside the allowed ranges.', 'err');
      return null;
    }
    if (requireGoal && !goal.trim()) {
      toast('Goal is required for Task sessions.', 'err');
      return null;
    }
    const onDemand = buildOnDemandPayload(staged);
    const body: Record<string, unknown> = {
      goal: goal.trim(),
      workflow: tab === 'import' ? 'task' : tab,
      provider: form.provider,
      model: form.model.trim(),
      mode: form.mode,
      budgets: { maxTurns, maxTotalTokens, maxWallSeconds, maxFailureStreak },
    };
    if (onDemand) body.onDemand = onDemand;
    return body;
  };

  const persistForm = () => {
    setPrefJson('automation.form', {
      provider: form.provider,
      model: form.model.trim(),
      mode: form.mode,
    });
  };

  const start = () => {
    const run = async () => {
      if (!form.provider) {
        toast('Pick a provider, or use Import for a manual reply.', 'err');
        return;
      }
      const body = buildBody(tab === 'task');
      if (!body) return;
      persistForm();
      const res = await post<{ session?: { id?: string } }>('/api/automation/start', body);
      toast(tab === 'start' ? 'Project Startup started.' : tab === 'continue' ? 'Project Continuation started.' : 'Agent started.', 'ok');
      await onStarted(res.session?.id);
      onClose();
    };
    setBusy('start');
    run().catch(errToast).finally(() => setBusy(''));
  };

  const importReply = () => {
    const run = async () => {
      if (!importText.trim()) {
        toast('Paste a manual reply first.', 'err');
        return;
      }
      const body = buildBody(false);
      if (!body) return;
      persistForm();
      const res = await post<{ session?: { id?: string }; imported: { summary: string } }>(
        '/api/automation/import', { ...body, text: importText });
      toast(`Imported: ${res.imported.summary}`, 'ok');
      await onStarted(res.session?.id);
      onClose();
    };
    setBusy('import');
    run().catch(errToast).finally(() => setBusy(''));
  };

  const selected: AgentProvider | undefined = providers.find((p) => p.name === form.provider);
  const modelHint = selected?.model || data.defaults.model || 'model id';
  const totalStaged = countOdItems(staged);
  const odTokens = estimateOdTokens(staged);
  const goalPlaceholder = tab === 'start'
    ? 'Optional initial project idea or constraints…'
    : tab === 'continue'
      ? 'Optional focus after reviewing handover (e.g. finish auth)…'
      : 'What should the agent do?';

  const tabDefs: Array<[ComposerTab, string, typeof Play]> = [
    ['task', 'Task', Play],
    ['continue', 'Continue', RefreshCw],
    ['start', 'Start Project', Compass],
    ['import', 'Import Reply', ClipboardPaste],
  ];

  return (
    <div className="modal-back full" role="dialog" aria-modal="true" aria-label="New agent conversation"
      onMouseDown={(e) => { if (e.target === e.currentTarget && pickerTab === null) onClose(); }}>
      <div className="modal agent-composer">
        <div className="modal-head">
          <strong>New agent conversation</strong>
          <button type="button" className="ib small" aria-label="Close" onClick={onClose}><X size={15} /></button>
        </div>
        <div className="modal-body agent-composer-body">
          <div className="seg agent-composer-tabs" role="tablist" aria-label="Workflow">
            {tabDefs.map(([id, label, Icon]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id}
                className={tab === id ? 'is-on' : ''} onClick={() => switchTab(id)}>
                <Icon size={13} />{label}
              </button>
            ))}
          </div>
          <p className="agent-hint">{WORKFLOW_DESCRIPTIONS[tab]}</p>

          {tab === 'import' ? (
            <label className="field" htmlFor="agent-import">
              <span>Manual AI reply (one fenced aiscan block)</span>
              <textarea id="agent-import" className="input agent-import-input" rows={7} value={importText}
                placeholder="Paste the reply containing one fenced aiscan block…"
                onChange={(e) => setImportText(e.target.value)} />
            </label>
          ) : (
            <label className="field" htmlFor="agent-goal">
              <span>{tab === 'task' ? 'Goal / Prompt' : 'Initial note (optional)'}</span>
              <textarea id="agent-goal" className="input agent-goal-input" rows={3} value={goal}
                placeholder={goalPlaceholder}
                onChange={(e) => setGoal(e.target.value)} />
            </label>
          )}

          {tab !== 'import' && (
            <div className="agent-attach-box">
              <div className="agent-attach-actions">
                <button type="button" className="btn small" onClick={() => setPickerTab('files')}>
                  <Plus size={13} />Context &amp; Files
                </button>
                <button type="button" className="btn small" onClick={() => setPickerTab('skills')}>
                  <Sparkles size={13} />Skill
                </button>
                {totalStaged > 0 && (
                  <span className="muted small">
                    {totalStaged} attached (~{odTokens.toLocaleString()} tok)
                  </span>
                )}
              </div>
              <ContextChips
                staged={staged}
                onRemoveFile={(i) => setStaged((p) => ({ ...p, files: p.files.filter((_, idx) => idx !== i) }))}
                onRemoveSkill={(i) => setStaged((p) => ({ ...p, skills: p.skills.filter((_, idx) => idx !== i) }))}
                onRemoveSection={(i) => setStaged((p) => ({ ...p, sections: p.sections.filter((_, idx) => idx !== i) }))}
                onRemoveMemQuery={(i) => setStaged((p) => ({ ...p, memQueries: p.memQueries.filter((_, idx) => idx !== i) }))}
                onClearGuide={() => setStaged((p) => ({ ...p, guide: '' }))}
              />
            </div>
          )}

          <div className="agent-form-grid">
            <label htmlFor="agent-provider">
              <span>{tab === 'import' ? 'Provider (after turn 1)' : 'Provider'}</span>
              <Select className="input" value={form.provider}
                aria-label={tab === 'import' ? 'Provider (after turn 1)' : 'Provider'}
                onChange={(v) => selectProvider(v)}
                options={[
                  { value: '', label: tab === 'import' ? 'None — pause after import' : 'Select provider…' },
                  ...providers.map((p) => ({
                    value: p.name,
                    label: `${p.name}${p.key_source === 'none' ? ' (no key)' : ''}`,
                  })),
                ]} />
            </label>
            <label htmlFor="agent-model">
              <span>Model</span>
              <input id="agent-model" className="input" value={form.model}
                placeholder={modelHint}
                onChange={(e) => setField('model', e.target.value)} />
            </label>
            <label htmlFor="agent-mode">
              <span>Mode</span>
              <Select className="input" value={form.mode}
                aria-label="Mode"
                onChange={(v) => setField('mode', v)}
                options={modes.map((m) => ({
                  value: m,
                  label: m === 'plan-only' ? 'plan (discuss before GO)' : m,
                }))} />
            </label>
            {selected && (
              <span className={`chip ${selected.key_source === 'none' ? 'err' : 'ok'} agent-key-chip`}>
                key: {selected.key_source}
                {!providerDirty && targetForTab(tab).role ? ` · ${targetForTab(tab).role} preset` : ''}
              </span>
            )}
          </div>
          {MODE_HINTS[form.mode] && <p className="agent-hint">{MODE_HINTS[form.mode]}</p>}

          <details className="agent-advanced">
            <summary>Advanced budgets</summary>
            <div className="agent-form-grid agent-budgets">
              <label htmlFor="agent-turns"><span>Max turns</span>
                <input id="agent-turns" className="input" inputMode="numeric" value={form.maxTurns}
                  onChange={(e) => setField('maxTurns', e.target.value)} /></label>
              <label htmlFor="agent-tokens"><span>Max tokens (0=off)</span>
                <input id="agent-tokens" className="input" inputMode="numeric" value={form.maxTotalTokens}
                  onChange={(e) => setField('maxTotalTokens', e.target.value)} /></label>
              <label htmlFor="agent-seconds"><span>Max seconds (0=off)</span>
                <input id="agent-seconds" className="input" inputMode="numeric" value={form.maxWallSeconds}
                  onChange={(e) => setField('maxWallSeconds', e.target.value)} /></label>
              <label htmlFor="agent-streak"><span>Fail streak (0=off)</span>
                <input id="agent-streak" className="input" inputMode="numeric" value={form.maxFailureStreak}
                  onChange={(e) => setField('maxFailureStreak', e.target.value)} /></label>
            </div>
          </details>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {tab === 'import' ? (
            <button type="button" className="btn primary" disabled={Boolean(busy) || !data.enabled} onClick={importReply}>
              <ClipboardPaste size={14} />{busy === 'import' ? 'Importing…' : 'Import & continue'}
            </button>
          ) : (
            <button type="button" className="btn primary" disabled={Boolean(busy) || !data.enabled} onClick={start}>
              <Play size={14} />{busy === 'start' ? 'Starting…' : tab === 'start' ? 'Start project' : tab === 'continue' ? 'Continue project' : 'Start run'}
            </button>
          )}
        </div>
      </div>

      {pickerTab !== null && (
        <ContextPickerModal
          title="Attach context & skills"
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
    </div>
  );
}
