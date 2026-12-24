# SegmentedControl and TabBar

One choice from a short set, drawn as an enamel segment raised on a brushed track. `TabBar` uses the same look for the header navigation.

Built on: SegmentedControl uses `@ui-sdk/react/segmented-control` (SegmentedControl, SegmentedControlItem), a radio group. TabBar uses `@ui-sdk/react/tabs` (Tabs, TabsList, TabsTab, TabsPanel), the WAI-ARIA tabs pattern.

## Examples

```tsx
<SegmentedControl<Method> label="Projection method" value={method} onChange={setMethod}
  options={[{ value: 'umap', label: 'UMAP' }, { value: 'tsne', label: 't-SNE' }, { value: 'mds', label: 'MDS' }]} />
<SegmentedControl<2 | 3> label="Dimensions" value={dims} onChange={setDims}
  options={[{ value: 2, label: '2D', ariaLabel: 'Two dimensions' }, { value: 3, label: '3D', ariaLabel: 'Three dimensions' }]} />

<Tabs className="app" value={tab} onChange={selectTab}>
  <TabBar tabs={TABS} label="Sections" />
  <TabPanel value="map" render={<main className="map-layout" />}>…</TabPanel>
  <TabPanel value="compare" render={<main className="page" />}>…</TabPanel>
</Tabs>
```

## Variants

Sizes `md` (default) and `sm`. `TabBar` items size to their label instead of filling the track; at 700px and below they fill the width.

## States

Rest (muted text), hover (ink text), selected (`data-checked` or `data-selected`: `--thumb` fill, ink text, `--shadow-raise`, an even one-pixel edge on all four sides so the gap around the segment reads the same top and bottom), focus (inset square ring). Weight does not change on selection, so nothing shifts.

## Props

SegmentedControl: `options: { value, label, ariaLabel? }[]`, `value`, `onChange(value)`, `label` (group name, required), `size`. UI SDK values are strings; number values are matched back to their option.

Tabs: `value`, `onChange(value)`, `className`, `children`. It renders one `div`, so it can be the layout element around the bar and the panels.
TabBar: `tabs: { value, label }[]`, `label`. Reads the value from the surrounding `Tabs`.
TabPanel: `value`, `render` (the page's own layout element, such as `<main className="page" />`), `children`. It has no look and mounts only while its tab is selected.

## Usage

- Two to four options that all fit on one line. More than that is a Select.
- Short visual labels ("2D") get an `ariaLabel`.

## Keyboard

SegmentedControl:

| Key | What happens |
|---|---|
| Tab | Moves into the group, onto the checked item |
| Arrow keys | Move to the next or previous item and check it, wrapping at the ends |
| Space | Checks the focused item |

TabBar:

| Key | What happens |
|---|---|
| Tab | Moves to the selected tab, then into its panel |
| Left, Right | Move to the previous or next tab and select it, wrapping at the ends |
| Home, End | Move to the first or last tab and select it |

## Accessibility

SegmentedControl is a `radiogroup` of `radio` buttons with `aria-checked`, plus hidden native radios for forms. TabBar is a `tablist` of `tab` buttons with `aria-selected` and `aria-controls` pointing at the panel in the page; each panel has `role="tabpanel"` and `aria-labelledby` its tab. Both have one tab stop.

## Tokens

`--chip`, `--line`, `--thumb`, `--line-strong`, `--ink`, `--muted`, `--shadow-raise`, `--control-h-md`, `--control-h-sm`, `--space-0-5`, `--radius`.
