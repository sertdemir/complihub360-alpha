import { describe, it, expect } from 'vitest';
import { EU_INTRA_DISTANCE_SALES_OSS as RULE, OSS_RULES, validateOssRule, evaluateOssRule, ossChecks, ossQuestions, dispatchFromEstablishmentOfStock, type OssRule, type OssRuleAnswers } from '../oss-rules';
import { EU_DIRECT_IMPORT_VAT_IOSS, evaluateImportRule } from '../import-rules';

// Vorgabe der Mitgruenderin (Rueckmeldung zur Prueffassung 3, 04.12.2026):
// eigener Shop, Unternehmen ausschliesslich in Deutschland ansaessig, Versand
// aus deutschem Lager an Privatkunden in Frankreich.
const base: OssRuleAnswers = {
  offering: ['physical'],
  customers: 'consumers',
  channels: ['own-site'],
  currentMarkets: ['FR'],
  plannedMarkets: [],
  shipsFrom: 'eu_stock',
  euDispatchCountries: ['DE'],
  establishment: 'one_eu',
  dispatchFromEstablishment: 'yes',
  thresholdPreviousYear: 9000,
  thresholdCurrentYear: 10000,
  optedDestination: 'no',
};
const run = (over: Partial<OssRuleAnswers>) => evaluateOssRule(RULE, { ...base, ...over });
const T = RULE.result.texts_en;

describe('the register', () => {
  it('holds the rule as a draft that passes the formal check', () => {
    expect(OSS_RULES).toContain(RULE);
    expect(RULE.review.status).toBe('draft');
    expect(validateOssRule(RULE)).toEqual([]);
  });
  it('gives the risk map nothing while the rule is a draft', () => {
    expect(ossChecks(base)).toEqual([]);
  });
  it('does not accept a release without reviewer, date and complete sources', () => {
    const released: OssRule = { ...RULE, review: { status: 'released' } };
    expect(validateOssRule(released).some((e) => e.startsWith('review'))).toBe(true);
    expect(validateOssRule(released).some((e) => e.includes('last_checked'))).toBe(true);
    expect(ossChecks(base, [released])).toEqual([]);
  });
  it('reaches the risk map once released with complete sources', () => {
    const src = { ...RULE.sources[0], last_checked: '2026-12-04' };
    const released: OssRule = { ...RULE, sources: [src], review: { status: 'released', reviewer: 'REV-TEST', reviewed_on: '2026-12-04' } };
    expect(ossChecks(base, [released])).toHaveLength(1);
  });
});

describe('acceptance cases', () => {
  it('(1) 9,000 last year and 10,000 this year, no option: VAT of the country of dispatch', () => {
    const c = run({})!;
    expect(c.countries).toEqual(['FR']);
    expect(c.taxation).toBe('origin');
    expect(c.union_oss_option).toBe(false);
    expect(c.state).toBe('likely');
    expect(c.notes).toContain(T.origin);
    expect(c.notes).not.toContain(T.union_oss);
  });

  it('(2) 10,001 this year across France and other EU markets: destination VAT from the excess, Union OSS as an option', () => {
    const c = run({ currentMarkets: ['FR', 'IT'], thresholdCurrentYear: 10001 })!;
    expect(c.countries).toEqual(['FR', 'IT']);
    expect(c.taxation).toBe('destination_from_excess');
    expect(c.union_oss_option).toBe(true);
    expect(c.notes).toContain(T.destination_from_excess);
    expect(c.notes).toContain(T.union_oss);
  });

  it('(3) over 10,000 already last year: destination VAT this year, also with low sales so far', () => {
    const c = run({ thresholdPreviousYear: 10001, thresholdCurrentYear: 500 })!;
    expect(c.taxation).toBe('destination');
    expect(c.notes).toContain(T.destination_previous_year);
    expect(c.union_oss_option).toBe(true);
  });

  it('(4) no establishment in the EU, shipping from German stock: no exception, Union OSS stays an option', () => {
    const c = run({ establishment: 'non_eu', dispatchFromEstablishment: null, thresholdPreviousYear: null, thresholdCurrentYear: null, optedDestination: null })!;
    expect(c.taxation).toBe('destination');
    expect(c.notes).toContain(T.no_eu_establishment);
    expect(c.union_oss_option).toBe(true);
    // Die Schwelle aendert hier nichts mehr: weder offen noch gefragt.
    expect(c.open).toEqual([]);
  });

  it('2027: established in Germany only, shipping from Dutch stock to France: destination VAT, not counted towards the threshold', () => {
    const c = run({ euDispatchCountries: ['NL'], dispatchFromEstablishment: dispatchFromEstablishmentOfStock('DE', ['NL']), thresholdPreviousYear: null, thresholdCurrentYear: null, optedDestination: null })!;
    expect(c.taxation).toBe('destination');
    expect(c.notes).toContain(T.dispatch_elsewhere);
    expect(T.dispatch_elsewhere).toContain('do not count towards the €10,000 threshold');
    expect(c.open).toEqual([]);
  });
});

describe('the threshold', () => {
  it('is one EU-wide total, and the text says so', () => {
    expect(RULE.threshold.net_eur).toBe(10000);
    expect(T.threshold_scope).toContain('not a threshold per destination country');
    expect(run({})!.notes).toContain(T.threshold_scope);
  });
  it('exactly 10,000 is not exceeded', () => {
    expect(run({ thresholdPreviousYear: 10000, thresholdCurrentYear: 10000 })!.taxation).toBe('origin');
  });
  it('an option for the destination country overrides it', () => {
    const c = run({ optedDestination: 'yes' })!;
    expect(c.taxation).toBe('destination');
    expect(c.notes).toContain(T.opted);
  });
});

