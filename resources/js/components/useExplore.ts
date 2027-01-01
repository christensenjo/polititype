import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import demosJson from '../../../data/explore-demos.json';
import {
  applyDemoUpdates, chatTurn, ExploreError, placeStances,
  type ChatMessage, type Demo, type Placement, type ResetProposal, type Stance, type Stances, type WrapUpSnapshot,
} from '../lib/explore';
import { forgetKey, loadKey, saveKey, type StoredKey } from '../lib/providerKey';
import { loadResult, saveResult } from '../lib/exploreResult';

export const DEMOS = demosJson as Demo[];

export type ExploreMode = 'live' | 'demo';

/** Key problems that send the visitor back to setup: the key stopped working, or the page lost it. */
const SETUP_CODES = new Set(['invalid_key', 'key_required', 'malformed_key']);

/**
 * Only the placement inputs and display name survive a reload in this tab.
 * Every change to the stances re-asks the server for the deterministic placement; a live chat turn returns one.
 *
 * Live chat needs a key: the operator's (`operatorKey`, kept on the server) or the visitor's own, which stays in
 * this browser and goes with each chat request.
 *
 * `onFinish` is called with the final scores when a conversation finishes, and not when the visitor reopens its results.
 */
export function useExplore(operatorKey: boolean, onFinish: RefObject<(stances: Stances) => void>) {
  const [mode, setModeState] = useState<ExploreMode>('live');
  // Read with the first render, so the key setup is in the first paint and nothing below it moves. Storage does not
  // exist while a page renders on the server; the effect below reads it there after mount.
  const inBrowser = typeof window !== 'undefined';
  const [visitorKey, setVisitorKey] = useState<StoredKey | null>(() => (!operatorKey && inBrowser ? loadKey() : null));
  const [keyLoaded, setKeyLoaded] = useState(operatorKey || inBrowser);
  const [keyNotice, setKeyNotice] = useState<string | null>(null);
  const [demoId, setDemoId] = useState<string | null>(null);
  const [demoStep, setDemoStep] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // A result saved earlier in this tab is read with the first render too, so Explore paints with it instead of
  // changing once the page is up; the effect below reads it after mount where the page rendered on the server.
  const [saved] = useState(() => (inBrowser ? loadResult() : null));
  const [stances, setStances] = useState<Stances>(() => saved?.stances ?? {});
  const [shareName, setShareName] = useState(() => saved?.name ?? '');
  const [resultLoaded, setResultLoaded] = useState(inBrowser);
  useEffect(() => {
    if (resultLoaded) return;
    const stored = loadResult();
    if (stored) { setStances(stored.stances); setShareName(stored.name); }
    setResultLoaded(true);
  }, [resultLoaded]);
  useEffect(() => {
    if (!resultLoaded) return;
    if (!Object.keys(stances).length) setShareName('');
    saveResult(stances, shareName);
  }, [resultLoaded, stances, shareName]);
  const [writeup, setWriteup] = useState('');
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After every axis is scored the conversation finishes; the visitor may then keep refining. Session only.
  const [finished, setFinished] = useState(false);
  const [refining, setRefining] = useState(false);
  const [wrapped, setWrapped] = useState<WrapUpSnapshot | null>(null);
  // A reset the guide proposed, waiting for the visitor to confirm or cancel.
  const [proposal, setProposal] = useState<ResetProposal | null>(null);
  // How many messages the visitor had sent when they last cleared their scores; only later ones back new scores.
  const [resetAt, setResetAt] = useState<number | null>(null);
  // The Start over confirmation is open; any Start over link can open it.
  const [askReset, setAskReset] = useState(false);

  useEffect(() => {
    if (operatorKey || keyLoaded) return;
    setVisitorKey(loadKey());
    setKeyLoaded(true);
  }, [operatorKey, keyLoaded]);

  const acceptKey = (stored: StoredKey) => {
    saveKey(stored);
    setVisitorKey(stored);
    setKeyNotice(null);
    setError(null);
  };
  /** Clears the key from memory and from both storages. */
  const forget = (notice: string | null = null) => {
    forgetKey();
    setVisitorKey(null);
    setKeyNotice(notice);
  };
  const liveReady = operatorKey || visitorKey !== null;

  // The stances the current placement was computed from, so a chat turn's own placement is not fetched again.
  const placedKey = useRef('{}');
  const requestId = useRef(0);

  useEffect(() => {
    const key = JSON.stringify(stances);
    if (key === placedKey.current) return;
    if (Object.keys(stances).length === 0) {
      placedKey.current = key;
      requestId.current++;
      setPlacement(null);
      return;
    }
    // Sliders change many times a second; place once the value settles.
    const timer = setTimeout(() => {
      const id = ++requestId.current;
      placeStances(stances)
        .then((p) => { if (id === requestId.current) { placedKey.current = key; setPlacement(p); setError(null); } })
        .catch((e: unknown) => { if (id === requestId.current) setError(e instanceof Error ? e.message : String(e)); });
    }, 120);
    return () => clearTimeout(timer);
  }, [stances]);

  const reset = useCallback(() => {
    requestId.current++;
    placedKey.current = '{}';
    setMessages([]); setStances({}); setWriteup(''); setPlacement(null); setError(null); setPending(false);
    setDemoId(null); setDemoStep(0);
    setFinished(false); setRefining(false); setWrapped(null);
    setProposal(null); setResetAt(null); setAskReset(false);
  }, []);

  /**
   * Clears the scores and write-up, which takes the visitor off the map, and keeps the conversation going: the
   * guide asks about the axes again and may score only what the visitor says from here on. The key is untouched.
   */
  const resetScores = () => {
    requestId.current++;
    setStances({}); setWriteup(''); setError(null); setPending(false);
    setFinished(false); setRefining(false); setWrapped(null); setProposal(null); setAskReset(false);
    if (mode === 'live' && messages.length > 0) {
      setResetAt(messages.filter((m) => m.role === 'user').length);
      setMessages([...messages, { role: 'assistant', note: true, content: 'Your scores are cleared. Tell me again where you stand on the questions you care about, and your scores will build up from what you say from here on.' }]);
    }
  };

  /** Forgets some axes only; the rest of the profile and the conversation stay. */
  const forgetAxes = (axes: string[]) => {
    setStances((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !axes.includes(k))));
    setFinished(false); setWrapped(null); setProposal(null); setAskReset(false);
  };

  /** Carries out a reset the visitor confirmed: the guide's proposal, or their own choice. */
  const applyReset = (p: ResetProposal) => {
    if (p.scope === 'all') reset();
    else if (p.scope === 'scores') resetScores();
    else forgetAxes(p.axes);
  };

  /** Reopens the input after the wrap-up, so the visitor can keep shaping their scores. */
  const keepRefining = () => { setFinished(false); setRefining(true); };
  /**
   * Shows the results again while refining, with the latest scores: the conversation stays, and Keep talking
   * reopens it. Only after a wrap-up the visitor has not reset since (a reset clears `wrapped`).
   */
  const canReturnToResults = refining && !finished && wrapped !== null;
  const backToResults = () => { if (canReturnToResults) setFinished(true); };

  const setMode = (m: ExploreMode) => { if (m !== mode) { reset(); setModeState(m); } };

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || pending || mode !== 'live' || !liveReady || finished) return false;
    const history: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(history);
    setPending(true);
    setError(null);
    const id = ++requestId.current;
    try {
      const sent = history.filter((m) => m.role === 'user').length;
      const r = await chatTurn(history, stances, writeup, visitorKey?.key ?? null, refining, wrapped, resetAt === null ? null : sent - resetAt);
      if (id !== requestId.current) return false;
      placedKey.current = JSON.stringify(r.stances);
      const replies: ChatMessage[] = [{ role: 'assistant', content: r.reply, ...(r.next_question ? { next: r.next_question } : {}) }];
      if (r.wrap_up) replies.push({ role: 'assistant', content: r.wrap_up, wrapUp: true });
      setMessages([...history, ...replies]);
      if (r.wrapped) setWrapped(r.wrapped);
      if (r.finished) setFinished(true);
      setStances(r.stances);
      setWriteup(r.writeup);
      setPlacement(r.placement);
      setProposal(r.reset);
      if (r.finished) onFinish.current(r.stances);
      return true;
    } catch (e) {
      if (id !== requestId.current) return false;
      // Give the visitor their words back so a failed turn can be retried.
      setMessages(messages);
      const message = e instanceof Error ? e.message : String(e);
      if (e instanceof ExploreError && e.code && SETUP_CODES.has(e.code) && !operatorKey) {
        forget(message);
      } else {
        setError(message);
      }
      return false;
    } finally {
      if (id === requestId.current) setPending(false);
    }
  };

  const demo = DEMOS.find((d) => d.id === demoId) ?? null;
  const startDemo = (id: string) => { reset(); setModeState('demo'); setDemoId(id); };
  /** Plays the demo's next scripted turn: the same updates a live turn returns, applied with the same rule. */
  const nextDemoTurn = () => {
    if (!demo || demoStep >= demo.turns.length) return;
    const t = demo.turns[demoStep];
    setMessages((m) => [...m, { role: 'user', content: t.user }, { role: 'assistant', content: t.reply, next: t.next }]);
    const next = applyDemoUpdates(stances, t.updates);
    setStances(next);
    if (t.writeup) setWriteup(t.writeup);
    setDemoStep(demoStep + 1);
    if (demoStep + 1 === demo.turns.length) onFinish.current(next);
  };

  /** A visitor's change to one axis. It marks the axis edited, so later AI turns leave it alone. */
  const editStance = (axis: string, patch: Partial<Pick<Stance, 'score' | 'core'>>) =>
    setStances((s) => {
      const prev: Stance = s[axis] ?? { score: 0, core: false, edited: true };
      return { ...s, [axis]: { ...prev, ...patch, edited: true } };
    });
  const clearStance = (axis: string) => setStances((s) => {
    const next = { ...s };
    delete next[axis];
    return next;
  });

  return {
    shareName, setShareName,
    finished, refining, keepRefining, canReturnToResults, backToResults, mode, setMode, operatorKey, visitorKey, keyLoaded, keyNotice, liveReady, acceptKey, forget, messages, stances, writeup, setWriteup, placement, askReset, setAskReset, pending, error,
    send, reset, proposal, dismissProposal: () => setProposal(null), applyReset, demo, demoStep, startDemo, nextDemoTurn, editStance, clearStance,
  };
}

export type ExploreSession = ReturnType<typeof useExplore>;
