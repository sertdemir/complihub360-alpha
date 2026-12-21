import { describe, it, expect } from 'vitest';
import { vatQuestionsFor, vatChecksFor, vatRouteAsksFor, importRuleAnswersOf, ossRuleAnswersOf, genericVatRowOpenByDirectImport, VAT_ROUTE } from '../vat-checks';
import { EU_DIRECT_IMPORT_VAT_IOSS as A, DE_IMPORT_VAT_PLACE_OF_SUPPLY as B } from '../import-rules';
import { EU_INTRA_DISTANCE_SALES_OSS as C } from '../oss-rules';

// Der Frankreich-Fall der Mitgruenderin, so wie der Wizard ihn liefert: nur in
// Deutschland ansaessig, eigener Shop, Privatkunden in Frankreich, Bestand in
// Kanada und in Deutschland. Der Sitz zaehlt wie ueberall im Produkt als
// heutiger Markt; Deutschland wird nur aus deutschem Bestand beliefert.
const DE_HOME = { [`${VAT_ROUTE}@DE`]: 'eu_stock' };
const answers = (ruleInputs: Record<string, string> = {}, over: Record<string, unknown> = {}) => ({
  country: 'DE',
  markets: ['FR'],
  details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['DE'], stock: ['CA', 'DE'], ruleInputs, ...over },
});
const preview = { includeDrafts: true, today: '2026-12-04' };

describe('from wizard answers to the rules', () => {
  it('reads markets, stock and seat', () => {
    const a = importRuleAnswersOf(answers());
    expect(a.currentMarkets).toEqual(['FR', 'DE']);
    expect(a.shipsFrom).toBeNull();
    const o = ossRuleAnswersOf(answers());
    expect(o.establishment).toBe('one_eu');
    expect(o.euDispatchCountries).toEqual(['DE']);
    expect(o.dispatchFromEstablishment).toBe('yes');
  });
  it('a seat list with EU and non-EU countries does not settle the establishment', () => {
    expect(ossRuleAnswersOf(answers({}, { establishment: ['US', 'DE'] })).establishment).toBeNull();
    expect(ossRuleAnswersOf(answers({ [`${C.id}.establishment`]: 'non_eu_with_eu_fe' }, { establishment: ['US', 'DE'] })).establishment).toBe('non_eu_with_eu_fe');
  });
});

describe('questions', () => {
  it('shows nothing while the rules are drafts and the test view is off', () => {
    expect(vatQuestionsFor(answers())).toEqual([]);
    expect(vatChecksFor(answers())).toEqual([]);
  });
  it('asks the shipping route once per market, first', () => {
    const qs = vatQuestionsFor(answers(), preview);
    expect(qs.map((q) => q.id)).toEqual([`${VAT_ROUTE}@FR`, `${VAT_ROUTE}@DE`]);
    expect(qs[0].country).toBe('FR');
    expect(qs[0].draft).toBe(true);
  });
  it('then asks only what still changes the result, with the help texts', () => {
    const qs = vatQuestionsFor(answers({ ...DE_HOME, [`${VAT_ROUTE}@FR`]: 'both' }), preview);
    expect(qs.map((q) => q.id)).toEqual([`${A.id}.intrinsic_value`, `${A.id}.excise_goods`, `${C.id}.threshold_previous`, `${C.id}.threshold_current`]);
    expect(qs[0].help).toContain('not the invoice total');
    expect(qs[2].help).toContain('Goods shipped directly from outside the EU do not count');
  });
});

describe('rows for the Risk Map', () => {
  it('France by two routes gives two rows, marked as not released', () => {
    const rows = vatChecksFor(answers({
      ...DE_HOME, [`${VAT_ROUTE}@FR`]: 'both',
      [`${A.id}.intrinsic_value`]: 'up_to_150', [`${A.id}.excise_goods`]: 'no', [`${A.id}.ioss_use`]: 'not_decided',
      [`${C.id}.threshold_previous`]: 'not_over', [`${C.id}.threshold_current`]: 'over',
    }), preview);
    expect(rows.map((r) => r.rule_id)).toEqual([A.id, C.id]);
    expect(rows.every((r) => r.draft && r.countries.join() === 'FR')).toBe(true);
    expect(rows[0].notes).toContain(A.result.texts_en.ioss_option);
    expect(rows[1].notes).toContain(C.result.texts_en.destination_from_excess);
    expect(rows[1].notes).toContain(C.result.texts_en.union_oss);
  });
  it('Germany without IOSS, imported elsewhere: the follow-up is its own row', () => {
    const rows = vatChecksFor({
      country: 'US', markets: ['DE'],
      details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['US'], stock: ['US'], ruleInputs: {
        [`${VAT_ROUTE}@DE`]: 'non_eu',
        [`${A.id}.intrinsic_value`]: 'over_150', [`${A.id}.import_place`]: 'other_eu', [`${A.id}.import_vat_debtor`]: 'customer',
      } },
    }, preview);
    expect(rows.map((r) => r.key)).toEqual([A.id, `${B.id}:imported_elsewhere`]);
    expect(rows[1].countries).toEqual(['DE']);
    expect(rows[1].rule_version).toBe(B.version);
  });
});

