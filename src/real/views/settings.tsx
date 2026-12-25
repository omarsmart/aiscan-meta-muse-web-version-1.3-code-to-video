import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  Palette,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Select } from '../components/select';
import { del, get, post, put, StudioApiError } from '../lib/api';
import { useStudioTopic } from '../lib/events';
import { useSession } from '../lib/session';
import { defaultCustom, useTheme, type BuiltInTheme, type CustomTheme, type ThemeChoice } from '../lib/theme';

type SectionKey = 'all' | 'appearance' | 'profiles' | 'cadence' | 'config' | 'tokens' | 'system';
type CadenceTab = 'all' | 'guides' | 'rules' | 'specs' | 'skills' | 'docs' | 'project';
type ConfigScope = 'profile' | 'general';

interface ProfileItem {
  name: string;
  active: boolean;
  entries: number;
  modified?: string;
}

interface ProfilesResponse {
  active: string;
  profiles: ProfileItem[];
}

interface CadenceEntry {
  path: string;
  category: string;
  title: string;
  description?: string;
  scope: string;
  mode: string;
  explicitMode: string;
  viaGroup?: string;
  active?: boolean;
  exists: boolean;
  ok: boolean;
  problem: string;
  sizeBytes: number;
  approxTokens: number;
  nextIn: number | null;
  dirty?: boolean;
}

interface CadenceSummary {
  alwaysCount: number;
  alwaysTokens: number;
  everyCount: number;
  everyTokens: number;
  dueNextPackTokens: number;
  offCount: number;
  offTokens: number;
  activeEntries: number;
  maxEntries: number;
  activeBytes: number;
  maxTotalBytes: number;
}

interface CadenceResponse {
  entries: CadenceEntry[];
  settings: Record<string, unknown>;
  mem: { count: number; every: number; nextIn?: number | null };
  summary: CadenceSummary;
  nextPack: number;
  profile: string;
}

interface FindResponse {
  files: string[];
  items?: Array<{ path: string; sizeBytes: number; approxTokens: number }>;
}

interface CadenceEstimateResponse {
  path: string;
  sizeBytes: number;
  totalLines: number;
  approxTokens: number;
  start: number | null;
  end: number | null;
}

type ConfigSpecItem = [string, ...unknown[]];

interface ConfigScopeData {
  flat: Record<string, unknown>;
  warnings: string[];
  path: string;
}

interface ConfigResponse {
  scopes: Record<ConfigScope, ConfigScopeData>;
  effective: Record<string, unknown>;
  warnings: string[];
  defaults: Record<string, unknown>;
  spec: Record<string, ConfigSpecItem>;
  help: Record<string, string>;
  profile: string;
}

interface TokensResponse {
  estimated: number;
  limit: number;
  pct: number;
  warn_pct: number;
  run_count: number;
  last_pack: number;
}

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

const PROFILE_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const CADENCE_KEYS = new Set<string>([
  'always.files',
  'always.mem.count',
  'always.mem.every',
  'rules.every',
  'tasks.every',
  'usage.every',
  'usage.short',
  'skills.index',
  'specs.pointers',
  'specs.auto_load',
  'build_steps.auto_load',
  'important.auto_load',
]);

const CFG_GROUPS: Array<[string, string[]]> = [
  ['Pack & Output', ['pack.mode', 'tree.mode', 'rules.general', 'project.guide', 'review.guide', 'prompts.show_last', 'prompts.ask_ai', 'scope_missing_abort']],
  ['Memory', ['memory.pinned_limit', 'memory.pack_limit', 'memory.index_limit', 'memory.auto_unpin_old_handovers']],
  ['Verification', ['verify.enabled', 'verify.quick', 'verify.full', 'verify.timeout', 'verify.max_lines', 'verify.block_commit']],
  ['Code Review', ['review.enabled', 'review.auto_create', 'review.allow_human_override', 'review.max_diff_bytes', 'review.skill.reviewer', 'review.skill.fixer']],
  ['Limits & Truncation', ['symbol_index.max_files', 'symbol_index.defs_per_file', 'symbol_index.describe_limit', 'outline.max_files', 'lsp.max_results', 'git.status_limit', 'git.diff_limit', 'git.commit_limit', 'shell.max_lines', 'grep.max_lines']],
  ['Performance & Security', ['parallel.workers', 'parallel.gate1', 'parallel.pack', 'parallel.lsp', 'auto']],
  ['Context Cadence Defaults', [...CADENCE_KEYS]],
];

const CAD_TABS: Array<[CadenceTab, string]> = [
  ['all', 'All'],
  ['guides', 'Guides'],
  ['rules', 'Rules'],
  ['specs', 'Specs'],
  ['skills', 'Skills'],
  ['docs', 'Project Docs'],
  ['project', 'Pinned Files'],
];

const SECTION_TABS: Array<[SectionKey, string]> = [
  ['all', 'All'],
  ['appearance', 'Appearance'],
  ['profiles', 'Profiles'],
  ['cadence', 'Context Cadence'],
  ['config', 'Config'],
  ['tokens', 'Tokens'],
  ['system', 'This Studio'],
];

const BUILT_IN_THEMES: Array<{ id: BuiltInTheme; label: string; description: string; swatches: [string, string, string] }> = [
  { id: 'dark', label: 'Dark', description: 'Balanced low-glare studio slate', swatches: ['#0b0e15', '#121722', '#8b7cff'] },
  { id: 'light', label: 'Light', description: 'Crisp daylight workspace', swatches: ['#f5f7fb', '#ffffff', '#8b7cff'] },
  { id: 'contrast', label: 'High contrast', description: 'Maximum legibility & sharp edges', swatches: ['#000000', '#111111', '#ffd43b'] },
];

const CUSTOM_COLOR_FIELDS: Array<{ key: Exclude<keyof CustomTheme, 'name'>; label: string }> = [
  { key: 'accent', label: 'Accent' },
  { key: 'accentStrong', label: 'Accent strong' },
  { key: 'surface', label: 'Surface' },
  { key: 'surfaceRaised', label: 'Surface raised' },
  { key: 'text', label: 'Text' },
  { key: 'muted', label: 'Muted text' },
];

const inputClass = 'w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]';
const cardClass = 'rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-4 sm:p-6';

function errorText(cause: unknown, fallback = 'Request failed.'): string {
  return cause instanceof StudioApiError ? `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}` : fallback;
}

