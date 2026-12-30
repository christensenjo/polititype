export type Family =
  | 'far-left'
  | 'left'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'right'
  | 'far-right'
  | 'libertarian'
  | 'cross-cutting';

export type Layer = 'ideology' | 'descriptor' | 'person' | 'policy' | 'group';

export interface RawEntity {
  id: string;
  label: string;
  layer: Layer;
  family: Family;
  /**
   * 28 space-separated scores in DIMENSIONS order, -2..2 (decimals OK).
   * "." = no stance. Suffix "*" = core tenet (double weight). "|" ignored.
   */
  v: string;
  summary: string;
  usage?: string;
  aka?: string[];
  figures?: string[];
  pejorative?: boolean;
  confidence?: 'high' | 'medium' | 'low';
  role?: string; // people: role; policies: status
  years?: string;
  /** people: a non-US figure. Absent means a US figure. */
  international?: boolean;
  share?: number; // electorate groups: % of US adults
  extra?: string; // group: party lean / stats
}

export interface Entity extends RawEntity {
  vals: (number | null)[]; // scaled to [-1, 1]
  w: number[]; // per-dim weight (0 = unspecified, 1, 2 = core)
  coverage: number; // fraction of dims specified
}
