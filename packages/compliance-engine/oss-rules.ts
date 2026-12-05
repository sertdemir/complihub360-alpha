// ─── Union OSS: Fernverkaeufe aus EU-Bestand in ein anderes EU-Land ──────────
// Eigener Pruefpfad (Rueckmeldung der Mitgruenderin zur Prueffassung 3,
// 04.12.2026). Er beginnt dort, wo die Einfuhrregel aufhoert: Bestellungen
// fuer einen EU-Markt gehen aus Bestand in einem ANDEREN EU-Land an
// Privatkunden. "Kein IOSS" ist dann nicht das Ende der Pruefung.
//
// Vorgaben:
//
//  - Gefragt ist, WO die Umsatzsteuer anfaellt, und ob Union OSS als
//    MELDEOPTION in Betracht kommt. Union OSS ist nie eine Pflicht.
//  - Die Ausnahme bis 10.000 EUR netto ist EINE EU-weite Gesamtschwelle,
//    keine Schwelle je Zielland. Das laufende und das vorangegangene
//    Kalenderjahr werden je fuer sich geprueft.
//  - Die Ausnahme setzt voraus: Niederlassung in nur EINEM Mitgliedstaat, und
//    der Versand beginnt dort. Ein Lager in diesem Land allein genuegt nicht.
//  - Fehlt eine Angabe, bleibt das Ergebnis offen — aber nur, soweit die
//    Angabe fuer die Entscheidung noetig ist.
//  - Erste Fassung: nur der eigene Shop.
//  - Eigene Freigabe. Wird nicht mit der Einfuhrregel A oder ihrem
//    Folgepunkt B aktiviert.
//
// NUR FREIGEGEBENE REGELN WIRKEN. Das Register fuehrt die Regel als ENTWURF.

import { EU27 } from './eu.js';
import type { RuleSource } from './storage-rules.js';
import { EUR_LEX_VAT, REQUIREMENT, released, routeOf, sourceAndReviewErrors, type ShipsFrom } from './import-rules.js';

export type OssInputKey = 'ships_from' | 'establishment' | 'dispatch_origin' | 'threshold_previous' | 'threshold_current' | 'opted_destination';

export interface OssRuleInput {
  key: OssInputKey;
  question_en: string;
  /** Erlaeuterung unter der Frage. */
  help_en?: string;
  options: Array<{ value: string; label_en: string }>;
  /** Der Satz, mit dem die fehlende Angabe als offen genannt wird. */
  open_text_en: string;
}

export interface OssRule {
  id: string;
  version: number;
  territory: 'EU_VAT_TERRITORY';
  /** EU-weite Gesamtschwelle (netto). "Ueberschritten" heisst: mehr als dieser Betrag. */
  threshold: { net_eur: number; note: string };
  inputs: OssRuleInput[];
  result: {
    area: string;
    title_en: string;
    explanation_en: string;
    texts_en: {
      origin: string;
      destination_previous_year: string;
      destination_from_excess: string;
      opted: string;
      no_eu_establishment: string;
      non_eu_seat: string;
      opted_by_registration: string;
      registration_from_2027: string;
      several_establishments: string;
      dispatch_elsewhere: string;
      threshold_scope: string;
      union_oss: string;
      own_shop_only: string;
      /** Steht dabei, wenn derselbe Markt auch direkt aus einem Drittland beliefert wird. */
      direct_shipments_apart: string;
    };
    priority: 'critical' | 'high' | 'medium' | 'low';
  };
  sources: RuleSource[];
  review: { status: 'draft' | 'reviewed' | 'released'; reviewer?: string; reviewed_on?: string };
}

const USTG = 'zuletzt geändert durch Art. 5 des Gesetzes vom 29.06.2026 (BGBl. 2026 I Nr. 197)';
const DIRECTIVE = 'Richtlinie 2006/112/EG über das gemeinsame Mehrwertsteuersystem';

