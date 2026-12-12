// ─── Passung je Leistung und Markt (Wizard Build 2) ──────────────────────────
//
// Bis 10.12.2026 rechnete die Suche auf Ebene des Bereichs und des ersten
// Markts: ein Anbieter mit einer Freigabe fuer "VAT returns" in Deutschland
// galt als Treffer fuer "Tax" insgesamt, auch wenn der Nutzer eine
// Registrierung in Frankreich angefragt hatte (Befund der Fachpruefung auf
// Beta ff8964b6). Hier wird je angefragter Leistung und je geprueftem Markt
// gefragt: Gibt es dafuer eine freigegebene Zeile in
// `matchable_provider_services`?
//
// Drei Zustaende, nie zwei:
//   - abgedeckt:      freigegebene Zeile fuer genau diesen Code in diesem Markt
//   - nicht abgedeckt: keine solche Zeile
//   - nicht einzeln pruefbar: fuer die Antwort gibt es (noch) keinen
//     Leistungscode. Sie zaehlt dann weder als abgedeckt noch als Luecke, und
//     die Oberflaeche sagt das dazu. Eine Laenderfreigabe allein ist nie eine
//     bestaetigte Leistung (Vorgabe der Fachpruefung, 10.12.2026).
//
// Dazu ein vierter Fall je Zelle (Befund auf Staging 30bc279d): der Anbieter
// ist in dem Markt fuer den BEREICH freigegeben (Zeile mit dem Code des
// Bereichs), aber nicht fuer die einzelne Leistung. Das ist weder ein Haken
// noch eine Luecke: "fuer den Bereich freigegeben, Leistung nicht einzeln
// bestaetigt". In die Zahl geht eine solche Zelle NICHT als bestaetigt ein
// (Vorgabe der Fachpruefung, 10.12.2026): der Wert misst den bestaetigten
// Anteil des Angefragten. Dass es keine bestaetigte Luecke ist, sagt die
// Oberflaeche. Eine Freigabe fuer eine ANDERE Leistung desselben Bereichs
// zaehlt dafuer nicht.
//
// ZUORDNUNG ANTWORT → CODE: nur von der Fachpruefung bestaetigte Eintraege.
// Die Datei ist die einzige Stelle dieser Zuordnung.

export interface ServiceAsk {
  /** Bereich (Slug des Wizards, zugleich `area_code` der View). */
  area: string;
  /** Karte der Question Bank, deren Antwort die Leistung nennt. */
  card: string;
  /** Die gewaehlte Antwort. */
  option: string;
  /** Leistungscode aus `service_categories`; null = nicht einzeln pruefbar. */
  code: string | null;
  /** Logistik: die fuer GENAU diese Leistung genannten Laender. */
  countries?: string[];
  /** Logistik: die Leistung hat eine eigene Laenderfrage, und sie ist offen. */
  country_open?: true;
  /** Paket und Fracht: es zaehlt die Strecke, und Anbieter hinterlegen
   *  Herkunft und Ziel nicht — nie als bestaetigt anzeigen. */
  route?: true;
  /** Die genannten gerichteten Strecken dieser Leistung (G02). */
  routes?: Array<{ from: string; to: string }>;
}

/** Logistik (Vorgabe der Fachpruefung, 12.12.2026): jede Leistung hat ihr
 *  eigenes Land. G07 ist das Lagerland; jede weitere Leistung fragt ueber
 *  `GL_<antwort>`. Nichts wird vom Lagerland oder von den Maerkten uebernommen. */
const LOGISTICS_COUNTRY_CARD = (card: string, option: string): string | null => {
  if (card === 'G01' && option === 'shipping_freight') return null;
  if ((card === 'G01' && option === 'warehousing_fulfillment') || (card === 'G06' && option === 'storage')) return 'G07';
  return `GL_${option}`;
};

/** Je Bereich die Karte, die nach der gewuenschten Leistung fragt. */
export const SERVICE_CARD: Record<string, string> = {
  'tax-vat': 'T01',
  'product-packaging': 'E06',
  'data-privacy': 'D01',
  'marketing-seo': 'M01',
  'corporate-structure': 'C01',
  'product-compliance': 'R01',
  'logistics-customs': 'G01',
  'legal-advisory': 'J01',
  'environment': 'H03',
};

