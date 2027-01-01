import { describe, expect, it } from 'vite-plus/test';
import { expandLegacyLayers } from './layers';

describe('expandLegacyLayers', () => {
  it('maps old people keys to the layers that now hold their people', () => {
    expect(expandLegacyLayers(['person'])).toEqual(['us-officeholder', 'us-commentator']);
    expect(expandLegacyLayers(['intl'])).toEqual(['us-historical', 'international']);
    expect(expandLegacyLayers(['intl-leader'])).toEqual(['international']);
    expect(expandLegacyLayers(['historical'])).toEqual(['us-historical', 'international']);
  });

  it('keeps current and non-layer keys in place and lists each key once', () => {
    expect(expandLegacyLayers(['policy', 'intl', 'vocab', 'historical', 'person', 'us-officeholder']))
      .toEqual(['policy', 'us-historical', 'international', 'vocab', 'us-officeholder', 'us-commentator']);
  });
});
