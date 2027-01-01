import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertDialog, AlertDialogBackdrop, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@ui-sdk/react/alert-dialog';
import { lowConfidenceNote, useDataset } from '../data';
import { FAMILY_COLOR } from '../lib/colors';
import { confidence, CONVERSATION_LIMIT_MESSAGE, formatScore, MAX_MESSAGE_CHARS, MAX_VISITOR_MESSAGES, verifyKey, type Match } from '../lib/explore';
import { KEY_PATTERN } from '../lib/providerKey';
import { EXPLORE_LAYOUT } from '../lib/layout';
import { YouMarker } from './MapView';
import { ShareResult } from './ShareResult';
import { SiteFooter } from './SiteFooter';
import { DEMOS, type ExploreSession } from './useExplore';
import { Badge, Button, Card, Checkbox, Dot, Icon, KeyInput, Meta, Num, ScoreSlider, SectionLabel, SegmentedControl, TextArea } from './ui';

/** Anthropic's Claude Console pages, checked December 30, 2026. The console.anthropic.com paths redirect here. */
const CONSOLE_URL = 'https://platform.claude.com';
const BILLING_URL = 'https://platform.claude.com/spending/billing';
const KEYS_URL = 'https://platform.claude.com/keys/api-keys';

/** The repository, for anyone who wants to check what happens to their key. */
const REPO_URL = 'https://github.com/christensenjo/polititype';

/** Example questions to start from, one per axis. Only inspiration: the visitor answers in their own words. */
const EXAMPLES: { axis: string; q: string }[] = [
  { axis: 'redist', q: 'How do you think the tax burden should be shared between people with high and low incomes?' },
  { axis: 'welfare', q: 'What part, if any, should government play in making sure people can get health care?' },
  { axis: 'protect', q: 'How do you weigh jobs at home against lower prices when you think about trade?' },
  { axis: 'immig', q: 'What do you think the country’s approach to immigration should be, and why?' },
  { axis: 'hawk', q: 'When, if ever, do you think the US should use military force abroad?' },
  { axis: 'climate', q: 'How do you think the country should respond to climate change?' },
  { axis: 'speech', q: 'How should online platforms handle speech that some people find harmful?' },
  { axis: 'guns', q: 'What do you think the law should say about owning and carrying guns?' },
  { axis: 'expert', q: 'How much weight do you give scientists and other experts when you form a view on policy?' },
  { axis: 'radical', q: 'How much do you think the country’s political institutions need to change, and how fast?' },
];

const AI_NOTE = 'AI responses are not affiliated with or endorsed by Polititype or the sources cited here. We’ve built the Guide to be agnostic to ideologies and simply help you explore and understand your own political ideas. But like all AI, it can be biased and make mistakes. Take its answers with a grain of salt, and if you need to, you can';

type Tab = 'guided' | 'manual';

/**
 * Explore: the visitor's panels float over a full-bleed map that shows their rough area in the part the panels
 * leave uncovered. EXPLORE_LAYOUT picks how:
 * - guided: one wide panel with a Guided / Manual switch. Guided shows the conversation until every axis has a
 *   score, then the results in the same panel; Manual shows the axis sliders with the results and needs no key.
 * - columns: scores and write-up on the far left, the conversation beside them.
 * Narrower screens stack the panels above the map instead.
 */
