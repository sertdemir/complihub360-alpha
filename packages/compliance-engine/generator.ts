import { ComplianceDomain, DomainTemplateLibrary, ObligationSeverity, severityFromRiskWeight } from './domain-schema.js';
import { CountryCode, CountryRiskProfile, getCountryRiskProfile } from './country-profile.js';
import { calculateBusinessModifier, IndustryType, BusinessModel } from './business-modifier.js';
import { resolveEnrichment, resolveEnrichmentKey, ObligationEnrichmentMap, type ObligationEnrichment, type PenaltyCeiling } from './obligation-enrichment.js';
import { evaluateEvidence, ruleOf, EU27, type Evidence, type Facts, type RowContext } from './evidence.js';
import { DraftTemplateLibrary, DraftEnrichmentMap, DRAFT_OBLIGATION_IDS } from './draft-obligations.js';

export interface GeneratorContext {
    countries: CountryCode[];
    industry?: IndustryType;
    businessModel?: BusinessModel;
    /** Domains the user explicitly selected (wizard step 3). Always included
     *  on top of the score-ranked selection and sorted first — selection is
     *  interest, not proof: whether a duty applies comes from `facts`. */
    focusDomains?: ComplianceDomain[];
    /** What the answers say about the business (evidence.ts, Wizard-Audit F1). */
    facts?: Facts;
    /** Eine Zeile je Rechtsgrundlage und Phase statt einer Zeile fuer alle
     *  Laender (Feedback CW-F04, 19.11.2026). Ohne dieses Feld bleibt es bei
     *  der alten Sammelzeile — das Dashboard zaehlt weiter Vorlagen. */
    perCountry?: {
        /** Land → heutige oder geplante Taetigkeit. 'both' zaehlt als heute. */
        phase: Record<string, 'current' | 'planned' | 'both'>;
        /** Die Fakten fuer genau diese Laender (factsFromAnswers mit Ausschnitt). */
        factsFor: (countries: CountryCode[]) => Facts;
        /** Schon beantwortete Fragen und "keine Verpackung". */
        row?: Pick<RowContext, 'answered' | 'packagingNone' | 'packagingAnswers' | 'salesPackaging' | 'salesPackagingAlsoShipping' | 'eprDe' | 'formation' | 'seat'>;
        /** Laender, die NUR als Sitz geprueft werden — kein Absatzmarkt
         *  (Beta-QA 29.11.2026, T02). Sie bekommen allein die Pruefungen, die
         *  am Sitz haengen, und ihre Zeilen tragen `basis: 'establishment'`. */
        seat?: string[];
    };
    /** Pflichten im Entwurf (draft-obligations.ts) mit auswerten. Nur fuer
     *  die Testansicht eines Testkontos; nur mit `perCountry`. */
    includeDrafts?: boolean;
}

/** Wo die Pflicht in einem Land anders heisst als die Vorlage. Die Vorlage
 *  "VAT Registration & Filing" ist fuer die USA sachlich falsch benannt: dort
 *  gibt es keine Mehrwertsteuer, die Quelle der Zeile sind die
 *  Sales-Tax-Regeln der Bundesstaaten. Nur die Benennung — keine neue Regel. */
const MARKET_LABELS: Record<string, Partial<Record<CountryCode, { label: string; description: string }>>> = {
    'tax-vat-registration': {
        US: {
            label: 'US Sales Tax (state level)',
            description: 'Registering for and filing state sales tax once a state\'s economic-nexus threshold is crossed.',
        },
    },
    // Deutschland: die Registrierung ist ein eigener Schritt neben
    // Systembeteiligung, Mengenmeldung und Bevollmaechtigtem.
    'prod-epr': {
        DE: {
            label: 'Registration in the LUCID packaging register',
            description: 'Register as a producer in the LUCID packaging register before placing packaged goods on the German market.',
        },
        US: {
            label: 'Packaging programs in individual US states',
            description: 'Some US states run their own packaging programs, for example Oregon, California and Washington. Whether one applies to your business depends on the state, the packaging, your role and possible exceptions.',
        },
    },
};

