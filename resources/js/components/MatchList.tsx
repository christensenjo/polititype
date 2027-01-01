import { lowConfidenceNote, useDataset } from '../data';
import { FAMILY_COLOR } from '../lib/colors';
import { formatScore, type Match } from '../lib/explore';
import { Badge, Button, Dot, Meta, Num, SectionLabel } from './ui';

// Its own module, shared by Explore and a share link's details, so a share link doesn't pull in Explore's chunk.
/** The closest entries of one kind, with where they agree and differ. `self` names whose scores they are compared with. */
export function MatchList({ title, items, onShow, self = 'you' }: { title: string; items: Match[]; onShow: (id: string) => void; self?: string }) {
  const { byId } = useDataset();
  if (!items.length) return null;
  return (
    <>
      <SectionLabel as="h3">{title}</SectionLabel>
      <ul className="rank explore-matches">
        {items.map((m) => (
          <li key={m.id}>
            <Button variant="row" className="rank-row" onClick={() => onShow(m.id)} title={byId.get(m.id)?.hiddenFromMap ? 'Show in the Glossary' : 'Show on the map'}>
              <span className="rk-label"><Dot color={FAMILY_COLOR[m.family]} />{m.label}</span>
              <span className="rk-bar"><span style={{ width: `${m.affinity * 100}%`, background: FAMILY_COLOR[m.family] }} /></span>
              <Num className="rk-val">{Math.round(m.affinity * 100)}%</Num>
              {m.core_match && m.core_match.total > 0
                ? <Badge tone={m.core_match.hit === m.core_match.total ? 'ok' : 'default'}><Num>{m.core_match.hit}/{m.core_match.total}</Num> core</Badge>
                : <span />}
            </Button>
            {byId.get(m.id)?.hiddenFromMap && <Meta>{lowConfidenceNote(byId.get(m.id)!)}</Meta>}
            {(m.agreements.length > 0 || m.differences.length > 0) && (
              <Meta className="explore-notes">
                {m.agreements.length > 0 && <>Agree on {m.agreements.map((a) => a.label).join(', ')}. </>}
                {m.differences.length > 0 && <>Differ on {m.differences.map((a) => `${a.label} (${self} ${formatScore(a.you)}, them ${formatScore(a.them)})`).join(', ')}.</>}
              </Meta>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
