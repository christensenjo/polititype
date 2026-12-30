import { ALL, ANCHORS, BY_ID } from './dataset';
import { distance, affinity } from '../resources/js/lib/vectors';
const ids = new Set<string>();
for (const e of ALL) { if (ids.has(e.id)) throw new Error('dup ' + e.id); ids.add(e.id); }
console.log('entities', ALL.length, 'anchors', ANCHORS.length);
const top = (id: string, k = 6) => {
  const e = BY_ID.get(id)!;
  const r = ANCHORS.filter(a => a.id !== id).map(a => [a.label, affinity(distance(e, a))] as const).sort((x, y) => y[1] - x[1]);
  console.log(e.label.padEnd(22), r.slice(0, k).map(([l, s]) => `${l} ${(s * 100).toFixed(0)}`).join(' | '));
};
for (const id of ['obama','sanders','trump','vance','manchin','musk','rfk','pew-ool','pew-tom','m4a','hawk','woke','neocon','fascist','demsoc','tariffs']) top(id);
const o = BY_ID.get('obama')!;
console.log('Obama→neoliberal', affinity(distance(o, BY_ID.get('neoliberal')!)).toFixed(2), 'Obama→socialist', affinity(distance(o, BY_ID.get('socialist')!)).toFixed(2));
