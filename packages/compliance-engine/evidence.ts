import { isKnownCountry } from './country-profile.js';
import { EU27 } from './eu.js';
import { eprDeAnswersOf, evaluateEprDe, eprDeQuestionsFor, eprDeAnsweredFor, eprDeRegistrationQuestions, representativeBySeat, EPR_DE_DUTY_OF_TEMPLATE, type EprDeAnswers, type EprDeQuestionKey } from './epr-de.js';
import { STORAGE_RULES, evaluateStorageRule, storageQuestions, type StorageCheck, type StorageQuestion, type StorageRule, type StorageRuleAnswers } from './storage-rules.js';

// ─── Evidence: worauf eine Pflicht in der Risk Map beruht (Wizard-Audit F1) ───
// Bis 23.10.2026 hiess "confirmed": der Nutzer hat den Bereich angeklickt.
// Ein Klick auf "Product Compliance" bestaetigte so auch EPR- und PPWR-Pflichten,
// ohne dass irgendeine Angabe sie trug ("We do not create needs. We identify
// them." — KN-BRAND-001). Jetzt entscheiden Fakten aus den Antworten:
//
//   confirmed  alle Fakten, die der Ausloeser verlangt, sind bekannt und wahr,
//              und keine offene Frage entscheidet mehr
//   likely     mindestens ein Fakt spricht dafuer; ein fehlender Fakt oder die
//              offene Frage entscheidet noch
//   open       nichts in den Antworten zeigt bisher, dass die Pflicht greift
//
// Die Regeln sind deterministisch und redaktionell — kein Modell, keine
// Rechtsauskunft. Sie bestaetigen nur, was eine Angabe woertlich traegt; im
// Zweifel bleibt die Pflicht "likely" oder "open". Aenderungen an der Tabelle
// unten gehoeren in eine fachliche Pruefung, nicht in einen Nebensatz.

/** Die 27 EU-Mitgliedstaaten (ISO 3166-1). Bewusst nicht EU_MEMBER_STATES aus
 *  country-profile: das kennt nur die fuenf Laender mit Engine-Profil, ein
 *  Markt wie AT oder BE ist trotzdem ein EU-Markt. */
export { EU27 };

/** Was die Antworten ueber das Geschaeft aussagen koennen. */
export type Fact =
  | 'consumer_sales'      // verkauft an Verbraucher
  | 'business_sales'      // verkauft an Unternehmen
  | 'online_sales'        // verkauft ueber eigene Website oder App
  | 'physical_goods'      // verkauft physische Waren
  | 'eu_market'           // mindestens ein Zielmarkt liegt in der EU
  | 'electronics'         // Elektro- oder Elektronikgeraete im Sortiment
  | 'batteries'           // Batterien, einzeln oder in Geraeten
  | 'health_claims'       // Werbeaussagen zu Gesundheit
  | 'marketplace_operator'// betreibt selbst einen Marktplatz
  | 'consumer_trader_contracts' // Verbraucher koennen ueber die Plattform Fernabsatzvertraege mit Haendlern schliessen
  | 'aml_obliged'         // die Taetigkeit faellt unter das Geldwaescherecht (z. B. § 2 GwG)
  | 'established_in_market'; // Unternehmen sitzt in einem der Zielmaerkte

/** Die eine Angabe, die eine "likely"-Pflicht noch entscheidet. Schluessel,
 *  keine Texte: die Oberflaeche fuehrt die Fragen in ihren Sprachdateien. */
export type DecidingQuestion =
  | 'establishment'
  // Sind die Produkte fuer Verbraucher bestimmt oder werden sie
  // voraussichtlich von ihnen genutzt? Nicht: wer kauft.
  | 'consumer_use'
  | 'packaging_role'
  | 'tracking'
  | 'data_location'
  | 'intra_eu_volume'
  | 'substances'
  | 'contract_scope'
  | 'cross_border_shipping'
  /** Der Nutzer hat "keine Verpackung" gesagt; ob das die Pflicht erledigt, ist offen. */
  | 'packaging_none'
  /** Sitz bzw. Verpackungs-Taetigkeit sind beantwortet; offen ist, was das
   *  Recht des Marktes daraus macht. Keine Wizard-Frage. */
  | 'establishment_assessment'
  /** Geplante Gruendung: Ort und Rechtsform bestimmen den konkreten Schritt. */
  | 'legal_form_and_place'
  /** Marktplatzbetreiber: greift die Ausnahme fuer Kleinst- und
   *  Kleinunternehmen (DSA Art. 29)? */
  | 'small_platform_exception'
  | 'packaging_assessment'
  /** Deutsche Verpackungs-EPR und PPWR Art. 24 Abs. 4 (Klarstellung der
   *  Mitgruenderin, 06.12.2026): die eine Angabe, die genau diese Pflicht
   *  entscheidet. Der Wizard fragt sie noch nicht. */
  | 'producer_role'             // fuer diese Verpackung im Land als Hersteller verantwortlich
  | 'system_participation'      // Verpackung systembeteiligungspflichtig
  | 'direct_end_user_sales'     // als Hersteller direkt an Endabnehmer im Land, ohne Niederlassung dort
  | 'sales_packaging_filling'   // befuellt die Verkaufsverpackung selbst
  /** Was nach den Rueckfragen an der Zeile genau noch fehlt (Vorgaben vom
   *  06.12.2026): was ein Dritter tatsaechlich uebernimmt, die Einordnung
   *  nach dem ZSVR-Katalog, eine moegliche Vorbeteiligung. */
  | 'producer_role_third_party'
  | 'packaging_classification'
  /** Versandverpackung unter eigener Marke: was nach "nicht sicher" offen bleibt. */
  | 'shipping_same_packaging'
  | 'micro_enterprise_status'
  /** USA: in welche Gliedstaaten verkauft wird und ob dort ein eigenes
   *  Verpackungsprogramm den Verkaeufer erfasst. Der Wizard fragt das nicht. */
  | 'us_state_programs'
  | 'supplier_member_state'
  /** VO (EU) 2026/2859: Jahresmenge Verpackungen in Deutschland, bzw. bei
   *  Sitzen in und ausserhalb der EU, welches Unternehmen Hersteller ist. */
  | 'packaging_volume_de'
  | 'producer_seat_eu'
  /** Entwuerfe (draft-obligations.ts, 30.12.2026). EUDR: Rohstoff nach
   *  Anhang I, Rolle in der Lieferkette, Unternehmensgroesse. */
  | 'eudr_commodity'
  | 'eudr_operator_role'
  | 'eudr_company_size'
  /** E-Rechnung DE: Gesamtumsatz des Vorjahres ueber 800.000 EUR? */
  | 'einvoice_prior_turnover_de'
  /** CPSC: braucht das Produkt ein Zertifikat, und wie kommt die Ware ins Land? */
  | 'cpsc_certificate_required'
  | 'us_entry_type';

/** Bekannt wahr (true), bekannt falsch (false), unbekannt (fehlt). */
export type Facts = Partial<Record<Fact, boolean>>;

/** Eine Antwort des Nutzers zur Verpackung, die die Begruendung nennt, statt
 *  noch einmal danach zu fragen (Beta-Feedback EPR B1, 05.12.2026). Sie
 *  belegt nichts — ob sie die Pflicht traegt, bleibt die Pruefung je Markt. */
export type PackagingAnswer = 'packaging_packaged' | 'packaging_repack' | 'packaging_shipping' | 'packaging_empty'
  /** Antworten auf die gezielte Frage zur Verkaufsverpackung (PPWR Art. 24
   *  Abs. 4 und 5, Vorgabe der Mitgruenderin, 06.12.2026). */
  | 'sales_packaging_filled' | 'sales_packaging_also_shipping';

/** "Befuellen Sie die Verkaufsverpackung selbst, oder fuegen Sie nur eine
 *  separate Versandverpackung hinzu?" `undefined`: nicht gefragt. */
