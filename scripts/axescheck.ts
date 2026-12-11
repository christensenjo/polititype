import { ANCHORS } from '../src/data/index';
import { distanceMatrix } from '../src/lib/vectors';
import { embedWithScale } from '../src/lib/embed';
import { interpretAxes } from '../src/lib/axes';
const D = distanceMatrix(ANCHORS);
for (const dims of [2, 3] as const) {
  const { Y, unit } = embedWithScale(D, { method: 'mds', dims, seed: 7 });
  interpretAxes(ANCHORS, Y, unit!, D).forEach((a, k) => console.log(`${dims}D dim${k + 1} ${(a.share * 100).toFixed(0)}%  ← ${a.low.join(' · ')}  |  ${a.high.join(' · ')} →`));
}
