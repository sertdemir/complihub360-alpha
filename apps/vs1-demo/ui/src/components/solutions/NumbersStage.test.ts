import { describe, expect, it } from 'vitest';
import { depthSlot } from './NumbersStage';

describe('depthSlot', () => {
  it('puts exactly one figure in front, whichever is active', () => {
    for (let active = 0; active < 4; active++) {
      const slots = [0, 1, 2, 3].map((i) => depthSlot(i, active, 4));
      expect(slots[active]).toBe(0);
      expect([...slots].sort()).toEqual([0, 1, 2, 3]);
    }
  });
});
