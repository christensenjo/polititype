# Button

A pressable control. Renders a native `<button type="button">`.

Built on: `@ui-sdk/react/button` (Button), which supplies press handling, disabled handling and the pending state. The look is `ui.css`.

## Examples

```tsx
<Button onClick={onCompare}>Compare with…</Button>
<Button size="sm" icon="reseed" disabled={method === 'mds'} onClick={reseed}>Re-seed</Button>
<Button variant="ghost" icon="swap" label="Swap A and B" onClick={swap} />
<Button variant="link" onClick={() => showOnMap(id)}>Who is actually “neoliberal”?</Button>
<Button variant="row" className="rank-row" onClick={() => onSelect(a.id)}>…</Button>
<Button variant="mark" color={FAMILY_COLOR[g.family]} className="seg" style={{ left, width }} label={`${g.label}, ${g.share}%. Show on map`}>…</Button>
```

## Variants

- `default`: steel control, edge border, top bevel.
- `primary`: ink fill with `--on-ink` text. One per view at most.
- `ghost`: no fill or border until hover. Icon buttons in toolbars.
- `link`: underlined ink text inside prose and lists. At `size="sm"` it is muted until hovered, for a secondary action such as the map's select all.
- `row`: a whole list row as one press target, no chrome, full width, brushed on hover. Lay out its children with a `className` that sets only grid or flex placement.
- `mark`: a data mark filled with `color` (a family colour, through `--mark`) with `--on-color` text and an on-colour inset focus ring, like a segment of the electorate stacked bar. Position it with a `className` and `style` that set only placement and size.

Sizes: `md` (32px, default) and `sm` (26px).

## States

Rest, hover (`@media (hover: hover)` only, skipped when disabled), pressed (`:active`, brushed fill), focus (square ink ring), disabled (faint text, hairline border, no bevel, `not-allowed`). Hover never removes the focus ring.

Pending: UI SDK holds the button pending while a Promise returned from `onClick` runs: it sets `aria-busy`, `aria-disabled` and `data-pending`, ignores presses and announces "Loading" after a second. Nothing in the app returns a Promise yet, so no pending style is drawn. When one is needed, keep the idle label and show a spinner on `[data-pending]`. Never swap the label.

## Props

| Prop | Type | Default | |
|---|---|---|---|
| `variant` | `'default' \| 'primary' \| 'ghost' \| 'link' \| 'row' \| 'mark'` | `'default'` | |
| `size` | `'sm' \| 'md'` | `'md'` | |
| `icon` | `IconName` | | Leading icon |
| `label` | `string` | | Accessible name; required for icon-only buttons |
| `color` | `string` | | Fill of a `mark` button |
| `type` | button type | `'button'` | |
| `onClick` | `(event, { source }) => unknown` | | Return a Promise to hold the button pending |
| ...rest | native button props | | `disabled`, `title`, pointer and focus handlers |

## LinkButton

Navigation that looks like a Button: a real `<a href>`, so it opens in a new tab or window as usual. A plain click calls `onNavigate` instead of loading the page, so moving between the app's pages keeps its state. `external` opens another site in a new tab and adds the external icon after the text. Variants `default`, `primary` and `ghost`, and both sizes, look the same as Button's.

```tsx
<LinkButton size="sm" href={`/glossary/${e.slug}`} onNavigate={() => openEntry(e.slug)}>See more</LinkButton>
<LinkButton variant="ghost" icon="arrow-left" label="Back" href="/glossary" onNavigate={back} />
<LinkButton size="sm" href={e.read_more} external>Read more</LinkButton>
```

## Usage

- Use for actions. Use an `<a href>` for navigation: LinkButton when it should look like a button.
- Do not style a Button with a className that sets padding, background, radius or shadow; add a variant instead.

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the button; a disabled button is skipped |
| Enter | Presses it |
| Space | Presses it |

## Accessibility

Native button through UI SDK. Disabled uses the native attribute, so it leaves the tab order. Icon-only buttons must pass `label`, which becomes `aria-label`.

## Tokens

`--control-h-sm`, `--control-h-md`, `--raised`, `--panel`, `--chip`, `--line-strong`, `--ink`, `--on-ink`, `--faint`, `--shadow-bevel`, `--radius`, `--text-sm`, `--text-md`, `--focus`, `--on-color`, `--bg`, `--motion-micro`.

## Related

Icon, SegmentedControl.
