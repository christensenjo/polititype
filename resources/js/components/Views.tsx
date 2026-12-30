import { useMemo, useState, type CSSProperties } from 'react';
import * as d3 from 'd3';
import { useDataset } from '../data';
import type { Electorate as ElectorateData, Entity, Family, Layer } from '../data/types';
import { affinity, dimDiffs, distance, rankAgainst, CORE_WEIGHT, coreMatch } from '../lib/vectors';
import { FAMILY_COLOR, FAMILY_LABEL, FAMILY_ORDER, LAYER_LABEL } from '../lib/colors';
import { Badges, ProfileChart } from './Profile';
import { Badge, Button, Card, Dot, Meta, Num, SearchInput, Select, Text } from './ui';

// ───────────────────────────────────────── Entity picker
const pickerGroups = (all: Entity[]) => (['ideology', 'descriptor', 'person', 'policy', 'group'] as Layer[]).map((l) => ({
  label: LAYER_LABEL[l],
  options: all.filter((e) => e.layer === l).sort((a, b) => a.label.localeCompare(b.label)).map((e) => ({ value: e.id, label: e.label })),
}));
export function Picker({ value, onChange, label }: { value: string; onChange: (id: string) => void; label: string }) {
  const { all } = useDataset();
  const PICKER_GROUPS = useMemo(() => pickerGroups(all), [all]);
  return (
    <div className="picker">
      <Select label={label} showLabel value={value} onChange={onChange} groups={PICKER_GROUPS} />
    </div>
  );
}

