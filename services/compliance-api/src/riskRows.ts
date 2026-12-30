import {
    generateRelevantSubdomains, isKnownCountry, countryPhases, factsFromAnswers, answeredQuestions,
    followsFromAnswers, businessModelFromAnswers,
    type CountryCode, type IndustryType, type ComplianceDomain, type EnrichedSubdomain,
} from '@complihub/compliance-engine';

// ─── Die Zeilen einer Risk Map, an EINER Stelle gerechnet ────────────────────
// Bis 14.12.2026 rechnete die Suche (Ergebnisseite) und das Dashboard (Liste
// der Risk Maps) je fuer sich: die Suche mit Phasen, Sitz, Fakten und Zeilen je
// Land, das Dashboard mit einer aelteren, einfacheren Eingabe. Dieselbe
// gespeicherte Bewertung stand dadurch in der Liste mit einem Markt und 11
// Pflichten und im Detail mit zwei Maerkten und 18 (Befund der Fachpruefung,
// Beta 9702c9d6). Beide rufen jetzt diese Funktionen.

export interface RiskRowScope {
    /** Die Wizard-Antworten, wie die Sitzung sie speichert (`structured_answers`). */
    structured: Record<string, unknown> | null | undefined;
    /** Heimatland des Profils. */
    country: unknown;
    /** Die gewaehlten Bereiche, schon als Engine-Domaenen. */
    focusDomains: ComplianceDomain[];
    /** Pflichten im Entwurf mit auswerten: nur die Testansicht eines
     *  Testkontos (siehe `previewRules` in index.ts). */
    includeDrafts?: boolean;
}

export interface RiskRowPlan {
    phases: ReturnType<typeof countryPhases>;
    /** Heutige und geplante Laender der Pruefung, die die Engine kennt. */
    engineCountries: CountryCode[];
    /** Sitzlaender: nur die Pruefungen, die am Sitz haengen; nie Absatzmarkt. */
    seatCountries: CountryCode[];
    marketPhase: Record<string, 'current' | 'planned' | 'both'>;
}

export function riskRowPlan(scope: Pick<RiskRowScope, 'structured' | 'country'>): RiskRowPlan {
    const s = (scope.structured ?? {}) as Record<string, unknown>;
    const phases = countryPhases({ markets: s.markets, country: scope.country, details: s.details });
    const engineCountries = [...new Set([...phases.current, ...phases.planned])]
        .filter((c): c is CountryCode => isKnownCountry(String(c)));
    const seatCountries = phases.seat.filter((c): c is CountryCode => isKnownCountry(String(c)));
    const marketPhase: RiskRowPlan['marketPhase'] = {};
    for (const c of engineCountries) {
        const cur = phases.current.includes(c), pl = phases.planned.includes(c);
        marketPhase[c] = cur && pl ? 'both' : pl ? 'planned' : 'current';
    }
    return { phases, engineCountries, seatCountries, marketPhase };
}

/** Der Engine-Lauf. Wirft, wenn die Engine scheitert — der Aufrufer
 *  entscheidet, wie er das meldet. Ohne bekanntes Land: keine Zeilen. */
export function riskRows(plan: RiskRowPlan, scope: RiskRowScope): EnrichedSubdomain[] {
    const s = (scope.structured ?? {}) as Record<string, unknown>;
    const { engineCountries, seatCountries, marketPhase } = plan;
    if (!engineCountries.length && !seatCountries.length) return [];
    return generateRelevantSubdomains({
        countries: [...engineCountries, ...seatCountries],
        industry: s.industry as IndustryType,
        businessModel: businessModelFromAnswers(s),
        focusDomains: scope.focusDomains,
        // Ob eine Pflicht gilt, sagen die Antworten, nicht der Klick auf den
        // Bereich (Wizard-Audit F1).
        facts: factsFromAnswers(s),
        includeDrafts: scope.includeDrafts === true,
        // Eine Zeile je Rechtsgrundlage und Phase (CW-F04): jede Zeile traegt
        // die Quelle, die Frist und die Fakten IHRER Laender.
        perCountry: {
            phase: { ...marketPhase, ...Object.fromEntries(seatCountries.map((c) => [c, 'current' as const])) },
            seat: seatCountries,
            factsFor: (cs) => factsFromAnswers(s, cs),
            row: answeredQuestions(s.details),
        },
    });
}

/** Kein Bereich gewaehlt ("I'm not sure what I need"): nur die Zeilen, auf die
 *  eine Antwort deutet (Vorgabe der Fachpruefung, 12.12.2026). */
export function onAnswersBasis(rows: EnrichedSubdomain[], focusDomains: ComplianceDomain[]): {
    basis: 'areas' | 'answers'; rows: EnrichedSubdomain[]; heldBack: EnrichedSubdomain[];
} {
    if (focusDomains.length) return { basis: 'areas', rows, heldBack: [] };
    return { basis: 'answers', rows: rows.filter(followsFromAnswers), heldBack: rows.filter((r) => !followsFromAnswers(r)) };
}
