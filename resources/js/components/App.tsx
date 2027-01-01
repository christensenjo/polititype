import { startTransition, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { useDataset } from '../data';
import type { Entity, Layer } from '../data/types';
import { distance, distanceMatrix, placeOnMap } from '../lib/vectors';
import type { Method } from '../lib/embed';
import { useEmbedding } from '../lib/useEmbedding';
import { interpretAxes, type AxisInfo } from '../lib/axes';
import { FAMILY_COLOR, FAMILY_LABEL, FAMILY_ORDER } from '../lib/colors';
import { LAYERS, PERSON_LAYER_LABEL } from '../lib/layers';
import { SiteFooter } from './SiteFooter';
import { AxisColorLegend, AxisKey, SHARED_ID, YOU_ID, YouMarker, type Frame, type Placed, type YouOverlay } from './MapParts';
import { morph } from '../lib/morph';
import { chunks, part } from '../lib/pageChunks';
import { Logo } from './Logo';
import { useExplore } from './useExplore';
import { cameFromApp, glossarySlugAt, isSharePath, onPagePop, pageAt, PAGES, pushPage, queryParam, setQuery as setUrlQuery, type Page } from '../lib/pages';
import type { Placement } from '../lib/explore';
import { sharedMapLabel, sharedTitle, sharePath, type SharedResult, type ShareError } from '../lib/share';
import { useTheme } from '../lib/theme';
import { TERM_BY_ID, VocabContext, type VocabNav } from '../lib/vocab';
import {
  Button, Checkbox, Dot, HEADINGS, HelpDialog, LayerMarker, Meta, Num, NumberField, ScoreSlider, SearchInput, SegmentedControl, Select,
  PageNav, Sidebar, SidebarSection, SidebarTrigger, useSidebar,
} from './ui';

/** The layer toggles, in sidebar order. */
const SIDEBAR_LABEL: Record<Layer, string> = {
  ideology: 'Ideologies', descriptor: 'Descriptor terms', ...PERSON_LAYER_LABEL, policy: 'Policies', group: 'Electorate (Pew 2026)',
};

/** At this width and above the detail panel floats over the map and can be hidden; narrower, it sits under the map. Matches app.css. */
const FLOATING_DETAIL = '(min-width: 1101px)';
const subscribeDetail = (cb: () => void) => {
  const mq = window.matchMedia(FLOATING_DETAIL);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
/** Space between a floating panel and the map's visible plot. */
const FRAME_GAP = 8;
const sameFrame = (a: Frame, b: Frame) => a.left === b.left && a.right === b.right && a.top === b.top && a.bottom === b.bottom;

/** The page the address bar names. The server sends `/` and old `?tab=` links on to a page's own path. */
const initialPage = (): Page => (typeof window === 'undefined' ? 'map' : pageAt(window.location.pathname) ?? 'map');

/** Whether the address bar names a share link, /r/{code}. */
const atShareLink = () => typeof window !== 'undefined' && isSharePath(window.location.pathname);

const MapView = part(chunks.map, 'MapView');
const CompareView = part(chunks.views, 'CompareView');
const Electorate = part(chunks.views, 'Electorate');
const MethodPage = part(chunks.views, 'Method');
const GlossaryEntry = part(chunks.glossary, 'GlossaryEntry');
const GlossaryList = part(chunks.glossary, 'GlossaryList');
const ExploreView = part(chunks.explore, 'ExploreView');
const YouDetails = part(chunks.explore, 'YouDetails');
const Profile = part(chunks.profile, 'Profile');
const SharedDetails = part(chunks.shared, 'SharedDetails');
const SharedNotice = part(chunks.shared, 'SharedNotice');

/** The entries a placement's overlay links to on the map. */
const nearest = (p: Placement) => [...p.closest_ideologies.slice(0, 3), ...p.closest_figures.slice(0, 3)];
/** A placement as a map overlay. It is placed like any entry: from stance distances to the anchors, so the anchors never move. */
const overlay = (id: string, label: string, p: Placement, anchors: number[][]): YouOverlay =>
  ({ id, label, p: placeOnMap(p.anchor_distances, anchors), radius: p.uncertainty_radius, near: nearest(p).map((m) => m.id) });

/** The map's projection seed. The same seed always gives the same map; /map?seed=N names any other. */
const DEFAULT_SEED = 7;
const SEED_MAX = 99999;
const urlSeed = (): number => {
  const raw = queryParam('seed'), n = Number(raw);
  return raw !== null && raw !== '' && Number.isInteger(n) && n >= 0 && n <= SEED_MAX ? n : DEFAULT_SEED;
};

/** `shared` and `sharedError` come from a share link: the result it holds, or why it cannot be read. */
export default function App({ operatorKey, shared, sharedError }: { operatorKey: boolean; shared?: SharedResult; sharedError?: ShareError }) {
  const { mapped: MAPPED, anchors: ANCHORS, byId: BY_ID, dimensions: DIMENSIONS, anchorDistances: ANCHOR_D, slugOf, idOfSlug } = useDataset();
  const COLOR_BY = useMemo(() => [{ value: 'family', label: 'Ideological family' }, ...DIMENSIONS.map((d, i) => ({ value: String(i), label: `Axis: ${d.label}` }))], [DIMENSIONS]);
  const LAYER_COUNT = useMemo(() => Object.fromEntries(LAYERS.map((l) => [l, MAPPED.filter((e) => e.layer === l).length])) as Record<Layer, number>, [MAPPED]);
  const [page, setPage] = useState<Page>(initialPage);
  /** An entry id from the URL (/compare?a=…&b=…), or null when it names nothing. */
  const urlEntity = (name: string) => { const v = queryParam(name); return v && BY_ID.has(v) ? v : null; };
  const hidden = (id: string | null | undefined) => !!id && !!BY_ID.get(id)?.hiddenFromMap;
  /** The id of the glossary entry whose page the address names (/glossary/{slug}), or null for the list. */
  const urlEntry = () => { const s = glossarySlugAt(window.location.pathname); return (s && idOfSlug.get(s)) ?? null; };
  // The map is showing the share link this page was opened with. Any page tab leaves it, and back returns to it.
  const [sharedOpen, setSharedOpen] = useState(atShareLink);
  const sharedOnMap = sharedOpen ? shared : undefined;
  const sidebar = useSidebar('polititype:sidebar');
  const [sections, setSections] = useState({ layers: true, projection: true, advanced: false, color: true, examples: false });
  const [detailOpen, setDetailOpen] = useState(true);
  const detailFloats = useSyncExternalStore(subscribeDetail, () => window.matchMedia(FLOATING_DETAIL).matches, () => true);
  const detailShown = detailOpen || !detailFloats;
  const [method, setMethod] = useState<Method>('umap');
  const [dims, setDims] = useState<2 | 3>(2);
  const [seed, setSeed] = useState(() => (initialPage() === 'map' ? urlSeed() : DEFAULT_SEED));
  const [joint, setJoint] = useState(false);
  // 3D auto-rotation as a multiple of the default speed; 0 keeps the cloud still.
  const [spinSpeed, setSpinSpeed] = useState(1);
  // MDS axes carry meaning, but their labels stay off until asked for, like UMAP and t-SNE.
  const [labelAxes, setLabelAxes] = useState(false);
  const [colorBy, setColorBy] = useState<'family' | number>('family');
  // A map link names its selection (/map?select=…); its layer starts on so the point shows.
  const [initialSelect] = useState(() => { const s = initialPage() === 'map' ? urlEntity('select') : null; return hidden(s) ? null : s; });
  const [layers, setLayers] = useState<Record<Layer, boolean>>(() => {
    const on = Object.fromEntries(LAYERS.map((l) => [l, l === 'ideology' || l === 'descriptor'])) as Record<Layer, boolean>;
    if (initialSelect) on[BY_ID.get(initialSelect)!.layer] = true;
    // A shared result opens with its closest people on the map, as View on Map does for the visitor's own.
    if (sharedOnMap) nearest(sharedOnMap.placement).forEach((m) => { on[m.layer] = true; });
    return on;
  });
  const [labelOverlays, setLabelOverlays] = useState(false);
  const [selected, setSelected] = useState<string | null>(initialSelect ?? (sharedOnMap ? SHARED_ID : null));
  // Every item selected, in order, and the one shown: the detail panel's back and forward walk it the way a browser
  // walks pages. Any selection (a point, a link in a description, a Closest row) adds an entry and drops what was ahead.
  const [trail, setTrail] = useState(() => ({ ids: selected ? [selected] : [], at: selected ? 0 : -1 }));
  useEffect(() => {
    if (selected) setTrail((t) => (t.ids[t.at] === selected ? t : { ids: [...t.ids.slice(0, t.at + 1), selected], at: t.at + 1 }));
  }, [selected]);
  // Each press of "Focus on map" glides the map to the selected item.
  const [focusKey, setFocusKey] = useState(0);
  // The glossary entry whose own page is open (/glossary/{slug}), or null for the list.
  const [glossEntry, setGlossEntry] = useState<string | null>(() => (initialPage() === 'glossary' ? urlEntry() : null));
  const [query, setQuery] = useState('');
  const [cmpA, setCmpA] = useState(() => (initialPage() === 'compare' && urlEntity('a')) || 'obama');
  const [cmpB, setCmpB] = useState(() => (initialPage() === 'compare' && urlEntity('b')) || 'neoliberal');
  // "Compare with…" on an entry's profile: the id waiting for a second point to be picked on the map.
  const [picking, setPicking] = useState<string | null>(null);
  const [theme, setTheme] = useTheme();
  const explore = useExplore(operatorKey);
  const [showYou, setShowYou] = useState(true);

  // The projections run in a worker, and only on the pages that draw the map. Until the first one arrives the map is empty.
  const onMapPage = page === 'map' || page === 'explore';
  const anchorJob = useMemo(() => (onMapPage ? { items: ANCHORS, D: ANCHOR_D } : null), [onMapPage, ANCHORS, ANCHOR_D]);
  const anchorEmb = useEmbedding(anchorJob, { method, dims, seed });

  const jointKey = joint ? LAYERS.filter((l) => layers[l] && l !== 'ideology' && l !== 'descriptor').join(',') : '';
  const jointJob = useMemo(() => {
    if (!joint || !onMapPage) return null;
    const extra = MAPPED.filter((e) => e.layer !== 'ideology' && e.layer !== 'descriptor' && jointKey.split(',').includes(e.layer));
    const items = [...ANCHORS, ...extra];
    return { items, D: distanceMatrix(items) };
  }, [joint, onMapPage, jointKey, MAPPED, ANCHORS]);
  const jointEmb = useEmbedding(jointJob, { method, dims, seed });

  const { points, unit, axes, anchorP } = useMemo((): { points: Placed[]; unit: number | null; axes: AxisInfo[] | null; anchorP: number[][] | null } => {
    const visible = (e: Entity) => layers[e.layer];
    if (joint) {
      if (!jointEmb) return { points: [], unit: null, axes: null, anchorP: null };
      const { items: set, Y: pos, unit } = jointEmb;
      const axes = unit ? interpretAxes(set, pos, unit, distanceMatrix(set), DIMENSIONS) : null;
      return { points: set.map((e, i) => ({ e, p: pos[i] })).filter(({ e }) => visible(e)), unit, axes, anchorP: pos.slice(0, ANCHORS.length) };
    }
    if (!anchorEmb) return { points: [], unit: null, axes: null, anchorP: null };
    const anchorPos = anchorEmb.Y;
    const out: Placed[] = ANCHORS.map((e, i) => ({ e, p: anchorPos[i] })).filter(({ e }) => visible(e));
    for (const e of MAPPED) {
      if (e.layer === 'ideology' || e.layer === 'descriptor' || !visible(e)) continue;
      out.push({ e, p: placeOnMap(ANCHORS.map((a) => distance(e, a)), anchorPos) });
    }
    const axes = anchorEmb.unit ? interpretAxes(ANCHORS, anchorPos, anchorEmb.unit, ANCHOR_D, DIMENSIONS) : null;
    return { points: out, unit: anchorEmb.unit, axes, anchorP: anchorPos };
  }, [MAPPED, ANCHORS, ANCHOR_D, DIMENSIONS, anchorEmb, jointEmb, layers, joint]);

  const placement = explore.placement;
  // Explore always draws the visitor's rough area; the map draws it while its layer toggle is on. A share link draws
  // the shared result instead, so the two are never confused.
  const exploreYou = useMemo(() => (placement && anchorP ? overlay(YOU_ID, 'You (approximate)', placement, anchorP) : null), [placement, anchorP]);
  const sharedOverlay = useMemo(() => (shared && anchorP ? overlay(SHARED_ID, sharedMapLabel(shared.name), shared.placement, anchorP) : null), [shared, anchorP]);
  const you = sharedOpen ? sharedOverlay : showYou ? exploreYou : null;
  const youToggle = placement && !sharedOpen ? placement : null;

  const sel = selected ? BY_ID.get(selected) : undefined;
  /** Shows a page without loading anything: every page is this component, so the map settings, the selection and the Explore session carry over. */
  const navigate = (p: Page) => {
    if (sidebar.sheet) sidebar.setOpen(false);
    setPicking(null);
    setGlossEntry(null);
    if (p === page && !(p === 'glossary' && glossEntry) && !sharedOpen) return;
    pushPage(p);
    setPage(p);
    leaveShared();
  };
  const leaveShared = () => {
    setSharedOpen(false);
    setSelected((s) => (s === SHARED_ID ? null : s));
  };
  // Where back and forward start from, so moving between the glossary list and an entry can morph.
  const at = useRef({ page, glossEntry });
  useEffect(() => { at.current = { page, glossEntry }; }, [page, glossEntry]);
  // Back and forward restore the page and the settings its URL names.
  useEffect(() => onPagePop((p) => {
    const toShared = atShareLink();
    // After a reload on another page, the page no longer holds the share link's result; ask the server again.
    if (toShared && !shared && !sharedError) {
      window.location.reload();
      return;
    }
    const slug = p === 'glossary' ? glossarySlugAt(window.location.pathname) : null;
    const entry = (slug && idOfSlug.get(slug)) ?? null;
    const restore = () => {
      setPicking(null);
      setPage(p);
      setGlossEntry(entry);
      const valid = (name: string) => { const v = queryParam(name); return v && BY_ID.has(v) ? v : null; };
      if (p === 'map') {
        setSeed(urlSeed());
        const s = valid('select');
        if (s && !BY_ID.get(s)?.hiddenFromMap) setSelected(s);
        else if (toShared && shared) setSelected(SHARED_ID);
      }
      setSharedOpen(toShared);
      if (!toShared) setSelected((s) => (s === SHARED_ID ? null : s));
      if (p === 'compare') {
        setCmpA((cur) => valid('a') ?? cur);
        setCmpB((cur) => valid('b') ?? cur);
      }
    };
    // Between the glossary list and an entry, the card and the entry's page morph into each other.
    if (p === 'glossary' && at.current.page === 'glossary' && entry !== at.current.glossEntry) morph(restore);
    else restore();
  }), [BY_ID, idOfSlug, shared, sharedError]);
  // The page's settings live in its URL, on the current history entry: the map's seed (left out at the default) and
  // selection, and the pair Compare shows. Other query parameters are kept.
  useEffect(() => {
    if (page === 'map') setUrlQuery({ seed: seed === DEFAULT_SEED ? null : String(seed), select: selected && BY_ID.has(selected) ? selected : null });
    else if (page === 'compare') setUrlQuery({ a: cmpA, b: cmpB });
  }, [page, seed, selected, cmpA, cmpB, BY_ID]);
  // Escape leaves the "Compare with…" pick.
  useEffect(() => {
    if (!picking) return;
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setPicking(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picking]);
  const title = sharedOnMap ? sharedTitle(sharedOnMap.name) : sharedOpen && sharedError ? 'Shared result unavailable' : PAGES.find((p) => p.value === page)!.label;
  const entryLabel = page === 'glossary' && glossEntry ? (BY_ID.get(glossEntry)?.label ?? TERM_BY_ID.get(glossEntry)?.label) : undefined;
  // The server titles the first page; this keeps the title in step as pages change.
  useEffect(() => { document.title = entryLabel ? `${entryLabel} · Glossary · Polititype` : `${title} · Polititype`; }, [title, entryLabel]);

  /**
   * Selects a point (or clears the selection); selecting opens the detail panel if it was hidden. While a
   * "Compare with…" pick is waiting, another entry opens Compare with the pair instead.
   */
  const select = (id: string | null) => {
    if (id && hidden(id)) {
      openEntry(id);
      return;
    }
    if (picking) {
      if (id === null) return setPicking(null);
      if (id === picking || id === YOU_ID || id === SHARED_ID) return;
      setPicking(null);
      return compare(picking, id);
    }
    setSelected(id);
    if (id) setDetailOpen(true);
  };
  /** Back (-1) or forward (+1) through the trail. The entry's layer comes back on, so the map can show it. */
  const step = (by: -1 | 1) => {
    const id = trail.ids[trail.at + by];
    if (!id) return;
    if (id === YOU_ID) {
      setShowYou(true);
      navigate('map');
    } else if (id === SHARED_ID) {
      if (shared && !sharedOpen) {
        pushPage('map', sharePath(shared.code, shared.name));
        setSharedOpen(true);
      }
    } else setLayers((l) => ({ ...l, [BY_ID.get(id)!.layer]: true }));
    setTrail({ ...trail, at: trail.at + by });
    setSelected(id);
  };
  const nameOf = (id: string | undefined) => (id === YOU_ID ? 'You (approximate)' : id === SHARED_ID ? shared && sharedTitle(shared.name) : id && BY_ID.get(id)?.label);
  const backTo = nameOf(trail.ids[trail.at - 1]), forwardTo = nameOf(trail.ids[trail.at + 1]);
  const showOnMap = (id: string) => {
    if (hidden(id)) {
      openEntry(id);
      return;
    }
    const e = BY_ID.get(id)!;
    setLayers((l) => ({ ...l, [e.layer]: true }));
    select(id);
    // On a share link the map is already open, and the shared result stays on it.
    if (page !== 'map') navigate('map');
    else if (sidebar.sheet) sidebar.setOpen(false);
  };
  /** Opens a glossary entry's own page, /glossary/{slug}. */
  const openEntry = (id: string) => {
    const slug = slugOf.get(id);
    if (!slug) return;
    if (sidebar.sheet) sidebar.setOpen(false);
    setPicking(null);
    if (page !== 'glossary' || glossEntry !== id) pushPage('glossary', `/glossary/${slug}`);
    setPage('glossary');
    setGlossEntry(id);
    leaveShared();
  };
  /** An entry page's Back: back through history when the app brought the visitor here, else to the list. */
  const glossaryBack = () => (cameFromApp() ? window.history.back() : navigate('glossary'));
  // Vocabulary in descriptions: a map entry selects its point, a glossary-only term opens its glossary page.
  const vocabNav: VocabNav = {
    href: (to) => (TERM_BY_ID.has(to) || hidden(to) ? `/glossary/${slugOf.get(to)}` : `/map?select=${to}`),
    open: (to) => (TERM_BY_ID.has(to) || hidden(to) ? openEntry(to) : showOnMap(to)),
  };
  /** A link to another page: a real link, so it opens in a new tab as usual, that switches pages in place on a plain click. */
  const pageLink = (p: Page, children: ReactNode) => (
    <a href={`/${p}`} onClick={(ev: MouseEvent<HTMLAnchorElement>) => {
      if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      navigate(p);
    }}>{children}</a>
  );

  // Panels float over the map on the Map and Explore pages: each marks itself data-float="left", "right" or "top".
  // Measure what the open ones cover, so the map centres in the rest and places its labels and buttons there.
  // Offsets ignore the panels' slide transforms, and a closed or collapsed panel covers nothing.
  const appRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<Frame>({ left: 0, right: 0, top: 0, bottom: 0 });
  useLayoutEffect(() => {
    const app = appRef.current;
    if ((page !== 'map' && page !== 'explore') || !app) return;
    // A panel floats when it, or the row it sits in (the page header's), is positioned over the map.
    const floats = (el: HTMLElement) => [el, el.parentElement].some((e) => e && getComputedStyle(e).position === 'absolute');
    const panels = () => [...app.querySelectorAll<HTMLElement>('[data-float]')].filter((el) =>
      floats(el) && el.dataset.state !== 'closed' && el.dataset.state !== 'collapsed');
    const offset = (el: HTMLElement) => {
      let x = 0, y = 0;
      for (let e: HTMLElement | null = el; e && e !== app; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
      return { x, y };
    };
    const measure = () => {
      const next = { left: 0, right: 0, top: 0, bottom: 0 };
      for (const el of panels()) {
        const { x, y } = offset(el);
        if (el.dataset.float === 'left') next.left = Math.max(next.left, x + el.offsetWidth + FRAME_GAP);
        else if (el.dataset.float === 'right') next.right = Math.max(next.right, app.clientWidth - x + FRAME_GAP);
        else next.top = Math.max(next.top, y + el.offsetHeight);
      }
      // A transition: moving the map's frame re-renders every point, which React can then split into short slices.
      startTransition(() => setFrame((f) => (sameFrame(f, next) ? f : next)));
    };
    // The observer reports each element once on observing it, after the browser's own layout, so measuring there never
    // forces an extra layout.
    const ro = new ResizeObserver(measure);
    [app, ...app.querySelectorAll<HTMLElement>('[data-float]')].forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [page, sidebar.open, sidebar.sheet, detailShown]);
  /** Shows the rough area, with the layers of its closest figures turned on so their highlights are visible. */
  const showYouOnMap = () => {
    setShowYou(true);
    setLayers((l) => ({ ...l, ...Object.fromEntries((placement ? nearest(placement) : []).map((m) => [m.layer, true])) }));
    select(null);
    navigate('map');
  };
  const compare = (a: string, b: string) => { setCmpA(a); setCmpB(b); navigate('compare'); };
  /** Compare with the entry as A, keeping the last B unless that is the entry itself. */
  const compareWith = (id: string) => compare(id, [cmpB, cmpA, 'obama', 'neoliberal'].find((x) => x !== id)!);
  const section = (key: keyof typeof sections) => ({ open: sections[key], onOpenChange: (open: boolean) => setSections((s) => ({ ...s, [key]: open })) });
  const mapView = (you: YouOverlay | null, highlight: string) => (
    <Suspense fallback={null}>
      <MapView points={points} dims={dims} colorBy={colorBy} selectedId={selected} highlight={highlight} labelOverlays={labelOverlays} unit={unit} axes={labelAxes ? axes : null} you={you} onSelect={select}
        frame={frame} spinSpeed={spinSpeed} pickFrom={picking} onCompare={compare} focusKey={focusKey} />
    </Suspense>
  );
  /** Every layer toggle, and the visitor's placement when there is one, on or off together. */
  const allLayers = (on: boolean) => {
    setLayers(Object.fromEntries(LAYERS.map((l) => [l, on])) as Record<Layer, boolean>);
    if (youToggle) setShowYou(on);
  };
  const layerStates = [...LAYERS.map((l) => layers[l]), ...(youToggle ? [showYou] : [])];
  const youSelected = selected === YOU_ID && you?.id === YOU_ID;
  const sharedSelected = selected === SHARED_ID && you?.id === SHARED_ID;
  const pickLabel = picking ? BY_ID.get(picking)?.label : undefined;
  // The one control that collapses the sidebar sits inside it; the sheet on phones has its own close button instead.
  const trigger = !sidebar.sheet && <SidebarTrigger controls="sidebar" state={sidebar} />;

  const search = (
    <SearchInput label="Find a term or person" placeholder="Find a term or person…" value={query} onChange={(e) => setQuery(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        const q = query.toLowerCase();
        const hit = MAPPED.find((x) => x.label.toLowerCase() === q) ?? MAPPED.find((x) => x.label.toLowerCase().includes(q));
        if (hit) showOnMap(hit.id);
      }} />
  );

  return (
    <VocabContext value={vocabNav}>
    <div className="app" ref={appRef} data-page={page} data-headings={HEADINGS} data-picking={picking ? '' : undefined}
      data-sidebar={page !== 'map' ? 'none' : sidebar.sheet ? 'sheet' : sidebar.open ? 'expanded' : 'collapsed'}>
      {page === 'map' && (
        <Sidebar id="sidebar" label="Sidebar" state={sidebar} float="left" header={<div className="sidebar-tools">{search}{trigger}</div>}>
            <SidebarSection title="Layers" {...section('layers')}>
              <div className="layer-all">
                <Button variant="link" size="sm" disabled={layerStates.every(Boolean)} onClick={() => allLayers(true)}>Select all</Button>
                <Button variant="link" size="sm" disabled={!layerStates.some(Boolean)} onClick={() => allLayers(false)}>Unselect all</Button>
              </div>
              {LAYERS.map((l) => (
                <Checkbox key={l} checked={layers[l]} onChange={(on) => setLayers({ ...layers, [l]: on })}
                  trailing={<Meta as="span"><Num>{LAYER_COUNT[l]}</Num></Meta>}>
                  <span className="layer-key"><LayerMarker layer={l} /></span>{SIDEBAR_LABEL[l]}
                </Checkbox>
              ))}
              <Checkbox size="sm" checked={labelOverlays} onChange={setLabelOverlays}>Label people & policies</Checkbox>
              {youToggle && (
                <Checkbox checked={showYou} onChange={setShowYou}
                  trailing={<Meta as="span"><Num>{youToggle.scored_axes}/{youToggle.total_axes}</Num></Meta>}>
                  <span className="layer-key"><YouMarker /></span>Your placement (approximate)
                </Checkbox>
              )}
            </SidebarSection>

            <SidebarSection title="Projection" {...section('projection')}>
              <div className="control-stack">
                <SegmentedControl<Method> label="Projection method" value={method} onChange={setMethod}
                  options={[{ value: 'umap', label: 'UMAP' }, { value: 'tsne', label: 't-SNE' }, { value: 'mds', label: 'MDS' }]} />
                <SegmentedControl<2 | 3> label="Dimensions" value={dims} onChange={setDims}
                  options={[{ value: 2, label: '2D', ariaLabel: 'Two dimensions' }, { value: 3, label: '3D', ariaLabel: 'Three dimensions' }]} />
                <SidebarSection nested title="Advanced" {...section('advanced')}>
                  <div className="advanced">
                    <div className="advanced-option">
                      <div className="row">
                        <span className="advanced-label">Seed</span>
                        <NumberField label="Seed" value={seed} onChange={setSeed} min={0} max={SEED_MAX} disabled={method === 'mds'} />
                        <Button variant="link" size="sm" disabled={seed === DEFAULT_SEED || method === 'mds'} onClick={() => setSeed(DEFAULT_SEED)}>Reset to default</Button>
                      </div>
                      <Meta className="advanced-note">{method === 'mds'
                        ? 'MDS has no randomness, so the seed does not apply.'
                        : 'The same seed always draws the same map. Try others to see which clusters hold.'}</Meta>
                    </div>
                    <div className="advanced-option">
                      <Checkbox size="sm" checked={joint} onChange={setJoint} title="Anchored: overlays are placed relative to the fixed ideology map. Joint: everything is embedded together.">
                        Joint embedding
                      </Checkbox>
                      <div className="advanced-indent">
                        <Meta className="advanced-note">Embeds the people, policy and electorate layers you have on together with the ideologies, so they reshape the map. With those layers off, nothing changes.</Meta>
                      </div>
                    </div>
                    <div className="advanced-option">
                      <Checkbox size="sm" checked={labelAxes} onChange={setLabelAxes} disabled={method !== 'mds'}>Label MDS axes</Checkbox>
                      <div className="advanced-indent">
                        <Meta className="advanced-note">{method === 'mds'
                          ? 'Names the ends of each axis by the stances it follows.'
                          : 'Only MDS keeps distances to scale, so only its axes can be labeled.'}</Meta>
                        {labelAxes && axes && (
                          <HelpDialog trigger="What do the axes represent?" title="What the MDS axes mean"
                            description="MDS keeps distances to scale, so its axes carry meaning. Each dimension is labeled by the stance axes it correlates with most.">
                            <AxisKey axes={axes} />
                          </HelpDialog>
                        )}
                      </div>
                    </div>
                    {dims === 3 && (
                      <div className="advanced-option">
                        <div className="row advanced-slider">
                          <span className="advanced-label">Rotation speed</span>
                          <ScoreSlider label="Rotation speed" value={spinSpeed} onChange={setSpinSpeed} min={0} max={2} step={0.25}
                            format={{ maximumFractionDigits: 2 }} />
                          <Meta as="span" className="advanced-value"><Num>{spinSpeed === 0 ? 'Paused' : `${spinSpeed}×`}</Num></Meta>
                        </div>
                        <Meta className="advanced-note">Slide to 0 to stop it. Dragging the map also pauses it.</Meta>
                      </div>
                    )}
                  </div>
                </SidebarSection>
              </div>
            </SidebarSection>

            <SidebarSection title="Color by" {...section('color')}>
              <Select label="Color points by" value={String(colorBy)} onChange={(v) => setColorBy(v === 'family' ? 'family' : Number(v))}
                options={COLOR_BY} />
              {colorBy === 'family' ? (
                <ul className="fam-legend">
                  {FAMILY_ORDER.map((f) => <li key={f}><Dot color={FAMILY_COLOR[f]} />{FAMILY_LABEL[f]}</li>)}
                </ul>
              ) : <AxisColorLegend i={colorBy} />}
            </SidebarSection>
        </Sidebar>
      )}
      {page === 'map' && !sidebar.open && <div className="panel-reopen panel-reopen--left"><SidebarTrigger controls="sidebar" state={sidebar} /></div>}
      {page === 'map' && !detailShown && (
        <div className="panel-reopen panel-reopen--right">
          <Button variant="ghost" icon="panel-right" label="Show details" title="Show details" aria-controls="details" aria-expanded={false} onClick={() => setDetailOpen(true)} />
        </div>
      )}

      <div className="app-main">
        <div className="app-top">
          <header className="page-header" data-float="top">
            <Logo /><span className="page-header-sep" aria-hidden />
            <PageNav label="Pages" items={PAGES} current={page} onNavigate={navigate} />
            <span className="page-header-sep" aria-hidden />
            <Button variant="ghost" icon={theme === 'dark' ? 'sun' : 'moon'} label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'}
              title={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
            <h1 className="visually-hidden">{title}</h1>
          </header>
        </div>
        {page === 'map' && (
          <main className="map-layout">
            <section className="canvas" aria-label="Map">
              {mapView(you, query)}
              {picking && (
                <div className="pick-bar" style={{ left: frame.left, right: frame.right }}>
                  <div className="pick-prompt" role="status">
                    <span>Select something to compare with <b>{pickLabel}</b></span>
                    <Button variant="ghost" size="sm" icon="close" label="Cancel" title="Cancel (Esc)" onClick={() => setPicking(null)} />
                  </div>
                </div>
              )}
            </section>
            <aside className="detail" id="details" aria-label="Details" data-float="right" data-state={detailShown ? 'open' : 'closed'} inert={!detailShown || !!picking}>
              {(detailFloats || youSelected || sharedSelected || sel) && (
                <div className="detail-head">
                  {(youSelected || sharedSelected || sel) && (
                    <div className="detail-nav" role="group" aria-label="Selection">
                      <Button variant="ghost" icon="arrow-left" label={backTo ? `Back to ${backTo}` : 'Back'} title={backTo ? `Back to ${backTo}` : 'Back'}
                        disabled={!backTo} onClick={() => step(-1)} />
                      <Button variant="ghost" icon="arrow-right" label={forwardTo ? `Forward to ${forwardTo}` : 'Forward'} title={forwardTo ? `Forward to ${forwardTo}` : 'Forward'}
                        disabled={!forwardTo} onClick={() => step(1)} />
                      <Button variant="ghost" icon="focus" label="Focus on map" title="Focus on map" onClick={() => setFocusKey((n) => n + 1)} />
                    </div>
                  )}
                  {detailFloats && (
                    <Button variant="ghost" icon="panel-right" label="Hide details" title="Hide details" aria-controls="details" aria-expanded onClick={() => setDetailOpen(false)} />
                  )}
                </div>
              )}
              <Suspense fallback={null}>
              {youSelected ? (
                <YouDetails session={explore} onShow={showOnMap}
                  onOpenExplore={<p className="meta">{pageLink('explore', 'Continue in Explore')} to refine it.</p>} />
              ) : sel ? (
                <Profile e={sel} onSelect={select} onOpenCompare={compare} onCompare={(id) => { setPicking(id); if (sidebar.sheet) sidebar.setOpen(false); }} onSeeMore={openEntry} />
              ) : sharedOnMap ? (
                <SharedDetails result={sharedOnMap} onShow={showOnMap} links={(
                  <>
                    <Button size="sm" onClick={() => navigate('explore')}>Find your own spot</Button>
                    <Button size="sm" variant="ghost" onClick={() => navigate('map')}>Open the map</Button>
                  </>
                )} />
              ) : sharedOpen && sharedError ? (
                <SharedNotice error={sharedError} links={<p>{pageLink('explore', 'Find your own spot in Explore')} or {pageLink('map', 'open the map')}.</p>} />
              ) : (
                <div className="empty">
                  <h2>How to use Polititype</h2>
                  <p>Polititype maps the vocabulary of American politics. Each dot is a political term placed by how similar its <b>stances</b> are across <Num>{DIMENSIONS.length}</Num> policy and value axes, from redistribution and trade to foreign intervention, trust in experts, and civic vs. ethnic nationhood. Dots that sit close together take similar positions; colors show each term’s conventional ideological family.</p>
                  <p><b>Select any point</b> to see its definition, how the word is used (and abused), its closest neighbors, and its full stance profile.</p>
                  <ul className="intro-uses">
                    <li><b>Layers</b>, in the left sidebar, add US officeholders, US commentators & thinkers, US historical figures, international figures, policies and Pew’s 2026 electorate groups to the same map.</li>
                    <li>{pageLink('explore', 'Explore')} is a conversation about the political questions you care about. It places you on the map as a rough area and lists your closest ideologies, figures and electorate groups.</li>
                    <li>{pageLink('compare', 'Compare')} sets any two entries side by side: how much their stances overlap, and the axes where they agree and split.</li>
                    <li>{pageLink('glossary', 'Glossary')} lists every term with its definition, {pageLink('electorate', 'Electorate')} shows Pew’s nine typology groups, and {pageLink('method', 'Method')} explains how the map is built and what to distrust.</li>
                  </ul>
                  <SidebarSection title="Example questions" {...section('examples')}>
                    <ul className="try">
                      {[['demsoc', 'Democratic socialist vs. social democrat'], ['neoliberal', 'Who is actually “neoliberal”?'], ['woke', 'What “woke” really encodes'], ['maha', 'MAHA: left-meets-right'], ['globalist', '“Globalist” and its baggage']].map(([id, t]) => (
                        <li key={id}><Button variant="link" onClick={() => showOnMap(id)}>{t}</Button></li>
                      ))}
                      <li><Button variant="link" onClick={() => setLayers({ ...layers, 'us-officeholder': true, 'us-commentator': true })}>Turn on US officeholders & commentators</Button></li>
                      <li><Button variant="link" onClick={() => setLayers({ ...layers, 'us-historical': true, international: true })}>Turn on US historical figures & international figures</Button></li>
                      <li><Button variant="link" onClick={() => compare('obama', 'neoliberal')}>Obama vs. neoliberalism vs. socialism</Button></li>
                    </ul>
                  </SidebarSection>
                  <SiteFooter />
                </div>
              )}
              </Suspense>
            </aside>
          </main>
        )}
        {page === 'explore' && (
          <main className="explore-page">
            <Suspense fallback={null}>
              <ExploreView session={explore} map={mapView(exploreYou, '')} onShowOnMap={showYouOnMap} onShow={showOnMap} />
            </Suspense>
          </main>
        )}
        {page !== 'map' && page !== 'explore' && (
          <main className={`page page--${page}`} key={page}>
            <div className="page-body">
              <Suspense fallback={null}>
              {page === 'compare' && <CompareView aId={cmpA} bId={cmpB} setA={setCmpA} setB={setCmpB} onShow={showOnMap} />}
              {page === 'glossary' && (glossEntry
                ? <GlossaryEntry key={glossEntry} id={glossEntry} onBack={glossaryBack} onOpen={openEntry} onShow={showOnMap} onCompare={compareWith} />
                : <GlossaryList onShow={showOnMap} onOpen={openEntry} />)}
              {page === 'electorate' && <Electorate onShow={showOnMap} />}
              {page === 'method' && <MethodPage />}
              </Suspense>
              <SiteFooter />
            </div>
          </main>
        )}
      </div>
    </div>
    </VocabContext>
  );
}
