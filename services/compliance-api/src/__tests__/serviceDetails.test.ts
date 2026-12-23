import { describe, expect, it } from 'vitest';
import { DETAIL_FIELD_NAMES, DETAIL_SPECS, detailPatchFrom, detailSpecsFor } from '../serviceDetails.js';
import { RULES, classify } from '../changeControl.js';

describe('Angaben je Leistung', () => {
    it('kennt nur Felder, die die Migration angelegt hat, und nie "not_sure" als Wert', () => {
        for (const specs of Object.values(DETAIL_SPECS)) {
            for (const s of specs) {
                expect(DETAIL_FIELD_NAMES).toContain(s.field);
                expect(s.options).not.toContain('not_sure');
                expect(new Set(s.options).size).toBe(s.options.length);
            }
        }
    });

    it('uebernimmt nur Werte des Bereichs, in der Reihenfolge der Spezifikation', () => {
        const r = detailPatchFrom('data-privacy', { people_groups: ['other_people', 'website_or_app_users', 'other_people'] });
        expect(r.rejected).toEqual([]);
        expect(r.patch).toEqual({ people_groups: ['website_or_app_users', 'other_people'] });
    });

    it('lehnt einen unbekannten Wert benannt ab, statt ihn still zu verwerfen', () => {
        const r = detailPatchFrom('data-privacy', { people_groups: ['everyone'] });
        expect(r.patch).toEqual({});
        expect(r.rejected).toEqual([{ field: 'people_groups', value: 'everyone' }]);
    });

    it('Paare aus Vertragsart und Handlung: nur bekannte Paare, nur im Bereich Recht', () => {
        const ok = detailPatchFrom('legal-advisory', { document_actions: ['customer_or_supplier:review', 'website_or_app_terms:create_new_documents'] });
        expect(ok.rejected).toEqual([]);
        expect(ok.patch).toEqual({ document_actions: ['customer_or_supplier:review', 'website_or_app_terms:create_new_documents'] });
        // Eine Handlung, die der Wizard je Vertragsart nicht fragt, ist kein Paar.
        expect(detailPatchFrom('legal-advisory', { document_actions: ['customer_or_supplier:applications_or_registrations'] }).rejected).toEqual([{ field: 'document_actions', value: 'customer_or_supplier:applications_or_registrations' }]);
        expect(detailPatchFrom('legal-advisory', { document_actions: ['customer_or_supplier:not_sure'] }).rejected).toHaveLength(1);
        expect(detailPatchFrom('data-privacy', { document_actions: ['customer_or_supplier:review'] }).rejected).toHaveLength(1);
        // Bei einer freigegebenen Leistung wartet das Paar auf die Pruefung.
        expect(classify({ document_actions: ['customer_or_supplier:review'] }, { document_actions: [] }, true).held.map((h) => h.field)).toEqual(['document_actions']);
    });

    it('lehnt ein Feld ab, das der Bereich nicht fuehrt', () => {
        const r = detailPatchFrom('tax-vat', { transport_modes: ['air'] });
        expect(r.patch).toEqual({});
        expect(r.rejected).toHaveLength(1);
        // Ein Bereich ohne Eintrag fuehrt keine solchen Angaben.
        expect(detailSpecsFor('corporate-structure')).toEqual([]);
    });

    it('Umfang (Steuern), Kanal (Marketing) und Handlung bei Kennzeichnung sind hinterlegbar', () => {
        expect(detailPatchFrom('tax-vat', { subtopics: ['distance_sales', 'import_vat'] })).toEqual({ patch: { subtopics: ['import_vat', 'distance_sales'] }, rejected: [] });
        expect(detailPatchFrom('marketing-seo', { subtopics: ['email'] }).patch).toEqual({ subtopics: ['email'] });
        expect(detailPatchFrom('product-compliance', { actions: ['review_or_update_existing_ones'] }).patch).toEqual({ actions: ['review_or_update_existing_ones'] });
        // Ein Wert der anderen Karte bleibt abgelehnt: "Etwas anderes" ist keine Angabe.
        expect(detailPatchFrom('tax-vat', { subtopics: ['other'] }).rejected).toEqual([{ field: 'subtopics', value: 'other' }]);
    });

    it('ein leeres Feld ist erlaubt und heisst "nichts hinterlegt"', () => {
        expect(detailPatchFrom('legal-advisory', { actions: [] })).toEqual({ patch: { actions: [] }, rejected: [] });
    });

    it('bei einer freigegebenen Leistung wartet jede Angabe auf die Pruefung — in jeder Policy', () => {
        for (const f of DETAIL_FIELD_NAMES) {
            expect(RULES[f].spec).toBe('hold');
            expect(RULES[f].all_reviewed).toBe('hold');
            expect(RULES[f].direction).toBe('hold');
        }
        const c = classify({ actions: ['advice'] }, { actions: [] }, true);
        expect(c.write).toEqual({});
        expect(c.held.map((h) => h.field)).toEqual(['actions']);
    });

    it('eine noch nicht freigegebene Leistung uebernimmt die Angabe direkt — sie wird als Ganzes geprueft', () => {
        const c = classify({ actions: ['advice'] }, { actions: [] }, false);
        expect(c.write).toEqual({ actions: ['advice'] });
    });
});

describe('vorbereitete Felder je Leistung (Fachpruefung 22.12.2026)', () => {
    it('gelten nur im Testmodus des Builds', () => {
        expect(detailSpecsFor('tax-vat', 'tax-vat.sales-tax', false).map((sp) => sp.card)).toEqual(['TXS']);
        expect(detailSpecsFor('tax-vat', 'tax-vat.sales-tax', true).map((sp) => sp.card)).toEqual(['TXS', 'TXA']);
        expect(detailPatchFrom('tax-vat.sales-tax', { actions: ['registration'] }, false).rejected).toHaveLength(1);
        expect(detailPatchFrom('tax-vat.sales-tax', { actions: ['returns', 'registration'] }, true)).toEqual({ patch: { actions: ['registration', 'returns'] }, rejected: [] });
    });
    it('ein Feld mit Code geht dem allgemeinen vor: Taetigkeit je Leistung', () => {
        expect(detailSpecsFor('product-compliance', 'product-compliance.testing', true).filter((sp) => sp.field === 'actions').map((sp) => sp.card)).toEqual(['R06']);
        expect(detailSpecsFor('product-compliance', 'product-compliance.labeling', true).filter((sp) => sp.field === 'actions').map((sp) => sp.card)).toEqual(['R08']);
        // Die Handlung zur Pruefung ist bei der Kennzeichnung kein Wert.
        expect(detailPatchFrom('product-compliance.labeling', { actions: ['arrange_or_carry_out_testing'] }, true).rejected).toHaveLength(1);
        // Das Zielland der Uebermittlung gehoert nur zu data-privacy.transfers.
        expect(detailPatchFrom('data-privacy.notices', { subtopics: ['@US'] }, true).rejected).toHaveLength(1);
        expect(detailPatchFrom('data-privacy.transfers', { subtopics: ['@US'] }, true).patch).toEqual({ subtopics: ['@US'] });
    });
});