// Nachtest der Mitgruenderin (05.12.2026, Build a6299eb9): US-Onlinehaendler,
// Direktversand aus den USA an deutsche Privatkunden, kein EU-Lager, der Kunde
// schuldet die Einfuhrumsatzsteuer, der Einfuhrort ist offen.
describe('the generic VAT row is not "likely" because of the destination alone', () => {
  const us = (over: Record<string, unknown> = {}, country = 'US', markets = ['DE']) => ({
    country, markets,
    details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['US'], stock: ['US'], ruleInputs: { [`${VAT_ROUTE}@DE`]: 'non_eu', [`${A.id}.import_vat_debtor`]: 'customer' }, ...over },
  });
  const row = { id: 'tax-vat-registration', basis: null, markets: ['DE'], state: 'likely' };
  it('opens the row for direct shipments from outside the EU, where the import rule is in effect', () => {
    expect(genericVatRowOpenByDirectImport(us(), row, preview)).toBe(true);
    // Die Hinweise der Einfuhrregel bleiben daneben stehen, der Einfuhrort offen.
    const a = vatChecksFor(us({ ruleInputs: { [`${VAT_ROUTE}@DE`]: 'non_eu', [`${A.id}.intrinsic_value`]: 'over_150', [`${A.id}.import_vat_debtor`]: 'customer' } }), preview)[0];
    expect(a.rule_id).toBe(A.id);
    expect(a.open.some((o) => o.includes('imported in Germany or in another EU country'))).toBe(true);
  });
  // Vorgabe der Mitgruenderin, 08.12.2026: Der Lagerort allein belegt den
  // Versandweg nicht. Ohne Antwort zum Weg bleibt die Zeile, wie sie ist.
  it('does not open the row from the stock location alone', () => {
    expect(genericVatRowOpenByDirectImport(us({ ruleInputs: { [`${A.id}.import_vat_debtor`]: 'customer' } }), row, preview)).toBe(false);
  });
  it('changes nothing while the import rule is a draft and the test view is off', () => {
    expect(genericVatRowOpenByDirectImport(us(), row)).toBe(false);
  });
  it('leaves every other basis for a registration alone', () => {
    expect(genericVatRowOpenByDirectImport(us(), { ...row, state: 'confirmed' }, preview)).toBe(false);
    expect(genericVatRowOpenByDirectImport(us(), { ...row, basis: 'establishment' }, preview)).toBe(false);
    expect(genericVatRowOpenByDirectImport(us({ establishment: ['US', 'DE'] }), row, preview)).toBe(false);
    expect(genericVatRowOpenByDirectImport(us({ stock: ['US', 'DE'], ruleInputs: { [`${VAT_ROUTE}@DE`]: 'non_eu' } }), row, preview)).toBe(false);
    expect(genericVatRowOpenByDirectImport(us({ stock: ['DE'] }), row, preview)).toBe(false);
    expect(genericVatRowOpenByDirectImport(us({ ruleInputs: { [`${VAT_ROUTE}@DE`]: 'eu_stock' } }), row, preview)).toBe(false);
    expect(genericVatRowOpenByDirectImport(us({ channels: ['marketplaces'] }), row, preview)).toBe(false);
    expect(genericVatRowOpenByDirectImport(us(), { ...row, id: 'tax-corporate' }, preview)).toBe(false);
  });
  it('a route that is both or not sure does not open the row', () => {
    for (const r of ['both', 'not_sure']) expect(genericVatRowOpenByDirectImport(us({ stock: ['US', 'FR'], ruleInputs: { [`${VAT_ROUTE}@DE`]: r } }), row, preview)).toBe(false);
  });
});

