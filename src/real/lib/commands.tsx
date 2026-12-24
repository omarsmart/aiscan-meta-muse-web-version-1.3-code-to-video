// @ts-nocheck
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

// Command bus: views register palette commands on mount; the shell palette
// lists and runs them. Decoupled replacement for the legacy ctx/api pattern.
export interface StudioCommand {
  id: string;
  label: string;
  hint?: string;
  run: (...args: unknown[]) => void;
}

interface CommandsContextValue {
  commands: StudioCommand[];
  register: (cmd: StudioCommand) => () => void;
  run: (id: string, ...args: unknown[]) => boolean;
}

const CommandsContext = createContext<CommandsContextValue | null>(null);

export function CommandProvider({ children }: { children: ReactNode }) {
  const [commands, setCommands] = useState<StudioCommand[]>([]);
  const commandsRef = useRef<StudioCommand[]>([]);
  commandsRef.current = commands;

  const register = useCallback((cmd: StudioCommand) => {
    setCommands((prev) => [...prev.filter((c) => c.id !== cmd.id), cmd]);
    return () => {
      setCommands((prev) => prev.filter((c) => c.id !== cmd.id));
    };
  }, []);

  const run = useCallback((id: string, ...args: unknown[]) => {
    const cmd = commandsRef.current.find((c) => c.id === id);
    if (!cmd) return false;
    cmd.run(...args);
    return true;
  }, []);

  const value = useMemo(() => ({ commands, register, run }), [commands, register, run]);
  return <CommandsContext.Provider value={value}>{children}</CommandsContext.Provider>;
}

export function useCommands(): CommandsContextValue {
  const ctx = useContext(CommandsContext);
  if (!ctx) throw new Error('useCommands must be used inside CommandProvider');
  return ctx;
}
