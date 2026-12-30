# HelpDialog

A small "?" button that opens an explainer in a modal dialog over a backdrop. Closed by default. Used under the Projection controls to explain what the MDS axes mean.

Built on: `@ui-sdk/react/dialog`.

| Part | UI SDK component |
|---|---|
| Root (state, modality) | `Dialog` |
| "?" button | `DialogTrigger` |
| Backdrop | `DialogBackdrop` |
| Panel | `DialogContent` (`initialFocus="content"`) |
| Heading | `DialogTitle` |
| Lead sentence | `DialogDescription` |
| close button | `DialogClose` |

## Examples

```tsx
<HelpDialog label="What the MDS axes mean" title="What the MDS axes mean" description="…">
  <AxisKey axes={axes} />
</HelpDialog>
```

## States

Closed (the "?" at rest), open (panel centred over a `--scrim` backdrop; the page behind is inert), focus (square ink ring on the "?", the close button, or the panel itself when it opens).

## Props

`label` (the "?"'s accessible name), `title` (names the dialog), `description` (optional; describes it), `children` (the body; the panel scrolls when it is taller than the screen).

## Keyboard

| Key | What happens |
|---|---|
| Enter, Space on "?" | Opens the dialog; focus moves to the panel so reading starts at the top |
| Tab, Shift+Tab | Stay inside the dialog |
| Escape | Closes it; focus returns to the "?" |

A press on the backdrop or the close button closes it too.

## Accessibility

The "?" has `aria-label`, `aria-haspopup="dialog"`. The panel has `role="dialog"` and `aria-modal`, is named by the title and described by the description. The close button is labelled "Close".

## Tokens

`--scrim`, `--panel`, `--line`, `--ink`, `--muted`, `--shadow-pop`, `--radius`, `--size-axis-key`, `--space-*`, `--text-sm`, `--text-md`, `--weight-semibold`, `--focus`, `--focus-width`.
