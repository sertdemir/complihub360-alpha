import i18n from 'i18next';
import { countryName } from '../../lib/countries';

/** EU-Mitgliedstaaten (wie packages/compliance-engine/eu.ts). */
const EU27 = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE']);
// ─── Fachfragen je Bereich (Question Bank v1.0, Build 1) ─────────────────────
// Quelle: docs/wizard/CompliHub360_Wizard_Question_Bank_v1.0_2026-10-20.json.
// Frage-IDs, Antworten und Reihenfolge der Antworten stammen von dort; die
// Texte stehen in den Sprachdateien (home: wizard.steps.q_<ID>, wizard.cards.
// q_<ID>_<antwort>).
//
// Build 1 traegt je Bereich die Leistungsfrage und ihre direkten Folgefragen.
// Eine Folgefrage erscheint erst, wenn die Antwort gewaehlt ist, an der sie
// haengt (`when`) — "Ask only what matters". Nicht enthalten: Laender-, Sprach-
// und Streckenkarten sowie Karten "je Steuer und Land" (T04, G09); sie brauchen
// eine Auswahl je Zeile und kommen mit dem Matching je Leistung und Land.
//
// Die Antworten beschreiben das Anliegen. Sie entscheiden nicht, ob eine
// Pflicht gilt, und aendern die Auswertung der Engine nicht.
//
// Abweichungen von der Question Bank, bewusst:
//   - R02 zeigt die fuenf Gruppen hinter "More product types" direkt als
//     Karten. "More" ist dort ein Aufklapp-Schalter, keine gespeicherte Antwort.
//
// J03 (Legal Support) wird je gewaehltem Rechtsthema aus J01 einmal gefragt
// (Karten `J03_<thema>`), jeweils nur mit den Taetigkeiten, die zum Thema
// passen — Zuordnung von Demet, 2026-12-10. Notarleistungen fragen nur J13;
// bei "Not sure" in J01 erscheint J03 nicht, und es wird kein Rechtsbereich
// abgeleitet. Die Texte stammen von J03 (`copy`), der Titel nennt das Thema.

export type DomainArea =
  | 'tax-vat' | 'product-packaging' | 'data-privacy' | 'marketing-seo' | 'corporate-structure'
  | 'product-compliance' | 'logistics-customs' | 'legal-advisory' | 'environment';

/** Eine Laenderantwort einer Laenderfrage: `@` und der Laendercode. */
export const isCountryOption = (o: string): boolean => /^@[A-Z]{2}$/.test(o);
/** Eine gerichtete Strecke als Antwort: `@DE>UK` (Abgang → Ziel). */
export const isRouteOption = (o: string): boolean => /^@[A-Z]{2}>[A-Z]{2}$/.test(o);
export const routeOf = (o: string): { from: string; to: string } => ({ from: o.slice(1, 3), to: o.slice(4, 6) });

/** `country`: erfuellt, sobald bei `card` (einer Laenderfrage) ein Land gewaehlt ist. */
/** `eu`: erfuellt, sobald bei `card` ein EU-Mitgliedstaat gewaehlt ist. */
export type DomainCondition = {
  card: string; any: readonly string[]; country?: true; eu?: true;
  /** Erfuellt erst, wenn bei der Karte mindestens so viele Laender stehen. */
  atLeast?: number;
  /** Zusaetzlich muss eine dieser allgemeinen Antworten gewaehlt sein
   *  (Ids des Wizards, z. B. `cu:consumers`). */
  fact?: readonly string[];
};

/** Bedingung an EINER Antwort: bei `card` ist eine der Antworten `any` oder
 *  eines der Laender `codes` gewaehlt (E09: das Angebot zur Systembeteiligung
 *  gibt es nur, wenn Deutschland als Land der Unterstuetzung genannt ist). */
export type OptionCondition = { card: string; any: readonly string[]; codes?: readonly string[] };

export type DomainCard = {
  /** Frage-ID der Question Bank. */
  id: string;
  area: DomainArea;
  /** "Choose one" statt "Choose all that apply". */
  single: boolean;
  /** Antwort-Schluessel in der Reihenfolge der Question Bank. */
  options: readonly string[];
  /** Antworten, die alle anderen der Frage ausschliessen. */
  exclusive: readonly string[];
  /** Antworten hinter einem Aufklapper ("More product types", R02). Der
   *  Aufklapper selbst ist keine Antwort und wird nicht gespeichert. */
  more?: readonly string[];
  /** Die Frage erscheint nur, wenn bei `card` eine dieser Antworten gewaehlt
   *  ist. Mehrere Bedingungen gelten als ODER (D06). null: sie gehoert fest
   *  zum Bereich. */
  when: DomainCondition | readonly DomainCondition[] | null;
  /** Muss zusaetzlich zu `when` gelten (UND). C06: Inhabertyp UND Gruendungsland. */
  also?: DomainCondition;
  /** Laenderfrage: neben `options` (Antworten ohne Land) sind Laender waehlbar,
   *  gespeichert als `@<Code>` (z. B. `@DE`). */
  countries?: true;
  /** Streckenfrage: Antworten sind gerichtete Paare (`@DE>UK`). */
  routes?: true;
  /** Beschriftung der Paar-Eingabe, wenn die Paare keine Versandstrecken sind
   *  (home: wizard.<routeCopy>). Ohne Angabe: `route`. */
  routeCopy?: 'docRoute';
  /** Zusatzfrage ausserhalb der Question Bank (Vorgabe der Fachpruefung). */
  extra?: true;
  /** Laenderfrage, die nur die bei dieser Karte gewaehlten Laender anbietet
   *  (keine freie Auswahl, nichts vorausgewaehlt). */
  pick?: string;
  /** Die Frage entfaellt, wenn eine dieser allgemeinen Antworten gewaehlt ist
   *  — die Antwort steht dann schon fest und wird wiederverwendet. */
  unlessFact?: readonly string[];
  /** Antworten, die nur angeboten werden, wenn bei der genannten Karte eine
   *  der Antworten gewaehlt ist ("Gleiche Laender uebernehmen" setzt voraus,
   *  dass es die andere Leistung gibt). */
  optionWhen?: Readonly<Record<string, OptionCondition>>;
  /** Frage-ID, deren Texte diese Karte nutzt (J03 je Rechtsthema). */
  copy?: string;
  /** Die Antwort, fuer die diese Karte gefragt wird; der Titel nennt sie. */
  topic?: { card: string; option: string };
  /** Nur im Testmodus (Test-Build und Testkonto, Fachpruefung 22.12.2026):
   *  normale Konten und Gaeste sehen die Frage nicht. */
  testOnly?: true;
};

/** Ob Testfragen gestellt werden. Die App setzt das beim Start; ohne Aufruf
 *  (Tests, Produktion) gibt es keine. */
let testCardsOn: () => boolean = () => false;
export function enableTestCards(on: () => boolean): void { testCardsOn = on; }

export type QStep = `q_${string}`;
export const qStep = (id: string): QStep => `q_${id}`;
export const isQStep = (k: string): k is QStep => k.startsWith('q_');
/** Karten-Id einer Antwort, wie sie in der Auswahl des Wizards steht. */
export const qAnswerId = (id: string, option: string) => `q_${id}:${option}`;

