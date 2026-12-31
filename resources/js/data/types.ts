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
  /** The entry's glossary page: /glossary/{slug}. */
  slug: string;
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
  /** people: a non-US figure. Absent means a US figure. */
  international?: boolean;
  share?: number; // electorate groups: % of US adults
  extra?: string; // group: party lean / stats
  /** An outside page about the entry (Wikipedia, for most), checked to exist when it was added. */
  read_more?: string;
}

export interface Entity extends RawEntity {
  vals: (number | null)[]; // scaled to [-1, 1]
  w: number[]; // per-dim weight (0 = unspecified, 1, CORE_WEIGHT = core)
  coverage: number; // fraction of dims specified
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
}
