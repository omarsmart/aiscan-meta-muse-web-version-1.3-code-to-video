// @ts-nocheck
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

export type ToastKind = 'info' | 'ok' | 'err' | 'warn';

interface ToastItem {
  id: number;
  msg: string;
  kind: ToastKind;
}

interface ToastContextValue {
  toast: (msg: string, kind?: ToastKind, ms?: number) => void;
  errToast: (cause: unknown) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((msg: string, kind: ToastKind = 'info', ms = 3500) => {
    const id = nextId.current++;
    setItems((prev) => [...prev.slice(-4), { id, msg, kind }]);
    window.setTimeout(() => dismiss(id), ms);
  }, [dismiss]);

  const errToast = useCallback((cause: unknown) => {
    const e = cause as { message?: string; hint?: string } | null;
    const msg = e && typeof e.message === 'string' && e.message
      ? (e.hint ? `${e.message}: ${e.hint}` : e.message)
      : String(cause);
    toast(msg, 'err', 6000);
  }, [toast]);

  const value = useMemo(() => ({ toast, errToast }), [toast, errToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite" aria-label="Notifications">
        {items.map((t) => (
          <button key={t.id} type="button" className={`toast ${t.kind}`} onClick={() => dismiss(t.id)} title="Dismiss">
            {t.msg}
          </button>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
