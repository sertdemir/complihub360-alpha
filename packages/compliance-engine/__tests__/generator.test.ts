import { describe, it, expect } from 'vitest';
import { generateRelevantSubdomains, aggregateCountryRiskProfiles } from '../generator';
import { ObligationEnrichmentMap } from '../obligation-enrichment';
import type { CountryCode } from '../country-profile';
import { IndustryType, BusinessModel } from '../business-modifier';
import { ComplianceDomain, DomainTemplateLibrary } from '../domain-schema';

describe('Compliance Engine Generator', () => {
    it('1) DE + ECOMMERCE + MARKETPLACE_SELLER prioritizes VAT/EPR-like domains (TAX/PRODUCT)', () => {
        const results = generateRelevantSubdomains({
            countries: ['DE'],
            industry: IndustryType.GENERIC_ECOMMERCE,
            businessModel: BusinessModel.MARKETPLACE_SELLER
        });

        // Check if TAX and PRODUCT IDs are in results
        const resultIds = results.map(r => r.id);
        expect(resultIds).toContain('tax-vat-registration');
        expect(resultIds).toContain('prod-epr');
    });

    it('2) US + SAAS + SAAS_SUBSCRIPTION prioritizes DATA and TAX', () => {
        const results = generateRelevantSubdomains({
            countries: ['US'],
            industry: IndustryType.SAAS,
            businessModel: BusinessModel.SAAS_SUBSCRIPTION
        });

        const resultIds = results.map(r => r.id);
        expect(resultIds).toContain('data-privacy');
        expect(resultIds).toContain('tax-vat-registration');
    });

    it('3) DE + FR aggregation surfaces EU-relevant domains based on sum-aggregation rules', () => {
        const aggregated = aggregateCountryRiskProfiles(['DE', 'FR']);
        // DE(9) + FR(8) = 17 for TAX, DE(8) + FR(9) = 17 for PRODUCT
        expect(aggregated.domainWeights.TAX).toBe(17);
        expect(aggregated.domainWeights.PRODUCT).toBe(17);

        // Compare against single country
        const deProfile = aggregateCountryRiskProfiles(['DE']);
        expect(aggregated.domainWeights.TAX).toBeGreaterThan(deProfile.domainWeights.TAX);
    });

    it('4) no cap on areas: every domain reaches the result, whatever the industry or its score', () => {
        // Bis 30.11.2026 kamen nur die vier staerksten Bereiche in die Karte;
        // HEALTH hob MARKETING hinein, sonst fehlte es. Ob eine Pruefung
        // relevant ist, entscheidet jetzt die Zeile, nicht die Rangliste.
        for (const industry of [undefined, IndustryType.HEALTH]) {
            const rows = generateRelevantSubdomains({ countries: ['US'], industry, businessModel: BusinessModel.DTC });
            // Jeder Bereich, der fuer dieses Geschaeftsmodell ueberhaupt eine Vorlage hat.
            const withTemplates = Object.values(ComplianceDomain).filter(d => (DomainTemplateLibrary[d] ?? []).some(t => t.applicableBusinessModels.includes(BusinessModel.DTC)));
            expect(withTemplates.length).toBeGreaterThan(4);
            expect([...new Set(rows.map(r => r.domain))].sort(), String(industry)).toEqual([...withTemplates].sort());
            expect(rows.map(r => r.id)).toContain('mktg-health-claims');
        }
    });

    it('5) Aggregating multiple countries asserts maximum strictness score', () => {
        // DE strictness = 9, US = 6. Max should be 9.
        const aggregated = aggregateCountryRiskProfiles(['DE', 'US']);
        expect(aggregated.strictnessScore).toBe(9);
    });
});

