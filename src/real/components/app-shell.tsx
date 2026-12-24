// @ts-nocheck
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BookOpen, Bot, Boxes, Brain, ChevronsLeft, ChevronsRight, ClipboardList, Command, Cpu, FileText, FileCode2, GitBranch, History, Keyboard, LayoutDashboard, Maximize2, Minimize2, Moon, MoreHorizontal, Palette, Play, Search, Settings2, ShieldCheck, Sun, X } from 'lucide-react';
import { getLspStatus, type LspStatusResponse } from '../lib/api';
import { useCommands } from '../lib/commands';
import { useStudioEvents, useStudioTopic } from '../lib/events';
import { getPref, setPref } from '../lib/prefs';
import { useSession } from '../lib/session';
import {
  bindingKey,
  CHORD_TIMEOUT_MS,
  dispatchShortcutEvent,
  formatBinding,
  hasOpenModal,
  isInCodeMirror,
  isTypingTarget,
  matchesBinding,
  matchesChordKey,
  NAV_SHORTCUT_BY_VIEW,
  parseChord,
  SHORTCUT_IDS,
  useShortcuts,
  VIEW_BY_NAV_SHORTCUT,
  withShortcutTip,
  type ShortcutId,
} from '../lib/shortcuts';
import { useTheme } from '../lib/theme';
import { LspModal, RenameModal } from './lsp-modal';
import { ShortcutsModal } from './shortcuts-modal';

export type ViewId = 'overview' | 'tasks' | 'memory' | 'notes' | 'git' | 'history' | 'packs' | 'library' | 'reviews' | 'agent' | 'run' | 'files' | 'search' | 'settings';

interface NavItem { id: ViewId; label: string; icon: typeof LayoutDashboard; }
interface PaletteAction { id: string; label: string; hint: string; run: () => void; }

const navItems: NavItem[] = [
  { id: 'run', label: 'Run', icon: Play },
  { id: 'agent', label: 'Agent', icon: Bot },
  { id: 'files', label: 'Files', icon: FileCode2 },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList },
  { id: 'notes', label: 'Notes', icon: FileText },
  { id: 'reviews', label: 'Reviews', icon: ShieldCheck },
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'history', label: 'History', icon: History },
  { id: 'git', label: 'Git', icon: GitBranch },
  { id: 'packs', label: 'Packs', icon: Boxes },
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'settings', label: 'Settings', icon: Settings2 },
];

export const VIEW_IDS: ViewId[] = navItems.map((n) => n.id);

// Views that render a .view-pane root and own their internal scrolling.
// Explicit set instead of CSS :has() — portable to every browser/WebView.
export const PANE_VIEWS = new Set<ViewId>(['run', 'agent']);

const PRIMARY_VIEWS: ViewId[] = ['run', 'agent', 'files', 'memory'];

