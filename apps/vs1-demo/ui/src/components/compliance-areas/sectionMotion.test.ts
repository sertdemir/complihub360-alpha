import { describe, expect, it } from 'vitest';
import { getMarketProfile, MARKET_CODES } from '../../lib/marketProfiles';
import { cadencePulses } from './MarketCalendar';
import { stripExamplePrefix } from './AreaAskBand';

describe('cadencePulses', () => {
  it('pulses as often as the cadence comes round in a year', () => {
    expect(cadencePulses('Monthly')).toHaveLength(12);
    expect(cadencePulses('Quarterly')).toHaveLength(4);
    expect(cadencePulses('Annual')).toHaveLength(1);
    expect(cadencePulses('Ongoing')).toBe('bar');
  });

  it('keeps every pulse inside the year, in order', () => {
    for (const due of ['Monthly', 'Quarterly', 'Annual', 'One-off']) {
      const xs = cadencePulses(due) as number[];
      expect(xs.every((x) => x > 0 && x < 1)).toBe(true);
      expect(xs).toEqual([...xs].sort((a, b) => a - b));
    }
  });

  it('sets each quarter on a monthly pulse, so the lanes read against each other', () => {
    const months = cadencePulses('Monthly') as number[];
    for (const q of cadencePulses('Quarterly') as number[]) {
      expect(months.some((m) => Math.abs(m - q) < 1e-9)).toBe(true);
    }
  });

  it('draws no track for a cadence it does not know, instead of guessing one', () => {
    expect(cadencePulses('Biennial')).toBeNull();
  });

  it('knows every cadence the market profiles carry', () => {
    for (const code of MARKET_CODES) {
      for (const group of getMarketProfile(code).byCadence) {
        expect(cadencePulses(group.due), `${code} · ${group.due}`).not.toBeNull();
      }
    }
  });
});

describe('stripExamplePrefix', () => {
  it('drops the short "e.g.:" lead-in of a placeholder and keeps the question', () => {
    expect(stripExamplePrefix('z. B.: Ab wann brauche ich eine USt-Registrierung in Frankreich?')).toBe(
      'Ab wann brauche ich eine USt-Registrierung in Frankreich?',
    );
    expect(stripExamplePrefix('e.g.: When do I need a VAT registration in France?')).toBe(
      'When do I need a VAT registration in France?',
    );
  });

  it('leaves a question without a lead-in as it is', () => {
    expect(stripExamplePrefix('When do I need a VAT registration?')).toBe('When do I need a VAT registration?');
  });
});