export function ExploreView({ session, map, note, onShowOnMap, onShow }: {
  session: ExploreSession;
  /** The map, with the rough area drawn on it; it updates as the conversation scores axes. */
  map: ReactNode;
  /** A notice above the visitor's panel, such as whose result they came to compare with. */
  note?: ReactNode;
  onShowOnMap: () => void;
  onShow: (id: string) => void;
}) {
  const s = session;
  const [tab, setTab] = useState<Tab>('guided');
  const panel = useRef<HTMLElement>(null);
  // A finished conversation opens at the top of the panel, where its summary is.
  useEffect(() => {
    const el = panel.current;
    if (!s.finished || !el) return;
    el.scrollTop = 0;
    if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  }, [s.finished]);
  const intro = (
    <>
      <h2>Find yourself on the map</h2>
      <p className="lede">Talk through the questions you care about, and see roughly where your views land among the ideologies, figures and voter groups on the map.</p>
    </>
  );
  const canvas = <section className="canvas explore-map" aria-label="Your rough placement on the map">{map}</section>;
  if (EXPLORE_LAYOUT === 'columns') {
    return (
      <div className="explore" data-layout="columns">
        <aside className="explore-panel explore-profile" aria-label="Your profile" data-float="left">
          <Placement session={s} onShowOnMap={onShowOnMap} />
          <Writeup session={s} />
          <Matches session={s} onShow={onShow} />
          <ScoredAxes session={s} />
        </aside>
        <section className="explore-panel explore-chat" aria-label="Conversation" data-float="left">
          {note}
          <div className="explore-chat-body">
            {intro}
            <Conversation session={s} onShowOnMap={onShowOnMap} />
            <SiteFooter />
          </div>
        </section>
        {canvas}
      </div>
    );
  }
  return (
    <div className="explore" data-layout="guided">
      <section ref={panel} className="explore-panel explore-chat explore-main" aria-label="Find yourself" data-float="left">
        <div className="explore-main-head">
          <SegmentedControl<Tab> label="How to place yourself" value={tab} onChange={setTab}
            options={[{ value: 'guided', label: 'Guided' }, { value: 'manual', label: 'Manual' }]} />
          <div className="explore-head-tools">
            {tab === 'guided' && <Confidence session={s} />}
            {tab === 'guided' && s.canReturnToResults && <Button size="sm" variant="ghost" onClick={s.backToResults}>Back to results</Button>}
            <StartOver session={s} />
          </div>
        </div>
        {note}
        <div className={`explore-chat-body${tab === 'guided' && !s.finished ? ' explore-guided' : ''}`}>
          {tab === 'manual' ? (
            <>
              <h2>Place yourself by hand</h2>
              <p className="lede">Set your view on the axes you care about. The map, your closest matches and the write-up follow as you go. No API key needed.</p>
              <div className="explore-results">
                <Placement session={s} onShowOnMap={onShowOnMap} />
                <Matches session={s} onShow={onShow} />
              </div>
              <ManualAxes session={s} />
              <Writeup session={s} />
            </>
          ) : s.finished ? (
            <>
              <Finished session={s} onShowOnMap={onShowOnMap} />
              <div className="explore-results">
                <Placement session={s} />
                <Writeup session={s} />
                <Matches session={s} onShow={onShow} />
                <ScoredAxes session={s} />
              </div>
            </>
          ) : (
            <>
              <h2>Find yourself on the map</h2>
              <Conversation session={s} onShowOnMap={onShowOnMap} onManual={() => setTab('manual')} />
            </>
          )}
          {(tab === 'manual' || s.finished) && <SiteFooter />}
        </div>
      </section>
      {canvas}
    </div>
  );
}

/**
 * Shown while the visitor takes Explore to compare with a shared result, named by `title`. `onCompare` opens Compare
 * and is null until an axis is scored; `complete` says every axis is, so comparing is the next step.
 */
export function CompareNote({ title, complete, onCompare, onDismiss }: { title: string; complete: boolean; onCompare: (() => void) | null; onDismiss: () => void }) {
  return (
    <div className="explore-note" role="group" aria-label="Comparison">
      <p>Comparing with <b>{title}</b></p>
      {onCompare && <Button size="sm" variant={complete ? 'primary' : 'default'} onClick={onCompare}>Compare now</Button>}
      <Button size="sm" variant="ghost" icon="close" label="Stop comparing" title="Stop comparing" onClick={onDismiss} />
    </div>
  );
}

/**
 * The guided conversation: live with a key, or a scripted sample. Before anything is said it is mostly white space:
 * the key setup, or example questions above the message box, with the key in use named at the bottom.
 */
function Conversation({ session: s, onShowOnMap, onManual }: { session: ExploreSession; onShowOnMap: () => void; onManual?: () => void }) {
  if (s.mode === 'demo') return <><DemoControls session={s} /><Thread session={s} /></>;
  if (!s.liveReady) return s.keyLoaded ? <KeySetup session={s} onManual={onManual} /> : null;
  return (
    <>
      {s.messages.length || s.pending || s.error ? <Thread session={s} /> : <div className="explore-empty"><ChatStart session={s} /></div>}
      {s.finished ? <Finished session={s} onShowOnMap={onShowOnMap} /> : <Composer session={s} />}
      {!s.operatorKey && <KeyBar session={s} />}
    </>
  );
}

