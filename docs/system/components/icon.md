# Icon and LayerMarker

`Icon` draws a stroke icon on a 16px grid in `currentColor`. `LayerMarker` draws a key for a map layer, shaped the way that layer draws on the map.

## Examples

```tsx
<Icon name="recenter" />
<Button size="sm" icon="reseed">Re-seed</Button>
<LayerMarker layer="descriptor" />
```

## Variants

Icon names: `search`, `reseed`, `recenter`, `swap`, `pause`, `rotate`, `chevron-down`, `chevron-left`, `chevron-right`, `arrow-left`, `arrow-right`, `focus`, `check`, `close`, `arrows-h`, `eye`, `external`, `share`, `download`, `sidebar`, `panel-right`, `sun`, `moon`, `info`. Sizes `sm` 12, `md` 14, `lg` 16.
Layer markers: `ideology` (filled circle), `descriptor` (dashed ring), `person` (small dot), `policy` (diamond), `group` (translucent ring).

## Props

Icon: `name`, `size`, `label` (when set, the icon is announced as an image with that name; otherwise it is decorative and `aria-hidden`). LayerMarker: `layer`.

## Usage

- Add an icon by adding one entry to `PATHS` in `Icon.tsx`. Keep a 1.5 stroke and square caps.
- Never use a text glyph or emoji as an icon; `rule/ban-glyph-icon` fails it.

## Tokens

`--icon-sm`, `--icon-md`, `--icon-lg`.
