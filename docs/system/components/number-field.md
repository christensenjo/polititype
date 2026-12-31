# NumberField

A whole number in a steel well, between a previous and a next button. The map's seed uses it.

Built on: `@ui-sdk/react/number-input` (NumberInput, NumberInputGroup, NumberInputControl, NumberInputDecrement, NumberInputIncrement). The field takes typing and the arrow keys; each button steps once and repeats while held.

## Examples

```tsx
<NumberField label="Seed" value={seed} onChange={setSeed} min={0} max={99999} disabled={method === 'mds'} />
```

## States

Rest, hover (muted border), focus (square ink ring), disabled (faint text, every part inert). The buttons are small ghost icon [Buttons](button.md).

## Props

`label` (required accessible name; the buttons are named "Previous …" and "Next …" from it), `value`, `onChange` (whole numbers only; an empty field is ignored), `min`, `max`, `disabled`, `className`.

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the previous button, the field, then the next button |
| Typing | Edits the number |
| ArrowUp / ArrowDown | Steps by 1 (Shift steps by 10) |
| Home / End | Jumps to `min` / `max` when set |

## Accessibility

The field is a spinbutton named by `aria-label`, with its value, minimum and maximum announced. Text is 16px at 700px and below so phones do not zoom.

## Tokens

`--control-h-sm`, `--raised`, `--line-strong`, `--muted`, `--ink`, `--faint`, `--radius`, `--font-mono`, `--text-sm`, `--space-1-5`, `--space-2-5`.