/** Where to begin: one example question at a time, flipped with the arrows. Only inspiration; nothing is sent. */
function ChatStart({ session: s }: { session: ExploreSession }) {
  const [i, setI] = useState(0);
  const flip = (by: number) => setI((n) => (n + by + EXAMPLES.length) % EXAMPLES.length);
  return (
    <div className="explore-start">
      <p>Start by describing your core beliefs, or answer a question such as</p>
      <div className="explore-carousel" role="group" aria-roledescription="carousel" aria-label="Example questions">
        <Button variant="ghost" size="sm" icon="chevron-left" label="Previous example" onClick={() => flip(-1)} />
        <p aria-live="polite" aria-atomic="true">“{EXAMPLES[i].q}”</p>
        <Button variant="ghost" size="sm" icon="chevron-right" label="Next example" onClick={() => flip(1)} />
      </div>
      <Meta>Prefer to see how it works first? <Button variant="link" onClick={() => s.setMode('demo')}>Watch a sample conversation</Button></Meta>
    </div>
  );
}

/**
 * How sure the guide can be of the visitor's place, as a slim bar and a percentage. See `confidence` in
 * lib/explore.ts for the formula.
 */
function Confidence({ session: s }: { session: ExploreSession }) {
  const { dimensions } = useDataset();
  if (!s.messages.length && !Object.keys(s.stances).length) return null;
  const pct = Math.round(confidence(s.stances, dimensions.map((d) => d.key)) * 100);
  return (
    <div className="explore-confidence" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
      aria-label="Confidence in your placement" title="How much of your profile is pinned down. Top priorities count double.">
      <span className="explore-confidence-bar"><span style={{ width: `${pct}%` }} /></span>
      <Meta as="span"><Num>{pct}%</Num> confidence</Meta>
    </div>
  );
}

