import { describe, expect, it } from 'vitest';
import { getMarketProfile, MARKET_CODES } from '../../lib/marketProfiles';
import { leadMarks } from './MarketLeadRay';

describe('leadMarks', () => {
  it('lists only duties that carry a lead time, shortest first, at most five', () => {
    for (const code of MARKET_CODES) {
      const profile = getMarketProfile(code);
      const marks = leadMarks(profile);
      expect(marks.length).toBeLessThanOrEqual(5);
      expect(marks.every((o) => o.dueDays != null)).toBe(true);
      const days = marks.map((o) => o.dueDays as number);
      expect(days).toEqual([...days].sort((a, b) => a - b));
    }
  });

  it('puts the duty the facts card calls the next deadline in front', () => {
    for (const code of MARKET_CODES) {
      const profile = getMarketProfile(code);
      const [front] = leadMarks(profile);
      if (!profile.soonest) continue;
      expect(front.dueDays).toBe(profile.soonest.dueDays);
    }
  });

  it('keeps the engine order between duties with the same lead time', () => {
    const profile = getMarketProfile('DE');
    const withLead = profile.obligations.filter((o) => o.dueDays != null);
    const marks = leadMarks(profile);
    for (let i = 1; i < marks.length; i++) {
      if (marks[i].dueDays === marks[i - 1].dueDays) {
        expect(withLead.indexOf(marks[i])).toBeGreaterThan(withLead.indexOf(marks[i - 1]));
      }
    }
  });
});
