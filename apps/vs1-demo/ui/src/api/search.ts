import type { AssessmentRecord } from '@complihub/compliance-engine';
import { rulePreviewEnabled } from '../lib/rulePreview';
import type { PenaltyCeiling } from '@complihub/compliance-engine';
import { ApiError, apiFetch } from './client';
import type { SearchProfile } from '../components/wizard/WizardContext';

// ─── Search API (Phase-3 wiring) ─────────────────────────────────────────────
// POST /api/v1/search: compliance engine → laws, scored + ANONYMIZED providers
// (0.6 relevance + 0.3 quality + 0.1 priority, spec §6). The wire shape is the
// anonymous stage-1 card — no name/contact before booking.

/** Die Fakten hinter der REIHENFOLGE — Verifikationstiefe, Antwortzeit,
 *  Bestaetigungsrate, Bewertungen aus Buchungen. Fakten, keine Gewichte
 *  (Canvas 2B, ADR-0004). */
export interface RankBasis {
  verification: 'independent' | 'reviewed' | 'partial' | 'none';
  verified_count: number;
  required_count: number;
  response_hours: number | null;
  confirmation_rate: number | null;
  rating: number | null;
  reviews_count: number | null;
}

// Phase 3 (ADR-0004): kein provider_key, kein pseudonym_label mehr auf dem
// Draht. Der Anbieter heisst vor der Buchung "Verified Provider B" — der
// Buchstabe ist seine Position in DIESER Liste, nicht ueber Sitzungen stabil —
// und traegt eine Beschreibung aus freigegebenen Bereichen und Region, die
// das System bildet, nicht der Anbieter.
export interface AnonProvider {
  /** Opaker Bezeichner (zwoelf Hex-Zeichen). Das Einzige, womit die UI einen Anbieter anspricht. */
  public_ref: string;
  /** "Verified Provider B" */
  title: string;
  /** "B" — fuer die Monogramm-Kachel (Canvas 1A). */
  letter: string;
  /** "Tax and VAT · Norditalien" — vom System, nie vom Anbieter. */
  descriptor: string;
  /** 3 V3: freigegebene Bereiche als Codes — das UI uebersetzt sie. */
  area_codes?: string[];
  /** Region der Beschreibung (identitaets-geprueft). */
  descriptor_region?: string | null;
  /** Nur im isolierten Testmodus: Name des fiktiven Testprofils. */
  test_label?: string;
  region: string | null;
  active_since: number | null;
  specializations: string[];
  languages: string[];
  rating: number | null;
  completed_count: number | null;
  avg_response_hours: number | null;
  billing_model: 'abo' | 'hourly' | 'project' | 'mixed';
  is_verified: boolean;
  match: number;            // relevance-normalised percentage
  match_tier: 'high' | 'strong' | 'moderate';
  /** The percentage decomposed. Optional: older payloads predate it, and the UI
   *  must fall back to showing the bare number rather than inventing a reason. */
  match_basis?: {
    country: string | null;
    country_covered: boolean;
    domains_requested: string[];   // the caller's own domain slugs
    domains_matched: string[];     // subset this provider actually covers
    /** Build 2: die geprueften Maerkte der Anfrage und die, in denen dieser
     *  Anbieter eine Freigabe hat. Fehlen bei aelteren Antworten. */
    markets_requested?: string[];
    markets_covered?: string[];
    /** Je angefragter Leistung (oder je Bereich, wenn dort keine einzeln
     *  pruefbare Leistung genannt ist) die Maerkte mit Freigabe. */
    items?: MatchItem[];
    /** Treffer nur mit mindestens einer bestaetigten angefragten Leistung;
     *  sonst ist der Anbieter eine Option im Bereich. Fehlt bei aelteren Antworten. */
    confirmed?: boolean;
    /** Vollstaendiger Treffer: jede angefragte Leistung in jedem dafuer
     *  genannten Land bestaetigt, nichts Genanntes ungeprueft. */
    full?: boolean;
    /** Genannte Leistungen ohne Leistungscode: weder abgedeckt noch Luecke. */
    unverified?: Array<{ area: string; card: string; option: string; countries?: string[]; country_open?: boolean; route?: boolean; routes?: Array<{ from: string; to: string }>; directions?: Array<{ direction: 'export' | 'import'; countries: string[] }> }>;
    /** Angaben des Nutzers, die Anbieter nicht hinterlegen (Personengruppe,
     *  Dokumentart, Produktgruppe): nicht pruefbar, getrennt gezeigt. */
    unchecked?: Array<{ area: string; card: string; options: string[]; with?: { card: string; option: string } }>;
    /** Nur wenn der Anbieter zu einem angefragten Detail etwas hinterlegt hat
     *  (heute nur im isolierten Testmodus): hinterlegt bzw. nicht hinterlegt. */
    /** `with`: die Vertragsart, zu der die Handlung gehoert — als Paar geprueft. */
    details_listed?: Array<{ area: string; card: string; options: string[]; with?: { card: string; option: string } }>;
    details_not_listed?: Array<{ area: string; card: string; options: string[]; with?: { card: string; option: string } }>;
    /** Nur wenn der Nutzer den Anbieter wechseln will: Selbstauskunft, ob
     *  laufende Mandate uebernommen werden. Ohne Einfluss auf die Reihenfolge. */
    takeover?: 'yes' | 'no' | 'not_stated';
  };
  rank_basis?: RankBasis;
  /** Spanne ueber die freigegebenen Leistungen in den angefragten Bereichen
   *  (Klasse anonymous). null: kein Preis hinterlegt oder mehrere Waehrungen —
   *  die Oberflaeche sagt dann "Pricing on request.". */
  price_range?: PriceRange | null;
  /** Geschaetzte Leistungsdauer in Tagen ueber dieselben Leistungen wie die
   *  Spanne (Handover 1.0 §5). null: keine Schaetzung — keine Zeile. */
  timeline_days?: { min: number; max: number } | null;
  /** Die angefragten Maerkte, in denen dieser Anbieter freigegeben ist. */
  markets_covered?: string[];
}

