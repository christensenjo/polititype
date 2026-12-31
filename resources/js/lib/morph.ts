import { flushSync } from 'react-dom';

/**
 * The glossary's morph between a card in the list and the entry's own page. The card and the page's container
 * share a view-transition name, so the browser grows one into the other.
 */
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
export const vtName = (slug: string) => `gloss-${slug}`;
/** Only one card at a time may carry its name; a morph clears them all when it ends. */
export const clearNames = () => document.querySelectorAll<HTMLElement>('.gcard').forEach((el) => { el.style.viewTransitionName = ''; });

/**
 * Runs `update`, which switches between the glossary list and an entry's page, as a view transition. Without the
 * View Transitions API, or with reduced motion, `update` just runs.
 */
export function morph(update: () => void) {
  if (typeof document.startViewTransition !== 'function' || window.matchMedia(REDUCED_MOTION).matches) {
    update();
    return;
  }
  const t = document.startViewTransition(() => flushSync(update));
  void t.finished.finally(clearNames);
}
