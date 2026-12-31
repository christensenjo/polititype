import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { Dimension, Entity } from '../data/types';
import { useDataset } from '../data';
import { coreMatch, rankAgainst } from '../lib/vectors';
import { groupDimensions } from '../lib/axes';
import { FAMILY_COLOR, FAMILY_LABEL, LAYER_LABEL } from '../lib/colors';
import { figureTarget, useVocabNav, vocabLink, vocabLinker } from '../lib/vocab';
import { Badge, Button, Checkbox, Dot, Hint, Meta, Num, SectionLabel } from './ui';
import { EntityVisual, PhotoCredit } from './EntityVisual';

export function Badges({ e }: { e: Entity }) {
  return (
    <div className="badges">
      <Badge dot={FAMILY_COLOR[e.family]}>{FAMILY_LABEL[e.family]}</Badge>
      <Badge>{LAYER_LABEL[e.layer]}</Badge>
      {e.pejorative && <Badge tone="warn" title="Mostly used by opponents, or carries a loaded connotation">Often pejorative</Badge>}
      {e.confidence && <Badge dashed={e.confidence === 'low'} title="How confident the placement is">{e.confidence[0].toUpperCase() + e.confidence.slice(1)} confidence</Badge>}
    </div>
  );
}

/** `onSeeMore`, when given, ends the details with a button to the entry's glossary page. */
export function Profile({ e, onSelect, onCompare, onSeeMore }: {
  e: Entity; onSelect: (id: string) => void; onCompare: (id: string) => void; onSeeMore?: (id: string) => void;
}) {
  const [withDesc, setWithDesc] = useState(false);
  const link = vocabLinker(useVocabNav(), e.id);
  return (
    <div className="profile">
      <div className="entity-head">
        <EntityVisual subject={e} size="lg" />
        <div>
          <h2>{e.label}</h2>
          {(e.role || e.years) && <div className="role">{[e.role, e.years].filter(Boolean).join(' · ')}</div>}
        </div>
      </div>
      <PhotoCredit id={e.id} />
      <Badges e={e} />
      {e.share != null && <div className="share"><b><Num>{e.share}%</Num></b> of U.S. adults · {e.extra}</div>}
      <p className="summary">{link(e.summary)}</p>
      {e.usage && (<><SectionLabel>How the word is used</SectionLabel><p className="usage">{link(e.usage)}</p></>)}
      {e.aka && <p className="meta"><b>Also:</b> {e.aka.join(', ')}</p>}
      {e.figures && <p className="meta"><b>Associated:</b> <Figures e={e} /></p>}
      <Button onClick={() => onCompare(e.id)}>Compare with…</Button>

      <div className="sec-head">
        <SectionLabel>Closest ideologies</SectionLabel>
        <Checkbox size="sm" checked={withDesc} onChange={setWithDesc}>Include descriptor terms</Checkbox>
      </div>
      <Ranking e={e} pool={withDesc ? 'anchors' : 'ideologies'} onSelect={onSelect} />

      <Stance key={e.id} e={e} />
      {onSeeMore && <Button className="profile-more" onClick={() => onSeeMore(e.id)}>See more</Button>}
    </div>
  );
}

/**
 * The entries closest to `e` by affinity, with how many of each one's defining tenets `e` shares, then the
 * furthest. `pool` picks whom to rank: ideologies, ideologies and descriptor terms, or people.
 */
export function Ranking({ e, pool, onSelect }: { e: Entity; pool: 'ideologies' | 'anchors' | 'people'; onSelect: (id: string) => void }) {
  const { all, anchors, ideologies, dimensions } = useDataset();
  const people = useMemo(() => all.filter((x) => x.layer === 'person'), [all]);
  const ranked = rankAgainst(e, pool === 'people' ? people : pool === 'anchors' ? anchors : ideologies);
  const top = ranked.slice(0, 8);
  const bottom = ranked.slice(-3).reverse();
  return (
    <>
      <ul className="rank">
        {top.map(({ a, s }) => {
          const cm = coreMatch(e, a);
          return (
            <li key={a.id}>
              <Button variant="row" className="rank-row" onClick={() => onSelect(a.id)} title={cm.total ? `Misses: ${cm.misses.map((i) => dimensions[i].label).join(', ') || 'none'}` : undefined}>
                <span className="rk-label"><Dot color={FAMILY_COLOR[a.family]} />{a.label}</span>
                <span className="rk-bar"><span style={{ width: `${s * 100}%`, background: FAMILY_COLOR[a.family] }} /></span>
                <Num className="rk-val">{Math.round(s * 100)}%</Num>
                {cm.total > 0 ? <Badge tone={cm.hit === cm.total ? 'ok' : 'default'}><Num>{cm.hit}/{cm.total}</Num> core</Badge> : <span />}
              </Button>
            </li>
          );
        })}
      </ul>
      <Meta>Furthest: {bottom.map((b) => `${b.a.label} (${Math.round(b.s * 100)}%)`).join(', ')}</Meta>
      {pool !== 'people' && <Meta>Affinity measures how much two stance profiles overlap. It is not a label or membership claim. “Core” counts how many of that ideology’s defining tenets this entry shares. Hover a row to see which ones it misses.</Meta>}
    </>
  );
}

