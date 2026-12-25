import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowDown, Bot, Check, ChevronDown, ChevronRight, CircleAlert, ClipboardCopy,
  Copy, FileDiff, Pencil, RefreshCw, ThumbsDown, ThumbsUp, User, Zap,
} from 'lucide-react';
import { post } from '../lib/api';
import { useToast } from '../lib/toast';
import { useClipboard } from '../lib/clipboard';
import { DiffViewer } from './diff-viewer';
import { AgentMarkdown } from './agent-markdown';
import { AgentFloatingLog } from './agent-log-panel';
import {
  agentStatusChip, agentStatusLabel, formatAgentCost, formatAgentCostTotal,
  modeLabel, workflowLabel,
  type AgentAttachments, type AgentEvent, type AgentSession,
} from './agent-types';

interface PreviewItem {
  n?: number;
  verb: string;
  target?: string;
  status: string;
  detail?: string;
  reason?: string;
  diff?: string;
  needsKey?: boolean;
}

interface PreviewResponse {
  items: PreviewItem[];
  counts: { error: number; refused: number; skip: number };
}

function AttachmentChips({ attachments }: { attachments?: AgentAttachments }) {
  if (!attachments) return null;
  const files = attachments.files ?? [];
  const skills = attachments.skills ?? [];
  const sections = attachments.sections ?? [];
  const mem = attachments.memQueries ?? [];
  const guide = attachments.guide ?? '';
  if (!files.length && !skills.length && !sections.length && !mem.length && !guide) return null;
  return (
    <div className="agent-chip-row">
      {files.map((f, i) => (
        <span key={`af-${i}`} className="chip accent">
          file: {f.start ? `${f.path}:${f.start}-${f.end || f.start}` : f.path}
        </span>
      ))}
      {skills.map((s, i) => <span key={`as-${i}`} className="chip accent">skill: {s}</span>)}
      {sections.map((s, i) => <span key={`asec-${i}`} className="chip">section: {s}</span>)}
      {mem.map((q, i) => <span key={`am-${i}`} className="chip">mem: {q}</span>)}
      {guide && <span className="chip warn">guide: {guide}</span>}
    </div>
  );
}

