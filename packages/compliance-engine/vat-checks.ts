// Die Bruecke zwischen Wizard-Antworten und den VAT-Regeln A (Einfuhr, IOSS),
// B (deutscher Lieferort, Folgepunkt von A) und C (Union OSS).
//
// Der Wizard stellt die Zusatzfragen im Lagerschritt und legt die Antworten in
// `details.ruleInputs` ab, wie bei den Lagerregeln. Die Risk Map bekommt je
// Regel eine Zeile, den Folgepunkt B als eigene Zeile.
//
// NUR FREIGEGEBENE REGELN WIRKEN. `includeDrafts` ist die Testansicht fuer die
// Abnahme im Browser: Jede Zeile daraus traegt `draft: true`, und jede Flaeche
// kennzeichnet sie als nicht freigegeben.

import { EU27 } from './eu.js';
import type { RuleSource } from './storage-rules.js';
import { storageOf, storageRuleAnswers } from './evidence.js';
import {
  IMPORT_RULES, IMPORT_FOLLOW_UPS, importChecks, importQuestions, released, routeOf, evaluateImportRule, destinationAloneNoLongerLikely,
  type ImportRuleAnswers, type ShipsFrom,
} from './import-rules.js';
import { OSS_RULES, ossChecks, ossQuestions, evaluateOssRule, dispatchFromEstablishmentOfStock, type OssRuleAnswers } from './oss-rules.js';

type Answers = { markets?: unknown; country?: unknown; details?: unknown } | null | undefined;

/** Schluessel des Versandwegs je Markt in `details.ruleInputs`: `vat-route.ships_from@FR`.
 *  Regel A und C lesen dieselbe Antwort; gefragt wird einmal. */
export const VAT_ROUTE = 'vat-route.ships_from';

const A = IMPORT_RULES[0].id;
const C = OSS_RULES[0].id;
const oneOf = <T extends string>(v: unknown, xs: readonly T[]): T | null => (xs.includes(v as T) ? (v as T) : null);

function common(answers: Answers) {
  const s = storageRuleAnswers(answers);
  const stock = storageOf(answers?.details).current.countries;
  const eu = [...s.currentMarkets, ...s.plannedMarkets].filter((c) => EU27.has(c));
  const byMarket: Record<string, ShipsFrom> = {};
  for (const c of eu) {
    const v = oneOf(s.inputs[`${VAT_ROUTE}@${c}`], ['non_eu', 'eu_stock', 'both', 'not_sure'] as const);
    if (v) byMarket[c] = v;
  }
  // Der Versandweg folgt NICHT aus dem Lagerort (Vorgabe der Mitgruenderin,
  // 08.12.2026): Dass aller Bestand in der EU oder ausserhalb liegt, belegt
  // den Weg eines Marktes nicht, etwa wenn ein Lieferant direkt an Kunden
  // versendet. Ohne eigene Antwort je Markt ist der Weg offen und wird
  // gefragt, fuer heutige Maerkte wie seit dem 06.12.2026 fuer geplante.
  // Keine der bisherigen Wizard-Antworten belegt ihn eindeutig, deshalb gibt
  // es keine Vorbelegung.
  return { s, stock, shipsFrom: null as ShipsFrom, shipsFromByMarket: byMarket };
}

/** Die Wizard-Antworten in der Form, die Regel A lesen darf. */
export function importRuleAnswersOf(answers: Answers): ImportRuleAnswers {
  const { s, shipsFrom, shipsFromByMarket } = common(answers);
  const i = (k: string) => s.inputs[`${A}.${k}`];
  return {
    offering: s.offering, customers: s.customers, channels: s.channels,
    currentMarkets: s.currentMarkets, plannedMarkets: s.plannedMarkets,
    shipsFrom, shipsFromByMarket,
    exciseGoods: oneOf(i('excise_goods'), ['yes', 'no', 'not_sure'] as const),
    intrinsicValue: oneOf(i('intrinsic_value'), ['up_to_150', 'over_150', 'mixed', 'not_sure'] as const),
    iossUse: oneOf(i('ioss_use'), ['yes', 'no', 'not_decided'] as const),
    importVatDebtor: oneOf(i('import_vat_debtor'), ['customer', 'seller_or_agent', 'not_sure'] as const),
    importPlaceDE: oneOf(i('import_place'), ['germany', 'other_eu', 'not_sure'] as const),
  };
}

/** Die Wizard-Antworten in der Form, die Regel C lesen darf. Die Niederlassung
 *  folgt aus der Sitzantwort nur dort, wo sie eindeutig ist: ein EU-Land, oder
 *  mehrere EU-Laender, oder ausschliesslich Laender ausserhalb der EU. Bei
 *  einer Mischung (Sitz ausserhalb der EU mit EU-Betriebsstaette oder
 *  umgekehrt) sagt die Laenderliste es nicht: dann wird gefragt. */
