import type { ReactNode } from 'react';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';

/**
 * A summary line that shows and hides the content under it, with a triangle marker like <details>.
 * Built on @ui-sdk/react/collapsible: the summary is a button with aria-expanded and aria-controls;
 * Enter or Space toggles it.
 */
export function Disclosure({ summary, defaultOpen, children }: { summary: ReactNode; defaultOpen?: boolean; children?: ReactNode }) {
  return (
    <Collapsible defaultOpen={defaultOpen} className="ds-disclosure">
      <CollapsibleTrigger className="ds-disclosure-trigger">{summary}</CollapsibleTrigger>
      <CollapsiblePanel>{children}</CollapsiblePanel>
    </Collapsible>
  );
}
