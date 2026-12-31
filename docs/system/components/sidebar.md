# Sidebar

The map's left panel: the search (and the logo when `BRAND` in `lib/layout.ts` is `sidebar`) with the collapse trigger, then the map's controls in sections that open and close. Pages with no controls of their own have no sidebar; page links live in [PageNav](page-nav.md) in the page header. On wider screens it floats over the page as an inset panel (`--panel-gap` from the edges, square `--radius` corners, `--shadow-pop`) and slides offcanvas when collapsed. At 768px and below it is a sheet over the page.

Built on: `@ui-sdk/react/collapsible` for each section and `@ui-sdk/react/dialog` for the sheet.

| Part | What it is |
|---|---|
| `useSidebar(storageKey)` | Open state. Beside the page it starts expanded and remembers a collapse in localStorage; as a sheet it starts closed |
| `Sidebar` | The column (`aside`), or the sheet (`DialogContent`, with `DialogBackdrop` and its own close button) |
| `SidebarTrigger` | The ghost icon button that shows and hides it: inside the panel's header to collapse it, and in a small floating button at the top left of the map to reopen it or open the sheet |
| `SidebarSection` | A group whose title opens and closes it: `Collapsible`, `CollapsibleTrigger` inside the heading, `CollapsiblePanel`. `nested` makes a smaller one inside another, such as Advanced |

## Examples

```tsx
const sidebar = useSidebar('polititype:sidebar');

<div className="app" data-sidebar={sidebar.sheet ? 'sheet' : sidebar.open ? 'expanded' : 'collapsed'}>
  <Sidebar id="sidebar" label="Sidebar" state={sidebar} float="left"
    header={<div className="sidebar-tools">{search}{!sidebar.sheet && <SidebarTrigger controls="sidebar" state={sidebar} />}</div>}>
    <SidebarSection title="Layers" open={open} onOpenChange={setOpen}>…</SidebarSection>
  </Sidebar>
  {!sidebar.open && <div className="sidebar-reopen"><SidebarTrigger controls="sidebar" state={sidebar} /></div>}
  <div className="app-main">
    <div className="app-top">
      <header className="page-header" data-float="top">
        <Logo /><span className="page-header-sep" aria-hidden />
        <PageNav label="Pages" items={PAGES} current={page} onNavigate={navigate} />
      </header>
    </div>
    …
  </div>
</div>
```

The map runs underneath the panel and centers its content in the area the panels leave uncovered (MapView's `frame` prop). Panels mark the edge they float over with `data-float`, which `Sidebar` sets from `float`. With `BRAND` `header`, the panel and the reopen button start below the page header (`--sidebar-top`), so the header sits in the same place on every page.

## States

Expanded, collapsed (no width, `visibility: hidden` and `inert`, so nothing in it takes focus), and the sheet open or closed. A section title follows `HEADINGS` (see SectionLabel), with a chevron that points down while open and right while closed.

## Props

useSidebar: `storageKey`. Returns `sheet`, `open`, `setOpen(open)`, `toggle()`.
Sidebar: `id` (for the trigger's `aria-controls`), `label` (names the landmark or sheet), `state`, `header` (stays put above the scrolling content), `float` (`left` or `right`, sets `data-float` beside the page), `children`.
SidebarTrigger: `controls` (the Sidebar's id), `state`.
SidebarSection: `title`, `open`, `onOpenChange(open)`, `nested` (a small muted h3 title with no rule), `children`. Controlled, so the page keeps which sections are open while the sidebar's content changes.

## Keyboard

| Key | What happens |
|---|---|
| Enter, Space on the trigger | Shows or hides the sidebar |
| Enter, Space on a section title | Opens or closes the section; a closed section leaves the tab order |
| Escape in the sheet | Closes it; focus returns to the trigger |

Tab and Shift+Tab stay inside the open sheet. Its close button or a press on its backdrop closes it too.

## Accessibility

Beside the page the sidebar is an `aside` landmark named by `label`; as a sheet it is a modal dialog with that name. The trigger's name says what it does ("Hide sidebar", "Show sidebar"), with `aria-expanded` and `aria-controls`. Each section title is a button with `aria-expanded` inside an `h2`.

## Tokens

`--size-sidebar`, `--size-sidebar-sheet`, `--panel-gap`, `--duration-panel`, `--panel`, `--line`, `--chip`, `--thumb`, `--shadow-raise`, `--shadow-pop`, `--scrim`, `--ink`, `--muted`, `--control-h-sm`, `--control-h-md`, `--font-mono`, `--text-xs`, `--text-md`, `--tracking-tag`, `--motion-micro`, `--motion-panel`, `--space-*`, `--radius`, `--focus-width`.
