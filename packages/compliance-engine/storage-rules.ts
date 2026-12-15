// ─── Lagerregeln (Folgeauftrag Lagerung v1.3, 22.11.2026) ─────────────────────
// Eine Lagerregel ist ein DATENSATZ, kein Code: was Lagerung in einem Land an
// Pruefung ausloest, unter welchen Bedingungen, mit welchen Ausnahmen und auf
// welcher amtlichen Quelle das beruht. Vorgaben der Mitgruenderinnen:
//
//  - Ein Land je Regel. Das Format gilt fuer jedes Land, Deutschland ist nur
//    das erste Kontrollland.
//  - Belege ausschliesslich aus offiziellen staatlichen Quellen (auch EU).
//  - Nur FREIGEGEBENE Regeln wirken. Ein Entwurf darf die Risk Map nicht
//    beeinflussen, auch wenn er im selben Format im Register steht.
//  - Ohne freigegebene Regel gibt es keinen lagerbezogenen Check.
//
// Was die Engine aus einer freigegebenen Regel macht, steht in
// `evaluateStorageRule` und NICHT in der Regel — kein Regelentwurf kann die
// Schwelle zu "applies" verschieben:
//
//   Ausloeser trifft nicht zu ............ kein Check
//   Ausnahme greift ...................... ihre Wirkung (kein Check / Open / Likely)
//   entscheidende Angabe fehlt ........... Open, die fehlende Angabe wird genannt
//   Standort benannt, nicht bestaetigt ... Likely, offene Bestaetigung genannt
//   Lagerung geplant ..................... Likely, gekennzeichnet als geplant, ohne Frist
//   Lagerung aktiv + bestaetigt .......... Applies, WENN die Regel `applies_when`
//                                          fuehrt und alles zutrifft — sonst Likely
//
// Der Standort allein begruendet nie eine Pflicht: ohne `applies_when` bleibt
// auch bestaetigte aktive Lagerung "likely".
//
// `review.reviewer` traegt eine eindeutige Pruefer-ID, keinen Namen; der Name
// wird intern festgehalten (Festlegung der Mitgruenderin, 23.11.2026).
//
// ERWEITERUNG 29.11.2026 (Vorschlag der Mitgruenderin zur ersten deutschen Regel):
//  - Wortlaut je Ergebnis (`result.texts_en`): geplant, nicht bestaetigt,
//    applies. Ein offenes Ergebnis traegt den Satz seiner Ursache: den der
//    Ausnahme oder den der fehlenden Angabe (`open_text_en`).
//  - Eine Ausnahme kann eine EIGENE Quelle tragen (`source`), nicht nur eine
//    abweichende Fundstelle. Bestimmt sie das Ergebnis, steht ihre Quelle da.
//  - Eine Zusatzfrage kann an Bedingungen haengen (`ask_when`), damit sie nur
//    gestellt wird, wo sie etwas entscheidet.
//  - `storageQuestions` sagt dem Wizard, welche Zusatzfragen fuer die
//    genannten Lagerlaender zu stellen sind.
//
// DAS REGISTER FUEHRT KEINE FREIGEGEBENE REGEL. Die erste deutsche Regel
// steht als ENTWURF darin: Sie wirkt nicht auf die Risk Map und stellt keine
// Frage im Wizard. Freigeben kann sie nur die benannte pruefende Person
// (`review`); `validateStorageRule` verlangt dann Quelle, Link, Fundstelle,
// Stand, Pruefer-ID und Datum.

import { EU27 } from './eu.js';

/** Was eine Bedingung abfragen kann — nur, was der Wizard erhebt, plus
 *  Zusatzangaben, die eine Regel selbst verlangt (`input:<key>`). */
export type ConditionFact =
  | 'offering'                 // physical | digital | services
  | 'customers'                // consumers | businesses | both
  | 'channels'                 // own-site | marketplaces | …
  | 'products'                 // electronics | batteries-inside | batteries-separate
  | 'packaging'                // Taetigkeiten laut Wizard, none
  | 'established_in_jurisdiction'   // yes | no
  | 'established_in_eu'        // yes | no — aus dem Sitzland, das der Wizard ohnehin erhebt
  | 'sells_in_jurisdiction'    // current | planned | no
  | `input:${string}`;         // Zusatzangabe aus `required_inputs`

export interface Condition {
  fact: ConditionFact;
  /** `is`: genau dieser Wert · `includes`: die Antwortliste enthaelt ihn ·
   *  `in`: einer dieser Werte. Genau eines davon. */
  is?: string;
  includes?: string;
  in?: string[];
}

/** Eine Angabe, die die Regel braucht und die der Wizard nicht allgemein
 *  erhebt (z. B. die Art der Lagerung). Sie wird nur gestellt, wenn die Regel
 *  fuer einen benannten Lagerort ueberhaupt in Betracht kommt — keine
 *  allgemeine Zusatzfrage. Fehlt die Antwort, ist das Ergebnis "open" und
 *  nennt genau diese Angabe. */
export interface RequiredInput {
  key: string;
  question_en: string;
  options: Array<{ value: string; label_en: string }>;
  /** Nur fragen, wenn ALLE zutreffen (z. B. nur bei Marktplatzverkaeufen).
   *  Fehlt das Feld, gilt die Frage fuer jeden Lagerort der Regel. */
  ask_when?: Condition[];
  /** Der Satz des offenen Checks, wenn genau diese Angabe fehlt. Ohne ihn
   *  steht der allgemeine Erklaerungstext da. */
  open_text_en?: string;
  /** Dieselbe Frage in mehreren Regeln (z. B. Grossbritannien oder
   *  Nordirland): Die Antwort liegt dann unter `shared.<name>` statt unter
   *  `<regel-id>.<key>`, und der Wizard stellt sie nur einmal. Frage und
   *  Optionen muessen in allen Regeln gleich lauten. */
  shared_as?: string;
}

/** Der Schluessel einer Zusatzangabe in `details.ruleInputs`. */
export function storageInputId(rule: StorageRule, key: string): string {
  const shared = rule.required_inputs?.find((i) => i.key === key)?.shared_as;
  return shared ? `shared.${shared}` : `${rule.id}.${key}`;
}

/** Eine amtliche Quelle: Behoerde, Titel, direkter Link, Fundstelle, Stand. */
export interface RuleSource {
  authority: string;
  title: string;
  url: string;
  provision: string;
  /** Gesetzestext oder amtliche Erlaeuterung — letztere wird so gekennzeichnet. */
  kind: 'statute' | 'official_guidance';
  /** Veroeffentlichungs- oder Versionsstand der Quelle. */
  legal_status_as_of: string;
  /** Die Ausgabe, wenn die Quelle nach Ausgaben statt nach Tagesstand zitiert
   *  wird (z. B. "2024" beim Umsatzsteuer-Handbuch). Ersetzt dann den Tagesstand. */
  edition?: string;
  /** Wann die Fundstelle zuletzt an der Quelle selbst nachgelesen wurde. */
  last_checked: string;
  /** Wofuer die Quelle steht und was an ihr noch offen ist. Intern, nie in der Risk Map. */
  note?: string;
}

/** Eine Ausnahme, die das ERGEBNIS aendert — nicht nur ein Satz im
 *  Erklaerungstext. `when` nutzt dieselben Bedingungen wie der Ausloeser. */
export interface RuleException {
  id: string;
  when: Condition[];
  /** `no_check`: die Regel erzeugt keinen Check · `open`: der Check bleibt
   *  offen · `likely`: hoechstens "likely", nie "applies" · `note`: aendert
   *  das Ergebnis NICHT, haengt nur einen Hinweis mit eigener Quelle an
   *  jedes Ergebnis der Regel. */
  effect: 'no_check' | 'open' | 'likely' | 'note';
  text_en: string;
  /** Die Fundstelle der Ausnahme, wenn sie von der der Regel abweicht. */
  provision?: string;
  /** Eine eigene Quelle der Ausnahme. Bestimmt die Ausnahme das Ergebnis,
   *  steht diese Quelle am Check, nicht die der Regel. */
  source?: RuleSource;
}

export interface StorageRule {
  id: string;
  version: number;
  /** Ein Land je Regel (ISO-Code, UK statt GB). */
  jurisdiction: string;
  applies_to: {
    phases: Array<'current' | 'planned'>;
    /** Der Ausloeser: ALLE muessen zutreffen. */
    conditions: Condition[];
  };
  required_inputs?: RequiredInput[];
  exceptions?: RuleException[];
  /** Nur damit kann aktive, bestaetigte Lagerung "applies" werden: ALLE
   *  muessen zutreffen. Fehlt das Feld, ist "likely" die Obergrenze. */
  applies_when?: Condition[];
  result: {
    /** Servicebereich (Wizard-Slug), unter dem der Check erscheint. */
    area: string;
    title_en: string;
    /** Der allgemeine Satz; er steht, wo `texts_en` keinen eigenen fuehrt. */
    explanation_en: string;
    /** Wortlaut je Ergebnis. `unconfirmed`: Standort genannt, nicht bestaetigt.
     *  `planned`: bestaetigter Plan. `applies`: aktiv, bestaetigt, alles erfuellt. */
    texts_en?: { planned?: string; unconfirmed?: string; applies?: string };
    priority: 'critical' | 'high' | 'medium' | 'low';
  };
  source: RuleSource;
  review: {
    status: 'draft' | 'reviewed' | 'released';
    reviewer?: string;
    reviewed_on?: string;
  };
}

/** Erste deutsche Regel — ENTWURF, nicht freigegeben, wirkt nicht.
 *
 *  Inhalt und englischer Wortlaut: Vorschlag der Mitgruenderin vom 29.11.2026.
 *  Fachlich freigeben kann ihn nur sie, mit Pruefer-ID und Datum. Bis dahin
 *  bleibt `review.status` 'draft'.
 *
 *  OFFEN AN DEN QUELLEN: Beide Seiten waren aus der Entwicklungsumgebung nicht
 *  abrufbar. Titel, direkter Link und `last_checked` sind deshalb leer und
 *  nicht aus dem Gedaechtnis ergaenzt; Behoerde, Fundstelle und Stand stehen
 *  so da, wie die Mitgruenderin sie genannt hat. Vor der Freigabe muss jemand
 *  beide Fundstellen an der Quelle nachlesen und die Felder fuellen.
 *
 *  Nicht von der Mitgruenderin: `title_en`, `priority` und die Bezeichnungen
 *  der Antwortoptionen stammen aus der Umsetzung und stehen mit zur Freigabe. */
