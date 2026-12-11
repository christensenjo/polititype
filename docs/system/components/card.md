# Card

An enamel panel with a hairline edge.

## Examples

```tsx
<Card as="article" className="gcard" accent={FAMILY_COLOR[e.family]} selected={on}>…</Card>
<Card elevation="pop" inset="sm" className="dim-legend">…</Card>
<Card elevation="pop" inset="sm" className="axis-key"><Disclosure summary="What the MDS axes mean" defaultOpen>…</Disclosure></Card>
```

## Variants

- `accent`: a 4px data-colour rule on top (a family colour).
- `elevation`: `flat` (default) or `pop` (floats over the map with `--shadow-pop`).
- `inset`: `md` (16px, default) or `sm` (8 by 12, for map overlays).
- `selected`: 2px ink outline.

## Props

`as`, `accent`, `elevation`, `inset`, `selected`, `className` (placement only), plus native attributes.

## Tokens

`--panel`, `--line`, `--radius`, `--space-4`, `--accent-rule`, `--shadow-pop`, `--ink`.
