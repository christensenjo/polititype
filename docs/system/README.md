# Polititype design system

Polititype looks like a sterile lab instrument: light steel, enamel panels, graphite ink, hairline rules and square corners. The brand itself has no hue. Every colour on screen belongs to the data, so no party red or blue is ever used for chrome.

- Tokens: `resources/css/tokens.css` (the only place visual values live)
- Primitives: `resources/js/components/ui/` (import from `./ui`), styles in `resources/js/components/ui/ui.css`
- Registry: `resources/js/components/ui/registry.json` (every canonical component, its source, status and what it replaced)
- Component docs: `docs/system/components/`
- Check: `npm run check:ds` (`scripts/check-system.mjs`, config in `scripts/check-system.config.json`)

## Colour roles

Tokens come in two layers. Primitives (`--steel-*`, `--gunmetal-*`, `--hue-*`, `--white-*`, `--shade-*`) hold raw values and are read only by semantic tokens. Everything else reads semantic tokens. Dark mode follows `prefers-color-scheme` and swaps which primitive each semantic token points to.

| Token | Light | Dark | Job |
|---|---|---|---|
| `--bg` | bench `#eceef1` | `#121417` | App background, map stage |
| `--panel` | enamel `#fafbfc` | `#1a1d22` | Header, sidebars, cards, popovers |
| `--raised` | `#f3f4f6` | `#20242a` | Controls at rest, input wells |
| `--chip` | brushed `#e2e5e9` | `#272c33` | Tracks, row hover, subtle fills |
| `--line` | hairline `#d3d7dd` | `#30353d` | Resting borders and rules |
| `--line-strong` | edge `#aab1ba` | `#4a525c` | Control borders |
| `--ink` | graphite `#171b21` | `#e7eaee` | Text, active states, links, measure and similarity lines, focus ring, selection ring |
| `--muted` | `#5b636e` | `#99a1ac` | Secondary text, icons |
| `--faint` | `#bcc2c9` | `#454b54` | Grid dots, disabled, "no stance" |
| `--on-ink` | `#fafbfc` | `#121417` | Text on an ink fill (primary button, checked box) |

Data colours, unchanged and never used for chrome: `--fam-*` (nine ideological families), `--div-*` (the colour-by-axis diverging scale, read by `MapView` at runtime), `--a` and `--b` (compare entities). Status: `--warn` (often pejorative) and `--ok` (full defining-tenet match) appear only in badges. `--on-color` is text on a saturated data fill.

Active and selected states use ink: the selected segment is an enamel tab raised on a brushed track, the primary button is an ink fill, a checked box is ink.

## Type

Mona Sans for UI and display (variable, width axis). IBM Plex Mono for every number, scale label, count, seed, score and section tag. Both are self-hosted (`resources/css/fonts.css`, files in `public/fonts`, preloaded in `resources/views/app.html`), latin and latin-ext only. Plex Mono is loaded at 400 and 500 only, so mono text never asks for 600 or bolder.

Type tokens are in rem, so every size follows the visitor's browser font size; the pixel sizes below are at the default 16px. Nothing is set below 0.75rem (12px). The 12px steps are for short badges, credits, table headers and chart annotations only; a note of a sentence or more is `--text-sm` at least, and `--text-base` where it reads as body text. Fields are at least `--text-input` (16px) on touch screens, or the browser zooms in when they take focus. `npm run check:ds` enforces all three (`rule/type-floor`).

| Token | Size | Use |
|---|---|---|
| `--text-2xs` | 0.75rem (12) | Ruler ticks, chart axes, map axis labels |
| `--text-xs` | 0.75rem (12) | Section tags, badges, table headers, credits |
| `--text-sm` | 0.875rem (14) | Meta text, notes, small buttons |
| `--text-md` | 0.9375rem (15) | Controls, rows, tooltips |
| `--text-base` | 1rem (16) | Body |
| `--text-lg` | 1.125rem (18) | Wordmark, card titles, lede |
| `--text-xl` | 1.625rem (26) | Page and panel titles (display width 112%) |
| `--text-display` | 2.5rem (40) | The compare score |
| `--text-input` | 1rem (16) | The least a field's text can be on a touch screen |

Map labels are set in `MapView.tsx` in px at the default root size (`LABEL_PX`: ideologies 13, every other layer 12) and scaled by the root font size, so they follow the browser setting too. In 3D a label shrinks with depth, never below 12px.

Wordmark: Mona Sans, weight 620 (`--weight-wordmark`), `font-stretch: 115%`, letter-spacing -0.025em, lowercase. Line heights: `--leading-tight` 1.2, `snug` 1.45, `normal` 1.5, `relaxed` 1.6, `loose` 1.8. Reading columns have a measure: `--measure-lede` 70ch, `--measure-prose` 76ch.

