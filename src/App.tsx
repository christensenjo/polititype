import { useMemo, useState } from 'react';
import { ALL, ANCHORS, BY_ID } from './data';
import type { Layer } from './data/types';
import { DIMENSIONS } from './data/dimensions';
import { distance, distanceMatrix } from './lib/vectors';
import { embedWithScale, placeOnMap, type Method } from './lib/embed';
import { interpretAxes, type AxisInfo } from './lib/axes';
import { FAMILY_COLOR, FAMILY_LABEL, FAMILY_ORDER } from './lib/colors';
import { SiteFooter } from './components/SiteFooter';
import { MapView, type Placed } from './components/MapView';
import { Profile } from './components/Profile';
import { CompareView, Electorate, Glossary, Method as MethodPage } from './components/Views';
import { Logo } from './components/Logo';
import { Button, Checkbox, Dot, LayerMarker, Meta, Num, SearchInput, SectionLabel, SegmentedControl, Select, TabBar } from './components/ui';

const ANCHOR_D = distanceMatrix(ANCHORS);

type Tab = 'map' | 'compare' | 'glossary' | 'electorate' | 'method';
const TABS: { value: Tab; label: string }[] = [
  { value: 'map', label: 'Map' }, { value: 'compare', label: 'Compare' }, { value: 'glossary', label: 'Glossary' },
  { value: 'electorate', label: 'Electorate' }, { value: 'method', label: 'Method' },
];
const OVERLAYS: { l: Layer; label: string }[] = [
  { l: 'ideology', label: 'Ideologies' },
  { l: 'descriptor', label: 'Descriptor terms' },
  { l: 'person', label: 'Politicians & pundits' },
  { l: 'policy', label: 'Policies' },
  { l: 'group', label: 'Electorate (Pew 2026)' },
];
const panelId = (t: Tab) => `panel-${t}`;

/** `?tab=compare` opens that tab, so a tab can be linked to. */
function initialTab(): Tab {
  if (typeof window === 'undefined') return 'map';
  const t = new URLSearchParams(window.location.search).get('tab');
  return TABS.some((x) => x.value === t) ? (t as Tab) : 'map';
}

