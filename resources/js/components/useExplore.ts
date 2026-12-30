import { useCallback, useEffect, useRef, useState } from 'react';
import demosJson from '../../../data/explore-demos.json';
import {
  applyDemoUpdates, chatTurn, placeStances,
  type ChatMessage, type Demo, type Placement, type Stance, type Stances,
} from '../lib/explore';

export const DEMOS = demosJson as Demo[];

export type ExploreMode = 'live' | 'demo';

/**
 * The visitor's Explore session. It lives only in this tab's memory: nothing is stored, and a reload clears it.
 * Every change to the stances re-asks the server for the deterministic placement; a live chat turn returns one.
 */
export function useExplore(aiAvailable: boolean) {
  const [mode, setModeState] = useState<ExploreMode>(aiAvailable ? 'live' : 'demo');
  const [demoId, setDemoId] = useState<string | null>(null);
  const [demoStep, setDemoStep] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [stances, setStances] = useState<Stances>({});
  const [writeup, setWriteup] = useState('');
  const [suggested, setSuggested] = useState<string[]>([]);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    setMessages([]); setStances({}); setWriteup(''); setSuggested([]); setPlacement(null); setError(null); setPending(false);
    setDemoId(null); setDemoStep(0);
  }, []);

  const setMode = (m: ExploreMode) => { if (m !== mode) { reset(); setModeState(m); } };

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || pending || mode !== 'live') return false;
    const history: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(history);
    setPending(true);
    setError(null);
    const id = ++requestId.current;
    try {
      const r = await chatTurn(history, stances, writeup);
      if (id !== requestId.current) return false;
      placedKey.current = JSON.stringify(r.stances);
      setMessages([...history, { role: 'assistant', content: r.reply }]);
      setStances(r.stances);
      setWriteup(r.writeup);
      setSuggested(r.suggested_prompts);
      setPlacement(r.placement);
      return true;
    } catch (e) {
      if (id !== requestId.current) return false;
      // Give the visitor their words back so a failed turn can be retried.
      setMessages(messages);
      setError(e instanceof Error ? e.message : String(e));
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
    setMessages((m) => [...m, { role: 'user', content: t.user }, { role: 'assistant', content: t.reply }]);
    setStances((s) => applyDemoUpdates(s, t.updates));
    if (t.writeup) setWriteup(t.writeup);
    setSuggested(t.suggested_prompts);
    setDemoStep(demoStep + 1);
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
    mode, setMode, aiAvailable, messages, stances, writeup, setWriteup, suggested, placement, pending, error,
    send, reset, demo, demoStep, startDemo, nextDemoTurn, editStance, clearStance,
  };
}

export type ExploreSession = ReturnType<typeof useExplore>;
