import type { ButtonHTMLAttributes, CSSProperties, MouseEvent, ReactNode } from 'react';
import { Button as SdkButton, type ButtonProps as SdkButtonProps } from '@ui-sdk/react/button';
import { Icon, type IconName } from './Icon';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'type' | 'color'> {
  /**
   * default: steel control. primary: ink fill. ghost: no fill until hover. link: underlined ink text.
   * row: a whole list row as one press target (no chrome, full width, brushed on hover); lay out its children with className.
   * mark: a data mark filled with `color` (a family colour), like a segment of a stacked bar; position it with className.
   */
  variant?: 'default' | 'primary' | 'ghost' | 'link' | 'row' | 'mark';
  size?: 'sm' | 'md';
  /** Leading icon. For an icon-only button pass `label` and no children. */
  icon?: IconName;
  /** Accessible name. Required when there are no children. */
  label?: string;
  /** Fill of a `mark` button: a data colour such as FAMILY_COLOR[family]. */
  color?: string;
  type?: 'button' | 'submit' | 'reset';
  /** Receives the click and `{ source }`. Return a Promise to hold the button pending until it settles. */
  onClick?: SdkButtonProps['onClick'];
  children?: ReactNode;
}

/** Press behavior, disabled handling and pending state come from @ui-sdk/react/button; the look is ui.css. */
export function Button({ variant = 'default', size = 'md', icon, label, color, children, className, style, type = 'button', ...rest }: ButtonProps) {
  const cls = ['ds-btn', `ds-btn--${variant}`, `ds-btn--${size}`, !children && icon ? 'ds-btn--icon' : '', className].filter(Boolean).join(' ');
  const st = color ? ({ ...style, '--mark': color } as CSSProperties) : style;
  return (
    <SdkButton type={type} className={cls} style={st} aria-label={label} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} />}
      {children}
    </SdkButton>
  );
}

export interface LinkButtonProps {
  href: string;
  variant?: 'default' | 'primary' | 'ghost';
  size?: 'sm' | 'md';
  icon?: IconName;
  /** Accessible name. Required when there are no children. */
  label?: string;
  /** Opens another site in a new tab, marked with the external icon after the text. */
  external?: boolean;
  /** A plain click calls this instead of loading `href`; a click that opens a new tab or window still loads it. */
  onNavigate?: () => void;
  title?: string;
  className?: string;
  children?: ReactNode;
}

/** Navigation drawn as a Button: a real link, so it opens in a new tab as usual. Use Button for actions. */
export function LinkButton({ href, variant = 'default', size = 'md', icon, label, external, onNavigate, title, className, children }: LinkButtonProps) {
  const cls = ['ds-btn', `ds-btn--${variant}`, `ds-btn--${size}`, !children && icon ? 'ds-btn--icon' : '', className].filter(Boolean).join(' ');
  const click = (ev: MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigate || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    onNavigate();
  };
  return (
    <a href={href} className={cls} aria-label={label} title={title} onClick={click}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} />}
      {children}
      {external && <Icon name="external" size="sm" label="(opens in a new tab)" />}
    </a>
  );
}
