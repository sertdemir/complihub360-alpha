import { describe, it, expect } from 'vitest';
import { EU_DIRECT_IMPORT_VAT_IOSS as RULE, IMPORT_RULES, validateImportRule, evaluateImportRule, importChecks, intrinsicValueEur, type ImportRule, type ImportRuleAnswers } from '../import-rules';

// Abnahmefaelle der Mitgruenderin (Beta-Feedback 03.12.2026, Abschnitt 2):
// Nicht-Verbrauchsteuerware, eigener US-Shop, Privatkunden, US-Versand.
const base: ImportRuleAnswers = {
  offering: ['physical'],
  customers: 'consumers',
  currentMarkets: [],
  plannedMarkets: ['DE'],
  shipsFrom: 'non_eu',
  exciseGoods: 'no',
  intrinsicValue: 150,
  iossUse: 'yes',
  importVatPayer: null,
};
const run = (over: Partial<ImportRuleAnswers>) => evaluateImportRule(RULE, { ...base, ...over });

describe('the register', () => {
  it('holds the rule as a draft that passes the formal check', () => {
    expect(IMPORT_RULES).toContain(RULE);
    expect(RULE.review.status).toBe('draft');
    expect(validateImportRule(RULE)).toEqual([]);
  });

  it('gives the risk map nothing while the rule is a draft', () => {
    expect(importChecks(base)).toEqual([]);
  });

  it('does not accept a release without reviewer, date and complete sources', () => {
    const released: ImportRule = { ...RULE, review: { status: 'released' } };
    const errors = validateImportRule(released);
    expect(errors.some((e) => e.startsWith('review'))).toBe(true);
    expect(errors.some((e) => e.includes('last_checked'))).toBe(true);
    expect(importChecks(base, [released])).toEqual([]);
  });

  it('rejects a text that states a requirement', () => {
    const r: ImportRule = { ...RULE, result: { ...RULE.result, title_en: 'IOSS required' } };
    expect(validateImportRule(r).some((e) => e.includes('option'))).toBe(true);
  });
});

describe('intrinsic value', () => {
  it('leaves out transport and insurance when stated separately', () => {
    expect(intrinsicValueEur({ goodsPrice: 145, transportAndInsurance: 15, statedSeparately: true })).toBe(145);
  });
  it('keeps them when they are part of the price', () => {
    expect(intrinsicValueEur({ goodsPrice: 160 })).toBe(160);
    expect(intrinsicValueEur({ goodsPrice: 145, transportAndInsurance: 15, statedSeparately: false })).toBe(160);
  });
});

describe('acceptance cases', () => {
  it('DE at 150: IOSS is an option', () => {
    const c = run({})!;
    expect(c.ioss_option).toBe(true);
    expect(c.countries).toEqual(['DE']);
    expect(c.phase).toBe('planned');
    expect(c.state).toBe('likely');
    expect(c.title).toBe('Import VAT & IOSS');
  });

  it('DE at 150.01: not under the current rule', () => {
    const c = run({ intrinsicValue: 150.01, importVatPayer: 'customer' })!;
    expect(c.ioss_option).toBe(false);
    expect(c.open).toEqual([]);
  });

  it('FR at 150: the same logic with FR as destination', () => {
    const c = run({ plannedMarkets: ['FR'] })!;
    expect(c.ioss_option).toBe(true);
    expect(c.countries).toEqual(['FR']);
    expect(c.follow_ups).toEqual([]);
  });

  it('one check for DE and FR together, not one per country', () => {
    expect(run({ plannedMarkets: ['DE', 'FR'] })!.countries).toEqual(['DE', 'FR']);
  });

  it('145 plus 15 stated separately is inside, 160 all-in is not', () => {
    expect(run({ intrinsicValue: intrinsicValueEur({ goodsPrice: 145, transportAndInsurance: 15, statedSeparately: true }) })!.ioss_option).toBe(true);
    expect(run({ intrinsicValue: intrinsicValueEur({ goodsPrice: 160 }) })!.ioss_option).toBe(false);
  });

  it('unknown value: named as open, no IOSS eligibility assumed', () => {
    const c = run({ intrinsicValue: null, iossUse: null })!;
    expect(c.state).toBe('open');
    expect(c.ioss_option).toBeNull();
    expect(c.open.map((o) => o.key)).toContain('intrinsic_value');
    expect(c.notes.join(' ')).not.toContain('is an option');
  });

  it('unknown import role without IOSS: named as open, no German follow-up assumed', () => {
    const c = run({ iossUse: 'no', importVatPayer: 'not_sure' })!;
    expect(c.state).toBe('open');
    expect(c.open.map((o) => o.key)).toEqual(['import_vat_payer']);
    expect(c.follow_ups).toEqual([]);
  });

  it('excise goods, EU stock or a destination outside the EU: nothing from this rule', () => {
    expect(run({ exciseGoods: 'yes' })).toBeNull();
    expect(run({ shipsFrom: 'eu_stock' })).toBeNull();
    expect(run({ plannedMarkets: ['US', 'CH'] })).toBeNull();
  });

  it('without IOSS and the seller pays import VAT in DE: triggers the separate German check', () => {
    const c = run({ iossUse: 'no', importVatPayer: 'seller' })!;
    expect(c.follow_ups).toEqual(['de-import-vat-place-of-supply']);
    expect(c.state).toBe('likely');
  });

  it('does not carry the German check over to France', () => {
    expect(run({ plannedMarkets: ['FR'], iossUse: 'no', importVatPayer: 'seller' })!.follow_ups).toEqual([]);
  });
});

describe('what does not trigger the rule', () => {
  it('a non-EU seat and an EU market alone', () => {
    expect(run({ shipsFrom: null })).toBeNull();
  });
  it('business customers only, or no physical goods', () => {
    expect(run({ customers: 'businesses' })).toBeNull();
    expect(run({ offering: ['digital'] })).toBeNull();
  });
});

describe('wording', () => {
  it('never says IOSS is required and never rates a local registration', () => {
    for (const over of [{}, { intrinsicValue: 200 as const, importVatPayer: 'seller' as const }, { iossUse: 'no' as const, importVatPayer: 'seller' as const }]) {
      const c = run(over)!;
      const all = [c.title, c.explanation, ...c.notes, ...c.open.map((o) => o.text)].join(' ');
      expect(all).not.toMatch(/required|must |registration/i);
    }
  });
  it('current sales make it current', () => {
    expect(run({ currentMarkets: ['DE'], plannedMarkets: ['FR'] })!.phase).toBe('current');
  });
});
