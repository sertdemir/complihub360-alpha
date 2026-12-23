// ─── Passung je Leistung und Markt (Wizard Build 2) ──────────────────────────
//
// Bis 10.12.2026 rechnete die Suche auf Ebene des Bereichs und des ersten
// Markts: ein Anbieter mit einer Freigabe fuer "VAT returns" in Deutschland
// galt als Treffer fuer "Tax" insgesamt, auch wenn der Nutzer eine
// Registrierung in Frankreich angefragt hatte (Befund der Fachpruefung auf
// Beta ff8964b6). Hier wird je angefragter Leistung und je geprueftem Markt
// gefragt: Gibt es dafuer eine freigegebene Zeile in
// `matchable_provider_services`?
//
// Drei Zustaende, nie zwei:
//   - abgedeckt:      freigegebene Zeile fuer genau diesen Code in diesem Markt
//   - nicht abgedeckt: keine solche Zeile
//   - nicht einzeln pruefbar: fuer die Antwort gibt es (noch) keinen
//     Leistungscode. Sie zaehlt dann weder als abgedeckt noch als Luecke, und
//     die Oberflaeche sagt das dazu. Eine Laenderfreigabe allein ist nie eine
//     bestaetigte Leistung (Vorgabe der Fachpruefung, 10.12.2026).
//
// Dazu ein vierter Fall je Zelle (Befund auf Staging 30bc279d): der Anbieter
// ist in dem Markt fuer den BEREICH freigegeben (Zeile mit dem Code des
// Bereichs), aber nicht fuer die einzelne Leistung. Das ist weder ein Haken
// noch eine Luecke: "fuer den Bereich freigegeben, Leistung nicht einzeln
// bestaetigt". In die Zahl geht eine solche Zelle NICHT als bestaetigt ein
// (Vorgabe der Fachpruefung, 10.12.2026): der Wert misst den bestaetigten
// Anteil des Angefragten. Dass es keine bestaetigte Luecke ist, sagt die
// Oberflaeche. Eine Freigabe fuer eine ANDERE Leistung desselben Bereichs
// zaehlt dafuer nicht.
//
// ZUORDNUNG ANTWORT → CODE: nur von der Fachpruefung bestaetigte Eintraege.
// Die Datei ist die einzige Stelle dieser Zuordnung.

export interface ServiceAsk {
  /** Bereich (Slug des Wizards, zugleich `area_code` der View). */
  area: string;
  /** Karte der Question Bank, deren Antwort die Leistung nennt. */
  card: string;
  /** Die gewaehlte Antwort. */
  option: string;
  /** Leistungscode aus `service_categories`; null = nicht einzeln pruefbar. */
  code: string | null;
  /** Logistik: die fuer GENAU diese Leistung genannten Laender. */
  countries?: string[];
  /** Logistik: die Leistung hat eine eigene Laenderfrage, und sie ist offen. */
  country_open?: true;
  /** Paket und Fracht: es zaehlt die Strecke, und Anbieter hinterlegen
   *  Herkunft und Ziel nicht — nie als bestaetigt anzeigen. */
  route?: true;
  /** Die genannten gerichteten Strecken dieser Leistung (G02). */
  routes?: Array<{ from: string; to: string }>;
  /** Zollanmeldung: die Laender je genannter Richtung. Nur zur Anzeige —
   *  Anbieter hinterlegen die Leistung je Land, nicht je Richtung; eine
   *  Freigabe im Land bestaetigt deshalb keine Richtung. */
  directions?: Array<{ direction: 'export' | 'import'; countries: string[] }>;
}

/** Logistik (Vorgabe der Fachpruefung, 12.12.2026): jede Leistung hat ihr
 *  eigenes Land. G07 ist das Lagerland; jede weitere Leistung fragt ueber
 *  `GL_<antwort>`. Nichts wird vom Lagerland oder von den Maerkten uebernommen. */
const LOGISTICS_COUNTRY_CARD = (card: string, option: string): string | null => {
  if (card === 'G01' && option === 'shipping_freight') return null;
  if ((card === 'G01' && option === 'warehousing_fulfillment') || (card === 'G06' && option === 'storage')) return 'G07';
  return `GL_${option}`;
};

/** Je Bereich die Karte, die nach der gewuenschten Leistung fragt. */
export const SERVICE_CARD: Record<string, string> = {
  'tax-vat': 'T01',
  'product-packaging': 'E06',
  'data-privacy': 'D01',
  'marketing-seo': 'M01',
  'corporate-structure': 'C01',
  'product-compliance': 'R01',
  'logistics-customs': 'G01',
  'legal-advisory': 'J01',
  'environment': 'H03',
};

/** Antworten, die keine Leistung nennen. */
const NO_SERVICE = new Set(['not_sure']);

// Stand 10.12.2026 (Rueckmeldung der Fachpruefung): bestaetigt ist genau
// EINE Zuordnung. Alle anderen Antworten bleiben ohne Code und erscheinen als
// "nicht einzeln geprueft" — bei Sammelantworten entscheidet erst die konkrete
// Folgeantwort (eine neue Verpackungsregistrierung ist keine Aenderung oder
// Schliessung, eine Produktmeldung kein Rueckruf, eine Ursprungsfrage keine
// Zolltarifklassifizierung). Neue Eintraege nur nach Bestaetigung.
export const OPTION_TO_CODE: Record<string, Record<string, string>> = {
  T01: {
    // Nur wenn T03 ausdruecklich VAT/GST nennt (siehe taxIsVat).
    tax_registration: 'tax-vat.registrations',
  },
};

/** Isolierter Testmodus (Vorgabe der Fachpruefung, 12.12.2026): die neuen
 *  Codes und Zuordnungen gelten NICHT fuer normale Anfragen. `prepared` setzt
 *  allein die Suche eines gekennzeichneten Testkontos in einem Test-Build
 *  (MATCH_TEST_MODE=1); sie liest dann auch nur fiktive Anbieter. */
export interface MatchOptions { prepared?: boolean }

type Answers = Record<string, unknown> | null | undefined;

const optionsOf = (answers: Answers, card: string): string[] => {
  const v = answers && typeof answers === 'object' ? (answers as Record<string, unknown>)[card] : undefined;
  return Array.isArray(v) ? v.filter((o): o is string => typeof o === 'string') : [];
};

/** Die Codes des Bereichs Tax sind Umsatzsteuer-Leistungen. Nennt T03 eine
 *  andere Steuerart und keine Umsatzsteuer, passt keiner davon. Ohne Antwort
 *  auf T03 bleibt die Steuerart offen — auch dann kein Code. */
const taxIsVat = (answers: Answers) => optionsOf(answers, 'T03').includes('vat_gst');

/** Gerichtete Strecken einer Streckenfrage (`@DE>UK`): Paare, nie zwei Listen. */
const routesOf = (answers: Answers, card: string): Array<{ from: string; to: string }> =>
  optionsOf(answers, card).filter((o) => /^@[A-Z]{2}>[A-Z]{2}$/.test(o)).map((o) => ({ from: o.slice(1, 3), to: o.slice(4, 6) }));

