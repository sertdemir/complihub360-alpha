import type { DomainSlug } from './domains';
import { areasForQuery } from './searchAreas';
import type { SearchProfile } from '../components/wizard/WizardContext';

// ─── Freitext → erste Orientierung (Auftrag der Fachpruefung, 18.12.2026) ─────
//
// Aus einer frei formulierten Frage liest diese Datei nur, was sich mit einer
// FESTEN Stichwortliste sicher erkennen laesst — im Browser, ohne Modell und
// ohne KI (Privacy-Regel: kein Freitext an eine AI; die Erkennung bleibt
// deterministisch wie lib/searchAreas.ts):
//
//   area      der Bereich (aus searchAreas, hoechstens der erste Treffer)
//   countries Laender, die als Land der Unterstuetzung genannt sind
//   service   eine konkrete Leistung, aber NUR wenn es dafuer schon Felder im
//             Wizard gibt (Antworten der Fachfragen, `domainAnswers`)
//   context   Hinweise ohne eigenes Feld, z. B. "Anbieter wechseln"
//
// Was nicht sicher erkannt wird, bleibt leer — nie geraten. Ein Land wird nie
// automatisch Sitz oder Absatzmarkt; es landet nur in der Laenderfrage der
// Leistung. Bestaetigte Wizard-Antworten haben immer Vorrang.

export type FreeTextContext = 'changing_providers';

/** Worum es konkret geht, erkannt an der gewuenschten Handlung (Fachpruefung
 *  19.12.2026) — nicht nur an einzelnen Woertern wie "packaging" oder
 *  "import". Ein Thema bestimmt den Bereich und nennt sich in der Antwort. */
export type FreeTextTopic =
  | 'battery_registration' | 'weee_registration' | 'environmental_claim' | 'safety_data_sheets'
  | 'chemical_registration' | 'substance_restrictions' | 'freight' | 'customs_clearance';

export interface FreeTextService {
  /** Schluessel fuer die Texte (search.answer.service.*). */
  key: 'vat_returns' | 'vat_registration' | 'vat_close' | 'sales_tax' | 'payroll_taxes' | 'business_income_tax';
  /** Vorschlaege fuer bestehende Wizard-Felder, ohne Land. */
  answers: Record<string, string[]>;
  /** Die Fachfrage, in die das Land der Unterstuetzung gehoert. */
  countryCard: string;
}

export interface FreeTextIntent {
  area: DomainSlug | null;
  countries: string[];
  service: FreeTextService | null;
  context: FreeTextContext[];
  /** Fehlt bei Fragen, die vor dem 19.12.2026 gespeichert wurden. */
  topics?: FreeTextTopic[];
  /** Eindeutige Vorschlaege der Themen fuer bestehende Wizard-Felder. */
  topicAnswers?: Record<string, string[]>;
}

/** Was gespeichert wird: die Frage im Wortlaut und das Verstandene. Die
 *  Antwort wird daraus in der Sprache der Ansicht neu gesetzt — dieselben
 *  Bausteine, also derselbe Inhalt wie auf der Antwortseite. */
export interface FreeTextRecord {
  question: string;
  intent: FreeTextIntent;
}

// Laendernamen und Adjektive in EN/DE/ES/TR, klein geschrieben. Trifft nur als
// ganzes Wort oder Wortanfang.
const COUNTRY_WORDS: Record<string, string[]> = {
  DE: ['germany', 'german', 'deutschland', 'deutsch', 'alemania', 'alemán', 'aleman', 'almanya', 'alman'],
  FR: ['france', 'french', 'frankreich', 'französisch', 'franzoesisch', 'francia', 'francés', 'frances', 'fransa', 'fransız'],
  IT: ['italy', 'italian', 'italien', 'italienisch', 'italia', 'italiano', 'italya', 'italyan'],
  ES: ['spain', 'spanish', 'spanien', 'spanisch', 'españa', 'espana', 'español', 'espanol', 'ispanya', 'ispanyol'],
  NL: ['netherlands', 'dutch', 'holland', 'niederlande', 'niederländisch', 'niederlaendisch', 'países bajos', 'paises bajos', 'holanda', 'neerlandés', 'hollanda', 'hollandalı'],
  GB: ['united kingdom', 'uk', 'britain', 'british', 'england', 'english', 'großbritannien', 'grossbritannien', 'britisch', 'reino unido', 'británico', 'birleşik krallık', 'ingiltere', 'ingiliz'],
  US: ['united states', 'usa', 'us', 'america', 'american', 'vereinigte staaten', 'amerikanisch', 'estados unidos', 'estadounidense', 'abd', 'amerika'],
  TR: ['turkey', 'türkiye', 'turkiye', 'turkish', 'türkei', 'tuerkei', 'türkisch', 'turquía', 'turquia', 'turco', 'türk'],
  AT: ['austria', 'austrian', 'österreich', 'oesterreich', 'avusturya'],
  BE: ['belgium', 'belgian', 'belgien', 'bélgica', 'belgica', 'belçika'],
  PL: ['poland', 'polish', 'polen', 'polnisch', 'polonia', 'polonya'],
  CH: ['switzerland', 'swiss', 'schweiz', 'suiza', 'isviçre'],
};