export function AppShell({ activeView, onViewChange, children }: { activeView: ViewId; onViewChange: (view: ViewId) => void; children: ReactNode }) {
  const [railCollapsed, setRailCollapsed] = useState(() => getPref('rail.collapsed', false));
  const [moreOpen, setMoreOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lspModalOpen, setLspModalOpen] = useState(false);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [chordFirst, setChordFirst] = useState<string | null>(null);
  const chordTimerRef = useRef<number | null>(null);
  const [lspStatus, setLspStatus] = useState<LspStatusResponse | null>(null);
  const [full, setFull] = useState(false);
  const paletteInputRef = useRef<HTMLInputElement>(null);
  const { choice, setChoice, custom, updateCustom } = useTheme();
  const { session } = useSession();
  const { connected, running } = useStudioEvents();
  const { commands, run: runCommand } = useCommands();
  const { bindings, overrides } = useShortcuts();

  const refreshLsp = () => { void getLspStatus().then(setLspStatus).catch(() => {}); };
  useEffect(refreshLsp, [activeView]);
  useStudioTopic(['lsp'], refreshLsp);

  const navigate = (view: ViewId) => {
    onViewChange(view);
    setMoreOpen(false);
    setPaletteOpen(false);
  };

  const toggleRail = () => {
    setRailCollapsed((prev) => {
      setPref('rail.collapsed', !prev);
      return !prev;
    });
  };

  const toggleFull = async () => {
    const next = !full;
    setFull(next);
    try {
      if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      /* header-only full screen still works */
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const clearChord = () => {
    if (chordTimerRef.current !== null) {
      window.clearTimeout(chordTimerRef.current);
      chordTimerRef.current = null;
    }
    setChordFirst(null);
  };

  useEffect(() => () => {
    if (chordTimerRef.current !== null) window.clearTimeout(chordTimerRef.current);
  }, []);

  const shellRef = useRef({
    bindings,
    overrides,
    paletteOpen,
    shortcutsOpen,
    chordFirst,
    activeView,
    navigate,
    toggleRail,
    toggleFull,
    clearChord,
  });
  shellRef.current = {
    bindings,
    overrides,
    paletteOpen,
    shortcutsOpen,
    chordFirst,
    activeView,
    navigate,
    toggleRail,
    toggleFull,
    clearChord,
  };

  useEffect(() => {
    const runGlobalId = (id: ShortcutId) => {
      const s = shellRef.current;
      if (id === 'global.palette') {
        setPaletteOpen((prev) => !prev);
        setPaletteQuery('');
        setSelectedIndex(0);
        return;
      }
      if (id === 'global.rail') { s.toggleRail(); return; }
      if (id === 'global.shortcuts') { setShortcutsOpen((prev) => !prev); return; }
      if (id === 'global.fullscreen') { void s.toggleFull(); return; }
      if (id === 'nav.prev' || id === 'nav.next') {
        const idx = VIEW_IDS.indexOf(s.activeView);
        const step = id === 'nav.next' ? 1 : -1;
        const next = VIEW_IDS[(idx + step + VIEW_IDS.length) % VIEW_IDS.length];
        s.navigate(next);
        return;
      }
      const view = VIEW_BY_NAV_SHORTCUT[id];
      if (view) { s.navigate(view as ViewId); return; }
      dispatchShortcutEvent(id);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const s = shellRef.current;
      const b = s.bindings;

      if (event.key === 'Escape') {
        if (s.chordFirst) { s.clearChord(); return; }
        if (s.paletteOpen) { setPaletteOpen(false); return; }
        return;
      }

      if (b['global.palette'] && matchesBinding(event, b['global.palette'])) {
        event.preventDefault();
        s.clearChord();
        runGlobalId('global.palette');
        return;
      }

      const modalUp = hasOpenModal();
      if (s.shortcutsOpen || modalUp) {
        if (s.chordFirst) s.clearChord();
        return;
      }

      if (b['global.rail'] && matchesBinding(event, b['global.rail'])) {
        event.preventDefault();
        s.clearChord();
        runGlobalId('global.rail');
        return;
      }
      if (b['global.fullscreen'] && matchesBinding(event, b['global.fullscreen'])) {
        event.preventDefault();
        s.clearChord();
        runGlobalId('global.fullscreen');
        return;
      }
      if (b['global.shortcuts'] && matchesBinding(event, b['global.shortcuts'])) {
        if (!isInCodeMirror(event.target) || !/^mod\+\/$/i.test(b['global.shortcuts'])) {
          event.preventDefault();
          s.clearChord();
          runGlobalId('global.shortcuts');
          return;
        }
      }

      if (b['nav.prev'] && matchesBinding(event, b['nav.prev'])) {
        event.preventDefault();
        s.clearChord();
        runGlobalId('nav.prev');
        return;
      }
      if (b['nav.next'] && matchesBinding(event, b['nav.next'])) {
        event.preventDefault();
        s.clearChord();
        runGlobalId('nav.next');
        return;
      }

      for (const viewId of Object.keys(NAV_SHORTCUT_BY_VIEW)) {
        const sid = NAV_SHORTCUT_BY_VIEW[viewId];
        const combo = b[sid];
        if (combo && !parseChord(combo) && matchesBinding(event, combo)) {
          if (isTypingTarget(event.target) && !combo.includes('+')) continue;
          event.preventDefault();
          s.clearChord();
          s.navigate(viewId as ViewId);
          return;
        }
      }

      if (isTypingTarget(event.target)) {
        if (s.chordFirst) s.clearChord();
        return;
      }

      if (s.chordFirst) {
        const first = s.chordFirst;
        s.clearChord();
        for (const sid of SHORTCUT_IDS) {
          const ch = parseChord(b[sid]);
          if (ch && ch[0] === first && matchesChordKey(event, ch[1])) {
            event.preventDefault();
            runGlobalId(sid);
            return;
          }
        }
        return;
      }

      const shortcutsIsDefault = !Object.prototype.hasOwnProperty.call(s.overrides, 'global.shortcuts');
      const questionClaimed = SHORTCUT_IDS.some((sid) => bindingKey(b[sid]) === '?');
      if (shortcutsIsDefault && !questionClaimed && matchesChordKey(event, '?')) {
        event.preventDefault();
        runGlobalId('global.shortcuts');
        return;
      }

      const firstCandidates = new Set<string>();
      for (const sid of SHORTCUT_IDS) {
        const ch = parseChord(b[sid]);
        if (ch && matchesChordKey(event, ch[0])) firstCandidates.add(ch[0]);
      }
      if (firstCandidates.size > 0) {
        event.preventDefault();
        const key = event.key.toLowerCase();
        setChordFirst(key);
        if (chordTimerRef.current !== null) window.clearTimeout(chordTimerRef.current);
        chordTimerRef.current = window.setTimeout(() => {
          setChordFirst(null);
          chordTimerRef.current = null;
        }, CHORD_TIMEOUT_MS);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      const t = window.setTimeout(() => paletteInputRef.current?.focus(), 0);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [paletteOpen]);

  const bundleHash = useMemo(() => {
    const src = document.querySelector('script[type="module"][src]')?.getAttribute('src') || '';
    const m = /assets\/index-([A-Za-z0-9_-]+)\.js/.exec(src);
    return m ? m[1].slice(0, 8) : 'dev';
  }, []);

  const lspCount = Object.keys(lspStatus?.languages || {}).length;
  const lspBad = Object.values(lspStatus?.languages || {}).some((s) => !s.running);

  const actions = useMemo<PaletteAction[]>(() => {
    const withKey = (base: string, id: ShortcutId) => {
      const k = formatBinding(bindings[id]);
      return k ? `${base} · ${k}` : base;
    };
    return [
      ...navItems.map((item) => ({
        id: `nav:${item.id}`,
        label: `Go to ${item.label}`,
        hint: withKey('View', NAV_SHORTCUT_BY_VIEW[item.id]),
        run: () => navigate(item.id),
      })),
      ...commands.map((c) => ({
        id: `cmd:${c.id}`,
        label: c.label,
        hint: c.hint || 'Command',
        run: () => { runCommand(c.id); setPaletteOpen(false); },
      })),
      { id: 'help:shortcuts', label: 'Keyboard shortcuts (view & customize)', hint: withKey('Help', 'global.shortcuts'), run: () => { setShortcutsOpen(true); setPaletteOpen(false); } },
      { id: 'lsp:servers', label: 'LSP: View servers & logs', hint: 'Tooling', run: () => { setLspModalOpen(true); setPaletteOpen(false); } },
      { id: 'lsp:rename', label: 'LSP: Rename a symbol', hint: 'Tooling', run: () => { setRenameModalOpen(true); setPaletteOpen(false); } },
      { id: 'view:fullscreen', label: full ? 'Exit full screen' : 'Toggle full screen', hint: withKey('View', 'global.fullscreen'), run: () => { void toggleFull(); setPaletteOpen(false); } },
      { id: 'view:rail', label: railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail', hint: withKey('View', 'global.rail'), run: () => { toggleRail(); setPaletteOpen(false); } },
      {
        id: 'theme:toggle',
        label: choice === 'light' ? 'Switch to Dark theme' : 'Switch to Light theme',
        hint: 'Theme',
        run: () => { setChoice(choice === 'light' ? 'dark' : 'light'); setPaletteOpen(false); },
      },
      { id: 'theme:dark', label: 'Theme: Dark', hint: 'Appearance', run: () => { setChoice('dark'); setPaletteOpen(false); } },
      { id: 'theme:light', label: 'Theme: Light', hint: 'Appearance', run: () => { setChoice('light'); setPaletteOpen(false); } },
      { id: 'theme:contrast', label: 'Theme: High contrast', hint: 'Appearance', run: () => { setChoice('contrast'); setPaletteOpen(false); } },
      { id: 'theme:custom', label: 'Theme: Custom palette', hint: 'Appearance', run: () => { setChoice('custom'); setPaletteOpen(false); } },
    ];
  }, [choice, setChoice, commands, runCommand, full, railCollapsed, bindings]);

  const filteredActions = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((action) => `${action.label} ${action.hint}`.toLowerCase().includes(q));
  }, [actions, paletteQuery]);

  const clampedIndex = Math.min(selectedIndex, Math.max(0, filteredActions.length - 1));
  const activeLabel = navItems.find((item) => item.id === activeView)?.label || 'Workspace';

  return (
    <div className={`studio-shell ${railCollapsed ? 'rail-collapsed' : ''} ${full ? 'is-full' : ''}`}>
      <aside className="studio-sidebar" aria-label="Primary navigation">
        <div className="studio-brand"><span className="brand-mark">A</span><span>AiScan <strong>Studio</strong></span></div>
        <nav className="studio-nav">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={activeView === id ? 'is-active' : ''} onClick={() => navigate(id)} title={withShortcutTip(label, bindings[NAV_SHORTCUT_BY_VIEW[id]])} aria-label={label} aria-current={activeView === id ? 'page' : undefined}>
              <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="studio-sidebar-footer">
          <button type="button" className="nav-quiet" onClick={() => navigate('settings')} title="Customize" aria-label="Customize"><Palette size={15} /><span>Customize</span></button>
          <button type="button" className="nav-quiet" onClick={toggleRail} title={withShortcutTip(railCollapsed ? 'Expand rail' : 'Collapse rail', bindings['global.rail'])} aria-label={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}>
            {railCollapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}<span>Collapse</span>
          </button>
          <span className="version-label">ui {bundleHash}</span>
        </div>
      </aside>
      <LspModal isOpen={lspModalOpen} onClose={() => setLspModalOpen(false)} onOpenRename={() => setRenameModalOpen(true)} />
      <RenameModal isOpen={renameModalOpen} onClose={() => setRenameModalOpen(false)} />
      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <section className="studio-main">
        <header className="studio-topbar">
          <div className="topbar-context">
            <span className="eyebrow eyebrow-workspace">Workspace</span>
            <span className="eyebrow eyebrow-brand eyebrow-brand-row">
              <span className="brand-mark">A</span>
              AiScan <strong>Studio</strong>
            </span>
            <span className="topbar-title">{activeLabel}</span>
          </div>
          <div className="topbar-actions">
            {session?.rootName && <span className="topbar-chip st-opt" title={session.root || session.rootName}>{session.rootName}</span>}
            {session?.profile && (
              <button type="button" onClick={() => navigate('settings')} className="topbar-chip accent" title="Active profile">{session.profile}</button>
            )}
            {running && <span className="topbar-chip accent" aria-live="polite"><span className="dot run" />running</span>}
            <button
              type="button"
              onClick={() => setLspModalOpen(true)}
              className={`topbar-chip ${lspBad ? 'is-bad' : ''}`}
              aria-label="LSP servers"
              title={lspBad ? 'LSP: a server crashed — click for status & logs' : 'LSP servers: status, logs, restart'}
            >
              <Cpu size={12} />
              <span className="st-opt">{lspCount > 0 ? `${lspCount} LSP` : 'LSP'}</span>
              {lspBad && <span className="dot off" />}
            </button>
            <span
              className={`connection-dot ${connected ? '' : 'is-offline'}`}
              aria-label={connected ? 'Live connected' : 'Reconnecting'}
              title={connected ? 'Live SSE connected' : 'Reconnecting to Studio events…'}
            />
            <button type="button" onClick={() => { setPaletteOpen(true); setPaletteQuery(''); setSelectedIndex(0); }} className="topbar-chip" aria-label="Open command palette" title={withShortcutTip('Command palette', bindings['global.palette'])}>
              <Command size={12} /><span className="st-opt">{formatBinding(bindings['global.palette']) || 'Palette'}</span>
            </button>
            <button type="button" className="icon-button hidden sm:inline-flex" aria-label="Keyboard shortcuts" title={withShortcutTip('Keyboard shortcuts', bindings['global.shortcuts'])} onClick={() => setShortcutsOpen(true)}>
              <Keyboard size={14} />
            </button>
            <button type="button" className="icon-button" aria-label={full ? 'Exit full screen' : 'Full screen'} title={withShortcutTip('Full screen: hide the header', bindings['global.fullscreen'])} onClick={() => void toggleFull()}>
              {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            {choice === 'custom' && (
              <input
                type="color"
                aria-label="Custom accent color"
                title="Custom accent color"
                style={{ width: 26, height: 26, padding: 1, border: '1px solid var(--line)', borderRadius: 7, background: 'transparent', cursor: 'pointer' }}
                value={custom.accent}
                onChange={(event) => updateCustom({ accent: event.target.value })}
              />
            )}
            <button type="button" className="icon-button" aria-label="Toggle theme" title="Toggle theme" onClick={() => setChoice(choice === 'light' ? 'dark' : 'light')}>
              {choice === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            </button>
          </div>
        </header>
        <main className="studio-content studio-content--pane">{children}</main>
        <footer className="studio-status" aria-label="Workspace status">
          <span className="st-item">{activeLabel}</span>
          {session?.profile && <span className="st-item">profile <strong>{session.profile}</strong></span>}
          {session?.version && <span className="st-item">v{session.version}</span>}
          <span className="st-item st-opt" title="UI bundle hash — changes on every rebuild; if this never changes, you are on a stale bundle">ui {bundleHash}</span>
          <span className={`st-item ${lspBad ? 'st-bad' : ''}`}>{lspCount > 0 ? `${lspCount} LSP` : 'LSP off'}</span>
          <span className="sp" />
          {running && <span className="st-item st-run">● running</span>}
          <span className="st-item"><span className={`st-dot ${connected ? '' : 'is-offline'}`} />{connected ? 'live' : 'reconnecting'}</span>
        </footer>
        <nav className="studio-tabbar" aria-label="Mobile navigation">
          {navItems.filter((n) => PRIMARY_VIEWS.includes(n.id)).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={activeView === id ? 'is-active' : ''}
              onClick={() => navigate(id)}
              aria-current={activeView === id ? 'page' : undefined}
              aria-label={label}
            >
              <Icon size={20} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
          <button
            ref={moreBtnRef}
            type="button"
            className={moreOpen || !PRIMARY_VIEWS.includes(activeView) ? 'is-active' : ''}
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            aria-label="More views"
          >
            <MoreHorizontal size={20} strokeWidth={1.8} />
            <span>More</span>
          </button>
        </nav>
      </section>
      {moreOpen && (
        <>
          <button
            type="button"
            className="tabbar-backdrop"
            aria-label="Close menu"
            onClick={() => setMoreOpen(false)}
          />
          <div className="tabbar-sheet" role="menu" aria-label="More views">
            {navItems.filter((n) => !PRIMARY_VIEWS.includes(n.id)).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="menuitem"
                className={activeView === id ? 'is-active' : ''}
                onClick={() => navigate(id)}
              >
                <Icon size={18} strokeWidth={1.8} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {chordFirst && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-10 left-1/2 z-40 -translate-x-1/2 rounded-full border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[var(--surface-raised)] px-3.5 py-1.5 font-mono text-xs text-[var(--text)] shadow-lg"
        >
          <span className="font-semibold text-[var(--accent-strong)]">{chordFirst}</span>
          <span className="mx-1.5 text-[var(--muted)]">→</span>
          <span className="text-[var(--muted)]">waiting for next key… (Esc)</span>
        </div>
      )}
      {full && (
        <button type="button" className="icon-button fs-exit" aria-label="Exit full screen" title="Exit full screen" onClick={() => void toggleFull()}>
          <Minimize2 size={14} />
        </button>
      )}
      {paletteOpen && (
        <div className="pal-back" role="dialog" aria-modal="true" aria-label="Command palette" onClick={(event) => { if (event.target === event.currentTarget) setPaletteOpen(false); }}>
          <div className="pal">
            <div className="pal-input">
              <Search size={15} className="muted" />
              <input
                ref={paletteInputRef}
                type="search"
                value={paletteQuery}
                onChange={(event) => { setPaletteQuery(event.target.value); setSelectedIndex(0); }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setSelectedIndex((prev) => (filteredActions.length ? (prev + 1) % filteredActions.length : 0));
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setSelectedIndex((prev) => (filteredActions.length ? (prev - 1 + filteredActions.length) % filteredActions.length : 0));
                  } else if (event.key === 'Enter' && filteredActions[clampedIndex]) {
                    event.preventDefault();
                    filteredActions[clampedIndex].run();
                  }
                }}
                placeholder="Type a command…"
                aria-label="Command palette query"
              />
              <button type="button" className="ib small" onClick={() => setPaletteOpen(false)} aria-label="Close command palette"><X size={13} /></button>
            </div>
            <div className="pal-list" role="listbox" aria-label="Commands">
              {filteredActions.length ? filteredActions.map((action, idx) => (
                <button
                  key={action.id}
                  type="button"
                  role="option"
                  aria-selected={idx === clampedIndex}
                  onClick={action.run}
                  className={`pal-item ${idx === clampedIndex ? 'sel' : ''}`}
                >
                  <span>{action.label}</span>
                  <span className="pal-hint">{action.hint}</span>
                </button>
              )) : (
                <div className="muted small" style={{ padding: 14, textAlign: 'center' }}>No matching commands.</div>
              )}
            </div>
            <div className="pal-foot"><span>↑↓ navigate</span><span>↵ run</span><span>esc close</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
