// Deutsche Verpackungs-EPR: die gezielten Rueckfragen an der Zeile und was
// ihre Antworten entscheiden.
//
// Grundlage ist die Entscheidungstabelle der Mitgruenderin vom 06.12.2026
// ("Herstellerverantwortung je Verpackung", "Systembeteiligung: Auswahl und
// Katalog"). Sie ist eine Logik fuer die haeufigsten Faelle, keine pauschale
// Zuordnung, und noch keine fachliche Abnahme. Drei Grundsaetze daraus:
//
//   - Ein "Nein" gilt nur fuer die konkrete Verpackung und Rolle. Es blendet
//     keine Zeile aus.
//   - Was die Tabelle nicht eindeutig abdeckt, bleibt offen — mit genau der
//     Angabe, die fehlt.
//   - Packen, Lagern, Importieren oder Versenden allein begruendet keine
//     Herstellerrolle; "wir fuegen Versandverpackung hinzu" auch nicht.
//
// Die Antworten liegen in `details.ruleInputs` unter `epr-de.<frage>`,
// Mehrfachantworten kommagetrennt. Gespeichert wird je Markt und Pflicht:
// der Praefix nennt den Markt, weitere Laender bekommen ihren eigenen.

export const EPR_DE = 'epr-de';

export type EprDeQuestionKey =
  | 'product_packaging'    // Woher kommt die Produkt-/Verkaufsverpackung
  | 'shipping_packaging'   // Woher kommt die separate Versandverpackung
  | 'packaging_types'      // Welche Verpackungsarten
  | 'direct_sales'         // Direkt an Endabnehmer oder ueber Wiederverkaeufer
  | 'shipping_same'        // Beschreiben zwei Angaben dieselbe Versandverpackung
  | 'micro_enterprise'     // Kleinstunternehmen nach EU-Definition
  | 'supplier_same_state'  // Lieferant im selben EU-Mitgliedstaat
  // Jahresmenge Verpackungen, die erstmals in Deutschland bereitgestellt
  // werden (VO (EU) 2026/2859, Bevollmaechtigter fuer Hersteller mit Sitz in
  // einem anderen EU-Mitgliedstaat)
  | 'packaging_volume'
  // Bestehende Registrierungen und Anbieterwechsel, je Pflicht getrennt
  // (Vorgabe der Mitgruenderin, 06.12.2026). Der Namensraum `epr-de` ist der
  // Markt, der Schluessel die Pflicht: gespeichert wird je Markt und Pflicht.
  | 'reg_lucid' | 'reg_system' | 'reg_representative'
  | 'switch_lucid' | 'switch_system' | 'switch_representative';

export interface EprDeQuestion {
  /** Schluessel in `details.ruleInputs`. */
  id: string;
  key: EprDeQuestionKey;
  multi: boolean;
  options: readonly string[];
  /** Antworten, die alle anderen ausschliessen. */
  exclusive: readonly string[];
}

const Q = (key: EprDeQuestionKey, multi: boolean, options: readonly string[], exclusive: readonly string[] = ['not_sure']): EprDeQuestion =>
  ({ id: `${EPR_DE}.${key}`, key, multi, options, exclusive });

export const EPR_DE_QUESTIONS: Record<EprDeQuestionKey, EprDeQuestion> = {
  product_packaging: Q('product_packaging', true, ['own_packaging', 'imported', 'direct_from_abroad', 'german_supplier', 'third_party', 'not_sure']),
  shipping_packaging: Q('shipping_packaging', true, ['own_made', 'own_brand', 'direct_from_abroad', 'bought_complete_de', 'third_party', 'not_sure']),
  packaging_types: Q('packaging_types', true, ['sales', 'outer', 'shipping_distance', 'transport_other', 'service', 'not_sure']),
  direct_sales: Q('direct_sales', false, ['direct', 'reseller', 'both', 'not_sure']),
  shipping_same: Q('shipping_same', false, ['same', 'different', 'not_sure']),
  micro_enterprise: Q('micro_enterprise', false, ['yes', 'no', 'not_sure']),
  supplier_same_state: Q('supplier_same_state', false, ['yes', 'no', 'not_sure']),
  packaging_volume: Q('packaging_volume', false, ['under_1t', '1t_or_more', 'not_sure']),
  reg_lucid: Q('reg_lucid', false, ['in_place', 'not_yet', 'not_sure']),
  reg_system: Q('reg_system', false, ['in_place', 'not_yet', 'not_sure']),
  reg_representative: Q('reg_representative', false, ['in_place', 'not_yet', 'not_sure']),
  switch_lucid: Q('switch_lucid', false, ['keep', 'switch', 'not_decided'], ['not_decided']),
  switch_system: Q('switch_system', false, ['keep', 'switch', 'not_decided'], ['not_decided']),
  switch_representative: Q('switch_representative', false, ['keep', 'switch', 'not_decided'], ['not_decided']),
};

