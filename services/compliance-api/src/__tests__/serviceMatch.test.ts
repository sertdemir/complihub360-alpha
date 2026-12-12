import { describe, expect, it, test } from 'vitest';
import { requestedServices, providerFit, relevanceOf, OPTION_TO_CODE, SERVICE_CARD, namedCountries, uncheckedAttributes, isConfirmedMatch, isFullMatch } from '../serviceMatch';
import { SERVICE_KEYWORDS } from '../serviceCatalog';

const row = (country: string, code: string) => ({ provider_key: 'p', country_code: country, service_code: code, area_code: code.split('.')[0] });

test('jeder zugeordnete Code steht im Leistungskatalog und im Bereich seiner Karte', () => {
    const areaOfCard = Object.fromEntries(Object.entries(SERVICE_CARD).map(([area, card]) => [card, area]));
    for (const [card, map] of Object.entries(OPTION_TO_CODE)) {
        for (const code of Object.values(map)) {
            expect(code in SERVICE_KEYWORDS, `${code} fehlt im Katalog`).toBe(true);
            expect(code.split('.')[0], `${code} gehoert nicht zum Bereich von ${card}`).toBe(areaOfCard[card]);
        }
    }
});

test('genannte Leistungen: Code nur bei bestaetigter Zuordnung, "not_sure" ist keine Leistung', () => {
    // Sammelantworten wie "Register, update or close" sind nicht bestaetigt:
    // sie bleiben ohne Code, bis die konkrete Folgeantwort entscheidet.
    const asks = requestedServices(['product-packaging'], { E06: ['register_update_or_close', 'reporting_and_fees', 'not_sure'] });
    expect(asks).toEqual([
        { area: 'product-packaging', card: 'E06', option: 'register_update_or_close', code: null },
        { area: 'product-packaging', card: 'E06', option: 'reporting_and_fees', code: null },
    ]);
});

test('bestaetigt ist genau eine Zuordnung (Fachpruefung, 10.12.2026)', () => {
    expect(OPTION_TO_CODE).toEqual({ T01: { tax_registration: 'tax-vat.registrations' } });
    const asks = requestedServices(['tax-vat'], { T01: ['tax_registration', 'returns_and_ongoing_support'], T03: ['vat_gst'] });
    expect(asks.map((a) => a.code)).toEqual(['tax-vat.registrations', null]);
});

test('Antworten eines nicht gewaehlten Bereichs zaehlen nicht', () => {
    expect(requestedServices(['tax-vat'], { E06: ['authorized_representative'] })).toEqual([]);
});

test('Tax: Code nur, wenn T03 Umsatzsteuer nennt', () => {
    const vat = requestedServices(['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst', 'payroll_taxes'] });
    expect(vat[0].code).toBe('tax-vat.registrations');
    expect(requestedServices(['tax-vat'], { T01: ['tax_registration'], T03: ['business_income_tax'] })[0].code).toBe(null);
    expect(requestedServices(['tax-vat'], { T01: ['tax_registration'] })[0].code).toBe(null);
});

test('Legal hat keine Codes: jedes Thema bleibt nicht einzeln pruefbar', () => {
    const asks = requestedServices(['legal-advisory'], { J01: ['contracts_and_agreements'] });
    expect(asks.map((a) => a.code)).toEqual([null]);
});

test('unbrauchbare Antworten werfen nicht', () => {
    expect(requestedServices(['tax-vat'], null)).toEqual([]);
    expect(requestedServices(['tax-vat'], { T01: 'tax_registration' })).toEqual([]);
    expect(requestedServices(['tax-vat'], { T01: [1, null, 'tax_registration'], T03: ['vat_gst'] }).length).toEqual(1);
});

