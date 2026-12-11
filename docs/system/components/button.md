# Button

A pressable control. Renders a native `<button type="button">`.

## Examples

```tsx
<Button onClick={onCompare}>Compare with…</Button>
<Button size="sm" icon="reseed" disabled={method === 'mds'} onClick={reseed}>Re-seed</Button>
<Button variant="ghost" icon="swap" label="Swap A and B" onClick={swap} />
<Button variant="link" onClick={() => showOnMap(id)}>Who is actually “neoliberal”?</Button>
<Button variant="row" className="rank-row" onClick={() => onSelect(a.id)}>…</Button>
```

## Variants

- `default`: steel control, edge border, top bevel.
- `primary`: ink fill with `--on-ink` text. One per view at most.
- `ghost`: no fill or border until hover. Icon buttons in toolbars.
- `link`: underlined ink text inside prose and lists.
- `row`: a whole list row as one press target, no chrome, full width, brushed on hover. Lay out its children with a `className` that sets only grid or flex placement.

Sizes: `md` (32px, default) and `sm` (26px).

## States

Rest, hover (`@media (hover: hover)` only, skipped when disabled), pressed (`:active`, brushed fill), focus (square ink ring), disabled (faint text, hairline border, no bevel, `not-allowed`). Hover never removes the focus ring.

Pending: not built yet, because nothing in the app waits on a request. When it is needed, keep the idle label, put a spinner inside the same box, set `aria-busy` and `aria-disabled` and return early from `onClick`. Never swap the label.

## Props

| Prop | Type | Default | |
|---|---|---|---|
| `variant` | `'default' \| 'primary' \| 'ghost' \| 'link' \| 'row'` | `'default'` | |
| `size` | `'sm' \| 'md'` | `'md'` | |
| `icon` | `IconName` | | Leading icon |
| `label` | `string` | | Accessible name; required for icon-only buttons |
| `type` | button type | `'button'` | |
| ...rest | native button props | | `onClick`, `disabled`, `title` |

## Usage

- Use for actions. Use an `<a href>` for navigation.
- Do not style a Button with a className that sets padding, background, radius or shadow; add a variant instead.

## Accessibility

Native button: Enter and Space work, disabled removes it from the tab order. Icon-only buttons must pass `label`.

## Tokens

`--control-h-sm`, `--control-h-md`, `--raised`, `--panel`, `--chip`, `--line-strong`, `--ink`, `--on-ink`, `--faint`, `--shadow-bevel`, `--radius`, `--text-sm`, `--text-md`, `--focus`.

## Related

Icon, SegmentedControl.
