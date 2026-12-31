import { useLayoutEffect, useMemo, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { useDataset } from '../data';
import type { Electorate as ElectorateData, Entity, Family, Layer } from '../data/types';
import { affinity, dimDiffs, distance, rankAgainst, CORE_WEIGHT, coreMatch } from '../lib/vectors';
import { FAMILY_COLOR, FAMILY_LABEL, FAMILY_ORDER, LAYER_LABEL } from '../lib/colors';
import { Badges, ProfileChart } from './Profile';
import { groupDimensions } from '../lib/axes';
import { formsOf, GLOSSARY_TERMS, TERM_BY_SLUG, useVocabNav, vocabLinker, type GlossaryTerm } from '../lib/vocab';
import { Badge, Button, Card, Dot, LinkButton, Meta, Num, SearchInput, SectionLabel, Select, Text } from './ui';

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
  const nav = useVocabNav();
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
              <Badges e={e} /><p>{vocabLinker(nav, e.id)(e.summary)}</p>
            </div>
          ))}
        </Card>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────────────────── Glossary
type Kind = 'all' | 'terms' | 'person' | 'policy' | 'group' | 'vocab';
const KIND_OPTIONS: { value: Kind; label: string }[] = [
  { value: 'all', label: 'All layers' }, { value: 'terms', label: 'Ideologies & terms' }, { value: 'person', label: 'People' },
  { value: 'policy', label: 'Policies' }, { value: 'group', label: 'Electorate groups' }, { value: 'vocab', label: 'Other political terms' },
];
const kindOf = (e: Entity): Kind => (e.layer === 'ideology' || e.layer === 'descriptor' ? 'terms' : e.layer);
const FAMILY_OPTIONS: { value: Family | 'all'; label: string }[] = [{ value: 'all', label: 'All families' }, ...FAMILY_ORDER.map((f) => ({ value: f, label: FAMILY_LABEL[f] }))];
const matchesQuery = (q: string, ...texts: (string | undefined)[]) => !q || texts.join(' ').toLowerCase().includes(q.toLowerCase());
/** The view-transition-name a list card and the entry page share, so the card grows into the page and back. */
export const GLOSS_MORPH = 'gloss-morph';

/** A plain left click, which the app handles in place; any other click opens the link as usual. */
const plainClick = (ev: MouseEvent) => ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey;

/**
 * Every entry, filtered by layer, family and a search. "All layers" groups the entries under one heading per layer,
 * each ordered by family. Each card opens the entry's own page; `returnTo` is the card the visitor came back from,
 * which shares the page's view-transition name and is scrolled into view.
 */