function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[idx]}`;
}

function encodeQuery(params: Record<string, string>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== '') qs.set(k, v);
  }
  return qs.toString();
}

function syncGroupModes(rows: CadenceEntry[], sets: Record<string, unknown>): CadenceEntry[] {
  const prefFile = sets['usage.short'] ? 'usage-short.md' : 'usage-full.md';
  const guideRows = rows.filter((r) => r.category === 'guides' && (r.path.endsWith('usage-short.md') || r.path.endsWith('usage-full.md')));
  const activeGuide = guideRows.find((r) => r.scope === 'profile' && r.path.endsWith(prefFile))
    || guideRows.find((r) => r.path.endsWith(prefFile))
    || guideRows.find((r) => r.active);

  return rows.map((row) => {
    const isGuide = row.category === 'guides' && (row.path.endsWith('usage-short.md') || row.path.endsWith('usage-full.md'));
    const nextActive = isGuide ? row === activeGuide : row.active;
    if (row.explicitMode || row.dirty) {
      return isGuide ? { ...row, active: nextActive } : row;
    }
    if (row.category === 'rules') {
      const ev = Number(sets['rules.every'] || 0);
      return {
        ...row,
        mode: ev <= 0 ? 'off' : (ev === 1 ? 'always' : String(ev)),
        viaGroup: ev > 0 ? `rules.every=${ev}` : '',
      };
    }
    if (isGuide) {
      if (nextActive) {
        const ev = Number(sets['usage.every'] || 0);
        return {
          ...row,
          active: true,
          mode: ev <= 0 ? 'off' : (ev === 1 ? 'always' : String(ev)),
          viaGroup: ev > 0 ? `usage.every=${ev}` : '',
        };
      }
      return { ...row, active: false, mode: 'off', viaGroup: '' };
    }
    if (row.category === 'docs') {
      if (row.path.endsWith('build-steps.txt')) {
        const on = Boolean(sets['build_steps.auto_load']);
        return { ...row, mode: on ? 'always' : 'off', viaGroup: on ? 'build_steps.auto_load' : '' };
      }
      if (row.path.endsWith('important-files.txt')) {
        const on = Boolean(sets['important.auto_load']);
        return { ...row, mode: on ? 'always' : 'off', viaGroup: on ? 'important.auto_load' : '' };
      }
    }
    return row;
  });
}

function calcNextIn(row: CadenceEntry, nextPack: number): number | null {
  if (row.mode === 'off') return null;
  if (row.mode === 'always' || row.mode === '1') return 0;
  if (!row.dirty && typeof row.nextIn === 'number') return row.nextIn;
  const n = Math.max(1, Number(row.mode) || 1);
  const rem = Math.max(0, nextPack - 1) % n;
  return rem === 0 ? 0 : n - rem;
}

function formatNextIn(row: CadenceEntry, nextPack: number): string {
  if (row.mode === 'off') return 'off';
  if (row.mode === 'always' || row.mode === '1') return 'every pack';
  const ni = calcNextIn(row, nextPack);
  return ni === 0 ? `next (#${nextPack})` : `in ${ni} pack(s)`;
}

function configValueToDraft(kind: string, val: unknown): unknown {
  if (kind === 'bool') return Boolean(val);
  if (kind === 'cmd_list') return Array.isArray(val) ? val.join('\n') : String(val ?? '');
  if (kind === 'files') return Array.isArray(val) ? val.join('\n') : '';
  return val ?? '';
}

function CadenceControl({
  mode,
  allowOff = true,
  customEveryDefault = 3,
  onChange,
}: {
  mode: string;
  allowOff?: boolean;
  customEveryDefault?: number;
  onChange: (nextMode: string) => void;
}) {
  const kind: 'off' | 'always' | 'every' = mode === 'off' && allowOff
    ? 'off'
    : (mode === 'always' || mode === '1' || (mode === 'off' && !allowOff) ? 'always' : 'every');
  const nVal = kind === 'every' ? Math.max(2, Number(mode) || customEveryDefault) : customEveryDefault;
  const [nText, setNText] = useState(String(nVal));
  const [nError, setNError] = useState('');

  useEffect(() => {
    setNText(String(nVal));
    setNError('');
  }, [nVal]);

  const btnCls = (active: boolean) =>
    `px-2.5 py-1 text-xs font-medium transition ${
      active
        ? 'bg-[var(--accent)] text-black font-semibold'
        : 'text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]'
    }`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface)]" role="group" aria-label="Cadence">
        {allowOff && (
          <button type="button" className={btnCls(kind === 'off')} aria-pressed={kind === 'off'} onClick={() => onChange('off')}>
            Off
          </button>
        )}
        <button type="button" className={btnCls(kind === 'every')} aria-pressed={kind === 'every'} onClick={() => onChange(String(nVal))}>
          Every
        </button>
        <button type="button" className={btnCls(kind === 'always')} aria-pressed={kind === 'always'} onClick={() => onChange('always')}>
          Always
        </button>
      </div>
      {kind === 'every' && (
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={2}
            max={1000}
            value={nText}
            aria-label="Every N packs"
            className="w-20 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            onChange={(event) => {
              const raw = event.target.value;
              setNText(raw);
              if (raw === '') {
                setNError('2..1000');
                return;
              }
              const parsed = Number(raw);
              if (Number.isInteger(parsed) && parsed >= 2 && parsed <= 1000) {
                setNError('');
                onChange(String(parsed));
              } else {
                setNError('2..1000');
              }
            }}
            onBlur={() => {
              const parsed = Number(nText);
              if (!Number.isInteger(parsed) || parsed < 2 || parsed > 1000) {
                setNText(String(nVal));
                setNError('');
              }
            }}
          />
          {nError && <span className="text-[11px] text-pink-200">{nError}</span>}
        </div>
      )}
    </div>
  );
}

