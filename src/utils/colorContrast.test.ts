// Tests for choosing dark or light label text on marker colors.
import { describe, it, expect } from 'vitest';
import { isLightColor, perceivedBrightness } from './colorContrast';

describe('perceivedBrightness', () => {
  it('parses six- and three-digit hex colors', () => {
    expect(perceivedBrightness('#ffffff')).toBe(1);
    expect(perceivedBrightness('#000')).toBe(0);
  });

  it('returns null for unparsable values', () => {
    expect(perceivedBrightness('red')).toBeNull();
    expect(perceivedBrightness('#12345')).toBeNull();
  });
});

describe('isLightColor', () => {
  it('treats yellow as light and blue or red as dark', () => {
    expect(isLightColor('#eab308')).toBe(true);
    expect(isLightColor('#3b82f6')).toBe(false);
    expect(isLightColor('#ef4444')).toBe(false);
  });

  it('falls back to dark (white text) for unparsable colors', () => {
    expect(isLightColor('not-a-color')).toBe(false);
  });
});