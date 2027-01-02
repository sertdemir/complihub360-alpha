import { describe, it, expect } from 'vitest';
import { generateRelevantSubdomains } from '../generator';
import { countryPhases, factsFromAnswers, answeredQuestions } from '../evidence';
import { ComplianceDomain, DomainTemplateLibrary } from '../domain-schema';
import { ObligationEnrichmentMap } from '../obligation-enrichment';
import { DRAFT_OBLIGATION_IDS, DraftTemplateLibrary, DraftEnrichmentMap } from '../draft-obligations';

// Entwuerfe vom 30.12.2026 (EUDR, E-Rechnung DE, CPSC-eFiling): nur in der
// Testansicht eines Testkontos, nie "confirmed", ohne Bussgeld.
const ALL = [ComplianceDomain.ENVIRONMENT, ComplianceDomain.TAX, ComplianceDomain.PRODUCT];
const base = { offering: ['physical'], customers: 'both', channels: ['own-site'] };

const rows = (a: { country?: string; markets: string[]; details: Record<string, unknown> }, includeDrafts: boolean) => {
    const ph = countryPhases(a);
    const phase: Record<string, 'current' | 'planned'> = {};
    for (const c of [...ph.current, ...ph.planned]) phase[c] = ph.current.includes(c) ? 'current' : 'planned';
    for (const c of ph.seat) phase[c] ??= 'current';
    return generateRelevantSubdomains({
        countries: Object.keys(phase) as never, focusDomains: ALL, facts: factsFromAnswers(a), includeDrafts,
        perCountry: { phase, factsFor: (cs) => factsFromAnswers(a, cs), row: answeredQuestions(a.details), seat: ph.seat },
    });
};
const drafts = (rs: ReturnType<typeof rows>) => rs.filter((r) => DRAFT_OBLIGATION_IDS.has(r.id));
const seller = { country: 'DE', markets: ['DE', 'FR', 'US'], details: { ...base, establishment: ['DE'] } };

describe('draft obligations (test view only)', () => {
    it('stay out of every shared library, so public pages never list them', () => {
        const published = Object.values(DomainTemplateLibrary).flat().map((t) => t.id);
        for (const id of DRAFT_OBLIGATION_IDS) {
            expect(published).not.toContain(id);
            expect(ObligationEnrichmentMap[id]).toBeUndefined();
        }
        const ids = Object.values(DraftTemplateLibrary).flat().map((t) => t!.id);
        expect(new Set(ids)).toEqual(DRAFT_OBLIGATION_IDS);
        expect(Object.keys(DraftEnrichmentMap).sort()).toEqual([...DRAFT_OBLIGATION_IDS].sort());
    });

    it('do not appear without includeDrafts', () => {
        expect(drafts(rows(seller, false))).toEqual([]);
    });

    it('appear with includeDrafts, each in its own market, marked as draft', () => {
        const d = drafts(rows(seller, true));
        const where = Object.fromEntries(d.map((r) => [r.id, r.markets]));
        expect(where['env-eudr-due-diligence']).toEqual(['DE', 'FR']);
        expect(where['tax-einvoice-de']).toEqual(['DE']);
        expect(where['prod-cpsc-efiling']).toEqual(['US']);
        expect(d.every((r) => r.draft === true)).toBe(true);
    });

    it('are never confirmed and name what decides them', () => {
        for (const r of drafts(rows(seller, true))) {
            // Der Wizard fragt die entscheidenden Punkte nicht: "open".
            expect(r.evidence.state).toBe('open');
            expect(r.evidence.decides.length).toBeGreaterThan(0);
        }
        const by = (id: string) => drafts(rows(seller, true)).find((r) => r.id === id)!;
        expect(by('env-eudr-due-diligence').evidence.decides).toEqual(['eudr_commodity', 'eudr_operator_role', 'eudr_company_size']);
        expect(by('tax-einvoice-de').evidence.decides).toEqual(['einvoice_prior_turnover_de']);
        expect(by('prod-cpsc-efiling').evidence.decides).toEqual(['cpsc_certificate_required', 'us_entry_type']);
    });

    it('show no fine: no ceiling has been checked against the primary text', () => {
        for (const r of drafts(rows(seller, true))) {
            expect(r.penalty).toBeUndefined();
            expect(r.penaltyCeiling).toBeUndefined();
        }
    });

    it('no EUDR or CPSC row for a seller of digital products only', () => {
        const digital = { country: 'DE', markets: ['DE', 'US'], details: { offering: ['digital'], customers: 'both', channels: ['own-site'], establishment: ['DE'] } };
        const ids = drafts(rows(digital, true)).map((r) => r.id);
        expect(ids).not.toContain('env-eudr-due-diligence');
        expect(ids).not.toContain('prod-cpsc-efiling');
    });

    it('no German e-invoice row for a business not established in Germany', () => {
        const foreign = { country: 'US', markets: ['DE'], details: { ...base, establishment: ['US'] } };
        const e = drafts(rows(foreign, true)).filter((r) => r.id === 'tax-einvoice-de');
        // Eine USt-Registrierung allein genuegt nicht: offen, nie bestaetigt.
        for (const r of e) expect(r.evidence.state).toBe('open');
    });

    it('the legacy collected row (dashboard) never carries drafts', () => {
        const legacy = generateRelevantSubdomains({ countries: ['DE', 'US'], focusDomains: ALL, includeDrafts: true });
        expect(legacy.filter((r) => DRAFT_OBLIGATION_IDS.has(r.id))).toEqual([]);
    });
});
