import { lazy, useState, createElement, type ComponentProps, type ComponentType } from 'react';
import { isSharePath, pageAt, queryParam } from './pages';

/** A chunk's loader, which keeps the module once it has loaded so components can render from it without waiting. */
type Loader<M> = (() => Promise<M>) & { loaded?: M };
function loader<M>(importer: () => Promise<M>): Loader<M> {
  let pending: Promise<M> | undefined;
  const load = (() => (pending ??= importer().then((m) => (load.loaded = m)))) as Loader<M>;
  return load;
}

/**
 * Each page's components, and the map with D3, live in their own chunks, so a page evaluates and renders only its own
 * code. src/http/handlers/home.rs names the same chunks for each page's HTML to load with the app; keep the two in step.
 */
export const chunks = {
  map: loader(() => import('../components/MapView')),
  profile: loader(() => import('../components/Profile')),
  explore: loader(() => import('../components/Explore')),
  glossary: loader(() => import('../components/Glossary')),
  views: loader(() => import('../components/Views')),
  shared: loader(() => import('../components/SharedResult')),
};

/** The chunks the opened page draws first. The first render waits for them, so the whole page paints at once. */
export function initialChunks(): Promise<unknown> {
  const page = pageAt(window.location.pathname) ?? 'map';
  const wanted = isSharePath(window.location.pathname) ? [chunks.map, chunks.shared]
    : page === 'map' ? [chunks.map, ...(queryParam('select') ? [chunks.profile] : [])]
    : page === 'explore' ? [chunks.map, chunks.explore]
    : page === 'glossary' ? [chunks.glossary]
    : [chunks.views];
  // The visitor's first press or key loads every other chunk, so moving between pages waits for nothing.
  const rest = () => Object.values(chunks).forEach((load) => void load());
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, rest, { once: true, capture: true });
  return Promise.all(wanted.map((load) => load()));
}

/**
 * A component from a chunk. When the chunk has loaded it renders the component itself; otherwise a lazy one that
 * suspends until it arrives. Each instance keeps the one it mounted with, so it never remounts and loses its state.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any props: each component keeps its own prop types through M[K].
export function part<M extends Record<K, ComponentType<any>>, K extends keyof M>(load: Loader<M>, name: K) {
  const Lazy = lazy(() => load().then((m) => ({ default: m[name] })));
  return function Part(props: ComponentProps<M[K]>) {
    const [Component] = useState(() => (load.loaded?.[name] ?? Lazy) as ComponentType<ComponentProps<M[K]>>);
    return createElement(Component, props);
  };
}