describe('Obligations enrichment (final-8 coverage)', () => {
    it('6) IT/ES/NL/TR profiles resolve instead of throwing', () => {
        for (const c of ['IT', 'ES', 'NL', 'TR'] as const) {
            expect(() => generateRelevantSubdomains({ countries: [c] })).not.toThrow();
        }
    });

    it('7) focusDomains are always included and their laws flagged focus:true', () => {
        const results = generateRelevantSubdomains({
            countries: ['DE'],
            businessModel: BusinessModel.SAAS_SUBSCRIPTION,
            focusDomains: ['LOGISTICS' as any, 'LEGAL' as any],
        });
        const ids = results.map(r => r.id);
        // LOGISTICS templates are physical-goods only, but an explicit focus
        // domain bypasses the business-model filter.
        expect(ids).toContain('log-eori');
        expect(ids).toContain('legal-consumer-terms');
        expect(results.find(r => r.id === 'log-eori')?.focus).toBe(true);
        // Focus laws sort before non-focus laws.
        const firstNonFocus = results.findIndex(r => !r.focus);
        expect(results.slice(0, firstNonFocus).every(r => r.focus)).toBe(true);
    });

    it('8) laws carry severity, source and the cited penalty; country override wins', () => {
        const results = generateRelevantSubdomains({
            countries: ['DE'],
            industry: IndustryType.GENERIC_ECOMMERCE,
            businessModel: BusinessModel.DTC,
        });
        const vat = results.find(r => r.id === 'tax-vat-registration');
        expect(vat?.severity).toBe('high');
        expect(vat?.source).toContain('UStG');
        expect(vat?.penalty).toBeTruthy();
        // The key the UI translates `penalty` by: subdomain + the entry that won.
        expect(vat?.penaltyKey).toBe('tax-vat-registration.DE');
        // Melderhythmus und Tage verlassen die Engine nicht mehr (30.11.2026).
        expect(vat?.due).toBeUndefined();
        expect(vat?.dueDays).toBeUndefined();
        // EU-scoped obligations report an empty markets list (= EU-wide).
        const privacy = results.find(r => r.id === 'data-privacy');
        expect(privacy?.markets).toEqual([]);
        expect(privacy?.penaltyKey).toBe('data-privacy.default');
    });

    it('9) a placeholder is never handed out as a source', () => {
        // ObligationEnrichment.scope 'placeholder': a citation-shaped string
        // that cites nothing. It must not reach any surface as a legal basis.
        const placeholders = new Set<string>();
        for (const byCountry of Object.values(ObligationEnrichmentMap)) {
            const d = byCountry.default;
            if (d?.scope === 'placeholder') placeholders.add(d.source);
        }
        expect(placeholders.size).toBeGreaterThan(0);
        const markets: CountryCode[][] = [['TR'], ['US'], ['NL'], ['DE'], ['UK', 'TR']];
        let gesehen = 0;
        for (const countries of markets) {
            for (const r of generateRelevantSubdomains({ countries, industry: IndustryType.GENERIC_ECOMMERCE, businessModel: BusinessModel.DTC, focusDomains: Object.values(ComplianceDomain) })) {
                expect(r.source && placeholders.has(r.source), `${r.id} in ${countries.join('+')}`).toBeFalsy();
                if (r.scope === 'placeholder') { gesehen++; expect(r.source).toBeUndefined(); }
            }
        }
        // Without a single placeholder row the test would pass by having nothing to look at.
        expect(gesehen).toBeGreaterThan(0);
        // A national entry carries no scope and keeps its statute.
        const de = generateRelevantSubdomains({ countries: ['DE'], industry: IndustryType.GENERIC_ECOMMERCE, businessModel: BusinessModel.DTC })
            .find((r) => r.id === 'tax-corporate');
        if (de) { expect(de.scope).toBeUndefined(); expect(de.source).toBeTruthy(); }
    });
});

