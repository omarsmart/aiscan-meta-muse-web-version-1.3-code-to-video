// @ts-nocheck
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSession } from './session';

export type StudioEventName = 'hello' | 'change' | 'run' | 'run-start' | 'run-done' | 'automation' | 'online' | 'offline';

export interface StudioHelloEvent {
  profile?: string;
  run?: { running?: boolean };
}

export interface StudioAutomationEvent {
  session?: unknown;
}

export interface StudioChangeEvent {
  topics?: string[];
}

interface EventsContextValue {
  connected: boolean;
  running: boolean;
  subscribe: <T = unknown>(name: StudioEventName, handler: (data: T) => void) => () => void;
}

const EventsContext = createContext<EventsContextValue | null>(null);

export function EventProvider({ children }: { children: ReactNode }) {
  const { refreshSession } = useSession();
  const [connected, setConnected] = useState(true);
  const [running, setRunning] = useState(false);
  const listenersRef = useRef<Map<StudioEventName, Set<(data: unknown) => void>>>(new Map());
  const refreshSessionRef = useRef(refreshSession);
  refreshSessionRef.current = refreshSession;

  const emit = useCallback((name: StudioEventName, data: unknown) => {
    const set = listenersRef.current.get(name);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(data);
      } catch (cause) {
        console.error(cause);
      }
    }
  }, []);

  const subscribe = useCallback(<T = unknown>(name: StudioEventName, handler: (data: T) => void) => {
    let set = listenersRef.current.get(name);
    if (!set) {
      set = new Set();
      listenersRef.current.set(name, set);
    }
    const wrapped = handler as (data: unknown) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }, []);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const es = { addEventListener: () => undefined, removeEventListener: () => undefined, close: () => undefined, onerror: null } as unknown as EventSource;

    const handleHello = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as StudioHelloEvent;
        setConnected(true);
        if (data.run) setRunning(Boolean(data.run.running));
        emit('hello', data);
      } catch (cause) {
        console.error(cause);
      }
    };

    const handleChange = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as StudioChangeEvent;
        const topics = Array.isArray(data.topics) ? data.topics : [];
        if (topics.includes('profile')) {
          void refreshSessionRef.current();
        }
        emit('change', data);
      } catch (cause) {
        console.error(cause);
      }
    };

    const handleRun = (event: MessageEvent) => {
      try {
        emit('run', JSON.parse(event.data));
      } catch (cause) {
        console.error(cause);
      }
    };

    const handleRunStart = (event: MessageEvent) => {
      setRunning(true);
      try {
        emit('run-start', JSON.parse(event.data));
      } catch (cause) {
        console.error(cause);
      }
    };

    const handleRunDone = (event: MessageEvent) => {
      setRunning(false);
      try {
        emit('run-done', JSON.parse(event.data));
      } catch (cause) {
        console.error(cause);
      }
    };

    const handleAutomation = (event: MessageEvent) => {
      try {
        emit('automation', JSON.parse(event.data));
      } catch (cause) {
        console.error(cause);
      }
    };

    es.addEventListener('hello', handleHello as EventListener);
    es.addEventListener('change', handleChange as EventListener);
    es.addEventListener('run', handleRun as EventListener);
    es.addEventListener('run-start', handleRunStart as EventListener);
    es.addEventListener('run-done', handleRunDone as EventListener);
    es.addEventListener('automation', handleAutomation as EventListener);
    es.onopen = () => {
      setConnected(true);
      emit('online', undefined);
    };
    es.onerror = () => {
      setConnected(false);
      emit('offline', undefined);
    };

    return () => {
      es.close();
    };
  }, [emit]);

  const value = useMemo(
    () => ({ connected, running, subscribe }),
    [connected, running, subscribe],
  );

  return <EventsContext.Provider value={value}>{children}</EventsContext.Provider>;
}

export function useStudioEvents(): EventsContextValue {
  const context = useContext(EventsContext);
  if (!context) throw new Error('useStudioEvents must be used inside EventProvider');
  return context;
}

export function useStudioTopic(topics: readonly string[], handler: (changed: string[]) => void): void {
  const { subscribe } = useStudioEvents();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const topicsKey = topics.join('|');

  useEffect(() => {
    const wanted = new Set(topicsKey ? topicsKey.split('|') : []);
    return subscribe<StudioChangeEvent>('change', (payload) => {
      const changed = Array.isArray(payload?.topics) ? payload.topics : [];
      if (changed.some((topic) => wanted.has(topic))) {
        handlerRef.current(changed);
      }
    });
  }, [subscribe, topicsKey]);
}
