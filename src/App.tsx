import { useMemo, useState } from 'react';
import { ALL, ANCHORS, BY_ID } from './data';
import type { Layer } from './data/types';
import { DIMENSIONS } from './data/dimensions';
import { distance, distanceMatrix } from './lib/vectors';
import { embedWithScale, placeOnMap, type Method } from './lib/embed';
import { interpretAxes, type AxisInfo } from './lib/axes';
import { FAMILY_COLOR, FAMILY_LABEL, FAMILY_ORDER } from './lib/colors';
import { MapView, type Placed } from './components/MapView';
import { Profile } from './components/Profile';
import { CompareView, Electorate, Glossary, Method as MethodPage } from './components/Views';

const ANCHOR_D = distanceMatrix(ANCHORS);

type Tab = 'map' | 'compare' | 'glossary' | 'electorate' | 'method';
const OVERLAYS: { l: Layer; label: string; glyph: string }[] = [
  { l: 'ideology', label: 'Ideologies', glyph: '●' },
  { l: 'descriptor', label: 'Descriptor terms', glyph: '◌' },
  { l: 'person', label: 'Politicians & pundits', glyph: '•' },
  { l: 'policy', label: 'Policies', glyph: '◆' },
  { l: 'group', label: 'Electorate (Pew 2026)', glyph: '◯' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('map');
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
  const showOnMap = (id: string) => {
    const e = BY_ID.get(id)!;
    setLayers((l) => ({ ...l, [e.layer]: true }));
    setSelected(id);
    setTab('map');
  };

  return (
    <div className="app">
      <header>
        <div className="brand"><span className="logo">◎</span> Ideoscope <span className="sub">a map of American political vocabulary</span></div>
        <nav>
          {(['map', 'compare', 'glossary', 'electorate', 'method'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {{ map: 'Map', compare: 'Compare', glossary: 'Glossary', electorate: 'Electorate', method: 'Method' }[t]}
            </button>
          ))}
        </nav>
      </header>

      {tab === 'map' && (
        <main className="map-layout">
          <aside className="controls">
            <input className="search" placeholder="Find a term or person…" value={search} onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const q = search.toLowerCase();
                const hit = ALL.find((x) => x.label.toLowerCase() === q) ?? ALL.find((x) => x.label.toLowerCase().includes(q));
                if (hit) showOnMap(hit.id);
              }} />

            <h5>Layers</h5>
            {OVERLAYS.map(({ l, label, glyph }) => (
              <label key={l} className="chk">
                <input type="checkbox" checked={layers[l]} onChange={(e) => setLayers({ ...layers, [l]: e.target.checked })} />
                <span className="glyph">{glyph}</span> {label} <span className="muted tiny">{ALL.filter((e) => e.layer === l).length}</span>
              </label>
            ))}
            <label className="chk tiny"><input type="checkbox" checked={labelOverlays} onChange={(e) => setLabelOverlays(e.target.checked)} /> Label people & policies</label>

            <h5>Projection</h5>
            <div className="seg-ctl">
              {(['umap', 'tsne', 'mds'] as Method[]).map((m) => (
                <button key={m} className={method === m ? 'on' : ''} onClick={() => setMethod(m)}>{{ umap: 'UMAP', tsne: 't-SNE', mds: 'MDS' }[m]}</button>
              ))}
            </div>
            <div className="seg-ctl">
              {([2, 3] as const).map((d) => <button key={d} className={dims === d ? 'on' : ''} onClick={() => setDims(d)}>{d}D</button>)}
            </div>
            <div className="row">
              <button className="btn small" disabled={method === 'mds'} onClick={() => setSeed((s) => s + 1)}>↻ Re-seed</button>
              <span className="muted tiny">seed {seed}</span>
            </div>
            <label className="chk tiny" title="Anchored: overlays are placed relative to the fixed ideology map. Joint: everything is embedded together.">
              <input type="checkbox" checked={joint} onChange={(e) => setJoint(e.target.checked)} /> Joint embedding (overlays shape the map)
            </label>

            <h5>Color by</h5>
            <select value={String(colorBy)} onChange={(e) => setColorBy(e.target.value === 'family' ? 'family' : Number(e.target.value))}>
              <option value="family">Ideological family</option>
              {DIMENSIONS.map((d, i) => <option key={d.key} value={i}>Axis: {d.label}</option>)}
            </select>
            {colorBy === 'family' && (
              <ul className="fam-legend">
                {FAMILY_ORDER.map((f) => <li key={f}><span className="dot" style={{ background: FAMILY_COLOR[f] }} />{FAMILY_LABEL[f]}</li>)}
              </ul>
            )}
            <p className="tiny muted note">Colors show conventional family labels. <b>Position</b> comes only from stance similarity across {DIMENSIONS.length} axes. When a point sits far from others of its color, that is the interesting part.</p>
          </aside>

          <section className="canvas">
            <MapView points={points} dims={dims} colorBy={colorBy} selectedId={selected} highlight={search} labelOverlays={labelOverlays} unit={unit} axes={axes} onSelect={setSelected} />
          </section>

          <aside className="detail">
            {sel ? (
              <Profile e={sel} onSelect={setSelected} onCompare={(id) => { setCmpA(id); setCmpB(id === 'neoliberal' ? 'socialist' : 'neoliberal'); setTab('compare'); }} />
            ) : (
              <div className="empty">
                <h2>Beyond left vs. right</h2>
                <p>Each dot is a political term placed by how similar its <b>stances</b> are across {DIMENSIONS.length} policy and value axes, from redistribution and trade to foreign intervention, trust in experts, and civic vs. ethnic nationhood.</p>
                <p><b>Click any point</b> to see its definition, how the word is used (and abused), its closest neighbors, and its full stance profile.</p>
                <p>Try:</p>
                <ul className="try">
                  {[['demsoc', 'Democratic socialist vs. social democrat'], ['neoliberal', 'Who is actually “neoliberal”?'], ['woke', 'What “woke” really encodes'], ['maha', 'MAHA: left-meets-right'], ['globalist', '“Globalist” and its baggage']].map(([id, t]) => (
                    <li key={id}><button className="link-btn" onClick={() => showOnMap(id)}>{t}</button></li>
                  ))}
                  <li><button className="link-btn" onClick={() => setLayers({ ...layers, person: true })}>Turn on politicians & pundits</button></li>
                  <li><button className="link-btn" onClick={() => { setCmpA('obama'); setCmpB('neoliberal'); setTab('compare'); }}>Obama vs. neoliberalism vs. socialism</button></li>
                </ul>
              </div>
            )}
          </aside>
        </main>
      )}
      {tab === 'compare' && <CompareView aId={cmpA} bId={cmpB} setA={setCmpA} setB={setCmpB} />}
      {tab === 'glossary' && <Glossary onShow={showOnMap} />}
      {tab === 'electorate' && <Electorate onShow={showOnMap} />}
      {tab === 'method' && <MethodPage />}
    </div>
  );
}
