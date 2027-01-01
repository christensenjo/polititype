import type { Family, Layer } from '../data/types';

/** A stance on one axis, -2..2. `edited` means the visitor set it, so AI turns leave it alone. */
export interface Stance { score: number; core: boolean; quote?: string; rationale?: string; edited: boolean }
export type Stances = Record<string, Stance>;

export interface AxisNote { axis: string; label: string; you: number; them: number }
export interface Match {
  id: string; label: string; layer: Layer; family: Family;
  distance: number; affinity: number; agreements: AxisNote[]; differences: AxisNote[];
  core_match?: { total: number; hit: number; misses: string[] };
}
export interface Placement {
  scored_axes: number; total_axes: number; coverage: number;
  /** Radius of the rough area, in map units. */
  uncertainty_radius: number;
  /** Stance distance to every anchor, in the dataset's anchor order. */
  anchor_distances: number[];
  closest_ideologies: Match[]; closest_figures: Match[]; closest_groups: Match[];
  uncovered_axes: { key: string; label: string; group: string }[];
}

/**
 * `wrapUp` marks the site's wrap-up and `note` a site notice, such as cleared scores; each shows as its own message.
 * A guide message keeps its reaction in `content` and the question it asks next in `next`, shown under "Next:".
 */
export interface ChatMessage { role: 'user' | 'assistant'; content: string; next?: string; wrapUp?: boolean; note?: boolean }
/** A reset the guide proposed because the visitor asked. Nothing is cleared until the visitor confirms. */
export type ResetProposal = { scope: 'all' } | { scope: 'scores' } | { scope: 'axes'; axes: string[] };
/** The results at the last wrap-up, so a new one is offered only after a meaningful change. */
export interface WrapUpSnapshot { matches: string[]; scores: Record<string, number> }
export interface AxisScoreUpdate { axis_id: string; score: number; core: boolean; quote: string; rationale: string }
export interface ChatResult {
  reply: string;
  /** The question the guide asks next; null once the conversation is complete. */
  next_question: string | null;
  stances: Stances; writeup: string; placement: Placement;
  /** Every axis has a score. */
  complete: boolean;
  /** The conversation just ended with a wrap-up; the input closes until the visitor chooses to keep going. */
  finished: boolean;
  wrap_up: string | null;
  wrapped: WrapUpSnapshot | null;
  reset: ResetProposal | null;
}

export interface DemoTurn { user: string; reply: string; next: string; updates: AxisScoreUpdate[]; writeup: string }
export interface Demo { id: string; title: string; summary: string; turns: DemoTurn[] }

/** How a guide message and its next question go back to the server, as one message (`explore::NEXT_PREFIX`). */
const NEXT_PREFIX = '\n\nNext: ';

/** Server limits, mirrored here (the server enforces them). */
export const MAX_MESSAGE_CHARS = 2000;
/** Most messages (both sides) sent per turn. Older ones stay on screen; the profile carries what they said. */
export const RECENT_MESSAGES = 16;
/** Most messages a visitor may send in one conversation. */
export const MAX_VISITOR_MESSAGES = 100;

export const CONVERSATION_LIMIT_MESSAGE = `This conversation has reached this site’s limit of ${MAX_VISITOR_MESSAGES} messages from you. That’s a limit of Polititype, not a problem with your Anthropic credits. Score the remaining axes yourself under “Not yet covered” in your profile, or start over to keep talking.`;
const TOO_LARGE_MESSAGE = 'That was more than this site can take in one go. Try a shorter message or a shorter write-up. This is a limit of Polititype, not a problem with your Anthropic account.';
const REJECTED_MESSAGE = 'This site couldn’t accept that message. Try rephrasing it, or start over. This is a problem here, not with your Anthropic account.';
const SITE_ERROR_MESSAGE = 'Something went wrong on this site. Please try again in a moment. This is a problem here, not with your Anthropic account.';

/** Plain words for a failed request: the server's own message when it sent a code, otherwise one by status. */
function failureMessage(status: number, json: { code?: string; message?: string }): string {
  if (json.code && json.message) return json.message;
  if (status === 413) return TOO_LARGE_MESSAGE;
  if (status === 429 && json.message) return json.message;
  if (status === 422) return REJECTED_MESSAGE;
  if (status >= 500) return SITE_ERROR_MESSAGE;
  return json.message ?? 'Something went wrong. Please try again.';
}