test('Passung je Leistung und Markt: eine Freigabe im Bereich ist keine Freigabe der Leistung', () => {
    // Zwei Codes von Hand: die Rechnung traegt mehrere Leistungen, auch wenn
    // heute nur eine Zuordnung bestaetigt ist.
    const asks = [
        { area: 'tax-vat', card: 'T01', option: 'tax_registration', code: 'tax-vat.registrations' },
        { area: 'tax-vat', card: 'T01', option: 'returns_and_ongoing_support', code: 'tax-vat.returns' },
    ];
    const fit = providerFit([row('DE', 'tax-vat.returns'), row('FR', 'tax-vat.registrations')], ['DE', 'FR'], ['tax-vat'], asks);
    expect(fit.markets_covered).toEqual(['DE', 'FR']);
    expect(fit.items).toEqual([
        { kind: 'service', area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: ['FR'], area_markets: [] },
        { kind: 'service', area: 'tax-vat', card: 'T01', option: 'returns_and_ongoing_support', markets: ['DE'], area_markets: [] },
    ]);
    expect(fit.cells_total).toBe(4);
    expect(fit.cells_covered).toBe(2);
    expect(relevanceOf(fit, ['DE', 'FR'], true)).toBe(0.6 * 1 + 0.4 * 0.5);
});

test('ein Anbieter nur fuer einen von zwei Maerkten ist Teilabdeckung, kein voller Treffer', () => {
    const fit = providerFit([row('GB', 'logistics-customs.warehousing')], ['GB', 'US'], ['logistics-customs'], []);
    expect(fit.markets_covered).toEqual(['GB']);
    expect(fit.items).toEqual([{ kind: 'area', area: 'logistics-customs', markets: ['GB'] }]);
    expect(relevanceOf(fit, ['GB', 'US'], true)).toBe(0.6 * 0.5 + 0.4 * 0.5);
});

test('Leistung ohne Code: weder abgedeckt noch Luecke, der Bereich zaehlt', () => {
    const asks = requestedServices(['product-packaging'], { E06: ['reporting_and_fees'] });
    const fit = providerFit([row('DE', 'product-packaging.packaging')], ['DE'], ['product-packaging'], asks);
    expect(fit.unverified).toEqual([{ area: 'product-packaging', card: 'E06', option: 'reporting_and_fees' }]);
    expect(fit.items).toEqual([{ kind: 'area', area: 'product-packaging', markets: ['DE'] }]);
});

test('ein Markt, keine genannte Leistung: die Rechnung von vorher', () => {
    const fit = providerFit([row('DE', 'tax-vat.returns')], ['DE'], ['tax-vat', 'data-privacy'], []);
    // 0.6 × Markt + 0.4 × (1 von 2 Bereichen)
    expect(relevanceOf(fit, ['DE'], true)).toBe(0.6 + 0.4 * 0.5);
});

test('Zeilen anderer Maerkte zaehlen nicht', () => {
    const fit = providerFit([row('IT', 'tax-vat.returns')], ['DE'], ['tax-vat'], []);
    expect(fit.markets_covered).toEqual([]);
    expect(fit.cells_covered).toBe(0);
    expect(relevanceOf(fit, ['DE'], true)).toBe(0);
});

test('kein bekanntes Land: kein Marktanteil, Bereich zaehlt wie bisher', () => {
    const fit = providerFit([row('DE', 'tax-vat.returns')], [], ['tax-vat'], []);
    expect(fit.markets_covered).toEqual([]);
    expect(fit.items).toEqual([{ kind: 'area', area: 'tax-vat', markets: [] }]);
    expect(relevanceOf(fit, [], true)).toBe(0.4);
    const none = providerFit([row('DE', 'tax-vat.returns')], [], [], []);
    expect(relevanceOf(none, [], true)).toBe(0.4 * 0.5);
});

test('Bereichsfreigabe ohne bestaetigte Leistung: eigener Zustand, zaehlt nicht als bestaetigt', () => {
    const asks = requestedServices(['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'] });
    const areaRow = { provider_key: 'p', country_code: 'DE', service_code: 'tax-vat', area_code: 'tax-vat' };
    const fit = providerFit([areaRow, row('FR', 'tax-vat.registrations')], ['DE', 'FR', 'NL'], ['tax-vat'], asks);
    expect(fit.items).toEqual([
        { kind: 'service', area: 'tax-vat', card: 'T01', option: 'tax_registration', markets: ['FR'], area_markets: ['DE'] },
    ]);
    expect(fit.cells_total).toBe(3);
    expect(fit.cells_covered).toBe(1);
    // Nur Bereich in DE, sonst nichts: derselbe Wert wie ohne jede Freigabe
    // der Leistung — nie ein voller Treffer.
    const onlyArea = providerFit([areaRow], ['DE'], ['tax-vat'], asks);
    expect(onlyArea.items[0]).toMatchObject({ markets: [], area_markets: ['DE'] });
    expect(relevanceOf(onlyArea, ['DE'], true)).toBe(0.6);
});