const countriesOf = (answers: Answers, card: string): string[] =>
  optionsOf(answers, card).filter((o) => /^@[A-Z]{2}$/.test(o)).map((o) => o.slice(1));

// ─── Vorbereitete Zuordnungen — NUR im isolierten Testmodus ─────────────────
//
// Nicht freigegeben. Jede Zeile folgt der Durchsicht der Fachpruefung vom
// 12.12.2026: es zaehlt die konkrete Folgeantwort, nie die Sammelantwort.
// Was dort als unsicher steht oder eine weitere Frage braucht, hat hier
// keinen Code und bleibt "nicht einzeln geprueft".
const PREPARED_SIMPLE: Record<string, Record<string, string>> = {
  'data-privacy': { data_breach_or_suspected_incident: 'data-privacy.breach-support' },
  'marketing-seo': {
    cookies_and_tracking: 'marketing-seo.cookies',
    email_sms_marketing: 'marketing-seo.email-sms',
    advertising_and_product_claims: 'marketing-seo.advertising-claims',
    consent_and_opt_out_processes: 'marketing-seo.consent',
  },
  'product-compliance': { labels_warnings_and_instructions: 'product-compliance.labeling' },
};
const PREPARED_LEGAL: Record<string, string> = {
  trademarks_and_intellectual_property: 'legal-advisory.intellectual-property',
  contracts_and_agreements: 'legal-advisory.contracts',
  employment_workplace: 'legal-advisory.employment',
  business_disputes_or_claims: 'legal-advisory.disputes',
  company_transactions_or_ownership: 'legal-advisory.transactions',
  commercial_property_or_leases: 'legal-advisory.commercial-property',
  regulatory_advice_or_authority_notices: 'legal-advisory.regulatory',
};
const PREPARED_COMPANY: Record<string, string> = {
  new_company_formation: 'corporate-structure.formation',
  register_an_existing_company_in: 'corporate-structure.qualification',
  close_a_company: 'corporate-structure.closure',
  registered_address: 'corporate-structure.registered-address',
  registered_agent: 'corporate-structure.registered-agent',
};
const PREPARED_LOGISTICS: Record<string, string> = {
  storage: 'logistics-customs.warehousing',
  order_fulfillment: 'logistics-customs.fulfillment',
  returns_handling: 'logistics-customs.returns',
};
/** Paket und Fracht sind nicht austauschbar; bestaetigt wird die STRECKE. */
const PREPARED_SHIPPING: Record<string, string> = {
  parcel_courier: 'logistics-customs.parcel',
  freight: 'logistics-customs.freight',
};
const PREPARED_CLEARANCE: Record<string, string> = {
  customs_declarations: 'logistics-customs.declarations',
  customs_representation: 'logistics-customs.broker',
};
const PREPARED_REGISTRATION: Record<string, string> = {
  packaging: 'product-packaging.packaging',
  weee: 'environment.weee',
  batteries: 'environment.batteries',
};
const PREPARED_ENV_TOPIC: Record<string, string> = {
  weee: 'environment.weee',
  batteries: 'environment.batteries',
  reach: 'environment.reach',
};

/** Sales Tax nennt T03 ausdruecklich; die anderen Steuerarten bleiben ohne Code. */
const taxIsSales = (answers: Answers) => optionsOf(answers, 'T03').includes('sales_tax');
const SALES_TAX_ASK: ServiceAsk = { area: 'tax-vat', card: 'T03', option: 'sales_tax', code: 'tax-vat.sales-tax' };
/** PRD03/04 (Fachpruefung 22.12.2026). */
const PREPARED_PRODUCT: Record<string, string> = {
  responsible_person_local_representative: 'product-compliance.responsible-person',
  testing_certification_and_approvals: 'product-compliance.testing',
  // PRD04 (Freigabe Fachpruefung + Aktamir, 23.12.2026): Pruefung und Beratung
  // ist eine eigene Leistung; die Handlung (R11) bestaetigt der Anbieter einzeln.
  review_and_advice: 'product-compliance.review-advice',
};
const PRODUCT_REGISTRATION_OPTIONS = new Set(['new_product_registrations', 'update_or_renew_registrations']);

/** Die Leistung hat ihre eigene Laenderfrage: genannt oder offen, nie geerbt. */
const ownCountry = (answers: Answers, card: string): Pick<ServiceAsk, 'countries' | 'country_open'> => {
  const countries = countriesOf(answers, card);
  return countries.length ? { countries } : { country_open: true as const };
};
/** Land je Zollleistung (Fachpruefung, 15.12.2026): Anmeldung und Vertretung
 *  tragen ihr Land getrennt; bei der Anmeldung zaehlen die Laender fuer
 *  Ausfuhr und Einfuhr. "Gleiche Laender" bei der Vertretung meint die der
 *  Anmeldung. Nichts kommt aus einer Versandstrecke. Aeltere Anfragen kennen
 *  nur die gemeinsame Laenderfrage — sie gilt, solange die neue fehlt. */
const DECLARATION_COUNTRY_CARDS = ['GL_declarations_export', 'GL_declarations_import', 'GL_customs_declarations'];
function clearanceCountry(answers: Answers, kind: string): Pick<ServiceAsk, 'countries' | 'country_open' | 'directions'> {
  const of = (cards: string[]) => [...new Set(cards.flatMap((c) => countriesOf(answers, c)))];
  const has = (cards: string[]) => cards.some((c) => optionsOf(answers, c).length > 0);
  const declarations = of(DECLARATION_COUNTRY_CARDS);
  const own = kind === 'customs_declarations' ? DECLARATION_COUNTRY_CARDS : ['GL_customs_representation'];
  let countries = kind === 'customs_representation' && optionsOf(answers, 'GL_customs_representation').includes('same_countries') ? declarations : of(own);
  if (!countries.length && !has(own)) countries = countriesOf(answers, 'GL_customs_clearance');
  const directions = kind === 'customs_declarations'
    ? (['export', 'import'] as const).map((direction) => ({ direction, countries: countriesOf(answers, `GL_declarations_${direction}`) })).filter((d) => d.countries.length > 0)
    // Vertretung: die Richtung ist eigens gefragt (GX_representation_direction)
    // und traegt die Laender der Vertretung. Nur zur Anzeige, wie oben.
    : optionsOf(answers, 'GX_representation_direction').filter((o): o is 'export' | 'import' => o === 'export' || o === 'import').map((direction) => ({ direction, countries }));
  return { ...(countries.length ? { countries } : { country_open: true as const }), ...(directions.length ? { directions } : {}) };
}
const namedOptions = (answers: Answers, card: string) => optionsOf(answers, card).filter((o) => !NO_SERVICE.has(o));

/** Testmodus: loest eine Antwort der Leistungskarte ueber ihre Folgeantworten
 *  auf. `null` = hier gibt es nichts Vorbereitetes, es gilt der normale Weg. */
