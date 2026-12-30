import type { Family, Layer } from '../data/types';

/** A stance on one axis, -2..2. `edited` means the visitor set it, so AI turns leave it alone. */
export interface Stance { score: number; core: boolean; quote?: string; rationale?: string; edited: boolean }
export type Stances = Record<string, Stance>;

export interface AxisNote { axis: string; label: string; you: number; them: number }
export interface Match {
  id: string; label: string; layer: Layer; family: Family; international: boolean;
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

export interface ChatMessage { role: 'user' | 'assistant'; content: string }
export interface AxisScoreUpdate { axis_id: string; score: number; core: boolean; quote: string; rationale: string }
export interface ChatResult {
  reply: string; stances: Stances; writeup: string; suggested_prompts: string[]; placement: Placement;
}

export interface DemoTurn { user: string; reply: string; updates: AxisScoreUpdate[]; writeup: string; suggested_prompts: string[] }
export interface Demo { id: string; title: string; summary: string; turns: DemoTurn[] }

/** Server limits, mirrored for the input's counter (the server enforces them). */
export const MAX_MESSAGE_CHARS = 2000;
export const MAX_MESSAGES = 24;

export class ExploreError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ExploreError(json.reason ?? json.message ?? 'Something went wrong. Please try again.', res.status);
  return json as T;
}

export const placeStances = (stances: Stances) => post<Placement>('/api/explore/place', { stances });

export const chatTurn = (messages: ChatMessage[], stances: Stances, writeup: string) =>
  post<ChatResult>('/api/explore/chat', { messages, stances, writeup: writeup || null });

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
