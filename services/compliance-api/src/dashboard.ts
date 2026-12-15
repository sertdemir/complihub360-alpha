import type { ServerResponse } from 'http';
import { ComplianceDomain, assessmentOf, vatChecksFor, type CountryCode, type EnrichedSubdomain } from '@complihub/compliance-engine';
import { structuredLog } from '@complihub360/types';
import { supabaseApi } from './supabase.js';
import { riskRowPlan, riskRows, onAnswersBasis } from './riskRows.js';

// ─── Kennzahlen des Arbeitsbereichs ──────────────────────────────────────────
// Das Dashboard zeigte bis 2026-08-30 fest verdrahtete Zahlen — 3 Anfragen,
// 12 Pflichten, 4 Sitzungen —, unabhaengig davon, wem es gehoert. Ein frisch
// angelegtes Konto sah dieselbe erfundene Lage wie jedes andere. Fuer eine
// Demo war das gedacht; fuer echte Nutzer ist es eine Falschaussage.
//
// Warum das serverseitig gerechnet wird und nicht im Browser: die Pflichten
// einer Sitzung liegen NIRGENDS gespeichert. Sie entstehen jedes Mal neu,
// wenn die Engine ueber die Antworten laeuft (`answers` in `sessions`).
// Der Browser muesste dafuer pro Sitzung einen Suchlauf ausloesen — bei acht
// Sitzungen acht Roundtrips, nur um vier Zahlen anzuzeigen. Hier ist es ein
// Aufruf, und die Engine laeuft im selben Prozess.
//
// Was hier NICHT steht: eine "naechste Frist". Die Kadenzen der Engine sind
// redaktionelle Rhythmen ("jaehrlich", "quartalsweise"), keine Termine —
// daraus ein Datum zu machen hiesse, eine Faelligkeit zu behaupten, die
// niemand geprueft hat. Die Kachel dafuer faellt weg, bis es Stammdaten gibt.

// Wizard-Slugs → Engine-Domaenen. Liegt hier und nicht im Suchpfad, weil
// beide dieselbe Abbildung brauchen und zwei Kopien auseinanderlaufen.
export const SLUG_TO_ENGINE: Record<string, ComplianceDomain> = {
    'tax-vat': ComplianceDomain.TAX,
    'product-packaging': ComplianceDomain.PRODUCT,
    'product-compliance': ComplianceDomain.PRODUCT,
    'data-privacy': ComplianceDomain.DATA,
    'marketing-seo': ComplianceDomain.MARKETING,
    'corporate-structure': ComplianceDomain.CORPORATE,
    'logistics-customs': ComplianceDomain.LOGISTICS,
    'legal-advisory': ComplianceDomain.LEGAL,
    'environment': ComplianceDomain.ENVIRONMENT,
};

// Bereiche, die im Wizard mehr umfassen als ihre Haupt-Domaene. "EPR &
// Packaging" fragt Elektronik und Batterien ab (Wizard v1a); deren Pflichten
// (Batterien, WEEE, REACH) fuehrt die Engine unter ENVIRONMENT. Ohne diese
// Zeile trugen sie auf der Risk Map "Outside the areas you chose", obwohl der
// Nutzer genau danach gefragt worden war (Entscheidung 26.10.2026).
const ALSO_FOCUS: Record<string, ComplianceDomain[]> = {
    'product-packaging': [ComplianceDomain.ENVIRONMENT],
};

/** Gewaehlte Wizard-Bereiche → Fokus-Domaenen der Engine. */
export function focusDomainsFor(slugs: string[]): ComplianceDomain[] {
    return [...new Set(slugs.flatMap((s) => [SLUG_TO_ENGINE[s], ...(ALSO_FOCUS[s] ?? [])]).filter(Boolean))];
}

interface SessionRow {
    id: string;
    country: string | null;
    markets: string[] | null;
    categories: string[] | null;
    label: string | null;
    status: string | null;
    created_at: string;
    updated_at?: string | null;
    answers: Record<string, unknown> | null;
}

