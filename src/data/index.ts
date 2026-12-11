import { IDEOLOGIES } from './ideologies';
import { PEOPLE } from './people';
import { POLICIES } from './policies';
import { GROUPS } from './electorate';
import { parseEntity } from '../lib/vectors';
import type { Entity, Layer } from './types';

export const ALL: Entity[] = [...IDEOLOGIES, ...PEOPLE, ...POLICIES, ...GROUPS].map(parseEntity);
export const BY_ID = new Map(ALL.map((e) => [e.id, e]));
/** The "anchor" set that defines the map: ideologies + descriptor terms. */
export const ANCHORS = ALL.filter((e) => e.layer === 'ideology' || e.layer === 'descriptor');
export const byLayer = (l: Layer) => ALL.filter((e) => e.layer === l);
