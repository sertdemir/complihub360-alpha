import { describe, expect, it, test } from 'vitest';
import { requestedServices, providerFit, relevanceOf, OPTION_TO_CODE, SERVICE_CARD, namedCountries, uncheckedAttributes, isConfirmedMatch, isFullMatch, detailCheck, missesDecisiveDetail, missedDetailCodes } from '../serviceMatch';
import { DETAIL_SPECS } from '../serviceDetails';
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

describe('isolierter Testmodus: vorbereitete Zuordnungen (Fachpruefung, 12.12.2026)', () => {
    const PREP = { prepared: true };

    it('ohne Testmodus aendert sich nichts: keine der vorbereiteten Zuordnungen greift', () => {
        const answers = {
            M01: ['email_sms_marketing'], G01: ['warehousing_fulfillment'], G06: ['storage'], G07: ['@UK'],
            J01: ['contracts_and_agreements'], J02_contracts_and_agreements: ['@UK'],
            C01: ['company_filings_and_ongoing_support'], C10: ['registered_address_or_agent_services'], C13: ['both'],
        };
        const asks = requestedServices(['marketing-seo', 'logistics-customs', 'legal-advisory', 'corporate-structure'], answers);
        expect(asks.every((a) => a.code === null)).toBe(true);
    });

    it('UK-Lager bestaetigt weder US-Fulfilment noch US-Retouren', () => {
        const answers = {
            G01: ['warehousing_fulfillment'], G06: ['storage', 'order_fulfillment', 'returns_handling'],
            G07: ['@UK'], GL_order_fulfillment: ['@US'], GL_returns_handling: ['@US'],
        };
        const asks = requestedServices(['logistics-customs'], answers, PREP);
        expect(asks.map((a) => [a.option, a.code, a.countries])).toEqual([
            ['storage', 'logistics-customs.warehousing', ['UK']],
            ['order_fulfillment', 'logistics-customs.fulfillment', ['US']],
            ['returns_handling', 'logistics-customs.returns', ['US']],
        ]);
        const per = namedCountries(['logistics-customs'], answers);
        // Der Anbieter hat Lager, Fulfilment und Retouren — aber alles nur im UK.
        const ukOnly = [row('UK', 'logistics-customs.warehousing'), row('UK', 'logistics-customs.fulfillment'), row('UK', 'logistics-customs.returns')];
        const fit = providerFit(ukOnly, ['UK'], ['logistics-customs'], asks, per);
        expect(fit.items.map((i) => [i.option, i.markets])).toEqual([['storage', ['UK']], ['order_fulfillment', []], ['returns_handling', []]]);
        expect(isConfirmedMatch(fit)).toBe(true);
        expect(isFullMatch(fit, ['UK'])).toBe(false);
        // Mit US-Freigaben fuer beide ist es vollstaendig.
        const all = [...ukOnly, row('US', 'logistics-customs.fulfillment'), row('US', 'logistics-customs.returns')];
        expect(isFullMatch(providerFit(all, ['UK'], ['logistics-customs'], asks, per), ['UK'])).toBe(true);
    });

    it('"3PL" als Oberbegriff bestaetigt keine der Leistungen', () => {
        const answers = { G01: ['warehousing_fulfillment'], G06: ['order_fulfillment'], GL_order_fulfillment: ['@US'] };
        const asks = requestedServices(['logistics-customs'], answers, PREP);
        const fit = providerFit([row('US', 'logistics-customs.3pl')], ['US'], ['logistics-customs'], asks, namedCountries(['logistics-customs'], answers));
        expect(isConfirmedMatch(fit)).toBe(false);
    });

    it('Zollabfertigung: Anmeldung und Vertretung getrennt; ohne Folgeantwort kein Code', () => {
        expect(requestedServices(['logistics-customs'], { G01: ['customs_clearance'] }, PREP).map((a) => a.code)).toEqual([null]);
        const answers = { G01: ['customs_clearance'], GX_clearance: ['customs_declarations', 'customs_representation'], GL_customs_clearance: ['@DE'] };
        const asks = requestedServices(['logistics-customs'], answers, PREP);
        expect(asks.map((a) => a.code)).toEqual(['logistics-customs.declarations', 'logistics-customs.broker']);
        const fit = providerFit([row('DE', 'logistics-customs.declarations')], ['DE'], ['logistics-customs'], asks, namedCountries(['logistics-customs'], answers));
        expect(fit.items.map((i) => i.markets)).toEqual([['DE'], []]);
        expect(isFullMatch(fit, ['DE'])).toBe(false);
    });

    it('Paket und Fracht: bestaetigt wird die gerichtete Strecke, nie das Land und nie die Gegenrichtung', () => {
        const answers = { G01: ['shipping_freight'], G04: ['parcel_courier'], G02_parcel: ['@DE>UK', '@NL>US'] };
        const asks = requestedServices(['logistics-customs'], answers, PREP);
        expect(asks).toEqual([{ area: 'logistics-customs', card: 'G04', option: 'parcel_courier', code: 'logistics-customs.parcel', route: true, routes: [{ from: 'DE', to: 'UK' }, { from: 'NL', to: 'US' }] }]);
        const rows = [row('DE', 'logistics-customs.parcel'), row('UK', 'logistics-customs.parcel')];
        // Ohne hinterlegte Strecke bestaetigt eine Laenderfreigabe nichts.
        const none = providerFit(rows, ['DE'], ['logistics-customs'], asks);
        expect(none.items[0].routes).toEqual([{ from: 'DE', to: 'UK', confirmed: false }, { from: 'NL', to: 'US', confirmed: false }]);
        expect(isConfirmedMatch(none)).toBe(false);
        // Die Gegenrichtung und eine Fracht-Strecke zaehlen nicht.
        const wrong = providerFit(rows, ['DE'], ['logistics-customs'], asks, {}, { routes: { 'logistics-customs.parcel': [{ from: 'UK', to: 'DE' }], 'logistics-customs.freight': [{ from: 'DE', to: 'UK' }] } });
        expect(isConfirmedMatch(wrong)).toBe(false);
        const one = providerFit(rows, ['DE'], ['logistics-customs'], asks, {}, { routes: { 'logistics-customs.parcel': [{ from: 'DE', to: 'UK' }] } });
        expect(one.items[0].routes).toEqual([{ from: 'DE', to: 'UK', confirmed: true }, { from: 'NL', to: 'US', confirmed: false }]);
        expect(isConfirmedMatch(one)).toBe(true);
        expect(isFullMatch(one, ['DE'])).toBe(false);
        const both = providerFit(rows, ['DE'], ['logistics-customs'], asks, {}, { routes: { 'logistics-customs.parcel': [{ from: 'DE', to: 'UK' }, { from: 'NL', to: 'US' }] } });
        expect(isFullMatch(both, ['DE'])).toBe(true);
        expect(both.cells_covered).toBe(2);
    });

    it('Paket ohne genannte Strecke bleibt ungeprueft; ohne Testmodus gibt es keinen Code', () => {
        const open = requestedServices(['logistics-customs'], { G01: ['shipping_freight'], G04: ['parcel_courier'] }, PREP);
        const fit = providerFit([row('DE', 'logistics-customs.parcel')], ['DE'], ['logistics-customs'], open, {}, { routes: { 'logistics-customs.parcel': [{ from: 'DE', to: 'UK' }] } });
        expect(isConfirmedMatch(fit)).toBe(false);
        expect(fit.unverified).toEqual([{ area: 'logistics-customs', card: 'G04', option: 'parcel_courier', route: true }]);
        expect(requestedServices(['logistics-customs'], { G01: ['shipping_freight'], G04: ['parcel_courier'], G02_parcel: ['@DE>UK'] })[0].code).toBeNull();
    });

    it('entscheidendes Detail: nachweislich unpassend ist kein Treffer, nicht geprueft bleibt offen (Vorgabe 15.12.2026)', () => {
        const specs = { 'product-compliance': [{ field: 'product_groups', card: 'R02' }, { field: 'actions', card: 'R08' }], 'data-privacy': [{ field: 'people_groups', card: 'D02' }] };
        const e = (card: string, options: string[], area = 'product-compliance') => ({ area, card, options });
        // Die einzige angefragte Handlung ist nicht hinterlegt: passt nicht.
        expect(missesDecisiveDetail({ listed: [e('R02', ['cosmetics'])], not_listed: [e('R08', ['create'])], unchecked: [] }, specs)).toBe(true);
        // Eine von zwei Handlungen ist hinterlegt: Teiltreffer, kein "passt nicht".
        expect(missesDecisiveDetail({ listed: [e('R08', ['review'])], not_listed: [e('R08', ['create'])], unchecked: [] }, specs)).toBe(false);
        // Nicht geprueft ist "nicht bestaetigt", nie "passt nicht".
        expect(missesDecisiveDetail({ listed: [], not_listed: [], unchecked: [e('R08', ['create'])] }, specs)).toBe(false);
        // Die Personengruppe ist kein entscheidendes Detail.
        expect(missesDecisiveDetail({ listed: [], not_listed: [e('D02', ['employees'], 'data-privacy')], unchecked: [] }, specs)).toBe(false);
        // Paare: ein bestaetigtes Paar von zweien haelt den Teiltreffer.
        const pair = (type: string, options: string[]) => ({ area: 'legal-advisory', card: `J03_contracts_and_agreements_${type}`, options, with: { card: 'J06', option: type } });
        expect(missesDecisiveDetail({ listed: [pair('a', ['review'])], not_listed: [pair('b', ['create'])], unchecked: [] }, {})).toBe(false);
        expect(missesDecisiveDetail({ listed: [], not_listed: [pair('b', ['create'])], unchecked: [] }, {})).toBe(true);
    });

    it('Angaben des Anbieters: hinterlegt, nicht hinterlegt, nicht geprueft', () => {
        const specs = { 'marketing-seo': [{ field: 'actions', card: 'M02' }], 'legal-advisory': [{ field: 'actions', card: 'J03' }], 'product-compliance': [{ field: 'product_groups', card: 'R02' }] };
        const attrs = [
            { area: 'marketing-seo', card: 'M02', options: ['setup_and_improvements', 'ongoing_support'] },
            { area: 'legal-advisory', card: 'J03_contracts_and_agreements', options: ['review'] },
            { area: 'product-compliance', card: 'R02', options: ['cosmetics_or_personal_care'] },
            { area: 'product-compliance', card: 'R08', options: ['review_or_update_existing_ones'] },
        ];
        // Nichts hinterlegt: alles bleibt ungeprueft.
        expect(detailCheck(attrs, specs)).toEqual({ listed: [], not_listed: [], unchecked: attrs });
        const r = detailCheck(attrs, specs, {
            'marketing-seo': { actions: ['setup_and_improvements'] },
            'legal-advisory': { actions: ['create_new_documents'] },
            'product-compliance': { product_groups: ['cosmetics_or_personal_care'] },
        });
        expect(r.listed).toEqual([
            { area: 'marketing-seo', card: 'M02', options: ['setup_and_improvements'] },
            { area: 'product-compliance', card: 'R02', options: ['cosmetics_or_personal_care'] },
        ]);
        // Vertragspruefung ist keine Vertragserstellung.
        expect(r.not_listed).toEqual([
            { area: 'marketing-seo', card: 'M02', options: ['ongoing_support'] },
            { area: 'legal-advisory', card: 'J03_contracts_and_agreements', options: ['review'] },
        ]);
        // Fuer die Handlung bei Kennzeichnung gibt es kein Anbieterfeld.
        expect(r.unchecked).toEqual([{ area: 'product-compliance', card: 'R08', options: ['review_or_update_existing_ones'] }]);
    });

    it('Paare aus Vertragsart und Handlung: nur ein einzeln hinterlegtes Paar bestaetigt', () => {
        const specs = { 'legal-advisory': [{ field: 'actions', card: 'J03' }, { field: 'document_types', card: 'J06' }, { field: 'document_actions', card: 'J06' }] };
        const ask = (type: string, options: string[]) => ({ area: 'legal-advisory', card: `J03_contracts_and_agreements_${type}`, options });
        const out = (type: string, options: string[]) => ({ ...ask(type, options), with: { card: 'J06', option: type } });
        const attrs = [
            { area: 'legal-advisory', card: 'J06', options: ['website_or_app_terms', 'customer_or_supplier'] },
            ask('website_or_app_terms', ['create_new_documents']), ask('customer_or_supplier', ['review']),
        ];
        // Wer AGB prueft und Liefervertraege erstellt, hat die beiden
        // Kreuzpaare nicht — auch wenn beide flachen Listen alles nennen.
        const flat = { actions: ['review', 'create_new_documents'], document_types: ['website_or_app_terms', 'customer_or_supplier'] };
        const crossed = detailCheck(attrs, specs, { 'legal-advisory': { ...flat, document_actions: ['website_or_app_terms:review', 'customer_or_supplier:create_new_documents'] } });
        expect(crossed.listed).toEqual([]);
        expect(crossed.not_listed).toEqual([out('website_or_app_terms', ['create_new_documents']), out('customer_or_supplier', ['review'])]);
        expect(missesDecisiveDetail(crossed, specs)).toBe(true);
        // Ohne hinterlegte Paare: nicht bestaetigt, nie "passt nicht" — die
        // flachen Listen bestaetigen kein Paar.
        const none = detailCheck(attrs, specs, { 'legal-advisory': flat });
        expect(none).toEqual({ listed: [], not_listed: [], unchecked: [out('website_or_app_terms', ['create_new_documents']), out('customer_or_supplier', ['review'])] });
        expect(missesDecisiveDetail(none, specs)).toBe(false);
        // Eines von zwei Paaren hinterlegt: Teiltreffer.
        const one = detailCheck(attrs, specs, { 'legal-advisory': { document_actions: ['customer_or_supplier:review'] } });
        expect(one.listed).toEqual([out('customer_or_supplier', ['review'])]);
        expect(one.not_listed).toEqual([out('website_or_app_terms', ['create_new_documents'])]);
        expect(missesDecisiveDetail(one, specs)).toBe(false);
        // Eine Vertragsart ohne eigene Handlungskarte prueft weiter das
        // flache Feld — nicht das Paar-Feld.
        const lone = detailCheck([{ area: 'legal-advisory', card: 'J06', options: ['other_agreements'] }], specs, { 'legal-advisory': { document_types: ['customer_or_supplier'], document_actions: ['other_agreements:review'] } });
        expect(lone.not_listed).toEqual([{ area: 'legal-advisory', card: 'J06', options: ['other_agreements'] }]);
    });

    it('Zoll: Anmeldung und Vertretung tragen ihr Land getrennt', () => {
        const base = { G01: ['customs_clearance'], GX_clearance: ['customs_declarations', 'customs_representation'] };
        const of = (answers: Record<string, string[]>) => requestedServices(['logistics-customs'], answers, PREP)
            .map((a) => [a.option, a.countries ?? null, a.country_open ?? false]);
        // Ausfuhranmeldung in DE, Vertretung bei der Einfuhr im UK.
        expect(of({ ...base, GX_declaration_direction: ['export'], GL_declarations_export: ['@DE'], GL_customs_representation: ['@UK'] }))
            .toEqual([['customs_declarations', ['DE'], false], ['customs_representation', ['UK'], false]]);
        // Ausfuhr und Einfuhr zusammen sind die Laender der Anmeldung.
        expect(of({ ...base, GL_declarations_export: ['@DE'], GL_declarations_import: ['@UK'], GL_customs_representation: ['same_countries'] }))
            .toEqual([['customs_declarations', ['DE', 'UK'], false], ['customs_representation', ['DE', 'UK'], false]]);
        // Nichts wird uebernommen: ohne eigenes Land bleibt die Vertretung offen.
        expect(of({ ...base, GL_declarations_export: ['@DE'], GL_customs_representation: ['not_sure'] }))
            .toEqual([['customs_declarations', ['DE'], false], ['customs_representation', null, true]]);
        // Keine Ableitung aus einer Versandstrecke.
        expect(of({ ...base, G02_parcel: ['@DE>UK'] })).toEqual([['customs_declarations', null, true], ['customs_representation', null, true]]);
        // Aeltere Anfrage: nur die gemeinsame Laenderfrage ist beantwortet.
        expect(of({ ...base, GL_customs_clearance: ['@DE'] })).toEqual([['customs_declarations', ['DE'], false], ['customs_representation', ['DE'], false]]);
    });

    // Befund der Fachpruefung (16.12.2026): Risk Map und PDF nannten DE fuer
    // die Ausfuhr- und UK fuer die Einfuhranmeldung, die Anbieter-Karte zeigte
    // "country still open".
    it('Zoll: das gewaehlte Land steht auch ohne Testmodus da, je Richtung', () => {
        const answers = {
            G01: ['customs_clearance'], GX_clearance: ['customs_declarations', 'customs_representation'],
            GX_declaration_direction: ['export', 'import'], GL_declarations_export: ['@DE'], GL_declarations_import: ['@UK'], GL_customs_representation: ['@UK'],
        };
        const directions = [{ direction: 'export', countries: ['DE'] }, { direction: 'import', countries: ['UK'] }];
        // Normales Konto: keine Leistung einzeln pruefbar, aber kein offenes Land.
        const normal = requestedServices(['logistics-customs'], answers);
        expect(normal).toEqual([
            { area: 'logistics-customs', card: 'GX_clearance', option: 'customs_declarations', code: null, countries: ['DE', 'UK'], directions },
            { area: 'logistics-customs', card: 'GX_clearance', option: 'customs_representation', code: null, countries: ['UK'] },
        ]);
        const fit = providerFit([row('DE', 'logistics-customs')], ['DE', 'UK'], ['logistics-customs'], normal);
        expect(fit.unverified.map((u) => [u.option, u.countries, u.country_open ?? false, u.directions ?? null]))
            .toEqual([['customs_declarations', ['DE', 'UK'], false, directions], ['customs_representation', ['UK'], false, null]]);
        expect(isConfirmedMatch(fit)).toBe(false);
        // Testmodus: geprueft wird je Land; die Richtung reist nur zur Anzeige mit.
        const asks = requestedServices(['logistics-customs'], answers, PREP);
        const onlyDe = providerFit([row('DE', 'logistics-customs.declarations')], ['DE', 'UK'], ['logistics-customs'], asks);
        const decl = onlyDe.items.find((i) => i.option === 'customs_declarations')!;
        expect(decl.markets).toEqual(['DE']);
        expect(decl.directions).toEqual(directions);
        expect(isFullMatch(onlyDe, ['DE', 'UK'])).toBe(false);
        // Ohne Folgeantwort bleibt es bei der Sammelantwort mit offenem Land.
        expect(requestedServices(['logistics-customs'], { G01: ['customs_clearance'] }))
            .toEqual([{ area: 'logistics-customs', card: 'G01', option: 'customs_clearance', code: null, country_open: true }]);
    });

    it('Zollvertretung: die eigens genannte Richtung reist mit, geprueft wird je Land', () => {
        const base = { G01: ['customs_clearance'], GX_clearance: ['customs_representation'] };
        const both = requestedServices(['logistics-customs'], { ...base, GX_representation_direction: ['export', 'import'], GL_customs_representation: ['@UK'] }, PREP);
        expect(both).toEqual([{ area: 'logistics-customs', card: 'GX_clearance', option: 'customs_representation', code: 'logistics-customs.broker', countries: ['UK'],
            directions: [{ direction: 'export', countries: ['UK'] }, { direction: 'import', countries: ['UK'] }] }]);
        // "Not sure" nennt keine Richtung; die Leistung bleibt mit ihrem Land stehen.
        const open = requestedServices(['logistics-customs'], { ...base, GX_representation_direction: ['not_sure'], GL_customs_representation: ['@UK'] });
        expect(open).toEqual([{ area: 'logistics-customs', card: 'GX_clearance', option: 'customs_representation', code: null, countries: ['UK'] }]);
        // Richtung genannt, Land offen: beides bleibt sichtbar.
        const noCountry = requestedServices(['logistics-customs'], { ...base, GX_representation_direction: ['import'] });
        expect(noCountry).toEqual([{ area: 'logistics-customs', card: 'GX_clearance', option: 'customs_representation', code: null, country_open: true, directions: [{ direction: 'import', countries: [] }] }]);
        // Die Richtung der Anmeldung wird nie auf die Vertretung uebertragen.
        const mixed = requestedServices(['logistics-customs'], { G01: ['customs_clearance'], GX_clearance: ['customs_declarations', 'customs_representation'],
            GX_declaration_direction: ['export'], GL_declarations_export: ['@DE'], GL_customs_representation: ['same_countries'] });
        expect(mixed[1]).toEqual({ area: 'logistics-customs', card: 'GX_clearance', option: 'customs_representation', code: null, countries: ['DE'] });
    });

    it('"Both": nur Registered Agent ergibt einen Teiltreffer, nie einen vollstaendigen', () => {
        const answers = {
            C01: ['company_filings_and_ongoing_support'], C10: ['registered_address_or_agent_services'], C13: ['both'],
            CL_registered_address: ['@US'], CL_registered_agent: ['@US'],
        };
        const asks = requestedServices(['corporate-structure'], answers, PREP);
        expect(asks.map((a) => a.code)).toEqual(['corporate-structure.registered-address', 'corporate-structure.registered-agent']);
        const per = namedCountries(['corporate-structure'], answers);
        const agentOnly = providerFit([row('US', 'corporate-structure.registered-agent')], ['US'], ['corporate-structure'], asks, per);
        expect(isConfirmedMatch(agentOnly)).toBe(true);
        expect(isFullMatch(agentOnly, ['US'])).toBe(false);
        const both = providerFit([row('US', 'corporate-structure.registered-agent'), row('US', 'corporate-structure.registered-address')], ['US'], ['corporate-structure'], asks, per);
        expect(isFullMatch(both, ['US'])).toBe(true);
    });

    it('eine Leistung mit offener eigener Laenderfrage wird nicht gegen ein geerbtes Land geprueft', () => {
        const answers = { C01: ['close_a_company'], C02: ['@DE'] };
        const asks = requestedServices(['corporate-structure'], answers, PREP);
        expect(asks).toEqual([{ area: 'corporate-structure', card: 'C01', option: 'close_a_company', code: 'corporate-structure.closure', country_open: true }]);
        const fit = providerFit([row('DE', 'corporate-structure.closure')], ['DE'], ['corporate-structure'], asks, namedCountries(['corporate-structure'], answers));
        expect(isConfirmedMatch(fit)).toBe(false);
        expect(fit.unverified).toEqual([{ area: 'corporate-structure', card: 'C01', option: 'close_a_company', country_open: true }]);
    });

    it('Verpackungsregistrierung bestaetigt weder WEEE noch Batterien; nur eine NEUE Registrierung zaehlt', () => {
        const base = { E06: ['register_update_or_close'], E08: ['start_or_complete_a_registration'] };
        const asks = requestedServices(['product-packaging'], { ...base, EX_registration: ['packaging', 'weee', 'batteries', 'other'] }, PREP);
        expect(asks.map((a) => a.code)).toEqual(['product-packaging.packaging', 'environment.weee', 'environment.batteries', null]);
        const fit = providerFit([row('DE', 'product-packaging.packaging')], ['DE'], ['product-packaging'], asks);
        expect(fit.items.map((i) => [i.option, i.markets])).toEqual([['packaging', ['DE']], ['weee', []], ['batteries', []]]);
        expect(isFullMatch(fit, ['DE'])).toBe(false);
        // Aendern oder Abmelden: kein Code. Ohne genannte Registrierung: kein Code.
        expect(requestedServices(['product-packaging'], { E06: ['register_update_or_close'], E08: ['update_a_registration'], EX_registration: ['packaging'] }, PREP).map((a) => a.code)).toEqual([null]);
        expect(requestedServices(['product-packaging'], base, PREP).map((a) => a.code)).toEqual([null]);
    });

    it('Umsatzsteuer: nur anstehende Erklaerungen; verspaetete und Korrekturen bleiben ungeprueft', () => {
        const asks = requestedServices(['tax-vat'], { T01: ['returns_and_ongoing_support'], T03: ['vat_gst'], T05: ['upcoming_returns', 'overdue_returns', 'correcting_past_returns'] }, PREP);
        expect(asks.map((a) => a.code)).toEqual(['tax-vat.returns', null, null]);
        // Sales Tax: keine Umsatzsteuer-Zuordnung, sondern die eigene Leistung
        // (TAX05, freigegeben im Testmodus am 22.12.2026).
        expect(requestedServices(['tax-vat'], { T01: ['returns_and_ongoing_support'], T03: ['sales_tax'], T05: ['upcoming_returns'] }, PREP).map((a) => a.code)).toEqual(['tax-vat.sales-tax']);
        expect(requestedServices(['tax-vat'], { T01: ['returns_and_ongoing_support'], T03: ['payroll_taxes'], T05: ['upcoming_returns'] }, PREP).map((a) => a.code)).toEqual([null]);
    });

    it('Datenschutz: ein Hinweis ist kein Auftragsverarbeitungsvertrag; Dokument, Handlung und Personengruppe bleiben ungeprueft', () => {
        const answers = { D01: ['policies_and_agreements'], D07: ['staff_or_recruitment_privacy_notice', 'client_or_supplier_data_agreements'], D08: ['review_existing_documents'], D02: ['employees'] };
        const asks = requestedServices(['data-privacy'], answers, PREP);
        expect(asks.map((a) => a.code)).toEqual(['data-privacy.notices', null]);
        expect(uncheckedAttributes(['data-privacy'], answers, PREP).map((u) => u.card)).toEqual(['D02', 'D07', 'D08']);
        // Ohne Testmodus steht die Handlung nicht bei den ungeprueften Angaben.
        expect(uncheckedAttributes(['data-privacy'], answers).map((u) => u.card)).toEqual(['D02', 'D07']);
    });

    it('Recht: das Thema traegt den Code mit eigenem Land, die Handlung steht getrennt', () => {
        const answers = { J01: ['contracts_and_agreements', 'notary_services_and_document_authentication'], J02_contracts_and_agreements: ['@UK'], J03_contracts_and_agreements: ['review'] };
        const asks = requestedServices(['legal-advisory'], answers, PREP);
        expect(asks).toEqual([
            { area: 'legal-advisory', card: 'J01', option: 'contracts_and_agreements', code: 'legal-advisory.contracts', countries: ['UK'] },
            { area: 'legal-advisory', card: 'J01', option: 'notary_services_and_document_authentication', code: null },
        ]);
        expect(uncheckedAttributes(['legal-advisory'], answers, PREP)).toEqual([{ area: 'legal-advisory', card: 'J03_contracts_and_agreements', options: ['review'] }]);
    });

    it('Umwelt: Sicherheitsdatenblatt und Gefahrenkennzeichnung sind zwei Leistungen', () => {
        const ask = (h07: string[]) => requestedServices(['environment'], { H03: ['safety_data_sheets_hazard_labels'], H07: h07 }, PREP);
        expect(ask(['safety_data_sheets']).map((a) => a.code)).toEqual(['environment.safety-data-sheets']);
        expect(ask(['both']).map((a) => [a.card, a.option, a.code])).toEqual([
            ['H07', 'safety_data_sheets', 'environment.safety-data-sheets'],
            ['H07', 'hazard_labels', 'environment.hazard-labels'],
        ]);
        // Ohne Antwort oder "Nicht sicher": keine Zuordnung.
        expect(ask([]).map((a) => a.code)).toEqual([null]);
        expect(ask(['not_sure']).map((a) => a.code)).toEqual([null]);
        // Nur das Datenblatt bestaetigt "Both" nicht vollstaendig.
        const fit = providerFit([row('DE', 'environment.safety-data-sheets')], ['DE'], ['environment'], ask(['both']));
        expect(isConfirmedMatch(fit)).toBe(true);
        expect(isFullMatch(fit, ['DE'])).toBe(false);
    });

    it('Umwelt: "Anderes" und "Nicht sicher" loesen keinen der drei Codes aus', () => {
        const asks = requestedServices(['environment'], { H03: ['registrations_or_notifications', 'safety_data_sheets_hazard_labels'], HX_topic: ['reach', 'other', 'not_sure'] }, PREP);
        expect(asks.map((a) => [a.option, a.code])).toEqual([['reach', 'environment.reach'], ['other', null], ['safety_data_sheets_hazard_labels', null]]);
    });
});

