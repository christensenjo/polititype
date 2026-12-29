# HelpPopover

A small "?" button that opens an explainer beside it. Closed by default. Used under the Projection controls to explain what the MDS axes mean.

Built on: `@ui-sdk/react/popover` (Popover, PopoverTrigger, PopoverContent, PopoverTitle), a non-modal dialog popover.

## Examples

```tsx
<HelpPopover label="What the MDS axes mean" title="What the MDS axes mean" beside=".controls">
  <AxisKey axes={axes} />
</HelpPopover>
```

## States

Closed (the "?" button at rest), open (the panel beside the trigger, or beside the `beside` ancestor; the trigger carries `data-open`), focus (square ink ring on the trigger).

## Props

`label` (the trigger's accessible name), `title` (the panel's heading, which names the dialog), `beside` (optional CSS selector of an ancestor, such as the sidebar; the panel opens against that ancestor's right edge, level with the trigger, so it never covers the ancestor's content, and falls back to opening beside the trigger when there is less than 320px of room), `children` (the panel).

## Keyboard

| Key | What happens |
|---|---|
| Tab | Moves to the trigger |
| Enter, Space | Opens or closes the panel |
| Escape | Closes the panel; focus returns to the trigger |

A press outside also closes it, and focus returns to the trigger when it was inside the panel.

## Accessibility

The trigger is a button with `aria-label`, `aria-expanded` and `aria-haspopup="dialog"`. The panel has the dialog role and is named by its title. It renders in the top layer, so it sets its own font and colour.

## Tokens

`--panel`, `--line`, `--ink`, `--shadow-pop`, `--radius`, `--size-axis-key`, `--space-2`, `--space-3`, `--text-sm`, `--text-md`, `--weight-semibold`, `--font-mono`.
