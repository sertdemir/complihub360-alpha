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
// bestaetigt". In die Zahl geht eine solche Zelle halb ein. Eine Freigabe
// fuer eine ANDERE Leistung desselben Bereichs zaehlt dafuer nicht.
//
// ZUORDNUNG ANTWORT → CODE: ein ENTWURF. Aufgenommen sind nur Antworten, die
// einem Code dem Namen nach eins zu eins entsprechen. Antworten, die zwei
// Codes umspannen ("Reporting and fees") oder keinem klar entsprechen
// ("Review and advice"), bleiben ohne Code, bis die Fachpruefung sie zuordnet.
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
}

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

export const OPTION_TO_CODE: Record<string, Record<string, string>> = {
  T01: {
    tax_registration: 'tax-vat.registrations',
    returns_and_ongoing_support: 'tax-vat.returns',
  },
  E06: {
    register_update_or_close: 'product-packaging.packaging',
    take_back_or_recycling: 'product-packaging.take-back',
    authorized_representative: 'product-packaging.authorized-rep',
  },
  D01: {
    privacy_review_and_advice: 'data-privacy.assessments',
    data_breach_or_suspected_incident: 'data-privacy.breach-support',
  },
  M01: {
    cookies_and_tracking: 'marketing-seo.cookies',
    email_sms_marketing: 'marketing-seo.email-sms',
    advertising_and_product_claims: 'marketing-seo.advertising-claims',
    influencers_affiliates_and_reviews: 'marketing-seo.influencer-affiliate',
  },
  C01: {
    new_company_formation: 'corporate-structure.formation',
    register_an_existing_company_in: 'corporate-structure.qualification',
    close_a_company: 'corporate-structure.closure',
  },
  R01: {
    labels_warnings_and_instructions: 'product-compliance.labeling',
    responsible_person_local_representative: 'product-compliance.responsible-person',
    product_issue_notice_or_recall: 'product-compliance.recalls',
  },
  G01: {
    import_export_review_and_advice: 'logistics-customs.import-export',
    duties_product_classification_or_origin: 'logistics-customs.classification',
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
      out.push({ area, card, option, code });
    }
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
}

export interface ProviderFit {
  /** Die angefragten Maerkte mit irgendeiner Freigabe dieses Anbieters. */
  markets_covered: string[];
  items: FitItem[];
  /** Genannte Leistungen ohne Code: weder abgedeckt noch Luecke. */
  unverified: Array<{ area: string; card: string; option: string }>;
  cells_total: number;
  cells_covered: number;
}

/**
 * Passung eines Anbieters. `rows` sind SEINE Zeilen der View.
 * `markets` leer (kein bekanntes Land in der Anfrage): es gibt keinen Markt
 * zu treffen; geprueft wird dann nur, ob es die Freigabe irgendwo gibt.
 */
export function providerFit(rows: Row[], markets: string[], areas: string[], asks: ServiceAsk[]): ProviderFit {
  const anyMarket = markets.length === 0;
  const inScope = rows.filter((r) => anyMarket || (r.country_code != null && markets.includes(r.country_code)));
  const cols = anyMarket ? ['*'] : markets;
  const hit = (m: string, test: (r: Row) => boolean) =>
    inScope.some((r) => (m === '*' || r.country_code === m) && test(r));

  const items: FitItem[] = [];
  for (const area of areas) {
    const coded = asks.filter((a) => a.area === area && a.code);
    if (coded.length) {
      for (const a of coded) {
        const own = cols.filter((m) => hit(m, (r) => r.service_code === a.code));
        const viaArea = cols.filter((m) => !own.includes(m) && hit(m, (r) => r.service_code === area));
        items.push({ kind: 'service', area, card: a.card, option: a.option, markets: own, area_markets: viaArea });
      }
    } else {
      items.push({ kind: 'area', area, markets: cols.filter((m) => hit(m, (r) => r.area_code === area)) });
    }
  }
  const cells_total = items.length * cols.length;
  // Bereichsfreigabe ohne bestaetigte Leistung: halbe Zelle.
  const cells_covered = items.reduce((n, i) => n + i.markets.length + 0.5 * (i.area_markets?.length ?? 0), 0);
  return {
    markets_covered: anyMarket ? [] : markets.filter((m) => inScope.some((r) => r.country_code === m)),
    items: anyMarket ? items.map((i) => ({ ...i, markets: [], ...(i.area_markets ? { area_markets: [] } : {}) })) : items,
    unverified: asks.filter((a) => !a.code).map(({ area, card, option }) => ({ area, card, option })),
    cells_total,
    cells_covered,
  };
}

/**
 * Relevanz 0..1. Dieselbe Form wie bisher — 60 % Markt, 40 % Angefragtes —,
 * nur je Markt und je Leistung gezaehlt statt "erster Markt" und "Bereich":
 *
 *   0.6 × (abgedeckte Maerkte / angefragte Maerkte)
 * + 0.4 × (abgedeckte Zellen / alle Zellen aus Angefragtem × Maerkten)
 *
 * Eine Zelle mit Bereichsfreigabe, aber ohne bestaetigte Leistung zaehlt halb.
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
