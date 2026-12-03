// ─── Einfuhrregeln: Direktversand aus einem Drittland (Beta-Feedback 03.12.2026) ─
// Eine Einfuhrregel gilt fuer ein GEBIET, nicht fuer ein Land: Die erste
// beschreibt den B2C-Direktversand aus einem Drittland in das
// EU-Mehrwertsteuergebiet. Vorgaben der Mitgruenderin:
//
//  - EINE gemeinsame Regel, keine Kopie je Mitgliedstaat.
//  - Ausgangspunkt sind tatsaechlicher Versandort, Bestimmungsgebiet und
//    Transaktionsart. Ein Sitz ausserhalb der EU oder ein EU-Absatzmarkt
//    allein loest nichts aus.
//  - IOSS ist eine OPTION, nie eine Pflicht. Die Regel sagt nie "required".
//  - Aus dem Zielland wird keine lokale Registrierung abgeleitet.
//  - Fehlt Sachwert, IOSS-Nutzung oder Einfuhrrolle, wird genau das als
//    offen genannt.
//  - Nicht mit der Lagerregel zusammenlegen.
//
// Was die Engine aus der Regel macht, steht in `evaluateImportRule` und nicht
// in der Regel. Das Ergebnis ist hoechstens "likely" — ein Pruefbedarf, keine
// festgestellte Pflicht.
//
// NUR FREIGEGEBENE REGELN WIRKEN. Das Register fuehrt die Regel als ENTWURF:
// `importChecks` liefert dafuer nichts, die Risk Map und der Wizard kennen sie
// nicht. Freigeben kann sie nur die pruefende Person, mit Pruefer-ID und Datum.

import { EU27 } from './eu.js';
import type { RuleSource } from './storage-rules.js';

export interface ImportRuleInput {
  key: 'ships_from' | 'excise_goods' | 'intrinsic_value' | 'ioss_use' | 'import_vat_payer';
  question_en: string;
  options: Array<{ value: string; label_en: string }>;
  /** Der Satz, mit dem die fehlende Angabe als offen genannt wird. */
  open_text_en: string;
}

export interface ImportRule {
  id: string;
  version: number;
  /** Das Gebiet, in das geliefert wird. */
  territory: 'EU_VAT_TERRITORY';
  /** Sachwert je Sendung, bis zu dem IOSS eine Option ist (einschliesslich). */
  ioss_threshold: {
    intrinsic_value_eur: number;
    /** Tag, an dem zuletzt geprueft wurde, dass die Schwelle noch anwendbar ist. */
    applicable_as_of: string;
    note: string;
  };
  inputs: ImportRuleInput[];
  result: {
    area: string;
    title_en: string;
    explanation_en: string;
    texts_en: {
      ioss_option: string;
      over_threshold: string;
      with_ioss: string;
      de_follow_up: string;
      territory_note: string;
    };
    priority: 'critical' | 'high' | 'medium' | 'low';
  };
  sources: RuleSource[];
  review: { status: 'draft' | 'reviewed' | 'released'; reviewer?: string; reviewed_on?: string };
}

/** Sachwert einer Sendung: der Warenpreis. Getrennt ausgewiesene Transport-
 *  und Versicherungskosten gehoeren nicht dazu; sind sie nicht getrennt
 *  ausgewiesen, bleiben sie im Preis. Nicht der Checkout-Gesamtbetrag. */
export function intrinsicValueEur(v: { goodsPrice: number; transportAndInsurance?: number; statedSeparately?: boolean }): number {
  const extra = v.transportAndInsurance ?? 0;
  return v.statedSeparately ? v.goodsPrice : v.goodsPrice + extra;
}

/** ENTWURF — nicht freigegeben, wirkt nicht.
 *
 *  Inhalt: Vorgabe der Mitgruenderin vom 03.12.2026. Englischer Wortlaut,
 *  Fragen, Antwortoptionen, Titel und Prioritaet stammen aus der Umsetzung und
 *  stehen mit zur Freigabe.
 *
 *  OFFEN AN DEN QUELLEN: Keine der Seiten war aus der Entwicklungsumgebung
 *  abrufbar. Behoerde, Link und Fundstelle stehen so da, wie die Mitgruenderin
 *  sie genannt hat; Titel, Stand und `last_checked` sind leer und nicht aus
 *  dem Gedaechtnis ergaenzt. */
