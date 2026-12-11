# Logo

The mark plus the lowercase wordmark "ideoscope", with an optional muted tagline.

## Examples

```tsx
<Logo tagline="a map of American political vocabulary" />
<LogoMark size={32} title="Ideoscope" />
```

## Status

The mark is a placeholder (sketch 1a, a magnifying glass whose handle is a thought bubble's trailing dots) while the final mark is chosen. The wordmark is final: Mona Sans, weight 620, width 115%, letter-spacing -0.025em.

## Swapping the mark

Replace the children of `LogoMark` in `src/components/Logo.tsx` (viewBox 0 0 64 64, `currentColor`). Then copy the same shapes into `public/favicon.svg`, which keeps its own light and dark colours through a `prefers-color-scheme` query.

## Props

Logo: `tagline`. LogoMark: `size` (px, default 22), `title` (when set, the mark is announced as an image).

## Tokens

`--font-display`, `--text-lg`, `--weight-wordmark`, `--stretch-wordmark`, `--tracking-wordmark`, `--ink`, `--muted`, `--text-md`.
