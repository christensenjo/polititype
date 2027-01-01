import type { InputHTMLAttributes, ReactNode } from 'react';
import { Checkbox as SdkCheckbox } from '@ui-sdk/react/checkbox';
import { Input } from '@ui-sdk/react/input';
import { NumberInput, NumberInputControl, NumberInputDecrement, NumberInputGroup, NumberInputIncrement } from '@ui-sdk/react/number-input';
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from '@ui-sdk/react/password-input';
import { Textarea as SdkTextarea } from '@ui-sdk/react/textarea';
import {
  Select as SdkSelect, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectItemIndicator, SelectLabel,
  SelectTrigger, SelectValue, type ListData,
} from '@ui-sdk/react/select';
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

export interface SelectOption<T extends string = string> { value: T; label: string }
export interface SelectOptionGroup<T extends string = string> { label: string; options: SelectOption<T>[] }

/**
 * One value from a list, in a steel well with a chevron. Built on @ui-sdk/react/select: the trigger is a
 * combobox, the popup a square listbox. Typing on the closed trigger picks the next match, like a native select;
 * Enter, Space or ArrowDown opens the list, arrows, Home, End and typing move in it, Escape closes.
 * Pass flat `options` or named `groups`. `label` names the control; `showLabel` also prints it above.
 */
/** How many of a Select's longest labels size its trigger. */
const SIZERS = 6;

export function Select<T extends string>({ value, onChange, options, groups, label, showLabel, className, disabled }: {
  value: T; onChange: (v: T) => void; options?: SelectOption<T>[]; groups?: SelectOptionGroup<T>[];
  label: string; showLabel?: boolean; className?: string; disabled?: boolean;
}) {
  const flat = groups ? groups.flatMap((g) => g.options) : options ?? [];
  const sizers = flat.length > SIZERS ? [...flat].sort((a, b) => b.label.length - a.label.length).slice(0, SIZERS) : flat;
  const items: ListData<T> = groups ? groups.map((g) => ({ type: 'group' as const, label: g.label, items: g.options })) : flat;
  const item = (o: SelectOption<T>) => (
    <SelectItem<T> key={o.value} value={o.value} className="ds-select-item">
      {o.label}
      <SelectItemIndicator className="ds-select-check"><Icon name="check" size="sm" /></SelectItemIndicator>
    </SelectItem>
  );
  return (
    <SdkSelect<T> items={items} value={value} disabled={disabled} onValueChange={(v) => { if (v !== null) onChange(v as T); }}>
      {showLabel && <SelectLabel render={<span />}>{label}</SelectLabel>}
      <span className={['ds-select', className].filter(Boolean).join(' ')}>
        <SelectTrigger className="ds-select-trigger" aria-label={showLabel ? undefined : label}>
          {/* The longest labels sit in one grid cell, hidden, so the well is as wide as its longest option, like a native
              select. The few longest by length stand in for all of them, so a long list adds no hidden text. */}
          <span className="ds-select-value">
            <SelectValue />
            {sizers.map((o) => <span key={o.value} className="ds-select-sizer" aria-hidden="true">{o.label}</span>)}
          </span>
          <Icon name="chevron-down" size="sm" />
        </SelectTrigger>
      </span>
      <SelectContent className="ds-select-content" align="start" sideOffset={4}>
        {groups
          ? groups.map((g) => (
            <SelectGroup key={g.label} className="ds-select-group">
              <SelectGroupLabel className="ds-select-group-label">{g.label}</SelectGroupLabel>
              {g.options.map(item)}
            </SelectGroup>
          ))
          : flat.map(item)}
      </SelectContent>
    </SdkSelect>
  );
}

/**
 * Search field with the search icon inside its box. `label` is the accessible name. Built on @ui-sdk/react/input:
 * a native search input, so editing, Escape-to-clear and Enter stay the browser's; every native prop passes through.
 */
