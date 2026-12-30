import type { ReactElement, ReactNode } from 'react';
import { Tabs as SdkTabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';

/**
 * Holds which panel shows. Wrap the TabBar and every TabPanel in it; it renders one div,
 * so it can be the layout element around them. Built on @ui-sdk/react/tabs.
 */
export function Tabs<T extends string>({ value, onChange, className, children }: {
  value: T; onChange: (v: T) => void; className?: string; children?: ReactNode;
}) {
  return (
    <SdkTabs<T> value={value} onValueChange={(v) => { if (v !== null) onChange(v); }} className={className}>
      {children}
    </SdkTabs>
  );
}

/**
 * Top-level navigation between panels that share one URL. Same look as SegmentedControl,
 * tab semantics from UI SDK: role tablist, aria-selected, one tab stop, arrows move and select,
 * aria-controls pointing at the TabPanel in the page.
 */
export function TabBar<T extends string>({ tabs, label }: { tabs: { value: T; label: string }[]; label: string }) {
  return (
    <TabsList aria-label={label} className="ds-seg ds-seg--md ds-seg--nav">
      {tabs.map((t) => <TabsTab key={t.value} value={t.value} className="ds-seg-item">{t.label}</TabsTab>)}
    </TabsList>
  );
}

/**
 * The panel a tab shows, labelled by its tab; it mounts only while its tab is selected.
 * It has no look of its own: pass the page's own layout element as `render`, like <main className="page" />.
 */
export function TabPanel({ value, render, children }: { value: string; render: ReactElement; children?: ReactNode }) {
  return <TabsPanel value={value} render={render}>{children}</TabsPanel>;
}