/** Die drei deutschen Pflichten, zu denen es schon etwas geben kann. Die
 *  Mengenmeldung haengt an der Systembeteiligung und wird nicht eigens gefragt. */
export type EprDeDuty = 'lucid' | 'system' | 'representative';
export const EPR_DE_DUTY_OF_TEMPLATE: Record<string, EprDeDuty> = {
  'prod-epr': 'lucid',
  'prod-epr-system-participation': 'system',
  'prod-epr-authorized-representative': 'representative',
};
export interface EprDeRegistration { status: 'in_place' | 'not_yet' | 'not_sure' | null; handover: 'keep' | 'switch' | 'not_decided' | null }

export type Tri = 'yes' | 'no' | 'open';

export interface EprDeAnswers {
  product: string[];
  shipping: string[];
  types: string[];
  direct: string | null;
  shippingSame: string | null;
  micro: string | null;
  supplierSameState: string | null;
  /** Jahresmenge Verpackungen in Deutschland: unter einer Tonne, eine Tonne
   *  oder mehr, nicht sicher; null = nicht gefragt bzw. nicht beantwortet. */
  volume: string | null;
  /** Was es je Pflicht schon gibt und ob ein anderer Anbieter es uebernehmen
   *  soll. Eine nicht gestellte Frage heisst nicht "keine Registrierung". */
  registrations: Record<EprDeDuty, EprDeRegistration>;
}

const split = (v: unknown, q: EprDeQuestion): string[] =>
  typeof v === 'string' ? [...new Set(v.split(',').map((x) => x.trim()).filter((x) => q.options.includes(x)))] : [];

export function eprDeAnswersOf(details: unknown): EprDeAnswers {
  const d = (details && typeof details === 'object' && !Array.isArray(details) ? details : {}) as Record<string, unknown>;
  const inputs = (d.ruleInputs && typeof d.ruleInputs === 'object' && !Array.isArray(d.ruleInputs) ? d.ruleInputs : {}) as Record<string, unknown>;
  const of = (k: EprDeQuestionKey) => split(inputs[EPR_DE_QUESTIONS[k].id], EPR_DE_QUESTIONS[k]);
  return {
    product: of('product_packaging'), shipping: of('shipping_packaging'), types: of('packaging_types'),
    direct: of('direct_sales')[0] ?? null,
    shippingSame: of('shipping_same')[0] ?? null, micro: of('micro_enterprise')[0] ?? null, supplierSameState: of('supplier_same_state')[0] ?? null,
    volume: of('packaging_volume')[0] ?? null,
    registrations: Object.fromEntries((['lucid', 'system', 'representative'] as const).map((duty) => [duty, {
      status: (of(`reg_${duty}`)[0] ?? null) as EprDeRegistration['status'],
      handover: (of(`switch_${duty}`)[0] ?? null) as EprDeRegistration['handover'],
    }])) as Record<EprDeDuty, EprDeRegistration>,
  };
}

/** Die Fragen zu einer bestehenden Registrierung an EINER Zeile. Erst die
 *  Frage, ob es sie gibt; nur dann, ob sie bleiben oder uebergeben werden
 *  soll. Ein geplanter Wechsel erledigt nichts: er aendert weder die
 *  Einordnung noch den Arbeitsstand der Zeile. */