export function SearchInput({ label, className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue'> & {
  label: string; value?: string; defaultValue?: string;
}) {
  return (
    <span className={['ds-search', className].filter(Boolean).join(' ')}>
      <Icon name="search" size="sm" />
      <Input type="search" aria-label={label} autoComplete="off" enterKeyHint="search" spellCheck={false} {...rest} />
    </span>
  );
}

/**
 * Multi-line text in a steel well that grows with its text. Built on @ui-sdk/react/textarea: a native textarea,
 * so editing and IME input stay the browser's. With `onSubmit`, Enter submits and Shift+Enter starts a new line.
 * `label` is the accessible name.
 */
export function TextArea({ label, value, onChange, onSubmit, placeholder, rows = 3, maxLength, disabled, className }: {
  label: string; value: string; onChange: (value: string) => void; onSubmit?: (value: string) => void;
  placeholder?: string; rows?: number; maxLength?: number; disabled?: boolean; className?: string;
}) {
  return (
    <SdkTextarea className={['ds-textarea', className].filter(Boolean).join(' ')} aria-label={label} value={value}
      onValueChange={(v) => onChange(v)} autoResize rows={rows} placeholder={placeholder} maxLength={maxLength} disabled={disabled}
      {...(onSubmit ? { onSubmit: (v: string) => onSubmit(v), submitShortcut: 'enter' as const } : {})} />
  );
}

/**
 * A secret such as an API key, hidden like a password, with a toggle that shows it. Built on
 * @ui-sdk/react/password-input: a native input whose type follows the toggle (a button with aria-pressed),
 * hidden again when the page is hidden. Password managers, autocorrect and spellcheck stay off.
 * `label` is the accessible name; Enter runs `onSubmit`.
 */
export function KeyInput({ label, value, onChange, onSubmit, placeholder, disabled, invalid, describedBy }: {
  label: string; value: string; onChange: (value: string) => void; onSubmit?: () => void;
  placeholder?: string; disabled?: boolean; invalid?: boolean; describedBy?: string;
}) {
  return (
    <PasswordInput className="ds-key" value={value} onValueChange={(v) => onChange(v)} autoComplete="off" disabled={disabled}>
      <PasswordInputControl aria-label={label} placeholder={placeholder} spellCheck={false} autoCapitalize="off" autoCorrect="off"
        data-1p-ignore data-lpignore="true" aria-invalid={invalid || undefined} aria-describedby={describedBy}
        onKeyDown={(e) => { if (e.key === 'Enter' && onSubmit) { e.preventDefault(); onSubmit(); } }} />
      <PasswordInputToggle className="ds-btn ds-btn--ghost ds-btn--sm ds-btn--icon ds-key-toggle" aria-label="Show key">
        <Icon name="eye" size="sm" />
      </PasswordInputToggle>
    </PasswordInput>
  );
}

/**
 * A whole number in a steel well between previous and next buttons. Built on @ui-sdk/react/number-input: the
 * field takes typing and arrow keys, each button steps once and repeats while held, and the value stays within
 * `min` and `max`. `label` is the accessible name; the buttons are named from it.
 */
export function NumberField({ label, value, onChange, min, max, disabled, className }: {
  label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; disabled?: boolean; className?: string;
}) {
  return (
    <NumberInput className={['ds-number', className].filter(Boolean).join(' ')} value={value} min={min} max={max} step={1} disabled={disabled}
      format={{ useGrouping: false, maximumFractionDigits: 0 }} onValueChange={(v) => { if (v !== null) onChange(v); }}>
      <NumberInputGroup className="ds-number-group">
        <NumberInputDecrement className="ds-btn ds-btn--ghost ds-btn--sm ds-btn--icon" aria-label={`Previous ${label.toLowerCase()}`}>
          <Icon name="chevron-left" size="sm" />
        </NumberInputDecrement>
        <NumberInputControl className="ds-number-input" aria-label={label} />
        <NumberInputIncrement className="ds-btn ds-btn--ghost ds-btn--sm ds-btn--icon" aria-label={`Next ${label.toLowerCase()}`}>
          <Icon name="chevron-right" size="sm" />
        </NumberInputIncrement>
      </NumberInputGroup>
    </NumberInput>
  );
}
