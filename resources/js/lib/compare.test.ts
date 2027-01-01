import { describe, expect, it } from 'vite-plus/test';
import dimensions from '../../../data/dimensions.json';
import type { Dimension, Entity } from '../data/types';
import { comparePair, readSide, resultSide, yourSide } from './compare';
import { affinity, coreMatch, dimDiffs, distance, parseEntity } from './vectors';

const DIMS = dimensions as Dimension[];
// redist +2, reg +1, welfare +2, immig −1, guns −2, hawk −1, climate +2, speech 0, expert +1, ethno −2.
const MIXED = 'v1-NJ2VS48H35wF';
const ALL_HIGH = 'v1-N3vIO_3X____';
const entry = parseEntity({ id: 'entry', label: 'Entry', layer: 'ideology', family: 'left', summary: '', v: ['2*', ...Array(26).fill('.')].join(' ') }, 27);
const byId = new Map<string, Entity>([['entry', entry]]);
const pair = (a: Parameters<typeof comparePair>[0], b: Parameters<typeof comparePair>[1], yours: string | null = null) => comparePair(a, b, yours, byId, DIMS);

describe('a side of a Compare link', () => {
  it('is an entry, a result with a cleaned name, unreadable, or nothing', () => {
    expect(readSide('entry', 'Sam', byId)).toEqual({ id: 'entry', name: null });
    expect(readSide(`r:${MIXED}`, ' Sam\u0000 Lee ', byId)).toEqual(resultSide(MIXED, 'Sam Lee'));
    expect(readSide(`r:${MIXED}`, ' ', byId)).toEqual(resultSide(MIXED, null));
    expect(readSide('r:bad', null, byId)).toBe('unreadable');
    expect(readSide('r:', null, byId)).toBe('unreadable');
    expect(readSide('nobody', null, byId)).toBeNull();
    expect(readSide(null, 'Sam', byId)).toBeNull();
  });
});

describe('a compared result', () => {
  it('compares on its rounded scores and has no defining tenets', () => {
    const [a, b] = pair(resultSide(MIXED, null), resultSide(ALL_HIGH, 'Sam'));
    expect(dimDiffs(a, b)).toHaveLength(10);
    // Gaps to +2 on a −1..1 scale: 0, .5, 0, 1.5, 2, 1.5, 0, 1, .5, 2. The 17 axes only b holds weigh 0.35 against neutral.
    const squares = 0.25 + 2.25 + 4 + 2.25 + 1 + 0.25 + 4;
    expect(distance(a, b)).toBeCloseTo(Math.sqrt((squares + 17 * 0.35) / (10 + 17 * 0.35)), 12);
    expect(affinity(distance(a, a))).toBe(1);
    expect(coreMatch(a, b).total).toBe(0);
    expect(coreMatch(a, entry)).toMatchObject({ total: 1, hit: 1 });
  });

  it('is labeled as the visitor’s, by its name, or as shared', () => {
    const labels = (...args: Parameters<typeof pair>) => pair(...args).map((e) => e.label);
    expect(labels(yourSide(MIXED), resultSide(ALL_HIGH, 'Sam'))).toEqual(['Your result', 'Sam’s result']);
    expect(labels(resultSide(MIXED, null), { id: 'entry', name: null }, MIXED)).toEqual(['Your result', 'Entry']);
    expect(labels(resultSide(MIXED, null), resultSide(ALL_HIGH, null))).toEqual(['Shared result (A)', 'Shared result (B)']);
    // Someone with the very same scores is still someone else.
    expect(labels(yourSide(MIXED), resultSide(MIXED, 'Sam'), MIXED)).toEqual(['Your result', 'Sam’s result']);
    expect(labels(resultSide(MIXED, null), yourSide(MIXED), MIXED)).toEqual(['Shared result', 'Your result']);
  });
});
