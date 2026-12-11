import { useState } from 'react';
import type { Entity } from '../data/types';
import { DIMENSIONS } from '../data/dimensions';
import { ANCHORS } from '../data';
import { coreMatch, rankAgainst } from '../lib/vectors';
import { FAMILY_COLOR, FAMILY_LABEL, LAYER_LABEL } from '../lib/colors';

export function Badges({ e }: { e: Entity }) {
  return (
    <div className="badges">
      <span className="badge" style={{ borderColor: FAMILY_COLOR[e.family], color: FAMILY_COLOR[e.family] }}>{FAMILY_LABEL[e.family]}</span>
      <span className="badge">{LAYER_LABEL[e.layer]}</span>
      {e.pejorative && <span className="badge warn" title="Mostly used by opponents, or carries a loaded connotation">Often pejorative</span>}
      {e.confidence && <span className={`badge conf-${e.confidence}`} title="How confident the placement is">{e.confidence} confidence</span>}
    </div>
  );
}

export function Profile({ e, onSelect, onCompare }: { e: Entity; onSelect: (id: string) => void; onCompare: (id: string) => void }) {
  const [withDesc, setWithDesc] = useState(false);
  const pool = ANCHORS.filter((a) => withDesc || a.layer === 'ideology');
  const ranked = rankAgainst(e, pool);
  const top = ranked.slice(0, 8);
  const bottom = ranked.slice(-3).reverse();
  return (
    <div className="profile">
      <h2>{e.label}</h2>
      {(e.role || e.years) && <div className="role">{[e.role, e.years].filter(Boolean).join(' · ')}</div>}
      <Badges e={e} />
      {e.share != null && <div className="share"><b>{e.share}%</b> of U.S. adults · {e.extra}</div>}
      <p className="summary">{e.summary}</p>
      {e.usage && (<><h4>How the word is used</h4><p className="usage">{e.usage}</p></>)}
      {e.aka && <p className="meta"><b>Also:</b> {e.aka.join(', ')}</p>}
      {e.figures && <p className="meta"><b>Associated:</b> {e.figures.join(', ')}</p>}
      <button className="btn" onClick={() => onCompare(e.id)}>Compare with…</button>

      <div className="sec-head">
        <h4>Closest ideologies</h4>
        <label className="tiny"><input type="checkbox" checked={withDesc} onChange={(ev) => setWithDesc(ev.target.checked)} /> include descriptor terms</label>
      </div>
      <ul className="rank">
        {top.map(({ a, s }) => {
          const cm = coreMatch(e, a);
          return (
            <li key={a.id} onClick={() => onSelect(a.id)} title={cm.total ? `Misses: ${cm.misses.map((i) => DIMENSIONS[i].label).join(', ') || 'none'}` : ''}>
              <span className="rk-label"><span className="dot" style={{ background: FAMILY_COLOR[a.family] }} />{a.label}</span>
              <span className="rk-bar"><span style={{ width: `${s * 100}%`, background: FAMILY_COLOR[a.family] }} /></span>
              <span className="rk-val">{Math.round(s * 100)}%</span>
              {cm.total > 0 && <span className={`rk-core ${cm.hit === cm.total ? 'full' : ''}`}>{cm.hit}/{cm.total} core</span>}
            </li>
          );
        })}
      </ul>
      <p className="tiny muted">Furthest: {bottom.map((b) => `${b.a.label} (${Math.round(b.s * 100)}%)`).join(', ')}</p>
      <p className="tiny muted">Affinity measures how much two stance profiles overlap. It is not a label or membership claim. “Core” counts how many of that ideology’s defining tenets this entry shares. Hover a row to see which ones it misses.</p>

      <h4>Stance profile</h4>
      <ProfileChart a={e} />
    </div>
  );
}

const W = 300;
export function ProfileChart({ a, b }: { a: Entity; b?: Entity }) {
  let lastGroup = '';
  return (
    <div className="pchart">
      {DIMENSIONS.map((d, i) => {
        const head = d.group !== lastGroup ? (lastGroup = d.group) : null;
        const va = a.vals[i], vb = b?.vals[i] ?? null;
        const x = (v: number) => ((v + 1) / 2) * W;
        return (
          <div key={d.key}>
            {head && <div className="pc-group">{head}</div>}
            <div className="pc-row" title={`${d.neg}  ←→  ${d.pos}`}>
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
          </div>
        );
      })}
      <div className="pc-foot"><span>← (−2) pole</span><span>neutral</span><span>(+2) pole →</span></div>
      <p className="tiny muted">Larger ringed dots are defining tenets. Hover a row to see what each pole means. The poles are not “left” and “right” in the partisan sense.</p>
    </div>
  );
}
