// @ts-nocheck
// Local preferences (localStorage, never required). Ported from legacy ui.js.
const PREFIX = 'studio.';

export function getPref(key: string, def: boolean): boolean {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v === null ? def : v === '1';
  } catch {
    return def;
  }
}

function notifyPref(key: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('studio:pref', { detail: { key } }));
  }
}

export function setPref(key: string, on: boolean): void {
  try {
    localStorage.setItem(PREFIX + key, on ? '1' : '0');
    notifyPref(key);
  } catch {
    /* private mode */
  }
}

export function getPrefNum(key: string, def: number): number {
  try {
    const v = Number(localStorage.getItem(PREFIX + key));
    return Number.isFinite(v) && v > 0 ? v : def;
  } catch {
    return def;
  }
}

export function getPrefNonNeg(key: string, def: number): number {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null || raw === '') return def;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 ? Math.round(v) : def;
  } catch {
    return def;
  }
}

export function setPrefNum(key: string, value: number): void {
  try {
    localStorage.setItem(PREFIX + key, String(Math.round(value)));
    notifyPref(key);
  } catch {
    /* private mode */
  }
}

export function getPrefJson<T>(key: string, def: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return def;
    return JSON.parse(raw) as T;
  } catch {
    return def;
  }
}

export function setPrefJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    notifyPref(key);
  } catch {
    /* private mode */
  }
}
