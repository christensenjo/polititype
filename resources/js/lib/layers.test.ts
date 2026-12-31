import { describe, expect, it } from 'vite-plus/test';
import { expandLegacyLayers } from './layers';

describe('expandLegacyLayers', () => {
  it('splits the old people keys into the four people layers', () => {
    expect(expandLegacyLayers(['person'])).toEqual(['us-officeholder', 'us-commentator']);
    expect(expandLegacyLayers(['intl'])).toEqual(['intl-leader', 'historical']);
  });

  it('keeps current and non-layer keys in place and lists each key once', () => {
    expect(expandLegacyLayers(['policy', 'intl', 'vocab', 'historical', 'person', 'us-officeholder']))
      .toEqual(['policy', 'intl-leader', 'historical', 'vocab', 'us-officeholder', 'us-commentator']);
  });
});
