import { createContext, createElement, useContext, type MouseEvent, type ReactNode } from 'react';
import vocabJson from '../../../data/vocabulary.json';

/**
 * Political vocabulary in descriptions, linked to its entry. data/vocabulary.json lists, for each entry, the exact
 * forms that link to it ("neocon" and "neocons" to Neoconservative), phrases that stay plain ("liberal capitalism"),
 * and glossary-only terms for vocabulary with no point on the map. Only listed forms link: nothing is guessed.
 */
export interface GlossaryTerm { id: string; label: string; slug: string; summary: string; forms: string[]; read_more?: string }
interface Vocabulary { links: Record<string, string[]>; plain: string[]; terms: GlossaryTerm[] }
const VOCAB = vocabJson as Vocabulary;

export const GLOSSARY_TERMS: GlossaryTerm[] = [...VOCAB.terms].sort((a, b) => a.label.localeCompare(b.label));
export const TERM_BY_ID = new Map(GLOSSARY_TERMS.map((t) => [t.id, t]));
export const TERM_BY_SLUG = new Map(GLOSSARY_TERMS.map((t) => [t.slug, t]));

/** The forms of a word that link to an entry in descriptions ("neocon", "neocons"). */
export const formsOf = (id: string): string[] => VOCAB.links[id] ?? TERM_BY_ID.get(id)?.forms ?? [];

// Each form also matches with its first letter capitalized, as at the start of a sentence. null marks plain phrases.
const TARGET = new Map<string, string | null>();
const add = (form: string, to: string | null) => {
  for (const f of [form, form.charAt(0).toUpperCase() + form.slice(1)]) if (!TARGET.has(f)) TARGET.set(f, to);
};
for (const [to, forms] of Object.entries(VOCAB.links)) forms.forEach((f) => add(f, to));
for (const t of VOCAB.terms) t.forms.forEach((f) => add(f, t.id));
VOCAB.plain.forEach((f) => add(f, null));

// Whole words only, longest form first. A form right after a hyphen is part of another word ("anti-NATO", "pro-Israel").
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}-])(?:${[...TARGET.keys()].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'gu',
);

/** Text split into plain runs and links. `seen` holds the entries a description already links; `self` never links. */
export function vocabPieces(text: string, self: string, seen: Set<string>): (string | { text: string; to: string })[] {
  const out: (string | { text: string; to: string })[] = [];
  let at = 0;
  for (const m of text.matchAll(PATTERN)) {
    const to = TARGET.get(m[0]);
    if (!to || to === self || seen.has(to)) continue;
    seen.add(to);
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push({ text: m[0], to });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/** Where a vocabulary link goes: `href` for the address (a new tab opens it), `open` for a plain click. */
export interface VocabNav { href: (to: string) => string; open: (to: string) => void }
export const VocabContext = createContext<VocabNav | null>(null);
export const useVocabNav = () => useContext(VocabContext);

/**
 * Returns a function that renders one text of a description with its vocabulary linked. Call it on each text of the
 * same description in reading order: a term links at its first occurrence only, and the entry `self` never links.
 */
export function vocabLinker(nav: VocabNav | null, self: string) {
  const seen = new Set<string>();
  return (text: string): ReactNode => {
    if (!nav) return text;
    return vocabPieces(text, self, seen).map((p, i) => (typeof p === 'string' ? p : createElement('a', {
      key: i, className: 'vocab-link', href: nav.href(p.to),
      onClick: (ev: MouseEvent<HTMLAnchorElement>) => {
        if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        nav.open(p.to);
      },
    }, p.text)));
  };
}
