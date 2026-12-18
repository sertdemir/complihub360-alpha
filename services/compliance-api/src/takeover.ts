// Anbieterwechsel (Fachpruefung, 18.12.2026; Entscheidung des Nutzers: nur
// anzeigen, nicht sortieren).
//
// Moechte jemand den Anbieter wechseln, zeigt die Karte die Selbstauskunft des
// Anbieters, ob er laufende Mandate uebernimmt. Die Angabe steht je Leistung
// und Land in `provider_service_coverage.takes_over_engagements`. Sie fliesst
// weder in die Relevanz noch in die Reihenfolge: Echte Anbieter haben sie
// anfangs nicht gepflegt, und eine fehlende Angabe ist kein Nachteil.

export type TakeoverState = 'yes' | 'no' | 'not_stated';

/**
 * Zustand ueber die Zeilen, die zur Anfrage gehoeren: die angefragten
 * Leistungen, sonst die angefragten Bereiche, sonst alle Zeilen des Anbieters.
 * `yes`, sobald eine passende Zeile zusagt. `no` nur, wenn jede passende Zeile
 * ausdruecklich verneint. Sonst `not_stated`.
 */
export function takeoverState(
    rows: Array<{ coverage_id?: string | null; service_code?: string | null; area_code?: string | null }>,
    takeoverByCoverage: ReadonlyMap<string, boolean | null>,
    areas: readonly string[],
    askedCodes: ReadonlySet<string>,
): TakeoverState {
    const byCode = askedCodes.size ? rows.filter((r) => r.service_code && askedCodes.has(String(r.service_code))) : [];
    const byArea = byCode.length ? byCode : rows.filter((r) => r.area_code && areas.includes(String(r.area_code)));
    const relevant = byArea.length ? byArea : rows;
    const values = relevant.map((r) => (r.coverage_id ? takeoverByCoverage.get(String(r.coverage_id)) ?? null : null));
    if (values.some((v) => v === true)) return 'yes';
    if (values.length && values.every((v) => v === false)) return 'no';
    return 'not_stated';
}
