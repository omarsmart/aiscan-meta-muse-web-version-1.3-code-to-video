// Shared types for the conversational Agent view (automation loop UI).

export type AgentWorkflow = 'task' | 'start' | 'continue';
export type AgentRole = 'starter' | 'continuer' | 'reviewer' | 'fixer';

export interface AgentRolePreset {
  provider: string;
  model: string;
}

export const AGENT_ROLES: AgentRole[] = ['starter', 'continuer', 'reviewer', 'fixer'];

export const AGENT_ROLE_LABELS: Record<AgentRole, string> = {
  starter: 'Starter',
  continuer: 'Continuer',
  reviewer: 'Reviewer',
  fixer: 'Fixer',
};

export interface AgentProvider {
  name: string;
  base_url: string;
  key_env: string;
  model: string;
  key_source: string;
  public_models?: boolean;
  error: string;
}

export interface AgentPending {
  block: string;
  verbs: string[];
  kinds: string[];
  summary: string;
  needsApproval: boolean;
  unknownLines: string[];
}

export interface AgentAttachments {
  files?: Array<{ path: string; start?: number | string; end?: number | string }>;
  skills?: string[];
  sections?: string[];
  memQueries?: string[];
  guide?: string;
}

export interface AgentCostEstimate {
  amount: string;
  currency: string;
  source?: string;
  input_tokens?: number;
  output_tokens?: number;
  model?: string;
}

export interface AgentCostTotal {
  amount: string;
  currency: string;
  priced_turns: number;
  unpriced_turns: number;
  complete?: boolean;
}

export interface AgentSession {
  id: string;
  goal: string;
  mode: string;
  workflow?: AgentWorkflow;
  provider: string;
  model: string;
  transcript: string;
  imported: boolean;
  status: string;
  reason: string;
  turns: number;
  totalTokens: number;
  estimatedTokens?: number;
  missingUsageTurns?: number;
  lastCost?: AgentCostEstimate | null;
  costTotal?: AgentCostTotal | null;
  pricedTurns?: number;
  unpricedTurns?: number;
  ledger: string[];
  lastBlock: string;
  replyText: string;
  streamText?: string;
  started: number;
  pending: AgentPending | null;
  sessionPackHash?: string;
}

export interface AgentTranscriptItem {
  file: string;
  sessionId: string;
  goal: string;
  mode: string;
  workflow?: AgentWorkflow;
  status: string;
  reason: string;
  turns: number;
  totalTokens: number;
  estimatedTokens?: number;
  missingUsageTurns?: number;
  lastCost?: AgentCostEstimate | null;
  costTotal?: AgentCostTotal | null;
  pricedTurns?: number;
  unpricedTurns?: number;
  lastBlock: string;
  lastProse?: string;
}

export interface AgentStatus {
  enabled: boolean;
  modes: string[];
  workflows?: AgentWorkflow[];
  roleNames?: AgentRole[];
  providers: AgentProvider[];
  defaults: { provider: string; model: string };
  roles?: Partial<Record<AgentRole, AgentRolePreset>>;
  settingsError: string;
  session: AgentSession | null;
  transcripts: AgentTranscriptItem[];
  manualPack?: { label: string; hash: string; scope: string[] } | null;
}

export interface AgentEvent {
  event: string;
  ts?: number;
  turn?: number;
  goal?: string;
  mode?: string;
  workflow?: AgentWorkflow;
  session_id?: string;
  text?: string;
  prose?: string;
  model?: string;
  warnings?: string[];
  attachments?: AgentAttachments;
  block?: string;
  verbs?: string[];
  kinds?: string[];
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  estimated_tokens?: number;
  usage_estimated?: boolean;
  missing_usage_turns?: number;
  cost?: AgentCostEstimate | null;
  last_cost?: AgentCostEstimate | null;
  cost_total?: AgentCostTotal | null;
  priced_turns?: number;
  unpriced_turns?: number;
  approved?: boolean;
  edited?: boolean;
  attempt?: number;
  unknown_lines?: string[];
  amend?: boolean;
  ok?: boolean;
  summary?: string;
  ledger_line?: string;
  status?: string;
  reason?: string;
}

export function formatAgentCost(cost?: AgentCostEstimate | AgentCostTotal | null): string {
  if (!cost) return 'unknown';
  const amount = Number(cost.amount);
  if (!Number.isFinite(amount)) return `${cost.currency} ${cost.amount}`;
  const text = amount.toFixed(amount >= 1 ? 2 : 6)
    .replace(/0+$/, '').replace(/\.$/, '');
  return `${cost.currency} ${text || '0'}`;
}

export function formatAgentCostTotal(
  total?: AgentCostTotal | null,
  pricedTurns?: number,
  unpricedTurns?: number,
): string {
  const priced = total?.priced_turns ?? pricedTurns ?? 0;
  const unpriced = total?.unpriced_turns ?? unpricedTurns ?? 0;
  if (!total) return unpriced > 0 ? `unpriced (0/${unpriced})` : 'unpriced';
  if (total.complete || unpriced === 0) return formatAgentCost(total);
  return `${formatAgentCost(total)} · ${priced}/${priced + unpriced} priced`;
}

export interface AgentFormPref {
  provider: string;
  model: string;
  mode: string;
  maxTurns: string;
  maxTotalTokens: string;
  maxWallSeconds: string;
  maxFailureStreak: string;
}

export const DEFAULT_AGENT_FORM: AgentFormPref = {
  provider: '',
  model: '',
  mode: 'supervised',
  maxTurns: '20',
  maxTotalTokens: '0',
  maxWallSeconds: '0',
  maxFailureStreak: '3',
};

export const AGENT_ACTIVE_STATUSES = new Set(['running', 'waiting_approval']);
export const AGENT_RUNNING_STATUSES = new Set(['running']);

export function agentStatusChip(status: string): string {
  if (status === 'done' || status === 'ejected') return 'chip ok';
  if (status === 'error') return 'chip err';
  if (status === 'waiting_approval' || status === 'paused' || status === 'budget') return 'chip warn';
  if (status === 'running' || status === 'waiting_input') return 'chip accent';
  return 'chip';
}

export function agentStatusLabel(status: string): string {
  if (status === 'waiting_input') return 'awaiting reply';
  if (status === 'waiting_approval') return 'approval needed';
  if (status === 'plan_only') return 'plan ready';
  if (status === 'loop_detected') return 'loop stopped';
  return status || 'idle';
}

export function workflowLabel(wf?: string): string {
  if (wf === 'start') return 'Project Start';
  if (wf === 'continue') return 'Project Continue';
  return 'Task';
}

export function modeLabel(mode?: string): string {
  if (mode === 'plan-only') return 'Plan';
  if (mode === 'autopilot') return 'Autopilot';
  return 'Supervised';
}

export function parseAgentBudget(value: string, min: number, max: number): number | null {
  const v = value.trim();
  if (!/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n >= min && n <= max ? n : null;
}
