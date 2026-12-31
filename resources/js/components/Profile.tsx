import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dimension, Entity } from '../data/types';
import { useDataset } from '../data';
import { coreMatch, dimDiffs, rankAgainst } from '../lib/vectors';
import { groupDimensions } from '../lib/axes';
import { FAMILY_COLOR, FAMILY_LABEL, LAYER_LABEL } from '../lib/colors';
import { useVocabNav, vocabLinker } from '../lib/vocab';
import { Badge, Button, Checkbox, Dot, Meta, Num, SectionLabel, Text } from './ui';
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

export function Profile({ e, onSelect, onCompare, onOpenCompare }: {
  e: Entity; onSelect: (id: string) => void; onCompare: (id: string) => void; onOpenCompare: (a: string, b: string) => void;
}) {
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
      {e.figures && <p className="meta"><b>Associated:</b> {e.figures.join(', ')}</p>}
      <Button onClick={() => onCompare(e.id)}>Compare with…</Button>

      <Closest key={e.id} e={e} onSelect={onSelect} onOpenCompare={onOpenCompare} />

      <SectionLabel>Stance profile</SectionLabel>
      <ProfileChart a={e} />
    </div>
  );
}

const pct = (s: number) => `${Math.round(s * 100)}%`;
const score = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 2).toFixed(v * 2 % 1 ? 1 : 0);

/** One side's stance on an axis in plain words: the pole it leans to, "Neutral", or "No stance". */
function stanceWords(v: number | null, d: Dimension) {
  if (v === null) return 'No stance';
  if (Math.abs(v) < 0.125) return 'Neutral';
  const pole = v > 0 ? d.pos : d.neg;
  return Math.abs(v) <= 0.25 ? `Leans: ${pole}` : pole;
}

/**
 * Closest ideologies to `e`. Clicking a row opens a focused view of that ideology in place of the list: its affinity,
 * the core tenets `e` shares and misses, and their biggest disagreements. Keyed by `e.id` in Profile, so selecting
 * another entry returns to the list.
 */
function Closest({ e, onSelect, onOpenCompare }: { e: Entity; onSelect: (id: string) => void; onOpenCompare: (a: string, b: string) => void }) {
  const { anchors, ideologies } = useDataset();
  const [withDesc, setWithDesc] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const lastFocus = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const ranked = rankAgainst(e, withDesc ? anchors : ideologies);
  const top = ranked.slice(0, 8);
  const bottom = ranked.slice(-3).reverse();
  const focused = focusId ? ranked.find((r) => r.a.id === focusId) : undefined;

  // Move focus into the focused view on open, and back to the row it came from on return.
  useEffect(() => {
    const el = focusId
      ? root.current?.querySelector<HTMLElement>('[data-closest-back]')
      : lastFocus.current ? root.current?.querySelector<HTMLElement>(`[data-closest-id="${lastFocus.current}"]`) : null;
    el?.focus();
  }, [focusId]);

  const open = (id: string) => { lastFocus.current = id; setFocusId(id); };

  return (
    <div ref={root} className="closest">
      {focused ? (
        <ClosestFocus e={e} a={focused.a} s={focused.s} onBack={() => setFocusId(null)}
          onSelect={() => onSelect(focused.a.id)} onOpenCompare={() => onOpenCompare(e.id, focused.a.id)} />
      ) : (
        <>
          <div className="sec-head">
            <SectionLabel>Closest ideologies</SectionLabel>
            <Checkbox size="sm" checked={withDesc} onChange={setWithDesc}>Include descriptor terms</Checkbox>
          </div>
          <ul className="rank">
            {top.map(({ a, s }) => {
              const cm = coreMatch(e, a);
              return (
                <li key={a.id}>
                  <Button variant="row" className="rank-row" data-closest-id={a.id} onClick={() => open(a.id)}
                    title={`See what ${e.label} shares with ${a.label}`}>
                    <span className="rk-label"><Dot color={FAMILY_COLOR[a.family]} />{a.label}</span>
                    <span className="rk-bar"><span style={{ width: `${s * 100}%`, background: FAMILY_COLOR[a.family] }} /></span>
                    <Num className="rk-val">{pct(s)}</Num>
                    {cm.total > 0 ? <Badge tone={cm.hit === cm.total ? 'ok' : 'default'}><Num>{cm.hit}/{cm.total}</Num> core</Badge> : <span />}
                  </Button>
                </li>
              );
            })}
          </ul>
          <Meta>
            Furthest:{' '}
            {bottom.map((b, i) => (
              <span key={b.a.id}>
                {i > 0 && ', '}
                <Button variant="link" size="sm" onClick={() => onSelect(b.a.id)}>{b.a.label}</Button> (<Num>{pct(b.s)}</Num>)
              </span>
            ))}
          </Meta>
        </>
      )}
    </div>
  );
}

