import type { Dimension, Entity, Family } from '../data/types';
import { vocabPieces, type GlossaryTerm } from './vocab';

/**
 * Stance fingerprints: a small drawing of an entry's axis scores, so every entry has its own picture and similar
 * entries look related. Change this one constant to switch the style everywhere.
 *  - petals: one wedge per axis around a hub, longer toward the axis' + pole; defining tenets solid
 *  - bloom: one smooth closed outline through every axis, pulled in where there is no stance
 *  - strip: one bar per axis, up for the + pole and down for the − pole, like a barcode
 */
export type GlyphStyle = 'petals' | 'bloom' | 'strip';
export const GLYPH_STYLE: GlyphStyle = 'petals';

/** How each style draws a score, for the Method page. */
export const GLYPH_HOW: Record<GlyphStyle, string> = {
  petals: 'one wedge per axis around the center, longer toward the axis’ +2 pole and solid for a defining tenet',
  bloom: 'one smooth outline through every axis, farther out toward the axis’ +2 pole and pulled in to the center where there is no stance, with a dot on each defining tenet',
  strip: 'one bar per axis, up toward the axis’ +2 pole and down toward its −2 pole, solid for a defining tenet',
};

/** What a glyph draws: one score per axis (−1..1, null for no stance) and each axis' weight (>1 for a tenet). */
export interface GlyphData {
  vals: (number | null)[];
  w: number[];
  /** The colour family, or null for an Explore result or a term whose links say nothing about it (drawn in muted ink). */
  family: Family | null;
  /** True when the scores are borrowed from linked entries (a background term), not scored for this entry. */
  derived: boolean;
}

/** Axis order around the glyph, by axis group, and the angle (radians, 0 at 12 o'clock) of each position. */
export interface GlyphLayout { order: number[]; angle: number[]; slot: number; groupStart: number[] }

const GROUP_GAP = 0.7; // slots of empty space between axis groups
const layouts = new WeakMap<Dimension[], GlyphLayout>();
export function glyphLayout(dimensions: Dimension[]): GlyphLayout {
  const cached = layouts.get(dimensions);
  if (cached) return cached;
  const groups = [...new Set(dimensions.map((d) => d.group))];
  const order: number[] = [], groupOf: number[] = [], groupStart: number[] = [];
  groups.forEach((g, gi) => dimensions.forEach((d, i) => {
    if (d.group !== g) return;
    if (groupOf.at(-1) !== gi) groupStart.push(order.length);
    order.push(i);
    groupOf.push(gi);
  }));
  const slot = (2 * Math.PI) / (order.length + groups.length * GROUP_GAP);
  const angle = order.map((_, p) => (p + 0.5 + (groupOf[p] + 0.5) * GROUP_GAP) * slot);
  const layout = { order, angle, slot, groupStart };
  layouts.set(dimensions, layout);
  return layout;
}

/**
 * A deterministic number in [0, 1) from a string: FNV-1a, then murmur3's finalizer, so strings that differ only in
 * their last character ("term-crt#1", "term-crt#2") still land far apart.
 */
export function hash01(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

export const entityGlyph = (e: Entity): GlyphData => ({ vals: e.vals, w: e.w, family: e.result ? null : e.family, derived: false });

/**
 * A background term has no scores of its own. It borrows the average of the entries its definition links to (the
 * Gang of Eight: Rubio, Schumer, …) and takes their most common family. A small per-term offset, seeded by its id,
 * keeps two terms that link the same entries from drawing the same. A term that links nothing gets a sparse pattern
 * seeded by its id, in muted ink, so it still has its own picture but claims no politics.
 */
export function termGlyph(t: GlossaryTerm, byId: Map<string, Entity>, dims: number): GlyphData {
  const linked = vocabPieces(t.summary, t.id, new Set())
    .flatMap((p) => (typeof p === 'string' ? [] : [byId.get(p.to)]))
    .filter((e): e is Entity => !!e);
  const jitter = (i: number) => (hash01(`${t.id}:${i}`) - 0.5) * 0.3;
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  // With no links, the 9 axes whose seeded hash is lowest take a seeded score.
  const picked = new Set([...Array(dims).keys()].sort((a, b) => hash01(`${t.id}#${a}`) - hash01(`${t.id}#${b}`)).slice(0, 9));
  const vals: (number | null)[] = [], w: number[] = [];
  for (let i = 0; i < dims; i++) {
    if (linked.length) {
      const said = linked.map((e) => e.vals[i]).filter((v): v is number => v !== null);
      const v = said.length ? said.reduce((s, x) => s + x, 0) / said.length : null;
      vals.push(v === null ? null : clamp(v + jitter(i)));
      w.push(v === null ? 0 : 1);
    } else {
      const on = picked.has(i);
      vals.push(on ? clamp((hash01(`${t.id}:${i}`) - 0.5) * 2) : null);
      w.push(on ? 1 : 0);
    }
  }
  const count = new Map<Family, number>();
  for (const e of linked) count.set(e.family, (count.get(e.family) ?? 0) + 1);
  const family = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { vals, w, family, derived: true };
}
