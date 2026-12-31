# ScoreSlider

A stance score on the -2..+2 scale: a brushed rail with a tick at neutral and a round ink thumb. The Explore view uses one per scored axis.

Built on: `@ui-sdk/react/slider` (Slider, SliderControl, SliderTrack, SliderThumb). The thumb holds a native `<input type="range">`, which takes focus, so phone screen readers adjust it with their own gestures.

## Examples

```tsx
<ScoreSlider label="Redistribution" value={stance.score}
  onChange={(score) => preview(key, score)} onCommit={(score) => save(key, score)} />
```

## States

Rest, focus (square ink ring around the thumb), dragging, disabled (faint thumb, not-allowed cursor).

## Props

`label` (required accessible name for the thumb), `value`, `onChange(value)` while dragging, `onCommit(value)` once on release or after a key press, `min` (-2), `max` (2), `step` (0.5), `disabled`, `format` (Intl number options for the announced value; signed by default, plain for other scales such as the map's rotation speed, 0 to 2).

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the thumb |
| Arrow keys | One step (0.5) |
| Page Up / Page Down | A large step |
| Home / End | -2 / +2 |

## Accessibility

The thumb's range input is named by `label`. The value is announced with its sign ("+1.5", "-2", "0").

## Tokens

`--bar-h`, `--chip`, `--line-strong`, `--ink`, `--panel`, `--faint`, `--icon-sm`, `--border-strong`, `--radius-mark`, `--shadow-bevel`, `--control-h-sm`.
