# Sidebar

The app's left column on every page: the logo, then the page links, then the page's own controls in sections that open and close. It sits beside the page on wider screens and collapses offcanvas from the page header. At 768px and below it is a sheet over the page.

Built on: `@ui-sdk/react/collapsible` for each section and `@ui-sdk/react/dialog` for the sheet.

| Part | What it is |
|---|---|
| `useSidebar(storageKey)` | Open state. Beside the page it starts expanded and remembers a collapse in localStorage; as a sheet it starts closed |
| `Sidebar` | The column (`aside`), or the sheet (`DialogContent`, with `DialogBackdrop`) |
| `SidebarTrigger` | The ghost icon button in the page header that shows and hides it |
| `SidebarGroup` | A titled group, such as the page links |
| `SidebarSection` | A group whose title opens and closes it: `Collapsible`, `CollapsibleTrigger` inside the heading, `CollapsiblePanel` |
| `SidebarNav` | Links between pages; the current one has `aria-current="page"` |

## Examples

```tsx
const sidebar = useSidebar('polititype:sidebar');

<div className="app" data-sidebar={sidebar.sheet ? 'sheet' : sidebar.open ? 'expanded' : 'collapsed'}>
  <Sidebar id="sidebar" label="Sidebar" state={sidebar} header={<Logo />}>
    <SidebarGroup title="Pages">
      <SidebarNav label="Pages" items={PAGES} current={page} onNavigate={navigate} />
    </SidebarGroup>
    <SidebarSection title="Layers" open={open} onOpenChange={setOpen}>…</SidebarSection>
  </Sidebar>
  <div className="app-main">
    <header className="page-header">
      <SidebarTrigger controls="sidebar" state={sidebar} />
      <h1 className="page-title">Map</h1>
    </header>
    …
  </div>
</div>
```

The page lays out the column: `.app` is a grid whose first track is `--size-sidebar`, or 0 while collapsed. A map in the page resizes with its own ResizeObserver.

## States

Expanded, collapsed (no width, `visibility: hidden` and `inert`, so nothing in it takes focus), and the sheet open or closed. A section title is a sentence-case mono tag with a chevron that points down while open and right while closed. A page link rests muted, takes a `--chip` fill on hover, and the current page is an ink label on `--thumb` with `--shadow-raise`, like a selected segment.

## Props

useSidebar: `storageKey`. Returns `sheet`, `open`, `setOpen(open)`, `toggle()`.
Sidebar: `id` (for the trigger's `aria-controls`), `label` (names the landmark or sheet), `state`, `header` (stays put above the scrolling content), `children`.
SidebarTrigger: `controls` (the Sidebar's id), `state`.
SidebarGroup: `title`, `children`.
SidebarSection: `title`, `open`, `onOpenChange(open)`, `children`. Controlled, so the page keeps which sections are open while the sidebar's content changes.
SidebarNav: `label`, `items: { value, label, href }[]`, `current`, `onNavigate(value)`.

## Keyboard

| Key | What happens |
|---|---|
| Enter, Space on the trigger | Shows or hides the sidebar |
| Enter, Space on a section title | Opens or closes the section; a closed section leaves the tab order |
| Enter on a page link | Shows that page; Ctrl, Cmd or Shift with a click opens it in a new tab or window |
| Escape in the sheet | Closes it; focus returns to the trigger |

Tab and Shift+Tab stay inside the open sheet. A press on its backdrop or a page link closes it too.

## Accessibility

Beside the page the sidebar is an `aside` landmark named by `label`; as a sheet it is a modal dialog with that name. The trigger's name says what it does ("Hide sidebar", "Show sidebar"), with `aria-expanded` and `aria-controls`. Each section title is a button with `aria-expanded` inside an `h2`. The page links are a `nav` list of real links.

## Tokens

`--size-sidebar`, `--size-sidebar-sheet`, `--panel`, `--line`, `--chip`, `--thumb`, `--shadow-raise`, `--shadow-pop`, `--scrim`, `--ink`, `--muted`, `--control-h-sm`, `--control-h-md`, `--font-mono`, `--text-xs`, `--text-md`, `--tracking-tag`, `--motion-micro`, `--motion-panel`, `--space-*`, `--radius`, `--focus-width`.
