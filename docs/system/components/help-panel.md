# HelpPanel

A small "?" button with a caption that shows and hides an explainer inline, directly under it. Closed by default. The panel takes its own space in the page flow and pushes what follows down, so it never covers other content at any width. Used under the Projection controls to explain what the MDS axes mean.

Built on: `@ui-sdk/react/collapsible` (Collapsible, CollapsibleTrigger, CollapsiblePanel), the WAI-ARIA disclosure pattern, plus Escape to close.

## Examples

```tsx
<HelpPanel label="What the MDS axes mean" caption="What the axes mean">
  <AxisKey axes={axes} />
</HelpPanel>
```

## States

Closed (the "?" button and caption), open (the panel under them, on `--raised` with a hairline edge; the trigger carries `data-open`), focus (square ink ring on the trigger).

## Props

`label` (the trigger's accessible name, also the panel region's name), `caption` (optional visible text beside the "?"; hidden from screen readers, which hear `label`), `children` (the panel).

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the "?", then into the open panel |
| Enter, Space | Opens or closes the panel; focus stays on the "?" |
| Escape | With focus on the "?" or inside the panel, closes it and puts focus on the "?" |

## Accessibility

The "?" is a button with `aria-label`, `aria-expanded` and `aria-controls` pointing at the panel while it is mounted. The panel is a region named by `label` and unmounts when closed.

## Tokens

`--raised`, `--line`, `--muted`, `--radius`, `--space-2`, `--space-3`, `--text-sm`, `--leading-snug`, `--weight-medium`, `--font-mono`, `--border-hairline`.