export type SalesPackaging = 'fill' | 'shipping-only' | 'both' | 'neither' | 'not-sure';
const SALES_PACKAGING = new Set<string>(['fill', 'shipping-only', 'both', 'neither', 'not-sure']);
const PACKAGING_ANSWERS: Record<string, PackagingAnswer> = {
  packaged: 'packaging_packaged', repack: 'packaging_repack', shipping: 'packaging_shipping', empty: 'packaging_empty',
};

export type EvidenceState = 'confirmed' | 'likely' | 'open';

export interface Evidence {
  state: EvidenceState;
  /** Fakten, die bekannt und wahr sind und den Ausloeser tragen — und, wo
   *  die Verpackungsrolle entscheidet, was der Nutzer dazu geantwortet hat. */
  supports: Array<Fact | PackagingAnswer | EprSupport>;
  /** Was noch entscheidet: ein fehlender Fakt oder die offene Frage. */
  decides: Array<Fact | DecidingQuestion>;
  /** Rueckfragen, die die Oberflaeche direkt an der Zeile stellt
   *  (`EPR_DE_QUESTIONS`). Fehlt, wenn nichts zu fragen ist. */
  ask?: EprDeQuestionKey[];
  /** Schon beantwortete Rueckfragen der Zeile: dort korrigierbar. */
  answered?: EprDeQuestionKey[];
}

/** Was die Antworten auf die Rueckfragen ergeben haben — fuer die Begruendung. */
export type EprSupport =
  | 'epr_producer_product' | 'epr_producer_shipping' | 'epr_not_producer' | 'epr_product_not_producer'
  // Die gezielte Antwort zur Verbrauchernutzung (Wizard RX_consumer).
  | 'consumer_use_yes' | 'consumer_use_no'
  | 'epr_micro_exception' | 'epr_system_shipping' | 'epr_system_service' | 'epr_direct_sales' | 'epr_via_reseller'
  // Bestehende Registrierung: eine Angabe des Nutzers, kein Beleg. Sie aendert
  // die Einordnung der Pflicht nicht.
  | 'epr_reg_in_place' | 'epr_reg_handover'
  // Bevollmaechtigter nach Sitz und Menge (VO (EU) 2026/2859).
  | 'epr_rep_non_eu' | 'epr_rep_volume_1t' | 'epr_rep_suspended'
  // Geplante Gruendung in diesem Land (Angabe des Nutzers).
  | 'planned_formation';

export interface Rule {
  /** Alle muessen bekannt und wahr sein, damit die Pflicht bestaetigt ist. */
  requires: Fact[];
  /** Ein Teil der Fakten macht die Pflicht nicht "likely": bis alle wahr
   *  sind, bleibt die Zeile offen. */
  allRequired?: true;
  /** Die Zeile haengt an der Verbrauchernutzung der Produkte: die gezielte
   *  Antwort darauf (`RowContext.consumerUse`) geht vor "verkauft an Verbraucher". */
  consumerUse?: true;
  /** Eine Frage, die auch bei erfuellten Fakten noch entscheidet. */
  question?: DecidingQuestion;
  /** Was genau diese Pflicht entscheidet, wo eine fachliche Vorgabe das
   *  festlegt: statt der allgemeinen Frage (`question`) und ihrer Einordnung
   *  je Markt nennt die Zeile dann nur diese Punkte. `countries` fehlt: gilt
   *  fuer jede Zeile der Vorlage. Solange der Wizard die Punkte nicht fragt,
   *  ist eine solche Zeile nie "confirmed". */
  specifics?: { countries?: string[]; decides: DecidingQuestion[] };
  /** Solange ein Punkt aus `specifics` offen ist, bleibt die Zeile "open"
   *  statt "likely" (Entwuerfe vom 30.12.2026: Der Wizard fragt diese Punkte
   *  nicht, und ohne sie laesst sich nichts Wahrscheinliches sagen). */
  openUntilAnswered?: true;
}

// Je Vorlage aus DomainTemplateLibrary. Eine Vorlage ohne Eintrag ist "open".
export const EVIDENCE_RULES: Record<string, Rule> = {
  'tax-vat-registration': { requires: ['online_sales'], question: 'establishment' },
  'tax-corporate': { requires: ['established_in_market'] },
  // Deutsche Verpackungs-EPR, je Pflicht (Klarstellung der Mitgruenderin,
  // 06.12.2026). Zuerst: ist der Nutzer fuer die konkrete Verpackung in
  // Deutschland Hersteller im rechtlichen Sinn — das kann auch bei schon
  // verpackter Importware so sein, die Verpackungstaetigkeit entscheidet es
  // nicht. Systembeteiligung und Mengenmeldung verlangen zusaetzlich, dass die
  // Verpackung systembeteiligungspflichtig ist. Beim Bevollmaechtigten reicht
  // ein auslaendischer Sitz mit Verkauf an Verbraucher nicht.
  'prod-epr': { requires: ['physical_goods', 'consumer_sales'], question: 'packaging_role', specifics: { countries: ['DE'], decides: ['producer_role'] } },
  'prod-epr-system-participation': { requires: ['physical_goods', 'consumer_sales'], question: 'packaging_role', specifics: { countries: ['DE'], decides: ['producer_role', 'system_participation'] } },
  'prod-epr-volume-reporting': { requires: ['physical_goods', 'consumer_sales'], question: 'packaging_role', specifics: { countries: ['DE'], decides: ['producer_role', 'system_participation'] } },
  // "Wenn erforderlich": die Zeile entsteht nur ohne Niederlassung im Land
  // (generator). Ist der Sitz nicht beantwortet, bleibt er ein offener Punkt.
  'prod-epr-authorized-representative': { requires: ['physical_goods'], question: 'establishment', specifics: { countries: ['DE'], decides: ['producer_role', 'direct_end_user_sales'] } },
  'prod-packaging-conformity': { requires: ['physical_goods', 'eu_market'], question: 'packaging_role' },
  'prod-packaging-recycled-content': { requires: ['physical_goods', 'eu_market'], question: 'packaging_role' },
  'prod-packaging-recyclability': { requires: ['physical_goods', 'eu_market'], question: 'packaging_role' },
  'prod-packaging-empty-space': { requires: ['physical_goods', 'eu_market'], question: 'packaging_role' },
  // Art. 24 Abs. 4: entscheidend ist, wer die Verkaufsverpackung befuellt.
  // "Pack or repack" allein sagt das nicht.
  'prod-packaging-sales-empty-space': { requires: ['physical_goods', 'eu_market'], question: 'packaging_role', specifics: { decides: ['sales_packaging_filling'] } },
  'prod-packaging-format-bans': { requires: ['physical_goods', 'eu_market'], question: 'packaging_role' },
  'prod-packaging-reuse-targets': { requires: ['physical_goods', 'eu_market'], question: 'packaging_role' },
  // Produktsicherheit haengt an der Verbrauchernutzung, nicht am Kaeufer:
  // die gezielte Antwort darauf geht vor (Befund der Fachpruefung, 14.12.2026).
  'prod-safety': { requires: ['physical_goods', 'consumer_sales', 'eu_market'], consumerUse: true },
  'mktg-consent': { requires: ['online_sales'], question: 'tracking' },
  'mktg-health-claims': { requires: ['health_claims'] },
  'data-privacy': { requires: ['online_sales', 'consumer_sales', 'eu_market'] },
  'data-hosting': { requires: ['online_sales'], question: 'data_location' },
  'corp-registration': { requires: ['established_in_market'] },
  // Vorgabe der Fachpruefung (12.12.2026): Geldwaeschepflichten haengen nicht
  // am Betrieb eines Marktplatzes, sondern daran, ob die konkrete Taetigkeit
  // unter das Geldwaescherecht faellt. Das fragt heute keine Karte; die Zeile
  // erscheint auf der Risk Map deshalb nur bei einem ausdruecklichen Ja
  // (generator: ONLY_ON_EXPLICIT_YES).
  'monitor-kyb': { requires: ['aml_obliged'] },
  // Digital Services Act Art. 30: trifft Plattformen, ueber die Verbraucher
  // Fernabsatzvertraege mit Haendlern schliessen koennen. "Operating" allein
  // genuegt nicht — solange der Vertragsabschluss offen ist, bleibt die Zeile
  // "open" und nennt ihn, dazu die Ausnahme fuer Kleinst- und
  // Kleinunternehmen nach Art. 29.
  'monitor-trader-traceability': { requires: ['marketplace_operator', 'consumer_trader_contracts', 'eu_market'], question: 'small_platform_exception', allRequired: true },
  'log-eori': { requires: ['physical_goods'], question: 'cross_border_shipping' },
  'log-customs-classification': { requires: ['physical_goods'], question: 'cross_border_shipping' },
  'log-intrastat': { requires: ['physical_goods', 'eu_market'], question: 'intra_eu_volume' },
  'env-weee-registration': { requires: ['electronics'] },
  'env-batteries-epr': { requires: ['batteries'] },
  'env-reach-substances': { requires: ['physical_goods'], question: 'substances' },
  'legal-consumer-terms': { requires: ['online_sales', 'consumer_sales'] },
  'legal-commercial-contracts': { requires: ['business_sales'], question: 'contract_scope' },
};

