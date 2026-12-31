/**
 * The app's pages, each at `/{page}`. Every page is the one Inertia page "home", so moving between them adds a
 * history entry without loading anything. Keep in step with `PAGES` in `src/http/handlers/home.rs`, which serves
 * them and titles them.
 */
export type Page = 'map' | 'explore' | 'compare' | 'glossary' | 'electorate' | 'method';
export const PAGES: { value: Page; label: string; href: string }[] = (
  [['map', 'Map'], ['explore', 'Explore'], ['compare', 'Compare'], ['glossary', 'Glossary'], ['electorate', 'Electorate'], ['method', 'Method']] as const
).map(([value, label]) => ({ value, label, href: `/${value}` }));

const GLOSSARY_ENTRY = /^\/glossary\/([a-z0-9-]+)\/?$/;

/** The page a path shows. A glossary entry's page, /glossary/{slug}, is the Glossary. */
export const pageAt = (path: string): Page | null =>
  GLOSSARY_ENTRY.test(path) ? 'glossary' : PAGES.find((p) => p.href === path.replace(/\/+$/, ''))?.value ?? null;

/** The glossary entry a path opens, by slug, or null. The server answers unknown slugs with 404. */
export const glossarySlugAt = (path: string): string | null => GLOSSARY_ENTRY.exec(path)?.[1] ?? null;

/** The history state for `href`: Inertia's page state with the new URL, so a reload or a return from another site restores the page. */
const stateFor = (href: string) => {
  const st = window.history.state;
  return st?.page && typeof st.page === 'object' ? { ...st, page: { ...st.page, url: href } } : st;
};

/** Adds a history entry for `href`, a page's path without the last page's query; the page sets its own with `setQuery`. */
export function pushPath(href: string) {
  // Marks the entry as reached from inside the app, so going back stays on this site (see `cameFromApp`).
  window.history.pushState({ ...stateFor(href), polititypeInApp: true }, '', href);
}
export const pushPage = (page: Page) => pushPath(`/${page}`);

/** Whether the current history entry was reached from another of the app's pages, so going back stays in the app. */
export const cameFromApp = () => window.history.state?.polititypeInApp === true;

// On the first load Inertia writes the history entry itself, after the page has rendered, and announces it with
// its first navigate event. Query changes made before then wait for it, or Inertia's write would undo them.
let inertiaReady = false;
let pending: (() => void)[] = [];
if (typeof document !== 'undefined') {
  document.addEventListener('inertia:navigate', () => {
    inertiaReady = true;
    pending.forEach((write) => write());
    pending = [];
  }, { once: true });
}

/**
 * Sets query parameters on the current history entry without adding one, so a page's settings (the map's seed,
 * the compared pair) are in its URL and back and forward still move between pages. `null` removes a parameter;
 * parameters not named are kept.
 */
export function setQuery(params: Record<string, string | null>) {
  if (!inertiaReady) {
    pending.push(() => setQuery(params));
    return;
  }
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v === null) url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  const href = url.pathname + url.search + url.hash;
  if (href !== window.location.pathname + window.location.search + window.location.hash) window.history.replaceState(stateFor(href), '', href);
}

/** A query parameter of the current URL, or null. */
export const queryParam = (name: string): string | null => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name));

let onPop: ((page: Page) => void) | null = null;

/** Calls `cb` when back or forward lands on one of the pages. Returns the unsubscribe. */
export function onPagePop(cb: (page: Page) => void) {
  onPop = cb;
  return () => { if (onPop === cb) onPop = null; };
}

// Inertia handles back and forward by remounting the page component, which would lose the map settings and the
// Explore session. This listener has to be added before Inertia adds its own, so app.tsx imports this module
// first; while the app is mounted it takes the event for its own pages and stops Inertia's handler.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (ev) => {
    const page = pageAt(window.location.pathname);
    if (!page || !onPop) return;
    ev.stopImmediatePropagation();
    onPop(page);
  });
}