export interface MatchItem {
  kind: 'service' | 'area';
  area: string;
  card?: string;
  option?: string;
  markets: string[];
  /** Nur bei 'service': Maerkte mit Freigabe fuer den Bereich, aber nicht
   *  fuer diese Leistung. */
  area_markets?: string[];
  /** Die Laender, gegen die dieser Eintrag geprueft wurde — nur gesetzt, wenn
   *  der Nutzer fuer den Bereich eigene Laender genannt hat. */
  asked?: string[];
  /** Paket und Fracht: je genannter gerichteter Strecke, ob sie fuer genau
   *  diese Leistung freigegeben ist. `markets` ist dann leer. */
  routes?: Array<{ from: string; to: string; confirmed: boolean }>;
  /** Zollanmeldung: die Laender je genannter Richtung. Nur Anzeige: Anbieter
   *  hinterlegen die Leistung je Land, nicht je Richtung. */
  directions?: Array<{ direction: 'export' | 'import'; countries: string[] }>;
}

export interface PriceRange {
  min: number | null;
  max: number | null;
  currency: string;
}

/** Bereich × Markt: deckt mindestens ein freigegebener Anbieter das ab?
 *  Grundlage fuer "Limited coverage" (Canvas C2). */
export interface SearchCoverage {
  markets: string[];
  areas: string[];
  covered: Record<string, string[]>;
  /** Bereiche mit eigenen Laendern: nur diese Kombinationen sind angefragt. */
  asked?: Record<string, string[]>;
}

