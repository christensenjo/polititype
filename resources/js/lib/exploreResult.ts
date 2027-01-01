import type { Stances } from './explore';
import { cleanName, V1_AXES } from './share';

const KEY = 'polititype.explore.v1';

/** Keep placement inputs only, never the conversation, quotes or rationale. */
export function saveResult(stances: Stances, name: string) {
  try {
    const scores = Object.entries(stances).map(([axis, { score, core, edited }]) => [axis, { score, core, edited }]);
    if (scores.length) sessionStorage.setItem(KEY, JSON.stringify({ stances: Object.fromEntries(scores), name: cleanName(name) }));
    else sessionStorage.removeItem(KEY);
  } catch { /* Storage blocked or full: the result still works in memory. */ }
}

export function loadResult(): { stances: Stances; name: string } | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (typeof saved?.name !== 'string' || !saved.stances || typeof saved.stances !== 'object') return null;
    const stances: Stances = {};
    for (const [axis, stance] of Object.entries(saved.stances as Stances)) {
      if (!V1_AXES.some((key) => key === axis) || !stance) return null;
      const { score, core, edited } = stance;
      if (!Number.isFinite(score) || Math.abs(score) > 2 || typeof core !== 'boolean' || typeof edited !== 'boolean') return null;
      stances[axis] = { score, core, edited };
    }
    return Object.keys(stances).length ? { stances, name: cleanName(saved.name) } : null;
  } catch { return null; }
}
