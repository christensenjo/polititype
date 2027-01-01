import type { Family, Layer } from '../data/types';

export const FAMILY_ORDER: Family[] = ['far-left', 'left', 'center-left', 'center', 'center-right', 'right', 'far-right', 'libertarian', 'cross-cutting'];

export const FAMILY_LABEL: Record<Family, string> = {
  'far-left': 'Far left', left: 'Left', 'center-left': 'Center-left', center: 'Center',
  'center-right': 'Center-right', right: 'Right', 'far-right': 'Far right',
  libertarian: 'Libertarian', 'cross-cutting': 'Cross-cutting',
};

// Values live in src/styles/tokens.css (--fam-*), so they theme with the rest of the app.
export const FAMILY_COLOR: Record<Family, string> = Object.fromEntries(
  (['far-left', 'left', 'center-left', 'center', 'center-right', 'right', 'far-right', 'libertarian', 'cross-cutting'] as Family[])
    .map((f) => [f, `var(--fam-${f})`]),
) as Record<Family, string>;

/** Text on each family's fill, legible on it (tokens.css, --on-fam-*). */
export const FAMILY_ON_COLOR: Record<Family, string> = Object.fromEntries(
  FAMILY_ORDER.map((f) => [f, `var(--on-fam-${f})`]),
) as Record<Family, string>;

export const LAYER_LABEL: Record<Layer, string> = {
  ideology: 'Ideology / movement',
  descriptor: 'Descriptor term',
  'us-officeholder': 'US officeholder',
  'us-commentator': 'US commentator / thinker',
  'us-historical': 'US historical figure',
  international: 'International figure',
  policy: 'Policy',
  group: 'Electorate group (Pew)',
};
