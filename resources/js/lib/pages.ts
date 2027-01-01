/**
 * The app's pages, each at `/{page}`. Every page is the one Inertia page "home", so moving between them adds a
 * history entry without loading anything. Keep in step with `PAGES` in `src/http/handlers/home.rs`, which serves
 * them and titles them.
 */
export type Page = 'map' | 'explore' | 'compare' | 'glossary' | 'electorate' | 'method';
export const PAGES: { value: Page; label: string; href: string }[] = (
  [['map', 'Map'], ['explore', 'Explore'], ['compare', 'Compare'], ['glossary', 'Glossary'], ['electorate', 'Electorate'], ['method', 'Method']] as const
).map(([value, label]) => ({ value, label, href: `/${value}` }));

/** The page a path names. A share link, /r/{code}, is the map with that result on it. */
export const pageAt = (path: string): Page | null => (glossarySlugAt(path) ? 'glossary' : isSharePath(path) ? 'map'
  : PAGES.find((p) => p.href === path.replace(/\/+$/, ''))?.value ?? null);

/** The slug of the glossary entry a path names (/glossary/{slug}), or null. */
export const glossarySlugAt = (path: string): string | null => /^\/glossary\/([a-z0-9-]+)\/?$/.exec(path)?.[1] ?? null;

/** The code a share link's path names (/r/{code}), readable or not, or null. */
export const shareCodeAt = (path: string): string | null => /^\/r\/([^/]+)\/?$/.exec(path)?.[1] ?? null;

/** Whether a path is a share link, readable or not. */
export const isSharePath = (path: string): boolean => shareCodeAt(path) !== null;

/** The history state for `href`: Inertia's page state with the new URL, so a reload or a return from another site restores the page. */
const stateFor = (href: string, extra?: object) => {
  const st = window.history.state;
  return st?.page && typeof st.page === 'object' ? { ...st, ...extra, page: { ...st.page, url: href } } : st;
};

/**
 * Adds a history entry for `page`, without the last page's query; the page sets its own with `setQuery`. `href`
 * names a path under the page, such as a glossary entry's /glossary/{slug}. The entry is marked as reached from
 * inside the app, so its Back button can go back instead of leaving the site.
 */
export function pushPage(page: Page, href = `/${page}`) {
  window.history.pushState(stateFor(href, { inApp: true }), '', href);
}

/** Whether the app itself added the current history entry, so going back stays in the app. */
export const cameFromApp = () => window.history.state?.inApp === true;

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
  // A colon is legal in a query, so a compared result reads ?a=r:{code}.
  const href = url.pathname + url.search.replace(/%3A/g, ':') + url.hash;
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
