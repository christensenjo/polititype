import { Slider, SliderControl, SliderThumb, SliderTrack } from '@ui-sdk/react/slider';

/**
 * A stance score on the -2..+2 scale: a brushed rail with a tick at neutral and a round ink thumb.
 * Built on @ui-sdk/react/slider: the thumb holds a native range input, so arrows, Page Up/Down, Home and End
 * work, and screen readers announce the signed value. `onChange` fires while dragging, `onCommit` once on release.
 */
export function ScoreSlider({ value, onChange, onCommit, label, min = -2, max = 2, step = 0.5, disabled }: {
  value: number; onChange: (value: number) => void; onCommit?: (value: number) => void; label: string;
  min?: number; max?: number; step?: number; disabled?: boolean;
}) {
  return (
    <Slider<number> className="ds-slider" value={value} min={min} max={max} step={step} disabled={disabled}
      format={{ signDisplay: 'exceptZero', maximumFractionDigits: 1 }}
      onValueChange={(v) => onChange(v)} onValueCommit={(v) => onCommit?.(v)}>
      <SliderControl className="ds-slider-control">
        <SliderTrack className="ds-slider-track">
          <span className="ds-slider-mid" aria-hidden="true" />
          <SliderThumb className="ds-slider-thumb" aria-label={label} />
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}
