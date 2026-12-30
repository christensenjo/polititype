import type { CSSProperties, ElementType, ReactNode } from 'react';

type Size = '2xs' | 'xs' | 'sm' | 'md' | 'base' | 'lg';

/** Body text. Size and tone come from the type scale; nothing else is set here. */
export function Text({ as: As = 'p', size = 'base', tone = 'default', className, children, title }: {
  as?: ElementType; size?: Size; tone?: 'default' | 'muted'; className?: string; children?: ReactNode; title?: string;
}) {
  const cls = ['ds-text', `ds-text--${size}`, tone === 'muted' ? 'ds-text--muted' : '', className].filter(Boolean).join(' ');
  return <As className={cls} title={title}>{children}</As>;
}

/** Small muted text: captions, footnotes, counts beside a label. */
export function Meta({ as = 'p', className, children, title }: { as?: ElementType; className?: string; children?: ReactNode; title?: string }) {
  return <Text as={as} size="sm" tone="muted" className={['ds-meta', className].filter(Boolean).join(' ')} title={title}>{children}</Text>;
}

/** A number, count, seed or score: IBM Plex Mono with tabular figures. */
export function Num({ children, className }: { children?: ReactNode; className?: string }) {
  return <span className={['ds-num', className].filter(Boolean).join(' ')}>{children}</span>;
}

/** Section tag: sentence-case mono label with a short rule before it ("Layers", "Projection"). */
export function SectionLabel({ as: As = 'h3', children, className }: { as?: ElementType; children?: ReactNode; className?: string }) {
  return <As className={['ds-section', className].filter(Boolean).join(' ')}>{children}</As>;
}

/** A pill-free rectangular tag. `dot` draws a round data-colour mark before the text. */
export function Badge({ tone = 'default', dashed, dot, title, children }: {
  tone?: 'default' | 'warn' | 'ok'; dashed?: boolean; dot?: string; title?: string; children?: ReactNode;
}) {
  const cls = ['ds-badge', tone !== 'default' ? `ds-badge--${tone}` : '', dashed ? 'ds-badge--dashed' : ''].filter(Boolean).join(' ');
  return (
    <span className={cls} title={title}>
      {dot && <span className="ds-dot" style={{ '--mark': dot } as CSSProperties} aria-hidden />}
      {children}
    </span>
  );
}

/** A round data mark (legend dot, compare swatch). The only round thing in the UI, because it is data. */
export function Dot({ color, size = 'md' }: { color: string; size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`ds-dot ds-dot--${size}`} style={{ '--mark': color } as CSSProperties} aria-hidden />;
}
