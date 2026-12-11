import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { Checkbox as SdkCheckbox } from '@ui-sdk/react/checkbox';
import { Icon } from './Icon';

/**
 * A square box inside its label, so the whole row is the hit area. Built on @ui-sdk/react/checkbox:
 * a button with role checkbox and aria-checked, Space toggles, plus a hidden native input for forms.
 */
export function Checkbox({ checked, onChange, children, size = 'md', title, trailing, disabled }: {
  checked: boolean; onChange: (checked: boolean) => void; children: ReactNode;
  size?: 'sm' | 'md'; title?: string; trailing?: ReactNode; disabled?: boolean;
}) {
  return (
    <label className={`ds-check ds-check--${size}`} title={title}>
      <SdkCheckbox className="ds-check-box" checked={checked} disabled={disabled} onCheckedChange={(c) => onChange(c === true)} />
      <span className="ds-check-label">{children}</span>
      {trailing}
    </label>
  );
}

/** Native select in a steel well with a chevron. Every native prop passes through. */
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={['ds-select', className].filter(Boolean).join(' ')}>
      <select {...rest}>{children}</select>
      <Icon name="chevron-down" size="sm" />
    </span>
  );
}

/** Search field with the search icon inside its box. `label` is the accessible name. */
export function SearchInput({ label, className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string }) {
  return (
    <span className={['ds-search', className].filter(Boolean).join(' ')}>
      <Icon name="search" size="sm" />
      <input type="search" aria-label={label} autoComplete="off" enterKeyHint="search" spellCheck={false} {...rest} />
    </span>
  );
}
