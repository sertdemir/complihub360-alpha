import { describe, it, expect } from 'vitest';
import { EU_DIRECT_IMPORT_VAT_IOSS as RULE, DE_IMPORT_VAT_PLACE_OF_SUPPLY as DE_RULE, IMPORT_RULES, IMPORT_FOLLOW_UPS, validateImportRule, validateImportFollowUp, evaluateImportRule, importChecks, importQuestions, shipsFromOfStock, destinationAloneNoLongerLikely, intrinsicValueEur, type ImportRule, type ImportFollowUpRule, type ImportRuleAnswers } from '../import-rules';

// Abnahmefaelle der Mitgruenderin (Beta-Feedback 03.12.2026, Abschnitt 2):
// Nicht-Verbrauchsteuerware, eigener US-Shop, Privatkunden, US-Versand.
const base: ImportRuleAnswers = {
  offering: ['physical'],
  customers: 'consumers',
  channels: ['own-site'],
  currentMarkets: [],
  plannedMarkets: ['DE'],
  shipsFrom: 'non_eu',
  exciseGoods: 'no',
  intrinsicValue: 150,
  iossUse: 'yes',
  importVatDebtor: null,
  importPlaceDE: 'germany',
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
    // Ein Pruefdatum fehlt: Die Freigabe scheitert auch an der unvollstaendigen Quelle.
    const released: ImportRule = { ...RULE, sources: RULE.sources.map((s, i) => (i === 0 ? { ...s, last_checked: '' } : s)), review: { status: 'released' } };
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
    const c = run({ intrinsicValue: 150.01, importVatDebtor: 'customer' })!;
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

  it('unknown import role without IOSS in DE: named as open, no German follow-up assumed', () => {
    const c = run({ iossUse: 'no', importVatDebtor: 'not_sure' })!;
    expect(c.state).toBe('open');
    expect(c.open.map((o) => o.key)).toEqual(['import_vat_debtor']);
    expect(c.follow_ups).toEqual([]);
  });

  it('EU stock or a destination outside the EU: nothing from this rule', () => {
    expect(run({ shipsFrom: 'eu_stock' })).toBeNull();
    expect(run({ plannedMarkets: ['US', 'CH'] })).toBeNull();
  });

  it('without IOSS and the seller owes import VAT in DE: triggers the separate German check', () => {
    const c = run({ iossUse: 'no', importVatDebtor: 'seller_or_agent' })!;
    expect(c.follow_ups.map((f) => f.id)).toEqual(['de-import-vat-place-of-supply']);
    expect(c.follow_ups[0].text).toBe(DE_RULE.text_en);
    expect(c.state).toBe('likely');
  });

  it('does not carry the German check over to France', () => {
    expect(run({ plannedMarkets: ['FR'], iossUse: 'no', importVatDebtor: 'seller_or_agent' })!.follow_ups).toEqual([]);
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
    for (const over of [{}, { intrinsicValue: 200 as const, importVatDebtor: 'seller_or_agent' as const }, { iossUse: 'no' as const, importVatDebtor: 'seller_or_agent' as const }, { exciseGoods: 'yes' as const }]) {
      const c = run(over)!;
      const all = [c.title, c.explanation, ...c.notes, ...c.open.map((o) => o.text), ...c.follow_ups.map((f) => f.text)].join(' ');
      expect(all).not.toMatch(/required|must |registration/i);
    }
  });
  it('current sales make it current', () => {
    expect(run({ currentMarkets: ['DE'], plannedMarkets: ['FR'] })!.phase).toBe('current');
  });
});

