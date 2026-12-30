# TextArea

Multi-line text in a steel well that grows with its text. The Explore view uses it for the message box and the editable write-up.

Built on: `@ui-sdk/react/textarea` (Textarea). It is still a native `<textarea>`, so editing, IME input and autofill stay the browser's.

## Examples

```tsx
<TextArea label="Your message" placeholder="Ask a question or say what you think…" value={draft}
  onChange={setDraft} onSubmit={send} maxLength={2000} rows={2} />

<TextArea label="Write-up" value={writeup} onChange={setWriteup} rows={3} />
```

## States

Rest, hover (muted border), focus (square ink ring), disabled (faint text and border), placeholder in muted text.

## Props

`label` (required accessible name), `value`, `onChange(value)`, optional `onSubmit(value)`, `placeholder`, `rows` (the starting height; it grows from there), `maxLength`, `disabled`, `className`.

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the field |
| Typing | Edits the text; `onChange` fires on each change |
| Enter | With `onSubmit`: submits. Without: a new line |
| Shift+Enter | A new line |

## Accessibility

Named by `aria-label`. The placeholder is a hint, not the name. Text is 16px at 700px and below so phones do not zoom.

## Tokens

`--control-h-md`, `--raised`, `--line-strong`, `--muted`, `--ink`, `--faint`, `--radius`, `--space-1-5`, `--space-2-5`, `--leading-snug`.
