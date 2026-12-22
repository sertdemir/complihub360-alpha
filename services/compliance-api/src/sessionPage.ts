/** Seite der Sitzungsliste (Fachpruefung 22.12.2026): 20 je Seite, hoechstens
 *  100, ab `offset`. Ungueltige Werte fallen auf die Vorgabe zurueck. */
export function sessionPage(params: URLSearchParams): { limit: number; offset: number } {
    const n = (v: string | null, d: number) => { const x = Number.parseInt(v ?? '', 10); return Number.isFinite(x) && x >= 0 ? x : d; };
    return { limit: Math.min(Math.max(n(params.get('limit'), 20), 1), 100), offset: Math.min(n(params.get('offset'), 0), 10_000) };
}
