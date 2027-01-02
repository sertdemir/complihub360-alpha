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
  | 'chemical_registration' | 'substance_restrictions' | 'product_ingredients' | 'product_safety_docs' | 'freight' | 'customs_clearance' | 'data_transfer';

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
  /** Rolle eines Landes, wo die Frage sie ausdruecklich nennt ("from the
   *  US", "nach Frankreich", "ABD'den"): Herkunft oder Ziel. Fehlt sonst. */
  countryRoles?: Record<string, CountryRole>;
  /** Ein zweiter Bereich aus einem ausdruecklich genannten Bedarf (R03:
   *  Produktsicherheit plus Einfuhrzollanmeldung). Fehlt sonst. */
  extraAreas?: DomainSlug[];
}

/** data_destination: Ziel- bzw. Zugriffsland einer Datenuebermittlung (D04/DAT04) — nie das Land der Unterstuetzung. */
export type CountryRole = 'origin' | 'destination' | 'data_destination';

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
  GB: ['united kingdom', 'uk', 'britain', 'vereinigte königreich', 'vereinigten königreich', 'vereinigtes königreich', 'british', 'england', 'großbritannien', 'grossbritannien', 'britisch', 'reino unido', 'británico', 'birleşik krallık', 'ingiltere', 'ingiliz'],
  US: ['united states', 'usa', 'us', 'america', 'american', 'vereinigte staaten', 'amerikanisch', 'estados unidos', 'estadounidense', 'ee. uu', 'ee.uu', 'eeuu', 'ee uu', 'abd', 'amerika'],
  TR: ['turkey', 'türkiye', 'turkiye', 'turkish', 'türkei', 'tuerkei', 'türkisch', 'turquía', 'turquia', 'turco', 'türk'],
  AT: ['austria', 'austrian', 'österreich', 'oesterreich', 'avusturya'],
  BE: ['belgium', 'belgian', 'belgien', 'bélgica', 'belgica', 'belçika'],
  PL: ['poland', 'polish', 'polen', 'polnisch', 'polonia', 'polonya'],
  CH: ['switzerland', 'swiss', 'schweiz', 'suiza', 'isviçre'],
};

// Sprachen sind keine Laender (Fachpruefung 20.12.2026, R04: "Etikett auf
// Englisch" ergab zusaetzlich UK). Vor der Laendererkennung fallen Sprachangaben
// weg: tuerkische Sprachformen ("ingilizce"), "in/auf/en <Sprache>",
// "<Sprache> label/version/..." und "english" allein (das Land heisst
// England, UK oder British).
const LANG = '(?:english|englisch|inglés|ingles|german|deutsch|alemán|aleman|french|französisch|franzoesisch|francés|frances|spanish|spanisch|español|espanol|italian|italienisch|italiano|dutch|niederländisch|niederlaendisch|neerlandés|turkish|türkisch|tuerkisch|turco|polish|polnisch|polaco)';
const LANGUAGE_PATTERNS: RegExp[] = [
  /(^|[^\p{L}])(?:ingilizce|almanca|fransızca|ispanyolca|italyanca|hollandaca|türkçe|lehçe)(?![\p{L}])/gu,
  new RegExp(`(^|[^\\p{L}])(?:in|auf|en|into|ins|al|to)\\s+${LANG}(?![\\p{L}])`, 'gu'),
  new RegExp(`(^|[^\\p{L}])${LANG}[-\\s]+(?:label|labels|labelling|labeling|etikett\\p{L}*|etiqueta\\p{L}*|translation|übersetzung|traducci\\p{L}*|version|fassung|versión|text|texto|language|sprache|idioma|manual|instructions|anleitung|speaking|sprachig\\p{L}*)(?![\\p{L}])`, 'gu'),
  /(^|[^\p{L}])english(?![\p{L}])/gu,
];
function withoutLanguages(q: string): string {
  return LANGUAGE_PATTERNS.reduce((acc, re) => acc.replace(re, '$1 '), q);
}

// Konkrete Leistungen mit Feldern im Wizard (Tax & VAT: T01 Art der Hilfe,
// T02 Land der Unterstuetzung, T03 Steuerart). Spezifisch vor allgemein.
// T02 und T03 erscheinen erst nach einer Antwort auf T01. Wo die Frage die Art
// der Hilfe offen laesst (nur "Sales tax"), wird nichts vorbelegt — die
// Leistung steht dann nur in der Antwort, nicht als geratene Auswahl.
// Steuer-Woerter fuer die Abmeldung; die Handlung allein ("closing my shop")
// reicht nicht.
const VAT_WORDS = ['vat', 'ust', 'umsatzsteuer', 'mehrwertsteuer', 'iva', 'kdv'];
// Deutsch auch in Beugung ("ich schließe", "abzumelden"); das getrennte
// "melde ... ab" prueft CLOSE_SPLIT (Fachpruefung 19.12.2026, T05 DE).
const CLOSE_WORDS = ['cancel', 'close', 'closing', 'deregist', 'de-regist', 'abmeld', 'abzumelden', 'löschen', 'loeschen', 'schließe', 'schliesse', 'schließt', 'schliesst', 'schließung', 'schliessung', 'aufgeben', 'dar de baja', 'baja', 'cerrar', 'cierro', 'cierre', 'kapat', 'iptal', 'terk'];
// "ab" am Satzende, damit "melde mich an und ab Januar" nicht trifft.
const CLOSE_SPLIT = /(^|[^\p{L}\p{N}])meld\p{L}*\s(?:[^.?!]*\s)?ab\s*(?=[.?!,;]|$)/u;

