# Text, Meta and Num

Text primitives. `Text` sets size and tone from the type scale. `Meta` is small muted text for captions, footnotes and counts. `Num` sets a number in IBM Plex Mono with tabular figures.

## Examples

```tsx
<Text size="sm"><b>{b.label}</b> shares <Num>{hit}/{total}</Num> of <b>{a.label}</b>’s defining tenets.</Text>
<Meta>Furthest: Marxist-Leninist (2%), Fascist (2%)</Meta>
<Meta as="span"><Num>seed {seed}</Num></Meta>
```

## Props

Text: `as` (default `p`), `size` (`2xs` to `lg`, default `base`), `tone` (`default` or `muted`), `className`, `title`.
Meta: `as` (default `p`), `className`, `title`. Always `sm` and muted.
Num: `children`, `className`.

## Usage

- Every number, count, seed, score and percentage goes in `Num`.
- Use `Meta` instead of ad hoc small grey paragraphs.

## Tokens

`--text-*`, `--muted`, `--leading-normal`, `--leading-snug`, `--font-mono`.