/** ENTWURF, Fassung 3 — nicht freigegeben, wirkt nicht.
 *
 *  Inhalt: Vorgaben der Mitgruenderin vom 04.12.2026. Englischer Wortlaut,
 *  Fragen, Antwortoptionen, Titel und Prioritaet stammen aus der Umsetzung und
 *  stehen mit zur Freigabe.
 *
 *  AUS DER UMSETZUNG, NICHT AUS DER VORGABE: die Antwort "In more than one EU
 *  country" bei der Niederlassung. Die Vorgabe nennt die Niederlassung in
 *  einem einzigen Mitgliedstaat als Voraussetzung der Ausnahme; dass sie bei
 *  mehreren Niederlassungen entfaellt, ist daraus abgeleitet und steht
 *  ausdruecklich zur Pruefung.
 *
 *  QUELLEN: Titel, Stand und Links wie von der Mitgruenderin genannt. Aus der
 *  Entwicklungsumgebung war keine davon lesbar. `last_checked` = 04.12.2026 ist
 *  IHR Pruefdatum fuer den Quellenabgleich — kein Freigabedatum.
 *  Den Stand der OSS-Uebersichtsseite und der Richtlinie (EU) 2025/516 hat
 *  die Mitgruenderin am 04.12.2026 nachgereicht.
 *
 *  AUS IHRER VORGABE (04.12.2026): Sitz ausserhalb der EU mit EU-Betriebsstaette
 *  faellt nicht unter die Ausnahme; eine Union-OSS-Registrierung gilt ab
 *  01.01.2027 als Wahl der Bestimmungslandbesteuerung. */
