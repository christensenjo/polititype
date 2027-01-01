import { afterEach, expect, it, vi } from 'vite-plus/test';
import { loadResult, saveResult } from './exploreResult';

afterEach(() => { vi.unstubAllGlobals(); });

it('keeps exact placement inputs and the display name in this tab until reset', () => {
  const tab = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: tab.get.bind(tab), setItem: tab.set.bind(tab), removeItem: tab.delete.bind(tab) });
  expect(loadResult()).toBeNull();
  const stance = { score: -1.5, core: true, edited: false };
  saveResult({ redist: { ...stance, quote: 'private', rationale: 'private' } }, ' Lee ');
  expect([...tab.values()].join()).not.toContain('private');
  expect(loadResult()).toEqual({ stances: { redist: stance }, name: 'Lee' });
  saveResult({}, 'Lee');
  expect(tab.size).toBe(0);
});

it('ignores corrupt or unavailable tab storage', () => {
  for (const value of ['{', 'null', '{"name":"","stances":{"redist":{"score":3,"core":true,"edited":false}}}']) {
    vi.stubGlobal('sessionStorage', { getItem: () => value });
    expect(loadResult()).toBeNull();
  }
  vi.stubGlobal('sessionStorage', undefined);
  expect(loadResult()).toBeNull();
  expect(() => saveResult({}, '')).not.toThrow();
});
