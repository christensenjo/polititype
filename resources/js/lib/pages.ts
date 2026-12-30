/**
 * The app's pages, each at `/{page}`. Every page is the one Inertia page "home", so moving between them adds a
 * history entry without loading anything. Keep in step with `PAGES` in `src/http/handlers/home.rs`, which serves
 * them and titles them.
 */
export type Page = 'map' | 'explore' | 'compare' | 'glossary' | 'electorate' | 'method';
export const PAGES: { value: Page; label: string; href: string }[] = (
  [['map', 'Map'], ['explore', 'Explore'], ['compare', 'Compare'], ['glossary', 'Glossary'], ['electorate', 'Electorate'], ['method', 'Method']] as const
).map(([value, label]) => ({ value, label, href: `/${value}` }));

export const pageAt = (path: string): Page | null => PAGES.find((p) => p.href === path.replace(/\/+$/, ''))?.value ?? null;

/** Adds a history entry for `page`. It keeps Inertia's page state with the new URL, so a reload or a return from another site restores the page. */
export function pushPage(page: Page) {
  const href = `/${page}`, st = window.history.state;
  window.history.pushState(st?.page && typeof st.page === 'object' ? { ...st, page: { ...st.page, url: href } } : st, '', href);
}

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