export const EU_INTRA_DISTANCE_SALES_OSS: OssRule = {
  id: 'eu-intra-distance-sales-union-oss',
  version: 3,
  territory: 'EU_VAT_TERRITORY',
  threshold: {
    net_eur: 10_000,
    note: 'Eine EU-weite Gesamtschwelle, keine Schwelle je Zielland. Zusammen zaehlen die relevanten innergemeinschaftlichen B2C-Fernverkaeufe und grenzueberschreitende Telekommunikations-, Rundfunk-, Fernseh- und elektronisch erbrachte B2C-Dienstleistungen. Ab 01.01.2027 stellt Art. 59c klar, dass nur Warenlieferungen aus dem einzigen Niederlassungsmitgliedstaat einfliessen.',
  },
  inputs: [
    {
      key: 'ships_from',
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
      key: 'establishment',
      question_en: 'Where is your business established?',
      options: [
        { value: 'one_eu', label_en: 'In one EU country only' },
        { value: 'several_eu', label_en: 'In more than one EU country' },
        { value: 'non_eu_with_eu_fe', label_en: 'Seat outside the EU, with a fixed establishment in the EU' },
        { value: 'non_eu', label_en: 'Outside the EU, with no establishment in the EU' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Where your business is established is still open. It decides whether the €10,000 exception is available.',
    },
    {
      key: 'dispatch_origin',
      question_en: 'Do these orders ship from the EU country where your business is established?',
      options: [
        { value: 'yes', label_en: 'Yes' },
        { value: 'no', label_en: 'No, from another EU country' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'It is still open whether these orders ship from the EU country where your business is established. Stock in that country alone does not settle this.',
    },
    {
      key: 'threshold_previous',
      question_en: 'In the previous calendar year, did the sales that count towards the EU-wide threshold exceed €10,000 net in total?',
      help_en: 'What counts: distance sales of goods from one EU country to consumers in other EU countries, and cross-border telecommunications, broadcasting and electronically supplied services to consumers. Goods shipped directly from outside the EU do not count. From 1 January 2027, goods count only where they ship from the one EU country in which your business is established.',
      options: [
        { value: 'not_over', label_en: 'No' },
        { value: 'over', label_en: 'Yes' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Whether the €10,000 threshold was exceeded in the previous calendar year is still open.',
    },
    {
      key: 'threshold_current',
      question_en: 'In the current calendar year so far, have the sales that count towards the EU-wide threshold exceeded €10,000 net in total?',
      help_en: 'What counts: distance sales of goods from one EU country to consumers in other EU countries, and cross-border telecommunications, broadcasting and electronically supplied services to consumers. Goods shipped directly from outside the EU do not count. From 1 January 2027, goods count only where they ship from the one EU country in which your business is established.',
      options: [
        { value: 'not_over', label_en: 'No' },
        { value: 'over', label_en: 'Yes' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Whether the €10,000 threshold has been exceeded in the current calendar year is still open.',
    },
    {
      key: 'opted_destination',
      question_en: 'Have you opted to have these sales taxed in the destination country?',
      help_en: 'From 1 January 2027, an existing registration for the Union One-Stop Shop (OSS) counts as this choice.',
      options: [
        { value: 'no', label_en: 'No' },
        { value: 'yes', label_en: 'Yes' },
        { value: 'union_oss', label_en: 'No separate choice, but registered for the Union OSS' },
        { value: 'not_sure', label_en: 'Not sure' },
      ],
      open_text_en: 'Whether you have opted for taxation in the destination country is still open.',
    },
  ],
  result: {
    area: 'tax-vat',
    title_en: 'VAT on sales from EU stock to consumers in other EU countries',
    explanation_en: 'Goods shipped from stock in one EU country to consumers in another EU country are distance sales within the EU. Where VAT is due depends on where your business is established, where the goods ship from and an EU-wide threshold of €10,000.',
    texts_en: {
      origin: 'With the conditions met and the threshold exceeded in neither the current nor the previous calendar year, VAT of the country the goods ship from generally applies.',
      destination_previous_year: 'The threshold was exceeded in the previous calendar year. For these sales, VAT of the destination country applies in the current year, also while this year\'s sales are still low.',
      destination_from_excess: 'The threshold has been exceeded in the current calendar year. VAT of the destination country applies from the sale that exceeds it.',
      opted: 'You have opted for taxation in the destination country. VAT of the destination country applies to these sales.',
      no_eu_establishment: 'The €10,000 exception is not available to a business without an establishment in the EU. VAT of the destination country generally applies from the first qualifying sale.',
      non_eu_seat: 'The €10,000 exception is not available to a business with its seat outside the EU, also where it has a fixed establishment in the EU. VAT of the destination country generally applies to these sales.',
      opted_by_registration: 'You are registered for the Union One-Stop Shop (OSS). From 1 January 2027 this registration counts as choosing taxation in the destination country. VAT of the destination country applies to these sales.',
      registration_from_2027: 'You are registered for the Union One-Stop Shop (OSS). From 1 January 2027 this registration counts as choosing taxation in the destination country.',
      several_establishments: 'The €10,000 exception is available to a business established in a single EU country. VAT of the destination country generally applies to these sales.',
      dispatch_elsewhere: 'These orders ship from an EU country other than the one where your business is established. VAT of the destination country applies. From 1 January 2027 the rules state expressly that these sales do not count towards the €10,000 threshold.',
      threshold_scope: 'The €10,000 threshold is one EU-wide total, not a threshold per destination country. It counts sales of goods to consumers in other EU countries together with cross-border telecommunications, broadcasting and electronically supplied services to consumers. The current and the previous calendar year are each looked at on their own.',
      union_oss: 'The Union One-Stop Shop (OSS) is an option for reporting the VAT of the destination countries in one return. It is a choice, not an obligation.',
      own_shop_only: 'This applies to orders through your own shop. Marketplace orders are not assessed here.',
      direct_shipments_apart: 'This covers only the orders shipped from stock inside the EU. Orders shipped directly from outside the EU are assessed separately and do not count towards the €10,000 threshold.',
    },
    priority: 'medium',
  },
  sources: [
    { authority: 'European Union', title: DIRECTIVE, url: EUR_LEX_VAT, provision: 'Directive 2006/112/EC, Art. 33(a), Art. 59c, Art. 369b', kind: 'statute', legal_status_as_of: '2025-04-14', last_checked: '2026-12-04', note: 'Lieferort bei Fernverkaeufen, Schwelle, Union OSS. Konsolidierte Fassung vom 14.04.2025.' },
    { authority: 'Bundesministerium der Justiz', title: 'Umsatzsteuergesetz', url: 'https://www.gesetze-im-internet.de/ustg_1980/__3c.html', provision: '§ 3c Abs. 1 und 4 UStG', kind: 'statute', legal_status_as_of: '', edition: USTG, last_checked: '2026-12-04', note: 'Deutschsprachige Referenz zu Lieferort und Schwelle.' },
    { authority: 'Bundesministerium der Justiz', title: 'Umsatzsteuergesetz', url: 'https://www.gesetze-im-internet.de/ustg_1980/__18j.html', provision: '§ 18j UStG', kind: 'statute', legal_status_as_of: '', edition: USTG, last_checked: '2026-12-04', note: 'Deutschsprachige Referenz zu Union OSS.' },
    { authority: 'European Commission', title: 'One Stop Shop', url: 'https://vat-one-stop-shop.ec.europa.eu/one-stop-shop_en', provision: 'Overview page', kind: 'official_guidance', legal_status_as_of: '', edition: 'Webseite ohne eigenen Versionsstand; geprüft am 04.12.2026', last_checked: '2026-12-04', note: 'Aus der Session nicht abrufbar. Dass die Seite keinen eigenen Versionsstand nennt, hat die Mitgruenderin am 04.12.2026 bestaetigt.' },
    { authority: 'European Union', title: 'Richtlinie (EU) 2025/516', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL_202500516#page=9', provision: 'Directive (EU) 2025/516, Art. 2(4), p. 9', kind: 'statute', legal_status_as_of: '2025-03-11', edition: 'vom 11.03.2025, veröffentlicht am 25.03.2025; die Änderung gilt ab 01.01.2027', last_checked: '2026-12-04', note: 'Art. 59c in der Fassung ab 01.01.2027. Stand wie von der Mitgruenderin genannt.' },
    { authority: 'European Commission', title: 'Explanatory Notes, revised for 1 January 2027', url: 'https://vat-one-stop-shop.ec.europa.eu/document/download/774b31ca-03c6-4fb1-8209-9e447aeeb1e9_en?filename=Explanatory+Notes_revised_1Jan2027_0.pdf#page=44', provision: 'Section 3.2.7a, p. 44', kind: 'official_guidance', legal_status_as_of: '2027-01-01', last_checked: '2026-12-04', note: 'Erlaeuterungen zum Stand ab 01.01.2027: Versand aus einem anderen als dem Niederlassungsmitgliedstaat zaehlt nicht zur Schwelle.' },
  ],
  review: { status: 'draft' },
};

/** Das Register. Ein Entwurf wirkt nicht. */
export const OSS_RULES: OssRule[] = [EU_INTRA_DISTANCE_SALES_OSS];

export function validateOssRule(r: OssRule): string[] {
  const errors: string[] = [];
  if (!/^[a-z0-9-]+$/.test(r.id)) errors.push('id: only lowercase letters, digits and hyphens');
  if (!Number.isInteger(r.version) || r.version < 1) errors.push('version: integer >= 1');
  if (!(r.threshold.net_eur > 0)) errors.push('threshold: a value');
  if (!r.result.title_en.trim() || !r.result.explanation_en.trim()) errors.push('result: title and explanation are required');
  if (REQUIREMENT.test([r.result.title_en, r.result.explanation_en, ...Object.values(r.result.texts_en)].join(' '))) errors.push('result: Union OSS is an option, the texts may not state a requirement');
  return [...errors, ...sourceAndReviewErrors(r.sources, r.review)];
}

type Threshold = number | 'over' | 'not_over' | 'not_sure' | null;

/** Die Antworten, die die Regel lesen darf. `null` = nicht angegeben. */
export interface OssRuleAnswers {
  offering: string[];
  customers: string;
  channels: string[];
  currentMarkets: string[];
  plannedMarkets: string[];
  /** Der tatsaechliche Versandweg, wie bei der Einfuhrregel. */
  shipsFrom: ShipsFrom;
  shipsFromByMarket?: Record<string, ShipsFrom>;
  /** EU-Laender, aus denen versendet wird, soweit bekannt. Ein Markt, der nur
   *  aus sich selbst beliefert wird, ist kein Fernverkauf. */
  euDispatchCountries: string[] | null;
  establishment: 'one_eu' | 'several_eu' | 'non_eu_with_eu_fe' | 'non_eu' | 'not_sure' | null;
  /** Beginnt der Versand im (einzigen) Mitgliedstaat der Niederlassung? */
  dispatchFromEstablishment: 'yes' | 'no' | 'not_sure' | null;
  /** EU-weite Summe netto in Euro, wenn bekannt; sonst die Antwort der Frage. */
  thresholdPreviousYear: Threshold;
  thresholdCurrentYear: Threshold;
  /** `union_oss`: keine eigene Wahl, aber fuer Union OSS registriert. Ab
   *  01.01.2027 gilt die Registrierung als Wahl (Richtlinie (EU) 2025/516). */
  optedDestination: 'yes' | 'no' | 'union_oss' | 'not_sure' | null;
}

/** Ob der Versand im Niederlassungsstaat beginnt — nur dort aus den
 *  Lagerantworten, wo es zwingend folgt. Bestand im Niederlassungsstaat UND
 *  anderswo in der EU sagt nichts: `null`, es wird gefragt. */
export function dispatchFromEstablishmentOfStock(establishmentCountry: string | null | undefined, euStockCountries: string[] | null | undefined): OssRuleAnswers['dispatchFromEstablishment'] {
  const eu = (euStockCountries ?? []).filter((c) => EU27.has(c));
  if (!establishmentCountry || !eu.length) return null;
  const home = eu.filter((c) => c === establishmentCountry).length;
  return home === eu.length ? 'yes' : home === 0 ? 'no' : null;
}

export interface OssCheck {
  rule_id: string;
  rule_version: number;
  /** Bestimmungslaender, in die aus einem anderen EU-Land geliefert wird. */
  countries: string[];
  phase: 'current' | 'planned';
  state: 'likely' | 'open';
  area: string;
  priority: OssRule['result']['priority'];
  title: string;
  explanation: string;
  /** Wo die Umsatzsteuer anfaellt: `origin` = Land des Versandbeginns ·
   *  `destination` = Bestimmungsland · `destination_from_excess` = ab dem
   *  Umsatz, der die Schwelle ueberschreitet · `null` = haengt an einer
   *  offenen Angabe. Nie eine festgestellte Pflicht. */
  taxation: 'origin' | 'destination' | 'destination_from_excess' | null;
  /** `true`: Union OSS kommt als Meldeoption in Betracht · `false`: fuer
   *  diese Verkaeufe nicht noetig (Besteuerung im Versandland) · `null`: offen. */
  union_oss_option: boolean | null;
  notes: string[];
  open: Array<{ key: OssInputKey; text: string; countries?: string[] }>;
  sources: RuleSource[];
}

/** Wertet EINE Regel aus, gleich in welchem Status. Die Risk Map liest `ossChecks`. */
/** Ab diesem Tag gilt Art. 59c in der Fassung der Richtlinie (EU) 2025/516. */
export const OSS_2027 = '2027-01-01';

export function evaluateOssRule(rule: OssRule, a: OssRuleAnswers, today: string = new Date().toISOString().slice(0, 10)): OssCheck | null {
  if (!a.offering.includes('physical')) return null;
  if (a.customers !== 'consumers' && a.customers !== 'both') return null;
  if (!a.channels.includes('own-site')) return null;
  const current = a.currentMarkets.filter((c) => EU27.has(c));
  const planned = a.plannedMarkets.filter((c) => EU27.has(c) && !current.includes(c));
  const fromEu = (c: string) => { const r = routeOf(a, c); return r === 'eu_stock' || r === 'both'; };
  const unsure = (c: string) => routeOf(a, c) === 'not_sure';
  // Kein Fernverkauf: der Markt wird nur aus sich selbst beliefert.
  const domesticOnly = (c: string) => !!a.euDispatchCountries?.length && a.euDispatchCountries.every((d) => d === c);
  const countries = [...current, ...planned].filter((c) => (fromEu(c) || unsure(c)) && !domesticOnly(c));
  if (!countries.length) return null;
  const confirmed = countries.filter(fromEu);

  const text = (k: OssInputKey) => rule.inputs.find((i) => i.key === k)?.open_text_en ?? '';
  const open: OssCheck['open'] = [];
  const miss = (k: OssInputKey) => open.push({ key: k, text: text(k) });
  const unsureCountries = countries.filter(unsure);
  if (unsureCountries.length) open.push({ key: 'ships_from', text: text('ships_from'), countries: unsureCountries });

  const t = rule.result.texts_en;
  const notes: string[] = [];
  let taxation: OssCheck['taxation'] = null;

  if (confirmed.length) {
    const limit = rule.threshold.net_eur;
    const over = (v: Threshold): boolean | null => typeof v === 'number' ? v > limit : v === 'over' ? true : v === 'not_over' ? false : null;
    if (a.establishment === 'non_eu') { taxation = 'destination'; notes.push(t.no_eu_establishment); }
    else if (a.establishment === 'non_eu_with_eu_fe') { taxation = 'destination'; notes.push(t.non_eu_seat); }
    else if (a.establishment === 'several_eu') { taxation = 'destination'; notes.push(t.several_establishments); }
    else if (a.establishment !== 'one_eu') miss('establishment');
    else if (a.dispatchFromEstablishment === 'no') { taxation = 'destination'; notes.push(t.dispatch_elsewhere); }
    else if (a.dispatchFromEstablishment !== 'yes') miss('dispatch_origin');
    else if (a.optedDestination === 'yes') { taxation = 'destination'; notes.push(t.opted); }
    else if (a.optedDestination === 'union_oss' && today >= OSS_2027) { taxation = 'destination'; notes.push(t.opted_by_registration); }
    else {
      // Vor dem 01.01.2027 ist die Registrierung allein noch keine Wahl.
      const noChoice = a.optedDestination === 'no' || a.optedDestination === 'union_oss';
      if (a.optedDestination === 'union_oss') notes.push(t.registration_from_2027);
      const prev = over(a.thresholdPreviousYear), cur = over(a.thresholdCurrentYear);
      if (prev === true) { taxation = 'destination'; notes.push(t.destination_previous_year); }
      else if (prev === null) {
        // Das Vorjahr entscheidet, ob das ganze laufende Jahr betroffen ist.
        miss('threshold_previous');
        if (cur === null) miss('threshold_current');
      }
      else if (cur === true) { taxation = 'destination_from_excess'; notes.push(t.destination_from_excess); }
      else if (cur === null) miss('threshold_current');
      else if (noChoice) { taxation = 'origin'; notes.push(t.origin); }
      else miss('opted_destination');
      notes.push(t.threshold_scope);
    }
  }

  const union_oss_option = taxation === null ? null : taxation !== 'origin';
  if (union_oss_option) notes.push(t.union_oss);
  if (a.channels.includes('marketplaces')) notes.push(t.own_shop_only);
  // Zwei Versandwege fuer denselben Markt: Hier steht nur der Versand aus EU-Bestand.
  if (confirmed.some((c) => routeOf(a, c) === 'both')) notes.push(t.direct_shipments_apart);

  return {
    rule_id: rule.id,
    rule_version: rule.version,
    countries,
    phase: countries.some((c) => current.includes(c)) ? 'current' : 'planned',
    state: open.length ? 'open' : 'likely',
    area: rule.result.area,
    priority: rule.result.priority,
    title: rule.result.title_en,
    explanation: rule.result.explanation_en,
    taxation,
    union_oss_option,
    notes,
    open,
    sources: rule.sources,
  };
}

/** Die Fragen, die JETZT zu stellen sind: nur, was das Ergebnis noch aendert.
 *  "Not sure" ist eine gegebene Antwort und wird nicht noch einmal gefragt. */
export function ossQuestions(rule: OssRule, a: OssRuleAnswers): OssRuleInput[] {
  const input = (k: OssInputKey) => rule.inputs.filter((i) => i.key === k);
  const eu = [...a.currentMarkets, ...a.plannedMarkets].filter((c) => EU27.has(c));
  const routeMissing = eu.some((c) => routeOf(a, c) === null)
    && evaluateOssRule(rule, { ...a, shipsFrom: 'not_sure', shipsFromByMarket: undefined }) !== null;
  const unanswered: Record<OssInputKey, boolean> = {
    ships_from: false,
    establishment: a.establishment === null,
    dispatch_origin: a.dispatchFromEstablishment === null,
    threshold_previous: a.thresholdPreviousYear === null,
    threshold_current: a.thresholdCurrentYear === null,
    opted_destination: a.optedDestination === null,
  };
  const check = evaluateOssRule(rule, a);
  return [...(routeMissing ? input('ships_from') : []), ...(check?.open ?? []).filter((o) => unanswered[o.key]).flatMap((o) => input(o.key))];
}

/** Was die Risk Map bekommt: nur aus FREIGEGEBENEN Regeln. */
export function ossChecks(a: OssRuleAnswers, rules: OssRule[] = OSS_RULES, opts: { includeDrafts?: boolean; today?: string } = {}): OssCheck[] {
  return rules
    .filter((r) => (released(r) || !!opts.includeDrafts) && validateOssRule(r).length === 0)
    .map((r) => evaluateOssRule(r, a, opts.today))
    .filter((c): c is OssCheck => c !== null);
}
