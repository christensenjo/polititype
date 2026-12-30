import { useRef, useState, type ReactNode } from 'react';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';

/**
 * A small "?" button with a caption that shows and hides an explainer inline, under it, in the page flow.
 * Closed by default. Because the panel takes its own space, it never covers neighbouring content.
 * Built on @ui-sdk/react/collapsible: the "?" is a button with aria-label, aria-expanded and aria-controls;
 * Enter or Space toggles it. Escape inside the explainer closes it and returns focus to the "?".
 */
export function HelpPanel({ label, caption, children }: { label: string; caption?: ReactNode; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="ds-help"
      onKeyDown={(ev) => {
        if (ev.key !== 'Escape' || !open) return;
        ev.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }}>
      <div className="ds-help-row">
        <CollapsibleTrigger ref={trigger} className="ds-btn ds-btn--default ds-btn--sm ds-btn--icon ds-help-trigger" aria-label={label}>?</CollapsibleTrigger>
        {caption && <span className="ds-help-caption" aria-hidden="true">{caption}</span>}
      </div>
      <CollapsiblePanel className="ds-help-panel" role="region" aria-label={label} tabIndex={-1}>{children}</CollapsiblePanel>
    </Collapsible>
  );
}