test('eine andere Leistung desselben Bereichs ist keine Bereichsfreigabe', () => {
    const asks = requestedServices(['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'] });
    const fit = providerFit([row('DE', 'tax-vat.returns')], ['DE'], ['tax-vat'], asks);
    expect(fit.items[0]).toMatchObject({ markets: [], area_markets: [] });
    expect(fit.cells_covered).toBe(0);
});

test('Freigabe fuer Leistung UND Bereich im selben Markt: bestaetigt, nicht doppelt', () => {
    const asks = requestedServices(['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'] });
    const fit = providerFit([row('DE', 'tax-vat.registrations'), { provider_key: 'p', country_code: 'DE', service_code: 'tax-vat', area_code: 'tax-vat' }], ['DE'], ['tax-vat'], asks);
    expect(fit.items[0]).toMatchObject({ markets: ['DE'], area_markets: [] });
    expect(fit.cells_covered).toBe(1);
});

// ─── Land je Leistung (Beta-Feedback 11.12.2026) ─────────────────────────────
describe('countries named for an area go before the request markets', () => {
  const answers = { T01: ['tax_registration'], T03: ['vat_gst'], T02: ['@FR'], D04: ['@US', '@DE'], J02_contracts_and_agreements: ['@NL'], J02_employment_workplace: ['@NL', '@ES'], G07: ['@GB'] };
  it('reads the countries per area', () => {
    expect(namedCountries(['tax-vat', 'data-privacy', 'legal-advisory', 'logistics-customs', 'marketing-seo'], answers)).toEqual({
      'tax-vat': ['FR'], 'data-privacy': ['US', 'DE'], 'legal-advisory': ['NL', 'ES'], 'logistics-customs': ['GB'],
    });
    expect(namedCountries(['tax-vat'], { T02: ['need_guidance_on_the_countries'] })).toEqual({});
  });
  const rows = [
    { provider_key: 'p', country_code: 'DE', area_code: 'tax-vat', service_code: 'tax-vat.registrations' },
    { provider_key: 'p', country_code: 'FR', area_code: 'tax-vat', service_code: 'tax-vat.returns' },
    { provider_key: 'p', country_code: 'US', area_code: 'data-privacy', service_code: 'data-privacy.notices' },
  ];
  const areas = ['tax-vat', 'data-privacy'];
  const asks = requestedServices(areas, answers);
  it('a registration approved in Germany does not confirm one asked for France', () => {
    const fit = providerFit(rows, ['DE'], areas, asks, namedCountries(areas, answers));
    const tax = fit.items.find((i) => i.area === 'tax-vat')!;
    expect([tax.kind, tax.asked, tax.markets, tax.area_markets]).toEqual(['service', ['FR'], [], []]);
    const privacy = fit.items.find((i) => i.area === 'data-privacy')!;
    expect([privacy.kind, privacy.asked, privacy.markets]).toEqual(['area', ['US', 'DE'], ['US']]);
    // 1 Zelle Steuer (FR) + 2 Zellen Datenschutz (US, DE); bestaetigt ist eine.
    expect([fit.cells_total, fit.cells_covered]).toEqual([3, 1]);
    // Die Maerkte der Anfrage bleiben, was sie sind.
    expect(fit.markets_covered).toEqual(['DE']);
  });
  it('without named countries nothing changes, and equal countries carry no extra field', () => {
    const plain = providerFit(rows, ['DE'], areas, asks);
    expect(plain.items.map((i) => [i.area, i.markets, i.asked])).toEqual([['tax-vat', ['DE'], undefined], ['data-privacy', [], undefined]]);
    const equal = providerFit(rows, ['DE'], ['tax-vat'], asks, { 'tax-vat': ['DE'] });
    expect(equal.items[0].asked).toBeUndefined();
  });
  it('no request market but a named country: the item is still checked', () => {
    const fit = providerFit(rows, [], ['tax-vat'], asks, { 'tax-vat': ['DE'] });
    expect([fit.items[0].asked, fit.items[0].markets]).toEqual([['DE'], ['DE']]);
  });
});