/** Regeln der Entwuerfe (draft-obligations.ts). Getrennt von EVIDENCE_RULES,
 *  damit Tabellen und Waechter ueber die freigegebenen Vorlagen sie nicht
 *  mitzaehlen. Jede nennt in `specifics` die Punkte, die der Wizard nicht
 *  fragt: Die Zeile wird so nie "confirmed". */
export const DRAFT_EVIDENCE_RULES: Record<string, Rule> = {
  // Ware mit EU-Bezug allein traegt die Pflicht nicht: Sie haengt an den
  // Rohstoffen nach Anhang I und an der Rolle (Marktteilnehmer oder Haendler).
  'env-eudr-due-diligence': { requires: ['physical_goods', 'eu_market'], specifics: { decides: ['eudr_commodity', 'eudr_operator_role', 'eudr_company_size'] }, openUntilAnswered: true },
  // Eine deutsche USt-Registrierung allein genuegt nicht: Die Pflicht trifft
  // im Inland ansaessige Unternehmer, die an andere Unternehmer leisten.
  'tax-einvoice-de': { requires: ['business_sales', 'established_in_market'], allRequired: true, specifics: { decides: ['einvoice_prior_turnover_de'] }, openUntilAnswered: true },
  // Haengt an der Verbrauchernutzung und am Zertifikat, nicht am Kaeufer.
  'prod-cpsc-efiling': { requires: ['physical_goods', 'consumer_sales'], consumerUse: true, specifics: { decides: ['cpsc_certificate_required', 'us_entry_type'] }, openUntilAnswered: true },
};

/** Die Regel einer Vorlage, freigegeben oder im Entwurf. */
export function ruleOf(templateId: string): Rule | undefined {
  return EVIDENCE_RULES[templateId] ?? DRAFT_EVIDENCE_RULES[templateId];
}

/** Fakten, die nur den Geltungsbereich abgrenzen und allein nichts belegen. */
const SCOPE_FACTS = new Set<Fact>(['eu_market']);

/** Was eine einzelne Zeile ueber sich weiss (Feedback CW-F04/F06):
 *  `euRow`        false, wenn kein Land der Zeile in der EU liegt — dann ist
 *                 "verkauft in die EU" dort keine offene Frage
 *  `answered`     Fragen, die der Wizard schon beantwortet hat; sie werden
 *                 nicht erneut als fehlend ausgewiesen
 *  `packagingNone` der Nutzer hat "keine Verpackung" geantwortet */
export interface RowContext {
  euRow?: boolean;
  answered?: ReadonlySet<DecidingQuestion>;
  packagingNone?: boolean;
  /** Was der Nutzer zur Verpackung geantwortet hat ("Add shipping packaging" …). */
  packagingAnswers?: readonly PackagingAnswer[];
  /** Laender der Zeile — fuer `Rule.specifics`. */
  markets?: readonly string[];
  /** Die gezielte Antwort zur Verkaufsverpackung und ob dieselbe Verpackung
   *  auch fuer den Versand dient. */
  salesPackaging?: SalesPackaging;
  salesPackagingAlsoShipping?: boolean;
  /** Antworten auf die Rueckfragen zur deutschen Verpackungs-EPR. */
  eprDe?: EprDeAnswers;
  /** Laender, in denen das Unternehmen nach seinen Angaben niedergelassen
   *  ist (`details.establishment`, ISO-Codes). */
  seat?: readonly string[];
  /** Laender, in denen der Nutzer ein Unternehmen erst gruenden will
   *  (`details.plannedEstablishment`). */
  formation?: readonly string[];
  /** Die gezielte Antwort zur Verbrauchernutzung der Produkte. */
  consumerUse?: 'yes' | 'no' | 'not_sure';
}

/** Gibt es nach den Antworten eine separate Versandverpackung? */
export function hasSeparateShipping(row: RowContext): boolean {
  if (row.salesPackaging === 'shipping-only' || row.salesPackaging === 'both') return true;
  if (row.salesPackaging === 'neither') return false;
  return !!row.packagingAnswers?.includes('packaging_shipping') && !row.salesPackagingAlsoShipping;
}

/** Folgt eine Zeile aus dem, was der Nutzer gesagt hat?
 *
 *  Wer im Wizard keinen Bereich waehlt ("I'm not sure what I need"), bekam bis
 *  13.12.2026 jede Zeile aller Bereiche — auch die, auf die keine Antwort
 *  deutet (Vorgabe der Fachpruefung vom 12.12.2026: nur die Schritte zeigen,
 *  die aus der Taetigkeit folgen). Eine Zeile folgt aus den Antworten, wenn
 *  mindestens eine Angabe auf sie deutet. Der Zielmarkt allein (`eu_market`)
 *  ist keine Taetigkeit. Die Umsatzsteuer-Zeile bleibt immer: dass dort
 *  verkauft wird oder werden soll, ist die Taetigkeit, die sie ausloest.
 *
 *  Das ist KEINE rechtliche Aussage ueber die weggelassenen Zeilen. Der
 *  Aufrufer sagt dem Nutzer, dass etwas weggelassen wurde, und bietet an, den
 *  Bereich aufzunehmen. */
const FOLLOWS_FROM_A_MARKET = new Set(['tax-vat-registration']);
export function followsFromAnswers(row: { id: string; evidence: Pick<Evidence, 'supports'> }): boolean {
  return FOLLOWS_FROM_A_MARKET.has(row.id) || row.evidence.supports.some((f) => f !== 'eu_market');
}