/**
 * The messages sent to the server: the recent window, starting with a visitor message, with empty guide replies
 * dropped and long ones shortened so the server's limits always hold. The server applies the same window.
 */
export function recentMessages(messages: ChatMessage[]): ChatMessage[] {
  // A wrap-up follows the guide's reply; send the two as one guide message.
  const merged: ChatMessage[] = [];
  for (const m of messages) {
    const content = (m.next ? `${m.content.trim()}${NEXT_PREFIX}${m.next}` : m.content).trim();
    if (!content) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === 'assistant' && m.role === 'assistant') prev.content += `\n\n${content}`;
    else merged.push({ role: m.role, content });
  }
  const sendable = merged.map((m) => ({ ...m, content: m.content.slice(0, MAX_MESSAGE_CHARS) }));
  let start = Math.max(0, sendable.length - RECENT_MESSAGES);
  while (start < sendable.length - 1 && sendable[start].role !== 'user') start++;
  return sendable.slice(start);
}

/** A failed request. `code` names a key problem the page can act on, such as "invalid_key" or "no_credits". */
export class ExploreError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(message: string, status: number, code: string | null = null) { super(message); this.status = status; this.code = code; }
}

/** `key` is the visitor's own API key. It goes in a header, never the URL or body, and only to this site. */
async function post<T>(url: string, body: unknown, key?: string | null): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', ...(key ? { 'x-provider-key': key } : {}) },
      body: JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    throw new ExploreError('Your browser could not reach Polititype. Check your internet connection and try again.', 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ExploreError(failureMessage(res.status, json), res.status, json.code ?? null);
  return json as T;
}

export const placeStances = (stances: Stances) => post<Placement>('/api/explore/place', { stances });

/** One live turn. `messages` is the whole conversation; only its recent window is sent. */
export const chatTurn = (
  messages: ChatMessage[], stances: Stances, writeup: string, key: string | null,
  refining: boolean, wrapped: WrapUpSnapshot | null,
  /** After a scores reset, how many of the visitor's latest messages came after it: only those back new scores. */
  quotable: number | null,
) =>
  post<ChatResult>('/api/explore/chat', {
    messages: recentMessages(messages),
    visitor_messages: messages.filter((m) => m.role === 'user').length,
    stances,
    writeup: writeup.slice(0, MAX_MESSAGE_CHARS) || null,
    ...(refining ? { refining: true, wrapped } : {}),
    ...(quotable !== null ? { quotable } : {}),
  }, key);

/** Asks Anthropic, through this site, whether the key works. One Messages request of one token: a fraction of a cent on the visitor's account. */
export const verifyKey = (key: string) => post<{ ok: true }>('/api/explore/verify-key', {}, key);

/** Demo turns are applied in the browser with the server's rule: a visitor's own edits win. */
export function applyDemoUpdates(stances: Stances, updates: AxisScoreUpdate[]): Stances {
  const next = { ...stances };
  for (const u of updates) {
    if (next[u.axis_id]?.edited) continue;
    next[u.axis_id] = { score: u.score, core: u.core, quote: u.quote, rationale: u.rationale, edited: false };
  }
  return next;
}

/** "+1.5", "−2", "0": a -2..2 score as the rest of the app prints scores. */
export const formatScore = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(Number.isInteger(v) ? 0 : 1);

/**
 * How confident the guide can be about the visitor's placement, 0..1: the weighted share of axes scored.
 *
 *   confidence = Σ over scored axes (weight × evidence) / Σ over all axes (weight)
 *
 * Every axis weighs 1, and an axis the visitor called a top priority ("core") weighs 2, so pinning down what
 * matters most to them counts double. Evidence is 1 for a score backed by the visitor's own words (a quote) or set
 * by the visitor, and 0.5 otherwise. Unscored axes add their weight to the total only, so the share starts at 0
 * and reaches 1 once every axis has a backed score.
 */
export function confidence(stances: Stances, axes: readonly string[]): number {
  let earned = 0, total = 0;
  for (const axis of axes) {
    const s = stances[axis];
    const weight = s?.core ? 2 : 1;
    total += weight;
    if (s) earned += weight * (s.quote || s.edited ? 1 : 0.5);
  }
  return total ? earned / total : 0;
}
