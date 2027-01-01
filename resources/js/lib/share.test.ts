import { describe, expect, it } from 'vite-plus/test';
import dimensions from '../../../data/dimensions.json';
import cases from '../../../tests/fixtures/share-codes.json';
import { cleanName, encodeShare, shareImagePath, sharePath, V1_AXES } from './share';

const stances = (scores: Record<string, number>) => Object.fromEntries(Object.entries(scores).map(([k, score]) => [k, { score }]));

describe('share codes', () => {
  it('freezes the dataset’s axes in order', () => {
    expect(V1_AXES).toEqual(dimensions.map((d) => d.key));
  });

  // Computed outside both implementations; tests/share.rs checks the same file.
  it.each(cases)('match the reference: $name', ({ scores, code }) => {
    expect(encodeShare(stances(scores as unknown as Record<string, number>))).toBe(code);
  });

  it('do not exist for a profile with no scores', () => {
    expect(encodeShare({})).toBeNull();
  });
});

describe('share link names', () => {
  it('are trimmed, stripped of control characters and cut by character', () => {
    expect(cleanName('  Sam\u0000\n Lee\u007f ')).toBe('Sam Lee');
    expect(cleanName('\u{1F642}'.repeat(41))).toBe('\u{1F642}'.repeat(40));
    expect(cleanName(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39));
  });

  it('join the link only when there is one', () => {
    expect(sharePath('v1-AAAAAAAAAAAB', null)).toBe('/r/v1-AAAAAAAAAAAB');
    expect(sharePath('v1-AAAAAAAAAAAB', 'A & B')).toBe('/r/v1-AAAAAAAAAAAB?name=A%20%26%20B');
    expect(shareImagePath('v1-AAAAAAAAAAAB', null)).toBe('/r/v1-AAAAAAAAAAAB/og.png');
    expect(shareImagePath('v1-AAAAAAAAAAAB', 'A & B')).toBe('/r/v1-AAAAAAAAAAAB/og.png?name=A%20%26%20B');
  });
});