/** Every axis with its slider: the visitor places themselves by hand, with no conversation and no key. */
function ManualAxes({ session: s }: { session: ExploreSession }) {
  const { dimensions } = useDataset();
  const list = useRef<HTMLUListElement>(null);
  const focusAxis = (index: number) => requestAnimationFrame(() => {
    list.current?.children[index]?.querySelector<HTMLElement>('input[type="range"], button')?.focus();
  });
  return (
    <>
      <SectionLabel as="h3">Your axes</SectionLabel>
      <Meta>Each axis starts unset. Set one to place it on the map, then move the slider. Your scores carry over to the guided conversation.</Meta>
      <ul ref={list} className="explore-axes">
        {dimensions.map((d, index) => (s.stances[d.key]
          ? <AxisItem key={d.key} session={s} axis={d.key} onClear={() => focusAxis(index)} />
          : (
            <li key={d.key} className="explore-axis explore-axis--unset">
              <div className="explore-axis-head">
                <b>{d.label}</b>
                <Button size="sm" label={`Set ${d.label}`} onClick={() => { s.editStance(d.key, { score: 0 }); focusAxis(index); }}>Set</Button>
              </div>
              <div className="explore-poles"><Meta as="span">{d.neg}</Meta><Meta as="span">{d.pos}</Meta></div>
            </li>
          )))}
      </ul>
    </>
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
/** `onManual` switches to placing yourself by hand, where the layout has that mode. */
function KeySetup({ session: s, onManual }: { session: ExploreSession; onManual?: () => void }) {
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
    <div className="explore-setup">
      <div className="explore-setup-instructions">
        <h3>Use your own Anthropic API key{onManual && <>, or <Button variant="link" onClick={onManual}>place yourself by hand</Button></>}</h3>
        <p>
          Guided conversations run on Claude, an AI model by Anthropic. To use it here, you need an <b>API key</b>: a
          private code that lets this page use your own Anthropic account. Anthropic bills the usage to your account,
          typically a few cents per conversation.
        </p>
        <ol className="explore-setup-steps">
          <li>Create an account, or sign in, at the <OutLink href={CONSOLE_URL}>Claude Console</OutLink>.</li>
          <li>On the <OutLink href={BILLING_URL}>Billing page</OutLink>, add a payment method and buy a small amount of credit.</li>
          <li>On the <OutLink href={KEYS_URL}>API keys page</OutLink>, choose <b>Create Key</b> and give it any name. If asked where your code runs, choose <b>Somewhere else</b> (use an API key). Copy the key right away; Anthropic shows it only once.</li>
          <li>Paste it here. When you check it, we’ll make one tiny test request (a fraction of a cent) to make sure the key works and your account has credit.</li>
        </ol>
      </div>
      <div className="explore-setup-controls">
        <KeyInput label="Anthropic API key" value={draft} placeholder="sk-ant-…" disabled={checking}
          onChange={(v) => { setDraft(v); setProblem(null); }} onSubmit={submit}
          invalid={!!message} describedBy={message ? 'explore-key-problem' : undefined} />
        <div className="explore-remember">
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
        <p className="explore-privacy"><b>Your key stays in this browser. We never save it on our servers. Inspect our <OutLink href={REPO_URL}>GitHub repo</OutLink> for confidence.</b></p>
      </div>
    </div>
  );
}

/** At the bottom of the conversation while the visitor's own key is in use, with the way to remove it. */
function KeyBar({ session: s }: { session: ExploreSession }) {
  return (
    <div className="explore-keybar" role="status">
      <Badge tone="ok">Using your Anthropic key</Badge>
      <Meta as="span">{s.visitorKey?.remember ? 'Remembered on this device' : 'Kept in this tab only'}</Meta>
      <span className="explore-spacer" />
      <Button size="sm" variant="ghost" icon="close" onClick={() => s.forget()}>Forget my key</Button>
    </div>
  );
}

function DemoControls({ session: s }: { session: ExploreSession }) {
  const d = s.demo;
  return (
    <>
      <div className="row explore-demo-head">
        <Badge dashed>Sample conversations: scripted, with no live AI</Badge>
        <span className="explore-spacer" />
        <Button variant="link" onClick={() => s.setMode('live')}>Back to your own conversation</Button>
      </div>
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
          <li key={i} className={`explore-msg explore-msg--${m.role}${m.wrapUp || m.note ? ' explore-msg--wrapup' : ''}`}>
            <Meta as="span">{m.role === 'user' ? (s.mode === 'demo' ? 'Sample visitor' : 'You') : m.wrapUp ? 'Wrap-up' : m.note ? 'Polititype' : 'Guide'}</Meta>
            {m.content && <p>{m.content}</p>}
            {m.next && <p className="explore-next"><b>Next:</b> {m.next}</p>}
          </li>
        ))}
        {s.pending && <li className="explore-msg explore-msg--assistant"><Meta as="span">Guide</Meta><Meta>Thinking…</Meta></li>}
      </ol>
      {s.error && <p className="explore-error" role="alert">{s.error}</p>}
      {s.proposal && !s.pending && <ProposedReset session={s} />}
    </div>
  );
}

/** Reset copy shared by the visitor's own Start over and the guide's proposal. The API key is never touched. */
const RESET_SCORES = 'This clears your scores and write-up and takes you off the map. Your API key stays where it is.';

/** A reset waiting for the visitor's yes or no. Escape cancels. */
function ConfirmReset({ title, children, actions, onCancel }: { title: string; children: ReactNode; actions: ReactNode; onCancel: () => void }) {
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialogBackdrop className="ds-dialog-backdrop" />
      <AlertDialogContent className="ds-dialog ds-dialog--compact explore-confirm" initialFocus=".reset-cancel">
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{children}</AlertDialogDescription>
        <div className="row">
          {actions}
          <Button className="reset-cancel" variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Whether there is anything to start over from. */
const canReset = (s: ExploreSession) => (s.mode === 'live' && s.messages.length > 0) || Object.keys(s.stances).length > 0 || !!s.writeup;

/** Start over, in Guided and Manual alike: asks first, and offers to keep the conversation when there is one. */
function StartOver({ session: s }: { session: ExploreSession }) {
  const open = s.askReset, setOpen = s.setAskReset;
  const chat = s.mode === 'live' && s.messages.length > 0;
  if (!canReset(s)) return null;
  const done = (scope: 'all' | 'scores') => {
    setOpen(false);
    s.applyReset({ scope });
    // A full reset removes the trigger. Return to the active placement mode instead.
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>('.explore-start-over')
        ?? document.querySelector<HTMLElement>('.explore-main-head .ds-seg-item[data-checked]');
      target?.focus();
    });
  };
  return <>
    <Button size="sm" variant="ghost" className="explore-start-over" onClick={() => setOpen(true)}>Start over</Button>
    {open && (
      <ConfirmReset title={chat ? 'Start over?' : 'Reset your scores?'} onCancel={() => setOpen(false)}
        actions={chat ? (
          <>
            <Button onClick={() => done('scores')}>Reset scores only</Button>
            <Button variant="primary" onClick={() => done('all')}>Reset everything</Button>
          </>
        ) : <Button variant="primary" onClick={() => done('all')}>Yes, reset</Button>}>
        {chat
          ? 'Reset scores only clears your scores and write-up and keeps the conversation going. Reset everything also clears the conversation. Your API key stays where it is.'
          : RESET_SCORES}
      </ConfirmReset>
    )}
  </>;
}

