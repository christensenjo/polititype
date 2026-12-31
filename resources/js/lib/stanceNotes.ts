import ideologies from '../../../data/stance-notes/ideologies.json';
import policies from '../../../data/stance-notes/policies.json';
import peopleUs1 from '../../../data/stance-notes/people-us-1.json';
import peopleUs2 from '../../../data/stance-notes/people-us-2.json';
import peopleNew from '../../../data/stance-notes/people-new.json';
import peopleIntl from '../../../data/stance-notes/people-intl.json';
import electorate from '../../../data/stance-notes/electorate.json';

/** One entry's stance on one axis, in prose. Validated by src/domain/stance_notes.rs. */
export interface StanceNote {
  text: string;
  /** An https page that backs the note. */
  source?: string;
  /** Inferred from the entry's broader record, not a direct statement on this axis. */
  inferred?: boolean;
}

type NotesFile = Record<string, Record<string, StanceNote>>;

/** Every entry's notes by axis key. Each entry's notes live in exactly one of the files. */
const NOTES: NotesFile = Object.assign({}, ...([ideologies, policies, peopleUs1, peopleUs2, peopleNew, peopleIntl, electorate] as NotesFile[]));

export function getStanceNote(entityId: string, axisKey: string): StanceNote | undefined {
  return NOTES[entityId]?.[axisKey];
}

/** A URL's hostname without a leading "www.", or the URL itself when it does not parse. */
export function sourceDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