// Fassung 2 (Mitgruenderin 04.12.2026).
describe('version 2', () => {
  it('excise goods: the import VAT check stays, only the IOSS option goes', () => {
    const c = run({ exciseGoods: 'yes', importVatDebtor: 'customer' })!;
    expect(c).not.toBeNull();
    expect(c.ioss_option).toBe(false);
    expect(c.explanation).toContain('import VAT');
    expect(c.notes).toContain(RULE.result.texts_en.excise_no_ioss);
    expect(c.notes).not.toContain(RULE.result.texts_en.ioss_option);
    // Der Sachwert aendert hier nichts mehr: weder offen noch gefragt.
    expect(run({ exciseGoods: 'yes', intrinsicValue: null, importVatDebtor: 'customer' })!.open).toEqual([]);
  });

  it('mixed values: both cases are shown', () => {
    const c = run({ intrinsicValue: 'mixed', importVatDebtor: 'customer' })!;
    expect(c.notes).toContain(RULE.result.texts_en.ioss_option);
    expect(c.notes).toContain(RULE.result.texts_en.over_threshold);
  });

  it('says "generally" about the intermediary', () => {
    expect(RULE.result.texts_en.ioss_option).toContain('generally needs an EU-established intermediary');
  });

  it('both shipping routes: the direct branch is assessed here', () => {
    expect(run({ shipsFrom: 'both' })!.ioss_option).toBe(true);
  });

  it('the import role is only open where it changes something: Germany, without IOSS', () => {
    expect(run({ plannedMarkets: ['FR'], iossUse: 'no' })!.open).toEqual([]);
    expect(run({ iossUse: 'yes' })!.open).toEqual([]);
    expect(run({ iossUse: 'no' })!.open.map((o) => o.key)).toEqual(['import_vat_debtor']);
  });

  it('over the threshold, excise goods no longer matter', () => {
    expect(run({ intrinsicValue: 200, exciseGoods: null, importVatDebtor: 'customer' })!.open).toEqual([]);
  });

  it('the German follow-up is its own draft and reaches the risk map only when released itself', () => {
    expect(IMPORT_FOLLOW_UPS).toContain(DE_RULE);
    expect(DE_RULE.review.status).toBe('draft');
    expect(validateImportFollowUp(DE_RULE)).toEqual([]);
    const src = { ...RULE.sources[4], legal_status_as_of: '2026-12-04' };
    const main: ImportRule = { ...RULE, sources: [src], review: { status: 'released', reviewer: 'REV-TEST', reviewed_on: '2026-12-04' } };
    const answers = { ...base, iossUse: 'no' as const, importVatDebtor: 'seller_or_agent' as const };
    const withDraft = importChecks(answers, [main]);
    expect(withDraft).toHaveLength(1);
    expect(withDraft[0].follow_ups).toEqual([]);
    const fu: ImportFollowUpRule = { ...DE_RULE, sources: [src], review: main.review };
    expect(importChecks(answers, [main], [fu])[0].follow_ups).toHaveLength(1);
  });
});

