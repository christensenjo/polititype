import type { ReactNode } from 'react';
import { useDataset } from '../data';
import { formatScore } from '../lib/explore';
import { downloadShareImage, sharedTitle, type SharedResult, type ShareError } from '../lib/share';
import { MatchList } from './MatchList';
import { YouMarker } from './MapParts';
import { Badge, Button, Meta, Num, SectionLabel } from './ui';

/** The detail panel for a share link: whose result it is, its closest matches and its scores, all read-only. `onCompare` sets it beside the visitor's own; `links` lead on from it. */
export function SharedDetails({ result, onShow, onCompare, links }: {
  result: SharedResult; onShow: (id: string) => void; onCompare: () => void; links: ReactNode;
}) {
  const { dimensions } = useDataset();
  const p = result.placement;
  return (
    <div className="profile explore-you">
      <h2>{sharedTitle(result.name)}</h2>
      <div className="badges"><Badge>Shared result</Badge></div>
      <div className="explore-place">
        <span className="layer-key"><YouMarker /></span>
        <Meta as="span">Opened from a share link, separate from your own Explore session. Scored <Num>{p.scored_axes}</Num> of <Num>{p.total_axes}</Num> axes. The map shows the rough area (radius <Num>{p.uncertainty_radius.toFixed(2)}</Num> map units) and its closest matches.</Meta>
      </div>
      <div className="row">
        <Button size="sm" variant="primary" onClick={onCompare}>Compare with me</Button>
        {links}
        <Button size="sm" icon="download" onClick={() => downloadShareImage(result.code, result.name)}>Download image</Button>
      </div>
      <MatchList title="Closest ideologies" items={p.closest_ideologies} onShow={onShow} self="this result" />
      <MatchList title="Closest people" items={p.closest_figures} onShow={onShow} self="this result" />
      <SectionLabel as="h3">Stance profile</SectionLabel>
      <Meta>The scored axes, from −2 to +2, rounded to whole numbers.</Meta>
      <ul className="explore-axes">
        {dimensions.filter((d) => result.stances[d.key]).map((d) => (
          <li key={d.key} className="explore-axis">
            <div className="explore-axis-head"><b>{d.label}</b><Num>{formatScore(result.stances[d.key].score)}</Num></div>
            <div className="explore-poles"><Meta as="span">{d.neg}</Meta><Meta as="span">{d.pos}</Meta></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Shown in place of a result when a share link's code cannot be read. */
export function SharedNotice({ error, links }: { error: ShareError; links: ReactNode }) {
  return (
    <div className="empty" role="status">
      <h2>Shared result unavailable</h2>
      <p>{error === 'unsupported_version'
        ? 'This share link uses a version this site does not support.'
        : 'This share link is not valid. It may be incomplete or mistyped.'}</p>
      {links}
    </div>
  );
}
