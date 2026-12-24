# Card

An enamel panel with a hairline edge.

## Examples

```tsx
<Card as="article" className="gcard" selected={on}>…</Card>
<Card elevation="pop" inset="sm" className="dim-legend">…</Card>
<Card elevation="pop" inset="sm" className="axis-key"><Disclosure summary="What the MDS axes mean" defaultOpen>…</Disclosure></Card>
```

## Variants

- No colour option. A card gets colour only from data inside it: a family badge (Glossary) or the locator bar (Electorate), which shows the group's slice of the stacked bar in its family colour. A coloured rule on every card is decoration, so the old `accent` prop was removed.
- `elevation`: `flat` (default) or `pop` (floats over the map with `--shadow-pop`).
- `inset`: `md` (16px, default) or `sm` (8 by 12, for map overlays).
- `selected`: 2px ink outline.

## Props

`as`, `elevation`, `inset`, `selected`, `className` (placement only), plus native attributes.

## Tokens

`--panel`, `--line`, `--radius`, `--space-4`, `--shadow-pop`, `--ink`.