export function evaluateEvidence(templateId: string, given_: Facts, row: RowContext = {}): Evidence {
  const rule = ruleOf(templateId);
  if (!rule) return { state: 'open', supports: [], decides: [] };
  // Ein Ja zur Verbrauchernutzung traegt die Zeile wie "verkauft an
  // Verbraucher"; ein Nein oder "nicht sicher" wird unten eigens behandelt.
  const use = rule.consumerUse ? row.consumerUse : undefined;
  const facts: Facts = use === 'yes' ? { ...given_, consumer_sales: true } : given_;
  const facts_ = rule.requires.filter((f) => facts[f] === true);
  // Die Antwort zur Verpackung steht in der Begruendung, zaehlt aber nicht
  // als Beleg: die Stufe haengt weiter allein an den Fakten der Regel.
  const supports: Array<Fact | PackagingAnswer | EprSupport> = [...facts_.map((f) => (f === 'consumer_sales' && use === 'yes' && given_.consumer_sales !== true ? 'consumer_use_yes' as const : f)), ...(rule.question === 'packaging_role' && !row.packagingNone ? row.packagingAnswers ?? [] : [])];
  const missing = rule.requires.filter((f) => facts[f] !== true);
  // Eine beantwortete Frage wird nicht noch einmal gestellt (CW-F06). Erledigt
  // ist sie damit nicht — ob die Antwort die Pflicht traegt, bleibt eine
  // fachliche Pruefung je Markt (D1, 24.10.2026). Die Zeile nennt deshalb
  // genau das als offenen Punkt, statt die Wizard-Frage zu wiederholen, und
  // bleibt "likely".
  const general: DecidingQuestion | undefined = !rule.question ? undefined
    : !row.answered?.has(rule.question) ? rule.question
    : rule.question === 'establishment' ? 'establishment_assessment'
    : rule.question === 'packaging_role' ? 'packaging_assessment'
    : rule.question;
  // Wo eine fachliche Vorgabe die entscheidenden Punkte nennt, stehen nur sie
  // da. Ein nicht beantworteter Sitz bleibt daneben offen; die allgemeine
  // Verpackungsfrage entscheidet diese Zeilen nicht.
  const sp = rule.specifics && (!rule.specifics.countries || (!!row.markets?.length && row.markets.every((m) => rule.specifics!.countries!.includes(m.toUpperCase())))) ? rule.specifics : undefined;
  // Wer die Verkaufsverpackung selbst befuellt, hat den einen Punkt der Zeile
  // nach Art. 24 Abs. 4 beantwortet: das ist das Merkmal, an dem die Pflicht
  // haengt.
  const fills = row.salesPackaging === 'fill' || row.salesPackaging === 'both';
  let spDecides = (sp?.decides ?? []).filter((q) => !(q === 'sales_packaging_filling' && fills));
  // Deutsche Verpackungs-EPR: die Rueckfragen an der Zeile entscheiden die
  // drei Punkte einzeln (epr-de.ts). Ein Nein blendet nichts aus.
  let ask: EprDeQuestionKey[] = [];
  let given: EprDeQuestionKey[] = [];
  let eprNo = false;
  const needs = { producer: spDecides.includes('producer_role'), system: spDecides.includes('system_participation'), direct: spDecides.includes('direct_end_user_sales') };
  if (sp && (needs.producer || needs.system || needs.direct)) {
    const a = row.eprDe ?? eprDeAnswersOf(null);
    const r = evaluateEprDe(a, hasSeparateShipping(row));
    ask = eprDeQuestionsFor(needs, a, r);
    given = eprDeAnsweredFor(needs, a, r);
    const drop = new Set<DecidingQuestion>();
    const add: DecidingQuestion[] = [];
    if (r.ownBrand.exception && (needs.producer || needs.system)) supports.push('epr_micro_exception');
    if (needs.producer) {
      if (r.producer === 'yes') {
        drop.add('producer_role');
        if (r.product === 'yes') supports.push('epr_producer_product');
        if (r.shipping === 'yes') supports.push('epr_producer_shipping');
        // Je Verpackung: fuer die bereits in Deutschland bereitgestellte
        // Produktverpackung bleibt es beim Nein, auch neben einem eigenen
        // Versandkarton.
        if (r.product === 'no') supports.push('epr_product_not_producer');
      } else if (r.producer === 'no') { eprNo = true; supports.push('epr_not_producer'); }
      else if (r.thirdParty || r.ownBrand.open.length) {
        drop.add('producer_role');
        if (r.thirdParty) add.push('producer_role_third_party');
        add.push(...r.ownBrand.open);
      }
    }
    if (needs.system) {
      if (r.system === 'yes') {
        drop.add('system_participation');
        supports.push(r.servicePriorNote && !(r.shipping === 'yes' && a.types.includes('shipping_distance')) ? 'epr_system_service' : 'epr_system_shipping');
        if (r.servicePriorNote && r.shipping === 'yes' && a.types.includes('shipping_distance')) supports.push('epr_system_service');
      } else if (r.systemAwaitsRole) {
        // Die Art ist systembeteiligungspflichtig; offen ist die Rolle fuer
        // genau diese Verpackung — auch wenn eine andere sie schon traegt.
        drop.add('system_participation');
        if (r.thirdParty) { if (!add.includes('producer_role_third_party')) add.push('producer_role_third_party'); }
        else if (r.ownBrand.open.length) { for (const o of r.ownBrand.open) if (!add.includes(o)) add.push(o); }
        else { drop.delete('producer_role'); if (!spDecides.includes('producer_role')) add.push('producer_role'); }
      } else if (r.classificationOpen) { drop.add('system_participation'); add.push('packaging_classification'); }
    }
    if (needs.direct) {
      if (r.direct === 'yes') { drop.add('direct_end_user_sales'); supports.push('epr_direct_sales'); }
      else if (r.direct === 'no') { eprNo = true; supports.push('epr_via_reseller'); }
      // Sitz des Herstellers (VO (EU) 2026/2859): erst wenn der
      // Direktvertrieb beantwortet ist und Rolle und Vertrieb nicht schon
      // dagegen sprechen. Eine Frage nach der anderen.
      if (!eprNo && r.producer !== 'no' && a.direct !== null) {
        const bySeat = representativeBySeat(row.seat ?? [], EU27, a);
        if (bySeat === 'non_eu') supports.push('epr_rep_non_eu');
        else if (bySeat === 'mixed') add.push('producer_seat_eu');
        else if (bySeat === 'ask') { if (!ask.includes('packaging_volume')) ask.push('packaging_volume'); add.push('packaging_volume_de'); }
        else if (bySeat === 'volume_open') { given.push('packaging_volume'); add.push('packaging_volume_de'); }
        else if (bySeat === 'applies') { given.push('packaging_volume'); supports.push('epr_rep_volume_1t'); }
        else if (bySeat === 'suspended') { given.push('packaging_volume'); eprNo = true; supports.push('epr_rep_suspended'); }
      }
    }
    spDecides = [...spDecides.filter((q) => !drop.has(q)), ...add];
    // Bestehende Registrierung und Anbieterwechsel: erst, wenn die Zeile
    // nichts mehr zur Rolle fragt, und nur, wenn die Rolle feststeht.
    const duty = EPR_DE_DUTY_OF_TEMPLATE[templateId];
    if (duty) {
      const reg = eprDeRegistrationQuestions(duty, a);
      given = [...given, ...reg.answered];
      // Gefragt wird nur, wo die Antworten die Pflicht tragen: solange die
      // Rolle offen ist oder bei jemand anderem liegt, hat die Frage nach
      // einer bestehenden Registrierung keinen Zweck.
      const settled = !eprNo && !add.length && !r.ownBrand.exception
        && !spDecides.some((q) => q === 'producer_role' || q === 'system_participation' || q === 'direct_end_user_sales');
      if (!ask.length && settled) ask = reg.ask;
      const have = a.registrations[duty];
      if (have.status === 'in_place') supports.push('epr_reg_in_place');
      if (have.status === 'in_place' && have.handover === 'switch') supports.push('epr_reg_handover');
    }
  }
  // Gefragt wird erst, wenn die Antworten die Pflicht ueberhaupt nahelegen:
  // solange offen ist, ob jemand physische Ware verkauft, waere die Frage
  // nach der Herkunft der Verpackung verfrueht.
  const withAsk = (e: Evidence, asking = true): Evidence => ({ ...e, ...(asking && ask.length ? { ask } : {}), ...(given.length ? { answered: given } : {}) });
  const questions: DecidingQuestion[] = sp ? [...(general === 'establishment' ? [general] : []), ...spDecides] : general ? [general] : [];
  if (sp?.decides.includes('sales_packaging_filling') && fills) {
    supports.push('sales_packaging_filled');
    if (row.salesPackagingAlsoShipping) supports.push('sales_packaging_also_shipping');
  }
  const decides: Array<Fact | DecidingQuestion> = [
    // In einer Zeile ohne EU-Land entscheidet "verkauft in die EU" nichts.
    // Wo die Verbrauchernutzung entscheidet, fragt die Zeile danach — nicht
    // danach, an wen verkauft wird.
    ...missing.filter((f) => !(f === 'eu_market' && row.euRow === false)).map((f) => (rule.consumerUse && f === 'consumer_sales' ? 'consumer_use' as const : f)),
    ...questions,
  ];
  // Ein ausdrueckliches Nein ist eine Antwort, keine fehlende Angabe: Die Zeile
  // bleibt sichtbar und offen, nennt den Grund und fragt nicht erneut. Ob das
  // Nein die Pflicht ausschliesst, entscheidet die Regel nicht.
  if (use === 'no' && given_.consumer_sales !== true) {
    return { state: 'open', supports: [...supports, 'consumer_use_no'], decides: decides.filter((d) => d !== 'consumer_use') };
  }
  // "Nicht sicher" bleibt offen und nennt genau diese Frage.
  if (use === 'not_sure' && given_.consumer_sales !== true) return { state: 'open', supports, decides };
  // "Keine Verpackung" ist eine Antwort, keine Befreiung: die Pflicht bleibt
  // sichtbar, aber offen, und nennt genau diesen Punkt statt erneut zu
  // fragen, wer verpackt (CW-F06, S18).
  if (rule.question === 'packaging_role' && row.packagingNone) {
    return { state: 'open', supports, decides: [...decides.filter((d) => d !== 'packaging_role' && d !== 'packaging_assessment' && !sp?.decides.includes(d as DecidingQuestion)), 'packaging_none'] };
  }
  // Nach den Antworten ist der Nutzer fuer diese Verpackung nicht Hersteller
  // bzw. liefert nicht direkt an Endabnehmer. Die Zeile bleibt sichtbar und
  // offen, nennt den Grund und stellt keine weitere Frage: das Nein gilt nur
  // fuer die angegebene Verpackung und Rolle.
  if (eprNo) return withAsk({ state: 'open', supports, decides: decides.filter((d) => !['producer_role', 'system_participation', 'direct_end_user_sales', 'packaging_classification', 'shipping_same_packaging', 'micro_enterprise_status', 'supplier_member_state', 'packaging_volume_de', 'producer_seat_eu'].includes(d)) });
  // Ein bekannt falscher Fakt schliesst die Pflicht nicht aus der Karte aus —
  // ausblenden waere eine Rechtsaussage, die die Regel nicht treffen kann.
  // Sie bleibt "open", damit niemand sie fuer erledigt haelt.
  if (rule.requires.some((f) => facts[f] === false)) return withAsk({ state: 'open', supports, decides }, false);
  // Ein Markt allein ist Rahmen, kein Beleg: "verkauft in die EU" macht keine
  // Verpackungs- oder Datenschutzpflicht wahrscheinlich, solange nichts ueber
  // das Geschaeft bekannt ist.
  if (!facts_.some((f) => !SCOPE_FACTS.has(f))) return withAsk({ state: 'open', supports, decides }, false);
  // Wo die Vorgabe es verlangt, traegt ein einzelner Fakt die Zeile nicht:
  // sie bleibt offen, bis alle Fakten der Regel bekannt und wahr sind.
  if (rule.allRequired && missing.length > 0) return withAsk({ state: 'open', supports, decides }, false);
  if (rule.openUntilAnswered && questions.length > 0) return withAsk({ state: 'open', supports, decides }, false);
  if (missing.length === 0 && (!rule.question || (!!sp && questions.length === 0))) return withAsk({ state: 'confirmed', supports, decides: [] });
  return withAsk({ state: 'likely', supports, decides });
}