export const EU_DIRECT_IMPORT_VAT_IOSS: ImportRule = {
  id: 'eu-direct-import-vat-ioss',
  version: 1,
  territory: 'EU_VAT_TERRITORY',
  ioss_threshold: {
    intrinsic_value_eur: 150,
    applicable_as_of: '2026-12-03',
    note: 'Die geplante Aufhebung der Schwelle war am 03.12.2026 noch nicht anwendbar. Vor einer Umstellung erneut pruefen.',
  },
  inputs: [
    {
      key: 'ships_from',
      question_en: 'Where do orders for customers in the EU ship from?',
      options: [
        { value: 'non_eu', label_en: 'Directly from stock outside the EU' },
        { value: 'eu_stock', label_en: 'From stock inside the EU' },
        { value: 'both', label_en: 'Both' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Confirm where orders for customers in the EU ship from.',
    },
    {
      key: 'excise_goods',
      question_en: 'Do these shipments contain goods subject to excise duty, such as alcohol or tobacco?',
      options: [
        { value: 'no', label_en: 'No' },
        { value: 'yes', label_en: 'Yes' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Confirm whether the shipments contain goods subject to excise duty.',
    },
    {
      key: 'intrinsic_value',
      question_en: 'What is the value of the goods in a typical shipment, without separately stated transport and insurance costs?',
      options: [
        { value: 'up_to_150', label_en: 'Up to €150' },
        { value: 'over_150', label_en: 'More than €150' },
        { value: 'mixed', label_en: 'Both occur' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'The value of the goods per shipment is still open. It decides whether the Import One-Stop Shop (IOSS) is an option.',
    },
    {
      key: 'ioss_use',
      question_en: 'Do you use the Import One-Stop Shop (IOSS) for these sales?',
      options: [
        { value: 'yes', label_en: 'Yes' },
        { value: 'no', label_en: 'No' },
        { value: 'not_decided', label_en: 'Not decided yet' },
      ],
      open_text_en: 'Whether you will use IOSS is still open.',
    },
    {
      key: 'import_vat_payer',
      question_en: 'Who pays the import VAT when the goods arrive?',
      options: [
        { value: 'customer', label_en: 'The customer' },
        { value: 'seller', label_en: 'We do, or someone acting for us' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Who pays the import VAT on arrival is still open. It depends on the rules and the handling in the country of import.',
    },
  ],
  result: {
    area: 'tax-vat',
    title_en: 'Import VAT & IOSS',
    explanation_en: 'Goods shipped directly from outside the EU to consumers in the EU are generally subject to import VAT. Who owes it depends on the rules and the handling in the country of import.',
    texts_en: {
      ioss_option: 'For shipments with a goods value up to €150, the Import One-Stop Shop (IOSS) is an option: VAT of the destination country is charged at the time of sale and reported centrally. A business established only outside the EU needs an intermediary in the EU for IOSS.',
      over_threshold: 'For shipments with a goods value above €150, IOSS is not available under the current rules.',
      with_ioss: 'With IOSS, the import is exempt from import VAT if the conditions are met, in particular if the valid IOSS number is given in the customs declaration at the latest.',
      de_follow_up: 'For Germany, check separately whether paying the import VAT yourself moves the place of supply to Germany. This check is specific to Germany.',
      territory_note: 'Some territories of EU member states are outside the EU VAT area.',
    },
    priority: 'medium',
  },
  sources: [
    { authority: 'European Union', title: '', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02006L0112-20250320', provision: 'Directive 2006/112/EC, Art. 2(1)(d), Art. 201, Art. 369y ff.', kind: 'statute', legal_status_as_of: '', last_checked: '', note: 'Einfuhr ohne IOSS.' },
    { authority: 'European Union', title: '', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02006L0112-20250320', provision: 'Directive 2006/112/EC, Art. 33(c), Art. 143(1)(ca), Art. 369l–369n, Art. 369s–369t', kind: 'statute', legal_status_as_of: '', last_checked: '', note: 'IOSS als Option, Einfuhrbefreiung, Vermittler.' },
    { authority: 'European Union', title: '', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32021D0942', provision: 'Implementing Decision (EU) 2021/942', kind: 'statute', legal_status_as_of: '', last_checked: '', note: 'Drittland-Ausnahme beim Vermittler.' },
    { authority: 'European Union', title: '', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A02015R2446-20260701#page=8', provision: 'Delegated Regulation (EU) 2015/2446, Art. 1(48)', kind: 'statute', legal_status_as_of: '', last_checked: '', note: 'Sachwert.' },
    { authority: 'European Commission', title: '', url: 'https://taxation-customs.ec.europa.eu/taxation/vat/vat-directive/how-does-vat-work/territorial-scope_en', provision: 'Territorial scope', kind: 'official_guidance', legal_status_as_of: '', last_checked: '', note: 'EU-Mehrwertsteuergebiet.' },
    { authority: 'Bundesministerium der Justiz', title: '', url: 'https://www.gesetze-im-internet.de/ustg_1980/__3.html', provision: '§ 3 Abs. 8 UStG', kind: 'statute', legal_status_as_of: '', last_checked: '', note: 'Nur fuer die separate deutsche Pruefung.' },
  ],
  review: { status: 'draft' },
};

/** Das Register. Ein Entwurf wirkt nicht. */
export const IMPORT_RULES: ImportRule[] = [EU_DIRECT_IMPORT_VAT_IOSS];

/** Formale Pruefung. Ein Entwurf darf an der Quelle offen sein; eine gepruefte
 *  oder freigegebene Regel braucht vollstaendige Quellen, Pruefer-ID und Datum. */
export function validateImportRule(r: ImportRule): string[] {
  const errors: string[] = [];
  const date = (v: string | undefined) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (!/^[a-z0-9-]+$/.test(r.id)) errors.push('id: only lowercase letters, digits and hyphens');
  if (!Number.isInteger(r.version) || r.version < 1) errors.push('version: integer >= 1');
  if (!(r.ioss_threshold.intrinsic_value_eur > 0) || !date(r.ioss_threshold.applicable_as_of)) errors.push('ioss_threshold: a value and the day it was last checked');
  if (!r.result.title_en.trim() || !r.result.explanation_en.trim()) errors.push('result: title and explanation are required');
  if (/\b(required|must|mandatory)\b/i.test([r.result.title_en, r.result.explanation_en, ...Object.values(r.result.texts_en)].join(' '))) errors.push('result: IOSS is an option, the texts may not state a requirement');
  if (!r.sources.length) errors.push('sources: at least one official source');
  const draft = r.review.status === 'draft';
  r.sources.forEach((s, i) => {
    if (!s.authority.trim() || !s.provision.trim()) errors.push(`sources[${i}]: authority and provision are required`);
    if (!/^https:\/\//.test(s.url)) errors.push(`sources[${i}].url: an https link to the official source`);
    if (draft) return;
    if (!s.title.trim()) errors.push(`sources[${i}].title: required`);
    if (!date(s.legal_status_as_of) && !s.edition?.trim()) errors.push(`sources[${i}].legal_status_as_of: YYYY-MM-DD, or an edition`);
    if (!date(s.last_checked)) errors.push(`sources[${i}].last_checked: YYYY-MM-DD`);
  });
  if (!draft && (!r.review.reviewer?.trim() || !date(r.review.reviewed_on))) errors.push('review: a reviewed or released rule names its reviewer and the review date');
  return errors;
}

/** Die Antworten, die eine Einfuhrregel lesen darf. `null` = nicht angegeben. */
export interface ImportRuleAnswers {
  offering: string[];
  customers: string;
  currentMarkets: string[];
  plannedMarkets: string[];
  shipsFrom: 'non_eu' | 'eu_stock' | 'both' | 'not_sure' | null;
  exciseGoods: 'yes' | 'no' | 'not_sure' | null;
  /** Sachwert je Sendung in Euro, wenn bekannt; sonst die Antwort der Frage. */
  intrinsicValue: number | 'up_to_150' | 'over_150' | 'mixed' | 'not_sure' | null;
  iossUse: 'yes' | 'no' | 'not_decided' | null;
  importVatPayer: 'customer' | 'seller' | 'not_sure' | null;
}

export interface ImportCheck {
  rule_id: string;
  rule_version: number;
  /** Bestimmungslaender im Gebiet der Regel. */
  countries: string[];
  /** `planned`, wenn in keines der Laender schon verkauft wird. */
  phase: 'current' | 'planned';
  /** Nie "confirmed": die Regel nennt einen Pruefbedarf. */
  state: 'likely' | 'open';
  area: string;
  priority: ImportRule['result']['priority'];
  title: string;
  explanation: string;
  /** `true`: IOSS ist eine Option · `false`: nach geltender Regel nicht ·
   *  `null`: haengt an einer offenen Angabe. */
  ioss_option: boolean | null;
  notes: string[];
  /** Die fehlenden Angaben, je mit ihrem Satz. */
  open: Array<{ key: ImportRuleInput['key']; text: string }>;
  /** Eigene Pruefungen, die diese Regel nur ausloest, nicht beantwortet. */
  follow_ups: Array<'de-import-vat-place-of-supply'>;
  sources: RuleSource[];
}

/** Wertet EINE Regel aus, gleich in welchem Status — fuer Tests und die
 *  Entwurfsansicht. Die Risk Map liest `importChecks`. */
export function evaluateImportRule(rule: ImportRule, a: ImportRuleAnswers): ImportCheck | null {
  if (!a.offering.includes('physical')) return null;
  if (a.customers !== 'consumers' && a.customers !== 'both') return null;
  const current = a.currentMarkets.filter((c) => EU27.has(c));
  const planned = a.plannedMarkets.filter((c) => EU27.has(c) && !current.includes(c));
  const countries = [...current, ...planned];
  if (!countries.length) return null;
  // Versand aus regulaerem EU-Bestand: nicht diese Regel. Ohne Angabe zum
  // Versandort auch nicht — Sitz und Absatzmarkt allein loesen nichts aus.
  if (a.shipsFrom === 'eu_stock' || a.shipsFrom === null) return null;
  // Verbrauchsteuerpflichtige Ware: kein IOSS-Hinweis aus dieser Regel.
  if (a.exciseGoods === 'yes') return null;

  const text = (k: ImportRuleInput['key']) => rule.inputs.find((i) => i.key === k)?.open_text_en ?? '';
  const open: ImportCheck['open'] = [];
  const miss = (k: ImportRuleInput['key']) => open.push({ key: k, text: text(k) });
  if (a.shipsFrom === 'not_sure') miss('ships_from');
  if (a.exciseGoods === null || a.exciseGoods === 'not_sure') miss('excise_goods');

  const limit = rule.ioss_threshold.intrinsic_value_eur;
  const v = a.intrinsicValue;
  const within = typeof v === 'number' ? v <= limit : v === 'up_to_150' || v === 'mixed' ? true : v === 'over_150' ? false : null;
  if (within === null) miss('intrinsic_value');
  // Ohne geklaerte Verbrauchsteuerfrage bleibt auch die IOSS-Eignung offen.
  const exciseKnown = a.exciseGoods === 'no';
  const ioss_option = within === false ? false : within === true && exciseKnown ? true : null;

  const usesIoss = ioss_option === true && a.iossUse === 'yes';
  if (ioss_option !== false && (a.iossUse === null || a.iossUse === 'not_decided')) miss('ioss_use');
  // Die Einfuhrrolle zaehlt, sobald (auch) ohne IOSS eingefuehrt wird.
  const withoutIoss = !usesIoss || v === 'mixed';
  if (withoutIoss && (a.importVatPayer === null || a.importVatPayer === 'not_sure')) miss('import_vat_payer');

  const t = rule.result.texts_en;
  const notes: string[] = [];
  if (ioss_option === true) notes.push(t.ioss_option);
  if (ioss_option === false || v === 'mixed') notes.push(t.over_threshold);
  if (usesIoss) notes.push(t.with_ioss);
  const follow_ups: ImportCheck['follow_ups'] = [];
  if (withoutIoss && a.importVatPayer === 'seller' && countries.includes('DE')) {
    follow_ups.push('de-import-vat-place-of-supply');
    notes.push(t.de_follow_up);
  }
  notes.push(t.territory_note);

  return {
    rule_id: rule.id,
    rule_version: rule.version,
    countries,
    phase: current.length ? 'current' : 'planned',
    state: open.length ? 'open' : 'likely',
    area: rule.result.area,
    priority: rule.result.priority,
    title: rule.result.title_en,
    explanation: rule.result.explanation_en,
    ioss_option,
    notes,
    open,
    follow_ups,
    sources: rule.sources,
  };
}

/** Was die Risk Map bekommt: nur aus FREIGEGEBENEN Regeln. */
export function importChecks(a: ImportRuleAnswers, rules: ImportRule[] = IMPORT_RULES): ImportCheck[] {
  return rules
    .filter((r) => r.review.status === 'released' && validateImportRule(r).length === 0)
    .map((r) => evaluateImportRule(r, a))
    .filter((c): c is ImportCheck => c !== null);
}