// Konkrete Leistungen mit Feldern im Wizard (Tax & VAT: T01 Art der Hilfe,
// T02 Land der Unterstuetzung, T03 Steuerart). Spezifisch vor allgemein.
// T02 und T03 erscheinen erst nach einer Antwort auf T01. Wo die Frage die Art
// der Hilfe offen laesst (nur "Sales tax"), wird nichts vorbelegt — die
// Leistung steht dann nur in der Antwort, nicht als geratene Auswahl.
// Steuer-Woerter fuer die Abmeldung; die Handlung allein ("closing my shop")
// reicht nicht.
const VAT_WORDS = ['vat', 'ust', 'umsatzsteuer', 'mehrwertsteuer', 'iva', 'kdv'];
const CLOSE_WORDS = ['cancel', 'close', 'closing', 'deregist', 'de-regist', 'abmelden', 'abmeldung', 'löschen', 'loeschen', 'schließen', 'schliessen', 'dar de baja', 'baja', 'cerrar', 'kapat', 'iptal', 'terk'];

const SERVICES: Array<{ words: string[]; all?: string[][]; service: FreeTextService }> = [
  {
    // Vor der Registrierung: "cancel my VAT number" enthaelt "vat number".
    words: ['vat deregistration', 'deregister for vat', 'deregister from vat', 'cancel my vat', 'close my vat', 'ust-id abmelden', 'umsatzsteuer abmelden'],
    all: [CLOSE_WORDS, VAT_WORDS],
    service: { key: 'vat_close', answers: { T01: ['update_or_close_a_registration'], T03: ['vat_gst'], T08: ['close_a_registration'] }, countryCard: 'T02' },
  },
  {
    words: ['vat registration', 'register for vat', 'vat number', 'ust-id', 'umsatzsteuer-id', 'registro de iva', 'alta en el iva', 'kdv kaydı', 'kdv mükellefiyeti'],
    service: { key: 'vat_registration', answers: { T01: ['tax_registration'], T03: ['vat_gst'] }, countryCard: 'T02' },
  },
  {
    words: ['vat return', 'vat filing', 'vat declaration', 'umsatzsteuervoranmeldung', 'umsatzsteuer-voranmeldung', 'ust-voranmeldung', 'umsatzsteuererklärung', 'declaración de iva', 'declaraciones de iva', 'kdv beyanname'],
    service: { key: 'vat_returns', answers: { T01: ['returns_and_ongoing_support'], T03: ['vat_gst'] }, countryCard: 'T02' },
  },
  {
    words: ['sales tax'],
    service: { key: 'sales_tax', answers: {}, countryCard: 'T02' },
  },
  {
    words: ['payroll', 'lohnsteuer', 'lohnabrechnung', 'nómina', 'nomina', 'bordro'],
    service: { key: 'payroll_taxes', answers: {}, countryCard: 'T02' },
  },
  {
    words: ['corporate tax', 'corporation tax', 'income tax return', 'körperschaftsteuer', 'koerperschaftsteuer', 'impuesto de sociedades', 'kurumlar vergisi'],
    service: { key: 'business_income_tax', answers: {}, countryCard: 'T02' },
  },
];

