// @ts-nocheck
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSession, StudioApiError, type StudioSession } from './api';

interface SessionContextValue {
  session: StudioSession | null;
  loading: boolean;
  error: string;
  refreshSession: () => Promise<StudioSession | null>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function formatSessionError(cause: unknown): string {
  if (cause instanceof StudioApiError) {
    return `${cause.message}${cause.hint ? ` — ${cause.hint}` : ''}`;
  }
  return 'Unable to connect to Studio session.';
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StudioSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshSession = useCallback(async (): Promise<StudioSession | null> => {
    setError('');
    try {
      const next = await getSession();
      setSession(next);
      return next;
    } catch (cause) {
      setError(formatSessionError(cause));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getSession()
      .then((next) => {
        if (!active) return;
        setSession(next);
        setError('');
      })
      .catch((cause) => {
        if (!active) return;
        setError(formatSessionError(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({ session, loading, error, refreshSession }),
    [session, loading, error, refreshSession],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider');
  return context;
}
