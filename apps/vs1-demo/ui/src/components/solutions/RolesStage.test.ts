import { describe, expect, it } from 'vitest';
import { slotOf } from './RolesStage';

describe('slotOf', () => {
  it('puts the chosen role in front and the other two behind it', () => {
    for (let active = 0; active < 3; active++) {
      const slots = [0, 1, 2].map((i) => slotOf(i, active));
      expect(slots[active]).toBe(0);
      expect([...slots].sort()).toEqual([0, 1, 2]);
    }
  });
});