export const DOMAIN_CARDS: readonly DomainCard[] = [
  { id: 'T01', area: 'tax-vat', single: false, options: ['tax_registration', 'returns_and_ongoing_support', 'review_and_advice', 'notice_or_existing_issue', 'update_or_close_a_registration', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'T02', area: 'tax-vat', single: false, options: ['need_guidance_on_the_countries', 'not_sure'], exclusive: ['need_guidance_on_the_countries', 'not_sure'], when: { card: 'T01', any: ['tax_registration', 'returns_and_ongoing_support', 'review_and_advice', 'notice_or_existing_issue', 'update_or_close_a_registration'] }, countries: true },
  { id: 'T03', area: 'tax-vat', single: false, options: ['vat_gst', 'sales_tax', 'business_income_tax', 'payroll_taxes', 'not_sure'], exclusive: ['not_sure'], when: { card: 'T01', any: ['tax_registration', 'returns_and_ongoing_support', 'review_and_advice', 'notice_or_existing_issue', 'update_or_close_a_registration'] } },
  // Zusatzfrage der Fachpruefung (12.12.2026), nicht aus der Question Bank: sie
  // fuehrt zu einem vorhandenen Leistungscode, zu dem bisher keine Karte fuehrte.
  // Die Antwort erfasst den Unterstuetzungsbedarf und loest keine Pflicht aus.
  { id: 'TX_schemes', area: 'tax-vat', single: false, options: ['union_oss', 'ioss', 'fiscal_representation', 'threshold_monitoring', 'none_of_these', 'not_sure'], exclusive: ['none_of_these', 'not_sure'], when: { card: 'T03', any: ['vat_gst'] }, extra: true },
  // Land je Leistung (Fachpruefung, 12.12.2026): der Nutzer bestaetigt je
  // Leistung, fuer welche Laender er sie braucht — auch mit einem oder ohne
  // T02-Land. Angeboten werden die T02-Laender und "Weitere"; uebernommen
  // wird keines.
  { id: 'TXL_fiscal_representation', area: 'tax-vat', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'TX_schemes', any: ['fiscal_representation'] }, countries: true, pick: 'T02', extra: true, copy: 'TXL', topic: { card: 'TX_schemes', option: 'fiscal_representation' } },
  { id: 'TXL_threshold_monitoring', area: 'tax-vat', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'TX_schemes', any: ['threshold_monitoring'] }, countries: true, pick: 'T02', extra: true, copy: 'TXL', topic: { card: 'TX_schemes', option: 'threshold_monitoring' } },
  // Umfang je Leistung (Fachpruefung, 12.12.2026): Einfuhrumsatzsteuer ist
  // kein Fernverkauf, US-Nexus keine EU-Schwellenueberwachung. Die Antwort
  // erfasst den Unterstuetzungsbedarf und loest keine Pflicht aus.
  { id: 'TXS_fiscal_representation', area: 'tax-vat', single: false, options: ['import_vat', 'distance_sales', 'other', 'not_sure'], exclusive: ['not_sure'], when: { card: 'TX_schemes', any: ['fiscal_representation'] }, extra: true, copy: 'TXS', topic: { card: 'TX_schemes', option: 'fiscal_representation' } },
  { id: 'TXS_threshold_monitoring', area: 'tax-vat', single: false, options: ['eu_vat_thresholds', 'us_sales_tax_nexus', 'other', 'not_sure'], exclusive: ['not_sure'], when: { card: 'TX_schemes', any: ['threshold_monitoring'] }, extra: true, copy: 'TXS', topic: { card: 'TX_schemes', option: 'threshold_monitoring' } },
  { id: 'T09', area: 'tax-vat', single: false, options: ['no_employees_yet', 'not_sure'], exclusive: ['no_employees_yet', 'not_sure'], when: { card: 'T03', any: ['payroll_taxes'] }, countries: true },
  { id: 'T05', area: 'tax-vat', single: false, options: ['upcoming_returns', 'overdue_returns', 'correcting_past_returns', 'not_sure'], exclusive: ['not_sure'], when: { card: 'T01', any: ['returns_and_ongoing_support'] } },
  { id: 'T06', area: 'tax-vat', single: false, options: ['authority_notice', 'audit_or_investigation', 'penalty_or_payment_issue', 'registration_or_filing_issue', 'delayed_refund', 'not_sure'], exclusive: ['not_sure'], when: { card: 'T01', any: ['notice_or_existing_issue'] } },
  { id: 'T07', area: 'tax-vat', single: false, options: ['registration_requirements', 'tax_on_sales_or_purchases', 'existing_setup', 'business_change_or_expansion', 'tax_planning', 'not_sure'], exclusive: ['not_sure'], when: { card: 'T01', any: ['review_and_advice'] } },
  { id: 'T08', area: 'tax-vat', single: false, options: ['business_details', 'tax_vat_scheme_or_status', 'close_a_registration', 'not_sure'], exclusive: ['not_sure'], when: { card: 'T01', any: ['update_or_close_a_registration'] } },
  { id: 'T10', area: 'tax-vat', single: true, options: ['company_llc', 'sole_trader', 'partnership', 'another_structure', 'not_sure'], exclusive: [], when: { card: 'T03', any: ['business_income_tax'] } },
  { id: 'E06', area: 'product-packaging', single: false, options: ['check_requirements', 'register_update_or_close', 'reporting_and_fees', 'take_back_or_recycling', 'authorized_representative', 'notice_or_existing_issue', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'E05', area: 'product-packaging', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'E06', any: ['check_requirements', 'register_update_or_close', 'reporting_and_fees', 'take_back_or_recycling', 'authorized_representative', 'notice_or_existing_issue'] }, countries: true },
  // E04 (Question Bank, Fachpruefung 15.12.2026): die Rolle gegenueber den
  // Produkten, mehrere moeglich. Die Antwort beschreibt die Taetigkeit; welche
  // Rolle in einem Land gilt, entscheidet sie nicht — Beschaffung im Ausland
  // macht allein niemanden zum Importeur.
  { id: 'E04', area: 'product-packaging', single: false, options: ['sell_other_brands', 'sell_under_our_own_brand', 'manufacture_products', 'source_products_from_another_country', 'not_sure'], exclusive: ['not_sure'], when: { card: 'E06', any: ['check_requirements', 'register_update_or_close', 'reporting_and_fees', 'take_back_or_recycling', 'authorized_representative', 'notice_or_existing_issue'] } },
  { id: 'E08', area: 'product-packaging', single: false, options: ['start_or_complete_a_registration', 'update_a_registration', 'close_a_registration', 'not_sure'], exclusive: ['not_sure'], when: { card: 'E06', any: ['register_update_or_close'] } },
  // Folgefragen der Fachpruefung (12.12.2026): welche Registrierung gemeint
  // ist, wird gefragt und nie aus den Produktangaben abgeleitet; Ruecknahme
  // und Recycling sind getrennt.
  { id: 'EX_registration', area: 'product-packaging', single: false, options: ['packaging', 'weee', 'batteries', 'other', 'not_sure'], exclusive: ['not_sure'], when: { card: 'E08', any: ['start_or_complete_a_registration', 'update_a_registration', 'close_a_registration'] }, extra: true },
  // E11/E12 (Question Bank): nur bei ausdruecklich gewaehlter Batterie- bzw.
  // WEEE-Registrierung. Die Antworten beschreiben das Anliegen in Alltags-
  // begriffen; sie ordnen keine Rechtskategorie zu und aendern das Matching
  // nicht, solange Anbieterdaten dazu fehlen (Fachpruefung, 10.12.2026).
  { id: 'E11', area: 'product-packaging', single: false, options: ['phones_laptops_or_everyday_products', 'e_bikes_or_scooters', 'electric_or_hybrid_vehicles', 'vehicle_starting_or_ignition', 'industrial_equipment_or_energy_storage', 'other_uses', 'not_sure'], exclusive: ['not_sure'], when: { card: 'EX_registration', any: ['batteries'] } },
  { id: 'E12', area: 'product-packaging', single: false, options: ['phones_computers_accessories', 'home_appliances', 'lighting', 'tools_or_industrial_equipment', 'toys_or_leisure_products', 'medical_or_specialist_equipment', 'other_products', 'not_sure'], exclusive: ['not_sure'], when: { card: 'EX_registration', any: ['weee'] } },
  // Angebot zur Systembeteiligung (Fachpruefung, 16.12.2026): eigene Antwort,
  // nur wenn Deutschland bei E05 als Land dieser Unterstuetzung genannt ist.
  { id: 'E09', area: 'product-packaging', single: false, options: ['upcoming_reporting', 'overdue_reporting', 'correct_past_reporting', 'calculate_quantities_or_fees', 'quote_packaging_system_participation_de', 'not_sure'], exclusive: ['not_sure'], optionWhen: { quote_packaging_system_participation_de: { card: 'E05', any: [], codes: ['DE'] } }, when: { card: 'E06', any: ['reporting_and_fees'] } },
  // Gegenstand der Meldung (Fachpruefung, 16.12.2026): die Meldungsfrage
  // unterscheidet nicht zwischen Verpackung, Elektrogeraeten und Batterien.
  { id: 'EX_report_scope', area: 'product-packaging', single: false, options: ['packaging', 'weee', 'batteries', 'not_sure'], exclusive: ['not_sure'], when: { card: 'E09', any: ['upcoming_reporting', 'overdue_reporting', 'correct_past_reporting'] }, extra: true },
  // E13 (Fachpruefung, 15. und 16.12.2026): das Verpackungsmaterial, wenn
  // Mengen oder Gebuehren zu berechnen sind, ein Angebot zur Systembeteiligung
  // gewuenscht ist oder eine Meldung VERPACKUNGEN betrifft. Reine WEEE- oder
  // Batteriemeldungen, "Not sure" und eine reine Registrierung fragen es nicht.
  { id: 'E13', area: 'product-packaging', single: false, options: ['paper_cardboard', 'plastic', 'glass', 'metal', 'wood', 'other_materials', 'not_sure'], exclusive: ['not_sure'], when: [{ card: 'E09', any: ['calculate_quantities_or_fees', 'quote_packaging_system_participation_de'] }, { card: 'EX_report_scope', any: ['packaging'] }] },
  { id: 'E10', area: 'product-packaging', single: false, options: ['registration', 'reporting', 'fees_or_penalties', 'take_back_or_recycling', 'not_sure'], exclusive: ['not_sure'], when: { card: 'E06', any: ['notice_or_existing_issue'] } },
  // EPR03 (Fachpruefung 22.12.2026): Produktbereich der Anforderungspruefung,
  // getrennt von dem der Meldung. Nur im Testmodus.
  { id: 'EX_check_scope', area: 'product-packaging', single: false, options: ['packaging', 'weee', 'batteries', 'not_sure'], exclusive: ['not_sure'], when: { card: 'E06', any: ['check_requirements'] }, extra: true, testOnly: true },
  { id: 'EX_take_back', area: 'product-packaging', single: false, options: ['take_back', 'recycling', 'not_sure'], exclusive: ['not_sure'], when: { card: 'E06', any: ['take_back_or_recycling'] }, extra: true },
  { id: 'D01', area: 'data-privacy', single: false, options: ['privacy_review_and_advice', 'policies_and_agreements', 'ongoing_privacy_support', 'request_complaint_or_authority_notice', 'data_breach_or_suspected_incident', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'D05', area: 'data-privacy', single: false, options: ['sales_or_customer_service', 'staff_or_recruitment', 'marketing_or_advertising', 'website_or_app_analytics', 'client_services', 'other_activities', 'not_sure'], exclusive: ['not_sure'], when: { card: 'D01', any: ['privacy_review_and_advice', 'policies_and_agreements', 'ongoing_privacy_support'] } },
  { id: 'D10', area: 'data-privacy', single: false, options: ['request_from_an_individual', 'privacy_complaint', 'authority_notice', 'not_sure'], exclusive: ['not_sure'], when: { card: 'D01', any: ['request_complaint_or_authority_notice'] } },
  { id: 'D11', area: 'data-privacy', single: false, options: ['assess_a_suspected_incident', 'respond_to_an_incident', 'review_a_past_incident', 'not_sure'], exclusive: ['not_sure'], when: { card: 'D01', any: ['data_breach_or_suspected_incident'] } },
  { id: 'D07', area: 'data-privacy', single: false, options: ['website_or_app_privacy_notice', 'staff_or_recruitment_privacy_notice', 'client_or_supplier_data_agreements', 'internal_privacy_policies', 'not_sure'], exclusive: ['not_sure'], when: { card: 'D01', any: ['policies_and_agreements'] } },
  // Zusatzfrage der Fachpruefung (12.12.2026), nicht aus der Question Bank: sie
  // fuehrt zu einem vorhandenen Leistungscode, zu dem bisher keine Karte fuehrte.
  // Die Antwort erfasst den Unterstuetzungsbedarf und loest keine Pflicht aus.
  { id: 'DX_records', area: 'data-privacy', single: true, options: ['yes', 'no', 'not_sure'], exclusive: [], when: { card: 'D01', any: ['policies_and_agreements'] }, extra: true },
  { id: 'D08', area: 'data-privacy', single: false, options: ['create_new_documents', 'review_existing_documents', 'update_existing_documents', 'not_sure'], exclusive: ['not_sure'], when: { card: 'D01', any: ['policies_and_agreements'] } },
  { id: 'D09', area: 'data-privacy', single: false, options: ['day_to_day_privacy_advice', 'privacy_officer_dpo_support', 'review_and_maintain_policies_and', 'staff_training', 'not_sure'], exclusive: ['not_sure'], when: { card: 'D01', any: ['ongoing_privacy_support'] } },
  { id: 'D12', area: 'data-privacy', single: false, options: ['understand_privacy_requirements', 'review_current_privacy_practices', 'sharing_data_with_other_organizations', 'using_data_across_countries', 'new_product_or_project', 'not_sure'], exclusive: ['not_sure'], when: { card: 'D01', any: ['privacy_review_and_advice'] } },
  { id: 'D02', area: 'data-privacy', single: false, options: ['customers_or_potential_customers', 'website_or_app_users', 'employees_or_job_applicants', 'business_contacts_or_suppliers', 'people_whose_information_we_handle', 'other_people', 'not_sure'], exclusive: ['not_sure'], when: { card: 'D01', any: ['privacy_review_and_advice', 'policies_and_agreements', 'ongoing_privacy_support', 'request_complaint_or_authority_notice', 'data_breach_or_suspected_incident'] } },
  { id: 'D03', area: 'data-privacy', single: true, options: ['yes', 'no', 'not_sure'], exclusive: [], when: { card: 'D02', any: ['customers_or_potential_customers', 'website_or_app_users', 'employees_or_job_applicants', 'business_contacts_or_suppliers', 'people_whose_information_we_handle', 'other_people'] } },
  { id: 'D04', area: 'data-privacy', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'D02', any: ['customers_or_potential_customers', 'website_or_app_users', 'employees_or_job_applicants', 'business_contacts_or_suppliers', 'people_whose_information_we_handle', 'other_people'] }, countries: true },
  // DAT04 (Fachpruefung 22.12.2026): wohin die Daten gehen bzw. von wo
  // zugegriffen wird. Eigene Angabe, nie das Land der Unterstuetzung (D04)
  // oder der Aufenthaltsort der Personen. Nur im Testmodus.
  { id: 'DX_transfer', area: 'data-privacy', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: [{ card: 'D12', any: ['using_data_across_countries'] }, { card: 'D02', any: ['customers_or_potential_customers', 'website_or_app_users', 'employees_or_job_applicants', 'business_contacts_or_suppliers', 'people_whose_information_we_handle', 'other_people'] }], countries: true, extra: true, testOnly: true },
  // DAT04 (Freigabe 23.12.2026, nur Testmodus): Land der Unterstuetzung als eigene Frage.
  { id: 'DX_support', area: 'data-privacy', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'D12', any: ['using_data_across_countries'] }, countries: true, extra: true, testOnly: true },
  { id: 'D06', area: 'data-privacy', single: false, options: ['our_business', 'our_clients', 'jointly_with_another_organization', 'not_sure'], exclusive: ['not_sure'], when: [{ card: 'D05', any: ['client_services'] }, { card: 'D02', any: ['people_whose_information_we_handle'] }] },
  { id: 'M01', area: 'marketing-seo', single: false, options: ['cookies_and_tracking', 'email_sms_marketing', 'advertising_and_product_claims', 'influencers_affiliates_and_reviews', 'consent_and_opt_out_processes', 'search_and_ai_visibility_seo', 'notice_or_existing_issue', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'M03', area: 'marketing-seo', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['cookies_and_tracking', 'email_sms_marketing', 'advertising_and_product_claims', 'influencers_affiliates_and_reviews', 'consent_and_opt_out_processes', 'search_and_ai_visibility_seo', 'notice_or_existing_issue'] }, countries: true },
  { id: 'M09', area: 'marketing-seo', single: false, options: ['authority_notice', 'complaint_or_legal_demand', 'platform_warning_or_restriction', 'another_marketing_issue', 'not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['notice_or_existing_issue'] } },
  { id: 'M04', area: 'marketing-seo', single: true, options: ['website', 'app', 'both', 'not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['cookies_and_tracking'] } },
  { id: 'M05', area: 'marketing-seo', single: true, options: ['email', 'sms_text_messages', 'both', 'not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['email_sms_marketing'] } },
  { id: 'M06', area: 'marketing-seo', single: false, options: ['ads_and_social_media_content', 'claims_about_your_products', 'prices_discounts_and_offers', 'not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['advertising_and_product_claims'] } },
  { id: 'M07', area: 'marketing-seo', single: false, options: ['influencer_promotions', 'affiliate_marketing', 'customer_reviews_or_testimonials', 'not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['influencers_affiliates_and_reviews'] } },
  { id: 'M08', area: 'marketing-seo', single: false, options: ['collecting_consent', 'recording_or_managing_consent_choices', 'unsubscribes_or_opt_outs', 'not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['consent_and_opt_out_processes'] } },
  { id: 'M10', area: 'marketing-seo', single: true, options: ['search_engines_seo', 'ai_answers_geo', 'both', 'not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['search_and_ai_visibility_seo'] } },
  { id: 'M02', area: 'marketing-seo', single: false, options: ['review_and_advice', 'setup_and_improvements', 'ongoing_support', 'issue_or_notice', 'not_sure'], exclusive: ['not_sure'], when: { card: 'M01', any: ['cookies_and_tracking', 'email_sms_marketing', 'advertising_and_product_claims', 'influencers_affiliates_and_reviews', 'consent_and_opt_out_processes', 'search_and_ai_visibility_seo', 'notice_or_existing_issue'] } },
  { id: 'C01', area: 'corporate-structure', single: false, options: ['new_company_formation', 'register_an_existing_company_in', 'update_company_details_or_structure', 'company_filings_and_ongoing_support', 'close_a_company', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'C02', area: 'corporate-structure', single: false, options: ['need_advice_on_where_to_establish', 'not_decided_yet'], exclusive: ['need_advice_on_where_to_establish', 'not_decided_yet'], when: { card: 'C01', any: ['new_company_formation'] }, countries: true },
  { id: 'C04', area: 'corporate-structure', single: false, options: ['not_decided_yet'], exclusive: ['not_decided_yet'], when: { card: 'C02', any: ['need_advice_on_where_to_establish', 'not_decided_yet'] }, countries: true },
  { id: 'C05', area: 'corporate-structure', single: true, options: ['individuals_one_or_more_people', 'companies_or_organizations', 'both_individuals_and_organizations', 'not_decided_yet'], exclusive: [], when: { card: 'C01', any: ['new_company_formation'] } },
  { id: 'C06', area: 'corporate-structure', single: true, options: ['yes', 'no', 'not_sure'], exclusive: [], when: { card: 'C05', any: ['individuals_one_or_more_people', 'companies_or_organizations', 'both_individuals_and_organizations'] }, also: { card: 'C02', any: [], country: true } },
  { id: 'C07', area: 'corporate-structure', single: false, options: ['need_advice_on_where_to_register', 'not_decided_yet'], exclusive: ['need_advice_on_where_to_register', 'not_decided_yet'], when: { card: 'C01', any: ['register_an_existing_company_in'] }, countries: true },
  { id: 'C08', area: 'corporate-structure', single: true, options: ['not_started', 'in_progress', 'already_registered', 'not_sure'], exclusive: ['not_sure'], when: { card: 'C01', any: ['register_an_existing_company_in'] } },
  { id: 'C09', area: 'corporate-structure', single: false, options: ['registered_name_or_address', 'ownership_or_shares', 'directors_or_management', 'company_type_or_structure', 'other_company_details', 'not_sure'], exclusive: ['not_sure'], when: { card: 'C01', any: ['update_company_details_or_structure'] } },
  { id: 'C10', area: 'corporate-structure', single: false, options: ['ongoing_filings', 'company_records_or_registers', 'registered_address_or_agent_services', 'company_administration_secretarial_support', 'not_sure'], exclusive: ['not_sure'], when: { card: 'C01', any: ['company_filings_and_ongoing_support'] } },
  { id: 'C11', area: 'corporate-structure', single: false, options: ['start_or_add_filing_support', 'change_provider_take_over_filings', 'resolve_a_filing_issue', 'not_sure'], exclusive: ['not_sure'], when: { card: 'C10', any: ['ongoing_filings'] } },
  { id: 'C12', area: 'corporate-structure', single: false, options: ['late_or_missed_filing', 'incorrect_or_rejected_filing', 'notice_or_penalty', 'not_sure'], exclusive: ['not_sure'], when: { card: 'C11', any: ['resolve_a_filing_issue'] } },
  // COR04 (Freigabe 23.12.2026, nur Testmodus): Meldeart und Meldeland, getrennt vom Markt.
  { id: 'CX_filing', area: 'corporate-structure', single: false, options: ['annual_accounts', 'annual_register_filing', 'beneficial_owners', 'other_filing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'C10', any: ['ongoing_filings'] }, extra: true, testOnly: true },
  { id: 'CL_ongoing_filings', area: 'corporate-structure', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'C10', any: ['ongoing_filings'] }, countries: true, extra: true, copy: 'CL', topic: { card: 'C10', option: 'ongoing_filings' }, testOnly: true },
  { id: 'C13', area: 'corporate-structure', single: true, options: ['registered_address', 'registered_agent', 'both', 'not_sure'], exclusive: [], when: { card: 'C10', any: ['registered_address_or_agent_services'] } },
  // Land je Leistung (Fachpruefung, 12.12.2026): Registrierungsadresse und
  // Registered Agent sind getrennte Leistungen; "Both" fragt beide Laender
  // einzeln. Auch die Schliessung fragt ihr Land selbst, statt es von einer
  // anderen Leistung zu uebernehmen.
  { id: 'CL_registered_address', area: 'corporate-structure', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'C13', any: ['registered_address', 'both'] }, countries: true, extra: true, copy: 'CL', topic: { card: 'C13', option: 'registered_address' } },
  { id: 'CL_registered_agent', area: 'corporate-structure', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'C13', any: ['registered_agent', 'both'] }, countries: true, extra: true, copy: 'CL', topic: { card: 'C13', option: 'registered_agent' } },
  { id: 'C14', area: 'corporate-structure', single: true, options: ['a_company', 'a_branch_or_local_registration', 'not_sure'], exclusive: ['not_sure'], when: { card: 'C01', any: ['close_a_company'] } },
  { id: 'C15', area: 'corporate-structure', single: true, options: ['yes', 'no', 'not_sure'], exclusive: [], when: { card: 'C14', any: ['a_company'] } },
  { id: 'CL_close_a_company', area: 'corporate-structure', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'C01', any: ['close_a_company'] }, countries: true, extra: true, copy: 'CL', topic: { card: 'C01', option: 'close_a_company' } },
  { id: 'R01', area: 'product-compliance', single: false, options: ['review_and_advice', 'testing_certification_and_approvals', 'product_registrations_and_compliance_documents', 'labels_warnings_and_instructions', 'responsible_person_local_representative', 'product_issue_notice_or_recall', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'R02', area: 'product-compliance', single: false, options: ['electrical_or_electronic_products', 'batteries', 'toys_or_children_s_products', 'cosmetics_or_personal_care', 'food_drinks_or_supplements', 'clothing_textiles_or_footwear', 'household_products_or_furniture', 'chemicals_or_cleaning_products', 'machinery_or_industrial_products', 'medical_or_healthcare_products', 'other_products', 'not_sure'], more: ['household_products_or_furniture', 'chemicals_or_cleaning_products', 'machinery_or_industrial_products', 'medical_or_healthcare_products', 'other_products'], exclusive: ['not_sure'], when: { card: 'R01', any: ['review_and_advice', 'testing_certification_and_approvals', 'product_registrations_and_compliance_documents', 'labels_warnings_and_instructions', 'responsible_person_local_representative', 'product_issue_notice_or_recall'] } },
  { id: 'R03', area: 'product-compliance', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'R01', any: ['review_and_advice', 'testing_certification_and_approvals', 'product_registrations_and_compliance_documents', 'labels_warnings_and_instructions', 'responsible_person_local_representative', 'product_issue_notice_or_recall'] }, countries: true },
  // Zusatzfrage der Fachpruefung (12.12.2026), nicht aus der Question Bank: sie
  // fuehrt zu einem vorhandenen Leistungscode, zu dem bisher keine Karte fuehrte.
  // Die Antwort erfasst den Unterstuetzungsbedarf und loest keine Pflicht aus.
  // Nur, wenn bei R03 ein EU-Land gewaehlt ist; dass es um Verbraucherprodukte
  // geht, sagt der Fragetext.
  // GPSR (Fachpruefung, 12.12.2026): ein EU-Land allein reicht nicht. Steht
  // aus der Kundengruppe fest, dass an Verbraucher verkauft wird, gilt das;
  // sonst klaert eine Vorfrage die Verbrauchernutzung. "Nicht sicher" fuehrt
  // nicht zur GPSR-Frage.
  { id: 'RX_consumer', area: 'product-compliance', single: true, options: ['yes', 'no', 'not_sure'], exclusive: [], when: { card: 'R03', any: [], eu: true }, unlessFact: ['cu:consumers', 'cu:both'], extra: true },
  { id: 'RX_gpsr', area: 'product-compliance', single: true, options: ['yes', 'no', 'not_sure'], exclusive: [], when: [{ card: 'RX_consumer', any: ['yes'] }, { card: 'R03', any: [], eu: true, fact: ['cu:consumers', 'cu:both'] }], extra: true },
  { id: 'R04', area: 'product-compliance', single: false, options: ['sell_other_brands', 'sell_under_our_own_brand', 'manufacture_products', 'source_products_from_another_country', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R01', any: ['review_and_advice', 'testing_certification_and_approvals', 'product_registrations_and_compliance_documents', 'labels_warnings_and_instructions', 'responsible_person_local_representative', 'product_issue_notice_or_recall'] } },
  { id: 'R05', area: 'product-compliance', single: true, options: ['all_of_them', 'some_of_them', 'none_of_them', 'not_sure'], exclusive: [], when: { card: 'R01', any: ['review_and_advice', 'testing_certification_and_approvals', 'product_registrations_and_compliance_documents', 'labels_warnings_and_instructions', 'responsible_person_local_representative', 'product_issue_notice_or_recall'] } },
  { id: 'R10', area: 'product-compliance', single: false, options: ['safety_concern_or_reported_incident', 'authority_notice_or_investigation', 'marketplace_compliance_request_or_restriction', 'withdrawal_or_recall', 'another_product_issue', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R01', any: ['product_issue_notice_or_recall'] } },
  { id: 'R06', area: 'product-compliance', single: false, options: ['identify_required_tests_or_approvals', 'arrange_or_carry_out_testing', 'review_existing_reports_or_certificates', 'certification_or_approval_applications', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R01', any: ['testing_certification_and_approvals'] } },
  { id: 'R07', area: 'product-compliance', single: false, options: ['new_product_registrations', 'update_or_renew_registrations', 'create_compliance_documents', 'review_or_update_documents', 'change_provider_take_over_existing', 'resolve_an_issue', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R01', any: ['product_registrations_and_compliance_documents'] } },
  { id: 'R08', area: 'product-compliance', single: false, options: ['create_new_labels_or_instructions', 'review_or_update_existing_ones', 'translate_or_adapt_for_another', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R01', any: ['labels_warnings_and_instructions'] } },
  { id: 'R09', area: 'product-compliance', single: false, options: ['check_whether_one_is_needed', 'appoint_a_new_representative', 'change_an_existing_representative', 'review_current_arrangements', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R01', any: ['responsible_person_local_representative'] } },
  { id: 'R11', area: 'product-compliance', single: false, options: ['understand_requirements', 'review_current_compliance', 'assess_product_or_material_changes', 'prepare_for_another_market', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R01', any: ['review_and_advice'] } },
  { id: 'R12', area: 'product-compliance', single: false, options: ['medical_devices_or_equipment', 'tests_or_diagnostic_kits', 'medical_software_or_apps', 'medicines_or_pharmaceuticals', 'protective_equipment', 'other_healthcare_products', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R02', any: ['medical_or_healthcare_products'] } },
  { id: 'R13', area: 'product-compliance', single: false, options: ['general_food_or_drinks', 'food_dietary_supplements', 'infant_foods_or_specialist_nutrition', 'pet_food_or_animal_feed', 'other_food_or_feed_products', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R02', any: ['food_drinks_or_supplements'] } },
  { id: 'R14', area: 'product-compliance', single: false, options: ['sun_protection_spf', 'treating_or_preventing_a_condition', 'neither', 'not_sure'], exclusive: ['neither', 'not_sure'], when: { card: 'R02', any: ['cosmetics_or_personal_care'] } },
  { id: 'R15', area: 'product-compliance', single: false, options: ['toys_or_games', 'baby_care_or_nursery_products', 'children_s_furniture_or_equipment', 'children_s_clothing_or_accessories', 'other_children_s_products', 'not_sure'], exclusive: ['not_sure'], when: { card: 'R02', any: ['toys_or_children_s_products'] } },
  { id: 'R16', area: 'product-compliance', single: true, options: ['yes', 'no', 'not_sure'], exclusive: [], when: { card: 'R02', any: ['electrical_or_electronic_products'] } },
  { id: 'G01', area: 'logistics-customs', single: false, options: ['customs_clearance', 'import_export_review_and_advice', 'duties_product_classification_or_origin', 'shipping_freight', 'warehousing_fulfillment', 'shipment_or_customs_issue', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'G12', area: 'logistics-customs', single: false, options: ['shipment_delayed_or_held', 'missing_or_rejected_documents', 'disputed_duties_or_charges', 'customs_notice_inspection_or_penalty', 'lost_or_damaged_goods', 'another_issue', 'not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['shipment_or_customs_issue'] } },
  { id: 'G03', area: 'logistics-customs', single: true, options: ['one_off_shipment', 'recurring_shipments', 'both', 'not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['customs_clearance', 'shipping_freight'] } },
  { id: 'G04', area: 'logistics-customs', single: true, options: ['parcel_courier', 'freight', 'both', 'not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['shipping_freight'] } },
  { id: 'G05', area: 'logistics-customs', single: false, options: ['air', 'sea', 'ground', 'rail', 'need_advice_on_transport'], exclusive: ['need_advice_on_transport'], when: { card: 'G04', any: ['freight', 'both'] } },
  // Strecken (G02 der Question Bank, Vorgabe der Fachpruefung 12.12.2026):
  // gerichtete Paare Abgang → Ziel, mehrere je Anfrage, getrennt fuer Paket
  // und Fracht. Gespeichert als `@DE>UK`. Anbieter hinterlegen Strecken noch
  // nicht — die Angabe wird gezeigt, nie als bestaetigt gewertet.
  { id: 'G02_parcel', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G04', any: ['parcel_courier', 'both'] }, routes: true, extra: true, copy: 'G02R', topic: { card: 'G04', option: 'parcel_courier' } },
  { id: 'G02_freight', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G04', any: ['freight', 'both'] }, routes: true, extra: true, copy: 'G02R', topic: { card: 'G04', option: 'freight' } },
  { id: 'G06', area: 'logistics-customs', single: false, options: ['storage', 'order_fulfillment', 'marketplace_preparation', 'returns_handling', 'not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['warehousing_fulfillment'] } },
  { id: 'G07', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['warehousing_fulfillment'] }, countries: true },
  // Land je Logistikleistung (Vorgabe der Fachpruefung, 12.12.2026): G07 bleibt
  // das Lagerland. Jede weitere gewaehlte Leistung fragt ihr Land selbst — es
  // wird weder vom Lagerland noch von den Maerkten uebernommen. Paket und
  // Fracht fehlen: dort zaehlt die Strecke (Herkunft und Ziel), nicht ein Land.
  // Folgefrage der Fachpruefung (12.12.2026): Zollanmeldung und Zollvertretung
  // sind getrennte Leistungen; "Customs clearance" allein nennt keine von beiden.
  { id: 'GX_clearance', area: 'logistics-customs', single: false, options: ['customs_declarations', 'customs_representation', 'not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['customs_clearance'] }, extra: true },
  // Land je Zollleistung (Fachpruefung, 15.12.2026, G09): Anmeldung und
  // Vertretung bestaetigen ihr Land getrennt. Bei der Anmeldung stehen Ausfuhr
  // und Einfuhr fuer sich (Ausfuhranmeldung in DE, Vertretung bei der Einfuhr
  // im UK). Nichts davon kommt aus einer Versandstrecke. Die gemeinsame
  // Laenderfrage bleibt nur, solange die Leistung selbst offen ist.
  { id: 'GL_customs_clearance', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'GX_clearance', any: ['not_sure'] }, countries: true, copy: 'GL', topic: { card: 'G01', option: 'customs_clearance' } },
  { id: 'GX_declaration_direction', area: 'logistics-customs', single: false, options: ['export', 'import', 'not_sure'], exclusive: ['not_sure'], when: { card: 'GX_clearance', any: ['customs_declarations'] }, extra: true },
  { id: 'GL_declarations_export', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'GX_declaration_direction', any: ['export'] }, countries: true, copy: 'GL', topic: { card: 'GX_declaration_direction', option: 'export' } },
  { id: 'GL_declarations_import', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'GX_declaration_direction', any: ['import'] }, countries: true, copy: 'GL', topic: { card: 'GX_declaration_direction', option: 'import' } },
  { id: 'GL_customs_declarations', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'GX_declaration_direction', any: ['not_sure'] }, countries: true, copy: 'GL', topic: { card: 'GX_clearance', option: 'customs_declarations' } },
  // Richtung der Zollvertretung (Fachpruefung, 16.12.2026, G09): Einfuhr,
  // Ausfuhr, beides oder offen — eigens gefragt, nie aus einer Versandstrecke
  // und nie aus der Richtung der Anmeldung abgeleitet.
  { id: 'GX_representation_direction', area: 'logistics-customs', single: false, options: ['export', 'import', 'not_sure'], exclusive: ['not_sure'], when: { card: 'GX_clearance', any: ['customs_representation'] }, extra: true },
  // "Gleiche Laender uebernehmen" gibt es nur neben der Anmeldung; die
  // Zuordnung bleibt aenderbar (die Antwort schliesst eigene Laender aus,
  // nicht umgekehrt fest).
  { id: 'GL_customs_representation', area: 'logistics-customs', single: false, options: ['same_countries', 'not_sure'], exclusive: ['same_countries', 'not_sure'], optionWhen: { same_countries: { card: 'GX_clearance', any: ['customs_declarations'] } }, when: { card: 'GX_clearance', any: ['customs_representation'] }, countries: true, copy: 'GL', topic: { card: 'GX_clearance', option: 'customs_representation' } },
  { id: 'GL_import_export_review_and_advice', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['import_export_review_and_advice'] }, countries: true, copy: 'GL', topic: { card: 'G01', option: 'import_export_review_and_advice' } },
  { id: 'GL_duties_product_classification_or_origin', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['duties_product_classification_or_origin'] }, countries: true, copy: 'GL', topic: { card: 'G01', option: 'duties_product_classification_or_origin' } },
  { id: 'GL_shipment_or_customs_issue', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['shipment_or_customs_issue'] }, countries: true, copy: 'GL', topic: { card: 'G01', option: 'shipment_or_customs_issue' } },
  { id: 'GL_order_fulfillment', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G06', any: ['order_fulfillment'] }, countries: true, copy: 'GL', topic: { card: 'G06', option: 'order_fulfillment' } },
  { id: 'GL_marketplace_preparation', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G06', any: ['marketplace_preparation'] }, countries: true, copy: 'GL', topic: { card: 'G06', option: 'marketplace_preparation' } },
  { id: 'GL_returns_handling', area: 'logistics-customs', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'G06', any: ['returns_handling'] }, countries: true, copy: 'GL', topic: { card: 'G06', option: 'returns_handling' } },
  { id: 'G08', area: 'logistics-customs', single: false, options: ['batteries_or_battery_powered_products', 'chemicals_aerosols_or_flammable_liquids', 'temperature_controlled_handling', 'oversized_or_heavy_goods', 'none_of_these', 'not_sure'], exclusive: ['none_of_these', 'not_sure'], when: { card: 'G01', any: ['shipping_freight', 'warehousing_fulfillment'] } },
  { id: 'G10', area: 'logistics-customs', single: false, options: ['customs_product_codes_hs_codes', 'customs_duties_and_import_tax', 'customs_value', 'origin_or_trade_agreements', 'duty_relief_or_refunds', 'not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['duties_product_classification_or_origin'] } },
  { id: 'G11', area: 'logistics-customs', single: false, options: ['requirements', 'registrations_licenses_or_permits', 'documents_or_processes', 'local_importer_exporter_support', 'review_current_arrangements', 'not_sure'], exclusive: ['not_sure'], when: { card: 'G01', any: ['import_export_review_and_advice'] } },
  { id: 'J01', area: 'legal-advisory', single: false, options: ['trademarks_and_intellectual_property', 'contracts_and_agreements', 'employment_workplace', 'business_disputes_or_claims', 'company_transactions_or_ownership', 'commercial_property_or_leases', 'regulatory_advice_or_authority_notices', 'notary_services_and_document_authentication', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'J04', area: 'legal-advisory', single: false, options: ['trademarks_names_logos_or_brands', 'patents_inventions', 'design_rights_product_appearance', 'copyright_content_or_software', 'trade_secrets_confidential_know_how', 'other_intellectual_property', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['trademarks_and_intellectual_property'] } },
  { id: 'J03_trademarks_and_intellectual_property', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'applications_or_registrations', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['trademarks_and_intellectual_property'] }, copy: 'J03', topic: { card: 'J01', option: 'trademarks_and_intellectual_property' } },
  // J05 (Question Bank): Stand der Anmeldung oder des Rechts, nur wenn bei
  // Marken & IP "Applications or registrations" gewaehlt ist. Die Auswahl je
  // Recht und Land ("Different stages" als eigene Zeilen) ist noch nicht
  // gebaut: die Antwort bleibt eine Angabe fuer das ganze Anliegen.
  { id: 'J05', area: 'legal-advisory', single: true, options: ['new_application', 'application_in_progress', 'existing_registration_or_granted_right', 'different_stages', 'not_sure'], exclusive: [], when: { card: 'J03_trademarks_and_intellectual_property', any: ['applications_or_registrations'] } },
  { id: 'J02_trademarks_and_intellectual_property', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['trademarks_and_intellectual_property'] }, countries: true, copy: 'J02', topic: { card: 'J01', option: 'trademarks_and_intellectual_property' } },
  { id: 'J06', area: 'legal-advisory', single: false, options: ['customer_or_supplier', 'employment_or_contractor', 'distribution_agency_or_franchise', 'confidentiality_or_intellectual_property', 'company_ownership_or_investment', 'website_or_app_terms', 'other_agreements', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['contracts_and_agreements'] } },
  // Vertraege: die Taetigkeit wird je gewaehlter Vertragsart gefragt (Vorgabe der
  // Fachpruefung, 12.12.2026) — eine Vertragspruefung ist kein Treffer fuer eine
  // Vertragserstellung, und beides kann je Vertragsart verschieden sein. Ohne
  // Vertragsart ("Not sure" in J06) bleibt die eine Frage zum Thema.
  { id: 'J03_contracts_and_agreements_customer_or_supplier', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J06', any: ['customer_or_supplier'] }, copy: 'J03', topic: { card: 'J06', option: 'customer_or_supplier' } },
  { id: 'J03_contracts_and_agreements_employment_or_contractor', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J06', any: ['employment_or_contractor'] }, copy: 'J03', topic: { card: 'J06', option: 'employment_or_contractor' } },
  { id: 'J03_contracts_and_agreements_distribution_agency_or_franchise', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J06', any: ['distribution_agency_or_franchise'] }, copy: 'J03', topic: { card: 'J06', option: 'distribution_agency_or_franchise' } },
  { id: 'J03_contracts_and_agreements_confidentiality_or_intellectual_property', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J06', any: ['confidentiality_or_intellectual_property'] }, copy: 'J03', topic: { card: 'J06', option: 'confidentiality_or_intellectual_property' } },
  { id: 'J03_contracts_and_agreements_company_ownership_or_investment', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J06', any: ['company_ownership_or_investment'] }, copy: 'J03', topic: { card: 'J06', option: 'company_ownership_or_investment' } },
  { id: 'J03_contracts_and_agreements_website_or_app_terms', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J06', any: ['website_or_app_terms'] }, copy: 'J03', topic: { card: 'J06', option: 'website_or_app_terms' } },
  { id: 'J03_contracts_and_agreements_other_agreements', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J06', any: ['other_agreements'] }, copy: 'J03', topic: { card: 'J06', option: 'other_agreements' } },
  { id: 'J03_contracts_and_agreements', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J06', any: ['not_sure'] }, copy: 'J03', topic: { card: 'J01', option: 'contracts_and_agreements' } },
  { id: 'J02_contracts_and_agreements', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['contracts_and_agreements'] }, countries: true, copy: 'J02', topic: { card: 'J01', option: 'contracts_and_agreements' } },
  { id: 'J07', area: 'legal-advisory', single: false, options: ['contracts_or_policies', 'employee_or_contractor_arrangements', 'dismissal_or_restructuring', 'workplace_complaints_or_disputes', 'cross_border_or_remote_work', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['employment_workplace'] } },
  { id: 'J03_employment_workplace', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['employment_workplace'] }, copy: 'J03', topic: { card: 'J01', option: 'employment_workplace' } },
  { id: 'J02_employment_workplace', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['employment_workplace'] }, countries: true, copy: 'J02', topic: { card: 'J01', option: 'employment_workplace' } },
  { id: 'J08', area: 'legal-advisory', single: false, options: ['discussions_or_negotiations', 'formal_demand_or_complaint', 'mediation_or_arbitration', 'court_or_tribunal_proceedings', 'no_steps_taken_yet', 'not_sure'], exclusive: ['not_sure', 'no_steps_taken_yet'], when: { card: 'J01', any: ['business_disputes_or_claims'] } },
  { id: 'J09', area: 'legal-advisory', single: true, options: ['pursue_a_claim', 'respond_to_a_claim', 'both', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['business_disputes_or_claims'] } },
  { id: 'J03_business_disputes_or_claims', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['business_disputes_or_claims'] }, copy: 'J03', topic: { card: 'J01', option: 'business_disputes_or_claims' } },
  { id: 'J02_business_disputes_or_claims', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['business_disputes_or_claims'] }, countries: true, copy: 'J02', topic: { card: 'J01', option: 'business_disputes_or_claims' } },
  { id: 'J10', area: 'legal-advisory', single: false, options: ['buy_or_sell_a_business', 'investment_or_fundraising', 'shareholder_or_owner_arrangements', 'restructure_or_reorganize', 'directors_responsibilities_or_company_decisions', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['company_transactions_or_ownership'] } },
  { id: 'J03_company_transactions_or_ownership', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'applications_or_registrations', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['company_transactions_or_ownership'] }, copy: 'J03', topic: { card: 'J01', option: 'company_transactions_or_ownership' } },
  { id: 'J02_company_transactions_or_ownership', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['company_transactions_or_ownership'] }, countries: true, copy: 'J02', topic: { card: 'J01', option: 'company_transactions_or_ownership' } },
  { id: 'J11', area: 'legal-advisory', single: false, options: ['lease_or_rent_premises', 'buy_or_sell_property', 'development_or_permitted_use', 'property_dispute', 'other_commercial_property_work', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['commercial_property_or_leases'] } },
  { id: 'J03_commercial_property_or_leases', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['commercial_property_or_leases'] }, copy: 'J03', topic: { card: 'J01', option: 'commercial_property_or_leases' } },
  { id: 'J02_commercial_property_or_leases', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['commercial_property_or_leases'] }, countries: true, copy: 'J02', topic: { card: 'J01', option: 'commercial_property_or_leases' } },
  { id: 'J12', area: 'legal-advisory', single: false, options: ['understand_or_review_requirements', 'licenses_permits_or_authorizations', 'authority_notice', 'inspection_or_investigation', 'enforcement_or_appeal', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['regulatory_advice_or_authority_notices'] } },
  { id: 'J03_regulatory_advice_or_authority_notices', area: 'legal-advisory', single: false, options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'applications_or_registrations', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['regulatory_advice_or_authority_notices'] }, copy: 'J03', topic: { card: 'J01', option: 'regulatory_advice_or_authority_notices' } },
  { id: 'J02_regulatory_advice_or_authority_notices', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['regulatory_advice_or_authority_notices'] }, countries: true, copy: 'J02', topic: { card: 'J01', option: 'regulatory_advice_or_authority_notices' } },
  { id: 'J13', area: 'legal-advisory', single: false, options: ['notarize_signatures_or_documents', 'certify_copies', 'notarial_deeds_or_transactions', 'apostille_or_legalization_support', 'not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['notary_services_and_document_authentication'] } },
  // J14 (Question Bank): Herkunft und Verwendungsland der Dokumente als
  // gerichtete Paare — dieselbe Eingabe wie bei Strecken, mit eigenen Worten.
  // Ein Unterstuetzungsland ersetzt weder Herkunft noch Verwendungsland. Aus
  // den Antworten folgt nicht, ob eine Apostille noetig oder ausreichend ist.
  { id: 'J14', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J13', any: ['apostille_or_legalization_support'] }, routes: true, routeCopy: 'docRoute' },
  { id: 'J02_notary_services_and_document_authentication', area: 'legal-advisory', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'J01', any: ['notary_services_and_document_authentication'] }, countries: true, copy: 'J02', topic: { card: 'J01', option: 'notary_services_and_document_authentication' } },
  { id: 'J15', area: 'legal-advisory', single: true, options: ['in_person', 'online_where_available', 'no_preference'], exclusive: [], when: { card: 'J13', any: ['notarize_signatures_or_documents', 'notarial_deeds_or_transactions'] } },
  { id: 'J16', area: 'legal-advisory', single: false, options: ['not_sure_yet'], exclusive: ['not_sure_yet'], when: { card: 'J15', any: ['online_where_available'] }, countries: true },
  { id: 'H01', area: 'environment', single: false, options: ['chemicals_or_raw_materials', 'formulated_products', 'finished_products_or_components', 'not_sure'], exclusive: ['not_sure'], when: null },
  { id: 'H02', area: 'environment', single: false, options: ['not_sure'], exclusive: ['not_sure'], when: { card: 'H01', any: ['chemicals_or_raw_materials', 'formulated_products', 'finished_products_or_components'] }, countries: true },
  { id: 'H03', area: 'environment', single: false, options: ['review_and_advice', 'registrations_or_notifications', 'substance_restrictions_or_product_checks', 'safety_data_sheets_hazard_labels', 'local_representative', 'ongoing_reporting_or_updates', 'authority_notice_or_existing_issue', 'not_sure'], exclusive: ['not_sure'], when: null },
  // Zusatzfrage der Fachpruefung (12.12.2026): um welches Regelwerk es geht.
  // Mehrere Themen sind waehlbar; "Anderes" und "Nicht sicher" fuehren zu keinem
  // der drei Codes (WEEE, Batterien, REACH).
  { id: 'HX_topic', area: 'environment', single: false, options: ['weee', 'batteries', 'reach', 'other', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['review_and_advice', 'registrations_or_notifications', 'substance_restrictions_or_product_checks', 'safety_data_sheets_hazard_labels', 'local_representative', 'ongoing_reporting_or_updates', 'authority_notice_or_existing_issue'] }, extra: true },
  { id: 'H04', area: 'environment', single: false, options: ['produce_chemicals_or_raw_materials', 'blend_or_formulate_products', 'make_finished_products_or_components', 'source_from_another_country', 'sell_or_distribute', 'use_in_our_own_operations', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['registrations_or_notifications', 'local_representative'] } },
  { id: 'H11', area: 'environment', single: false, options: ['registration_or_reporting', 'safety_data_sheet_or_label', 'restricted_substance_concern', 'authority_notice_inspection_or_investigation', 'product_or_shipment_restriction', 'another_chemical_issue', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['authority_notice_or_existing_issue'] } },
  { id: 'H05', area: 'environment', single: false, options: ['new_filing', 'continue_work_in_progress', 'update_or_maintain_a_filing', 'change_provider_take_over_existing', 'resolve_an_issue', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['registrations_or_notifications'] } },
  { id: 'H06', area: 'environment', single: false, options: ['check_applicable_restrictions', 'review_supplier_documents_or_declarations', 'arrange_testing_or_review_results', 'assess_product_or_material_changes', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['substance_restrictions_or_product_checks'] } },
  { id: 'H07', area: 'environment', single: true, options: ['safety_data_sheets', 'hazard_labels', 'both', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['safety_data_sheets_hazard_labels'] } },
  { id: 'H08', area: 'environment', single: false, options: ['create_new_materials', 'review_or_update_existing_materials', 'translate_or_adapt_for_another', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H07', any: ['safety_data_sheets', 'hazard_labels', 'both', 'not_sure'] } },
  { id: 'H09', area: 'environment', single: false, options: ['check_whether_one_is_needed', 'appoint_a_new_representative', 'change_an_existing_representative', 'review_current_arrangements', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['local_representative'] } },
  { id: 'H10', area: 'environment', single: false, options: ['filings_or_reporting', 'registration_updates', 'safety_data_sheet_or_label', 'supplier_or_customer_compliance_requests', 'monitor_rule_changes_or_ongoing', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['ongoing_reporting_or_updates'] } },
  { id: 'H12', area: 'environment', single: false, options: ['understand_requirements', 'review_current_arrangements', 'new_or_changed_product_or', 'new_market', 'not_sure'], exclusive: ['not_sure'], when: { card: 'H03', any: ['review_and_advice'] } },
];

const BY_ID = new Map(DOMAIN_CARDS.map((c) => [c.id, c]));
export const domainCard = (step: string): DomainCard | undefined => BY_ID.get(step.replace(/^q_/, ''));

/** Frage-ID, unter der die Texte einer Karte stehen. */
export const qCopyId = (id: string): string => BY_ID.get(id)?.copy ?? id;

type Translate = (key: string, options?: Record<string, unknown>) => string;
/** Fragetext einer Fachfrage. `ns` ist ein Namensraum-Praefix wie "home:". */
export function qTitle(t: Translate, id: string, ns = '', selected?: ReadonlySet<string>): string {
  const card = BY_ID.get(id);
  const copy = card?.copy ?? id;
  // Haengt die Frage an einem zuvor gewaehlten Land (C06: Gruendungsland),
  // nennt der Titel es — "das Gruendungsland" allein laesst offen, welches.
  // Ohne Auswahl (Zusammenfassung an der Risk Map) bleibt der neutrale Titel.
  if (card?.also?.country && selected) {
    const prefix = `q_${card.also.card}:@`;
    const names = [...selected].filter((x) => x.startsWith(prefix))
      .map((x) => countryName(x.slice(prefix.length), i18n.resolvedLanguage || 'en'));
    if (names.length) return t(`${ns}wizard.steps.q_${copy}.titleIn`, { countries: names.join(', ') });
  }
  if (!card?.topic) return t(`${ns}wizard.steps.q_${copy}.title`);
  return t(`${ns}wizard.steps.q_${copy}.titleFor`, { topic: t(`${ns}wizard.cards.q_${card.topic.card}_${card.topic.option}.title`) });
}
/** Antworttext einer Fachfrage; bei Karten je Thema mit dem Thema davor,
 *  damit gleiche Antworten zweier Themen unterscheidbar bleiben. */
/** Antworten, die ohne ihre Frage nichts sagen (Befund der Fachpruefung,
 *  14.12.2026: dreimal nur "Both" in der Zusammenfassung). "Both" nennt die
 *  beiden Antworten, die es meint; "Yes"/"No" stehen hinter ihrer Frage. */
const BARE_ANSWERS = new Set(['yes', 'no']);
function bareAnswerLabel(t: Translate, card: DomainCard | undefined, id: string, option: string, ns: string): string | null {
  if (!card) return null;
  const copyId = card.copy ?? id;
  const title = (o: string) => t(`${ns}wizard.cards.q_${copyId}_${o}.title`);
  if (option === 'both') {
    const parts = card.options.filter((o) => o !== 'both' && o !== 'not_sure' && !card.exclusive.includes(o));
    return parts.length === 2 ? t(`${ns}wizard.review.bothOf`, { a: title(parts[0]), b: title(parts[1]) }) : null;
  }
  if (BARE_ANSWERS.has(option)) return t(`${ns}wizard.review.questionAnswer`, { question: qTitle(t, id, ns), answer: title(option) });
  return null;
}

/** Die Antwort allein, ohne das Thema der Frage davor — fuer Flaechen, die
 *  den Fragetitel (und damit das Thema) schon nennen. */
export function qAnswerText(t: Translate, id: string, option: string, ns = ''): string {
  const card = BY_ID.get(id);
  const lang = i18n.resolvedLanguage || 'en';
  return isRouteOption(option)
    ? `${countryName(routeOf(option).from, lang)} → ${countryName(routeOf(option).to, lang)}`
    : isCountryOption(option)
    ? countryName(option.slice(1), lang)
    : bareAnswerLabel(t, card, id, option, ns) ?? t(`${ns}wizard.cards.q_${card?.copy ?? id}_${option}.title`);
}

export function qAnswerLabel(t: Translate, id: string, option: string, ns = ''): string {
  const card = BY_ID.get(id);
  const answer = qAnswerText(t, id, option, ns);
  if (!card?.topic) return answer;
  return t(`${ns}wizard.review.topicAnswer`, { topic: t(`${ns}wizard.cards.q_${card.topic.card}_${card.topic.option}.title`), answer });
}

/** Die Antworten einer Karte, die nach der bisherigen Auswahl angeboten werden. */
export function offeredOptions(card: Pick<DomainCard, 'options' | 'optionWhen'>, selected: ReadonlySet<string>): readonly string[] {
  if (!card.optionWhen) return card.options;
  return card.options.filter((o) => optionHolds(card.optionWhen![o], selected));
}
const optionHolds = (w: OptionCondition | undefined, selected: ReadonlySet<string>) =>
  !w || w.any.some((x) => selected.has(qAnswerId(w.card, x))) || !!w.codes?.some((code) => selected.has(qAnswerId(w.card, `@${code}`)));
/** Eine gespeicherte Antwort zaehlt nur, solange sie noch angeboten wird:
 *  faellt das Land weg, an dem sie haengt, loest sie keine Folgefrage aus
 *  und steht nicht mehr in der Zusammenfassung. */
const optionCounts = (cardId: string, option: string, selected: ReadonlySet<string>) =>
  selected.has(qAnswerId(cardId, option)) && optionHolds(BY_ID.get(cardId)?.optionWhen?.[option], selected);

/** Die Bedingungen einer Karte als Liste; leer heisst: gehoert fest zum Bereich. */
export function conditionsOf(card: Pick<DomainCard, 'when'>): readonly DomainCondition[] {
  const w = card.when;
  if (!w) return [];
  return Array.isArray(w) ? (w as readonly DomainCondition[]) : [w as DomainCondition];
}

/** Die Fachfragen eines Bereichs, die nach der bisherigen Auswahl gestellt
 *  werden — in der Reihenfolge der Seite. Eine Folgefrage zaehlt nur, wenn
 *  ihre Ausgangsfrage selbst gestellt wird. */
export function domainStepsFor(area: string, selected: ReadonlySet<string>): QStep[] {
  const asked = new Set<string>();
  for (const c of DOMAIN_CARDS) {
    if (c.area !== area) continue;
    const ws = conditionsOf(c);
    const codesAt = (card: string) => { const pre = qAnswerId(card, '@'); return [...selected].filter((id) => id.startsWith(pre)).map((id) => id.slice(pre.length)); };
    const holds = (w: DomainCondition) => asked.has(w.card)
      && (!w.fact || w.fact.some((f) => selected.has(f)))
      && (w.any.some((o) => optionCounts(w.card, o, selected))
        || (!!w.country && codesAt(w.card).length > 0)
        || (!!w.atLeast && codesAt(w.card).length >= w.atLeast)
        || (!!w.eu && codesAt(w.card).some((code) => EU27.has(code))));
    if (c.unlessFact?.some((f) => selected.has(f))) continue;
    if (c.testOnly && !testCardsOn()) continue;
    if ((!ws.length || ws.some(holds)) && (!c.also || holds(c.also))) asked.add(c.id);
  }
  return [...asked].map(qStep);
}

/** Gespeicherte Antworten (`details.domainAnswers`) als Auswahl des Wizards. */
export function selectionOfDomainAnswers(answers: Record<string, string[]> | undefined): Set<string> {
  const out = new Set<string>();
  for (const [id, values] of Object.entries(answers ?? {})) {
    const card = BY_ID.get(id);
    if (!card || !Array.isArray(values)) continue;
    for (const v of values) if (card.options.includes(v) || (card.countries && isCountryOption(v)) || (card.routes && isRouteOption(v))) out.add(qAnswerId(id, v));
  }
  // Bis Build 1 gab es J03 einmal fuer alle Themen. Eine so gespeicherte
  // Antwort gilt fuer jedes gewaehlte Thema weiter, soweit sie dort zulaessig
  // ist und das Thema noch keine eigene Antwort hat.
  const legacy = answers?.J03;
  if (Array.isArray(legacy)) {
    for (const card of DOMAIN_CARDS) {
      if (card.copy !== 'J03' || !card.topic || answers?.[card.id]) continue;
      if (!out.has(qAnswerId(card.topic.card, card.topic.option))) continue;
      for (const v of legacy) if (card.options.includes(v)) out.add(qAnswerId(card.id, v));
    }
  }
  return out;
}

/** Je gewaehltem Bereich: welche seiner Fachfragen noch ohne Antwort sind.
 *  Bereiche ohne offene Frage fehlen. Reihenfolge wie `categories`. */
/** Die gewaehlten Antworten einer Karte: bei einer Laenderfrage zuerst die
 *  Laender (`@Code`), dann die Antworten ohne Land. */
function pickedOptions(card: DomainCard, selected: ReadonlySet<string>): string[] {
  const pre = qAnswerId(card.id, '@');
  const countries = card.countries || card.routes ? [...selected].filter((id) => id.startsWith(pre)).map((id) => id.slice(pre.length - 1)) : [];
  return [...countries, ...card.options.filter((o) => optionCounts(card.id, o, selected))];
}

export function openDomainSteps(
  categories: readonly string[] | undefined,
  answers: Record<string, string[]> | undefined,
  facts: readonly string[] = [],
): Array<{ area: string; open: QStep[] }> {
  const selected = new Set([...selectionOfDomainAnswers(answers), ...facts]);
  const out: Array<{ area: string; open: QStep[] }> = [];
  for (const area of categories ?? []) {
    const open = domainStepsFor(area, selected).filter((k) => {
      const card = domainCard(k)!;
      return pickedOptions(card, selected).length === 0;
    });
    if (open.length) out.push({ area, open });
  }
  return out;
}

/** Je gewaehltem Bereich die beantworteten Fachfragen mit ihren Antworten. */
export function answeredDomainSteps(
  categories: readonly string[] | undefined,
  answers: Record<string, string[]> | undefined,
  facts: readonly string[] = [],
): Array<{ area: string; cards: Array<{ id: string; options: string[] }> }> {
  const selected = new Set([...selectionOfDomainAnswers(answers), ...facts]);
  const out: Array<{ area: string; cards: Array<{ id: string; options: string[] }> }> = [];
  for (const area of categories ?? []) {
    const cards = domainStepsFor(area, selected)
      .map((k) => domainCard(k)!)
      .map((c) => ({ id: c.id, options: pickedOptions(c, selected) }))
      .filter((c) => c.options.length > 0);
    if (cards.length) out.push({ area, cards });
  }
  return out;
}
