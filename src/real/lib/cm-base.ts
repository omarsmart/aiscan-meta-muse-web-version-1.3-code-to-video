// @ts-nocheck
// Shared CodeMirror 6 base configuration.
// Unifies the editor experience across Run (cm-editor.tsx) and Files (files.tsx).
// Ensures consistent dark-mode theming, keybindings, and extension set.
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter,
  drawSelection, highlightSpecialChars, dropCursor,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import {
  syntaxHighlighting, HighlightStyle, indentOnInput, bracketMatching, foldGutter, foldKeymap,
} from '@codemirror/language';
import { lintGutter } from '@codemirror/lint';
import { tags as t } from '@lezer/highlight';

export const cmHighlighting = syntaxHighlighting(HighlightStyle.define([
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
]));

export const cmTheme = EditorView.theme({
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
}, { dark: true });

export const cmBaseExtensions = [
  lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(),
  foldGutter(), lintGutter(), drawSelection(), dropCursor(), indentOnInput(), bracketMatching(),
  highlightActiveLine(), highlightSelectionMatches(),
  cmHighlighting, cmTheme,
  keymap.of([
    indentWithTab, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap,
  ]),
];

// Re-exported for callers that need to reconfigure language / read-only / wrap.
export { Compartment, EditorState, EditorView };

// ---- CSP nonce (Studio CSP: style-src 'self' 'nonce-…') ----
// CodeMirror mounts <style> tags at runtime; without the server-injected nonce
// every CM style is blocked (unstyled editor, layout thrash). Reads the meta
// tag server.py stamps into index.html; the '__' guard skips the unsubstituted
// placeholder under the Vite dev server. EVERY EditorView call site must push
// EditorView.cspNonce.of(getCspNonce()) when this returns a non-empty string.
export function getCspNonce(): string {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]');
  const nonce = meta?.content ?? '';
  return nonce && !nonce.startsWith('__') ? nonce : '';
}
