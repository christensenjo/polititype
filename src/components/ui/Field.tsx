import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';
import { Icon } from './Icon';

/** A real checkbox input drawn as a square box, inside its label, so the whole row is the hit area. */
export function Checkbox({ checked, onChange, children, size = 'md', title, trailing, disabled }: {
  checked: boolean; onChange: (checked: boolean) => void; children: ReactNode;
  size?: 'sm' | 'md'; title?: string; trailing?: ReactNode; disabled?: boolean;
}) {
  return (
    <label className={`ds-check ds-check--${size}`} title={title}>
      <input type="checkbox" className="ds-check-box" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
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