/** Antworten, die keine Leistung nennen. */
const NO_SERVICE = new Set(['not_sure']);

// Stand 10.12.2026 (Rueckmeldung der Fachpruefung): bestaetigt ist genau
// EINE Zuordnung. Alle anderen Antworten bleiben ohne Code und erscheinen als
// "nicht einzeln geprueft" — bei Sammelantworten entscheidet erst die konkrete
// Folgeantwort (eine neue Verpackungsregistrierung ist keine Aenderung oder
// Schliessung, eine Produktmeldung kein Rueckruf, eine Ursprungsfrage keine
// Zolltarifklassifizierung). Neue Eintraege nur nach Bestaetigung.
export const OPTION_TO_CODE: Record<string, Record<string, string>> = {
  T01: {
    // Nur wenn T03 ausdruecklich VAT/GST nennt (siehe taxIsVat).
    tax_registration: 'tax-vat.registrations',
  },
};

type Answers = Record<string, unknown> | null | undefined;

const optionsOf = (answers: Answers, card: string): string[] => {
  const v = answers && typeof answers === 'object' ? (answers as Record<string, unknown>)[card] : undefined;
  return Array.isArray(v) ? v.filter((o): o is string => typeof o === 'string') : [];
};

/** Die Codes des Bereichs Tax sind Umsatzsteuer-Leistungen. Nennt T03 eine
 *  andere Steuerart und keine Umsatzsteuer, passt keiner davon. Ohne Antwort
 *  auf T03 bleibt die Steuerart offen — auch dann kein Code. */
const taxIsVat = (answers: Answers) => optionsOf(answers, 'T03').includes('vat_gst');

/** Gerichtete Strecken einer Streckenfrage (`@DE>UK`): Paare, nie zwei Listen. */
const routesOf = (answers: Answers, card: string): Array<{ from: string; to: string }> =>
  optionsOf(answers, card).filter((o) => /^@[A-Z]{2}>[A-Z]{2}$/.test(o)).map((o) => ({ from: o.slice(1, 3), to: o.slice(4, 6) }));

const countriesOf = (answers: Answers, card: string): string[] =>
  optionsOf(answers, card).filter((o) => /^@[A-Z]{2}$/.test(o)).map((o) => o.slice(1));

/** Company (Vorgabe der Fachpruefung, 12.12.2026): Registrierungsadresse und
 *  Registered Agent sind ZWEI Leistungen mit je eigenem Land — "Both" zaehlt
 *  nie als eine. Auch die Schliessung traegt ihr eigenes Land. Kein Land wird
 *  von einer anderen Leistung uebernommen. Codes bleiben offen, bis die
 *  Zuordnung bestaetigt ist. */
function companyAsks(area: string, card: string, option: string, answers: Answers): ServiceAsk[] {
  const own = (c: string, o: string, cc: string): ServiceAsk => {
    const countries = countriesOf(answers, cc);
    return { area, card: c, option: o, code: null, ...(countries.length ? { countries } : { country_open: true as const }) };
  };
  if (option === 'close_a_company') return [own(card, option, 'CL_close_a_company')];
  if (option !== 'company_filings_and_ongoing_support') return [{ area, card, option, code: null }];
  const parts = optionsOf(answers, 'C10').filter((o) => !NO_SERVICE.has(o));
  if (!parts.length) return [{ area, card, option, code: null }];
  const out: ServiceAsk[] = [];
  for (const part of parts) {
    if (part !== 'registered_address_or_agent_services') { out.push({ area, card: 'C10', option: part, code: null }); continue; }
    const which = optionsOf(answers, 'C13')[0];
    const list = which === 'both' ? ['registered_address', 'registered_agent'] : which === 'registered_address' || which === 'registered_agent' ? [which] : [];
    if (!list.length) { out.push({ area, card: 'C10', option: part, code: null }); continue; }
    for (const o of list) out.push(own('C13', o, `CL_${o}`));
  }
  return out;
}