export function SettingsView({ active }: { active?: boolean }) {
  const { choice, custom, setChoice, updateCustom, resetCustom } = useTheme();
  const { session, refreshSession } = useSession();

  const [section, setSection] = useState<SectionKey>('cadence');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Appearance custom hex drafts
  const [hexDrafts, setHexDrafts] = useState<Record<string, string>>({});
  const [hexErrors, setHexErrors] = useState<Record<string, string>>({});

  // Profiles
  const [profiles, setProfiles] = useState<ProfileItem[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileModal, setProfileModal] = useState<{ open: boolean; cloneFrom: string | null }>({ open: false, cloneFrom: null });
  const [newProfileName, setNewProfileName] = useState('');
  const [profileFormError, setProfileFormError] = useState('');

  // Context Cadence
  const [cadence, setCadence] = useState<CadenceResponse | null>(null);
  const [cadEntries, setCadEntries] = useState<CadenceEntry[]>([]);
  const [cadSets, setCadSets] = useState<Record<string, unknown>>({});
  const [memCount, setMemCount] = useState('0');
  const [memEvery, setMemEvery] = useState('1');
  const [cadTab, setCadTab] = useState<CadenceTab>('all');
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [addPath, setAddPath] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [cadLoading, setCadLoading] = useState(true);
  const [cadSaving, setCadSaving] = useState(false);
  const [cadError, setCadError] = useState('');
  const cadenceRef = useRef<HTMLElement>(null);
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Config
  const [cfg, setCfg] = useState<ConfigResponse | null>(null);
  const [cfgScope, setCfgScope] = useState<ConfigScope>('profile');
  const [cfgDraft, setCfgDraft] = useState<Record<string, unknown>>({});
  const [cfgTouched, setCfgTouched] = useState<Record<string, boolean>>({});
  const [cfgDirty, setCfgDirty] = useState(false);
  const [cfgQuery, setCfgQuery] = useState('');
  const [cfgLoading, setCfgLoading] = useState(true);
  const [cfgSaving, setCfgSaving] = useState(false);
  const [cfgError, setCfgError] = useState('');

  // Tokens
  const [tokens, setTokens] = useState<TokensResponse | null>(null);
  const [tokensLoading, setTokensLoading] = useState(true);

  // System
  const [shuttingDown, setShuttingDown] = useState(false);

  const showSuccess = (text: string) => setBanner({ kind: 'ok', text });
  const showError = (text: string) => setBanner({ kind: 'error', text });

  const hydrateConfigDraft = useCallback((nextCfg: ConfigResponse, scope: ConfigScope) => {
    const scopeFlat = nextCfg.scopes[scope]?.flat || {};
    const nextDraft: Record<string, unknown> = {};
    const nextTouched: Record<string, boolean> = {};
    for (const [key, spec] of Object.entries(nextCfg.spec)) {
      const own = Object.prototype.hasOwnProperty.call(scopeFlat, key);
      const val = own ? scopeFlat[key] : (scope === 'general' ? nextCfg.defaults[key] : nextCfg.effective[key]);
      nextDraft[key] = configValueToDraft(spec[0], val);
      nextTouched[key] = own;
    }
    setCfgDraft(nextDraft);
    setCfgTouched(nextTouched);
    setCfgDirty(false);
  }, []);

  const loadProfiles = useCallback(async () => {
    setProfilesLoading(true);
    try {
      const res = await get<ProfilesResponse>('/api/profiles');
      setProfiles(res.profiles || []);
    } catch (cause) {
      showError(errorText(cause, 'Unable to load profiles.'));
    } finally {
      setProfilesLoading(false);
    }
  }, []);

  const loadCadence = useCallback(async () => {
    setCadLoading(true);
    setCadError('');
    try {
      const res = await get<CadenceResponse>('/api/cadence');
      setCadence(res);
      setCadEntries((res.entries || []).map((entry) => ({ ...entry, dirty: false })));
      setCadSets({ ...(res.settings || {}) });
      setMemCount(String(Number(res.mem?.count || 0)));
      setMemEvery(String(Math.max(1, Number(res.mem?.every || 1))));
    } catch (cause) {
      setCadError(errorText(cause, 'Unable to load context cadence.'));
    } finally {
      setCadLoading(false);
    }
  }, []);

  const loadConfig = useCallback(async (targetScope?: ConfigScope) => {
    setCfgLoading(true);
    setCfgError('');
    try {
      const res = await get<ConfigResponse>('/api/config');
      setCfg(res);
      hydrateConfigDraft(res, targetScope ?? cfgScope);
    } catch (cause) {
      setCfgError(errorText(cause, 'Unable to load config.'));
    } finally {
      setCfgLoading(false);
    }
  }, [cfgScope, hydrateConfigDraft]);

  const loadTokens = useCallback(async () => {
    setTokensLoading(true);
    try {
      const res = await get<TokensResponse>('/api/tokens');
      setTokens(res);
    } catch (cause) {
      showError(errorText(cause, 'Unable to load token stats.'));
    } finally {
      setTokensLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setBanner(null);
    await Promise.all([refreshSession(), loadProfiles(), loadCadence(), loadConfig(), loadTokens()]);
  }, [loadCadence, loadConfig, loadProfiles, loadTokens, refreshSession]);

  const settingsLoadedRef = useRef(false);
  useEffect(() => {
    if (active && !settingsLoadedRef.current) {
      settingsLoadedRef.current = true;
      void Promise.all([loadProfiles(), loadCadence(), loadConfig(), loadTokens()]);
    }
  }, [loadCadence, loadConfig, loadProfiles, loadTokens, active]);

  useStudioTopic(['profile', 'config', 'cadence', 'tokens'], (topics) => {
    if (topics.includes('profile')) void loadProfiles();
    if (topics.some((topic) => topic === 'profile' || topic === 'config' || topic === 'cadence' || topic === 'tokens')) {
      void loadCadence();
    }
    if (!cfgDirty && topics.some((topic) => topic === 'profile' || topic === 'config')) {
      void loadConfig();
    }
    if (topics.some((topic) => topic === 'profile' || topic === 'tokens')) {
      void loadTokens();
    }
  });

  useEffect(() => () => {
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
  }, []);

  // ---- Appearance helpers ----------------------------------------------------
  const handleHexChange = (key: Exclude<keyof CustomTheme, 'name'>, raw: string) => {
    setHexDrafts((prev) => ({ ...prev, [key]: raw }));
    const trimmed = raw.trim();
    if (HEX_COLOR_RE.test(trimmed)) {
      setHexErrors((prev) => ({ ...prev, [key]: '' }));
      updateCustom({ [key]: trimmed });
    } else {
      setHexErrors((prev) => ({ ...prev, [key]: 'Use #rrggbb hex' }));
    }
  };

  const handleHexBlur = (key: Exclude<keyof CustomTheme, 'name'>) => {
    setHexDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setHexErrors((prev) => ({ ...prev, [key]: '' }));
  };

  // ---- Profile actions -------------------------------------------------------
  const switchProfile = async (name: string) => {
    setProfileBusy(true);
    setBanner(null);
    try {
      await put('/api/profile/active', { name });
      await Promise.all([refreshSession(), loadProfiles(), loadCadence(), loadConfig('profile'), loadTokens()]);
      setCfgScope('profile');
      showSuccess(`Switched to profile "${name}".`);
    } catch (cause) {
      showError(errorText(cause, 'Unable to switch profile.'));
    } finally {
      setProfileBusy(false);
    }
  };

  const submitProfileModal = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newProfileName.trim();
    if (!PROFILE_NAME_RE.test(trimmed)) {
      setProfileFormError('Letters, digits, - and _; must start with a letter.');
      return;
    }
    setProfileBusy(true);
    setProfileFormError('');
    try {
      await post('/api/profiles', profileModal.cloneFrom ? { name: trimmed, cloneFrom: profileModal.cloneFrom } : { name: trimmed });
      setProfileModal({ open: false, cloneFrom: null });
      setNewProfileName('');
      await Promise.all([refreshSession(), loadProfiles()]);
      showSuccess(`Created profile "${trimmed}".`);
    } catch (cause) {
      setProfileFormError(errorText(cause, 'Unable to create profile.'));
    } finally {
      setProfileBusy(false);
    }
  };

  const requestRemoveProfile = (name: string) => {
    setConfirmState({
      title: `Remove profile "${name}"?`,
      message: 'The profile directory is backed up before removal.',
      confirmLabel: 'Remove profile',
      danger: true,
      onConfirm: async () => {
        await del(`/api/profiles/${encodeURIComponent(name)}?confirm=${encodeURIComponent(name)}`);
        await Promise.all([refreshSession(), loadProfiles()]);
        showSuccess(`Removed profile "${name}".`);
      },
    });
  };

  // ---- Cadence actions -------------------------------------------------------
  const handleAddPathInput = (value: string) => {
    setAddPath(value);
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
    const trimmed = value.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    suggestTimer.current = setTimeout(() => {
      void get<FindResponse>(`/api/find?${encodeQuery({ q: trimmed, meta: '1' })}`)
        .then((res) => setSuggestions((res.files || []).slice(0, 12)))
        .catch(() => setSuggestions([]));
    }, 150);
  };

  const handleAddCadenceFile = async (event: FormEvent) => {
    event.preventDefault();
    setCadError('');
    const rel = addPath.trim();
    if (!rel) return;
    if (rel.startsWith('/') || rel.includes('..')) {
      setCadError('Use a relative project path without leading "/" or "..".');
      return;
    }
    if (cadEntries.some((entry) => entry.path === rel)) {
      setCadError(`"${rel}" is already in the cadence list.`);
      return;
    }
    try {
      const est = await get<CadenceEstimateResponse>(`/api/cadence/estimate?${encodeQuery({ path: rel })}`);
      setCadEntries((prev) => [
        ...prev,
        {
          path: est.path,
          category: 'project',
          title: est.path.split('/').pop() || est.path,
          scope: 'profile',
          mode: 'always',
          explicitMode: 'always',
          dirty: true,
          exists: true,
          ok: true,
          problem: '',
          sizeBytes: est.sizeBytes,
          approxTokens: est.approxTokens,
          nextIn: 0,
        },
      ]);
      setAddPath('');
      setSuggestions([]);
      setCadTab('all');
    } catch (cause) {
      setCadError(errorText(cause, 'Unable to inspect file for cadence.'));
    }
  };

  const cadenceStats = useMemo(() => {
    const nextPack = cadence?.nextPack ?? 1;
    let alwaysCount = 0;
    let alwaysTokens = 0;
    let everyCount = 0;
    let everyTokens = 0;
    let dueNextPackTokens = 0;
    let offCount = 0;
    let offTokens = 0;
    let activeEntries = 0;
    let activeBytes = 0;

    for (const row of cadEntries) {
      const tok = row.approxTokens || 0;
      if (row.mode === 'off') {
        offCount += 1;
        offTokens += tok;
      } else if (row.mode === 'always' || row.mode === '1') {
        alwaysCount += 1;
        alwaysTokens += tok;
        dueNextPackTokens += tok;
      } else {
        everyCount += 1;
        everyTokens += tok;
        if (calcNextIn(row, nextPack) === 0) dueNextPackTokens += tok;
      }
      const isProfileOwned = Boolean(row.dirty || (row.explicitMode && row.scope === 'profile'));
      if (isProfileOwned && row.mode !== 'off') {
        activeEntries += 1;
        activeBytes += row.sizeBytes || 0;
      }
    }

    const maxEntries = cadence?.summary?.maxEntries ?? session?.limits?.maxCadenceEntries ?? 60;
    const maxTotalBytes = cadence?.summary?.maxTotalBytes ?? session?.limits?.maxCadenceTotalBytes ?? 524288;

    return {
      alwaysCount,
      alwaysTokens,
      everyCount,
      everyTokens,
      dueNextPackTokens,
      offCount,
      offTokens,
      activeEntries,
      activeBytes,
      maxEntries,
      maxTotalBytes,
      overEntries: activeEntries > maxEntries,
      overBytes: activeBytes > maxTotalBytes,
    };
  }, [cadEntries, cadence, session]);

  const saveCadence = async () => {
    setCadError('');
    if (cadenceStats.overEntries || cadenceStats.overBytes) {
      setCadError('Reduce active pinned files to stay within entry and byte limits.');
      return;
    }
    const parsedCount = Number(memCount);
    const parsedEvery = Number(memEvery);
    if (!Number.isInteger(parsedCount) || parsedCount < 0 || parsedCount > 50) {
      setCadError('Memory count must be an integer between 0 and 50.');
      return;
    }
    if (!Number.isInteger(parsedEvery) || parsedEvery < 1 || parsedEvery > 1000) {
      setCadError('Memory cadence must be an integer between 1 and 1000.');
      return;
    }
    const filesPayload = cadEntries
      .filter((row) => row.dirty || (row.explicitMode && row.scope === 'profile'))
      .map((row) => `${row.path}:${row.mode}`);

    setCadSaving(true);
    try {
      await put('/api/cadence', {
        files: filesPayload,
        settings: cadSets,
        mem: { count: parsedCount, every: parsedEvery },
      });
      await Promise.all([loadCadence(), loadConfig()]);
      showSuccess('Context cadence saved.');
    } catch (cause) {
      setCadError(errorText(cause, 'Unable to save context cadence.'));
    } finally {
      setCadSaving(false);
    }
  };

  // ---- Config actions --------------------------------------------------------
  const switchConfigScope = (nextScope: ConfigScope) => {
    if (!cfg || nextScope === cfgScope) return;
    if (cfgDirty) {
      setConfirmState({
        title: 'Discard unsaved Config edits?',
        message: 'Switching scopes will discard your unsubmitted changes in the current scope.',
        confirmLabel: 'Discard edits',
        danger: true,
        onConfirm: async () => {
          setCfgScope(nextScope);
          hydrateConfigDraft(cfg, nextScope);
        },
      });
      return;
    }
    setCfgScope(nextScope);
    hydrateConfigDraft(cfg, nextScope);
  };

  const updateConfigField = (key: string, value: unknown) => {
    setCfgDraft((prev) => ({ ...prev, [key]: value }));
    setCfgDirty(true);
    if (cfgScope === 'profile') {
      setCfgTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
    }
  };

  const toggleOverride = (key: string, checked: boolean) => {
    if (!cfg) return;
    setCfgDirty(true);
    setCfgTouched((prev) => ({ ...prev, [key]: checked }));
    if (!checked) {
      const inherited = Object.prototype.hasOwnProperty.call(cfg.scopes.general.flat, key)
        ? cfg.scopes.general.flat[key]
        : cfg.defaults[key];
      const spec = cfg.spec[key];
      setCfgDraft((prev) => ({ ...prev, [key]: configValueToDraft(spec?.[0] || 'string', inherited) }));
    }
  };

  const saveConfig = async () => {
    if (!cfg) return;
    setCfgError('');
    const data: Record<string, unknown> = {};
    if (cfgScope === 'profile') {
      for (const k of CADENCE_KEYS) {
        if (Object.prototype.hasOwnProperty.call(cfg.scopes.profile.flat, k)) {
          data[k] = cfg.scopes.profile.flat[k];
        }
      }
    }
    for (const [key, spec] of Object.entries(cfg.spec)) {
      if (cfgScope === 'profile' && CADENCE_KEYS.has(key)) continue;
      if (cfgScope === 'profile' && !cfgTouched[key]) continue;
      const kind = spec[0];
      const raw = cfgDraft[key];
      if (kind === 'bool') {
        data[key] = Boolean(raw);
      } else if (kind === 'int') {
        const min = Number(spec[1]);
        const max = Number(spec[2]);
        const num = Number(raw);
        if (raw === '' || !Number.isInteger(num) || num < min || num > max) {
          setCfgError(`${key}: must be an integer between ${min} and ${max}.`);
          return;
        }
        data[key] = num;
      } else if (kind === 'string' || kind === 'choice') {
        data[key] = String(raw ?? '');
      } else if (kind === 'cmd_list') {
        const lines = String(raw ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
        data[key] = lines.length === 0 ? '' : (lines.length === 1 ? lines[0] : lines);
      } else {
        data[key] = String(raw ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
      }
    }

    setCfgSaving(true);
    try {
      await put('/api/config', { scope: cfgScope, data });
      await Promise.all([loadConfig(cfgScope), loadCadence()]);
      showSuccess(`Config (${cfgScope}) saved.`);
    } catch (cause) {
      setCfgError(errorText(cause, 'Unable to save config.'));
    } finally {
      setCfgSaving(false);
    }
  };

  const configGroups = useMemo(() => {
    if (!cfg) return [] as Array<{ name: string; entries: Array<[string, ConfigSpecItem]> }>;
    const visible = Object.entries(cfg.spec).filter(([key]) => !(cfgScope === 'profile' && CADENCE_KEYS.has(key)));
    const map = new Map(visible);
    const seen = new Set<string>();
    const out: Array<{ name: string; entries: Array<[string, ConfigSpecItem]> }> = [];
    for (const [groupName, keys] of CFG_GROUPS) {
      const items = keys.filter((key) => map.has(key)).map((key) => [key, map.get(key)!] as [string, ConfigSpecItem]);
      if (items.length) {
        out.push({ name: groupName, entries: items });
        items.forEach(([key]) => seen.add(key));
      }
    }
    const extra = visible.filter(([key]) => !seen.has(key));
    if (extra.length) out.push({ name: 'Other', entries: extra });

    const q = cfgQuery.trim().toLowerCase();
    if (!q) return out;
    return out
      .map((group) => ({
        name: group.name,
        entries: group.entries.filter(([key]) => `${key} ${cfg.help[key] || ''}`.toLowerCase().includes(q)),
      }))
      .filter((group) => group.entries.length > 0);
  }, [cfg, cfgQuery, cfgScope]);

  // ---- Tokens & System actions -----------------------------------------------
  const requestTokenReset = () => {
    setConfirmState({
      title: 'Reset token counters?',
      message: 'Cumulative run and token counters will reset to 0. Window limits are preserved.',
      confirmLabel: 'Reset counters',
      onConfirm: async () => {
        const next = await post<TokensResponse>('/api/tokens/reset');
        setTokens(next);
        showSuccess('Token counters reset.');
      },
    });
  };

  const requestShutdown = () => {
    setConfirmState({
      title: 'Stop the Studio server?',
      message: 'You will need to restart Studio from the terminal to reconnect.',
      confirmLabel: 'Stop server',
      danger: true,
      onConfirm: async () => {
        setShuttingDown(true);
        await post('/api/shutdown');
        showSuccess('Studio server is stopping…');
      },
    });
  };

  const showSection = (key: Exclude<SectionKey, 'all'>) => section === 'all' || section === key;
  const filteredCadence = cadTab === 'all' ? cadEntries : cadEntries.filter((row) => row.category === cadTab);
  const currentScopeData = cfg?.scopes[cfgScope];

  return (
    <section className="mx-auto max-w-[1500px] space-y-6" aria-labelledby="settings-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 id="settings-title" className="text-base font-semibold tracking-[-.01em] text-[var(--text)]">Settings</h1>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-medium text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
          onClick={() => void refreshAll()}
          aria-label="Refresh settings"
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      <nav className="flex flex-wrap gap-1.5" aria-label="Settings sections">
        {SECTION_TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={section === key}
            onClick={() => setSection(key)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              section === key
                ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[var(--accent-strong)]'
                : 'border-[var(--line)] text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            banner.kind === 'error'
              ? 'border-pink-400/40 bg-pink-400/10 text-pink-200'
              : 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.kind === 'error' ? <AlertTriangle size={16} /> : <Check size={16} />}
            {banner.text}
          </span>
          <button type="button" className="rounded p-1 hover:bg-white/10" onClick={() => setBanner(null)} aria-label="Dismiss message">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Appearance & Themes */}
      {showSection('appearance') && (
        <section className={cardClass} aria-labelledby="settings-appearance-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Palette size={18} className="text-[var(--accent-strong)]" />
              <h2 id="settings-appearance-title" className="text-lg font-semibold text-[var(--text)]">Appearance &amp; Themes</h2>
            </div>
            <span className="rounded-full border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)]">
              Active: <strong className="text-[var(--text)]">{choice === 'custom' ? `Custom (${custom.name})` : choice}</strong>
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {BUILT_IN_THEMES.map((item) => {
              const selected = choice === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setChoice(item.id)}
                  className={`flex flex-col gap-2 rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]'
                      : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--accent)]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text)]">{item.label}</span>
                    {selected && <Check size={15} className="text-[var(--accent-strong)]" />}
                  </div>
                  <p className="text-xs text-[var(--muted)]">{item.description}</p>
                  <div className="mt-auto flex items-center gap-1.5 pt-1">
                    {item.swatches.map((hex) => (
                      <span key={hex} className="h-4 w-4 rounded-full border border-white/20" style={{ background: hex }} />
                    ))}
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              aria-pressed={choice === 'custom'}
              onClick={() => setChoice('custom')}
              className={`flex flex-col gap-2 rounded-xl border p-3.5 text-left transition ${
                choice === 'custom'
                  ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]'
                  : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--accent)]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text)]">Custom</span>
                {choice === 'custom' && <Check size={15} className="text-[var(--accent-strong)]" />}
              </div>
              <p className="text-xs text-[var(--muted)]">Your own palette ({custom.name || defaultCustom.name})</p>
              <div className="mt-auto flex items-center gap-1.5 pt-1">
                {[custom.surface, custom.surfaceRaised, custom.accent].map((hex, i) => (
                  <span key={`${hex}-${i}`} className="h-4 w-4 rounded-full border border-white/20" style={{ background: hex }} />
                ))}
              </div>
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text)]">Custom palette</h3>
                <p className="text-xs text-[var(--muted)]">Stored locally in your browser; selecting any control activates Custom mode.</p>
              </div>
              <button
                type="button"
                onClick={() => { resetCustom(); setChoice('custom'); setHexDrafts({}); setHexErrors({}); }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
              >
                <RotateCcw size={13} />
                Reset defaults
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="grid gap-1 text-xs text-[var(--muted)]">
                Theme name
                <input
                  type="text"
                  maxLength={40}
                  value={custom.name}
                  onChange={(event) => {
                    updateCustom({ name: event.target.value });
                    if (choice !== 'custom') setChoice('custom' as ThemeChoice);
                  }}
                  className={inputClass}
                  placeholder="Aurora"
                />
              </label>

              {CUSTOM_COLOR_FIELDS.map(({ key, label }) => {
                const value = custom[key];
                const draft = hexDrafts[key] ?? value;
                const hexErr = hexErrors[key];
                return (
                  <div key={key} className="grid gap-1">
                    <span className="text-xs text-[var(--muted)]">{label}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label={`${label} color picker`}
                        value={HEX_COLOR_RE.test(value) ? value : defaultCustom[key]}
                        onChange={(event) => {
                          updateCustom({ [key]: event.target.value });
                          setHexDrafts((prev) => {
                            const next = { ...prev };
                            delete next[key];
                            return next;
                          });
                          setHexErrors((prev) => ({ ...prev, [key]: '' }));
                          if (choice !== 'custom') setChoice('custom');
                        }}
                        className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-[var(--line)] bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        aria-label={`${label} hex`}
                        value={draft}
                        maxLength={7}
                        onChange={(event) => {
                          handleHexChange(key, event.target.value);
                          if (choice !== 'custom') setChoice('custom');
                        }}
                        onBlur={() => handleHexBlur(key)}
                        className={`${inputClass} font-mono text-xs`}
                      />
                    </div>
                    {hexErr && <span className="text-[11px] text-pink-200">{hexErr}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Profiles */}
      {showSection('profiles') && (
        <section className={cardClass} aria-labelledby="settings-profiles-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users size={18} className="text-[var(--accent-strong)]" />
              <h2 id="settings-profiles-title" className="text-lg font-semibold text-[var(--text)]">Profiles</h2>
            </div>
            <button
              type="button"
              onClick={() => { setProfileModal({ open: true, cloneFrom: null }); setNewProfileName(''); setProfileFormError(''); }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-[var(--accent-strong)]"
            >
              <Plus size={14} />
              New profile
            </button>
          </div>

          {profilesLoading ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 size={14} className="animate-spin" />
              Loading profiles…
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-[var(--surface)]">
              {(profiles || []).map((prof) => (
                <div key={prof.name} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <strong className="truncate text-sm text-[var(--text)]">{prof.name}</strong>
                    {prof.active && (
                      <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-medium text-emerald-200">
                        active
                      </span>
                    )}
                    <span className="text-xs text-[var(--muted)]">{prof.entries} item(s)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!prof.active && (
                      <button
                        type="button"
                        disabled={profileBusy}
                        onClick={() => void switchProfile(prof.name)}
                        className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--text)] transition hover:bg-white/10 disabled:opacity-50"
                      >
                        Switch
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={profileBusy}
                      onClick={() => { setProfileModal({ open: true, cloneFrom: prof.name }); setNewProfileName(''); setProfileFormError(''); }}
                      className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-50"
                    >
                      Clone
                    </button>
                    {!prof.active && (
                      <button
                        type="button"
                        disabled={profileBusy}
                        onClick={() => requestRemoveProfile(prof.name)}
                        className="inline-flex items-center gap-1 rounded-lg border border-pink-400/30 px-2.5 py-1 text-xs text-pink-200 transition hover:bg-pink-400/10 disabled:opacity-50"
                      >
                        <Trash2 size={12} />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Context Cadence */}
      {showSection('cadence') && (
        <section ref={cadenceRef} className={cardClass} aria-labelledby="settings-cadence-title">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="settings-cadence-title" className="text-lg font-semibold text-[var(--text)]">Context Cadence</h2>
            {cadence && (
              <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2.5 py-0.5 text-xs font-medium text-[var(--accent-strong)]">
                Next pack #{cadence.nextPack}
              </span>
            )}
            <span className="text-xs text-[var(--muted)]">Always | Every N | Off across guides, rules, specs, skills, docs, and project files.</span>
          </div>

          {cadError && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-pink-400/40 bg-pink-400/10 px-3 py-2 text-xs text-pink-200" role="alert">
              <AlertTriangle size={14} />
              {cadError}
            </div>
          )}

          {cadLoading ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 size={14} className="animate-spin" />
              Loading context cadence…
            </div>
          ) : cadence && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-emerald-200">
                  Always: {cadenceStats.alwaysCount} (~{cadenceStats.alwaysTokens.toLocaleString()} tok)
                </span>
                <span className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[var(--muted)]">
                  Periodic: {cadenceStats.everyCount} (~{cadenceStats.everyTokens.toLocaleString()} tok)
                </span>
                <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] px-2.5 py-1 text-[var(--accent-strong)]">
                  Due next: ~{cadenceStats.dueNextPackTokens.toLocaleString()} tok
                </span>
                <span className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[var(--muted)]">
                  Off (saved): {cadenceStats.offCount} (~{cadenceStats.offTokens.toLocaleString()} tok)
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 ${
                    cadenceStats.overEntries || cadenceStats.overBytes
                      ? 'bg-pink-400/15 text-pink-200'
                      : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]'
                  }`}
                >
                  Pinned: {cadenceStats.activeEntries}/{cadenceStats.maxEntries} · {fmtBytes(cadenceStats.activeBytes)} / {fmtBytes(cadenceStats.maxTotalBytes)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CAD_TABS.map(([id, label]) => {
                  const count = id === 'all' ? cadEntries.length : cadEntries.filter((row) => row.category === id).length;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCadTab(id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                        cadTab === id
                          ? 'border-[var(--accent)] bg-[var(--accent)] font-semibold text-black'
                          : 'border-[var(--line)] text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]'
                      }`}
                    >
                      {label} ({count})
                    </button>
                  );
                })}
              </div>

              {filteredCadence.length ? (
                <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                  {(filteredCadence || []).map((row) => (
                    <div key={row.path} className="grid gap-3 p-3.5 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
                          <strong className="text-[var(--text)]">{row.title || row.path}</strong>
                          <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)]">{row.category}</span>
                          <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--muted)]">{row.scope}</span>
                          {row.viaGroup && !row.dirty && (
                            <span className="text-[11px] text-[var(--muted)]">via {row.viaGroup}</span>
                          )}
                        </div>
                        <div className="break-all font-mono text-xs text-[var(--muted)]">{row.path}</div>
                        {!row.ok && row.problem && (
                          <div className="text-xs text-pink-200">problem: {row.problem}</div>
                        )}
                      </div>

                      <div className="text-xs text-[var(--muted)] lg:text-right">
                        {fmtBytes(row.sizeBytes || 0)} · ~{(row.approxTokens || 0).toLocaleString()} tok
                      </div>

                      <div>
                        <CadenceControl
                          mode={row.mode}
                          onChange={(nextMode) => {
                            setCadEntries((prev) => prev.map((item) => (
                              item.path === row.path ? { ...item, mode: nextMode, dirty: true } : item
                            )));
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)] lg:justify-end">
                        <span>{formatNextIn(row, cadence.nextPack)}</span>
                        {row.category === 'project' && row.scope === 'profile' && (
                          <button
                            type="button"
                            onClick={() => setCadEntries((prev) => prev.filter((item) => item.path !== row.path))}
                            className="inline-flex items-center gap-1 rounded-md border border-pink-400/30 px-2 py-1 text-xs text-pink-200 hover:bg-pink-400/10"
                          >
                            <Trash2 size={12} />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-xs text-[var(--muted)]">No items in this category.</p>
              )}

              <form onSubmit={(event) => void handleAddCadenceFile(event)} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  list="always-suggest"
                  value={addPath}
                  onChange={(event) => handleAddPathInput(event.target.value)}
                  placeholder="Add project file (e.g. docs/architecture.md)…"
                  aria-label="Add project file to cadence"
                  className={`${inputClass} flex-1`}
                />
                <datalist id="always-suggest">
                  {(suggestions || []).map((file) => <option key={file} value={file} />)}
                </datalist>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition hover:bg-white/10"
                >
                  <Plus size={14} />
                  Add file
                </button>
              </form>

              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)]">
                <button
                  type="button"
                  aria-expanded={groupsOpen}
                  onClick={() => setGroupsOpen((prev) => !prev)}
                  className="flex w-full items-center gap-2 px-4 py-3 text-left text-xs font-semibold text-[var(--text)] hover:bg-white/5"
                >
                  {groupsOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  Group cadence &amp; auto-load defaults (applies when per-file override is unset)
                </button>
                {groupsOpen && (
                  <div className="space-y-4 border-t border-[var(--line)] p-4">
                    <div className="grid gap-3 md:grid-cols-3">
                      {([
                        ['Usage Guide (usage.every)', 'usage.every', true],
                        ['Rules (rules.every)', 'rules.every', true],
                        ['Open Tasks (tasks.every)', 'tasks.every', false],
                      ] as Array<[string, string, boolean]>).map(([label, key, allowOff]) => {
                        const rawVal = Number(cadSets[key] ?? (allowOff ? 0 : 1));
                        const modeVal = !allowOff && rawVal <= 0 ? 'always' : (rawVal <= 0 ? 'off' : (rawVal === 1 ? 'always' : String(rawVal)));
                        return (
                          <div key={key} data-cad-key={key} className="space-y-1.5 rounded-lg border border-[var(--line)] p-3">
                            <div className="text-xs font-medium text-[var(--muted)]">{label}</div>
                            <CadenceControl
                              mode={modeVal}
                              allowOff={allowOff}
                              onChange={(nextMode) => {
                                const mapped = nextMode === 'off' ? (allowOff ? 0 : 1) : (nextMode === 'always' ? 1 : Number(nextMode));
                                const nextSets = { ...cadSets, [key]: mapped };
                                setCadSets(nextSets);
                                setCadEntries((prev) => syncGroupModes(prev, nextSets));
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--muted)]">
                      {([
                        ['usage.short', 'Short usage guide', true],
                        ['skills.index', 'Skills index table', false],
                        ['specs.pointers', 'Specs pointers', false],
                        ['specs.auto_load', 'Specs auto_load', false],
                        ['build_steps.auto_load', 'Build steps auto_load', true],
                        ['important.auto_load', 'Important files auto_load', true],
                      ] as Array<[string, string, boolean]>).map(([key, label, resync]) => (
                        <label key={key} className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={Boolean(cadSets[key])}
                            onChange={(event) => {
                              const nextSets = { ...cadSets, [key]: event.target.checked };
                              setCadSets(nextSets);
                              if (resync) setCadEntries((prev) => syncGroupModes(prev, nextSets));
                            }}
                          />
                          {label}
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                      <span>Top</span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={memCount}
                        aria-label="Top non-pinned memories count"
                        onChange={(event) => setMemCount(event.target.value)}
                        className="w-20 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 py-1 text-xs text-[var(--text)]"
                      />
                      <span>non-pinned memories every</span>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={memEvery}
                        aria-label="Non-pinned memory cadence"
                        onChange={(event) => setMemEvery(event.target.value)}
                        className="w-20 rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-2 py-1 text-xs text-[var(--text)]"
                      />
                      <span>pack(s) (0 count = off).</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={cadSaving || cadenceStats.overEntries || cadenceStats.overBytes}
                  onClick={() => void saveCadence()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-black transition hover:bg-[var(--accent-strong)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cadSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Save cadence
                </button>
                <span className="text-xs text-[var(--muted)]">
                  Hardened: safe non-secret files only; total active limit {fmtBytes(cadenceStats.maxTotalBytes)}.
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Config */}
      {showSection('config') && (
        <section className={cardClass} aria-labelledby="settings-config-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sliders size={18} className="text-[var(--accent-strong)]" />
              <h2 id="settings-config-title" className="text-lg font-semibold text-[var(--text)]">Config</h2>
            </div>
            {cfg && (
              <div className="flex flex-wrap items-center gap-2">
                {(['profile', 'general'] as ConfigScope[]).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    aria-pressed={cfgScope === sc}
                    onClick={() => switchConfigScope(sc)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      cfgScope === sc
                        ? 'border-[var(--accent)] bg-[var(--accent)] font-semibold text-black'
                        : 'border-[var(--line)] text-[var(--muted)] hover:bg-white/10 hover:text-[var(--text)]'
                    }`}
                  >
                    {sc === 'profile' ? `Profile (${cfg.profile})` : 'General (all profiles)'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {currentScopeData && (
            <div className="mt-2 break-all font-mono text-xs text-[var(--muted)]">{currentScopeData.path}</div>
          )}

          {cfgError && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-pink-400/40 bg-pink-400/10 px-3 py-2 text-xs text-pink-200" role="alert">
              <AlertTriangle size={14} />
              {cfgError}
            </div>
          )}

          {cfgLoading ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 size={14} className="animate-spin" />
              Loading config…
            </div>
          ) : cfg && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <label className="relative min-w-[220px] flex-1 sm:max-w-sm">
                  <Search size={14} className="pointer-events-none absolute left-3 top-2.5 text-[var(--muted)]" />
                  <input
                    type="search"
                    value={cfgQuery}
                    onChange={(event) => setCfgQuery(event.target.value)}
                    placeholder="Filter config keys or descriptions…"
                    aria-label="Filter config keys or descriptions"
                    className={`${inputClass} pl-8 text-xs`}
                  />
                </label>
                <span className="text-xs text-[var(--muted)]">
                  {Object.keys(cfg.spec).filter((k) => !(cfgScope === 'profile' && CADENCE_KEYS.has(k))).length} setting(s)
                </span>
                {cfgDirty && (
                  <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-xs text-amber-200">Unsaved changes</span>
                )}
              </div>

              {cfgScope === 'profile' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5 text-xs text-[var(--muted)]">
                  <span>
                    Context cadence keys (12 keys: always.*, rules.every, tasks.every, usage.*, skills.index, specs.*, build_steps.auto_load, important.auto_load) are edited in Context Cadence above.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('all');
                      setTimeout(() => cadenceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
                    }}
                    className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:bg-white/10"
                  >
                    Context Cadence ↑
                  </button>
                </div>
              )}

              {(currentScopeData?.warnings || []).map((warn, idx) => (
                <div key={idx} className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                  {warn}
                </div>
              ))}

              {Boolean(cfg.effective?.auto) && (
                <div className="rounded-lg border border-pink-400/40 bg-pink-400/10 px-3 py-2 text-xs text-pink-200">
                  auto = true: confirm-key checking is DISABLED for every run.
                </div>
              )}

              <div className="space-y-4">
                {(configGroups || []).map((group) => (
                  <div key={group.name} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4">
                    <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">{group.name}</h3>
                    <div className="grid gap-3">
                      {(group.entries || []).map(([key, spec]) => {
                        const kind = spec[0];
                        const val = cfgDraft?.[key];
                        const overridden = Boolean(cfgTouched?.[key]);
                        const eff = cfg.effective?.[key];

                        return (
                          <div
                            key={key}
                            data-cfg-key={key}
                            className={`grid gap-2 rounded-lg border p-3 ${
                              cfgScope === 'profile' && overridden
                                ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_6%,transparent)]'
                                : 'border-[var(--line)]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2.5">
                              {cfgScope === 'profile' && (
                                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
                                  <input
                                    type="checkbox"
                                    checked={overridden}
                                    onChange={(event) => toggleOverride(key, event.target.checked)}
                                    title="Override in this profile"
                                  />
                                  override
                                </label>
                              )}
                              <strong className="font-mono text-xs text-[var(--text)]">{key}</strong>
                              {kind === 'bool' && (
                                <input
                                  type="checkbox"
                                  checked={Boolean(val)}
                                  aria-label={key}
                                  onChange={(event) => updateConfigField(key, event.target.checked)}
                                />
                              )}
                            </div>

                            {kind === 'int' && (
                              <input
                                type="number"
                                min={Number(spec[1])}
                                max={Number(spec[2])}
                                value={String(val ?? '')}
                                aria-label={key}
                                onChange={(event) => updateConfigField(key, event.target.value)}
                                className={`${inputClass} max-w-[140px]`}
                              />
                            )}

                            {kind === 'string' && (
                              <input
                                type="text"
                                value={String(val ?? '')}
                                aria-label={key}
                                onChange={(event) => updateConfigField(key, event.target.value)}
                                className={inputClass}
                              />
                            )}

                            {kind === 'choice' && (
                              <Select
                                value={String(val ?? '')}
                                aria-label={key}
                                onChange={(value) => updateConfigField(key, value)}
                                className={`${inputClass} max-w-[240px]`}
                                options={(Array.isArray(spec[1]) ? (spec[1] as string[]) : []).map((opt) => ({ value: opt, label: opt }))}
                              />
                            )}

                            {kind === 'cmd_list' && (
                              <textarea
                                rows={2}
                                value={String(val ?? '')}
                                aria-label={key}
                                placeholder="Command string, or one command per line (blank = auto-detect)"
                                onChange={(event) => updateConfigField(key, event.target.value)}
                                className={`${inputClass} font-mono text-xs`}
                              />
                            )}

                            {kind !== 'bool' && kind !== 'int' && kind !== 'string' && kind !== 'choice' && kind !== 'cmd_list' && (
                              <textarea
                                rows={3}
                                value={String(val ?? '')}
                                aria-label={key}
                                placeholder="one per line: path:always | path:off | path:3"
                                onChange={(event) => updateConfigField(key, event.target.value)}
                                className={`${inputClass} font-mono text-xs`}
                              />
                            )}

                            {cfg.help[key] && <p className="text-xs text-[var(--muted)]">{cfg.help[key]}</p>}
                            {cfgScope === 'profile' && (
                              <span className="break-all font-mono text-[11px] text-[var(--muted)]">
                                effective: {JSON.stringify(eff)}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={cfgSaving}
                  onClick={() => void saveConfig()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-black transition hover:bg-[var(--accent-strong)] disabled:opacity-50"
                >
                  {cfgSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Save config
                </button>
                <span className="text-xs text-[var(--muted)]">
                  {cfgScope === 'profile'
                    ? 'Only ticked overrides are written; the rest inherits from General.'
                    : 'Applies to every profile that does not override it.'}
                </span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Token session */}
      {showSection('tokens') && (
        <section className={cardClass} aria-labelledby="settings-tokens-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="settings-tokens-title" className="text-lg font-semibold text-[var(--text)]">Token session</h2>
            {tokens && (
              <button
                type="button"
                onClick={requestTokenReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--muted)] transition hover:bg-white/10 hover:text-[var(--text)]"
              >
                <RotateCcw size={13} />
                Reset
              </button>
            )}
          </div>

          {tokensLoading ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 size={14} className="animate-spin" />
              Loading token usage…
            </div>
          ) : tokens && (
            <div className="mt-4 space-y-2.5">
              <div
                className="h-3 w-full overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface)]"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(tokens.pct)}
              >
                <div
                  className={`h-full transition-all ${
                    tokens.pct >= tokens.warn_pct
                      ? 'bg-pink-400'
                      : tokens.pct >= tokens.warn_pct * 0.8
                        ? 'bg-amber-400'
                        : 'bg-[var(--accent)]'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, tokens.pct))}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
                <span>
                  {tokens.estimated.toLocaleString()} / {tokens.limit.toLocaleString()} ({tokens.pct.toFixed(1)}%)
                </span>
                <span>{tokens.run_count} run(s)</span>
                <span>last pack {tokens.last_pack.toLocaleString()}</span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* System / This Studio */}
      {showSection('system') && (
        <section className={cardClass} aria-labelledby="settings-system-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="settings-system-title" className="text-lg font-semibold text-[var(--text)]">This Studio</h2>
            <button
              type="button"
              disabled={shuttingDown}
              onClick={requestShutdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-pink-400/35 bg-pink-400/10 px-3 py-1.5 text-xs font-medium text-pink-200 transition hover:bg-pink-400/20 disabled:opacity-50"
            >
              <Power size={13} />
              Stop server
            </button>
          </div>

          <dl className="mt-4 grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3">
              <dt className="text-[var(--muted)]">Project root</dt>
              <dd className="mt-1 break-all font-mono text-[var(--text)]">{session?.root || 'Loading…'}</dd>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3">
              <dt className="text-[var(--muted)]">Confirm key</dt>
              <dd className="mt-1">
                {session ? (
                  session.hasKey ? (
                    <span className="text-emerald-200">present (never shown here; authorize per run)</span>
                  ) : (
                    <span className="text-amber-200">not created yet: run once</span>
                  )
                ) : (
                  <span className="text-[var(--muted)]">Loading…</span>
                )}
              </dd>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 sm:col-span-2">
              <dt className="text-[var(--muted)]">Limits</dt>
              <dd className="mt-1 text-[var(--text)]">
                {session?.limits
                  ? `files up to ${fmtBytes(session.limits.maxFile)}, .aiscan up to ${fmtBytes(session.limits.maxBody)}`
                  : 'Loading…'}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* New / Clone profile modal */}
      {profileModal.open && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
          <form onSubmit={(event) => void submitProfileModal(event)} className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 id="profile-modal-title" className="text-base font-semibold text-[var(--text)]">
                {profileModal.cloneFrom ? `Clone ${profileModal.cloneFrom}` : 'New profile'}
              </h3>
              <button
                type="button"
                onClick={() => setProfileModal({ open: false, cloneFrom: null })}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
                aria-label="Close dialog"
              >
                <X size={16} />
              </button>
            </div>

            <label className="grid gap-1.5 text-xs text-[var(--muted)]">
              Name (letters, digits, - _; starts with a letter)
              <input
                type="text"
                autoFocus
                maxLength={64}
                value={newProfileName}
                onChange={(event) => {
                  setNewProfileName(event.target.value);
                  if (profileFormError) setProfileFormError('');
                }}
                placeholder="e.g. review-focus"
                className={inputClass}
              />
            </label>

            {profileFormError && (
              <div className="rounded-lg border border-pink-400/40 bg-pink-400/10 px-3 py-2 text-xs text-pink-200" role="alert">
                {profileFormError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProfileModal({ open: false, cloneFrom: null })}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-[var(--text)] hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={profileBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[var(--accent-strong)] disabled:opacity-50"
              >
                {profileBusy && <Loader2 size={13} className="animate-spin" />}
                {profileModal.cloneFrom ? 'Clone' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation modal */}
      {confirmState && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 id="confirm-modal-title" className="text-base font-semibold text-[var(--text)]">{confirmState.title}</h3>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-white/10"
                aria-label="Close confirmation"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-sm text-[var(--muted)]">{confirmState.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-[var(--text)] hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => {
                  setConfirmBusy(true);
                  void confirmState.onConfirm()
                    .then(() => setConfirmState(null))
                    .catch((cause) => {
                      showError(errorText(cause, 'Action failed.'));
                      setConfirmState(null);
                    })
                    .finally(() => setConfirmBusy(false));
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                  confirmState.danger
                    ? 'bg-pink-400 text-black hover:bg-pink-300'
                    : 'bg-[var(--accent)] text-black hover:bg-[var(--accent-strong)]'
                }`}
              >
                {confirmBusy && <Loader2 size={13} className="animate-spin" />}
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
