# Logo

The mark plus the lowercase wordmark "polititype", with an optional muted tagline.

## Examples

```tsx
<Logo tagline="a map of American political vocabulary" />
<LogoMark size={32} title="Polititype" />
```

## Status

The mark is "J2": a stout column whose base trails off into a two-square thought bubble, civic institutions examined as ideas. Source files, app icons and usage rules are in `brand/`. The wordmark is final: Mona Sans, weight 620, width 115%, letter-spacing -0.025em.

## Swapping the mark

Replace the children of `LogoMark` in `resources/js/components/Logo.tsx` (viewBox 0 0 64 64, `currentColor`). Then copy the same shapes into `public/favicon.svg`, which keeps its own light and dark colours through a `prefers-color-scheme` query.

## Props

Logo: `tagline`. LogoMark: `size` (px, default 28; the header sizes it with `--logo-mark`), `title` (when set, the mark is announced as an image).

## Tokens

`--font-display`, `--text-lg`, `--weight-wordmark`, `--stretch-wordmark`, `--tracking-wordmark`, `--ink`, `--muted`, `--text-md`, `--logo-mark`.
