import { createContext, useContext } from 'react';
import { distanceMatrix, parseEntity } from '../lib/vectors';
import type { Dimension, Electorate, Entity, RawDataset } from './types';

export interface Dataset {
  dimensions: Dimension[];
  all: Entity[];
  /** Entries that can appear on the map, in dataset order. */
  mapped: Entity[];
  byId: Map<string, Entity>;
  /** The "anchor" set that defines the map: ideologies + descriptor terms. */
  anchors: Entity[];
  /** Anchors that are ideologies, the pool most rankings compare against. */
  ideologies: Entity[];
  /** Stance distances between anchors, in `anchors` order. */
  anchorDistances: number[][];
  electorate: Electorate;
  /** Each glossary entry's page slug (/glossary/{slug}) by entry id, and the reverse. The server computes them. */
  slugOf: Map<string, string>;
  idOfSlug: Map<string, string>;
  /** Entry ids by exact label and aka. */
  byName: Map<string, string>;
}

/** Parses the server's dataset. A malformed score line throws, as it does on the server. */
export function buildDataset(raw: RawDataset, slugs: Record<string, string> = {}): Dataset {
  const hidden = new Set(raw.hidden_from_map ?? []);
  const all = raw.entities.map((e) => {
    const parsed = parseEntity(e, raw.dimensions.length);
    return hidden.has(parsed.id) ? { ...parsed, hiddenFromMap: true } : parsed;
  });
  const anchors = all.filter((e) => e.layer === 'ideology' || e.layer === 'descriptor');
  return {
    dimensions: raw.dimensions,
    all,
    mapped: all.filter((e) => !e.hiddenFromMap),
    byId: new Map(all.map((e) => [e.id, e])),
    anchors,
    ideologies: anchors.filter((e) => e.layer === 'ideology'),
    anchorDistances: distanceMatrix(anchors),
    electorate: raw.electorate,
    slugOf: new Map(Object.entries(slugs)),
    idOfSlug: new Map(Object.entries(slugs).map(([id, slug]) => [slug, id])),
    byName: new Map(all.flatMap((e) => [e.label, ...(e.aka ?? [])].map((n) => [n, e.id] as const))),
  };
}

export const HIDDEN_FROM_MAP_NOTE = 'Not shown on the map: too few stances scored to place reliably.';
export const lowConfidenceNote = (e: Entity) =>
  `Low confidence: ${e.label} has scores on ${e.vals.filter((v) => v !== null).length} of ${e.vals.length} axes, so these matches may be unreliable.`;

export const DatasetContext = createContext<Dataset | null>(null);

export function useDataset(): Dataset {
  const ds = useContext(DatasetContext);
  if (!ds) throw new Error('useDataset() needs a DatasetContext provider');
  return ds;
}
