import type { Entity, RawEntity } from '../data/types';

/** Parses an entity's score line; `dims` is the number of axes (dimensions.length). */
export function parseEntity(r: RawEntity, dims: number): Entity {
  const toks = r.v.replace(/\|/g, ' ').trim().split(/\s+/);
  if (toks.length !== dims) throw new Error(`${r.id}: expected ${dims} scores, got ${toks.length}`);
  const vals: (number | null)[] = [];
  const w: number[] = [];
  for (const t of toks) {
    if (t === '.') { vals.push(null); w.push(0); continue; }
    const core = t.endsWith('*');
    const n = parseFloat(core ? t.slice(0, -1) : t);
    if (Number.isNaN(n) || n < -2 || n > 2) throw new Error(`${r.id}: bad score "${t}"`);
    vals.push(n / 2);
    w.push(core ? CORE_WEIGHT : 1);
  }
  return { ...r, vals, w, coverage: w.filter((x) => x > 0).length / dims };
}

/** Defining tenets ("*") count this many times a normal axis. */
export const CORE_WEIGHT = 3;

/** Weight given to a dim that only ONE side has an opinion on (the other is treated as neutral 0). */
const HALF_WEIGHT = 0.35;

/**
 * Masked, weighted RMS distance in [0, 2].
 *  - both specified: weight = mean of the two weights (core tenets count CORE_WEIGHT×)
 *  - one specified: compared against neutral (0) at reduced weight
 *  - neither: ignored
 * This lets sparse terms ("hawk") sit near anything that agrees on the few
 * axes they define, without being dragged to the origin by missing data.
 */
export function distance(a: Entity, b: Entity): number {
  let num = 0;
  let den = 0;
  for (let i = 0; i < a.vals.length; i++) {
    const va = a.vals[i];
    const vb = b.vals[i];
    if (va !== null && vb !== null) {
      const w = (a.w[i] + b.w[i]) / 2;
      num += w * (va - vb) ** 2;
      den += w;
    } else if (va !== null || vb !== null) {
      const v = (va ?? vb) as number;
      const w = HALF_WEIGHT * (va !== null ? a.w[i] : b.w[i]);
      num += w * v * v;
      den += w;
    }
  }
  return den === 0 ? 1 : Math.sqrt(num / den);
}

/** Gaussian affinity in [0, 1]: 1 = identical profile. σ chosen so ~0.6 distance ≈ 50%. */
export function affinity(d: number): number {
  const s = 0.5;
  return Math.exp(-(d * d) / (2 * s * s));
}

export function distanceMatrix(es: Entity[]): number[][] {
  const n = es.length;
  const M = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) M[i][j] = M[j][i] = distance(es[i], es[j]);
  return M;
}

/** Per-dimension agreement breakdown between two entities (only shared dims). */
export function dimDiffs(a: Entity, b: Entity) {
  const out: { i: number; a: number; b: number; diff: number }[] = [];
  for (let i = 0; i < a.vals.length; i++) {
    const va = a.vals[i], vb = b.vals[i];
    if (va !== null && vb !== null) out.push({ i, a: va, b: vb, diff: Math.abs(va - vb) });
  }
  return out;
}

/** For an anchor with defining tenets ("*"), how many does `e` share (same sign & within 1 point)? */
export function coreMatch(e: Entity, anchor: Entity) {
  let total = 0, hit = 0;
  const misses: number[] = [];
  for (let i = 0; i < anchor.vals.length; i++) {
    if (anchor.w[i] <= 1 || anchor.vals[i] === null) continue;
    total++;
    const v = e.vals[i];
    const a = anchor.vals[i] as number;
    if (v !== null && Math.abs(v - a) <= 0.5 && (a === 0 || Math.sign(v) === Math.sign(a))) hit++;
    else misses.push(i);
  }
  return { total, hit, misses };
}

export function rankAgainst(e: Entity, pool: Entity[]) {
  return pool
    .filter((a) => a.id !== e.id)
    .map((a) => ({ a, d: distance(e, a), s: affinity(distance(e, a)) }))
    .sort((x, y) => x.d - y.d);
}

/**
 * Anchored placement: put a new point at the inverse-distance-weighted mean of
 * its k nearest anchors (in the original high-D space). Transparent and stable —
 * overlays never distort the ideology map itself.
 */
export function placeOnMap(dists: number[], anchors: number[][], k = 4): number[] {
  const idx = dists.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0]).slice(0, k);
  const dims = anchors[0].length;
  const out = new Array(dims).fill(0);
  let wsum = 0;
  for (const [d, i] of idx) {
    const w = 1 / (d + 0.03) ** 3;
    wsum += w;
    for (let c = 0; c < dims; c++) out[c] += w * anchors[i][c];
  }
  return out.map((x) => x / wsum);
}