// ─── Logistik je Leistung und nicht pruefbare Angaben (12.12.2026) ───────────
describe('logistics: every service has its own country', () => {
  const answers = {
    G01: ['warehousing_fulfillment', 'customs_clearance', 'shipping_freight'],
    G06: ['storage', 'order_fulfillment', 'returns_handling'],
    G07: ['@GB'], GL_order_fulfillment: ['@US'], GL_returns_handling: ['@US'],
  };
  const asks = requestedServices(['logistics-customs'], answers);
  it('storage keeps the warehouse country; fulfilment and returns carry their own; nothing is inherited', () => {
    expect(asks.map((a) => [a.card, a.option, a.countries, a.country_open, a.route])).toEqual([
      ['G06', 'storage', ['GB'], undefined, undefined],
      ['G06', 'order_fulfillment', ['US'], undefined, undefined],
      ['G06', 'returns_handling', ['US'], undefined, undefined],
      // Kein Land genannt: offen — nicht das Lagerland, nicht die Maerkte.
      ['G01', 'customs_clearance', undefined, true, undefined],
      // Paket und Fracht: die Strecke zaehlt und ist nicht pruefbar.
      ['G01', 'shipping_freight', undefined, undefined, true],
    ]);
    expect(asks.every((a) => a.code === null)).toBe(true);
  });
  it('a provider approved only in the warehouse country is not a full match', () => {
    const rows = [{ provider_key: 'p', country_code: 'GB', area_code: 'logistics-customs', service_code: 'logistics-customs.warehousing' }];
    const fit = providerFit(rows, ['DE'], ['logistics-customs'], asks, namedCountries(['logistics-customs'], answers));
    expect([fit.items[0].kind, fit.items[0].asked, fit.items[0].markets]).toEqual(['area', ['GB', 'US'], ['GB']]);
    expect([fit.cells_total, fit.cells_covered]).toEqual([2, 1]);
    expect(fit.unverified).toHaveLength(5);
  });
  it('details providers do not record are listed, never matched', () => {
    expect(uncheckedAttributes(['data-privacy', 'product-compliance', 'tax-vat'], { D02: ['employees_or_job_applicants', 'not_sure'], D07: ['internal_privacy_policies'], R02: ['batteries', 'more_product_types'] })).toEqual([
      { area: 'data-privacy', card: 'D02', options: ['employees_or_job_applicants'] },
      { area: 'data-privacy', card: 'D07', options: ['internal_privacy_policies'] },
      { area: 'product-compliance', card: 'R02', options: ['batteries'] },
    ]);
  });
});

