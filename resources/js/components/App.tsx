import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react';
import { useDataset } from '../data';
import type { Entity, Layer } from '../data/types';
import { distance, distanceMatrix } from '../lib/vectors';
import { embedWithScale, placeOnMap, type Method } from '../lib/embed';
import { interpretAxes, type AxisInfo } from '../lib/axes';
import { FAMILY_COLOR, FAMILY_LABEL, FAMILY_ORDER } from '../lib/colors';
import { SiteFooter } from './SiteFooter';
import { AxisColorLegend, AxisKey, MapView, YOU_ID, YouMarker, type Frame, type Placed, type YouOverlay } from './MapView';
import { Profile } from './Profile';
import { CompareView, Electorate, Method as MethodPage } from './Views';
import { GlossaryEntry, GlossaryList } from './Glossary';
import { morph } from '../lib/morph';
import { Logo } from './Logo';
import { ExploreView, YouDetails } from './Explore';
import { useExplore } from './useExplore';
import { cameFromApp, glossarySlugAt, onPagePop, pageAt, PAGES, pushPage, queryParam, setQuery as setUrlQuery, type Page } from '../lib/pages';
import { useTheme } from '../lib/theme';
import { TERM_BY_ID, VocabContext, type VocabNav } from '../lib/vocab';
import {
  Button, Checkbox, Dot, HEADINGS, HelpDialog, LayerMarker, Meta, Num, NumberField, ScoreSlider, SearchInput, SegmentedControl, Select,
  PageNav, Sidebar, SidebarSection, SidebarTrigger, useSidebar,
} from './ui';

/** A layer toggle. People split into two toggles: US figures ('person') and international figures ('intl'). */
type Overlay = Layer | 'intl';
const overlayOf = (e: Entity): Overlay => (e.layer === 'person' && e.international ? 'intl' : e.layer);
const OVERLAYS: { key: Overlay; layer: Layer; label: string }[] = [
  { key: 'ideology', layer: 'ideology', label: 'Ideologies' },
  { key: 'descriptor', layer: 'descriptor', label: 'Descriptor terms' },
  { key: 'person', layer: 'person', label: 'US politicians & pundits' },
  { key: 'intl', layer: 'person', label: 'International figures' },
  { key: 'policy', layer: 'policy', label: 'Policies' },
  { key: 'group', layer: 'group', label: 'Electorate (Pew 2026)' },
];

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

/** The map's projection seed. The same seed always gives the same map; /map?seed=N names any other. */
const DEFAULT_SEED = 7;
const SEED_MAX = 99999;
const urlSeed = (): number => {
  const raw = queryParam('seed'), n = Number(raw);
  return raw !== null && raw !== '' && Number.isInteger(n) && n >= 0 && n <= SEED_MAX ? n : DEFAULT_SEED;
};

