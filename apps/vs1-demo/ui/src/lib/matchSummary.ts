import type { AnonProvider } from '../api/search';

// Befund der Fachpruefung auf Beta ed410e4b (12.12.2026): der Kopf meldete
// "2 Verified Providers matched", waehrend beide Karten "0 of 1 service
// confirmed" zeigten. Ein Treffer ist nur, wer mindestens eine konkret
// angefragte Leistung bestaetigt hat. Alle anderen sind Optionen im Bereich
// und werden so genannt.
//
//   confirmed  mindestens ein Anbieter mit bestaetigter Leistung
//   none       eine pruefbare Leistung ist angefragt, keiner hat sie bestaetigt
//   unchecked  genannt sind nur Leistungen, die wir (noch) nicht einzeln pruefen
//   open       keine konkrete Leistung genannt ("Not sure" oder unbeantwortet)
//   legacy     aeltere Antwort ohne Aufschluesselung: zaehlt wie bisher
export type MatchState = 'confirmed' | 'none' | 'unchecked' | 'open' | 'legacy';
export interface MatchSummary { state: MatchState; confirmed: number; options: number }

type Basis = AnonProvider['match_basis'] | null | undefined;

export function isConfirmedProvider(basis: Basis): boolean {
  if (!basis?.items) return true;
  if (typeof basis.confirmed === 'boolean') return basis.confirmed;
  return basis.items.some((i) => i.kind === 'service' && i.markets.length > 0);
}

export function matchSummary(list: Array<Pick<AnonProvider, 'match_basis'>>): MatchSummary {
  if (list.length === 0 || list.every((p) => !p.match_basis?.items)) return { state: 'legacy', confirmed: list.length, options: 0 };
  const coded = list.some((p) => (p.match_basis?.items ?? []).some((i) => i.kind === 'service'));
  const named = coded || list.some((p) => (p.match_basis?.unverified?.length ?? 0) > 0);
  const confirmed = list.filter((p) => isConfirmedProvider(p.match_basis)).length;
  const state: MatchState = confirmed > 0 ? 'confirmed' : coded ? 'none' : named ? 'unchecked' : 'open';
  return { state, confirmed: state === 'confirmed' ? confirmed : 0, options: list.length - (state === 'confirmed' ? confirmed : 0) };
}