// Beta-Feedback EPR, 05.12.2026, Punkt B3: Sitz und heutiges Lager ausserhalb
// der EU, Deutschland als geplanter Markt mit geplantem Lager in Deutschland.
describe('a planned market: the shipping route is asked, not derived', () => {
  const planned = (ruleInputs: Record<string, string> = {}, over: Record<string, unknown> = {}) => ({
    country: 'TR',
    markets: [],
    details: { plannedMarkets: ['DE'], offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['TR'], stock: ['TR'], plannedStock: ['DE'], ruleInputs, ...over },
  });
  it('is the case it claims to be: Germany is planned, not current', () => {
    const a = importRuleAnswersOf(planned());
    expect(a.plannedMarkets).toContain('DE');
    expect(a.currentMarkets).not.toContain('DE');
    expect(a.shipsFrom).toBeNull();
  });
  it('does not assume direct shipping from today\'s stock: no import row, the route is asked', () => {
    expect(vatChecksFor(planned(), preview).filter((r) => r.rule_id === A.id)).toEqual([]);
    expect(vatQuestionsFor(planned(), preview).map((q) => q.id)).toContain(`${VAT_ROUTE}@DE`);
  });
  it('the answer decides: direct shipping brings the import row back, EU stock does not', () => {
    expect(vatChecksFor(planned({ [`${VAT_ROUTE}@DE`]: 'non_eu' }), preview).some((r) => r.rule_id === A.id)).toBe(true);
    expect(vatChecksFor(planned({ [`${VAT_ROUTE}@DE`]: 'eu_stock' }), preview).some((r) => r.rule_id === A.id)).toBe(false);
  });
  it('a planned market is asked whatever the stock says, today\'s or planned', () => {
    for (const plannedStock of [['no-other'], ['DE'], ['US']]) {
      const a = planned({}, { plannedStock });
      expect(vatChecksFor(a, preview).some((r) => r.rule_id === A.id), String(plannedStock)).toBe(false);
      expect(vatQuestionsFor(a, preview).map((q) => q.id), String(plannedStock)).toContain(`${VAT_ROUTE}@DE`);
    }
  });
  // Vorgabe der Mitgruenderin, 08.12.2026: auch ein heutiger Markt.
  it('a current market is asked as well: stock outside the EU alone brings no import row', () => {
    const now = { ...planned({}, { plannedMarkets: [] }), markets: ['DE'] };
    expect(importRuleAnswersOf(now).currentMarkets).toContain('DE');
    expect(vatChecksFor(now, preview).some((r) => r.rule_id === A.id)).toBe(false);
    expect(vatQuestionsFor(now, preview).map((q) => q.id)).toContain(`${VAT_ROUTE}@DE`);
  });
  it('stock inside the EU alone brings no OSS row either: a supplier may ship directly', () => {
    const eu = { country: 'DE', markets: ['FR'], details: { offering: ['physical'], customers: 'consumers', channels: ['own-site'], establishment: ['DE'], stock: ['DE'], ruleInputs: {} } };
    expect(vatChecksFor(eu, preview)).toEqual([]);
    expect(vatChecksFor({ ...eu, details: { ...eu.details, ruleInputs: { [`${VAT_ROUTE}@FR`]: 'non_eu' } } }, preview).map((r) => r.rule_id)).toEqual([A.id]);
  });
});

describe('the shipping route at the Risk Map row', () => {
  it('asks per market where the route is missing, and lists given answers for correction', () => {
    expect(vatRouteAsksFor(answers(), preview)).toEqual({ ask: ['FR', 'DE'], answered: [] });
    expect(vatRouteAsksFor(answers({ [`${VAT_ROUTE}@FR`]: 'both' }), preview)).toEqual({ ask: ['DE'], answered: ['FR'] });
  });
  it('"not sure" is a given answer: listed, not asked again', () => {
    expect(vatRouteAsksFor(answers({ ...DE_HOME, [`${VAT_ROUTE}@FR`]: 'not_sure' }), preview)).toEqual({ ask: [], answered: ['FR', 'DE'] });
  });
  it('asks nothing while no rule in effect reads the route', () => {
    expect(vatRouteAsksFor(answers())).toEqual({ ask: [], answered: [] });
    expect(vatRouteAsksFor(answers({}, { channels: ['marketplaces'] }), preview)).toEqual({ ask: [], answered: [] });
    expect(vatRouteAsksFor(answers({}, { customers: 'businesses' }), preview)).toEqual({ ask: [], answered: [] });
  });
  it('both routes are assessed apart: one row from each rule', () => {
    const rows = vatChecksFor(answers({ ...DE_HOME, [`${VAT_ROUTE}@FR`]: 'both' }), preview);
    expect(rows.map((r) => r.rule_id)).toEqual([A.id, C.id]);
  });
});
