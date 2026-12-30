import { createContext, useContext } from 'react';
import { distanceMatrix, parseEntity } from '../lib/vectors';
import type { Dimension, Electorate, Entity, RawDataset } from './types';

export interface Dataset {
  dimensions: Dimension[];
  all: Entity[];
  byId: Map<string, Entity>;
  /** The "anchor" set that defines the map: ideologies + descriptor terms. */
  anchors: Entity[];
  /** Anchors that are ideologies, the pool most rankings compare against. */
  ideologies: Entity[];
  /** Stance distances between anchors, in `anchors` order. */
  anchorDistances: number[][];
  electorate: Electorate;
}

/** Parses the server's dataset. A malformed score line throws, as it does on the server. */
export function buildDataset(raw: RawDataset): Dataset {
  const all = raw.entities.map((e) => parseEntity(e, raw.dimensions.length));
  const anchors = all.filter((e) => e.layer === 'ideology' || e.layer === 'descriptor');
  return {
    dimensions: raw.dimensions,
    all,
    byId: new Map(all.map((e) => [e.id, e])),
    anchors,
    ideologies: anchors.filter((e) => e.layer === 'ideology'),
    anchorDistances: distanceMatrix(anchors),
    electorate: raw.electorate,
  };
}

export const DatasetContext = createContext<Dataset | null>(null);

export function useDataset(): Dataset {
  const ds = useContext(DatasetContext);
  if (!ds) throw new Error('useDataset() needs a DatasetContext provider');
  return ds;
}
