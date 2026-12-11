# SearchInput

A search field with the search icon inside its box.

## Examples

```tsx
<SearchInput label="Find a term or person" placeholder="Find a term or person…" value={search}
  onChange={(e) => setSearch(e.target.value)} onKeyDown={onEnter} />
```

## States

Rest, hover (muted border), focus (square ink ring), placeholder in muted text.

## Props

Native input props except `type` (always `search`), plus `label` (required accessible name). Sets `autoComplete="off"`, `enterKeyHint="search"`, `spellCheck={false}`.

## Accessibility

Named by `aria-label`. The placeholder is a hint, not the name. Text is 16px at 700px and below so phones do not zoom.

## Tokens

`--control-h-md`, `--raised`, `--line-strong`, `--muted`, `--ink`, `--radius`, `--icon-sm`, `--space-2-5`.
