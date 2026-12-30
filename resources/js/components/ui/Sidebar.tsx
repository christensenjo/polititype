import { useCallback, useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { Dialog, DialogBackdrop, DialogContent } from '@ui-sdk/react/dialog';
import { Button } from './Button';
import { Icon } from './Icon';

/** At this width and below the sidebar is a sheet over the page. Keep in step with the matching @media rules in ui.css and app.css. */
const SHEET_QUERY = '(max-width: 768px)';
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(SHEET_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

export interface SidebarState {
  /** True on phone-sized screens, where the sidebar opens as a sheet over the page instead of beside it. */
  sheet: boolean;
  /** Whether the sidebar shows: expanded beside the page, or the sheet open. */
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
}

/**
 * Open state for one Sidebar. Beside the page it starts expanded and remembers a collapse in localStorage under
 * `storageKey`; as a sheet it starts closed every time.
 */
export function useSidebar(storageKey: string): SidebarState {
  const sheet = useSyncExternalStore(subscribe, () => window.matchMedia(SHEET_QUERY).matches, () => false);
  const [expanded, setExpanded] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Read after mount, so the first render matches the server's.
  useEffect(() => {
    try { if (window.localStorage.getItem(storageKey) === 'collapsed') setExpanded(false); } catch { /* storage blocked */ }
  }, [storageKey]);
  const setOpen = useCallback((open: boolean) => {
    if (sheet) return setSheetOpen(open);
    setExpanded(open);
    try { window.localStorage.setItem(storageKey, open ? 'expanded' : 'collapsed'); } catch { /* storage blocked */ }
  }, [sheet, storageKey]);
  const open = sheet ? sheetOpen : expanded;
  return { sheet, open, setOpen, toggle: () => setOpen(!open) };
}

/**
 * The app's left column: `header` (the brand, a search) above `children` (nav and sections), which scroll.
 * Beside the page it collapses offcanvas: the column takes no width and its contents leave the tab order.
 * As a sheet, it is a modal dialog from @ui-sdk/react/dialog sliding over the page: focus is trapped inside,
 * Escape, a press on the backdrop or its own close button close it, and focus returns to the trigger.
 */
export function Sidebar({ id, label, state, header, children }: {
  id: string; label: string; state: SidebarState; header?: ReactNode; children?: ReactNode;
}) {
  const body = (
    <>
      {(header || state.sheet) && (
        <div className="ds-sidebar-header">
          {state.sheet && <span className="ds-sidebar-close"><Button variant="ghost" icon="close" label="Close sidebar" title="Close sidebar" onClick={() => state.setOpen(false)} /></span>}
          {header}
        </div>
      )}
      <div className="ds-sidebar-content">{children}</div>
    </>
  );
  if (state.sheet) {
    return (
      <Dialog open={state.open} onOpenChange={(open) => state.setOpen(open)}>
        <DialogBackdrop className="ds-dialog-backdrop" />
        <DialogContent id={id} className="ds-sidebar ds-sidebar--sheet" aria-label={label} initialFocus="content">{body}</DialogContent>
      </Dialog>
    );
  }
  return (
    <aside id={id} className="ds-sidebar" aria-label={label} data-state={state.open ? 'expanded' : 'collapsed'} inert={!state.open}>
      {body}
    </aside>
  );
}

/** The one button that shows and hides the sidebar, in the page header: it collapses and reopens it, or opens the sheet. */
export function SidebarTrigger({ controls, state }: { controls: string; state: SidebarState }) {
  return (
    <Button variant="ghost" icon="sidebar" label={state.open ? 'Hide sidebar' : 'Show sidebar'} title={state.open ? 'Hide sidebar' : 'Show sidebar'}
      aria-expanded={state.open} aria-controls={state.sheet && !state.open ? undefined : controls} onClick={state.toggle} />
  );
}

/** A titled group in the sidebar, such as the page links. Its title is a section tag. */
export function SidebarGroup({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="ds-sidebar-group">
      <h2 className="ds-sidebar-group-title">{title}</h2>
      {children}
    </section>
  );
}

/**
 * A sidebar group whose title shows and hides its contents. Built on @ui-sdk/react/collapsible: the title is a
 * button with aria-expanded inside a heading, and a closed panel leaves the page and the tab order.
 */
export function SidebarSection({ title, open, onOpenChange, children }: {
  title: string; open: boolean; onOpenChange: (open: boolean) => void; children?: ReactNode;
}) {
  return (
    <Collapsible className="ds-sidebar-group ds-sidebar-section" open={open} onOpenChange={(next) => onOpenChange(next)}>
      <h2 className="ds-sidebar-group-title">
        <CollapsibleTrigger className="ds-sidebar-section-trigger">
          <span>{title}</span>
          <Icon name="chevron-down" size="sm" />
        </CollapsibleTrigger>
      </h2>
      <CollapsiblePanel className="ds-sidebar-section-panel">{children}</CollapsiblePanel>
    </Collapsible>
  );
}

export interface SidebarNavItem<T extends string> { value: T; label: string; href: string }

/**
 * Links between pages. Each is a real link, so it opens in a new tab or window as usual; a plain click calls
 * `onNavigate` instead of loading the page. The current page carries aria-current="page".
 */
export function SidebarNav<T extends string>({ label, items, current, onNavigate }: {
  label: string; items: SidebarNavItem<T>[]; current: T; onNavigate: (value: T) => void;
}) {
  const click = (ev: MouseEvent<HTMLAnchorElement>, value: T) => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    onNavigate(value);
  };
  return (
    <nav aria-label={label}>
      <ul className="ds-sidebar-nav">
        {items.map((it) => (
          <li key={it.value}>
            <a href={it.href} className="ds-sidebar-link" aria-current={it.value === current ? 'page' : undefined} onClick={(ev) => click(ev, it.value)}>
              {it.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