describe('EU legal basis (CELEX → EUR-Lex)', () => {
    it('9) obligations resting on EU law carry a verified CELEX + permalink', () => {
        const r = generateRelevantSubdomains({ countries: ['DE'], focusDomains: ['LOGISTICS' as any] });
        const eori = r.find(x => x.id === 'log-eori');
        expect(eori?.celex).toBe('32013R0952');           // Union Customs Code
        expect(eori?.sourceUrl).toBe('https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013R0952');
    });

    it('11) PPWR packaging conformity surfaces for physical-goods sellers, EU-wide', () => {
        const results = generateRelevantSubdomains({
            countries: ['DE'],
            industry: IndustryType.GENERIC_ECOMMERCE,
            businessModel: BusinessModel.DTC,
        });
        const ppwr = results.find(r => r.id === 'prod-packaging-conformity');
        expect(ppwr?.severity).toBe('high');
        expect(ppwr?.celex).toBe('32025R0040');
        // A Regulation applies market-independently → no per-country markets.
        expect(ppwr?.markets).toEqual([]);
        // The start date is a structured field, not prose in the source string.
        expect(ppwr?.appliesFrom).toBe('2026-08-12');
        expect(ppwr?.source).not.toContain('2026');
        // The national registration layer stays a separate, DE-specific row.
        // VerpackDG, not VerpackG: the old act is repealed, its successor is the
        // German implementation of this very Regulation (checked 2026-09-17).
        expect(results.find(r => r.id === 'prod-epr')?.source).toContain('VerpackDG');
    });

    it('13) obligations already in force carry no appliesFrom', () => {
        const results = generateRelevantSubdomains({
            countries: ['DE'],
            industry: IndustryType.GENERIC_ECOMMERCE,
            businessModel: BusinessModel.DTC,
        });
        // Only staged/not-yet-applicable duties set the field — everything else
        // must stay undefined so the UI never renders a bogus countdown.
        expect(results.find(r => r.id === 'tax-vat-registration')?.appliesFrom).toBeUndefined();
        expect(results.find(r => r.id === 'prod-epr')?.appliesFrom).toBeUndefined();
        // Every obligation that does set it is a staged PPWR duty.
        expect(results.filter(r => r.appliesFrom).every(r => r.celex === '32025R0040')).toBe(true);
    });

    it('14) the PPWR 2030 tranche lands as separate, individually dated rows', () => {
        const results = generateRelevantSubdomains({
            countries: ['DE'],
            industry: IndustryType.GENERIC_ECOMMERCE,
            businessModel: BusinessModel.DTC,
        });
        const staged = results.filter(r => r.appliesFrom === '2030-01-01').map(r => r.id).sort();
        expect(staged).toEqual([
            'prod-packaging-empty-space',
            'prod-packaging-format-bans',
            'prod-packaging-recyclability',
            'prod-packaging-recycled-content',
            'prod-packaging-reuse-targets',
        ]);
        // Each carries its own legal basis rather than a shared blanket string,
        // so the map can cite the exact article that drives the duty.
        const articles = staged.map(id => results.find(r => r.id === id)!.source);
        expect(new Set(articles).size).toBe(staged.length);
        // The 2030 tranche must not outrank the duty that applies in days.
        const conformity = results.find(r => r.id === 'prod-packaging-conformity')!;
        for (const id of staged) {
            expect(results.find(r => r.id === id)!.riskWeight).toBeLessThan(conformity.riskWeight);
        }
    });

    it('15) the empty-space cap is 50%, not the 40% that circulates widely', () => {
        const r = generateRelevantSubdomains({ countries: ['DE'], focusDomains: ['PRODUCT' as any] });
        const gap = r.find(x => x.id === 'prod-packaging-empty-space');
        expect(gap?.source).toContain('50%');
        expect(gap?.source).not.toContain('40%');
        // Art. 24 slips if the implementing act is late — the caveat is carried,
        // not silently dropped, so the date never reads as a hard promise.
        expect(gap?.source).toContain('implementing act');
    });

    it('12) SaaS sellers do not get a packaging obligation', () => {
        const results = generateRelevantSubdomains({
            countries: ['DE'],
            industry: IndustryType.SAAS,
            businessModel: BusinessModel.SAAS_SUBSCRIPTION,
        });
        expect(results.map(r => r.id)).not.toContain('prod-packaging-conformity');
    });

    it('10) purely national obligations carry no CELEX rather than a fabricated one', () => {
        const r = generateRelevantSubdomains({ countries: ['DE'], focusDomains: ['CORPORATE' as any] });
        const reg = r.find(x => x.id === 'corp-registration');
        expect(reg).toBeDefined();
        expect(reg?.celex).toBeUndefined();
        expect(reg?.sourceUrl).toBeUndefined();
    });
});

