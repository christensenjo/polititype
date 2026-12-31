/**
 * App-wide layout choices, each switched here in one place.
 *
 * BRAND: where the logo sits.
 * - header: at the left of the floating page header on every page. On the map the sidebar starts below the header,
 *   so the header sits in the same place on every page.
 * - sidebar: at the top of the map's sidebar. Pages without a sidebar show it in a small floating panel at the top
 *   left, as wide as the sidebar, so the page header sits in the same place on every page.
 *
 * EXPLORE_LAYOUT: how Explore arranges its panels over the full-bleed map.
 * - columns: scores and write-up on the far left, the conversation beside them, the map in the rest.
 * - guided: one panel that switches between the guided conversation and setting the axes by hand, the placement
 *   and write-up in a second panel on the right, the map between them.
 */
export type Brand = 'header' | 'sidebar';
export const BRAND: Brand = 'header';

export type ExploreLayout = 'columns' | 'guided';
export const EXPLORE_LAYOUT: ExploreLayout = 'columns';