export default function App() {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [method, setMethod] = useState<Method>('umap');
  const [dims, setDims] = useState<2 | 3>(2);
  const [seed, setSeed] = useState(7);
  const [joint, setJoint] = useState(false);
  const [colorBy, setColorBy] = useState<'family' | number>('family');
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ ideology: true, descriptor: true, person: false, policy: false, group: false });
  const [labelOverlays, setLabelOverlays] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [cmpA, setCmpA] = useState('obama');
  const [cmpB, setCmpB] = useState('neoliberal');

  // Ideology map (anchors only) — recomputed only when projection settings change.
  const anchorEmb = useMemo(() => embedWithScale(ANCHOR_D, { method, dims, seed }), [method, dims, seed]);
  const anchorPos = anchorEmb.Y;

  const jointKey = joint ? (Object.keys(layers) as Layer[]).filter((l) => layers[l] && l !== 'ideology' && l !== 'descriptor').join(',') : '';
  const { points, unit, axes } = useMemo((): { points: Placed[]; unit: number | null; axes: AxisInfo[] | null } => {
    const visible = (l: Layer) => layers[l];
    if (joint) {
      const extra = ALL.filter((e) => e.layer !== 'ideology' && e.layer !== 'descriptor' && jointKey.split(',').includes(e.layer));
      const set = [...ANCHORS, ...extra];
      const Dset = distanceMatrix(set);
      const { Y: pos, unit } = embedWithScale(Dset, { method, dims, seed });
      const axes = unit ? interpretAxes(set, pos, unit, Dset) : null;
      return { points: set.map((e, i) => ({ e, p: pos[i] })).filter(({ e }) => visible(e.layer)), unit, axes };
    }
    const out: Placed[] = ANCHORS.map((e, i) => ({ e, p: anchorPos[i] })).filter(({ e }) => visible(e.layer));
    for (const e of ALL) {
      if (e.layer === 'ideology' || e.layer === 'descriptor' || !visible(e.layer)) continue;
      out.push({ e, p: placeOnMap(ANCHORS.map((a) => distance(e, a)), anchorPos) });
    }
    const axes = anchorEmb.unit ? interpretAxes(ANCHORS, anchorPos, anchorEmb.unit, ANCHOR_D) : null;
    return { points: out, unit: anchorEmb.unit, axes };
  }, [anchorPos, anchorEmb.unit, layers, joint, jointKey, method, dims, seed]);

  const sel = selected ? BY_ID.get(selected) : undefined;
  const selectTab = (t: Tab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === 'map') url.searchParams.delete('tab'); else url.searchParams.set('tab', t);
    window.history.replaceState(null, '', url);
  };
  const showOnMap = (id: string) => {
    const e = BY_ID.get(id)!;
    setLayers((l) => ({ ...l, [e.layer]: true }));
    setSelected(id);
    selectTab('map');
  };

  return (
    <div className="app">
      <header className="app-header">
        <Logo tagline="a map of American political vocabulary" />
        <TabBar tabs={TABS} value={tab} onChange={selectTab} label="Sections" panelId={panelId} />
      </header>

      {tab === 'map' && (
        <main className="map-layout" id={panelId('map')} role="tabpanel" aria-labelledby="tab-map">
          <aside className="controls">
            <SearchInput label="Find a term or person" placeholder="Find a term or person…" value={search} onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const q = search.toLowerCase();
                const hit = ALL.find((x) => x.label.toLowerCase() === q) ?? ALL.find((x) => x.label.toLowerCase().includes(q));
                if (hit) showOnMap(hit.id);
              }} />

            <SectionLabel as="h2">Layers</SectionLabel>
            {OVERLAYS.map(({ l, label }) => (
              <Checkbox key={l} checked={layers[l]} onChange={(on) => setLayers({ ...layers, [l]: on })}
                trailing={<Meta as="span"><Num>{ALL.filter((e) => e.layer === l).length}</Num></Meta>}>
                <span className="layer-key"><LayerMarker layer={l} /></span>{label}
              </Checkbox>
            ))}
            <Checkbox size="sm" checked={labelOverlays} onChange={setLabelOverlays}>Label people & policies</Checkbox>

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

            <SectionLabel as="h2">Color by</SectionLabel>
            <Select aria-label="Color points by" value={String(colorBy)} onChange={(e) => setColorBy(e.target.value === 'family' ? 'family' : Number(e.target.value))}>
              <option value="family">Ideological family</option>
              {DIMENSIONS.map((d, i) => <option key={d.key} value={i}>Axis: {d.label}</option>)}
            </Select>
            {colorBy === 'family' && (
              <ul className="fam-legend">
                {FAMILY_ORDER.map((f) => <li key={f}><Dot color={FAMILY_COLOR[f]} />{FAMILY_LABEL[f]}</li>)}
              </ul>
            )}
            <Meta className="note">Colors show conventional family labels. <b>Position</b> comes only from stance similarity across {DIMENSIONS.length} axes. When a point sits far from others of its color, that is the interesting part.</Meta>
            <SiteFooter />
          </aside>

          <section className="canvas" aria-label="Map">
            <MapView points={points} dims={dims} colorBy={colorBy} selectedId={selected} highlight={search} labelOverlays={labelOverlays} unit={unit} axes={axes} onSelect={setSelected} />
          </section>

          <aside className="detail">
            {sel ? (
              <Profile e={sel} onSelect={setSelected} onCompare={(id) => { setCmpA(id); setCmpB(id === 'neoliberal' ? 'socialist' : 'neoliberal'); selectTab('compare'); }} />
            ) : (
              <div className="empty">
                <h2>Beyond left vs. right</h2>
                <p>Each dot is a political term placed by how similar its <b>stances</b> are across <Num>{DIMENSIONS.length}</Num> policy and value axes, from redistribution and trade to foreign intervention, trust in experts, and civic vs. ethnic nationhood.</p>
                <p><b>Select any point</b> to see its definition, how the word is used (and abused), its closest neighbors, and its full stance profile.</p>
                <p>Try:</p>
                <ul className="try">
                  {[['demsoc', 'Democratic socialist vs. social democrat'], ['neoliberal', 'Who is actually “neoliberal”?'], ['woke', 'What “woke” really encodes'], ['maha', 'MAHA: left-meets-right'], ['globalist', '“Globalist” and its baggage']].map(([id, t]) => (
                    <li key={id}><Button variant="link" onClick={() => showOnMap(id)}>{t}</Button></li>
                  ))}
                  <li><Button variant="link" onClick={() => setLayers({ ...layers, person: true })}>Turn on politicians & pundits</Button></li>
                  <li><Button variant="link" onClick={() => { setCmpA('obama'); setCmpB('neoliberal'); selectTab('compare'); }}>Obama vs. neoliberalism vs. socialism</Button></li>
                </ul>
              </div>
            )}
          </aside>
        </main>
      )}
      {tab !== 'map' && (
        <main className="page" id={panelId(tab)} role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'compare' && <CompareView aId={cmpA} bId={cmpB} setA={setCmpA} setB={setCmpB} />}
          {tab === 'glossary' && <Glossary onShow={showOnMap} />}
          {tab === 'electorate' && <Electorate onShow={showOnMap} />}
          {tab === 'method' && <MethodPage />}
          <SiteFooter />
        </main>
      )}
    </div>
  );
}