export interface EnrichedSubdomain {
    id: string;
    /** Die Zeile stammt aus einem Entwurf (draft-obligations.ts) und ist
     *  fachlich noch nicht freigegeben. */
    draft?: true;
    label: string;
    description: string;
    domain: ComplianceDomain;
    severity: ObligationSeverity;
    riskWeight: number;
    /** Requested countries the obligation was evaluated for; empty = EU-wide. */
    markets: CountryCode[];
    /** true when the user explicitly picked this domain in the wizard. */
    focus: boolean;
    /** Whether the answers carry this duty — confirmed, likely or open. */
    evidence: Evidence;
    source?: string;
    penalty?: string;
    /** How the entry stands to national law, set only where it came from the
     *  'default' entry (see ObligationEnrichment.scope). On 'placeholder'
     *  `source` is left out ON PURPOSE: the string there is shaped like a
     *  citation and cites nothing. Every surface — Risk Map, PDF, dossier,
     *  assistant context — reads this instead of printing it as a legal basis. */
    scope?: 'eu' | 'national-pending' | 'placeholder';
    /** `<subdomainId>.<country|default>` — the key the UI translates `penalty`
     *  by (common:compliance.penaltyText.*). Absent when there is no entry. */
    penaltyKey?: string;
    penaltyMaxEur?: number;
    /** Die belegte Obergrenze, so wie das Gesetz sie fuehrt. Reist seit dem
     *  19.09. mit, damit die Risikokarte dieselbe Quelle liest wie die
     *  Bereichsseiten — `penalty` ist ein redaktioneller Satz und kann von der
     *  belegten Zahl abweichen, ohne dass es auffaellt. Genau das war der
     *  Fall: dort stand "up to EUR 30,000 per year", waehrend die Obergrenze
     *  laengst 7.500 EUR JE EINHEIT lautete. */
    penaltyCeiling?: PenaltyCeiling;
    due?: string;
    dueDays?: number;
    /** ISO date the obligation starts to apply; absent = applicable today. */
    appliesFrom?: string;
    /** Der Beginn haengt an einem spaeteren Rechtsakt; `appliesFrom` ist dann
     *  der frueheste Tag. */
    appliesFromConditional?: boolean;
    /** CELEX id of the underlying EU act (verified against EUR-Lex). */
    celex?: string;
    /** Deep link to the authoritative, always-current text on EUR-Lex. */
    sourceUrl?: string;
    /** Was der Link oeffnet, wenn das NICHT `source` ist: eine Zeile mit
     *  nationaler Fundstelle (UStG) verlinkt den EU-Rechtsakt dahinter und
     *  muss ihn auch so nennen (CW-F04: Beschriftung und Linkziel). */
    sourceUrlLabel?: string;
    /** Amtliche Seiten zu einer Hinweiszeile (z. B. je US-Gliedstaat). */
    sourceLinks?: Array<{ label: string; url: string }>;
    /** Die Zeile ist ein Hinweis und behauptet keine Pflicht. */
    hint?: boolean;
    /** Eindeutig je Zeile; `id` bleibt die Vorlage und kann sich wiederholen. */
    key?: string;
    /** Heutige oder geplante Taetigkeit — nur mit `perCountry`. */
    phase?: 'current' | 'planned';
    /** 'establishment': die Zeile steht da, weil das Unternehmen dort seinen
     *  Sitz hat — nicht, weil es dort verkauft. */
    basis?: 'establishment';
    /** `<id>.<Land>`, wenn die Zeile in diesem Land anders heisst (MARKET_LABELS). */
    labelKey?: string;
}

/** EUR-Lex permalink for a CELEX id. The language segment only switches the
 *  interface/translation shown — the act itself is the same document. */
export function eurLexUrl(celex: string, lang = 'EN'): string {
    return `https://eur-lex.europa.eu/legal-content/${lang.toUpperCase()}/TXT/?uri=CELEX:${celex}`;
}

