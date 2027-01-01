import { useMemo, useState, type CSSProperties } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover';
import { useDataset } from '../data';
import type { Entity } from '../data/types';
import { FAMILY_COLOR } from '../lib/colors';
import { GLYPH_STYLE, entityGlyph, glyphLayout, termGlyph, type GlyphData, type GlyphLayout, type GlyphStyle } from '../lib/glyph';
import { HEADSHOTS } from '../lib/headshots';
import { isPerson } from '../lib/layers';
import type { GlossaryTerm } from '../lib/vocab';
import { Icon, Meta } from './ui';

/** Rendered sizes in px: list cards, compare rows, the detail header. */
const PX = { sm: 36, md: 44, lg: 72 } as const;
export type VisualSize = keyof typeof PX;
type Kind = Entity['layer'] | 'term';

/**
 * The picture for an entry: a person's photo (or initials when there is no free photo), and a stance fingerprint
 * glyph for everything else. Glyphs are decorative (aria-hidden); a photo's alt text is the person's name.
 */
export function EntityVisual({ subject, size = 'sm', glyph = GLYPH_STYLE, className }: {
  subject: Entity | GlossaryTerm; size?: VisualSize; glyph?: GlyphStyle; className?: string;
}) {
  const { byId, dimensions } = useDataset();
  const px = PX[size];
  const isEntity = 'layer' in subject;
  const data = useMemo(
    () => (isEntity ? entityGlyph(subject) : termGlyph(subject, byId, dimensions.length)),
    [isEntity, subject, byId, dimensions.length],
  );
  const cls = (k: string) => ['ev', `ev--${size}`, k, className].filter(Boolean).join(' ');
  if (isEntity && isPerson(subject.layer)) {
    const photo = HEADSHOTS.get(subject.id);
    if (photo) {
      return <img className={cls('ev--photo')} src={photo.file} alt={subject.label} width={px} height={px} loading="lazy" decoding="async" />;
    }
    return <Initials label={subject.label} color={FAMILY_COLOR[subject.family]} px={px} className={cls('ev--initials')} />;
  }
  const kind: Kind = isEntity && !subject.result ? subject.layer : 'term';
  const color = data.family ? FAMILY_COLOR[data.family] : 'var(--muted)';
  const layout = glyphLayout(dimensions);
  const Draw = DRAW[glyph];
  return (
    <svg className={cls(`ev--glyph ev--${glyph}`)} viewBox="0 0 100 100" width={px} height={px} style={{ color } as CSSProperties} aria-hidden="true" focusable="false">
      <Draw data={data} layout={layout} kind={kind} />
    </svg>
  );
}

/** First letters of the first and last name, skipping suffixes ("Robert F. Kennedy Jr." is RK). */
const initials = (label: string) => {
  const words = label.split(/\s+/).filter((w) => !/^(jr|sr|ii|iii)\.?$/i.test(w) && /\p{L}/u.test(w));
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '?')[0]).toUpperCase();
};

function Initials({ label, color, px, className }: { label: string; color: string; px: number; className: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" width={px} height={px} style={{ color } as CSSProperties} aria-hidden="true" focusable="false">
      <circle className="ev-init-bg" cx="50" cy="50" r="49" />
      <circle className="ev-init-ring" cx="50" cy="50" r="48.5" vectorEffect="non-scaling-stroke" />
      <text className="ev-init-text" x="50" y="51" textAnchor="middle" dominantBaseline="central" fontSize="38">{initials(label)}</text>
    </svg>
  );
}

// ───────────────────────────────────────── Glyph styles
interface DrawProps { data: GlyphData; layout: GlyphLayout; kind: Kind }
const C = 50;
const pt = (a: number, r: number) => `${(C + r * Math.sin(a)).toFixed(2)} ${(C - r * Math.cos(a)).toFixed(2)}`;
/** −1..1 to a radius between `lo` and `hi`. */
const radius = (v: number, lo: number, hi: number) => lo + ((v + 1) / 2) * (hi - lo);
const isCore = (w: number) => w > 1;

