# PageNav

Links between the app's pages, in the page header next to the sidebar trigger (or the logo on pages without a sidebar). Wider screens show a row of link tabs drawn like segments; at 768px and below the same pages are a Select.

Built on: native links for the tabs, and [Select](select.md) (`@ui-sdk/react/select`) for the phone menu.

## Examples

```tsx
<header className="page-header">
  <SidebarTrigger controls="sidebar" state={sidebar} />
  <span className="page-header-sep" aria-hidden />
  <PageNav label="Pages" items={PAGES} current={page} onNavigate={navigate} />
</header>
```

## States

A link rests muted on the `--chip` track and turns ink on hover. The current page is an ink label on `--thumb` with `--shadow-raise`, like a selected segment, and carries `aria-current="page"`. Focus is an inset square ring.

## Props

`label` (names the `nav` landmark and the phone menu), `items: { value, label, href }[]`, `current`, `onNavigate(value)`.

## Usage

- Each tab is a real link, so Ctrl, Cmd or Shift with a click, or a middle click, opens the page in a new tab or window. A plain click calls `onNavigate` and the page changes without a reload.
- Keep page names short: at most six fit beside the trigger.

## Keyboard

| Key | What happens |
|---|---|
| Tab, Shift+Tab | Move between the links |
| Enter on a link | Shows that page |
| Enter, Space, arrows in the phone menu | Open the Select, move through pages, pick one |

## Accessibility

A `nav` landmark named by `label`, holding a list of links; the current one has `aria-current="page"`. On phones the Select is named by the same `label`.

## Tokens

`--chip`, `--thumb`, `--shadow-raise`, `--line`, `--ink`, `--muted`, `--radius`, `--control-h-sm`, `--text-sm`, `--weight-medium`, `--space-*`, `--focus-width`.