// Fassung 3 (Mitgruenderin 04.12.2026, zweite Rueckmeldung).
describe('version 3: the shipping route, not the stock location', () => {
  it('US and DE stock, French orders ship from Germany only: no IOSS note for France', () => {
    expect(shipsFromOfStock(['US', 'DE'])).toBeNull();
    expect(run({ plannedMarkets: ['FR'], shipsFrom: null, shipsFromByMarket: { FR: 'eu_stock' } })).toBeNull();
  });

  it('assesses each market by its own route, current and planned alike', () => {
    const c = run({ currentMarkets: ['FR'], plannedMarkets: ['DE', 'IT'], shipsFrom: null, shipsFromByMarket: { FR: 'eu_stock', DE: 'non_eu', IT: 'non_eu' } })!;
    expect(c.countries).toEqual(['DE', 'IT']);
    // Frankreich wird schon beliefert, faellt aber nicht unter die Regel.
    expect(c.phase).toBe('planned');
  });

  it('asks once when the route is not clear', () => {
    const a: ImportRuleAnswers = { ...base, plannedMarkets: ['FR'], shipsFrom: shipsFromOfStock(['US', 'DE']) };
    expect(importQuestions(RULE, a).map((q) => q.key)).toEqual(['ships_from']);
    expect(RULE.inputs.find((i) => i.key === 'ships_from')!.scope).toBe('per_market');
  });

  it('"Not sure": exactly this point stays open, no IOSS eligibility assumed, no second question', () => {
    const a: ImportRuleAnswers = { ...base, plannedMarkets: ['FR'], shipsFrom: 'not_sure', intrinsicValue: null, exciseGoods: null, iossUse: null };
    const c = evaluateImportRule(RULE, a)!;
    expect(c.state).toBe('open');
    expect(c.ioss_option).toBeNull();
    expect(c.open).toEqual([{ key: 'ships_from', text: RULE.inputs[0].open_text_en, countries: ['FR'] }]);
    expect(c.notes.join(' ')).not.toContain('is an option');
    expect(importQuestions(RULE, a)).toEqual([]);
  });

  it('one market unsure, one confirmed: the confirmed one is assessed, the other is named', () => {
    const c = run({ plannedMarkets: ['DE', 'FR'], shipsFromByMarket: { FR: 'not_sure' } })!;
    expect(c.ioss_option).toBe(true);
    expect(c.open).toEqual([{ key: 'ships_from', text: RULE.inputs[0].open_text_en, countries: ['FR'] }]);
  });

  it('seller established in Germany, own shop, 100 from Canada to a consumer in France: IOSS is an option', () => {
    // Der Sitz ist keine Eingabe der Regel und schliesst den Direktversand nicht aus.
    const c = run({ currentMarkets: ['FR'], plannedMarkets: [], shipsFrom: shipsFromOfStock(['CA']), intrinsicValue: 100, exciseGoods: 'no', iossUse: null })!;
    expect(c.ioss_option).toBe(true);
    expect(c.notes).toContain(RULE.result.texts_en.ioss_option);
    expect(c.follow_ups).toEqual([]);
  });
});

describe('version 3: the German follow-up needs the import place and the debtor', () => {
  const de = (over: Partial<ImportRuleAnswers>) => run({ iossUse: 'no', ...over })!;

  it('a German delivery address alone does not trigger it', () => {
    const c = de({ importPlaceDE: null, importVatDebtor: 'seller_or_agent' });
    expect(c.follow_ups).toEqual([]);
    expect(c.open.map((o) => o.key)).toEqual(['import_place']);
  });

  it('imported in another EU country: not the § 3 (8) point, and the debtor no longer matters', () => {
    const c = de({ importPlaceDE: 'other_eu', importVatDebtor: null });
    expect(c.follow_ups.map((f) => f.variant)).toEqual(['imported_elsewhere']);
    expect(c.open).toEqual([]);
  });

  it('both unknown: both are open; "Not sure" is not asked again', () => {
    expect(de({ importPlaceDE: null, importVatDebtor: null }).open.map((o) => o.key)).toEqual(['import_place', 'import_vat_debtor']);
    const a: ImportRuleAnswers = { ...base, iossUse: 'no', importPlaceDE: 'not_sure', importVatDebtor: 'not_sure' };
    expect(evaluateImportRule(RULE, a)!.open.map((o) => o.key)).toEqual(['import_place', 'import_vat_debtor']);
    expect(importQuestions(RULE, a)).toEqual([]);
  });

  it('imported in Germany and the seller owes the import VAT: the follow-up appears', () => {
    const c = de({ importPlaceDE: 'germany', importVatDebtor: 'seller_or_agent' });
    expect(c.follow_ups.map((f) => f.id)).toEqual(['de-import-vat-place-of-supply']);
    expect(c.follow_ups[0].text).toContain('imported into Germany from outside the EU');
  });

  it('mixed shipments: 100 with IOSS and 180 without, debtor unknown: exactly the debtor stays open', () => {
    const c = run({ intrinsicValue: 'mixed', iossUse: 'yes', importPlaceDE: 'germany', importVatDebtor: null })!;
    expect(c.ioss_option).toBe(true);
    expect(c.open.map((o) => o.key)).toEqual(['import_vat_debtor']);
    expect(c.follow_ups).toEqual([]);
    // Ohne gemischte Werte deckt das "Yes" alle Sendungen: nichts offen.
    expect(run({ intrinsicValue: 100, iossUse: 'yes', importVatDebtor: null })!.open).toEqual([]);
  });

  it('mixed shipments, imported in Germany, seller owes: the follow-up is not hidden by "Yes" to IOSS', () => {
    expect(run({ intrinsicValue: 'mixed', iossUse: 'yes', importVatDebtor: 'seller_or_agent' })!.follow_ups).toHaveLength(1);
  });
});

