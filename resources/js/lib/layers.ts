import type { Layer } from '../data/types';

/** Every layer, in the order the map's sidebar and the Glossary list them. */
export const LAYERS: readonly Layer[] = [
  'ideology', 'descriptor', 'us-officeholder', 'us-commentator', 'intl-leader', 'historical', 'policy', 'group',
];

/** The four people layers. Everyone in data/people.json sits in one. */
export const PERSON_LAYERS = ['us-officeholder', 'us-commentator', 'intl-leader', 'historical'] as const satisfies readonly Layer[];
export const isPerson = (layer: Layer) => (PERSON_LAYERS as readonly Layer[]).includes(layer);

export const PERSON_LAYER_LABEL: Record<(typeof PERSON_LAYERS)[number], string> = {
  'us-officeholder': 'US officeholders',
  'us-commentator': 'US commentators & thinkers',
  'intl-leader': 'International leaders',
  'historical': 'Historical figures',
};

/**
 * Layer keys from saved or shared state, with the keys of the old two people toggles expanded: `person` (US
 * politicians & pundits) became US officeholders and US commentators, and `intl` (international figures) became
 * international leaders and historical figures. Other keys pass through, and each key appears once.
 */
const LEGACY: Record<string, readonly Layer[]> = {
  person: ['us-officeholder', 'us-commentator'],
  intl: ['intl-leader', 'historical'],
};
export const expandLegacyLayers = (keys: readonly string[]): string[] => [...new Set(keys.flatMap((k) => LEGACY[k] ?? [k]))];
