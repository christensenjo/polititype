import ideologies from '../../../data/stance-notes/ideologies.json';
import policies from '../../../data/stance-notes/policies.json';
import peopleUs1 from '../../../data/stance-notes/people-us-1.json';
import peopleUs2 from '../../../data/stance-notes/people-us-2.json';
import peopleNew from '../../../data/stance-notes/people-new.json';
import peopleIntl from '../../../data/stance-notes/people-intl.json';
import electorate from '../../../data/stance-notes/electorate.json';
import type { NotesFile } from './stanceNotes';

/** Every entry's notes by axis key. Each entry's notes live in exactly one of the files. Loaded by stanceNotes.ts. */
export const NOTES: NotesFile = Object.assign({}, ...([ideologies, policies, peopleUs1, peopleUs2, peopleNew, peopleIntl, electorate] as NotesFile[]));