describe('version 3: sources', () => {
  it('name title and edition; the reading date waits for the reviewer', () => {
    for (const s of [...RULE.sources, ...DE_RULE.sources]) {
      expect(s.title).not.toBe('');
      if (s.kind === 'statute') expect(s.legal_status_as_of || s.edition).toBeTruthy();
    }
    expect(RULE.sources[0].url).toContain('02006L0112-20250414');
    expect(RULE.sources.find((x) => x.provision.includes('2015/2446'))!.legal_status_as_of).toBe('2026-11-01');
    expect(RULE.sources.some((s) => s.provision.includes('369y'))).toBe(false);
    expect(RULE.result.texts_en.territory_note).toContain('does not check individual territories');
  });
});

// Fassung 4 (Rueckmeldung zur Prueffassung 3, 04.12.2026).
describe('version 4: own shop only', () => {
  it('marketplace-only sales and an unknown channel are not assessed', () => {
    expect(run({ channels: ['marketplaces'] })).toBeNull();
    expect(run({ channels: [] })).toBeNull();
  });
  it('own shop next to a marketplace: assessed for the own shop, and says so', () => {
    const c = run({ channels: ['own-site', 'marketplaces'] })!;
    expect(c.ioss_option).toBe(true);
    expect(c.notes).toContain(RULE.result.texts_en.own_shop_only);
    expect(run({})!.notes).not.toContain(RULE.result.texts_en.own_shop_only);
  });
});

describe('version 4: acceptance, German online seller shipping from Canada to consumers in France', () => {
  const ca = (over: Partial<ImportRuleAnswers>) => run({ currentMarkets: ['FR'], plannedMarkets: [], shipsFrom: shipsFromOfStock(['CA']), iossUse: null, ...over })!;
  it('100 and exactly 150: IOSS is an option; 150.01: it is not', () => {
    expect(ca({ intrinsicValue: 100 }).ioss_option).toBe(true);
    expect(ca({ intrinsicValue: 150 }).ioss_option).toBe(true);
    expect(ca({ intrinsicValue: 150.01 }).ioss_option).toBe(false);
  });
  it('150 plus 12 shipping stated separately is 150; one price of 162 is 162', () => {
    expect(intrinsicValueEur({ goodsPrice: 150, transportAndInsurance: 12, statedSeparately: true })).toBe(150);
    expect(ca({ intrinsicValue: intrinsicValueEur({ goodsPrice: 150, transportAndInsurance: 12, statedSeparately: true }) }).ioss_option).toBe(true);
    expect(intrinsicValueEur({ goodsPrice: 162 })).toBe(162);
    expect(ca({ intrinsicValue: intrinsicValueEur({ goodsPrice: 162 }) }).ioss_option).toBe(false);
  });
  it('French orders from German stock: no IOSS note for France', () => {
    expect(run({ currentMarkets: ['FR'], plannedMarkets: [], shipsFrom: null, shipsFromByMarket: { FR: 'eu_stock' } })).toBeNull();
  });
  it('unclear route: the result stays open', () => {
    const c = ca({ shipsFrom: 'not_sure' });
    expect(c.state).toBe('open');
    expect(c.ioss_option).toBeNull();
  });
});