/** The guide proposed a reset because the visitor asked; nothing is cleared until they say yes. */
function ProposedReset({ session: s }: { session: ExploreSession }) {
  const { dimensions } = useDataset();
  const p = s.proposal;
  if (!p) return null;
  const labels = p.scope === 'axes' ? p.axes.map((a) => dimensions.find((d) => d.key === a)?.label ?? a) : [];
  const title = p.scope === 'all' ? 'Start over?' : p.scope === 'scores' ? 'Reset your scores?' : `Forget your score on ${labels.join(' and ')}?`;
  const body = p.scope === 'all'
    ? 'This clears your scores, write-up and this conversation. Your API key stays where it is.'
    : p.scope === 'scores'
      ? `${RESET_SCORES} The conversation goes on, and the guide asks about the axes again.`
      : 'Only this score goes; the rest of your profile and the conversation stay.';
  return (
    <ConfirmReset title={title} onCancel={s.dismissProposal}
      actions={<Button variant="primary" onClick={() => s.applyReset(p)}>Yes</Button>}>
      {body}
    </ConfirmReset>
  );
}

/** Shown in place of the message box once every axis is scored and the guide has wrapped up. */
function Finished({ session: s, onShowOnMap }: { session: ExploreSession; onShowOnMap: () => void }) {
  return (
    <Card className="explore-finished" role="status">
      <h2>This conversation is complete.</h2>
      <p>Every axis has a score. Review your scores, change any that feel off, or see your rough area on the map.</p>
      <div className="row">
        <Button variant="primary" onClick={s.keepRefining}>Keep talking to refine my results</Button>
        <Button icon="recenter" onClick={onShowOnMap}>View on Map</Button>
        {EXPLORE_LAYOUT === 'columns' && <StartOver session={s} />}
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
        disabled={s.pending || full} placeholder="Type your beliefs…" rows={2} />
      <div className="row explore-composer-foot">
        <Meta as="span"><Num>{text.length}/{MAX_MESSAGE_CHARS}</Num></Meta>
        <span className="explore-spacer" />
        {EXPLORE_LAYOUT === 'columns' && <StartOver session={s} />}
        <Button variant="primary" size="sm" disabled={s.pending || full || !text.trim()} onClick={() => submit(text)}>Send</Button>
      </div>
      <Meta className="explore-ai-note">{AI_NOTE} {canReset(s)
        ? <Button variant="link" onClick={() => s.setAskReset(true)}>start over</Button>
        : 'start over'}.</Meta>
    </div>
  );
}

/** How much of the visitor is placed, with the way to the map. `compact` leaves out the heading, for the conversation. */
function Placement({ session: s, onShowOnMap, compact }: { session: ExploreSession; onShowOnMap?: () => void; compact?: boolean }) {
  const p = s.placement;
  const [announcement, setAnnouncement] = useState('');
  const count = p ? `Scored ${p.scored_axes} of ${p.total_axes} axes.` : '';
  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(count), 400);
    return () => window.clearTimeout(timer);
  }, [count]);
  return (
    <>
      {!compact && <SectionLabel as="h3">Your rough placement</SectionLabel>}
      <span className="visually-hidden" role="status">{announcement}</span>
      <div className="explore-place">
        <span className="layer-key"><YouMarker /></span>
        {p
          ? <Meta as="span">Scored <Num>{p.scored_axes}</Num> of <Num>{p.total_axes}</Num> axes. The map shows your rough area (radius <Num>{p.uncertainty_radius.toFixed(2)}</Num> map units) and its closest matches.</Meta>
          : <Meta as="span">Your rough area appears on the map once you share a view or score an axis yourself.</Meta>}
      </div>
      {p && (
        <div className="row">
          {onShowOnMap && <Button size="sm" icon="recenter" onClick={onShowOnMap}>View on Map</Button>}
          <ShareResult session={s} />
        </div>
      )}
    </>
  );
}

