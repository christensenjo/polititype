import type { ReactNode } from 'react';
import { Popover as SdkPopover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover';

/**
 * A small "?" button that opens an explainer panel beside it. Closed by default.
 * Built on @ui-sdk/react/popover: the trigger is a button with aria-expanded, the panel is a dialog named by
 * its title. Enter or Space opens it, Escape or a press outside closes it, and focus returns to the trigger.
 */
export function HelpPopover({ label, title, children }: { label: string; title: ReactNode; children?: ReactNode }) {
  return (
    <SdkPopover>
      <PopoverTrigger className="ds-btn ds-btn--default ds-btn--sm ds-btn--icon ds-help-trigger" aria-label={label}>?</PopoverTrigger>
      <PopoverContent className="ds-popover" side="right" align="start" sideOffset={8} collisionPadding={8}>
        <PopoverTitle className="ds-popover-title">{title}</PopoverTitle>
        {children}
      </PopoverContent>
    </SdkPopover>
  );
}
