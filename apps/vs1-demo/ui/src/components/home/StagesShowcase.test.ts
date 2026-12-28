import { describe, expect, it } from 'vitest';
import { turnAt } from './StagesShowcase';

describe('turnAt', () => {
  it('is turned away at both ends and flat across the middle', () => {
    expect(turnAt(0)).toBe(1);
    expect(turnAt(1)).toBe(1);
    for (const p of [0.32, 0.4, 0.5, 0.6, 0.68]) expect(turnAt(p)).toBe(0);
  });

  it('turns towards the reader on the way in and away on the way out', () => {
    expect(turnAt(0.1)).toBeGreaterThan(turnAt(0.2));
    expect(turnAt(0.9)).toBeGreaterThan(turnAt(0.8));
    for (let p = 0; p <= 1; p += 0.05) {
      expect(turnAt(p)).toBeGreaterThanOrEqual(0);
      expect(turnAt(p)).toBeLessThanOrEqual(1);
    }
  });
});
