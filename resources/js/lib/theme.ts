import { useSyncExternalStore } from 'react';

/**
 * Light or dark. The page follows the system setting until the visitor picks one, which is kept in localStorage
 * under THEME_KEY and set as `data-theme` on <html>. An inline script in resources/views/app.html sets it before
 * the first paint, so a stored choice never flashes the other theme; keep the key in step with it.
 */
export type Theme = 'light' | 'dark';
const THEME_KEY = 'polititype:theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const listeners = new Set<() => void>();
const current = (): Theme => {
  const set = document.documentElement.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
};
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(DARK_QUERY);
  listeners.add(cb);
  mq.addEventListener('change', cb);
  return () => { listeners.delete(cb); mq.removeEventListener('change', cb); };
};

/** The theme on screen, and a setter that applies and remembers the visitor's choice. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, current, () => 'light' as Theme);
  const set = (t: Theme) => {
    document.documentElement.dataset.theme = t;
    try { window.localStorage.setItem(THEME_KEY, t); } catch { /* storage blocked: the choice lasts this page */ }
    listeners.forEach((cb) => cb());
  };
  return [theme, set];
}
