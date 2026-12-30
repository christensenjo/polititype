import type { MouseEvent } from 'react';
import { Select } from './Field';

export interface PageNavItem<T extends string> { value: T; label: string; href: string }

/**
 * Links between pages, for the page header. Wider screens get a row of link tabs drawn like segments: each is a
 * real link, so it opens in a new tab or window as usual, and a plain click calls `onNavigate` instead of loading
 * the page. The current page carries aria-current="page". Phones get a Select of the same pages instead.
 */
export function PageNav<T extends string>({ label, items, current, onNavigate }: {
  label: string; items: PageNavItem<T>[]; current: T; onNavigate: (value: T) => void;
}) {
  const click = (ev: MouseEvent<HTMLAnchorElement>, value: T) => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    onNavigate(value);
  };
  return (
    <nav aria-label={label} className="ds-pagenav">
      <ul className="ds-pagenav-tabs">
        {items.map((it) => (
          <li key={it.value}>
            <a href={it.href} className="ds-pagenav-link" aria-current={it.value === current ? 'page' : undefined} onClick={(ev) => click(ev, it.value)}>
              {it.label}
            </a>
          </li>
        ))}
      </ul>
      <span className="ds-pagenav-menu">
        <Select<T> label={label} value={current} onChange={onNavigate} options={items.map(({ value, label: l }) => ({ value, label: l }))} />
      </span>
    </nav>
  );
}
