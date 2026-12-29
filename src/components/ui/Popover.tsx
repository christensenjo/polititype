import { useRef, useState, type ReactNode } from 'react';
import { Popover as SdkPopover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover';

/** Room the panel needs to the right of `beside` before it opens there instead of under the trigger. */
const MIN_ROOM = 320;

/**
 * A small "?" button that opens an explainer panel. Closed by default.
 * Built on @ui-sdk/react/popover: the trigger is a button with aria-expanded, the panel is a dialog named by
 * its title. Enter or Space opens it, Escape or a press outside closes it, and focus returns to the trigger.
 * `beside` names an ancestor (a CSS selector, such as a sidebar) whose right edge the panel opens against,
 * level with the trigger, so it never covers that ancestor's content. Without room there (a phone, where the
 * sidebar is full width) it opens under the trigger instead.
 */
export function HelpPopover({ label, title, beside, children }: { label: string; title: ReactNode; beside?: string; children?: ReactNode }) {
  const trigger = useRef<HTMLButtonElement>(null);
  // Where the ancestor's right edge is, measured when the panel opens; null when the panel goes under the trigger.
  const [edge, setEdge] = useState<number | null>(null);
  const measure = () => {
    const right = beside ? trigger.current?.closest(beside)?.getBoundingClientRect().right : undefined;
    setEdge(right !== undefined && window.innerWidth - right >= MIN_ROOM ? right : null);
  };
  const [anchor] = useState(() => ({
    getBoundingClientRect: () => {
      const t = trigger.current!.getBoundingClientRect();
      const right = beside ? trigger.current!.closest(beside)?.getBoundingClientRect().right : undefined;
      return right === undefined ? t : { x: right, y: t.y, width: 0, height: t.height };
    },
  }));
  return (
    <SdkPopover onOpenChange={(open) => { if (open) measure(); }}>
      <PopoverTrigger ref={trigger} className="ds-btn ds-btn--default ds-btn--sm ds-btn--icon ds-help-trigger" aria-label={label}>?</PopoverTrigger>
      <PopoverContent className="ds-popover" {...(edge !== null ? { anchor, side: 'right' as const } : { side: 'bottom' as const })}
        align="start" sideOffset={8} collisionPadding={8}>
        <PopoverTitle className="ds-popover-title">{title}</PopoverTitle>
        {children}
      </PopoverContent>
    </SdkPopover>
  );
}
