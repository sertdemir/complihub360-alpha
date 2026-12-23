// ─── Angaben je Leistung, die das Matching spaeter pruefen soll ─────────────
//
// Beta-Feedback der Mitgruenderin (12.12.2026): Eine bestaetigte Leistung im
// Land sagt nicht, fuer welche Personengruppe, welches Dokument oder welche
// Handlung der Anbieter sie uebernimmt. Diese Angaben stehen jetzt je
// Leistung im Anbieterprofil (Migration 20261212000000).
//
// Die Werte sind dieselben Schluessel, die der Wizard als Antwort speichert —
// `card` nennt die Karte, deren Beschriftung die Oberflaeche wiederverwendet
// (home:wizard.cards.q_<card>_<option>). So fragt der Anbieter-Dossier in
// denselben Worten wie der Wizard, und ein spaeterer Abgleich braucht keine
// Uebersetzungstabelle.
//
// NICHT hier: das Matching. Es liest diese Felder noch nicht; ein angefragtes
// Detail bleibt "nicht pruefbar". Eine Angabe des Anbieters ist eine Angabe,
// keine Bestaetigung — bei einer freigegebenen Leistung geht sie deshalb erst
// durch die Pruefung (changeControl.ts, Wirkung 'hold').

export const DETAIL_FIELD_NAMES = ['actions', 'people_groups', 'document_types', 'product_groups', 'subtopics', 'delivery_modes', 'transport_modes', 'document_actions'] as const;
export type DetailField = typeof DETAIL_FIELD_NAMES[number];

/** `pair`: das Feld traegt Paare `<a>:<b>` — `a` ist eine Antwort der Karte
 *  `card`, `b` eine der Karte `pair.card`. Die Oberflaeche beschriftet beide
 *  Teile mit den Worten ihrer Karte. */
export interface DetailSpec {
    field: DetailField; card: string; options: string[]; pair?: { card: string };
    /** Nur fuer diese Leistungscodes (Fachpruefung, 22.12.2026): eine Angabe
     *  zur Pruefung bestaetigt nichts zur Unterlagenerstellung. Ein Feld mit
     *  `codes` geht fuer diese Codes einem allgemeinen Feld gleichen Namens vor. */
    codes?: string[];
    /** Weitere Karten, deren Antworten dieses Feld beantwortet. */
    alsoCards?: string[];
    /** Vorbereitet, nur im isolierten Testmodus (MATCH_TEST_MODE=1): im
     *  Katalog und beim Speichern nur dort, in der Produktion unsichtbar. */
    prepared?: true;
    /** Fehlt die Angabe, bleibt ein sonst passender Anbieter Teiltreffer — nie
     *  "passt nicht" (Vorgabe der Fachpruefung fuer Stoff- und Personengruppen). */
    decisive?: false;
}

/** Laender, fuer die ein Anbieter Datenuebermittlungen begleiten kann (DAT04).
 *  Werte wie im Wizard: `@<Code>`. */
const TRANSFER_COUNTRIES = ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'IE', 'PL', 'SE', 'DK', 'UK', 'CH', 'US', 'CA', 'TR', 'AE', 'IN', 'CN', 'JP', 'KR', 'SG', 'AU', 'BR', 'MX'].map((c) => `@${c}`);

/** Recht: Vertragsarten (J06) und die Handlungen, die der Wizard je
 *  Vertragsart fragt (Karten `J03_contracts_and_agreements_<art>`). */
const CONTRACT_TYPES = ['customer_or_supplier', 'employment_or_contractor', 'distribution_agency_or_franchise', 'confidentiality_or_intellectual_property', 'company_ownership_or_investment', 'website_or_app_terms', 'other_agreements'];
const CONTRACT_ACTIONS = ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing'];
export const PAIR_FIELD: DetailField = 'document_actions';

/** Je Bereich: welche Felder ein Anbieter fuellen kann und mit welchen Werten.
 *  Ein Bereich ohne Eintrag hat keine solchen Angaben. `subtopics`
 *  traegt bei Steuern den Umfang und bei Marketing den Kanal; fuer Recht ist
 *  es noch ohne Werte (die Themen-Codes sind inaktiv). */