function Writeup({ session: s }: { session: ExploreSession }) {
  return (
    <>
      <SectionLabel as="h3">Write-up</SectionLabel>
      <TextArea label="Write-up of your agreements and differences" value={s.writeup} onChange={s.setWriteup} rows={3}
        placeholder="A short summary of where you agree and differ with your closest matches appears here. Edit it freely." />
      <Meta>Approximate. Edit it to say it your way; live turns refine from your version.</Meta>
    </>
  );
}

function Matches({ session: s, onShow }: { session: ExploreSession; onShow: (id: string) => void }) {
  const p = s.placement;
  if (!p) return null;
  return (
    <>
      <MatchList title="Closest ideologies" items={p.closest_ideologies} onShow={onShow} />
      <MatchList title="Closest figures" items={p.closest_figures} onShow={onShow} />
      <MatchList title="Closest electorate groups" items={p.closest_groups} onShow={onShow} />
    </>
  );
}

/** The scored axes to edit, and the ones not yet covered, to add. */
function ScoredAxes({ session: s }: { session: ExploreSession }) {
  const { dimensions } = useDataset();
  const scored = dimensions.filter((d) => s.stances[d.key]);
  const uncovered = dimensions.filter((d) => !s.stances[d.key]);
  return (
    <>
      <SectionLabel as="h3">Scored axes</SectionLabel>
      {scored.length === 0 && <Meta>None yet.</Meta>}
      <ul className="explore-axes">
        {scored.map((d) => <AxisItem key={d.key} session={s} axis={d.key} />)}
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
    </>
  );
}

/**
 * The visitor's rough placement as the map's detail panel shows it when "You (approximate)" is selected: the same
 * placement, write-up, matches and scores as Explore, from the same session.
 */
export function YouDetails({ session: s, onShow, onOpenExplore }: { session: ExploreSession; onShow: (id: string) => void; onOpenExplore: ReactNode }) {
  return (
    <div className="profile explore-you">
      <h2>You (approximate)</h2>
      <div className="role">From your Explore session</div>
      <Placement session={s} compact />
      {onOpenExplore}
      <Writeup session={s} />
      <Matches session={s} onShow={onShow} />
      <ScoredAxes session={s} />
    </div>
  );
}

/** One scored axis: its score, slider, poles, the visitor's quote and the guide's reason, with core and clear. */
function AxisItem({ session: s, axis, onClear }: { session: ExploreSession; axis: string; onClear?: () => void }) {
  const { dimensions } = useDataset();
  const d = dimensions.find((x) => x.key === axis)!;
  const st = s.stances[axis];
  return (
    <li className="explore-axis">
      <div className="explore-axis-head">
        <b>{d.label}</b>
        <Num>{formatScore(st.score)}</Num>
        {st.edited && <Badge>Edited by you</Badge>}
      </div>
      <ScoreSlider label={`${d.label} score`} value={st.score} onChange={(v) => s.editStance(d.key, { score: v })}
        format={(v) => `${formatScore(v)}, ${v === 0 ? 'neutral' : v > 0 ? d.pos : d.neg}`} />
      <div className="explore-poles"><Meta as="span">{d.neg}</Meta><Meta as="span">{d.pos}</Meta></div>
      {st.quote && <blockquote className="explore-quote">“{st.quote}”</blockquote>}
      {st.rationale && <Meta>{st.rationale}</Meta>}
      <div className="row">
        <Checkbox size="sm" checked={st.core} onChange={(on) => s.editStance(d.key, { core: on })}>Core priority</Checkbox>
        <Button size="sm" variant="ghost" icon="close" onClick={() => { s.clearStance(d.key); onClear?.(); }}>Clear</Button>
      </div>
    </li>
  );
}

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