/** Welche entscheidenden Fragen die Antworten schon beantworten. "Nicht
 *  sicher" ist keine Antwort. */
export function answeredQuestions(details: unknown): { answered: Set<DecidingQuestion>; consumerUse?: 'yes' | 'no' | 'not_sure'; packagingNone: boolean; packagingAnswers: PackagingAnswer[]; salesPackaging?: SalesPackaging; salesPackagingAlsoShipping?: boolean; eprDe: EprDeAnswers; formation: string[]; seat: string[] } {
  const d = (details && typeof details === 'object' && !Array.isArray(details) ? details : {}) as Record<string, unknown>;
  const answered = new Set<DecidingQuestion>();
  const est = list(d.establishment);
  if (est.some((x) => /^[A-Za-z]{2}$/.test(x) || x === 'not-yet')) answered.add('establishment');
  const pkg = list(d.packaging);
  if (pkg.some((x) => x !== 'not-sure')) answered.add('packaging_role');
  const sales = typeof d.salesPackaging === 'string' && SALES_PACKAGING.has(d.salesPackaging) ? d.salesPackaging as SalesPackaging : undefined;
  // Die gezielte Antwort zur Verbrauchernutzung (Fachfrage RX_consumer).
  const da = (d.domainAnswers && typeof d.domainAnswers === 'object' && !Array.isArray(d.domainAnswers) ? d.domainAnswers : {}) as Record<string, unknown>;
  const cu = list(da.RX_consumer)[0];
  const consumerUse = cu === 'yes' || cu === 'no' || cu === 'not_sure' ? cu : undefined;
  return {
    answered, packagingNone: pkg.includes('none'), packagingAnswers: pkg.map((x) => PACKAGING_ANSWERS[x]).filter((x): x is PackagingAnswer => !!x),
    eprDe: eprDeAnswersOf(d),
    formation: [...new Set(list(d.plannedEstablishment).filter((x) => /^[A-Za-z]{2}$/.test(x)).map((x) => x.toUpperCase()))],
    seat: [...new Set(est.filter((x) => /^[A-Za-z]{2}$/.test(x)).map((x) => x.toUpperCase()))],
    ...(consumerUse ? { consumerUse } : {}),
    ...(sales ? { salesPackaging: sales } : {}),
    // Nur ein ausdrueckliches Ja zaehlt, und nur zusammen mit "befuellt selbst".
    ...((sales === 'fill' || sales === 'both') && d.salesPackagingAlsoShipping === 'yes' ? { salesPackagingAlsoShipping: true } : {}),
  };
}

/** Fakten aus den Wizard-Antworten, so wie sie heute ankommen. Nur was die
 *  Karte woertlich sagt; alles andere bleibt unbekannt. Die Operations-Karten
 *  (AnimatedWizard) tragen ihre englische Kennung in `businessTypeNote`. */
export function factsFromAnswers(answers: {
  businessTypeNote?: unknown;
  markets?: unknown;
  country?: unknown;
  details?: unknown;
} | null | undefined, rowCountries?: string[]): Facts {
  const facts: Facts = {};
  if (!answers) return facts;
  const card = typeof answers.businessTypeNote === 'string' ? answers.businessTypeNote : '';
  switch (card) {
    // "Direct-to-consumer online sales"
    case 'D2C e-commerce':
      facts.consumer_sales = true;
      facts.online_sales = true;
      break;
    // "Sell to businesses or distributors"
    case 'B2B / wholesale':
      facts.business_sales = true;
      break;
    // "Software, no physical shipment"
    case 'SaaS / digital':
      facts.online_sales = true;
      facts.physical_goods = false;
      break;
    // "Mix of B2B and B2C channels"
    case 'Hybrid':
      facts.consumer_sales = true;
      facts.business_sales = true;
      break;
    // "Marketplace" ("You connect buyers + sellers") liest sich als Betreiber,
    // wird aber auch von Haendlern gewaehlt — bewusst kein Fakt (Audit S06).
    default:
      break;
  }
  // Heutige UND geplante Maerkte (Core Wizard Handover v1.1): ein geplantes
  // Zielland wird mit ausgewertet, auch wenn heute nur anderswo verkauft wird.
  // `rowCountries`: die Fakten fuer EINE Zeile (Feedback CW-F04). Dann zaehlen
  // nur ihre Laender — ein geplanter EU-Markt belegt nichts fuer eine
  // US-Zeile, und "sitzt im Markt" meint die Laender dieser Zeile.
  const { current, planned } = marketPhases(answers);
  const markets = rowCountries ?? [...current, ...planned];
  if (markets.some((m) => EU27.has(m.toUpperCase()))) facts.eu_market = true;
  Object.assign(facts, factsFromDetails(answers.details, markets));
  return facts;
}

/** Welche Laender die Antworten als heutigen und welche als geplanten Markt
 *  nennen. Getrennt, damit kein geplantes Land als heutige Taetigkeit gilt und
 *  kein heutiges ein geplantes ueberschreibt. Ein Land kann in beiden stehen.
 *  Antworten ohne Land ("undecided", "not-planned") sind keine Laender.
 *  `country` ist nur dann ein heutiger Markt, wenn es nicht aus den geplanten
 *  stammt.
 *
 *  Der Pruefumfang (CW08) GRENZT EIN (Feedback CW-F02, 19.11.2026): wer "nur
 *  US" pruefen laesst, bekommt als heutige Laender nur US — die uebrigen
 *  heutigen Maerkte stehen in `outsideScope` und werden nicht ausgewertet.
 *  "Alle heutigen" und "nicht sicher" grenzen nichts ein. Geplante Maerkte
 *  bleiben davon unberuehrt. */