/** Was der Nutzer je gewaehltem Bereich als Leistung genannt hat. */
export function requestedServices(areas: string[], answers: Answers): ServiceAsk[] {
  const out: ServiceAsk[] = [];
  for (const area of areas) {
    const card = SERVICE_CARD[area];
    if (!card) continue;
    for (const option of optionsOf(answers, card)) {
      if (NO_SERVICE.has(option)) continue;
      let code: string | null = OPTION_TO_CODE[card]?.[option] ?? null;
      if (card === 'T01' && code && !taxIsVat(answers)) code = null;
      if (area === 'corporate-structure') { out.push(...companyAsks(area, card, option, answers)); continue; }
      if (area !== 'logistics-customs') { out.push({ area, card, option, code }); continue; }
      // "Warehousing/fulfillment" ist eine Sammelantwort: nennt G06 die
      // einzelnen Leistungen, zaehlen sie — jede mit ihrem eigenen Land.
      const parts = option === 'warehousing_fulfillment' ? optionsOf(answers, 'G06').filter((o) => !NO_SERVICE.has(o)) : [];
      const list = parts.length ? parts.map((o) => ({ card: 'G06', option: o })) : [{ card, option }];
      for (const it of list) {
        const cc = LOGISTICS_COUNTRY_CARD(it.card, it.option);
        if (!cc) {
          // Paket und Fracht sind nicht austauschbar: nennt G04 die Art, steht
          // jede mit IHREN Strecken da. Sonst bleibt es bei der Sammelantwort.
          const kinds = optionsOf(answers, 'G04').flatMap((o) => (o === 'both' ? ['parcel_courier', 'freight'] : o === 'parcel_courier' || o === 'freight' ? [o] : []));
          if (!kinds.length) { out.push({ area, ...it, code: null, route: true }); continue; }
          for (const kind of kinds) {
            const routes = routesOf(answers, kind === 'parcel_courier' ? 'G02_parcel' : 'G02_freight');
            out.push({ area, card: 'G04', option: kind, code: null, route: true, ...(routes.length ? { routes } : {}) });
          }
          continue;
        }
        const countries = countriesOf(answers, cc);
        out.push({ area, ...it, code: null, ...(countries.length ? { countries } : { country_open: true as const }) });
      }
    }
  }
  return out;
}

/** Je Bereich die Laenderfrage(n) der Question Bank: "In welchen Laendern
 *  brauchen Sie das?" Nennt der Nutzer dort Laender, wird die Leistung dieses
 *  Bereichs gegen DIESE Laender geprueft statt gegen die Maerkte der Anfrage
 *  (Beta-Feedback 11.12.2026: Lager im einen Land, Registrierung im anderen).
 *  Ein Eintrag mit `prefix` meint alle Karten, deren Kennung so beginnt
 *  (Recht: eine Laenderfrage je Thema).
 *
 *  Logistik: das Lagerland (G07) und die Laender der einzelnen Leistungen
 *  (`GL_…`). Der Bereich wird gegen alle genannten Laender geprueft, damit
 *  ein Anbieter mit Freigabe nur im Lagerland nicht als vollstaendig gilt. */
export const AREA_COUNTRY_CARDS: Record<string, Array<{ card: string; prefix?: true }>> = {
  'tax-vat': [{ card: 'T02' }],
  'product-packaging': [{ card: 'E05' }],
  'data-privacy': [{ card: 'D04' }],
  'marketing-seo': [{ card: 'M03' }],
  'corporate-structure': [{ card: 'C02' }, { card: 'C07' }, { card: 'CL_', prefix: true }],
  'product-compliance': [{ card: 'R03' }],
  'legal-advisory': [{ card: 'J02_', prefix: true }],
  'logistics-customs': [{ card: 'G07' }, { card: 'GL_', prefix: true }],
  'environment': [{ card: 'H02' }],
};

/** Die je Bereich ausdruecklich genannten Laender (`@DE`). Bereiche ohne
 *  genanntes Land fehlen. */
