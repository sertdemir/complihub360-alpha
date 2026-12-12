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

    it('lehnt ein Feld ab, das der Bereich nicht fuehrt', () => {
        const r = detailPatchFrom('tax-vat', { transport_modes: ['air'] });
        expect(r.patch).toEqual({});
        expect(r.rejected).toHaveLength(1);
        expect(detailSpecsFor('tax-vat')).toEqual([]);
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
        const c = classify({ actions: ['advice_or_review'] }, { actions: [] }, true);
        expect(c.write).toEqual({});
        expect(c.held.map((h) => h.field)).toEqual(['actions']);
    });

    it('eine noch nicht freigegebene Leistung uebernimmt die Angabe direkt — sie wird als Ganzes geprueft', () => {
        const c = classify({ actions: ['advice_or_review'] }, { actions: [] }, false);
        expect(c.write).toEqual({ actions: ['advice_or_review'] });
    });
});
