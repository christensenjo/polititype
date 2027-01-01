import type { Layer } from '../data/types';

/** Every layer, in the order the map's sidebar and the Glossary list them. */
export const LAYERS: readonly Layer[] = [
  'ideology', 'descriptor', 'us-officeholder', 'us-commentator', 'us-historical', 'international', 'policy', 'group',
];

/** The four people layers. Everyone in data/people.json sits in one. */
export const PERSON_LAYERS = ['us-officeholder', 'us-commentator', 'us-historical', 'international'] as const satisfies readonly Layer[];
export const isPerson = (layer: Layer) => (PERSON_LAYERS as readonly Layer[]).includes(layer);

export const PERSON_LAYER_LABEL: Record<(typeof PERSON_LAYERS)[number], string> = {
  'us-officeholder': 'US officeholders',
  'us-commentator': 'US commentators & thinkers',
  'us-historical': 'US historical figures',
  'international': 'International figures',
};

/**
 * Old layer keys from saved or shared state, expanded to the layers that now hold their people. `person` and `intl`
 * were the original two people toggles; `intl-leader` and `historical` were used before people were grouped by country.
 * Other keys pass through, and each key appears once.
 */
const LEGACY: Record<string, readonly Layer[]> = {
  person: ['us-officeholder', 'us-commentator'],
  intl: ['us-historical', 'international'],
  'intl-leader': ['international'],
  historical: ['us-historical', 'international'],
};
export const expandLegacyLayers = (keys: readonly string[]): string[] => [...new Set(keys.flatMap((k) => LEGACY[k] ?? [k]))];