export function aggregateCountryRiskProfiles(countries: CountryCode[]): CountryRiskProfile {
    if (countries.length === 0) {
        throw new Error('At least one country must be provided.');
    }

    const baseProfiles = countries.map(getCountryRiskProfile);

    const aggregatedWeights: Record<ComplianceDomain, number> = {
        [ComplianceDomain.TAX]: 0,
        [ComplianceDomain.PRODUCT]: 0,
        [ComplianceDomain.MARKETING]: 0,
        [ComplianceDomain.DATA]: 0,
        [ComplianceDomain.CORPORATE]: 0,
        [ComplianceDomain.ONGOING_MONITORING]: 0,
        [ComplianceDomain.LOGISTICS]: 0,
        [ComplianceDomain.LEGAL]: 0,
        [ComplianceDomain.ENVIRONMENT]: 0
    };

    let maxStrictness = 0;
    let maxEnforcement = 0;

    for (const profile of baseProfiles) {
        // Aggregation Rules: Weights are SUM, Strictness/Enforcement are MAX
        for (const domain in aggregatedWeights) {
            aggregatedWeights[domain as ComplianceDomain] += profile.domainWeights[domain as ComplianceDomain];
        }
        maxStrictness = Math.max(maxStrictness, profile.strictnessScore);
        maxEnforcement = Math.max(maxEnforcement, profile.enforcementIntensity);
    }

    return {
        domainWeights: aggregatedWeights,
        strictnessScore: maxStrictness,
        enforcementIntensity: maxEnforcement
    };
}

export function generateRelevantSubdomains(context: GeneratorContext): EnrichedSubdomain[] {
    // 1) Load/Aggregate country profiles
    const aggregatedProfile = aggregateCountryRiskProfiles(context.countries);

    // 2 & 3) Calculate weighted domain scores & apply industry modifiers
    const domainScores = Object.entries(aggregatedProfile.domainWeights).map(([domainStr, baseScore]) => {
        const domain = domainStr as ComplianceDomain;
        const modifier = calculateBusinessModifier(domain, context.industry, context.businessModel);
        return {
            domain,
            score: baseScore + modifier
        };
    });

    // 4) Sort domains by score descending, alphabetically on tie for determinism
    domainScores.sort((a, b) => {
        if (b.score !== a.score) {
            return b.score - a.score;
        }
        return a.domain.localeCompare(b.domain);
    });

    // 5) Domain selection: every explicitly requested focus domain first,
    //    then ALL remaining domains in score order. Bis 30.11.2026 wurde auf
    //    vier Bereiche aufgefuellt und der Rest verworfen — damit entschied der
    //    Vertriebsweg ueber die Punktzahl, ob Verpackung oder Datenschutz
    //    ueberhaupt erschien (Beta-QA 29.11.2026, S2/S3). Ob eine Pruefung
    //    relevant ist, sagen die Antworten je Zeile, nicht eine Rangliste.
    const focus = new Set(context.focusDomains ?? []);
    const selected: ComplianceDomain[] = [
        ...domainScores.filter(ds => focus.has(ds.domain)).map(ds => ds.domain),
        ...domainScores.filter(ds => !focus.has(ds.domain)).map(ds => ds.domain),
    ];

    // 6) Select subdomains based on domain + businessModel, enriched with the
    //    editorial legal metadata (severity, statute, penalty, deadline).
    const results: EnrichedSubdomain[] = [];

    for (const domain of selected) {
        const drafts = context.includeDrafts && context.perCountry ? DraftTemplateLibrary[domain] ?? [] : [];
        const templates = [...(DomainTemplateLibrary[domain] ?? []), ...drafts];
        if (!templates.length) continue;

        for (const template of templates) {
            // Filter by business model if one is specified — but never filter
            // away a domain the user explicitly asked for.
            if (!focus.has(domain) && context.businessModel && !template.applicableBusinessModels.includes(context.businessModel)) {
                continue;
            }
            if (context.perCountry) {
                const rows = rowsPerSource(template, domain, focus.has(domain), context.countries, context.perCountry);
                results.push(...(DRAFT_OBLIGATION_IDS.has(template.id) ? rows.map((r) => ({ ...r, draft: true as const })) : rows));
                continue;
            }
            if (explicitlyExcluded(template.id, context.facts)) continue;
            const enrichment = resolveEnrichment(template.id, context.countries);
            if (!enrichment && NATIONAL_TEMPLATES.has(template.id)) continue;
            const enrichmentKey = resolveEnrichmentKey(template.id, context.countries);
            // Absent on a default entry is read as 'eu' (back-compatibility,
            // see ObligationEnrichment.scope); a country override has none.
            const scope = enrichmentKey === 'default' ? enrichment?.scope ?? 'eu' : undefined;
            results.push({
                id: template.id,
                label: template.label,
                description: template.description,
                domain,
                severity: severityFromRiskWeight(template.riskWeight),
                riskWeight: template.riskWeight,
                markets: enrichment?.scope === 'eu' ? [] : context.countries,
                focus: focus.has(domain),
                evidence: evaluateEvidence(template.id, context.facts ?? {}),
                source: scope === 'placeholder' ? undefined : enrichment?.source,
                scope,
                ...shownPenalty(enrichment, enrichmentKey ? `${template.id}.${enrichmentKey}` : undefined),
                appliesFrom: enrichment?.appliesFrom,
                appliesFromConditional: enrichment?.appliesFromConditional,
                celex: template.celex,
                sourceUrl: template.celex ? eurLexUrl(template.celex) : undefined,
            });
        }
    }

    // Focus-domain obligations first, then by risk weight — the table reads
    // top-down as "what you asked about, worst first".
    results.sort((a, b) => {
        if (a.focus !== b.focus) return a.focus ? -1 : 1;
        if (b.riskWeight !== a.riskWeight) return b.riskWeight - a.riskWeight;
        return a.id.localeCompare(b.id);
    });

    return results;
}

