# Select

One value from a list, shown in a steel well with a chevron; the list opens as a square popup under it.

Built on: `@ui-sdk/react/select` (Select, SelectLabel, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectItemIndicator), the WAI-ARIA select-only combobox pattern.

## Examples

```tsx
<Select label="Color points by" value={String(colorBy)} onChange={onColorBy} options={COLOR_BY} />
<Select<Family | 'all'> className="toolbar-select" label="Ideological family" value={fam} onChange={setFam} options={FAMILY_OPTIONS} />
<Select label="A" showLabel value={aId} onChange={setA} groups={PICKER_GROUPS} />
```

## States

Trigger: rest (raised well, edge border), hover (muted border), open (ink border), focus (square ink ring), disabled (faint text, hairline border). List: enamel panel, edge border, `--shadow-pop`; the highlighted item is brushed (`--chip`), the chosen item is medium weight with an ink check, group labels are mono tags.

## Props

| Prop | Type | |
|---|---|---|
| `value` | `T extends string` | The chosen value |
| `onChange` | `(value: T) => void` | |
| `options` | `{ value, label }[]` | A flat list |
| `groups` | `{ label, options }[]` | Named groups, instead of `options` |
| `label` | `string` | Accessible name, required |
| `showLabel` | `boolean` | Also print `label` above the well (the Compare pickers) |
| `className` | `string` | Width or placement only (`toolbar-select` sets `width: auto`) |
| `disabled` | `boolean` | |

The well is as wide as its longest option, like a native select: every label sits hidden in one grid cell behind the value. The list grows to `--size-listbox` (360px) or the room left in the viewport, then scrolls.

## Keyboard

| Key | What happens |
|---|---|
| Typing on the closed trigger | Picks the next option that starts with the text, without opening |
| Enter, Space, ArrowDown | Open the list on the chosen option |
| ArrowUp, ArrowDown | Move through the open list, across groups |
| Home, End | Move to the first or last option |
| Typing in the open list | Moves to the next option that starts with the text |
| Enter, Space | Choose the focused option, close and return focus to the trigger |
| Escape | Close without choosing and return focus to the trigger |

## Accessibility

The trigger is a `combobox` with `aria-haspopup="listbox"` and `aria-expanded`, named by `aria-label` or, with `showLabel`, by the printed label. The popup is a `listbox` of `option`s in named `group`s. Text is 16px at 700px and below so phones do not zoom.

## Tokens

`--control-h-md`, `--control-h-sm`, `--raised`, `--panel`, `--chip`, `--line`, `--line-strong`, `--muted`, `--ink`, `--faint`, `--radius`, `--shadow-pop`, `--size-listbox`, `--size-tooltip`, `--text-base`, `--text-lg`, `--text-xs`, `--font-mono`, `--tracking-tag`, `--icon-sm`.