export function marketPhases(answers: { markets?: unknown; country?: unknown; details?: unknown } | null | undefined): { current: string[]; planned: string[]; outsideScope: string[] } {
  if (!answers) return { current: [], planned: [], outsideScope: [] };
  const isCode = (v: string) => /^[A-Za-z]{2}$/.test(v);
  const d = (answers.details && typeof answers.details === 'object' && !Array.isArray(answers.details) ? answers.details : {}) as Record<string, unknown>;
  const planned = [...new Set(list(d.plannedMarkets).filter(isCode).map((x) => x.toUpperCase()))];
  const stated = (Array.isArray(answers.markets) ? answers.markets.map(String) : []).filter(isCode).map((x) => x.toUpperCase());
  const country = typeof answers.country === 'string' && isCode(answers.country) ? answers.country.toUpperCase() : '';
  // `country` ist nur dann ein heutiger Markt, wenn es nicht aus einem Plan
  // stammt (geplanter Markt, geplantes Gruendungsland) und CW04 nicht
  // ausdruecklich "noch nicht" oder "nicht sicher" sagt.
  const plannedEst = list(d.plannedEstablishment).filter(isCode).map((x) => x.toUpperCase());
  const noSalesStated = d.marketsStatus === 'not-yet' || d.marketsStatus === 'not-sure';
  const countryIsMarket = country && !planned.includes(country) && !plannedEst.includes(country) && !noSalesStated;
  const all = [...new Set([...stated, ...(countryIsMarket ? [country] : [])])];
  const scope = checkScopeOf(d).countries;
  if (!scope.length) return { current: all, planned, outsideScope: [] };
  return { current: scope, planned, outsideScope: all.filter((c) => !scope.includes(c)) };
}

/** Der Pruefumfang, wie er gefragt wurde. `none`: die Frage kam nicht vor. */
export function checkScopeOf(details: unknown): { mode: 'all-current' | 'countries' | 'unknown' | 'none'; countries: string[] } {
  const d = (details && typeof details === 'object' && !Array.isArray(details) ? details : {}) as Record<string, unknown>;
  const scope = (d.checkScope && typeof d.checkScope === 'object' ? d.checkScope : {}) as Record<string, unknown>;
  const countries = scope.mode === 'countries'
    ? [...new Set(list(scope.countries).filter((x) => /^[A-Za-z]{2}$/.test(x)).map((x) => x.toUpperCase()))]
    : [];
  if (countries.length) return { mode: 'countries', countries };
  return { mode: scope.mode === 'all-current' ? 'all-current' : scope.mode === 'unknown' ? 'unknown' : 'none', countries: [] };
}

export type StorageStatus = 'countries' | 'none' | 'not-applicable' | 'no-other' | 'undecided' | 'unknown' | 'not-asked';
export type StorageConfirmation = 'confirmed' | 'unconfirmed' | 'unstated';
export interface StorageAnswer {
  status: StorageStatus;
  countries: string[];
  /** Je Land: steht der Standort fest? 'unstated' = die Sitzung stammt aus
   *  der Zeit vor der Frage — nie rueckwirkend "bestaetigt". */
  confirmation: Record<string, StorageConfirmation>;
}

/** Ein Lagerort am Ergebnis (Folgeauftrag Lagerung, 20.11.2026): Land, Phase
 *  und Bestaetigungsstand, getrennt von den Verkaufsmaerkten.
 *
 *  `assessed` = fuer dieses Land und diese Phase gibt es eine FREIGEGEBENE
 *  Lagerregel (storage-rules.ts). Das Register ist heute leer: `assessed`
 *  ist dann false und `reason` 'no_rule', und jede Flaeche sagt fuer genau
 *  dieses Land, dass die Bewertung fehlt, statt eine Pflicht zu behaupten
 *  oder "nichts zu tun" nahezulegen. Mit Regel traegt `checks` ihr Ergebnis;
 *  `checks` kann leer sein, wenn der Ausloeser nicht zutrifft oder eine
 *  Ausnahme greift. */
export interface StorageLocation {
  country: string;
  phase: 'current' | 'planned';
  confirmation: StorageConfirmation;
  /** Das Land ist auch heutiger oder geplanter Verkaufsmarkt. Nur Auskunft:
   *  ein Lagerland wird nie zum Markt und ein Markt nie zum Lagerland. */
  also_market: boolean;
  /** Der Nutzer verkauft dort (oder plant es), das Land liegt aber ausserhalb
   *  dieser Pruefung. Ohne das Feld hiess ein solcher Markt "not one of your
   *  sales markets" (Beta-Befund EPR, 05.12.2026). */
  market_outside_check: boolean;
  /** Es gibt fuer Land und Phase eine freigegebene Regel. Das heisst NICHT,
   *  dass dieser Fall bewertet ist — dafuer steht `covered`. */
  assessed: boolean;
  /** `no_rule`: keine freigegebene Regel fuer Land und Phase. `not_covered`:
   *  es gibt eine, sie erzeugt fuer DIESEN Fall aber keinen Check (z. B.
   *  deutsches Lager, Verkaeufe nur in ein anderes Land). `rule`: bewertet. */
  reason: 'no_rule' | 'not_covered' | 'rule';
  /** Dieser Lagerfall ist bewertet: mindestens ein Check. Sonst sagt die Risk
   *  Map, dass er noch nicht bewertet ist — nie, dass nichts gilt. */
  covered: boolean;
  /** Die lagerbezogenen Checks aus den freigegebenen Regeln fuer diesen Ort. */
  checks: StorageCheck[];
}


/** Lager heute (CW06) und geplantes Lager (CW07), je mit eigenem Status
 *  (Feedback CW-F01). "Nicht gefragt", "unentschieden", "nicht sicher" und
 *  "kein Lager in einem anderen Land" bleiben vier verschiedene Antworten.
 *  Ein Lagerland ist kein Verkaufsmarkt und setzt keinen Fakt: Keine Regel
 *  der Engine deckt heute ein Lagerland, deshalb wird es als offener Punkt
 *  ausgewiesen statt ausgewertet (Entscheidung des Nutzers, 19.11.2026). */
export function storageOf(details: unknown): { current: StorageAnswer; planned: StorageAnswer } {
  const d = (details && typeof details === 'object' && !Array.isArray(details) ? details : {}) as Record<string, unknown>;
  const read = (v: unknown, status: unknown, tokens: Record<string, StorageStatus>): StorageAnswer => {
    const xs = list(v);
    const countries = [...new Set(xs.filter((x) => /^[A-Za-z]{2}$/.test(x)).map((x) => x.toUpperCase()))];
    const stated = (status && typeof status === 'object' && !Array.isArray(status) ? status : {}) as Record<string, unknown>;
    const confirmation = Object.fromEntries(countries.map((c) => {
      const v = stated[c] ?? stated[c.toLowerCase()];
      return [c, v === 'confirmed' ? 'confirmed' : v === 'unconfirmed' ? 'unconfirmed' : 'unstated'] as [string, StorageConfirmation];
    }));
    if (countries.length) return { status: 'countries', countries, confirmation };
    const token = xs.find((x) => x in tokens);
    return { status: token ? tokens[token] : 'not-asked', countries: [], confirmation: {} };
  };
  return {
    current: read(d.stock, d.stockStatus, { none: 'none', 'not-applicable': 'not-applicable', 'not-sure': 'unknown' }),
    planned: read(d.plannedStock, d.plannedStockStatus, { 'no-other': 'no-other', undecided: 'undecided', 'not-sure': 'unknown' }),
  };
}

/** Ziele, die ausdruecklich nach dem BESTEHENDEN Geschaeft fragen: bestehende
 *  Compliance pruefen, laufende Pflichten, Anbieterwechsel. Nur sie nehmen
 *  die heutigen Maerkte neben Zielmaerkten und das Sitzland in die Pruefung
 *  (Entscheidung der Mitgruenderin, 30.11.2026). */
