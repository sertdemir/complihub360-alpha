import { describe, expect, it } from 'vitest';
import { stationTimes } from './ProblemRecognition';

describe('stationTimes', () => {
  it('lets the view rest at each station before it travels on', () => {
    for (let k = 0; k < 4; k++) {
      const { arrive, leave } = stationTimes(k);
      expect(leave - arrive).toBeGreaterThan(2.59);
      if (k > 0) expect(arrive).toBeGreaterThan(stationTimes(k - 1).leave);
    }
  });

  it('holds the last station until the journey resets', () => {
    expect(stationTimes(3).leave).toBeGreaterThan(stationTimes(3).arrive + 2.6);
    expect(stationTimes(3).leave).toBeLessThan(16);
  });
});
