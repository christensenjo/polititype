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

export type Layer =
  | 'ideology'
  | 'descriptor'
  | 'us-officeholder'
  | 'us-commentator'
  | 'us-historical'
  | 'international'
  | 'policy'
  | 'group';

/** One stance axis. Every entity is scored on these, -2..+2, in order. "+" is the `pos` pole. */
export interface Dimension {
  key: string;
  label: string;
  group: string;
  neg: string;
  pos: string;
  /** Two-to-three-word pole names, used to auto-label MDS axis ends. [neg, pos] */
  short: [string, string];
}

export interface RawEntity {
  id: string;
  label: string;
  layer: Layer;
  family: Family;
  /**
   * One space-separated score per dimension, in order, -2..2 (decimals OK).
   * "." = no stance. Suffix "*" = core tenet (higher weight). "|" ignored.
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
  share?: number; // electorate groups: % of US adults
  extra?: string; // group: party lean / stats
}

export interface Entity extends RawEntity {
  vals: (number | null)[]; // scaled to [-1, 1]
  w: number[]; // per-dim weight (0 = unspecified, 1, CORE_WEIGHT = core)
  coverage: number; // fraction of dims specified
  hiddenFromMap?: boolean; // too few scored axes to place reliably; the server decides
  /** Set on an Explore result shown on Compare, which is not a dataset entry: its share code, and whether it is the visitor's own. */
  result?: { code: string; name: string | null; yours: boolean };
}

/** Sources and charts on the Electorate page. */
export interface Electorate {
  /** Pew's typology report. */
  source: string;
  gallup: { source: string; ideology: { year: number; conservative: number; moderate: number; liberal: number }[] };
  dsa: { source: string; members: { label: string; date: number; members: number }[] };
}

/** The dataset as the server sends it (Inertia props and GET /api/dataset). */
export interface RawDataset {
  dimensions: Dimension[];
  entities: RawEntity[];
  electorate: Electorate;
  hidden_from_map?: string[];
}
