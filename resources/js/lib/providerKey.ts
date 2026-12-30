/**
 * The visitor's own Anthropic API key. It lives only in this browser: in this tab's sessionStorage by default
 * (so a reload keeps it and closing the tab forgets it), or in localStorage when the visitor chooses
 * "Remember on this device". The server receives it with each request and never stores it.
 */

const STORAGE_KEY = 'polititype.anthropic-key';

export interface StoredKey { key: string; remember: boolean }

/** Anthropic keys start with "sk-ant-", then letters, digits, "-" and "_". The server checks the same. */
export const KEY_PATTERN = /^sk-ant-[A-Za-z0-9_-]{8,300}$/;

function storage(kind: 'session' | 'local'): Storage | null {
  try {
    return typeof window === 'undefined' ? null : kind === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null; // Storage can be blocked; the key then lives in memory only.
  }
}

export function loadKey(): StoredKey | null {
  const tab = storage('session')?.getItem(STORAGE_KEY);
  if (tab) return { key: tab, remember: false };
  const device = storage('local')?.getItem(STORAGE_KEY);
  return device ? { key: device, remember: true } : null;
}

export function saveKey({ key, remember }: StoredKey) {
  forgetKey();
  try {
    storage(remember ? 'local' : 'session')?.setItem(STORAGE_KEY, key);
  } catch {
    // Full or blocked storage: the key still works for this page.
  }
}

export function forgetKey() {
  for (const kind of ['session', 'local'] as const) {
    try { storage(kind)?.removeItem(STORAGE_KEY); } catch { /* nothing stored */ }
  }
}
