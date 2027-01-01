import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import * as d3 from 'd3';
import type { Entity } from '../data/types';
import { FAMILY_COLOR } from '../lib/colors';
import { affinity, distance, rankAgainst } from '../lib/vectors';
import { useDataset } from '../data';
import type { AxisInfo } from '../lib/axes';
import { Button, Dot, Icon, Num, TooltipSurface } from './ui';

export interface Placed { e: Entity; p: number[] }
/**
 * One person's approximate placement, the visitor's own or a shared result: the id `onSelect` receives for its mark,
 * its label, a position, the radius of its rough area in map units, and the ids it is closest to.
 */
export interface YouOverlay { id: string; label: string; p: number[]; radius: number; near: string[] }
/** The overlay id of the visitor's own mark, and of a shared result's. */
export const YOU_ID = '__you';
export const SHARED_ID = '__shared';

interface Props {
  points: Placed[];
  dims: 2 | 3;
  colorBy: 'family' | number;
  selectedId: string | null;
  highlight: string;
  labelOverlays: boolean;
  /** Stance-distance units per map unit (MDS only); null when the projection isn't to scale. */
  unit: number | null;
  /** MDS axis interpretations (null for UMAP/t-SNE, whose axes carry no meaning). */
  axes: AxisInfo[] | null;
  you?: YouOverlay | null;
  onSelect: (id: string | null) => void;
  /** Pixels along each edge that floating panels cover. The map centres in the rest and places its labels and buttons there. */
  frame?: Frame;
  /** 3D auto-rotation speed, a multiple of the default; 0 keeps the cloud still. */
  spinSpeed?: number;
  /** The entry a "Compare with…" pick started from; a click on another point picks it (the page handles that in onSelect). */
  pickFrom?: string | null;
  /** Opens Compare with the pair: a right-click, or C, on a second point while one is selected. */
  onCompare?: (a: string, b: string) => void;
  /** Each new value glides the view to the selected item and zooms in around it; 0 does nothing. */
  focusKey?: number;
}
export interface Frame { left: number; right: number; top: number; bottom: number }
const NO_FRAME: Frame = { left: 0, right: 0, top: 0, bottom: 0 };
/** The zoom "Focus on map" settles at around the selected item. */
const FOCUS_ZOOM = 2;
const ORIGIN = [0, 0, 0];
/** 3D auto-rotation steps per second, and how often its labels are re-placed while it spins. */
const SPIN_FPS = 30;
const LABEL_EVERY_MS = 250;
/** Fields the visitor types into: while one outside the map has focus, the rotation holds. */
const TEXT_ENTRY = 'textarea, [contenteditable=""], [contenteditable="true"], input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit])';

// Diverging "color by axis" scale, built from the --div-* tokens in tokens.css.
let dimScale: (v: number) => string;
function getDimScale() {
  if (!dimScale) {
    const css = typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
    const tok = (n: string) => css?.getPropertyValue(n).trim() ?? '';
    const stops = ['--div-neg-2', '--div-neg-1', '--div-0', '--div-pos-1', '--div-pos-2'].map(tok);
    dimScale = d3.scaleLinear<string>().domain([-1, -0.5, 0, 0.5, 1]).range(stops).interpolate(d3.interpolateLab);
  }
  return dimScale;
}
/** Scale numbers, with a true minus sign (−) rather than a hyphen. */
const fmt = (v: number) => (Math.abs(v) < 1e-9 ? '0' : (+v.toFixed(3) + '').replace('-', '−'));

// ───────────────────────────────────────── Label placement
// Labels never overlap each other or another point. Each label tries right, left, above, below, then the diagonals,
// in priority order (selected, search match, ideology, group, descriptor, then people and policies). A label
// with no free spot is left off; zooming in spreads the points and brings it back. Hover still names every point.
type Anchor = 'start' | 'middle' | 'end';
interface LabelSpot { x: number; y: number; anchor: Anchor }
/** Label sizes in px at the default 16px root font size. They scale with the root, like the rem type tokens. */
const LABEL_PX: Record<Entity['layer'], number> = {
  ideology: 13, group: 12, descriptor: 12, 'us-officeholder': 12, 'us-commentator': 12, 'us-historical': 12, international: 12, policy: 12,
};
/** No label is drawn smaller than this, in px at the default root size (0.75rem, the smallest type token). */
const LABEL_FLOOR_PX = 12;
/**
 * The root font size as a multiple of the default 16px, and the px sizes of the type tokens the map's SVG text
 * uses, so labels follow the visitor's browser font size and collision boxes measure the sizes drawn.
 */
interface TypeSizes { rem: number; sm: number; xs: number }
const DEFAULT_TYPE: TypeSizes = { rem: 1, sm: 14, xs: 12 };
function readTypeSizes(): TypeSizes {
  const css = getComputedStyle(document.documentElement);
  const root = parseFloat(css.fontSize) || 16;
  const tok = (name: string, fallback: number) => {
    const v = css.getPropertyValue(name).trim(), n = parseFloat(v);
    return !Number.isFinite(n) ? fallback * (root / 16) : v.endsWith('rem') ? n * root : n;
  };
  return { rem: root / 16, sm: tok('--text-sm', DEFAULT_TYPE.sm), xs: tok('--text-xs', DEFAULT_TYPE.xs) };
}
/** A label's drawn size: its layer's size, shrunk with depth in 3D (`k`), never below the floor. */
const labelPx = (layer: Entity['layer'], k: number, rem: number) => rem * Math.max(LABEL_PX[layer] * k, LABEL_FLOOR_PX);
const LABEL_RANK: Record<Entity['layer'], number> = {
  ideology: 2, group: 3, descriptor: 4, 'us-officeholder': 5, 'us-commentator': 5, 'us-historical': 5, international: 5, policy: 6,
};
const widthCache = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null = null;
/** Text width scales with font size, so each label is measured once, at MEASURE_PX, and scaled. In 3D the size
 * follows each point's depth, and measuring at every size would miss the cache on every rotation step. */