export function ossRuleAnswersOf(answers: Answers): OssRuleAnswers {
  const { s, stock, shipsFrom, shipsFromByMarket } = common(answers);
  const i = (k: string) => s.inputs[`${C}.${k}`];
  const est = s.establishment ?? [];
  const inEu = est.filter((c) => EU27.has(c));
  const derived: OssRuleAnswers['establishment'] = !est.length ? null
    : inEu.length === est.length ? (est.length === 1 ? 'one_eu' : 'several_eu')
    : inEu.length === 0 ? 'non_eu' : null;
  const establishment = derived ?? oneOf(i('establishment'), ['one_eu', 'several_eu', 'non_eu_with_eu_fe', 'non_eu', 'not_sure'] as const);
  const euStock = stock.filter((c) => EU27.has(c));
  const home = inEu.length === 1 ? inEu[0] : null;
  return {
    offering: s.offering, customers: s.customers, channels: s.channels,
    currentMarkets: s.currentMarkets, plannedMarkets: s.plannedMarkets,
    shipsFrom, shipsFromByMarket,
    euDispatchCountries: euStock.length ? euStock : null,
    establishment,
    dispatchFromEstablishment: dispatchFromEstablishmentOfStock(home, euStock) ?? oneOf(i('dispatch_origin'), ['yes', 'no', 'not_sure'] as const),
    thresholdPreviousYear: oneOf(i('threshold_previous'), ['over', 'not_over', 'not_sure'] as const),
    thresholdCurrentYear: oneOf(i('threshold_current'), ['over', 'not_over', 'not_sure'] as const),
    optedDestination: oneOf(i('opted_destination'), ['yes', 'no', 'union_oss', 'not_sure'] as const),
  };
}

/** Eine Zusatzfrage fuer den Wizard. `id` ist der Schluessel in `details.ruleInputs`. */
export interface VatQuestion {
  id: string;
  rule_id: string;
  /** Der Markt, fuer den gefragt wird (nur beim Versandweg). */
  country?: string;
  question: string;
  help?: string;
  options: Array<{ value: string; label_en: string }>;
  /** Die Frage stammt aus einer nicht freigegebenen Regel (Testansicht). */
  draft: boolean;
}

/** Die Fragen, die JETZT zu stellen sind. Der Versandweg je Markt zuerst und
 *  nur einmal, auch wenn beide Regeln ihn brauchen. */
export function vatQuestionsFor(answers: Answers, opts: { includeDrafts?: boolean } = {}): VatQuestion[] {
  const live = (r: { review: { status: string } }) => released(r as never) || !!opts.includeDrafts;
  const out: VatQuestion[] = [];
  const ia = importRuleAnswersOf(answers), oa = ossRuleAnswersOf(answers);
  const eu = [...ia.currentMarkets, ...ia.plannedMarkets].filter((c) => EU27.has(c));
  const rules = [
    ...IMPORT_RULES.filter(live).map((r) => ({ r, qs: importQuestions(r, ia, IMPORT_FOLLOW_UPS.filter(live)) })),
    ...OSS_RULES.filter(live).map((r) => ({ r, qs: ossQuestions(r, oa) })),
  ];
  for (const { r, qs } of rules) {
    const draft = !released(r);
    for (const q of qs) {
      if (q.key === 'ships_from') {
        for (const c of eu) {
          const id = `${VAT_ROUTE}@${c}`;
          if (routeOf(ia, c) === null && !out.some((x) => x.id === id)) out.push({ id, rule_id: r.id, country: c, question: q.question_en, help: q.help_en, options: q.options, draft });
        }
      } else out.push({ id: `${r.id}.${q.key}`, rule_id: r.id, question: q.question_en, help: q.help_en, options: q.options, draft });
    }
  }
  return out;
}

/** Der Versandweg je Markt als Rueckfrage an der Risk-Map-Zeile (Vorgabe der
 *  Mitgruenderin, 08.12.2026). `ask`: Maerkte, deren Weg fehlt und den eine
 *  wirksame Regel braucht. `answered`: Maerkte mit gegebener Antwort, dort
 *  korrigierbar. Liest keine wirksame Regel den Weg (alle Entwurf, keine
 *  Testansicht, oder der Fall liegt ausserhalb der Regeln), bleibt beides
 *  leer: Es wird nichts gefragt, was am Ergebnis nichts aendert. */
