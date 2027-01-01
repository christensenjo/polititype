import type { Placement, Stances } from './explore';

/**
 * Share links: a result as a short code in the URL, /r/{code}. A code holds one rounded score per axis and nothing
 * else: no quotes, write-up, conversation or key. The server reads codes (`src/domain/share.rs`) and writes the
 * same ones; tests/fixtures/share-codes.json holds the codes both must produce.
 */

/** The axes of a v1 code, in order. Frozen, like `V1_AXES` on the server: links already shared depend on it. */
export const V1_AXES = [
  'redist', 'reg', 'owner', 'welfare', 'labor', 'protect', 'immig', 'lgbt', 'abort', 'race', 'relig', 'guns', 'police', 'hawk',
  'multi', 'nation', 'civlib', 'central', 'popul', 'climate', 'trad', 'radical', 'demo', 'corp', 'speech', 'expert', 'ethno',
] as const;
/** Bytes in a code: 72 bits hold 6^27 values. */
const CODE_BYTES = 9;
/** Longest display name on a shared result, in characters. */
export const MAX_NAME_CHARS = 40;

/** A result read from a share link, as the server sends it. It is someone's, never assumed to be the visitor's own. */
export interface SharedResult { code: string; name: string | null; stances: Stances; placement: Placement }
/** Why the server could not read a share link's code. */
export type ShareError = 'invalid' | 'unsupported_version';

/** An axis's base-6 digit: 0 for no stance, then 1 to 5 for −2 to +2. Halves round away from zero, as in Rust. */
function digit(score: number | undefined): number {
  if (score === undefined) return 0;
  const s = Math.max(-2, Math.min(2, score));
  return Math.sign(s) * Math.round(Math.abs(s)) + 3;
}

/** The v1 code for a profile: the digits as one big-endian number, the first axis most significant. Null when no axis is scored. */
export function encodeShare(stances: Record<string, { score: number }>): string | null {
  let value = V1_AXES.reduce((v, axis) => v * 6n + BigInt(digit(stances[axis]?.score)), 0n);
  if (value === 0n) return null;
  let bytes = '';
  for (let i = 0; i < CODE_BYTES; i++) {
    bytes = String.fromCharCode(Number(value & 255n)) + bytes;
    value >>= 8n;
  }
  return `v1-${btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_')}`;
}

/** A display name as the server keeps it: no control characters, trimmed, at most MAX_NAME_CHARS. */
export const cleanName = (raw: string): string => [...raw.replace(/\p{Cc}/gu, '').trim()].slice(0, MAX_NAME_CHARS).join('').trimEnd();

/** A share link's path, with the display name only when there is one. */
export const sharePath = (code: string, name: string | null): string => `/r/${code}${nameQuery(name)}`;
/** The path of the picture of a shared result, drawn by the server (`src/domain/share_image.rs`). */
export const shareImagePath = (code: string, name: string | null): string => `/r/${code}/og.png${nameQuery(name)}`;
const nameQuery = (name: string | null): string => (name ? `?name=${encodeURIComponent(name)}` : '');

/** Save the picture of a shared result as a file. */
export function downloadShareImage(code: string, name: string | null) {
  const link = document.createElement('a');
  link.href = shareImagePath(code, name);
  link.download = 'polititype-result.png';
  link.click();
}

export const sharedTitle = (name: string | null): string => (name ? `${name}’s result` : 'Shared result');
/** The title beside the mark on the map, where a long name would run under the panels or off a phone's screen. */
export const sharedMapLabel = (name: string | null): string => sharedTitle(name && name.length <= 20 ? name : null);