describe('version 4: Germany, acceptance for the follow-up', () => {
  const us = (over: Partial<ImportRuleAnswers>) => run({ intrinsicValue: 180, iossUse: null, ...over })!;
  it('180 from the US, imported in Germany, the seller owes: the follow-up', () => {
    expect(us({ importPlaceDE: 'germany', importVatDebtor: 'seller_or_agent' }).follow_ups.map((f) => f.variant)).toEqual(['place_of_supply']);
  });
  it('same case, the customer owes: no follow-up', () => {
    const c = us({ importPlaceDE: 'germany', importVatDebtor: 'customer' });
    expect(c.follow_ups).toEqual([]);
    expect(c.open).toEqual([]);
  });
  it('imported in the Netherlands, delivery ends in Germany: not the § 3 (8) point, but its own check', () => {
    const c = us({ importPlaceDE: 'other_eu', importVatDebtor: null });
    expect(c.follow_ups.map((f) => f.variant)).toEqual(['imported_elsewhere']);
    expect(c.follow_ups[0].text).toBe(DE_RULE.imported_elsewhere.text_en);
    expect(c.follow_ups[0].text).toContain('says nothing about German VAT in general');
    expect(c.open).toEqual([]);
    // Auch wenn der Kunde die Einfuhrumsatzsteuer schuldet.
    expect(us({ importPlaceDE: 'other_eu', importVatDebtor: 'customer' }).follow_ups.map((f) => f.variant)).toEqual(['imported_elsewhere']);
  });
  it('never for France', () => {
    expect(us({ plannedMarkets: ['FR'], importPlaceDE: 'other_eu' }).follow_ups).toEqual([]);
  });
  it('names its sources: § 3 (5a) and (8), § 3c (2)', () => {
    expect(DE_RULE.sources.map((x) => x.provision)).toEqual(['§ 3 Abs. 5a und 8 UStG', '§ 3c Abs. 2 UStG']);
  });
});

describe('keeping the wizard lean', () => {
  it('reads the shipping origin from the stock answers', () => {
    expect(shipsFromOfStock(['US'])).toBe('non_eu');
    expect(shipsFromOfStock(['DE'])).toBe('eu_stock');
    // Bestand auf beiden Seiten sagt nichts ueber den Versandweg: es wird gefragt.
    expect(shipsFromOfStock(['US', 'DE'])).toBeNull();
    expect(shipsFromOfStock([])).toBeNull();
    expect(shipsFromOfStock(null)).toBeNull();
  });

  const blank: ImportRuleAnswers = { ...base, shipsFrom: null, exciseGoods: null, intrinsicValue: null, iossUse: null, importVatDebtor: null, importPlaceDE: null };
  const keys = (a: ImportRuleAnswers) => importQuestions(RULE, a).map((q) => q.key);

  it('asks for the origin only when the answers do not show it', () => {
    expect(keys(blank)).toEqual(['ships_from']);
    expect(keys({ ...blank, customers: 'businesses' })).toEqual([]);
    expect(keys({ ...blank, shipsFrom: 'eu_stock' })).toEqual([]);
  });

  it('asks only what still changes the result', () => {
    // Deutschland, ohne IOSS-Entscheidung: die Einfuhrrolle zaehlt schon.
    expect(keys({ ...blank, shipsFrom: 'non_eu' })).toEqual(['intrinsic_value', 'excise_goods', 'import_place', 'import_vat_debtor']);
    expect(keys({ ...blank, shipsFrom: 'non_eu', plannedMarkets: ['FR'] })).toEqual(['intrinsic_value', 'excise_goods']);
    expect(keys({ ...blank, shipsFrom: 'non_eu', plannedMarkets: ['FR'], intrinsicValue: 'over_150' })).toEqual([]);
    expect(keys({ ...blank, shipsFrom: 'non_eu', plannedMarkets: ['FR'], intrinsicValue: 'up_to_150', exciseGoods: 'no' })).toEqual(['ioss_use']);
    expect(keys({ ...blank, shipsFrom: 'non_eu', plannedMarkets: ['FR'], exciseGoods: 'yes' })).toEqual([]);
  });

  it('does not ask again after "Not sure"', () => {
    expect(keys({ ...blank, shipsFrom: 'non_eu', plannedMarkets: ['FR'], intrinsicValue: 'not_sure', exciseGoods: 'no' })).toEqual([]);
  });
});