type Template = (typeof DomainTemplateLibrary)[ComplianceDomain][number];

/** Was eine Zeile an Bussgeld zeigt: nur die BELEGTE Obergrenze mit
 *  Fundstelle (`penaltyCeiling.basis`). Der redaktionelle Satz `penalty`
 *  ohne Fundstelle, der Melderhythmus (`due`) und die "typischen Tage"
 *  (`dueDays`) verlassen die Engine nicht mehr: Sie sahen aus wie die
 *  persoenliche Frist des Nutzers und hatten keine amtliche Quelle
 *  (Freigabe der Mitgruenderin, 30.11.2026). Was wann einzureichen ist,
 *  klaert der Anbieter am Einzelfall. */
function shownPenalty(entry: ObligationEnrichment | null | undefined, key: string | undefined): Pick<EnrichedSubdomain, 'penalty' | 'penaltyKey' | 'penaltyMaxEur' | 'penaltyCeiling'> {
    if (!entry?.penaltyCeiling?.basis) return {};
    return { penalty: entry.penalty, penaltyKey: key, penaltyMaxEur: entry.penaltyMaxEur, penaltyCeiling: entry.penaltyCeiling };
}

/** Vorlagen, deren Name ein EU-Regime ist. Fuer ein Nicht-EU-Land ohne
 *  eigenen Eintrag entsteht daraus keine Zeile. */
const EU_REGIME_TEMPLATES = new Set(['env-weee-registration', 'env-reach-substances', 'log-eori', 'monitor-trader-traceability', 'env-eudr-due-diligence']);

/** Vorlagen, die ein Schritt EINES nationalen Regimes sind (deutsche
 *  Verpackungs-EPR). Eine Zeile entsteht nur fuer ein Land mit eigenem
 *  Eintrag — nie als Platzhalter fuer andere Laender. */
const NATIONAL_TEMPLATES = new Set(['prod-epr-system-participation', 'prod-epr-volume-reporting', 'prod-epr-authorized-representative', 'tax-einvoice-de', 'prod-cpsc-efiling']);
/** Entfaellt, wenn das Unternehmen im Land niedergelassen ist: der
 *  Bevollmaechtigte ist fuer Hersteller ohne Niederlassung dort. */
const WITHOUT_ESTABLISHMENT_ONLY = new Set(['prod-epr-authorized-representative']);
type PackagingRow = Pick<RowContext, 'answered' | 'packagingNone' | 'packagingAnswers' | 'salesPackaging' | 'salesPackagingAlsoShipping'> | undefined;

/** Trifft nur, wer Verkaufsverpackungen befuellt (PPWR Art. 24 Abs. 4,
 *  Vorgaben der Mitgruenderin vom 06.12.2026). Die gezielte Antwort geht vor:
 *  "befuellt selbst" oder "beides" laesst die Zeile stehen, "nur separate
 *  Versandverpackung" oder "weder noch" laesst sie entfallen. Ohne diese
 *  Antwort (oder bei "nicht sicher") entfaellt sie nur, wenn der Nutzer allein
 *  eine separate Versandverpackung hinzufuegt; sonst bleibt sie und nennt den
 *  offenen Punkt. */