describe('Befund auf Beta ed410e4b (12.12.2026): Treffer, "Both", Strecke', () => {
  it('"Both" bei Registrierungsadresse und Registered Agent sind zwei Leistungen mit je eigenem Land', () => {
    const asks = requestedServices(['corporate-structure'], {
      C01: ['company_filings_and_ongoing_support'], C10: ['registered_address_or_agent_services'], C13: ['both'],
      CL_registered_address: ['@GB'],
    });
    expect(asks).toEqual([
      { area: 'corporate-structure', card: 'C13', option: 'registered_address', code: null, countries: ['GB'] },
      { area: 'corporate-structure', card: 'C13', option: 'registered_agent', code: null, country_open: true },
    ]);
  });

  it('"Not sure" bei C13 nennt keine der beiden Leistungen', () => {
    const asks = requestedServices(['corporate-structure'], {
      C01: ['company_filings_and_ongoing_support'], C10: ['registered_address_or_agent_services'], C13: ['not_sure'],
    });
    expect(asks).toEqual([{ area: 'corporate-structure', card: 'C10', option: 'registered_address_or_agent_services', code: null }]);
  });

  it('die Schliessung traegt ihr eigenes Land und uebernimmt keines', () => {
    const asks = requestedServices(['corporate-structure'], { C01: ['close_a_company'], C02: ['@DE'], CL_close_a_company: ['@FR'] });
    expect(asks).toEqual([{ area: 'corporate-structure', card: 'C01', option: 'close_a_company', code: null, countries: ['FR'] }]);
    expect(namedCountries(['corporate-structure'], { C01: ['close_a_company'], CL_close_a_company: ['@FR'] })).toEqual({ 'corporate-structure': ['FR'] });
  });

  it('Strecken sind gerichtete Paare je Leistung: kein Kreuzprodukt, Paket und Fracht getrennt', () => {
    const asks = requestedServices(['logistics-customs'], {
      G01: ['shipping_freight'], G04: ['both'],
      G02_parcel: ['@DE>UK', '@NL>US'], G02_freight: ['@UK>DE', 'not_sure'],
    });
    expect(asks).toEqual([
      { area: 'logistics-customs', card: 'G04', option: 'parcel_courier', code: null, route: true, routes: [{ from: 'DE', to: 'UK' }, { from: 'NL', to: 'US' }] },
      { area: 'logistics-customs', card: 'G04', option: 'freight', code: null, route: true, routes: [{ from: 'UK', to: 'DE' }] },
    ]);
    // DE → US und NL → UK entstehen nicht.
    const parcel = asks[0].routes!.map((r) => `${r.from}>${r.to}`);
    expect(parcel).not.toContain('DE>US');
    expect(parcel).not.toContain('NL>UK');
  });

  it('ohne genannte Versandart bleibt die Sammelantwort, ohne Strecke', () => {
    expect(requestedServices(['logistics-customs'], { G01: ['shipping_freight'], G04: ['not_sure'] }))
      .toEqual([{ area: 'logistics-customs', card: 'G01', option: 'shipping_freight', code: null, route: true }]);
    expect(requestedServices(['logistics-customs'], { G01: ['shipping_freight'], G04: ['parcel_courier'] }))
      .toEqual([{ area: 'logistics-customs', card: 'G04', option: 'parcel_courier', code: null, route: true }]);
  });

  it('ein Treffer braucht eine bestaetigte Leistung; eine Bereichsfreigabe ist keiner', () => {
    const asks = requestedServices(['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'] });
    const fit = (rows: Array<{ provider_key: string; country_code: string; area_code: string; service_code: string }>) =>
      providerFit(rows, ['DE'], ['tax-vat'], asks);
    const row = (service_code: string) => ({ provider_key: 'p', country_code: 'DE', area_code: 'tax-vat', service_code });
    expect(isConfirmedMatch(fit([row('tax-vat.registrations')]))).toBe(true);
    expect(isConfirmedMatch(fit([row('tax-vat')]))).toBe(false);
    expect(isConfirmedMatch(fit([row('tax-vat.returns')]))).toBe(false);
  });

  it('ohne konkret genannte Leistung ist niemand ein Treffer', () => {
    const fit = providerFit([{ provider_key: 'p', country_code: 'GB', area_code: 'marketing-seo', service_code: 'marketing-seo.email' }], ['GB'], ['marketing-seo'], requestedServices(['marketing-seo'], { M01: ['not_sure'] }));
    expect(isConfirmedMatch(fit)).toBe(false);
  });
});

describe('Teiltreffer (Fachpruefung, 12.12.2026)', () => {
  const asks = requestedServices(['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst'] });
  const row = (country_code: string) => ({ provider_key: 'p', country_code, area_code: 'tax-vat', service_code: 'tax-vat.registrations' });
  it('in jedem angefragten Land bestaetigt ist vollstaendig, in einem davon ein Teiltreffer', () => {
    const both = providerFit([row('DE'), row('FR')], ['DE', 'FR'], ['tax-vat'], asks);
    const one = providerFit([row('DE')], ['DE', 'FR'], ['tax-vat'], asks);
    expect([isConfirmedMatch(both), isFullMatch(both, ['DE', 'FR'])]).toEqual([true, true]);
    expect([isConfirmedMatch(one), isFullMatch(one, ['DE', 'FR'])]).toEqual([true, false]);
  });
  it('eine ungepruefte genannte Leistung verhindert den vollstaendigen Treffer', () => {
    const mixed = requestedServices(['tax-vat'], { T01: ['tax_registration', 'review_and_advice'], T03: ['vat_gst'] });
    const fit = providerFit([row('DE')], ['DE'], ['tax-vat'], mixed);
    expect([isConfirmedMatch(fit), isFullMatch(fit, ['DE'])]).toEqual([true, false]);
  });
});
