import type { DomainSlug } from './domains';

// ─── /search · „Klingt nach diesem Bereich" (Canvas-Wahl C2, 10.10.2026) ─────
// Eine FESTE Stichwortliste je Bereich, im Browser, ohne Modell und ohne KI.
// Sie ordnet eine frei formulierte Frage hoechstens drei Bereichen zu — als
// Wegweiser, nicht als Pruefung des Falls (die Seite sagt das unter dem Block).
// Keine Risikostufe, keine Pflicht: wer nach Cookies fragt, soll nicht OSS
// mit „Hoch" sehen (das tat die Platzhalter-Antwort bis zum 10.10.).
//
// Stichwoerter in EN/DE/ES/TR, klein geschrieben. Ein Stichwort trifft nur als
// ganzes Wort oder Wortanfang (\b am Anfang): „ust" trifft „USt-Voranmeldung",
// aber nicht „Lust". Reihenfolge der Treffer: wie viele Stichwoerter passen,
// bei Gleichstand die Reihenfolge hier.

const KEYWORDS: Record<DomainSlug, string[]> = {
  'tax-vat': ['vat', 'ust', 'umsatzsteuer', 'mehrwertsteuer', 'mwst', 'oss', 'ioss', 'steuer', 'tax', 'iva', 'impuesto', 'kdv', 'vergi', 'reverse charge', 'fernverkauf', 'distance sell'],
  'product-packaging': ['epr', 'verpackung', 'packaging', 'verpackg', 'lucid', 'envase', 'embalaje', 'ambalaj', 'herstellerverantwortung', 'producer responsibility'],
  'data-privacy': ['dsgvo', 'gdpr', 'datenschutz', 'privacy', 'cookie', 'tracking', 'einwilligung', 'consent', 'personenbezogen', 'personal data', 'avv', 'dpa', 'rgpd', 'protección de datos', 'proteccion de datos', 'datos personales', 'privacidad', 'consentimiento', 'kvkk', 'kişisel veri', 'çerez', 'gizlilik', 'veri koruma', 'aydınlatma metni', 'açık rıza', 'data protection', 'customer data', 'kundendaten', 'datos de clientes', 'müşteri veri'],
  'marketing-seo': ['werbung', 'marketing', 'advertis', 'impressum', 'abmahnung', 'uwg', 'influencer', 'claim', 'klimaneutral', 'climate neutral', 'green claim', 'publicidad', 'reklam', 'newsletter'],
  'corporate-structure': ['gmbh', 'gesellschaft', 'company formation', 'niederlassung', 'branch office', 'subsidiary', 'tochter', 'handelsregister', 'transparenzregister', 'sociedad', 'şirket', 'betriebsstätte', 'permanent establishment',
    'set up a company', 'setting up a company', 'register a company', 'company registration', 'incorporat', 'form a company', 'open a company', 'start a company', 'legal entity', 'companies house', 'annual accounts', 'annual return', 'beneficial owner',
    'firma gründen', 'unternehmen gründen', 'gründung', 'gewerbeanmeldung', 'gewerbe anmelden', 'jahresabschluss', 'offenlegung',
    'constituir', 'constitución de', 'crear una empresa', 'abrir una empresa', 'registro mercantil', 'cuentas anuales', 'sucursal', 'filial', 'titular real',
    'şube', 'ticaret sicil', 'şirket kur', 'yıllık hesap',
    // Fachpruefung 20.12.2026: Gruendung und Meldungen auf Englisch.
    'registered address', 'registered office', 'registered agent', 'managing director', 'company director', 'shareholder', 'company filing', 'corporate filing', 'statutory filing', 'annual filing', 'yearly filing', 'annual report', 'yearly report', 'confirmation statement', 'articles of association', 'liquidat', 'dissolv', 'limited company', 'llc',
    'geschäftsführer', 'gesellschafter', 'satzung', 'geschäftsadresse', 'domicilio social', 'estatutos', 'administrador', 'tasfiye', 'ana sözleşme', 'merkez adres'],
  'product-compliance': ['ce-kennzeichnung', 'ce-zeichen', 'ce marking', 'ce-marking', 'marcado ce', 'ce işareti', 'produktsicherheit', 'product safety', 'gpsr', 'konformität', 'conformity', 'kennzeichnung', 'labelling', 'labeling', 'labeling', 'seguridad del producto', 'ürün güvenliği', 'reach-verordnung', 'reach regulation',
    'label', 'etikett', 'etiqueta', 'etiket', 'packaging claim', 'cosmetic', 'kosmetik', 'cosmétic', 'kozmetik', 'toys', 'toy ', 'spielzeug', 'juguete', 'oyuncak',
    'food supplement', 'dietary supplement', 'nahrungsergänzung', 'complemento alimenticio', 'suplemento', 'gıda takviye', 'takviye edici',
    'declaration of conformity', 'konformitätserklärung', 'declaración de conformidad', 'uygunluk beyan', 'certific', 'zertifiz', 'sertifika', 'ukca', 'recall', 'rückruf', 'retirada del mercado', 'geri çağırma', 'product requirement', 'produktanforderung', 'requisitos del producto', 'ürün gereklilik',
    // Fachpruefung 20.12.2026: Product Compliance auf Englisch.
    'safety standard', 'safety requirement', 'safety paperwork', 'safety document', 'safety certificate', 'test report', 'lab test', 'product testing', 'notified body', 'responsible person', 'authorised representative', 'authorized representative', 'eu representative', 'market surveillance', 'user manual', 'instructions for use', 'warning label',
    'prüfbericht', 'sicherheitsunterlag', 'sicherheitsdokument', 'sicherheitsnachweis', 'lebensmitteletikett', 'lebensmittelkennzeichnung', 'etikettierung', 'documentación de seguridad', 'documentos de seguridad', 'documentacion de seguridad', 'etiquetado', 'güvenlik belge', 'güvenlik evrak', 'etiketleme', 'benannte stelle', 'verantwortliche person', 'bevollmächtigte', 'marktüberwachung', 'bedienungsanleitung', 'informe de ensayo', 'organismo notificado', 'persona responsable', 'representante autorizado', 'manual de instrucciones', 'test raporu', 'onaylanmış kuruluş', 'yetkili temsilci', 'kullanım kılavuzu'],
  'logistics-customs': ['zoll', 'customs', 'import', 'export', 'eori', 'incoterm', 'aduana', 'gümrük', 'einfuhr', 'ausfuhr', 'warenursprung', 'rules of origin'],
  'legal-advisory': ['agb', 'terms and conditions', 'terms of service', 'vertrag', 'contract', 'widerruf', 'withdrawal', 'haftung', 'liability', 'contrato', 'sözleşme', 'rechtsberatung', 'legal advice'],
  environment: ['weee', 'elektrogesetz', 'elektroaltgeräte', 'batterie', 'battery', 'stoffrecht', 'umwelt', 'environment', 'pfand', 'medio ambiente', 'çevre', 'atık pil'],
};

export const MAX_AREAS = 3;

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const PATTERNS: [DomainSlug, RegExp[]][] = (Object.entries(KEYWORDS) as [DomainSlug, string[]][]).map(
  ([slug, words]) => [slug, words.map((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(w)}`, 'iu'))],
);

/** Bereiche, nach denen die Frage klingt — hoechstens drei, sonst leer. */
export function areasForQuery(query: string): DomainSlug[] {
  const q = query.trim().toLowerCase().replace(/\u0307/g, '');
  if (!q) return [];
  return PATTERNS
    .map(([slug, res], order) => ({ slug, order, hits: res.filter((re) => re.test(q)).length }))
    .filter((r) => r.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.order - b.order)
    .slice(0, MAX_AREAS)
    .map((r) => r.slug);
}
