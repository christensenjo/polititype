import { UMAP } from 'umap-js';

export type Method = 'umap' | 'tsne' | 'mds';

/** Deterministic PRNG so the same seed always gives the same map. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface EmbedOpts {
  method: Method;
  dims: 2 | 3;
  seed: number;
  neighbors?: number; // UMAP
  minDist?: number; // UMAP
  perplexity?: number; // t-SNE
}

/** Embed from a precomputed distance matrix. Output is normalized to roughly [-1, 1]. */
export function embed(Dm: number[][], o: EmbedOpts): number[][] {
  return embedWithScale(Dm, o).Y;
}

/**
 * Like `embed`, but also returns `unit`: how many stance-distance units one map
 * unit represents. Only meaningful for MDS (a metric projection); null otherwise,
 * because UMAP/t-SNE distances are not to scale.
 */
export function embedWithScale(Dm: number[][], o: EmbedOpts): { Y: number[][]; unit: number | null } {
  const n = Dm.length;
  let Y: number[][];
  if (n < 4) Y = Dm.map((_, i) => [i, 0, 0].slice(0, o.dims));
  else if (o.method === 'mds') Y = classicalMDS(Dm, o.dims);
  else if (o.method === 'tsne') Y = tsne(Dm, o.dims, o.perplexity ?? Math.min(12, (n - 1) / 3), mulberry32(o.seed));
  else Y = umap(Dm, o.dims, o.neighbors ?? Math.min(10, n - 1), o.minDist ?? 0.35, mulberry32(o.seed));
  const { Y: N, scale } = normalize(Y);
  return { Y: N, unit: o.method === 'mds' ? scale : null };
}

function umap(Dm: number[][], dims: number, nNeighbors: number, minDist: number, random: () => number) {
  // umap-js only sees vectors, so we hand it [index] and look up our own distance matrix.
  const data = Dm.map((_, i) => [i]);
  const u = new UMAP({
    nComponents: dims,
    nNeighbors,
    minDist,
    spread: 1.2,
    nEpochs: 600,
    random,
    distanceFn: (a: number[], b: number[]) => Dm[a[0]][b[0]],
  });
  return u.fit(data);
}

/** Exact t-SNE (van der Maaten 2008) on a distance matrix — fine for a few hundred points. */
function tsne(Dm: number[][], dims: number, perplexity: number, random: () => number) {
  const n = Dm.length;
  const P = new Float64Array(n * n);
  const target = Math.log(perplexity);
  for (let i = 0; i < n; i++) {
    let lo = 1e-10, hi = 1e10, beta = 1;
    const row = new Float64Array(n);
    for (let it = 0; it < 60; it++) {
      let sum = 0;
      for (let j = 0; j < n; j++) {
        row[j] = j === i ? 0 : Math.exp(-(Dm[i][j] ** 2) * beta);
        sum += row[j];
      }
      let H = 0;
      for (let j = 0; j < n; j++) {
        row[j] /= sum || 1e-12;
        if (row[j] > 1e-12) H -= row[j] * Math.log(row[j]);
      }
      if (Math.abs(H - target) < 1e-4) break;
      if (H > target) { lo = beta; beta = hi === 1e10 ? beta * 2 : (beta + hi) / 2; }
      else { hi = beta; beta = (beta + lo) / 2; }
    }
    for (let j = 0; j < n; j++) P[i * n + j] = row[j];
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const v = Math.max((P[i * n + j] + P[j * n + i]) / (2 * n), 1e-12);
      P[i * n + j] = P[j * n + i] = v;
    }

  const Y = Array.from({ length: n }, () => Array.from({ length: dims }, () => (random() - 0.5) * 1e-2));
  const gains = Y.map((r) => r.map(() => 1));
  const vel = Y.map((r) => r.map(() => 0));
  const iters = 1000;
  // Small-n learning rate (Belkina et al. 2019: ~n/exaggeration) — larger values diverge.
  const lr = Math.max(10, n / 4);
  const Q = new Float64Array(n * n);
  for (let it = 0; it < iters; it++) {
    const exag = it < 250 ? 4 : 1;
    const mom = it < 250 ? 0.5 : 0.8;
    let qsum = 0;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        let d2 = 0;
        for (let k = 0; k < dims; k++) d2 += (Y[i][k] - Y[j][k]) ** 2;
        const q = 1 / (1 + d2);
        Q[i * n + j] = Q[j * n + i] = q;
        qsum += 2 * q;
      }
    for (let i = 0; i < n; i++) {
      const grad = new Array(dims).fill(0);
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const q = Q[i * n + j];
        const m = 4 * (exag * P[i * n + j] - q / qsum) * q;
        for (let k = 0; k < dims; k++) grad[k] += m * (Y[i][k] - Y[j][k]);
      }
      for (let k = 0; k < dims; k++) {
        const g = grad[k];
        gains[i][k] = Math.sign(g) !== Math.sign(vel[i][k]) ? gains[i][k] + 0.2 : Math.max(gains[i][k] * 0.8, 0.01);
        vel[i][k] = mom * vel[i][k] - lr * gains[i][k] * g;
        Y[i][k] += vel[i][k];
      }
    }
  }
  return Y;
}

/** Classical (Torgerson) MDS via power iteration — deterministic, preserves global distances. */
function classicalMDS(Dm: number[][], dims: number) {
  const n = Dm.length;
  const D2 = Dm.map((r) => r.map((d) => d * d));
  const rowM = D2.map((r) => r.reduce((a, b) => a + b, 0) / n);
  const all = rowM.reduce((a, b) => a + b, 0) / n;
  const B = D2.map((r, i) => r.map((d, j) => -0.5 * (d - rowM[i] - rowM[j] + all)));
  const vecs: number[][] = [];
  const vals: number[] = [];
  for (let k = 0; k < dims; k++) {
    let v = Array.from({ length: n }, (_, i) => Math.sin(i * 1.7 + k * 3.1) + 0.5);
    let lambda = 0;
    for (let it = 0; it < 500; it++) {
      const w = B.map((row) => row.reduce((s, b, j) => s + b * v[j], 0));
      for (let p = 0; p < k; p++) {
        const dot = w.reduce((s, x, i) => s + x * vecs[p][i], 0);
        for (let i = 0; i < n; i++) w[i] -= dot * vecs[p][i];
      }
      const norm = Math.hypot(...w) || 1;
      lambda = norm;
      v = w.map((x) => x / norm);
    }
    vecs.push(v);
    vals.push(lambda);
  }
  return Array.from({ length: n }, (_, i) => vecs.map((v, k) => v[i] * Math.sqrt(Math.max(vals[k], 0))));
}

function normalize(Y: number[][]): { Y: number[][]; scale: number } {
  const dims = Y[0].length;
  const mean = Array.from({ length: dims }, (_, k) => Y.reduce((s, r) => s + r[k], 0) / Y.length);
  const C = Y.map((r) => r.map((x, k) => x - mean[k]));
  // Robust scale: 95th-percentile radius, so one outlier can't squash everything else.
  const radii = C.map((r) => Math.hypot(...r)).sort((a, b) => a - b);
  const maxAbs = radii[Math.floor(radii.length * 0.95)] || 1;
  return { Y: C.map((r) => r.map((x) => x / maxAbs)), scale: maxAbs };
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