export function namedCountries(areas: string[], answers: Answers): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const all = answers && typeof answers === 'object' ? Object.keys(answers as Record<string, unknown>) : [];
  for (const area of areas) {
    const cards = (AREA_COUNTRY_CARDS[area] ?? []).flatMap((c) => (c.prefix ? all.filter((k) => k.startsWith(c.card)) : [c.card]));
    const codes = [...new Set(cards.flatMap((c) => optionsOf(answers, c)).filter((o) => /^@[A-Z]{2}$/.test(o)).map((o) => o.slice(1)))];
    if (codes.length) out[area] = codes;
  }
  return out;
}

/** Angaben, die der Nutzer macht und die Anbieter bei uns nicht hinterlegen:
 *  Personengruppe, Dokumentart, Produktgruppe, Vertragsart. Sie lassen sich
 *  nicht pruefen und stehen deshalb getrennt — eine bestaetigte Leistung sagt
 *  nichts darueber, und daraus entsteht kein vollstaendiger Treffer. */
export const UNCHECKED_CARDS: Record<string, string[]> = {
  'data-privacy': ['D02', 'D07'],
  'product-compliance': ['R02'],
  'environment': ['H01'],
  'legal-advisory': ['J06'],
};
const NO_ATTRIBUTE = new Set(['not_sure', 'more_product_types']);
export function uncheckedAttributes(areas: string[], answers: Answers): Array<{ area: string; card: string; options: string[] }> {
  const out: Array<{ area: string; card: string; options: string[] }> = [];
  for (const area of areas) for (const card of UNCHECKED_CARDS[area] ?? []) {
    const options = optionsOf(answers, card).filter((o) => !NO_ATTRIBUTE.has(o));
    if (options.length) out.push({ area, card, options });
  }
  return out;
}

interface Row {
  provider_key: string;
  country_code: string | null;
  area_code?: string | null;
  service_code?: string | null;
}

export interface FitItem {
  /** 'service': je Leistungscode geprueft. 'area': im Bereich nennt keine
   *  Antwort eine pruefbare Leistung — dann zaehlt die Freigabe im Bereich. */
  kind: 'service' | 'area';
  area: string;
  card?: string;
  option?: string;
  /** Die angefragten Maerkte, in denen der Anbieter das freigegeben hat. */
  markets: string[];
  /** Nur bei 'service': Maerkte mit Freigabe fuer den Bereich, aber nicht
   *  fuer diese Leistung. Nie zugleich in `markets`. */
  area_markets?: string[];
  /** Die Laender, gegen die dieser Eintrag geprueft wurde — nur gesetzt, wenn
   *  der Nutzer fuer den Bereich eigene Laender genannt hat und sie von den
   *  Maerkten der Anfrage abweichen. */
  asked?: string[];
}

export interface ProviderFit {
  /** Die angefragten Maerkte mit irgendeiner Freigabe dieses Anbieters. */
  markets_covered: string[];
  items: FitItem[];
  /** Genannte Leistungen ohne Code: weder abgedeckt noch Luecke. */
  unverified: Array<{ area: string; card: string; option: string; countries?: string[]; country_open?: true; route?: true; routes?: Array<{ from: string; to: string }> }>;
  cells_total: number;
  cells_covered: number;
}

/**
 * Passung eines Anbieters. `rows` sind SEINE Zeilen der View.
 * `markets` leer (kein bekanntes Land in der Anfrage): es gibt keinen Markt
 * zu treffen; geprueft wird dann nur, ob es die Freigabe irgendwo gibt.
 */
