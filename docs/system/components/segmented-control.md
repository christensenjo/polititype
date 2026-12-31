# SegmentedControl

One choice from a short set, drawn as an enamel segment raised on a brushed track. Page links look like segments but are links: see [PageNav](page-nav.md).

Built on: `@ui-sdk/react/segmented-control` (SegmentedControl, SegmentedControlItem), a radio group.

## Examples

```tsx
<SegmentedControl<Method> label="Projection method" value={method} onChange={setMethod}
  options={[{ value: 'umap', label: 'UMAP' }, { value: 'tsne', label: 't-SNE' }, { value: 'mds', label: 'MDS' }]} />
<SegmentedControl<2 | 3> label="Dimensions" value={dims} onChange={setDims}
  options={[{ value: 2, label: '2D', ariaLabel: 'Two dimensions' }, { value: 3, label: '3D', ariaLabel: 'Three dimensions' }]} />
```

## Variants

Sizes `md` (default) and `sm`.

## States

Rest (muted text), hover (ink text), selected (`data-checked`: `--thumb` fill, ink text, `--shadow-raise`, an even one-pixel edge on all four sides so the gap around the segment reads the same top and bottom), focus (inset square ring). Weight does not change on selection, so nothing shifts.

## Props

SegmentedControl: `options: { value, label, ariaLabel? }[]`, `value`, `onChange(value)`, `label` (group name, required), `size`. UI SDK values are strings; number values are matched back to their option.

## Usage

- Two to four options that all fit on one line. More than that is a Select.
- Short visual labels ("2D") get an `ariaLabel`.

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves into the group, onto the checked item |
| Arrow keys | Move to the next or previous item and check it, wrapping at the ends |
| Space | Checks the focused item |

## Accessibility

SegmentedControl is a `radiogroup` of `radio` buttons with `aria-checked`, plus hidden native radios for forms. It has one tab stop.

## Tokens

`--chip`, `--line`, `--thumb`, `--line-strong`, `--ink`, `--muted`, `--shadow-raise`, `--control-h-md`, `--control-h-sm`, `--space-0-5`, `--radius`.
