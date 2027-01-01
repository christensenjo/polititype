/// <reference lib="webworker" />
import { embedWithScale, type EmbedOpts } from './embed';

/** Runs projections off the page's main thread, so the page stays responsive while UMAP or t-SNE iterates. */
self.onmessage = (ev: MessageEvent<{ id: number; D: number[][]; opts: EmbedOpts }>) => {
  const { id, D, opts } = ev.data;
  self.postMessage({ id, ...embedWithScale(D, opts) });
};
