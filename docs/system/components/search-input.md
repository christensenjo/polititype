# SearchInput

A search field with the search icon inside its box.

Built on: `@ui-sdk/react/input` (Input). It is still a native `<input type="search">`, so editing, autofill and Enter stay the browser's.

## Examples

```tsx
<SearchInput label="Find a term or person" placeholder="Find a term or person…" value={search}
  onChange={(e) => setSearch(e.target.value)} onKeyDown={onEnter} />
```

## States

Rest, hover (muted border), focus (square ink ring), placeholder in muted text.

## Props

Native input props except `type` (always `search`), plus `label` (required accessible name). `value` and `defaultValue` are strings. Sets `autoComplete="off"`, `enterKeyHint="search"`, `spellCheck={false}`.

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the field |
| Typing | Edits the text; `onChange` fires on each change |
| Enter | Runs the caller's `onKeyDown` (the map search jumps to the best match) |
| Escape | Clears the text (the browser's search-field behavior) |

## Accessibility

Named by `aria-label`. The placeholder is a hint, not the name. Text is 16px at 700px and below so phones do not zoom.

## Tokens

`--control-h-md`, `--raised`, `--line-strong`, `--muted`, `--ink`, `--radius`, `--icon-sm`, `--space-2-5`.
