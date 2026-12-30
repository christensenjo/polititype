import { ANCHORS, ALL } from './dataset';
import { distanceMatrix, distance } from '../resources/js/lib/vectors';
import { embed, placeOnMap } from '../resources/js/lib/embed';
const Dm = distanceMatrix(ANCHORS);
for (const method of ['umap', 'tsne', 'mds'] as const) for (const dims of [2, 3] as const) {
  const t = Date.now();
  const Y = embed(Dm, { method, dims, seed: 7 });
  const bad = Y.flat().some((v) => !Number.isFinite(v));
  // trustworthiness proxy: share of each point's 5 nearest high-D neighbors among its 10 nearest low-D
  let hit = 0;
  for (let i = 0; i < Y.length; i++) {
    const hd = Dm[i].map((d, j) => [d, j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 5).map(x => x[1]);
    const ld = Y.map((p, j) => [Math.hypot(...p.map((v, k) => v - Y[i][k])), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 10).map(x => x[1]);
    hit += hd.filter(j => ld.includes(j)).length;
  }
  const pos = (id: string) => Y[ANCHORS.findIndex(a => a.id === id)].map(v => v.toFixed(2)).join(',');
  console.log(method, dims + 'D', `${Date.now() - t}ms`, 'NaN?', bad, 'kNN preserved', (hit / (Y.length * 5) * 100).toFixed(0) + '%', '| left', pos('left'), 'right', pos('right'), 'libertarian', pos('libertarian'));
}
const Y = embed(Dm, { method: 'umap', dims: 2, seed: 7 });
const ob = ALL.find(e => e.id === 'obama')!;
console.log('obama placed', placeOnMap(ANCHORS.map(a => distance(ob, a)), Y));