// ─── Freigabe der Fachpruefung 22.12.2026 (nur Testmodus) ───────────────────
describe('Zuordnungen TAX05, EPR02–05, COR04, PRD03–05, DAT04 (Fachpruefung 22.12.2026)', () => {
    const P = { prepared: true };
    const specs = DETAIL_SPECS as any;
    const codes = (areas: string[], a: Record<string, string[]>, o = P) => requestedServices(areas, a, o).map((x) => x.code);

    it('ausserhalb des Testmodus bleibt alles ohne Code', () => {
        expect(codes(['tax-vat'], { T01: ['tax_registration'], T03: ['sales_tax'] }, {})).toEqual([null]);
        expect(codes(['product-compliance'], { R01: ['testing_certification_and_approvals'] }, {})).toEqual([null]);
        expect(uncheckedAttributes(['tax-vat'], { T01: ['tax_registration'], T03: ['sales_tax'] }, {})).toEqual([]);
    });

    it('TAX05: Sales Tax ist eine Leistung; Registrierung und Meldungen stehen einzeln als Angabe', () => {
        const a = { T01: ['tax_registration', 'returns_and_ongoing_support'], T03: ['sales_tax'], T05: ['upcoming_returns'] };
        expect(codes(['tax-vat'], a)).toEqual(['tax-vat.sales-tax']);
        expect(uncheckedAttributes(['tax-vat'], a, P)).toEqual([{ area: 'tax-vat', card: 'TXA', options: ['registration', 'returns'], code: 'tax-vat.sales-tax' }]);
        // USt und Sales Tax zugleich: zwei Leistungen.
        expect(codes(['tax-vat'], { T01: ['tax_registration'], T03: ['vat_gst', 'sales_tax'] })).toEqual(['tax-vat.registrations', 'tax-vat.sales-tax']);
    });

    it('TAX05: nur Registrierung bestaetigt ist ein Teil; ohne Angabe nicht geprueft; nur Schwellen ist keine Sales-Tax-Leistung', () => {
        const attrs = uncheckedAttributes(['tax-vat'], { T01: ['tax_registration', 'returns_and_ongoing_support'], T03: ['sales_tax'], T05: ['upcoming_returns'] }, P);
        const part = detailCheck(attrs, specs, { 'tax-vat.sales-tax': { actions: ['registration'] } });
        expect(part.listed[0].options).toEqual(['registration']);
        expect(part.not_listed[0].options).toEqual(['returns']);
        expect(missedDetailCodes(part, specs).size).toBe(0);
        // Angaben zu einer ANDEREN Leistung zaehlen nicht.
        const other = detailCheck(attrs, specs, { 'tax-vat': { actions: ['registration', 'returns'] }, 'tax-vat.threshold-monitoring': { actions: ['registration', 'returns'] } });
        expect(other.unchecked).toHaveLength(1);
        // Keine der angefragten Handlungen hinterlegt: diese Leistung passt nicht.
        const none = detailCheck(uncheckedAttributes(['tax-vat'], { T01: ['tax_registration'], T03: ['sales_tax'] }, P), specs, { 'tax-vat.sales-tax': { actions: ['returns'] } });
        expect([...missedDetailCodes(none, specs)]).toEqual(['tax-vat.sales-tax']);
        expect(missesDecisiveDetail(none, specs)).toBe(false);
    });

    it('EPR: Meldungen und Anforderungen je Produktbereich; eigener Code fuer die deutsche Systembeteiligung', () => {
        const a = { E06: ['reporting_and_fees', 'check_requirements'], E09: ['upcoming_reporting', 'quote_packaging_system_participation_de', 'overdue_reporting'], EX_report_scope: ['batteries'], EX_check_scope: ['packaging'] };
        const asks = requestedServices(['product-packaging'], a, P);
        expect(asks.map((x) => x.code)).toEqual(['product-packaging.reporting', 'product-packaging.system-participation-de', 'product-packaging.requirements-check']);
        expect(asks.find((x) => x.code === 'product-packaging.system-participation-de')?.countries).toEqual(['DE']);
        const attrs = uncheckedAttributes(['product-packaging'], a, P);
        expect(attrs).toEqual([
            { area: 'product-packaging', card: 'EX_report_scope', options: ['batteries'], code: 'product-packaging.reporting' },
            { area: 'product-packaging', card: 'EX_check_scope', options: ['packaging'], code: 'product-packaging.requirements-check' },
        ]);
        // Verpackung bei den Meldungen bestaetigt keine Batterien; die Angabe
        // zur Pruefung zaehlt nur fuer die Pruefung.
        const d = detailCheck(attrs, specs, { 'product-packaging.reporting': { product_groups: ['packaging'] }, 'product-packaging.requirements-check': { product_groups: ['packaging'] } });
        expect([...missedDetailCodes(d, specs)]).toEqual(['product-packaging.reporting']);
        expect(d.listed).toEqual([{ area: 'product-packaging', card: 'EX_check_scope', options: ['packaging'], code: 'product-packaging.requirements-check' }]);
    });

    it('COR04: laufende Meldungen mit Art der Leistung; Gruendung bestaetigt sie nicht', () => {
        const a = { C01: ['company_filings_and_ongoing_support'], C10: ['ongoing_filings'], C11: ['change_provider_take_over_filings'] };
        expect(codes(['corporate-structure'], a)).toEqual(['corporate-structure.annual-filings']);
        expect(codes(['corporate-structure'], a, {})).toEqual([null]);
        expect(uncheckedAttributes(['corporate-structure'], a, P)).toEqual([{ area: 'corporate-structure', card: 'C11', options: ['change_provider_take_over_filings'], code: 'corporate-structure.annual-filings' }]);
    });

    it('PRD: Vertretung, Pruefung und Unterlagen getrennt; Produktgruppe je Leistung', () => {
        const a = { R01: ['testing_certification_and_approvals', 'product_registrations_and_compliance_documents'], R02: ['cosmetics_or_personal_care'], R06: ['arrange_or_carry_out_testing'], R07: ['create_compliance_documents', 'new_product_registrations'] };
        expect(codes(['product-compliance'], a)).toEqual(['product-compliance.testing', null, 'product-compliance.documentation']);
        const attrs = uncheckedAttributes(['product-compliance'], a, P);
        expect(attrs.filter((x) => x.card === 'R02').map((x) => x.code)).toEqual(['product-compliance.testing', 'product-compliance.documentation']);
        expect(attrs.find((x) => x.card === 'R07')?.options).toEqual(['create_compliance_documents']);
        // Pruefung von Elektronik bestaetigt keine Kosmetikunterlagen.
        const d = detailCheck(attrs, specs, {
            'product-compliance.testing': { product_groups: ['electrical_or_electronic_products'], actions: ['arrange_or_carry_out_testing'] },
            'product-compliance.documentation': { product_groups: ['cosmetics_or_personal_care'], actions: ['create_compliance_documents'] },
        });
        expect([...missedDetailCodes(d, specs)]).toEqual(['product-compliance.testing']);
        // Nur Registrierungen genannt: keine Unterlagen-Leistung.
        expect(codes(['product-compliance'], { R01: ['product_registrations_and_compliance_documents'], R07: ['new_product_registrations'] })).toEqual([null]);
        expect(codes(['product-compliance'], { R01: ['responsible_person_local_representative'] })).toEqual(['product-compliance.responsible-person']);
    });

    it('DAT04: Uebermittlung mit eigenem Zielland; fehlende Bestaetigung bleibt Teiltreffer', () => {
        const a = { D01: ['privacy_review_and_advice'], D12: ['using_data_across_countries'], D04: ['@DE'], DX_transfer: ['@US', 'not_sure'] };
        const asks = requestedServices(['data-privacy'], a, P);
        expect(asks.map((x) => x.code)).toEqual(['data-privacy.transfers']);
        // Das Zielland ist nie das Land der Unterstuetzung.
        expect(namedCountries(['data-privacy'], a)).toEqual({ 'data-privacy': ['DE'] });
        const attrs = uncheckedAttributes(['data-privacy'], a, P);
        expect(attrs).toEqual([{ area: 'data-privacy', card: 'DX_transfer', options: ['@US'], code: 'data-privacy.transfers' }]);
        const d = detailCheck(attrs, specs, { 'data-privacy.transfers': { subtopics: ['@UK'] } });
        expect(d.not_listed).toHaveLength(1);
        expect(missedDetailCodes(d, specs).size).toBe(0);
        const ok = detailCheck(attrs, specs, { 'data-privacy.transfers': { subtopics: ['@US'] } });
        expect(ok.listed).toHaveLength(1);
    });

    it('Stoff- und Personengruppen: nicht bestaetigt heisst Teiltreffer, nie "passt nicht"', () => {
        const env = detailCheck([{ area: 'environment', card: 'H01', options: ['formulated_products'] }], specs, { environment: { product_groups: ['chemicals_or_raw_materials'] } });
        expect(env.not_listed).toHaveLength(1);
        expect(missesDecisiveDetail(env, specs)).toBe(false);
        const dp = detailCheck([{ area: 'data-privacy', card: 'D02', options: ['employees_or_job_applicants'] }], specs, { 'data-privacy': { people_groups: ['website_or_app_users'] } });
        expect(missesDecisiveDetail(dp, specs)).toBe(false);
    });
});

