import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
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
  /** Text colour on a `mark` button's fill, such as FAMILY_ON_COLOR[family]. */
  onColor?: string;
  type?: 'button' | 'submit' | 'reset';
  /** Receives the click and `{ source }`. Return a Promise to hold the button pending until it settles. */
  onClick?: SdkButtonProps['onClick'];
  children?: ReactNode;
}

/** Press behavior, disabled handling and pending state come from @ui-sdk/react/button; the look is ui.css. */
export function Button({ variant = 'default', size = 'md', icon, label, color, onColor, children, className, style, type = 'button', ...rest }: ButtonProps) {
  const cls = ['ds-btn', `ds-btn--${variant}`, `ds-btn--${size}`, !children && icon ? 'ds-btn--icon' : '', className].filter(Boolean).join(' ');
  const st = color ? ({ ...style, '--mark': color, ...(onColor ? { '--on-mark': onColor } : {}) } as CSSProperties) : style;
  return (
    <SdkButton type={type} className={cls} style={st} aria-label={label} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} />}
      {children}
    </SdkButton>
  );
}
