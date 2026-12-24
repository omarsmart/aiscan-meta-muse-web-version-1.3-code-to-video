// @ts-nocheck
// CodeMirror 6 React wrapper. Port of legacy editor.js: compartments, Mod-s,
// gotoLine, wrap, lazy language packs, CSP nonce, mobile soft-keyboard assist,
// and the .editor-host + parent.studioEditor contract the smoke test drives.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, highlightSpecialChars, placeholder as cmPlaceholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { syntaxHighlighting, HighlightStyle, indentOnInput, bracketMatching, foldGutter, foldKeymap } from '@codemirror/language';
import { setDiagnostics, lintGutter } from '@codemirror/lint';
import { tags as t } from '@lezer/highlight';
import { getCspNonce } from '../lib/cm-base';

export interface CmDiagnostic { severity: 1 | 2 | 3; message: string; range: { start: { line: number; character: number }; end: { line: number; character: number } }; }
export interface CmEditorHandle {
  view: EditorView | null;
  getDoc(): string;
  setDoc(text: string): void;
  setWrap(on: boolean): void;
  setReadOnly(on: boolean): void;
  setLanguage(name: string): void;
  gotoLine(n: number, endLine?: number): void;
  focus(): void;
  showKeyboard(): void;
  setDiagnostics(diags: CmDiagnostic[]): void;
}
interface CmEditorProps {
  initialDoc?: string;
  language?: string;
  readOnly?: boolean;
  wrap?: boolean;
  placeholder?: string;
  className?: string;
  onChange?: () => void;
  onSave?: () => void;
}

const hl = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier], color: 'var(--syn-kw)' },
  { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--syn-str)' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--syn-num)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--syn-com)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.variableName)], color: 'var(--syn-fn)' },
  { tag: [t.typeName, t.className, t.namespace], color: 'var(--syn-type)' },
  { tag: [t.propertyName, t.attributeName], color: 'var(--syn-prop)' },
  { tag: [t.tagName, t.heading], color: 'var(--syn-tag)', fontWeight: '600' },
  { tag: [t.link, t.url], color: 'var(--syn-fn)', textDecoration: 'underline' },
  { tag: t.invalid, color: 'var(--err)' },
]);

