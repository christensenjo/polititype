import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { HIDDEN_FROM_MAP_NOTE, lowConfidenceNote, useDataset } from '../data';
import type { Entity, Family, Layer } from '../data/types';
import { rankAgainst } from '../lib/vectors';
import { FAMILY_LABEL, FAMILY_ORDER } from '../lib/colors';
import { expandLegacyLayers, PERSON_LAYER_LABEL, PERSON_LAYERS } from '../lib/layers';
import { formsOf, GLOSSARY_TERMS, TERM_BY_ID, useVocabNav, vocabLinker, type GlossaryTerm } from '../lib/vocab';
import readMoreJson from '../../../data/read-more.json';
import { clearNames, morph, vtName } from '../lib/morph';
import { Badges, Figures, ProfileChart, Ranking } from './Profile';
import { CreditedVisual, EntityVisual, PhotoCredit } from './EntityVisual';
import { Badge, Button, Card, Checkbox, Icon, Meta, Num, SearchInput, SectionLabel, Select } from './ui';

/** Verified "Read more" pages by entry id. data/read-more.json says how each was checked. */
const READ_MORE = (readMoreJson as { links: Record<string, { url: string; label: string }> }).links;

const scroller = (el: HTMLElement | null) => {
  const page = el?.closest<HTMLElement>('.page');
  return page && getComputedStyle(page).overflowY !== 'visible' ? page : document.scrollingElement;
};

/** What the list remembers while an entry's page is open: its filters, its scroll, and the entry, so Back returns to it. */
const memory: { q: string; fam: Family | 'all'; kind: Kind; scroll: number | null; last: string | null } = {
  q: '', fam: 'all', kind: 'all', scroll: null, last: null,
};

// ───────────────────────────────────────── The list
type Kind = 'all' | Layer | 'terms' | 'vocab';
const KIND_OPTIONS: { value: Kind; label: string }[] = [
  { value: 'all', label: 'All layers' }, { value: 'terms', label: 'Ideologies & terms' },
  ...PERSON_LAYERS.map((l) => ({ value: l, label: PERSON_LAYER_LABEL[l] })), { value: 'policy', label: 'Policies' }, { value: 'group', label: 'Electorate groups' }, { value: 'vocab', label: 'Other political terms' },
];
const FAMILY_OPTIONS: { value: Family | 'all'; label: string }[] = [{ value: 'all', label: 'All families' }, ...FAMILY_ORDER.map((f) => ({ value: f, label: FAMILY_LABEL[f] }))];
/** How many glossary cards render with the page, and how many more each later batch adds. */
const FIRST_CARDS = 8;
const CARD_BATCH = 4;
/** The groups "All layers" shows, in order. */
const SECTIONS: { key: Layer | 'vocab'; label: string }[] = [
  { key: 'ideology', label: 'Ideologies' }, { key: 'descriptor', label: 'Descriptor terms' },
  ...PERSON_LAYERS.map((l) => ({ key: l, label: PERSON_LAYER_LABEL[l] })), { key: 'policy', label: 'Policies' }, { key: 'group', label: 'Electorate groups (Pew 2026)' }, { key: 'vocab', label: 'Other political terms' },
];
const matchesQuery = (q: string, ...texts: (string | undefined)[]) => !q || texts.join(' ').toLowerCase().includes(q.toLowerCase());
const byFamily = (a: Entity, b: Entity) => FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family) || a.label.localeCompare(b.label);

/** Layer ids whose Glossary sections the visitor collapsed. Lists saved before the people layers split keep their old keys. */
const COLLAPSED_KEY = 'polititype:glossary-collapsed';
function readCollapsed(): string[] {
  try {
    if (typeof window === 'undefined') return [];
    const saved: unknown = JSON.parse(window.localStorage.getItem(COLLAPSED_KEY) ?? '[]');
    return Array.isArray(saved) ? expandLegacyLayers(saved.filter((x): x is string => typeof x === 'string')) : [];
  } catch { return []; }
}

/** A plain left click, which the app handles in place; any other click opens the link as usual. */
const plainClick = (ev: MouseEvent) => ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey;

/**
 * Every entry, filtered by kind, family and a search. "All layers" groups them by layer, each ordered by family.
 * Selecting a card opens the entry's page, and the card grows into it.
 */