const EXISTING_GOALS = new Set(['check', 'ongoing', 'provider']);

/** Alle Laender, die ausgewertet werden, nach ihrer Rolle:
 *
 *  `current` / `planned`  Absatzmaerkte aus `marketPhases`; `planned` dazu das
 *                         geplante Gruendungsland (CW-F05).
 *  `seat`                 Laender, in denen das Unternehmen seinen Sitz hat und
 *                         NICHT verkauft. Getrennt geprueft, nie Absatzmarkt
 *                         (Beta-QA 29.11.2026, T02).
 *  `existing`             das bestehende Geschaeft, das NICHT geprueft wird:
 *                         heutige Maerkte und Sitz. Die Risk Map bietet dafuer
 *                         "Also review my existing business" an.
 *
 *  Wer nur nach einer Expansion fragt, bekommt nur seine Zielmaerkte: ein
 *  US-Unternehmen mit Ziel Deutschland sieht keine US-Pruefung. Der Sitz und
 *  die heutigen Maerkte fliessen weiter in die Fakten ein (`marketPhases`,
 *  `storageRuleAnswers`), sind aber kein Pruefbereich. Das bestehende
 *  Geschaeft kommt dazu, wenn ein Ziel danach fragt (EXISTING_GOALS), der
 *  Nutzer es in der Risk Map waehlt (`details.reviewExisting`) oder kein Ziel
 *  angegeben ist. Ohne Zielmaerkte SIND die heutigen Maerkte die Pruefung —
 *  und ohne jedes Land der Sitz (CW-F05, 19.11.2026). Ein eingegrenzter
 *  Pruefumfang nennt den Sitz weiter als "ausserhalb". */
export function countryPhases(answers: { markets?: unknown; country?: unknown; details?: unknown } | null | undefined): { current: string[]; planned: string[]; outsideScope: string[]; seat: string[]; existing: string[] } {
  const { current, planned, outsideScope } = marketPhases(answers);
  const d = (answers?.details && typeof answers.details === 'object' && !Array.isArray(answers.details) ? answers.details : {}) as Record<string, unknown>;
  const codes = (v: unknown) => list(v).filter((x) => /^[A-Za-z]{2}$/.test(x)).map((x) => x.toUpperCase());
  const plannedAll = [...new Set([...planned, ...codes(d.plannedEstablishment)])];
  const est = [...new Set(codes(d.establishment).filter((c) => !current.includes(c)))];
  // Ein eingegrenzter Pruefumfang gilt auch fuer den Sitz: er wird nicht
  // still dazugenommen, sondern als "ausserhalb des Umfangs" genannt.
  if (checkScopeOf(d).countries.length > 0) return { current, planned: plannedAll, outsideScope: [...new Set([...outsideScope, ...est])], seat: [], existing: [] };
  const goals = list(d.goals ?? d.reason);
  const asked = goals.length === 0 || goals.some((g) => EXISTING_GOALS.has(g)) || d.reviewExisting === true;
  if (asked) {
    // Gibt es sonst gar kein Land, IST der Sitz die Auswertung (CW-F05).
    if (current.length === 0 && plannedAll.length === 0) return { current: est, planned: [], outsideScope: [], seat: [], existing: [] };
    return { current, planned: plannedAll, outsideScope: [], seat: est, existing: [] };
  }
  // Nicht nach dem bestehenden Geschaeft gefragt. Mit Zielmaerkten sind nur sie
  // die Pruefung; heutige Maerkte und Sitz stehen als Angebot daneben.
  if (plannedAll.length > 0) return { current: [], planned: plannedAll, outsideScope: [], seat: [], existing: [...new Set([...current, ...est])] };
  // Ohne Zielmaerkte sind die genannten heutigen Maerkte die Pruefung; der
  // Sitz kommt nicht automatisch dazu ("I'm not sure").
  if (current.length > 0) return { current, planned: [], outsideScope: [], seat: [], existing: est };
  return { current: est, planned: [], outsideScope: [], seat: [], existing: [] };
}

/** Was aus den Antworten geprueft wird und was offen bleibt — ein Datensatz
 *  fuer API, Risk Map und Nachweis (Feedback CW-F01/F02: "Eingabe →
 *  normalisierte Daten → Pruefentscheidung → sichtbares Ergebnis").
 *
 *  `assessed`        Laender mit Engine-Profil, je Rolle
 *  `not_assessed`    genannt, aber ohne Engine-Profil
 *  `check`           der gefragte Pruefumfang; `outside` = heutige Laender,
 *                    die er ausschliesst; `current_markets_known` = false,
 *                    wenn "alle heutigen" auf eine unbekannte Menge zeigt
 *  `storage`         Lager heute und geplant mit eigenem Status;
 *                    `open_countries` = Lagerlaender, die offen bleiben, weil
 *                    keine freigegebene Regel den konkreten Fall deckt */
export interface AssessmentRecord {
  /** `seat` = Laender, die nur wegen des Sitzes geprueft werden. */
  assessed: { current: string[]; planned: string[]; seat: string[] };
  /** Das bestehende Geschaeft (heutige Maerkte, Sitz), das NICHT geprueft
   *  wurde, weil nicht danach gefragt war. Die Risk Map bietet es an. */
  existing_not_assessed: string[];
  not_assessed: string[];
  check: { mode: 'all-current' | 'countries' | 'unknown' | 'none'; countries: string[]; outside: string[]; current_markets_known: boolean };
  storage: { current: StorageAnswer; planned: StorageAnswer; open_countries: { current: string[]; planned: string[] }; locations: StorageLocation[] };
  /** Die Zeilen der VAT-Regeln (Einfuhr und IOSS, deutscher Lieferort, Union
   *  OSS). Setzt die API; `preview` = Testansicht mit Entwuerfen. */
  vat?: { preview: boolean; checks: import('./vat-checks.js').VatCheckRow[];
    /** Der Versandweg je Markt als Rueckfrage an der Zeile (Laendercodes). */
    route?: { ask: string[]; answered: string[] } };
}