function preparedAsks(area: string, card: string, option: string, answers: Answers): ServiceAsk[] | null {
  const simple = PREPARED_SIMPLE[area]?.[option];
  if (simple) return [{ area, card, option, code: simple }];
  if (area === 'tax-vat' && option === 'returns_and_ongoing_support' && taxIsVat(answers) && !taxIsSales(answers)) {
    // Nur anstehende Erklaerungen sind die Basisleistung; verspaetete und
    // Korrekturen brauchen eine eigene Bestaetigung des Anbieters.
    const kinds = namedOptions(answers, 'T05');
    return kinds.length ? kinds.map((o) => ({ area, card: 'T05', option: o, code: o === 'upcoming_returns' ? 'tax-vat.returns' : null })) : null;
  }
  if (area === 'tax-vat' && option === 'tax_registration') {
    // TAX05 (Fachpruefung 22.12.2026): Sales Tax ist eine eigene Leistung.
    // Registrierung und Meldung bestaetigt der Anbieter einzeln (TXA).
    const out: ServiceAsk[] = [];
    if (taxIsVat(answers)) out.push({ area, card, option, code: 'tax-vat.registrations' });
    if (taxIsSales(answers)) out.push(SALES_TAX_ASK);
    return out.length ? out : null;
  }
  if (area === 'tax-vat' && option === 'returns_and_ongoing_support' && taxIsSales(answers)) {
    const kinds = namedOptions(answers, 'T05');
    const out: ServiceAsk[] = taxIsVat(answers)
      ? kinds.map((o) => ({ area, card: 'T05', option: o, code: o === 'upcoming_returns' ? 'tax-vat.returns' : null }))
      : kinds.filter((o) => o !== 'upcoming_returns').map((o) => ({ area, card: 'T05', option: o, code: null }));
    if (kinds.includes('upcoming_returns')) out.push(SALES_TAX_ASK);
    return out.length ? out : null;
  }
  if (area === 'product-packaging' && option === 'reporting_and_fees') {
    // EPR02–05: nur anstehende Meldungen sind die Basisleistung. Die deutsche
    // Systembeteiligung hat ihren eigenen Code und gilt nur fuer DE — eine
    // LUCID-Registrierung bestaetigt sie nicht.
    const kinds = namedOptions(answers, 'E09');
    if (!kinds.length) return null;
    // EPR03 (Fachpruefung 23.12.2026): verspaetete Meldungen sind dieselbe
    // Meldeleistung wie anstehende.
    const asks: ServiceAsk[] = kinds.map((o) => o === 'upcoming_reporting' || o === 'overdue_reporting' ? { area, card: 'E09', option: o, code: 'product-packaging.reporting' }
      : o === 'quote_packaging_system_participation_de' ? { area, card: 'E09', option: o, code: 'product-packaging.system-participation-de', countries: ['DE'] }
      : { area, card: 'E09', option: o, code: null });
    // Anstehend und verspaetet zugleich: eine Leistung, nicht zwei.
    return asks.filter((a, i) => !a.code || asks.findIndex((b) => b.code === a.code) === i);
  }
  if (area === 'product-packaging' && option === 'check_requirements') {
    return [{ area, card, option, code: 'product-packaging.requirements-check' }];
  }
  if (area === 'product-compliance' && PREPARED_PRODUCT[option]) {
    return [{ area, card, option, code: PREPARED_PRODUCT[option] }];
  }
  if (area === 'product-compliance' && option === 'product_registrations_and_compliance_documents') {
    // PRD05: nur die Unterlagen sind freigegeben. Registrierungen bleiben
    // einzeln ungeprueft.
    const parts = namedOptions(answers, 'R07');
    const regs = parts.filter((o) => PRODUCT_REGISTRATION_OPTIONS.has(o));
    const out: ServiceAsk[] = regs.map((o) => ({ area, card: 'R07', option: o, code: null }));
    if (!parts.length || parts.some((o) => !PRODUCT_REGISTRATION_OPTIONS.has(o))) out.push({ area, card, option, code: 'product-compliance.documentation' });
    return out;
  }
  if (area === 'data-privacy' && option === 'privacy_review_and_advice') {
    // DAT04: die Uebermittlung ist eine eigene Leistung. Ihr Land der
    // Unterstuetzung ist D04; die Ziellaender stehen getrennt (DX_transfer).
    const parts = namedOptions(answers, 'D12');
    if (!parts.includes('using_data_across_countries')) return null;
    // DAT04 (Freigabe 23.12.2026): das Land der Unterstuetzung ist eine eigene
    // Frage (DX_support), nie aus dem Markt (D04) abgeleitet. Ohne Antwort offen.
    return parts.map((o) => (o === 'using_data_across_countries'
      ? { area, card: 'D12', option: o, code: 'data-privacy.transfers', ...ownCountry(answers, 'DX_support') }
      : { area, card: 'D12', option: o, code: null }));
  }
  if (area === 'product-packaging' && option === 'register_update_or_close') {
    // Nur eine NEUE Registrierung, und nur fuer das, was der Nutzer als
    // Registrierung nennt — nie aus Produktangaben abgeleitet.
    const what = namedOptions(answers, 'E08');
    const kinds = namedOptions(answers, 'EX_registration');
    if (!what.includes('start_or_complete_a_registration') || !kinds.length) return null;
    return [
      ...kinds.map((o) => ({ area, card: 'EX_registration', option: o, code: PREPARED_REGISTRATION[o] ?? null })),
      ...what.filter((o) => o !== 'start_or_complete_a_registration').map((o) => ({ area, card: 'E08', option: o, code: null })),
    ];
  }
  if (area === 'product-packaging' && option === 'take_back_or_recycling') {
    const kinds = namedOptions(answers, 'EX_take_back');
    return kinds.length ? kinds.map((o) => ({ area, card: 'EX_take_back', option: o, code: o === 'take_back' ? 'product-packaging.take-back' : null })) : null;
  }
  if (area === 'data-privacy' && option === 'policies_and_agreements') {
    // Ein Datenschutzhinweis ist kein Auftragsverarbeitungsvertrag: nur die
    // beiden Hinweis-Antworten tragen den Code. Dokumentart, Handlung und
    // Personengruppe bleiben getrennt ungeprueft.
    const docs = namedOptions(answers, 'D07');
    const notice = new Set(['website_or_app_privacy_notice', 'staff_or_recruitment_privacy_notice']);
    return docs.length ? docs.map((o) => ({ area, card: 'D07', option: o, code: notice.has(o) ? 'data-privacy.notices' : null })) : null;
  }
  if (area === 'legal-advisory' && PREPARED_LEGAL[option]) {
    // Das Thema nennt die Leistung, die Handlung (J03) bleibt ungeprueft.
    return [{ area, card, option, code: PREPARED_LEGAL[option], ...ownCountry(answers, `J02_${option}`) }];
  }
  if (area === 'environment' && option === 'registrations_or_notifications') {
    const topics = namedOptions(answers, 'HX_topic');
    return topics.length ? topics.map((o) => ({ area, card: 'HX_topic', option: o, code: PREPARED_ENV_TOPIC[o] ?? null })) : null;
  }
  if (area === 'environment' && option === 'safety_data_sheets_hazard_labels') {
    // Sicherheitsdatenblatt und Gefahrenkennzeichnung sind zwei Leistungen
    // (H07). "Both" sind beide, einzeln zu bestaetigen; ohne Antwort keine.
    const which = optionsOf(answers, 'H07')[0];
    const list = which === 'both' ? ['safety_data_sheets', 'hazard_labels'] : which === 'safety_data_sheets' || which === 'hazard_labels' ? [which] : [];
    const CODE: Record<string, string> = { safety_data_sheets: 'environment.safety-data-sheets', hazard_labels: 'environment.hazard-labels' };
    return list.length ? list.map((o) => ({ area, card: 'H07', option: o, code: CODE[o] })) : null;
  }
  return null;
}

