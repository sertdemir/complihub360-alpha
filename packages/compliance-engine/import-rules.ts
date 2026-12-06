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
//  - Eine Angabe wird nur dann erfragt oder als offen genannt, wenn ihre
//    Antwort das Ergebnis aendert (Fassung 2, 04.12.2026).
//  - Einfuhrumsatzsteuer und IOSS sind zwei Aussagen: Bei
//    verbrauchsteuerpflichtiger Ware bleibt der Hinweis zur
//    Einfuhrumsatzsteuer, nur die IOSS-Option entfaellt.
//  - Der deutsche Folgepunkt (§ 3 Abs. 8 UStG) ist eine EIGENE Regel mit
//    eigener Freigabe und gilt nur fuer Deutschland.
//  - Nicht mit der Lagerregel zusammenlegen.
//  - Fassung 3 (04.12.2026, zweite Rueckmeldung): Ein Lagerort ist kein Versandweg. Entscheidend
//    ist, woher die Bestellungen fuer den jeweiligen Markt tatsaechlich
//    versendet werden. Bei "Not sure" bleibt genau dieser Punkt offen, eine
//    IOSS-Eignung wird nicht unterstellt.
//  - Fassung 3: Der deutsche Folgepunkt braucht zwei festgestellte Angaben —
//    die Ware wird in DEUTSCHLAND eingefuehrt (Bestimmungsland ist nicht
//    Einfuhrland, ein Umschlag anderswo ist keine Einfuhr dort) und der
//    Lieferer oder sein Beauftragter schuldet die Einfuhrumsatzsteuer.
//  - Fassung 4 (Rueckmeldung zur Prueffassung 3, 04.12.2026): Regel A gilt in
//    der ersten Fassung nur fuer den EIGENEN SHOP. Bei Marktplatzverkaeufen
//    ist nicht geklaert, wer als Lieferer gilt und die Umsatzsteuer abfuehrt.
//  - Faellt der deutsche Folgepunkt weg, weil die Ware in einem anderen
//    EU-Land eingefuehrt wird, ist das KEINE Entwarnung fuer deutsche
//    Umsatzsteuer: Dann steht ein eigener Pruefhinweis (§ 3c Abs. 2 UStG).
//  - Versand aus EU-Bestand in ein anderes EU-Land ist ein eigener Pfad:
//    `oss-rules.ts`.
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

export type ImportInputKey = 'ships_from' | 'excise_goods' | 'intrinsic_value' | 'ioss_use' | 'import_place' | 'import_vat_debtor';

export interface ImportRuleInput {
  key: ImportInputKey;
  /** `per_market`: die Antwort kann je Markt verschieden sein (aktuelles wie
   *  geplantes Geschaeft). Gefragt wird einmal, beantwortet je Markt. */
  scope?: 'per_market';
  question_en: string;
  /** Erlaeuterung unter der Frage. */
  help_en?: string;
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
      excise_no_ioss: string;
      with_ioss: string;
      territory_note: string;
      /** Steht dabei, wenn daneben ueber Marktplaetze verkauft wird. */
      own_shop_only: string;
      /** Steht dabei, wenn derselbe Markt auch aus EU-Bestand beliefert wird. */
      eu_stock_apart: string;
    };
    priority: 'critical' | 'high' | 'medium' | 'low';
  };
  sources: RuleSource[];
  review: { status: 'draft' | 'reviewed' | 'released'; reviewer?: string; reviewed_on?: string };
}

/** Eine eigene Pruefung, die eine Einfuhrregel nur ausloest, nicht
 *  beantwortet. Eigene Quelle, eigene Freigabe, ein Land. */
export interface ImportFollowUpRule {
  id: 'de-import-vat-place-of-supply';
  version: number;
  jurisdiction: string;
  title_en: string;
  text_en: string;
  /** Der Hinweis, wenn die Ware in einem ANDEREN EU-Land eingefuehrt wird und
   *  die Lieferung im Land der Regel endet: Der Folgepunkt selbst entfaellt,
   *  die Umsatzsteuer dieses Landes ist damit nicht geklaert. */
  imported_elsewhere: { title_en: string; text_en: string };
  sources: RuleSource[];
  review: ImportRule['review'];
}