const VAT_REGISTRATION: FreeTextService = { key: 'vat_registration', answers: { T01: ['tax_registration'], T03: ['vat_gst'] }, countryCard: 'T02' };
// Nicht "anmelden": "Umsatzsteuer anmelden" heisst auf Deutsch meist die
// Voranmeldung abgeben.
const VAT_REGISTER_WORDS = ['register', 'registration', 'registrier', 'registro', 'registrar', 'dar de alta', 'darme de alta', 'darnos de alta', 'darse de alta', 'alta en', 'kayıt', 'kaydı', 'kaydol', 'kaydet', 'mükellef'];

const SERVICES: Array<{ words: string[]; all?: string[][]; service: FreeTextService }> = [
  {
    // Vor der Registrierung: "cancel my VAT number" enthaelt "vat number".
    words: ['vat deregistration', 'deregister for vat', 'deregister from vat', 'cancel my vat', 'close my vat', 'ust-id abmelden', 'umsatzsteuer abmelden'],
    all: [CLOSE_WORDS, VAT_WORDS],
    service: { key: 'vat_close', answers: { T01: ['update_or_close_a_registration'], T03: ['vat_gst'], T08: ['close_a_registration'] }, countryCard: 'T02' },
  },
  {
    words: ['vat registration', 'register for vat', 'vat number', 'ust-id', 'umsatzsteuer-id', 'registro de iva', 'alta en el iva', 'kdv kaydı', 'kdv mükellefiyeti'],
    service: VAT_REGISTRATION,
  },
  {
    words: ['vat return', 'vat filing', 'vat declaration', 'umsatzsteuervoranmeldung', 'umsatzsteuer-voranmeldung', 'ust-voranmeldung', 'umsatzsteuererklärung', 'declaración de iva', 'declaraciones de iva', 'kdv beyanname'],
    service: { key: 'vat_returns', answers: { T01: ['returns_and_ongoing_support'], T03: ['vat_gst'] }, countryCard: 'T02' },
  },
  {
    // Fachpruefung 20.12.2026: auch in Alltagssprache auf ES/TR/DE.
    words: ['sales tax', 'impuesto sobre las ventas', 'impuesto sobre ventas', 'impuesto a las ventas', 'impuesto de ventas', 'satış vergi', 'verkaufssteuer', 'us-umsatzsteuer'],
    service: { key: 'sales_tax', answers: {}, countryCard: 'T02' },
  },
  // Registrieren in Beugung zusammen mit einem Steuerwort ("mich fuer die
  // Umsatzsteuer registrieren", "registrarme a efectos del IVA") — nach den
  // ausdruecklichen Leistungen, damit "VAT return" nicht zur Registrierung wird.
  {
    words: [],
    all: [VAT_REGISTER_WORDS, VAT_WORDS],
    service: VAT_REGISTRATION,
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
const GREEN_WORDS = ['eco', 'green', 'environmental', 'sustainab', 'climate', 'carbon', 'recyclable', 'recycled', 'biodegradable', 'umwelt', 'nachhaltig', 'klima', 'recycelbar', 'ecológic', 'ecologic', 'sostenible', 'ambiental', 'medioambient', 'reciclable', 'çevre', 'sürdürülebilir', 'geri dönüştürülebilir', 'karbon'];
// Registrieren in allen vier Sprachen, auch "anmelden", "dar de alta",
// "inscribir", "kaydettirmek", "tescil".
const REGISTER_WORDS = ['register', 'registration', 'registrier', 'anmeld', 'registro', 'registrar', 'inscrib', 'inscripci', 'dar de alta', 'darnos de alta', 'darse de alta', 'kayıt', 'kaydı', 'kaydet', 'kaydol', 'tescil', 'enrol', 'eintrag', 'einzutragen', 'anzumelden', 'melden', 'herstellerregister', 'producer register'];
const SAFE_WORDS = ['safe', 'sicher', 'segur', 'güvenli', 'güvenlik'];
const HANDLING_DOC_WORDS = ['handl', 'handhab', 'umgang', 'document', 'unterlag', 'dokument', 'sheet', 'blatt', 'manipul', 'documento', 'ficha', 'instruccion', 'belge', 'form', 'kullanım', 'talimat'];
const CHEMICAL_PRODUCT_WORDS = ['chemical', 'cleaning', 'detergent', 'solvent', 'reinigung', 'putzmittel', 'chemikal', 'chemisch', 'lösungsmittel', 'limpieza', 'químic', 'quimic', 'detergente', 'temizlik', 'kimyasal', 'deterjan'];
const DATA_WORDS = ['data', 'daten', 'datos', 'veri'];
const TRANSFER_WORDS = ['transfer', 'übermitt', 'uebermitt', 'übertrag', 'uebertrag', 'weitergeb', 'weitergab', 'transmit', 'transfier', 'transmisi', 'enviamos', 'envío de', 'aktar', 'gönder', 'paylaş',
];
// Fachpruefung 20.12.2026 (D04): Alltagsverben fuer Weitergabe, aber nur
// zusammen mit personenbezogenen Daten — "send packaging data to LUCID" ist
// keine Datenuebermittlung im Sinne des Datenschutzes.
const PERSONAL_DATA_WORDS = ['customer data', 'client data', 'personal data', 'user data', 'employee data', 'kundendaten', 'personenbezogen', 'nutzerdaten', 'mitarbeiterdaten',
  'customer details', 'client details', 'personal details', 'customer information', 'customer info', 'client information', 'kundeninformation', 'kundenangaben', 'kundendetails', 'datos de clientes', 'datos de los clientes', 'datos de nuestros clientes', 'datos de mis clientes', 'datos de sus clientes', 'datos del cliente', "customers' data", "customer's data", 'daten unserer kunden', 'daten meiner kunden', 'daten der kunden', 'daten von kunden', 'información de clientes', 'informacion de clientes', 'müşteri bilgi', 'müşterilerimizin bilgi', 'müşterilerin bilgi', 'müşterilerimizin kişisel', 'müşteri kişisel', 'datos personales', 'datos de usuarios', 'müşteri veri', 'müşterilerimizin veri', 'kişisel veri', 'kullanıcı veri'];
const SHARE_WORDS = ['send', 'sending', 'share', 'sharing', 'pass on', 'passing on', 'hand over', 'give access', 'provide access', 'senden', 'schicken', 'teilen', 'zugriff', 'weitergeb',
  'compartir', 'compartimos', 'enviar', 'ceder', 'cesión', 'acceso', 'ilet', 'erişim', 'vermek', 'veriyoruz', 'aktar', 'gönder', 'paylaş', 'transfer'];
// D04 DE in natuerlicher Formulierung (Fachpruefung 22.12.2026): Speichern,
// Hosten oder Zugriff — zaehlt nur mit personenbezogenen Daten UND einem
// genannten Land, sonst ist es keine Uebermittlung.
const STORE_ACCESS_WORDS = ['geben', 'übergeben', 'uebergeben', 'speicher', 'gespeichert', 'hosten', 'gehostet', 'zugreif', 'auslager', 'liegen',
  'store', 'stored', 'storing', 'host', 'hosted', 'hosting', 'access', 'almacen', 'alojar', 'alojad', 'guardar', 'depola', 'barındır', 'saklan', 'sakla'];
// Verpackungsdaten an LUCID sind EPR, kein Datenschutz (Fachpruefung
// 20.12.2026, TR "ambalaj verilerini LUCID'e"): Mit diesen Woertern zaehlt
// "Daten + senden" nur, wenn ausdruecklich personenbezogene Daten gemeint sind.
const EPR_WORDS = ['lucid', 'zsvr', 'packaging', 'verpackung', 'envase', 'embalaje', 'ambalaj', 'epr'];
// H02 (Fachpruefung 21.12.2026): Ob eine Zutat in einem Produkt verwendet
// werden darf, ist Product Compliance (Lebensmittel-, Futtermittel-,
// Kosmetikrecht). Nur eine ausdruecklich umweltbezogene Frage bleibt bei
// Environmental (Stoffbeschraenkungen).
const INGREDIENT_WORDS = ['ingredient', 'inhaltsstoff', 'zutat', 'ingrediente', 'içerik', 'içeriğ', 'bileşen'];
const PRODUCT_WORDS = ['supplement', 'pet food', 'animal feed', 'feed', 'food', 'cosmetic', 'product',
  'nahrungsergänzung', 'ergänzungsfutter', 'futter', 'lebensmittel', 'kosmetik', 'produkt',
  'suplemento', 'complemento', 'pienso', 'alimento', 'cosmétic', 'cosmetic', 'producto',
  'takviye', 'mama', 'gıda', 'yem', 'kozmetik', 'ürün'];
// R03 (Fachpruefung 21.12.2026): Sicherheitsunterlagen fuer ein Produkt sind
// Product Compliance, auch wenn die Frage Import oder Versand erwaehnt. Nicht
// gemeint: Sozialversicherung, IT- und Datensicherheit, Arbeitsschutz.
// Tuerkisch mit Konsonantenwechsel: "güvenliği" (Fachpruefung 22.12.2026, R03 TR).
const SAFETY_WORDS = ['safety', 'sicherheit', 'seguridad', 'güvenlik', 'güvenliğ'];
const SAFETY_DOC_WORDS = ['paperwork', 'document', 'file', 'certificat', 'unterlag', 'dokument', 'nachweis', 'zertifikat',
  'documentaci', 'documento', 'papeles', 'certificado', 'expediente', 'belge', 'evrak', 'doküman', 'dokümantasyon', 'sertifika'];
const SAFETY_DOC_COMPOUNDS = ['sicherheitsunterlag', 'sicherheitsdokument', 'sicherheitsnachweis', 'sicherheitszertifikat', 'produktsicherheit'];
const SAFETY_EXCLUDE_WORDS = ['seguridad social', 'social security', 'sozialversicherung', 'it security', 'it-sicherheit', 'cyber', 'data security', 'datensicherheit',
  'seguridad de datos', 'seguridad de la información', 'seguridad de la informacion', 'veri güvenli', 'bilgi güvenli', 'workplace safety', 'occupational',
  'arbeitssicherheit', 'arbeitsschutz', 'seguridad laboral', 'iş güvenli', 'sgk'];
const DOC_REVIEW_WORDS = ['review', 'check', 'update', 'revise', 'prüf', 'pruef', 'überprüf', 'aktualis', 'überarbeit', 'revis', 'actualiz', 'comprob',
  'gözden geçir', 'gözden', 'güncelle', 'kontrol', 'incele', 'denetle', 'revizyon'];
const ENV_EXPLICIT_WORDS = ['environment', 'umwelt', 'medio ambiente', 'medioambient', 'ambiental', 'çevre', 'reach', 'rohs', 'pops', 'echa'];
// Fracht: ausdrueckliche Transportwoerter; "Zustellung" nur zusammen mit
// Ware oder Lager, damit "deliveries" in einer Steuerfrage nichts verschiebt.
const FREIGHT_WORDS = ['freight', 'truck', 'lorry', 'pallet', 'haulage', 'trucking', 'transport', 'shipping container', 'sea shipment', 'air shipment',
  'into our warehouse', 'to our warehouse', 'to the warehouse', 'ins lager', 'in unser lager', 'zum lager', 'bis ins lager', 'al almacén', 'a nuestro almacén', 'al almacen', 'depomuza', 'depoya',
  'fracht', 'spedition', 'lkw', 'palette', 'anliefer', 'transportier', 'flete', 'camión', 'camion', 'palet', 'navlun', 'kamyon', 'tır', 'nakliye', 'taşıma', 'sevkiyat'];
const DELIVERY_WORDS = ['deliver', 'zustell', 'auslieferung', 'entrega', 'entregar', 'teslim', 'dağıtım'];
const GOODS_PLACE_WORDS = ['warehouse', 'goods', 'lager', 'ware', 'almacén', 'almacen', 'mercancía', 'mercancia', 'depo', 'ambar', 'mal'];
// Zollabfertigung auch ohne das Wort "Zoll": Einfuhrpapiere sind Abfertigung.
const CUSTOMS_DOC_WORDS = ['import document', 'import paper', 'import declaration', 'einfuhrpapier', 'einfuhrdokument', 'einfuhranmeldung', 'importpapier',
  'documentos de importación', 'documentos de importacion', 'documentación de importación', 'declaración de importación', 'ithalat belge', 'ithalat evrak', 'ithalat beyan'];
// Ausdrueckliche Zollanmeldung (nicht nur Abfertigung allgemein), Fachpruefung 23.12.2026.
const CUSTOMS_DECLARATION_WORDS = ['customs declaration', 'declaration', 'declare', 'zollanmeldung', 'anmeldung', 'declaración', 'declaracion', 'beyanname', 'gümrük beyan'];
const IMPORT_DIRECTION_WORDS = ['import', 'einfuhr', 'importación', 'importacion', 'ithalat'];
// Deutsche Zusammensetzungen fuer Abfertigung und Vertretung (G05 DE).
const CUSTOMS_COMPOUNDS = ['zollabfertigung', 'zollabwicklung', 'zollanmeldung', 'einfuhrzollanmeld', 'ausfuhrzollanmeld', 'importzollanmeld', 'exportzollanmeld', 'zollerklärung', 'zollerklaerung', 'zolldeklaration', 'zollvertret', 'zollagent', 'zollformalität'];
// Zollvertretung ausdruecklich genannt (nicht abgeleitet aus Fracht oder Ziel).
const CUSTOMS_REPRESENTATION_WORDS = ['customs representative', 'customs representation', 'customs agent', 'customs broker', 'zollvertret', 'zollagent',
  'representante aduan', 'representación aduan', 'representacion aduan', 'agente de aduanas', 'agente aduan', 'gümrük temsil', 'gümrük müşavir'];
// `or`: ein zweiter Satz Gruppen, der dasselbe Thema in Alltagssprache trifft.
const TOPICS: Array<{ key: FreeTextTopic; area: DomainSlug; all: string[][]; or?: string[][]; answers?: Record<string, string[]>; answerWhen?: string[] }> = [
  // Zweck vor Form: Kundendaten in ein anderes Land zu uebermitteln ist
  // Datenschutz, auch wenn ein Vertrag geprueft werden soll (D04).
  // D04 DE (21.12.2026): "personenbezogene Kundendaten ... uebermitteln" —
  // personenbezogene Daten mit einem Uebermittlungs- ODER Alltagsverb.
  { key: 'data_transfer', area: 'data-privacy', all: [DATA_WORDS, TRANSFER_WORDS], or: [PERSONAL_DATA_WORDS, [...SHARE_WORDS, ...TRANSFER_WORDS]] },
  { key: 'environmental_claim', area: 'marketing-seo', all: [AD_WORDS, GREEN_WORDS] },
  { key: 'battery_registration', area: 'product-packaging', all: [REGISTER_WORDS, ['batter', 'bater', 'akku', 'pila', 'pil', 'pille', 'pilin', 'akü']] },
  { key: 'weee_registration', area: 'product-packaging', all: [REGISTER_WORDS, ['weee', 'electronic', 'electrical', 'elektro', 'eléctric', 'electric', 'electrónic', 'raee', 'elektronik', 'elektrikli', 'aeee']] },
  { key: 'safety_data_sheets', area: 'environment', all: [['safety data sheet', 'sds', 'msds', 'sicherheitsdatenbl', 'hoja de datos de seguridad', 'fichas de datos de seguridad', 'ficha de datos de seguridad', 'güvenlik bilgi formu']],
    // H01 in Alltagssprache: Unterlagen zum sicheren Umgang mit Reinigungsmitteln.
    or: [SAFE_WORDS, HANDLING_DOC_WORDS, CHEMICAL_PRODUCT_WORDS] },
  { key: 'chemical_registration', area: 'environment', all: [['reach', 'echa'], ['chemical', 'substance', 'stoff', 'chemikal', 'químic', 'quimic', 'sustancia', 'kimyasal', 'madde', ...REGISTER_WORDS]] },
  { key: 'product_ingredients', area: 'product-compliance', all: [INGREDIENT_WORDS, PRODUCT_WORDS] },
  { key: 'product_safety_docs', area: 'product-compliance', all: [SAFETY_WORDS, SAFETY_DOC_WORDS], or: [SAFETY_DOC_COMPOUNDS] },
  { key: 'substance_restrictions', area: 'environment', all: [['ingredient', 'substance', 'inhaltsstoff', 'stoff', 'ingrediente', 'sustancia', 'içerik', 'içeriğ', 'madde'], ['restrict', 'ban', 'banned', 'allowed', 'permitted', 'limit', 'beschränk', 'beschraenk', 'verbot', 'zulässig', 'zulaessig', 'restricci', 'prohib', 'kısıtla', 'yasak']] },
  { key: 'freight', area: 'logistics-customs', all: [FREIGHT_WORDS], or: [DELIVERY_WORDS, GOODS_PLACE_WORDS], answers: { G01: ['shipping_freight'] } },
  { key: 'customs_clearance', area: 'logistics-customs', all: [['customs', 'zoll', 'verzoll', 'einfuhrverzoll', 'ausfuhrverzoll', 'importverzoll', 'aduana', 'aduaner', 'aduanal', 'gümrük', ...CUSTOMS_COMPOUNDS, ...CUSTOMS_DOC_WORDS]], answers: { G01: ['customs_clearance'] },
    // "customs duties" ist eine andere Leistung (Zoelle, Einreihung): nur bei
    // ausdruecklicher Abfertigung oder Anmeldung vorschlagen.
    answerWhen: ['clearance', 'clear ', 'cleared', 'declaration', 'declare', 'broker', 'abfertigung', 'anmeldung', 'despacho', 'declaración', 'declaracion', 'declaraciones aduaneras', 'declaraciones de aduana', 'gümrükleme', 'beyan', ...CUSTOMS_DOC_WORDS,
      // Fachpruefung 20.12.2026: Abfertigung auch in Alltagssprache.
      'customs formalit', 'customs paperwork', 'import paperwork', 'verzoll', 'einfuhrverzoll', 'ausfuhrverzoll', 'importverzoll', 'zollformalit', 'zollpapier', 'trámites aduaner', 'tramites aduaner', 'papeles de importación', 'papeles de aduana', 'gestión aduanera', 'gümrük işlem', 'gümrükten çek', 'ithalat işlem',
      // Fachpruefung 22.12.2026 (G05 DE): "Zollabfertigung" ist ein Wort —
      // "abfertigung" allein trifft nur am Wortanfang.
      ...CUSTOMS_COMPOUNDS, ...CUSTOMS_REPRESENTATION_WORDS] },
];
// REACH als Verordnung, nicht "reach customers": nur in Grossbuchstaben
// oder zusammen mit einem Stoff-Wort (siehe Gruppe oben).
const CROSS_AREA_TOPICS: FreeTextTopic[] = ['customs_clearance'];
const REACH_UPPER = /(^|[^\p{L}\p{N}])REACH(?![\p{L}\p{N}])/u;

const CONTEXT_WORDS: Record<FreeTextContext, string[]> = {
  changing_providers: [
    'stopped doing', 'stopped handling', 'no longer does', 'switch provider', 'switch accountant',
    'new accountant', 'new provider', 'change accountant', 'change provider', 'changing provider',
    'wechseln', 'neuen steuerberater', 'neuer steuerberater',
    'cambiar de asesor', 'nuevo asesor', 'yeni muhasebeci', 'muhasebeci değiştir',
  ],
};
// "Uebernehmen" heisst meist nur "erledigen" ("wer kann die Verzollung
// uebernehmen?") — ein Anbieterwechsel erst, wenn ein bisheriger Anbieter
// genannt ist (Fachpruefung 20.12.2026, G04/G05 DE).
const TAKE_OVER_WORDS = ['take over', 'takeover', 'taking over', 'übernehmen', 'uebernehmen', 'übernimmt', 'hacerse cargo', 'se haga cargo', 'devralmak', 'devralabilir', 'devral'];
const PREVIOUS_PROVIDER_WORDS = ['no longer', 'stopped', 'previous', 'current accountant', 'current provider', 'old provider', 'former', 'retir',
  'nicht mehr', 'bisherig', 'aufgehört', 'aufgehoert', 'hört auf', 'hoert auf', 'vorherig', 'alter steuerberater', 'alte steuerberater',
  'ya no', 'anterior', 'dejó', 'dejo de', 'antiguo', 'artık', 'önceki', 'bıraktı', 'eski muhasebeci'];

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
/** Ganzes Wort oder Wortanfang; bei sehr kurzen Woertern (uk, us) nur ganzes Wort. */
function pattern(word: string): RegExp {
  const end = word.length <= 3 ? '(?![\\p{L}\\p{N}])' : '';
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escape(word)}${end}`, 'iu');
}
const hits = (q: string, words: string[]) => words.some((w) => pattern(w).test(q));

// US-Bundesstaaten: fuer Sales Tax ist der Staat die entscheidende Angabe.
const US_STATES = ['alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida', 'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio', 'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming', 'kalifornien', 'kalifornia', 'teksas', 'florida', 'nueva york', 'carolina del norte', 'carolina del sur'];
export function namesUsState(query: string): boolean {
  const q = query.toLowerCase();
  return US_STATES.some((st) => new RegExp(`(^|[^\\p{L}])${st}(?![\\p{L}])`, 'u').test(q));
}

/** Klein geschrieben, Grossbuchstaben mit Punkt (tuerkisch "İ") ohne den
 *  Kombinationspunkt: "İtalya" wird "italya", nicht "i̇talya". */
export function foldQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\u0307/g, '');
}

export function readFreeText(query: string): FreeTextIntent {
  const q = foldQuery(query);
  if (!q) return { area: null, countries: [], service: null, context: [], topics: [], topicAnswers: {} };
  // "US" als Laenderkuerzel nur in Grossbuchstaben: "help us" ist kein Land.
  const cq = withoutLanguages(q);
  const countries = Object.entries(COUNTRY_WORDS)
    .filter(([code, words]) => (code === 'US'
      ? hits(cq, words.filter((w) => w !== 'us')) || /(^|[^\p{L}\p{N}])US(?![\p{L}\p{N}])/u.test(query)
      : hits(cq, words)))
    .map(([code]) => code);
  const closing = (g: string[]) => g === CLOSE_WORDS && CLOSE_SPLIT.test(q);
  const service = SERVICES.find((s) => hits(q, s.words) || (!!s.all && s.all.every((g) => hits(q, g) || closing(g))))?.service ?? null;
  // Sales Tax mit genanntem Bundesstaat: das Land ist die USA, auch wenn es
  // nicht dasteht ("... in Florida").
  if (service?.key === 'sales_tax' && !countries.includes('US') && namesUsState(q)) countries.push('US');
  const topics = TOPICS.filter((t) => (t.key === 'chemical_registration'
    ? (REACH_UPPER.test(query) || hits(q, ['echa'])) || (hits(q, ['reach']) && hits(q, t.all[1]))
    : t.key === 'product_ingredients' && hits(q, ENV_EXPLICIT_WORDS) ? false
    : t.key === 'product_safety_docs' && hits(q, SAFETY_EXCLUDE_WORDS) ? false
    : t.key === 'data_transfer' && countries.length > 0 && hits(q, PERSONAL_DATA_WORDS) && hits(q, STORE_ACCESS_WORDS) ? true
    : (t.all.every((g) => hits(q, g)) && !(t.key === 'data_transfer' && hits(q, EPR_WORDS))) || (!!t.or && t.or.every((g) => hits(q, g))))).map((t) => t.key);
  // Nur Themen desselben Bereichs wie das erste zaehlen; ein Thema aus einem
  // anderen Bereich waere geraten.
  const topicArea = topics.length ? TOPICS.find((t) => t.key === topics[0])!.area : null;
  // R03 (Fachpruefung 22.12.2026): Ein ausdruecklich genannter Zollbedarf
  // ("Einfuhrzollanmeldung", "import customs declaration") zaehlt auch neben
  // einem Thema aus einem anderen Bereich. Er braucht ein Zollwort; die
  // blosse Erwaehnung einer Einfuhr loest ihn nicht aus.
  const crossTopics = topics.filter((k) => CROSS_AREA_TOPICS.includes(k) && TOPICS.find((t) => t.key === k)!.area !== topicArea
    && hits(q, TOPICS.find((t) => t.key === k)!.answerWhen ?? []));
  const ownTopics = [...topics.filter((k) => TOPICS.find((t) => t.key === k)!.area === topicArea), ...crossTopics];
  const extraAreas = [...new Set(crossTopics.map((k) => TOPICS.find((t) => t.key === k)!.area))];
  const area = service ? 'tax-vat' : (topicArea ?? areasForQuery(q)[0] ?? null);
  const context = (Object.entries(CONTEXT_WORDS) as [FreeTextContext, string[]][])
    .filter(([k, words]) => hits(q, words) || (k === 'changing_providers' && hits(q, TAKE_OVER_WORDS) && hits(q, PREVIOUS_PROVIDER_WORDS))).map(([k]) => k);
  const shown = service ? [] : ownTopics;
  const topicAnswers: Record<string, string[]> = {};
  for (const key of shown) {
    const t = TOPICS.find((x) => x.key === key)!;
    if (!t.answers || (t.answerWhen && !hits(q, t.answerWhen))) continue;
    for (const [card, values] of Object.entries(t.answers)) topicAnswers[card] = [...new Set([...(topicAnswers[card] ?? []), ...values])];
  }
  // DAT04 (Fachpruefung 22.12.2026): das genannte Land einer Uebermittlung
  // ist das Ziel- bzw. Zugriffsland — nie das Land der Unterstuetzung und
  // nie der Aufenthaltsort der Personen. Die Frage stellt nur der Testmodus;
  // sonst faellt die Vorbelegung beim Speichern weg.
  if (shown.includes('data_transfer') && countries.length) topicAnswers.DX_transfer = countries.map((c) => `@${wizardCode(c)}`);
  // Wizard-Uebergang (Fachpruefung 23.12.2026): die erkannte Leistung wird
  // vorbelegt statt nur der Bereich. Vorbelegung bleibt aenderbar.
  const add = (card: string, values: string[]) => { topicAnswers[card] = [...new Set([...(topicAnswers[card] ?? []), ...values])]; };
  // D04: Datenuebermittlung -> Pruefung und Beratung, Nutzung ueber Laender.
  if (shown.includes('data_transfer')) { add('D01', ['privacy_review_and_advice']); add('D12', ['using_data_across_countries']); }
  // R03: Sicherheitsunterlagen sind Produktregistrierungen und Konformitaetsunterlagen.
  if (shown.includes('product_safety_docs')) add('R01', ['product_registrations_and_compliance_documents']);
  // R03 (Fachpruefung 23.12.2026): ausdrueckliches Pruefen oder Aktualisieren
  // vorhandener Unterlagen -> R07 "Unterlagen pruefen/aktualisieren".
  if (shown.includes('product_safety_docs') && hits(q, DOC_REVIEW_WORDS)) add('R07', ['review_or_update_documents']);
  // R03: ausdrueckliche Einfuhranmeldung -> Zollanmeldung, Richtung Einfuhr.
  if (topicAnswers.G01?.includes('customs_clearance') && hits(q, [...CUSTOMS_DECLARATION_WORDS, ...CUSTOMS_DOC_WORDS])) {
    add('GX_clearance', ['customs_declarations']);
    if (hits(q, IMPORT_DIRECTION_WORDS)) add('GX_declaration_direction', ['import']);
  }
  let countryRoles = rolesOf(cq, countries);
  logisticsRoles(q, cq, countries, countryRoles, topicAnswers);
  // D04 (Fachpruefung 23.12.2026): Bei einer Datenuebermittlung ist das
  // genannte Land das Ziel der Daten. Die Antwort darf es nicht als Land
  // lesen, "in dem fuer das Unternehmen etwas gilt".
  if (shown.includes('data_transfer') && countries.length) {
    countryRoles = { ...(countryRoles ?? {}) };
    for (const c of countries) if (!countryRoles[c]) countryRoles[c] = 'data_destination';
  }
  return { area, countries, service, context, topics: shown, topicAnswers, ...(countryRoles ? { countryRoles } : {}), ...(!service && extraAreas.length ? { extraAreas } : {}) };
}

// Der Wizard und die Engine schreiben das Vereinigte Koenigreich "UK", die
// Erkennung (wie Intl) "GB".
const wizardCode = (c: string) => (c === 'GB' ? 'UK' : c);

// Fracht ausdruecklich als Fracht (nicht Paket) — nur dann wird G04 vorbelegt.
const FREIGHT_MODE_WORDS = ['freight', 'pallet', 'truck', 'lorry', 'haulage', 'trucking', 'shipping container', 'sea shipment', 'air shipment',
  'fracht', 'spedition', 'lkw', 'palette', 'flete', 'camión', 'camion', 'palet', 'contenedor', 'navlun', 'kamyon', 'tır', 'konteyner',
  // Fachpruefung 22.12.2026 (G05 ES/TR): eindeutige Frachtwendungen.
  'transporte de mercancía', 'transporte de mercancia', 'transporte de carga', 'transporte de mercadería', 'transporte de mercaderia', 'yük taşıma', 'yük nakliye'];
// Ein Land als Ort der Zollvertretung: "in/en X" bzw. tuerkisch "X'da".
const LOCATIVE_BEFORE = /(?:^|[^\p{L}])(?:in|im|en|dans|für|for|para)(?:\s+(?:the|den|dem|der|die|das|el|la|los|las))?\s*$/u;
const TR_LOCATIVE_AFTER = /^\p{L}*['’](?:da|de|ta|te)(?![\p{L}])/u;

/**
 * G05 (Fachpruefung 22.12.2026): Fracht und Zoll als drei getrennte Rollen,
 * jede nur aus ihrer eigenen Angabe — nie die eine aus der anderen abgeleitet:
 *   Strecke   Abgang und Ziel der Fracht (G02_*: `@US>FR`), aus den Markern
 *             "from/aus/desde … to/nach/a …" (countryRoles)
 *   Versand   G04 "Fracht" nur, wenn ausdruecklich Fracht/Palette/Lkw dasteht
 *   Zoll      das Land der Zollvertretung, nur wenn die Vertretung genannt ist
 *             und das Land mit "in/en/'da" direkt daran steht
 * Alles bleibt ein Vorschlag im Wizard. Ohne G04 steht die Strecke bei Paket
 * UND Fracht bereit und erscheint mit der Wahl.
 */
function logisticsRoles(q: string, cq: string, countries: string[], roles: Record<string, CountryRole> | undefined, out: Record<string, string[]>) {
  if (out.G01?.includes('shipping_freight')) {
    const origin = countries.find((c) => roles?.[c] === 'origin');
    const destination = countries.find((c) => roles?.[c] === 'destination');
    if (hits(q, FREIGHT_MODE_WORDS)) out.G04 = ['freight'];
    if (origin && destination) {
      const route = `@${wizardCode(origin)}>${wizardCode(destination)}`;
      if (out.G04?.includes('freight')) out.G02_freight = [route];
      else { out.G02_freight = [route]; out.G02_parcel = [route]; }
    }
  }
  if (out.G01?.includes('customs_clearance') && hits(q, CUSTOMS_REPRESENTATION_WORDS)) {
    out.GX_clearance = ['customs_representation'];
    const rep = customsCountry(cq, countries);
    if (rep) out.GL_customs_representation = [`@${wizardCode(rep)}`];
  }
}

/** Das Land, das mit einem Ortsmarker direkt an der Zollvertretung steht. */
function customsCountry(cq: string, countries: string[]): string | null {
  const rep = firstMatch(cq, CUSTOMS_REPRESENTATION_WORDS);
  if (!rep) return null;
  // Jede Nennung des Landes zaehlt, nicht nur die erste ("to France …
  // representative in France").
  const near = countries.filter((code) => allMatches(cq, COUNTRY_WORDS[code]).some((m) => {
    const before = cq.slice(0, m.index);
    const after = cq.slice(m.end);
    // "customs representative in France" (Land danach, hoechstens 40 Zeichen)
    if (m.index >= rep.end && m.index - rep.end <= 40 && LOCATIVE_BEFORE.test(before)) return true;
    // "Fransa'da gümrük temsilcisi" (Land davor, hoechstens 20 Zeichen)
    return m.end <= rep.index && rep.index - m.end <= 20 && TR_LOCATIVE_AFTER.test(after);
  }));
  return near.length === 1 ? near[0] : null;
}

// G05 (Fachpruefung 21.12.2026): Herkunft und Ziel getrennt benennen, aber nur
// an festen Markern direkt am Land — sonst bleibt das Land ohne Rolle.
const ARTICLE = '(?:\\s+(?:the|den|dem|der|die|das|el|la|los|las))?';
const ORIGIN_BEFORE = new RegExp(`(?:^|[^\\p{L}])(?:from|aus|von|desde|procedente de|proveniente de)${ARTICLE}\\s*$`, 'u');
const DEST_BEFORE = new RegExp(`(?:^|[^\\p{L}])(?:to|into|nach|ins|in die|hacia|hasta|a|al|warehouse in|lager in|almacén en|almacen en)${ARTICLE}\\s*$`, 'u');
// Spanisch in Alltagssprache (Fachpruefung 22.12.2026, "EE. UU."): "viene de",
// "importamos de" — und "de X a Y", wenn das zweite Land als Ziel markiert ist.
const ES_ORIGIN_VERB_BEFORE = new RegExp(`(?:^|[^\\p{L}])(?:viene|vienen|llega|llegan|sale|salen|importamos|importa|importan|importada|importado|importadas|importados|enviada|enviado|enviadas|enviados|originaria|originario)\\s+(?:de|del)${ARTICLE}\\s*$`, 'u');
const ES_DE_BEFORE = new RegExp(`(?:^|[^\\p{L}])(?:de|del)${ARTICLE}\\s*$`, 'u');
// Tuerkische Endungen: -dan/-den = von, -(y)a/-(y)e = nach, -daki depo = Lager dort.
const TR_ORIGIN_AFTER = /^\p{L}*['’]?(?:dan|den|tan|ten)(?![\p{L}])/u;
const TR_DEST_AFTER = /^\p{L}*['’](?:ya|ye|a|e)(?![\p{L}])|^\p{L}*['’](?:daki|deki|taki|teki)\s+(?:depo|ambar)/u;

function allMatches(q: string, words: string[]): Array<{ index: number; end: number }> {
  const out: Array<{ index: number; end: number }> = [];
  for (const w of words) {
    const re = new RegExp(pattern(w).source, 'giu');
    for (const m of q.matchAll(re)) { const index = (m.index ?? 0) + m[1].length; out.push({ index, end: index + w.length }); }
  }
  return out;
}

function firstMatch(q: string, words: string[]): { index: number; end: number } | null {
  let best: { index: number; end: number } | null = null;
  for (const w of words) {
    const m = pattern(w).exec(q);
    if (!m) continue;
    const index = m.index + m[1].length;
    if (!best || index < best.index) best = { index, end: index + w.length };
  }
  return best;
}

function rolesOf(cq: string, countries: string[]): Record<string, CountryRole> | undefined {
  const roles: Record<string, CountryRole> = {};
  for (const code of countries) {
    const m = firstMatch(cq, COUNTRY_WORDS[code]);
    if (!m) continue;
    const before = cq.slice(0, m.index);
    const after = cq.slice(m.end);
    if (ORIGIN_BEFORE.test(before) || ES_ORIGIN_VERB_BEFORE.test(before) || TR_ORIGIN_AFTER.test(after)) roles[code] = 'origin';
    else if (DEST_BEFORE.test(before) || TR_DEST_AFTER.test(after)) roles[code] = 'destination';
  }
  // "de EE. UU. a Francia": "de" allein ist nur dann die Herkunft, wenn es
  // noch keine gibt und ein anderes Land ausdruecklich das Ziel ist.
  if (!countries.some((c) => roles[c] === 'origin') && countries.some((c) => roles[c] === 'destination')) {
    const de = countries.filter((code) => {
      if (roles[code]) return false;
      const m = firstMatch(cq, COUNTRY_WORDS[code]);
      return !!m && ES_DE_BEFORE.test(cq.slice(0, m.index));
    });
    if (de.length === 1) roles[de[0]] = 'origin';
  }
  // Eine Herkunft und genau ein weiteres Land ohne Marker: das ist das Ziel.
  const origins = countries.filter((c) => roles[c] === 'origin');
  const open = countries.filter((c) => !roles[c]);
  if (origins.length === 1 && open.length === 1 && countries.length === 2) roles[open[0]] = 'destination';
  // Rollen nur, wenn sie sich nicht widersprechen.
  const values = Object.values(roles);
  if (!values.length || values.filter((r) => r === 'origin').length > 1 || values.filter((r) => r === 'destination').length > 1) return undefined;
  return roles;
}

/** Bereichslinks unter der Antwort ("View area"): Hat eine Leistung oder ein
 *  Thema den Bereich bestimmt, nur dieser Bereich — sonst widerspraechen die
 *  Links dem Hauptbutton (Fachpruefung 19.12.2026: E03, M03, H03). */
export function linkedAreas(query: string, intent: FreeTextIntent): DomainSlug[] {
  if (intent.area && (intent.service || (intent.topics ?? []).length)) return [intent.area, ...(intent.extraAreas ?? [])];
  const areas = areasForQuery(query);
  return intent.area ? [intent.area, ...areas.filter((a) => a !== intent.area)] : areas;
}

/** Themen, die tatsaechlich etwas im Wizard vorbelegt haben. */
export function suggestedTopics(intent: FreeTextIntent): FreeTextTopic[] {
  return (intent.topics ?? []).filter((key) => {
    // Vorbelegungen ausserhalb der Themen-Tabelle (Wizard-Uebergang 23.12.2026).
    if (key === 'data_transfer') return !!intent.topicAnswers?.D01?.includes('privacy_review_and_advice');
    if (key === 'product_safety_docs') return !!intent.topicAnswers?.R01?.includes('product_registrations_and_compliance_documents');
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
    if (intent.countries.length && domainAnswers.T01) domainAnswers[intent.service.countryCard] = intent.countries.map((c) => `@${wizardCode(c)}`);
  }
  for (const [card, values] of Object.entries(intent.topicAnswers ?? {})) domainAnswers[card] = [...values];
  return { categories: [intent.area, ...(intent.extraAreas ?? [])], domainAnswers };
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