/**
 * Stance profile for `e`. Clicking a row opens a focused view of that axis in place of the list. Keyed by `e.id` in
 * Profile, so selecting another entry returns to the list.
 */
function Stance({ e }: { e: Entity }) {
  const { dimensions } = useDataset();
  const [focused, setFocused] = useState<number | null>(null);
  const lastFocus = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // Move focus into the axis view on open, and back to the row it came from on return.
  useEffect(() => {
    const el = focused !== null
      ? root.current?.querySelector<HTMLElement>('[data-axis-back]')
      : lastFocus.current !== null ? root.current?.querySelector<HTMLElement>(`[data-axis="${lastFocus.current}"]`) : null;
    el?.focus();
  }, [focused]);

  const open = (i: number) => { lastFocus.current = i; setFocused(i); };

  return (
    <div ref={root}>
      <div className="sec-head sec-head--start">
        <SectionLabel>Stance profile</SectionLabel>
        <Hint toggleable tip={<>Each row is one stance axis, scored from −2 to +2 between two poles. Larger ringed dots are defining tenets. The poles are not “left” and “right” in the partisan sense. Select a row to see what its poles mean.</>}>
          <Button variant="ghost" size="sm" icon="info" label="About the stance profile" className="sec-info" />
        </Hint>
      </div>
      {focused === null
        ? <ProfileChart a={e} onPick={open} />
        : <AxisFocus e={e} d={dimensions[focused]} i={focused} onBack={() => setFocused(null)} />}
    </div>
  );
}

const W = 300;
const PICK_W = 128;

/** A pole's two-to-three-word name, capitalized for a heading. */
const poleName = (d: Dimension, side: 0 | 1) => d.short[side][0].toUpperCase() + d.short[side].slice(1);

/** Whether a pole's definition only repeats its name, as "Free trade" does. */
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The −2..+2 score as written in the data, signed: "+1.5", "−2", "0". */
const fmtScore = (v: number) => { const r = Math.round(v * 2 * 100) / 100; return r === 0 ? '0' : `${r > 0 ? '+' : '−'}${Math.abs(r)}`; };

/** How far a score leans, in words: [strength, pole side], strength null at neutral. */
function lean(v: number): [string | null, 0 | 1] {
  const r = Math.abs(v * 2), side = v < 0 ? 0 : 1;
  if (r < 0.25) return [null, side];
  return [r <= 0.75 ? 'slightly' : r <= 1.25 ? 'moderately' : r < 1.9 ? 'strongly' : 'fully', side];
}

function PoleTip({ d }: { d: Dimension }) {
  return (
    <>
      <div className="tt-title">{d.label}</div>
      <div className="pc-tip"><Num>−2</Num><span>{d.neg}</span><Num>+2</Num><span>{d.pos}</span></div>
    </>
  );
}

/**
 * The stance rows, grouped. With `onPick` (the profile panel) each row is a press target that opens that axis;
 * with `b` (Compare) the second entry is drawn too. Either way a row shows its poles on a quick hover.
 */
export function ProfileChart({ a, b, onPick }: { a: Entity; b?: Entity; onPick?: (i: number) => void }) {
  const { dimensions } = useDataset();
  const GROUPED = useMemo(() => groupDimensions(dimensions), [dimensions]);
  // The profile panel's track is narrower (--size-chart-pick-track), so it draws at that width to keep dots full size.
  const tw = onPick ? PICK_W : W;
  const x = (v: number) => ((v + 1) / 2) * tw;
  return (
    <div className={`pchart${onPick ? ' pchart--pick' : ''}`}>
      {GROUPED.map(({ group, dims }) => (
        <div key={group}>
          <div className="pc-group">{group}</div>
          {dims.map(({ d, i }) => {
            const va = a.vals[i], vb = b?.vals[i] ?? null;
            const body = (
              <>
                <span className="pc-label">{d.label}</span>
                <svg width={tw} height={18} viewBox={`-6 0 ${tw + 12} 18`} className="pc-track" aria-hidden>
                  <line x1={0} x2={tw} y1={9} y2={9} className="pc-axis" />
                  <line x1={tw / 2} x2={tw / 2} y1={4} y2={14} className="pc-mid" />
                  {va !== null && vb !== null && <line x1={x(va)} x2={x(vb)} y1={9} y2={9} className="pc-gap" />}
                  {va !== null ? (
                    <circle cx={x(va)} cy={9} r={a.w[i] > 1 ? 6 : 4.5} className={`pc-a ${a.w[i] > 1 ? 'core' : ''}`} />
                  ) : !b && <text x={tw / 2 + 6} y={13} className="pc-na">no stance</text>}
                  {b && vb !== null && <circle cx={x(vb)} cy={9} r={b.w[i] > 1 ? 6 : 4.5} className={`pc-b ${b.w[i] > 1 ? 'core' : ''}`} />}
                </svg>
              </>
            );
            return (
              <Hint key={d.key} tip={<PoleTip d={d} />}>
                {onPick
                  ? <Button variant="row" className="pc-row" data-axis={i} onClick={() => onPick(i)}
                      aria-label={`${d.label}: ${va === null ? 'no stance' : fmtScore(va)}. Show what this axis means`}>{body}</Button>
                  : <div className="pc-row">{body}</div>}
              </Hint>
            );
          })}
        </div>
      ))}
      {b && <div className="pc-foot"><span>← (−2) pole</span><span>neutral</span><span>(+2) pole →</span></div>}
      {b && <Meta>Larger ringed dots are defining tenets. Hover a row to see what each pole means. The poles are not “left” and “right” in the partisan sense.</Meta>}
    </div>
  );
}

