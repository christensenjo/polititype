# SectionLabel

A section heading in sentence case. Its look is one app-wide choice: `HEADINGS` in `Text.tsx` sets `data-headings` on the app root, and the same choice styles the sidebar's group and section titles.

| `HEADINGS` | Look |
|---|---|
| `muted` | Small muted IBM Plex Mono label, no rule |
| `divider` (current) | Semibold ink heading under a hairline rule |
| `group` | Small muted sans label, groups set apart by space |
| `minimal` | Body-size semibold heading; sidebar groups sit on enamel cards |

## Examples

```tsx
<SectionLabel as="h2">Layers</SectionLabel>
<SectionLabel>Closest ideologies</SectionLabel>
```

## Props

`as` (heading element, default `h3`), `children`, `className`.

## Usage

- Write the label in sentence case. Do not uppercase it with CSS or in the string; `rule/ban-uppercase` fails both.
- Pick the heading level that fits the outline of the panel.

## Accessibility

Renders a real heading, so screen reader users can jump between sections.

## Tokens

`--font-mono`, `--font-sans`, `--text-xs`, `--text-sm`, `--text-base`, `--text-md`, `--weight-medium`, `--weight-semibold`, `--tracking-tag`, `--ink`, `--muted`, `--line`, `--raised`, `--radius-panel`, `--space-*`.