// Enriched obligation from the engine's editorial map. Older payloads carry
// only id/title/description — consumers must treat every extra field as
// optional and fall back to the design fixture when severity is absent.
export interface SearchLaw {
  id: string;
  /** Eindeutig je Zeile. `id` ist die Vorlage und kommt seit CW-F04 je
   *  Rechtsgrundlage und Phase einmal vor. Fehlt bei aelteren Antworten. */
  key?: string;
  /** Heutige oder geplante Taetigkeit der Laender dieser Zeile. */
  phase?: 'current' | 'planned' | null;
  /** 'establishment' = geprueft, weil das Unternehmen dort seinen Sitz hat — kein Absatzmarkt. */
  basis?: 'establishment' | null;
  /** `<id>.<Land>`, wo die Pflicht in dem Land anders heisst (US Sales Tax). */
  title_key?: string | null;
  /** Was `source_url` oeffnet, wenn es nicht `source` ist: der EU-Rechtsakt
   *  hinter einer nationalen Fundstelle. */
  source_url_label?: string | null;
  /** Amtliche Seiten zu einer Hinweiszeile (z. B. Behoerden einzelner
   *  US-Bundesstaaten). Beispiele, keine vollstaendige Liste. */
  source_links?: Array<{ label: string; url: string }> | null;
  /** Die Zeile ist ein Hinweis und behauptet keine Pflicht. */
  hint?: boolean | null;
  title: string;
  description: string;
  domain?: string;
  severity?: 'critical' | 'high' | 'medium' | 'low';
  markets?: string[];            // [] = EU-wide
  source?: string | null;
  /** CELEX id of the underlying EU act, verified against EUR-Lex. */
  celex?: string | null;
  /** Deep link to the authoritative text — makes the source citable. */
  source_url?: string | null;
  /** 'placeholder': die Engine fuehrt hier KEINE Norm, `source` ist null.
   *  Die Karte sagt dann "Noch keine benannte Quelle" statt zu schweigen. */
  source_scope?: 'eu' | 'national-pending' | 'placeholder' | null;
  penalty?: string | null;
  /** `<subdomainId>.<Land|default>` — unter diesem Schluessel steht `penalty`
   *  in vier Sprachen (common:compliance.penaltyText.*). */
  penalty_key?: string | null;
  penalty_max_eur?: number | null;
  /** Die belegte Obergrenze mit Fundstelle und Stand. Seit dem 19.09. die
   *  Quelle fuer die Bussgeldzeile der Karte; `penalty` bleibt nur noch der
   *  Rueckfall, wo keine Obergrenze belegt ist. */
  penalty_ceiling?: PenaltyCeiling | null;
  due?: string | null;
  due_days?: number | null;
  /** ISO date (YYYY-MM-DD) the obligation starts to apply; null = already in
   *  force. Drives the "applies in N days" countdown on the risk map. */
  applies_from?: string | null;
  /** Der Beginn haengt an einem spaeteren Rechtsakt; applies_from ist der frueheste Tag. */
  applies_from_conditional?: boolean;
  /** Seit Wizard-Audit F1 (23.10.2026) beruht die Stufe auf den Antworten:
   *  'open' = nichts in den Antworten zeigt bisher, dass die Pflicht greift.
   *  Die Oberflaeche zeigt 'open' bis zum F1-Rollout noch als "Likely". */
  state?: 'confirmed' | 'likely' | 'open';
  /** Was die Stufe traegt und was noch entscheidet (Schluessel, keine Texte). */
  evidence?: { supports: string[]; decides: string[]; ask?: string[]; answered?: string[] };
  /** true = aus einem gewaehlten Bereich; false = die Engine hat den Bereich
   *  aufgefuellt (mind. vier). Fehlt bei aelteren API-Staenden. */
  focus?: boolean;
}