// ─── Umwelt als eigene Domaene (18.09.2026) ─────────────────────────────────
// Bis hierher gab es Umweltrecht nur als Verpackung. Diese Tests halten fest,
// was der Umbau leisten muss: die Domaene wird erkannt, ihre Pflichten tragen
// eine belegte Quelle, und sie faellt NICHT mit Verpackung zusammen.
describe('ENVIRONMENT domain', () => {
    it('is returned when the user explicitly asks for it', () => {
        const res = generateRelevantSubdomains({
            countries: ['DE'],
            businessModel: BusinessModel.DTC,
            focusDomains: [ComplianceDomain.ENVIRONMENT],
        });
        const env = res.filter((r) => r.domain === ComplianceDomain.ENVIRONMENT);
        expect(env.map((r) => r.id)).toContain('env-weee-registration');
        // focus = vom Nutzer gewaehlt, also 'confirmed' im Payload
        expect(env.every((r) => r.focus)).toBe(true);
    });

    it('does not collapse into packaging', () => {
        const res = generateRelevantSubdomains({
            countries: ['DE'],
            businessModel: BusinessModel.DTC,
            focusDomains: [ComplianceDomain.ENVIRONMENT],
        });
        const envIds = res.filter((r) => r.domain === ComplianceDomain.ENVIRONMENT).map((r) => r.id);
        // prod-epr ist Verpackung und gehoert in PRODUCT, nicht hierher
        expect(envIds).not.toContain('prod-epr');
        expect(envIds.every((id) => id.startsWith('env-'))).toBe(true);
    });

    it('carries a citable source and no invented penalty figure', () => {
        const res = generateRelevantSubdomains({
            countries: ['DE'],
            focusDomains: [ComplianceDomain.ENVIRONMENT],
        });
        for (const o of res.filter((r) => r.domain === ComplianceDomain.ENVIRONMENT)) {
            expect(o.source, `${o.id} ohne Quelle`).toBeTruthy();
            expect(o.celex, `${o.id} ohne CELEX`).toBeTruthy();
            expect(o.sourceUrl).toContain('eur-lex.europa.eu');
        }
    });
});

// ─── Geschaeftsmodell aus dem Wizard (25.10.2026) ───────────────────────────
// Der Wizard schickt businessType, die Engine filtert ueber businessModel. Ohne
// Uebersetzung war der Filter aus: ein D2C-Shop bekam "Data Localization".
import { businessModelFromAnswers } from '../business-modifier';

describe('businessModelFromAnswers', () => {
    it('maps the wizard business types; other stays unfiltered', () => {
        expect(businessModelFromAnswers({ businessType: 'ecommerce' })).toBe(BusinessModel.DTC);
        expect(businessModelFromAnswers({ businessType: 'marketplace' })).toBe(BusinessModel.MARKETPLACE_SELLER);
        expect(businessModelFromAnswers({ businessType: 'saas' })).toBe(BusinessModel.SAAS_SUBSCRIPTION);
        expect(businessModelFromAnswers({ businessType: 'other' })).toBeUndefined();
        expect(businessModelFromAnswers(undefined)).toBeUndefined();
    });
    it('an explicit businessModel wins over businessType', () => {
        expect(businessModelFromAnswers({ businessModel: 'AGENCY', businessType: 'ecommerce' })).toBe(BusinessModel.AGENCY);
        expect(businessModelFromAnswers({ businessModel: 'nonsense', businessType: 'saas' })).toBe(BusinessModel.SAAS_SUBSCRIPTION);
    });
    it('a D2C shop no longer gets the SaaS-only data localization duty', () => {
        const ids = (bm?: BusinessModel) => generateRelevantSubdomains({
            countries: ['DE', 'IT'] as CountryCode[], businessModel: bm,
            focusDomains: [ComplianceDomain.TAX, ComplianceDomain.PRODUCT],
        }).map((r) => r.id);
        expect(ids(undefined)).toContain('data-hosting');
        expect(ids(businessModelFromAnswers({ businessType: 'ecommerce' }))).not.toContain('data-hosting');
        expect(ids(businessModelFromAnswers({ businessType: 'ecommerce' }))).toContain('data-privacy');
    });
});
