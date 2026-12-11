# Badge and Dot

`Badge` is a small rectangular tag. `Dot` is a round data mark (legend dot, compare swatch), the only round element in the UI because it is data.

## Examples

```tsx
<Badge dot={FAMILY_COLOR[e.family]}>Center-left</Badge>
<Badge tone="warn" title="Mostly used by opponents">Often pejorative</Badge>
<Badge dashed>Low confidence</Badge>
<Badge tone="ok"><Num>2/2</Num> core</Badge>
<Dot color="var(--a)" size="lg" />
```

## Variants

Badge tones: `default` (edge border, muted text), `warn`, `ok`. `dashed` marks low confidence. `dot` draws a family colour mark before the text, so the family colour is data and the badge stays neutral.
Dot sizes: `sm` 8, `md` 10, `lg` 12.

## Props

Badge: `tone`, `dashed`, `dot`, `title`, `children`. Dot: `color`, `size`.

## Accessibility

Status is never colour alone: warn and ok badges carry words. Dots are `aria-hidden`; the label beside them carries the meaning.

## Tokens

`--line-strong`, `--muted`, `--warn`, `--ok`, `--radius`, `--radius-mark`, `--mark-sm`, `--mark-md`, `--mark-lg`, `--text-xs`.
