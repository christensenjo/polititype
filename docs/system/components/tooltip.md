# TooltipSurface

The floating readout that follows the pointer over the map.

## Examples

```tsx
<TooltipSurface x={hover.x + 14} y={hover.y + 14}>
  <div className="tt-title">{e.label}</div>
  <div className="tt-sub">Closest: …</div>
</TooltipSurface>
```

## Props

`x`, `y` (viewport coordinates), `children`.

## Usage

Text only. It has `pointer-events: none`, so nothing inside it can be clicked. Everything it shows is also in the profile panel once a point is selected. Keyboard users get the same readout when a map point takes focus.

## Accessibility

`role="tooltip"`.

## Tokens

`--panel`, `--line`, `--shadow-pop`, `--radius`, `--size-tooltip`, `--text-md`.
