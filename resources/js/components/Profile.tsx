import { Fragment, useMemo, useState } from 'react';
import type { Entity } from '../data/types';
import { useDataset } from '../data';
import { coreMatch, rankAgainst } from '../lib/vectors';
import { groupDimensions } from '../lib/axes';
import { FAMILY_COLOR, FAMILY_LABEL, LAYER_LABEL } from '../lib/colors';
import { figureTarget, useVocabNav, vocabLink, vocabLinker } from '../lib/vocab';
import { Badge, Button, Checkbox, Dot, Meta, Num, SectionLabel } from './ui';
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

      <SectionLabel>Stance profile</SectionLabel>
      <ProfileChart a={e} />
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

const W = 300;

export function ProfileChart({ a, b }: { a: Entity; b?: Entity }) {
  const { dimensions } = useDataset();
  const GROUPED = useMemo(() => groupDimensions(dimensions), [dimensions]);
  const x = (v: number) => ((v + 1) / 2) * W;
  return (
    <div className="pchart">
      {GROUPED.map(({ group, dims }) => (
        <div key={group}>
          <div className="pc-group">{group}</div>
          {dims.map(({ d, i }) => {
            const va = a.vals[i], vb = b?.vals[i] ?? null;
            return (
              <div key={d.key} className="pc-row" title={`${d.label}: ${d.neg}  ←→  ${d.pos}`}>
                <div className="pc-label">{d.label}</div>
                <svg width={W} height={18} viewBox={`-6 0 ${W + 12} 18`} className="pc-track">
                  <line x1={0} x2={W} y1={9} y2={9} className="pc-axis" />
                  <line x1={W / 2} x2={W / 2} y1={4} y2={14} className="pc-mid" />
                  {va !== null && vb !== null && <line x1={x(va)} x2={x(vb)} y1={9} y2={9} className="pc-gap" />}
                  {va !== null ? (
                    <circle cx={x(va)} cy={9} r={a.w[i] > 1 ? 6 : 4.5} className={`pc-a ${a.w[i] > 1 ? 'core' : ''}`} />
                  ) : !b && <text x={W / 2 + 6} y={13} className="pc-na">no stance</text>}
                  {b && vb !== null && <circle cx={x(vb)} cy={9} r={b.w[i] > 1 ? 6 : 4.5} className={`pc-b ${b.w[i] > 1 ? 'core' : ''}`} />}
                </svg>
              </div>
            );
          })}
        </div>
      ))}
      <div className="pc-foot"><span>← (−2) pole</span><span>neutral</span><span>(+2) pole →</span></div>
      <Meta>Larger ringed dots are defining tenets. Hover a row to see what each pole means. The poles are not “left” and “right” in the partisan sense.</Meta>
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
