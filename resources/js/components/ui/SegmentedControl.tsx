import type { ReactNode } from 'react';
import { SegmentedControl as SdkSegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';

export interface SegmentOption<T> { value: T; label: ReactNode; /** Spoken name when the label is short or visual ("2D" → "Two dimensions"). */ ariaLabel?: string }

/**
 * One choice from a short set, shown as an enamel segment on a brushed track.
 * A radiogroup from @ui-sdk/react/segmented-control: Tab enters on the checked item, arrows move and check.
 * UI SDK values are strings, so number values are matched back to their option.
 */
export function SegmentedControl<T extends string | number>({ options, value, onChange, label, size = 'md' }: {
  options: SegmentOption<T>[]; value: T; onChange: (v: T) => void; label: string; size?: 'sm' | 'md';
}) {
  return (
    <SdkSegmentedControl
      aria-label={label}
      className={`ds-seg ds-seg--${size}`}
      value={String(value)}
      onValueChange={(v) => {
        const o = options.find((x) => String(x.value) === v);
        if (o) onChange(o.value);
      }}>
      {options.map((o) => (
        <SegmentedControlItem key={String(o.value)} value={String(o.value)} aria-label={o.ariaLabel} className="ds-seg-item">
          {o.label}
        </SegmentedControlItem>
      ))}
    </SdkSegmentedControl>
  );
}