const MEASURE_PX = 100;
function labelWidth(text: string, layer: Entity['layer'], px: number) {
  // Server rendering has no canvas; keep its estimate out of the browser's measurement cache.
  if (typeof document === 'undefined') return text.length * px * 0.55;
  const font = `${layer === 'descriptor' ? 'italic ' : ''}${layer === 'ideology' || layer === 'group' ? 600 : 400} ${MEASURE_PX}px "Mona Sans", sans-serif`;
  const key = font + text;
  let w = widthCache.get(key);
  if (w === undefined) {
    measureCtx ??= document.createElement('canvas').getContext('2d');
    if (measureCtx) measureCtx.font = font;
    w = measureCtx ? measureCtx.measureText(text).width : text.length * MEASURE_PX * 0.55;
    widthCache.set(key, w);
  }
  return (w * px) / MEASURE_PX;
}
function glyphRadius(e: Entity, k: number) {
  switch (e.layer) {
    case 'ideology': return 7 * k;
    case 'descriptor': return 7 * k;
    case 'us-officeholder': case 'us-commentator': case 'us-historical': case 'international': return 4.5 * k;
    case 'policy': return 7 * k;
    case 'group': return Math.sqrt(e.share ?? 5) * 7 * k;
  }
}
type Box = [number, number, number, number]; // x0, y0, x1, y1
const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function placeLabels(
  pts: { e: Entity; x: number; y: number; k: number; forced: number | null }[], [bx0, by0, bx1, by1]: Box, rem: number, reserved: Box[] = [],
): Map<string, LabelSpot> {
  const out = new Map<string, LabelSpot>();
  // Every small mark is an obstacle; group discs are large and translucent, so labels may sit over them.
  const dots: { id: string; b: Box }[] = pts.filter((p) => p.e.layer !== 'group').map((p) => {
    const r = glyphRadius(p.e, p.k);
    return { id: p.e.id, b: [p.x - r, p.y - r, p.x + r, p.y + r] as Box };
  });
  const placed: Box[] = [...reserved];
  const order = pts.slice().sort((a, b) => (a.forced ?? LABEL_RANK[a.e.layer]) - (b.forced ?? LABEL_RANK[b.e.layer]));
  for (const p of order) {
    if (p.x < bx0 - 200 || p.x > bx1 + 200 || p.y < by0 - 50 || p.y > by1 + 50) continue;
    const px = labelPx(p.e.layer, p.k, rem), tw = labelWidth(p.e.label, p.e.layer, px);
    const r = glyphRadius(p.e, p.k), gap = 3 * p.k, asc = px * 0.75, desc = px * 0.25;
    const tries: LabelSpot[] = p.e.layer === 'group'
      ? [{ x: 0, y: px * 0.35, anchor: 'middle' }, { x: 0, y: r + gap + asc, anchor: 'middle' }]
      : [
        { x: r + gap, y: px * 0.35, anchor: 'start' },
        { x: -(r + gap), y: px * 0.35, anchor: 'end' },
        { x: 0, y: -(r + gap + desc), anchor: 'middle' },
        { x: 0, y: r + gap + asc, anchor: 'middle' },
        { x: r * 0.7 + gap, y: -(r * 0.7 + desc), anchor: 'start' },
        { x: r * 0.7 + gap, y: r * 0.7 + asc, anchor: 'start' },
        { x: -(r * 0.7 + gap), y: -(r * 0.7 + desc), anchor: 'end' },
        { x: -(r * 0.7 + gap), y: r * 0.7 + asc, anchor: 'end' },
      ];
    const boxOf = (t: LabelSpot): Box => {
      const x0 = p.x + t.x - (t.anchor === 'middle' ? tw / 2 : t.anchor === 'end' ? tw : 0);
      return [x0 - 1, p.y + t.y - asc, x0 + tw + 1, p.y + t.y + desc];
    };
    const outside = (b: Box) => b[0] < bx0 + 2 || b[2] > bx1 - 2 || b[1] < by0 + 2 || b[3] > by1 - 2;
    // Counts overlaps until the spot can no longer beat `limit`, the best so far: the same choice, without
    // scanning every label and dot for spots that have already lost. This runs for every label, several times a
    // second while the 3D cloud spins.
    const cost = (b: Box, limit: number) => {
      let c = outside(b) ? 3 : 0;
      for (let i = 0; i < placed.length && c < limit; i++) if (hits(b, placed[i])) c += 2;
      for (let i = 0; i < dots.length && c < limit; i++) if (dots[i].id !== p.e.id && hits(b, dots[i].b)) c++;
      return c;
    };
    let best: LabelSpot | null = null, bestCost = Infinity;
    for (const t of tries) {
      const c = cost(boxOf(t), bestCost);
      if (c < bestCost) { best = t; bestCost = c; }
      if (c === 0) break;
    }
    // Ideology names are the map's backbone: one may cover a single neighbouring dot, never another label.
    if (best && (bestCost === 0 || p.forced !== null || (p.e.layer === 'ideology' && bestCost <= 1))) {
      out.set(p.e.id, best);
      placed.push(boxOf(best));
    }
  }
  return out;
}

/**
 * Where an overlay's label sits beside its mark: on the right, or on the left when it would run past `right`. Other
 * labels keep clear of it. `px` is its drawn size, --text-sm (.you-label).
 */
const youLabelSpot = (at: { x: number; y: number }, label: string, right: number, px: number): { x: number; anchor: Anchor; box: Box } => {
  const w = labelWidth(label, 'ideology', px), flip = at.x + 11 + w > right;
  const x0 = flip ? at.x - 11 - w : at.x + 9;
  return { x: flip ? at.x - 10 : at.x + 10, anchor: flip ? 'end' : 'start', box: [x0, at.y + 4 - px * 0.75, x0 + w + 2, at.y + 4 + px * 0.25] };
};

export function colorFor(e: Entity, colorBy: 'family' | number) {
  if (colorBy === 'family') return FAMILY_COLOR[e.family];
  const v = e.vals[colorBy];
  return v === null ? 'var(--faint)' : getDimScale()(v);
}