const SALES_PACKAGING_FILLER_ONLY = new Set(['prod-packaging-sales-empty-space']);
function fillerRowDropped(templateId: string, row: PackagingRow): boolean {
    if (!SALES_PACKAGING_FILLER_ONLY.has(templateId)) return false;
    if (row?.salesPackaging === 'fill' || row?.salesPackaging === 'both') return false;
    if (row?.salesPackaging === 'shipping-only' || row?.salesPackaging === 'neither') return true;
    return !row?.packagingNone && !!row?.packagingAnswers?.includes('packaging_shipping') && !row.packagingAnswers.includes('packaging_repack');
}

/** Die 50-%-Grenze (Art. 24 Abs. 1) entfaellt fuer eine Verkaufsverpackung,
 *  die selbst als Versandverpackung dient (Abs. 5). Die Zeile entfaellt nur,
 *  wenn es daneben keinen separaten Versandkarton gibt — fuer den gilt Abs. 1
 *  unabhaengig. Der Grund steht an der Zeile nach Abs. 4. */
const CAP_ROW = 'prod-packaging-empty-space';
function capRowDropped(templateId: string, row: PackagingRow): boolean {
    return templateId === CAP_ROW && row?.salesPackaging === 'fill' && row.salesPackagingAlsoShipping === true
        && !row.packagingAnswers?.includes('packaging_shipping');
}

/** Ein ausdrueckliches Nein laesst die Zeile entfallen (WEEE, Batterien).
 *  Ein unbekannter Fakt nie: dann bleibt sie als offener Punkt stehen. */
const DROPPED_ON_EXPLICIT_NO: Record<string, keyof Facts> = { 'env-weee-registration': 'electronics', 'env-batteries-epr': 'batteries' };
/** Relevanzfilter (Beta-Feedback 11.12.2026): Wer ausdruecklich nur digitale
 *  Produkte oder Dienstleistungen anbietet, bekommt keine Zeile, die an
 *  physischer Ware haengt — auch keine Elektro- oder Batteriezeile. Wer
 *  ausdruecklich keinen Marktplatz betreibt, keine Betreiberzeile. Wie oben:
 *  nur das ausdrueckliche Nein, ein unbekannter Fakt laesst die Zeile offen. */
const ONLY_ON_EXPLICIT_YES: Record<string, keyof Facts> = { 'monitor-kyb': 'aml_obliged' };
const NO_GOODS_NO_ROW = new Set(['env-weee-registration', 'env-batteries-epr']);
function explicitlyExcluded(templateId: string, facts: Facts | undefined): boolean {
    if (!facts) return false;
    // Nur bei einem ausdruecklichen Ja: ohne diese Angabe waere die Zeile fuer
    // jeden eine offene Pruefung, die niemand beantworten kann.
    const needsYes = ONLY_ON_EXPLICIT_YES[templateId];
    if (needsYes && facts[needsYes] !== true) return true;
    const fact = DROPPED_ON_EXPLICIT_NO[templateId];
    if (fact && facts[fact] === false) return true;
    if (facts.physical_goods === false && NO_GOODS_NO_ROW.has(templateId)) return true;
    const requires = ruleOf(templateId)?.requires ?? [];
    return requires.some((r) => (r === 'physical_goods' || r === 'marketplace_operator') && facts[r] === false);
}

/** "Unternehmen gruenden" (Beta-Feedback 11.12.2026): In einem Land, in dem
 *  das Unternehmen erst gegruendet werden soll, ist die Registereintragung
 *  keine offene Pruefung, sondern Teil eines geplanten Schritts. Die Zeile
 *  heisst dort so, steht unter den geplanten Schritten und nennt weder
 *  Quelle noch Frist noch Bussgeld: welcher staatliche oder lokale Schritt
 *  es wird, haengt an Ort und Rechtsform, und die sind noch nicht geklaert. */
const FORMATION_ROW = {
    label: 'Set up your company',
    description: 'Choose the legal form and the place of registration. The concrete registration step follows from both.',
};

/** Eine Zeile ohne hinterlegte Rechtsquelle fuer ihr Land behauptet nichts:
 *  Sie ist hoechstens "open" — auch wenn die Antworten des Nutzers die
 *  EU-Vorlage tragen wuerden (Beta-QA 29.11.2026: "US batteries" unter
 *  "Applies" ohne Quelle). Dass UNS die Quelle fehlt, ist fehlende Abdeckung
 *  und keine Frage an den Nutzer: es steht deshalb nicht unter `decides`,
 *  die Oberflaeche liest es aus `scope: 'placeholder'`. */