describe('the general VAT row', () => {
  it('stays as it is while the rule is a draft', () => {
    expect(destinationAloneNoLongerLikely(base)).toBe(false);
  });
  it('a released rule takes its place for confirmed direct shipping only', () => {
    const src = { ...RULE.sources[4], legal_status_as_of: '2026-12-04' };
    const main: ImportRule = { ...RULE, sources: [src], review: { status: 'released', reviewer: 'REV-TEST', reviewed_on: '2026-12-04' } };
    expect(destinationAloneNoLongerLikely(base, [main])).toBe(true);
    expect(destinationAloneNoLongerLikely({ ...base, shipsFrom: 'both' }, [main])).toBe(false);
    expect(destinationAloneNoLongerLikely({ ...base, shipsFrom: 'not_sure' }, [main])).toBe(false);
  });
});

// Rueckmeldung der Mitgruenderin (04.12.2026, nach dem Frankreich-Test).
describe('intrinsic value and place of import', () => {
  it('asks for the intrinsic value per shipment, not the invoice total', () => {
    const q = RULE.inputs.find((i) => i.key === 'intrinsic_value')!;
    expect(q.question_en).toContain('intrinsic value of the goods per shipment');
    expect(q.help_en).toContain('not the invoice total');
  });
  it('leaves the IOSS option open while the intrinsic value is unknown', () => {
    for (const v of [null, 'not_sure'] as const) {
      const c = run({ intrinsicValue: v })!;
      expect(c.ioss_option).toBeNull();
      expect(c.state).toBe('open');
      expect(c.open.map((o) => o.key)).toContain('intrinsic_value');
      expect(c.notes).not.toContain(RULE.result.texts_en.ioss_option);
    }
  });
  const noIoss = { iossUse: 'no' as const };
  it('customer owes the import VAT, place of import unknown: the place stays open, nothing else', () => {
    for (const p of [null, 'not_sure'] as const) {
      const c = evaluateImportRule(RULE, { ...base, ...noIoss, importVatDebtor: 'customer', importPlaceDE: p }, [DE_RULE])!;
      expect(c.open.map((o) => o.key)).toEqual(['import_place']);
      expect(c.follow_ups).toEqual([]);
    }
  });
  it('customer owes the import VAT, imported in another EU country: the § 3c hint still appears', () => {
    const c = evaluateImportRule(RULE, { ...base, ...noIoss, importVatDebtor: 'customer', importPlaceDE: 'other_eu' }, [DE_RULE])!;
    expect(c.follow_ups.map((f) => f.variant)).toEqual(['imported_elsewhere']);
    expect(c.open).toEqual([]);
  });
  it('customer owes the import VAT, imported in Germany: no follow-up, nothing open', () => {
    const c = evaluateImportRule(RULE, { ...base, ...noIoss, importVatDebtor: 'customer', importPlaceDE: 'germany' }, [DE_RULE])!;
    expect(c.follow_ups).toEqual([]);
    expect(c.open).toEqual([]);
  });
  it('gives drafts to the test view only when asked', () => {
    expect(importChecks(base)).toEqual([]);
    expect(importChecks(base, IMPORT_RULES, IMPORT_FOLLOW_UPS, { includeDrafts: true })).toHaveLength(1);
  });
});