export function providerFit(rows: Row[], markets: string[], areas: string[], asks: ServiceAsk[], perArea: Record<string, string[]> = {}): ProviderFit {
  const anyMarket = markets.length === 0;
  const named = new Set(Object.values(perArea).flat());
  const inScope = rows.filter((r) => anyMarket || (r.country_code != null && (markets.includes(r.country_code) || named.has(r.country_code))));
  const base = anyMarket ? ['*'] : markets;
  const hit = (m: string, test: (r: Row) => boolean) =>
    inScope.some((r) => (m === '*' || r.country_code === m) && test(r));
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

  const items: FitItem[] = [];
  let cells_total = 0;
  for (const area of areas) {
    // Eigene Laender des Bereichs gehen vor die Maerkte der Anfrage.
    const own_ = perArea[area];
    const cols = own_?.length ? own_ : base;
    const asked = own_?.length && !same(own_, markets) ? { asked: own_ } : {};
    const coded = asks.filter((a) => a.area === area && a.code);
    if (coded.length) {
      for (const a of coded) {
        const own = cols.filter((m) => hit(m, (r) => r.service_code === a.code));
        const viaArea = cols.filter((m) => !own.includes(m) && hit(m, (r) => r.service_code === area));
        items.push({ kind: 'service', area, card: a.card, option: a.option, markets: own, area_markets: viaArea, ...asked });
        cells_total += cols.length;
      }
    } else {
      items.push({ kind: 'area', area, markets: cols.filter((m) => hit(m, (r) => r.area_code === area)), ...asked });
      cells_total += cols.length;
    }
  }
  // Nur bestaetigte Zellen zaehlen. Eine Bereichsfreigabe ohne bestaetigte
  // Leistung zaehlt nicht mit.
  const cells_covered = items.reduce((n, i) => n + i.markets.length, 0);
  return {
    markets_covered: anyMarket ? [] : markets.filter((m) => inScope.some((r) => r.country_code === m)),
    // Ohne bekanntes Land gibt es keinen Markt zu nennen — ausser der Nutzer
    // hat fuer den Bereich selbst Laender genannt.
    items: anyMarket ? items.map((i) => (i.asked ? i : { ...i, markets: [], ...(i.area_markets ? { area_markets: [] } : {}) })) : items,
    unverified: asks.filter((a) => !a.code).map(({ code: _code, ...rest }) => rest),
    cells_total,
    cells_covered,
  };
}

/**
 * Relevanz 0..1. Dieselbe Form wie bisher — 60 % Markt, 40 % Angefragtes —,
 * nur je Markt und je Leistung gezaehlt statt "erster Markt" und "Bereich":
 *
 *   0.6 × (abgedeckte Maerkte / angefragte Maerkte)
 * + 0.4 × (bestaetigte Zellen / alle Zellen aus Angefragtem × Maerkten)
 *
 * Eine Zelle mit Bereichsfreigabe, aber ohne bestaetigte Leistung zaehlt nicht
 * als bestaetigt.
 *
 * Mit einem Markt und ohne genannte Leistung ist das exakt die alte Rechnung.
 * Ohne angefragten Bereich bleibt es beim alten halben Anteil fuer "hat
 * ueberhaupt etwas freigegeben".
 */
export function relevanceOf(fit: ProviderFit, markets: string[], hasAnyArea: boolean): number {
  const marketShare = markets.length ? fit.markets_covered.length / markets.length : 0;
  const overlap = fit.cells_total ? fit.cells_covered / fit.cells_total : (hasAnyArea ? 0.5 : 0);
  return 0.6 * marketShare + 0.4 * overlap;
}

/** Ein bestaetigter Treffer (Vorgabe der Fachpruefung, 12.12.2026): der
 *  Anbieter hat mindestens EINE konkret angefragte Leistung in mindestens
 *  einem der dafuer genannten Laender freigegeben. Eine Freigabe fuer den
 *  Bereich allein ist kein Treffer, sondern eine Option. */
export const isConfirmedMatch = (fit: ProviderFit): boolean =>
  fit.items.some((i) => i.kind === 'service' && i.markets.length > 0);

/** Vollstaendiger Treffer: JEDE konkret angefragte Leistung ist in JEDEM dafuer
 *  genannten Land bestaetigt, und es bleibt keine genannte Leistung ungeprueft.
 *  Alles andere mit mindestens einer bestaetigten Zelle ist ein Teiltreffer
 *  (Vorgabe der Fachpruefung, 12.12.2026). */
export function isFullMatch(fit: ProviderFit, markets: string[]): boolean {
  const services = fit.items.filter((i) => i.kind === 'service');
  if (!services.length || fit.unverified.length) return false;
  return services.every((i) => { const req = i.asked ?? markets; return req.length > 0 && i.markets.length === req.length; });
}