/** Antworten, Heimatland und Bereiche einer Sitzung in der Form, in der die
 *  Ergebnisseite sie an die Suche schickt. Aeltere Sitzungen tragen Maerkte
 *  und Bereiche nur in den Spalten der Zeile; die Antworten gewinnen, wo sie
 *  etwas sagen. Kein stilles 'DE': ohne Land gibt es keine Zeilen. */
function scopeOfSession(row: SessionRow) {
    const answers = (row.answers ?? {}) as Record<string, unknown>;
    const markets = Array.isArray(answers.markets) && answers.markets.length ? answers.markets : (row.markets ?? []);
    const slugs = (Array.isArray(answers.categories) && answers.categories.length
        ? answers.categories
        : (Array.isArray(row.categories) ? row.categories : [])) as string[];
    const focusDomains = focusDomainsFor(slugs);
    return { structured: { ...answers, markets }, country: answers.country || row.country || undefined, focusDomains };
}

/** Die Laender einer Sitzung, so wie die Ergebnisseite sie auswertet: heutige
 *  und geplante Maerkte der Pruefung, dazu der Sitz. */
export function marketsForSession(row: SessionRow): CountryCode[] {
    const plan = riskRowPlan(scopeOfSession(row));
    return [...new Set([...plan.engineCountries, ...plan.seatCountries])];
}

/** Die Pflichten EINER Sitzung: dieselbe Rechnung wie die Ergebnisseite
 *  (riskRows.ts), nicht eine zweite. Bis 14.12.2026 rechnete das Dashboard mit
 *  einer aelteren Eingabe und zeigte fuer dieselbe Bewertung andere Maerkte und
 *  eine andere Zahl als das Detail. Scheitert die Engine, bleibt die Liste
 *  leer statt den Aufruf zu sprengen. */
export function obligationsForSession(row: SessionRow): EnrichedSubdomain[] {
    const scope = scopeOfSession(row);
    try {
        return onAnswersBasis(riskRows(riskRowPlan(scope), scope), scope.focusDomains).rows;
    } catch {
        return [];
    }
}

/** Die Pruefzeilen aus Lager- und VAT-Regeln einer Sitzung — nur freigegebene
 *  Regeln, nie Entwuerfe. Die Ergebnisseite fuehrt sie als eigene Zeilen neben
 *  den Pflichten; ohne sie zeigte die Liste fuer denselben Fall eine Zeile
 *  weniger als das Detail (Befund der Fachpruefung, 15.12.2026: 26 gegen 27).
 *  Sie haben keinen Arbeitsstand und zaehlen deshalb immer als offen. */
export function checkRowsForSession(row: SessionRow): Array<{ priority: string }> {
    const scope = scopeOfSession(row);
    const input = { markets: scope.structured.markets, country: scope.country, details: (scope.structured as Record<string, unknown>).details };
    try {
        const storage = (assessmentOf(input as never).storage.locations ?? []).flatMap((l) => l.checks ?? []);
        return [...storage, ...vatChecksFor(input as never)].map((c) => ({ priority: String(c.priority ?? 'low') }));
    } catch {
        return [];
    }
}

/** Heute, geplant oder beides je ausgewertetem Land — wie die Ergebnisseite. */
export function marketPhaseForSession(row: SessionRow): Record<string, 'current' | 'planned' | 'both'> {
    return riskRowPlan(scopeOfSession(row)).marketPhase;
}

type Erledigt = Record<string, Set<string>>;   // session_id → obligation_ids

/** 'done' und 'not_applicable' zaehlen nicht mehr als offen. 'in_progress'
 *  schon — angefangen ist nicht erledigt. */
function abgeschlossen(rows: Array<{ session_id: string; obligation_id: string; status: string }>): Erledigt {
    const out: Erledigt = {};
    for (const r of rows) {
        if (r.status !== 'done' && r.status !== 'not_applicable') continue;
        (out[r.session_id] ??= new Set()).add(r.obligation_id);
    }
    return out;
}

