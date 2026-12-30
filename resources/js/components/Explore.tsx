import { useMemo, useState } from 'react';
import { useDataset } from '../data';
import { FAMILY_COLOR } from '../lib/colors';
import { CONVERSATION_LIMIT_MESSAGE, formatScore, MAX_MESSAGE_CHARS, MAX_VISITOR_MESSAGES, verifyKey, type Match, type Placement } from '../lib/explore';
import { KEY_PATTERN } from '../lib/providerKey';
import { DEMOS, type ExploreSession } from './useExplore';
import { Badge, Button, Card, Checkbox, Dot, Icon, KeyInput, Meta, Num, ScoreSlider, SectionLabel, SegmentedControl, TextArea } from './ui';

/** Anthropic's Claude Console pages, checked December 30, 2026. The console.anthropic.com paths redirect here. */
const CONSOLE_URL = 'https://platform.claude.com';
const BILLING_URL = 'https://platform.claude.com/spending/billing';
const KEYS_URL = 'https://platform.claude.com/keys/api-keys';

/** Tradeoffs and map questions to start from. Each is phrased as a question, so the reply stays an explanation. */
const STARTERS = [
  'What separates a social democrat from a democratic socialist?',
  'Should trade policy protect domestic jobs even if prices rise?',
  'How do people weigh immigration levels against labor shortages?',
  'When should the US intervene militarily abroad, if ever?',
  'How much should platforms be required to moderate speech?',
  'Is it better to build more housing or to protect existing neighborhoods?',
];

export function ExploreView({ session, anchorPos, youPos, onShowOnMap, onShow }: {
  session: ExploreSession;
  /** Current map positions of the anchors, for the preview. */
  anchorPos: number[][];
  youPos: number[] | null;
  onShowOnMap: () => void;
  onShow: (id: string) => void;
}) {
  const s = session;
  return (
    <div className="explore-grid">
      <section className="explore-chat" aria-label="Conversation">
        <h2>Find yourself on the map</h2>
        <p className="lede">Talk through the questions you care about, and see roughly where your views land among the ideologies, figures and voter groups on the map.</p>
        <Card className="explore-banner">
          <b>Approximate and exploratory.</b> A few answers cannot pin down a worldview, so the map shows a rough area, not a point.
          This session lives only in this browser tab: <b>nothing is saved or logged</b>, and reloading clears it.
        </Card>

        <SegmentedControl label="Explore mode" value={s.mode} onChange={s.setMode}
          options={[{ value: 'live', label: 'Live conversation' }, { value: 'demo', label: 'Sample conversations' }]} />

        {s.mode === 'demo' ? <DemoControls session={s} /> : s.liveReady ? (
          <>
            {!s.operatorKey && <KeyBar session={s} />}
            <LiveIntro session={s} />
          </>
        ) : s.keyLoaded && <KeySetup session={s} />}
        <Thread session={s} />
        {s.mode === 'live' && s.liveReady && (s.finished ? <Finished session={s} onShowOnMap={onShowOnMap} /> : <Composer session={s} />)}
      </section>
      <ProfilePanel session={s} anchorPos={anchorPos} youPos={youPos} onShowOnMap={onShowOnMap} onShow={onShow} />
    </div>
  );
}

/** A link to Anthropic's site, in a new tab that cannot reach back into this page. */
function OutLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="explore-outlink">
      {children}<Icon name="external" size="sm" label="(opens in a new tab)" />
    </a>
  );
}