/** The map's layer marker in the middle, so a glyph also says what kind of entry it is. */
function Hub({ kind, r }: { kind: Kind; r: number }) {
  const s = { vectorEffect: 'non-scaling-stroke' as const };
  switch (kind) {
    case 'ideology': return <circle className="ev-hub" cx={C} cy={C} r={r} />;
    case 'descriptor': return <circle className="ev-hub-ring ev-dashed" cx={C} cy={C} r={r} {...s} />;
    case 'policy': return <rect className="ev-hub" x={C - r * 0.75} y={C - r * 0.75} width={r * 1.5} height={r * 1.5} transform={`rotate(45 ${C} ${C})`} />;
    case 'group': return <circle className="ev-hub-ring ev-hub-soft" cx={C} cy={C} r={r} {...s} />;
    default: return <circle className="ev-hub-ring" cx={C} cy={C} r={r * 0.6} {...s} />;
  }
}

function Frame({ derived }: { derived: boolean }) {
  return <circle className={`ev-frame${derived ? ' ev-dashed' : ''}`} cx={C} cy={C} r={48.5} vectorEffect="non-scaling-stroke" />;
}

/** Wedges around a hub. Length runs from the − pole (short) to the + pole (long); defining tenets are solid. */
function Petals({ data, layout, kind }: DrawProps) {
  const half = layout.slot * 0.42, r0 = 12;
  return (
    <>
      <Frame derived={data.derived} />
      <circle className="ev-mid" cx={C} cy={C} r={radius(0, 21, 47)} vectorEffect="non-scaling-stroke" />
      {layout.order.map((i, p) => {
        const v = data.vals[i], a = layout.angle[p];
        if (v === null) return <circle key={i} className="ev-none" cx={C + 17 * Math.sin(a)} cy={C - 17 * Math.cos(a)} r={1.8} />;
        const r1 = radius(v, 21, 47);
        const d = `M${pt(a - half, r0)}L${pt(a - half, r1)}A${r1} ${r1} 0 0 1 ${pt(a + half, r1)}L${pt(a + half, r0)}A${r0} ${r0} 0 0 0 ${pt(a - half, r0)}Z`;
        return <path key={i} className={isCore(data.w[i]) ? 'ev-core' : 'ev-axis'} d={d} />;
      })}
      <Hub kind={kind} r={7} />
    </>
  );
}

/** One smooth outline through every axis (a closed Catmull-Rom curve), pulled in to the hub where there is no stance. */
function Bloom({ data, layout, kind }: DrawProps) {
  const pts = layout.order.map((i, p) => {
    const v = data.vals[i], a = layout.angle[p];
    const r = v === null ? 13 : radius(v, 20, 46);
    return { x: C + r * Math.sin(a), y: C - r * Math.cos(a), core: v !== null && isCore(data.w[i]) };
  });
  const n = pts.length;
  let d = `M${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let k = 0; k < n; k++) {
    const p0 = pts[(k - 1 + n) % n], p1 = pts[k], p2 = pts[(k + 1) % n], p3 = pts[(k + 2) % n];
    const c1 = [p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6], c2 = [p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6];
    d += `C${c1.map((x) => x.toFixed(2)).join(' ')} ${c2.map((x) => x.toFixed(2)).join(' ')} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return (
    <>
      <Frame derived={data.derived} />
      <path className="ev-blob" d={`${d}Z`} vectorEffect="non-scaling-stroke" />
      {pts.map((p, k) => p.core && <circle key={k} className="ev-core" cx={p.x} cy={p.y} r={3.6} />)}
      <Hub kind={kind} r={5} />
    </>
  );
}

