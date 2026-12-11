/**
 * The Polititype logo: mark + lowercase wordmark, all in currentColor.
 *
 * Mark "J2": a stout column whose base trails off into a two-square thought bubble.
 * To change it, edit the rects below (viewBox 0 0 64 64) and re-export brand/ + public/favicon.svg.
 * Source files and usage rules live in brand/.
 */
export function LogoMark({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg className="logo-mark" viewBox="0 0 64 64" width={size} height={size} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <g fill="currentColor">
        <rect x="18.75" y="4" width="44" height="6" />
        <rect x="21.75" y="10" width="38" height="3" />
        <rect x="23.75" y="12" width="7" height="22" />
        <rect x="37.25" y="12" width="7" height="22" />
        <rect x="50.75" y="12" width="7" height="22" />
        <rect x="21.75" y="33" width="38" height="3" />
        <rect x="18.75" y="36" width="44" height="6" />
        <rect x="8.25" y="45.5" width="8.5" height="8.5" />
        <rect x="1.25" y="54.5" width="5.5" height="5.5" />
      </g>
    </svg>
  );
}

export function Logo({ tagline }: { tagline?: string }) {
  return (
    <div className="logo">
      <LogoMark />
      <span className="logo-word">polititype</span>
      {tagline && <span className="logo-tagline">{tagline}</span>}
    </div>
  );
}
