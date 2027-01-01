import type { Layer } from '../../data/types';

/** Stroke icons on a 16 px grid, drawn in currentColor. Decorative by default (aria-hidden). */
const PATHS = {
  plus: <path d="M2 8h12M8 2v12" />,
  minus: <path d="M2 8h12" />,
  search: <><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5 14 14" /></>,
  reseed: <path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3" />,
  recenter: <><circle cx="8" cy="8" r="4.5" /><path d="M8 1v3M8 12v3M1 8h3M12 8h3" /><circle cx="8" cy="8" r=".75" fill="currentColor" /></>,
  swap: <path d="M3 5h10M10 2l3 3-3 3M13 11H3M6 8l-3 3 3 3" />,
  pause: <path d="M5.5 3.5v9M10.5 3.5v9" />,
  rotate: <path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5v3h3" />,
  'arrow-left': <path d="M13.5 8h-11M6.5 4 2.5 8l4 4" />,
  'chevron-down': <path d="M4 6l4 4 4-4" />,
  'chevron-left': <path d="M10 4 6 8l4 4" />,
  'chevron-right': <path d="M6 4l4 4-4 4" />,
  'arrow-right': <path d="M2.5 8h11M9.5 4l4 4-4 4" />,
  focus: <><path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5" /><circle cx="8" cy="8" r="2" /></>,
  check: <path d="M3.5 8.5l3 3 6-7" />,
  close: <path d="M4 4l8 8M12 4l-8 8" />,
  'arrows-h': <path d="M2 8h12M5 5 2 8l3 3M11 5l3 3-3 3" />,
  eye: <><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" /><circle cx="8" cy="8" r="2" /></>,
  external: <path d="M9.5 2.5h4v4M13.5 2.5 8 8M11.5 9.5v4h-9v-9h4" />,
  share: <path d="M8 10V2M5 5l3-3 3 3M5 7.5H3V14h10V7.5h-2" />,
  download: <path d="M8 2v8M5 7l3 3 3-3M3 10.5V14h10v-3.5" />,
  sidebar: <><rect x="2" y="3" width="12" height="10" /><path d="M6.5 3v10" /></>,
  'panel-right': <><rect x="2" y="3" width="12" height="10" /><path d="M9.5 3v10" /></>,
  sun: <><circle cx="8" cy="8" r="2.75" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.06 1.06M11.54 11.54l1.06 1.06M3.4 12.6l1.06-1.06M11.54 4.46l1.06-1.06" /></>,
  moon: <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" />,
  info: <><circle cx="8" cy="8" r="6" /><path d="M8 7v4.5" /><circle cx="8" cy="4.75" r=".75" fill="currentColor" stroke="none" /></>,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 'md', label }: { name: IconName; size?: 'sm' | 'md' | 'lg'; label?: string }) {
  return (
    <svg className={`ds-icon ds-icon--${size}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      {PATHS[name]}
    </svg>
  );
}

/** A small key for each map layer, drawn the way that layer draws its points on the map. */
export function LayerMarker({ layer }: { layer: Layer }) {
  let mark;
  switch (layer) {
    case 'ideology': mark = <circle cx="6" cy="6" r="4.5" fill="currentColor" />; break;
    case 'descriptor': mark = <circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.2 1.6" />; break;
    case 'us-officeholder': mark = <circle cx="6" cy="6" r="2.8" fill="currentColor" />; break;
    case 'us-commentator': mark = <path d="M6 2.6 L9.2 8.2 L2.8 8.2 Z" fill="currentColor" />; break;
    case 'international': mark = <rect x="3.5" y="3.5" width="5" height="5" fill="currentColor" />; break;
    case 'us-historical': mark = <circle cx="6" cy="6" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.5" />; break;
    case 'policy': mark = <rect x="3" y="3" width="6" height="6" transform="rotate(45 6 6)" fill="currentColor" />; break;
    case 'group': mark = <circle cx="6" cy="6" r="4.5" fill="currentColor" fillOpacity=".18" stroke="currentColor" strokeWidth="1.2" />; break;
  }
  return <svg className="ds-icon ds-icon--sm ds-layer-marker" viewBox="0 0 12 12" aria-hidden focusable="false">{mark}</svg>;
}
