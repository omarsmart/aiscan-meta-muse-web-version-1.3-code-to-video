import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronDown, ChevronUp, GripHorizontal, RotateCcw, WrapText } from 'lucide-react';
import { getRunStatus } from '../lib/api';
import { useStudioEvents } from '../lib/events';

const STORAGE_KEY = 'aiscan.agent.float.log.v1';
const MIN_W = 260;
const MIN_H = 120;
const COLLAPSED_SIZE = 46;
const EDGE = 8;
const LOG_CAP = 1000;

interface PanelState {
  x: number;
  y: number;
  w: number;
  h: number;
  collapsed: boolean;
  wrap: boolean;
}

function clampPanel(p: PanelState): PanelState {
  if (typeof window === 'undefined') return p;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxW = Math.max(MIN_W, vw - EDGE * 2);
  const maxH = Math.max(MIN_H, vh - EDGE * 2);
  const w = Math.min(Math.max(p.w, MIN_W), maxW);
  const h = Math.min(Math.max(p.h, MIN_H), maxH);
  const visibleW = p.collapsed ? COLLAPSED_SIZE : w;
  const visibleH = p.collapsed ? COLLAPSED_SIZE : h;
  const x = Math.min(Math.max(p.x, EDGE), Math.max(EDGE, vw - visibleW - EDGE));
  const y = Math.min(Math.max(p.y, EDGE), Math.max(EDGE, vh - visibleH - EDGE));
  return { ...p, w, h, x, y };
}

function defaultPanel(): PanelState {
  if (typeof window === 'undefined') return { x: 24, y: 80, w: 400, h: 220, collapsed: false, wrap: true };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(420, Math.max(MIN_W, vw - 32));
  const h = Math.min(260, Math.max(MIN_H, Math.round(vh * 0.34)));
  const x = Math.max(EDGE, vw - w - 16);
  const y = Math.max(64, vh - h - 96);
  return clampPanel({ x, y, w, h, collapsed: false, wrap: true });
}

function classifyRunLine(l: string): string {
  if (/^— finished with exit code /.test(l)) return /exit code 0\b/.test(l) ? 'l-ok' : 'l-fail';
  if (/\[FAIL\]|✗|ABORTED|error:/i.test(l)) return 'l-fail';
  if (/⚠|warn/i.test(l)) return 'l-warn';
  if (/\[OK\s*\]|✓/.test(l)) return 'l-ok';
  if (/^\s*(Scanning|Walking|Found|Processing)/.test(l)) return 'l-dim';
  return '';
}

function lineClass(line: string): string {
  if (line.startsWith('$ ')) return ' is-cmd';
  const c = classifyRunLine(line);
  return c ? ` ${c}` : '';
}