function withoutSource(evidence: Evidence, noSource: boolean): Evidence {
    return noSource ? { ...evidence, state: 'open' } : evidence;
}

/** Eine Hinweiszeile behauptet keine Pflicht: sie steht unter "open" und
 *  nennt die eine Sache, die entscheidet — gleich, wie gut die Antworten die
 *  Vorlage tragen. Rueckfragen der Vorlage (`ask`) gehoeren zum Regime eines
 *  anderen Landes und entfallen. */
function asHint(evidence: Evidence, hint: ObligationEnrichment['hint']): Evidence {
    if (!hint) return evidence;
    return { state: 'open', supports: evidence.supports, decides: [hint.decides as Evidence['decides'][number]] };
}

/** Eine Zeile je Rechtsgrundlage und Phase (CW-F04).
 *
 *  Bis 19.11.2026 gab es je Vorlage EINE Zeile fuer alle Laender, und sie
 *  trug Quelle, Frist und Bussgeld des ersten Landes mit eigenem Eintrag: eine
 *  Zeile "TR · DE · US · IT" zitierte das tuerkische KDV-Gesetz, und der Link
 *  oeffnete die EU-Richtlinie. Jetzt:
 *
 *  - Jedes Land loest seinen eigenen Eintrag auf. Laender mit demselben
 *    Eintrag und derselben Phase teilen sich eine Zeile.
 *  - Der 'default'-Eintrag ist ein EU-Rechtsakt und gilt nur fuer EU-Laender
 *    — ausser er ist selbst nur ein Platzhalter. Ein Nicht-EU-Land ohne
 *    eigenen Eintrag bekommt eine Zeile OHNE Quelle ('placeholder'), statt
 *    eine EU-Norm zu erben.
 *  - Der EUR-Lex-Link haengt nur an Zeilen mit EU-Land.
 *  - Eine geplante Zeile hat keine Frist in Tagen: ein Plan ist nicht faellig. */
