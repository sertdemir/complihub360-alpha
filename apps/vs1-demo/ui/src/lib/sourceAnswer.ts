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
  // sales_tax bewusst NICHT: Die Nexus-Schwelle gilt je Bundesstaat. Ohne
  // Staat waere der "gaengige" Wayfair-Wert eine geratene Zahl (Fachpruefung
  // 20.12.2026). Erst den Staat erfragen; fuer genannte Staaten gibt es noch
  // keine gepruefte Quelle.
};

/** Ansaessigkeit, wenn die Frage sie ausdruecklich nennt — dann zeigt die
 *  Antwort nur den passenden Schwellenwert und fragt nicht erneut danach. */
export type Establishment = 'established' | 'non_established';
const NON_ESTABLISHED = [
  /\bnot (?:be |being )?established\b/, /\bnon-?established\b/, /\bno (?:fixed )?establishment\b/, /\bnot (?:resident|based)\b/, /\bnon-?resident\b/,
  /\bnicht (?:in \S+ )?(?:ansässig|ansaessig|niedergelassen)/, /\bohne (?:sitz|niederlassung)\b/, /\bkeine niederlassung\b/,
  /\bno (?:está |estamos |esté )?establecid/, /\bno resident/, /\bsin establecimiento\b/,
  /yerleşik (?:olmayan|değil)/, /yerleşik olmadığ/,
];
const ESTABLISHED = [
  /\b(?:we are|i am|we're|i'm|is|are) (?:established|based|resident) in\b/, /\bestablished in\b/,
  /\b(?:ansässig|ansaessig|niedergelassen|sitz) in\b/, /\bestablecid[oa]s? en\b/, /\bresidente en\b/, /yerleşik(?:iz|im)?\b/,
];
export function readEstablishment(query: string): Establishment | null {
  const q = query.toLowerCase().replace(/\u0307/g, '');
  if (NON_ESTABLISHED.some((r) => r.test(q))) return 'non_established';
  if (ESTABLISHED.some((r) => r.test(q))) return 'established';
  return null;
}

const US_STATES = ['alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida', 'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio', 'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming', 'kalifornien', 'kalifornia', 'teksas', 'florida', 'nueva york', 'carolina del norte', 'carolina del sur'];
export function namesUsState(query: string): boolean {
  const q = query.toLowerCase();
  return US_STATES.some((st) => new RegExp(`(^|[^\\p{L}])${st}(?![\\p{L}])`, 'u').test(q));
}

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
  | 'registry_match'      // Rueckfall auf eine Karte im Behoerdenverzeichnis
  | 'registry_direct'     // Karte direkt (kein EY-Schritt vorgesehen)
  | 'registry_none'       // keine Karte zu Thema und Land
  | 'us_state_missing'    // US Sales Tax ohne Bundesstaat
  | 'us_state_no_source'; // Bundesstaat genannt, noch keine gepruefte Quelle

export type SourcePlan =
  | { kind: 'ey'; country: string; service: FreeTextService['key']; factKeys: string[]; establishment: Establishment | null; fallback: RegistryHit | null; steps: SourceReason[] }
  | { kind: 'registry'; hit: RegistryHit; steps: SourceReason[] }
  | { kind: 'none'; steps: SourceReason[] };

export interface PlanOptions {
  includeDrafts: boolean;
  /** Die Frage im Wortlaut, nur fuer Ansaessigkeit und US-Bundesstaat —
   *  bleibt im Browser. */
  query?: string;
}

export interface RegistryHit {
  card: SourceCard;
  country: string;
}

/** Die Karte fuer Thema/Leistung und Land: erst eine Karte genau fuer ein
 *  genanntes Land, dann der EU-Rueckfall fuer ein genanntes EU-Land. */
export function findCard(intent: FreeTextIntent, opts: Pick<PlanOptions, 'includeDrafts'>): RegistryHit | null {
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

export function planSource(intent: FreeTextIntent, opts: PlanOptions): SourcePlan {
  const query = opts.query ?? '';
  // US Sales Tax: zuerst der Bundesstaat, keine allgemeine Schwelle.
  if (intent.service?.key === 'sales_tax') {
    return { kind: 'none', steps: [namesUsState(query) ? 'us_state_no_source' : 'us_state_missing'] };
  }
  if (intent.countries.length === 0) return { kind: 'none', steps: ['no_country'] };
  const steps: SourceReason[] = [];

  if (intent.area === 'tax-vat') {
    if (!intent.service) return { kind: 'none', steps: ['tax_not_specific'] };
    let factKeys = EY_FACTS_FOR_SERVICE[intent.service.key];
    const country = intent.countries.find((c) => EY_COUNTRIES.has(c));
    const establishment = readEstablishment(query);
    // Genannte Ansaessigkeit: nur der passende Schwellenwert.
    if (factKeys && intent.service.key === 'vat_registration' && establishment) {
      factKeys = [establishment === 'established' ? 'registration_threshold_established' : 'registration_threshold_nonestablished'];
    }
    if (factKeys && country) {
      return { kind: 'ey', country, service: intent.service.key, factKeys, establishment, fallback: findCard(intent, opts), steps: [] };
    }
    steps.push(factKeys ? 'ey_country_missing' : 'ey_no_fact_for_service');
  }

  const hit = findCard(intent, opts);
  // Ohne vorgesehenen EY-Schritt ist die Karte kein Rueckfall, sondern der
  // direkte Weg (Fachpruefung 20.12.2026, M03-DE).
  if (hit) return { kind: 'registry', hit, steps: [...steps, steps.length ? 'registry_match' : 'registry_direct'] };
  return { kind: 'none', steps: [...steps, 'registry_none'] };
}

export type SourceOutcome =
  | { kind: 'ey'; country: string; service: FreeTextService['key']; facts: EyFact[]; page: number | null; establishment: Establishment | null; steps: SourceReason[] }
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
    return { kind: 'ey', country: plan.country, service: plan.service, facts, page: facts[0].source_page ?? null, establishment: plan.establishment, steps: ['ey_match'] };
  }
  if (plan.fallback) return { kind: 'registry', hit: plan.fallback, steps: ['ey_no_rows', 'registry_match'] };
  return { kind: 'none', steps: ['ey_no_rows', 'registry_none'] };
}
