import { describe, expect, it } from 'vitest';
import { depthOf } from './ProblemRecognition';

describe('depthOf', () => {
  it('brings exactly one statement to the focal plane', () => {
    for (let active = 0; active < 4; active++) {
      const depths = [0, 1, 2, 3].map((i) => depthOf(i, active));
      expect(depths.filter((d) => d === 0)).toHaveLength(1);
      expect(depths[active]).toBe(0);
    }
  });

  it('keeps every other statement behind it', () => {
    for (let i = 1; i < 4; i++) expect(depthOf(i, 0)).toBeLessThan(-200);
  });
});
