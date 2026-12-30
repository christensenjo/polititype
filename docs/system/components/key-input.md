# KeyInput

A secret, such as an API key, hidden like a password in a steel well, with an eye toggle inside the box that shows it. The Explore view uses it for a visitor's own Anthropic API key.

Built on: `@ui-sdk/react/password-input` (PasswordInput, PasswordInputControl, PasswordInputToggle). It is still a native `<input>`: its type is `password` until the toggle shows the text, and it hides again when the page is hidden.

## Examples

```tsx
<KeyInput label="Anthropic API key" placeholder="sk-ant-…" value={draft} onChange={setDraft}
  onSubmit={check} invalid={!!problem} describedBy="key-problem" />
```

## States

Rest, hover (muted border), focus (square ink ring), shown (the toggle is pressed: ink icon on a chip fill), invalid (warn border, with `aria-invalid`), disabled (faint text and border). The text is monospaced so a pasted key reads character by character.

## Props

`label` (required accessible name), `value`, `onChange(value)`, optional `onSubmit()`, `placeholder`, `disabled`, `invalid`, `describedBy` (the id of the message that explains a problem).

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the field, then to the show toggle |
| Typing, paste | Edits the text; `onChange` fires on each change |
| Enter | Runs `onSubmit` |
| Enter, Space on the toggle | Shows or hides the text |

## Accessibility

Named by `aria-label`; the toggle is a button named "Show key" whose `aria-pressed` says whether the text is shown. Autocomplete, spellcheck, autocorrect and capitalization are off, and common password managers are asked not to save it. Text is 16px at 700px and below so phones do not zoom.

## Tokens

`--control-h-md`, `--control-h-sm`, `--raised`, `--line-strong`, `--muted`, `--ink`, `--faint`, `--warn`, `--chip`, `--font-mono`, `--radius`, `--space-1`, `--space-2`, `--space-2-5`.
