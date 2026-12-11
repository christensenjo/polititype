import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface SegmentOption<T> { value: T; label: ReactNode; /** Spoken name when the label is short or visual ("2D" → "Two dimensions"). */ ariaLabel?: string }

/** Arrow keys, Home and End move between items; returns the index to go to, or null. */
function nextIndex(ev: KeyboardEvent, i: number, n: number) {
  switch (ev.key) {
    case 'ArrowRight': case 'ArrowDown': return (i + 1) % n;
    case 'ArrowLeft': case 'ArrowUp': return (i - 1 + n) % n;
    case 'Home': return 0;
    case 'End': return n - 1;
    default: return null;
  }
}

/**
 * One choice from a short set, shown as an enamel segment on a brushed track.
 * A radiogroup: Tab enters on the selected item, arrows move and select.
 */
export function SegmentedControl<T extends string | number>({ options, value, onChange, label, size = 'md' }: {
  options: SegmentOption<T>[]; value: T; onChange: (v: T) => void; label: string; size?: 'sm' | 'md';
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div role="radiogroup" aria-label={label} className={`ds-seg ds-seg--${size}`}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on} aria-label={o.ariaLabel}
            tabIndex={on ? 0 : -1} className="ds-seg-item"
            onClick={() => onChange(o.value)}
            onKeyDown={(ev) => {
              const j = nextIndex(ev, i, options.length);
              if (j === null) return;
              ev.preventDefault();
              onChange(options[j].value);
              refs.current[j]?.focus();
            }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