export function eprDeRegistrationQuestions(duty: EprDeDuty, a: EprDeAnswers): { ask: EprDeQuestionKey[]; answered: EprDeQuestionKey[] } {
  const r = a.registrations[duty];
  const reg = `reg_${duty}` as EprDeQuestionKey, sw = `switch_${duty}` as EprDeQuestionKey;
  if (r.status === null) return { ask: [reg], answered: [] };
  if (r.status !== 'in_place') return { ask: [], answered: [reg] };
  return r.handover === null ? { ask: [sw], answered: [reg] } : { ask: [], answered: [reg, sw] };
}

/** Eine Mehrfachantwort zur Herkunft einer Verpackung. Mehrere Antworten
 *  gelten nebeneinander: sie koennen verschiedene Produkte oder Versandwege
 *  betreffen (Klarstellung der Mitgruenderin, 06.12.2026). Ein Ja traegt die
 *  Rolle fuer den Teil, den es beschreibt — auch wenn fuer einen anderen Teil
 *  ein Dritter beteiligt ist. Ohne Ja bleibt offen, was ungeklaert ist; ein
 *  Nein gilt nur, wenn nichts anderes angegeben ist. */
function role(answers: string[], yes: readonly string[], no: readonly string[]): Tri | null {
  if (!answers.length) return null;
  if (answers.some((a) => yes.includes(a))) return 'yes';
  if (answers.every((a) => no.includes(a))) return 'no';
  return 'open';
}

export interface EprDeResult {
  /** Herstellerrolle je Verpackung; null = nicht gefragt bzw. nicht beantwortet. */
  product: Tri | null;
  shipping: Tri | null;
  /** Gibt es ueberhaupt eine separate Versandverpackung? */
  separateShipping: boolean;
  /** Fuer mindestens eine Verpackung Hersteller (yes), fuer keine (no), sonst offen. */
  producer: Tri;
  /** Ein Dritter uebernimmt einen Schritt: offen ist, was er tatsaechlich uebernimmt. */
  thirdParty: boolean;
  /** Versandverpackung unter eigener Marke vollstaendig bezogen: was dort
   *  noch zu fragen ist und was nach einem "nicht sicher" offen bleibt. */
  ownBrand: { ask: EprDeQuestionKey[]; open: Array<'shipping_same_packaging' | 'micro_enterprise_status' | 'supplier_member_state'>; exception: boolean };
  /** Die Systembeteiligung haengt noch an der offenen Rolle fuer genau die
   *  Verpackung, deren Art sie ausloesen wuerde. */
  systemAwaitsRole: boolean;
  /** Systembeteiligungspflicht. Nie "no": ohne klare Einordnung bleibt sie offen. */
  system: Tri;
  /** Offen ist die Einordnung nach dem ZSVR-Katalog bzw. § 3 Abs. 6 VerpackDG. */
  classificationOpen: boolean;
  /** Serviceverpackung: die Pflicht steht fest; offen ist nur, ob der
   *  Vorvertreiber sie schon beteiligt hat. Ein Hinweis, kein offener Punkt
   *  der Anwendbarkeit. */
  servicePriorNote: boolean;
  /** Direktvertrieb an Endabnehmer in Deutschland. */
  direct: Tri;
}