export function Glossary({ onShow, onOpen, returnTo }: {
  onShow: (id: string) => void; onOpen: (slug: string, card: HTMLElement) => void; returnTo: string | null;
}) {
  const { all, ideologies } = useDataset();
  const [q, setQ] = useState('');
  const [fam, setFam] = useState<Family | 'all'>('all');
  const [layer, setLayer] = useState<Kind>('all');
  const nav = useVocabNav();
  useLayoutEffect(() => {
    if (returnTo) document.querySelector(`[data-slug="${returnTo}"]`)?.scrollIntoView({ block: 'center' });
  }, [returnTo]);
  const items = all.filter((e) =>
    (layer === 'all' || kindOf(e) === layer) && (fam === 'all' || e.family === fam) && matchesQuery(q, e.label, e.summary, e.usage, ...(e.aka ?? [])),
  ).sort((a, b) => FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family) || a.label.localeCompare(b.label));
  const terms = (layer === 'all' || layer === 'vocab') && fam === 'all' ? GLOSSARY_TERMS.filter((t) => matchesQuery(q, t.label, t.summary)) : [];
  // The card grows into the entry's page; a click on its own buttons and links does what they do instead.
  const open = (slug: string) => (ev: MouseEvent<HTMLElement>) => {
    if (!plainClick(ev) || (ev.target as HTMLElement).closest('a, button')) return;
    onOpen(slug, ev.currentTarget);
  };
  const title = (slug: string, label: string) => (
    <h3><a href={`/glossary/${slug}`} onClick={(ev) => {
      if (!plainClick(ev)) return;
      ev.preventDefault();
      onOpen(slug, ev.currentTarget.closest('article')!);
    }}>{label}</a></h3>
  );
  const morph = (slug: string): CSSProperties | undefined => (slug === returnTo ? { viewTransitionName: GLOSS_MORPH } : undefined);
  const entryCard = (e: Entity) => {
    const near = rankAgainst(e, ideologies).slice(0, 3);
    const link = vocabLinker(nav, e.id);
    return (
      <Card as="article" key={e.id} id={`gloss-${e.id}`} data-slug={e.slug} className="gcard gcard--open" style={morph(e.slug)} onClick={open(e.slug)}>
        {title(e.slug, e.label)}
        {e.role && <div className="role">{e.role}</div>}
        <Badges e={e} />
        <p>{link(e.summary)}</p>
        {e.usage && <p className="usage"><b>Usage:</b> {link(e.usage)}</p>}
        <Meta>Nearest: {near.map((n) => `${n.a.label} ${Math.round(n.s * 100)}%`).join(' · ')}</Meta>
        <Button size="sm" onClick={() => onShow(e.id)}>Show on map</Button>
      </Card>
    );
  };
  const termCard = (t: GlossaryTerm) => (
    <Card as="article" key={t.id} id={`gloss-${t.id}`} data-slug={t.slug} className="gcard gcard--open" style={morph(t.slug)} onClick={open(t.slug)}>
      {title(t.slug, t.label)}
      <p>{vocabLinker(nav, t.id)(t.summary)}</p>
      <Meta>Background term. It has no point on the map.</Meta>
    </Card>
  );
  const sections = layer !== 'all' ? null : KIND_OPTIONS.slice(1).map(({ value, label }) => ({
    value, label, cards: value === 'vocab' ? terms.map(termCard) : items.filter((e) => kindOf(e) === value).map(entryCard),
  })).filter((sec) => sec.cards.length);
  return (
    <div>
      <div className="toolbar">
        <SearchInput className="toolbar-search" label="Search the glossary" placeholder="Search terms, definitions, usage…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select<Kind> className="toolbar-select" label="Layer" value={layer} onChange={setLayer} options={KIND_OPTIONS} />
        <Select<Family | 'all'> className="toolbar-select" label="Ideological family" value={fam} onChange={setFam} options={FAMILY_OPTIONS} />
        <Meta as="span"><Num>{items.length + terms.length}</Num> entries</Meta>
      </div>
      {sections ? sections.map((sec) => (
        <section key={sec.value} className="gloss-section" aria-label={sec.label}>
          <SectionLabel as="h2">{sec.label} <Num className="gloss-section-count">{sec.cards.length}</Num></SectionLabel>
          <div className="gloss-grid">{sec.cards}</div>
        </section>
      )) : <div className="gloss-grid">{items.map(entryCard)}{terms.map(termCard)}</div>}
    </div>
  );
}

/**
 * One glossary entry's page: everything the dataset holds about it, in one large container. The heading row keeps
 * room for a picture beside the title, and the body for longer writing, neither of which exists yet.
 */
