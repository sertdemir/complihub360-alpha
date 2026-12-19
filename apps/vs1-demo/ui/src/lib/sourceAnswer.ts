import type { FreeTextIntent, FreeTextService } from './freeTextIntent';
import { EU_COUNTRIES, SOURCE_CARDS, type SourceCard } from './sourceCards';

// ─── Welche Quelle traegt die erste Freitext-Antwort? (Fachpruefung 19.12.2026)
//
// Reihenfolge, wie mit der Fachpruefung abgestimmt:
//   1. Tax & VAT mit konkreter Leistung und Land: zuerst die EY-Tabelle
//      (`jurisdiction_facts`, EY Worldwide VAT, GST and Sales Tax Guide 03/2026)
//      nach einer Angabe fuer GENAU dieses Anliegen.
//   2. Passt dort nichts (oder fuer andere Themen direkt): eine gepruefte
//      amtliche Fundstelle aus dem Behoerdenverzeichnis (lib/sourceCards.ts).
//   3. Sonst keine Quelle: Die Antwort nennt die Grenze und bietet den Wizard.
//
// Gewaehlt wird nur ueber das Erkannte (Leistung, Thema, Land). Der Freitext
// selbst verlaesst den Browser nicht, und es gibt keine externe Websuche.
// Die EY-Abfrage schickt nur Landescode und Faktenschluessel.

export const EY_SOURCE = 'EY Global VAT Guide 03/2026';

/** Welche EY-Angaben zu welchem Anliegen passen. Leistungen ohne Eintrag
 *  (Abmeldung, Lohnsteuer, Ertragsteuer) stehen im EY-VAT-Guide nicht als
 *  Fakt und gehen direkt zur amtlichen Fundstelle. */
export const EY_FACTS_FOR_SERVICE: Partial<Record<FreeTextService['key'], string[]>> = {
  vat_registration: ['registration_threshold_established', 'registration_threshold_nonestablished'],
  vat_returns: ['return_periods', 'filing_deadline'],
  sales_tax: ['economic_nexus_threshold', 'states_with_sales_tax'],
};

/** Laender mit EY-Kapitel in der Tabelle. Die Tabelle fuehrt UK als 'UK'. */
const EY_COUNTRIES = new Set(['AT', 'DE', 'ES', 'FR', 'IT', 'NL', 'TR', 'GB', 'US']);
export function eyCountryCode(code: string): string {
  return code === 'GB' ? 'UK' : code;
}

export interface EyFact {
  fact_key: string;
  value_text: string;
  source_page: number | null;
}

/** Warum eine Stufe nicht gegriffen hat — fuer die Testansicht. */
export type SourceReason =
  | 'ey_match'            // EY-Tabelle hat eine passende Angabe
  | 'ey_no_fact_for_service' // Anliegen steht im EY-Guide nicht als Fakt
  | 'ey_country_missing'  // Land hat kein EY-Kapitel in der Tabelle
  | 'ey_no_rows'          // Abfrage ohne passende Zeile
  | 'tax_not_specific'    // Tax & VAT ohne konkretes Anliegen
  | 'no_country'          // kein Land erkannt
  | 'registry_match'      // Karte im Behoerdenverzeichnis
  | 'registry_none';      // keine Karte zu Thema und Land

export type SourcePlan =
  | { kind: 'ey'; country: string; service: FreeTextService['key']; factKeys: string[]; fallback: RegistryHit | null; steps: SourceReason[] }
  | { kind: 'registry'; hit: RegistryHit; steps: SourceReason[] }
  | { kind: 'none'; steps: SourceReason[] };

export interface RegistryHit {
  card: SourceCard;
  country: string;
}

/** Die Karte fuer Thema/Leistung und Land: erst eine Karte genau fuer ein
 *  genanntes Land, dann der EU-Rueckfall fuer ein genanntes EU-Land. */
export function findCard(intent: FreeTextIntent, opts: { includeDrafts: boolean }): RegistryHit | null {
  const visible = SOURCE_CARDS.filter((c) => c.status === 'approved' || opts.includeDrafts);
  const topics = intent.topics ?? [];
  const fits = (c: SourceCard) =>
    (intent.service && c.services?.includes(intent.service.key)) ||
    (!intent.service && topics.some((t) => c.topics?.includes(t)));
  const candidates = visible.filter(fits);
  for (const country of intent.countries) {
    const card = candidates.find((c) => Array.isArray(c.countries) && c.countries.includes(country));
    if (card) return { card, country };
  }
  for (const country of intent.countries) {
    if (!EU_COUNTRIES.has(country)) continue;
    const card = candidates.find((c) => c.countries === 'EU');
    if (card) return { card, country };
  }
  return null;
}

export function planSource(intent: FreeTextIntent, opts: { includeDrafts: boolean }): SourcePlan {
  if (intent.countries.length === 0) return { kind: 'none', steps: ['no_country'] };
  const steps: SourceReason[] = [];

  if (intent.area === 'tax-vat') {
    if (!intent.service) return { kind: 'none', steps: ['tax_not_specific'] };
    const factKeys = EY_FACTS_FOR_SERVICE[intent.service.key];
    const country = intent.countries.find((c) => EY_COUNTRIES.has(c));
    if (factKeys && country) {
      return { kind: 'ey', country, service: intent.service.key, factKeys, fallback: findCard(intent, opts), steps: [] };
    }
    steps.push(factKeys ? 'ey_country_missing' : 'ey_no_fact_for_service');
  }

  const hit = findCard(intent, opts);
  if (hit) return { kind: 'registry', hit, steps: [...steps, 'registry_match'] };
  return { kind: 'none', steps: [...steps, 'registry_none'] };
}

export type SourceOutcome =
  | { kind: 'ey'; country: string; service: FreeTextService['key']; facts: EyFact[]; page: number | null; steps: SourceReason[] }
  | { kind: 'registry'; hit: RegistryHit; steps: SourceReason[] }
  | { kind: 'none'; steps: SourceReason[] };

/** Nach der EY-Abfrage: passende Zeilen in der Reihenfolge der Schluessel,
 *  sonst Rueckfall auf die Karte, sonst keine Quelle. */
export function resolveSource(plan: SourcePlan, rows: EyFact[] | null): SourceOutcome {
  if (plan.kind !== 'ey') return plan;
  const facts = plan.factKeys
    .map((k) => rows?.find((r) => r.fact_key === k))
    .filter((r): r is EyFact => !!r && !!r.value_text?.trim());
  if (facts.length > 0) {
    return { kind: 'ey', country: plan.country, service: plan.service, facts, page: facts[0].source_page ?? null, steps: ['ey_match'] };
  }
  if (plan.fallback) return { kind: 'registry', hit: plan.fallback, steps: ['ey_no_rows', 'registry_match'] };
  return { kind: 'none', steps: ['ey_no_rows', 'registry_none'] };
}
