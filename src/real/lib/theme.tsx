// @ts-nocheck
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type BuiltInTheme = 'dark' | 'light' | 'contrast';
export interface CustomTheme {
  name: string;
  accent: string;
  accentStrong: string;
  surface: string;
  surfaceRaised: string;
  text: string;
  muted: string;
}
export type ThemeChoice = BuiltInTheme | 'custom';

interface ThemeContextValue {
  choice: ThemeChoice;
  custom: CustomTheme;
  setChoice: (choice: ThemeChoice) => void;
  updateCustom: (patch: Partial<CustomTheme>) => void;
  resetCustom: () => void;
}

const STORAGE_KEY = 'aiscan.studio.theme';
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
export const defaultCustom: CustomTheme = {
  name: 'Aurora', accent: '#8b7cff', accentStrong: '#b4aaff',
  surface: '#10131c', surfaceRaised: '#171b27', text: '#f6f7fb', muted: '#9da6ba',
};
const ThemeContext = createContext<ThemeContextValue | null>(null);

function safeHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim()) ? value.trim() : fallback;
}

function isLightSurface(hex: string): boolean {
  if (!HEX_COLOR_RE.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
}

function loadStored(): { choice: ThemeChoice; custom: CustomTheme } {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Partial<{ choice: string; custom: Partial<CustomTheme> }>;
    const validChoice: ThemeChoice = parsed.choice === 'dark' || parsed.choice === 'light' || parsed.choice === 'contrast' || parsed.choice === 'custom'
      ? parsed.choice
      : 'dark';
    const raw = parsed.custom || {};
    return {
      choice: validChoice,
      custom: {
        name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 40) : defaultCustom.name,
        accent: safeHex(raw.accent, defaultCustom.accent),
        accentStrong: safeHex(raw.accentStrong, defaultCustom.accentStrong),
        surface: safeHex(raw.surface, defaultCustom.surface),
        surfaceRaised: safeHex(raw.surfaceRaised, defaultCustom.surfaceRaised),
        text: safeHex(raw.text, defaultCustom.text),
        muted: safeHex(raw.muted, defaultCustom.muted),
      },
    };
  } catch { return { choice: 'dark', custom: defaultCustom }; }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const stored = useMemo(loadStored, []);
  const [choice, setChoice] = useState<ThemeChoice>(stored.choice);
  const [custom, setCustom] = useState<CustomTheme>(stored.custom);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = choice;
    if (choice === 'custom') {
      const surface = safeHex(custom.surface, defaultCustom.surface);
      const light = isLightSurface(surface);
      root.style.setProperty('color-scheme', light ? 'light' : 'dark');
      root.style.setProperty('--accent', safeHex(custom.accent, defaultCustom.accent));
      root.style.setProperty('--accent-strong', safeHex(custom.accentStrong, defaultCustom.accentStrong));
      root.style.setProperty('--surface', surface);
      root.style.setProperty('--surface-raised', safeHex(custom.surfaceRaised, defaultCustom.surfaceRaised));
      root.style.setProperty('--text', safeHex(custom.text, defaultCustom.text));
      root.style.setProperty('--muted', safeHex(custom.muted, defaultCustom.muted));
      root.style.setProperty('--line', light ? 'rgba(18,24,38,.12)' : 'rgba(255,255,255,.1)');
      root.style.setProperty('--shadow', light ? '0 24px 70px rgba(54,67,97,.14)' : '0 24px 70px rgba(0,0,0,.28)');
    } else root.removeAttribute('style');
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice, custom }));
  }, [choice, custom]);

  const value = useMemo(() => ({
    choice,
    custom,
    setChoice,
    updateCustom: (patch: Partial<CustomTheme>) => setCustom((current) => ({ ...current, ...patch })),
    resetCustom: () => setCustom(defaultCustom),
  }), [choice, custom]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
