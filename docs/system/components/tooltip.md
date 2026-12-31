# TooltipSurface

The floating readout beside the pointer, or beside a map point that has keyboard focus.

Built on: `@ui-sdk/react/tooltip` (Tooltip, TooltipContent), controlled open and anchored to a point, with no trigger part.

## Examples

```tsx
<TooltipSurface x={hover.x} y={hover.y} onDismiss={() => setHover(null)}>
  <div className="tt-title">{e.label}</div>
  <div className="tt-sub">Closest: …</div>
</TooltipSurface>
```

## Props

`x`, `y` (viewport coordinates of the pointer or point), `onDismiss` (Escape was pressed), `children`. Render it while the readout should show; unmount it to hide it.

## Placement

UI SDK places it 14px below and 14px right of (x, y), in the top layer, and flips it away from the viewport edges with 8px to spare.

## Keyboard

| Key | What happens |
|---|---|
| Tab onto a map point | Shows the readout for that point |
| Escape | Dismisses the readout through `onDismiss` |

## Usage

Text only. It has `pointer-events: none`, so nothing inside it can be clicked. Everything it shows is also in the profile panel once a point is selected. Only Escape closes it from inside; when it shows is up to the caller.

## Accessibility

`role="tooltip"`.

## Tokens

`--panel`, `--line`, `--ink`, `--shadow-pop`, `--radius`, `--size-tooltip`, `--text-md`.

# Hint

A short hint on hover or keyboard focus of one trigger element, such as a button or a list row. It opens after 150 ms, much sooner than a native `title`.

Built on: `@ui-sdk/react/tooltip` (Tooltip, TooltipTrigger, TooltipContent). The trigger is the child element, through TooltipTrigger's `render`.

## Examples

```tsx
<Hint toggleable tip="Larger ringed dots are defining tenets.">
  <Button variant="ghost" size="sm" icon="info" label="About the stance profile" />
</Hint>
<Hint tip={<PoleTip d={d} />}>
  <Button variant="row" onClick={open}>…</Button>
</Hint>
```

## Props

`tip` (the content), `toggleable` (a press opens and closes it, so touch screens can show it; for info buttons whose only job is the hint), `children` (one element, the trigger).

## Usage

Text only. Put anything a reader needs elsewhere too, since touch screens never hover. Opens above the trigger and flips away from the viewport edges.

## Accessibility

`role="tooltip"`, linked to the trigger with `aria-describedby`. Escape closes it.