/** Setup for a visitor's own Anthropic API key: what it is, how to get one, and a checked paste field. */
function KeySetup({ session: s }: { session: ExploreSession }) {
  const [draft, setDraft] = useState('');
  const [remember, setRemember] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const message = problem ?? s.keyNotice;

  const submit = async () => {
    const key = draft.trim();
    if (!key) return setProblem('Paste your key into the box first.');
    if (!KEY_PATTERN.test(key)) {
      return setProblem('That doesn’t look like an Anthropic API key. Keys start with “sk-ant-” and have no spaces. Copy it again from the API keys page.');
    }
    setChecking(true);
    setProblem(null);
    try {
      await verifyKey(key);
      setDraft('');
      s.acceptKey({ key, remember });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  };

  return (
    <Card className="explore-setup">
      <h3>Use your own Anthropic API key</h3>
      <p>
        Live conversations run on Claude, an AI model made by Anthropic. To use it here, you need an <b>API key</b>: a
        private code that lets this page use your own Anthropic account. Anthropic bills the usage to your account,
        typically a few cents per conversation.
      </p>
      <ol className="explore-setup-steps">
        <li>Create an account, or sign in, at the <OutLink href={CONSOLE_URL}>Claude Console</OutLink>.</li>
        <li>On the <OutLink href={BILLING_URL}>Billing page</OutLink>, add a payment method and buy a small amount of credit.</li>
        <li>On the <OutLink href={KEYS_URL}>API keys page</OutLink>, choose <b>Create Key</b> and give it any name. If asked where your code runs, choose <b>Somewhere else</b> (use an API key). Copy the key right away; Anthropic shows it only once.</li>
        <li>Paste it here. When you check it, we’ll make one tiny test request (a fraction of a cent) to make sure the key works and your account has credit.</li>
      </ol>
      <div className="explore-setup-field">
        <KeyInput label="Anthropic API key" value={draft} placeholder="sk-ant-…" disabled={checking}
          onChange={(v) => { setDraft(v); setProblem(null); }} onSubmit={submit}
          invalid={!!message} describedBy={message ? 'explore-key-problem' : undefined} />
        <Checkbox size="sm" checked={remember} onChange={setRemember}>Remember on this device</Checkbox>
        <Meta>{remember
          ? 'Anyone who uses this browser could use your key. Leave this off on a shared or public computer.'
          : 'Your key is kept in this tab only, and closing the tab forgets it.'}</Meta>
      </div>
      {message && <p className="explore-error" id="explore-key-problem" role="alert">{message}</p>}
      <div className="row">
        <Button variant="primary" onClick={submit} disabled={checking}>Check and save key</Button>
        <Button variant="ghost" onClick={() => s.setMode('demo')}>Try a sample conversation first</Button>
      </div>
      <p className="explore-privacy"><b>Your key stays in this browser. We never save it on our servers.</b></p>
    </Card>
  );
}

/** Shown while the visitor's own key is in use, with the way to remove it. */
function KeyBar({ session: s }: { session: ExploreSession }) {
  return (
    <div className="explore-keybar" role="status">
      <Badge tone="ok">Using your Anthropic key</Badge>
      <Meta as="span">{s.visitorKey?.remember ? 'Remembered on this device.' : 'Kept in this tab only.'}</Meta>
      <span className="explore-spacer" />
      <Button size="sm" variant="ghost" icon="close" onClick={() => s.forget()}>Forget my key</Button>
    </div>
  );
}

function LiveIntro({ session: s }: { session: ExploreSession }) {
  if (s.messages.length) return null;
  return (
    <>
      <SectionLabel>Start with a question or a tradeoff</SectionLabel>
      <ul className="explore-starters">
        {STARTERS.map((t) => (
          <li key={t}><Button variant="link" disabled={s.pending} onClick={() => s.send(t)}>{t}</Button></li>
        ))}
      </ul>
      <Meta>Or ask anything below. The guide answers neutrally, lays out the tradeoffs, and asks follow-up questions. It scores an axis only when you state a view on it, and quotes your words as evidence.</Meta>
    </>
  );
}

function DemoControls({ session: s }: { session: ExploreSession }) {
  const d = s.demo;
  return (
    <>
      <Badge dashed>Sample conversations: scripted, with no live AI</Badge>
      {!d ? (
        <>
          <Meta>Each sample is a scripted conversation. Step through it to watch the scores, quotes, rough area and matches tighten turn by turn. You can still edit any score.</Meta>
          <ul className="explore-demos">
            {DEMOS.map((x) => (
              <li key={x.id}>
                <Button variant="row" className="explore-demo" onClick={() => s.startDemo(x.id)}>
                  <b>{x.title}</b>
                  <Meta as="span">{x.summary}</Meta>
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="explore-step">
          <div>
            <b>{d.title}</b>
            <Meta>Turn <Num>{s.demoStep}</Num> of <Num>{d.turns.length}</Num></Meta>
          </div>
          <div className="row">
            <Button variant="primary" disabled={s.demoStep >= d.turns.length} onClick={s.nextDemoTurn}>
              {s.demoStep === 0 ? 'Play first turn' : s.demoStep >= d.turns.length ? 'Conversation finished' : 'Next turn'}
            </Button>
            <Button onClick={s.reset}>Choose another</Button>
          </div>
        </div>
      )}
    </>
  );
}

function Thread({ session: s }: { session: ExploreSession }) {
  if (!s.messages.length && !s.pending && !s.error) return null;
  return (
    <div className="explore-thread">
      <ol className="explore-msgs" aria-live="polite">
        {s.messages.map((m, i) => (
          <li key={i} className={`explore-msg explore-msg--${m.role}${m.wrapUp ? ' explore-msg--wrapup' : ''}`}>
            <Meta as="span">{m.role === 'user' ? (s.mode === 'demo' ? 'Sample visitor' : 'You') : m.wrapUp ? 'Wrap-up' : 'Guide'}</Meta>
            <p>{m.content}</p>
          </li>
        ))}
        {s.pending && <li className="explore-msg explore-msg--assistant"><Meta as="span">Guide</Meta><Meta>Thinking…</Meta></li>}
      </ol>
      {s.error && <p className="explore-error" role="alert">{s.error}</p>}
      {s.suggested.length > 0 && !s.pending && (s.mode === 'live' ? (
        <div className="explore-suggested">
          <Meta as="span">Try next</Meta>
          {s.suggested.map((p) => <Button key={p} size="sm" onClick={() => s.send(p)}>{p}</Button>)}
        </div>
      ) : (
        <Meta>Suggested next questions: {s.suggested.map((p) => `“${p}”`).join(' · ')}</Meta>
      ))}
    </div>
  );
}

/** Shown in place of the message box once every axis is scored and the guide has wrapped up. */
function Finished({ session: s, onShowOnMap }: { session: ExploreSession; onShowOnMap: () => void }) {
  return (
    <Card className="explore-finished" role="status">
      <h3>Every axis has a score</h3>
      <p>This conversation is complete. Review your scores in the profile, change any that feel off, or see your rough area on the map.</p>
      <div className="row">
        <Button variant="primary" onClick={s.keepRefining}>Keep talking to refine my results</Button>
        <Button icon="recenter" onClick={onShowOnMap}>View on Map</Button>
        <Button variant="ghost" onClick={s.reset}>Start over</Button>
      </div>
    </Card>
  );
}

function Composer({ session: s }: { session: ExploreSession }) {
  const [text, setText] = useState('');
  const full = s.messages.filter((m) => m.role === 'user').length >= MAX_VISITOR_MESSAGES;
  const submit = async (v: string) => {
    if (!v.trim()) return;
    setText('');
    if (!(await s.send(v))) setText(v);
  };
  return (
    <div className="explore-composer">
      {s.refining && <Meta>Refining your results: the guide will help you sharpen the scores you have, and sums up again when your results change.</Meta>}
      {full && <Card className="explore-limit" role="status">{CONVERSATION_LIMIT_MESSAGE}</Card>}
      <TextArea label="Your message" value={text} onChange={setText} onSubmit={submit} maxLength={MAX_MESSAGE_CHARS}
        disabled={s.pending || full} placeholder="Ask a question, or say what you think and why…" rows={2} />
      <div className="row explore-composer-foot">
        <Meta as="span"><Num>{text.length}/{MAX_MESSAGE_CHARS}</Num></Meta>
        <span className="explore-spacer" />
        {s.messages.length > 0 && <Button size="sm" variant="ghost" onClick={s.reset}>Start over</Button>}
        <Button variant="primary" size="sm" disabled={s.pending || full || !text.trim()} onClick={() => submit(text)}>Send</Button>
      </div>
    </div>
  );
}

function ProfilePanel({ session: s, anchorPos, youPos, onShowOnMap, onShow }: {
  session: ExploreSession; anchorPos: number[][]; youPos: number[] | null; onShowOnMap: () => void; onShow: (id: string) => void;
}) {
  const { dimensions } = useDataset();
  const p = s.placement;
  const scored = dimensions.filter((d) => s.stances[d.key]);
  const uncovered = dimensions.filter((d) => !s.stances[d.key]);
  return (
    <aside className="explore-profile" aria-label="Your profile">
      <SectionLabel as="h3">Your rough placement</SectionLabel>
      {p ? (
        <>
          <Meta>Scored <Num>{p.scored_axes}</Num> of <Num>{p.total_axes}</Num> axes · rough area radius <Num>{p.uncertainty_radius.toFixed(2)}</Num> map units</Meta>
          <MiniMap anchorPos={anchorPos} youPos={youPos} placement={p} />
          <Button icon="recenter" onClick={onShowOnMap}>View on Map</Button>
        </>
      ) : (
        <Meta>No axes scored yet. Your rough area appears here, and on the map, once you share a view or score an axis yourself.</Meta>
      )}

      <SectionLabel as="h3">Write-up</SectionLabel>
      <TextArea label="Write-up of your agreements and differences" value={s.writeup} onChange={s.setWriteup} rows={3}
        placeholder="A short summary of where you agree and differ with your closest matches appears here. Edit it freely." />
      <Meta>Approximate. Edit it to say it your way; live turns refine from your version.</Meta>

      {p && (
        <>
          <MatchList title="Closest ideologies" items={p.closest_ideologies} onShow={onShow} />
          <MatchList title="Closest figures" items={p.closest_figures} onShow={onShow} />
          <MatchList title="Closest electorate groups" items={p.closest_groups} onShow={onShow} />
        </>
      )}

      <SectionLabel as="h3">Scored axes</SectionLabel>
      {scored.length === 0 && <Meta>None yet.</Meta>}
      <ul className="explore-axes">
        {scored.map((d) => {
          const st = s.stances[d.key];
          return (
            <li key={d.key} className="explore-axis">
              <div className="explore-axis-head">
                <b>{d.label}</b>
                <Num>{formatScore(st.score)}</Num>
                {st.edited && <Badge>Edited by you</Badge>}
              </div>
              <ScoreSlider label={`${d.label} score`} value={st.score} onChange={(v) => s.editStance(d.key, { score: v })} />
              <div className="explore-poles"><Meta as="span">{d.neg}</Meta><Meta as="span">{d.pos}</Meta></div>
              {st.quote && <blockquote className="explore-quote">“{st.quote}”</blockquote>}
              {st.rationale && <Meta>{st.rationale}</Meta>}
              <div className="row">
                <Checkbox size="sm" checked={st.core} onChange={(on) => s.editStance(d.key, { core: on })}>Core priority</Checkbox>
                <Button size="sm" variant="ghost" icon="close" onClick={() => s.clearStance(d.key)}>Clear</Button>
              </div>
            </li>
          );
        })}
      </ul>

      {uncovered.length > 0 && (
        <>
          <SectionLabel as="h3">Not yet covered</SectionLabel>
          <Meta>Add one to score it yourself. It starts at neutral; move the slider to your view.</Meta>
          <ul className="explore-uncovered">
            {uncovered.map((d) => (
              <li key={d.key}><Button size="sm" variant="ghost" onClick={() => s.editStance(d.key, { score: 0 })}>{d.label}</Button></li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}

function MatchList({ title, items, onShow }: { title: string; items: Match[]; onShow: (id: string) => void }) {
  if (!items.length) return null;
  return (
    <>
      <SectionLabel as="h3">{title}</SectionLabel>
      <ul className="rank explore-matches">
        {items.map((m) => (
          <li key={m.id}>
            <Button variant="row" className="rank-row" onClick={() => onShow(m.id)} title="Show on the map">
              <span className="rk-label"><Dot color={FAMILY_COLOR[m.family]} />{m.label}</span>
              <span className="rk-bar"><span style={{ width: `${m.affinity * 100}%`, background: FAMILY_COLOR[m.family] }} /></span>
              <Num className="rk-val">{Math.round(m.affinity * 100)}%</Num>
              {m.core_match && m.core_match.total > 0
                ? <Badge tone={m.core_match.hit === m.core_match.total ? 'ok' : 'default'}><Num>{m.core_match.hit}/{m.core_match.total}</Num> core</Badge>
                : <span />}
            </Button>
            {(m.agreements.length > 0 || m.differences.length > 0) && (
              <Meta className="explore-notes">
                {m.agreements.length > 0 && <>Agree on {m.agreements.map((a) => a.label).join(', ')}. </>}
                {m.differences.length > 0 && <>Differ on {m.differences.map((a) => `${a.label} (you ${formatScore(a.you)}, them ${formatScore(a.them)})`).join(', ')}.</>}
              </Meta>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The anchor map in miniature, with the rough area and links to the closest ideologies. Not interactive: "View on Map" is. */
function MiniMap({ anchorPos, youPos, placement }: { anchorPos: number[][]; youPos: number[] | null; placement: Placement }) {
  const { anchors } = useDataset();
  const S = 120;
  const box = useMemo(() => {
    const xs = anchorPos.map((p) => p[0]), ys = anchorPos.map((p) => p[1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }, [anchorPos]);
  const span = Math.max(box.x1 - box.x0, box.y1 - box.y0) || 1;
  const sx = (v: number) => ((v - (box.x0 + box.x1) / 2) / span) * 2 * (S - 10);
  const sy = (v: number) => ((v - (box.y0 + box.y1) / 2) / span) * 2 * (S - 10);
  const close = new Set(placement.closest_ideologies.map((m) => m.id));
  const at = new Map(anchors.map((a, i) => [a.id, anchorPos[i]]));
  return (
    <svg className="explore-mini" viewBox={`${-S} ${-S} ${2 * S} ${2 * S}`} role="img" aria-label="Preview of your rough area on the ideology map">
      {youPos && [...close].map((id) => {
        const q = at.get(id);
        return q ? <line key={id} x1={sx(youPos[0])} y1={sy(youPos[1])} x2={sx(q[0])} y2={sy(q[1])} className="you-link" /> : null;
      })}
      {anchors.map((a, i) => (
        <circle key={a.id} cx={sx(anchorPos[i][0])} cy={sy(anchorPos[i][1])} r={close.has(a.id) ? 3.5 : 2.2}
          fill={FAMILY_COLOR[a.family]} className={close.has(a.id) ? 'you-near' : 'explore-mini-pt'} />
      ))}
      {youPos && (
        <>
          <circle cx={sx(youPos[0])} cy={sy(youPos[1])} r={(placement.uncertainty_radius / span) * 2 * (S - 10)} className="you-halo" />
          <circle cx={sx(youPos[0])} cy={sy(youPos[1])} r={4} className="you-dot" />
        </>
      )}
    </svg>
  );
}