/** One bar per axis, grouped: up toward the + pole, down toward the − pole. Defining tenets are solid. */
function Strip({ data, layout }: DrawProps) {
  const groups = layout.groupStart.length, n = layout.order.length, x0 = 8, span = 84;
  const step = span / (n + (groups - 1) * 0.8);
  const x = (p: number) => x0 + (p + layout.groupStart.filter((s) => s <= p).length * 0.8 - 0.8) * step;
  return (
    <>
      <rect className={`ev-frame${data.derived ? ' ev-dashed' : ''}`} x={1.5} y={1.5} width={97} height={97} vectorEffect="non-scaling-stroke" />
      <line className="ev-mid" x1={x0} x2={x0 + span} y1={C} y2={C} vectorEffect="non-scaling-stroke" />
      {layout.order.map((i, p) => {
        const v = data.vals[i];
        if (v === null) return <rect key={i} className="ev-none" x={x(p) + step * 0.2} y={C - 1.2} width={step * 0.6} height={2.4} />;
        const h = Math.max(3, Math.abs(v) * 40);
        return <rect key={i} className={isCore(data.w[i]) ? 'ev-core' : 'ev-axis'} x={x(p) + step * 0.1} y={v >= 0 ? C - h : C} width={step * 0.8} height={h} />;
      })}
    </>
  );
}

const DRAW: Record<GlyphStyle, (p: DrawProps) => React.JSX.Element> = { petals: Petals, bloom: Bloom, strip: Strip };

/** The entry's picture, with a small info button on a person's photo that opens its credit. */
export function CreditedVisual({ subject, size = 'sm', className }: { subject: Entity | GlossaryTerm; size?: VisualSize; className?: string }) {
  const [open, setOpen] = useState(false);
  const photo = 'layer' in subject && isPerson(subject.layer) ? HEADSHOTS.get(subject.id) : undefined;
  const visual = <EntityVisual subject={subject} size={size} className={className} />;
  if (!photo) return visual;
  return (
    <span className="photo-credited">
      {visual}
      <Popover key={subject.id} open={open} onOpenChange={setOpen} openOnHover delay={150} closeDelay={200} modal={false}>
        <PopoverTrigger className="ds-btn ds-btn--sm ds-btn--icon photo-info" aria-label={"Photo credit for " + subject.label}
          onFocus={(ev) => { if (ev.currentTarget.matches(':focus-visible')) setOpen(true); }}>
          <Icon name="info" size="sm" />
        </PopoverTrigger>
        <PopoverContent className="ds-tooltip photo-credit-pop" aria-label={"Photo credit for " + subject.label}
          side="bottom" align="start" sideOffset={6} collisionPadding={8}>
          <div>Photo: {photo.author}</div>
          {photo.attribution && photo.attribution !== photo.author && <div>{photo.attribution}</div>}
          <div>
            <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a>
            {' · '}<a href={photo.source} target="_blank" rel="noreferrer" title={photo.title}>via Wikimedia Commons</a>
          </div>
          <div className="photo-credit-change">Cropped and resized.</div>
          <div className="photo-credit-all"><a href="/method#photo-credits">All photo credits</a></div>
        </PopoverContent>
      </Popover>
    </span>
  );
}

/** A short credit on Glossary list cards, where the photo is too small for an info button. */
export function PhotoCredit({ id }: { id: string }) {
  const photo = HEADSHOTS.get(id);
  if (!photo) return null;
  const full = 'Photo: ' + photo.author + ' · ' + photo.license;
  const title = full + (photo.attribution && photo.attribution !== photo.author ? '\n' + photo.attribution : '') + '\nvia Wikimedia Commons';
  return (
    <Meta className="photo-credit" title={title}>
      <a className="photo-credit-author" href={photo.source} target="_blank" rel="noreferrer" title={title}>Photo: {photo.author}</a>
      <span className="photo-credit-license">
        {' · '}<a href={photo.licenseUrl} target="_blank" rel="noreferrer" title={title}>{photo.license}</a>
      </span>
    </Meta>
  );
}