export function MapView({ points, dims, colorBy, selectedId, highlight, labelOverlays, unit, axes, you, onSelect, frame = NO_FRAME, spinSpeed = 1, pickFrom = null, onCompare, focusKey = 0 }: Props) {
  const { ideologies } = useDataset();
  const wrap = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [zt, setZt] = useState(d3.zoomIdentity);
  const [rot, setRot] = useState({ yaw: 0.6, pitch: -0.35 });
  // 3D turns about this point: the origin, or the item "Focus on map" centred, so it stays put as the cloud turns.
  const [pivot, setPivot] = useState(ORIGIN);
  const pivotRef = useRef(pivot);
  pivotRef.current = pivot;
  // Auto-rotation starts on, unless the visitor asks their system for less motion.
  const [spin, setSpin] = useState(false);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => {
      if (motion.matches) {
        setSpin(false);
        d3.select(svgRef.current!).interrupt();
      }
    };
    motion.addEventListener('change', stop);
    return () => motion.removeEventListener('change', stop);
  }, []);
  // Rotation holds while the visitor types somewhere else on the page, or the tab is hidden: each step re-renders
  // the whole map, and that work would otherwise compete with their keystrokes (and the browser's own menus).
  const [held, setHeld] = useState(false);
  // Bumped a few times a second while the cloud spins, so labels are re-placed on a slower clock than the points.
  const [labelEpoch, setLabelEpoch] = useState(0);
  // `key` marks a readout opened by keyboard focus rather than the pointer.
  const [hover, setHover] = useState<{ id: string; x: number; y: number; key?: boolean } | null>(null);
  const hasHover = hover !== null;
  useEffect(() => {
    if (!hasHover) return;
    // Touch leaves the map's fixed readout open; clear it when the visitor moves on to read the details.
    const dismiss = (ev: TouchEvent) => {
      const detail = wrap.current?.closest('.map-layout')?.querySelector('.detail');
      if (ev.target instanceof Node && detail?.contains(ev.target)) setHover(null);
    };
    document.addEventListener('touchstart', dismiss, { passive: true });
    return () => document.removeEventListener('touchstart', dismiss);
  }, [hasHover]);
  const [focusId, setFocusId] = useState<string | null>(null);
  // Label widths are measured in Mona Sans; re-measure once the web font has loaded.
  const [fontEpoch, setFontEpoch] = useState(0);
  useEffect(() => { document.fonts?.ready.then(() => { widthCache.clear(); setFontEpoch((n) => n + 1); }); }, []);
  // Text sizes follow the browser's font size setting; the first render uses the defaults, as the server does.
  const [type, setType] = useState(DEFAULT_TYPE);
  const syncType = useCallback(() => setType((t) => {
    const n = readTypeSizes();
    return n.rem === t.rem && n.sm === t.sm && n.xs === t.xs ? t : n;
  }), []);
  useEffect(syncType, [syncType, fontEpoch]);
  const pointRefs = useRef(new Map<string, SVGGElement>());

  useEffect(() => {
    const ro = new ResizeObserver(([en]) => { setSize({ w: en.contentRect.width, h: en.contentRect.height }); syncType(); });
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [syncType]);

  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  /** Animates the pan and zoom to `to`, and the 3D pivot to `pivotTo` when given, together. */
  const glide = useCallback((to: d3.ZoomTransform, pivotTo?: number[], ms = 600) => {
    if (!zoomRef.current) return;
    const svg = d3.select(svgRef.current!).interrupt();
    if (!ms || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      svg.call(zoomRef.current.transform, to);
      if (pivotTo) setPivot(pivotTo);
      return;
    }
    const t = svg.transition().duration(ms).ease(d3.easeCubicInOut);
    t.call(zoomRef.current.transform, to);
    if (pivotTo) {
      const at = d3.interpolateArray(pivotRef.current, pivotTo);
      t.tween('pivot', () => (u) => setPivot(at(u)));
    }
  }, []);

  // Zoom/pan. 2D: drag pans. 3D: drag rotates; shift-drag or right-drag pans. Double-click resets.
  useEffect(() => {
    const el = svgRef.current!;
    const svg = d3.select(el);
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .touchable(true)
      .scaleExtent([0.5, 12])
      .clickDistance(4)
      .filter((ev) => {
        if (ev.type === 'wheel' || ev.type === 'touchstart') return true;
        if (ev.type === 'dblclick') return false;
        if (dims === 2) return ev.button === 0 || ev.button === 2;
        return ev.button === 2 || (ev.button === 0 && ev.shiftKey);
      })
      .on('zoom', (ev) => setZt(ev.transform));
    zoomRef.current = zoom;
    svg.call(zoom).on('dblclick.zoom', null);
    svg.call(zoom.transform, d3.zoomIdentity);
    setPivot(ORIGIN);
    svg.on('dblclick.reset', (ev) => { if (ev.target === el) glide(d3.zoomIdentity, ORIGIN, 450); });
    svg.on('contextmenu.pan', (ev) => ev.preventDefault());
    if (dims === 3) {
      const drag = d3.drag<SVGSVGElement, unknown>()
        .filter((ev) => ev.button === 0 && !ev.shiftKey)
        .clickDistance(4)
        .on('start', () => setSpin(false))
        .on('drag', (ev) => setRot((r) => ({ yaw: r.yaw + ev.dx * 0.01, pitch: Math.max(-1.5, Math.min(1.5, r.pitch + ev.dy * 0.01)) })));
      svg.call(drag);
    }
    return () => { svg.on('.zoom', null).on('.drag', null).on('dblclick.reset', null).on('contextmenu.pan', null); };
  }, [dims, glide]);

  const resetView = () => glide(d3.zoomIdentity, ORIGIN, 450);

  // With reduced motion only an explicit press of Auto-rotate starts rotation.
  useEffect(() => { setSpin(spinSpeed > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, [spinSpeed]);
  useEffect(() => {
    const typingElsewhere = () => {
      const a = document.activeElement;
      return !!a && a.matches(TEXT_ENTRY) && !wrap.current?.contains(a);
    };
    const update = () => setHeld(document.hidden || typingElsewhere());
    // Focus has not moved yet while focusout runs; check once it has.
    const later = () => setTimeout(update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', later);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', later);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const spinning = dims === 3 && spin && spinSpeed > 0 && !held;
  // Steps at most SPIN_FPS times a second, by elapsed time so the speed holds whatever the frame rate.
  useEffect(() => {
    if (!spinning) return;
    let raf = 0, last = 0, lastLabels = 0;
    const tick = (t: number) => {
      if (!last) last = lastLabels = t;
      if (t - last >= 1000 / SPIN_FPS) {
        const dt = Math.min(t - last, 100);
        last = t;
        setRot((r) => ({ ...r, yaw: r.yaw + 0.0025 * spinSpeed * (dt / (1000 / 60)) }));
        if (t - lastLabels >= LABEL_EVERY_MS) { lastLabels = t; setLabelEpoch((n) => n + 1); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spinning, spinSpeed]);

  // The visible plot: the svg less what floating panels cover. The points centre in it; the dot grid fills the whole svg.
  const x0 = Math.max(0, Math.min(frame.left, size.w - 320)), y0 = frame.top, x1 = Math.max(x0 + 1, size.w - frame.right), y1 = size.h - frame.bottom;
  const R = Math.max(10, Math.min(x1 - x0, y1 - y0) / 2 - 40);
  const cx = x0 + (x1 - x0) / 2, cy = y0 + (y1 - y0) / 2;
  const zoomBy = (factor: number) => {
    if (zoomRef.current) d3.select(svgRef.current!).interrupt().call(zoomRef.current.scaleBy, factor, [cx, cy]);
  };

  /** Map/embedding coords → screen. Shared by points, grid and axes so they stay in register. */
  const project = useMemo(() => {
    const cyw = Math.cos(rot.yaw), syw = Math.sin(rot.yaw), cp = Math.cos(rot.pitch), sp = Math.sin(rot.pitch);
    return (p: number[]) => {
      let x = p[0], y = p[1], depth = 0;
      if (dims === 3) {
        x -= pivot[0]; y -= pivot[1];
        const z = (p[2] ?? 0) - pivot[2];
        const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
        const y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
        x = x1; y = y1; depth = z2;
      }
      return { x: zt.applyX(cx + x * R), y: zt.applyY(cy + y * R), depth };
    };
  }, [dims, rot, zt, R, cx, cy, pivot]);

  const projected = useMemo(
    () => points.map(({ e, p }) => ({ e, p, ...project(p) })).sort((a, b) => a.depth - b.depth),
    [points, project],
  );

  const byId = useMemo(() => new Map(projected.map((q) => [q.e.id, q])), [projected]);
  const youAt = useMemo(() => (you ? project(you.p) : null), [you, project]);
  const youLabel = you && youAt ? youLabelSpot(youAt, you.label, x1, type.sm) : null;
  // The bottom right corner the scale bar and view controls take, which labels and keyboard focus keep clear of.
  // The scale bar's label is mono at --text-2xs, 0.6em a character; the MDS one runs longer.
  const corner = { w: (unit ? 42 : 29) * 0.6 * type.xs + 20, h: 85 * type.rem };
  const youNear = you ? you.near.map((id) => byId.get(id)).filter((q) => q !== undefined) : [];
  const sel = selectedId ? byId.get(selectedId) : undefined;
  const links = useMemo(() => {
    if (!sel) return [];
    return rankAgainst(sel.e, ideologies)
      .slice(0, 5)
      .map((r) => ({ to: byId.get(r.a.id), s: r.s }))
      .filter((l) => l.to);
  }, [sel, byId, ideologies]);

  // If a newly selected point is off-screen (e.g. picked from search or the glossary), glide it to center.
  const lastSel = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedId || selectedId === lastSel.current || !zoomRef.current) { lastSel.current = selectedId; return; }
    lastSel.current = selectedId;
    const pt = byId.get(selectedId);
    if (!pt) return;
    const m = 60, left = x0 + m, top = y0 + m;
    if (pt.x > left && pt.x < x1 - m && pt.y > top && pt.y < y1 - m) return;
    const tx = zt.x + (cx - pt.x), ty = zt.y + (cy - pt.y);
    glide(d3.zoomIdentity.translate(tx, ty).scale(zt.k), undefined, 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, byId]);

  // "Focus on map": centre the selected item in the visible plot at a set zoom. In 3D it also becomes the pivot, so
  // it sits at the centre whatever the rotation; in 2D the pan alone moves it there.
  // A map that mounts (a return to the page, or Explore's map) starts where it is, whatever the last press was.
  const focusSeen = useRef(focusKey);
  useEffect(() => {
    if (focusKey === focusSeen.current || !selectedId) return;
    focusSeen.current = focusKey;
    const k = FOCUS_ZOOM;
    if (dims === 3) {
      const p = selectedId === you?.id ? you?.p : byId.get(selectedId)?.p;
      if (p) glide(d3.zoomIdentity.translate(cx * (1 - k), cy * (1 - k)).scale(k), [p[0], p[1], p[2] ?? 0]);
      return;
    }
    const at = selectedId === you?.id ? youAt : byId.get(selectedId);
    if (!at) return;
    // The item's place before zoom and pan, then the pan that puts it at the centre at zoom k.
    const bx = (at.x - zt.x) / zt.k, by = (at.y - zt.y) / zt.k;
    glide(d3.zoomIdentity.translate(cx - k * bx, cy - k * by).scale(k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  // Keep the visitor's rough area in the visible plot as it moves, or when the panels around the map change.
  const youKey = you ? you.p.join(',') : '';
  useEffect(() => {
    if (!you || !zoomRef.current) return;
    const at = project(you.p), r = Math.max(10, you.radius * R * zt.k) + 24;
    if (at.x - r > x0 && at.x + r < x1 && at.y - r > y0 && at.y + r < y1) return;
    const tx = zt.x + (cx - at.x), ty = zt.y + (cy - at.y);
    glide(d3.zoomIdentity.translate(tx, ty).scale(zt.k), undefined, 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [youKey, x0, y0, x1, y1]);

  const q = highlight.trim().toLowerCase();
  const matches = (e: Entity) => !q || e.label.toLowerCase().includes(q) || (e.aka ?? []).some((a) => a.toLowerCase().includes(q));
  const depthScale = (d: number) => (dims === 3 ? 0.75 + 0.35 * ((d + 1) / 2) : 1);
  const hovered = hover ? byId.get(hover.id) : undefined;

  const spots = useMemo(() => {
    const want = projected.filter(({ e }) =>
      e.layer === 'ideology' || e.layer === 'group' || e.layer === 'descriptor' || labelOverlays || e.id === selectedId || (q && matches(e)));
    return placeLabels(want.map(({ e, x, y, depth }) => ({
      e, x, y, k: depthScale(depth), forced: e.id === selectedId ? 0 : q && matches(e) ? 1 : null,
    })), [x0, y0, x1, y1], type.rem, [
      ...(youLabel ? [youLabel.box] : []),
      [x1 - corner.w, y1 - corner.h, x1, y1],
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinning ? labelEpoch : projected, labelOverlays, selectedId, q, x0, y0, x1, y1, unit, fontEpoch, type, spinning ? labelEpoch : youAt]);

  // Keyboard: the points are a listbox with one tab stop. Arrows walk left-to-right across the map,
  // Enter or Space selects, Escape clears the selection.
  // The visitor's own mark is one of the options, so arrows reach it like any point.
  const order = useMemo(() => [...projected.map((q) => ({ id: q.e.id, x: q.x, y: q.y })), ...(you && youAt ? [{ id: you.id, x: youAt.x, y: youAt.y }] : [])]
    .sort((a, b) => a.x - b.x || a.y - b.y).map((q) => q.id), [projected, you, youAt]);
  const present = (id: string | null): id is string => id !== null && (byId.has(id) || id === you?.id);
  const tabStop = present(focusId) ? focusId : present(selectedId) ? selectedId : order[0];
  const focusPoint = (id: string) => {
    setFocusId(id);
    if (pointRefs.current.get(id)?.matches(':focus-visible')) {
      setSpin(false);
      // Tab can scroll the document to the point's old, off-canvas position before focus fires.
      wrap.current?.scrollIntoView({ block: 'nearest' });
    }
    const pt = id === you?.id ? youAt : byId.get(id), box = svgRef.current?.getBoundingClientRect();
    if (!pt || !box) return;
    const outside = pt.x < x0 + 20 || pt.x > x1 - 20 || pt.y < y0 + 20 || pt.y > y1 - 45
      || (pt.x < 60 && pt.y < y0 + 55) || (pt.x > x1 - corner.w && pt.y > y1 - corner.h);
    if (outside) glide(d3.zoomIdentity.translate(zt.x + cx - pt.x, zt.y + cy - pt.y).scale(zt.k), undefined, 0);
    if (id !== you?.id) setHover({ id, x: box.left + (outside ? cx : pt.x), y: box.top + (outside ? cy : pt.y), key: true });
  };
  const onPointKey = (ev: KeyboardEvent<SVGGElement>, id: string) => {
    const i = order.indexOf(id);
    let j: number | null = null;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') j = Math.min(order.length - 1, i + 1);
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') j = Math.max(0, i - 1);
    else if (ev.key === 'Home') j = 0;
    else if (ev.key === 'End') j = order.length - 1;
    else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(id); return; }
    else if (ev.key === 'Escape') { onSelect(null); return; }
    else if ((ev.key === 'c' || ev.key === 'C') && !ev.metaKey && !ev.ctrlKey && !ev.altKey && anchor && onCompare && id !== anchor.e.id && id !== you?.id) {
      ev.preventDefault(); onCompare(anchor.e.id, id); return;
    }
    if (j === null) return;
    ev.preventDefault();
    const next = order[j];
    pointRefs.current.get(next)?.focus({ preventScroll: true });
  };
  // The pair in focus: the selected entry (or the one a pick started from) and the point under the pointer or
  // keyboard. Hovering in either mode fades every other mark the same way, so the two and their connector stand out.
  const anchor = (pickFrom ? byId.get(pickFrom) : undefined) ?? sel;
  const measuring = anchor && hovered && hovered.e.id !== anchor.e.id ? hovered : undefined;
  const faded = (id: string) => (measuring && id !== anchor!.e.id && id !== measuring.e.id ? ' faded' : '');

  return (
    <div className="map-wrap" ref={wrap}
      style={{ '--map-frame-left': `${x0}px`, '--map-frame-right': `${size.w - x1}px`, '--map-frame-top': `${y0}px`, '--map-frame-bottom': `${size.h - y1}px` } as CSSProperties}>
      {/* Clicking empty space clears the selection; the keyboard path is Escape on a focused point. */}
      <svg ref={svgRef} width={size.w} height={size.h} className={dims === 3 ? 'grab' : ''} role="group" aria-label="Political vocabulary map"
        onClick={(ev) => { if (ev.target === svgRef.current) onSelect(null); }}>
        {dims === 2
          ? <Grid2D box={[x0, y0, x1, y1]} size={size} zt={zt} cx={cx} cy={cy} R={R} unit={unit} axes={axes} type={type} />
          : <Grid3D project={project} axes={axes} />}
        {youAt && you && (
          <g className={`you-under${measuring ? ' faded' : ''}`} aria-hidden="true">
            <circle cx={youAt.x} cy={youAt.y} r={Math.max(10, you.radius * R * zt.k)} className="you-halo" />
            {youNear.map((q) => <line key={q.e.id} x1={youAt.x} y1={youAt.y} x2={q.x} y2={q.y} className="you-link" />)}
            {youNear.map((q) => <circle key={q.e.id} cx={q.x} cy={q.y} r={11 * depthScale(q.depth)} className="you-ring" />)}
          </g>
        )}
        {links.map((l, i) => (
          <g key={i} className={`link${measuring && l.to!.e.id !== measuring.e.id ? ' faded' : ''}`}>
            <line x1={sel!.x} y1={sel!.y} x2={l.to!.x} y2={l.to!.y} strokeWidth={1 + 3 * l.s} />
            <text x={(sel!.x + l.to!.x) / 2} y={(sel!.y + l.to!.y) / 2 - 4}>{Math.round(l.s * 100)}%</text>
          </g>
        ))}
        <g role="listbox" aria-label="Points on the map">
        {projected.map(({ e, x, y, depth }) => {
          const k = depthScale(depth);
          const dim = q && !matches(e) ? 0.12 : dims === 3 ? 0.45 + 0.55 * ((depth + 1) / 2) : 1;
          const fill = colorFor(e, colorBy);
          const isSel = e.id === selectedId;
          return (
            <g key={e.id} transform={`translate(${x},${y})`} opacity={dim} className={`pt${faded(e.id)}`}
              role="option" aria-selected={isSel} aria-label={e.label} tabIndex={e.id === tabStop ? 0 : -1}
              ref={(el) => { if (el) pointRefs.current.set(e.id, el); else pointRefs.current.delete(e.id); }}
              onFocus={() => focusPoint(e.id)}
              onBlur={() => setHover(null)}
              onKeyDown={(ev) => onPointKey(ev, e.id)}
              onMouseEnter={(ev) => setHover({ id: e.id, x: ev.clientX, y: ev.clientY })}
              onMouseMove={(ev) => setHover({ id: e.id, x: ev.clientX, y: ev.clientY })}
              onMouseLeave={() => setHover(null)}
              onClick={(ev) => { ev.stopPropagation(); onSelect(e.id); }}
              onContextMenu={(ev) => {
                if (!anchor || !onCompare || e.id === anchor.e.id) return;
                ev.preventDefault(); ev.stopPropagation(); onCompare(anchor.e.id, e.id);
              }}>
              <Glyph e={e} fill={fill} k={k} sel={isSel} />
            </g>
          );
        })}
        {you && youAt && (
          <g className={`you-mark${measuring ? ' faded' : ''}`} transform={`translate(${youAt.x},${youAt.y})`} role="option" aria-label={you.label}
            aria-selected={selectedId === you.id} tabIndex={tabStop === you.id ? 0 : -1}
            ref={(el) => { if (el) pointRefs.current.set(you.id, el); else pointRefs.current.delete(you.id); }}
            onFocus={() => focusPoint(you.id)} onKeyDown={(ev) => onPointKey(ev, you.id)}
            onClick={(ev) => { ev.stopPropagation(); onSelect(you.id); }}>
            {selectedId === you.id && <circle r={10} className="sel-ring" />}
            <circle r={5.5} className="you-dot" />
          </g>
        )}
        </g>
        {/* Labels sit in their own layer above every mark, so no later dot paints over a name. The points carry the accessible names. */}
        <g className="labels" aria-hidden="true">
          {projected.map(({ e, x, y, depth }) => {
            const spot = spots.get(e.id);
            if (!spot) return null;
            const k = depthScale(depth);
            const dim = q && !matches(e) ? 0.12 : dims === 3 ? 0.45 + 0.55 * ((depth + 1) / 2) : 1;
            return (
              <text key={e.id} className={`lbl lbl-${e.layer}${faded(e.id)}`} x={x + spot.x} y={y + spot.y} textAnchor={spot.anchor} fontSize={labelPx(e.layer, k, type.rem)} opacity={dim}>
                {e.label}
              </text>
            );
          })}
        </g>
        {/* A hovered point without a label of its own (people and policies with their labels off, or a label crowded
            out) shows its name while the pointer or keyboard is on it, beside its mark, without moving other labels. */}
        {hovered && !spots.has(hovered.e.id) && (() => {
          const { e, x, y, depth } = hovered, k = depthScale(depth), px = labelPx(e.layer, k, type.rem), gap = glyphRadius(e, k) + 3 * k;
          const right = x + gap + labelWidth(e.label, e.layer, px) < x1 - 2;
          return (
            <text className={`lbl lbl-${e.layer} lbl-hover`} aria-hidden="true" x={right ? x + gap : x - gap} y={y + px * 0.35}
              textAnchor={right ? 'start' : 'end'} fontSize={px}>{e.label}</text>
          );
        })()}
        {/* The visitor's label sits above every other label, which keep clear of it. */}
        {you && youAt && youLabel && <text x={youLabel.x} y={youAt.y + 4} textAnchor={youLabel.anchor} className={`you-label${measuring ? ' faded' : ''}`} aria-hidden="true">{you.label}</text>}
        {measuring && <Measure a={anchor!} b={measuring} pick={!!pickFrom} keyboard={!!hover?.key} bounds={[x0, x1]} px={type.xs} />}
      </svg>
      {/* View controls sit at the bottom right, under the scale bar, apart from the page's own buttons at the top. */}
      <div className="map-ctrls">
        {dims === 3 && spinSpeed > 0 && <Button size="sm" icon={spin ? 'pause' : 'rotate'} onClick={() => setSpin((s) => !s)}>{spin ? 'Pause rotation' : 'Auto-rotate'}</Button>}
        <Button size="sm" icon="plus" label="Zoom in" onClick={() => zoomBy(1.5)} />
        <Button size="sm" icon="minus" label="Zoom out" onClick={() => zoomBy(1 / 1.5)} />
        <Button size="sm" icon="recenter" onClick={resetView} title="Reset pan & zoom (or double-click empty space)">Recenter</Button>
      </div>
      {/* The hint needs one line, or it runs into the view controls; narrow maps (and touch screens, which cannot scroll to zoom) go without it. */}
      {x1 - x0 >= 1050 * type.rem && (
        <div className="map-hint">
          {dims === 3 ? 'Drag to rotate · shift/right-drag to pan · scroll to zoom' : 'Drag to pan · scroll to zoom'} · double-click to reset · click a point, then hover another to compare · Tab to the points, arrows to move
        </div>
      )}
      {hovered && hover && !measuring && <Tooltip e={hovered.e} x={hover.x} y={hover.y} onDismiss={() => setHover(null)} />}
    </div>
  );
}

// ───────────────────────────────────────── Grid & axes

/**
 * Zoom-aware dot grid across the whole svg, under the floating panels too, and a scale bar. Spacing re-picks "nice"
 * steps as you zoom so dots stay ~70px apart. Under MDS, labels are in true
 * stance-distance units; under UMAP/t-SNE they're relative map units.
 */
function Grid2D({ box: [x0, y0, w, h], size, zt, cx, cy, R, unit, axes, type }: { box: Box; size: { w: number; h: number }; zt: d3.ZoomTransform; cx: number; cy: number; R: number; unit: number | null; axes: AxisInfo[] | null; type: TypeSizes }) {
  // `x0`, `y0`, `w` and `h` bound the visible plot, which holds the labels and scale bar; the dots run edge to edge.
  const px = zt.k * R; // screen px per map unit
  const toU = (sx: number) => ((sx - zt.x) / zt.k - cx) / R;
  const toV = (sy: number) => ((sy - zt.y) / zt.k - cy) / R;
  const toX = (u: number) => zt.applyX(cx + u * R);
  const toY = (v: number) => zt.applyY(cy + v * R);
  // Steps follow the whole map's width, so the dots sit about 70px apart whatever the panels cover.
  const step = d3.tickStep(toU(0), toU(size.w), Math.max(2, Math.round(size.w / 70)));
  // Before the map is measured the step is 0 or NaN, and there is nothing to draw.
  const span = (a: number, b: number) => (step > 0 ? d3.range(Math.floor(a / step) * step, b + step, step) : []);
  const xt = span(toU(0), toU(size.w)), yt = span(toV(0), toV(size.h));
  const minor = step / 2;

  // Scale bar: one grid step.
  const barPx = step * px;
  const full = unit
    ? `${fmt(step * unit)} stance distance · ≈${Math.round(affinity(step * unit) * 100)}% affinity apart`
    : `${fmt(step)} map units · relative only`;
  // Mono at --text-2xs, 0.6em a character. A narrow map, or a large browser font size, keeps only the measure.
  const barLabel = full.length * 0.6 * type.xs <= w - x0 - 32 ? full : unit ? `${fmt(step * unit)} stance distance` : `${fmt(step)} map units`;

  return (
    <g className="grid2d">
      {/* minor dots (half-steps) */}
      {xt.flatMap((x) => [{ v: x, m: true }, { v: x + minor, m: false }]).flatMap((x) =>
        yt.flatMap((y) => [{ v: y, m: true }, { v: y + minor, m: false }]).map((y) => {
          const major = x.m && y.m;
          return <circle key={`${x.v},${y.v}`} cx={toX(x.v)} cy={toY(y.v)} r={major ? 1.6 : 0.9} className={major ? 'gd-major' : 'gd-minor'} />;
        }),
      )}
      {/* origin crosshair */}
      <line x1={toX(0)} x2={toX(0)} y1={0} y2={size.h} className="g-origin" />
      <line x1={0} x2={size.w} y1={toY(0)} y2={toY(0)} className="g-origin" />

      {/* MDS axis-end labels (screen y is flipped: the low end of dim 2 is at the top). They stay inside the visible
          plot: the horizontal pair rides the origin line, clear of the top label and of the scale bar and hint at the
          bottom; the vertical pair sits on the origin column, shifted left when a label would run past the right edge. */}
      {axes && (() => {
        const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
        // Set at --text-sm (.axis-ends text). The bottom pair clears the scale bar and the view controls.
        const pad = 10, top = y0 + 14 + type.sm, bottom = h - 100 * type.rem;
        const labelW = (t: string) => labelWidth(t, 'ideology', type.sm);
        const ay = clamp(toY(0) - 8, top + 36, bottom - 28);
        const vx = (t: string) => clamp(toX(0) + 8, x0 + pad, w - pad - labelW(t));
        const up = axes[1] && `↑ ${axes[1].low.join(' · ')}`, down = axes[1] && `↓ ${axes[1].high.join(' · ')}`;
        return (
          <g className="axis-ends">
            <text x={x0 + pad} y={ay}>← {axes[0].low.join(' · ')}</text>
            <text x={w - pad} y={ay} textAnchor="end">{axes[0].high.join(' · ')} →</text>
            {up && <text x={vx(up)} y={top}>{up}</text>}
            {down && <text x={vx(down)} y={bottom}>{down}</text>}
          </g>
        );
      })()}

      {/* scale bar, above the view controls at the bottom right */}
      <g transform={`translate(${w - 16 - barPx},${h - 76 * type.rem})`} className="scalebar">
        <line x1={0} x2={barPx} y1={0} y2={0} />
        <line x1={0} x2={0} y1={-4} y2={4} /><line x1={barPx} x2={barPx} y1={-4} y2={4} />
        <text x={barPx} y={6 + type.xs} textAnchor="end">{barLabel}</text>
      </g>
    </g>
  );
}

/** 3D: origin triad with ticks, rotated with the cloud. Under MDS both ends of each axis are labeled. */
function Grid3D({ project, axes }: { project: (p: number[]) => { x: number; y: number; depth: number }; axes: AxisInfo[] | null }) {
  const L = 1.25;
  const dirs = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const o = project([0, 0, 0]);
  return (
    <g className="grid3d">
      {dirs.map((d, k) => {
        const lo = project(d.map((v) => -v * L));
        const hi = project(d.map((v) => v * L));
        const info = axes?.[k];
        return (
          <g key={k}>
            <line x1={lo.x} y1={lo.y} x2={hi.x} y2={hi.y} className="g-origin" />
            {d3.range(-1, 1.001, 0.5).map((t) => {
              const tq = project(d.map((v) => v * t));
              return <circle key={t} cx={tq.x} cy={tq.y} r={1.8} className="g-tick" />;
            })}
            {info ? (
              <>
                <text x={lo.x} y={lo.y} dy={-6} textAnchor="middle" className="g-axis-label">{info.low.slice(0, 2).join(' · ')}</text>
                <text x={hi.x} y={hi.y} dy={-6} textAnchor="middle" className="g-axis-label">{info.high.slice(0, 2).join(' · ')}</text>
              </>
            ) : (
              <text x={hi.x} y={hi.y} dx={4} dy={-4} className="g-axis-label">dim {k + 1}</text>
            )}
          </g>
        );
      })}
      <circle cx={o.x} cy={o.y} r={2.5} className="g-tick" />
    </g>
  );
}

/**
 * Selected → hovered: how alike the two are in stance, and how to open them in Compare. In a pick a click picks;
 * otherwise a right-click does, and C from the keyboard.
 */
function Measure({ a, b, pick, keyboard, bounds: [left, right], px }: { a: { e: Entity; x: number; y: number }; b: { e: Entity; x: number; y: number }; pick: boolean; keyboard: boolean; bounds: [number, number]; px: number }) {
  const d = distance(a.e, b.e);
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const title = `${a.e.label} ↔ ${b.e.label}`;
  const stat = `${Math.round(affinity(d) * 100)}% similar · distance ${d.toFixed(2)}`;
  const action = pick ? 'Click to compare' : 'Right-click to compare';
  const hint = keyboard ? (pick ? ' or press Enter' : ' or press C') : '';
  // Readout is set in IBM Plex Mono at `px` (--text-xs, and the hint at --text-2xs, the same size): 0.6em per
  // character. Three lines, a line height of 1.35 apart, inside 8px of padding.
  const cw = 0.6 * px, lh = Math.round(px * 1.35), pad = 8;
  const width = Math.max(title.length, stat.length, action.length + hint.length) * cw + 2 * pad;
  const height = 3 * lh + 2 * pad - (lh - px);
  // Beside the connector's midpoint, flipped to its left when the box would run under the right-hand panel.
  const tx = mx + 10 + width > right - 8 ? Math.max(left + 8, mx - 10 - width) : mx + 10;
  return (
    <g className="measure" pointerEvents="none">
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      <circle cx={b.x} cy={b.y} r={11} className="m-ring" />
      <g transform={`translate(${tx},${my - height / 2})`}>
        <rect width={width} height={height} className="m-box" />
        {[title, stat].map((t, i) => <text key={i} x={pad} y={pad + px * 0.8 + i * lh} className={i === 0 ? 'm-title' : undefined}>{t}</text>)}
        <text x={pad} y={pad + px * 0.8 + 2 * lh}><tspan className="m-action">{action}</tspan>{hint && <tspan className="m-hint">{hint}</tspan>}</text>
      </g>
    </g>
  );
}

// ───────────────────────────────────────── Glyphs, tooltip, legend

function Glyph({ e, fill, k, sel }: { e: Entity; fill: string; k: number; sel: boolean }) {
  const ring = sel ? <circle r={13 * k} className="sel-ring" /> : null;
  switch (e.layer) {
    case 'ideology':
      return <>{ring}<circle r={7 * k} fill={fill} className="g-ideo" /></>;
    case 'descriptor':
      return <>{ring}<circle r={6 * k} fill="var(--bg)" stroke={fill} strokeWidth={2.2} strokeDasharray="3 2" /></>;
    // People: a dot for US officeholders, a triangle for US commentators, a square for international figures and
    // a ring for US historical figures, each about the same size so none reads as more important.
    case 'us-officeholder':
      return <>{ring}<circle r={4.5 * k} fill={fill} className="g-person" /></>;
    case 'us-commentator': {
      const s = 5.4 * k;
      return <>{ring}<path d={`M0 ${-s} L${s * 0.92} ${s * 0.6} L${-s * 0.92} ${s * 0.6} Z`} fill={fill} className="g-person" /></>;
    }
    case 'international': {
      const s = 3.9 * k;
      return <>{ring}<rect x={-s} y={-s} width={2 * s} height={2 * s} fill={fill} className="g-person" /></>;
    }
    case 'us-historical':
      return <>{ring}<circle r={3.8 * k} fill="var(--bg)" stroke={fill} strokeWidth={2} className="g-past" /></>;
    case 'policy': {
      const s = 5 * k;
      return <>{ring}<rect x={-s} y={-s} width={2 * s} height={2 * s} transform="rotate(45)" fill={fill} className="g-policy" /></>;
    }
    case 'group': {
      const r = Math.sqrt(e.share ?? 5) * 7 * k;
      return <>{sel && <circle r={r + 5} className="sel-ring" />}<circle r={r} fill={fill} fillOpacity={0.18} stroke={fill} strokeWidth={1.5} /></>;
    }
  }
}

/** A placement's mark ("You (approximate)" or a shared result) as a legend key: a ringed ink dot inside its shaded area. */
export function YouMarker() {
  return (
    <svg className="ds-icon ds-icon--sm ds-layer-marker" viewBox="0 0 12 12" aria-hidden focusable="false">
      <circle cx="6" cy="6" r="5.5" className="you-halo" /><circle cx="6" cy="6" r="2.6" className="you-dot" />
    </svg>
  );
}

function Tooltip({ e, x, y, onDismiss }: { e: Entity; x: number; y: number; onDismiss: () => void }) {
  const top = rankAgainst(e, useDataset().ideologies).slice(0, 3);
  return (
    <TooltipSurface x={x} y={y} onDismiss={onDismiss}>
      <div className="tt-title">{e.label}</div>
      {e.role && <div className="tt-sub">{e.role}</div>}
      <div className="tt-sub">Closest: {top.map((t, i) => <span key={t.a.id}>{i > 0 && ' · '}{t.a.label} <Num>{Math.round(t.s * 100)}%</Num></span>)}</div>
    </TooltipSurface>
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