function rowsPerSource(
    template: Template,
    domain: ComplianceDomain,
    isFocus: boolean,
    countries: CountryCode[],
    per: NonNullable<GeneratorContext['perCountry']>,
): EnrichedSubdomain[] {
    if (fillerRowDropped(template.id, per.row) || capRowDropped(template.id, per.row)) return [];
    const entries = ObligationEnrichmentMap[template.id] ?? DraftEnrichmentMap[template.id] ?? {};
    const fallback = entries.default;
    const fallbackScope = fallback ? fallback.scope ?? 'eu' : undefined;
    type Group = { key: CountryCode | 'default' | null; entry: ObligationEnrichment | null; phase: 'current' | 'planned'; countries: CountryCode[]; bySeat: boolean; formation: boolean };
    const formationIn = new Set(template.id === 'corp-registration' ? (per.row?.formation ?? []).map((x) => x.toUpperCase()) : []);
    const groups = new Map<string, Group>();
    const seat = new Set(per.seat ?? []);
    for (const c of countries) {
        const inEu = EU27.has(c);
        const own = entries[c];
        // Ein reines Sitzland ist kein Absatzmarkt: dort zaehlen nur die
        // Pruefungen, die am Sitz haengen (Koerperschaftsteuer, Registrierung).
        const bySeat = seat.has(c);
        if (bySeat && !ruleOf(template.id)?.requires.includes('established_in_market')) continue;
        // Eine Vorlage, deren Regel selbst "verkauft in die EU" verlangt, IST
        // die EU-Pflicht (PPWR, Intrastat). Fuer ein Nicht-EU-Land ohne eigenen
        // Eintrag gibt es dazu nichts zu sagen — keine Zeile, statt "PPWR · US".
        if (!own && !inEu && ruleOf(template.id)?.requires.includes('eu_market')) continue;
        // Dasselbe gilt fuer Vorlagen, die ein EU-Regime beim Namen nennen
        // (Beta-QA 29.11.2026: "US WEEE", "US REACH", "US EORI"). Ohne eigenen
        // Landeseintrag waere die Zeile eine Spiegelregel, die es so nicht gibt.
        if (!own && !inEu && EU_REGIME_TEMPLATES.has(template.id)) continue;
        if (!own && NATIONAL_TEMPLATES.has(template.id)) continue;
        if (explicitlyExcluded(template.id, per.factsFor([c]))) continue;
        if (WITHOUT_ESTABLISHMENT_ONLY.has(template.id) && per.factsFor([c]).established_in_market === true) continue;
        const key: Group['key'] = own ? c : fallback && (fallbackScope === 'placeholder' || inEu) ? 'default' : null;
        const entry = own ?? (key === 'default' ? fallback ?? null : null);
        const phase = per.phase[c] === 'planned' ? 'planned' : 'current';
        // Gleicher Inhalt = gleiche Zeile: mehrere Vorlagen fuehren unter 'DE'
        // woertlich den EU-Eintrag. Ein eigener Landesname trennt immer.
        const named = MARKET_LABELS[template.id]?.[c] ? c : '';
        // Eine geplante Gruendung ist ein eigener Schritt, gleich in welchem Land.
        const formation = phase === 'planned' && formationIn.has(c);
        const sig = formation ? 'formation' : [entry ? `${entry.source}|${entry.penalty}` : 'none', phase, inEu ? 'eu' : 'non-eu', named, bySeat ? 'seat' : ''].join('#');
        const g = groups.get(sig);
        if (g) g.countries.push(c);
        else groups.set(sig, { key, entry, phase, countries: [c], bySeat, formation });
    }
    return [...groups.values()].map((g) => {
        if (g.formation) {
            return {
                id: template.id,
                key: `${template.id}@${g.countries.join('+')}:formation`,
                label: FORMATION_ROW.label,
                labelKey: `${template.id}.formation`,
                description: FORMATION_ROW.description,
                domain,
                severity: severityFromRiskWeight(template.riskWeight),
                riskWeight: template.riskWeight,
                markets: g.countries,
                phase: 'planned' as const,
                focus: isFocus,
                evidence: { state: 'likely' as const, supports: ['planned_formation' as const], decides: ['legal_form_and_place' as const] },
            };
        }
        const inEu = EU27.has(g.countries[0]);
        const scope = !g.entry ? 'placeholder' as const : g.key === 'default' ? g.entry.scope ?? 'eu' : undefined;
        const named = g.countries.length === 1 ? MARKET_LABELS[template.id]?.[g.countries[0]] : undefined;
        const link = inEu && template.celex ? eurLexUrl(template.celex) : undefined;
        // Nationale Fundstelle + EU-Link: der Link nennt den EU-Rechtsakt.
        const euAct = fallback && fallbackScope !== 'placeholder' ? fallback.source : `CELEX ${template.celex}`;
        // Fuehrt der Landeseintrag woertlich den EU-Rechtsakt, ist der Link
        // schon richtig beschriftet.
        const linkLabel = link && g.key !== 'default' && g.entry?.source !== euAct ? euAct : undefined;
        return {
            id: template.id,
            key: `${template.id}@${g.countries.join('+')}:${g.phase}`,
            label: named?.label ?? template.label,
            labelKey: named ? `${template.id}.${g.countries[0]}` : undefined,
            description: named?.description ?? template.description,
            domain,
            severity: severityFromRiskWeight(template.riskWeight),
            riskWeight: template.riskWeight,
            markets: g.countries,
            phase: g.phase,
            focus: isFocus,
            evidence: asHint(withoutSource(evaluateEvidence(template.id, per.factsFor(g.countries), { ...per.row, euRow: inEu, markets: g.countries }), scope === 'placeholder'), g.entry?.hint),
            source: scope === 'placeholder' ? undefined : g.entry?.source,
            sourceLinks: g.entry?.links,
            hint: g.entry?.hint ? true : undefined,
            scope,
            ...shownPenalty(g.entry, g.entry && g.key ? `${template.id}.${g.key}` : undefined),
            basis: g.bySeat ? 'establishment' as const : undefined,
            appliesFrom: g.entry?.appliesFrom,
            appliesFromConditional: g.entry?.appliesFromConditional,
            celex: inEu ? template.celex : undefined,
            sourceUrl: link,
            sourceUrlLabel: linkLabel,
        };
    });
}
