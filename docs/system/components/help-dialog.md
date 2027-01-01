# HelpDialog

A line of plain text that opens an explainer in a modal dialog centred over a dimming backdrop. Closed by default. Used under the Projection controls to explain what the MDS axes mean.

Built on: `@ui-sdk/react/dialog`.

| Part | UI SDK component |
|---|---|
| Root (state, modality) | `Dialog` |
| Text trigger | `DialogTrigger` |
| Backdrop | `DialogBackdrop` |
| Panel | `DialogContent` (`initialFocus="content"`) |
| Heading | `DialogTitle` |
| Lead sentence | `DialogDescription` |
| close button | `DialogClose` |

## Examples

```tsx
<HelpDialog trigger="What do the axes represent?" title="What the MDS axes mean" description="…">
  <AxisKey axes={axes} />
</HelpDialog>

<HelpDialog trigger="Share" icon="share" compact title="Share your result">
  <ShareForm code={code} />
</HelpDialog>
```

## States

Closed (the trigger reads as plain muted text: no box, border, background or icon), hover and keyboard focus (dashed underline; focus also shows the square ink ring), open (panel centred over a `--scrim` backdrop; the page behind is inert).

## Props

`trigger` (the trigger's text, which is also its accessible name), `icon` (optional; draws the trigger as a small Button with that icon), `compact` (optional; a panel up to `--size-dialog-compact`, 480px, for one short task), `title` (names the dialog), `description` (optional; describes it), `children` (the body). The panel grows to `--size-dialog` (840px), shrinks to fit narrower screens and fills nearly the whole screen on phones; when it is taller than the screen its body scrolls under the sticky title.

## Keyboard

| Key | What happens |
|---|---|
| Enter, Space on the trigger | Opens the dialog; focus moves to the panel so reading starts at the top |
| Tab, Shift+Tab | Stay inside the dialog |
| Escape | Closes it; focus returns to the trigger |

A press on the backdrop or the close button closes it too.

## Accessibility

The trigger is a `<button>` with `aria-haspopup="dialog"`; its text is its name. The panel has `role="dialog"` and `aria-modal`, is named by the title and described by the description. The close button is labelled "Close".

## Tokens

`--scrim`, `--panel`, `--line`, `--ink`, `--muted`, `--shadow-pop`, `--radius`, `--size-dialog`, `--size-dialog-compact`, `--space-*`, `--text-base`, `--text-lg`, `--text-xl`, `--leading-relaxed`, `--leading-snug`, `--weight-semibold`, `--focus`, `--focus-width`, `--space-0-5`.
