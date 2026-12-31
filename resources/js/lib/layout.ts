/**
 * EXPLORE_LAYOUT: how Explore arranges its panels over the full-bleed map, which shows the visitor's rough area in
 * the part the panels leave uncovered on the right.
 * - guided: one wide panel with a Guided / Manual switch. Guided is the conversation, then the results once every
 *   axis has a score; Manual is the axis sliders with the results, and needs no API key.
 * - columns: scores and write-up on the far left, the conversation beside them.
 */
export type ExploreLayout = 'guided' | 'columns';
export const EXPLORE_LAYOUT: ExploreLayout = 'guided';