const theme = EditorView.theme({
  '&': { color: 'var(--text)', backgroundColor: 'var(--surface-0)', height: '100%', fontSize: '13px' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.5', overflow: 'auto' },
  '.cm-content': { caretColor: 'var(--accent)', padding: '8px 0' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)' },
  '.cm-gutters': { backgroundColor: 'var(--surface-1)', color: 'var(--dim)', border: 'none', borderRight: '1px solid var(--border)' },
  '.cm-activeLine': { backgroundColor: 'var(--hover)' },
  '.cm-activeLineGutter': { backgroundColor: 'var(--hover)', color: 'var(--text)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--sel)' },
  '.cm-searchMatch': { backgroundColor: 'var(--warn-bg)' },
  '.cm-panels': { backgroundColor: 'var(--surface-1)', color: 'var(--text)', borderColor: 'var(--border)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-tooltip': { backgroundColor: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border-2)' },
  '.cm-diagnostic': { padding: '6px 10px', fontFamily: 'var(--sans)', fontSize: '13px' },
  '.cm-diagnostic-error': { borderLeft: '3px solid var(--err)' },
  '.cm-diagnostic-warning': { borderLeft: '3px solid var(--warn)' },
  '.cm-lintRange-error': { backgroundImage: 'none', borderBottom: '2px dashed var(--err)' },
  '.cm-lintRange-warning': { backgroundImage: 'none', borderBottom: '2px dashed var(--warn)' },
  '.cm-content ::selection': { backgroundColor: 'var(--sel)', color: 'inherit' },
});

async function loadLanguage(name: string) {
  try {
    switch (name) {
      case 'javascript': return (await import('@codemirror/lang-javascript')).javascript();
      case 'jsx': return (await import('@codemirror/lang-javascript')).javascript({ jsx: true });
      case 'typescript': return (await import('@codemirror/lang-javascript')).javascript({ typescript: true });
      case 'tsx': return (await import('@codemirror/lang-javascript')).javascript({ jsx: true, typescript: true });
      case 'json': return (await import('@codemirror/lang-json')).json();
      case 'python': return (await import('@codemirror/lang-python')).python();
      case 'php': return (await import('@codemirror/lang-php')).php();
      case 'html': return (await import('@codemirror/lang-html')).html();
      case 'css': return (await import('@codemirror/lang-css')).css();
      case 'markdown': return (await import('@codemirror/lang-markdown')).markdown();
      default: return null;
    }
  } catch {
    return null;
  }
}

// ---- soft keyboard assist (Android WebViews that focus but never raise the IME) ----
let kbProxy: HTMLInputElement | null = null;
let baseH = 0;
const viewH = () => (window.visualViewport ? Math.min(window.visualViewport.height, window.innerHeight) : window.innerHeight);
const coarse = () => { try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; } };
function trackViewport() {
  baseH = Math.max(baseH, viewH());
  const f = () => { baseH = Math.max(baseH, viewH()); };
  window.addEventListener('resize', f);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', f);
}
trackViewport();
function raiseKeyboard(view: EditorView) {
  if (!kbProxy) {
    kbProxy = document.createElement('input');
    kbProxy.type = 'text';
    kbProxy.tabIndex = -1;
    kbProxy.setAttribute('aria-hidden', 'true');
    kbProxy.setAttribute('autocomplete', 'off');
    kbProxy.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;border:0;padding:0;margin:0;pointer-events:none;font-size:16px';
    document.body.append(kbProxy);
  }
  const sel = view.state.selection.main;
  try { kbProxy.focus({ preventScroll: true }); } catch { kbProxy.focus(); }
  window.setTimeout(() => {
    view.focus();
    view.dispatch({ selection: { anchor: sel.anchor, head: sel.head } });
  }, 40);
}
const keyboardShown = () => viewH() < baseH - 100;

export const CmEditor = forwardRef<CmEditorHandle, CmEditorProps>(function CmEditor(
  { initialDoc = '', language = 'text', readOnly = false, wrap = true, placeholder = '', className = '', onChange, onSave },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const silentRef = useRef(false);
  const onChangeRef = useRef(onChange); onChangeRef.current = onChange;
  const onSaveRef = useRef(onSave); onSaveRef.current = onSave;
  const langComp = useRef(new Compartment());
  const roComp = useRef(new Compartment());
  const wrapComp = useRef(new Compartment());
  const langToken = useRef(0);

  const handle = useMemo<CmEditorHandle>(() => ({
    get view() { return viewRef.current; },
    getDoc: () => viewRef.current?.state.doc.toString() ?? '',
    setDoc(text: string) {
      const v = viewRef.current; if (!v) return;
      silentRef.current = true;
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
      silentRef.current = false;
    },
    setWrap(on: boolean) { viewRef.current?.dispatch({ effects: wrapComp.current.reconfigure(on ? EditorView.lineWrapping : []) }); },
    setReadOnly(on: boolean) { viewRef.current?.dispatch({ effects: roComp.current.reconfigure(EditorState.readOnly.of(on)) }); },
    async setLanguage(name: string) {
      const token = ++langToken.current;
      const ext = await loadLanguage(name);
      if (token === langToken.current) viewRef.current?.dispatch({ effects: langComp.current.reconfigure(ext || []) });
    },
    gotoLine(n: number, endLine?: number) {
      const v = viewRef.current; if (!v) return;
      const total = v.state.doc.lines;
      const a = v.state.doc.line(Math.min(Math.max(1, n), total));
      const b = v.state.doc.line(Math.min(Math.max(n, endLine || n), total));
      v.dispatch({ selection: { anchor: a.from, head: b.to }, effects: EditorView.scrollIntoView(a.from, { y: 'start', yMargin: 24 }) });
      v.focus();
    },
    focus: () => viewRef.current?.focus(),
    showKeyboard: () => { const v = viewRef.current; if (!v) return; v.focus(); raiseKeyboard(v); },
    setDiagnostics(diags: CmDiagnostic[]) {
      const v = viewRef.current; if (!v) return;
      const cm = diags.map((d) => {
        let from = 0; let to = 0;
        try {
          const sl = v.state.doc.line(d.range.start.line + 1);
          from = sl.from + d.range.start.character;
          const el = v.state.doc.line(d.range.end.line + 1);
          to = el.from + d.range.end.character;
        } catch { /* out of range */ }
        return { from, to: Math.max(from, to), severity: d.severity === 1 ? 'error' : d.severity === 2 ? 'warning' : 'info', message: d.message };
      });
      v.dispatch(setDiagnostics(v.state, cm));
    },
  }), []);

  useImperativeHandle(ref, () => handle, [handle]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const cspNonce = getCspNonce();
    const extensions = [
      lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(),
      foldGutter(), lintGutter(), drawSelection(), indentOnInput(), bracketMatching(),
      highlightActiveLine(), highlightSelectionMatches(), syntaxHighlighting(hl), theme,
      keymap.of([
        { key: 'Mod-s', preventDefault: true, run: () => { onSaveRef.current?.(); return true; } },
        indentWithTab, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap,
      ]),
      langComp.current.of([]),
      roComp.current.of(EditorState.readOnly.of(readOnly)),
      wrapComp.current.of(wrap ? EditorView.lineWrapping : []),
      EditorView.updateListener.of((u) => { if (u.docChanged && !silentRef.current) onChangeRef.current?.(); }),
      EditorView.contentAttributes.of({ inputmode: 'text', enterkeyhint: 'enter', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
    ];
    if (placeholder) extensions.push(cmPlaceholder(placeholder));
    if (cspNonce) extensions.push(EditorView.cspNonce.of(cspNonce));
    const view = new EditorView({ state: EditorState.create({ doc: initialDoc, extensions }), parent: host });
    viewRef.current = view;
    (host as HTMLDivElement & { studioEditor?: CmEditorHandle }).studioEditor = handle;
    void handle.setLanguage(language);
    const onClick = () => {
      if (!coarse()) return;
      window.setTimeout(() => { if (view.hasFocus && !view.state.readOnly && !keyboardShown()) raiseKeyboard(view); }, 200);
    };
    host.addEventListener('click', onClick);
    return () => {
      host.removeEventListener('click', onClick);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { handle.setWrap(wrap); }, [wrap, handle]);
  useEffect(() => { handle.setReadOnly(readOnly); }, [readOnly, handle]);
  useEffect(() => { void handle.setLanguage(language); }, [language, handle]);

  return <div ref={hostRef} className={`editor-host ${className}`} />;
});