/** One stance axis opened from the profile panel: both poles spelled out, the scale, and this entry's stance. */
function AxisFocus({ e, d, i, onBack }: { e: Entity; d: Dimension; i: number; onBack: () => void }) {
  const v = e.vals[i], core = e.w[i] > 1;
  const x = (u: number) => ((u + 1) / 2) * W;
  const [strength, side] = v === null ? [null, 1 as const] : lean(v);
  const toward = side === 0 ? d.neg : d.pos, away = side === 0 ? d.pos : d.neg;
  const label = v === null ? 'No stance recorded' : strength ? `${strength[0].toUpperCase() + strength.slice(1)} toward “${d.short[side]}”` : 'Neutral, between the poles';
  const description = v === null
    ? `The dataset records no stance for ${e.label} on ${d.label}.`
    : strength
      ? `Polititype’s editorial estimate places ${e.label} at ${fmtScore(v)} on ${d.label}: ${strength} toward “${toward}” and away from “${away}”.`
      : `Polititype’s editorial estimate places ${e.label} at 0 on ${d.label}, midway between “${d.neg}” and “${d.pos}”.`;
  return (
    <div className="axis-focus" role="group" aria-label={`${e.label} on ${d.label}`}
      onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); onBack(); } }}>
      <Button variant="ghost" size="sm" icon="chevron-left" data-axis-back onClick={onBack}>Back to all stances</Button>
      <div className="af-head">
        <div className="pc-group">{d.group}</div>
        <h3 className="af-title">{d.label}</h3>
      </div>
      <svg viewBox={`-8 0 ${W + 16} 30`} className="af-track" aria-hidden>
        <line x1={0} x2={W} y1={11} y2={11} className="pc-axis" />
        {[-1, -0.5, 0, 0.5, 1].map((t) => <line key={t} x1={x(t)} x2={x(t)} y1={t === 0 ? 4 : 7} y2={t === 0 ? 18 : 15} className="pc-mid" />)}
        {v !== null && <circle cx={x(v)} cy={11} r={core ? 7 : 5.5} className={`pc-a ${core ? 'core' : ''}`} />}
        {[-1, -0.5, 0, 0.5, 1].map((t) => <text key={t} x={x(t)} y={29} className="af-tick">{fmtScore(t)}</text>)}
      </svg>
      <div className="af-poles">
        <div><div className="af-pole-name">{poleName(d, 0)} <Num className="af-pole-end">(−2)</Num></div>{!same(d.neg, d.short[0]) && <div className="af-pole-def">{d.neg}</div>}</div>
        <div><div className="af-pole-name">{poleName(d, 1)} <Num className="af-pole-end">(+2)</Num></div>{!same(d.pos, d.short[1]) && <div className="af-pole-def">{d.pos}</div>}</div>
      </div>
      <div className="af-stance">
        {v !== null && <Num className="af-score">{fmtScore(v)}</Num>}
        <span className="af-label">{label}</span>
        {core ? <Badge tone="ok">Defining tenet</Badge> : v !== null && <Badge>Not a defining tenet</Badge>}
      </div>
      <p className="af-desc">{description}{core && ' This is one of its defining tenets, so the axis weighs more when comparing it with other entries.'}</p>
      <Meta>{v !== null && 'Written from this score and the two pole definitions; the dataset has no sourced quote for this axis, so read it as an estimate, not a statement of fact. '}The poles are not “left” and “right” in the partisan sense.</Meta>
    </div>
  );
}

/** An entry's associated figures, each linked to its entry like vocabulary in descriptions. The entry itself stays plain. */
export function Figures({ e }: { e: Entity }) {
  const { byName } = useDataset();
  const nav = useVocabNav();
  return (e.figures ?? []).map((f, i) => {
    const to = figureTarget(f, byName);
    return <Fragment key={f}>{i > 0 && ', '}{nav && to && to !== e.id ? vocabLink(nav, to, f) : f}</Fragment>;
  });
}
