import type { Dimension, Entity } from '../data/types';
import { cleanName, decodeShareCode, sharedTitle } from './share';

/**
 * One side of Compare, as its URL names it: a dataset entry's id, or `r:{code}` for an Explore result with the
 * display name from its link. `yours` marks the visitor's own result, which follows their session's scores.
 */
export interface CompareSide { id: string; name: string | null; yours?: boolean }

const RESULT = 'r:';
export const resultSide = (code: string, name: string | null): CompareSide => ({ id: RESULT + code, name });
export const yourSide = (code: string): CompareSide => ({ id: RESULT + code, name: null, yours: true });
/** The share code a side's id holds, readable or not, or null for a dataset entry. */
const codeOf = (id: string): string | null => (id.startsWith(RESULT) ? id.slice(RESULT.length) : null);

/** A side from its two query parameters: null when it names nothing, `'unreadable'` for a result whose code cannot be read. */
export function readSide(id: string | null, name: string | null, byId: Map<string, Entity>): CompareSide | 'unreadable' | null {
  if (!id) return null;
  const code = codeOf(id);
  if (code === null) return byId.has(id) ? { id, name: null } : null;
  return decodeShareCode(code) ? resultSide(code, cleanName(name ?? '') || null) : 'unreadable';
}

/**
 * Both sides as entries Compare can draw. A result becomes a synthetic entry with its rounded scores and no
 * defining tenets, since codes leave core priorities out. `yourCode` is the code of the visitor's current scores.
 */
export function comparePair(a: CompareSide, b: CompareSide, yourCode: string | null, byId: Map<string, Entity>, dimensions: Dimension[]): [Entity, Entity] {
  const entity = (side: CompareSide, other: CompareSide): Entity => {
    const code = codeOf(side.id);
    if (code === null) return byId.get(side.id)!;
    const stances = decodeShareCode(code)!;
    const vals = dimensions.map((d) => (stances[d.key] ? stances[d.key].score / 2 : null));
    const scored = vals.filter((v) => v !== null).length;
    const yours = side.yours ?? (!side.name && code === yourCode && !other.yours);
    return {
      id: side.id,
      label: yours ? 'Your result' : sharedTitle(side.name),
      // Every entry has a layer and a family, but a result belongs to neither: `result` tells views to show none.
      layer: 'ideology', family: 'cross-cutting',
      v: '',
      summary: `Scored on ${scored} of ${vals.length} axes in Explore, rounded to whole numbers. Core priorities are not included.`,
      vals, w: vals.map((v) => (v === null ? 0 : 1)), coverage: scored / vals.length,
      result: { code, name: side.name, yours },
    };
  };
  const ea = entity(a, b), eb = entity(b, a);
  // Two unnamed results, or two people with one name, still need telling apart.
  return ea.result && eb.result && ea.label === eb.label
    ? [{ ...ea, label: `${ea.label} (A)` }, { ...eb, label: `${eb.label} (B)` }]
    : [ea, eb];
}
