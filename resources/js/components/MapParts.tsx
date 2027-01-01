import type { Entity } from '../data/types';
import { useDataset } from '../data';
import type { AxisInfo } from '../lib/axes';
import { Dot, Icon, Num } from './ui';

// The map's shared pieces: what other components name and draw beside the map. The map itself, with D3, is MapView,
// which loads on its own, only on the pages that draw it.

export interface Placed { e: Entity; p: number[] }
/**
 * One person's approximate placement, the visitor's own or a shared result: the id `onSelect` receives for its mark,
 * its label, a position, the radius of its rough area in map units, and the ids it is closest to.
 */
export interface YouOverlay { id: string; label: string; p: number[]; radius: number; near: string[] }
/** The overlay id of the visitor's own mark, and of a shared result's. */
export const YOU_ID = '__you';
export const SHARED_ID = '__shared';
/** Pixels along each edge that floating panels cover. */
export interface Frame { left: number; right: number; top: number; bottom: number }

/** A placement's mark ("You (approximate)" or a shared result) as a legend key: a ringed ink dot inside its shaded area. */
export function YouMarker() {
  return (
    <svg className="ds-icon ds-icon--sm ds-layer-marker" viewBox="0 0 12 12" aria-hidden focusable="false">
      <circle cx="6" cy="6" r="5.5" className="you-halo" /><circle cx="6" cy="6" r="2.6" className="you-dot" />
    </svg>
  );
}

/** Explains what each MDS axis means, derived from correlations with the stance axes. Shown in the Projection explainer. */
export function AxisKey({ axes }: { axes: AxisInfo[] }) {
  return (
    <>
      {axes.map((a, k) => (
        <div key={k} className="ak-row">
          <div className="ak-head"><b>Dim {k + 1}</b> <span className="muted">{k === 0 ? '(horizontal)' : k === 1 ? '(vertical)' : '(depth)'} · explains <Num>{Math.round(a.share * 100)}%</Num> of stance variation</span></div>
          <div className="ak-poles"><span>{a.low.join(' · ')}</span><span className="ak-arrow"><Icon name="arrows-h" size="sm" /></span><span>{a.high.join(' · ')}</span></div>
          <div className="ak-terms muted">e.g. {a.lowTerms.join(', ')} ⟷ {a.highTerms.join(', ')}</div>
          <div className="ak-top muted" title="Correlation between this MDS axis and each stance axis">
            {a.top.map((t) => `${t.label} ${t.r > 0 ? '+' : '−'}${Math.abs(t.r).toFixed(2)}`).join(' · ')}
          </div>
        </div>
      ))}
      <p className="ak-note muted">Labels are computed from the data: the stance axes each dimension correlates with most. Which end is “low” is arbitrary.</p>
    </>
  );
}

/** The colour scale for "Color by" an axis: the axis name, the diverging bar between its poles, and the no-stance swatch. */
export function AxisColorLegend({ i }: { i: number }) {
  const d = useDataset().dimensions[i];
  return (
    <div className="dim-legend">
      <div className="dl-title">{d.label}</div>
      <div className="dl-bar" />
      <div className="dl-ends"><span>{d.neg}</span><span>{d.pos}</span></div>
      <div className="dl-na"><Dot color="var(--faint)" size="sm" /> no stance</div>
    </div>
  );
}
