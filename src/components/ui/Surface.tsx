import type { CSSProperties, ElementType, HTMLAttributes, ReactNode } from 'react';
import { Tooltip, TooltipContent } from '@ui-sdk/react/tooltip';

/**
 * Enamel panel with a hairline edge. `accent` draws a data-colour rule on top (a family colour);
 * `elevation="pop"` floats it over the map; `inset="sm"` is the tight padding for map overlays; `selected` outlines it in ink.
 */
export function Card({ as: As = 'div', accent, elevation = 'flat', inset = 'md', selected, className, children, ...rest }: HTMLAttributes<HTMLElement> & {
  as?: ElementType; accent?: string; elevation?: 'flat' | 'pop'; inset?: 'sm' | 'md'; selected?: boolean; open?: boolean; children?: ReactNode;
}) {
  const cls = ['ds-card', inset === 'sm' ? 'ds-card--inset-sm' : '', accent ? 'ds-card--accent' : '', elevation === 'pop' ? 'ds-card--pop' : '', selected ? 'ds-card--selected' : '', className].filter(Boolean).join(' ');
  return <As {...rest} className={cls} style={accent ? ({ '--card-accent': accent } as CSSProperties) : undefined}>{children}</As>;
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
