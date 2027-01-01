import { useEffect, useState } from 'react';

/** One entry's stance on one axis, in prose. Validated by src/domain/stance_notes.rs. */
export interface StanceNote {
  text: string;
  /** An https page that backs the note. */
  source?: string;
  /** Inferred from the entry's broader record, not a direct statement on this axis. */
  inferred?: boolean;
}

export type NotesFile = Record<string, Record<string, StanceNote>>;

/** The notes are over a megabyte of prose that only an opened axis shows, so they load on first use, in their own chunk. */
let notes: Promise<NotesFile> | undefined;
const loadNotes = () => (notes ??= import('./stanceNotesData').then((m) => m.NOTES));

/**
 * The entry's note on an axis: `undefined` while the notes load, `null` when the entry has none, else the note.
 * Pass `entityId` null when there is nothing to look up.
 */
export function useStanceNote(entityId: string | null, axisKey: string): StanceNote | null | undefined {
  const [all, setAll] = useState<NotesFile | undefined>(undefined);
  useEffect(() => {
    if (entityId === null) return;
    let live = true;
    void loadNotes().then((n) => { if (live) setAll(n); });
    return () => { live = false; };
  }, [entityId]);
  if (entityId === null) return null;
  return all === undefined ? undefined : (all[entityId]?.[axisKey] ?? null);
}

/** A URL's hostname without a leading "www.", or the URL itself when it does not parse. */
export function sourceDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
