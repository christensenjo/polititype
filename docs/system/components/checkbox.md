# Checkbox

A real `<input type="checkbox">` drawn as a square box, inside its label so the whole row is the hit area.

## Examples

```tsx
<Checkbox checked={layers.person} onChange={(on) => setLayers({ ...layers, person: on })}
  trailing={<Meta as="span"><Num>57</Num></Meta>}>
  <span className="layer-key"><LayerMarker layer="person" /></span>Politicians & pundits
</Checkbox>
<Checkbox size="sm" checked={joint} onChange={setJoint}>Joint embedding (overlays shape the map)</Checkbox>
```

## Variants

`md` (14px label, default) and `sm` (13px label). `trailing` pins content to the right edge (a count).

## States

Unchecked (edge border on enamel), hover (ink border), checked (ink fill, enamel tick), focus (square ink ring on the box), disabled (faint border, muted label).

## Props

`checked`, `onChange(checked: boolean)`, `children` (the label), `size`, `title`, `trailing`, `disabled`.

## Accessibility

Native checkbox semantics; the label wraps the input, so clicking the text toggles it. Rows are separated by padding, not margin, so there is no dead gap.

## Tokens

`--icon-md`, `--line-strong`, `--panel`, `--ink`, `--on-ink`, `--faint`, `--radius`, `--space-1`, `--space-2`.
