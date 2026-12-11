import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Button as SdkButton, type ButtonProps as SdkButtonProps } from '@ui-sdk/react/button';
import { Icon, type IconName } from './Icon';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'type'> {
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
  type?: 'button' | 'submit' | 'reset';
  /** Receives the click and `{ source }`. Return a Promise to hold the button pending until it settles. */
  onClick?: SdkButtonProps['onClick'];
  children?: ReactNode;
}

/** Press behavior, disabled handling and pending state come from @ui-sdk/react/button; the look is ui.css. */
export function Button({ variant = 'default', size = 'md', icon, label, children, className, type = 'button', ...rest }: ButtonProps) {
  const cls = ['ds-btn', `ds-btn--${variant}`, `ds-btn--${size}`, !children && icon ? 'ds-btn--icon' : '', className].filter(Boolean).join(' ');
  return (
    <SdkButton type={type} className={cls} aria-label={label} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} />}
      {children}
    </SdkButton>
  );
}
