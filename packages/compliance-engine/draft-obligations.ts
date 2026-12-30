import { ComplianceDomain, type ComplianceSubdomainTemplate } from './domain-schema.js';
import type { ObligationEnrichment } from './obligation-enrichment.js';

// ─── Pflichten im Entwurf: nur in der Testansicht eines Testkontos ───────────
// Rechtsaenderungen, die die Fachpruefung am 30.12.2026 gemeldet hat (EUDR,
// E-Rechnung im deutschen B2B, CPSC-eFiling). Sie stehen bewusst NICHT in
// DomainTemplateLibrary: jede Flaeche, die diese Bibliothek liest (Bereichs-
// und Marktseiten, Dashboard, Exporte), soll sie nicht zeigen, bevor die
// Fachpruefung sie freigegeben hat. Nur der Generator nimmt sie auf, und nur
// mit `includeDrafts` — die API setzt das allein fuer die Testansicht eines
// gekennzeichneten Testkontos (RULE_DRAFT_PREVIEW, wie bei den VAT-Regeln).
//
// Keine dieser Zeilen kann "confirmed" werden: Der Wizard fragt die Punkte
// nicht, die sie entscheiden (Rule.specifics in evidence.ts). Fehlt eine
// Angabe, steht die Zeile auf "open" und nennt sie. Bussgelder werden nicht
// gezeigt (kein penaltyCeiling), solange keine Obergrenze am Primaertext
// geprueft ist. Texte nur Englisch (erste Testwelle); die uebrigen Sprachen
// kommen mit der Freigabe.
//
// Freigabe fuer normale Konten: Vorlage nach DomainTemplateLibrary und
// Anreicherung nach ObligationEnrichmentMap verschieben, Uebersetzungen
// ergaenzen. Das entscheidet Aktamir nach der gemeinsamen Pruefung.

export const DRAFT_OBLIGATION_IDS = new Set(['env-eudr-due-diligence', 'tax-einvoice-de', 'prod-cpsc-efiling']);

export const DraftTemplateLibrary: Partial<Record<ComplianceDomain, ComplianceSubdomainTemplate[]>> = {
    [ComplianceDomain.ENVIRONMENT]: [
        {
            id: 'env-eudr-due-diligence',
            label: 'Deforestation-free products (EUDR)',
            description: 'Due diligence and a due diligence statement for products containing cattle, cocoa, coffee, oil palm, rubber, soya or wood placed on or exported from the EU market.',
            triggerTags: ['physical_goods', 'import', 'supply_chain'],
            applicableBusinessModels: ['DTC', 'MARKETPLACE_SELLER'],
            riskWeight: 7,
            celex: '32023R1115',
        },
    ],
    [ComplianceDomain.TAX]: [
        {
            id: 'tax-einvoice-de',
            label: 'E-invoicing for domestic B2B sales (Germany)',
            description: 'Issuing structured electronic invoices to other businesses in Germany, with a phase-in by prior-year turnover.',
            triggerTags: ['b2b', 'invoicing'],
            applicableBusinessModels: ['DTC', 'MARKETPLACE_SELLER', 'SAAS_SUBSCRIPTION', 'AGENCY'],
            riskWeight: 6,
        },
    ],
    [ComplianceDomain.PRODUCT]: [
        {
            id: 'prod-cpsc-efiling',
            label: 'Certificate eFiling at US import (CPSC)',
            description: 'Filing the product safety certificate electronically with the import entry for regulated consumer products.',
            triggerTags: ['physical_goods', 'import', 'us'],
            applicableBusinessModels: ['DTC', 'MARKETPLACE_SELLER'],
            riskWeight: 7,
        },
    ],
};

/** Anreicherung der Entwuerfe, aufgebaut wie ObligationEnrichmentMap.
 *  `penalty` und `due` sind Pflichtfelder des Typs; sie verlassen die Engine
 *  ohne `penaltyCeiling.basis` nicht (generator: shownPenalty). */
export const DraftEnrichmentMap: Record<string, Partial<Record<string, ObligationEnrichment>>> = {
    // VO (EU) 2023/1115, Geltungsbeginn nach VO (EU) 2025/2650: grosse und
    // mittlere Unternehmen ab 30.12.2026, Kleinst- und Kleinunternehmen ab
    // 30.06.2027 (Meldung der Fachpruefung 30.12.2026, EC-Seite Access2Markets).
    'env-eudr-due-diligence': {
        default: { source: 'EUDR (EU) 2023/1115, as amended by (EU) 2025/2650', penalty: 'national penalties under Art. 25', due: 'Ongoing', appliesFrom: '2026-12-30', appliesFromConditional: true, scope: 'eu' },
    },
    // Nur Deutschland. Ausstellen ab 01.01.2027 bei Vorjahresumsatz ueber
    // 800.000 EUR, sonst ab 01.01.2028; Empfang seit 01.01.2025 (Meldung der
    // Fachpruefung 30.12.2026, DIHK). Fundstelle noch gegen den Gesetzestext
    // pruefen.
    'tax-einvoice-de': {
        DE: { source: 'UStG § 14 (e-invoice) with transitional rules in § 27 Abs. 38', penalty: 'not assessed', due: 'Ongoing', appliesFrom: '2027-01-01', appliesFromConditional: true },
    },
    // Nur USA. eFiling fuer die meisten Einfuhren seit 08.07.2026, fuer
    // Waren aus einer Foreign-Trade Zone ab 08.01.2027 (Federal Register
    // 2025-18521). Der Termin fuer Postsendungen ist nicht am Primaertext
    // geprueft und steht deshalb nicht hier.
    'prod-cpsc-efiling': {
        US: { source: 'CPSA 15 U.S.C. § 2063; 16 CFR part 1110 (eFiling)', penalty: 'not assessed', due: 'Each import entry', appliesFrom: '2026-07-08', appliesFromConditional: true },
    },
};