function ClosestFocus({ e, a, s, onBack, onSelect, onOpenCompare }: {
  e: Entity; a: Entity; s: number; onBack: () => void; onSelect: () => void; onOpenCompare: () => void;
}) {
  const { dimensions } = useDataset();
  const cm = coreMatch(e, a);
  const missed = new Set(cm.misses);
  const cores = a.w.flatMap((w, i) => (w > 1 && a.vals[i] !== null ? [i] : []));
  const shared = cores.filter((i) => !missed.has(i));
  const splits = dimDiffs(e, a).filter((d) => d.diff >= 0.5 && a.w[d.i] <= 1).sort((x, y) => y.diff - x.diff).slice(0, 3);
  const about = 'Affinity measures how much two stance profiles overlap. It is not a label or membership claim. '
    + `Below are the defining tenets of ${a.label} that ${e.label} shares and misses, and the axes where they differ most.`;

  const axis = (i: number) => {
    const d = dimensions[i];
    return (
      <li key={d.key} className="cf-axis">
        <span className="cf-axis-name">{d.label}</span>
        {([[e, 'var(--a)'], [a, 'var(--b)']] as const).map(([x, color]) => (
          <span key={x.id} className="cf-side" title={x.label}>
            <Dot color={color} size="sm" />
            <span className="cf-stance">{stanceWords(x.vals[i], d)}</span>
            {x.vals[i] !== null && <Num className="cf-score">{score(x.vals[i] as number)}</Num>}
          </span>
        ))}
      </li>
    );
  };
  const list = (title: string, ids: number[], empty: string) => (
    <>
      <Text as="h4" size="sm" className="cf-sub">{title} <Num>{ids.length}</Num></Text>
      {ids.length ? <ul className="cf-list">{ids.map(axis)}</ul> : <Meta>{empty}</Meta>}
    </>
  );

  return (
    <div className="closest-focus" role="group" aria-label={`${e.label} and ${a.label}`}
      onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); onBack(); } }}>
      <div className="sec-head">
        <Button variant="ghost" size="sm" icon="chevron-left" data-closest-back onClick={onBack}>Back to closest</Button>
      </div>
      <div className="cf-head">
        <div className="cf-name"><Dot color={FAMILY_COLOR[a.family]} size="lg" /><b>{a.label}</b></div>
        <Badge dot={FAMILY_COLOR[a.family]}>{FAMILY_LABEL[a.family]}</Badge>
      </div>
      <div className="cmp-score" title={about}>
        <Num className="big">{pct(s)}</Num>
        <div>affinity with {e.label}{cm.total > 0 && <><br /><Meta as="span">shares <Num>{cm.hit}/{cm.total}</Num> core tenets</Meta></>}</div>
      </div>
      <Meta>{about}</Meta>
      <div className="cf-actions">
        <Button size="sm" onClick={onSelect}>Select on map</Button>
        <Button size="sm" onClick={onOpenCompare}>Open in Compare</Button>
      </div>
      <div className="legend-row"><Dot color="var(--a)" size="lg" /> {e.label} <Dot color="var(--b)" size="lg" /> {a.label}</div>
      {cores.length > 0 ? (
        <>
          {list('Shared core tenets', shared, 'None of its defining tenets.')}
          {list('Missed core tenets', cm.misses, 'None: it shares every defining tenet.')}
        </>
      ) : <Meta>{a.label} has no defining tenets marked.</Meta>}
      {list('Biggest disagreements', splits.map((d) => d.i), 'No sharp splits outside the core tenets.')}
    </div>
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