export function vatRouteAsksFor(answers: Answers, opts: { includeDrafts?: boolean } = {}): { ask: string[]; answered: string[] } {
  const live = (r: { review: { status: string } }) => released(r as never) || !!opts.includeDrafts;
  const ia = importRuleAnswersOf(answers), oa = ossRuleAnswersOf(answers);
  const eu = [...new Set([...ia.currentMarkets, ...ia.plannedMarkets].filter((c) => EU27.has(c)))];
  const unsure = Object.fromEntries(eu.map((c) => [c, 'not_sure' as ShipsFrom]));
  const read = (c: string) =>
    IMPORT_RULES.filter(live).some((r) => evaluateImportRule(r, { ...ia, shipsFromByMarket: unsure }, [])?.countries.includes(c))
    || OSS_RULES.filter(live).some((r) => evaluateOssRule(r, { ...oa, shipsFromByMarket: unsure })?.countries.includes(c));
  const relevant = eu.filter(read);
  return { ask: relevant.filter((c) => routeOf(ia, c) === null), answered: relevant.filter((c) => routeOf(ia, c) !== null) };
}

/** Eine Zeile fuer Risk Map und Export. Nie eine festgestellte Pflicht. */
export interface VatCheckRow {
  key: string;
  rule_id: string;
  rule_version: number;
  countries: string[];
  phase: 'current' | 'planned';
  state: 'likely' | 'open';
  priority: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  explanation: string;
  notes: string[];
  /** Die fehlenden Angaben, die das Ergebnis aendern, als fertige Saetze. */
  open: string[];
  sources: RuleSource[];
  /** Aus einer nicht freigegebenen Regel (Testansicht). */
  draft: boolean;
}

export function vatChecksFor(answers: Answers, opts: { includeDrafts?: boolean; today?: string } = {}): VatCheckRow[] {
  const draftOf = (id: string) => ![...IMPORT_RULES, ...IMPORT_FOLLOW_UPS, ...OSS_RULES].some((r) => r.id === id && released(r));
  const openText = (o: { text: string; countries?: string[] }) => (o.countries?.length ? `${o.text} (${o.countries.join(', ')})` : o.text);
  const rows: VatCheckRow[] = [];
  for (const c of importChecks(importRuleAnswersOf(answers), IMPORT_RULES, IMPORT_FOLLOW_UPS, opts)) {
    rows.push({ key: c.rule_id, rule_id: c.rule_id, rule_version: c.rule_version, countries: c.countries, phase: c.phase, state: c.state, priority: c.priority, title: c.title, explanation: c.explanation, notes: c.notes, open: c.open.map(openText), sources: c.sources, draft: draftOf(c.rule_id) });
    for (const f of c.follow_ups) {
      const rule = IMPORT_FOLLOW_UPS.find((r) => r.id === f.id);
      rows.push({ key: `${f.id}:${f.variant}`, rule_id: f.id, rule_version: rule?.version ?? 0, countries: rule ? [rule.jurisdiction] : [], phase: c.phase, state: 'likely', priority: c.priority, title: f.title, explanation: f.text, notes: [], open: [], sources: f.sources, draft: draftOf(f.id) });
    }
  }
  for (const c of ossChecks(ossRuleAnswersOf(answers), OSS_RULES, opts)) {
    rows.push({ key: c.rule_id, rule_id: c.rule_id, rule_version: c.rule_version, countries: c.countries, phase: c.phase, state: c.state, priority: c.priority, title: c.title, explanation: c.explanation, notes: c.notes, open: c.open.map(openText), sources: c.sources, draft: draftOf(c.rule_id) });
  }
  return rows;
}

/** Der offene Punkt, den die allgemeine VAT-Zeile dann nennt (`why.ask.<key>`). */
export const VAT_BASIS_BEYOND_DESTINATION = 'vat_basis_beyond_destination';

/** Die allgemeine Zeile "VAT Registration & Filing" ist nicht allein wegen des
 *  Ziellands "likely" (Rueckmeldung der Mitgruenderin, 05.12.2026): Wird ein
 *  Land ausschliesslich direkt aus einem Drittland beliefert und bewertet die
 *  Einfuhrregel genau diesen Fall, bleibt die Zeile sichtbar, aber offen.
 *
 *  Unberuehrt bleiben: eine Zeile, die wegen des Sitzes dasteht; ein Land, in
 *  dem das Unternehmen niedergelassen ist; ein Land mit eigenem Lagerbestand;
 *  jede Zeile, die schon "confirmed" oder "open" ist. Ergibt sich aus anderen
 *  Angaben eine Registrierungspflicht, traegt die Zeile sie weiter. */
export function genericVatRowOpenByDirectImport(
  answers: Answers,
  row: { id: string; basis?: string | null; markets: string[]; state: string },
  opts: { includeDrafts?: boolean } = {},
): boolean {
  if (row.id !== 'tax-vat-registration' || row.state !== 'likely' || row.basis === 'establishment' || !row.markets.length) return false;
  const { s, stock } = common(answers);
  const ia = importRuleAnswersOf(answers);
  const est = s.establishment ?? [];
  return row.markets.every((c) => !est.includes(c) && !stock.includes(c) && destinationAloneNoLongerLikely(ia, IMPORT_RULES, c, opts));
}