// ───────────────────────────────────────── Compare
/** A pole phrase ("hawkish, use force abroad") as one badge per comma-separated part. */
function PoleTags({ text }: { text: string }) {
  return (
    <span className="pole-tags">
      {text.split(/,\s*/).map((t) => <Badge key={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</Badge>)}
    </span>
  );
}

/** A small −2…+2 scale with both entities' marks; equal marks are nudged apart so both stay visible. */
function Gauge({ a, b, label }: { a: number; b: number; label: string }) {
  const W = 132, P = 6, x = (v: number) => P + ((v + 1) / 2) * (W - 2 * P);
  const nudge = Math.abs(a - b) < 0.05 ? 3 : 0;
  return (
    <svg className="gauge" viewBox={`0 0 ${W} 18`} role="img" aria-label={label}>
      <line className="gauge-axis" x1={P} x2={W - P} y1={9} y2={9} />
      {[-1, -0.5, 0, 0.5, 1].map((v) => (
        <line key={v} className={v === 0 ? 'gauge-mid' : 'gauge-tick'} x1={x(v)} x2={x(v)} y1={v === 0 ? 3 : 5} y2={v === 0 ? 15 : 13} />
      ))}
      <circle cx={x(a) - (a <= b ? nudge : -nudge)} cy={9} r={4.5} fill="var(--a)" />
      <circle cx={x(b) + (a <= b ? nudge : -nudge)} cy={9} r={4.5} fill="var(--b)" />
    </svg>
  );
}

export function CompareView({ aId, bId, setA, setB }: { aId: string; bId: string; setA: (s: string) => void; setB: (s: string) => void }) {
  const { byId, dimensions } = useDataset();
  const a = byId.get(aId)!, b = byId.get(bId)!;
  const s = affinity(distance(a, b));
  const diffs = dimDiffs(a, b).sort((x, y) => x.diff - y.diff);
  const agree = diffs.filter((d) => d.diff <= 0.25).slice(0, 8);
  const differ = diffs.filter((d) => d.diff >= 0.75).reverse().slice(0, 8);
  const cmA = coreMatch(b, a), cmB = coreMatch(a, b);
  const fmt = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 2).toFixed(v * 2 % 1 ? 1 : 0);
  return (
    <div className="compare">
      <div className="cmp-head">
        <Picker label="A" value={aId} onChange={setA} />
        <Button variant="ghost" icon="swap" label="Swap A and B" onClick={() => { setA(bId); setB(aId); }} />
        <Picker label="B" value={bId} onChange={setB} />
      </div>
      <div className="cmp-grid">
        <Card>
          <div className="cmp-score">
            <Num className="big">{Math.round(s * 100)}%</Num>
            <div>profile affinity<br /><Meta as="span"><Num>{diffs.length}</Num> shared axes</Meta></div>
          </div>
          {cmA.total > 0 && <Text size="sm"><b>{b.label}</b> shares <Num>{cmA.hit}/{cmA.total}</Num> of <b>{a.label}</b>’s defining tenets.</Text>}
          {cmB.total > 0 && <Text size="sm"><b>{a.label}</b> shares <Num>{cmB.hit}/{cmB.total}</Num> of <b>{b.label}</b>’s defining tenets.</Text>}
          <div className="legend-row"><Dot color="var(--a)" size="lg" /> {a.label} <Dot color="var(--b)" size="lg" /> {b.label}</div>
          <ProfileChart a={a} b={b} />
        </Card>
        <div className="cmp-side">
        <Card>
          <h3 className="card-title"><span>Where they agree</span><Num className="card-title-num">{agree.length} axes</Num></h3>
          <ul className="split">{agree.length ? agree.map((d) => {
            const dim = dimensions[d.i];
            const mid = (d.a + d.b) / 2;
            return (
              <li key={d.i} className="cmp-row">
                <div className="cmp-row-text">
                  <span className="cmp-row-name">{dim.label}</span>
                  <PoleTags text={Math.abs(mid) < 0.125 ? 'neutral' : mid > 0 ? dim.pos : dim.neg} />
                </div>
                <Gauge a={d.a} b={d.b} label={`${a.label} ${fmt(d.a)}, ${b.label} ${fmt(d.b)}`} />
              </li>
            );
          }) : <li className="muted">Nothing closely shared.</li>}</ul>
        </Card>
        <Card>
          <h3 className="card-title"><span>Where they split</span><Num className="card-title-num">{differ.length} axes</Num></h3>
          <ul className="split">{differ.length ? differ.map((d) => {
            const dim = dimensions[d.i];
            // Each side is named by the pole it sits nearer to, relative to the other.
            const aPos = d.a > d.b;
            return (
              <li key={d.i} className="cmp-row">
                <div className="cmp-row-text">
                  <span className="cmp-row-name">{dim.label}</span>
                  <div className="split-side"><Dot color="var(--a)" size="sm" /><span className="split-who">{a.label}</span><PoleTags text={aPos ? dim.pos : dim.neg} /></div>
                  <div className="split-side"><Dot color="var(--b)" size="sm" /><span className="split-who">{b.label}</span><PoleTags text={aPos ? dim.neg : dim.pos} /></div>
                </div>
                <Gauge a={d.a} b={d.b} label={`${a.label} ${fmt(d.a)}, ${b.label} ${fmt(d.b)}`} />
              </li>
            );
          }) : <li className="muted">No sharp splits.</li>}</ul>
        </Card>
        <Card>
          <h3 className="card-title">About them</h3>
          {[a, b].map((e, i) => (
            <div key={e.id} className="mini">
              <div className="mini-name"><Dot color={i === 0 ? 'var(--a)' : 'var(--b)'} size="sm" /><b>{e.label}</b></div>
              <Badges e={e} /><p>{e.summary}</p>
            </div>
          ))}
        </Card>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────────────────── Glossary
const KIND_OPTIONS: { value: Layer | 'terms'; label: string }[] = [
  { value: 'terms', label: 'Ideologies & terms' }, { value: 'person', label: 'People' }, { value: 'policy', label: 'Policies' }, { value: 'group', label: 'Electorate groups' },
];
const FAMILY_OPTIONS: { value: Family | 'all'; label: string }[] = [{ value: 'all', label: 'All families' }, ...FAMILY_ORDER.map((f) => ({ value: f, label: FAMILY_LABEL[f] }))];
export function Glossary({ onShow }: { onShow: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [fam, setFam] = useState<Family | 'all'>('all');
  const [layer, setLayer] = useState<Layer | 'terms'>('terms');
  const { all, ideologies } = useDataset();
  const items = all.filter((e) =>
    (layer === 'terms' ? e.layer === 'ideology' || e.layer === 'descriptor' : e.layer === layer) &&
    (fam === 'all' || e.family === fam) &&
    (!q || (e.label + ' ' + e.summary + ' ' + (e.usage ?? '') + ' ' + (e.aka ?? []).join(' ')).toLowerCase().includes(q.toLowerCase())),
  ).sort((a, b) => FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family) || a.label.localeCompare(b.label));
  return (
    <div>
      <div className="toolbar">
        <SearchInput className="toolbar-search" label="Search the glossary" placeholder="Search terms, definitions, usage…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select<Layer | 'terms'> className="toolbar-select" label="Kind of entry" value={layer} onChange={setLayer} options={KIND_OPTIONS} />
        <Select<Family | 'all'> className="toolbar-select" label="Ideological family" value={fam} onChange={setFam} options={FAMILY_OPTIONS} />
        <Meta as="span"><Num>{items.length}</Num> entries</Meta>
      </div>
      <div className="gloss-grid">
        {items.map((e) => {
          const near = rankAgainst(e, ideologies).slice(0, 3);
          return (
            <Card as="article" key={e.id} className="gcard">
              <h3>{e.label}</h3>
              {e.role && <div className="role">{e.role}</div>}
              <Badges e={e} />
              <p>{e.summary}</p>
              {e.usage && <p className="usage"><b>Usage:</b> {e.usage}</p>}
              <Meta>Nearest: {near.map((n) => `${n.a.label} ${Math.round(n.s * 100)}%`).join(' · ')}</Meta>
              <Button size="sm" onClick={() => onShow(e.id)}>Show on map</Button>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// ───────────────────────────────────────── Electorate
export function Electorate({ onShow }: { onShow: (id: string) => void }) {
  const [hov, setHov] = useState<string | null>(null);
  const { all, dimensions, electorate } = useDataset();
  const GROUPS = all.filter((e) => e.layer === 'group');
  const total = GROUPS.reduce((s, g) => s + (g.share ?? 0), 0);
  const groups = GROUPS.slice().reverse(); // left → right
  // Each group's slice of the bar, as percentages of its width. The stacked bar and every card's locator read these.
  let acc = 0;
  const slices = groups.map((g) => { const s = { g, left: (acc / total) * 100, width: (g.share! / total) * 100 }; acc += g.share!; return s; });
  return (
    <div>
      <h2>Who is actually where</h2>
      <p className="lede">Self-labels hide most of the picture. Pew’s cluster analysis of 30 attitude questions (10,357 adults, Nov 2025, published June 2026) finds <b>nine</b> distinct groups. Five of them, a majority of Americans, hold <i>mixed</i> views that don’t fit neatly on either side.</p>
      <div className="stack">
        {slices.map(({ g, left, width }) => {
          return (
            <Button variant="mark" key={g.id} color={FAMILY_COLOR[g.family]} className={`seg ${hov === g.id ? 'on' : ''}`} style={{ left: `${left}%`, width: `${width}%` }}
              onMouseEnter={() => setHov(g.id)} onMouseLeave={() => setHov(null)} onFocus={() => setHov(g.id)} onBlur={() => setHov(null)}
              onClick={() => onShow(g.id)} title={`${g.label}: ${g.share}%`} label={`${g.label}, ${g.share}%. Show on map`}>
              <Num>{g.share}%</Num>
            </Button>
          );
        })}
      </div>
      <div className="stack-ends"><span>← Democratic-leaning</span><span>Republican-leaning →</span></div>
      <div className="group-grid">
        {groups.map((g) => <GroupCard key={g.id} g={g} slices={slices} on={hov === g.id} onHover={setHov} onShow={onShow} />)}
      </div>
      <Meta>Source: <a href={electorate.source} target="_blank" rel="noreferrer">“Beyond Red vs. Blue: The Political Typology.” Pew Research Center, Washington, D.C. (June 10, 2026)</a>. Group names and shares are Pew’s; shares are rounded by Pew and sum to 101%. The placement of each group on the map is our own translation of Pew’s reported attitudes onto the {dimensions.length} axes. Pew Research Center bears no responsibility for the analyses or interpretations of the data presented here.</Meta>

      <div className="two-col">
        <Card>
          <h3>What Americans call themselves</h3>
          <Meta>Gallup annual average, U.S. adults, 2025</Meta>
          <GallupBars gallup={electorate.gallup} />
          <Meta>In 2025 the conservative–liberal gap was the smallest in Gallup’s series, which goes back to 1992. Self-labels are sticky. Many self-described “conservatives” hold left-of-center economic views. Source: <a href={electorate.gallup.source} target="_blank" rel="noreferrer">Jeffrey M. Jones, “New High of 45% in U.S. Identify as Political Independents,” Gallup (Jan 12, 2026)</a>.</Meta>
        </Card>
        <Card>
          <h3>DSA membership</h3>
          <Meta>Democratic Socialists of America, national dues-paying members</Meta>
          <DsaChart members={electorate.dsa.members} />
          <Meta>Growth followed Sanders 2016 and Trump’s first term, fell after 2021, and then roughly doubled during Zohran Mamdani’s 2024–25 NYC mayoral campaign. <a href={electorate.dsa.source} target="_blank" rel="noreferrer">City & State</a>, InfluenceWatch</Meta>
        </Card>
      </div>
    </div>
  );
}

/**
 * The stacked bar in miniature, with only this group's slice in colour: it shows the group's share and where it
 * sits from Democratic- to Republican-leaning, so the colour carries data instead of decorating the card.
 */
function Locator({ g, slices }: { g: Entity; slices: { g: Entity; left: number; width: number }[] }) {
  return (
    <div className="locator" aria-hidden="true">
      {slices.map((s) => (
        <span key={s.g.id} className={s.g.id === g.id ? 'locator-here' : undefined}
          style={{ left: `${s.left}%`, width: `${s.width}%`, ...(s.g.id === g.id ? { '--mark': FAMILY_COLOR[g.family] } : {}) } as CSSProperties} />
      ))}
    </div>
  );
}

function GroupCard({ g, slices, on, onHover, onShow }: {
  g: Entity; slices: { g: Entity; left: number; width: number }[]; on: boolean; onHover: (id: string | null) => void; onShow: (id: string) => void;
}) {
  const near = rankAgainst(g, useDataset().ideologies).slice(0, 4);
  return (
    <Card as="article" className="gcard" selected={on} onMouseEnter={() => onHover(g.id)} onMouseLeave={() => onHover(null)}>
      <Locator g={g} slices={slices} />
      <h3 className="gcard-title"><span>{g.label}</span><Num className="gcard-share">{g.share}%</Num></h3>
      <Text as="div" size="sm"><b>{g.extra}</b></Text>
      <p>{g.summary}</p>
      <Meta>Closest ideologies: {near.map((n) => `${n.a.label} ${Math.round(n.s * 100)}%`).join(' · ')}</Meta>
      <Button size="sm" onClick={() => onShow(g.id)}>Show on map</Button>
    </Card>
  );
}

function GallupBars({ gallup }: { gallup: ElectorateData['gallup'] }) {
  const cats = [
    { k: 'liberal' as const, label: 'Liberal', c: FAMILY_COLOR.left },
    { k: 'moderate' as const, label: 'Moderate', c: FAMILY_COLOR.center },
    { k: 'conservative' as const, label: 'Conservative', c: FAMILY_COLOR.right },
  ];
  return (
    <div className="gallup">
      {gallup.ideology.map((row) => (
        <div key={row.year} className="g-row">
          <Num className="g-year">{row.year}</Num>
          <div className="g-bar">
            {cats.map((c) => <div key={c.k} style={{ width: `${row[c.k]}%`, background: c.c }} title={`${c.label} ${row[c.k]}%`}>{c.label} {row[c.k]}%</div>)}
          </div>
        </div>
      ))}
    </div>
  );
}

function DsaChart({ members }: { members: ElectorateData['dsa']['members'] }) {
  const w = 420, h = 170, m = { l: 44, r: 12, t: 12, b: 26 };
  const x = d3.scaleLinear().domain([2017.5, 2026.2]).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain([0, 100000]).range([h - m.b, m.t]);
  const line = d3.line<(typeof members)[number]>().x((d) => x(d.date)).y((d) => y(d.members)).curve(d3.curveMonotoneX);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="dsa">
      {y.ticks(4).map((t) => <g key={t}><line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} className="grid" /><text x={m.l - 6} y={y(t) + 4} textAnchor="end">{t / 1000}k</text></g>)}
      {[2018, 2020, 2022, 2024, 2026].map((t) => <text key={t} x={x(t)} y={h - 6} textAnchor="middle">{t}</text>)}
      <path d={line(members) ?? ''} className="dsa-line" />
      {members.map((d) => <g key={d.label}><circle cx={x(d.date)} cy={y(d.members)} r={3.5} className="dsa-pt" /><text x={x(d.date)} y={y(d.members) - 8} textAnchor="middle" className="dsa-lbl">{(d.members / 1000).toFixed(0)}k</text></g>)}
    </svg>
  );
}

// ───────────────────────────────────────── Method
export function Method() {
  const { dimensions } = useDataset();
  return (
    <div className="prose">
      <h2>How this map is built</h2>
      <p>Every ideology, descriptor, politician, policy, and electorate group is a point in a <b>{dimensions.length}-dimensional stance space</b>. Each axis runs from −2 to +2. A score can be marked <b>“no stance”</b>: “hawk” says nothing about taxes, and the math respects that. A score can also be marked a <b>defining tenet</b> (weighted {CORE_WEIGHT}×). For example, public ownership is what makes socialism socialism.</p>
      <h3>1. The axes</h3>
      <table className="dims">
        <thead><tr><th>Axis</th><th>−2 pole</th><th>+2 pole</th></tr></thead>
        <tbody>{dimensions.map((d) => <tr key={d.key}><td><b>{d.label}</b><Meta as="div">{d.group}</Meta></td><td>{d.neg}</td><td>{d.pos}</td></tr>)}</tbody>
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
        <li>Edit any score in <code>data/*.json</code>. Every vector is a single readable line.</li>
      </ul>
      <h3>5. Sources and independence</h3>
      <p>Polititype is an independent project. It is not affiliated with, sponsored by or endorsed by Pew Research Center, Gallup, Democratic Socialists of America, Voteview or any other organization or person it cites or maps. Pew’s typology groups and shares are cited from “Beyond Red vs. Blue: The Political Typology,” Pew Research Center, Washington, D.C. (June 10, 2026); Pew Research Center bears no responsibility for the analyses or interpretations of the data presented here. Gallup figures are cited from Gallup’s published article and linked to it. DSA membership counts come from <a href="https://www.cityandstateny.com/politics/2026/01/dsas-membership-nearly-doubled-start-mamdani-campaign/410966/" target="_blank" rel="noreferrer">City & State</a> and InfluenceWatch.</p>
    </div>
  );
}