export async function handleDashboard(
    res: ServerResponse,
    correlationId: string,
    userId: string | null,
): Promise<void> {
    res.setHeader('x-correlation-id', correlationId);
    if (!userId) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ errorCode: 'SIGNIN_REQUIRED', message: 'Sign-in required', correlationId }));
        return;
    }

    try {
        const sessions = (await supabaseApi.select(
            'sessions', { user_id: userId }, { order: 'created_at.desc', limit: 50 },
        )) as SessionRow[];
        const aktive = sessions.filter((s) => s.status !== 'archived');

        // Ein Aufruf fuer alle Abweichungen; danach je Sitzung nachschlagen.
        const status = abgeschlossen(
            (await supabaseApi.select('session_obligation_status', { })) as
                Array<{ session_id: string; obligation_id: string; status: string }>,
        );

        const bySeverity: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
        const byMarket: Record<string, number> = {};
        const byDomain: Record<string, number> = {};
        // Getrennt gezaehlt, weil der dunkle Balkenanteil im Dashboard genau
        // das zeigt: wie viel davon hohes Risiko ist. Ohne diese Zahl muesste
        // die Oberflaeche sie schaetzen.
        const byMarketHigh: Record<string, number> = {};
        const byDomainHigh: Record<string, number> = {};
        let offen = 0;

        const sessionSummaries = aktive.map((s) => {
            const alle = obligationsForSession(s);
            const fertig = status[s.id] ?? new Set<string>();
            const rest = alle.filter((o) => !fertig.has(o.id));
            const pruefzeilen = checkRowsForSession(s);
            let hoechste: string | null = null;
            // Je Sitzung die offenen Pflichten nach Stufe (Dashboard S2/S3:
            // ein Kaestchen je Pflicht, nach Risiko gefaerbt).
            const stufen: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
            for (const o of rest) {
                offen += 1;
                const sev = String(o.severity ?? 'low');
                bySeverity[sev] = (bySeverity[sev] ?? 0) + 1;
                stufen[sev] = (stufen[sev] ?? 0) + 1;
                if (hoechste === null || RANG[sev] > RANG[hoechste]) hoechste = sev;
                const schwer = sev === 'high' || sev === 'critical';
                byDomain[String(o.domain)] = (byDomain[String(o.domain)] ?? 0) + 1;
                if (schwer) byDomainHigh[String(o.domain)] = (byDomainHigh[String(o.domain)] ?? 0) + 1;
                // Leere Marktliste heisst EU-weit — dann zaehlt sie auf das
                // Land der Sitzung, sonst stuende die Pflicht nirgends.
                const maerkte = o.markets?.length ? o.markets : [s.country].filter(Boolean);
                for (const m of maerkte) {
                    byMarket[String(m)] = (byMarket[String(m)] ?? 0) + 1;
                    if (schwer) byMarketHigh[String(m)] = (byMarketHigh[String(m)] ?? 0) + 1;
                }
            }
            // Pruefzeilen zaehlen in der Summe und nach Stufe mit, damit die
            // Kennzahlen oben dieselbe Menge beschreiben wie die Kacheln.
            for (const c of pruefzeilen) {
                offen += 1;
                const sev = c.priority in RANG ? c.priority : 'low';
                bySeverity[sev] = (bySeverity[sev] ?? 0) + 1;
                stufen[sev] = (stufen[sev] ?? 0) + 1;
                if (hoechste === null || RANG[sev] > RANG[hoechste]) hoechste = sev;
            }
            return {
                id: s.id,
                label: s.label,
                country: s.country,
                markets: marketsForSession(s),
                market_phase: marketPhaseForSession(s),
                categories: s.categories ?? [],
                open: rest.length + pruefzeilen.length,
                by_severity: stufen,
                total: alle.length + pruefzeilen.length,
                severity: hoechste,
                created_at: s.created_at,
                updated_at: s.updated_at ?? s.created_at,
            };
        });

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            ok: true,
            sessions: { total: aktive.length, items: sessionSummaries },
            obligations: {
                open: offen, by_severity: bySeverity,
                by_market: byMarket, by_market_high: byMarketHigh,
                by_domain: byDomain, by_domain_high: byDomainHigh,
            },
            correlationId,
        }));
    } catch {
        structuredLog('error', 'Dashboard aggregate failed', {
            correlationId, errorCode: 'ERR_DASHBOARD', severity: 'error', route: '/api/v1/dashboard',
        });
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ errorCode: 'INTERNAL', message: 'The dashboard could not be loaded right now. Nothing was changed — please try again in a moment.', correlationId }));
    }
}

const RANG: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };
