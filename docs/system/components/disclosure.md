# Disclosure

A summary line that shows and hides the content under it, drawn like a `<details>` summary: a small triangle marker and semibold text. Used for the MDS axis key on the map.

Built on: `@ui-sdk/react/collapsible` (Collapsible, CollapsibleTrigger, CollapsiblePanel), the WAI-ARIA disclosure pattern.

## Examples

```tsx
<Card elevation="pop" inset="sm" className="axis-key">
  <Disclosure summary="What the MDS axes mean" defaultOpen>
    {rows}
  </Disclosure>
</Card>
```

## States

Open (marker points down), closed (marker points right), focus (square ink ring on the summary). The marker turns over `--motion-micro`, and not at all under reduced motion.

## Props

`summary` (the always-visible line), `defaultOpen`, `children` (the panel).

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the summary, then into the open panel |
| Enter, Space | Opens or closes the panel; focus stays on the summary |

Closing the panel while focus is inside it moves focus back to the summary.

## Accessibility

The summary is a button with `aria-expanded` and `aria-controls` pointing at the panel while it is mounted. The panel unmounts when closed.

## Tokens

`--space-1-5`, `--space-2`, `--weight-semibold`, `--radius`, `--motion-micro`.
