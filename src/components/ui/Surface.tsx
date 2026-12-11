import type { CSSProperties, ElementType, HTMLAttributes, ReactNode } from 'react';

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

/** Floating readout that follows the pointer. Text only, never interactive (pointer-events none). */
export function TooltipSurface({ x, y, children }: { x: number; y: number; children?: ReactNode }) {
  return <div className="ds-tooltip" role="tooltip" style={{ left: x, top: y }}>{children}</div>;
}
