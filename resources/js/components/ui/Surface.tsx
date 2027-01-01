import { useState, type ElementType, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip';

/**
 * Enamel panel with a hairline edge.
 * `elevation="pop"` floats it over the map; `inset="sm"` is the tight padding for map overlays; `selected` outlines it in ink.
 */
export function Card({ as: As = 'div', elevation = 'flat', inset = 'md', selected, className, children, ...rest }: HTMLAttributes<HTMLElement> & {
  as?: ElementType; elevation?: 'flat' | 'pop'; inset?: 'sm' | 'md'; selected?: boolean; open?: boolean; children?: ReactNode;
}) {
  const cls = ['ds-card', inset === 'sm' ? 'ds-card--inset-sm' : '', elevation === 'pop' ? 'ds-card--pop' : '', selected ? 'ds-card--selected' : '', className].filter(Boolean).join(' ');
  return <As {...rest} className={cls}>{children}</As>;
}

/**
 * Floating readout beside a point on screen, like the pointer or a focused map point. Text only, never
 * interactive (pointer-events none). Built on @ui-sdk/react/tooltip: role tooltip in the top layer, placed
 * below and right of (x, y) and flipped away from the viewport edges. Escape dismisses it through `onDismiss`.
 */
export function TooltipSurface({ x, y, onDismiss, children }: { x: number; y: number; onDismiss?: () => void; children?: ReactNode }) {
  return (
    <Tooltip open onOpenChange={(open, details) => {
      // The caller owns when the readout shows (hover and focus on its points); only Escape closes it from here.
      if (open) return;
      if (details.reason === 'escape-key') onDismiss?.();
      else details.cancel();
    }}>
      <TooltipContent className="ds-tooltip" anchor={{ x, y }} side="bottom" align="start" sideOffset={14} alignOffset={14} collisionPadding={8}>
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * A short hint on hover or focus of `children`, its trigger: one element such as a Button or a row. It opens
 * after 150 ms, faster than a native title, and `toggleable` lets a press open it on touch screens, for info
 * buttons whose only job is the hint. Built on @ui-sdk/react/tooltip (role tooltip, aria-describedby, Escape).
 */
export function Hint({ tip, toggleable, children }: { tip: ReactNode; toggleable?: boolean; children: ReactElement }) {
  // The hint mounts only while it shows: a chart has a hint on every row, and closed ones would only cost the page load.
  const [open, setOpen] = useState(false);
  return (
    <Tooltip delay={150} toggleable={toggleable} open={open} onOpenChange={setOpen}>
      <TooltipTrigger render={children} />
      {open && <TooltipContent className="ds-tooltip" side="top" sideOffset={6} collisionPadding={8}>{tip}</TooltipContent>}
    </Tooltip>
  );
}
