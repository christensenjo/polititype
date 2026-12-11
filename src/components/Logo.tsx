/**
 * The Ideoscope logo: mark + lowercase wordmark, all in currentColor.
 *
 * The mark is still being chosen. To swap it, replace the children of <LogoMark>
 * below (viewBox 0 0 64 64), then copy the same shapes into public/favicon.svg.
 * Placeholder: mark "1a", a magnifying glass whose handle is a thought bubble's trailing dots.
 */
export function LogoMark({ size = 22, title }: { size?: number; title?: string }) {
  return (
    <svg className="logo-mark" viewBox="0 0 64 64" width={size} height={size} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <circle cx="26" cy="26" r="17" fill="none" stroke="currentColor" strokeWidth="6" />
      <circle cx="46.5" cy="46.5" r="5.5" fill="currentColor" />
      <circle cx="57" cy="57" r="3.5" fill="currentColor" />
    </svg>
  );
}

export function Logo({ tagline }: { tagline?: string }) {
  return (
    <div className="logo">
      <LogoMark />
      <span className="logo-word">ideoscope</span>
      {tagline && <span className="logo-tagline">{tagline}</span>}
    </div>
  );
}
