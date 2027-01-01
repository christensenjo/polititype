import { createContext, createElement, useContext, type MouseEvent, type ReactNode } from 'react';
import vocabJson from '../../../data/vocabulary.json';

/**
 * Political vocabulary in descriptions, linked to its entry. data/vocabulary.json lists, for each entry, the exact
 * forms that link to it ("neocon" and "neocons" to Neoconservative), phrases that stay plain ("liberal capitalism"),
 * and glossary-only terms for vocabulary with no point on the map. Only listed forms link: nothing is guessed.
 */
export interface GlossaryTerm { id: string; label: string; summary: string; forms: string[] }
interface Vocabulary { links: Record<string, string[]>; plain: string[]; terms: GlossaryTerm[]; figures: Record<string, string> }
const VOCAB = vocabJson as Vocabulary;

export const GLOSSARY_TERMS: GlossaryTerm[] = [...VOCAB.terms].sort((a, b) => a.label.localeCompare(b.label));
export const TERM_BY_ID = new Map(GLOSSARY_TERMS.map((t) => [t.id, t]));
/** The forms in descriptions that link to an entry: "neocon" and "neocons" for Neoconservative. */
export const formsOf = (id: string): string[] => VOCAB.links[id] ?? TERM_BY_ID.get(id)?.forms ?? [];

// Each form also matches with its first letter capitalized, as at the start of a sentence. null marks plain phrases.
// Whole words only, longest form first. A form right after a hyphen is part of another word ("anti-NATO", "pro-Israel").
// Built on first use: a page that links no description never pays for the table and its long pattern.
let index: { target: Map<string, string | null>; pattern: RegExp } | undefined;
function vocabIndex() {
  if (index) return index;
  const target = new Map<string, string | null>();
  const add = (form: string, to: string | null) => {
    for (const f of [form, form.charAt(0).toUpperCase() + form.slice(1)]) if (!target.has(f)) target.set(f, to);
  };
  for (const [to, forms] of Object.entries(VOCAB.links)) forms.forEach((f) => add(f, to));
  for (const t of VOCAB.terms) t.forms.forEach((f) => add(f, t.id));
  VOCAB.plain.forEach((f) => add(f, null));
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}-])(?:${[...target.keys()].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'gu',
  );
  return (index = { target, pattern });
}

const FIGURES = new Map(Object.entries(VOCAB.figures));
const TERM_BY_LABEL = new Map(VOCAB.terms.map((t) => [t.label, t.id]));
/**
 * The entry an "Associated" item names, or null: the explicit `figures` map in data/vocabulary.json where the
 * text differs from the entry ("AOC", "CPUSA"), else an exact linked form, glossary term label, or, through
 * `byName`, an entry's label or aka. tests/dataset.rs checks that every item resolves.
 */
export const figureTarget = (text: string, byName: Map<string, string>): string | null =>
  FIGURES.get(text) ?? vocabIndex().target.get(text) ?? TERM_BY_LABEL.get(text) ?? byName.get(text) ?? null;

/** Text split into plain runs and links. `seen` holds the entries a description already links; `self` never links. */
export function vocabPieces(text: string, self: string, seen: Set<string>): (string | { text: string; to: string })[] {
  const out: (string | { text: string; to: string })[] = [];
  const { target, pattern } = vocabIndex();
  let at = 0;
  for (const m of text.matchAll(pattern)) {
    const to = target.get(m[0]);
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
    return vocabPieces(text, self, seen).map((p, i) => (typeof p === 'string' ? p : vocabLink(nav, p.to, p.text, i)));
  };
}

/** A link to entry `to`, as vocabulary links in descriptions draw it and follow it. */
export const vocabLink = (nav: VocabNav, to: string, text: string, key?: number | string) => createElement('a', {
  key, className: 'vocab-link', href: nav.href(to),
  onClick: (ev: MouseEvent<HTMLAnchorElement>) => {
    if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    nav.open(to);
  },
}, text);