export function GlossaryList({ onShow, onOpen }: { onShow: (id: string) => void; onOpen: (id: string) => void }) {
  const { all, ideologies, slugOf } = useDataset();
  const [q, setQ] = useState(memory.q);
  const [fam, setFam] = useState<Family | 'all'>(memory.fam);
  const [kind, setKind] = useState<Kind>(memory.kind);
  const [collapsed, setCollapsed] = useState<string[]>(readCollapsed);
  const saveCollapsed = (next: string[]) => {
    setCollapsed(next);
    try { window.localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next)); } catch { /* storage blocked: the choice lasts while the list is open */ }
  };
  Object.assign(memory, { q, fam, kind });
  const nav = useVocabNav();
  const root = useRef<HTMLDivElement>(null);
  // Cards are cached below, so their handlers read the latest callbacks through this ref.
  const actions = useRef({ onShow, onOpen });
  actions.current = { onShow, onOpen };

  const entities = all.filter((e) =>
    (kind === 'all' || (kind === 'terms' ? e.layer === 'ideology' || e.layer === 'descriptor' : e.layer === kind)) &&
    (fam === 'all' || e.family === fam) && matchesQuery(q, e.label, e.summary, e.usage, ...(e.aka ?? [])),
  ).sort(byFamily);
  const terms = (kind === 'all' || kind === 'vocab') && fam === 'all'
    ? GLOSSARY_TERMS.filter((t) => matchesQuery(q, t.label, t.summary, ...t.forms)) : [];

  // Back from an entry's page: the list returns where it was, with that entry's card in view to shrink into.
  useLayoutEffect(() => {
    const page = scroller(root.current);
    const last = memory.last ? document.getElementById(`gloss-${memory.last}`) : null;
    if (page && memory.scroll !== null) page.scrollTop = memory.scroll;
    else last?.scrollIntoView({ block: 'center' });
    last?.querySelector<HTMLElement>('.gcard-open')?.focus();
    if (last && memory.last) last.style.viewTransitionName = vtName(slugOf.get(memory.last) ?? memory.last);
    memory.scroll = null;
    memory.last = null;
  }, [slugOf]);

  const open = (id: string, ev: MouseEvent) => {
    if (!plainClick(ev)) return;
    ev.preventDefault();
    memory.scroll = scroller(root.current)?.scrollTop ?? null;
    memory.last = id;
    clearNames();
    const card = document.getElementById(`gloss-${id}`);
    if (card) card.style.viewTransitionName = vtName(slugOf.get(id) ?? id);
    morph(() => actions.current.onOpen(id));
  };

  const card = (subject: Entity | GlossaryTerm, children: ReactNode) => (
    <Card as="article" key={subject.id} id={`gloss-${subject.id}`} className="gcard gcard--link">
      <div className="gcard-head">
        <EntityVisual subject={subject} />
        <div>
          <h3><a className="gcard-open" href={`/glossary/${slugOf.get(subject.id)}`} onClick={(ev) => open(subject.id, ev)}>{subject.label}</a></h3>
          {'role' in subject && subject.role && <div className="role">{subject.role}</div>}
        </div>
      </div>
      {children}
    </Card>
  );
  const entityCard = (e: Entity) => {
    const link = vocabLinker(nav, e.id);
    const near = rankAgainst(e, ideologies).slice(0, 3).map((n) => `${n.a.label} ${Math.round(n.s * 100)}%`).join(' · ');
    return card(e, (
      <>
        <Badges e={e} />
        <p>{link(e.summary)}</p>
        {e.usage && <p className="usage"><b>Usage:</b> {link(e.usage)}</p>}
        <Meta>{e.hiddenFromMap ? 'Nearest (low confidence): ' : 'Nearest: '}{near}</Meta>
        <PhotoCredit id={e.id} />
        {e.hiddenFromMap
          ? <Meta>{HIDDEN_FROM_MAP_NOTE}</Meta>
          : <Button size="sm" onClick={() => actions.current.onShow(e.id)}>Show on map</Button>}
      </>
    ));
  };
  const termCard = (t: GlossaryTerm) => card(t, (
    <>
      <p>{vocabLinker(nav, t.id)(t.summary)}</p>
      <Meta>Background term. It has no point on the map.</Meta>
    </>
  ));

  type Item = Entity | GlossaryTerm;
  const sections = (kind === 'all'
    ? SECTIONS.map(({ key, label }) => ({ key, label, items: (key === 'vocab' ? terms : entities.filter((e) => e.layer === key)) as Item[] }))
      .filter((s) => s.items.length > 0)
    : [{ key: kind, label: '', items: [...entities, ...terms] as Item[] }]
  ).map((s) => ({ ...s, closed: kind === 'all' && collapsed.includes(s.key) }));
  // The list has hundreds of cards. The first screenful renders at once and the rest follow in batches, each in a
  // transition React can pause, so the page answers input while they arrive. Back from an entry renders every card
  // at once, so the list can return to where it was.
  const total = sections.reduce((n, s) => n + (s.closed ? 0 : s.items.length), 0);
  const [shown, setShown] = useState(() => (memory.scroll !== null || memory.last ? Infinity : FIRST_CARDS));
  useEffect(() => {
    if (shown >= total) return;
    const id = requestAnimationFrame(() => startTransition(() => setShown((n) => n + CARD_BATCH)));
    return () => cancelAnimationFrame(id);
  }, [shown, total]);
  // Each card is built once and reused, so React skips the cards already on screen when a batch or a filter renders.
  // A new cache whenever what the cards are built from changes.
  const cards = useMemo(() => (void [nav, ideologies, slugOf], new Map<string, ReactNode>()), [nav, ideologies, slugOf]);
  const cardFor = (x: Item) => {
    let c = cards.get(x.id);
    if (c === undefined) cards.set(x.id, (c = 'layer' in x ? entityCard(x) : termCard(x)));
    return c;
  };
  // A section appears once the batches reach it, so the first render holds one section's header, not all of them.
  let budget = shown;
  const rendered: (typeof sections[number] & { cards: ReactNode[] })[] = [];
  for (const s of sections) {
    if (budget <= 0 && shown < total && rendered.length > 0) break;
    const items = s.closed ? [] : s.items.slice(0, Math.max(0, budget));
    budget -= items.length;
    rendered.push({ ...s, cards: items.map(cardFor) });
  }

  return (
    <div ref={root}>
      <div className="toolbar">
        <SearchInput className="toolbar-search" label="Search the glossary" placeholder="Search terms, definitions, usage…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select<Kind> className="toolbar-select" label="Kind of entry" value={kind} onChange={setKind} options={KIND_OPTIONS} />
        <Select<Family | 'all'> className="toolbar-select" label="Ideological family" value={fam} onChange={setFam} options={FAMILY_OPTIONS} />
        <span role="status"><Meta as="span">{entities.length + terms.length
          ? <><Num>{entities.length + terms.length}</Num> entries</>
          : 'No entries match. Try another search or clear the filters.'}</Meta></span>
        {kind === 'all' && sections.length > 0 && (
          <div className="gloss-toggle-all">
            <Button variant="link" size="sm" disabled={!sections.some((s) => collapsed.includes(s.key))} onClick={() => saveCollapsed([])}>Expand all</Button>
            <Button variant="link" size="sm" disabled={sections.every((s) => collapsed.includes(s.key))}
              onClick={() => saveCollapsed([...new Set([...collapsed, ...sections.map((s) => s.key as string)])])}>Collapse all</Button>
          </div>
        )}
      </div>
      {rendered.map((s) => {
        const closed = s.closed;
        const panel = 'gloss-section-' + s.key;
        return (
          <section key={s.key} className={`gloss-section${closed ? ' gloss-section--closed' : ''}`} aria-label={s.label || undefined}>
            {!s.label && <h2 className="visually-hidden">Filtered entries</h2>}
            {s.label && <SectionLabel as="h2" className="gloss-section-head">
              <Button variant="ghost" className="gloss-section-toggle" aria-expanded={!closed} aria-controls={panel}
                onClick={() => saveCollapsed(closed ? collapsed.filter((key) => key !== s.key) : [...collapsed, s.key])}>
                <span>{s.label}</span>
                <span className="gloss-section-end"><Num className="gloss-section-count">{s.items.length}</Num><Icon name="chevron-down" size="sm" /></span>
              </Button>
            </SectionLabel>}
            <div className="gloss-grid" id={panel} hidden={closed}>{closed ? null : s.cards}</div>
          </section>
        );
      })}
    </div>
  );
}