export function assessmentOf(
  answers: { markets?: unknown; country?: unknown; details?: unknown } | null | undefined,
  /** Nur fuer Tests ersetzbar; im Betrieb das Register. */
  rules: StorageRule[] = STORAGE_RULES,
  /** `includeDrafts` ist die Testansicht: Entwuerfe werden ausgewertet und
   *  ihre Checks mit `draft: true` gekennzeichnet. Im Betrieb nie gesetzt;
   *  die API setzt es nur im Test-Build fuer ein gekennzeichnetes Testkonto. */
  opts: { includeDrafts?: boolean } = {},
): AssessmentRecord {
  const phases = countryPhases(answers);
  const d = answers?.details;
  const check = checkScopeOf(d);
  const storage = storageOf(d);
  const all = [...new Set([...phases.current, ...phases.planned, ...phases.seat])];
  const unfiltered = marketPhases({ ...answers, details: { ...(d && typeof d === 'object' ? d : {}), checkScope: undefined } });
  // Ueberall, wo verkauft wird oder werden soll — auch ausserhalb der Pruefung.
  const sold = [...new Set([...unfiltered.current, ...unfiltered.planned, ...phases.existing, ...phases.outsideScope])];
  return {
    assessed: { current: phases.current.filter(isKnownCountry), planned: phases.planned.filter(isKnownCountry), seat: phases.seat.filter(isKnownCountry) },
    existing_not_assessed: phases.existing.filter(isKnownCountry),
    not_assessed: all.filter((c) => !isKnownCountry(c)),
    check: { ...check, outside: phases.outsideScope, current_markets_known: unfiltered.current.length > 0 },
    storage: (() => {
      const isReleased = (r: StorageRule) => r.review.status === 'released';
      const released = rules.filter((r) => isReleased(r) || !!opts.includeDrafts);
      // Ein Entwurf wird in der Testansicht wie freigegeben gerechnet, sein
      // Check aber als Entwurf gekennzeichnet.
      const evaluate = (r: StorageRule, location: Parameters<typeof evaluateStorageRule>[1]) => {
        if (isReleased(r)) return evaluateStorageRule(r, location, ruleAnswers);
        const check = evaluateStorageRule({ ...r, review: { status: 'released', reviewer: 'PREVIEW', reviewed_on: '1970-01-01' } }, location, ruleAnswers);
        return check ? { ...check, draft: true } : null;
      };
      const covered = (country: string, phase: 'current' | 'planned') => released.some((r) => r.jurisdiction === country && r.applies_to.phases.includes(phase));
      const ruleAnswers = storageRuleAnswers(answers);
      const locations = (['current', 'planned'] as const).flatMap((phase) => storage[phase].countries.map((country): StorageLocation => {
        const location = { country, phase, confirmation: storage[phase].confirmation[country] ?? 'unstated' as const };
        const assessed = covered(country, phase);
        const checks = released.flatMap((r) => evaluate(r, location) ?? []);
        return {
          ...location,
          also_market: all.includes(country),
          market_outside_check: !all.includes(country) && sold.includes(country),
          assessed,
          reason: !assessed ? 'no_rule' : checks.length ? 'rule' : 'not_covered',
          covered: checks.length > 0,
          checks,
        };
      }));
      // Offen bleibt ein Lagerland je konkretem Fall: auch dort, wo es fuer das
      // Land eine Regel gibt, sie diesen Fall aber nicht deckt (STO-A04).
      const openIn = (phase: 'current' | 'planned') => locations.filter((l) => l.phase === phase && !l.covered).map((l) => l.country);
      return { ...storage, open_countries: { current: openIn('current'), planned: openIn('planned') }, locations };
    })(),
  };
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Die Wizard-Antworten in der Form, die eine Lagerregel lesen darf. */
export function storageRuleAnswers(answers: { markets?: unknown; country?: unknown; details?: unknown } | null | undefined): StorageRuleAnswers {
  const d = answers?.details;
  const dd = (d && typeof d === 'object' && !Array.isArray(d) ? d : {}) as Record<string, unknown>;
  const unfiltered = marketPhases({ ...answers, details: { ...dd, checkScope: undefined } });
  const est = list(dd.establishment);
  return {
    offering: list(dd.offering),
    customers: typeof dd.customers === 'string' ? dd.customers : '',
    channels: list(dd.channels),
    products: list(dd.eprProducts),
    packaging: list(dd.packaging),
    // "Nicht sicher" und "nicht gefragt" sind unbekannt; "noch keiner" ist eine Antwort.
    establishment: est.length && !est.includes('not-sure') ? est.filter((x) => /^[A-Za-z]{2}$/.test(x)).map((x) => x.toUpperCase()) : null,
    currentMarkets: unfiltered.current,
    plannedMarkets: unfiltered.planned,
    inputs: (dd.ruleInputs && typeof dd.ruleInputs === 'object' && !Array.isArray(dd.ruleInputs) ? dd.ruleInputs : {}) as Record<string, string>,
  };
}

/** Die Zusatzfragen der Lagerregeln fuer die genannten Lagerlaender. Der
 *  Wizard stellt sie im Lagerschritt; im Betrieb nur fuer freigegebene Regeln. */
export function storageQuestionsFor(
  answers: { markets?: unknown; country?: unknown; details?: unknown } | null | undefined,
  rules: StorageRule[] = STORAGE_RULES,
  opts: { includeDrafts?: boolean } = {},
): StorageQuestion[] {
  const storage = storageOf(answers?.details);
  const locations = (['current', 'planned'] as const).flatMap((phase) => storage[phase].countries.map((country) => ({ country, phase })));
  return storageQuestions(rules, locations, storageRuleAnswers(answers), opts);
}

/** Wizard v1a (D1, Nutzer-Entscheid 24.10.2026): die neuen Antworten als
 *  Fakten. "Nein" nur, wo eine Antwort es ausdruecklich sagt — eine nicht
 *  angeklickte Karte heisst nie "nein". Offene Fragen (packaging_role,
 *  establishment …) bleiben offen; ob eine Antwort sie erledigt, ist eine
 *  fachliche Pruefung je Markt. Situation, Lager und Verpackungs-Taetigkeit
 *  setzen deshalb heute keinen Fakt. */
function factsFromDetails(details: unknown, markets: string[]): Facts {
  const facts: Facts = {};
  if (!details || typeof details !== 'object' || Array.isArray(details)) return facts;
  const d = details as Record<string, unknown>;

  // Angebot (S04): "Physical products" ist ein Ja. Nur Digital und/oder
  // Services — ohne "Still deciding" oder "Not sure" — ist ein Nein.
  const offering = list(d.offering);
  if (offering.includes('physical')) facts.physical_goods = true;
  else if (offering.length > 0 && offering.every((o) => o === 'digital' || o === 'services')) facts.physical_goods = false;

  // Kundschaft (S05) und Vertriebsweg (S06), Runde 1 (14.11.2026). Sie
  // loesen die Operations-Karte ab und setzen dieselben Fakten wie sie —
  // nur ein Ja. "Businesses" heisst nicht "keine Verbraucher" als Fakt, und
  // ein nicht gewaehlter Vertriebsweg heisst nie "nicht online".
  if (d.customers === 'consumers' || d.customers === 'both') facts.consumer_sales = true;
  if (d.customers === 'businesses' || d.customers === 'both') facts.business_sales = true;
  const channels = list(d.channels);
  if (channels.includes('own-site') || channels.includes('marketplaces')) facts.online_sales = true;
  // Marktplatz (Beta-Feedback 11.12.2026): Betreiber und Verkaeufer sind
  // zweierlei. "Operating" ist das Ja. Ein Nein ist es nur, wenn der
  // Vertriebsweg abschliessend beantwortet ist — ohne "Still deciding" und
  // "Not sure" — und "Operating" nicht dabei ist. Wer auf Marktplaetzen
  // verkauft, betreibt damit keinen.
  if (channels.includes('operating')) facts.marketplace_operator = true;
  else if (channels.length > 0 && !channels.includes('deciding') && !channels.includes('not-sure')) facts.marketplace_operator = false;

  // EPR 1/2 (E01 + E02): nur angeklickte Karten zaehlen. Wer keine
  // Batterie-Karte waehlt, hat nicht "keine Batterien" gesagt.
  const epr = list(d.eprProducts);
  if (epr.includes('electronics')) facts.electronics = true;
  if (epr.includes('batteries-inside') || epr.includes('batteries-separate')) facts.batteries = true;
  // Das ausdrueckliche Nein je Kategorie (Vorgabe der Mitgruenderin,
  // 06.12.2026). Ein Ja derselben Kategorie geht vor — der Wizard laesst
  // beides zusammen nicht zu. "Other physical products" bleibt kein Nein.
  if (epr.includes('no-electronics') && facts.electronics !== true) facts.electronics = false;
  if (epr.includes('no-batteries') && facts.batteries !== true) facts.batteries = false;
  if (epr.some((e) => e !== 'not-sure' && e !== 'no-electronics' && e !== 'no-batteries')) facts.physical_goods = true;

  // Sitz (S03): Die Engine bewertet eine Pflicht ueber alle Zielmaerkte
  // zusammen ("DE · NL"). Wahr deshalb nur, wenn der Sitz JEDEN Zielmarkt
  // abdeckt — sonst stuende z. B. die Registrierung in NL als bestaetigt da.
  // Falsch, wenn der Sitz in keinem Zielmarkt liegt oder noch keiner
  // besteht. Teilweise Ueberdeckung bleibt unbekannt.
  const est = list(d.establishment).map((x) => x.toUpperCase());
  const targets = [...new Set(markets.map((m) => m.toUpperCase()))];
  if (!est.includes('NOT-SURE') && est.length > 0 && targets.length > 0) {
    const countries = est.filter((x) => x !== 'NOT-YET');
    if (targets.every((m) => countries.includes(m))) facts.established_in_market = true;
    else if (!targets.some((m) => countries.includes(m))) facts.established_in_market = false;
  }
  return facts;
}