// Themen in Reihenfolge der Pruefung: das erste bestimmt den Bereich. Jedes
// Thema verlangt Woerter aus ALLEN seinen Gruppen (Handlung UND Gegenstand),
// damit nicht ein Gegenstand allein ("battery", "packaging") den Bereich setzt.
// Vorschlaege (`answers`) nur, wo die Leistung eindeutig benannt ist.
const AD_WORDS = ['ad', 'ads', 'advert', 'advertis', 'campaign', 'marketing', 'slogan', 'claim', 'werbung', 'werbe', 'anzeige', 'werbeaussage', 'publicidad', 'anuncio', 'reklam', 'ilan'];
const GREEN_WORDS = ['eco', 'green', 'environmental', 'sustainab', 'climate', 'carbon', 'recyclable', 'recycled', 'biodegradable', 'umwelt', 'nachhaltig', 'klima', 'recycelbar', 'ecológic', 'ecologic', 'sostenible', 'çevre', 'sürdürülebilir'];
const REGISTER_WORDS = ['register', 'registration', 'registrier', 'registro', 'registrar', 'kayıt', 'kaydı', 'enrol'];
const TOPICS: Array<{ key: FreeTextTopic; area: DomainSlug; all: string[][]; answers?: Record<string, string[]>; answerWhen?: string[] }> = [
  { key: 'environmental_claim', area: 'marketing-seo', all: [AD_WORDS, GREEN_WORDS] },
  { key: 'battery_registration', area: 'product-packaging', all: [REGISTER_WORDS, ['batter', 'akku', 'pila', 'pil']] },
  { key: 'weee_registration', area: 'product-packaging', all: [REGISTER_WORDS, ['weee', 'electronic', 'electrical', 'elektro', 'aparatos eléctricos', 'raee', 'elektronik']] },
  { key: 'safety_data_sheets', area: 'environment', all: [['safety data sheet', 'sds', 'msds', 'sicherheitsdatenbl', 'hoja de datos de seguridad', 'fichas de datos de seguridad', 'güvenlik bilgi formu']] },
  { key: 'chemical_registration', area: 'environment', all: [['reach', 'echa'], ['chemical', 'substance', 'stoff', 'chemikal', 'químic', 'quimic', 'sustancia', 'kimyasal', 'madde', ...REGISTER_WORDS]] },
  { key: 'substance_restrictions', area: 'environment', all: [['ingredient', 'substance', 'inhaltsstoff', 'stoff', 'ingrediente', 'sustancia', 'içerik', 'madde'], ['restrict', 'ban', 'banned', 'allowed', 'permitted', 'limit', 'beschränk', 'beschraenk', 'verbot', 'zulässig', 'zulaessig', 'restricci', 'prohib', 'kısıtla', 'yasak']] },
  { key: 'freight', area: 'logistics-customs', all: [['freight', 'fracht', 'spedition', 'flete', 'navlun', 'shipping container', 'sea shipment', 'air shipment']], answers: { G01: ['shipping_freight'] } },
  { key: 'customs_clearance', area: 'logistics-customs', all: [['customs', 'zoll', 'aduana', 'gümrük']], answers: { G01: ['customs_clearance'] },
    // "customs duties" ist eine andere Leistung (Zoelle, Einreihung): nur bei
    // ausdruecklicher Abfertigung oder Anmeldung vorschlagen.
    answerWhen: ['clearance', 'clear ', 'cleared', 'declaration', 'declare', 'broker', 'abfertigung', 'anmeldung', 'despacho', 'declaración', 'gümrükleme', 'beyan'] },
];
// REACH als Verordnung, nicht "reach customers": nur in Grossbuchstaben
// oder zusammen mit einem Stoff-Wort (siehe Gruppe oben).
const REACH_UPPER = /(^|[^\p{L}\p{N}])REACH(?![\p{L}\p{N}])/u;

