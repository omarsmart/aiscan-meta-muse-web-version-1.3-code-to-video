// @ts-nocheck
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useToast } from './toast';

// Clipboard with non-secure-context fallbacks (LAN http / in-app WebViews).
// Modern Clipboard API first; execCommand('copy') is the deliberate fallback
// for http:// LAN access where the async API is unavailable. When even that
// is refused, a one-tap retry modal (copy) or a paste-box modal (read) keeps
// the workflow alive. Ported from legacy ui.js.

interface ClipboardContextValue {
  copyText: (text: string) => Promise<boolean>;
  copyWithFallback: (text: string, okMsg: string) => Promise<boolean>;
  getText: (purpose?: string) => Promise<string | null>;
}

const ClipboardContext = createContext<ClipboardContextValue | null>(null);

async function nativeCopy(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

type Dialog =
  | { mode: 'copy'; text: string; okMsg: string }
  | { mode: 'paste'; purpose: string; reason: string };

export function ClipboardProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const resolverRef = useRef<((value: boolean | string | null) => void) | null>(null);
  const pasteRef = useRef<HTMLTextAreaElement>(null);

  const finish = useCallback((value: boolean | string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    resolve?.(value);
  }, []);

  const copyText = useCallback((text: string) => nativeCopy(text), []);

  const copyWithFallback = useCallback(async (text: string, okMsg: string): Promise<boolean> => {
    if (await nativeCopy(text)) {
      toast(okMsg, 'ok', 2500);
      return true;
    }
    return new Promise<boolean>((resolve) => {
      resolverRef.current = (v) => resolve(Boolean(v));
      setDialog({ mode: 'copy', text, okMsg });
    });
  }, [toast]);

  const getText = useCallback(async (purpose = 'Paste'): Promise<string | null> => {
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function' && window.isSecureContext) {
      try {
        return await navigator.clipboard.readText();
      } catch {
        /* fall through to paste box */
      }
    }
    const reason = window.isSecureContext === false
      ? 'this page is not a secure context (the Clipboard API needs https:// or http://localhost)'
      : 'the browser refused programmatic clipboard reading';
    return new Promise<string | null>((resolve) => {
      resolverRef.current = (v) => resolve(typeof v === 'string' ? v : null);
      setDialog({ mode: 'paste', purpose, reason });
    });
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(dialog.mode === 'copy' ? false : null);
    };
    window.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => pasteRef.current?.focus(), 30);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
    };
  }, [dialog, finish]);

  const value = useMemo(() => ({ copyText, copyWithFallback, getText }), [copyText, copyWithFallback, getText]);

  return (
    <ClipboardContext.Provider value={value}>
      {children}
      {dialog && (
        <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) finish(dialog.mode === 'copy' ? false : null); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-label={dialog.mode === 'copy' ? 'Copy blocked' : dialog.purpose}>
            <div className="modal-head">
              <strong>{dialog.mode === 'copy' ? 'Copy blocked by the browser' : dialog.purpose}</strong>
              <button type="button" className="ib" aria-label="Close" onClick={() => finish(dialog.mode === 'copy' ? false : null)}>×</button>
            </div>
            <div className="modal-body">
              {dialog.mode === 'copy' ? (
                <p className="muted small">Browsers only allow copying from a tap. Tap “Copy now”.</p>
              ) : (
                <>
                  <p className="muted small">The browser did not let Studio read the clipboard directly ({dialog.reason}). Paste into this box instead; it continues automatically.</p>
                  <textarea
                    ref={pasteRef}
                    className="input paste-box"
                    rows={8}
                    placeholder="Long-press here and choose Paste (or press Ctrl+V)"
                    spellCheck={false}
                    autoCapitalize="off"
                    onPaste={() => {
                      window.setTimeout(() => {
                        const v = pasteRef.current?.value || '';
                        if (v.trim()) finish(v);
                      }, 0);
                    }}
                  />
                </>
              )}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => finish(dialog.mode === 'copy' ? false : null)}>Cancel</button>
              {dialog.mode === 'copy' ? (
                <button
                  type="button"
                  className="btn primary"
                  onClick={async () => {
                    let copied = false;
                    try {
                      copied = await nativeCopy(dialog.text);
                    } catch {
                      copied = false;
                    }
                    if (!copied) {
                      try {
                        const ta = document.createElement('textarea');
                        ta.value = dialog.text;
                        ta.setAttribute('readonly', '');
                        ta.style.position = 'fixed';
                        ta.style.top = '-9999px';
                        ta.style.opacity = '0';
                        document.body.appendChild(ta);
                        try {
                          ta.focus();
                          ta.select();
                          copied = document.execCommand('copy');
                        } finally {
                          document.body.removeChild(ta);
                        }
                      } catch {
                        copied = false;
                      }
                    }
                    if (copied) {
                      toast(dialog.okMsg, 'ok', 2500);
                      finish(true);
                    } else {
                      toast('Still blocked: select the text manually', 'err', 4000);
                    }
                  }}
                >
                  Copy now
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    const v = pasteRef.current?.value || '';
                    if (!v.trim()) {
                      toast('Nothing pasted yet', 'info');
                      return;
                    }
                    finish(v);
                  }}
                >
                  Use text
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </ClipboardContext.Provider>
  );
}

export function useClipboard(): ClipboardContextValue {
  const ctx = useContext(ClipboardContext);
  if (!ctx) throw new Error('useClipboard must be used inside ClipboardProvider');
  return ctx;
}