describe('PRD04, COR04, DAT04 im Testmodus (Freigabe 23.12.2026)', () => {
    const P = { prepared: true };
    const specs = DETAIL_SPECS as any;

    it('PRD04: Pruefung und Beratung ist eine eigene Leistung, Handlung aus R11 einzeln', () => {
        const a = { R01: ['review_and_advice'], R02: ['electrical_or_electronic_products'], R11: ['understand_requirements', 'prepare_for_another_market'] };
        expect(requestedServices(['product-compliance'], a, P).map((x) => x.code)).toEqual(['product-compliance.review-advice']);
        expect(requestedServices(['product-compliance'], a, {}).map((x) => x.code)).toEqual([null]);
        const attrs = uncheckedAttributes(['product-compliance'], a, P);
        expect(attrs.find((x) => x.card === 'R11')).toEqual({ area: 'product-compliance', card: 'R11', options: ['understand_requirements', 'prepare_for_another_market'], code: 'product-compliance.review-advice' });
        const part = detailCheck(attrs, specs, { 'product-compliance.review-advice': { actions: ['understand_requirements'], product_groups: ['electrical_or_electronic_products'] } });
        expect(part.not_listed.find((x) => x.card === 'R11')?.options).toEqual(['prepare_for_another_market']);
        expect(missedDetailCodes(part, specs).size).toBe(0);
    });

    it('COR04: Meldeart und Meldeland stehen getrennt; "Not sure" bleibt offen', () => {
        const a = { C01: ['company_filings_and_ongoing_support'], C02: ['@US'], C10: ['ongoing_filings'], C11: ['start_or_add_filing_support'], CX_filing: ['annual_accounts'], CL_ongoing_filings: ['@DE'] };
        const ask = requestedServices(['corporate-structure'], a, P)[0];
        expect(ask).toMatchObject({ code: 'corporate-structure.annual-filings', countries: ['DE'] });
        // Ohne Antwort zum Meldeland: offen, nie aus dem Markt uebernommen.
        expect(requestedServices(['corporate-structure'], { ...a, CL_ongoing_filings: [] }, P)[0]).toMatchObject({ country_open: true });
        const attrs = uncheckedAttributes(['corporate-structure'], a, P);
        expect(attrs.find((x) => x.card === 'CX_filing')?.options).toEqual(['annual_accounts']);
        const wrong = detailCheck(attrs, specs, { 'corporate-structure.annual-filings': { actions: ['start_or_add_filing_support'], document_types: ['beneficial_owners'] } });
        expect([...missedDetailCodes(wrong, specs)]).toEqual(['corporate-structure.annual-filings']);
        const unsure = detailCheck(uncheckedAttributes(['corporate-structure'], { ...a, CX_filing: ['not_sure'] }, P), specs, { 'corporate-structure.annual-filings': { actions: ['start_or_add_filing_support'], document_types: ['annual_accounts'] } });
        expect(unsure.unchecked.find((x) => x.card === 'CX_filing')?.options).toEqual(['not_sure']);
    });

    it('DAT04: Land der Unterstuetzung ist eine eigene Frage, nie aus D04', () => {
        const a = { D01: ['privacy_review_and_advice'], D12: ['using_data_across_countries'], D04: ['@DE'], DX_transfer: ['@US'], DX_support: ['@ES'] };
        expect(requestedServices(['data-privacy'], a, P)[0]).toMatchObject({ code: 'data-privacy.transfers', countries: ['ES'] });
        expect(requestedServices(['data-privacy'], { ...a, DX_support: [] }, P)[0]).toMatchObject({ country_open: true });
    });
});