export function evaluateEprDe(a: EprDeAnswers, separateShippingAnswered: boolean): EprDeResult {
  // Wer Versandverpackung im Fernabsatz als Art nennt, hat eine.
  const separateShipping = separateShippingAnswered || a.types.includes('shipping_distance');
  const product = role(a.product, ['own_packaging', 'imported', 'direct_from_abroad'], ['german_supplier']);
  // "Unter eigener Marke in Auftrag gegeben" ist kein pauschales Ja: die
  // enge Kleinstunternehmens-Ausnahme kann die Rolle beim Lieferanten lassen.
  // Die noetigen Angaben fragen wir nicht ab — also offen.
  const ownBrand: EprDeResult['ownBrand'] = { ask: [], open: [], exception: false };
  let shipping = separateShipping ? role(a.shipping, ['own_made', 'direct_from_abroad'], ['bought_complete_de']) : null;
  if (separateShipping && shipping !== 'yes' && a.shipping.includes('own_brand')) {
    // Vorgabe vom 06.12.2026 (PPWR Art. 3 Abs. 1 Nr. 13 Buchst. b): Die
    // Ausnahme greift nur bei zweimal Ja — Kleinstunternehmen UND Lieferant
    // im selben EU-Mitgliedstaat. Dann liegt die Rolle beim Lieferanten. Ein
    // bestaetigtes Nein schliesst sie aus: regulaere Zuordnung, also Ja.
    // Fehlt eine Angabe, bleibt nur sie offen. Keine pauschale Befreiung.
    // "Vollstaendig ohne eigene Marke" und "unter eigener Marke" zugleich:
    // erst klaeren, ob beides dieselbe Verpackung beschreibt.
    const clash = a.shipping.includes('bought_complete_de');
    if (clash && a.shippingSame === null) { ownBrand.ask.push('shipping_same'); shipping = 'open'; }
    else if (clash && a.shippingSame !== 'different') { ownBrand.open.push('shipping_same_packaging'); shipping = 'open'; }
    else if (a.micro === 'no' || a.supplierSameState === 'no') shipping = 'yes';
    else if (a.micro === 'yes' && a.supplierSameState === 'yes') { ownBrand.exception = true; shipping = a.shipping.includes('third_party') || a.shipping.includes('not_sure') ? 'open' : 'no'; }
    else {
      shipping = 'open';
      if (a.micro === null) ownBrand.ask.push('micro_enterprise');
      else if (a.micro === 'not_sure') ownBrand.open.push('micro_enterprise_status');
      if (a.micro !== null && a.supplierSameState === null) ownBrand.ask.push('supplier_same_state');
      else if (a.supplierSameState === 'not_sure') ownBrand.open.push('supplier_member_state');
    }
  }
  const parts = [product, ...(separateShipping ? [shipping] : [])];
  const producer: Tri = parts.includes('yes') ? 'yes' : parts.every((p) => p === 'no') ? 'no' : 'open';
  const thirdParty = a.product.includes('third_party') || (separateShipping && a.shipping.includes('third_party'));
  // Die Art macht eine Verpackung systembeteiligungspflichtig; "Applies" fuer
  // den Nutzer gibt es erst, wenn seine Verantwortung fuer genau diese
  // Verpackung feststeht (Klarstellung vom 06.12.2026). Versandverpackung im
  // Fernabsatz haengt an der Rolle fuer die Versandverpackung,
  // Serviceverpackung an der fuer die Produkt-/Verkaufsverpackung.
  // Verkaufs-, Um- und sonstige Transportverpackung brauchen die Einordnung
  // nach dem Katalog bzw. § 3 Abs. 6.
  const ship = a.types.includes('shipping_distance');
  const service = a.types.includes('service');
  const shipYes = ship && shipping === 'yes';
  const serviceYes = service && product === 'yes';
  const system: Tri = shipYes || serviceYes ? 'yes' : 'open';
  const classified = ['sales', 'outer', 'transport_other'].some((t) => a.types.includes(t));
  return {
    product, shipping, separateShipping, producer, thirdParty, ownBrand, system,
    systemAwaitsRole: system !== 'yes' && ((ship && shipping !== 'no') || (service && product !== 'no')),
    classificationOpen: system !== 'yes' && classified,
    servicePriorNote: serviceYes,
    direct: a.direct === 'direct' || a.direct === 'both' ? 'yes' : a.direct === 'reseller' ? 'no' : 'open',
  };
}

/** Die Fragen, die an einer Zeile JETZT zu stellen sind: nur was noch nicht
 *  beantwortet ist und diese Zeile wirklich entscheidet. */
export function eprDeQuestionsFor(needs: { producer: boolean; system: boolean; direct: boolean }, a: EprDeAnswers, r: EprDeResult): EprDeQuestionKey[] {
  const out: EprDeQuestionKey[] = [];
  if (needs.producer && r.producer !== 'yes') {
    if (!a.product.length) out.push('product_packaging');
    if (r.separateShipping && !a.shipping.length) out.push('shipping_packaging');
  }
  // Die Folgefragen zur Versandverpackung unter eigener Marke, sobald die
  // Rolle dafuer diese Zeile noch entscheidet.
  if ((needs.producer && r.producer !== 'yes') || (needs.system && r.system !== 'yes' && a.types.includes('shipping_distance'))) out.push(...r.ownBrand.ask);
  if (needs.system && !a.types.length) out.push('packaging_types');
  // Die Systembeteiligung haengt an der Rolle fuer genau die Verpackung.
  if (needs.system && r.system !== 'yes') {
    if (a.types.includes('service') && !a.product.length && !out.includes('product_packaging')) out.push('product_packaging');
    if (a.types.includes('shipping_distance') && !a.shipping.length && !out.includes('shipping_packaging')) out.push('shipping_packaging');
  }
  if (needs.direct && a.direct === null) out.push('direct_sales');
  return out;
}

