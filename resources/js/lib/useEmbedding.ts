import { startTransition, useEffect, useState } from 'react';
import type { EmbedOpts } from './embed';

type Result = { Y: number[][]; unit: number | null };
/** A projection and the items it places, in the order of `Y`'s rows. */
export type Embedding<T> = Result & { items: T[]; dims: 2 | 3 };

let worker: Worker | null | undefined;
let nextId = 0;
const waiting = new Map<number, (r: Result) => void>();
/** What each waiting request asked for, so it can be answered in the page if the worker fails. */
const jobs = new Map<number, { D: number[][]; opts: EmbedOpts }>();

/** The projection worker, or null where one cannot start (such as the Vite dev server, on another origin). */
function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<Result & { id: number }>) => {
      const { id, ...r } = ev.data;
      waiting.get(id)?.(r);
      waiting.delete(id);
    };
    worker.onerror = () => {
      // The worker failed to load: answer what it was asked in the page, and stop using it.
      worker = null;
      for (const [id, resolve] of waiting) {
        const job = jobs.get(id)!;
        void inPage(job.D, job.opts).then(resolve);
      }
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

/** A projection on the page's own thread, for when no worker can run. umap-js loads only then. */
const inPage = (D: number[][], opts: EmbedOpts) => import('./embed').then((m) => m.embedWithScale(D, opts));

/** Projections already asked for, by distance matrix and settings, so returning to the map reuses them. */
const cache = new WeakMap<number[][], Map<string, Promise<Result>>>();

function project(D: number[][], opts: EmbedOpts): Promise<Result> {
  const key = `${opts.method}|${opts.dims}|${opts.seed}`;
  let byOpts = cache.get(D);
  if (!byOpts) cache.set(D, (byOpts = new Map()));
  let p = byOpts.get(key);
  if (!p) {
    const w = getWorker();
    p = w
      ? new Promise<Result>((resolve) => {
          const id = nextId++;
          jobs.set(id, { D, opts });
          waiting.set(id, (r) => { jobs.delete(id); resolve(r); });
          w.postMessage({ id, D, opts });
        })
      : inPage(D, opts);
    byOpts.set(key, p);
  }
  return p;
}

/**
 * Projects `items` from their distance matrix `D` in a worker. Pass `null` to ask for nothing. While a new projection
 * computes, the last one with the same number of dimensions stays, so the map keeps its points; null until the first.
 */
export function useEmbedding<T>(input: { items: T[]; D: number[][] } | null, opts: EmbedOpts): Embedding<T> | null {
  const [result, setResult] = useState<Embedding<T> | null>(null);
  const { method, dims, seed } = opts;
  useEffect(() => {
    if (!input) return;
    let live = true;
    // Drawing every point is a large render; as a transition React splits it into slices between which the page answers input.
    void project(input.D, { method, dims, seed }).then((r) => { if (live) startTransition(() => setResult({ ...r, items: input.items, dims })); });
    return () => { live = false; };
  }, [input, method, dims, seed]);
  return result && result.dims === dims ? result : null;
}
