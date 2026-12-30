import { ANCHORS, DIMENSIONS } from './dataset';
import { distanceMatrix } from '../resources/js/lib/vectors';
import { embedWithScale } from '../resources/js/lib/embed';
import { interpretAxes } from '../resources/js/lib/axes';
const D = distanceMatrix(ANCHORS);
for (const dims of [2, 3] as const) {
  const { Y, unit } = embedWithScale(D, { method: 'mds', dims, seed: 7 });
  interpretAxes(ANCHORS, Y, unit!, D, DIMENSIONS).forEach((a, k) => console.log(`${dims}D dim${k + 1} ${(a.share * 100).toFixed(0)}%  ← ${a.low.join(' · ')}  |  ${a.high.join(' · ')} →`));
}