/** Sachwert einer Sendung: der Warenpreis. Getrennt ausgewiesene Transport-
 *  und Versicherungskosten gehoeren nicht dazu; sind sie nicht getrennt
 *  ausgewiesen, bleiben sie im Preis. Nicht der Checkout-Gesamtbetrag. */
export function intrinsicValueEur(v: { goodsPrice: number; transportAndInsurance?: number; statedSeparately?: boolean }): number {
  const extra = v.transportAndInsurance ?? 0;
  return v.statedSeparately ? v.goodsPrice : v.goodsPrice + extra;
}

export const EUR_LEX_VAT = 'https://eur-lex.europa.eu/legal-content/DE/TXT/PDF/?uri=CELEX%3A02006L0112-20250414';

/** ENTWURF, Fassung 6 — nicht freigegeben, wirkt nicht.
 *
 *  Inhalt: Vorgaben der Mitgruenderin vom 03.12. und 04.12.2026. Englischer
 *  Wortlaut, Fragen, Antwortoptionen, Titel und Prioritaet stammen aus der
 *  Umsetzung und stehen mit zur Freigabe.
 *
 *  QUELLEN: Titel, Stand und Links stammen aus den Angaben der Mitgruenderin
 *  vom 04.12.2026. `last_checked` = 04.12.2026 ist IHR Pruefdatum fuer den
 *  Quellenabgleich (so von ihr vorgegeben) — kein Freigabedatum. Die Freigabe
 *  kommt je Regel separat mit Pruefer-ID und eigenem Datum. Aus der Entwicklungsumgebung war nur die Seite der
 *  EU-Kommission lesbar (04.12.2026).
 *  Art. 369y ff. der Richtlinie (besondere Erhebungsregelung ohne IOSS) ist
 *  bewusst KEINE Quelle dieser Regel: Die Regel sagt dazu nichts. */