export function AgentFloatingLog(_props?: { events?: unknown[] }) {
  const { subscribe } = useStudioEvents();
  const [panel, setPanel] = useState<PanelState>(() => {
    const def = defaultPanel();
    if (typeof window === 'undefined') return def;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<PanelState>;
        return clampPanel({ ...def, ...saved, wrap: saved.wrap === false ? false : def.wrap });
      }
    } catch { /* ignore storage errors */ }
    return def;
  });
  const [lines, setLines] = useState<string[]>([]);
  const dragRef = useRef<{ ox: number; oy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const resizeRef = useRef<{ ox: number; oy: number; w: number; h: number } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const runIdRef = useRef(0);

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(panel)); } catch { /* ignore */ }
  }, [panel]);

  useEffect(() => {
    const onWinResize = () => setPanel((p) => clampPanel(p));
    window.addEventListener('resize', onWinResize);
    window.visualViewport?.addEventListener('resize', onWinResize);
    return () => {
      window.removeEventListener('resize', onWinResize);
      window.visualViewport?.removeEventListener('resize', onWinResize);
    };
  }, []);

  const restore = useCallback(async () => {
    try {
      const st = await getRunStatus();
      runIdRef.current = st.id;
      setLines((st.lines || []).slice(-LOG_CAP));
      nearBottomRef.current = true;
    } catch { /* offline or unavailable */ }
  }, []);

  useEffect(() => {
    void restore();
    const unsubStart = subscribe<{ id: number; flags?: string[]; authorized?: boolean }>('run-start', (data) => {
      runIdRef.current = data.id;
      const head = `$ run #${data.id} ${data.flags?.join(' ') || ''}${data.authorized ? '  [authorized]' : ''}`.replace(/\s+$/, '');
      setLines([head]);
      nearBottomRef.current = true;
    });
    const unsubRun = subscribe<{ id: number; line?: string }>('run', (data) => {
      if (data.id !== runIdRef.current) return;
      const line = data.line ?? '';
      setLines((prev) => {
        const next = [...prev, line];
        return next.length > LOG_CAP ? next.slice(next.length - LOG_CAP) : next;
      });
    });
    const unsubDone = subscribe<{ id: number; exitCode: number }>('run-done', (data) => {
      if (data.id !== runIdRef.current) return;
      const tail = `— finished with exit code ${data.exitCode}`;
      setLines((prev) => {
        const next = [...prev, tail];
        return next.length > LOG_CAP ? next.slice(next.length - LOG_CAP) : next;
      });
    });
    const unsubOnline = subscribe('online', () => { void restore(); });
    return () => { unsubStart(); unsubRun(); unsubDone(); unsubOnline(); };
  }, [subscribe, restore]);

  useLayoutEffect(() => {
    if (panel.collapsed || !nearBottomRef.current) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, panel.collapsed, panel.h, panel.wrap]);

  const onListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  const endGesture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    }
    dragRef.current = null;
    resizeRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  const onHeadDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const onButton = Boolean((e.target as HTMLElement).closest('button'));
    if (onButton && !panel.collapsed) return;
    suppressClickRef.current = false;
    dragRef.current = {
      ox: e.clientX - panel.x,
      oy: e.clientY - panel.y,
      sx: e.clientX,
      sy: e.clientY,
      moved: false,
    };
    if (!onButton) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const onHeadMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    if (e.buttons === 0) { dragRef.current = null; return; }
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
      d.moved = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    const x = e.clientX - d.ox;
    const y = e.clientY - d.oy;
    setPanel((p) => clampPanel({ ...p, x, y }));
  };

  const onResizeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = { ox: e.clientX, oy: e.clientY, w: panel.w, h: panel.h };
  };

  const onResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = resizeRef.current;
    if (!r) return;
    const w = r.w + (e.clientX - r.ox);
    const h = r.h + (e.clientY - r.oy);
    setPanel((p) => clampPanel({ ...p, w, h }));
  };

  return (
    <section
      className={`agent-float-log${panel.collapsed ? ' is-collapsed' : ''}`}
      style={{ left: panel.x, top: panel.y, width: panel.w, height: panel.collapsed ? undefined : panel.h }}
      role="dialog"
      aria-label="Run log"
    >
      <div
        className="agent-float-log-head"
        onPointerDown={onHeadDown}
        onPointerMove={onHeadMove}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        title={panel.collapsed ? 'Drag to move · click to expand' : 'Drag to move'}
      >
        <GripHorizontal size={15} className="agent-float-log-grip" aria-hidden="true" />
        <strong className="agent-float-log-title">Run log</strong>
        <span className="agent-float-log-count">{lines.length}</span>
        <div className="agent-float-log-actions">
          <button type="button" className="ib small" title={panel.wrap ? 'Disable line wrap' : 'Enable line wrap'}
            aria-label={panel.wrap ? 'Disable line wrap' : 'Enable line wrap'}
            aria-pressed={panel.wrap}
            onClick={() => setPanel((p) => ({ ...p, wrap: !p.wrap }))}>
            <WrapText size={14} />
          </button>
          <button type="button" className="ib small" title="Reset position and size" aria-label="Reset log position and size"
            onClick={() => { nearBottomRef.current = true; setPanel((p) => ({ ...defaultPanel(), wrap: p.wrap })); }}>
            <RotateCcw size={14} />
          </button>
          <button type="button" className="ib small agent-float-log-toggle" title={panel.collapsed ? 'Expand log' : 'Collapse log'}
            aria-label={panel.collapsed ? 'Expand log' : 'Collapse log'}
            aria-expanded={!panel.collapsed}
            onClick={() => {
              if (suppressClickRef.current) { suppressClickRef.current = false; return; }
              if (panel.collapsed) nearBottomRef.current = true;
              setPanel((p) => {
                if (!p.collapsed) {
                  return clampPanel({ ...p, x: p.x + p.w - COLLAPSED_SIZE, collapsed: true });
                }
                return clampPanel({ ...p, x: p.x - (p.w - COLLAPSED_SIZE), collapsed: false });
              });
            }}>
            {panel.collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>
      {!panel.collapsed && (
        <div className="agent-float-log-body">
          <div className={`agent-float-log-list agent-float-log-run${panel.wrap ? '' : ' is-nowrap'}`} ref={listRef} onScroll={onListScroll}>
            {lines.length === 0 ? (
              <p className="muted small agent-float-log-empty">No run output yet.</p>
            ) : (
              lines.map((line, i) => (
                <div key={i} className={`agent-float-log-line${lineClass(line)}`}>{line || '\u00a0'}</div>
              ))
            )}
          </div>
        </div>
      )}
      {!panel.collapsed && (
        <div
          className="agent-float-log-resize"
          role="separator"
          aria-label="Resize log"
          aria-orientation="horizontal"
          onPointerDown={onResizeDown}
          onPointerMove={onResizeMove}
          onPointerUp={endGesture}
          onPointerCancel={endGesture}
        />
      )}
    </section>
  );
}
