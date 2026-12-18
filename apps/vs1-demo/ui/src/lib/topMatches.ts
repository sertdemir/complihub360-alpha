import type { AnonProvider } from '../api/search';
import { isConfirmedProvider, isFullProvider } from './matchSummary';

// ─── Die besten drei Treffer ──────────────────────────────────────────────────
//
// Nutzer-Entscheidung 23.10.2026 (Beta-Testbuchung): Mit 25 Test-Providern
// standen in der Risk Map neun Karten untereinander, darunter sechs, die den
// gefragten Bereich gar nicht abdecken (60 %). Jetzt hoechstens drei, volle
// Treffer zuerst; Teil-Treffer fuellen nur auf, wenn es weniger als drei
// volle gibt. Kein "Alle anzeigen" (Entscheidung 29.08.: kein Sammellink).
//
// Die Ueberschrift nennt weiter die echte Trefferzahl — wie die Gast-Ansicht
// seit #193. Sortiert wird stabil: Bei gleichem Match bleibt die Reihenfolge
// der Engine (ihr Ranking) erhalten.

export const MAX_MATCH_CARDS = 3;

// Befund der Fachpruefung auf Beta ef972da2 (18.12.2026): Kopf "1 full match ·
// 3 partial matches", sichtbar waren drei Karten, darunter eine Option nur fuer
// den Bereich (0/2) — ein Teiltreffer fiel heraus, weil nur nach Match-Zahl
// sortiert wurde. Jetzt zuerst vollstaendige Treffer, dann Teiltreffer, dann
// Optionen; innerhalb einer Stufe wie bisher nach Match-Zahl und Engine-Rang.
const tier = (basis: AnonProvider['match_basis'] | null | undefined) =>
  !isConfirmedProvider(basis) ? 2 : isFullProvider(basis) ? 0 : 1;

export function topMatches<T extends { match: number; match_basis?: AnonProvider['match_basis'] | null }>(providers: T[], max = MAX_MATCH_CARDS): T[] {
  return providers
    .map((p, i) => ({ p, i, k: tier(p.match_basis) }))
    .sort((a, b) => a.k - b.k || b.p.match - a.p.match || a.i - b.i)
    .slice(0, max)
    .map(({ p }) => p);
}
