# Select

The native `<select>` in a steel well with a chevron icon. Every native prop passes through.

## Examples

```tsx
<Select aria-label="Color points by" value={String(colorBy)} onChange={onColorBy}>
  <option value="family">Ideological family</option>
</Select>
<Select className="toolbar-select" aria-label="Ideological family" value={fam} onChange={onFam}>…</Select>
```

## States

Rest (raised well, edge border), hover (muted border), focus (square ink ring), disabled (faint text, hairline border).

## Props

Native select props. `className` may set width or placement only (`toolbar-select` sets `width: auto`).

## Accessibility

Native select. Give it a visible `<label>` (Picker wraps it in one) or an `aria-label`. Text is 16px at 700px and below so phones do not zoom.

## Tokens

`--control-h-md`, `--raised`, `--line-strong`, `--muted`, `--ink`, `--radius`, `--text-base`, `--text-lg`, `--icon-sm`.
