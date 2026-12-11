# SegmentedControl and TabBar

One choice from a short set, drawn as an enamel segment raised on a brushed track. `TabBar` uses the same look for the header navigation.

## Examples

```tsx
<SegmentedControl<Method> label="Projection method" value={method} onChange={setMethod}
  options={[{ value: 'umap', label: 'UMAP' }, { value: 'tsne', label: 't-SNE' }, { value: 'mds', label: 'MDS' }]} />
<SegmentedControl<2 | 3> label="Dimensions" value={dims} onChange={setDims}
  options={[{ value: 2, label: '2D', ariaLabel: 'Two dimensions' }, { value: 3, label: '3D', ariaLabel: 'Three dimensions' }]} />
<TabBar tabs={TABS} value={tab} onChange={selectTab} label="Sections" panelId={(t) => `panel-${t}`} />
```

## Variants

Sizes `md` (default) and `sm`. `TabBar` items size to their label instead of filling the track; at 700px and below they fill the width.

## States

Rest (muted text), hover (ink text), selected (enamel fill, ink text, `--shadow-raise`), focus (inset square ring). Weight does not change on selection, so nothing shifts.

## Props

SegmentedControl: `options: { value, label, ariaLabel? }[]`, `value`, `onChange(value)`, `label` (group name, required), `size`.
TabBar: `tabs: { value, label }[]`, `value`, `onChange`, `label`, `panelId(value)` returning the id of the panel each tab controls.

## Usage

- Two to four options that all fit on one line. More than that is a Select.
- Short visual labels ("2D") get an `ariaLabel`.

## Accessibility

SegmentedControl is a `radiogroup` of `radio` buttons; TabBar is a `tablist` of `tab` buttons with `aria-selected` and `aria-controls`, and each panel has `role="tabpanel"`. Both have one tab stop on the selected item; arrow keys, Home and End move and select.

## Tokens

`--chip`, `--line`, `--panel`, `--ink`, `--muted`, `--shadow-raise`, `--control-h-md`, `--control-h-sm`, `--space-0-5`, `--radius`.