const CONTEXT_WORDS: Record<FreeTextContext, string[]> = {
  changing_providers: [
    'take over', 'takeover', 'taking over', 'stopped doing', 'stopped handling', 'no longer does', 'switch provider', 'switch accountant',
    'new accountant', 'new provider', 'change accountant', 'change provider', 'changing provider',
    'übernehmen', 'uebernehmen', 'übernimmt', 'wechseln', 'neuen steuerberater', 'neuer steuerberater',
    'hacerse cargo', 'cambiar de asesor', 'nuevo asesor', 'devralmak', 'devralabilir', 'yeni muhasebeci', 'muhasebeci değiştir',
  ],
};

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
/** Ganzes Wort oder Wortanfang; bei sehr kurzen Woertern (uk, us) nur ganzes Wort. */
function pattern(word: string): RegExp {
  const end = word.length <= 3 ? '(?![\\p{L}\\p{N}])' : '';
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escape(word)}${end}`, 'iu');
}
const hits = (q: string, words: string[]) => words.some((w) => pattern(w).test(q));

export function readFreeText(query: string): FreeTextIntent {
  const q = query.trim().toLowerCase();
  if (!q) return { area: null, countries: [], service: null, context: [], topics: [], topicAnswers: {} };
  // "US" als Laenderkuerzel nur in Grossbuchstaben: "help us" ist kein Land.
  const countries = Object.entries(COUNTRY_WORDS)
    .filter(([code, words]) => (code === 'US'
      ? hits(q, words.filter((w) => w !== 'us')) || /(^|[^\p{L}\p{N}])US(?![\p{L}\p{N}])/u.test(query)
      : hits(q, words)))
    .map(([code]) => code);
  const service = SERVICES.find((s) => hits(q, s.words) || (!!s.all && s.all.every((g) => hits(q, g))))?.service ?? null;
  const topics = TOPICS.filter((t) => (t.key === 'chemical_registration'
    ? (REACH_UPPER.test(query) || hits(q, ['echa'])) || (hits(q, ['reach']) && hits(q, t.all[1]))
    : t.all.every((g) => hits(q, g)))).map((t) => t.key);
  // Nur Themen desselben Bereichs wie das erste zaehlen; ein Thema aus einem
  // anderen Bereich waere geraten.
  const topicArea = topics.length ? TOPICS.find((t) => t.key === topics[0])!.area : null;
  const ownTopics = topics.filter((k) => TOPICS.find((t) => t.key === k)!.area === topicArea);
  const area = service ? 'tax-vat' : (topicArea ?? areasForQuery(q)[0] ?? null);
  const context = (Object.entries(CONTEXT_WORDS) as [FreeTextContext, string[]][])
    .filter(([, words]) => hits(q, words)).map(([k]) => k);
  const shown = service ? [] : ownTopics;
  const topicAnswers: Record<string, string[]> = {};
  for (const key of shown) {
    const t = TOPICS.find((x) => x.key === key)!;
    if (!t.answers || (t.answerWhen && !hits(q, t.answerWhen))) continue;
    for (const [card, values] of Object.entries(t.answers)) topicAnswers[card] = [...new Set([...(topicAnswers[card] ?? []), ...values])];
  }
  return { area, countries, service, context, topics: shown, topicAnswers };
}

/** Themen, die tatsaechlich etwas im Wizard vorbelegt haben. */
export function suggestedTopics(intent: FreeTextIntent): FreeTextTopic[] {
  return (intent.topics ?? []).filter((key) => {
    const answers = TOPICS.find((t) => t.key === key)?.answers;
    return !!answers && Object.entries(answers).every(([card, values]) => values.every((v) => intent.topicAnswers?.[card]?.includes(v)));
  });
}

/** Genug verstanden fuer eine Antwortseite: mindestens der Bereich. */
export function isUnderstood(intent: FreeTextIntent): boolean {
  return intent.area !== null;
}

/** Vorschlaege fuer die bestehenden Wizard-Felder: der Bereich, die Leistung
 *  und das Land der Unterstuetzung — nie Sitz oder Markt. */
export function wizardPrefill(intent: FreeTextIntent): { categories: string[]; domainAnswers: Record<string, string[]> } {
  if (!intent.area) return { categories: [], domainAnswers: {} };
  const domainAnswers: Record<string, string[]> = {};
  if (intent.service) {
    for (const [card, values] of Object.entries(intent.service.answers)) domainAnswers[card] = [...values];
    if (intent.countries.length && domainAnswers.T01) domainAnswers[intent.service.countryCard] = intent.countries.map((c) => `@${c}`);
  }
  for (const [card, values] of Object.entries(intent.topicAnswers ?? {})) domainAnswers[card] = [...values];
  return { categories: [intent.area], domainAnswers };
}

/** Ein Start-Profil fuer den Wizard: nur die Vorschlaege, sonst leer. */
export function profileFromFreeText(intent: FreeTextIntent): SearchProfile {
  const { categories, domainAnswers } = wizardPrefill(intent);
  return {
    country: '', markets: [], categories: categories as SearchProfile['categories'], businessType: '', businessTypeNote: '',
    marketScope: '', riskSignals: [], revenueBand: '', intent: '', urgency: '', note: '', existingProvider: null,
    ...(Object.keys(domainAnswers).length ? { details: { domainAnswers } as SearchProfile['details'] } : {}),
  };
}
