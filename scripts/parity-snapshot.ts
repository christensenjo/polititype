// Records reference numbers from the TypeScript vector math so the Rust port can assert parity.
// Run: npx esbuild scripts/parity-snapshot.ts --bundle --platform=node --format=esm | node --input-type=module - tests/fixtures/parity.json
import { writeFileSync } from 'node:fs';
import { ALL, ANCHORS, BY_ID, DIMENSIONS } from './dataset';
import { affinity, coreMatch, distance, rankAgainst } from '../resources/js/lib/vectors';

const SAMPLES = ['socdem', 'libertarian', 'gaddafi', 'mosaddegh', 'campism', 'pew-tom', 'obama', 'trump', 'm4a', 'hawk'];
const get = (id: string) => {
  const e = BY_ID.get(id);
  if (!e) throw new Error(`unknown id ${id}`);
  return e;
};

const counts: Record<string, number> = {};
for (const e of ALL) {
  const key = e.layer === 'person' ? (e.international ? 'person_international' : 'person_us') : e.layer;
  counts[key] = (counts[key] ?? 0) + 1;
}

const pairs = [];
for (const a of SAMPLES) for (const b of SAMPLES) {
  if (a === b) continue;
  const d = distance(get(a), get(b));
  const cm = coreMatch(get(a), get(b));
  pairs.push({ a, b, distance: d, affinity: affinity(d), core_match: cm });
}

const ideologies = ANCHORS.filter((x) => x.layer === 'ideology');
const top5 = (id: string, pool: typeof ANCHORS) =>
  rankAgainst(get(id), pool).slice(0, 5).map(({ a, d, s }) => ({ id: a.id, distance: d, affinity: s }));

let sum = 0;
for (let i = 0; i < ALL.length; i++) for (let j = i + 1; j < ALL.length; j++) sum += distance(ALL[i], ALL[j]);

// Every entity against every anchor: defining tenets shared, per anchor, and each entity's nearest anchor.
const coreHits: Record<string, number> = {};
for (const a of ANCHORS) {
  const hits = ALL.reduce((n, e) => n + coreMatch(e, a).hit, 0);
  if (coreMatch(a, a).total > 0) coreHits[a.id] = hits;
}
const nearestAnchor = Object.fromEntries(ALL.map((e) => [e.id, rankAgainst(e, ANCHORS)[0].a.id]));

const snapshot = {
  dimensions: DIMENSIONS.length,
  entities: ALL.length,
  anchors: ANCHORS.length,
  counts,
  parsed: SAMPLES.map((id) => { const e = get(id); return { id, vals: e.vals, w: e.w, coverage: e.coverage }; }),
  pairs,
  neighbors: SAMPLES.map((id) => ({ id, anchors: top5(id, ANCHORS), ideologies: top5(id, ideologies) })),
  all_pairs_distance_sum: sum,
  core_match_hits_by_anchor: coreHits,
  nearest_anchor: nearestAnchor,
};
const out = process.argv[2];
if (out) writeFileSync(out, JSON.stringify(snapshot, null, 2) + '\n');
else console.log(JSON.stringify(snapshot, null, 2));