// ───────────────────────────────────────── One entry's page
/**
 * One entry in full: everything the data says about it, its stance profile and its closest ideologies and figures.
 * A glossary-only term has only its label, summary and forms, and no point on the map.
 * Its picture is the one the map's details show; a slot after the summary stays empty for a longer write-up.
 */
export function GlossaryEntry({ id, onBack, onOpen, onShow, onCompare }: {
  id: string; onBack: () => void; onOpen: (id: string) => void; onShow: (id: string) => void; onCompare: (id: string) => void;
}) {
  const { byId, electorate, slugOf } = useDataset();
  const e = byId.get(id);
  const term = e ? undefined : TERM_BY_ID.get(id);
  const label = e?.label ?? term?.label ?? '';
  const nav = useVocabNav();
  const link = vocabLinker(nav, id);
  const root = useRef<HTMLDivElement>(null);
  const [withDesc, setWithDesc] = useState(false);
  const readMore = READ_MORE[id];
  // Forms that link here, other than the label and the names already listed under "Also known as".
  const forms = useMemo(() => {
    const known = new Set([label, ...(e?.aka ?? [])].map((s) => s.toLowerCase()));
    return formsOf(id).filter((f) => !known.has(f.toLowerCase()));
  }, [id, label, e]);

  // A new entry starts at the top; the list remembers it, so Back returns to its card.
  useLayoutEffect(() => {
    if (memory.scroll === null) memory.last = id;
    const page = scroller(root.current);
    if (page) page.scrollTop = 0;
    document.getElementById('gentry-title')?.focus({ preventScroll: true });
  }, [id]);

  return (
    <div className="gentry-page" ref={root}>
      <div className="toolbar">
        <Button variant="ghost" icon="arrow-left" label="Back" title="Back" onClick={onBack} />
      </div>
      <Card as="article" className="gentry" style={{ viewTransitionName: vtName(slugOf.get(id) ?? id) } as CSSProperties} aria-labelledby="gentry-title">
        <header className="gentry-head">
          {(e ?? term) && <CreditedVisual key={id} subject={(e ?? term)!} size="lg" className="gentry-visual" />}
          <div className="gentry-heading">
            <h2 id="gentry-title" tabIndex={-1}>{label}</h2>
            {e && (e.role || e.years) && <div className="role">{[e.role, e.years].filter(Boolean).join(' · ')}</div>}
            {e ? <Badges e={e} /> : <div className="badges"><Badge>Other political term</Badge></div>}
          </div>
        </header>
        <div className={e ? 'gentry-body gentry-body--split' : 'gentry-body'}>
          <div className="gentry-main">
            {e?.share != null && <div className="share"><b><Num>{e.share}%</Num></b> of U.S. adults · {e.extra}</div>}
            <p className="gentry-summary">{link(e?.summary ?? term?.summary ?? '')}</p>
            {e?.usage && (<><SectionLabel>How the word is used</SectionLabel><p className="usage">{link(e.usage)}</p></>)}
            {/* Reserved for a longer write-up of the entry. Empty, so it takes no room and shows nothing. */}
            <section className="gentry-deep" />
            {(e?.aka || forms.length > 0 || e?.figures) && (
              <dl className="gentry-facts">
                {e?.aka && <><dt>Also known as</dt><dd>{e.aka.join(', ')}</dd></>}
                {forms.length > 0 && <><dt>Forms linked here</dt><dd>{forms.join(', ')}</dd></>}
                {e?.figures && <><dt>Associated figures</dt><dd><Figures e={e} /></dd></>}
              </dl>
            )}
            {!e && <Meta>Background term. It has no point on the map, so it has no stance profile or neighbors.</Meta>}
            {e?.layer === 'group' && (
              <Meta>Source: <a href={electorate.source} target="_blank" rel="noreferrer">“Beyond Red vs. Blue: The Political Typology.” Pew Research Center, Washington, D.C. (June 10, 2026)</a>. The group’s name and share are Pew’s; its placement on the map is our own translation of Pew’s reported attitudes onto the axes. Pew Research Center bears no responsibility for the analyses or interpretations of the data presented here.</Meta>
            )}
            {readMore && (
              <p className="gentry-readmore">
                <a href={readMore.url} target="_blank" rel="noreferrer">Read more: {readMore.label} on Wikipedia<Icon name="external" size="sm" /></a>
              </p>
            )}
            {e && (
              <div className="gentry-actions">
                {e.hiddenFromMap
                  ? <Meta>{HIDDEN_FROM_MAP_NOTE}</Meta>
                  : <Button variant="primary" onClick={() => onShow(e.id)}>Find on the map</Button>}
                <Button onClick={() => onCompare(e.id)}>Compare with…</Button>
              </div>
            )}
            {e && (<><SectionLabel>Stance profile</SectionLabel><ProfileChart a={e} /></>)}
          </div>
          {e && (
            <div className="gentry-side">
              {e.hiddenFromMap && <Meta>{lowConfidenceNote(e)}</Meta>}
              <div className="sec-head">
                <SectionLabel>Closest ideologies</SectionLabel>
                <Checkbox size="sm" checked={withDesc} onChange={setWithDesc}>Include descriptor terms</Checkbox>
              </div>
              <Ranking e={e} pool={withDesc ? 'anchors' : 'ideologies'} onSelect={onOpen} />
              <SectionLabel>Closest figures</SectionLabel>
              <Ranking e={e} pool="people" onSelect={onOpen} />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
