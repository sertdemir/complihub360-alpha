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

export const DETAIL_FIELD_NAMES = ['actions', 'people_groups', 'document_types', 'product_groups', 'subtopics', 'delivery_modes', 'transport_modes'] as const;
export type DetailField = typeof DETAIL_FIELD_NAMES[number];

export interface DetailSpec { field: DetailField; card: string; options: string[] }

/** Je Bereich: welche Felder ein Anbieter fuellen kann und mit welchen Werten.
 *  Ein Bereich ohne Eintrag hat keine solchen Angaben. `subtopics` ist
 *  angelegt, aber noch ohne Werte: die Teilgebiete haengen am Rechtsthema,
 *  und die Themen-Codes sind noch inaktiv. */
export const DETAIL_SPECS: Record<string, DetailSpec[]> = {
    'data-privacy': [
        { field: 'people_groups', card: 'D02', options: ['customers_or_potential_customers', 'website_or_app_users', 'employees_or_job_applicants', 'business_contacts_or_suppliers', 'people_whose_information_we_handle', 'other_people'] },
        { field: 'document_types', card: 'D07', options: ['website_or_app_privacy_notice', 'staff_or_recruitment_privacy_notice', 'client_or_supplier_data_agreements', 'internal_privacy_policies'] },
        { field: 'actions', card: 'D08', options: ['create_new_documents', 'review_existing_documents', 'update_existing_documents'] },
    ],
    'marketing-seo': [
        { field: 'actions', card: 'M02', options: ['review_and_advice', 'setup_and_improvements', 'ongoing_support', 'issue_or_notice'] },
    ],
    'product-compliance': [
        { field: 'product_groups', card: 'R02', options: ['electrical_or_electronic_products', 'batteries', 'toys_or_children_s_products', 'cosmetics_or_personal_care', 'food_drinks_or_supplements', 'clothing_textiles_or_footwear', 'household_products_or_furniture', 'chemicals_or_cleaning_products', 'machinery_or_industrial_products', 'medical_or_healthcare_products', 'other_products'] },
    ],
    'logistics-customs': [
        { field: 'transport_modes', card: 'G05', options: ['air', 'sea', 'ground', 'rail'] },
    ],
    'legal-advisory': [
        { field: 'actions', card: 'J03', options: ['advice', 'review', 'create_new_documents', 'update_existing_documents', 'applications_or_registrations', 'help_with_a_dispute_or', 'ongoing_legal_support', 'change_provider_take_over_existing'] },
        { field: 'document_types', card: 'J06', options: ['customer_or_supplier', 'employment_or_contractor', 'distribution_agency_or_franchise', 'confidentiality_or_intellectual_property', 'company_ownership_or_investment', 'website_or_app_terms', 'other_agreements'] },
        { field: 'delivery_modes', card: 'J15', options: ['in_person', 'online_where_available'] },
    ],
    environment: [
        { field: 'product_groups', card: 'H01', options: ['chemicals_or_raw_materials', 'formulated_products', 'finished_products_or_components'] },
        { field: 'actions', card: 'H08', options: ['create_new_materials', 'review_or_update_existing_materials', 'translate_or_adapt_for_another'] },
    ],
};

export const detailSpecsFor = (areaCode: string | null | undefined): DetailSpec[] => (areaCode ? DETAIL_SPECS[areaCode] ?? [] : []);

export interface DetailPatch { patch: Partial<Record<DetailField, string[]>>; rejected: Array<{ field: string; value: string }> }

/**
 * Aus dem Request wird ein Patch, der nur Felder und Werte traegt, die fuer
 * den Bereich der Leistung vorgesehen sind. Alles andere wird NICHT still
 * verworfen, sondern in `rejected` benannt — der Aufrufer antwortet mit 422.
 * Ein leeres Array ist erlaubt und heisst "nichts hinterlegt".
 */
export function detailPatchFrom(areaCode: string | null | undefined, d: unknown): DetailPatch {
    const out: DetailPatch = { patch: {}, rejected: [] };
    if (!d || typeof d !== 'object') return out;
    const specs = detailSpecsFor(areaCode);
    for (const field of DETAIL_FIELD_NAMES) {
        const raw = (d as Record<string, unknown>)[field];
        if (raw === undefined) continue;
        if (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string')) { out.rejected.push({ field, value: '(not a list of strings)' }); continue; }
        const spec = specs.find((s) => s.field === field);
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
