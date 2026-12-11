import { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { ALL, ANCHORS, BY_ID } from '../data';
import type { Entity, Family, Layer } from '../data/types';
import { DIMENSIONS } from '../data/dimensions';
import { affinity, dimDiffs, distance, rankAgainst, CORE_WEIGHT, coreMatch } from '../lib/vectors';
import { FAMILY_COLOR, FAMILY_LABEL, FAMILY_ORDER, LAYER_LABEL } from '../lib/colors';
import { Badges, ProfileChart } from './Profile';
import { GROUPS, PEW_SOURCE, GALLUP_IDEOLOGY, GALLUP_SOURCE, DSA_MEMBERS, DSA_SOURCE } from '../data/electorate';

// ───────────────────────────────────────── Entity picker
export function Picker({ value, onChange, label }: { value: string; onChange: (id: string) => void; label: string }) {
  const sorted = useMemo(() => {
    const order: Layer[] = ['ideology', 'descriptor', 'person', 'policy', 'group'];
    return order.map((l) => ({ l, items: ALL.filter((e) => e.layer === l).sort((a, b) => a.label.localeCompare(b.label)) }));
  }, []);
  return (
    <label className="picker">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {sorted.map(({ l, items }) => (
          <optgroup key={l} label={LAYER_LABEL[l]}>
            {items.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

// ───────────────────────────────────────── Compare
export function CompareView({ aId, bId, setA, setB }: { aId: string; bId: string; setA: (s: string) => void; setB: (s: string) => void }) {
  const a = BY_ID.get(aId)!, b = BY_ID.get(bId)!;
  const s = affinity(distance(a, b));
  const diffs = dimDiffs(a, b).sort((x, y) => x.diff - y.diff);
  const agree = diffs.filter((d) => d.diff <= 0.25).slice(0, 8);
  const differ = diffs.filter((d) => d.diff >= 0.75).reverse().slice(0, 8);
  const cmA = coreMatch(b, a), cmB = coreMatch(a, b);
  const fmt = (v: number) => (v > 0 ? '+' : '') + (v * 2).toFixed(v * 2 % 1 ? 1 : 0);
  return (
    <div className="page compare">
      <div className="cmp-head">
        <Picker label="A" value={aId} onChange={setA} />
        <button className="btn ghost" onClick={() => { setA(bId); setB(aId); }}>⇄</button>
        <Picker label="B" value={bId} onChange={setB} />
      </div>
      <div className="cmp-grid">
        <div className="card">
          <div className="cmp-score">
            <div className="big">{Math.round(s * 100)}%</div>
            <div>profile affinity<br /><span className="muted tiny">{diffs.length} shared axes</span></div>
          </div>
          {cmA.total > 0 && <p className="tiny"><b>{b.label}</b> shares {cmA.hit}/{cmA.total} of <b>{a.label}</b>’s defining tenets.</p>}
          {cmB.total > 0 && <p className="tiny"><b>{a.label}</b> shares {cmB.hit}/{cmB.total} of <b>{b.label}</b>’s defining tenets.</p>}
          <div className="legend-row"><span className="sw a" /> {a.label} <span className="sw b" /> {b.label}</div>
          <ProfileChart a={a} b={b} />
        </div>
        <div className="card">
          <h4>Where they agree</h4>
          <ul className="dl">{agree.length ? agree.map((d) => <li key={d.i}><b>{DIMENSIONS[d.i].label}</b> <span className="muted">({fmt(d.a)} vs {fmt(d.b)})</span></li>) : <li className="muted">Nothing closely shared.</li>}</ul>
          <h4>Where they split</h4>
          <ul className="dl">{differ.length ? differ.map((d) => (
            <li key={d.i}><b>{DIMENSIONS[d.i].label}</b>: {a.label} leans <i>{d.a > d.b ? DIMENSIONS[d.i].pos : DIMENSIONS[d.i].neg}</i>, {b.label} leans <i>{d.a > d.b ? DIMENSIONS[d.i].neg : DIMENSIONS[d.i].pos}</i></li>
          )) : <li className="muted">No sharp splits.</li>}</ul>
          <h4>About them</h4>
          {[a, b].map((e) => <div key={e.id} className="mini"><b>{e.label}</b><Badges e={e} /><p>{e.summary}</p></div>)}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────────────────── Glossary
export function Glossary({ onShow }: { onShow: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [fam, setFam] = useState<Family | 'all'>('all');
  const [layer, setLayer] = useState<Layer | 'terms'>('terms');
  const items = ALL.filter((e) =>
    (layer === 'terms' ? e.layer === 'ideology' || e.layer === 'descriptor' : e.layer === layer) &&
    (fam === 'all' || e.family === fam) &&
    (!q || (e.label + ' ' + e.summary + ' ' + (e.usage ?? '') + ' ' + (e.aka ?? []).join(' ')).toLowerCase().includes(q.toLowerCase())),
  ).sort((a, b) => FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family) || a.label.localeCompare(b.label));
  return (
    <div className="page">
      <div className="toolbar">
        <input className="search" placeholder="Search terms, definitions, usage…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={layer} onChange={(e) => setLayer(e.target.value as Layer | 'terms')}>
          <option value="terms">Ideologies & terms</option><option value="person">People</option><option value="policy">Policies</option><option value="group">Electorate groups</option>
        </select>
        <select value={fam} onChange={(e) => setFam(e.target.value as Family | 'all')}>
          <option value="all">All families</option>
          {FAMILY_ORDER.map((f) => <option key={f} value={f}>{FAMILY_LABEL[f]}</option>)}
        </select>
        <span className="muted tiny">{items.length} entries</span>
      </div>
      <div className="gloss-grid">
        {items.map((e) => {
          const near = rankAgainst(e, ANCHORS.filter((a) => a.layer === 'ideology')).slice(0, 3);
          return (
            <article key={e.id} className="gcard" style={{ borderTopColor: FAMILY_COLOR[e.family] }}>
              <h3>{e.label}</h3>
              {e.role && <div className="role">{e.role}</div>}
              <Badges e={e} />
              <p>{e.summary}</p>
              {e.usage && <p className="usage"><b>Usage:</b> {e.usage}</p>}
              <p className="tiny muted">Nearest: {near.map((n) => `${n.a.label} ${Math.round(n.s * 100)}%`).join(' · ')}</p>
              <button className="btn small" onClick={() => onShow(e.id)}>Show on map</button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

// ───────────────────────────────────────── Electorate
export function Electorate({ onShow }: { onShow: (id: string) => void }) {
  const [hov, setHov] = useState<string | null>(null);
  let acc = 0;
  const total = GROUPS.reduce((s, g) => s + (g.share ?? 0), 0);
  const groups = GROUPS.map((g) => BY_ID.get(g.id)!).slice().reverse(); // left → right
  return (
    <div className="page">
      <h2>Who is actually where</h2>
      <p className="lede">Self-labels hide most of the picture. Pew’s cluster analysis of 30 attitude questions (10,357 adults, Nov 2025, published June 2026) finds <b>nine</b> distinct groups. Five of them, a majority of Americans, hold <i>mixed</i> views that don’t fit neatly on either side.</p>
      <div className="stack">
        {groups.map((g) => {
          const left = (acc / total) * 100; acc += g.share!;
          return (
            <div key={g.id} className={`seg ${hov === g.id ? 'on' : ''}`} style={{ left: `${left}%`, width: `${(g.share! / total) * 100}%`, background: FAMILY_COLOR[g.family] }}
              onMouseEnter={() => setHov(g.id)} onMouseLeave={() => setHov(null)} onClick={() => onShow(g.id)} title={`${g.label}: ${g.share}%`}>
              <span>{g.share}%</span>
            </div>
          );
        })}
      </div>
      <div className="stack-ends"><span>← Democratic-leaning</span><span>Republican-leaning →</span></div>
      <div className="group-grid">
        {groups.map((g) => <GroupCard key={g.id} g={g} on={hov === g.id} onShow={onShow} />)}
      </div>
      <p className="tiny muted">Source: <a href={PEW_SOURCE} target="_blank" rel="noreferrer">Pew Research Center, “Beyond Red vs. Blue: The Political Typology” (2026)</a>. Shares are rounded by Pew and sum to 101%. The placement of each group on the map is our translation of Pew’s reported attitudes onto the 27 axes.</p>

      <div className="two-col">
        <div className="card">
          <h3>What Americans call themselves</h3>
          <p className="tiny muted">Gallup annual averages, U.S. adults</p>
          <GallupBars />
          <p className="tiny muted">In 2025 the conservative–liberal gap was the smallest in Gallup’s series, which goes back to 1992. Self-labels are sticky. Many self-described “conservatives” hold left-of-center economic views. <a href={GALLUP_SOURCE} target="_blank" rel="noreferrer">Gallup</a></p>
        </div>
        <div className="card">
          <h3>DSA membership</h3>
          <p className="tiny muted">Democratic Socialists of America, national dues-paying members</p>
          <DsaChart />
          <p className="tiny muted">Growth followed Sanders 2016 and Trump’s first term, fell after 2021, and then roughly doubled during Zohran Mamdani’s 2024–25 NYC mayoral campaign. <a href={DSA_SOURCE} target="_blank" rel="noreferrer">City & State</a>, InfluenceWatch</p>
        </div>
      </div>
    </div>
  );
}

function GroupCard({ g, on, onShow }: { g: Entity; on: boolean; onShow: (id: string) => void }) {
  const near = rankAgainst(g, ANCHORS.filter((a) => a.layer === 'ideology')).slice(0, 4);
  return (
    <article className={`gcard ${on ? 'on' : ''}`} style={{ borderTopColor: FAMILY_COLOR[g.family] }}>
      <h3>{g.label} <span className="muted">{g.share}%</span></h3>
      <div className="tiny"><b>{g.extra}</b></div>
      <p>{g.summary}</p>
      <p className="tiny muted">Closest ideologies: {near.map((n) => `${n.a.label} ${Math.round(n.s * 100)}%`).join(' · ')}</p>
      <button className="btn small" onClick={() => onShow(g.id)}>Show on map</button>
    </article>
  );
}

function GallupBars() {
  const cats = [
    { k: 'liberal' as const, label: 'Liberal', c: FAMILY_COLOR.left },
    { k: 'moderate' as const, label: 'Moderate', c: FAMILY_COLOR.center },
    { k: 'conservative' as const, label: 'Conservative', c: FAMILY_COLOR.right },
  ];
  return (
    <div className="gallup">
      {GALLUP_IDEOLOGY.map((row) => (
        <div key={row.year} className="g-row">
          <span className="g-year">{row.year}</span>
          <div className="g-bar">
            {cats.map((c) => <div key={c.k} style={{ width: `${row[c.k]}%`, background: c.c }} title={`${c.label} ${row[c.k]}%`}>{c.label} {row[c.k]}%</div>)}
          </div>
        </div>
      ))}
    </div>
  );
}

function DsaChart() {
  const w = 420, h = 170, m = { l: 44, r: 12, t: 12, b: 26 };
  const x = d3.scaleLinear().domain([2017.5, 2026.2]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100000]).range([h - m.b, m.t]);
  const line = d3.line<(typeof DSA_MEMBERS)[number]>().x((d) => x(d.date)).y((d) => y(d.members)).curve(d3.curveMonotoneX);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="dsa">
      {y.ticks(4).map((t) => <g key={t}><line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} className="grid" /><text x={m.l - 6} y={y(t) + 4} textAnchor="end">{t / 1000}k</text></g>)}
      {[2018, 2020, 2022, 2024, 2026].map((t) => <text key={t} x={x(t)} y={h - 6} textAnchor="middle">{t}</text>)}
      <path d={line(DSA_MEMBERS) ?? ''} className="dsa-line" />
      {DSA_MEMBERS.map((d) => <g key={d.label}><circle cx={x(d.date)} cy={y(d.members)} r={3.5} className="dsa-pt" /><text x={x(d.date)} y={y(d.members) - 8} textAnchor="middle" className="dsa-lbl">{(d.members / 1000).toFixed(0)}k</text></g>)}
    </svg>
  );
}

// ───────────────────────────────────────── Method
export function Method() {
  return (
    <div className="page prose">
      <h2>How this map is built</h2>
      <p>Every ideology, descriptor, politician, policy, and electorate group is a point in a <b>{DIMENSIONS.length}-dimensional stance space</b>. Each axis runs from −2 to +2. A score can be marked <b>“no stance”</b>: “hawk” says nothing about taxes, and the math respects that. A score can also be marked a <b>defining tenet</b> (weighted {CORE_WEIGHT}×). For example, public ownership is what makes socialism socialism.</p>
      <h3>1. The axes</h3>
      <table className="dims">
        <thead><tr><th>Axis</th><th>−2 pole</th><th>+2 pole</th></tr></thead>
        <tbody>{DIMENSIONS.map((d) => <tr key={d.key}><td><b>{d.label}</b><div className="tiny muted">{d.group}</div></td><td>{d.neg}</td><td>{d.pos}</td></tr>)}</tbody>
      </table>
      <h3>2. Distance</h3>
      <p>The distance between two points is a <b>masked, weighted RMS difference</b>. Axes where both have a stance count fully, with defining tenets weighted more. Axes where only one has a stance are compared against neutral at about a third of the weight. Axes where neither has a stance are ignored. Without this, single-issue words like “hawk” would collapse to the center. <b>Affinity</b> is <code>exp(−d²/0.5)</code>: 100% means an identical profile, and about 50% means substantial but partial overlap.</p>
      <h3>3. Projection</h3>
      <ul>
        <li><b>UMAP</b> (default) keeps local neighborhoods. Clusters are meaningful, but distances between far-apart clusters are only roughly to scale.</li>
        <li><b>t-SNE</b> separates clusters even more aggressively. Use it to see families, not global geometry.</li>
        <li><b>Classical MDS</b> is deterministic and preserves global distances as well as a flat projection can. It is the most “honest” view of the overall layout, and the first axis usually lines up with left–right.</li>
      </ul>
      <p>Only <b>ideologies and descriptor terms</b> define the map. In <i>anchored</i> mode (the default), politicians, policies, and Pew groups are placed at the weighted average position of their 4 nearest ideologies in the full space, so adding a layer never warps the ideology map. <i>Joint</i> mode embeds everything together instead. Change the seed to check which structure is stable: real clusters survive re-seeding.</p>
      <h3>4. Where the numbers come from, and what to distrust</h3>
      <ul>
        <li>Ideology scores are an <b>editorial synthesis</b> of standard political-science definitions, party platforms, and how each word is used in current US discourse. They are not survey data. Each entry carries a confidence rating.</li>
        <li>People are scored from voting records, platforms, and public statements, weighted toward their recent stances. For members of Congress, Voteview’s DW-NOMINATE gives an empirical one- or two-dimensional benchmark, and a future version could calibrate against it.</li>
        <li>Pew groups translate Pew’s reported attitude percentages onto the axes. The group shares come directly from Pew.</li>
        <li>Affinity is <b>not</b> a label. Two profiles can overlap on many policy positions and still differ on the tenet that defines an ideology. That is why rankings show defining-tenet matches next to affinity.</li>
        <li>Edit any score in <code>src/data/*.ts</code>. Every vector is a single readable line.</li>
      </ul>
    </div>
  );
}
