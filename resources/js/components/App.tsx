import { useMemo, useState } from 'react';
import { useDataset } from '../data';
import type { Entity, Layer } from '../data/types';
import { distance, distanceMatrix } from '../lib/vectors';
import { embedWithScale, placeOnMap, type Method } from '../lib/embed';
import { interpretAxes, type AxisInfo } from '../lib/axes';
import { FAMILY_COLOR, FAMILY_LABEL, FAMILY_ORDER } from '../lib/colors';
import { SiteFooter } from './SiteFooter';
import { AxisKey, MapView, YouMarker, type Placed } from './MapView';
import { Profile } from './Profile';
import { CompareView, Electorate, Glossary, Method as MethodPage } from './Views';
import { Logo } from './Logo';
import { ExploreView } from './Explore';
import { useExplore } from './useExplore';
import { Button, Checkbox, Dot, HelpDialog, LayerMarker, Meta, Num, SearchInput, SectionLabel, SegmentedControl, Select, TabBar, TabPanel, Tabs } from './ui';

type Tab = 'map' | 'explore' | 'compare' | 'glossary' | 'electorate' | 'method';
const TABS: { value: Tab; label: string }[] = [
  { value: 'map', label: 'Map' }, { value: 'explore', label: 'Explore' }, { value: 'compare', label: 'Compare' }, { value: 'glossary', label: 'Glossary' },
  { value: 'electorate', label: 'Electorate' }, { value: 'method', label: 'Method' },
];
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

/** `?tab=compare` opens that tab, so a tab can be linked to. */
function initialTab(): Tab {
  if (typeof window === 'undefined') return 'map';
  const t = new URLSearchParams(window.location.search).get('tab');
  return TABS.some((x) => x.value === t) ? (t as Tab) : 'map';
}