export default function App({ operatorKey }: { operatorKey: boolean }) {
  const { all: ALL, anchors: ANCHORS, byId: BY_ID, dimensions: DIMENSIONS, anchorDistances: ANCHOR_D, slugOf, idOfSlug } = useDataset();
  const COLOR_BY = useMemo(() => [{ value: 'family', label: 'Ideological family' }, ...DIMENSIONS.map((d, i) => ({ value: String(i), label: `Axis: ${d.label}` }))], [DIMENSIONS]);
  const OVERLAY_COUNT = useMemo(() => Object.fromEntries(OVERLAYS.map(({ key }) => [key, ALL.filter((e) => overlayOf(e) === key).length])) as Record<Overlay, number>, [ALL]);
  const [page, setPage] = useState<Page>(initialPage);
  /** An entry id from the URL (/compare?a=…&b=…), or null when it names nothing. */
  const urlEntity = (name: string) => { const v = queryParam(name); return v && BY_ID.has(v) ? v : null; };
  /** The id of the glossary entry whose page the address names (/glossary/{slug}), or null for the list. */
  const urlEntry = () => { const s = glossarySlugAt(window.location.pathname); return (s && idOfSlug.get(s)) ?? null; };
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
  const [initialSelect] = useState(() => (initialPage() === 'map' ? urlEntity('select') : null));
  const [layers, setLayers] = useState<Record<Overlay, boolean>>(() => {
    const on = { ideology: true, descriptor: true, person: false, intl: false, policy: false, group: false };
    return initialSelect ? { ...on, [overlayOf(BY_ID.get(initialSelect)!)]: true } : on;
  });
  const [labelOverlays, setLabelOverlays] = useState(false);
  const [selected, setSelected] = useState<string | null>(initialSelect);
  // Every item selected, in order, and the one shown: the detail panel's back and forward walk it the way a browser
  // walks pages. Any selection (a point, a link in a description, a Closest row) adds an entry and drops what was ahead.
  const [trail, setTrail] = useState(() => ({ ids: initialSelect ? [initialSelect] : [], at: initialSelect ? 0 : -1 }));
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

  // Ideology map (anchors only) — recomputed only when projection settings change.
  const anchorEmb = useMemo(() => embedWithScale(ANCHOR_D, { method, dims, seed }), [ANCHOR_D, method, dims, seed]);
  const anchorPos = anchorEmb.Y;

  const jointKey = joint ? (Object.keys(layers) as Overlay[]).filter((l) => layers[l] && l !== 'ideology' && l !== 'descriptor').join(',') : '';
  const { points, unit, axes, anchorP } = useMemo((): { points: Placed[]; unit: number | null; axes: AxisInfo[] | null; anchorP: number[][] } => {
    const visible = (e: Entity) => layers[overlayOf(e)];
    if (joint) {
      const extra = ALL.filter((e) => e.layer !== 'ideology' && e.layer !== 'descriptor' && jointKey.split(',').includes(overlayOf(e)));
      const set = [...ANCHORS, ...extra];
      const Dset = distanceMatrix(set);
      const { Y: pos, unit } = embedWithScale(Dset, { method, dims, seed });
      const axes = unit ? interpretAxes(set, pos, unit, Dset, DIMENSIONS) : null;
      return { points: set.map((e, i) => ({ e, p: pos[i] })).filter(({ e }) => visible(e)), unit, axes, anchorP: pos.slice(0, ANCHORS.length) };
    }
    const out: Placed[] = ANCHORS.map((e, i) => ({ e, p: anchorPos[i] })).filter(({ e }) => visible(e));
    for (const e of ALL) {
      if (e.layer === 'ideology' || e.layer === 'descriptor' || !visible(e)) continue;
      out.push({ e, p: placeOnMap(ANCHORS.map((a) => distance(e, a)), anchorPos) });
    }
    const axes = anchorEmb.unit ? interpretAxes(ANCHORS, anchorPos, anchorEmb.unit, ANCHOR_D, DIMENSIONS) : null;
    return { points: out, unit: anchorEmb.unit, axes, anchorP: anchorPos };
  }, [ALL, ANCHORS, ANCHOR_D, DIMENSIONS, anchorPos, anchorEmb.unit, layers, joint, jointKey, method, dims, seed]);

  // The visitor is placed like any overlay: from stance distances to the anchors, so the anchors never move.
  const placement = explore.placement;
  const youPos = useMemo(() => (placement ? placeOnMap(placement.anchor_distances, anchorP) : null), [placement, anchorP]);
  const youNear = useMemo(() => (placement ? [...placement.closest_ideologies.slice(0, 3), ...placement.closest_figures.slice(0, 3)] : []), [placement]);
  // Explore always draws the rough area; the map draws it while its layer toggle is on.
  const exploreYou = useMemo((): YouOverlay | null => (youPos && placement
    ? { p: youPos, radius: placement.uncertainty_radius, near: youNear.map((m) => m.id) }
    : null), [youPos, placement, youNear]);
  const you = showYou ? exploreYou : null;

  const sel = selected ? BY_ID.get(selected) : undefined;
  /** Shows a page without loading anything: every page is this component, so the map settings, the selection and the Explore session carry over. */
  const navigate = (p: Page) => {
    if (sidebar.sheet) sidebar.setOpen(false);
    setPicking(null);
    setGlossEntry(null);
    if (p === page && !(p === 'glossary' && glossEntry)) return;
    pushPage(p);
    setPage(p);
  };
  // Where back and forward start from, so moving between the glossary list and an entry can morph.
  const at = useRef({ page, glossEntry });
  useEffect(() => { at.current = { page, glossEntry }; }, [page, glossEntry]);
  // Back and forward restore the page and the settings its URL names.
  useEffect(() => onPagePop((p) => {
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
        if (s) setSelected(s);
      }
      if (p === 'compare') {
        setCmpA((cur) => valid('a') ?? cur);
        setCmpB((cur) => valid('b') ?? cur);
      }
    };
    // Between the glossary list and an entry, the card and the entry's page morph into each other.
    if (p === 'glossary' && at.current.page === 'glossary' && entry !== at.current.glossEntry) morph(restore);
    else restore();
  }), [BY_ID, idOfSlug]);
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
  const title = PAGES.find((p) => p.value === page)!.label;
  const entryLabel = page === 'glossary' && glossEntry ? (BY_ID.get(glossEntry)?.label ?? TERM_BY_ID.get(glossEntry)?.label) : undefined;
  // The server titles the first page; this keeps the title in step as pages change.
  useEffect(() => { document.title = entryLabel ? `${entryLabel} · Glossary · Polititype` : `${title} · Polititype`; }, [title, entryLabel]);

  /**
   * Selects a point (or clears the selection); selecting opens the detail panel if it was hidden. While a
   * "Compare with…" pick is waiting, another entry opens Compare with the pair instead.
   */
  const select = (id: string | null) => {
    if (picking) {
      if (id === null) return setPicking(null);
      if (id === picking || id === YOU_ID) return;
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
    if (id === YOU_ID) setShowYou(true);
    else setLayers((l) => ({ ...l, [overlayOf(BY_ID.get(id)!)]: true }));
    setTrail({ ...trail, at: trail.at + by });
    setSelected(id);
  };
  const nameOf = (id: string | undefined) => (id === YOU_ID ? 'You (approximate)' : id && BY_ID.get(id)?.label);
  const backTo = nameOf(trail.ids[trail.at - 1]), forwardTo = nameOf(trail.ids[trail.at + 1]);
  const showOnMap = (id: string) => {
    const e = BY_ID.get(id)!;
    setLayers((l) => ({ ...l, [overlayOf(e)]: true }));
    select(id);
    navigate('map');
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
  };
  /** An entry page's Back: back through history when the app brought the visitor here, else to the list. */
  const glossaryBack = () => (cameFromApp() ? window.history.back() : navigate('glossary'));
  // Vocabulary in descriptions: a map entry selects its point, a glossary-only term opens its glossary page.
  const vocabNav: VocabNav = {
    href: (to) => (TERM_BY_ID.has(to) ? `/glossary/${slugOf.get(to)}` : `/map?select=${to}`),
    open: (to) => (TERM_BY_ID.has(to) ? openEntry(to) : showOnMap(to)),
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
      setFrame((f) => (sameFrame(f, next) ? f : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    [app, ...app.querySelectorAll<HTMLElement>('[data-float]')].forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [page, sidebar.open, sidebar.sheet, detailShown]);
  /** Shows the rough area, with the layers of its closest figures turned on so their highlights are visible. */
  const showYouOnMap = () => {
    setShowYou(true);
    setLayers((l) => ({ ...l, ...Object.fromEntries(youNear.map((m) => [overlayOf(BY_ID.get(m.id)!), true])) }));
    select(null);
    navigate('map');
  };
  const compare = (a: string, b: string) => { setCmpA(a); setCmpB(b); navigate('compare'); };
  /** Compare with the entry as A, keeping the last B unless that is the entry itself. */
  const compareWith = (id: string) => compare(id, [cmpB, cmpA, 'obama', 'neoliberal'].find((x) => x !== id)!);
  const section = (key: keyof typeof sections) => ({ open: sections[key], onOpenChange: (open: boolean) => setSections((s) => ({ ...s, [key]: open })) });
  const mapView = (you: YouOverlay | null, highlight: string) => (
    <MapView points={points} dims={dims} colorBy={colorBy} selectedId={selected} highlight={highlight} labelOverlays={labelOverlays} unit={unit} axes={labelAxes ? axes : null} you={you} onSelect={select}
      frame={frame} spinSpeed={spinSpeed} pickFrom={picking} onCompare={compare} focusKey={focusKey} />
  );
  /** Every layer toggle, and the visitor's placement when there is one, on or off together. */
  const allLayers = (on: boolean) => {
    setLayers(Object.fromEntries(OVERLAYS.map(({ key }) => [key, on])) as Record<Overlay, boolean>);
    if (placement) setShowYou(on);
  };
  const layerStates = [...OVERLAYS.map(({ key }) => layers[key]), ...(placement ? [showYou] : [])];
  const youSelected = selected === YOU_ID && you !== null;
  const pickLabel = picking ? BY_ID.get(picking)?.label : undefined;
  // The one control that collapses the sidebar sits inside it; the sheet on phones has its own close button instead.
  const trigger = !sidebar.sheet && <SidebarTrigger controls="sidebar" state={sidebar} />;

  const search = (
    <SearchInput label="Find a term or person" placeholder="Find a term or person…" value={query} onChange={(e) => setQuery(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        const q = query.toLowerCase();
        const hit = ALL.find((x) => x.label.toLowerCase() === q) ?? ALL.find((x) => x.label.toLowerCase().includes(q));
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
              {OVERLAYS.map(({ key, layer, label }) => (
                <Checkbox key={key} checked={layers[key]} onChange={(on) => setLayers({ ...layers, [key]: on })}
                  trailing={<Meta as="span"><Num>{OVERLAY_COUNT[key]}</Num></Meta>}>
                  <span className="layer-key"><LayerMarker layer={layer} /></span>{label}
                </Checkbox>
              ))}
              <Checkbox size="sm" checked={labelOverlays} onChange={setLabelOverlays}>Label people & policies</Checkbox>
              {placement && (
                <Checkbox checked={showYou} onChange={setShowYou}
                  trailing={<Meta as="span"><Num>{placement.scored_axes}/{placement.total_axes}</Num></Meta>}>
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
              {(detailFloats || youSelected || sel) && (
                <div className="detail-head">
                  {(youSelected || sel) && (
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
              {youSelected ? (
                <YouDetails session={explore} onShow={showOnMap}
                  onOpenExplore={<p className="meta">{pageLink('explore', 'Continue in Explore')} to refine it.</p>} />
              ) : sel ? (
                <Profile e={sel} onSelect={select} onOpenCompare={compare} onCompare={(id) => { setPicking(id); if (sidebar.sheet) sidebar.setOpen(false); }} onSeeMore={openEntry} />
              ) : (
                <div className="empty">
                  <h2>How to use Polititype</h2>
                  <p>Polititype maps the vocabulary of American politics. Each dot is a political term placed by how similar its <b>stances</b> are across <Num>{DIMENSIONS.length}</Num> policy and value axes, from redistribution and trade to foreign intervention, trust in experts, and civic vs. ethnic nationhood. Dots that sit close together take similar positions; colors show each term’s conventional ideological family.</p>
                  <p><b>Select any point</b> to see its definition, how the word is used (and abused), its closest neighbors, and its full stance profile.</p>
                  <ul className="intro-uses">
                    <li><b>Layers</b>, in the left sidebar, add US politicians and pundits, international figures, policies and Pew’s 2026 electorate groups to the same map.</li>
                    <li>{pageLink('explore', 'Explore')} is a conversation about the political questions you care about. It places you on the map as a rough area and lists your closest ideologies, figures and electorate groups.</li>
                    <li>{pageLink('compare', 'Compare')} sets any two entries side by side: how much their stances overlap, and the axes where they agree and split.</li>
                    <li>{pageLink('glossary', 'Glossary')} lists every term with its definition, {pageLink('electorate', 'Electorate')} shows Pew’s nine typology groups, and {pageLink('method', 'Method')} explains how the map is built and what to distrust.</li>
                  </ul>
                  <SidebarSection title="Example questions" {...section('examples')}>
                    <ul className="try">
                      {[['demsoc', 'Democratic socialist vs. social democrat'], ['neoliberal', 'Who is actually “neoliberal”?'], ['woke', 'What “woke” really encodes'], ['maha', 'MAHA: left-meets-right'], ['globalist', '“Globalist” and its baggage']].map(([id, t]) => (
                        <li key={id}><Button variant="link" onClick={() => showOnMap(id)}>{t}</Button></li>
                      ))}
                      <li><Button variant="link" onClick={() => setLayers({ ...layers, person: true })}>Turn on US politicians & pundits</Button></li>
                      <li><Button variant="link" onClick={() => setLayers({ ...layers, intl: true })}>Turn on international figures</Button></li>
                      <li><Button variant="link" onClick={() => compare('obama', 'neoliberal')}>Obama vs. neoliberalism vs. socialism</Button></li>
                    </ul>
                  </SidebarSection>
                  <SiteFooter />
                </div>
              )}
            </aside>
          </main>
        )}
        {page === 'explore' && (
          <main className="explore-page">
            <ExploreView session={explore} map={mapView(exploreYou, '')} onShowOnMap={showYouOnMap} onShow={showOnMap} />
          </main>
        )}
        {page !== 'map' && page !== 'explore' && (
          <main className={`page page--${page}`} key={page}>
            <div className="page-body">
              {page === 'compare' && <CompareView aId={cmpA} bId={cmpB} setA={setCmpA} setB={setCmpB} />}
              {page === 'glossary' && (glossEntry
                ? <GlossaryEntry key={glossEntry} id={glossEntry} onBack={glossaryBack} onOpen={openEntry} onShow={showOnMap} onCompare={compareWith} />
                : <GlossaryList onShow={showOnMap} onOpen={openEntry} />)}
              {page === 'electorate' && <Electorate onShow={showOnMap} />}
              {page === 'method' && <MethodPage />}
              <SiteFooter />
            </div>
          </main>
        )}
      </div>
    </div>
    </VocabContext>
  );
}