export const EU_DIRECT_IMPORT_VAT_IOSS: ImportRule = {
  id: 'eu-direct-import-vat-ioss',
  version: 6,
  territory: 'EU_VAT_TERRITORY',
  ioss_threshold: {
    intrinsic_value_eur: 150,
    applicable_as_of: '2026-12-03',
    note: 'Die geplante Aufhebung der Schwelle war am 03.12.2026 noch nicht anwendbar. Vor einer Umstellung erneut pruefen.',
  },
  inputs: [
    {
      key: 'ships_from',
      scope: 'per_market',
      question_en: 'Where do orders for consumers in the EU ship from?',
      options: [
        { value: 'non_eu', label_en: 'Directly from stock outside the EU' },
        { value: 'eu_stock', label_en: 'From stock inside the EU' },
        { value: 'both', label_en: 'Both' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Confirm where orders for consumers in the EU ship from.',
    },
    {
      key: 'excise_goods',
      question_en: 'Do these shipments contain goods subject to excise duty, such as alcohol or tobacco?',
      options: [
        { value: 'no', label_en: 'No' },
        { value: 'yes', label_en: 'Yes' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Whether the shipments contain goods subject to excise duty is still open. It decides whether the Import One-Stop Shop (IOSS) is an option.',
    },
    {
      key: 'intrinsic_value',
      question_en: 'What is the intrinsic value of the goods per shipment?',
      help_en: 'This is the price of the goods themselves, not the invoice total. Separately stated transport and insurance costs are not part of it.',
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
      key: 'import_place',
      question_en: 'For shipments to Germany without IOSS: in which country are the goods imported from outside the EU?',
      options: [
        { value: 'germany', label_en: 'In Germany' },
        { value: 'other_eu', label_en: 'In another EU country' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'For Germany, it is still open whether the goods are imported in Germany or in another EU country. Goods that only pass through another country are not imported there.',
    },
    {
      key: 'import_vat_debtor',
      question_en: 'For shipments to Germany: who legally owes the import VAT?',
      options: [
        { value: 'customer', label_en: 'The customer' },
        { value: 'seller_or_agent', label_en: 'We do, or someone acting on our behalf' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'For Germany, it is still open who legally owes the import VAT: the customer, or you or someone acting on your behalf. Who hands the amount to the carrier does not decide this.',
    },
  ],
  result: {
    area: 'tax-vat',
    title_en: 'Import VAT & IOSS',
    explanation_en: 'Goods shipped directly from outside the EU to consumers in the EU are generally subject to import VAT. Who owes it depends on the rules and the handling in the country of import.',
    texts_en: {
      ioss_option: 'For shipments with a goods value up to €150, the Import One-Stop Shop (IOSS) is an option. A business established outside the EU generally needs an EU-established intermediary for IOSS.',
      over_threshold: 'For shipments with a goods value above €150, IOSS is not available under the current rules.',
      excise_no_ioss: 'IOSS is not available for shipments with goods subject to excise duty.',
      with_ioss: 'When IOSS is used, VAT of the destination country is charged at the time of sale. The exemption from import VAT depends on conditions, among them that the valid IOSS number is given in the customs declaration.',
      territory_note: 'Some territories of EU member states are outside the EU VAT area. This overview works by country and does not check individual territories.',
      own_shop_only: 'This applies to orders through your own shop. Marketplace orders are not assessed here.',
      eu_stock_apart: 'This covers only the orders shipped directly from outside the EU. Orders for the same country that ship from stock inside the EU are assessed separately.',
    },
    priority: 'medium',
  },
  sources: [
    { authority: 'European Union', title: 'Richtlinie 2006/112/EG über das gemeinsame Mehrwertsteuersystem', url: EUR_LEX_VAT, provision: 'Directive 2006/112/EC, Art. 2(1)(d), Art. 201', kind: 'statute', legal_status_as_of: '2025-04-14', last_checked: '2026-12-04', note: 'Allgemeiner Hinweis zur Einfuhrumsatzsteuer. Konsolidierte Fassung vom 14.04.2025.' },
    { authority: 'European Union', title: 'Richtlinie 2006/112/EG über das gemeinsame Mehrwertsteuersystem', url: EUR_LEX_VAT, provision: 'Directive 2006/112/EC, Art. 143(1)(ca), Art. 369l–369m', kind: 'statute', legal_status_as_of: '2025-04-14', last_checked: '2026-12-04', note: 'IOSS: Einfuhrbefreiung und Teilnahme, Vermittler.' },
    { authority: 'European Union', title: 'Richtlinie 2006/112/EG über das gemeinsame Mehrwertsteuersystem', url: EUR_LEX_VAT, provision: 'Directive 2006/112/EC, Art. 14a', kind: 'statute', legal_status_as_of: '2025-04-14', last_checked: '2026-12-04', note: 'Von der Mitgruenderin am 04.12.2026 in die Quellenliste aufgenommen. Hier dem Grund fuer die Begrenzung auf den eigenen Shop zugeordnet (Marktplatz als Lieferer) — diese Zuordnung stammt aus der Umsetzung und steht mit zur Freigabe.' },
    { authority: 'European Commission', title: 'Durchführungsbeschluss (EU) 2021/942 der Kommission vom 10.06.2021', url: 'https://eur-lex.europa.eu/eli/dec_impl/2021/942/oj', provision: 'Implementing Decision (EU) 2021/942', kind: 'statute', legal_status_as_of: '2021-06-10', last_checked: '2026-12-04', note: 'Enge Ausnahme vom Vermittler: nur bei Ansaessigkeit in Norwegen UND Versand aus Norwegen. Deshalb "generally" im Text. Stand = Datum des Beschlusses.' },
    { authority: 'European Union', title: 'Delegierte Verordnung (EU) 2015/2446', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=CELEX%3A02015R2446-20261101#page=8', provision: 'Delegated Regulation (EU) 2015/2446, Art. 1(48)(a)', kind: 'statute', legal_status_as_of: '2026-11-01', last_checked: '2026-12-04', note: 'Sachwert. Konsolidierung vom 01.11.2026, S. 8. Wortlaut von der Mitgruenderin am 04.12.2026 mit der Juli-Fassung abgeglichen: unveraendert.' },
    { authority: 'European Commission', title: 'Territorial Scope', url: 'https://taxation-customs.ec.europa.eu/taxation/vat/vat-directive/how-does-vat-work/territorial-scope_en', provision: 'Table "EU countries", column "VAT rules apply"', kind: 'official_guidance', legal_status_as_of: '', edition: 'Webseite ohne eigenen Stand; abgerufen am 04.12.2026', last_checked: '2026-12-04', note: 'EU-Mehrwertsteuergebiet. Aus der Session gelesen am 04.12.2026; die Seite nennt keinen eigenen Stand.' },
    { authority: 'Bundesministerium der Justiz', title: 'Umsatzsteuergesetz', url: 'https://www.gesetze-im-internet.de/ustg_1980/__18k.html', provision: '§ 18k UStG', kind: 'statute', legal_status_as_of: '', edition: 'zuletzt geändert durch Art. 5 des Gesetzes vom 29.06.2026 (BGBl. 2026 I Nr. 197)', last_checked: '2026-12-04', note: 'Deutschsprachige Referenz zu IOSS.' },
    { authority: 'Bundesministerium der Justiz', title: 'Umsatzsteuergesetz', url: 'https://www.gesetze-im-internet.de/ustg_1980/__5.html', provision: '§ 5 Abs. 1 Nr. 7 UStG', kind: 'statute', legal_status_as_of: '', edition: 'zuletzt geändert durch Art. 5 des Gesetzes vom 29.06.2026 (BGBl. 2026 I Nr. 197)', last_checked: '2026-12-04', note: 'Deutschsprachige Referenz zur Einfuhrbefreiung.' },
  ],
  review: { status: 'draft' },
};

/** ENTWURF, Fassung 3 — eigener Folgepunkt, eigene Freigabe, nur Deutschland.
 *  Er erscheint nur, wenn BEIDES feststeht: Die Ware wird aus dem
 *  Drittlandsgebiet in Deutschland eingefuehrt (die deutsche Lieferadresse
 *  allein genuegt nicht), und der Lieferer oder sein Beauftragter SCHULDET die
 *  Einfuhrumsatzsteuer rechtlich (nicht: zahlt sie an den Zusteller).
 *  Fehlt eine Angabe, bleibt sie offen. Nicht auf andere Maerkte uebertragen.
 *  Fassung 3: Wird die Ware in einem anderen EU-Land eingefuehrt, entfaellt
 *  dieser Punkt — an seine Stelle tritt der Hinweis `imported_elsewhere`,
 *  damit der Wegfall nicht als Entwarnung gelesen wird. */
export const DE_IMPORT_VAT_PLACE_OF_SUPPLY: ImportFollowUpRule = {
  id: 'de-import-vat-place-of-supply',
  version: 4,
  jurisdiction: 'DE',
  title_en: 'Germany: place of supply when you owe the import VAT',
  text_en: 'For Germany, check separately whether the place of supply is in Germany because the goods are imported into Germany from outside the EU and you, or someone acting on your behalf, legally owe the import VAT. This check is specific to Germany.',
  imported_elsewhere: {
    title_en: 'Germany: place of supply when the goods are imported in another EU country',
    text_en: 'The goods are imported in another EU country and the delivery ends in Germany. Check separately where the place of supply is for this distance sale. That the import check for Germany does not apply here says nothing about German VAT in general.',
  },
  sources: [
    { authority: 'Bundesministerium der Justiz', title: 'Umsatzsteuergesetz', url: 'https://www.gesetze-im-internet.de/ustg_1980/__3.html', provision: '§ 3 Abs. 5a und 8 UStG', kind: 'statute', legal_status_as_of: '', edition: 'zuletzt geändert durch Art. 5 des Gesetzes vom 29.06.2026 (BGBl. 2026 I Nr. 197)', last_checked: '2026-12-04', note: 'Lieferort bei Einfuhr. Aus der Session nicht abrufbar; Pruefdatum der Mitgruenderin.' },
    { authority: 'Bundesministerium der Justiz', title: 'Umsatzsteuergesetz', url: 'https://www.gesetze-im-internet.de/ustg_1980/__3c.html', provision: '§ 3c Abs. 2 UStG', kind: 'statute', legal_status_as_of: '', edition: 'zuletzt geändert durch Art. 5 des Gesetzes vom 29.06.2026 (BGBl. 2026 I Nr. 197)', last_checked: '2026-12-04', note: 'Fuer den Hinweis bei Einfuhr in einem anderen EU-Land.' },
  ],
  review: { status: 'draft' },
};

/** Die Register. Ein Entwurf wirkt nicht. */
export const IMPORT_RULES: ImportRule[] = [EU_DIRECT_IMPORT_VAT_IOSS];
export const IMPORT_FOLLOW_UPS: ImportFollowUpRule[] = [DE_IMPORT_VAT_PLACE_OF_SUPPLY];

export const isDate = (v: string | undefined) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const REQUIREMENT = /\b(required|must|mandatory)\b/i;

export function sourceAndReviewErrors(sources: RuleSource[], review: ImportRule['review']): string[] {
  const errors: string[] = [];
  if (!sources.length) errors.push('sources: at least one official source');
  const draft = review.status === 'draft';
  sources.forEach((s, i) => {
    if (!s.authority.trim() || !s.provision.trim()) errors.push(`sources[${i}]: authority and provision are required`);
    if (!/^https:\/\//.test(s.url)) errors.push(`sources[${i}].url: an https link to the official source`);
    if (draft) return;
    if (!s.title.trim()) errors.push(`sources[${i}].title: required`);
    if (!isDate(s.legal_status_as_of) && !s.edition?.trim()) errors.push(`sources[${i}].legal_status_as_of: YYYY-MM-DD, or an edition`);
    if (!isDate(s.last_checked)) errors.push(`sources[${i}].last_checked: YYYY-MM-DD`);
  });
  if (!draft && (!review.reviewer?.trim() || !isDate(review.reviewed_on))) errors.push('review: a reviewed or released rule names its reviewer and the review date');
  return errors;
}

/** Formale Pruefung. Ein Entwurf darf an der Quelle offen sein; eine gepruefte
 *  oder freigegebene Regel braucht vollstaendige Quellen, Pruefer-ID und Datum. */
export function validateImportRule(r: ImportRule): string[] {
  const errors: string[] = [];
  if (!/^[a-z0-9-]+$/.test(r.id)) errors.push('id: only lowercase letters, digits and hyphens');
  if (!Number.isInteger(r.version) || r.version < 1) errors.push('version: integer >= 1');
  if (!(r.ioss_threshold.intrinsic_value_eur > 0) || !isDate(r.ioss_threshold.applicable_as_of)) errors.push('ioss_threshold: a value and the day it was last checked');
  if (!r.result.title_en.trim() || !r.result.explanation_en.trim()) errors.push('result: title and explanation are required');
  if (REQUIREMENT.test([r.result.title_en, r.result.explanation_en, ...Object.values(r.result.texts_en)].join(' '))) errors.push('result: IOSS is an option, the texts may not state a requirement');
  return [...errors, ...sourceAndReviewErrors(r.sources, r.review)];
}

export function validateImportFollowUp(r: ImportFollowUpRule): string[] {
  const errors: string[] = [];
  if (!/^[A-Z]{2}$/.test(r.jurisdiction)) errors.push('jurisdiction: one two-letter country code');
  if (!r.title_en.trim() || !r.text_en.trim() || !r.imported_elsewhere.title_en.trim() || !r.imported_elsewhere.text_en.trim()) errors.push('title and text are required');
  if (REQUIREMENT.test([r.title_en, r.text_en, r.imported_elsewhere.title_en, r.imported_elsewhere.text_en].join(' '))) errors.push('texts: a follow-up names a check, it may not state a requirement');
  return [...errors, ...sourceAndReviewErrors(r.sources, r.review)];
}

export type ShipsFrom = 'non_eu' | 'eu_stock' | 'both' | 'not_sure' | null;

/** Die Antworten, die eine Einfuhrregel lesen darf. `null` = nicht angegeben. */
export interface ImportRuleAnswers {
  offering: string[];
  customers: string;
  /** Verkaufskanaele wie im Wizard: `own-site`, `marketplaces`, … */
  channels: string[];
  currentMarkets: string[];
  plannedMarkets: string[];
  /** Woher die Bestellungen tatsaechlich versendet werden — nicht, wo Bestand
   *  liegt. `both`: nur der Direktversand-Zweig wird hier bewertet. */
  shipsFrom: ShipsFrom;
  /** Abweichender Versandweg je Markt (aktuell oder geplant). Fehlt ein
   *  Markt, gilt `shipsFrom`. */
  shipsFromByMarket?: Record<string, ShipsFrom>;
  exciseGoods: 'yes' | 'no' | 'not_sure' | null;
  /** Sachwert je Sendung in Euro, wenn bekannt; sonst die Antwort der Frage. */
  intrinsicValue: number | 'up_to_150' | 'over_150' | 'mixed' | 'not_sure' | null;
  iossUse: 'yes' | 'no' | 'not_decided' | null;
  /** Wer die Einfuhrumsatzsteuer rechtlich schuldet — nicht, wer sie zahlt. */
  importVatDebtor: 'customer' | 'seller_or_agent' | 'not_sure' | null;
  /** Fuer Sendungen nach Deutschland ohne IOSS: wo die Ware eingefuehrt wird.
   *  Das Bestimmungsland ist nicht das Einfuhrland. */
  importPlaceDE: 'germany' | 'other_eu' | 'not_sure' | null;
}

/** Der Versandursprung aus den Lagerantworten — nur dort, wo er daraus
 *  ZWINGEND folgt: Liegt aller Bestand ausserhalb der EU, kommt jede Sendung
 *  von dort; liegt aller Bestand in der EU, keine. Bei Bestand auf beiden
 *  Seiten sagt der Lagerort nichts ueber den Versandweg eines Marktes
 *  (US- und DE-Lager, Frankreich nur aus DE): `null`, es wird gefragt. */
export function shipsFromOfStock(stockCountries: string[] | null | undefined): ShipsFrom {
  if (!stockCountries?.length) return null;
  const eu = stockCountries.filter((c) => EU27.has(c)).length;
  return eu === 0 ? 'non_eu' : eu === stockCountries.length ? 'eu_stock' : null;
}

/** Der Versandweg fuer EINEN Markt. Ein Eintrag je Markt geht vor, auch wenn
 *  er `null` ist: dann ist der Weg fuer diesen Markt ausdruecklich nicht aus
 *  dem heutigen Lager ableitbar (geplanter Markt mit geplantem EU-Lager) und
 *  wird gefragt statt unterstellt. */
export const routeOf = (a: Pick<ImportRuleAnswers, 'shipsFrom' | 'shipsFromByMarket'>, country: string): ShipsFrom =>
  a.shipsFromByMarket && country in a.shipsFromByMarket ? a.shipsFromByMarket[country] : a.shipsFrom;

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
  /** `true`: IOSS ist (fuer Sendungen bis zur Schwelle) eine Option ·
   *  `false`: nach geltender Regel nicht · `null`: haengt an einer offenen Angabe. */
  ioss_option: boolean | null;
  notes: string[];
  /** Die fehlenden Angaben, die das Ergebnis aendern, je mit ihrem Satz. */
  open: Array<{ key: ImportInputKey; text: string; /** Die Maerkte, fuer die die Angabe fehlt. */ countries?: string[] }>;
  /** Eigene Pruefungen, die diese Regel nur ausloest, nicht beantwortet. */
  follow_ups: Array<{ id: ImportFollowUpRule['id']; variant: 'place_of_supply' | 'imported_elsewhere'; title: string; text: string; sources: RuleSource[] }>;
  sources: RuleSource[];
}

/** Wertet EINE Regel aus, gleich in welchem Status — fuer Tests und die
 *  Entwurfsansicht. Die Risk Map liest `importChecks`. */
export function evaluateImportRule(rule: ImportRule, a: ImportRuleAnswers, followUps: ImportFollowUpRule[] = IMPORT_FOLLOW_UPS): ImportCheck | null {
  if (!a.offering.includes('physical')) return null;
  if (a.customers !== 'consumers' && a.customers !== 'both') return null;
  // Erste Fassung: nur der eigene Shop. Reine Marktplatzverkaeufe bewertet
  // die Regel nicht; ohne Angabe zum Kanal auch nicht.
  if (!a.channels.includes('own-site')) return null;
  const current = a.currentMarkets.filter((c) => EU27.has(c));
  const planned = a.plannedMarkets.filter((c) => EU27.has(c) && !current.includes(c));
  // Je Markt zaehlt der tatsaechliche Versandweg. Versand aus EU-Bestand:
  // nicht diese Regel. Ohne Angabe auch nicht — Sitz, Lagerort und
  // Absatzmarkt allein loesen nichts aus.
  const direct = (c: string) => { const r = routeOf(a, c); return r === 'non_eu' || r === 'both'; };
  const unsure = (c: string) => routeOf(a, c) === 'not_sure';
  const countries = [...current, ...planned].filter((c) => direct(c) || unsure(c));
  if (!countries.length) return null;
  const confirmed = countries.filter(direct);
  const unsureCountries = countries.filter(unsure);

  const text = (k: ImportInputKey) => rule.inputs.find((i) => i.key === k)?.open_text_en ?? '';
  const open: ImportCheck['open'] = [];
  const miss = (k: ImportInputKey) => open.push({ key: k, text: text(k) });
  if (unsureCountries.length) open.push({ key: 'ships_from', text: text('ships_from'), countries: unsureCountries });

  const head = {
    rule_id: rule.id,
    rule_version: rule.version,
    countries,
    phase: (countries.some((c) => current.includes(c)) ? 'current' : 'planned') as ImportCheck['phase'],
    area: rule.result.area,
    priority: rule.result.priority,
    title: rule.result.title_en,
    explanation: rule.result.explanation_en,
    sources: rule.sources,
  };
  // Kein Markt mit bestaetigtem Direktversand: Nur der Versandweg ist offen.
  // Keine IOSS-Eignung unterstellt, keine weiteren Angaben verlangt.
  if (!confirmed.length) {
    return { ...head, state: 'open', ioss_option: null, notes: [rule.result.texts_en.territory_note], open, follow_ups: [] };
  }

  const limit = rule.ioss_threshold.intrinsic_value_eur;
  const v = a.intrinsicValue;
  const mixed = v === 'mixed';
  const within = typeof v === 'number' ? v <= limit : v === 'up_to_150' || mixed ? true : v === 'over_150' ? false : null;
  const excise = a.exciseGoods === 'yes' ? true : a.exciseGoods === 'no' ? false : null;

  // Eine Angabe ist nur offen, wenn sie das Ergebnis noch aendern kann:
  // der Sachwert nicht mehr bei Verbrauchsteuerware, die Verbrauchsteuer
  // nicht mehr ueber der Schwelle.
  if (within === null && excise !== true) miss('intrinsic_value');
  if (excise === null && within !== false) miss('excise_goods');
  const ioss_option = excise === true || within === false ? false : within === true && excise === false ? true : null;

  const usesIoss = ioss_option === true && a.iossUse === 'yes';
  if (ioss_option === true && (a.iossUse === null || a.iossUse === 'not_decided')) miss('ioss_use');

  // Einfuhrort und Einfuhrrolle aendern nur den deutschen Folgepunkt — und
  // nur, wo (auch) ohne IOSS eingefuehrt wird. Ein "Yes" zu IOSS deckt nur die
  // geeigneten Sendungen: Bei gemischten Werten bleibt der Punkt fuer die
  // Sendungen ueber der Schwelle bestehen.
  const withoutIoss = !usesIoss || mixed;
  const followUp = followUps.find((f) => f.jurisdiction === 'DE');
  const deRelevant = !!followUp && withoutIoss && confirmed.includes('DE');
  // Der Einfuhrort bleibt offen, auch wenn der Kunde die Einfuhrumsatzsteuer
  // schuldet: Bei Einfuhr in einem anderen EU-Land kann der Hinweis nach
  // § 3c Abs. 2 UStG trotzdem greifen (Rueckmeldung der Mitgruenderin,
  // 04.12.2026). Wer sie schuldet, aendert nur bei Einfuhr in Deutschland etwas.
  if (deRelevant && a.importPlaceDE !== 'other_eu') {
    if (a.importPlaceDE !== 'germany') miss('import_place');
    if (a.importVatDebtor !== 'seller_or_agent' && a.importVatDebtor !== 'customer') miss('import_vat_debtor');
  }

  const t = rule.result.texts_en;
  const notes: string[] = [];
  if (excise === true) notes.push(t.excise_no_ioss);
  if (ioss_option === true) notes.push(t.ioss_option);
  if (excise !== true && (within === false || mixed)) notes.push(t.over_threshold);
  if (usesIoss) notes.push(t.with_ioss);
  notes.push(t.territory_note);
  if (a.channels.includes('marketplaces')) notes.push(t.own_shop_only);
  // Zwei Versandwege fuer denselben Markt: Hier steht nur der Direktversand.
  if (confirmed.some((c) => routeOf(a, c) === 'both')) notes.push(t.eu_stock_apart);

  const follow_ups: ImportCheck['follow_ups'] = [];
  if (deRelevant && followUp && a.importPlaceDE === 'germany' && a.importVatDebtor === 'seller_or_agent') {
    follow_ups.push({ id: followUp.id, variant: 'place_of_supply', title: followUp.title_en, text: followUp.text_en, sources: followUp.sources });
  }
  // Einfuhr in einem anderen EU-Land: Der Folgepunkt entfaellt, gleich wer
  // die Einfuhrumsatzsteuer schuldet. Keine Entwarnung, ein eigener Hinweis.
  if (deRelevant && followUp && a.importPlaceDE === 'other_eu') {
    follow_ups.push({ id: followUp.id, variant: 'imported_elsewhere', title: followUp.imported_elsewhere.title_en, text: followUp.imported_elsewhere.text_en, sources: followUp.sources });
  }

  return { ...head, state: open.length ? 'open' : 'likely', ioss_option, notes, open, follow_ups };
}

/** Die Fragen, die JETZT zu stellen sind: der Versandursprung, wenn er aus
 *  den Antworten nicht hervorgeht; sonst nur, was das Ergebnis noch aendert. */
export function importQuestions(rule: ImportRule, a: ImportRuleAnswers, followUps: ImportFollowUpRule[] = IMPORT_FOLLOW_UPS): ImportRuleInput[] {
  const input = (k: ImportInputKey) => rule.inputs.filter((i) => i.key === k);
  // Der Versandweg fehlt fuer einen Markt, den die Regel sonst erfassen wuerde.
  const eu = [...a.currentMarkets, ...a.plannedMarkets].filter((c) => EU27.has(c));
  const routeMissing = eu.some((c) => routeOf(a, c) === null)
    && evaluateImportRule(rule, { ...a, shipsFrom: 'not_sure', shipsFromByMarket: undefined }, followUps) !== null;
  const check = evaluateImportRule(rule, a, followUps);
  // "Not sure" und "Not decided yet" sind gegebene Antworten: der Punkt
  // bleibt offen, die Frage wird nicht noch einmal gestellt.
  const unanswered: Record<ImportInputKey, boolean> = {
    ships_from: false,
    excise_goods: a.exciseGoods === null,
    intrinsic_value: a.intrinsicValue === null,
    ioss_use: a.iossUse === null,
    import_place: a.importPlaceDE === null,
    import_vat_debtor: a.importVatDebtor === null,
  };
  return [...(routeMissing ? input('ships_from') : []), ...(check?.open ?? []).filter((o) => unanswered[o.key]).flatMap((o) => input(o.key))];
}

export const released = <T extends { review: ImportRule['review'] }>(r: T) => r.review.status === 'released';

/** Was die Risk Map bekommt: nur aus FREIGEGEBENEN Regeln, mit nur
 *  freigegebenen Folgepunkten. */
export function importChecks(a: ImportRuleAnswers, rules: ImportRule[] = IMPORT_RULES, followUps: ImportFollowUpRule[] = IMPORT_FOLLOW_UPS, opts: { includeDrafts?: boolean } = {}): ImportCheck[] {
  // `includeDrafts` ist die Testansicht: Entwuerfe werden ausgewertet, damit
  // die Prueferin sie im Browser abnehmen kann. Nie der Normalfall.
  const live = (r: { review: ImportRule['review'] }) => released(r) || !!opts.includeDrafts;
  const fu = followUps.filter((f) => live(f) && validateImportFollowUp(f).length === 0);
  return rules
    .filter((r) => live(r) && validateImportRule(r).length === 0)
    .map((r) => evaluateImportRule(r, a, fu))
    .filter((c): c is ImportCheck => c !== null);
}

/** Bei bestaetigtem Direktversand ohne EU-Lager setzt das Zielland allein die
 *  allgemeine Zeile "VAT Registration & Filing" nicht mehr auf "likely" —
 *  aber erst, wenn eine freigegebene Einfuhrregel an ihre Stelle tritt.
 *  Andere begruendete VAT-Pflichten bleiben davon unberuehrt. */
export function destinationAloneNoLongerLikely(a: ImportRuleAnswers, rules: ImportRule[] = IMPORT_RULES, country?: string, opts: { includeDrafts?: boolean } = {}): boolean {
  const eu = country ? [country] : [...a.currentMarkets, ...a.plannedMarkets].filter((c) => EU27.has(c));
  return eu.length > 0 && eu.every((c) => routeOf(a, c) === 'non_eu') && importChecks(a, rules, [], opts).some((c) => eu.every((x) => c.countries.includes(x)));
}