export default function App({ operatorKey }: { operatorKey: boolean }) {
  const { all: ALL, anchors: ANCHORS, byId: BY_ID, dimensions: DIMENSIONS, anchorDistances: ANCHOR_D } = useDataset();
  const COLOR_BY = useMemo(() => [{ value: 'family', label: 'Ideological family' }, ...DIMENSIONS.map((d, i) => ({ value: String(i), label: `Axis: ${d.label}` }))], [DIMENSIONS]);
  const OVERLAY_COUNT = useMemo(() => Object.fromEntries(OVERLAYS.map(({ key }) => [key, ALL.filter((e) => overlayOf(e) === key).length])) as Record<Overlay, number>, [ALL]);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [method, setMethod] = useState<Method>('umap');
  const [dims, setDims] = useState<2 | 3>(2);
  const [seed, setSeed] = useState(7);
  const [joint, setJoint] = useState(false);
  const [colorBy, setColorBy] = useState<'family' | number>('family');
  const [layers, setLayers] = useState<Record<Overlay, boolean>>({ ideology: true, descriptor: true, person: false, intl: false, policy: false, group: false });
  const [labelOverlays, setLabelOverlays] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [cmpA, setCmpA] = useState('obama');
  const [cmpB, setCmpB] = useState('neoliberal');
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
  const you = useMemo(() => (showYou && youPos && placement
    ? { p: youPos, radius: placement.uncertainty_radius, near: youNear.map((m) => m.id) }
    : null), [showYou, youPos, placement, youNear]);

  const sel = selected ? BY_ID.get(selected) : undefined;
  const selectTab = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === 'map') url.searchParams.delete('tab'); else url.searchParams.set('tab', t);
    // Keep Inertia's page state, which it stores in the history entry.
    window.history.replaceState(window.history.state, '', url);
  };
  const showOnMap = (id: string) => {
    const e = BY_ID.get(id)!;
    setLayers((l) => ({ ...l, [overlayOf(e)]: true }));
    setSelected(id);
    selectTab('map');
  };
  /** Shows the rough area, with the layers of its closest figures turned on so their highlights are visible. */
  const showYouOnMap = () => {
    setShowYou(true);
    setLayers((l) => ({ ...l, ...Object.fromEntries(youNear.map((m) => [overlayOf(BY_ID.get(m.id)!), true])) }));
    setSelected(null);
    selectTab('map');
  };

  return (
    <Tabs className="app" value={tab} onChange={selectTab}>
      <header className="app-header">
        <Logo tagline="a map of American political vocabulary" />
        <TabBar tabs={TABS} label="Sections" />
      </header>

      <TabPanel value="map" render={<main className="map-layout" />}>
        <aside className="controls">
          <SearchInput label="Find a term or person" placeholder="Find a term or person…" value={search} onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              const q = search.toLowerCase();
              const hit = ALL.find((x) => x.label.toLowerCase() === q) ?? ALL.find((x) => x.label.toLowerCase().includes(q));
              if (hit) showOnMap(hit.id);
            }} />

          <SectionLabel as="h2">Layers</SectionLabel>
          {OVERLAYS.map(({ key, layer, label }) => (
            <Checkbox key={key} checked={layers[key]} onChange={(on) => setLayers({ ...layers, [key]: on })}
              trailing={<Meta as="span"><Num>{OVERLAY_COUNT[key]}</Num></Meta>}>
              <span className="layer-key"><LayerMarker layer={layer} /></span>{label}
            </Checkbox>
          ))}
          <Checkbox size="sm" checked={labelOverlays} onChange={setLabelOverlays}>Label people & policies</Checkbox>
          {placement && (
            <div className="you-toggle">
              <Checkbox checked={showYou} onChange={setShowYou}
                trailing={<Meta as="span"><Num>{placement.scored_axes}/{placement.total_axes}</Num></Meta>}>
                <span className="layer-key"><YouMarker /></span>Your placement (approximate)
              </Checkbox>
              <Button variant="link" size="sm" onClick={() => selectTab('explore')}>Refine in Explore</Button>
            </div>
          )}

          <SectionLabel as="h2">Projection</SectionLabel>
          <div className="stack-sm">
            <SegmentedControl<Method> label="Projection method" value={method} onChange={setMethod}
              options={[{ value: 'umap', label: 'UMAP' }, { value: 'tsne', label: 't-SNE' }, { value: 'mds', label: 'MDS' }]} />
            <SegmentedControl<2 | 3> label="Dimensions" value={dims} onChange={setDims}
              options={[{ value: 2, label: '2D', ariaLabel: 'Two dimensions' }, { value: 3, label: '3D', ariaLabel: 'Three dimensions' }]} />
            <div className="row">
              <Button size="sm" icon="reseed" disabled={method === 'mds'} onClick={() => setSeed((s) => s + 1)}>Re-seed</Button>
              <Meta as="span"><Num>seed {seed}</Num></Meta>
            </div>
          </div>
          <Checkbox size="sm" checked={joint} onChange={setJoint} title="Anchored: overlays are placed relative to the fixed ideology map. Joint: everything is embedded together.">
            Joint embedding (overlays shape the map)
          </Checkbox>
          {axes && (
            <HelpDialog trigger="What do the axes represent?" title="What the MDS axes mean"
              description="MDS keeps distances to scale, so its axes carry meaning. Each dimension is labeled by the stance axes it correlates with most.">
              <AxisKey axes={axes} />
            </HelpDialog>
          )}

          <SectionLabel as="h2">Color by</SectionLabel>
          <Select label="Color points by" value={String(colorBy)} onChange={(v) => setColorBy(v === 'family' ? 'family' : Number(v))}
            options={COLOR_BY} />
          {colorBy === 'family' && (
            <ul className="fam-legend">
              {FAMILY_ORDER.map((f) => <li key={f}><Dot color={FAMILY_COLOR[f]} />{FAMILY_LABEL[f]}</li>)}
            </ul>
          )}
          <Meta className="note">Colors show conventional family labels. <b>Position</b> comes only from stance similarity across {DIMENSIONS.length} axes. When a point sits far from others of its color, that is the interesting part.</Meta>
          <SiteFooter />
        </aside>

        <section className="canvas" aria-label="Map">
          <MapView points={points} dims={dims} colorBy={colorBy} selectedId={selected} highlight={search} labelOverlays={labelOverlays} unit={unit} axes={axes} you={you} onSelect={setSelected} />
        </section>

        <aside className="detail">
          {sel ? (
            <Profile e={sel} onSelect={setSelected} onCompare={(id) => { setCmpA(id); setCmpB(id === 'neoliberal' ? 'socialist' : 'neoliberal'); selectTab('compare'); }} />
          ) : (
            <div className="empty">
              <h2>Beyond left vs. right</h2>
              <p>Each dot is a political term placed by how similar its <b>stances</b> are across <Num>{DIMENSIONS.length}</Num> policy and value axes, from redistribution and trade to foreign intervention, trust in experts, and civic vs. ethnic nationhood.</p>
              <p><b>Select any point</b> to see its definition, how the word is used (and abused), its closest neighbors, and its full stance profile.</p>
              <SectionLabel>Start with</SectionLabel>
              <ul className="try">
                {[['demsoc', 'Democratic socialist vs. social democrat'], ['neoliberal', 'Who is actually “neoliberal”?'], ['woke', 'What “woke” really encodes'], ['maha', 'MAHA: left-meets-right'], ['globalist', '“Globalist” and its baggage']].map(([id, t]) => (
                  <li key={id}><Button variant="link" onClick={() => showOnMap(id)}>{t}</Button></li>
                ))}
                <li><Button variant="link" onClick={() => setLayers({ ...layers, person: true })}>Turn on US politicians & pundits</Button></li>
                <li><Button variant="link" onClick={() => setLayers({ ...layers, intl: true })}>Turn on international figures</Button></li>
                <li><Button variant="link" onClick={() => { setCmpA('obama'); setCmpB('neoliberal'); selectTab('compare'); }}>Obama vs. neoliberalism vs. socialism</Button></li>
              </ul>
            </div>
          )}
        </aside>
      </TabPanel>
      <TabPanel value="explore" render={<main className="page" />}>
        <ExploreView session={explore} anchorPos={anchorP} youPos={youPos} onShowOnMap={showYouOnMap} onShow={showOnMap} />
        <SiteFooter />
      </TabPanel>
      <TabPanel value="compare" render={<main className="page" />}><CompareView aId={cmpA} bId={cmpB} setA={setCmpA} setB={setCmpB} /><SiteFooter /></TabPanel>
      <TabPanel value="glossary" render={<main className="page" />}><Glossary onShow={showOnMap} /><SiteFooter /></TabPanel>
      <TabPanel value="electorate" render={<main className="page" />}><Electorate onShow={showOnMap} /><SiteFooter /></TabPanel>
      <TabPanel value="method" render={<main className="page" />}><MethodPage /><SiteFooter /></TabPanel>
    </Tabs>
  );
}