/** Angaben, die im Testmodus zusaetzlich getrennt als ungeprueft stehen: die
 *  HANDLUNG. Ein Code bestaetigt die Basisleistung, nicht "Einrichten statt
 *  Beraten" oder "Pruefen statt Erstellen". */
const PREPARED_UNCHECKED: Record<string, Array<{ card: string; prefix?: true }>> = {
  'tax-vat': [{ card: 'TXS_', prefix: true }],
  'data-privacy': [{ card: 'D08' }],
  // M04 (Website/App): Fachpruefung 18.12.2026. Die Basisleistung fuer
  // Cookies und Tracking gilt fuer die Website; eine App muss der Anbieter
  // eigens bestaetigen, und dafuer gibt es noch kein Feld.
  'marketing-seo': [{ card: 'M02' }, { card: 'M04' }, { card: 'M05' }],
  'product-compliance': [{ card: 'R08' }],
  'environment': [{ card: 'H08' }],
  'legal-advisory': [{ card: 'J03_', prefix: true }],
};

/** Company (Vorgabe der Fachpruefung, 12.12.2026): Registrierungsadresse und
 *  Registered Agent sind ZWEI Leistungen mit je eigenem Land — "Both" zaehlt
 *  nie als eine. Auch die Schliessung traegt ihr eigenes Land. Kein Land wird
 *  von einer anderen Leistung uebernommen. Codes bleiben offen, bis die
 *  Zuordnung bestaetigt ist. */
function companyAsks(area: string, card: string, option: string, answers: Answers, prepared = false): ServiceAsk[] {
  const codeOf = (o: string) => (prepared ? PREPARED_COMPANY[o] ?? null : null);
  const own = (c: string, o: string, cc: string): ServiceAsk => {
    const countries = countriesOf(answers, cc);
    return { area, card: c, option: o, code: codeOf(o), ...(countries.length ? { countries } : { country_open: true as const }) };
  };
  if (option === 'close_a_company') return [own(card, option, 'CL_close_a_company')];
  if (option !== 'company_filings_and_ongoing_support') return [{ area, card, option, code: codeOf(option) }];
  const parts = optionsOf(answers, 'C10').filter((o) => !NO_SERVICE.has(o));
  if (!parts.length) return [{ area, card, option, code: null }];
  const out: ServiceAsk[] = [];
  for (const part of parts) {
    // COR04: laufende Meldungen; die Art der Leistung (C11) bestaetigt der
    // Anbieter einzeln. Eine Gruendung bestaetigt sie nicht.
    if (part !== 'registered_address_or_agent_services') { out.push(prepared && part === 'ongoing_filings'
      // COR04 (Freigabe 23.12.2026): Meldeland als eigene Frage, getrennt vom Markt.
      ? { area, card: 'C10', option: part, code: 'corporate-structure.annual-filings', ...ownCountry(answers, 'CL_ongoing_filings') }
      : { area, card: 'C10', option: part, code: null }); continue; }
    const which = optionsOf(answers, 'C13')[0];
    const list = which === 'both' ? ['registered_address', 'registered_agent'] : which === 'registered_address' || which === 'registered_agent' ? [which] : [];
    if (!list.length) { out.push({ area, card: 'C10', option: part, code: null }); continue; }
    for (const o of list) out.push(own('C13', o, `CL_${o}`));
  }
  return out;
}

/** Fiskalvertretung und Schwellenueberwachung (Fachpruefung, 12.12.2026): je
 *  eine eigene Leistung mit eigenem Land. Das Land wird nie aus T02
 *  uebernommen — ohne Antwort auf die Laenderfrage bleibt es offen. */
const PREPARED_VAT_SCHEMES: Record<string, string> = {
  fiscal_representation: 'tax-vat.fiscal-representation',
  threshold_monitoring: 'tax-vat.threshold-monitoring',
};
function vatSchemeAsks(answers: Answers): ServiceAsk[] {
  if (!taxIsVat(answers)) return [];
  return optionsOf(answers, 'TX_schemes')
    .filter((o) => o in PREPARED_VAT_SCHEMES)
    .map((o) => ({ area: 'tax-vat', card: 'TX_schemes', option: o, code: PREPARED_VAT_SCHEMES[o], ...ownCountry(answers, `TXL_${o}`) }));
}