export const DE_VAT_LOCAL_STOCK: StorageRule = {
  id: 'de-vat-local-stock-consumers',
  version: 1,
  jurisdiction: 'DE',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_eu', is: 'no' },
      { fact: 'offering', includes: 'physical' },
      { fact: 'customers', in: ['consumers', 'both'] },
      { fact: 'sells_in_jurisdiction', in: ['current', 'planned'] },
    ],
  },
  required_inputs: [
    {
      key: 'ships_from_local_stock',
      // Fassung 3 (Mitgruenderin 29.11.2026): eindeutige Antworten statt "Yes",
      // damit "applies" nur bei bereits laufendem Versand entsteht.
      question_en: 'Do you ship orders to consumers in Germany from stock held in Germany?',
      options: [
        { value: 'already', label_en: 'Yes, we already do' },
        { value: 'planned', label_en: 'Not yet, but we plan to' },
        { value: 'no', label_en: 'No, and we don’t plan to' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Confirm whether orders for customers in Germany will ship from stock in Germany.',
    },
  ],
  exceptions: [
    // Ein eindeutiges Nein zum Versand aus deutschem Bestand: diese Regel greift nicht.
    { id: 'no-local-shipping', when: [{ fact: 'input:ships_from_local_stock', is: 'no' }], effect: 'no_check', text_en: 'Orders for customers in Germany do not ship from stock in Germany.' },
    // "Nicht sicher" ist keine Antwort: der Check bleibt offen.
    { id: 'shipping-route-unknown', when: [{ fact: 'input:ships_from_local_stock', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether orders for customers in Germany will ship from stock in Germany.' },
    // Marktplatz (Fassung 2, Mitgruenderin 29.11.2026): Er unterdrueckt den
    // Lagerhinweis nicht und setzt ihn nicht pauschal auf offen. Offen bleiben
    // kann daneben, wer die Umsatzsteuer auf den Verkauf abfuehrt — das ist
    // ein Hinweis mit eigener Quelle, kein anderes Ergebnis.
    {
      id: 'marketplace',
      when: [{ fact: 'channels', includes: 'marketplaces' }],
      effect: 'note',
      text_en: 'For marketplace orders, check separately who is responsible for VAT on the sale.',
      source: {
        authority: 'Bundesministerium der Finanzen',
        title: 'Umsatzsteuer-Handbuch 2024',
        url: 'https://amtliche-handbuecher.bundesfinanzministerium.de/usth/2024/A-Umsatzsteuergesetz/I-Steuergegenstand-und-Geltungsbereich/Paragraf-3/inhalt.html',
        provision: 'Abschnitt 3.18 Abs. 2, Beispiel 2',
        kind: 'official_guidance',
        // Zitiert wird die Ausgabe 2024, kein Tagesstand (Mitgruenderin 29.11.2026).
        legal_status_as_of: '',
        edition: '2024',
        last_checked: '2026-11-28',
        note: 'Fuer den Marktplatz-Hinweis. Link und Pruefdatum von der Mitgruenderin (an der Quelle gelesen am 28.11.2026); aus der Session selbst nicht abrufbar.',
      },
    },
  ],
  applies_when: [
    { fact: 'sells_in_jurisdiction', is: 'current' },
    { fact: 'input:ships_from_local_stock', is: 'already' },
  ],
  result: {
    area: 'tax-vat',
    title_en: 'German VAT registration when shipping from stock in Germany',
    // Ein gemeinsamer Satz fuer eigenes Lager, FBA und andere Fulfillment-
    // Lager (Mitgruenderin 29.11.2026). "Applies" meint den Pruefbedarf,
    // keine festgestellte Steuer- oder Registrierungspflicht.
    explanation_en: 'Check your German VAT registration requirements when shipping from stock in Germany to customers in Germany.',
    priority: 'medium',
  },
  source: {
    authority: 'ServicePortal Berlin',
    title: 'Umsatzsteuer – Registrierung von Unternehmern (z. B. Online-Händler) mit Sitz im Drittland',
    url: 'https://service.berlin.de/dienstleistung/328260/',
    provision: 'Abschnitt „Voraussetzungen“, Verkauf aus einem deutschen Warenlager an Käufer in Deutschland',
    kind: 'official_guidance',
    legal_status_as_of: '2026-11-28',
    last_checked: '2026-11-28',
    note: 'Die Seite belegt den Fall, nicht die Zustaendigkeit Berlins fuer US-Unternehmen. Titel, Link und Pruefdatum von der Mitgruenderin (an der Quelle gelesen am 28.11.2026); aus der Session selbst nicht abrufbar.',
  },
  // Freigabe von Fassung 3 fuer Beta durch die Mitgruenderin, ausdruecklich
  // erteilt am 28.11.2026 (Pacific Time). REV-001 ist ihre Prueferkennung;
  // der Name wird intern festgehalten.
  review: { status: 'released', reviewer: 'REV-001', reviewed_on: '2026-11-28' },
};

// ─── ENTWUERFE zum Beta-Feedback vom 11.12.2026, dritte Fassung (13.12.2026) ──
// Lager und Zoll: UK-Lagerpruefung (Direktverkauf und Marktplatz getrennt),
// EORI, Warentarifnummer, Ausfuhr und Transit sowie Intrastat als eigene
// Zeilen je Land. ALLE NEUN SIND ENTWUERFE: Sie wirken weder auf der Risk Map
// noch im Wizard, bis die pruefende Person sie mit Kennung und Datum freigibt.
// Wortlaut, Ausloeser, offene Frage und Fundstelle stehen zur Pruefung in
// docs/wizard/lager-und-zoll-regelentwuerfe-fassung-3-2026-12-13.md.
//
// Die dritte Fassung folgt der Rueckmeldung der Mitgruenderin vom 13.12.2026:
//   * EORI: vier Rollen je Warenweg (selbst, direkte Vertretung, indirekte
//     Vertretung, Eigenimport eines anderen). Nur der Eigenimport eines
//     anderen laesst die Zeile entfallen. Indirekte Vertretung bleibt offen.
//     Eine vorhandene, passende EORI erzeugt keinen Registrierungsbedarf.
//   * Nordirland: bei EORI, Warennummer und beiden Umsatzsteuer-Zeilen
//     "noch nicht geprueft" statt der Logik fuer Grossbritannien.
//   * Warennummer: "vorhanden" heisst fuer diesen Markt und diese Anmeldung.
//   * Intrastat: Schwellen je Richtung und Kalenderjahr; eine offene Richtung
//     verdeckt die geklaerte nicht; wer auskunftspflichtig ist, bleibt offen.
//   * Ausfuhr und Transit: eigene Pruefungen. "Keine Einfuhr" schliesst nur
//     die Einfuhr-Zeile.
//   * UK-Umsatzsteuer: Antrag auf Befreiung bei ausschliesslich
//     nullbesteuerten Waren als Moeglichkeit; Geschaeftskunden mit
//     UK-USt-Nummer am Marktplatz getrennt; Einfuhrabgaben werden nicht aus
//     Lagerort oder Vertriebsweg zugeordnet.
//
// Gemeinsam: Keine der Zoll-Regeln fuehrt `applies_when`. Lagerung allein
// begruendet nie eine Pflicht; "likely" ist die Obergrenze, und ein Plan
// traegt keine Frist. Antwortoptionen und Wortlaut stammen aus der Umsetzung
// und sind ein Vorschlag, keine fachliche Aussage.

/** Wie die Ware in den Bestand kommt — der Warenweg, vor jeder Zollfrage. */
const routeOptions = (inside: string, outside: string): RequiredInput['options'] => [
  { value: 'imported', label_en: `They are brought in from ${outside}` },
  { value: 'domestic', label_en: `They are bought ${inside}; nothing crosses the border` },
  { value: 'both', label_en: 'Both' },
  { value: 'not_sure', label_en: 'Not sure' },
];
const ROUTE_CROSSES: Condition = { fact: 'input:goods_route', in: ['imported', 'both'] };

/** Die Rolle bei der Zollanmeldung: vier Faelle je Warenweg (Rueckmeldung vom
 *  13.12.2026). Direkte Vertretung = im Namen und fuer Rechnung des
 *  Unternehmens; indirekte = im eigenen Namen des Vertreters, fuer Rechnung
 *  des Unternehmens (Zollkodex Art. 18). */
const DECLARANT_OPTIONS: RequiredInput['options'] = [
  { value: 'own_name', label_en: 'We lodge it ourselves' },
  { value: 'direct', label_en: 'A representative lodges it in our name and on our behalf (direct representation)' },
  { value: 'indirect', label_en: 'A representative lodges it in their own name, but on our behalf (indirect representation)' },
  { value: 'other_importer', label_en: 'Someone else imports in their own name and for their own account; we buy the goods after import' },
  { value: 'provider_unclear', label_en: 'A provider handles it; we don’t know in whose name' },
  { value: 'not_sure', label_en: 'Not sure' },
];
const YES_NO: RequiredInput['options'] = [
  { value: 'yes', label_en: 'Yes' },
  { value: 'no', label_en: 'No' },
  { value: 'not_sure', label_en: 'Not sure' },
];
const classifiedOptions = (tariff: string): RequiredInput['options'] => [
  { value: 'yes', label_en: `Yes, for every product, in the ${tariff}` },
  { value: 'partly', label_en: 'For some of them, only a general HS code, or only from another market’s tariff' },
  { value: 'no', label_en: 'Not yet' },
  { value: 'not_sure', label_en: 'Not sure' },
];
/** Vertriebswege ohne Marktplatz: eigener Shop, Direktvertrieb, Laeden. */
const DIRECT_CHANNELS = ['own-site', 'direct', 'stores'];

/** Grossbritannien oder Nordirland — eine Frage fuer alle UK-Regeln
 *  (`shared_as`), damit der Wizard sie nur einmal stellt. */
const UK_STOCK_PART: RequiredInput = {
  key: 'stock_part',
  shared_as: 'uk-stock-part',
  question_en: 'Where in the UK is, or will be, your stock?',
  options: [
    { value: 'gb', label_en: 'Great Britain (England, Scotland or Wales)' },
    { value: 'ni', label_en: 'Northern Ireland' },
    { value: 'both', label_en: 'Both' },
    { value: 'not_sure', label_en: 'Not sure' },
  ],
  open_text_en: 'Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply.',
};
const IN_GB: Condition = { fact: 'input:stock_part', in: ['gb', 'both'] };
const partExceptions = (topic: string): RuleException[] => [
  { id: 'part-unknown', when: [{ fact: 'input:stock_part', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether your UK stock is in Great Britain or in Northern Ireland. Different rules apply.' },
  { id: 'northern-ireland-only', when: [{ fact: 'input:stock_part', is: 'ni' }], effect: 'open', text_en: `Your stock is in Northern Ireland. Different rules apply there for ${topic}. We have not assessed this yet.` },
];
const NI_TOO = (topic: string): RuleException => (
  { id: 'northern-ireland-too', when: [{ fact: 'input:stock_part', is: 'both' }], effect: 'note', text_en: `Your stock in Northern Ireland follows different rules for ${topic}, which we have not assessed yet. What follows covers Great Britain.` }
);
const UK_GOODS_ROUTE: RequiredInput = {
  key: 'goods_route',
  shared_as: 'uk-goods-route',
  question_en: 'How do the goods reach your stock in Great Britain?',
  options: routeOptions('inside Great Britain', 'outside Great Britain'),
  ask_when: [IN_GB],
  open_text_en: 'Confirm how the goods reach your stock in Great Britain.',
};
const DE_GOODS_ROUTE: RequiredInput = {
  key: 'goods_route',
  shared_as: 'de-goods-route',
  question_en: 'How do the goods reach your stock in Germany?',
  options: routeOptions('inside the EU', 'outside the EU'),
  open_text_en: 'Confirm how the goods reach your stock in Germany.',
};

const HMRC_MARKETPLACES: RuleSource = {
  authority: 'HM Revenue & Customs',
  title: 'VAT and overseas goods sold to customers in the UK using online marketplaces',
  url: 'https://www.gov.uk/guidance/vat-and-overseas-goods-sold-to-customers-in-the-uk-using-online-marketplaces',
  provision: 'Section “Goods that are in the UK at the point of sale”',
  kind: 'official_guidance',
  legal_status_as_of: '2022-05-13',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 13.05.2022).',
};
const HMRC_REPRESENTATION: RuleSource = {
  authority: 'HM Revenue & Customs',
  title: 'Check what you need to consider before getting someone to deal with customs for you',
  url: 'https://www.gov.uk/guidance/check-what-you-need-to-consider-before-getting-someone-to-deal-with-customs-for-you',
  provision: 'Sections “Get someone to act directly” and “Get someone to act indirectly”',
  kind: 'official_guidance',
  legal_status_as_of: '2024-08-21',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 21.08.2024). Dort: "If you’re not established in the UK and import goods into Great Britain you can only ask someone to act indirectly on your behalf."',
};
const HMRC_EORI_WHO: RuleSource = {
  authority: 'HM Revenue & Customs',
  title: 'Who should register for an EORI number',
  url: 'https://www.gov.uk/guidance/economic-operators-registration-and-identification-eori/who-should-register-for-an-eori-number',
  provision: 'Whole page; closing paragraphs on businesses not eligible to register',
  kind: 'official_guidance',
  legal_status_as_of: '',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026; die Seite nennt kein Datum, der Stand ist deshalb leer. Dort: Wer nicht im UK niedergelassen ist, kann sich nur fuer bestimmte Zwecke registrieren (u. a. Transit, voruebergehende Verwendung); sonst "you can continue to move goods providing you use an indirect representative". Das steht in Spannung zur Seite "Get an EORI number" — offener Punkt fuer die Pruefung.',
};

const HMRC_FINDING_CODES: RuleSource = {
  authority: 'HM Revenue & Customs',
  title: 'Finding commodity codes for imports into or exports out of the UK',
  url: 'https://www.gov.uk/guidance/finding-commodity-codes-for-imports-or-exports',
  provision: 'Section “Commodity code in other countries”',
  kind: 'official_guidance',
  legal_status_as_of: '2022-08-22',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 22.08.2022). Dort: "only the first 6 digits are used worldwide and product specific decisions are particular to each country."',
};
const HMRC_EXPORT_DECLARATION: RuleSource = {
  authority: 'HM Revenue & Customs',
  title: 'Making a full export declaration',
  url: 'https://www.gov.uk/guidance/making-a-full-export-declaration',
  provision: 'Section “When to submit”',
  kind: 'official_guidance',
  legal_status_as_of: '2025-05-13',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 13.05.2025). Dort: "You or your representative must submit an export declaration and get clearance from customs before the goods are allowed to leave the UK."',
};
const HMRC_TRANSIT_OUT: RuleSource = {
  authority: 'HM Revenue & Customs',
  title: 'Preparing to move your goods out of Great Britain using transit',
  url: 'https://www.gov.uk/guidance/preparing-to-move-your-goods-out-of-great-britain-using-transit',
  provision: 'Sections “Making an export declaration” and “Submitting your transit declaration”',
  kind: 'official_guidance',
  legal_status_as_of: '2023-04-17',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 17.04.2023). Dort: in den meisten Faellen vor der Versandanmeldung eine Ausfuhranmeldung; die Versandanmeldung nennt die EORI-Nummer des Anmeldenden.',
};

/** UK: Umsatzsteuer beim DIREKTVERKAUF aus Bestand in Grossbritannien.
 *  Entscheidend ist, wo die Ware zum Zeitpunkt des Verkaufs liegt. Quelle
 *  gelesen (11. und 13.12.2026): "If you are an overseas seller who owns goods
 *  of any value that are located in the UK at the point of sale you must
 *  register and account for VAT on any sales you make directly to customers in
 *  Great Britain or Northern Ireland." Dieselbe Seite: Wer nur nullbesteuerte
 *  Waren liefert, kann die Befreiung von der Registrierung BEANTRAGEN — das
 *  steht als Moeglichkeit im Text, nicht als automatische Befreiung.
 *  Nordirland: Die Seite nennt Nordirland im selben Satz; die Mitgruenderin
 *  will es getrennt behandelt sehen, deshalb "noch nicht geprueft". */
export const UK_VAT_LOCAL_STOCK: StorageRule = {
  id: 'uk-vat-local-stock',
  version: 3,
  jurisdiction: 'UK',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_jurisdiction', is: 'no' },
      { fact: 'offering', includes: 'physical' },
      { fact: 'sells_in_jurisdiction', in: ['current', 'planned'] },
      { fact: 'channels', in: DIRECT_CHANNELS },
    ],
  },
  required_inputs: [
    UK_STOCK_PART,
    {
      key: 'ships_from_local_stock',
      question_en: 'When a customer in the UK orders directly from you, are the goods already in Great Britain?',
      options: [
        { value: 'already', label_en: 'Yes, we already sell from stock there' },
        { value: 'planned', label_en: 'Not yet, but we plan to' },
        { value: 'no', label_en: 'No, and we don’t plan to' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      ask_when: [IN_GB],
      open_text_en: 'Confirm whether the goods you sell directly are in Great Britain at the point of sale.',
    },
  ],
  exceptions: [
    ...partExceptions('VAT'),
    { id: 'no-local-shipping', when: [{ fact: 'input:ships_from_local_stock', is: 'no' }], effect: 'no_check', text_en: 'The goods you sell directly to customers in the UK are not in Great Britain at the point of sale.' },
    { id: 'shipping-route-unknown', when: [{ fact: 'input:ships_from_local_stock', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether the goods you sell directly are in Great Britain at the point of sale.' },
    NI_TOO('VAT'),
    // Wer auch ueber einen Marktplatz verkauft, bekommt dafuer die eigene Zeile.
    { id: 'marketplace', when: [{ fact: 'channels', includes: 'marketplaces' }], effect: 'note', text_en: 'This covers your direct sales. Your marketplace sales follow different rules and are assessed separately.', source: HMRC_MARKETPLACES },
  ],
  applies_when: [
    { fact: 'sells_in_jurisdiction', is: 'current' },
    { fact: 'input:ships_from_local_stock', is: 'already' },
  ],
  result: {
    area: 'tax-vat',
    title_en: 'UK VAT registration for direct sales from stock in Great Britain',
    explanation_en: 'Check your UK VAT registration when you sell goods directly to customers and the goods are already in Great Britain at the point of sale. For sellers without a UK establishment, no turnover threshold applies. If everything you sell is zero-rated, you can apply to HMRC for exemption from registration; that is an application, not an automatic exemption.',
    texts_en: {
      planned: 'You plan to hold stock in Great Britain. Before the first direct sale from that stock, check whether you need to register for UK VAT. For sellers without a UK establishment, no turnover threshold applies. If everything you sell is zero-rated, you can apply to HMRC for exemption from registration; that is an application, not an automatic exemption.',
      unconfirmed: 'You named the UK as a storage location but have not confirmed it. If you sell directly from stock there, check your UK VAT registration requirements.',
    },
    priority: 'medium',
  },
  source: {
    authority: 'HM Revenue & Customs',
    title: 'VAT and overseas goods sold directly to customers in the UK',
    url: 'https://www.gov.uk/guidance/vat-and-overseas-goods-sold-directly-to-customers-in-the-uk',
    provision: 'Sections “Goods that are in the UK at the point of sale” and “Overseas sellers making supplies of zero-rated goods”',
    kind: 'official_guidance',
    legal_status_as_of: '2022-05-13',
    last_checked: '2026-12-13',
    note: 'An der Quelle gelesen am 11. und 13.12.2026 (Seitenstand 13.05.2022). Dazu VAT Notice 700/1, Abschnitt 9 (NETP, Stand 05.08.2026) und VAT Act 1994 Schedule 1A. Nordirland nennt die Seite im selben Satz wie Grossbritannien; es ist auf Wunsch der Pruefung getrennt und noch nicht bewertet.',
  },
  review: { status: 'draft' },
};

/** UK: Umsatzsteuer beim Verkauf UEBER EINEN MARKTPLATZ aus Bestand in
 *  Grossbritannien. Quelle gelesen am 13.12.2026: Der Marktplatz rechnet die
 *  Umsatzsteuer auf Verkaeufe eines nicht im UK ansaessigen Verkaeufers ab.
 *  Bei Geschaeftskunden, die ihre UK-USt-Nummer angeben, bleibt der Verkaeufer
 *  zustaendig und "must register for VAT if they are not already registered"
 *  — deshalb eine eigene Frage. Wer Einfuhrumsatzsteuer und Zoll schuldet,
 *  ordnet diese Zeile NICHT zu: das haengt daran, wer einfuehrt (eigene
 *  Zeilen). "likely" bleibt die Obergrenze. */
export const UK_VAT_MARKETPLACE_STOCK: StorageRule = {
  id: 'uk-vat-marketplace-stock',
  version: 2,
  jurisdiction: 'UK',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_jurisdiction', is: 'no' },
      { fact: 'offering', includes: 'physical' },
      { fact: 'sells_in_jurisdiction', in: ['current', 'planned'] },
      { fact: 'channels', includes: 'marketplaces' },
    ],
  },
  required_inputs: [
    UK_STOCK_PART,
    {
      key: 'marketplace_stock',
      question_en: 'When a customer in the UK orders through a marketplace, are the goods already in Great Britain?',
      options: [
        { value: 'already', label_en: 'Yes, they already are' },
        { value: 'planned', label_en: 'Not yet, but we plan to' },
        { value: 'no', label_en: 'No, and we don’t plan to' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      ask_when: [IN_GB],
      open_text_en: 'Confirm whether the goods you sell through a marketplace are in Great Britain at the point of sale.',
    },
    {
      key: 'b2b_vat_number',
      question_en: 'Do business customers who give their UK VAT registration number buy from you through the marketplace?',
      options: YES_NO,
      ask_when: [IN_GB, { fact: 'input:marketplace_stock', in: ['already', 'planned'] }, { fact: 'customers', in: ['businesses', 'both'] }],
      open_text_en: 'Confirm whether business customers who give their UK VAT registration number buy from you through the marketplace. For those sales the seller, not the marketplace, accounts for the VAT.',
    },
  ],
  exceptions: [
    ...partExceptions('VAT'),
    { id: 'no-marketplace-stock', when: [{ fact: 'input:marketplace_stock', is: 'no' }], effect: 'no_check', text_en: 'The goods you sell through a marketplace are not in Great Britain at the point of sale.' },
    { id: 'marketplace-stock-unknown', when: [{ fact: 'input:marketplace_stock', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether the goods you sell through a marketplace are in Great Britain at the point of sale.' },
    // Die Bedingung zum Kundenkreis steht vorn: Wer nur an Verbraucher
    // verkauft, wird nach Geschaeftskunden nicht gefragt.
    { id: 'b2b-unknown', when: [{ fact: 'customers', in: ['businesses', 'both'] }, { fact: 'input:b2b_vat_number', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether business customers who give their UK VAT registration number buy from you through the marketplace. For those sales the seller, not the marketplace, accounts for the VAT.' },
    { id: 'b2b-seller-accounts', when: [{ fact: 'customers', in: ['businesses', 'both'] }, { fact: 'input:b2b_vat_number', is: 'yes' }], effect: 'note', text_en: 'For sales to business customers who give their UK VAT registration number, you account for the VAT, not the marketplace. HMRC guidance says the seller must register for VAT for these sales if not already registered.' },
    NI_TOO('VAT'),
  ],
  result: {
    area: 'tax-vat',
    title_en: 'UK VAT for marketplace sales from stock in Great Britain',
    explanation_en: 'For goods in Great Britain at the point of sale, the marketplace accounts for the VAT on sales to consumers by a seller without a UK establishment. Check whether you need to register for UK VAT; a seller who only makes these zero-rated supplies to the marketplace can register or apply to HMRC for exemption from registration. Who owes import VAT and customs duty when the goods first enter Great Britain depends on who imports them and is assessed separately.',
    texts_en: {
      planned: 'You plan to sell through a marketplace from stock in Great Britain. The marketplace accounts for the VAT on those sales to consumers. Before you start, check whether you need to register for UK VAT. Who owes import VAT and customs duty depends on who imports the goods and is assessed separately.',
      unconfirmed: 'You named the UK as a storage location but have not confirmed it. If you sell through a marketplace from stock there, check who accounts for the VAT and whether you need to register.',
    },
    priority: 'medium',
  },
  source: { ...HMRC_MARKETPLACES, provision: 'Sections “Goods that are in the UK at the point of sale” and “Goods sold to UK VAT-registered businesses”' },
  review: { status: 'draft' },
};

/** UK: EORI mit GB-Praefix bei der Einfuhr nach Grossbritannien. Reihenfolge:
 *  Landesteil, Warenweg, vorhandene EORI, Rolle bei der Zollanmeldung.
 *
 *  BEFUND AN DER QUELLE (13.12.2026), der das Ergebnis praegt: HMRC schreibt,
 *  ein nicht im UK niedergelassenes Unternehmen koenne fuer die Einfuhr nach
 *  Grossbritannien nur einen INDIREKTEN Vertreter beauftragen, und wer sich
 *  nicht registrieren kann, handle ueber einen indirekten Vertreter mit
 *  eigener EORI weiter. Die Regel gilt nur fuer Unternehmen ohne Sitz im UK.
 *  Deshalb leitet sie in keinem Fall "eigene EORI noetig" ab: jede Rolle
 *  ausser dem Eigenimport eines anderen bleibt OFFEN und nennt, was zu
 *  klaeren ist. Ob das so gewollt ist, entscheidet die Pruefung. */
export const UK_EORI_STOCK: StorageRule = {
  id: 'uk-eori-stock',
  version: 6,
  jurisdiction: 'UK',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_jurisdiction', is: 'no' },
      { fact: 'offering', includes: 'physical' },
    ],
  },
  required_inputs: [
    UK_STOCK_PART,
    UK_GOODS_ROUTE,
    {
      key: 'has_eori',
      question_en: 'Do you already have an EORI number that starts with GB?',
      options: YES_NO,
      ask_when: [IN_GB, ROUTE_CROSSES],
      open_text_en: 'Confirm whether you already have an EORI number that starts with GB.',
    },
    {
      key: 'declarant',
      question_en: 'Who lodges the customs declaration when the goods enter Great Britain?',
      options: DECLARANT_OPTIONS,
      // Auch mit vorhandener EORI: Die Nummer erledigt die Frage nach einer
      // neuen Registrierung, nicht die, wer anmelden darf (Fassung 4).
      ask_when: [IN_GB, ROUTE_CROSSES, { fact: 'input:has_eori', in: ['yes', 'no', 'not_sure'] }],
      open_text_en: 'Confirm who lodges the customs declaration when the goods enter Great Britain, and in whose name.',
    },
  ],
  exceptions: [
    ...partExceptions('EORI numbers (an EORI number starting with XI, or one from an EU country)'),
    { id: 'no-import', when: [{ fact: 'input:goods_route', is: 'domestic' }], effect: 'no_check', text_en: 'The goods for your stock are bought inside Great Britain; nothing is imported on this route. Exports and transit are assessed separately.' },
    { id: 'route-unknown', when: [{ fact: 'input:goods_route', is: 'not_sure' }], effect: 'open', text_en: 'Confirm how the goods reach your stock in Great Britain.' },
    // Zuerst die Regel mit der EORI-Frage: so wird erst nach der Nummer,
    // dann nach der Rolle gefragt.
    { id: 'has-eori-who-declares', when: [{ fact: 'input:has_eori', is: 'yes' }, { fact: 'input:declarant', in: ['own_name', 'direct', 'indirect', 'provider_unclear', 'not_sure'] }], effect: 'open', text_en: 'According to your answer, you already have an EORI number that starts with GB, so a new registration is not in question. What stays open is who may lodge the declaration: where a business that is not established in the UK appoints a representative for imports into Great Britain, HMRC guidance provides only for indirect representation. Confirm with your customs provider who lodges the declaration, in whose name and under which procedure.', source: HMRC_REPRESENTATION },
    { id: 'other-importer', when: [{ fact: 'input:declarant', is: 'other_importer' }], effect: 'no_check', text_en: 'Someone else imports the goods in their own name and for their own account; you buy them after import. This import check does not apply to this goods route. Other goods routes, exports and transit are assessed separately.' },
    // Fassung 8 (Vorgabe der Pruefung, 14.12.2026): Die Quelle belegt die
    // Registrierung, nicht die Anmeldeberechtigung. Der Satz trennt beides
    // und sagt, wofuer die Quelle steht.
    { id: 'self', when: [{ fact: 'input:declarant', is: 'own_name' }], effect: 'open', text_en: 'You said you lodge the declaration yourself. Whether your business is entitled to do that under this specific customs procedure is not settled; that stays open until you have confirmed it. Separately, the linked HMRC page describes who can register for an EORI number that starts with GB. It does not say who may lodge a declaration.', source: HMRC_EORI_WHO },
    { id: 'direct', when: [{ fact: 'input:declarant', is: 'direct' }], effect: 'open', text_en: 'You said a representative lodges the declaration in your name. That does not match HMRC guidance on appointing a representative: a business that is not established in the UK and imports goods into Great Britain can only ask someone to act indirectly on its behalf. Confirm with your customs provider how they actually act and under which procedure.', source: HMRC_REPRESENTATION },
    { id: 'indirect', when: [{ fact: 'input:declarant', is: 'indirect' }], effect: 'open', text_en: 'A representative declares in their own name on your behalf. That alone neither requires nor rules out an EORI number of your own: HMRC guidance says a business that cannot register can keep moving goods through an indirect representative who has their own number. Confirm with your representative which customs procedure is used and whether it calls for your own number.', source: HMRC_EORI_WHO },
    { id: 'provider-unclear', when: [{ fact: 'input:declarant', in: ['provider_unclear', 'not_sure'] }], effect: 'open', text_en: 'A provider handles the customs declaration. Confirm with them whether they act in your name or in their own, and for whose account.', source: HMRC_REPRESENTATION },
    // Auffangfall (Vorgabe der Pruefung, 13.12.2026): Diese Zeile wird nie
    // "likely". Was die Rollen oben nicht abdecken, bleibt offen.
    { id: 'role-or-procedure-open', when: [ROUTE_CROSSES], effect: 'open', text_en: 'Who lodges the declaration, in whose name and under which procedure is not settled yet. Until it is, we do not say whether you need an EORI number that starts with GB.', source: HMRC_REPRESENTATION },
    NI_TOO('EORI numbers'),
  ],
  result: {
    area: 'logistics-customs',
    title_en: 'GB EORI number for importing goods into Great Britain',
    explanation_en: 'Goods for your stock are brought into Great Britain. Whether you need your own EORI number that starts with GB depends on the customs procedure, on who lodges the declaration and in whose name.',
    texts_en: {
      planned: 'You plan to bring goods into Great Britain for your stock. Before the first shipment, clarify who lodges the customs declaration and whether you need your own EORI number that starts with GB.',
    },
    priority: 'medium',
  },
  source: {
    authority: 'HM Revenue & Customs',
    title: 'Get an EORI number',
    url: 'https://www.gov.uk/eori/Check-which-EORI-number-you-need',
    provision: 'Section “If you’re moving goods to or from Great Britain”',
    kind: 'official_guidance',
    legal_status_as_of: '2025-08-07',
    last_checked: '2026-12-13',
    note: 'An der Quelle gelesen am 11. und 13.12.2026 (Seitenstand 07.08.2025). Dazu am 13.12.2026 gelesen: "Who should register for an EORI number" und die Seite zur Zollvertretung. Nordirland (XI-EORI, Seite "If you move goods to or from Northern Ireland") gelesen, aber nicht abgebildet.',
  },
  review: { status: 'draft' },
};

/** UK: Warennummer fuer die Einfuhranmeldung in Grossbritannien. Zuerst, ob
 *  ueberhaupt eine Einfuhranmeldung ansteht (Warenweg). "Vorhanden" heisst:
 *  fuer jedes Produkt im UK-Zolltarif, fuer diese Anmeldung — nicht irgendwo
 *  im Produktstamm. Quelle gelesen am 13.12.2026. */
export const UK_COMMODITY_CODE_STOCK: StorageRule = {
  id: 'uk-commodity-code-stock',
  version: 6,
  jurisdiction: 'UK',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_jurisdiction', is: 'no' },
      { fact: 'offering', includes: 'physical' },
    ],
  },
  required_inputs: [
    UK_STOCK_PART,
    UK_GOODS_ROUTE,
    {
      key: 'classified',
      question_en: 'Do you have the commodity code that is required for these goods in this customs declaration? A general HS code can be too short for it.',
      options: classifiedOptions('UK tariff'),
      ask_when: [IN_GB, ROUTE_CROSSES],
      open_text_en: 'Confirm whether each product you bring into Great Britain has the commodity code this declaration requires, in the UK tariff. A general HS code is not the same thing.',
    },
  ],
  exceptions: [
    ...partExceptions('customs declarations'),
    { id: 'no-declaration', when: [{ fact: 'input:goods_route', is: 'domestic' }], effect: 'no_check', text_en: 'The goods for your stock are bought inside Great Britain; no import declaration is made on this route. Exports and transit are assessed separately.' },
    { id: 'route-unknown', when: [{ fact: 'input:goods_route', is: 'not_sure' }], effect: 'open', text_en: 'Confirm how the goods reach your stock in Great Britain. A commodity code is needed where a customs declaration is made.' },
    { id: 'already-classified', when: [{ fact: 'input:classified', is: 'yes' }], effect: 'no_check', text_en: 'According to your answer, every product already has the full commodity code this declaration requires, in the UK tariff.' },
    { id: 'classification-unknown', when: [{ fact: 'input:classified', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether each product you bring into Great Britain has the commodity code this declaration requires, in the UK tariff. A general HS code is not the same thing.' },
    NI_TOO('customs declarations'),
    // Nach dem Nordirland-Hinweis: gezeigt wird nur der erste zutreffende Hinweis.
    { id: 'hs-basis', when: [{ fact: 'input:classified', in: ['partly', 'no'] }], effect: 'note', text_en: 'Only the first six digits of a commodity code are used worldwide; beyond that, classification is particular to each country. What counts is the commodity code for this declaration in Great Britain.', source: HMRC_FINDING_CODES },
  ],
  result: {
    area: 'logistics-customs',
    title_en: 'Commodity codes for goods entering Great Britain',
    explanation_en: 'Goods for your stock are brought into Great Britain. The correct commodity code has to be identified before an import declaration can be completed; it decides the rate of customs duty. A general HS code, or a code from another market’s tariff, does not replace the code this declaration requires.',
    texts_en: {
      planned: 'You plan to bring goods into Great Britain for your stock. Before the first import declaration, each product needs its commodity code in the UK tariff.',
    },
    priority: 'low',
  },
  source: {
    authority: 'HM Revenue & Customs',
    title: 'Using commodity codes and related additional codes in the Customs Declaration Service',
    url: 'https://www.gov.uk/guidance/using-commodity-codes-and-related-additional-codes-in-the-customs-declaration-service',
    provision: 'Introductory text and section “Data element 6/14: combined nomenclature code”',
    kind: 'official_guidance',
    legal_status_as_of: '2025-02-10',
    last_checked: '2026-12-13',
    note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 10.02.2025).',
  },
  review: { status: 'draft' },
};

const OUTBOUND_OPTIONS: RequiredInput['options'] = [
  { value: 'export', label_en: 'Yes, goods are exported from there' },
  { value: 'transit', label_en: 'Yes, goods pass through under a transit procedure' },
  { value: 'both', label_en: 'Both' },
  { value: 'none', label_en: 'No' },
  { value: 'not_sure', label_en: 'Not sure' },
];

/** UK: Ausfuhr und Transit ab Bestand in Grossbritannien — eigene Pruefung,
 *  weil "keine Einfuhr" nur den Einfuhrfall schliesst (Rueckmeldung vom
 *  13.12.2026). Quelle: HMRC "Get an EORI number" (Bewegungen nach UND aus
 *  Grossbritannien) und "Who should register" (Transit als Zweck, fuer den
 *  sich auch ein nicht niedergelassenes Unternehmen registrieren kann). */
export const UK_EXPORT_TRANSIT_STOCK: StorageRule = {
  id: 'uk-export-transit-stock',
  version: 2,
  jurisdiction: 'UK',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_jurisdiction', is: 'no' },
      { fact: 'offering', includes: 'physical' },
    ],
  },
  required_inputs: [
    UK_STOCK_PART,
    {
      key: 'outbound',
      question_en: 'Do goods leave your stock in Great Britain for destinations outside the UK, or pass through under a transit procedure?',
      options: OUTBOUND_OPTIONS,
      ask_when: [IN_GB],
      open_text_en: 'Confirm whether goods leave your stock in Great Britain for destinations outside the UK, or pass through under a transit procedure.',
    },
  ],
  exceptions: [
    ...partExceptions('exports and transit'),
    { id: 'no-outbound', when: [{ fact: 'input:outbound', is: 'none' }], effect: 'no_check', text_en: 'No goods leave your stock in Great Britain for destinations outside the UK, and none pass through under transit.' },
    { id: 'outbound-unknown', when: [{ fact: 'input:outbound', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether goods leave your stock in Great Britain for destinations outside the UK, or pass through under a transit procedure.' },
    NI_TOO('exports and transit'),
    // Nach dem Nordirland-Hinweis: gezeigt wird nur der erste zutreffende Hinweis.
    { id: 'transit', when: [{ fact: 'input:outbound', in: ['transit', 'both'] }], effect: 'note', text_en: 'For transit: in most cases an export declaration comes before the transit declaration, and the transit declaration names the EORI number of whoever lodges it.', source: HMRC_TRANSIT_OUT },
  ],
  result: {
    area: 'logistics-customs',
    title_en: 'Export and transit declarations for goods leaving Great Britain',
    explanation_en: 'Goods leave your stock in Great Britain for destinations outside the UK, or pass through under transit. Such movements are covered by export or transit declarations, lodged by the exporter or a representative. This is a point to check; it does not say that you have to lodge a declaration yourself or apply for an EORI number of your own. First clarify who lodges the declaration, in whose name and under which procedure.',
    texts_en: {
      planned: 'You plan to move goods out of Great Britain, or through it under transit. Before the first movement, clarify who lodges the export or transit declaration, in whose name and under which procedure. This does not say that you have to lodge it yourself.',
    },
    priority: 'low',
  },
  source: HMRC_EXPORT_DECLARATION,
  review: { status: 'draft' },
};

const UCC_CONSOLIDATED = {
  authority: 'European Union',
  title: 'Regulation (EU) No 952/2013 laying down the Union Customs Code (consolidated version of 12 December 2022)',
  url: 'https://eur-lex.europa.eu/eli/reg/2013/952/2022-12-12',
  kind: 'statute' as const,
  legal_status_as_of: '2022-12-12',
  last_checked: '2026-12-13',
};

const EC_EXPORT: RuleSource = {
  authority: 'European Commission, Directorate-General for Taxation and Customs Union',
  title: 'Exportation',
  url: 'https://taxation-customs.ec.europa.eu/customs/customs-procedure-imports-and-exports/exportation_en',
  provision: 'Sections “Export procedure” and “Export declaration”. Legal basis: export of Union goods, Article 269 UCC (named on the page); re-export of non-Union goods, where relevant, Article 270 UCC (on the reviewer’s indication; checked by the reviewer in the official version; not retrievable by us)',
  kind: 'official_guidance',
  legal_status_as_of: '2026-06-04',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 04.06.2026). Dort: "The export procedure (Article 269 UCC) is obligatory for EU goods leaving the EU customs territory, with very few exceptions"; "the exporter/declarant presents the goods and submits an export declaration"; fuer Nicht-Unionswaren heisst der Vorgang "re-export". Art. 269 und 270 des Zollkodex selbst am 13.12.2026 nicht abrufbar; Art. 270 steht auf Angabe der Pruefung. Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar.',
};
const EC_TRANSIT: RuleSource = {
  authority: 'European Commission, Directorate-General for Taxation and Customs Union',
  title: 'Customs transit',
  url: 'https://taxation-customs.ec.europa.eu/customs/customs-procedure-imports-and-exports/customs-transit_en',
  provision: 'Section “Union and common transit”. Legal basis on the reviewer’s indication: Union transit, Articles 226 and 227 UCC; duties of the holder of the procedure, Article 233(1) UCC (checked by the reviewer in the official version; not retrievable by us)',
  kind: 'official_guidance',
  legal_status_as_of: '2026-10-13',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 13.10.2026). Dort: Versand ist ein eigenes Zollverfahren; das Unionsversandverfahren gilt fuer Versandvorgaenge zwischen EU-Laendern. Art. 226, 227 und 233 des Zollkodex am 13.12.2026 nicht abrufbar; sie stehen auf Angabe der Pruefung. Die Seite nennt den Verfahrensinhaber nicht. Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar.',
};
const EC_HS: RuleSource = {
  authority: 'European Commission, Directorate-General for Taxation and Customs Union',
  title: 'Harmonized System',
  url: 'https://taxation-customs.ec.europa.eu/customs/common-customs-tariff-cct/tariff-classification-goods/harmonized-system_en',
  provision: 'Introductory text and section “Application of HS”',
  kind: 'official_guidance',
  legal_status_as_of: '2026-03-04',
  last_checked: '2026-12-13',
  note: 'An der Quelle gelesen am 13.12.2026 (Seitenstand 04.03.2026). Dort: Das HS kennzeichnet Warengruppen mit einem sechsstelligen Code; die Kombinierte Nomenklatur der EU baut darauf auf und fuegt weitere Unterteilungen hinzu.',
};

/** DE: EORI bei der Einfuhr in die EU fuer Unternehmen ohne Sitz im
 *  Zollgebiet der Union. Reihenfolge: Warenweg, vorhandene EORI, Rolle.
 *  Gelesen am 13.12.2026: Zollkodex Art. 9 Abs. 2 und Art. 18 Abs. 1
 *  (konsolidierte Fassung 12.12.2022) und die EORI-Seite der Kommission.
 *  NICHT gelesen (am 13.12.2026 nicht abrufbar): Zollkodex Art. 170 (wer
 *  Anmelder sein darf) und die Delegierte Verordnung (EU) 2015/2446 Art. 5.
 *  Deshalb steht die Frage, ob das Unternehmen selbst Anmelder sein darf, als
 *  Hinweis an der Zeile und nicht als entschiedene Aussage. */
export const DE_EORI_STOCK: StorageRule = {
  id: 'de-eori-stock',
  version: 7,
  jurisdiction: 'DE',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_eu', is: 'no' },
      { fact: 'offering', includes: 'physical' },
    ],
  },
  required_inputs: [
    DE_GOODS_ROUTE,
    {
      key: 'has_eori',
      question_en: 'Do you already have a valid EORI number issued by an EU country?',
      options: YES_NO,
      ask_when: [ROUTE_CROSSES],
      open_text_en: 'Confirm whether you already have an EORI number issued by an EU country.',
    },
    {
      key: 'declarant',
      question_en: 'Who lodges the customs declaration when the goods enter the EU?',
      options: DECLARANT_OPTIONS,
      // Auch mit vorhandener EORI gefragt: Eine EORI allein sagt nicht, ob
      // das Unternehmen in diesem Verfahren Anmelder sein darf.
      ask_when: [ROUTE_CROSSES, { fact: 'input:has_eori', in: ['yes', 'no', 'not_sure'] }],
      open_text_en: 'Confirm who lodges the customs declaration when the goods enter the EU, and in whose name.',
    },
    // Fassung 5 (Rueckmeldung vom 13.12.2026): "selbst" oder "direkt" allein
    // reicht nicht. Likely wird die Zeile erst, wenn feststeht, dass das
    // Unternehmen anmelden darf, das Verfahren eine EORI verlangt und keine
    // passende vorhanden ist. Wortlaut beider Fragen nach der Vorgabe der
    // Pruefung vom 13.12.2026 (Fassung 6), Antworten Ja / Nein / Nicht sicher.
    {
      key: 'may_declare',
      question_en: 'Has it been confirmed that, for this shipment route, your business can lodge the customs declaration itself or have a direct representative lodge it in your business’s name?',
      options: YES_NO,
      ask_when: [ROUTE_CROSSES, { fact: 'input:declarant', in: ['own_name', 'direct'] }],
      open_text_en: 'Confirm whether your business may lodge this declaration itself, or have it lodged in its name. As a rule, the declarant has to be established in the customs territory of the Union; there are exceptions.',
    },
    {
      key: 'procedure_needs_eori',
      question_en: 'Does your business need its own EU EORI number for this specific customs procedure?',
      options: YES_NO,
      ask_when: [ROUTE_CROSSES, { fact: 'input:declarant', in: ['own_name', 'direct'] }, { fact: 'input:may_declare', is: 'yes' }],
      open_text_en: 'Confirm with your customs provider whether this customs procedure requires an EORI number from your business.',
    },
  ],
  exceptions: [
    { id: 'no-import', when: [{ fact: 'input:goods_route', is: 'domestic' }], effect: 'no_check', text_en: 'The goods for your stock in Germany are bought inside the EU; nothing is imported on this route. Exports and transit are assessed separately.' },
    { id: 'route-unknown', when: [{ fact: 'input:goods_route', is: 'not_sure' }], effect: 'open', text_en: 'Confirm how the goods reach your stock in Germany.' },
    // Zuerst die Ausnahme mit der EORI-Frage: so wird erst nach der Nummer,
    // dann nach der Rolle gefragt.
    { id: 'has-eori-representative', when: [{ fact: 'input:has_eori', is: 'yes' }, { fact: 'input:declarant', in: ['indirect', 'provider_unclear', 'not_sure'] }], effect: 'open', text_en: 'According to your answer, you already have an EORI number issued by an EU country, so a new registration is not in question. That number does not confirm who may lodge the declaration. Confirm with your customs provider who lodges it, in whose name and under which procedure.', provision: 'Article 18(1); Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us)' },
    { id: 'other-importer', when: [{ fact: 'input:declarant', is: 'other_importer' }], effect: 'no_check', text_en: 'Someone else imports the goods in their own name and for their own account; you buy them after import. This import check does not apply to this goods route. Other goods routes, exports and transit are assessed separately.' },
    { id: 'indirect', when: [{ fact: 'input:declarant', is: 'indirect' }], effect: 'open', text_en: 'A representative declares in their own name on your behalf. That alone neither requires nor rules out an EORI number of your own; it depends on the customs procedure and on who is named in the declaration. Confirm this with your representative.', provision: 'Article 18(1)' },
    { id: 'provider-unclear', when: [{ fact: 'input:declarant', in: ['provider_unclear', 'not_sure'] }], effect: 'open', text_en: 'A provider handles the customs declaration. Confirm with them whether they act in your name or in their own, and for whose account.', provision: 'Article 18(1)' },
    // Ab hier: "selbst" oder "direkt".
    { id: 'may-declare-open', when: [{ fact: 'input:declarant', in: ['own_name', 'direct'] }, { fact: 'input:may_declare', is: 'not_sure' }], effect: 'open', text_en: 'You said the declaration is lodged by you or in your name. As a rule, the declarant has to be established in the customs territory of the Union; there are exceptions. Whether your business may be the declarant in this procedure is not established yet, and an EORI number alone does not settle it. Confirm this with your customs provider before you register.', provision: 'Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us)' },
    { id: 'may-not-declare', when: [{ fact: 'input:declarant', in: ['own_name', 'direct'] }, { fact: 'input:may_declare', is: 'no' }], effect: 'open', text_en: 'According to your answer, your business may not lodge this declaration itself or have it lodged in its name. Clarify with your customs provider who lodges it instead and in whose name. Whether you need an EORI number of your own depends on that.', provision: 'Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us)' },
    { id: 'procedure-unknown', when: [{ fact: 'input:may_declare', is: 'yes' }, { fact: 'input:procedure_needs_eori', is: 'not_sure' }], effect: 'open', text_en: 'Confirm with your customs provider whether this customs procedure requires an EORI number from your business.' },
    { id: 'procedure-no-eori', when: [{ fact: 'input:may_declare', is: 'yes' }, { fact: 'input:procedure_needs_eori', is: 'no' }], effect: 'no_check', text_en: 'According to your answer, this customs procedure does not require an EORI number from your business.' },
    { id: 'has-eori', when: [{ fact: 'input:may_declare', is: 'yes' }, { fact: 'input:procedure_needs_eori', is: 'yes' }, { fact: 'input:has_eori', is: 'yes' }], effect: 'no_check', text_en: 'According to your answers, you already have an EORI number issued by an EU country, so no new registration is needed. A business can hold only one.' },
    { id: 'eori-unknown', when: [{ fact: 'input:may_declare', is: 'yes' }, { fact: 'input:procedure_needs_eori', is: 'yes' }, { fact: 'input:has_eori', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether you already have an EORI number issued by an EU country. A business can hold only one.' },
  ],
  result: {
    area: 'logistics-customs',
    title_en: 'EORI number for importing goods into the EU',
    explanation_en: 'Goods for your stock in Germany are brought into the EU. According to your answers, your business may lodge the customs declaration itself or have it lodged in its name, the procedure requires an EORI number, and you do not have one issued by an EU country. A business not established in the EU registers with the customs authorities of the EU country where it first lodges a declaration.',
    texts_en: {
      planned: 'You plan to bring goods into the EU for your stock in Germany. According to your answers, your business may lodge the customs declaration itself or have it lodged in its name, and the procedure requires an EORI number. Register for one before the first declaration.',
    },
    priority: 'medium',
  },
  source: {
    ...UCC_CONSOLIDATED,
    provision: 'Registration: Article 9(2), and for businesses not established in the EU Delegated Regulation (EU) 2015/2446, Article 5 (https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A02015R2446-20261101; checked by the reviewer in the official version; not retrievable by us). Customs representation: Article 18(1). Who may be the declarant: Article 170(2) and (3) (checked by the reviewer in the official version; not retrievable by us)',
    note: 'Konsolidierte Fassung vom 12.12.2022, gelesen am 13.12.2026 (Art. 9, 18). Art. 170 und Delegierte Verordnung (EU) 2015/2446 Art. 5 am 13.12.2026 nicht abrufbar und nicht gelesen; die Zuordnung (Art. 170 Abs. 2–3: Niederlassung und Ausnahmen; Art. 5: Registrierung) stammt aus der Rueckmeldung der Pruefung vom 13.12.2026. Ergaenzend gelesen: EORI-Seite der Kommission. Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar.',
  },
  review: { status: 'draft' },
};

/** DE: zolltarifliche Einreihung bei der Einfuhr in die EU. Art. 57 regelt die
 *  EINREIHUNG; welche Daten die jeweilige Anmeldung verlangt, steht in Anhang
 *  B der Delegierten Verordnung (EU) 2015/2446 — nicht gelesen. "Vorhanden"
 *  heisst: fuer jedes Produkt in der Kombinierten Nomenklatur/TARIC, fuer
 *  diese Anmeldung. */
export const DE_CUSTOMS_CLASSIFICATION_STOCK: StorageRule = {
  id: 'de-customs-classification-stock',
  version: 6,
  jurisdiction: 'DE',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_eu', is: 'no' },
      { fact: 'offering', includes: 'physical' },
    ],
  },
  required_inputs: [
    DE_GOODS_ROUTE,
    {
      key: 'classified',
      question_en: 'Do you have the customs tariff code that is required for these goods in this customs declaration? A general HS code can be too short for it.',
      options: classifiedOptions('EU tariff (Combined Nomenclature)'),
      ask_when: [ROUTE_CROSSES],
      open_text_en: 'Confirm whether each product you bring into the EU has the customs tariff code this declaration requires, in the EU tariff. A general HS code is not the same thing.',
    },
  ],
  exceptions: [
    { id: 'no-declaration', when: [{ fact: 'input:goods_route', is: 'domestic' }], effect: 'no_check', text_en: 'The goods for your stock in Germany are bought inside the EU; no import declaration is made on this route. Exports and transit are assessed separately.' },
    { id: 'route-unknown', when: [{ fact: 'input:goods_route', is: 'not_sure' }], effect: 'open', text_en: 'Confirm how the goods reach your stock in Germany. A customs tariff code is needed where a customs declaration is made.' },
    { id: 'already-classified', when: [{ fact: 'input:classified', is: 'yes' }], effect: 'no_check', text_en: 'According to your answer, every product already has the full customs tariff code this declaration requires, in the EU tariff.' },
    { id: 'classification-unknown', when: [{ fact: 'input:classified', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether each product you bring into the EU has the customs tariff code this declaration requires, in the EU tariff. A general HS code is not the same thing.' },
    { id: 'hs-basis', when: [{ fact: 'input:classified', in: ['partly', 'no'] }], effect: 'note', text_en: 'The EU’s Combined Nomenclature is based on the six-digit Harmonized System and adds further subdivisions for the EU.', source: EC_HS },
  ],
  result: {
    area: 'logistics-customs',
    title_en: 'Customs tariff codes for goods entering the EU',
    explanation_en: 'Goods for your stock in Germany are brought into the EU. Each product is classified under a subheading of the Combined Nomenclature; the code decides which duties and measures apply. The Combined Nomenclature is based on the six-digit Harmonized System and adds further subdivisions, so a general HS code can be too short. Which code a declaration has to carry is a separate question, set by the data requirements for that declaration. A code from another market’s tariff does not replace it.',
    texts_en: {
      planned: 'You plan to bring goods into the EU for your stock in Germany. Before the first import declaration, each product needs its customs tariff code in the EU tariff.',
    },
    priority: 'low',
  },
  source: {
    ...UCC_CONSOLIDATED,
    provision: 'Classification: Article 57(1) and (3). Data required in the declaration: Delegated Regulation (EU) 2015/2446, Annex B (https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A02015R2446-20261101; checked by the reviewer in the official version; not retrievable by us)',
    note: 'Konsolidierte Fassung vom 12.12.2022, gelesen am 13.12.2026 (Art. 57). Anhang B der Delegierten Verordnung (EU) 2015/2446 am 13.12.2026 nicht abrufbar und nicht gelesen. Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar.',
  },
  review: { status: 'draft' },
};

/** DE: Ausfuhr und Transit ab Bestand in Deutschland — eigene Pruefung
 *  (Rueckmeldung vom 13.12.2026). Quelle gelesen am 13.12.2026: EORI-Seite
 *  der Kommission ("import, export and transit"). */
export const DE_EXPORT_TRANSIT_STOCK: StorageRule = {
  id: 'de-export-transit-stock',
  version: 4,
  jurisdiction: 'DE',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'established_in_eu', is: 'no' },
      { fact: 'offering', includes: 'physical' },
    ],
  },
  required_inputs: [
    {
      key: 'outbound',
      question_en: 'Do goods leave your stock in Germany for destinations outside the EU, or pass through under a transit procedure?',
      options: OUTBOUND_OPTIONS,
      open_text_en: 'Confirm whether goods leave your stock in Germany for destinations outside the EU, or pass through under a transit procedure.',
    },
  ],
  exceptions: [
    { id: 'no-outbound', when: [{ fact: 'input:outbound', is: 'none' }], effect: 'no_check', text_en: 'No goods leave your stock in Germany for destinations outside the EU, and none pass through under transit.' },
    { id: 'transit', when: [{ fact: 'input:outbound', in: ['transit', 'both'] }], effect: 'note', text_en: 'For transit: Union transit is a customs procedure of its own, with its own declaration. The holder of the procedure is responsible for it. The goods route alone does not say that this is you; clarify who the holder of the procedure is.', source: EC_TRANSIT },
    { id: 'outbound-unknown', when: [{ fact: 'input:outbound', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether goods leave your stock in Germany for destinations outside the EU, or pass through under a transit procedure.' },
  ],
  result: {
    area: 'logistics-customs',
    title_en: 'Export and transit declarations for goods leaving the EU',
    explanation_en: 'Goods leave your stock in Germany for destinations outside the EU, or pass through under transit. The export procedure applies to EU goods leaving the EU customs territory; for non-EU goods that leave again, it is a re-export. Each is covered by its own declaration. This is a point to check; it does not say that you have to lodge a declaration yourself or apply for an EORI number of your own. The goods route alone decides neither. First clarify who lodges the declaration, in whose name and under which procedure.',
    texts_en: {
      planned: 'You plan to move goods out of the EU from your stock in Germany, or through the EU under transit. Before the first movement, clarify who lodges the export or transit declaration, in whose name and under which procedure. This does not say that you have to lodge it yourself.',
    },
    priority: 'low',
  },
  source: EC_EXPORT,
  review: { status: 'draft' },
};

/** Der Warenwert je Richtung. Die Schwelle gilt je Kalenderjahr, nicht ueber
 *  zwei Jahre zusammengerechnet; wer sie im laufenden Jahr ueberschreitet,
 *  meldet ab dem Monat der Ueberschreitung (Rueckmeldung vom 13.12.2026). */
const intrastatValue = (amount: string): RequiredInput['options'] => [
  { value: 'above_previous', label_en: `Yes, above ${amount} in the previous calendar year` },
  { value: 'above_current', label_en: `Yes, it passed ${amount} during this calendar year` },
  { value: 'below', label_en: 'No, in neither year' },
  { value: 'not_sure', label_en: 'Not sure' },
];
const ABOVE = ['above_previous', 'above_current'];
const NOT_ABOVE = ['below', 'not_sure'];

/** DE: Intrastat. Gefragt wird nach Richtung und Warenwert, nicht nach
 *  Umsatz. § 32 Abs. 1 AHStatDV gelesen am 13.12.2026 (Stand: Verordnung vom
 *  06.03.2025): Anmeldeschwelle im Eingang 3 Mio. €, in der Versendung
 *  1 Mio. €. § 14 und § 9 AHStatG waren am 13.12.2026 NICHT abrufbar.
 *  AUFFAELLIG: § 32 Abs. 1 AHStatDV verweist fuer den Eingang auf § 14 Abs. 3
 *  und fuer die Versendung auf § 14 Abs. 2 AHStatG; die Rueckmeldung nennt
 *  § 14 Abs. 4–5. Das klaert die Pruefung.
 *  Eine offene Richtung verdeckt die geklaerte nicht: liegt eine Richtung
 *  ueber der Schwelle, steht die Zeile, und die andere erscheint als Hinweis.
 *  Wer nach § 9 auskunftspflichtig ist, bewertet die Regel nicht. */
export const DE_INTRASTAT_STOCK: StorageRule = {
  id: 'de-intrastat-stock',
  version: 6,
  jurisdiction: 'DE',
  applies_to: {
    phases: ['current', 'planned'],
    conditions: [
      { fact: 'offering', includes: 'physical' },
    ],
  },
  required_inputs: [
    {
      key: 'eu_movements',
      question_en: 'Do goods move between Germany and other EU countries? Transfers of your own stock count, even without a sale.',
      options: [
        { value: 'arrivals', label_en: 'Yes, into Germany from other EU countries' },
        { value: 'dispatches', label_en: 'Yes, from Germany to other EU countries' },
        { value: 'both', label_en: 'Yes, in both directions' },
        { value: 'none', label_en: 'No, only within Germany or directly from outside the EU' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Confirm whether goods move between Germany and other EU countries, and in which direction.',
    },
    {
      key: 'arrivals_value',
      question_en: 'Is the value of goods arriving in Germany from other EU countries above €3 million in a calendar year?',
      options: intrastatValue('€3 million'),
      ask_when: [{ fact: 'input:eu_movements', in: ['arrivals', 'both'] }],
      open_text_en: 'Confirm whether the value of goods arriving from other EU countries is above €3 million in the previous or in this calendar year. Each year counts on its own.',
    },
    {
      key: 'dispatches_value',
      question_en: 'Is the value of goods dispatched from Germany to other EU countries above €1 million in a calendar year?',
      options: intrastatValue('€1 million'),
      ask_when: [{ fact: 'input:eu_movements', in: ['dispatches', 'both'] }],
      open_text_en: 'Confirm whether the value of goods dispatched to other EU countries is above €1 million in the previous or in this calendar year. Each year counts on its own.',
    },
  ],
  exceptions: [
    { id: 'no-eu-movements', when: [{ fact: 'input:eu_movements', is: 'none' }], effect: 'no_check', text_en: 'No goods move between Germany and other EU countries. Movements inside Germany and imports directly from outside the EU do not count here.' },
    { id: 'movements-unknown', when: [{ fact: 'input:eu_movements', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether goods move between Germany and other EU countries, and in which direction.' },
    // Eine Richtung: unter der Schwelle keine Zeile, unklar bleibt offen.
    { id: 'arrivals-below', when: [{ fact: 'input:eu_movements', is: 'arrivals' }, { fact: 'input:arrivals_value', is: 'below' }], effect: 'no_check', text_en: 'According to your answer, arrivals from other EU countries stay at or below €3 million in both calendar years.' },
    { id: 'dispatches-below', when: [{ fact: 'input:eu_movements', is: 'dispatches' }, { fact: 'input:dispatches_value', is: 'below' }], effect: 'no_check', text_en: 'According to your answer, dispatches to other EU countries stay at or below €1 million in both calendar years.' },
    { id: 'arrivals-value-unknown', when: [{ fact: 'input:eu_movements', is: 'arrivals' }, { fact: 'input:arrivals_value', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether the value of goods arriving from other EU countries is above €3 million in the previous or in this calendar year. Each year counts on its own.' },
    { id: 'dispatches-value-unknown', when: [{ fact: 'input:eu_movements', is: 'dispatches' }, { fact: 'input:dispatches_value', is: 'not_sure' }], effect: 'open', text_en: 'Confirm whether the value of goods dispatched to other EU countries is above €1 million in the previous or in this calendar year. Each year counts on its own.' },
    // Beide Richtungen: Die Zeile entfaellt nur, wenn beide darunter liegen.
    // Offen bleibt sie nur, wenn KEINE Richtung ueber der Schwelle liegt und
    // mindestens eine unklar ist. Liegt eine darueber, steht die Zeile.
    { id: 'both-below', when: [{ fact: 'input:eu_movements', is: 'both' }, { fact: 'input:arrivals_value', is: 'below' }, { fact: 'input:dispatches_value', is: 'below' }], effect: 'no_check', text_en: 'According to your answers, arrivals stay at or below €3 million and dispatches at or below €1 million in both calendar years.' },
    // Beide Richtungen offen: beide Fragen stehen da (Fassung 4).
    { id: 'both-unknown', when: [{ fact: 'input:eu_movements', is: 'both' }, { fact: 'input:arrivals_value', is: 'not_sure' }, { fact: 'input:dispatches_value', is: 'not_sure' }], effect: 'open', text_en: 'Two points are open. Confirm whether the value of goods arriving from other EU countries is above €3 million, and whether the value of goods dispatched to other EU countries is above €1 million, each in the previous or in this calendar year. Each direction and each year counts on its own.' },
    { id: 'both-arrivals-unknown', when: [{ fact: 'input:eu_movements', is: 'both' }, { fact: 'input:arrivals_value', is: 'not_sure' }, { fact: 'input:dispatches_value', in: NOT_ABOVE }], effect: 'open', text_en: 'Confirm whether the value of goods arriving from other EU countries is above €3 million in the previous or in this calendar year. Each year counts on its own.' },
    { id: 'both-dispatches-unknown', when: [{ fact: 'input:eu_movements', is: 'both' }, { fact: 'input:dispatches_value', is: 'not_sure' }, { fact: 'input:arrivals_value', in: NOT_ABOVE }], effect: 'open', text_en: 'Confirm whether the value of goods dispatched to other EU countries is above €1 million in the previous or in this calendar year. Each year counts on its own.' },
    // Hinweise: welche Richtung traegt, und was an der anderen offen ist.
    { id: 'arrivals-above-dispatches-open', when: [{ fact: 'input:eu_movements', is: 'both' }, { fact: 'input:arrivals_value', in: ABOVE }, { fact: 'input:dispatches_value', is: 'not_sure' }], effect: 'note', text_en: 'According to your answers, arrivals are above the threshold. Dispatches are still open: confirm whether their value is above €1 million in a calendar year.' },
    { id: 'dispatches-above-arrivals-open', when: [{ fact: 'input:eu_movements', is: 'both' }, { fact: 'input:dispatches_value', in: ABOVE }, { fact: 'input:arrivals_value', is: 'not_sure' }], effect: 'note', text_en: 'According to your answers, dispatches are above the threshold. Arrivals are still open: confirm whether their value is above €3 million in a calendar year.' },
    { id: 'arrivals-only', when: [{ fact: 'input:eu_movements', is: 'both' }, { fact: 'input:arrivals_value', in: ABOVE }, { fact: 'input:dispatches_value', is: 'below' }], effect: 'note', text_en: 'According to your answers, this concerns arrivals only. Dispatches stay at or below €1 million.' },
    { id: 'dispatches-only', when: [{ fact: 'input:eu_movements', is: 'both' }, { fact: 'input:dispatches_value', in: ABOVE }, { fact: 'input:arrivals_value', is: 'below' }], effect: 'note', text_en: 'According to your answers, this concerns dispatches only. Arrivals stay at or below €3 million.' },
  ],
  result: {
    area: 'logistics-customs',
    title_en: 'Intrastat declarations for goods moving between Germany and other EU countries',
    explanation_en: 'Goods move between Germany and other EU countries. Statistical (Intrastat) declarations are required per direction once the value passes the threshold in a calendar year: above €3 million for arrivals, above €1 million for dispatches. Each calendar year counts on its own. If the threshold is passed during the current year, declarations start with the month in which it is passed. Whether your business is the party that has to report is not assessed here.',
    texts_en: {
      planned: 'You plan to move goods between Germany and other EU countries. Intrastat declarations are required per direction once the value passes the threshold in a calendar year: above €3 million for arrivals, above €1 million for dispatches. Check which direction applies before you start.',
    },
    priority: 'low',
  },
  source: {
    authority: 'Bundesrepublik Deutschland',
    title: 'Außenhandelsstatistik-Durchführungsverordnung (AHStatDV)',
    url: 'https://www.gesetze-im-internet.de/ahstatdv_2022/BJNR258000021.html',
    provision: 'Amounts: § 32 Abs. 1 AHStatDV (above €3 million arrivals, above €1 million dispatches). Basis for the thresholds: § 14 Abs. 2 und 3 AHStatG (https://www.gesetze-im-internet.de/ahstatg/__14.html); current and previous calendar year and start in the month the threshold is passed, per direction: § 14 Abs. 4 und 5; who has to report: § 9 AHStatG (https://www.gesetze-im-internet.de/ahstatg/__9.html). § 14 and § 9 checked by the reviewer in the official version; not retrievable by us',
    kind: 'statute',
    legal_status_as_of: '2025-03-06',
    last_checked: '2026-12-13',
    note: '§ 32 Abs. 1 AHStatDV gelesen am 13.12.2026 (geaendert durch Verordnung vom 06.03.2025). § 14 und § 9 AHStatG am 13.12.2026 nicht abrufbar. § 32 Abs. 1 verweist auf § 14 Abs. 3 (Eingang) und Abs. 2 (Versendung). Geklaert durch die Pruefung am 13.12.2026: Abs. 2 und 3 sind die Grundlage der Schwellen, Abs. 4 die getrennte Pruefung je Richtung und Kalenderjahr, Abs. 5 der Beginn im Monat der Ueberschreitung. "Je Kalenderjahr" und "ab dem Monat der Ueberschreitung" stammen aus der Rueckmeldung der Pruefung, nicht aus einer von uns gelesenen Quelle. Lesehilfe: Destatis, https://www.destatis.de/DE/Themen/Wirtschaft/Aussenhandel/anmeldeschwellen-2025.html (gelesen am 13.12.2026). Von der Pruefung nach eigener Angabe am 13.12.2026 an der amtlichen Fassung geprueft; von uns weiter nicht abrufbar.',
  },
  review: { status: 'draft' },
};

/** Das Register. Freigegeben ist allein die erste deutsche Regel; die neun
 *  Entwuerfe (achte Fassung vom 13.12.2026) wirken nicht. */
export const STORAGE_RULES: StorageRule[] = [
  DE_VAT_LOCAL_STOCK,
  UK_VAT_LOCAL_STOCK, UK_VAT_MARKETPLACE_STOCK, UK_EORI_STOCK, UK_COMMODITY_CODE_STOCK, UK_EXPORT_TRANSIT_STOCK,
  DE_EORI_STOCK, DE_CUSTOMS_CLASSIFICATION_STOCK, DE_EXPORT_TRANSIT_STOCK, DE_INTRASTAT_STOCK,
];

/** Formale Pruefung einer Regel. Fachlich prueft sie niemand hier — aber eine
 *  freigegebene Regel ohne Quelle, Fundstelle oder benannte pruefende Person
 *  kommt nicht ins Register (Waechtertest). */
export function validateStorageRule(r: StorageRule): string[] {
  const errors: string[] = [];
  const date = (v: string | undefined) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!/^[a-z0-9-]+$/.test(r.id)) errors.push('id: only lowercase letters, digits and hyphens');
  if (!Number.isInteger(r.version) || r.version < 1) errors.push('version: integer >= 1');
  if (!/^[A-Z]{2}$/.test(r.jurisdiction)) errors.push('jurisdiction: one two-letter country code');
  if (!r.applies_to.phases.length) errors.push('applies_to.phases: at least one phase');
  if (!r.result.title_en.trim() || !r.result.explanation_en.trim()) errors.push('result: title and explanation are required');
  // Ein ENTWURF darf an der Quelle offen sein: Link, Titel oder Stand, die noch
  // niemand an der Quelle selbst nachgelesen hat, werden nicht erfunden, um die
  // Pruefung zu bestehen. Wer prueft oder freigibt, braucht alles.
  const draft = r.review.status === 'draft';
  const sourceErrors = (src: RuleSource, at: string) => {
    for (const k of ['authority', 'provision'] as const) if (!src[k].trim()) errors.push(`${at}.${k}: required`);
    if (draft) return;
    if (!/^https:\/\//.test(src.url)) errors.push(`${at}.url: an https link to the official source`);
    if (!src.title.trim()) errors.push(`${at}.title: required`);
    if (!date(src.legal_status_as_of) && !src.edition?.trim()) errors.push(`${at}.legal_status_as_of: YYYY-MM-DD, or an edition`);
    if (!date(src.last_checked)) errors.push(`${at}.last_checked: YYYY-MM-DD`);
  };
  sourceErrors(r.source, 'source');
  for (const e of r.exceptions ?? []) if (e.source) sourceErrors(e.source, `exception ${e.id}.source`);
  const one = (c: Condition) => [c.is, c.includes, c.in].filter((x) => x !== undefined).length === 1;
  const conditions = [...r.applies_to.conditions, ...(r.applies_when ?? []), ...(r.exceptions ?? []).flatMap((e) => e.when), ...(r.required_inputs ?? []).flatMap((i) => i.ask_when ?? [])];
  for (const i of r.required_inputs ?? []) {
    if (!i.question_en.trim() || i.options.length < 2) errors.push(`required_input ${i.key}: needs a question and at least two options`);
    if (i.shared_as !== undefined && !/^[a-z0-9-]+$/.test(i.shared_as)) errors.push(`required_input ${i.key}: shared_as uses lowercase letters, digits and hyphens`);
    // Eine Folgefrage darf an einer FRUEHEREN Angabe derselben Regel haengen
    // (erst der Warenweg, dann die Rolle) — nie an sich selbst oder an einer
    // spaeteren, sonst erschiene sie nie.
    const earlier = new Set((r.required_inputs ?? []).slice(0, (r.required_inputs ?? []).indexOf(i)).map((x) => `input:${x.key}`));
    if ((i.ask_when ?? []).some((c) => c.fact.startsWith('input:') && !earlier.has(c.fact))) errors.push(`required_input ${i.key}: ask_when may only depend on an earlier input of the same rule`);
  }
  if (!conditions.every(one)) errors.push('conditions: exactly one of is / includes / in');
  const inputs = new Set((r.required_inputs ?? []).map((i) => i.key));
  for (const c of conditions) {
    if (c.fact.startsWith('input:') && !inputs.has(c.fact.slice(6))) errors.push(`condition ${c.fact}: no required_input with that key`);
  }
  for (const e of r.exceptions ?? []) if (!e.when.length || !e.text_en.trim()) errors.push(`exception ${e.id}: needs a condition and a text`);
  if (r.review.status !== 'draft' && (!r.review.reviewer?.trim() || !date(r.review.reviewed_on))) {
    errors.push('review: a reviewed or released rule names its reviewer and the review date');
  }
  return errors;
}

/** Die Antworten, die eine Regel lesen darf. */
export interface StorageRuleAnswers {
  offering: string[];
  customers: string;
  channels: string[];
  products: string[];
  packaging: string[];
  /** Laender des Sitzes; `null` = nicht bekannt ("nicht sicher" oder nicht gefragt). */
  establishment: string[] | null;
  currentMarkets: string[];
  plannedMarkets: string[];
  /** Zusatzangaben je Regel: `<regel-id>.<key>` → Wert; geteilte Fragen unter `shared.<name>`. */
  inputs: Record<string, string>;
}

export interface StorageCheck {
  rule_id: string;
  rule_version: number;
  country: string;
  phase: 'current' | 'planned';
  confirmation: 'confirmed' | 'unconfirmed' | 'unstated';
  /** `confirmed` = "applies". */
  state: 'confirmed' | 'likely' | 'open';
  area: string;
  priority: StorageRule['result']['priority'];
  title: string;
  explanation: string;
  /** Was noch entscheidet, in der Reihenfolge der Dringlichkeit. `location`
   *  ist die offene Bestaetigung des Standorts; `input` eine fehlende Angabe
   *  mit ihrer Frage; `answer` eine Wizard-Antwort, die fehlt. */
  open: Array<{ kind: 'location' | 'input' | 'answer'; key: string; text?: string; options?: RequiredInput['options'] }>;
  /** Nur in der Testansicht: Der Check stammt aus einer Regel, die nicht
   *  freigegeben ist. Im Betrieb gibt es solche Checks nicht. */
  draft?: boolean;
  /** Die Ausnahme, die das Ergebnis bestimmt hat. */
  exception?: { id: string; text: string; provision?: string };
  /** Ein Hinweis neben dem Ergebnis (Ausnahme mit `note`). Er aendert den
   *  Status nicht. */
  note?: { id: string; text: string; source?: Pick<RuleSource, 'authority' | 'title' | 'url' | 'provision' | 'kind'> };
  /** ALLE zutreffenden Hinweise, in der Reihenfolge der Regel. `note` ist
   *  der erste davon und bleibt fuer aeltere Leser stehen. Ein Hinweis
   *  verdraengt keinen anderen (Vorgabe der Pruefung, 13.12.2026: "Nordirland
   *  noch nicht geprueft" neben dem Hinweis fuer Grossbritannien). */
  notes?: Array<{ id: string; text: string; source?: Pick<RuleSource, 'authority' | 'title' | 'url' | 'provision' | 'kind'> }>;
  source: Pick<RuleSource, 'authority' | 'title' | 'url' | 'provision' | 'kind'>;
}

/** Eine Zusatzfrage fuer den Wizard. `id` ist der Schluessel in
 *  `details.ruleInputs` (`<regel-id>.<key>`, bei geteilten Fragen
 *  `shared.<name>`). */
export interface StorageQuestion {
  id: string;
  rule_id: string;
  country: string;
  question: string;
  options: RequiredInput['options'];
}

type Tri = true | false | null;

function test(c: Condition, rule: StorageRule, a: StorageRuleAnswers): Tri {
  const j = rule.jurisdiction;
  // Einzelwerte und Listen auf dieselbe Form bringen; `null` = unbekannt.
  const values: string[] | null = (() => {
    if (c.fact.startsWith('input:')) {
      const v = a.inputs[storageInputId(rule, c.fact.slice(6))];
      return v ? [v] : null;
    }
    switch (c.fact) {
      case 'offering': return a.offering.length ? a.offering : null;
      case 'customers': return a.customers ? [a.customers] : null;
      // "Entscheide ich noch" und "Nicht sicher" sind keine Vertriebswege: die
      // Angabe ist dann unbekannt, nicht "kein Direktverkauf".
      case 'channels': return a.channels.length && !a.channels.every((x) => x === 'deciding' || x === 'not-sure') ? a.channels : null;
      case 'products': return a.products.length ? a.products : null;
      case 'packaging': return a.packaging.length && !a.packaging.every((x) => x === 'not-sure') ? a.packaging : null;
      case 'established_in_jurisdiction': return a.establishment === null ? null : [a.establishment.includes(j) ? 'yes' : 'no'];
      // "Sitz ausserhalb der EU" (erste deutsche Regel: amtliche Anleitung fuer
      // Onlinehaendler mit Sitz ausserhalb der EU). Wer noch keinen Sitz hat,
      // sitzt nicht "ausserhalb": ohne Sitzland bleibt die Angabe unbekannt.
      case 'established_in_eu': return !a.establishment?.length ? null : [a.establishment.some((c) => EU27.has(c)) ? 'yes' : 'no'];
      case 'sells_in_jurisdiction': return [a.currentMarkets.includes(j) ? 'current' : a.plannedMarkets.includes(j) ? 'planned' : 'no'];
      default: return null;
    }
  })();
  if (values === null) return null;
  if (c.is !== undefined) return values.length === 1 && values[0] === c.is;
  if (c.includes !== undefined) return values.includes(c.includes);
  return values.some((v) => (c.in ?? []).includes(v));
}

/** Eine Regel fuer einen Lagerort. `null` = die Regel erzeugt hier keinen Check. */
export function evaluateStorageRule(
  rule: StorageRule,
  location: { country: string; phase: 'current' | 'planned'; confirmation: 'confirmed' | 'unconfirmed' | 'unstated' },
  answers: StorageRuleAnswers,
): StorageCheck | null {
  if (rule.review.status !== 'released') return null;
  if (rule.jurisdiction !== location.country || !rule.applies_to.phases.includes(location.phase)) return null;

  const open: StorageCheck['open'] = [];
  // Der Satz der ersten fehlenden Zusatzangabe: er wird der Satz des offenen Checks.
  let openText: string | undefined;
  const missing = (c: Condition) => {
    if (open.some((o) => o.key === c.fact)) return;
    if (c.fact.startsWith('input:')) {
      const input = rule.required_inputs?.find((i) => i.key === c.fact.slice(6));
      open.push({ kind: 'input', key: c.fact, text: input?.question_en, options: input?.options });
      openText ??= input?.open_text_en;
    } else open.push({ kind: 'answer', key: c.fact });
  };
  const all = (cs: Condition[]): Tri => {
    let unknown = false;
    for (const c of cs) {
      const r = test(c, rule, answers);
      if (r === false) return false;
      if (r === null) { unknown = true; missing(c); }
    }
    return unknown ? null : true;
  };

  const base = {
    rule_id: rule.id, rule_version: rule.version,
    country: location.country, phase: location.phase, confirmation: location.confirmation,
    area: rule.result.area, priority: rule.result.priority,
    title: rule.result.title_en, explanation: rule.result.explanation_en,
    source: sourceView(rule.source),
  };
  const texts = rule.result.texts_en ?? {};
  // Hinweise zuerst: sie haengen an JEDEM Ergebnis, auch am offenen. Ein
  // Hinweis, dessen Voraussetzung unbekannt ist, entfaellt still — er darf
  // die Bewertung nicht offen halten.
  const notes: NonNullable<StorageCheck['notes']> = (rule.exceptions ?? [])
    .filter((e) => e.effect === 'note' && e.when.every((c) => test(c, rule, answers) === true))
    .map((e) => ({ id: e.id, text: e.text_en, source: e.source && sourceView(e.source) }));
  const withNote = (c: StorageCheck): StorageCheck => (notes.length ? { ...c, note: notes[0], notes } : c);
  // Offen wegen einer fehlenden Angabe: ihr Satz, sonst der allgemeine.
  const openResult = (): StorageCheck => withNote({ ...base, explanation: openText ?? base.explanation, state: 'open', open });

  // 1) Der Ausloeser. Trifft er nicht zu, gibt es keinen Check; ist er
  //    unbekannt, verhindert eine fehlende Angabe die Bewertung → open.
  const trigger = all(rule.applies_to.conditions);
  if (trigger === false) return null;
  if (trigger === null) return openResult();

  // 2) Ausnahmen aendern das Ergebnis. Eine Ausnahme, deren Voraussetzung
  //    unbekannt ist, laesst die Bewertung offen und nennt die Angabe.
  let ceiling: 'likely' | null = null;
  let applied: StorageCheck['exception'];
  for (const e of rule.exceptions ?? []) {
    if (e.effect === 'note') continue;
    const hit = all(e.when);
    if (hit === null) return openResult();
    if (hit === false) continue;
    const exception = { id: e.id, text: e.text_en, provision: e.provision };
    if (e.effect === 'no_check') return null;
    // Die Ausnahme bestimmt das Ergebnis: ihr Satz ist der Satz des Checks,
    // und hat sie eine eigene Quelle, steht diese da.
    if (e.effect === 'open') return withNote({ ...base, explanation: e.text_en, source: e.source ? sourceView(e.source) : base.source, state: 'open', open, exception });
    ceiling = 'likely';
    applied = exception;
  }

  // 3) Ein benannter, nicht bestaetigter Standort: likely, mit der offenen
  //    Bestaetigung als erstem Punkt.
  if (location.confirmation !== 'confirmed') {
    return withNote({ ...base, explanation: texts.unconfirmed ?? base.explanation, state: 'likely', open: [{ kind: 'location', key: 'location' }, ...open], exception: applied });
  }
  // 4) Ein Plan ist keine laufende Pflicht — auch ein bestaetigter nicht.
  if (location.phase === 'planned' || ceiling === 'likely' || !rule.applies_when) {
    return withNote({ ...base, explanation: location.phase === 'planned' ? texts.planned ?? base.explanation : base.explanation, state: 'likely', open, exception: applied });
  }
  // 5) Aktiv und bestaetigt: "applies" nur, wenn die Regel und saemtliche
  //    Angaben es tragen.
  const carries = all(rule.applies_when);
  if (carries === null) return openResult();
  // Widerspruch: Die Zusatzangaben tragen "applies", eine andere Angabe nicht
  // (z. B. "wir verschicken schon", aber der Verkauf dort ist erst geplant).
  // Daraus wird kein "applies" — und die Angabe, die dagegen steht, wird genannt.
  if (carries === false) {
    const inputs = rule.applies_when.filter((c) => c.fact.startsWith('input:'));
    if (inputs.length && inputs.every((c) => test(c, rule, answers) === true)) {
      for (const c of rule.applies_when) if (!c.fact.startsWith('input:') && test(c, rule, answers) === false && !open.some((o) => o.key === c.fact)) open.push({ kind: 'answer', key: c.fact });
    }
  }
  return withNote({ ...base, explanation: carries ? texts.applies ?? base.explanation : base.explanation, state: carries ? 'confirmed' : 'likely', open, exception: applied });
}

function sourceView(s: RuleSource): StorageCheck['source'] {
  return { authority: s.authority, title: s.title, url: s.url, provision: s.provision, kind: s.kind };
}

/** Welche Zusatzfragen der Wizard fuer die genannten Lagerorte stellt.
 *
 *  Gefragt wird nur, wo die Antwort etwas entscheiden kann: fuer eine Regel des
 *  Lagerlandes, deren Ausloeser nach den bisherigen Antworten nicht schon
 *  ausgeschlossen ist, und nur, wenn `ask_when` der Frage zutrifft. Entwuerfe
 *  stellen keine Frage — ausser `includeDrafts`, das es nur fuer die Vorschau
 *  eines Entwurfs gibt und im Betrieb nie gesetzt ist. */
export function storageQuestions(
  rules: StorageRule[],
  locations: Array<{ country: string; phase: 'current' | 'planned' }>,
  answers: StorageRuleAnswers,
  opts: { includeDrafts?: boolean } = {},
): StorageQuestion[] {
  const out: StorageQuestion[] = [];
  for (const rule of rules) {
    if (rule.review.status !== 'released' && !opts.includeDrafts) continue;
    if (!rule.required_inputs?.length) continue;
    if (!locations.some((l) => l.country === rule.jurisdiction && rule.applies_to.phases.includes(l.phase))) continue;
    // Der Ausloeser ohne die Zusatzangaben selbst: ist er schon "nein", fragt niemand.
    const excluded = rule.applies_to.conditions.some((c) => !c.fact.startsWith('input:') && test(c, rule, answers) === false);
    if (excluded) continue;
    for (const input of rule.required_inputs) {
      if ((input.ask_when ?? []).some((c) => test(c, rule, answers) !== true)) continue;
      const id = storageInputId(rule, input.key);
      // Eine geteilte Frage steht nur einmal da, bei der ersten Regel.
      if (out.some((q) => q.id === id)) continue;
      out.push({ id, rule_id: rule.id, country: rule.jurisdiction, question: input.question_en, options: input.options });
    }
  }
  return out;
}
