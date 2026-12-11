import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * default: steel control. primary: ink fill. ghost: no fill until hover. link: underlined ink text.
   * row: a whole list row as one press target (no chrome, full width, brushed on hover); lay out its children with className.
   */
  variant?: 'default' | 'primary' | 'ghost' | 'link' | 'row';
  size?: 'sm' | 'md';
  /** Leading icon. For an icon-only button pass `label` and no children. */
  icon?: IconName;
  /** Accessible name. Required when there are no children. */
  label?: string;
  children?: ReactNode;
}

export function Button({ variant = 'default', size = 'md', icon, label, children, className, type = 'button', ...rest }: ButtonProps) {
  const cls = ['ds-btn', `ds-btn--${variant}`, `ds-btn--${size}`, !children && icon ? 'ds-btn--icon' : '', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} aria-label={label} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} />}
      {children}
    </button>
  );
}