## Spacing, size and radius

Spacing scale: `--space-0-5` 2, `--space-1` 4, `--space-1-5` 6, `--space-2` 8, `--space-2-5` 10, `--space-3` 12, `--space-4` 16, `--space-5` 20, `--space-6` 24, `--space-8` 32 (px).

Control heights: `--control-h-sm` 26 and `--control-h-md` 32, shared by Button, Select, SearchInput and SegmentedControl so they line up side by side. They are minimum heights: a control grows with its text when the visitor picks a larger browser font size. Layout sizes (`--size-*`) name the few fixed widths the map layout needs.

Radius is 0 on every UI element: buttons, inputs, panels, cards, badges, tooltips, segmented controls, bars and checkboxes. It is one token, `--radius`, so it can change later. Data marks (map dots, legend dots, compare swatches) stay round through `--radius-mark` and the `Dot` primitive.

Depth: hairline borders on resting surfaces, `--shadow-bevel` (one-pixel top light) on controls and the header, `--shadow-raise` (an even inset edge, no drop shadow) on the selected segment, `--shadow-pop` on floating surfaces (tooltip, map legends).

## Focus

Every control shows a 2px ink outline, offset 2px, square, on `:focus-visible` (`--focus`, `--focus-width`, `--focus-offset`). Segments draw it inset so the track does not clip it.

## Behavior layer: UI SDK

Interactive primitives get their behavior and ARIA from [UI SDK](https://ui-sdk.dev) (`@ui-sdk/react` and `@ui-sdk/core`, 0.1.0-beta.25, Apache-2.0): focus, keyboard navigation, selection, popups, dismissal, typeahead and roles. UI SDK parts render unstyled, so every pixel still comes from `ui.css` and the tokens. Parts expose state as `data-*` attributes (`data-checked`, `data-selected`, `data-open`, `data-highlighted`, `data-disabled`) and `ui.css` styles those.

| Primitive | UI SDK |
|---|---|
| Button | `button` (press, disabled, pending) |
| Sidebar (sheet on phones), SidebarSection | `dialog`, `collapsible` |
| SegmentedControl | `segmented-control` (radio group) |
| Checkbox | `checkbox` |
| Select | `select` (combobox trigger, listbox popup) |
| SearchInput | `input` |
| TextArea | `textarea` (native textarea, auto-resize, Enter-to-submit) |
| KeyInput | `password-input` (native input hidden like a password, show toggle with aria-pressed) |
| ScoreSlider | `slider` (native range input in the thumb) |
| TooltipSurface | `tooltip` (anchored to a point) |
| HelpDialog | `dialog` (modal, backdrop, focus trap, Escape and backdrop dismissal, focus return) |

`@ui-sdk/core/layer.css` is imported first in `resources/css/app.css`. It declares the `ui-sdk` cascade layer, so any unlayered rule here wins over it; it only hides closed content and the hidden native inputs form controls carry. Popups (Select's list, the tooltip) render in the browser's top layer, in place, without a portal, so they set their own font and colour instead of inheriting them.

The map points are the one keyboard pattern not on UI SDK: they are SVG, and UI SDK's roving focus and tabbable checks work on HTML elements and step in DOM order, which on the map is paint order. MapView keeps its own listbox with one tab stop.

Each component doc names what it is built on and has a keyboard table.

## Iconography

Icons are SVG strokes on a 16px grid in `currentColor` (`Icon`). Each map layer has a `LayerMarker` drawn the way the layer draws on the map: filled circle (ideology), dashed ring (descriptor), small dot (person), diamond (policy), translucent ring (electorate group). The logo mark is in `resources/js/components/Logo.tsx`; `public/favicon.svg` copies it.

## Bans

Each ban is a rule in `scripts/check-system.config.json` and fails `npm run check:ds`.

- `rule/ban-uppercase`: no uppercase labels and no `text-transform` to uppercase. Section labels are sentence-case mono tags ("Layers", "Projection"). Acronyms such as UMAP, MDS, DSA, MAHA, Pew and 2D/3D are fine.
- `rule/ban-glyph-icon`: no emoji or text glyphs used as icons. Use `Icon` or `LayerMarker`. Typographic quotes and arrows inside prose are fine.
- `rule/ban-gradient`: no gradients. The one exemption is the data colour scale legend, `.dl-bar`, scoped to that selector's line.
- `rule/ban-exclamation`: no exclamation marks in UI copy.

## Voice

Plain, exact and calm, like an instrument readout. Sentence case everywhere. Numbers are set in mono and carry their unit ("0.2 map units", "seed 7"). Say what a measure is and is not ("Affinity is not a label or membership claim"). No exclamation marks, no hype, no party framing in chrome.