export function GlossaryEntry({ slug, onBack, onShow, onCompare, onOpen }: {
  slug: string; onBack: () => void; onShow: (id: string) => void; onCompare: (id: string) => void; onOpen: (slug: string) => void;
}) {
  const { all, ideologies, dimensions, electorate } = useDataset();
  const nav = useVocabNav();
  const e = all.find((x) => x.slug === slug);
  const term = e ? undefined : TERM_BY_SLUG.get(slug);
  const back = <div className="toolbar"><LinkButton variant="ghost" icon="arrow-left" label="Back" title="Back" href="/glossary" onNavigate={onBack} /></div>;
  if (!e && !term) return <>{back}<p>This entry is not in the glossary.</p></>;
  const id = e?.id ?? term!.id;
  const label = e?.label ?? term!.label;
  const link = vocabLinker(nav, id);
  const aliases = [...new Set([...(e?.aka ?? []), ...formsOf(id)])].filter((f) => f.toLowerCase() !== label.toLowerCase());
  const entryLink = (x: Entity, children: ReactNode) => (
    <a href={`/glossary/${x.slug}`} onClick={(ev) => { if (!plainClick(ev)) return; ev.preventDefault(); onOpen(x.slug); }}>{children}</a>
  );
  const people = all.filter((x) => x.layer === 'person');
  const rankList = (pool: Entity[], n: number) => (
    <ul className="rank gentry-rank">
      {rankAgainst(e!, pool).slice(0, n).map(({ a, s }) => {
        const cm = coreMatch(e!, a);
        return (
          <li key={a.id} className="rank-row">
            <span className="rk-label"><Dot color={FAMILY_COLOR[a.family]} />{entryLink(a, a.label)}</span>
            <span className="rk-bar"><span style={{ width: `${s * 100}%`, background: FAMILY_COLOR[a.family] }} /></span>
            <Num className="rk-val">{Math.round(s * 100)}%</Num>
            {cm.total > 0 ? <Badge tone={cm.hit === cm.total ? 'ok' : 'default'}><Num>{cm.hit}/{cm.total}</Num> core</Badge> : <span />}
          </li>
        );
      })}
    </ul>
  );
  const core = e ? dimensions.map((d, i) => ({ d, v: e.vals[i] })).filter((_, i) => e.w[i] > 1) : [];
  return (
    <>
      {back}
      <Card as="article" inset="lg" className="gentry" style={{ viewTransitionName: GLOSS_MORPH }} aria-labelledby="gentry-title">
        <header className="gentry-head">
          <h2 id="gentry-title">{label}</h2>
          {e && (e.role || e.years) && <div className="role">{[e.role, e.years].filter(Boolean).join(' · ')}</div>}
          {e ? <Badges e={e} /> : <div className="badges"><Badge>Glossary term</Badge></div>}
        </header>
        <div className="gentry-body">
          <div className="gentry-text">
            {e?.share != null && <div className="share"><b><Num>{e.share}%</Num></b> of U.S. adults · {e.extra}</div>}
            <p className="gentry-lede">{link(e?.summary ?? term!.summary)}</p>
            {e?.usage && <><SectionLabel>How the word is used</SectionLabel><p className="usage">{link(e.usage)}</p></>}
            {aliases.length > 0 && <p className="meta"><b>Also called:</b> {aliases.join(', ')}</p>}
            {e?.figures && <p className="meta"><b>Associated:</b> {e.figures.join(', ')}</p>}
            {!e && <Meta>Background term. It has no point on the map.</Meta>}
            <div className="row gentry-actions">
              {e && <LinkButton size="sm" variant="primary" href={`/map?select=${e.id}`} onNavigate={() => onShow(e.id)}>Find on the map</LinkButton>}
              {e && <Button size="sm" onClick={() => onCompare(e.id)}>Compare with…</Button>}
              {(e?.read_more ?? term?.read_more) && <LinkButton size="sm" variant="ghost" href={(e?.read_more ?? term?.read_more)!} external>Read more on Wikipedia</LinkButton>}
            </div>
          </div>
        </div>
        {e && (
          <div className="gentry-grid">
            <section>
              <SectionLabel>Closest ideologies</SectionLabel>
              {rankList(ideologies, 8)}
              <SectionLabel>Closest figures</SectionLabel>
              {rankList(people, 5)}
              <Meta>Affinity measures how much two stance profiles overlap. It is not a label or membership claim. “Core” counts how many of that ideology’s defining tenets this entry shares.</Meta>
            </section>
            <section>
              <SectionLabel>Stance profile</SectionLabel>
              {core.length > 0 && (
                <div className="gentry-core">
                  <b>Core beliefs:</b>
                  <ul>{core.map(({ d, v }) => <li key={d.key}>{d.label}: {v === null || v === 0 ? 'neutral' : v > 0 ? d.pos : d.neg}</li>)}</ul>
                </div>
              )}
              <ProfileChart a={e} />
            </section>
          </div>
        )}
        {e?.layer === 'group' && (
          <footer className="gentry-sources">
            <SectionLabel>Sources</SectionLabel>
            <p className="meta"><a href={electorate.source} target="_blank" rel="noopener noreferrer">Pew Research Center, “Beyond Red vs. Blue: The Political Typology” (June 2026)</a>. The share of U.S. adults and the figures above come from this report.</p>
          </footer>
        )}
      </Card>
    </>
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

      <Card className="gallup-card">
        <h3>What Americans call themselves</h3>
        <Meta>Gallup annual average, U.S. adults, 2025</Meta>
        <GallupBars gallup={electorate.gallup} />
        <Meta>In 2025 the conservative–liberal gap was the smallest in Gallup’s series, which goes back to 1992. Self-labels are sticky. Many self-described “conservatives” hold left-of-center economic views. Source: <a href={electorate.gallup.source} target="_blank" rel="noreferrer">Jeffrey M. Jones, “New High of 45% in U.S. Identify as Political Independents,” Gallup (Jan 12, 2026)</a>.</Meta>
      </Card>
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
  const nav = useVocabNav();
  return (
    <Card as="article" className="gcard" selected={on} onMouseEnter={() => onHover(g.id)} onMouseLeave={() => onHover(null)}>
      <Locator g={g} slices={slices} />
      <h3 className="gcard-title"><span>{g.label}</span><Num className="gcard-share">{g.share}%</Num></h3>
      <Text as="div" size="sm"><b>{g.extra}</b></Text>
      <p>{vocabLinker(nav, g.id)(g.summary)}</p>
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

// ───────────────────────────────────────── Method
/** Outside pages the method cites, each checked to load on December 31, 2026. */
const WIKI = {
  rms: 'https://en.wikipedia.org/wiki/Root_mean_square',
  weighted: 'https://en.wikipedia.org/wiki/Weighted_arithmetic_mean',
  umap: 'https://en.wikipedia.org/wiki/Uniform_Manifold_Approximation_and_Projection',
  tsne: 'https://en.wikipedia.org/wiki/T-distributed_stochastic_neighbor_embedding',
  mds: 'https://en.wikipedia.org/wiki/Multidimensional_scaling#Classical_multidimensional_scaling',
};
const VOTEVIEW_URL = 'https://voteview.com/';
const DSA_URL = 'https://www.dsausa.org/';

/** A link to an outside page, in a new tab. */
function Ext({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
}

export function Method() {
  const { dimensions, electorate } = useDataset();
  const groups = useMemo(() => groupDimensions(dimensions), [dimensions]);
  return (
    <div className="prose">
      <h2>How this map is built</h2>
      <p>Every ideology, descriptor, politician, policy, and electorate group is a point in a <b>{dimensions.length}-dimensional stance space</b>. Each axis runs from −2 to +2. A score can be marked <b>“no stance”</b>: “hawk” says nothing about taxes, and the math respects that. A score can also be marked a <b>defining tenet</b> (weighted {CORE_WEIGHT}×). For example, public ownership is what makes socialism socialism.</p>
      <h3>1. The axes</h3>
      <table className="dims">
        <thead><tr><th scope="col">Axis</th><th scope="col">−2 pole</th><th scope="col">+2 pole</th></tr></thead>
        {groups.map(({ group, dims }) => (
          <tbody key={group}>
            <tr className="dims-group"><th colSpan={3} scope="colgroup">{group}</th></tr>
            {dims.map(({ d }) => <tr key={d.key}><td><b>{d.label}</b></td><td>{d.neg}</td><td>{d.pos}</td></tr>)}
          </tbody>
        ))}
      </table>
      <h3>2. Distance</h3>
      <p>How far apart two entries sit is a <b>masked, weighted RMS difference</b>. In plain terms: go axis by axis, take the gap between the two scores and square it, take a <Ext href={WIKI.weighted}>weighted average</Ext> of those squares, then the square root. That is a <Ext href={WIKI.rms}>root mean square</Ext> (RMS). Squaring makes one wide disagreement count for more than several small ones. The weights decide how much each axis counts:</p>
      <ul>
        <li><b>Both have a stance:</b> the axis counts fully. A normal axis weighs 1 and a defining tenet {CORE_WEIGHT}; the axis takes the average of the two sides’ weights, so a tenet for one side and a normal axis for the other weighs 2.</li>
        <li><b>Only one has a stance:</b> the other side counts as neutral, and the axis weighs 0.35 of that side’s weight, about a third.</li>
        <li><b>Neither has a stance:</b> the axis is left out. This is the “masked” part: a missing stance is skipped, not read as neutral.</li>
      </ul>
      <p>Without the mask, single-issue words like “hawk” would collapse to the center. Distances run from 0 (identical) to 2 (opposite poles on every axis compared). <b>Affinity</b> turns a distance into a percentage, <code>exp(−d²/0.5)</code>: 100% means an identical profile, and about 50% (a distance of about 0.6) means substantial but partial overlap.</p>
      <h3>3. Projection</h3>
      <ul>
        <li><b><Ext href={WIKI.umap}>UMAP</Ext></b> (default) keeps local neighborhoods. Clusters are meaningful, but distances between far-apart clusters are only roughly to scale.</li>
        <li><b><Ext href={WIKI.tsne}>t-SNE</Ext></b> separates clusters even more aggressively. Use it to see families, not global geometry.</li>
        <li><b><Ext href={WIKI.mds}>Classical MDS</Ext></b> (multidimensional scaling) is deterministic and preserves global distances as well as a flat projection can. It is the most “honest” view of the overall layout, and the first axis usually lines up with left–right.</li>
      </ul>
      <p>Only <b>ideologies and descriptor terms</b> define the map. In <i>anchored</i> mode (the default), politicians, policies, and Pew groups are placed at the weighted average position of their 4 nearest ideologies in the full space, so adding a layer never warps the ideology map. <i>Joint</i> mode embeds everything together instead. Change the seed to check which structure is stable: real clusters survive re-seeding.</p>
      <p>Colors show conventional family labels. <b>Position</b> comes only from stance similarity across {dimensions.length} axes. When a point sits far from others of its color, that is the interesting part.</p>
      <h3>4. Where the numbers come from, and what to distrust</h3>
      <ul>
        <li>Ideology scores are an <b>editorial synthesis</b> of standard political-science definitions, party platforms, and how each word is used in current US discourse. They are not survey data. Each entry carries a confidence rating.</li>
        <li>People are scored from voting records, platforms, and public statements, weighted toward their recent stances. For members of Congress, <Ext href={VOTEVIEW_URL}>Voteview</Ext>’s DW-NOMINATE scores, built from every roll-call vote, are a useful outside benchmark: they place each member on one or two dimensions, so you can check our placements against them.</li>
        <li>Pew groups translate <Ext href={electorate.source}>Pew’s reported attitude percentages</Ext> onto the axes. The group shares come directly from Pew.</li>
        <li>In Explore, <b>confidence</b> is the weighted share of axes you have scored. Every axis counts 1, and an axis you call a top priority counts 2. A score counts in full when it rests on your own words or you set it yourself, and half otherwise. It says how much of your profile is pinned down, not how right the placement is.</li>
        <li>Affinity is <b>not</b> a label. Two profiles can overlap on many policy positions and still differ on the tenet that defines an ideology. That is why rankings show defining-tenet matches next to affinity.</li>
      </ul>
      <h3>5. Sources and independence</h3>
      <p>Polititype is an independent project. It is not affiliated with, sponsored by or endorsed by Pew Research Center, Gallup, <Ext href={DSA_URL}>Democratic Socialists of America</Ext>, <Ext href={VOTEVIEW_URL}>Voteview</Ext> or any other organization or person it cites or maps. Pew’s typology groups and shares are cited from <Ext href={electorate.source}>“Beyond Red vs. Blue: The Political Typology,” Pew Research Center, Washington, D.C. (June 10, 2026)</Ext>; Pew Research Center bears no responsibility for the analyses or interpretations of the data presented here. Gallup figures are cited from <Ext href={electorate.gallup.source}>Gallup’s published article</Ext>.</p>
    </div>
  );
}
