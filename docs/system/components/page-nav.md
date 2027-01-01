# PageNav

Links between the app's pages, in the floating page header, after the logo. Above 1100px, the header shows a row of plain link tabs spread evenly across the header's own background; at 1100px and below the same pages are a Select, drawn as plain text and a chevron with no box.

Built on: native links for the tabs, and [Select](select.md) (`@ui-sdk/react/select`) for the phone menu.

## Examples

```tsx
<header className="page-header">
  <Logo />
  <span className="page-header-sep" aria-hidden />
  <PageNav label="Pages" items={PAGES} current={page} onNavigate={navigate} />
</header>
```

## States

A link rests muted and turns ink on hover. The current page is an ink label underlined by a `--border-strong` ink rule, with no fill, so the header has one background; it carries `aria-current="page"`. Focus is an inset square ring.

## Props

`label` (names the `nav` landmark and the phone menu), `items: { value, label, href }[]`, `current`, `onNavigate(value)`.

## Usage

- Each tab is a real link, so Ctrl, Cmd or Shift with a click, or a middle click, opens the page in a new tab or window. A plain click calls `onNavigate` and the page changes without a reload.
- Keep page names short: six fit beside the logo.

## Keyboard

| Key | What happens |
|---|---|
| Tab, Shift+Tab | Move between the links |
| Enter on a link | Shows that page |
| Enter, Space, arrows in the phone menu | Open the Select, move through pages, pick one |

## Accessibility

A `nav` landmark named by `label`, holding a list of links; the current one has `aria-current="page"`. On phones the Select is named by the same `label`.

## Tokens

`--ink`, `--muted`, `--border-strong`, `--radius`, `--control-h-md`, `--text-md`, `--weight-medium`, `--space-*`, `--focus-width`.