/** Was der Nutzer je gewaehltem Bereich als Leistung genannt hat. */
export function requestedServices(areas: string[], answers: Answers, opts: MatchOptions = {}): ServiceAsk[] {
  const out: ServiceAsk[] = [];
  for (const area of areas) {
    const card = SERVICE_CARD[area];
    if (!card) continue;
    if (opts.prepared && area === 'tax-vat') out.push(...vatSchemeAsks(answers));
    for (const option of optionsOf(answers, card)) {
      if (NO_SERVICE.has(option)) continue;
      let code: string | null = OPTION_TO_CODE[card]?.[option] ?? null;
      if (card === 'T01' && code && !taxIsVat(answers)) code = null;
      if (area === 'corporate-structure') { out.push(...companyAsks(area, card, option, answers, opts.prepared)); continue; }
      if (opts.prepared) {
        const ready = preparedAsks(area, card, option, answers);
        if (ready) { out.push(...ready); continue; }
      }
      if (area !== 'logistics-customs') { out.push({ area, card, option, code }); continue; }
      if (option === 'customs_clearance') {
        // Anmeldung und Vertretung sind zwei Leistungen, jede mit ihrem
        // eigenen Land (Befund der Fachpruefung, 16.12.2026: die Karte zeigte
        // "country still open", obwohl die Laender je Leistung genannt
        // waren). Einzeln pruefbar sind sie nur im Testmodus; das genannte
        // Land steht in beiden Faellen da.
        const kinds = namedOptions(answers, 'GX_clearance');
        if (kinds.length) {
          out.push(...kinds.map((o) => ({ area, card: 'GX_clearance', option: o, code: opts.prepared ? PREPARED_CLEARANCE[o] ?? null : null, ...clearanceCountry(answers, o) })));
          continue;
        }
      }
      // "Warehousing/fulfillment" ist eine Sammelantwort: nennt G06 die
      // einzelnen Leistungen, zaehlen sie — jede mit ihrem eigenen Land.
      const parts = option === 'warehousing_fulfillment' ? optionsOf(answers, 'G06').filter((o) => !NO_SERVICE.has(o)) : [];
      const list = parts.length ? parts.map((o) => ({ card: 'G06', option: o })) : [{ card, option }];
      for (const it of list) {
        const cc = LOGISTICS_COUNTRY_CARD(it.card, it.option);
        if (!cc) {
          // Paket und Fracht sind nicht austauschbar: nennt G04 die Art, steht
          // jede mit IHREN Strecken da. Sonst bleibt es bei der Sammelantwort.
          const kinds = optionsOf(answers, 'G04').flatMap((o) => (o === 'both' ? ['parcel_courier', 'freight'] : o === 'parcel_courier' || o === 'freight' ? [o] : []));
          if (!kinds.length) { out.push({ area, ...it, code: null, route: true }); continue; }
          for (const kind of kinds) {
            const routes = routesOf(answers, kind === 'parcel_courier' ? 'G02_parcel' : 'G02_freight');
            out.push({ area, card: 'G04', option: kind, code: opts.prepared ? PREPARED_SHIPPING[kind] ?? null : null, route: true, ...(routes.length ? { routes } : {}) });
          }
          continue;
        }
        const countries = countriesOf(answers, cc);
        out.push({ area, ...it, code: opts.prepared ? PREPARED_LOGISTICS[it.option] ?? null : null, ...(countries.length ? { countries } : { country_open: true as const }) });
      }
    }
  }
  // Sales Tax kann aus Registrierung UND Meldungen kommen: eine Leistung.
  const seen = new Set<string>();
  return out.filter((a) => { const k = `${a.area}|${a.card}|${a.option}|${a.code}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Je Bereich die Laenderfrage(n) der Question Bank: "In welchen Laendern
 *  brauchen Sie das?" Nennt der Nutzer dort Laender, wird die Leistung dieses
 *  Bereichs gegen DIESE Laender geprueft statt gegen die Maerkte der Anfrage
 *  (Beta-Feedback 11.12.2026: Lager im einen Land, Registrierung im anderen).
 *  Ein Eintrag mit `prefix` meint alle Karten, deren Kennung so beginnt
 *  (Recht: eine Laenderfrage je Thema).
 *
 *  Logistik: das Lagerland (G07) und die Laender der einzelnen Leistungen
 *  (`GL_…`). Der Bereich wird gegen alle genannten Laender geprueft, damit
 *  ein Anbieter mit Freigabe nur im Lagerland nicht als vollstaendig gilt. */
export const AREA_COUNTRY_CARDS: Record<string, Array<{ card: string; prefix?: true }>> = {
  'tax-vat': [{ card: 'T02' }],
  'product-packaging': [{ card: 'E05' }],
  'data-privacy': [{ card: 'D04' }],
  'marketing-seo': [{ card: 'M03' }],
  'corporate-structure': [{ card: 'C02' }, { card: 'C07' }, { card: 'CL_', prefix: true }],
  'product-compliance': [{ card: 'R03' }],
  'legal-advisory': [{ card: 'J02_', prefix: true }],
  'logistics-customs': [{ card: 'G07' }, { card: 'GL_', prefix: true }],
  'environment': [{ card: 'H02' }],
};

/** Die je Bereich ausdruecklich genannten Laender (`@DE`). Bereiche ohne
 *  genanntes Land fehlen. */
export function namedCountries(areas: string[], answers: Answers): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const all = answers && typeof answers === 'object' ? Object.keys(answers as Record<string, unknown>) : [];
  for (const area of areas) {
    const cards = (AREA_COUNTRY_CARDS[area] ?? []).flatMap((c) => (c.prefix ? all.filter((k) => k.startsWith(c.card)) : [c.card]));
    const codes = [...new Set(cards.flatMap((c) => optionsOf(answers, c)).filter((o) => /^@[A-Z]{2}$/.test(o)).map((o) => o.slice(1)))];
    if (codes.length) out[area] = codes;
  }
  return out;
}

/** Angaben, die der Nutzer macht und die Anbieter bei uns nicht hinterlegen:
 *  Personengruppe, Dokumentart, Produktgruppe, Vertragsart. Sie lassen sich
 *  nicht pruefen und stehen deshalb getrennt — eine bestaetigte Leistung sagt
 *  nichts darueber, und daraus entsteht kein vollstaendiger Treffer. */
export const UNCHECKED_CARDS: Record<string, string[]> = {
  'data-privacy': ['D02', 'D07'],
  // Untergruppen (Fachpruefung, 18.12.2026): Lebensmittel (R13) und
  // Gesundheitsprodukte (R12). Eine Produktgruppe bestaetigt keine
  // Untergruppe. R13 kann der Anbieter hinterlegen, R12 noch nicht.
  'product-compliance': ['R02', 'R12', 'R13'],
  'environment': ['H01'],
  'legal-advisory': ['J06'],
};
const NO_ATTRIBUTE = new Set(['not_sure', 'more_product_types']);
/** Zielland "Not sure" (DAT04): nie bestaetigt, nie "passt nicht" — immer offen. */
export const UNSURE_DESTINATION = 'not_sure_destination';
/** Meldeart "Not sure" (COR04): offen wie beim Zielland. */
export const UNSURE_FILING = 'not_sure_filing';

/** Testmodus: Angaben, die zu GENAU einer Leistung gehoeren (Fachpruefung,
 *  22.12.2026). Sie werden nur gegen die Angaben des Anbieters zu dieser
 *  Leistung geprueft. `of` liefert die Werte aus den Antworten. */
const CODE_ATTRIBUTES: Array<{ code: string; card: string; of: (a: Answers) => string[] }> = [
  { code: 'tax-vat.sales-tax', card: 'TXA', of: (a) => [
    ...(optionsOf(a, 'T01').includes('tax_registration') ? ['registration'] : []),
    ...(optionsOf(a, 'T01').includes('returns_and_ongoing_support') && optionsOf(a, 'T05').includes('upcoming_returns') ? ['returns'] : []),
  ] },
  { code: 'product-packaging.reporting', card: 'EX_report_scope', of: (a) => optionsOf(a, 'EX_report_scope') },
  { code: 'product-packaging.requirements-check', card: 'EX_check_scope', of: (a) => optionsOf(a, 'EX_check_scope') },
  { code: 'corporate-structure.annual-filings', card: 'C11', of: (a) => optionsOf(a, 'C11') },
  // COR04: Meldeart. "Not sure" bleibt offener Punkt, nie Volltreffer.
  { code: 'corporate-structure.annual-filings', card: 'CX_filing', of: (a) => {
    const all = optionsOf(a, 'CX_filing');
    const named = all.filter((o) => o !== 'not_sure');
    return named.length ? named : all.includes('not_sure') ? [UNSURE_FILING] : [];
  } },
  // PRD04: Handlung bei Pruefung und Beratung.
  { code: 'product-compliance.review-advice', card: 'R11', of: (a) => optionsOf(a, 'R11') },
  { code: 'product-compliance.responsible-person', card: 'R09', of: (a) => optionsOf(a, 'R09') },
  { code: 'product-compliance.testing', card: 'R06', of: (a) => optionsOf(a, 'R06') },
  { code: 'product-compliance.documentation', card: 'R07', of: (a) => optionsOf(a, 'R07').filter((o) => !PRODUCT_REGISTRATION_OPTIONS.has(o)) },
  // DAT04 (Fachpruefung 23.12.2026): "Not sure" beim Zielland bleibt als
  // offener Punkt stehen — ein laenderbezogenes Profil ist dann kein Volltreffer.
  { code: 'data-privacy.transfers', card: 'DX_transfer', of: (a) => {
    const all = optionsOf(a, 'DX_transfer');
    const codes = all.filter((o) => /^@[A-Z]{2}$/.test(o));
    return codes.length ? codes : all.includes('not_sure') ? [UNSURE_DESTINATION] : [];
  } },
];
/** Testmodus: Produktgruppe und Untergruppe gelten je Leistung — eine Pruefung
 *  von Elektronik bestaetigt keine Unterlagen fuer Kosmetik. */
const PER_CODE_CARDS: Record<string, string[]> = { 'product-compliance': ['R02', 'R13'] };

export interface AttributeAsk { area: string; card: string; options: string[]; code?: string }
export function uncheckedAttributes(areas: string[], answers: Answers, opts: MatchOptions = {}): AttributeAsk[] {
  const out: AttributeAsk[] = [];
  const codes = opts.prepared ? requestedServices(areas, answers, opts).filter((a) => a.code) : [];
  if (opts.prepared) {
    for (const ca of CODE_ATTRIBUTES) {
      const ask = codes.find((a) => a.code === ca.code);
      if (!ask) continue;
      const options = ca.of(answers).filter((o) => !NO_ATTRIBUTE.has(o));
      if (options.length) out.push({ area: ask.area, card: ca.card, options, code: ca.code });
    }
  }
  const all = answers && typeof answers === 'object' ? Object.keys(answers as Record<string, unknown>) : [];
  const extra = (area: string) => (opts.prepared ? (PREPARED_UNCHECKED[area] ?? []).flatMap((c) => (c.prefix ? all.filter((k) => k.startsWith(c.card)) : [c.card])) : []);
  for (const area of areas) for (const card of [...(UNCHECKED_CARDS[area] ?? []), ...extra(area)]) {
    const perCode = opts.prepared && PER_CODE_CARDS[area]?.includes(card) ? [...new Set(codes.filter((a) => a.area === area).map((a) => a.code!))] : [];
    // "Both" bei den Kanaelen meint beide einzeln — nie einen eigenen Wert.
    const options = optionsOf(answers, card).flatMap((o) => (card === 'M05' && o === 'both' ? ['email', 'sms_text_messages'] : [o]))
      // M04: nur die App bleibt offen — "Both" meint Website UND App.
      .flatMap((o) => (card !== 'M04' ? [o] : o === 'app' || o === 'both' ? ['app'] : []))
      .filter((o) => !NO_ATTRIBUTE.has(o));
    if (!options.length) continue;
    if (perCode.length) for (const code of perCode) out.push({ area, card, options, code });
    else out.push({ area, card, options });
  }
  return out;
}

interface Row {
  provider_key: string;
  country_code: string | null;
  area_code?: string | null;
  service_code?: string | null;
}

export interface FitItem {
  /** 'service': je Leistungscode geprueft. 'area': im Bereich nennt keine
   *  Antwort eine pruefbare Leistung — dann zaehlt die Freigabe im Bereich. */
  kind: 'service' | 'area';
  area: string;
  card?: string;
  option?: string;
  /** Die angefragten Maerkte, in denen der Anbieter das freigegeben hat. */
  markets: string[];
  /** Nur bei 'service': Maerkte mit Freigabe fuer den Bereich, aber nicht
   *  fuer diese Leistung. Nie zugleich in `markets`. */
  area_markets?: string[];
  /** Zollanmeldung: die Laender je genannter Richtung, nur zur Anzeige. */
  directions?: Array<{ direction: 'export' | 'import'; countries: string[] }>;
  /** Die Laender, gegen die dieser Eintrag geprueft wurde — nur gesetzt, wenn
   *  der Nutzer fuer den Bereich eigene Laender genannt hat und sie von den
   *  Maerkten der Anfrage abweichen. */
  asked?: string[];
  /** Paket und Fracht: je genannter gerichteter Strecke, ob der Anbieter sie
   *  fuer GENAU diese Leistung freigegeben hat. `markets` bleibt dann leer —
   *  ein Land bestaetigt keine Strecke, und die Gegenrichtung ist eine eigene. */
  routes?: Array<{ from: string; to: string; confirmed: boolean }>;
}

/** Was ein Anbieter ueber Leistung × Land hinaus hinterlegt hat. Heute nur im
 *  isolierten Testmodus gefuellt. */
export interface ProviderExtras {
  /** Freigegebene Strecken je Leistungscode. */
  routes?: Record<string, Array<{ from: string; to: string }>>;
}

export interface ProviderFit {
  /** Die angefragten Maerkte mit irgendeiner Freigabe dieses Anbieters. */
  markets_covered: string[];
  items: FitItem[];
  /** Genannte Leistungen ohne Code: weder abgedeckt noch Luecke. */
  unverified: Array<{ area: string; card: string; option: string; countries?: string[]; country_open?: true; route?: true; routes?: Array<{ from: string; to: string }>; directions?: Array<{ direction: 'export' | 'import'; countries: string[] }> }>;
  cells_total: number;
  cells_covered: number;
}

/**
 * Passung eines Anbieters. `rows` sind SEINE Zeilen der View.
 * `markets` leer (kein bekanntes Land in der Anfrage): es gibt keinen Markt
 * zu treffen; geprueft wird dann nur, ob es die Freigabe irgendwo gibt.
 */
export function providerFit(rows: Row[], markets: string[], areas: string[], asks: ServiceAsk[], perArea: Record<string, string[]> = {}, extras: ProviderExtras = {}): ProviderFit {
  const anyMarket = markets.length === 0;
  const named = new Set([...Object.values(perArea).flat(), ...asks.flatMap((a) => a.countries ?? [])]);
  const inScope = rows.filter((r) => anyMarket || (r.country_code != null && (markets.includes(r.country_code) || named.has(r.country_code))));
  const base = anyMarket ? ['*'] : markets;
  const hit = (m: string, test: (r: Row) => boolean) =>
    inScope.some((r) => (m === '*' || r.country_code === m) && test(r));
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

  const items: FitItem[] = [];
  let cells_total = 0;
  for (const area of areas) {
    // Eigene Laender des Bereichs gehen vor die Maerkte der Anfrage.
    const own_ = perArea[area];
    const cols = own_?.length ? own_ : base;
    const asked = own_?.length && !same(own_, markets) ? { asked: own_ } : {};
    // Eine Leistung mit eigener, noch offener Laenderfrage laesst sich nicht
    // pruefen: sie steht bei den ungeprueften, nie als Zeile mit geerbtem Land.
    const coded = asks.filter((a) => a.area === area && a.code && !a.country_open && !(a.route && !a.routes?.length));
    if (coded.length) {
      for (const a of coded) {
        if (a.route) {
          // Gerichtete Paare: DE → UK bestaetigt nicht UK → DE und nicht DE → US.
          const mine = extras.routes?.[a.code!] ?? [];
          const routes = a.routes!.map((r) => ({ ...r, confirmed: mine.some((m) => m.from === r.from && m.to === r.to) }));
          items.push({ kind: 'service', area, card: a.card, option: a.option, markets: [], routes });
          cells_total += routes.length;
          continue;
        }
        // Das eigene Land der Leistung geht vor das des Bereichs: ein Lager im
        // einen Land bestaetigt kein Fulfilment im anderen.
        const mine = a.countries?.length ? a.countries : cols;
        const askedOwn = a.countries?.length ? (same(a.countries, markets) ? {} : { asked: a.countries }) : asked;
        const own = mine.filter((m) => hit(m, (r) => r.service_code === a.code));
        const viaArea = mine.filter((m) => !own.includes(m) && hit(m, (r) => r.service_code === area));
        items.push({ kind: 'service', area, card: a.card, option: a.option, markets: own, area_markets: viaArea, ...askedOwn, ...(a.directions ? { directions: a.directions } : {}) });
        cells_total += mine.length;
      }
    } else {
      items.push({ kind: 'area', area, markets: cols.filter((m) => hit(m, (r) => r.area_code === area)), ...asked });
      cells_total += cols.length;
    }
  }
  // Nur bestaetigte Zellen zaehlen. Eine Bereichsfreigabe ohne bestaetigte
  // Leistung zaehlt nicht mit.
  const cells_covered = items.reduce((n, i) => n + i.markets.length + (i.routes?.filter((r) => r.confirmed).length ?? 0), 0);
  return {
    markets_covered: anyMarket ? [] : markets.filter((m) => inScope.some((r) => r.country_code === m)),
    // Ohne bekanntes Land gibt es keinen Markt zu nennen — ausser der Nutzer
    // hat fuer den Bereich selbst Laender genannt.
    items: anyMarket ? items.map((i) => (i.asked ? i : { ...i, markets: [], ...(i.area_markets ? { area_markets: [] } : {}) })) : items,
    unverified: asks.filter((a) => !a.code || a.country_open || (a.route && !a.routes?.length)).map(({ code: _code, ...rest }) => rest),
    cells_total,
    cells_covered,
  };
}

/**
 * Relevanz 0..1. Dieselbe Form wie bisher — 60 % Markt, 40 % Angefragtes —,
 * nur je Markt und je Leistung gezaehlt statt "erster Markt" und "Bereich":
 *
 *   0.6 × (abgedeckte Maerkte / angefragte Maerkte)
 * + 0.4 × (bestaetigte Zellen / alle Zellen aus Angefragtem × Maerkten)
 *
 * Eine Zelle mit Bereichsfreigabe, aber ohne bestaetigte Leistung zaehlt nicht
 * als bestaetigt.
 *
 * Mit einem Markt und ohne genannte Leistung ist das exakt die alte Rechnung.
 * Ohne angefragten Bereich bleibt es beim alten halben Anteil fuer "hat
 * ueberhaupt etwas freigegeben".
 */
export function relevanceOf(fit: ProviderFit, markets: string[], hasAnyArea: boolean): number {
  const marketShare = markets.length ? fit.markets_covered.length / markets.length : 0;
  const overlap = fit.cells_total ? fit.cells_covered / fit.cells_total : (hasAnyArea ? 0.5 : 0);
  return 0.6 * marketShare + 0.4 * overlap;
}

/** Ein bestaetigter Treffer (Vorgabe der Fachpruefung, 12.12.2026): der
 *  Anbieter hat mindestens EINE konkret angefragte Leistung in mindestens
 *  einem der dafuer genannten Laender freigegeben. Eine Freigabe fuer den
 *  Bereich allein ist kein Treffer, sondern eine Option. */
export const isConfirmedMatch = (fit: ProviderFit): boolean =>
  fit.items.some((i) => i.kind === 'service' && (i.markets.length > 0 || (i.routes?.some((r) => r.confirmed) ?? false)));

/** Vollstaendiger Treffer: JEDE konkret angefragte Leistung ist in JEDEM dafuer
 *  genannten Land bestaetigt, und es bleibt keine genannte Leistung ungeprueft.
 *  Alles andere mit mindestens einer bestaetigten Zelle ist ein Teiltreffer
 *  (Vorgabe der Fachpruefung, 12.12.2026). */
export function isFullMatch(fit: ProviderFit, markets: string[]): boolean {
  const services = fit.items.filter((i) => i.kind === 'service');
  if (!services.length || fit.unverified.length) return false;
  return services.every((i) => {
    if (i.routes) return i.routes.length > 0 && i.routes.every((r) => r.confirmed);
    const req = i.asked ?? markets; return req.length > 0 && i.markets.length === req.length;
  });
}

// ─── Angaben des Anbieters zu einem angefragten Detail ───────────────────────
//
// Handlung, Dokumentart, Personen- und Produktgruppe stehen je Leistung im
// Anbieterprofil (serviceDetails.ts). Hat der Anbieter fuer das passende Feld
// nichts hinterlegt, bleibt das Detail "nicht geprueft". Hat er etwas
// hinterlegt, steht je angefragter Angabe: hinterlegt oder nicht hinterlegt.
// "Nicht hinterlegt" ist keine Ablehnung (Vorgabe der Fachpruefung,
// 12.12.2026) — aber ein vollstaendiger Treffer ist es dann nicht.
/** Eine Angabe zu einem Detail. `with` traegt die Vertragsart, zu der die
 *  Handlung gehoert: das Paar wird als Ganzes geprueft und gezeigt. */
export interface DetailEntry { area: string; card: string; options: string[]; with?: { card: string; option: string }; code?: string }
export interface DetailResult {
  /** Vom Anbieter fuer eine bestaetigte Leistung des Bereichs hinterlegt. */
  listed: DetailEntry[];
  /** Der Anbieter hat das Feld gefuellt, diese Angabe aber nicht. */
  not_listed: DetailEntry[];
  /** Nichts hinterlegt oder kein passendes Feld: nicht pruefbar. */
  unchecked: DetailEntry[];
}

/** Recht (Befund der Fachpruefung, 14.12.2026): Vertragsart und Handlung
 *  werden als Paar gefragt (Karte `J03_contracts_and_agreements_<art>`) und
 *  duerfen nur als Paar bestaetigt werden. "Kundenvertrag erstellen" und
 *  "Arbeitsvertrag pruefen" ergeben nicht "Kundenvertrag pruefen". */
const PAIR_PREFIX = 'J03_contracts_and_agreements_';
const PAIR_TYPE_CARD = 'J06';
/** Feld im Anbieterprofil mit den Paaren `<vertragsart>:<handlung>`
 *  (Migration 20261215000000). Vorgabe der Fachpruefung, 15.12.2026: nur ein
 *  einzeln hinterlegtes Paar bestaetigt ein angefragtes Paar. Die flachen
 *  Listen `document_types` und `actions` tun das nicht — wer AGB prueft und
 *  Liefervertraege erstellt, haette sonst auch "AGB erstellen". */
export const PAIR_FIELD = 'document_actions';

/** `specs`: je Bereich, welches Feld zu welcher Karte gehoert (DETAIL_SPECS).
 *  `provided`: je Bereich die hinterlegten Werte je Feld — vom Aufrufer auf
 *  die Leistungen begrenzt, die der Anbieter fuer das Angefragte bestaetigt. */
type SpecLike = { field: string; card: string; alsoCards?: string[]; codes?: string[]; decisive?: false };
/** Das Feld, das eine Karte beantwortet. Recht: eine Handlungskarte je Thema
 *  (`J03_<thema>`), ein Feld fuer alle. Das Paar-Feld traegt die Karte der
 *  Vertragsart, ist aber kein Feld fuer eine einzelne Karte. */
const specOf = (specs: Record<string, SpecLike[]>, area: string, card: string, code?: string): SpecLike | undefined =>
  (specs[area] ?? []).find((sp) => sp.field !== PAIR_FIELD && (!code || !sp.codes || sp.codes.includes(code))
    && (sp.card === card || card.startsWith(`${sp.card}_`) || !!sp.alsoCards?.includes(card)));

/** `provided`: je Bereich (und im Testmodus je Leistungscode) die Werte je Feld. */
export function detailCheck(
  attributes: AttributeAsk[],
  specs: Record<string, SpecLike[]>,
  provided: Record<string, Record<string, string[]>> = {},
): DetailResult {
  const out: DetailResult = { listed: [], not_listed: [], unchecked: [] };
  const valuesOf = (area: string, card: string, code?: string): string[] => {
    const spec = specOf(specs, area, card, code);
    // Eine Angabe zu einer bestimmten Leistung zaehlt nur von DIESER Leistung.
    return spec ? (code ? provided[code] : provided[area])?.[spec.field] ?? [] : [];
  };
  // Vertragsarten, zu denen eine Handlung genannt ist: sie zaehlen nur im Paar.
  const paired = new Set(attributes.filter((a) => a.card.startsWith(PAIR_PREFIX)).map((a) => `${a.area}:${a.card.slice(PAIR_PREFIX.length)}`));
  for (const a of attributes) {
    if (a.card.startsWith(PAIR_PREFIX)) {
      const type = a.card.slice(PAIR_PREFIX.length);
      const withType = { card: PAIR_TYPE_CARD, option: type };
      const pairs = provided[a.area]?.[PAIR_FIELD] ?? [];
      // Keine Paare hinterlegt: nicht bestaetigt — auch wenn die flachen
      // Listen beide Teile einzeln nennen.
      if (!pairs.length) { out.unchecked.push({ ...a, with: withType }); continue; }
      const yes = a.options.filter((o) => pairs.includes(`${type}:${o}`));
      const no = a.options.filter((o) => !yes.includes(o));
      if (yes.length) out.listed.push({ ...a, options: yes, with: withType });
      if (no.length) out.not_listed.push({ ...a, options: no, with: withType });
      continue;
    }
    const mine = a.card === PAIR_TYPE_CARD ? { ...a, options: a.options.filter((o) => !paired.has(`${a.area}:${o}`)) } : a;
    if (!mine.options.length) continue;
    if (mine.options.includes(UNSURE_DESTINATION) || mine.options.includes(UNSURE_FILING)) { out.unchecked.push({ ...mine, options: ['not_sure'] }); continue; }
    const values = valuesOf(mine.area, mine.card, mine.code);
    if (!values.length) { out.unchecked.push(mine); continue; }
    const yes = mine.options.filter((o) => values.includes(o));
    const no = mine.options.filter((o) => !values.includes(o));
    if (yes.length) out.listed.push({ ...mine, options: yes });
    if (no.length) out.not_listed.push({ ...mine, options: no });
  }
  return out;
}

/** Angaben, die die Leistung selbst ausmachen (Vorgabe der Fachpruefung,
 *  14. und 15.12.2026): Kanal, Handlung, Dokumentart und Produktgruppe. Hat
 *  der Anbieter das Feld gefuellt und KEINE der angefragten Optionen einer
 *  Karte hinterlegt, passt das Detail nachweislich nicht — er ist dann eine
 *  Option, kein Treffer. Ein Teil davon bleibt ein Teiltreffer, und ein nicht
 *  gepruefter Punkt (`unchecked`) ist "nicht bestaetigt", nie "passt nicht". */
export const DECISIVE_DETAIL_FIELDS: ReadonlySet<string> = new Set(['actions', 'document_types', 'product_groups']);
export const DECISIVE_DETAIL_CARDS: ReadonlySet<string> = new Set(['M05', 'R13']);
// Gruppe: alle Angaben, die dieselbe Frage beantworten. Mehrere Paare aus
// Vertragsart und Handlung sind EINE Gruppe — ein bestaetigtes Paar von
// zweien ist ein Teiltreffer, kein "passt nicht".
const decisiveGroupOf = (specs: Record<string, SpecLike[]>) => (e: DetailEntry): string | null => {
  if (e.with) return `${e.area}:pair`;
  if (DECISIVE_DETAIL_CARDS.has(e.card)) return `${e.area}:${e.code ?? ''}:${e.card}`;
  const spec = specOf(specs, e.area, e.card, e.code);
  return spec && spec.decisive !== false && DECISIVE_DETAIL_FIELDS.has(spec.field) ? `${e.area}:${e.code ?? ''}:${spec.field}` : null;
};
export function missesDecisiveDetail(details: DetailResult, specs: Record<string, SpecLike[]> = {}): boolean {
  const groupOf = decisiveGroupOf(specs);
  const own = (e: DetailEntry) => !e.code;
  const listed = new Set(details.listed.filter(own).map(groupOf).filter(Boolean));
  return details.not_listed.filter(own).some((n) => { const g = groupOf(n); return g !== null && !listed.has(g); });
}

/** Testmodus: Leistungen, bei denen ein entscheidendes Detail nachweislich
 *  nicht passt. Sie zaehlen nicht als bestaetigt — die uebrigen Leistungen
 *  desselben Anbieters schon (Teiltreffer statt "passt nicht"). */
export function missedDetailCodes(details: DetailResult, specs: Record<string, SpecLike[]> = {}): Set<string> {
  const groupOf = decisiveGroupOf(specs);
  const listed = new Set(details.listed.filter((e) => e.code).map(groupOf).filter(Boolean));
  return new Set(details.not_listed.filter((e) => e.code && (() => { const g = groupOf(e); return g !== null && !listed.has(g); })()).map((e) => e.code!));
}