function BlockCard({
  block, verbs, kinds, defaultOpen = false, onPreview, onEject,
}: {
  block: string;
  verbs?: string[];
  kinds?: string[];
  defaultOpen?: boolean;
  onPreview: (block: string) => void;
  onEject: (block: string) => void;
}) {
  const { copyWithFallback } = useClipboard();
  const [open, setOpen] = useState(defaultOpen);
  const lineCount = block.split('\n').length;
  const groupDirectives = (list?: string[]) => {
    const groups: { name: string; count: number }[] = [];
    const index = new Map<string, number>();
    for (const raw of list ?? []) {
      const name = (raw ?? '').trim();
      if (!name) continue;
      const at = index.get(name);
      if (at === undefined) {
        index.set(name, groups.length);
        groups.push({ name, count: 1 });
      } else {
        groups[at].count += 1;
      }
    }
    return groups.sort((a, b) => b.count - a.count);
  };
  const verbGroups = groupDirectives(verbs);
  const kindGroups = groupDirectives(kinds);
  return (
    <div className="agent-block-card">
      <button type="button" className="agent-block-head" onClick={() => setOpen((v) => !v)}
        aria-expanded={open}>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <strong>.aiscan block</strong>
        <span className="muted small">{lineCount}L</span>
        {verbGroups.slice(0, 5).map((g) => (
          <span key={g.name} className="chip" title={g.count > 1 ? `${g.name} × ${g.count}` : g.name}>
            {g.name}{g.count > 1 ? ` ×${g.count}` : ''}
          </span>
        ))}
        {verbGroups.length > 5 && (
          <span className="chip muted" title={verbGroups.slice(5).map((g) => g.name).join(', ')}>+{verbGroups.length - 5} more</span>
        )}
        {kindGroups.slice(0, 3).map((g) => (
          <span key={g.name} className={`chip ${g.name === 'write' || g.name === 'exec' || g.name === 'commit' ? 'warn' : ''}`}>
            {g.name}{g.count > 1 ? ` ×${g.count}` : ''}
          </span>
        ))}
        {kindGroups.length > 3 && (
          <span className="chip muted" title={kindGroups.slice(3).map((g) => g.name).join(', ')}>+{kindGroups.length - 3} more</span>
        )}
      </button>
      {open && (
        <div className="agent-block-body">
          <pre className="agent-block-pre">{block}</pre>
          <div className="agent-card-actions">
            <button type="button" className="ib small" title="Preview changes" aria-label="Preview changes"
              onClick={() => onPreview(block)}>
              <FileDiff size={16} />
            </button>
            <button type="button" className="ib small" title="Copy block" aria-label="Copy block"
              onClick={() => void copyWithFallback(block, 'Block copied')}>
              <Copy size={16} />
            </button>
            <button type="button" className="ib small" title="Open block in Run" aria-label="Open block in Run"
              onClick={() => onEject(block)}>
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CopyBtn({ text, label = 'Copy' }: { text: string; label?: string }) {
  const { copyWithFallback } = useClipboard();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  if (!text) return null;
  return (
    <button
      type="button"
      className={`ib small agent-copy-btn ${copied ? 'is-copied' : ''}`}
      title={copied ? 'Copied' : label}
      aria-label={copied ? 'Copied' : label}
      onClick={() => {
        void copyWithFallback(text, `${label} copied`).then(() => {
          setCopied(true);
          if (timerRef.current !== null) window.clearTimeout(timerRef.current);
          timerRef.current = window.setTimeout(() => setCopied(false), 1400);
        });
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

function userCopyText(ev: AgentEvent): string {
  if (ev.text?.trim()) return ev.text;
  const parts: string[] = [];
  const att = ev.attachments;
  if (att?.files?.length) parts.push(...att.files.map((f) => `file: ${f.path}${f.start ? `:${f.start}-${f.end || f.start}` : ''}`));
  if (att?.skills?.length) parts.push(...att.skills.map((s) => `skill: ${s}`));
  if (att?.sections?.length) parts.push(...att.sections.map((s) => `section: ${s}`));
  if (att?.memQueries?.length) parts.push(...att.memQueries.map((q) => `mem: ${q}`));
  if (att?.guide) parts.push(`guide: ${att.guide}`);
  return parts.join('\n');
}

function agentCopyText(ev: AgentEvent): string {
  const prose = ev.prose?.trim() || '';
  const block = ev.block?.trim() || '';
  if (prose && block) {
    const fence = String.fromCharCode(96).repeat(3);
    return `${prose}\n\n${fence}aiscan\n${block}\n${fence}`;
  }
  return prose || block;
}

function EventCard({
  ev, hasUserMessages, hideEndReason, onPreview, onEject,
}: {
  ev: AgentEvent;
  hasUserMessages: boolean;
  hideEndReason?: boolean;
  onPreview: (block: string) => void;
  onEject: (block: string) => void;
}) {
  const kind = ev.event;
  if (kind === 'session_start' || kind === 'session_resume') {
    if (hasUserMessages) {
      return (
        <div className="agent-pill-row">
          <span className="chip">
            {kind === 'session_resume' ? 'Resumed' : workflowLabel(ev.workflow)} · {modeLabel(ev.mode)}
          </span>
        </div>
      );
    }
    return (
      <div className="agent-card agent-card-user">
        <div className="agent-card-head">
          <User size={13} />
          <strong>{kind === 'session_resume' ? 'Resumed' : workflowLabel(ev.workflow)}</strong>
          {ev.mode && <span className="chip">{modeLabel(ev.mode)}</span>}
          <CopyBtn text={ev.goal || ''} label="Copy prompt" />
        </div>
        <p className="agent-card-goal">{ev.goal}</p>
      </div>
    );
  }
  if (kind === 'user_message') {
    return (
      <div className="agent-card agent-card-user">
        <div className="agent-card-head">
          <User size={13} />
          <strong>You</strong>
          {ev.workflow && ev.workflow !== 'task' && <span className="chip accent">{workflowLabel(ev.workflow)}</span>}
          {ev.mode && <span className="chip">{modeLabel(ev.mode)}</span>}
          <CopyBtn text={userCopyText(ev)} label="Copy message" />
        </div>
        {ev.text && <p className="agent-card-goal">{ev.text}</p>}
        <AttachmentChips attachments={ev.attachments} />
      </div>
    );
  }
  if (kind === 'model_reply') {
    const tokens = Number(ev.total_tokens || 0);
    const estTokens = Number(ev.estimated_tokens || 0);
    const inTok = Number(ev.prompt_tokens || 0);
    const outTok = Number(ev.completion_tokens || 0);
    const tokTitle = tokens > 0 && (inTok > 0 || outTok > 0)
      ? `${inTok.toLocaleString()} in · ${outTok.toLocaleString()} out`
      : tokens > 0
        ? 'Reported by provider'
        : estTokens > 0
          ? 'Estimated locally because provider omitted usage (never billed as USD)'
          : 'Provider did not return token usage for this turn';
    return (
      <div className="agent-card agent-card-agent">
        <div className="agent-card-head">
          <Bot size={16} />
          <strong>Agent</strong>
          <span className="muted small">turn {ev.turn}</span>
          {ev.model && <span className="chip">{ev.model}</span>}
          <span className="muted small" title={tokTitle}>
            {tokens > 0
              ? `${tokens.toLocaleString()} tok`
              : estTokens > 0
                ? `~${estTokens.toLocaleString()} tok (est)`
                : 'tok n/a'}
          </span>
          <span className={`chip ${ev.cost ? 'accent' : ''}`}
            title={ev.cost?.source
              ? `Rate source: ${ev.cost.source}`
              : tokens === 0
                ? 'Provider omitted token usage for this turn'
                : 'No provider or user rate configured for this model (add rates in automation.json)'}>
            {ev.cost ? formatAgentCost(ev.cost) : 'unpriced'}
          </span>
          <CopyBtn text={agentCopyText(ev)} label="Copy reply" />
        </div>
        {ev.prose && <AgentMarkdown text={ev.prose} />}
        {ev.warnings && ev.warnings.length > 0 && (
          <p className="agent-hint warn-text">{ev.warnings.join(' · ')}</p>
        )}
        {ev.block && (
          <BlockCard
            block={ev.block}
            verbs={ev.verbs}
            kinds={ev.kinds}
            defaultOpen={true}
            onPreview={onPreview}
            onEject={onEject}
          />
        )}
      </div>
    );
  }
  if (kind === 'directive_repair') {
    return (
      <div className="agent-card-decision">
        <RefreshCw size={14} />
        <span>auto-repaired invalid directive{ev.attempt ? ` (attempt ${ev.attempt})` : ''}</span>
      </div>
    );
  }
  if (kind === 'guard_reject') {
    return (
      <div className="agent-card-decision">
        <CircleAlert size={14} />
        <span>guard skipped scan{ev.reason ? `: ${ev.reason}` : ''}</span>
      </div>
    );
  }
  if (kind === 'approval') {
    const label = ev.edited ? 'edited & approved' : ev.approved ? 'approved' : 'declined';
    return (
      <div className="agent-card-decision">
        {ev.approved ? <ThumbsUp size={14} /> : <ThumbsDown size={14} />}
        <span>{label}</span>
      </div>
    );
  }
  if (kind === 'run_outcome') {
    const outcomeText = `${ev.ok ? 'Run OK' : 'Run failed'} (turn ${ev.turn ?? '?'})${ev.summary ? `: ${ev.summary}` : ''}`;
    return (
      <div
        className={`agent-outcome-pill ${ev.ok ? 'is-ok' : 'is-fail'}`}
        style={{ display: 'flex', alignItems: 'center', flexWrap: 'nowrap', gap: 8, whiteSpace: 'nowrap', overflow: 'hidden' }}
      >
        {ev.ok
          ? <Check size={16} style={{ flexShrink: 0 }} />
          : <CircleAlert size={16} style={{ flexShrink: 0 }} />}
        <strong style={{ flexShrink: 0 }}>{ev.ok ? 'Run OK' : 'Run failed'}</strong>
        <span className="muted small" style={{ flexShrink: 0 }}>turn {ev.turn}</span>
        {ev.summary && (
          <span
            className="agent-outcome-summary"
            title={ev.summary}
            style={{ minWidth: 0, flex: '1 1 auto', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            {ev.summary}
          </span>
        )}
        <span style={{ flexShrink: 0, display: 'inline-flex' }}>
          <CopyBtn text={outcomeText} label="Copy outcome" />
        </span>
      </div>
    );
  }
  if (kind === 'session_end') {
    if (ev.status === 'waiting_input') return null;
    const hideInlineReason = Boolean(hideEndReason);
    const totalTok = Number(ev.total_tokens || 0);
    const estTok = Number(ev.estimated_tokens || 0);
    const missingTok = Number(ev.missing_usage_turns || 0);
    const priced = ev.priced_turns ?? 0;
    const unpriced = ev.unpriced_turns ?? 0;
    return (
      <div className="agent-pill-row">
        <span className={agentStatusChip(ev.status || '')}>
          <Zap size={14} />
          <span>{agentStatusLabel(ev.status || '')}{!hideInlineReason && ev.reason ? ` · ${ev.reason}` : ''}</span>
        </span>
        {(totalTok > 0 || estTok > 0) && (
          <span className="chip"
            title={missingTok > 0
              ? `${totalTok.toLocaleString()} reported tok; ${missingTok} turn(s) omitted usage${estTok > 0 ? ` (~${estTok.toLocaleString()} estimated)` : ''}`
              : `${totalTok.toLocaleString()} reported tokens across session`}>
            {totalTok.toLocaleString()} tok{estTok > 0 ? ` + ~${estTok.toLocaleString()} est` : ''}
          </span>
        )}
        {(ev.cost_total || priced > 0 || unpriced > 0) && (
          <span className="chip"
            title={`${priced} priced, ${unpriced} unpriced${unpriced > 0 ? ' — add per-model rates in automation.json for unpriced models' : ''}`}>
            {formatAgentCostTotal(ev.cost_total, priced, unpriced)}
          </span>
        )}
      </div>
    );
  }
  return null;
}

export function AgentTimeline({
  session, events, hideLastEndReason = false, onEject, onDeclineAndReply,
}: {
  session: AgentSession;
  events: AgentEvent[];
  hideLastEndReason?: boolean;
  onEject: (block: string) => void | Promise<boolean | void>;
  onDeclineAndReply?: () => void;
}) {
  const { toast, errToast } = useToast();
  const { copyWithFallback } = useClipboard();
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editText, setEditText] = useState('');
  const [busy, setBusy] = useState('');
  const pending = session.pending;
  const hasUserMessages = events.some((e) => e.event === 'user_message');
  let lastEndIdx = -1;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (events[i].event === 'session_end') {
      lastEndIdx = i;
      break;
    }
  }

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    nearBottomRef.current = true;
    setShowJump(false);
  }, []);

  useLayoutEffect(() => {
    if (nearBottomRef.current) scrollToBottom(false);
  }, [events.length, session.status, Boolean(pending), session.streamText?.length, scrollToBottom]);

  useEffect(() => {
    if (pending?.block) setEditText(pending.block);
    else { setEditText(''); setEditOpen(false); }
  }, [pending?.block]);

  const openPreview = useCallback(async (block: string) => {
    if (previewBusy) return;
    setPreviewBusy(true);
    try {
      const d = await post<PreviewResponse>('/api/aiscan/preview', { text: block });
      if (!d.items.length) {
        toast('No file, patch, shell or commit directives in this block.', 'info');
        return;
      }
      setPreview(d);
    } catch (cause) {
      errToast(cause);
    } finally {
      setPreviewBusy(false);
    }
  }, [previewBusy, toast, errToast]);

  const decide = useCallback((action: 'approve' | 'decline' | 'edit', replyAfter = false) => {
    const run = async () => {
      if (action === 'edit' && !editText.trim()) {
        toast('Edited block is empty.', 'err');
        return;
      }
      await post('/api/automation/approve',
        action === 'edit' ? { action, text: editText } : { action });
      if (replyAfter && onDeclineAndReply) {
        onDeclineAndReply();
        toast('Declined — type feedback below to redirect the agent.', 'info');
      } else {
        toast(action === 'decline' ? 'Block declined.' : 'Block approved.', 'ok');
      }
      setEditOpen(false);
    };
    setBusy(replyAfter ? 'decline-reply' : action);
    run().catch(errToast).finally(() => setBusy(''));
  }, [editText, toast, errToast, onDeclineAndReply]);

  const eject = useCallback(async (blockArg?: string) => {
    const block = blockArg || pending?.block || session.lastBlock || '';
    if (!block || busy) return;
    setBusy('eject');
    try {
      const marked = await onEject(block);
      await copyWithFallback(
        block,
        marked === false
          ? 'Block copied to clipboard.'
          : 'Block copied and loaded into the Run editor.',
      );
    } finally {
      setBusy('');
    }
  }, [pending?.block, session.lastBlock, busy, onEject, copyWithFallback]);

  return (
    <div className="agent-thread-wrap">
      <AgentFloatingLog events={events} />
      <div className="agent-timeline" ref={scrollRef} role="log" aria-live="polite" aria-label="Agent conversation"
        onScroll={(e) => {
          const el = e.currentTarget;
          const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
          const near = dist < 64;
          nearBottomRef.current = near;
          setShowJump(!near && el.scrollHeight > el.clientHeight + 80);
        }}>
        {events.map((ev, i) => (
          <EventCard
            key={`${ev.event}-${ev.turn ?? i}-${i}`}
            ev={ev}
            hasUserMessages={hasUserMessages}
            hideEndReason={Boolean(hideLastEndReason && i === lastEndIdx && ev.event === 'session_end')}
            onPreview={openPreview}
            onEject={(block) => { void eject(block); }}
          />
        ))}

        {session.status === 'running' && !pending && (
          session.streamText ? (
            <div className="agent-card agent-card-agent agent-card-streaming">
              <div className="agent-card-head">
                <Bot size={16} />
                <strong>Agent</strong>
                <span className="dot run" />
                <span className="muted small">streaming…</span>
              </div>
              <AgentMarkdown text={session.streamText} />
              <span className="agent-stream-caret" aria-hidden="true" />
            </div>
          ) : (
            <div className="agent-thinking">
              <span className="dot run" />
              <span>Agent is thinking…</span>
            </div>
          )
        )}

        {pending && (
          <div className="agent-card agent-card-approval" role="alert" aria-label="Approval needed">
            <div className="agent-card-head">
              <CircleAlert size={16} />
              <strong>Approval needed</strong>
              <span className="muted small">{pending.summary}</span>
              <CopyBtn text={editOpen ? editText : pending.block} label="Copy block" />
            </div>
            <div className="agent-chip-row">
              {(() => {
                const tally = (items: string[]) => {
                  const counts = new Map<string, number>();
                  for (const item of items) {
                    if (!item) continue;
                    counts.set(item, (counts.get(item) ?? 0) + 1);
                  }
                  return Array.from(counts, ([name, count]) => ({ name, count }));
                };
                const kinds = tally(pending.kinds);
                const verbs = tally(pending.verbs);
                const shownVerbs = verbs.slice(0, 8);
                const hiddenVerbs = verbs.slice(8);
                return (
                  <>
                    {kinds.map((g) => (
                      <span key={`k-${g.name}`} className="chip warn">
                        {g.name}{g.count > 1 ? ` ×${g.count}` : ''}
                      </span>
                    ))}
                    {shownVerbs.map((g) => (
                      <span key={`v-${g.name}`} className="chip">
                        {g.name}{g.count > 1 ? ` ×${g.count}` : ''}
                      </span>
                    ))}
                    {hiddenVerbs.length > 0 && (
                      <span
                        key="v-more"
                        className="chip"
                        title={hiddenVerbs.map((g) => (g.count > 1 ? `${g.name} ×${g.count}` : g.name)).join(', ')}
                      >
                        +{hiddenVerbs.length} more
                      </span>
                    )}
                  </>
                );
              })()}
            </div>
            {pending.unknownLines.length > 0 && (
              <p className="agent-hint">Unknown lines: {pending.unknownLines.join(' · ')}</p>
            )}
            {editOpen ? (
              <textarea className="input agent-approval-input" rows={10} value={editText}
                aria-label="Pending .aiscan block, editable before approval"
                onChange={(e) => setEditText(e.target.value)} />
            ) : (
              <pre className="agent-block-pre">{pending.block}</pre>
            )}
            <div className="agent-approval-actions">
              {editOpen ? (
                <>
                  <button type="button" className="btn primary" title="Run edited block"
                    disabled={Boolean(busy) || !editText.trim() || editText === pending.block}
                    onClick={() => decide('edit')}>
                    <Check size={16} /><span>Run edited</span>
                  </button>
                  <button type="button" className="btn" title="Cancel editing" disabled={Boolean(busy)}
                    onClick={() => { setEditText(pending.block); setEditOpen(false); }}>
                    <span>Cancel</span>
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn primary" title="Approve and execute block"
                    disabled={Boolean(busy) || previewBusy}
                    onClick={() => decide('approve')}>
                    <ThumbsUp size={16} /><span>Approve</span>
                  </button>
                  <button type="button" className="btn" title="Edit block before running"
                    disabled={Boolean(busy)}
                    onClick={() => setEditOpen(true)}>
                    <Pencil size={16} /><span>Edit</span>
                  </button>
                </>
              )}
              <button type="button" className="btn danger" title="Decline block"
                disabled={Boolean(busy)}
                onClick={() => decide('decline')}>
                <ThumbsDown size={16} /><span>Decline</span>
              </button>
              <button type="button" className="ib" title="Preview changes" aria-label="Preview changes"
                disabled={previewBusy}
                onClick={() => void openPreview(editOpen ? editText : pending.block)}>
                <FileDiff size={16} />
              </button>
              <button type="button" className="ib" title="Open block in Run editor" aria-label="Open in Run"
                disabled={Boolean(busy)}
                onClick={() => { void eject(); }}>
                <RefreshCw size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {showJump && (
        <button type="button" className="ib agent-jump-btn" onClick={() => scrollToBottom(true)}
          title="Scroll to latest message" aria-label="Scroll to latest message">
          <ArrowDown size={16} />
        </button>
      )}

      {preview && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Preview changes"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setPreview(null); }}>
          <div className="modal agent-preview-modal">
            <div className="modal-head">
              <strong>Preview · nothing runs until you approve</strong>
              <button type="button" className="ib small" aria-label="Close preview" onClick={() => setPreview(null)}>×</button>
            </div>
            <div className="modal-body">
              <div className="agent-pv-summary">
                <span className="chip err">{preview.counts.error} error(s)</span>
                <span className="chip warn">{preview.counts.refused} refused</span>
                <span className="chip">{preview.counts.skip} skipped</span>
                <span className="spacer" />
                <button type="button" className="btn small ghost"
                  onClick={() => void copyWithFallback(
                    preview.items
                      .filter((i) => i.status === 'error' || i.status === 'refused')
                      .map((i) => `#${i.n ?? '?'} ${i.verb} ${i.target ?? ''}: ${i.detail ?? ''}`)
                      .join('\n'),
                    'All errors copied')}>
                  <ClipboardCopy size={13} />Copy errors
                </button>
              </div>
              {preview.items.map((it, idx) => (
                <div key={idx} className="agent-pv-item">
                  <div className="agent-pv-row">
                    {it.n != null && <span className="chip">#{it.n}</span>}
                    <strong>{it.verb}</strong>
                    <span className="mono small agent-pv-target">{it.target}</span>
                    <span className={`chip ${it.status === 'error' || it.status === 'refused' ? 'err' : it.status === 'skip' ? '' : 'ok'}`}>{it.status}</span>
                    {it.needsKey && <span className="chip warn">needs key</span>}
                  </div>
                  {it.detail && <p className="agent-hint">{it.detail}</p>}
                  {it.diff && <DiffViewer diff={it.diff} />}
                </div>
              ))}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setPreview(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
