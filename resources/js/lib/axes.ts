import type { Dimension, Entity } from '../data/types';

export interface AxisInfo {
  share: number;          // fraction of total stance variation this MDS axis explains
  low: string[];          // short pole names describing the low (−) end
  high: string[];         // …and the high (+) end
  lowTerms: string[];     // example terms at each extreme
  highTerms: string[];
  top: { label: string; r: number }[]; // most-correlated stance axes
}

function corr(a: number[], b: number[]) {
  const n = a.length;
  if (n < 3) return 0;
  const ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let c = 0, va = 0, vb = 0;
  for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
  return va && vb ? c / Math.sqrt(va * vb) : 0;
}

/**
 * Interpret MDS axes by correlating each one with the stance axes
 * (using only entities that take a stance on each). Recomputed from data, so
 * labels stay honest when terms are added or re-scored.
 *
 * @param unit  stance-distance units per map unit (from embedWithScale)
 * @param Dm    stance distance matrix of the same entities (for total variance)
 * @param dimensions  the stance axes the entities are scored on
 */
export function interpretAxes(es: Entity[], Y: number[][], unit: number, Dm: number[][], dimensions: Dimension[]): AxisInfo[] {
  const n = es.length;
  let total = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) total += Dm[i][j] ** 2;
  total /= 2 * n; // = trace of the double-centered Gram matrix = total variance

  return Y[0].map((_, k) => {
    const ax = Y.map((p) => p[k]);
    const share = ax.reduce((s, v) => s + (v * unit) ** 2, 0) / total;
    const rs = dimensions.map((d, i) => {
      const idx = es.map((e, j) => [e.vals[i], j] as const).filter(([v]) => v !== null);
      return { short: d.short, label: d.label, r: corr(idx.map(([, j]) => ax[j]), idx.map(([v]) => v as number)) };
    }).sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
    const top3 = rs.slice(0, 3);
    // r > 0: low end of the MDS axis ↔ the stance axis's negative pole.
    const low = top3.map((t) => t.short[t.r > 0 ? 0 : 1]);
    const high = top3.map((t) => t.short[t.r > 0 ? 1 : 0]);
    const order = es.map((e, j) => [e, ax[j]] as const).filter(([e]) => e.layer === 'ideology').sort((a, b) => a[1] - b[1]);
    return {
      share, low, high,
      lowTerms: order.slice(0, 3).map(([e]) => e.label),
      highTerms: order.slice(-3).reverse().map(([e]) => e.label),
      top: rs.slice(0, 5).map(({ label, r }) => ({ label, r })),
    };
  });
}

/** Axes gathered under their group heading, in the order each group first appears, so a group is never split in two. */
export const groupDimensions = (dimensions: Dimension[]) => [...new Set(dimensions.map((d) => d.group))].map((group) => ({
  group, dims: dimensions.map((d, i) => ({ d, i })).filter(({ d }) => d.group === group),
}));