export interface SearchResult {
  overview_summary: string;
  providers: AnonProvider[];
  /** Wizard-Audit F2: nur gefuellt, wenn `providers` leer ist, weil niemand
   *  einen angefragten Bereich abdeckt. Ohne match, match_tier und Preisspanne;
   *  nie mit `providers` mischen. Die Risk Map zeigt sie getrennt (OutsideFitProviders). */
  providers_outside?: Omit<AnonProvider, 'match' | 'match_tier' | 'price_range'>[];
  laws: SearchLaw[];
  /** Aeltere Antworten kennen sie nicht — dann gibt es keinen Befund
   *  "begrenzt", statt einen zu raten. */
  coverage?: SearchCoverage;
  /** Je ausgewertetem Land: heutige oder geplante Taetigkeit (Handover v1.1).
   *  Fehlt bei aelteren Antworten — dann gilt alles als heute. */
  market_phase?: Record<string, 'current' | 'planned' | 'both'>;
  /** Was geprueft wurde und was offen bleibt (Feedback CW-F01/F02): der
   *  gefragte Pruefumfang, heutige Laender ausserhalb davon, Lager mit
   *  eigenem Status. Fehlt bei aelteren Antworten. */
  assessment?: AssessmentRecord;
  /** Worauf die Zeilen beruhen: 'areas' = der Nutzer hat Bereiche gewaehlt;
   *  'answers' = er hat keinen gewaehlt ("I'm not sure what I need"), und
   *  die Karte zeigt nur, worauf seine Antworten deuten (Fachpruefung,
   *  12.12.2026). Fehlt bei aelteren Antworten — dann gilt 'areas'. */
  laws_basis?: 'areas' | 'answers';
  /** Nur bei 'answers': wie viele allgemeine Zeilen weggelassen wurden und
   *  aus welchen Bereichen — damit die Karte genau diese anbieten kann. */
  laws_held_back?: number;
  laws_held_back_in?: { id: string; domain: string }[];
  /** 'failed': die Engine hat nicht gerechnet — `laws` ist leer, weil nichts
   *  geprueft wurde, nicht weil nichts gilt. Fehlt das Feld (aeltere Antwort),
   *  gilt 'ok'. Gelesen wird es ueber `lawsOf`, nicht direkt. */
  laws_status?: 'ok' | 'failed';
  /** Nur bei `laws_status: 'failed'`: die Referenz-ID fuer "Technical details". */
  correlationId?: string;
}

/** Die Pflichten einer Antwort — oder ein Fehler, wenn die Engine nicht
 *  gerechnet hat. Ohne diese Unterscheidung las sich ein Engine-Ausfall als
 *  "keine Pflichten gefunden" (Risk Map, PDF-Export), also als Entwarnung
 *  (DNA §4.5, 18.10.2026). Mit Referenz wird es ein ApiError, damit die
 *  Flaeche "Technical details" zeigen kann; ohne Referenz ein schlichter
 *  Fehler — eine erfundene ID fuehrt den Support ins Leere. */
export function lawsOf(res: SearchResult): SearchLaw[] {
  if (res.laws_status === 'failed') {
    // Der Server hat geantwortet (200); gescheitert ist die Engine dahinter.
    if (res.correlationId) throw new ApiError('Compliance engine failed', 200, res.correlationId, undefined, { errorCode: 'ENGINE_FAILED' });
    throw new Error('Compliance engine failed');
  }
  return res.laws ?? [];
}

export async function runSearch(profile: Partial<SearchProfile> & { country?: string }): Promise<SearchResult> {
  const res = await apiFetch<SearchResult>('/api/v1/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      // Kein stilles 'DE': ohne Land gibt es keine Gesetze statt deutscher.
      country: profile.country || '',
      domains: profile.categories || [],
      // Die Freitext-Frage bleibt im Browser und in der eigenen Sitzung: Die
      // Suche rechnet nur mit bestaetigten Antworten (Fachpruefung, 18.12.2026).
      // Nur ein Kennzeichen geht mit: Der Nutzer will den Anbieter wechseln.
      // Die Karte zeigt dann die Selbstauskunft dazu, die Reihenfolge bleibt.
      structured_answers: {
        ...profile, freeText: undefined,
        ...(profile.freeText?.intent.context.includes('changing_providers') ? { takeover_requested: true } : {}),
      },
      // Testansicht fuer Regelentwuerfe; die API prueft ihren eigenen Schalter.
      ...(rulePreviewEnabled() ? { preview_rules: true } : {}),
    }),
  });
  return res;
}
