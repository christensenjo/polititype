# SectionLabel

A section tag: sentence-case IBM Plex Mono, muted, with a short edge-coloured rule before it.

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

`--font-mono`, `--text-xs`, `--weight-medium`, `--tracking-tag`, `--muted`, `--line-strong`, `--space-*`.