export const DETAIL_SPECS: Record<string, DetailSpec[]> = {
    // Umfang der Umsatzsteuer-Leistung (Fachpruefung, 12.12.2026): eine
    // Freigabe fuer Einfuhrumsatzsteuer ist keine fuer Fernverkaeufe, und
    // US-Nexus ist keine EU-Schwellenueberwachung. Zwei Karten (`TXS_…`),
    // ein Feld.
    'tax-vat': [
        { field: 'subtopics', card: 'TXS', options: ['import_vat', 'distance_sales', 'eu_vat_thresholds', 'us_sales_tax_nexus'] },
        // Sales Tax (TAX05, Fachpruefung 22.12.2026): Registrierung und
        // Meldungen einzeln bestaetigt. Wer nur Schwellen ueberwacht, hat
        // einen anderen Code (threshold-monitoring) und keinen dieser Werte.
        { field: 'actions', card: 'TXA', options: ['registration', 'returns'], codes: ['tax-vat.sales-tax'], prepared: true },
    ],
    // EPR (EPR02–05, Fachpruefung 22.12.2026): Produktbereich je Leistung.
    'product-packaging': [
        { field: 'product_groups', card: 'EX_report_scope', alsoCards: ['EX_check_scope'], options: ['packaging', 'weee', 'batteries'], codes: ['product-packaging.reporting', 'product-packaging.requirements-check'], prepared: true },
    ],
    // Laufende Meldungen (COR04): die Art der Leistung (C11).
    'corporate-structure': [
        { field: 'actions', card: 'C11', options: ['start_or_add_filing_support', 'change_provider_take_over_filings', 'resolve_a_filing_issue'], codes: ['corporate-structure.annual-filings'], prepared: true },
        // COR04 (Freigabe 23.12.2026): Meldeart, einzeln bestaetigt.
        { field: 'document_types', card: 'CX_filing', options: ['annual_accounts', 'annual_register_filing', 'beneficial_owners', 'other_filing'], codes: ['corporate-structure.annual-filings'], prepared: true },
    ],
    'data-privacy': [
        { field: 'people_groups', card: 'D02', options: ['customers_or_potential_customers', 'website_or_app_users', 'employees_or_job_applicants', 'business_contacts_or_suppliers', 'people_whose_information_we_handle', 'other_people'], decisive: false },
        // DAT04 (Fachpruefung 22.12.2026): Laender, fuer die der Anbieter eine
        // Uebermittlung bzw. einen Zugriff begleiten kann. Eigenes Feld, nie
        // das Land der Unterstuetzung und keine rechtliche Bewertung.
        { field: 'subtopics', card: 'DX_transfer', options: TRANSFER_COUNTRIES, codes: ['data-privacy.transfers'], prepared: true, decisive: false },
        { field: 'document_types', card: 'D07', options: ['website_or_app_privacy_notice', 'staff_or_recruitment_privacy_notice', 'client_or_supplier_data_agreements', 'internal_privacy_policies'] },
        { field: 'actions', card: 'D08', options: ['create_new_documents', 'review_existing_documents', 'update_existing_documents'] },
    ],
    'marketing-seo': [
        { field: 'actions', card: 'M02', options: ['review_and_advice', 'setup_and_improvements', 'ongoing_support', 'issue_or_notice'] },
        { field: 'subtopics', card: 'M05', options: ['email', 'sms_text_messages'] },
    ],
    'product-compliance': [
        { field: 'product_groups', card: 'R02', options: ['electrical_or_electronic_products', 'batteries', 'toys_or_children_s_products', 'cosmetics_or_personal_care', 'food_drinks_or_supplements', 'clothing_textiles_or_footwear', 'household_products_or_furniture', 'chemicals_or_cleaning_products', 'machinery_or_industrial_products', 'medical_or_healthcare_products', 'other_products'] },
        // Handlung bei Kennzeichnung und Anleitungen (R08). Die Paarung
        // "Handlung X fuer Produktgruppe Y" bildet das Feld nicht ab: beide
        // werden an derselben Leistung einzeln geprueft.
        { field: 'actions', card: 'R08', options: ['create_new_labels_or_instructions', 'review_or_update_existing_ones', 'translate_or_adapt_for_another'] },
        // PRD03–05 (Fachpruefung 22.12.2026): Taetigkeit je Leistung. Die
        // Handlung zur Kennzeichnung (R08) gilt nur dort.
        { field: 'actions', card: 'R09', options: ['check_whether_one_is_needed', 'appoint_a_new_representative', 'change_an_existing_representative', 'review_current_arrangements'], codes: ['product-compliance.responsible-person'], prepared: true },
        { field: 'actions', card: 'R06', options: ['identify_required_tests_or_approvals', 'arrange_or_carry_out_testing', 'review_existing_reports_or_certificates', 'certification_or_approval_applications'], codes: ['product-compliance.testing'], prepared: true },
        { field: 'actions', card: 'R07', options: ['create_compliance_documents', 'review_or_update_documents', 'change_provider_take_over_existing', 'resolve_an_issue'], codes: ['product-compliance.documentation'], prepared: true },
        // PRD04 (Freigabe 23.12.2026): Handlung bei Pruefung und Beratung (R11).
        { field: 'actions', card: 'R11', options: ['understand_requirements', 'review_current_compliance', 'assess_product_or_material_changes', 'prepare_for_another_market'], codes: ['product-compliance.review-advice'], prepared: true },
        // Untergruppe bei Lebensmitteln (R13, Fachpruefung 18.12.2026): eine
        // Freigabe fuer Nahrungsergaenzungsmittel ist keine fuer Saeuglings-
        // nahrung. Das Feld `subtopics` ist in diesem Bereich sonst frei.
        { field: 'subtopics', card: 'R13', options: ['general_food_or_drinks', 'food_dietary_supplements', 'infant_foods_or_specialist_nutrition', 'pet_food_or_animal_feed', 'other_food_or_feed_products'] },
    ],
    'logistics-customs': [
        { field: 'transport_modes', card: 'G05', options: ['air', 'sea', 'ground', 'rail'] },
    ],
    'legal-advisory': [
        { field: 'actions', card: 'J03', options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'applications_or_registrations', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing'] },
        { field: 'document_types', card: 'J06', options: ['customer_or_supplier', 'employment_or_contractor', 'distribution_agency_or_franchise', 'confidentiality_or_intellectual_property', 'company_ownership_or_investment', 'website_or_app_terms', 'other_agreements'] },
        { field: 'delivery_modes', card: 'J15', options: ['in_person', 'online_where_available'] },
        // Paare aus Vertragsart und Handlung (Fachpruefung, 15.12.2026): nur
        // ein hinterlegtes Paar bestaetigt ein angefragtes Paar. Die beiden
        // flachen Listen oben tun das nicht — aus ihnen liesse sich jedes
        // Kreuzpaar ableiten.
        { field: 'document_actions', card: 'J06', pair: { card: 'J03' }, options: CONTRACT_TYPES.flatMap((ty) => CONTRACT_ACTIONS.map((ac) => `${ty}:${ac}`)) },
    ],
    environment: [
        // Stoffgruppen (Fachpruefung 22.12.2026): fehlt die Gruppe, bleibt es
        // ein Teiltreffer, keine Ablehnung.
        { field: 'product_groups', card: 'H01', options: ['chemicals_or_raw_materials', 'formulated_products', 'finished_products_or_components'], decisive: false },
        { field: 'actions', card: 'H08', options: ['create_new_materials', 'review_or_update_existing_materials', 'translate_or_adapt_for_another'] },
    ],
};

/** Testmodus des Builds (Staging, Beta): nur dort gelten vorbereitete Felder. */
export const preparedDetailsOn = (): boolean => process.env.MATCH_TEST_MODE === '1';

/** Die Felder eines Bereichs; mit `serviceCode` nur die, die fuer diese
 *  Leistung gelten (ein Feld mit `codes` geht dem allgemeinen gleichen Namens
 *  vor). Vorbereitete Felder nur mit `prepared`. */
export function detailSpecsFor(areaCode: string | null | undefined, serviceCode?: string | null, prepared = preparedDetailsOn()): DetailSpec[] {
    const all = (areaCode ? DETAIL_SPECS[areaCode] ?? [] : []).filter((sp) => prepared || !sp.prepared);
    if (!serviceCode) return all;
    return all.filter((sp) => sp.codes ? sp.codes.includes(serviceCode) : !all.some((o) => o !== sp && o.field === sp.field && o.codes?.includes(serviceCode)));
}

/** Der Katalog fuer die Oberflaeche: vorbereitete Felder nur im Testmodus. */
export const detailSpecsForCatalog = (prepared = preparedDetailsOn()): Record<string, DetailSpec[]> =>
    Object.fromEntries(Object.entries(DETAIL_SPECS).map(([a, specs]) => [a, specs.filter((sp) => prepared || !sp.prepared)]));

export interface DetailPatch { patch: Partial<Record<DetailField, string[]>>; rejected: Array<{ field: string; value: string }> }

/**
 * Aus dem Request wird ein Patch, der nur Felder und Werte traegt, die fuer
 * den Bereich der Leistung vorgesehen sind. Alles andere wird NICHT still
 * verworfen, sondern in `rejected` benannt — der Aufrufer antwortet mit 422.
 * Ein leeres Array ist erlaubt und heisst "nichts hinterlegt".
 */
export function detailPatchFrom(serviceCode: string | null | undefined, d: unknown, prepared = preparedDetailsOn()): DetailPatch {
    const out: DetailPatch = { patch: {}, rejected: [] };
    if (!d || typeof d !== 'object') return out;
    // Aeltere Aufrufer geben den Bereich statt des Codes: dann gelten die
    // Felder ohne Code-Bindung.
    const areaCode = serviceCode ? serviceCode.split('.')[0] : serviceCode;
    const specs = detailSpecsFor(areaCode, serviceCode && serviceCode.includes('.') ? serviceCode : null, prepared).filter((sp) => serviceCode?.includes('.') || !sp.codes);
    for (const field of DETAIL_FIELD_NAMES) {
        const raw = (d as Record<string, unknown>)[field];
        if (raw === undefined) continue;
        if (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string')) { out.rejected.push({ field, value: '(not a list of strings)' }); continue; }
        const spec = specs.find((sp) => sp.field === field);
        if (!spec) { if (raw.length) out.rejected.push({ field, value: '(field not used in this area)' }); continue; }
        const allowed = new Set(spec.options);
        const bad = (raw as string[]).filter((v) => !allowed.has(v));
        if (bad.length) { for (const v of bad) out.rejected.push({ field, value: v }); continue; }
        // Reihenfolge der Spezifikation, ohne Doppelte — zwei gleiche Auswahlen
        // sollen nicht als Aenderung gelten.
        out.patch[field] = spec.options.filter((o) => (raw as string[]).includes(o));
    }
    return out;
}
