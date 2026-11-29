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

/** Das Register. Es fuehrt KEINE freigegebene Regel; ein Entwurf wirkt nicht. */
export const STORAGE_RULES: StorageRule[] = [DE_VAT_LOCAL_STOCK];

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
    if ((i.ask_when ?? []).some((c) => c.fact.startsWith('input:'))) errors.push(`required_input ${i.key}: ask_when may not depend on another input`);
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
  /** Zusatzangaben je Regel: `<regel-id>.<key>` → Wert. */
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
  /** Die Ausnahme, die das Ergebnis bestimmt hat. */
  exception?: { id: string; text: string; provision?: string };
  /** Ein Hinweis neben dem Ergebnis (Ausnahme mit `note`). Er aendert den
   *  Status nicht. */
  note?: { id: string; text: string; source?: Pick<RuleSource, 'authority' | 'title' | 'url' | 'provision' | 'kind'> };
  source: Pick<RuleSource, 'authority' | 'title' | 'url' | 'provision' | 'kind'>;
}

/** Eine Zusatzfrage fuer den Wizard. `id` ist der Schluessel in
 *  `details.ruleInputs` (`<regel-id>.<key>`). */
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
      const v = a.inputs[`${rule.id}.${c.fact.slice(6)}`];
      return v ? [v] : null;
    }
    switch (c.fact) {
      case 'offering': return a.offering.length ? a.offering : null;
      case 'customers': return a.customers ? [a.customers] : null;
      case 'channels': return a.channels.length ? a.channels : null;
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
  const noteRule = (rule.exceptions ?? []).find((e) => e.effect === 'note' && e.when.every((c) => test(c, rule, answers) === true));
  const note: StorageCheck['note'] = noteRule && { id: noteRule.id, text: noteRule.text_en, source: noteRule.source && sourceView(noteRule.source) };
  const withNote = (c: StorageCheck): StorageCheck => (note ? { ...c, note } : c);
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
      out.push({ id: `${rule.id}.${input.key}`, rule_id: rule.id, country: rule.jurisdiction, question: input.question_en, options: input.options });
    }
  }
  return out;
}