/** Die schon beantworteten Fragen einer Zeile — damit die Antwort dort
 *  korrigierbar bleibt, wo sie gegeben wurde. */
export function eprDeAnsweredFor(needs: { producer: boolean; system: boolean; direct: boolean }, a: EprDeAnswers, r: EprDeResult): EprDeQuestionKey[] {
  const out: EprDeQuestionKey[] = [];
  if (needs.producer && a.product.length) out.push('product_packaging');
  if (needs.producer && r.separateShipping && a.shipping.length) out.push('shipping_packaging');
  if (needs.system && a.types.length) out.push('packaging_types');
  if (needs.direct && a.direct !== null) out.push('direct_sales');
  if (needs.producer && r.separateShipping && a.shipping.includes('own_brand')) {
    if (a.shipping.includes('bought_complete_de') && a.shippingSame !== null) out.push('shipping_same');
    if (a.micro !== null) out.push('micro_enterprise');
    if (a.supplierSameState !== null) out.push('supplier_same_state');
  }
  return out;
}

/** Bevollmaechtigter fuer die Verpackungs-EPR in Deutschland nach dem Sitz
 *  des Herstellers.
 *
 *  Die Verordnung (EU) 2026/2859 (in Kraft seit 26.12.2026, Hinweis der
 *  Fachpruefung vom 28.12.2026) setzt die Pflicht nach Art. 45 Abs. 3 PPWR
 *  bis zum 1.1.2032 aus fuer Hersteller mit Sitz in einem ANDEREN
 *  EU-Mitgliedstaat, die in Deutschland je Kalenderjahr weniger als eine
 *  Tonne Verpackungen erstmals bereitstellen (einschliesslich der
 *  Verpackungen verpackter Produkte). Bei genau 1.000 kg greift sie nicht.
 *  Fuer Hersteller aus Drittstaaten aendert sich nichts. Die uebrigen
 *  Verpackungspflichten (LUCID, Systembeteiligung, Mengenmeldung) bleiben.
 *
 *  Grundsatz wie in der ganzen Datei: ohne Angabe keine Pflicht und keine
 *  Befreiung annehmen, sondern genau das fragen, was fehlt.
 *    - 'non_eu'    Sitz nur ausserhalb der EU: unveraendert.
 *    - 'mixed'     Sitze in und ausserhalb der EU: offen, welches Unternehmen
 *                  Hersteller ist; keine Mengenfrage, keine Aussetzung.
 *    - 'ask'       Sitz in einem anderen EU-Staat, Menge noch nicht gefragt.
 *    - 'suspended' unter einer Tonne: ausgesetzt bis 1.1.2032.
 *    - 'applies'   eine Tonne oder mehr: Aussetzung greift nicht.
 *    - 'volume_open' "nicht sicher": offen, genau mit dieser Angabe.
 *    - 'unknown'   Sitz nicht beantwortet: die Sitzfrage entscheidet. */
export type RepresentativeSeat = 'non_eu' | 'mixed' | 'ask' | 'suspended' | 'applies' | 'volume_open' | 'unknown';
export const REP_SUSPENDED_UNTIL = '2032-01-01';
export function representativeBySeat(seat: readonly string[], eu: ReadonlySet<string>, a: Pick<EprDeAnswers, 'volume'>): RepresentativeSeat {
  const codes = [...new Set(seat.map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c) && c !== 'DE'))];
  if (!codes.length) return 'unknown';
  const inEu = codes.filter((c) => eu.has(c));
  if (!inEu.length) return 'non_eu';
  if (inEu.length < codes.length) return 'mixed';
  if (a.volume === 'under_1t') return 'suspended';
  if (a.volume === '1t_or_more') return 'applies';
  if (a.volume === 'not_sure') return 'volume_open';
  return 'ask';
}
