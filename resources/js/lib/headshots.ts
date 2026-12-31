import headshotsJson from '../../../data/headshots.json';

/** One person's photo: a square crop served from public/, and the Commons file it came from. Written by scripts/headshots.py. */
export interface Headshot {
  file: string;
  source: string;
  title: string;
  author: string;
  attribution: string;
  license: string;
  licenseUrl: string;
}

export const HEADSHOTS = new Map<string, Headshot>(Object.entries((headshotsJson as { photos: Record<string, Headshot> }).photos));
