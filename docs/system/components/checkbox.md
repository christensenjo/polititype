# Checkbox

A square box inside its label, so the whole row is the hit area.

Built on: `@ui-sdk/react/checkbox` (Checkbox): a button with `role="checkbox"` and `aria-checked`, plus a hidden native input for forms.

## Examples

```tsx
<Checkbox checked={layers['us-officeholder']} onChange={(on) => setLayers({ ...layers, 'us-officeholder': on })}
  trailing={<Meta as="span"><Num>40</Num></Meta>}>
  <span className="layer-key"><LayerMarker layer="us-officeholder" /></span>US officeholders
</Checkbox>
<Checkbox size="sm" checked={joint} onChange={setJoint}>Joint embedding (overlays shape the map)</Checkbox>
```

## Variants

`md` (14px label, default) and `sm` (13px label). `trailing` pins content to the right edge (a count).

## States

Unchecked (edge border on enamel), hover (ink border), checked (`data-checked`: ink fill, enamel tick), focus (square ink ring on the box), disabled (`data-disabled`: faint border, muted label).

## Props

`checked`, `onChange(checked: boolean)`, `children` (the label), `size`, `title`, `trailing`, `disabled`.

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the box |
| Space | Toggles it |

## Accessibility

The box is a `checkbox` with `aria-checked`, named by the label that wraps it; clicking the text toggles it. Rows are separated by padding, not margin, so there is no dead gap.

## Tokens

`--icon-md`, `--line-strong`, `--panel`, `--ink`, `--on-ink`, `--faint`, `--radius`, `--space-1`, `--space-2`.