describe('what is missing stays open, only as far as it decides', () => {
  const keys = (over: Partial<OssRuleAnswers>) => run(over)!.open.map((o) => o.key);
  it('establishment first', () => {
    expect(keys({ establishment: null })).toEqual(['establishment']);
    expect(keys({ establishment: 'not_sure' })).toEqual(['establishment']);
    expect(run({ establishment: null })!.taxation).toBeNull();
    expect(run({ establishment: null })!.union_oss_option).toBeNull();
  });
  it('then whether the goods ship from the country of establishment; stock there alone does not settle it', () => {
    expect(dispatchFromEstablishmentOfStock('DE', ['DE'])).toBe('yes');
    expect(dispatchFromEstablishmentOfStock('DE', ['NL'])).toBe('no');
    expect(dispatchFromEstablishmentOfStock('DE', ['DE', 'NL'])).toBeNull();
    expect(keys({ dispatchFromEstablishment: null })).toEqual(['dispatch_origin']);
  });
  it('then the two years, each on its own', () => {
    expect(keys({ thresholdPreviousYear: null, thresholdCurrentYear: null })).toEqual(['threshold_previous', 'threshold_current']);
    expect(keys({ thresholdPreviousYear: null, thresholdCurrentYear: 10001 })).toEqual(['threshold_previous']);
    expect(keys({ thresholdCurrentYear: 'not_sure' })).toEqual(['threshold_current']);
  });
  it('the option only when both years are under the threshold', () => {
    expect(keys({ optedDestination: null })).toEqual(['opted_destination']);
    expect(keys({ optedDestination: null, thresholdPreviousYear: 'over' })).toEqual([]);
  });
  it('asks only what is unanswered, and not again after "Not sure"', () => {
    const blank: OssRuleAnswers = { ...base, establishment: null, dispatchFromEstablishment: null, thresholdPreviousYear: null, thresholdCurrentYear: null, optedDestination: null };
    const q = (a: OssRuleAnswers) => ossQuestions(RULE, a).map((i) => i.key);
    expect(q(blank)).toEqual(['establishment']);
    expect(q({ ...blank, establishment: 'one_eu' })).toEqual(['dispatch_origin']);
    expect(q({ ...blank, establishment: 'one_eu', dispatchFromEstablishment: 'yes' })).toEqual(['threshold_previous', 'threshold_current']);
    expect(q({ ...blank, establishment: 'not_sure' })).toEqual([]);
    expect(q({ ...blank, shipsFrom: null })).toEqual(['ships_from']);
  });
});

describe('what does not trigger the rule', () => {
  it('direct shipping from outside the EU, business customers, no physical goods, marketplace only', () => {
    expect(run({ shipsFrom: 'non_eu' })).toBeNull();
    expect(run({ shipsFrom: null })).toBeNull();
    expect(run({ customers: 'businesses' })).toBeNull();
    expect(run({ offering: ['digital'] })).toBeNull();
    expect(run({ channels: ['marketplaces'] })).toBeNull();
  });
  it('a market served only from its own stock is not a distance sale', () => {
    expect(run({ currentMarkets: ['DE'] })).toBeNull();
    expect(run({ currentMarkets: ['DE', 'FR'] })!.countries).toEqual(['FR']);
  });
  it('an unclear route leaves exactly that open', () => {
    const c = run({ shipsFrom: 'not_sure' })!;
    expect(c.open).toEqual([{ key: 'ships_from', text: RULE.inputs[0].open_text_en, countries: ['FR'] }]);
    expect(c.taxation).toBeNull();
    expect(c.notes).not.toContain(T.union_oss);
  });
});

describe('next to the import rule', () => {
  it('French orders from German stock: nothing from the import rule, this path instead', () => {
    const shared = { offering: ['physical'], customers: 'consumers', channels: ['own-site'], currentMarkets: ['FR'], plannedMarkets: [], shipsFrom: null, shipsFromByMarket: { FR: 'eu_stock' as const } };
    expect(evaluateImportRule(EU_DIRECT_IMPORT_VAT_IOSS, { ...shared, exciseGoods: 'no', intrinsicValue: 100, iossUse: null, importVatDebtor: null, importPlaceDE: null })).toBeNull();
    expect(evaluateOssRule(RULE, { ...base, ...shared })).not.toBeNull();
  });
});

describe('wording', () => {
  it('names Union OSS as an option and never states a requirement', () => {
    expect(T.union_oss).toContain('is an option');
    for (const over of [{}, { thresholdCurrentYear: 10001 }, { thresholdPreviousYear: 10001 }, { establishment: 'non_eu' as const }, { dispatchFromEstablishment: 'no' as const }, { establishment: 'several_eu' as const }]) {
      const c = run(over)!;
      expect([c.title, c.explanation, ...c.notes, ...c.open.map((o) => o.text)].join(' ')).not.toMatch(/required|must |mandatory|have to/i);
    }
  });
  it('says when marketplace orders are left out', () => {
    expect(run({ channels: ['own-site', 'marketplaces'] })!.notes).toContain(T.own_shop_only);
  });
});
